/**
 * dsh-image-workbench —— Host 半边
 *
 *   HTTP API  /api/image-workbench/*   （配置、素材库只读、参考图上传、任务、历史）
 *   tool      image_generate            （对话中调用生图，写入同一份历史）
 *   tool      image_library             （查询本地素材库）
 *   tool      role_library              （查询角色库，配合 image_generate 角色引用）
 *
 * 只依赖 node: 内置模块和同目录文件；不 import 宿主的 @deepseek-ai/* 包，
 * 这样通过 profile link 安装时不需要额外依赖解析。
 */
import {
  credentialEnvNames, getConfig, loadConfig, publicConfig, resolvePreset,
} from './config.js'
import { assetManage, historyImageDataUrl, historyQuery, roleManage } from './agent-tools.js'
import { previewAssetExtract } from './asset-actions.js'
import { estimatePlanCost, evaluateBudget, recoverInterruptedReservations } from './budget.js'
import { createConfirmation, consumeConfirmation } from './confirmations.js'
import {
  imageCompareTool, imageReviewTool, projectManageTool, referenceAnalyzeTool, referenceSaveAssetTool,
  storyboardManageTool, workbenchDraftUpdateTool,
} from './creative-tools.js'
import { registerCreativeSkills } from './skills.js'
import { registerImageCommand } from './commands.js'
import { creativeBriefText } from './creative-brief.js'
import { directorManageTool } from './director.js'
import { bindCredentialService, refreshCredential } from './credentials.js'
import { attachDshHost } from './dsh-jobs.js'
import {
  abortAllJobs, cleanupJobs, generationSnapshot, planExpectation, planGeneration, planMatchesExpectation,
  publicPlanPreview, runToolGeneration, startBatchPlannedJob, waitForJob,
} from './engine.js'
import { findHistory, recoverRunningHistory } from './history.js'
import { API_PREFIX, createHandler } from './http.js'
import { resumePendingAutoOrganize } from './organize.js'
import { CATEGORIES, libraryQueryText } from './library.js'
import { ensureDirs } from './paths.js'
import { cleanupTempRefs } from './refs.js'
import { MODE_ORDER, isSelectableMode } from './prompt.js'
import { outfitTextOf, previewProjectBatch, refsForShot } from './project-batch.js'
import { findProjectByShotId, getProject } from './projects.js'
import { previewRoleConsistency, previewRoleGeneration } from './role-actions.js'
import { roleLibraryText } from './roles.js'
import { searchWorkbench } from './search.js'
import { recoverInterruptedTasks } from './tasks.js'

export const name = 'image-workbench'
export const inject = ['tools', 'webServer']

function log(ctx, level, message) {
  try {
    const logger = typeof ctx.logger === 'function' ? ctx.logger('image-workbench') : ctx.logger
    const fn = logger?.[level]
    if (typeof fn === 'function') fn.call(logger, message)
  } catch { /* 日志失败不影响功能 */ }
}

/** 冷启动 / 插件重载后运行时凭据映射为空；生成相关工具执行前统一刷新，避免误报无 API Key。 */
async function refreshRuntimeCredentials() {
  const cfg = getConfig()
  for (const envName of credentialEnvNames(cfg)) {
    await refreshCredential(envName).catch(() => {})
  }
}

const LOOSE_OBJECT = { type: 'object', additionalProperties: true }

const IMAGE_GENERATE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    prompt: { type: 'string', description: '画面描述或修改要求；传 shotId 时可省略，默认继承镜头提示词（prompt / description / title）' },
    shotId: { type: 'string', description: '可选：项目分镜镜头 id（可不传 projectId，会自动定位所属项目）。传入后继承镜头的 prompt / requirement / mode / style / aspect / resolution、生效服装方案（outfitMode / outfit / outfitRef）与已保存参考图；显式传入的字段优先。带独立服装覆盖或已保存参考图的项目镜头请传 shotId，不要用不带 shotId 的普通批量' },
    requirement: { type: 'string', description: '可选：自动要求（覆盖当前模式的默认要求，例如“保持人物长相与姿势不变”）。不传使用模式默认要求。' },
    mode: {
      type: 'string',
      enum: ['free', 'edit', 'wardrobe', 'character', 'pose', 'style'],
      description: '创作模式；默认 free。角色三视图 / 转面板请改用 role_manage 的 generate（kind: threeView）',
    },
    aspect: { type: 'string', description: '画幅比例（如 1:1 / 3:4 / 16:9）；实际支持范围由当前 Provider 能力决定' },
    resolution: { type: 'string', description: '分辨率档位（如 1K / 2K）；实际支持范围由当前 Provider 能力决定' },
    style: { type: 'string', description: '可选画风预设：photo / film / documentary / studio / anime / webtoon / watercolor / oil / guofeng / pixel / 2.5d / 3d / cyber / dark / y2k / sheet；也可传自定义画风文本。完整预设见工作流 guidance 中的画风清单' },
    projectId: { type: 'string', description: '可选：当前创作项目 id；项目风格圣经会自动加入提示词。先用 project_manage 查询。' },
    presetId: { type: 'string', description: '可选：生图模型预设 id；不传使用当前默认预设' },
    references: {
      type: 'array',
      description: '参考图：本地素材 { category, id, file? }（category 支持 outfits/scenes/props/hairs/poses/characters）；角色库 { type: "role", roleId, refId?, refIds?, role?, roleMain?, roleOverride?: { outfit?, hair?, accessory? } }；历史结果 { type: "history", historyId, index? }；上传临时图 { type: "upload", tmpId }。role_library 会返回每个角色参考图的 refId；默认智能选 2 张角色参考（主参考 + 互补，跳过表情/转面板），需要精确指定多张用 refIds；roleMain=true 指定多角色同框时的主角，role 默认 character；只更换 / 设计服装时用 roleOverride:{outfit:"..."}，无需服饰参考图，自动解除服装锁定并排除默认服饰（仅本次生效）',
      items: LOOSE_OBJECT,
    },
    roleOverrides: {
      type: 'array',
      description: '可选：本次角色替换（不修改角色档案），每项 { roleId, outfit?, hair?, accessory?, refIds? }；适合“只更换服装 / 换新造型”但没有服饰参考图的场景。array 形式优先；也可在 references 的角色项里直接传 roleOverride',
      items: LOOSE_OBJECT,
    },
    extra_images: {
      type: 'array',
      description: '上一轮生成历史的 image id，作为参考图继续编辑',
      items: { type: 'string' },
    },
    sourceHistoryId: {
      type: 'string',
      description: '可选：基于某条历史生成结果继续修改；会自动把该结果作为原图引用，未指定 mode 时默认 edit；未显式传 aspect / resolution / style / projectId / presetId 且源预设仍存在时自动继承源记录参数（显式参数优先）。与 extra_images 相比更推荐这个快捷入口',
    },
    sourceIndex: {
      type: 'integer',
      description: '可选：sourceHistoryId 对应记录内的图片序号，默认 0',
    },
    confirmToken: {
      type: 'string',
      description: '当「Agent 生图二次确认」开启时：先不传 confirmToken 调用，由 DSH 原生审批确认；原生审批 allowed-once 会直接执行并返回 confirmation:"native-allowed-once"，原生审批不可用或被拒绝时返回提示词预览与 confirmToken，得到用户确认后再传入令牌和相同参数完成生成',
    },
    budgetOverride: {
      type: 'boolean',
      description: '本次预计超出预算时，只有用户明确同意超出预算后才传 true；未确认时不要传',
    },
    dryRun: {
      type: 'boolean',
      description: '只读预演（默认 false）：返回实际会发送的 apiPrompt / fullPrompt、字数上限、截断与质量警告、预算和确认路径，不创建任务、不写历史、不调用模型；用户确认后再不带 dryRun 调用',
    },
  },
}

const LIBRARY_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    category: { type: 'string', enum: CATEGORIES },
    query: { type: 'string' },
    id: { type: 'string' },
  },
}

const ROLE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string', description: '按名称 / 标签 / 外观搜索角色' },
    id: { type: 'string', description: '按 roleId 或角色名取完整设定' },
    ids: { type: 'array', items: { type: 'string' }, description: '可选：批量查询多个角色 id 或名称（最多 20 个）' },
  },
}

const HISTORY_QUERY_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string', description: '按历史记录 id 获取单条详情' },
    ids: { type: 'array', items: { type: 'string' }, description: '可选：按多个历史记录 id 批量查询（最多 50 个）' },
    query: { type: 'string', description: '按提示词 / 模型 / 角色引用 / 模式搜索历史' },
    status: { type: 'string', description: '按状态筛选：done / failed / cancelled / running' },
    favorite: { type: 'boolean', description: '只看收藏记录' },
    limit: { type: 'integer', description: '返回条数，1-50，默认 20' },
    offset: { type: 'integer', description: '分页偏移，默认 0' },
  },
}

const ROLE_MANAGE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['action'],
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'get', 'create', 'update', 'favorite', 'generate', 'consistency', 'addRef', 'addRefFromHistory', 'rollback', 'setPrimaryRef', 'updateRef'],
    },
    id: { type: 'string' },
    name: { type: 'string' },
    query: { type: 'string' },
    favorite: { type: 'boolean' },
    status: { type: 'string' },
    limit: { type: 'integer' },
    offset: { type: 'integer' },
    patch: { type: 'object', additionalProperties: true, description: 'create/update 的字段：name, appearance, face, hair, eyes, body, signature, defaultOutfit, defaultOutfitId, locks（必须保持项数组：face/hair/eyes/body/signature/outfit）, persona, tags, aliases, status；fixed/negative/hairVariants/situational 为旧版兼容字段，不建议新写入' },
    note: { type: 'string' },
    kind: { type: 'string', description: '角色资产类型：portrait 头像 / fullBody 全身图 / expression 表情 / threeView 转面板' },
    promptExtra: { type: 'string' },
    presetId: { type: 'string', description: '可选：生图模型预设 id；不传使用当前默认预设' },
    prompts: { type: 'array', items: { type: 'string' }, description: '一致性测试场景（1-3 个）' },
    wait: { type: 'boolean', description: '是否等待任务完成，默认 true；false 时返回 jobId 由任务中心追踪' },
    includeDetails: { type: 'boolean', description: '默认只返回精简结果（historyId / file / elapsedMs / 精简提示词 / 角色摘要）；仅调试或用户明确要求时传 true 返回完整 job 与完整 role' },
    historyId: { type: 'string' },
    dataUrl: { type: 'string', description: 'addRef 上传参考图 data URL（优先使用 tmpId / filePath，避免在参数里传超大 base64）' },
    tmpId: { type: 'string', description: 'addRef 临时参考图 id（上传接口返回的 ref-...）' },
    filePath: { type: 'string', description: 'addRef 本地图片绝对路径（例如用户附件路径）' },
    refIndex: { type: 'integer' },
    refId: { type: 'string', description: 'setPrimaryRef / updateRef 的目标参考图 id' },
    index: { type: 'integer' },
    label: { type: 'string' },
    refRole: { type: 'string' },
    primary: { type: 'boolean' },
    version: { type: 'string' },
    confirmToken: { type: 'string', description: '开启 Agent 生图二次确认时，用户确认后传入' },
    budgetOverride: { type: 'boolean', description: '本次预计超出预算时，只有用户明确同意超出预算后才传 true' },
  },
}

const ASSET_MANAGE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['action'],
  properties: {
    action: { type: 'string', enum: ['extract', 'saveHistory', 'use', 'list', 'update', 'batch_update'] },
    query: { type: 'string', description: 'list 时按关键词筛选素材' },
    tag: { type: 'string', description: 'list 时按标签筛选' },
    sort: { type: 'string', description: 'list 排序：name / updated / created / recent' },
    limit: { type: 'integer', description: 'list 返回条数' },
    offset: { type: 'integer', description: 'list 分页偏移' },
    items: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'batch_update 的素材变更列表（最多 30 条，每项含 category / id 与要修改字段）' },
    apply: { type: 'boolean', description: 'update / batch_update 默认 false 只返回变更预览；用户确认后传 true 才写入' },
     allowCategory: { type: 'boolean', description: 'batch_update 是否允许通过 toCategory 跨分类移动，默认 true' },
     toCategory: { type: 'string', description: 'update / batch_update 时把素材移动到目标分类（characters / outfits / scenes / props / hairs / poses）' },
     favorite: { type: 'boolean', description: 'list 只看收藏 / update 设置收藏' },
    historyId: { type: 'string' },
    sourceIndex: { type: 'integer' },
    index: { type: 'integer' },
    dataUrl: { type: 'string' },
    tmpId: { type: 'string' },
    type: { type: 'string', description: '服饰套装 outfitSet / 服饰单品 outfit / 发型 hair / 姿势 pose / 场景 scene / 道具 prop' },
    assetType: { type: 'string' },
    name: { type: 'string' },
    tags: { type: 'string' },
    description: { type: 'string' },
    background: { type: 'string', description: 'opaque 或 transparent' },
    method: { type: 'string', description: 'extract 可选：generate（重绘生成，默认）或 layer（Seedream 5.5 图层拆分）' },
    maxImages: { type: 'integer', description: 'layer 图层拆分的最多输出图片数（含底图），2–6，默认 3' },
    sourceName: { type: 'string' },
    presetId: { type: 'string', description: '可选：生图模型预设 id；不传使用当前默认预设' },
    category: { type: 'string' },
    id: { type: 'string', description: 'use 动作的素材 id' },
    wait: { type: 'boolean' },
    confirmToken: { type: 'string' },
    budgetOverride: { type: 'boolean', description: '本次预计超出预算时，只有用户明确同意超出预算后才传 true' },
  },
}

const IMAGE_REVIEW_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    historyId: { type: 'string', description: '要评图的生成历史 id；与 historyIds 二选一' },
    historyIds: { type: 'array', items: { type: 'string' }, description: '可选：批量评图的历史 id 列表（最多 30 个）；与 historyId 二选一' },
    force: { type: 'boolean', description: '批量评图时是否强制重新评审已有结果，默认 false（跳过已有评图）' },
    roleId: { type: 'string', description: '可选：本次使用的角色 id；不传时按历史记录中的角色引用推断' },
    projectId: { type: 'string', description: '可选：当前项目 id，用于按项目风格圣经评审' },
     focus: { type: 'string', description: '可选：额外关注点，例如“检查手部和服装”' },
     index: { type: 'integer', description: '历史记录内的图片序号，默认 0' },
     applyToDraft: { type: 'boolean', description: '可选（仅单张）：评图完成后把建议提示词与原参数写入当前会话草稿，不触发付费生成；默认 false' },
     previewDraft: { type: 'boolean', description: '配合 applyToDraft:true：只返回草稿差异预览，不写入，默认 false' },
     includeParams: { type: 'boolean', description: '配合 applyToDraft：同时带入原记录的 mode / style / aspect / resolution / requirement / presetId，默认 true' },
     attachSource: { type: 'boolean', description: '配合 applyToDraft：把被评图的历史结果替换为当前草稿的「原图」槽位并切到 edit，默认 false' },
   },
 }

const REFERENCE_ANALYZE_PARAMS = {
  type: 'object',
  additionalProperties: true,
  properties: {
    source: { type: 'object', additionalProperties: true, description: '参考图来源：{ dataUrl } / { tmpId } / { category, id, file } / { historyId, index } / { roleId, refId }；也可直接把这些字段放在顶层' },
    items: { type: 'array', items: { type: 'object', additionalProperties: true }, description: '可选：批量分析多张参考图，每项 { source, name }，最多 8 张' },
    prompt: { type: 'string', description: '当前工作台的画面描述（可选）' },
    mode: { type: 'string', description: '当前创作模式（可选）' },
    projectId: { type: 'string', description: '当前项目 id（可选）' },
    focus: { type: 'string', description: '额外关注点（可选）' },
    force: { type: 'boolean', description: '忽略缓存重新分析，默认 false' },
    name: { type: 'string' },
  },
}

const IMAGE_COMPARE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['aId', 'bId'],
  properties: {
    aId: { type: 'string', description: '候选 A 的历史 id' },
    bId: { type: 'string', description: '候选 B 的历史 id' },
    projectId: { type: 'string', description: '可选：项目 id，用于按项目风格评审' },
    focus: { type: 'string', description: '可选：额外关注点' },
  },
}

