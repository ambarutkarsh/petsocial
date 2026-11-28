CREATE POLICY "Admins read dinofy usage log"
  ON public.dinofy_usage_log
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admin full access competitions" ON public.competitions;
DROP POLICY IF EXISTS "Competitions readable when active" ON public.competitions;

CREATE POLICY "Anyone reads active competitions or admin reads all"
  ON public.competitions
  FOR SELECT
  TO public
  USING (status = 'active' OR public.is_admin());

CREATE POLICY "Admin inserts competitions"
  ON public.competitions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admin updates competitions"
  ON public.competitions
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admin deletes competitions"
  ON public.competitions
  FOR DELETE
  TO authenticated
  USING (public.is_admin());