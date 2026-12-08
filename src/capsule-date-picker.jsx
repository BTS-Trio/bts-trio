import React, { useEffect, useRef, useState } from 'react';

const isoDay = date => date.toISOString().slice(0, 10);
export function CapsuleDatePicker({ value, today, onChange }) {
  const picker = useRef(null);
  const [month, setMonth] = useState(value.slice(0, 7));
  useEffect(() => setMonth(value.slice(0, 7)), [value]);
  useEffect(() => {
    const close = event => { if (picker.current && !picker.current.contains(event.target)) picker.current.open = false; };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const [year, number] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const label = `${Number(value.slice(5, 7))}월 ${Number(value.slice(8))}일`;
  const choose = date => { onChange(date); picker.current.open = false; picker.current.querySelector('summary').focus(); };
  return <div className="capsule-date-control">
    <details className="capsule-date-picker" ref={picker} onKeyDown={event => {
      if (event.key === 'Escape') { picker.current.open = false; picker.current.querySelector('summary').focus(); }
    }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
      <summary aria-label={`기준 날짜 ${value} 변경`} title="날짜 선택">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 2v6m10-6v6M3 11h18" /></svg>{label}
      </summary>
      <div className="capsule-calendar" role="group" aria-label="타임캡슐 날짜 선택">
        <div className="capsule-calendar-month">
          <label><span className="sr-only">기준 연도</span><select value={year} onChange={e => setMonth(`${e.target.value}-${String(number).padStart(2, '0')}`)}>
            {Array.from({ length: 101 }, (_, i) => Number(today.slice(0, 4)) - i).map(y => <option key={y} value={y}>{y}년</option>)}
          </select></label>
          <label><span className="sr-only">기준 월</span><select value={number} onChange={e => setMonth(`${year}-${String(e.target.value).padStart(2, '0')}`)}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(m => <option key={m} value={m}>{m}월</option>)}
          </select></label>
        </div>
        <div className="capsule-calendar-days">
          {['일', '월', '화', '수', '목', '금', '토'].map(d => <span key={d} className="capsule-weekday">{d}</span>)}
          {Array.from({ length: first.getUTCDay() }, (_, i) => <span key={`empty-${i}`} />)}
          {Array.from({ length: count }, (_, i) => {
            const date = isoDay(new Date(Date.UTC(year, number - 1, i + 1)));
            return <button key={date} type="button" disabled={date > today} aria-label={`${date} 선택`} aria-pressed={value === date}
              aria-current={date === today ? 'date' : undefined} onClick={() => choose(date)}>{i + 1}</button>;
          })}
        </div>
        <button className="capsule-calendar-today" type="button" onClick={() => choose(today)}>오늘</button>
      </div>
    </details>
    {value !== today && <button className="capsule-return-today" type="button" onClick={() => choose(today)}>오늘</button>}
  </div>;
}
