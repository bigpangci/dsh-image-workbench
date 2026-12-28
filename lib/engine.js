/**
 * 生成编排：
 *   前端参数 → 解析参考图 → 校验模式 → 组装提示词 → 写入历史 → 调用 Provider → 保存结果
 * 多张（count 1-4）按 Provider 单张能力拆成 N 次独立请求，受配置并发限制。
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { getConfig, resolvePreset } from './config.js'
import {
  estimateImageCost, estimatePlanCost, failReservation, markReservationSent, recordSpend,
  releaseReservation, reserveBudget, settleDownloadSpend, settleReservation,
} from './budget.js'
import { appendHistory, findHistory, outputAbs } from './history.js'
import { ensureDirs, outputsRoot } from './paths.js'
import { MAX_REFS, MAX_TOTAL_REF_BYTES, estimateDataUrlBytes, expandRoleReferences, resolveRef, resolveRefMeta } from './refs.js'
import { buildPrompts, flattenRefs, MODE_DEFS } from './prompt.js'
import { watermarkWarnings } from './prompt-quality.js'
import { getProject, projectStyleBlock, resolveOutfitPlan } from './projects.js'
import { readImageSize } from './image-meta.js'
import { clearFinishedTasks, getTask, listTasks, saveTask } from './tasks.js'
import { recordUsage } from './usage.js'
import { disposeDshJobs, registerDshJob, settleDshJob, updateDshJob } from './dsh-jobs.js'
import { lockShots, unlockShots } from './shot-locks.js'

const jobFinishListeners = new Set()
const MAX_BATCH_SHOT_IDS_FOR_LOCK = 200

/** 任务完成钩子：插件层用来触发自动评图等副作用；返回取消函数。 */
export function onJobFinished(fn) {
  if (typeof fn !== 'function') return () => {}
  jobFinishListeners.add(fn)
  return () => jobFinishListeners.delete(fn)
}

function newId(prefix = 'img-') { return `${prefix}${randomUUID()}` }

function pick(value, list, fallback, label) {
  if (value === undefined || value === null || value === '') return fallback
  if (!list.includes(value)) {
    const err = new Error(`${label}不合法：${value}（支持：${list.join(' / ')}）`)
    err.status = 400
    throw err
  }
  return value
}

function monthDir() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function saveOutput(id, image) {
  ensureDirs()
  const dir = path.join(outputsRoot(), monthDir())
  mkdirSync(dir, { recursive: true })
  const file = `${id}${image.ext || '.png'}`
  writeFileSync(path.join(dir, file), image.data)
  return `${monthDir()}/${file}`
}

function publicRefsOf(resolved) {
  return resolved.map((r, i) => {
    const out = {
      index: i,
      role: r.role || 'extra',
      label: r.label || '参考图',
      description: r.description || '',
    }
    if (r.roleName) out.roleName = r.roleName
    if (r.roleId) out.roleId = r.roleId
    if (r.refId) out.refId = r.refId
    if (r.roleVersion) out.roleVersion = r.roleVersion
    if (typeof r.roleMain === 'boolean') out.roleMain = r.roleMain
    if (r.annotation === true) out.annotation = true
    return out
  })
}

function refsDigestOf(plan) {
  const refs = Array.isArray(plan.providerRefs) ? plan.providerRefs : []
  const hash = createHash('sha256')
  for (const ref of refs) {
    hash.update(String(ref?.role || ''))
    hash.update('\0')
    hash.update(String(ref?.dataUri || ''))
    hash.update('\n')
  }
  return hash.digest('hex')
}

/** 首次预览时冻结的执行参数与内容摘要；令牌只保存这份轻量元数据。 */
export function planExpectation(plan) {
  const cost = estimateImageCost(plan)
  return {
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    prompt: plan.prompt,
    requirement: plan.requirement ?? null,
    style: plan.style || '',
    provider: plan.providerId,
    preset: plan.presetId || '',
    model: plan.providerCfg?.model || '',
    baseUrl: plan.providerCfg?.baseUrl || '',
    roleOverrides: Array.isArray(plan.roleOverrides) ? plan.roleOverrides : [],
    mode: plan.mode,
    aspect: plan.aspect,
    resolution: plan.resolution,
    outputFormat: plan.outputFormat,
    background: plan.background,
    watermark: plan.watermark === true,
    count: plan.count,
    projectId: plan.projectId || '',
    shotId: plan.shotId || '',
    refsDigest: refsDigestOf(plan),
    pricing: { known: cost.known, unitPrice: cost.unitPrice, currency: cost.currency },
    responseFormat: plan.responseFormat || '',
    parentHistoryId: plan.parentHistoryId || '',
    parentImageIndex: Number(plan.parentImageIndex) || 0,
  }
}

const EXPECTATION_LABELS = {
  fullPrompt: '完整提示词',
  apiPrompt: '精简提示词',
  prompt: '画面描述',
  requirement: '自动要求',
  style: '画风',
  provider: '生图 Provider',
  preset: '模型预设',
  model: '生图模型',
  baseUrl: '模型连接地址',
  mode: '创作模式',
  aspect: '画幅',
  resolution: '分辨率',
  outputFormat: '输出格式',
  background: '背景类型',
  watermark: '水印',
  count: '张数',
  projectId: '项目',
  shotId: '镜头',
  refsDigest: '参考图内容或顺序',
  pricing: '模型单价或币种',
  roleOverrides: '角色本次替换',
  responseFormat: '模型返回方式',
  parentHistoryId: '原图来源',
  parentImageIndex: '原图序号',
}

function expectationValueEqual(a, b) {
  if (a === b) return true
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const key of keys) if (!expectationValueEqual(a[key], b[key])) return false
    return true
  }
  return false
}

/** 返回首个不一致字段的自然语言说明；一致时返回空字符串。 */
export function planExpectationMismatch(plan, expected) {
  if (!expected || typeof expected !== 'object') return '确认快照缺失或损坏'
  const actual = planExpectation(plan)
  for (const [key, label] of Object.entries(EXPECTATION_LABELS)) {
    if (!Object.hasOwn(expected, key)) continue
    if (!expectationValueEqual(actual[key], expected[key])) return `${label}已变化`
  }
  return ''
}

export function planMatchesExpectation(plan, expected) {
  return !planExpectationMismatch(plan, expected)
}

export function assertPlanMatchesExpectation(plan, expected) {
  const reason = planExpectationMismatch(plan, expected)
  if (reason) {
    throw Object.assign(new Error(`${reason}，请重新预览并确认提示词`), { status: 409 })
  }
}

/** 确认令牌里保存的轻量生成参数：冻结已解析的默认值，确认时按原快照重建。 */
export function generationSnapshot(plan, body = {}) {
  const src = body && typeof body === 'object' ? body : {}
  return {
    mode: plan.mode,
    prompt: plan.prompt,
    ...(src.requirement !== undefined ? { requirement: src.requirement } : {}),
    style: plan.style || '',
    projectId: plan.projectId || '',
    shotId: plan.shotId || '',
    aspect: plan.aspect,
    resolution: plan.resolution,
    outputFormat: plan.outputFormat,
    background: plan.background,
    watermark: plan.watermark,
    presetId: plan.presetId || '',
    count: plan.count,
    ...(typeof plan.compact === 'boolean' ? { compact: plan.compact } : {}),
    promptMaxChars: plan.maxChars,
    responseFormat: plan.responseFormat || '',
    parentHistoryId: plan.parentHistoryId || '',
    parentImageIndex: Number(plan.parentImageIndex) || 0,
    refs: plan.requestRefs || [],
    ...(Array.isArray(plan.roleOverrides) && plan.roleOverrides.length ? { roleOverrides: plan.roleOverrides } : {}),
  }
}

/** 单次生成计划中可展示给用户的提示词与参数（不包含参考图 base64）。 */
export function publicPlanPreview(plan) {
  return {
    provider: plan.providerId,
    presetId: plan.presetId || '',
    presetName: plan.presetName || '',
    model: plan.providerCfg?.model || '',
    mode: plan.mode,
    prompt: plan.prompt,
    requirement: plan.requirement,
    style: plan.style,
    projectId: plan.projectId || '',
    shotId: plan.shotId || '',
    outfit: plan.outfit || null,
    aspect: plan.aspect,
    resolution: plan.resolution,
    outputFormat: plan.outputFormat,
    background: plan.background,
    watermark: plan.watermark,
    responseFormat: plan.responseFormat || 'url',
    count: plan.count,
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    compacted: plan.compacted,
    promptChars: plan.promptChars,
    maxChars: plan.maxChars,
    truncation: plan.truncation || null,
    warnings: Array.isArray(plan.warnings) ? plan.warnings : [],
    inheritedFrom: Array.isArray(plan.inheritedFrom) ? plan.inheritedFrom : [],
    roleOverrides: Array.isArray(plan.roleOverrides) ? plan.roleOverrides : [],
    parentHistoryId: plan.parentHistoryId || '',
    parentImageIndex: Number(plan.parentImageIndex) || 0,
    threadId: plan.threadId || '',
    refs: plan.refs || [],
    cost: estimatePlanCost(plan),
  }
}

