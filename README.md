# dsh-image-workbench

DeepSeek Harness 图片创作工作台插件：多模式创作、参考槽位、独立素材库与 AI 提取、独立角色库、历史记录，以及可扩展的生图 Provider（首发火山引擎方舟 Seedream 5.5）。

> 当前版本 `0.40.0`（发布里程碑 M0–M63）。详见 [阶段记录](./docs/changelog.md)。真实付费冒烟脚本已提供；当前环境没有 ARK Key 时会自动跳过。

## 文档

- [开发交接与迭代看板（0.33–0.38）](./docs/iteration-plan-0.33.md) · 接手开发先看这里，按任务 ID 查进度、代码入口和验收条件。
- [功能一览](./docs/features.md)
- [阶段记录（M2–M63 / 0.40.0 质量专项）](./docs/changelog.md)
- [开发与测试](./docs/testing.md)
- [设计预览（交互式 HTML 原型）](./docs/image-workbench-preview.html)
- [图片工作台 UI 与动效设计预览](./docs/ui-redesign-preview.html)（[截图](./docs/ui-redesign-preview.png)）
- [角色库模块设计预览](./docs/role-module-preview.html)（[截图](./docs/role-module-preview.png)）
- [创作流程设计](./docs/creation-workflow-design.md) / [线框稿](./docs/creation-workflow-wireframe.md)
- [开发计划与实现记录](./docs/implementation-plan.md)
- [后续待办与路线图](./docs/roadmap.md)
- [借鉴评估：dsh-imagegen 可吸收的优点](./docs/learn-from-dsh-imagegen.md)
- [产品优化任务清单（2026-12-22）](./docs/optimization-tasks-2026-12-22.md)
- [模型使用优化计划（2026-12-23）](./docs/model-usage-optimization-plan-2026-12-23.md)

## 功能概要

- 多模式图片创作（自由创作 / 局部修改 / 换装 / 角色出演 / 姿势复刻 / 设定图 / 风格重绘）与参考槽位。
- 供应商账号（共享 Key / Base URL / 连接参数）与模型选项（Model ID / 模型档案 / 能力与价格），统一生成队列、历史与任务持久化、生成前二次确认、预算保护与模型用量统计。
- 独立素材库（AI 提取 / 分类管理 / 批量操作）、独立角色库（参考图 + 一致性测试 + 版本快照）与项目 / 分镜 / 导演模式。
- 深度接入 DSH：聊天工具、命令、Skills、侧边栏 / 右侧栏 / 设置页、原生审批与 Goal / Plan / Todo、会话搜索与草稿同步。
- AI 辅助：提示词优化与问答、AI 评图 / A/B 对比、参考图理解、项目 AI 策划与分镜体检。

完整条目见 [功能一览](./docs/features.md)。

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

点击工作台右上角「模型设置」，先创建「供应商账号」（API Key、Base URL、超时、重试、并发只保存一次，同账号下所有模型共用），再在该账号下添加「模型」（Model ID、模型档案、能力与价格覆盖）。旧版把 Provider 配置和 Key 内嵌在每个预设里的 `config.json` 会在读取时自动迁移，同 Key 的旧预设合并为一个账号并保留原 `presetId`。

| 字段 | 默认值 | 说明 |
|---|---|---|
| API Key | 空 | 火山方舟控制台创建的 Key；DSH credentials 服务可用时写入凭据存储，否则写入本机 `config.json`；留空时优先从 DSH credentials 解析 `ARK_API_KEY`（可用 `apiKeyEnv` 指定其他变量名），否则回退到环境变量/本地配置。页面只显示来源与尾号 |
| Base URL | `https://ark.cn-beijing.volces.com/api/v3` | 可填代理网关 |
| Model ID | `doubao-seedream-5-5-261028` | 支持 `doubao-seedream-5-0-pro-260628`、`doubao-seedream-5-0-flash-260915`、`doubao-seedream-4-0-260415` 及 `ep-...` 接入点 |
| 模型档案 | 自动 | 5.5 / 5.0-pro / 5.0-flash / 4.0；自动按 Model ID 识别，`ep-...` 接入点可在下拉中显式选择 |
| 超时 | 180 秒 | 30–1800 |
| 重试 | 1 | 仅对连接阶段失败与 429 / 5xx 重试；请求超时可能已经扣费，不自动重试 |
| 并发 | 2 | 多张生成时同时请求数 |
| 默认分辨率 | 1.5K | 1K / 1.5K / 2K（4.0 为 1K / 2K / 4K）；5.5 下 1K / 1.5K 同为 ¥0.13 档，2K 为 ¥0.23 档 |
| 默认画幅 | 3:4 | 1:1 / 3:4 / 4:3 / 2:3 / 3:2 / 9:16 / 16:9 |
| 输出格式 | png | png / jpeg（4.0 固定 JPEG） |
| 背景类型 | opaque | opaque / transparent / auto；透明必须 PNG（4.0 仅 opaque） |
| 返回方式 | url | url（生成后立即下载，推荐）/ b64_json（兼容无法访问结果 URL 的代理环境） |
| 提示词上限 | 600 字 | 完整提示词超出时自动压缩；官方建议中文描述 ≤300 字（超出仅提示，不阻断） |
| 提示词压缩 | 开 | 发送精简版本，提升稳定性；分镜画面描述优先保留，项目风格压缩为短摘要，不挤占动作/服装/场景描述 |

