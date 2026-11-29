# Nearby worldwide on free services (no Google)

## Goal
Vets, SOS vets, parks, pet shops, grooming, boarding, shelters, pet-friendly cafes and breeders work in India, Europe and the US using OpenStreetMap data, free geocoding and free map tiles. All Google Places/Geocoding/Static Maps calls and the GOOGLE_PLACES_API_KEY dependency are removed.

## What users will see
- Location detected automatically; if denied, a worldwide city search with suggestions.
- Results sorted by distance (miles in US/UK, km elsewhere), no stars when there is no rating, Call and Directions buttons.
- A small interactive map (loads after the list) and "© OpenStreetMap contributors" credit wherever results or map appear.
- Curated places shown as "Petosauras pick" when inside the search area.
- When few results: "We found X places. Know a great vet nearby? Suggest it" opening the existing Add Listing sheet.
- Breeders: friendly empty state where OSM has none.

## Build order
1. Database: places_cache and geocode_cache tables, plus a lookup log for the per-IP limit.
2. Shared places module (providers, tag mapping, caching, rate limit).
3. New geocode function; rewrite the three nearby functions on the shared module.
4. Shared client helpers (distance units, directions link, attribution, map).
5. Update PlayScreen, SosScreen, VetNearMeScreen, BudgetCalculatorScreen, NearbyListings.
6. Analytics events.
7. Test run across 7 cities x all categories and report counts.

## Technical details

### Migration
- `places_cache` (cache_key text PK, category, lat_cell numeric, lng_cell numeric, radius int, payload jsonb, provider text, fetched_at timestamptz). GRANT ALL to service_role only; RLS on, no policies for anon/authenticated.
- `geocode_cache` (cache_key text PK = mode + normalized query or rounded lat/lng + bias cell, payload jsonb, fetched_at). Same grants/RLS. TTL 30 days.
- `places_lookup_log` (id, ip_hash, created_at, index on ip_hash, created_at). Service role only; used for 30 uncached lookups/hour/IP (hash salted like DinoFy).

### supabase/functions/_shared/places.ts
- `PlacesProvider` interface `search(category, lat, lng, radius) -> Place[]`.
- Order: Geoapify if `GEOAPIFY_API_KEY` set, else Overpass (`overpass-api.de` then `overpass.private.coffee`), 20s abort, `[out:json][timeout:15]`, `nwr(around:r)`, `out center tags 40;`, User-Agent `Petosauras/1.0 (+https://petosauras.com; petosauras@gmail.com)`.
- Tag mapping as specified (vets; SOS ranks `opening_hours~24/7` or `emergency=yes` first; shop=pet; pet_grooming + shop=pet&grooming=yes; animal_boarding; animal_shelter; dog_park then park, max 20, radius capped 3 km; cafe|restaurant with dog=yes|outside|leashed; craft=animal_breeder else []).
- Normalizer to the existing shape: `place_id "osm:node/123"`, name, address from addr:* tags, rating/user_ratings_total/is_open null, lat/lng (center for ways), distance_km (haversine), phone, website, opening_hours, source "osm". Response adds `attribution`, `provider`, `cache_hit`.
- Cache key = category + lat/lng rounded to 2 dp + radius bucket (1/3/5/10/25 km). TTL 14 days; on provider failure serve stale; IP limit applies only to uncached lookups.
- Breeder fallback to nearby_listings/curated rows kept if the current function already does that.

### supabase/functions/geocode (new, public, Zod-validated)
- `?q=` (min 3 chars) -> Photon `/api?q=&limit=5[&lat&lon]`; `?lat&lng` -> Photon `/reverse`. Returns `{ name, city, state, country, country_code, lat, lng }`. Cached; never Nominatim.

### Existing functions
- fetch-nearby-places, fetch-nearby-vets, fetch-nearby-breeders keep names and input params, become thin wrappers on the shared module; drop ", India" and Google calls. Static map URLs removed from responses.
- Function registration in config.toml kept; add `geocode`.

### Client
- `src/lib/geo.ts`: `useDebouncedGeocode` (400 ms, min 3), `formatDistance(km, countryCode)` (mi for US/GB), `directionsUrl(lat,lng)` (maps.apple.com on iOS, Google universal link elsewhere), `telUrl`.
- `src/components/nearby/OsmAttribution.tsx`, `NearbyMap.tsx` (lazy `maplibre-gl`, OpenFreeMap `liberty` style, worker URL set via `setWorkerUrl`), `CityPicker.tsx` (geocode autocomplete + "Use my location").
- Hide rating stars when null; merge `pet_friendly_places` within radius with "Petosauras pick" badge (deduped by name+proximity).
- Remove "across India"/`profile.city || "India"` defaults in PlayScreen and India city lists in NearbyListings; fallback label becomes "near you".
- Suggest CTA opens existing `AddNearbyListingSheet` with category prefilled.
- Analytics: `nearby_search {category, country, provider, cache_hit}`, `nearby_result_click {category}`, `nearby_directions_click`, `nearby_suggest_place`.
- Dependency: `maplibre-gl`.

### Tests
- Deno unit tests for tag mapping/query builder, address builder, cache key bucketing, SOS ranking.
- Live run: every category for Bengaluru, Mumbai, Dublin, London, Berlin, New York, Austin (~63 Overpass calls, spread out, results cached) with a count table and empty categories flagged.

## What you need to configure
- Nothing required. Optional: `GEOAPIFY_API_KEY` secret (free 3,000 req/day) for faster, more reliable results.
- After rollout, you may delete the `GOOGLE_PLACES_API_KEY` secret.

## Optional ideas
- Nightly warm-up of the cache for top cities (would add one scheduled job).
