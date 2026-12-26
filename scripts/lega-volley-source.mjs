function text(html) {
  return html.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, ' ').trim();
}

function options(html, id) {
  const select = html.match(new RegExp(`<select\\b[^>]*\\bid=["']${id}["'][^>]*>([\\s\\S]*?)<\\/select>`, 'i'));
  if (!select) throw new Error(`Selettore ${id} non trovato nel calendario Lega Volley`);
  return [...select[1].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)].map(([, attrs, label]) => ({
    value: attrs.match(/\bvalue\s*=\s*["']?(\d+)/i)?.[1],
    selected: /\bselected\b/i.test(attrs),
    label: text(label),
  }));
}

export function findUniqueTeamPrefix(name, teams, getTokens) {
  const tokens = [...getTokens(name)];
  const candidates = teams.filter(team => {
    const teamTokens = [...getTokens(team.name)];
    return tokens.some(token => teamTokens.some(other =>
      Math.min(token.length, other.length) >= 6 && (token.startsWith(other) || other.startsWith(token))));
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function parseFemaleScoreAndLink(table) {
  const setWins = [...table.matchAll(/<th\b[^>]*class=["'][^"']*\bnum\b[^"']*["'][^>]*>([\s\S]*?)<\/th>/gi)]
    .map(([, value]) => {
      const score = text(value);
      return /^[0-3]$/.test(score) ? Number(score) : NaN;
    });
  const result = setWins.length >= 2 && Math.max(setWins[0], setWins[1]) === 3 &&
    Math.min(setWins[0], setWins[1]) <= 2 ? { homeSets: setWins[0], awaySets: setWins[1] } : undefined;
  const link = table.match(/<a\b[^>]*href=["']([^"']*\/match-center\/\d+\/?)["'][^>]*>/i)?.[1];
  if (!link) return { result };
  const url = new URL(link, 'https://www.legavolleyfemminile.it');
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      url.hostname !== 'www.legavolleyfemminile.it' ||
      !/^\/match-center\/\d+\/?$/.test(url.pathname)) {
    throw new Error('Collegamento match center LVF non valido');
  }
  return { result, detailUrl: url.toString() };
}

export function mergeFemaleCalendarResults(calendarMatches, resultMatches) {
  const resultsById = new Map(resultMatches.map(match => [match.id, match]));
  const calendarIds = new Set(calendarMatches.map(match => match.id));
  return [
    ...calendarMatches.map(match => {
      const official = resultsById.get(match.id);
      return {
        ...match,
        ...(official?.result && { result: official.result }),
        ...(official?.detailUrl && { detailUrl: official.detailUrl }),
      };
    }),
    ...resultMatches.filter(match => !calendarIds.has(match.id)),
  ];
}

export function validateLegacyFixtures(matches, expectedNumbers) {
  const numbers = new Set(matches.map(match => match.number));
  if (numbers.size !== matches.length) throw new Error('Numeri gara duplicati nel calendario Lega Volley');
  const missing = expectedNumbers.filter(number => !numbers.has(number));
  if (missing.length) throw new Error(`Calendario Lega Volley incompleto: ${missing.length} gare mancanti`);
  return matches;
}

export function parseLegacyLeaguePage(html, championship, season, phase, { allowEmpty = false } = {}) {
  if (!options(html, 'Anno').some(option => option.selected && option.value === String(season))) {
    throw new Error(`Stagione Lega Volley inattesa: ${season}`);
  }
  const championships = options(html, 'Campionato');
  if (!championships.some(option => option.selected && option.value === championship)) {
    throw new Error(`Campionato Lega Volley inatteso: ${championship}`);
  }
  const phases = options(html, 'Fase').filter(option => option.value);
  if (phase && !phases.some(option => option.selected && option.value === phase)) {
    throw new Error(`Fase Lega Volley inattesa: ${phase}`);
  }
  const matches = [];
  for (const [, table] of html.matchAll(/<table\b[^>]*\bid=["']GareGiornata["'][^>]*>([\s\S]*?)<\/table>/gi)) {
    const heading = text(table.match(/<td\b[^>]*colspan=["']?7["']?[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? '');
    const monthNames = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio',
      'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    const headerDate = heading.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/i);
    const headerTime = heading.match(/\bore\s+(\d{1,2}:\d{2})/i)?.[1];
    for (const [row] of table.matchAll(/<tr\b[^>]*\bid=["']EvenRow["'][^>]*>[\s\S]*?<\/tr>/gi)) {
      const cells = [...row.matchAll(/<td\b[^>]*>[\s\S]*?<\/td>/gi)].map(match => match[0]);
      if (cells.length < 7) throw new Error('Riga partita Lega Volley incompleta');
      const number = text(cells[0]);
      const home = text(cells[1]);
      const away = text(cells[3]);
      const score = text(cells[2]).match(/^([0-3])-([0-3])$/);
      if (!/^\d+$/.test(number) || !home || !away || !score) throw new Error('Partita Lega Volley non valida');
      const homeSets = Number(score[1]);
      const awaySets = Number(score[2]);
      const result = Math.max(homeSets, awaySets) === 3 && Math.min(homeSets, awaySets) <= 2
        ? { homeSets, awaySets } : undefined;
      const matchId = cells[2].match(/Tabellino\.asp\?IdGara=(\d+)/i)?.[1];
      const note = text(cells[6]);
      const override = note.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
      const month = headerDate ? monthNames.indexOf(headerDate[2].toLowerCase()) + 1 : 0;
      const dateParts = override ? [override[3], override[2], override[1]]
        : month ? [headerDate[3], String(month), headerDate[1]] : undefined;
      const date = dateParts?.map((part, index) => index ? part.padStart(2, '0') : part).join('-');
      const time = (note.match(/\bore\s+(\d{1,2}:\d{2})/i)?.[1] ?? headerTime)?.padStart(5, '0');
      matches.push({
        number, home, away, date, time, round: heading.split(/\s+-\s+/)[0], venue: text(cells[5]),
        ...(result && { result }),
        ...(matchId && { detailUrl: `https://ww2.legavolley.it/Tabellino.asp?IdGara=${matchId}` }),
      });
    }
  }
  if (!allowEmpty && !matches.length) throw new Error(`Nessuna partita leggibile per la fase ${phase ?? 'corrente'}`);
  return { phases: phases.map(option => option.value), matches };
}

export function mergeLegacyLeagueMatches(previous, incoming, resolveTeam, { cup = false, createMatch } = {}) {
  const matches = [...previous];
  const unmatched = [];
  for (const entry of incoming) {
    const home = resolveTeam(entry.home);
    const away = resolveTeam(entry.away);
    if (!home || !away || home.id === away.id) {
      unmatched.push(`${entry.number}: ${entry.home} - ${entry.away}`);
      continue;
    }
    const sameTeams = matches.map((match, index) => ({ match, index })).filter(({ match }) =>
      match.homeTeamId === home.id && match.awayTeamId === away.id);
    const candidates = sameTeams.filter(({ match }) =>
      cup ? match.tournament && match.date === entry.date : match.id.endsWith(`-${entry.number}`));
    if (cup && candidates.length === 0 && sameTeams.length === 0 && createMatch && entry.date && entry.time) {
      matches.push(createMatch(entry, home, away));
      continue;
    }
    if (candidates.length !== 1) {
      unmatched.push(`${entry.number}: ${entry.home} - ${entry.away}`);
      continue;
    }
    const { match, index } = candidates[0];
    const sameScore = entry.result && match.result &&
      entry.result.homeSets === match.result.homeSets && entry.result.awaySets === match.result.awaySets;
    matches[index] = {
      ...match,
      ...(entry.result && { result: sameScore ? match.result : entry.result }),
      ...(entry.detailUrl && { detailUrl: entry.detailUrl }),
    };
  }
  return { matches, unmatched };
}
