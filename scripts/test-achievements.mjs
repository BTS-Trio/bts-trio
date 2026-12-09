import test from 'node:test';
import assert from 'node:assert/strict';
import { achievementDate, buildAchievementView, newestAchievement, achievementRegion, filterAchievementCharts } from '../src/achievements-data.js';

test('country filters use explicit country/market metadata and keep global scopes separate', () => {
  assert.equal(achievementRegion({ country: 'US' }), '미국');
  assert.equal(achievementRegion({ market: '일본' }), '일본');
  assert.equal(achievementRegion({ chart: 'Billboard Global Excl. U.S.', country: 'US' }), '글로벌(미국 제외)');
  assert.equal(achievementRegion({ chart: 'Billboard Global 200' }), '글로벌');
  assert.equal(achievementRegion({ chart: 'Unclassified' }), '국가 미등록');
  const charts = [{ id: 'us', country: 'US' }, { id: 'jp', market: '일본' }];
  assert.deepEqual(filterAchievementCharts(charts, { region: '미국' }).map(r => r.id), ['us']);
});

test('period bounds are inclusive and keep ranks, dates and evidence aligned without mutating source', () => {
  const item = { id: 'S', country: 'US', chart_history: { start_date: '2026-04-04', end_date: '2026-05-02',
    dates: ['2026-04-04', '2026-04-18', '2026-05-02'], positions: [1, 5, 22], evidence_ids: ['W1', 'W2', 'W3'] } };
  const before = structuredClone(item);
  const [result] = filterAchievementCharts([item], { region: '미국', from: '2026-04-18', to: '2026-05-02' });
  assert.deepEqual(result.chart_history.dates, ['2026-04-18', '2026-05-02']);
  assert.deepEqual(result.chart_history.positions, [5, 22]);
  assert.deepEqual(result.chart_history.evidence_ids, ['W2', 'W3']);
  assert.equal(result.latest_rank, 22);
  assert.equal(result.latest_evidence_id, 'W3');
  assert.deepEqual(item, before);
  assert.equal(filterAchievementCharts([item], { from: '2026-04-18', to: '2026-04-18' })[0].chart_history.positions.length, 1);
  assert.equal(filterAchievementCharts([item], { from: '2026-06-01' }).length, 0);
  assert.equal(filterAchievementCharts([item], { from: '2026-05-02', to: '2026-04-04' }).length, 0);
});

test('legacy histories retain summary evidence and generate the correct sliced weekly dates', () => {
  const item = { id: 'SUMMARY', chart_history: { start_date: '2020-09-05', positions: [1, 2, 3] } };
  const [result] = filterAchievementCharts([item], { from: '2020-09-12', to: '2020-09-19' });
  assert.deepEqual(result.chart_history.dates, ['2020-09-12', '2020-09-19']);
  assert.deepEqual(result.chart_history.evidence_ids, ['SUMMARY', 'SUMMARY']);
  assert.equal(filterAchievementCharts([{ id: 'NO_HISTORY', event_date: '2020-09-12' }], { from: '2020-09-01' }).length, 0);
});

test('identical chart names in different countries never merge observations', () => {
  const rows = ['US', 'JP'].map((country, index) => ({ id: country, country, kind: 'chart', title: 'Song', chart: 'Weekly', week: '2026-04-04', rank: index + 1 }));
  const view = buildAchievementView(rows);
  assert.equal(view.charts.length, 2);
  assert.equal(filterAchievementCharts(view.charts, { region: '일본' })[0].chart_history.positions[0], 2);
});

test('uses actual dates and partial years; ignores collection/update time', () => {
  const rows = [{ id: 'old', award_year: '2025', updated_at: '2029-01-01' },
    { id: 'year-only', award_year: '2026' }, { id: 'january', award_date: '2026-01-02' },
    { id: 'december', event_date: '2026-12-01' }, { id: 'unknown', updated_at: '2030-01-01' }];
  assert.deepEqual(rows.sort(newestAchievement).map(r => r.id), ['december', 'january', 'year-only', 'old', 'unknown']);
  assert.equal(achievementDate({ event_date: '2026-02-31', award_year: '2026' }), '2026');
});

