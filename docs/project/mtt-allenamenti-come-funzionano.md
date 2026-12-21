# Allenamenti MTT — come vengono preparati oggi

> Documento richiesto dal gruppo MTT il 09/11/2026 (Achille, Luca Bacci) per chiarire il funzionamento attuale del servizio allenamenti e definire le modifiche da apportare.
> Stato: **aggiornato il 12/11/2026**. La struttura 3 obbligatorie + 2 forza + facoltative e la disciplina `strength` sono implementate (step B); restano aperti memoria dell'archivio nel prompt (step C) e ancoraggio alle gare (step D).
> **Metodo prescrittivo aggiornato (29/11/2026, bozza da validare):** [`metodo-allenamento-mtt.md`](metodo-allenamento-mtt.md). Questo documento descrive invece lo stato operativo del sistema.
> **Aggiornamento 01/12/2026 (feedback chat gruppo):** aggiunta sezione 7 con i punti emersi da Achille/Luca/Stefano e le domande da decidere prima di toccare il codice.

## 1. In sintesi

Gli allenamenti settimanali MTT vengono prodotti da un sistema a due livelli:

1. **Periodizzazione a regole** — uno scheletro deterministico costruito in base al mese e alla settimana del mesociclo.
2. **Rendering LLM** — il testo delle singole sedute viene espanso da un modello linguistico a partire dallo scheletro; se il modello non è disponibile si usa un rendering statico di fallback.

Il piano generato è una **bozza**: non parte nulla verso il gruppo finché un admin non la rivede, la modifica e la approva. L'invio avviene la domenica sera (20:00 italiane) su Telegram, con newsletter email di accompagnamento.

## 2. Flusso completo

```mermaid
flowchart TD
    A[Admin: genera settimana] --> B[Scheletro a regole<br/>fase + mesociclo + sedute]
    B --> C{Rendering LLM disponibile?}
    C -->|sì| D[Testo sedute generato dal LLM]
    C -->|no| E[Testo statico di fallback]
    D --> F[Bozza in team_workouts<br/>status = draft]
    E --> F
    F --> G[Admin: rivede e modifica<br/>intro, note, contenuto]
    G --> H{Approvata?}
    H -->|no| F
    H -->|sì| I[status = approved]
    I --> J[Domenica 20:00 italiane<br/>GitHub Actions]
    J --> K[Invio Telegram<br/>gruppo MTT]
    J --> L[Newsletter email<br/>via Resend]
```

Punti chiave del flusso:

- **Nessun invio automatico senza approvazione.** Il workflow domenicale invia solo record in `status = 'approved'`.
- **Revisione admin già disponibile**: tab **Admin → Allenamenti MTT**, con anteprima della settimana e modifica di introduzione e note prima dell'approvazione.
- **Test**: l'admin può inviare una prova a se stesso prima dell'invio al gruppo.
- **Invio**: doppia schedule UTC (18:00 e 19:00) con guardia sul fuso `Europe/Rome`, così l'orario resta 20:00 italiane anche con il cambio ora legale/solare.

## 3. Come nasce lo scheletro (periodizzazione a regole)

### 3.1 Macro-fase stagionale

La fase è decisa **solo dal mese**:

| Periodo | Macro-fase | Etichetta mostrata | Obiettivo |
|---|---|---|---|
| Novembre | `transition` | **Forza e tecnica** | transizione + base aerobica + forza, tecnica nuoto |
| Dicembre – Febbraio | `base` | Base | fondo aerobico, tecnica, adattamento |
| Marzo – Aprile | `build` | Build | soglia, progressione del carico |
| Maggio – Agosto | `peak` | Peak / Gara | ritmo gara, simulazioni |
| Settembre – Ottobre | `transition` | Transizione | mantenimento, recupero |

Novembre usa la macro-fase `transition` (come nel modello storico del club) ma con etichetta e contenuti dedicati: è il mese in cui si costruisce la forza e si riprende la tecnica, non un semplice mantenimento.