const DRAFT_UPDATE_PARAMS = {
  type: 'object',
  additionalProperties: true,
  properties: {
    action: { type: 'string', enum: ['apply', 'preview', 'undo'], description: 'apply 默认应用修改；preview 只返回前后差异不写入；undo 撤销最近一次 Agent 草稿修改' },
    prompt: { type: 'string' },
    requirement: { type: 'string' },
    mode: { type: 'string', enum: ['free', 'edit', 'wardrobe', 'character', 'pose', 'style'] },
     style: { type: 'string' },
     aspect: { type: 'string' },
     resolution: { type: 'string' },
     presetId: { type: 'string', description: '模型预设 id；从 workbench_context.presets 选择，空字符串表示跟随默认预设' },
     count: { type: 'integer' },
     transparent: { type: 'boolean' },
    projectId: { type: 'string' },
    roleIds: { type: 'array', items: { type: 'string' }, description: '要关联的角色 id 列表（第一个作为主角；空数组清除角色关联）' },
    refOps: {
      type: 'array',
      description: '精细修改参考槽位：add / remove / replace / clear / set_main_role；可先从 workbench_context.refs 读取 uid 与槽位',
      items: { type: 'object', additionalProperties: true },
    },
  },
}

const PROJECT_MANAGE_PARAMS = {
  type: 'object',
  additionalProperties: true,
  required: ['action'],
  properties: {
    action: { type: 'string', enum: ['list', 'get', 'create', 'update', 'delete', 'set_active', 'clear_active'] },
    projectId: { type: 'string' },
    id: { type: 'string' },
    name: { type: 'string' },
    query: { type: 'string' },
    patch: { type: 'object', additionalProperties: true, description: 'create/update 字段：name, brief, styleKeywords, palette, lighting, camera, composition, avoid, outfitMode（inherit / role / text / reference）, outfit, outfitRef, notes, defaultPresetId, characterIds, shots' },
    compact: { type: 'boolean', description: 'get / create / update / set_active 默认 true：返回项目元信息、进度统计与逐镜预检（shotId / 标题 / 服装 / apiPrompt 字数 / 截断与警告 / 费用），不返回完整 prompt 与重复摘要；传 false 返回完整项目（含每镜完整 prompt）与 Style Bible 文本摘要' },
  },
}

const STORYBOARD_MANAGE_PARAMS = {
  type: 'object',
  additionalProperties: true,
  required: ['action'],
  properties: {
    action: { type: 'string', enum: ['list', 'get', 'add_shots', 'update_shot', 'remove_shot', 'attach_result', 'apply_shot', 'next', 'apply_next'] },
    projectId: { type: 'string' },
    id: { type: 'string' },
    name: { type: 'string' },
    query: { type: 'string' },
    shotId: { type: 'string' },
    shot: { type: 'object', additionalProperties: true },
    shots: { type: 'array', items: { type: 'object', additionalProperties: true } },
    patch: { type: 'object', additionalProperties: true },
    historyId: { type: 'string' },
    status: { type: 'string' },
    note: { type: 'string' },
    final: { type: 'boolean', description: 'attach_result 时同时把 historyId 设为该镜头的定稿结果' },
  },
}

const DIRECTOR_MANAGE_PARAMS = {
  type: 'object',
  additionalProperties: true,
  required: ['action'],
  properties: {
    action: { type: 'string', enum: ['list', 'get', 'status', 'create', 'briefs', 'sync_native', 'update_todo', 'preview', 'confirm', 'generate', 'review', 'cancel'] },
    runId: { type: 'string' },
    id: { type: 'string' },
    projectId: { type: 'string' },
    name: { type: 'string', description: '可选的导演计划名称' },
    goal: { type: 'string', description: '导演目标；默认使用项目 brief' },
    shotIds: { type: 'array', items: { type: 'string' } },
    shots: {
      type: 'array',
      description: 'create 时可直接传入要新建的项目镜头（最多 40 个）；每项支持 title / prompt / requirement / mode / aspect / resolution / style / description / outfitMode / outfit / refs；创建后自动作为本计划镜头',
      items: { type: 'object', additionalProperties: true },
    },
    aspect: { type: 'string', description: 'create 时为 shots 中未指定画幅的镜头提供默认画幅' },
    resolution: { type: 'string', description: 'create 时为 shots 中未指定分辨率的镜头提供默认分辨率' },
    goalMode: { type: 'string', enum: ['paused', 'active'], description: 'create 时原生 Goal 初始状态：paused（默认，用户确认 preview 后 confirm 才激活，避免自动续跑）/ active（立即激活）' },
    maxRetries: { type: 'integer', description: '低分/失败镜头最多自动建议重跑轮数，0-3，默认 1' },
    todoId: { type: 'string', description: '待办项：goal / shots / generate / review / retry / finalize' },
    status: { type: 'string', description: '待办状态：pending / in_progress / done / skipped / failed' },
    detail: { type: 'string' },
    confirmToken: { type: 'string', description: 'preview 返回的一次性确认令牌；用户确认后才传给 confirm' },
    budgetOverride: { type: 'boolean', description: '用户明确同意超出预算时传 true' },
    planMode: { type: 'boolean', description: 'create 时是否进入 DSH 原生 Plan mode（默认 true）；sync_native 时可显式设为 true / false' },
    compact: { type: 'boolean', description: 'preview / confirm（无令牌）默认 true：镜头项只返回 shotId / 标题 / 服装 / apiPrompt 字数 / 截断与警告 / 费用与实际 apiPrompt，省略重复的 prompt 与 fullPrompt；传 false 返回完整 preview 与 run 摘要文本' },
  },
}

const PROJECT_SHOTS_GENERATE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['projectId'],
  properties: {
    projectId: { type: 'string', description: '项目 id（先用 project_manage 或 workbench_context 查询）' },
    shotIds: { type: 'array', items: { type: 'string' }, description: '可选：要生成的镜头 id 列表；不传默认选择 planned / failed 镜头' },
    aspect: { type: 'string', description: '可选：覆盖所有镜头的画幅' },
    resolution: { type: 'string', description: '可选：覆盖所有镜头的分辨率' },
    presetId: { type: 'string', description: '可选：覆盖项目默认模型预设' },
    wait: { type: 'boolean', description: '是否等待全部完成，默认 false；false 时返回 jobId 由任务中心追踪' },
    compact: { type: 'boolean', description: '默认 true：镜头项返回精简字段（含实际 apiPrompt、字数、截断与警告、费用），省略原始 prompt 与 fullPrompt；传 false 返回完整提示词' },
    confirmToken: { type: 'string', description: '开启 Agent 生图二次确认时，用户确认后传入同一批参数与 confirmToken 才提交' },
    budgetOverride: { type: 'boolean', description: '本次预计超出预算时，只有用户明确同意超出预算后才传 true' },
  },
}

const BATCH_GENERATE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['tasks'],
  properties: {
    tasks: {
      type: 'array',
      description: '批量生图任务列表（1-8 项）；每项字段与 image_generate 相同：prompt / shotId / requirement / mode / aspect / resolution / style / references / roleOverrides / extra_images / presetId；传 shotId 时可省略 prompt 并自动继承镜头提示词、参数与服装方案',
      items: LOOSE_OBJECT,
    },
    presetId: { type: 'string', description: '可选：为未单独指定 presetId 的任务统一设置生图模型预设' },
    wait: { type: 'boolean', description: '是否等待全部完成，默认 false；false 时返回 jobId 由任务中心追踪' },
    dryRun: { type: 'boolean', description: '只读预演（默认 false）：返回每项实际发送的 apiPrompt、字数、截断与 warnings、预算和确认路径；不创建任务、不写历史、不调用模型' },
    includeDetails: { type: 'boolean', description: '默认只返回精简结果（每项 historyId / file / elapsedMs / promptChars / warnings）；仅调试或用户明确要求时传 true 返回完整 job' },
    confirmToken: { type: 'string' },
    budgetOverride: { type: 'boolean', description: '本次预计超出预算时，只有用户明确同意超出预算后才传 true' },
  },
}

const SEARCH_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['query'],
  properties: {
    query: { type: 'string', description: '自然语言检索词，例如“找我上次那张蓝色和服雨景”“有哪些还没用过的服装素材”“这个角色哪个版本的脸最稳定”' },
    types: {
      type: 'array',
      items: { type: 'string', enum: ['history', 'assets', 'roles', 'roleVersions', 'shots'] },
      description: '可选：限定检索范围（生成历史 / 本地素材 / 角色 / 角色版本 / 分镜镜头）',
    },
    limit: { type: 'integer', description: '每组返回条数，1-30，默认 8' },
    projectId: { type: 'string', description: '可选：限定某个项目的镜头；不传时使用当前会话项目上下文' },
  },
}

const TEXT_OUTPUT = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value ?? '') }],
}

const WORKFLOW_GUIDANCE = [
  '图片工作台使用约定：',
  '- 用户提到“工作台 / 当前角色 / 当前参考图 / 继续修改这张图”时，先调用 workbench_context 读取当前会话上下文，再决定工具参数。workbench_context 会返回创作 brief：当前预设与能力 / 价格、生成限制（generationLimits）、预算、项目进度、最近结果、最近失败或低分记录、草稿冲突与 nextActions；规划前先看 nextActions 和 recentFailures，避免重复踩坑。',
  '- 不确定提示词是否会被压缩、截断或是否超出预算时，可先调用 image_generate 并传 dryRun:true 做只读预演：返回实际发送的 apiPrompt、字数与 warnings，不创建任务、不写历史、不调用模型；发生截断或警告时先向用户展示，再按确认策略正式调用。',
  '- 多轮编辑或修改已有图片时优先使用 sourceHistoryId（基于某条历史结果继续修改）或 extra_images / references（角色/素材），不要只凭文字重新描述整张图；sourceHistoryId 未指定 mode 时默认 edit。',
  '- 做角色相关创作前先用 role_library 查询 roleId；需要精确指定角色参考图时，先看 role_library 返回的 refId，再在 references 里用 refIds；默认智能选 2 张角色参考（主参考 + 互补，跳过表情/转面板），需要更多或精确指定时显式传 refIds；多角色同框可放多个 { type:"role", roleId }，用 roleMain:true 指定主角。',
  '- 给角色设计新服装 / 只更换服装但没有服饰参考图时：不要用 wardrobe（它需要服饰参考图）；改用 mode:"character"，在角色引用里传 roleOverride:{outfit:"..."}，或传顶层 roleOverrides:[{roleId, outfit:"..."}]，会自动排除默认服饰与服装锁定，仅本次生效、不修改角色档案。wardrobe 仅用于已有服饰参考图或明确按服饰参考替换的场景。',
  '- 创建或更新角色时：外观描述只写人物本体（发型、五官、体型、气质与标志配饰），服装交给 defaultOutfit；用 locks 控制必须保持的视觉锚点（face / hair / eyes / body / signature / outfit），不要新写 fixed / negative / hairVariants / situational。',
  '- 用户要灵感、方案对比、风格建议或提示词诊断时，可先调用 workbench_context 读取当前模式、提示词、画风与参考图；优先给 2–3 个具体方向，并可直接给出可用的 image_generate 参数。',
  '- 推荐画风时从可用预设中选择：photo 写实人像 / film 电影感 / documentary 纪实 / studio 棚拍 / anime 日系 / webtoon 韩漫 / watercolor 水彩 / oil 厚涂 / guofeng 国风 / pixel 像素 / 2.5d 游戏立绘 / 3d 盲盒黏土 / cyber 赛博 / dark 暗黑奇幻 / y2k 复古 / sheet 白底全身展示。',
  '- 角色头像 / 全身图 / 表情组 / 转面板统一用 role_manage 的 generate 生成（kind: portrait / fullBody / expression / threeView）；图片创作工作台不再提供设定图 / 三视图模式。',
  '- 多张统一风格/套图/分镜用 image_batch_generate，一次最多 8 项；项目里有 shotId 的镜头请把 shotId 传进 image_generate 或 image_batch_generate 的每个 tasks[] 项（可只传 shotId，也可同时传 prompt / requirement 等覆盖），会自动继承镜头的 prompt / requirement / mode / style / aspect / resolution、生效服装方案（outfitMode / outfit / outfitRef）与已保存参考图。带独立服装覆盖或已保存参考图的项目镜头不要用不带 shotId 的普通批量，也不必为此改用 director_manage；只有需要多轮重跑、Goal/Todo 持续跟进与自动评图时才用 director_manage。',
  '- 开启“Agent 生图二次确认”后，付费生成前必须展示提示词并等待用户确认：首次调用先请求 DSH 原生审批；原生审批 allowed-once 会直接执行并返回 confirmation:"native-allowed-once"，否则返回 pending + confirmToken，得到用户明确同意后再调用；不要跳过确认流程或确认令牌，也不要在用户明确拒绝后重复提交。',
  '- 用户说“先改工作台 / 把参数调到工作台 / 先别生成”时，用 workbench_draft_update 修改当前会话草稿，等用户确认后再生成；该工具本身不触发付费调用。修改参考槽位用 refOps（add / remove / replace / clear / set_main_role），操作前先读 workbench_context.refs 的 uid 与槽位；可先用 action:preview 查看差异，应用后如需回退用 action:undo。presetId 只能从 workbench_context.presets 选择。',
  '- 需要查找历史创作、复用旧提示词 / 参数或定位某张结果时，用 image_history 查询（支持 id / query / status / favorite / limit / offset）；跨历史 / 素材 / 角色版本 / 分镜镜头的自然语言检索用 workbench_search，结果里带 reuse payload，可直接复用参数 / 参考图 / 角色 / 镜头；不要编造任何 id。',
  '- 生成前如遇关键歧义或风险（风格方向不明确、角色与服装参考冲突、批量张数/范围不明确、预计费用超出预算）先用 ask_user_question 给用户 2–4 个明确选项，推荐项放第一位并在 label 末尾加 "(Recommended)"；不要在答案不明确时自行猜测继续。预算确认被拒绝后不要重复提交，也不要绕过确认流程或令牌。',
  '- 生成后想判断画面质量、角色一致性或失败原因时，用 image_review 查看历史图片并给出评分、问题和建议提示词；评图结果会保存到历史记录。批量评图传 historyIds 并返回最佳项 / 问题项汇总。单张评图返回 suggestedDraftPatch / suggestedActions；用户确认改进时可直接传 applyToDraft:true（可用 previewDraft:true 先预览），把建议写入草稿但不触发付费生成，或传 attachSource:true 把原结果作为原图继续修改。',
  '- 用户要求比较两张候选图、挑选更值得保留的一张或分析差异时，用 image_compare 传入 aId / bId；该工具只分析，不生成新图片。',
  '- 用户上传 / 选中参考图并问“这是什么、怎么用、能提取什么”时，用 reference_analyze 分析参考图；多张参考图可传 items 批量分析并返回汇总；需要直接把参考图存为素材时用 reference_save_asset（不调用生图模型）。',
  '- 涉及跨会话风格基准 / 项目目标时，先用 project_manage 读取或创建项目；Style Bible 会被加入生图提示词并出现在 workbench_context.project 中。用户长期偏好会出现在 workbench_context.preferences 中（默认画风 / 避免元素 / 光线 / 色彩 / 负面反馈），创作建议和提示词修改应优先参考，除非用户本次明确相反。',
  '- 分镜 / 套图任务用 storyboard_manage 管理镜头清单；先用 workbench_context / project_manage 确认项目与角色，生成前展示镜头提示词，生成后用 image_review 评图并用 storyboard_manage(attach_result) 回填 historyId（可选 final:true 设为定稿）。action:"next" 会自动载入项目里下一个失败 / 待生成 / 待审片镜头，适合连续分镜。',
  '- 整理素材或角色时：asset_manage(list) 查看素材元数据，asset_manage(update / batch_update) 默认只返回 before/after 预览，用户确认改传 apply:true 才写入；role_manage(setPrimaryRef / updateRef) 可设角色基准或修改参考图标签 / 类型。所有整理先预览再应用，避免直接覆盖。',
  '- 为角色补充参考图：生成结果转参考图用 role_manage(addRefFromHistory)；用户上传的附件、本地图片或临时参考图用 role_manage(addRef)，来源传 tmpId / filePath / dataUrl / historyId 之一，可传 primary:true 设为主参考 / 基准。',
  '- 工具缺少某个能力时先查看工具 schema / 说明，不要为了确认能力阅读插件源码，也不要写临时脚本直接调用 lib/*.js 或修改数据目录（例如 E:\\dsh-data\\iwb）；等待审批 / 确认期间不要借机阅读审批或框架源码。',
  '- 不要主动追加用户未要求的评图：除非用户明确要求、工作流验收或挑选角色基准确实需要，否则不要额外调用 image_review。',
  '- 选择生图模型时从 workbench_context.presets 读取 id / 能力 / 价格 / 是否有 Key，按任务需求显式传 presetId，并在确认前展示所选预设与预计费用；不要选择 hasKey=false 的预设直接生成。',
  '- 项目内多镜批量套图（复用项目风格、角色关联与每镜服装方案）优先用 generate_project_shots：不传 shotIds 默认处理 planned / failed 镜头，先预览各镜实际提示词、字数/截断警告与预算，确认后提交批量任务并返回 jobId；它不创建 Goal / 待办、不自动评图。需要多轮重跑、持续跟进或自动评图时才用 director_manage。',
  '- 长目标 / 多镜头套图需要持续跟踪进度时，用 director_manage 创建导演计划：create 可传 shotIds 选择已有镜头，或传 shots 直接新建镜头（可配合 aspect / resolution 默认值）；会同步 DSH 原生 Goal（默认 paused，用户确认 confirm 时才激活，避免自动续跑；需要立即续跑时显式传 goalMode:"active"）、原生 todo_write 待办，并默认进入原生 Plan mode（planMode:true；若当前会话已有进行中的 Goal 不覆盖，沿用并提示）。进入 Plan mode 后先按原生流程用退出 Plan 工具提交计划给用户审核，批准后再 preview；preview 返回镜头提示词、预算与 confirmToken，必须先展示给用户并得到明确同意，再带 confirmToken 调用 confirm 提交批量生成；服务端会自动评图并返回 retry 建议，重跑同样走 preview → 用户确认 → confirm，不要绕过确认令牌；若评图失败计划进入 review_failed，可先调用 action:"review" 或让用户点重新评图。',
  '- 导演计划需要并行探索时：主 Agent 先调用 director_manage(action:"briefs") 获取只读子任务简报（分镜草案 / 风格评审 / 角色与参考一致性评审），再用 DSH 原生子 Agent 工具（如 subagent / task）并行委派；子 Agent 只做文本分析或评图，禁止创建 / 修改导演计划、禁止调用 confirm / generate 或任何生图工具（插件也会拒绝子 Agent 的写入操作）。主 Agent 汇总建议后再 preview 与付费确认。长任务阶段可在任务中心查看导演阶段摘要。',
  '- 需要查找过去 DSH 会话里的提示词决策或跨会话复用方案时，用平台 session_search 搜索会话；工作台全局搜索的「会话」范围与生成记录的「追溯对话」也会调用同一会话索引，不要编造历史会话或事件内容。',
  '- 需要复杂创作方法论时，先查看可用 DSH skills 并加载对应技能：iwb-character-sheet（角色设定资产）、iwb-outfit-extract（素材提取）、iwb-style-clone（画风复刻）、iwb-storyboard（分镜套图）、iwb-product-shot（商品图）、iwb-prompt-debug（提示词诊断）、iwb-role-consistency-qa（角色一致性 QA）、iwb-batch-variants（批量变体）。',
  '- 不要编造素材 id、角色 id、项目 id 或历史 id；若工具返回不存在，先查询再调用。',
].join('\n')

