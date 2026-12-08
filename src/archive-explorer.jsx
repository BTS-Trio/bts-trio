import React, { useRef, useState } from 'react';
import { Status, useApi, evidenceLink, externalSourceURL } from './research.jsx';
import { members, matchesMember } from './members-data.js';
import { buildContent, filterContent, contentPage, contentDate, contentSections } from './archive-content.js';
import './archive-explorer.css';

const labelOf = row => contentSections.find(([id]) => id === row.section)?.[1] || '활동·콘텐츠';
function Artwork({ row }) {
  const [failed, setFailed] = useState(false);
  const source = row.videoId ? `https://i.ytimg.com/vi/${row.videoId}/hqdefault.jpg` : externalSourceURL(row.image_url || row.thumbnail_url);
  return source && !failed ? <img className="archive-real-art" src={source} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : <span className={`archive-category-art art-${row.section}`} aria-hidden="true"><span>{row.section === 'performance' ? '♫' : row.section === 'popup' ? '◇' : row.section === 'music' ? '◎' : '▷'}</span><small>{labelOf(row)} · 이미지 미등록</small></span>;
}
function Pagination({ current, pages, onChange, label }) {
  const first = Math.max(1, Math.min(current - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);
  return <nav className="archive-pagination" aria-label={label}><button type="button" disabled={current === 1} onClick={() => onChange(current - 1)}>‹ 이전</button>{numbers.map(n => <button key={n} type="button" aria-current={n === current ? 'page' : undefined} onClick={() => onChange(n)}>{n}</button>)}<button type="button" disabled={current === pages} onClick={() => onChange(current + 1)}>다음 ›</button><small>{current} / {pages} 페이지 · 6개씩 표시</small></nav>;
}
function ArchiveResults({ items, loading, failed }) {
  const [page, setPage] = useState(1), [chosen, setChosen] = useState(''), [playing, setPlaying] = useState(false), [evidencePage, setEvidencePage] = useState(1);
  const featureRef = useRef(null);
  const listing = contentPage(items, page);
  const active = listing.rows.find(row => row.key === chosen) || listing.rows[0];
  const evidence = items.flatMap(row => row.evidence);
  const evidenceListing = contentPage(evidence, evidencePage);
  const changePage = n => { setPage(n); setChosen(''); setPlaying(false); };
  const choose = row => { setChosen(row.key); setPlaying(false); featureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return <>
    <div className="archive-section-heading"><span role="status">{items.length}개 활동·콘텐츠</span><span>활동·게시일 최신순</span></div>
    {loading && <Status status="loading" />}
    {failed && <p className="archive-scope-note" role="status">일부 자료를 불러오지 못했습니다. 연결된 자료만 표시합니다. 새로고침해 다시 확인해 주세요.</p>}
    {active && <section ref={featureRef} className="archive-feature" aria-label="선택한 콘텐츠">
      <div className="archive-feature-media">{playing && active.videoId ? <div className="video-player"><iframe key={active.key} title={active.title} src={`https://www.youtube-nocookie.com/embed/${active.videoId}?rel=0`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /><button type="button" onClick={() => setPlaying(false)}>플레이어 닫기</button></div>
        : active.videoId ? <button className="archive-feature-play" type="button" aria-label={`${active.title} 재생`} onClick={() => setPlaying(true)}><Artwork key={active.key} row={active} /><span className="archive-play-symbol">▶ 영상 재생</span></button>
          : <div className="archive-feature-still"><Artwork key={active.key} row={active} /></div>}</div>
      <aside className="archive-feature-info" aria-live="polite"><span className="archive-eyebrow">선택한 콘텐츠 · {active.subtype}</span><h4>{active.title}</h4><p>{active.record || active.description || '공식 채널에 공개된 영상입니다. 재생 버튼으로 감상할 수 있습니다.'}</p><dl>
        <div><dt>{active.event_date || active.date ? '활동일' : '게시일'}</dt><dd>{contentDate(active).slice(0, 10) || '날짜 미등록'}</dd></div>
        <div><dt>참여 멤버</dt><dd>{active.member || active.artist || members.filter(person => matchesMember(active, person)).map(person => person.name).join(', ') || '자료 미등록'}</dd></div>
        {['performance', 'popup'].includes(active.section) && <div><dt>장소</dt><dd>{active.venue || active.location || '자료 미등록'}</dd></div>}
        <div><dt>출처</dt><dd>{active.source || '출처 미등록'}</dd></div></dl>
        {externalSourceURL(active.url) && <a href={externalSourceURL(active.url)} target="_blank" rel="noopener noreferrer">원본 보기 ↗</a>}
        {active.evidence[0] ? <a href={evidenceLink(active.evidence[0].id)}>근거 보기 →</a> : <p className="muted">연결된 근거 기록 없음 · 공식 채널 원본으로 확인하세요.</p>}
        {active.videoId && <p className="muted">재생이 제한되면 원본 링크를 이용해 주세요.</p>}
      </aside>
    </section>}
    <section aria-labelledby="archive-cards-heading"><div className="archive-section-heading"><h3 id="archive-cards-heading">활동 · 콘텐츠</h3><span>카드를 선택하면 위의 영상과 정보가 바뀝니다.</span></div>
      <ul className="archive-activity-grid">{listing.rows.map(row => <li key={row.key}><button type="button" aria-pressed={active?.key === row.key} onClick={() => choose(row)}><Artwork row={row} /><span className="archive-activity-body"><small>{row.subtype}</small><strong>{row.title}</strong><span>{row.record || row.description || row.source}</span><small>{contentDate(row).slice(0, 10) || '날짜 미등록'} · {row.source || '출처 미등록'}</small><b>선택해서 보기 →</b></span></button></li>)}</ul>
      {!items.length && !loading && <p role="status">조건에 맞는 활동·콘텐츠가 없습니다. 검색어나 분류·멤버·연도를 변경해 주세요.</p>}
      {items.length > 0 && <Pagination {...listing} label="활동·콘텐츠 페이지" onChange={changePage} />}
    </section>
    <details className="archive-evidence-list archive-evidence-fold"><summary>출처 · 근거 기록 펼치기 <small>선택한 조건의 등록 기록 {evidence.length}건</small></summary><p>등록 자료의 근거 페이지와 원문 링크입니다. 공식 채널 영상의 원본 링크는 위의 선택한 콘텐츠에서 확인할 수 있습니다.</p>
      <div className="archive-table-scroll"><table><caption className="archive-table-caption">출처 · 근거 기록</caption><thead><tr><th scope="col">날짜</th><th scope="col">기록 제목</th><th scope="col">출처</th><th scope="col">근거 / 원문</th></tr></thead><tbody>{evidenceListing.rows.map(row => <tr key={row.id}><td>{contentDate(row).slice(0, 10) || '날짜 미등록'}</td><th scope="row">{row.title}</th><td>{row.source || '미등록'}<small>{row.review_status === 'source_checked' && row.verified_on ? `출처 확인 ${row.verified_on}` : '검토 필요'}</small></td><td><a href={evidenceLink(row.id)}>{row.id} · 근거 →</a>{externalSourceURL(row.url) && <a href={externalSourceURL(row.url)} target="_blank" rel="noopener noreferrer">원문 ↗</a>}</td></tr>)}</tbody></table></div>
      {evidence.length ? <Pagination {...evidenceListing} label="근거 기록 페이지" onChange={setEvidencePage} /> : <p>현재 조건에 연결된 근거 기록이 없습니다.</p>}
    </details>
  </>;
}
export function ArchiveExplorer({ section }) {
  const selected = contentSections.some(([id]) => id === section) ? section : 'all';
  const [query, setQuery] = useState(''), [year, setYear] = useState(''), [member, setMember] = useState('');
  const catalog = useApi('/api/search/catalog'), videos = useApi('/api/videos');
  const all = buildContent(catalog.status === 'ready' ? catalog.data : [], videos.status === 'ready' && Array.isArray(videos.data?.videos) ? videos.data.videos : []);
  const items = filterContent(all, { section: selected, query, year, member });
  const years = [...new Set(all.map(row => contentDate(row).slice(0, 4)).filter(v => /^\d{4}$/.test(v)))].sort().reverse();
  return <div className="archive-explorer">
    <nav className="archive-sections" aria-label="활동콘텐츠·아카이브 분류">{contentSections.map(([id, label]) => <a key={id} href={`#archive?tab=${id}`} aria-current={selected === id ? 'page' : undefined}>{label}</a>)}</nav>
    <div className="archive-toolbar"><label>활동·콘텐츠 검색<input value={query} onChange={e => setQuery(e.target.value)} placeholder="활동명, 멤버, 콘텐츠명, 근거 ID로 검색" /></label><label>참여 멤버<select value={member} onChange={e => setMember(e.target.value)}><option value="">전체 멤버</option>{members.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label>활동·게시 연도<select value={year} onChange={e => setYear(e.target.value)}><option value="">전체 연도</option>{years.map(v => <option key={v}>{v}</option>)}</select></label></div>
    <ArchiveResults key={JSON.stringify([selected, query, year, member])} items={items} loading={catalog.status === 'loading' || videos.status === 'loading'} failed={[catalog, videos].some(result => !['ready', 'loading'].includes(result.status))} />
    <footer className="archive-destination-links"><a href="#music">앨범·수록곡 정보 → 앨범·음악</a><a href="#reports">뉴스·기사 → 보도·분석리포트</a><small>공식 영상은 수집된 공개 목록 기준이며, 세부 분류는 등록 정보와 제목을 기준으로 구분합니다.</small></footer>
  </div>;
}
