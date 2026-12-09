// Reviewed display lists, separate from the collected archive and RAG evidence.
// Local IDs are scoped to a release group; they are not MusicBrainz recording IDs.
const reviewed = {
  'hwayangyeonhwa-pt2': {
    source: 'https://shop.weverse.io/ko/shop/KRW/artists/2/sales/7',
    note: '공개 트랙 9곡 기준',
    titles: ['INTRO : Never Mind', 'RUN', 'Butterfly', 'Whalien 52', 'Ma City', '뱁새', 'SKIT : One night in a strange city', '고엽', 'OUTRO : House Of Cards'],
  },
  'love_yourself-her': {
    source: 'https://shop.weverse.io/ko/shop/CNY/artists/2/sales/5',
    note: '공개 트랙 9곡 기준 · CD 히든 트랙 2곡 제외',
    titles: ['Intro: Serendipity', 'DNA', 'Best Of Me', '보조개', 'Pied Piper', 'Skit : Billboard Music Awards Speech', 'MIC Drop', '고민보다 Go', 'Outro : Her'],
  },
  'map_of_the_soul-7': {
    source: 'https://shop.weverse.io/ko/shop/USD/artists/2/sales/3398',
    note: '디지털 전용 ON (Feat. Sia) 포함 20곡 기준',
    titles: ['Intro : Persona', '작은 것들을 위한 시 (Boy With Luv) (Feat. Halsey)', 'Make It Right', 'Jamais Vu', 'Dionysus', 'Interlude : Shadow', 'Black Swan', 'Filter', '시차', 'Louder than bombs', 'ON', '욱 (UGH!)', "00:00 (Zero O’Clock)", 'Inner Child', '친구', 'Moon', 'Respect', 'We are Bulletproof : the Eternal', 'Outro : Ego', 'ON (Feat. Sia)'],
  },
  be: {
    source: 'https://ibighit.com/legacy/bts/be-en.html',
    note: '공개 트랙 8곡 기준',
    aliases: { 2: '내 방을 여행하는 법', 5: '잠시', 6: '병' },
    titles: ['Life Goes On', 'Fly To My Room', 'Blue & Grey', 'Skit', 'Telepathy', 'Dis-ease', 'Stay', 'Dynamite'],
  },
  butter: {
    source: 'https://www.melon.com/album/detail.htm?albumId=10612483',
    note: '2021.05.21 디지털 싱글 2곡 기준 · 7월 발매 CD와 구분',
    titles: ['Butter', 'Butter (Instrumental)'],
  },
};

export function withReviewedTracklist(album) {
  const list = reviewed[album.id];
  if (!list) return album;
  return { ...album, tracklistSource: list.source, tracklistNote: list.note,
    tracks: list.titles.map((title, index) => {
      const number = String(index + 1);
      const registered = album.tracks.find(track => Number(track.disc ?? 1) === 1 && String(track.number) === number);
      return { id: `era:${album.musicBrainzId}:1:${number}`, title, disc: 1, number, titleAlias: list.aliases?.[number], ...registered };
    }),
  };
}
