// dsh-heap-meter — host half.
// Exposes a tiny JSON endpoint reporting the V8 heap state of the DSH service process
// that hosts this plugin, lets the browser trigger a full garbage collection on it, and
// runs an automatic threshold-based full GC in the background so the heap gets reclaimed
// before V8 hits its ~4 GB limit and aborts with "JavaScript heap out of memory".
//   GET  /api/heap-meter  -> heap snapshot (includes `auto` config & stats)
//   POST /api/heap-meter  -> empty body / {"action":"gc"} : run one synchronous full GC
//                            {"action":"config", enabled?, threshold?, intervalMs?, cooldownMs?}
//                            : update auto-GC settings (persisted to ~/.dsh/heap-meter/config.json)
import process from 'node:process';
import v8 from 'node:v8';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const name = 'dsh-heap-meter';
export const inject = ['webServer'];
export const PREFIX = '/api/heap-meter';

const startedAt = Date.now();
const MB = 1024 * 1024;

// ---- manual GC -------------------------------------------------------------
// The DSH service runs inside Electron's Node mode without --expose-gc, so there is no
// global gc(). v8.setFlagsFromString('--expose_gc') makes V8 expose it to new contexts;
// compiling the identifier in a throwaway vm context yields a callable full-GC function.
let gcFn = null;
let gcInitTried = false;

export function getGc() {
  if (gcInitTried) return gcFn;
  gcInitTried = true;
  try {
    v8.setFlagsFromString('--expose_gc');
    try {
      const fn = vm.runInNewContext('gc');
      if (typeof fn === 'function') gcFn = fn;
    } finally {
      v8.setFlagsFromString('--no-expose_gc');
    }
  } catch (error) {
    gcFn = null;
    console.warn(`[dsh-heap-meter] 无法初始化 GC：${error?.message ?? error}`);
  }
  return gcFn;
}

function memoryNumbers(mem) {
  return {
    rss: mem.rss,
    heapTotal: mem.heapTotal,
    heapUsed: mem.heapUsed,
    external: mem.external,
    arrayBuffers: mem.arrayBuffers,
  };
}

/** Run one synchronous full GC on this process and report what it freed. */
export function runGc() {
  const gc = getGc();
  if (typeof gc !== 'function') return { ok: false, error: '当前运行时无法启用 GC（global.gc 不可用）' };
  const before = process.memoryUsage();
  const started = performance.now();
  try {
    gc();
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) };
  }
  const durationMs = Math.round((performance.now() - started) * 10) / 10;
  const after = process.memoryUsage();
  return {
    ok: true,
    durationMs,
    before: memoryNumbers(before),
    after: memoryNumbers(after),
    freed: Math.max(0, before.heapUsed - after.heapUsed),
    snapshot: collectSnapshot(),
  };
}

// ---- automatic GC ----------------------------------------------------------
// A tiny interval timer samples process.memoryUsage() (cheap, no GC pressure). When
// heapUsed / heap_size_limit reaches `threshold` and the cooldown has elapsed, it runs
// one synchronous full GC — the same primitive as the manual button. The V8 default young
// generation keeps churning while the old space fills up; collecting on a high-water mark
// gives dead objects in old space a chance to be swept before the heap hits its hard cap.
export const AUTO_DEFAULTS = Object.freeze({
  enabled: true,
  threshold: 0.7, // fire when heapUsed / heap_size_limit >= 70%
  intervalMs: 5000, // how often the heap is sampled
  cooldownMs: 20000, // minimum gap between two automatic GCs
});
const AUTO_LIMITS = {
  threshold: [0.3, 0.98],
  intervalMs: [50, 600000],
  cooldownMs: [0, 3600000],
};

let autoConfig = null;
const autoStats = { runs: 0, totalFreed: 0, last: null, lastError: null, lastAttempt: 0 };
let timer = null;
let timerIntervalMs = 0;

/** Where the auto-GC config is persisted. DSH_HEAP_METER_CONFIG overrides (used by tests). */
export function getConfigPath() {
  return process.env.DSH_HEAP_METER_CONFIG || path.join(os.homedir(), '.dsh', 'heap-meter', 'config.json');
}

function sanitizeConfig(input, base) {
  const out = { ...base };
  if (!input || typeof input !== 'object') return out;
  if (typeof input.enabled === 'boolean') out.enabled = input.enabled;
  for (const key of ['threshold', 'intervalMs', 'cooldownMs']) {
    const v = Number(input[key]);
    if (!Number.isFinite(v)) continue;
    const [lo, hi] = AUTO_LIMITS[key];
    const clamped = Math.min(hi, Math.max(lo, v));
    out[key] = key === 'threshold' ? clamped : Math.round(clamped);
  }
  return out;
}

