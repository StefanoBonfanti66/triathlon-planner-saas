# Agent rules

- Read PROJECT_AI_NOTES.md before doing major work.
- Prefer small diffs.
- Ask before touching secrets, .env, deployment, infra, auth, billing.
- Follow existing code style.
- Update PROJECT_AI_NOTES.md at meaningful checkpoints.

## Current Focus — 2026-12-22

### Completato (sessione 22/12/2026)
- **Diagnosi mancato invio domenicale**: causa doppia individuata (1) guardia `romeHour < 16` che confonde cron in ritardo con cron anticipato (caso 13/12→14/12); (2) generazione settimana successiva vincolata a `approved.length > 0` → domenica saltata spezza la catena (caso 20/12, W52 inesistente).
- **Fix catch-up cron**: `app/lib/mtt-weekly-send.js` con `scheduledRunDecision(now)` (skip prima di 14:00 UTC, skip prima cron DST tra 14:00-15:00, catch-up dalle 15:00 in poi incluso lunedì) e `shouldPrepareNextWeek(isScheduled, freshnessOk)`.
- **Workflow `.github/workflows/mtt-weekly-workouts.yml`**: sostituita guardia con `scheduledRunDecision`; `prepareNextWeek(target)` estratta e invocata su ogni uscita via `finish()`; notifiche Telegram esplicite su «nessun record» e «nessun workout approvato»; `node-version` 20→22.
- **Test**: `app/tests/workflow-freshness.test.js` 73/73 PASS; `app/tests/workflow-integration.test.js` 9/9 PASS (casi reali 13/12→14/12 e 20/12). YAML e JS embedded validati.
- **Migration L3 applicata** su Supabase (`tools/migrations/2026-12-21_mtt_team_workouts_retry.sql`): colonne `retry_count/last_error/last_attempt_at`, vincoli `team_workouts_retry_count_range` (0..3) e `team_workouts_status_valid` (include `'sending'`), indice `idx_team_workouts_retry`, drop idempotente vincolo legacy. Riesecuzione idempotente OK.
- **Edge Function `mtt-weekly-workouts` v93** deployata (`verify_jwt:false`), sorgente remota identica 4/4 al locale.
- **Secret GitHub**: `TELEGRAM_CHAT_ID=8167454134` (chat personale Stefano, bot `@zbn_ops_bot`).
- **Smoke test** (dispatch su `fix/mtt-telegram-retry-freshness`, run 51041196517): verde, Node v22.24.0, target W52/2026 senza record → notifica Telegram inviata senza errori, nessun invio né modifica DB.
- **Merge PR #19** su `origin/main` (merge commit `365de6a6`, tutti i check verdi).
- **W52/2026 generata come draft** (id `4d1377cf-a86f-4ab4-adf0-c83fb6663516`, `status=draft`) **senza invio** — decisione utente: atleti già su W51 inviata 21/12.
- **W53/2026 saltata**: nessuna generazione, nessun invio.
- **W1/2027 generata come draft** (id `b958c679-fb50-4a38-91b2-d7f0faddfaf8`, `status=draft`, `year=2027`, `week_number=1`, `generated_by=ai`, `numerical=ok`) **senza invio**. Approvazione richiesta entro domenica 3/1/2027: il workflow auto-approva solo draft con `numerical=ok`, ma se non approvata esplicitamente il cron del 3/1 non invierà nulla né genererà W2/2027.
- **Documentazione aggiornata**: `PROJECT_AI_NOTES.md` (sezione «Sessione 22 dicembre — decisione W52/W53 e bozza W1/2027») e `docs/project/project-status.json`. Commit `a6adc04` pushato su `origin/fix/mtt-telegram-retry-freshness`.

### Da completare
- **Approvazione/invio W1/2027**: entro domenica 3/1/2027 (draft id `b958c679-…`, `numerical=ok`). Se non approvata esplicitamente, il cron del 3/1 non invia né genera W2/2027.
- **W52/2026**: bozza `4d1377cf-…` resta in `draft`, nessun invio previsto.
- **Allineamento documenti su `main`**: `PROJECT_AI_NOTES.md` e `docs/project/project-status.json` sul branch contengono il rilascio completato; su `origin/main` sono alla versione pre-checkpoint. Da valutare merge successivo.
- **Automazione push MyWhoosh**: nessun wiring workflow attivo; push manuale.
- **Rampe reali nel converter automatico**: potenze hardcoded da verificare sulla prescrizione MTT.
- **Step C**: OCR 119 file scansionati (archivio allenamenti) e iniezione nel prompt LLM.
- **Immagini + testo** nei workout; proprietario definitivo del bot.

### Prossimo step operativo
- Verificare W1/2027 dall'app (`triathlon-planner-saas.vercel.app/admin`) prima di domenica 3/1/2027; approvare se necessario. Nessuna azione Git prevista per questa chiusura (working tree pulito, branch allineato a remoto).
