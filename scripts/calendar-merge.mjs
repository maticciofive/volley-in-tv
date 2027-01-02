/**
 * Una gara conclusa resta com'è, ma accoglie ciò che arriva dopo: highlights, tabellino, parziali
 * e il risultato ufficiale al posto di quello provvisorio del live.
 * Senza risultato vale il calendario aggiornato (risultato pubblicato in ritardo o rinvio).
 */
function updatePastMatch(previous, updated) {
  if (!updated || updated === previous) return previous;
  if (!previous.result) return updated;
  const { youtubeHighlights: oldHighlights, ...match } = previous;
  if (updated.result && match.liveResultSource && !updated.liveResultSource) {
    delete match.liveResultSource;
    match.result = updated.result;
  } else if (updated.result?.setPoints?.length && !match.result.setPoints?.length &&
      updated.result.homeSets === match.result.homeSets && updated.result.awaySets === match.result.awaySets) {
    match.result = updated.result;
  }
  if (!match.detailUrl && updated.detailUrl) match.detailUrl = updated.detailUrl;
  if (updated.youtubeHighlights) match.youtubeHighlights = updated.youtubeHighlights;
  return JSON.stringify(match) === JSON.stringify(previous) ? previous : match;
}

export function mergeCalendarFromDate(updatedMatches, previousMatches, fromDate) {
  if (previousMatches.length === 0) {
    return [...updatedMatches]
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  }
  const updatedById = new Map(updatedMatches.map(match => [match.id, match]));
  const pastMatches = previousMatches.filter(match => match.date < fromDate)
    .map(match => updatePastMatch(match, updatedById.get(match.id)));
  const pastIds = new Set(pastMatches.map(match => match.id));
  const refreshedMatches = updatedMatches.filter(
    match => match.date >= fromDate && !pastIds.has(match.id)
  );
  return [...pastMatches, ...refreshedMatches]
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}
