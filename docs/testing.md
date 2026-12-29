# 测试与验证

> 当前基线：**382 项**（52 个测试文件）。功能概览见 [README](../README.md)，变更记录见 [changelog](./changelog.md)。


```powershell
cd E:/github/dsh-image-workbench
npm test                  # node:test，含 mock Ark HTTP 服务
npm run test:browser      # 真实 Edge/Chrome headless + CDP 启动/交互烟测（无浏览器时 SKIP）
npm run bench:local       # 宿主存储读写基线（1 万历史 / 3000 素材 / 100 镜）
npm run bench:browser     # 浏览器渲染 / 切换内存 / 滚回选中项基线（无浏览器时 SKIP）
npm run build:client      # 由 src/client 重新打包 lib/client.js + .map
npm run check             # node --check lib/client.js + 校验产物与 src/client 一致
```

`test:browser` 不纳入默认 `npm test`：它在本机 Edge/Chrome 中真实加载 `lib/client.js`，验证模块装载、导出形状、`apply(ctx)` 注册、样式/监听/定时器清理、1200px/700px 响应式导航契约；另含交互级 DOM 冒烟：内置零依赖最小 React 运行时挂载确认弹窗 / 历史弹窗 / 紧凑结果卡 / 槽位网格 / 项目工作台，模拟点击预算确认、展开/收起版本链、重新生成与重试下载回调、Escape 关闭、槽位切换，以及项目切换不白屏、批次筛选下只保留一个按批次生效的批量生成入口、打开矩阵弹窗；找不到浏览器时输出 SKIP 并退出 0，可用 `BROWSER_BIN` 指定浏览器路径。

创作入口回归覆盖多图槽位的定点替换、必填参考组合，以及宽屏和窄屏展开参数或素材架后的草稿与焦点。

单元和集成测试共 382 项，覆盖以下场景

- 205 条候选跨批读取与去重、切换项目停止后续请求、批量评图跳过已有评分并继续处理下一批
- 素材与历史刷新乱序返回、组件卸载取消请求及迟到响应隔离

- 角色选图失效提示、连续审片缺图拦截和修复目标、前后定稿大图。Edge 另测历史续改期间的 Escape、取消后保留旧版本及返回时展开来源版本链。
- 双角色选图、主配角替换与长提示词压缩，核对实时预览、确认快照、模拟请求及历史重试，拦截失效参考图

- 按返回尺寸与输入图数结算预算，下载重试并发拦截、待核对预占核销和已完成请求幂等
- 新会话与默认草稿隔离，工作区局部同步、历史图片编号和标注来源跨重启恢复
- 导演选镜覆盖六镜选一、单次请求与回填、无效选择拦截、同轮第二份预览拒绝提交、逐镜改词后预览使用新提示词
- 导演失败与低分混合重跑只处理待重跑镜头、重跑后缺镜进入需人工处理、重启后中断的生成/评图计划恢复
- 浏览器基线：1 万历史 / 3000 素材 / 100 镜夹具的首屏、连续切换、内存与滚回选中项

- 预算共享预占：并发提交原子校验、会话/项目分维度统计、排队取消释放、部分成功按张结算、计费不明待核对与重启去重
- 确认令牌计划校验：冻结默认水印/分辨率、参考内容摘要、模型/预设/地址与单价变化拒绝，复用与跨操作令牌隔离

