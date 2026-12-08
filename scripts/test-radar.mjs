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
import {exploreGraph,connectionPath,edgeKey} from '../src/radar-graph.js';
test('expansion reveals one graph step at a time and paths retain their real relation edges',()=>{
 const graph=buildRadarGraph([{...album,tracks:[...album.tracks,{id:'life',title:'Life Goes On'}]}]);
 const one=exploreGraph(graph,'track:d',1);assert.ok(one.nodes.some(n=>n.id==='album:be'));assert.ok(!one.nodes.some(n=>n.id==='track:life'));
 const two=exploreGraph(graph,'track:d',2);assert.ok(two.nodes.some(n=>n.id==='track:life'));
 const path=connectionPath(two,'track:d','track:life');assert.deepEqual(path.ids,['track:d','album:be','track:life']);assert.deepEqual(path.edges.map(e=>e.label),['수록','수록']);
 assert.equal(new Set(path.edges.map(edgeKey)).size,2);
});
test('cycles, missing nodes and display limits do not produce invented paths',()=>{
 const g={nodes:['a','b','c','x'].map(id=>({id,title:id})),edges:[{source:'a',target:'b',label:'수록'},{source:'b',target:'c',label:'연결'},{source:'c',target:'a',label:'연결'}]};
 assert.equal(exploreGraph(g,'a',3,2).nodes.length,2);assert.equal(exploreGraph(g,'missing').nodes.length,0);
 assert.deepEqual(connectionPath(g,'a','x').ids,[]);assert.deepEqual(connectionPath(g,'a','a').ids,['a']);
});

import {layoutGalaxy,findGraphNodes} from '../src/radar-graph.js';
test('overview contains every real node, including isolated discoveries, and preserves coordinates after poll',()=>{
 const initial=buildRadarGraph([album]);const first=layoutGalaxy(initial);
 const next=buildRadarGraph([album],[video]);const second=layoutGalaxy(next,first);
 assert.equal(second.size,next.nodes.length);assert.ok(second.has('video:new-video'));
 for(const [id,p] of first){assert.equal(second.get(id).x,p.x);assert.equal(second.get(id).y,p.y);}
 for(const p of second.values()){assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));}
 assert.deepEqual(next.edges,initial.edges); // An isolated discovery has no invented relation.
});
test('search only selects matching stars; the overview retains nonmatching stars and actual edges',()=>{
 const graph=buildRadarGraph([album],[video]);const layout=layoutGalaxy(graph);
 assert.equal(layout.size,graph.nodes.length);assert.ok(layout.has('video:new-video'));
 assert.equal(layoutGalaxy({nodes:[],edges:[]}).size,0);
});

test('same-name searches locate the connected star before an isolated album',()=>{
 const graph=buildRadarGraph([album,{id:'single',title:'Dynamite',tracks:[]}]);
 assert.equal(findGraphNodes(graph,'Dynamite')[0].id,'track:d');
 assert.equal(findGraphNodes(graph,'not-a-match').length,0);
 assert.equal(layoutGalaxy(graph).size,graph.nodes.length);
});

import {zoomGalaxyView} from '../src/radar-graph.js';
test('wheel zoom preserves the graph point under the pointer, including after panning',()=>{
 const view={zoom:1.7,pan:{x:80,y:-45}},anchor={x:710,y:240};
 const world={x:500+(anchor.x-500-view.pan.x)/view.zoom,y:310+(anchor.y-310-view.pan.y)/view.zoom};
 const next=zoomGalaxyView(view,3.5,anchor);
 assert.ok(Math.abs(500+next.pan.x+(world.x-500)*next.zoom-anchor.x)<1e-9);
 assert.ok(Math.abs(310+next.pan.y+(world.y-310)*next.zoom-anchor.y)<1e-9);
 const back=zoomGalaxyView(next,view.zoom,anchor);assert.ok(Math.abs(back.pan.x-view.pan.x)<1e-9);
 assert.equal(zoomGalaxyView(view,100,anchor).zoom,6);assert.equal(zoomGalaxyView(view,0,anchor).zoom,.65);
});

import {separateNearbyStars} from '../src/radar-graph.js';
test('click focus separates overlapping nearby targets and keeps the focus and distant stars fixed',()=>{
 const input=new Map([['a',{id:'a',x:500,y:310}],['b',{id:'b',x:500,y:310}],['c',{id:'c',x:501,y:310}],['far',{id:'far',x:800,y:500}]]);
 const result=separateNearbyStars(input,'a');assert.equal(result.size,input.size);
 assert.deepEqual(result.get('a'),input.get('a'));assert.deepEqual(result.get('far'),input.get('far'));
 for(const a of ['a','b','c'])for(const b of ['a','b','c'])if(a!==b)assert.ok(Math.hypot(result.get(a).x-result.get(b).x,result.get(a).y-result.get(b).y)>12);
 assert.equal(input.get('b').x,500);assert.equal(separateNearbyStars(input,'missing'),input);
});

import {nearestRadarStar} from '../src/radar-graph.js';
test('star selection uses closest center rather than overlapping labels or links',()=>{
 const points=[{id:'left',x:100,y:100},{id:'right',x:112,y:100}];
 assert.equal(nearestRadarStar(points,{x:110,y:101}), 'right');
 assert.equal(nearestRadarStar(points,{x:100,y:100}), 'left');
 assert.equal(nearestRadarStar(points,{x:100,y:121}), 'left');
 assert.equal(nearestRadarStar(points,{x:100,y:123}), null);
 assert.equal(nearestRadarStar(points,{x:100,y:111},10), null);
 assert.equal(nearestRadarStar([],{x:100,y:100}),null);
});
