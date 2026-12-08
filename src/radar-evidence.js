export function candidateSubjectTitle(candidate) {
  const title = String(candidate.subject_title || candidate.title || '');
  if (candidate.subject_title) return title;
  // Remove only a known chart heading suffix. A comma inside a song name stays.
  const marker = candidate.chart ? ', ' + candidate.chart : '';
  const index = marker ? title.lastIndexOf(marker) : -1;
  return index > 0 ? title.slice(0, index) : title.split(/\s*·\s*/)[0];
}

export function candidateEvidence(candidate, catalog = []) {
  if (!candidate) return [];
  const ids = new Set(catalog.map(row => row.id));
  const observations = candidate.type === 'reentry'
    ? [['이전 진입 기록',candidate.last_ranked],['직전 주 순위권 밖',candidate.previous],['재진입 주',candidate.current]]
    : [['앞주',candidate.previous],['이번 주',candidate.current]];
  return observations.filter(([,row]) => row && typeof row === 'object').map(([label,row]) => ({
    label, id:row.id || row.evidence_id || null, week:row.week || null,
    rank:row.rank, source:row.source_name || '차트 원문', url:row.source_url,
    linked:ids.has(row.id || row.evidence_id),
  }));
}
