# 借鉴评估：dsh-imagegen 可吸收的优点

> **历史资料**。以下计划、状态与示例仅反映当时的设计。当前实现见[功能清单](../features.md)和源码，后续提案见[路线图](../roadmap.md)。

> 对比对象：`E:\github\dsh-imagegen`（`@dickpy/dsh-imagegen` v1.27.2 / `90a2fce`，TS/TSX，153 个源码文件约 5 万行，33 个运行时依赖）。
> 对比基线：本仓库 main `0b9a761`（2026-12-23 拉取最新后复核；0.32.0，lib 50 文件约 5.98 万行、客户端 82 文件约 2.88 万行，40 个测试文件 / 261 项测试）。
> 本文只做**评估与设计建议**，不代表已排期。
> 原则：保留我们「零运行时依赖、付费必确认、append-only 历史、宿主能力可缺失降级」四条底线。

## 结论摘要

| 编号 | 借鉴项 | 优先级 | 工作量 | 是否改架构 | 状态 |
| --- | --- | --- | --- | --- | --- |
| A1 | HTTP 请求准入校验（loopback / Origin / peer / 远端显式开关） | P0 | S | 否 | 已完成（批次 1） |
| A2 | 结果图下载超时独立配置 + 已生成结果保全 | P0 | S | 否 | 已完成（批次 1） |
| A3 | 不解码读取图片尺寸并写入历史 | P1 | S | 否 | 已完成（批次 1，提前到批次 1） |
| A4 | 生成血缘（`parentId` / `threadId`）+ 完成态单张重做 | P1 | M | 否 | 已完成（批次 2） |
| A5 | 区域标注作为「局部修改」的空间补充（不引入节点图） | P1–P2 | M | 否 | 待批次 3 |
| A6 | Provider 能力目录 + 协议探测 + 渠道参数透传 | P2 | L | 否（新增 Provider 时做） | 待批次 3 |
| A7 | 交互级 DOM 冒烟测试 | P2 | M | 否 | 已完成（批次 3） |
| — | 无限画布（整块） | 暂不做 | XL | 是（不建议） |
| — | 宿主内部包依赖 / 自更新 / 订阅渠道 / 对象存储同步 / PPT / 电商套图 | 不吸收 | — | — |

---

## 1. 对方的能力盘点（与借鉴判断相关部分）

| 模块 | 文件 | 说明 | 判断 |
| --- | --- | --- | --- |
| 请求准入 | `src/remote-access.ts` | `isLoopbackRequest` 校验 socket 地址 + Host + `Sec-Fetch-Site` + Origin；远端只读，写操作要求 profile 级 `trusted-host` + Connection `admit()` owner peer | **值得学** |
| 下载超时 | `src/download-timeout.ts` | 独立设置项，默认 60s，硬钳 10–600s；报错说明当前预算 | **值得学** |
| 图片尺寸 | `src/image-dimensions.ts` | 只读 PNG/GIF/WebP/JPEG 头取宽高，不解码像素 | **值得学** |
| 迭代链 | `src/protocol.ts`（`IterationMeta`）+ `src/routes.ts` | `parentId` / `parentImageIndex` / `threadId`；历史按链分组，可从旧版本分支；保存图生图输入参考图 | **值得学** |
| 单任务重做 | `src/task-queue.ts:85` + `TASK_API.retry` | 按任务 id 用原请求重提交，不改其他任务 | **值得学，但必须走确认令牌** |
| 区域标注 / 遮罩 | `src/client/MaskEditor.tsx`、`CanvasWorkspace.tsx` | 透明 PNG 遮罩、笔刷/擦除/撤销，只发给支持原生 mask 的协议 | **部分学**（我们无 mask Provider） |
| 模型目录 | `src/model-catalog.ts`、`src/protocol.ts:83` | 模型 family→能力表；按 URL 自动判断 Images / Chat Completions / Gemini 原生；`/models` 双探测 | 接新 Provider 时学 |
| 渠道参数 | `src/routes.ts`、`src/engine.ts` | 渠道级「额外请求参数 JSON」，按字段合并，优先级 自动 < 渠道 < 显式 | 接新 Provider 时学 |
| 无限画布 | `src/client/CanvasWorkspace.tsx`（4931 行）、`src/canvas-store.ts`（695 行） | 图片/文本/配置/文件节点、连线、标注卡片、草图、海报编辑、图层拆分、presence | **不整块搬**，见第 4 节 |
| 存储 / 更新 / 诊断 | `src/storage-sync.ts`、`src/updater.ts`、`src/diagnostics-store.ts` | S3 兼容同步、GitHub Release 自更新、脱敏诊断 | 不吸收（理由见第 5 节） |
| 测试形态 | `scripts/*-preview.tsx`、`scripts/*-dom-e2e.mjs` | 每个面板独立预览挂载 + DOM 断言 | **值得学**（轻量版） |

