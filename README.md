# dsh-image-workbench

DeepSeek Harness 图片创作工作台插件：多模式创作、参考槽位、本地素材库只读接入、历史记录，以及可扩展的生图 Provider（首发火山引擎方舟 Seedream 5.5）。

> 当前版本 `0.6.0`：完成 M0–M6 基础版（插件骨架、Seedream 5.5 接入、模型配置、创作台 UI、本地素材库、上传参考图、任务队列、历史记录、聊天工具、在线参考图库、填入 DSH 对话框、素材创作手动框选裁切、独立角色库与版本回滚、角色三视图生成、一致性测试与评分、旧人物素材导入、环境变量 API Key 回退、角色删除确认流程）。自动分割抠图、DSH credentials 正式集成与正式打包发布将在后续迭代完善。

## 功能

- **创作台面板**：DSH 侧边栏「图片工作台」+ `main` 面板
- **7 个创作模式**：自由创作、局部修改、换装、角色出演、姿势复刻、设定图、风格重绘
- **参考槽位**：原图 / 角色 / 服饰 / 姿势 / 场景 / 道具 / 补充；必填校验；最多 10 张参考图
- **素材创作工作区**：上传图片或选择生成结果作为源图，在图上拖拽框选多个区域，按服饰套装 / 服饰单品 / 发型 / 姿势 / 场景 / 道具提取保存；支持直接保存原图；服饰套装可把多个框合成一个素材条目（`entry.json` 包含 `pieces` 与框坐标）
- **独立角色库**：角色列表搜索 / 状态筛选 / 收藏；外观锚点与人设编辑（脸型、发型、眼睛、体型、标志特征、固定约束、负面约束、默认服饰、发型变体、情境穿搭）；参考图上传 / 标签 / 主参考 / 移除；质量检查清单；真实版本快照与回滚；删除角色（两步确认，移入 `workbench/.trash` 可恢复）；「用于创作」把角色连同外观锚点带入角色出演模式
- **角色工具**：用角色参考图生成三视图并加入参考图库（会调用 Seedream 计费）；一致性测试生成 2 张不同场景测试图，人工核对后填写分数并标记通过 / 未通过；支持把旧 `library/characters` 人物素材一键导入为角色草稿（只导入一次）
- **本地素材库**：兼容读取 `~/.dsh/image-studio/library/{characters,outfits,scenes,props}`，并支持新分类 `hairs`（发型）/ `poses`（姿势）；点击素材即可加入当前槽位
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
| API Key | 空 | 火山方舟控制台创建的 Key；保存在 Host 本机配置中，页面只显示尾号；留空时会读取环境变量 `ARK_API_KEY`（可用 `apiKeyEnv` 指定其他变量名，留空字符串可关闭） |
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

配置保存位置：

```text
<DSH_HOME>/image-studio/workbench/config.json
```

> API Key 优先使用 `config.json` 中保存的值；如果没有保存，则读取 `ARK_API_KEY` 环境变量（可由 `apiKeyEnv` 改名）。环境变量方式不会写入配置文件或返回给页面。后续会优先接入 DSH credentials 服务。不要把 `config.json` 提交到 Git 或同步到公共目录。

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
  library/                    旧插件本地素材库（只读扫描）
  outputs/YYYY-MM/            生成结果（与旧插件共用，按 id 命名不冲突）
  workbench/
    config.json               本插件配置与 API Key
    history.jsonl             本插件历史
    tmp/                      上传的临时参考图（超过 24 小时会在启动时清理）
```

可用环境变量 `DSH_HOME` 覆盖 `~/.dsh`。

## 开发与测试

```powershell
cd E:/github/dsh-image-workbench
npm test                  # node:test，含 mock Ark HTTP 服务
npm run check             # node --check lib/client.js
```

单元/集成测试覆盖：

- 配置归一化、Key 掩码与保留、环境变量 Key 回退、透明背景 PNG 约束
- 模式必填槽位、参考图上限、完整/精简提示词
- Seedream 5.5 请求体、单图/多图字段、401/429、URL 下载、取消
- 完整生成任务、并发/多张、历史与输出落盘、上传参考图、环境变量 Key 请求头
- HTTP state/config/test/upload/compose/file 路由

## 后续路线

- 已完成 M2：在线参考图库、DSH 0.3 对话输入框填充（Lexical contenteditable + 隐藏 file input + drop/paste 兜底）
- 已完成 M3 基础版：素材创作工作区（手动框选裁切、多区域服饰套装、保存原图、写入本地素材库）；自动识别 / 分割抠图 Provider 待接入
- 已完成 M4 基础版：独立角色库（角色 CRUD、参考图/主参考、质量检查、版本快照与真实回滚、用于创作）
- 已完成 M5 基础版：角色三视图生成、一致性测试（2 张不同场景测试图 + 人工评分）、旧人物素材导入
- 已完成 M6 基础版：环境变量 API Key 回退（`ARK_API_KEY` / 自定义 `apiKeyEnv`）、角色库删除两步确认与回收站
- 待后续：自动分割 / 透明抠图 Provider、更多 Provider（支持 mask 的局部重绘 / 其他模型）、DSH credentials 正式集成、主题适配与正式打包发布

## 致谢与授权

- 项目代码采用 MIT License。
- 本地素材库目录格式兼容 `dsh-image-studio`（MIT）。
- 在线参考图库方案（后续版本接入）参考 `dsh-ref-autofill` / `anhao/ai-pose-gallery-zh`：部分图库仅允许运行时参考，禁止二次分发；本仓库不会打包或转存这些图片。
