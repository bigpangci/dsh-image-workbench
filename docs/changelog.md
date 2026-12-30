# 阶段记录（Changelog）

> 当前发布版本 `0.40.0`（M63）；历史里程碑里的测试数为当时统计，当前测试基线见 [testing.md](./testing.md)。
> 功能一览见 [features.md](./features.md)。

## 阶段记录

- 合并 `origin/main`（M65–M66）：保留项目矩阵铺镜头 / 批次管理 / 成片回流 / 一页一镜 / 角色词卡与 Agent 角色换装、批量 `dryRun` / 精简返回、原生审批；合入 main 的 `shotId` 镜头继承、`project_manage` / `director_manage` compact、`generate_project_shots`、参考图默认描述与提示词预算分配、角色资产标准档案照要求；「有意变化」统一为项目级 `intendedShotDiffs`（移除按镜头 `intendedDiffs`）；项目分镜工具栏合并 main 的 `shotToolbar` 与分支的批次筛选 / 矩阵铺镜头 / 连续审片；测试 380 项
- M64（Agent 角色链路优化）：`role_manage` 新增 `addRef`，支持 `dataUrl` / `tmpId` / `filePath` / `historyId` 来源，并校验图片格式与 30MB 上限；上传附件、临时参考图、本地图片可直接设为角色参考图，`primary:true` 可设基准；工作流 guidance 与 `iwb-character-sheet` 技能补充“先查 schema、不读插件源码、不写脚本改数据目录、不额外评图”约束；README 补充数据目录与沙箱说明；修复 DSH 重启后角色生成首轮误报「请先填写 API Key」（生成相关工具统一在调用前刷新运行时凭据）；角色资产生成改用去重精简 profile 与独立档案照 requirement，有参考图且存在结构化字段时省略 appearance，参考图说明按 origin 区分上传基准原图与生成头像，同步角色技能评图规则，`role_manage` 生成/一致性默认返回精简结果（`includeDetails:true` 才返回完整 job / role），Agent 视图摘要使用 `promptDisplayTruncated` / `promptDisplayLimit` / `promptNote` 说明展示截断；明确生成类工具确认语义：DSH 原生审批 `allowed-once` 直接执行并返回 `confirmation:"native-allowed-once"`，原生审批不可用或被拒绝时返回 `pending + confirmToken`（`confirmation:"confirm-token"`），并同步工具描述与 guidance
- M64 补充（Agent 批量与角色换装）：`image_batch_generate` 新增 `dryRun` 预演与 `includeDetails` 详情开关，默认返回精简 agent 视图（`items` 仅保留 `status / historyId / file / error / promptChars / warnings`，`wait:true` 不再返回完整 job 提示词副本），批量审批与角色一致性 pending 汇总并展示每项 `warnings`；`references[].roleOverride` 与顶层 `roleOverrides` 支持“只更换服装 / 新造型”并自动解除服装锁、排除默认服饰，换装缺少服饰参考时报错给出替代路径；压缩提示词优先保留自定义 `requirement`，不再固定截到 60 字，角色设定/参考图摘要后置裁剪
- M66（参考图描述与资产生成提示词修复）：无描述参考图按槽位补可执行默认说明（原图 / 人物 / 服饰 / 姿势 / 场景 / 道具）并同步用于完整与压缩提示词；压缩提示词把参考图预算平均分给各图描述，避免固定 24 字截断丢失角色外观与服装细节；素材提取不再追加自由创作默认要求；角色资产生成改用标准档案照要求（不加入场景或动作），角色一致性测试保留场景出演要求；补充 `docs/archive/workspace-layout-study.html` 布局交互草案；回归测试 342 项
- M65（Agent 接口精简与项目批量工具）：`project_manage` get / create / update / set_active 默认返回 compact 视图（项目元信息、进度统计与逐镜预检：shotId / 标题 / 服装 / apiPrompt 字数 / 截断与警告 / 预估费用），保存前即可发现压缩截断与风格警告，`compact:false` 返回完整项目；`director_manage preview`（及无令牌 confirm）默认精简镜头项（省略重复的 prompt 与 fullPrompt，保留实际 apiPrompt、字数、截断与警告、费用），`compact:false` 返回完整预览与摘要；新增轻量工具 `generate_project_shots`，直接复用项目风格 / 角色 / 每镜服装方案与参考图，默认处理 planned / failed 镜头，支持 shotIds / 画幅 / 分辨率 / 预设覆盖、二次确认令牌、预算闸门、等待或返回 jobId，不创建 Goal / 待办、不自动评图；客户端工具卡片与 workflow guidance 同步；新增 2 项回归测试（共 342 项）
- M64（Agent 分镜生成接口修复）：修复 `updateProject` 忽略 `outfitMode` 导致项目服装方案创建后无法切换；修复 `evaluateBudget` 汇总字段缺失 `inputAmount` / `outputAmount`（undefined）导致 `image_generate` dryRun / 预算返回无法无损 JSON 序列化；`image_generate` 与 `image_batch_generate` 的 tasks[] 支持 `shotId`，自动继承镜头提示词 / 要求 / 模式 / 画风 / 画幅 / 分辨率 / 生效服装方案与参考图（显式参数优先，历史记录保留 `shotId`），并在工具 description 与 workflow guidance 写明使用规则；新增 2 项回归测试（共 340 项）
- M63（0.40.0，2026-12-24，产品质量与体验专项）：完成 0.33–0.38 全部 24 项规划验收（预算共享预占与逐张结算、计划校验与确认、四工作区响应式与键盘状态、A/B 对比与续改返回、角色本次替换与失效参考拦截、素材跨类选材、项目连续审片与相邻差异、导演选镜/逐镜改词/失败低分混合重跑/重启恢复）；补齐请求准入与下载重试、生成血缘版本链、单张重新生成、交互标注、5.0-flash 模型档案与用量账本；修复预算按实际尺寸/输入图数结算、下载重试核销与并发锁、会话草稿隔离与历史图编号、多角色提示词编号与压缩保留、历史续改窗口/版本链恢复、连续审片修复定位、百条候选分批读取与批量评图筛选竞态、工作台初始化与素材分页请求取消；新增 `scripts/bench-browser.mjs` 与浏览器渲染/内存/滚回基线，自动化测试 329 项，真实 DSH 宿主与人工验收全部完成
- M62（助手操作条与 Agent 可观测性）：主工作台新增收起态助手操作条与浮层会话、快捷动作推荐与建议卡；`workbench_context` 增加生成限额、预算定价与未定价用量、最近结果刷新；`image_generate` 支持 `dryRun`、截断与质量警告；`role_library` / `image_history` 批量查询；冷启动刷新 DSH 凭据
- M61（UI 走查修复）：修复会话搜索未声明服务异常与弹窗高度跳动；修复带入对话前上下文未 flush 导致的草稿回退；透明提取提示词改为透明背景；预算默认未配置单价/上限时明确显示「未启用费用保护」，预算单价状态按当前选择预设读取；切换创作模式保留画风并跨刷新按会话/模式持久化；添加镜头取消后清理表单错误；任务错误友好化并提供可折叠技术详情；带入对话（含历史结果/右侧栏）默认传简版意图并保留完整提示词入口；特殊角色参考启用前显示应用内确认弹窗且「全部」跳过特殊设定图；同步优化全站小字、右侧栏详情操作分组、槽位网格与 toast 避让

