# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`dsh-image-workbench` 是 DSH（deepseek-harness）插件：一个 AI 生图工作台，包含多模式创作台、素材库、角色库、项目/分镜，以及面向 Agent 的聊天工具与内置创作 Skills。

> 仓库里还有一份 `AGENTS.md`（已入库，宿主会自动加载），逐文件列出了模块职责、里程碑和约定。本文件只写**操作入口**与**跨文件才能看出来的架构约束**，两者不要互相复制。

## 常用命令

```bash
npm test                                   # node --test tests/*.test.mjs（52 个文件 / 372 个用例）
node --test tests/engine.test.mjs          # 只跑一个测试文件
node --test --test-name-pattern="confirm" tests/generation-confirm.test.mjs   # 只跑匹配的用例
npm run build:client                       # 由 src/client 重新打包 lib/client.js + .map
npm run check                              # node --check lib/client.js + 校验产物与 src/client 一致
npm run smoke                              # 本地配置校验；无 Key 时打印 SKIP 并 exit 0
npm run smoke -- --require-key             # 无 Key 时 exit 2
npm run smoke -- --probe                   # 真实调用 Seedream 出 1K 图（计费）
```

没有 lint / typecheck / CI、没有运行时依赖；唯一的 devDependency 是 esbuild，用于把 `src/client` 打包成 DSH 需要的单个 `lib/client.js`。改完跑 `npm test` + `npm run check`；改客户端源码后先 `npm run build:client`（或 `npm run check` 会校验产物是否最新）。

本地安装到 DSH：`dsh plugin --profile desktop add link:E:/github/dsh-image-workbench`，然后重启 DSH 桌面端。

## 整体架构

一个包，两个半边，**Host 与 Browser 只通过同源 `fetch('/api/image-workbench/*')` 通信**：

```
lib/client.js (由 src/client 模块经 esbuild 打包的单文件浏览器 bundle, React.createElement, 无 JSX)
   │  fetch
   ▼
lib/http.js  createHandler(ctx)   手写前缀路由，ctx.webServer.register({ kind:'prefix', path:'/api/image-workbench' })
   ├─ /config /state ──► lib/config.js ──► lib/credentials.js (DSH credentials 服务)
   ├─ /compose ────────► lib/engine.js.planGeneration ──► lib/prompt.js.buildPrompts
   ├─ /workbench/generate/preview ──► lib/confirmations.js.createConfirmation
   ├─ /workbench/generate ─────────► confirmations.consumeConfirmation ──► engine.startPlannedJob
   ├─ /roles/* /history/*/retry /library/extract ─► 各自的 preview → plan → confirm
   └─ /job /jobs /job/cancel ───────► engine.getJob/listJobs/cancelJob
                                        │
                                        ▼
                              engine.runOne(plan) ──► providers/registry ──► providers/ark-seedream
                                        ├─► outputs/YYYY-MM/<id>.png
                                        └─► history.appendHistory（running → done/failed/cancelled）
```

Agent 侧：`lib/index.js` 的 `apply(ctx)` 注册聊天工具；工具调用经 `engine.runToolGeneration` 走同一条队列与历史。

`lib/index.js` 导出 `name = 'image-workbench'`、`inject = ['tools', 'webServer']`，所有注册都包在 `ctx.effect(disposer, label)` 里；可选宿主服务（`commands` / `skills` / `systemPrompt`）走 `registerOptionalService`，服务缺失时静默跳过。

## 跨文件才能看出来的约束

**付费生图必须先确认，且有两条独立路径。**
- HTTP 路径：每个生成端点都有配对的 `*/preview`，返回 `apiPrompt/fullPrompt` + 一次性 `confirmToken`（`lib/confirmations.js`，内存态、TTL 10 分钟、kind 区分、单次有效、最多 24 条）。确认令牌只存**引用/配方**，不存 base64；确认时重建计划并校验提示词、provider、model 未变，变了返回 409。
- Agent 路径：`defaults.agentConfirmBeforeGenerate`（默认 true）控制 `image_generate` / `role_manage` / `asset_manage` / `image_batch_generate`。开启后先调 DSH 原生 `ctx.approval.request()`；只有 `allowed-once` 才直接执行（复用预览阶段 prepared plan），其他情况退回 `confirmToken` 两阶段协议（返回 `pending:true, requiresConfirmation:true, confirmToken`）。
- `/image` 命令固定走预览两阶段：`/image <prompt>` 返回提示词与 `confirmToken`，`/image confirm <token>` 才提交任务；没有绕过确认的直接生成路径。

