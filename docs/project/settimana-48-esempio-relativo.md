# Settimana 48/2026 — esempio prescrittivo in formato relativo

> **Bozza di validazione, 29/11/2026.** Non è il record `team_workouts` in DB, non è approvata e non è stata inviata.
> Serve a verificare il metodo descritto in [`metodo-allenamento-mtt.md`](metodo-allenamento-mtt.md) prima di toccare prompt, codice o DB.
> Fase: **Forza e tecnica — settimana 4/4, scarico**. Target: finestra gara **luglio 2026**.

## 1. Come leggere le intensità

| Disciplina | Zona / riferimento | Valore relativo |
|---|---|---|
| Bici | Z1 recupero | `< 55% FTP` |
| Bici | Z2 fondo | `56–75% FTP` (target 65% in scarico) |
| Bici | Z3 sweet spot | `76–90% FTP` (non usata in scarico) |
| Corsa | E / L | RPE 3–4, cioè `T pace + 60–90”/km` |
| Corsa | T / I | RPE 6–7 / 8–9 (non usate in scarico) |
| Nuoto | Z1 | `77–87% velocità CSS` ≈ `CSS + 16–30”/100 m` |
| Nuoto | Z2 | `87–94% velocità CSS` ≈ `CSS + 7–16”/100 m` |
| Forza | — | RPE 5–6, movimento controllato, nessun cedimento |

Se l'atleta non ha ancora fatto i test: usare solo la colonna RPE. Appena ha FTP / CSS / T pace, ricalcola le percentuali.

Esempio numerico per la newsletter (valori **di riferimento**, non validi per tutti): FTP 250 W → Z2 = 140–188 W; CSS 1:50/100 m → Z2 = 1:57–2:06/100 m; T pace 4:30/km → E = 5:30–6:00/km.

## 2. La settimana in una tabella

| Giorno | Seduta | Durata totale | Intensità da mostrare |
|---|---|---|---|
| Lunedì | Forza A — corpo libero | 25’ | 2 giri leggeri, RPE 5–6 |
| Martedì | Corsa: coach Simone **oppure** autonoma / tapis | 60’ / 40’ / 30’ | solo E, RPE 3–4 |
| Mercoledì | Bici tecnica **oppure** rullo | 50’ / 50–80’ | Z1 → Z2 bassa, 56–65% FTP |
| Giovedì | Nuoto: coach Simone **oppure** vasca / a secco | 60’ / 40’ / 30–40’ | tecnica + Z2, `CSS + 7–16”` |
| Venerdì | Forza B + circuito | 30’ | 2 serie, RPE 5–6, nessuno scatto |
| Sabato | Bici fondo Z2 | **1h35–2h15 outdoor / 1h10–1h35 rulli** | Z1 + Z2 al 65% FTP, zero blocchi forza |
| Domenica | Corsa lunga facoltativa o riposo | 50’ | E / L, RPE 3–4 |
| Quando possibile | Nuoto tecnico extra (facoltativo) | 45–50’ (**min 2.000 m**) | Z1/Z2, `CSS + 8–16”/100 m`, RPE 3–4 |

Le sedute con coach Simone restano **fuori dal conteggio**: sono appuntamenti individuali, non prescrizioni del programma scritto.

## 3. Schede delle sedute

### Lunedì — Forza A (25’)
- 5’ mobilità di anche, spalle, caviglie.
- 2 giri: 8 squat, 8 affondi, 8 piegamenti, 20” plank, 8 ponti; 60” di recupero tra giri.
- 5’ stretching di quadricipiti, femorali e petto.
- Intensità: RPE 5–6. Nessun cedimento muscolare.

### Martedì — Corsa
- **Con coach Simone** (19:00, 60’): il contenuto è deciso dal coach, non dal programma.
- **Autonoma outdoor (40’ totali)**: 10’ E in Z1 → 20’ E a RPE 3–4 (`T + 60–90”/km` se noto) → 10’ camminata.
- **Tapis (30’ totali)**: 5’ E → 20’ E con pendenza 1–2%, RPE 3–4 → 5’ defaticamento.

Nessuna ripetuta T o I in settimana di scarico.

### Mercoledì — Bici tecnica
- **Outdoor (50’ totali)**: 10’ Z1 → 30’ Z1/Z2 bassa al `56–65% FTP`, cadenza 90–95 rpm → 10’ defaticamento.
- **Rullo (50–80’ totali)**: 10’ Z1 → 30–60’ al `56–65% FTP` → 10’ defaticamento. Usare la ventola.

