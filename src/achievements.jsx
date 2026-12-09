import React, { useMemo, useState } from 'react';
import { evidenceLink, externalSourceURL, useApi } from './research.jsx';
import { topicEvidence } from './topic-data.js';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import { achievementAlbum, awardYear } from './achievements-data.js';
import './achievements.css';

function Icon({ type }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">{type === 'chart'
    ? <><path d="M4 20V12h3v8zm6 0V8h3v12zm6 0V3h3v17z" /></>
    : type === 'award' ? <><path d="M8 3h8v6a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 13v7m-5 1h10" /></>
      : <><path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h8" /></>}</svg>;
}

const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase();
const recordYear = item => awardYear(item) || (String(item.event_date || item.date || '').match(/^\d{4}/) || [])[0] || '';
const currentRankLabel = rank => Number.isInteger(rank) && rank > 0 ? `${rank}위` : '미확인';

export function AchievementsPage() {
  const catalog = useApi('/api/search/catalog');
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [chartId, setChartId] = useState('');
  const records = useMemo(() => {
    return catalog.status === 'ready' ? topicEvidence(catalog.data, 'achievements')
      .filter(item => ['chart', 'grammy', 'award', 'achievement'].includes(item.kind) || item.award_result)
      .map(item => ({ ...item, group: item.kind === 'chart' ? 'chart' : 'award' }))
      .sort((a, b) => recordYear(b).localeCompare(recordYear(a))) : [];
  }, [catalog]);
  const charts = records.filter(item => item.group === 'chart');
  const featuredChart = charts.find(item => item.id === chartId) || charts.find(item => item.chart_history?.positions?.length);
  const awards = records.filter(item => item.group === 'award');
  const latestAwardYear = awards.map(awardYear).filter(Boolean).sort().at(-1);
  const featuredAwards = awards;
  const chartChoices = ['Dynamite', 'Butter', 'Life Goes On', 'My Universe'].map(title => charts.find(item => item.title === title)).filter(Boolean);
  const years = [...new Set(records.map(recordYear).filter(Boolean))].sort().reverse();
  const filtered = records.filter(item => (tab === 'all' || item.group === tab)
    && (!year || (year === 'unknown' ? !recordYear(item) : recordYear(item) === year))
    && normalize([item.title, item.chart, item.category, item.record, item.id].join(' ')).includes(normalize(query.trim())));
  const loading = catalog.status === 'loading';
  const partial = !['ready', 'loading'].includes(catalog.status);
  const showRecords = type => {
    setTab(type); setQuery(''); setYear('');
    document.getElementById('achievement-records')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return <main id="main" className="research detail-portal detail-achievements">
    <header className="achievement-hero">
      <nav aria-label="현재 위치"><a href="#home">홈</a> / <a href="#galaxy">데이터 갤럭시</a> / 주요 성과</nav>
      <h1>주요 성과</h1>
      <p>BTS의 차트 기록과 수상·후보 이력, 그 근거를 한눈에 확인하세요.</p>
    </header>
    <section className="achievement-summary" aria-label="등록 성과 요약">
      {[
        ['Hot 100 1위 기록', `${charts.filter(item => item.chart === 'Billboard Hot 100' && item.peak_position === 1).length}곡`, '등록 자료 기준 · 원문 대조 필요'],
        ['차트 기록', `${charts.length}건`, '곡·차트별 등록 자료'],
        ['그래미 후보 이력', `${awards.length}건`, '등록된 후보 기록 · 최신순'],
        ['연결된 성과 근거', `${records.length}건`, '차트·후보별 근거 ID 연결'],
      ].map(([label, value, note]) => <article key={label}><span>{label}</span><strong>{loading ? '—' : value}</strong><small>{note}</small></article>)}
    </section>
    <div className="achievement-insight">✦ <strong>기록 인사이트</strong><span>Dynamite의 Hot 100 주간 순위를 그래프와 표로 확인하고, 후보 기록은 수상 여부와 구분해 살펴보세요.</span><a href={evidenceLink('BTS-CHT-025')}>근거 확인 →</a></div>
    <section className="achievement-intro achievement-highlights" aria-label="대표 성과 기록">
      <article className="achievement-highlight"><header><span className="achievement-icon"><Icon type="chart" /></span><div><h2>차트 기록</h2><p>대표곡의 실제 주간 순위 추이</p></div></header>
        <div className="achievement-song-tabs" role="group" aria-label="대표 차트 곡 선택">{chartChoices.map(item => <button key={item.id} type="button" aria-pressed={featuredChart?.id === item.id} onClick={() => setChartId(item.id)}>{item.title}</button>)}</div>
        {featuredChart ? <><div className="achievement-feature-title"><RecordArtwork item={featuredChart} /><div><h3>{featuredChart.title}</h3><p>{featuredChart.chart} · 최고 {featuredChart.peak_position ?? '—'}위 · {featuredChart.weeks_on_chart ?? '—'}주</p></div></div>{featuredChart.chart_history ? <ChartHistory key={featuredChart.id} item={featuredChart} expanded /> : <div className="achievement-history-pending"><p>이 곡의 주간 순위 추이는 아직 연결되지 않았습니다.</p><p>최고 순위·진입 주수는 등록 자료 기준이며 원문 대조가 필요합니다.</p><a className="achievement-source" href={evidenceLink(featuredChart.id)}>등록 기록·출처 확인 →</a></div>}</> : <p>{loading ? '차트 기록을 불러오는 중입니다.' : '주간 순위 자료가 등록되지 않았습니다.'}</p>}
        <button className="achievement-button" type="button" onClick={() => showRecords('chart')}>차트 기록 전체 보기 →</button>
      </article>
      <article className="achievement-highlight award"><header><span className="achievement-icon"><Icon type="award" /></span><div><h2>수상·후보 이력</h2><p>{latestAwardYear ? `${latestAwardYear}년 · 등록된 최신 그래미 후보 이력` : '공식 출처로 확인한 대표 기록'}</p></div></header>
        {featuredAwards.map(item => <div className="achievement-award-feature" key={item.id}><RecordArtwork item={item} /><div><span className="achievement-status pending">{awardYear(item)} · 후보 지명</span><h3>{item.title}</h3><p>{item.record_type || item.category}</p><a className="achievement-source" href={evidenceLink(item.id)}>근거 {item.id} →</a></div></div>)}
        {!featuredAwards.length && <p>{loading ? '수상·후보 기록을 불러오는 중입니다.' : '대표 기록이 등록되지 않았습니다.'}</p>}
        <p className="achievement-highlight-note">등록된 그래미 후보 자료 기준 · 전체 시상식 이력은 아닙니다.</p>
        <div className="achievement-proof-inline"><strong>출처와 근거</strong><span>Recording Academy · Guinness World Records</span><a href="#proof" className="achievement-source">Proof Lab 열기 ↗</a></div>
      </article>
    </section>
    <div className="achievement-layout">
      <section id="achievement-records" className="achievement-results" aria-label="성과 기록 탐색">
        <div className="achievement-filters">
          <div className="achievement-tabs" role="group" aria-label="성과 분류">{[['all', '전체'], ['chart', '차트'], ['award', '수상·후보']].map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
          <input type="search" aria-label="곡명·성과 검색" placeholder="곡명·성과 검색" value={query} onChange={event => setQuery(event.target.value)} />
          <select aria-label="성과 연도" value={year} onChange={event => setYear(event.target.value)}><option value="">전체 연도</option>{years.map(value => <option key={value}>{value}</option>)}<option value="unknown">연도 미등록</option></select>
        </div>
        <h2>성과 기록</h2>
        <p className="achievement-count" role="status">{loading ? '자료를 불러오는 중입니다.' : `등록 자료 ${records.length}건 · 표시 ${filtered.length}건`}</p>
        {partial && <p className="achievement-warning" role="alert">일부 자료를 불러오지 못했습니다. 현재 표시된 목록은 전체가 아닐 수 있습니다. 새로고침 후 다시 확인해 주세요.</p>}
        <ul className="achievement-list">{filtered.map(item => <AchievementCard key={item.id} item={item} />)}</ul>
        {!loading && !filtered.length && <p className="achievement-empty">{records.length ? '조건에 맞는 성과 기록이 없습니다. 검색어 또는 필터를 변경해 주세요.' : '표시할 성과 자료가 없습니다.'}</p>}
        <p className="achievement-footnote">팀 차트 자료는 원문 대조 전까지 검토 대기로 표시합니다. 날짜가 없는 기록은 ‘연도 미등록’에서 확인할 수 있습니다.</p>
      </section>
    </div>
  </main>;
}

function AchievementCard({ item }) {
  const isChart = item.group === 'chart';
  const source = externalSourceURL(item.source_url || item.url);
  const pending = item.review_status === 'pending' || item.human_review === 'pending' || !item.verified_on;
  return <li><article className="achievement-card">
    <RecordArtwork item={item} />
    <div className="achievement-card-title"><span className={`achievement-type ${isChart ? '' : 'award'}`}>{isChart ? '차트' : item.kind === 'grammy' ? '그래미 기록' : '수상·후보'}</span><h3>{item.title}</h3><p>{item.chart || item.category}</p>{recordYear(item) && <p className="muted">{recordYear(item)}년</p>}</div>
    {isChart && <dl className="achievement-metrics">
      <div><dt>최고 순위</dt><dd>{item.peak_position == null ? '—' : `${item.peak_position}위`}</dd></div>
      <div><dt>진입 기간</dt><dd>{item.weeks_on_chart == null ? '—' : `${item.weeks_on_chart}주`}</dd></div>
      <div><dt>현재 주간 순위</dt><dd>{currentRankLabel(item.current_week_rank)}</dd></div>
    </dl>}
    <div className="achievement-card-actions"><span className={`achievement-status ${pending ? 'pending' : 'checked'}`}>{pending ? '검토 대기 · 원문 대조 필요' : `원문 확인일 ${item.verified_on}`}</span>{!isChart && <p>{item.record}</p>}
      <div className="achievement-actions"><a href={evidenceLink(item.id)} className="achievement-button secondary">근거 {item.id} →</a>{source && <a href={source} target="_blank" rel="noopener noreferrer" className="achievement-source">출처 확인 ↗</a>}</div>
    </div>
    {item.chart_history && <div className="achievement-card-history"><ChartHistory item={item} /></div>}
    <details className="achievement-details"><summary>기록 상세 보기</summary><div>{isChart && <p>{item.country || '국가 미등록'} · {item.chart}</p>}{item.note && <p>{item.note}</p>}{item.verification_note && <p>{item.verification_note}</p>}<p>출처: {item.source || '등록 출처 확인 필요'}</p><p>근거 ID: {item.id}</p>{!isChart && <p>{item.record}</p>}{isChart && <p>미기록 수치는 ‘—’로 표시하며, 검토 대기 수치는 원문 확인이 필요합니다.</p>}</div></details>
  </article></li>;
}

function RecordArtwork({ item }) {
  const archive = useMusicArchive();
  const album = achievementAlbum(item, archive?.albums || []);
  return <div className="achievement-record-cover">{album?.cover
    ? <AlbumArtwork album={album} className="achievement-album-image" size={84} loading="lazy" />
    : <span className="achievement-cover-missing">{archive?.status === 'loading' ? '표지 연결 중' : '앨범 표지 미등록'}</span>}</div>;
}

function ChartHistory({ item, expanded = false }) {
  const history = item.chart_history;
  const [selected, setSelected] = useState(0);
  const positions = history.positions;
  const upper = Math.ceil(Math.max(...positions) / 10) * 10;
  const chartDate = index => {
    if (history.dates?.[index]) return history.dates[index];
    const date = new Date(`${history.start_date}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index * 7);
    return date.toISOString().slice(0, 10);
  };
  const times = positions.map((_, index) => Date.parse(chartDate(index)));
  const week = 7 * 24 * 60 * 60 * 1000;
  const span = times.at(-1) - times[0];
  const x = index => 40 + (times[index] - times[0]) / (span || 1) * 440;
  const y = position => 20 + (position - 1) / (upper - 1 || 1) * 100;
  const segments = [];
  positions.forEach((rank, index) => {
    if (index === 0 || times[index] - times[index - 1] !== week) segments.push([]);
    segments.at(-1).push(`${x(index)},${y(rank)}`);
  });
  return <div className="achievement-chart-history">
    <p className="achievement-chart-period">{history.start_date} ~ {history.end_date} · 주간 순위 · 1위가 위쪽</p>
    <svg viewBox="0 0 500 145" role="img" aria-label={`${item.title} 실제 주간 순위 추이. 최고 ${Math.min(...positions)}위, 관측 ${positions.length}개. 아래 주차 선택으로 개별 순위를 확인할 수 있습니다.`}>
      {[1, upper].map(rank => <g key={rank}><line x1="40" x2="480" y1={y(rank)} y2={y(rank)} stroke="#e3d9ed" /><text x="3" y={y(rank) + 4} fill="#776287" fontSize="11">{rank}위</text></g>)}
      {segments.map(points => <polyline key={points[0]} points={points.join(' ')} fill="none" stroke="#8350ac" strokeWidth="3" strokeLinejoin="round" />)}
      {positions.map((rank, index) => <circle key={index} cx={x(index)} cy={y(rank)} r={index === selected ? 5 : 2} fill={index === selected ? '#15868b' : '#8350ac'}><title>{chartDate(index)}: {rank}위</title></circle>)}
      <text x="40" y="141" fill="#776287" fontSize="10">첫 관측</text><text x="440" y="141" fill="#776287" fontSize="10">{positions.length}개 관측</text>
    </svg>
    <label className="achievement-week-select">{chartDate(selected)} · {selected + 1}번째 관측 · <strong>{positions[selected]}위</strong><input type="range" aria-label={`${item.title} 주간 차트 주차 선택`} min="0" max={positions.length - 1} value={selected} onChange={event => setSelected(Number(event.target.value))} /></label>
    <a className="achievement-source" href={externalSourceURL(history.source_url)} target="_blank" rel="noopener noreferrer">{history.source} · 순위 원문 ↗</a>
    <details className="achievement-week-table" open={expanded}>
      <summary>주간 순위 전체 보기 ({positions.length}개 관측)</summary>
      <div><table><caption>{item.title} · {item.chart}</caption><thead><tr><th scope="col">차트 기준일</th><th scope="col">관측</th><th scope="col">순위</th><th scope="col">변동</th><th scope="col">근거</th></tr></thead>
        <tbody>{positions.map((rank, index) => <tr key={chartDate(index)}><td>{chartDate(index)}</td><td>{index + 1}</td><td>{rank}위</td><td>{index === 0 ? '—' : times[index] - times[index - 1] !== week ? '주간 공백' : positions[index - 1] === rank ? '—' : `${positions[index - 1] > rank ? '▲' : '▼'} ${Math.abs(positions[index - 1] - rank)}`}</td><td><a href={evidenceLink(history.evidence_ids?.[index] || item.id)}>보기 →</a></td></tr>)}</tbody>
      </table></div>
    </details>
  </div>;
}