/** 任务记录中保存的单次提示词摘要。 */
export function promptSummaryOfPlan(plan, index = 0) {
  return {
    index,
    prompt: plan.prompt,
    requirement: plan.requirement,
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    compacted: plan.compacted === true,
    maxChars: plan.maxChars,
    truncation: plan.truncation || null,
    warnings: Array.isArray(plan.warnings) ? plan.warnings : [],
    inheritedFrom: Array.isArray(plan.inheritedFrom) ? plan.inheritedFrom : [],
  }
}

const REQUEST_REF_KEYS = [
  'type', 'role', 'label', 'description', 'category', 'id', 'file', 'tmpId',
  'historyId', 'roleId', 'refId', 'roleVersion', 'index', 'name', 'roleName', 'roleMain', 'auto', 'annotation',
]

const OUTFIT_IGNORED_MODES = new Set(['edit', 'style', 'wardrobe'])

/** 本次创作角色替换：支持数组或按 roleId 映射；只保留「本次替换」且有具体内容的项。 */
function normalizeRoleOverrides(value) {
  const rows = Array.isArray(value)
    ? value
    : (value && typeof value === 'object' ? Object.keys(value).map((roleId) => ({ ...(value[roleId] || {}), roleId })) : [])
  const out = []
  const seen = new Set()
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const roleId = String(row.roleId || row.id || '').trim().slice(0, 80)
    if (!roleId || seen.has(roleId)) continue
    if (row.mode === 'inherit') continue
    const hair = String(row.hair || '').trim().slice(0, 200)
    const outfit = String(row.outfit || '').trim().slice(0, 200)
    const accessory = String(row.accessory ?? row.accessories ?? '').trim().slice(0, 200)
    const refIds = Array.isArray(row.refIds)
      ? [...new Set(row.refIds.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 30)
      : []
    if (!hair && !outfit && !accessory && !refIds.length) continue
    seen.add(roleId)
    out.push({ roleId, mode: 'replace', hair, outfit, accessory, refIds })
  }
  return out
}

function refIdentityKey(ref) {
  const r = ref && typeof ref === 'object' ? ref : {}
  return [r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '', r.historyId || '', r.index || 0, r.roleId || '', r.refId || ''].join('|')
}

/** 读取项目与镜头，并解析生效的服装方案。 */
function projectContextOf(body, mode) {
  const projectId = typeof body.projectId === 'string' ? body.projectId.trim().slice(0, 80) : ''
  const project = projectId ? getProject(projectId) : null
  if (projectId && !project) throw Object.assign(new Error('项目不存在，请重新选择项目'), { status: 400 })
  const shotId = typeof body.shotId === 'string' ? body.shotId.trim().slice(0, 80) : ''
  let shot = null
  if (shotId) {
    if (!project) throw Object.assign(new Error('指定分镜镜头时必须同时指定所属项目'), { status: 400 })
    shot = project.shots.find((item) => item.id === shotId) || null
    if (!shot) throw Object.assign(new Error('分镜镜头不存在或已删除，请重新载入镜头'), { status: 400 })
  }
  const outfitPlan = resolveOutfitPlan(project, shot)
  const override = !OUTFIT_IGNORED_MODES.has(mode)
    && ((outfitPlan.mode === 'text' && !!outfitPlan.text) || (outfitPlan.mode === 'reference' && !!outfitPlan.ref))
  return {
    projectId,
    shotId,
    project,
    shot,
    projectType: project ? project.type : '',
    projectStyle: project ? projectStyleBlock(project) : '',
    outfitPlan,
    outfitOverride: override,
  }
}

/** 服装来源为文字 / 参考图时：过滤角色服装参考、补入服饰参考图，并单独产出服装要求。 */
function outfitInputOf(ctx, mode, bodyRefs, overrides) {
  const inputRefs = flattenRefs(bodyRefs).map((ref) => {
    if (ref?.type !== 'role' || ref.refId || ref.refIds?.length) return ref
    const selected = overrides.get(ref.roleId || ref.id)?.refIds
    return selected?.length ? { ...ref, refIds: selected } : ref
  })
  const op = ctx.outfitPlan
  if (ctx.outfitOverride && op.mode === 'reference' && op.ref) {
    const candidate = { ...op.ref, role: 'outfit', auto: true }
    const key = refIdentityKey(candidate)
    if (!inputRefs.some((ref) => refIdentityKey(ref) === key)) inputRefs.push(candidate)
  }
  const expanded = expandRoleReferences(inputRefs, mode, { identityOnly: ctx.outfitOverride })
  const seenRefs = new Set()
  const rawRefs = expanded.filter((raw) => {
    const key = raw && raw.type === 'role'
      ? `role|${raw.role || ''}|${raw.roleId || ''}|${raw.refId || ''}`
      : refIdentityKey(raw)
    if (seenRefs.has(key)) return false
    seenRefs.add(key)
    return true
  })
  const hasOutfitRef = rawRefs.some((raw) => raw && raw.role === 'outfit')
  const outfitNote = ctx.outfitOverride
    ? (op.mode === 'reference'
      ? `服装以服饰参考图为准${op.text ? `（${op.text}）` : ''}`
      : `服装：${op.text}`)
    : ''
  return { rawRefs, hasOutfitRef, outfitNote }
}

function outfitInfoOf(ctx) {
  const op = ctx.outfitPlan
  return {
    source: op.source || '',
    mode: op.mode || '',
    text: op.text || '',
    hasRef: op.mode === 'reference' && !!op.ref,
    refName: op.ref ? (op.ref.name || op.ref.label || '') : '',
    overridden: ctx.outfitOverride === true,
  }
}

function requestRefsOf(rawRefs) {
  return rawRefs.map((raw) => {
    const out = {}
    for (const key of REQUEST_REF_KEYS) {
      if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') out[key] = raw[key]
    }
    return out
  })
}

/** 解析父记录，得到图片血缘：父 id、父图序号与所属版本链。 */
function normalizeLineage(body = {}) {
  const rawId = typeof body.parentHistoryId === 'string' ? body.parentHistoryId.trim().slice(0, 120) : ''
  if (!rawId) return { parentHistoryId: '', parentImageIndex: 0, threadId: '' }
  const parent = findHistory(rawId)
  if (!parent) {
    throw Object.assign(new Error('来源历史记录不存在或已删除，请刷新历史后重试'), { status: 400 })
  }
  const rawIndex = Number(body.parentImageIndex ?? 0)
  const parentImageIndex = Number.isFinite(rawIndex) && rawIndex >= 0 ? Math.min(99, Math.round(rawIndex)) : 0
  const threadId = String(parent.threadId || parent.id).slice(0, 120)
  return { parentHistoryId: parent.id, parentImageIndex, threadId }
}

function promptOptions(body, defaults) {
  return {
    requirement: body.requirement == null ? undefined : String(body.requirement).slice(0, 2000),
    compact: typeof body.compact === 'boolean' ? body.compact : defaults.compactPrompt,
    maxChars: Number.isFinite(Number(body.promptMaxChars))
      ? Math.max(100, Math.min(2000, Math.round(Number(body.promptMaxChars))))
      : defaults.promptMaxChars,
  }
}