test('a new DB candidate moves to the front, without counting aggregate research notes', () => {
  const old = { id: 'G-02', title: 'Butter', kind: 'grammy', category: '제64회 그래미 · Best Pop Duo/Group Performance' };
  const note = { id: 'BTS-N035', kind: 'grammy', title: 'GRAMMY · My Universe / Yet To Come', category: '등록 근거' };
  const recent = { id: 'NEW', kind: 'grammy', title: 'New candidate', award_year: '2026', award_result: 'nominee', data_source: 'database' };
  assert.equal(buildAchievementView([old, note]).awards.length, 1);
  assert.deepEqual(buildAchievementView([old, note, recent]).awards.map(r => r.id), ['NEW', 'G-02']);
});

test('weekly observations form one chart series and preserve exact dates and evidence IDs', () => {
  const summary = { id: 'SUMMARY', title: 'Song', song_id: 'S1', chart: 'Billboard Hot 100', kind: 'chart', peak_position: 1, weeks_on_chart: 20 };
  const week = (id, date, rank) => ({ id, title: 'Song', chart: 'Billboard Hot 100', kind: 'chart', week: date, rank, source: 'Billboard', url: 'https://example.org/chart', data_source: 'database' });
  const result = buildAchievementView([summary, week('W1', '2026-04-04', 8), week('W2', '2026-04-18', 3)]);
  assert.equal(result.charts.length, 1);
  assert.equal(result.weeklyCount, 2);
  assert.equal(result.evidenceCount, 3);
  assert.equal(result.charts[0].latest_rank, 3);
  assert.equal(result.charts[0].peak_position, 1);
  assert.equal(result.charts[0].weeks_on_chart, 20);
  assert.deepEqual(result.charts[0].chart_history.dates, ['2026-04-04', '2026-04-18']);
  assert.deepEqual(result.charts[0].chart_history.evidence_ids, ['W1', 'W2']);
});

test('weekly evidence can fill a graph gap without changing its latest date', () => {
  const summary = { id: 'SUMMARY', title: 'Song', chart: 'Weekly', kind: 'chart',
    chart_history: { dates: ['2026-04-04', '2026-04-18'], end_date: '2026-04-18', positions: [8, 3] } };
  const dates = ['2026-04-04', '2026-04-11', '2026-04-18'];
  const weekly = [8, 5, 3].map((rank, index) => ({ id: `W${index}`, title: 'Song', chart: 'Weekly',
    kind: 'chart_observation', week: dates[index], rank, data_source: index === 1 ? 'json' : 'database' }));
  const [card] = buildAchievementView([summary, ...weekly]).charts;
  assert.deepEqual(card.chart_history.dates, dates);
  assert.deepEqual(card.chart_history.positions, [8, 5, 3]);
  assert.deepEqual(card.chart_history.evidence_ids, ['W0', 'W1', 'W2']);
  assert.equal(card.chart_history_data_source, 'mixed');
});

test('latest chart data wins by date rather than song name or import time', () => {
  const older = { id: 'OLD', kind: 'chart', title: 'Dynamite', chart: 'Hot 100', chart_history: { start_date: '2020-09-05', end_date: '2021-04-10', positions: [1] }, updated_at: '2028-01-01' };
  const newer = { id: 'NEW', kind: 'chart', title: 'SWIM', chart: 'Hot 100', week: '2026-04-18', rank: 5 };
  const view = buildAchievementView([older, newer]);
  assert.equal(view.charts[0].title, 'SWIM');
  assert.equal(view.charts[0].peak_position, null);
  assert.equal(view.charts[0].weeks_on_chart, null);
});
