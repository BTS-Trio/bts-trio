import React, { createContext, useContext, useEffect, useState } from 'react';
import './news.css';
const NewsContext = createContext({ status: 'loading', data: null });
export function useNewsArchive() { return useContext(NewsContext); }
function safeLink(value) {
  try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; }
  catch { return null; }
}
function dateText(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.valueOf()) ? date.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '확인 기록 없음';
}
export function NewsProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', data: null });
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/news', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw Error('news_request_failed');
        const data = await response.json();
        if (!Array.isArray(data.articles)) throw Error('invalid_news_data');
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      } catch { if (!controller.signal.aborted) setState(s => ({ ...s, status: 'error' })); }
    }
    load(); const interval = setInterval(load, 60_000);
    return () => { controller.abort(); clearInterval(interval); };
  }, []);
  return <NewsContext.Provider value={state}>{children}</NewsContext.Provider>;
}
export function LatestNews({ compact = false, updates = false }) {
  const { data, status } = useContext(NewsContext);
  const [query, setQuery] = useState('');
  if (!data) return <p className="news-message" role="status">{status === 'loading' ? '최신 기사 목록을 확인하고 있습니다.' : '기사 목록에 연결하지 못했습니다. 잠시 후 다시 확인해 주세요.'}</p>;
  const items = data.articles.filter(a => typeof a.title === 'string' && safeLink(a.url));
  const shown = items.filter(a => (a.title + ' ' + (a.publisher || '')).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).slice(0, compact ? 4 : 250);
  const stale = data.last_successful_fetch_at && Date.now() - new Date(data.last_successful_fetch_at).valueOf() > 36 * 60 * 60 * 1000;
  return <div className={`news-list ${compact ? 'news-compact' : ''}`}>
    <p className="news-note">수집된 보도입니다. 사실 확인을 마친 기사라는 뜻은 아닙니다.</p>
    {(status === 'error' || data.status === 'error') && <p className="news-warning" role="status">최근 수집·연결에 실패했습니다. 이전에 저장한 목록을 보여 줍니다.</p>}
    {stale && <p className="news-warning">최근 36시간 동안 새 수집을 확인하지 못했습니다.</p>}
    {!compact && <>
      <label className="news-search">기사 제목·매체 검색<input value={query} onChange={e => setQuery(e.target.value)} placeholder="곡명이나 기사 제목을 입력하세요" /></label>
      <p className="news-note">BTS 전체 관련 보도를 검색합니다. 곡별 기사·차트 자료가 전부 확보됐다는 뜻은 아닙니다.
        {data.catalog_song_count ? ` 팀 자료의 등록 곡 ${data.catalog_song_count}개를 별도 관리하며, 전곡 누락 여부는 확인 중입니다.` : ''}</p>
      <p className="news-note">Google 뉴스: {data.sources?.GLOBAL_RSS?.status === 'ok' ? '수집 확인' : '연결 확인 필요'} / 네이버: {data.sources?.KR_NEWS?.status === 'ok' ? '수집 확인' : data.sources?.KR_NEWS?.status === 'not_configured' ? '연결 준비 중' : '연결 확인 필요'}</p>
    </>}
    {shown.length ? <ul aria-label={updates ? '최근 수집한 기사' : 'BTS 관련 기사 목록'}>{shown.map(a => <li key={a.id}>
      <a className="news-item" href={safeLink(a.url)} target="_blank" rel="noopener noreferrer">
        <span className="news-badge">{a.source_type === 'KR_NEWS' ? '국내 보도' : '해외 보도'} · {a.publisher}</span>
        <strong>{a.title}</strong>
        {!compact && a.summary && <span className="news-summary">{a.summary}</span>}
        <time dateTime={a.published_at}>발행: {dateText(a.published_at)}</time>
        {!compact && <span className="news-note">사람 검토 전 · {a.url_kind === 'google_news_link' ? 'Google 뉴스에서 보도 열기' : '등록된 보도 열기'} ↗</span>}
      </a>
    </li>)}</ul> : <p className="news-message">{items.length ? '입력한 말과 일치하는 기사가 없습니다.' : '아직 저장한 기사가 없습니다. 수집이 완료되면 표시됩니다.'}</p>}
    {compact && <a className="news-more" href="#press">보도·기사 전체 보기 →</a>}
  </div>;
}
export function NewsCollectionStatus() {
  const { data, status } = useContext(NewsContext);
  return <footer className="news-syncbar" aria-label="뉴스 수집 상태">{data ? <>뉴스 수집: {status === 'error' || data.status === 'error' ? '연결 확인 필요' : data.status === 'not_collected' ? '수집 대기' : data.status === 'partial' ? '일부 출처 연결' : '수집 확인'} · 최근 확인 {dateText(data.last_successful_fetch_at)} · 보관 기사 {data.total_count}건</> : status === 'loading' ? '뉴스 수집 기록 확인 중' : '뉴스 수집 기록 연결 실패'}</footer>;
}
