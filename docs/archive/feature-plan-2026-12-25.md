# 功能规划：矩阵铺镜头、成片回流、一页一镜（2026-12-25）

> **历史资料**。以下计划、状态与示例仅反映当时的设计。当前实现见[功能清单](../features.md)和源码，后续提案见[路线图](../roadmap.md)。

- 基线版本：`0.40.0`（实施前 47 个测试文件 / 335 个用例；M1–M5 与项目模块审计修复完成后 51 个测试文件 / 367 个用例；Agent 角色 addRef 优化后 52 个测试文件 / 370 个用例；冷启动凭据刷新修复后 371 个用例；角色链路问题修复后 372 个用例）
- 文档性质：规划与设计说明；**M1 矩阵铺镜头、M2 批次与差异记忆、M3 成片回流与参考对照、M4 一页一镜与按顺序导出、M5 角色词卡已于 2026-12-25 实施，M6（可选）尚未开始**
- 合并说明：与 `origin/main`（M65–M66）合并后，「有意变化」持久化统一采用 main 的项目级 `project.intendedShotDiffs` + `acknowledgeShotDiff` / 三参 `activeShotDiffHints`；下文 M2 原计划的 `shot.intendedDiffs` 按镜头存储方案已废弃（旧数据字段不再写入）。
- 使用场景：主要自用。目标一句话：**可控角色 + 复用素材 + 一键铺出写真集 / 故事集的镜头，最后能一页一镜按顺序直接看图。**
- 前置讨论：本规划延续 2026-12-25 的插件定位讨论（优先矩阵铺镜头，其次是纯浏览/顺序导出；只交付有序图片，不做 PDF/HTML 成册）。

## 0. 结论摘要

| 编号 | 任务 | 优先级 | 工作量 | 状态 | 一句话价值 |
|---|---|---|---|---|---|
| M1 | 矩阵铺镜头 | P0 | L（4–6 天） | 已完成（2026-12-25） | 选 3–4 个轴，一次预览、一次应用，自动铺出 30+ 个规格统一的镜头 |
| M2 | 批次与差异记忆 | P1 | S（0.5–1 天） | 已完成（2026-12-25） | 一个批次的镜头可整组生成 / 删除；「有意变化」刷新后不丢 |
| M3 | 成片回流与参考对照 | P1 | M（2–3 天） | 已完成（2026-12-25） | 候选/定稿卡片一键「继续修改 / 设为镜头参考 / 设为角色基准」；结果详情能核对用了哪些参考图 |
| M4 | 一页一镜与按顺序导出 | P1 | M（2–3 天） | 已完成（2026-12-25） | 全屏一页一镜按镜头顺序翻定稿；按顺序导出 `01-标题.png` 的 zip |
| M5 | 角色词卡 | P2 | M（2–3 天） | 已完成（2026-12-25） | 角色字段旁边可选/搜索/自定义「词卡」，措辞统一、少打字 |
| M6 | 模板矩阵配方（可选） | P2 | S（0.5–1 天） | 未开始 | 把一次矩阵配方存进项目模板，下次套模板直接预填矩阵弹窗 |

工作量口径沿用 `docs/archive/iteration-plan-0.33.md`：S = 0.5–1 天、M = 2–3 天、L = 4–6 天。

**建议实施顺序**：M1 → M2 → M3 → M4 →（M5、M6 按需）。M1 是核心，M2 与 M1 同期落地体验最好；M3、M4 可独立交付。

**成本**：M1–M6 全部是本地数据组织 / UI / 导出功能，**不调用生图模型、不新增费用**；真正的生图仍然走现有「批量预览 → 确认令牌 → 预算校验 → 生成」。

## 1. 背景与目标

### 1.1 用户要什么

- 原始想法：制定可控角色，运用不同素材，一键生成写真集 / 故事集。
- 已澄清的交付形态：**一页一镜、按顺序能看，后面直接用图**（不需要 PDF/HTML 成册）。
- 现状痛点：
  - 想拍「5 套服装 × 6 个场景 = 30 个镜头」，现在只能在「分镜制作」里逐镜新增、逐镜填写服装/场景/参考，重复劳动多、规格容易不统一。
  - 成片有了以后，想把某张候选或定稿「接着改」「作为下一镜参考」「设为角色基准」，要回历史里找图再手工上传；结果详情里也看不到当时到底喂了哪些参考图。
  - 定稿散落在每个镜头里，没有一页一镜的连续查看；项目导出 zip 按历史 id 命名，不是按镜头顺序，给出去/自己看都要再整理。
  - 角色字段是自由文本，同一套措辞反复敲，角色容易漂。

### 1.2 范围与非目标

**做**：M1 矩阵铺镜头、M2 批次与差异记忆、M3 成片回流与参考对照、M4 一页一镜与按顺序导出、M5 角色词卡、M6 模板矩阵配方（可选）。

**不做**：
- 不做 PDF / HTML / 电子相册成册；
- 不接 ComfyUI / LoRA / 本地模型 / GPU 调度；
- 不做成人向内容；
- 不新增模型 Key、不引入运行时依赖（Host 只依赖 `node:` 内置模块和同目录文件）；
- 不改变现有付费确认路径（`*/preview` + 一次性 `confirmToken`）。

### 1.3 工程约束（所有任务都适用）

- 不调用模型的新功能不产生费用；生图仍走既有预览确认链路。
- 旧项目、旧备份、旧导出/导入保持兼容：新字段全部有默认值，`normalizeShot` 兜底；项目导出/导入/备份经过 `normalizeShot` 自动携带新字段。
- `apiPrompt` 默认截断在 `promptMaxChars = 300`：**轴的长描述不要塞进 prompt**，服装走结构化字段，场景/姿势文字尽量短；参考图靠结构化引用 + 引擎自动补的参考图说明。
- 用户可见文案、错误信息全部中文。
- 客户端只改 `src/client/**`，改完 `npm run build:client`，再 `npm run check`；不要手改 `lib/client.js`。
- 测试只用 mock（`startMockArk` / `configureMockProvider`），不调用真实 Seedream；行为变更补 `tests/<area>.test.mjs`，同步 `docs/testing.md` 计数与 `README.md` 计数。
- 编写顺序：服务端模块与纯函数（可单测）→ HTTP 路由 → 客户端纯逻辑（`src/client/shared/**`、`src/client/workbench/project-workspace-model.js`）→ 组件 → 测试 → 文档。

## 2. 现状盘点

### 2.1 已经有的（可直接复用）

