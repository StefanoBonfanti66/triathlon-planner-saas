-- Migrazione L3: colonne retry e logging errore su team_workouts.
-- Ordine deploy OBBLIGATORIO: applicare questa migrazione PRIMA del merge
-- del workflow fix/mtt-telegram-retry-freshness e del deploy della Edge Function.
-- Senza L3, le colonne retry_count/last_error/last_attempt_at mancano e
-- il workflow opera in modalità compatibilità pre-L3 (retry_count sempre 0,
-- nessun logging errore persistente).
--
-- Questa migration è idempotente (ADD COLUMN IF NOT EXISTS) e transazionale
-- per singolo statement DDL in Postgres.

-- UP
BEGIN;

ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS last_error TEXT;

ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;

-- CHECK: stato valido nel flusso di invio
ALTER TABLE public.team_workouts
  ADD CONSTRAINT IF NOT EXISTS team_workouts_status_valid
  CHECK (status IN ('draft', 'approved', 'scheduled', 'sending', 'sent', 'error'));

-- CHECK: retry_count compreso tra 0 e 3 (max retry consentiti)
ALTER TABLE public.team_workouts
  ADD CONSTRAINT IF NOT EXISTS team_workouts_retry_count_range
  CHECK (retry_count >= 0 AND retry_count <= 3);

-- Indice per query di retry veloci
CREATE INDEX IF NOT EXISTS idx_team_workouts_retry
  ON public.team_workouts(team_id, year, week_number, status, retry_count);

COMMENT ON COLUMN public.team_workouts.retry_count IS 'Numero di tentativi di invio falliti (max 3).';
COMMENT ON COLUMN public.team_workouts.last_error IS 'Ultimo errore di invio (sanitizzato, senza segreti).';
COMMENT ON COLUMN public.team_workouts.last_attempt_at IS 'Timestamp dell\'ultimo tentativo di invio.';

COMMIT;

-- DOWN (eseguire solo in rollback pianificato, dopo aver rimosso il workflow)
-- BEGIN;
-- ALTER TABLE public.team_workouts DROP CONSTRAINT IF EXISTS team_workouts_retry_count_range;
-- ALTER TABLE public.team_workouts DROP CONSTRAINT IF EXISTS team_workouts_status_valid;
-- DROP INDEX IF EXISTS idx_team_workouts_retry;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS retry_count;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS last_error;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS last_attempt_at;
-- COMMIT;
