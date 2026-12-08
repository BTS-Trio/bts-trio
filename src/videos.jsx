import React, { useEffect, useState } from 'react';
import './videos.css';

export function OfficialVideos({ searchQuery = '', archiveMode = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [channel, setChannel] = useState('');
  const [query, setQuery] = useState('');
  const [playing, setPlaying] = useState(null);
  const [limit, setLimit] = useState(6);
  useEffect(() => { setLimit(6); setPlaying(null); }, [channel, query, searchQuery]);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    fetch('/api/videos', { signal: controller.signal, cache: 'no-store' })
      .then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then(d => { if (!Array.isArray(d.videos)) throw Error(); if (!disposed) setData(d); })
      .catch(() => { if (!disposed) setError(true); })
      .finally(() => clearTimeout(timer));
    return () => { disposed = true; controller.abort(); clearTimeout(timer); };
  }, []);
  const videos = (data?.videos || []).filter(v => /^[A-Za-z0-9_-]{11}$/.test(v.id)
    && (!channel || v.channel_name === channel) && [query, searchQuery].every(term =>
      [v.title, v.channel_name, v.description].join(' ').normalize('NFKC').toLocaleLowerCase().includes(term.trim().normalize('NFKC').toLocaleLowerCase())));
  const ordered = [...videos].sort((a, b) => (Date.parse(b.published_at) || 0) - (Date.parse(a.published_at) || 0));
  const active = ordered.find(v => v.id === playing) || ordered[0];
  return <section className={`official-videos${archiveMode ? ' archive-screen' : ''}`}  aria-label="공식 유튜브 영상">
    <h3>{archiveMode ? '공식 영상 · 콘텐츠 바로보기' : '공식 채널의 새 영상'}</h3>
    <p>공식 채널의 제목·게시일·썸네일을 모았습니다. 영상 내용의 사실 검증을 마쳤다는 뜻은 아닙니다.</p>
    <p className="muted">최근 공개 목록부터 수집하며 전체 과거 영상·재생목록을 포함하지 않습니다. HYBE LABELS는 제목에 BTS·멤버 이름이 있는 영상만 골라 누락될 수 있습니다.</p>
    <div className="video-filters">
      <label>채널<select value={channel} onChange={e => setChannel(e.target.value)}><option value="">전체</option><option>BANGTANTV</option><option>HYBE LABELS</option></select></label>
      <label>영상 제목 검색<input value={query} onChange={e => setQuery(e.target.value)} placeholder="예: 정국, BTS" /></label>
    </div>
    {!data && <p role="status">{error ? '영상 목록 연결에 실패했습니다. 서버 실행 상태를 확인하고 새로고침해 주세요.' : '공식 영상 목록을 불러오는 중입니다.'}</p>}
    {data && <p role="status">보관 영상 {data.total_count}개 · 검색 결과 {videos.length}개 · 최근 수집 {(data.data_last_collected_at || data.last_successful_fetch_at) ? new Date((data.data_last_collected_at || data.last_successful_fetch_at)).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '기록 없음'}{data.status !== 'ok' ? ' · 일부 또는 전체 채널 수집을 확인해야 합니다.' : ''}</p>}
    {archiveMode && active && <div className="archive-feature">
      <div className="archive-feature-media">{playing === active.id
        ? <div className="video-player"><iframe key={active.id} title={active.title} src={`https://www.youtube-nocookie.com/embed/${active.id}?rel=0`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /><button type="button" onClick={() => setPlaying(null)}>플레이어 닫기</button></div>
        : <button className="video-thumbnail" type="button" onClick={() => setPlaying(active.id)} aria-label={`${active.title} 재생`}><img src={`https://i.ytimg.com/vi/${active.id}/hqdefault.jpg`} alt="" referrerPolicy="no-referrer" /><span>▶ 영상 재생</span></button>}</div>
      <aside className="archive-feature-info"><span className="archive-eyebrow">OFFICIAL CONTENT</span><h4>{active.title}</h4><p>{active.description || '공식 채널에 공개된 영상입니다. 재생 버튼으로 바로 감상할 수 있습니다.'}</p><dl><div><dt>공식 채널</dt><dd>{active.channel_name}</dd></div><div><dt>게시일</dt><dd>{new Date(active.published_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</dd></div></dl><a href={`https://www.youtube.com/watch?v=${active.id}`} target="_blank" rel="noopener noreferrer">YouTube 원본 보기 ↗</a><p className="muted">관련 출처와 근거 기록은 페이지 하단에서 확인하세요.</p></aside>
    </div>}
    <ul className="official-video-grid">{(archiveMode ? ordered.slice(0, limit) : videos).map(v => <li key={v.id}>
      <article>
        {!archiveMode && playing === v.id ? <div className="video-player"><iframe title={v.title} src={`https://www.youtube-nocookie.com/embed/${v.id}?rel=0`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /><button type="button" onClick={() => setPlaying(null)}>플레이어 닫기</button></div>
          : <button className="video-thumbnail" type="button" onClick={() => setPlaying(v.id)} aria-label={`${v.title} 재생`}><img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" /><span>▶ 재생</span></button>}
        <h4>{v.title}</h4><p>{v.channel_name} · <time dateTime={v.published_at}>{new Date(v.published_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</time></p>
        <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">YouTube 원본 보기 ↗</a>
      </article>
    </li>)}</ul>
    {archiveMode && ordered.length > limit && <button className="action" type="button" onClick={() => setLimit(n => n + 6)}>영상·콘텐츠 6개 더 보기</button>}
    {data && !videos.length && <p>조건에 맞는 저장 영상이 없습니다.</p>}
    <p className="muted">재생 버튼을 누르면 YouTube 플레이어에 연결됩니다. 재생이 제한된 영상은 원본 링크로 확인하세요.</p>
  </section>;
}
