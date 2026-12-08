import React, { useEffect, useRef, useState } from 'react';
import { topics } from './content.js';
import { GalaxyParticles } from './galaxy-motion.jsx';
import { evidenceLink, Status } from './research.jsx';
import { recentEvidence, recordTopics, topicEvidence } from './topic-data.js';
import { AlbumCollection } from './era-window.jsx';

export function Galaxy({ motionPaused, toggleMotion, records, result, question, selectedTopic, onSelect, onReset, exploring }) {
  const [preview, setPreview] = useState(null);
  const dismissTimer = useRef(null);
  const searching = Boolean(question);
  const previewTopic = topics.find(topic => topic.id === preview);
  const previewRecords = preview ? topicEvidence(records, preview) : [];
  const latest = recentEvidence(previewRecords)[0];
  function cancelDismiss() { window.clearTimeout(dismissTimer.current); }
  function closePreview() { cancelDismiss(); setPreview(null); }
  function showPreview(id) { cancelDismiss(); setPreview(id); }
  function scheduleDismiss() {
    cancelDismiss();
    // Allow the pointer to cross the small gap between a planet and its card.
    dismissTimer.current = window.setTimeout(() => setPreview(null), 160);
  }

  useEffect(() => {
    window.clearTimeout(dismissTimer.current);
    setPreview(null);
    return () => window.clearTimeout(dismissTimer.current);
  }, [question]);

  useEffect(() => {
    const dismissOutside = event => {
      if (!(event.target instanceof Element) || !event.target.closest('.planet-node, .node-preview')) {
        window.clearTimeout(dismissTimer.current);
        setPreview(null);
      }
    };
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, []);

  return <section className="galaxy interactive-galaxy" aria-label="BTS 행성과 일곱 데이터 노드"
    data-exploring={exploring} data-search-active={searching} data-search-ready={result.status === 'ready'}
    onMouseLeave={scheduleDismiss} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) closePreview();
    }} onKeyDown={event => {
      if (event.key === 'Escape') { closePreview(); event.stopPropagation(); }
    }}>
    <div className="galaxy-stage">
    <div className="art galaxy-art" aria-hidden="true" />
    <div className="galaxy-motion" aria-hidden="true">
      <div className="nebula"><i /><i /></div>
      <GalaxyParticles paused={motionPaused} />
      <i className="planet-halo" />
      <div className="stars nearby-stars"><i /><i /><i /><i /><i /><i /><i /></div>
    </div>
    <button className="planet galaxy-center" type="button" aria-label="검색 초기화"
      title="검색 초기화" onClick={() => { closePreview(); onReset(); }} />
    {topics.map((topic, index) => <div className="planet-float" key={topic.id} style={{
      '--x': topic.x + '%', '--y': topic.y + '%', '--size': topic.w + '%',
      '--delay': -(index + 1.2) + 's', '--period': (7 + index * .55) + 's',
    }}>
      <button className="planet planet-node" type="button" aria-label={topic.label}
        aria-pressed={selectedTopic === topic.id} aria-expanded={preview === topic.id}
        aria-controls={preview === topic.id ? 'planet-preview' : undefined}
        data-matched={topicEvidence(records, topic.id).length > 0}
        data-selected={selectedTopic === topic.id}
        onMouseEnter={() => showPreview(topic.id)} onMouseLeave={scheduleDismiss} onFocus={() => showPreview(topic.id)}
        onClick={() => { showPreview(topic.id); onSelect(topic.id); }}>
        <span className="planet-surface" aria-hidden="true" />
      </button>
    </div>)}
    <button type="button" className="motion-toggle" aria-label="갤럭시 움직임 일시정지"
      aria-pressed={motionPaused} onClick={toggleMotion}>
      <span aria-hidden="true">{motionPaused ? '▷' : 'Ⅱ'}</span> 움직임 {motionPaused ? '재생' : '멈춤'}
    </button>
    </div>
    {previewTopic && <aside className="node-preview" id="planet-preview" aria-label={`${previewTopic.label} 미리보기`}
      onMouseEnter={cancelDismiss} onMouseLeave={scheduleDismiss} onFocus={cancelDismiss}
      style={{ '--preview-left': previewTopic.x > 60 ? previewTopic.x - 32 : previewTopic.x + 9,
        '--preview-top': previewTopic.y - 8 }}>
      <div className="node-preview-heading"><h2>{previewTopic.label}</h2>
        <button type="button" aria-label="행성 미리보기 닫기" onClick={closePreview}>×</button></div>
      {result.status === 'ready' ? <>
        <p className="node-preview-count">{searching ? '검색 자료' : '등록 자료'} <b>{previewRecords.length}건</b></p>
        {latest ? <><p className="node-preview-latest">{latest.title}</p><p className="node-preview-date">{latest.verified_on ? `최근 원문 확인 ${latest.verified_on}` : '원문 대조·검토 필요'}</p></>
          : <p className="node-preview-empty">{searching ? '이 검색어와 일치하는 자료가 없습니다.' : '자료 연결 대기 중입니다.'}</p>}
      </> : <Status status={result.status} />}
      <a href={'#' + (previewTopic.id === 'content' ? 'archive' : previewTopic.id === 'press' ? 'reports' : previewTopic.id)} className="node-preview-link">이 주제 전체보기</a>
    </aside>}
  </section>;
}

