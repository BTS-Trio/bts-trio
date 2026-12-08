import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRadarGraph,graphChanges,graphViewNodes,starLabel} from '../src/radar-graph.js';
const album={id:'be',title:'BE',tracks:[{id:'d',title:'Dynamite',videoId:'gdZLi9oWNZg'}]};
const video={id:'new-video',title:'New concert film',channel_name:'BANGTANTV'};
test('first API load does not mark every existing star as new',()=>{
 const initial=graphChanges(null,buildRadarGraph([album]));assert.deepEqual(initial.added,[]);assert.deepEqual(initial.changed,[]);
});
test('new video from the next poll is added, highlighted and included even outside the selected neighborhood',()=>{
 const first=graphChanges(null,buildRadarGraph([album]));const nextGraph=buildRadarGraph([album],[video]);const next=graphChanges(first.snapshot,nextGraph);
 assert.deepEqual(next.added,['video:new-video']);const updates={'video:new-video':{kind:'new',at:1}};
 assert.ok(graphViewNodes(nextGraph,'track:d',[],false,updates).some(n=>n.id==='video:new-video'&&n.update.kind==='new'));
 assert.deepEqual(graphChanges(next.snapshot,nextGraph).added,[]);
});
test('changed metadata is a change, not a new star',()=>{
 const first=graphChanges(null,buildRadarGraph([album],[video]));const next=graphChanges(first.snapshot,buildRadarGraph([album],[{...video,title:'Updated concert film'}]));
 assert.deepEqual(next.added,[]);assert.deepEqual(next.changed,['video:new-video']);
});
test('new album-track relationships mark affected existing stars',()=>{
 const a=buildRadarGraph([album]);const next=buildRadarGraph([album,{id:'proof',title:'Proof',tracks:[{id:'d',title:'Dynamite'}]}]);const changes=graphChanges(graphChanges(null,a).snapshot,next);
 assert.ok(changes.added.includes('album:proof'));assert.ok(changes.changed.includes('track:d'));
});
test('visible star names are short and remove technical video prefixes',()=>{
 assert.equal(starLabel({title:'Dynamite · 연결 영상',type:'video'}),'Dynamite · 영상');
 assert.equal(starLabel({title:'SWIM · Billboard Hot 100',type:'achievement'}),'SWIM · 차트');
 assert.ok([...starLabel({title:'[PREVIEW] BTS WORLD TOUR ARIRANG IN LONDON SPOT',type:'video'})].length<=14);
});
