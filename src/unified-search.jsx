import React, { useEffect, useRef, useState } from 'react';
import { evidenceLink, externalSourceURL, Status } from './research.jsx';
import './collected-search.css';
import { saveBrowserRecord } from './browser-search-records.js';

export function UnifiedSearch({ question, result, records = result.data?.evidence ?? [] }) {
  const [readiness, setReadiness] = useState({available:false});
  const [revision, setRevision] = useState(0);
  const [generated, setGenerated] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [visible, setVisible] = useState(8);
  const active = useRef(null);
  const selection = records.map(row => row.id).join('|');
  const fingerprint = result.data?.index_fingerprint;
  const filtered = records.length !== result.data?.evidence.length;
  useEffect(() => {
    setGenerated(null); setMessage(''); setSaveMessage(''); setVisible(8); setBusy(false);
    return () => active.current?.abort();
  }, [question, fingerprint, selection]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),5000);
    fetch('/api/collected-search/config',{signal:controller.signal,cache:'no-store'})
      .then(async response => { if (!response.ok) throw Error(); return response.json(); })
      .then(data => { if (!controller.signal.aborted) setReadiness({available:data.available === true, reason:data.reason}); })
      .catch(() => { if (!controller.signal.aborted) setReadiness({available:false}); })
      .finally(() => clearTimeout(timer));
    return () => { controller.abort(); clearTimeout(timer); };
  }, [revision]);

  async function summarize() {
    const controller = new AbortController(); active.current = controller;
    const timer = setTimeout(() => controller.abort(),150000);
    setBusy(true); setMessage('검색한 근거로 AI 요약을 작성하고 있습니다.');
    try {
      const response = await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({question,mode:'llm'}),signal:controller.signal});
      const data = await response.json();
      if (!response.ok) {
        const explanations = {ai_request_limit:'요약 이용 횟수에 도달했습니다. 잠시 후 다시 시도해 주세요.', run_in_progress:'다른 요약을 처리 중입니다. 잠시 후 다시 시도해 주세요.', ai_quota_or_rate_limit:'AI 제공사의 사용량 또는 요청 한도에 도달했습니다.', ai_authentication_failed:'AI 연결 인증을 확인해야 합니다.', configuration_required:'담당자가 AI 연결 설정을 확인해야 합니다.'};
        throw Error(explanations[data.detail] || 'AI 요약에 연결하지 못했습니다. 검색한 자료와 근거는 그대로 확인할 수 있습니다.');
      }
      if (data.question !== question || data.index_fingerprint !== fingerprint) {
        setMessage('자료가 갱신됐습니다. 다시 검색한 뒤 요약해 주세요.'); return;
      }
      setGenerated(data);
      setMessage(data.status === 'review_required' ? 'AI 답변의 근거 번호를 확인하지 못해 답변을 보류했습니다.' : 'AI 요약 완료. 원문과 내용이 일치하는지 확인해 주세요.');
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error.message || 'AI 요약에 연결하지 못했습니다.');
    } finally { clearTimeout(timer); if (active.current === controller) { setBusy(false); active.current = null; } }
  }

  function recordPayload() {
    return {...result.data, ...(generated || {}), question, evidence:records, returned_count:records.length};
  }
  function saveAnswer() {
    try {
      const saved = saveBrowserRecord(window.localStorage, recordPayload());
      setSaveMessage(saved.duplicate ? '같은 답변이 이미 저장돼 있습니다. 지난 검색 기록에서 열어 보세요.' : '이 브라우저에 답변을 저장했습니다. 지난 검색 기록에서 파일 없이 열 수 있습니다.');
    } catch (error) { setSaveMessage(error.message?.startsWith('저장한 답변') || error.message?.startsWith('답변 저장 공간') ? error.message : '이 브라우저에 저장하지 못했습니다. 저장 허용 설정을 확인하거나 검색 기록을 파일로 내려받으세요. 기존 기록은 덮어쓰지 않았습니다.'); }
  }
  function download() {
    const payload = recordPayload();
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
    const link = document.createElement('a'); link.href=url; link.download='BTS_검색기록_'+Date.now()+'.json';
    link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
  }

  return <section className="collected-search panel" aria-label="통합 검색 결과">
    <h2 id="galaxy-results-title" tabIndex={-1}>검색 자료 및 근거</h2>
    {result.status !== 'ready' ? <Status status={result.status} /> : <>
      <p role="status">‘{question}’ · 검색 결과 <b>{records.length}건</b> · 전체 검색 대상 {result.data.catalog_count}건</p>
      <p className="muted">등록 근거·팀 정리 자료·수집 자료를 함께 검색합니다. 기사·영상은 저장된 제목과 설명 기준이며, 원문과 자막 전체를 분석한 결과는 아닙니다.</p>
      {result.data.warnings?.map(warning => <p role="status" key={warning}>{warning}</p>)}
      {records.length === 0 ? <div className="galaxy-no-results"><p>검색어와 일치하는 자료가 없습니다.</p><p>곡명·행사명 등 다른 검색어를 입력하거나 선택한 필터를 해제해 보세요.</p></div> : <>
        <div className="collected-actions">
          <button className="action" type="button" onClick={summarize} disabled={busy || !readiness.available || filtered}>AI로 요약하기</button>
          <button className="action" type="button" onClick={download}>검색 기록 내려받기</button>
          <button className="action" type="button" onClick={saveAnswer} disabled={busy}>이 브라우저에 답변 저장</button>
          <a className="action" href="#history">지난 검색 기록 보기</a>
        </div>
        <p className="muted">답변 저장은 선택 사항입니다. 같은 기기·브라우저에만 보관하며 팀원에게 자동 공개하거나 DB에 올리지 않습니다.</p>
        {saveMessage && <p role="status">{saveMessage}</p>}
        <p className="muted">{filtered ? '전체 검색 결과에서 AI 요약을 사용할 수 있습니다.' : readiness.available ? 'AI 요약을 실행하면 API 이용료가 발생할 수 있습니다.' : readiness.reason === 'local_only' ? '이 웹의 AI 요약은 현재 PC 실행에서만 사용할 수 있도록 설정돼 있습니다. 자료 검색과 근거 확인은 이용할 수 있습니다.' : readiness.reason === 'live_disabled' ? 'AI 요약 실행이 꺼져 있습니다. 담당자가 실행 설정을 확인해야 합니다.' : readiness.reason === 'configuration_required' ? 'AI 요약에 필요한 설정이 없습니다. 담당자가 연결 설정을 확인해야 합니다.' : 'AI 요약 연결을 확인하지 못했습니다. 자료 검색과 근거 확인은 이용할 수 있습니다.'}</p>
        {!readiness.available && <button type="button" className="action" onClick={() => setRevision(value => value + 1)}>AI 연결 다시 확인</button>}
        {message && <p role="status">{message}</p>}
        {generated?.summary_evidence_ids && <p className="muted">검색 결과 중 앞 {generated.summary_evidence_ids.length}개 근거로 요약했습니다. 전체 내용과 원문을 함께 확인하세요.{generated.summary_cached ? ' 같은 자료의 최근 요약을 다시 보여줍니다.' : ''}</p>}
        {generated?.generated_by_llm && <p className="collected-answer">{generated.answer.split(/(\[[A-Za-z0-9_-]{2,100}\])/g).map((part,index) => {
          const id = part.slice(1,-1);
          return part.startsWith('[') && records.some(row => row.id === id)
            ? <a key={index} href={evidenceLink(id)}>{part}</a> : part;
        })}</p>}
        <ul className="collected-evidence">{records.slice(0,visible).map(row => <li key={row.id}>
          <strong><a href={evidenceLink(row.id)}>{row.id} · {row.title}</a></strong>
          <p className="muted">{row.dataset} · {row.category}</p>
          <p>{row.record}</p>
          <p className="muted">{row.source} · {row.verified_on ? `원문 확인 ${row.verified_on}` : '원문 대조·사람 검토 필요'}</p>
          <div className="collected-actions"><a href={evidenceLink(row.id)}>근거 상세 보기 →</a>
            {externalSourceURL(row.url) && <a href={externalSourceURL(row.url)} target="_blank" rel="noopener noreferrer">출처 원문 확인 ↗</a>}</div>
        </li>)}</ul>
        {records.length > visible && <button type="button" className="action" onClick={() => setVisible(value => value + 8)}>자료 더 보기</button>}
      </>}
    </>}
  </section>;
}
