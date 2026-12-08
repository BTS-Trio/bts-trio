import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEraWindow } from './era-window.jsx';

function safeLink(value) {
  try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; }
  catch { return null; }
}
function dateText(value) {
  const d = new Date(value);
  return value && Number.isFinite(d.valueOf()) ? d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '발행 기록 없음';
}
export default function NewsCard({ article: a, compact, illustrated = false }) {
  const eraWindow = useEraWindow();
  const id = useId();
  const anchor = useRef(null), panel = useRef(null);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const open = !eraWindow?.isOpen && !dismissed && (hovered || focused || pinned);
  const image = safeLink(a.image_url);
  const close = () => { setPinned(false); setDismissed(true); };
  const place = () => {
    const r = anchor.current.getBoundingClientRect();
    const width = Math.min(400, window.innerWidth - 24);
    setPosition({ left: Math.max(12, Math.min(r.left + Math.min(r.width * .3, 160), window.innerWidth - width - 12)), top: Math.max(12, Math.min(r.top + 12, window.innerHeight - 480)) });
  };
  const leave = e => {
    const target = e.relatedTarget;
    if (target instanceof Node && (anchor.current?.contains(target) || panel.current?.contains(target))) return;
    setHovered(false); setFocused(false); setPinned(false);
  };
  useEffect(() => {
    if (!open) return;
    const dismiss = e => { if (!panel.current?.contains(e.target)) { setHovered(false); setFocused(false); setPinned(false); } };
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => { window.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss); };
  }, [open]);
  return <li ref={anchor} className="news-card"
    onMouseEnter={() => { place(); setHovered(true); setDismissed(false); }}
    onMouseLeave={leave}
    onFocusCapture={e => { if (e.target.matches(':focus-visible')) { place(); setFocused(true); } }}
    onBlurCapture={leave}
    onKeyDown={e => { if (e.key === 'Escape') { close(); e.stopPropagation(); } }}>
    <a className="news-item" href={safeLink(a.url)} target="_blank" rel="noopener noreferrer">
      {illustrated && <span className="news-list-visual" aria-hidden="true">{image && !imageFailed
        ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />
        : <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="10" y="6" width="28" height="36" rx="3" /><path d="M16 15h16m-16 7h16m-16 7h10m-10 7h14" /></svg>}</span>}
      <span className="news-badge">Google 뉴스 · {a.source_type === 'GOOGLE_KR_RSS' ? '한국어 검색' : '영문 검색'} · {a.publisher}</span>
      <strong>{a.title}</strong>
      {!compact && a.summary && <span className="news-summary">{a.summary}</span>}
      <time dateTime={a.published_at}>발행: {dateText(a.published_at)}</time>
    </a>
    <button type="button" className="news-preview-toggle" aria-expanded={open} aria-controls={id}
      onClick={() => { place(); if (pinned) close(); else { setPinned(true); setDismissed(false); } }}>
      {pinned && open ? '미리보기 닫기' : '미리보기'}
    </button>
    {!compact && <a className="news-card-original" href={safeLink(a.url)} target="_blank" rel="noopener noreferrer">외부 원문 이동 ↗</a>}
    {open && createPortal(<section ref={panel} id={id} className="news-preview news-preview-floating" style={position} onMouseLeave={leave} aria-label={`${a.title} 미리보기`}>
      <div className="news-preview-heading"><span>기사 미리보기 · 사람 검토 전</span><button type="button" onClick={close} aria-label="기사 미리보기 닫기">닫기</button></div>
      {image && !imageFailed ? <figure><img src={image} alt="출처에서 제공한 기사 미리보기 사진" loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} /><figcaption>출처 제공 사진 · 이용 권한은 원문에서 확인하세요.</figcaption></figure> : <div className="news-preview-no-image">이 기사에 제공된 미리보기 사진이 없습니다.</div>}
      <h3>{a.title}</h3>
      <p className="news-badge">{a.publisher} · {dateText(a.published_at)}</p>
      <p className="news-preview-summary">{a.summary || '수집된 자료에 기사 설명이 없습니다. 제목과 출처를 먼저 살펴보고, 자세한 내용은 아래 원문 링크에서 확인하세요.'}</p>
      <p className="news-note">이 미리보기는 수집된 제목·설명입니다. 기사 전문이나 사실 검증 결과가 아닙니다.</p>
      <a className="news-preview-original" href={safeLink(a.url)} target="_blank" rel="noopener noreferrer">{a.url_kind === 'google_news_link' ? 'Google 뉴스에서 원문으로 이동 ↗' : '등록된 원문 열기 ↗'}</a>
    </section>, document.body)}
  </li>;
}
