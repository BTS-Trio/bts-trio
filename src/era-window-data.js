// Album keys reuse the official discography slugs; track IDs reuse bts_song_catalog.json.
// Presentation metadata is separate from RAG evidence and never enters its statistics.
const official = 'https://ibighit.com/ko/bts/discography/detail/';
export const windowAlbums = [
  { id: 'hwayangyeonhwa-pt2', title: '화양연화 pt.2', releaseDate: '2015-11-30', eraId: 'youth', era: '화양연화',
    cover: '/era-window/covers/hwayangyeonhwa-pt2.jpg',
    palette: ['#b0e4f4', '#ecedef', '#46788b'], accent: '#a9e1ec', glow: '#438a9f',
    background: { theme: 'youth', image: '/era-window/landscapes/hwayangyeonhwa-pt2.webp', description: '하늘색 호수와 흰 구름, 푸른 나비가 머무는 밝은 풍경', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-057', title: 'Butterfly', videoId: 'Z4o7-6cFUF8', channel: 'BTS - Topic · 공식 음원' },
      { id: 'BTS-056', title: 'RUN', videoId: 'wKysONrSmew' }],
    sourceUrl: official + 'hwayangyeonhwa-pt2' },
  { id: 'love_yourself-her', title: 'LOVE YOURSELF 承 Her', releaseDate: '2017-09-18', eraId: 'love', era: 'LOVE YOURSELF',
    cover: '/era-window/covers/love_yourself-her.jpg',
    palette: ['#f4f7fc', '#9bc5df', '#b7a6cc', '#edb8ca', '#f3cbb6'], accent: '#e7c4df', glow: '#947494',
    background: { theme: 'love', image: '/era-window/landscapes/love_yourself-her.webp', description: '흰 꽃과 분홍·라벤더빛 하늘이 펼쳐지는 환한 들판', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-088', title: 'DNA', videoId: 'MBdVXkSdhwU' },
      { id: 'BTS-087', title: 'Intro: Serendipity', videoId: 'BEMaH9Sm3lQ' }],
    sourceUrl: official + 'love_yourself-her' },
  { id: 'map_of_the_soul-7', title: 'MAP OF THE SOUL : 7', releaseDate: '2020-02-21', eraId: 'soul', era: 'MAP OF THE SOUL',
    cover: '/era-window/covers/map_of_the_soul-7.jpg',
    palette: ['#ffffff', '#24538b', '#49abc7', '#f4cf45'], accent: '#9bc9ed', glow: '#3469aa',
    background: { theme: 'soul', image: '/era-window/landscapes/map_of_the_soul-7.webp', description: '겹겹의 푸른 호수와 흰 설산, 노란 햇살이 닿은 능선', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-135', title: 'Black Swan', videoId: '0lapF4DQPKQ' },
      { id: 'BTS-140', title: 'ON', videoId: 'gwMa6gpoE9I' }],
    sourceUrl: official + 'map_of_the_soul-7' },
  // Keep the two existing daily recommendations usable without changing their behavior.
  { id: 'be', title: 'BE', releaseDate: '2020-11-20', eraId: 'proof', era: 'BE/Proof',
    cover: '/era-window/covers/be.jpg',
    palette: ['#fafafa', '#c5c5c5', '#242424'], accent: '#dedee4', glow: '#71717e',
    background: { theme: 'be', image: '/era-window/landscapes/be.webp', description: '흰 안개와 은빛 수면 너머 검은 소나무가 보이는 고요한 흑백 풍경', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-154', title: 'Dynamite', videoId: 'gdZLi9oWNZg' }], sourceUrl: official + 'be' },
  { id: 'butter', title: 'Butter', releaseDate: '2021-05-21', eraId: 'proof', era: 'BE/Proof · 디지털 싱글',
    cover: '/era-window/covers/butter.jpg',
    palette: ['#ffe000', '#fff5bd', '#24211b'], accent: '#ffe57d', glow: '#a68b30',
    background: { theme: 'butter', image: '/era-window/landscapes/butter.webp', description: '선명한 버터색 햇살과 황금빛 해변이 펼쳐지는 여름 풍경', kind: 'ai-generated' },
    tracks: [{ id: 'BTS-164', title: 'Butter', videoId: 'WMweEpGlu_U' }], sourceUrl: official + 'butter' },
];
export const playableAlbums = windowAlbums.filter(album => album.tracks.some(track => track.videoId));
export function albumForVideo(videoId) {
  return playableAlbums.find(album => album.tracks.some(track => track.videoId === videoId));
}
export function otherAlbum(currentId, random = Math.random) {
  const others = playableAlbums.filter(album => album.id !== currentId);
  return others[Math.floor(random() * others.length)];
}
