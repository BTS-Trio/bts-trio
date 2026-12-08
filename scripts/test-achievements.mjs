import test from 'node:test';
import assert from 'node:assert/strict';
import { achievementDate, buildAchievementView, newestAchievement } from '../src/achievements-data.js';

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

test('latest chart data wins by date rather than song name or import time', () => {
  const older = { id: 'OLD', kind: 'chart', title: 'Dynamite', chart: 'Hot 100', chart_history: { start_date: '2020-09-05', end_date: '2021-04-10', positions: [1] }, updated_at: '2028-01-01' };
  const newer = { id: 'NEW', kind: 'chart', title: 'SWIM', chart: 'Hot 100', week: '2026-04-18', rank: 5 };
  const view = buildAchievementView([older, newer]);
  assert.equal(view.charts[0].title, 'SWIM');
  assert.equal(view.charts[0].peak_position, null);
  assert.equal(view.charts[0].weeks_on_chart, null);
});
