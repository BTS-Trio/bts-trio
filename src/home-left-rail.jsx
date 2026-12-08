import React from 'react';
import { HomeMiniRadar } from './home-mini-radar.jsx';
import { recordTopics, uniqueEvidence } from './topic-data.js';

const groups = [
  { id: 'official', label: '공식 공지', match: r => ['popup', 'tour', 'notice'].includes(r.kind) },
  { id: 'press', label: '보도·기사', match: r => recordTopics(r).includes('press') },
  { id: 'album', label: '앨범·성과', match: r => recordTopics(r).some(t => ['music', 'achievements'].includes(t)) },
  { id: 'timeline', label: '활동 타임라인', match: r => Boolean(r.event_date) },
];
const filters = [['all', '전체'], ['official', '공식 공지'], ['press', '기사'], ['album', '앨범·성과']];

export function filterHomeEvidence(records, scope) {
  const group = groups.find(item => item.id === scope);
  return group ? records.filter(group.match) : records;
}

export function HomeLeftRail({ result, scope, onScopeChange }) {
  const records = uniqueEvidence(result.data ?? []);
  const ready = result.status === 'ready';
  const status = ready ? '자료 API 연결됨' : result.status === 'loading' ? '연결 확인 중' : '연결 확인 필요';
  return <aside className="rail live-rail home-left-rail" aria-label="데이터 현황">
    <section className="panel galaxy-status-panel" aria-labelledby="galaxy-status-title">
      <header className="live-panel-heading">
        <span className="update-emblem" aria-hidden="true">▤</span>
        <div><span className="panel-eyebrow">GALAXY STATUS</span><h2 id="galaxy-status-title">데이터 인덱스 현황</h2></div>
      </header>
      <div className="home-left-body">
        <span className="sync-badge" data-connected={ready} role="status"><i aria-hidden="true" />{status}</span>
        <p className="home-index-total">{ready ? <><b>{records.length.toLocaleString('ko-KR')}</b> 건 연결</> : result.status === 'loading' ? '자료 수 확인 중' : '자료 수 확인 불가'}</p>
        <p className="home-index-note">연결 자료 기준 · 벡터 색인 상태 미확인</p>
        <div className="home-index-bars" aria-label="연결 자료의 범주별 포함률">
          {groups.map(group => {
            const count = records.filter(group.match).length;
            const percent = ready && records.length ? Math.round(count / records.length * 100) : 0;
            return <div className="home-index-row" key={group.id}>
              <div><span>{group.label}</span><span>{ready ? percent + '%' : '—'}</span></div>
              <progress max="100" value={ready ? percent : undefined} aria-label={group.label + ' 포함률'} />
            </div>;
          })}
        </div>
        <p className="home-index-note">범주는 중복될 수 있습니다.</p>
        <a className="home-source-link" href="#sources">출처별 현황 보기 →</a>
        <div className="home-scope-chips" role="group" aria-label="홈 검색 범위">
          {filters.map(([id, label]) => <button type="button" key={id} aria-pressed={scope === id}
            onClick={() => onScopeChange(id)}>{label}</button>)}
        </div>
      </div>
    </section>
    <HomeMiniRadar />
  </aside>;
}