### 3.2 Mesociclo di 4 settimane

La settimana dell'anno è calcolata in formato ISO 8601. La posizione nel mesociclo è ciclica:

- settimana 1: avvio, carico contenuto
- settimana 2: progressione, carico medio
- settimana 3: picco del mesociclo, carico massimo
- settimana 4: **scarico**, volume ridotto del ~35%

### 3.3 Struttura settimanale attuale

La settimana segue il modello del club: **3 sedute obbligatorie (1 nuoto, 1 bici, 1 corsa) + 2 sedute di forza + facoltative** sulla disciplina più debole.

In novembre (fase **Forza e tecnica**) la settimana è:

| Giorno | Seduta | Note |
|---|---|---|
| Lunedì | Forza A — corpo libero | squat, affondi, piegamenti, plank, ponti |
| Martedì | Corsa — gruppo con il coach | seduta serale di qualità guidata dal coach |
| Mercoledì | Nuoto — tecnica | 2.300–2.500 m con blocchi tecnica/ritmo |
| Giovedì | Nuoto — gruppo in piscina | seduta di gruppo con il coach, 60 minuti |
| Venerdì | Forza + circuito | circuito forza con richiami di corsa |
| Sabato | Bici — fondo Z2 | blocchi di forza in bici |
| Domenica | Corsa — lunga | **facoltativa** (12–16 km Z2 o riposo) |

Durante tutto l'anno il martedì sera è la seduta di corsa di gruppo con il coach; il nuoto si colloca il mercoledì e il giovedì resta il nuoto di gruppo in piscina.

Da dicembre a febbraio la struttura resta la stessa (2 forza, nuoto tecnica/aerobico il mercoledì, corsa di gruppo il martedì, bici Z2, una facoltativa); in `build` la forza scende a una seduta di mantenimento e compaiono soglia e brick; in `peak` la forza scompare e le sedute diventano specifiche gara.

Ogni seduta ha: **giorno**, titolo, durata, focus, intensità in **RPE** (scala 1–10) e traccia del lavoro principale. Le sedute facoltative sono marcate come tali. Nelle fasi `build` e `peak` alcune bici includono un **brick run**. L'intensità non usa mai valori FTP assoluti: si lavora per RPE finché l'atleta non ha un FTP misurato.

La quarta settimana del mesociclo è scarico: il volume scende del ~35%, la forza riduce i giri ma non sparisce.

### 3.4 Ruolo del LLM

Il modello (oggi Groq, `openai/gpt-oss-120b`, una chiamata a settimana) riceve:

- lo scheletro della settimana (fase, mesociclo, sedute, durate, focus);
- il titolo della settimana precedente, per variare il testo;
- le regole di stile e il formato JSON di output.

Il LLM **non** riceve: l'archivio degli allenamenti passati del club, il livello dei singoli atleti, le gare obiettivo. Espande quindi lo scheletro in modo coerente, ma senza memoria storica del modo di allenarsi del MTT.

Se il LLM non risponde o la risposta non è valida, il sistema usa il rendering statico: il piano resta completo e inviabile, ma con testi più standard.

## 4. Cosa arriva agli atleti

- **Telegram** (gruppo MTT): agenda per giorno (`📅 LUNEDÌ`, `📅 MARTEDÌ`, …) con per ogni seduta riscaldamento / lavoro principale / defaticamento / consigli, la corsa post-bici dove prevista e il marcatore `facoltativo`. Le sedute di forza hanno il loro blocco dedicato.
- **Newsletter email** (Resend, mittente `allenamenti@zetabytenexus.it`): spiegazione della settimana, fase attuale, struttura 3 obbligatorie + 2 forza + facoltative, spiegazione dell'RPE, invito al test FTP (da ripetere ogni 6 settimane), sintesi per disciplina (inclusa la forza) e link al gruppo Telegram.

