const competitions = {
  'B:M': 'bm',
  'B1:F': 'b1f',
  'B2:F': 'b2f',
  'A3:F': 'a3f',
};

function identifier(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return '';
  return String(value).trim();
}

export function parseFipavLiveScore(payload) {
  if (!payload || !Array.isArray(payload.matches)) {
    throw new Error('Feed livescore FIPAV non valido');
  }
  const matches = [];
  const rejected = [];
  for (const [index, entry] of payload.matches.entries()) {
    if (!entry || typeof entry !== 'object') {
      rejected.push({ index, reason: 'Gara non valida' });
      continue;
    }
    const competition = competitions[`${entry.serie}:${entry.sesso}`];
    const status = typeof entry.status === 'string' ? entry.status.toUpperCase() : '';
    if (!competition || status === 'TO_START') continue;
    if (status !== 'RUNNING' && status !== 'END') {
      rejected.push({ index, reason: 'Stato non riconosciuto' });
      continue;
    }
    const id = identifier(entry.id);
    const groupId = identifier(entry.codice_girone);
    const homeTeamId = identifier(entry.team1?.id);
    const awayTeamId = identifier(entry.team2?.id);
    const season = identifier(entry.season);
    const date = typeof entry.date === 'string' ? entry.date.trim() : '';
    const homeSets = entry['team1-setwin'];
    const awaySets = entry['team2-setwin'];
    if (!id || !groupId || !season || !date || !homeTeamId || !awayTeamId ||
        homeTeamId === awayTeamId || homeTeamId === '9999' || awayTeamId === '9999' ||
        !Number.isInteger(homeSets) || !Number.isInteger(awaySets) ||
        homeSets < 0 || awaySets < 0 || homeSets > 3 || awaySets > 3 ||
        Math.min(homeSets, awaySets) > 2 ||
        (status === 'END' && Math.max(homeSets, awaySets) !== 3)) {
      rejected.push({ index, reason: 'Identità o punteggio non valido' });
      continue;
    }
    matches.push({
      id, groupId, season, date, homeTeamId, awayTeamId, competition, homeSets, awaySets,
      status: status === 'RUNNING' ? 'live' : 'finished',
      official: status === 'END' && entry.ris_ufficiale === '1',
    });
  }
  return { matches, rejected };
}
