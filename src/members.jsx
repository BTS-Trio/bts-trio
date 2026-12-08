import React from 'react';
import { useApi } from './research.jsx';

export function MemberProfiles() {
  const result = useApi('/api/members');
  if (result.status === 'loading') return <p className="muted" role="status">멤버 자료를 불러오는 중입니다.</p>;
  if (result.status !== 'ready') return <p className="muted" role="status">멤버 자료를 불러오지 못했습니다.</p>;

  const { records } = result.data;
  return <>
    <p className="muted">멤버 자료 {records.length}건</p>
    {records.length > 0 && <ul className="topic-list">
      {records.map(member => <li key={member.id}>
        <a href={member.source_url} target="_blank" rel="noreferrer">
          <strong>{member.title}</strong>
          <span>{member.description}</span>
          <span>{member.source_name} 원문 ↗</span>
        </a>
      </li>)}
    </ul>}
  </>;
}
