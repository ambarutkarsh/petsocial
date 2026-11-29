import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { geocodeForward, geocodeReverse, OSM_ATTRIBUTION } from "../_shared/places.ts";

const BodySchema = z.object({
  q: z.string().trim().min(3).max(120).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  mode: z.enum(["forward", "reverse"]).optional(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    let raw: Record<string, unknown> = {};
    if (req.method === "GET") {
      const url = new URL(req.url);
      if (url.searchParams.has("q")) raw.q = url.searchParams.get("q");
      if (url.searchParams.has("lat")) raw.lat = url.searchParams.get("lat");
      if (url.searchParams.has("lng")) raw.lng = url.searchParams.get("lng");
      if (url.searchParams.has("lon") && !raw.lng) raw.lng = url.searchParams.get("lon");
      if (url.searchParams.has("mode")) raw.mode = url.searchParams.get("mode");
    } else {
      raw = (await req.json().catch(() => ({}))) || {};
    }

    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: parsed.error.flatten().fieldErrors, results: [] }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { q, lat, lng, mode } = parsed.data;

    if (q && mode !== "reverse") {
      const { results, cache_hit } = await geocodeForward(q, lat, lng);
      return new Response(
        JSON.stringify({ results, cache_hit, attribution: OSM_ATTRIBUTION }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (typeof lat === "number" && typeof lng === "number") {
      const { result, cache_hit } = await geocodeReverse(lat, lng);
      return new Response(
        JSON.stringify({ result, results: result ? [result] : [], cache_hit, attribution: OSM_ATTRIBUTION }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({ error: "Provide q (min 3 chars) or lat & lng", results: [] }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e), results: [] }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});