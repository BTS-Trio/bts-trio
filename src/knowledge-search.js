const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[‐‑‒–—−]/g,'-');
export function terms(value) {
  return (normalize(value).match(/[a-z0-9]+(?:-[a-z0-9]+)*|[가-힣]+/g) || []).flatMap(word => /^[가-힣]{3,}$/.test(word)
    ? [word, ...Array.from({ length: word.length - 1 }, (_,i) => word.slice(i,i+2))] : [word]);
}
export function searchIndex(index, question, limit=5) {
  const kind = /뉴스|기사|\bnews\b/i.test(question) ? 'news' : /영상|비디오|\bvideos?\b/i.test(question) ? 'video' : /수록곡|앨범|발매|track|album/i.test(question) ? 'music' : null;
  let query = normalize(question);
  for (const [ko,en] of index.aliases) query = query.replace(new RegExp(`(?<![가-힣])${ko}(?:의|은|는|을|를)?(?![가-힣])`,'gu'),en);
  for (const word of index.stop_words) query = /[가-힣]/.test(word) ? query.split(word).join(' ') : query.replace(new RegExp(`\\b${word}\\b`,'g'),' ');
  query = query.replace(/(?<=[가-힣])(?:인가요|은|는|을|를|의)(?=\s|[?？.!]|$)/gu,'').replace(/^[ ?？.!]+|[ ?？.!]+$/g,'');
  const count = {};
  for (const token of terms(query)) count[token] = (count[token] || 0) + 1;
  const vector = Object.fromEntries(Object.entries(count).filter(([t]) => Object.hasOwn(index.idf,t)).map(([t,n]) => [t,(1+Math.log(n))*index.idf[t]]));
  const size = Math.sqrt(Object.values(vector).reduce((sum,v) => sum + v*v,0)) || 1;
  const ranked = index.documents.filter(row => !kind || row.kind === kind).map(row => ({ row,
    score:Object.entries(vector).reduce((sum,[t,v]) => sum + v/size*(row.vector[t] || 0),0) }))
    .filter(({score}) => query ? score > 0 : Boolean(kind));
  ranked.sort((a,b) => b.score-a.score || Number(Boolean(b.row.track_titles?.length))-Number(Boolean(a.row.track_titles?.length))
    || String(b.row.date || '').localeCompare(a.row.date || '') || b.row.id.localeCompare(a.row.id));
  return ranked.slice(0,limit).map(({row}) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'vector')));
}
export function extractAnswer(records) {
  return records.length ? '저장한 수집 자료를 그대로 정리한 결과입니다. 원문 확인이 필요합니다.\n\n'+records.map(r => `${r.record} [${r.id}]`).join('\n\n') : '확인 불가: 저장한 수집 자료에서 근거를 찾지 못했습니다.';
}
