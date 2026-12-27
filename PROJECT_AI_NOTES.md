# Project: triathlon-planner-saas

## Obiettivo
- Piattaforma SaaS multi-tenancy per gestione calendario gare FITRI 2026 (triathlon).
- Team e atleti singoli: onboarding via join_code, piani gara, social ranking, notifiche Telegram.

## Stato attuale
- Versione 6.3.3, React 19 + TypeScript + Supabase + Vite + TailwindCSS.
- Deploy su Vercel con daily backup JSON su GitHub.
- Registrazione funzionante con trigger `handle_new_user` su `auth.users`.
- Ruolo `is_viewer` implementato e in produzione: 6 riferimenti nel bundle JS.
- Stato commerciale: `active` — rilascio gratuito permanente per Milano Triathlon Team (MTT). In previsione campagna pubblicitaria verso altre società di triathlon per acquisire nuovi utenti.

## Stack e vincoli
- Frontend: React 19 + TypeScript + Vite + TailwindCSS
- Backend: Supabase (Auth, Postgres RLS, Storage)
- Database: Postgres con RLS multi-tenancy
- Infra: Vercel + GitHub Actions (backup giornalieri + sync FITRI)
- Edge Function `invite-athlete` (v6) su Supabase per creazione atleti con invio invito email via Service Role
- Validazione lato client prima di chiamare Edge Functions
- Vincoli di piano/free tier: Supabase free tier, Vercel Hobby

## Decisioni prese
- [2026-05-12] La validazione del team_code in `Auth.tsx` è solo client-side → va rafforzata a livello database.
- [2026-05-12] Scelta di non modificare `Auth.tsx` (la validazione client-side esiste già e funge da UX), ma di blindare il DB con NOT NULL + trigger SECURITY DEFINER con RAISE EXCEPTION espliciti.
- [2026-05-12] Il trigger `handle_new_user` **non era presente nel repository** (solo su Supabase dashboard) → ora definito in `tools/fix_team_id_not_null.sql`.

## Storia progetto

### 24 giugno 2026
- Proposta commerciale CUS Propatria Milano inviata (free 2026 season) mai formalmente accettata. Il cliente non ha mai deciso di partire.
- Il progetto è **riattivato come commerciale** con rilascio gratuito permanente per Milano Triathlon Team (MTT).
- Infrastruttura: Deploy Vercel e Supabase attivi (free tier).
- Documentazione: status aggiornato in `docs/overview.md`, `docs/project/overview.md` e `AGENTS.md`.

## Lavoro svolto
### Sessione 13 maggio
- File creati: `tools/fix_team_id_not_null.sql`
- File modificati: `tools/security_v6.3_hardening.sql` (aggiunta RLS policy per bloccare insert anonimo diretto)
- Test eseguiti: `npm run build` — compilazione TypeScript + Vite build OK

### Sessione 28 maggio
- Verificato deploy Vercel: codice `is_viewer` già in produzione (bundle JS confermato)
- Test funzionale Jesse: utente `support-reply@stripe.com` (viewer) vede tutto, non modifica nulla
- Bug fix creazione atleta: email resa opzionale — se presente chiama Edge Function (auth + invito), se assente insert diretto in profiles (sola anagrafica). Label aggiornata a "Email (Opzionale, per invito)". Messaggi alert più chiari.
- Aggiornati `AGENTS.md` e `PROJECT_AI_NOTES.md` con stato corrente
- Bug creazione atleta verificato funzionante in produzione dall'utente ✅

### Sessione 28 maggio (2)
- Implementata `notify_upcoming_races()` — notifica Telegram 10 giorni prima di ogni gara per gli atleti iscritti via `user_plans`. Script in `tools/telegram_race_reminders.sql`. Deployata su Supabase.
- Birthday notifications: filtro per soli atleti attivi (`is_licensed OR is_licensed_fci OR is_member`) già deployato in sessione precedente.

### Sessione 10 giugno
- Standardizzazione documentale: migrati file sparsi in `docs/` secondo standard ZBN (`leads/`, `proposals/`, `project/`, `admin/`, `invoices/`).
- Creata stima economica di sviluppo: `docs/admin/stima-sviluppo.md` (valore stimato 20k, produzione 10k grazie a AI).
- Validazione tecnica: configurato Playwright con browser di sistema per test locale.

## File toccati
- `docs/admin/stima-sviluppo.md` (creato)
- `AGENTS.md` (aggiornato)
- `playwright.config.ts` (creato)
- `e2e/auth.spec.ts` (creato)

### Sessione 18 settembre
- **Nuova feature: Risultati FITRI in-app.** L'atleta iscritto a una gara passata può vedere il risultato reale (posizione, tempo, frazioni) integrato nel planner, senza aprire il sito myFITRI.
- Dati: gli endpoint risultato FITRI (`getClassificheAtleta/<anno>/<tessera>-FITRI`) sono pubblici senza auth (CORS aperto `access-control-allow-origin: *`).
- File creati: `app/src/fitri.ts` (client dati, parsing licenze, fetch, matching per data+località), `app/src/FitriResultBadge.tsx` (componente badge espandibile).
- File modificati: `app/src/pages/TeamCalendarPage.tsx` (risultati per ogni partecipante nelle gare passate del team), `app/src/pages/DashboardPage.tsx` (risultato personale per le "Le mie gare" passate).
- Note dati: licenze FITRI del team MTT estratte dal backup 2026-09-07 (`profiles.json`); formato API `<numeri>-FITRI`. Risposta con `classificaPartecipanti[]` contiene `idGara`, `data`, `localita`, `tempo`, `posizione`, `posizione_categoria`, `categoria`, `distanza`, `listaNomiColonneCustom/listaCampiCustom` (splits). Matching gara-planner: normalizzazione accenti + inizio stringa `localita` in `location`.
- Build TypeScript: `tsc --noEmit` OK, nessun errore.
- TODO aperto: test funzionale in locale (`npm run dev`), commit le modifiche, valutare link diretto al profilo FITRI dell'atleta (`/classificheprofilo/<tessera>`).

## Backlog idee (ripartenza lunedì)
Idee proposte il 18 settembre a valle della feature risultati FITRI. NESSUNA iniziata. Da prioritizzare lunedì.

1. **Card risultato condivisibile** — da `FitriResultBadge` genera una card PNG (posizione, tempo, splits) da condividere su WhatsApp/Instagram. Marketing gratuito del team MTT con ogni gara. Dati già disponibili lato client.
2. **Leaderboard interna MTT** — l'API FITRI restituisce già `puntiFitri`/`puntiGara`: classifica stagionale di squadra, "atleta del mese", confronto posizione di categoria tra compagni. Zero nuove chiamate API.
3. **Storico e PB personali** — la call è già per-anno: vista "tutte le stagioni" con PB per distanza (sprint/olimpico), miglior posizione di categoria, evoluzione nel tempo.
4. **Confronto splits con media di categoria** — per ogni frazione, "tuo run 29:46 vs media cat M5 32:05". Oggi si mostrano solo i propri splits; basterebbe chiedere un campione all'endpoint.
5. **Meteo giorno gara** — in `weatherData.ts` c'è già dello scaffolding: previsioni 4 giorni prima nella scheda gara + consiglio (cambio, scarpe, sali/acqua).

## Sessione 21 settembre
- **Bug fix: gara Iseo mancante per Andrea Paolo Lemma**. Causa radice: mancanza `user_plan` per race `3940-2` (TriO Iseo - Sprint) + gara assente in tabella DB `races`. Risolto con SQL diretto su Supabase:
  ```sql
  INSERT INTO races (id, status) VALUES ('3940-2', 'active') ON CONFLICT DO NOTHING;
  INSERT INTO user_plans (user_id, race_id, priority)
  VALUES ('9ca62565-947d-4551-a134-dbda2fc0527f', '3940-2', 'C') ON CONFLICT DO NOTHING;
  ```
- Debug logging temporaneo in `TeamCalendarPage.tsx` per tracciare flusso `fetchFitriResults` → `findFitriResult`. Da rimuovere prima del commit.
- Verificato: FITRI API restituisce correttamente il risultato (posizione 163, cat. M5 11º, tempo 01:30:21), matching per data + località funzionante.

## Sessione 30 settembre — catalogo gare congelato (Paullo/UNATRI e altre 69)

### Causa radice
`app/src/races_full.json` è il **catalogo master** delle gare: le 4 pagine lo importano (`DashboardPage`, `TeamCalendarPage`, `RaceDetailPage`, `AdminPage`). Supabase `races` è usato **solo come override** di `is_removed` / `status` sulle gare già presenti nel JSON, quindi un override non può far comparire una gara assente dal catalogo.
Il JSON era fermo al **05/05/2026** (commit `6512ec2`), generato a mano. Risultato: **69 gare del calendario FITRI 2026 invisibili**, inclusa Paullo (evento 4139, 11-10-2026) segnalata dall'utente.
Confronto CMS `cms.myfitri.it/api/eventi` (217 eventi 2026: Q1 30, Q2 95, Q3 62, Q4 30) vs JSON (192 id_evento) → **30 eventi mancanti**, tutti con `createdAt >= 2026-05-07`; 25 di 30 con `publishedAt = 2026-09-29` (FITRI ha fatto un aggiornamento di massa del calendario il 29/09).
Il DB Supabase era invece **completo e aggiornato**: 0 eventi del CMS mancanti nel DB.

### Fix applicato
- **Creato `tools/generate_races_full_json.py`**: rigenera `app/src/races_full.json` dall'export più recente in `backups_history/`. Sorgente unica, ispezionabile, ripetibile.
  - Tiene solo le gare con progressivo (`^\d+-\d+$`): l'export contiene anche 187 righe a livello di evento con id senza progressivo (es. `3897`), mai incluse nel catalogo — escluderle evita voci fantasma in lista.
  - Applica `--force-removed <ID_EVENTO>` per marcare `is_removed=true` su eventi da nascondere.
  - Valida date `dd-mm-yyyy`, `type` ∈ {Triathlon, Duathlon, Aquathlon, Winter, Cross}, id univoci. `--dry-run` incluso.
- **Rigenerato `app/src/races_full.json`**: 374 → **464 record**, +90 gare, 0 rimosse, 39 corrette verso i valori DB (title 30, date 12, distance 9, event 6, category 6, type 4, is_removed 2). I valori DB erano più completi (es. `3995-2` distance `""` → `"Sprint"`).
- **4100 Cerveteri** (`4100-1`, 24-05-2026) marcato `is_removed=true` su richiesta esplicita dell'utente, sia nel JSON sia da applicare sul DB.
- **Fix paginazione in `mtt_api_scraper.py`**: `fetch_all_events()` con `pagination[limit]=100` + `pagination[start]` crescenti e `MAX_PAGES`. Prima chiedeva `limit=500` senza offset — Strapi ricappa a 100, quindi un trimestre con >100 eventi avrebbe perso quelli in coda. Verificato live: stessi totali (30/95/62/30), 451 righe in `gare_2026.txt`.
- Verifiche: `tsc --noEmit` OK; tutti gli id di `user_plans` risolti nel catalogo; date 01-02-2026 → 31-10-2026.

### Blocco risolto: nessuna credenziale Supabase valida (SQL eseguito a mano)
Supabase MCP → `Unauthorized`; `SUPABASE_ACCESS_TOKEN` / `SUPABASE_MCP_TOKEN` in env scaduti (Management API 401 "JWT could not be decoded"); `/tmp/svc_key.txt` non esiste più. **Impossibile scrivere sul DB dall'agente**: l'utente ha eseguito a mano
```sql
UPDATE races SET is_removed = true, status = 'hidden' WHERE id = '4100-1';
```
Verificato nell'export `backups_history/2026-09-29/races.json`: `4100-1` `is_removed=true`. Il JSON era già allineato (generato con `--force-removed 4100`), quindi **non serve rigenerare**.
(`DashboardPage.tsx:599` filtra la lista sul `is_removed` **del JSON**, quindi la gara è già nascosta in Dashboard; il DB serve per il badge "⚠️ GARA RIMOSSA" e per `TeamCalendarPage`, che mostra le gare di `user_plans` con `status` dal DB.)

### Deploy
Commit `1bc1956` su `main` → push `3e52fbc..1bc1956` (prima serve `env -u GITHUB_TOKEN git pull --rebase --autostash origin main`, perché il cron `📦 Daily Backup` committa quotidianamente). Deploy Vercel `dpl_B4L3ZH5cTnTYZohJ7a9FWgB78fM8` READY su `triathlon-planner-saas.vercel.app`. Nota operativa: le chiamate Vercel MCP funzionano **omettendo `teamId`** (`vercel_list_teams` restituisce `[]`).

### Da fare
- Valutare un refresh periodico del catalogo (GitHub Action già esiste per i backup) per non ripetere il congelamento.
- Rimuovere il debug logging temporaneo in `TeamCalendarPage.tsx` (aperto dal 21/09).

## Sessione 30 settembre — Stefano Baldo: registrazioni Lecco + Cervia

Utente: «un altro atleta stefano baldo non si era registrato alla gara di lecco e cervia», poi «lecco e cervia 3905 ma abbiamo fatto la 3905-1 sprint e la 3905-3 coppa crono», infine «baldo ha fatto la coppa crono maschile forse ha sbagliato a selezionare» → **correzione: `3905-4` (Maschile), non `3905-3` (Femminile)**.

