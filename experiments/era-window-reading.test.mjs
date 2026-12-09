import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveEraReading } from '../src/era-window-reading.js';
import { buildWindowCatalog, windowAlbums } from '../src/era-window-data.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/era-window-reading.json', import.meta.url)));
const archive = JSON.parse(fs.readFileSync(new URL('../public/data/bts_music.json', import.meta.url)));
const source = { label: 'Provided text', url: 'https://example.com/provided' };

test('all eight listening tracks have song-specific meaning summaries in both catalog modes', () => {
  for (const albums of [buildWindowCatalog(archive), buildWindowCatalog(null)]) {
    for (const curated of windowAlbums) {
      const album = albums.find(item => item.windowId === curated.id);
      for (const original of curated.tracks.filter(item => item.videoId)) {
        const track = album.tracks.find(item => item.videoId === original.videoId);
        assert.ok(track, original.title);
        const summary = resolveEraReading(data, album, track).summary;
        assert.equal(summary.scope, 'track');
        assert.equal(summary.summary_kind, 'lyrics-meaning');
      }
    }
  }
  const seven = archive.albums.find(item => item.id === '0fcf2223-0d9c-45cc-8eb2-f91293f282ea');
  assert.equal(resolveEraReading(data, seven).summary, null);
});

test('switching songs changes the interpretation and a missing song cannot inherit an album introduction', () => {
  const album = { id: 'c1df4acf-cd59-4b44-be2c-0b2df5de7c96' };
  const first = resolveEraReading(data, album, { catalogSongId: 'BTS-056' }).summary;
  const second = resolveEraReading(data, album, { id: 'BTS-057' }).summary;
  assert.notEqual(first.text, second.text);
  const next = resolveEraReading(data, album, { id: 'another-track' });
  assert.equal(next.summary, null);
  assert.equal(resolveEraReading(data, album).summary, null);
  assert.equal(resolveEraReading(data, { id: 'another-album' }, { id: 'BTS-154' }).summary, null);
  assert.equal(resolveEraReading(data, null, null).summary, null);
});

test('unknown music and the current unconnected lyrics remain empty', () => {
  assert.deepEqual(resolveEraReading(data, { id: 'unknown' }, { id: 'unknown' }), { summary: null, lyrics: null });
  for (const album of buildWindowCatalog(archive)) {
    for (const track of album.tracks) assert.equal(resolveEraReading(data, album, track).lyrics, null);
  }
});

test('lyrics require an exact album and song match plus display permission and attribution', () => {
  const fixture = { lyrics: { album: { track: { text: 'A user-provided test line', display_allowed: true, rights: 'Test author permission', source } } } };
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).lyrics.text, 'A user-provided test line');
  assert.equal(resolveEraReading(fixture, { id: 'other' }, { id: 'track' }).lyrics, null);
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'other' }).lyrics, null);
  fixture.lyrics.album.track.display_allowed = false;
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).lyrics, null);
  fixture.lyrics.album.track.display_allowed = true;
  delete fixture.lyrics.album.track.rights;
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).lyrics, null);
});

test('entries without a usable source are not presented as sourced reading material', () => {
  const fixture = { track_summaries: { album: { track: { summary_kind: 'lyrics-meaning', basis: 'lyrics', text: 'Example', source: { label: 'Invalid', url: 'javascript:alert(1)' } } } } };
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).summary, null);
  fixture.track_summaries.album.track.source = source;
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).summary.text, 'Example');
});

test('every saved song interpretation has a known ID, reading basis and a primary source', () => {
  const albumIds = new Set(archive.albums.map(album => album.id));
  for (const [albumId, entry] of Object.entries(data.album_summaries)) {
    assert.ok(albumIds.has(albumId));
    assert.equal(new URL(entry.source.url).hostname, 'ibighit.com');
  }
  for (const [albumId, entries] of Object.entries(data.track_summaries)) {
    const album = buildWindowCatalog(archive).find(item => item.id === albumId);
    for (const [trackId, entry] of Object.entries(entries)) {
      assert.ok(album.tracks.some(track => track.id === trackId || track.catalogSongId === trackId));
      assert.ok(['music.bugs.co.kr', 'www.melon.com'].includes(new URL(entry.source.url).hostname));
      assert.equal(entry.summary_kind, 'lyrics-meaning');
      assert.ok(['lyrics', 'official-track-notes'].includes(entry.basis));
    }
  }
});

test('legacy genre summaries and entries with an unknown basis cannot be shown as lyrics interpretations', () => {
  const fixture = { track_summaries: { album: { track: { text: 'Old album or genre introduction', source } } }, album_summaries: { album: { text: 'Album context', source } } };
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).summary, null);
  Object.assign(fixture.track_summaries.album.track, { summary_kind: 'lyrics-meaning', basis: 'unknown' });
  assert.equal(resolveEraReading(fixture, { id: 'album' }, { id: 'track' }).summary, null);
});
