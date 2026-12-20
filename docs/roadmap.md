# 后续待办与路线图（Roadmap）

本文档记录已完成能力与后续待办建议。当前基线：**0.32.0 / M60（测试 225 项）**。

> 状态说明：
> - **已完成**：核心链路已落地并通过自动化 / 真实 DSH 验收。
> - **未开始 / 待评估**：尚未实现或价值 / 时机靠后。
> - **低优先级**：能力可行但优先级靠后。

## 已完成基线（0.32.0）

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
- M45–M47 角色库重构与打磨：角色库拆分为参考图模式与提示词模式，元素卡片统一管理外观 / 脸型 / 发型 / 眼睛 / 体型 / 标志特征 / 默认服饰 / 锁定项；一次性元素修改不默认写回，满意后保存新版本；引导式「下一步」卡片、只读步骤条、默认折叠的调整区与底栏布局统一；修复角色面板样式作用域与草稿脏检查 / 离开确认
- M48–M49 项目迁移与完整度：新增单项目 `.iwb-project.zip` 导出 / 导入（引用素材、上传参考、角色快照、定稿图与历史，导入重建 id 并重映射引用，冲突改名、缺失引用清理与失败回滚）；新增项目模板 CRUD、内置 7 个只读模板、单模板 `.iwb-template.json` 导出 / 导入；删除角色 / 素材自动清理项目引用，新增「清理失效引用」与项目 Brief Markdown 导出
- M50–M53 自动整理与联动：生成后自动标签 / 分类建议、SHA-256 与同参数重复标记、项目镜头候选回填、浏览器缩略图与 dHash 近似图索引；评图后可选自动收藏 / 定稿 / 归档素材库，`organize-ops.json` 支持单条 / 按任务 / 历史卡片撤销；设置页「自动整理与维护」支持重新整理已有结果、重建重复索引、补齐缺失缩略图；接入 `ctx.sessionQuery` 历史会话搜索与结果「追溯对话」；新增导演计划、原生 Goal / Plan / Subagents、任务中心导演摘要
- M54–M56 导演模式与真实 DSH 验收：`director_manage` 支持 `shots` 直接建镜头、`name`、`aspect` / `resolution` 默认值并拒绝未知参数；原生 Goal 默认 `goalMode:"paused"`（用户确认生成后激活，支持显式 `goalMode:"active"`），沿用会话 Goal 标注「沿用 Goal」且不误暂停 / 完成；Plan mode 从 `agent.ctx` 读取 agent 作用域服务；评图输出预算提高、JSON 解析失败自动重试一次，评图失败进入 `review_failed` 并提供弹窗「重新评图」/ `action:"review"`；真实 DSH headless 与桌面端复验 Plan mode、原生 Goal、子 Agent 403 拦截、旧计划重新评图（4 镜平均 85 / 1 镜 87）
- M57–M58 UI 自检与视觉 / 动效系统（0.30.0）：完成结果卡片、角色参考图表头、项目滚动、Lightbox 说明、一致性缩略图、槽位统计、镜头编辑标签、项目未保存保护、菜单关闭、素材库空详情与 AI 素材短命名等修复；统一动效 token / 浅色主题 / 按钮与弹窗过渡；弹窗与 Lightbox 退场 ghost 动画、槽位文件拖入、Toast 图标、复制成功反馈、结果骨架屏与新增高亮、减少动效适配；真实 DSH 桌面端四工作区与关键交互复验完成；测试 215 项
- M59 多套生图模型预设（0.31.0）：配置升级 v2 `presets[]` 并迁移旧版配置；预设管理支持新建 / 复制 / 删除 / 设为默认 / JSON 导入导出（不含 Key 明文）、共用凭据提示与预设级能力覆盖；创作台、项目默认模型、角色生成、素材提取、Agent 与导演模式支持 `presetId`；确认令牌绑定预设 / 模型 / Base URL，队列并发按预设隔离，历史 / 任务 / 消费账本记录预设；原预设缺失时重试提示选择替代预设；测试 219 项
- M60 AI 创作协作提升（0.32.0）：`lib/creative-brief.js` 让 `workbench_context` 返回预设能力 / 价格 / 凭据、预算、项目进度与 `nextShot`、最近结果、失败 / 低分记录、草稿冲突与 `nextActions`；草稿上下文新增 `presetId` 并同步前端；`image_generate` 支持 `sourceHistoryId` / `sourceIndex` / `requirement` 与上传 / 历史参考图；`image_review` 返回 `suggestedDraftPatch` / `suggestedActions` 并支持 `applyToDraft`（预览 / 附带原图），评图弹窗新增「带入原图继续修改」；对话工具卡片可继续修改 / 复用 / 带入对话 / 评图 / 变体 / 存素材；`/image` 支持 `--preset` / `--project` / `edit <historyId>`；分镜支持进度与 `next`、定稿回填；素材支持 list / update / batch_update 先预览，角色支持 setPrimaryRef / updateRef；测试 225 项