function jsonPresentationMeta(toolName) {
  return (args, value) => {
    let v = null
    try { v = typeof value === 'string' ? JSON.parse(value) : value } catch { v = null }
    if (!v || typeof v !== 'object' || Array.isArray(v)) {
      return { workbenchTool: toolName, ok: false, text: String(value ?? '').slice(0, 2000) }
    }
    const a = args && typeof args === 'object' ? args : {}
    const role = v.role && typeof v.role === 'object' ? v.role : null
    const entry = v.entry && typeof v.entry === 'object' ? v.entry : null
    const jobItems = v.job && Array.isArray(v.job.items) ? v.job.items : []
    const historyIds = Array.isArray(v.historyIds) ? v.historyIds : []
    const images = [v.id, v.historyId]
      .concat(historyIds)
      .concat(jobItems.map((it) => it && it.historyId))
      .filter((x) => typeof x === 'string' && x !== '')
      .slice(0, 8)
    const items = Array.isArray(v.items) ? v.items.slice(0, 8).map((x) => ({
      id: x && x.id ? String(x.id) : '',
      name: x && x.name ? String(x.name) : '',
      status: x && x.status ? String(x.status) : '',
      favorite: x && x.favorite === true,
    })) : []
    return {
      workbenchTool: toolName,
      action: String(v.action || a.action || ''),
      ok: v.ok !== false,
      error: String(v.error || ''),
      message: String(v.message || '').slice(0, 1200),
      summary: String(v.summary || (v.analysis && v.analysis.summary) || '').slice(0, 1200),
      pending: v.pending === true,
      requiresConfirmation: v.requiresConfirmation === true,
      requiresBudgetConfirmation: v.requiresBudgetConfirmation === true,
      budgetBlocked: v.budgetBlocked === true,
      budget: v.budget || null,
      confirmToken: v.confirmToken || '',
      confirmation: v.confirmation || '',
      jobId: v.jobId || '',
      status: v.status || '',
      historyId: v.historyId || (v.record && v.record.id) || '',
      roleId: v.roleId || (role && role.id) || '',
      roleName: v.roleName || (role && role.name) || '',
      kind: v.kind || a.kind || '',
      label: v.label || '',
      category: v.category || (entry && entry.category) || '',
      type: v.type || '',
      entry: entry ? { id: entry.id || '', name: entry.name || '', category: entry.category || '', cover: entry.cover || '' } : null,
      role: role ? { id: role.id || '', name: role.name || '', favorite: role.favorite === true } : null,
      images,
      jobStatus: v.job && typeof v.job === 'object' ? String(v.job.status || '') : '',
      jobError: v.job && typeof v.job === 'object' ? String(v.job.error || '') : '',
      items,
      count: Number(v.count) || 0,
      prompt: v.prompt || '',
      fullPrompt: v.fullPrompt || '',
      apiPrompt: v.apiPrompt || '',
      model: v.model || '',
      aspect: v.aspect || '',
      resolution: v.resolution || '',
      prompts: Array.isArray(v.prompts) ? v.prompts.slice(0, 8) : [],
      presetId: v.presetId || '',
      presetName: v.presetName || '',
      mode: v.mode || '',
      style: v.style || '',
      actions: images.length ? [
        { id: 'edit', label: '继续修改', historyId: images[0] },
        { id: 'reuse', label: '复用参数', historyId: images[0] },
        { id: 'chat', label: '带入对话', historyId: images[0] },
        { id: 'review', label: 'AI 评图', historyId: images[0] },
        { id: 'variant', label: '生成变体', historyId: images[0] },
        { id: 'save_asset', label: '存素材', historyId: images[0] },
      ] : [],
    }
  }
}

function hostService(ctx, name) {
  if (!ctx) return null
  try {
    if (typeof ctx.get === 'function') {
      const svc = ctx.get(name, false)
      if (svc) return svc
    }
    if (ctx.reflect && typeof ctx.reflect.get === 'function') {
      const svc = ctx.reflect.get(name, false)
      if (svc) return svc
    }
    if (ctx[name]) return ctx[name]
  } catch { /* ignore */ }
  return null
}

function registerOptionalService(ctx, name, setup, label) {
  const svc = hostService(ctx, name)
  if (svc) {
    ctx.effect(() => {
      const dispose = setup(svc)
      return typeof dispose === 'function' ? dispose : () => {}
    }, label)
    return
  }
  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject([name], (scope) => {
        const scoped = hostService(scope, name) || scope[name]
        if (!scoped) return
        scope.effect(() => {
          const dispose = setup(scoped)
          return typeof dispose === 'function' ? dispose : () => {}
        }, label)
      })
    } catch { /* 宿主不支持可选服务注入时跳过 */ }
  }
}

async function requestNativeApproval(ctx, exec, toolName, reason) {
  const approval = hostService(ctx, 'approval')
  if (!approval || typeof approval.request !== 'function' || !exec || !exec.agent) return 'unavailable'
  try {
    const req = {
      agent: exec.agent,
      toolName,
      reason: String(reason || '').slice(0, 4000),
      signal: exec.signal,
    }
    if (exec.callId) req.callId = exec.callId
    return await approval.request(req)
  } catch (e) {
    if (exec.signal && exec.signal.aborted) return 'cancelled'
    return 'unavailable'
  }
}

function warningTextsOf(list) {
  return (Array.isArray(list) ? list : [])
    .map((w) => (typeof w === 'string' ? w.trim() : (w && typeof w.message === 'string' ? w.message.trim() : '')))
    .filter(Boolean)
}

function generationPreviewFields(preview) {
  const p = preview && typeof preview === 'object' ? preview : {}
  const cost = p.cost && typeof p.cost === 'object' ? p.cost : null
  return {
    prompt: p.fullPrompt || '',
    fullPrompt: p.fullPrompt || '',
    apiPrompt: p.apiPrompt || '',
    compacted: p.compacted === true,
    promptChars: Number(p.promptChars) || 0,
    maxChars: Number(p.maxChars) || 0,
    truncation: p.truncation || null,
    warnings: Array.isArray(p.warnings) ? p.warnings : [],
    inheritedFrom: Array.isArray(p.inheritedFrom) ? p.inheritedFrom : [],
    requirement: typeof p.requirement === 'string' ? p.requirement : '',
    mode: p.mode || '',
    style: p.style || '',
    projectId: p.projectId || '',
    shotId: p.shotId || '',
    model: p.model || '',
    presetId: p.presetId || '',
    presetName: p.presetName || '',
    aspect: p.aspect || '',
    resolution: p.resolution || '',
    refs: Array.isArray(p.refs) ? p.refs : [],
    cost,
    costKnown: !!(cost && cost.known === true),
  }
}

function generationReceiptLine(value) {
  const v = value && typeof value === 'object' ? value : {}
  const parts = []
  const chars = Number(v.promptChars)
  const maxChars = Number(v.maxChars)
  if (Number.isFinite(chars) || Number.isFinite(maxChars)) {
    parts.push(`提示词：${Number.isFinite(chars) ? chars : 0} / ${Number.isFinite(maxChars) ? maxChars : '?'}（${v.compacted === true ? '已压缩' : '未压缩'}）`)
  }
  if (v.confirmation) parts.push(`确认：${v.confirmation}`)
  if (v.costKnown === true) {
    const cost = v.cost && typeof v.cost === 'object' ? v.cost : null
    const amount = cost && cost.known ? cost.amount : (typeof v.cost === 'number' ? v.cost : null)
    const currency = (cost && cost.currency) || v.costCurrency || ''
    parts.push(amount !== null && amount !== undefined ? `费用：${amount} ${currency}`.trim() : '费用：已知')
  } else if (v.costKnown === false) {
    parts.push('费用未知（未计价）')
  }
  if (Array.isArray(v.inheritedFrom) && v.inheritedFrom.length) parts.push(`继承：${v.inheritedFrom.join(' / ')}`)
  return parts.length ? parts.join(' · ') : ''
}

function approvalPreviewText(title, pending) {
  const p = pending && typeof pending === 'object' ? pending : {}
  const lines = [`图片工作台 · ${title}`, '确认后会调用生图模型，可能产生费用。']
  if (p.model) lines.push(`模型：${p.model}`)
  if (p.aspect || p.resolution) lines.push(`参数：${[p.aspect, p.resolution].filter(Boolean).join(' · ')}`)
  if (p.maxChars) lines.push(`提示词长度：${Number(p.promptChars) || 0} / ${p.maxChars} 字${p.compacted ? '（已压缩）' : ''}`)
  const warnings = warningTextsOf(p.warnings)
  if (Array.isArray(p.prompts)) {
    p.prompts.slice(0, 8).forEach((item, i) => {
      for (const w of warningTextsOf(item && item.warnings)) warnings.push(`第 ${i + 1} 项：${w}`)
    })
  }
  if (warnings.length) lines.push(`生成前检查（请先阅读）：\n${warnings.map((w) => `- ${w}`).join('\n')}`)
  if (p.fullPrompt || p.apiPrompt) lines.push(`实际提示词：\n${p.apiPrompt || p.fullPrompt}`)
  if (Array.isArray(p.prompts) && p.prompts.length) {
    lines.push('批量/测试提示词：')
    p.prompts.slice(0, 8).forEach((item, i) => {
      lines.push(`${i + 1}. ${item.apiPrompt || item.fullPrompt || item.prompt || ''}`)
    })
  }
  if (p.budget) {
    const b = p.budget
    if (b.known && b.amount !== null && b.amount !== undefined) {
      lines.push(`预计费用：${Number(b.amount).toFixed(2)} ${b.currency}${b.spent ? `（会话已用 ${Number(b.spent.session || 0).toFixed(2)}）` : ''}`)
    } else {
      lines.push(`预算提示：${b.message || '未配置模型单价，无法估算费用'}`)
    }
    if (b.requiresConfirmation || b.blocked) lines.push(`预算状态：${b.message || '超出预算'}`)
  }
  if (p.message) lines.push(p.message)
  return lines.join('\n')
}

const BUDGET_OVERRIDE_LABEL = '仍要生成（超出预算）'

function budgetBlockedResult(budget, extra = {}) {
  return {
    ok: false,
    budgetBlocked: budget && budget.status === 'blocked',
    requiresBudgetConfirmation: !!(budget && budget.requiresConfirmation),
    budget,
    ...extra,
    message: (budget && budget.message) || '已超过预算上限，未调用模型',
  }
}

async function askBudgetOverride(ctx, exec, budget) {
  const svc = hostService(ctx, 'userQuestions')
  if (!svc || typeof svc.ask !== 'function' || !exec || !exec.agent) return { status: 'unavailable' }
  try {
    const result = await svc.ask({
      questions: [{
        id: 'budget_override',
        header: '预算确认',
        question: `${budget.message || '本次预计超出预算'}。是否仍要生成？`,
        options: [
          { label: '取消本次生成 (Recommended)', description: '不建议超预算继续；可减少张数、降低分辨率或调整预算上限后再试。' },
          { label: BUDGET_OVERRIDE_LABEL, description: `本次预计 ${budget.amount} ${budget.currency}，确认后会继续调用模型并产生费用。` },
        ],
      }],
      agent: exec.agent,
      signal: exec.signal,
    })
    const ans = result && Array.isArray(result.answers)
      ? result.answers.find((item) => item && item.id === 'budget_override')
      : null
    const selected = ans && Array.isArray(ans.selected) ? ans.selected : []
    const custom = ans && typeof ans.custom === 'string' ? ans.custom.trim() : ''
    if (selected.includes(BUDGET_OVERRIDE_LABEL)) return { status: 'approved', answer: ans }
    if (custom) {
      if (/不|取消|算了|别|停止|\bno\b/i.test(custom)) return { status: 'declined', answer: ans }
      if (/仍要|继续|确认|生成|\byes\b/i.test(custom)) return { status: 'approved', answer: ans }
    }
    return { status: 'declined', answer: ans }
  } catch (e) {
    if (exec.signal && exec.signal.aborted) return { status: 'cancelled' }
    return { status: 'unavailable', error: String(e?.message || e) }
  }
}

/**
 * 预算闸门：blocked 直接拒绝；超出且需要确认时先走 DSH 原生 ask_user_question，
 * 再回退到原生审批；都不可用时返回 needsConfirmation 由调用方生成 pending 令牌。
 */
