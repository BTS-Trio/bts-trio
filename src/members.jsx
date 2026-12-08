import React, { useEffect, useRef, useState } from 'react';
import { evidenceLink, externalSourceURL, useApi } from './research.jsx';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import { members, matchesMember, memberActivities, activityUpdated, readMemberRoute, memberHref } from './members-data.js';
import './members.css';

function Portrait({ member, priority = false }) {
  return <img className="member-portrait" src={'/members/' + member.id + '.png'}
    alt={member.name + ' · 예시안 일러스트'} loading={priority ? 'eager' : 'lazy'} width="162" height="170" />;
}
const kindLabels = { news: '기사', article: '기사', video: '영상', music: '음악', album: '앨범', track: '곡', reference: '등록 자료', content: '활동 자료', chart: '차트', tour: '공연·투어', impact: '대외 활동' };
function RecordDate({ item }) {
  const updated = activityUpdated(item);
  const display = !updated.value ? '' : updated.value.length === 10 ? updated.value.replaceAll('-', '.')
    : new Date(updated.time).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  return <span className="member-record-date">{updated.label}{display && <> · <time dateTime={updated.value}>{display}</time></>}</span>;
}
function ActivityList({ records, expanded = false }) {
  return <ul className={'member-records' + (expanded ? ' member-records-expanded' : '')}>
    {records.map(item => {
      const url = externalSourceURL(item.url || item.source_url);
      return <li key={item.id}>
        <div className="member-record-meta"><span className="member-kind">{kindLabels[item.kind] || item.category || '활동 자료'}</span><RecordDate item={item} /></div>
        <h3><a href={evidenceLink(item.id)}>{item.title}</a></h3>
        {expanded && <p>{item.record || item.description}</p>}
        <p className="member-record-source">{item.source || item.source_name || '등록 자료'}{item.review_status === 'pending' && ' · 원문 확인 필요'}</p>
        {expanded && <div className="member-record-links"><a href={evidenceLink(item.id)}>근거 {item.id} →</a>{url && <a href={url} target="_blank" rel="noopener noreferrer">출처 원문 ↗</a>}</div>}
      </li>;
    })}
  </ul>;
}
function ActivityStatus({ result, count }) {
  if (result.status === 'loading') return <p role="status">최신 활동 자료를 불러오는 중입니다.</p>;
  if (result.status !== 'ready') return <p role="status">활동 자료를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</p>;
  return !count && <p>이 멤버와 연결된 활동 자료가 아직 없습니다.</p>;
}

