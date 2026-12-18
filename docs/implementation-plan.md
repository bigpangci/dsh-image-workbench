# dsh-image-workbench 开发计划

本文档保存 `dsh-image-workbench` 的初始落地计划与当前实现状态，方便后续迭代时对照。

- 设计预览： [`image-workbench-preview.html`](./image-workbench-preview.html)
- 插件仓库： `https://github.com/bigpangci/dsh-image-workbench`
- 当前版本： `0.29.0`
- 最后更新： `2026-12-18`

## 当前状态快览

- 已落地三个工作区：图片创作 / 素材库 / 角色库
- 已完成里程碑：M0–M44
- 自动化测试：160 项全部通过（`npm test`）
- 最新一轮：M44 自然语言检索与预算保护（`workbench_search` + `/search` + 全局搜索弹窗、角色版本基准、成本估算与消费账本、HTTP / Agent 双层预算闸门、DSH `ask_user_question` 超预算确认与 `budgetOverride` 令牌回退）；M43 Agent 草稿精细编辑与全局偏好（`refOps` 增删替换参考图 / 设置主角、`preview` / `undo`、diff 与冲突提示、草稿变更 banner / 差异弹窗 / 撤销、全局偏好存储与注入）；M42 评图与参考图增强（A/B 对比 AI 差异分析、最佳 / 问题图标记与按建议重跑、右侧栏 AI 评图、多参考图批量理解、素材库重新提取）与素材库 / 历史 / 大图 / 对比 / 角色参考入口；生成后自动评图、批量评图队列与汇总、Agent `image_review(historyIds)`）；M40 稳定性批次 2/2（标准备份纳入项目与提示词模板并支持导入回滚；完整备份恢复历史 / 任务时更新缓存；存储迁移覆盖历史回收站并提示旧分类自定义目录；按保留天数清理历史 / 任务与 UI 入口；旧素材目录配置、项目、模板按文件签名缓存；项目 / 模板损坏副本与 `/state` warning）；M39 稳定性批次 1/2（切会话重置草稿/槽位、上下文 `baseDraftRevision` 防覆盖、Agent 改 mode+roleIds 修正、隐藏页面暂停轮询、`/image` 预览 + confirm 令牌、Agent 生图确认默认开启、配置损坏副本与提示、`image_history` 历史查询工具、Skills 契约对齐）；M38 客户端源码拆分（`src/client/` → esbuild 单文件 `lib/client.js`，`tests/client-logic.test.mjs` 覆盖纯逻辑）；M37（0.28.0）DSH 创作导演能力：AI 评图、Agent 修改工作台草稿、内置创作 Skills、参考图 AI 理解、项目 Style Bible 与分镜镜头工作流
- 明确暂缓：Mask / 局部蒙版暂不实现（方案已评估并记录在 M20 后，后续需要时可直接参考）
- 已评估但未排期：见「九、后续可选工作」

## 一、目标与落地形态

目标：把预览中的三个工作区真正落地成 DeepSeek Harness 插件：

```text
图片创作 | 素材库 | 角色库
```

- 新建独立插件项目：`dsh-image-workbench`
- 通过 profile 安装：

```powershell
dsh plugin --profile desktop add link:E:/github/dsh-image-workbench
```

- 保留原有 `<DSH_HOME>/image-studio/` 数据目录，兼容旧素材、配置和历史记录
- 停用旧 `dsh-ref-autofill`（它声明 `<0.3.0`，当前 DSH 是 `0.3.0-rc.3`）
- 确认旧 `dsh-image-studio` 不会被同时启用，避免 `image_generate` 重复注册
- 不直接编辑 `app.asar`

建议目录结构（已落地）：

```text
dsh-image-workbench/
  package.json
  cordis.patch.yml
  lib/                         # Host ESM 模块 + client 脚本
  scripts/smoke-seedream.mjs   # 真实冒烟脚本
  docs/                        # 预览与计划文档
  tests/                       # node:test 测试
```

## 二、总体架构

```mermaid
flowchart LR
  UI[创作台 / 素材库 / 角色库] --> API[/api/image-workbench/*]
  UI --> Gallery[在线参考图库 CDN]
  Gallery -->|临时参考图| API
  API --> Config[Provider 配置 / 凭据]
  API --> Roles[(角色库数据)]
  API --> Library[(本地素材库)]
  API --> Compose[Prompt / 槽位组合引擎]
  Compose --> Queue[生成任务队列]
  Queue --> Provider[Provider Adapter]
  Provider --> Seedream[火山方舟 Seedream 5.5]
  Seedream --> Outputs[(本地输出与历史)]
  API --> Extract[素材提取]
  Extract --> Library
```

### Host 侧职责

- 注册 `/api/image-workbench/*`
- 注册聊天工具：`image_generate`、`image_library`
- 管理 Provider 配置与 API Key
- 生成任务队列、并发限制、取消、超时、重试
- 本地素材库、角色库、历史记录、临时参考图
- 素材提取结果保存与删除回收站

### Client 侧职责

- 一个 DSH 面板承载三个内部工作区：图片创作 / 素材库 / 角色库
- 保留聊天里 `image_generate` 的结果卡片
- 在线图库按运行时拉取，不打包图片
- 「填入对话」通过 DSH 0.3 的 Lexical `contenteditable` + 隐藏 file input 适配，隔离在客户端模块中

## 三、Provider 设计

统一接口（由 `lib/providers/registry.js` 注册）：

```js
{
  id: 'ark-seedream',
  label: '火山引擎方舟 · Seedream 5.5',
  description: '火山引擎方舟 · Seedream 5.5',
  capabilities: {
    maxRefs: 10,
    maxImageMB: 30,
    resolutions: ['1K', '1.5K', '2K'],
    aspects: ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'],
    outputFormats: ['png', 'jpeg'],
    backgrounds: ['opaque', 'transparent', 'auto'],
    supportsTransparent: true,
    supportsGroup: false,
    supportsStreaming: false,
    supportsMask: false
  },
  configDefaults: { baseUrl, apiKey, apiKeyEnv, model, timeoutSec, retry, concurrency },
  configLimits: { timeoutSec: { min, max }, retry: { min, max }, concurrency: { min, max } },
  validate(config),
  testConnection(config, options),
  generate({ prompt, refs, options, signal, onEvent })
}
```

Provider 元信息由 `/config` 与 `/state` 返回，前端按 `activeProvider` 使用对应配置与能力；每个 Provider 的配置独立保存。当前 Seedream 适配器仍是唯一内置 Provider，其他 Provider 可继续通过 registry 注册扩展。

### Seedream 5.5 适配器

