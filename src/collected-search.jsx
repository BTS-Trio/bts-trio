import React, { useEffect, useState } from 'react';
import { extractAnswer, searchIndex } from './knowledge-search.js';
import './collected-search.css';

const kindLabel = { news:'기사 제목', video:'공식 영상 제목', music:'음악 자료' };
function safeURL(value) {
  try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}

export function CollectedSearch({ question }) {
  const [index,setIndex] = useState(null);
  const [result,setResult] = useState(null);
  const [message,setMessage] = useState('검색 자료함을 불러오는 중입니다.');
  const [busy,setBusy] = useState(false);
  const [readiness,setReadiness] = useState({ available:false, reason:'checking' });
  const [configRevision,setConfigRevision] = useState(0);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),5000);
    fetch('/api/collected-search/config',{signal:controller.signal,cache:'no-store'})
      .then(async response => {
        if ([404,405].includes(response.status)) return {available:false,reason:'backend_update_required'};
        if (!response.ok) throw Error();
        const data=await response.json();
        if (typeof data.available !== 'boolean') throw Error();
        return data;
      }).then(data => { if (!disposed) setReadiness(data); })
      .catch(() => { if (!disposed) setReadiness({available:false,reason:'connection_failed'}); })
      .finally(() => clearTimeout(timer));
    return () => { disposed=true;controller.abort();clearTimeout(timer); };
  },[configRevision]);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),15000);
    fetch('/data/bts_knowledge.json',{ signal:controller.signal,cache:'no-store' })
      .then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then(d => { if (!Array.isArray(d.documents) || !d.idf) throw Error(); if (!disposed) setIndex(d); })
      .catch(() => { if (!disposed) setMessage('검색 자료함 연결에 실패했습니다. 새로고침해 주세요.'); }).finally(() => clearTimeout(timer));
    return () => { disposed = true; controller.abort(); clearTimeout(timer); };
  },[]);
  useEffect(() => {
    if (!index) return;
    const evidence = searchIndex(index,question);
    setResult({question,answer:extractAnswer(evidence),evidence,mode:'extract',generated_by_llm:false,
      status:evidence.length ? 'found' : 'insufficient',human_review:'pending',answered_at:new Date().toISOString(),index_fingerprint:index.fingerprint});
    setMessage('저장 자료 찾기 완료. 문장 생성 AI를 호출하지 않았습니다.');
  },[index,question]);
  async function summarize() {
    setBusy(true); setMessage('찾은 근거로 LLM 요약을 요청하고 있습니다.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),150000);
    try {
      const response = await fetch('/api/collected-search',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({question,mode:'llm'}),signal:controller.signal});
      const data = await response.json();
      if (!response.ok) {
        if ([404,405].includes(response.status)) throw Error('LLM 기능은 서버를 새 버전으로 다시 실행한 뒤 사용할 수 있습니다.');
        if (response.status === 403) throw Error('LLM 요약은 현재 내 컴퓨터에서만 사용할 수 있습니다. 무료 자료 찾기는 계속 이용할 수 있습니다.');
        if (data.detail === 'live_disabled' || data.detail === 'configuration_required') throw Error('서버에 AI 사용 설정·API 키·모델을 준비해야 LLM 요약을 실행할 수 있습니다.');
        const reasons = {ai_authentication_failed:'AI 이용 키 인증에 실패했습니다. 본인 PC에서 키 설정을 확인해 주세요.',ai_permission_denied:'이 계정의 AI 사용 권한을 확인해야 합니다.',ai_model_unavailable:'입력한 모델을 사용할 수 없습니다. 모델 이름과 계정 권한을 확인해 주세요.',ai_quota_or_rate_limit:'AI 사용량 또는 요청 한도에 걸렸습니다. 잔액과 한도를 확인한 뒤 다시 시도해 주세요.',ai_connection_failed:'AI 서비스 연결에 실패했습니다. 네트워크와 서버 상태를 확인해 주세요.'};
        if (reasons[data.detail]) throw Error(reasons[data.detail] + ' 저장 자료 검색 결과는 유지합니다.');
        throw Error('LLM 요약에 실패했습니다. 저장 자료 검색 결과는 유지합니다.');
      }
      if (question !== data.question) return;
      setResult(data); setMessage(data.status === 'review_required' ? 'AI 근거 번호 검사 실패. 답변을 보류했습니다.' : 'LLM 요약 완료. 원문과 문장의 일치 여부는 사람이 확인해야 합니다.');
    } catch (error) { setMessage(error.name === 'AbortError' ? 'LLM 응답 시간이 초과됐습니다. 자료 검색 결과는 유지합니다.' : /^[가-힣]/.test(error.message) ? error.message : 'LLM 연결에 실패했습니다. 서버 실행과 AI 설정을 확인해 주세요. 자료 검색 결과는 유지합니다.'); }
    finally { clearTimeout(timer); setBusy(false); }
  }
  function download() {
    const text = JSON.stringify(result,null,2).replace(/sk-[A-Za-z0-9_-]+/g,'[API_KEY_REDACTED]');
    const url = URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const link = document.createElement('a'); link.href=url; link.download='BTS_검색기록_'+Date.now()+'.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  return <section className="collected-search panel" aria-label="자동 수집 자료 검색">
    <h2>자동 수집 자료에서 찾은 답과 근거</h2>
    <p>기사·공식 영상·음악 자료를 함께 찾습니다. 기사 본문과 영상 자막을 읽은 답변은 아닙니다.</p>
    {index && <p className="muted">검색 자료 {index.document_count}개 / 기사 {index.source_counts.news || 0}개 / 영상 {index.source_counts.video || 0}개 / 음악 {index.source_counts.music || 0}개. 자료함 갱신 {new Date(index.built_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</p>}
    <p role="status">{message}</p>
    {result?.question === question && <>
      <p className="collected-answer">{result.answer}</p>
      <p className="muted">{result.generated_by_llm ? 'LLM이 작성한 요약' : '저장 자료를 정리한 결과'} / 사람 검토 대기. 근거 번호가 있다는 것만으로 사실 검증이 끝난 것은 아닙니다.</p>
      <div className="collected-actions"><button className="action" type="button" onClick={summarize} disabled={busy || !result.evidence.length || !readiness.available}>LLM으로 요약하기</button><button className="action" type="button" onClick={download}>검색 기록 내려받기</button></div>
      <p className="muted" role="status">{({checking:'AI 요약 준비 상태를 확인하고 있습니다.',backend_update_required:'AI 요약 대기: 실행 중인 서버를 새 버전으로 다시 실행해야 합니다.',local_only:'AI 요약은 현재 내 컴퓨터에서만 사용할 수 있습니다.',live_disabled:'AI 요약 대기: 서버의 AI 활성화·키·모델 설정이 필요합니다.',configuration_required:'AI 요약 대기: 서버에 API 키와 사용할 모델을 설정해야 합니다.',connection_failed:'AI 요약 준비 상태에 연결하지 못했습니다. 무료 자료 검색은 계속 사용할 수 있습니다.',ready:'AI 요약 사용 준비가 됐습니다. 실제 호출에는 API 이용료가 발생할 수 있습니다.'})[readiness.reason] || 'AI 요약 준비 상태를 확인해야 합니다.'}</p>
      {readiness.available && <p className="muted">설정이 있다는 것만 확인했습니다. 실제 AI 응답 성공은 실행 후 확인해야 합니다.</p>}
      <button className="action" type="button" onClick={() => setConfigRevision(n=>n+1)}>AI 설정 다시 확인</button>
      <p className="muted">LLM 요약은 서버에 설정된 API를 사용하며 이용료가 발생할 수 있습니다. 기본 자료 찾기에는 LLM 호출이 없습니다.</p>
      <ul className="collected-evidence">{result.evidence.map(r => <li key={r.id}><details>
        <summary>{kindLabel[r.kind]} / {r.title}</summary><p>{r.record}</p><p>{r.source} / 출처 기록 날짜: {r.date || '미등록'}</p><p className="collected-id">근거 번호: {r.id}</p>
        {safeURL(r.url) && <a href={safeURL(r.url)} target="_blank" rel="noopener noreferrer">출처 원문 확인 ↗</a>}
      </details></li>)}</ul>
    </>}
  </section>;
}