function generationRefs(body, projectCtx, mode) {
  const roleOverrideInput = normalizeRoleOverrides(body.roleOverrides)
  const byId = new Map(roleOverrideInput.map((item) => [item.roleId, item]))
  const outfitInput = outfitInputOf(projectCtx, mode, body.refs, byId)
  let rawRefs = outfitInput.rawRefs
  let roleOverrides = []
  if (roleOverrideInput.length) {
    const usedRoles = new Map()
    const nextRefs = []
    for (const ref of rawRefs) {
      if (!ref || ref.type !== 'role') { nextRefs.push(ref); continue }
      const roleId = String(ref.roleId || ref.id || '')
      const override = byId.get(roleId)
      if (!override) { nextRefs.push(ref); continue }
      if (override.refIds.length && !override.refIds.includes(ref.refId)) continue
      const hasText = !!(override.hair || override.outfit || override.accessory)
      nextRefs.push(hasText ? {
        ...ref,
        roleOverride: { hair: override.hair, outfit: override.outfit, accessory: override.accessory },
      } : ref)
      usedRoles.set(roleId, ref.name || ref.roleName || roleId)
    }
    for (const ref of rawRefs) {
      if (ref?.type !== 'role') continue
      const id = ref.roleId || ref.id
      if (byId.has(id) && !usedRoles.has(id)) {
        throw Object.assign(new Error('所选角色参考图已失效，请重新选择本次发送的参考图'), { status: 400 })
      }
    }
    rawRefs = nextRefs
    roleOverrides = roleOverrideInput
      .filter((item) => usedRoles.has(item.roleId))
      .map((item) => ({ ...item, roleName: usedRoles.get(item.roleId) || '' }))
  }
  const hasOutfitRef = outfitInput.hasOutfitRef
  const refOptions = {
    mode,
    includeOutfit: mode !== 'wardrobe' && mode !== 'edit' && !hasOutfitRef && !projectCtx.outfitOverride,
    wardrobeNoBase: mode === 'wardrobe' && !rawRefs.some((raw) => raw && raw.role === 'base'),
  }
  return { outfitInput, rawRefs, roleOverrides, refOptions }
}

function outfitWarnings(roleOverrides, resolved) {
  const warnings = []
  const outfitOverrideRoles = roleOverrides.filter((item) => item.outfit)
  const hasOutfitReference = resolved.some((item) => item.role === 'outfit')
  if (outfitOverrideRoles.length && hasOutfitReference) {
    const names = outfitOverrideRoles.map((item) => item.roleName || item.roleId).filter(Boolean).join('、')
    warnings.push({
      code: 'role_outfit_override_conflict',
      severity: 'warn',
      message: `已放入服饰参考图，同时在「角色本次设置」为「${names || '角色'}」填写了服装替换文字；两者可能冲突。请二选一：以参考图为准就清空服装文字，以文字为准就移除服饰参考图（发型/配饰替换不受影响）。`,
    })
  }
  return warnings
}

/** 解析请求参数，产出一次生成计划；不发起 Provider 请求。 */
export function planGeneration(body = {}) {
  const cfg = getConfig()
  const resolvedPreset = resolvePreset(cfg, typeof body.presetId === 'string' ? body.presetId : '')
  const providerId = resolvedPreset.providerId
  const providerCfg = resolvedPreset.providerCfg
  const provider = resolvedPreset.provider
  const presetId = resolvedPreset.presetId
  const presetName = resolvedPreset.presetName

  const mode = typeof body.mode === 'string' && Object.hasOwn(MODE_DEFS, body.mode) ? body.mode : 'free'
  const prompt = String(body.prompt ?? '').trim()
  const lineage = normalizeLineage(body)
  const projectCtx = projectContextOf(body, mode)
  const { outfitInput, rawRefs, roleOverrides, refOptions } = generationRefs(body, projectCtx, mode)
  const caps = resolvedPreset.caps
  const maxRefs = caps.maxRefs
  if (rawRefs.length > maxRefs) {
    throw Object.assign(new Error(`参考图最多 ${maxRefs} 张（当前 ${rawRefs.length} 张）；请在本次角色替换中取消勾选部分参考图`), { status: 400 })
  }

  const resolved = []
  let totalRefBytes = 0
  const hasAnnotation = rawRefs.some((raw) => raw && raw.annotation === true)
  for (const raw of rawRefs) {
    const item = resolveRef(raw, raw.role || 'extra', refOptions)
    if (raw && raw.annotation === true) item.annotation = true
    totalRefBytes += estimateDataUrlBytes(item.dataUri)
    if (totalRefBytes > MAX_TOTAL_REF_BYTES) {
      throw Object.assign(
        new Error(`参考图总大小超过 ${Math.round(MAX_TOTAL_REF_BYTES / 1024 / 1024)}MB，请减少参考图数量或先压缩图片`),
        { status: 413 },
      )
    }
    resolved.push(item)
  }
  const defaults = cfg.defaults
  const defaultAspect = caps.aspects.includes(defaults.aspect) ? defaults.aspect : caps.aspects[0]
  const defaultResolution = caps.resolutions.includes(defaults.resolution) ? defaults.resolution : caps.resolutions[0]
  const defaultFormat = caps.outputFormats.includes(defaults.outputFormat) ? defaults.outputFormat : caps.outputFormats[0]
  const defaultResponseFormat = ['url', 'b64_json'].includes(defaults.responseFormat) ? defaults.responseFormat : 'url'
  const capBackgrounds = caps.backgrounds.length ? caps.backgrounds : ['opaque']
  const defaultBackground = capBackgrounds.includes(defaults.background) ? defaults.background : capBackgrounds[0]
  const aspect = pick(body.aspect, caps.aspects, defaultAspect, '画幅')
  const resolution = pick(body.resolution, caps.resolutions, defaultResolution, '分辨率')
  const outputFormat = pick(body.outputFormat, caps.outputFormats, defaultFormat, '输出格式')
  const responseFormat = pick(body.responseFormat, ['url', 'b64_json'], defaultResponseFormat, '返回格式')
  let background = pick(body.background, capBackgrounds, defaultBackground, '背景类型')
  // 5.5 连续编辑建议优先使用不带透明通道的 RGB 图 + opaque；用户显式选择 transparent 时保留。
  if (lineage.parentHistoryId && body.background === undefined && background !== 'transparent' && capBackgrounds.includes('opaque')) {
    background = 'opaque'
  }
  let finalFormat = outputFormat
  if (background === 'transparent') {
    if (!caps.supportsTransparent) {
      throw Object.assign(new Error('当前 Provider 不支持透明背景'), { status: 400 })
    }
    if (caps.supportsTransparentTextToImage === false && resolved.length === 0) {
      throw Object.assign(new Error('当前模型不支持文生图透明背景（需提供参考图）'), { status: 400 })
    }
    if (finalFormat !== 'png') {
      // 用户选了透明背景但默认 jpeg：自动改用 png，避免请求被拒
      if (caps.outputFormats.includes('png')) finalFormat = 'png'
      else throw Object.assign(new Error('当前 Provider 不支持透明背景所需的 PNG 输出'), { status: 400 })
    }
  }
  const watermark = typeof body.watermark === 'boolean' ? body.watermark : defaults.watermark
  const style = typeof body.style === 'string' ? body.style.slice(0, 80) : ''
  const { projectId, shotId, projectStyle, projectType } = projectCtx

  const countInput = Number(body.count ?? 1)
  const count = Math.max(1, Math.min(4, Number.isFinite(countInput) ? Math.round(countInput) : 1))

  const options = promptOptions(body, defaults)
  const built = buildPrompts({
    mode,
    prompt,
    outfit: outfitInput.outfitNote,
    refs: resolved,
    style,
    projectStyle,
    projectType,
    aspect,
    ...options,
    maxRefs,
    promptGuidance: caps.promptGuidance || null,
    annotation: hasAnnotation,
    roleOverrides,
  })
  const warnings = (built.warnings || []).concat(watermarkWarnings(watermark), outfitWarnings(roleOverrides, resolved))
  if (lineage.parentHistoryId && background === 'transparent') {
    warnings.push({
      code: 'multi_round_transparent',
      severity: 'info',
      message: '连续编辑建议使用不透明背景（RGB 图 + opaque）以获得更好的多轮一致性；当前将使用透明背景。',
    })
  }
  if (!built.validation.ok) {
    const err = new Error(built.validation.errors.join('；'))
    err.status = 400
    err.validation = built.validation
    throw err
  }
  if (typeof provider.validateConfig === 'function') {
    const providerErrors = provider.validateConfig(providerCfg, {
      ...defaults,
      resolution,
      outputFormat: finalFormat,
      background,
      responseFormat,
    })
    if (providerErrors.length) throw Object.assign(new Error(providerErrors[0]), { status: 400 })
  }

  return {
    cfg,
    presetId,
    presetName,
    providerId,
    providerCfg,
    provider,
    mode,
    prompt,
    style,
    requirement: built.requirement,
    projectId,
    shotId,
    projectStyle,
    outfit: outfitInfoOf(projectCtx),
    aspect,
    resolution,
    outputFormat: finalFormat,
    background,
    watermark,
    responseFormat,
    count,
    fullPrompt: built.fullPrompt,
    apiPrompt: built.apiPrompt,
    promptChars: built.promptChars,
    maxChars: built.maxChars,
    compact: options.compact,
    requestRequirement: options.requirement ?? null,
    compacted: built.compacted,
    truncation: built.truncation || null,
    warnings,
    inheritedFrom: Array.isArray(body.inheritedFrom) ? body.inheritedFrom.filter(Boolean).slice(0, 8) : [],
    parentHistoryId: lineage.parentHistoryId,
    parentImageIndex: lineage.parentImageIndex,
    threadId: lineage.threadId,
    refs: publicRefsOf(resolved),
    requestRefs: requestRefsOf(rawRefs),
    roleOverrides,
    providerRefs: resolved.map((r) => ({ dataUri: r.dataUri, label: r.label, role: r.role })),
  }
}

