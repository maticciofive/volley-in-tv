import assert from 'node:assert/strict';
import { test } from 'node:test';
import { associateYoutubeHighlights, fetchYoutubeHighlights, selectYoutubeHighlights } from './youtube-highlights.mjs';
import { currentYoutubeHighlights, isYoutubeHighlight } from '../src/youtube-streams.ts';

const checkedAt = '2026-12-27T00:30:00Z';
const fixture = { id: 'b1f-test', date: '2026-12-20', time: '17:00', competition: 'b1f',
  home: "LIFE 365.EU VOLLEY FORLI' FC", away: 'A.S.D. ORLANDINA VOLLEY ME',
  homeTeamId: 'home', awayTeamId: 'away', result: { homeSets: 3, awaySets: 1 } };
const source = { url: 'https://www.youtube.com/@SpikeVolley_TV', competitions: ['bm', 'b1f', 'b2f'], teams: [] };
const video = { id: 'qnQ46nUxZf8', channelId: `UC${'a'.repeat(22)}`, channelTitle: 'SpikeVolley TV',
  title: 'Highlights | LIFE 365.eu FORLÌ vs ORLANDINA VOLLEY | Serie B1 - Girone D FIPAV',
  publishedAt: '2026-12-21T12:00:00Z', source };

test('associates highlights to a played match despite omitted generic team words', () => {
  const result = associateYoutubeHighlights([fixture], [video], checkedAt);
  assert.deepEqual(result.get(fixture.id), [{ id: video.id, channel: 'SpikeVolley TV',
    sourceUrl: source.url, checkedAt }]);
});

test('recognizes league title formats with I separators and final scores', () => {
  const women = { ...fixture, id: 'women', competition: 'a1f',
    home: 'Bergamo', away: 'Busto Arsizio' };
  const womenVideo = { ...video, title: 'Bergamo - Busto Arsizio I Highlights I 16^ giornata LVF A1 Fineco',
    source: { ...source, competitions: ['a1f'] } };
  assert.equal(associateYoutubeHighlights([women], [womenVideo], checkedAt).get(women.id)?.[0].id, video.id);
  const men = { ...fixture, id: 'men', competition: 'a2m',
    home: 'Rinascita Lagonegro', away: 'Yuasa Battery Grottazzolina' };
  const menVideo = { ...video, title: 'Highlights A2 | 10a Andata | Rinascita Lagonegro - Yuasa Battery Grottazzolina 3-2',
    source: { ...source, competitions: ['a2m'] } };
  assert.equal(associateYoutubeHighlights([men], [menVideo], checkedAt).get(men.id)?.[0].id, video.id);
});