- 接口：`POST {baseUrl}/images/generations`
- 默认 Base URL：`https://ark.cn-beijing.volces.com/api/v3`
- 默认 Model ID：`doubao-seedream-5-5-261028`，支持 `ep-...`
- 参考图：1–10 张，转成 Base64 data URI 或 URL 放入 `image`
- 请求参数：`size`、`output_format`、`background`、`response_format`、`watermark`、`optimize_prompt_options.mode`
- 结果处理：优先解析 `b64_json` 立即保存；`url` 结果立即下载，避免 24 小时过期
- 限制处理：单次只生成 1 张，选多张时按 `N` 次独立请求排队；429 / 5xx 退避重试

后续 Provider 在 UI 中保留位置；当前不实现 65535 原生异步任务和 OpenAI 兼容接口。Provider 的默认连接参数、超时/重试/并发范围、能力声明均以 Provider 导出的配置为准。

## 四、数据与存储

默认路径：

```text
<DSH_HOME>/image-studio/
  library/                    本地素材库（兼容旧数据；支持读取、保存、编辑、删除）
  outputs/YYYY-MM/            生成结果（与旧插件共用）
  .trash/library/             素材删除回收站
  workbench/
    config.json               Provider 配置（DSH 凭据服务不可用时才保存 Key）
    history.jsonl             本插件生成历史（含状态、收藏、requestRefs、墓碑压缩）
    roles/<roleId>/           角色库：role.json、refs/、versions/
    .trash/roles/             角色删除回收站（删除时重置时间戳，30 天清理）
    tmp/                      上传的临时参考图（超过 24 小时清理）
  .trash/history/             历史软删除图片回收站
```

存储位置可在设置页修改：

- 数据根目录默认 `<DSH_HOME>/image-studio`
- 本地素材库目录可独立设置，留空跟随数据根目录的 `library`
- 生成图片目录可独立设置，留空跟随数据根目录的 `outputs`
- 指针文件固定在 `<DSH_HOME>/image-workbench-storage.json`
- 环境变量 `DSH_IMAGE_WORKBENCH_DATA_DIR` 可覆盖数据根目录
- 修改时可选择迁移现有数据；迁移前校验目标目录（支持已存在的空目录，非空则拒绝），跨盘先复制再删除源目录；禁止新旧目录路径交叉复用
- 备份导出为标准 store ZIP：角色库、素材库、项目（`projects.json`）、提示词模板（`prompt-templates.json`）与脱敏配置；`full=1` 时额外包含生成图片（`outputs/`）、历史（`history.jsonl`）与任务（`tasks.jsonl`）；API Key 永不写入
- 备份导入限制：单文件 64MB / 总量 256MB / 最多 20000 项，解压时有硬上限与 CRC 校验；先完整校验再事务写入，失败清理本次创建的目录并回滚项目 / 模板 / 历史 / 任务 / 配置快照，配置最后应用
- 清理接口除过期临时文件与回收站外，可显式传入 `historyDays` / `tasksDays` 按保留天数清理旧历史与旧任务；默认保留收藏与运行中记录；历史清理直接删除输出文件并立即计入释放空间
- 备份导入仅在本次实际写入前对相应状态文件做快照；完整备份恢复历史 / 任务时刷新缓存
- 参考图 AI 理解结果按图片哈希 + 来源 + 上下文缓存在 `workbench/reference-analysis-cache.json`；`force: true` 可强制刷新
- 生成后自动 AI 评图开关默认关闭；批量评图复用统一任务队列，结果写入历史记录并在任务 `result` 中保留汇总
- 迁移时同时搬家 `.trash/history`；旧插件按分类自定义的素材目录不自动搬走，迁移结果中给出保留原路径的警告

### 模型配置

- Provider 选择、Base URL、Model ID、默认分辨率、比例、格式、背景、水印、返回格式、超时、并发、重试、提示词上限
- API Key 解析顺序：`config.json` 本地值 → DSH credentials 服务解析的引用（默认 `ARK_API_KEY`）→ 本地环境变量回退
- DSH credentials 可用时，配置页保存的新 Key 写入凭据存储，不写入 `config.json`
- 前端只能拿到来源和掩码尾号，日志禁止输出完整 Key

### 角色库

`role.json` 核心字段：

- 基础：`id / name / aliases / tags / status / favorite`
- 外观锚点：`face / hair / eyes / body / signature / fixed / negative`
- 对话人设：`persona`
- 默认造型：`defaultOutfit / defaultOutfitId / hairVariants / situational`
- 参考图：`refs[]`，包含 `id / label / role / file / primary`
- 质量：`qualityChecks / consistency`
- 版本：`versions[]`
- 使用统计：`usageCount / lastUsedAt`

状态：`草稿 / 可用 / 已锁定 / 归档`。已锁定角色拒绝编辑、参考图变更、主参考变更和回滚，需先解锁。

### 通用素材库

- 服饰、道具、场景、发型、姿势按素材类型存到 `library/{outfits,props,scenes,hairs,poses}/`
- 每个条目保存描述、标签、来源、图片列表、部件信息
- 上传或在线图库图片只进入临时参考目录，只有用户确认保存 / 提取后才进入正式素材库
- 在线图库非 CC0 图片默认禁止保存到本地库或导出

### 临时参考图

```text
<DSH_HOME>/image-studio/workbench/tmp/<id>
```

- 浏览器下载在线图或上传后经 Host 接收
- 限制类型、大小、数量
- 启动时清理超过 24 小时的临时文件
- 项目 / 提示词模板按文件 `size + mtime` 签名缓存，损坏 JSON 会保留 `.corrupt-*` 副本并通过 `/state` 的 `projectsWarning` / `templatesWarning` 提示

## 五、API 设计（已实现）