export function GalaxyResults({ records, result, question, selectedTopic, onSelect }) {
  const [visibleCount, setVisibleCount] = useState(8);
  const filtered = selectedTopic === 'all' ? records : topicEvidence(records, selectedTopic);
  const topicLabel = topics.find(topic => topic.id === selectedTopic)?.label ?? '전체';
  useEffect(() => setVisibleCount(8), [question, selectedTopic]);

  function moveTab(event, index) {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const tabs = [...event.currentTarget.parentElement.querySelectorAll('[role="tab"]')];
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    onSelect(next === 0 ? 'all' : topics[next - 1].id);
  }

  return <section className="panel galaxy-results" id="galaxy-results" aria-label="갤럭시 자료 탐색">
    <header className="galaxy-results-heading"><div><span className="panel-eyebrow">GALAXY EXPLORER</span>
      <h2 tabIndex={-1} id="galaxy-results-title">{question ? `‘${question}’ 검색 결과` : selectedTopic === 'all' ? '전체 등록 자료' : '주제별 자료 탐색'}</h2></div>
      <span className="results-origin">전체 연결 자료 기준 · 원문과 검토 상태를 함께 확인하세요.</span></header>
    <div className="galaxy-tabs" role="tablist" aria-label="검색 항목">
      {[{ id: 'all', label: '전체' }, ...topics].map((topic, index) => <button key={topic.id} type="button"
        role="tab" id={`galaxy-tab-${topic.id}`} aria-selected={selectedTopic === topic.id}
        aria-controls="galaxy-result-panel" tabIndex={selectedTopic === topic.id ? 0 : -1}
        onKeyDown={event => moveTab(event, index)} onClick={() => onSelect(topic.id)}>{topic.label}</button>)}
    </div>
    <div role="tabpanel" id="galaxy-result-panel" aria-labelledby={`galaxy-tab-${selectedTopic}`} tabIndex={0}>
      {selectedTopic === 'music' && <AlbumCollection compact />}
      {result.status !== 'ready' ? <Status status={result.status} /> : <>
        <p className="galaxy-filter-status" role="status">{topicLabel} · {filtered.length}건</p>
        {filtered.length > 0 ? <ul className="galaxy-result-list">
          {filtered.slice(0, visibleCount).map(item => <li key={item.id} className="galaxy-result-card">
            <div className="result-card-top"><span>{item.source}</span><span>{item.id}</span></div>
            <h3><a href={evidenceLink(item.id)}>{item.title}</a></h3>
            <p>{item.record}</p>
            <div className="result-card-bottom"><div className="result-topics">{recordTopics(item).map(id =>
              <span key={id}>{topics.find(topic => topic.id === id)?.label}</span>)}</div>
              <a href={evidenceLink(item.id)}>근거 확인 →</a></div>
          </li>)}
        </ul> : <div className="galaxy-no-results"><span aria-hidden="true">✧</span>
          <p>{question ? '이 검색어와 일치하는 등록 자료가 없습니다.' : '아직 이 주제에 연결된 자료가 없습니다.'}</p>
          <p>다른 항목을 선택하거나 검색어를 바꿔 보세요.</p></div>}
        <div className="home-result-actions">
          {filtered.length > visibleCount && <button type="button" className="action results-more" onClick={() => setVisibleCount(count => count + 8)}>자료 더보기</button>}
          <a className="action" href={'#' + (selectedTopic === 'all' ? 'galaxy' : selectedTopic === 'content' ? 'archive' : selectedTopic === 'press' ? 'reports' : selectedTopic)} aria-label={`${topicLabel} 전체보기`}>전체보기</a>
        </div>
      </>}
    </div>
  </section>;
}
