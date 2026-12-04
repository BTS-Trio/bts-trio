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
  const result = useApi('/api/search/evidence/' + encodeURIComponent(id));
  if (result.status !== 'ready') return <div className="empty"><Status status={result.status} /></div>;
  const item = result.data;
  const sourceURL = externalSourceURL(item.url);
  return <article className="empty proof-record">
    <p className="submitted">{item.id} · {item.title}</p>
    <p>{item.category}</p>
    <p>{item.record}</p>
    <p className="muted">출처 · {item.source}</p>
    <p className="muted">{item.verified_on ? `원문 확인일 · ${item.verified_on}` : '원문 대조·사람 검토 필요'}</p>
    {sourceURL ? <a className="action" href={sourceURL} target="_blank" rel="noopener noreferrer">출처 원문 열기 ↗</a>
      : <p role="status">원문 주소를 확인할 수 없습니다.</p>}
  </article>;
}