## 5. Limiti e stato delle critiche del 09/11/2026

Stato al 12/11/2026:

1. **Palestra / corpo libero — risolto (step B).** Esiste la disciplina `strength`, con 2 sedute a settimana in novembre/base e 1 di mantenimento in build.
2. **Struttura diversa da quella del club — risolto (step B).** La settimana è 3 obbligatorie + 2 forza + facoltative sulla disciplina debole.
3. **Novembre non "base + tecnica + forza" — risolto (step B).** Novembre ha etichetta "Forza e tecnica", nuoto in metri con blocchi tecnica (2.300–2.500 m) e due sedute di forza.
4. **Nessuna "memoria" degli allenamenti passati — aperto (step C).** L'archivio storico è ora disponibile e catalogato (`docs/project/allenamenti-archivio/`), ma non è ancora iniettato nel prompt del LLM né nel fallback statico.
5. **Nessun ancoraggio a gare o periodo obiettivo — aperto (step D).** La periodizzazione resta calendariale.
6. **Piano uguale per tutti — aperto.** Le note continuano a dichiararlo: nessuna personalizzazione per livello.
7. **Revisione prima dell'invio — disponibile.** Bozza → modifica → approva → invia, con anteprima e prova a se stessi.

## 6. Modifiche proposte e decisioni aperte

### 6.1 Da decidere con il gruppo

- **Periodo/gare obiettivo**: la preparazione va ancorata a gare concrete o a un periodo (es. "base invernale fino a febbraio, poi build verso le gare di primavera")? Senza questa decisione la periodizzazione resta generica.
- **Conferma struttura**: 3 obbligatorie + 2 forza + facoltative è stata implementata sulla base dei documenti del club; va confermata da Luca.
- **Archivio storico**: la cartella Drive `Allenamenti` è disponibile e catalogata (297 file, 2016–2026). Restano da confermare i 17 file senza anno/mese, i 6 PDF corsa con titolo interno diverso dal nome e la tassonomia "novembre = transizione".

### 6.2 Modifiche tecniche

- **B — fatto (12/11/2026)**: disciplina `strength`, struttura 3+2, nuoto in metri, agenda Telegram per giorno, sezione Forza in newsletter e app, editor admin.
- **C — prossimo**: normalizzare l'archivio (OCR dei 119 file scansionati, in primis il 2026) e iniettarlo nel prompt del LLM e nel fallback statico.
- **D — dopo**: ancoraggio alle gare/periodo e, in prospettiva, priorità alla disciplina più debole.

## 7. Feedback gruppo 01/12/2026 (da discutere, nessuna modifica codice)

> Fonte: chat WhatsApp MTT 01/12/2026 (Achille Albini, Luca Bacci, Stefano Bonfanti). Decisione di Luca: **"parliamone, non modificare codice, vediamo cosa vogliono"**.

### 7.1 Punti emersi

| # | Feedback | Chi | Tipo | Nota tecnica |
|---|---|---|---|---|
| 1 | "Non si capisce bene: 4x100 tavoletta e boccaglio" | Achille | Chiarezza testo | Il testo va riscritto esplicitando attrezzo per ogni serie (es. "4×100 m aerobico, tavoletta + boccaglio, rec 20\""). |
| 2 | "400 con pull e poi dopo palette sembra messo a caso" | Achille | Chiarezza testo / qualità seduta | Nel blocco W48 "Nuoto - Tecnica e variazioni (scarico)" la sequenza attrezzi è compatta e ambigua; va resa lineare e leggibile. Da decidere anche se la progressione attrezzi è quella voluta dal metodo. |
| 3 | "C'è il defaticamento due volte?" | Achille | Chiarezza testo | In W48 il corpo principale conteneva "200 m defaticamento dorso" e il blocco "Defaticamento" ripeteva "100–200 m dorso/remate rilassati". Ridondanza da eliminare: un solo defaticamento finale, chiaro. |
| 4 | "Sono veramente troppo poco, capisco lo scarico" | Achille | Volume / metodo | W48 è settimana 4/4 di scarico (riduzione volume ~35% da regola). La percezione "troppo poco" va distinta: è solo comunicazione da spiegare meglio, oppure le soglie minime di scarico vanno alzate? |
| 5 | "Chi segue il programma di noi???" | Achille | Adozione / processo | Serve capire chi segue il piano così com'è, chi lo modifica, chi non lo segue. Senza questo dato è difficile tarare complessità e volume. |
| 6 | "Andrebbero sicuramente migliorati i programmi" | Luca | Qualità generale | Richiesta aperta: raccogliere esempi concreti (quale seduta, cosa cambiare, perché). |

