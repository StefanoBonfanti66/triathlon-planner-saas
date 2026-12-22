-- Migrazione L3: colonne retry e logging errore su team_workouts.
-- Ordine deploy OBBLIGATORIO: applicare questa migrazione PRIMA del merge
-- del workflow fix/mtt-telegram-retry-freshness e del deploy della Edge Function.
-- Senza L3, le colonne retry_count/last_error/last_attempt_at mancano e
-- il workflow opera in modalità compatibilità pre-L3 (retry_count sempre 0,
-- nessun logging errore persistente).
--
-- Idempotente: eseguibile più volte in sicurezza.
-- Transazionale: ogni blocco DO è atomico.

-- PRECHECK DIAGNOSTICA: stato attuale colonne e vincoli prima della migrazione
DO $$
DECLARE
  col_retry text;
  col_last_error text;
  col_last_attempt text;
  chk_status text;
  chk_retry text;
BEGIN
  SELECT column_name INTO col_retry FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'team_workouts' AND column_name = 'retry_count';
  SELECT column_name INTO col_last_error FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'team_workouts' AND column_name = 'last_error';
  SELECT column_name INTO col_last_attempt FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'team_workouts' AND column_name = 'last_attempt_at';
  SELECT conname INTO chk_status FROM pg_constraint
    WHERE conrelid = 'public.team_workouts'::regclass AND conname = 'team_workouts_status_valid';
  SELECT conname INTO chk_retry FROM pg_constraint
    WHERE conrelid = 'public.team_workouts'::regclass AND conname = 'team_workouts_retry_count_range';

  RAISE NOTICE 'PRECHECK L3: retry_count=%, last_error=%, last_attempt_at=%, chk_status=%, chk_retry=%',
    col_retry, col_last_error, col_last_attempt, chk_status, chk_retry;

  IF col_retry IS NULL OR col_last_error IS NULL OR col_last_attempt IS NULL THEN
    RAISE NOTICE 'ATTENZIONE: colonne mancanti. Applicare UP prima del deploy del workflow.';
  END IF;
END $$;

-- UP
BEGIN;

-- Colonne (idempotenti tramite IF NOT EXISTS)
ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS last_error TEXT;

ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;

-- CHECK stato valido (inclusa 'sending'), idempotente tramite DO/pg_constraint.
-- Rimuove il vincolo legacy 'team_workouts_status_check' (senza 'sending'),
-- che altrimenti respingerebbe lo stato 'sending' richiesto dal claim atomico.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'team_workouts_status_valid'
      AND conrelid = 'public.team_workouts'::regclass
  ) THEN
    ALTER TABLE public.team_workouts
      ADD CONSTRAINT team_workouts_status_valid
      CHECK (status IN ('draft', 'approved', 'scheduled', 'sending', 'sent', 'error'));
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'team_workouts_status_check'
      AND conrelid = 'public.team_workouts'::regclass
  ) THEN
    ALTER TABLE public.team_workouts DROP CONSTRAINT team_workouts_status_check;
  END IF;
END $$;

-- CHECK retry_count tra 0 e 3, idempotente tramite DO/pg_constraint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'team_workouts_retry_count_range'
      AND conrelid = 'public.team_workouts'::regclass
  ) THEN
    ALTER TABLE public.team_workouts
      ADD CONSTRAINT team_workouts_retry_count_range
      CHECK (retry_count >= 0 AND retry_count <= 3);
  END IF;
END $$;

-- Indice per query di retry veloci
CREATE INDEX IF NOT EXISTS idx_team_workouts_retry
  ON public.team_workouts(team_id, year, week_number, status, retry_count);

COMMENT ON COLUMN public.team_workouts.retry_count IS 'Numero di tentativi di invio falliti (max 3).';
COMMENT ON COLUMN public.team_workouts.last_error IS 'Ultimo errore di invio (sanitizzato, senza segreti).';
COMMENT ON COLUMN public.team_workouts.last_attempt_at IS 'Timestamp dell''ultimo tentativo di invio.';

-- BACKFILL: assegna retry_count=0 ai record esistenti che non lo hanno (pre-L3)
DO $$
BEGIN
  UPDATE public.team_workouts
    SET retry_count = 0
    WHERE retry_count IS NULL;
  RAISE NOTICE 'BACKFILL L3: % record aggiornati con retry_count=0', FOUND;
END $$;

-- DOPPIA STAGING OUTPUT: conferma stato post-migrazione
DO $$
DECLARE
  tot int;
  err int;
  snd int;
BEGIN
  SELECT count(*) INTO tot FROM public.team_workouts;
  SELECT count(*) INTO err FROM public.team_workouts WHERE status = 'error';
  SELECT count(*) INTO snd FROM public.team_workouts WHERE status = 'sent';
  RAISE NOTICE 'STAGING L3 POST: total=%, error=%, sent=%', tot, err, snd;
END $$;

COMMIT;

-- DOWN (eseguire solo in rollback pianificato, dopo aver rimosso il workflow)
-- BEGIN;
-- DO $$
-- BEGIN
--   IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'team_workouts_retry_count_range') THEN
--     ALTER TABLE public.team_workouts DROP CONSTRAINT team_workouts_retry_count_range;
--   END IF;
--   IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'team_workouts_status_valid') THEN
--     ALTER TABLE public.team_workouts DROP CONSTRAINT team_workouts_status_valid;
--   END IF;
-- END $$;
-- DROP INDEX IF EXISTS idx_team_workouts_retry;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS retry_count;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS last_error;
-- ALTER TABLE public.team_workouts DROP COLUMN IF EXISTS last_attempt_at;
-- COMMIT;
