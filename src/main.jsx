import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { pages, suggestions, topics } from './content.js';
import { useApi } from './research.jsx';
import { ProofPage } from './proof-page.jsx';
import { ActivityRecords, hasTopicEvidence } from './activities.jsx';
import { OfficialVideos } from './videos.jsx';
import { MusicLibrary, MusicPage } from './music.jsx';
import { UnifiedSearch } from './unified-search.jsx';
import { SavedSearchRecord } from './saved-search-record.jsx';
import { BrowserSearchRecords } from './browser-search-records.jsx';
import { TeamCatalog } from './team-catalog.jsx';
import { AchievementsPage } from './achievements.jsx';
import { ImpactPage } from './impact.jsx';
import { TimelinePage } from './timeline.jsx';
import { Galaxy, GalaxyResults } from './galaxy-explorer.jsx';
import { topicEvidence } from './topic-data.js';
import { RadarCandidates } from './radar.jsx';
import { MemberProfiles } from './members.jsx';
import { RightRail } from './right-rail.jsx';
import { HomeLeftRail, filterHomeEvidence } from './home-left-rail.jsx';
import { TodayArchive } from './today-archive.jsx';
import { HomeConstellation, SourceDirectory } from './home-lower.jsx';
import { EraWindowProvider } from './era-window.jsx';
import { MusicArchiveProvider } from './music-archive.jsx';
import { TaeWebsiteData } from './tae-website-data.jsx';
import { NewsProvider, LatestNews, NewsCollectionStatus } from './news.jsx';
import './styles.css';
import './right-rail.css';
import './galaxy-explorer.css';
import './today-archive.css';
import './home-left-rail.css';
import './navigation.css';
import { ArchivePage, ReportsPage } from './archive-pages.jsx';
import { pageDestination } from './archive-data.js';

const historyKey = 'bts-trio:search-history';
const searchScope = '홈과 같은 전체 자료에서 검색하고, 결과와 근거를 함께 확인합니다.';
const route = (page, question = '') => '#' + pageDestination(page) + (question ? '?' + new URLSearchParams({ q: question }) : '');

function readRoute() {
  const [name, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query);
  return { page: Object.hasOwn(pages, name) ? pageDestination(name) : 'home', question: params.get('q') ?? '', section: params.get('tab') ?? '' };
}

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter(item => typeof item === 'string').slice(0, 20) : [];
  } catch {
    return [];
  }
}

function Mark() {
  return <span className="mark" aria-hidden="true"><i /><i /></span>;
}

function TopicIcon({ id }) {
  if (id === 'timeline') return <span className="calendar-icon" aria-hidden="true" />;
  if (id === 'impact') return <span className="globe-icon" aria-hidden="true" />;
  return <span aria-hidden="true">{pages[id].icon}</span>;
}