| 能力 | 落点 | 说明 |
|---|---|---|
| 项目 + Style Bible + 角色阵容 | `lib/projects.js` | `project.characterIds`、风格字段、`outfit`、`defaultPresetId` 自动进提示词 |
| 镜头模型 | `lib/projects.js` | 每项目 ≤ 120 镜（`MAX_SHOTS`）、每镜候选 ≤ 20、每镜参考图 ≤ 10；字段含 `mode/aspect/resolution/style/requirement/outfitMode/outfit/outfitRef/refs/status/historyId/candidateHistoryIds/finalHistoryId` |
| 镜头服装解析 | `lib/engine.js`（`projectContextOf` / `outfitInputOf`） | 有 `projectId + shotId` 时自动按 `resolveOutfitPlan` 注入服装参考或服装文字；`edit/style/wardrobe` 模式忽略镜头服装 |
| 批量生成 + 付费确认 | `lib/project-batch.js`、`lib/http.js` | `POST /projects/:id/batch-generate/preview` 返回 `items/total/budget/confirmToken`；确认后才入队 |
| 参考图说明 | `lib/prompt.js` | 自动附加「【参考图说明（按上传顺序编号）】」；姿势是强约束；apiPrompt 压缩 |
| 素材库 | `lib/library.js` | 分类 `outfits/scenes/props/hairs/poses/characters`；AI 提取 / 从历史保存 |
| 角色库 | `lib/roles.js` | 头像 / 全身 / 表情 / 转面板、锁定项（face/hair/eyes/body/signature/outfit）、一致性测试、角色参考图 |
| 候选与定稿 | `ProjectShotCandidates.js`、`ProjectFinalGallery.js` | 候选池、评图、A/B 对比、定稿、定稿清单 Markdown 导出 |
| 连续审片 + 差异提示 | `ProjectReviewView.js`、`project-workspace-model.js` | 相邻镜头角色/服装/参考图差异提示，仅组件内 state |
| 结果回填 | `WorkbenchPanel.js`、`ProjectWorkspace.js` | 工作台/批量生成结束后客户端 PUT 镜头，写入 `historyId / candidateHistoryIds / status` |
| 结果操作 | `ResultsPanel.js`、`HistoryModals.js` | 「继续修改」、设为角色基准 / 角色参考图（`POST /roles/:id/refs/from-history`）、存素材 |
| 项目模板 | `lib/project-templates.js` | 7 个内置模板 + 自定义模板、导出/导入；只保存文字配方，不存图片/参考图/角色 |
| 项目导出 zip | `lib/project-transfer.js`、`lib/backup.js` | `collectProjectExportEntries` + `writeZipEntries`，定稿按 `outputs/<id>.png` 打进去 |
| Agent 工具 | `lib/creative-tools.js`、`lib/index.js` | `project_manage`、`storyboard_manage`（`shot/shots/patch` 透传新字段） |

### 2.2 缺口（对应任务）

| 编号 | 缺口 | 现状 |
|---|---|---|
| G1 | 没有「轴 → 多镜头」的组合生成 | 只能逐镜新增或用 AI 单镜起草 |
| G2 | 没有批次概念 | 无 `batchId`，不能整批查看/生成/删除；`intendedShotDiffs` 只存在内存，刷新丢失 |
| G3 | 成片回流断开 | 候选/定稿卡片不能一键变镜头参考、角色参考或继续修改；结果详情看不到 `requestRefs` |
| G4 | 一页一镜 / 顺序导出缺失 | 定稿只能网格看；项目 zip 按历史 id 命名；导出清单只有 Markdown |
| G5 | 角色字段无结构化词库 | 自由文本，措辞不统一 |
| G6 | 模板不含矩阵配方 | 模板只存 Style Bible + 文字镜头 |

## 3. 数据模型约定（M1–M3 共用）

改动集中在 `lib/projects.js` 的 `normalizeShot` / `updateShot` / `SHOT_LIMITS`，其它模块跟随：

| shot 新字段 | 类型 / 上限 | 默认 | 说明 |
|---|---|---|---|
| `roleIds` | `string[]`，≤ 3，去重 | `[]` | 本镜使用的角色（按 id）；**非空时覆盖项目阵容**；空时沿用 `project.characterIds` 前 3 个 |
| `batchId` | `string`，≤ 80 | `''` | 同一批铺出来的镜头共享一个批次 id（`mtx-…`）；手建镜头为空 |
| `axis` | `string`，≤ 200 | `''` | 轴标签文本（`角色 · 服装 · 场景 · 姿势`），便于看/筛选 |
| `intendedDiffs` | 对象：键限 `roles` / `outfit` / `refs`，值为签名字符串；序列化后 ≤ 4000 字符 | `{}` | 持久化的「有意变化」标记 |

- `SHOT_LIMITS` 增加 `batchId: 80`、`axis: 200`；`updateShot` 显式处理 `roleIds` 与 `intendedDiffs`（`updateShot` 目前只复制 `SHOT_LIMITS` 中的字符串字段，所以 `roleIds` 必须单独分支；`intendedDiffs` 按 key 合并，值传 `''` 表示删除该 key）。
- `normalizeShot` 输出上述默认值，老数据无需迁移；项目导出/导入/备份经 `normalizeShot` 自动保留。
- **有效角色规则**（服务端 `lib/project-batch.js` 与客户端 `project-workspace-model.js` 各实现一次，规则必须一致）：

  ```
  effectiveRoleIds(project, shot) = (shot.roleIds 非空 ? shot.roleIds : project.characterIds).slice(0, 3)
  ```

  角色不存在时跳过（不报错），全部不存在则无角色参考。
- **兼容风险**：旧版插件不认识新字段，用户降级后编辑镜头会把新字段丢掉。写进风险清单即可；不为此加锁。

## 4. 任务清单

### M1 矩阵铺镜头（P0 / L / 已完成 2026-12-25）

#### 目标与「好处如何体现」

- 目标：在项目「分镜制作」页点「矩阵铺镜头」，按 角色 × 服装 × 场景 × 姿势 四个轴组合出一批规格统一的镜头；先预览再应用；**不调用模型、不花钱**。
- 好处体现：
  - 30 个镜头准备时间从「30 次逐镜填写」变成「选 3 个轴 → 确认预览 → 一次应用」（目标：无模型调用，1 分钟内完成 30 镜）。
  - 生成出来的镜头在模式、画幅、风格、服装来源上天然一致，后续批量生图只确认一次预算。
  - 每个镜头带 `axis` 与 `batchId`，配合 M2 可整批生成/删除/重铺。
  - 同轴标签的镜头 prompt 只差轴变量，画面差异可控，不需要逐镜头手改提示词。

#### 使用流程（以「5 套服装 × 6 个场景」为例）