/** 仅组装预览，不调用 Provider。 */
export function composePreview(body = {}) {
  const cfg = getConfig()
  const resolvedPreset = resolvePreset(cfg, typeof body.presetId === 'string' ? body.presetId : '')
  const providerId = resolvedPreset.providerId
  const caps = resolvedPreset.caps
  const mode = typeof body.mode === 'string' && Object.hasOwn(MODE_DEFS, body.mode) ? body.mode : 'free'
  const prompt = String(body.prompt ?? '').trim()
  const projectCtx = projectContextOf(body, mode)
  const { outfitInput, rawRefs, roleOverrides, refOptions } = generationRefs(body, projectCtx, mode)
  // 预览只需要角色 / 标签 / 描述，不能读取并 base64 编码参考图。
  const resolved = rawRefs.map((raw) => {
    const item = resolveRefMeta(raw, raw.role || 'extra', refOptions)
    if (raw && raw.annotation === true) item.annotation = true
    return item
  })
  const hasAnnotation = rawRefs.some((raw) => raw && raw.annotation === true)
  const defaults = cfg.defaults
  const fallbackAspect = caps.aspects.includes(defaults.aspect) ? defaults.aspect : caps.aspects[0]
  const aspect = caps.aspects.includes(body.aspect) ? body.aspect : fallbackAspect
  const fallbackResolution = caps.resolutions.includes(defaults.resolution) ? defaults.resolution : caps.resolutions[0]
  const resolution = pick(body.resolution, caps.resolutions, fallbackResolution, '分辨率')
  const { projectId, shotId } = projectCtx
  const watermark = typeof body.watermark === 'boolean' ? body.watermark : defaults.watermark
  const defaultFormat = caps.outputFormats.includes(defaults.outputFormat) ? defaults.outputFormat : caps.outputFormats[0]
  const outputFormat = pick(body.outputFormat, caps.outputFormats, defaultFormat, '输出格式')
  let background = pick(body.background, caps.backgrounds, (caps.backgrounds.length ? caps.backgrounds : ['opaque']).includes(defaults.background) ? defaults.background : (caps.backgrounds[0] || 'opaque'), '背景类型')
  let finalFormat = outputFormat
  if (background === 'transparent') {
    if (!caps.supportsTransparent) throw Object.assign(new Error('当前 Provider 不支持透明背景'), { status: 400 })
    if (caps.supportsTransparentTextToImage === false && resolved.length === 0) {
      throw Object.assign(new Error('当前模型不支持文生图透明背景（需提供参考图）'), { status: 400 })
    }
    if (finalFormat !== 'png') {
      if (caps.outputFormats.includes('png')) finalFormat = 'png'
      else throw Object.assign(new Error('当前 Provider 不支持透明背景所需的 PNG 输出'), { status: 400 })
    }
  }
  const built = buildPrompts({
    mode,
    prompt,
    outfit: outfitInput.outfitNote,
    refs: resolved,
    style: typeof body.style === 'string' ? body.style.slice(0, 80) : '',
    projectStyle: projectCtx.projectStyle,
    projectType: projectCtx.projectType,
    aspect,
    ...promptOptions(body, defaults),
    maxRefs: caps.maxRefs,
    promptGuidance: caps.promptGuidance || null,
    annotation: hasAnnotation,
    roleOverrides,
  })
  return {
    ...built,
    provider: providerId,
    presetId: resolvedPreset.presetId,
    presetName: resolvedPreset.presetName,
    model: resolvedPreset.providerCfg?.model || '',
    aspect,
    resolution,
    outputFormat: finalFormat,
    responseFormat: ['url', 'b64_json'].includes(defaults.responseFormat) ? defaults.responseFormat : 'url',
    warnings: (built.warnings || []).concat(watermarkWarnings(watermark), outfitWarnings(roleOverrides, resolved)),
    watermark,
    projectId,
    shotId,
    outfit: outfitInfoOf(projectCtx),
    refs: publicRefsOf(resolved),
    refCount: resolved.length,
  }
}

const retryingDownloads = new Set()

/** 同一历史只允许一次下载写回，避免并发请求重复记账。 */
export async function retryHistoryDownload(historyId, { signal } = {}) {
  const id = typeof historyId === 'string' ? historyId.trim() : ''
  if (retryingDownloads.has(id)) throw Object.assign(new Error('该图片正在重新下载'), { status: 409 })
  retryingDownloads.add(id)
  try {
    return await downloadHistoryResult(id, signal)
  } finally {
    retryingDownloads.delete(id)
  }
}

async function downloadHistoryResult(id, signal) {
  const record = id ? findHistory(id) : null
  if (!record) throw Object.assign(new Error('历史记录不存在'), { status: 404 })
  if (record.status === 'done' && Array.isArray(record.files) && record.files[0]) {
    return { ok: true, record, alreadyDone: true }
  }
  if (record.downloadFailed !== true || typeof record.remoteUrl !== 'string' || record.remoteUrl === '') {
    throw Object.assign(new Error('这条记录没有可重试下载的图片地址'), { status: 400 })
  }
  let resolved
  try {
    resolved = resolvePreset(getConfig(), record.presetId || '')
  } catch (e) {
    throw Object.assign(new Error(`原模型预设不可用，无法重试下载：${String(e?.message || e)}`), { status: 400 })
  }
  const provider = resolved.provider
  if (!provider || typeof provider.downloadResult !== 'function') {
    throw Object.assign(new Error('当前 Provider 不支持重试下载'), { status: 400 })
  }
  let image
  try {
    image = await provider.downloadResult({
      providerCfg: resolved.providerCfg,
      url: record.remoteUrl,
      signal,
    })
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e?.message || e))
    if (err.downloadFailed === true && findHistory(id)) {
      appendHistory({
        id: record.id,
        downloadFailed: true,
        remoteUrl: typeof err.remoteUrl === 'string' && err.remoteUrl ? err.remoteUrl : record.remoteUrl,
        lastDownloadError: String(err.message || err),
      })
    }
    throw err
  }
  if (!image || !image.data) throw Object.assign(new Error('下载结果为空'), { status: 502 })
  if (!findHistory(id)) throw Object.assign(new Error('下载期间历史记录已删除'), { status: 404 })
  const rel = saveOutput(record.id, image)
  const size = readImageSize(image.data)
  const done = {
    id: record.id,
    status: 'done',
    files: [rel],
    error: '',
    downloadFailed: false,
    remoteUrl: '',
    downloadRetriedAt: new Date().toISOString(),
    ...(size ? { width: size.width, height: size.height } : {}),
  }
  appendHistory(done)
  // 首次生成失败时尚未记用量/消费；重试下载成功后补记一次，避免与成功路径重复。
  try {
    recordUsage({
      historyId: record.id,
      model: record.model || '',
      provider: record.provider || '',
      presetId: record.presetId || '',
      presetName: record.presetName || '',
      kind: record.kind || 'generate',
      projectId: record.projectId || '',
      sessionId: record.sessionId || '',
      count: 1,
      costKnown: record.costKnown === true,
      cost: Number.isFinite(Number(record.cost)) ? Number(record.cost) : null,
    })
  } catch { /* 用量记录失败不阻塞重试下载结果 */ }
  try {
    settleDownloadSpend({
      amount: record.costKnown ? Number(record.cost) : 0,
      currency: record.costCurrency || 'CNY',
      sessionId: record.sessionId || '',
      projectId: record.projectId || '',
      historyId: record.id,
      kind: record.kind || 'generate',
      presetId: record.presetId || '',
      presetName: record.presetName || '',
      model: record.model || '',
      count: 1,
    })
  } catch { /* 消费记录失败不阻塞重试下载结果 */ }
  return { ok: true, record: findHistory(record.id) }
}

