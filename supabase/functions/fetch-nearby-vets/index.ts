import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { geocodeForward, OSM_ATTRIBUTION, searchPlacesWithCache } from "../_shared/places.ts";

const BodySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  query: z.string().max(120).optional(),
  radius: z.coerce.number().min(500).max(25000).optional().default(5000),
  emergency: z.boolean().optional().default(false),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const raw = (await req.json().catch(() => ({}))) || {};
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: parsed.error.flatten().fieldErrors, clinics: [], places: [], attribution: OSM_ATTRIBUTION }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    let { lat, lng, query, radius, emergency } = parsed.data;
    let countryCode: string | null = null;

    if ((lat === undefined || lng === undefined) && query && query.trim().length >= 2) {
      const geo = await geocodeForward(query.trim());
      const first = geo.results[0];
      if (!first) {
        return new Response(
          JSON.stringify({ clinics: [], places: [], error: "Could not find location", attribution: OSM_ATTRIBUTION }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      lat = first.lat;
      lng = first.lng;
      countryCode = first.country_code;
    }

    if (lat === undefined || lng === undefined) {
      return new Response(
        JSON.stringify({ clinics: [], places: [], error: "Provide lat/lng or query", attribution: OSM_ATTRIBUTION }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const category = emergency ? "emergency_vets" : "vets";
    const result = await searchPlacesWithCache(req, category, lat, lng, radius);
    if (result.rate_limited) {
      return new Response(
        JSON.stringify({
          error: "Too many searches right now. Please try again shortly.",
          clinics: [],
          places: [],
          attribution: OSM_ATTRIBUTION,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        clinics: result.places,
        places: result.places,
        lat,
        lng,
        provider: result.provider,
        cache_hit: result.cache_hit,
        attribution: result.attribution,
        ...(result.upstream_unavailable ? { upstream_unavailable: true } : {}),
        ...(countryCode ? { country_code: countryCode } : {}),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e), clinics: [], places: [], attribution: OSM_ATTRIBUTION }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
