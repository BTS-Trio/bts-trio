import React, { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { albumForVideo, listeningAlbums, otherAlbum } from './era-window-data.js';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import { EraLyrics, EraSummary, useEraReading } from './era-window-reading.jsx';
import { defaultListeningTrack, playbackError } from './era-window-playback.js';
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

function OfficialPlayer({ track, volume, playerRef, startedRef, onStatus, onReady }) {
  const host = useRef(null);
  const initialVolume = useRef(volume);
  useEffect(() => {
    let disposed = false;
    let failed = false;
    let player;
    onReady(false);
    onStatus('공식 플레이어 연결 중');
    const timeout = setTimeout(() => {
      if (!disposed) { failed = true; onReady(false); onStatus('플레이어 응답 없음 · 다시 연결해 주세요.'); }
    }, 22000);
    const pauseWhenHidden = () => {
      if (document.hidden) player?.pauseVideo?.();
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    const visibility = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || !player) return;
      // Recheck the current layout in case the window just changed modes.
      const bounds = host.current?.getBoundingClientRect();
      if (bounds && (bounds.bottom <= 0 || bounds.top >= window.innerHeight
        || bounds.right <= 0 || bounds.left >= window.innerWidth)) player.pauseVideo();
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
            if (disposed || failed) return;
            clearTimeout(timeout);
            playerRef.current = event.target;
            event.target.getIframe().title = `${track.title} · ${track.channel ?? 'HYBE LABELS'} 공식 플레이어`;
            event.target.setVolume(initialVolume.current);
            onReady(true); onStatus('재생 대기 · 재생 버튼을 눌러 주세요.');
          },
          onStateChange: event => {
            if (disposed || failed) return;
            if (event.data === 1) startedRef.current = true;
            onStatus(({ '-1': '재생 대기', 0: '재생 완료', 1: '재생 중', 2: '일시정지', 3: '버퍼링 중', 5: '재생 대기' })[event.data] ?? '재생 상태 확인 중');
          },
          onError: event => {
            if (disposed) return;
            failed = true;
            clearTimeout(timeout); onReady(false);
            onStatus(playbackError(event.data));
          },
          onAutoplayBlocked: () => { if (!disposed && !failed) onStatus('자동재생이 제한되었습니다. 공식 플레이어의 재생 버튼을 눌러 주세요.'); },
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
  }, [track.videoId, track.title, onReady, onStatus, playerRef, startedRef]);
  return <div className="era-official-player" ref={host} />;
}

function AlbumSearchPicker({ albums, album, disabled, onSelect }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef(null);
  const trigger = useRef(null);
  const panelId = useId();
  const normalized = query.normalize('NFKC').trim().toLocaleLowerCase();
  const filtered = albums.filter(item => `${item.title} ${item.artist_name ?? ''} ${item.releaseDate ?? ''}`.normalize('NFKC').toLocaleLowerCase().includes(normalized));
  useEffect(() => {
    if (!expanded) return;
    const outside = event => { if (!root.current?.contains(event.target)) setExpanded(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [expanded]);
  function dismiss() { setExpanded(false); trigger.current?.focus(); }
  return <div className="era-album-picker era-search-picker" ref={root}>
    <span className="era-picker-label">앨범</span>
    <button ref={trigger} type="button" className="era-album-trigger" disabled={disabled}
      aria-label={`앨범 선택: ${album.title}`} aria-expanded={expanded} aria-haspopup="dialog" aria-controls={expanded ? panelId : undefined}
      onClick={() => { setQuery(''); setExpanded(value => !value); }}>
      <span>{album.title}</span><svg className="era-picker-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" strokeLinejoin="miter" /></svg>
    </button>
    {expanded && <div id={panelId} className="era-album-popover" role="dialog" aria-label="앨범 검색 및 선택"
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const buttons = [...event.currentTarget.querySelectorAll('.era-album-result')];
          if (!buttons.length) return;
          event.preventDefault();
          const current = buttons.indexOf(document.activeElement);
          const next = current < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next].focus();
        }
      }}>
      <div className="era-album-search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
        <input type="search" aria-label="앨범 검색" placeholder="앨범명 · 아티스트 · 발매일 검색" autoFocus value={query} onChange={event => setQuery(event.target.value)} />
      </div>
      <p className="era-search-count" role="status">{query.trim() ? '검색 결과' : '전체 앨범'} {filtered.length}개</p>
      <div className="era-album-results">
        {filtered.map(item => <button key={item.id} type="button" className="era-album-result" aria-pressed={item.id === album.id}
          onClick={() => { onSelect(item.id); dismiss(); }}>
          <span><span className="era-result-title">{item.title}</span><small>{item.releaseDate?.replaceAll('-', '.') || '발매일 미등록'}</small></span>
          {item.id === album.id && <svg className="era-result-check" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m5 12 4 4L19 6" stroke="currentColor" strokeWidth="1.8"/></svg>}
        </button>)}
        {!filtered.length && <p className="era-search-empty">검색 결과가 없습니다. 다른 검색어를 입력해 주세요.</p>}
      </div>
    </div>}
  </div>;
}

