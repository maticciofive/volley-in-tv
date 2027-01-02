/**
 * Cambi di campo annunciati dalle società e non ancora riportati dai calendari ufficiali.
 * Valgono solo finché la fonte ufficiale indica il campo sostituito (`replaces`): se ne pubblica
 * un altro, ha sempre la precedenza il dato ufficiale. `from` e `to` sono compresi.
 */
export const venueChanges = [
  {
    // «Fino al prossimo 13 febbraio»: la società non precisa se il giorno 13 è compreso.
    competition: 'a2m', homeTeamId: '10439', from: '2027-01-02', to: '2027-02-12',
    replaces: /palavesuvio/i, venue: 'PALAJACAZZI, AVERSA',
    source: 'https://portoroburcosta2030.it/2026/12/29/cambia-sede-il-match-del-2-gennaio-con-napoli/',
  },
  {
    competition: 'a2m', homeTeamId: '10439', from: '2027-02-13', to: '2027-02-13',
    replaces: /palavesuvio/i, venue: 'PALAJACAZZI, AVERSA (DA CONFERMARE)',
    source: 'https://www.volleynews.it/union-napoli-le-prossime-gare-saranno-al-palajacazzi-di-aversa-per-lindisponibilita-del-palavesuvio/',
  },
];

export function applyVenueChanges(matches, changes = venueChanges) {
  return matches.map(match => {
    const change = changes.find(entry => !match.tournament && !match.restingTeam &&
      match.competition === entry.competition && match.homeTeamId === entry.homeTeamId &&
      match.date >= entry.from && match.date <= entry.to && entry.replaces.test(match.venue));
    return change ? { ...match, venue: change.venue } : match;
  });
}
