import React, { useState } from 'react';
import { Status, useApi } from './research.jsx';

function normalize(value) {
  return value.normalize('NFKC').toLocaleLowerCase();
}

export function TaeWebsiteData() {
  const result = useApi('/api/team-data');
  const [query, setQuery] = useState('');
  const terms = normalize(query).trim().split(/\s+/u).filter(Boolean);
  const records = result.data?.records ?? [];
  const matches = records.filter(item => {
    const text = normalize([item.id, item.title, item.kind, item.date, item.album, item.source].join(' '));
    return terms.every(term => text.includes(term));
  });

  return <section className="panel research-content" aria-labelledby="tae-data-heading">
    <h2 id="tae-data-heading">BTS 조사 자료</h2>
    {result.status !== 'ready' ? <Status status={result.status} /> : <>
      <label>자료 검색 <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <p className="muted" role="status">{terms.length ? `검색 결과 ${matches.length}건` : `공개 대상 ${records.length}건`}</p>
      {!matches.length ? <p>검색어와 일치하는 자료가 없습니다.</p> : <details open={terms.length > 0}>
        <summary>자료 목록</summary>
        <ul className="topic-list">{matches.map(item => <li key={item.id}>
          <a href={item.source_url} target="_blank" rel="noopener noreferrer">
            <strong>{item.id} · {item.title}</strong>
            <span>{[item.kind, item.date, item.album, item.source].filter(Boolean).join(' · ')}</span>
          </a>
        </li>)}</ul>
      </details>}
    </>}
  </section>;
}