export function MemberProfiles() {
  const result = useApi('/api/members');
  const catalog = useApi('/api/search/catalog');
  const archive = useMusicArchive();
  const heading = useRef(null);
  const [route, setRoute] = useState(() => readMemberRoute(location.hash));
  const { selectedId, activityDetail } = route;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId, activityDetail]);
  useEffect(() => {
    const syncRoute = () => setRoute(readMemberRoute(location.hash));
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);
  const selected = members.find(member => member.id === selectedId);
  const records = result.status === 'ready' && Array.isArray(result.data?.records) ? result.data.records : [];
  const profiles = selected ? records.filter(item => matchesMember(item, selected)) : [];
  const albums = selected ? (archive?.albums || []).filter(album => matchesMember({ member: album.member, artist_name: album.artist_name }, selected)) : [];
  const activities = memberActivities(catalog.status === 'ready' && Array.isArray(catalog.data) ? catalog.data : [], selected);
  const selectMember = id => {
    location.hash = memberHref(id);
    setRoute({ selectedId: id, activityDetail: false });
  };

  if (activityDetail && selected) return <main id="main" className="research member-page">
    <header className="member-heading" ref={heading} tabIndex={-1}>
      <nav aria-label="현재 위치"><a href="#home">홈</a> / <a href={memberHref(selected.id)}>멤버 정보 · {selected.name}</a> / 전체 활동</nav>
      <div className="member-activity-heading"><Portrait member={selected} priority /><div><h1>{selected.name} 주요 활동·등록 자료</h1><p>최신 업데이트순 · 연결 자료 {activities.length}건</p></div></div>
      <a className="member-back" href={memberHref(selected.id)}>← 멤버 프로필로 돌아가기</a>
    </header>
    <section className="member-panel member-activity-detail" aria-label={selected.name + ' 전체 활동'}>
      <p className="member-sort-note">업데이트·수집 날짜 기준입니다. 해당 날짜가 없으면 근거 확인일·발행일·활동일을 사용하며, 날짜가 없는 자료는 마지막에 표시합니다.</p>
      <ActivityStatus result={catalog} count={activities.length} />
      <ActivityList records={activities} expanded />
    </section>
  </main>;

  return <main id="main" className="research member-page">
    <header className="member-heading" ref={heading} tabIndex={-1}>
      <nav aria-label="현재 위치"><a href="#home">홈</a> / <a href="#galaxy">데이터 갤럭시</a> / 멤버 정보</nav>
      <h1>멤버 정보</h1><p>멤버별 프로필과 음악 활동을 탐색합니다.</p>
    </header>
    <div className="member-tabs" role="group" aria-label="멤버 선택">
      <button type="button" aria-pressed={!selected} onClick={() => selectMember(null)}>전체 보기</button>
      {members.map(member => <button type="button" key={member.id} aria-pressed={selectedId === member.id} onClick={() => selectMember(member.id)}>{member.name}</button>)}
    </div>
    {selected && <div className="member-detail-layout">
      <section aria-label={selected.name + ' 상세정보'}>
        <article className="member-profile member-panel"><Portrait member={selected} priority />
          <div><small>MEMBER PROFILE</small><h2>{selected.name}</h2><p>BTS 멤버</p></div>
          <p className="member-introduction">{profiles[0]?.description || '등록된 프로필과 솔로 음악 자료를 출처와 함께 확인하세요.'}</p>
        </article>
        <div className="member-information-grid">
          <section className="member-panel"><h2>솔로 디스코그래피</h2>
            {archive?.status === 'loading' && <p role="status">앨범 자료를 불러오는 중입니다.</p>}
            {archive?.status === 'error' && <p role="status">앨범 자료를 불러오지 못했습니다.</p>}
            {archive?.status === 'ready' && !albums.length && <p>등록된 솔로 앨범이 없습니다.</p>}
            <ul className="member-albums">{albums.slice(0, 4).map(album => <li key={album.id}>
              <AlbumArtwork album={album} size={54} loading="lazy" />
              <div><h3>{album.title}</h3><p>{album.releaseDate || '발매일 미등록'}</p>
                {externalSourceURL(album.sourceUrl || album.url) && <a href={externalSourceURL(album.sourceUrl || album.url)} target="_blank" rel="noopener noreferrer">발매 자료 확인 ↗</a>}</div>
            </li>)}</ul>
            {albums.length > 4 && <p className="member-note">등록 앨범 {albums.length}개 중 4개 표시</p>}
            <a className="member-action" href={'#music?q=' + encodeURIComponent(selected.name)}>앨범·음악에서 더 보기 →</a>
          </section>
          <section className="member-panel member-latest-activity">
            <div className="member-section-heading"><h2>주요 활동·등록 자료</h2><span>최신 업데이트순</span></div>
            <ActivityStatus result={catalog} count={activities.length} />
            <ActivityList records={activities.slice(0, 3)} />
            <a className="member-action" href={memberHref(selected.id, true)} aria-label={selected.name + ' 주요 활동 전체 더보기'}>더보기{catalog.status === 'ready' ? ' · ' + activities.length + '건' : ''} →</a>
          </section>
        </div>
      </section>
      <aside className="member-panel member-proof"><h2>출처와 근거 · Proof Lab</h2>
        <div><h3>프로필 자료</h3><p>{profiles.length ? '등록된 멤버 근거 ' + profiles.length + '건' : '등록된 근거가 있을 때 표시됩니다.'}</p></div>
        {profiles.map(item => <div key={item.id}><h3>{item.source_name || '등록 자료'}</h3><a href={evidenceLink(item.id)}>{item.id} 근거 확인 →</a>
          {externalSourceURL(item.source_url) && <a href={externalSourceURL(item.source_url)} target="_blank" rel="noopener noreferrer">출처 원문 확인 ↗</a>}
        </div>)}
        <div><h3>앨범·활동 정보</h3><p>각 자료의 근거 ID와 원문에서 출처를 확인하세요.</p></div>
        <a href="#proof" className="member-action">Proof Lab 열기 →</a>
      </aside>
    </div>}
    <section className="member-others" aria-labelledby="member-others-heading">
      <header><h2 id="member-others-heading">{selected ? '다른 멤버 알아보기' : 'BTS 멤버 알아보기'}</h2><p>궁금한 멤버를 선택해 프로필을 확인하세요.</p></header>
      <ul className="member-card-grid">{members.filter(member => member.id !== selectedId).map(member => <li key={member.id}>
        <button type="button" className="member-card" onClick={() => selectMember(member.id)} aria-label={member.name + ' 프로필 보기'}>
          <Portrait member={member} /><span className="member-card-copy"><strong>{member.name}</strong><span>멤버 프로필</span><span className="member-card-link">프로필 보기 →</span></span>
        </button>
      </li>)}</ul>
    </section>
  </main>;
}
