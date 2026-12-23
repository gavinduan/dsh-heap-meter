# dsh-heap-meter · DSH 堆内存监视器

[![CI](https://github.com/gavinduan/dsh-heap-meter/actions/workflows/ci.yml/badge.svg)](https://github.com/gavinduan/dsh-heap-meter/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![node](https://img.shields.io/badge/node-%E2%89%A522-brightgreen)

一个 DeepSeek Harness（DSH）插件：在对话输入框底部实时显示 DSH 主机服务进程的 **V8 堆内存占用**，按占用率分色预警；点开胶囊还能看到 V8 堆空间明细、手动触发 full GC、按阈值自动清理。

> 为什么需要它：DSH Desktop 的主机服务跑在 Electron 的 Node 模式下，V8 堆上限约 4 GB，占满时进程会以 `JavaScript heap out of memory`（退出码 134）崩溃退出。堆内存监视器帮你提前看到内存逼近上限，并在需要时主动回收。

<p align="center">
  <img src="docs/hero.png" alt="胶囊与详情弹窗" width="380">
  <br>
  <img src="docs/preview-pill.png" alt="底部胶囊" width="720">
</p>

## 功能

- **实时胶囊**：显示在对话输入框最下方工具条的最右侧（内置「上下文已用」的右边），环形进度 + `堆内存 1.50 GB · 37%`，每 1.5 秒刷新一次。
- **详情弹窗**：点击胶囊向上展开（右对齐，不会超出屏幕），包含：
  - 已用堆内存 `heapUsed` / V8 堆上限 `heap_size_limit`、占比
  - 已申请堆 `heapTotal`、常驻内存 RSS、外部内存 `external`、`ArrayBuffers`
  - V8 各堆空间明细：老年代 old / 大对象 large / 代码 code / 可信 trusted / 新生代 new …（已用 / 容量）
  - 进程 PID、运行时长、Node / V8 版本
  - **手动释放内存（GC）**按钮：立即对 DSH 服务进程执行一次同步 full GC，并显示释放前后的堆内存、释放量、百分比与耗时
  - **自动清理区**：开关（默认开启）、触发阈值档位（60% / 70% / 80% / 90%）、上次清理时间与释放量、累计次数
- 按 `Esc` 或点击别处关闭详情。

### 颜色分级（`heapUsed ÷ heap_size_limit`）

| 级别 | 阈值 | 颜色 |
| --- | --- | --- |
| 正常 | < 60% | 绿 `--dsw-alias-state-success-primary` |
| 注意 | ≥ 60% | 琥珀 `--dsw-alias-state-warn-label` |
| 偏高 | ≥ 75% | 橙 `#ea580c` |
| 危险 | ≥ 88% | 红 `--dsw-alias-state-error-primary`，圆环闪烁 + 淡红底 |

<p align="center">
  <img src="docs/preview-popup.png" alt="详情弹窗" width="420">
</p>

## 安装

需要 Node ≥ 22 的 DSH Desktop（在 DSH 0.3.0-rc.4 / Node 24 / Windows 上实测）。

**方式 A：直接从 GitHub 安装**

```powershell
dsh plugin --profile desktop add github:gavinduan/dsh-heap-meter
```

`lib/client.js` 已随仓库提交，安装后无需额外构建。装好后重启 DSH（或重新加载桌面端窗口）即可在底部工具条看到胶囊。

**方式 B：克隆后本地安装**

```powershell
git clone https://github.com/gavinduan/dsh-heap-meter.git
dsh plugin --profile desktop add .\dsh-heap-meter
```

> `--profile` 换成你实际使用的 profile 名（桌面端默认为 `desktop`，也可能是 `web`）。

**卸载**：`dsh plugin --profile desktop remove dsh-heap-meter`，或在 DSH 插件管理里禁用/移除 `dsh-heap-meter`。插件不修改任何官方文件。

## 使用

- **看**：胶囊颜色随占比变化；危险时会闪烁提醒。
- **手动 GC**：点开胶囊 →「手动释放内存（GC）」。释放量取决于当前有多少**无引用**的垃圾：刚启动或内存主要被活引用持有时，释放量可能很小甚至为 0；不会缩小堆上限。
- **自动 GC**：默认每 5 秒采样一次，当堆占用 ≥ 阈值（默认 70%）且距上次自动 GC 已过冷却期（默认 20 秒）时，自动执行一次同步 full GC。每次执行后界面会显示「上次自动清理 HH:mm:ss · 前 → 后，释放 X MB · 耗时 Y ms」。
- 设置即时生效并持久化到 `~/.dsh/heap-meter/config.json`（可用环境变量 `DSH_HEAP_METER_CONFIG` 覆盖路径）。

### 自动清理配置

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 自动清理开关 |
| `threshold` | `0.7` | 触发阈值（堆占用比例），界面档位 60% / 70% / 80% / 90%，允许 0.3–0.98 |
| `intervalMs` | `5000` | 采样间隔（毫秒），允许 50–600000 |
| `cooldownMs` | `20000` | 两次自动 GC 的最小间隔（毫秒），允许 0–3600000 |

<p align="center">
  <img src="docs/preview-auto-gc.png" alt="自动清理区" width="360">
</p>

## HTTP 接口

浏览器半与 Host 半通过下面这组接口通信（挂在 DSH 的 `webServer` 上）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` / `HEAD` | `/api/heap-meter` | 只读快照：`memory`、`heap`（`heap_size_limit`、占比等）、`spaces`、`versions`、`pid`、`uptime`、`gcAvailable`、`auto`（当前配置 + `running` / `runs` / `totalFreed` / `last` / `lastError`） |
| `POST` | `/api/heap-meter` | 空 body 或 `{"action":"gc"}`：执行一次同步 full GC，返回 `{ ok, durationMs, before, after, freed, snapshot }` |
| `POST` | `/api/heap-meter` | `{"action":"config","enabled":false,"threshold":0.8,...}`：更新自动清理配置并返回新快照；非法值返回 400 |
| 其它方法 | `/api/heap-meter` | `405 Method Not Allowed`（`Allow: GET, HEAD, POST`） |

## 工作原理

DSH 服务以 Electron 的 Node 模式运行，没有 `--expose-gc`，因此没有现成的 `global.gc()`。Host 半的做法（`lib/index.js` 的 `getGc()`）：

```js
v8.setFlagsFromString('--expose_gc');
const gc = vm.runInNewContext('gc');     // 在新上下文里取到 V8 的 full GC 句柄
v8.setFlagsFromString('--no-expose_gc');
```

自动与手动 GC 共用同一个 full GC 句柄。采样只读 `process.memoryUsage()` 与 `v8.getHeapStatistics()`，不制造额外 GC 压力；GC 本身是同步的，执行期间服务主线程暂停（小堆几毫秒，1.7–2.5 GB 堆约 300 ms）。

**能释放什么、不能释放什么**

- full GC 只回收「已经没有任何引用」的垃圾对象（不再被索引的旧会话投影、临时解析结果、被替换掉的缓存等）。
- 不会、也无法释放仍被引用的对象（当前会话上下文、插件状态等），也不会缩小 V8 已分配的堆上限。
- 若内存主要被活对象持有，自动清理释放量会很小（实测一次几十 MB 或 0），无法阻止活对象持续增长导致的内存耗尽。把进度条当作预警灯即可。

## 项目结构

```
lib/index.js          Host 半：快照 / 手动 GC / 自动清理定时器与配置（纯 Node ESM，无构建）
src/client/index.jsx  浏览器半源码：对话输入框底部插槽、轮询、样式、弹窗
lib/client.js         浏览器半构建产物（随仓库提交）
scripts/build.mjs     用 esbuild 打包客户端
scripts/selftest-host.mjs   Host 自测
scripts/selftest-auto.mjs   自动 GC 自测（小堆下跑真实定时器）
cordis.patch.yml      bundle 补丁，把 dsh-heap-meter 插入 profile
docs/                 截图
```

浏览器半在 `conversation.composer.dock` 插槽注册（`order: 10`，排在内置上下文表之后），弹窗通过 `createPortal(document.body)` 渲染。

## 开发

```powershell
npm install            # 只装 esbuild（devDependency）
npm run build          # 重新生成 lib/client.js
npm test               # host 自测 + auto 自测（约 2 秒）
npm run test:host      # 仅 host 自测
npm run test:auto      # 仅自动 GC 自测（node --max-old-space-size=256）
```

修改 `lib/client.js`（或重新构建）后，DSH 的热重载会把新版本推送到页面，无需刷新；**修改 host 半 `lib/index.js` 后热重载不会自动生效**，需要在插件管理里对 `dsh-heap-meter` 先禁用再启用（或重启 DSH），无需修改官方文件。

CI（GitHub Actions，Node 22 / 24）会执行 `npm install`、`npm run build`、校验 `lib/client.js` 是否与源码一致并跑两项自测。

## 兼容性与已知限制

- 依赖 DSH 的 `webServer` 服务与 `conversation.composer.dock` 插槽、`@deepseek-ai/dsh-client-ui-slots`，仅在其他 DSH 0.3.0-rc.4 版本上做过实机验证。
- 自动 GC 以 `heapUsed / heap_size_limit`（默认 V8 上限约 4 GB）为判据，阈值针对的是相对比例而不是绝对 MB 数。
- 堆上限由 V8 根据内存与运行参数决定，本插件不修改堆上限；如需更大的堆，可在启动 DSH 前自行设置 `NODE_OPTIONS=--max-old-space-size=...`。

## License

[MIT](LICENSE) © 2026 Gavin Duan
