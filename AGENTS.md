# Repository Guidelines

## Project Overview

`dsh-image-workbench` is a DSH (`deepseek-harness`) plugin providing an AI image creation workbench: image generation through a provider adapter (Volcengine Ark Seedream 5.5), a prompt/slot composer, an asset library, a character/role library with versions and consistency checks, prompt templates, history with favorites/retry, backup/restore, and three chat tools (`image_generate`, `image_library`, `role_library`).

Two halves in one package:
- **Host half** (`lib/*.js`, Node ESM): HTTP API, chat tools, in-process job queue, provider adapter, disk stores.
- **Browser half** (`src/client/*.js` → built `lib/client.js`): modular React source bundled by esbuild into the single-file panel bundle DSH's module loader requires, three workspaces (图片创作 / 素材库 / 角色库).

Version `0.32.0`, MIT.

## Architecture & Data Flow

```
Browser (lib/client.js)
  fetch /api/image-workbench/*  (same-origin)
        │
        ▼
lib/http.js  createHandler(ctx)  — hand-rolled prefix router
  ├─ /config, /state ──► config.js ──► credentials.js (optional ctx.credentials)
  ├─ /upload-ref ──────► refs.js (workbench/tmp)
  ├─ /compose ─────────► engine.composePreview ──► prompt.buildPrompts
  ├─ /prompt/assist ───► prompt-assist.refinePrompt ──► ctx.llm.stream (DSH default model)
  ├─ /workbench/generate/preview ─► planGeneration ─► confirmations.createConfirmation
  ├─ /workbench/generate ► confirmations.consumeConfirmation ─► engine.startPlannedJob ─┐
  ├─ /roles/*/generate/preview, /roles/*/consistency/preview, /history/*/retry/preview, /library/extract/preview
  │                         ► build plan ─► confirmations.createConfirmation
  ├─ /roles/*/generate ─► role-actions.js ──┼─► engine.startTaskJob ─► FIFO queue
  └─ /job, /jobs, /job/cancel ◄─ engine.getJob/listJobs/cancelJob
                              │
                              ▼
                     engine.runOne(plan)
                       ├─ provider.generate() ─► providers/registry ─► ark-seedream.js ─► fetch(Ark API)
                       ├─ outputs/YYYY-MM/<id>.png
                       └─ history.appendHistory (running → done/failed/cancelled)
Chat tools (lib/index.js) ─► engine.runToolGeneration(normalizeToolArgs(args))
```

