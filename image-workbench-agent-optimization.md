# 图片工作台 Agent 调用问题与优化建议

> 记录时间：2026-12-22  
> 记录范围：图片工作台（dsh-image-workbench）插件 / Agent 工具调用链路  
> 实际案例：宁宁 + 小柳《ROSE ÉCLAT》粉色奢侈品杂志海报  
> 目的：定位已经暴露的问题、优化调用效率，并补充能让 Agent 更稳定完成绘画创作的能力。

---

## 0. 本次调用回顾

实际执行 **2 次生图**，均成功：

| 次数 | 类型 | 参数摘要 | 历史记录 ID |
| --- | --- | --- | --- |
| 1 | 新图 `free` | 3:4 / 2K / `style: photo` / 两个角色共 4 张参考图 / 自定义 `requirement` | `img-ce8b5c69-eb9d-4659-859a-1e4b2b3f55e2` |
| 2 | 局部编辑 `edit` | 3:4 / 2K / `sourceHistoryId` 指向第 1 次结果 / 只去掉小柳左大腿纹身 | `img-863e9dac-e70b-4c58-b323-a4a6afce4e1f` |

其他调用：

- `image_review` 1 次，对第 1 张评图，综合评分 80。
- 未使用批量生图、导演计划、角色资产生成。
- 两次生图均未返回 `pending: true` 或 `confirmToken`，工具直接返回成功结果。

本次生效的关键配置（`<workbenchRoot>/workbench/config.json`）：

```json
{
  "resolution": "1K",
  "aspect": "3:4",
  "promptMaxChars": 600,
  "compactPrompt": true,
  "agentConfirmBeforeGenerate": true,
  "pricePerImage": 0
}
```

---

## 1. 必须优先修复的问题

### P0-1 提示词被静默截断，调用结果仍然显示成功

#### 现象

第 1 次调用 `image_generate` 时，传入了约 540 字的画面描述、约 50 字的自定义 `requirement` 和 `style: "photo"`。实际保存并发送的 `apiPrompt` 在末尾变成：

```text
…顶部居中大号高对比衬线刊名“ROSE ÉCLAT”，下方小字“THE PINK ISS…。仅保留参考图中的五官、发型和标志特征；…写实人像摄影，自然光线，真实皮肤质感
```

结果：

- `THE PINK ISSUE` 的结尾被截掉，后面“无其他文字、乱码、多余 logo 或水印”的整段要求也消失；
- 模型把截断后的省略号照抄成了画面副标题 `THE PINK ISS...`；
- 工具返回仍显示成功，调用时没有任何截断警告。

#### 根因