1. 进入项目 → 分镜制作 → 点「矩阵铺镜头」。
2. 角色：选 1 个角色（或不选，沿用项目角色阵容前 3 个）；服装：素材库多选 5 件；场景：素材库多选 6 个；姿势：不选（或选 2 个）。
3. 组合方式选「全组合」；底部显示「将生成 30 个镜头（项目还可添加 120 个）」。
4. 点「预览」：列表展示每个镜头标题、轴标签、服装来源、参考图数量，确认无误。
5. 点「应用到项目」：一次写入 30 个镜头（同 `batchId`），toast 提示「已添加 30 个矩阵镜头（批次 X）」。
6. 之后按现有流程「批量生成待制作」→ 预览确认 → 生成。

#### 接口

`POST /api/image-workbench/projects/:id/matrix/preview`

```json
{
  "mode": "character",
  "basePrompt": "午后的校园写真",
  "roles": ["role-xxx"],
  "outfits": { "mode": "library", "ids": ["..."], "texts": [] },
  "scenes": { "mode": "library", "ids": ["..."], "texts": [] },
  "poses": { "mode": "none", "ids": [], "texts": [] },
  "combo": "cartesian",
  "sample": 12,
  "aspect": "",
  "resolution": "",
  "style": ""
}
```

响应：

```json
{
  "ok": true,
  "total": 30,
  "applied": 30,
  "truncated": false,
  "room": 120,
  "maxNew": 60,
  "warnings": [],
  "items": [
    {
      "title": "林晚一 · 白衬衫 · 教室 · 回眸",
      "description": "午后的校园写真",
      "prompt": "午后的校园写真",
      "mode": "character",
      "aspect": "",
      "resolution": "",
      "style": "",
      "roleIds": ["role-xxx"],
      "outfitMode": "reference",
      "outfitRef": { "type": "library", "role": "outfit", "category": "outfits", "id": "l-1", "label": "白衬衫" },
      "refs": [],
      "axis": "林晚一 · 白衬衫 · 教室 · 回眸"
    }
  ]
}
```

`POST /api/image-workbench/projects/:id/matrix/apply`，请求体 `{ "items": [...] }`（1–60 项）：

- 重新校验并 `normalizeShot`；统一写入服务端生成的 `batchId`（`mtx-<base36 时间>-<4 位随机>`，≤ 80），忽略客户端自带 `batchId` 的重复值。
- 校验角色存在（`角色不存在：${id}`，400）、素材存在（`参考素材不存在：${id}`，404，复用 `getEntry` 的错误口径）、`items` 1–60（`单次最多铺设 60 个镜头`，400）；容量不足返回 409：`项目镜头容量不足：还可添加 R 个，本次尝试添加 N 个`。
- 成功返回 `{ ok: true, project, shots, batchId }`，走 `addShots`（复用现有校验与 `updatedAt`）。

#### 组合与字段映射

- 组合方式：
  - `cartesian`（默认）：全组合，顺序固定 `roles → outfits → scenes → poses`（poses 变化最快）。
  - `zip`：各轴按最长轴取模一一配对：`axis[i % axis.length]`，数量 = 最长轴长度。
  - `sample`：从全组合池中随机抽 `sample` 个（默认 12，1–60，不重复）。
- 上限：单次最多 60 个新镜头（`maxNew = min(60, room)`，`room = MAX_SHOTS - project.shots.length`）；超出时截断并在 `warnings` 里写 `超过单次上限 60，仅保留前 60 个` / `项目仅剩余 ${room} 个镜头位`；`truncated = total > applied`。
- 至少要有 `basePrompt` 或一个角色/服装/场景/姿势轴，否则 400：`请填写基础描述或至少选择一项角色 / 服装 / 场景 / 姿势`。
- 重复项：同一轴的 id / 文字去重并保持顺序，重复则 warning `已忽略重复项`。
- 字段映射：

| 轴 | 输入形式 | 写入 shot | 标题/标签 |
|---|---|---|---|
| 角色 | 多选角色库（1–3，可空 = 沿用项目） | `roleIds = [roleId]`（一个镜头一个角色） | 角色名；为空时写 `项目角色` |
| 服装 | `inherit` / `library`（素材库 `outfits`）/ `text`（每行一个） | `outfitMode: 'inherit'`；`'reference'` + `outfitRef { type:'library', role:'outfit', category:'outfits', id, label }`；`'text'` + `outfit`（≤ 500） | 素材名 / 文字 / `角色默认` |
| 场景 | `none` / `library`（素材库 `scenes`）/ `text` | `refs` 追加 `{ type:'library', role:'scene', category:'scenes', id, label }`；文字则追加到 prompt：`场景：x` | 素材名 / 文字 |
| 姿势 | `none` / `library`（素材库 `poses`）/ `text` | `refs` 追加 `{ type:'library', role:'pose', category:'poses', id, label }`；文字则追加到 prompt：`姿势：x` | 素材名 / 文字 |

- 其余固定值：`mode: 'character'`；`requirement: ''`；`aspect/resolution/style` 取请求值，留空继承项目；`description = basePrompt`；`note: ''`。
- `title` = 轴标签按 `角色 · 服装 · 场景 · 姿势`（跳过空项）拼接，截 100；`axis` = 同一标签截 200；角色/场景/姿势都没选且服装是 `inherit` 时 title = `角色写真`。
- prompt 组成：`basePrompt || \`角色写真：${角色名 || '主角'}\``，再追加文字场景/姿势：`${prompt}。场景：${scene}。姿势：${pose}`（Library 场景/姿势不写进 prompt，由参考图说明承担）；最终交给 `normalizeShot` 截 2000。
- 每镜参考图数 = 场景 + 姿势（≤ 2），远低于 `MAX_SHOT_REFS = 10`；场景/姿势的库引用 `category` 固定，不接收任意分类。
- 服装文字走 `outfit` 结构化字段（引擎通过 `outfitNote` 注入提示词），不重复拼进 prompt。

#### 服务端落点

- 新增 `lib/project-matrix.js`：`normalizeMatrixInput`、`planMatrixItems(project, input)`（纯函数，组合 + 映射 + 截断 + warnings）、`previewProjectMatrix(projectId, input)`、`applyProjectMatrix(projectId, { items })`、`__test` 导出。
- `lib/http.js`：在项目路由块（`/projects/:id/shots/batch`、`shots/:shotId` 之前）加 `matrix/preview` POST 与 `matrix/apply` POST；错误通过现有 `error.status` 映射。
- `lib/projects.js`：上文第 3 节字段与 `SHOT_LIMITS`；`updateShot` 的 `roleIds` / `intendedDiffs` 分支。
- `lib/project-batch.js`：`characterRefsForProject(project, shot)` 改为 `characterRefsFor(project, shot)`，取 `effectiveRoleIds(project, shot)` 前 3 个，跳过不存在的角色；`refsForShot` 中 character 模式：`fixed + 角色引用 + own 非角色参考`；项目阵容为空且无 `roleIds` 时回退 `ownRoleRefs`（保持现有行为）。
- `lib/http.js` `persistShotRefsFromPlan`：过滤 `auto` 引用；**character 模式不要写回 `type: 'role'` 的引用**（角色选择应落到 `roleIds`，别的模式不动），否则工作台里临时关联的角色会被固化进 `shot.refs`，让矩阵的逐镜角色规则失效。
- `lib/creative-tools.js` 的 `applyShotDraft` / `project_manage`：`shot/shots/patch` 已是透传（`additionalProperties: true`），新字段自动可用；**可选**：`storyboard_manage` 增 `action: 'matrix_preview' | 'matrix_apply'`（复用 `previewProjectMatrix/applyProjectMatrix`，不调用模型），列为待确认项，默认不在本期。

