import { normalizeTrackTitle } from './music-catalog.js';

// Album relationships are explicit: chart dates and album release dates are different.
const groups = [
  ['LOVE YOURSELF 承 Her', 'love_yourself-her', ['DNA', 'MIC Drop']],
  ['LOVE YOURSELF 轉 Tear', null, ['FAKE LOVE']],
  ['LOVE YOURSELF 結 Answer', null, ['IDOL']],
  ['MAP OF THE SOUL PERSONA', null, ['Boy With Luv (feat. Halsey)', 'Make It Right']],
  ['MAP OF THE SOUL 7', 'map_of_the_soul-7', ['Black Swan', 'ON', 'My Time', 'Filter']],
  ['BE', 'be', ['Dynamite', 'Life Goes On', 'Blue & Grey', 'Stay', 'Fly To My Room', 'Telepathy', 'Dis-ease']],
  ['Butter', 'butter', ['Butter']],
  ['Proof', null, ['Yet To Come', 'Yet To Come (The Most Beautiful Moment)', 'Run BTS']],
  ['ARIRANG', null, ['SWIM', 'Body to Body', 'NORMAL', 'Hooligan', 'FYA', 'Aliens', '2.0', 'Merry Go Round', 'Like Animals', 'they don’t know ’bout us', 'One More Night', 'Please', 'Into the Sun']],
];
const key = value => normalizeTrackTitle(value).replace(/[‘’“”]/g, '');
export function achievementAlbum(item, albums = []) {
  if (item.song_id === 'BTS-156') return albums.find(album => album.id === '5b55e460-5bf4-4d51-be36-87aa6445a55d');
  const relation = groups.find(([, , titles]) => titles.some(title => key(title) === key(item.title)));
  const album = relation ? albums.find(a => key(a.title) === key(relation[0]) && ['BTS', '방탄소년단'].includes(a.artist_name))
    : albums.find(a => key(a.title) === key(item.title))
      || albums.find(a => a.tracks?.some(track => key(track.title) === key(item.title)));
  if (relation?.[1]) return { ...album, title: album?.title || relation[0], cover: `/era-window/covers/${relation[1]}.jpg`, officialSource: true };
  return album;
}

export function awardYear(item) {
  if (item.award_year) return String(item.award_year);
  // Existing registered Grammy records have no event date; use their edition.
  const edition = String(item.category || '').match(/제(\d+)회 그래미/);
  return edition ? String(Number(edition[1]) + 1958) : '';
}
