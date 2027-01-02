<h1 align="center">🏐 La Pallavolo Nazionale</h1>

<h3 align="center">VolleyCloud²⁵</h3>

<p align="center">
  <strong>Tutto il volley italiano. Una pagina sola.</strong>
  <br>
  Dalla SuperLega alla B2: quando si gioca, dove si gioca e dove si guarda.
  <br><br>
  <a href="https://maticciofive.github.io/volley-in-tv/"><strong>👉 Guarda il calendario</strong></a>
</p>

<p align="center">
<a href="https://github.com/maticciofive/volley-in-tv/actions/workflows/deploy.yml"><img alt="Deploy" src="https://github.com/maticciofive/volley-in-tv/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="React 18" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white">
</p>

<p align="center">
  <a href="https://maticciofive.github.io/volley-in-tv/"><img alt="VolleyCloud²⁵: calendario settimanale con ricerca, squadre preferite e filtri per campionato" src="docs/screenshot.png" width="900"></a>
</p>

## A che ora gioca la mia squadra? E dove la vedo?

Un calendario qui, un altro là, il canale chissà dove: a volte trovare una partita è più combattuto di un tie-break. **VolleyCloud²⁵** mette in campo **oltre 5.000 partite** di **9 campionati**, più le **coppe europee** delle squadre italiane, e chiude il punto in pochi secondi.

Niente app da installare, niente registrazione. Apri la pagina, cerchi la tua squadra, sei pronto per il fischio d'inizio.

## Cosa puoi fare

- 📅 **Prepara il weekend.** Scorri le settimane, scegli un giorno e scopri chi gioca, a che ora e in quale palazzetto.
- ⭐ **Tieni vicina la tua squadra.** Salvala tra le preferite e ritrova in un attimo risultati e prossime gare. Premi «Segui» sulle partite che non vuoi perdere.
- 🔴 **Resta sul punteggio.** Quando il livescore è disponibile, le gare in corso scorrono nel ticker con i parziali set per set.
- 📺 **Trova la diretta.** Se la fonte comunica l'emittente o c'è un video YouTube verificato, il link è sulla scheda della partita.
- 🎬 **Rivivi i punti migliori.** A gara finita trovi risultato, parziali e, se disponibili, highlights e tabellino ufficiale.
- 📊 **Arriva preparato.** Classifica, ultimi cinque risultati, gara d'andata e un pronostico con le probabilità di ogni punteggio: stime, non certezze. Il bello resta il campo.

<p align="center">
  <img alt="Schede di due partite di Serie A2 maschile con classifica, ultimi risultati, orario, palazzetto e pronostico" src="docs/partite.png" width="900">
</p>

## Campionati coperti

| Maschile | Femminile |
| --- | --- |
| SuperLega | Serie A1 |
| Serie A2 | Serie A2 |
| Serie A3 | Serie A3 |
| Serie B | Serie B1 |
| | Serie B2 |

| Coppe europee maschili | Coppe europee femminili |
| --- | --- |
| Champions League | Champions League |
| CEV Cup | CEV Cup |
| Challenge Cup | Challenge Cup |

Delle coppe europee trovi le gare delle squadre italiane, con i dati ufficiali della CEV. Si possono seguire come un campionato.

Ci sono i big match del sabato sera e c'è la B del palazzetto sotto casa. Compaiono anche le gare di Coppa Italia presenti nelle fonti.

## Dati veri, niente palloni a caso

- **Fonti ufficiali in prima linea.** I calendari arrivano dai feed MyVolley collegati alla FIPAV e dalle due Leghe; se una fonte non risponde, entrano in campo riserve controllate.
- **Aggiornamenti durante tutta la giornata.** Un controllo automatico parte ogni 15 minuti e rigenera il calendario quando serve.
- **Nessun canale inventato.** Se la diretta di una gara non è confermata, non la attribuiamo. Meglio un'informazione in meno che il canale sbagliato a cinque minuti dal via.

Le fonti possono ritardare o non essere raggiungibili: in quel caso restano gli ultimi dati validi, con la data di aggiornamento su ogni scheda.

> Progetto indipendente: non è un sito ufficiale e non è affiliato a FIPAV, alle Leghe o alla CEV.

## Come funziona