/** 生成一张（一个完整历史记录）。 */
export async function runOne(plan, { jobId = '', index = 0, signal, onProgress, sessionId = '', kind = 'generate', reservationId = '' } = {}) {
  const id = newId('img-')
  const started = Date.now()
  const estimate = estimateImageCost(plan)
  const base = {
    id,
    jobId,
    index,
    sessionId: typeof sessionId === 'string' ? sessionId.slice(0, 160) : '',
    kind: typeof kind === 'string' ? kind : 'generate',
    mode: plan.mode,
    prompt: plan.prompt,
    requirement: plan.requirement,
    requestRequirement: plan.requestRequirement,
    compact: plan.compact,
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    promptChars: plan.promptChars,
    maxChars: plan.maxChars,
    compacted: plan.compacted === true,
    truncation: plan.truncation || null,
    warnings: Array.isArray(plan.warnings) ? plan.warnings : [],
    inheritedFrom: Array.isArray(plan.inheritedFrom) ? plan.inheritedFrom : [],
    parentHistoryId: plan.parentHistoryId || '',
    parentImageIndex: Number(plan.parentImageIndex) || 0,
    threadId: plan.threadId || id,
    style: plan.style,
    projectId: plan.projectId || '',
    shotId: plan.shotId || '',
    roleOverrides: Array.isArray(plan.roleOverrides) ? plan.roleOverrides : [],
    aspect: plan.aspect,
    resolution: plan.resolution,
    outputFormat: plan.outputFormat,
    background: plan.background,
    watermark: plan.watermark,
    responseFormat: plan.responseFormat || 'url',
    provider: plan.providerId,
    presetId: plan.presetId || '',
    presetName: plan.presetName || '',
    model: plan.providerCfg.model,
    refs: plan.refs,
    requestRefs: Array.isArray(plan.requestRefs) ? plan.requestRefs : [],
    cost: estimate.known ? estimate.amount : null,
    costCurrency: estimate.currency,
    costKnown: estimate.known,
    unitPrice: estimate.unitPrice,
    status: 'running',
    files: [],
    error: '',
    createdAt: new Date().toISOString(),
  }
  appendHistory(base)
  try {
    if (reservationId) {
      try { markReservationSent(reservationId, { historyId: id, kind: kind || 'generate' }) } catch { /* 预算预占状态失败不阻塞生成 */ }
    }
    const result = await plan.provider.generate({
      providerCfg: plan.providerCfg,
      defaults: { ...plan.cfg.defaults, outputFormat: plan.outputFormat, background: plan.background, resolution: plan.resolution, watermark: plan.watermark, responseFormat: plan.responseFormat },
      prompt: plan.apiPrompt,
      refs: plan.providerRefs,
      options: {
        resolution: plan.resolution,
        outputFormat: plan.outputFormat,
        background: plan.background,
        watermark: plan.watermark,
        responseFormat: plan.responseFormat,
      },
      signal,
      onProgress: (ev) => onProgress?.({ ...ev, historyId: id }),
    })
    const image = result.images?.[0]
    if (!image?.data) throw new Error('Provider 没有返回图片')
    const rel = saveOutput(id, image)
    const size = readImageSize(image.data)
    const sentInputs = Array.isArray(plan.providerRefs) ? plan.providerRefs.length : 0
    const usageInputs = Number(result.meta?.usage?.input_images)
    const actualInputs = Number.isFinite(usageInputs) && usageInputs >= 0 ? Math.max(usageInputs, sentInputs) : sentInputs
    const actualCost = estimateImageCost(plan, {
      ...(size ? { width: size.width, height: size.height } : {}),
      inputImages: actualInputs,
    })
    const effectiveCost = actualCost.known ? actualCost : estimate
    const done = {
      id,
      status: 'done',
      files: [rel],
      meta: result.meta || {},
      ms: Date.now() - started,
      error: '',
      cost: effectiveCost.known ? effectiveCost.amount : null,
      costCurrency: effectiveCost.currency,
      costKnown: effectiveCost.known === true,
      unitPrice: effectiveCost.unitPrice,
      ...(size ? { width: size.width, height: size.height } : {}),
    }
    appendHistory(done)
    try {
      recordUsage({
        historyId: id,
        model: plan.providerCfg.model || '',
        provider: plan.providerId || '',
        presetId: plan.presetId || '',
        presetName: plan.presetName || '',
        kind: kind || 'generate',
        projectId: plan.projectId || '',
        sessionId: sessionId || '',
        count: 1,
        costKnown: effectiveCost.known === true,
        cost: effectiveCost.known ? effectiveCost.amount : null,
        costActual: effectiveCost.known ? effectiveCost.amount : null,
        costCurrency: effectiveCost.currency,
        inputImages: actualInputs,
        generatedImages: 1,
        outputTokens: Number(result.meta?.usage?.output_tokens),
        width: size ? size.width : undefined,
        height: size ? size.height : undefined,
        requestId: result.meta?.requestId || '',
        responseFormat: result.meta?.responseFormat || plan.responseFormat || '',
        ms: done.ms,
      })
    } catch { /* 用量记录失败不阻塞生成结果 */ }
    if (reservationId) {
      try { settleReservation(reservationId, { historyId: id, cost: effectiveCost }) } catch { /* 消费记录失败不阻塞生成结果 */ }
    } else if (effectiveCost.known && effectiveCost.amount > 0) {
      try {
        recordSpend({
          amount: effectiveCost.amount,
          currency: effectiveCost.currency,
          sessionId: sessionId || '',
          projectId: plan.projectId || '',
          historyId: id,
          kind: kind || 'generate',
          presetId: plan.presetId || '',
          presetName: plan.presetName || '',
          model: plan.providerCfg.model || '',
          count: 1,
        })
      } catch { /* 消费记录失败不阻塞生成结果 */ }
    }
    return { ...base, ...done }
  } catch (e) {
    const aborted = signal?.aborted === true || e?.aborted === true
    const status = aborted ? 'cancelled' : 'failed'
    const message = aborted ? '已取消' : String(e?.message || e)
    const failure = { id, status, error: message, ms: Date.now() - started }
    if (e?.downloadFailed === true) {
      failure.downloadFailed = true
      failure.remoteUrl = typeof e.remoteUrl === 'string' ? e.remoteUrl : ''
    }
    appendHistory(failure)
    if (reservationId) {
      // 4xx（除 408）为参数/鉴权等明确拒绝，通常未计费；其余已发出失败保留待核对。
      const statusCode = Number(e?.status)
      const release = Number.isFinite(statusCode) && statusCode >= 400 && statusCode < 500 && statusCode !== 408
      try { failReservation(reservationId, { historyId: id, release }) } catch { /* 预算预占状态失败不阻塞失败结果 */ }
    }
    const err = e instanceof Error ? e : new Error(message)
    if (typeof err === 'object') {
      err.historyId = id
      if (status === 'cancelled') err.aborted = true
    }
    throw err
  }
}

// ---- 并发队列 ---------------------------------------------------------------

const queue = []
const running = new Map()
const jobs = new Map()
let lastCleanupAt = 0

function presetConcurrency(cfg, presetId) {
  try {
    const hit = resolvePreset(cfg, presetId || '')
    return Math.max(1, Math.min(8, Number(hit.preset.concurrency) || 2))
  } catch {
    return 2
  }
}

function pump() {
  const cfg = getConfig()
  while (queue.length > 0) {
    const counts = new Map()
    for (const pid of running.values()) counts.set(pid, (counts.get(pid) || 0) + 1)
    const index = queue.findIndex((task) => {
      const pid = task.presetId || ''
      const limit = presetConcurrency(cfg, pid)
      return (counts.get(pid) || 0) < limit
    })
    if (index < 0) break
    const task = queue.splice(index, 1)[0]
    const p = Promise.resolve().then(task.run).catch(() => {}).finally(() => {
      running.delete(p)
      pump()
    })
    running.set(p, task.presetId || '')
  }
}

function persistJob(job) {
  try {
    const snapshot = publicJob(job)
    saveTask(snapshot)
  } catch { /* 任务记录落盘失败不阻塞生成 */ }
  updateDshJob(job)
}

function publicJob(job) {
  return {
    id: job.id,
    sessionId: job.sessionId || '',
    kind: job.kind,
    status: job.status,
    stage: job.stage,
    mode: job.mode,
    roleId: job.roleId || '',
    roleKind: job.roleKind || '',
    projectId: job.projectId || '',
    shotId: job.shotId || '',
    presetId: job.presetId || '',
    presetName: job.presetName || '',
    count: job.count,
    completed: job.completed,
    failed: job.failed,
    cancelled: job.cancelled || 0,
    error: job.error,
    prompt: job.prompt || '',
    requirement: job.requirement || '',
    fullPrompt: job.fullPrompt || '',
    apiPrompt: job.apiPrompt || '',
    model: job.model || '',
    aspect: job.aspect || '',
    resolution: job.resolution || '',
    prompts: (job.prompts || []).map((p) => ({ ...p })),
    result: job.result || null,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
    elapsedMs: (job.finishedAt || Date.now()) - job.createdAt,
    items: job.items.map((it) => ({ ...it })),
  }
}