export function EraWindowProvider({ children }) {
  const archive = useMusicArchive();
  const albums = useMemo(() => listeningAlbums(archive.albums), [archive.albums]);
  const [selection, setSelection] = useState(null);
  const [closing, setClosing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [volume, setVolume] = useState(50);
  const [ready, setReady] = useState(false);
  const [playerRevision, setPlayerRevision] = useState(0);
  const [usingAlternative, setUsingAlternative] = useState(false);
  const [status, setStatus] = useState('재생 대기');
  const player = useRef(null);
  const started = useRef(false);
  const reopenAtPlayer = useRef(false);
  const dialog = useRef(null);
  const returnFocus = useRef(null);
  const closeTimer = useRef(null);
  const playbackTimer = useRef(null);
  const isOpen = Boolean(selection) && !minimized;
  const album = selection ? albums.find(item => item.id === selection.albumId || item.windowId === selection.albumId) : null;
  const track = album?.tracks.find(item => item.id === selection?.trackId || item.catalogSongId === selection?.trackId) ?? album?.tracks[0];
  const reading = useEraReading(album, track);
  const mediaTrack = usingAlternative && track?.alternateVideoId
    ? { ...track, videoId: track.alternateVideoId, channel: track.alternateChannel ?? track.channel } : track;
  const playable = albums.filter(item => item.tracks.some(song => song.videoId));
  function open(albumId, trackOrVideoId) {
    if (!albumId) return;
    const next = albums.find(item => item.id === albumId || item.windowId === albumId);
    if (!next) return;
    const nextTrack = next.tracks.find(item => trackOrVideoId && [item.id, item.videoId, item.catalogSongId].includes(trackOrVideoId)) ?? defaultListeningTrack(next.tracks, next.preferredTrackId);
    if (minimized && next.id === album?.id && (!trackOrVideoId || nextTrack?.id === track?.id)) {
      expand();
      return;
    }
    returnFocus.current = document.activeElement;
    setMinimized(false);
    setClosing(false);
    changeSelection(next.id, nextTrack);
  }
  function expand() {
    returnFocus.current = document.activeElement;
    reopenAtPlayer.current = true;
    setMinimized(false);
  }
  function stop() {
    clearTimeout(playbackTimer.current);
    player.current?.stopVideo?.();
    started.current = false;
    setReady(false);
    setMinimized(false);
    setSelection(null);
  }
  function close() {
    if (closeTimer.current) return;
    if (started.current && player.current) {
      setElapsed(Math.floor(player.current.getCurrentTime() || 0));
      setVolume(player.current.getVolume());
      setMinimized(true);
      return;
    }
    setClosing(true);
    setReady(false);
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;
    closeTimer.current = setTimeout(() => { stop(); setClosing(false); closeTimer.current = null; }, duration);
  }
  useLayoutEffect(() => {
    if (!isOpen || !reopenAtPlayer.current) return;
    reopenAtPlayer.current = false;
    player.current?.getIframe()?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const scroll = { x: window.scrollX, y: window.scrollY };
    const saved = { position: document.body.style.position, top: document.body.style.top,
      width: document.body.style.width, overflow: document.body.style.overflow };
    Object.assign(document.body.style, { position: 'fixed', top: `-${scroll.y}px`, width: '100%', overflow: 'hidden' });
    document.body.classList.add('viewport-mode');
    dialog.current?.querySelector('.era-window-header button')?.focus({ preventScroll: true });
    const keys = event => {
      if (event.key === 'Escape') {
        if (event.target.closest?.('.era-album-popover')) return;
        event.preventDefault(); event.stopPropagation(); close();
      }
      if (event.key !== 'Tab') return;
      const elements = [...dialog.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), iframe, [tabindex="0"]')]
        .filter(element => element.getClientRects().length > 0);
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
      const focusTarget = returnFocus.current?.isConnected
        ? returnFocus.current : dialog.current?.querySelector('.era-mini-expand');
      focusTarget?.focus({ preventScroll: true });
    };
  }, [isOpen]);
  useEffect(() => {
    if (!ready || !selection) return;
    const updatePosition = () => {
      if (!player.current) return;
      setElapsed(Math.floor(player.current.getCurrentTime() || 0));
      setVolume(player.current.getVolume());
    };
    updatePosition();
    const interval = setInterval(updatePosition, 500);
    return () => clearInterval(interval);
  }, [ready, selection]);
  useEffect(() => () => clearTimeout(playbackTimer.current), []);
  useEffect(() => {
    if (['재생 중', '일시정지', '재생 완료'].includes(status)) clearTimeout(playbackTimer.current);
  }, [status]);
  function changeTrack(delta) {
    if (!album?.tracks.length) return;
    const index = album.tracks.findIndex(item => item.id === track?.id);
    selectTrack(album.tracks[(index + delta + album.tracks.length) % album.tracks.length]);
  }
  function selectTrack(nextTrack) {
    if (!nextTrack || nextTrack.id === track?.id) return;
    changeSelection(album.id, nextTrack);
  }
  function selectAlbum(nextId) {
    const next = albums.find(item => item.id === nextId);
    if (!next || next.id === album?.id) return;
    changeSelection(next.id, defaultListeningTrack(next.tracks, next.preferredTrackId));
  }
  function changeSelection(albumId, nextTrack) {
    clearTimeout(playbackTimer.current);
    player.current?.stopVideo?.();
    started.current = false;
    setElapsed(0);
    setUsingAlternative(false);
    setReady(false);
    setStatus(nextTrack?.videoId ? '공식 플레이어 연결 중' : '공식 재생 영상 연결 대기');
    setSelection({ albumId, trackId: nextTrack?.id });
  }
  function changeVolume(event) {
    const value = Number(event.target.value);
    setVolume(value);
    player.current?.setVolume(value);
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
  const elapsedLabel = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  return <WindowContext.Provider value={{ open, isOpen, albums, archiveStatus: archive.status }}>
    <div className={`exploration-layer${isOpen ? ' viewport-hidden' : minimized ? ' has-era-mini' : ''}`} inert={isOpen} aria-hidden={isOpen || undefined}>{children}</div>
    {album && createPortal(<section ref={dialog} className={`era-window${closing ? ' is-closing' : ''}${minimized ? ' era-window-mini' : ''}`}
      style={{ '--era-accent': album.accent, '--era-glow': album.glow }} data-theme={album.background.theme}
      role={minimized ? 'region' : 'dialog'} aria-modal={isOpen || undefined}
      aria-label={minimized ? 'ERA WINDOW 미니 플레이어' : undefined}
      aria-labelledby={isOpen ? 'era-window-title' : undefined}
      aria-describedby={isOpen ? 'era-media-note' : undefined}>
      <header className="era-window-header"><span>ERA WINDOW <small>시간 너머의 음악</small></span>
        <button type="button" onClick={close} aria-label="ERA WINDOW 닫기">닫기 ×</button></header>
      <div className="era-frame">
        <img key={album.id} className="era-landscape" data-album-id={album.id}
          src={album.background.image} alt={`${album.background.description} · ${album.hasCustomBackground ? '앨범 표지 색감에서 착안한 AI 풍경' : '앨범 전용 풍경 연결 전 사용하는 공통 AI 풍경'}`}
          fetchPriority="high" />
      </div>
      {!album.hasCustomBackground && <p className="era-scene-note">공통 기본 풍경 · 이 앨범의 전용 풍경은 아직 연결되지 않았습니다.</p>}
      <div className="era-listening">
        <div className="era-toolbar" role="group" aria-label="앨범 선택 및 음악 조작">
        <div className="era-selection-group">
        <AlbumSearchPicker albums={albums} album={album} disabled={closing} onSelect={selectAlbum} />
        <div className="era-album-picker"><label><span className="era-picker-label">곡</span> <span className="era-track-select"><select aria-label="수록곡 선택" value={track?.id ?? ''} disabled={closing || !album.tracks.length}
          onChange={event => selectTrack(album.tracks.find(item => item.id === event.target.value))}>
          {!album.tracks.length && <option value="">수록곡 수집 대기</option>}
          {album.tracks.map(item => <option key={item.id} value={item.id}>{item.number}. {item.title}{item.videoId ? '' : ' · 영상 미연결'}</option>)}
        </select><svg className="era-picker-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" strokeLinejoin="miter" /></svg></span></label></div>
        </div>
        <div className="era-controls" role="group" aria-label="음악 재생 제어">
          <button type="button" disabled={closing || album.tracks.length < 2} onClick={() => changeTrack(-1)} aria-label="이전 곡"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M5 5h2v14H5zm3 7 11-7v14z"/></svg></button>
          <button type="button" className="era-play" disabled={!ready || closing} onClick={togglePlay} aria-label={status === '재생 중' ? '일시정지' : '재생'}><span aria-hidden="true">{status === '재생 중' ? 'Ⅱ' : '▶'}</span></button>
          <button type="button" disabled={closing || album.tracks.length < 2} onClick={() => changeTrack(1)} aria-label="다음 곡"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M17 5h2v14h-2zM5 5l11 7-11 7z"/></svg></button>
          <label className="era-volume"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M11 5 6 9H3v6h3l5 4Z"/><path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg><input aria-label="음량" type="range" min="0" max="100" value={volume} disabled={!ready || closing}
            onChange={changeVolume} /></label>
        </div>
          <button type="button" className="era-random" onClick={randomAlbum} disabled={closing || playable.filter(item => item.id !== album.id).length === 0} title="공식 재생 영상이 연결된 다른 앨범으로 이동">✦ 다른 시간의 창문 열기 <span aria-hidden="true">→</span></button>
        </div>
        <div className="era-toolbar-notes">
        <p className="era-catalog-status" role="status">{archive.status === 'ready' ? `자료실 ${albums.length}개 앨범과 연결 · 오래된 발매순` : archive.status === 'loading' ? '전체 앨범 목록 연결 중' : '자료실 연결 실패 · 기존 감상 앨범만 표시 중'}</p>
          <p className="era-playback-status" role="status">{status}
            {track?.videoId && !ready && status !== '공식 플레이어 연결 중' && <button type="button" className="era-reconnect" disabled={closing}
              onClick={() => { setReady(false); setStatus('공식 플레이어 연결 중'); setPlayerRevision(value => value + 1); }}>다시 연결</button>}
            {track?.alternateVideoId && !usingAlternative && !ready && status !== '공식 플레이어 연결 중' && <button type="button" className="era-reconnect" disabled={closing}
              onClick={() => { setReady(false); setStatus('공식 플레이어 연결 중'); setUsingAlternative(true); }}>다른 공식 영상으로 연결</button>}
            {usingAlternative && <span> · 대체 공식 영상</span>}
          </p>
        </div>
      </div>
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
          <p className="era-catalog-note">{album.tracks.length}개 수록곡 연결 · 공식 영상 연결 {album.tracks.filter(item => item.videoId).length}곡
            {album.tracklistNote && <><br />{album.tracklistNote}</>}
            {album.tracklistSource && <><br /><a href={album.tracklistSource} target="_blank" rel="noopener noreferrer">수록곡 출처 ↗</a></>}
            {!album.officialSource && <><br />MusicBrainz 자료 · 공식 정보 대조 필요</>}
            {album.dateDiscrepancy && <><br />발매일은 공식 출처 기준입니다. 자료실 날짜와 달라 확인이 필요합니다.</>}
          </p>
        </div>
        <EraSummary track={track} reading={reading} />
        </div><EraLyrics track={track} reading={reading} /></div>
        {minimized && <div className="era-mini-controls">
          <div className="era-mini-title"><strong>{track.title}</strong><span>{album.title}</span></div>
          <div className="era-mini-status"><span role="status">{status}</span><time aria-label="현재 재생 위치">{elapsedLabel}</time></div>
          <div className="era-mini-buttons">
            <button type="button" onClick={togglePlay} disabled={!ready}>{status === '재생 중' ? '일시정지' : '재생'}</button>
            <button type="button" className="era-mini-expand" onClick={expand}>창 열기</button>
            <button type="button" onClick={stop}>재생 종료</button>
          </div>
          <label className="era-mini-volume">음량 <input aria-label="음량" type="range" min="0" max="100" value={volume} onChange={changeVolume} disabled={!ready} /></label>
        </div>}
        <div className="era-player-area">{!closing && track?.videoId
          ? <OfficialPlayer key={`${album.id}:${track.id}:${mediaTrack.videoId}:${playerRevision}`} track={mediaTrack} volume={volume} playerRef={player} startedRef={started} onStatus={setStatus} onReady={setReady} />
          : <div className="era-media-pending"><span aria-hidden="true">♫</span><p>{track ? '이 곡의 공식 재생 영상은 아직 연결되지 않았습니다.' : '이 앨범의 수록곡을 아직 수집하지 못했습니다.'}</p><small>자료실 정보와 재생 영상의 연결 상태는 다를 수 있습니다.</small></div>}
        </div>
      </div>
      <footer className="era-window-footer">
        <p className="era-window-note" id="era-media-note">{album.hasCustomBackground ? '풍경은 공식 표지의 색감에서 착안한 AI 창작 이미지입니다.' : '현재 풍경은 앨범과 별개인 공통 AI 창작 이미지입니다.'}
          {track?.videoId && <> · {mediaTrack.channel ?? 'HYBE LABELS'} 공식 플레이어</>}</p>
        <div className="era-return">
          {track?.videoId && <a href={`https://www.youtube.com/watch?v=${mediaTrack.videoId}`} target="_blank" rel="noopener noreferrer">공식 영상 보기 ↗</a>}
          <a href={album.sourceUrl} target="_blank" rel="noopener noreferrer">{album.officialSource ? '공식 표지 · 앨범 출처' : '앨범 자료 출처 확인'} ↗</a>
          <button type="button" onClick={close}>← 탐색으로 돌아가기</button></div>
      </footer>
    </section>, document.body)}
  </WindowContext.Provider>;
}

export function EraWindowButton({ albumId, videoId, trackId, label = 'ERA WINDOW', ...props }) {
  const { open, albums } = useEraWindow();
  const album = albumId ? albums.find(item => item.id === albumId || item.windowId === albumId) : albumForVideo(videoId, albums);
  const canOpen = Boolean(album && (!trackId || album.tracks.some(track => track.id === trackId || track.catalogSongId === trackId)));
  return <button type="button" className="era-entry" {...props} disabled={!canOpen}
    title={canOpen ? '앨범과 수록곡을 ERA WINDOW에서 열기' : 'ERA WINDOW 감상 목록에 없음'}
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
