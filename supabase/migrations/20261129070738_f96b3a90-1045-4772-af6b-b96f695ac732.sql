CREATE POLICY "Service role manages places_cache"
  ON public.places_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role manages geocode_cache"
  ON public.geocode_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role manages places_lookup_log"
  ON public.places_lookup_log
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
