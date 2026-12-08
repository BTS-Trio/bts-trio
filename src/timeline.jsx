import React, { useRef, useState } from 'react';
import { evidenceLink, externalSourceURL, Status, useApi } from './research.jsx';
import { filterTimeline, timelineEras, timelineRecords, timelineTypes } from './timeline-data.js';
import './timeline.css';

const pageSize = 24;
const typeLabel = item => timelineTypes.find(([id]) => id === item.activityType)?.[1] || '기타 활동';

export function TimelinePage() {
  const result = useApi('/api/search/catalog');
  const [filters, setFilters] = useState({ era: 'all', type: 'all', query: '', from: '', to: '', order: 'newest' });
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const track = useRef(null);
  const ready = result.status === 'ready';
  const records = ready ? timelineRecords(result.data) : [];
  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const matching = invalidRange ? [] : filterTimeline(records, filters);
  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = matching.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selected = visible.find(item => item.id === selectedId);
  const undated = records.filter(item => !item.activityDate).length;
  const changeFilter = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(0); setSelectedId(''); };
  const reset = () => { setFilters({ era: 'all', type: 'all', query: '', from: '', to: '', order: 'newest' }); setPage(0); setSelectedId(''); };
  const selectRecord = item => {
    setSelectedId(item.id);
    document.getElementById(`timeline-detail-${item.id}`)?.focus({ preventScroll: true });
    document.getElementById(`timeline-detail-${item.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };

  return <main id="main" className="activity-page">
    <nav className="activity-era-tabs" aria-label="활동 시대 선택">
      {timelineEras.map(era => <button key={era.id} type="button" aria-pressed={filters.era === era.id} onClick={() => changeFilter('era', era.id)}>
        {era.label}{era.id !== 'all' && <small>{era.from}–{era.to === 9999 ? '' : era.to}</small>}
      </button>)}
    </nav>
    <header className="activity-heading"><div><span className="activity-kicker">BTS ACTIVITY TIMELINE</span><h1>활동 타임라인</h1>
      <p>음악 발매부터 공연과 공식 행사까지, 등록된 활동을 시간순으로 살펴보세요.</p></div>
      <label className="activity-search"><span>활동 검색</span><input type="search" placeholder="활동명·키워드·근거 ID 검색" value={filters.query} onChange={event => changeFilter('query', event.target.value)} /></label>
    </header>
    <section className="activity-controls" aria-label="활동 필터">
      <div className="activity-type-tabs" role="group" aria-label="활동 유형">{timelineTypes.map(([id, label]) => <button type="button" key={id} aria-pressed={filters.type === id} onClick={() => changeFilter('type', id)}>{label}</button>)}</div>
      <div className="activity-date-filters"><label>시작일<input type="date" value={filters.from} onChange={event => changeFilter('from', event.target.value)} /></label>
        <label>종료일<input type="date" value={filters.to} onChange={event => changeFilter('to', event.target.value)} /></label>
        <label>정렬<select value={filters.order} onChange={event => changeFilter('order', event.target.value)}><option value="newest">최신순</option><option value="oldest">과거순</option></select></label>
        <button type="button" onClick={reset}>필터 초기화</button>
      </div>
      {invalidRange && <p role="alert">종료일을 시작일 이후로 설정해 주세요.</p>}
    </section>
    {!ready ? <div className="activity-empty"><Status status={result.status} /></div> : <>
      <section className="activity-rail" aria-labelledby="activity-rail-title"><div className="activity-section-heading"><h2 id="activity-rail-title">시간의 흐름</h2><span>현재 목록의 활동 · 날짜순</span>
        <div className="activity-rail-arrows"><button type="button" disabled={!visible.length} aria-label="타임라인 왼쪽으로 이동" onClick={() => track.current?.scrollBy({ left: -340, behavior: 'instant' })}>←</button><button type="button" disabled={!visible.length} aria-label="타임라인 오른쪽으로 이동" onClick={() => track.current?.scrollBy({ left: 340, behavior: 'instant' })}>→</button></div></div>
        {visible.length ? <div ref={track} className="activity-rail-scroll" tabIndex={0} role="region" aria-label="가로 활동 타임라인"><ol>{visible.slice().sort((a, b) => a.activityDate.localeCompare(b.activityDate) || a.id.localeCompare(b.id)).map(item => <li key={item.id} data-type={item.activityType}>
          <button type="button" aria-pressed={selectedId === item.id} onClick={() => selectRecord(item)}><time dateTime={item.activityDate}>{item.activityDate}</time><strong>{item.title}</strong><span>{typeLabel(item)}</span></button>
        </li>)}</ol></div> : <p className="activity-no-rail">표시할 활동이 없습니다.</p>}
      </section>
      <section aria-labelledby="activity-list-title"><div className="activity-section-heading"><h2 id="activity-list-title">활동 기록</h2><span role="status">{matching.length}건 · {filters.order === 'newest' ? '최신순' : '과거순'}</span></div>
        {visible.length ? <ul className="activity-card-grid">{visible.map(item => {
          const sourceURL = externalSourceURL(item.url || item.source_url);
          const checked = item.review_status === 'source_checked' && item.verified_on;
          return <li key={item.id}><article id={`timeline-detail-${item.id}`} tabIndex={-1} data-selected={selected?.id === item.id} data-type={item.activityType}>
            <div className="activity-card-meta"><span className="activity-type-badge">{typeLabel(item)}</span><time dateTime={item.activityDate}>{item.activityDate}</time></div>
            <h3>{item.title}</h3><p className="activity-card-description">{item.record || '활동 설명이 등록되지 않았습니다.'}</p>
            <div className="activity-card-source"><span>{item.source || '출처 미등록'}</span><span className="activity-review" data-checked={Boolean(checked)}>{checked ? `원문 확인 ${item.verified_on}` : '검증 대기'}</span></div>
            <footer><a href={evidenceLink(item.id)}>근거 {item.id} →</a>{sourceURL && <a href={sourceURL} target="_blank" rel="noopener noreferrer">원문 ↗</a>}</footer>
          </article></li>;
        })}</ul> : <div className="activity-empty"><h3>{records.length ? '선택한 조건에 맞는 활동이 없습니다.' : '연결된 활동 자료가 없습니다.'}</h3><p>다른 시대·유형을 선택하거나 검색 조건을 초기화해 주세요.</p><button type="button" onClick={reset}>전체 활동 보기</button></div>}
        {pageCount > 1 && <nav className="activity-pagination" aria-label="활동 목록 페이지"><button type="button" disabled={currentPage === 0} onClick={() => { setPage(currentPage - 1); setSelectedId(''); if (track.current) track.current.scrollLeft = 0; }}>이전</button><span>{currentPage + 1} / {pageCount}</span><button type="button" disabled={currentPage + 1 === pageCount} onClick={() => { setPage(currentPage + 1); setSelectedId(''); if (track.current) track.current.scrollLeft = 0; }}>다음</button></nav>}
      </section>
      <footer className="activity-page-note">등록 자료의 활동일·발매일 기준입니다. 팝업은 운영 시작일로 표시합니다. 검증 대기 자료는 원문 대조가 필요합니다.
        <span>정확한 날짜 미등록 {undated}건은 시간축에서 제외했습니다. 기사 게시일·영상 업로드일은 활동일로 사용하지 않습니다.</span>
      </footer>
    </>}
  </main>;
}