### 7.2 Caso concreto: W48 giovedì nuoto (inviato 29/11/2026)

Settimana: **W48/2026 · Forza e tecnica (sett. 4/4 · scarico)**, `status=sent`.

Blocco 1 Telegram (opzione autonoma): **"Nuoto - Tecnica e variazioni (scarico)"** — 40 min, facoltativo.

| Sezione | Testo inviato | Problema segnalato |
|---|---|---|
| Riscaldamento | 400 m sciolti misti, ritmo molto leggero | — |
| Parte principale | 4×50 m tecnica (pull buoy + palette) 15" rec; 400 m pull buoy facili CSS-5% (palette); 4×100 m aerobico 20" rec (tavoletta + boccaglio); 200 m defaticamento dorso | Ordine/attrezzi poco chiari; "defaticamento" dentro la parte principale |
| Defaticamento | 100–200 m dorso o remate rilassati | Ridondante rispetto ai 200 m in parte principale |
| Consigli | Presa sull'acqua con pull buoy; cadenza costante | Generici rispetto agli attrezzi usati |

**Nota:** la settimana è già stata inviata; non si modifica il record storico. Le correzioni vanno discusse e applicate al generatore/template per le settimane future.

### 7.3 Altri segnali recenti (da tenere presenti)

- **W48 sabato bici**: titolo inviato "Fondo Z2 con blocchi di forza (scarico)" ma corpo "senza blocchi di forza". Correzione già applicata nel codice (`periodization.ts`, `bikeWinter()` recovery-aware) ma **non retroattiva** sulla settimana inviata.
- **Massimo Arosio**: email newsletter presente in `team_contacts` (`massimortc21@gmail.com`, FITRI 61352) — confermato in chat da Luca/Stefano; è già nel flusso destinatari.

### 7.4 Domande da chiudere prima di modificare codice

1. **Adozione**: chi usa gli allenamenti MTT così come escono? Chi li adatta? Chi non li usa? (basta un sondaggio rapido in chat).
2. **Scarico**: il volume ridotto va solo spiegato meglio nel messaggio, oppure va alzato il minimo (es. nuoto da 40 a 50-60 min anche in scarico)?
3. **Scrittura nuoto**: formato preferito? Es. una riga per serie con attrezzo esplicito, recupero e obiettivo; niente "defaticamento" dentro la parte principale.
4. **Qualità vs automazione**: preferite più controllo manuale admin prima dell'invio (review obbligatoria con checklist) o migliorare la generazione automatica?
5. **Struttura desiderata**: confermare "3 obbligatorie + 2 forza + facoltative sulla disciplina debole" e dove inserire eventuale palestra/corpo libero rispetto alle sedute già presenti.
6. **Obiettivo stagione**: gare/periodo target (es. luglio 2026) per ancorare carichi e progressioni.

### 7.5 Prossimo passo proposto

1. Stefano condivide questo documento (o estratto sezione 7) nel gruppo.
2. Raccolta feedback strutturato (anche solo risposte numerate ai punti 7.4).
3. Solo dopo: tradurre le decisioni in modifiche a `periodization.ts` / prompt LLM / template Telegram-newsletter, con test e review prima dell'invio.