---

## 核心能力（已完成）

### 1. 创作导演模式深度编排

**状态：已完成（M51 / M54 / M55 / M56）**

已完成（M51）：
- `lib/director.js` + `director-runs.json` 持久化 Goal / Plan / Todo（目标、镜头、生成、评图、重跑、完成）
- `DirectorModal`（项目「更多 → 导演模式」）与 Agent `director_manage`：preview 返回提示词、预算与 confirmToken，用户确认后提交批量生成
- 生成完成后自动启动 AI 评图，评图后计算低分 / 失败 / 缺失镜头并给出重跑建议；重跑同样必须 preview → 确认 → confirm，最多建议重跑轮数可配置
- 生成结果服务端回填项目镜头候选与状态；子任务写入统一任务队列与历史

已完成（M54）：
- `director_manage(create)` 同步 DSH 原生 Goal（已有进行中 Goal 不覆盖，沿用并提示）、原生 `todo_write` 待办，并默认进入原生 Plan mode（可由 `planMode:false` 关闭）；读取 / 更新待办 / 取消 / 完成后回写原生 Goal / 待办状态
- 新增 `director_manage(action:"briefs")` 生成只读子 Agent 并行简报（分镜草案 / 风格评审 / 角色与参考一致性评审）；主 Agent 用 DSH 原生子 Agent 工具并行委派，汇总后统一 preview → 用户确认 → confirm
- 插件侧拒绝子 Agent 的创建 / 修改 / preview / confirm / cancel 等写入操作，子 Agent 仅可读取或生成简报，不能触发付费生成
- `/jobs` 按 jobId / reviewJobId 关联导演 run，任务中心展示导演阶段、待办完成度、评图平均分与重跑次数
- `DirectorModal` 展示原生 Goal / Plan mode 同步状态

已完成（M55 / M56）：
- Plan mode 服务改为优先从 `agent.ctx`（agent 预设作用域）读取并保留插件上下文回退；不可用时给出 warning
- 原生 Goal 默认 `paused`，用户确认生成后才激活；`goalMode:"active"` 可显式立即激活；沿用会话已有 Goal（`attachedOnly`）只观察，不暂停 / 不完成，并在弹窗 / 摘要标明「沿用 Goal」与原目标
- `create` 支持 `shots` 直接新建项目镜头、`name`、`aspect` / `resolution` 默认值，明确拒绝未知参数；preview 失败错误包含逐镜头原因
- 评图失败且无评分进入 `review_failed`；弹窗「重新评图」、`POST /director/runs/:id/review`、`director_manage(action:"review")` 可在重新评图成功后再判断重跑 / 完成
- 真实 DSH headless 验收：Plan mode `active`、原生 Goal、原生待办、子 Agent 403、attachedOnly 保护；真实桌面端复验旧失败计划重新评图成功（4 镜平均 85 / 1 镜平均 87）与任务中心导演摘要

验收：

- 用户可建立「一套 8 张分镜」目标，Agent 自动拆解、确认后批量生成、逐张评图并重跑失败镜头
- 中断/恢复不丢分镜状态，子 Agent 不直接触发未经确认的生图
- 桌面端实测「重新评图」可补齐旧计划评分；真实付费确认 → Goal 激活 → 低分重跑完整闭环仍待一次用户同意的真实生图验收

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

## 规划能力（已完成 / 待评估）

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

**状态：已完成（M50）**

已完成：

- 生成结果自动标签 / 分类建议（本地元数据 + 提示词关键词，不额外调用模型）
- 完全重复（输出文件 SHA-256）、同参数重复（提示词 / Provider / 模型 / 参数 / 参考图指纹）与近似图（浏览器 Canvas dHash）检测，只标记不删除
- 缩略图：浏览器 Canvas 生成并上传缓存到 `workbench/thumbs/`，`/file?thumb=` 优先返回缩略图并回退原图
- 生成完成后服务端回填项目镜头候选结果；评图后按阈值自动收藏、可选自动定稿（不覆盖已有定稿）与可选自动归档到素材库（直接复制输出文件）
- 全部动作写入 `organize-ops.json`，支持单条、按任务与历史卡片「撤销自动整理」
- 设置页「自动整理与归档」配置：总开关默认关闭，自动收藏阈值 / 自动定稿 / 自动归档默认关闭，可配置归档分类
- 不移动、不删除 `outputs/` 原始文件

验收：

- 批量生成后结果能自动整理且不会误删原始输出（`tests/organize.test.mjs` 覆盖）

### 9. 历史会话搜索联动

**状态：已完成（M51）**

已完成：

