ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS signup_source jsonb;

CREATE TABLE IF NOT EXISTS public.dinofy_usage_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  ip_hash text,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.dinofy_usage_log TO service_role;

ALTER TABLE public.dinofy_usage_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS dinofy_usage_log_ip_created_idx
  ON public.dinofy_usage_log (ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS dinofy_usage_log_user_created_idx
  ON public.dinofy_usage_log (user_id, created_at DESC);

DROP POLICY IF EXISTS "Creators insert competitions" ON public.competitions;
DROP POLICY IF EXISTS "Creators update own competitions" ON public.competitions;
DROP POLICY IF EXISTS "Creators delete own competitions" ON public.competitions;
DROP POLICY IF EXISTS "Creators read own competitions" ON public.competitions;