- 矩阵铺镜头：5 服装 × 6 场景预览/应用、全组合 / 一一配对 / 随机抽样、文字与素材库轴、60 项与项目容量截断、角色/素材存在性校验、零模型调用；逐镜 `roleIds` 覆盖项目阵容与旧数据回退、character 模式不回写角色引用；批量预览超过 40 项在确认前返回 400
- 批次操作与差异记忆：按 batchId / shotIds 批量删除、running 镜头 409 拦截、历史记录保留与定稿引用清理、`acknowledgeShotDiff` / 持久化 `activeShotDiffHints`（项目级 `intendedShotDiffs`）按维度短签名抑制与失效恢复；角色删除 / 清理接口与项目包导出导入同步处理 `shot.roleIds`
- 项目模块审计回归：真实批量任务运行中阻止单镜 / 批量 / 项目删除并在取消后释放锁；整包 `updateProject` 校验定稿候选归属；矩阵弹窗跨项目重置表单；一页一镜过滤缺失 / 非完成 / 无输出文件记录；批量待生成仅包含 planned / failed 且排除运行中；Windows 保留名带后缀文件名净化
- 成片回流：镜头参考图接口按用途写入 refs / outfitRef、重复幂等、10 张上限与历史不存在校验；结果详情 `requestRefSlots` 映射库素材 / 历史 / 角色 / 上传与缺失占位
- 一页一镜与顺序导出：定稿导出预览/zip（镜头顺序、文件名净化与 Windows 保留名、扩展名保留、manifest 字段、跳过镜头、无定稿 400）；`storyViewerItems` 顺序与未定稿过滤、`nextStoryIndex` 边界导航、`skippedShotSummary`、一页一镜组件渲染
- 角色词卡：6 个内置分类、PUT 替换/去重/超限/未知分类中文错误、缓存重启后持久化、坏文件与旧扁平格式兜底；`insertWord` 追加/已包含/超限、`fieldHasWord`、字段上限与分类映射、词卡弹窗渲染
- Agent 角色参考图入口：`role_manage(addRef)` 支持 `dataUrl / tmpId / filePath / historyId`、格式与 30MB 校验、`primary` 基准与版本递增、缺失/非法来源与锁定角色中文错误；schema、工作流 guidance 与 `iwb-character-sheet` 技能包含新规则
- Agent 生成冷启动凭据：`role_manage` / `asset_manage` / `image_batch_generate` / `director_manage` 与 `image_generate` / `workbench_context` 共用凭据刷新，DSH 重启后首轮角色生成预览不再误报「请先填写 API Key」
- 角色链路修复：角色资产提示词去重 appearance / 分项字段与 signature / defaultOutfit 重复、使用独立档案照 requirement；有参考图且存在结构化字段时不拼接 appearance；上传基准原图与生成头像参考说明区分；`role_manage` 默认精简返回与 `includeDetails` 详情返回，Agent 视图摘要使用 `promptDisplayTruncated` / `promptDisplayLimit` / `promptNote` 区分展示截断与真实截断；角色技能与 guidance 评图规则一致；生成类工具原生审批 `allowed-once` 返回 `confirmation: native-allowed-once`，回退令牌返回 `confirm-token`（含 role_manage）
- 跨分类选材和顺序保留、重复与超限拦截、A/B 视口缩放锚点和复位、任务计数与费用缺失处理
- 素材库、评图、对比、任务中心和预算确认的组件渲染，失败项与可重试历史记录的关联
- 跨入口任务状态（排队/生成/保存/完成/部分完成/失败/取消）、评图建议组合与撤销、双图按住查看和 A/B 切换
- 导演弹窗逐镜改词并写入当前项目、返回原结果时聚焦并滚到来源卡片（Edge 交互烟测）