### Giovedì — Nuoto
- **Con coach Simone** (19:30, 60’): fuori conteggio.
- **In vasca (~1.600 m, 40’)**: 400 m sciolti (4×100: 2 liberi, 2 con boccaglio) + 4×50 m tecnica con compiti e attrezzi diversi (senza, boccaglio, tavoletta + pinne, palette; rec 15”) + 2×200 m pull con palette + boccaglio + 4×100 m aerobici a `CSS + 7–16”/100 m` (2 con pinne, 2 libere; rec 20”) + 200 m dorso/remate.
- **A secco (30–40’)**: 10’ mobilità spalle + 2 serie leggere di remate con banda + 5’ stretching globale.

### Venerdì — Forza B + circuito (30’)
- 10’ corsa E, RPE 3.
- 2 circuiti: 10 squat, 8 affondi, plank 20”, 6 piegamenti; 60” di recupero.
- 5’ defaticamento + stretching.
- Nessuno scatto: la corsa qui è solo riscaldamento attivo.

### Sabato — Bici fondo Z2 (seduta chiave dello scarico)
- **Outdoor, 1h35–2h15 totali**: 15’ riscaldamento Z1 (`<55% FTP`) → **70–110’ in Z2 al 65% FTP** (56–75%), cadenza 90–95 rpm → 10’ defaticamento.
- **Rulli, 1h10–1h35 totali**: 15’ Z1 → **45–70’ in Z2 al 56–70% FTP** → 10’ defaticamento. Ventola obbligatoria per simulare il fresco.
- In scarico **nessun blocco di forza** e nessun attacco: il lavoro è tutto aerobico facile.

> Nota di coerenza: la durata totale include riscaldamento + blocco principale + defaticamento. Nel record DB attuale la durata dichiarata (40’) non includeva le fasi (15’+45’+10’): qui l'incongruenza è corretta.

### Domenica — Corsa lunga facoltativa (50’) o riposo
- 10’ jogging leggero E → 30’ E/L a RPE 3–4 (`T + 60–90”/km`) → 10’ camminata lenta e stretching.
- Se le gambe non rispondono: **riposo**, senza compensare con intensità negli altri giorni.

### Quando possibile — Nuoto tecnico extra (45–50’, min 2.000 m, facoltativo)

Da inserire in qualsiasi giorno della settimana, **quando trovi il tempo**, preferibilmente con almeno 6–12 h di distanza da una corsa. Non sostituisce la seduta di nuoto obbligatoria di giovedì: è un extra sulla disciplina tecnica, da fare solo se ti senti bene.

- 400 m sciolti a RPE 3 (Z1), in 4×100 m con 15” di recupero: 2 liberi, 2 con boccaglio.
- 4×50 m tecnica con **compiti e attrezzi diversi**: presa senza attrezzi, respirazione con boccaglio, gambe con tavoletta + pinne, bracciate con palette; una delle quattro può provare `pull + palette + pinne + boccaglio + tavoletta` insieme; 15” tra serie.
- 4×200 m in Z2 bassa a `CSS + 8–16”/100 m`, 20” di recupero: 2 con pull + boccaglio, 2 con pinne (800 m, mai un blocco unico).
- 3×100 m pull con palette + boccaglio, 20” di recupero.
- 8×25 m: 4 con tavoletta + pinne (gambe), 4 complete senza attrezzi, 10” di recupero.
- 200 m dorso libero in defaticamento.
- Totale: **2.200 m**, circa 45–50’ con CSS 1:50/100 m. Nessuna serie supera i 200 m consecutivi e la combinazione di attrezzi cambia ogni serie.

Se non hai accesso alla piscina in quella settimana, **salta l'extra**: 10’ di mobilità spalle con banda elastica restano un riscaldamento, non sostituiscono i 2.000 m. Se sei stanco, salta senza recuperarlo altrove.

## 4. Newsletter di accompagnamento (bozza)

**Oggetto:** Allenamenti MTT · Settimana 48 — Forza e tecnica (scarico)

