import React, { useRef, useState } from 'react';
import { evidenceLink } from './research.jsx';
import { MAX_SEARCH_RECORD_BYTES, parseSavedSearchRecord } from './saved-search-record.js';

export function SavedSearchRecord() {
  const [record, setRecord] = useState(null);
  const [message, setMessage] = useState('');
  const input = useRef(null);
  const sequence = useRef(0);
  async function open(event) {
    const file = event.target.files?.[0];
    const request = ++sequence.current;
    setRecord(null); setMessage('');
    if (!file) return;
    if (file.size > MAX_SEARCH_RECORD_BYTES) { setMessage('2MB 이하의 검색 기록 파일을 선택해 주세요.'); return; }
    try {
      const value = parseSavedSearchRecord(await file.text());
      if (request === sequence.current) { setRecord(value); setMessage('저장된 기록을 열었습니다. AI를 다시 실행하지 않았습니다.'); }
    } catch (error) {
      if (request === sequence.current) setMessage(error.message || '파일을 읽지 못했습니다.');
    }
  }
  return <section className="saved-search-record" aria-label="지난 검색 결과 파일 보기">
    <h2>지난 검색 결과 파일 보기</h2>
    <p>검색 화면에서 ‘검색 기록 내려받기’로 저장한 파일을 열 수 있습니다. 파일은 이 브라우저에서만 읽으며 AI를 다시 호출하지 않습니다.</p>
    <label className="saved-search-file">검색 기록 JSON 열기 <input ref={input} type="file" accept=".json,application/json" onChange={open} /></label>
    {message && <p role="status">{message}</p>}
    {record && <SearchRecordDetail record={record} />}
    {record && <button type="button" className="action" onClick={() => { ++sequence.current; setRecord(null); setMessage('열었던 파일 내용을 화면에서 닫았습니다. 원본 파일은 유지됩니다.'); if (input.current) input.current.value = ''; }}>열었던 기록 닫기</button>}
  </section>;
}

export function SearchRecordDetail({ record }) {
  return <article aria-label="불러온 검색 기록">
      <h3>{record.question}</h3>
      <p className="muted">{record.answeredAt ? `기록 시각: ${new Intl.DateTimeFormat('ko-KR', {dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Seoul'}).format(new Date(record.answeredAt))} KST` : '기록 시각 미확인'}</p>
      <p className="muted">저장 당시의 내용입니다. 현재 자료와 다를 수 있으며, 기록을 연 것이 사실 검증이나 사람 승인을 뜻하지는 않습니다.</p>
      <h4>{record.generatedByAI ? '저장 당시의 AI 답변' : '저장 당시의 검색 내용'}</h4>
      <p className="saved-search-answer">{record.answer || '저장된 답변이 없습니다.'}</p>
      <h4>저장된 근거 {record.evidence.length}건</h4>
      <ul className="collected-evidence">{record.evidence.map(row => <li key={row.id}>
        <strong>{row.id} · {row.title}</strong><p>{row.category}</p><p>{row.record}</p><p>{row.source}</p>
        <div className="collected-actions"><a href={evidenceLink(row.id)}>현재 근거 상세 보기 →</a>
          {row.url && <a href={row.url} target="_blank" rel="noopener noreferrer">저장된 출처 원문 ↗</a>}</div>
      </li>)}</ul>
    </article>;
}