| 接口 | 用途 |
|---|---|
| `GET/POST /api/image-workbench/config` | 读取 / 保存配置，Key 脱敏 |
| `POST /api/image-workbench/config/test` | 校验配置 / 测试连接（可选真实探针） |
| `GET/POST /api/image-workbench/storage` | 读取存储位置 / 应用新的存储位置并可选迁移数据 |
| `GET /api/image-workbench/maintenance` | 存储占用统计 |
| `POST /api/image-workbench/maintenance/cleanup` | 清理过期临时文件 / 回收站或清空回收站；可选 `historyDays` / `tasksDays` 清理旧历史 / 任务 |
| `POST /api/image-workbench/history/review/batch` | 提交批量 AI 评图任务（`historyIds` / `force`），复用统一任务队列并返回 `jobId`；结果含 `bestId` / `bestOverall` / `problemIds` |
| `POST /api/image-workbench/history/compare` | A/B 对比两张历史结果，返回各维度评分、winner、差异、建议与建议提示词（不生成新图） |
| `POST /api/image-workbench/history/:id/retry/preview` | 历史重试预览；传入 `prompt` 可用 AI 建议提示词覆盖并绑定到确认令牌 |
| `POST /api/image-workbench/reference/analyze` | 单张参考图 AI 理解（支持缓存与 `force`） |
| `POST /api/image-workbench/reference/analyze/batch` | 最多 8 张参考图批量 AI 理解并汇总（逐张复用缓存、失败隔离） |
| `POST /api/image-workbench/context/undo` | 撤销最近一次 Agent 草稿修改并返回更新后的上下文与差异 |
| `GET/PUT /api/image-workbench/preferences` | 读取 / 保存全局长期创作偏好 |
| `GET /api/image-workbench/backup/export` | 导出角色库 + 素材库 + 项目 / 模板 + 脱敏配置 ZIP；`full=1` 含 outputs / history / tasks |
| `POST /api/image-workbench/backup/import` | 导入备份 ZIP（预校验、冲突改名合并、失败回滚） |
| `GET /api/image-workbench/state` | 初始状态、Provider 与本地概览 |
| `GET /api/image-workbench/library` | 本地素材列表 / 摘要分页（`summary / query / category / tag / favorite / sort / limit / offset`） |
| `POST /api/image-workbench/library/save` | 保存素材条目 |
| `POST /api/image-workbench/library/extract` | 调用当前 Provider AI 提取素材图并写入本地素材库（后台任务 `asset-extract`） |
| `GET /api/image-workbench/library/:category/:id` | 读取素材完整详情（图片、部件、元数据、收藏 / 使用记录） |
| `PUT/DELETE /api/image-workbench/library/:category/:id` | 编辑（含散图转文件夹 / 封面 / 收藏 / 跨分类移动）/ 移入回收站删除素材 |
| `POST /api/image-workbench/library/:category/:id/use` | 记录素材用于创作的时间和次数 |
| `GET /api/image-workbench/file` | 流式提供本地素材 / 输出 / 角色参考图（ETag） |
| `POST /api/image-workbench/upload-ref` | 接收临时参考图 |
| `POST /api/image-workbench/compose` | 组装提示词与参考图元信息 |
| `POST /api/image-workbench/workbench/generate` | 创建生成任务 |
| `GET /api/image-workbench/job?id=...` | 查询任务 |
| `POST /api/image-workbench/job/cancel` | 取消任务 |
| `GET /api/image-workbench/history` | 生成历史（`limit` / `offset` / `query` / `favorite` / `status`） |
| `POST /api/image-workbench/history/:id/favorite` | 收藏 / 取消收藏历史 |
| `POST /api/image-workbench/history/:id/retry` | 重试失败 / 取消任务（使用 requestRefs） |
| `DELETE /api/image-workbench/history/:id` | 删除历史并把图片移入回收站 |
| `GET/POST /api/image-workbench/roles` | 角色列表（支持 `summary=1`、搜索、收藏、分页）/ 新建角色（可带初始 `refs`） |
| `GET/PUT/DELETE /api/image-workbench/roles/:id` | 角色详情 / 更新并生成版本 / 移入回收站 |
| `POST /api/image-workbench/roles/:id/generate` | 后台生成头像 / 全身图 / 表情 / 转面板（kind: `portrait / fullBody / expression / threeView`，返回 jobId） |
| `POST /api/image-workbench/roles/:id/refs` | 添加参考图 |
| `DELETE /api/image-workbench/roles/:id/refs/:refId` | 移除参考图 |
| `POST /api/image-workbench/roles/:id/refs/:refId/primary` | 设置主参考 |
| `POST /api/image-workbench/roles/:id/favorite` | 收藏切换 |
| `POST /api/image-workbench/roles/:id/rollback` | 版本回滚 |
| `GET /api/image-workbench/roles/:id/versions/:version` | 读取版本快照用于对比 |
| `POST /api/image-workbench/roles/:id/three-view` | 兼容接口：生成三视图 |
| `POST /api/image-workbench/roles/:id/consistency` | 一致性测试（返回 jobId） |
| `POST /api/image-workbench/roles/:id/consistency/score` | 一致性评分 |
| `POST /api/image-workbench/roles/import-legacy` | 导入旧人物素材 |
| `GET /api/image-workbench/roles/trash` | 角色回收站列表 |
| `POST /api/image-workbench/roles/trash/:trashId/restore` | 恢复角色 |

## 六、分阶段实施

### M0：工程与兼容准备 — 已完成

- 创建插件骨架和 `package.json`
- 适配 DSH 0.3.0-rc.3 的插件入口、slot、webServer 和客户端加载
- 备份 desktop profile
- 停用旧 `dsh-ref-autofill`，确认旧 `dsh-image-studio` 不冲突
- 迁移旧 `image-studio` 数据目录的读取兼容

### M1：Seedream 5.5 接入与模型配置 — 已完成

- Provider 注册表和 Seedream 适配器
- 模型与接口配置页：Key、Base URL、Model ID、分辨率、比例、格式、背景、水印、返回格式、超时、并发、重试
- API Key 服务端保存 / DSH credentials 集成 / 脱敏
- 生成任务队列、取消、超时、错误映射
- 结果保存和生成历史

### M2：图片创作工作台 — 已完成

- 7 个模式：自由创作、局部修改、换装、角色出演、姿势复刻、设定图、风格重绘
- 参考槽位、必填校验、参考图上限按 Provider 能力动态限制
- 模型选择、比例形状选择器、分辨率、张数
- 完整提示词与 Seedream 精简提示词分离
- 直接生成、填入对话框、历史结果复用
- 透明背景提示词联动

### M3：素材创作与提取 — 基础完成

- 上传原图、参考图库浏览、搜索筛选
- 识别区域展示、手动框选 / 调整、全选 / 清空
- 直接保存原图
- 提取单件服饰、服饰套装、发型、姿势、场景、道具
- 素材信息编辑与保存到本地素材库
- 内置 Canvas 自动框选主体
- M23 起「提取并保存」改为调用生图 Provider 的 AI 提取（`lib/asset-actions.js`，透明背景 PNG 或纯色背景，结果写入本地素材库）；复杂背景分割可按需接入支持 mask 的 Provider

### M4：角色库 — 已完成

- 角色列表、搜索、筛选、收藏
- 角色详情：外观锚点、参考图、服饰 / 发型变体
- 参考图主参考切换、添加参考图
- 编辑设定、质量检查、状态流转、锁定保护
- 版本快照、版本对比、真正回滚
- 「用于创作」直接带入角色出演模式
- 从素材创作当前图创建角色草稿
- 旧 `characters` 数据迁移

