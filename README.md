# dsh-image-workbench

DeepSeek Harness 图片创作工作台插件：多模式创作、参考槽位、素材创作与提取、独立角色库、历史记录，以及可扩展的生图 Provider（首发火山引擎方舟 Seedream 5.5）。

> 当前版本 `0.11.0`：完成 M0–M11 基础版（插件骨架、Seedream 5.5 接入、模型配置、创作台 UI、本地素材库、上传参考图、任务队列、历史记录、聊天工具、在线参考图库、填入 DSH 对话框、素材创作手动框选 + 自动框选主体 + Canvas 透明抠图、素材编辑/删除、独立角色库与版本回滚/对比、角色三视图生成、一致性测试与评分、旧人物素材导入、角色锁定保护、回收站恢复、默认服饰关联素材、DSH credentials 服务集成、API Key 环境变量回退、历史分页、配置画幅形状选择器、可配置存储位置与迁移、简化角色创建与参数造图/表情组生成、创建角色时上传参考图并基于参考图生成）。真实付费冒烟脚本已提供；当前环境没有 ARK Key 时会自动跳过。

## 文档

- [设计预览（交互式 HTML 原型）](./docs/image-workbench-preview.html)
- [开发计划与实现记录](./docs/implementation-plan.md)

## 功能

- **创作台面板**：DSH 侧边栏「图片工作台」+ `main` 面板
- **7 个创作模式**：自由创作、局部修改、换装、角色出演、姿势复刻、设定图、风格重绘
- **参考槽位**：原图 / 角色 / 服饰 / 姿势 / 场景 / 道具 / 补充；必填校验；最多 10 张参考图
- **素材创作工作区**：上传图片或选择生成结果作为源图；支持拖拽框选多个区域或「自动框选主体」；「自动去除纯色背景」在浏览器 Canvas 内做连通填充并输出透明 PNG（可调容差，复杂背景自动保留裁切原图）；按服饰套装 / 服饰单品 / 发型 / 姿势 / 场景 / 道具提取保存；支持直接保存原图；服饰套装可把多个框合成一个素材条目（`entry.json` 包含 `pieces`、框坐标与 `cutout` 标记）
- **素材管理**：本地素材库支持编辑名称 / 标签 / 描述，两步确认删除（移入 `image-studio/.trash/library/`）
- **独立角色库**：左侧角色列表 + 右侧单一「角色详情」面板；常用操作只保留名称、外观描述、参考图（上传 / 主参考 / 移除）、生成参考图 / 三视图 / 表情组、「用于创作」和保存；状态、标签、外观锚点、默认服饰、一致性测试、版本对比回滚、删除收进可折叠「更多设置」。已锁定角色拒绝编辑 / 参考图变更 / 生成 / 回滚，需先解锁；删除角色（两步确认，移入 `workbench/.trash`，可在左侧「回收站」恢复）
- **角色创建与参考图**：新建角色时可直接上传最多 6 张参考图（支持主参考切换、标签、移除），创建时选择生成初始参考图 / 三视图 / 表情组；上传参考图后默认生成三视图并自动带入参考图，不上传则按文字外观描述生成。参考图会随角色创建一起保存，生成结果自动加入参考图并产生版本快照
- **角色工具**：支持创建后按角色设定生成初始参考图 / 三视图 / 表情组（没有参考图时也能用文字参数造图；有参考图时会自动带入保持一致性）；一致性测试生成 2 张不同场景测试图，人工核对后填写分数并标记通过 / 未通过；支持把旧 `library/characters` 人物素材一键导入为角色草稿（只导入一次）
- **本地素材库**：兼容读取旧 `~/.dsh/image-studio/library/{characters,outfits,scenes,props}`，并支持新分类 `hairs`（发型）/ `poses`（姿势），支持保存、编辑与删除；点击素材即可加入当前槽位
- **在线参考图库**：运行时从 `anhao/ai-pose-gallery-zh` 公开 CDN 加载人像 / 服装 / 姿势库，支持搜索、安全过滤、懒加载缩略图；选中后下载为临时参考图（不保存到本地素材库、不导出）
- **上传参考图**：PNG / JPEG / WebP / GIF，单张 ≤ 30MB，写入临时目录，不自动污染正式素材库
- **填入对话**：在「提示词与生成」或生成结果卡片点击「填入对话」，自动切到对话面板，把提示词与参考图 / 结果图写入 DSH 0.3 Lexical 输入框（隐藏 file input + drop/paste 兜底，失败时提示手动拖入）
- **生成参数**：画幅（形状选择器）、分辨率（1K / 1.5K / 2K）、张数（1–4，拆成独立请求）、透明背景（PNG RGBA）
- **提示词引擎**：完整提示词预览 + 自动压缩的精简提示词（默认 300 字内发送）
- **Seedream 5.5 Provider**
  - `POST {baseUrl}/images/generations`
  - `b64_json` 优先；`url` 结果自动下载
  - 401/402/403/404/429/5xx 中文错误映射
  - 429 / 5xx 可配置重试；并发队列；取消任务
  - 透明背景必须 PNG 校验