test('associates the official Union Napoli–Macerata highlight using the verified club alias', () => {
  const match = { ...fixture, id: 'napoli-macerata', date: '2026-10-17', competition: 'a2m',
    home: 'UNION NAPOLI', away: 'FISIOMED ALEMA ENERGY MACERATA',
    homeTeamId: '10439', awayTeamId: '10549', result: { homeSets: 3, awaySets: 0 } };
  const stream = { ...video, id: 'CoUDrNrW5fg', channelId: 'UCCvANrN21QfwbC10bYxAz1A',
    channelTitle: 'Lega Pallavolo Serie A',
    title: 'Highlights A2 | Union Napoli - Gruppo Fisiomed Macerata 3-0',
    publishedAt: '2026-10-19T09:33:04Z',
    source: { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega', 'a2m', 'a3m'], teams: [] } };
  assert.equal(associateYoutubeHighlights([match], [stream], checkedAt).get(match.id)?.[0].id, stream.id);
  assert.equal(associateYoutubeHighlights([{ ...match, awayTeamId: 'other' }], [stream], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([match, { ...match, id: 'rematch', date: '2026-10-18' }],
    [stream], checkedAt).size, 0);
});

test('uses official A1 descriptions and dates when a title omits club names', () => {
  const match = { ...fixture, id: 'macerata-san-giovanni', competition: 'a1f', date: '2026-12-26',
    home: 'Cbf Balducci Hr Macerata', away: 'Omag Consolini Volley 1907',
    homeTeamId: '10865', awayTeamId: '10863' };
  const stream = { ...video, id: 'JWrgHi_vlm8', channelId: 'UCnQA-X8zl0Mwg0Aj2XYIipw',
    title: 'Macerata - San Giovanni in M.no I Highlights I 16^ giornata LVF A1 Fineco',
    description: 'Watch the Match Highlights from Cbf Balducci Hr Macerata vs. Omag Consolini Volley 1907, 12/26/2026',
    publishedAt: '2026-12-26T18:20:10Z', source: { ...source, competitions: ['a1f'] } };
  assert.equal(associateYoutubeHighlights([match], [stream], checkedAt).get(match.id)?.[0].id, stream.id);
  assert.equal(associateYoutubeHighlights([match], [{ ...stream, description: stream.description.replace('12/26', '12/25') }], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([match], [{ ...stream, channelId: 'UCother' }], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([{ ...match, competition: 'a2f' }], [stream], checkedAt).size, 0);
  const earlier = { ...match, id: 'earlier', date: '2026-12-20' };
  assert.deepEqual([...associateYoutubeHighlights([match, earlier], [stream], checkedAt).keys()], [match.id]);
  const other = { ...match, id: 'other', away: 'San Giovanni in M.no Volley', awayTeamId: 'other' };
  assert.equal(associateYoutubeHighlights([match, other], [stream], checkedAt).size, 0);
});

test('matches official descriptions even when both title names are abbreviated', () => {
  const match = { ...fixture, competition: 'a1f', date: '2026-12-26',
    home: 'Omag Consolini Volley 1907', away: 'Laica Cioccolato Uyba' };
  const stream = { ...video, channelId: 'UCnQA-X8zl0Mwg0Aj2XYIipw',
    title: 'San Giovanni - Busto Arsizio I Highlights I LVF A1',
    description: 'Watch the Match Highlights from Omag Consolini Volley 1907 vs. Laica Cioccolato Uyba, 12/26/2026',
    publishedAt: '2026-12-26T20:00:00Z', source: { ...source, competitions: ['a1f'] } };
  assert.equal(associateYoutubeHighlights([match], [stream], checkedAt).get(match.id)?.[0].id, stream.id);
});

test('associates the official Bergamo highlight despite an unrelated name in its introduction', () => {
  const match = { ...fixture, id: 'bergamo-busto', competition: 'a1f', date: '2026-12-26',
    home: 'ChorusLife Volley Bergamo', away: 'Laica Cioccolato Uyba',
    homeTeamId: '9160', awayTeamId: '10895' };
  const stream = { ...video, id: 'MnwGgZVlojI', channelId: 'UCnQA-X8zl0Mwg0Aj2XYIipw',
    title: 'Bergamo - Busto Arsizio I Highlights I 16^ giornata LVF A1 Fineco',
    description: 'Gli Highlights della sfida della 16^ giornata LVF A1 Cbf Balducci Hr Macerata vs ChorusLife Volley Bergamo e Laica Cioccolato Uyba\n\nWatch the Match Highlights from ChorusLife Volley Bergamo vs. Laica Cioccolato Uyba, 12/26/2026',
    publishedAt: '2026-12-26T20:38:22Z', source: { ...source, competitions: ['a1f'] } };
  assert.equal(associateYoutubeHighlights([match], [stream], checkedAt).get(match.id)?.[0].id, stream.id);
  assert.equal(associateYoutubeHighlights([match], [{ ...stream, description: stream.description.replace('Laica Cioccolato Uyba,', 'Un altra squadra,') }], checkedAt).size, 0);
});

test('does not associate future matches, ambiguous rematches, other teams or channels', () => {
  assert.equal(associateYoutubeHighlights([{ ...fixture, result: undefined }], [video], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([fixture, { ...fixture, id: 'other' }], [video], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([fixture], [{ ...video, title: video.title.replace('ORLANDINA', 'ALTAMURA') }], checkedAt).size, 0);
  const unrelated = { ...source, competitions: [], teams: [{ competition: 'b1f', id: 'other' }] };
  assert.equal(associateYoutubeHighlights([fixture], [{ ...video, source: unrelated }], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([fixture], [{ ...video, title: video.title.replace('Highlights', 'Diretta') }], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([fixture], [{ ...video, publishedAt: '2027-01-01T00:00:00Z' }], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([{ ...fixture, date: '2025-12-20' }],
    [{ ...video, publishedAt: '2025-12-21T12:00:00Z' }], checkedAt).size, 0);
});

test('associates a late highlight only with an explicit date', () => {
  const late = { ...video, id: 'laterVideo1', publishedAt: '2027-01-19T12:00:00Z' };
  const checked = '2027-01-20T12:00:00Z';
  assert.equal(associateYoutubeHighlights([fixture], [late], checked).size, 0);
  const dated = { ...late, description: 'Gara del 20/12/2026' };
  assert.equal(associateYoutubeHighlights([fixture], [dated], checked).get(fixture.id)?.[0].id, late.id);
});

test('selects one highlight, preferring a fresh link and then the official competition channel', () => {
  const club = { ...video, id: 'otherVideo1', channelTitle: 'Canale squadra',
    source: { url: 'https://www.youtube.com/@squadra', competitions: [], teams: [
      { competition: fixture.competition, id: fixture.homeTeamId },
    ] } };
  for (const videos of [[club, video], [video, club]]) {
    assert.deepEqual(associateYoutubeHighlights([fixture], videos, checkedAt)
      .get(fixture.id).map(item => item.id), [video.id]);
  }
  const old = { id: video.id, channel: video.channelTitle, sourceUrl: source.url, checkedAt };
  const fresh = { ...old, id: club.id, sourceUrl: club.source.url, checkedAt: '2026-12-27T01:00:00Z' };
  assert.equal(selectYoutubeHighlights([old, fresh], fixture.competition)?.id, fresh.id);
});

test('matches A3 highlights by the verified league roster names, not an unrelated match', () => {
  const match = { ...fixture, id: 'fipav-A3-M-A-1057', competition: 'a3m',
    home: 'PERSONALTIME SDONÀ DI PIAVE VE', away: 'CAMPI REALI CANTÙ',
    homeTeamId: '8667', awayTeamId: '11471' };
  const leagueVideo = { ...video, title: 'Highlights | Personal Time San Donà di Piave - Campi Reali Cantù | A3',
    source: { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega', 'a2m', 'a3m'], teams: [] } };
  assert.equal(associateYoutubeHighlights([match], [leagueVideo], checkedAt).get(match.id)?.[0].id, leagueVideo.id);
  assert.equal(associateYoutubeHighlights([match], [{ ...leagueVideo,
    title: leagueVideo.title.replace('Campi Reali Cantù', 'CUS Cagliari') }], checkedAt).size, 0);
  assert.equal(associateYoutubeHighlights([match], [{ ...leagueVideo,
    title: leagueVideo.title.replace('Highlights | ', '') }], checkedAt).size, 0);
});

test('validates highlight links and expires stale associations', () => {
  const item = { id: video.id, channel: video.channelTitle, sourceUrl: source.url, checkedAt };
  assert.equal(isYoutubeHighlight(item), true);
  assert.equal(isYoutubeHighlight({ ...item, sourceUrl: 'https://other.example/' }), false);
  assert.deepEqual(currentYoutubeHighlights([item], Date.parse(checkedAt) + 3600000), [item]);
  assert.deepEqual(currentYoutubeHighlights([item, { ...item, id: 'otherVideo1' }],
    Date.parse(checkedAt) + 3600000), [item]);
  assert.deepEqual(currentYoutubeHighlights([item], Date.parse(checkedAt) + 6 * 24 * 3600000), [item]);
  assert.deepEqual(currentYoutubeHighlights([item], Date.parse(checkedAt) + 8 * 24 * 3600000), []);
});

test('checks channels using the API, scans season uploads and reports isolated failures', async () => {
  const calls = [];
  const channelId = `UC${'a'.repeat(22)}`;
  const fetchImpl = async (url, options) => {
    calls.push(url.pathname);
    assert.equal(options.headers['X-Goog-Api-Key'], 'test-key');
    if (url.pathname.endsWith('/channels')) {
      if (url.searchParams.get('forHandle') === '@SpikeVolley_TV2') return new Response('', { status: 404 });
      return Response.json({ items: [{ id: channelId, contentDetails: { relatedPlaylists: { uploads: 'uploads' } } }] });
    }
    return Response.json({ items: [{
      snippet: { videoOwnerChannelId: channelId, videoOwnerChannelTitle: video.channelTitle,
        title: video.title, publishedAt: video.publishedAt },
      contentDetails: { videoId: video.id, videoPublishedAt: video.publishedAt },
      status: { privacyStatus: 'public' },
    }] });
  };
  const result = await fetchYoutubeHighlights('test-key', [], 2026, fetchImpl);
  assert.equal(result.videos.length, 1);
  assert.ok(result.videos[0].source.competitions.includes('a3f'));
  assert.equal(associateYoutubeHighlights([fixture], result.videos, checkedAt).get(fixture.id)?.[0].id, video.id);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].url, 'https://www.youtube.com/@SpikeVolley_TV2');
  assert.equal(calls.filter(path => path.endsWith('/channels')).length, 6);
  assert.equal(calls.filter(path => path.endsWith('/playlistItems')).length, 1);
  await assert.rejects(fetchYoutubeHighlights('test-key', [], 2026,
    async () => new Response('', { status: 403 })), /HTTP 403/);
  const failedPlaylist = await fetchYoutubeHighlights('test-key', [], 2026, async url => {
    if (url.pathname.endsWith('/channels')) {
      return Response.json({ items: [{ id: channelId, contentDetails: { relatedPlaylists: { uploads: 'uploads' } } }] });
    }
    return new Response('', { status: 503 });
  });

  assert.equal(failedPlaylist.failures.length, 6);
  assert.ok(failedPlaylist.failures.some(failure => failure.url === 'https://www.youtube.com/@SpikeVolley_TV2'));
});

test('checks canonical team channels and skips upload playlists for channels without public videos', async () => {
  const calls = [];
  const emptyId = `UC${'b'.repeat(22)}`;
  const otherId = `UC${'a'.repeat(22)}`;
  const fetchImpl = async url => {
    calls.push(url);
    if (url.pathname.endsWith('/channels')) {
      const empty = url.searchParams.get('forHandle') === '@volleysassuolo4373';
      return Response.json({ items: [{
        id: empty ? emptyId : otherId,
        contentDetails: { relatedPlaylists: { uploads: empty ? 'empty' : 'uploads' } },
        statistics: { videoCount: empty ? '0' : '1' },
      }] });
    }
    return Response.json({ items: [] });
  };
  const match = { ...fixture, competition: 'a3m', homeTeamId: '11482', date: '2026-12-20' };
  const result = await fetchYoutubeHighlights('test-key', [match], 2026, fetchImpl);
  assert.deepEqual(result.failures, []);
  assert.ok(calls.some(url => url.searchParams.get('forHandle') === '@volleysassuolo4373'));
  assert.equal(calls.some(url => url.searchParams.get('playlistId') === 'empty'), false);
  assert.equal(calls.filter(url => url.searchParams.get('playlistId') === 'uploads').length, 1);
});

test('recognizes the HL abbreviation used by the men\'s league for cup matches', () => {
  const league = { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega', 'a2m', 'a3m'], teams: [] };
  const cup = { id: 'cup', date: '2026-12-29', time: '19:30', competition: 'superlega',
    tournament: 'Coppa Italia SuperLega', home: 'Gas Sales Bluenergy Piacenza', away: 'Valsa Group Modena',
    homeTeamId: 'pc', awayTeamId: 'mo', result: { homeSets: 1, awaySets: 3 } };
  const hl = { id: '1HDhG1MlAzE', channelId: `UC${'b'.repeat(22)}`, channelTitle: 'Lega Pallavolo Serie A',
    title: 'Gas Sales Bluenergy Piacenza vs. Valsa Group Modena - HL Del Monte Coppa Italia',
    publishedAt: '2026-12-29T23:00:00Z', source: league };
  const at = '2026-12-30T09:00:00Z';
  assert.equal(associateYoutubeHighlights([cup], [hl], at).get('cup')[0].id, hl.id);
  const full = { ...hl, title: 'Gas Sales Bluenergy Piacenza vs. Valsa Group Modena - Del Monte Coppa Italia' };
  assert.equal(associateYoutubeHighlights([cup], [full], at).size, 0);
});

test('accepts irregular league titles and descriptions without mixing up matches', () => {
  const women = 'UCnQA-X8zl0Mwg0Aj2XYIipw';
  const men = { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega', 'a2m', 'a3m'], teams: [] };
  const lvf = { url: 'https://www.youtube.com/@legavolleyfemminile', competitions: ['a1f', 'a2f'], teams: [] };
  const at = '2026-12-28T10:00:00Z';
  const match = (id, date, competition, home, homeTeamId, away, awayTeamId) => ({ id, date, time: '17:00',
    competition, home, away, homeTeamId, awayTeamId, result: { homeSets: 3, awaySets: 0 } });
  const clip = (title, publishedAt, source, description = '') => ({ id: 'abcdefghijk', title, description, publishedAt,
    channelId: source === lvf ? women : `UC${'b'.repeat(22)}`, channelTitle: 'Lega', source });
  const find = (item, video) => associateYoutubeHighlights([].concat(item), [video], at);

  const prata = match('m1', '2026-12-20', 'superlega', 'GAS SALES BLUENERGY PIACENZA', 'pc', 'TINET PRATA DI PORDENONE', '11472');
  const cut = 'Gas Sales Bluenergy Piacenza vs. Tinet Prata di Pordenone - Superlega Credem Banca VBTV Match Highli';
  assert.equal(find(prata, clip(cut, '2026-12-21T09:00:00Z', men)).size, 1);
  assert.equal(find(prata, clip(cut.replace('Match Highli', 'Full Match'), '2026-12-21T09:00:00Z', men)).size, 0);

  const monviso = match('w1', '2026-12-20', 'a2f', 'Wash4Green Monviso Volley', 'mv', 'C.B.L. Costa Volpino', 'cv');
  const other = match('w2', '2026-12-20', 'a2f', 'Club Italia', 'ci', 'Tenaglia Altino Avastese Volley', 'al');
  const noWord = 'Monviso - Costa Volpino I 15^ giornata LVF A2 Fineco I LVF 2026/2027';
  const own = 'Watch the Match Highlights from Wash4Green Monviso Volley vs. C.B.L. Costa Volpino, 12/20/2026 00:00:00';
  const pasted = 'Watch the Match Highlights from Club Italia vs. Tenaglia Altino Avastese Volley, 12/20/2026';
  assert.equal(find(monviso, clip(noWord, '2026-12-21T09:00:00Z', lvf, own)).size, 1);
  assert.equal(find(monviso, clip(noWord, '2026-12-21T09:00:00Z', lvf)).size, 0);
  assert.deepEqual([...find([monviso, other], clip(noWord, '2026-12-21T09:00:00Z', lvf, pasted)).keys()], ['w1']);
  assert.equal(find(monviso, clip(noWord, '2026-12-21T09:00:00Z', lvf, pasted.replace('12/20', '12/13'))).size, 0);

  const messina = match('w3', '2026-12-27', 'a2f', 'Trasporti Bressan Offanengo', '11656', 'Cosedil F3 Motors Akademia Messina', '10064');
  assert.equal(find(messina, clip('Offanengo - Messina I Highlights I 16^ giornata', '2026-12-28T08:00:00Z', lvf,
    'Watch the Match Highlights from Dragons Offanengo vs. Cosedil Akademia Messina, 12/27/2026')).size, 1);
  const padova = match('m2', '2026-12-20', 'superlega', 'PALLAVOLO PADOVA', '7646', 'VALSA GROUP MODENA', 'mo');
  assert.equal(find(padova, clip('Sonepar Padova vs. Valsa Group Modena - Superlega Credem Banca VBTV Match Highlights',
    '2026-12-21T09:00:00Z', men)).size, 1);
  const belluno = match('m3', '2026-12-20', 'a2m', 'YUASA BATTERY GROTTAZZOLINA', '11466', 'BELLUNO VOLLEY', 'bl');
  assert.equal(find(belluno, clip('Highlights A2 | 5a Andata | 20/12/2026: Yuasa Grottazzolina - Belluno Volley 3-1',
    '2026-12-21T09:00:00Z', men)).size, 1);
});

test('recognizes informal club titles only for their own recent match', () => {
  const club = { url: 'https://www.youtube.com/channel/UCpgjeLkLPwJw7x0o6suD3uw', competitions: [],
    teams: [{ competition: 'bm', id: 'casoria' }] };
  const match = { id: 'bm1', date: '2026-12-12', time: '18:00', competition: 'bm', home: 'VOLLEY CASORIA NA',
    away: 'OPPORTUNITY SHOP RIONETERRA NA', homeTeamId: 'casoria', awayTeamId: 'rione', result: { homeSets: 3, awaySets: 2 } };
  const clip = { id: 'abcdefghijk', channelId: `UC${'c'.repeat(22)}`, channelTitle: 'Volley Casoria', source: club,
    title: 'VOLLEY CASORIA - RIONE TERRA POZZUOLI 3-2 | Highlights | 9ª Giornata Pallavolo Serie B 26/27',
    publishedAt: '2026-12-14T09:00:00Z' };
  const count = (changes, item = match) =>
    associateYoutubeHighlights([item], [{ ...clip, ...changes }], '2026-12-28T10:00:00Z').size;
  assert.equal(count({}), 1);
  assert.equal(count({ title: clip.title.replace('3-2', '3-0') }), 0);
  assert.equal(count({ title: clip.title.replace('RIONE TERRA POZZUOLI', 'VOLLEY META') }), 0);
  assert.equal(count({ title: clip.title.replace('Serie B', 'Under 19') }), 0);
  assert.equal(count({ title: clip.title.replace('Serie B', 'Serie C') }), 0);
  assert.equal(count({ publishedAt: '2026-12-22T09:00:00Z' }), 0);
  assert.equal(count({ source: { ...club, teams: [{ competition: 'bm', id: 'other' }] } }), 0);
  assert.equal(count({ title: 'Highlights 12 dicembre Volley Casoria VS Rione Terra 🏐' }), 1);
  assert.equal(associateYoutubeHighlights([match, { ...match, id: 'bm2', date: '2026-12-10' }], [clip],
    '2026-12-28T10:00:00Z').size, 0);
});

test('applies verified corrections and splits a single unspaced hyphen', () => {
  const lvf = { url: 'https://www.youtube.com/@legavolleyfemminile', competitions: ['a1f', 'a2f'], teams: [] };
  const match = { id: 'a2', date: '2026-10-25', time: '17:00', competition: 'a2f', home: 'C.B.L. Costa Volpino',
    away: 'Panbiscò Leonessa Altamura', homeTeamId: 'cv', awayTeamId: 'al', result: { homeSets: 0, awaySets: 3 } };
  const clip = { id: '70ETajP7KDs', channelId: 'UCnQA-X8zl0Mwg0Aj2XYIipw', channelTitle: 'LVF', source: lvf,
    title: 'Roma - Altino I Highlights 5^ giornata LVF A2 Fineco I LVF 2026/2027', publishedAt: '2026-10-25T20:00:00Z',
    description: 'Watch the Match Highlights from C.B.L. Costa Volpino vs. Panbiscò Leonessa Altamura, 10/25/2026' };
  assert.equal(associateYoutubeHighlights([match], [clip], '2026-12-28T10:00:00Z').size, 1);
  const padova = { ...match, id: 'sl', competition: 'superlega', date: '2026-11-16', home: 'PALLAVOLO PADOVA',
    away: 'TINET PRATA DI PORDENONE', homeTeamId: '7646', awayTeamId: '11472', result: { homeSets: 3, awaySets: 0 } };
  const source = { url: 'https://www.youtube.com/user/PallavoloPadova', competitions: [], teams: [{ competition: 'superlega', id: '7646' }] };
  assert.equal(associateYoutubeHighlights([padova], [{ ...clip, id: 'abcdefghijk', channelId: `UC${'d'.repeat(22)}`, source,
    title: 'Pallavolo Padova-Tinet Prata di Pordenone 3-0 | Gli highlights della partita🤍🖤', description: '',
    publishedAt: '2026-11-17T10:00:00Z' }], '2026-12-28T10:00:00Z').size, 1);
});

test('recognizes narrative titles on the league channels', () => {
  const league = { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega', 'a2m', 'a3m'], teams: [] };
  const cup = (id, home, away, homeSets, awaySets, extra = {}) => ({ id, date: '2026-12-30', time: '20:30',
    competition: 'superlega', tournament: 'Coppa Italia SuperLega', home, away, homeTeamId: `${id}h`, awayTeamId: `${id}a`,
    result: { homeSets, awaySets }, ...extra });
  const matches = [
    cup('perugia', 'Sir Susa Scai Perugia', 'Vero Volley Monza', 3, 0),
    cup('lube', 'Cucine Lube Civitanova', 'Cisterna Volley', 3, 0),
    cup('trento', 'Itas Trentino', 'Rana Verona', 3, 1),
    cup('modena', 'Gas Sales Bluenergy Piacenza', 'Valsa Group Modena', 1, 3, { date: '2026-12-29' }),
    cup('campionato', 'ITAS TRENTINO TN', 'RANA VERONA', 3, 1, { tournament: undefined }),
  ];
  const find = (title, publishedAt = '2026-12-30T21:50:00Z', source = league) => [...associateYoutubeHighlights(matches, [{
    id: 'abcdefghijk', channelId: `UC${'b'.repeat(22)}`, channelTitle: 'Lega', title, description: '', publishedAt, source,
  }], '2026-12-31T10:00:00Z').keys()];
  assert.deepEqual(find('Trento supera Verona in rimonta e accede alla Final Four di Roma | Highlights Coppa Italia'), ['trento']);
  assert.deepEqual(find('La Lube non sbaglia: 3-0 a Cisterna e qualificazione alla Final Four | Highlights Coppa Italia'), ['lube']);
  assert.deepEqual(find('Perugia batte Monza in tre set e raggiunge la Final Four di Roma | Highlights Coppa Italia'), ['perugia']);
  assert.deepEqual(find('Modena firma il colpo a Piacenza: 3-1 e qualificazione alla Final Four | Highlights Coppa Italia'), ['modena']);
  assert.deepEqual(find('La Lube non sbaglia: 3-1 a Cisterna | Highlights Coppa Italia'), []);
  assert.deepEqual(find('Trento supera Verona in rimonta'), []);
  assert.deepEqual(find('Trento, Perugia e Modena alla Final Four | Highlights Coppa Italia'), []);
  assert.deepEqual(find('Perugia, Monza, Trento, Verona: tutti gli highlights di Coppa Italia'), []);
  assert.deepEqual(find('Trento supera Verona | Highlights Coppa Italia', '2027-01-04T10:00:00Z'), []);
});