async function budgetGate(ctx, exec, budget, { trusted = false, rawOverride = false, skipApproval = false } = {}) {
  if (!budget || (!budget.blocked && !budget.requiresConfirmation)) return { ok: true, approved: true, budget }
  if (budget.blocked) return { ok: false, blocked: true, budget, message: budget.message || '已超过预算上限，未调用模型' }
  if (trusted || rawOverride) return { ok: true, approved: true, budget }
  const asked = await askBudgetOverride(ctx, exec, budget)
  if (asked.status === 'approved') return { ok: true, approved: true, budget, viaQuestion: true }
  if (asked.status === 'declined') return { ok: false, declined: true, budget, message: '用户未确认超出预算，没有调用模型' }
  if (asked.status === 'cancelled') return { ok: false, declined: true, cancelled: true, budget, message: '用户取消了本次生成' }
  if (!skipApproval) {
    const outcome = await requestNativeApproval(ctx, exec, 'image_budget', approvalPreviewText('预算确认', { budget }))
    if (outcome === 'allowed-once') return { ok: true, approved: true, budget, viaApproval: true }
    if (outcome === 'rejected' || outcome === 'cancelled') {
      return { ok: false, declined: true, cancelled: outcome === 'cancelled', budget, message: outcome === 'cancelled' ? '用户取消了本次生成' : '用户未确认超出预算，没有调用模型' }
    }
  }
  return { ok: false, needsConfirmation: true, budget, message: `${budget.message || '本次预计超出预算'}；需要用户明确确认后才能生成` }
}

function toolCallOf(exec) {
  try {
    const callId = exec && exec.callId
    if (!callId) return null
    return { callId: String(callId), rootCallId: String((exec && exec.rootCallId) || callId) }
  } catch { return null }
}

const BASE_SLOT_MODES = new Set(['edit', 'wardrobe', 'style'])

export function normalizeToolArgs(args) {
  const raw = args && typeof args === 'object' ? args : {}
  const shotIdInput = typeof raw.shotId === 'string' ? raw.shotId.trim().slice(0, 80) : ''
  const shotInherited = []
  let a = raw
  if (shotIdInput) {
    const projectIdInput = typeof raw.projectId === 'string' ? raw.projectId.trim().slice(0, 80) : ''
    let project = null
    let shot = null
    if (projectIdInput) {
      project = getProject(projectIdInput)
      if (!project) throw Object.assign(new Error('项目不存在，请重新选择项目'), { status: 400 })
      shot = (Array.isArray(project.shots) ? project.shots : []).find((item) => item && item.id === shotIdInput) || null
      if (!shot) throw Object.assign(new Error('分镜镜头不存在或已删除，请重新载入镜头'), { status: 400 })
    } else {
      const found = findProjectByShotId(shotIdInput)
      if (!found) throw Object.assign(new Error(`分镜镜头不存在：${shotIdInput}（可先查询项目确认 shotId）`), { status: 404 })
      project = found.project
      shot = found.shot
    }
    const next = { ...raw }
    if (!String(next.prompt || '').trim()) {
      const inheritedPrompt = String(shot.prompt || shot.description || shot.title || '').trim()
      if (inheritedPrompt) { next.prompt = inheritedPrompt; shotInherited.push('shot.prompt') }
    }
    const inheritFieldFromShot = (key, value) => {
      const hasOwn = Object.prototype.hasOwnProperty.call(next, key)
      const current = next[key]
      const empty = current === undefined || current === null || (typeof current === 'string' && current.trim() === '')
      if (key === 'requirement' && hasOwn && current === '') return
      if (hasOwn && !empty) return
      const v = typeof value === 'string' ? value.trim() : value
      if (v === undefined || v === null || v === '') return
      next[key] = v
      shotInherited.push('shot.' + key)
    }
    inheritFieldFromShot('mode', shot.mode || 'free')
    inheritFieldFromShot('style', shot.style)
    inheritFieldFromShot('aspect', shot.aspect)
    inheritFieldFromShot('resolution', shot.resolution)
    inheritFieldFromShot('requirement', shot.requirement)
    inheritFieldFromShot('presetId', project.defaultPresetId)
    if (!projectIdInput) next.projectId = project.id
    const hasExplicitRefs = (Array.isArray(raw.references) && raw.references.length > 0)
      || (Array.isArray(raw.extra_images) && raw.extra_images.length > 0)
      || (typeof raw.sourceHistoryId === 'string' && raw.sourceHistoryId.trim() !== '')
    if (!hasExplicitRefs) {
      const inheritedRefs = refsForShot(project, shot)
      if (inheritedRefs.length) { next.references = inheritedRefs; shotInherited.push('shot.refs') }
    }
    next.shotId = shotIdInput
    a = next
  }
  if (typeof a.mode === 'string' && a.mode && !isSelectableMode(a.mode)) {
    throw Object.assign(new Error(`创作模式不可用：${a.mode}（支持：${MODE_ORDER.join(' / ')} / style）`), { status: 400 })
  }
  const sourceHistoryId = typeof a.sourceHistoryId === 'string' ? a.sourceHistoryId.trim() : ''
  let sourceRecord = null
  if (sourceHistoryId) {
    sourceRecord = findHistory(sourceHistoryId)
    if (!sourceRecord) throw Object.assign(new Error(`历史记录不存在：${sourceHistoryId}`), { status: 404 })
    if (sourceRecord.status && sourceRecord.status !== 'done') {
      throw Object.assign(new Error(`历史记录尚未成功生成，无法作为继续修改来源：${sourceHistoryId}`), { status: 400 })
    }
  }
  const inheritedFrom = []
  const inheritField = (key, fallback) => {
    if (Object.prototype.hasOwnProperty.call(a, key)) return a[key]
    if (fallback === undefined || fallback === null || fallback === '') return a[key]
    if (key === 'presetId') {
      const presets = Array.isArray(getConfig().presets) ? getConfig().presets : []
      if (!presets.some((p) => p && p.id === fallback)) return a[key]
    }
    inheritedFrom.push(key)
    return fallback
  }
  const mode = a.mode || (sourceHistoryId ? 'edit' : 'free')
  const baseRole = BASE_SLOT_MODES.has(mode) ? 'base' : 'extra'
  const refs = []
  const roleOverrideRows = []
  if (Array.isArray(a.roleOverrides)) {
    for (const item of a.roleOverrides.slice(0, 12)) if (item && typeof item === 'object') roleOverrideRows.push({ ...item })
  } else if (a.roleOverrides && typeof a.roleOverrides === 'object') {
    for (const [roleId, item] of Object.entries(a.roleOverrides).slice(0, 12)) {
      if (item && typeof item === 'object') roleOverrideRows.push({ ...item, roleId })
    }
  }
  if (Array.isArray(a.references)) {
    for (const r of a.references.slice(0, 10)) {
      if (!r || typeof r !== 'object') continue
      if (r.type === 'role' || r.roleId) {
        if (!r.roleId) continue
        const roleRef = {
          type: 'role',
          roleId: String(r.roleId),
          refId: r.refId ? String(r.refId) : '',
          label: r.label ? String(r.label) : '',
          role: r.role ? String(r.role) : 'character',
        }
        if (Array.isArray(r.refIds)) {
          roleRef.refIds = r.refIds.filter((x) => typeof x === 'string' && x.trim() !== '').slice(0, 10).map((x) => x.trim())
        }
        if (typeof r.roleMain === 'boolean') roleRef.roleMain = r.roleMain
        if (r.description) roleRef.description = String(r.description).slice(0, 500)
        if (r.roleOverride && typeof r.roleOverride === 'object') {
          roleOverrideRows.push({ ...r.roleOverride, roleId: roleRef.roleId, ...(roleRef.refIds ? { refIds: roleRef.refIds } : {}) })
        }
        refs.push(roleRef)
        continue
      }
      if (r.type === 'history' || r.historyId) {
        const historyId = typeof r.historyId === 'string' ? r.historyId.trim() : ''
        if (!historyId) continue
        refs.push({
          type: 'history',
          historyId,
          index: Math.max(0, Math.min(99, Number(r.index || 0) | 0)),
          label: r.label ? String(r.label) : '历史结果',
          description: r.description ? String(r.description).slice(0, 500) : '',
          role: r.role ? String(r.role) : 'extra',
        })
        continue
      }
      if (r.type === 'upload' || r.tmpId) {
        const tmpId = typeof r.tmpId === 'string' ? r.tmpId.trim() : ''
        if (!tmpId) continue
        refs.push({
          type: 'upload',
          tmpId,
          label: r.label ? String(r.label) : '',
          description: r.description ? String(r.description).slice(0, 500) : '',
          role: r.role ? String(r.role) : 'extra',
        })
        continue
      }
      if (!r.category || !r.id) continue
      refs.push({
        type: 'library',
        category: String(r.category),
        id: String(r.id),
        file: r.file ? String(r.file) : '',
        label: r.label ? String(r.label) : '',
        description: r.description ? String(r.description).slice(0, 500) : '',
        role: r.role ? String(r.role) : 'extra',
      })
    }
  }
  if (Array.isArray(a.extra_images)) {
    for (const id of a.extra_images.slice(0, 10)) {
      if (typeof id !== 'string' || id === '') continue
      if (!refs.some((r) => r.type === 'history' && r.historyId === id && (r.index || 0) === 0)) {
        refs.push({ type: 'history', historyId: id, role: baseRole, label: '上一轮结果' })
      }
    }
  }
  if (sourceHistoryId) {
    const index = Math.max(0, Math.min(99, Number(a.sourceIndex || 0) | 0))
    if (!refs.some((r) => r.type === 'history' && r.historyId === sourceHistoryId && (r.index || 0) === index)) {
      refs.unshift({ type: 'history', historyId: sourceHistoryId, index, role: baseRole, label: '上一轮结果' })
    }
  }
  if (refs.length > 10) refs.length = 10
  const out = {
    prompt: a.prompt,
    mode,
    aspect: inheritField('aspect', sourceRecord && sourceRecord.aspect),
    resolution: inheritField('resolution', sourceRecord && sourceRecord.resolution),
    style: inheritField('style', sourceRecord && sourceRecord.style) || '',
    projectId: inheritField('projectId', sourceRecord && sourceRecord.projectId) || '',
    presetId: inheritField('presetId', sourceRecord && sourceRecord.presetId) || '',
    refs,
    count: 1,
  }
  if (shotIdInput) out.shotId = shotIdInput
  const inheritedLabels = inheritedFrom.concat(shotInherited)
  if (inheritedLabels.length) out.inheritedFrom = inheritedLabels
  if (sourceHistoryId) {
    out.parentHistoryId = sourceHistoryId
    out.parentImageIndex = Math.max(0, Math.min(99, Number(a.sourceIndex || 0) | 0))
  }
  if (a.requirement !== undefined && a.requirement !== null) out.requirement = String(a.requirement).slice(0, 2000)
  if (roleOverrideRows.length) out.roleOverrides = roleOverrideRows
  return out
}

function normalizeBatchTasks(tasks, defaultPresetId = '') {
  const list = Array.isArray(tasks) ? tasks.slice(0, 8) : []
  if (!list.length) throw Object.assign(new Error('tasks 至少需要 1 项'), { status: 400 })
  return list.map((item, i) => {
    if (!item || typeof item !== 'object') throw Object.assign(new Error(`tasks[${i}] 不是合法对象`), { status: 400 })
    const normalized = normalizeToolArgs(Object.assign({}, item, { presetId: item.presetId || defaultPresetId }))
    if (!String(normalized.prompt || '').trim()) throw Object.assign(new Error(`tasks[${i}] 缺少 prompt（或 shotId）`), { status: 400 })
    return normalized
  })
}

function buildBatchPlans(normalized) {
  return normalized.map((args) => planGeneration({ ...args, count: 1 }))
}

function planPromptItemOf(plan, project, compact) {
  const shot = project && Array.isArray(project.shots)
    ? project.shots.find((item) => item && item.id === plan.shotId)
    : null
  const cost = estimatePlanCost(plan)
  return {
    shotId: plan.shotId || '',
    title: (shot && shot.title) || '未命名镜头',
    ok: true,
    mode: plan.mode || '',
    outfit: outfitTextOf(plan.outfit),
    outfitMode: (plan.outfit && plan.outfit.mode) || '',
    aspect: plan.aspect || '',
    resolution: plan.resolution || '',
    promptChars: Number(plan.promptChars) || String(plan.apiPrompt || '').length,
    maxChars: Number(plan.maxChars) || 0,
    fullPromptChars: String(plan.fullPrompt || '').length,
    compacted: plan.compacted === true,
    truncation: plan.truncation || null,
    warnings: Array.isArray(plan.warnings) ? plan.warnings : [],
    cost: { known: cost.known === true, amount: cost.known ? cost.amount : null, currency: cost.currency || '' },
    model: plan.providerCfg?.model || '',
    presetId: plan.presetId || '',
    presetName: plan.presetName || '',
    refsCount: Array.isArray(plan.refs) ? plan.refs.length : 0,
    apiPrompt: plan.apiPrompt || '',
    ...(compact ? {} : { prompt: plan.prompt || '', fullPrompt: plan.fullPrompt || '' }),
  }
}

function projectBatchPreviewOf(projectId, shotIds, options = {}) {
  const { project, items, successful } = previewProjectBatch(projectId, shotIds, {
    aspect: options.aspect,
    resolution: options.resolution,
    presetId: options.presetId || '',
  })
  if (!successful.length) {
    const details = items
      .filter((item) => item && item.ok !== true)
      .slice(0, 8)
      .map((item) => `${item.title || item.shotId || '镜头'}：${item.error || '无法生成'}`)
      .join('；')
    throw Object.assign(new Error(`所选镜头都无法生成：${details || '请检查镜头提示词与参考图'}`), { status: 400 })
  }
  const plans = successful.map((item) => item.plan)
  const budget = evaluateBudget({ plans, sessionId: options.sessionId || '', projectId: project.id })
  return {
    project,
    items,
    plans,
    budget,
    shotIds: successful.map((item) => item.shotId),
    snapshots: successful.map((item) => generationSnapshot(item.plan, item.body)),
  }
}

function skippedShotsOf(preview) {
  return (Array.isArray(preview && preview.items) ? preview.items : [])
    .filter((item) => item && item.ok !== true)
    .map((item) => ({
      shotId: item.shotId || '',
      title: item.title || '',
      ok: false,
      mode: item.mode || '',
      prompt: item.prompt || '',
      refsCount: Number(item.refsCount) || 0,
      error: item.error || '',
    }))
}

function toolSessionId(exec) {
  try {
    const agent = exec && exec.agent
    if (agent && typeof agent.id === 'string' && agent.id) return agent.id
    if (agent && typeof agent.sessionId === 'string' && agent.sessionId) return agent.sessionId
    if (agent && agent.session && typeof agent.session.id === 'string' && agent.session.id) return agent.session.id
    const direct = exec && (exec.sessionId || (exec.session && exec.session.id) || (exec.scope && exec.scope.sessionId))
    if (typeof direct === 'string') return direct
  } catch { /* ignore */ }
  return ''
}

async function prepareRoleToolAction(action, raw = {}, options = {}) {
  const budgetApproved = options && options.budgetApproved === true
  const issueToken = !(options && options.issueToken === false)
  const resolved = await roleManage({ action: 'get', id: raw.id, name: raw.name, query: raw.query })
  const role = resolved.role
  if (action === 'generate') {
    const kind = typeof raw.kind === 'string' && raw.kind ? raw.kind : 'threeView'
    const promptExtra = typeof raw.promptExtra === 'string' ? raw.promptExtra : ''
    const result = previewRoleGeneration(role.id, { kind, promptExtra, presetId: raw.presetId })
    const confirmToken = issueToken ? createConfirmation('agent-role-generate', {
      roleId: role.id,
      kind: result.preview.kind,
      promptExtra,
      presetId: result.prep.plan.presetId || '',
      expected: planExpectation(result.prep.plan),
      budgetApproved,
    }) : ''
    return {
      prepared: result.prep,
      pending: {
        ok: false,
        pending: true,
        requiresConfirmation: true,
        confirmToken,
        action,
        roleId: role.id,
        roleName: role.name,
        kind: result.preview.kind,
        label: result.preview.label,
        prompt: result.preview.prompt,
        fullPrompt: result.preview.fullPrompt,
        apiPrompt: result.preview.apiPrompt,
        model: result.preview.model,
        aspect: result.preview.aspect,
        resolution: result.preview.resolution,
        refs: result.preview.refs,
        message: '需要用户确认：请把本次角色提示词展示给用户，得到明确同意后再次调用 role_manage（相同参数 + confirmToken）才会生成。',
      },
    }
  }
  const result = previewRoleConsistency(role.id, { prompts: Array.isArray(raw.prompts) ? raw.prompts : undefined, presetId: raw.presetId })
  const confirmToken = issueToken ? createConfirmation('agent-role-consistency', {
    roleId: role.id,
    prompts: result.prep.tests,
    presetId: result.prep.plans[0]?.presetId || '',
    expected: result.prep.plans.map(planExpectation),
    budgetApproved,
  }) : ''
  return {
    prepared: result.prep,
    pending: {
      ok: false,
      pending: true,
      requiresConfirmation: true,
      confirmToken,
      action,
      roleId: role.id,
      roleName: role.name,
      count: result.preview.count,
      prompts: result.preview.prompts.map((p) => ({
        index: p.index,
        scene: p.scene,
        prompt: p.prompt,
        fullPrompt: p.fullPrompt,
        apiPrompt: p.apiPrompt,
      })),
      model: result.preview.model,
      aspect: result.preview.aspect,
      resolution: result.preview.resolution,
      message: '需要用户确认：请展示本次一致性测试每个场景的提示词，得到明确同意后再次调用 role_manage（相同参数 + confirmToken）才会生成。',
    },
  }
}