```mermaid
flowchart LR
    A["Fonti FIPAV, Leghe, CEV e YouTube"] --> B["Script di aggiornamento"]
    B --> C["public/matches.json"]
    C --> D["Build Vite"]
    D --> E["GitHub Pages"]
    F["Livescore ufficiali"] --> G["Worker Cloudflare"]
    G --> E
```

## Avvio in locale

```bash
git clone https://github.com/maticciofive/volley-in-tv.git
cd volley-in-tv
npm install
npm run update:calendars
npm run dev
```

Apri l’indirizzo mostrato da Vite, di solito `http://localhost:3000/volley-in-tv/`.

Prima di pubblicare una modifica esegui `npm run typecheck` e `npm test`: gli stessi controlli girano su ogni pull request e a ogni push, e bloccano la pubblicazione se falliscono.

`npm run dev` e `npm run build` **non aggiornano da soli** `public/matches.json`. Per scaricare i calendari prima di avviare o compilare l’app, esegui `npm run update:calendars`; poi usa `npm run dev` per lo sviluppo oppure `npm run build` per creare la versione di produzione in `dist/`.

## Dietro le quinte

Per chi vuole guardare sotto rete: regole, limiti e scelte tecniche, sezione per sezione.

<details>
<summary><strong>Guida completa alle funzioni</strong></summary>

- **Pianifica la settimana:** scorri orizzontalmente le date, organizzate in settimane da lunedì a domenica, e individua subito partite e riposi. Le frecce e il selettore della data restano disponibili per spostarti.
- **Vai dritto alla gara:** seleziona una data per vedere gli incontri in programma quel giorno.
- **Menu compatto sui telefoni:** scorrendo la pagina restano fissi solo i giorni e il ticker; settimana e campo data riappaiono tornando in alto.
- **Gare in diretta:** sotto le date trovi il ticker delle gare con livescore disponibile e, dopo le squadre preferite, le relative schede, che scorrono con la pagina; selezionane una per aprire la relativa scheda. I filtri sotto il ticker mostrano tutte le categorie con gare live oppure soltanto quelle selezionate, indipendentemente dai filtri del calendario. Se l'elenco supera lo schermo scorre automaticamente: puoi mettere in pausa lo scorrimento o scorrerlo manualmente, anche con movimento ridotto o usando la tastiera.
- **Esplora le date di gara:** sotto i campionati trovi fino a cinque date precedenti e cinque successive con gare dei campionati selezionati.
- **Segui la tua squadra:** cerca per nome della squadra o dell’impianto; per una squadra riconosciuta trovi prima le gare giocate in un elenco espandibile, poi le prossime gare raggruppate per data.
- **Squadre preferite:** usa la stella accanto alle squadre trovate o cercate di recente per salvarle nel browser. Spunta le squadre che vuoi includere e premi «Gare»: trovi prima l'elenco espandibile delle gare con risultato finale disponibile e poi i prossimi incontri non conclusi, comprese le coppe riconosciute. La selezione è indipendente dai filtri del calendario.
- **Gare che seguo:** premi «Segui» sulla scheda di una partita per ritrovarla prima del calendario; puoi rimuoverla in qualsiasi momento. La selezione è salvata solo nel browser e resta anche dopo la chiusura. Se una gara non è presente nel feed, rimane nell'elenco come non disponibile finché non viene rimossa.
- **Visita i canali dei club:** quando verificato, trovi il collegamento YouTube accanto al nome della squadra; non indica necessariamente la diretta della partita.
- **Filtra con precisione:** scegli i campionati oppure un girone; per ogni squadra trovi posizione, ultime cinque gare e il link alla classifica FIPAV.
- **Rivedi le condizioni pre-gara:** classifica e ultimi cinque risultati vengono salvati prima dell'inizio e conservati nella scheda, anche dopo gli aggiornamenti successivi. La prossima gara usa invece i risultati e la classifica aggiornati. Per le gare passate senza fotografia, i dati sono ricostruiti usando solo i risultati precedenti al giorno della gara e indicati come tali. La classifica ricostruita usa punti, vittorie e quoziente set; non include penalizzazioni o ulteriori criteri ufficiali di spareggio, e mantiene il pari merito quando questi dati non distinguono le squadre. Le condizioni vengono salvate nel feed a partire da dieci giorni prima della gara; per le partite più lontane la scheda mostra la classifica e i risultati attuali.
- **Controlla i risultati:** i parziali di ogni set compaiono sotto il risultato; se mancano, a ogni aggiornamento vengono letti dal tabellino ufficiale. Per le partite giocate mostra il punteggio quando è presente nei dati e, se disponibile, il link al dettaglio ufficiale della gara.
- **Apri il livescore ufficiale:** il giorno della gara, dall'orario previsto e finché il risultato finale non è disponibile nell'app, puoi aprire la pagina generale della Lega o della FIPAV per i campionati supportati. Il collegamento non conferma che la gara sia iniziata o presente nella pagina e non aggiorna i risultati nell'app.
- **Consulta il pronostico:** apri il riquadro sotto le prossime gare di campionato per vedere, quando i dati bastano, le probabilità stimate dei sei risultati e della vittoria di ciascuna squadra; non sono garanzie.
- **Non perdere il conto:** gli avvisi di riposo sono distinti dalle partite.
- **Scegli dove seguirle:** consulta la copertura TV e streaming dei campionati e apri i canali disponibili.

