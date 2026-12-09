import { archiveRecords, archiveSection } from './archive-data.js';
import { members, matchesMember } from './members-data.js';

export const contentSections = [['all', '전체'], ['performance', '공연·투어'], ['popup', '팝업·전시'], ['content', '영상·콘텐츠'], ['music', '음악']];
export function youtubeId(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const id = host === 'youtu.be' ? url.pathname.split('/')[1]
      : ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(host)
        ? url.searchParams.get('v') || (/^\/(embed|shorts|live)\//.test(url.pathname) ? url.pathname.split('/')[2] : '') : '';
    return /^[\w-]{11}$/.test(id || '') ? id : '';
  } catch { return ''; }
}
export function contentType(row) {
  if (row.collection_provider === 'official_youtube_feed'
      && ['performance', 'popup', 'content'].includes(row.activity_section)) {
    return { section: row.activity_section, subtype: row.activity_type || '공식 영상·콘텐츠' };
  }
  const text = [row.title, row.record_type, row.subcategory].filter(Boolean).join(' ');
  const section = archiveSection(row);
  if (section === 'popup' || /팝업|전시|pop.?up|exhibition/i.test(text)) return { section: 'popup', subtype: /전시|exhibition/i.test(text) ? '전시' : /팝업|pop.?up/i.test(text) ? '팝업스토어' : '체험·오프라인 행사' };
  if (section === 'performance' || /콘서트|투어|팬미팅|팬 행사|concert|\btour\b|fan.?meet|festa.*live/i.test(text)) return { section: 'performance', subtype: /팬미팅|팬 행사|fan.?meet/i.test(text) ? '팬미팅·팬 행사' : '콘서트·투어' };
  if (/시상식|방송.?무대|award.*stage/i.test(text)) return { section: 'performance', subtype: '방송·시상식 무대' };
  if (/비하인드|behind|episode|방탄밤|bangtan.?bomb/i.test(text)) return { section: 'content', subtype: '촬영 비하인드' };
  if (/연습|안무|practice|choreography/i.test(text)) return { section: 'content', subtype: '연습·안무' };
  if (/뮤직비디오|\bm\/?v\b|music video/i.test(text)) return { section: 'music', subtype: '뮤직비디오' };
  if (/라이브.?클립|live clip|live performance/i.test(text)) return { section: 'music', subtype: '라이브 클립' };
  if (/퍼포먼스|performance/i.test(text)) return { section: 'music', subtype: '퍼포먼스 영상' };
  if (/recording|녹음|음악.?제작/i.test(text)) return { section: 'music', subtype: '음악 제작기' };
  if (/인터뷰|토크|interview|talk/i.test(text)) return { section: 'content', subtype: '인터뷰·토크' };
  if (/브이로그|vlog/i.test(text)) return { section: 'content', subtype: '브이로그' };
  return { section: section === 'music' ? 'music' : 'content', subtype: /예능|달려라|run bts|자체/i.test(text) ? '예능·자체 콘텐츠' : '영상·콘텐츠' };
}
export const contentDate = row => row.event_date || row.date || row.published_at || '';
export function buildContent(catalog = [], videos = []) {
  const items = new Map();
  for (const row of archiveRecords(catalog)) {
    // Discography stays in the dedicated album/music destination.
    if (['album', 'track', 'credit', 'release', 'music'].includes(row.kind)) continue;
    const videoId = youtubeId(row.url);
    const key = videoId ? `video:${videoId}` : row.id;
    const previous = items.get(key);
    const selected = previous?.collection_provider === 'official_youtube_feed' && row.kind === 'video' ? previous : row;
    items.set(key, { ...selected, key, videoId, ...contentType(selected), evidence: [...(previous?.evidence || []), row] });
  }
  for (const video of videos) {
    if (!/^[\w-]{11}$/.test(video.id || '') || video.is_demo) continue;
    const key = `video:${video.id}`, previous = items.get(key);
    const row = { ...video, kind: 'video', source: video.channel_name, url: `https://www.youtube.com/watch?v=${video.id}` };
    items.set(key, { ...row, ...previous, key, videoId: video.id, source: previous?.source || video.channel_name, published_at: video.published_at,
      ...(previous ? {} : contentType(row)), evidence: previous?.evidence || [] });
  }
  return [...items.values()].sort((a, b) => (Date.parse(contentDate(b)) || 0) - (Date.parse(contentDate(a)) || 0) || a.key.localeCompare(b.key));
}
export function filterContent(items, { section = 'all', query = '', year = '', member = '' } = {}) {
  const person = members.find(row => row.id === member);
  const needle = query.trim().normalize('NFKC').toLowerCase();
  return items.filter(row => (section === 'all' || row.section === section)
    && (!year || contentDate(row).startsWith(year)) && (!person || matchesMember(row, person))
    && [row.title, row.record, row.description, row.source, row.subtype, ...(row.aliases || []), ...row.evidence.map(r => r.id)].join(' ').normalize('NFKC').toLowerCase().includes(needle));
}
export function contentPage(items, page = 1) {
  const pages = Math.max(1, Math.ceil(items.length / 6));
  const current = Math.max(1, Math.min(page, pages));
  return { pages, current, rows: items.slice((current - 1) * 6, current * 6) };
}
