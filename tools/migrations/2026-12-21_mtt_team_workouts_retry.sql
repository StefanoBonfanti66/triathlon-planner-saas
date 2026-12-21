-- Migrazione L3: colonne retry e logging errore su team_workouts.
-- Ordine deploy: applicare questa migrazione PRIMA del merge del workflow
-- fix/mtt-telegram-retry-freshness e del deploy della Edge Function.
-- Compatibile: ADD COLUMN IF NOT EXISTS è un no-op se le colonne esistono già.

-- UP
ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;

-- CHECK: retry_count compreso tra 0 e 3 (max retry consentiti)
ALTER TABLE public.team_workouts
  ADD CONSTRAINT team_workouts_retry_count_range
  CHECK (retry_count >= 0 AND retry_count <= 3);

-- Indice per query di retry veloci
CREATE INDEX IF NOT EXISTS idx_team_workouts_retry
  ON public.team_workouts(team_id, year, week_number, status, retry_count);

COMMENT ON COLUMN public.team_workouts.retry_count IS 'Numero di tentativi di invio falliti (max 3).';
COMMENT ON COLUMN public.team_workouts.last_error IS 'Ultimo errore di invio (sanitizzato, senza segreti).';
COMMENT ON COLUMN public.team_workouts.last_attempt_at IS 'Timestamp dell\'ultimo tentativo di invio.';

-- DOWN (eseguire solo in rollback pianificato, dopo aver rimosso il workflow)
-- ALTER TABLE public.team_workouts DROP CONSTRAINT IF EXISTS team_workouts_retry_count_range;
-- DROP INDEX IF EXISTS idx_team_workouts_retry;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS retry_count;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS last_error;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS last_attempt_at;
