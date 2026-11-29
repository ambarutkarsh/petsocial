-- 1. places_cache
CREATE TABLE IF NOT EXISTS public.places_cache (
  cache_key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  lat_cell NUMERIC NOT NULL,
  lng_cell NUMERIC NOT NULL,
  radius INTEGER NOT NULL,
  payload JSONB NOT NULL,
  provider TEXT NOT NULL DEFAULT 'osm',
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT ALL ON public.places_cache TO service_role;
ALTER TABLE public.places_cache ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS places_cache_category_fetched_idx
  ON public.places_cache (category, fetched_at DESC);

-- 2. geocode_cache
CREATE TABLE IF NOT EXISTS public.geocode_cache (
  cache_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  fetched_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT ALL ON public.geocode_cache TO service_role;
ALTER TABLE public.geocode_cache ENABLE ROW LEVEL SECURITY;

-- 3. places_lookup_log (per-IP hourly limit for uncached lookups)
CREATE TABLE IF NOT EXISTS public.places_lookup_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT ALL ON public.places_lookup_log TO service_role;
ALTER TABLE public.places_lookup_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS places_lookup_log_ip_created_idx
  ON public.places_lookup_log (ip_hash, created_at DESC);
