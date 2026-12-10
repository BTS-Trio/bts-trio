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
  if (/^[12]\d{3}$/.test(String(item.award_year ?? ''))) return String(item.award_year);
  // Existing registered Grammy records have no event date; use their edition.
  const edition = String(item.category || '').match(/제(\d+)회 그래미/);
  return edition ? String(Number(edition[1]) + 1958) : '';
}

export function achievementDate(item) {
  for (const value of [item.event_date, item.award_date, item.week, item.date, awardYear(item)]) {
    if (typeof value !== 'string' || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) continue;
    const parts = value.split('-').map(Number);
    const date = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1));
    if (date.getUTCFullYear() === parts[0] && date.getUTCMonth() === (parts[1] || 1) - 1 && date.getUTCDate() === (parts[2] || 1)) return value;
  }
  return '';
}

export const achievementYear = item => achievementDate(item).slice(0, 4);

// Preserve explicit country metadata; global charts are regions, not countries.
export function achievementRegion(item) {
  if (/global.*excl/i.test(item.chart || '')) return '글로벌(미국 제외)';
  if (/global/i.test(item.chart || '')) return '글로벌';
  const country = String(item.country || item.market || '').trim();
  const aliases = { US: '미국', USA: '미국', 'United States': '미국', KR: '한국', 'South Korea': '한국', JP: '일본', Japan: '일본', CA: '캐나다', Canada: '캐나다' };
  return aliases[country] || country || '국가 미등록';
}

