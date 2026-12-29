export function mergeCalendarFromDate(updatedMatches, previousMatches, fromDate) {
  if (previousMatches.length === 0) {
    return [...updatedMatches]
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  }
  const pastMatches = previousMatches.filter(match => match.date < fromDate);
  const pastIds = new Set(pastMatches.map(match => match.id));
  const refreshedMatches = updatedMatches.filter(
    match => match.date >= fromDate && !pastIds.has(match.id)
  );
  return [...pastMatches, ...refreshedMatches]
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}