两边的 `kind` 字符串不能混用：HTTP 侧是 `workbench-generate` / `role-generate` / `role-consistency` / `asset-extract` / `history-retry`，Agent 侧是 `tool-generate` / `agent-role-generate` / `agent-role-consistency` / `agent-asset-extract` / `agent-batch-generate`，命令侧是 `command-generate`。`consumeConfirmation(token, kind)` 的 kind 不匹配返回 400。

**提示词有两份，用途不同。** `fullPrompt` 供界面展示与记录，`apiPrompt` 是真正发给模型的精简版（默认截断到 `promptMaxChars`=300，画幅以 `【画幅：x:y】` 内嵌）。所有任务与历史记录都保存这两份。角色资产生成走 2K + 完整提示词（不压缩），普通创作走压缩版。

**会话上下文是按 DSH sessionId 隔离并落盘的**（`lib/context.js` → `workbench/session-context/<hash>.json`）。客户端把当前模式/提示词/参考图摘要/选中角色同步到 `/context`，`workbench_context` 工具按会话读取；`workbench_draft_update` 改草稿后客户端轮询 `draftRevision` 应用改动。前端同步携带 `baseDraftRevision`，服务端在 base 落后时保留服务端草稿字段，避免旧同步覆盖 Agent 草稿；切换会话先完整重置草稿/槽位再恢复目标上下文。前端轮询不要改成分布式状态。

**Provider 是可插拔的**：`{ id, label, capabilities, configDefaults, configLimits, validateConfig, generate({prompt, refs, options, signal, onEvent}) }`。`capabilities` 决定可用的分辨率/画幅/格式/背景/参考图上限；`count > 1` 会拆成 N 次独立请求（Seedream 单次只出 1 张），受 `concurrency`（1–8，默认 2）限制。新增 Provider 只需实现接口并在 `lib/providers/registry.js` 注册。

**存储根目录优先级**：测试覆盖 > `DSH_IMAGE_WORKBENCH_DATA_DIR` > 指针文件 `<DSH_HOME>/image-workbench-storage.json` > 默认 `<DSH_HOME>/image-studio/`。`lib/storage.js` 的迁移是事务式的（stage → verify → rename → 切指针 → 失败回滚），改这块必须保持 `npm test` 全绿。

**API Key 解析顺序**：`workbench/config.json` → DSH credentials 服务 → 环境变量（默认 `ARK_API_KEY`）。`/config` 与 `/state` 只返回掩码 `••••<last4>` 和 `hasKey/keyHint/keySource`；备份永远不含 Key，且不含 `outputs/`。

**历史是 append-only JSONL**（`workbench/history.jsonl`），删除写 `{ id, deleted: true }` 墓碑，不就地改行；`GET /file?h=<historyId>&i=<idx>` 是取图的唯一入口。任务快照另写 `workbench/tasks.jsonl`（保留最近 200 条），`listJobs/getJob` 把活任务与持久任务合并，`recoverInterruptedTasks` 在插件加载时把残留 running 标记为中断。

**任务计数区分失败与取消**：`publicJob` 暴露 `completed` / `failed` / `cancelled` 三个独立计数，用户主动取消不得被算成失败；`engine.countItems` / `applyCounts` 是唯一的重算入口，`doneStageText` 生成混合结果的文案（如 `完成（2 张成功，1 张已取消）`）。

**角色库**：`已锁定` 角色拒绝一切参考图/生成/一致性/回滚操作（409）；删除参考图不删图，只产生版本快照供回滚；`role.persona` 不进入生图提示词，只给对话模型看。角色参考图分头像 / 全身 / 表情 / 转面板四种类型，转面板与表情图不能混入其它生成的参考组。

**客户端 bundle 约束**（源码 `src/client/` → 生成产物 `lib/client.js`）：
- 只改 `src/client/**`；运行 `npm run build:client` 生成 `lib/client.js` 与 `lib/client.js.map`，不要手改产物。
- 源码是 ESM 模块（`import/export` 带 `.js` 后缀）；DSH 只接受单文件 bundle，`scripts/build-client.mjs` 负责打包并保留 `window.__ModuleLoader__.load` 外壳。
- 生成的 `lib/client.js` 必须保留 `window.__ModuleLoader__.load({ id: 'dsh-image-workbench', factory })` 外壳与 `{ name: 'image-workbench', inject: ['slots', 'sidebarRightTabs', 'sidebarRight'], apply(ctx) }` 形状；React 保持 external（`require('react')`），组件用 `React.createElement`，**不写 JSX**；CSS 源在 `src/client/styles.css`，由 text loader 注入到 `<style id="dsh-image-workbench-styles">`。
- 客户端的 `FALLBACK_MODES`（位于 `src/client/shared/constants.js`）是 `lib/prompt.js` 里 `MODE_DEFS` 的副本，改模式必须两处同步（服务端也会通过 `/state` 下发 options）。
- 注册的 slot：`sidebar.panellist`、`main`、`sidebar.right.pane.tab`、`conversation.composer.dock`、`settings.section`、`tool.call.toolview`（每个工具一张卡片）。注册失败要 try/catch 吞掉，不能让面板白屏。