- 默认 `promptMaxChars=600` 限制的是**拼接后的 `apiPrompt` 总长度**，不是原始 `prompt` 的字数。画幅头、`requirement`、`style`、`outfit`、项目风格都会占用预算。
- [lib/prompt.js:229](lib/prompt.js#L229) 的 `buildCompact()` 先为服装、`requirement`、`style` 预留额度，再在 [lib/prompt.js:252](lib/prompt.js#L252) 截断画面描述；截断可能落在英文单词中间。
- `publicPlanPreview()` 已经返回 `compacted`、`promptChars`、`warnings`（[lib/engine.js:95](lib/engine.js#L95)），但 [lib/index.js:1109](lib/index.js#L1109) 的 `image_generate` 返回对象没有带出这些字段。
- 原生审批预览 [lib/index.js:539](lib/index.js#L539) 虽然打印“实际提示词”，但没有打印截断警告。
- 因此 Agent 在调用前看不到真实发送版本，只能事后查 `image_history.apiPrompt` 才发现。
- 截断按 JS 字符串 `.length` 计算，中英文混排时还可能切在英文单词或 UTF-16 代理对中间。

#### 建议修复

1. `image_generate` 返回值增加：`apiPrompt`、`promptChars`、`maxChars`、`compacted`、`truncation`、`warnings`。
2. 发生任何截断时，在工具结果与原生审批预览中置顶显示警告，列出被截掉的段落。
3. `prompt`、`requirement`、`style` 等被截断时不要静默执行：可返回 `pending` 要求确认，或至少返回明确警告并阻止自动放行。
4. 将截断改为按语义/词边界切分，禁止切在英文单词中间。
5. 在工具说明中写清楚：**600 是包含画幅、画风、requirement 在内的总预算**；或者给 `image_generate` 增加 `maxChars` / `strictPrompt` 参数。

#### 验收与测试

- 长中英混排 prompt + 自定义 requirement + style 时，工具返回必须带 `compacted: true` 与具体 `warnings`。
- 被截断时不能静默直接执行。
- 截断后的 `apiPrompt` 不应出现半截英文单词。

---

### P0-2 角色参考自动注入“保持服装”，与换装/重新设计造型冲突

#### 现象

第 1 次用两个角色参考图换成粉色高定时，`fullPrompt` 中仍包含：

```text
必须保持：脸型/五官、发型/发色、眼睛、体型、标志特征、服装
默认服饰：黑色抹胸上装
严格保持角色脸型、发型、体型与服装特征一致
```

另一角色同样带有“黑色皮质短裤、过膝袜”等旧造型描述。这与提示词中的“烟粉真丝礼服 / 干枯玫瑰粉丝绒长礼服”直接矛盾。本次成图只是恰好跟了文字要求。

#### 根因

- [lib/refs.js:185](lib/refs.js#L185) 只在 `wardrobe` / `edit` 模式下把 `includeOutfit` 设为 `false`；`free` 模式一律包含服装锁定。
- 即使 `includeOutfit=false`，`typed` 仍取自 `roleRefUseHint()`；通用参考图的提示硬编码为“严格保持角色脸型、发型、体型与服装特征一致”（[lib/roles.js:977](lib/roles.js#L977)）。
- [lib/refs.js:198](lib/refs.js#L198) 又会把这个 `typed` 提示拼到身份说明前面，相当于把已排除的服装要求加了回来。
- `fullBody` 类型的参考提示同样写死了“锁定体型与服装”（[lib/roles.js:967](lib/roles.js#L967)）。

#### 建议修复

1. `roleRefUseHint()` 接收 `includeOutfit`；关闭服装锁定时，从提示词中去掉所有服装相关描述。
2. 当 `identityText` 已经拼接时，不再额外前置通用提示，避免重复和冲突。
3. 给 `image_generate` 增加显式 `outfitMode`，如 `keep` / `redesign` / `replace`；或提供按参考图配置 `use` / `ignore` 的精细控制。
4. 补测试：`free` / `edit` / `wardrobe` + 角色参考 + 改服装提示词时，断言 `apiPrompt` 不再含“保持服装”“默认服饰”。

---

### P1-1 `workbench_context.recentResult` 在工具生成后不更新

#### 现象

第 1 次生成 `img-ce8b5c69…` 后再次读取 `workbench_context`：

- `recentResults[0]` 是新图；
- `recentResult` 仍指向旧图 `img-84f34c64…`；
- `nextActions` 也继续推荐针对旧图的评图修改建议。

Agent 若依赖 `recentResult`，会误判“最近结果”。

#### 根因

[lib/creative-brief.js:377](lib/creative-brief.js#L377) 的 `recentResults` 每次实时查历史；但 `recentResult` 直接来自 `...context` 展开的旧值（[lib/creative-brief.js:379](lib/creative-brief.js#L379)）。工具生成记录不会回写客户端同步的 `context.recentResult`。

#### 建议修复

在 `creativeBriefSnapshot()` 中用最新历史记录覆盖 `recentResult`；优先按当前 `sessionId` / `projectId` 取最新完成项，找不到再回退旧字段。生成完成后也可同步事件刷新前端当前结果。

---

### P1-2 真实发生了生图调用，但预算统计显示 0

#### 现象

- 配置 `pricePerImage: 0`，预设价格 `known: false`；
- 两条生成历史记录的 `cost` 都是 `null`；
- 第一次成功生成后，`workbench_context.budget.summary` 仍是 `count: 0 / total: 0`。

容易让 Agent 或用户误以为没有消耗。

#### 根因

- [lib/engine.js:497](lib/engine.js#L497) 只有 `estimate.known && estimate.amount > 0` 才调用 `recordSpend()`。
- `summarizeSpend()`（[lib/budget.js:291](lib/budget.js#L291)）只统计已入账金额，不统计未定价调用。
- 另有 `recordUsage()` 记录用量，但 `workbench_context` 没有把它暴露到预算摘要中。
- `priceOf()`（[lib/budget.js:115](lib/budget.js#L115)）在未配置价格时返回 `known: false`，然后上层直接表现为 0。

#### 建议修复

1. 未知单价时也记录“未定价调用”的用量，至少在摘要中增加 `unpricedCount` / `unknownCostCount`。
2. 返回结果增加 `costKnown: false` 和文案：“费用未知，不是 0 元”。
3. 为 Seedream 补静态价格表，或把 `pricePerImage` 默认值改为 `null` 表示未配置。
4. 预算摘要不要只显示 `total: 0` 而不解释“未计价”。

---

### P2-1 确认 / 审批链路缺少可见回执

#### 现象

配置 `agentConfirmBeforeGenerate: true`，但两次 `image_generate` 都直接返回成功，对话中没有出现 `pending: true`、`confirmToken` 或任何确认记录。

按 [lib/index.js:1065](lib/index.js#L1065) 的代码路径，实际走的是 `requestNativeApproval() → allowed-once` 分支，而不是两段式令牌分支。

#### 问题

- 返回结果没有字段说明本次走了哪条确认路径；
- 审批预览不显示截断警告；
- 事后无法从工具回执确认用户当时是否真的看到了截断后的 `apiPrompt`；
- 如宿主自动返回 `allowed-once`，可能造成“配置了二次确认但实际无感执行”。

#### 建议修复

1. 生成结果和任务记录增加 `confirmation: "native-allowed-once" | "confirm-token" | "none"`。
2. 原生审批请求中带上 `warnings / compacted / promptChars`，并显示在确认界面。
3. 增加测试覆盖 `allowed-once`、拒绝、取消、令牌两段式等分支；若 `allowed-once` 为宿主自动放行，需要在宿主侧排查。

---

## 2. 让 Agent 调用更高效的优化

### 2.1 无副作用的生成预演

给 `image_generate` 增加 `dryRun: true`，或单独提供只读 `image_plan` 工具：

- 返回真正会发送的 `apiPrompt` 与 `fullPrompt`；
- 显示字符预算、被截断字段、截断前后 diff；
- 列出每张参考图实际注入的说明；
- 自动检测冲突（如“角色锁服装”与“换装”同时出现）；
- 返回费用估算、确认路径、是否会被直接放行；
- 不创建任务、不写历史、不调用生图模型。

同时让 `workbench_context` 直接返回 `generationLimits`：

```text
promptMaxChars、compactPrompt、agentConfirmBeforeGenerate、maxRefs、priceKnown
```

**收益：花钱之前即可发现截断、冲突和费用问题，不用事后翻历史。**

### 2.2 结构化提示词编译，替代“字符串拼接后硬截”

将提示词拆为带优先级的结构化字段：

- `identity`（角色锚点）
- `outfit`
- `pose`
- `setting`
- `mustKeep`
- `avoid`
- `posterText`
- `style`

引擎按预算拼装，超长时先压缩背景、形容词和低优先级风格词，**不能截掉 `mustKeep`、文字要求、禁止项**。同时：

- 自动去重（例如提示词和 `requirement` 重复写“只保留五官发型、服装重新设计”）；
- 返回各段占用字符及被舍弃的低优先级内容；
- 海报文字前置 lint：行数过多、英文拼写不完整、字号过小、人物头顶侵入文字区都直接警告。

### 2.3 参考图与多角色的精确控制

- 单张参考图支持用途声明：`use: ["face", "hair", "pose"]` / `ignore: ["outfit"]`；
- 任务级 `outfitMode: "keep" | "redesign" | "replace"`；
- 结构化 `characters` 参数：角色 ID、参考图 ID、名字、站位（左前 / 右后）、是否主角、本张造型描述；
- 引擎为每个角色生成一段**受保护的紧凑身份锚点**，不参与普通截断；
- 一个角色只拼一次设定，而不是每张参考图重复拼一遍；
- `role_library` 支持批量查询 `ids: [...]`；本次为了拿两个角色的完整设定和 `refId`，共调用了 4 次 `role_library`，批量后一次即可；
- `image_history` 同样可支持多条 ID 批量查询。

### 2.4 精简上下文与工具返回

- `workbench_context` 增加 `detail: "compact" | "full"`：默认只给当前草稿、限制、最新 1–2 条结果和必要警告，避免每次返回 6 条带长评语的历史。
- `image_generate` 的 Agent 返回做精简：`id / files / apiPrompt / warnings / review / cost`，不要同时重复三份提示词和完整参考图说明；完整版留给历史查询。
- 参考图只输出紧凑摘要（角色名 + refId + 用途 + 锁定项），不重复整段角色小传。

### 2.5 调用可靠性与成本可观测性

- **幂等键**：`image_generate` 增加 `idempotencyKey`；超时重试或重复提交时返回同一任务，避免重复扣费。
- **结构化错误**：失败时返回 `code`、`retryable`、Provider HTTP 状态、是否已产生费用、`historyId`；现在 catch 后只有 `{ ok: false, message }`，Agent 无法判断是否该重试。
- **未定价用量**：即使未配置单价，也要显示 `unpricedCount` 和“费用未知”。
- **可选异步**：长任务支持 `wait: false` + `jobId` 查询，避免同步调用超时导致 Agent 误判失败后重复提交。

### 2.6 让生成结果回到工作台

Agent 生成完成后，自动把最新结果同步为工作台当前结果/可继续编辑的基准图，客户端 `recentResult` 和缩略图同步更新；用户在界面中可以直接接着改，不必到历史里查找。

---

## 3. 面向绘画创作的能力补充

### 3.1 海报排版流水线：生图模型不负责画字

对杂志封面、海报、带品牌文案的图，增加类似 `poster_compose` 的工具/流水线：

1. 先生成无字底图，明确预留标题和副标题安全区；
2. 用可控字体层叠加刊名、副标题、期号；
3. 输出分层文件：底图 + 文字层 + 成品；
4. 可选 OCR / 视觉复核，检查拼写、缺字和遮挡。

即使提示词不截断，让生图模型写英文小字仍然容易出错。固定排版还能做到文字可修改、字体统一、同模板批量出系列图。

### 3.2 局部编辑与自动验收闭环

- 传 `sourceHistoryId` 时自动继承 `aspect / resolution / presetId / style`，除非显式覆盖；返回 `inheritedFrom`，避免改图时误变 1K 或丢失画风。
- 支持 `editScope`：归一化坐标框、语义区域（如“右侧人物露出的左大腿”）或 mask；Provider 不支持局部重绘时，可先 crop → 重绘 → 回贴，并在结果中返回改动区域。
- 编辑后自动做**区域外差异检查**，返回 `changedRegions`、`outsideChangeScore` 和差异图；“只去掉纹身”不再只靠肉眼确认。
- 生成时可直接传 `review: true`，把 `image_review` 结果附在同一次返回里，不必单独再发一轮；现有 `autoReviewAfterGenerate` 可扩展为返回内联评审结果与针对性检查项（五官身份、服装、手部、文字 OCR、目标修改是否完成）。
- `image_review` 支持固定区域裁剪检查，例如单独裁出手、脸、文字区、纹身区，并把问题位置以坐标框返回。

### 3.3 配方与偏好沉淀

- 增加“成功方案保存为配方”：保存提示词、参考图、参数、评图结果，成为可复用 Recipe / Prompt Template，下一条消息直接 `apply_recipe`。
- 项目/会话级偏好自动保存（粉色高级、避免元素、常用画幅、审核阈值），不必每轮重新描述。
- 长任务可用现有 `project_manage` / `director_manage` 沉淀，但应在 `workbench_context` 中更清晰展示当前项目约束及其对提示词预算的占用。

### 3.4 可选的省成本流程

- 支持“1K 草稿 → 选定后 2K 定稿/细化”的两阶段流程；在批量候选阶段默认低成本分辨率，定稿时基于 `sourceHistoryId` 放大或细化。
- 以上应作为可选策略而非强制行为，并在预演阶段明示预估费用。

---

## 4. 建议实施顺序

### 第一批：先止损，直接影响付费成图质量

1. `dryRun` 预演 + `workbench_context.generationLimits`。
2. 截断警告在工具结果 / 审批预览中可见，截断时不再静默执行。
3. 修复角色参考服装锁定与换装冲突（`includeOutfit` 贯穿 hint）。
4. 修复 `recentResult` 滞后。

### 第二批：提高修改效率与验收可靠性

1. 结构化提示词编译、去重、优先级预算。
2. 参考图用途控制、`outfitMode`、多角色站位参数。
3. `sourceHistoryId` 继承参数、`editScope`、差异检查、内联自动评图。
4. 未定价用量与结构化错误、幂等键。

### 第三批：显著提升海报类创作上限

1. 海报文字分层排版流水线 + OCR / 视觉复核。
2. 配方/偏好沉淀、紧凑上下文、批量查询。
3. 1K 草稿 → 2K 定稿的可选流程。

---

## 5. 关键验收清单

- [ ] 长中英混排提示词不会再无提示截断关键约束；工具返回 `compacted`、`warnings`、`promptChars`、`maxChars`。
- [ ] 截断或冲突时，原生审批/令牌确认界面能看到真实 `apiPrompt` 和警告。
- [ ] `outfitMode: redesign` 时，角色参考不再注入旧服装“必须保持”。
- [ ] `workbench_context.recentResult` 始终等于当前会话最新生成结果。
- [ ] 未定价生图在预算摘要中有明确计数与“费用未知”提示，不再只显示 0。
- [ ] 每次生图结果包含确认路径、费用是否可知、历史 ID。
- [ ] 局部编辑自动继承源图参数，并提供区域外变化检查。
- [ ] 海报文案由可控排版层输出，可单独修改并验证拼写。

---

## 6. 理想调用链路

```text
读取精简 workbench_context（含 generationLimits）
        ↓
dryRun 预演：查看真实 apiPrompt / 警告 / 冲突 / 费用
        ↓
用户确认（版本化审批或 confirmToken）
        ↓
生成（幂等键）→ 返回结果 + 内联评图 / OCR / 差异检查
        ↓
如仅局部瑕疵：sourceHistoryId + editScope 局部编辑 → 差异校验
        ↓
保存配方 / 更新项目偏好 → 交付
```