</details>

<details>
<summary><strong>Fonti, aggiornamenti e riserve</strong></summary>

I calendari delle competizioni maschili e quelli di Serie A3, B1 e B2 femminili arrivano dai feed MyVolley collegati alla FIPAV. Per SuperLega, A2 e A3 maschili e le rispettive Coppe Italia, i risultati sono integrati anche dall'archivio ufficiale Lega Volley, leggendo tutte le fasi disponibili e associando con cautela numero gara e squadre. Per A3 il girone Bianco è il campionato 1001, il Blu il 1002. Il sito moderno della Lega può rifiutare le richieste automatiche; l'archivio pubblico è una fonte alternativa, non una garanzia di disponibilità. Per A1 e A2 femminili il progetto legge i calendari e tutte le giornate dei risultati della Lega Volley Femminile; per A3 femminile continua a usare FIPAV. I link ai tabellini o match center sono mostrati solo se forniti dalle fonti ufficiali e associati alla partita.

I collegamenti alle rose verificati per la stagione 2026/27 sono mantenuti manualmente in `src/rosters.ts`: usano le pagine delle Leghe per le Serie A maschili e A1/A2 femminili e Volleybox per le altre categorie. Nel feed attuale sono presenti i collegamenti per tutte le squadre di B maschile, B1 e B2 femminile; la completezza delle rose dipende dai dati pubblicati da Volleybox. I collegamenti non vengono aggiornati dal generatore dei calendari e vanno verificati e aggiornati per ogni nuova stagione.

GitHub Actions controlla i dati ogni 15 minuti, ma rigenera il calendario solo se il feed ha più di un'ora e non c'è già stato un tentativo nell'ultima ora; alle 09:17 e 21:17 (ora italiana) c'è inoltre un controllo di riserva. Il calendario conserva gli incontri già conclusi precedenti alla data corrente in Italia, aggiungendo solo ciò che arriva dopo la gara (highlights, tabellino, parziali e risultato ufficiale al posto di quello provvisorio del live); quelli passati ancora senza risultato, di oggi e futuri seguono invece il calendario aggiornato; le differenze vengono poi pubblicate. Gli script riprovano ogni operazione fallita fino a tre volte con brevi attese crescenti; la pubblicazione ritenta fetch e push, mentre un conflitto Git viene riprovato nel ciclo pianificato successivo. GitHub può comunque ritardare o saltare gli eventi pianificati e le fonti esterne possono restare indisponibili: in quel caso il feed conserva gli ultimi dati validi e i cicli successivi ritentano. L'app aperta controlla il manifesto del feed ogni 15 minuti, scaricando il calendario solo se è cambiato, mentre la scheda è visibile e quando vi si ritorna. Ogni gara mostra sotto la copertura del campionato la data più vecchia tra quelle delle fonti utilizzate, per non presentare come aggiornati i dati conservati. Senza dati precedenti validi della stagione corrente l'aggiornamento fallisce.