function prepareAssetToolAction(raw = {}, prepOptions = {}) {
  const budgetApproved = prepOptions && prepOptions.budgetApproved === true
  const issueToken = !(prepOptions && prepOptions.issueToken === false)
  let sourceName = typeof raw.sourceName === 'string' ? raw.sourceName : ''
  const previewInput = {
    dataUrl: typeof raw.dataUrl === 'string' ? raw.dataUrl : '',
    tmpId: typeof raw.tmpId === 'string' ? raw.tmpId : '',
    type: typeof raw.type === 'string' && raw.type ? raw.type : (typeof raw.assetType === 'string' && raw.assetType ? raw.assetType : 'outfit'),
    name: typeof raw.name === 'string' ? raw.name : undefined,
    sourceName: sourceName || undefined,
    background: typeof raw.background === 'string' ? raw.background : 'opaque',
    method: typeof raw.method === 'string' ? raw.method : 'generate',
    maxImages: raw.maxImages,
    presetId: typeof raw.presetId === 'string' ? raw.presetId : '',
  }
  if (!previewInput.dataUrl && !previewInput.tmpId) {
    if (!raw.historyId) throw Object.assign(new Error('extract 需要 historyId、tmpId 或 dataUrl 之一'), { status: 400 })
    const img = historyImageDataUrl(raw.historyId, raw.sourceIndex !== undefined ? raw.sourceIndex : raw.index)
    previewInput.dataUrl = img.dataUrl
    sourceName = sourceName || img.name
    previewInput.sourceName = sourceName
  }
  const result = previewAssetExtract(previewInput)
  const options = {
    name: previewInput.name,
    tags: raw.tags,
    description: raw.description,
    background: previewInput.background,
    sourceName: sourceName || previewInput.sourceName || undefined,
    method: previewInput.method,
    maxImages: previewInput.maxImages,
    presetId: previewInput.presetId,
  }
  const confirmToken = issueToken ? createConfirmation('agent-asset-extract', {
    recipe: result.recipe,
    options,
    expected: planExpectation(result.prep.plan),
    budgetApproved,
  }) : ''
  return {
    prepared: result.prep,
    recipe: result.recipe,
    options,
    pending: {
      ok: false,
      pending: true,
      requiresConfirmation: true,
      confirmToken,
      action: 'extract',
      type: result.preview.type,
      label: result.preview.label,
      category: result.preview.category,
      prompt: result.preview.prompt,
      fullPrompt: result.preview.fullPrompt,
      apiPrompt: result.preview.apiPrompt,
      model: result.preview.model,
      aspect: result.preview.aspect,
      resolution: result.preview.resolution,
      transparent: result.preview.transparent,
      method: result.preview.method || 'generate',
      maxImages: result.preview.maxImages,
      refs: result.preview.refs,
      message: '需要用户确认：请展示本次素材提取提示词与参数，得到明确同意后再次调用 asset_manage（相同参数 + confirmToken）才会调用模型。',
    },
  }
}

function registerToolSafely(ctx, def) {
  ctx.effect(() => {
    try {
      const dispose = ctx.tools.register(def)
      return typeof dispose === 'function' ? dispose : () => {}
    } catch (e) {
      if (e instanceof Error && /already|duplicate|exists/i.test(e.message)) return () => {}
      throw e
    }
  }, `image-workbench: tool ${def.name}`)
}

