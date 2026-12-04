import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { pages, suggestions, topics } from './content.js';
import { ProofRecord, SearchResult, useApi } from './research.jsx';
import { ActivityRecords, hasTopicEvidence } from './activities.jsx';
import { OfficialVideos } from './videos.jsx';
import { MusicLibrary } from './music.jsx';
import { CollectedSearch } from './collected-search.jsx';
import { TeamCatalog } from './team-catalog.jsx';
import { Galaxy, GalaxyResults } from './galaxy-explorer.jsx';
import { searchEvidence, topicEvidence } from './topic-data.js';
import { RadarCandidates } from './radar.jsx';
import { RightRail } from './right-rail.jsx';
import { HomeLeftRail, filterHomeEvidence } from './home-left-rail.jsx';
import { TodayArchive } from './today-archive.jsx';
import { HomeConstellation, SourceDirectory } from './home-lower.jsx';
import { EraWindowButton, EraWindowProvider } from './era-window.jsx';
import { MusicArchiveProvider } from './music-archive.jsx';
import { NewsProvider, LatestNews, NewsCollectionStatus } from './news.jsx';
import './styles.css';
import './right-rail.css';
import './galaxy-explorer.css';
import './today-archive.css';
import './home-left-rail.css';

const historyKey = 'bts-trio:search-history';
const searchScope = '기존 그래미·행사 자료와 새로 수집한 기사·영상·음악 자료를 각각 검색합니다.';
const route = (page, question = '') => '#' + page + (question ? '?' + new URLSearchParams({ q: question }) : '');