---

## 2. 能力矩阵：我们已有什么、缺什么

| 能力 | 我们 | 对方 | 备注 |
| --- | --- | --- | --- |
| 生成前确认 + 预算 | 完整（preview → confirmToken，kind 隔离、409 重校验、Agent 审批） | 未见等价强制确认 | **我们的优势，任何借鉴都不能绕开** |
| 历史持久化 | append-only JSONL + 墓碑 + 压缩 | `index.json` 整体读改写 | 我们更稳，保持 |
| 生成耗时展示 | 历史 `ms` + 结果卡显示 | 完成态角标 + 历史保留 | 已覆盖 |
| A/B 对比 / AI 评图 | `history/compare` + `image-review.js` | 多模型并列对比 + CompareDrawer | 我们已有 AI 对比；多模型对比依赖多渠道，暂缓 |
| 收藏 / 标签 / 分类 | 历史 favorite、素材库分类、自动整理 | 画廊文件夹 / 标签、历史分类（3 层） | 已覆盖主要场景 |
| 单张重试 | 仅失败记录可「重试」（整条记录，走 `history-retry` 确认） | 任意卡片可「重新生成」，位置不变，不影响其他卡 | **缺口：完成态不能单张重做** |
| 图生图血缘 | 历史有 `projectId` / `shotId` / `sessionId`，无通用 `parentId` | `parentId` / `parentImageIndex` / `threadId` | **缺口：结果「用于修改」后无链路** |
| 下载超时 | 硬编码 120s（`lib/providers/ark-seedream.js:221`） | 用户可配 10–600s，独立于生成请求 | **缺口** |
| 图片实际尺寸 | 不记录 | 记在每条 image，UI 显示 | **缺口** |
| 请求准入 | 依赖宿主 `webServer` 的 `auth: 'required'` | 显式 loopback/Origin/peer + 远端只读 + 显式 trusted-host | **缺口（P0）** |
| 遮罩 / 像素级局部修改 | 不支持（Seedream 无 mask，靠指令） | 有遮罩编辑器，按协议发送 | 等 mask Provider |
| 普通文件上传 | 不支持（仅图片参考） | 画布文件节点，50MB、可执行扩展名黑名单 | 无需求，不跟 |
| 生图渠道 | 单 Provider（Ark Seedream 5.5） | 多协议 + 多厂模型 + 订阅 OAuth | Provider 扩展路线图已有，按需做 |

---

## 3. 建议吸收项（详细设计）

### A1. HTTP 请求准入校验（P0，S）

**对方参考**：`dsh-imagegen: src/remote-access.ts`

- `isLoopbackRequest`：socket 地址属于 `127.0.0.1 / ::1 / ::ffff:127.0.0.1`，Host 为本地，`Sec-Fetch-Site !== 'cross-site'`，有 Origin 时 `Origin.host === Host`。
- 远端请求默认只读；管理类写操作要求 profile 级 `remoteAccess: trusted-host` 且 DSH `Connection.admit()` 返回浏览器 owner peer。
- 不信任请求头推断出的“可信”，信任只来自 profile 配置。

**我方现状**：

- `lib/index.js:1877` 只调用 `ctx.webServer.register({ kind: 'prefix', path, handler })`。
- `lib/http.js:443` 的 `createHandler` 入口直接进入路由分发，没有任何来源判断（文件头注释说明依赖宿主 `auth: 'required'`）。
- 一旦部署者通过反向代理或 `--public-url` 暴露宿主，且浏览器凭证可用，生成/改配置/删历史/删项目等写接口只剩宿主 Cookie 一层。