function normalizePromptSummaries(value) {
  if (!Array.isArray(value)) return []
  return value.map((p, i) => ({
    index: Number.isInteger(p?.index) ? p.index : i,
    prompt: String(p?.prompt || ''),
    requirement: String(p?.requirement || ''),
    fullPrompt: String(p?.fullPrompt || ''),
    apiPrompt: String(p?.apiPrompt || ''),
    compacted: p?.compacted === true,
    ...(Number.isFinite(Number(p?.maxChars)) ? { maxChars: Number(p.maxChars) } : {}),
    ...(p?.truncation && typeof p.truncation === 'object' ? { truncation: p.truncation } : {}),
    ...(Array.isArray(p?.warnings) ? { warnings: p.warnings } : {}),
    ...(Array.isArray(p?.inheritedFrom) ? { inheritedFrom: p.inheritedFrom } : {}),
  }))
}

function createJobRecord({
  kind = 'generate', mode = 'free', count = 1, roleId = '', roleKind = '', stage = '', finalize = null,
  prompt = '', requirement = '', fullPrompt = '', apiPrompt = '', model = '', aspect = '', resolution = '', prompts = [],
  sessionId = '', toolCall = null, projectId = '', shotId = '', shotIds = [], presetId = '', presetName = '', jobId = '',
} = {}) {
  const id = jobId || newId('job-')
  const lockProjectId = String(projectId || '')
  const lockShotIds = [];
  if (lockProjectId) {
    if (shotId) lockShotIds.push(String(shotId))
    if (Array.isArray(shotIds)) for (const item of shotIds) if (item) lockShotIds.push(String(item))
  }
  if (lockProjectId && lockShotIds.length) lockShots(lockProjectId, lockShotIds)
  const job = {
    id,
    sessionId: typeof sessionId === 'string' ? sessionId.slice(0, 160) : '',
    toolCall: toolCall && typeof toolCall === 'object' && toolCall.callId
      ? { callId: String(toolCall.callId), rootCallId: String(toolCall.rootCallId || toolCall.callId) }
      : null,
    dshJobId: '',
    kind,
    mode,
    roleId,
    roleKind,
    projectId: String(projectId || ''),
    shotId: String(shotId || ''),
    shotIds: [...new Set(lockShotIds)].slice(0, MAX_BATCH_SHOT_IDS_FOR_LOCK),
    _lockedShots: lockProjectId && lockShotIds.length
      ? [{ projectId: lockProjectId, shotIds: [...new Set(lockShotIds)] }]
      : [],
    presetId: String(presetId || ''),
    presetName: String(presetName || ''),
    prompt: String(prompt || ''),
    requirement: String(requirement || ''),
    fullPrompt: String(fullPrompt || ''),
    apiPrompt: String(apiPrompt || ''),
    model: String(model || ''),
    aspect: String(aspect || ''),
    resolution: String(resolution || ''),
    prompts: normalizePromptSummaries(prompts),
    status: 'running',
    stage: stage || (count > 1 ? `排队中（共 ${count} 张）` : '准备中'),
    count,
    completed: 0,
    failed: 0,
    cancelled: 0,
    error: '',
    result: null,
    createdAt: Date.now(),
    finishedAt: null,
    ctrl: new AbortController(),
    _finalize: typeof finalize === 'function' ? finalize : null,
    _finalizeError: null,
    _settling: false,
    _waiters: [],
    items: Array.from({ length: count }, (_, index) => ({
      index,
      historyId: '',
      reservationId: '',
      status: 'queued',
      filePath: '',
      error: '',
      result: null,
    })),
  }
  jobs.set(id, job)
  persistJob(job)
  try { registerDshJob(job, () => cancelJob(id)) } catch { /* DSH Jobs 不可用不影响任务 */ }
  return job
}

function attachReservations(job, ids) {
  if (!Array.isArray(ids)) return
  ids.forEach((reservationId, index) => {
    if (job.items[index] && reservationId) job.items[index].reservationId = reservationId
  })
}

function reserveJobBudget(plans, { jobId, sessionId, projectId, budgetOverride }) {
  const result = reserveBudget({
    plans: Array.isArray(plans) ? plans : [],
    jobId,
    sessionId: sessionId || '',
    projectId: projectId || '',
    budgetOverride: budgetOverride === true,
  })
  return result.ids || []
}

function settleStage(job) {
  if (job.finishedAt) return job.stage
  const done = job.items.filter((it) => it.status === 'done').length
  const runningCount = job.items.filter((it) => it.status === 'running').length
  const queued = job.items.filter((it) => it.status === 'queued').length
  if (runningCount > 0) return job.count > 1 ? `生成中（${done} / ${job.count} 完成）` : '生成中'
  if (queued > 0) return job.count > 1 ? `排队中（${done} / ${job.count} 完成）` : '排队中'
  return job.count > 1 ? `完成（${done} / ${job.count}）` : '完成'
}

/** 统计 item 状态：成功 / 失败 / 取消分别计数，避免把用户取消当成失败。 */
function countItems(job) {
  const items = Array.isArray(job.items) ? job.items : []
  return {
    completed: items.filter((it) => it.status === 'done').length,
    failed: items.filter((it) => it.status === 'failed').length,
    cancelled: items.filter((it) => it.status === 'cancelled').length,
  }
}

/** 把计数写回 job（成功 / 失败 / 取消分开），并返回本次统计结果。 */
function applyCounts(job) {
  const c = countItems(job)
  job.completed = c.completed
  job.failed = c.failed
  job.cancelled = c.cancelled
  return c
}

/** 完成文案：把「失败」和「已取消」分开统计，不再把用户取消说成失败。 */
function doneStageText(job, counts) {
  const parts = []
  if (job.count > 1) parts.push(`${counts.completed} 张成功`)
  if (counts.failed > 0) parts.push(`${counts.failed} 张失败`)
  if (counts.cancelled > 0) parts.push(`${counts.cancelled} 张已取消`)
  if (!parts.length) return '完成'
  return `完成（${parts.join('，')}）`
}

function finishJob(job) {
  if (job.finishedAt) return
  if (Array.isArray(job._lockedShots)) {
    for (const entry of job._lockedShots) {
      try { unlockShots(entry.projectId, entry.shotIds) } catch { /* ignore */ }
    }
    job._lockedShots = []
  }
  const counts = applyCounts(job)
  if (job._finalizeError) {
    job.status = 'failed'
    job.stage = '失败'
    job.error = String(job._finalizeError?.message || job._finalizeError || '保存结果失败')
  } else if (job.ctrl.signal.aborted && job.completed === 0) {
    job.status = 'cancelled'
    job.stage = '已取消'
  } else if (job.completed === 0) {
    job.status = 'failed'
    job.stage = '失败'
    job.error = job.items.find((it) => it.error)?.error || '生成失败'
  } else {
    job.status = 'done'
    job.stage = doneStageText(job, counts)
    if (job.failed > 0) job.error = job.items.find((it) => it.status === 'failed' && it.error)?.error || ''
  }
  job.finishedAt = Date.now()
  persistJob(job)
  settleDshJob(job)
  const waiters = job._waiters || []
  job._waiters = []
  for (const fn of waiters) {
    try { fn(publicJob(job)) } catch { /* ignore */ }
  }
  if (jobFinishListeners.size > 0) {
    const snapshot = publicJob(job)
    for (const fn of Array.from(jobFinishListeners)) {
      try { fn(snapshot) } catch { /* 副作用失败不影响任务结果 */ }
    }
  }
}

function settleJob(job) {
  if (job.finishedAt || job._settling) return
  const settled = job.items.filter((it) => ['done', 'failed', 'cancelled'].includes(it.status)).length
  if (settled < job.items.length) return
  applyCounts(job)
  if (job.ctrl.signal.aborted && job.completed === 0) {
    // 全部取消时不执行 finalize，避免把已取消任务写成失败结果。
    job._finalize = null
    finishJob(job)
    return
  }
  if (job._finalize) {
    job._settling = true
    job.stage = job.kind === 'role-consistency' ? '保存一致性结果…' : '保存结果…'
    Promise.resolve()
      .then(() => job._finalize(job))
      .then((out) => {
        if (out && typeof out === 'object' && job.result === null) job.result = out
      }, (e) => { job._finalizeError = e })
      .finally(() => {
        job._finalize = null
        job._settling = false
        finishJob(job)
      })
    return
  }
  finishJob(job)
}

