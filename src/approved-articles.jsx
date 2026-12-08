import React from 'react';
import { evidenceLink, externalSourceURL, Status, useApi } from './research.jsx';

export function ApprovedArticles() {
  const result = useApi('/api/articles');
  if (result.status !== 'ready') return <Status status={result.status} />;
  const rows = result.data?.articles;
  if (!Array.isArray(rows)) return <p role="status">승인 기사를 확인하지 못했습니다.</p>;
  return <section className="approved-articles" aria-label="승인 기사">
    <h3>승인 기사</h3>
    <p className="muted">사용자가 게시를 승인한 글입니다. 새로 생성한 AI 요약은 별도 검토가 필요합니다.</p>
    {rows.length === 0 && <p>현재 게시된 승인 기사가 없습니다.</p>}
    {rows.map(row => <article key={row.id} className="approved-article">
      <h4>{row.title}</h4>
      <p className="muted">{row.article_type} · 승인 {row.approval.approved_on} · 승인자 {row.approval.approved_by}</p>
      <p>{row.notice}</p>
      {row.paragraphs.map((paragraph, index) => <p key={index}>{paragraph.text}{' '}
        {paragraph.evidence_ids.map(id => <a key={id} href={evidenceLink(id)}>[{id}] </a>)}
      </p>)}
      <h5>문장별 공식 원문</h5>
      <ul>{row.sources.map(source => <li key={source.id}>
        {externalSourceURL(source.url) && <a href={externalSourceURL(source.url)} target="_blank" rel="noopener noreferrer">{source.id} · {source.label} ↗</a>}
      </li>)}</ul>
    </article>)}
  </section>;
}
