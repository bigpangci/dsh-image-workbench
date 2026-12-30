# 产品优化任务清单（2026-12-22）

> **历史资料**。以下计划、状态与示例仅反映当时的设计。当前实现见[功能清单](../features.md)和源码，后续提案见[路线图](../roadmap.md)。

> **文档目的**：本文档由产品分析产出，供 AI 开发模型直接执行。每个任务包含背景、改动点、文件定位、验收标准与风险提示。
> **基线**：`main @ c8ec72d`，版本 `0.32.0 / M60`，测试 250 项全绿。
> **分支**：`optimize/product-ux`
> **日期**：2026-12-22

---

## 全局约束（每个任务都必须遵守）

1. **客户端构建链**：所有 `src/client/**` 改动后必须执行 `npm run build:client` 重新打包 `lib/client.js`，再用 `npm run check` 校验产物与源码一致。**禁止手改 `lib/client.js`**。
2. **验证命令**：每项任务完成后运行 `npm test`（250 项基线，只增不减）；涉及客户端渲染的任务额外跑 `npm run test:browser`（真实 Edge/Chrome headless 加载烟测）。
3. **兼容性红线**：
   - 工具合并必须保留旧工具名做别名（`lib/index.js` 的 `normalizeToolArgs` 已有归一化先例），存量会话与外部调用不破坏。
   - 历史记录、`tasks.jsonl`、`spend-ledger.jsonl` 等持久化数据不做破坏性 schema 变更。
   - 确认令牌机制（preview → confirm → execute）与预算闸门语义不得削弱。
4. **代码风格**：现代 JS、无分号、2 空格缩进、单引号、ESM 显式 `.js` 后缀；错误用 `Object.assign(new Error(msg), { status: 400 })` 模式；用户可见文案为中文。
5. **测试同步**：行为变化必须在 `tests/<area>.test.mjs` 补充或调整用例，README 测试计数同步更新。

---

## P0-1：`image_batch_generate` 并入 `image_generate`

**优先级**：P0 ｜ **预计规模**：小 ｜ **UI 影响**：聊天工具卡片标题变化（轻微）

### 背景

当前注册了 17 个聊天工具，Agent 工具选择负担过重。`image_generate` 与 `image_batch_generate` 的差异本质只是批量与否（`count` / `items`），拆成两个工具增加了 Agent 的选择歧义。

### 改动点

1. `lib/index.js`：`image_generate` 的 schema 增加 `items`（1–8 项批量）与 `count` 参数；内部逻辑复用现有 `image_batch_generate` 的批量路径（`batch-generate` job）。`image_batch_generate` 保留注册但 description 标注「已并入 image_generate，优先使用后者」。
2. `lib/index.js` 的 `normalizeToolArgs`：将 `image_batch_generate` 的入参归一化映射到 `image_generate` 的批量分支。
3. `src/client/workbench/Tools.js:103,116`：`TOOL_LABELS` / `toolTitle` 映射补齐——`image_generate` 带 `items/count` 时卡片标题显示「批量生图」，摘要行显示 `N 项`（参考 `Tools.js:157` 现有批量摘要逻辑）。
4. `src/client/index.js:178`：`tool.call.toolview` 的 `key: 'image_batch_generate'` 注册保留（别名兼容），另注册 `key: 'image_generate'` 指向同一卡片视图。

### 验收标准

- Agent 调用 `image_generate` 传 `items: [...8 项]` 返回 `batch-generate` jobId，任务中心可见、可取消。
- Agent 调用旧名 `image_batch_generate` 行为不变（别名路径）。
- 两者都走 `agentConfirmBeforeGenerate` 两阶段确认与预算闸门。
- `tests/agent-workflows.test.mjs` 补充 `image_generate` 批量分支用例。

---

## P0-2：确认弹窗预算块按需渲染 + Enter 直提

**优先级**：P0 ｜ **预计规模**：小 ｜ **UI 影响**：生成确认弹窗交互变化（正向）

### 背景

用户单次创作流程最多遇到 3–4 个确认弹窗（生成预览、预算块、Agent 确认、删除两步）。预算块在未配置价格时渲染「未启用费用保护」文案占位，是噪音；连续确认相同参数时每次都要鼠标点击，摩擦过大。

