import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { koreanDate, dayIndex, nextAnniversary, nextMidnightDelay, pastOnThisDay, demoDayRecords } from '../src/archive-calendar.js';
import { uniqueEvidence, searchEvidence } from '../src/topic-data.js';
import { windowAlbums, albumForVideo, otherAlbum } from '../src/era-window-data.js';

test('KST midnight boundary and next update delay', () => {
  const before = new Date('2026-12-03T14:59:59Z');
  assert.equal(koreanDate(before), '2026-12-03');
  assert.equal(koreanDate(new Date('2026-12-03T15:00:00Z')), '2026-12-04');
  assert.equal(nextMidnightDelay(before), 1100);
});
test('invalid dates, leap-day and anniversary rollover', () => {
  assert.equal(dayIndex('2026-02-29'), null);
  assert.deepEqual(nextAnniversary('2026-06-13', 6, 13), { date: '2026-06-13', days: 0 });
  assert.deepEqual(nextAnniversary('2026-12-03', 6, 13), { date: '2027-06-13', days: 192 });
  assert.deepEqual(nextAnniversary('2026-03-01', 2, 29), { date: '2028-02-29', days: 730 });
});
test('one demo card cannot become evidence, search result or source count', () => {
  const demo = demoDayRecords('2026-12-03');
  assert.equal(demo.length, 1);
  assert.equal(uniqueEvidence(demo).length, 0);
  assert.equal(searchEvidence(demo, '').length, 0);
  assert.equal(pastOnThisDay(demo, '2026-12-03').length, 0);
});
test('same-day history excludes today, deduplicates and orders prior years', () => {
  const records = [
    { id: 'a', event_date: '2020-12-03' }, { id: 'a', event_date: '2020-12-03' },
    { id: 'b', event_date: '2025-12-03' }, { id: 'c', event_date: '2026-12-03' },
    { id: 'd', event_date: '2024-12-04' }, { id: 'e', event_date: '2026-02-29' },
  ];
  assert.deepEqual(pastOnThisDay(records, '2026-12-03').map(item => item.id), ['b', 'a']);
});
test('album mappings preserve catalog song IDs and shared album backgrounds', () => {
  const songs = JSON.parse(fs.readFileSync(new URL('../public/data/bts_song_catalog.json', import.meta.url))).songs;
  assert.equal(new Set(windowAlbums.map(album => album.id)).size, windowAlbums.length);
  for (const album of windowAlbums) for (const track of album.tracks) {
    assert.ok(songs.some(song => song.song_id === track.id));
    assert.match(track.videoId, /^[\w-]{11}$/);
    assert.equal(albumForVideo(track.videoId), album);
    assert.ok(fs.existsSync(new URL('../public' + album.background.image, import.meta.url)));
    assert.notEqual(otherAlbum(album.id, () => .999).id, album.id);
  }
  assert.equal(albumForVideo('unregistered'), undefined);
});

// Missing records and repeated IDs must not inflate search or source counts.
test('invalid records are excluded and duplicate IDs keep the last stored record', () => {
  const rows = [null, {}, {id:''}, {id:'a', title:'old'}, {id:'a', title:'new'}, {id:'demo', is_demo:true}];
  assert.deepEqual(uniqueEvidence(rows), [{id:'a', title:'new'}]);
  assert.deepEqual(searchEvidence(rows, '').map(item => item.id), ['a']);
});

test('song search distinguishes Butter from Butterfly, including Korean aliases', () => {
  const rows = [{id:'butter', title:'Butter'}, {id:'butterfly', title:'Butterfly'}];
  for (const query of ['Butter', '버터', 'Butter는?']) {
    assert.deepEqual(searchEvidence(rows, query).map(row => row.id), ['butter']);
  }
  assert.deepEqual(searchEvidence(rows, 'Butterfly').map(row => row.id), ['butterfly']);
});