**为什么值得做**：这是付费动作 + 配置密钥（掩码显示、可覆盖）入口，纵深防御成本极低。

**落地方案**：

1. 新增 `lib/access.js`（纯 `node:` 模块，可单测）：`isLoopbackRequest(req)`、`isSameOrigin(req)`、`classifyAccess(req)`（`local` / `remote` / `rejected`）。
2. `lib/http.js` 的 handler 最前面调用 `classifyAccess`：
   - 非 loopback 或跨站 → 仅放行只读白名单（`GET /state`、`GET /config`、`/file` 等），其余返回 403。
   - 允许配置项（沿用我们的 `config.json`，不引入宿主 profile 依赖）：`remoteAccess: 'read-only' | 'trusted-write'`，默认 `read-only`，只能手工改配置文件生效（不提供 HTTP 修改，避免远端改权限）。
3. 若宿主 `ctx` 提供 connection/admit（`ctx.get('connection', false)` 或 `ctx.reflect.get`），在 `trusted-write` 下额外要求浏览器 owner peer；拿不到则保持拒绝写操作。

**风险 / 约束**：

- 桌面端 `dsh-app://app` 经 IPC 转发：Host/Origin 可能与浏览器不同，需要按实际报文放行（先用日志观察再定规则），单测覆盖 `Host: 127.0.0.1:port`、`Origin: dsh-app://app`、无 Origin 的 fetch 等情况。
- 不改变 Agent 工具路径（同进程调用，不经 HTTP）。

**验收**：新增 `tests/access.test.mjs`；伪造跨站 Origin / 非本地 Host 的 POST 返回 403；本机同源 GET/POST 行为不变；现有 261 项测试全绿。

---

### A2. 结果图下载超时独立配置 + 已生成结果保全（P0，S）

**对方参考**：`dsh-imagegen: src/download-timeout.ts`（默认 60s，硬钳 10–600s，报错写明预算与设置入口）。

**我方现状**：

- `lib/providers/ark-seedream.js:216-231` 的 `downloadUrl` 固定 `120_000`，与 `providerCfg.timeoutSec`（整次生成 180s）无关，也没有 UI 设置。
- 下载失败时 `runOne` 进入 catch，历史被标记 failed，但上游任务已经计费，结果 URL 没有保留（`lib/engine.js:532-542` 只写 `status/error/ms`）。

**落地方案**：

1. Provider 契约增加可选配置项 `downloadTimeoutSec`（默认 60，钳 10–600），写进 `ark-seedream.js` 的 `configDefaults` / `configLimits`，`ConfigModal` 自动渲染限制项；`downloadUrl` 读它，而不是 `120_000`。
2. 下载失败时把上游返回的临时 URL 写入历史补丁（`resultUrls` / `remoteUrls`），错误文案保留“已生成但下载失败”，提供“重试下载”动作（只重新下载并 `saveOutput`，不重新请求上游，因此**不产生费用，无需确认令牌**；但接口仍要鉴权并校验记录归属）。
3. 拿到字节后记录实际尺寸（见 A3）。

**风险**：上游 URL 通常有短期有效期，历史里要标注“可能已过期”；重试下载仍走同一 Provider 的下载函数（含重试）。

**验收**：mock Ark 返回慢速/失败的图片 URL，断言：超时值可配；失败历史保留 URL 与 `downloadFailed` 标记；重试下载成功后记录变 `done` 且不触发新生成请求。

---

### A3. 不解码读取图片尺寸并写入历史（P1，S）

**对方参考**：`dsh-imagegen: src/image-dimensions.ts`（只读文件头，支持 PNG / GIF / WebP / JPEG，带 100000 上限校验）。

**我方现状**：

- 历史记录只保存输出文件路径、`ms`、`meta`（Provider 原样透传），不保存宽高。
- 结果卡与历史无法核对“请求 2K / 16:9，上游实际给了什么尺寸”。

**落地方案**：

