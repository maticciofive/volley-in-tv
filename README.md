# La programmazione televisiva della Pallavolo
La Pallavolo in TV

I calendari vengono scaricati dalle fonti ufficiali e aggiornati ogni giorno alle
04:15 UTC tramite GitHub Actions. `npm run dev` e `npm run build` aggiornano il
feed prima dell'avvio o della compilazione; per aggiornarlo manualmente eseguire
`npm run update:calendars`.

Le emittenti sono mostrate quando compaiono nel calendario ufficiale; se la
fonte non comunica una diretta, la partita viene indicata senza assegnare un
canale non verificato. Il feed include tutte le date disponibili della stagione,
anche quelle già disputate.
