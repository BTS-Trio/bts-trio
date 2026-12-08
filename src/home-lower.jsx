import React, { useRef, useState } from 'react';
import { eras } from './home-eras.js';
import { useNewsArchive } from './news.jsx';
import { evidenceLink } from './research.jsx';
import { uniqueEvidence } from './topic-data.js';
import './home-lower.css';
import { EraWindowButton } from './era-window.jsx';
import { playableAlbums } from './era-window-data.js';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import './home-refresh.css';

const noSync = '확인 기록 없음';
const number = new Intl.NumberFormat('ko-KR');
const syncFormat = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
});

function linkedDocuments(records) {
  return uniqueEvidence(records.filter(item => item?.id && !item.is_demo));
}

function EraConstellation({ result, documents }) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef([]);
  const era = eras[selected];
  const archive = useMusicArchive();
  const configured = playableAlbums.find(item => item.eraId === era.id);
  const album = archive.albums.find(item => configured && [configured.id, configured.musicBrainzId].includes(item.id))
    || (era.id === 'school' ? archive.albums.find(item => item.id === 'c7800324-d78e-445b-a042-0556b6f008da')
      : era.id === 'chapter-two' ? archive.albums.find(item => item.title.toUpperCase() === 'GOLDEN') : null)
    || configured;
  const linked = documents.filter(item => era.evidenceIds?.includes(item.id));
  function handleKey(event, index) {
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: eras.length - 1 };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    const next = (moves[event.key] + eras.length) % eras.length;
    setSelected(next);
    tabs.current[next]?.focus();
  }

  return <section className="home-lower" aria-labelledby="era-heading">
    <header className="lower-heading">
      <span className="panel-eyebrow">BTS ALBUM JOURNEY</span>
      <h2 id="era-heading">BTS 앨범 여정</h2>
      <p>시기별 앨범과 음악의 흐름을 따라가 보세요.</p>
    </header>
    <div className="era-tabs" role="tablist" aria-label="BTS 시대 선택">
      {eras.map((item, index) => <button type="button" role="tab" key={item.id} id={'era-tab-' + item.id}
        ref={node => { tabs.current[index] = node; }} aria-controls="era-detail" aria-selected={index === selected}
        tabIndex={index === selected ? 0 : -1} onKeyDown={event => handleKey(event, index)}
        onClick={() => setSelected(index)}>
        <span aria-hidden="true" />{item.name}
      </button>)}
    </div>
    <article className="panel era-detail album-journey-detail" id="era-detail" role="tabpanel" aria-labelledby={'era-tab-' + era.id}>
      <div className="album-journey-cover">{album ? <AlbumArtwork key={album.id} album={album} size={210} loading="lazy" /> : <span className="album-journey-placeholder">표지 연결 대기</span>}
        <p>{album?.title || era.name}</p></div>
      <div className="album-journey-info">
      <h3>{era.name}</h3>
      <p className="panel-eyebrow">시대 소개 · 정적 편집 자료 (RAG 근거와 별도)</p>
      <dl>
        <div><dt>대표 앨범</dt><dd>{era.albums} <a href={era.albumUrl} target="_blank" rel="noopener noreferrer">공식 음반 정보 ↗</a></dd></div>
        <div><dt>핵심 키워드</dt><dd>{era.keywords}</dd></div>
        <div><dt>대표곡</dt><dd>{configured?.tracks?.length ? configured.tracks.map(track => track.title).join(' · ') : '대표곡 선정·연결 대기'}</dd></div>
      </dl>
      <div className="album-journey-actions"><a className="action" href="#music">앨범·음악 전체보기</a>
      <EraWindowButton albumId={album?.id} label={album ? 'ERA WINDOW로 감상' : 'ERA WINDOW · 미디어 연결 예정'} /></div>
      <p className="album-journey-note">시기 구분·키워드·대표곡은 탐색용 편집 정보이며, 날짜와 기록은 연결된 원문으로 확인하세요.</p>
      </div>
      <details className="era-evidence"><summary>연결된 근거 {linked.length}건</summary>
        <h4>연결된 RAG 근거</h4>
        {linked.length ? <ul>{linked.map(item => <li key={item.id}>
          <a href={evidenceLink(item.id)}>{item.id} · {item.title} · 근거와 원문 확인 →</a>
          <p>{item.category} · {item.record}</p>
        </li>)}</ul> : <p>{result.status === 'ready' ? '자료 연결 예정'
          : result.status === 'loading' ? '연결 확인 중' : '근거 조회 실패'}</p>}
      </details>
    </article>
  </section>;
}

const channelLabels = [
  'Weverse 공식 공지', 'BIGHIT MUSIC', 'Billboard', 'GRAMMY', 'BTS 공식 투어',
  '주요 언론', '기타 출처',
];