#### 客户端落点

- 新增 `src/client/workbench/MatrixModal.js`：角色多选（chip 列表，可搜索）、服装/场景/姿势三个区域（来源切换 `inherit|none / 素材库 / 文字`，素材库为带搜索的多选列表，文字为 textarea 每行一个）、组合方式（全组合 / 一一配对 / 随机抽样 + 抽样数）、基础描述、可选画幅/分辨率/风格（默认留空继承）、预览列表（标题 + 轴标签 + 服装/参考数量 + 截断警告）、底部统计「将生成 N 个镜头（项目还可添加 R 个）」；禁用状态与中文提示；应用后回调刷新项目并 toast。
- `src/client/workbench/ProjectShotBoard.js`：工具行加「矩阵铺镜头」按钮（`onOpenMatrix`）。
- `src/client/workbench/ProjectWorkspace.js`：`matrixOpen` 状态与 `onOpenMatrix` / `onMatrixApplied`（刷新 projects，可选把批次筛选切到新批次，见 M2）。
- 素材列表加载：复用项目已加载的 outfits/scenes/props/poses 列表；如缺 scenes/poses，按需 `apiGet('/library?summary=1&category=scenes&limit=40&offset=0')`（同现有 outfit 拉取方式）。
- `src/client/workbench/WorkbenchProjects.js` `applyProjectShot`：若镜头有 `roleIds`，按 `effectiveRoleIds(project, shot)` 调 `applySelectedRoleIds`；不能因为镜头带了场景/姿势参考图就跳过项目角色（现有 `!restoredRefs` 判断要改）。不写 outfit 字段（引擎靠 `projectId + shotId` 解析）。
- 显示：镜头卡片 meta 增加角色数与批次/轴标签的简短展示（不拥挤，沿用现有 meta 样式）。

#### 验收标准

- [x] 「5 服装 × 6 场景 = 30 镜」全组合：预览 `total=30, applied=30`；应用后 `project.shots.length` 增加 30，30 个镜头 `batchId` 相同、`axis`/`title` 正确、`outfitMode='reference'` 且 `outfitRef` 是库引用、`refs` 为空（姿势/场景未选时）。
- [x] 加 2 个姿势、文字场景/姿势：库引用走 `refs`，文字进 prompt，字段无重复。
- [x] `zip` 数量 = 最长轴长度；`sample` 数量 = `sample` 且项均在组合池内、不重复。
- [x] 单次上限 60、项目上限 120：超限被截断且 warnings 准确；`apply` 容量不足返回 409 且文案如约。
- [x] 角色不存在 / 素材不存在 / 输入为空等错误码与文案符合接口约定。
- [x] 矩阵请求全程不触发 `provider.generate`（测试用 mock 断言零请求）；不产生历史记录。
- [x] 应用后 `roleIds` 非空的镜头在批量生成时引用指定角色；`roleIds` 为空时沿用项目阵容（测试覆盖 cast × roleIds 四种组合）。
- [x] `applyProjectShot` 载入带 `roleIds` 的镜头后草稿角色槽正确；旧数据（无新字段）行为不变。
- [x] `tests/project-matrix.test.mjs` 新增；`tests/engine.test.mjs`、`tests/optimization.test.mjs`、`tests/creative-assist.test.mjs`、`tests/project-refs.test.mjs`、`tests/client-logic.test.mjs` 过；`npm test` + `npm run check` 全绿。

#### 风险与实现注意

- 有效角色规则改动会影响现有 character 模式批量生图：`shot.roleIds` 为空时必须与现状完全一致（有 cast 用 cast，无 cast 用 shot 自带角色引用）。
- `project-workspace-model.js` 的 `rolesOfShot` 与差异签名要同步改成同一规则，否则差异提示会误报。
- 长轴标签与 `apiPrompt 300 字`：轴标签只用于 title/axis，不进 prompt；文字场景/姿势每个都走 prompt，要提示用户保持简短。
- 预览与应用的时序：apply 以用户确认的 `items` 为准（不是重新按 params 生成），避免预览后素材变化导致应用内容不同；apply 重新校验存在性。
- 仅角色库引用 type 为 `role`；历史图变镜头参考走 M3 的接口，不在 M1 里做。

### M2 批次与差异记忆（P1 / S / 已完成 2026-12-25）

#### 目标与「好处如何体现」

- 目标：给矩阵产生的镜头一个可筛选、可批量操作的「批次」；把「有意变化」从组件内存挪到镜头字段，刷新后仍记得。
- 好处体现：
  - 试错成本低：一批 30 个镜头不满意，可以整批删除重铺；某一批想重新生成，一次「整批生成」只对未定稿镜头走确认。
  - 不再被重复的差异提示打扰：确认过的相邻差异刷新/重进项目后不再提示；镜头参考变了（签名变了）才重新提示。
  - 镜头列表多了批次维度，镜头多时能找到「这是哪一批铺出来的」。

#### 接口

`POST /api/image-workbench/projects/:id/shots/batch`，请求体：

```json
{ "action": "delete", "batchId": "mtx-..." }
```

或 `{ "action": "delete", "shotIds": ["shot-1", "shot-2"] }`（二选一，`shotIds` ≤ 120）。行为：

- 有镜头处于 `running` 状态 → 409 `有镜头正在生成，请先取消或等待完成`。
- 不存在的 shotId 忽略；一个都没匹配到 → 404 `没有找到要删除的镜头`。
- 只删镜头条目，历史图片与历史记录保留；定稿镜头被删后从项目定稿列表消失（历史里仍在）。
- 返回 `{ ok: true, removed: N, project }`。

`updateShot`：`patch.intendedDiffs` 按 key 合并进 `shot.intendedDiffs`；`''` / `null` 删除该 key；key 仅允许 `roles / outfit / refs`；每值 ≤ 2000 字符，序列化后 ≤ 4000 字符（超出报 400 `有意变化标记过大`）。

#### 客户端

