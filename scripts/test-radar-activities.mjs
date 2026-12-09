import test from 'node:test';
import assert from 'node:assert/strict';
import {buildContent} from '../src/archive-content.js';
import {buildRadarGraph,graphChanges} from '../src/radar-graph.js';

const activity={id:'ACTIVITY-YOUTUBE-abcdefghijk',title:'BTS WORLD TOUR Sketch',kind:'performance',
 collection_provider:'official_youtube_feed',activity_section:'performance',activity_type:'공연·투어 관련 영상',
 source:'BANGTANTV',url:'https://www.youtube.com/watch?v=abcdefghijk',
 record:'영상 업로드일 기준이며 실제 행사 일정은 별도 확인이 필요합니다.',published_at:'2026-12-05T11:00:00Z',event_date:null};

test('a collected concert upload adds an activity star linked to its video without losing old stars',()=>{
 const videos=[{id:'abcdefghijk',title:activity.title}];
 const before=buildRadarGraph([{id:'keep',title:'Keep',tracks:[]}],videos);
 const after=buildRadarGraph([{id:'keep',title:'Keep',tracks:[]}],videos,[],buildContent([activity]));
 for(const node of before.nodes)assert.ok(after.nodes.some(n=>n.id===node.id));
 assert.ok(after.edges.some(e=>e.source==='activity:'+activity.id&&e.target==='video:abcdefghijk'&&e.label==='공식 관련 영상'));
 const diff=graphChanges(graphChanges(null,before).snapshot,after);
 assert.ok(diff.added.includes('activity:'+activity.id));
 assert.equal(after.nodes.find(n=>n.id==='activity:'+activity.id).evidenceId,activity.id);
});

test('ordinary content updates its existing video star instead of duplicating it',()=>{
 const row={...activity,id:'ACTIVITY-YOUTUBE-12345678901',kind:'content',activity_section:'content',activity_type:'브이로그',url:'https://www.youtube.com/watch?v=12345678901'};
 const graph=buildRadarGraph([],[{id:'12345678901',title:'Vlog'}],[],buildContent([row]));
 assert.equal(graph.nodes.length,1);
 assert.equal(graph.nodes[0].evidenceId,row.id);
 assert.equal(graph.nodes[0].subtype,'브이로그');
 assert.equal(graph.edges.length,0);
});

test('catalog ordering cannot hide the explicit collected activity behind a raw video entry',()=>{
 const raw={id:'VIDEO-abcdefghijk',kind:'video',title:activity.title,url:activity.url};
 for(const rows of [[raw,activity],[activity,raw]]){
  const items=buildContent(rows);
  assert.equal(items.length,1);
  assert.equal(items[0].collection_provider,'official_youtube_feed');
  assert.equal(items[0].section,'performance');
  assert.equal(items[0].id,activity.id);
 }
});