### M5：角色工具、硬化与发布 — 已完成

- 角色三视图生成、加入参考图并生成新版本
- 角色一致性测试：不同场景测试图 + 人工评分
- 删除角色两步确认与回收站恢复
- 历史分页、素材编辑/删除、默认服饰关联素材
- 测试、文档、安装说明

### M6：凭据与安全 — 已完成

- DSH credentials 正式集成（resolve / set / unset）
- API Key 环境变量回退
- 部分外部依赖验证

### M7：体验补齐与发布 — 已完成

- 内置 Canvas 自动抠图
- 配置画幅形状选择器
- 真实 Seedream 冒烟脚本
- GitHub Release / tarball 发布

### M8：可配置存储位置 — 已完成

- 设置页新增「存储位置」
- 支持独立配置数据根目录、本地素材库目录、生成图片目录
- 支持迁移现有数据；目标目录非空保护；跨盘 rename/复制回退
- 指针文件固定在 `<DSH_HOME>/image-workbench-storage.json`
- `DSH_IMAGE_WORKBENCH_DATA_DIR` 环境变量可覆盖数据根目录

### M9：简化角色创建与参数造图 — 已完成

- 新建角色基础表单简化为名称 + 外观描述，高级字段收进折叠面板
- 创建时可直接「创建并生成参考图」，失败不丢已创建角色
- 角色详情支持生成初始参考图 / 三视图 / 表情组
- 无参考图时按 `appearance` 等角色设定文字生成；有参考图时自动带入保持一致性
- 生成结果自动加入参考图、必要时设为主参考，并产生版本快照
- 已锁定角色拒绝生成；一致性测试仍要求至少一张参考图

### M10：角色创建上传参考图 — 已完成

- 新建角色时可上传最多 6 张参考图，支持主参考、标签、移除
- 创建后可选择生成初始参考图 / 三视图 / 表情组；上传参考图默认三视图，不上传默认参考图
- `POST /roles` 支持直接携带初始参考图（与角色一起写入 v1，非法图片不创建角色）
- 已上传参考图时生成会带入参考图保持一致性；生成结果继续追加参考图和版本

### M11：角色库界面精简 — 已完成

- 角色库改为两栏：角色列表 + 单一详情/编辑面板
- 主界面只保留名称、外观描述、参考图、生成参考图/三视图/表情组、「用于创作」、保存
- 移除重复的只读中心栏、质量检查清单和状态筛选杂项
- 状态、标签、锚点、默认服饰、一致性测试、版本对比回滚、删除收进可折叠「更多设置」
- 参考图上传简化为单一按钮，默认使用通用标签并自动维护主参考

### M12：非自由创作模式与素材创作 UI 精简 — 已完成

参考 Krea / Leonardo / LibTV 等创作工具常见的「任务优先 + 渐进式披露」做法，保留自由创作的完整面板，其余模式减少首屏控件：

- 非自由模式只展示必填参考槽位；可选槽位折叠到「更多参考素材（可选）」
- 局部修改 / 风格重绘只用原图，隐藏左侧素材架，主区域改为单一大上传框
- 自动选中缺失的必填槽位；添加必填参考后自动跳到下一个缺失槽位
- 隐藏非自由模式的冗长使用提示和模式说明；画幅改为紧凑形状选择
- 分辨率、张数、透明背景、非核心画风、完整提示词预览收进「更多设置」
- 角色/姿势/设定图保留素材架，但只突出主体参考；风格重绘把画风保留在主区域
- 素材创作：类型改为 3 列紧凑布局，只保留类型/名称/当前区域/抠图开关；标签、描述、抠图容差折叠到「更多素材信息」

### M13：角色库关联其他创作模式 — 已完成

- 局部修改、换装、姿势复刻、设定图加入可选 `character` 槽位，保存的角色参考与外观描述自动进入提示词
- 非自由模式顶部新增紧凑「关联角色」下拉：无原图时角色主参考直接作为原图，有原图时作为角色一致性参考
- 从角色出演切换到局部修改 / 换装时自动携带角色参考；替换角色原图时保留角色一致性引用
- 取消关联只移除角色引用，不影响用户上传的原图和其他素材

### M14：素材库聚合角色与生成结果 — 已完成

- 素材库「本地素材」增加「角色库」「生成结果」两个关联筛选，并参与搜索
- 角色与生成结果只做链接展示，不复制文件、不改变原有数据目录：角色仍在 `workbench/roles`，生成图仍在 `outputs`
- 点击角色卡片自动调用当前模式的角色关联逻辑；点击生成结果卡片直接加入当前槽位
- 空素材库时也能直接看到已有角色和生成结果

### M15：产品化信息架构与视觉精修 — 已完成

- 素材库来源统一为「本地 / 角色 / 生成 / 在线」四个标签；「本地」只展示 library 分类，不再把角色和历史混入全部
- 本地素材为空时展示实际素材库路径，以及角色数量、生成结果数量提示
- 自由创作空槽位改为紧凑添加入口；使用提示折叠；保留完整槽位能力
- 顶部栏使用容器查询适配窄面板：隐藏副标题和模型 ID、压缩工作区切换，修复小屏品牌换行
- 统一主按钮层级：素材架上传、素材创作上传、角色参考图上传、用于角色出演改为次按钮
- 模型配置弹窗拆分为基础连接信息 + 高级连接设置 + 默认生成参数 + 存储位置折叠区
- 角色参考图操作在桌面端 hover/focus 显示；主参考徽标常驻
- 视觉精修：背景渐变、面板层次、主按钮与激活态、结果卡片 hover、标题/说明字号与间距优化；全部为 CSS 实现，无额外资源或运行时依赖
- 文案统一：模型设置、带入对话、用于角色出演

### M16：角色概念合并、风格重绘并入局部修改、素材创建角色 — 已完成

- 旧 `library/characters` 不再出现在本地素材库分类中；`GET /roles` 首次加载时自动调用 `importLegacyCharacters()`，把未迁移人物素材转为角色草稿（保留一次性标记，不重复导入）
- 移除独立「风格重绘」模式标签页；局部修改模式内新增「局部修改 / 风格重绘」快捷切换，仍复用 style 模式定义、提示词要求与画风参数，历史记录保持 `mode: style`
- 素材创作右侧新增「创建角色」卡片：使用当前源图、素材名称、标签和描述创建角色草稿（含主参考图），创建后刷新角色库
- 角色库移除旧「导入旧人物」入口，回收站入口保留
- 文案和文档同步更新

### M17：模式提示与示例优化 — 已完成

