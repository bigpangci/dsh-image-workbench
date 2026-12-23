# 测试与验证

> 当前基线：**297 项**（45 个测试文件）。功能概览见 [README](../README.md)，变更记录见 [changelog](./changelog.md)。


```powershell
cd E:/github/dsh-image-workbench
npm test                  # node:test，含 mock Ark HTTP 服务
npm run test:browser      # 真实 Edge/Chrome headless + CDP 启动/交互烟测（无浏览器时 SKIP）
npm run build:client      # 由 src/client 重新打包 lib/client.js + .map
npm run check             # node --check lib/client.js + 校验产物与 src/client 一致
```

`test:browser` 不纳入默认 `npm test`：它在本机 Edge/Chrome 中真实加载 `lib/client.js`，验证模块装载、导出形状、`apply(ctx)` 注册、样式/监听/定时器清理、1200px/700px 响应式导航契约；另含交互级 DOM 冒烟：内置零依赖最小 React 运行时挂载确认弹窗 / 历史弹窗 / 紧凑结果卡 / 槽位网格，模拟点击预算确认、展开/收起版本链、重新生成与重试下载回调、Escape 关闭和槽位切换；找不到浏览器时输出 SKIP 并退出 0，可用 `BROWSER_BIN` 指定浏览器路径。

单元/集成测试覆盖（共 297 项）：

- 配置归一化、Key 掩码与保留、环境变量 Key 回退、DSH credentials 适配（resolve/set/unset/请求头）、透明背景 PNG 约束
- 模式必填槽位、参考图上限、完整/精简提示词
- Seedream 5.5 请求体、单图/多图字段、401/429、URL 下载、取消；默认 `url` / 可切 `b64_json`、`Retry-After`、已发送请求不自动重试
- 计费估算：官方像素档位表、参考图 × 请求数（多张重复计费）、人工单价覆盖、无静态价格 Provider 保持未知、实际结果尺寸与输入图数回写成本；预览成本明细与预算拦截
- 提示词质量：官方 300 字建议告警、压缩保留参考图描述与 `refs_truncated` 告警；连续编辑默认 opaque 与透明显式提示
- 图层拆分：预览/预算（最多图层 + 输入图）、请求体不传 `background`、多图层下载解析、历史多文件与素材库多图入库、确认令牌绑定 `method/maxImages`
- 模型档案：5.5 / 5.0-flash 能力与定价、`ep-...` 显式档案、5.0-flash 拒绝 `auto` 背景与文生图透明、`config.publicConfig` 解析能力
- 交互标注：客户端标注血缘保留、请求 payload `annotation`、服务端固定加入“只修改图中标注区域”与父历史血缘；用量账本扩展字段与汇总
- 完整生成任务、并发/多张、历史与输出落盘与分页、上传参考图、环境变量 Key 请求头、素材编辑/删除、角色锁定/回收站/版本读取
- 角色参考生成：无参考图按外观参数生成头像、带参考图生成全身图 / 表情（3×3）/ 转面板、设定图不互相混入、锁定角色拒绝生成、多参考图不截断；一次性元素修改编译进提示词并在确认令牌中保留、不写回角色设定；角色 AI 字段级润色只返回目标字段
- 存储位置设置：自定义根目录、独立素材库/生成图片目录、迁移、非空目标保护、环境变量优先级与路径校验
- HTTP state/config/test/upload/compose/file 路由；图片流式返回、ETag/304、`/file` 不刷新凭据
- 历史内存索引、按生成时间倒序（收藏 / 评图更新不改变顺序）、搜索/收藏过滤、软删除移入回收站、JSONL 压缩
- 角色生成 / 一致性测试后台 job、进度与结果落盘；HTTP 角色生成 job 路由
- 存储占用统计、过期临时文件与回收站清理、ZIP 备份导出（含 CRC 校验与脱敏配置验证）
- 聊天工具分类（hairs/poses）与角色引用参数、role_library 角色目录
- 多 Provider 配置归一化、activeProvider 切换、持久化与 HTTP 配置描述符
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
- 换装模式：关联角色 + 服饰可省略原图、无原图时自动切换角色换装要求、原图 + 角色仍保留构图要求
- UI 走查修复：会话搜索在未声明 `sessionQuery` 时安全降级；透明提取提示词不再要求纯色背景并去重参考图称谓；预算接口返回单价配置状态（支持按当前模型预设）并在未配置单价/上限时明确提示「未启用费用保护」；任务错误提供中文摘要与可折叠技术详情；画风草稿按会话/模式持久化
- 客户端纯逻辑：参考槽位展开与 payload、素材分组与角色使用摘要、画幅形状、项目 / 配置草稿转换、镜头定稿分组与定稿清单导出、角色参考排序与槽位计划应用、路径编码
- 上下文与确认回归：过期前端同步不覆盖 Agent 草稿、`/image` 先预览再凭 token 确认、`image_history` 历史查询、配置损坏保留副本并返回 warning、默认开启 Agent 二次确认
- Agent 写操作与批量：`workbench_context` 上下文同步、`role_manage` 创建/更新/生成/一致性/历史转参考、`asset_manage` 提取/保存历史、`image_batch_generate` 批量任务、各写操作工具的二次确认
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