function settleItemReservation(item, action, opts = {}) {
  if (!item || !item.reservationId) return
  try {
    if (action === 'success') settleReservation(item.reservationId, { historyId: item.historyId || '' })
    else if (action === 'release') releaseReservation(item.reservationId)
    else failReservation(item.reservationId, { historyId: item.historyId || '', release: !!opts.release })
  } catch { /* 预算预占状态失败不影响任务 */ }
}

function enqueueJobItem(job, index, run, presetId = '') {
  const item = job.items[index]
  queue.push({
    jobId: job.id,
    presetId: presetId || job.presetId || '',
    run: async () => {
      if (job.ctrl.signal.aborted || item.status === 'cancelled') {
        item.status = 'cancelled'
        item.error = '已取消'
        settleItemReservation(item, 'release')
        job.stage = settleStage(job)
        settleJob(job)
        return
      }
      item.status = 'running'
      job.stage = job.count > 1 ? `生成中（第 ${index + 1} / ${job.count} 张）` : '生成中'
      try {
        const result = await run({
          job,
          item,
          index,
          signal: job.ctrl.signal,
          onProgress: (ev) => {
            if (ev && ev.historyId && !item.historyId) item.historyId = ev.historyId
            if (ev && ev.stage) job.stage = job.count > 1 ? `${ev.stage}（第 ${index + 1} / ${job.count} 张）` : ev.stage
          },
        })
        if (result && typeof result === 'object') {
          if (result.historyId) item.historyId = result.historyId
          if (result.filePath) item.filePath = result.filePath
          if (result.result !== undefined) item.result = result.result
          if (result.jobResult !== undefined) job.result = result.jobResult
        }
        item.status = 'done'
        settleItemReservation(item, 'success')
        job.stage = settleStage(job)
      } catch (e) {
        item.status = job.ctrl.signal.aborted || e?.aborted ? 'cancelled' : 'failed'
        // 提供方可能在首次进度回调前失败，保留 runOne 已写入的历史记录供逐项预览重试。
        if (typeof e?.historyId === 'string' && e.historyId) item.historyId = e.historyId
        const statusCode = Number(e?.status)
        const release = Number.isFinite(statusCode) && statusCode >= 400 && statusCode < 500 && statusCode !== 408
        settleItemReservation(item, 'fail', { release })
        item.error = String(e?.message || e)
        if (item.historyId) item.filePath = ''
        job.stage = settleStage(job)
      }
      applyCounts(job)
      if (!job.finishedAt) persistJob(job)
      settleJob(job)
    },
  })
  pump()
}

/** 通用后台 job：任务由调用方提供，共享并发队列、取消、进度轮询和 finalize 钩子。 */
export function startTaskJob({
  kind = 'task', mode = 'custom', count = 1, roleId = '', roleKind = '', stage = '', task, finalize = null,
  prompt = '', requirement = '', fullPrompt = '', apiPrompt = '', model = '', aspect = '', resolution = '', prompts = [],
  sessionId = '', toolCall = null, presetId = '', presetName = '', plans = null, projectId = '', budgetOverride = false,
} = {}) {
  if (typeof task !== 'function') throw Object.assign(new Error('后台任务缺少执行函数'), { status: 500 })
  cleanupJobs()
  const jobId = newId('job-')
  const reservationIds = Array.isArray(plans) && plans.length
    ? reserveJobBudget(plans, { jobId, sessionId, projectId, budgetOverride })
    : []
  let job
  try {
    job = createJobRecord({
      jobId, kind, mode, count, roleId, roleKind, stage, finalize,
      prompt, requirement, fullPrompt, apiPrompt, model, aspect, resolution, prompts,
      sessionId, toolCall, projectId, presetId, presetName,
    })
  } catch (e) {
    for (const id of reservationIds) { try { releaseReservation(id) } catch { /* ignore */ } }
    throw e
  }
  attachReservations(job, reservationIds)
  for (let index = 0; index < count; index++) {
    enqueueJobItem(job, index, async (ctx) => task({ ...ctx, job }), presetId || job.presetId || '')
  }
  return job.id
}

/** 创建后台生成任务（支持 count 张）。验证失败会同步抛错，不创建任务。 */
export function startJob(body = {}, { plan: prepared = null, sessionId = '', toolCall = null, budgetOverride = false } = {}) {
  const plan = prepared || planGeneration(body)
  cleanupJobs()
  const basePrompt = promptSummaryOfPlan(plan, 0)
  const prompts = Array.from({ length: plan.count }, (_, index) => ({ ...basePrompt, index }))
  const jobId = newId('job-')
  const reservationIds = reserveJobBudget([plan], { jobId, sessionId, projectId: plan.projectId || '', budgetOverride })
  let job
  try {
    job = createJobRecord({
      jobId,
      kind: 'generate',
    mode: plan.mode,
    count: plan.count,
    sessionId,
    toolCall,
    projectId: plan.projectId || '',
    shotId: plan.shotId || '',
    stage: plan.count > 1 ? `排队中（共 ${plan.count} 张）` : '准备中',
    prompt: plan.prompt,
    requirement: plan.requirement,
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    model: plan.providerCfg?.model || '',
    presetId: plan.presetId || '',
    presetName: plan.presetName || '',
      aspect: plan.aspect,
      resolution: plan.resolution,
      prompts,
    })
  } catch (e) {
    for (const id of reservationIds) { try { releaseReservation(id) } catch { /* ignore */ } }
    throw e
  }
  attachReservations(job, reservationIds)
  for (let index = 0; index < plan.count; index++) {
    enqueueJobItem(job, index, async ({ signal, onProgress, item }) => {
      const record = await runOne(plan, {
        jobId: job.id, index, signal, onProgress, sessionId: job.sessionId, kind: job.kind,
        reservationId: item.reservationId || '',
      })
      return {
        historyId: record.id,
        filePath: `/api/image-workbench/file?h=${encodeURIComponent(record.id)}&i=0`,
      }
    }, plan.presetId || '')
  }
  return job.id
}

/** 使用预览阶段已经构建好的计划启动任务，保证执行与确认的提示词完全一致。 */
export function startPlannedJob(plan, opts = {}) {
  return startJob({}, {
    plan,
    sessionId: opts.sessionId || '',
    toolCall: opts.toolCall || null,
    budgetOverride: opts.budgetOverride === true,
  })
}

/** 创建批量生成任务：每个计划独立生成一张并写入同一条历史与任务记录。 */
export function startBatchPlannedJob(plans = [], opts = {}) {
  if (!Array.isArray(plans) || plans.length === 0) {
    throw Object.assign(new Error('批量任务至少需要 1 项'), { status: 400 })
  }
  if (plans.length > 40) {
    throw Object.assign(new Error('单次批量任务最多 40 项'), { status: 400 })
  }
  cleanupJobs()
  const promptSummaries = plans.map((plan, index) => promptSummaryOfPlan(plan, index))
  const first = plans[0]
  const batchShotIds = plans.map((plan) => String(plan.shotId || '')).filter(Boolean)
  const jobId = newId('job-')
  const reservationIds = reserveJobBudget(plans, {
    jobId,
    sessionId: opts.sessionId || '',
    projectId: first.projectId || '',
    budgetOverride: opts.budgetOverride === true,
  })
  let job
  try {
    job = createJobRecord({
      jobId,
      kind: 'batch-generate',
    mode: 'batch',
    count: plans.length,
    sessionId: opts.sessionId || '',
    toolCall: opts.toolCall || null,
    projectId: first.projectId || '',
    shotIds: batchShotIds,
    stage: `排队中（共 ${plans.length} 项）`,
    prompt: first.prompt,
    requirement: first.requirement,
    fullPrompt: first.fullPrompt,
    apiPrompt: first.apiPrompt,
    model: first.providerCfg?.model || '',
    presetId: first.presetId || '',
    presetName: first.presetName || '',
      aspect: first.aspect,
      resolution: first.resolution,
      prompts: promptSummaries,
    })
  } catch (e) {
    for (const id of reservationIds) { try { releaseReservation(id) } catch { /* ignore */ } }
    throw e
  }
  attachReservations(job, reservationIds)
  for (let index = 0; index < plans.length; index++) {
    const plan = plans[index]
    enqueueJobItem(job, index, async ({ signal, onProgress, item }) => {
      const record = await runOne(plan, {
        jobId: job.id, index, signal, onProgress, sessionId: job.sessionId, kind: job.kind,
        reservationId: item.reservationId || '',
      })
      return {
        historyId: record.id,
        filePath: `/api/image-workbench/file?h=${encodeURIComponent(record.id)}&i=0`,
        result: {
          index,
          historyId: record.id,
          file: record.files?.[0] || '',
          prompt: plan.prompt,
          apiPrompt: plan.apiPrompt,
        },
      }
    }, plan.presetId || '')
  }
  return job.id
}

