import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSavedSearchRecord, historySourceURL, MAX_SEARCH_RECORD_BYTES } from '../src/saved-search-record.js';

const actual = JSON.parse(fs.readFileSync(new URL('../docs/daily/2026-12-08/render-summary-check.json', import.meta.url), 'utf8'));
const file = {question:actual.question, answer:actual.answer, answered_at:actual.answered_at,
  generated_by_llm:true, human_review:'approved', private_note:'do not display',
  evidence:[{id:'G-02',title:'Butter',record:'nominee, not winner',category:'Best Pop Duo/Group Performance',
    source:'Recording Academy',url:'https://www.grammy.com/artists/bts/287749/',private_note:'do not display'}]};
const parsed = parseSavedSearchRecord(JSON.stringify(file));
assert.equal(parsed.answer, actual.answer);
assert.equal(Date.parse(parsed.answeredAt), Date.parse(actual.answered_at));
assert.equal(parsed.evidence[0].id, 'G-02');
assert.equal(parsed.generatedByAI, true);
assert.equal('human_review' in parsed, false);
assert.equal('private_note' in parsed.evidence[0], false);
assert.equal(historySourceURL('javascript:alert(1)'), null);
assert.equal(historySourceURL('https://user:password@example.org'), null);
assert.equal(historySourceURL('file:///C:/test'), null);
assert.throws(() => parseSavedSearchRecord('invalid'));
assert.throws(() => parseSavedSearchRecord('{}'));
assert.throws(() => parseSavedSearchRecord(JSON.stringify({...file,evidence:[file.evidence[0],file.evidence[0]]})));
assert.throws(() => parseSavedSearchRecord(JSON.stringify({...file,evidence:[{...file.evidence[0],id:123}]})));
assert.throws(() => parseSavedSearchRecord(' '.repeat(MAX_SEARCH_RECORD_BYTES+1)));
assert.throws(() => parseSavedSearchRecord(JSON.stringify({...file,answer:'sk-proj-'+'x'.repeat(40)})));
assert.equal(parseSavedSearchRecord('\uFEFF'+JSON.stringify({...file,generated_by_llm:false})).generatedByAI, false);
assert.equal(parseSavedSearchRecord(JSON.stringify({...file,answered_at:'invalid'})).answeredAt, null);
console.log('Saved record: actual answer/date parity, bounded schema, private fields, unsafe URLs, invalid files and review isolation passed');
