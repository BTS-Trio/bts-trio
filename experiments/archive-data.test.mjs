import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveRecords, archiveSection, isAnalysisReport, pageDestination } from '../src/archive-data.js';

test('activities and former URLs converge on the new destinations', () => {
  assert.equal(pageDestination('content'), 'archive');
  assert.equal(pageDestination('press'), 'reports');
  assert.equal(pageDestination('music'), 'music');
});

test('team concert, VOD, exhibition and live-album records remain distinct', () => {
  assert.equal(archiveSection({ id: 'BTS-N011', kind: 'content' }), 'performance');
  assert.equal(archiveSection({ id: 'BTS-N019', kind: 'content' }), 'content');
  assert.equal(archiveSection({ id: 'BTS-N071', kind: 'content' }), 'popup');
  assert.equal(archiveSection({ id: 'BTS-N047', kind: 'content' }), 'music');
});

test('archive excludes news, sources, reports and demo records and deduplicates IDs', () => {
  const rows = [
    { id: 'concert', kind: 'tour' }, { id: 'concert', kind: 'tour' },
    { id: 'popup', kind: 'popup' }, { id: 'news', kind: 'news' },
    { id: 'press', kind: 'press' }, { id: 'source', kind: 'source' },
    { id: 'report', kind: 'analysis_report' }, { id: 'demo', kind: 'video', is_demo: true },
  ];
  assert.deepEqual(archiveRecords(rows).map(r => r.id), ['concert', 'popup']);
  assert.deepEqual(archiveRecords(rows, 'popup').map(r => r.id), ['popup']);
});

test('archive searches titles, IDs and aliases without changing source records', () => {
  const rows = [{ id: 'TOUR-01', kind: 'tour', title: 'Kaohsiung', aliases: ['가오슝'] }];
  const before = JSON.stringify(rows);
  assert.equal(archiveRecords(rows, 'performance', '가오슝').length, 1);
  assert.equal(archiveRecords(rows, 'all', 'tour-01').length, 1);
  assert.equal(archiveRecords(rows, 'all', '없는 검색어').length, 0);
  assert.equal(JSON.stringify(rows), before);
});

test('research notes and news are not automatically promoted to analysis reports', () => {
  assert.equal(isAnalysisReport({ kind: 'content', record_type: '활동·조사' }), false);
  assert.equal(isAnalysisReport({ kind: 'news' }), false);
  assert.equal(isAnalysisReport({ kind: 'analysis_report' }), true);
  assert.equal(archiveSection({ id: 'analysis-1', kind: 'content', record_type: '분석리포트' }), null);
});
