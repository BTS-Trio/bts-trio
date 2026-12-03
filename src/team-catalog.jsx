import React, { useEffect, useMemo, useState } from 'react';

const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase();
const sourceURL = item => item.source_url || item.url;

function useTeamCatalog() {
  const [catalog, setCatalog] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/data/bts_song_catalog.json', { cache: 'no-store' })
      .then(response => { if (!response.ok) throw new Error('catalog unavailable'); return response.json(); })
      .then(data => { if (active) setCatalog(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return { catalog, failed };
}

function pendingLabel(item) {
  return item.review_status === 'pending' || item.human_review === 'pending'
    ? '사람 검토 대기 · 원문 대조 전' : item.source_status || item.status || '검토 상태 확인 필요';
}

function RecordCard({ item, description }) {
  const url = sourceURL(item);
  return <li><article className="team-catalog-card">
    <strong>{item.id} · {item.title}</strong>
    <span>{description}</span>
    {(item.note || item.verification_note) && <span>{item.note || item.verification_note}</span>}
    <span className="muted">{pendingLabel(item)}</span>
    {url && <a href={url} target="_blank" rel="noopener noreferrer">{item.source || '등록 출처'} 원문 ↗</a>}
  </article></li>;
}

export function TeamCatalog({ section = 'all', question = '' }) {
  const { catalog, failed } = useTeamCatalog();
  const lists = useMemo(() => {
    if (!catalog) return [];
    const songs = (catalog.songs || []).map(item => ({ item, type: 'song', description: `곡 ID ${item.song_id} · 발매일 ${item.release_date || '미등록'} (${item.date_precision || '정밀도 미등록'})` }));
    const charts = (catalog.charts || []).map(item => ({ item, type: 'chart', description: `${item.chart} · ${item.country} · 최고 순위 ${item.peak_position ?? '미기록'} · 차트 진입 ${item.weeks_on_chart ?? '미기록'}주` }));
    const research = (catalog.research_records || []).map(item => ({ item, type: 'research', description: `${item.record_type || '조사 자료'} · ${item.date || '날짜 미등록'} · ${item.source || ''}` }));
    const sources = (catalog.source_registry || []).map(item => ({ item, type: 'source', description: `${item.record_type || '출처 목록'} · 확인일 ${item.checked_on || '미등록'} · ${item.source || ''}` }));
    const all = [...songs, ...charts, ...research, ...sources];
    const selected = section === 'music' ? songs : section === 'achievements' ? charts
      : section === 'activities' ? research : section === 'sources' ? sources : all;
    const terms = normalize(question).trim().split(/\s+/u).filter(Boolean);
    return selected.filter(({ item, description }) => !terms.length || terms.every(term => normalize([
      item.id, item.song_id, item.title, item.chart, item.country, item.source, item.note,
      item.verification_note, description,
    ].join(' ')).includes(term)));
  }, [catalog, section, question]);

  const title = section === 'music' ? '팀 자료의 곡 목록' : section === 'achievements' ? '팀 자료의 차트 기록'
    : section === 'activities' ? '팀 자료의 조사·활동 기록' : section === 'sources' ? '팀 자료의 출처 목록' : '팀 표준 자료 검색';
  if (!catalog) return <section className="panel team-catalog"><h3>{title}</h3><p role="status">{failed ? '팀 자료를 불러오지 못했습니다.' : '팀 자료를 불러오는 중입니다.'}</p></section>;
  return <section className="panel team-catalog" aria-label={title}>
    <h3>{title}</h3>
    <p className="muted">팀 자료 기준 {lists.length}건 · 검토 상태와 출처를 함께 표시합니다. 기록은 원문과 대조하기 전까지 검증된 사실로 볼 수 없습니다.</p>
    {lists.length ? <ul className="topic-list">{lists.map(({ item, type, description }) => <RecordCard key={`${type}-${item.id}`} item={item} description={description} />)}</ul>
      : <p>검색어와 일치하는 팀 자료가 없습니다.</p>}
  </section>;
}
