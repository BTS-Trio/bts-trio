// Album keys reuse the official discography slugs; track IDs reuse bts_song_catalog.json.
// Presentation metadata is separate from RAG evidence and never enters its statistics.
import { mergeRegisteredTracks, sortAlbums, sortTracks, validAlbumId } from './music-catalog.js';
import { withReviewedTracklist } from './era-window-tracklists.js';
import { withAlbumLandscapes } from './era-window-landscapes.js';
const official = 'https://ibighit.com/ko/bts/discography/detail/';
export const windowAlbums = [
  { id: 'hwayangyeonhwa-pt2', title: '화양연화 pt.2', releaseDate: '2015-11-30', eraId: 'youth', era: '화양연화',
    preferredTrackId: 'BTS-057',
    musicBrainzId: 'c1df4acf-cd59-4b44-be2c-0b2df5de7c96',
    cover: '/era-window/covers/hwayangyeonhwa-pt2.jpg',
    palette: ['#b0e4f4', '#ecedef', '#46788b'], accent: '#a9e1ec', glow: '#438a9f',
    background: { theme: 'youth', image: '/era-window/landscapes/hwayangyeonhwa-pt2.webp', description: '하늘색 호수와 흰 구름, 푸른 나비가 머무는 밝은 풍경', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-056', title: 'RUN', disc: 1, number: '2', videoId: 'wKysONrSmew', alternateVideoId: 'LYUCYSszl7w', alternateChannel: 'BTS - Topic · 공식 음원' },
      { id: 'BTS-057', title: 'Butterfly', disc: 1, number: '3', videoId: 'Z4o7-6cFUF8', channel: 'BTS - Topic · 공식 음원' }],
    sourceUrl: official + 'hwayangyeonhwa-pt2' },
  { id: 'love_yourself-her', title: 'LOVE YOURSELF 承 Her', releaseDate: '2017-09-18', eraId: 'love', era: 'LOVE YOURSELF',
    musicBrainzId: 'ee28c781-09a9-419b-9db5-f3ddf8fe8adb',
    cover: '/era-window/covers/love_yourself-her.jpg',
    palette: ['#f4f7fc', '#9bc5df', '#b7a6cc', '#edb8ca', '#f3cbb6'], accent: '#e7c4df', glow: '#947494',
    background: { theme: 'love', image: '/era-window/landscapes/love_yourself-her.webp', description: '흰 꽃과 분홍·라벤더빛 하늘이 펼쳐지는 환한 들판', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-087', title: 'Intro: Serendipity', disc: 1, number: '1', videoId: 'BEMaH9Sm3lQ' },
      { id: 'BTS-088', title: 'DNA', disc: 1, number: '2', videoId: 'MBdVXkSdhwU' }],
    sourceUrl: official + 'love_yourself-her' },
  { id: 'map_of_the_soul-7', title: 'MAP OF THE SOUL : 7', releaseDate: '2020-02-21', eraId: 'soul', era: 'MAP OF THE SOUL',
    musicBrainzId: '728f288b-eb1c-4ce1-98a1-d4124c897aaf',
    cover: '/era-window/covers/map_of_the_soul-7.jpg',
    palette: ['#ffffff', '#24538b', '#49abc7', '#f4cf45'], accent: '#9bc9ed', glow: '#3469aa',
    background: { theme: 'soul', image: '/era-window/landscapes/map_of_the_soul-7.webp', description: '겹겹의 푸른 호수와 흰 설산, 노란 햇살이 닿은 능선', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-135', title: 'Black Swan', disc: 1, number: '7', videoId: '0lapF4DQPKQ' },
      { id: 'BTS-140', title: 'ON', disc: 1, number: '11', videoId: 'gwMa6gpoE9I', alternateVideoId: 'mPVDGOVjRQ0', alternateChannel: 'HYBE LABELS' }],
    sourceUrl: official + 'map_of_the_soul-7' },
  // Keep the two existing daily recommendations usable without changing their behavior.
  { id: 'be', title: 'BE', releaseDate: '2020-11-20', eraId: 'proof', era: 'BE/Proof',
    preferredTrackId: 'BTS-154',
    musicBrainzId: '7917fe48-906d-464f-9909-0e4d18d59192',
    cover: '/era-window/covers/be.jpg',
    palette: ['#fafafa', '#c5c5c5', '#242424'], accent: '#dedee4', glow: '#71717e',
    background: { theme: 'be', image: '/era-window/landscapes/be.webp', description: '흰 안개와 은빛 수면 너머 검은 소나무가 보이는 고요한 흑백 풍경', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-154', title: 'Dynamite', disc: 1, number: '8', videoId: 'gdZLi9oWNZg' }], sourceUrl: official + 'be' },
  { id: 'butter', title: 'Butter', releaseDate: '2021-05-21', eraId: 'proof', era: 'BE/Proof · 디지털 싱글',
    musicBrainzId: 'fe9200d2-6a79-4b3f-8f64-e54865342823',
    cover: '/era-window/covers/butter.jpg',
    palette: ['#ffe000', '#fff5bd', '#24211b'], accent: '#ffe57d', glow: '#a68b30',
    background: { theme: 'butter', image: '/era-window/landscapes/butter.webp', description: '선명한 버터색 햇살과 황금빛 해변이 펼쳐지는 여름 풍경', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-164', title: 'Butter', disc: 1, number: '1', videoId: 'WMweEpGlu_U' }], sourceUrl: official + 'butter' },
];
const reviewedWindowAlbums = withAlbumLandscapes(windowAlbums.map(withReviewedTracklist));
export const playableAlbums = windowAlbums.filter(album => album.tracks.some(track => track.videoId));
export function albumForVideo(videoId, albums = playableAlbums) {
  if (!videoId) return undefined;
  return albums.find(album => album.tracks.some(track => track.videoId === videoId));
}
export function otherAlbum(currentId, random = Math.random, albums = playableAlbums) {
  const others = albums.filter(album => album.id !== currentId && album.tracks.some(track => track.videoId));
  return others[Math.floor(random() * others.length)];
}

// Each match is scoped to a reviewed release group and its exact track title.
const officialVideos = {
  '7917fe48-906d-464f-9909-0e4d18d59192': { 'Life Goes On': '-5q5mZbe3V8' },
  '21159e3f-172e-43f6-aa7d-8e06a81fea49': { 'SWIM': 'b4iVv91Z6lY', '2.0': '_gyultVTesk' },
  'b07a485f-cde7-4160-8b69-72ff3bf277ce': {
    '불타오르네 (FIRE)': '4ujQOR2DMFM', '피 땀 눈물': 'hmE9f-TEutc', '봄날': 'xEeFrLSkMm8',
    'FAKE LOVE': '7C2z4GqqS5E', 'IDOL': 'pBuZEGYXA6E', '작은 것들을 위한 시 (Boy With Luv)': 'XsX3ATc3FbA',
    'Life Goes On': '-5q5mZbe3V8', 'Yet to Come (The Most Beautiful Moment)': 'kXpOEzNZ8hQ',
  },
  'e51c54ea-71d2-413a-9fbe-1be9389b0fa6': { '3D': 'mHNCM-YALSA', 'Standing Next to You': 'UNo0TG9LwwI' },
  '62f46692-ce41-4474-b34e-946516fa55dd': { 'Don’t Say You Love Me': 'o7BcyAd6rqg' },
};

const excludedVersion = /\b(?:remix(?:es|ed)?|mix(?:es)?|instrumental(?:s)?|karaoke|mr)\b|(?:리믹스|인스트루멘털|반주(?:곡)?)/iu;

export function listeningAlbums(albums) {
  return albums.flatMap(album => {
    const tracks = album.tracks.filter(track => !excludedVersion.test(track.title.normalize('NFKC')));
    if (!tracks.length && (album.tracks.length || excludedVersion.test(album.title.normalize('NFKC'))
      || album.secondary_types?.includes('Remix'))) return [];
    return [{ ...album, tracks }];
  });
}

export function buildWindowCatalog(archive) {
  const collected = (archive?.albums ?? []).filter(album => validAlbumId(album?.id));
  if (!collected.length) return sortAlbums(reviewedWindowAlbums.map(album => ({ ...album, windowId: album.id, artist_name: 'BTS', member: 'BTS', officialSource: true, hasCustomBackground: true, tracks: sortTracks(album.tracks), archiveTrackCount: 0 })));
  return sortAlbums(withAlbumLandscapes(collected.map(item => {
    // Join by a reviewed release-group ID; title-only joins would mix remixes and editions.
    const registered = reviewedWindowAlbums.find(album => album.musicBrainzId === item.id);
    const videos = officialVideos[item.id];
    const tracks = mergeRegisteredTracks(Array.isArray(item.tracks) ? item.tracks : [], registered?.tracks).map(track => {
      const videoId = videos && Object.hasOwn(videos, track.title) ? videos[track.title] : undefined;
      return videoId && !track.videoId ? { ...track, videoId, channel: 'HYBE LABELS', mediaSource: 'registered-official-video' } : track;
    });
    return { ...item, windowId: registered?.id, releaseDate: registered?.releaseDate ?? item.first_release_date,
      archiveReleaseDate: item.first_release_date, dateDiscrepancy: Boolean(registered && item.first_release_date && registered.releaseDate !== item.first_release_date),
      era: registered?.era ?? item.artist_name, eraId: registered?.eraId,
      cover: registered?.cover ?? `https://coverartarchive.org/release-group/${item.id}/front-250`,
      tracklistSource: registered?.tracklistSource, tracklistNote: registered?.tracklistNote,
      preferredTrackId: registered?.preferredTrackId,
      sourceUrl: registered?.sourceUrl ?? `https://musicbrainz.org/release-group/${item.id}`, officialSource: Boolean(registered), hasCustomBackground: Boolean(registered),
      background: registered?.background ?? { theme: 'archive', image: '/era-window/landscapes/be.webp', description: '공통 기본 풍경 · 은빛 안개와 호수', kind: 'shared-ai-generated' },
      accent: registered?.accent ?? '#dedee4', glow: registered?.glow ?? '#71717e', palette: registered?.palette ?? [],
      tracks, archiveTrackCount: item.tracks?.length ?? 0 };
  }), true));
}
