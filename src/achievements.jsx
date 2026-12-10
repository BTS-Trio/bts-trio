import React, { useEffect, useMemo, useState } from 'react';
import { evidenceLink, externalSourceURL } from './research.jsx';
import { AlbumArtwork, useMusicArchive } from './music-archive.jsx';
import { achievementAlbum, achievementDate, achievementYear, awardLabel, buildAchievementView, achievementRegion, chartObservationDate, filterAchievementCharts, newestAchievement } from './achievements-data.js';
import { useAchievementCatalog } from './achievement-catalog.jsx';
import './achievements.css';
import { BackToTop } from './back-to-top.jsx';

function Icon({ type }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">{type === 'chart'
    ? <><path d="M4 20V12h3v8zm6 0V8h3v12zm6 0V3h3v17z" /></>
    : type === 'award' ? <><path d="M8 3h8v6a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 13v7m-5 1h10" /></>
      : <><path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h8" /></>}</svg>;
}

const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase();
const recordYear = achievementYear;
const currentRankLabel = rank => Number.isInteger(rank) && rank > 0 ? `${rank}위` : '미확인';

export function AchievementsPage() {
  const catalog = useAchievementCatalog();
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [chartId, setChartId] = useState('');
  const [chartFilters, setChartFilters] = useState({ region: '', from: '', to: '' });
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const changeChartFilter = (name, value) => setChartFilters(old => ({ ...old, [name]: value }));
  const { charts, awards, records, evidenceCount, weeklyCount } = useMemo(() => buildAchievementView(catalog.data), [catalog.data]);
  const filteredCharts = useMemo(() => filterAchievementCharts(charts, chartFilters), [charts, chartFilters]);
  const regions = [...new Set(charts.map(achievementRegion))].sort((a, b) => a.localeCompare(b, 'ko'));
  const invalidPeriod = Boolean(chartFilters.from && chartFilters.to && chartFilters.from > chartFilters.to);
  const hasChartFilters = Boolean(chartFilters.region || chartFilters.from || chartFilters.to);
  const featuredChart = filteredCharts.find(item => item.id === chartId) || filteredCharts[0];
  const featuredAwards = awards.slice(0, 4);
  const chartChoices = filteredCharts.slice(0, 6);
  const databaseCount = catalog.data.filter(item => item.data_source === 'database').length;
  const databaseUpdatedAt = catalog.data.filter(item => item.data_source === 'database').map(item => item.updated_at).filter(Boolean).sort().at(-1);
  const years = [...new Set(records.map(recordYear).filter(Boolean))].sort().reverse();
  const filtered = [...filteredCharts, ...awards].sort(newestAchievement).filter(item => (tab === 'all' || item.group === tab)
    && (!year || (year === 'unknown' ? !recordYear(item) : recordYear(item) === year))
    && normalize([item.title, item.chart, item.category, item.record, item.id].join(' ')).includes(normalize(query.trim())));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleRecords = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => setCurrentPage(1), [tab, query, year, chartFilters]);
  useEffect(() => { if (currentPage > pageCount) setCurrentPage(pageCount); }, [currentPage, pageCount]);
  const loading = catalog.status === 'loading';
  const partial = !['ready', 'loading'].includes(catalog.status);
  const showRecords = type => {
    setTab(type); setQuery(''); setYear('');
    document.getElementById('achievement-records')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return <main id="main" className="research detail-portal detail-achievements">
    <BackToTop />
    <header className="achievement-hero">
      <nav aria-label="현재 위치"><a href="#home">홈</a> / <a href="#galaxy">데이터 갤럭시</a> / 주요 성과</nav>
      <h1>주요 성과</h1>
      <p>BTS의 차트 기록과 수상·후보 이력, 그 근거를 한눈에 확인하세요.</p>
      <div className="achievement-refresh"><span>실제 기록 날짜 최신순 · 60초마다 갱신</span><span>{databaseCount ? `공동 DB 자료 ${databaseCount}건 + 등록 파일 자료` : '등록 파일 자료 · DB 반영 여부 미확인'}</span><span>마지막 조회: {catalog.refreshedAt ? new Date(catalog.refreshedAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false }) : '확인 중'}</span>{databaseUpdatedAt && <span>DB 자료 갱신: {new Date(databaseUpdatedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false })}</span>}<button type="button" disabled={catalog.refreshing} onClick={catalog.refresh}>{catalog.refreshing ? '조회 중' : '지금 갱신'}</button></div>
    </header>
    <section className="achievement-summary" aria-label="등록 성과 요약">
      {[
        ['Hot 100 최고 1위 기록', `${new Set(charts.filter(item => item.chart === 'Billboard Hot 100' && item.peak_position === 1).map(item => item.song_id || item.title)).size}곡`, '곡별 최고 기록 · 원문 대조 필요'],
        ['곡·차트별 기록', `${charts.length}개`, `주간 관측 ${weeklyCount}건은 별도 집계`],
        ['수상·후보 이력', `${awards.length}건`, '개별 수상·후보만 · 기록 날짜순'],
        ['연결된 성과 근거', `${evidenceCount}건`, '곡별 요약·주간 관측·개별 후보'],
      ].map(([label, value, note]) => <article key={label}><span>{label}</span><strong>{loading ? '—' : value}</strong><small>{note}</small></article>)}
    </section>
    {catalog.stale && <p className="achievement-warning" role="alert">갱신에 실패해 마지막으로 조회한 자료를 유지하고 있습니다. 잠시 후 다시 갱신해 주세요.</p>}
    <div className="achievement-insight">✦ <strong>최신 등록 기록</strong><span>{charts[0] ? `${charts[0].title} · ${charts[0].chart} · 기준일 ${achievementDate(charts[0]) || '미등록'}` : '자료를 확인하고 있습니다.'} · 확보된 자료의 최신순이며 오늘의 실시간 차트와 다를 수 있습니다.</span>{charts[0] && <a href={evidenceLink(charts[0].latest_evidence_id || charts[0].id)}>근거 확인 →</a>}</div>
    <section className="achievement-intro achievement-highlights" aria-label="대표 성과 기록">
      <article className="achievement-highlight"><header><span className="achievement-icon"><Icon type="chart" /></span><div><h2>차트 기록</h2><p>대표곡의 실제 주간 순위 추이</p></div></header>
        <section className="achievement-chart-filters" aria-label="차트 국가·기간 필터">
          <label>국가·지역<select aria-label="차트 국가·지역" value={chartFilters.region} onChange={event => changeChartFilter('region', event.target.value)}><option value="">전체 국가·지역</option>{regions.map(region => <option key={region} value={region}>{region}</option>)}</select></label>
          <label>시작일<input type="date" aria-label="차트 시작일" value={chartFilters.from} onChange={event => changeChartFilter('from', event.target.value)} /></label>
          <label>종료일<input type="date" aria-label="차트 종료일" value={chartFilters.to} onChange={event => changeChartFilter('to', event.target.value)} /></label>
          <button type="button" onClick={() => setChartFilters({ region: '', from: '', to: '' })}>차트 필터 초기화</button>
          <p className="achievement-chart-filter-note">국가·기간은 대표 그래프와 아래 차트 기록에 적용됩니다. 기간은 주간 관측일 기준이며 시작일·종료일을 포함합니다. 수상·후보와 전체 요약은 별도입니다.</p>
          <p role="status">조건에 맞는 곡·차트 {filteredCharts.length}개 / 전체 {charts.length}개</p>
          {invalidPeriod && <p className="achievement-warning" role="alert">종료일을 시작일 이후로 설정해 주세요.</p>}
        </section>
        <div className="achievement-song-tabs" role="group" aria-label="대표 차트 곡 선택">{chartChoices.map(item => <button key={item.id} type="button" aria-pressed={featuredChart?.id === item.id} onClick={() => setChartId(item.id)}>{item.title} · {item.chart}</button>)}</div>
        <select aria-label="전체 곡·차트 선택" value={featuredChart?.id || ''} onChange={event => setChartId(event.target.value)}><option value="" disabled>곡·차트 선택</option>{filteredCharts.map(item => <option key={item.id} value={item.id}>{item.title} · {item.chart} · {achievementDate(item) || '날짜 미등록'}</option>)}</select>
        {featuredChart ? <><div className="achievement-feature-title"><RecordArtwork item={featuredChart} /><div><h3>{featuredChart.title}</h3><p>{featuredChart.chart} · 기준일 {achievementDate(featuredChart) || '미등록'}{featuredChart.latest_rank != null && ` · 최근 관측 ${featuredChart.latest_rank}위`}</p><p>등록 최고 {featuredChart.peak_position ?? '—'}위 · 누적 진입 {featuredChart.weeks_on_chart ?? '—'}주</p></div></div>{featuredChart.chart_history ? <ChartHistory key={`${featuredChart.id}|${chartFilters.from}|${chartFilters.to}`} item={featuredChart} expanded /> : <div className="achievement-history-pending"><p>이 곡의 주간 순위 추이는 아직 연결되지 않았습니다.</p><p>최고 순위·진입 주수는 등록 자료 기준이며 원문 대조가 필요합니다.</p><a className="achievement-source" href={evidenceLink(featuredChart.id)}>등록 기록·출처 확인 →</a></div>}</> : <p>{loading ? '차트 기록을 불러오는 중입니다.' : (hasChartFilters ? '선택한 국가·기간에 맞는 차트 자료가 없습니다. 필터를 변경하거나 초기화해 주세요.' : '주간 순위 자료가 등록되지 않았습니다.')}</p>}
        <button className="achievement-button" type="button" onClick={() => showRecords('chart')}>차트 기록 전체 보기 →</button>
      </article>
      <article className="achievement-highlight award"><header><span className="achievement-icon"><Icon type="award" /></span><div><h2>수상·후보 이력</h2><p>실제 시상식 날짜·연도 최신순</p></div></header>
        {featuredAwards.map(item => <div className="achievement-award-feature" key={item.id}><RecordArtwork item={item} /><div><span className="achievement-status pending">{achievementDate(item) || '날짜 미등록'} · {awardLabel(item)}</span><h3>{item.title}</h3><p>{item.award_category || item.record_type || item.category}</p><a className="achievement-source" href={evidenceLink(item.id)}>근거 {item.id} →</a></div></div>)}
        {!featuredAwards.length && <p>{loading ? '수상·후보 기록을 불러오는 중입니다.' : '대표 기록이 등록되지 않았습니다.'}</p>}
        <p className="achievement-highlight-note">등록된 개별 수상·후보 기준 · 연도만 있는 기록의 월·일은 추정하지 않습니다.</p>{awards.length > 4 && <button type="button" className="achievement-button" onClick={() => showRecords('award')}>수상·후보 전체 {awards.length}건 →</button>}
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
        <p className="achievement-count" role="status">{loading ? '자료를 불러오는 중입니다.' : `곡·차트 요약 및 개별 수상·후보 ${records.length}건 · 표시 ${filtered.length}건 · 기록 날짜 최신순`}</p>
        {partial && <p className="achievement-warning" role="alert">일부 자료를 불러오지 못했습니다. 현재 표시된 목록은 전체가 아닐 수 있습니다. 새로고침 후 다시 확인해 주세요.</p>}
        <ul className="achievement-list">{visibleRecords.map(item => <AchievementCard key={`${item.id}|${chartFilters.from}|${chartFilters.to}`} item={item} />)}</ul>
        {!loading && !filtered.length && <p className="achievement-empty">{records.length ? '조건에 맞는 성과 기록이 없습니다. 검색어 또는 필터를 변경해 주세요.' : '표시할 성과 자료가 없습니다.'}</p>}
        {filtered.length > pageSize && <nav className="achievement-pagination" aria-label="성과 기록 페이지">
          <button type="button" disabled={currentPage === 1} onClick={() => { setCurrentPage(page => page - 1); document.getElementById('achievement-records')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>‹ 이전</button>
          <span aria-live="polite">{currentPage} / {pageCount} 페이지 · {filtered.length}건</span>
          <button type="button" disabled={currentPage === pageCount} onClick={() => { setCurrentPage(page => page + 1); document.getElementById('achievement-records')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }}>다음 ›</button>
        </nav>}
        <p className="achievement-footnote">주간 관측은 곡·차트별 그래프에 모았습니다. ‘최근 관측 순위’와 ‘최고 순위·누적 진입 주수’는 서로 다른 지표입니다. 날짜 없는 기록은 뒤에 표시하며 연도 미등록 필터에서 확인할 수 있습니다.</p>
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
    <div className="achievement-card-title"><span className={`achievement-type ${isChart ? '' : 'award'}`}>{isChart ? '차트' : awardLabel(item)}</span><h3>{item.title}</h3><p>{item.chart || item.award_category || item.record_type || item.category}</p><p className="muted">기록 기준: {achievementDate(item) || '날짜 미등록'}{item.latest_rank != null && ` · 최근 관측 ${item.latest_rank}위`}</p></div>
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
  useEffect(() => setSelected(index => Math.min(index, positions.length - 1)), [positions.length]);
  const upper = Math.ceil(Math.max(...positions) / 10) * 10;
  const chartDate = index => chartObservationDate(history, index);
  const stamp = index => Date.parse(chartDate(index));
  const x = index => 40 + (stamp(index) - stamp(0)) / (stamp(positions.length - 1) - stamp(0) || 1) * 440;
  const y = position => 20 + (position - 1) / (upper - 1 || 1) * 100;
  const segments = positions.reduce((groups, rank, index) => {
    if (!index || stamp(index) - stamp(index - 1) !== 7 * 86400000) groups.push([]);
    groups.at(-1).push(`${x(index)},${y(rank)}`);
    return groups;
  }, []);
  return <div className="achievement-chart-history">
    <p className="achievement-chart-period">주간 순위 출처: {item.chart_history_data_source === 'database' ? '공동 DB 자료' : item.chart_history_data_source === 'mixed' ? '공동 DB·등록 파일 자료' : '등록 파일 자료'} · 원문 대조 필요</p>
    <p className="achievement-chart-period">{history.start_date} ~ {history.end_date} · 확보한 주간 관측 {positions.length}개 · 1위가 위쪽{segments.length > 1 ? ' · 누락 주차는 선을 연결하지 않습니다' : ''}</p>
    <svg viewBox="0 0 500 145" role="img" aria-label={`${item.title} 실제 주간 순위 추이. 최고 ${Math.min(...positions)}위, 관측 ${positions.length}개. 아래 주차 선택으로 개별 순위를 확인할 수 있습니다.`}>
      {[1, upper].map(rank => <g key={rank}><line x1="40" x2="480" y1={y(rank)} y2={y(rank)} stroke="#e3d9ed" /><text x="3" y={y(rank) + 4} fill="#776287" fontSize="11">{rank}위</text></g>)}
      {segments.map((points, index) => <polyline key={index} points={points.join(' ')} fill="none" stroke="#8350ac" strokeWidth="3" strokeLinejoin="round" />)}
      {positions.map((rank, index) => <circle key={index} cx={x(index)} cy={y(rank)} r={index === selected ? 5 : 2} fill={index === selected ? '#15868b' : '#8350ac'}><title>{chartDate(index)}: {rank}위</title></circle>)}
      <text x="40" y="141" fill="#776287" fontSize="10">자료 시작</text><text x="440" y="141" fill="#776287" fontSize="10">{positions.length}개 관측</text>
    </svg>
    <label className="achievement-week-select">{chartDate(selected)} · {selected + 1}번째 관측 · <strong>{positions[selected]}위</strong><input type="range" aria-label={`${item.title} 주간 차트 주차 선택`} min="0" max={positions.length - 1} value={selected} onChange={event => setSelected(Number(event.target.value))} /></label>
    <a className="achievement-source achievement-selected-evidence" href={evidenceLink(history.evidence_ids?.[selected] || item.id)}>{chartDate(selected)} 선택 주차 근거 →</a>
    <a className="achievement-source" href={externalSourceURL(history.source_url)} target="_blank" rel="noopener noreferrer">{history.source} · 차트 출처 ↗</a>
    <details className="achievement-week-table" open={expanded}><summary>주간 순위 전체 보기 ({positions.length}개 관측)</summary><div><table><caption>{item.title} · {item.chart}</caption><thead><tr><th scope="col">차트 기준일</th><th scope="col">관측</th><th scope="col">순위</th><th scope="col">전주 대비</th><th scope="col">근거</th></tr></thead><tbody>{positions.map((rank, index) => <tr key={index}><td>{chartDate(index)}</td><td>{index + 1}</td><td>{rank}위</td><td>{index === 0 ? '—' : stamp(index) - stamp(index - 1) !== 7 * 86400000 ? '주간 공백' : positions[index - 1] === rank ? '—' : `${positions[index - 1] > rank ? '▲' : '▼'} ${Math.abs(positions[index - 1] - rank)}`}</td><td><a href={evidenceLink(history.evidence_ids?.[index] || item.id)}>보기 →</a></td></tr>)}</tbody></table></div></details>
  </div>;
}
