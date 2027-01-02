import assert from 'node:assert/strict';
import { test } from 'node:test';
import { associateYoutubeVideos, fetchSpikeVideos, fetchYoutubeVideos } from './youtube-source.mjs';
import { currentYoutubeVideo, isYoutubeLive, isYoutubeVideo, readYoutubeUpcoming, youtubeCountdown } from '../src/youtube-streams.ts';

const checkedAt = '2026-12-27T00:30:00Z';
const fixture = {
  id: 'lvf-a1f-3108', date: '2026-12-27', time: '17:00', competition: 'a1f',
  home: 'Megabox Ond. Savio Vallefoglia', away: 'Banca Valsabbina Millenium Brescia',
  homeTeamId: '9005', awayTeamId: '11467',
};
const video = {
  id: '3YPM8SOGRtk',
  snippet: {
    channelId: 'UCnQA-X8zl0Mwg0Aj2XYIipw',
    title: 'LIVE Vallefoglia - Brescia | 16^ Round, Serie A1 Fineco | Lega Volley Femminile 2026/27',
    liveBroadcastContent: 'upcoming',
  },
  liveStreamingDetails: { scheduledStartTime: '2026-12-27T15:45:00Z' },
};

test('associates the official upcoming video with the correct fixture, not the reverse match', () => {
  const reverse = { ...fixture, id: 'reverse', date: '2026-10-16', home: fixture.away, away: fixture.home,
    homeTeamId: fixture.awayTeamId, awayTeamId: fixture.homeTeamId };
  const result = associateYoutubeVideos([fixture, reverse], [video], checkedAt);
  assert.deepEqual([...result], [[fixture.id, [{ id: video.id, channelId: video.snippet.channelId,
    source: 'league', checkedAt, scheduledAt: '2026-12-27T15:45:00Z' }]]]);
});

test('marks a stream unavailable in Italy when the API reports a regional restriction', () => {
  for (const regionRestriction of [{ blocked: ['IT'] }, { allowed: ['FR'] }]) {
    const restricted = { ...video, contentDetails: { regionRestriction } };
    assert.equal(associateYoutubeVideos([fixture], [restricted], checkedAt).get(fixture.id)?.[0].unavailableInItaly, true);
  }
  const allowed = { ...video, contentDetails: { regionRestriction: { allowed: ['IT', 'FR'] } } };
  assert.equal(associateYoutubeVideos([fixture], [allowed], checkedAt).get(fixture.id)?.[0].unavailableInItaly, undefined);
});

test('does not associate ambiguous fixtures, team names, channels, dates, competitions or completed videos', () => {
  assert.equal(associateYoutubeVideos([fixture, { ...fixture, id: 'duplicate' }], [video], checkedAt).size, 0);
  assert.deepEqual(associateYoutubeVideos([fixture], [video, { ...video, id: 'otherVideo1' }], checkedAt)
    .get(fixture.id).map(item => item.id), [video.id, 'otherVideo1']);
  const similar = { ...fixture, id: 'similar', date: '2026-12-28', home: 'Volley Vallefoglia', homeTeamId: 'other' };
  assert.equal(associateYoutubeVideos([fixture, similar], [video], checkedAt).size, 0);
  for (const change of [
    { snippet: { ...video.snippet, channelId: 'UCincorrect' } },
    { snippet: { ...video.snippet, title: video.snippet.title.replace('A1', 'A2') } },
    { snippet: { ...video.snippet, title: 'LIVE Vallefoglia - Brescia | Coppa Italia A1' } },
    { snippet: { ...video.snippet, liveBroadcastContent: 'none' } },
    { liveStreamingDetails: { scheduledStartTime: '2026-10-16T15:45:00Z' } },
  ]) assert.equal(associateYoutubeVideos([fixture], [{ ...video, ...change }], checkedAt).size, 0);
});

