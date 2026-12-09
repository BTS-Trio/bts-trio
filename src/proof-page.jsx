import React, { useMemo, useState } from 'react';
import { ProofRecord, Status, evidenceLink, useApi } from './research.jsx';
import { recordTopics, uniqueEvidence } from './topic-data.js';
import './proof-page.css';

const filters = [
  ['all', '전체'], ['achievements', '주요 성과'], ['music', '앨범·음악'],
  ['impact', '글로벌 영향력'], ['members', '멤버 정보'], ['content', '활동·콘텐츠'], ['press', '보도'],
];
const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase();

export function ProofPage({ id = '' }) {
  const catalog = useApi('/api/search/catalog');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(30);
  const records = useMemo(() => uniqueEvidence(catalog.data ?? []), [catalog.data]);
  const availableFilters = filters.filter(([key]) => key === 'all' || records.some(item => recordTopics(item).includes(key)));
  const matches = useMemo(() => {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    return records.filter(item => (filter === 'all' || recordTopics(item).includes(filter))
      && terms.every(term => normalize([item.id, item.title, item.record, item.source,
        item.category, ...(item.aliases ?? [])].join(' ')).includes(term)));
  }, [records, query, filter]);
  // Preserve incoming evidence links independently of the current list filters.
  const selectedId = id || matches[0]?.id || '';

  return <main id="main" className="proof-page">
    <header className="proof-hero">
      <nav aria-label="현재 위치"><a href="#home">홈</a><span> / 근거 검증</span></nav>
      <span className="proof-eyebrow">PROOF LAB</span>
      <h1>근거 검증 <span>· 자료 탐색</span></h1>
      <p>자료를 선택하고, 저장된 근거와 원문 출처를 직접 대조하세요.</p>
    </header>
    <div className="proof-workspace">
      <section className="proof-list-panel" aria-labelledby="proof-list-heading">
        <div className="proof-tools">
          <label className="proof-search"><span aria-hidden="true">⌕</span><span className="sr-only">근거 ID 또는 키워드 검색</span>
            <input type="search" value={query} placeholder="근거 ID 또는 키워드 검색" onChange={event => { setQuery(event.target.value); setLimit(30); }} />
          </label>
          <div className="proof-filters" aria-label="근거 분류">
            {availableFilters.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key}
              onClick={() => { setFilter(key); setLimit(30); }}>{label}</button>)}
          </div>
          <div className="proof-list-heading"><h2 id="proof-list-heading">근거 목록</h2>
            <span role="status">{catalog.status === 'ready' ? `${matches.length} / ${records.length}건` : catalog.status === 'loading' ? '불러오는 중' : '연결 확인 필요'}</span></div>
        </div>
        {catalog.status !== 'ready' ? <div className="proof-list-empty"><Status status={catalog.status} /></div>
          : matches.length ? <div className="proof-list-scroll"><ul className="proof-list">
            {matches.slice(0, limit).map(item => <li key={item.id}><a href={evidenceLink(item.id)} aria-current={selectedId === item.id ? 'true' : undefined}>
              <span className="proof-document" aria-hidden="true">▤</span>
              <span className="proof-list-copy"><small>{item.id}</small><strong>{item.title || '제목 미등록'}</strong>
                <span>{item.source || '출처 미등록'}</span></span><span className="proof-list-arrow" aria-hidden="true">›</span>
            </a></li>)}
          </ul>{matches.length > limit && <button className="proof-load-more" type="button" onClick={() => setLimit(value => value + 30)}>
            근거 더 보기 ({Math.min(limit, matches.length)} / {matches.length}) ↓</button>}</div>
          : <div className="proof-list-empty"><p>일치하는 근거가 없습니다.</p>
            <button type="button" className="proof-secondary" onClick={() => { setQuery(''); setFilter('all'); setLimit(30); }}>검색·분류 초기화</button></div>}
      </section>
      <section className="proof-detail-panel" aria-label="선택한 근거 상세">
        {selectedId ? <ProofRecord key={selectedId} id={selectedId} />
          : <div className="proof-detail-empty"><span className="proof-eyebrow">EVIDENCE DESK</span><h2>확인할 근거를 선택하세요.</h2>
            <p>왼쪽 목록에서 자료를 찾거나, 검색 결과의 근거 ID로 상세 내용을 열 수 있습니다.</p></div>}
      </section>
    </div>
  </main>;
}
