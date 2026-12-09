import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { albumForVideo, buildWindowCatalog, listeningAlbums, windowAlbums } from '../src/era-window-data.js';
import { albumLandscapes } from '../src/era-window-landscapes.js';
import { mergeRegisteredTracks, sortAlbums, sortTracks } from '../src/music-catalog.js';

const archive = JSON.parse(fs.readFileSync(new URL('../public/data/bts_music.json', import.meta.url)));

test('the entire shared archive is exposed once without altering collection data', () => {
  const before = JSON.stringify(archive);
  const albums = buildWindowCatalog(archive);
  const archiveIds = new Set(archive.albums.map(album => album.id));
  assert.equal(albums.filter(album => archiveIds.has(album.id)).length, archive.albums.length);
  assert.equal(new Set(albums.map(album => album.id)).size, albums.length);
  assert.equal(albums.reduce((sum, album) => sum + album.archiveTrackCount, 0), archive.track_count);
  assert.equal(JSON.stringify(archive), before);
  for (const album of albums.filter(item => !archiveIds.has(item.id))) {
    assert.ok(albumLandscapes.some(scene => scene.id === album.id));
    assert.equal(album.officialSource, false);
    assert.equal(album.archiveTrackCount, 0);
    assert.deepEqual(album.tracks, []);
  }
});

test('official media are attached only to reviewed release-group IDs', () => {
  const albums = buildWindowCatalog(archive);
  const videos = albums.flatMap(album => album.tracks.filter(track => track.videoId));
  for (const track of windowAlbums.flatMap(album => album.tracks).filter(track => track.videoId)) {
    assert.ok(videos.some(video => video.videoId === track.videoId));
  }
  for (const album of albums.filter(item => item.windowId)) assert.ok(album.hasCustomBackground);
  for (const scene of albumLandscapes) {
    const matches = albums.filter(album => album.background.image === scene.background.image);
    assert.equal(matches.length, 1, scene.title);
    assert.equal(matches[0].hasCustomBackground, true);
    const image = fs.readFileSync(new URL('../public' + scene.background.image, import.meta.url));
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', scene.fileName);
  }
  const remix = albums.find(album => album.id === '0a2eb4c9-2bf1-496f-b74d-ff5684373978');
  assert.ok(remix);
  assert.equal(remix.officialSource, false);
  assert.equal(remix.tracks.some(track => track.videoId), false);
  const golden = albums.find(album => album.title === 'GOLDEN');
  assert.equal(golden.tracks.find(track => track.title === 'Standing Next to You').videoId, 'UNo0TG9LwwI');
  const live = albums.find(album => album.title === 'PERMISSION TO DANCE ON STAGE - LIVE');
  assert.ok(live.tracks.every(track => !track.videoId));
  const japanese = albums.find(album => album.title === 'BTS, THE BEST');
  assert.ok(japanese.tracks.every(track => !track.videoId));
});

test('official display dates retain the original archive date and flag disagreement', () => {
  const albums = buildWindowCatalog(archive);
  const her = albums.find(album => album.windowId === 'love_yourself-her');
  const source = archive.albums.find(album => album.id === her.id);
  assert.equal(her.releaseDate, '2017-09-18');
  assert.equal(her.archiveReleaseDate, source.first_release_date);
  assert.equal(her.dateDiscrepancy, her.releaseDate !== source.first_release_date);
  assert.equal(sortAlbums(albums).findIndex(album => album.id === her.id), albums.findIndex(album => album.id === her.id));
});

test('chronology handles partial dates, missing dates and reverse order without mutating inputs', () => {
  const source = [{ title: 'unknown' }, { title: 'day', first_release_date: '2020-02-21' }, { title: 'year', first_release_date: '2013' }, { title: 'month', first_release_date: '2015-11' }];
  assert.deepEqual(sortAlbums(source).map(item => item.title), ['year', 'month', 'day', 'unknown']);
  assert.deepEqual(sortAlbums(source, 'newest').map(item => item.title), ['day', 'month', 'year', 'unknown']);
  assert.equal(source[0].title, 'unknown');
});

test('disc and track ordering handles numeric positions and vinyl sides', () => {
  const rows = [{ disc: 2, number: '1' }, { disc: 1, number: '10' }, { disc: 1, number: '2' }];
  assert.deepEqual(sortTracks(rows).map(item => `${item.disc}-${item.number}`), ['1-2', '1-10', '2-1']);
  assert.deepEqual(sortTracks([{ number: 'B1' }, { number: 'A10' }, { number: 'A2' }]).map(item => item.number), ['A2', 'A10', 'B1']);
});