/** Current auto-GC settings (read from disk once on first use; defaults if absent/corrupt). */
export function getAutoConfig() {
  if (autoConfig) return { ...autoConfig };
  let loaded = {};
  try {
    // Tolerate a UTF-8 BOM (e.g. a config file edited and saved by a Windows editor).
    loaded = JSON.parse(fs.readFileSync(getConfigPath(), 'utf8').replace(/^\uFEFF/, ''));
  } catch { /* first run or unreadable -> defaults */ }
  autoConfig = sanitizeConfig(loaded, AUTO_DEFAULTS);
  return { ...autoConfig };
}

/**
 * Update auto-GC settings. Throws TypeError/RangeError on invalid values.
 * Returns the saved config plus `persisted` and `warning` (when the disk write failed).
 */
export function updateAutoConfig(patch) {
  const current = getAutoConfig();
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError('config 必须是对象');
  const next = { ...current };
  if ('enabled' in patch) {
    if (typeof patch.enabled !== 'boolean') throw new TypeError('enabled 必须是布尔值');
    next.enabled = patch.enabled;
  }
  for (const key of ['threshold', 'intervalMs', 'cooldownMs']) {
    if (!(key in patch)) continue;
    const v = Number(patch[key]);
    const [lo, hi] = AUTO_LIMITS[key];
    if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`${key} 须在 ${lo}–${hi} 之间`);
    next[key] = key === 'threshold' ? v : Math.round(v);
  }
  autoConfig = next;
  let persisted = true;
  let warning = null;
  try {
    const file = getConfigPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    fs.renameSync(tmp, file);
  } catch (error) {
    persisted = false;
    warning = String(error?.message ?? error);
  }
  if (timer && next.intervalMs !== timerIntervalMs) armTimer(next.intervalMs);
  return { ...next, persisted, warning };
}

/** Settings + runtime statistics, as exposed in the snapshot. */
export function getAutoState() {
  const cfg = getAutoConfig();
  return {
    ...cfg,
    running: timer !== null,
    runs: autoStats.runs,
    totalFreed: autoStats.totalFreed,
    last: autoStats.last,
    lastError: autoStats.lastError,
  };
}

function armTimer(ms) {
  if (timer) clearInterval(timer);
  timerIntervalMs = ms;
  timer = setInterval(() => {
    try { autoTick(); } catch (error) { console.warn(`[dsh-heap-meter] 自动 GC 检查异常：${error?.message ?? error}`); }
  }, ms);
  timer.unref?.();
}

/** Start the background sampler. Idempotent. */
export function startAutoGc() {
  if (!timer) armTimer(getAutoConfig().intervalMs);
  return timer !== null;
}

/** Stop the background sampler (called when the plugin is disposed). */
export function stopAutoGc() {
  if (timer) { clearInterval(timer); timer = null; timerIntervalMs = 0; }
}

export function isAutoGcRunning() {
  return timer !== null;
}

/**
 * One sampling tick. Returns the GC result when an automatic GC ran, otherwise null.
 * Exported so tests can drive it deterministically.
 */
export function autoTick(now = Date.now()) {
  const cfg = getAutoConfig();
  if (!cfg.enabled) return null;
  const mem = process.memoryUsage();
  let hs;
  try { hs = v8.getHeapStatistics(); } catch { return null; }
  const limit = Number(hs.heap_size_limit) || 0;
  if (!(limit > 0)) return null;
  const ratio = mem.heapUsed / limit;
  if (ratio < cfg.threshold) return null;
  if (now - autoStats.lastAttempt < cfg.cooldownMs) return null;
  autoStats.lastAttempt = now;
  const result = runGc();
  if (result.ok) {
    autoStats.runs += 1;
    autoStats.totalFreed += result.freed;
    autoStats.last = {
      time: now,
      ratioBefore: Math.round(ratio * 10000) / 10000,
      before: result.before.heapUsed,
      after: result.after.heapUsed,
      freed: result.freed,
      durationMs: result.durationMs,
    };
    autoStats.lastError = null;
    try {
      console.info(`[dsh-heap-meter] 自动 GC #${autoStats.runs}：堆 ${(result.before.heapUsed / MB).toFixed(1)} → ${(result.after.heapUsed / MB).toFixed(1)} MB，释放 ${(result.freed / MB).toFixed(1)} MB，耗时 ${result.durationMs} ms`);
    } catch { /* ignore */ }
  } else {
    autoStats.lastError = result.error || 'GC 失败';
    try { console.warn(`[dsh-heap-meter] 自动 GC 失败：${autoStats.lastError}`); } catch { /* ignore */ }
  }
  return result;
}

