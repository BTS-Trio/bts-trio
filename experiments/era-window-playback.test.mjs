import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultListeningTrack, playbackError } from '../src/era-window-playback.js';
import { buildWindowCatalog } from '../src/era-window-data.js';
import { resolveEraReading } from '../src/era-window-reading.js';
import fs from 'node:fs';

test('album entry chooses a connected song without changing track order', () => {
  const tracks = [{ id: 'intro' }, { id: 'run', videoId: 'wKysONrSmew' }];
  assert.equal(defaultListeningTrack(tracks), tracks[1]);
  assert.equal(tracks[0].id, 'intro');
  assert.equal(defaultListeningTrack([tracks[0]]), tracks[0]);
  assert.equal(defaultListeningTrack([]), undefined);
  assert.equal(defaultListeningTrack(tracks, 'run'), tracks[1]);
  assert.equal(defaultListeningTrack([{ id: 'archive-id', catalogSongId: 'preferred', videoId: 'example' }], 'preferred').id, 'archive-id');
});

test('YouTube restrictions, private videos and identity failures have distinct reasons', () => {
  assert.match(playbackError(150), /외부 사이트 재생.*150/);
  assert.match(playbackError(100), /삭제.*비공개/);
  assert.match(playbackError(153), /사이트 정보/);
  assert.match(playbackError(999), /플레이어 오류/);
});

test('five reviewed lists retain eight video and summary identities without inventing media', () => {
  const albums = buildWindowCatalog(null);
  assert.deepEqual(albums.map(album => album.tracks.length), [9, 9, 20, 8, 2]);
  const reading = JSON.parse(fs.readFileSync(new URL('../public/data/era-window-reading.json', import.meta.url)));
  assert.equal(albums.flatMap(album => album.tracks).filter(track => track.videoId).length, 8);
  for (const album of albums) {
    assert.equal(new Set(album.tracks.map(track => track.id)).size, album.tracks.length);
    assert.match(album.tracklistSource, /^https:\/\//);
    for (const track of album.tracks) {
      assert.equal(Boolean(resolveEraReading(reading, album, track).summary), Boolean(track.videoId));
    }
  }
  const butter = albums.find(album => album.windowId === 'butter');
  assert.equal(butter.tracks.some(track => /Permission to Dance/.test(track.title)), false);
  const youth = albums.find(album => album.windowId === 'hwayangyeonhwa-pt2');
  assert.equal(defaultListeningTrack(youth.tracks, youth.preferredTrackId).title, 'Butterfly');
});
