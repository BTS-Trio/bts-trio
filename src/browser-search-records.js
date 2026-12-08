import { parseSavedSearchRecord, MAX_SEARCH_RECORD_BYTES } from './saved-search-record.js';

export const BROWSER_RECORD_KEY = 'bts-trio:saved-answers:v1';
export const MAX_BROWSER_RECORDS = 20;
const MAX_TOTAL_BYTES = MAX_SEARCH_RECORD_BYTES;

// Keep only the same public fields accepted by the downloaded-record reader.
function publicPayload(value) {
  return {question:value.question, answer:value.answer, evidence:value.evidence,
    generated_by_llm:value.generatedByAI, answered_at:value.answeredAt};
}
export function readBrowserRecords(storage) {
  const text = storage.getItem(BROWSER_RECORD_KEY);
  if (!text) return [];
  if (new TextEncoder().encode(text).length > MAX_TOTAL_BYTES) throw Error('저장된 기록의 크기를 확인해 주세요.');
  const rows = JSON.parse(text);
  if (!Array.isArray(rows) || rows.length > MAX_BROWSER_RECORDS) throw Error('저장된 기록의 형식을 확인해 주세요.');
  return rows.map(row => {
    if (!row || typeof row.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(row.id)
        || typeof row.savedAt !== 'string' || Number.isNaN(Date.parse(row.savedAt))) throw Error('저장된 기록의 형식을 확인해 주세요.');
    return {id:row.id, savedAt:row.savedAt, payload:publicPayload(parseSavedSearchRecord(JSON.stringify(row.payload)))};
  });
}
export function saveBrowserRecord(storage, payload, now = new Date(), id = globalThis.crypto.randomUUID()) {
  const clean = publicPayload(parseSavedSearchRecord(JSON.stringify(payload)));
  const existing = readBrowserRecords(storage);
  const duplicate = existing.find(row => JSON.stringify(row.payload) === JSON.stringify(clean));
  if (duplicate) return {rows:existing, duplicate:true};
  if (existing.length >= MAX_BROWSER_RECORDS) throw Error('저장한 답변이 20개입니다. 지난 검색 기록에서 필요 없는 답변을 삭제한 뒤 저장해 주세요.');
  const rows = [{id, savedAt:now.toISOString(), payload:clean}, ...existing];
  const text = JSON.stringify(rows);
  if (new TextEncoder().encode(text).length > MAX_TOTAL_BYTES) throw Error('답변 저장 공간이 찼습니다. 기존 기록을 내려받아 보관한 뒤 필요 없는 기록을 삭제해 주세요.');
  storage.setItem(BROWSER_RECORD_KEY, text);
  return {rows, duplicate:false};
}
export function deleteBrowserRecord(storage, id) {
  const rows = readBrowserRecords(storage).filter(row => row.id !== id);
  storage.setItem(BROWSER_RECORD_KEY, JSON.stringify(rows));
  return rows;
}
