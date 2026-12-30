# 生图模型高效使用优化 Plan（2026-12-23）

> **历史资料**。以下计划、状态与示例仅反映当时的设计。当前实现见[功能清单](../features.md)和源码，后续提案见[路线图](../roadmap.md)。

> **状态**：Batch 1–4 已于 2026-12-23 实施（图层拆分、交互标注、5.5/5.0-flash 模型档案、用量可观测性）；P2-3 4.0 组图 / 流式输出仍作为独立里程碑记录
> **目的**：把当前接入的 Seedream 5.5 从“功能可用”推进到“能力和成本都被高效利用”。
> **基线**：版本 `0.32.0`，本地工作区（含已有未提交改动）；实施前先确认基线，不要覆盖现有改动。
> **调研依据**：代码审计 + 本机 3 条真实生图记录 + 火山方舟官方文档（下方链接）。
> **约束**：本计划只列可执行改动；涉及付费真实调用的验证必须先得到用户明确同意。

官方依据：

- [图片生成 API](https://ark.volcengine.com/region:cn-beijing/docs/image-generation-api)
- [Doubao-Seedream-5.5 教程](https://ark.volcengine.com/region:cn-beijing/docs/seedream-5-5)
- [模型定价](https://ark.volcengine.com/region:cn-beijing/docs/model-pricing)
- [Seedream 4.0 / 5.0 提示词指南](https://ark.volcengine.com/region:cn-beijing/docs/seedream-4-0-5-0-prompt-guide)

---

## 0. 调研结论摘要

当前基础链路（鉴权、队列、重试、下载补偿、确认令牌、历史血脉）是成熟的，但“高效使用”有 4 个核心缺口：

1. **计费模型不完整**：5.5 输入参考图 **¥0.05/张**，输出按单图像素档位计价（≤2.61M ¥0.13；2.61–4.63M ¥0.23；4.63–8.30M ¥0.52）。当前 `lib/budget.js:114-186` 只做 `pricePerImage × 张数`，参考图费用和像素档位都没算；本地 3 条真实生成 `costKnown:false`、`cost:null`。
2. **多参考图 × 多张生成最贵**：5.5 单请求只出 1 张，`count=4` 会发 4 次请求且每次重复携带全部参考图。10 张参考图 + 2K + 4 张按官方价约 **¥2.92**，其中输入图 **¥2.00**；当前预算模型只按输出张数估算。
3. **5.5 特色能力未利用**：图层拆分（底图 + 最多 99 个透明图层、bbox、OCR）和交互编辑（框选 / 箭头 / 涂鸦）都没接入；素材提取仍靠“重新生成一张干净素材”。
4. **默认参数与返回方式不是最优**：
   - 1K 与 1.5K 官方同价 ¥0.13，但默认 1K 少拿约 2.4× 像素（`lib/config.js:29-37`）。
   - `responseFormat` 是死配置：`lib/config.js:335` 强制写成 `b64_json`，`lib/providers/ark-seedream.js:207` 也硬编码 `b64_json`；2K PNG 实测 5.7–6.1MB/张，base64 后 JSON 约 7.6–8.1MB。
   - 提示词默认上限 600（本地配置 1000），官方建议中文 ≤300 字；压缩触发后只保留参考图槽位标签，丢掉身份/风格指向（`lib/prompt.js:181-188, 289-295`）。
   - 网络超时会自动重试付费生成请求（`ark-seedream.js:288-292`），存在重复计费风险。

### 官方计费基准（2026-12-23 查阅）

| 模型 | 输入图 | 输出图 |
|---|---|---|
| Seedream 5.5 | ¥0.05/张 | P ≤ 2.61M：¥0.13；2.61M < P ≤ 4.63M：¥0.23；4.63M < P ≤ 8.30M：¥0.52 |
| Seedream 5.0-flash | 免费 | ¥0.12/张 |
| Seedream 5.0-pro | 首张免费，第 2 张起 ¥0.02 | 单图：P ≤ 2.61M ¥0.30，P > 2.61M ¥0.60；图层拆分：¥0.15 / ¥0.30 |
| Seedream 4.0 | 免费 | ¥0.20/张 |

### 本机真实数据

`E:\dsh-data\iwb\workbench` 当前仅保留 3 条真实生图：

- 模型 `doubao-seedream-5-5-261028`，2K、3:4、PNG、无参考图
- 输出 1776×2368（4.205M 像素），API `output_tokens: 16428`，耗时 18.6–25.5s
- 文件大小 5.66–6.11MB/张；历史 `costKnown:false`、`cost:null`
- 官方单价折算约 ¥0.23/张，3 张约 ¥0.69（非实际账单）
- `apiPrompt` 长度 299 / 329 / 574 字：2 条超过官方中文 300 字建议，均未触发压缩

> 样本量小，主要结论以代码 + 官方文档为准；真实数据用于确认尺寸、体积、耗时和成本记录缺口。

---

## 1. 范围与非目标

### 本计划覆盖

- 准确计费估算、预算拦截、真实成本回写与用量可观测
- 默认分辨率、返回格式、重试策略修正
- 提示词建议长度、压缩保留参考图描述、多轮编辑背景默认
- Seedream 5.5 图层拆分与交互编辑的接入评估和实现
- 模型感知的能力 / 定价映射（支持 5.0-flash 草稿预设等）

### 非目标（至少首批不做）

- 不引入新的生图 Provider 家族（如 Flux / Midjourney / 其他厂商）或第二套模型 Key
- 不改变“付费生图必须先确认”的两条路径（HTTP 与 Agent）和确认令牌语义
- 不实现显式像素 mask 局部重绘；交互编辑按 5.5 官方标注方式实现，不伪装成 mask
- 不做自动模型切换（不静默把 5.5 换成 5.0-flash）；由用户通过预设显式选择
- 不实现 4.0 组图 / 流式输出（单独里程碑，见 5.3）
- 不引入运行时依赖、不引入 TypeScript、不改宿主 `@deepseek-ai/*` 依赖边界

---

## 2. 待确认决策

以下决策会影响行为或成本，先确认再开工；括号内为推荐默认值。

| 编号 | 决策 | 推荐 | 影响 |
|---|---|---|---|
| D1 | 新配置默认分辨率 | **1.5K**（与 1K 同档 ¥0.13，像素约 2.4×） | 只影响新建/无配置；已有 config 的 1K 保持不变 |
| D2 | 新配置默认 `responseFormat` | **`url`**（官方默认；下载失败已有重试；24h 有效） | 已有 config 中的 `b64_json` 保持不变；设置页可切回 |
| D3 | 手动 `pricePerImage` 语义 | **保留为人工总价覆盖**（>0 时沿用 `单张价 × 张数`，不再叠加官方输入图费）；填 0 时使用 Provider 官方静态计费 | 避免与已有手动配置重复计费；5.5 默认 0 自动获得准确估算 |
| D4 | 请求超时是否自动重试 | **不自动重试**（超时可能服务端已生成并计费；仅重试连接阶段失败和 429/5xx） | 减少重复扣费；极端网络下需用户手动重新发起 |
| D5 | 图层拆分接入方式 | 先做 5.5，`max_images` 默认 **3**（可选 2–6），不照搬官方默认 30 | 默认 30 会预扣 30 IPM 且可能生成大量付费图层 |
| D6 | 5.5 交互编辑实现 | 先做一次只读文档/小探针确认“标注图”还是 `<bbox>`，再排 UI | 决定前端是画布标注还是纯 prompt；未确认前不写大 UI |
| D7 | 模型档案范围 | 首批只做 5.5 + 5.0-flash 档案；5.0-pro / 4.0 后续按需补 | 控制 `config/http/client` 能力联动范围 |
| D8 | 素材图层结果入库方式 | 一条提取任务对应一个素材条目，`images/pieces` 保存各图层 | 复用现有素材库多图结构；如要“每图层单独一条”再确认 |

---

## 3. 分阶段任务

### 批次 1（P0，建议首批实施）

#### P0-1：Provider 静态计费 + 参考图费用 + 精确成本回写

**优先级**：P0 ｜ **规模**：中 ｜ **依赖**：无 ｜ **风险**：中（涉及预算与历史成本字段）

**目标**：预览、确认弹窗、预算拦截、历史与用量账本都按真实官方计费口径计算；多参考图 × 多张不再漏算。

**改动点**

1. **`lib/providers/ark-seedream.js`**：导出静态 `pricing` 描述（不放 API Key，不参与请求体）：
   ```js
   export const pricing = {
     currency: 'CNY',
     inputPerImage: 0.05,
     outputByPixels: [
       { maxPixels: 2_610_000, price: 0.13 },
       { maxPixels: 4_630_000, price: 0.23 },
       { maxPixels: 8_300_000, price: 0.52 },
     ],
     // 官方标准尺寸表（宽×高），用于从 resolution + aspect 推导像素
     pixelTable: {
       '1K': { '1:1': [1024, 1024], /* ... 7 种画幅 */ },
       '1.5K': { /* ... */ },
       '2K': { /* ... */ },
     },
     updatedAt: '2026-12-23',
     source: 'https://ark.volcengine.com/region:cn-beijing/docs/model-pricing',
   }
   ```
   - 按官方表填入全部 7 种画幅的 1K / 1.5K / 2K 宽高；未知组合返回 `null`（不可估算，不要猜）。
   - 同时导出 `estimateOutputPixels(resolution, aspect)` 与 `priceForOutput({ resolution, aspect, width, height })`，供 `budget.js` 与引擎复用。
   - 在 `providerDescriptor`（`lib/http.js:322-325`）和 `listProviders`（`lib/providers/registry.js:20-29`）中透出 `pricing` 的只读描述（只含价格/单位，不含 Key）。

2. **`lib/budget.js:114-186`**：
   - `priceOf(plan)` 改为返回完整计费上下文：
     - `providerCfg.pricePerImage > 0`：人工覆盖模式，沿用 `unitPrice × count`，不叠加输入图费（D3）。
     - 否则若 `provider.pricing` 存在：按像素档位取输出单价，并计算输入图费。
   - `estimateImageCost(plan)` / `estimatePlanCost(plan)`：
     - `refsPerRequest = plan.providerRefs?.length ?? plan.refs?.length ?? 0`
     - `maxPerRequest = plan.provider?.capabilities?.maxImagesPerRequest || 1`
     - `requests = Math.ceil(count / maxPerRequest)`（当前 5.5 恒为 `count`）
     - `outputUnit = priceForOutput(...)`
     - `amount = requests × (refsPerRequest × inputPerImage + outputUnit)`
     - 返回兼容旧字段，并新增明细：
       ```js
       {
         known, amount, currency, count,
         unitPrice,            // 保持旧消费方可用：输出单价
         mode: 'manual' | 'provider',
         inputImages, inputUnitPrice, inputAmount,
         outputUnitPrice, outputAmount, requests,
       }
       ```
     - 如果 `pixelTable` 缺对应组合或 provider 没有 `pricing` 且手动价为 0：保持 `known:false`（不要用 0 冒充已知）。
   - `pricingStatus()` 返回 `configured`、`pricing` 摘要（输入单价 + 像素档位）与 `preset` 信息，供 `BudgetModal` 显示。
   - `estimatePlanCost` 是预览/确认的唯一成本入口；`index.js` 与 `/budget` 的现有字段不破坏。

3. **`lib/engine.js:545-546, 592-632`**：
   - 生成前保留 `estimate` 用于预算闸门。
   - 生成成功后，用实际返回的 `readImageSize` 宽高和实际参考图数重算真实成本（`provider.priceForOutput` 按实际像素档位），写回：
     - 历史 `done`：`cost`、`costCurrency`、`costKnown`、`unitPrice`；
     - `recordUsage` / `recordSpend`：实际金额；记录 `usage` 来自 API 的 `input_images`、`generated_images`、`output_tokens`（如有）。
   - 若实际宽高缺失，回退到生成前估算，并在记录中标记 `costEstimated:true`。

4. **`lib/http.js` / `lib/index.js` / `lib/creative-brief.js`**：预览/确认/上下文中的成本对象携带新明细；确认弹窗/Agent 文案展示拆分（输出 + 输入参考图 × 请求数）。确认令牌仍绑定原参数；成本变化校验沿用现有 `assertPlanMatches`，不新增绕过路径。

5. **客户端（`BudgetModal.js`、`config-model.js`、`ImageWorkbenchSettings.js`）**：
   - 预算/设置页显示当前价格口径：`输入图 ¥0.05/张；输出按像素档位 ¥0.13 / ¥0.23 / ¥0.52`。
   - `pricePerImage` 提示改为：填 0 使用官方静态计费（含参考图费用）；填 >0 使用人工总价覆盖。
   - 预览确认块展示：`输出 ¥x + 参考图 N 张 × ¥0.05 × M 次请求`。

**验收标准**

- 5.5、`pricePerImage=0`：10 张参考图 + 2K 3:4 + count=4 预览显示约 **¥2.92**（输出 4×0.23 + 输入 4×10×0.05）；1.5K 显示约 **¥2.52**。
- 1K/1.5K 无参考图显示 ¥0.13/张；2K 显示 ¥0.23/张；1.5K 3:4 显示像素 1344×1792。
- 本地 3 条 2K 3:4 历史若重算：约 ¥0.23/张，`costKnown:true`。
- 手动 `pricePerImage=0.5` 时仍为 `0.5 × count`，不叠加输入图费。
- 预算拦截使用含参考图费用的总额；`npm test` 现有预算/确认用例更新后全绿。

**测试**

- 新增 `tests/pricing.test.mjs`：
  - 7 种画幅 × 3 档位的像素与档位映射（用官方表断言关键边界：1.5K 3:4 ≤2.61M，2K 3:4 >2.61M 且 ≤4.63M）
  - 参考图 × count 费用
  - 手动覆盖优先
  - 未知分辨率/画幅返回 `known:false`
  - 实际宽高回写成本
- 更新 `tests/model-presets.test.mjs`、`tests/tasks.test.mjs`、`tests/batch1-imagegen.test.mjs`、`tests/client-logic.test.mjs` 中涉及 cost/price 字段的断言。

**风险**

- 官方价格/像素表会变化：静态价格注明 `updatedAt/source`，人工覆盖兜底；改价只改 Provider 模块。
- 已有用户若误把 `pricePerImage` 填成 0.13（只算输出），升级后不会自动叠加输入费（沿用人工覆盖语义）；文档与设置提示必须写清楚。

---

#### P0-2：默认分辨率改为 1.5K（仅新配置）

**优先级**：P0 ｜ **规模**：小 ｜ **风险**：低

**改动点**

1. `lib/config.js:29-37`：`DEFAULT_GENERATION.resolution` 由 `'1K'` 改为 `'1.5K'`；`normalizeConfig` 已有 `oneOf(def.resolution, caps.resolutions, defaultResolution)`，已有配置保存的 `1K` 保持不变；Provider 不支持 1.5K 时自动回退 `caps.resolutions[0]`。
2. `src/client/workbench/ImageWorkbenchSettings.js`：默认分辨率旁增加说明「5.5 下 1K/1.5K 同价；2K 为下一档（按像素计费）」。不需要新增下拉项，已有 1K/1.5K/2K。
3. `README.md` 配置表「默认分辨率」同步；`docs/features.md` 补充一句。

**验收标准**

- 无 `config.json` 的新用户默认 `resolution: '1.5K'`，1.5K 生成请求 `size: '1.5K'`。
- 已有 `config.json` 里 `resolution: '1K'` 的用户升级后仍是 1K。
- 切到不支持 1.5K 的 Provider 时自动回退到其可用列表第一项。

**测试**

- `tests/config.test.mjs`：新配置默认 1.5K；旧配置 1K 保留；capabilities 不含 1.5K 时回退。

---

#### P0-3：贯通 `responseFormat`，新配置默认 `url`

**优先级**：P0 ｜ **规模**：小 ｜ **风险**：低-中（代理网络可能拦截 Ark 结果 URL）

**改动点**

1. `lib/config.js`：
   - `DEFAULT_GENERATION.responseFormat` 改为 `'url'`（D2）。
   - `normalizeConfig` 中 `responseFormat: oneOf(def.responseFormat, ['url', 'b64_json'], 'url')`，不再硬编码 `'b64_json'`（当前 `lib/config.js:335`）。
2. `lib/providers/ark-seedream.js`：
   - `buildRequestBody` 使用 `options.responseFormat ?? defaults.responseFormat ?? 'url'`；校验合法值。
   - `meta` 增加 `responseFormat`；`url` 分支走现有 `downloadUrl`；`b64_json` 分支保持现有解析。
   - 请求超时/下载超时行为不变；下载失败仍通过 `downloadFailed/remoteUrl` 支持历史重试且不重新生成。
3. `lib/engine.js`：`planGeneration` / `runOne` / 历史记录携带 `responseFormat`；`publicPlanPreview` 透出。
4. 设置页 `ImageWorkbenchSettings.js` 高级参数增加「返回方式」：`url（推荐，生成后立即下载）` / `b64_json（兼容代理/网络受限环境）`。
5. `tests/provider.test.mjs`：更新现有 `response_format === 'b64_json'` 断言；新增默认 `url`、显式 `b64_json`、URL 响应下载、下载失败重试下载用例。

**验收标准**

- 新配置默认请求体 `response_format: 'url'`；已有 config 中的 `b64_json` 保留并继续生效。
- `url` 响应能下载、嗅探扩展名、写入历史；下载失败可 `retryHistoryDownload` 且不产生新生成请求。
- 请求参数、提示词校验、确认令牌快照包含 `responseFormat`，确认前后一致。

**风险**

- 某些代理 / 离线网络可能无法访问结果 URL：设置页必须能切回 `b64_json`；不要在 `url` 下载失败后自动重新发起付费生成。

---

#### P0-4：重试策略修正（超时不自动重试 + `Retry-After`）

**优先级**：P0 ｜ **规模**：小 ｜ **风险**：低-中（减少自动恢复）

**改动点**

1. `lib/providers/ark-seedream.js:266-304`：
   - 将 fetch 异常分类：
     - **可重试**：请求尚未到达服务端的连接失败（`ECONNREFUSED`、`ENOTFOUND`、`EAI_AGAIN`、`UND_ERR_CONNECT_TIMEOUT`）。
     - **不自动重试**：`TimeoutError` / 请求整体 `AbortError`（可能已被服务端受理并计费）、`ECONNRESET` 等已发送后断连；返回明确文案提示“可能已生成并计费，请先确认结果/余额再决定是否重试”。
   - HTTP 429 / 5xx：读取响应头 `Retry-After`（秒或 HTTP date），钳制 1–60s；无头时使用指数退避（`base 1200ms × 2^attempt + 随机抖动`），遵守 `signal`。
   - 保持 `retry` 配置上限 0–5；下载重试（免费）保持现状。
2. `tests/provider.test.mjs`：新增 mock 用例：
   - 超时只发 1 次请求（不重试）；
   - 429 带 `Retry-After` 时按头等待（mock 用 1s 或可注入 sleep，避免测试过慢）；
   - 503 重试后成功；
   - 连接拒绝可重试。
3. 更新 `src/client/shared/config-model.js` 的 `retry` 提示文案与 `README.md` 说明。

**验收标准**

- 模拟请求超时：provider 请求计数为 1，错误信息包含“可能已计费/未自动重试”。
- 429 `Retry-After: 1` 时等待约 1s 再重试；无头时退避递增。
- 503 重试成功；超过 `retry` 次数后停止。

---

### 批次 2（P1，提示词与多轮体验）

#### P1-1：提示词建议长度告警（官方 300 字）

**优先级**：P1 ｜ **规模**：小 ｜ **风险**：低

**改动点**

- `lib/providers/ark-seedream.js`：声明提示词建议元信息（中文 ≤300 字、英文 ≤600 词，来自官方 API 文档）；经 `providerDescriptor` / `/state options` 下发。
- `lib/prompt-quality.js`：新增 `prompt_long` 告警（`severity:'info'`），当原始画面描述或 `apiPrompt` 超过建议值时提示“官方建议中文 ≤300 字，过长可能分散模型注意力”；不阻断、不自动截断。
- `lib/prompt.js`：接收 `promptGuidance` 并传给质量检查；硬上限 `promptMaxChars` 仍按用户配置（默认 600，不因本项改动）。
- 预览/确认弹窗展示告警；`README.md` 明确区分“建议字数”和“硬截断上限”。

**验收标准**

- 322 字中文描述触发 `prompt_long`（info），不阻断生成；299 字不触发。
- 硬截断仍只在超过 `promptMaxChars` 时发生，并保留现有 `prompt_truncated` 警告。

**测试**

- `tests/prompt.test.mjs`：边界 299/300/301 与混合中英文；`tests/optimization.test.mjs` 或 `tests/client-logic.test.mjs` 补告警展示字段。

---

#### P1-2：压缩提示词保留参考图关键描述

**优先级**：P1 ｜ **规模**：小-中 ｜ **风险**：低

**改动点**

- `lib/prompt.js:181-188` `refsSummary`：每条参考图输出「图N（槽位·标签）：身份/风格描述摘要（约 18–24 字）」，不再只有标签。
- `buildCompact`：为参考图说明预留最小预算（优先保留主角/角色，至少 1 条），再分配项目风格；极端预算下截断时记录 `truncation.refs=true`。
- 新增告警 `refs_truncated`（warn）：参考图身份说明未完整发送。
- 保持 `fullPrompt` 不变（仍完整展示）。

**验收标准**

- 角色参考 + 压缩触发时，`apiPrompt` 仍包含「图1（角色·小林）：主角…」的关键身份片段，而非仅“图1（角色）”。
- 预算极小时给出 `refs_truncated` 警告；不静默丢弃。
- 现有 prompt 快照/测试更新或新增用例，不删减旧覆盖。

**测试**

- `tests/prompt.test.mjs`：多参考图压缩含 description、项目风格挤占、预算极短告警。

---

#### P1-3：多轮编辑默认 `background: opaque`

**优先级**：P1 ｜ **规模**：小 ｜ **风险**：低

**改动点**

- `lib/engine.js` `planGeneration` / `composePreview`：当 `plan.parentHistoryId` 存在（连续编辑）且请求未显式传 `background`、默认背景不是 `transparent` 时，实际采用 `opaque`（官方 5.5 多轮编辑建议 RGB 图 + opaque）。
- 用户显式选择 `transparent` 时尊重选择，并追加 info 警告 `multi_round_transparent`（可能降低多轮一致性）。
- 历史记录保存实际使用的 `background`，确认令牌快照绑定。

**验收标准**

- `sourceHistoryId` 连续编辑、默认 `background:auto` → 请求体 `background:'opaque'`，记录一致。
- 用户显式透明 + 连续编辑 → 仍 transparent，并有警告。
- 单次生成不受影响。

**测试**

- `tests/engine.test.mjs`：连续编辑默认 opaque、显式 transparent 保留、单次 auto 保留。

---

### 批次 3（P1，5.5 特色能力；先确认 D5/D6/D8）

#### P1-4：素材提取接入 5.5 图层拆分

**优先级**：P1 ｜ **规模**：中-大 ｜ **前置**：D5 确认；真实探针需用户同意

**目标**：服饰 / 场景 / 道具等提取从“参考重绘近似”改为可选“5.5 图层拆分精确拆层”，一次请求返回多图层并保留命名与 bbox。

**改动点**

1. **Provider 能力**（`lib/providers/ark-seedream.js`）：
   - 新增导出 `layerDecompose({ providerCfg, defaults, image, prompt, maxImages, textRecognition=false, signal, onProgress })`，请求：
     - `layer_decomposition: true`
     - `layer_decomposition_options: { max_images, text_recognition }`
     - `image` 单张 data URI（校验单张；不允许多张）
     - `size` 支持 `auto` 或 `1K/1.5K/2K`
     - **不传 `background`**（官方明确图层拆分场景传 background 会报错）
     - `response_format` 沿用统一配置
   - 返回 `{ layers: [{ data, ext, mime, meta: { zIndex, name, description, boundingBox, textRecognition } }], meta: { model, size, usage, requestId } }`；`data` 用现有 URL 下载 / b64 解析。
   - `capabilities` 增加 `supportsLayerDecomposition: true`、`layerDecompositionMaxImages: 99`（仅 5.5）。
   - `maxImages` 入口钳制 2–6（D5），不采用官方默认 30。

2. **计费 / 预算**：
   - 图层拆分按实际输出图层数 × 对应像素档位 + 1 张输入图计费；预览按 `maxImages` 做保守上限，确认弹窗明示“最多 N 个图层，按实际生成图层计费；IPM 按 max_images 预扣”。
   - 生成后按实际 `layers.length` 与各图层宽高回写真实成本。

3. **素材提取流程**（`lib/asset-actions.js`）：
   - `previewAssetExtract` / `startAssetExtractJob` 增加 `method: 'generate' | 'layer'`（默认 `generate`，用户显式选择 `layer`；D5）。
   - `layer` 走新的确认食谱字段：`{ method, tmpId, type, maxImages, ... }`，沿用 `asset-extract` 确认令牌但 expected 必须包含 `method`、`maxImages`、模型、preset；变化返回 409。
   - 入库（D8）：一个素材条目保存底图/各图层到 `images`，图层名写入 `pieces`；过滤 base（`z_index` 最小/无名）或按图层 `name/description` 匹配；不丢图层信息。
   - 失败策略：任一图层失败整体请求报错（官方不支持部分成功）；历史保留失败原因。

4. **UI**（`AssetWorkspace.js` / `AssetLibraryWorkspace.js`）：
   - 提取弹窗增加方式选择：「重绘生成（兼容）」/「图层拆分（5.5 精确）」；选择 layer 时显示 maxImages（2–6）与预计成本。
   - 需要 `npm run build:client`；浏览器烟测覆盖切换方式与确认。

**验收标准**

- Mock Ark 返回 3 个图层（含 base + 2 图层、bbox/name/description）：请求体含 `layer_decomposition:true`、`max_images`、不含 `background`；历史/素材库保存 3 个文件；成本按实际 3 图计算。
- 多张参考图 / 缺少 5.5 能力时 `method:'layer'` 在预览阶段报 400，不创建任务。
- 确认令牌重放、参数变化均 409；预算按 `maxImages` 上限拦截。
- 真实付费探针仅在用户明确同意后执行，结果记录成本。

**测试**

- 新增 `tests/layer-decomposition.test.mjs`（provider 请求体、响应解析、单图校验、background 缺失、成本、mock 下载）。
- 更新 `tests/asset-extract.test.mjs`：两种 method、确认令牌 expected、入库多图层。
- `tests/browser/boot-smoke.mjs` 或 `tests/client-render.test.mjs`：提取方式切换渲染。

**风险**

- `max_images` 越大，生成越多、越贵且预扣 IPM 越多；必须默认 3、上限 6，并把成本显示在确认前。
- 官方默认 `size: auto`、`max_images: 30`，不能直接透传默认值。
- 图层数量/命名不稳定：入库需容忍缺失 name/bbox；不能假设固定图层顺序。

---

#### P1-5：交互编辑（标注区域）

**优先级**：P1（后半）｜ **规模**：中-大 ｜ **前置**：D6 探针确认

**目标**：局部修改不再只靠文字描述，支持在底图上框选/箭头/涂抹，把标注图交给 5.5 做精确区域编辑；不宣称像素级 mask。

**步骤**

1. **先做契约确认（小探针/文档核对）**：
   - 官方交互编辑示例通过输入图上的线框/箭头/涂鸦 + 提示词“标记区域”定位；图层拆分文档使用 `<bbox>` 文本坐标。
   - 确认 5.5 图片生成是否接受 `<bbox>` 文本；若不能，则使用“前端把标注合成到底图”的方案。
2. **前端标注**（若采用合成图方案）：
   - 在局部修改 / 风格重绘模式的原图槽位增加「标注区域」画布：矩形、箭头、涂鸦。
   - 导出带高对比标注的 PNG 临时参考图，替换 base 槽位发送；保留原始原图引用用于历史展示（不把标注丢成不可追溯）。
   - 提示词追加“只修改图中标记区域，其余保持不变”的固定约束；不改变现有确认与预算流程。
3. **能力声明**：`capabilities.supportsInteractiveEdit = true`（5.5），`supportsMask` 保持 `false`。
4. **测试**：纯函数测试框选坐标→标注 prompt/图；browser 烟测画布交互；engine 确认原图/标注图元数据不破坏历史。

**验收标准**

- 局部修改模式可画标注并生成；请求中的 base 是标注图，提示词明确标记区域约束。
- 取消标注恢复原图；生成结果历史能追溯原图与标注图来源。
- 没有引入 mask 误导文案；能力判断与 5.5 绑定。

**风险**

- UI 改动大；先探针再排 UI，避免按错误契约返工。
- 标注合成是否降低原图细节需真实样本验证；未验证前功能标记为可选，不替换默认文本编辑。

---

### 批次 4（P2，后续）

#### P2-1：模型档案（先支持 5.5 + 5.0-flash）

**目标**：预设可真正选择便宜模型做草稿 / 素材提取，能力、参数和价格随 Model ID 变化，不再“填了 5.0-flash 但按 5.5 假设发送”。

**改动点**

- `lib/providers/ark-seedream.js` 增加 `modelProfiles`（按 Model ID 前缀匹配，另支持预设显式 `modelProfile` 覆盖 `ep-...` 端点）：
  - 5.5：现有能力 + 输入 0.05、输出像素档位、图层拆分、交互编辑
  - 5.0-flash：maxRefs 10、background 仅 opaque/transparent（无 auto）、文生图不支持透明、输入免费、输出 0.12、无图层拆分参数（后续可按需）
  - 5.0-pro / 4.0：后续补；4.0 maxRefs 14、组图另立里程碑
- `capabilitiesOf(provider, override, modelId)`、`providerDescriptor`、`resolvePreset`、`normalizeConfig` 传递 model；预设切换 Model ID 时重新推导能力并校验默认值。
- 客户端 `ModelPresetPanel` / `config-model.js` 展示当前模型档案与价格摘要；新增预设时可选「5.5 主力 / 5.0-flash 草稿」模板（不自动切换）。
- 价格/预算自动走对应档案；5.5 行为不变。

**验收标准**

- 用 Model ID `doubao-seedream-5-0-flash-260915` 创建预设：`background` 不出现 `auto`，透明文生图被校验拦截，成本按 0.12/张（参考图免费）估算。
- 5.5 预设所有能力/成本与当前完全一致。
- `ep-...` 无法识别时按显式 `modelProfile` 或保守的 5.5 兜底，并在配置提示。

**测试**

- `tests/model-presets.test.mjs` / `tests/pricing.test.mjs`：档案能力、价格、默认值归一化、端点覆盖。

---

#### P2-2：用量账本可观测性

**目标**：能回答“每张图真实花了多少、输入图占多少、哪类任务最贵、失败重试花了多少”。

**改动点**

- `lib/usage.js` 账本行新增可选字段（向后兼容）：
  `inputImages, generatedImages, outputTokens, width, height, costActual, costCurrency, requestId, responseFormat, ms`
- `lib/engine.js` 生成完成后从 `result.meta.usage`、`readImageSize`、实际请求参数写入；失败/重试记录失败原因与是否可能已计费。
- `summarizeUsage` 聚合 tokens / 输入图数 / 实际成本；`UsageModal.js` 增加简要展示（不改变现有统计字段）。
- `tests/usage.test.mjs`：旧账本行缺失字段兼容、新字段聚合。

> 注：P0-1 已要求真实成本回写；本项是统计展示和持久字段扩展，可在 P0 后独立做。

---

#### P2-3：4.0 组图 / 流式输出（单独里程碑）

**说明**：Seedream 4.0 支持 `sequential_image_generation: 'auto'`（最多 15 张，输入参考图 + 输出 ≤15）和 `stream: true`；当前引擎的 `count` 语义是“拆成多次独立请求”，与组图“一次请求返回多张关联图”不同。需要独立的计划、任务状态与计费展示，不放进本批。

---

## 4. 关键接口 / 数据结构草案

### 4.1 Provider 定价描述

```js
// lib/providers/ark-seedream.js
export const pricing = {
  currency: 'CNY',
  inputPerImage: 0.05,
  outputByPixels: [
    { maxPixels: 2_610_000, price: 0.13 },
    { maxPixels: 4_630_000, price: 0.23 },
    { maxPixels: 8_300_000, price: 0.52 },
  ],
  pixelTable: { /* resolution -> aspect -> [w, h] */ },
  updatedAt: '2026-12-23',
  source: 'https://ark.volcengine.com/region:cn-beijing/docs/model-pricing',
}
```

### 4.2 成本对象（兼容扩展）

```js
{
  known: true,
  amount: 2.92,
  currency: 'CNY',
  count: 4,
  unitPrice: 0.23,          // 旧字段：输出单价
  mode: 'provider',         // 'provider' | 'manual'
  requests: 4,
  inputImages: 10,          // 每次请求的参考图数
  inputUnitPrice: 0.05,
  inputAmount: 2.0,
  outputUnitPrice: 0.23,
  outputAmount: 0.92,
}
```

### 4.3 `responseFormat`

- 位置：`config.defaults.responseFormat`，值 `'url' | 'b64_json'`，默认 `'url'`。
- 请求体：`response_format: options.responseFormat`。
- 历史/meta 保存实际值；确认令牌快照包含该值。

### 4.4 图层拆分（后续 Provider 契约草案）

```js
layerDecompose({
  providerCfg, defaults,
  image,                 // 单张 data URI
  prompt,                // 可选：拆分意图
  maxImages = 3,         // 2–6；不传官方默认 30
  textRecognition = false,
  signal, onProgress,
}) => {
  layers: [{ data, ext, mime,
    meta: { zIndex, name, description, boundingBox, textRecognition } }],
  meta: { model, size, usage, requestId },
}
```

---

## 5. 实施顺序与批次验收

| 批次 | 内容 | 前置 | 完成标志 |
|---|---|---|---|
| Batch 1 | P0-1 计费/成本回写、P0-2 默认 1.5K、P0-3 responseFormat、P0-4 重试策略 | 确认 D1–D4 | 成本预览与真实档位一致；新配置 1.5K/url；超时不重试；`npm test` + `npm run check` 通过 |
| Batch 2 | P1-1 提示词建议长度、P1-2 压缩保留参考图、P1-3 多轮编辑 opaque | Batch 1 | 价格/预算不回归；提示词告警与压缩用例通过；客户端重建 |
| Batch 3 | P1-4 图层拆分、P1-5 交互编辑 | 确认 D5/D6/D8；需要时用户同意真实探针 | mock 全链路通过；真实探针（可选）记录成本与图层结果 |
| Batch 4 | P2-1 模型档案、P2-2 用量可观测性 | Batch 1/2 | 5.0-flash 预设能力/价格正确；用量账本含 tokens/输入图/实际成本 |

每个批次结束必须：

- `npm test` 全绿（只增不减；更新旧断言须说明原因）
- 涉及 `src/client/**`：`npm run build:client` 后 `npm run check`
- 涉及 UI：`npm run test:browser`（无浏览器时 SKIP 不算失败）
- `npm run smoke`（无 Key 时 SKIP 并 exit 0）
- 不执行真实付费调用，除非用户明确同意；如执行，记录 `requestId`、`usage`、成本
- 同步 `README.md`、`docs/features.md`、`docs/testing.md` 测试计数与行为说明

---

## 6. 全局约束与风险清单

1. **确认与预算红线**：不绕过 `preview → confirm`；确认令牌保持一次性、TTL、kind 绑定；参数（prompt/provider/preset/model/baseUrl/参考图/method/maxImages）变化返回 409。
2. **持久化兼容**：`history.jsonl`、`tasks.jsonl`、`spend-ledger.jsonl`、`usage-ledger.jsonl` 只新增可选字段；旧行缺字段可读；不得重写历史为不兼容 schema。
3. **客户端构建**：只改 `src/client/**`，不手改 `lib/client.js`；无 JSX、ESM `.js` 后缀、React external。
4. **依赖边界**：只用 Node 内置模块与仓库内文件，不引入运行时依赖，不 import 宿主 `@deepseek-ai/*`。
5. **文案与风格**：用户可见文案中文；无分号、2 空格、单引号；错误带 `status`；原子写 `0o600`。
6. **价格时效**：官方单价变化只改 Provider `pricing`；不要把价格写进业务逻辑或客户端硬编码；人工 `pricePerImage` 永远可覆盖。
7. **付费探针**：图层拆分与交互编辑在接 UI 前若需真实调用，必须先向用户披露预计费用并获明确同意；mock 测试可先行。
8. **工作区现状**：当前 `git status` 已有多个未提交修改；实施前先确认哪些是本计划要改的文件，避免覆盖用户改动。

---

## 7. 首批实施前需要你确认的事项

1. **D1**：新配置默认分辨率改为 **1.5K** 是否同意？（推荐；已有配置不变）
2. **D2**：新配置默认 `responseFormat` 改为 **`url`** 是否同意？（保留设置可切 `b64_json`）
3. **D4**：请求整体超时后不再自动重试，是否同意？
4. **D5/D6/D8**：图层拆分、交互编辑是否作为本轮的 Batch 3，还是先只做 Batch 1 + Batch 2？若做 Batch 3，`max_images` 默认 3（范围 2–6）、素材图层入库方式按 D8 是否需要调整？
5. **D7**：5.0-flash 模型档案是否本轮一并做，还是 Batch 1/2 后再评估？

确认后先执行 Batch 1（P0），完成并验证后再进入下一批。

---

## 8. 2026-12-23 确认记录与实施状态

### 已确认决策

- **D1**：新配置默认分辨率改为 **1.5K**（已有配置的 1K 保持不变）。
- **D2**：新配置默认 `responseFormat` 改为 **`url`**（设置页可切回 `b64_json`；已有配置中的值保持不变）。
- **D3**：手动 `pricePerImage > 0` 保留为人工总价覆盖（不叠加参考图费）；填 0 时使用 Provider 官方静态计费。
- **D4**：请求整体超时或已发送后断连**不再自动重试**；仅重试连接阶段失败与 429/5xx，并遵循 `Retry-After`。
- **Batch 3 / Batch 4 已确认实施**：图层拆分、交互标注、5.5/5.0-flash 模型档案、用量账本扩展；P2-3（4.0 组图 / 流式输出）仍为独立里程碑。

### 本轮已实施（Batch 1–4）

- P0-1：Seedream 静态计费（输入图 + 像素档位）接入预算估算、预览/确认、预算值与历史实际成本回写；手动覆盖语义保留。
- P0-2：新配置默认分辨率 1.5K，设置页与预算页增加计费口径提示。
- P0-3：贯通 `responseFormat`，默认 `url`，支持 `b64_json`；确认令牌绑定返回方式。
- P0-4：超时 / 已发送断连不自动重试；429/5xx 支持 `Retry-After` 与指数退避。
- P1-1：官方提示词建议（中文 300 字 / 英文 600 词）信息告警。
- P1-2：压缩提示词保留参考图角色 / 风格描述摘要，并新增 `refs_truncated` 告警。
- P1-3：连续编辑默认 `background: opaque`，显式透明时保留并提示。
- Batch 3：P1-4 图层拆分接入素材提取（`method: layer`、`max_images` 2–6 默认 3、按实际图层回写成本）；P1-5 原图槽位「标注区域」-> 带标注原图 -> 固定“只修改图中标注区域”并保留历史血缘。
- Batch 4：P2-1 5.5 / 5.0-flash 模型档案（能力、背景、透明限制、定价、`modelProfile` 显式覆盖）；P2-2 用量账本新增输入图、Token、尺寸、返回方式、请求 ID、耗时与实际成本。
- 验证：`npm test` 297 项通过；客户端重建与 `npm run check`、`npm run test:browser` 见实施提交记录。

### 后续待办（已记录，未实施）

- P2-3：4.0 组图 / 流式输出（独立里程碑，未实施）。
- 真实付费探针：图层拆分与交互标注尚未在本机执行真实付费请求；需要用户明确同意后再验证真实输出质量与账单。
