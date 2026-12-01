import React from 'react';

export const radarIntro = '순위 변화와 관련 근거를 확인하세요.';

const sample = {
  id: 'butter-us',
  title: 'Butter · 미국 · 차트 순위 상승',
  period: '2026.11.16–11.22 → 2026.11.23–11.29',
  previousRank: 20,
  currentRank: 8,
  relatedEvidenceId: 'G-02',
};

export function RadarCandidates({ candidateId }) {
  const change = sample.previousRank - sample.currentRank;

  if (!candidateId) return <>
    <p className="muted">샘플 데이터 · 비교 기간 {sample.period}</p>
    <ul className="topic-list">
      <li><a href={'#radar?' + new URLSearchParams({ q: sample.id })}>
        <strong>{sample.title}</strong>
        <span>{sample.previousRank}위 → {sample.currentRank}위 · {change}계단 상승</span>
      </a></li>
    </ul>
  </>;

  return <>
    <a href="#radar" className="action">← 후보 목록</a>
    {candidateId === sample.id ? <article className="radar-detail">
      <p className="muted">샘플 데이터</p>
      <h3>{sample.title}</h3>
      <dl>
        <dt>비교 기간</dt><dd>{sample.period}</dd>
        <dt>순위 변화</dt><dd>{sample.previousRank}위 → {sample.currentRank}위 · {change}계단 상승</dd>
        <dt>표시 이유</dt><dd>이전 주보다 순위가 {change}계단 상승한 상황을 예시로 보여줍니다.</dd>
        <dt>차트 순위 출처</dt><dd>샘플 · 원문 미연결</dd>
        <dt>관련 자료</dt><dd>
          <a href={'#proof?' + new URLSearchParams({ q: sample.relatedEvidenceId })} className="action">
            {sample.relatedEvidenceId} · Butter 그래미 기록 →
          </a>
        </dd>
      </dl>
    </article> : <p className="muted">해당 탐사 후보를 찾을 수 없습니다.</p>}
  </>;
}
