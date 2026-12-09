import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {candidateSubjectTitle,candidateEvidence} from '../src/radar-evidence.js';
import {buildRadarGraph} from '../src/radar-graph.js';
const actual=JSON.parse(fs.readFileSync(new URL('../server/tae_chart_radar.json',import.meta.url),'utf8'));

test('actual chart candidate connects to its exact song without deleting existing nodes',()=>{
 const candidate=actual.records.find(row=>row.title.startsWith('SWIM, '));
 assert.ok(candidate);
 const album={id:'arirang',title:'ARIRANG',tracks:[{id:'swim',title:'SWIM'}]};
 const before=buildRadarGraph([album]);
 const after=buildRadarGraph([album],[],[candidate]);
 for(const node of before.nodes)assert.ok(after.nodes.some(row=>row.id===node.id));
 assert.ok(after.edges.some(edge=>edge.source==='track:swim'&&edge.target==='candidate:'+candidate.id&&edge.label==='차트 기록'));
 const rows=candidateEvidence(candidate,[{id:candidate.current.id}]);
 assert.deepEqual(rows.map(row=>row.rank),[candidate.previous.rank,candidate.current.rank]);
 assert.equal(rows[0].linked,false);assert.equal(rows[1].linked,true);
});
test('comma inside a title is kept and unknown songs do not acquire invented connections',()=>{
 assert.equal(candidateSubjectTitle({title:'A, B, Test Chart 2계단 상승',chart:'Test Chart'}),'A, B');
 assert.equal(candidateSubjectTitle({title:'Dynamite · Hot 100',chart:'Hot 100'}),'Dynamite');
 const graph=buildRadarGraph([{id:'x',title:'x',tracks:[{id:'one',title:'One'}]}],[],[{id:'two',title:'Two, Test Chart 2계단 상승',chart:'Test Chart'}]);
 assert.equal(graph.edges.filter(edge=>edge.label==='차트 기록').length,0);
});
test('actual reentry keeps the earlier rank, confirmed exit and current rank separate',()=>{
 const candidate=actual.reentries[0];assert.ok(candidate);
 const rows=candidateEvidence(candidate,[]);
 assert.equal(rows.length,3);assert.equal(rows[1].rank,null);
 assert.deepEqual(rows.map(row=>row.id),['last_ranked','previous','current'].map(key=>candidate[key].id));
 assert.ok(rows.every(row=>!row.linked));
});
