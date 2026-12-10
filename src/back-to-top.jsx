import React from 'react';
import './back-to-top.css';

export function BackToTop({ targetId = 'main' }) {
  const goTop = () => {
    const target = document.getElementById(targetId);
    target?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return <button className="back-to-top" type="button" onClick={goTop} aria-label="이 섹션 맨 위로 부드럽게 이동"><span aria-hidden="true">↑</span><span>위로</span></button>;
}
