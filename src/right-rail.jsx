import React, { useEffect, useState } from 'react';
import { evidenceLink, Status } from './research.jsx';
import { LatestNews, useNewsArchive } from './news.jsx';

const feedLimit = 5;
const refreshInterval = 60_000;

function useEvidenceFeed() {
  const [state, setState] = useState({ status: 'loading', items: [], checkedAt: null });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let controller;
    let disposed = false;
    let pending = false;

    async function load() {
      if (pending || disposed) return;
      pending = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 10_000);
      setState(previous => ({ ...previous, status: 'loading' }));
      try {
        const response = await fetch('/api/evidence', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(response.status === 503 ? 'unavailable' : 'error');
        const records = await response.json();
        if (!Array.isArray(records)) throw new Error('error');
        const unique = [...new Map(records.map(item => [item.id, item])).values()];
        const items = unique.sort((left, right) =>
          (right.verified_on ?? '').localeCompare(left.verified_on ?? '')
          || (right.event_date ?? '').localeCompare(left.event_date ?? '')
          || left.id.localeCompare(right.id)).slice(0, feedLimit);
        if (!disposed) setState({ status: 'ready', items, checkedAt: new Date() });
      } catch (error) {
        if (!disposed) setState(previous => ({ ...previous,
          status: error.message === 'unavailable' ? 'unavailable' : 'error' }));
      } finally {
        window.clearTimeout(timeout);
        pending = false;
      }
    }

    load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, refreshInterval);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      controller?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [revision]);

  return { ...state, refresh: () => setRevision(value => value + 1) };
}

function ExternalLink({ item, children }) {
  let safe = false;
  try { safe = ['https:', 'http:'].includes(new URL(item.url).protocol); } catch { /* Missing source URL. */ }
  return safe ? <a href={item.url} target="_blank" rel="noopener noreferrer">{children} <span aria-hidden="true">↗</span></a> : null;
}

function ProofPanel({ question, result, sourceLabel = '답변에 사용된 출처' }) {
  const status = result?.status ?? 'idle';
  const evidence = status === 'ready' ? result.data.evidence : [];
  return <section className="panel proof-panel" aria-label="근거 검증 Proof Lab">
    <header className="live-panel-heading">
      <span className="proof-emblem" aria-hidden="true">✓</span>
      <div><span className="panel-eyebrow">PROOF LAB</span><h2>근거 검증</h2></div>
      <a className="panel-more" href="#proof" aria-label="Proof Lab 열기">↗</a>
    </header>
    {status === 'idle' ? <div className="proof-idle">
      <p>답변의 근거를 한눈에.</p>
      <p>질문을 검색하면 사용된 출처와 원문 링크가 여기에 표시됩니다.</p>
      <span className="proof-waiting"><i aria-hidden="true" /> 질문 대기 중</span>
    </div> : <div className="proof-response" aria-live="polite" aria-busy={status === 'loading'}>
      <p className="proof-question">{question}</p>
      {status === 'ready' ? evidence.length > 0 ? <details className="proof-popover" key={question} open>
        <summary><span>{sourceLabel} <b>{evidence.length}</b></span><span className="proof-chevron" aria-hidden="true">⌄</span></summary>
        <ul className="proof-source-list" aria-label={sourceLabel}>
          {evidence.map(item => <li key={item.id}>
            <a className="proof-source-title" href={evidenceLink(item.id)}><span className="evidence-id">{item.id}</span><strong>{item.title}</strong></a>
            <p>{item.source}</p>
            <div className="proof-source-meta"><span>원문 확인 {item.verified_on}</span><ExternalLink item={item}>원문</ExternalLink></div>
          </li>)}
        </ul>
      </details> : <p className="proof-empty">{sourceLabel === '답변에 사용된 출처'
        ? '기존 등록 자료에서 답변 근거를 찾지 못했습니다.' : '선택한 조건에 연결된 기존 자료가 없습니다. 자동 수집 자료의 출처는 해당 검색 결과에서 확인하세요.'}</p>
        : <Status status={status} />}
    </div>}
    <footer className="proof-footnote">출처와 원문을 함께 확인하세요.</footer>
  </section>;
}

