import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {buildWindowCatalog} from './era-window-data.js';
import {useMusicArchive} from './music-archive.jsx';
import {externalSourceURL} from './research.jsx';
import {buildContent} from './archive-content.js';
import {buildRadarGraph,findGraphNodes,graphTypes,neighborhood,starLabel,graphChanges,graphViewNodes} from './radar-graph.js';
import {GalaxyMesh} from './radar-mesh.jsx';
import './radar.css';
const statusLabels={pending:'검토 대기',investigating:'검토 중',resolved:'검토 완료'};
function useLiveGraph(){
 const [state,setState]=useState({candidates:[],videos:[],catalog:[],music:null,updated:null,status:'loading',failures:[],changed:[]});
 const known=useRef(null);
 useEffect(()=>{let active=true,timer,controller;
  async function refresh(){controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
   const specs=[['candidates','/api/radar','records'],['videos','/api/videos','videos'],['catalog','/api/search/catalog',null],['music','/api/music','albums']];
   const results=await Promise.allSettled(specs.map(async([key,url,field])=>{const response=await fetch(url,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error(key);const body=await response.json();const rows=field?body[field]:body;if(!Array.isArray(rows))throw Error(key);return [key,key==='music'?body:rows];}));
   clearTimeout(timeout);if(!active)return;
   const patch={},failures=[];results.forEach((r,i)=>{if(r.status==='fulfilled')patch[r.value[0]]=r.value[1];else failures.push(specs[i][0]);});
   const next=new Map(Object.entries(patch).filter(([key])=>key!=='music').flatMap(([key,rows])=>rows.map(row=>[key+':'+row.id,JSON.stringify(row)])));
   const changed=known.current?[...next].filter(([id,v])=>known.current.get(id)!==v).map(([id])=>id):[];
   // Retain last successful signatures when a source temporarily fails.
   known.current=new Map([...(known.current||[]),...next]);
   setState(old=>({...old,...patch,failures,status:failures.length===specs.length?'error':failures.length?'partial':'ready',updated:Object.keys(patch).length?new Date():old.updated,changed}));
   timer=setTimeout(refresh,15000);
  }refresh();return()=>{active=false;clearTimeout(timer);controller?.abort();};
 },[]);return state;
}
const positions=[{x:690,y:170},{x:805,y:310},{x:690,y:475},{x:390,y:470},{x:210,y:215},{x:460,y:135},{x:870,y:440},{x:220,y:410},{x:570,y:530},{x:840,y:110},{x:105,y:320},{x:400,y:75},{x:930,y:245},{x:170,y:95}];
const trim=(s,max=20)=>s.length>max?s.slice(0,max-1)+'…':s;
export function RadarCandidates({candidateId,compact=false}){
 const glowId=useId().replace(/:/g,'');
 const music=useMusicArchive(),live=useLiveGraph();
 const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[selectedId,setSelectedId]=useState(candidateId?'candidate:'+candidateId:''),[expanded,setExpanded]=useState(false),[paused,setPaused]=useState(false),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const drag=useRef(null);
 const albums=useMemo(()=>live.music?buildWindowCatalog(live.music):music?.albums||[],[live.music,music?.albums]);
 const graph=useMemo(()=>buildRadarGraph(albums,live.videos,live.candidates,buildContent(live.catalog,[])),[albums,live.videos,live.candidates,live.catalog]);
 const previousGraph=useRef(null);const [updates,setUpdates]=useState({});
 useEffect(()=>{if(!live.updated)return;const diff=graphChanges(previousGraph.current,graph);previousGraph.current=diff.snapshot;const now=Date.now();setUpdates(old=>{const next=Object.fromEntries(Object.entries(old).filter(([,v])=>now-v.at<45000));for(const id of diff.added)next[id]={kind:'new',at:now};for(const id of diff.changed)if(!next[id]||next[id].kind!=='new')next[id]={kind:'changed',at:now};return next;});},[graph,live.updated]);
 const results=useMemo(()=>findGraphNodes(graph,query,category),[graph,query,category]);
 const selected=graph.nodes.find(n=>n.id===selectedId)||results.find(n=>n.title==='Dynamite'&&n.subtype==='곡')||results[0];
 const related=selected?neighborhood(graph,selected.id):[];
 const viewNodes=graphViewNodes(graph,selected?.id,results,expanded,updates).filter(n=>!compact||!n.unlinked||updates[n.id]).slice(0,compact?3:14).map((n,i)=>({...n,...positions[i]}));
 useEffect(()=>{if(candidateId)setSelectedId('candidate:'+candidateId);},[candidateId]);
 function choose(id){setSelectedId(id);setExpanded(false);}
 function search(value){setQuery(value);setSelectedId('');setExpanded(false);setPan({x:0,y:0});}
 function filter(key){setCategory(key);setSelectedId('');setExpanded(false);}
 const candidate=selected?.candidate;
 const recentlyChanged = n => Boolean(updates[n.id]);
 const updateRows=graph.nodes.filter(n=>updates[n.id]);
 const sourceLinks=candidate?[candidate.previous,candidate.current].map(s=>({title:`${s.source_name||'차트'} · ${s.week||'날짜 미제공'}`,url:s.source_url,id:s.id})):selected?[{title:selected.source||'자료 출처',url:selected.url}]:[];
 const Root=compact?"div":"main";
 return <Root id={compact?undefined:"main"} className={compact?"rg-page rg-mini-view":"radar-network rg-page"}><header className="rg-title"><div><h1>AI 탐사 레이더</h1><p>음악과 활동 사이의 연결을 발견합니다</p></div><section aria-label="연결 자료 집계" className="rg-counts">{[['탐사 후보',!live.updated||live.failures.includes('candidates')?null:live.candidates.length],['음악',graph.nodes.filter(n=>n.type==='music').length],['영상',graph.nodes.filter(n=>n.type==='video').length],['활동',graph.nodes.filter(n=>n.type==='activity').length]].map(([label,value])=><div key={label}><span>{label}</span><b>{value===null?'—':value}</b></div>)}</section></header>
 <div className="rg-layout"><aside className="rg-sidebar"><h2>탐색 결과 <small>{results.length}</small></h2><nav aria-label="자료 분야">{Object.entries(graphTypes).map(([key,title])=><button key={key} aria-pressed={category===key} onClick={()=>filter(category===key?'all':key)}><span>{key==='music'?'♫':key==='video'?'▷':key==='activity'?'▦':'▥'}</span>{title}<i>›</i></button>)}</nav><div className="rg-results" aria-label="검색 결과 목록">{results.slice(0,expanded?60:20).map(n=><button key={n.id} title={n.title} aria-pressed={selected?.id===n.id} onClick={()=>choose(n.id)}><span className={'rg-dot rg-type-'+n.type}/><span>{starLabel(n)}</span><small>{n.subtype}</small></button>)}{!results.length&&<p className="rg-empty">일치하는 자료가 없습니다.</p>}{results.length>20&&!expanded&&<button onClick={()=>setExpanded(true)}>결과 더 보기</button>}</div><p className="rg-side-help">ⓘ 항목을 선택해<br/>연결을 펼쳐보세요.</p></aside>
 <section className="rg-center" aria-label="데이터 은하수"><div className="rg-searchbar"><label><span aria-hidden="true">⌕</span><input aria-label="연결망 검색" value={query} onChange={e=>search(e.target.value)} placeholder="곡·앨범·영상·활동 검색"/>{query&&<button aria-label="검색 지우기" onClick={()=>search('')}>×</button>}</label><div className="rg-tabs" role="group" aria-label="분야 필터">{[['all','전체'],...Object.entries(graphTypes)].map(([key,title])=><button key={key} aria-pressed={category===key} onClick={()=>filter(key)}>{title}</button>)}</div></div>
 <div className={'rg-stage'+(paused?' rg-paused':'')}><GalaxyMesh paused={paused}/><div className="rg-data-hint">{compact?'◎ 테두리 별을 선택하세요':'◎ 테두리·이름이 있는 별은 실제 자료입니다'}</div><svg viewBox="0 0 1000 620" role="group" aria-label="선택한 자료와 관련 콘텐츠 연결망" onPointerDown={e=>{if(e.target.closest('[role=button]'))return;drag.current={x:e.clientX,y:e.clientY,pan};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(drag.current)setPan({x:drag.current.pan.x+(e.clientX-drag.current.x)*1.2,y:drag.current.pan.y+(e.clientY-drag.current.y)*1.2});}} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
 <defs><radialGradient id={glowId}><stop stopColor="#ffffff"/><stop offset=".12" stopColor="#fff4ff"/><stop offset=".26" stopColor="#edb6ff" stopOpacity=".95"/><stop offset=".48" stopColor="#bb4fff" stopOpacity=".64"/><stop offset=".74" stopColor="#8b20ef" stopOpacity=".22"/><stop offset="1" stopColor="#8b20ef" stopOpacity="0"/></radialGradient></defs><g transform={`translate(${500+pan.x} ${310+pan.y}) scale(${zoom}) translate(-500 -310)`}>
 {selected&&viewNodes.filter(n=>!n.unlinked).map((n,i)=><g key={'edge:'+n.id} className="rg-link"><line x1="500" y1="330" x2={n.x} y2={n.y}/><text x={(500+n.x)/2} y={(330+n.y)/2-9} textAnchor="middle">{n.relation}</text>{!paused&&<circle r="1.5"><animateMotion path={`M500,330 L${n.x},${n.y}`} dur={`${5+i%4}s`} repeatCount="indefinite"/></circle>}</g>)}
 {selected&&[{...selected,x:500,y:330,focus:true},...viewNodes].map(n=><g key={n.id} transform={`translate(${n.x} ${n.y})`} className={`rg-node ${n.focus?'rg-focus':''} rg-type-${n.type} ${recentlyChanged(n)?'rg-new':''}`} role="button" tabIndex={0} aria-label={'선택 '+n.title} aria-pressed={Boolean(n.focus)} onClick={()=>choose(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(n.id);}}}><title>{n.title}</title><circle r="18" fill="transparent"/><circle className="rg-bloom" r={n.focus?34:23} fill={`url(#${glowId})`}/><circle className="rg-data-ring" r={compact?(n.focus?21:17):(n.focus?11:8)}/><circle className="rg-star-core" r={compact?(n.focus?8:6):(n.focus?4:2.8)}/>{n.focus&&<path className="rg-flare" d="M-9 0H9M0-9V9"/>}<text x={n.focus?0:12} y={n.focus?-20:4} textAnchor={n.focus?'middle':'start'}>{compact?trim(starLabel(n),10):starLabel(n)}</text>{updates[n.id]&&<text className="rg-update-label" x="12" y="-14">{updates[n.id].kind==='new'?'NEW':'변경'}</text>}</g>)}</g></svg>
 {!selected&&<p className="rg-stage-empty">{music?.status==='loading'?'음악 자료를 연결하고 있습니다.':'검색 조건에 맞는 자료가 없습니다.'}</p>}
 <div className="rg-controls"><button aria-label="축소" disabled={zoom<=.65} onClick={()=>setZoom(z=>Math.max(.65,z-.15))}>−</button><button aria-label="확대" disabled={zoom>=2} onClick={()=>setZoom(z=>Math.min(2,z+.15))}>＋</button><button onClick={()=>{setZoom(1);setPan({x:0,y:0});}}>전체 보기</button><button aria-pressed={paused} onClick={()=>setPaused(v=>!v)}>{paused?'▷ 움직임 재생':'Ⅱ 움직임 일시정지'}</button></div><div className="rg-legend"><span>◎ 클릭 가능한 자료</span>{Object.entries(graphTypes).map(([key,title])=><span key={key}><i className={'rg-dot rg-type-'+key}/>{title}</span>)}</div></div></section>
 <aside className="rg-right"><div className="rg-live" role="status">{live.status==='loading'?'자료 연결 중':live.status==='error'?'연결 지연 · 재시도':live.status==='partial'?'일부 자료 연결 지연':'↻ 자동 갱신 · 15초'}<small>{live.updated?'조회 '+live.updated.toLocaleTimeString('ko-KR',{hour12:false}):'조회 시각 확인 중'}</small></div><div className="rg-update-feed" role="status"><span>{updateRows.length?`최근 갱신 ${updateRows.length}건`:'새 자료 대기 중'}</span>{updateRows.slice(0,3).map(n=><button key={n.id} onClick={()=>{setQuery('');setCategory('all');choose(n.id);}}>{updates[n.id].kind==='new'?'NEW':'변경'} · {starLabel(n)}</button>)}</div><section className="rg-inspector"><h2>선택한 항목</h2>{selected?<><div className="rg-item-title"><h3>{selected.title}</h3><span>{selected.subtype}</span></div><p className="rg-description">{selected.description}</p>{candidate&&<div className="rg-candidate"><b>{candidate.previous.rank??'—'}위 → {candidate.current.rank??'—'}위</b><span>{candidate.previous.week} → {candidate.current.week}</span><small>{statusLabels[candidate.status]||candidate.status} · 저장된 두 주차 비교</small></div>}<h4>관련 콘텐츠 <small>{related.length}</small></h4><div className="rg-related">{(expanded?related:related.slice(0,5)).map(({node,edge})=><button key={node.id+edge.label} onClick={()=>choose(node.id)}><span className={'rg-dot rg-type-'+node.type}/><span>{trim(node.title,27)}<small>{edge.label} · {node.subtype}</small></span><i>›</i></button>)}{!related.length&&<p>등록된 직접 연결이 없습니다.</p>}</div><a className="rg-primary" href={selected.destination}>상세페이지 보기 ›</a><button className="rg-expand" onClick={()=>setExpanded(v=>!v)}>{expanded?'연결 접기':'연결 더 보기'}</button><details className="rg-sources"><summary>출처 확인</summary>{sourceLinks.map((source,i)=><div key={i}>{externalSourceURL(source.url)?<a href={externalSourceURL(source.url)} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>:<span>{source.title} · 주소 미등록</span>}{source.id&&<details><summary>자료 식별번호</summary><small>{source.id}</small></details>}</div>)}<p>연결은 등록된 관계이며 인과관계를 뜻하지 않습니다. 수집 자료는 원문 대조가 필요합니다.</p></details></>:<p className="rg-description">검색하거나 별을 선택하세요.</p>}</section></aside></div>
 <footer className="rg-footer"><span>♫ <b>음악 연결</b><small>곡과 앨범, 수록 관계를 중심으로</small></span><span>▷ <b>콘텐츠 연결</b><small>등록된 곡·영상 연결</small></span><span>▦ <b>활동 연결</b><small>활동 제목의 곡 언급을 구분</small></span><p>배경 물결은 시각 효과 · 자료 노드만 클릭 가능</p></footer></Root>;
}

// Compatibility for the home mini viewer, which shares this live data source.
export function useRadar(){const data=useLiveGraph();return {...data,records:data.candidates};}
export function Network({records=[],selected,onSelect,onInspect}){
 const focus=records.find(r=>r.id===selected)||records[0];
 return <div className="rn-map rg-mini"><GalaxyMesh paused={false}/><svg viewBox="0 0 1000 620" role="group" aria-label="미니 탐사 연결망">{records.slice(0,8).map((row,i)=>{const p=positions[i];return <g key={row.id} className="rn-node" role="button" tabIndex={0} aria-label={row.title} onClick={()=>{onSelect?.(row.id);onInspect?.({title:row.title});}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(row.id);onInspect?.({title:row.title});}}}><line x1="500" y1="310" x2={p.x} y2={p.y} stroke="#bda0df" strokeWidth="1" opacity=".45"/><circle className="rn-core" cx={p.x} cy={p.y} r={row.id===focus?.id?7:4}/></g>;})}<circle cx="500" cy="310" r="7" fill="#efdcff"/></svg></div>;
}