- `ProjectShotBoard.js`：工具行加批次筛选下拉（`全部镜头` / `未分批` / 各批次，批次按出现顺序、标签用 `批次 ${batchId.slice(-4)}`）；选中某批次时显示 `本批：N 镜`、`整批生成（M 个待生成）`、`删除本批`。
- 「整批生成」复用现有批量预览弹窗（`onBatchShots(shotIds)`），只传该批次未定稿（`status !== 'done'`）的镜头；为空 toast `本批没有待生成的镜头`。
- 「删除本批」走确认弹窗：若含定稿镜头，文案提示 `其中 X 个镜头已定稿；删除批次会移除镜头条目并从项目定稿列表消失，已定稿图片仍保留在历史中`；确认后调新接口并刷新。
- 有意变化持久化：
  - `project-workspace-model.js` 新增 `intendedDiffMapOf(shots)`（shotId → `intendedDiffs`）与 `activeShotDiffHints(hints, intendedMap)` 的持久化版（现有签名的兼容保留）；同一 `key + signature` 已记录则不再提示。
  - `ProjectWorkspace.js` 删除 `intendedShotDiffs` 组件 state；「标记为有意变化」改为 `apiPut('/projects/{pid}/shots/{sid}', { intendedDiffs: { [hint.key]: hint.signature } })` 成功后刷新项目。
- `lib/projects.js` 增加 `deleteShots(projectId, { batchId, shotIds })`（纯函数可测，路由调用）；`__test` 导出。

#### 验收标准

- [x] 矩阵应用后按批次筛选能看到该批 N 镜；「整批生成」只对未定稿镜头出预览；无待生成时 toast。
- [x] 删除本批后镜头数减少，历史记录/历史图片仍在，定稿列表同步移除；running 镜头存在时返回 409 且前端提示。
- [x] 标记「有意变化」→ 刷新页面/重新进入项目后提示不再出现；修改相邻镜头的角色或参考后（签名变化）提示再次出现；清除标记后提示恢复。
- [x] `intendedDiffs` 合并/删除/上限校验正确；旧项目（无该字段）加载为 `{}`。
- [x] 测试：`tests/project-matrix.test.mjs` 或新增 `tests/project-batch-ops.test.mjs` 覆盖删除/校验；`tests/client-logic.test.mjs` 覆盖 `intendedDiffMapOf`、`activeShotDiffHints` 持久化判断。

### M3 成片回流与参考对照（P1 / M / 已完成 2026-12-25）

#### 目标与「好处如何体现」

- 目标：候选/定稿卡片能一键「继续修改 / 设为镜头参考 / 设为角色参考或基准 / 存素材」；结果详情显示本次使用的参考图。
- 好处体现：
  - 闭环：候选 → 继续修改 → 结果自动回填当前镜头的候选池（候选数 +1，旧候选保留），不用离开项目去历史里翻。
  - 复用：某张好图一键设为下一镜的「场景/姿势/服装/角色」参考或角色基准；角色参考图与镜头参考图都在本地库/角色库沉淀。
  - 排查：生成结果详情里能对照当时喂进去的参考图（缩略条 + 缺失占位），「为什么跑偏」有据可查；记录数据早已存在（`history.requestRefs`），只是没露出。
  - 验收可见：候选卡片多出操作菜单、结果详情多出一行参考图缩略。

#### 接口

`POST /api/image-workbench/projects/:id/shots/:shotId/refs/from-history`

```json
{ "historyId": "h-...", "index": 0, "role": "scene", "label": "教室" }
```

- `role ∈ ['character', 'pose', 'scene', 'prop', 'extra', 'outfit']`，`index` 默认 0（非负整数）。
- `outfit`：写 `outfitMode: 'reference'`、`outfitRef: { type: 'history', historyId, index, role: 'outfit', label }`（`normalizeOutfitRef` 会强制 `role:'outfit'`）。
- 其它用途：向 `shot.refs` 追加 `{ type: 'history', historyId, index, role, label }`；`label` 默认按用途取 `角色参考 / 姿势参考 / 场景参考 / 道具参考 / 镜头参考`（≤ 80 字符）。
- 校验：`findHistory(historyId)` 找不到 → 400 `找不到历史记录：${id}`（与 `lib/refs.js` 同口径）；同 `historyId + index + role` 已存在则幂等返回（不重复追加）；追加后超过 `MAX_SHOT_REFS = 10` → 400 `镜头参考图已达上限（10 张），请先删除不用的镜头参考图`。
- 成功返回 `{ ok: true, project, shot }`。
- 落点：`lib/projects.js` 增加 `addShotRefFromHistory(projectId, shotId, body)`（或独立 `lib/project-refs.js`；测试放 `tests/project-refs.test.mjs`）；`lib/http.js` 在 `shotRoute` 之前加该子路由（`^shots/([^/]+)/refs/from-history$`，POST）。

#### 客户端

- `ProjectWorkspace.js` 的候选区（`ProjectShotCandidates`）与定稿网格（`ProjectFinalGallery`）增加操作入口（图标/更多菜单，沿用现有卡片样式）：
  - **继续修改**：调 WorkbenchPanel 新增的回调（例如 `onContinueShot(project, shot, record)`）：设置 `projectId` + `activeShotId` → 调现有 `openContinueEdit('edit', record)`；确认后生成的结果按 `WorkbenchPanel.js:975-999` 的既有回填逻辑写回该镜头候选（`candidateHistoryIds` / `historyId` / `status`）。实现时核对 `openContinueEdit` / `confirmContinueEdit` 是否会清空项目上下文；必要时先打开模态、确认时再设置 `projectId/activeShotId`。
  - **设为镜头参考**：弹小对话框选用途（角色 / 服装 / 场景 / 姿势 / 道具 / 额外），调新接口；成功后刷新项目并 toast（服装走 outfitRef，不用镜头参考图槽位）。
  - **设为角色参考 / 基准**：复用 `HistoryModals.js:76-116` 的 `HistoryToRoleRefModal`（`roles` prop、`mode: 'ref' | 'baseline'`、POST `/roles/:id/refs/from-history`）；`ProjectWorkspace` 已有 `roles` prop，本地 state 挂载该弹窗即可（参照 `WorkbenchPanelModalsView.js:263` 的 `roleRefTarget` 用法）。
  - **存素材**：调用现有 `onSaveAsset(record)`（现在只传给定稿网格，扩展到候选卡片）。