Key invariants:
- **Dependency-free host code**: only `node:` builtins and sibling files; never import `@deepseek-ai/*` host packages.
- **Plugins via Cordis**: `lib/index.js` exports `name = 'image-workbench'`, `inject = ['tools', 'webServer']`, `apply(ctx)`. Every registration goes through `ctx.effect(disposer, label)`; duplicate tool registration is tolerated.
- **Provider contract**: `{ id, label, description, capabilities, configDefaults, configLimits, validateConfig, generate({prompt, refs, options, signal, onEvent}) }`. Capabilities drive allowed resolutions/aspects/formats/backgrounds/maxRefs.
- **Prompt assembly**: `engine.planGeneration` resolves refs to data URIs, builds `fullPrompt` (display/record) and `apiPrompt` (compact, truncated to `promptMaxChars`, default 300, aspect embedded as `【画幅：x:y】`), validates config, then queues.
- **Confirm before paid generation**: every generation endpoint has a `*/preview` route that returns the exact `apiPrompt/fullPrompt` and a one-time `confirmToken`. Confirmation payloads store only lightweight references/recipes (no base64 image data); confirm rebuilds the plan (or re-reads the temp ref for asset extraction) and rejects with 409 if full/api prompt, provider, or model changed. Tokens are TTL 10 min, kind-scoped and single-use; missing/reused/expired tokens return 409/400. `/image` follows the same two-step flow: `/image <prompt>` returns preview + token, `/image confirm <token>` submits; it never calls the provider directly.
- **Task prompt records and persistence**: `engine` jobs expose `prompt/requirement/fullPrompt/apiPrompt/model/aspect/resolution/prompts[]`; `publicJob` returns them. Every job snapshot is appended to `<workbenchRoot>/tasks.jsonl` (`lib/tasks.js`, recent 200, compacted), and `listJobs`/`getJob` merge live jobs with persisted history; `recoverInterruptedTasks` runs on plugin apply. `runToolGeneration` now creates a persisted `tool-generate` job and waits for completion. `history` records retain `prompt/fullPrompt/apiPrompt/requirement/requestRefs`; retry rebuilds from stored fields (including custom `requirement`). Role consistency results store `fullPrompt/apiPrompt` per scene.
- **Job counters**: `publicJob` exposes `completed` / `failed` / `cancelled` as three separate counts — user-initiated cancellation must never be reported as failure. `engine.countItems` / `applyCounts` are the single place that recomputes them; `doneStageText` renders the mixed-outcome stage string (e.g. `完成（2 张成功，1 张已取消）`).
- **Agent confirmation policy**: `defaults.agentConfirmBeforeGenerate` (default true) controls all model-calling tools: `image_generate`, `role_manage` (generate/consistency), `asset_manage` (extract), `image_batch_generate`. Without `confirmToken` they validate/plan and return `{ pending:true, requiresConfirmation:true, confirmToken, apiPrompt/fullPrompt or prompts }` without calling the provider; the follow-up call with `confirmToken` consumes the token, rebuilds/verifies prompts/provider/model, and executes. `allowed-once` native approval reuses the exact prepared plan (`prepareRoleToolAction` / `prepareAssetToolAction`). `image_generate` runs via `runToolGeneration`; role/asset tools wait for their jobs by default (`wait:false` returns jobId); batch returns a `batch-generate` jobId by default (`wait:true` waits). Chat tool output/presentation includes `apiPrompt/fullPrompt/requirement/jobId`; the chat view renders a “等待确认提示词” card for pending results.
- **Agent write tools & workbench context**: `lib/agent-tools.js` implements `role_manage` (list/get/create/update/favorite/generate/consistency/addRefFromHistory/rollback), `asset_manage` (extract/saveHistory/use) and read-only `historyQuery`; `lib/index.js` registers them alongside `image_batch_generate`, read-only `workbench_context` and `image_history`. `lib/context.js` stores lightweight workbench state from `POST /context` (workspace/mode/prompt/requirement/refs/selectedRole/recentResult); the client syncs it from create/role/assets workspaces with `baseDraftRevision`, so a stale frontend sync cannot overwrite an Agent draft. Switching sessions resets draft/slots before applying the target context. Client 「带入对话」 tries formal DSH services first (`uiWorkspace`/`sessions`/`conversation.input.setDraft` + `conversation.createDrafts/addAttachments`, or `uiWorkspace.startSession` for text), falling back to the DOM composer bridge only if unavailable.
- **Consistency workflow**: `roles.consistency` stores `version` and per-result `{historyId,prompt,fullPrompt,apiPrompt,status,error,score,problems[],note}`; `recordConsistency` updates overall, `scoreConsistencyResult` saves per-image scoring and recomputes the average; `previewRoleConsistency(roleId,{prompts,merge})` supports 1–3 custom scenes and merge reruns (replace matching prompt, preserve other results). HTTP adds `POST /roles/:id/consistency/result`; preview/confirm tokens store `merge` + prompts.
- **History is source of truth for outputs**: `GET /file?h=<historyId>&i=<idx>` streams via `findHistory` → `outputAbs`; retry reuses stored `requestRefs`. History is append-only JSONL patches (`{id, deleted: true}` tombstones); never rewrite rows in place.
- **Storage**: default root `<DSH_HOME>/image-studio/` (legacy compatible); precedence: test override > `DSH_IMAGE_WORKBENCH_DATA_DIR` > pointer file `<DSH_HOME>/image-workbench-storage.json` > default. Layout: `library/<category>/`, `outputs/YYYY-MM/`, `workbench/{config.json,history.jsonl,tasks.jsonl,roles/,tmp/,prompt-templates.json}`, `.trash/`. Migration in `storage.js` is transactional (stage → verify → rename → switch pointer → rollback on failure).
- **Secrets**: API key resolution order: local `config.json` → DSH credentials service → env (`apiKeyEnv`, default `ARK_API_KEY`). Never returned by `/config` or `/state` (masked `••••<last4>`, `hasKey/keyHint/keySource`). Backup never includes keys; excludes `outputs/`.
- **Path safety**: every user-supplied path segment validated by `safeSegment` + `isInside` before filesystem access.
- **Roles**: locked (`已锁定`) roles reject ref/generation/consistency ops; deleting a ref never deletes the image file (version rollback); `role.persona` excluded from image prompts.
- **Client bundle**: source lives in `src/client/**` as ESM modules; `scripts/build-client.mjs` bundles it with esbuild into `lib/client.js` (single DSH loader artifact). The built bundle must keep `window.__ModuleLoader__.load({ id: 'dsh-image-workbench', factory })` envelope and `{ name: 'image-workbench', inject: ['slots', 'sidebarRightTabs', 'sidebarRight'], apply(ctx) }` shape; `react` stays external (`require('react')`), components use `React.createElement` (no JSX), CSS comes from `src/client/styles.css` via esbuild text loader and is injected via `<style id="dsh-image-workbench-styles">`. Client `FALLBACK_MODES` in `src/client/shared/constants.js` duplicates `MODE_DEFS` in `lib/prompt.js`; keep both in sync (server also serves options via `/state`).

