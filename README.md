<p align="center">
  <strong>🏐 La Pallavolo in TV</strong>
  <br>
  <em>Il volley italiano, settimana dopo settimana.</em>
  <br><br>
  <a href="https://github.com/maticciofive/volley-in-tv/actions/workflows/deploy.yml"><img alt="Deploy" src="https://github.com/maticciofive/volley-in-tv/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="React 18" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white">
  <br><br>
  <a href="https://maticciofive.github.io/volley-in-tv/"><strong>👉 Guarda il calendario</strong></a>
</p>

## La tua squadra gioca: a che ora e dove la vedi?

Tra campionati e calendari diversi, trovare la prossima partita può sembrare un tie-break. **La Pallavolo in TV** raccoglie in un’unica pagina le gare della stagione, con date, orari e impianti quando disponibili. Le emittenti compaiono solo quando sono indicate dalla fonte.

## Uno sguardo al calendario

<!-- TODO screenshot: catturare la pagina del calendario con navigazione settimanale, scelta della data, ricerca, filtri dei campionati e alcune partite visibili; salvare l'immagine come docs/screenshot.png. -->

## Cosa puoi fare

- **Pianifica la settimana:** scorri le giornate e individua subito partite e riposi.
- **Vai dritto alla gara:** seleziona una data per vedere gli incontri in programma quel giorno.
- **Rivedi le date recenti:** sotto i campionati trovi fino a cinque date precedenti con gare dei campionati selezionati.
- **Segui la tua squadra:** cerca per nome della squadra o dell’impianto; per una squadra riconosciuta trovi prima le gare giocate in un elenco espandibile, poi le prossime gare raggruppate per data.
- **Visita i canali dei club:** quando verificato, trovi il collegamento YouTube accanto al nome della squadra; non indica necessariamente la diretta della partita.
- **Filtra con precisione:** scegli i campionati oppure un girone; per ogni squadra trovi posizione, ultime cinque gare e il link alla classifica FIPAV.
- **Controlla i risultati:** per le partite giocate mostra il punteggio quando è presente nei dati.
- **Non perdere il conto:** gli avvisi di riposo sono distinti dalle partite.
- **Scegli dove seguirle:** consulta la copertura TV e streaming dei campionati e apri i canali disponibili.

## Campionati coperti

| Maschile | Femminile |
| --- | --- |
| SuperLega | Serie A1 |
| Serie A2 | Serie A2 |
| Serie A3 | Serie A3 |
| Serie B | Serie B1 |
| — | Serie B2 |

Nel feed incluso nel repository ci sono **4.763 partite di stagione**, riposi esclusi, su 4.915 voci complessive. Il conteggio può cambiare con gli aggiornamenti dei calendari.

## Da dove arrivano i dati

I calendari delle competizioni maschili e quelli di Serie A3, B1 e B2 femminili arrivano dai feed MyVolley collegati alla FIPAV. Per Serie A1 e A2 femminili, il progetto legge i calendari e i risultati pubblicati dalla Lega Volley Femminile.

I collegamenti alle rose verificati per la stagione 2026/27 sono mantenuti manualmente in `src/rosters.ts`: usano le pagine delle Leghe per le Serie A maschili e A1/A2 femminili e Volleybox per le altre categorie. Nel feed attuale sono presenti i collegamenti per tutte le squadre di B maschile, B1 e B2 femminile; la completezza delle rose dipende dai dati pubblicati da Volleybox. I collegamenti non vengono aggiornati dal generatore dei calendari e vanno verificati e aggiornati per ogni nuova stagione.

GitHub Actions tenta di aggiornare i dati ogni giorno alle **09:00 e alle 21:00, ora italiana** (con cambio automatico tra ora solare e legale). Gli eventi pianificati possono essere ritardati o saltati da GitHub. Se una fonte non risponde o è incompleta, il feed conserva gli ultimi dati disponibili; le altre fonti possono essere aggiornate. Ogni gara mostra sotto la copertura del campionato la data più vecchia tra quelle delle fonti utilizzate, per non presentare come aggiornati i dati conservati. Senza dati precedenti validi della stagione corrente l'aggiornamento fallisce.

Le richieste ai feed FIPAV non inviano un'origine MyVolley artificiale. In caso di errore HTTP, i log riportano anche gli eventuali identificativi diagnostici della risposta; questo non garantisce che il server accetti le richieste da GitHub Actions. Per i calendari di Serie A si ricorre alle Leghe; per quelli di B e le relative classifiche si tenta Pallavolo.it, solo quando le associazioni con i dati precedenti sono verificabili. Le date e gli impianti non disponibili dalla fonte alternativa restano quelli precedenti. Le fonti alternative possono limitare le richieste o non essere disponibili, quindi il fallback non è garantito. Il pulsante di ricarica legge il feed già pubblicato; il pulsante GitHub apre il workflow, avviabile manualmente dagli utenti autorizzati con “Run workflow”.

Per le emittenti vale una regola semplice: le schede distinguono la copertura generale del campionato dai canali assegnati alla singola gara. I badge sulla partita compaiono solo quando la programmazione specifica è presente nei dati; quando il servizio è riconoscibile, il badge apre il suo sito o canale ufficiale, non necessariamente la diretta della gara. Alcune trasmissioni possono essere soggette a restrizioni geografiche. Il riepilogo generale non è una conferma per quel singolo incontro. Per esempio, nella stagione 2026/27 la FIPAV ha annunciato tutte le 112 gare di A3 femminile su A3Live e YouTube FIPAV. Il progetto è indipendente e non è un sito ufficiale né è affiliato a FIPAV o alle Leghe.

## Come funziona

```mermaid
flowchart LR
    A[Feed MyVolley e Lega Volley Femminile] --> B["scripts/update-calendars.mjs"]
    B --> C[ public/matches.json ]
    C --> D[Build Vite]
    D --> E[GitHub Pages]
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

`npm run dev` e `npm run build` **non aggiornano da soli** `public/matches.json`. Per scaricare i calendari prima di avviare o compilare l’app, esegui `npm run update:calendars`; poi usa `npm run dev` per lo sviluppo oppure `npm run build` per creare la versione di produzione in `dist/`.

## Contribuire

Hai trovato una data sbagliata, una partita mancante o hai un’idea per migliorare il calendario? [Apri una issue](https://github.com/maticciofive/volley-in-tv/issues): ogni segnalazione aiuta a tenere il tabellone in ordine.

Se il progetto ti è utile, lascia una ⭐ al [repository su GitHub](https://github.com/maticciofive/volley-in-tv). Buona stagione e buon volley!
