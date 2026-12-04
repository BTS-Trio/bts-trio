import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveEraReading } from '../src/era-window-reading.js';
import { buildWindowCatalog, windowAlbums } from '../src/era-window-data.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/era-window-reading.json', import.meta.url)));
const archive = JSON.parse(fs.readFileSync(new URL('../public/data/bts_music.json', import.meta.url)));
const source = { label: 'Provided text', url: 'https://example.com/provided' };

test('saved introductions resolve for both the complete archive and fallback albums', () => {
  for (const albums of [buildWindowCatalog(archive), buildWindowCatalog(null)]) {
    for (const curated of windowAlbums) {
      const album = albums.find(item => item.windowId === curated.id);
      assert.ok(resolveEraReading(data, album, album.tracks[0]).summary);
    }
  }
  const seven = archive.albums.find(item => item.id === '0fcf2223-0d9c-45cc-8eb2-f91293f282ea');
  assert.equal(resolveEraReading(data, seven).summary.scope, 'album');
});

test('switching songs drops the previous song summary and labels the album fallback', () => {
  const album = { id: '7917fe48-906d-464f-9909-0e4d18d59192' };
  assert.equal(resolveEraReading(data, album, { catalogSongId: 'BTS-154' }).summary.scope, 'track');
  const next = resolveEraReading(data, album, { id: 'another-track' });
  assert.equal(next.summary.scope, 'album');
  assert.equal(next.summary.text, data.album_summaries[album.id].text);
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
  const fixture = { album_summaries: { album: { text: 'Example', source: { label: 'Invalid', url: 'javascript:alert(1)' } } } };
  assert.equal(resolveEraReading(fixture, { id: 'album' }).summary, null);
});

test('every saved entry points to a known album and an official introduction', () => {
  const albumIds = new Set(archive.albums.map(album => album.id));
  for (const [albumId, entry] of Object.entries(data.album_summaries)) {
    assert.ok(albumIds.has(albumId));
    assert.equal(new URL(entry.source.url).hostname, 'ibighit.com');
  }
  for (const [albumId, entries] of Object.entries(data.track_summaries)) {
    const album = buildWindowCatalog(archive).find(item => item.id === albumId);
    for (const [trackId, entry] of Object.entries(entries)) {
      assert.ok(album.tracks.some(track => track.id === trackId || track.catalogSongId === trackId));
      assert.equal(new URL(entry.source.url).hostname, 'ibighit.com');
    }
  }
});
