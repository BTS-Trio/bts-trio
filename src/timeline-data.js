import { recordTopics, uniqueEvidence } from './topic-data.js';

export const timelineEras = [
  { id: 'all', label: '전체', from: 0, to: 9999 },
  { id: 'school', label: '데뷔·학교 시리즈', from: 2013, to: 2014 },
  { id: 'youth', label: '화양연화·WINGS', from: 2015, to: 2016 },
  { id: 'love', label: 'LOVE YOURSELF', from: 2017, to: 2018 },
  { id: 'soul', label: 'MAP OF THE SOUL·BE', from: 2019, to: 2021 },
  { id: 'chapter2', label: 'Chapter 2', from: 2022, to: 2025 },
  { id: 'next', label: '2026 이후', from: 2026, to: 9999 },
];
export const timelineTypes = [
  ['all', '전체'], ['music', '음악 발매'], ['stage', '공연·투어'],
  ['public', '공식 행사·캠페인'],
  ['popup', '팝업·전시'], ['sns', 'SNS'], ['other', '기타 활동'],
];

export function activityType(item) {
  if (['album', 'track', 'music', 'credit', 'release'].includes(item.kind)) return 'music';
  if (['tour', 'concert', 'performance'].includes(item.kind)) return 'stage';
  if (['impact', 'campaign', 'speech', 'official_event'].includes(item.kind)) return 'public';
  if (['popup', 'exhibition'].includes(item.kind)) return 'popup';
  if (item.kind === 'sns') return 'sns';
  return 'other';
}

export function activityDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
}

export function timelineRecords(records) {
  // A publication/upload date does not establish when the described activity occurred.
  return uniqueEvidence(records).filter(item => !['source', 'news', 'article', 'press', 'video'].includes(item.kind))
    .filter(item => !recordTopics(item).includes('achievements'))
    .map(item => ({ ...item, activityDate: activityDate(item.event_date), activityType: activityType(item) }));
}

export function filterTimeline(records, { era = 'all', type = 'all', query = '', from = '', to = '', order = 'newest' } = {}) {
  const period = timelineEras.find(item => item.id === era) || timelineEras[0];
  const terms = query.normalize('NFKC').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return records.filter(item => {
    if (!item.activityDate) return false;
    const year = Number(item.activityDate.slice(0, 4));
    const text = [item.title, item.record, item.source, item.id, ...(item.aliases || [])].join(' ').normalize('NFKC').toLocaleLowerCase();
    return year >= period.from && year <= period.to && (type === 'all' || item.activityType === type)
      && (!from || item.activityDate >= from) && (!to || item.activityDate <= to)
      && terms.every(term => text.includes(term));
  }).sort((a, b) => (order === 'oldest' ? 1 : -1) * a.activityDate.localeCompare(b.activityDate) || a.id.localeCompare(b.id));
}
