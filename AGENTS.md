# Agent rules

- Read PROJECT_AI_NOTES.md before doing major work.
- Prefer small diffs.
- Ask before touching secrets, .env, deployment, infra, auth, billing.
- Follow existing code style.
- Update PROJECT_AI_NOTES.md at meaningful checkpoints.

## Current Focus — 2026-12-23

### Completato (sessione 23/12/2026)
- **Calendario gare FITRI 2027**: `mtt_api_scraper.py` e `parse_gare_file.py` resi parametrici per anno (`--year`/`-y`, default corrente). `app/src/races_full.json` rigenerato con 85 gare 2027 (580 totali, 16 rimosse). Committato su `main` (commit `bb1451a`) e **deployato su Vercel produzione** (deployment `dpl_7hsGmow9kZ7ipUxtKExqngNpghrq`, `READY` su `triathlon-planner-saas.vercel.app`).
- **Fix catch-up cron**: fix già in produzione da sessione 22/12 (L3 applicata, Edge v93, PR #19 mergeata, smoke test verde). Nessuna modifica aggiuntiva in questa sessione.
- **Filtri sport**: aggiunti "Aquathlon" e "Swim Run" in `app/src/pages/DashboardPage.tsx`; rinominato filtro "Winter" → "Winter Triathlon". 
- **Fix header**: rimosso `truncate` e aumentato `max-w` da 120/200px a 240/320px in `app/src/components/Header.tsx` così il nome atleta non è più troncato.
- **Merge e deploy produzione**: branch `feat/mtt-filtri-sport-aquathlon-swimrun` mergato su `main` (merge commit `3111cdd`), poi checkpoint documentali committati (commit `8edefe2`). Deploy Vercel produzione completato (deployment `dpl_78F9oGMthASP3DkAU6uXbrCumCsH`, `READY` su `triathlon-planner-saas.vercel.app`).
- **Checkpoint documentale**: `PROJECT_AI_NOTES.md` e `docs/project/project-status.json` aggiornati con il deploy dei filtri sport e fix header (commit `8edefe2` su `main`).

### Da completare
- **Approvazione/invio W1/2027**: entro domenica 3/1/2027 (draft id `b958c679-…`, `numerical=ok`). Se non approvata esplicitamente, il cron del 3/1 non invia né genera W2/2027.
- **W52/2026**: bozza `4d1377cf-…` resta in `draft`, nessun invio previsto.
- **Automazione push MyWhoosh**: nessun wiring workflow attivo; push manuale.
- **Rampe reali nel converter automatico**: potenze hardcoded da verificare sulla prescrizione MTT.
- **Step C**: OCR 119 file scansionati (archivio allenamenti) e iniezione nel prompt LLM.
- **Immagini + testo** nei workout; proprietario definitivo del bot.

### Prossimo step operativo
- Verificare W1/2027 dall'app (`triathlon-planner-saas.vercel.app/admin`) prima di domenica 3/1/2027; approvare se necessario. Nessuna azione Git prevista per questa chiusura (working tree pulito, branch allineato a remoto).