function sourceChannel(item) {
  const source = [item.source, item.url].filter(Boolean).join(' ');
  if (/weverse/i.test(source)) return 'Weverse 공식 공지';
  if (/\bbig\s*hit\b|ibighit\.com/i.test(source)) return 'BIGHIT MUSIC';
  if (/billboard/i.test(source)) return 'Billboard';
  if (/recording academy|grammy/i.test(source)) return 'GRAMMY';
  if (/BTS 공식 투어/.test(source)) return 'BTS 공식 투어';
  if (['news', 'article', 'press'].includes(item.kind)) return '주요 언론';
  return '기타 출처';
}

export function SourceDirectory({ result }) {
  const documents = linkedDocuments(Array.isArray(result.data) ? result.data : []);
  const status = evidenceStatus(result);
  const news = useNewsArchive();
  const counts = new Map();
  for (const item of documents) {
    const channel = sourceChannel(item);
    counts.set(channel, (counts.get(channel) ?? 0) + 1);
  }
  const ragRows = channelLabels.filter(label => label !== '기타 출처' || counts.has(label)).map(label => {
    const count = status === 'ready' ? counts.get(label) : undefined;
    const state = status === 'loading' ? '확인 중' : status !== 'ready' ? '조회 실패'
      : count ? '자료 연결' : '연결 자료 없음';
    return { label, count, state };
  });
  const newsData = news.data;
  const articles = linkedDocuments(newsData?.articles ?? []);
  const archiveDate = Date.parse((newsData?.data_last_collected_at || newsData?.last_successful_fetch_at));
  const archiveSync = Number.isFinite(archiveDate) ? syncFormat.format(archiveDate) + ' KST' : noSync;
  const newsRows = [['GOOGLE_KR_RSS', 'Google 뉴스 · 한국어 검색'], ['GLOBAL_RSS', 'Google 뉴스 · 영문 검색']].map(([key, label]) => {
    const channel = newsData?.sources?.[key]?.status;
    const count = articles.filter(item => (item.sources ?? [item.source_type]).includes(key)).length;
    const state = news.status === 'loading' ? '확인 중' : news.status === 'error' ? '조회 실패'
      : channel === 'error' ? '수집 실패' : channel === 'ok' ? '수집 확인' : '미연결';
    return { label, state, count: state === '수집 확인' || count > 0 ? count : undefined };
  });
  const archiveState = news.status === 'loading' ? '확인 중' : news.status === 'error' ? '조회 실패'
    : ({ ok: '수집 확인', partial: '일부 채널 연결', error: '수집 실패' })[newsData?.status] ?? '수집 대기';
  newsRows.unshift({ label: '주요 언론 · 뉴스 아카이브', state: archiveState, sync: archiveSync,
    count: articles.length || ['수집 확인', '일부 채널 연결'].includes(archiveState) ? articles.length : undefined });

  function renderRows(rows) {
    return rows.map(({ label, count, state, sync }) => <tr key={label}>
      <th scope="row">{label}</th>
      <td>{count === undefined ? '—' : number.format(count) + '건'}</td>
      <td>{sync ?? noSync}</td><td>{state}</td>
    </tr>);
  }

  return <section className="home-lower" aria-labelledby="source-heading">
    <header className="lower-heading">
      <span className="panel-eyebrow">SOURCE DIRECTORY</span>
      <h2 id="source-heading">데이터 출처 인덱스</h2>
      <p id="source-note">현재 연결 자료 기준입니다. 문서 ID로 중복을 제거하며, 수집 상태와 사실 검증 상태는 별개입니다.</p>
    </header>
    <div className="source-table-scroll" role="region" aria-label="출처 채널 표" tabIndex={0}>
      <table className="source-table" aria-describedby="source-note">
        <thead><tr><th scope="col">출처 채널</th><th scope="col">연결 문서 수</th>
          <th scope="col">최근 동기화</th><th scope="col">연결 상태</th></tr></thead>
        <tbody><tr className="source-group"><th scope="rowgroup" colSpan={4}>RAG 근거 자료</th></tr>{renderRows(ragRows)}</tbody>
        <tbody><tr className="source-group"><th scope="rowgroup" colSpan={4}>수집 뉴스 기사</th></tr>{renderRows(newsRows)}</tbody>
      </table>
    </div>
    <p className="source-footnote">뉴스 아카이브 건수는 전체 채널에서 중복을 제거한 값입니다. 개별 채널에 같은 기사가 포함될 수 있습니다.</p>
  </section>;
}

function evidenceStatus(result) {
  return result.status === 'ready' && !Array.isArray(result.data) ? 'error' : result.status;
}

export function HomeConstellation({ result }) {
  const documents = linkedDocuments(Array.isArray(result.data) ? result.data : []);
  return <EraConstellation result={{ status: evidenceStatus(result) }} documents={documents} />;
}
