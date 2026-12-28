# Agent rules

- Read PROJECT_AI_NOTES.md before doing major work.
- Prefer small diffs.
- Ask before touching secrets, .env, deployment, infra, auth, billing.
- Follow existing code style.
- Update PROJECT_AI_NOTES.md at meaningful checkpoints.

## Current Focus — 2026-12-28

### Completato (sessione 27/12–28/12/2026)
- **Fix workflow settimane target mancante** (branch `fix/mtt-workflow-missing-week`, PR #20): `handleMissingTarget()` in `app/lib/mtt-weekly-send.js` genera bozza draft quando la settimana target non ha record, invece di terminare no-op. Review di Elvira: prima di generare, controllo se esiste già un record in QUALSIASI stato (incluso `sent`); se esiste, skip con avviso Telegram e nessun invoke della Edge Function.
- **Test**: 73/73 `workflow-freshness.test.js` + 12/12 `workflow-integration.test.js` PASS (incluse 3 test su `handleMissingTarget`).
- **Merge ff-only**: `triathlon-planner-saas` (a72ba98→8b35ee4, 0/38) e `zbn-ops-dashboard` (0618f8f→f0c6e9c, 0/11) allineati a origin/main.
- Tutti i 3 commit della fix pushati su `origin/fix/mtt-workflow-missing-week`; PR #20 aperta su GitHub, nessun merge automatico.

### Da completare
- **Approvazione/invio W1/2027**: entro domenica 3/1/2027 (draft id `b958c679-…`, `numerical=ok`). Se non approvata esplicitamente, il cron del 3/1 non invia né genera W2/2027.
- **W52/2026**: bozza `4d1377cf-…` resta in `draft`, nessun invio previsto.
- **Automazione push MyWhoosh**: nessun wiring workflow attivo; push manuale.
- **Rampe reali nel converter automatico**: potenze hardcoded da verificare sulla prescrizione MTT.
- **Step C**: OCR 119 file scansionati (archivio allenamenti) e iniezione nel prompt LLM.
- **Immagini + testo** nei workout; proprietario definitivo del bot.

### Prossimo step operativo
- Approvare W1/2027 dall'app admin prima di domenica 3/1/2027; poi merge PR #20 su main dopo smoke test (nessuna azione Git prevista per questa chiusura oltre al commit delle modifiche documentali).