1. 新增 `lib/image-meta.js`：`readImageSize(buf)` 用 `node:` 解析头部（约 60 行，零依赖）。
2. 在 `lib/engine.js` 的 `saveOutput` 之后调用，把 `{ width, height }` 合并进历史补丁（例如 `filesMeta: [{ width, height }]`，避免破坏现有 `files: string[]` 与 `GET /file?h=&i=` 契约）。
3. 结果卡 / 历史详情显示实际像素；若与 `plan.resolution` / `aspect` 明显不符，只展示不拦。

**约束**：历史是 append-only，宽高作为补丁追加即可，不需要迁移旧记录；旧记录无尺寸时不显示。

**验收**：对 PNG/JPEG/WebP/GIF 各取一张断言宽高；截断/非图片字节返回 `null` 且不影响生成落盘。

---

### A4. 生成血缘 + 完成态单张重做（P1，M）

**对方参考**：

- `dsh-imagegen: src/protocol.ts:1361` `IterationMeta { parentId?, parentImageIndex?, threadId? }`，历史按 `threadId` 分组展示，可按旧版本继续分支。
- 卡片「重新生成 / 重试」只重做该卡片，保留原任务的其他结果与位置（`TaskQueue.retry(id)` 复用原 `request`）。
- 图生图输入参考图会保存进历史，刷新后可恢复（上限 10MiB/张、30MiB 合计）。

**我方现状**：

- 「用于修改」（`src/client/workbench/ResultsPanel.js:181`）会把结果放进创作台原图槽位，但生成出的新记录不带来源 id。
- 历史已有 `projectId` / `shotId` / `sessionId`（新提交另有 `inheritedFrom`，但那是「参数继承来源」，不是图片血缘），缺图片级 `parentId` / `threadId`。
- `POST /history/:id/retry`（`lib/http.js:940-1030`）只针对整条历史记录重建计划，且卡片上仅 failed 记录有「重试」；done 记录要重做只能手动复用参数再生成。

**落地方案**：

1. **血缘字段**（append-only 补丁）：
   - 计划阶段（`planGeneration`）接受 `parentHistoryId`、`parentImageIndex`、`threadId`；由服务端在 `plan` 上校验并带入 `runOne` 的 `base`。
   - 首次生成 `threadId = historyId`；由某条结果「继续修改」时沿用其 `threadId`（没有则用父 id）。
   - 历史列表与弹窗按 `threadId` 折叠成链，链内显示版本；不改现有 `queryHistory` 默认返回结构，前端分组。
   - 角色/素材/项目来源继续沿用现有 `projectId` / `shotId` / `source`，不另起一套。
2. **任务内单张重做**：
   - 引擎已有 `job.items` 与 `startPlannedJob` 拆分 N 次请求。新增端点 `POST /job/:id/retry-item/:index`（或 `POST /job/:id/items/:index/retry/preview` + `retry`），语义与 `history-retry` 一致：preview 返回提示词与 `confirmToken`，confirm 后只重跑该 item，新结果替换该位并在历史里追加新记录（旧记录保留，通过 `parentId` 关联）。
   - 新记录同样写 `jobId`、`index`，前端位置不变。
   - 同步改造 `ResultsPanel`：done 状态增加「重新生成」，失败卡片「重试」走同一条预览确认流程（现在是复用原提示词，确认弹窗已存在，保持）。
3. **参考图可恢复**：图生图历史保存输入参考图摘要（不存 base64 到确认令牌；历史可落 `refs` 现有字段），超限时只保留父版本引用，与对方策略一致。需评估磁盘占用后决定是否做，可作为独立子项。

**为什么不能直接照抄**：对方的 `TASK_API.retry` 直接重提交，我们不接受任何绕过确认的付费路径。单张重做必须生成新的 `confirmToken`（kind 新增 `job-item-retry`，不要复用 `history-retry`，避免确认对象混淆），并在确认时校验 provider/model/prompt 未变，否则 409。

**验收**：

- 生成 2 张 → 只重做第 2 张 → 第 1 张不变、第 2 位更新、历史两条通过 `threadId` 关联；
- 未确认直接 POST retry 返回 400；确认后修改 provider/model 再确认返回 409；
- 取消重做不记 `failed`（沿用 `completed/failed/cancelled` 三计数）。