### 改动点

1. **预算块按需渲染**（客户端确认弹窗组件，位于 `src/client/workbench/` 下承载生成确认的 modal）：
   - 仅当 `pricePerImage > 0`（或 Provider 静态 `pricing` 存在）**且**本次预估费用超过会话/项目预算的 70% 阈值时渲染预算提示块。
   - 未配置价格时完全不渲染预算块（移除「未启用费用保护」占位文案）。
   - 服务端 `/budget` 返回的 `priceConfigured` 字段已存在（M42 走查时加入），直接消费。
2. **Enter 直提**：同一会话内连续 3 次确认相同 `presetId + mode` 后，后续预览弹窗的确认按钮自动聚焦，支持 Enter 直接提交（弹窗仍完整展示提示词，只是减少鼠标操作）。会话维度状态存 `sessionStorage`，不落盘。

### 验收标准

- 未配置 `pricePerImage` 时生成确认弹窗无预算块；配置后超阈值才出现。
- 连续确认 3 次后第 4 次弹窗确认按钮自动聚焦，Enter 可提交；切换模式/预设后计数重置。
- 确认令牌语义不变（仍一次性、TTL 10 分钟、绑定提示词/模型/预设）。
- `tests/client-logic.test.mjs` 补充预算块渲染条件的纯逻辑用例。

---

## P1-3：Agent 工具合并至约 11 个

**优先级**：P1 ｜ **预计规模**：中 ｜ **UI 影响**：聊天工具卡片映射调整（轻微）｜ **依赖**：P0-1 完成后执行

### 背景

17 个工具中存在职责重叠：`image_review`/`image_compare` 都是「看图给结论」；`reference_analyze`/`reference_save_asset` 碎片化；`director_manage` 本质是项目编排的一种。合并降低 Agent 选择错误率。

### 改动点（三组）

1. **`image_compare` 并入 `image_review`**：`image_review` 增加 `compareWith`（historyId）参数；输出结构复用对比的各维度评分/winner/差异/建议提示词。`image_compare` 保留别名。
2. **`reference_analyze` / `reference_save_asset` 并入 `asset_manage`**：新增 `action: 'analyze' | 'save_ref'`；`asset_manage` 现有 `action` 枚举扩展。旧名保留别名。
3. **`director_manage` 降级为 `project_manage` 的 `action: 'direct'`**：`project_manage` 的 action 枚举扩展；导演模式的 Goal/Plan/Todo 同步逻辑原样迁移。`director_manage` 保留别名。

每组改动同步：
- `lib/index.js` 工具注册与 `WORKFLOW_GUIDANCE` 文案更新（引导 Agent 优先用合并后工具）。
- `src/client/workbench/Tools.js` 的 `TOOL_LABELS` 补齐新工具名映射。
- `src/client/index.js` 的 `tool.call.toolview` 注册补齐。

### 验收标准

- 合并后工具总数 ≤ 12；每个合并后工具的 description 聚焦单一职责。
- 别名路径全部回归通过（`tests/agent-workflows.test.mjs` 现有别名用例不删）。
- `director_manage` 的子 Agent 403 拦截、Goal `paused` 默认等 M54-M56 行为不变。

---

## P1-4：MODE_DEFS 服务端下发，消灭双份维护

**优先级**：P1 ｜ **预计规模**：中 ｜ **UI 影响**：无（纯内部收敛）｜ **风险**：涉及 9 个客户端文件，需防数据不一致

### 背景

`MODE_DEFS` 在 `lib/prompt.js`（服务端）和 `src/client/shared/constants.js` 的 `FALLBACK_MODES`（客户端）各维护一份，需手动同步，是缺陷温床。**好消息**：`WorkbenchPanel.js:52-56` 已有 `state.modes` 优先、`FALLBACK_MODES` 兜底的消费逻辑（`modeDefOf` 函数），服务端 `/state` 已下发 `modes`，架构预留了一半。

### 改动点

