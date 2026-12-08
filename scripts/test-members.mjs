import test from 'node:test';
import assert from 'node:assert/strict';
import { members, belongsTo, matchesMember, memberActivities, activityUpdated, readMemberRoute, memberHref } from '../src/members-data.js';
const rm = members[0], jin = members[1], hope = members[3], v = members[5];

test('member matching recognizes Korean names and typography without partial English matches', () => {
  assert.ok(belongsTo('김남준의 새로운 활동', rm));
  assert.ok(belongsTo('방탄소년단 진의 무대', jin));
  assert.ok(belongsTo('j‐hope with J. Cole', hope));
  assert.ok(belongsTo('뷔가 참여한 영상', v));
  assert.equal(belongsTo('ARMY와 함께', rm), false);
  assert.equal(belongsTo('Jimin interview', jin), false);
  assert.equal(belongsTo('Live video', v), false);
  assert.equal(belongsTo('행사 진행 사진', jin), false);
});
test('member metadata connects albums whose title omits the member name', () => {
  assert.ok(matchesMember({ title: 'Indigo', artist: 'RM' }, rm));
  assert.ok(matchesMember({ title: 'Happy', member: '진' }, jin));
  assert.ok(matchesMember({ title: '잭 인 더 박스', aliases: ['j-hope'] }, hope));
});
test('activity preview uses update time before publication and breaks collection-time ties with publication', () => {
  const records = [
    { id: 'old', title: 'RM old article', updated_at: '2026-01-01', event_date: '2026-11-01' },
    { id: 'new', title: 'RM updated article', updated_at: '2026-12-01T15:00:00Z', event_date: '2020-01-01' },
    { id: 'collected-old', title: 'RM older article', collected_at: '2026-11-01T00:00:00Z', date: '2026-10-01' },
    { id: 'collected-new', title: 'RM newer article', collected_at: '2026-11-01T00:00:00Z', date: '2026-10-31' },
    { id: 'unknown', title: 'RM without date' },
  ];
  assert.deepEqual(memberActivities(records, rm).map(item => item.id), ['new', 'collected-new', 'collected-old', 'old', 'unknown']);
});
test('activities exclude profiles and source directories, unrelated members and duplicate IDs', () => {
  const records = [
    { id: 'EVIDENCE-MEM-01', title: 'RM', kind: 'reference' },
    { id: 'source', title: 'RM', kind: 'source' },
    { id: 'jin', title: 'Jin', kind: 'news' },
    { id: 'rm-news', title: 'RM', kind: 'news' },
    { id: 'rm-news', title: 'RM duplicate', kind: 'news' },
  ];
  assert.deepEqual(memberActivities(records, rm).map(item => item.id), ['rm-news']);
  assert.deepEqual(memberActivities(records, null), []);
});
test('missing and invalid dates never become a recent update', () => {
  assert.equal(activityUpdated({ updated_at: '2026-02-30', event_date: '2026-01-02' }).label, '활동');
  assert.equal(activityUpdated({ updated_at: 'invalid' }).time, -Infinity);
  assert.equal(activityUpdated({ collected_at: '2026-12-08T03:00:00Z' }).label, '수집 업데이트');
});
test('member details and all-members selection can be reopened by URL', () => {
  assert.deepEqual(readMemberRoute(memberHref('jin', true)), { selectedId: 'jin', activityDetail: true });
  assert.deepEqual(readMemberRoute(memberHref(null)), { selectedId: null, activityDetail: false });
  assert.deepEqual(readMemberRoute('#members?member=invalid'), { selectedId: 'rm', activityDetail: false });
});
