-- Migrazione L3: aggiunge colonne per retry e logging errore su team_workouts.
-- Applicare PRIMA del deploy del workflow fix/mtt-telegram-retry-freshness.
-- Compatibile: se le colonne esistono già (IF NOT EXISTS), è un no-op sicuro.

ALTER TABLE public.team_workouts
  ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;

-- Indice opzionale per query di retry veloci
CREATE INDEX IF NOT EXISTS idx_team_workouts_retry ON public.team_workouts(team_id, year, week_number, status, retry_count);

COMMENT ON COLUMN public.team_workouts.retry_count IS 'Numero di tentativi di invio falliti (max 3).';
COMMENT ON COLUMN public.team_workouts.last_error IS 'Ultimo errore di invio (sanitizzato, senza segreti).';
COMMENT ON COLUMN public.team_workouts.last_attempt_at IS 'Timestamp dell'ultimo tentativo di invio.';