function NavigationMenu({ label, children, className = '', accessibleLabel, active = false }) {
  const menu = useRef(null);
  useEffect(() => {
    const close = event => {
      if (menu.current && !menu.current.contains(event.target)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, []);
  return <details ref={menu} className={`project-menu ${className}`} data-active={active || undefined} name="header-navigation" onKeyDown={event => {
    if (event.key === 'Escape' && event.currentTarget.open) {
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary').focus();
    }
  }}>
    <summary aria-label={accessibleLabel}>{label}</summary>
    <div className="nav-group project-links" onClick={event => {
      if (event.target.closest('a')) event.currentTarget.parentElement.open = false;
    }}>{children}</div>
  </details>;
}

const galaxyNavigation = [
  ['achievements', '주요성과'], ['impact', '글로벌영향력'], ['timeline', '활동타임라인'],
  ['music', '앨범·음악'], ['members', '멤버정보'], ['content', '활동콘텐츠'],
];

function NavigationIcon({ id }) {
  const paths = {
    search: <><circle cx="10" cy="10" r="6.5" /><path d="m15 15 5 5" /></>,
    radar: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3m-10-10v8l5-5" /></>,
    galaxy: <><circle cx="12" cy="12" r="7" /><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-25 12 12)" /></>,
    archive: <path d="M3 6h6l2 2h10v12H3zM3 6V4h6l2 2" />,
    reports: <><path d="M4 20V13h3v7zm7 0V8h3v12zm7 0V3h3v17z" /></>,
    achievements: <><path d="M8 3h8v6a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 13v6m-4 2h8m-6-2h4" /></>,
    impact: <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18M5 6h14M5 18h14" /></>,
    timeline: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6m10-6v6M3 10h18M7 14h2m3 0h2m3 0h1M7 18h2m3 0h2" /></>,
    music: <><path d="M9 17V5l11-2v12M9 8l11-2" /><ellipse cx="6" cy="18" rx="3" ry="2" /><ellipse cx="17" cy="16" rx="3" ry="2" /></>,
    members: <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3zm14-17a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5v3" /></>,
    content: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="m10 9 6 3-6 3z" /></>,
  };
  if (!paths[id]) return <TopicIcon id={id} />;
  return <svg className="navigation-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[id]}</svg>;
}

function TopNavigation({ page, onHome }) {
  const navigationLink = (id, label = pages[id].label) => <a key={id} href={route(id)} aria-current={page === pageDestination(id) ? 'page' : undefined}>
    <NavigationIcon id={id} /><span className="navigation-label">{label}</span>
  </a>;

  return <header className="top-bar">
    <a className="brand" href="#home" onClick={onHome} aria-label="BTS RAG Data Galaxy 홈" aria-current={page === 'home' ? 'page' : undefined}>
      <Mark /><b>BTS RAG Data Galaxy</b>
    </a>
    <nav aria-label="주 메뉴">
      <div className="nav-group primary-navigation">
        {navigationLink('search', 'AI 검색')}
        {navigationLink('radar', 'AI 탐사 레이더')}
        <NavigationMenu className="galaxy-menu" active={page === 'galaxy' || galaxyNavigation.some(([id]) => page === id)} label={<><NavigationIcon id="galaxy" />데이터 갤럭시 <span className="navigation-chevron" aria-hidden="true">▾</span></>}>
          {galaxyNavigation.map(([id, label]) => navigationLink(id, label))}
        </NavigationMenu>
        {navigationLink('archive', '아카이브')}
        {navigationLink('reports', '보도·분석 리포트')}
      </div>
      <NavigationMenu label={<span aria-hidden="true">☰</span>} accessibleLabel="프로젝트 메뉴">
        {['about', 'proof', 'sources', 'settings'].map(id => navigationLink(id))}
      </NavigationMenu>
    </nav>
  </header>;
}

function SearchForm({ question = '', onSearch, history = [], onRemoveHistory }) {
  const [value, setValue] = useState(question);
  const [showHistory, setShowHistory] = useState(false);
  const [validation, setValidation] = useState('');
  const input = useRef(null);
  const historyOpen = showHistory && !value.trim() && history.length > 0;
  useEffect(() => setValue(question), [question]);

  return <div className="search-entry" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setShowHistory(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && historyOpen) {
      input.current.focus();
      setShowHistory(false);
    }
  }}>
  <form className="search-form" role="search" onSubmit={event => {
    event.preventDefault();
    if (value.trim()) { setValidation(''); setShowHistory(false); onSearch(value.trim()); }
    else setValidation('검색어를 입력해 주세요.');
  }}>
    <span className="spark" aria-hidden="true">✦</span>
    <input ref={input} aria-label="BTS에 대해 질문하기" aria-invalid={Boolean(validation)} value={value} onChange={event => { setValue(event.target.value); setValidation(''); }}
      onKeyDown={event => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault(); }}
      onFocus={() => setShowHistory(true)} onClick={() => setShowHistory(true)}
      placeholder="BTS에 대해 궁금한 내용을 질문하세요." required maxLength={300} />
    <button type="submit" aria-label="검색"><span className="magnifier" aria-hidden="true" /></button>
  </form>
  {validation && <p role="status" className="muted">{validation}</p>}
  {historyOpen && <section className="panel search-history" aria-label="최근 검색어">
    <h2>최근 검색어</h2>
    <ul>
      {history.slice(0, 3).map(item => <li key={item}>
        <button type="button" className="history-query" onClick={() => onSearch(item)}>{item}</button>
        <button type="button" className="history-remove" aria-label={`${item} 검색 기록 삭제`} onClick={() => {
          input.current.focus();
          onRemoveHistory(item);
        }}>×</button>
      </li>)}
    </ul>
    <a href="#history">전체 기록 보기 →</a>
  </section>}
  </div>;
}

function HistoryList({ history, onSearch }) {
  if (!history.length) return <p className="muted empty">아직 검색 기록이 없습니다.</p>;
  return <ul className="history-list">{history.map(question => <li key={question}>
    <button type="button" onClick={() => onSearch(question)}><span aria-hidden="true">◷</span><span>{question}</span><span aria-hidden="true">›</span></button>
  </li>)}</ul>;
}

