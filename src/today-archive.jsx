import React, { useEffect, useState } from 'react';
import { evidenceLink, Status } from './research.jsx';
import { anniversaries, demoDayRecords, discoveryTags, koreanDate, nextAnniversary, nextMidnightDelay, pastOnThisDay } from './archive-calendar.js';

function useKoreanToday() {
  const [today, setToday] = useState(() => koreanDate());
  useEffect(() => {
    let timer;
    function update() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(koreanDate(now));
      timer = window.setTimeout(update, nextMidnightDelay(now));
    }
    const resume = () => { if (document.visibilityState === 'visible') update(); };
    update();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', update);
    };
  }, []);
  return today;
}

export function TodayArchive({ result, onTagSearch }) {
  const today = useKoreanToday();
  const [demo, setDemo] = useState(false);
  const [year, setYear] = useState('all');
  const records = demo ? demoDayRecords(today) : pastOnThisDay(result.data ?? [], today);
  const years = [...new Set(records.map(item => item.event_date.slice(0, 4)))].sort();
  const activeYear = years.includes(year) ? year : 'all';
  const filtered = activeYear === 'all' ? records : records.filter(item => item.event_date.startsWith(activeYear));
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'long' })
    .format(new Date(today + 'T00:00:00Z'));
  const next = anniversaries.map(item => ({ ...item, ...nextAnniversary(today, item.month, item.day) }))
    .filter(item => Number.isFinite(item.days)).sort((left, right) => left.days - right.days)[0];
  useEffect(() => setYear('all'), [today, demo]);

  return <section className="today-archive" id="today-archive" aria-labelledby="today-archive-heading">
    <header className="archive-intro">
      <span className="panel-eyebrow">A MOMENT IN THE GALAXY</span>
      <h2 id="today-archive-heading" tabIndex={-1}>오늘의 BTS 타임캡슐</h2>
      <p>같은 날의 기록을 만나고, 새로운 주제로 이어가세요.</p>
      <time className="archive-today" dateTime={today}><i aria-hidden="true" /> {dateLabel} <span>KST</span></time>
    </header>
    <div className="archive-grid">
      <section className="panel time-capsule" aria-label="과거의 오늘">
        <header className="archive-card-heading"><div><span className="archive-symbol" aria-hidden="true">◷</span><h3>과거의 오늘</h3></div>
          <span className={`archive-data-badge ${demo ? 'is-demo' : ''}`}>{demo ? '예시 모드' : '등록 자료 기준'}</span></header>
        <div className="archive-controls"><div className="archive-years" role="group" aria-label="타임캡슐 연도 필터">
          {['all', ...years].map(value => <button type="button" key={value} aria-pressed={activeYear === value}
            onClick={() => setYear(value)}>{value === 'all' ? '전체' : value}</button>)}
        </div><button type="button" className="archive-demo-toggle" aria-pressed={demo}
          onClick={() => setDemo(value => !value)}>{demo ? '예시 끄기' : '예시 보기'}</button></div>
        {demo || result.status === 'ready' ? <>
          <p className="archive-count" role="status">{activeYear === 'all' ? '과거 같은 날' : activeYear + '년'} · {filtered.length}건</p>
          {filtered.length > 0 ? <div className="capsule-scroll" role="region" aria-label="타임캡슐 카드 목록" tabIndex={0}>
            <ol className="capsule-list">{filtered.map(item => <li key={item.id}>
              <span className="capsule-dot" aria-hidden="true" />
              <article className="capsule-card"><div className="capsule-card-meta"><time dateTime={item.event_date}>{item.event_date.replaceAll('-', '.')}</time>
                <span>{item.is_demo ? '예시 자료' : item.source}</span></div>
                <h4>{item.is_demo ? item.title : <a href={evidenceLink(item.id)}>{item.title}</a>}</h4>
                <p>{item.record}</p>
                {!item.is_demo && <a className="capsule-source" href={evidenceLink(item.id)}>{item.id} · 근거와 원문 확인 →</a>}
              </article>
            </li>)}</ol>
          </div> : <div className="capsule-empty"><span aria-hidden="true">✧</span>
            <h4>오늘의 기록을 기다리고 있어요.</h4><p>오늘과 월·일이 같은 과거 활동이 아직 등록되지 않았습니다.</p>
            <button type="button" onClick={() => setDemo(true)}>예시로 화면 확인 →</button></div>}
        </> : <div className="capsule-empty"><Status status={result.status} /></div>}
        <footer className="archive-panel-note">{demo ? '날짜·내용은 동작 확인용 예시이며, 실제 활동 기록이 아닙니다.'
          : '활동 날짜가 있는 등록 자료에서 과거 같은 월·일을 찾습니다.'}</footer>
      </section>
      <div className="archive-side">
        <section className="panel discovery-panel" aria-label="추천 탐색 태그">
          <header className="archive-card-heading"><div><span className="archive-symbol" aria-hidden="true">✦</span><h3>은하수 탐색</h3></div>
            <span className="archive-data-badge">추천 태그</span></header>
          <p className="discovery-description">궁금한 키워드를 골라 갤럭시에서 찾아보세요.</p>
          <div className="discovery-tags">{discoveryTags.map(tag => <button key={tag} type="button"
            aria-label={`${tag} 갤럭시 검색`} onClick={() => onTagSearch(tag)}>#{tag}</button>)}</div>
          <p className="archive-panel-note">추천 키워드입니다. 등록 자료가 없는 주제는 검색 결과가 없을 수 있어요.</p>
        </section>
        {next && <section className="panel anniversary-panel" aria-label="다음 주요 기념일">
          <div><span className="panel-eyebrow">NEXT MOMENT</span><h3>{next.title}</h3>
            <time dateTime={next.date}>{next.date.replaceAll('-', '.')}</time></div>
          <div className="anniversary-counter" role="status"><span>{next.days === 0 ? 'TODAY' : 'D-DAY'}</span>
            <strong>{next.days === 0 ? 'D-Day' : `D-${next.days}`}</strong></div>
          <footer>한국 날짜 기준 · <a href={next.url} target="_blank" rel="noopener noreferrer">날짜 출처: {next.source} ↗</a></footer>
        </section>}
      </div>
    </div>
  </section>;
}