- 局部修改默认提示词改为背景替换示例，避免与换装模式混淆；`goal` 明确“只改指定局部内容（背景 / 物件 / 细节）”
- 模式栏始终显示当前模式的简短目标说明，模式标签增加 `title` 悬停说明；自由创作保持完整说明
- 「设定图」模式更名为「设定图 / 三视图」，目标说明明确角色 / 服饰 / 道具 / 场景任选一个主体；角色库「生成三视图」继续定位为角色资产生产

### M18：性能、可靠性与资产管理优化 — 已完成

- `/compose` 改为只解析参考图元信息，不再读取并 base64 编码图片；前端预览请求使用 AbortController 取消旧请求
- `history.jsonl` 增加内存索引（文件签名变化才重载）、搜索/状态/收藏过滤、收藏、软删除（图片移入 `.trash/history`）和压缩；历史卡片新增收藏、删除两步确认、复用参数
- `/file` 改为流式响应并支持 ETag / If-None-Match / Last-Modified 和 1 小时缓存；凭据刷新移出全局请求入口，只保留在配置、状态、测试、生图和角色生成等需要 Key 的路由
- 前端 Blob URL 缓存改为引用计数 + LRU（应用 160 项 / 128MB，在线图库 180 项 / 80MB），淘汰与清理时调用 `revokeObjectURL`
- 聊天工具 `image_library` 分类补齐 `hairs` / `poses`，`image_generate` 支持角色库引用 `{ type: 'role', roleId, refId? }`，新增 `role_library` 查询工具；聊天工具生图复用统一并发队列
- 角色参考图 / 表情组 / 三视图 / 一致性测试改为后台 job（`role-generate` / `role-consistency`），返回 `jobId`，前端轮询进度并支持取消；一致性测试两张图通过队列受控并发，全部完成后由 finalize 写回结果
- 存储迁移改为 copy → verify → switch pointer → delete old：先复制到目标旁临时目录并逐文件校验，全部成功后切换指针；失败自动清理/回滚，旧数据保持完整
- 新增 `lib/maintenance.js` 与 `lib/backup.js`：存储占用统计、过期临时文件（24h）与回收站（30 天）清理、两步确认清空回收站；`GET /backup/export` 流式导出包含角色库、素材库和脱敏配置的标准 store ZIP（API Key 不写入）
- 插件启动后每小时清理一次过期临时参考图；相关单元/接口测试新增 10 项（共 54 项）

### M19：界面、扩展性与体验收尾 — 已完成

- 创作台 `Shelf` / `SlotGrid` / `PromptPanel` / `ResultsPanel` / `HistoryCard` / `ConfigModal` 使用 `React.memo`，事件处理通过 `useStableCallback` 保持引用稳定，输入提示词不再触发素材与历史列表重复渲染
- 弹窗（模型配置、素材编辑、角色版本对比/回收站、图片预览）接入 `useDialogA11y`：打开自动聚焦、Tab 焦点循环、Esc 关闭、关闭后恢复焦点，并补 `aria-modal` / `aria-labelledby` / `aria-label`
- 角色卡片支持键盘聚焦和 Enter/空格选择；增加全局 `:focus-visible` 焦点样式与 `prefers-reduced-motion` 降级动画
- 根据 DSH 主题状态（`body[data-ds-dark-theme]` 是否存在）自动切换深色 / 浅色配色，覆盖主面板、按钮、输入框、弹窗、历史、角色库与提示条
- 参考图上传前在浏览器端压缩：最长边 2048px、超过 3MB 非 PNG 转 JPEG、保留 PNG 透明；服务端 `planGeneration` 按 data URL 估算并限制单次参考图总大小 48MB（超限返回 413）
- 配置层改为 Provider 驱动：Provider 模块声明 `configDefaults` / `configLimits` / `capabilities` / `description`；`normalizeConfig`、`applyConfigPatch`、`publicConfig`、HTTP 配置与测试接口均按 `activeProvider` 工作；设置页根据 Provider 列表渲染选择器和卡片，保存所有 Provider 独立配置
- 角色库新增 `listRoleSummaries` 轻量缓存接口（`/roles?summary=1&query=&favorite=&limit=&offset=`），按 `role.json` 签名失效；角色工作区改为服务端搜索/分页（每页 40，可加载更多）+ 按需 `GET /roles/:id` 详情；聊天工具 `role_library` 也复用摘要缓存
- 备份导出新增配套 `POST /backup/import`：解析 store/deflate ZIP、校验路径/CRC/大小，角色与素材冲突自动改名合并，脱敏配置可恢复但保留已有 API Key；设置页新增「导入备份（ZIP）」
- 历史记录在生成时保存 `requestRefs` 参考图来源；`POST /history/:id/retry` 可重放失败/取消任务的原始提示词、参数与参考图，旧记录缺少来源时返回 409 并提示使用「复用参数」；历史卡片新增「重试」按钮
- 测试总额 59 项，全部通过；新增多 Provider HTTP 配置测试、角色摘要分页/缓存测试、备份导入测试、历史重试测试与参考图预算测试

### M20：P0 稳定性修复 — 已完成

- 备份导入安全与事务化：`parseBackupZip` 增加单文件 64MB / 总量 256MB / 20000 条目上限，解压使用 `maxOutputLength` 防止头部谎报大小；`importBackupZip` 先完整校验角色、素材与路径，再写入并在失败时清理本次创建的目录，配置最后应用，避免半导入状态与重复导入
- 存储迁移：`moveStagingIntoPlace` 使用 `rmdirSync` 正确处理已存在的空目标目录；迁移前校验所有源/目标路径，禁止旧源与新目标交叉复用，清理旧目录时跳过任何新目标路径
- 回收站时间戳：素材删除（含跨盘复制回退）与角色删除后重置回收站目标 mtime，避免旧资产删除后立即被过期清理误删
- 跨盘删除：`lib/library.js` 的 `moveEntryToTrash` 对 `EXDEV/EPERM/EACCES` 回退为复制后删除，失败时清理半成品目标
- 新增 `tests/p0.test.mjs` 与存储迁移回归用例，测试总额 65 项全部通过

### M21：P1 架构收口、可靠性与性能 — 已完成