「校验配置」只做本地校验，不调用付费接口；勾选「真实生成测试图（会调用 Seedream，会计费）」再点测试才会真实请求一次 1K 图片。

### 存储位置

- **存储位置、备份与导入**：设置页显示素材库 / 生成图片 / 工作台 / 临时文件 / 回收站占用，顶栏「维护」弹窗可导出角色库 + 素材库 + 项目 / 提示词模板 + 脱敏配置的 ZIP 备份，也可导入备份（冲突角色 / 素材 / 项目 / 模板自动改名合并，脱敏配置可恢复且不覆盖已有 API Key）；支持清理 24 小时前的临时参考图和 30 天前的回收站条目、清空回收站（两步确认），并可分别填写「历史保留天数 / 任务保留天数」清理旧历史与旧任务（默认保留收藏与运行中记录）。迁移采用「复制到临时目录 → 校验 → 切换指针 → 删除旧目录」事务式流程，失败自动回滚，原数据不会被破坏；历史回收站随 `.trash/history` 一起迁移，旧插件按分类自定义的素材目录保持原路径并在迁移结果中提示。点击「模型设置」→「存储位置」可以单独设置：

- **数据根目录**：默认 `<DSH_HOME>/image-studio`，包含配置、历史、角色库、临时文件，以及默认的素材库 / 生成图片目录
- **本地素材库目录**：留空则使用 `<数据根目录>/library`
- **生成图片目录**：留空则使用 `<数据根目录>/outputs`
- **迁移现有数据**：默认勾选；会先把当前数据复制到目标旁的临时目录并逐文件校验，全部成功后再切换指针并删除旧目录（目标目录需为空，跨盘自动处理）；任一步失败自动回滚；不勾选则直接使用新位置并保留旧数据
- 修改存储位置时，`workbench/config.json` 会随工作台数据一起迁移或用新位置已有配置；旧位置的 Provider 配置会复制到新位置，避免丢失模型设置
- 存储位置指针固定在：

```text
<DSH_HOME>/image-workbench-storage.json
```

环境变量 `DSH_IMAGE_WORKBENCH_DATA_DIR` 可覆盖数据根目录；环境变量生效时页面「存储位置」为只读，移除环境变量并重启 DSH 后可继续在页面修改。

> Agent 工具通过插件进程直接读写数据根目录，不需要提升会话沙箱权限；不要写临时脚本绕过工具直接改 `workbench/` 数据。如果希望会话工作区能直接访问图片，请在设置页把存储位置改到工作区内，或设置 `DSH_IMAGE_WORKBENCH_DATA_DIR` 指向工作区目录（不推荐作为默认方案）。

模型配置保存位置：

```text
<DSH_HOME>/image-studio/workbench/config.json
```

> API Key 解析顺序：`config.json` 本地值 → DSH credentials 服务解析的引用（默认 `ARK_API_KEY`，凭据存储与启动环境都由服务处理）→ 本地环境变量回退。DSH credentials 可用时，配置页保存的新 Key 通过 `ctx.credentials.set()` 写入凭据存储，不写入 `config.json`；清除 Key 调用 `ctx.credentials.unset()`。凭据服务不可用时回退为 `config.json`（尽量收紧为 `0600`）。不要把 `config.json` 提交到 Git 或同步到公共目录。

## 创作台说明

1. 首次自由创作可直接在中央填写画面描述。点「添加参考图」打开素材架，点「详细设置」调整画风、画幅和张数，已写的描述会保留。
2. 改图、换装或角色出演时，在完整工作台选择目标槽位，按提示上传或从素材架选图。画布上的「替换」只更新当前参考图。
3. 点「预览提示词」核对本次参数，再点「确认生成」提交。草稿的「带入对话」在输入区下方，用量统计在工作台设置中。
4. 结果出现在底部「生成结果」折叠栏（默认收起，点「展开」查看，状态会记住）；也可从顶栏「历史」在任意工作区打开全局生成历史弹窗。点「用于修改」会切到局部修改模式并把该图放入「原图」槽位。
5. 多张生成会按 Provider 单张能力拆成 N 次独立请求，受配置并发限制。