test('associates a match from the official mens channel', () => {
  const match = { id: 'm', date: '2026-12-27', time: '18:00', competition: 'a3m',
    home: 'BCC Tecbus Castellana Grotte', away: 'Green Volley Galatone', homeTeamId: '1', awayTeamId: '2' };
  const stream = { id: 'JKluTjQntOs', snippet: { channelId: 'UCCvANrN21QfwbC10bYxAz1A',
    title: 'BCC Tecbus Castellana Grotte - Green Volley Galatone | 11A | A3', liveBroadcastContent: 'live' },
    liveStreamingDetails: { scheduledStartTime: '2026-12-27T17:00:00Z' } };
  assert.equal(associateYoutubeVideos([match], [stream], checkedAt).get('m')?.[0].id, stream.id);
});

test('associates league video titles with abbreviated FIPAV team names and female league fixtures', () => {
  const fixtures = [
    { id: 'm1', date: '2026-12-27', time: '19:00', competition: 'a3m',
      home: 'BCC TECBUS CASTELLANAGROTTE BA', away: 'GREEN VOLLEY GALATONE LE', homeTeamId: '10546', awayTeamId: '10753' },
    { id: 'm2', date: '2026-12-27', time: '16:00', competition: 'a3m',
      home: 'SAV TREBASELEGHE', away: 'PERSONALTIME SDONÀ DI PIAVE VE', homeTeamId: '10751', awayTeamId: '8667' },
    { id: 'm3', date: '2026-12-27', time: '18:00', competition: 'a3m',
      home: 'ERMGROUP ALTOTEV. SGIUSTINO PG', away: 'KERAKOLL SASSUOLO MO', homeTeamId: '10195', awayTeamId: '11482' },
    { id: 'm4', date: '2026-12-27', time: '18:00', competition: 'a3m',
      home: 'MONGE GERBAUDO SAVIGLIANO CN', away: "PVL BP TERMOSANITARI CIRIE' TO", homeTeamId: '10158', awayTeamId: '11479' },
    { id: 'f1', date: '2026-12-27', time: '17:00', competition: 'a2f',
      home: 'Sigel Seap Marsala Volley', away: 'Cosedil F3 Motors Akademia Messina', homeTeamId: '10939', awayTeamId: '10064' },
    { id: 'f2', date: '2026-12-27', time: '17:00', competition: 'a2f',
      home: 'Erreci Busto Arsizio', away: 'Wash4Green Monviso Volley', homeTeamId: '8632', awayTeamId: '11464' },
  ];
  const titles = [
    ['JKluTjQntOs', 'BCC Tecbus Castellana Grotte - Green Volley Galatone | 11A | A3', '2026-12-27T18:00:00Z'],
    ['S7KgnUrrDBc', 'Sav Trebaseleghe - Personal Time San Donà di Piave | 11A | A3', '2026-12-27T15:00:00Z'],
    ['Fr2NBR5YiU0', 'ErmGroup Altotevere - Kerakoll Sassuolo | 11A | A3', '2026-12-27T17:00:00Z'],
    ['00tkgzZpDoQ', 'Monge Gerbaudo Savigliano - BP Termosanitari Ciriè | 11A | A3', '2026-12-27T17:00:00Z'],
    ['QDbs_QtCeyw', 'LIVE Marsala - Messina | 16^ Round, Serie A2 Fineco | Lega Volley Femminile 2026/27', '2026-12-27T15:45:00Z'],
    ['1gjZOm9Xp7s', 'LIVE Busto Arsizio - Monviso | 16^ Round, Serie A2 Fineco | Lega Volley Femminile 2026/27', '2026-12-27T15:45:00Z'],
  ];
  const videos = titles.map(([id, title, scheduledStartTime], index) => ({
    id, snippet: { channelId: index < 4 ? 'UCCvANrN21QfwbC10bYxAz1A' : 'UCnQA-X8zl0Mwg0Aj2XYIipw',
      title, liveBroadcastContent: 'upcoming' },
    liveStreamingDetails: { scheduledStartTime },
  }));
  const result = associateYoutubeVideos(fixtures, videos, checkedAt);
  assert.deepEqual(fixtures.map(match => result.get(match.id)?.[0].id), titles.map(([id]) => id));
});

