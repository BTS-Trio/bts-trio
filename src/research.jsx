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
        if (path === '/api/evidence' && (!Array.isArray(data) || data.some(item => !item || typeof item.id !== 'string'))) throw Error('Invalid evidence response');
        if (path === '/api/search' && (!Array.isArray(data?.evidence) || typeof data.answer !== 'string')) throw Error('Invalid search response');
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

export function SearchResult({ question, result }) {
  return <div className="empty">
    <p className="submitted">기존 그래미·투어·팝업 자료 검색: {question}</p>
    {result.status === 'ready' ? <>
      <p className="answer">{result.data.evidence.length ? result.data.answer
        : '기존 그래미·투어·팝업 자료에서는 일치하는 근거를 찾지 못했습니다. 위의 자동 수집 자료 검색 결과도 확인해 주세요.'}</p>
      {result.data.evidence.length > 0 && <ul className="topic-list evidence-list" aria-label="검색 근거">
        {result.data.evidence.map(item => <li key={item.id}>
          <a href={evidenceLink(item.id)}>
            <strong>{item.id} · {item.title}</strong>
            <span>{item.source} · Proof Lab에서 검증 기록 보기 →</span>
          </a>
        </li>)}
      </ul>}
    </> : <Status status={result.status} />}
  </div>;
}

export function ProofRecord({ id }) {
  const result = useApi('/api/evidence/' + encodeURIComponent(id));
  if (result.status !== 'ready') return <div className="empty"><Status status={result.status} /></div>;
  const item = result.data;
  return <article className="empty proof-record">
    <p className="submitted">{item.id} · {item.title}</p>
    <p>{item.category}</p>
    <p>{item.record}</p>
    <p className="muted">출처 · {item.source}</p>
    <p className="muted">원문 확인일 · {item.verified_on}</p>
    <a className="action" href={item.url} target="_blank" rel="noopener noreferrer">공식 원문 열기 ↗</a>
  </article>;
}
