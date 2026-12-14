import React, { useEffect, useState } from 'react';

export function useApi(path, question) {
  const requestKey = JSON.stringify([path, question]);
  const [state, setState] = useState({ status: 'loading', requestKey: null });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const update = value => {
      if (!controller.signal.aborted) setState({ ...value, requestKey });
    };
    update({ status: 'loading' });
    const timeout = setTimeout(() => { update({ status: 'error' }); controller.abort(); }, 15000);
    const request = question === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    };

    async function load() {
      try {
        const response = await fetch(path, { ...request, signal: controller.signal });
        if (response.status === 404) {
          update({ status: 'missing' });
          return;
        }
        if (response.status === 503) {
          update({ status: 'unavailable' });
          return;
        }
        if (!response.ok) throw new Error('Request failed');
        const data = await response.json();
        if (['/api/evidence', '/api/search/catalog'].includes(path) && (!Array.isArray(data) || data.some(item => !item || typeof item.id !== 'string'))) throw Error('Invalid evidence response');
        if (['/api/search', '/api/collected-search'].includes(path)
          && (!Array.isArray(data?.evidence) || typeof data.answer !== 'string'
            || data.evidence.some(item => !item || typeof item.id !== 'string'))) throw Error('Invalid search response');
        if (path === '/api/search' && (!Number.isInteger(data.catalog_count)
          || data.returned_count !== data.evidence.length)) throw Error('Inconsistent unified search response');
        if (path === '/api/collected-search' && (!data.source_counts || typeof data.source_counts !== 'object')) throw Error('Invalid search metadata');
        update({ status: 'ready', data });
      } catch {
        update({ status: 'error' });
      } finally {
        clearTimeout(timeout);
      }
    }

    load();
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [path, question, requestKey]);

  return !path ? { status: 'idle' } : state.requestKey === requestKey ? state : { status: 'loading' };
}

export function Status({ status }) {
  const labels = {
    loading: '자료를 확인하고 있습니다.',
    missing: '등록된 근거를 찾을 수 없습니다.',
    unavailable: '근거 자료에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    error: '서버에 연결할 수 없습니다. 잠시 후 페이지를 새로고침해 주세요.',
  };
  return <p className="muted" role="status">{labels[status]}</p>;
}

export function evidenceLink(id) {
  return '#proof?' + new URLSearchParams({ q: id });
}

export function externalSourceURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function ProofRecord({ id }) {
  const result = useApi((id.startsWith('IMPACT-STAGE-') ? '/api/impact/evidence/' : '/api/search/evidence/') + encodeURIComponent(id));
  if (result.status !== 'ready') return <div className="empty"><Status status={result.status} /></div>;
  const item = result.data;
  const sourceURL = externalSourceURL(item.url);
  return <article className="proof-record">
    <div className="proof-record-tags"><span className="proof-id">{item.id}</span>
      {item.category && <span className="proof-category">{item.category}</span>}
      <span className={`proof-review${item.verified_on ? ' dated' : ''}`}>{item.verified_on ? '원문 확인일 등록' : '원문 대조·사람 검토 필요'}</span></div>
    <h2>{item.title || '제목 미등록'}</h2>
    <div className="proof-metadata">
      <dl><div><dt>출처</dt><dd>{item.source || '미등록'}</dd></div>
        <div><dt>원문 확인일</dt><dd>{item.verified_on || '미등록'}</dd></div></dl>
      {sourceURL ? <a className="proof-primary" href={sourceURL} target="_blank" rel="noopener noreferrer">출처 원문 열기 ↗</a>
        : <span className="proof-no-source" role="status">원문 주소 미등록 또는 확인 불가</span>}
    </div>
    <section className="proof-body"><h3>근거 내용</h3><div>{item.record || '저장된 설명이 없습니다.'}</div></section>
    {(item.event_date || item.dataset || item.record_type) && <dl className="proof-extra">
      {item.record_type && <div><dt>자료 유형</dt><dd>{item.record_type}</dd></div>}
      {item.event_date && <div><dt>기록 날짜</dt><dd>{item.event_date}</dd></div>}
      {item.date_basis === 'video_publication_not_event_date' && item.published_at && <div><dt>영상 공개일</dt><dd>{new Date(item.published_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false })} · 행사 개최일과 다름</dd></div>}
      {item.dataset && <div><dt>연결 자료</dt><dd>{item.dataset}</dd></div>}
    </dl>}
    <footer className="proof-review-note"><div><h3>검토 안내</h3><p>원문 확인일 등록은 사실 검증 완료를 의미하지 않습니다. 날짜·수치·표현은 원문과 대조해 주세요.</p></div>
      <a className="proof-secondary" href="#sources">데이터 &amp; 출처 보기 →</a></footer>
  </article>;
}