Le richieste ai feed FIPAV non inviano un'origine MyVolley artificiale. In caso di errore HTTP, i log riportano anche gli eventuali identificativi diagnostici della risposta; questo non garantisce che il server accetti le richieste da GitHub Actions. Per i calendari di Serie A si ricorre alle Leghe; per quelli di B e le relative classifiche si tenta Pallavolo.it, solo quando le associazioni con i dati precedenti sono verificabili. Le date e gli impianti non disponibili dalla fonte alternativa restano quelli precedenti. Le fonti alternative possono limitare le richieste o non essere disponibili, quindi il fallback non è garantito. Il pulsante di ricarica legge il feed già pubblicato; il pulsante GitHub apre il workflow, avviabile manualmente dagli utenti autorizzati con “Run workflow”.

Ogni 15 minuti il workflow verifica anche i risultati conclusi disponibili dai livescore delle Leghe e FIPAV e salva soltanto le gare associate univocamente al calendario. Le fonti possono non coprire tutte le gare; classifiche e altre competizioni continuano ad aggiornarsi tramite il normale aggiornamento dei calendari. Il risultato ricavato dal live viene conservato se il calendario successivo non lo riporta ancora e sostituito quando questo fornisce un risultato.

</details>

<details>
<summary><strong>Emittenti, dirette YouTube e highlights</strong></summary>

Per le emittenti vale una regola semplice: le schede distinguono la copertura generale del campionato dai canali assegnati alla singola gara. I badge sulla partita compaiono solo quando la programmazione specifica è presente nei dati; quando il servizio è riconoscibile, il badge apre il suo sito o canale ufficiale, non necessariamente la diretta della gara. Alcune trasmissioni possono essere soggette a restrizioni geografiche. Il riepilogo generale non è una conferma per quel singolo incontro. Per esempio, nella stagione 2026/27 la FIPAV ha annunciato tutte le 112 gare di A3 femminile su A3Live e YouTube FIPAV. Il progetto è indipendente e non è un sito ufficiale né è affiliato a FIPAV o alle Leghe.

Per le dirette pubblicate dai canali YouTube ufficiali delle due Leghe, ogni aggiornamento dei calendari cerca i video programmati o in corso con YouTube Data API v3, anche per le settimane future: incluse le gare selezionate di A1 femminile, quelle di A2 femminile e quelle di A3 maschile. Cerca inoltre le dirette di Serie B, B1 e B2 sui tre canali Spike Volley TV. Il link diretto appare solo quando canale, squadre, campionato, data e orario consentono un abbinamento univoco; se più canali trasmettono la stessa gara possono comparire più link. Per i nomi abbreviati nei calendari FIPAV vengono usati anche i nomi ufficiali presenti nei link alle rose verificati per la stagione 2026/27. I nomi non riconosciuti, i video pubblicati dopo l'ultimo aggiornamento e le associazioni ambigue possono quindi non comparire. Nella scheda della gara i badge YouTube compaiono solo quando è disponibile un link verificato al video specifico; la copertura generale resta distinta. Per un video programmato, «Live tra…» usa l'ora di inizio trasmissione indicata da YouTube, che può precedere quella della gara. La verifica live aggiorna anche eventuali variazioni dell'orario; se non è disponibile si usa l'ultimo orario verificato, che potrebbe essere cambiato. Il conto alla rovescia si interrompe all'orario previsto: non conferma che la trasmissione sia iniziata. L'indicazione «Live» richiede una verifica separata dello stato effettivo, ripetuta ogni due minuti mentre l'app è aperta, e scompare se la verifica fallisce o diventa vecchia. I link verificati scadono dopo 24 ore senza una nuova verifica.

