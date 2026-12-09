import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {buildWindowCatalog} from './era-window-data.js';
import {useMusicArchive} from './music-archive.jsx';
import {externalSourceURL} from './research.jsx';
import {buildContent} from './archive-content.js';
import {buildRadarGraph,findGraphNodes,graphTypes,neighborhood,starLabel,graphChanges,edgeKey,layoutGalaxy,zoomGalaxyView,separateNearbyStars,nearestRadarStar} from './radar-graph.js';
import {GalaxyMesh} from './radar-mesh.jsx';
import './radar.css';
import {RadarCandidateEvidence} from './radar-candidate-evidence.jsx';
const statusLabels={pending:'검토 대기',investigating:'검토 중',resolved:'검토 완료'};
function useLiveGraph(){
 const [state,setState]=useState({candidates:[],videos:[],catalog:[],music:null,updated:null,status:'loading',failures:[],changed:[],radarMeta:null});
 const known=useRef(null);
 useEffect(()=>{let active=true,timer,controller;
  async function refresh(){controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
   const specs=[['candidates','/api/radar','records'],['videos','/api/videos','videos'],['catalog','/api/search/catalog',null],['music','/api/music','albums']];
   const results=await Promise.allSettled(specs.map(async([key,url,field])=>{const response=await fetch(url,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error(key);const body=await response.json();const rows=field?body[field]:body;if(!Array.isArray(rows))throw Error(key);return [key,key==='music'?body:rows,key==='candidates'?{warnings:body.warnings||[],counts:body.data_source_counts||{},databaseState:body.database_state}:null];}));
   clearTimeout(timeout);if(!active)return;
   const patch={},failures=[];results.forEach((r,i)=>{if(r.status==='fulfilled'){patch[r.value[0]]=r.value[1];if(r.value[0]==='candidates')patch.radarMeta=r.value[2];}else failures.push(specs[i][0]);});
   const next=new Map(Object.entries(patch).filter(([key])=>key!=='music'&&key!=='radarMeta').flatMap(([key,rows])=>rows.map(row=>[key+':'+row.id,JSON.stringify(row)])));
   const changed=known.current?[...next].filter(([id,v])=>known.current.get(id)!==v).map(([id])=>id):[];
   // Retain last successful signatures when a source temporarily fails.
   known.current=new Map([...(known.current||[]),...next]);
   setState(old=>{const stable=Object.fromEntries(Object.entries(patch).map(([key,value])=>[key,JSON.stringify(old[key])===JSON.stringify(value)?old[key]:value]));return {...old,...stable,failures,status:failures.length===specs.length?'error':failures.length?'partial':'ready',updated:Object.keys(patch).length?new Date():old.updated,changed};});
   timer=setTimeout(refresh,15000);
  }refresh();return()=>{active=false;clearTimeout(timer);controller?.abort();};
 },[]);return state;
}
const positions=[{x:690,y:170},{x:805,y:310},{x:690,y:475},{x:390,y:470},{x:210,y:215},{x:460,y:135},{x:870,y:440},{x:220,y:410},{x:570,y:530},{x:840,y:110},{x:105,y:320},{x:400,y:75},{x:930,y:245},{x:170,y:95}];
const trim=(s,max=20)=>s.length>max?s.slice(0,max-1)+'…':s;
export function RadarCandidates({candidateId,compact=false}){
 const glowId=useId().replace(/:/g,'');const music=useMusicArchive(),live=useLiveGraph();
 const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[selectedId,setSelectedId]=useState(candidateId?'candidate:'+candidateId:''),[selectedEdge,setSelectedEdge]=useState('');
 const [keyboardNav,setKeyboardNav]=useState(false),[dragging,setDragging]=useState(false);
 const [paused,setPaused]=useState(false),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0}),[updates,setUpdates]=useState({});
 const svgRef=useRef(null),viewRef=useRef({zoom,pan});viewRef.current={zoom,pan};
 const moved=useRef(false),pointerType=useRef("mouse");
 const drag=useRef(null),previousGraph=useRef(null),layoutCache=useRef(new Map()),baseline=useRef(false);
 const albums=useMemo(()=>live.music?buildWindowCatalog(live.music):music?.albums||[],[live.music,music?.albums]);
 const graph=useMemo(()=>buildRadarGraph(albums,live.videos,live.candidates,buildContent(live.catalog,[])),[albums,live.videos,live.candidates,live.catalog]);
 const basePositions=useMemo(()=>layoutGalaxy(graph,layoutCache.current),[graph]);
 const placed=useMemo(()=>separateNearbyStars(basePositions,selectedId),[basePositions,selectedId]);
 useEffect(()=>{layoutCache.current=basePositions;},[basePositions]);
 useEffect(()=>{if(!live.updated)return;const diff=graphChanges(previousGraph.current,graph);previousGraph.current=diff.snapshot;
  if(!baseline.current){if(live.status==='ready')baseline.current=true;return;}
  const now=Date.now();setUpdates(old=>{const next={...old};for(const id of diff.added)next[id]={kind:'new',at:now};for(const id of diff.changed)next[id]={kind:next[id]?.kind||'changed',at:now};return next;});
 },[graph,live.updated,live.status]);
 const results=useMemo(()=>findGraphNodes(graph,query,category),[graph,query,category]);
 const matchIds=new Set(results.map(n=>n.id));const selected=graph.nodes.find(n=>n.id===selectedId);
 const related=selected?neighborhood(graph,selected.id):[];const neighbors=new Set([selectedId,...related.map(r=>r.node.id)]);
 const edge=graph.edges.find(e=>edgeKey(e)===selectedEdge),edgeSource=edge?placed.get(edge.source):null,edgeTarget=edge?placed.get(edge.target):null;
 const updateRows=graph.nodes.filter(n=>updates[n.id]).sort((a,b)=>updates[b.id].at-updates[a.id].at);
 function reset(){setSelectedId('');setSelectedEdge('');setQuery('');setCategory('all');setZoom(1);setPan({x:0,y:0});}
 function applyView(view){viewRef.current=view;setZoom(view.zoom);setPan(view.pan);}
 function changeZoom(next,anchor){applyView(zoomGalaxyView(viewRef.current,next,anchor));}
 function choose(id){locate(id);}
 function locate(id){setSelectedId(id);setSelectedEdge('');const p=basePositions.get(id);if(p){const z=Math.max(viewRef.current.zoom,compact?2:2.8);applyView({zoom:z,pan:{x:(500-p.x)*z,y:(310-p.y)*z}});}}
 useEffect(()=>{const svg=svgRef.current;if(!svg)return;
  function wheel(event){event.preventDefault();const matrix=svg.getScreenCTM();if(!matrix)return;
   const anchor=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
   const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?svg.clientHeight:1);
   const next=zoomGalaxyView(viewRef.current,viewRef.current.zoom*Math.exp(-Math.max(-300,Math.min(300,pixels))*.0014),anchor);
   viewRef.current=next;setZoom(next.zoom);setPan(next.pan);
  }
  svg.addEventListener('wheel',wheel,{passive:false});return()=>svg.removeEventListener('wheel',wheel);
 },[]);
 function selectPointerStar(event){
  if(event.detail===0)return; // Keep Enter/Space activation on its focused control.
  if(moved.current){event.stopPropagation();return;}
  const points=[...svgRef.current.querySelectorAll('[data-radar-id]')].map(node=>{
   const matrix=node.getScreenCTM();return matrix?{id:node.dataset.radarId,x:matrix.e,y:matrix.f}:null;
  }).filter(Boolean);
  const id=nearestRadarStar(points,{x:event.clientX,y:event.clientY},pointerType.current==='mouse'?10:22);
  if(id){event.stopPropagation();choose(id);}
 }
 function explain(e){setSelectedEdge(edgeKey(e));setSelectedId(e.source);}
 const candidate=selected?.candidate;
 const reentry=candidate?.type==='reentry';
 const observations=reentry?[candidate.last_ranked,candidate.previous,candidate.current]:candidate?[candidate.previous,candidate.current]:[];
 const sourceLinks=candidate?observations.map(s=>({title:`${s.source_name||'차트'} · ${s.week||'날짜 미등록'}${reentry?` · ${s.rank===null?'순위권 밖':s.rank+'위'}`:''}`,url:s.source_url,id:s.id})):selected?[{title:selected.source||'자료 출처',url:selected.url}]:[];
 const stage=<div className={'rg-stage rg-path-stage rg-galaxy-stage'+(paused?' rg-paused':'')}><GalaxyMesh paused={paused}/><div className="rg-data-hint">{compact?(selected?`직접 연결 ${related.length}개`:`자료 ${graph.nodes.length}개 · 연결 ${graph.edges.length}개`):selected?`${starLabel(selected)} · 직접 연결 ${related.length}개`:`전체 ${graph.nodes.length}개의 별 · ${graph.edges.length}개의 연결`}{query&&` · 검색 ${results.length}개`}</div>
 <svg ref={svgRef} viewBox="0 0 1000 620" role="group" aria-label="전체 자료의 별과 실제 연결" onClickCapture={selectPointerStar} onPointerDown={e=>{moved.current=false;pointerType.current=e.pointerType;if(e.target.closest('[role=button]'))return;setDragging(true);const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse());drag.current={clientX:e.clientX,clientY:e.clientY,x:point.x,y:point.y,pan:viewRef.current.pan};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(drag.current){if(Math.hypot(e.clientX-drag.current.clientX,e.clientY-drag.current.clientY)>6)moved.current=true;const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse());const next={zoom:viewRef.current.zoom,pan:{x:drag.current.pan.x+point.x-drag.current.x,y:drag.current.pan.y+point.y-drag.current.y}};applyView(next);}}} onPointerUp={()=>{drag.current=null;setDragging(false);}} onPointerCancel={()=>{drag.current=null;setDragging(false);}}>
 <defs><radialGradient id={glowId}><stop stopColor="#fff"/><stop offset=".18" stopColor="#fff0ff"/><stop offset=".4" stopColor="#d47bff" stopOpacity=".8"/><stop offset="1" stopColor="#9225ef" stopOpacity="0"/></radialGradient></defs><g className={'rg-camera'+(dragging?' rg-camera-dragging':'')} style={{transform:`translate(${500+pan.x}px, ${310+pan.y}px) scale(${zoom}) translate(-500px, -310px)`}} transform={`translate(${500+pan.x} ${310+pan.y}) scale(${zoom}) translate(-500 -310)`}>
 {graph.edges.map(e=>{const a=placed.get(e.source),b=placed.get(e.target);if(!a||!b)return null;const active=selected&&(e.source===selectedId||e.target===selectedId);return <g key={edgeKey(e)} className={`rg-link rg-path-link ${selected?(active?'rg-route-active':'rg-route-muted'):'rg-overview-link'}`} role="button" tabIndex={compact?-1:0} aria-label={`연결 이유 ${starLabel(a)} · ${starLabel(b)} · ${e.label}`} onClick={()=>explain(e)} onKeyDown={ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();explain(e);}}}><line className="rg-link-hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y}/><line className="rg-edge-visible" x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>{edgeKey(e)===selectedEdge&&<text x={(a.x+b.x)/2} y={(a.y+b.y)/2-7} textAnchor="middle">{e.label}</text>}{active&&!paused&&<circle r="1.4"><animateMotion path={`M${a.x},${a.y} L${b.x},${b.y}`} dur="6s" repeatCount="indefinite"/></circle>}</g>;})}
 {[...placed.values()].map(n=>{const focus=n.id===selectedId,lit=selected?neighbors.has(n.id):(query||category!=='all')?matchIds.has(n.id):true;const updated=updates[n.id];const label=focus||updated||(!compact&&(selected?neighbors.has(n.id):query?matchIds.has(n.id):n.degree>=8));return <g key={n.id} transform={`translate(${n.x} ${n.y})`} className={`rg-node rg-overview-node ${focus?'rg-focus':''} ${lit?'rg-route-active':'rg-node-muted'} rg-type-${n.type} ${updated?'rg-new':''}`} role="button" data-radar-id={n.id} tabIndex={compact?-1:0} aria-label={'자료 '+n.title} aria-pressed={focus} onClick={()=>choose(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(n.id);}}}><title>{n.title}</title><circle className="rg-keyboard-ring" r={11/Math.sqrt(zoom)}/><circle r={Math.max(1.5,4.5/zoom)} fill="transparent"/>{(focus||updated||n.degree>=4)&&<circle className="rg-bloom" r={(focus?27:updated?22:12)/Math.sqrt(zoom)} fill={`url(#${glowId})`}/>}{(focus||updated)&&<circle className="rg-data-ring" r={(focus?8:6)/Math.sqrt(zoom)}/>}<circle className="rg-star-core" r={(focus?3.8:n.degree>5?2.8:1.7)/Math.sqrt(zoom)}/>{label&&<text style={{fontSize:(compact?(focus?30:24):(focus?13:10))/Math.sqrt(zoom)}} x="0" y={(focus?-17:-12)/Math.sqrt(zoom)} textAnchor="middle">{starLabel(n)}</text>}{updated&&<text className="rg-update-label" x="9" y="12">{updated.kind==='new'?'NEW':'갱신'}</text>}</g>;})}</g></svg>
 {!graph.nodes.length&&<p className="rg-stage-empty">{live.status==='error'?'자료 연결을 확인해 주세요. 다시 조회합니다.':'연결망 자료를 불러오고 있습니다.'}</p>}
 <div className="rg-controls"><button aria-label="축소" disabled={zoom<=.65} onClick={()=>changeZoom(zoom/1.25)}>−</button><button aria-label="확대" disabled={zoom>=6} onClick={()=>changeZoom(zoom*1.25)}>＋</button><button onClick={reset}>전체 보기</button><button aria-pressed={paused} onClick={()=>setPaused(v=>!v)}>{paused?'▶ 움직임 재생':'Ⅱ 움직임 일시정지'}</button></div><div className="rg-legend">{Object.entries(graphTypes).map(([k,title])=><span key={k}><i className={'rg-dot rg-type-'+k}/>{title}</span>)}</div></div>;
 if(compact)return <div className="rg-page rg-mini-view">
  {stage}
  <div className="mini-radar-status" data-state={live.status} role="status">
   <span><i aria-hidden="true"/>{live.status==='loading'?'자료 연결 중':live.status==='error'?'연결 지연 · 재시도 중':live.status==='partial'?'일부 자료 연결 확인 필요':'자동 확인 중'}</span>
   {live.updated&&<time dateTime={live.updated.toISOString()} title="마지막 자료 확인 시간">{live.updated.toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false})} 확인</time>}
  </div>
  {selected?<div className="mini-radar-selection"><span>{selected.subtype||'선택한 자료'}</span><strong>{selected.title}</strong>{edge&&<small>연결 이유: {edge.label}</small>}</div>:<p className="mini-radar-prompt">별을 눌러 연결 자료를 살펴보세요.</p>}
  {updateRows.length>0&&<details className="mini-radar-updates"><summary>새로 추가·변경된 자료 {updateRows.length}개</summary>{updateRows.slice(0,3).map(n=><button key={n.id} onClick={()=>locate(n.id)}>{n.title}</button>)}</details>}
 </div>;
 const Root=compact?'div':'main';
 return <Root id={compact?undefined:'main'} onPointerDownCapture={()=>setKeyboardNav(false)} onKeyDownCapture={e=>{if(e.key==='Tab'||e.key.startsWith('Arrow'))setKeyboardNav(true);}} className={(compact?'rg-page rg-mini-view':'radar-network rg-page rg-overview')+(keyboardNav?' rg-keyboard':'')}>
 <header className="rg-title"><div><h1>AI 탐사 레이더</h1><p>음악과 활동 사이의 연결을 발견합니다</p></div><section className="rg-counts" aria-label="연결망 자료 현황">{[['전체 별',graph.nodes.length],['음악',graph.nodes.filter(n=>n.type==='music').length],['영상',graph.nodes.filter(n=>n.type==='video').length],['활동',graph.nodes.filter(n=>n.type==='activity').length]].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}</section></header>
 <div className="rg-layout"><aside className="rg-sidebar"><h2>{query?'찾은 별':'은하수 탐색'} <small>{query?results.length:graph.nodes.length}</small></h2>
 {query?<div className="rg-results">{results.slice(0,50).map(n=><button key={n.id} title={n.title} onClick={()=>locate(n.id)} aria-pressed={n.id===selectedId}><i className={'rg-dot rg-type-'+n.type}/><span>{n.title}</span><small>{n.subtype}</small></button>)}{!results.length&&<p className="rg-empty">찾은 별이 없습니다. 전체 연결망은 그대로 표시합니다.</p>}{results.length>50&&<p className="rg-empty">상위 50개 표시 · 검색어를 더 입력해 주세요.</p>}</div>:<><p className="rg-overview-intro">전체 연결망을 둘러보세요.<br/>별을 누르면 주변 관계가 밝아집니다.</p><h3 className="rg-discovery-title">새로 발견한 별</h3><div className="rg-results">{updateRows.filter(n=>updates[n.id].kind==='new').slice(0,20).map(n=><button key={n.id} onClick={()=>locate(n.id)}><i className="rg-dot"/><span>{n.title}</span><small>NEW</small></button>)}{!updateRows.some(n=>updates[n.id].kind==='new')&&<p className="rg-empty">접속 후 새로 들어온 자료가 여기에 나타납니다.</p>}</div></>}
 <p className="rg-side-help">별 선택 → 주변 연결 확인<br/>선 선택 → 연결 이유 확인<br/>검색 → 찾는 별로 이동<br/><span className="rg-resize-tip">오른쪽 아래 모서리를 끌어 너비 조절</span></p></aside>
 <section className="rg-center" aria-label="전체 자료 연결망"><form className="rg-searchbar" onSubmit={e=>{e.preventDefault();if(results[0])locate(results[0].id);}}><label><span aria-hidden="true">⌕</span><input aria-label="별 이름 검색" placeholder="더 궁금한 별을 검색하세요" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" aria-label="검색 초기화" onClick={()=>setQuery('')}>×</button>}</label><button className="rg-find" type="submit" disabled={!query||!results.length}>별 찾기</button><div className="rg-tabs" role="group" aria-label="분야 강조">{[['all','전체'],...Object.entries(graphTypes)].map(([key,title])=><button type="button" key={key} aria-pressed={category===key} onClick={()=>setCategory(key)}>{title}</button>)}</div></form>
 {stage}
 <div className="rg-overview-caption">{selected?'별 클릭으로 주변 확대 · 이 영역에서 휠로 확대·축소 · 빈 공간을 드래그해 이동':'별 클릭으로 주변 확대 · 이 영역에서 휠로 확대·축소 · 빈 공간을 드래그해 이동'}</div></section>
 <aside className="rg-right"><div className="rg-live" role="status">{live.status==='loading'?'자료 연결 중':live.status==='error'?'연결 지연 · 재시도 중':live.status==='partial'?'일부 자료 조회 실패':'자동 확인 · 15초 간격'}<small>{live.updated?'마지막 확인 '+live.updated.toLocaleTimeString('ko-KR',{hour12:false}):'연결망 준비 중'}</small>{live.radarMeta&&<small>순위 후보: DB {live.radarMeta.counts.database??'미확인'}개 · 보관 파일 {live.radarMeta.counts.json??'미확인'}개</small>}{live.radarMeta?.warnings.map(warning=><small key={warning}>{warning}</small>)}{live.failures.includes('candidates')&&<small>이번 후보 조회 실패 · 마지막으로 읽은 후보가 남아 있을 수 있습니다.</small>}</div><div className="rg-update-feed" role="status"><span>{updateRows.length?`접속 후 발견·갱신 ${updateRows.length}개`:'새 자료를 확인하고 있습니다'}</span>{updateRows.slice(0,3).map(n=><button key={n.id} onClick={()=>{setQuery('');setCategory('all');locate(n.id);}}>{updates[n.id].kind==='new'?'새 발견':'자료 갱신'} · {starLabel(n)} →</button>)}</div>
 {edge&&<section className="rg-edge-inspector" aria-label="연결 이유"><header><h2>이렇게 연결됩니다</h2><button aria-label="연결 이유 닫기" onClick={()=>setSelectedEdge('')}>×</button></header><p><b>{starLabel(edgeSource)}</b><span>{edge.label}</span><b>{starLabel(edgeTarget)}</b></p><div>{edge.label==='수록'?'등록된 앨범 수록곡 정보로 연결했습니다.':edge.label==='등록 영상'?'프로젝트에 등록된 곡과 영상 ID의 연결입니다.':edge.label==='공식 관련 영상'?'공식 채널의 같은 영상 ID로 연결했습니다. 실제 행사 일정은 별도 확인이 필요합니다.':edge.label==='차트 기록'?'곡 제목과 저장된 차트 변화 기록을 연결했습니다.':'활동 자료 제목에 곡 이름이 언급되어 연결했습니다. 공연·참여 사실의 확정이나 인과관계를 뜻하지 않습니다.'}</div>{[edgeSource,edgeTarget].filter(n=>externalSourceURL(n.url)).filter((n,i,all)=>all.findIndex(m=>m.url===n.url)===i).map(n=><a key={n.id} href={externalSourceURL(n.url)} target="_blank" rel="noopener noreferrer">{n.source||n.subtype} · 원문 보기 ↗</a>)}</section>}
 <section className="rg-inspector"><h2>선택한 항목</h2>{selected?<><div className="rg-item-title"><h3>{selected.title}</h3><span>{selected.subtype}</span></div><p className="rg-description">{selected.description}</p>{candidate&&<div className="rg-candidate"><b>{reentry?'순위권 밖':`${candidate.previous.rank??'—'}위`} → {candidate.current.rank??'—'}위</b><span>{candidate.previous.week} → {candidate.current.week}</span><small>{statusLabels[candidate.status]||candidate.status} · {reentry?'차트 재진입':'저장된 두 주차 비교'}</small></div>}{candidate&&<RadarCandidateEvidence candidate={candidate} catalog={live.catalog}/>}<h4>관련 콘텐츠 <small>{related.length}</small></h4><div className="rg-related">{related.slice(0,8).map(({node,edge})=><button key={node.id+edge.label} onClick={()=>choose(node.id)}><span className={'rg-dot rg-type-'+node.type}/><span>{node.title}<small>{edge.label} · {node.subtype}</small></span><i>›</i></button>)}{!related.length&&<p>등록된 직접 연결이 없습니다.</p>}</div>{selected.evidenceId&&<a href={"#proof?q="+encodeURIComponent(selected.evidenceId)}>수집 근거 보기 →</a>}<a className="rg-primary" href={selected.destination}>상세페이지 보기 ›</a><button className="rg-expand" onClick={()=>locate(selected.id)}>이 별 주변 확대</button><details className="rg-sources"><summary>출처 확인</summary>{sourceLinks.map((source,i)=><div key={i}>{externalSourceURL(source.url)?<a href={externalSourceURL(source.url)} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>:<span>{source.title} · 주소 미등록</span>}{source.id&&<details><summary>자료 식별번호</summary><small>{source.id}</small></details>}</div>)}<p>연결은 등록된 관계이며 인과관계를 뜻하지 않습니다. 수집 자료는 원문 대조가 필요합니다.</p></details></>:<p className="rg-description">은하수의 별을 눌러 보세요. 연결된 자료와 연결 이유를 여기에서 확인할 수 있습니다.</p>}</section></aside></div><footer className="rg-footer"><span><b>전체 관계 탐색</b><small>처음부터 전체 연결망 표시</small></span><span><b>새 발견</b><small>새로 들어온 자료를 별로 반영</small></span><span><b>필요할 때 검색</b><small>찾은 별의 위치로 이동</small></span><p>별은 등록 자료 · 선은 확인 가능한 관계</p></footer></Root>;
}

// Compatibility for the home mini viewer, which shares this live data source.
export function useRadar(){const data=useLiveGraph();return {...data,records:data.candidates};}
export function Network({records=[],selected,onSelect,onInspect}){
 const focus=records.find(r=>r.id===selected)||records[0];
 return <div className="rn-map rg-mini"><GalaxyMesh paused={false}/><svg viewBox="0 0 1000 620" role="group" aria-label="미니 탐사 연결망">{records.slice(0,8).map((row,i)=>{const p=positions[i];return <g key={row.id} className="rn-node" role="button" tabIndex={0} aria-label={row.title} onClick={()=>{onSelect?.(row.id);onInspect?.({title:row.title});}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(row.id);onInspect?.({title:row.title});}}}><line x1="500" y1="310" x2={p.x} y2={p.y} stroke="#bda0df" strokeWidth="1" opacity=".45"/><circle className="rn-core" cx={p.x} cy={p.y} r={row.id===focus?.id?7:4}/></g>;})}<circle cx="500" cy="310" r="7" fill="#efdcff"/></svg></div>;
}