---

### A5. 区域标注：局部修改的空间补充（P1–P2，M）

**对方参考**：`dsh-imagegen: src/client/MaskEditor.tsx`（透明 PNG 遮罩导出，只向支持原生 mask 的协议发送，不支持时明确报错）；画布里的标注框 + 挂提示词卡片。

**我方现状**：`MODES` 有「局部修改」，但 Seedream 不支持 mask，提示词里只能文字描述区域；`docs/roadmap.md` 已把 mask Provider 列为待评估。

**建议**：

- **不引入画布**，只把“空间定位”做成局部修改模式的一个可选增强：
  - 参考图/原图上允许画矩形/框选区域（可多个），每个框附一句修改要求；
  - 生成时把区域信息转成结构化描述追加到 `fullPrompt` / `apiPrompt`（如“仅修改左上区域（x%,y%,w%,h%）：……”），并在历史 `annotations` 里保存，可复用；
  - 接入支持 mask 的 Provider 后，再将同一份标注导出为透明 PNG 走原生 mask。
- 依赖：提示词模板与 Provider 能力判断（`caps.supportsMask`），无 mask 能力时不显示“像素级精准”承诺。

**验收**：无 mask Provider 时生成请求体与现有格式兼容（只多提示词描述）；有 mask Provider 时上传 mask 字段；历史可回放标注。

---

### A6. Provider 能力目录 + 协议探测 + 渠道参数（P2，L）

**对方参考**：`src/model-catalog.ts`、`src/protocol.ts:83 resolveChannelProtocol`、`src/engine.ts` 的 `withTransientRetry`、`src/routes.ts` 的 extra body 合并。

**只有在我们决定扩展第二个 Provider 时才做**，先记录要点：

- 每个 model family 一张能力表（是否支持 edit / 画幅 / 水印 / prompt_extend / 遮罩 / 透明底），前端徽标与请求整形共用一份。
- 按 `apiUrl` 自动或手动选择协议（Images / Chat Completions / Gemini 原生），端点规范化（`/v1` → `/v1beta`）。
- 模型探测同时请求 `/models` 与 `/models?kind=image`，兼容不同网关的能力标记。
- 渠道级「额外请求参数 JSON」逐层合并：自动参数 < 渠道参数 < 显式工具参数；显式参数只覆盖同名字段。
- 重试只针对瞬态错误（429/5xx/网络），区分“请求未被接受”和“可能已计费”，后者不自动重试——这点对方在 `src/engine.ts:65-83` 已有显式处理，接入新 Provider 时直接沿用该分类思路。

**约束**：保持我们现有 Provider 契约 `{ id, label, capabilities, configDefaults, configLimits, validateConfig, generate }`，在 `capabilities` 上扩字段，不改成依赖宿主配置库的形态。

---

### A7. 交互级 DOM 冒烟（P2，M）

**对方参考**：`scripts/*-preview.tsx` + `scripts/*-dom-e2e.mjs`：每个面板可独立挂载、构造 fixture，再用浏览器跑 DOM 断言（历史分组、引用拖放、生成进度等）。

**我方现状**（拉取 main 后已复核）：

- 已有 `tests/client-render.test.mjs`：用 `vm` 加载已构建 `lib/client.js`，用假 React 调入口组件，捕获渲染期同步抛错（1 个用例）。
- 已有 `tests/browser/boot-smoke.mjs`：验证客户端装载与 slot 注册。
- 仍缺的是**交互级断言**：点击槽位、打开确认弹窗、提交/取消、单张重做后的状态变化等，由人工走查（`docs/archive/qa/ui-audit-2026-12-21/report.md`、`docs/qa/ui-clickthrough-2026-12-21/`）覆盖。

**建议**：

- 在现有 `client-render.test.mjs` 的假 React 基础上扩展最易回归的交互用例（如确认弹窗参数展示、单张重做触发参数），尽量继续零浏览器依赖；复杂交互再考虑可选 Playwright。
- 浏览器驱动若引入，仅作为 devDependency，并在未安装时打印 SKIP，不影响 `npm test`。
- 优先覆盖：确认弹窗参数展示、单张重做流程（配合 A4）、参考槽位切换。

