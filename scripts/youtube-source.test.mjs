import assert from 'node:assert/strict';
import { test } from 'node:test';
import { associateYoutubeVideos, fetchYoutubeVideos } from './youtube-source.mjs';
import { currentYoutubeVideo, isYoutubeLive, isYoutubeVideo } from '../src/youtube-streams.ts';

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
  assert.deepEqual([...result], [[fixture.id, { id: video.id, checkedAt }]]);
});

test('does not associate ambiguous fixtures, team names, channels, dates, competitions or completed videos', () => {
  assert.equal(associateYoutubeVideos([fixture, { ...fixture, id: 'duplicate' }], [video], checkedAt).size, 0);
  assert.equal(associateYoutubeVideos([fixture], [video, { ...video, id: 'otherVideo1' }], checkedAt).size, 0);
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
  assert.equal(associateYoutubeVideos([match], [stream], checkedAt).get('m')?.id, stream.id);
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

test('hides expired links and live status, and rejects malformed video identifiers', () => {
  const link = { id: video.id, checkedAt };
  const time = Date.parse(checkedAt);
  assert.equal(isYoutubeVideo({ ...link, id: 'x&redirect=bad' }), false);
  assert.deepEqual(currentYoutubeVideo(link, time + 23 * 3600000), link);
  assert.equal(currentYoutubeVideo(link, time + 25 * 3600000), undefined);
  const status = { checkedAt, ids: new Set([video.id]) };
  assert.equal(isYoutubeLive(link, status, time + 120000), true);
  assert.equal(isYoutubeLive(link, status, time + 301000), false);
  assert.equal(isYoutubeLive(link, status, time - 1), false);
});
