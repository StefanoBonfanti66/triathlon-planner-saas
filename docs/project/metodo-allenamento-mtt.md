# Metodo di allenamento MTT — prescrizione relativa per atleti FITRI

> Documento di metodo, scritto il 29/11/2026 su autorizzazione esplicita di Stefano Bonfanti.
> È la **source of truth per intensità, test, periodizzazione e validazione numerica** degli allenamenti MTT.
> **Stato: bozza da validare con Luca Bacci / Simone e con la commissione tecnica.** Non è ancora implementato nel codice: Edge Function, prompt LLM, DB e invii restano invariati.

## 1. Decisioni alla base

1. **Il programma è generico per tutta la squadra.** Non esiste una scheda per atleta e non è nota la gara individuale: siamo tanti atleti FITRI e ciascuno parteciperà ai campionati italiani che sceglierà.
2. **L'atleta applica il programma al proprio livello.** La prescrizione usa percentuali e zone, mai watt o ritmi assoluti. La newsletter spiega ogni settimana *cosa fare e come adattarlo*, come farebbe un bravo coach.
3. **Il target è il luglio 2026**, come finestra agonistica complessiva, non come singola data. Il taper individuale verrà spiegato nella newsletter e applicato da ogni atleta in base alla propria gara.
4. **Gli atleti sono professionisti tesserati FITRI**, non amatori. Il lessico, il carico e il prompt del modello devono riflettere questo livello.
5. **Non esiste un protocollo interno già formalizzato.** Questo documento lo definisce; la batteria di test e le zone vanno confermate prima dell'uso operativo.

## 2. Principi

- **Nessun numero assoluto nel messaggio collettivo.** Ogni intensità è espressa come `%FTP`, zona, `%CSS` o ritmo-soglia relativo.
- **Test prima delle percentuali.** Se manca il valore soglia, si usa RPE come fallback dichiarato, non come metodo.
- **Il carico si calcola prima di scrivere il testo.** Il LLM riceve numeri già validati e può solo scrivere la prosa.
- **La varietà non è cosmetica.** Settimana 2 e settimana 3 del mesociclo devono essere diverse nei numeri, oltre che nel testo.
- **L'umano approva.** Bozza → validazione numerica → revisione coach → approvazione → invio.
- **Varietà dentro la seduta.** Nessun blocco di nuoto ripetitivo oltre 200 m consecutivi: alternare tecnica, pull, nuoto completo, dorso e serie corte con compiti diversi. La noia riduce l'aderenza più della fatica; un metraggio corretto ma monotono non viene svolto.

## 3. Test e zone di riferimento

### 3.1 Bici — FTP

- Test: 20’ al massimo sostenibile dopo riscaldamento; `FTP = 0,95 × potenza media 20’`.
- Ripetizione: ogni 6 settimane, o dopo un cambio di fase.
- Evidenza: il test è affidabile e ripetibile (ICC 0,98; limiti di accordo +13/−17 W) e l’FTP calcolato è sostenibile per 60’ nell’89% degli atleti allenati; **non è intercambiabile con LT2/Dmax** e non indica da dove arriva il miglioramento ([McGrath et al., 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6886609/)).

Zone di lavoro proposte (da confermare in validazione):

| Zona | %FTP | Uso nella prescrizione |
|---|---|---|
| Z1 | < 55% | recupero attivo |
| Z2 | 56–75% | fondo aerobico, lunghe distanze |
| Z3 | 76–90% | sweet spot, blocchi di forza in bici |
| Z4 | 91–105% | soglia, 2×20’ / 3×15’ |
| Z5 | 106–120% | VO₂max, ripetute brevi |
| Z6 | > 120% | sprint, non usato nei plan settimanali |

Esempio di prescrizione corretta: «Bici 90’ in Z2 con 3 blocchi di 8’ al 80% FTP».

### 3.2 Corsa — ritmo soglia