---

### A8. 已覆盖 / 低价值的小项（结论：不跟）

| 对方小项 | 我们的结论 |
| --- | --- |
| 生成耗时角标 | 已有（`ms` 写入历史，结果卡显示） |
| 提示词放大编辑器 | 评估 UX 走查时再看，非技术差距 |
| `Alt+Shift+H` 隐藏图片预览 | 隐私演示场景，低优先，可顺手做 |
| 生图时接管左侧栏 | 依赖宿主 client-ui，不符合我们可选降级路线 |
| ImgBB 图片分享 / 生图统计分享卡 | 非核心，低优先；统计我们已有用量汇总 |
| 模板来源同步 / 收藏 | 已有模板与收藏，不重复 |
| 生图失败后自动切换编辑模型 | 依赖 `imageModels` 目录；接入多 Provider 后再看 |

---

## 4. 无限画布专项结论

**对方是什么**：`CanvasWorkspace.tsx` 4931 行 + `canvas-store.ts` 695 行 —— 节点图（图片 / 文本 / 配置 / 文件节点）、连线即参考图、区域标注卡片、草图、遮罩、图层拆分、海报文字编辑、Agent 画布工具、presence。

**与我们的关系**：

- 我们的「项目 + 分镜 + Director run」是**线性、可复现、走确认与预算**的批量流程；画布是**探索式、多分支迭代**，没有固定镜头顺序。两者互补但不重叠。
- 整块搬的成本与冲突：TSX + CSS Modules + 宿主 `client-ui` 依赖 vs 我们的 `React.createElement` 单 bundle；画布每个生成节点还要重新接我们的 preview→confirm 闸门、预算、历史与 Agent 来源；文件节点要引入任意文件上传（40+ 扩展名白名单、50MB 限制、可执行扩展名黑名单、安全审计）。

**如果未来产品明确要“探索式多分支迭代”**，先做最小版本：

1. 只做图片节点 + 文本节点 + 连线（上游图片即参考图）+ 从节点发起生成（必经 preview→confirm）；
2. 结果节点写历史，带 `parentId`/`threadId`（复用 A4）；
3. 不做文件节点、标注卡片、海报编辑、图层拆分、presence、Agent 画布工具；
4. 节点配置直接引用 `presetId`，不复制渠道/参数。

**当前建议**：不做。先把 A1–A4 做完，并观察“单张重做 + 迭代链”是否已能覆盖大部分探索需求。

---

## 5. 明确不吸收的能力与理由

| 对方能力 | 不吸收理由 |
| --- | --- |
| 运行时依赖 `@deepseek-ai/*`（33 个，含 0.3.0-rc.1） | 我们以 link 安装 + 零依赖保证可移植；依赖宿主内部包会在宿主升级时碎裂 |
| 在线自更新器（GitHub Release + 宿主包管理） | 我们通过 `dsh plugin add link:` 本地安装，更新由用户控制 |
| 订阅制 OAuth 渠道（Codex / Antigravity / Grok / OpenRouter） | 绕过按量 API 计费、凭据与合规风险高；订阅登录态不稳定，非我们主路线 |
| 对象存储同步（S3/COS/OSS SigV4） | 可选功能，涉及用户密钥与出网；与备份 zip 功能重叠，等真实需求 |
| PPT 流水线、电商套图、海报文字/Logo 编辑、图层拆分 | 产品方向差异，各自都是独立大模块；不属于当前工作台定位 |
| 浏览器多设备共享存储 | 我们的数据在 DSH 宿主数据目录，天然同源访问 |
| `remoteAccess: trusted-host` 的宿主 profile 依赖 | 借鉴其思路但用我们 `config.json` 显式开关实现（见 A1），不要求宿主新增配置面 |

---

## 6. 建议实施顺序

