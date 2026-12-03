import { uniqueEvidence } from './topic-data.js';

const dayMs = 86_400_000;
const pad = value => String(value).padStart(2, '0');

export function koreanDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul',
    year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function dayIndex(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time / dayMs : null;
}

export function nextMidnightDelay(now = new Date()) {
  return Math.max(100, (dayIndex(koreanDate(now)) + 1) * dayMs - 9 * 3_600_000 - now.getTime() + 100);
}

export function pastOnThisDay(records, today) {
  return uniqueEvidence(records).filter(item => dayIndex(item.event_date) !== null
    && item.event_date < today && item.event_date.slice(5) === today.slice(5))
    .sort((left, right) => right.event_date.localeCompare(left.event_date));
}

export function nextAnniversary(today, month, day) {
  const start = dayIndex(today);
  if (start === null) return null;
  for (let year = Number(today.slice(0, 4)); year <= Number(today.slice(0, 4)) + 8; year++) {
    const date = `${year}-${pad(month)}-${pad(day)}`;
    const target = dayIndex(date);
    if (target !== null && target >= start) return { date, days: target - start };
  }
  return null;
}

export function demoDayRecords(today) {
  const titles = ['공연 기록 예시', '콘텐츠 공개 기록 예시', '앨범 발매 기록 예시', '성과 기록 예시'];
  return [2016, 2018, 2020, 2021].map((year, index) => ({
    id: `DEMO-${year}`, event_date: `${year}-${today.slice(5)}`, title: titles[index], is_demo: true,
    record: '날짜·내용은 타임캡슐 카드와 연도 필터의 동작을 확인하기 위한 예시입니다.',
  })).filter(item => dayIndex(item.event_date) !== null && item.event_date < today)
    .sort((left, right) => right.event_date.localeCompare(left.event_date)).slice(0, 1);
}

export const anniversaries = [{
  id: 'debut', title: 'BTS 데뷔 기념일', month: 6, day: 13,
  source: 'HYBE 아티스트 소개', url: 'https://hybecorp.com/en/company/artist',
}];

export const discoveryTags = ['화양연화', '빌보드Hot100', '달려라방탄', '정국', 'Butter', '그래미', '가오슝'];