> Settimana 4 del mesociclo: scarico. Riduciamo il volume del 35–40% rispetto al picco e manteniamo ogni seduta in zona facile. Non è una settimana "vuota": è quella in cui il corpo assorbe il lavoro delle tre settimane precedenti.
>
> **Come tradurre le zone.** In bici, Z2 significa 56–75% del tuo FTP: se hai 250 W, lavori tra 140 e 188 W. In corsa resta il ritmo di conversazione: se la tua soglia è 4:30/km, l'facile è 5:30–6:00/km. In nuoto, con CSS 1:50/100 m la Z2 è 1:57–2:06/100 m. Se non hai ancora i valori, usa l'RPE 3–4.
>
> **Test.** FTP ogni 6 settimane, CSS ogni 4–6 settimane, ritmo T dopo una gara recente. Questa settimana non serve ritestare: mantieni i valori e preparati al prossimo blocco.
>
> **Forza.** Due sedute da 25–30’, RPE 5–6, controllo del movimento. La forza è a lunedì e venerdì, lontana almeno 48 ore dalla corsa lunga e dalla bici di sabato: non accorciare quella distanza.
>
> **Come adattare.** Se sei stanco, taglia la facoltativa di domenica e riduci i minuti del sabato restando però in Z2. Non recuperare il volume perduto con ripetute o salite: in scarico l'intensità non si compensa. Se hai un momento libero, aggiungi il nuoto tecnico extra da 45–50’, **almeno 2.000 m**: è un bonus, non sostituisce giovedì e si può saltare senza sensi di colpa. Il metraggio è spezzato in serie da 25–200 m con compiti diversi: nessuno si allena per 1.200 m consecutivi in vasca e la varietà conta quanto il metraggio. Usa pull, palette, pinne, boccaglio e tavoletta, uno alla volta o in combinazione: cambia l'attrezzo ogni serie.
>
> **Finestra gara.** L'obiettivo squadra è luglio 2026, ma ogni atleta avrà la propria gara: anticiperà o posticiperà il taper di 2–3 settimane in base alla data. Nelle prossime newsletter spiegheremo come fare, senza assegnare date individuali.

## 5. Verifica numerica (profilo di riferimento FTP 250 W)

| Controllo | Risultato |
|---|---|
| Scarico rispetto al picco del mesociclo | −35/40%: volume calcolato, non scritto a mano |
| Tempo in Z1/Z2 | 100% delle sedute; 0 minuti in Z3/Z4/Z5 |
| Giorni duri consecutivi | 0 (nessuna seduta T/I in tutta la settimana) |
| Distanza forza ↔ endurance lunga | lunedì/venerdì vs sabato/domenica: ≥ 48 h |
| Coerenza durate | ogni durata totale = riscaldamento + principale + defaticamento |
| Sessione extra | nuoto facoltativo fuori dalle 3 obbligatorie, **min 2.000 m**, blocchi ≤200 m, attrezzi ruotati (pull/palette/pinne/boccaglio/tavoletta) |
| Carico bici stimato | outdoor ≈ 100 TSS, rulli ≈ 78 TSS (con FTP 250 W) |

Il confronto con il carico della settimana 3 e il calcolo di CTL/ATL/TSB vanno eseguiti dal motore prima del rendering. Corsa e nuoto restano espressi in zone/RPE finché non saranno disponibili i valori individuali.

## 6. Differenze rispetto al record DB attuale

Il record W48 in DB è ancora `draft` generato con il codice vecchio. Rispetto a questo esempio:

- sabato riporta `2h25–3h25 outdoor / 1h45–2h25 rulli` con un main da 60–70’: **durata non scalata e incoerente** → qui diventa `1h35–2h15 / 1h10–1h35` con main 70–110’ / 45–70’;
- mercoledì riporta 40’ dichiarati ma 15’+45’+10’ di fasi → qui 50’ totali coerenti;
- il rullo alternativo riporta `80-120min` → qui `50–80’`;
- le intensità sono ora esplicite (`%FTP`, `CSS + secondi`, `T + secondi`), non solo «molto facili»;
- la newsletter include test, adattamento, forza e finestra gara.

**Nessuna di queste differenze è stata applicata a DB, Edge Function o invii.**

## 7. Validazione richiesta

1. Confermare che la struttura 3 obbligatorie + 2 forza + facoltative sia la forma attesa.
2. Confermare le zone FTP / CSS / bande corsa.
3. Confermare il tono della newsletter per atleti FITRI professionisti.
4. Solo dopo OK: riscrivere prompt + motore numerico, con test e deploy dedicati.
