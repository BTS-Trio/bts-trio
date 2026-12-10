import { candidateSubjectTitle } from './radar-evidence.js';
const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export const graphTypes = { music:'음악', video:'영상', activity:'활동', achievement:'성과' };
export const edgeKey = edge => [edge.source,edge.target,edge.label].join('|');
export function exploreGraph(graph,rootId,depth=1,limit=24){
 const byId=new Map(graph.nodes.map(n=>[n.id,n]));
 if(!byId.has(rootId))return {nodes:[],edges:[],hasMore:false};
 const levels=new Map([[rootId,0]]),queue=[rootId];
 for(let i=0;i<queue.length;i++){
  const id=queue[i],level=levels.get(id);if(level>=depth)continue;
  for(const edge of graph.edges){const next=edge.source===id?edge.target:edge.target===id?edge.source:null;
   if(next&&byId.has(next)&&!levels.has(next)&&levels.size<limit){levels.set(next,level+1);queue.push(next);}
  }
 }
 const nodes=[...levels].map(([id,level])=>({...byId.get(id),level}));
 const edges=graph.edges.filter(e=>levels.has(e.source)&&levels.has(e.target));
 const hasMore=graph.edges.some(e=>levels.has(e.source)!==levels.has(e.target));
 return {nodes,edges,hasMore};
}
export function connectionPath(graph,rootId,targetId){
 const ids=new Set(graph.nodes.map(n=>n.id));if(!ids.has(rootId)||!ids.has(targetId))return {ids:[],edges:[]};
 const queue=[rootId],parents=new Map([[rootId,null]]);
 for(let i=0;i<queue.length&&!parents.has(targetId);i++)for(const edge of graph.edges){
  const next=edge.source===queue[i]?edge.target:edge.target===queue[i]?edge.source:null;
  if(next&&ids.has(next)&&!parents.has(next)){parents.set(next,{id:queue[i],edge});queue.push(next);}
 }
 if(!parents.has(targetId))return {ids:[],edges:[]};
 const path=[targetId],edges=[];let id=targetId;
 while(parents.get(id)){const parent=parents.get(id);edges.unshift(parent.edge);path.unshift(parent.id);id=parent.id;}
 return {ids:path,edges};
}
export function buildRadarGraph(albums=[],videos=[],candidates=[],activities=[]){
 const nodes=new Map(),edges=new Map(),titles=new Map();
 const add=n=>{if(!nodes.has(n.id))nodes.set(n.id,n);return n.id;};
 const link=(a,b,label)=>{if(a!==b)edges.set(`${a}|${b}|${label}`,{source:a,target:b,label});};
 for(const album of albums){
  const aid=add({id:'album:'+album.id,title:album.title,type:'music',subtype:'앨범',description:`${album.artist_name||album.member||'BTS'} · ${album.releaseDate||album.first_release_date||'발매일 미등록'}`,url:album.sourceUrl||album.url,source:album.officialSource?'공식 앨범 소개':album.source||'MusicBrainz 자료',destination:'#music'});
  for(const track of album.tracks||[]){const tid=add({id:'track:'+(track.catalogSongId||track.id||album.id+':'+track.title),title:track.title,type:'music',subtype:'곡',description:'앨범 수록 정보와 등록된 콘텐츠를 함께 살펴봅니다.',url:album.sourceUrl||album.url,source:album.officialSource?'공식 앨범 소개':album.source||'MusicBrainz 자료',destination:'#music'});link(tid,aid,'수록');
   const key=normalize(track.title);if(!titles.has(key))titles.set(key,[]);if(!titles.get(key).includes(tid))titles.get(key).push(tid);
   if(track.videoId){const vid=add({id:'video:'+track.videoId,title:track.title+' · 연결 영상',type:'video',subtype:'등록 영상',description:track.channel||'프로젝트에 등록된 곡의 재생 영상입니다.',url:'https://www.youtube.com/watch?v='+track.videoId,source:track.channel||'등록된 YouTube 영상',destination:'#archive?section=content'});link(tid,vid,'등록 영상');}
  }
 }
 for(const v of videos){if(v.is_demo)continue;add({id:'video:'+v.id,title:v.title,type:'video',subtype:'수집 영상',description:[v.channel_name,v.published_at?.slice(0,10)].filter(Boolean).join(' · '),url:v.url||'https://www.youtube.com/watch?v='+v.id,source:v.channel_name||'YouTube',destination:'#archive?section=content'});}
 for(const c of candidates){const subject=candidateSubjectTitle(c);const cid=add({id:'candidate:'+c.id,title:(c.type==='reentry'?c.title:subject+' · '+(c.chart||'차트'))+(c.current?.week?' · '+c.current.week:''),type:'achievement',subtype:c.type==='reentry'?'재진입':'순위 변화',description:c.reason||'두 주차 차트 기록 비교',candidate:c,url:c.current?.source_url,source:c.current?.source_name||'차트 원문',destination:'#achievements'});for(const tid of titles.get(normalize(subject))||[])link(tid,cid,'차트 기록');}
 for(const row of activities){if(!['performance','popup','content'].includes(row.section))continue;const isVideo=row.section==='content';const id=add({id:isVideo&&row.videoId?'video:'+row.videoId:'activity:'+row.id,title:row.title,type:isVideo?'video':'activity',subtype:row.subtype||'활동 기록',description:row.record||row.description||'등록된 활동 자료',url:row.url,source:row.source||'등록 자료',destination:'#archive'});
  if(row.collection_provider==='official_youtube_feed'){
   nodes.set(id,{...nodes.get(id),evidenceId:row.id,subtype:row.subtype,description:row.record,source:row.source,url:row.url});
   if(row.videoId&&nodes.has('video:'+row.videoId))link(id,'video:'+row.videoId,'공식 관련 영상');
  }
  const title=normalize(row.title);for(const [key,ids] of titles){if(key.length>=5&&title.includes(key))for(const tid of ids)link(tid,id,'자료 제목 언급');}
 }
 return {nodes:[...nodes.values()],edges:[...edges.values()]};
}
export function neighborhood(graph,id){return graph.edges.filter(e=>e.source===id||e.target===id).map(e=>({edge:e,node:graph.nodes.find(n=>n.id===(e.source===id?e.target:e.source))})).filter(r=>r.node);}
export function findGraphNodes(graph,query='',category='all'){
 const q=normalize(query),degree=new Map();for(const e of graph.edges){degree.set(e.source,(degree.get(e.source)||0)+1);degree.set(e.target,(degree.get(e.target)||0)+1);}
 return graph.nodes.filter(n=>(category==='all'||n.type===category)&&(!q||normalize(n.title).includes(q))).sort((a,b)=>(normalize(b.title)===q?1:0)-(normalize(a.title)===q?1:0)||(q?(degree.get(b.id)||0)-(degree.get(a.id)||0):0)||a.title.localeCompare(b.title));
}

