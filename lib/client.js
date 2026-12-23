window.__ModuleLoader__.load({ id: "dsh-heap-meter", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.jsx
var index_exports = {};
__export(index_exports, {
  HeapMeter: () => HeapMeter,
  apply: () => apply,
  default: () => index_default,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_react_dom = require("react-dom");
var import_jsx_runtime = require("react/jsx-runtime");
var name = "dsh-heap-meter";
var inject = ["slots"];
var SLOT = "conversation.composer.dock";
var ENTRY_ID = "heap-meter";
var API_URL = "/api/heap-meter";
var POLL_MS = 1500;
var LEVELS = [
  { key: "ok", min: 0, label: "正常", color: "var(--dsw-alias-state-success-primary, #22c55e)" },
  { key: "warn", min: 0.6, label: "注意", color: "var(--dsw-alias-state-warn-primary, #f59e0b)" },
  { key: "high", min: 0.75, label: "偏高", color: "#f97316" },
  { key: "danger", min: 0.88, label: "危险", color: "var(--dsw-alias-state-error-primary, #ef4444)" }
];
function levelOf(ratio) {
  if (!(ratio > 0)) return LEVELS[0];
  let hit = LEVELS[0];
  for (const l of LEVELS) if (ratio >= l.min) hit = l;
  return hit;
}
function formatBytes(n) {
  if (!(n >= 0)) return "—";
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(n >= 100 * 1024 ** 2 ? 0 : 1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${Math.round(n)} B`;
}
function formatPercent(ratio) {
  if (!(ratio >= 0)) return "—";
  return `${(ratio * 100).toFixed(ratio < 0.1 ? 1 : 0)}%`;
}
function formatDuration(seconds) {
  if (!(seconds >= 0)) return "—";
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor(s % 86400 / 3600);
  const m = Math.floor(s % 3600 / 60);
  const sec = s % 60;
  if (d > 0) return `${d} 天 ${h} 小时`;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${sec} 秒`;
  return `${sec} 秒`;
}
var SPACE_NAMES = {
  new_space: "新生代 new",
  old_space: "老年代 old",
  code_space: "代码 code",
  map_space: "映射 map",
  large_object_space: "大对象 large",
  new_large_object_space: "大对象新生代",
  code_large_object_space: "大对象代码",
  read_only_space: "只读 read-only",
  shared_space: "共享 shared",
  trusted_space: "可信 trusted",
  trusted_large_object_space: "大对象可信"
};
var STYLE = `
/* Let the button take part in the dock's flex layout directly, so order:1 places it after the context meter. */
.hm-ok{display:contents}
.hm-pill{order:1;display:inline-flex;align-items:center;gap:6px;flex:none;padding:1px 8px;border:none;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-tertiary,#737373);font-family:inherit;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);font-weight:400;font-variant-numeric:tabular-nums;line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px));white-space:nowrap;cursor:pointer;transition:background-color .15s ease,color .15s ease}
.hm-pill:hover,.hm-pill[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-secondary,#525252)}
.hm-pill:focus-visible{outline:2px solid var(--dsw-alias-border-selected,#999);outline-offset:1px}
.hm-pill[data-level="ok"]{color:var(--dsw-alias-state-success-primary,#22c55e)}
.hm-pill[data-level="warn"]{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary,#f59e0b))}
.hm-pill[data-level="high"]{color:#ea580c}
.hm-pill[data-level="danger"]{color:var(--dsw-alias-state-error-primary,#ef4444);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 12%,transparent)}
.hm-ok .hm-pill[data-level="ok"]:hover,.hm-ok .hm-pill[data-level="ok"][aria-expanded="true"]{color:var(--dsw-alias-state-success-primary,#22c55e)}
.hm-ring{display:inline-block;flex:none;overflow:visible}
.hm-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}
.hm-label{font-weight:500}
.hm-value{font-variant-numeric:tabular-nums}
.hm-sep{opacity:.55;margin:0 1px}
.hm-offline{color:var(--dsw-alias-label-tertiary,#737373)}
.hm-danger-pulse{animation:hm-pulse 1.1s ease-in-out infinite}
@keyframes hm-pulse{0%,100%{opacity:1}50%{opacity:.35}}

.hm-panel{position:fixed;z-index:1200;width:min(320px,calc(100vw - 24px));box-sizing:border-box;padding:12px 14px 12px;border-radius:var(--dsw-radius-lg,12px);background-color:var(--dsw-alias-bg-layer-2,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.18));box-shadow:0 10px 32px rgba(0,0,0,.28);color:var(--dsw-alias-label-secondary,#525252);font-family:inherit;font-size:12px;line-height:18px;text-align:left}
.hm-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
.hm-panel-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#171717)}
.hm-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:600;line-height:17px;color:#fff;flex:none}
.hm-big{display:flex;align-items:baseline;gap:6px;margin:6px 0 2px;font-variant-numeric:tabular-nums}
.hm-big-used{font-size:22px;font-weight:650;line-height:28px;letter-spacing:-.01em}
.hm-big-total{color:var(--dsw-alias-label-tertiary,#737373);font-size:12px}
.hm-big-pct{margin-left:auto;font-size:15px;font-weight:650}
.hm-bar{position:relative;height:6px;border-radius:999px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.18));overflow:hidden;margin:6px 0 10px}
.hm-bar-fill{position:absolute;inset:0 auto 0 0;border-radius:999px;transition:width .3s ease,background-color .3s ease;min-width:2px}
.hm-grid{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:0;padding:0}
.hm-grid dt{color:var(--dsw-alias-label-tertiary,#737373);white-space:nowrap}
.hm-grid dd{margin:0;text-align:right;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,#171717)}
.hm-section{margin:10px 0 4px;padding-top:9px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16));font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary,#737373);letter-spacing:.02em}
.hm-space{display:grid;grid-template-columns:1fr auto;gap:1px 10px;margin-bottom:5px;font-variant-numeric:tabular-nums}
.hm-space-name{color:var(--dsw-alias-label-secondary,#525252);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-space-val{color:var(--dsw-alias-label-tertiary,#737373);white-space:nowrap}
.hm-space-bar{grid-column:1/3;height:3px;border-radius:999px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.16));overflow:hidden;margin-top:2px}
.hm-space-bar i{display:block;height:100%;border-radius:999px}
.hm-foot{margin-top:9px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16));color:var(--dsw-alias-label-tertiary,#737373);font-size:11px;line-height:16px;display:flex;justify-content:space-between;gap:8px}
.hm-legend{display:flex;flex-wrap:wrap;gap:2px 9px;margin-top:7px;font-size:11px;color:var(--dsw-alias-label-tertiary,#737373)}
.hm-legend span{display:inline-flex;align-items:center;gap:3px}
.hm-legend i{width:6px;height:6px;border-radius:50%;display:inline-block}
.hm-gc-row{display:flex;align-items:center;gap:8px;margin-top:10px}
.hm-gc{display:inline-flex;align-items:center;gap:5px;flex:none;padding:4px 10px;border-radius:var(--dsw-radius-md,8px);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#171717);font-family:inherit;font-size:12px;font-weight:500;line-height:18px;white-space:nowrap;cursor:pointer;transition:background-color .15s ease}
.hm-gc:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-pressed,rgba(127,127,127,.22))}
.hm-gc:disabled{opacity:.6;cursor:default}
.hm-gc:focus-visible{outline:2px solid var(--dsw-alias-border-selected,#999);outline-offset:1px}
.hm-gc-hint{color:var(--dsw-alias-label-tertiary,#737373);font-size:11px;line-height:16px}
.hm-gc-result{margin-top:6px;font-size:11px;line-height:16px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary,#737373)}
.hm-gc-result b{font-weight:600;color:var(--dsw-alias-label-primary,#171717)}
.hm-gc-result.is-ok b{color:var(--dsw-alias-state-success-primary,#16a34a)}
.hm-gc-result.is-err{color:var(--dsw-alias-state-error-primary,#dc2626)}
.hm-auto{margin-top:10px;padding-top:9px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16))}
.hm-auto-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.hm-auto-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary,#737373);letter-spacing:.02em}
.hm-switch{position:relative;display:inline-flex;align-items:center;width:30px;height:17px;padding:0;border:none;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(127,127,127,.45));cursor:pointer;transition:background-color .15s ease;flex:none}
.hm-switch[aria-checked="true"]{background:var(--dsw-alias-state-success-primary,#16a34a)}
.hm-switch:disabled{opacity:.6;cursor:default}
.hm-switch:focus-visible{outline:2px solid var(--dsw-alias-border-selected,#999);outline-offset:1px}
.hm-switch i{position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#fff;transition:transform .15s ease;box-shadow:0 1px 2px rgba(0,0,0,.25)}
.hm-switch[aria-checked="true"] i{transform:translateX(13px)}
.hm-thresholds{display:flex;align-items:center;gap:6px;margin-top:7px;font-size:11px;color:var(--dsw-alias-label-tertiary,#737373)}
.hm-th{min-width:0;padding:1px 6px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));background:transparent;color:var(--dsw-alias-label-secondary,#525252);font-family:inherit;font-size:11px;line-height:16px;font-variant-numeric:tabular-nums;cursor:pointer}
.hm-th:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.hm-th[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-pressed,rgba(127,127,127,.2));color:var(--dsw-alias-label-primary,#171717);font-weight:600}
.hm-th:disabled{opacity:.6;cursor:default}
.hm-auto-stat{margin-top:6px;font-size:11px;line-height:16px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary,#737373)}
.hm-auto-stat b{font-weight:600;color:var(--dsw-alias-label-primary,#171717)}
.hm-auto-stat.is-err{color:var(--dsw-alias-state-error-primary,#dc2626)}
`;
function RingIcon({ percent, color, pulse }) {
  const r = 5.5;
  const c = 2 * Math.PI * r;
  const dash = c * Math.max(0, Math.min(100, percent)) / 100;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { className: `hm-ring${pulse ? " hm-danger-pulse" : ""}`, width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "7", cy: "7", r, fill: "none", stroke: "var(--dsw-alias-border-l3, rgba(127,127,127,.3))", strokeWidth: "2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "7", cy: "7", r, fill: "none", stroke: color, strokeWidth: "2", strokeLinecap: "round", strokeDasharray: `${dash} ${c}`, transform: "rotate(-90 7 7)" })
  ] });
}
function SpaceRow({ space, color }) {
  const ratio = space.size > 0 ? space.used / space.size : 0;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-space", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-space-name", children: SPACE_NAMES[space.name] || space.name }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "hm-space-val", children: [
      formatBytes(space.used),
      " / ",
      formatBytes(space.size)
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "hm-space-bar", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { width: `${Math.min(100, Math.max(0, ratio * 100))}%`, background: color } }) })
  ] });
}
var THRESHOLD_PICKS = [0.6, 0.7, 0.8, 0.9];
function clockOf(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function DetailPanel({ data, level, panelRef, style, onGc, gcBusy, gcResult, gcError, onAuto, autoBusy, autoError }) {
  const { heap, memory, spaces } = data;
  const ratio = heap.ratio ?? memory.heapUsed / heap.heapSizeLimit;
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  const visibleSpaces = (spaces || []).filter((s) => s.size > 0).sort((a, b) => b.used - a.used);
  const next = LEVELS.find((l) => l.min > ratio);
  const nextText = next ? `距「${next.label}」阈值 ${formatBytes(next.min * heap.heapSizeLimit)}` : "已达最高预警级别";
  const gcOn = data.gcAvailable !== false;
  let gcText = null;
  let gcClass = "hm-gc-result";
  if (gcError) {
    gcText = `GC 失败：${gcError}`;
    gcClass += " is-err";
  } else if (gcResult) {
    gcClass += gcResult.freed > 0 ? " is-ok" : "";
    gcText = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      "堆内存 ",
      formatBytes(gcResult.before.heapUsed),
      " → ",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: formatBytes(gcResult.after.heapUsed) }),
      gcResult.freed > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        "，释放 ",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: formatBytes(gcResult.freed) }),
        "（",
        (gcResult.freed / Math.max(1, gcResult.before.heapUsed) * 100).toFixed(0),
        "%）"
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: "，没有可回收的垃圾" }),
      "· 耗时 ",
      gcResult.durationMs < 1 ? "<1" : Math.round(gcResult.durationMs),
      " ms"
    ] });
  }
  const auto = data.auto;
  const autoOn = !!auto?.enabled;
  const lastAuto = auto?.last;
  let autoText = null;
  if (autoError) autoText = `设置失败：${autoError}`;
  else if (lastAuto) {
    autoText = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      "上次自动清理 ",
      clockOf(lastAuto.time),
      " · ",
      formatBytes(lastAuto.before),
      " → ",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: formatBytes(lastAuto.after) }),
      lastAuto.freed > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        "，释放 ",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: formatBytes(lastAuto.freed) })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: "，没有可回收的垃圾" }),
      ` · 耗时 ${lastAuto.durationMs < 1 ? "<1" : Math.round(lastAuto.durationMs)} ms`
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-panel", ref: panelRef, role: "dialog", "aria-label": "DSH 服务堆内存详情", style, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-panel-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-panel-title", children: "DSH 服务 · 堆内存" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-badge", style: { background: level.color }, children: level.label })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-big", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-big-used", style: { color: level.color }, children: formatBytes(memory.heapUsed) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "hm-big-total", children: [
        "/ ",
        formatBytes(heap.heapSizeLimit),
        " 上限"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-big-pct", style: { color: level.color }, children: formatPercent(ratio) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "hm-bar", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "hm-bar-fill", style: { width: `${pct}%`, background: level.color } }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { className: "hm-grid", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "已用堆内存 heapUsed" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: formatBytes(memory.heapUsed) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "堆上限 heap_size_limit" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: formatBytes(heap.heapSizeLimit) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "已申请堆 heapTotal" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: formatBytes(memory.heapTotal) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "常驻内存 RSS" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: formatBytes(memory.rss) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "外部内存 external" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: formatBytes(memory.external) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "ArrayBuffers" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: formatBytes(memory.arrayBuffers) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-gc-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "hm-gc", onClick: onGc, disabled: gcBusy || !gcOn, title: "对 DSH 服务进程执行一次同步 full GC，回收没有引用的对象", children: gcBusy ? "GC 执行中…" : "手动释放内存（GC）" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-gc-hint", children: "同步 full GC · 约 0.1–0.5 秒" })
    ] }),
    gcText && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: gcClass, role: "status", children: gcText }),
    !gcOn && !gcResult && !gcError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: gcClass, children: "当前运行时未暴露 GC 接口" }),
    auto && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-auto", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-auto-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-auto-title", children: "自动清理（堆占用达到阈值时自动 GC）" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "hm-switch",
            role: "switch",
            "aria-checked": autoOn,
            "aria-label": "自动清理开关",
            title: autoOn ? "点击关闭自动清理" : "点击开启自动清理",
            disabled: autoBusy || !gcOn,
            onClick: () => onAuto({ enabled: !autoOn }),
            children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {})
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-thresholds", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "触发阈值" }),
        THRESHOLD_PICKS.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "hm-th",
            "aria-pressed": Math.abs(auto.threshold - t) < 1e-9,
            title: Math.abs(auto.threshold - t) < 1e-9 ? `当前阈值 ${Math.round(t * 100)}%` : `设为 ${Math.round(t * 100)}%（约 ${formatBytes(t * data.heap.heapSizeLimit)}）`,
            disabled: autoBusy || !gcOn,
            onClick: () => onAuto({ threshold: t }),
            children: [
              Math.round(t * 100),
              "%"
            ]
          },
          t
        )),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { marginLeft: "auto" }, children: autoOn ? `每 ${Math.round(auto.intervalMs / 1e3)} 秒检查` : "已关闭" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `hm-auto-stat${autoText && autoError ? " is-err" : ""}`, role: "status", children: [
        autoText || (autoOn ? `已自动清理 ${auto.runs} 次${auto.runs > 0 ? `，累计释放 ${formatBytes(auto.totalFreed)}` : "，尚未触发"}` : "自动清理已关闭，仍可手动释放"),
        autoText && auto.runs > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          " · 累计 ",
          auto.runs,
          " 次 / ",
          formatBytes(auto.totalFreed)
        ] })
      ] })
    ] }),
    visibleSpaces.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "hm-section", children: "V8 堆空间明细（已用 / 容量）" }),
      visibleSpaces.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SpaceRow, { space: s, color: level.color }, s.name))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-foot", style: { display: "block" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        "PID ",
        data.pid,
        " · 运行 ",
        formatDuration(data.uptime)
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        "Node ",
        data.versions?.node,
        " · V8 ",
        String(data.versions?.v8 || "").replace(/-electron\.\d+$/, "")
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "hm-legend", children: LEVELS.map((l) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { background: l.color } }),
      l.label,
      " ",
      l.key === "ok" ? "<60%" : l.key === "danger" ? "≥88%" : `${Math.round(l.min * 100)}%`
    ] }, l.key)) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-foot", style: { borderTop: "none", paddingTop: 0, marginTop: 6, display: "block" }, children: [
      "占满 V8 堆上限时服务会以 OOM（退出码 134）退出。",
      nextText,
      "。每 1.5 秒刷新。"
    ] })
  ] });
}
function HeapMeter() {
  const [data, setData] = (0, import_react.useState)(null);
  const [error, setError] = (0, import_react.useState)(null);
  const [open, setOpen] = (0, import_react.useState)(false);
  const [pos, setPos] = (0, import_react.useState)(null);
  const [gcBusy, setGcBusy] = (0, import_react.useState)(false);
  const [gcResult, setGcResult] = (0, import_react.useState)(null);
  const [gcError, setGcError] = (0, import_react.useState)(null);
  const [autoBusy, setAutoBusy] = (0, import_react.useState)(false);
  const [autoError, setAutoError] = (0, import_react.useState)(null);
  const gcBusyRef = (0, import_react.useRef)(false);
  const autoBusyRef = (0, import_react.useRef)(false);
  const pillRef = (0, import_react.useRef)(null);
  const panelRef = (0, import_react.useRef)(null);
  (0, import_react.useEffect)(() => {
    let alive = true;
    let timer = null;
    const tick = async () => {
      try {
        const resp = await fetch(API_URL, { cache: "no-store" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json = await resp.json();
        if (!alive) return;
        setData(json);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setError(String(e?.message || e));
      } finally {
        if (alive) timer = setTimeout(tick, POLL_MS);
      }
    };
    tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, []);
  const runGc = (0, import_react.useCallback)(async () => {
    if (gcBusyRef.current) return;
    gcBusyRef.current = true;
    setGcBusy(true);
    setGcError(null);
    try {
      const resp = await fetch(API_URL, { method: "POST", cache: "no-store" });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) throw new Error(json?.error || `HTTP ${resp.status}`);
      setGcResult(json);
      if (json.snapshot) {
        setData(json.snapshot);
        setError(null);
      }
    } catch (e) {
      setGcError(String(e?.message || e));
    } finally {
      gcBusyRef.current = false;
      setGcBusy(false);
    }
  }, []);
  const toggle = (0, import_react.useCallback)(() => {
    setOpen((v) => {
      const nextOpen = !v;
      if (!nextOpen) {
        setGcResult(null);
        setGcError(null);
      }
      return nextOpen;
    });
  }, []);
  const setAuto = (0, import_react.useCallback)(async (patch) => {
    if (autoBusyRef.current) return;
    autoBusyRef.current = true;
    setAutoBusy(true);
    setAutoError(null);
    try {
      const resp = await fetch(API_URL, {
        method: "POST",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "config", ...patch })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) throw new Error(json?.error || `HTTP ${resp.status}`);
      if (json.snapshot) {
        setData(json.snapshot);
        setError(null);
      }
      if (json.warning) setAutoError(`已生效但未能保存：${json.warning}`);
    } catch (e) {
      setAutoError(String(e?.message || e));
    } finally {
      autoBusyRef.current = false;
      setAutoBusy(false);
    }
  }, []);
  const place = (0, import_react.useCallback)(() => {
    const pill = pillRef.current;
    const panel = panelRef.current;
    if (!pill) return;
    const r = pill.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pw = panel?.offsetWidth || 320;
    const ph = panel?.offsetHeight || 380;
    let left = r.right - pw;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    let top = r.top - ph - 10;
    if (top < 8) top = Math.min(vh - ph - 8, r.bottom + 10);
    setPos({ left: Math.round(left), top: Math.round(top) });
  }, []);
  (0, import_react.useLayoutEffect)(() => {
    if (!open) return void 0;
    place();
    const onDown = (ev) => {
      const t = ev.target;
      if (pillRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        setOpen(false);
        pillRef.current?.focus?.();
      }
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place, data]);
  const ratio = data ? data.heap.ratio ?? (data.heap.heapSizeLimit > 0 ? data.memory.heapUsed / data.heap.heapSizeLimit : 0) : 0;
  const level = levelOf(ratio);
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  const online = !!data;
  const pulse = online && level.key === "danger";
  const offline = !online || !!error && !data;
  let valueText;
  if (offline) valueText = error ? "离线" : "读取中…";
  else valueText = `${formatBytes(data.memory.heapUsed)} · ${formatPercent(ratio)}`;
  const title = offline ? `DSH 服务堆内存${error ? `（${error}）` : ""}` : `DSH 服务堆内存 ${formatBytes(data.memory.heapUsed)} / ${formatBytes(data.heap.heapSizeLimit)}（${formatPercent(ratio)}，${level.label}）· 点击查看详情`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "hm-ok", "data-heap-meter": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { "data-heap-meter-style": "", children: STYLE }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        ref: pillRef,
        type: "button",
        className: `hm-pill${offline ? " hm-offline" : ""}`,
        "data-level": offline ? "offline" : level.key,
        "data-ratio": online ? ratio.toFixed(4) : "",
        "aria-label": title,
        "aria-haspopup": "dialog",
        "aria-expanded": open,
        title,
        onClick: toggle,
        children: [
          online ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RingIcon, { percent: pct, color: level.color, pulse }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-dot" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-label", children: "堆内存" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "hm-value", style: online ? { color: level.color } : void 0, children: valueText })
        ]
      }
    ),
    open && online && (0, import_react_dom.createPortal)(
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        DetailPanel,
        {
          data,
          level,
          panelRef,
          style: { left: pos?.left ?? -9999, top: pos?.top ?? -9999 },
          onGc: runGc,
          gcBusy,
          gcResult,
          gcError,
          onAuto: setAuto,
          autoBusy,
          autoError
        }
      ),
      document.body
    )
  ] });
}
function apply(ctx) {
  const slots = ctx?.slots ?? ctx?.get?.("slots");
  if (!slots || typeof slots.register !== "function" || typeof slots.inject !== "function") {
    console.warn("[dsh-heap-meter] 拿不到 slots 服务，界面未注册");
    return;
  }
  slots.inject(SLOT, () => slots.register(
    { name: SLOT, id: ENTRY_ID, order: 10, label: "堆内存监视器" },
    HeapMeter
  ));
}
var index_default = { name, inject, apply };

return module.exports; } });