## Key Directories

- `lib/` — host source (ESM) + generated browser bundle (`client.js` / `client.js.map`).
- `src/client/` — browser source modules (`shared/`, `modals/`, `workbench/`, `roles/`, `index.js`, `styles.css`).
- `lib/providers/` — provider registry and adapters (`ark-seedream.js`).
- `tests/` — Node built-in test runner suites (`*.test.mjs`) + `helpers.mjs`.
- `scripts/` — `build-client.mjs` browser bundle build/check; `smoke-seedream.mjs` smoke/validation CLI.
- `locale/` — `en.json`, `zh.json` metadata only (UI strings are hardcoded Chinese).
- `docs/` — `implementation-plan.md` (architecture, API table, milestones), `image-workbench-preview.html` (static design prototype, not runtime).

## Development Commands

```bash
npm test                 # node --test tests/*.test.mjs
npm run build:client     # rebuild lib/client.js + .map from src/client
npm run check            # node --check lib/client.js + verify bundle matches src/client
npm run smoke            # local config validation; exits 0 (SKIP) without API key
npm run smoke -- --probe # real billed Seedream 1K image probe
npm run smoke -- --require-key  # exit 2 instead of skipping when no key
```

Install for local dev (from README):
```bash
dsh plugin --profile desktop add link:E:/github/dsh-image-workbench
# or: dsh plugin --profile desktop add github:bigpangci/dsh-image-workbench
```
Restart DSH desktop after installing. Client edits require `npm run build:client` before loading; no lint/typecheck/CI.

## Code Conventions & Common Patterns

- **Style**: modern JS, no semicolons, 2-space indent, single quotes, no TypeScript. Host and `src/client` files are ESM with explicit `.js` extensions in relative imports; the generated `lib/client.js` is a CJS-style factory bundle (do not hand-edit it, edit `src/client` and rebuild).
- **File headers**: each module starts with a Chinese JSDoc block describing layout/invariants. User-facing messages and error strings are Chinese.
- **Errors**: plain `Error` with ad-hoc fields (`Object.assign(new Error(msg), { status: 400 })` or local `fail()`/`bad()` helpers), sometimes `aborted`, `retryable`, `validation`, `historyId`, `downloadFailed`. `http.js` maps `error.status` to HTTP and returns `{ error, validation? }`. Side-effect cleanup uses `catch { /* ignore */ }` — best-effort never blocks plugin load.
- **Validation**: per-module `normalizeX(raw)` using `text(v,max)`, `str`, `int`, `oneOf`, `isObj`, `clone`; never trust disk/HTTP input.
- **Persistence**: atomic writes via `${file}.tmp-${pid}-${rand}` + `renameSync`, `JSON.stringify(..., null, 2)`, mode `0o600`; append-only JSONL for history. Module-level caches invalidated by `size:mtime` signature or TTL; dynamic imports avoided.
- **Async**: `async/await` in handlers, serialized `pump()` queue in engine, `AbortController`/`AbortSignal` threaded through provider requests and job cancel; timers call `.unref()`.
- **DI / host integration**: no framework DI. Host services reached reflectively through `ctx` (`tools`, `webServer`, `logger`, `credentials`, `layout`) and must tolerate absence/late binding (e.g. `credentials.js` fallback to `config.json`/env).
- **Client state**: React hooks + tiny external store (`taskStore` with listener `Set`, `useActiveTasks`); active job ids in `localStorage` (`dsh-iwb:active-create-job:v1`, `dsh-iwb:active-role-job:v1`); no router.
- **Test hooks**: exported `__test` objects and `__*ForTest` reset helpers (`__setRootForTest`, `__setDshHomeForTest`, `__resetConfigCacheForTest`, `clearStorageCache`, `resetCredentialBinding`).