Gli highlights della stagione corrente, inclusa la Serie A3 maschile, sono cercati a ogni aggiornamento nei canali delle due Leghe, della FIPAV, nei tre canali Spike Volley TV e nei canali squadra verificati presenti nell'app. Per ogni gara con risultato compare al massimo un link «Highlights», privilegiando il video verificato più recentemente e, a parità di verifica, il canale ufficiale della competizione. Il link compare solo quando entrambe le squadre sono riconoscibili e l'associazione è univoca; le registrazioni integrali non sono indicate come highlights. Per riconoscere le squadre si usano anche nomi ufficiali alternativi verificati per la stagione. Per i video ufficiali della Lega femminile, anche la descrizione con i nomi completi e la data della gara aiuta a riconoscere i nomi abbreviati nel titolo. Per restare nella quota giornaliera di YouTube, a ogni giro si leggono solo gli ultimi video dei canali delle Leghe, FIPAV e Spike; i canali delle società e le dirette programmate si verificano ogni 6 ore. Un canale che non risponde viene saltato: gli altri si aggiornano comunque e i suoi link restano fino a 7 giorni dall'ultima verifica. Sui canali verificati delle società i nomi possono essere approssimativi, ma solo per una gara della società disputata nei 7 giorni precedenti, con lo stesso risultato se è scritto nel titolo; giovanili e altre serie sono escluse. Per evitare scambi tra incontri diversi, un video pubblicato oltre 14 giorni dopo la gara deve riportarne esplicitamente la data nel titolo o nella descrizione. Video con nomi o date ambigui possono mancare; i risultati dipendono anche dalla disponibilità dei canali e dalla quota dell'API. La ricerca scorre fino a 200 pagine di caricamenti per canale e segnala eventuali fonti non completate.

Se YouTube segnala una limitazione territoriale per l'Italia, il link alla gara resta visibile con l'avviso «Non disponibile in Italia».

Per abilitare la ricerca automatica serve una chiave YouTube Data API v3 nel segreto GitHub Actions `YOUTUBE_API_KEY`; per verificare lo stato Live occorre configurare lo stesso nome come secret del Worker livescore e pubblicare il Worker aggiornato. Non inserire mai la chiave nel codice o nel feed. Lo script genera anche `public/youtube-videos.json`, indice dei soli video associati che il Worker consulta prima di interrogare l'API: non accetta ID video arbitrari dai visitatori. La cache del Worker dura 90 secondi; quote API, propagazione della cache e disponibilità di YouTube possono limitare gli aggiornamenti. L'aggiornamento locale dei calendari senza chiave segnala l'errore e conserva soltanto associazioni recenti e ancora coerenti.

</details>

<details>
<summary><strong>Come nasce il pronostico</strong></summary>

Il pronostico confronta le squadre con un indice pesato: rating che tiene conto della forza delle avversarie 25%, rendimento stagionale 18%, forma recente 16%, casa/trasferta 14%, set 12%, scontri diretti 6%, classifica 5% e riposo 4%. Questi sono pesi euristici dei fattori nell'indice, non probabilità né stime indipendenti del loro effetto: diversi fattori sono correlati. Un modello logistico regolarizzato stima la probabilità di vittoria combinando esempi precedenti dei campionati con quelli del singolo campionato; la regolarizzazione è stata scelta su un periodo storico di sviluppo. Per ripartire la probabilità tra i tre punteggi possibili per ciascuna vincitrice, il modello usa fino a 40 gare simili e le frequenze precedenti dello stesso campionato, considerando anche i set concessi nelle vittorie e conquistati nelle sconfitte, in generale e in casa o trasferta. Il singolo risultato più probabile non è necessariamente quello della squadra favorita sommando tutti i risultati.

Il **pronostico di sintesi** è un riepilogo distinto dal risultato esatto più probabile. Per ciascuno dei sei risultati possibili si calcola la somma delle differenze assolute nei set di casa e trasferta rispetto a ogni possibile esito, pesata per la probabilità di quell'esito; si sceglie il risultato con il minore errore atteso. In caso di parità si preferisce il risultato con probabilità maggiore e, se ancora pari, il primo nell'ordine 3-0, 3-1, 3-2, 0-3, 1-3, 2-3. È un'applicazione del principio di scegliere una previsione puntuale coerente con la perdita, discusso da [Tilmann Gneiting](https://arxiv.org/abs/0912.0902), non una garanzia di prevedere il punteggio esatto. Un 3-2 o 2-3 di sintesi può riflettere anche incertezza sulla vincitrice, non necessariamente un'alta probabilità di tie-break. La probabilità del punteggio di sintesi e il risultato esatto più probabile restano visibili separatamente.