- M2：在线参考图库、DSH 0.3 对话输入框填充（Lexical contenteditable + 隐藏 file input + drop/paste 兜底）
- M3 基础版：素材创作工作区（手动框选、保存原图、写入本地素材库）；M7 补内置 Canvas 自动框选主体；M23 起改为调用生图 Provider 的 AI 提取（透明背景 PNG / 纯色背景）
- M4 基础版：独立角色库（角色 CRUD、参考图/主参考、质量检查、版本快照与真实回滚、用于创作）
- M5 基础版：角色三视图生成、一致性测试（2 张不同场景测试图 + 人工评分）、旧人物素材导入
- M6 基础版：环境变量 API Key 回退（`ARK_API_KEY` / 自定义 `apiKeyEnv`）、角色库删除两步确认与回收站
- M7：DSH credentials 服务集成、Canvas 自动框选/透明抠图、素材编辑与删除、角色锁定保护、回收站恢复 UI、版本对比、默认服饰关联、历史分页、配置画幅形状选择器、真实 Seedream 冒烟脚本
- M7.1：清理未使用导出/图标/路由别名与旧文档描述，统一样式与数据目录说明；将前期交互预览与开发计划归档到 `docs/`
- M8：设置页新增「存储位置」，支持自定义数据根目录、独立本地素材库目录和生成图片目录，支持迁移现有数据与存储位置指针/环境变量覆盖
- M9：角色创建简化（名称 + 外观描述 + 折叠高级设定）；支持按文字参数生成初始参考图、三视图和 3×2 表情组，生成结果自动加入参考图并产生版本快照
- M10：角色创建时支持上传参考图（最多 6 张、主参考/标签/移除），创建时可选择生成初始参考图 / 三视图 / 表情组；创建接口支持随角色写入初始参考图，生成时自动带入参考图
- M11：角色库界面精简为两栏（角色列表 + 单一详情面板）；移除重复的只读中心栏、质量检查清单、状态筛选复杂项，把一致性、版本、锚点、默认服饰和删除收进「更多设置」
- M12：非自由创作模式精简（只展示必填参考槽位、可选参考折叠、隐藏冗长提示、抽离生成设置与提示词预览；局部修改/风格重绘隐藏素材架；自动选中缺失必填槽位）；素材创作表单精简（素材信息折叠、类型紧凑排列、移除说明堆叠）
- M18：性能与可靠性优化——提示词预览拆分元信息解析并支持取消、历史索引/压缩/搜索/收藏/软删除/复用参数、图片流式响应与 ETag/304、移除图片请求凭据刷新、聊天工具补齐 `hairs`/`poses` 与角色引用及 `role_library`、角色生成进入统一后台任务队列并支持取消、Blob URL 引用计数 LRU + `revokeObjectURL`、事务式安全存储迁移、存储统计与回收站/临时文件清理、角色/素材/脱敏配置 ZIP 备份导出
- M19：界面与扩展性收尾——子组件 memo 化与稳定回调、弹窗无障碍与键盘操作、`:focus-visible`/reduced-motion、DSH 浅色主题适配、参考图压缩与总大小预算、多 Provider 配置抽象与动态配置表单、角色摘要分页与详情按需加载、ZIP 备份导入、历史失败一键重试
- M20：P0 稳定性修复——备份导入解压炸弹防护（单文件 64MB / 总量 256MB / 条目上限与 `maxOutputLength`）、完整预校验后事务写入与失败回滚；存储迁移兼容已存在空目标目录并禁止源/目标路径交叉复用；素材与角色回收站重置删除时间戳；素材库跨盘删除回退为复制后删除；新增 6 项回归测试（共 65 项）
- M21：P1 收口——Provider 能力全面驱动配置校验 / 生成 / 前端文案与配置表单；任务启动回收孤儿记录、卸载取消任务、前端持久化 jobId 并在刷新 / 切页后恢复、404 与连续失败停止轮询；历史与角色请求竞态取消、统一刷新入口、角色单一列表与 Shelf 独立最近历史；历史搜索缓存单次过滤、素材库摘要分页、异步存储统计与流式备份导出；工具卡片 / globalToast 浅色主题、键盘与 ARIA 补齐、全局任务状态提示；新增 5 项 P1 回归测试（共 70 项）
- M22：P2 产品闭环——结果卡片新增下载原图 / 存素材 / 设为角色参考 / A/B 对比与 usage、耗时、requestId 展示；新增全局任务中心（`/jobs` 跨工作区查看与取消）；新增提示词模板保存 / 收藏 / 套用 / 删除；新增完整版备份导出（含 outputs 与 history）及导入恢复；新增 4 项 P2 回归测试（共 74 项）
- M23：素材创作 AI 提取——新增 `lib/asset-actions.js` 与 `POST /api/image-workbench/library/extract`，后台任务调用当前 Provider 把参考图中的服饰 / 发型 / 姿势 / 场景 / 道具提取为干净素材图（1K、`watermark: false`，可选透明背景 PNG），结果自动写入本地素材库；前端支持整图或框选合并裁切、轮询任务阶段，全局任务中心识别 `asset-extract` 并可跳转素材创作；移除浏览器端本地抠图；新增测试（共 78 项）
 - M24：素材库重构——新增独立「素材库」工作区与网格 / 详情 / 批量操作；`lib/library.js` 扩展散图自动转文件夹、跨分类移动、封面 / 部件编辑、收藏、使用记录与最近使用排序；`queryLibrary` 支持标签 / 收藏筛选、排序、分类计数与标签 facets；新增素材详情 / 收藏更新 / 使用记录 HTTP 接口；支持拖拽图片 / 文件夹导入与点击多选导入；创作页侧栏简化为快速选材；新增 3 项测试（共 81 项）
