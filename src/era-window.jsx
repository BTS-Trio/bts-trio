import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { albumForVideo, otherAlbum } from './era-window-data.js';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import { EraLyrics, EraSummary, useEraReading } from './era-window-reading.jsx';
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
  const archive = useMusicArchive();
  const albums = archive.albums;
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
  const album = selection ? albums.find(item => item.id === selection.albumId || item.windowId === selection.albumId) : null;
  const track = album?.tracks.find(item => item.id === selection?.trackId || item.catalogSongId === selection?.trackId) ?? album?.tracks[0];
  const reading = useEraReading(album, track);
  const playable = albums.filter(item => item.tracks.some(song => song.videoId));
  function open(albumId, trackOrVideoId) {
    if (!albumId) return;
    const next = albums.find(item => item.id === albumId || item.windowId === albumId);
    if (!next) return;
    const nextTrack = next.tracks.find(item => [item.id, item.videoId, item.catalogSongId].includes(trackOrVideoId)) ?? next.tracks[0];
    returnFocus.current = document.activeElement;
    setClosing(false); setReady(false); setStatus(nextTrack?.videoId ? '공식 플레이어 연결 중' : '공식 재생 영상 연결 대기');
    setSelection({ albumId: next.id, trackId: nextTrack?.id });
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
      const elements = [...dialog.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), iframe, [tabindex="0"]')];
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
    if (!album?.tracks.length) return;
    const index = album.tracks.findIndex(item => item.id === track?.id);
    selectTrack(album.tracks[(index + delta + album.tracks.length) % album.tracks.length]);
  }
  function selectTrack(nextTrack) {
    player.current?.stopVideo?.(); setReady(false);
    setStatus(nextTrack?.videoId ? '공식 플레이어 연결 중' : '공식 재생 영상 연결 대기');
    setSelection(current => ({ ...current, trackId: nextTrack?.id }));
  }
  function selectAlbum(nextId) {
    const next = albums.find(item => item.id === nextId);
    if (!next) return;
    player.current?.stopVideo?.(); setReady(false);
    setStatus(next.tracks[0]?.videoId ? '공식 플레이어 연결 중' : '공식 재생 영상 연결 대기');
    setSelection({ albumId: next.id, trackId: next.tracks[0]?.id });
  }
  function randomAlbum() {
    const next = otherAlbum(album.id, Math.random, albums);
    if (next) selectAlbum(next.id);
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
  return <WindowContext.Provider value={{ open, isOpen, albums, archiveStatus: archive.status }}>
    <div className={`exploration-layer${isOpen ? ' viewport-hidden' : ''}`} inert={isOpen} aria-hidden={isOpen || undefined}>{children}</div>
    {album && createPortal(<section ref={dialog} className={`era-window${closing ? ' is-closing' : ''}`}
      style={{ '--era-accent': album.accent, '--era-glow': album.glow }} data-theme={album.background.theme}
      role="dialog" aria-modal="true" aria-labelledby="era-window-title" aria-describedby="era-media-note">
      <header className="era-window-header"><span>ERA WINDOW <small>시간 너머의 음악</small></span>
        <button type="button" onClick={close} aria-label="ERA WINDOW 닫기">닫기 ×</button></header>
      <div className="era-frame">
        <img key={album.id} className="era-landscape" data-album-id={album.id}
          src={album.background.image} alt={`${album.background.description} · ${album.hasCustomBackground ? '앨범 표지 색감에서 착안한 AI 풍경' : '앨범 전용 풍경 연결 전 사용하는 공통 AI 풍경'}`}
          fetchPriority="high" />
      </div>
      {!album.hasCustomBackground && <p className="era-scene-note">공통 기본 풍경 · 이 앨범의 전용 풍경은 아직 연결되지 않았습니다.</p>}
      <div className="era-window-bottom">
        <div className="era-context-column"><div className="era-context-top">
        <div className="era-album-info">
          <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer" className="era-cover-link" aria-label={`${album.title} ${album.officialSource ? '공식 앨범 정보' : '자료실 출처'}`}>
            <AlbumArtwork className="era-cover" album={album} />
          </a>
          <div className="era-album-meta"><span className="era-eyebrow">{album.era}</span>
            <h1 id="era-window-title">{album.title}</h1>
            <time dateTime={album.releaseDate || undefined}>{album.releaseDate || '발매일 미등록'}</time>
            {album.palette.length > 0 && <div className="era-palette" aria-label="공식 표지 참고 색감">{album.palette.map(color => <i key={color} style={{ backgroundColor: color }} />)}</div>}
          </div>
          <p className="era-selected-track"><span>NOW SELECTED</span><b>{track?.title ?? '수록곡 수집 대기'}</b></p>
          <p className="era-catalog-note">{album.tracks.length}개 수록곡 연결 · 공식 재생 {album.tracks.filter(item => item.videoId).length}곡
            {!album.officialSource && <><br />MusicBrainz 자료 · 공식 정보 대조 필요</>}
            {album.dateDiscrepancy && <><br />발매일은 공식 출처 기준입니다. 자료실 날짜와 달라 확인이 필요합니다.</>}
          </p>
        </div>
        <EraSummary album={album} track={track} reading={reading} />
        </div><EraLyrics track={track} reading={reading} /></div>
        <div className="era-listening">
        <div className="era-album-picker"><label>앨범 선택 <select aria-label="앨범 선택" value={album.id} disabled={closing} onChange={event => selectAlbum(event.target.value)}>
          {albums.map(item => <option key={item.id} value={item.id}>{item.releaseDate ?? '날짜 미등록'} · {item.artist_name ?? 'BTS'} · {item.title}</option>)}</select></label></div>
        <div className="era-album-picker"><label>수록곡 선택 <select aria-label="수록곡 선택" value={track?.id ?? ''} disabled={closing || !album.tracks.length}
          onChange={event => selectTrack(album.tracks.find(item => item.id === event.target.value))}>
          {!album.tracks.length && <option value="">수록곡 수집 대기</option>}
          {album.tracks.map(item => <option key={item.id} value={item.id}>{item.disc ?? 1}-{item.number} · {item.title}{item.videoId ? ' · 재생 연결' : ''}</option>)}
        </select></label></div>
        <p className="era-catalog-status" role="status">{archive.status === 'ready' ? `자료실 ${albums.length}개 앨범과 연결 · 오래된 발매순` : archive.status === 'loading' ? '전체 앨범 목록 연결 중' : '자료실 연결 실패 · 기존 감상 앨범만 표시 중'}</p>
        <div className="era-controls" role="group" aria-label="음악 재생 제어">
          <button type="button" disabled={closing || album.tracks.length < 2} onClick={() => changeTrack(-1)} aria-label="이전 곡">⏮</button>
          <button type="button" className="era-play" disabled={!ready || closing} onClick={togglePlay}>{status === '재생 중' ? '일시정지' : '재생'}</button>
          <button type="button" disabled={closing || album.tracks.length < 2} onClick={() => changeTrack(1)} aria-label="다음 곡">⏭</button>
          <label className="era-volume">음량 <input type="range" min="0" max="100" value={volume} disabled={!ready || closing}
            onChange={event => { const value = Number(event.target.value); setVolume(value); player.current?.setVolume(value); }} /></label>
        </div><p className="era-playback-status" role="status">{status}</p>
        </div>
        <div className="era-player-area">{!closing && track?.videoId
          ? <OfficialPlayer key={track.id} track={track} volume={volume} playerRef={player} onStatus={setStatus} onReady={setReady} />
          : <div className="era-media-pending"><span aria-hidden="true">♫</span><p>{track ? '이 곡의 공식 재생 영상은 아직 연결되지 않았습니다.' : '이 앨범의 수록곡을 아직 수집하지 못했습니다.'}</p><small>자료실 정보와 재생 영상의 연결 상태는 다를 수 있습니다.</small></div>}
          <div className="era-player-actions"><button type="button" className="era-random" onClick={randomAlbum} disabled={closing || playable.filter(item => item.id !== album.id).length === 0} title="공식 재생 영상이 연결된 다른 앨범으로 이동">✦ 다른 시간의 창문 열기</button></div>
        </div>
      </div>
      <footer className="era-window-footer">
        <p className="era-window-note" id="era-media-note">{album.hasCustomBackground ? '풍경은 공식 표지의 색감에서 착안한 AI 창작 이미지입니다.' : '현재 풍경은 앨범과 별개인 공통 AI 창작 이미지입니다.'}
          {track?.videoId && <> · {track.channel ?? 'HYBE LABELS'} 공식 플레이어</>}</p>
        <div className="era-return">
          {track?.videoId && <a href={`https://www.youtube.com/watch?v=${track.videoId}`} target="_blank" rel="noopener noreferrer">공식 영상 보기 ↗</a>}
          <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer">{album.officialSource ? '공식 표지 · 앨범 출처' : '앨범 자료 출처 확인'} ↗</a>
          <button type="button" onClick={close}>← 탐색으로 돌아가기</button></div>
      </footer>
    </section>, document.body)}
  </WindowContext.Provider>;
}

