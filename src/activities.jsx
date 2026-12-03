import React, { useState } from 'react';
import { evidenceLink, Status } from './research.jsx';

const topicMatches = {
  music: item => item.kind === 'grammy',
  achievements: item => item.kind === 'grammy',
  content: item => item.kind === 'popup' || item.kind === 'tour',
  timeline: item => Boolean(item.event_date),
};

export function topicEvidence(records, page) {
  const matches = topicMatches[page];
  return matches ? records.filter(matches) : [];
}

export function hasTopicEvidence(page) {
  return Object.hasOwn(topicMatches, page);
}

export function latestVerification(records) {
  return records.reduce((latest, item) => item.verified_on > latest ? item.verified_on : latest, '');
}

export function ActivityRecords({ page, result }) {
  const [kind, setKind] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState(null);
  const isTimeline = page === 'timeline';

  if (result.status !== 'ready') return <Status status={result.status} />;

  const matching = topicEvidence(result.data, page);
  const latest = latestVerification(matching);
  const records = isTimeline ? matching.filter(item => (!kind || item.kind === kind)
    && (!from || item.event_date >= from) && (!to || item.event_date <= to))
    .sort((left, right) => right.event_date.localeCompare(left.event_date)) : matching;

  return <>
    {!isTimeline && <p className="muted">등록 자료 {matching.length}건{latest && ` · 최근 원문 확인일 ${latest}`}</p>}
    {isTimeline && <>
      <form className="activity-filters" aria-label="타임라인 필터" onSubmit={event => {
        event.preventDefault();
        const dates = new FormData(event.currentTarget);
        setFrom(dates.get('from'));
        setTo(dates.get('to'));
      }}>
        <label>활동 유형<select value={kind} onChange={event => setKind(event.target.value)}>
          <option value="">전체</option><option value="tour">투어·콘서트</option><option value="popup">팝업·행사</option>
          <option value="sns" disabled>SNS · 자료 연동 대기</option>
        </select></label>
        <label>시작일<input type="date" name="from" /></label>
        <label>종료일<input type="date" name="to" /></label>
        <button className="action" type="submit">기간 적용</button>
      </form>
    </>}
    {isTimeline && records.length > 0 && <>
      <div className="timeline-scroll" role="region" aria-label="날짜별 활동 타임라인" tabIndex={0}>
        <ol className="timeline-track">
          {records.slice().reverse().map(item => <li key={item.id}>
            <button type="button" aria-pressed={selected === item.id} onClick={() => {
              setSelected(item.id);
              document.getElementById(`activity-${item.id}`).focus();
            }}>
              <span className="timeline-card" data-kind={item.kind}>
                <span className="timeline-pictogram" aria-hidden="true" />
                <span className="timeline-card-text">
                  <time dateTime={item.event_date}>{item.event_date}</time>
                  <strong>{item.title.replace(/^BTS (?:WORLD TOUR ‘ARIRANG’|POP-UP) · /, '')}</strong>
                  <span className="timeline-event-kind" data-kind={item.kind}>{item.kind === 'tour' ? '투어·콘서트' : '팝업·행사'}</span>
                </span>
              </span>
              <span className="timeline-dot" aria-hidden="true" />
            </button>
          </li>)}
        </ol>
      </div>
      <h3 className="timeline-details-title">활동 상세 · 최신순</h3>
      <ul className="timeline-details">
        {records.map(item => <li key={item.id} id={`activity-${item.id}`} tabIndex={-1} data-selected={selected === item.id}>
          <time dateTime={item.event_date}>{item.event_date}</time>
          <h4>{item.title}</h4>
          <p>{item.record}</p>
          <a href={evidenceLink(item.id)}>{item.source} · {item.id} · Proof Lab에서 근거 보기 →</a>
        </li>)}
      </ul>
    </>}
    {!isTimeline && records.length > 0 && <ul className="topic-list">
      {records.map(item => <li key={item.id}><a href={evidenceLink(item.id)}>
        <strong>{item.title}</strong>
        <span>{item.category} · {item.source}</span>
        <span>{item.id} · Proof Lab에서 근거 보기 →</span>
      </a></li>)}
    </ul>}
    {!records.length && <p className="muted">{isTimeline && (kind || from || to) ? '선택한 조건에 맞는 일정이 없습니다.' : '등록된 자료가 없습니다.'}</p>}
    {isTimeline && <p className="muted timeline-note">현지 날짜 기준 · 팝업은 운영 시작일에 표시{latest && ` · 최근 원문 확인일 ${latest}`}</p>}
  </>;
}