test('joining known tracks preserves collected identities and does not invent remix media', () => {
  const tracks = mergeRegisteredTracks([{ id: 'collected', title: 'Intro : Serendipity', disc: 1, number: '1' }, { id: 'remix', title: 'DNA (Remix)', number: '2' }],
    [{ id: 'catalog', title: 'Intro: Serendipity', videoId: 'BEMaH9Sm3lQ' }]);
  assert.equal(tracks.length, 2);
  assert.equal(tracks[0].id, 'collected');
  assert.equal(tracks[0].catalogSongId, 'catalog');
  assert.equal(tracks[1].videoId, undefined);
});

test('unavailable archives retain the existing five listening albums', () => {
  const fallback = buildWindowCatalog(null);
  assert.equal(fallback.length, 5);
  assert.ok(fallback.every(album => album.officialSource && album.hasCustomBackground));
  assert.equal(fallback[0].tracks.length, 9);
  assert.deepEqual(fallback[0].tracks.slice(1, 3).map(track => track.title), ['RUN', 'Butterfly']);
});

test('an absent media ID cannot select an unlinked catalog track', () => {
  const albums = buildWindowCatalog(archive);
  assert.equal(albumForVideo(undefined, albums), undefined);
  assert.equal(albumForVideo('', albums), undefined);
});

test('collected identities retain reviewed alternate video metadata', () => {
  const tracks = mergeRegisteredTracks([{ id: 'collected-run', title: 'RUN', number: '2' }],
    [{ id: 'BTS-056', title: 'RUN', videoId: 'wKysONrSmew', alternateVideoId: 'LYUCYSszl7w', alternateChannel: 'BTS - Topic' }]);
  assert.equal(tracks[0].id, 'collected-run');
  assert.equal(tracks[0].alternateVideoId, 'LYUCYSszl7w');
  assert.equal(tracks[0].alternateChannel, 'BTS - Topic');
});

test('adding a track list never marks unconnected songs as official videos', () => {
  const tracks = mergeRegisteredTracks([{ id: 'collected', title: 'Intro', number: '1' }],
    [{ id: 'local', title: 'Intro', number: '1' }, { id: 'another', title: 'Another', number: '2' }]);
  assert.equal(tracks.length, 2);
  assert.ok(tracks.every(track => !track.videoId && !track.mediaSource));
});

test('BE keeps eight tracks when the archive supplies Korean title aliases', () => {
  const album = windowAlbums.find(item => item.id === 'be');
  const nameByNumber = { 2: '내 방을 여행하는 법', 5: '잠시', 6: '병' };
  const tracks = Object.entries(nameByNumber).map(([number, title]) => ({ id: 'known-' + number, title, disc: 1, number }));
  const result = buildWindowCatalog({ albums: [{ id: album.musicBrainzId, title: 'BE', tracks }] })[0];
  assert.equal(result.tracks.length, 8);
  assert.deepEqual(result.tracks.map(track => Number(track.number)), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(result.tracks.filter(track => track.id.startsWith('known-')).map(track => track.title), Object.values(nameByNumber));
  assert.equal(result.tracks[7].videoId, 'gdZLi9oWNZg');
});

test('ERA WINDOW excludes remix and backing tracks and retains original and featuring tracks', () => {
  const titles = ['Song', 'Song (Feat. Artist)', 'Song (Dance Mix)', 'Song (Lofi Remix)', 'Song (Instrumental)', 'Song (MR)', 'Song (반주)', 'Song (Karaoke)'];
  const mixed = { title: 'Mixed album', tracks: titles.map(title => ({ title })) };
  const [filtered, original] = listeningAlbums([mixed, { title: 'Song (Instrumental)', tracks: [] },
    { title: 'Remix single', tracks: [{ title: 'Song (Remix)' }] }, { title: 'Uncollected album', tracks: [] }]);
  assert.deepEqual(filtered.tracks.map(track => track.title), titles.slice(0, 2));
  assert.equal(original.title, 'Uncollected album');
  assert.equal(listeningAlbums([mixed]).length, 1);
  assert.equal(mixed.tracks.length, titles.length);
  const butter = listeningAlbums(buildWindowCatalog(null)).find(album => album.windowId === 'butter');
  assert.deepEqual(butter.tracks.map(track => track.title), ['Butter']);
});