- **历史记录**：结果保存到 `~/.dsh/image-studio/outputs/YYYY-MM/<id>.png`，支持「用于修改」把结果放回原图槽位
- **聊天工具**：`image_generate`（支持 `mode / aspect / resolution / style / references / extra_images`）+ `image_library`；聊天里注册 `image_generate` 出图卡片

## 安装

要求：DSH `0.3.0-rc.3` 或兼容的 `0.3.x`，Node `>= 22`。

```powershell
# 本地开发安装（推荐先用 link 方式）
dsh plugin --profile desktop add link:E:/github/dsh-image-workbench

# 或在 GitHub 发布后
dsh plugin --profile desktop add github:bigpangci/dsh-image-workbench
```

安装后重启 DSH 桌面版，在侧边栏打开「图片工作台」。如果本机同时启用了旧插件 `dsh-ref-autofill`，建议先在 profile 中停用它，避免聊天输入框适配冲突；旧 `dsh-image-studio` 不需要启用。

## 配置模型

点击工作台右上角「模型与接口」，填写：

| 字段 | 默认值 | 说明 |
|---|---|---|
| API Key | 空 | 火山方舟控制台创建的 Key；DSH credentials 服务可用时写入凭据存储，否则写入本机 `config.json`；留空时优先从 DSH credentials 解析 `ARK_API_KEY`（可用 `apiKeyEnv` 指定其他变量名），否则回退到环境变量/本地配置。页面只显示来源与尾号 |
| Base URL | `https://ark.cn-beijing.volces.com/api/v3` | 可填代理网关 |
| Model ID | `doubao-seedream-5-5-261028` | 也支持 `ep-...` 推理接入点 |
| 超时 | 180 秒 | 30–1800 |
| 重试 | 1 | 仅对 429 / 5xx 等错误重试；超时可能已经扣费 |
| 并发 | 2 | 多张生成时同时请求数 |
| 默认分辨率 | 1K | 1K / 1.5K / 2K |
| 默认画幅 | 3:4 | 1:1 / 3:4 / 4:3 / 2:3 / 3:2 / 9:16 / 16:9 |
| 输出格式 | png | png / jpeg |
| 背景类型 | opaque | opaque / transparent / auto；透明必须 PNG |
| 提示词上限 | 300 字 | 完整提示词超出时自动压缩 |
| 提示词压缩 | 开 | 发送精简版本，提升稳定性 |

「校验配置」只做本地校验，不调用付费接口；勾选「真实生成测试图（会调用 Seedream，会计费）」再点测试才会真实请求一次 1K 图片。

### 存储位置

点击「模型与接口」→「存储位置」可以单独设置：

