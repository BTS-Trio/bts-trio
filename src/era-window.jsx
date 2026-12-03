import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { albumForVideo, otherAlbum, playableAlbums } from './era-window-data.js';
import './era-window.css';

const WindowContext = createContext(null);
export const useEraWindow = () => useContext(WindowContext);
let youtubeLoading;
function loadYouTube() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (youtubeLoading) return youtubeLoading;
  youtubeLoading = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const script = document.createElement('script');
    const done = (error) => {
      clearTimeout(timer);
      window.onYouTubeIframeAPIReady = previous;
      if (error) { script.remove(); youtubeLoading = null; reject(error); }
      else resolve(window.YT);
    };
    const timer = setTimeout(() => done(Error('timeout')), 15000);
    window.onYouTubeIframeAPIReady = () => { done(); previous?.(); };
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => done(Error('network'));
    document.head.append(script);
  });
  return youtubeLoading;
}

function OfficialPlayer({ track, volume, playerRef, onStatus, onReady }) {
  const host = useRef(null);
  const initialVolume = useRef(volume);
  useEffect(() => {
    let disposed = false;
    let player;
    onReady(false);
    onStatus('공식 플레이어 연결 중');
    const timeout = setTimeout(() => {
      if (!disposed) { onReady(false); onStatus('플레이어 응답 없음 · 공식 영상에서 확인해 주세요.'); }
    }, 22000);
    const pauseWhenHidden = () => {
      if (document.hidden) player?.pauseVideo?.();
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    const visibility = new IntersectionObserver(entries => {
      if (!entries[0]?.isIntersecting) player?.pauseVideo?.();
    });
    visibility.observe(host.current);
    loadYouTube().then(YT => {
      if (disposed) return;
      const mount = document.createElement('div');
      host.current.replaceChildren(mount);
      player = new YT.Player(mount, {
        width: '100%', height: '100%', videoId: track.videoId,
        playerVars: { playsinline: 1, controls: 1, autoplay: 0, origin: location.origin },
        events: {
          onReady: event => {
            if (disposed) return;
            clearTimeout(timeout);
            playerRef.current = event.target;
            event.target.getIframe().title = `${track.title} · ${track.channel ?? 'HYBE LABELS'} 공식 플레이어`;
            event.target.setVolume(initialVolume.current);
            onReady(true); onStatus('재생 대기 · 재생 버튼을 눌러 주세요.');
          },
          onStateChange: event => {
            if (!disposed) onStatus(({ '-1': '재생 대기', 0: '재생 완료', 1: '재생 중', 2: '일시정지', 3: '버퍼링 중', 5: '재생 대기' })[event.data] ?? '재생 상태 확인 중');
          },
          onError: event => {
            if (disposed) return;
            clearTimeout(timeout); onReady(false);
            onStatus(`임베드 재생 불가 (${event.data}) · 공식 영상에서 확인해 주세요.`);
          },
          onAutoplayBlocked: () => { if (!disposed) onStatus('자동재생이 제한되었습니다. 공식 플레이어의 재생 버튼을 눌러 주세요.'); },
        },
      });
    }).catch(() => { if (!disposed) { clearTimeout(timeout); onStatus('공식 플레이어에 연결하지 못했습니다. 네트워크를 확인해 주세요.'); } });
    return () => {
      disposed = true; clearTimeout(timeout);
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      visibility.disconnect();
      playerRef.current = null;
      player?.destroy?.();
    };
  }, [track.videoId, track.title, onReady, onStatus, playerRef]);
  return <div className="era-official-player" ref={host} />;
}

export function EraWindowProvider({ children }) {
  const [selection, setSelection] = useState(null);
  const [closing, setClosing] = useState(false);
  const [volume, setVolume] = useState(50);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('재생 대기');
  const player = useRef(null);
  const dialog = useRef(null);
  const returnFocus = useRef(null);
  const closeTimer = useRef(null);
  const playbackTimer = useRef(null);
  const isOpen = Boolean(selection);
  const album = playableAlbums.find(item => item.id === selection?.albumId);
  const track = album?.tracks[selection?.trackIndex ?? 0];
  function open(albumId, videoId) {
    const next = playableAlbums.find(item => item.id === albumId);
    if (!next) return;
    returnFocus.current = document.activeElement;
    setClosing(false); setReady(false); setStatus('공식 플레이어 연결 중');
    setSelection({ albumId, trackIndex: Math.max(0, next.tracks.findIndex(item => item.videoId === videoId)) });
  }
  function close() {
    if (closeTimer.current) return;
    player.current?.stopVideo?.(); setClosing(true); setReady(false);
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;
    closeTimer.current = setTimeout(() => { setSelection(null); setClosing(false); closeTimer.current = null; }, duration);
  }
  useEffect(() => {
    if (!isOpen) return;
    const scroll = { x: window.scrollX, y: window.scrollY };
    const saved = { position: document.body.style.position, top: document.body.style.top,
      width: document.body.style.width, overflow: document.body.style.overflow };
    Object.assign(document.body.style, { position: 'fixed', top: `-${scroll.y}px`, width: '100%', overflow: 'hidden' });
    document.body.classList.add('viewport-mode');
    dialog.current?.querySelector('button')?.focus({ preventScroll: true });
    const keys = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
      if (event.key !== 'Tab') return;
      const elements = [...dialog.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), iframe')];
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keys, true);
    return () => {
      clearTimeout(closeTimer.current); closeTimer.current = null;
      clearTimeout(playbackTimer.current);
      document.removeEventListener('keydown', keys, true);
      Object.assign(document.body.style, saved); document.body.classList.remove('viewport-mode');
      window.scrollTo(scroll.x, scroll.y);
      if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
    };
  }, [isOpen]);
  useEffect(() => { clearTimeout(playbackTimer.current); }, [track?.id, status]);
  function changeTrack(delta) {
    player.current?.stopVideo?.(); setReady(false); setStatus('공식 플레이어 연결 중');
    setSelection(current => ({ ...current, trackIndex: (current.trackIndex + delta + album.tracks.length) % album.tracks.length }));
  }
  function randomAlbum() {
    const next = otherAlbum(album.id);
    if (next) { player.current?.stopVideo?.(); setReady(false); setStatus('공식 플레이어 연결 중'); setSelection({ albumId: next.id, trackIndex: 0 }); }
  }
  function togglePlay() {
    if (!ready || !player.current) return;
    if (player.current.getPlayerState() === 1) player.current.pauseVideo();
    else {
      player.current.getIframe().scrollIntoView({ block: 'nearest', behavior: 'instant' });
      player.current.playVideo();
      clearTimeout(playbackTimer.current);
      playbackTimer.current = setTimeout(() => {
        if (player.current && player.current.getPlayerState() !== 1) setStatus('재생을 시작하지 못했습니다. 공식 플레이어의 재생 버튼을 확인해 주세요.');
      }, 8000);
    }
  }
  return <WindowContext.Provider value={{ open, isOpen }}>
    <div className={`exploration-layer${isOpen ? ' viewport-hidden' : ''}`} inert={isOpen} aria-hidden={isOpen || undefined}>{children}</div>
    {album && createPortal(<section ref={dialog} className={`era-window${closing ? ' is-closing' : ''}`}
      style={{ '--era-accent': album.accent, '--era-glow': album.glow }} data-theme={album.background.theme}
      role="dialog" aria-modal="true" aria-labelledby="era-window-title" aria-describedby="era-media-note">
      <header className="era-window-header"><span>ERA WINDOW <small>시간 너머의 음악</small></span>
        <button type="button" onClick={close} aria-label="ERA WINDOW 닫기">닫기 ×</button></header>
      <div className="era-frame">
        <img key={album.id} className="era-landscape" data-album-id={album.id}
          src={album.background.image} alt={`${album.background.description} · 앨범 표지 색감에서 착안한 AI 풍경`}
          fetchPriority="high" />
      </div>
      <div className="era-window-bottom">
        <div className="era-album-info">
          <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer" className="era-cover-link" aria-label={`${album.title} 공식 앨범 정보`}>
            <img className="era-cover" src={album.cover} alt={`${album.title} 공식 표지`} width="72" height="72" />
          </a>
          <div className="era-album-meta"><span className="era-eyebrow">{album.era}</span>
            <h1 id="era-window-title">{album.title}</h1>
            <time dateTime={album.releaseDate}>{album.releaseDate}</time>
            <div className="era-palette" aria-label="공식 표지 참고 색감">{album.palette.map(color => <i key={color} style={{ backgroundColor: color }} />)}</div>
          </div>
          <p className="era-selected-track"><span>NOW SELECTED</span><b>{track.title}</b></p>
        </div>
        <div className="era-listening">
        <button type="button" className="era-random" onClick={randomAlbum} disabled={closing || playableAlbums.length < 2}>✦ 다른 시간의 창문 열기</button>
        <div className="era-album-picker"><label>앨범 선택 <select aria-label="앨범 선택" value={album.id} disabled={closing} onChange={event => {
          player.current?.stopVideo?.(); setReady(false); setStatus('공식 플레이어 연결 중'); setSelection({ albumId: event.target.value, trackIndex: 0 });
        }}>{playableAlbums.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label></div>
        <div className="era-controls" role="group" aria-label="음악 재생 제어">
          <button type="button" disabled={closing || album.tracks.length < 2} onClick={() => changeTrack(-1)} aria-label="이전 곡">⏮</button>
          <button type="button" className="era-play" disabled={!ready || closing} onClick={togglePlay}>{status === '재생 중' ? '일시정지' : '재생'}</button>
          <button type="button" disabled={closing || album.tracks.length < 2} onClick={() => changeTrack(1)} aria-label="다음 곡">⏭</button>
          <label className="era-volume">음량 <input type="range" min="0" max="100" value={volume} disabled={!ready || closing}
            onChange={event => { const value = Number(event.target.value); setVolume(value); player.current?.setVolume(value); }} /></label>
        </div><p className="era-playback-status" role="status">{status}</p>
        </div>
        <div className="era-player-area">{!closing && <OfficialPlayer key={track.id} track={track} volume={volume} playerRef={player} onStatus={setStatus} onReady={setReady} />}
          <a href={`https://www.youtube.com/watch?v=${track.videoId}`} target="_blank" rel="noopener noreferrer">{track.title} · 공식 영상 보기 ↗</a>
        </div>
      </div>
      <footer className="era-window-footer">
        <p className="era-window-note" id="era-media-note">풍경은 공식 표지의 색감에서 착안한 AI 창작 이미지입니다. · {track.channel ?? 'HYBE LABELS'} 공식 플레이어</p>
        <div className="era-return"><button type="button" onClick={close}>← 탐색으로 돌아가기</button>
          <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer">공식 표지 · 앨범 출처 ↗</a></div>
      </footer>
    </section>, document.body)}
  </WindowContext.Provider>;
}

export function EraWindowButton({ albumId, videoId, label = 'ERA WINDOW', ...props }) {
  const { open } = useEraWindow();
  const album = albumId ? playableAlbums.find(item => item.id === albumId) : albumForVideo(videoId);
  return <button type="button" className="era-entry" {...props} disabled={!album}
    title={album ? '앨범의 시간 속에서 감상하기' : '감상 가능한 공식 미디어 연결 예정'}
    onClick={() => album && open(album.id, videoId)}>{label}</button>;
}

export function AlbumCollection({ compact = false }) {
  return <section className={`album-collection${compact ? ' compact' : ''}`} aria-label="앨범 상세와 음악 감상">
    <h3>앨범 상세 · ERA WINDOW</h3><p>앨범 정보를 펼쳐 감상을 시작하세요. 소개 자료는 RAG 검색 근거와 별도로 관리합니다.</p>
    <div>{playableAlbums.map(album => <details key={album.id}><summary>{album.title}</summary>
      <div className="era-collection-album"><img src={album.cover} alt={`${album.title} 공식 표지`} width="64" height="64" loading="lazy" />
        <div><p>{album.era} · {album.releaseDate}</p><p>{album.tracks.map(track => track.title).join(' · ')}</p></div></div>
      <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer">공식 앨범 정보 ↗</a>{' '}
      <EraWindowButton albumId={album.id} />
    </details>)}</div>
  </section>;
}
