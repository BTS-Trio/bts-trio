import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

// Execute the real hook's effect with controlled network and timers.
// This checks its state transitions; browser layout is outside this test.
const code = transformSync(fs.readFileSync(new URL('../src/research.jsx', import.meta.url), 'utf8'), {loader:'jsx', format:'cjs'}).code;
function requestHarness(fetch, path = '/api/evidence', question) {
  const states = [], timers = new Map();
  let cleanup;
  const module = {exports:{}};
  const hooks = {
    useState: initial => [initial, state => states.push(state)],
    useEffect: effect => { cleanup = effect(); },
  };
  vm.runInNewContext(code, {
    module, exports:module.exports,
    require: name => { assert.equal(name, 'react'); return hooks; },
    AbortController, fetch,
    setTimeout: (callback, delay) => { assert.equal(delay, 15000); timers.set(1, callback); return 1; },
    clearTimeout: id => timers.delete(id),
  });
  module.exports.useApi(path, question);
  return {states, timers, cleanup};
}
const settle = () => new Promise(resolve => setImmediate(resolve));
const response = data => ({status:200, ok:true, json:async () => data});

test('valid empty evidence finishes loading and releases its timer', async () => {
  const h = requestHarness(async () => response([]));
  await settle();
  assert.equal(h.states.at(-1).status, 'ready');
  assert.equal(h.states.at(-1).data.length, 0);
  assert.equal(h.timers.size, 0);
});

test('malformed evidence and search payloads become errors', async () => {
  for (const [path, data] of [['/api/evidence', {}], ['/api/evidence', [null]], ['/api/evidence', [{id:4}]], ['/api/search', {answer:'text'}]]) {
    const h = requestHarness(async () => response(data), path);
    await settle();
    assert.equal(h.states.at(-1).status, 'error');
    assert.equal(h.timers.size, 0);
  }
});

test('search keeps POST body and accepts a valid answer/evidence response', async () => {
  let request;
  const h = requestHarness(async (path, options) => {
    request = {path, options};
    return response({answer:'Answer', evidence:[], catalog_count:593, returned_count:0});
  }, '/api/search', 'Butter');
  await settle();
  assert.equal(request.options.method, 'POST');
  assert.equal(JSON.parse(request.options.body).question, 'Butter');
  assert.equal(h.states.at(-1).status, 'ready');
});

test('404 and 503 preserve their distinct existing statuses', async () => {
  for (const [status, expected] of [[404,'missing'], [503,'unavailable']]) {
    const h = requestHarness(async () => ({status, ok:false}));
    await settle();
    assert.equal(h.states.at(-1).status, expected);
    assert.equal(h.timers.size, 0);
  }
});

test('timeout aborts a request and prevents late success from replacing the error', async () => {
  let resolve, signal;
  const h = requestHarness((path, options) => { signal = options.signal; return new Promise(done => {resolve = done;}); });
  h.timers.get(1)();
  assert.equal(h.states.at(-1).status, 'error');
  assert.equal(signal.aborted, true);
  resolve(response([{id:'late'}]));
  await settle();
  assert.equal(h.states.at(-1).status, 'error');
  assert.equal(h.timers.size, 0);
});

test('cleanup aborts and clears a request without publishing stale data', async () => {
  let resolve, signal;
  const h = requestHarness((path, options) => { signal = options.signal; return new Promise(done => {resolve = done;}); });
  h.cleanup();
  const count = h.states.length;
  resolve(response([{id:'late'}]));
  await settle();
  assert.equal(signal.aborted, true);
  assert.equal(h.timers.size, 0);
  assert.equal(h.states.length, count);
});
