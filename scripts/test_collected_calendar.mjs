import assert from 'node:assert/strict';
import fs from 'node:fs';
import { collectedCalendarRecords, capsuleRecords } from '../src/collected-calendar.js';

const doc=(id,kind,date)=>({id,title:id,record:'stored metadata',source:'test',url:'https://example.org/source',kind,date});
const documents=[doc('album','music','2023-11-03'),doc('year','music','2023'),doc('month','music','2023-11'),
  doc('bad','music','2023-02-30'),doc('video','video','2022-11-02T16:00:00Z'),
  doc('news','news','2024-11-02T15:00:00Z'),doc('no-zone','video','2022-11-03T12:00:00'),doc('future','music','2027-11-03')];
const converted=collectedCalendarRecords(documents);
assert.equal(converted.find(r=>r.id==='video').event_date,'2022-11-03');
assert.equal(converted.find(r=>r.id==='news').event_date,'2024-11-03');
assert.ok(!converted.some(r=>['year','month','bad','no-zone'].includes(r.id)));
const rows=capsuleRecords([],documents,'2026-11-03');
assert.deepEqual(rows.map(r=>r.id),['news','album','video']);
assert.ok(!capsuleRecords([],documents,'2023-11-03').some(r=>r.id==='album'));
assert.deepEqual(capsuleRecords([],documents,'2026-02-29'),[]);
assert.deepEqual(collectedCalendarRecords([{...doc('unsafe','music','2023-11-03'),url:'javascript:alert(1)'}]),[]);
assert.equal(capsuleRecords([{id:'legacy',event_date:'2021-11-03'}],documents,'2026-11-03').length,4);
assert.equal(capsuleRecords([], [doc('leap','music','2024-02-29')],'2028-02-29').length,1);
const actual=JSON.parse(fs.readFileSync(new URL('../public/data/bts_knowledge.json',import.meta.url),'utf8'));
assert.ok(capsuleRecords([],actual.documents,'2026-11-03').some(r=>r.title==='GOLDEN'));
console.log('Collected calendar: 10 checks passed; real GOLDEN record matched November 3.');