function Home({ question = '', history, onSearch, onRemoveHistory }) {
  const [motionPaused, setMotionPaused] = useState(false);
  const [scope, setScope] = useState('all');
  const [selectedTopic, setSelectedTopic] = useState('all');
  const [browseOpen, setBrowseOpen] = useState(false);
  const [searchResetVersion, setSearchResetVersion] = useState(0);
  const keepLayoutOnReset = useRef(false);
  const evidence = useApi('/api/search/catalog');
  const searchResult = useApi(question ? '/api/search' : null, question);
  const activeResult = question ? searchResult : evidence;
  const available = question ? searchResult.data?.evidence : evidence.data;
  const registeredResult = evidence.status === 'ready'
    ? {...evidence, data:evidence.data.filter(row => row.dataset === '등록 근거')} : evidence;
  const records = useMemo(() => filterHomeEvidence(available ?? [], scope), [available, scope]);
  const selectedRecords = selectedTopic === 'all' ? records : topicEvidence(records, selectedTopic);
  const relatedCount = topics.filter(topic => topicEvidence(selectedRecords, topic.id).length > 0).length;
  const exploring = Boolean(question) || browseOpen || scope !== 'all';
  const selectedLabel = topics.find(topic => topic.id === selectedTopic)?.label;
  const proofResult = !exploring ? undefined : activeResult.status === 'ready'
    ? { status: 'ready', data: { evidence: selectedRecords } } : activeResult;

  useEffect(() => {
    setSelectedTopic('all');
    if (keepLayoutOnReset.current) { keepLayoutOnReset.current = false; return; }
    setBrowseOpen(false);
  }, [question]);

  function selectTopic(id) { setSelectedTopic(id); setBrowseOpen(true); }
  function searchHome(value) { setSelectedTopic('all'); setBrowseOpen(false); onSearch(value); }
  function resetSearch() {
    setScope('all');
    keepLayoutOnReset.current = Boolean(question);
    setSelectedTopic('all');
    setBrowseOpen(exploring);
    setSearchResetVersion(version => version + 1);
    onSearch('', { preserveView: true });
  }
  function showResults() {
    const title = document.getElementById('galaxy-results-title');
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  return <main className="home" id="main" data-motion-paused={motionPaused} data-exploring={exploring}>
    <div className="center">
      <header className="hero">
        <div className="art hero-art" aria-hidden="true" />
        <div className="nebula hero-nebula" aria-hidden="true"><i /><i /></div>
        <div className="stars hero-stars" aria-hidden="true"><i /><i /><i /><i /><i /><i /><b className="meteor" /></div>
        <div className="hero-heading">
          <h1>BTS Data Galaxy</h1>
          <p>RAG 기반 BTS 지식 탐색 플랫폼</p>
        </div>
      </header>
      <div className="home-search">
        <SearchForm key={searchResetVersion} question={question} onSearch={searchHome} history={history} onRemoveHistory={onRemoveHistory} />
        <div className="suggestions">
          <strong><span className="spark" aria-hidden="true">✦</span> 추천 질문</strong>
          {suggestions.map(suggestion => <button type="button" key={suggestion} onClick={() => searchHome(suggestion)}>{suggestion}</button>)}
        </div>
        {exploring && <div className="galaxy-search-status">
          <p role="status">{activeResult.status === 'ready' ? <>{question ? '관련' : '등록'} 자료 <b>{selectedRecords.length}건</b> · {question ? '관련' : '연결'} 주제 <b>{relatedCount}개</b></>
            : activeResult.status === 'loading' ? '등록 자료를 확인하고 있습니다.' : '자료를 불러오지 못했습니다.'}</p>
          <div><button type="button" onClick={showResults}>결과 보기 ↓</button>
            <button type="button" onClick={resetSearch}>초기화</button></div>
        </div>}
      </div>
      <Galaxy motionPaused={motionPaused} toggleMotion={() => setMotionPaused(paused => !paused)} records={records}
        result={activeResult} question={question} selectedTopic={selectedTopic} onSelect={selectTopic} onReset={resetSearch} exploring={exploring} />
      <p className="galaxy-guide">{exploring ? (question ? '빛나는 행성을 선택하면 아래에서 해당 항목의 결과를 볼 수 있어요.'
        : '행성을 선택하면 아래에서 해당 항목의 전체 자료를 볼 수 있어요.')
        : '행성 위에 마우스를 올려 미리 보고, 선택해서 자료를 탐색하세요.'}</p>
      {!exploring && <button className="archive-jump" type="button" onClick={() => {
        const heading = document.getElementById('today-archive-heading');
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }}>오늘의 아카이브 ↓</button>}
      {question && <UnifiedSearch question={question} result={activeResult} records={selectedRecords} />}
      {exploring && !question && <GalaxyResults records={records} result={activeResult} question={question}
        selectedTopic={selectedTopic} onSelect={selectTopic} />}
    </div>
    <HomeLeftRail result={evidence} scope={scope} onScopeChange={setScope} />
    <RightRail question={question ? question + (selectedLabel ? ` · ${selectedLabel}` : '') : selectedLabel ?? '전체 자료'}
      result={proofResult} sourceLabel="검색 자료의 출처" />
    <TodayArchive result={registeredResult} />
    <HomeConstellation result={registeredResult} />
  </main>;
}

function Research({ page, question, section, history, onSearch, clearHistory }) {
  const info = pages[page];
  const hasRecords = hasTopicEvidence(page);
  const evidence = useApi(hasRecords || page === 'sources' ? '/api/evidence' : null);
  const searchResult = useApi(page === 'search' && question ? '/api/search' : null, question);
  const isUpdates = page === 'issues' && question === 'updates';
  const title = isUpdates ? '최근 업데이트' : info.label;
  const empty = {
    proof: '검색 결과에서 근거 ID를 선택하면 검증 기록을 확인할 수 있습니다.',
    issues: isUpdates ? '등록된 업데이트가 없습니다.' : '등록된 이슈가 없습니다.',
    search: '질문을 입력하면 답변과 연결된 근거가 여기에 표시됩니다.',
    about: '현재는 홈 화면, 주제별 탐색과 검색 기록을 이용할 수 있습니다.',
  };

  if (page === 'music') return <MusicPage>
    <TeamCatalog section="music" />
    {evidence.status === 'ready' && topicEvidence(evidence.data, 'music').length > 0
      && <ActivityRecords key={page} page={page} result={evidence} />}
  </MusicPage>;
  if (page === 'radar') return <RadarCandidates candidateId={question} />;
    if (page === 'members') return <MemberProfiles />;
  if (page === 'achievements') return <AchievementsPage />;
  if (page === 'impact') return <ImpactPage />;
  if (page === 'timeline') return <TimelinePage />;
  if (page === 'proof') return <ProofPage id={question} />;

  return <main id="main" className={`research${['archive', 'reports'].includes(page) ? ` detail-portal detail-${page}` : ''}`}>
    <header className="research-hero">
      <nav aria-label="현재 위치"><a href="#home">홈</a><span aria-hidden="true"> / </span>{title}</nav>
      {page === 'timeline' ? <div className="timeline-heading">
        <span className="preview-icon" aria-hidden="true"><TopicIcon id={page} /></span>
        <h1>{title}</h1>
      </div> : <>
        <span className="preview-icon" aria-hidden="true"><TopicIcon id={page} /></span>
        <h1>{title}</h1>
      </>}
      {['archive', 'reports'].includes(page) && <span className="detail-kicker">{page === 'archive' ? 'BTS ARCHIVE' : 'REPORT & ANALYSIS'}</span>}
      <p>{info.description}</p>
    </header>
    {page === 'search' && <>
      <p className="muted search-scope">{searchScope}</p>
      <SearchForm key={question} question={question} onSearch={onSearch} />
    </>}
    {page === 'sources' ? <><SourceDirectory result={evidence} /><TeamCatalog section="sources" /><TaeWebsiteData /></> : <div className={['archive', 'reports'].includes(page) ? 'research-grid archive-layout' : page === 'timeline' ? 'research-grid timeline-layout' : 'research-grid'}>
      <section className="panel research-content">
        <h2>{page === 'search' ? '검색 결과' : page === 'radar' ? (question ? '후보 상세' : '탐사 후보') : page === 'settings' ? '검색 기록 관리' : page === 'history' ? '저장한 질문' : page === 'about' ? '현재 이용 범위' : '자료 탐색'}</h2>
        {page === 'content' && <OfficialVideos />}
        {page === 'music' && <MusicLibrary />}
        {page === 'music' && <TeamCatalog section="music" />}
        {page === 'archive' ? <ArchivePage section={section} />
          : page === 'reports' ? <ReportsPage section={section} />
          : page === 'press' || page === 'issues' ? <LatestNews updates={isUpdates} />
          : page === 'search' && question ? <UnifiedSearch question={question} result={searchResult} />
          : page === 'radar' ? <RadarCandidates candidateId={question} />
          : page === 'members' ? <>
            <MemberProfiles />
            {evidence.status === 'ready' && topicEvidence(evidence.data, page).length > 0
              && <ActivityRecords key={page} page={page} result={evidence} />}
          </>
          : page === 'music' && !(evidence.status === 'ready' && topicEvidence(evidence.data, 'music').length) ? null
          : hasRecords ? <ActivityRecords key={page} page={page} result={evidence} />
          : page === 'galaxy' ? <ul className="topic-list">{topics.map(topic => <li key={topic.id}>
          <a href={route(topic.id)}><strong><TopicIcon id={topic.id} />　{topic.label}</strong><span>{topic.description}</span></a>
        </li>)}</ul>
          : page === 'history' ? <><HistoryList history={history} onSearch={onSearch} /><BrowserSearchRecords /><SavedSearchRecord /></>
          : page === 'settings' ? <div className="empty"><p>{history.length ? '저장된 질문 ' + history.length + '개' : '저장된 질문이 없습니다.'}</p>
            <button type="button" className="action" disabled={!history.length} onClick={clearHistory}>검색 기록 지우기</button></div>
          : <div className="empty">
            <p className="muted">{empty[page] ?? '데이터 연동 후 확인된 자료를 표시합니다.'}</p></div>}
        {page === 'timeline' && <TeamCatalog section="activities" />}
      </section>
      {page === 'search' ? <RightRail question={question} result={question ? searchResult : undefined} />
      : !['radar', 'timeline', 'archive', 'reports'].includes(page) && <aside className="panel research-content">
        <h2>출처와 근거</h2><p className="muted">검색 결과에서 근거 ID를 선택하면 Proof Lab에서 출처와 원문 링크를 확인할 수 있습니다.</p>
        {page === 'proof' ? <a className="action" href="#sources">데이터 &amp; 출처 →</a> : <a className="action" href="#proof">Proof Lab 열기 →</a>}
      </aside>}
    </div>}
  </main>;
}

function App() {
  const [{ page, question, section }, setRoute] = useState(readRoute);
  const [history, setHistory] = useState(readHistory);
  const [homeVersion, setHomeVersion] = useState(0);
  const firstRender = useRef(true);
  const preserveViewOnNavigate = useRef(false);

  useEffect(() => {
    const navigate = () => setRoute(readRoute());
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(historyKey, JSON.stringify(history));
    } catch {
      // Keep history available during this session when storage is blocked.
    }
  }, [history]);

  useEffect(() => {
    document.title = page === 'home' ? 'BTS TRIO | BTS Data Galaxy' : pages[page].label + ' | BTS TRIO';
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (preserveViewOnNavigate.current) {
      preserveViewOnNavigate.current = false;
      return;
    }
    const main = document.getElementById('main');
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page, question, homeVersion]);

  function search(value, { preserveView = false } = {}) {
    if (value.trim()) setHistory(previous => [value, ...previous.filter(item => item !== value)].slice(0, 20));
    const next = route(page === 'home' ? 'home' : 'search', value);
    if (location.hash !== next) {
      preserveViewOnNavigate.current = preserveView;
      location.hash = next;
    }
  }

  function goHome(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    preserveViewOnNavigate.current = false;
    setHomeVersion(version => version + 1);
    location.hash = route('home');
  }

  return <div className="shell">
    <a href="#main" className="skip" onClick={event => {
      event.preventDefault();
      const main = document.getElementById('main');
      main.tabIndex = -1;
      main.focus();
    }}>본문 바로가기</a>
    <TopNavigation page={page} onHome={goHome} />
    {page === 'home' ? <Home key={homeVersion} question={question} history={history} onSearch={search} onRemoveHistory={item => setHistory(previous => previous.filter(value => value !== item))} />
      : <Research page={page} question={question} section={section} history={history} onSearch={search} clearHistory={() => setHistory([])} />}
    <NewsCollectionStatus />
  </div>;
}

createRoot(document.getElementById('root')).render(<NewsProvider><MusicArchiveProvider><EraWindowProvider><App /></EraWindowProvider></MusicArchiveProvider></NewsProvider>);