- 配置归一化、Key 掩码与保留、环境变量 Key 回退、DSH credentials 适配（resolve/set/unset/请求头）、透明背景 PNG 约束
- 模式必填槽位、参考图上限、完整/精简提示词
- Seedream 5.5 请求体、单图/多图字段、401/429、URL 下载、取消；默认 `url` / 可切 `b64_json`、`Retry-After`、已发送请求不自动重试
- 计费估算：官方像素档位表、参考图 × 请求数（多张重复计费）、人工单价覆盖、无静态价格 Provider 保持未知、实际结果尺寸与输入图数回写成本；预览成本明细与预算拦截
- 提示词质量：官方 300 字建议告警、压缩保留参考图描述与 `refs_truncated` 告警；连续编辑默认 opaque 与透明显式提示
- 图层拆分：预览/预算（最多图层 + 输入图）、请求体不传 `background`、多图层下载解析、历史多文件与素材库多图入库、确认令牌绑定 `method/maxImages`
- 模型档案：5.5 / 5.0-pro / 5.0-flash / 4.0 能力与定价、`ep-...` 显式档案、5.0-flash 拒绝 `auto` 背景与文生图透明、4.0 的 14 张参考图与 1K/2K/4K、5.0-pro 首张参考图免费计价、`config.publicConfig` 解析能力
- 交互标注：客户端标注血缘保留、请求 payload `annotation`、服务端固定加入“只修改图中标注区域”与父历史血缘；用量账本扩展字段与汇总
- 完整生成任务、并发/多张、历史与输出落盘与分页、上传参考图、环境变量 Key 请求头、素材编辑/删除、角色锁定/回收站/版本读取
- 角色参考生成：无参考图按外观参数生成头像、带参考图生成全身图 / 表情（3×3）/ 转面板、设定图不互相混入、锁定角色拒绝生成、多参考图不截断；一次性元素修改编译进提示词并在确认令牌中保留、不写回角色设定；角色 AI 字段级润色只返回目标字段
- 存储位置设置：自定义根目录、独立素材库/生成图片目录、迁移、非空目标保护、环境变量优先级与路径校验
- HTTP state/config/test/upload/compose/file 路由；图片流式返回、ETag/304、`/file` 不刷新凭据
- 历史内存索引、按生成时间倒序（收藏 / 评图更新不改变顺序）、搜索/收藏过滤、软删除移入回收站、JSONL 压缩
- 角色生成 / 一致性测试后台 job、进度与结果落盘；HTTP 角色生成 job 路由
- 存储占用统计、过期临时文件与回收站清理、ZIP 备份导出（含 CRC 校验与脱敏配置验证）
- 聊天工具分类（hairs/poses）与角色引用参数、role_library 角色目录
- 多 Provider 配置归一化、activeProvider 切换、持久化与 HTTP 配置描述符；供应商账号与模型选项拆分、旧预设同 Key 迁移合并、账号 Key 一次修改同步全部模型、删除仍被模型引用的账号被拒绝、HTTP 账号保存/清除共享 Key
- 角色摘要分页 / 查询 / 收藏过滤与缓存失效
- 备份 ZIP 导入冲突合并与脱敏配置恢复、历史失败重试与旧记录保护
- 参考图字节估算与历史请求参考图捕获
- P0 回归：ZIP 解压单文件/总大小/谎报大小上限、损坏备份导入不污染配置与磁盘、空目录迁移、迁移路径交叉拒绝、回收站删除时间戳、跨盘删除复制兜底
- 素材 AI 提取：`/library/extract` 后台任务调用 Provider（透明背景 / 纯色背景、无水印）、结果写入本地素材库、未知类型与缺少 Key 校验、长提示词源名自动回退短素材名
 - 素材库管理：散图自动转文件夹、封面 / 收藏 / 使用记录、跨分类移动与冲突改名、标签 / 收藏 / 排序 / 分页 / facets、HTTP 详情 / 更新 / 使用 / 移动接口
