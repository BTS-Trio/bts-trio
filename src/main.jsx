import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { pages, suggestions, topics } from './content.js';
import { ProofRecord, SearchResult, useApi } from './research.jsx';
import { ActivityRecords, hasTopicEvidence } from './activities.jsx';
import { GalaxyParticles } from './galaxy-motion.jsx';
import { RadarCandidates } from './radar.jsx';
import './styles.css';

const historyKey = 'bts-trio:search-history';
const searchScope = '현재 연결된 자료에서 그래미 기록, 팝업 공지, 투어 일정을 검색할 수 있습니다.';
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

function TopNavigation({ page }) {
  const navigationLink = (id, label = pages[id].label) => <a key={id} href={route(id)} aria-current={page === id ? 'page' : undefined}>
    <TopicIcon id={id} />{label}
  </a>;

  return <header className="top-bar">
    <a className="brand" href="#home" aria-label="BTS RAG Data Galaxy 홈" aria-current={page === 'home' ? 'page' : undefined}>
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
    if (value.trim()) onSearch(value.trim());
  }}>
    <span className="spark" aria-hidden="true">✦</span>
    <input ref={input} aria-label="BTS에 대해 질문하기" value={value} onChange={event => setValue(event.target.value)}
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

function Galaxy({ motionPaused, toggleMotion }) {
  return <section className="galaxy" aria-label="BTS 행성과 일곱 데이터 노드">
    <div className="art galaxy-art" aria-hidden="true" />
    <div className="galaxy-motion" aria-hidden="true">
      <div className="nebula"><i /><i /></div>
      <GalaxyParticles paused={motionPaused} />
      <i className="planet-halo" />
      <div className="stars nearby-stars"><i /><i /><i /><i /><i /><i /><i /></div>
    </div>
    <a className="planet" href={route('galaxy')} aria-label="BTS 행성 · 데이터 갤럭시" />
    {topics.map((topic, index) => <div className="planet-float" key={topic.id} style={{
      '--x': topic.x + '%', '--y': topic.y + '%', '--size': topic.w + '%',
      '--delay': -(index + 1.2) + 's', '--period': (7 + index * .55) + 's',
    }}>

      <a className="planet" href={route(topic.id)} aria-label={topic.label}>
        <span className="planet-surface" aria-hidden="true" />
      </a>
    </div>)}
    <button type="button" className="motion-toggle" aria-label="갤럭시 움직임 일시정지"
      aria-pressed={motionPaused} onClick={toggleMotion}>
      <span aria-hidden="true">{motionPaused ? "▷" : "Ⅱ"}</span> 움직임 {motionPaused ? "재생" : "멈춤"}
    </button>
  </section>;
}

function HistoryList({ history, onSearch }) {
  if (!history.length) return <p className="muted empty">아직 검색 기록이 없습니다.</p>;
  return <ul className="history-list">{history.map(question => <li key={question}>
    <button type="button" onClick={() => onSearch(question)}><span aria-hidden="true">◷</span><span>{question}</span><span aria-hidden="true">›</span></button>
  </li>)}</ul>;
}

function Arrow() {
  return <span className="arrow" aria-hidden="true">→</span>;
}

function RightRail() {
  const [issueTab, setIssueTab] = useState('issues');
  return <aside className="rail" aria-label="근거 검증과 소식">
    <a className="panel feature" href="#proof">
      <span className="feature-art shield" aria-hidden="true">✓</span>
      <span><strong>근거 검증 (Proof Lab)</strong><small>답변의 출처와 원문을 확인하세요.</small></span>
      <Arrow />
    </a>
    <section className="panel issue">
      <header aria-label="이슈 보기">
        <button type="button" aria-pressed={issueTab === 'issues'} onClick={() => setIssueTab('issues')}>주요 이슈</button>
        <button type="button" aria-pressed={issueTab === 'updates'} onClick={() => setIssueTab('updates')}>최근 업데이트</button>
      </header>
      <div className="art concert-art" aria-hidden="true" />
      <a className="issue-link" href={route('issues', issueTab === 'updates' ? 'updates' : '')}>
        <span><strong>{issueTab === 'issues' ? '검증된 이슈 준비 중' : '등록된 업데이트 없음'}</strong>
          <small>{issueTab === 'issues' ? '자료 연결 후 확인된 이슈를 표시합니다.' : '등록된 자료의 업데이트가 여기에 표시됩니다.'}</small></span>
        <Arrow />
      </a>
    </section>
  </aside>;
}

function Home({ history, onSearch, onRemoveHistory }) {
  const [motionPaused, setMotionPaused] = useState(false);
  return <main className="home" id="main" data-motion-paused={motionPaused}>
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
        <SearchForm onSearch={onSearch} history={history} onRemoveHistory={onRemoveHistory} />
        <div className="suggestions">
          <strong><span className="spark" aria-hidden="true">✦</span> 추천 질문</strong>
          {suggestions.map(question => <button type="button" key={question} onClick={() => onSearch(question)}>{question}</button>)}
        </div>
      </div>
      <Galaxy motionPaused={motionPaused} toggleMotion={() => setMotionPaused(paused => !paused)} />
    </div>
    <RightRail />
  </main>;
}

function Research({ page, question, history, onSearch, clearHistory }) {
  const info = pages[page];
  const hasRecords = hasTopicEvidence(page);
  const evidence = useApi(hasRecords ? '/api/evidence' : null);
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
    <div className={page === 'timeline' ? 'research-grid timeline-layout' : 'research-grid'}>
      <section className="panel research-content">
        <h2>{page === 'search' ? '검색 결과' : page === 'radar' ? (question ? '후보 상세' : '탐사 후보') : page === 'settings' ? '검색 기록 관리' : page === 'history' ? '저장한 질문' : page === 'about' ? '현재 이용 범위' : '자료 탐색'}</h2>
        {page === 'search' && question ? <SearchResult key={question} question={question} />
          : page === 'radar' ? <RadarCandidates candidateId={question} />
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
      {page !== 'radar' && page !== 'timeline' && <aside className="panel research-content">
        <h2>출처와 근거</h2><p className="muted">검색 결과에서 근거 ID를 선택하면 Proof Lab에서 출처와 원문 링크를 확인할 수 있습니다.</p>
        {page === 'proof' ? <a className="action" href="#sources">데이터 &amp; 출처 →</a> : <a className="action" href="#proof">Proof Lab 열기 →</a>}
      </aside>}
    </div>
  </main>;
}

function App() {
  const [{ page, question }, setRoute] = useState(readRoute);
  const [history, setHistory] = useState(readHistory);
  const firstRender = useRef(true);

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
    const main = document.getElementById('main');
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page, question]);

  function search(value) {
    setHistory(previous => [value, ...previous.filter(item => item !== value)].slice(0, 20));
    location.hash = route('search', value);
  }

  return <div className="shell">
    <a href="#main" className="skip" onClick={event => {
      event.preventDefault();
      const main = document.getElementById('main');
      main.tabIndex = -1;
      main.focus();
    }}>본문 바로가기</a>
    <TopNavigation page={page} />
    {page === 'home' ? <Home history={history} onSearch={search} onRemoveHistory={item => setHistory(previous => previous.filter(value => value !== item))} />
      : <Research page={page} question={question} history={history} onSearch={search} clearHistory={() => setHistory([])} />}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