Per le gare future il modello usa anche i risultati già conclusi al momento dell'aggiornamento e, se disponibile e aggiornata, la posizione nella classifica ufficiale; altrimenti usa quella ricostruita. Le gare mancanti o fonti non aggiornate possono influenzarlo. Richiede almeno tre gare per squadra e venti esempi storici, esclude coppe e stagioni diverse e non considera infortuni o formazioni. Le probabilità sono stime, possono essere meno affidabili nei campionati con pochi dati e non costituiscono garanzie.

I pronostici delle gare future vengono aggiornati con il feed; dopo l'inizio vengono conservate le probabilità pubblicate prima della gara. Il punteggio di sintesi visualizzato è ricalcolato da tali probabilità con il criterio corrente e non rappresenta necessariamente un punteggio pubblicato prima della gara. Per le gare già concluse senza un pronostico salvato, quando i dati bastano viene mostrata una **stima ricostruita**, calcolata dopo la partita usando solo le gare precedenti al giorno dell'incontro. Non è il pronostico effettivamente pubblicato prima della gara; eventuali correzioni successive dei dati storici possono influenzarla. Le gare senza dati sufficienti restano senza pronostico.

Il controllo storico riproducibile `node scripts/forecast-backtest.mjs` confronta il pronostico con la distribuzione dei risultati precedenti dello stesso campionato, usando solo partite di date anteriori a quella valutata per statistiche e addestramento. Riporta accuratezza, log-loss e Brier score sia per i sei punteggi sia per la vittoria, anche sulle ultime giornate valutate, e fasce di calibrazione. Confronta inoltre errore medio sui set e precisione esatta del punteggio di sintesi rispetto al risultato più probabile. I risultati storici non garantiscono prestazioni future.

</details>

<details>
<summary><strong>Livescore con Cloudflare</strong></summary>

Il Worker separato `workers/live-source/worker.js` legge su richiesta le pagine pubbliche delle due Leghe e il feed giornaliero FIPAV, restituendo solo i dati delle gare riconosciute. Durante la finestra della giornata l'app controlla i livescore ogni 60 secondi; il Worker conserva le risposte nella cache per 90 secondi. Fuori dalla finestra non effettua chiamate live. FIPAV 404 viene trattato come assenza di dati della giornata, mentre un singolo match center femminile temporaneamente bloccato non invalida gli altri dati disponibili. Gli errori sono isolati dalle fonti indipendenti e i risultati finali restano nel feed persistente.

Per la Coppa Italia maschile di SuperLega, A2 e A3 il punteggio arriva dal livescore della Lega; se la gara non vi compare, il Worker legge l'archivio pubblico della Lega (`ww2.legavolley.it`), che riporta i set ma non i punti del set in corso. In questo caso la gara risulta in diretta solo dopo la fine del primo set, perché uno 0-0 potrebbe essere un dato non aggiornato.

Le associazioni richiedono data, campionato e squadre coerenti e un abbinamento univoco; per FIPAV è richiesto anche l'identificativo della gara. Per le Serie A maschili si usano i collegamenti ai club verificati per la stagione 2026/27 e i parziali vengono letti dal livescore della Lega quando disponibili. Per A1/A2 femminili il Worker consulta il livescore ufficiale della Lega e rifiuta dati non aggiornati; il nome delle squadre deve coincidere e una gara a 0-0 senza parziale non viene considerata iniziata. Le gare non riconosciute non mostrano un punteggio. Nelle schede compaiono i parziali verificati dei set conclusi e, durante la diretta, quello del set in corso, quando leggibili. Il live rosso e lampeggiante è distinto dal risultato finale verde e non modifica classifiche o pronostici. Se manca un aggiornamento valido, il live viene nascosto dopo circa 15 minuti.

La prova non è ancora stata verificata con gare effettivamente in corso per tutte le fonti: i test di estrazione e associazione includono esempi sintetici. Il Worker non aggiorna automaticamente i risultati finali, che continuano ad arrivare dal feed dei calendari. Prima di un utilizzo continuativo occorre chiarire le condizioni di riutilizzo con i titolari delle fonti. Il precedente Worker diagnostico `workers/superlega-pilot/worker.js` rimane indipendente.

</details>

<details>
<summary><strong>Timer degli aggiornamenti</strong></summary>