- 提示词透明化与 AI 辅助：自动要求覆盖 / 清空 / 恢复默认、角色补充要求、角色自动提示词查看与 HTTP 状态；提示词 AI 辅助的状态检测、上下文组装、JSON / 代码块解析、空描述起草、换一版、多轮反馈调整（上一版建议 + 用户反馈上下文透传与非法对话校验）、分镜镜头相邻上下文、评图/对比上下文回流、文本辅助用量记录、客户端取消信号中止模型调用、模型失败与 HTTP 接口
- 项目 AI 续写与单镜头辅助：项目策划 / 单镜头辅助读取已有镜头顺序与角色信息、追加模式不修改项目设定、单镜头多轮反馈修订、分镜体检与逐镜头建议映射、`/projects/audit` / `/projects/shots/assist` HTTP 路由
- 统一 AI 助手共享逻辑：上下文摘要、提示词替换/追加、多轮历史裁剪、AI 线程持久化、评图/对比/参考图上下文与缓存助手、AI 回复 Markdown 解析与纯文本转换（标题 / 粗体 / 列表 / 代码 / 表格）、从问答回复提取建议提示词（标题 / 标签 / 代码块 / 多候选 / 无提示词回退）
- 生成前二次确认：workbench / 角色参考图 / 角色一致性 / 素材提取 / 历史重试的预览提示词、确认令牌一次性与类型校验、未确认拒绝、任务记录保留完整与实际提示词、历史记录保留提示词与重试自定义要求；确认令牌仅保存引用不保存 base64、角色/模型变化后拒绝旧确认
- 持久任务与 Agent 确认：`tasks.jsonl` 快照保存与中断恢复、`/jobs` / `/job` 历史任务补齐、工具生图任务记录、`agentConfirmBeforeGenerate` 两阶段确认与一次性令牌
- 换装模式：关联角色 + 服饰可省略原图、无原图时自动切换角色换装要求、原图 + 角色仍保留构图要求；缺少服饰参考时的报错给出角色出演 + `roleOverride` 替代路径；压缩提示词优先保留自定义 requirement，不再固定截到 60 字
- UI 走查修复：会话搜索在未声明 `sessionQuery` 时安全降级；透明提取提示词不再要求纯色背景并去重参考图称谓；预算接口返回单价配置状态（支持按当前模型预设）并在未配置单价/上限时明确提示「未启用费用保护」；任务错误提供中文摘要与可折叠技术详情；画风草稿按会话/模式持久化
- 客户端纯逻辑：参考槽位展开与 payload、素材分组与角色使用摘要、画幅形状、项目 / 配置草稿转换、镜头定稿分组与定稿清单导出、角色参考排序与槽位计划应用、路径编码
- 上下文与确认回归：过期前端同步不覆盖 Agent 草稿、`/image` 先预览再凭 token 确认、`image_history` 历史查询、配置损坏保留副本并返回 warning、默认开启 Agent 二次确认
- Agent 写操作与批量：`workbench_context` 上下文同步、`role_manage` 创建/更新/生成/一致性/历史转参考、`asset_manage` 提取/保存历史、`image_batch_generate` 批量任务与精简返回 / `dryRun` 预演 / 审批 warning 汇总、各写操作工具的二次确认；角色引用 `roleOverride` 与顶层 `roleOverrides` 支持只换服装且自动解除默认服饰锁
- Agent 写操作与批量：`workbench_context` 上下文同步、`role_manage` 创建/更新/生成/一致性/历史转参考、`asset_manage` 提取/保存历史、`image_batch_generate` 批量任务、各写操作工具的二次确认
- Agent 分镜生成接口：`project_manage` / `updateProject` 更新项目 `outfitMode` 后持久化、`image_generate` / `image_batch_generate` 传 `shotId` 继承镜头提示词 / 参数 / 生效服装方案与参考图（显式参数优先、历史保留 `shotId`）、`image_generate` dryRun / 确认返回可无损 JSON 序列化且预算明细完整
- Agent 接口精简与项目批量：`project_manage` 默认 compact 视图与保存前逐镜预检（apiPrompt 字数 / 截断 / 警告 / 服装 / 费用，`compact:false` 取完整项目）、`director_manage preview` 默认精简镜头项并保留实际 `apiPrompt`、`generate_project_shots` 轻量项目镜头批量工具（默认 planned / failed 镜头、确认令牌、预算闸门、等待 / 异步 jobId、跳过镜头与历史保留 `shotId`）
- 参考图描述与资产生成提示词：无描述参考图按槽位补默认说明（完整与压缩提示词一致）、压缩提示词按预算平均分配各图描述并保留每张参考图编号、素材提取不追加自由创作默认要求、角色资产使用标准档案照要求而角色一致性测试保留场景出演要求
- 一致性工作流与备份：自定义场景、单张评分/问题标签、HTTP 评分接口、平均分、版本绑定、合并重跑、完整备份导出/导入 `tasks.jsonl`
- Batch 3 备份 / 存储 / 缓存回归：项目与模板随标准备份导出/导入并冲突改名、历史与任务按保留天数清理（保留收藏 / 运行中）、历史回收站迁移与旧分类目录警告、旧素材目录配置缓存刷新、项目 / 模板缓存按文件签名刷新与损坏副本保留
- Batch 4 体验与智能辅助回归：参考图分析缓存命中 / 强制刷新、批量评图队列 / 跳过已有 / 强制重评 / Agent 摘要、生成后自动评图不递归、损坏项目与模板 warning 通过 `/state` 返回、旧历史清理立即删除文件并计入释放空间
- 模型用量统计：成功生成写入用量账本（价格未知也记录）、历史旧记录回填与 `historyId` 去重、失败记录排除、按模型 / 按天与按月区间聚合、删除历史后用量保留、HTTP `/usage` 与切换模型后分模型统计
- Batch 7 自然语言检索与预算保护：统一搜索（历史 / 未使用素材 / 稳定角色版本 / 胶片风时间检索 / 分镜镜头 / 版本基准）、HTTP `/search`、`workbench_search`、预算估算与确认 / 拦截 / 消费账本持久化、Agent `ask_user_question` 拒绝与同意、role / asset / batch 预算闸门、pending 令牌 + `budgetOverride`
- AI 创作协作提升（M60）：创作 brief 预设 / 预算 / 项目进度 / 失败记忆 / nextActions、草稿 presetId 校验、`sourceHistoryId` 续改与 requirement、评图建议回写草稿与附带原图、`/image --preset / --project / edit`、分镜 `next` / 定稿回填、素材批量整理预览与应用、角色主参考 / 参考图整理、工具卡片动作与客户端纯逻辑
- 画风样张：内置样张覆盖全部 16 个风格预设、`/state` 下发样张目录且不泄露文件路径、`/file?style=<id>` 返回 JPEG 并校验非法 id
- 借鉴批次 2（血缘与单张重做）：`threadView` 按 `threadId` 分组折叠/展开版本链与旧记录兼容；`lineageOfRefs` 仅从原图槽位历史推导父子关系；生成/编辑/失败重试/完成态重新生成的血缘字段（`parentHistoryId` / `parentImageIndex` / `threadId`）；`/history/:id/regenerate/preview` + `/history/:id/regenerate` 独立 `job-item-retry` 确认 kind（与 `history-retry` 互不通用）、来源校验 409、模型变化 409、非完成记录 409、旧结果保留并生成子记录；客户端渲染覆盖历史版本链、完成态重新生成入口与紧凑卡片
- 借鉴批次 1（dsh-imagegen）：HTTP 请求准入（跨站 / Origin 拒绝、远端需宿主 connection.admit + owner peer、默认只读、`remoteAccess: trusted-write` 只能手改 config.json 且 HTTP 补丁不能提权）；结果图下载预算可配（10–600s 钳制）与失败保留上游 URL、`/history/:id/download-retry` 不重新生成即可补图；图片尺寸头解析（PNG / GIF / WebP / JPEG）写入历史并在结果卡展示实际像素
- 工作台助手操作条（M62）与 Agent 可观测性：助手操作条上下文快捷动作推荐与线程恢复 / 过期建议防护；`workbench_context` 刷新最近结果、会话范围与 generationLimits / 未定价用量；`role_library` / `image_history` 批量 id 查询；`image_generate` dryRun 预演与截断警告；冷启动刷新 DSH 凭据；提示词压缩截断 / 质量警告