test('uses the official video description to resolve a shortened team name', () => {
  const match = { id: 'trento-padova', date: '2026-12-27', time: '17:00', competition: 'a2f',
    home: 'Itas Trentino', away: 'Nuvolì Altafratte Padova', homeTeamId: '10537', awayTeamId: '10673' };
  const stream = { ...video, id: 'WOxgCnHxpNo', snippet: { ...video.snippet,
    title: 'LIVE Trento - Padova | 16^ Round, Serie A2 Fineco | Lega Volley Femminile 2026/27',
    description: "Watch LIVE Serie A2 Fineco\nItas Trentino — Nuvoli' Altafratte Padova\n16^ Round" } };
  assert.equal(associateYoutubeVideos([match], [stream], checkedAt).get(match.id)?.[0].id, stream.id);
  const wrong = { ...stream, snippet: { ...stream.snippet, title: stream.snippet.title.replace('Padova', 'Brescia') } };
  const other = { ...match, id: 'other', away: 'Brescia', awayTeamId: 'another' };
  assert.equal(associateYoutubeVideos([match, other], [wrong], checkedAt).size, 0);
});

test('discovery uses the API key as a header and reports upstream failures', async () => {
  const paths = [];
  const fetchImpl = async (url, options) => {
    assert.equal(options.headers['X-Goog-Api-Key'], 'test-key');
    assert.equal(url.searchParams.has('key'), false);
    paths.push(url.pathname);
    return Response.json({ items: [] });
  };
  assert.deepEqual(await fetchYoutubeVideos('test-key', fetchImpl), []);
  assert.equal(paths.filter(path => path.endsWith('/search')).length, 4);
  await assert.rejects(fetchYoutubeVideos('', fetchImpl), /non configurata/);
  await assert.rejects(fetchYoutubeVideos('test-key', async () => new Response('', { status: 403 })), /HTTP 403/);
});

test('discovers and associates upcoming streams on later pages and in future weeks', async () => {
  const first = { ...fixture, id: 'next-week', date: '2027-01-03' };
  const second = { ...fixture, id: 'following-week', date: '2027-01-10' };
  const streams = [first, second].map((match, index) => ({
    ...video, id: index ? 'futureVid02' : 'futureVid01',
    liveStreamingDetails: { scheduledStartTime: `${match.date}T15:45:00Z` },
  }));
  const fetchImpl = async url => {
    if (url.pathname.endsWith('/search')) {
      if (url.searchParams.get('channelId') !== video.snippet.channelId ||
          url.searchParams.get('eventType') !== 'upcoming') return Response.json({ items: [] });
      const next = url.searchParams.has('pageToken');
      return Response.json({
        items: [{ id: { videoId: streams[next ? 1 : 0].id }, snippet: { channelId: video.snippet.channelId } }],
        ...(!next && { nextPageToken: 'next' }),
      });
    }
    return Response.json({ items: streams });
  };
  const found = await fetchYoutubeVideos('test-key', fetchImpl);
  const matches = associateYoutubeVideos([first, second], found, checkedAt);
  assert.equal(matches.get(first.id)?.[0].id, streams[0].id);
  assert.equal(matches.get(second.id)?.[0].scheduledAt, '2027-01-10T15:45:00Z');
});

test('finds Serie B live streams on the three Spike channels and associates a verified fixture', async () => {
  const channelIds = ['a', 'b', 'c'].map(letter => `UC${letter.repeat(22)}`);
  const fixture = { id: 'b-match', date: '2026-12-19', time: '18:30', competition: 'bm',
    home: "CITTA'DI CASTELLO PALLAVOLO PG", away: 'NOVAVOLLEY LORETO 2014 AN',
    homeTeamId: '11586', awayTeamId: '8215' };
  const stream = { id: 'Mf4-e1EtKQ8', snippet: { channelId: channelIds[2],
    title: 'Città di Castello vs Loreto | Serie B Girone E', liveBroadcastContent: 'live' },
    liveStreamingDetails: { scheduledStartTime: '2026-12-19T17:30:00Z' } };
  const handles = ['SpikeVolley_TV', 'SpikeVolley_TV1', 'SpikeVolley_TV2'];
  const fetchImpl = async url => {
    if (url.pathname.endsWith('/channels')) {
      return Response.json({ items: [{ id: channelIds[handles.indexOf(url.searchParams.get('forHandle'))] }] });
    }
    if (url.pathname.endsWith('/search')) {
      const selected = url.searchParams.get('channelId') === channelIds[2] && url.searchParams.get('eventType') === 'live';
      return Response.json({ items: selected ? [{ id: { videoId: stream.id }, snippet: { channelId: channelIds[2] } }] : [] });
    }
    return Response.json({ items: [stream] });
  };
  const data = await fetchSpikeVideos('test-key', fetchImpl);
  assert.equal(data.channels.length, 3);
  const result = associateYoutubeVideos([fixture], data.videos, checkedAt, data.channels);
  assert.equal(result.get('b-match')?.[0].id, stream.id);
  assert.equal(result.get('b-match')?.[0].source, 'spike');
});