**DSH 宿主能力全部按"可能不存在"处理**：通过 `ctx.get(name, false)` / `ctx.reflect.get` 取服务（`llm`、`agentDefaultModel`、`attachments`、`credentials`、`approval`、`jobs`、`commands`、`skills`、`systemPrompt`），取不到就降级而不是抛错。所有 AI 辅助能力（提示词优化、AI 评图、参考图理解、角色 AI 助手）都走 DSH 当前对话模型，**不要引入第二套模型 Key**；图片经 DSH attachments 转成持久引用，不把 base64 写进会话日志。

## 代码约定

- Host 与 `src/client` 都是 ESM，相对导入必须带 `.js` 后缀；生成的 `lib/client.js` 是 CJS 风格工厂，不含 `import/export`。
- 只依赖 `node:` 内置模块和同目录文件，**不 import 宿主的 `@deepseek-ai/*`**（link 安装时才能免依赖解析）。
- 每个模块开头有中文 JSDoc 说明布局与不变量；用户可见文案与错误串一律中文。
- 错误用 `Object.assign(new Error(msg), { status: 400 })`，或模块内的 `fail()` / `bad()`；`http.js` 把 `error.status` 映射成 HTTP 状态并返回 `{ error, validation? }`。
- 清理副作用用 `catch { /* ignore */ }` —— 尽力而为，永不阻塞插件加载。
- 输入一律经过模块内的 `normalizeX(raw)`（`text/str/int/oneOf/isObj/clone`），不信任磁盘与 HTTP 输入。
- 落盘用 `${file}.tmp-${pid}-${rand}` + `renameSync` 原子写，`JSON.stringify(..., null, 2)`，权限 `0o600`。
- 风格：现代 JS，无分号，2 空格缩进，单引号，无 TypeScript。

## 测试

- 框架是 Node 内置 `node:test` + `node:assert/strict`，`.mjs` 文件放在 `tests/`。扁平写 `test('描述', async () => {})`，不用 `describe` / hooks；生命周期靠 `try/finally` + `cleanupRoot(dir)`。
- 集成风格：真实 HTTP handler + Provider 管线跑在临时目录和本地 mock Ark 服务上（`startMockArk`），断言落盘文件和实际请求体。
- `tests/helpers.mjs` 提供：`makeTempRoot()`（会设置 `__setRootForTest`、重置配置缓存）、`configureMockProvider(baseUrl)`、`startMockArk(handler)`、`waitForJob(getJob, id)`、`PNG_1X1`。
- 断言错误用 `assert.throws(fn, (e) => e.status === 413 && /…/.test(e.message))`。
- 需要改内部状态时用模块导出的 `__test` 对象或 `__*ForTest` 重置函数（`__setRootForTest`、`__resetConfigCacheForTest`、`invalidateLibrary`、`resetCredentialBinding` 等）。
- 行为变更要在 `tests/<area>.test.mjs` 补用例；改到测试覆盖清单时同步更新计数（当前 373 项，见 `docs/testing.md`）。
- 纯客户端逻辑（槽位、格式化、项目/配置草稿转换、角色模型与槽位计划）由 `tests/client-logic.test.mjs` 直接导入 `src/client/**` 覆盖；组件渲染依赖浏览器冒烟。

## 文档

- `README.md` — 快速概览、安装、配置、存储位置、真实冒烟；详细功能 / 测试 / 阶段记录分别见 `docs/features.md`、`docs/testing.md`、`docs/changelog.md`。
- `docs/implementation-plan.md` — 架构、API 表、M0–M60 里程碑、关键决策与风险。
- `docs/roadmap.md` — 仅记录未完成 / 待评估能力与持续验证项；新功能先看这里是否已有规划。
- `docs/image-workbench-preview.html` — 静态交互原型，不是运行时。
