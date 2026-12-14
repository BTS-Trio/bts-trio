import React, { useState } from 'react';
import { evidenceLink, externalSourceURL, Status, useApi } from './research.jsx';
import { impactGroups, impactRecords, impactYear, sourceTypes } from './impact-data.js';
import './impact.css';
import { ImpactOverview } from './impact-overview.jsx';

export function ImpactPage() {
  const result = useApi('/api/search/catalog');
  const [area, setArea] = useState('all');
  const [year, setYear] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const records = result.status === 'ready' ? impactRecords(result.data) : [];
  const years = [...new Set(records.map(impactYear).filter(Boolean))].sort().reverse();
  const visible = records.filter(item => (area === 'all' || item.area === area)
    && (!year || (year === 'unknown' ? !impactYear(item) : impactYear(item) === year))
    && (!sourceType || (sourceType === 'unknown' ? !sourceTypes.some(([id]) => id === item.source_type) : item.source_type === sourceType))
    && [item.title, item.record, item.source, item.id].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const selected = visible.find(item => item.id === selectedId) || visible[0];
  const sourceURL = selected && externalSourceURL(selected.url);
  const ready = result.status === 'ready';

  return <main id="main" className="impact-page">
    <header className="impact-heading"><h1><span aria-hidden="true">◎</span> 글로벌 영향력</h1>
      <label>기준 연도<select value={year} onChange={event => setYear(event.target.value)}>
        <option value="">전체 연도</option>{years.map(value => <option key={value}>{value}</option>)}<option value="unknown">기준연도 미등록</option>
      </select></label>
    </header>
    <section className="impact-summary" aria-label="분야별 등록 자료 요약">
      {impactGroups.map(group => <button type="button" key={group.id} aria-pressed={area === group.id} onClick={() => setArea(area === group.id ? 'all' : group.id)}>
        <span className="impact-symbol" aria-hidden="true">{group.icon}</span><span>{group.title}</span>
        <strong>{ready ? `${records.filter(item => item.area === group.id).length}건` : '—'}</strong><small>{group.note}</small>
      </button>)}
    </section>
    <div className="impact-insight"><strong>✦ AI 영향력 요약</strong><span>검증된 근거와 연결된 AI 요약이 아직 등록되지 않았습니다.</span></div>
    <div className="impact-grid">
      <section className="impact-panel" aria-labelledby="impact-records-title">
        <div className="impact-list-heading"><h2 id="impact-records-title">글로벌 영향력 자료 탐색</h2><span role="status">{ready ? `${visible.length} / ${records.length}건` : '연결 확인 중'}</span></div>
        <div className="impact-tabs" role="group" aria-label="영향력 분야">
          {[{ id: 'all', label: '전체' }, ...impactGroups, { id: 'other', label: '분류 대기' }].map(group => <button type="button" key={group.id} aria-pressed={area === group.id} onClick={() => setArea(group.id)}>{group.label}</button>)}
        </div>
        <div className="impact-filters"><input aria-label="영향력 자료 검색" placeholder="제목·내용·출처 검색" value={query} onChange={event => setQuery(event.target.value)} />
          <select aria-label="출처 유형" value={sourceType} onChange={event => setSourceType(event.target.value)}><option value="">모든 출처 유형</option>{sourceTypes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}<option value="unknown">유형 미등록</option></select>
        </div>
        {!ready ? <Status status={result.status} /> : visible.length ? <ul className="impact-records">{visible.map(item => <li key={item.id}>
          <button type="button" aria-pressed={selected?.id === item.id} onClick={() => setSelectedId(item.id)}>
            <span className="impact-tag" data-area={item.area}>{impactGroups.find(group => group.id === item.area)?.label || '분류 대기'}</span>
            <h3>{item.title}</h3><p>{item.record}</p><small>{item.event_date || '활동일 미등록'} · {item.source || '출처 미등록'}</small><span className="impact-record-id">{item.id} · 출처와 근거 확인 →</span>
          </button></li>)}</ul> : <div className="impact-empty"><h3>{records.length ? '선택한 조건에 맞는 자료가 없습니다.' : '등록된 글로벌 영향력 자료가 없습니다.'}</h3>
          <p>{records.length ? '분야·연도·출처 유형 또는 검색어를 변경해 주세요.' : '공식 발표·기관 조사·연구 보고서가 연결되면 이곳에서 확인할 수 있습니다.'}</p></div>}
        <p className="impact-note">상단 건수는 전체 등록 자료 기준입니다. 자료 수는 영향력의 크기를 의미하지 않습니다.</p>
      </section>
      <aside className="impact-panel impact-proof" aria-labelledby="impact-proof-title"><h2 id="impact-proof-title">출처와 근거 · Proof Lab</h2>
        {selected ? <><h3>{selected.title}</h3><dl>{[
          ['출처', selected.source], ['조사기관', selected.research_institution], ['기준연도', impactYear(selected)],
          ['산정 방식', selected.methodology], ['수치 성격', selected.metric_type], ['근거 ID', selected.id], ['원문 확인일', selected.verified_on],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '미등록'}</dd></div>)}</dl>
          <p className="impact-note">경제 효과는 추정치·실제 집계 여부를, 문화 지표는 조사 대상·문항을 원문에서 확인하세요. 관련성만으로 인과관계를 단정하지 않습니다.</p>
          {sourceURL ? <a className="impact-primary" href={sourceURL} target="_blank" rel="noopener noreferrer">원문 바로가기 ↗</a> : <p className="impact-note">원문 주소가 등록되지 않았습니다.</p>}
          <a className="impact-secondary" href={evidenceLink(selected.id)}>Proof Lab에서 근거 확인 →</a>
        </> : <div className="impact-empty"><p>자료를 선택하면 출처와 조사 기준을 확인할 수 있습니다.</p><p>연결되지 않은 항목은 임의의 수치로 채우지 않습니다.</p></div>}
      </aside>
    </div>
    <ImpactOverview />
    <footer className="impact-footer">영향 수치는 조사기관·기준일·산정 방식을 함께 확인합니다.</footer>
  </main>;
}