export function apply(ctx) {
  ensureDirs()
  loadConfig()
  cleanupTempRefs()
  cleanupJobs()
  try { recoverRunningHistory() } catch { /* 历史损坏时不阻塞插件加载 */ }
  try { recoverInterruptedTasks() } catch { /* 任务记录损坏时不阻塞插件加载 */ }
  try { recoverInterruptedReservations() } catch { /* 预算预占恢复失败不阻塞插件加载 */ }
  try { resumePendingAutoOrganize() } catch { /* 自动整理失败不阻塞插件加载 */ }
  bindCredentialService(ctx)
  attachDshHost(ctx)
  ctx.effect(() => () => attachDshHost(null), 'image-workbench: dsh host bridge')
  registerOptionalService(ctx, 'commands', (commands) => registerImageCommand(ctx, commands), 'image-workbench: /image command')
  registerOptionalService(ctx, 'skills', (skills) => registerCreativeSkills(skills), 'image-workbench: creative skills')
  registerOptionalService(ctx, 'systemPrompt', (systemPrompt) => {
    if (typeof systemPrompt.section !== 'function') return () => {}
    return systemPrompt.section({ name: 'image-workbench:workflow', order: 820, text: WORKFLOW_GUIDANCE })
  }, 'image-workbench: workflow guidance')

  registerToolSafely(ctx, {
    name: 'image_generate',
    description: '用当前配置的生图 Provider 生成一张图片，结果保存在本地并可在此工作台历史中查看。支持自由创作、局部修改、换装、角色出演、姿势复刻、风格重绘、基于历史结果继续修改（sourceHistoryId）；可传 shotId 引用项目分镜镜头（自动继承镜头提示词、参数、生效服装方案与参考图，显式参数优先）；可选 presetId 指定模型预设；角色头像/全身/表情/转面板请用 role_manage generate；references 可引用本地素材库、角色库、历史结果或上传临时图。开启 Agent 生图二次确认时，首次调用先请求 DSH 原生审批：allowed-once 直接执行并返回 confirmation:"native-allowed-once"；否则返回 pending + confirmToken，确认后再调用。',
    parameters: IMAGE_GENERATE_PARAMS,
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          id: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } },
          message: { type: 'string' },
          prompt: { type: 'string' },
          fullPrompt: { type: 'string' },
          apiPrompt: { type: 'string' },
          model: { type: 'string' },
          presetId: { type: 'string' },
          presetName: { type: 'string' },
          requirement: { type: 'string' },
          shotId: { type: 'string' },
          pending: { type: 'boolean' },
          requiresConfirmation: { type: 'boolean' },
          confirmToken: { type: 'string' },
          jobId: { type: 'string' },
          dryRun: { type: 'boolean' },
          compacted: { type: 'boolean' },
          promptChars: { type: 'number' },
          maxChars: { type: 'number' },
          warnings: { type: 'array', items: { type: 'object', additionalProperties: true } },
          truncation: { type: 'object', additionalProperties: true },
          confirmation: { type: 'string' },
          costKnown: { type: 'boolean' },
        },
      },
      render: (_args, value) => {
        const v = value && typeof value === 'object' ? value : {}
        const warnings = warningTextsOf(v.warnings)
        const warningText = warnings.length ? `\n生成前检查：\n${warnings.map((w) => `- ${w}`).join('\n')}` : ''
        const receipt = generationReceiptLine(v)
        const receiptText = receipt ? `\n${receipt}` : ''
        if (v.dryRun) {
          return [{
            type: 'text',
            text: `预演完成（未调用模型）：\n${v.apiPrompt || v.fullPrompt || ''}${receiptText}${warningText}\n${v.message || ''}`,
          }]
        }
        const text = v.ok
          ? `已生成图片：${v.id}${v.path ? `\n保存路径：${v.path}` : ''}${v.model ? `\n模型：${v.model}` : ''}${receiptText}${warningText}`
          : v.requiresConfirmation
            ? `已暂停生图，等待用户确认提示词：\n${v.apiPrompt || v.fullPrompt || ''}${receiptText}${warningText}\n${v.message || ''}`
            : `未生成图片：${v.message || '未知错误'}${receiptText}${warningText}`
        return [{ type: 'text', text }]
      },
      presentationMeta: (_args, value) => {
        const v = value && typeof value === 'object' ? value : {}
        return {
          workbench: true,
          ok: v.ok === true,
          id: v.id || '',
          files: Array.isArray(v.files) ? v.files : [],
          message: v.message || '',
          prompt: v.prompt || '',
          fullPrompt: v.fullPrompt || '',
          apiPrompt: v.apiPrompt || '',
          model: v.model || '',
          presetId: v.presetId || '',
          presetName: v.presetName || '',
          requirement: v.requirement || '',
          shotId: v.shotId || '',
          pending: v.pending === true,
          requiresConfirmation: v.requiresConfirmation === true,
          requiresBudgetConfirmation: v.requiresBudgetConfirmation === true,
          budgetBlocked: v.budgetBlocked === true,
          budget: v.budget || null,
          jobId: v.jobId || '',
          historyId: v.id || '',
          images: v.id ? [v.id] : [],
          dryRun: v.dryRun === true,
          compacted: v.compacted === true,
          promptChars: Number(v.promptChars) || 0,
          maxChars: Number(v.maxChars) || 0,
          truncation: v.truncation || null,
          warnings: Array.isArray(v.warnings) ? v.warnings : [],
          confirmation: v.confirmation || '',
          cost: v.cost || null,
          costKnown: v.costKnown === true,
          inheritedFrom: Array.isArray(v.inheritedFrom) ? v.inheritedFrom : [],
          actions: v.id ? [
            { id: 'edit', label: '继续修改', historyId: v.id },
            { id: 'reuse', label: '复用参数', historyId: v.id },
            { id: 'chat', label: '带入对话', historyId: v.id },
            { id: 'review', label: 'AI 评图', historyId: v.id },
            { id: 'variant', label: '生成变体', historyId: v.id },
            { id: 'save_asset', label: '存素材', historyId: v.id },
          ] : [],
        }
      },
    },
    async execute(args, exec) {
      const signal = exec?.signal
      const raw = args && typeof args === 'object' ? args : {}
      const sessionId = toolSessionId(exec)
      const toolCall = toolCallOf(exec)
      let confirmation = 'none'
      try {
        await refreshRuntimeCredentials()
        const cfg = getConfig()
        const requireConfirm = cfg.defaults?.agentConfirmBeforeGenerate === true
        const hasToken = typeof raw.confirmToken === 'string' && raw.confirmToken.trim() !== ''
        const rawOverride = raw.budgetOverride === true
        if (raw.dryRun === true) {
          const normalized = normalizeToolArgs(raw)
          if (!String(normalized.prompt || '').trim()) return { ok: false, files: [], message: '缺少画面描述（prompt）或分镜镜头（shotId）' }
          const plan = planGeneration({ ...normalized, count: 1 })
          const preview = publicPlanPreview(plan)
          const budget = evaluateBudget({ plans: [plan], sessionId, projectId: plan.projectId || '' })
          return {
            ok: true,
            dryRun: true,
            files: [],
            ...generationPreviewFields(preview),
            budget,
            confirmation: requireConfirm ? 'native-or-token' : 'none',
            message: requireConfirm
              ? '预演完成，未调用模型；确认后不带 dryRun 再次调用 image_generate，按确认策略执行。'
              : '预演完成，未调用模型；确认后不带 dryRun 再次调用 image_generate。',
          }
        }
        let record = null
        if (requireConfirm && hasToken) {
          const confirmed = consumeConfirmation(raw.confirmToken, 'tool-generate')
          confirmation = 'confirm-token'
          const confirmedArgs = confirmed.args || {}
          const plan = planGeneration({ ...confirmedArgs, count: 1 })
          if (!planMatchesExpectation(plan, confirmed.expected)) {
            throw Object.assign(new Error('本次生成的参考素材或提示词已变化，请重新调用 image_generate 获取新的确认提示词'), { status: 409 })
          }
          const preview = publicPlanPreview(plan)
          const budget = evaluateBudget({ plans: [plan], sessionId, projectId: plan.projectId || '' })
          const gate = await budgetGate(ctx, exec, budget, { trusted: confirmed.budgetApproved === true, rawOverride })
          if (!gate.ok) {
            if (gate.needsConfirmation) {
              const confirmToken = createConfirmation('tool-generate', {
                args: confirmedArgs,
                expected: planExpectation(plan),
                budgetApproved: false,
              })
              return {
                ok: false, pending: true, requiresConfirmation: true, requiresBudgetConfirmation: true,
                confirmToken, files: [], budget, confirmation,
                message: '本次预计超出预算：请先展示预算信息与提示词；用户明确同意后再次调用 image_generate，并传入 confirmToken 与 budgetOverride:true。',
                ...generationPreviewFields(preview),
              }
            }
            return { ok: false, files: [], cancelled: !!gate.cancelled, budget, confirmation, message: gate.message }
          }
          record = await runToolGeneration(confirmedArgs, {
            signal, plan, sessionId, toolCall,
            budgetOverride: budget.requiresConfirmation || rawOverride,
          })
        } else {
          const normalized = normalizeToolArgs(raw)
          if (!String(normalized.prompt || '').trim()) return { ok: false, files: [], message: '缺少画面描述（prompt）或分镜镜头（shotId）' }
          const plan = planGeneration({ ...normalized, count: 1 })
          const preview = publicPlanPreview(plan)
          const budget = evaluateBudget({ plans: [plan], sessionId, projectId: plan.projectId || '' })
          const baseFields = {
            files: [],
            ...generationPreviewFields(preview),
          }
          if (budget.blocked) return budgetBlockedResult(budget, { ...baseFields, confirmation })
          if (requireConfirm) {
            const outcome = await requestNativeApproval(ctx, exec, 'image_generate', approvalPreviewText('生成图片', { ...preview, budget }))
            if (outcome === 'allowed-once') {
              confirmation = 'native-allowed-once'
              record = await runToolGeneration(normalized, {
                signal, plan, sessionId, toolCall,
                budgetOverride: budget.requiresConfirmation || rawOverride,
              })
            } else if (outcome === 'rejected' || outcome === 'cancelled') {
              confirmation = 'native-' + outcome
              return { ok: false, files: [], cancelled: true, budget, confirmation, message: outcome === 'cancelled' ? '用户取消了本次生成' : '用户未批准本次生图，没有调用模型' }
            } else {
              confirmation = 'confirm-token'
              let budgetApproved = false
              if (budget.requiresConfirmation) {
                const gate = await budgetGate(ctx, exec, budget, { skipApproval: true })
                if (gate.ok) budgetApproved = true
                else if (!gate.needsConfirmation) {
                  return { ok: false, files: [], cancelled: !!gate.cancelled, budget, confirmation, message: gate.message }
                }
              }
              const confirmToken = createConfirmation('tool-generate', {
                args: normalized,
                expected: planExpectation(plan),
                budgetApproved,
              })
              return {
                ok: false, pending: true, requiresConfirmation: true,
                requiresBudgetConfirmation: budget.requiresConfirmation && !budgetApproved,
                confirmToken, budget, confirmation, ...baseFields,
                message: budget.requiresConfirmation && !budgetApproved
                  ? '需要用户确认：请展示提示词与预算信息；用户明确同意后再次调用 image_generate，传入相同参数、confirmToken 与 budgetOverride:true。'
                  : '需要用户确认：请把本次提示词展示给用户，得到明确同意后再次调用 image_generate，传入相同参数与 confirmToken 才会生成图片。',
              }
            }
          } else {
            const gate = await budgetGate(ctx, exec, budget, { rawOverride })
            if (!gate.ok) {
              if (gate.needsConfirmation) {
                return budgetBlockedResult(budget, {
                  ...baseFields,
                  confirmation,
                  requiresBudgetConfirmation: true,
                  message: `${budget.message || '本次预计超出预算'}；请先向用户确认，用户明确同意后带 budgetOverride:true 重新调用。`,
                })
              }
              return { ok: false, files: [], cancelled: !!gate.cancelled, budget, confirmation, message: gate.message }
            }
            record = await runToolGeneration(normalized, {
              signal, plan, sessionId, toolCall,
              budgetOverride: budget.requiresConfirmation || rawOverride,
            })
          }
        }
        return {
          ok: true,
          id: record.id,
          files: record.files,
          path: record.files?.[0] || '',
          prompt: record.fullPrompt,
          fullPrompt: record.fullPrompt,
          apiPrompt: record.apiPrompt,
          promptChars: record.promptChars || record.apiPrompt.length,
          maxChars: record.maxChars || Number(cfg.defaults?.promptMaxChars) || 600,
          compacted: record.compacted === true,
          truncation: record.truncation || null,
          warnings: Array.isArray(record.warnings) ? record.warnings : [],
          inheritedFrom: Array.isArray(record.inheritedFrom) ? record.inheritedFrom : [],
          confirmation,
          cost: record.cost === undefined ? null : record.cost,
          costKnown: record.costKnown === true,
          requirement: record.requirement,
          model: record.model,
          presetId: record.presetId || '',
          presetName: record.presetName || '',
          mode: record.mode || '',
          style: record.style || '',
          background: record.background || '',
          outputFormat: record.outputFormat || '',
          projectId: record.projectId || '',
          shotId: record.shotId || '',
          aspect: record.aspect,
          resolution: record.resolution,
          refs: record.refs,
          ms: record.ms,
          meta: record.meta || {},
          jobId: record.jobId || '',
        }
      } catch (e) {
        return {
          ok: false,
          id: e?.historyId || '',
          files: [],
          confirmation,
          message: signal?.aborted ? '已取消' : String(e?.message || e),
        }
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'role_manage',
    description: '管理角色库：list/get/create/update/favorite/generate（头像、全身图、表情、转面板，后台任务）/consistency（一致性测试）/addRef（把上传图、临时参考图、本地图片或历史结果设为角色参考图；来源传 tmpId / filePath / dataUrl / historyId 之一）/addRefFromHistory（把生成结果设为角色参考图）/rollback/setPrimaryRef（设主参考 / 基准）/updateRef（改参考图标签、类型或主参考）。开启 Agent 生图二次确认时，generate 与 consistency 首次调用先请求 DSH 原生审批：原生审批 allowed-once 会直接执行并返回 confirmation:"native-allowed-once"；原生审批不可用或被拒绝时返回提示词与 confirmToken，确认后再调用一次才生成。',
    parameters: ROLE_MANAGE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('role_manage') },
    async execute(args, exec) {
      const signal = exec?.signal
      const raw = args && typeof args === 'object' ? args : {}
      const sessionId = toolSessionId(exec)
      const toolCall = toolCallOf(exec)
      try {
        const action = String(raw.action || 'list')
        if (action !== 'generate' && action !== 'consistency') {
          return JSON.stringify(await roleManage(raw, { signal, sessionId, toolCall }), null, 2)
        }
        await refreshRuntimeCredentials()
        const requireConfirm = getConfig().defaults?.agentConfirmBeforeGenerate === true
        const hasToken = typeof raw.confirmToken === 'string' && raw.confirmToken.trim() !== ''
        const rawOverride = raw.budgetOverride === true
        const plansOf = (prepared) => (action === 'generate' ? [prepared.plan] : prepared.plans)
        const previewOf = (prepared) => (action === 'generate'
          ? {
            kind: prepared.kind, roleId: prepared.role.id, roleName: prepared.role.name, label: prepared.spec.label,
            ...publicPlanPreview(prepared.plan),
          }
          : {
            kind: 'role-consistency', roleId: prepared.role.id, roleName: prepared.role.name,
            roleVersion: prepared.roleVersion, merge: prepared.merge, mode: 'character',
            provider: prepared.plans[0]?.providerId || '', model: prepared.plans[0]?.providerCfg?.model || '',
            aspect: '3:4', resolution: '2K', count: prepared.tests.length,
            prompts: prepared.plans.map((plan, i) => ({
              index: i, title: `测试场景 ${i + 1}`, scene: prepared.tests[i], ...publicPlanPreview(plan),
            })),
          })
        const pendingOf = (prepared, budget, budgetApproved, token) => {
          const base = {
            ok: false, pending: true, requiresConfirmation: true,
            requiresBudgetConfirmation: !!budget && budget.requiresConfirmation && !budgetApproved,
            confirmation: 'confirm-token',
            confirmToken: token, action, roleId: prepared.role.id, roleName: prepared.role.name, budget,
          }
          if (action === 'generate') {
            const preview = previewOf(prepared)
            return {
              ...base, kind: preview.kind, label: preview.label, prompt: preview.prompt,
              fullPrompt: preview.fullPrompt, apiPrompt: preview.apiPrompt, model: preview.model,
              aspect: preview.aspect, resolution: preview.resolution, refs: preview.refs,
              promptChars: preview.promptChars, maxChars: preview.maxChars, compacted: preview.compacted,
              truncation: preview.truncation || null,
              warnings: Array.isArray(preview.warnings) ? preview.warnings : [],
              message: base.requiresBudgetConfirmation
                ? '需要用户确认：请展示角色提示词与预算信息；用户明确同意后再次调用 role_manage（相同参数 + confirmToken + budgetOverride:true）才会生成。'
                : '需要用户确认：请把本次角色提示词展示给用户，得到明确同意后再次调用 role_manage（相同参数 + confirmToken）才会生成。',
            }
          }
          const preview = previewOf(prepared)
          return {
            ...base, count: preview.count,
            prompts: preview.prompts.map((p) => ({
              index: p.index, scene: p.scene, prompt: p.prompt, fullPrompt: p.fullPrompt, apiPrompt: p.apiPrompt,
              promptChars: p.promptChars, maxChars: p.maxChars, compacted: p.compacted,
              truncation: p.truncation || null,
              warnings: Array.isArray(p.warnings) ? p.warnings : [],
            })),
            model: preview.model, aspect: preview.aspect, resolution: preview.resolution,
            message: base.requiresBudgetConfirmation
              ? '需要用户确认：请展示一致性测试提示词与预算信息；用户明确同意后再次调用 role_manage（相同参数 + confirmToken + budgetOverride:true）才会生成。'
              : '需要用户确认：请展示本次一致性测试每个场景的提示词，得到明确同意后再次调用 role_manage（相同参数 + confirmToken）才会生成。',
          }
        }
        if (requireConfirm && hasToken) {
          const kind = action === 'generate' ? 'agent-role-generate' : 'agent-role-consistency'
          const confirmed = consumeConfirmation(raw.confirmToken, kind)
          let prepared
          if (action === 'generate') {
            const result = previewRoleGeneration(confirmed.roleId, { kind: confirmed.kind, promptExtra: confirmed.promptExtra, presetId: confirmed.presetId || '' })
            if (!planMatchesExpectation(result.prep.plan, confirmed.expected)) {
              throw Object.assign(new Error('角色提示词或模型已变化，请重新调用 role_manage 获取确认'), { status: 409 })
            }
            prepared = result.prep
          } else {
            const result = previewRoleConsistency(confirmed.roleId, { prompts: confirmed.prompts, presetId: confirmed.presetId || '' })
            const expected = Array.isArray(confirmed.expected) ? confirmed.expected : []
            if (result.prep.plans.length !== expected.length || !result.prep.plans.every((plan, i) => planMatchesExpectation(plan, expected[i]))) {
              throw Object.assign(new Error('一致性测试提示词或模型已变化，请重新调用 role_manage 获取确认'), { status: 409 })
            }
            prepared = result.prep
          }
          const budget = evaluateBudget({ plans: plansOf(prepared), sessionId })
          const gate = await budgetGate(ctx, exec, budget, { trusted: confirmed.budgetApproved === true, rawOverride })
          if (!gate.ok) {
            if (gate.needsConfirmation) {
              const token = action === 'generate'
                ? createConfirmation('agent-role-generate', { roleId: confirmed.roleId, kind: confirmed.kind, promptExtra: confirmed.promptExtra, presetId: confirmed.presetId || '', expected: confirmed.expected, budgetApproved: false })
                : createConfirmation('agent-role-consistency', { roleId: confirmed.roleId, prompts: confirmed.prompts, presetId: confirmed.presetId || '', expected: confirmed.expected, budgetApproved: false })
              return JSON.stringify(pendingOf(prepared, budget, false, token), null, 2)
            }
            return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
          }
          const out = await roleManage({ ...raw, action, id: confirmed.roleId, prompts: action === 'consistency' ? confirmed.prompts : raw.prompts }, {
            prepared, signal, sessionId, toolCall,
            budgetOverride: budget.requiresConfirmation || rawOverride,
          })
          return JSON.stringify(out, null, 2)
        }
        if (requireConfirm && !hasToken) {
          const preparedAction = await prepareRoleToolAction(action, raw)
          const pending = preparedAction.pending
          const budget = evaluateBudget({ plans: plansOf(preparedAction.prepared), sessionId })
          if (budget.blocked) return JSON.stringify(budgetBlockedResult(budget, { action, roleId: preparedAction.prepared.role.id, ...pending }), null, 2)
          const outcome = await requestNativeApproval(ctx, exec, 'role_manage', approvalPreviewText(action === 'generate' ? '生成角色参考图' : '角色一致性测试', { ...pending, budget }))
          if (outcome === 'allowed-once') {
            const out = await roleManage(raw, {
              prepared: preparedAction.prepared, signal, sessionId, toolCall,
              budgetOverride: budget.requiresConfirmation || rawOverride,
            })
            return JSON.stringify({ ...out, confirmation: 'native-allowed-once' }, null, 2)
          }
          if (outcome === 'rejected' || outcome === 'cancelled') {
            return JSON.stringify({ ok: false, error: outcome === 'cancelled' ? '用户取消了本次生成' : '用户未批准本次生图，没有调用模型' }, null, 2)
          }
          let budgetApproved = false
          if (budget.requiresConfirmation) {
            const gate = await budgetGate(ctx, exec, budget, { skipApproval: true })
            if (gate.ok) {
              budgetApproved = true
              const token = action === 'generate'
                ? createConfirmation('agent-role-generate', { roleId: preparedAction.prepared.role.id, kind: preparedAction.prepared.kind, promptExtra: typeof raw.promptExtra === 'string' ? raw.promptExtra : '', presetId: preparedAction.prepared.plan.presetId || '', expected: planExpectation(preparedAction.prepared.plan), budgetApproved: true })
                : createConfirmation('agent-role-consistency', { roleId: preparedAction.prepared.role.id, prompts: preparedAction.prepared.tests, presetId: preparedAction.prepared.plans[0]?.presetId || '', expected: preparedAction.prepared.plans.map(planExpectation), budgetApproved: true })
              pending.confirmToken = token
            } else if (!gate.needsConfirmation) {
              return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
            }
          }
          const outPending = pendingOf(preparedAction.prepared, budget, budgetApproved, pending.confirmToken)
          return JSON.stringify(outPending, null, 2)
        }
        const preparedAction = await prepareRoleToolAction(action, raw, { issueToken: false })
        const budget = evaluateBudget({ plans: plansOf(preparedAction.prepared), sessionId })
        if (budget.blocked) return JSON.stringify(budgetBlockedResult(budget, { action, roleId: preparedAction.prepared.role.id }), null, 2)
        const gate = await budgetGate(ctx, exec, budget, { rawOverride })
        if (!gate.ok) {
          if (gate.needsConfirmation) {
            return JSON.stringify(budgetBlockedResult(budget, {
              action, roleId: preparedAction.prepared.role.id, requiresBudgetConfirmation: true,
              message: `${budget.message || '本次预计超出预算'}；请先向用户确认，用户明确同意后带 budgetOverride:true 重新调用。`,
            }), null, 2)
          }
          return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
        }
        const out = await roleManage({ ...raw, action }, {
          prepared: preparedAction.prepared, signal, sessionId, toolCall,
          budgetOverride: budget.requiresConfirmation || rawOverride,
        })
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'asset_manage',
    description: '操作素材库：list（查询元数据）/update（单条修改，默认预览）/batch_update（批量命名、标签、分类整理，默认预览，确认后传 apply:true）/extract（从 historyId / tmpId / dataUrl 调用生图模型提取服饰、发型、姿势、场景、道具并写入素材库）/saveHistory（把生成结果保存为本地素材）/use（记录素材使用）。开启 Agent 生图二次确认时，extract 首次调用先请求 DSH 原生审批：allowed-once 会直接执行并返回 confirmation:"native-allowed-once"；原生审批不可用或被拒绝时返回提示词与 confirmToken，确认后再调用一次才提取。',
    parameters: ASSET_MANAGE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('asset_manage') },
    async execute(args, exec) {
      const signal = exec?.signal
      const raw = args && typeof args === 'object' ? args : {}
      const sessionId = toolSessionId(exec)
      const toolCall = toolCallOf(exec)
      try {
        await refreshRuntimeCredentials()
        const action = String(raw.action || 'extract')
        if (action !== 'extract') {
          return JSON.stringify(await assetManage(raw, { signal, sessionId, toolCall }), null, 2)
        }
        const requireConfirm = getConfig().defaults?.agentConfirmBeforeGenerate === true
        const hasToken = typeof raw.confirmToken === 'string' && raw.confirmToken.trim() !== ''
        const rawOverride = raw.budgetOverride === true
        const pendingOf = (preparedAction, budget, budgetApproved, token) => {
          const pending = preparedAction.pending
          return {
            ...pending,
            ok: false, pending: true, requiresConfirmation: true,
            requiresBudgetConfirmation: budget.requiresConfirmation && !budgetApproved,
            confirmation: 'confirm-token',
            confirmToken: token, action: 'extract', budget,
            message: budget.requiresConfirmation && !budgetApproved
              ? '需要用户确认：请展示素材提取提示词与预算信息；用户明确同意后再次调用 asset_manage（相同参数 + confirmToken + budgetOverride:true）才会调用模型。'
              : '需要用户确认：请展示本次素材提取提示词与参数，得到明确同意后再次调用 asset_manage（相同参数 + confirmToken）才会调用模型。',
          }
        }
        if (requireConfirm && hasToken) {
          const confirmed = consumeConfirmation(raw.confirmToken, 'agent-asset-extract')
          const result = previewAssetExtract(confirmed.recipe)
          if (!planMatchesExpectation(result.prep.plan, confirmed.expected)) {
            throw Object.assign(new Error('素材提取提示词或模型已变化，请重新调用 asset_manage 获取确认'), { status: 409 })
          }
          const budget = evaluateBudget({ plans: [result.prep.plan], sessionId })
          const gate = await budgetGate(ctx, exec, budget, { trusted: confirmed.budgetApproved === true, rawOverride })
          if (!gate.ok) {
            if (gate.needsConfirmation) {
              const token = createConfirmation('agent-asset-extract', {
                recipe: confirmed.recipe, options: confirmed.options, expected: confirmed.expected, budgetApproved: false,
              })
              return JSON.stringify({
                ...result.preview, ok: false, pending: true, requiresConfirmation: true,
                requiresBudgetConfirmation: true, confirmation: 'confirm-token', confirmToken: token, action: 'extract', budget,
                message: '需要用户确认：请展示素材提取提示词与预算信息；用户明确同意后再次调用 asset_manage（相同参数 + confirmToken + budgetOverride:true）才会调用模型。',
              }, null, 2)
            }
            return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
          }
          const out = await assetManage({
            ...raw,
            ...confirmed.options,
            action: 'extract',
            tmpId: confirmed.recipe.tmpId,
          }, { prepared: result.prep, signal, sessionId, toolCall, budgetOverride: budget.requiresConfirmation || rawOverride })
          return JSON.stringify(out, null, 2)
        }
        if (requireConfirm && !hasToken) {
          const preparedAction = prepareAssetToolAction(raw)
          const pending = preparedAction.pending
          const budget = evaluateBudget({ plans: [preparedAction.prepared.plan], sessionId })
          if (budget.blocked) {
            const { confirmToken: _ignored, ...restPending } = pending
            return JSON.stringify(budgetBlockedResult(budget, restPending), null, 2)
          }
          const outcome = await requestNativeApproval(ctx, exec, 'asset_manage', approvalPreviewText('提取素材', { ...pending, budget }))
          if (outcome === 'allowed-once') {
            const out = await assetManage({
              ...raw,
              tmpId: preparedAction.prepared?.tmpId || raw.tmpId,
            }, {
              prepared: preparedAction.prepared, signal, sessionId, toolCall,
              budgetOverride: budget.requiresConfirmation || rawOverride,
            })
            return JSON.stringify({ ...out, confirmation: 'native-allowed-once' }, null, 2)
          }
          if (outcome === 'rejected' || outcome === 'cancelled') {
            return JSON.stringify({ ok: false, error: outcome === 'cancelled' ? '用户取消了本次生成' : '用户未批准本次素材提取，没有调用模型' }, null, 2)
          }
          let budgetApproved = false
          let token = pending.confirmToken
          if (budget.requiresConfirmation) {
            const gate = await budgetGate(ctx, exec, budget, { skipApproval: true })
            if (gate.ok) {
              budgetApproved = true
              token = createConfirmation('agent-asset-extract', {
                recipe: preparedAction.recipe,
                options: preparedAction.options,
                expected: planExpectation(preparedAction.prepared.plan),
                budgetApproved: true,
              })
            } else if (!gate.needsConfirmation) {
              return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
            }
          }
          return JSON.stringify(pendingOf(preparedAction, budget, budgetApproved, token), null, 2)
        }
        const preparedAction = prepareAssetToolAction(raw, { issueToken: false })
        const budget = evaluateBudget({ plans: [preparedAction.prepared.plan], sessionId })
        if (budget.blocked) return JSON.stringify(budgetBlockedResult(budget, { action: 'extract' }), null, 2)
        const gate = await budgetGate(ctx, exec, budget, { rawOverride })
        if (!gate.ok) {
          if (gate.needsConfirmation) {
            return JSON.stringify(budgetBlockedResult(budget, {
              action: 'extract', requiresBudgetConfirmation: true,
              message: `${budget.message || '本次预计超出预算'}；请先向用户确认，用户明确同意后带 budgetOverride:true 重新调用。`,
            }), null, 2)
          }
          return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
        }
        const out = await assetManage({
          ...raw,
          action: 'extract',
          tmpId: raw.tmpId || preparedAction.prepared?.tmpId,
        }, {
          prepared: preparedAction.prepared, signal, sessionId, toolCall,
          budgetOverride: budget.requiresConfirmation || rawOverride,
        })
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'image_batch_generate',
    description: '批量生图：按 tasks 列表依次生成多张图片，写入同一条批量后台任务与历史，返回 jobId 由任务中心追踪。每个任务参数与 image_generate 相同（prompt/shotId/requirement/mode/aspect/resolution/style/references/roleOverrides/extra_images/sourceHistoryId/presetId），最多 8 项；每项可只传 shotId 自动继承该镜头的提示词、参数、生效服装方案与参考图（显式字段优先），支持 dryRun:true 只读预演截断与 warnings。默认返回精简 agent 视图（每项 historyId / file / elapsedMs / promptChars / warnings），仅 includeDetails:true 返回完整 job；项目逐镜套图也可用 generate_project_shots；需要多轮重跑 / Goal / 待办 / 自动评图才用 director_manage。开启 Agent 生图二次确认时首次调用先请求 DSH 原生审批：allowed-once 会直接执行并返回 confirmation:"native-allowed-once"；原生审批不可用或被拒绝时返回全部提示词与 confirmToken，确认后再调用一次才提交任务。',
    parameters: BATCH_GENERATE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('image_batch_generate') },
    async execute(args, exec) {
      const signal = exec?.signal
      const raw = args && typeof args === 'object' ? args : {}
      const sessionId = toolSessionId(exec)
      const toolCall = toolCallOf(exec)
      try {
        await refreshRuntimeCredentials()
        const requireConfirm = getConfig().defaults?.agentConfirmBeforeGenerate === true
        const hasToken = typeof raw.confirmToken === 'string' && raw.confirmToken.trim() !== ''
        const batchPromptOf = (plan, i) => ({
          index: i,
          prompt: plan.prompt,
          shotId: plan.shotId || '',
          apiPrompt: plan.apiPrompt,
          compacted: plan.compacted === true,
          promptChars: plan.promptChars || String(plan.apiPrompt || '').length,
          maxChars: plan.maxChars || 0,
          truncation: plan.truncation || null,
          warnings: Array.isArray(plan.warnings) ? plan.warnings : [],
          inheritedFrom: Array.isArray(plan.inheritedFrom) ? plan.inheritedFrom : [],
        })
        const batchSummaryItemOf = (item, i, prompt) => ({
          index: Number.isInteger(item?.index) ? item.index : i,
          status: item?.status || '',
          historyId: item?.historyId || '',
          file: item?.filePath || '',
          error: item?.error || '',
          promptChars: String(prompt?.apiPrompt || '').length,
          warnings: Array.isArray(prompt?.warnings) ? prompt.warnings : [],
        })
        const batchJobSummaryOf = (job, fallbackStatus = '') => {
          const prompts = Array.isArray(job?.prompts) ? job.prompts : []
          const items = (Array.isArray(job?.items) ? job.items : []).map((item, i) => batchSummaryItemOf(item, i, prompts[i]))
          const elapsedMs = Number.isFinite(Number(job?.elapsedMs))
            ? Number(job.elapsedMs)
            : (job?.finishedAt && job?.createdAt ? job.finishedAt - job.createdAt : 0)
          return {
            jobId: job?.id || '',
            kind: job?.kind || 'batch-generate',
            status: job?.status || fallbackStatus || '',
            elapsedMs,
            count: Number(job?.count) || items.length,
            completed: Number(job?.completed) || 0,
            failed: Number(job?.failed) || 0,
            cancelled: Number(job?.cancelled) || 0,
            historyIds: items.map((it) => it.historyId).filter(Boolean),
            items,
            error: job?.error || '',
            model: job?.model || '',
          }
        }
        const runBatch = async (plans, budgetOverride = false) => {
          const jobId = startBatchPlannedJob(plans, { sessionId, toolCall, budgetOverride: budgetOverride === true })
          if (raw.wait === true) {
            const job = await waitForJob(jobId, { timeoutMs: 10 * 60 * 1000, signal })
            const summary = batchJobSummaryOf(job)
            const out = { ok: job.status === 'done', ...summary }
            if (raw.includeDetails === true) return { ...out, job }
            return {
              ...out,
              job: { id: job.id, kind: job.kind, status: job.status, error: job.error || '', elapsedMs: summary.elapsedMs, items: summary.items },
            }
          }
          return {
            ok: true,
            jobId,
            count: plans.length,
            status: 'running',
            model: plans[0]?.providerCfg?.model || '',
            items: plans.map((plan, i) => ({
              index: i,
              status: 'queued',
              promptChars: plan.promptChars || String(plan.apiPrompt || '').length,
              warnings: Array.isArray(plan.warnings) ? plan.warnings : [],
            })),
          }
        }
        const rawOverride = raw.budgetOverride === true
        const projectIdOf = (plans) => (plans || []).map((p) => p && p.projectId).find(Boolean) || ''
        if (raw.dryRun === true) {
          const normalized = normalizeBatchTasks(raw.tasks, raw.presetId)
          const plans = buildBatchPlans(normalized)
          const budget = evaluateBudget({ plans, sessionId, projectId: projectIdOf(plans) })
          return JSON.stringify({
            ok: true,
            dryRun: true,
            count: plans.length,
            model: plans[0]?.providerCfg?.model || '',
            prompts: plans.map(batchPromptOf),
            budget,
            confirmation: requireConfirm ? 'native-or-token' : 'none',
            message: requireConfirm
              ? '预演完成，未调用模型；确认后不带 dryRun 再次调用 image_batch_generate，按确认策略执行。'
              : '预演完成，未调用模型；确认后不带 dryRun 再次调用 image_batch_generate。',
          }, null, 2)
        }
        const pendingOf = (plans, budget, budgetApproved, token) => ({
          ok: false,
          pending: true,
          requiresConfirmation: true,
          requiresBudgetConfirmation: budget.requiresConfirmation && !budgetApproved,
          confirmation: 'confirm-token',
          confirmToken: token,
          count: plans.length,
          model: plans[0]?.providerCfg?.model || '',
          prompts: plans.map(batchPromptOf),
          budget,
          message: budget.requiresConfirmation && !budgetApproved
            ? '需要用户确认：请展示全部批量任务提示词与预算信息；用户明确同意后再次调用 image_batch_generate（相同 tasks + confirmToken + budgetOverride:true）才会提交任务。'
            : '需要用户确认：请展示全部批量任务提示词，得到明确同意后再次调用 image_batch_generate（相同 tasks + confirmToken）才会提交任务。',
        })
        if (requireConfirm && hasToken) {
          const confirmed = consumeConfirmation(raw.confirmToken, 'agent-batch-generate')
          const normalized = Array.isArray(confirmed.tasks) ? confirmed.tasks : []
          const plans = buildBatchPlans(normalized)
          const expected = Array.isArray(confirmed.expected) ? confirmed.expected : []
          if (plans.length !== expected.length || !plans.every((plan, i) => planMatchesExpectation(plan, expected[i]))) {
            throw Object.assign(new Error('批量任务提示词或模型已变化，请重新调用 image_batch_generate 获取确认'), { status: 409 })
          }
          const budget = evaluateBudget({ plans, sessionId, projectId: projectIdOf(plans) })
          const gate = await budgetGate(ctx, exec, budget, { trusted: confirmed.budgetApproved === true, rawOverride })
          if (!gate.ok) {
            if (gate.needsConfirmation) {
              const token = createConfirmation('agent-batch-generate', {
                tasks: normalized, expected: plans.map(planExpectation), budgetApproved: false,
              })
              return JSON.stringify(pendingOf(plans, budget, false, token), null, 2)
            }
            return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
          }
          return JSON.stringify(await runBatch(plans, budget.requiresConfirmation || rawOverride), null, 2)
        }
        if (requireConfirm && !hasToken) {
          const normalized = normalizeBatchTasks(raw.tasks, raw.presetId)
          const plans = buildBatchPlans(normalized)
          const budget = evaluateBudget({ plans, sessionId, projectId: projectIdOf(plans) })
          if (budget.blocked) {
            return JSON.stringify(budgetBlockedResult(budget, {
              count: plans.length, model: plans[0]?.providerCfg?.model || '',
              prompts: plans.map(batchPromptOf),
            }), null, 2)
          }
          const pending = pendingOf(plans, budget, false, '')
          const outcome = await requestNativeApproval(ctx, exec, 'image_batch_generate', approvalPreviewText('批量生成图片', pending))
          if (outcome === 'allowed-once') {
            const out = await runBatch(plans, budget.requiresConfirmation || rawOverride)
            return JSON.stringify({ ...out, confirmation: 'native-allowed-once' }, null, 2)
          }
          if (outcome === 'rejected' || outcome === 'cancelled') {
            return JSON.stringify({ ok: false, error: outcome === 'cancelled' ? '用户取消了本次批量生成' : '用户未批准本次批量生成，没有调用模型' }, null, 2)
          }
          let budgetApproved = false
          if (budget.requiresConfirmation) {
            const gate = await budgetGate(ctx, exec, budget, { skipApproval: true })
            if (gate.ok) budgetApproved = true
            else if (!gate.needsConfirmation) {
              return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
            }
          }
          const token = createConfirmation('agent-batch-generate', {
            tasks: normalized,
            expected: plans.map(planExpectation),
            budgetApproved,
          })
          return JSON.stringify(pendingOf(plans, budget, budgetApproved, token), null, 2)
        }
        const normalized = normalizeBatchTasks(raw.tasks, raw.presetId)
        const plans = buildBatchPlans(normalized)
        const budget = evaluateBudget({ plans, sessionId, projectId: projectIdOf(plans) })
        if (budget.blocked) {
          return JSON.stringify(budgetBlockedResult(budget, {
            count: plans.length, model: plans[0]?.providerCfg?.model || '',
            prompts: plans.map(batchPromptOf),
          }), null, 2)
        }
        const gate = await budgetGate(ctx, exec, budget, { rawOverride })
        if (!gate.ok) {
          if (gate.needsConfirmation) {
            return JSON.stringify(budgetBlockedResult(budget, {
              count: plans.length, requiresBudgetConfirmation: true,
              message: `${budget.message || '本次预计超出预算'}；请先向用户确认，用户明确同意后带 budgetOverride:true 重新调用。`,
            }), null, 2)
          }
          return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
        }
        return JSON.stringify(await runBatch(plans, budget.requiresConfirmation || rawOverride), null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'generate_project_shots',
    description: '项目分镜轻量批量生成：按项目 shotIds（不传默认 planned / failed 镜头）复用项目风格、角色关联与每镜生效服装方案（outfitMode / outfit / outfitRef）和已保存参考图，先预览各镜实际提示词、字数 / 截断警告 / 费用与预算，确认后一次提交批量任务并返回 jobId；不创建 Goal / 待办、不自动评图。需要多轮重跑、持续跟进或自动评图时改用 director_manage。开启 Agent 生图二次确认时首次调用返回各镜实际提示词、预算与 confirmToken，确认后带 confirmToken 再次调用才提交。',
    parameters: PROJECT_SHOTS_GENERATE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('generate_project_shots') },
    async execute(args, exec) {
      const signal = exec?.signal
      const raw = args && typeof args === 'object' ? args : {}
      const sessionId = toolSessionId(exec)
      const toolCall = toolCallOf(exec)
      try {
        for (const envName of credentialEnvNames(getConfig())) {
          await refreshCredential(envName).catch(() => {})
        }
        const projectId = typeof raw.projectId === 'string' ? raw.projectId.trim().slice(0, 80) : ''
        if (!projectId) return JSON.stringify({ ok: false, error: '需要 projectId' }, null, 2)
        if (raw.shotIds !== undefined && !Array.isArray(raw.shotIds)) {
          return JSON.stringify({ ok: false, error: 'shotIds 必须是字符串数组' }, null, 2)
        }
        const shotIdsInput = Array.isArray(raw.shotIds)
          ? raw.shotIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)
          : undefined
        if (shotIdsInput && !shotIdsInput.length) {
          return JSON.stringify({ ok: false, error: 'shotIds 至少需要 1 个镜头 id' }, null, 2)
        }
        const compact = raw.compact !== false
        const presetId = typeof raw.presetId === 'string' ? raw.presetId.trim().slice(0, 80) : ''
        const requireConfirm = getConfig().defaults?.agentConfirmBeforeGenerate === true
        const hasToken = typeof raw.confirmToken === 'string' && raw.confirmToken.trim() !== ''
        const rawOverride = raw.budgetOverride === true
        const previewOf = () => projectBatchPreviewOf(projectId, shotIdsInput, {
          aspect: raw.aspect,
          resolution: raw.resolution,
          presetId,
          sessionId,
        })
        const promptsOf = (preview, project) => preview.plans.map((plan) => planPromptItemOf(plan, project || preview.project, compact))
        const pendingOf = (preview, budgetApproved, token) => ({
          ok: false,
          pending: true,
          requiresConfirmation: true,
          requiresBudgetConfirmation: preview.budget.requiresConfirmation && !budgetApproved,
          action: 'generate_project_shots',
          confirmToken: token,
          projectId: preview.project.id,
          count: preview.plans.length,
          total: Array.isArray(preview.items) && preview.items.length ? preview.items.length : preview.plans.length,
          shotIds: preview.shotIds,
          skipped: skippedShotsOf(preview),
          model: preview.plans[0]?.providerCfg?.model || '',
          presetId: preview.plans[0]?.presetId || '',
          presetName: preview.plans[0]?.presetName || '',
          prompts: promptsOf(preview),
          budget: preview.budget,
          message: preview.budget.requiresConfirmation && !budgetApproved
            ? '需要用户确认：请展示各镜实际提示词与预算信息；用户明确同意后再次调用 generate_project_shots（相同参数 + confirmToken + budgetOverride:true）才会提交批量生成。'
            : '需要用户确认：请展示各镜实际提示词与参数，得到明确同意后再次调用 generate_project_shots（相同 projectId / shotIds 等参数 + confirmToken）才会提交批量生成。',
        })
        const runBatch = async (plans, budgetOverride, verifiedShotIds) => {
          const jobId = startBatchPlannedJob(plans, { sessionId, toolCall, budgetOverride: budgetOverride === true })
          const ids = verifiedShotIds && verifiedShotIds.length
            ? verifiedShotIds
            : plans.map((plan) => plan.shotId || '').filter(Boolean)
          if (raw.wait === true) {
            const job = await waitForJob(jobId, { timeoutMs: 10 * 60 * 1000, signal })
            return {
              ok: job.status === 'done',
              action: 'generate_project_shots',
              jobId,
              projectId,
              shotIds: ids,
              count: plans.length,
              status: job.status,
              job,
            }
          }
          return {
            ok: true,
            action: 'generate_project_shots',
            jobId,
            projectId,
            shotIds: ids,
            count: plans.length,
            status: 'running',
            model: plans[0]?.providerCfg?.model || '',
            presetId: plans[0]?.presetId || '',
            presetName: plans[0]?.presetName || '',
          }
        }

        if (requireConfirm && hasToken) {
          const confirmed = consumeConfirmation(raw.confirmToken, 'agent-project-shots')
          if (confirmed.projectId && confirmed.projectId !== projectId) {
            throw Object.assign(new Error('项目镜头批量确认信息与当前项目不匹配，请重新预览'), { status: 409 })
          }
          const snapshots = Array.isArray(confirmed.snapshots) ? confirmed.snapshots : []
          const expected = Array.isArray(confirmed.expected) ? confirmed.expected : []
          if (!snapshots.length) throw Object.assign(new Error('没有可执行的镜头', { status: 400 }))
          const project = getProject(projectId)
          if (!project) throw Object.assign(new Error('项目不存在，请重新选择项目'), { status: 404 })
          const plans = snapshots.map((snapshot) => planGeneration(snapshot))
          if (plans.length !== expected.length || !plans.every((plan, i) => planMatchesExpectation(plan, expected[i]))) {
            throw Object.assign(new Error('项目镜头或提示词已变化，请重新调用 generate_project_shots 获取新的确认提示词'), { status: 409 })
          }
          const budget = evaluateBudget({ plans, sessionId, projectId })
          const gate = await budgetGate(ctx, exec, budget, { trusted: confirmed.budgetApproved === true, rawOverride })
          if (!gate.ok) {
            if (gate.needsConfirmation) {
              const token = createConfirmation('agent-project-shots', {
                projectId, shotIds: Array.isArray(confirmed.shotIds) ? confirmed.shotIds : [],
                snapshots, expected, budgetApproved: false,
              })
              return JSON.stringify({
                ok: false,
                pending: true,
                requiresConfirmation: true,
                requiresBudgetConfirmation: true,
                action: 'generate_project_shots',
                confirmToken: token,
                projectId,
                count: plans.length,
                total: plans.length,
                shotIds: Array.isArray(confirmed.shotIds) ? confirmed.shotIds : [],
                model: plans[0]?.providerCfg?.model || '',
                presetId: plans[0]?.presetId || '',
                presetName: plans[0]?.presetName || '',
                prompts: plans.map((plan) => planPromptItemOf(plan, project, compact)),
                budget,
                message: '本次预计超出预算：请先展示预算信息与各镜提示词；用户明确同意后再次调用 generate_project_shots，并传入 confirmToken 与 budgetOverride:true。',
              }, null, 2)
            }
            return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget }, null, 2)
          }
          return JSON.stringify(await runBatch(plans, budget.requiresConfirmation || rawOverride, Array.isArray(confirmed.shotIds) ? confirmed.shotIds : []), null, 2)
        }

        if (requireConfirm && !hasToken) {
          const preview = previewOf()
          if (preview.budget.blocked) {
            return JSON.stringify(budgetBlockedResult(preview.budget, {
              action: 'generate_project_shots',
              projectId,
              count: preview.plans.length,
              total: Array.isArray(preview.items) ? preview.items.length : preview.plans.length,
              shotIds: preview.shotIds,
              skipped: skippedShotsOf(preview),
              prompts: promptsOf(preview),
            }), null, 2)
          }
          const pendingForApproval = pendingOf(preview, false, '')
          const outcome = await requestNativeApproval(ctx, exec, 'generate_project_shots', approvalPreviewText('项目镜头批量生成', pendingForApproval))
          if (outcome === 'allowed-once') {
            return JSON.stringify(await runBatch(preview.plans, preview.budget.requiresConfirmation || rawOverride, preview.shotIds), null, 2)
          }
          if (outcome === 'rejected' || outcome === 'cancelled') {
            return JSON.stringify({
              ok: false,
              error: outcome === 'cancelled' ? '用户取消了本次项目镜头批量生成' : '用户未批准本次项目镜头批量生成，没有调用模型',
            }, null, 2)
          }
          let budgetApproved = false
          if (preview.budget.requiresConfirmation) {
            const gate = await budgetGate(ctx, exec, preview.budget, { skipApproval: true })
            if (gate.ok) budgetApproved = true
            else if (!gate.needsConfirmation) {
              return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget: preview.budget }, null, 2)
            }
          }
          const token = createConfirmation('agent-project-shots', {
            projectId: preview.project.id,
            shotIds: preview.shotIds,
            snapshots: preview.snapshots,
            expected: preview.plans.map((plan) => planExpectation(plan)),
            budgetApproved,
          })
          return JSON.stringify(pendingOf(preview, budgetApproved, token), null, 2)
        }

        const preview = previewOf()
        if (preview.budget.blocked) {
          return JSON.stringify(budgetBlockedResult(preview.budget, {
            action: 'generate_project_shots',
            projectId,
            count: preview.plans.length,
            total: Array.isArray(preview.items) ? preview.items.length : preview.plans.length,
            shotIds: preview.shotIds,
            skipped: skippedShotsOf(preview),
            prompts: promptsOf(preview),
          }), null, 2)
        }
        const gate = await budgetGate(ctx, exec, preview.budget, { rawOverride })
        if (!gate.ok) {
          if (gate.needsConfirmation) {
            return JSON.stringify(budgetBlockedResult(preview.budget, {
              action: 'generate_project_shots',
              projectId,
              count: preview.plans.length,
              total: Array.isArray(preview.items) ? preview.items.length : preview.plans.length,
              shotIds: preview.shotIds,
              skipped: skippedShotsOf(preview),
              requiresBudgetConfirmation: true,
              prompts: promptsOf(preview),
              message: `${preview.budget.message || '本次预计超出预算'}；请先向用户确认，用户明确同意后带 budgetOverride:true 重新调用。`,
            }), null, 2)
          }
          return JSON.stringify({ ok: false, error: gate.message, cancelled: !!gate.cancelled, budget: preview.budget }, null, 2)
        }
        return JSON.stringify(await runBatch(preview.plans, preview.budget.requiresConfirmation || rawOverride, preview.shotIds), null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'workbench_context',
    description: '读取当前会话对应的图片工作台创作 brief：当前草稿（模式/提示词/自动要求/画风/画幅/分辨率/presetId/参考图摘要/角色）、预设目录（能力/价格/是否有 Key）、预算、项目进度与下一个镜头、最近结果、最近失败 / 低分记录、草稿冲突与 nextActions 建议。',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('workbench_context') },
    async execute(_args, exec) {
      await refreshRuntimeCredentials()
      return creativeBriefText(toolSessionId(exec))
    },
  })

  registerToolSafely(ctx, {
    name: 'image_history',
    description: '查询图片工作台生成历史：按 id 取单条记录，传 ids 批量查询，或按 query / status / favorite 检索；返回提示词、实际提示词、模型、参数、参考图摘要、评图结果和输出文件。用于查找旧图、复用参数、定位 historyId。',
    parameters: HISTORY_QUERY_PARAMS,
    output: TEXT_OUTPUT,
    async execute(args) {
      try {
        return JSON.stringify(historyQuery(args && typeof args === 'object' ? args : {}), null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'workbench_search',
    description: '统一自然语言检索图片工作台：跨生成历史、本地素材、角色、角色版本与分镜镜头查找内容；支持“上次那张蓝色和服雨景”“还没用过的服装素材”“这个角色哪个版本的脸最稳定”等说法，结果带 reuse payload 可直接复用参数 / 参考图 / 角色 / 设为角色基准 / 应用镜头。',
    parameters: SEARCH_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('workbench_search') },
    async execute(args, exec) {
      try {
        const a = args && typeof args === 'object' ? args : {}
        const out = searchWorkbench({
          query: a.query,
          types: Array.isArray(a.types) ? a.types : [],
          limit: a.limit,
          projectId: typeof a.projectId === 'string' ? a.projectId : '',
          sessionId: toolSessionId(exec),
        })
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'image_library',
    description: '查询本地生图素材库（服饰 / 发型 / 姿势 / 场景 / 道具，并兼容旧人物分类）：按关键词搜，或按 id 看条目完整描述。',
    parameters: LIBRARY_PARAMS,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value ?? '') }],
    },
    async execute(args) {
      const a = args && typeof args === 'object' ? args : {}
      return libraryQueryText({ category: a.category, query: a.query, id: a.id })
    },
  })

  registerToolSafely(ctx, {
    name: 'role_library',
    description: '查询角色库（独立人物资产）：按关键词搜角色，按角色 id / 名称查看设定，或传 ids 批量查询；返回 roleId 与每张参考图的 refId/类型，roleId/refIds 可直接用于 image_generate 的 references，多角色可用多个 role 引用并用 roleMain:true 指定主角。',
    parameters: ROLE_PARAMS,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value ?? '') }],
    },
    async execute(args) {
      const a = args && typeof args === 'object' ? args : {}
      return roleLibraryText({ query: a.query, id: a.id, ids: a.ids })
    },
  })

  registerToolSafely(ctx, {
    name: 'workbench_draft_update',
    description: '修改当前会话的图片工作台草稿（提示词 / 自动要求 / 模式 / 画风 / 参数 / 模型预设 / 项目 / 角色关联 / refOps 精确增删替换参考图与调整主角），支持 action=preview 预览差异与 action=undo 撤销；修改会同步到前端供用户确认，不会调用生图模型。',
    parameters: DRAFT_UPDATE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('workbench_draft_update') },
    async execute(args, exec) {
      try {
        const out = workbenchDraftUpdateTool(args && typeof args === 'object' ? args : {}, toolSessionId(exec))
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'image_review',
    description: '用 DSH 当前视觉模型评图并保存到历史记录：传 historyId 评单张；传 historyIds 批量排队评审并返回汇总（平均分、低分项、失败/跳过数量）。单张返回 suggestedDraftPatch / suggestedActions；传 applyToDraft:true 可把建议提示词与原参数写入当前草稿（previewDraft 可只预览），不触发付费生成。需要当前对话模型支持图片输入。',
    parameters: IMAGE_REVIEW_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('image_review') },
    async execute(args, exec) {
      try {
        const out = await imageReviewTool(ctx, args && typeof args === 'object' ? args : {}, { sessionId: toolSessionId(exec) })
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'image_compare',
    description: '对两张历史生成结果做 A/B 差异分析（构图、光线、角色一致性、瑕疵、风格与提示词符合度），返回推荐保留项、差异、建议和重跑提示词。只分析，不生成图片。需要当前对话模型支持图片输入。',
    parameters: IMAGE_COMPARE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('image_compare') },
    async execute(args) {
      try {
        const out = await imageCompareTool(ctx, args && typeof args === 'object' ? args : {})
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'reference_analyze',
    description: '理解一张或多张工作台参考图（上传临时图 / 本地素材 / 历史结果 / 角色参考）：传 source 分析单张，传 items 批量分析最多 8 张并返回汇总；输出画面拆解、可用提示词、建议创作模式 / 画风 / 槽位与可保存素材建议。需要当前对话模型支持图片输入。',
    parameters: REFERENCE_ANALYZE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('reference_analyze') },
    async execute(args) {
      try {
        const out = await referenceAnalyzeTool(ctx, args && typeof args === 'object' ? args : {})
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'reference_save_asset',
    description: '把工作台参考图直接保存为本地素材（不调用生图模型）：指定 source（tmpId / historyId / category+id / roleId+refId / dataUrl）与 category（characters / outfits / scenes / props / hairs / poses）、name、description、tags。',
    parameters: REFERENCE_ANALYZE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('reference_save_asset') },
    async execute(args) {
      try {
        const out = referenceSaveAssetTool(args && typeof args === 'object' ? args : {})
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'project_manage',
    description: '管理创作项目与 Style Bible：list / get / create / update / delete / set_active（把项目设为当前工作台项目）/ clear_active。create/update 的 patch 支持 outfitMode（inherit / role / text / reference）、outfit、outfitRef 等项目服装方案（更新可切换）。get / create / update / set_active 默认 compact:true：返回项目元信息、进度统计与每镜预检（shotId / 标题 / 服装文字 / apiPrompt 字数 / 截断与警告 / 预估费用），保存前即可发现超长压缩与风格警告；完整项目与完整提示词传 compact:false。项目风格会自动加入生成提示词。',
    parameters: PROJECT_MANAGE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('project_manage') },
    async execute(args, exec) {
      try {
        const out = projectManageTool(args && typeof args === 'object' ? args : {}, toolSessionId(exec))
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'director_manage',
    description: '持久化导演计划（Goal / Plan / Todo）与批量生成闭环：list / get / create（创建目标与镜头计划，支持 shotIds 或 shots 直接建镜头，同步 DSH 原生 Goal（默认 paused，confirm 时激活）/ todo_write / Plan mode；明确拒绝未知参数）/ briefs（生成只读子 Agent 并行简报：分镜草案 / 风格评审 / 一致性评审）/ update_todo / preview（返回镜头提示词、预算与一次性确认令牌；默认 compact:true：每镜只给 shotId / 标题 / 服装 / apiPrompt 字数 / 截断与警告 / 费用与实际 apiPrompt，省略重复的 prompt 与 fullPrompt，需要原始提示词传 compact:false）/ confirm（用户确认后提交批量生成，服务端自动评图并给出重跑建议）/ review（重新评图）/ sync_native / cancel。付费生成必须先 preview 并得到用户确认；子 Agent 只能读取或生成简报，不能写入或确认生成。简单项目套图优先用 generate_project_shots。',
    parameters: DIRECTOR_MANAGE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('director_manage') },
    async execute(args, exec) {
      try {
        await refreshRuntimeCredentials()
        const out = directorManageTool(args && typeof args === 'object' ? args : {}, { sessionId: toolSessionId(exec), agent: exec && exec.agent })
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'storyboard_manage',
    description: '分镜 / 套图导演工作流：管理项目镜头清单（list / get / add_shots / update_shot / remove_shot / attach_result / apply_shot / next）。apply_shot 会把指定镜头写入当前工作台草稿；next 自动载入下一个失败 / 待生成 / 待审片镜头；生成后可用 attach_result 回填 historyId、状态，并可传 final:true 设为定稿；返回项目 progress 与 nextShot。',
    parameters: STORYBOARD_MANAGE_PARAMS,
    output: { ...TEXT_OUTPUT, presentationMeta: jsonPresentationMeta('storyboard_manage') },
    async execute(args, exec) {
      try {
        const out = storyboardManageTool(args && typeof args === 'object' ? args : {}, toolSessionId(exec))
        return JSON.stringify(out, null, 2)
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2)
      }
    },
  })

  ctx.effect(() => {
    const dispose = ctx.webServer.register({
      kind: 'prefix',
      path: API_PREFIX,
      handler: createHandler(ctx),
    })
    return () => {
      abortAllJobs()
      if (typeof dispose === 'function') dispose()
    }
  }, 'image-workbench: http')

  ctx.effect(() => {
    const timer = setInterval(() => {
      try { cleanupTempRefs() } catch { /* ignore */ }
    }, 60 * 60 * 1000)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearInterval(timer)
  }, 'image-workbench: temp cleanup')

  const cfg = getConfig()
  const pub = publicConfig(cfg)
  const active = resolvePreset(cfg, '')
  const activePub = (pub.presets || []).find((p) => p.id === active.presetId)
  log(ctx, 'info', `图片创作工作台已加载 · ${active.presetName} · ${active.providerCfg.model || '未配置模型'} · ${activePub?.hasKey ? '已配置 Key' : '未配置 Key'}`)
}

export const __test = {
  IMAGE_GENERATE_PARAMS, LIBRARY_PARAMS, ROLE_PARAMS, ROLE_MANAGE_PARAMS, ASSET_MANAGE_PARAMS, BATCH_GENERATE_PARAMS, PROJECT_SHOTS_GENERATE_PARAMS, PROJECT_MANAGE_PARAMS, DIRECTOR_MANAGE_PARAMS,
  WORKFLOW_GUIDANCE, normalizeToolArgs,
}