- **数据根目录**：默认 `<DSH_HOME>/image-studio`，包含配置、历史、角色库、临时文件，以及默认的素材库 / 生成图片目录
- **本地素材库目录**：留空则使用 `<数据根目录>/library`
- **生成图片目录**：留空则使用 `<数据根目录>/outputs`
- **迁移现有数据**：默认勾选；会把当前数据移动到新位置（目标目录需为空，跨盘自动复制后删除源）；不勾选则直接使用新位置并保留旧数据
- 修改存储位置时，`workbench/config.json` 会随工作台数据一起迁移或用新位置已有配置；旧位置的 Provider 配置会复制到新位置，避免丢失模型设置
- 存储位置指针固定在：

```text
<DSH_HOME>/image-workbench-storage.json
```

环境变量 `DSH_IMAGE_WORKBENCH_DATA_DIR` 可覆盖数据根目录；环境变量生效时页面「存储位置」为只读，移除环境变量并重启 DSH 后可继续在页面修改。

模型配置保存位置：

```text
<DSH_HOME>/image-studio/workbench/config.json
```

> API Key 解析顺序：`config.json` 本地值 → DSH credentials 服务解析的引用（默认 `ARK_API_KEY`，凭据存储与启动环境都由服务处理）→ 本地环境变量回退。DSH credentials 可用时，配置页保存的新 Key 通过 `ctx.credentials.set()` 写入凭据存储，不写入 `config.json`；清除 Key 调用 `ctx.credentials.unset()`。凭据服务不可用时回退为 `config.json`（尽量收紧为 `0600`）。不要把 `config.json` 提交到 Git 或同步到公共目录。

## 创作台说明

1. 选择上方创作模式（自由 / 局部修改 / 换装 / 角色出演 / 姿势复刻 / 设定图 / 风格重绘）。
2. 在中间点击目标参考槽位（高亮边框），再从左侧本地素材库点击素材，或点「上传」加入图片。
3. 在右侧填写提示词、选择画幅、分辨率和张数，点击生成。
4. 结果出现在底部历史区；点「用于修改」会切到局部修改模式并把该图放入「原图」槽位。
5. 多张生成会按 Provider 单张能力拆成 N 次独立请求，受配置并发限制。

Seedream 5.5 说明：

- 单次请求只出 1 张图；张数 > 1 由本插件排队请求 N 次。
- 参考图最多 10 张，单张 ≤ 30MB。
- 画幅通过提示词中的 `【画幅：x:y】` 控制；分辨率使用 `1K / 1.5K / 2K` 档位。
- 不支持显式 mask 参数；「局部修改」通过原图 + 明确的修改指令实现，像素级局部重绘需要后续接入支持 mask 的 Provider。
- 透明背景使用 `background: transparent` + `output_format: png`（Seedream 5.5 原生 RGBA）。

## 数据目录

兼容旧 `dsh-image-studio` 数据：

```text
<DSH_HOME>/image-studio/
  library/                    本地素材库（兼容旧数据；支持读取、保存、编辑、删除）
  outputs/YYYY-MM/            生成结果（与旧插件共用，按 id 命名不冲突）
  .trash/library/             素材删除回收站
  workbench/
    config.json               本插件配置（仅在没有 DSH credentials 服务时保存 API Key）
    history.jsonl             本插件历史
    roles/<roleId>/           角色库：role.json、refs/、versions/
    .trash/roles/             角色删除回收站
    tmp/                      上传的临时参考图（超过 24 小时会在启动时清理）
```

存储位置指针位于 `<DSH_HOME>/image-workbench-storage.json`；上面的 `image-studio` 是默认位置，可在设置页改到其他绝对路径，素材库和生成图片目录也可以分别指向不同目录。

可用环境变量 `DSH_HOME` 覆盖 `~/.dsh`，`DSH_IMAGE_WORKBENCH_DATA_DIR` 覆盖图片工作台数据根目录。

## 真实冒烟

```powershell
cd E:/github/dsh-image-workbench
npm run smoke                # 只做本地校验；没有 Key 时自动 SKIP
npm run smoke -- --probe     # 真实生成一张 1K 测试图（可能计费）
```