- Ancoraggio: ritmo di soglia (T pace) da test da 20’ su pista, oppure da 10 km recente; in alternativa VDOT da gara recente.
- La percentuale di *ritmo* non scala in modo lineare come la potenza: per la corsa si prescrivono **zone E / T / I con RPE e bande di ritmo**, non «%FTP».
- Bande di riferimento ([Daniels / VDOT](https://vdoto2.com/calculator)):

| Zona | %VO₂max | %FCmax | RPE | Uso |
|---|---|---|---|---|
| E / L | 59–74% | 65–79% | 3–4 | fondo, corsa lunga, recupero |
| T | 83–88% | 88–92% | 6–7 | soglia, cruise intervals, 20’ |
| I | 95–100% | 98–100% | 8–9 | VO₂max, 3–5’ |
| R | > 100% | — | 9–10 | ripetute brevi, economia |

Regole di dose: non più del 10% del chilometraggio settimanale a T, non più dell’8% a I; almeno 48 h tra due sedute di qualità.

### 3.3 Nuoto — CSS

- Test: 400 m e 200 m massimali con 5–8’ di recupero.
- `CSS = (T400 − T200) / 2` secondi per 100 m. Esempio: 400 m in 420”, 200 m in 200” → `(420 − 200)/2 = 110”` = 1:50/100 m.
- Ripetizione: ogni 4–6 settimane ([AquaPlan](https://www.aquaplan.fit/blog/css-critical-swim-speed-test), [CSS calculator](https://www.myprocoach.net/calculators/critical-swim-speed/)).

Zone come percentuale della velocità CSS ([ultraswim333](https://ultraswim333.com/news/critical-swim-speed-what-is-it-and-why-should-you-care)):

| Zona | %CSS | Uso |
|---|---|---|
| Z1 | 77–87% | recupero, tecnica |
| Z2 | 87–94% | aerobico, volumi |
| Z3 | 95–98% | ritmo soglia nuoto |
| Z4 | 99–104% | threshold ripetute |
| Z5 | > 105% | velocità, non nei plan base |

Nella pratica è più chiaro esprimere il ritmo come **CSS + secondi/100 m** (es. `CSS + 2”/100 m`). La newsletter deve mostrare entrambe le letture. Il metraggio va sempre spezzato in serie da 25–200 m con compiti diversi: anche l'extra da 2.000 m si costruisce con blocchi brevi, non con 1.200 m consecutivi.

**Attrezzi — rotazione.** In vasca usiamo **pull buoy, palette, pinne e boccaglio**: si può usare uno, più di uno o tutti assieme, ma la combinazione deve cambiare serie per serie e non restare fissa per tutta la seduta.

- **Pull buoy**: alleggerisce le gambe e focalizza bracciata e posizione; bene nelle serie Z2 e nel pull.
- **Palette**: solo con tecnica consolidata, in serie corte e controllate; non ogni seduta, mai per inseguire velocità.
- **Pinne**: utili per tecnica di gambe, ritmo e presa dell'acqua; non usarle nelle serie Z3 se alterano la soglia.
- **Boccaglio**: aiuta posizione del corpo e respirazione bilaterale; indicato nelle serie tecniche e in Z2.
- **Tavoletta**: per gambe e tecnica di bracciata in serie corte; alternarla alle pinne nelle serie da 25–50 m.
- **Combinazioni**: `pinne + boccaglio` per la tecnica, `pull + palette + boccaglio` per il pull, `tavoletta + pinne` per le gambe, `tavoletta + palette` per la bracciata. Anche tutti assieme (pull + palette + pinne + boccaglio + tavoletta) solo in serie brevi da 25–50 m come variante, se la tecnica lo consente. La newsletter deve ricordare che l'attrezzo è un mezzo, non lo scopo.

### 3.4 Forza

- 2 sedute/settimana, 25–30’, corpo libero: squat, affondi, piegamenti, plank, ponti.
- Dose minima efficace: 2 sedute; separare dalle sedute endurance lunghe di 3–6 h, fino a 48 h quando possibile ([PMC5950732](https://pmc.ncbi.nlm.nih.gov/articles/PMC5950732/), [PMC11688070](https://pmc.ncbi.nlm.nih.gov/articles/PMC11688070/), [TrainingPeaks](https://www.trainingpeaks.com/coach-blog/how-to-program-strength-training/)).
- In `build` scende a 1 seduta di mantenimento; in `peak` diventa attivazione breve.

### 3.5 Fallback RPE

Se l'atleta non ha ancora FTP, CSS o ritmo soglia, la seduta resta valida con RPE:

| RPE | Significato |
|---|---|
| 3–4 | fondo facile, conversazionale |
| 5–6 | soglia, «comodamente duro» |
| 7–8 | duro, VO₂max |
| 9–10 | massimo, sprint |

La newsletter deve dire esplicitamente: «Finché non hai fatto il test, usa la colonna RPE. Appena hai il valore, ricalcola le percentuali».

## 4. Struttura della settimana

La struttura del club resta confermata: **3 sedute obbligatorie (nuoto, bici, corsa) + 2 di forza + facoltative sulla disciplina più debole**. Le sedute con coach Simone restano fuori dal conteggio e dal programma scritto.

| Giorno | Seduta tipo | Intensità da mostrare |
|---|---|---|
| Lunedì | Forza A — corpo libero | 2×25–30’, RPE 5–6 |
| Martedì | Corsa — gruppo con il coach | E / T / I secondo fase |
| Mercoledì | Nuoto — tecnica e variazioni | Z1–Z2 o `CSS + 4–7”/100 m` |
| Giovedì | Nuoto — gruppo in piscina | deciso dal coach |
| Venerdì | Forza B + circuito | 25–30’, RPE 5–6 |
| Sabato | Bici — fondo Z2 | `Z2 (56–75% FTP)`, blocchi `80% FTP` |
| Domenica | Corsa lunga facoltativa | E / L, 12–16 km, o riposo |
| Quando possibile | Nuoto tecnico extra | 45–50’, **min 2.000 m**, Z1/Z2 |

Ogni seduta nel messaggio deve contenere: **durata, zona/percentuale, lavoro principale, recupero, consiglio di adattamento**. Non basta «2h25 easy».

## 5. Periodizzazione

### 5.1 Macro-fasi

| Periodo | Fase | Obiettivo |
|---|---|---|
| Novembre | Forza e tecnica | forza, tecnica nuoto, base aerobica |
| Dicembre – Febbraio | Base | fondo aerobico, adattamento, volume |
| Marzo – Aprile | Build | soglia, ripetute, brick, progressione carico |
| Maggio – Giugno | Peak | ritmo gara, simulazioni, transizioni |
| Luglio | Gara / taper | freschezza, mantenimento, gare |
| Settembre – Ottobre | Transizione | recupero e mantenimento |

### 5.2 Mesociclo 3:1

- Settimana 1: avvio, carico contenuto.
- Settimana 2: progressione, carico medio.
- Settimana 3: **picco del mesociclo**, carico massimo. Il flag `hard` deve essere usato: più volume/intensità su bici e corsa lunga, 3 giri di forza, almeno una seduta T/I.
- Settimana 4: scarico, volume ridotto del **35–40%** calcolato, non scritto a mano.

La distribuzione delle intensità segue l’evidenza: **70–90% del tempo in Z1**, il resto tra Z2 e Z3, con piccole dosi di Z4/Z5; non esiste un vincitore assoluto tra modello polarizzato e piramidale, e la Z2 non va eliminata ([Sellés-Pérez et al., 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6873141/)).

### 5.3 Taper e gare

Non conoscendo la gara di ogni atleta:

- la finestra di luglio viene trattata come **taper collettivo di 2–3 settimane**;
- la newsletter spiega come ciascuno deve anticipare o posticipare il propio scarico in base alla data della propria gara;
- i plan generati non devono fingere una data precisa: devono dichiarare «finestra gara luglio 2026 — adatta il taper alla tua gara».

Appena sarà nota la data ufficiale dei campionati italiani, il taper verrà ancorato a ritroso.

## 6. Validazione numerica prima della generazione

Il controllo avviene **prima** che il LLM scriva il testo.

- Formula: `TSS = (secondi × NP × IF) / (FTP × 3600) × 100`, con `IF = NP / FTP`. Un’ora a FTP = 100 TSS ([TrainingPeaks](https://www.trainingpeaks.com/learn/articles/what-is-tss/), [TrainerRoad](https://www.trainerroad.com/blog/why-tss-atl-ctl-and-tsb-matter/)).
- `CTL` ≈ media mobile 42 giorni, `ATL` ≈ media 7 giorni, `TSB = CTL − ATL`.
- Poiché la prescrizione è generica, il motore usa un **profilo di riferimento** (FTP, CSS, ritmo T di esempio) solo per calcolare il carico relativo e i vincoli; ogni atleta applicherà poi le percentuali ai propri valori.
- **Vincoli bloccanti**:
  1. progressione settimanale del carico relativo ≤ +5–10%;
  2. settimana di scarico −35–40% rispetto al picco;
  3. almeno il 70% del tempo in Z1;
  4. massimo 2 giorni duri consecutivi, mai T/I in giorni adiacenti;
  5. forza separata dalle endurance lunghe;
  6. settimana 3 diversa dalla settimana 2 nei numeri;
  7. durate coerenti con il lavoro principale (il main non può superare la durata dichiarata).
- Se un vincolo fallisce, si corregge lo scheletro e si rigenera; il LLM non può “aggiustare” i numeri con la prosa.

## 7. Newsletter come strumento coaching

Ogni newsletter deve contenere, in italiano corretto e tono professionale:

1. **Fase e perché**: che settimana è e cosa stiamo costruendo.
2. **Tabella di applicazione**: `Z2 = 56–75% FTP`, `CSS + 2”/100 m`, `RPE 3–4`, così l’atleta sa tradurre subito.
3. **Test**: promemoria FTP ogni 6 settimane, CSS ogni 4–6 settimane, ritmo T dopo una gara recente.
4. **Adattamento**: cosa fare se si è stanchi (tagliare la facoltativa, ridurre i blocchi, restare in Z1) e cosa non fare (non compensare con più intensità).
5. **Forza**: because, dose e separazione dalle endurance.
6. **Finestra gara**: spiegazione del taper individuale per luglio 2026.
7. **Glossario essenziale**: FTP, CSS, Z1/Z2/Z3, T pace, RPE, TSS/CTL/TSB in termini semplici.

La newsletter non deve mai presentare valori assoluti validi per tutti.

## 8. Stato di implementazione

**Questo documento non è ancora applicato al codice.** Per rendere operativo il metodo serviranno, in un secondo momento e con autorizzazioni dedicate:

- riscrivere il prompt del LLM da «amatori 30-60 anni, base-intermedio» ad **atleti FITRI professionisti / campionati italiani**;
- far emettere a ogni seduta zona e percentuale esplicite (`Z2 (56–75% FTP)`, `CSS+2”`, `T pace`) invece di sole durate e RPE;
- usare il flag `hard` nel ramo novembre e nei mesocicli successivi;
- introdurre il motore di validazione numerica prima del rendering;
- prevedere, solo se richiesto, l’inserimento opzionale dei valori soglia personali nell’app per calcolare TSS/CTL individuali;
- aggiornare `mtt-allenamenti-come-funzionano.md`, guide e PDF di consegna al gruppo.

Nessuna di queste azioni è stata eseguita: Edge Function, W48, DB e invii sono invariati.

## 9. Validazione e prossimi passi

1. Conferma di Luca / Simone su zone FTP, CSS e bande corsa.
2. Conferma della finestra agonistica di luglio 2026 e, quando nota, della data esatta dei campionati italiani.
3. Validazione di settimane di esempio in formato relativo, prima di toccare il codice. Esempi pronti: [`settimana-48-esempio-relativo.md`](settimana-48-esempio-relativo.md) (scarico) e [`settimana-49-esempio-relativo.md`](settimana-49-esempio-relativo.md) (Base, carico).
4. Solo dopo approvazione: migrazione al nuovo prompt e al motore di validazione, con test e deploy dedicati.

## 10. Fonti

- [McGrath et al. 2019 — affidabilità del test FTP](https://pmc.ncbi.nlm.nih.gov/articles/PMC6886609/)
- [Sellés-Pérez et al. 2019 — distribuzione polarizzata/piramidale e half-Ironman](https://pmc.ncbi.nlm.nih.gov/articles/PMC6873141/)
- [TrainingPeaks — TSS](https://www.trainingpeaks.com/learn/articles/what-is-tss/)
- [TrainingPeaks — ATL, CTL, TSB](https://www.trainingpeaks.com/coach-blog/a-coachs-guide-to-atl-ctl-tsb/)
- [TrainerRoad — TSS, CTL, ATL, TSB](https://www.trainerroad.com/blog/why-tss-atl-ctl-and-tsb-matter/)
- [Daniels / VDOT — zone di corsa](https://vdoto2.com/calculator)
- [CSS calculator — zone nuoto](https://www.myprocoach.net/calculators/critical-swim-speed/)
- [AquaPlan — test CSS 400/200](https://www.aquaplan.fit/blog/css-critical-swim-speed-test)
- [PMC5950732 — forza ed endurance in atleti allenati](https://pmc.ncbi.nlm.nih.gov/articles/PMC5950732/)
- [PMC11688070 — programmazione concorrente forza/resistenza](https://pmc.ncbi.nlm.nih.gov/articles/PMC11688070/)
- Archivio interno: `docs/project/allenamenti-archivio/README.md`, schede `2024-11_base_misto_01.md` e `2026-11_base_misto_01.md`.
