export const MAX_SEARCH_RECORD_BYTES = 2 * 1024 * 1024;

export function historySourceURL(value) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function parseSavedSearchRecord(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_SEARCH_RECORD_BYTES) {
    throw Error('2MB 이하의 검색 기록 파일을 선택해 주세요.');
  }
  if (/sk-(?:proj-)?[A-Za-z0-9_-]{20,}|sb_secret_|postgres(?:ql)?:\/\//i.test(text)) {
    throw Error('접속 정보가 포함된 파일은 열 수 없습니다. 검색 기록 파일인지 확인해 주세요.');
  }
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw Error('읽을 수 없는 파일입니다. 내려받은 검색 기록 JSON을 선택해 주세요.'); }
  const field = (value, max, required = false) => {
    if (value == null && !required) return '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
      throw Error('검색 기록의 글자 형식이나 길이를 확인해 주세요.');
    }
    return value;
  };
  if (!data || Array.isArray(data) || !Array.isArray(data.evidence) || data.evidence.length > 1000) {
    throw Error('BTS 검색 기록 형식이 아닙니다. 검색 화면에서 내려받은 파일을 선택해 주세요.');
  }
  const question = field(data.question, 300, true);
  const answer = field(data.answer, 50000);
  const ids = new Set();
  const evidence = data.evidence.map(row => {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string'
        || !/^[A-Za-z0-9_-]{2,100}$/.test(row.id) || ids.has(row.id)) {
      throw Error('근거 번호가 없거나 중복된 검색 기록입니다.');
    }
    ids.add(row.id);
    return {id: row.id, title: field(row.title, 1000, true), category: field(row.category, 2000),
      record: field(row.record, 20000), source: field(row.source, 2000),
      url: historySourceURL(row.url || row.source_url)};
  });
  const answered = typeof data.answered_at === 'string' ? new Date(data.answered_at) : null;
  return {question, answer, evidence, generatedByAI: data.generated_by_llm === true,
    answeredAt: answered && !Number.isNaN(answered.getTime()) ? answered.toISOString() : null};
}
