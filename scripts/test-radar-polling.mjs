import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildRadarGraph,graphChanges} from '../src/radar-graph.js';

// Run the actual hook's effect and polling callbacks with controlled API responses.
// This does not claim browser rendering or production database integration.
const source=fs.readFileSync(new URL('../src/radar.jsx',import.meta.url),'utf8');
const hook=source.slice(source.indexOf('function useLiveGraph(){'),source.indexOf('const positions='));
function harness(){
 let state,tick,cleanup,phase=0;
 const timers=new Map();let serial=0;
 const rows={videos:[],candidates:[],catalog:[],music:{albums:[]}};
 const requests=[];
 const fakeFetch=async(url,options)=>{
  requests.push({url,options});
  const key={'/api/radar':'candidates','/api/videos':'videos','/api/search/catalog':'catalog','/api/music':'music'}[url];
  const ok=!(phase===3&&key==='videos');
  return {ok,json:async()=>key==='candidates'?{records:rows.candidates}:key==='videos'?{videos:rows.videos}:rows[key]};
 };
 const make=new Function('useState','useRef','useEffect','fetch','setTimeout','clearTimeout','AbortController',hook+';return useLiveGraph;');
 const run=make(initial=>{state=initial;return [state,change=>state=change(state)];},value=>({current:value}),effect=>{tick=effect;},fakeFetch,(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},id=>timers.delete(id),AbortController);
 run();cleanup=tick();
 return {rows,requests,get state(){return state;},set phase(value){phase=value;},async settle(){for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));},async poll(){const pair=[...timers].find(([,timer])=>timer.ms===15000);assert.ok(pair,'another poll must be scheduled');timers.delete(pair[0]);pair[1].fn();await this.settle();},stop:()=>cleanup(),get timers(){return timers;}};
}

test('next automatic poll adds data, keeps existing stars and identifies metadata edits',async()=>{
 const app=harness();await app.settle();
 assert.equal(app.state.status,'ready');
 assert.equal(app.requests.length,4);
 assert.ok(app.requests.every(r=>r.options.cache==='no-store'));
 const album={id:'qa',title:'QA',tracks:[{id:'swim',title:'SWIM'}]};
 const initial=buildRadarGraph([album],app.state.videos,app.state.candidates);
 const baseline=graphChanges(null,initial);
 app.rows.videos=[{id:'qa-video',title:'QA new video'}];
 app.rows.candidates=[{id:'qa-candidate',title:'SWIM, QA chart change',chart:'QA chart',current:{week:'2026-12-05',rank:14},previous:{week:'2026-11-28',rank:11}}];
 app.rows.catalog=[{id:'qa-proof',title:'QA evidence'}];
 await app.poll();
 assert.equal(app.requests.length,8);
 assert.equal(app.state.catalog[0].id,'qa-proof');
 const graph=buildRadarGraph([album],app.state.videos,app.state.candidates);
 const changes=graphChanges(baseline.snapshot,graph);
 assert.ok(changes.added.includes('video:qa-video'));
 assert.ok(changes.added.includes('candidate:qa-candidate'));
 for(const node of initial.nodes)assert.ok(graph.nodes.some(n=>n.id===node.id));
 assert.ok(graph.edges.some(e=>e.source==='track:swim'&&e.target==='candidate:qa-candidate'));
 app.rows.videos=[{id:'qa-video',title:'QA edited video'}];await app.poll();
 const edited=graphChanges(changes.snapshot,buildRadarGraph([album],app.state.videos,app.state.candidates));
 assert.deepEqual(edited.added,[]);assert.ok(edited.changed.includes('video:qa-video'));
 app.stop();assert.equal([...app.timers.values()].filter(t=>t.ms===15000).length,0);
});

test('temporary source failure keeps last successful data and recovers on the next poll',async()=>{
 const app=harness();app.rows.videos=[{id:'qa-video',title:'Before outage'}];await app.settle();
 app.phase=3;await app.poll();
 assert.equal(app.state.status,'partial');assert.deepEqual(app.state.failures,['videos']);
 assert.equal(app.state.videos[0].title,'Before outage');
 app.phase=4;app.rows.videos=[{id:'qa-video',title:'Recovered video'}];await app.poll();
 assert.equal(app.state.status,'ready');assert.deepEqual(app.state.failures,[]);
 assert.equal(app.state.videos[0].title,'Recovered video');
 app.stop();
});
