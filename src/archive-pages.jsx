import React, { useEffect, useState } from 'react';
import { evidenceLink, externalSourceURL, Status, useApi } from './research.jsx';
import { OfficialVideos } from './videos.jsx';
import { MusicLibrary } from './music.jsx';
import { LatestNews, useNewsArchive } from './news.jsx';
import { archiveRecords, archiveSection, archiveSections, isAnalysisReport } from './archive-data.js';
import './archive-pages.css';
import { ArchiveExplorer } from './archive-explorer.jsx';
import { ApprovedArticles } from './approved-articles.jsx';
import { BackToTop } from './back-to-top.jsx';
import { ImpactOverview } from './impact-overview.jsx';

function SectionLinks({ page, sections, selected }) {
  return <nav className="archive-sections" aria-label={page === 'archive' ? '아카이브 분류' : '보도·분석 리포트 분류'}>
    {sections.map(([id, label]) => <a key={id} href={`#${page}?tab=${id}`} aria-current={selected === id ? 'page' : undefined}>{label}</a>)}
  </nav>;
}

function SourceRecords({ records, title, empty }) {
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const visibleRecords = records.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => { if (currentPage > pageCount) setCurrentPage(pageCount); }, [currentPage, pageCount]);
  return <section className="archive-records" aria-label={title}>
    <h3>{title}</h3>
    <p className="muted" role="status">연결 기록 {records.length}건 · 출처와 검토 상태를 함께 확인하세요.</p>
    {records.length ? <ul className="topic-list">{visibleRecords.map(row => <li key={row.id}>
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
    {records.length > 0 && <nav className="archive-pagination" aria-label={`${title} 페이지`}>
      <button type="button" className="action" disabled={currentPage === 1} onClick={() => { setCurrentPage(page => page - 1); document.querySelector('.archive-records')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>‹ 이전</button>
      <span aria-live="polite">{currentPage} / {pageCount} 페이지 · 전체 {records.length}건</span>
      <button type="button" className="action" disabled={currentPage === pageCount} onClick={() => { setCurrentPage(page => page + 1); document.querySelector('.archive-records')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>다음 ›</button>
    </nav>}
  </section>;
}

export function ArchivePage({ section = 'all' }) {
  return <><ArchiveExplorer section={section} />{section === 'all' && <ImpactOverview />}</>;
}

export function ReportsPage({ section = 'press' }) {
  const selected = ['registered', 'analysis', 'approved'].includes(section) ? section : 'press';
  const result = useApi('/api/search/catalog');
  const approved = useApi('/api/articles');
  const news = useNewsArchive();
  const approvedRows = Array.isArray(approved.data?.articles) ? approved.data.articles : [];
  const reports = result.status === 'ready' ? result.data.filter(isAnalysisReport) : [];
  const pressRecords = result.status === 'ready' ? result.data.filter(row => ['press', 'article'].includes(row.kind)) : [];
  const count = value => value === null ? '확인 중' : `${value}건`;
  const reportCount = result.status === 'ready' ? result.data.filter(isAnalysisReport).length : null;
  const records = result.status === 'ready' ? result.data.filter(row => selected === 'analysis'
    ? isAnalysisReport(row) : ['press', 'article'].includes(row.kind)) : [];
  return <>
    <BackToTop />
    <div className="reports-summary" role="status">
      <span>보관 기사 {count(news.data ? news.data.articles.length : null)} · 등록 보도자료 {count(result.status === 'ready' ? pressRecords.length : null)} · 분석리포트 {count(reportCount)} · 승인 기사 {count(approved.status === 'ready' ? approvedRows.length : null)}</span>
      <a href="#sources">데이터·출처 이동 ↗</a>
    </div>
    <SectionLinks page="reports" sections={[[ 'press', '보도·기사' ], ['registered', '등록 보도자료'], [ 'analysis', '분석리포트' ], ['approved', '승인 기사']]} selected={selected} />
    <p className="reports-notice">⚠ 수집된 외부 기사는 사실 검증 전 자료이며, 요약 확인 후 외부 원문으로 이동합니다. 오류나 오래된 데이터가 포함될 수 있습니다.</p>
    <div className="reports-columns"><div className="reports-main">
    {selected === 'press' && <LatestNews />}
    {selected === 'approved' && <ApprovedArticles />}
    {selected === 'analysis' && <p className="muted">분석리포트로 분류된 저장 자료를 표시합니다. 기사나 조사 메모를 완성된 분석리포트로 표시하지 않습니다.</p>}
    {['registered', 'analysis'].includes(selected) && (result.status !== 'ready' ? <Status status={result.status} />
      : <SourceRecords key={selected} records={records}
        title={selected === 'analysis' ? '분석리포트 목록' : '등록 보도자료'} empty={selected === 'analysis' ? '현재 등록된 분석리포트가 없습니다.' : '현재 등록된 보도자료가 없습니다.'} />)}
    </div><aside className="reports-sidebar" aria-label="보도·분석 자료 안내">
      <section className="report-overview">
        <div className="report-card-heading"><h3>승인 기사</h3>{approvedRows.length > 0 && <span className="report-approved-badge">✓ 게시 승인</span>}</div>
        {approved.status !== 'ready' ? <Status status={approved.status} /> : approvedRows[0] ? <>
          <p>게시 승인 {approvedRows[0].approval.approved_on}</p>
          <h4>{approvedRows[0].title}</h4>
          <p className="report-excerpt">{approvedRows[0].paragraphs[0]?.text}</p>
        </> : <p>현재 게시된 승인 기사가 없습니다.</p>}
        <a className="report-shortcut" href="#reports?tab=approved">기사 본문 읽기 →</a>
      </section>
      <section className="report-overview">
        <div className="report-card-heading"><h3>분석리포트</h3><span className="report-count">{count(reportCount)}</span></div>
        {result.status !== 'ready' ? <Status status={result.status} /> : reports[0] ? <>
          <h4>{reports[0].title}</h4><p className="report-excerpt">{reports[0].record}</p>
          <p>{reports[0].date || reports[0].event_date || '날짜 미등록'} · {reports[0].source}</p>
        </> : <p>등록된 분석리포트가 없습니다. 자료가 연결되면 이곳에 표시됩니다.</p>}
        <a className="report-shortcut" href="#reports?tab=analysis">분석리포트 보기 →</a>
      </section>
    </aside></div>
  </>;
}
