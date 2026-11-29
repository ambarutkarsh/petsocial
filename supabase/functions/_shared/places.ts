import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const USER_AGENT = "Petosauras/1.0 (+https://petosauras.com; petosauras@gmail.com)";
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
export const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
export const PHOTON_BASE = "https://photon.komoot.io";
export const PLACES_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const GEOCODE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const UNCACHED_IP_HOURLY_LIMIT = 30;

export type PlaceCategory =
  | "vets"
  | "emergency_vets"
  | "pet_store"
  | "grooming"
  | "boarding"
  | "shelters"
  | "parks"
  | "cafes"
  | "breeders";

export interface PlaceResult {
  place_id: string;
  name: string;
  address: string;
  rating: number | null;
  user_ratings_total: number | null;
  lat: number;
  lng: number;
  distance_km: number;
  is_open: boolean | null;
  phone: string | null;
  website: string | null;
  opening_hours: string | null;
  source: "osm" | "geoapify";
  is_emergency?: boolean;
  is_dog_park?: boolean;
}

export interface GeocodeResult {
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  country_code: string | null;
  lat: number;
  lng: number;
  label: string;
}

export interface PlacesProvider {
  name: "geoapify" | "osm";
  search(category: PlaceCategory, lat: number, lng: number, radiusMeters: number): Promise<PlaceResult[]>;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function roundCoord(val: number): number {
  return Math.round(val * 100) / 100;
}

const RADIUS_BUCKETS = [1000, 3000, 5000, 10000, 25000];

export function radiusBucket(category: PlaceCategory, radiusMeters: number): number {
  const clamped = category === "parks" ? Math.min(radiusMeters, 3000) : Math.min(radiusMeters, 25000);
  const positive = Math.max(clamped, 500);
  for (const b of RADIUS_BUCKETS) {
    if (positive <= b) return b;
  }
  return 25000;
}

export function buildCacheKey(category: PlaceCategory, lat: number, lng: number, radiusMeters: number): string {
  const latCell = roundCoord(lat);
  const lngCell = roundCoord(lng);
  const bucket = radiusBucket(category, radiusMeters);
  return `${category}:${latCell.toFixed(2)}:${lngCell.toFixed(2)}:${bucket}`;
}

export function resolveCategory(input: {
  category?: string;
  type?: string;
  keyword?: string;
}): PlaceCategory {
  const raw = (input.category || input.type || "").toLowerCase().trim();
  const kw = (input.keyword || "").toLowerCase().trim();

  if (raw === "emergency_vets" || raw === "sos") return "emergency_vets";
  if (raw === "vets" || raw === "veterinary_care" || raw === "vet") {
    return kw.includes("emergency") || kw.includes("24") ? "emergency_vets" : "vets";
  }
  if (raw === "pet_store" || raw === "pet_shop" || raw === "pet_shops") return "pet_store";
  if (raw === "grooming" || raw === "spa_grooming" || raw === "spa-grooming") return "grooming";
  if (raw === "boarding" || raw === "pet_boarding") return "boarding";
  if (raw === "shelters" || raw === "shelter" || raw === "help_stray") return "shelters";
  if (raw === "parks" || raw === "park" || raw === "pet_park" || raw === "pet-parks" || raw === "dog_park") {
    return "parks";
  }
  if (
    raw === "cafes" ||
    raw === "cafe" ||
    raw === "restaurant" ||
    raw === "restaurants" ||
    raw === "pet_restaurant" ||
    raw === "pet_restaurants" ||
    raw === "pet-restaurants"
  ) {
    return "cafes";
  }
  if (raw === "breeders" || raw === "breeder") return "breeders";
  if (kw.includes("emergency")) return "emergency_vets";
  if (kw.includes("groom")) return "grooming";
  if (kw.includes("board")) return "boarding";
  if (kw.includes("shelter")) return "shelters";
  if (kw.includes("dog") || kw.includes("park")) return "parks";
  if (kw.includes("cafe") || kw.includes("restaurant")) return "cafes";
  if (kw.includes("breed")) return "breeders";
  return "pet_store";
}

export function buildAddress(tags: Record<string, string | undefined>): string {
  const streetLine = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ").trim();
  const locality = tags["addr:suburb"] || tags["addr:neighbourhood"] || tags["addr:district"] || "";
  const city = tags["addr:city"] || tags["addr:town"] || tags["addr:village"] || "";
  const postcode = tags["addr:postcode"] || "";
  const parts = [streetLine, locality, city, postcode].filter((p) => p && p.trim().length > 0);
  if (parts.length > 0) return parts.join(", ");
  return tags["addr:full"] || tags["address"] || "";
}

export function isEmergencyVetTags(tags: Record<string, string | undefined>): boolean {
  const emergency = (tags["emergency"] || "").toLowerCase();
  if (emergency === "yes" || emergency === "24/7") return true;
  const hours = tags["opening_hours"] || "";
  if (/24\/7|24\s*hours|always/i.test(hours)) return true;
  const name = tags["name"] || "";
  if (/emergency|24\s*\/\s*7|24\s*hr|24\s*hour/i.test(name)) return true;
  return false;
}

export function buildOverpassQuery(
  category: PlaceCategory,
  lat: number,
  lng: number,
  radiusMeters: number,
): string {
  const r = radiusBucket(category, radiusMeters);
  const around = `(around:${r},${lat},${lng})`;
  let body = "";

  switch (category) {
    case "vets":
    case "emergency_vets":
      body = `nwr["amenity"="veterinary"]${around};`;
      break;
    case "pet_store":
      body = `nwr["shop"="pet"]${around};`;
      break;
    case "grooming":
      body = `(nwr["shop"="pet_grooming"]${around};nwr["shop"="pet"]["grooming"="yes"]${around};);`;
      break;
    case "boarding":
      body = `nwr["amenity"="animal_boarding"]${around};`;
      break;
    case "shelters":
      body = `nwr["amenity"="animal_shelter"]${around};`;
      break;
    case "parks":
      body = `(nwr["leisure"="dog_park"]${around};nwr["leisure"="park"]${around};);`;
      break;
    case "cafes":
      body = `nwr["amenity"~"^(cafe|restaurant)$"]["dog"~"^(yes|outside|leashed)$"]${around};`;
      break;
    case "breeders":
      body = `nwr["craft"="animal_breeder"]${around};`;
      break;
  }

  return `[out:json][timeout:15];${body}out center tags 40;`;
}

export function normalizeOsmElements(
  elements: any[],
  category: PlaceCategory,
  originLat: number,
  originLng: number,
): PlaceResult[] {
  const seen = new Set<string>();
  const list: PlaceResult[] = [];

  for (const el of elements || []) {
    const tags: Record<string, string | undefined> = el.tags || {};
    const pLat = el.lat ?? el.center?.lat;
    const pLng = el.lon ?? el.center?.lon;
    if (typeof pLat !== "number" || typeof pLng !== "number") continue;

    const placeId = `osm:${el.type}/${el.id}`;
    if (seen.has(placeId)) continue;
    seen.add(placeId);

    const name = (tags.name || tags["name:en"] || "").trim();
    if (!name) continue;

    const phone = tags.phone || tags["contact:phone"] || tags["contact:mobile"] || null;
    const website = tags.website || tags["contact:website"] || null;
    const openingHours = tags.opening_hours || null;

    list.push({
      place_id: placeId,
      name,
      address: buildAddress(tags),
      rating: null,
      user_ratings_total: null,
      lat: pLat,
      lng: pLng,
      distance_km: haversineKm(originLat, originLng, pLat, pLng),
      is_open: null,
      phone,
      website,
      opening_hours: openingHours,
      source: "osm",
      is_emergency: category === "emergency_vets" || category === "vets" ? isEmergencyVetTags(tags) : undefined,
      is_dog_park: category === "parks" ? tags.leisure === "dog_park" : undefined,
    });
  }

  return rankPlaces(list, category);
}

export function rankPlaces(places: PlaceResult[], category: PlaceCategory): PlaceResult[] {
  const copy = [...places];
  if (category === "emergency_vets") {
    copy.sort((a, b) => {
      const emDiff = Number(Boolean(b.is_emergency)) - Number(Boolean(a.is_emergency));
      if (emDiff !== 0) return emDiff;
      return a.distance_km - b.distance_km;
    });
    return copy;
  }
  if (category === "parks") {
    copy.sort((a, b) => {
      const dpDiff = Number(Boolean(b.is_dog_park)) - Number(Boolean(a.is_dog_park));
      if (dpDiff !== 0) return dpDiff;
      return a.distance_km - b.distance_km;
    });
    return copy.slice(0, 20);
  }
  copy.sort((a, b) => a.distance_km - b.distance_km);
  return copy;
}

const overpassProvider: PlacesProvider = {
  name: "osm",
  async search(category, lat, lng, radiusMeters) {
    const query = buildOverpassQuery(category, lat, lng, radiusMeters);
    let lastErr: unknown = null;

    for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
      const endpoint = OVERPASS_ENDPOINTS[i];
      const timeoutMs = i < OVERPASS_ENDPOINTS.length - 1 ? 8000 : 18000;
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": USER_AGENT,
            Accept: "application/json",
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
          lastErr = new Error(`Overpass ${endpoint} returned ${res.status}`);
          continue;
        }
        const json = await res.json();
        return normalizeOsmElements(json?.elements || [], category, lat, lng);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("All Overpass endpoints failed");
  },
};