1. **确认服务端下发完整性**：`lib/http.js` 的 `/state` 路由已返回 `modes`；核对 `lib/prompt.js` 的 `MODE_DEFS` 字段（id/label/icon/goal/slots/required/requiredAny/promptLabel/prompt/button/showStyles）全部包含在下发结构中，缺的补上。
2. **客户端收敛**：将以下 9 处 `FALLBACK_MODES[id]` 直取改为统一的取值函数（从 `/state` 结果取，`FALLBACK_MODES` 仅作加载前兜底）：
   - `src/client/workbench/WorkbenchPanel.js`（已有 `modeDefOf`，作为范本）
   - `src/client/workbench/WorkbenchHistoryActions.js:85,86`
   - `src/client/workbench/WorkbenchRoleSlots.js:113`
   - `src/client/workbench/WorkbenchProjects.js:40`
   - `src/client/workbench/ProjectWorkspace.js:1745,2005,2124,3144`
   - `src/client/modals/ReferenceAnalyzeModal.js:18`
   - `src/client/modals/ProjectManagerModal.js:159`
   - `src/client/modals/ProjectAssistModal.js:418`
3. **防不一致**：闭包工厂（`createWorkbenchHistoryActions` 等）通过 ctx 注入 `modeDefOf`，不要在工厂内部再引用 `FALLBACK_MODES`，否则会出现「主面板用服务端模式、历史复用用本地兜底」的分裂。
4. `src/client/shared/constants.js` 的 `FALLBACK_MODES` 保留（作为 `/state` 加载失败/首帧兜底），但文件头注释标注「仅兜底，权威定义在 lib/prompt.js，勿直接在此加新模式」。

### 验收标准

- 修改 `lib/prompt.js` 中任一模式的 `label`（如「换装」→「换装测试」），`build:client` 后客户端模式栏、历史复用、镜头编辑下拉、AI 助手模式标签**全部**显示新值。
- `npm run check` 通过；`tests/client-logic.test.mjs` 的模式相关用例通过。
- 恢复测试用的临时改动，不留残留。

---

## P1-5：`ProjectWorkspace.js` 拆分（3676 行巨型组件）

**优先级**：P1 ｜ **预计规模**：中偏大 ｜ **UI 影响**：零（纯搬代码）｜ **风险**：回归面大，必须有浏览器烟测护航

### 背景

`src/client/workbench/ProjectWorkspace.js` 单文件 3676 行，是维护性风险最高的一处。lib 侧 `project-*.js` 已拆成 6 个模块，客户端欠账。`ProjectAssistModal.js`（886 行）已独立，证明拆分模式可行。

### 改动点

按领域边界拆分到 `src/client/workbench/project/` 目录（建议）：

| 新文件 | 职责 | 预计行数来源 |
|---|---|---|
| `ProjectHeader.js` | 顶栏、项目切换、关联角色、添加镜头入口 | ProjectWorkspace 头部区域 |
| `ShotList.js` | 镜头列表、筛选验收、载入工作台、生成中锁定 | 中部列表区域 |
| `ShotCard.js` | 单镜头卡片、候选预览、A/B 对比、评分、定稿 | 列表内卡片（含 `React.memo`） |
| `ShotEditForm.js` | 镜头编辑弹窗、服装来源选择（`OutfitControl` 消费方） | `shotEditDraft` 相关（约 1745 行起） |
| `BatchPreviewPanel.js` | 批量预览与批量生成回填 | 批量区域 |
| `ProjectWorkspace.js`（保留） | 状态编排、数据加载、组合子组件 | 收敛到 < 800 行 |

**拆分纪律**：
- 纯搬代码，不改任何行为、不改样式类名、不改文案。
- 拆出的组件遵循既有约定：`React.memo` + `useStableCallback`（参考 `Shelf`/`SlotGrid`/`PromptPanel` 的 M19 模式）。
- 共享状态通过 props 显式传递，不引入新状态管理。
- 每拆一个文件跑一次 `npm run build:client && npm run check`，小步提交。

### 验收标准

- 拆分后所有文件 < 1000 行；`ProjectWorkspace.js` 收敛到编排职责。
- `npm run test:browser` 通过（真实浏览器加载 + 响应式契约验证）。
- 手动复验（或由开发模型描述复验步骤）：项目页四个核心操作——切换项目、编辑镜头、批量预览、导演模式入口——行为与拆分前一致。

---

## P2-6：专业层功能默认折叠（需产品确认后执行）

