// Host-half self test. Usage: node scripts/selftest-host.mjs [lib/index.js]
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const libPath = process.argv[2] || path.join(here, '..', 'lib', 'index.js');
const mod = await import(pathToFileURL(libPath).href);
const snap = mod.collectSnapshot();
console.log('snapshot keys:', Object.keys(snap).join(','));
console.log('ratio:', snap.heap.ratio, 'heapUsed MB:', (snap.memory.heapUsed / 1048576).toFixed(1), 'limit MB:', (snap.heap.heapSizeLimit / 1048576).toFixed(1), 'spaces:', snap.spaces.length, 'gcAvailable:', snap.gcAvailable);
const handler = mod.createHandler();
function fake(method) {
  let status, headers, body;
  return {
    req: { method },
    res: { writeHead: (s, h) => { status = s; headers = h; }, end: (b) => { body = b; } },
    get status() { return status; },
    get headers() { return headers; },
    get body() { return body; },
  };
}
for (const m of ['GET', 'HEAD', 'POST', 'PUT']) {
  const f = fake(m);
  handler(f.req, f.res);
  console.log(m, '->', f.status, f.headers?.allow || '', (f.body || '').length, 'bytes');
  if (m === 'GET') { const j = JSON.parse(f.body); console.log('  parsed ok, pid', j.pid, 'ratio', j.heap.ratio); }
  if (m === 'POST') { const j = JSON.parse(f.body); console.log('  gc ok:', j.ok, 'freed MB:', (j.freed / 1048576).toFixed(2), 'durationMs:', j.durationMs, 'has snapshot:', !!j.snapshot, 'error:', j.error || '-'); }
}
// Memory should really drop after POST: allocate garbage held only locally, then GC via the handler.
globalThis.__trash = (() => { const chunks = []; for (let i = 0; i < 256; i++) chunks.push(new Array(1024 * 1024 / 8).fill(i)); return chunks; })();
try { globalThis.gc?.(); } catch {}
console.log('before POST heapUsed MB:', (process.memoryUsage().heapUsed / 1048576).toFixed(1));
globalThis.__trash = null;
const post = fake('POST'); handler(post.req, post.res);
console.log('POST after dropping garbage ->', post.status, 'freed MB:', (JSON.parse(post.body).freed / 1048576).toFixed(1));
console.log('after POST heapUsed MB:', (process.memoryUsage().heapUsed / 1048576).toFixed(1));
// apply smoke with fake ctx
let registered = null;
let dispose = null;
const ctx = { get: (k) => k === 'webServer' ? { register: (r) => { registered = r; return () => {}; } } : undefined, effect: (fn) => { dispose = fn(); } };
mod.apply(ctx);
console.log('registered path:', registered?.path, 'kind:', registered?.kind);
try { dispose?.(); } catch {}
process.exit(0);
