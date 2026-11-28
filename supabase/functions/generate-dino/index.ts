import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isAdminEmail } from '../_shared/admin.ts';
import { extractClientIp, hashClientIp } from './ip.ts';

const USER_LIMIT = 5;
const GUEST_IP_DAILY_LIMIT = 2;
const GLOBAL_GUEST_DAILY_LIMIT = 150;
const GUEST_LIMIT_MESSAGE = "You've used today's free DinoFys. Sign up free to make up to 5 more.";

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { prompt, imageUrl } = await req.json();
    if (!prompt || typeof prompt !== 'string') {
      return new Response(JSON.stringify({ error: 'prompt required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = Deno.env.get('REPLICATE_API_TOKEN');
    if (!token) {
      return new Response(JSON.stringify({ error: 'REPLICATE_API_TOKEN not configured' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ---- Auth + usage limit ----
    const authHeader = req.headers.get('Authorization');
    const supaUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    let userId: string | null = null;
    let userEmail: string | null = null;
    if (authHeader?.startsWith('Bearer ')) {
      const userClient = createClient(supaUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const jwt = authHeader.replace('Bearer ', '');
      const { data, error } = await userClient.auth.getClaims(jwt);
      if (!error && data?.claims) {
        userId = data.claims.sub as string;
        userEmail = (data.claims.email as string) || null;
      }
    }

    const admin = createClient(supaUrl, serviceKey);
    const isAdmin = isAdminEmail(userEmail);
    const clientIp = extractClientIp(req.headers);
    const ipSalt = Deno.env.get('DINOFY_IP_SALT') || serviceKey;
    const ipHash = await hashClientIp(clientIp, ipSalt);

    let reservedLogId: string | null = null;

    const finalizeAttempt = async (success: boolean) => {
      const status = success ? 'succeeded' : 'failed';
      if (reservedLogId) {
        await admin
          .from('dinofy_usage_log')
          .update({ success, status })
          .eq('id', reservedLogId);
      } else {
        await admin.from('dinofy_usage_log').insert({
          user_id: userId,
          ip_hash: ipHash,
          success,
          status,
        });
      }
    };

    // Server-side rate limit:
    // - Guests: global 24h circuit breaker (150) + max 2 attempts per IP per 24h (reserved before calling Replicate)
    // - Signed-in non-admin users: max 5 total generations
    if (!userId) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      // 1. Global circuit breaker across all guests
      const { count: globalGuestCount } = await admin
        .from('dinofy_usage_log')
        .select('id', { count: 'exact', head: true })
        .is('user_id', null)
        .gte('created_at', since);
      if ((globalGuestCount ?? 0) >= GLOBAL_GUEST_DAILY_LIMIT) {
        return new Response(
          JSON.stringify({
            error: 'guest_limit_reached',
            reason: 'global_cap',
            message: GUEST_LIMIT_MESSAGE,
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      // 2. Pre-check per-IP attempts (all rows: pending, succeeded, failed)
      const { count: existingIpAttempts } = await admin
        .from('dinofy_usage_log')
        .select('id', { count: 'exact', head: true })
        .eq('ip_hash', ipHash)
        .is('user_id', null)
        .gte('created_at', since);
      if ((existingIpAttempts ?? 0) >= GUEST_IP_DAILY_LIMIT) {
        return new Response(
          JSON.stringify({
            error: 'guest_limit_reached',
            count: existingIpAttempts ?? GUEST_IP_DAILY_LIMIT,
            limit: GUEST_IP_DAILY_LIMIT,
            message: GUEST_LIMIT_MESSAGE,
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      // 3. Reserve slot before calling Replicate to close concurrent-request races
      const { data: reserved } = await admin
        .from('dinofy_usage_log')
        .insert({
          user_id: null,
          ip_hash: ipHash,
          success: false,
          status: 'pending',
        })
        .select('id')
        .single();
      reservedLogId = reserved?.id ?? null;

      // 4. Re-verify count including our reserved row
      const { count: postReserveCount } = await admin
        .from('dinofy_usage_log')
        .select('id', { count: 'exact', head: true })
        .eq('ip_hash', ipHash)
        .is('user_id', null)
        .gte('created_at', since);
      if ((postReserveCount ?? 0) > GUEST_IP_DAILY_LIMIT) {
        if (reservedLogId) {
          await admin.from('dinofy_usage_log').delete().eq('id', reservedLogId);
          reservedLogId = null;
        }
        return new Response(
          JSON.stringify({
            error: 'guest_limit_reached',
            count: postReserveCount ?? GUEST_IP_DAILY_LIMIT,
            limit: GUEST_IP_DAILY_LIMIT,
            message: GUEST_LIMIT_MESSAGE,
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    } else if (!isAdmin) {
      const { data: usage } = await admin
        .from('dinofy_usage')
        .select('generation_count')
        .eq('user_id', userId)
        .maybeSingle();
      const count = usage?.generation_count ?? 0;
      if (count >= USER_LIMIT) {
        return new Response(
          JSON.stringify({ error: 'limit_reached', count, limit: USER_LIMIT }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    // ---- Replicate generation ----
    const useKontext = !!imageUrl && typeof imageUrl === 'string';
    const modelUrl = useKontext
      ? 'https://api.replicate.com/v1/models/black-forest-labs/flux-kontext-pro/predictions'
      : 'https://api.replicate.com/v1/models/black-forest-labs/flux-dev/predictions';

    const input: Record<string, unknown> = useKontext
      ? { prompt, input_image: imageUrl, aspect_ratio: '1:1', output_format: 'png', safety_tolerance: 2 }
      : { prompt, go_fast: false, num_outputs: 1, aspect_ratio: '1:1', output_format: 'png', output_quality: 100 };

    const createRes = await fetch(modelUrl, {
      method: 'POST',
      headers: { Authorization: `Token ${token}`, 'Content-Type': 'application/json', Prefer: 'wait' },
      body: JSON.stringify({ input }),
    });

    if (!createRes.ok) {
      const txt = await createRes.text();
      await finalizeAttempt(false);
      return new Response(JSON.stringify({ error: 'replicate create failed', detail: txt }), {
        status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let pred = await createRes.json();
    const id = pred.id;
    const started = Date.now();
    while (pred.status !== 'succeeded' && pred.status !== 'failed' && pred.status !== 'canceled') {
      if (Date.now() - started > 55000) break;
      await new Promise((r) => setTimeout(r, 2000));
      const poll = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
        headers: { Authorization: `Token ${token}` },
      });
      pred = await poll.json();
    }

    if (pred.status !== 'succeeded') {
      await finalizeAttempt(false);
      return new Response(JSON.stringify({ error: 'generation failed', status: pred.status, detail: pred.error }), {
        status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const out = Array.isArray(pred.output) ? pred.output[0] : pred.output;
    await finalizeAttempt(true);

    // ---- Increment usage on success ----
    let newCount = 0;
    if (userId && !isAdmin) {
      const { data: existing } = await admin
        .from('dinofy_usage')
        .select('generation_count')
        .eq('user_id', userId)
        .maybeSingle();
      newCount = (existing?.generation_count ?? 0) + 1;
      await admin.from('dinofy_usage').upsert(
        {
          user_id: userId,
          email: userEmail,
          generation_count: newCount,
          last_generated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
    }

    return new Response(JSON.stringify({ imageUrl: out, count: newCount, limit: USER_LIMIT, isAdmin }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