- Provider 能力打穿：`config.js` 增加 `capabilitiesOf` / `activeApiKeyEnv`，配置默认值、校验、生成计划、预览、状态接口选项与聊天工具凭据全部按 active provider 驱动；Seedream 能力补充 `maxImagesPerRequest`
- 前端配置弹窗按 `configDefaults` / `configLimits` 动态渲染 Provider 连接字段，生成参数、分辨率、画幅、格式、背景与文案全面消费 active provider 描述；`maxRefs` 不再取 `providers[0]`
- 任务生命周期：插件启动回收孤儿 `running` 历史记录；卸载时取消运行中与排队任务；前端保存活动 `jobId` 到 localStorage，刷新或切回工作区后恢复进度；角色任务在卸载 / 切工作区时静默停止轮询而不误报失败；404 与连续失败停止重试并退避
- 请求竞态与重复请求：历史搜索 / 加载更多、角色搜索 / 加载更多加入序号与 `AbortController`；顶栏刷新统一走 `loadAll()`；角色保存 / 收藏 / 删除 / 引用变更只更新单一角色列表并通过本地回调同步父级，不再重复拉取两套角色摘要；Shelf「生成」标签使用独立的未筛选最近历史
- 规模化性能：旧角色导入增加已检查标记短路扫描；历史索引缓存搜索文本并由 `queryHistory` 单次遍历完成分页与计数；素材库新增 `GET /library?summary=1&query=&category=&limit=&offset=` 摘要分页接口，前端按页加载；`storageStats()` 改为异步；备份导出异步遍历目录并通过流式读取计算 CRC / 写出 ZIP，不再整文件读入内存
- 主题与可访问性：`.iwb-toolcard` 与 `.iwb-global-toast` 补齐 CSS 变量与浅色主题；`globalToast` 改用样式类而非硬编码内联色；参考槽位支持 Tab / Enter / 空格与 `aria-pressed`；模式页签使用 tab 语义与方向键切换；分辨率 / 张数 / 画幅 / 透明背景按钮补齐 `aria-pressed`；跨工作区顶栏新增进行中任务状态提示
- 新增 `tests/p1.test.mjs` 覆盖 Provider 驱动、历史单次查询与孤儿回收、旧角色导入短路、素材库摘要分页、卸载取消任务；测试总额 70 项全部通过

### M22：P2 产品闭环（结果动作 / 任务中心 / 提示词模板 / 完整备份）— 已完成

- 结果卡片动作闭环：新增下载原图、存为本地素材、设为角色参考、A/B 对比；展示耗时、usage 摘要与 requestId；新增后端路由 `POST /history/:id/library` 与 `POST /roles/:id/refs/from-history`，避免前端重复放大图片
- 全局任务中心：新增 `GET /jobs` 列出当前进程中的运行中与最近任务；顶栏常驻「任务」入口与运行数量角标，弹窗跨工作区查看、取消、跳转对应工作区；刷新页面 / 切工作区后继续复用 P1 的 jobId 恢复与轮询
- 提示词模板：新增 `lib/templates.js` 与 `/templates` CRUD / 收藏接口，持久化到 `workbench/prompt-templates.json`；创作台右侧支持保存当前提示词、收藏排序、一键套用（模式 / 提示词 / 画风 / 画幅 / 分辨率）与两步确认删除
- 完整版备份：`GET /backup/export?full=1` 在标准备份基础上增加 `outputs/` 生成图片与 `history.jsonl` 有效历史；`importBackupZip` 支持校验并恢复输出图片与历史（已存在 id / 文件跳过，配置最后应用）；设置页提供「导出标准备份」与「导出完整备份（含图片 / 历史）」两个入口
- 新增 `tests/p2.test.mjs` 覆盖模板 CRUD / 收藏、历史转素材 / 角色参考、任务列表与取消、完整备份导出与恢复；测试总额 74 项全部通过

### M24：素材库独立工作区与管理能力 — 已完成

- 工作区重构：顶栏由「图片创作 / 素材创作 / 角色库」调整为「图片创作 / 素材库 / 角色库」；原素材创作改为素材库内「AI 提取」弹窗，上传 / 提取 / 保存统一从素材库发起
- 管理界面：左侧分类导航（数量）、收藏与标签筛选；中间工具栏（服务端搜索、排序、刷新、全选）+ 网格卡片（3:4 封面、类型 / 图片数量 / 标签、收藏）；右侧详情面板（多图画廊、描述、部件、创建 / 更新 / 最近使用、用于创作 / 编辑 / 移动 / 两步删除）
- 批量与导入：多选批量移动 / 收藏 / 两步删除；点击或拖拽图片 / 文件夹到素材库，统一分类与标签后导入
- 数据层：`lib/library.js` 支持散图首次管理操作自动转为标准文件夹素材、封面校验与更换、部件编辑、收藏、使用次数 / 最近使用记录、跨分类移动与重名冲突后缀；`queryLibrary` 支持标签 / 收藏筛选、排序、分类计数与标签 facets；摘要返回收藏 / 时间字段
- 接口：新增 `GET /library/:category/:id`、`POST /library/:category/:id/use`；`PUT /library/:category/:id` 支持封面 / 收藏 / 移动；`GET /library` 支持 `tag / favorite / sort`
- 创作页侧栏简化为「快速选材」，移除侧栏内编辑 / 删除操作，新增「管理」跳转；上传文案改为「上传参考」，明确不会保存到素材库
- 新增 `tests/library-manage.test.mjs` 与 `tests/library.test.mjs` 管理用例；测试总额 81 项全部通过

### M40：稳定性批次 2/2（备份 / 存储 / 缓存加固）— 已完成

- 标准备份导出 / 导入 `projects.json` 与 `prompt-templates.json`；导入写入失败时清理新建路径并回滚项目 / 模板 / 历史 / 任务 / 配置快照，成功后刷新相关缓存
- 存储迁移增加 `.trash/history` 目标；旧插件 `config.json` 中按分类自定义的素材目录保持原路径并返回 warning
- `/maintenance/cleanup` 与设置页新增旧历史 / 旧任务保留天数清理（默认保留收藏与运行中记录），两处设置入口均可两步确认
- 素材库旧目录配置、项目、提示词模板改为按文件签名缓存；项目 / 模板损坏时保留 `.corrupt-*` 副本，`/state` 返回 `projectsWarning` / `templatesWarning`
- 角色摘要列表缓存随创建 / 更新 / 删除 / 恢复失效；新增 `tests/batch3.test.mjs` 5 项回归测试（共 141 项）

### M41：体验与智能辅助（设置共享 / 参考图理解缓存 / AI 评图自动化）— 已完成

