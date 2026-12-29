/** Coppe maschili nell'archivio della Lega: riporta i set, non i punti del set in corso. */
export const cupArchives = ['1015', '1017', '1016'];

const months = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio',
  'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

export function cupArchiveUrl(cup, season, phase) {
  return `https://ww2.legavolley.it/Calendario.asp?Anno=${season}&IdCampionato=${cup}${phase ? `&IdFase=${phase}` : ''}`;
}

export function seasonOf(day) {
  return Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 8 ? 1 : 0);
}

function text(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function select(html, id) {
  const body = html.match(new RegExp(`<select\\b[^>]*\\bid=["']${id}["'][^>]*>([\\s\\S]*?)<\\/select>`, 'i'))?.[1];
  if (!body) throw new Error(`Archivio coppe: selettore ${id} non trovato`);
  return [...body.matchAll(/<option\b([^>]*)>/gi)].map(([, attributes]) => ({
    value: attributes.match(/\bvalue\s*=\s*["']?(\d+)/i)?.[1],
    selected: /\bselected\b/i.test(attributes),
  }));
}

export function parseCupArchive(html, cup, season) {
  const isSelected = (id, value) => select(html, id).some(option => option.selected && option.value === String(value));
  if (!isSelected('Anno', season) || !isSelected('Campionato', cup)) {
    throw new Error(`Archivio coppe: stagione o torneo inatteso (${season}, ${cup})`);
  }
  const phases = select(html, 'Fase').filter(option => option.value);
  const matches = [];
  // Le tabelle dell'archivio sono annidate: si scorrono in ordine intestazioni di giornata e righe gara.
  let heading = '';
  for (const [block, title] of html.matchAll(
    /<td\b[^>]*colspan=["']?7["']?[^>]*>([\s\S]*?)<\/td>|<tr\b[^>]*\bid=["']EvenRow["'][^>]*>[\s\S]*?<\/tr>/gi)) {
    if (title !== undefined) {
      heading = text(title);
      continue;
    }
    const cells = [...block.matchAll(/<td\b[\s\S]*?<\/td>/gi)].map(([cell]) => cell);
    const club = cell => cell?.match(/DettaglioSquadra\.asp\?IdSquadra=(\d+)/i)?.[1];
    const number = text(cells[0] ?? '');
    const score = text(cells[2] ?? '').match(/^([0-3])\s*-\s*([0-3])\b/);
    const homeTeamId = club(cells[1]);
    const awayTeamId = club(cells[3]);
    if (cells.length < 7 || !/^\d+$/.test(number) || !score || !homeTeamId || !awayTeamId || homeTeamId === awayTeamId) {
      console.warn(JSON.stringify({ source: 'cup', cup, number, message: 'Gara dell’archivio non riconosciuta' }));
      continue;
    }
    const note = text(cells[6]);
    const own = note.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
    const common = heading.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/i);
    const month = common ? months.indexOf(common[2].toLowerCase()) + 1 : 0;
    const parts = own ? [own[3], own[2], own[1]] : month ? [common[3], String(month), common[1]] : undefined;
    const time = (note.match(/\bore\s+(\d{1,2}:\d{2})/i) ?? heading.match(/\bore\s+(\d{1,2}:\d{2})/i))?.[1];
    const homeSets = Number(score[1]);
    const awaySets = Number(score[2]);
    if (!parts || !time || (homeSets === 3 && awaySets === 3)) continue;
    matches.push({
      id: `${cup}-${number}`, homeTeamId, awayTeamId, homeSets, awaySets,
      date: parts.map((part, index) => index ? part.padStart(2, '0') : part).join('-'),
      time: time.padStart(5, '0'),
    });
  }
  return {
    matches,
    phase: phases.find(option => option.selected)?.value,
    phases: phases.map(option => option.value),
  };
}

/** Uno 0-0 a gara iniziata può essere un dato non aggiornato: non basta per dichiararla in corso. */
export function cupEvents(matches, day, time) {
  return matches.filter(match => match.date === day && match.time <= time && match.homeSets + match.awaySets > 0)
    .map(({ date: _date, time: _time, ...match }) => ({
      ...match, competition: 'cup', status: Math.max(match.homeSets, match.awaySets) === 3 ? 'finished' : 'live',
    }));
}

/** Il livescore ha la precedenza, perché riporta anche i punti. */
export function mergeCupEvents(livescore, archive) {
  const pair = match => `${match.homeTeamId}:${match.awayTeamId}`;
  const known = new Set(livescore.map(pair));
  return [...livescore, ...archive.filter(match => !known.has(pair(match)))];
}

export async function loadCupDay(cup, day, load) {
  const season = seasonOf(day);
  const first = parseCupArchive(await load(cupArchiveUrl(cup, season)), cup, season);
  let today = first.matches.filter(match => match.date === day);
  for (const phase of first.phases) {
    if (today.length) break;
    if (phase === first.phase) continue;
    today = parseCupArchive(await load(cupArchiveUrl(cup, season, phase)), cup, season)
      .matches.filter(match => match.date === day);
  }
  return today;
}