const GEOAPIFY_CATEGORY_MAP: Partial<Record<PlaceCategory, string>> = {
  vets: "pet.veterinary",
  emergency_vets: "pet.veterinary",
  pet_store: "pet.shop",
  grooming: "pet.service",
  boarding: "pet.service",
  shelters: "pet.service",
  parks: "leisure.park.dog_park,leisure.park",
  cafes: "catering.cafe,catering.restaurant",
};

function createGeoapifyProvider(apiKey: string): PlacesProvider {
  return {
    name: "geoapify",
    async search(category, lat, lng, radiusMeters) {
      const cats = GEOAPIFY_CATEGORY_MAP[category];
      if (!cats) return overpassProvider.search(category, lat, lng, radiusMeters);
      const r = radiusBucket(category, radiusMeters);
      const url = new URL("https://api.geoapify.com/v2/places");
      url.searchParams.set("categories", cats);
      url.searchParams.set("filter", `circle:${lng},${lat},${r}`);
      url.searchParams.set("bias", `proximity:${lng},${lat}`);
      url.searchParams.set("limit", category === "parks" ? "20" : "40");
      url.searchParams.set("apiKey", apiKey);
      if (category === "cafes") {
        url.searchParams.set("conditions", "dogs");
      }

      const res = await fetch(url.toString(), {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`Geoapify returned ${res.status}`);
      const json = await res.json();
      const features = json?.features || [];
      const list: PlaceResult[] = [];

      for (const f of features) {
        const props = f.properties || {};
        const coords = f.geometry?.coordinates;
        if (!coords || coords.length < 2) continue;
        const pLng = Number(coords[0]);
        const pLat = Number(coords[1]);
        const name = (props.name || "").trim();
        if (!name) continue;

        const rawTags: Record<string, string | undefined> = props.datasource?.raw || {};
        const placeId = props.datasource?.raw?.osm_id
          ? `osm:${props.datasource.raw.osm_type || "node"}/${props.datasource.raw.osm_id}`
          : `geoapify:${props.place_id}`;

        list.push({
          place_id: placeId,
          name,
          address: props.formatted || props.address_line2 || "",
          rating: null,
          user_ratings_total: null,
          lat: pLat,
          lng: pLng,
          distance_km: haversineKm(lat, lng, pLat, pLng),
          is_open: null,
          phone: props.contact?.phone || rawTags.phone || null,
          website: props.website || rawTags.website || null,
          opening_hours: props.opening_hours || rawTags.opening_hours || null,
          source: "geoapify",
          is_emergency:
            category === "emergency_vets" || category === "vets"
              ? isEmergencyVetTags({ ...rawTags, name, opening_hours: props.opening_hours })
              : undefined,
          is_dog_park:
            category === "parks"
              ? (props.categories || []).includes("leisure.park.dog_park")
              : undefined,
        });
      }

      return rankPlaces(list, category);
    },
  };
}

export function getServiceClient(): SupabaseClient | null {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function extractClientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

async function hashIp(ip: string): Promise<string> {
  const salt = Deno.env.get("DINOFY_IP_SALT") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "petosauras-places";
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface SearchPlacesResponse {
  places: PlaceResult[];
  provider: "osm" | "geoapify";
  cache_hit: boolean;
  stale?: boolean;
  attribution: string;
  rate_limited?: boolean;
  upstream_unavailable?: boolean;
}

export async function searchPlacesWithCache(
  req: Request,
  category: PlaceCategory,
  lat: number,
  lng: number,
  radiusMeters: number,
): Promise<SearchPlacesResponse> {
  const supabase = getServiceClient();
  const cacheKey = buildCacheKey(category, lat, lng, radiusMeters);
  const latCell = roundCoord(lat);
  const lngCell = roundCoord(lng);
  const bucket = radiusBucket(category, radiusMeters);

  let staleRow: { payload: PlaceResult[]; provider: "osm" | "geoapify" } | null = null;

  if (supabase) {
    const { data: cached } = await supabase
      .from("places_cache")
      .select("payload, provider, fetched_at")
      .eq("cache_key", cacheKey)
      .maybeSingle();

    if (cached && Array.isArray(cached.payload)) {
      const age = Date.now() - new Date(cached.fetched_at).getTime();
      const recomputed = (cached.payload as PlaceResult[]).map((p) => ({
        ...p,
        distance_km: haversineKm(lat, lng, p.lat, p.lng),
      }));
      const ranked = rankPlaces(recomputed, category);
      const provider = (cached.provider === "geoapify" ? "geoapify" : "osm") as "osm" | "geoapify";
      if (age < PLACES_TTL_MS) {
        return {
          places: ranked,
          provider,
          cache_hit: true,
          attribution: OSM_ATTRIBUTION,
        };
      }
      staleRow = { payload: ranked, provider };
    }

    // Enforce per-IP hourly limit for uncached lookups
    const ipHash = await hashIp(extractClientIp(req));
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabase
      .from("places_lookup_log")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", oneHourAgo);

    if ((count ?? 0) >= UNCACHED_IP_HOURLY_LIMIT) {
      if (staleRow) {
        return {
          places: staleRow.payload,
          provider: staleRow.provider,
          cache_hit: true,
          stale: true,
          attribution: OSM_ATTRIBUTION,
        };
      }
      return {
        places: [],
        provider: "osm",
        cache_hit: false,
        attribution: OSM_ATTRIBUTION,
        rate_limited: true,
      };
    }

    await supabase.from("places_lookup_log").insert({ ip_hash: ipHash });
  }

  const geoapifyKey = Deno.env.get("GEOAPIFY_API_KEY");
  const providers: PlacesProvider[] = geoapifyKey
    ? [createGeoapifyProvider(geoapifyKey), overpassProvider]
    : [overpassProvider];

  let lastErr: unknown = null;
  for (const provider of providers) {
    try {
      const places = await provider.search(category, lat, lng, bucket);
      if (supabase) {
        await supabase.from("places_cache").upsert(
          {
            cache_key: cacheKey,
            category,
            lat_cell: latCell,
            lng_cell: lngCell,
            radius: bucket,
            payload: places,
            provider: provider.name,
            fetched_at: new Date().toISOString(),
          },
          { onConflict: "cache_key" },
        );
      }
      return {
        places,
        provider: provider.name,
        cache_hit: false,
        attribution: OSM_ATTRIBUTION,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  if (staleRow) {
    return {
      places: staleRow.payload,
      provider: staleRow.provider,
      cache_hit: true,
      stale: true,
      attribution: OSM_ATTRIBUTION,
    };
  }

  void lastErr;
  return {
    places: [],
    provider: "osm",
    cache_hit: false,
    attribution: OSM_ATTRIBUTION,
    upstream_unavailable: true,
  };
}

function parsePhotonFeature(f: any): GeocodeResult | null {
  const coords = f?.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const p = f.properties || {};
  const name = p.name || p.city || p.town || p.village || p.county || p.state || "";
  const city = p.city || p.town || p.village || (p.osm_value === "city" ? p.name : null) || null;
  const state = p.state || null;
  const country = p.country || null;
  const country_code = p.countrycode ? String(p.countrycode).toUpperCase() : null;
  const parts = Array.from(new Set([name, city, state, country].filter(Boolean)));
  return {
    name: name || parts[0] || "Location",
    city,
    state,
    country,
    country_code,
    lat,
    lng,
    label: parts.join(", "),
  };
}

export async function geocodeForward(
  query: string,
  biasLat?: number,
  biasLng?: number,
): Promise<{ results: GeocodeResult[]; cache_hit: boolean }> {
  const norm = query.trim().toLowerCase().replace(/\s+/g, " ");
  const biasKey =
    typeof biasLat === "number" && typeof biasLng === "number"
      ? `:${Math.round(biasLat)}:${Math.round(biasLng)}`
      : "";
  const cacheKey = `fwd:${norm}${biasKey}`;
  const supabase = getServiceClient();

  let stale: GeocodeResult[] | null = null;
  if (supabase) {
    const { data } = await supabase
      .from("geocode_cache")
      .select("payload, fetched_at")
      .eq("cache_key", cacheKey)
      .maybeSingle();
    if (data && Array.isArray(data.payload)) {
      const age = Date.now() - new Date(data.fetched_at).getTime();
      if (age < GEOCODE_TTL_MS) {
        return { results: data.payload as GeocodeResult[], cache_hit: true };
      }
      stale = data.payload as GeocodeResult[];
    }
  }

  try {
    let results: GeocodeResult[] | null = null;
    try {
      const url = new URL(`${PHOTON_BASE}/api`);
      url.searchParams.set("q", query.trim());
      url.searchParams.set("limit", "5");
      url.searchParams.set("lang", "en");
      if (typeof biasLat === "number" && typeof biasLng === "number") {
        url.searchParams.set("lat", String(biasLat));
        url.searchParams.set("lon", String(biasLng));
      }
      const res = await fetch(url.toString(), {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json = await res.json();
        results = (json?.features || [])
          .map(parsePhotonFeature)
          .filter((x: GeocodeResult | null): x is GeocodeResult => x !== null);
      }
    } catch {
      // fall through to Open-Meteo geocoding
    }

    if (!results) {
      const fallbackUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
      fallbackUrl.searchParams.set("name", query.trim());
      fallbackUrl.searchParams.set("count", "5");
      fallbackUrl.searchParams.set("language", "en");
      fallbackUrl.searchParams.set("format", "json");
      const fbRes = await fetch(fallbackUrl.toString(), {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!fbRes.ok) throw new Error(`Geocoding fallback returned ${fbRes.status}`);
      const fbJson = await fbRes.json();
      results = (fbJson?.results || []).map((r: any) => {
        const name = r.name || "Location";
        const state = r.admin1 || null;
        const country = r.country || null;
        const country_code = r.country_code ? String(r.country_code).toUpperCase() : null;
        const parts = Array.from(new Set([name, state, country].filter(Boolean)));
        return {
          name,
          city: name,
          state,
          country,
          country_code,
          lat: Number(r.latitude),
          lng: Number(r.longitude),
          label: parts.join(", "),
        };
      });
    }

    const finalResults = results ?? [];
    if (supabase) {
      await supabase.from("geocode_cache").upsert(
        { cache_key: cacheKey, payload: finalResults, fetched_at: new Date().toISOString() },
        { onConflict: "cache_key" },
      );
    }
    return { results: finalResults, cache_hit: false };
  } catch (err) {
    if (stale) return { results: stale, cache_hit: true };
    throw err;
  }
}

export async function geocodeReverse(
  lat: number,
  lng: number,
): Promise<{ result: GeocodeResult | null; cache_hit: boolean }> {
  const cacheKey = `rev:${roundCoord(lat).toFixed(2)}:${roundCoord(lng).toFixed(2)}`;
  const supabase = getServiceClient();

  let stale: GeocodeResult | null = null;
  if (supabase) {
    const { data } = await supabase
      .from("geocode_cache")
      .select("payload, fetched_at")
      .eq("cache_key", cacheKey)
      .maybeSingle();
    if (data && data.payload) {
      const age = Date.now() - new Date(data.fetched_at).getTime();
      if (age < GEOCODE_TTL_MS) {
        return { result: data.payload as GeocodeResult, cache_hit: true };
      }
      stale = data.payload as GeocodeResult;
    }
  }

  try {
    let result: GeocodeResult | null = null;
    let ok = false;
    try {
      const url = new URL(`${PHOTON_BASE}/reverse`);
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lng));
      url.searchParams.set("lang", "en");
      const res = await fetch(url.toString(), {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json = await res.json();
        result = parsePhotonFeature(json?.features?.[0]) || null;
        ok = true;
      }
    } catch {
      // fall through
    }

    if (!ok) {
      const bdcUrl = new URL("https://api-bdc.io/data/reverse-geocode-client");
      bdcUrl.searchParams.set("latitude", String(lat));
      bdcUrl.searchParams.set("longitude", String(lng));
      bdcUrl.searchParams.set("localityLanguage", "en");
      const bRes = await fetch(bdcUrl.toString(), {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!bRes.ok) throw new Error(`Reverse geocode fallback returned ${bRes.status}`);
      const bJson = await bRes.json();
      const city = bJson.city || bJson.locality || null;
      const state = bJson.principalSubdivision || null;
      const country = bJson.countryName || null;
      const country_code = bJson.countryCode ? String(bJson.countryCode).toUpperCase() : null;
      const name = city || state || country || "Location";
      const parts = Array.from(new Set([name, state, country].filter(Boolean)));
      result = {
        name,
        city,
        state,
        country,
        country_code,
        lat,
        lng,
        label: parts.join(", "),
      };
    }

    if (supabase && result) {
      await supabase.from("geocode_cache").upsert(
        { cache_key: cacheKey, payload: result, fetched_at: new Date().toISOString() },
        { onConflict: "cache_key" },
      );
    }
    return { result, cache_hit: false };
  } catch (err) {
    if (stale) return { result: stale, cache_hit: true };
    throw err;
  }
}