### Verifiche fatte (export `backups_history/2026-09-29/`)
- Profilo: `d5aa242b-1299-431b-918a-df40bd5dd611`, tessera `85122/A252252`, team `mtt`. **NON** aveva 0 piani: ne aveva 2 (`3933-1`, `3939-3`), entrambe priority C.
- Schema `user_plans`: `id` (UUID), `user_id` = **`profiles.id`** (= `session.user.id`), `race_id`, `priority` (A/B/C, marker personale: `A` evidenzia la card in giallo), `cost` (quasi sempre 0), `note`, `created_at`, `team_id`, `deleted_at`.
- Gare: `4012-1` 05-07-2026 25° Triathlon Sprint Lecco City (Sprint) · `3905-1` 26-09 Sprint Age Group · **`3905-4` 27-09 Coppa Crono Maschile** (corretto da `3905-3` Femminile su indicazione dell'utente). L'evento **3931** (IRONMAN Italy Emilia Romagna, 19-20/09) escluso: 0 piani, non è quello.

### Consegnato
`tools/2026-09-30_stefano_baldo_lecco_cervia.sql` — 1 `UPDATE profiles` (`first_name`/`last_name` da NULL a `Stefano`/`Baldo`, su richiesta) + `INSERT` idempotente (`NOT EXISTS`) delle 3 gare con `priority='C'`, `cost=0`, `team_id='mtt'`, più 2 `SELECT` di verifica. **Da eseguire a mano** (stesso blocco credenziali Supabase). Non ancora eseguito.

### Segnalato all'utente
**36 profili MTT attivi non hanno alcun `user_plan`** (su 71 piani / 16 user_id distinti / 55 profili): la Dashboard "Le mie gare" resta vuota per loro. Probabili altri casi dello stesso tipo di Baldo — da verificare con `tools/check_plans.py`.

## Sessione 2 ottobre — sotto-gare Cervia 3905 + UNATRI 4139 (correzioni registrazioni MTT)

Utente: «stefano baldo ... invece va messo su tri event campionati italiani di triathlon sprint coppa crono», poi «paolo pellegrini invece va spostato dalla gara unatri kids a unatri», poi «errore togli tutti gli atleti dalla tri event mixed relay nessuno di noi ha partecipato», poi «quegli atleti hanno partecipato alla coppa crono», infine «si commit e deploy».

### Radice: catalogo `races_full.json` fuori sync col DB
Gli id `races` del DB per l'evento 3905 (Cervia 26-27/09) sono stabili negli export 28/29/30-09: `3905`/`3905-1` Age Group, `3905-2` Elite, `3905-3` Coppa Crono **Femminile**, `3905-4` Coppa Crono **Maschile**, `3905-5` Mixed Relay, `3905-6` TRI EVENT Coppa Crono Mixed. Il frontend (che legge **solo** `app/src/races_full.json`) aveva invece `3905-3`=Coppa Crono (senza genere), `3905-4`=Mixed Relay, `3905-5`=TRI EVENT Coppa Crono Mixed → **l'UI mostrava nomi sbagliati e le iscrizioni fatte leggendo i titoli stale erano semanticamente errate** (es. il gruppo Coppa Crono finito su `3905-3` = Femminile).

### Fix catalogo (già committato e in produzione)
`python3 tools/generate_races_full_json.py` (fonte `backups_history/2026-09-30/`, senza `--force-removed 4100`): **464 → 465** gare, 1 aggiunta (`3905-6`), 3 modificate, 187 righe senza progressivo skippate. Diff: `3905-3`→"…Coppa Crono **Femminile**", `3905-4`→"…Coppa Crono **Maschile**", vecchia `3905-5` rinumerata `3905-6` "TRI EVENT Coppa Crono Mixed", nuova `3905-5` "…Sprint Mixed Relay". Commit `1f4f350` → push `5f23792` (rebased su `a721dd0` daily backup; push con `env -u GITHUB_TOKEN`), deploy Vercel `dpl_EJvRiCM6PGpBtfewwk9aZvFD5vAy` READY, HTTP 200. `tsc --noEmit` exit 0.

### Iscrizioni MTT a Cervia (export 2026-09-30)
Albini `3905-1`+`3905-3`, Quaglia (111549) `3905-1`+`3905-3`, Pellegrino (65172) `3905-3`, Bonfanti (106925) `3905-1`+`3905-3`, Dughera (1443) `3905-1`+`3905-3`, Baldo (85122) `3905-1`+`3905-4`, Elena Sacchetto (83922) `3905-1` only. **Zero piani su `3905-5`/`3905-6`** → nessun atleta è davvero in Mixed Relay.
API FITRI pubblica (`https://www.myfitri.it/MyfitriWeb/getClassificheAtleta/2026/<tessera>-FITRI`): 27/09 = `idGara W11450` "TRI EVENT Campionati Italiani di Triathlon Sprint **Coppa Crono Maschile**" per 85122/43981/111549/65172/106925/1443; 83922 nessun risultato 27/09. **Baldo è quindi già corretto sul DB** (`3905-4`).

### 3 script SQL consegnati (da eseguire a mano, credenziali Supabase ancora non valide)
1. `tools/2026-10-02_paolo_pellegrino_unatri.sql` — sposta **Paolo Pellegrino** (`c756da6a-0712-4734-b00b-48c47cd61608`, 65172/A200665) da `4139-1` (UNATRI kids, creato dall'utente dopo il 30/09 quindi invisibile agli export) a `4139-2` (UNATRI, Paullo 11-10): soft-delete/update condizionati + INSERT idempotente di fallback. Evento 4139 DB e catalogo già in sync.
2. `tools/2026-10-02_cervia_3905_coppa_crono_maschile.sql` — per Albini `eef45d9c-…`, Quaglia `33f591a8-…`, Pellegrino `c756da6a-…`, Bonfanti `4f3e45bc-…`, Dughera `d6ca5f08-…`: dedup (soft-delete `rn>1` su `3905-3`/`3905-4`) + `UPDATE race_id='3905-3'→'3905-4'`. Baldo `d5aa242b-…` resta su `3905-4`, solo in verifica. Due errori runtime già corretti in fase preparazione: `text = uuid` (`::uuid` sulle VALUES) e `p.user_id` inesistente (ora `t.user_id`). **Non ancora eseguito.**
3. `tools/2026-10-02_rimuovi_mixed_relay_3905-5.sql` — soft-delete di soli `race_id='3905-5'` + SELECT verifica con colonna `DA CANCELLARE`. **No-op atteso.**

### Nome atleti
`first_name`/`last_name` sono NULL per molti profili MTT: il nome reale è in colonna **`full_name`** (presente negli export perché `supabase_backup.py` fa `select("*")`).

## Sessione 25 ottobre — Allenamenti MTT via Telegram: implementazione + test reale

Branch: `feature/mtt-weekly-telegram-workouts` (commits `b21e5d2`, `b17858f` + follow-up auth/chat_id). Nessun merge su `main`.

### Funzionalità
- Tab **Admin → "Allenamenti MTT"**: genera la settimana, elenca le bozze, approva, invia su Telegram.
- Pagina storico in-app `/allenamenti-mtt` (tab per disciplina, immagini se presenti).
- Edge Function `mtt-weekly-workouts` con azioni `generate` e `send`, `POST` only.
- Workflow GitHub Actions `.github/workflows/mtt-weekly-workouts.yml` (schedule + `workflow_dispatch`), con `npm ci` e `working-directory: app` per risolvere `@supabase/supabase-js`.

### Sicurezza (root cause dei problemi incontrati)
- **Helper Telegram lato client rimosso** (`app/src/lib/telegram.ts`): leggeva `VITE_TELEGRAM_BOT_TOKEN` → qualsiasi import avrebbe messo il token del bot nel bundle pubblico. Era anche la causa dei 2 errori TS `TS2339` (`.json()` non awaitato).
- `requireMttAdmin`: `Authorization: Bearer` obbligatorio; accetta `service_role` oppure JWT di profilo con `team_id='mtt'` e `is_team_admin`/`is_super_admin` (email MTT in allowlist). Confronto chiavi a tempo costante (`safeEqual`).
- CORS: allowlist `triathlon-planner-saas.vercel.app` + preview `*.vercel.app` + `localhost:<port>`; eliminato `*`.
- `team_workouts.team_id` ora ha FK `team_workouts_team_id_fkey → teams.id` (la query PostgREST con `teams!inner(...)` falliva senza FK; il send ora interroga `teams` separatamente).
- Secret Edge: `TELEGRAM_BOT_TOKEN` + `MTT_SERVICE_ROLE_KEY`. Il secret `SUPABASE_SERVICE_ROLE_KEY` auto-iniettato da Supabase è nel nuovo formato `sb_secret_...` e `auth.getClaims()` non valida il JWT `service_role` legacy → serve `MTT_SERVICE_ROLE_KEY` dedicato.

### Test reale (autorizzato dall'utente)
- Deploy Edge Function su `bwzzvdwiimvdwkiytknc` (prima 404 `NOT_FOUND`).
- Schema: tabella `team_workouts` già presente in produzione; aggiunta solo la FK `team_id` (DDL via Management API `database/query` col PAT).
- Bot di test temporaneo `@LisaCoachBot`: non è membro del gruppo MTT `-5117971075` → primo invio fallito con `chat not found` (0 messaggi inviati, record riportato a `approved`).
- Aggiunto parametro opzionale `chat_id` alla action `send` (validato come intero, riservato agli admin MTT) per il test su chat privata.
- **Invio riuscito**: workout settimana 43/2026, `status='sent'`, **11 messaggi** di solo testo, `telegram_message_ids` 56–66, `sent_at` registrato.
- Rollback definito: `deleteMessage` dei 56–66, record a `approved`, `supabase functions delete` + `supabase secrets delete`.

### Da completare
- Bot Telegram definitivo MTT → sostituire il token del temporaneo nel secret Edge e ripetere il test sul chat gruppo `-5117971075`.
- Immagini + testo (oggi solo testo); invio il **lunedì** (attuale workflow: domenica 18:00 UTC = 20:00 CEST).
- Decidere proprietario del bot e destinatari (gruppo MTT vs sottogruppo).
- Il commit `9cf7ddf` ha cancellato 4 script SQL operativi che esistono su `main`: `tools/2026-09-30_stefano_baldo_lecco_cervia.sql`, `tools/2026-10-02_cervia_3905_coppa_crono_maschile.sql`, `tools/2026-10-02_paolo_pellegrino_unatri.sql`, `tools/2026-10-02_rimuovi_mixed_relay_3905-5.sql` → decidere prima del merge su `main`.
- Il workflow Actions esiste solo sul branch feature: GitHub lo attiva solo dopo il merge nel branch di default.
- Credenziali di test in `~/.config/opencode/secrets/mtt/` (PAT, service_role, bot token) — fuori dal repo, da non committare.


## Sessione 28 ottobre — Test Actions riuscito + periodizzazione allenamenti MTT

### Test end-to-end via GitHub Actions (chiuso)
- Merge feature `feature/mtt-weekly-telegram-workouts` in `main` (`133f6b1`), push `2c0e7e0` (convergenza col daily backup).
- `gh workflow run mtt-weekly-workouts.yml` → run `40675605080` **verde**: record week 43 `14258ad8` → `sent`, `telegram_message_ids` 69–79 (**11 messaggi**), `sent_at=2026-10-28T10:53:23Z`, ricevuti in chat privata utente (`8167454134`, override temporaneo).
- Ripristinato: `teams.telegram_chat_id` MTT → `-5117971075`; record week 44 `c1619f13` → `draft`.
- Decisioni utente: invio resta **domenica 20:00 CEST** (niente lunedì); bot **LisaCoach** resta finché non va in produzione.
- Dopo simulazione live di una settimana di picco (ISO 31/2026, inviata in chat privata e poi cancellata): l'utente ha confermato di **voler mantenere la preparazione calibrata su sprint/olimpico** (non ricalibrazione lunghe distanze 2:30-3:30h, proposta e scartata).

### Decisioni progettuali (discussione "come variano gli allenamenti")
- Combinazione approvata: **(1) periodizzazione a regole + (2) rendering LLM**, con fallback statico.
- **Nessuna gara-ancora** per ora (workout generico per tutti, gli atleti non gareggiano tutti uguali) → macro-fase stagionale IT: nov-feb `base`, mar-apr `build`, mag-ago `peak`, set-ott `transition`; mesociclo a rotazione **4 settimane con 4ª di scarico** (volume -35%), picco carico in settimana 3.
- Zone **RPE** (nessun dato FTP da seedare).
- LLM: **free tier, ~1 richiesta/settimana** → provider scelto **Groq** (free permanente, no carta, OpenAI-compatible, `openai/gpt-oss-120b`); interfaccia generica `LLM_API_KEY`/`LLM_BASE_URL`/`LLM_MODEL` per cambiare provider senza codice.

### Implementato (branch `main`, commit 2074329 + correzioni schema strict)
- `supabase/functions/mtt-weekly-workouts/periodization.ts` (già su main): `getMacroPhase`, `isoWeekNumber`, `dateFromIsoWeek`, `getMesoWeek`, `buildWeekSkeleton` (2 sessioni per disciplina, variazione per fase×settimana-mesociclo, scarico sett. 4).
- `index.ts` action `generate` riscritta: scheletro → `renderWithLLM` (se `LLM_API_KEY` presente, fetch OpenAI-compatible) → fallback `renderStaticContent`. Metadati onesti: `generated_by='ai'|'rules'`, `ai_prompt_used` con fase/meso/llm+causa, `sources` con regole+provider.
- **Structured Outputs strict (Groq)**: `response_format: { type: 'json_schema', json_schema: { name: 'workout_plan', strict: true, schema: workoutJsonSchema } }`; `max_completion_tokens: 4000`, `reasoning_effort: 'low'`. Ogni oggetto nello schema ha `required` == esattamente tutte le chiavi di `properties` e `additionalProperties: false` (verificato ricorsivamente con test dedicato).
- `renderWithLLM` restituisce `LlmlResult` con kind discriminato (`config-missing`, `http-error`, `rate-limit`, `empty-content`, `truncated`, `model-refusal`, `unexpected-finish-reason`, `parse-failed`, `validation-failed`, `ai-ok`), mai `null` silenzioso. Controllo `finish_reason`: `stop` → OK; `length` → `truncated`; `content_filter` → `model-refusal`; altro → `unexpected-finish-reason`. `generated_by='ai'` solo se `kind==='ai-ok'`, altrimenti `'rules'` con causa in `ai_prompt_used`.
- `llmLog(event: 'llm-outcome')` con diagnostica essenziale (kind, modello, status, finish_reason, token, lunghezza contenuto, causa).
- Helper: `toContentBlock`, `skeletonTitle`, `parseJsonLoose`, `validateContent`, `renderWithLLM` (timeout 45s). `handleGenerate` estratto ed esportato; `serve()` protetto da `if (import.meta.main)`.
- Guard robustezza: `generate` rifiuta la rigenerazione se lo stato esistente ≠ `draft`; l'upsert azzera `approved_by`/`approved_at`/`sent_at`/`telegram_message_ids`.
- Test: `index.test.ts` **19/19 verdi** (`deno test --no-check --allow-env`, incluso test ricorsivo schema strict), `deno check` pulito su `index.ts` e `index.test.ts`.
- **Prova reale locale** (harness `harness_real_provider.ts`, una sola esecuzione, nessun persist): `kind=ai-ok`, modello `openai/gpt-oss-120b`, HTTP 200, `finish_reason=stop`, token prompt 3353/completion 3466/total 6819, validazione applicativa OK. Chiave letta da file locale, non mostrata né committata.
- **Rilascio applicativo NON ancora effettuato**: la versione deployata su Supabase (`bwzzvdwiimvdwkiytknc`) è quella precedente (senza `response_format` strict, `generated_by` sempre `rules` con null silenzioso sui fallimenti). Il nuovo codice è locale, committato in questo repo ma non deployato. Generare la settimana 46 con il codice attuale produrrebbe `generated_by='rules'` (fallback statico) finché non viene rilasciato il deploy.

### Deploy + test live (28 ottobre, chiuso)
- Deploy Supabase CLI da zbn-srv01: `SUPABASE_ACCESS_TOKEN="$SUPABASE_MCP_TOKEN" npx supabase functions deploy mtt-weekly-workouts --project-ref bwzzvdwiimvdwkiytknc` (il token `~/.supabase/access-token` non vede il progetto; quello MCP sì). Deploy fatto **due volte**: iniziale + dopo il guard.
- Secret Edge: `LLM_API_KEY` = chiave Groq fornita dall'utente (in `~/.config/opencode/secrets/mtt/llm.env`, 600, **mai committare**). `TELEGRAM_BOT_TOKEN` e `MTT_SERVICE_ROLE_KEY` preesistenti verificate presenti.
- Test reale generate week 44 (Transizione, meso 4/4 scarico): record creato con `generated_by='rules'` (fallback statico, la versione deployata non aveva `response_format` strict); titolo `Allenamenti MTT - Settimana 44/2026 · Transizione (sett. 4/4 · scarico)`, 6 sedute con durate scalate ×0.65, intro coerente, `adaptation_tips`/`notes`/`tips_by_discipline` validi. Regenerate pulisce `approved_*`. Generate su week 43 (`sent`) → rifiutato con errore esplicito. Record week 44 lasciato in `draft` per la revisione dell'admin nel tab Admin.
- **Nota**: la prova reale locale sul nuovo codice (schema strict) ha restituito `kind=ai-ok`; il deploy di tale codice è ancora pendente (vedi "Da fare" e piano di rilascio).

### Audit pre-domenica (28 ottobre)
Audit end-to-end della catena di invio domenicale, eseguito su richiesta dell'utente («siamo sicuri che domenica funziona?»):
- **Catena verde**: workflow su main → query `team_workouts` `approved` settimana corrente → invoke Edge Function `send` → Telegram. Probe auth reale: la `SUPABASE_SERVICE_ROLE_KEY` delle GitHub secrets passa `requireMttAdmin` (400 "non trovato" su id fittizio, non 401). Formula settimana del workflow = ISO week per le domeniche (verificato numericamente per 01/11/2026: entrambe 44). Edge Function deployata = versione con guard (la send usa il deploy Supabase, non il codice git). Secrets GitHub (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) e Edge (`TELEGRAM_BOT_TOKEN`, `MTT_SERVICE_ROLE_KEY`, `LLM_API_KEY`) tutti presenti. `teams.telegram_chat_id=-5117971075` (gruppo) confermato.
- **Bug trovato — fuso orario DST**: il cron `0 18 * * 0` (18:00 UTC) con l'ora legale finita il 25/10 corrisponde a **19:00 CET**, non alle 20:00 volute. GitHub cron è UTC-only e non segue il DST.
- **Fix applicato** (`.github/workflows/mtt-weekly-workouts.yml`, sul branch, NON ancora su main): **due cron** `0 18 * * 0` + `0 19 * * 0` (coprono CEST e CET) più una guardia nella script che — solo per eventi `schedule` — calcola l'ora a `Europe/Rome` ed esce senza fare nulla se sono prima delle 20:00. La seconda run è comunque no-op di sicurezza (il record è già `sent`). `workflow_dispatch` resta libero da vincoli orari per i test. Simulato: estate invia alle 18:00Z, inverno alle 19:00Z, run fuori stagione esce.
- **Implicazione**: la schedule si configura dalla `main` → per avere l'invio alle 20:00 italiane già domenica 01/11 (CET) serve il merge in `main` **prima di domenica**; altrimenti la vecchia cron manda alle 19:00.
- **Nota flusso**: l'invio domenicale non richiede la merge del codice funzione (deploy Supabase già fatto); richiede però che il record sia in `status='approved'` — week 44 (id `c1619f13`) è **approved** (confermato DB, `approved_by`=`4f3e45bc-fe1d-432e-b646-e35fa8b45e10`, `approved_at`=`2026-10-28T16:31:27.466+00:00`, `sent_at`=null → in attesa di invio domenicale).
- **Merge + push**: branch committato (`bca1313`) e mergiato in `main` (`4923ced`), pushato. Working tree pulito (untracked: `deno.lock`, `supabase/.temp/` — da non committare).
- **Cambio bot Telegram**: secret Edge `TELEGRAM_BOT_TOKEN` sostituito — da LisaCoachBot (temporaneo) a **`@saas_planner_bot`** (id 8333781013), membro del gruppo `-5117971075` ("MTT Notifiche gare"). Test di consegna reale riuscito (message_id 742 nel gruppo). Token salvato in `~/.config/opencode/secrets/mtt/telegram.env` (600, non committare). Il vecchio token di LisaCoachBot è decaduto dal flusso. L'utente rinomina il gruppo da sé.

### Da fare (prossimi passi)
- **Rilascio applicativo LLM**: deploy Edge Function `mtt-weekly-workouts` aggiornata su Supabase `bwzzvdwiimvdwkiytknc` (codice già su main, non ancora deployato). Verificare `LLM_API_KEY` impostata nell'Edge e assenza di override `LLM_MODEL`/`LLM_BASE_URL` diversi da quelli provati localmente (`openai/gpt-oss-120b`, `https://api.groq.com/openai/v1`). Procedure e rollback nel piano di rilascio (vedi sotto).
- Rigenerare settimana 46 con il codice rilasciato e verificare `generated_by='ai'`.
- Prima di domenica: confermare fix DST del workflow (già su main `4923ced`); week 44 è già **approved** (in attesa di invio domenicale).
- Da discutere con l'utente: FTP/obiettivi personalizzati, immagini+testo, bot definitivo.

### Newsletter settimanale MTT (28 ottobre — implementazione completa)
Richiesta utente: newsletter della domenica con spiegazione preparazione allenamenti + bottone Telegram + bottone test FTP.
- **DB**: `team_workouts.newsletter_sent_at` (migration `tools/2026-10-28_team_workouts_newsletter.sql`); nuova tabella `team_contacts` con 30 email atleti da CSV soci (`MilanoTriathlonTeam - Atleti.csv`, migration `tools/2026-10-28_team_contacts.sql`).
- **Edge Function**: nuovo `newsletter.ts` — HTML email-safe 600px (header gradiente MTT, intro, card extra, sintesi 6 sedute, notes, bottoni Telegram/FTP, footer), `getTeamRecipients` (profiles+auth.users ∪ team_contacts, dedup), `sendViaResend` (POST api.resend.com, timeout 20s). `index.ts`: generate produce `content.newsletter` (subject/intro via LLM, extra vuoto), validate+static fallback estesi; azione `send-newsletter` (guard approved|sent + newsletter_sent_at); best-effort newsletter dentro `send` dopo Telegram.
- **Client**: `mttWorkouts.ts` — tipo `NewsletterContent`, `updateNewsletter` (merge REST su content), `sendNewsletter`. AdminPage — bottoni ✉ Newsletter con editor subject/intro/extra, Salva, Invia, Prova a me. GuidePage — sezione 6 «Test FTP» id=test-ftp (protocollo 20' Allen&Coggan, calcolo ×0,95, zone 1-7).
- **Deploy**: Edge Function deployata su bwzz con `newsletter.ts`; secret Edge `RESEND_API_KEY` + `TELEGRAM_INVITE_URL` impostati. Migration eseguite via Management API (`/v1/projects/{ref}/database/query` con token MCP) — `db push` non funziona (migrations dir locale assente).
- **Test reale**: generate week 44 → newsletter subject `Allenamenti MTT · Settimana 44 — Transizione` (intro 584 char, LLM), approvata, test newsletter verso `sbonfanti@hotmail.com` → **sent:1**. Limite Resend free: invio solo all'indirizzo dell'account (hotmail). Per inviare ai 30 atleti serve dominio verificato su resend.com.
- **Da fare**: verificare dominio Resend (es. zetabytenexus.it) o accettare che l'admin invii manualmente; commit+push (workflow fix DST già su main). Week 44 già **approved**.

### Aggiornamento newsletter (28 ottobre — post deploy)
- Dominio Resend verificato: **zetabytenexus.it**. Mittente impostato: `MTT Allenamenti <allenamenti@zetabytenexus.it>` (secret Edge `RESEND_FROM`).
- Il testo della newsletter presenta ora il servizio come **lancio di novità** (non come proseguimento): subject statico `Allenamenti MTT · Settimana NN/AAAA — <Fase>`, LLM prompt istruito a presentare il servizio come nuovo servizio settimanale AI + coach. Test reale inviato con successo a `sbonfanti@hotmail.com` (sent:1).

### Linee guida contenuto newsletter (prime invii — 29 ottobre)
- **Non dare per scontato nulla**: spiegare concetti base almeno per le prime 3-4 newsletter. Esempio RPE incluso in intro statica e nel prompt LLM: "RPE (Rate of Perceived Exertion, sforzo percepito su scala 1-10: 1-2 = recupero, 3-4 = fondo aerobico/parli mentre ti alleni, 5-6 = soglia, 7-8 = duro, 9-10 = massimo)".
- Tono: caldo da coach, entusiasta ma professionale, presentare il servizio come novità.
- L'intro della newsletter deve: presentare il servizio come nuovo, spiegare l'RPE, descrivere la fase attuale, dire che gli allenamenti sono un punto di partenza da adattare alle proprie sensazioni.
- Consegna test confermata: l'email arriva (verificato su `sbonfanti@hotmail.com`, era finita in **spam/posta indesiderata** — avvisare gli atleti di controllare lo spam alle prime inviate).
- Chiave: tutto è documentato qui, non serve ripetere le istruzioni per le prossime newsletter.

### Brick corsa post-bici + test FTP ogni 6 settimane (30 ottobre)
- **periodization.ts**: tipo `SkeletonSession` aggiunto campo `brickRun?: { duration: string; main: string[] }`; `easySession` accetta `brickRun` opzionale; brickRun aggiunto a: (a) fase BUILD, sessione 'Bici - Fondo attivo' (settimana >=2, non-recovery): bici 70-80min + corsa 15min facile post-bici; (b) fase PEAK, sessione 'Bici - Fondo con ritmo' (settimana <=2, non-recovery): bici 70min + corsa 20min ritmo gara.
- **index.ts**: `toContentBlock` propaga `brickRun`; rendering Telegram aggiunge messaggio "*🏃 CORSA (dopo bici)*" dopo ogni block bici con brickRun; `adaptation_tips.ftp` include nota "Rifai il test ogni 6 settimane"; `newsletter.intro` static include invito test FTP come prima azione + nota ripeti ogni 6 settimane + spiegazione RPE 1-10; prompt LLM newsletter.intro aggiornato allo stesso contenuto.
- **newsletter.ts**: tipo `NewsletterWorkoutContent.bike[]` elementi con `brickRun?`; `disciplineSection` accetta `brickRuns` e mostra sottosezione "Corsa dopo bici (brick)"; nuove funzioni `normalizeNewlines` e `textToHtml` per evitare caratteri `\n\n` letterali nell'HTML (usate per intro, extra, notes); link test FTP cambiato su `https://www.rivaluta.it/ciclismo/ftp-ciclismo.asp`.
- **mttWorkouts.ts**: `WorkoutBlock.brickRun?: { duration: string; main: string[] }`.
- **Deploy**: Edge Function ridéployata su bwzzvdwiimvdwkiytknc (commit `026501d`, `5a9b766`, `7beddfa`).
- **Git**: tutto pushato su `main`.

### Fix caratteri \n letterali nell'app (30 ottobre)
- **mttWorkouts.ts**: aggiunto `normalizeNewlines()` (converte sequenze letterali `\\n` in newline vere) e `normalizeWorkoutContent()` (applicato ricorsivamente a tutti i campi testuali: titoli, blocchi swim/bike/run, note, newsletter, adaptation_tips, brickRun).
- **getTeamWorkouts() e getWorkoutDrafts()**: applicano `normalizeWorkoutContent` ai dati letti dal DB, così nell'app React non si vedono più i `\n\n` letterali lasciati dal LLM.
- **Git**: commit `fdfa1c1` pushato su `main`.

## Sessione 9 novembre — critiche MTT agli allenamenti + documento "come funzionano"

### Feedback ricevuto (gruppo MTT, 09/11/2026)
- Achille: «questi allenamenti o li cambi totalmente o è meglio non mandarli».
- Luca Bacci: prima di mandarli al gruppo vanno visti dagli admin; ha passato a Gemini Notebook gli allenamenti di novembre degli anni passati. Riferimento del club per novembre: **transizione + base aerobica + forza**, con forte accento su **tecnica di nuoto** e **palestra/corpo libero**.
- Struttura settimanale di riferimento MTT: **3 sedute obbligatorie (1 nuoto, 1 bici, 1 corsa) + 2 palestra/corpo libero**, più sedute facoltative sulla disciplina più debole. Esempio nuoto: 2.300–2.500 m con blocchi tecnica/ritmo.
- Stefano ha risposto nel gruppo: gli admin possono già vedere/modificare gli allenamenti in app prima dell'invio; preparerà un documento sul funzionamento attuale e poi si applicheranno le modifiche; va deciso per quali gare/periodo preparare.

### Divario tecnico individuato (codice attuale)
- `periodization.ts` genera **6 sedute (2 nuoto, 2 bici, 2 corsa)** e **nessuna palestra**; `getMacroPhase` decide la fase solo dal mese.
- `index.ts` valida e renderizza solo `swim`/`bike`/`run`; il prompt LLM riceve solo scheletro + titolo precedente, **nessun archivio storico**, nessuna gara obiettivo, nessuna personalizzazione.
- Volumi nuoto in minuti, non in metri; note che dichiarano esplicitamente «Allenamenti non personalizzati».

### Consegnato
- Creati `docs/project/mtt-allenamenti-come-funzionano.{md,html,pdf}` (HTML self-contained con logo MTT, PDF A4 4 pagine generato con Chrome headless): descrive flusso (scheletro a regole → rendering LLM/fallback → bozza → revisione admin → approvazione → invio domenica 20:00 + newsletter), macro-fasi, mesociclo, struttura sedute, limiti attuali e decisioni aperte (periodo/gare target, struttura 3+2, archivio storico).
- Preparata la struttura `docs/project/allenamenti-archivio/` (vuota, in attesa dello storico di Luca): `README.md` con convenzioni (naming `AAAA-MM_<fase>_<disciplina>_<NN>.md`), `manifest.csv` (header: id, anno, mese, fase, disciplina, periodo, file_originale, formato, link_drive, file_normalizzato, stato, note), `normalizzato/_TEMPLATE.md`, `raw/` con `.gitignore` (binari non committati). Flusso: Luca carica su Drive condiviso → riga nel manifest → normalizzazione → verifica admin → uso nel LLM; le settimane future si esportano automaticamente da `team_workouts`.

### Decisioni aperte (prima di modificare il codice)
- Periodo/gare obiettivo della preparazione.
- Conferma struttura 3 obbligatorie + 2 palestra + facoltative disciplina debole.
- Dove si trova l'archivio degli allenamenti passati e in che formato (serve per la "memoria" del club).
- Poi: step B (aggiungere `strength` e ristrutturare), C (memoria archivio nel prompt/fallback), D (ancoraggio gare/personalizzazione).

### Warning Resend da risolvere
- Resend segnala: (1) link nelle email non matchano il dominio mittente (t.me, vercel.app vs zetabytenexus.it) — normale per newsletter con risorse esterne, non bloccante; (2) DMARC ora **live e verificato** su zetabytenexus.it: `dig TXT _dmarc.zetabytenexus.it` → ANSWER 1, TTL 300, `"v=DMARC1; p=none; rua=mailto:sbonfanti@hotmail.com; pct=100"` (corretto da errore precedente `_dmark`).
- Consiglio futuro: usare sottodominio dedicato (es. `news.zetabytenexus.it`) per segmentare reputazione invio.

## Sessione MyWhoosh — integrazione allenamenti sui rulli (branch `feat/mtt-mywhoosh-sync`)

### Commit sul branch (13 commit, non ancora mergeati in `main`)
- `029f762` Edge Function `mtt-mywhoosh-sync` (azioni `login`, `push`, `pull`) + migration SQL + probe Python.
- `836ffec` segnala segmenti non convertibili e rinvia il login.
- `fb5b5bd` valida il tipo booleano di `dry_run` nel push.
- `79e159d` consolida stato e blocchi integrazione.
- `bbc4421` isola i test backup MyWhoosh dai dati locali.
- `3ee2c13` **contratto MyWhoosh verificato**: `SportsModeType: 0` nel wrapper (accanto a `UserId`/`WorkoutsData`), `Id` workout numerico non-timestamp.
- `535e7c9` durata blocchi minuti→secondi.
- `a2dc402` warmup/main/cooldown come step `E_Normal` separati (0.5/0.85/0.4).
- `e6063a2` parsing durata: solo il primo gruppo di cifre.
- `9591922` Current Focus AGENTS.md aggiornato.

### Verifica live 2026-11-05 (Supabase CLI + Management API con PAT in `~/.config/opencode/secrets/mtt/supabase_pat.txt`)
- Edge Function `mtt-mywhoosh-sync` **deployata**: v26, `updated_at` 2026-11-03T20:17:07Z → allineata a `e6063a2` (commit 21:15:55 +0100, deploy 21:17 CET).
- Secrets Edge presenti: `MYWHOOSH_USERNAME`, `MYWHOOSH_PASSWORD` (oltre `TELEGRAM_BOT_TOKEN`, `MTT_SERVICE_ROLE_KEY`, `LLM_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM`).
- Migration `tools/2026-10-31_mtt_mywhoosh_sync.sql` **applicata**: `public.team_workouts.mywhoosh_workout_id` (text) + indice `idx_team_workouts_mywhoosh_workout_id` presenti.
- Week 44 record `c1619f13`: `status='sent'`, `sent_at=2026-11-01T21:50:14Z`, `mywhoosh_workout_id='1793737031433'` → push reale riuscito (HTTP 200, accepted:1).
- Supabase **MCP non utilizzabile** (token scaduto → 401 "Unauthorized"): verifica fatta via CLI (`supabase functions list`, `supabase secrets list`) e `POST /v1/projects/{ref}/database/query`.

### Probe Python — flusso "due rampe" (committato `e301f91`, mergeato in `main`)
- Esteso a 2805 righe (+1656/-91): `validate_two_ramps`, `prepare_two_ramps_payload` (aggiunge `SportsModeType: 0` al wrapper senza mutare l'input), `attempt_id` separato dal workout id, `extract_error_message` per corpo errore HTTP, `cmd_upload --artifact` con POST singolo e conferma interattiva.
- 3 suite locali PASS (mock, no rete): `--test-two-ramps`, `--test-upload`, `--test-backup`.
- Fixture: export ufficiale MyWhoosh "MyWhoosh - new workout" (2 step `E_WarmUp` 0.25→0.75 e `E_CoolDown` 0.75→0.25, 360 s ciascuno, `Time` 720) salvato in `tools/mywhoosh-template-rampe.json`; i default `--local-checks-two-ramps` / `--prepare-two-ramps` ora puntano a quel file.
- `.gitignore` esteso: `deno.lock`, `supabase/.temp/`, `__pycache__/`, `*.pyc`, `tools/attempts/`, `tools/.mywhoosh_attempt_id`, `tools/preview_seduta*.json` (con eccezione `preview_seduta1_mywhoosh.json`), `tools/mywhoosh_steps_verify.mjs`.
- Sicurezza: gli artefatti in `tools/attempts/` contengono l'`UserId` reale → mai committare (il probe stesso avvisa).

### Lacune aperte
- **Nessuna automazione del push**: nessun workflow GitHub Actions chiama l'azione `push` di `mtt-mywhoosh-sync`; oggi il push è manuale (probe/curl).
- **Converter automatico senza rampe numeriche**: l'Edge Function converte warmup/main/cooldown in `E_Normal` con potenze hardcoded (0.55/0.85/0.7), non verificate sulla prescrizione MTT; il flusso a due rampe con `StartPower`/`EndPower` esiste solo nel probe locale.
- **Merge su `main` eseguito (2026-11-05)**: `origin/main` merged in `main` (merge commit), poi `feat/mtt-mywhoosh-sync` merged in `main` senza conflitti; 2 commit locali non pubblicati (`11977f9`, `f1a694d`) inclusi. Verifiche post-merge: `python3 -m py_compile` OK, 3 suite probe PASS, `npm run build` (tsc + vite) OK. Deno non installato localmente → `supabase/functions/mtt-mywhoosh-sync/index.test.ts` non eseguito in locale.
- Immagini + testo nei workout e proprietario definitivo del bot ancora da decidere.

## Sessione 12 novembre — archivio allenamenti MTT da Google Drive

### Contesto
- Luca Bacci ha condiviso la cartella Google Drive **`Allenamenti`** (stesso giorno delle critiche, 09/11). Accesso in locale via `rclone` (remotes `gdrive:` e `Drive ZBN1:`); il MCP `google-drive` non era tra i tool della sessione.
- Obiettivo: usare lo storico reale come "memoria del club" (step C) e ricavare la struttura settimanale richiesta (step B), invece di inventarla.

### Censimento
- **298 file** nella cartella: 277 docx, 20 pdf, 1 xlsx. Anni 2016–2026. Dicitura: 274 nomi contengono "nuoto", 19 "corsa", 5 altro.
- Dal **2023-12** i file sono piani settimanali completi (`allenamento nuoto bici corsa AAAA MM N`), prima sono quasi solo sedute di nuoto (`Allenamento Nuoto MM AAAA N`).
- **297 file copiati** in `docs/project/allenamenti-archivio/raw/` (gitignored, 35 MB). Un file non scaricabile (`allenamento nuoto bici corsa 2026 10 3.docx`, rclone in timeout) → resta da recuperare.
- Testo estraibile: **178 file**. **119 scansionati** (docx con immagine interna o pdf senza testo) → serve OCR. Distribuzione: 2023 e 2024 misto tutti testuali (48/48), 2025 31/44 testuali, **2026 34/38 scansionati**.
- **17 file senza anno o mese nel nome** (serie `CORSA <MESE> N MTT.pdf`, `Week 1_2 Maggio`, `esercizi running`, `ritmi allenamento nuoto MTT.xlsx`).

### Struttura del club confermata dai documenti
- `allenamento nuoto bici corsa 2024 11 1-2.docx` (testo): «la settimana deve essere composta così: **2 allenamenti in palestra, 1 nuoto, 1 corsa, 1 bici easy o rulli**», più una seduta extra sulla **frazione più debole**. Conferma esatta della richiesta di Luca del 09/11.
- `Scheda Settimanale Gemini per 11 2026.docx` (testo, riferimento novembre): Lun palestra corpo libero; Mar nuoto tecnica **2.300–2.500 m**; Mer corsa qualità (4x2 km / progressione 8-10 km); Gio circuito forza + corsa; Ven nuoto 2 **facoltativo**; Sab bici Z2 2-3 h o rulli; Dom corsa lunga **facoltativa** o riposo.
- Piani 2025-11 (scansionati, OCR): tabella a colonne nuoto / nuoto2 / bici indoor / bici outdoor / corsa 1 / corsa 2, con serie nuoto 200 stile + 2x400 easy rec30" + 2x200 medio rec40" + 400/300/200/100.
- `CORSA NOVEMBRE 1 MTT.pdf`: 15' progressione, andature, 3x (1000 forte + 500 blando rec 1'), defaticamento.

### Incoerenze nei dati di Luca (utili, non bloccanti)
- **Titolo interno ≠ nome file** in 6 PDF corsa: `CORSA GENNAIO 1/2/3 MTT.pdf` riportano «CORSA NOVEMBRE 2»; `CORSA NOVEMBRE 3` riporta «CORSA NOVEMBRE 2»; `CORSA OTTOBRE 2` riporta «CORSA OTTOBRE 1».
- `allenamento nuoto bici corsa 2024 12 1.docx` contiene l'intestazione «SETTIMANA 2/2-7/2» (febbraio).
- Nel manifest queste anomalie sono annotate, non corrette: la verifica spetta a Luca.

### Lavoro prodotto
- `tools/build_allenamenti_manifest.py` (nuovo): cataloga `raw/`, ricava anno/mese/fase/disciplina dal nome, rileva scansioni e mismatch, popola `link_drive` da `rclone lsjson`, preserva i file già normalizzati. Uso: `python3 tools/build_allenamenti_manifest.py --drive-ids /tmp/mtt_lsjson.json`.
- `docs/project/allenamenti-archivio/manifest.csv`: **297 righe** (non più solo header), 297/297 link Drive, 2 righe `normalizzato`.
- `docs/project/allenamenti-archivio/normalizzato/2026-11_base_misto_01.md`: scheda del riferimento novembre 2026 di Luca.
- `docs/project/allenamenti-archivio/normalizzato/2024-11_base_misto_01.md`: scheda con la regola di struttura del club + due settimane tipo.
- `docs/project/allenamenti-archivio/README.md`: stato reale, nome corretto della cartella Drive, numeri, procedura di rigenerazione.

### Decisione aperta emersa dai dati
- Luca colloca **novembre in "transizione + base aerobica + forza"**; la periodizzazione del codice mappa novembre su `base` e usa `transition` per set–ott. La tassonomia va riconciliata nello step B (probabile: transition = set–nov con forza/tecnica, base = dic–feb).

## Sessione 12 novembre — step B: forza e struttura 3+2

### Decisioni
- **Tassonomia riconciliata senza quinta fase**: `MacroPhase` resta `base|build|peak|transition`. `getMacroPhase`: novembre → `transition` (etichetta **"Forza e tecnica"**), dicembre–febbraio → `base`, marzo–aprile → `build`, maggio–agosto → `peak`, settembre–ottobre → `transition`. Nuova `getPhaseLabel`.
- **Struttura novembre**: Lun Forza A corpo libero, Mar nuoto tecnica 2.300–2.500 m, Mer corsa qualità, Gio Forza + circuito, Ven nuoto facoltativo, Sab bici Z2 con blocchi forza, Dom corsa lunga facoltativa.
- **Base dic–feb**: stessa struttura (2 forza, nuoto tecnica/aerobico, corsa qualità/fondo, bici Z2, 2 facoltative). **Build**: 1 forza di mantenimento, soglia e brick. **Peak**: nessuna forza, sedute specifiche gara con brick. **Set–ott**: transizione senza forza.
- Nuovi tipi `Discipline` e `Weekday`; `SkeletonSession` ha `day`, `optional`; ogni blocco porta giorno e marcatore facoltativo. Scarico: volume −35%, la forza riduce i giri invece di svuotarsi.

### File modificati
- `supabase/functions/mtt-weekly-workouts/periodization.ts`: riscritto con helper `strengthA`, `strengthCircuit`, `swimTechnique`, `swimAerobic`, `swimOptional`, `runQuality`, `runFondo`, `runLongOptional`, `bikeAerobic`, `bikeWinter`; `makeSession` con `recoveryMain`.
- `supabase/functions/mtt-weekly-workouts/index.ts`: `DISCIPLINES`, `DAY_ORDER`, `DISCIPLINE_META`, warmup/cooldown per disciplina; `toContentBlock` con `day`/`optional`; `renderStaticContent` con `strength` e `tips_by_discipline.strength`; `validateContent(c, skeleton)` esige forza se nello scheletro; `applySkeletonMeta` ricopia giorno/facoltativo/disciplina sui blocchi LLM; Telegram con agenda per giorno (`📅 LUNEDÌ`) e fallback per disciplina; fix titolo brick.
- `supabase/functions/mtt-weekly-workouts/newsletter.ts`: `NewsletterBlock` con `day`/`optional`, sezione 💪 Forza in HTML e plain text.
- `app/src/lib/mttWorkouts.ts`: `strength` nei tipi, `day`/`optional`, `normalizeBlock` e normalizzazione con fallback.
- `app/src/pages/TeamWorkoutsPage.tsx`: tab dinamici (Forza solo se presente), icone/colori, badge giorno/facoltativo, brick run.
- `app/src/pages/AdminPage.tsx`: modal dettagli con loop dinamico swim/bike/run/strength, badge giorno/facoltativo, brick.
- `docs/project/mtt-allenamenti-come-funzionano.md` + `.html` + `.pdf`: aggiornati a step B (tassonomia, struttura, limiti risolti/aperati, stato B/C/D).

### Verifiche
- `npm run build` in `app/` OK (tsc + vite).
- `deno check supabase/functions/mtt-weekly-workouts/index.ts` OK con `~/.deno/bin/deno`.
- PDF rigenerato da HTML con WeasyPrint in venv temporaneo (`/tmp/mdvenv`); `tools/markdown_to_pdf.py` richiede `markdown` + `xhtml2pdf` non installati e ha output di default errato (`GUIDA_UTENTE.pdf`) se non si passano entrambi gli argomenti.

### Struttura settimanale standard (novembre / fase transizione «Forza e tecnica»)

| Giorno | Obbligatorio | Facoltativo (stessa giornata) |
|---|---|---|
| Lunedì | Forza - Corpo libero (A) | — |
| Martedì | Corsa - Gruppo con il coach | Tapis (corsa indoor, pendenza 1-2%) |
| Mercoledì | Bici - Tecnica e fondo (uscita) | Bici su rullo (80-120min Z2) |
| Giovedì | Nuoto - Gruppo in piscina (coach) | Nuoto - Tecnica e variazioni 2.300–2.500 m (alternativa per chi non può venire con il coach), Nuoto a secco (30-40min) |
| Venerdì | Forza + corsa - Circuito (B) | — |
| Sabato | Bici - Fondo Z2 con blocchi forza | — |
| Domenica | Corsa - Lunga facile (facoltativa) | — |

Regola: una sola disciplina cardio principale per giorno, con l'eccezione del giovedì (nuoto gruppo con coach oppure nuoto tecnica autogestito, per chi non può venire in piscina con il coach). Le varianti facoltative sono alternative reciproche, non aggiuntive. Il tapis si può inclinare (pendenza 1-2%). File: `supabase/functions/mtt-weekly-workouts/periodization.ts`, blocco `transition && month === 10`.

### Da fare
- Step C: OCR dei 119 scansionati (34/38 del 2026) e iniezione archivio nel prompt/fallback.
- Step D: ancoraggio gare/periodo.

### Deploy e settimana 46 (12/11/2026)
- Edge Function `mtt-weekly-workouts` **deployata** su `bwzzvdwiimvdwkiytknc` con le modifiche step B (asset `index.ts`, `newsletter.ts`, `periodization.ts`).
- Nota operativa: il token in `~/.supabase/access-token` appartiene a un altro account e non vede questo progetto (403). Usare `SUPABASE_ACCESS_TOKEN="$SUPABASE_MCP_TOKEN"` per il deploy; il service role per invocare la funzione si ricava da `GET /v1/projects/<ref>/api-keys`.
- **Correzione 12/11 (sera)**: il giovedì il gruppo si allena insieme in piscina con un'ora a disposizione. Schema aggiornato: Lun Forza A, Mar nuoto tecnica, Mer corsa qualità, **Gio nuoto gruppo 60'**, Ven Forza B/circuito, Sab bici Z2, Dom corsa lunga facoltativa. Rimossa la seduta nuoto facoltativa del venerdì (secondo nuoto = gruppo).
- **Settimana ISO 46 rigenerata due volte** (`status=draft`): dopo un fallback statico intermedio, un nuovo tentativo ha prodotto la versione `generated_by=ai`. Titolo «Allenamenti MTT - Settimana 46/2026 · Forza e tecnica (sett. 2/4)», giorno corretto su tutti i blocchi.
- `periodization_test.ts` aggiornato alla nuova struttura (11 test, tutti passati). Attenzione: la ISO week 9 è ancora febbraio/base; per testare `build` usare almeno la settimana 13.
- **Correzione 12/11 (notte)**: il **martedì sera** il gruppo fa la **corsa con il coach**, quindi la corsa di gruppo sostituisce la corsa qualità del mercoledì. Il nuoto tecnica 2.300–2.500 m si sposta al **mercoledì**. Schema definitivo: Lun Forza A, **Mar corsa gruppo con coach**, **Mer nuoto tecnica**, Gio nuoto gruppo piscina 60', Ven Forza B/circuito, Sab bici Z2 con blocchi forza, Dom corsa lunga facoltativa. Codice: `runGroup` al posto di `runQuality`, `swimTechnique.day = Mercoledì`, intro/newsletter aggiornate, 12 test PASS. **Da fare**: deploy Edge Function e nuova rigenerazione della settimana 46.

### LLM Groq — stato attuale (12/11/2026)
- `LLM_API_KEY` impostata su Supabase Edge `mtt-weekly-workouts` (chiave Groq fornita dall'utente, presente in `~/.config/opencode/secrets/mtt/llm.env`).
- Modello default: `openai/gpt-oss-120b` (l'unico modello Groq funzionante con questa chiave; `llama-3.1-8b-instant`, `llama-3.3-70b-versatile`, `gemma2-9b-it`, `llama3-8b-8192` → model_not_found o model_decommissioned).
- L'LLM si attiva (`renderWithLLM` chiama Groq, riceve HTTP 200) ma il JSON prodotto non passa `parseJsonLoose`/`validateContent` → `generated_by='rules'` (fallback statico).
- `parseJsonLoose` ripara già BOM e virgole trailing; errori residui: virgolette non escapate dentro stringhe, caratteri di controllo.
- Rate limit Groq free tier: 8000 TPM per `openai/gpt-oss-120b` (errore 429 su test ravvicinati; attendere ~10-30s tra i tentativi).
- Per attivare l'LLM in modo affidabile servirebbe: modello Groq diverso con JSON più stabile, oppure parsing JSON più tollerante, oppure prompt LLM più stringente sul formato JSON.
- Fallback statico funziona correttamente: bozza settimana 46 generata con tutti i blocchi (forza lun/ven, corsa gruppo mar, nuoto gruppo gio, nuoto a secco gio, bici tecnica mer, bici su rullo mer/sab, bici Z2 sab, corsa lunga dom, tapis mar/dom facoltativi).

### Deploy e rigenerazione settimana 46 (13/11/2026)
- Allineato il codice allo schema definitivo: blocco `transition && month === 10` ora usa `bikeTecnica` (Mer), `swimTechnique` (Gio, facoltativa, alternativa al gruppo per chi non può venire con il coach) + `swimGroup` (Gio), `bikeRoller` come alternativa del mercoledì; rimossa la doppia `treadmillRun`; Sab solo bici Z2; Dom corsa lunga facoltativa.
- Copy corretta: «3 discipline obbligatorie (nuoto, bici, corsa)» al posto di «3 sedute» in `index.ts` (intro, newsletter, prompt LLM) e `periodization.ts` (`weeklyNotes`).
- `applySkeletonMeta` ricopia day/optional/durata/titolo dallo scheletro e, per la seduta «Nuoto - Gruppo in piscina», **reintegra in modo deterministico** il rimando «Se non puoi venire al gruppo, scegli la seduta "Nuoto - Tecnica e variazioni" di oggi» quando il LLM lo omette (verificato in app e newsletter).
- Test aggiornati (`periodization_test.ts`, `index.test.ts`): **33/33 PASS**; `deno check` pulito; `npm run build` in `app/` OK.
- Edge Function deployata, versione finale **v70** (13/11 11:30 UTC), asset allineati al codice locale.
- Settimana ISO 46 rigenerata: `generated_by=ai`, `llm=openai/gpt-oss-120b`, `status=draft`, `updated_at=2026-11-13T10:30:26Z`. Verificati i blocchi: Mar corsa gruppo + tapis facoltativo, Mer bici tecnica (+ rullo facoltativo), Gio nuoto gruppo + nuoto tecnica alternativa + nuoto a secco facoltativo, Sab bici Z2, Dom corsa lunga facoltativa, Lun/Ven forza.
- Prova `send-newsletter` inviata a bonfantistefano4@gmail.com (`{success:true,total:1,sent:1,failed:0,test:true}`), record `status=approved`, `newsletter_sent_at=null` (la prova non marca l'invio). Resta la validazione della bozza prima dell'invio domenicale 15/11.

### Parità app / Telegram / newsletter (13/11/2026)
- **Intro unica**: `content.intro` è l'unico testo mostrato in app, inviato su Telegram e nella newsletter. `newsletter.intro` viene allineato automaticamente a `content.intro` in `renderWithLLM` e nel handler `generate`; `buildNewsletterHtml`/`newsletterPlainText` ignorano `newsletter.intro`. Il campo `intro` del pannello newsletter in Admin ora scrive anche `content.intro` (`updateNewsletter` in `app/src/lib/mttWorkouts.ts`).
- **Newsletter con dettaglio completo** (`newsletter.ts`): ogni blocco mostra Riscaldamento / Parte principale / Defaticamento / Corsa dopo bici / Consigli, più «Consigli <disciplina>» da `tips_by_discipline` e blocco «Come adattare in base alle tue capacità» (`adaptation_tips`), come in app. `NewsletterBlock` esteso con `warmup/cooldown/tips`.
- **Telegram**: il blocco finale mostra i consigli di tutte le discipline (`tips_by_discipline`), non solo Forza.
- **App** (`TeamWorkoutsPage.tsx`): aggiunto box «Consigli <disciplina>» nel tab attivo, prima del blocco adattamento.
- **Prompt LLM**: la descrizione di `content.intro` incorpora le indicazioni prima date a `newsletter.intro` (FTP, RPE, fase); `newsletter.intro` è descritto come «stesso testo di intro».
- Verifiche: **34/34 test PASS** (nuovo test parità newsletter), `deno check` pulito, `npm run build` OK. Edge Function **v73** deployata; settimana 46 rigenerata (`generated_by=ai`, `status=draft`, intro == newsletter.intro) e prova newsletter inviata a bonfantistefano4@gmail.com, poi record riportato a `draft`.

## Sessione 29 novembre — allineamento repo e verifica invii MTT

### Git (fast-forward autorizzato)
- `triathlon-planner-saas`: `main` `5774e97` → **`9f31334`** con `git merge --ff-only @{upstream}`; fetch riuscito, divergenza finale `0 0`, working tree pulita. I 15 commit intermedi sono solo daily backup `2026-11-15..29` (`backups_history/`, 60 file, +194.070 righe) — nessuna modifica di codice.
- `zbn-ops-dashboard`: `main` `7745939` → **`db09915`** (2 commit `chore: refresh dashboard data`, file `app/data/portfolio-summary.json` e `app/data/projects-index.json`), divergenza finale `0 0`, working tree pulita. Nessun push/rebase/stash.

### Verifica DB `team_workouts` (Management API con PAT, accesso autorizzato)
- W45/2026: `status=sent`, `generated_by=ai`, `approved_at=2026-11-04T12:45:39Z`, `sent_at=2026-11-08T18:37:16Z`, `newsletter_sent_at=2026-11-08T18:37:24Z` — **unico invio riuscito del periodo**.
- W46/2026: `status=error`, `generated_by=rules`, `approved_at=2026-11-16T06:19:59Z`, `updated_at=2026-11-16T06:20:21Z`, `sent_at=null`, `newsletter_sent_at=null`, `telegram_message_ids=[]`. `sources` indicano fallback statico per `http-error` del LLM.
- W47/2026: `status=error`, `generated_by=rules`, `approved_at=2026-11-21T07:45:02Z`, `updated_at=2026-11-22T20:33:53Z`, `sent_at=null`, `newsletter_sent_at=null`, `telegram_message_ids=[]`. Stesso fallback LLM `http-error`.
- W48/2026: `status=draft`, `generated_by=ai`, `generated_at=2026-11-28T14:09:55Z`, nessuna approvazione/invio. Titolo «Allenamenti MTT - Settimana 48/2026 · Forza e tecnica (sett. 4/4 · scarico)».
- Nessuna settimana 49 presente. `teams.mtt.telegram_chat_id` = `-5117971075` (corretto). Nessun record ha `mywhoosh_workout_id` nelle settimane 45–48.

### Workflow Actions e codice deployato
- API GitHub pubblica: run 15/11 `43752907143` (19:31Z) e `43755984579` (20:04Z) **success**, ma a quell'ora W46 non era ancora approvata (approvazione il 16/11 06:19Z) → run a vuoto. Run 22/11 `45067067724` (20:33Z) **failure** nello step «Send approved MTT workouts» → il workflow imposta `status='error'` (`mtt-weekly-workouts.yml:109-112`). Run `45068991688` (20:53Z) success = no-op (record non più `approved`). Log dei job non scaricabili senza permessi admin (HTTP 403), quindi il messaggio d'errore esatto non è noto.
- Edge Function `mtt-weekly-workouts` deployata **v74**, aggiornata `2026-11-14T09:52:23Z`; `index.ts` e `newsletter.ts` identici a quelli locali. `periodization.ts` deployato è invece più vecchio: manca il commit locale `5774e97` (14/11 16:31 CET, «separate session phases and correct winter bike totals»), mai pushato prima del 29/11 → fasi warmup/cooldown e durate bici invernali diverse da quelle previste.
- `TELEGRAM_BOT_TOKEN` deployato risulta aggiornato il 28/10 (coerente con la sostituzione a `@saas_planner_bot`). Il file locale `~/.config/opencode/secrets/mtt/telegram_bot_token.txt` è invece stantìo (25/10, `lisa_coach_bot`, id 8861248485): `getChat`/`getChatMember` sul gruppo `-5117971075` rispondono «chat not found». **Non è prova del token deployato**, che è write-only.

### Da fare
- Verificare con l'utente che `@saas_planner_bot` sia ancora nel gruppo MTT e che il token deployato sia valido; senza questa verifica non si può determinare la causa del mancato invio.
- Solo su conferma esplicita: riportare W46/W47 a `approved` e reinviare (azione di produzione), oppure rigenerarle.
- Deployare il `periodization.ts` allineato a `5774e97`.
- Il catalogo `races_full.json` e i backup 15–29/11 sono allineati; restano aperture precedenti (OCR 119 scansionati, push MyWhoosh automatico, 36 atleti senza `user_plan`).

## Sessione 29 novembre (seconda parte) — approvazioni, deploy v75, rigenerazione W48
- Conferma dell'utente: `@saas_planner_bot` è presente nel gruppo MTT. L'utente riferisce di vedere in Telegram le settimane del 16 e del 22 → **non reinviare** W46/W47 (rischio duplicazione dei messaggi).
- W46/W47 riportate a `status=approved` il 2026-11-29T10:32:14Z via Management API; `sent_at` resta `null` e `telegram_message_ids=[]`. Nessun reinvio eseguito. Il workflow domenicale interroga solo la settimana ISO corrente, quindi il cambio di stato non genera invii automatici delle settimane passate.
- Verifiche locali prima del deploy: `deno check` pulito su `index.ts` + `periodization.ts`; `deno test --no-check --allow-env` **64/64 PASS**.
- Deploy autorizzato: `supabase functions deploy mtt-weekly-workouts --project-ref bwzzvdwiimvdwkiytknc` → Edge Function **v75** (`updated_at` epoch `1795948394187`). Sorgente riscaricata con `--use-api` in `/tmp/opencode/verify-v75/`: `index.ts`, `newsletter.ts`, `periodization.ts` **identici al locale (3/3)**. Warning «Docker is not running» durante il deploy, senza conseguenze.
- W48 rigenerata il 2026-11-29T10:33:44Z tramite invoke Edge con `MTT_SERVICE_ROLE_KEY` (HTTP 200): `generated_by=ai` (`openai/gpt-oss-120b`), `status=draft`, titolo invariato, `newsletter.intro == content.intro`. **Nessun invio**: settimana in attesa di review condivisa.
- Discrepanze emerse dalla review (da correggere solo su conferma): `periodization.ts:85` `scaled()` scala solo durate nel formato `^(\d+)\s*min$`; per `bikeWinter` (`:435`) l'etichetta in ore resta `2h25–3h25 outdoor / 1h45–2h25 rulli` mentre `recoveryMain` (`:446`) prescrive 60–70 min → nella W48 il titolo indica 2h25–3h25 ma il contenuto dice 60–70 min. `bikeTecnica` (`:231` 60 min → `:241` recupero 45 min) genera durata 40 min con parte principale da 45 min.
- Prossimo: completare la review condivisa del contenuto W48; poi approvazione/invio. Valutare le due correzioni di durata e la causa del mancato persistere di `telegram_message_ids` (il catch `sendError` non salva gli ID parziali).

## Sessione 29 novembre (terza parte) — correzione durate in scarico
- Su richiesta esplicita dell'utente («correggi le due durate», «non approvo, dobbiamo discuterne prima») ho corretto `periodization.ts` **in locale**, senza deploy e senza toccare lo stato della W48 (resta `draft`):
  - aggiunto `recoveryDuration?: string` a `SessionInput`; `makeSession()` lo usa in scarsa priorità rispetto a `scaled()` quando `recovery=true`;
  - `bikeWinter`: `recoveryDuration: '60-70min'` ↔ `recoveryMain` già a 60–70 min (prima l'etichetta restava «2h25–3h25 outdoor / 1h45–2h25 rulli» perché `scaled()` riconosce solo `^(\d+)\s*min$`);
  - `bikeTecnica`: `recoveryMain` 45 min → 40 min, allineato alla durata già scalata a 40 min.
- Aggiunti 2 test di regressione in `periodization_test.ts` (durata main delle due sessioni bici in scarico). Verifiche: `deno check` pulito; `deno test --no-check --allow-env` **66/66 PASS** (erano 64/64).
- **Non eseguiti**: deploy della correzione (Edge resta v75, col vecchio calcolo durate) e rigenerazione della W48 con le durate corrette. Servono autorizzazione esplicita prima di procedere; nessuna approvazione o invio della W48.

## Sessione 29 novembre (quarta parte) — decisioni dalla review condivisa
L'utente ha risposto ai 5 punti aperti:
1. **Bici di sabato**: si fa outdoor per chi può, rulli per chi non può; le durate sono quindi **diverse per modalità** e vanno decise dal coach AI + dal codice di periodizzazione. → La correzione locale appena fatta (`recoveryDuration: '60-70min'`) è da rivedere: non deve essere un valore unico, ma due durate (outdoor / rulli) coerenti con la logica di scarico.
2. **Struttura 3 obbligatorie + 2 forza + facoltative**: **confermata**.
3. **Periodo/gare target**: non ancora scelte le gare; per ora si imposta il tutto su **luglio 2026**. Le gare specifiche restano da definire.
4. **Sessioni con coach Simone**: confermato che restano fuori dal conteggio e il programma è deciso dal coach.
5. **Immagini nei workout e push MyWhoosh automatico**: **stand by**, non si tocca per ora.

Stato invariato: Edge v75, W48 ancora `draft` con i vecchi valori, nessun invio. La correzione delle durate resta in locale e va riscritta secondo il punto 1 prima di qualsiasi deploy/rigenerazione.

## Sessione 29 novembre (quinta parte) — durate distinte outdoor/rulli
Ho riscritto la correzione locale seguendo il punto 1 dell'utente (il coach AI + la periodizzazione decidono durate diverse per le due modalità):
- `periodization.ts`: aggiunto `scaleToRecovery()` (scalar a 0,65 arrotondato a 5 min) e `scaledCompound()`, che scala **ogni** intervallo in un'etichetta composta; `makeSession()` usa `scaledCompound()` al posto di `scaled()` (che resta per le durate semplici `Nmin`). Rimosso l'override `recoveryDuration: '60-70min'` da `bikeWinter`.
- `bikeWinter` in scarico: durata derivata `1h35–2h15 outdoor / 1h10–1h35 rulli` e `recoveryMain` «70-110min facili in Z2 outdoor, oppure 45-70min sui rulli» → main + 25min di warmup/cooldown = la durata indicata. `bikeTecnica` resta 40min con main a 40min.
- Test aggiornati: «recovery: bici fondo Z2 mantiene durate distinte outdoor e rulli» (etichetta e presenza di entrambe le modalità) e «recovery: durata bici su rullo alternativa resta un intervallo di minuti». Durante la verifica è emerso un bug di `scaledCompound()` su intervalli tipo `80-120min` (diventava `80-1h20`): ora l'alternativa regex `(\d+)-(\d+)\s*min` viene scalata come intervallo → `50-80min`. Verifiche finali: `deno check` pulito, `deno test --no-check --allow-env` **67/67 PASS**. Durate bici in scarico verificate: tecnica `40min`, fondo `1h35–2h15 outdoor / 1h10–1h35 rulli`, rullo alternativo `50-80min`.

## Sessione 29 novembre (sesta parte) — causa del fallimento invio W46/W47
L'utente ha fornito l'export Telegram `/home/sbonfanti/Scaricati/Telegram Desktop/ChatExport_2026-11-29/messages.html` (gruppo «MTT Allenamenti e Gare», 5722 righe). Analisi con BeautifulSoup:
- `SaaS_Planner_Bot` risulta invitato nel gruppo il 7 marzo 2026 → token/bot corretti.
- **W46**: 20 messaggi inviati il 16/11 alle 07:20:03–07:20:21 CET. **W47**: 20 messaggi il 22/11 alle 21:33:30–21:33:52 CET. **W45** (unico `sent`): 11 messaggi l'08/11 19:37 CET, incluso il messaggio finale «💡 COME ADATTARE GLI ALLENAMENTI».
- Dal `content` delle W46/W47 il numero atteso è **23 messaggi**: 1 header + 7 intestazioni giorno + 12 blocchi + 2 messaggi di scelta + 1 messaggio consigli finali. L'export si ferma esattamente al 20° (bici del sabato): mancano **`📅 DOMENICA`**, la corsa lunga facoltativa di domenica e il messaggio finale di adattamento.
- **Causa più probabile**: limite Telegram di ~20 messaggi/minuto per gruppo (documentato nel Bot FAQ; 429 `Too Many Requests` con `retry_after`). Il 21° invio (`sendMsg` in `index.ts:935-952`) è stato rifiutato; il `catch` a `:1035-1041` imposta `status='error'` e rilancia **senza salvare i `messageIds` già accumulati** → `telegram_message_ids=[]` e `sent_at=null` pur con 20 messaggi consegnati. Non è un problema di token o chat ID.
- Non essendoci i log Actions (403 senza permessi admin) la causa non è provata al 100%, ma il match 20/23 e la finestra di 18 secondi sono decisivi.
- Implicazione: W46/W47 sono state consegnate **incompleta**; il mancato reinvio totale evita duplicati ma lascia il gruppo senza domenica e consigli. Valutare un invio **solo dei 3 messaggi mancanti**, previa autorizzazione esplicita e con deduplica.
- Fix da proporre: pacing ~1 msg/s e retry su 429 rispettando `retry_after`; salvataggio incrementale di `telegram_message_ids` anche in caso di errore; eventuale azione `resume` per inviare solo i messaggi mancanti senza duplicare.
- **Ancora non eseguiti**: deploy (Edge resta v75) e rigenerazione della W48. Nessuna approvazione o invio.

## Sessione 29 novembre (settima parte) — fix invio Telegram e giudizio sulla varietà
- Decisione dell'utente: **lasciar stare W46/W47** e concentrarsi sul fix per la W48; richiesto un giudizio sul fatto che gli allenamenti sembrino sempre gli stessi.
- Fix implementato in locale in `supabase/functions/mtt-weekly-workouts/index.ts` (**non deployato**):
  - `TELEGRAM_SEND_INTERVAL_MS = 3100` (~19 msg/min, sotto il limite Telegram di ~20 msg/min nei gruppi) e `TELEGRAM_MAX_SEND_ATTEMPTS = 4`;
  - nuova `telegramRetryDelayMs(status, retryAfterSeconds, attempt)` esportata: 429/5xx ritentabili con `retry_after + 1s` oppure backoff `2^attempt`; 4xx non ritentabili;
  - `sendMsg()` ora spazia gli invii, parsa il body con `.catch(() => ({}))`, legge `retry_after` da `parameters.retry_after` o dall'header `Retry-After` e, dopo **ogni** messaggio, salva incrementalmente `telegram_message_ids` tramite `persistMessageIds()`; il catch finale lascia `status='error'` ma gli ID già inviati non vanno più persi.
- Verifiche: `deno check` pulito; `deno test --no-check --allow-env` **70/70 PASS** (3 nuovi test sul backoff). Limite wall-clock Edge: 150s sul piano free → 23 messaggi × 3,1s ≈ 71s, compatibile anche con un retry di 30s.
- **Giudizio sulla ripetitività (confronto DB W45–W48)**: l'impressione dell'utente è corretta. W46 e W47 hanno il `content` **identico** tranne titolo («sett. 2/4» vs «sett. 3/4»), una frase dell'intro («carico medio» vs «picco del mesociclo, carico massimo») e `newsletter.extra` (cena di Natale solo in W46). Tutte le 12 sedute, durate, fasi e consigli sono gli stessi.
- Causa tecnica: `buildSessions()` nel ramo novembre (`phase === 'transition' && month === 10`, `periodization.ts:489-503`) calcola `hard = !isRecovery && weekInMeso === 3` (`:479`) ma **non lo utilizza**: `bikeWinter`, `runOutdoor`, `tapis`, `swimTechnique`, forza e corsa lunga sono identiche nelle settimane 2 e 3. W45 (sett. 1) appartiene al blocco base con bici a 100min; W48 (sett. 4) è lo stesso schema di novembre in scarico.
- Proposta **non applicata**: usare `hard` nel ramo novembre per differenziare la settimana 3 (più volume/intensità su bici e corsa lunga, 3 giri di forza), coerente con l'intro che la definisce «picco del mesociclo».

## Sessione 29 novembre (ottava parte) — metodo di allenamento formalizzato
- Dopo la richiesta dell'utente («l'allenamento è matematica», servono atleti professionisti FITRI), ho fatto ricerca web e ho posto tre domande. Risposte dell'utente:
  1. «purtroppo sono allenamenti generici per tutti quindi ognuno dovrà farli a seconda del suo livello ma possiamo usare i valori in percentuale per esempio 80% dell FTP oppure Z1 Z2 ecc ecc sia in corsa che in cilismo e nuoto»;
  2. «non ho un protocollo»; gli atleti «si arrangiano», le informazioni vanno date via newsletter «come farebbe un bravo coach»;
  3. «sì sono professionisti siamo iscritti alla fitri e facciamo i campionati italiani»; non è possibile associare atleta→gara perché sono troppi.
- Ho autorizzato e scritto **`docs/project/metodo-allenamento-mtt.md`**: source of truth per intensità, test, periodizzazione e validazione numerica. Contiene: FTP 20’×0,95 e zone %FTP; ritmo soglia e bande Daniels per la corsa (non «%FTP»); CSS 400/200 con zone e `CSS+secondi` per il nuoto; forza 2×25–30’ separata; mesociclo 3:1 con `hard` usato e scarico calcolato −35/40%; finestra gara luglio 2026 con taper individuale spiegato in newsletter; validazione numerica su profilo di riferimento (TSS/CTL/ATL/TSB) prima del LLM; obbligo di scrivere zona/percentuale in ogni seduta; prompt da riscrivere da «amatori» ad atleti FITRI.
- **Non eseguito**: alcun codice, deploy, DB, rigenerazione W48, approvazione o invio. Edge resta v75, W48 resta `draft`. Il documento è bozza da validare con Luca/Simone e commissione tecnica.
- Prossimo step: validare una settimana di esempio in formato relativo; solo dopo approvazione migrazione prompt + motore di validazione con test e deploy dedicati.

## Sessione 29 novembre (nona parte) — esempio W48 in formato relativo
- Su richiesta esplicita («vediamo la settimana 48») ho letto il `content` del record W48 ancora in DB (`draft`, `generated_by=ai`, 29/11 10:33Z) e ho scritto **`docs/project/settimana-48-esempio-relativo.md`**: non è il record DB, non è approvato e non è inviato.
- L'esempio applica il metodo: durate totali coerenti (riscaldamento + principale + defaticamento), intensità esplicite (`56–75% FTP`, `CSS + 7–16”/100 m`, `T + 60–90”/km`, RPE), scarico calcolato −35/40%, sabato `1h35–2h15 outdoor / 1h10–1h35 rulli` con main 70–110’ / 45–70’ al 65% FTP, mercoledì 50’ totali, rullo 50–80’, nessuna T/I.
- Include bozza newsletter con test, adattamento, forza, finestra luglio 2026 e verifica numerica con profilo FTP 250 W (bici ≈100 TSS outdoor / ≈78 rulli).
- Ho corretto un refuso («约» → «cioè») e aggiunto il link bidirezionale da `metodo-allenamento-mtt.md`.
- **Non eseguito**: alcun codice, deploy, DB, approvazione o invio. Edge resta v75, W48 resta `draft`. In attesa di validazione di zone, tono e struttura prima di migrare prompt/motore.
- Su richiesta dell'utente («aggiungiamo una sessione di nuoto da fare quando possibile») ho aggiunto all'esempio un **nuoto tecnico extra facoltativo da 30–35’**, senza giorno fisso: 300 m sciolti + 4×50 tecnica + 300–400 m a `CSS + 8–16”/100 m` + 100 m defaticamento (~700–850 m), alternativa a secco se non c'è piscina. Resta fuori dalle 3 obbligatorie, non sostituisce il giovedì e si salta senza compensare. Aggiornati tabella, scheda, newsletter e verifica numerica. Nessuna modifica a codice/DB/invii.
- Dopo la domanda «la prossima settimana si differenzierà da questa?» e l'ok «vediamola», ho scritto **`docs/project/settimana-49-esempio-relativo.md`** (30/11–6/12, **Base 1/4**, non DB/non inviata). Differenze W48→W49: volume +50/60%, bici 225–280’ con 2 blocchi Z3 al 78–85% FTP, sabato 2h30–3h outdoor / 2h–2h20 rulli, corsa con 2×8’ T (RPE 6), forza 3 giri 30–35’, nuoto con 2×100 a `CSS + 2–6”`, extra facoltativo 35–40’. Mesociclo W49 carico → W50 medio → **W51 picco `hard`** → W52 scarico; `hard=false` in W49. Verifica FTP 250 W: bici ~190 TSS outdoor / ~165 rulli vs ~100/~78 della W48. Corretti due refusi (`new`→`nuovi`, carattere CJK) e aggiunto il link da `metodo-allenamento-mtt.md`. Nessuna modifica a codice/DB/deploy/invii.
- **Regola dell'utente (da applicare a tutte le settimane):** «il nuoto extra quando possibile sempre min 2000mt». Aggiornati W48 e W49: extra da **45–50’, almeno 2.000 m** (W48: 400 sciolti + 4×50 tecnica + 1.200–1.400 Z2 + 200 defaticamento; W49: 400 + 4×50 + 1.300–1.500 Z2 + 200). Se non c'è piscina l'extra si salta: mobilità/remate a secco non sostituiscono il metraggio. Aggiornati anche tabella, newsletter, verifiche numeriche e tabella del metodo. Nessuna modifica a codice/DB/invii.
- **Correzione dell'utente:** «gli allenamenti dovrebbero essere anche variati per non dare alla noia +1200mt consecutivi in piscina non te li fa nessuno». Ho riscritto l'extra in entrambe le settimane: **2.200 m spezzati in serie da 25–200 m** (4×100 sciolti, 4×50 tecnica con compiti diversi, 4×200 o 3×200 Z2, pull, 8×25 gambe/completo, dorso), nessun blocco >200 m. Anche il giovedì W48 ha il pull passato da 400 m a 2×200. Aggiunto al metodo il principio «varietà dentro la seduta» e la frase sul metraggio spezzato; aggiornate newsletter e verifiche. Nessuna modifica a codice/DB/invii.
- **Attrezzi nuoto (utente):** «noi usiamo pull palette e pinne e boccaglio uno più di uno o tutto assieme così si variano gli allenamenti nuoto» + «anche tavoletta». Aggiunta al metodo la sezione **Attrezzi — rotazione** con pull, palette, pinne, boccaglio e tavoletta: uno, più di uno o tutti assieme, ma combinazione cambiata serie per serie; palette solo con tecnica consolidata, pinne non in Z3, boccaglio per posizione/respirazione, tavoletta per gambe/bracciata. Aggiornate entrambe le settimane: giovedì e extra ora alternano `boccaglio`, `tavoletta + pinne`, `pull + palette + boccaglio`, `pinne + boccaglio`, serie libere e una serie con tutti gli attrezzi; newsletter e verifiche aggiornate. Nessuna modifica a codice/DB/invii.

## Sessione 29 novembre (decima parte) — migrazione del metodo nel generatore (solo locale)
- L'utente ha approvato («ok approvo») la W48 come **esempio di metodo** e il passo successivo: prompt + motore numerico, **con test e deploy dedicati**. Ho proceduto solo con codice e test locali: **nessun deploy, nessuna rigenerazione, nessuna approvazione o invio**.
- **`index.ts`**: system prompt riscritto per atleti FITRI professionisti (intensità relative `%FTP`/zone/CSS/ritmo T, valori assoluti dichiarati «di riferimento», rotazione attrezzi nuoto, nessun blocco >200 m); intro statica, `tips_by_discipline.swim`, `adaptation_tips.ftp` statico, schema LLM `intro` e schema `adaptation_tips` allineati. Aggiunto al prompt il profilo di riferimento generato da `referenceZones()` (FTP 250 W → Z1 <138, Z2 140–188, Z3 190–225, Z4 228–263 W; CSS 1:50/100 m; T 4:30/km).
- **`periodization.ts`**: `weeklyNotes` FITRI; **wiring di `hard` nel ramo novembre** (prima calcolato e non usato, causa W46=W47). Ora la settimana 3 ha: `strengthA` 4 giri (invece di 3), `strengthCircuit` 4 serie (invece di 3), `bikeWinter` `2h40–3h40 outdoor / 2h–2h30 rulli` (invece di `2h25–3h25 / 1h45–2h25`) con main coerente, `runLongOptional` 95min su 14–17 km (invece di 80min su 12–15 km). Le sedute con coach Simone non sono state toccate, come da conferma dell'utente.
- **Nuovo `numerical-validation.ts`**: profilo di riferimento esplicitamente dichiarato non-prescrittivo; `referenceZones()`, `parseDurationRange()` (minuti, ore, intervalli composti outdoor/rulli), `totalMinutes()`, `validateNumericalWeek(current, previous?)` con 7 controlli: scarico 50–80% del volume precedente (target 65%), progressione ≤+10% tra settimane di carico ≥2, zero Z3/Z4/sprint in scarico, max 2 giorni duri consecutivi, forza distante ≥2 giorni, coerenza grossolana delle durate, **picco (sett. 3) diverso dalla settimana 2**. Le soglie larghe sono deliberate: il motore segnala anomalie nei log/sources, non blocca la generazione.
- **`index.ts` / `handleGenerate`**: validazione numerica eseguita **prima** di `renderWithLLM`, su `buildWeekSkeleton` della settimana e della precedente; esito in `console.warn`, in `ai_prompt_used` (`numerical=ok|N-issues`) e in `sources`. I numeri restano proprietà dello scheletro deterministico: l'LLM può solo espanderli in prosa.
- **Nuovi test**: `numerical_validation_test.ts` (8 test: zone, parsing, W44–W51 senza anomalie, picco W47≠W46, rilevamento picco identico/Z3 in scarico/progressione >10%/3 giorni duri) + 1 test in `periodization_test.ts` sul carico della settimana 3.
- **Verifiche**: `deno check` pulito su `index.ts` e test; `deno test --no-check --allow-env supabase/functions/mtt-weekly-workouts/` **79/79 PASS** (erano 70/70). `deno eval` di controllo: W44–W51 tutte `OK`.
- **Restano bloccati da ok esplicito separato**: deploy Edge v75 → v76, rigenerazione W48, approvazione W48, invio Telegram/newsletter. Nessun commit/push eseguito.

## Sessione 29 novembre (undicesima parte) — produzione completata
- L'utente ha autorizzato **tutte e cinque** le operazioni: commit locale, deploy Edge, rigenerazione W48, approvazione, invio. Eseguite in sequenza, con verifica dopo ogni passo.
- Commit `7a75b87` (`feat(mtt): metodo relativo FITRI, validazione numerica e invio Telegram affidabile`, 13 file, 1132 inserzioni), poi `9f3ce2c` (allineamento schema intro/testo statico), `9fe34d0` (diagnostico `http-error` nei `sources`) e `016817a` (`max_completion_tokens` 4000 → 16000). `deno check` pulito e **79/79 test PASS** dopo ogni modifica.
- Deploy Edge `mtt-weekly-workouts` tramite `supabase functions deploy ... --no-verify-jwt --use-api`: versione finale con fix 16000 token. Nessun push richiesto.
- **Diagnosi LLM (l'utente: «vediamo di capire perchè non va llm mi sembra avessimo usato groq»)**: Groq rispondeva **HTTP 400** — `max completion tokens reached before generating a valid document: the output was truncated to fit max_completion_tokens`. Il modello usato è corretto (`openai/gpt-oss-120b` su `LLM_BASE_URL=https://api.groq.com/openai/v1`); il problema era il limite di 4000 token, insufficiente per lo schema JSON strict. Aggiunto diagnostico temporaneo nei `sources` (HTTP status + errore troncato a 300 char), poi fixato il limite a 16000. Rigenerazione finale: `generated_by=ai`, `llm=openai/gpt-oss-120b`, `numerical=ok`, `sources` senza fallback.
- **W48 (id `04c93ead-4371-42d5-b82e-6de6f8adc636`)**: rigenerata in AI il 29/11 17:08Z, approvata 17:09:36Z (`approved_by` UUID admin `4f3e45bc-fe1d-432e-b646-e35fa8b45e10`), inviata 17:11:15Z. Risposta `send`: **23/23 messaggi Telegram** e newsletter **35/35 inviate, 0 failure**. `status=sent`, `newsletter_sent_at=17:11:27Z`, `jsonb_array_length(telegram_message_ids)=23`. Il pacing anti-429 ha risolto il problema delle settimane precedenti (20/23).
- Nota operativa: Management API richiede body `{"query":"..."}` (non `sql`); il campo `telegram_message_ids` è jsonb → usare `jsonb_array_length`. L'azione `send` invia anche la newsletter: non serve un secondo invoke.
- La W48 inviata è AI e in formato relativo (FTP/CSS/T, zone %FTP, RPE come fallback, luglio 2026). Essendo settimana di scarico non contiene l'extra nuoto 2.200 m del documento di esempio: quel documento resta un esempio di metodo, non il record DB.
- Working tree pulito dopo i commit; nessun push effettuato (non richiesto). Nessun'altra operazione di produzione autorizzata.

## Sessione 22 dicembre — diagnosi mancato invio domenicale e fix locale (nessun deploy/DB)

### Diagnosi (evidenze da Actions + DB di produzione, sola lettura)
- **6/12**: cron ritardato (14:00Z → 21:36Z), guardia superata → W50 auto-approvata e inviata (21:37Z, 24 msg TG + newsletter), W51 generata draft 21:38Z.
- **13/12**: i due cron sono partiti con ~15h di ritardo, **lunedì 14/12 alle 04:46Z e 05:24Z** (05:46/06:24 CET); la guardia `romeHour < 16` li ha fatti uscire con `It's 5:00 in Rome — waiting for the 16:00 run` → **nessun invio W51, nessuna generazione W52** (run verdi, silenziosi). W51 è stata poi approvata e inviata **manualmente lunedì 21/12 13:24–13:26Z** (24 msg TG + newsletter, `generated_by=rules`, `llm=none (validation-failed)`).
- **20/12**: cron ritardato (14:00Z → 18:06Z e 18:59Z), guardia superata, ma target = **W52/2026** (settimana del lunedì successivo): `No approved workouts to send` perché **W52 non esiste in DB**; non essendoci invii, il workflow non ha nemmeno generato W53.
- Causa doppia: (1) guardia DST che confonde un cron in ritardo con uno anticipato; (2) generazione della settimana successiva vincolata a `approved.length > 0`, quindi una domenica saltata spezza la catena.
- Il branch `fix/mtt-telegram-retry-freshness` non risolveva nessuno dei due punti (stessa guardia `romeH < 16`, stesso target `now+1`).

### Fix implementato in locale (4 file, non deployato)
- `app/lib/mtt-weekly-send.js`: nuove funzioni pure `scheduledRunDecision(now)` (confronta `now` con le finestre cron domenicali 14:00/15:00 UTC, distingue skip DST, finestra attiva e catch-up in ritardo) e `shouldPrepareNextWeek(isScheduled, freshnessOk)`.
- `.github/workflows/mtt-weekly-workouts.yml`: usa `scheduledRunDecision` al posto di `romeHour < 16`; estrae `prepareNextWeek(target)` e la invoca su **ogni** uscita della run schedulata tramite `finish()` (sganciata dall'invio); notifiche Telegram esplicite su «nessun record» e «nessun workout approvato» (prima silenziosi); `node-version` 20 → 22 (il caricamento `require('./lib/mtt-weekly-send.js')` in `package.json` con `type: module` richiede Node ≥22 per `require(esm)`).
- Test: `app/tests/workflow-freshness.test.js` **73/73 PASS**, `app/tests/workflow-integration.test.js` **9/9 PASS** (inclusi i casi reali 13/12→14/12 e 20/12); YAML e JS embedding validati (`yaml.safe_load` + `node --check`).
- **Non eseguiti**: deploy, applicazione L3, invii, generazione W52. W52 resta da creare/inviare con decisione esplicita (opzione B).

## Sessione 22 dicembre — rilascio fix in produzione e bozza W52
- Su conferma esplicita di Stefano («ok allora facciamo questo fix» + approvazioni puntuali per deploy `--yes`, secret e push del branch feature) è stato eseguito l'intero rilascio secondo la checklist in testata al workflow.
- **Verifica browser/admin**: la pagina Admin «ALLENAMENTI MTT» mostra solo gli stati `draft/approved/scheduled/error` (`getWorkoutDrafts()` in `app/src/lib/mttWorkouts.ts`); i workout `sent` si vedono nella pagina «Allenamenti MTT». Console pulita, nessun errore sulle query `team_workouts`. W49 (`36e2b395`) è `draft` mai inviata (archiviata il 5/12), W50 (`091bf864`) `sent` 6/12, W51 (`c4f4aa33`) `sent` manualmente il 21/12.
- **Pre-flight**: `deno check index.ts` OK; `deno test --allow-all --no-check` 79/79 PASS; unitari 73/73 + integrazione 9/9 PASS.
- **Migration L3 applicata** (`tools/migrations/2026-12-21_mtt_team_workouts_retry.sql`): corretti `dell\'ultimo` → `dell''ultimo` e aggiunto drop idempotente del vincolo legacy `team_workouts_status_check` (che respingeva `'sending'`). Verificate colonne `retry_count/last_error/last_attempt_at`, vincoli `team_workouts_retry_count_range` e `team_workouts_status_valid`, indice `idx_team_workouts_retry`; riesecuzione idempotente OK.
- **Edge `mtt-weekly-workouts` v93** deployata (`--no-verify-jwt`, `verify_jwt:false`); sorgente remota scaricata e comparata 4/4 identica al locale.
- **Secret GitHub**: `TELEGRAM_CHAT_ID=8167454134` (chat personale Stefano, bot `@zbn_ops_bot`); presenti anche `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`.
- **Commit e push**: `97a52c6` su `origin/fix/mtt-telegram-retry-freshness` (7 file, +314/-59), solo branch feature.
- **Smoke test** (dispatch su `fix/mtt-telegram-retry-freshness`, run `51041196517`, job `157589917318`): verde, Node v22.24.0, 73/73 + 9/9 test PASS, target W52/2026 senza record → notifica Telegram «Nessun allenamento per settimana 52/2026» inviata senza errori; nessun invio né modifica DB (dispatch: `autoApprove=false`, niente `prepareNextWeek`).
- **Merge**: PR #19 mergeata su `origin/main` (merge commit `365de6a6`, 11:07Z), tutti i check verdi (CodeQL, Vercel, test). Rollback: revert merge + blocco DOWN della migration L3.
- **W52/2026 generata come draft senza invio** (scelta esplicita dell'utente): id `4d1377cf-a86f-4ab4-adf0-c83fb6663516`, `status=draft`, `generated_by=rules`, `sent_at=null`, via `action=generate` sulla Edge v93. Resta da rivedere e approvare/inviare su richiesta.
- Nota operativa: Management API non espone un endpoint per invocare Edge Functions; per l'invoke è stato usato `https://bwzzvdwiimvdwkiytknc.supabase.co/functions/v1/mtt-weekly-workouts` con `service_role` legacy ottenuto da `GET /v1/projects/{ref}/api-keys`. La colonna settimana in `team_workouts` è `week_number` (non `week`).

## Sessione 22 dicembre — decisione W52/W53 e bozza W1/2027

- **Decisione utente**: W52/2026 (bozza `4d1377cf-a86f-4ab4-adf0-c83fb6663516`, `status=draft`) **non inviata** — gli atleti stanno già svolgendo W51 (inviata manualmente il 21/12). W53/2026 (28 dic–3 gen) **saltata**: nessuna generazione, nessun invio. Ripartenza da **W1/2027 (4–10 gen)**.
- **Bozza W1/2027**: generata come `draft` senza invio, per approvazione esplicita di Stefano entro domenica 3 gennaio 2027. Il workflow auto-approva solo draft con `numerical=ok`; se W1/2027 non viene approvata esplicitamente, il cron di domenica 3 gennaio **non invierà nulla né genererà W2/2027**.
- Documenti aggiornati: `docs/project/project-status.json` e questa sezione.
- **Bozza W1/2027 generata** (id `b958c679-fb50-4a38-91b2-d7f0faddfaf8`, `status=draft`, `year=2027`, `week_number=1`, `generated_by=ai`, `numerical=ok`) via `action=generate` sulla Edge v93, senza invio Telegram né newsletter. Contenuto: 3 obbligatorie (martedì corsa fondo, sabato bici Z2, mercoledì nuoto tecnica+aerobico + giovedì coach Simone), 2 forza (lunedì corpo libero A, venerdì circuito B), domenica corsa lunga facoltativa. Intro e note del mesociclo Base (sett. 1/4). Resta da approvare/inviare entro domenica 3/1/2027 su richiesta esplicita di Stefano.

## Sessione 23 dicembre — calendario gare FITRI 2027 parametrico

- **Problema individuato**: `mtt_api_scraper.py` (workflow `.github/workflows/v16_deploy.yml`, "MTT SEASON UPDATE V5") aveva range date **hardcoded al 2026** (`2026-01-01` a `2026-12-31`, 4 trimestri), `OUTPUT_FILE = gare_2026.txt` hardcoded, e fallback data `2026-01-01` / `01-01-2026` hardcoded. In `parse_gare_file.py` la regex `r'\d{2}-\d{2}-2026'` accettava solo l'anno 2026.
- **Conseguenza**: quando il calendario FITRI si ripopolerà per il 2027, lo scraper non scaricherebbe nulla del 2027.
- **Fix applicato**:
  - `mtt_api_scraper.py`: anno parametrico via argomento CLI `--year` / `-y` (default = anno corrente, oggi 2026); `OUTPUT_FILE = gare_{anno}.txt` dinamico; i 4 trimestri generati per l'anno scelto (`{anno}-01-01` … `{anno}-12-31`); fallback data coerente (`f'{anno}-01-01'` / `f"01-01-{anno}"`); `run_api_scraper(year=YEAR)` accetta il parametro.
  - `parse_gare_file.py`: regex pulizia città `r'\d{2}-\d{2}-\d{4}'` (qualsiasi anno a 4 cifre).
- **Test locali**: `py_compile` OK su entrambi i file; verifica `OUTPUT_FILE` con `--year 2027` → `gare_2027.txt`; default year = 2026; regex pulizia date 2026 (`15-03-2026` → `Milano`) e 2027 (`10-05-2027` → `Roma`). Nessuna chiamata HTTP all'API FITRI (verifica solo logica locale).
- **Commit**: `71ff1d0` pushato su `origin/fix/mtt-telegram-retry-freshness` (3 file, +56/-74). Uso: `python3 mtt_api_scraper.py --year 2027` (o senza argomenti per anno corrente). Il workflow GitHub chiama senza argomenti → userà l'anno corrente di default (già corretto per il 2027).
- Non pushato su `main`: attendere conferma esplicita per l'eventuale merge.

- **Sessione 23 dicembre — filtri sport Aquathlon/Swim Run/Winter Triathlon + fix header**: creato branch `feat/mtt-filtri-sport-aquathlon-swimrun`, aggiunti filtri "Aquathlon", "Swim Run" e rinominato "Winter" → "Winter Triathlon" in `app/src/pages/DashboardPage.tsx` (array pulsanti + condizioni `useMemo`). Fix header `app/src/components/Header.tsx`: rimosso `truncate` e aumentato `max-w` da 120/200px a 240/320px così il nome atleta non è più troncato. Build OK, preview verificato su Vercel. Merge su `main` (commit `3111cdd`) e deploy produzione Vercel completato (deployment `dpl_78F9oGMthASP3DkAU6uXbrCumCsH`, `READY` su `triathlon-planner-saas.vercel.app`).

- **Sessione 23 dicembre — gare 2027 deployate su Vercel**: `app/src/races_full.json` rigenerato con `parse_gare_file.py` da `gare_2026.txt` + `gare_2027.txt`: **580 gare totali, 16 rimosse, 85 gare del 2027** (formato DD-MM-YYYY). Committato e pushato su `main` (commit `bb1451a`, 1 file, +1655/-45). **Deploy su Vercel completato** (deployment `dpl_7hsGmow9kZ7ipUxtKExqngNpghrq`, `READY` in produzione su `https://triathlon-planner-saas.vercel.app`, build OK tsc + vite). Il frontend legge `app/src/races_full.json` direttamente dal bundle; Supabase `races` è solo override per `is_removed`/`status`.

## Sessione 27 dicembre — fix workflow settimana target mancante (branch fix/mtt-workflow-missing-week, PR #20)

- **Problema individuato**: quando la settimana target dell'invio domenicale non ha record in DB (es. W52/2026 il 20/12, W53/2026 il 27/12), il workflow terminava no-op con solo avviso Telegram, senza generare nulla. La catena settimanale si interrompeva: nessuna bozza per la settimana mancante, nessuna preparazione della successiva.

- **Fix applicato** (commit `0e1d5d8`, branch `fix/mtt-workflow-missing-week`):
  - `app/lib/mtt-weekly-send.js`: nuova funzione `handleMissingTarget(supabase, sendTelegramFn, targetYear, weekNumber, sanitizeErrorFn)` con try/catch attorno a `supabase.functions.invoke('mtt-weekly-workouts', { action: 'generate', ... })`. Dipendenze iniettate per testabilità. Restituisce `{ ok, error }`.
  - `.github/workflows/mtt-weekly-workouts.yml`: sostituito il blocco no-op (solo avviso + return) con chiamata a `handleMissingTarget`; exit code 1 se la generazione fallisce; `finish()` (preparazione settimana successiva) resta sempre attiva per le run schedulate. Aggiunto `handleMissingTarget` all'import da `./lib/mtt-weekly-send.js`.
  - `app/tests/workflow-integration.test.js`: 2 nuovi test (target mancante -> invoca generate con `action: 'generate'`; generazione fallisce -> `ok=false` + errore Telegram).

- **Test**: 73/73 `workflow-freshness.test.js` PASS, 11/11 `workflow-integration.test.js` PASS. YAML validato con `python3 yaml.safe_load`. Nessun tab, backticks pari.

- **Note operative (vincoli utente)**:
  - W53/2026 NON creata né inviata (già coperta a mano da Stefano il 27/12/2026).
  - W1/2027 (id `b958c679-fb50-4a38-91b2-d7f0faddfaf8`, `status=draft`, `year=2027`, `week_number=1`, `generated_by=ai`, `numerical=ok`) **non duplicata né modificata**. Domenica 3/1/2027 l'invio automatico parte da solo (auto-approve draft `numerical=ok` alle 16:00 Europe/Rome).
  - Skip invio su pull_request già presente (job `send` attivo solo su `schedule`/`workflow_dispatch`).
  - Preparazione settimana successiva già attiva su run schedulate (sganciata dall'esito invio).
  - PR #20 aperta su GitHub, **nessun merge automatico**, nessun invio Telegram di test sul gruppo reale.

- **Da completare post-merge**: deploy Edge Function (già v93 in produzione), smoke test su settimana test + chat test, merge su main dopo verifica.

## Sessione 27 dicembre — correzione review PR #20 (branch fix/mtt-workflow-missing-week, commit 4841143)

- **Problema individuato dalla review**: la query principale di `sendApproved()` cerca solo `status IN ['approved','draft','error','sending','scheduled']`, escludendo `'sent'`. Se la settimana target è già stata inviata (record in `sent`), una run scheduled successiva della stessa domenica la vede come "nessun record" e `handleMissingTarget` genera una nuova bozza draft + avviso, con rischio di reinvio duplicato. Scenario reale: run #25 e #26 del 27/12/2026.

- **Fix applicato** (commit `4841143`):
  - `app/lib/mtt-weekly-send.js`: `handleMissingTarget` controlla prima se esiste già un record per quella settimana/anno in QUALSIASI stato (incluso `'sent'`), tramite `supabase.from('team_workouts').select('id, status').eq('team_id','mtt').eq('year',targetYear).eq('week_number',weekNumber).maybeSingle()`. Se esiste: log chiaro + avviso Telegram 'già presente', nessuna generazione, nessun invoke della Edge Function, restituisce `{ ok: true, skipped: true }`. Se non esiste: genera bozza draft come prima. Avviso Telegram quando bozza generata davvero, exit code 1 se la generazione fallisce.
  - `app/tests/workflow-integration.test.js`: 3 test per `handleMissingTarget` (target mancante -> invoca generate; generazione fallisce -> ok=false; target già sent -> nessuna generazione, nessuno invoke, skipped=true). Mock inline `makeMissingTargetMock` con catena `from().select().eq().eq().eq().maybeSingle()`.

- **Test**: 73/73 `workflow-freshness.test.js` PASS, 12/12 `workflow-integration.test.js` PASS.

- **Vincoli rispettati**: W53/2026 non creata né inviata retroattivamente; W1/2027 esistente non duplicata né modificata; skip invio su PR invariato; preparazione settimana successiva sempre attiva su scheduled; nessun merge automatico; nessun invio Telegram di test sul gruppo reale.

- **Da completare post-merge**: deploy Edge Function (già v93 in produzione), smoke test su settimana test + chat test, merge su main dopo verifica.