export function EraWindowButton({ albumId, videoId, trackId, label = 'ERA WINDOW', ...props }) {
  const { open, albums } = useEraWindow();
  const album = albumId ? albums.find(item => item.id === albumId || item.windowId === albumId) : albumForVideo(videoId, albums);
  return <button type="button" className="era-entry" {...props} disabled={!album}
    title={album ? '앨범과 수록곡을 ERA WINDOW에서 열기' : '자료실 연결 예정'}
    onClick={() => album && open(album.id, trackId ?? videoId)}>{label}</button>;
}

export function AlbumCollection({ compact = false }) {
  const { albums, archiveStatus } = useEraWindow();
  const [limit, setLimit] = useState(compact ? 6 : 24);
  return <section className={`album-collection${compact ? ' compact' : ''}`} aria-label="앨범 상세와 음악 감상">
    <h3>앨범 상세 · ERA WINDOW</h3><p>{archiveStatus === 'ready' ? `자료실 ${albums.length}개 앨범 · 오래된 발매순` : '자료실 연결 확인 중'} · <a href="#music">전체 앨범·수록곡 보기 ↗</a></p>
    <div>{albums.slice(0, limit).map(album => <details key={album.id}><summary>{album.releaseDate ?? '날짜 미등록'} · {album.title}</summary>
      <div className="era-collection-album"><AlbumArtwork album={album} size={64} loading="lazy" />
        <div><p>{album.artist_name ?? album.era} · {album.releaseDate}</p><p>{album.tracks.length ? `${album.tracks.length}개 수록곡 연결` : '수록곡 수집 대기'}</p></div></div>
      <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer">앨범 출처 ↗</a>{' '}
      <EraWindowButton albumId={album.id} />
    </details>)}</div>
    {albums.length > limit && <button type="button" className="era-entry" onClick={() => setLimit(value => value + 24)}>앨범 더 보기</button>}
  </section>;
}
