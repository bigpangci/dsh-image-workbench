# 图片工作台开发约定

这是 DeepSeek Harness（DSH）插件。先按任务查[架构与源码入口](docs/architecture.md)。已交付能力见[功能清单](docs/features.md)，提案见[路线图](docs/roadmap.md)。`docs/archive/` 只供追溯，旧任务、分支和验收记录不代表当前要求。

接手后台工具优化时，先看[Agent 工具交接](docs/roadmap.md#agent-工具交接)，其中列有复现步骤、源码入口和验收条件。

## 开发与验证

- 使用 Node.js 22+、npm 和已提交的锁文件。宿主直接运行 `lib/` 下的 ESM，只依赖 `node:` 内置模块和仓库内模块，不引入运行时依赖或导入 `@deepseek-ai/*`。
- 客户端只改 `src/client/`。修改后运行 `npm run build:client`，一并交付生成的 `lib/client.js` 和 `lib/client.js.map`，禁止手改产物。
- 每次修改后运行 `npm test` 和 `npm run check`。界面交互另有 `npm run test:browser`。详见[测试说明](docs/testing.md)。
- 行为变化在 `tests/<area>.test.mjs` 补回归。使用 `node:test`、`node:assert/strict` 和 `tests/helpers.mjs`，用临时目录与 mock Ark，在 `finally` 中清理。测试数量变化时同步测试说明和 README。
- `npm run smoke` 只校验配置，无密钥会跳过。`-- --probe` 会真实计费，仅在用户明确同意后执行。

## 编码与宿主集成

- JavaScript ESM，相对导入带 `.js` 后缀，单引号、两空格缩进、无分号。模块头用中文 JSDoc，界面和错误文案用中文。错误通过 `error.status` 映射到 HTTP。
- Cordis 注册通过 `ctx.effect` 管理释放。兼容工具重复注册和可选服务缺失或晚绑定。文本与视觉辅助复用 DSH 当前模型，附件使用持久引用。
- 客户端用 `React.createElement`，不写 JSX。保持 React 外置、DSH 单文件加载器和样式注入契约。修改模式时同步 `lib/prompt.js` 与 `src/client/shared/constants.js`。

## 不可破坏的行为

- HTTP 生图及 `/image` 先预览、再确认。Agent 生图遵守 `agentConfirmBeforeGenerate`，导演流程独立确认。保留预算校验、原生单次审批和令牌校验，禁止绕过队列。草稿更新不触发生图。
- 令牌按操作区分、一次有效，只存轻量配方，不放 base64。确认时重建并校验计划，变化时拒绝执行。模型参数和参考图限制来自当前预设能力。
- 任务和历史保留原始描述、要求、完整与实际发送的提示词及重试所需信息。成功、失败和取消分别统计。贯通 `AbortSignal`，保留中断恢复。
- 按会话隔离草稿，切换时先清空原状态。携带 `baseDraftRevision`，旧同步不能覆盖 Agent 修改。
- 锁定角色禁止改参考、生成、一致性测试和回滚。移除引用须保留版本回滚所需图片。`role.persona` 不进入生图提示词。
- 归一化 HTTP 和磁盘输入。文件路径使用 `safeSegment` 与 `isInside` 校验。配置等 JSON 用临时文件原子替换，保护文件权限。历史只追加补丁，删除写墓碑。
- 接口、日志和备份不得泄露密钥。保留迁移校验、失败回滚和旧数据兼容。