## Important Files

| Path | Role |
|---|---|
| `package.json` | Exports, `dsh` manifest, scripts (`build:client`, `check`), `engines` (`node >=22`, `dsh ^0.3.0-rc.3`), devDependency `esbuild`. `files` ships `lib` (including the built client bundle). |
| `cordis.patch.yml` | Bundle patch inserting plugin id/name `image-workbench` / `dsh-image-workbench`. |
| `lib/index.js` | Host entry: `name`, `inject`, `apply(ctx)`, tool registration, HTTP prefix registration, startup cleanup/recovery, `normalizeToolArgs`, `__test`. |
| `lib/http.js` | `API_PREFIX = '/api/image-workbench'`, `createHandler(ctx)` routes (config, storage, backup, library, file, compose, generate, jobs, history, roles, maintenance, state). |
| `lib/engine.js` | Orchestrator: `planGeneration`, `publicPlanPreview`, `promptSummaryOfPlan`, `composePreview`, `runOne`, `startJob`, `startPlannedJob`, `startTaskJob`, `getJob`, `listJobs`, `cancelJob`, `abortAllJobs`, `runToolGeneration`, `cleanupJobs`. Jobs carry prompt metadata (`prompt/fullPrompt/apiPrompt/prompts[]`). Concurrency 1–8 (default 2) per provider; `count` 1–4 split into N calls. |
| `lib/confirmations.js` | In-memory one-time confirmation tokens: `createConfirmation(kind, payload)` (lightweight recipes/refs only, TTL 10 min, max 24), `consumeConfirmation(token, kind)` (single-use; missing/expired 409, kind mismatch 400), `__peekConfirmation`, `__clearConfirmations`. |
| `lib/tasks.js` | Persistent task log (`tasks.jsonl`): `saveTask`, `listTasks`, `getTask`, `exportTaskRecords`, `importTaskRecords`, `recoverInterruptedTasks`, compaction to recent 200; merged into `engine.listJobs/getJob`; full backups include/import it. |
| `lib/context.js` | In-memory workbench context store (`setWorkbenchContext`, `getWorkbenchContext`, `workbenchContextText`); synced via `/context` and read by `workbench_context` tool. |
| `lib/agent-tools.js` | Agent write operations: `roleManage`, `assetManage`, exported `historyImageDataUrl`; role generation/consistency wait for jobs, asset extraction/save history write library entries. |
| `lib/providers/ark-seedream.js` | Seedream 5.5 adapter: `validateConfig`, `buildRequestBody`, `generate` (429/5xx retry, b64/URL download, magic-byte sniff, `ApiError`). |
| `lib/config.js` | Config schema/normalize/validate, key resolution and masking, atomic write. |
| `lib/prompt.js` | `SLOT_DEFS`, `SLOT_ORDER`, `MODE_DEFS`, `MODE_ORDER`, `STYLE_PRESETS`, `validateMode`, `flattenRefs`, `buildPrompts`. |
| `lib/prompt-assist.js` | One-shot prompt help over DSH `ctx.llm.stream` with `ctx.agentDefaultModel.currentSelection()`; no extra text-model key. Returns `{prompt, notes, model}`; 45s timeout mapped to HTTP 504; unavailable model maps to 503. |
| `lib/history.js` | Append-only JSONL merge index, query/count, soft-delete to `.trash/history`, `compactHistory`, `recoverRunningHistory`, `outputAbs`. |
| `lib/refs.js` | Ref limits (`MAX_REFS=10`, 30MB each, 48MB total), `resolveRef`/`resolveRefMeta`, temp refs, 24h cleanup. |
| `lib/roles.js`, `lib/role-actions.js` | Role CRUD/versions/rollback/import, generation kinds (`portrait` 头像, `fullBody` 全身图, `expression` 表情, `threeView` 转面板; aliases `turnaround`/`avatar`) and consistency jobs. Role asset generation skips sheet refs (转面板/表情) when clean refs exist; client 关联角色 adds all role refs (primary first, ≤ maxRefs). |
| `lib/asset-actions.js` | AI asset extraction (`POST /library/extract/preview` → `previewAssetExtract`, `POST /library/extract` → `startAssetExtractJob(options, { prepared })`): extracts outfit/hair/pose/scene/prop from a source image via `planGeneration` (1K, no watermark, optional transparent PNG) and saves the result to the local library as background job kind `asset-extract`. |
| `lib/library.js` | Legacy-compatible asset library scan (15s TTL cache) and `saveEntry/updateEntry/deleteEntry/queryLibrary`. |
| `lib/storage.js`, `lib/maintenance.js`, `lib/backup.js`, `lib/templates.js` | Storage migration, stats/cleanup, dependency-free ZIP backup/import (64MB/entry, 256MB total, 20000 entries), prompt templates. |
| `lib/paths.js`, `lib/credentials.js` | Directory resolution/precedence and credential seam. |
| `src/client/` | Modular browser source: `shared/` (react, constants, api, paths, format, slots, project/config models, ui, gallery, prompt display), `modals/`, `workbench/` (WorkbenchPanel, Shelf, SlotGrid, PromptPanel, ResultsPanel, Asset/Role workspaces, HistoryModals, Rightbar, settings, tools), `roles/role-model.js`, `session.js`, `styles.css`, `index.js`. Build with `npm run build:client`. |
| `lib/client.js` | Generated single-file DSH client bundle from `src/client/` (do not hand-edit); `lib/client.js.map` is served as source map. Pure helper logic lives in `src/client/shared/*` and `src/client/roles/role-model.js`, covered by `tests/client-logic.test.mjs`. |
| `tests/helpers.mjs` | Temp-root setup/cleanup, mock Ark HTTP server, `configureMockProvider`, `waitForJob`, `PNG_1X1`. |