- 数据 warning：`/state` 主动读取项目与模板以填充 `projectsWarning` / `templatesWarning`，主工作台、右侧栏、模型设置弹窗与 DSH 设置页均展示；素材库旧目录配置缓存与项目 / 模板损坏副本保留
- 性能与可靠性：备份导入只快照实际会改动文件；旧历史清理默认直接删除输出文件并计入 `freedBytes`；素材库散图扫描改用 Set 判断 id 冲突
- 设置合并：新增 `src/client/workbench/useWorkbenchSettings.js`，统一 ConfigModal 与 ImageWorkbenchSettings 的模型、存储、备份、清理状态与动作
- 参考图理解：`analyzeReference` 增加持久化缓存；素材库详情、历史卡片 / 大图 / A/B 对比、角色参考图都提供「AI 理解」入口；弹窗展示缓存状态并支持强制重新分析
- 评图自动化：`defaults.autoReviewAfterGenerate` 开关（默认关闭）；`lib/review-queue.js` 复用 `startTaskJob` 建立批量评图队列、去重跳过已有评图与汇总；`image_review` 支持 `historyIds` 批量与 `force`；历史结果列表新增「批量评图」入口和汇总弹窗
- 新增 `tests/batch4.test.mjs` 4 项回归测试（共 145 项）

### M42：评图与参考图增强（A/B 差异 / 低分重跑 / 批量理解 / 重新提取）— 已完成

- A/B 对比：`POST /api/image-workbench/history/compare` 与 Agent `image_compare` 输出各维度 A/B 评分、winner、差异、建议与建议提示词；对比弹窗新增「AI 差异分析」与采用建议提示词
- 最佳 / 问题图：批量评图汇总新增 `bestId` / `bestOverall` / `problemIds`；历史结果自动标记「最佳」「问题图」，低分结果与评图弹窗支持「按建议重跑」
- 付费安全：`/history/:id/retry/preview` 支持可选 `prompt` 覆盖并写入生成计划与确认快照，正式重试仍必须消费确认令牌
- 右侧栏：结果详情新增「AI 评图」与内联评分 / 问题 / 建议提示词，支持按建议重跑
- 参考图批量理解：`POST /api/image-workbench/reference/analyze/batch`、`reference_analyze(items)`；主工作台槽位「批量理解」弹窗汇总，逐张复用分析缓存并隔离失败项
- 素材重新提取：素材库详情「重新提取」调用参考图分析并可把名称 / 分类 / 标签 / 描述写回素材
- 新增 `tests/batch5.test.mjs` 6 项回归测试（共 151 项）

### M43：Agent 草稿精细编辑与全局偏好 — 已完成

- 草稿 `refOps`：支持 `add` / `remove` / `replace` / `clear` / `set_main_role`，添加角色参考自动选择参考图，原图槽位限制一张，参考图上限 10 张
- 差异与撤销：`updateWorkbenchDraft` 记录 `draftChange`（字段前后 / 参考图增删移动 / 冲突）与最多 8 份 `draftUndo`；`previewWorkbenchDraft` 只返回差异；`undoWorkbenchDraft` 与 `POST /context/undo` 支持连续撤销
- 冲突提示：缺失必填 / 模式不支持槽位 / 原图多张 / 参考图超限 / 多主角 / 换装默认服饰风险
- 前端：主工作台显示 Agent 草稿通知 banner、差异弹窗、冲突提示与一键撤销；会话加载时可从上下文恢复参考图
- 全局偏好：`lib/preferences.js` 持久化 `defaultStyle / avoid / lighting / color / negativeFeedback`，`GET/PUT /preferences` 与 `/state` 暴露，损坏保留 `.corrupt-*`；提示词优化、灵感问答与 `workbench_context` 自动注入；默认画风用于新会话与右侧栏
- UI：PromptPanel「记住偏好」、模型设置弹窗「全局创作偏好」、DSH 设置页「全局创作偏好」卡片与弹窗；偏好可编辑、清空
- 新增 `tests/batch6.test.mjs` 4 项回归测试（共 155 项）

### M44：自然语言检索与预算保护 — 已完成

- 统一检索：`lib/search.js` 解析关键词 / 类别 / 画风 / 模式 / 时间 / 状态 / 收藏 / 未使用 / 当前角色与项目上下文，跨生成历史、素材库、角色、角色版本（含一致性稳定排序）与项目镜头检索；`GET/POST /api/image-workbench/search` 与 Agent `workbench_search`
- 一站式复用：搜索弹窗（顶栏 + `Ctrl/Cmd+K`）按范围分组展示结果，支持历史复用参数 / 带入槽位 / 设为基准、素材带入槽位、角色选用、角色版本 `POST /roles/:id/versions/:v/baseline` 设为基准、分镜镜头应用
- 成本预算：新增 `lib/budget.js` 与 `budget.json` / `spend-ledger.jsonl`；Provider 配置新增 `pricePerImage` / `priceCurrency`；支持 `pricePerImage` 或 Provider 静态 `pricing`，汇总单次 / 会话 / 项目消费（历史删除后账本保留），支持 `confirm / block` 策略
- 全链路预算闸门：工作台生成 / 历史重试 / 角色生成 / 一致性测试 / 素材提取预览与确认，以及 `image_generate` / `image_batch_generate` / `role_manage` / `asset_manage` 都会评估预算；超预算确认弹窗显示预计费用、已用与上限并要求勾选确认
- DSH `ask_user_question`：Agent 超预算优先调用 `ctx.userQuestions.ask` 给出「取消本次生成 (Recommended)」/「仍要生成（超出预算）」；拒绝 / 取消不会生成；无 UI 服务时回退原生审批或返回 `requiresBudgetConfirmation` + 新确认令牌，必须 `budgetOverride:true` 才会继续
- UI：顶栏「搜索」「预算」入口；`GlobalSearchModal` / `BudgetModal` / `BudgetSettingsCard`；生成确认弹窗预算块；设置页「预算与消费」卡片；模型配置弹窗「预算与消费」入口
- 测试：新增 `tests/batch7.test.mjs` 5 项回归测试（共 160 项）

### Mask / 局部蒙版方案评估 — 暂不实施

- 官方确认：Seedream 5.5 图片生成 API 当前没有独立 `mask` 参数；官方「交互编辑」采用带手绘标记/框选/箭头的图片 + 提示词，5.5 支持多轮编辑一致性、原生 RGBA 与图层拆分
- 第一阶段（若恢复）：在「局部修改」模式增加前端标注画布（画笔/橡皮/矩形/撤销/清空），把标注合成图作为带标记的 base 发送，并在提示词中自动追加「只修改标记区域、未标记区域保持不变、移除标注痕迹」；标注图持久化到 `workbench/masks` 并写入历史以支持重试
- 第二阶段（若接真正支持 mask 的 Provider）：Provider 声明 `supportsMask` / `maskEncoding`，后端校验 base 与 mask 尺寸一致并传给 Provider，Seedream 继续保持 `supportsMask: false`
- 当前决定：用户评估后认为可能用不到，暂不做 UI 和 Provider 改动；未来需要时按上述两阶段接入

## 七、验证与测试

- 以下测试均已包含在 `npm test` 中（当前共 160 项）。