- 结果详情参考图缩略条：新增共享模块（建议 `src/client/shared/result-refs.js`，纯函数 `requestRefSlots(record)` 把 `record.requestRefs` 映射为 `{ key, label, role, missing, url }`）与小组件 `ResultsRefsRow`；挂到 `ResultsPanel.js` 结果详情与 `RightbarWorkbench.js` 右侧预览详情。缩略图路径复用共享路径助手（库素材 / 历史 / 角色参考 / 上传），缺文件时显示灰色占位 + label；条上显示 `本次参考图（N）`，超出横向滚动。`record.requestRefs` 已在 `lib/engine.js:827-828` 保存，无需改后端；旧记录没有该字段则不显示该条。
- `ProjectShotCandidates.js` props 增加 `onContinue / onSetShotRef / onRoleRef / onSaveAsset`；`ProjectFinalGallery.js` 同理增加（保留现有 预览 / 下载 / 存素材 / 取消定稿）。
- `WorkbenchPanel.js` 新增并透传 `onContinueShot` 到 `ProjectWorkspace`（项目状态在 WorkbenchPanel）。

#### 验收标准

- [x] 候选卡片「继续修改」→ 确认 → 生成 → 完成后候选池新增这张（`historyId` 更新、旧候选保留、候选数 +1）；不切换项目上下文时不会写错镜头。
- [x] 「设为镜头参考」四种用途分别写入正确的 `refs[].role`； `outfit` 写 `outfitMode='reference'` + `outfitRef`；重复添加幂等；超过 10 张报错；历史不存在报错。
- [x] 「设为角色参考 / 基准」复用弹窗成功写入角色参考图，toast 正确；角色为空时有提示。
- [x] 结果详情显示参考图缩略条（库素材 / 历史 / 角色 / 上传都正确，缺失显示占位）；旧记录不显示。
- [x] 测试：`tests/project-refs.test.mjs` 补新路由用例；`tests/creative-assist.test.mjs`；`tests/client-logic.test.mjs`（`requestRefSlots` 映射/缺失判断）；引擎/历史回填既有用例保持通过。

### M4 一页一镜与按顺序导出（P1 / M / 已完成 2026-12-25）

#### 目标与「好处如何体现」

- 目标：定稿可以全屏一页一镜按镜头顺序翻看；按顺序导出定稿图片 zip（`01-标题.png` + `manifest.json`）。
- 好处体现：
  - 成片给出去/自己看不再重命名：导出条目直接按镜头顺序编号，文件名带标题。
  - 快速 QA：全屏翻一遍能一眼看出连续性问题（角色/服装/顺序）；比网格一张张点开快得多。
  - 只读、不改数据（不调用模型、不动镜头），完全可逆。
  - 验收可见：定稿网格头按钮「一页一镜」「按顺序导出」；全屏查看器与 zip 内容。

#### 后端接口

`GET /projects/:id/finals/export/preview` →

```json
{
  "ok": true,
  "count": 12,
  "items": [{ "index": 1, "shotId": "shot-1", "title": "林晚一 · 白衬衫", "historyId": "h-1", "fileName": "01-林晚一-白衬衫.png" }],
  "skipped": [{ "shotId": "shot-9", "title": "未定稿镜头", "reason": "没有定稿图" }]
}
```

`GET /projects/:id/finals/export` → 返回 zip 附件：

- 顺序 = `project.shots` 原顺序，只取有 `finalHistoryId` 且输出文件存在的镜头。
- 条目：
  - 图片：`{两位序号}-{净化后的 title}.{原扩展名}`（序号从 1 开始、至少两位；非法字符 `[\\/:*?"<>|]` 与控制符替换为 `_`；去首尾空格与点；长度 ≤ 40；为空用 `镜头`；Windows 保留名 `CON/PRN/AUX/NUL/COM1-9/LPT1-9` 前加 `_`；同名靠序号前缀区分）。
  - `manifest.json`：`{ version: 1, projectId, projectName, exportedAt, count, items: [{ index, shotId, title, historyId, file }], skipped: [...] }`。
- 无任何定稿可导出 → 400 `项目还没有已定稿的镜头`；preview 返回 `count: 0` 与 skipped（前端禁用导出）。
- 复用 `lib/backup.js:616` 的 `writeZipEntries(res, entries, { filename, now, headers })`；不改现有 `export / export/preview`（整项目导出仍按历史 id 命名，保持兼容）。
- 实现建议：`lib/project-transfer.js` 增加 `previewProjectFinalsExport(projectId)` 与 `collectProjectFinalsExportEntries(projectId)`（或独立 `lib/project-finals-export.js`；放 `project-transfer.js` 便于复用文件名/路径逻辑）；`lib/http.js` 项目路由加 `finals/export/preview`、`finals/export`（放在 `export/preview` / `export` 判断旁，顺序无冲突但先写更清晰）。

#### 客户端

- 新增 `src/client/workbench/ProjectStoryViewer.js`：全屏只读弹层（复用现有弹层/键盘处理方式），一页一镜：
  - 顺序 = 项目镜头顺序；默认只含定稿（`finalHistoryId` 存在）；可选开关「含未定稿」（取 `historyId || candidateHistoryIds[0]`，角落显示「未定稿」徽标）。
  - 显示图（复用 gallery 的取图方式）、标题、序号 `N / total`、评图分（有则显示）；键盘 ←/→/Home/End/Esc，边界禁用；左右按钮、关闭按钮；打开时锁滚动/焦点。
  - 无定稿时显示空态文案 `还没有定稿镜头，定稿后会出现在这里`。
- `ProjectFinalGallery.js` 头按钮区增加「一页一镜」与「按顺序导出」：
  - 「一页一镜」打开 viewer（初始定位到第 1 张或当前定稿）。
  - 「按顺序导出」先调 preview；`count === 0` 时 toast `项目还没有已定稿的镜头`；`skipped.length > 0` 时确认弹窗提示跳过数量与镜头标题（最多列 5 个 + `…`），确认后下载；否则直接下载。
- `ProjectWorkspace.js`：新增 viewer 状态与项目数据传递；`onExport` 保持现有定稿清单 Markdown 导出不变。
- 下载方式用现有导出触发方式（同项目导出/备份下载），不要 `window.open` 被拦截的写法需验证。

#### 验收标准

- [x] viewer 按 `project.shots` 顺序只翻定稿；键盘与按钮导航正确；空项目/未定稿提示正确；「含未定稿」开关显示最新结果并带徽标。
- [x] 导出 zip 条目与顺序一致（序号连续、扩展名正确）、中文标题保留、Windows 非法字符/保留名/超长处理正确；`manifest.json` 字段完整。
- [x] preview 的 `items/skipped` 与导出实际一致；无定稿时 preview 成功、导出 400；现有项目导出与导入测试不变。
- [x] 60 镜 2K 图场景导出可用（关注内存，个人使用可接受；大项目风险记录在案）。
- [x] 测试：新增 `tests/project-finals-export.test.mjs`（preview 顺序、文件名净化、跳过项、manifest；用与 `project-transfer.test.mjs` 一致的 zip 读取方式校验），`tests/http` 相关已有用例保持；客户端纯逻辑（排序/筛选/viewer 序列）进 `tests/client-logic.test.mjs`。

