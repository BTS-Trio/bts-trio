// Local QA only. Run after npm run build, and build again before deploying dist.
import fs from 'node:fs';
const html = fs.readFileSync('dist/index.html', 'utf8');
const fixture = `<script>
const scenario = new URLSearchParams(location.search).get('scenario');
const originalFetch = window.fetch.bind(window);
window.fetch = (input, options) => {
  const path = typeof input === 'string' ? input : input.url;
  if (!['/api/evidence', '/api/search'].includes(path)) return originalFetch(input, options);
  if (scenario === 'timeout') return new Promise((resolve, reject) => {
    const signal = options?.signal;
    if (signal?.aborted) reject(new DOMException('Aborted', 'AbortError'));
    else signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {once:true});
  });
  const headers = {'Content-Type':'application/json'};
  if (scenario === 'failed') return Promise.resolve(new Response('{}', {status:503, headers}));
  if (scenario === 'malformed') return Promise.resolve(new Response('{"unexpected":true}', {status:200, headers}));
  if (scenario === 'empty') return Promise.resolve(new Response(JSON.stringify(path === '/api/search'
    ? {answer:'', evidence:[]} : []), {status:200, headers}));
  return originalFetch(input, options);
};
</script>`;
fs.writeFileSync('dist/qa-fixture.html', html.replace('<head>', '<head>' + fixture));
console.log('Local QA: /qa-fixture.html?scenario=failed|malformed|empty|timeout#home');