// Visible labels are deliberately shorter than the full title in the inspector.
export function starLabel(node){
 let title=String(node.title||'자료');
 if(node.type==='achievement')return title.split(/\s*·\s*/)[0].slice(0,14)+' · 차트';
 title=title.replace(/^\s*\[(?:PREVIEW|BANGTAN BOMB|EPISODE|CHOREOGRAPHY)\]\s*/i,'').replace(/^BTS\s*(?:\([^)]*\)\s*)?/i,'').replace(/\s*·\s*연결 영상$/,' · 영상').replace(/\s*(?:Official\s*)?(?:MV|M\/V|Music Video)\b.*$/i,' · MV');
 if(/WORLD TOUR/i.test(title))title=title.replace(/WORLD TOUR\s*/i,'').replace(/IN\s+([A-Z ]+).*$/i,'$1');
 title=title.replace(/[‘’“”]/g,'').trim()||node.title;
 return [...title].length>14?[...title].slice(0,13).join('')+'…':title;
}
export function graphChanges(previous,graph){
 const nodes=new Map(graph.nodes.map(n=>[n.id,JSON.stringify(n)]));
 const edges=new Set(graph.edges.map(e=>`${e.source}|${e.target}|${e.label}`));
 const added=[],changed=[];
 if(previous){for(const [id,value] of nodes){if(!previous.nodes.has(id))added.push(id);else if(previous.nodes.get(id)!==value)changed.push(id);}
 for(const edge of graph.edges){const key=`${edge.source}|${edge.target}|${edge.label}`;if(!previous.edges.has(key)){for(const id of [edge.source,edge.target])if(!added.includes(id)&&!changed.includes(id))changed.push(id);}}}
 return {snapshot:{nodes,edges},added,changed};
}
export function graphViewNodes(graph,selectedId,results,expanded=false,updates={}){
 const related=neighborhood(graph,selectedId).slice(0,expanded?10:5);
 const seen=new Set([selectedId,...related.map(r=>r.node.id)]);
 const extra=[];
 for(const node of graph.nodes){if(updates[node.id]&&!seen.has(node.id)){extra.push({...node,update:updates[node.id]});seen.add(node.id);if(extra.length===3)break;}}
 const other=results.filter(n=>!seen.has(n.id)).slice(0,Math.max(0,3-extra.length));
 return [...related.map(r=>({...r.node,relation:r.edge.label})),...extra.map(n=>({...n,unlinked:true})),...other.map(n=>({...n,unlinked:true}))];
}