| 阶段 | 内容 | 前置 | 产出 |
| --- | --- | --- | --- |
| Phase 0（安全 / 止血） | A1 请求准入、A2 下载超时与失败保全 | 无 | 两个测试文件；`docs/testing.md` 计数同步 |
| Phase 1（体验 / 可追溯） | A3 图片尺寸、A4 血缘 + 单张重做 | A4 需要先确认 `/job` 接口形态 | 历史 UI 链分组、结果卡重新生成 |
| Phase 2（能力扩展） | A5 区域标注、A6 Provider 目录（接入新 Provider 时）、A7 交互级 DOM 冒烟 | A5 依赖 mask 能力评估 | 按需推进 |
| 暂缓 | 画布最小版、订阅渠道、对象存储 | 产品目标确认 | — |

每个阶段都要满足：

- 任何付费路径（包括单张重做、下载重试之外的重新生成）必须 preview → confirmToken，kind 独立；
- 不新增运行时依赖；只改 `src/client/**` 后跑 `npm run build:client`；
- 行为变更补 `tests/<area>.test.mjs`，同步 `docs/testing.md` 计数、`docs/features.md`（若用户可见）、`docs/roadmap.md`（移出已做项）；
- `npm test` + `npm run check` 全绿后再交付。

---

## 7. 风险清单

1. **A1 误杀桌面端 IPC**：`dsh-app://app` 转发的 Origin/Host 与本地 HTTP 不一致，需先用日志采集真实请求头，再定白名单；规则要可配置且默认安全。
2. **A2 上游 URL 过期**：下载重试可能因签名过期失败，文案要明确“需重新生成”；不要把重试下载算作免费成功。
3. **A4 双重计费认知**：单张重做是新生成，确认弹窗必须显示“将重新生成 1 张并计费”，预算与用量按新记录计；旧记录保留不覆盖。
4. **A4 历史膨胀**：链式重做会追加记录，需评估 `compactHistory` 阈值与前端分组性能（当前单页 10 条分组参考对方，我们按现有分页处理）。
5. **A5 期望管理**：无原生 mask 的 Provider 只能做提示词级区域描述，UI 不要暗示像素级精准。
6. **A7 测试基础设施**：优先在零浏览器的 `client-render.test.mjs` 上扩展；浏览器驱动若作为 devDependency，要在无浏览器环境自动 SKIP，不影响 `npm test`。

---

## 8. 拉取 main 后的复核记录（2026-12-23）

拉取本仓库最新 `main`（`0b9a761`，新增 4 个提交：Precision Studio v2 界面/槽位重构、工作台助手操作条与 Agent 调用可观测性增强、设计预览文档）后重新核对：

| 复核项 | 结果 |
| --- | --- |
| 缺口 A1 请求准入 | **仍存在**：`lib/http.js:443` handler 入口无来源校验，`lib/index.js:1877` 仍直接注册 prefix 路由 |
| 缺口 A2 下载超时 | **仍存在**：`lib/providers/ark-seedream.js:216-231` 仍固定 `120_000`，下载失败不保留 URL |
| 缺口 A3 图片尺寸 | **仍存在**：`lib/engine.js` / `lib/history.js` 无宽高记录 |
| 缺口 A4 血缘与单张重做 | **仍存在**：新增的 `inheritedFrom` 是参数继承元数据，不是图片血缘；`/history/:id/retry` 仍是整条记录重做 |
| A7 客户端测试 | **已改善**：新增 `tests/client-render.test.mjs`（入口组件渲染期不抛错）与 `tests/browser/boot-smoke.mjs`；交互级断言仍缺 |
| Agent 预演能力 | 新提交加入 `image_generate` 的 `dryRun` 只读预演、`maxChars/truncation/warnings` 回传与调用可观测性；A4 设计可直接复用 dryRun 思路，先预演再确认 |
| 任务与用量 | 新提交新增 `POST /jobs/clear`（清理已结束任务）与用量记录中的 `cost/costKnown` 字段；与本文借鉴项无冲突 |
| 测试基线 | `docs/testing.md` 已更新为 40 个文件 / 261 项，本文同步 |

结论：本轮拉取没有覆盖 A1–A4 任何缺口，借鉴优先级不变；A7 调整为在已新增的渲染测试上扩展，而非从零搭建。
