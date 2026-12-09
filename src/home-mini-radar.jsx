import React from 'react';
import { RadarCandidates } from './radar.jsx';
import './radar-mini.css';
export function HomeMiniRadar() {
  return <section className="panel home-mini-radar" aria-label="미니 탐사 레이더">
    <header className="mini-radar-heading"><span className="panel-eyebrow">AI EXPLORATION</span><h2>미니 탐사 레이더</h2></header>
    <RadarCandidates compact />
    <a className="mini-radar-open" href="#radar">탐사 레이더 전체보기</a>
  </section>;
}