### 单元 / 接口测试

- Seedream 请求体映射：model、image、size、background、output_format、response_format、watermark
- 配置归一化和脱敏、DSH credentials 适配
- 各创作模式提示词模板与精简规则
- 角色版本快照、回滚、质量检查、锁定保护
- 角色参考生成：外观参数无参考图生成初始参考图、三视图与 3×2 表情组
- 素材提取授权保护、路径安全和上传限制
- 存储位置：默认/自定义根目录、独立素材库和输出目录、迁移与非空目标拒绝、环境变量优先级
- Batch 3：项目 / 模板备份导入冲突改名、历史 / 任务按保留天数清理、历史回收站迁移与旧分类目录警告、旧素材目录配置缓存刷新、项目 / 模板缓存刷新与损坏副本保留
- Batch 4：参考图分析缓存 / 强制刷新、批量评图队列与 Agent 摘要、自动评图不递归、损坏 warning 经 `/state` 返回、历史清理文件立即删除
- Batch 7：统一自然语言检索与复用 payload、角色版本稳定排序与设为基准、预算估算 / 确认 / 拦截 / 消费账本、agent `ask_user_question` 预算拒绝与同意、role / asset / batch 预算闸门、pending 令牌 + `budgetOverride`
- HTTP 路由：state / config / storage / maintenance / backup / test / upload / compose / file / library / roles / history
- 图片流式响应 / ETag 304 / `/file` 请求不触发凭据解析
- 历史索引、搜索/收藏过滤、软删除回收站、JSONL 压缩、后台角色 job、存储统计与清理、ZIP 备份完整性/脱敏
- 聊天工具 `hairs` / `poses` 分类、角色引用参数与 `role_library`
- 多 Provider 配置归一化/切换/HTTP 描述符；角色摘要分页与缓存；备份导入合并与配置恢复；历史重试；参考图字节估算与 requestRefs 捕获
 - P0：ZIP 解压限制（单文件/总量/谎报头部）、备份导入预校验事务性、空目标目录存储迁移、新旧路径交叉拒绝、回收站删除时间戳与跨盘删除兜底
- P1：Provider 能力/默认值/校验、聊天工具 active provider 凭据刷新、历史单次查询与孤儿 running 回收、旧角色导入标记短路、素材库摘要分页、卸载取消队列任务
- P2：提示词模板 CRUD/收藏、历史转本地素材与角色参考、`/jobs` 任务列表与取消、完整版备份导出与恢复
- M23：素材 AI 提取后台任务、透明 / 纯色背景、结果写入素材库与缺失 Key 校验
- M24：散图转文件夹、封面 / 收藏 / 使用记录 / 移动、标签 / 收藏 / 排序 / 分页 / facets、HTTP 素材管理接口
- mock HTTP 服务覆盖 `b64_json`、URL 下载、401/429/5xx、超时、取消、多张排队

### UI 验证

- 三个工作区切换
- 配置页保存后创作台控件同步
- 比例形状选择器、分辨率、张数
- 素材库工作区：分类 / 标签 / 收藏筛选、搜索排序、网格卡片、详情画廊、编辑封面 / 部件 / 分类、批量操作、拖拽导入
- 素材库 AI 提取：上传 / 选择生成结果、自动框选、透明背景、提取保存与自动选中
- 创作页快速选材：本地 / 角色 / 生成 / 在线、上传参考、管理跳转
- 角色编辑、版本对比、回滚、锁定、删除与回收站恢复
- 「填入对话」将文字和参考图写入 DSH 0.3 Lexical 输入框
- 顶栏全局搜索（Ctrl/Cmd+K）与范围筛选；搜索示例与结果分组；预算弹窗、设置页预算卡片与生成确认预算提示

### 真实冒烟

```powershell
cd E:/github/dsh-image-workbench
npm run smoke                # 只做本地校验；没有 Key 时自动 SKIP
npm run smoke -- --probe     # 真实生成一张 1K 测试图（可能计费）
```

当前环境没有提供真实 ARK Key，因此真实付费请求尚未执行；脚本已准备并只打印 Key 首尾少量字符。

## 八、关键决策与风险

1. **Seedream 5.5 不支持显式 mask 参数**
   - 「局部修改」采用原图 + 精确文字指令 + 多轮编辑
   - 像素级局部重绘需另接支持 mask 的 Provider 或单独的 inpainting 流程

2. **复杂背景素材分割**
   - 当前素材提取由生图 Provider 完成（AI 提取），浏览器端仅保留自动框选主体与框选裁切
   - 模型级复杂背景分割 / 透明抠图可按相同输出协议接入支持 mask 的 Provider

3. **Seedream 提示词长度**
   - 完整预览版和实际调用版分离，默认压缩到约 300 字内

4. **在线图库授权**
   - 仅运行时临时参考，不默认保存到本地库或导出

5. **旧插件兼容**
   - `dsh-ref-autofill` 声明 `<0.3.0`，不直接依赖旧插件；只参考其 MIT 代码逻辑和远端数据源访问方式，重新适配 DSH 0.3

6. **主题**
   - 以深色视觉风格为主，同时已完成 DSH 浅色主题适配（M19）；新增样式继续沿用 CSS 变量 + 浅色覆盖规则

7. **Mask / 局部蒙版**
   - 已评估并暂缓（详见 M20 后的方案记录）；Seedream 5.5 保持 `supportsMask: false`，局部修改继续使用原图 + 精确提示词 + 多轮编辑

8. **P0 稳定性**
   - 备份导入、存储迁移、回收站清理、跨盘删除已有回归测试保护；后续涉及这些路径的改动必须保持 `npm test` 全绿

## 九、后续可选工作

完整待办、状态与验收标准见 [`roadmap.md`](./roadmap.md)（当前基线 `0.29.0 / M44`）。摘要：

### 已部分完成，待继续

- 创作导演模式深度编排：接入 DSH Goal / Plan / Todo / Subagents / Agent Team，完成分镜 → 批量生成 → 评图 → 重跑闭环

### 未开始

- 自动后处理与归档（打标、去重、自动收藏、缩略图）
- 历史会话搜索联动
- Schedule 定时创作（低优先级）
- 单项目导入导出与项目模板

### 待验证

- 真实 Seedream 5.5 冒烟（需要用户提供 ARK Key；配置后运行 `npm run smoke -- --probe`）

### 功能向

- 外部分割 / 透明抠图 Provider（模型级复杂背景）
- 更多生图 Provider（可通过 registry 接入；支持 mask 的模型按 Mask 方案第二阶段扩展）

### 已评估暂缓

- Mask / 局部蒙版：方案已记录，当前不做（用户表示可能用不到）
