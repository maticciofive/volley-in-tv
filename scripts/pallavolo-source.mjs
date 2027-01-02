export function parsePallavoloCalendar(html, previousMatches, season, normalize, text) {
  const seasonLabel = `${season}/${String(season + 1).slice(-2)}`;
  if (!html.includes(`stagione ${seasonLabel}`)) throw new Error('Stagione Pallavolo.it non verificabile');
  const rounds = [...html.matchAll(/<section class="pcn-calendar__round">([\s\S]*?)<\/section>/g)];
  if (rounds.length < 26) throw new Error(`Calendario Pallavolo.it incompleto: ${rounds.length} giornate`);
  const used = new Set();
  const matches = [];
  for (const [, roundHtml] of rounds) {
    const round = Number(roundHtml.match(/<h3><span>(\d+)ª giornata<\/span>/)?.[1]);
    if (!round) throw new Error('Giornata Pallavolo.it non leggibile');
    const blocks = roundHtml.split(/<div class="pcn-calendar__match(?: pcn-calendar__match--completed)?">/).slice(1);
    for (const block of blocks) {
      const completed = block.includes('pcn-calendar__completed-home');
      const teamPattern = completed
        ? /<strong class="pcn-calendar__completed-team pcn-calendar__completed-(?:home|away)">([\s\S]*?)<\/strong>/g
        : /<strong class="pcn-calendar__team(?: pcn-calendar__team--away)?">([\s\S]*?)<\/strong>/g;
      const names = [...block.matchAll(teamPattern)].map(([, value]) => text(value));
      if (names.length !== 2) throw new Error('Squadre Pallavolo.it non leggibili');
      if (names.every(name => normalize(name) === 'riposa')) continue;
      const rest = names.find(name => normalize(name) === 'riposa');
      const candidates = previousMatches.filter(match => {
        if (Number(match.round.match(/Giornata (\d+)/)?.[1]) !== round) return false;
        if (rest) return match.restingTeam && normalize(match.restingTeam) === normalize(names.find(name => normalize(name) !== 'riposa'));
        return !match.restingTeam && normalize(match.home) === normalize(names[0]) && normalize(match.away) === normalize(names[1]);
      });
      if (candidates.length !== 1 || used.has(candidates[0].id)) {
        throw new Error(`Partita Pallavolo.it non associabile con certezza: ${names.join(' - ')}`);
      }
      const old = candidates[0];
      used.add(old.id);
      if (rest) {
        matches.push(old);
        continue;
      }
      if (completed) {
        const score = block.match(/pcn-calendar__completed-score">(\d+)-(\d+)<\/span>/);
        if (!score || !((Number(score[1]) === 3 && Number(score[2]) <= 2) || (Number(score[2]) === 3 && Number(score[1]) <= 2))) {
          throw new Error(`Risultato Pallavolo.it non valido: ${names.join(' - ')}`);
        }
        const setText = block.match(/pcn-calendar__completed-sets">\(([^<]*)\)<\/span>/)?.[1];
        const setPoints = setText ? [...setText.matchAll(/(\d+)-(\d+)/g)].map(([, home, away]) => ({ home: Number(home), away: Number(away) })) : [];
        if (setText && setPoints.length !== Number(score[1]) + Number(score[2])) throw new Error('Parziali Pallavolo.it incompleti');
        const preservedPoints = old.result?.homeSets === Number(score[1]) && old.result?.awaySets === Number(score[2])
          ? old.result.setPoints
          : undefined;
        matches.push({ ...old, result: { homeSets: Number(score[1]), awaySets: Number(score[2]), ...((setPoints.length || preservedPoints) && { setPoints: setPoints.length ? setPoints : preservedPoints }) } });
      } else {
        const dateTime = block.match(/<time class="pcn-calendar__date" datetime="(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}):\d{2}"/);
        if (!dateTime || old.result) throw new Error(`Data o risultato Pallavolo.it non verificabile: ${names.join(' - ')}`);
        matches.push({ ...old, date: dateTime[1], time: dateTime[2] });
      }
    }
  }
  if (matches.length !== previousMatches.length) throw new Error(`Calendario Pallavolo.it incompleto: ${matches.length}/${previousMatches.length}`);
  return matches;
}

export function parsePallavoloStandings(html, previousTable, season, normalize, text) {
  if (!html.includes(`stagione ${season}/${String(season + 1).slice(-2)}`)) throw new Error('Stagione Pallavolo.it non verificabile');
  const updatedAt = html.match(/Ultimo aggiornamento ore <time datetime="([^"]+)"/)?.[1];
  if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) throw new Error('Data classifica Pallavolo.it non disponibile');
  const body = html.match(/<section class="pcn-calendar__standings">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)?.[1];
  if (!body) throw new Error('Classifica Pallavolo.it non leggibile');
  const used = new Set();
  const teams = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => {
    const cells = [...row.matchAll(/<td(?:\s[^>]*)?>([\s\S]*?)<\/td>/g)].map(([, value]) => text(value));
    const candidates = previousTable.teams.filter(team => normalize(team.name) === normalize(cells[1] ?? ''));
    const values = [cells[0], ...cells.slice(2, 6)].map(value => Number(value));
    if (cells.length < 6 || candidates.length !== 1 || used.has(candidates[0].id) ||
        values.some(value => !Number.isInteger(value) || value < 0) || values[0] < 1 || values[2] !== values[3] + values[4]) {
      throw new Error(`Squadra o classifica Pallavolo.it non verificabile: ${cells[1] ?? ''}`);
    }
    used.add(candidates[0].id);
    return { ...candidates[0], position: values[0], points: values[1], played: values[2], won: values[3], lost: values[4] };
  });
  if (teams.length !== previousTable.teams.length) throw new Error('Classifica Pallavolo.it incompleta');
  return { table: { ...previousTable, teams }, updatedAt };
}
