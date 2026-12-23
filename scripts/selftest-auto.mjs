// Automatic-GC self test. Run with a small old-space so the threshold is reached quickly:
//   node --max-old-space-size=256 scripts/selftest-auto.mjs [lib/index.js]
// Uses a throw-away config file (DSH_HEAP_METER_CONFIG) so the real user config is untouched.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const libPath = process.argv[2] || path.join(here, '..', 'lib', 'index.js');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-auto-'));
process.env.DSH_HEAP_METER_CONFIG = path.join(tmpDir, 'config.json');

const mod = await import(pathToFileURL(libPath).href);
const handler = mod.createHandler();
const log = (...a) => console.log(...a);
let failures = 0;
function check(cond, label) {
  if (cond) log('  ok  -', label);
  else { failures += 1; log('  FAIL -', label); }
}

function post(payload) {
  const req = new EventEmitter();
  req.method = 'POST';
  let status, headers, body;
  const res = { writeHead: (s, h) => { status = s; headers = h; }, end: (b) => { body = b; } };
  handler(req, res);
  process.nextTick(() => {
    if (payload !== undefined) req.emit('data', Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload)));
    req.emit('end');
  });
  return new Promise((resolve) => setTimeout(() => resolve({ status, headers, body, json: body ? JSON.parse(body) : null }), 30));
}
function get() {
  let status, body;
  handler({ method: 'GET' }, { writeHead: (s) => { status = s; }, end: (b) => { body = b; } });
  return { status, json: JSON.parse(body) };
}
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const ratioOf = () => { const m = process.memoryUsage(); const h = mod.collectSnapshot(); return m.heapUsed / h.heap.heapSizeLimit; };

log('heap limit MB:', (mod.collectSnapshot().heap.heapSizeLimit / 1048576).toFixed(0));
log('--- defaults ---');
let snap = get().json;
check(snap.auto.enabled === true, 'auto GC enabled by default');
check(snap.auto.threshold === 0.7 && snap.auto.intervalMs === 5000 && snap.auto.cooldownMs === 20000, 'default thresholds 0.70 / 5000 / 20000');
check(snap.auto.running === false && snap.auto.runs === 0, 'idle before startAutoGc');

log('--- config validation ---');
let r = await post({ action: 'config', threshold: 'abc' });
check(r.status === 400 && r.json.ok === false, 'threshold non-numeric -> 400: ' + (r.json?.error || ''));
r = await post({ action: 'config', threshold: 0.01 });
check(r.status === 400, 'threshold below range -> 400: ' + (r.json?.error || ''));
r = await post({ action: 'config', enabled: 'yes' });
check(r.status === 400, 'enabled non-boolean -> 400: ' + (r.json?.error || ''));
r = await post('{bad json');
check(r.status === 400, 'malformed JSON -> 400');
r = await post({ action: 'config', threshold: 0.3, intervalMs: 80, cooldownMs: 150 });
check(r.status === 200 && r.json.ok && r.json.config.threshold === 0.3 && r.json.config.intervalMs === 80 && r.json.persisted === true, 'config applied + persisted');
const saved = JSON.parse(fs.readFileSync(process.env.DSH_HEAP_METER_CONFIG, 'utf8'));
check(saved.threshold === 0.3 && saved.intervalMs === 80 && saved.cooldownMs === 150, 'config file on disk matches: ' + JSON.stringify(saved));

log('--- manual GC still works (empty POST body) ---');
r = await post(undefined);
check(r.status === 200 && r.json.ok === true && typeof r.json.freed === 'number', 'empty POST -> manual GC ok, freed ' + (r.json.freed / 1048576).toFixed(1) + ' MB');

log('--- threshold-driven automatic GC through the real timer ---');
// Hold ~75 MB of live arrays, pushing heapUsed above the 30% threshold.
let live = [];
const targetBytes = Math.ceil(0.42 * get().json.heap.heapSizeLimit);
for (let i = 0; i < Math.ceil(targetBytes / 1048576); i++) live.push(new Array(1024 * 1024 / 8).fill(i + 1));
// Also churn ~12 MB of short-lived garbage so there is something for the auto GC to reclaim.
for (let round = 0; round < 6; round++) { const tmp = []; for (let i = 0; i < 12; i++) tmp.push(new Array(1024 * 1024 / 8).fill(round)); }
const beforeRatio = ratioOf();
log('  ratio before auto:', (beforeRatio * 100).toFixed(1) + '%');
check(beforeRatio >= 0.3, 'heap ratio is above threshold before arming');
mod.startAutoGc();
check(mod.isAutoGcRunning() === true && get().json.auto.running === true, 'timer armed');
await tick(420); // several 80 ms intervals
snap = get().json;
log('  auto stats:', JSON.stringify(snap.auto.last));
check(snap.auto.runs >= 1, 'automatic GC ran at least once (runs=' + snap.auto.runs + ')');
check(!!snap.auto.last && snap.auto.last.ratioBefore >= 0.3, 'recorded ratioBefore >= threshold');
check(snap.auto.last && snap.auto.last.after <= snap.auto.last.before, 'heap after <= before');
check(snap.auto.last && snap.auto.last.durationMs >= 0, 'duration recorded: ' + snap.auto.last?.durationMs + ' ms');
const runsAfterFirst = snap.auto.runs;
// cooldown 150 ms with 80 ms interval: in a 420 ms window we expect only a few runs, not one per tick.
check(runsAfterFirst <= Math.ceil(420 / 150), `cooldown throttles repeats (${runsAfterFirst} runs in ~420 ms)`);

log('--- disabling stops automatic GC ---');
r = await post({ action: 'config', enabled: false });
check(r.status === 200 && r.json.auto.enabled === false, 'disabled via POST');
const runsAtDisable = get().json.auto.runs;
await tick(250);
check(get().json.auto.runs === runsAtDisable, 'no runs while disabled');
mod.stopAutoGc();
check(mod.isAutoGcRunning() === false && get().json.auto.running === false, 'stopAutoGc() stops the timer');

log('--- apply() wires timer + route and disposes both ---');
fs.rmSync(process.env.DSH_HEAP_METER_CONFIG, { force: true });
mod.stopAutoGc();
let disposed = false; let registered = null;
const ctx = { get: (k) => k === 'webServer' ? { register: (r) => { registered = r; return () => { disposed = true; }; } } : undefined, effect: (fn) => { ctx._dispose = fn(); } };
mod.apply(ctx);
check(registered?.path === '/api/heap-meter' && mod.isAutoGcRunning() === true, 'apply() registers route and starts auto GC');
ctx._dispose();
check(disposed === true && mod.isAutoGcRunning() === false, 'effect dispose removes route and stops timer');

fs.rmSync(tmpDir, { recursive: true, force: true });
log(failures === 0 ? 'ALL PASSED' : `${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