/** Collect a snapshot of the current process's heap. Never throws. */
export function collectSnapshot() {
  const mem = process.memoryUsage();
  let hs = {};
  try { hs = v8.getHeapStatistics(); } catch { /* keep empty */ }
  let spaces = [];
  try {
    spaces = v8.getHeapSpaceStatistics().map((s) => ({
      name: s.space_name,
      size: s.space_size,
      used: s.space_used_size,
      available: s.space_available_size,
      physical: s.physical_space_size,
    }));
  } catch { /* keep empty */ }
  const limit = Number(hs.heap_size_limit) || 0;
  const used = Number(mem.heapUsed) || 0;
  return {
    time: Date.now(),
    startedAt,
    pid: process.pid,
    ppid: process.ppid,
    title: process.title,
    uptime: process.uptime(),
    gcAvailable: typeof getGc() === 'function',
    auto: getAutoState(),
    versions: { node: process.version, v8: process.versions.v8 },
    memory: {
      rss: mem.rss,
      heapTotal: mem.heapTotal,
      heapUsed: mem.heapUsed,
      external: mem.external,
      arrayBuffers: mem.arrayBuffers,
    },
    heap: {
      heapSizeLimit: limit,
      usedHeapSize: Number(hs.used_heap_size) || 0,
      totalHeapSize: Number(hs.total_heap_size) || 0,
      totalAvailableSize: Number(hs.total_available_size) || 0,
      totalPhysicalSize: Number(hs.total_physical_size) || 0,
      mallocedMemory: Number(hs.malloced_memory) || 0,
      peakMallocedMemory: Number(hs.peak_malloced_memory) || 0,
      externalMemory: Number(hs.external_memory) || 0,
      nativeContexts: Number(hs.number_of_native_contexts) || 0,
      detachedContexts: Number(hs.number_of_detached_contexts) || 0,
      ratio: limit > 0 ? used / limit : null,
    },
    spaces,
  };
}

function sendJson(res, status, payload, extraHeaders) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...(extraHeaders || {}),
  });
  res.end(JSON.stringify(payload));
}

export function createHandler() {
  return (req, res) => {
    try {
      if (req.method === 'POST') {
        // Read the (small) JSON body when present. An empty body keeps the old behaviour:
        // run one manual full GC. {"action":"config", ...} updates the auto-GC settings.
        const chunks = [];
        let size = 0;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          try {
            let body = Buffer.concat(chunks).toString('utf8').trim();
            let json = null;
            if (body) {
              try { json = JSON.parse(body); } catch {
                sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' });
                return;
              }
            }
            const isConfig = json && typeof json === 'object' && !Array.isArray(json)
              && (json.action === 'config' || 'threshold' in json || 'enabled' in json || 'intervalMs' in json || 'cooldownMs' in json);
            if (isConfig) {
              const patch = json.action === 'config' && json.config && typeof json.config === 'object' ? json.config : json;
              try {
                const { persisted, warning, ...rest } = updateAutoConfig(patch);
                sendJson(res, 200, { ok: true, config: rest, auto: getAutoState(), persisted, warning, snapshot: collectSnapshot() });
              } catch (error) {
                sendJson(res, 400, { ok: false, error: String(error?.message ?? error) });
              }
              return;
            }
            const result = runGc();
            sendJson(res, result.ok ? 200 : 503, result);
          } catch (error) {
            try { sendJson(res, 500, { ok: false, error: String(error?.message ?? error) }); } catch { /* socket gone */ }
          }
        };
        if (typeof req.on !== 'function') { finish(); return; }
        req.on('data', (chunk) => {
          size += chunk.length;
          if (size <= 65536) chunks.push(chunk);
        });
        req.on('end', finish);
        req.on('error', finish);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' }, { allow: 'GET, HEAD, POST' });
        return;
      }
      const body = JSON.stringify(collectSnapshot());
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      try {
        sendJson(res, 500, { error: String(error?.message ?? error) });
      } catch { /* socket already gone */ }
    }
  };
}

export function apply(ctx) {
  const mount = () => {
    let server;
    try { server = ctx.get?.('webServer') ?? ctx.webServer; } catch { /* unavailable */ }
    if (!server || typeof server.register !== 'function') {
      console.warn('[dsh-heap-meter] webServer 不可用，堆内存接口未注册');
      return () => {};
    }
    try {
      const dispose = server.register({ kind: 'prefix', path: PREFIX, handler: createHandler() });
      return () => { try { dispose?.(); } catch { /* already disposed */ } };
    } catch (error) {
      console.warn(`[dsh-heap-meter] 注册接口失败：${error?.message ?? error}`);
      return () => {};
    }
  };
  const setup = () => {
    const disposeRoute = mount();
    startAutoGc();
    return () => { stopAutoGc(); disposeRoute(); };
  };
  if (typeof ctx.effect === 'function') ctx.effect(setup, 'dsh-heap-meter: heap snapshot route + automatic GC');
  else setup();
}

export default { name, inject, apply };