// All real nodes remain visible. Connected components form constellations;
// cached coordinates keep existing stars still when a poll adds records.
export function layoutGalaxy(graph, previous=new Map()) {
 const byId=new Map(graph.nodes.map(n=>[n.id,n])),adj=new Map(graph.nodes.map(n=>[n.id,[]]));
 for(const e of graph.edges)if(byId.has(e.source)&&byId.has(e.target)){adj.get(e.source).push(e.target);adj.get(e.target).push(e.source);}
 const seen=new Set(),groups=[];
 for(const n of graph.nodes)if(!seen.has(n.id)){const ids=[n.id];seen.add(n.id);for(let i=0;i<ids.length;i++)for(const next of adj.get(ids[i]))if(!seen.has(next)){seen.add(next);ids.push(next);}groups.push(ids);}
 groups.sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0]));
 const placed=new Map();let area=0;const total=graph.nodes.length||1;
 groups.forEach((ids,g)=>{
  const fraction=(area+ids.length/2)/total;area+=ids.length;
  const angle=g*2.399963, radius=groups.length===1?0:Math.sqrt(fraction)*235;
  const center={x:500+Math.cos(angle)*radius*1.65,y:310+Math.sin(angle)*radius};
  const hub=[...ids].sort((a,b)=>adj.get(b).length-adj.get(a).length||a.localeCompare(b))[0];
  ids.sort((a,b)=>a===hub?-1:b===hub?1:a.localeCompare(b));
  ids.forEach((id,i)=>{
   const cached=previous.get(id);let pos=cached;
   if(!pos){const existing=adj.get(id).map(key=>previous.get(key)).filter(Boolean);const base=existing[0]||center;
    const r=existing.length?20+Math.sqrt(i)*3:i===0?0:12+Math.sqrt(i)*9;
    pos={x:Math.max(35,Math.min(965,base.x+Math.cos(i*2.399963)*r*1.3)),y:Math.max(45,Math.min(575,base.y+Math.sin(i*2.399963)*r))};}
   placed.set(id,{...byId.get(id),x:pos.x,y:pos.y,degree:adj.get(id).length});
  });
 });
 // Keep initial click targets distinct too. On later polls only move new stars.
 const points=[...placed.values()];
 for(let step=0;step<32;step++)for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
  const a=points[i],b=points[j],fixedA=previous.has(a.id),fixedB=previous.has(b.id);if(fixedA&&fixedB)continue;
  let dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>11||Math.abs(dy)>11)continue;let d=Math.hypot(dx,dy);if(d>=11)continue;
  if(d<.001){const angle=(i*31+j)*2.399963;dx=Math.cos(angle);dy=Math.sin(angle);d=1;}
  const push=(11-d)/(fixedA||fixedB?1:2),ux=dx/d,uy=dy/d;
  if(!fixedA){a.x-=ux*push;a.y-=uy*push;}if(!fixedB){b.x+=ux*push;b.y+=uy*push;}
 }
 return placed;
}

// Keep the world point under the pointer fixed while changing scale.
export function zoomGalaxyView(view,nextZoom,anchor={x:500,y:310}){
 const zoom=Math.max(.65,Math.min(6,nextZoom)),ratio=zoom/view.zoom;
 return {zoom,pan:{x:anchor.x-500-(anchor.x-500-view.pan.x)*ratio,y:anchor.y-310-(anchor.y-310-view.pan.y)*ratio}};
}

// A small local lens separates nearby click targets without hiding the overview.
export function separateNearbyStars(positions,focusId){
 const focus=positions.get(focusId);if(!focus)return positions;
 const near=[...positions.values()].filter(n=>Math.hypot(n.x-focus.x,n.y-focus.y)<110).map(n=>({...n}));
 const anchor=near.find(n=>n.id===focusId);
 for(let step=0;step<24;step++)for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){
  const a=near[i],b=near[j];let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  if(d>=13)continue;if(d<.001){const angle=(i*31+j)*2.399963;dx=Math.cos(angle);dy=Math.sin(angle);d=1;}
  const push=(13-d)*.52,ux=dx/d,uy=dy/d;
  if(a.id!==focusId){a.x-=ux*push;a.y-=uy*push;}if(b.id!==focusId){b.x+=ux*push;b.y+=uy*push;}
 }
 if(anchor){anchor.x=focus.x;anchor.y=focus.y;}
 const next=new Map(positions);for(const n of near)next.set(n.id,n);return next;
}

// Resolve overlapping star/link targets in CSS pixels, independent of zoom.
export function nearestRadarStar(points, pointer, radius=22){
 let nearest=null,distance=radius;
 for(const point of points){const d=Math.hypot(point.x-pointer.x,point.y-pointer.y);
  if(d<=distance){nearest=point.id;distance=d;}}
 return nearest;
}
