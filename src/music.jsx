import React, { useEffect, useState } from 'react';
import './music.css';

const typeLabels = { Album: '앨범', EP: '미니앨범', Single: '싱글' };
const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase();
function duration(ms) { return ms ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` : '길이 미등록'; }
function AlbumCover({ album }) {
  const [failed, setFailed] = useState(false);
  return failed ? <div className="music-cover-placeholder" aria-label="표지 이미지 없음">♫</div> : <img className="music-cover" src={`https://coverartarchive.org/release-group/${album.id}/front-250`} alt={`${album.title} 표지`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

export function MusicLibrary() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [member, setMember] = useState('');
  const [kind, setKind] = useState('');
  const [year, setYear] = useState('');
  const [limit, setLimit] = useState(24);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    fetch('/api/music', { signal: controller.signal, cache: 'no-store' })
      .then(r => r.status === 404 ? fetch('/data/bts_music.json', { signal: controller.signal, cache: 'no-store' }) : r)
      .then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then(d => { if (!Array.isArray(d.albums)) throw Error(); if (!disposed) setData(d); })
      .catch(() => { if (!disposed) setFailed(true); }).finally(() => clearTimeout(timer));
    return () => { disposed = true; controller.abort(); clearTimeout(timer); };
  }, []);
  useEffect(() => setLimit(24), [query, member, kind, year]);
  const albums = (data?.albums || []).filter(a => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(a.id));
  const sources = data?.sources || {};
  const members = [...new Set(Object.values(sources).map(s => s.member))].filter(Boolean);
  const years = [...new Set(albums.map(a => a.first_release_date?.slice(0, 4)).filter(Boolean))].sort().reverse();
  const shown = albums.filter(a => (!member || a.artist_ids.some(id => sources[id]?.member === member))
    && (!kind || a.primary_type === kind) && (!year || a.first_release_date?.startsWith(year))
    && normalize([a.title, a.artist_name, ...(a.tracks || []).map(t => t.title)].join(' ')).includes(normalize(query.trim())));
  return <section className="music-library" aria-label="앨범과 수록곡 자료실">
    <h3>앨범과 수록곡 자료실</h3>
    <p>MusicBrainz 공개 음악 자료를 자동으로 모았습니다. BTS 단체와 멤버들의 앨범·미니앨범·싱글을 검색할 수 있습니다.</p>
    <p className="muted">공동 편집 자료이므로 공식 확인이 필요합니다. 전곡·모든 발매판을 확보했다는 뜻은 아닙니다. 수록곡은 선택한 발매판 한 개를 기준으로 순차 수집합니다.</p>
    <div className="music-filters">
      <label>앨범·수록곡 제목 검색<input value={query} onChange={e => setQuery(e.target.value)} placeholder="예: Proof, Butter" /></label>
      <label>단체·멤버<select value={member} onChange={e => setMember(e.target.value)}><option value="">전체</option>{members.map(m => <option key={m}>{m}</option>)}</select></label>
      <label>발매 유형<select value={kind} onChange={e => setKind(e.target.value)}><option value="">전체</option>{Object.entries(typeLabels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>최초 발매 연도<select value={year} onChange={e => setYear(e.target.value)}><option value="">전체</option>{years.map(y => <option key={y}>{y}</option>)}</select></label>
    </div>
    {!data ? <p role="status">{failed ? '앨범 자료 연결에 실패했습니다. 서버를 다시 시작하고 새로고침해 주세요.' : '앨범 자료를 불러오는 중입니다.'}</p> : <>
      <p role="status">보관 발매 묶음 {data.total_count}개 / 수록곡을 받은 묶음 {data.detailed_album_count || 0}개 / 수록곡 항목 {data.track_count}개 / 검색 결과 {shown.length}개</p>
      <p className="muted">최근 수집: {data.last_successful_fetch_at ? new Date(data.last_successful_fetch_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '기록 없음'}. 발매일은 자료실에 기록된 정밀도 그대로 표시합니다.</p>
      {data.status !== 'ok' && <p className="music-warning" role="status">일부 수집을 완료하지 못했습니다. 이전에 저장한 자료가 포함될 수 있습니다.</p>}
    </>}
    <ul className="music-grid">{shown.slice(0, limit).map(a => <li key={a.id}><article>
      <div className="music-card-heading"><AlbumCover album={a} /><div><span>{typeLabels[a.primary_type]}{a.secondary_types?.length ? ` (${a.secondary_types.join(', ')})` : ''}</span><h4>{a.title}</h4><p>{a.artist_name}</p><p>자료실 최초 발매일: {a.first_release_date || '미등록'}</p></div></div>
      <a href={`https://musicbrainz.org/release-group/${a.id}`} target="_blank" rel="noopener noreferrer">MusicBrainz 출처 확인 ↗</a>
      {a.tracks?.length > 0 ? <details><summary>수록곡 {a.tracks.length}개 펼치기</summary>
        <p>선택 발매판: {a.selected_release?.title} / {a.selected_release?.country || '국가 미등록'} / {a.selected_release?.date || '날짜 미등록'}</p>
        {a.selected_release && <a href={`https://musicbrainz.org/release/${a.selected_release.id}`} target="_blank" rel="noopener noreferrer">이 발매판 원본 ↗</a>}
        {a.track_status !== 'ready' && <p>일부 수록곡 정보만 받았습니다.</p>}
        <ol className="music-tracks">{a.tracks.map(t => <li key={t.id}><span>{t.disc}-{t.number}　{t.title}</span><span>{duration(t.length_ms)}</span></li>)}</ol>
      </details> : <p className="muted">{a.track_status === 'no_official_edition' ? '자료실에서 공식 발매판 정보를 찾지 못했습니다.' : '수록곡은 순차 수집 대기 중입니다.'}</p>}
    </article></li>)}</ul>
    {shown.length > limit && <button className="action" type="button" onClick={() => setLimit(n => n + 24)}>앨범 24개 더 보기</button>}
    {data && !shown.length && <p>조건에 맞는 자료가 없습니다. 아직 수집하지 않은 수록곡은 제목 검색에 나타나지 않습니다.</p>}
    <p className="muted">표지 출처: Cover Art Archive. 이미지가 없거나 연결되지 않으면 음악 기호를 표시합니다. 음원과 가사는 수집하지 않습니다.</p>
  </section>;
}
