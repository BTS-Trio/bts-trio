import React, { useEffect, useState } from 'react';
import { evidenceLink, Status } from './research.jsx';
import { anniversaries, dayIndex, demoDayRecords, koreanDate, nextAnniversary, nextMidnightDelay, pastOnThisDay } from './archive-calendar.js';
import { recommendedContent } from './recommended-content.js';
import { EraWindowButton } from './era-window.jsx';
import { capsuleRecords } from './collected-calendar.js';
import './collected-calendar.css';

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

function ContentThumbnail({ item }) {
  const [failed, setFailed] = useState(false);
  return <div className="recommendation-thumbnail" aria-hidden="true">
    {failed ? <span>▶</span> : <img src={item.thumbnail} alt="" loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
  </div>;
}

function RecommendedContent({ today }) {
  const dailyIndex = dayIndex(today) % recommendedContent.length;
  const [selection, setSelection] = useState({ day: today, index: dailyIndex });
  const index = selection.day === today ? selection.index : dailyIndex;
  const item = recommendedContent[index];
  return <section className="panel discovery-panel" aria-label="오늘의 추천 콘텐츠">
    <header className="archive-card-heading"><div><span className="archive-symbol" aria-hidden="true">✦</span><h3>오늘의 추천 콘텐츠</h3></div>
      <span className="archive-data-badge">공식 영상</span></header>
    <div className="recommendation-body" aria-live="polite" aria-atomic="true">
      <ContentThumbnail key={item.id} item={item} />
      <div className="recommendation-details"><span>{item.type}</span><h4>BTS ‘{item.title}’</h4><p>{item.channel}</p></div>
    </div>
    <div className="recommendation-actions">
      <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${item.title} 공식 영상 보기 (새 창)`}>영상 보기 ↗</a>
      <EraWindowButton videoId={item.id} />
      <button type="button" onClick={() => setSelection({ day: today, index: (index + 1) % recommendedContent.length })}>다른 콘텐츠 추천 ↻</button>
    </div>
    <p className="archive-panel-note">등록된 공식 영상 중 한 편을 추천합니다.</p>
  </section>;
}

export function TodayArchive({ result }) {
  const today = useKoreanToday();
  const [demo, setDemo] = useState(false);
  const [year, setYear] = useState('all');
  const [reference, setReference] = useState('');
  const [collection, setCollection] = useState({status:'loading',documents:[]});
  const referenceDate = dayIndex(reference) !== null && reference <= today ? reference : today;
  useEffect(() => {
    let disposed=false;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    fetch('/data/bts_knowledge.json',{signal:controller.signal,cache:'no-store'})
      .then(r=>{if(!r.ok)throw Error();return r.json();})
      .then(d=>{if(!Array.isArray(d.documents))throw Error();if(!disposed)setCollection({status:'ready',documents:d.documents});})
      .catch(()=>{if(!disposed)setCollection({status:'error',documents:[]});})
      .finally(()=>clearTimeout(timer));
    return ()=>{disposed=true;controller.abort();clearTimeout(timer);};
  },[]);
  const ready = result.status === 'ready' || collection.status === 'ready';
  const actualRecords = capsuleRecords(result.data ?? [], collection.documents, referenceDate);
  const showingDemo = ready && actualRecords.length === 0 && demo;
  const records = showingDemo ? demoDayRecords(referenceDate) : actualRecords;
  const years = [...new Set(records.map(item => item.event_date.slice(0, 4)))].sort();
  const activeYear = years.includes(year) ? year : 'all';
  const filtered = activeYear === 'all' ? records : records.filter(item => item.event_date.startsWith(activeYear));
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'long' })
    .format(new Date(today + 'T00:00:00Z'));
  const next = anniversaries.map(item => ({ ...item, ...nextAnniversary(today, item.month, item.day) }))
    .filter(item => Number.isFinite(item.days)).sort((left, right) => left.days - right.days)[0];
  useEffect(() => setYear('all'), [referenceDate, demo]);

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
          <span className={`archive-data-badge ${showingDemo ? 'is-demo' : ''}`}>{showingDemo ? '예시 모드' : '등록·수집 자료 기준'}</span></header>
        <div className="archive-reference"><label>기준 날짜 <input type="date" value={referenceDate} max={today} onChange={e=>{setReference(e.target.value);setDemo(false);}} /></label>
          {referenceDate !== today && <button type="button" onClick={()=>setReference('')}>오늘로 돌아가기</button>}</div>
        <div className="archive-controls"><div className="archive-years" role="group" aria-label="타임캡슐 연도 필터">
          {['all', ...years].map(value => <button type="button" key={value} aria-pressed={activeYear === value}
            onClick={() => setYear(value)}>{value === 'all' ? '전체' : value}</button>)}
        </div>{ready && actualRecords.length === 0 && <button type="button" className="archive-demo-toggle" aria-pressed={showingDemo}
          onClick={() => setDemo(value => !value)}>{showingDemo ? '예시 숨기기' : '예시 보기'}</button>}</div>
        {ready ? <>
          <p className="archive-count" role="status">{showingDemo ? '등록·수집 기록 0건 · 예시 1건' : `${referenceDate}보다 이전의 같은 월·일 · ${activeYear === 'all' ? '전체 연도' : activeYear + '년'} · 자료 기록 ${filtered.length}건`}</p>
          {filtered.length > 0 ? <div className="capsule-scroll" role="region" aria-label="타임캡슐 카드 목록" tabIndex={0}>
            <ol className="capsule-list">{filtered.map(item => <li key={item.id}>
              <span className="capsule-dot" aria-hidden="true" />
              <article className="capsule-card"><div className="capsule-card-meta"><time dateTime={item.event_date}>{item.event_date.replaceAll('-', '.')}</time>
                <span>{item.is_demo ? '예시 자료' : item.source}</span></div>
                <h4>{item.is_demo ? item.title : <a href={item.collected_kind ? item.url : evidenceLink(item.id)} target={item.collected_kind ? '_blank' : undefined} rel={item.collected_kind ? 'noopener noreferrer' : undefined}>{item.title}</a>}</h4>
                {item.date_label && <p className="archive-date-label">{item.date_label} / 원문 확인 필요</p>}
                <p>{item.record}</p>
                {!item.is_demo && <a className="capsule-source" href={item.collected_kind ? item.url : evidenceLink(item.id)} target={item.collected_kind ? '_blank' : undefined} rel={item.collected_kind ? 'noopener noreferrer' : undefined}>{item.id} · {item.collected_kind ? '출처 원문 확인 ↗' : '근거와 원문 확인 →'}</a>}
              </article>
            </li>)}</ol>
          </div> : <div className="capsule-empty"><span aria-hidden="true">✧</span>
            <h4>같은 날짜의 기록을 기다리고 있어요.</h4><p>선택한 날짜와 월·일이 같은 과거 자료를 현재 자료함에서 찾지 못했습니다. 해당 활동이 없었다는 뜻은 아닙니다.</p></div>}
        </> : <div className="capsule-empty"><Status status={collection.status === 'loading' ? 'loading' : result.status} /></div>}
        {collection.status === 'error' && <p className="archive-panel-note">자동 수집 자료함에 연결하지 못했습니다. 불러온 기존 자료만 표시합니다.</p>}
        <footer className="archive-panel-note">{showingDemo ? '날짜·내용은 동작 확인용 예시이며, 실제 활동 기록이 아닙니다.'
          : '날짜가 있는 등록 자료와 수집 자료를 연결합니다. 음악은 자료실 발매일, 기사·영상은 게시일 기준이며 활동 발생일과 다를 수 있습니다. 연도·월만 있는 날짜는 제외합니다. 자동 사실 검증 결과가 아닙니다.'}</footer>
      </section>
      <div className="archive-side">
        <RecommendedContent today={today} />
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
