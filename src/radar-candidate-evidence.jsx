import React from 'react';
import { evidenceLink } from './research.jsx';
import { historySourceURL } from './saved-search-record.js';
import { candidateEvidence } from './radar-evidence.js';

export function RadarCandidateEvidence({ candidate, catalog }) {
  const rows = candidateEvidence(candidate, catalog);
  return <section className="rg-evidence-check" aria-label="순위 변화의 근거 확인">
    <h4>왜 조사 후보인가요?</h4>
    <p>{candidate.reason || '저장된 차트 기록을 비교해 찾은 후보입니다.'}</p>
    <p>{candidate.data_source === 'database' ? '이 후보는 공동 DB에서 읽었습니다.' : candidate.data_source === 'json' ? '이 후보는 보관 파일에서 읽었습니다.' : '이 후보의 보관 위치는 미확인입니다.'} 실시간 순위나 사실 검증 완료를 뜻하지 않습니다.</p>
    <ul>{rows.map((row,index) => <li key={row.label+index}>
      <strong>{row.label} · {row.week || '날짜 미확인'} · {row.rank === null ? '순위권 밖' : Number.isInteger(row.rank) ? `${row.rank}위` : '순위 미확인'}</strong>
      <p>{row.id || '근거 번호 미등록'}</p>
      {row.linked ? <a href={evidenceLink(row.id)}>이 주차의 근거 상세 보기 →</a> : <p>검색 근거 상세는 아직 연결되지 않았습니다. 아래 원문 주소에서 확인하세요.</p>}
      {historySourceURL(row.url) ? <a href={historySourceURL(row.url)} target="_blank" rel="noopener noreferrer">{row.label} 원문 확인 ↗</a> : <p>원문 주소 미확인</p>}
    </li>)}</ul>
    <p>사람이 원문과 날짜·순위를 확인한 뒤 기사에 사용하세요. 현재 후보 처리 상태와 원문 검증은 별개입니다.</p>
  </section>;
}
