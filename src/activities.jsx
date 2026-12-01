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
  const isTimeline = page === 'timeline';

  if (result.status !== 'ready') return <Status status={result.status} />;

  const matching = topicEvidence(result.data, page);
  const latest = latestVerification(matching);
  const records = isTimeline ? matching.filter(item => (!kind || item.kind === kind)
    && (!from || item.event_date >= from) && (!to || item.event_date <= to))
    .sort((left, right) => right.event_date.localeCompare(left.event_date)) : matching;

  return <>
    <p className="muted">등록 자료 {matching.length}건{latest && ` · 최근 원문 확인일 ${latest}`}</p>
    {isTimeline && <>
      <p className="muted">공식 공지에 기록된 현지 날짜 기준입니다. 날짜가 있는 자료를 최신순으로 표시합니다.</p>
      <form className="activity-filters" aria-label="타임라인 필터" onSubmit={event => {
        event.preventDefault();
        const dates = new FormData(event.currentTarget);
        setFrom(dates.get('from'));
        setTo(dates.get('to'));
      }}>
        <label>활동 유형<select value={kind} onChange={event => setKind(event.target.value)}>
          <option value="">전체</option><option value="popup">팝업</option><option value="tour">투어</option>
        </select></label>
        <label>시작일<input type="date" name="from" /></label>
        <label>종료일<input type="date" name="to" /></label>
        <button className="action" type="submit">기간 적용</button>
      </form>
    </>}
    {records.length ? <ul className="topic-list">
      {records.map(item => <li key={item.id}><a href={evidenceLink(item.id)}>
        {isTimeline && <time dateTime={item.event_date}>{item.event_date}</time>}
        <strong>{item.title}</strong>
        <span>{item.category} · {item.source}</span>
        <span>{item.id} · Proof Lab에서 근거 보기 →</span>
      </a></li>)}
    </ul> : <p className="muted">{isTimeline && (kind || from || to) ? '선택한 조건에 맞는 일정이 없습니다.' : '등록된 자료가 없습니다.'}</p>}
  </>;
}