### M5 角色词卡（P2 / M / 已完成 2026-12-25）

#### 目标与「好处如何体现」

- 目标：给角色字段（发型 / 眼睛 / 脸型 / 体型 / 标志配饰 / 默认服装）提供内置精选 + 本地自定义的「词卡」，在角色编辑页一点即用。
- 好处体现：
  - 措辞统一：同一个角色的字段用同一套词，减少「黑长直 / 黑色长直发 / 长直黑发」这类漂移，利于一致性测试分数稳定。
  - 少打字：角色设定页出现字段旁的「词卡」按钮 / 或下拉面板；点选即写入字段文本，自定义词条本地落盘、换会话仍在。
  - 不破坏现有角色数据：词卡只写入字段文本，不改角色 schema 与生图链路。

#### 数据与接口

- 新模块 `lib/role-wordbank.js`：
  - 内置词条（代码常量，只读），建议起步：发型（黑长直 / 栗色短发 / 高马尾 / 双麻花辫 / 羊毛卷 / 低丸子头 / 狼尾短发 / 银白长发）、眼睛（杏眼 / 狐狸眼 / 下垂眼 / 桃花眼 / 单眼皮 / 双眼皮 / 琥珀色瞳 / 灰蓝色瞳）、脸型（鹅蛋脸 / 圆脸 / 瓜子脸 / 方下颌 / 高鼻梁 / 薄唇）、体型（纤细 / 苗条 / 高挑 / 娇小 / 匀称 / 健壮）、标志配饰（黑框眼镜 / 银色耳钉 / 泪痣 / 红色发带 / 银色手环）、默认服装（白衬衫 / 黑色卫衣 / 浅色针织衫 / 格纹半身裙 / 工装裤 / 连衣裙）。正式实施时可微调，保持中文、每个词 ≤ 20 字。
  - 自定义词条落盘 `workbench/role-wordbank.json`（`{ version: 1, custom: { hair: [...], ... } }`，原子写、`0o600`，缓存用 `size:mtime` 签名失效，沿用仓库惯例）。
  - 限制：单条 ≤ 40 字符，每分类自定义 ≤ 80 条，去重、去空白；未知分类 400 `未知的词卡分类：${key}`。
- HTTP（`lib/http.js`）：
  - `GET /role-wordbank` → `{ ok: true, groups: [{ key, label, builtin: [...], custom: [...] }] }`。
  - `PUT /role-wordbank`，请求体 `{ key, custom: string[] }` → 整体替换该分类自定义列表，返回 `{ ok: true, groups }`。
  - 密钥？与本模块无关，不涉及 Key。
- 测试：新增 `tests/role-wordbank.test.mjs`（默认取数、PUT 替换/去重/超限/未知分类、重启缓存后仍保留、旧/坏文件兜底）。

#### 客户端

- 角色编辑页（`src/client/roles/…` 现有角色编辑表单）为字段加「词卡」按钮：点开面板，分类标签（与字段对应），内置 + 自定义词条 chip（已包含在字段文本中的高亮/已选），搜索框，点 chip → 追加到字段（字段非空且不包含该词时用 `，` 连接；已包含则不重复追加，面板提示「已在字段中」）；自定义输入 + 保存（调 PUT）；剩余字数按字段上限提示（`ROLE_FIELD_LIMITS` 的既有上限），超限不写入并提示。
- 纯逻辑放 `src/client/roles/role-model.js`（或新 `role-wordbank-model.js`）：`insertWord(value, word, maxLen)`、`fieldHasWord(value, word)`、分类映射（hair→发型 等）；进 `tests/client-logic.test.mjs`。
- 不改角色 schema；AI 角色助手无需改造（可选在系统提示里提示可用词条，非必须）。

#### 验收标准

- [x] GET 返回 6 个分类的内置+自定义；PUT 可新增/删除自定义并持久化，非法输入有中文错误。
- [x] 角色编辑页点词卡写入字段：追加/去重/超限处理正确，刷新后自定义词仍在。
- [x] 不改变 `role` 数据结构与角色生成/一致性测试的既有行为；测试全绿。

### M6 模板矩阵配方（P2 / S，可选 / 未开始）

#### 目标与「好处如何体现」

- 目标：把一次矩阵铺设用的参数（角色/服装/场景/姿势轴 + 组合方式 + 基础描述等）存进项目模板，下次套用模板能直接预填矩阵弹窗（不自动建镜头）。
- 好处体现：重复的写真/分镜规划从「每次重选轴」变成「套模板 → 矩阵弹窗已预填 → 预览 → 应用」；验收可见：保存模板→新建项目→套用模板→矩阵弹窗内容与保存时一致。
- 依赖 M1 稳定后实施；不阻塞主线。

#### 方案

- `lib/project-templates.js`：`normalizeTemplate` 保留可选 `matrix` 字段，形状参考 M1 的预览请求体但精简：
  `{ mode: 'character', basePrompt, combo, sample, aspect, resolution, style, roles: [{ roleId, name }], outfits: [{ mode: 'inherit' } | { mode: 'library', id, name } | { mode: 'text', text }], scenes: [...], poses: [...] }`。保存模板时客户端把当前矩阵输入（角色带 name、库素材带 id + name）放进 `matrix`；导入/导出/备份随模板走；老模板无该字段。
- 应用：`POST /project-templates/:id/apply` 行为不变（生成项目）；客户端在套用成功并进入项目后检测 `template.matrix`，打开矩阵弹窗并预填；预填时按 id 优先、无 id 时按同名解析素材/角色（解析不到则丢弃并 warning `模板里的「xxx」在当前库中不存在，已跳过`），文字轴原样保留；用户仍需点预览/应用才会建镜头。
- 测试：`tests/project-templates` 相关用例补 `matrix` 归一化/导出导入保留；客户端纯逻辑补预填解析（id → name 解析与缺失 warning），放 `tests/client-logic.test.mjs`。
- 涉及文件：`lib/project-templates.js`、模板保存/套用的客户端调用处（`ProjectWorkspace.js` 模板弹窗）、`MatrixModal.js`（支持 `initialValues`）、测试。

#### 验收标准

- [ ] 保存含矩阵配方的模板 → 导出再导入 → 字段保留；应用模板后矩阵弹窗预填正确（角色/素材按 id 或同名解析）。
- [ ] 素材/角色缺失时不崩溃，弹窗显示 warning 且其余轴可用；不会自动创建镜头或调用模型。
- [ ] 无 `matrix` 的旧模板行为不变。