- M25：提示词透明化与 AI 辅助——自动要求支持查看 / 修改 / 清空 / 恢复默认；角色生成支持补充要求与查看默认提示词；新增 `lib/prompt-assist.js` 与 `POST /api/image-workbench/prompt/assist`，通过 DSH 默认对话模型生成提示词建议（替换 / 追加 / 换一版 / 空描述起草）；新增 4 项测试（共 85 项）
- M26：生成前二次确认与任务提示词留存——新增 `lib/confirmations.js` 一次性确认令牌与 `/workbench/generate/preview`、`/roles/:id/generate/preview`、`/roles/:id/consistency/preview`、`/library/extract/preview`、`/history/:id/retry/preview`；所有生成入口先展示实际发送提示词 / 参数 / 参考图，确认后才启动任务；任务中心与历史记录可查看执行提示词，角色一致性结果与重试保留完整提示词；新增 3 项测试（共 88 项）
- M27：任务持久化与 Agent 确认——新增 `lib/tasks.js` 持久任务日志（最近 200 条、中断恢复），任务中心与 `/jobs` / `/job` 合并历史任务；确认令牌改为保存轻量引用并在确认时重建校验提示词/模型；新增 `image_generate` 的 `agentConfirmBeforeGenerate` 两阶段确认策略与对话任务记录；新增 5 项测试（共 93 项）
- M28：Agent 写操作与一致性工作流——新增 `role_manage` / `asset_manage` / `image_batch_generate` / `workbench_context` 与工作台上下文同步；「带入对话」优先走 DSH 原生草案与附件接口；角色一致性支持自定义场景、逐张评分/问题标签/建议、版本记录与合并重跑；完整备份包含任务记录；新增 5 项测试（共 98 项）
- M29：工作台上下文按会话隔离——HTTP `/context` 读写支持 `sessionId`，`workbench_context` 按当前 Agent 会话读取上下文；前端同步附带当前会话 ID 并在切换会话时刷新；新增 1 项测试（共 99 项）
- M30：右侧栏工作台与会话级上下文绑定——注册 DSH 右侧栏 tab 与引导入口，提供快速创作 / 任务进度 / 最近生成 / 带入对话；右侧栏使用 session-scoped slot 的真实 `sessionId` 同步上下文，主工作台订阅活动会话，`conversation.composer.dock` 注册会话桥；新增主工作台「右侧栏」入口与右侧栏「完整」入口
- M31：平台深度融合——会话上下文落盘与刷新恢复、任务会话归属与 DSH Jobs 桥接（含抑制空闲会话唤醒）、DSH 原生审批与 `confirmToken` 回退、DSH 设置页「图片工作台」、`/image` 命令与工作流 guidance、`dsh-resource://image-workbench` 图片资源协议、统一工具卡片、右侧栏结果详情操作与 AI 提示词辅助；新增 5 项测试（共 104 项）
- M31.1（0.22.1）：修复右侧栏与设置页把 `options.promptAssist` 误读为顶层 `state.promptAssist` 的问题；AI 优化 / 帮写现在正确使用 DSH 当前对话模型
- M31.2（0.22.2）：重排「新建角色」表单——内容限宽居中、基础设定与参考/生成双栏卡片、参考图空态上传区、紧凑参考图卡片、2×2 生成类型选择，底部操作区提示与按钮同行且主按钮不再通栏拉伸
- M31.3（0.22.3）：角色摘要补充参考图元数据；创作选择角色 / 用于角色出演时按主参考优先带入全部参考图（头像 / 全身 / 表情 / 转面板等，受单次参考上限约束），槽位卡片展示参考类型并支持逐个移除
- M32（0.23.0）：角色引用分层——角色资产全部保留，创作槽位改为角色绑定卡，展示头像/全身/表情/转面板并可逐个切换；默认按模式智能选择（主参考 + 互补参考，普通场景不默认带设定图拼图），支持「智能推荐 / 全部」；后端按参考类型输出约束描述，Agent 角色引用与 UI 共用展开逻辑；新增 2 项测试（共 106 项）
- M33（0.24.0）：角色 P1——多角色同框（多个角色绑定卡、主角/配角、设为主角、总参考上限控制、多角色提示词前缀）；Agent `role_library` 返回每张参考图 `refId` 与类型，`image_generate` 支持 `refIds` 精确选图与 `roleMain`；角色库上传参考图与新建角色草稿均可选择类型（含姿势）；角色参考方案按会话 + 创作模式保存，切换模式时恢复自定义方案或按新模式重算智能选图；新增 3 项测试（共 109 项）
- M34（0.25.0）：角色基准滚动校准——已有参考图支持逐张 / 批量修改类型并生成版本；刷新 / 重开 / 角色库切换后自动恢复当前模式角色方案（失效角色 / 参考图自动跳过并裁剪），提供「恢复上次方案」入口；历史记录展示角色版本与所用角色参考图，生成结果可一键设为角色基准；一致性测试通过后提示采纳最佳测试图为新基准；新增基准来源、历史来源与版本可追溯；新增 2 项测试（共 111 项）
- M35（0.26.0）：DSH 创作助手升级——新增 `/creative/chat` 多轮灵感问答（注入当前模式、提示词、自动要求、画风、参考图、角色信息与最近生成，支持 3 个画面方向 / 推荐画风 / 诊断提示词 / 镜头构图快捷提问，并可将回复填入提示词）；提示词优化增加「优化目标」与最近生成上下文；画风预设扩展到 16 个并分类展示，同步主工作台与右侧栏；Agent workflow guidance 增加灵感 / 风格建议与画风清单；新增 1 项测试（共 112 项）
- M36（0.27.0）：角色设定简化与 AI 助手——新增 `/roles/assist`（extract 结合参考图提取外观与视觉锚点，refine 纯文本帮写 / 润色，一致性测试问题聚焦修复）与 `/roles/prompt-preview`（显示实际角色固定设定、字数与截断警告）；新建 / 详情页改为「名称 + 外观 + AI 助手」，视觉锚点、锁定项、默认服饰、人设归入角色细节，状态 / 标签 / 别名归入管理信息；固定特征改为锁定项，发型变体 / 情境穿搭不再进入生图提示词，旧版字段可一键清除；换装 / 局部修改及存在服饰参考时自动跳过默认服饰；上传参考图限制到 DSH 视觉附件安全范围；新增 6 项测试（共 118 项）
- M37（0.28.0）：DSH 创作导演能力——AI 评图闭环、Agent 反向修改工作台草稿、8 个内置创作 Skills、全工作台参考图 AI 理解、项目级 Style Bible 与分镜镜头清单 / 结果回填；新增 7 项测试（共 125 项）
- M38（客户端拆分）：将单文件 `lib/client.js`（约 13.4k 行）拆为 `src/client/` 下的 ESM 模块与 `styles.css`（shared 基础 / 模型 / UI / gallery、modals、workbench、roles、session、entry），新增 `scripts/build-client.mjs` 用 esbuild 打回 DSH 要求的单文件 `lib/client.js` + sourcemap；`npm run check` 校验产物与源码一致；抽离纯逻辑并新增 `tests/client-logic.test.mjs`（7 项，共 133 项）；不改变界面与功能
- M39（稳定性批次 1/2）：切会话完整重置工作台草稿与角色槽位；上下文同步携带 `baseDraftRevision`，过期同步不会覆盖 Agent 草稿；Agent 改 `mode + roleIds` 时按新选择角色；隐藏页面暂停前端轮询；`/image` 命令改为预览 + `confirm` 令牌两步；Agent 生图二次确认默认开启；`/config` 损坏时保留 `.corrupt-*` 副本并在界面提示；新增只读 `image_history` 工具并对齐 Skills；新增 3 项回归测试（共 136 项）
- M40（稳定性批次 2/2）：标准备份纳入项目与提示词模板并支持导入回滚；完整备份恢复历史 / 任务时同步更新缓存；存储迁移覆盖历史回收站并提示旧插件按分类自定义目录；新增按保留天数清理历史 / 任务（收藏与运行中记录保留）及 UI 入口；旧素材目录配置、项目、模板按文件签名缓存，角色摘要缓存随变更失效；项目 / 模板损坏文件保留 `.corrupt-*` 副本并在 `/state` 返回 warning；新增 5 项回归测试（共 141 项）
- M41（体验与智能辅助）：主工作台 / 右侧栏 / 设置页展示项目与模板损坏 warning；备份导入状态快照按需读取；旧历史清理直接删除文件并立即计入释放空间；素材库扫描消除 O(n²)；抽取 `useWorkbenchSettings` 合并两处设置逻辑；参考图 AI 理解增加持久化缓存与素材库 / 历史 / 大图 / 对比 / 角色参考入口；新增生成后自动评图、批量评图队列与汇总、`image_review(historyIds)`；新增 4 项回归测试（共 145 项）
- M42（评图与参考图增强）：A/B 对比 AI 差异分析（`POST /history/compare`、`image_compare`）；最佳 / 问题图标记与低分「按建议重跑」（确认令牌不变）；右侧栏结果详情 AI 评图；多参考图批量理解与汇总（`POST /reference/analyze/batch`、`reference_analyze(items)`）；素材库「重新提取」写回素材信息；新增 6 项回归测试（共 151 项）
- M43（Agent 草稿与偏好）：`workbench_draft_update` 新增 `refOps` 精确参考图操作 / `action:preview` / `action:undo`；上下文 diff、冲突提示与撤销快照；主工作台草稿变更 banner 与差异弹窗；全局长期偏好 `GET/PUT /preferences`、设置 UI 与提示词优化 / 灵感问答 / Agent 上下文注入；新增 4 项回归测试（共 155 项）
- M44（0.29.0，自然语言检索与预算保护）：`workbench_search` + `GET/POST /search` + 全局搜索弹窗（Ctrl/Cmd+K）；角色版本基准接口；`lib/budget.js` 成本估算 / 消费账本 / 预算设置与 HTTP / Agent 双层闸门；DSH `ask_user_question` 预算确认与 `budgetOverride` 令牌回退；新增 5 项回归测试（共 160 项）
- M45（角色库双模式重构）：角色库拆分为「参考图模式」与「提示词模式」；元素卡片统一管理外观描述、脸型、发型、眼睛、体型、标志特征、默认服饰与锁定项；参考图模式支持一次性元素修改（默认不写回角色设定，满意后可写入并保存新版本）；提示词模式引导式填写元素并支持字段级 AI 润色；`/roles/assist` 支持目标字段与不默认性别的性别规则；角色生成提示词上限提升至 2000、固定设定 600，修复多参考图截断；新增 4 项测试（共 183 项）
- M46（角色详情引导式布局）：进度条改为只读步骤；新增统一的「下一步」卡片承载当前阶段唯一主操作；生成区合并为类型单选 + 单一生成按钮 + 默认折叠的「本次调整」元素标签编辑器；角色元素默认摘要展示、编辑按需展开；模式切换只影响元素编辑方式，参考图与下一步流程共用；底部生成堆叠与独立 AI 辅助条移除
- M47（角色详情交互打磨）：修复 `.iwb-role-panel` 样式作用域失效导致的参考图网格过窄与类型下拉框裁切；移除一致性通过时重复的「用于角色出演」；「下一步」卡片增加直接锁定角色；角色草稿脏检查、未保存标记、保存按钮状态、切换 / 取消 / 离开确认；生成成功后清空一次性元素修改；表情 / 转面板缩略图改用 contain；新建角色空名称改为内联错误；引导步骤「上一步 / 下一步」改为「上一项 / 下一项」；新增 1 项测试（共 184 项）
- M48（单项目导出导入与项目模板）：新增 `lib/project-transfer.js` 与 `lib/project-templates.js`；项目包支持导出预览、可选携带引用素材 / 上传参考 / 关联角色 / 定稿图与历史、导入时重建 id 并重映射全部引用（冲突改名、缺失引用清理与 warning、失败回滚）；新增内置 + 自定义项目模板 CRUD、从项目保存模板、用模板新建项目；项目模板纳入标准 / 完整备份与导入；`ProjectWorkspace` 增加导出 / 保存模板 / 模板管理 / 导入结果界面；新增 3 项测试（共 198 项）
- M49（失效引用清理与项目 Brief 导出）：新增 `lib/project-refs.js`，删除角色 / 素材时自动清理项目里的对应引用，服饰素材删除时清理角色 `defaultOutfitId`；新增单项目与全局 `cleanup-refs` 接口及项目菜单「清理失效引用」，按当前角色 / 素材 / 上传临时文件 / 历史结果存在性清理失效引用；新增项目「导出 Brief 文档」Markdown（目标、风格设定、服装、关联角色、固定参考与镜头清单）；新增 2 项测试（共 200 项）
- M50（自动后处理与归档）：新增 `lib/organize.js` 与 `src/client/shared/organize.js`；生成后自动标签 / 分类建议、输出 SHA-256 与同参数指纹重复标记、项目镜头候选回填、浏览器缩略图 + dHash 近似图索引；评图后按阈值自动收藏、可选自动定稿、可选自动归档素材库（直接文件复制，幂等）；新增 `organize-ops.json` 操作记录与单条 / 按任务 / 迟到记录撤销，历史 / 文件接口支持缩略图；设置页新增「自动整理与归档」配置（总开关默认关闭，自动定稿与素材归档默认关闭）；新增 2 项测试（共 202 项）
- M51（会话联动 / 导演模式 / 整理维护 / 模板分享）：新增 `lib/session-search.js` 接入 `ctx.sessionQuery` 搜索历史会话并按历史追溯 DSH 会话事件；新增 `lib/director.js` 与 `DirectorModal`，持久化 Goal/待办、预览确认令牌、批量生成、自动评图、失败 / 低分重跑建议与 `director_manage` Agent 工具；设置页新增「自动整理记录与维护」（撤销记录、重建重复索引、补齐缺失缩略图）；项目模板支持 `.iwb-template.json` 导出 / 导入并新增海报封面 / 人物设定 / 场景多角度内置模板；新增 4 项测试（共 206 项）
- M52（场景项目提示词检查修正）：检查 `film` 画风预设自身的「电影感 / 浅景深 / 电影级」不再单独计入大片词堆叠；场景 / 环境项目在提示词质量提示中改用建筑与街道材质、受光、遮挡、天气与生活痕迹建议，不再要求补皮肤纹理；项目 AI 策划 / 提示词助手补充场景向写作规则（场景项目默认不选 film）；`projectType` 贯穿项目批量预览与生成计划；新增 3 项测试（共 209 项）
- M53（重新整理已有结果）：设置页「自动整理记录与维护」新增「重新整理已有结果」按钮，调用 `POST /organize/reorganize` 对已完成历史补自动标签、分类建议、SHA-256 / 请求指纹 / 近似重复标记，并按当前选项回填项目镜头与可选定稿 / 归档，写入整理记录；手动整理不受总开关关闭限制；判重补充近似图 dHash 分支；新增 1 项测试（共 210 项）
- M54（导演模式与 DSH 原生 Goal / Plan / Subagents 集成）：`director_manage` 创建时同步原生 Goal（已有进行中 Goal 不覆盖）、原生 `todo_write` 待办并默认进入 Plan mode；状态读取 / 取消 / 完成时回写原生目标与待办；新增 `briefs` 动作输出只读子 Agent 并行简报，插件侧拒绝子 Agent 的创建 / 修改 / confirm 操作；`/jobs` 附加导演阶段摘要并在任务中心展示；导演弹窗展示原生 Goal / Plan mode 状态；新增 1 项测试（共 211 项）
- M55（真实 DSH 验收修复）：DSH Plan mode 服务属于 agent 预设作用域，改为优先从 `agent.ctx` 读取并保留插件上下文回退，不可用时给出 warning；沿用已有原生 Goal（attachedOnly）时只观察，不再被新导演计划取消 / 完成误伤；视觉评图 / A/B 对比提高输出预算并精简 JSON 要求，视觉 JSON 解析失败时自动重试一次，截断给出明确错误；导演原生集成测试改为验证 agent 作用域读取与 attachedOnly 保护，新增视觉评图截断重试测试（共 212 项）
- M56（导演交互体验修复）：`director_manage(create)` 支持 `shots` 直接新建镜头及 `aspect` / `resolution` 默认值、可选 `name`，明确拒绝未知参数；原生 Goal 默认 `goalMode:"paused"`，用户确认生成后才激活（支持显式 `goalMode:"active"`），避免自动续跑；Preview 失败错误包含具体镜头失败原因；沿用会话 Goal 时摘要 / 弹窗明确标注「沿用 Goal」与目标；评图失败改为 `review_failed` 状态，提供弹窗「重新评图」按钮、`POST /director/runs/:id/review`、`director_manage(action:"review")`，重新评图成功后再判断重跑或完成；新增 2 项测试（共 214 项）
- M57（UI 自检修复与布局收口）：结果卡片高度与信息行防压缩；角色参考图表头换行与标题防竖排；项目工作区切换 / Tab 重置滚动位置；Lightbox 说明栏高对比可读；一致性缩略图改 contain；槽位必填/可选统计、缺失提示与素材架当前槽位联动；镜头编辑补充可见字段标签；项目未保存标记 / 保存禁用 / 切换与离开确认；局部菜单点击外部与 Esc 关闭；素材库无详情收起右栏；AI 提取素材短名称；结果横向列表增加滚动渐隐与左右箭头；新增长源名短命名测试（共 215 项）
- M58（UI 质感与动效系统，0.30.0）：统一动效 token / 缓动与浅色主题；按钮 / 输入 / 卡片 / 菜单 / 弹窗 / Toast 过渡统一；弹窗与 Lightbox 140ms 退场 ghost 动画；槽位支持本地图片文件拖入与 drop 高亮；保存成功 Toast 图标、提示词与资源地址复制成功反馈；结果骨架屏与新增结果高亮 / 交错入场；`prefers-reduced-motion` 全覆盖；真实 DSH 桌面端四工作区、任务弹窗、提示词详情、Lightbox、槽位拖放与复制反馈复验完成
- M59（0.31.0，多套生图模型预设）：配置升级为 v2 `presets[]` 并自动迁移旧版配置；设置页 / 配置弹窗支持预设新建、复制、删除、设为默认、JSON 导入导出、共用凭据提示与能力覆盖；创作台与项目默认模型、角色生成、素材提取、Agent 工具、导演模式支持 `presetId`；确认令牌绑定预设 / 模型 / Base URL，队列并发按预设隔离，历史 / 任务 / 消费账本记录预设并在原预设缺失时提示重选；新增模型预设端到端与队列并发测试（共 219 项）
- M60（0.32.0，AI 创作协作提升）：新增 `lib/creative-brief.js`，`workbench_context` 返回预设能力 / 价格 / 凭据状态、预算、项目进度与 `nextShot`、最近结果、失败 / 低分记录、草稿冲突与 `nextActions`；草稿上下文与前端同步支持 `presetId`；`image_generate` 支持 `sourceHistoryId` / `sourceIndex` / `requirement` / 上传与历史参考图；`image_review` 支持建议草稿补丁与 `applyToDraft` 回写（可附带原图），评图弹窗新增「带入原图继续修改」；对话工具卡片新增操作按钮；`/image` 支持 `--preset` / `--project` / `edit <historyId>`；`project_manage` / `storyboard_manage` 暴露进度与 `next`，`attach_result` 支持定稿；`asset_manage` 新增 list / update / batch_update 预览与应用，`role_manage` 新增 setPrimaryRef / updateRef；新增 `tests/ai-enhancements.test.mjs`（共 225 项）
- M61（UI 走查修复）：修复会话搜索未声明服务异常与弹窗高度跳动；修复带入对话前上下文未 flush 导致的草稿回退；透明提取提示词改为透明背景；预算默认未配置单价/上限时明确显示「未启用费用保护」，预算单价状态按当前选择预设读取；切换创作模式保留画风并跨刷新按会话/模式持久化；添加镜头取消后清理表单错误；任务错误友好化并提供可折叠技术详情；带入对话（含历史结果/右侧栏）默认传简版意图并保留完整提示词入口；特殊角色参考启用前显示应用内确认弹窗且「全部」跳过特殊设定图；同步优化全站小字、右侧栏详情操作分组、槽位网格与 toast 避让
- UX 核心流程改造（已合并到 `main`）：状态与付费安全——角色草稿未保存时切换工作区确认、确认令牌失败后禁用重复确认、预算/偏好读取失败保护与重试、AI 提取后台任务关闭提示；创作交互——结果首次自动展开、编辑模式保留素材/历史入口、窄窗口工作区下拉导航、全局搜索默认跨项目/会话并显示「显示 M / 共 N」、复用/评图回填时清除旧分镜绑定；设置收敛——顶栏与 DSH 设置页共用同一设置中心，保留「生成与模型 / 自动化与偏好 / 数据与存储」三个标签页；预算与用量移到顶栏「费用与用量」，备份、清理、保留天数与自动整理记录维护移到顶栏「维护」弹窗；全局创作偏好内联编辑，Agent 二次确认与自动 AI 评图归入自动化作用域；模型连接参数与能力覆盖合并为单个「专家设置」折叠；移除安全标识字段与只读 AI 辅助模型状态卡，默认生成参数的背景/水印/提示词压缩折叠到「高级参数」；模型/自动化/偏好由页面底部「保存修改」统一保存，存储位置在卡片内单独应用；未保存修改在对应标签上显示圆点；项目流程——入口收敛到项目工作区、AI 体检逐条 diff / 勾选 / 部分失败反馈；可访问性——结果「更多操作」改为可键盘操作浮层、槽位选择语义修正、深浅主题弱文字对比度提升到约 4.5:1；新增零依赖浏览器启动烟测 `tests/browser/boot-smoke.mjs` 与 `npm run test:browser`；新增 `tests/client-render.test.mjs` 真实调用入口组件函数体，捕获装载/注册层测不到的渲染期 `ReferenceError`（本轮曾据此定位并修复 `renderWorkbenchModals` 中 `projectId` 未解构导致的主面板白屏）。新增 3 项测试（共 249 项）
- 借鉴批次 2（血缘与单张重做）：历史新增 `parentHistoryId` / `parentImageIndex` / `threadId`，编辑/重试/重新生成与 Agent `sourceHistoryId` 自动继承线程；历史弹窗按 `threadId` 折叠版本链；完成态结果支持独立 `job-item-retry` 确认流程的「重新生成」，旧记录保留并关联父记录
- 借鉴批次 3（A7 浏览器交互冒烟）：`npm run test:browser` 在真实 Edge/Chrome DOM 中挂载确认弹窗、历史弹窗、紧凑结果卡与槽位网格，覆盖预算勾选后启用确认、确认回调参数、错误态取消、版本链折叠/展开/收起、完成态重新生成、下载失败重试下载、Escape 关闭、槽位切换与移除；内置零依赖最小 React 运行时，不新增 devDependency
- 待执行：真实付费冒烟（本机未提供 ARK Key 时 `npm run smoke` 自动跳过；配置 Key 后运行 `npm run smoke -- --probe`）；真实付费导演闭环与真实 DSH Agent 会话验收；更多生图 Provider（如支持 mask 的模型）可按需接入

---

## 已完成能力详情（原 roadmap.md 归档）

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

