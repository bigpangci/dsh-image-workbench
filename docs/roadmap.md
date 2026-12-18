# 后续待办与路线图（Roadmap）

本文档记录已完成能力之后的待办建议，按来源分为「P0/P1 评估中已部分完成」与「尚未开始」。当前基线：**0.29.0 / M44**。

> 状态说明：
> - **已部分完成**：核心链路已落地，但覆盖范围或自动化程度还不完整。
> - **未开始**：尚未实现。
> - **低优先级**：能力可行但价值或时机靠后。

## 已完成基线（0.29.0）

- AI 评图（手动触发、结构化评分、问题与建议提示词、写回历史、Agent `image_review`）
- Agent 反向修改工作台草稿（`workbench_draft_update`、前端轮询同步、不触发付费生成）
- 8 个内置 DSH 创作 Skills
- 生成完成后自动评图（设置开关，可关闭）
- 批量评图任务队列与结果汇总
- 参考图 AI 理解（主工作台非角色参考图卡片，M41 扩展为全入口 + 缓存，M42 支持批量理解与素材重新提取）
- Agent 草稿精细编辑（M43：`refOps` 精确增删替换参考图 / 设置主角；修改 diff 与一键撤销；冲突提示）
- 全局长期偏好（M43：默认画风 / 避免元素 / 光线 / 色彩 / 负面反馈；进入提示词优化、灵感问答与 Agent 上下文）
- 创作项目 / Style Bible / 分镜镜头清单与 `storyboard_manage`
- `reference_analyze` / `reference_save_asset` / `project_manage` Agent 工具
- M39 稳定性修复：切会话完整重置工作台草稿与角色槽位、过期的前端上下文同步不会覆盖 Agent 草稿、Agent 改 mode+roleIds 按新选择角色、`/image` 改为预览 + confirm 令牌两步、Agent 生图二次确认默认开启、`/config` 损坏保留副本并在界面提示、只读 `image_history` 工具、Skills 工具契约对齐
- M40 稳定性批次 2/2：项目 / 提示词模板纳入标准备份并支持导入回滚；完整备份恢复历史 / 任务并同步刷新缓存；迁移覆盖历史回收站并提示旧分类目录；新增旧历史 / 任务保留天数清理入口；项目 / 模板 / 旧素材目录配置缓存与损坏副本保留
- M41 体验与智能辅助：共享设置 hook 合并两处设置逻辑；项目 / 模板损坏 warning 全入口展示；备份快照按需读取与旧历史立即释放空间；素材库扫描恢复线性；参考图 AI 理解缓存 + 素材库 / 历史 / 大图 / 对比 / 角色参考入口；生成后自动评图与批量评图队列 / 汇总 / Agent 支持
- M42 评图与参考图增强：A/B 对比 AI 差异分析；自动标记最佳 / 问题图并按建议重跑（保留付费确认）；右侧栏结果详情 AI 评图；多参考图批量理解与汇总；素材库「重新提取」更新名称 / 分类 / 标签 / 描述
- M43 Agent 草稿与偏好：`workbench_draft_update` 支持 `refOps` / `action:preview` / `action:undo`；草稿变更 diff、撤销快照与冲突提示进入上下文与前端；全局偏好持久化与设置 UI
- M44 自然语言检索与预算保护：`workbench_search` + `GET/POST /search` 统一检索历史 / 素材 / 角色 / 角色版本 / 分镜镜头；全局搜索弹窗（Ctrl/Cmd+K）支持一键复用 / 带入槽位 / 选用角色 / 设为版本基准 / 应用镜头；`lib/budget.js` 成本估算、消费账本、会话 / 项目 / 单次预算与确认或拦截策略；所有付费 HTTP 路由与 Agent 工具有预算闸门；Agent 超预算时接入 DSH 原生 `userQuestions`（`ask_user_question`）并保留 pending 令牌 / `budgetOverride` 回退

---

## P0/P1 评估中已部分完成

### 1. 创作导演模式深度编排

**状态：已部分完成**

已有：分镜镜头清单、项目风格、批量生成、AI 评图、`iwb-storyboard` Skill。

待做：

- 真正接入 DSH 原生 `Goal / Plan mode / todo_write`，把长目标持久化
- 接入 Subagents / Workflow / Agent Team，支持并行方案探索、分镜草案、风格评审
- 主 Agent 负责汇总与付费生成，子 Agent 默认只做文本/评图任务，避免重复收费
- 自动导演闭环：目标 → 分镜 → 批量生成 → 逐张评图 → 重跑失败镜头 → 标记完成
- 长任务进度在任务中心与项目镜头状态中统一展示

验收：

- 用户可建立「一套 8 张分镜」目标，Agent 自动拆解、确认后批量生成、逐张评图并重跑失败镜头
- 中断/恢复不丢分镜状态，子 Agent 不直接触发未经确认的生图