## 5. 实施顺序与验证

| 里程碑 | 任务 | 产出 | 验证 |
|---|---|---|---|
| A | M1 + M2 | 矩阵铺设 + 批次筛选/整批生成/整批删除 + 有意变化持久化 | 新增 `tests/project-matrix.test.mjs`；更新 `tests/engine.test.mjs`、`tests/optimization.test.mjs`、`tests/creative-assist.test.mjs`、`tests/project-refs.test.mjs`、`tests/client-logic.test.mjs`；`npm test` + `npm run check` |
| B | M3 | 候选/定稿回流动作 + 结果详情参考图条 | 更新 `tests/project-refs.test.mjs`、`tests/creative-assist.test.mjs`、`tests/client-logic.test.mjs` |
| C | M4 | 一页一镜 viewer + 顺序导出 zip | 新增 `tests/project-finals-export.test.mjs`；`tests/client-logic.test.mjs` |
| D | M5 | 角色词卡（内置+自定义）+ 角色编辑页选择器 | 新增 `tests/role-wordbank.test.mjs`；`tests/client-logic.test.mjs` |
| E | M6（可选） | 模板矩阵配方 | 模板相关既有测试 + `tests/client-logic.test.mjs` |

每个里程碑的通用验证：

```bash
npm test
npm run build:client
npm run check
```

手工冒烟（需在本机 DSH 桌面端重启/刷新后）：

- M1：新建项目 → 领角色 → 素材库加 5 件服装 + 6 个场景 → 矩阵铺镜头（全组合 30）→ 预览 → 应用 → 批量生成预览能列出 30 个镜头；检查其中镜头详情。
- M2：按批次筛选；删除本批（含定稿时看确认文案）；标记有意变化 → 刷新 → 提示不出现。
- M3：候选/定稿卡片依次试「继续修改」「设为镜头参考」「设为角色参考」「存素材」；生成后看候选是否 +1、详情是否出现参考图缩略条。
- M4：定稿 5 镜以上 → 一页一镜翻页（键盘/按钮）→ 按顺序导出 zip → 解压核对 `01-…png` 与 `manifest.json`。
- M5：角色编辑页用词卡追加/自定义 → 刷新持久化 → 用该角色跑一次一致性测试确认无回归。

## 6. 风险清单

| 风险 | 影响 | 应对 |
|---|---|---|
| 有效角色规则与现有 character 模式不一致 | 批量生图角色引用变化/差异提示误报 | `shot.roleIds` 为空时严格保持现状；服务端与 `project-workspace-model.js` 共用规则并补 4 组合测试 |
| `persistShotRefsFromPlan` 把临时角色引用写回 `shot.refs` | 镜头被污染，后续矩阵/批量生图角色失控 | M1 同步修：跳过 `auto`、character 模式不写回 `type:'role'`，补测试 |
| `apiPrompt` 300 字截断 | 文字场景/姿势过长被压缩，画面不达预期 | 轴文字建议短；库引用走结构化参考；预览里展示最终 `prompt` 长度或提示 |
| 「继续修改」过程中项目上下文被清空 | 结果没回填到镜头或写错镜头 | 复用既有回填逻辑并在确认后、生成前确保 `projectId + activeShotId` 存在；补手工用例与逻辑测试 |
| 删除批次与运行中任务并发 | 镜头被删后任务结果回填失败 | 删除接口 409 拦截 running；前端 toast 提示等待/取消 |
| 大量 2K 图按顺序导出 | 内存占用高（60 镜 × 数 MB） | 复用现有 zip 写入逻辑并记录风险；必要时后续改流式下载 |
| 旧版本降级后编辑镜头 | 新字段被旧代码丢弃（`roleIds` 等） | 风险记录，不额外加锁；升级说明里注明 |
| 模板矩阵配方跨机器 id 不一致 | 套模板后轴缺失 | 同时存 id 与 name，按 id→同名解析，缺失 warning 跳过 |
| 客户端 bundle 产物与源码不同步 | DSH 加载旧面板 | 每次改 `src/client` 后 `npm run build:client` 再 `npm run check` |

## 7. 待确认决策

| 编号 | 决策 | 推荐默认 | 影响 |
|---|---|---|---|
| Q1 | 矩阵默认组合方式与单次上限 | 全组合；单次 60、项目 120 | 不改则按接口默认实现 |
| Q2 | 服装轴默认来源 | 素材库 `outfits` 多选 + 角色默认（`inherit`） | 决定弹窗默认 tab |
| Q3 | 「继续修改」结果是否自动回填当前镜头候选 | 是（复用既有回填） | 若否需另设计历史归属 |
| Q4 | 一页一镜默认是否只含定稿 | 只含定稿，可选开关含未定稿 | 导出始终只导定稿 |
| Q5 | M1 是否同期给 `storyboard_manage` 加 matrix 动作 | 暂不做，保留扩展 | 不影响主线 |
| Q6 | M5 是否支持自定义词库 | 支持（本地落盘） | 只做内置更省事 |
| Q7 | M6（模板矩阵配方）是否本期做 | 放到 M1 稳定后按需 | 可砍 |

## 8. 确认记录与实施状态

| 日期 | 决策 / 进展 | 记录 |
|---|---|---|
| 2026-12-25 | 规划文档初版完成，等待用户确认 | 本文 |
| 2026-12-25 | M1 矩阵铺镜头落地（服务端 / HTTP / 客户端弹窗 / 测试 / 文档） | `lib/project-matrix.js`、`src/client/workbench/MatrixModal.js`、`tests/project-matrix.test.mjs` |
| 2026-12-25 | M2 批次与差异记忆落地（批量删除接口 / 批次筛选与操作 / 差异持久化 / 测试） | `lib/projects.js`、`src/client/workbench/ProjectShotBoard.js`、`tests/project-batch-ops.test.mjs` |
| 2026-12-25 | M3 成片回流与参考对照落地（镜头历史参考接口 / 候选与定稿操作菜单 / 角色参考弹窗 / 结果参考图条 / 测试） | `lib/projects.js`、`src/client/workbench/ShotHistoryRefModal.js`、`src/client/shared/result-refs.js` |
| 2026-12-25 | M4 一页一镜与按顺序导出落地（定稿导出接口 / 全屏查看器 / zip 流程与跳过确认 / 测试） | `lib/project-transfer.js`、`src/client/workbench/ProjectStoryViewer.js`、`tests/project-finals-export.test.mjs` |
| 2026-12-25 | M5 角色词卡落地（内置+自定义词库接口 / 角色编辑页词卡弹窗 / 纯逻辑与持久化测试） | `lib/role-wordbank.js`、`src/client/roles/RoleWordcardModal.js`、`tests/role-wordbank.test.mjs` |