I cron di GitHub possono essere saltati anche per ore. Il Worker `workers/refresh-timer/worker.js` avvia quindi il workflow ogni 15 minuti; i cron di GitHub restano come riserva. Il workflow lo pubblica su Cloudflare quando sono presenti i segreti `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` e `REFRESH_TIMER_TOKEN`. Quest'ultimo è un token GitHub fine-grained limitato a questo repository, con il solo permesso Actions in lettura e scrittura: alla scadenza va rinnovato e il workflow rieseguito manualmente.

</details>

## Scendi in campo

Una data sbagliata? Una partita che manca? Un'idea che farebbe comodo a tutti i tifosi? [Apri una issue](https://github.com/maticciofive/volley-in-tv/issues): ogni segnalazione è un buon servizio alla squadra.

E se il progetto ti ha fatto trovare la partita giusta, lascia una ⭐ al [repository](https://github.com/maticciofive/volley-in-tv).

**Ci vediamo sotto rete. Buon volley!** 🏐

## Calendario leggero

`public/matches.json` resta l'archivio completo. A ogni build `scripts/split-feed.mjs` ne ricava `calendar.json`
(tutte le gare, con pronostici e condizioni solo per i giorni vicini a oggi) e `details/AAAA-MM.json`, scaricati
quando si apre una gara di quel mese. Se i file leggeri mancano, l'app usa il calendario completo.

## App installabile

`public/manifest.webmanifest` e `public/sw.js` permettono di aggiungere il sito alla schermata Home e di aprirlo senza
rete: la pagina e i dettagli già visti restano nel dispositivo, il calendario era già salvato dall'app.
L'app si apre subito con la copia salvata e cerca intanto la versione nuova: se la trova passa a quella, purché sia
appena aperta e non ancora toccata, altrimenti la mostra alla prossima apertura.

## Avvisi sul telefono

Il Worker `workers/push` controlla ogni 5 minuti `notify.json` (generato dalla build) e avvisa 15 minuti prima delle
gare, al risultato finale e quando escono gli highlights (questi solo tra le 8 e le 23). Conserva in un archivio SQLite
di Cloudflare l'indirizzo di notifica del browser e i codici di squadre e gare scelte: nessun nome, email o password.
Le chiavi di firma nascono nell'archivio al primo uso, quindi non servono segreti da configurare; se l'archivio viene
eliminato, ognuno deve riattivare gli avvisi. Il deploy avviene con gli altri Worker, a ogni pubblicazione.

## Anno sportivo

Un anno sportivo va dal 1° agosto al 31 luglio (`src/seasons.ts`). Da agosto gli aggiornamenti cercano i calendari
nuovi: finché nessun campionato li pubblica resta visibile l'anno concluso; appena ne esce uno, `update-calendars.mjs`
copia il vecchio calendario in `public/seasons/AAAA/` e parte quello nuovo, anche se gli altri campionati mancano.
Il selettore «Anno sportivo» elenca da solo l'anno in corso e quelli in archivio.

### Messaggi scritti a mano

Actions → «Invia avviso» manda una notizia a un solo telefono (prova, con il codice che l'app mostra sotto «Avvisi») o a
chi ha scelto «Notizie di pallavolo». Il Worker accetta solo questo modulo, riconosciuto dall'identità firmata da GitHub
(`workers/push/github-auth.js`): non ci sono password. Gli invii a tutti partono tra le 9 e le 22 e non si ripetono uguali.
Nei registri di Actions, che sono pubblici, compaiono testo e numero di destinatari.

## Pagina privata per inviare gli avvisi

`https://volley-in-tv-push.reportvolley.workers.dev/invia` permette di scrivere un avviso, scegliere i destinatari, provarlo sul proprio telefono e inviarlo. La pagina mostra un codice, valido 15 minuti: si incolla nel modulo GitHub «Entra nella pagina avvisi» e la pagina si apre da sola. Il codice da solo non dà accesso. L'accesso resta aperto 180 giorni su quel browser, oppure fino a «Esci». Il modulo «Invia avviso» continua a funzionare.

## Pagina di una squadra

Toccando il nome di una squadra si apre la sua pagina: prossima gara, risultati, gare in programma e classifica. L'indirizzo è `?squadra=<campionato>-<codice>`, per esempio `?squadra=bm-8387`. Il link da condividere è `squadra/bm-8387.html`: a ogni pubblicazione `scripts/split-feed.mjs` crea una piccola pagina per squadra, con titolo e immagine per l'anteprima di WhatsApp, che poi apre l'app.

## Serie B: fonte di riserva a turno

Quando il sito FIPAV rifiuta la lettura automatica, i gironi di B, B1 e B2 si leggono da Pallavolo.it (`scripts/source-turns.mjs`): al massimo 4 richieste per giro (2 gironi), distanziate di 3 secondi, partendo dai gironi fermi da più tempo. Se il sito risponde 429 o non risponde, si aspetta il giro successivo.

## Conteggio anonimo delle visite

`src/visits.ts` ricorda nel dispositivo la data dell'ultima visita e invia al Worker solo «prima apertura del giorno / della settimana», «già venuto», «app installata» e la squadra aperta da un link. `workers/push/visits.js` conserva somme giornaliere, senza identificativi né indirizzi IP, per 400 giorni. I numeri sono nella pagina privata `/invia`, con gli avvisi attivi in quel momento e le attivazioni e disattivazioni per giorno (`alerts-on`, `alerts-off`). Se cambia ciò che si raccoglie, va aggiornata `public/privacy.html`.

## Calendario degli avvisi

Nella pagina privata un messaggio può partire subito o in più date e orari (`workers/push/schedule.js`). Gli orari sono italiani, tra le 9 e le 22, a passi di 5 minuti come il timer del Worker. I destinatari si calcolano al momento dell'invio. Se il servizio resta fermo per più di due ore, l'avviso non parte in ritardo e compare tra i «Non partiti».

I testi senza data si conservano in «Messaggi pronti» (`workers/push/drafts.js`, al massimo 100) e restano disponibili anche dopo l'invio.

## Campionati seguiti

Si può seguire una categoria intera o un solo girone (`src/followed-leagues.ts`, `src/FollowedLeagues.tsx`) e limitare a questi il calendario. Gli avvisi sono riassuntivi (`findLeagueEvents` in `workers/push/events.js`): uno con le gare del giorno, dalle 9 e prima dell'inizio, e uno con i risultati, quando ci sono tutti oppure dalle 12 del giorno dopo. Il link è `?campionato=bm-F` per un girone e `?campionato=bm` per tutta la categoria.

Anche Champions League, CEV Cup e Challenge Cup, maschili e femminili, si seguono come un campionato (`src/european-cup-codes.ts`). Nel calendario le loro gare restano sotto SuperLega o A1 femminile, quindi chi segue una di queste categorie le vede già; se segue anche la coppa, non riceve due volte lo stesso riepilogo.

## Tema chiaro e scuro

In automatico il tema è scuro se lo è il dispositivo, e comunque dalle 20 alle 7 (`src/theme.ts`); il pulsante in testata permette di fissarlo. I colori scuri stanno in `src/index.css`.

## Coppe europee

`scripts/european-cups.mjs` legge dalle pagine ufficiali CEV le classifiche dei gironi di Champions e, per ogni gara finita di una squadra italiana, statistiche di squadra e tabellino. Scrive `public/european-cups.json`, che l'app scarica solo aprendo una squadra o una gara di coppa. Al massimo 12 tabellini nuovi per giro; quelli già letti restano. CEV Cup e Challenge Cup sono a eliminazione diretta: la pagina squadra mostra i turni, ricavati dal calendario. Gli highlights arrivano dal canale YouTube ufficiale della CEV e da quelli delle società.

## Statistiche e tabellino in Serie A

Le gare finite di SuperLega, A1 femminile, A2 maschile e femminile e A3 maschile mostrano la stessa voce «Statistiche e tabellino» delle coppe europee; il link «Dettagli partita» resta sotto il risultato. `scripts/update-box-scores.mjs` legge i tabellini ufficiali delle due Leghe (`scripts/league-box-score.mjs`) e scrive un file per gara in `public/box-scores/<stagione>/`, scaricato solo aprendo la voce. A ogni giro legge al massimo 12 tabellini delle ultime due settimane; quello letto il giorno della gara si rilegge una volta dal giorno dopo. `node scripts/update-box-scores.mjs --tutti` recupera l'intera stagione. L'A3 femminile non ha la voce: la Federazione non pubblica il tabellino.