## Runtime/Tooling Preferences

- **Runtime**: Node `>=22` (global `fetch`, `AbortSignal`), DSH `^0.3.0-rc.3` (`^0.3.x`). No Bun.
- **Package manager**: npm; `package-lock.json` is committed. Only devDependency is `esbuild` for `scripts/build-client.mjs`; no runtime dependencies — keep it that way.
- **Build step (client only)**: `src/client/**` is ESM source bundled to `lib/client.js` by esbuild; run `npm run build:client` after client changes. Host `lib/*.js` is shipped directly without transpilation.
- **No lint/typecheck/CI**: verification surface is `npm test`, `npm run check`, and optionally `npm run smoke`.
- **Platform**: works cross-platform (Windows-safe chmod fallbacks, `EXDEV` copy fallback); UI/server strings are Chinese.

## Testing & QA

- **Framework**: Node built-in `node:test` + `node:assert/strict`; `.mjs` ESM files under `tests/`. 40 test files + `helpers.mjs` (250 cases). No coverage config or thresholds.
- **Style**: flat `test('description', async () => { ... })`, no `describe`/hooks; lifecycle via `try/finally` with `cleanupRoot(dir)`. Integration-style: real HTTP handler/provider pipeline against temp roots and local mock Ark server (`startMockArk`), asserting on persisted files and recorded requests.
- **Fixtures**: `makeTempRoot()` (sets `__setRootForTest`, resets config cache, `loadConfig`, `invalidateLibrary`, `ensureDirs`), `configureMockProvider(baseUrl)`, `waitForJob`, `PNG_DATA_URL`/`PNG_1X1`, synthetic providers via `registerProvider`, host mocks as plain objects (`ctx.credentials`).
- **Error assertions**: `assert.throws(fn, (e) => e.status === 413 && /…/.test(e.message))`.
- **Smoke**: `npm run smoke` validates config locally (auto-SKIP exit 0 without key; `--require-key` exits 2; `--probe` calls the paid API). Never logs full keys.
- **Expectations for changes**: run `npm test` and `npm run check` after edits; edit `src/client/**` and run `npm run build:client` for client changes (never hand-edit `lib/client.js`); update/add tests for behavior changes under `tests/<area>.test.mjs`; keep the test count/coverage checklist in `docs/testing.md` (and its count in `README.md`) in sync where touched. Tool schemas/registrations live in `lib/index.js` (`__test` exports schemas); all model-calling tools must enforce `agentConfirmBeforeGenerate` and record jobs.