脚本会读取 `workbench/config.json` 或 `ARK_API_KEY`，只打印 Key 首尾少量字符，不会输出完整 Key。当前环境未提供 ARK Key，因此只完成了 mock 链路与脚本验证，尚未发起真实付费请求。

## 开发与测试

```powershell
cd E:/github/dsh-image-workbench
npm test                  # node:test，含 mock Ark HTTP 服务
npm run check             # node --check lib/client.js
```

单元/集成测试覆盖：

- 配置归一化、Key 掩码与保留、环境变量 Key 回退、DSH credentials 适配（resolve/set/unset/请求头）、透明背景 PNG 约束
- 模式必填槽位、参考图上限、完整/精简提示词
- Seedream 5.5 请求体、单图/多图字段、401/429、URL 下载、取消
- 完整生成任务、并发/多张、历史与输出落盘与分页、上传参考图、环境变量 Key 请求头、素材编辑/删除、角色锁定/回收站/版本读取
- 角色参考生成：无参考图按外观参数生成初始参考图、带参考图生成三视图与表情组、锁定角色拒绝生成
- 存储位置设置：自定义根目录、独立素材库/生成图片目录、迁移、非空目标保护、环境变量优先级与路径校验
- HTTP state/config/test/upload/compose/file 路由

## 阶段记录

- M2：在线参考图库、DSH 0.3 对话输入框填充（Lexical contenteditable + 隐藏 file input + drop/paste 兜底）
- M3 基础版：素材创作工作区（手动框选裁切、多区域服饰套装、保存原图、写入本地素材库）；M7 已补内置 Canvas 自动框选主体与纯色背景透明抠图，外部分割 Provider 可按相同输出协议扩展
- M4 基础版：独立角色库（角色 CRUD、参考图/主参考、质量检查、版本快照与真实回滚、用于创作）
- M5 基础版：角色三视图生成、一致性测试（2 张不同场景测试图 + 人工评分）、旧人物素材导入
- M6 基础版：环境变量 API Key 回退（`ARK_API_KEY` / 自定义 `apiKeyEnv`）、角色库删除两步确认与回收站
- M7：DSH credentials 服务集成、Canvas 自动框选/透明抠图、素材编辑与删除、角色锁定保护、回收站恢复 UI、版本对比、默认服饰关联、历史分页、配置画幅形状选择器、真实 Seedream 冒烟脚本
- M7.1：清理未使用导出/图标/路由别名与旧文档描述，统一样式与数据目录说明；将前期交互预览与开发计划归档到 `docs/`
- M8：设置页新增「存储位置」，支持自定义数据根目录、独立本地素材库目录和生成图片目录，支持迁移现有数据与存储位置指针/环境变量覆盖
- M9：角色创建简化（名称 + 外观描述 + 折叠高级设定）；支持按文字参数生成初始参考图、三视图和 3×2 表情组，生成结果自动加入参考图并产生版本快照
- M10：角色创建时支持上传参考图（最多 6 张、主参考/标签/移除），创建时可选择生成初始参考图 / 三视图 / 表情组；创建接口支持随角色写入初始参考图，生成时自动带入参考图
- M11：角色库界面精简为两栏（角色列表 + 单一详情面板）；移除重复的只读中心栏、质量检查清单、状态筛选复杂项，把一致性、版本、锚点、默认服饰和删除收进「更多设置」
- 待执行：真实付费冒烟（本机未提供 ARK Key 时 `npm run smoke` 自动跳过；配置 Key 后运行 `npm run smoke -- --probe`）；更多生图 Provider（如支持 mask 的模型）与浅色主题视觉适配可按需继续扩展

## 致谢与授权

- 项目代码采用 MIT License。
- 本地素材库目录格式兼容 `dsh-image-studio`（MIT）。
- 在线参考图库方案参考 `dsh-ref-autofill` / `anhao/ai-pose-gallery-zh`：部分图库仅允许运行时参考，禁止二次分发；本仓库不会打包或转存这些图片。
