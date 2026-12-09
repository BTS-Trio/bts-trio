import React, { useState } from 'react';
import { readBrowserRecords, deleteBrowserRecord } from './browser-search-records.js';
import { parseSavedSearchRecord } from './saved-search-record.js';
import { SearchRecordDetail } from './saved-search-record.jsx';

export function BrowserSearchRecords() {
  const [state, setState] = useState(() => {
    try { return {rows:readBrowserRecords(window.localStorage), error:''}; }
    catch { return {rows:[], error:'이 브라우저의 저장 기록을 읽지 못했습니다. 브라우저의 저장 허용 설정이나 기록 형식을 확인해 주세요. 기존 기록을 덮어쓰지 않았습니다.'}; }
  });
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('');
  function remove(id) {
    try {
      const rows = deleteBrowserRecord(window.localStorage, id);
      setState({rows,error:''});
      if (selected === id) setSelected(null);
      setMessage('선택한 답변을 이 브라우저에서 삭제했습니다. 검색어 목록과 내려받은 파일은 유지됩니다.');
    } catch { setMessage('삭제하지 못했습니다. 저장된 기록은 그대로 두었습니다.'); }
  }
  const row = state.rows.find(item => item.id === selected);
  return <section className="saved-search-record" aria-label="이 브라우저에 저장한 답변">
    <h2>이 브라우저에 저장한 답변</h2>
    <p>검색 결과에서 ‘이 브라우저에 답변 저장’을 누른 기록입니다. 파일 선택 없이 당시 답변을 열며 AI를 다시 실행하지 않습니다.</p>
    <p className="muted">이 기기의 같은 브라우저에만 최대 20개 보관합니다. 같은 브라우저를 쓰는 사람은 볼 수 있습니다. 브라우저 자료 삭제나 시크릿 창 종료 시 사라질 수 있으니 중요한 기록은 파일로도 내려받으세요. 팀원과 자동 공유되지 않습니다.</p>
    {state.error && <p role="alert">{state.error}</p>}
    {!state.error && !state.rows.length && <p>아직 저장한 답변이 없습니다. 위의 질문 목록은 다시 검색하는 기능이며, 당시 답변을 보관한 목록과 다릅니다.</p>}
    <ul className="collected-evidence">{state.rows.map(item => <li key={item.id}>
      <strong>{item.payload.question}</strong>
      <p>{new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(item.savedAt))} KST에 보관 · {item.payload.generated_by_llm ? 'AI 답변 포함' : '검색 자료'} · 근거 {item.payload.evidence.length}건</p>
      <div className="collected-actions"><button type="button" className="action" onClick={() => { setSelected(item.id); setMessage('저장 당시의 답변을 열었습니다. 추가 AI 호출은 없습니다.'); }}>저장한 답변 열기</button>
        <button type="button" className="action" onClick={() => remove(item.id)}>이 답변 삭제</button></div>
    </li>)}</ul>
    {message && <p role="status">{message}</p>}
    {row && <><SearchRecordDetail record={parseSavedSearchRecord(JSON.stringify(row.payload))} />
      <button type="button" className="action" onClick={() => setSelected(null)}>답변 닫기</button></>}
  </section>;
}
