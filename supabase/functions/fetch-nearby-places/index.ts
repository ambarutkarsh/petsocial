import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import {
  geocodeForward,
  OSM_ATTRIBUTION,
  resolveCategory,
  searchPlacesWithCache,
} from "../_shared/places.ts";

const BodySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  category: z.string().max(60).optional(),
  type: z.string().max(60).optional(),
  keyword: z.string().max(100).optional(),
  radius: z.coerce.number().min(500).max(25000).optional().default(5000),
  query: z.string().max(120).optional(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const raw = (await req.json().catch(() => ({}))) || {};
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: parsed.error.flatten().fieldErrors, places: [], attribution: OSM_ATTRIBUTION }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    let { lat, lng, category, type, keyword, radius, query } = parsed.data;
    let countryCode: string | null = null;

    if ((lat === undefined || lng === undefined) && query && query.trim().length >= 2) {
      const geo = await geocodeForward(query.trim());
      const first = geo.results[0];
      if (first) {
        lat = first.lat;
        lng = first.lng;
        countryCode = first.country_code;
      }
    }

    if (lat === undefined || lng === undefined) {
      return new Response(
        JSON.stringify({
          places: [],
          error: "Need lat/lng or query",
          lat: null,
          lng: null,
          attribution: OSM_ATTRIBUTION,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const resolvedCategory = resolveCategory({ category, type, keyword });
    const result = await searchPlacesWithCache(req, resolvedCategory, lat, lng, radius);

    if (result.rate_limited) {
      return new Response(
        JSON.stringify({
          error: "Too many searches right now. Please try again shortly.",
          places: [],
          lat,
          lng,
          attribution: OSM_ATTRIBUTION,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        places: result.places,
        lat,
        lng,
        category: resolvedCategory,
        provider: result.provider,
        cache_hit: result.cache_hit,
        attribution: result.attribution,
        ...(result.upstream_unavailable ? { upstream_unavailable: true } : {}),
        ...(countryCode ? { country_code: countryCode } : {}),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e), places: [], attribution: OSM_ATTRIBUTION }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