**优先级**：P2 ｜ **状态**：⚠️ **待产品决策，未确认前不要动手** ｜ **UI 影响**：项目页布局变化

### 待确认的决策

导演模式（M54-M56 已通过真实 DSH 桌面端验收，4 镜平均 85 分）的入口是否从项目页主操作区降级到「高级」折叠区。**建议方案**：保留完整能力，入口移入折叠区；分镜体检从独立 Tab 变为项目 AI 助手的对话入口。

### 若确认执行，改动点

1. `ProjectWorkspace.js`（P1-5 拆分后的 `ProjectHeader.js`）：导演模式入口移入「更多 → 高级」菜单。
2. `ProjectAssistModal.js`：分镜体检 Tab 保留但默认收起，AI 助手对话中可通过自然语言触发体检流程。
3. `README.md` 功能描述同步（「导演模式」标注为高级能力）。

### 验收标准

- 首屏不出现导演模式入口；折叠区内功能完整可用。
- `director_manage` Agent 工具行为不变（Agent 路径不受 UI 折叠影响）。

---

## P2-7：会话级信任提升 + Agent 确认会话粒度档位

**优先级**：P2 ｜ **预计规模**：中 ｜ **UI 影响**：新增交互（需设计确认文案）

### 改动点

1. Agent 确认卡片（「等待确认提示词」卡片）新增「本次会话不再确认」复选框：勾选后本会话内 `agentConfirmBeforeGenerate` 临时视为 false，会话结束自动恢复。实现于 `lib/context.js` 的会话上下文（加 `agentConfirmSessionBypass` 字段，随会话生命周期，不落盘到全局配置）。
2. `lib/index.js` 各模型调用工具的确认判断读取该字段。
3. 卡片文案需设计确认（建议默认不勾选，文案明确「仅本次会话」）。

### 验收标准

- 勾选后本会话 Agent 生图直接执行（仍走预算闸门）；新会话恢复确认。
- 全局设置 `agentConfirmBeforeGenerate` 的开关语义不变，会话档位只是中间层。
- `tests/agent-workflows.test.mjs` 补会话档位用例。

---

## P2-8：`role.json` 字段瘦身

**优先级**：P2 ｜ **预计规模**：中 ｜ **UI 影响**：角色库详情页布局变化（与 M45-M47 方向一致）

### 改动点

1. **`persona` 字段移除**：README 已明确 `role.persona` 不进入图片提示词，对生图工作台是死字段。`lib/roles.js` 的 normalize 逻辑保留读取兼容（旧数据导入时丢弃并记录 warning），不再写入、不再展示输入框。
2. **锚点字段收进高级区**：`face/hair/eyes/body/signature/fixed/negative` 在角色详情页默认显示摘要（M45-M47 已做「摘要默认、编辑才展开」），确认无回退；`hairVariants/situational` 等低频字段确认已在折叠区。
3. **schema 文档同步**：`docs/archive/implementation-plan.md` 的 `role.json` 核心字段列表更新。

### 验收标准

- 旧角色数据（含 `persona`）加载不报错，详情页无 persona 输入框。
- 角色生成、一致性测试提示词组装不含 persona（现状已如此，回归确认）。
- `tests/roles.test.mjs` 补旧数据兼容用例。

---

## 执行顺序与依赖

```
P0-1 ──┐
P0-2 ──┼── 可并行，互不依赖，建议最先完成
       │
P1-3 ──┘  依赖 P0-1（批量并入后再做其余合并）
P1-4 ──── 独立，可与 P1-3 并行
P1-5 ──── 独立，建议单独一批（改动量大，小步提交）
P2-6 ──── 阻塞待产品决策
P2-7 ──── 依赖确认卡片文案设计
P2-8 ──── 独立
```

## 完成定义（DoD）

- [ ] `npm test` 全绿且用例数 ≥ 250（只增不减）
- [ ] `npm run check` 通过（产物与 src/client 一致）
- [ ] 涉及客户端渲染的任务：`npm run test:browser` 通过
- [ ] README 测试计数与功能描述同步更新
- [ ] 每个任务独立 commit，message 遵循仓库风格（中文，`feat:` / `refactor:` / `fix:` 前缀）
- [ ] 不 push、不合并 main（由用户决定）
