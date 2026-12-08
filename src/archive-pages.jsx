import React, { useState } from 'react';
import { evidenceLink, externalSourceURL, Status, useApi } from './research.jsx';
import { OfficialVideos } from './videos.jsx';
import { MusicLibrary } from './music.jsx';
import { LatestNews, useNewsArchive } from './news.jsx';
import { archiveRecords, archiveSection, archiveSections, isAnalysisReport } from './archive-data.js';
import './archive-pages.css';
import { ApprovedArticles } from './approved-articles.jsx';

function SectionLinks({ page, sections, selected }) {
  return <nav className="archive-sections" aria-label={page === 'archive' ? '아카이브 분류' : '보도·분석 리포트 분류'}>
    {sections.map(([id, label]) => <a key={id} href={`#${page}?tab=${id}`} aria-current={selected === id ? 'page' : undefined}>{label}</a>)}
  </nav>;
}

function SourceRecords({ records, title, empty }) {
  const [limit, setLimit] = useState(24);
  return <section className="archive-records" aria-label={title}>
    <h3>{title}</h3>
    <p className="muted" role="status">연결 기록 {records.length}건 · 출처와 검토 상태를 함께 확인하세요.</p>
    {records.length ? <ul className="topic-list">{records.slice(0, limit).map(row => <li key={row.id}>
      <article>
        <a className="archive-card-cover" data-category={archiveSection(row) || 'content'} href={evidenceLink(row.id)} tabIndex={-1} aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M8 14h12l4 5h16v21H8zM8 14V9h12l4 5" /><path d="M19 25h13m-13 6h9" /></svg>
          <span>{archiveSections.find(([id]) => id === archiveSection(row))?.[1] || '자료 기록'}</span>
        </a>
        <div className="archive-card-body">
        <h4><a href={evidenceLink(row.id)}>{row.title}</a></h4>
        <p>{row.record}</p>
        <p className="muted">{row.date || row.event_date || '날짜 미등록'} · {row.source}</p>
        <p className="muted">{row.review_status === 'source_checked' && row.verified_on ? `원문 확인 ${row.verified_on}` : '원문 대조·사람 검토 필요'}</p>
        <div className="archive-actions"><a href={evidenceLink(row.id)}>{row.id} · 근거 상세 →</a>
          {externalSourceURL(row.url) && <a href={externalSourceURL(row.url)} target="_blank" rel="noopener noreferrer">출처 원문 ↗</a>}
        </div>
        </div>
      </article>
    </li>)}</ul> : <p className="muted">{empty || '현재 조건에 맞는 저장 기록이 없습니다.'}</p>}
    {records.length > limit && <button type="button" className="action" onClick={() => setLimit(n => n + 24)}>기록 24개 더 보기</button>}
  </section>;
}

export function ArchivePage({ section = 'all' }) {
  const selected = archiveSections.some(([id]) => id === section) ? section : 'all';
  const [query, setQuery] = useState('');
  const result = useApi('/api/search/catalog');
  const records = result.status === 'ready' ? archiveRecords(result.data, selected, query) : [];
  // Dedicated media views retain playback, album filters and ERA WINDOW integration.
  const activity = records.filter(row => !['video', 'music', 'track', 'album', 'credit', 'release'].includes(row.kind));
  const showVideos = selected === 'all' || selected === 'content';
  const showMusic = selected === 'all' || selected === 'music';
  return <>
    <SectionLinks page="archive" sections={archiveSections} selected={selected} />
    <label className="archive-search">아카이브 통합 검색<input value={query} onChange={e => setQuery(e.target.value)} placeholder="제목·멤버·활동·근거 ID로 검색" /></label>
    <p className="muted">공연·투어, 팝업·전시, 공식 영상·콘텐츠와 음악을 모았습니다. 뉴스·보도자료는 <a href="#reports">보도·분석 리포트</a>에서 확인하세요.</p>
    {result.status !== 'ready' ? <Status status={result.status} />
      : <SourceRecords key={`${selected}:${query}`} records={activity} title={selected === 'all' ? '활동·콘텐츠 기록' : `${archiveSections.find(([id]) => id === selected)[1]} 기록`} />}
    {showVideos && <section className="archive-media"><OfficialVideos searchQuery={query} /></section>}
    {showMusic && <section className="archive-media"><MusicLibrary searchQuery={query} /></section>}
  </>;
}

export function ReportsPage({ section = 'press' }) {
  const selected = ['analysis', 'approved'].includes(section) ? section : 'press';
  const result = useApi('/api/search/catalog');
  const news = useNewsArchive();
  const reportCount = result.status === 'ready' ? result.data.filter(isAnalysisReport).length : null;
  const records = result.status === 'ready' ? result.data.filter(row => selected === 'analysis'
    ? isAnalysisReport(row) : ['press', 'article'].includes(row.kind)) : [];
  return <>
    <SectionLinks page="reports" sections={[[ 'press', '보도·기사' ], [ 'analysis', '분석리포트' ], ['approved', '승인 기사']]} selected={selected} />
    <div className="reports-columns"><div className="reports-main">
    {selected === 'press' && <LatestNews illustrated />}
    {selected === 'approved' && <ApprovedArticles />}
    {selected === 'analysis' && <p className="muted">분석리포트로 분류된 저장 자료를 표시합니다. 기사나 조사 메모를 완성된 분석리포트로 표시하지 않습니다.</p>}
    {selected !== 'approved' && (result.status !== 'ready' ? <Status status={result.status} />
      : (selected === 'analysis' || records.length > 0) && <SourceRecords key={selected} records={records}
        title={selected === 'analysis' ? '분석리포트 목록' : '등록 보도자료'} empty="현재 등록된 분석리포트가 없습니다." />)}
    </div><aside className="report-overview" aria-label="보도·분석 자료 현황">
      <span className="detail-kicker">RESEARCH DESK</span>
      <h3>자료 한눈에 보기</h3>
      <p>보도와 분석을 구분하고, 원문과 근거를 함께 살펴보세요.</p>
      <dl><div><dt>보관 기사</dt><dd>{news.data ? `${news.data.articles.length}건` : '확인 중'}</dd></div>
        <div><dt>등록 분석리포트</dt><dd>{reportCount === null ? '확인 중' : `${reportCount}건`}</dd></div></dl>
      <a className="report-shortcut" href="#reports?tab=analysis">분석리포트 살펴보기 <span aria-hidden="true">↗</span></a>
      {reportCount === 0 && <p className="report-empty-note">분석리포트가 등록되면 이곳에서 이어서 확인할 수 있어요.</p>}
      <a className="report-source-link" href="#sources">데이터와 출처 확인 →</a>
    </aside></div>
  </>;
}