export function getJob(id) {
  if (Date.now() - lastCleanupAt > 60_000) cleanupJobs()
  const key = safeIdMaybe(id)
  const job = jobs.get(key)
  if (job) return publicJob(job)
  return getTask(key)
}

/** 等待一个活跃任务结束（供 Agent 工具串行编排使用）；不存在时回退持久记录。 */
export function waitForJob(id, { timeoutMs = 0, signal } = {}) {
  const key = safeIdMaybe(id)
  const job = jobs.get(key)
  if (!job) {
    const saved = getTask(key)
    if (saved) return Promise.resolve(saved)
    return Promise.reject(Object.assign(new Error('任务不存在（可能已过期）'), { status: 404 }))
  }
  if (job.finishedAt) return Promise.resolve(publicJob(job))
  return new Promise((resolve, reject) => {
    let settled = false
    let timer = null
    const done = (snapshot) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(snapshot)
    }
    const fail = (err) => {
      if (settled) return
      settled = true
      cleanup()
      reject(err)
    }
    const onAbort = () => fail(Object.assign(new Error('已取消'), { aborted: true }))
    const cleanup = () => {
      if (timer) clearTimeout(timer)
      if (signal) {
        try { signal.removeEventListener('abort', onAbort) } catch { /* ignore */ }
      }
      const list = job._waiters || []
      const index = list.indexOf(done)
      if (index >= 0) list.splice(index, 1)
    }
    job._waiters = job._waiters || []
    job._waiters.push(done)
    if (timeoutMs > 0) {
      timer = setTimeout(() => fail(Object.assign(new Error('等待任务超时'), { status: 504 })), timeoutMs)
    }
    if (signal) {
      if (signal.aborted) { onAbort(); return }
      try { signal.addEventListener('abort', onAbort, { once: true }) } catch { /* ignore */ }
    }
  })
}

function compactJob(job) {
  if (!job || typeof job !== 'object') return job
  const out = { ...job }
  delete out.prompts
  delete out.fullPrompt
  delete out.apiPrompt
  return out
}

/** 列出后台任务：当前进程任务优先，其余从持久任务记录补齐，供全局任务中心使用。 */
export function listJobs(limit = 50, options = {}) {
  if (Date.now() - lastCleanupAt > 60_000) cleanupJobs()
  const safeLimit = Math.max(1, Math.min(200, Math.round(Number(limit) || 50)))
  const compact = !!(options && options.compact)
  const current = [...jobs.values()]
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .map((job) => (compact ? compactJob(publicJob(job)) : publicJob(job)))
  const liveIds = new Set(current.map((job) => job.id))
  const persisted = listTasks(safeLimit)
    .filter((task) => task && task.id && !liveIds.has(task.id))
    .map((task) => (compact ? compactJob(task) : task))
  return current.concat(persisted)
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, safeLimit)
}

function safeIdMaybe(id) {
  return typeof id === 'string' ? id : ''
}

export function cancelJob(id) {
  const job = jobs.get(safeIdMaybe(id))
  if (!job || job.status !== 'running' || job._settling) return false
  job.ctrl.abort(new Error('已取消'))
  // 移除还没开始的排队任务，立刻把对应 item 标记为取消并释放预占
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].jobId === job.id) queue.splice(i, 1)
  }
  for (const item of job.items) {
    if (item.status === 'queued') {
      item.status = 'cancelled'
      item.error = '已取消'
      settleItemReservation(item, 'release')
    }
  }
  applyCounts(job)
  if (!job.finishedAt) persistJob(job)
  settleJob(job)
  if (!job.finishedAt) job.stage = '已取消'
  return true
}

 export function abortAllJobs() {
  const reason = new Error('插件已卸载')
  try { disposeDshJobs() } catch { /* ignore */ }
  for (const job of jobs.values()) {
    if (job.status !== 'running') continue
    job._finalize = null
    try { job.ctrl.abort(reason) } catch { /* ignore */ }
    for (const item of job.items) {
      if (item.status === 'queued') {
        item.status = 'cancelled'
        item.error = '已卸载'
        settleItemReservation(item, 'release')
      }
    }
    applyCounts(job)
    settleJob(job)
    if (!job.finishedAt) job.stage = '已取消'
  }
  // 队列里只剩还没开始的条目；上面的循环已把对应 item 标记为 cancelled，直接丢弃。
  queue.length = 0
}

function waitForJobDone(job) {
  if (job.finishedAt) return Promise.resolve(publicJob(job))
  return new Promise((resolve) => {
    job._waiters = job._waiters || []
    job._waiters.push(resolve)
  })
}

/** 供聊天工具同步生成一张；同样经过并发队列，并写入持久任务记录。 */
export async function runToolGeneration(args = {}, opts = {}) {
  if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('已取消'), { aborted: true })
  const plan = opts.plan || planGeneration({ ...args, count: 1, mode: args.mode || 'free' })
  cleanupJobs()
  const promptMeta = promptSummaryOfPlan(plan, 0)
  const jobId = newId('job-')
  const reservationIds = reserveJobBudget([plan], {
    jobId,
    sessionId: opts.sessionId || '',
    projectId: plan.projectId || '',
    budgetOverride: opts.budgetOverride === true,
  })
  let job
  try {
    job = createJobRecord({
      jobId,
      kind: 'tool-generate',
    mode: plan.mode,
    count: 1,
    sessionId: opts.sessionId || '',
    toolCall: opts.toolCall || null,
    projectId: plan.projectId || '',
    shotId: plan.shotId || '',
    stage: '生成中',
    prompt: plan.prompt,
    requirement: plan.requirement,
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    model: plan.providerCfg?.model || '',
    presetId: plan.presetId || '',
    presetName: plan.presetName || '',
      aspect: plan.aspect,
      resolution: plan.resolution,
      prompts: [promptMeta],
    })
  } catch (e) {
    for (const id of reservationIds) { try { releaseReservation(id) } catch { /* ignore */ } }
    throw e
  }
  attachReservations(job, reservationIds)
  let record = null
  let failure = null
  const onAbort = () => {
    if (job.ctrl && !job.ctrl.signal.aborted) {
      try { job.ctrl.abort(new Error('已取消')) } catch { /* ignore */ }
    }
  }
  if (opts.signal) opts.signal.addEventListener('abort', onAbort, { once: true })
  enqueueJobItem(job, 0, async ({ signal, onProgress, item }) => {
    try {
      record = await runOne(plan, {
        jobId: job.id, signal, onProgress, sessionId: job.sessionId, kind: job.kind,
        reservationId: item.reservationId || '',
      })
      return {
        historyId: record.id,
        filePath: `/api/image-workbench/file?h=${encodeURIComponent(record.id)}&i=0`,
        result: { historyId: record.id, file: record.files?.[0] || '' },
      }
    } catch (e) {
      failure = e
      throw e
    }
  }, plan.presetId || '')
  const snapshot = await waitForJobDone(job)
  if (opts.signal) {
    try { opts.signal.removeEventListener('abort', onAbort) } catch { /* ignore */ }
  }
  if (!record || snapshot.status !== 'done') {
    const err = failure || new Error(snapshot.error || (snapshot.status === 'cancelled' ? '已取消' : '生成失败'))
    if (snapshot.status === 'cancelled') err.aborted = true
    throw err
  }
  return record
}

/** 清除已完成任务（内存与持久记录）；运行中的任务保留。 */
export function clearFinishedJobs() {
  let cleared = 0
  for (const [id, job] of jobs.entries()) {
    if (job && job.status === 'running') continue
    jobs.delete(id)
    cleared++
  }
  const persisted = clearFinishedTasks()
  return { ok: true, cleared, persistedCleared: persisted.cleared, remaining: jobs.size }
}

/** 清理过期 job。 */
export function cleanupJobs(maxAgeMs = 30 * 60 * 1000) {
  const now = Date.now()
  for (const [id, job] of jobs.entries()) {
    if (job.finishedAt && now - job.finishedAt > maxAgeMs) jobs.delete(id)
  }
  lastCleanupAt = now
}

export { findHistory, outputAbs, MAX_REFS }
