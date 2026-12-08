export const members = [
  { id: 'rm', name: 'RM', aliases: ['RM', '김남준', '남준', 'Rap Monster', '랩몬스터'] },
  { id: 'jin', name: 'Jin', aliases: ['Jin', '김석진', '석진', '진'] },
  { id: 'suga', name: 'SUGA', aliases: ['SUGA', 'Agust D', '민윤기', '윤기', '슈가'] },
  { id: 'j-hope', name: 'j-hope', aliases: ['j-hope', '정호석', '호석', '제이홉'] },
  { id: 'jimin', name: 'Jimin', aliases: ['Jimin', '박지민', '지민'] },
  { id: 'v', name: 'V', aliases: ['V', '김태형', '태형', '뷔'] },
  { id: 'jung-kook', name: 'Jung Kook', aliases: ['Jung Kook', 'Jungkook', '전정국', '정국'] },
];
const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[‐‑–—]/g, '-');
const escape = value => value.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');

export function belongsTo(value, member) {
  const text = normalize(value);
  return member.aliases.some(alias => {
    const name = normalize(alias);
    if (/^[a-z -]+$/.test(name)) {
      return new RegExp('(^|[^a-z])' + escape(name).replace(/[ -]/g, '[ -]?') + '([^a-z]|$)').test(text);
    }
    // Short Korean names must not match unrelated words such as 진행 or 사진.
    return new RegExp('(^|[^가-힣a-z])' + escape(name) + '(?:은|는|이|가|을|를|의|과|와|도|에게|에서|으로|에)?(?=$|[^가-힣a-z])').test(text);
  });
}
export function matchesMember(item, member) {
  const metadata = [item.member, item.artist, item.artist_name, ...(Array.isArray(item.members) ? item.members : [])];
  if (metadata.some(value => member.aliases.some(alias => normalize(value) === normalize(alias)))) return true;
  const aliases = Array.isArray(item.aliases) ? item.aliases : [];
  if (aliases.some(value => member.aliases.some(alias => normalize(value) === normalize(alias)))) return true;
  return belongsTo([item.title, item.record, item.description, item.artist, item.artist_name].filter(Boolean).join(' '), member);
}
function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T| )/.test(value)) return null;
  const datePart = value.slice(0, 10);
  const day = new Date(datePart + 'T00:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== datePart) return null;
  const result = Date.parse(value);
  return Number.isFinite(result) ? result : null;
}
export function activityUpdated(item) {
  for (const [field, label] of [
    ['updated_at', '업데이트'], ['last_updated_at', '업데이트'], ['modified_at', '수정'],
    ['collected_at', '수집 업데이트'], ['verified_on', '근거 확인'],
    ['published_at', '발행'], ['date', '발행·발매'], ['event_date', '활동'],
  ]) {
    const time = timestamp(item[field]);
    if (time !== null) return { value: item[field], time, label };
  }
  return { value: '', time: -Infinity, label: '날짜 미등록' };
}
export function memberActivities(records, member) {
  if (!member) return [];
  const unique = new Map();
  for (const item of records) {
    if (!item?.id || item.kind === 'source' || /(?:^|-)MEM(?:BER)?-/i.test(item.id) || item.kind === 'member') continue;
    if (matchesMember(item, member) && !unique.has(item.id)) unique.set(item.id, item);
  }
  return [...unique.values()].sort((a, b) => {
    const aTime = activityUpdated(a).time, bTime = activityUpdated(b).time;
    if (aTime !== bTime) return aTime > bTime ? -1 : 1;
    const aDate = timestamp(a.published_at || a.date || a.event_date) ?? -Infinity;
    const bDate = timestamp(b.published_at || b.date || b.event_date) ?? -Infinity;
    return aDate !== bDate ? (aDate > bDate ? -1 : 1) : a.id.localeCompare(b.id);
  });
}
export function readMemberRoute(hash) {
  const params = new URLSearchParams(hash.split('?')[1]);
  const id = params.get('member');
  return {
    selectedId: id === 'all' ? null : members.some(member => member.id === id) ? id : 'rm',
    activityDetail: id !== 'all' && params.get('view') === 'activities',
  };
}
export function memberHref(id, detail = false) {
  return '#members?' + new URLSearchParams({ member: id || 'all', ...(detail ? { view: 'activities' } : {}) });
}