test('hides expired links and live status, and rejects malformed video identifiers', () => {
  const link = { id: video.id, checkedAt };
  const time = Date.parse(checkedAt);
  assert.equal(isYoutubeVideo({ ...link, id: 'x&redirect=bad' }), false);
  assert.deepEqual(currentYoutubeVideo(link, time + 23 * 3600000), link);
  assert.equal(currentYoutubeVideo(link, time + 25 * 3600000), undefined);
  const status = { checkedAt, ids: new Set([video.id]) };
  assert.equal(isYoutubeLive(link, status, time + 120000), true);
  assert.equal(isYoutubeLive(link, status, time + 301000), false);
  assert.equal(isYoutubeLive(link, status, time - 1000), true);
  assert.equal(isYoutubeLive(link, status, time - 15001), false);
});

test('counts down to the video start rather than the match start and stops at zero', () => {
  const link = { id: video.id, checkedAt, scheduledAt: video.liveStreamingDetails.scheduledStartTime };
  assert.equal(youtubeCountdown(link, undefined, Date.parse('2026-12-27T00:45:00Z'), fixture), 'Live tra 15 ore');
  assert.equal(youtubeCountdown(link, undefined, Date.parse('2026-12-27T14:43:00Z'), fixture), 'Live tra 1 ora e 2 minuti');
  assert.equal(youtubeCountdown(link, undefined, Date.parse('2026-12-27T15:44:30Z'), fixture), 'Live tra 1 minuto');
  assert.equal(youtubeCountdown(link, undefined, Date.parse('2026-12-27T15:45:00Z'), fixture), undefined);
  assert.equal(youtubeCountdown({ ...link, scheduledAt: undefined }, undefined, Date.parse(checkedAt), fixture), undefined);
});

test('uses fresh rescheduling, suppresses ended or live streams, and rejects inconsistent dates', () => {
  const link = { id: video.id, checkedAt, scheduledAt: video.liveStreamingDetails.scheduledStartTime };
  const now = Date.parse('2026-12-27T14:45:00Z');
  const status = { checkedAt: new Date(now).toISOString(), ids: new Set(),
    upcoming: new Map([[video.id, '2026-12-27T16:00:00Z']]) };
  assert.equal(youtubeCountdown(link, status, now, fixture), 'Live tra 1 ora e 15 minuti');
  assert.equal(youtubeCountdown(link, { ...status, ids: new Set([video.id]) }, now, fixture), undefined);
  assert.equal(youtubeCountdown(link, { ...status, upcoming: new Map() }, now, fixture), undefined);
  assert.equal(youtubeCountdown(link, { ...status, upcoming: new Map([[video.id, '2026-12-28T16:00:00Z']]) }, now, fixture), undefined);
  assert.equal(youtubeCountdown(link, { ...status, checkedAt: checkedAt }, now, fixture), 'Live tra 1 ora');
  assert.throws(() => readYoutubeUpcoming([{ id: video.id, scheduledAt: 'domani' }]), /non valida/);
  assert.deepEqual([...readYoutubeUpcoming([{ id: video.id, scheduledAt: link.scheduledAt }])], [[video.id, link.scheduledAt]]);
});