### 2. 视觉反馈闭环增强

**状态：已完成**

已完成（M41）：生成完成后自动评图开关、批量评图队列与结果汇总、`image_review(historyIds)`。

已完成（M42）：A/B 对比图 AI 差异分析（`POST /history/compare`、`image_compare` 工具、对比弹窗）；最佳图 / 问题图标记；低分结果与评图弹窗「按建议重跑」（走原有确认令牌）；右侧栏结果详情「AI 评图」。

验收：

- 批量生成后能查看所有图片的评图结果与推荐保留项
- 自动评图可配置，且不自动产生额外生图费用

### 3. 参考图理解覆盖扩展

**状态：已完成**

已完成（M41）：素材库详情 / 角色参考图 / 历史卡片 / 大图 / 对比弹窗「AI 理解」入口，分析结果持久化缓存与强制重新分析。

已完成（M42）：多张参考图批量分析与汇总（`POST /reference/analyze/batch`、槽位「批量理解」、`reference_analyze(items)`）；素材库详情「重新提取」并可写回名称 / 分类 / 标签 / 描述。

验收：

- 从素材库、角色库、历史记录打开的图片都能触发 AI 理解
- 批量参考图只调用一次模型并可逐张应用建议

### 4. Agent 草稿编辑范围扩展

**状态：已完成**

已有：`workbench_draft_update` 支持 prompt / requirement / mode / style / project / roleIds / aspect / resolution / count / transparent。

已完成（M43）：

- `refOps` 支持 `add` / `remove` / `replace` / `clear` / `set_main_role`，可按 uid / match / slot+index 精确增删替换参考图并调整主角
- `action: preview` 返回前后 diff 而不写入；`action: undo` 与前端「撤销 / 继续撤销」可回退最近 Agent 修改；修改记录保存在上下文快照中
- 冲突提示：缺失必填槽位、模式不支持的槽位、原图多张、参考图超限、多主角、换装模式默认服饰冲突
- 前端显示 Agent 草稿变更 banner、差异弹窗、冲突提示与一键撤销

验收：

- Agent 能「只替换姿势参考」「移除某个角色参考」而不需要重新上传
- 应用前能查看与当前草稿的差异并可撤销

---

## 尚未开始

### 5. 历史与素材自然语言检索

**状态：已完成（M44）**

已完成：

- 新增 `lib/search.js`、`GET/POST /api/image-workbench/search` 与 Agent `workbench_search`，统一检索历史记录、素材库、角色、角色版本与项目分镜镜头
- 解析中文 / 英文关键词、类别（服装 / 发型 / 姿势 / 场景 / 道具）、画风、模式、状态、收藏、未使用、时间范围（今天 / 昨天 / 本周 / 上周 / 本月 / 最近 N 天）与“这个角色 / 当前项目”上下文
- 角色版本按一致性得分 / 版本号排序，支持“这个角色哪个版本的脸最稳定”
- 结果携带 `payload` / `reuse`：历史复用参数 / 带入槽位 / 设为基准，素材带入槽位，角色选用，角色版本 `POST /roles/:id/versions/:v/baseline` 设为基准，分镜镜头应用
- 主工作台新增「全局搜索」弹窗（顶栏按钮 + `Ctrl/Cmd+K`）与范围筛选

验收：

- 自然语言查询能返回准确的历史 / 素材 / 角色版本，并可直接复用（`tests/batch7.test.mjs`）

### 6. `ask_user_question` 与预算决策

**状态：已完成（M44）**

已完成：

- Agent 预算超限时优先调用 DSH 原生 `ctx.userQuestions.ask`（`ask_user_question` 同一服务），给出「取消本次生成 (Recommended)」/「仍要生成（超出预算）」2 个选项；拒绝或取消不创建任务、不调用模型
- 无 `userQuestions` 时回退 DSH 原生 `approval`；两者都不可用时返回 `requiresBudgetConfirmation` + 一次性 `confirmToken`，必须显式传入 `budgetOverride:true` 才会继续，重复提交需重新获取令牌
- `WORKFLOW_GUIDANCE` 要求 Agent 在风格方向不明确、角色 / 服装冲突、批量范围不明确或预计超预算时先调用 `ask_user_question`，推荐项放第一并标 `(Recommended)`
- 生成确认弹窗展示张数、模型、分辨率、预计费用、会话 / 项目已用与上限，并展示预算风险

验收：

- 关键歧义先结构化询问，不再靠 Agent 猜测
- 批量任务可在确认前看到数量与预算风险
- 预算拒绝后不会重复提交或绕过确认令牌（`tests/batch7.test.mjs`）

### 7. 全局长期偏好记忆

**状态：已完成**

已完成（M43）：