function UpdateFeed() {
  const feed = useEvidenceFeed();
  const news = useNewsArchive();
  const [view, setView] = useState('news');
  const showingNews = view === 'news';
  const newsDate = new Date(news.data?.last_successful_fetch_at);
  const newsTime = Number.isFinite(newsDate.valueOf()) ? newsDate.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ' KST' : '기록 없음';
  const newsState = news.status === 'error' || news.data?.status === 'error' ? '연결 확인 필요'
    : !news.data ? '수집 기록 확인 중' : news.data.status === 'partial' ? '일부 출처 연결'
      : news.data.status === 'not_collected' ? '수집 대기' : '수집 확인';
  const checkedTime = feed.checkedAt?.toLocaleTimeString('ko-KR', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  return <section className="panel update-panel" aria-label="최근 업데이트 피드">
    <header className="live-panel-heading">
      <span className="update-emblem" aria-hidden="true">✦</span>
      <div><span className="panel-eyebrow">ARCHIVE FEED</span><h2>최근 업데이트</h2></div>
      {showingNews ? <a className="panel-more" href="#press" aria-label="보도·기사 전체 보기">↗</a>
        : <button className="feed-refresh" type="button" onClick={feed.refresh}
          disabled={feed.status === 'loading'} aria-label="업데이트 목록 새로고침" title="목록 새로고침">↻</button>}
    </header>
    <div className="feed-views" role="group" aria-label="업데이트 종류">
      <button type="button" aria-pressed={showingNews} onClick={() => setView('news')}>최근 보도</button>
      <button type="button" aria-pressed={!showingNews} onClick={() => setView('evidence')}>공식 자료</button>
    </div>
    <div className="feed-sync">
      <span className="sync-badge"><i aria-hidden="true" /> {showingNews ? newsState : '등록 자료 · 원문 확인일 기준'}</span>
      <p>{showingNews ? `최근 수집: ${newsTime}` : '공식 자료 자동 수집: 연결 대기'}</p>
    </div>
    {showingNews ? <div className="feed-scroll news-feed-scroll" role="region" aria-label="최근 보도 카드 목록" tabIndex={0} aria-busy={news.status === 'loading'}>
      <LatestNews compact updates />
    </div> : <>
    <p className="feed-description">등록된 공식 자료 · 원문 확인일순</p>
    <div className="feed-scroll" role="region" aria-label="업데이트 카드 목록" tabIndex={0} aria-busy={feed.status === 'loading'}>
      {feed.items.length > 0 && <ol className="feed-cards">
        {feed.items.map(item => <li key={item.id}>
          <article className="feed-card">
            <div className="feed-card-top"><span className="feed-kind">{item.kind === 'grammy' ? '수상 기록' : '공식 공지'}</span><span>{item.id}</span></div>
            <h3><a href={evidenceLink(item.id)}>{item.title}</a></h3>
            <p className="feed-summary">{item.record}</p>
            <div className="feed-source"><span>{item.source}</span><ExternalLink item={item}>원문</ExternalLink></div>
            <time dateTime={item.verified_on}>원문 확인 {item.verified_on}</time>
          </article>
        </li>)}
      </ol>}
      {feed.status !== 'ready' && (feed.items.length === 0 || feed.status !== 'loading') && <div className="feed-message">
        {feed.items.length > 0 && <p>이전에 불러온 목록입니다.</p>}
        <Status status={feed.status} />
      </div>}
      {feed.status === 'ready' && feed.items.length === 0 && <p className="feed-message" role="status">아직 등록된 자료가 없습니다.</p>}
    </div>
    <footer className="feed-footer"><span role="status">{feed.status === 'loading' ? '목록 확인 중…'
      : feed.status !== 'ready' ? '목록 갱신 실패'
        : `목록 확인 ${checkedTime} KST · ${feed.items.length}건`}</span><a href="#timeline">활동 타임라인 →</a></footer>
    </>}
  </section>;
}

export function RightRail({ question = '', result, sourceLabel }) {
  return <aside className="rail live-rail" aria-label="근거 검증과 업데이트">
    <ProofPanel question={question} result={result} sourceLabel={sourceLabel} />
    <UpdateFeed />
  </aside>;
}
