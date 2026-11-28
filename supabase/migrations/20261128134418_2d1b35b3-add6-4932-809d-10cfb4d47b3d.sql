ALTER TABLE public.dinofy_usage_log
  ADD COLUMN IF NOT EXISTS status text;

CREATE INDEX IF NOT EXISTS dinofy_usage_log_guest_created_idx
  ON public.dinofy_usage_log (created_at DESC)
  WHERE user_id IS NULL;