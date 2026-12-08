const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export const graphTypes = { music:'음악', video:'영상', activity:'활동', achievement:'성과' };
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
 for(const c of candidates){const cid=add({id:'candidate:'+c.id,title:c.title.split(/\s*·\s*/)[0]+' · '+(c.chart||'차트'),type:'achievement',subtype:'순위 변화',description:c.reason||'두 주차 차트 기록 비교',candidate:c,url:c.current?.source_url,source:c.current?.source_name||'차트 원문',destination:'#achievements'});for(const tid of titles.get(normalize(c.title.split(/\s*·\s*/)[0]))||[])link(tid,cid,'차트 기록');}
 for(const row of activities){if(!['performance','popup','content'].includes(row.section))continue;const isVideo=row.section==='content';const id=add({id:isVideo&&row.videoId?'video:'+row.videoId:'activity:'+row.id,title:row.title,type:isVideo?'video':'activity',subtype:row.subtype||'활동 기록',description:row.record||row.description||'등록된 활동 자료',url:row.url,source:row.source||'등록 자료',destination:'#archive'});
  const title=normalize(row.title);for(const [key,ids] of titles){if(key.length>=5&&title.includes(key))for(const tid of ids)link(tid,id,'자료 제목 언급');}
 }
 return {nodes:[...nodes.values()],edges:[...edges.values()]};
}
export function neighborhood(graph,id){return graph.edges.filter(e=>e.source===id||e.target===id).map(e=>({edge:e,node:graph.nodes.find(n=>n.id===(e.source===id?e.target:e.source))})).filter(r=>r.node);}
export function findGraphNodes(graph,query='',category='all'){
 const q=normalize(query);return graph.nodes.filter(n=>(category==='all'||n.type===category)&&(!q||normalize(n.title).includes(q))).sort((a,b)=>(normalize(b.title)===q?1:0)-(normalize(a.title)===q?1:0)||a.title.localeCompare(b.title));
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