- 全局偏好（默认画风、避免元素、光线偏好、色彩偏好、负面反馈）持久化到 `<workbenchRoot>/preferences.json`
- `GET/PUT /preferences` 与 `/state` 暴露偏好；损坏文件保留 `.corrupt-*` 副本并给出 warning
- 提示词优化、灵感问答与 `workbench_context` 自动注入长期偏好；新会话 / 右栏在未指定画风时使用默认画风
- 主工作台「记住偏好」、模型设置弹窗与 DSH 设置页均可查看、编辑、清空偏好

验收：

- 用户说“以后都不要文字 / 喜欢胶片颗粒”，后续提示词优化与生成建议自动遵循
- 偏好可管理、可清除，不污染项目级 Style Bible

### 8. 自动后处理与归档

**状态：未开始**

待做：

- 生成结果自动打标签、分类、生成缩略图
- 重复 / 近似图检测
- 自动收藏高质量结果、自动归入项目或角色参考
- 自动归档到项目目录 / 素材库（需可关闭、可撤销）

验收：

- 批量生成后结果能自动整理且不会误删原始输出

### 9. 历史会话搜索联动

**状态：未开始**

待做：

- 结合 DSH Session / session_search 找回过去会话中的提示词决策
- 追溯某张历史图当时为什么这么写提示词
- 跨会话复用成功方案与参考图组合

验收：

- 能按自然语言从历史会话里找到对应创作过程与参数

### 10. Schedule 定时创作

**状态：未开始（低优先级）**

说明：DSH 的 Schedule 是会话内提醒，依赖会话存活/恢复，不是外部推送服务。

待做：

- 每日灵感提醒
- 定时批量生成 / 定时继续未完成分镜
- 明确展示调度依赖会话生命周期的限制

验收：

- 定时任务可按预期进入会话队列，且不产生静默付费请求

### 11. 成本 / 预算保护

**状态：已完成（M44）**

已完成：

- Provider 配置新增 `pricePerImage` / `priceCurrency`（默认 0 表示未配置），`lib/budget.js` 按单张 / 批量 / 角色一致性计划估算费用；也兼容 Provider 模块静态 `pricing.perImage` / `byResolution`
- `budget.json` 持久化单次 / 会话 / 项目预算上限、币种与 `enforce: confirm | block`
- `spend-ledger.jsonl` 记录成功生成的估算消费（会话 / 项目 / 历史 id / 模型 / 类型），历史删除或清理后消费记录仍保留
- `GET/PUT /api/image-workbench/budget` 提供设置与消费统计；顶栏「预算」入口、确认弹窗与设置页「预算与消费」卡片
- 所有付费入口（工作台生成 / 历史重试 / 角色生成 / 一致性 / 素材提取）与 Agent 工具（`image_generate` / `image_batch_generate` / `role_manage` / `asset_manage`）统一预算闸门；超出时按策略要求明确确认或直接拦截
- 生成历史保存 `sessionId / cost / costCurrency / costKnown`

验收：

- 超预算的批量任务在提交前被拦截或需明确确认
- 不会因为 Agent 循环产生不可见消费（`tests/batch7.test.mjs` 覆盖 HTTP 与 Agent 路径）

### 12. 单项目导入导出 / 模板

**状态：未开始**

待做：

- 单项目导出 / 导入（含 Style Bible、镜头、固定角色、引用素材 id）
- 项目模板（分镜套图、角色设定、商品图、海报等）
- 从项目生成创作说明 / Brief 文档
- 与现有完整备份 ZIP 区分：单项目可分享、可版本管理

验收：

- 一个项目可独立导出并在另一台机器导入，镜头与风格不丢失

---

## 建议的下一批顺序

1. **自动后处理与归档**（自动打标 / 分类、近似去重、自动收藏高质量结果、可撤销归档）
2. **历史会话搜索联动**（DSH Session / session_search 追溯提示词决策与跨会话复用）
3. **Goal / Plan / Todo / Subagents 深度导演流程**（目标持久化、并行方案、主 Agent 统一确认付费生成与自动重跑闭环）
4. **单项目导入导出 / 项目模板**

## 持续待验证

- 真实 Seedream 5.5 付费冒烟（配置 ARK Key 后运行 `npm run smoke -- --probe`）
- 真实可用视觉模型下的 AI 评图 / 参考图理解 / 角色 AI 识别端到端验证（当前开发环境临时 Key 无效，成功路径由 mock 覆盖）
- 真实 DSH Agent 会话下的 `workbench_draft_update` 实时同步与 `storyboard_manage` 全流程验收

## 约束

- 任何付费生图 / 角色生成 / 素材提取继续遵守「展示提示词 → 用户确认 → 执行」规则
- Agent 反向修改草稿不得自动触发付费生成
- Subagent 默认不执行付费生图；由主 Agent 汇总并统一确认
- 新能力优先复用 DSH 原生能力（Skills / Goal / Plan / Todo / Subagents / `ask_user_question` / Attachments / Jobs）
