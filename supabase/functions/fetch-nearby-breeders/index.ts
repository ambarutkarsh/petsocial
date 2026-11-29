import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { geocodeForward, OSM_ATTRIBUTION, searchPlacesWithCache } from "../_shared/places.ts";

const BodySchema = z.object({
  breed: z.string().max(100).optional(),
  city: z.string().max(120).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().min(500).max(25000).optional().default(10000),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const raw = (await req.json().catch(() => ({}))) || {};
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: parsed.error.flatten().fieldErrors, breeders: [], places: [], attribution: OSM_ATTRIBUTION }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    let { city, lat, lng, radius } = parsed.data;
    if ((lat === undefined || lng === undefined) && city && city.trim().length >= 2) {
      const geo = await geocodeForward(city.trim());
      const first = geo.results[0];
      if (first) {
        lat = first.lat;
        lng = first.lng;
      }
    }

    if (lat === undefined || lng === undefined) {
      return new Response(
        JSON.stringify({ breeders: [], places: [], attribution: OSM_ATTRIBUTION }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const result = await searchPlacesWithCache(req, "breeders", lat, lng, radius);
    if (result.rate_limited) {
      return new Response(
        JSON.stringify({
          error: "Too many searches right now. Please try again shortly.",
          breeders: [],
          places: [],
          attribution: OSM_ATTRIBUTION,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        breeders: result.places,
        places: result.places,
        lat,
        lng,
        provider: result.provider,
        cache_hit: result.cache_hit,
        attribution: result.attribution,
        ...(result.upstream_unavailable ? { upstream_unavailable: true } : {}),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e), breeders: [], places: [], attribution: OSM_ATTRIBUTION }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