- 新增 `lib/session-search.js`，通过 `ctx.sessionQuery` 搜索历史会话（按当前会话 cwd 限定工作区）并读取会话标题
- `POST /sessions/search`、`POST /sessions/trace`；全局搜索新增「会话」范围，可把匹配片段带入提示词
- 生成结果「更多操作 → 追溯对话」展示对应 DSH 会话中的用户消息 / 工具调用 / 评图等事件，并可带入提示词
- 历史会话搜索在宿主未启用 sessionQuery 时返回 unavailable 提示而非报错
- Agent 工作流 guidance 引导优先使用平台 `session_search`

验收：

- 能按自然语言从历史会话里找到对应创作过程与参数（`tests/session-search.test.mjs` 覆盖）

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

**状态：已完成（M48 / M49 / M51）**

已完成：

- 单项目导出 / 导入（`.iwb-project.zip`）：导出预览、可选携带引用素材与上传参考、关联角色快照、定稿图片与最小历史记录；导入重建 project / shot / history id 并重映射素材、角色、上传参考、定稿历史引用，冲突自动改名，缺失引用清理并返回 warnings，失败整体回滚
- 项目模板：内置角色套图 / 商品图 / 场景概念 / 短分镜 / 海报封面 / 人物设定 / 场景多角度只读模板 + 自定义模板保存（只保留类型、Style Bible、镜头结构）、改名 / 删除、用模板新建项目；随标准 / 完整备份导入导出
- 单模板 JSON 导出 / 导入（`.iwb-template.json`，重名追加「（导入）」）
- 与完整备份 ZIP 区分：单项目包只含当前项目及其依赖，不包含配置 / API Key / 其他项目 / 候选结果
- 项目 Brief 文档：一键导出 Markdown，包含项目目标、风格设定、服装、关联角色、固定参考与镜头清单
- 失效引用清理：删除角色 / 素材自动清理项目对应引用与角色服饰引用；项目菜单支持按存在性清理失效角色、素材、上传参考、历史结果引用

验收：

- 一个项目可独立导出并在另一台机器导入，镜头与风格不丢失（`tests/project-transfer.test.mjs` 覆盖）

### 13. Provider 能力扩展（待评估 / 低优先级）

**状态：未开始（低优先级）**

说明：当前 Provider 契约为 Ark Seedream 5.5；局部修改通过原图 + 修改指令完成，尚不能保证只改指定像素。

待做：
- 接入支持显式 mask 的 Provider，提供像素级局部重绘
- 按现有 Provider 契约接入更多生图模型适配器

验收：
- 指定蒙版区域局部重绘不改变区域外画面
- 新 Provider 遵守统一能力声明、预算与确认令牌规则

### 14. 可选产品打磨（按需）

- 自动标签增加可选 AI 标签（当前为本地规则，不额外调用模型）
- 自动整理记录按生成任务聚合 / 批量撤销
- 维护页清理孤立缩略图 / 全量重建索引

---

## 建议的下一批顺序

1. **真实付费导演闭环验收**：用户明确同意后验证「preview → confirm → Goal 激活 → 自动评图 → 低分 `retry_ready` → 确认重跑」
2. **Schedule 定时创作**（低优先级）：每日灵感提醒、定时续跑分镜，明确会话生命周期限制且不静默付费
3. **Provider 能力扩展**：mask 局部重绘与更多模型适配器
4. **可选打磨**：AI 标签、整理记录聚合、孤立缩略图清理 / 全量重建索引

## 持续待验证

- 真实 Seedream 5.5 已由桌面端生成 114 张历史结果实证；`npm run smoke -- --probe` 仍需临时 `ARK_API_KEY`，可选
- AI 评图已用真实 `deepseek-account` 视觉模型与桌面端「重新评图」验证（4 镜平均 85 / 1 镜平均 87）；参考图理解 / 角色 AI 识别仍以 mock 与真实触发场景为主，尚未做完整端到端验收
- 真实 DSH Agent 会话下的 `director_manage` / Plan mode / 原生 Goal / 子 Agent 403 已通过 headless 与桌面端验证；`workbench_draft_update` 实时同步与 `storyboard_manage` 全流程仍待真实会话验收
- 真实付费导演闭环（确认生成后激活 Goal、低分重跑）待用户同意一次付费调用
- UI 已通过真实 DSH 桌面端复验：图片创作 / 项目 / 素材库 / 角色库四工作区，任务弹窗与 Lightbox 退场、槽位拖放、提示词复制反馈；深浅主题与减少动效已做样式 / 桌面检查

## 约束

- 任何付费生图 / 角色生成 / 素材提取继续遵守「展示提示词 → 用户确认 → 执行」规则
- Agent 反向修改草稿不得自动触发付费生成
- Subagent 默认不执行付费生图；由主 Agent 汇总并统一确认
- 新能力优先复用 DSH 原生能力（Skills / Goal / Plan / Todo / Subagents / `ask_user_question` / Attachments / Jobs）
- 文档与阶段记录与 README / 当前测试数保持一致（当前 M60 / 225 项测试）
