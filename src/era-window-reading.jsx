import React, { useEffect, useState } from 'react';
import { resolveEraReading } from './era-window-reading.js';

export function useEraReading(album, track) {
  const [resource, setResource] = useState({ status: 'loading', data: null });
  useEffect(() => {
    const controller = new AbortController();
    fetch('/data/era-window-reading.json', { signal: controller.signal, cache: 'no-store' })
      .then(response => { if (!response.ok) throw Error('reading unavailable'); return response.json(); })
      .then(data => setResource({ status: 'ready', data }))
      .catch(error => { if (error.name !== 'AbortError') setResource({ status: 'error', data: null }); });
    return () => controller.abort();
  }, []);
  return { ...resolveEraReading(resource.data, album, track), status: resource.status };
}

export function EraSummary({ track, reading }) {
  const entry = reading.summary;
  return <section className="era-reading-panel era-summary" aria-label="선택한 곡의 가사 요약과 해설">
    <header><h2>AI 요약</h2><span>가사·곡 해설</span></header>
    <div className="era-reading-content" tabIndex={0} role="region" aria-label="가사의 이야기와 의미">
      {track && <p className="era-reading-title">{track.title}</p>}
      {entry ? <p>{entry.text}</p>
        : <p className="era-reading-empty">{reading.status === 'loading' ? '가사 요약을 불러오는 중입니다.' : reading.status === 'error' ? '가사 요약 자료를 불러오지 못했습니다.' : !track ? '수록곡을 선택하면 가사의 이야기와 의미를 확인할 수 있습니다.' : '이 곡의 가사 요약은 아직 준비 중입니다.'}</p>}
    </div>
    {entry && <div className="era-reading-credit"><span>AI 해석 · 검토 전</span><a href={entry.source.url} target="_blank" rel="noopener noreferrer">{entry.source.label} ↗</a></div>}
  </section>;
}

export function EraLyrics({ track, reading }) {
  const entry = reading.lyrics;
  return <section className="era-reading-panel era-lyrics" aria-label="선택한 곡의 가사">
    <header><h2>가사</h2><span>{track?.title ?? '수록곡 선택 대기'}</span></header>
    <div className="era-reading-content" tabIndex={0} role="region" aria-label="가사 내용">
      {entry ? <p className="era-lyrics-text">{entry.text}</p> : <p className="era-reading-empty">{!track ? '수록곡이 연결되면 곡별 가사를 확인할 수 있습니다.' : reading.status === 'loading' ? '가사 연결 상태를 확인하고 있습니다.' : reading.status === 'error' ? '가사 자료를 불러오지 못했습니다.' : '이 곡의 가사는 아직 연결되지 않았습니다.'}</p>}
    </div>
    {entry && <div className="era-reading-credit"><span>{entry.rights}</span><a href={entry.source.url} target="_blank" rel="noopener noreferrer">{entry.source.label} ↗</a></div>}
  </section>;
}
