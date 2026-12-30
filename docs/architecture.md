# 图片工作台架构与源码入口

插件把 DSH 宿主和浏览器面板放在同一个 npm 包里。宿主负责验证请求、调用模型、排队和落盘。面板负责编辑草稿、展示预览和跟踪任务。安装与配置见 [README](../README.md)，修改与验证要求见 [AGENTS.md](../AGENTS.md)。

## 按任务定位

| 要改的部分 | 从哪里开始 | 需要一起检查 |
|---|---|---|
| 宿主注册、工具参数、HTTP 权限 | [index.js](../lib/index.js)、[http.js](../lib/http.js)、[access.js](../lib/access.js) | 工具定义与注册、路由方法、请求来源及权限 |
| 创作页和工作区切换 | [WorkbenchPanel.js](../src/client/workbench/WorkbenchPanel.js)、[WorkbenchPanelCreateView.js](../src/client/workbench/WorkbenchPanelCreateView.js) | [导航](../src/client/workbench/WorkbenchPanelChrome.js)包含创作、项目、素材、角色 |
| 模式、槽位、画风 | [prompt.js](../lib/prompt.js)、[客户端回退定义](../src/client/shared/constants.js) | `/state` 下发选项，`sheet` 只兼容旧数据。转面板走角色库 |
| 单图 AI 建议与问答 | [prompt-assist.js](../lib/prompt-assist.js)、[主面板助手](../src/client/workbench/AssistantDock.js) | 右侧栏使用[独立助手面板](../src/client/shared/prompt-assistant.js)，项目策划走 [project-assist.js](../lib/project-assist.js) |
| 角色、穿搭、一致性 | [roles.js](../lib/roles.js)、[role-actions.js](../lib/role-actions.js)、[角色参考选择](../src/client/workbench/WorkbenchRoleSlots.js) | [SlotGrid.js](../src/client/workbench/SlotGrid.js) 编辑本次替换，生图引擎合并项目服装、角色与素材引用 |
| 素材管理、参考图理解、提取 | [library.js](../lib/library.js)、[reference-assist.js](../lib/reference-assist.js)、[asset-actions.js](../lib/asset-actions.js) | 理解参考图走视觉模型。重绘或图层提取走生图任务 |
| 项目与系列生成 | [projects.js](../lib/projects.js)、[project-matrix.js](../lib/project-matrix.js)、[project-batch.js](../lib/project-batch.js) | [项目工作区](../src/client/workbench/ProjectWorkspace.js)、[导演计划](../lib/director.js)、[导出导入](../lib/project-transfer.js) |
| 结果、评图、重试 | [history.js](../lib/history.js)、[image-review.js](../lib/image-review.js)、[历史操作](../src/client/workbench/WorkbenchHistoryActions.js) | 继续修改、复用参数和重试分别处理底图、表单与历史请求 |
| 模型、计费、用量 | [config.js](../lib/config.js)、[Ark 适配器](../lib/providers/ark-seedream.js)、[budget.js](../lib/budget.js)、[usage.js](../lib/usage.js) | 账号保存连接信息，预设选择模型与能力。预算预占和实际用量分开记录 |

## 一次生图经过什么

1. **编辑**。面板通过同源前缀 `/api/image-workbench` 调用宿主。`POST /compose` 由 [engine.js](../lib/engine.js) 的 `composePreview` 组装提示词。文本改写走 `/prompt/assist`，创意问答走 `/creative/chat`，都不提交生图。
2. **预览**。`POST /workbench/generate/preview` 调用 `planGeneration` 解析预设、项目、角色与[参考图](../lib/refs.js)，检查能力、预算和提示词。`fullPrompt` 用于查看与记录，`apiPrompt` 是实际模型输入。普通创作的压缩上限取自 `defaults.promptMaxChars`，与[质量提示](../lib/prompt-quality.js)的建议长度分开。
3. **确认**。[confirmations.js](../lib/confirmations.js) 管理按操作隔离的一次性令牌。`POST /workbench/generate` 消费令牌，按快照重建计划，用 `assertPlanMatchesExpectation` 检查提示词、参考、模型和计价等是否变化。计划失效返回 409，预算复核通过后才入队。
4. **执行**。`startPlannedJob` 返回任务 ID。普通生图按张调度，`runOne` 经 [Provider 注册表](../lib/providers/registry.js) 调用适配器。成功后写入 `outputs/YYYY-MM/` 和历史。角色、素材与项目批次有各自的计划和任务入口，共用任务管理。
5. **跟踪**。`/job`、`/jobs` 合并内存与[持久任务](../lib/tasks.js)，`/job/cancel` 传递取消信号。`countItems` 和 `applyCounts` 统一统计结果。启动时恢复中断状态。图片读取通过 `/file?h=<historyId>&i=<index>` 查历史并解析输出路径。

## Agent、会话与 DSH

- 宿主入口导出 `name = 'image-workbench'`、`inject = ['tools', 'webServer']` 和 `apply(ctx)`。客户端[入口](../src/client/index.js)注入 `slots`、`sidebarRightTabs`、`sidebarRight`。[esbuild 脚本](../scripts/build-client.mjs)保留 `window.__ModuleLoader__.load` 外壳、模块 ID `dsh-image-workbench` 和外置 React。
- [agent-tools.js](../lib/agent-tools.js) 处理角色与素材，[creative-tools.js](../lib/creative-tools.js) 处理草稿、项目、分镜、评图与参考图。工具、HTTP 和 [命令](../lib/commands.js) 使用各自的令牌类型。原生审批 `allowed-once` 复用已预览的计划。令牌流程先返回待确认结果，再凭令牌执行。导演计划单独管理预览、生成、评图与重跑。
- [context.js](../lib/context.js) 按会话保存草稿到 `workbench/session-context/<hash>.json`。[creative-brief.js](../lib/creative-brief.js) 汇总上下文。新增可编辑字段时核对 `DRAFT_FIELDS`、归一化、预览差异、撤销、前端同步与切换会话。单图表单中的 `roleOverrides` 目前不在该字段表内。
- 「带入对话」优先使用 DSH 工作区、会话、草稿与附件服务，服务不可用时才使用 DOM 适配。

## 本地数据

[paths.js](../lib/paths.js) 依次检查测试覆盖、`DSH_IMAGE_WORKBENCH_DATA_DIR`、`<DSH_HOME>/image-workbench-storage.json` 指针和默认目录 `<DSH_HOME>/image-studio/`。

- `library/` 存素材，`outputs/` 存生成图片。`workbench/` 保存配置、项目、角色、临时参考和日志。`history.jsonl` 保存作品和重试信息，`tasks.jsonl` 保存任务快照。删除历史使用墓碑和回收站。
- 密钥依次从本地配置、[DSH 凭据服务](../lib/credentials.js)和环境变量解析。[备份](../lib/backup.js)使用脱敏配置。标准包包含项目定稿及对应历史，完整包另含全部输出、历史和任务。
- [迁移](../lib/storage.js)先暂存和校验，再切换指针，失败时回滚。涉及旧数据的改动同时检查备份导入、项目单独导入和缓存失效。