Seedream 5.5 说明：

- 单次请求只出 1 张图；张数 > 1 由本插件排队请求 N 次，每次都会重复携带参考图。
- 参考图最多 10 张，单张 ≤ 30MB。
- 画幅通过提示词中的 `【画幅：x:y】` 控制；分辨率使用 `1K / 1.5K / 2K` 档位。
- 不支持显式 mask 参数；「局部修改」通过原图 + 明确的修改指令实现，像素级局部重绘需要后续接入支持 mask 的 Provider。
- 透明背景使用 `background: transparent` + `output_format: png`（Seedream 5.5 原生 RGBA）。
- 计费估算使用官方静态价格：输入参考图 ¥0.05/张 + 输出按单图像素档位（≤2.61M ¥0.13；2.61–4.63M ¥0.23；4.63–8.30M ¥0.52）；手动填写「单张价格」则按人工总价覆盖。
- 连续编辑（带来源历史）默认使用不透明背景以提高多轮一致性；显式选择透明背景时保留并给出提示。
- 素材提取支持「图层拆分」（Seedream 5.5，`max_images` 默认 3、可选 2–6，按实际返回图层计费）与「重绘生成」两种方式；图层拆分不会传 `background`。
- 局部修改原图槽位支持「标注区域」：在浏览器里框选修改区域，生成带标注的原图后再发送，并在提示词中固定加入“只修改图中标注区域”。
- 模型预设可按 Model ID 自动识别档案：Seedream 5.5（输入 ¥0.05/张、像素档位计价、图层拆分）、Seedream 5.0-pro（参考图首张免费、之后 ¥0.02/张，输出 ¥0.30/¥0.60 像素档位）、Seedream 5.0-flash（输入免费、输出 ¥0.12/张）与 Seedream 4.0（最多 14 张参考图、1K/2K/4K、输出 ¥0.20/张）；`ep-...` 接入点可在「模型档案」下拉中显式指定。4.0 的组图/流式输出暂未接入。
- 用量账本记录输入图数、输出 Token、实际尺寸、返回方式、请求 ID、耗时与实际成本，并在「模型用量」汇总展示。

## 数据目录

兼容旧 `dsh-image-studio` 数据：

```text
<DSH_HOME>/image-studio/
  library/                    本地素材库（兼容旧数据；支持读取、保存、编辑、删除）
  outputs/YYYY-MM/            生成结果（与旧插件共用，按 id 命名不冲突）
  .trash/library/             素材删除回收站
  .trash/history/             历史删除回收站（图片移入此处）
  workbench/
    config.json               本插件配置（仅在没有 DSH credentials 服务时保存 API Key）
    history.jsonl             本插件历史
    roles/<roleId>/           角色库：role.json、refs/、versions/
    .trash/roles/             角色删除回收站
    tmp/                      上传的临时参考图（启动时及每小时清理超过 24 小时的文件）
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
npm test                  # node:test，含 mock Ark HTTP 服务（当前 382 项）

npm run test:browser      # 真实 Edge/Chrome headless + CDP 启动/交互烟测（无浏览器时 SKIP）
npm run bench:browser     # Edge/Chrome headless 浏览器渲染基线（无浏览器时 SKIP）

npm run build:client      # 由 src/client 重新打包 lib/client.js + .map
npm run check             # node --check lib/client.js + 校验产物与 src/client 一致
```

`test:browser` 不纳入默认 `npm test`：它在本机 Edge/Chrome 中真实加载 `lib/client.js`，验证模块装载、导出形状、`apply(ctx)` 注册、样式/监听/定时器清理、1200px/700px 响应式导航契约，并在真实 DOM 中挂载确认弹窗 / 历史弹窗 / 紧凑结果卡 / 槽位网格，模拟点击、勾选、展开版本链、Escape 与移除槽位；找不到浏览器时输出 SKIP 并退出 0，可用 `BROWSER_BIN` 指定浏览器路径。

测试覆盖范围、各批次回归点与验证说明见 [开发与测试](./docs/testing.md)；历史里程碑见 [阶段记录](./docs/changelog.md)。

## 致谢与授权

- 项目代码采用 MIT License。
- 本地素材库目录格式兼容 `dsh-image-studio`（MIT）。
- 在线参考图库方案参考 `dsh-ref-autofill` / `anhao/ai-pose-gallery-zh`：部分图库仅允许运行时参考，禁止二次分发；本仓库不会打包或转存这些图片。
