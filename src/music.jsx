import React, { useEffect, useState } from 'react';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import { sortAlbums } from './music-catalog.js';
import { listeningAlbums } from './era-window-data.js';
import { EraWindowButton } from './era-window.jsx';
import './music.css';
import { BackToTop } from './back-to-top.jsx';

const typeLabels = { Album: '앨범', EP: '미니앨범', Single: '싱글' };
const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase();
function duration(ms) { return ms ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` : '길이 미등록'; }

export function MusicLibrary({ searchQuery = '', dashboard = false }) {
  const archive = useMusicArchive();
  const { data } = archive;
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [member, setMember] = useState('');
  const [kind, setKind] = useState('');
  const [year, setYear] = useState('');
  const [order, setOrder] = useState('oldest');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;
  useEffect(() => setCurrentPage(1), [query, searchQuery, member, kind, year, order, scope]);
  const albums = data ? listeningAlbums(archive.albums) : [];
  const sources = data?.sources || {};
  const members = [...new Set(Object.values(sources).map(s => s.member))].filter(Boolean);
  const years = [...new Set(albums.map(a => a.releaseDate?.slice(0, 4)).filter(Boolean))].sort().reverse();
  const shown = sortAlbums(albums.filter(a => (!member || a.artist_ids?.some(id => sources[id]?.member === member))
    && (scope !== 'group' || /^(BTS|방탄소년단)$/i.test(a.artist_name || ''))
    && (scope !== 'solo' || !/^(BTS|방탄소년단)$/i.test(a.artist_name || ''))
    && (scope !== 'single' || a.primary_type === 'Single')
    && (!kind || a.primary_type === kind) && (!year || a.releaseDate?.startsWith(year))
    && [query, searchQuery].every(term => normalize([a.title, a.artist_name, ...(a.tracks || []).map(t => t.title)].join(' ')).includes(normalize(term.trim())))), order);
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize));
  const visibleAlbums = shown.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => { if (currentPage > pageCount) setCurrentPage(pageCount); }, [currentPage, pageCount]);
  const trackCount = albums.reduce((sum, album) => sum + album.tracks.length, 0);
  const mediaCount = albums.reduce((sum, album) => sum + album.tracks.filter(track => track.videoId).length, 0);
  return <section className="music-library" aria-label="앨범과 수록곡 자료실">
    {dashboard && <nav className="music-scope" aria-label="음악 분류">{[['all', '전체'], ['group', '단체 앨범'], ['solo', '솔로 활동'], ['single', '싱글·기타']].map(([id, label]) => <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}>{label}</button>)}</nav>}
    <h3>앨범과 수록곡 자료실</h3>
    <p>앨범과 수록곡을 발매순으로 살펴보고, 선택한 앨범이나 곡을 ERA WINDOW에서 이어서 열어 보세요.</p>
    <p className="muted">MusicBrainz 수집 자료에서 리믹스·MR·반주 버전을 제외한 감상 목록입니다. 공식 영상이 확인된 곡은 ERA WINDOW에서 열 수 있습니다.</p>
    <div className="music-filters">
      <label>앨범·수록곡 제목 검색<input value={query} onChange={e => setQuery(e.target.value)} placeholder="예: Proof, Butter" /></label>
      <label>단체·멤버<select value={member} onChange={e => setMember(e.target.value)}><option value="">전체</option>{members.map(m => <option key={m}>{m}</option>)}</select></label>
      <label>발매 유형<select value={kind} onChange={e => setKind(e.target.value)}><option value="">전체</option>{Object.entries(typeLabels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>발매 연도<select value={year} onChange={e => setYear(e.target.value)}><option value="">전체</option>{years.map(y => <option key={y}>{y}</option>)}</select></label>
      <label>앨범 정렬<select value={order} onChange={e => setOrder(e.target.value)}><option value="oldest">오래된 발매순</option><option value="newest">최신 발매순</option></select></label>
    </div>
    {!data ? <p role="status">{archive.status === 'error' ? '앨범 자료 연결에 실패했습니다. 새로고침해 주세요.' : '앨범 자료를 불러오는 중입니다.'}</p> : <>
      <p role="status">발매 묶음 {albums.length}개 / 연결 수록곡 {trackCount}항목 / 공식 재생 연결 {mediaCount}곡 / 검색 결과 {shown.length}개</p>
      <p className="muted">자료실에서 수집한 수록곡 {data.track_count}항목에 기존 공식 영상 연결을 보완했습니다. 모든 발매판·전곡·재생 영상을 확보했다는 뜻은 아닙니다.</p>
      <p className="muted">최근 수집: {(data.data_last_collected_at || data.last_successful_fetch_at) ? new Date((data.data_last_collected_at || data.last_successful_fetch_at)).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '기록 없음'}. 날짜는 출처에 기록된 정밀도 그대로 표시합니다.</p>
      {data.status !== 'ok' && <p className="music-warning" role="status">일부 수집을 완료하지 못했습니다. 이전에 저장한 자료가 포함될 수 있습니다.</p>}
    </>}
    <div className={dashboard ? "music-results-layout" : undefined}><div><ul className="music-grid">{visibleAlbums.map(a => <li key={a.id}><article>
      <div className="music-card-heading"><AlbumArtwork album={a} className="music-cover" size={90} loading="lazy" /><div><span>{typeLabels[a.primary_type]}{a.secondary_types?.length ? ` (${a.secondary_types.join(', ')})` : ''}</span><h4>{a.title}</h4><p>{a.artist_name}</p><p>{a.officialSource ? '공식 발매일' : '자료실 최초 발매일'}: {a.releaseDate || '미등록'}</p></div></div>
      <div className="music-card-actions"><a href={`https://musicbrainz.org/release-group/${a.id}`} target="_blank" rel="noopener noreferrer">자료실 출처 ↗</a>
        <EraWindowButton albumId={a.id} label="ERA WINDOW · 앨범 열기" /></div>
      {a.dateDiscrepancy && <p className="music-warning">자료실 날짜({a.archiveReleaseDate})와 다릅니다. <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer">공식 출처 날짜 확인 ↗</a></p>}
      {a.tracks.length > 0 ? <details open={dashboard || undefined}><summary>연결 수록곡 {a.tracks.length}개 펼치기</summary>
        {a.selected_release ? <><p>수집 발매판: {a.selected_release.title} / {a.selected_release.country || '국가 미등록'} / {a.selected_release.date || '날짜 미등록'}</p>
          <a href={`https://musicbrainz.org/release/${a.selected_release.id}`} target="_blank" rel="noopener noreferrer">이 발매판 원본 ↗</a></>
          : <p className="muted">공식 영상으로 확인한 일부 곡입니다. 전체 수록곡은 수집 대기 중입니다.</p>}
        {a.selected_release && a.track_status !== 'ready' && <p>일부 수록곡 정보만 받았습니다.</p>}
        <ol className="music-tracks">{a.tracks.map(t => <li key={t.id}><span>{t.disc ?? 1}-{t.number}　{t.title}<small>{t.videoId ? '공식 재생 연결' : '재생 영상 연결 대기'}</small></span>
          <span className="music-track-action">{duration(t.length_ms)}<EraWindowButton albumId={a.id} trackId={t.id} label={t.videoId ? '이 곡 감상' : '곡 정보 보기'} /></span></li>)}</ol>
      </details> : <p className="muted">{a.track_status === 'no_official_edition' ? '자료실에서 공식 발매판 정보를 찾지 못했습니다.' : '수록곡은 순차 수집 대기 중입니다.'}</p>}
    </article></li>)}</ul>
    {data && <nav className="music-pagination" aria-label="앨범·음악 페이지">
      <button type="button" disabled={currentPage === 1} onClick={() => { setCurrentPage(page => page - 1); document.querySelector('.music-library')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>‹ 이전</button>
      <span aria-live="polite">{currentPage} / {pageCount} 페이지 · 전체 {shown.length}개</span>
      <button type="button" disabled={currentPage === pageCount} onClick={() => { setCurrentPage(page => page + 1); document.querySelector('.music-library')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>다음 ›</button>
    </nav>}
    {data && !shown.length && <p>조건에 맞는 자료가 없습니다. 아직 수집하지 않은 수록곡은 제목 검색에 나타나지 않습니다.</p>}
    </div>{dashboard && <aside className="music-source-panel" aria-label="자료와 출처">
      <h2>자료·출처</h2>
      <ul><li><a href="https://musicbrainz.org" target="_blank" rel="noopener noreferrer">앨범 정보 · MusicBrainz ↗</a></li><li><a href="https://ibighit.com/ko/bts/discography/" target="_blank" rel="noopener noreferrer">공식 정보 · BIGHIT MUSIC ↗</a></li><li><a href="https://coverartarchive.org" target="_blank" rel="noopener noreferrer">표지 · Cover Art Archive ↗</a></li></ul>
      <h2>연결 상태 안내</h2>
      <p><span className="music-state connected" />영상 연결 · ERA WINDOW에서 감상</p>
      <p><span className="music-state pending" />연결 대기 · 곡 정보만 확인</p>
      <p className="muted">발매일과 수록곡은 카드의 출처에서 확인할 수 있습니다.</p>
      <a className="music-proof-link" href="#proof">Proof Lab 열기 ↗</a>
    </aside>}</div>
    <p className="muted">표지 출처: Cover Art Archive, 별도 확인한 5개 음반은 BIGHIT MUSIC 공식 표지. 이미지가 연결되지 않으면 음악 기호를 표시합니다. 가사 데이터는 수집하지 않습니다.</p>
  </section>;
}

export function MusicPage({ children }) {
  return <main id="main" className="music-dashboard">
    <BackToTop />
    <header className="music-page-heading"><a href="#home">홈 / 데이터 갤럭시</a><h1><span aria-hidden="true">♫</span> 앨범·음악</h1><p>BTS 단체·솔로 앨범과 수록곡을 찾아보고 연결된 음악을 감상합니다.</p></header>
    <MusicLibrary dashboard />
    <details className="music-related"><summary>관련 자료·팀 자료 더 보기</summary>{children}</details>
  </main>;
}
