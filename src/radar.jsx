import React from 'react';
import { useApi } from './research.jsx';

const statusLabels = {
  pending: '검토 대기',
  investigating: '검토 중',
  resolved: '검토 완료',
};

function rankChange({ previous, current }) {
  if (!Number.isInteger(previous.rank) || !Number.isInteger(current.rank)) return '순위 비교 불가';
  const change = previous.rank - current.rank;
  const label = change === 0 ? '변동 없음'
    : change > 0 ? `${change}계단 상승` : `${Math.abs(change)}계단 하락`;
  return `${previous.rank}위 → ${current.rank}위 · ${label}`;
}

export function RadarCandidates({ candidateId }) {
  const result = useApi('/api/radar');
  if (result.status === 'loading') return <p className="muted" role="status">탐사 후보를 불러오는 중입니다.</p>;
  if (result.status !== 'ready') return <p className="muted" role="status">탐사 후보를 불러오지 못했습니다.</p>;

  const { records } = result.data;
  if (!candidateId) return <>
    <p className="muted">탐사 후보 {records.length}건</p>
    {records.length > 0 && <ul className="topic-list">
      {records.map(candidate => <li key={candidate.id}>
        <a href={'#radar?' + new URLSearchParams({ q: candidate.id })}>
          <strong>{candidate.title}</strong>
          <span>{rankChange(candidate)} · {statusLabels[candidate.status]}</span>
        </a>
      </li>)}
    </ul>}
  </>;

  const candidate = records.find(record => record.id === candidateId);
  return <>
    <a href="#radar" className="action">← 후보 목록</a>
    {candidate ? <article className="radar-detail">
      <p className="muted">{statusLabels[candidate.status]}</p>
      <h3>{candidate.title}</h3>
      <dl>
        <dt>차트</dt><dd>{[candidate.chart, candidate.market].filter(Boolean).join(' · ')}</dd>
        <dt>비교 기간</dt><dd>{candidate.previous.week} → {candidate.current.week}</dd>
        <dt>순위 변화</dt><dd>{rankChange(candidate)}</dd>
        <dt>선정 이유</dt><dd>{candidate.reason}</dd>
        <dt>차트 원문</dt>
        {[candidate.previous, candidate.current].map(source => <dd key={source.id}>
          <a href={source.source_url} target="_blank" rel="noreferrer">
            {source.week} · {source.source_name} ↗
          </a>
          <br /><small>{source.id}</small>
        </dd>)}
      </dl>
    </article> : <p className="muted">해당 탐사 후보를 찾을 수 없습니다.</p>}
  </>;
}