function readRoute() {
  const [name, query] = location.hash.slice(1).split('?');
  return { page: Object.hasOwn(pages, name) ? name : 'home', question: new URLSearchParams(query).get('q') ?? '' };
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

function NavigationMenu({ label, children, className = '', accessibleLabel }) {
  return <details className={`project-menu ${className}`} name="header-navigation" onKeyDown={event => {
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

function TopNavigation({ page, onHome }) {
  const navigationLink = (id, label = pages[id].label) => <a key={id} href={route(id)} aria-current={page === id ? 'page' : undefined}>
    <TopicIcon id={id} />{label}
  </a>;

  return <header className="top-bar">
    <a className="brand" href="#home" onClick={onHome} aria-label="BTS RAG Data Galaxy 홈" aria-current={page === 'home' ? 'page' : undefined}>
      <Mark /><b>BTS RAG Data Galaxy</b>
    </a>
    <nav aria-label="주 메뉴">
      <div className="nav-group">
        {navigationLink('search')}
        <NavigationMenu className="galaxy-menu" label={<>데이터 갤럭시 <span aria-hidden="true">▾</span></>}>
          {topics.map(topic => navigationLink(topic.id))}
          {navigationLink('galaxy', '전체 주제 보기')}
        </NavigationMenu>
        {['radar', 'archive', 'reports'].map(id => navigationLink(id))}
        <EraWindowButton albumId="hwayangyeonhwa-pt2" />
      </div>
      <NavigationMenu label={<span aria-hidden="true">☰</span>} accessibleLabel="프로젝트 메뉴">
        {['about', 'sources', 'settings'].map(id => navigationLink(id))}
      </NavigationMenu>
    </nav>
  </header>;
}

function SearchForm({ question = '', onSearch, history = [], onRemoveHistory }) {
  const [value, setValue] = useState(question);
  const [showHistory, setShowHistory] = useState(false);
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
    if (value.trim()) { setShowHistory(false); onSearch(value.trim()); }
  }}>
    <span className="spark" aria-hidden="true">✦</span>
    <input ref={input} aria-label="BTS에 대해 질문하기" value={value} onChange={event => setValue(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault(); }}
      onFocus={() => setShowHistory(true)} onClick={() => setShowHistory(true)}
      placeholder="BTS에 대해 궁금한 내용을 질문하세요." required maxLength={300} />
    <button type="submit" aria-label="검색"><span className="magnifier" aria-hidden="true" /></button>
  </form>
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
  const evidence = useApi('/api/evidence');
  const records = useMemo(() => searchEvidence(filterHomeEvidence(evidence.data ?? [], scope), question),
    [evidence.data, question, scope]);
  const selectedRecords = selectedTopic === 'all' ? records : topicEvidence(records, selectedTopic);
  const relatedCount = topics.filter(topic => topicEvidence(records, topic.id).length > 0).length;
  const exploring = Boolean(question) || browseOpen || scope !== 'all';
  const selectedLabel = topics.find(topic => topic.id === selectedTopic)?.label;
  const proofResult = !exploring ? undefined : evidence.status === 'ready'
    ? { status: 'ready', data: { evidence: selectedRecords } } : evidence;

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
          <p role="status">{evidence.status === 'ready' ? <>{question ? '관련' : '등록'} 자료 <b>{records.length}건</b> · {question ? '관련' : '연결'} 주제 <b>{relatedCount}개</b></>
            : evidence.status === 'loading' ? '등록 자료를 확인하고 있습니다.' : '자료를 불러오지 못했습니다.'}</p>
          <div><button type="button" onClick={showResults}>결과 보기 ↓</button>
            <button type="button" onClick={resetSearch}>초기화</button></div>
        </div>}
      </div>
      <Galaxy motionPaused={motionPaused} toggleMotion={() => setMotionPaused(paused => !paused)} records={records}
        result={evidence} question={question} selectedTopic={selectedTopic} onSelect={selectTopic} onReset={resetSearch} exploring={exploring} />
      <p className="galaxy-guide">{exploring ? (question ? '빛나는 행성을 선택하면 아래에서 해당 항목의 결과를 볼 수 있어요.'
        : '행성을 선택하면 아래에서 해당 항목의 전체 자료를 볼 수 있어요.')
        : '행성 위에 마우스를 올려 미리 보고, 선택해서 자료를 탐색하세요.'}</p>
      {!exploring && <button className="archive-jump" type="button" onClick={() => {
        const heading = document.getElementById('today-archive-heading');
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }}>오늘의 아카이브 ↓</button>}
      {question && <CollectedSearch key={question} question={question} />}
      {question && <TeamCatalog section="all" question={question} />}
      {exploring && <GalaxyResults records={records} result={evidence} question={question}
        selectedTopic={selectedTopic} onSelect={selectTopic} />}
    </div>
    <HomeLeftRail result={evidence} scope={scope} onScopeChange={setScope} />
    <RightRail question={question ? question + (selectedLabel ? ` · ${selectedLabel}` : '') : selectedLabel ?? '전체 자료'}
      result={proofResult} sourceLabel="탐색 자료의 출처" />
    <TodayArchive result={evidence} />
    <HomeConstellation result={evidence} />
  </main>;
}

function Research({ page, question, history, onSearch, clearHistory }) {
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

  return <main id="main" className="research">
    <header className="research-hero">
      <nav aria-label="현재 위치"><a href="#home">홈</a><span aria-hidden="true"> / </span>{title}</nav>
      {page === 'timeline' ? <div className="timeline-heading">
        <span className="preview-icon" aria-hidden="true"><TopicIcon id={page} /></span>
        <h1>{title}</h1>
      </div> : <>
        <span className="preview-icon" aria-hidden="true"><TopicIcon id={page} /></span>
        <h1>{title}</h1>
      </>}
      <p>{info.description}</p>
    </header>
    {page === 'search' && <>
      <p className="muted search-scope">{searchScope}</p>
      <SearchForm key={question} question={question} onSearch={onSearch} />
    </>}
    {page === 'sources' ? <><SourceDirectory result={evidence} /><TeamCatalog section="sources" /></> : <div className={page === 'timeline' ? 'research-grid timeline-layout' : 'research-grid'}>
      <section className="panel research-content">
        <h2>{page === 'search' ? '검색 결과' : page === 'radar' ? (question ? '후보 상세' : '탐사 후보') : page === 'settings' ? '검색 기록 관리' : page === 'history' ? '저장한 질문' : page === 'about' ? '현재 이용 범위' : '자료 탐색'}</h2>
        {page === 'content' && <OfficialVideos />}
        {page === 'music' && <MusicLibrary />}
        {page === 'music' && <TeamCatalog section="music" />}
        {page === 'achievements' && <TeamCatalog section="achievements" />}
        {page === 'timeline' && <TeamCatalog section="activities" />}
        {page === 'search' && question && <TeamCatalog section="all" question={question} />}
        {page === 'search' && question && <CollectedSearch key={question} question={question} />}
        {page === 'press' || page === 'issues' ? <LatestNews updates={isUpdates} />
          : page === 'search' && question ? <SearchResult question={question} result={searchResult} />
          : page === 'radar' ? <RadarCandidates candidateId={question} />
          : page === 'music' && !(evidence.status === 'ready' && topicEvidence(evidence.data, 'music').length) ? null
          : hasRecords ? <ActivityRecords key={page} page={page} result={evidence} />
          : page === 'proof' && question ? <ProofRecord key={question} id={question} />
          : page === 'galaxy' ? <ul className="topic-list">{topics.map(topic => <li key={topic.id}>
          <a href={route(topic.id)}><strong><TopicIcon id={topic.id} />　{topic.label}</strong><span>{topic.description}</span></a>
        </li>)}</ul>
          : page === 'history' ? <HistoryList history={history} onSearch={onSearch} />
          : page === 'settings' ? <div className="empty"><p>{history.length ? '저장된 질문 ' + history.length + '개' : '저장된 질문이 없습니다.'}</p>
            <button type="button" className="action" disabled={!history.length} onClick={clearHistory}>검색 기록 지우기</button></div>
          : <div className="empty">
            <p className="muted">{empty[page] ?? '데이터 연동 후 확인된 자료를 표시합니다.'}</p></div>}
      </section>
      {page === 'search' ? <RightRail question={question} result={question ? searchResult : undefined} />
      : page !== 'radar' && page !== 'timeline' && <aside className="panel research-content">
        <h2>출처와 근거</h2><p className="muted">검색 결과에서 근거 ID를 선택하면 Proof Lab에서 출처와 원문 링크를 확인할 수 있습니다.</p>
        {page === 'proof' ? <a className="action" href="#sources">데이터 &amp; 출처 →</a> : <a className="action" href="#proof">Proof Lab 열기 →</a>}
      </aside>}
    </div>}
  </main>;
}

function App() {
  const [{ page, question }, setRoute] = useState(readRoute);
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
      : <Research page={page} question={question} history={history} onSearch={search} clearHistory={() => setHistory([])} />}
    <NewsCollectionStatus />
  </div>;
}

createRoot(document.getElementById('root')).render(<NewsProvider><MusicArchiveProvider><EraWindowProvider><App /></EraWindowProvider></MusicArchiveProvider></NewsProvider>);