export function chartObservationDate(history, index) {
  if (history.dates?.[index]) return history.dates[index];
  const date = new Date(`${history.start_date}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + index * 7);
  return date.toISOString().slice(0, 10);
}

export function filterAchievementCharts(charts, { region = '', from = '', to = '' } = {}) {
  if (from && to && from > to) return [];
  return charts.filter(item => !region || achievementRegion(item) === region).flatMap(item => {
    if (!from && !to) return [item];
    const history = item.chart_history;
    // A summary date is not a substitute for missing weekly observations.
    if (!history?.positions?.length) return [];
    const indexes = history.positions.map((_, index) => index).filter(index => {
      const date = chartObservationDate(history, index);
      return (!from || date >= from) && (!to || date <= to);
    });
    if (!indexes.length) return [];
    const dates = indexes.map(index => chartObservationDate(history, index));
    return [{ ...item, event_date: dates.at(-1), latest_rank: history.positions[indexes.at(-1)],
      latest_evidence_id: history.evidence_ids?.[indexes.at(-1)] || item.id,
      chart_history: { ...history, dates,
      positions: indexes.map(index => history.positions[index]),
      evidence_ids: indexes.map(index => history.evidence_ids?.[index] || item.id),
      start_date: dates[0], end_date: dates.at(-1) } }];
  });
}
export function newestAchievement(a, b) {
  return achievementDate(b).localeCompare(achievementDate(a))
    || String(a.id).localeCompare(String(b.id), 'en', { numeric: true });
}

export function isAwardRecord(item) {
  return ['nominee', 'nominated', 'winner', 'won'].includes(item.award_result)
    || (item.kind === 'grammy' && /제\d+회 그래미/.test(item.category || ''));
}
export const awardLabel = item => ['winner', 'won'].includes(item.award_result) ? '수상' : '후보 지명';

// Weekly import rows may omit song_id; match the shared song title and chart.
const chartKey = item => `${normalizeTrackTitle(item.title) || item.song_id}|${item.chart || ''}|${achievementRegion(item)}`;

// Keep song summaries separate from weekly observations; dates never use import timestamps.
export function buildAchievementView(rows) {
  const unique = [...new Map(rows.filter(row => row?.id && !row.is_demo
    && !(String(row.chart_code || '').startsWith('circle-') && row.chart_code !== 'circle-album')
    && !(String(row.chart || '').includes('써클') && !String(row.chart || '').includes('앨범')))
    .map(row => [row.id, row])).values()];
  const chartRows = unique.filter(row => ['chart', 'chart_observation'].includes(row.kind));
  const weekly = chartRows.filter(row => Number.isInteger(row.rank) && row.rank > 0 && row.rank <= 200 && /^\d{4}-\d{2}-\d{2}$/.test(achievementDate(row)));
  const weeklyIds = new Set(weekly.map(row => row.id));
  const summaries = chartRows.filter(row => row.kind === 'chart' && !weeklyIds.has(row.id) && row.rank == null);
  const groups = new Map();
  for (const row of weekly) {
    const id = chartKey(row);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  const charts = summaries.map(row => ({ ...row, group: 'chart', event_date: row.event_date || row.chart_history?.end_date || row.date || null }));
  for (const [id, observations] of groups) {
    const byDate = new Map();
    for (const row of observations.sort(newestAchievement)) {
      const date = achievementDate(row);
      const previous = byDate.get(date);
      if (!previous || (row.data_source === 'database' && previous.data_source !== 'database')) byDate.set(date, row);
    }
    const dated = [...byDate.values()].sort((a, b) => achievementDate(a).localeCompare(achievementDate(b)));
    const latest = dated.at(-1);
    const index = charts.findIndex(row => chartKey(row) === id);
    const summary = index >= 0 ? charts[index] : { ...latest, group: 'chart', peak_position: null, weeks_on_chart: null };
    const summaryHistory = summary.chart_history;
    const combined = new Map();
    if (summaryHistory?.positions?.length) {
      summaryHistory.positions.forEach((rank, position) => {
        const date = chartObservationDate(summaryHistory, position);
        const evidenceIndex = summaryHistory.dates?.indexOf(date) ?? -1;
        const weeklyRow = byDate.get(date);
        combined.set(date, {
          rank: weeklyRow?.rank ?? rank,
          id: weeklyRow?.id || summaryHistory.evidence_ids?.[evidenceIndex >= 0 ? evidenceIndex : position] || summary.id,
          source: weeklyRow?.source || summaryHistory.source,
          url: weeklyRow?.url || weeklyRow?.source_url || summaryHistory.source_url,
          data_source: weeklyRow?.data_source || summary.chart_history_data_source || summary.data_source || 'database',
        });
      });
    }
    for (const row of dated) {
      const date = achievementDate(row);
      const previous = combined.get(date);
      if (!previous || (row.data_source === 'database' && previous.data_source !== 'database')) {
        combined.set(date, { rank: row.rank, id: row.id, source: row.source, url: row.url || row.source_url,
          data_source: row.data_source || 'json' });
      }
    }
    const dates = [...combined.keys()].sort();
    const historyRows = dates.map(date => combined.get(date));
    const historySources = new Set(historyRows.map(row => row.data_source));
    const history = dates.length ? {
      start_date: dates[0], end_date: dates.at(-1), dates,
      positions: historyRows.map(row => row.rank), evidence_ids: historyRows.map(row => row.id),
      source: historyRows.at(-1).source || summaryHistory?.source || '등록 차트 출처',
      source_url: historyRows.at(-1).url || summaryHistory?.source_url,
    } : summaryHistory;
    const sources = new Set(dated.map(row => row.data_source || 'json'));
    const item = { ...summary, event_date: achievementDate(latest), latest_rank: latest.rank,
      latest_evidence_id: latest.id, weekly_count: dated.length, chart_history: history,
      chart_history_data_source: historySources.size > 1 ? 'mixed' : (historySources.values().next().value || summary.chart_history_data_source) };
    if (index >= 0) charts[index] = item; else charts.push(item);
  }
  const awards = unique.filter(isAwardRecord).map(row => ({ ...row, group: 'award' })).sort(newestAchievement);
  charts.sort(newestAchievement);
  const records = [...charts, ...awards].sort(newestAchievement);
  return { charts, awards, records, evidenceCount: chartRows.length + awards.length, weeklyCount: weekly.length };
}
