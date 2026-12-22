/**
 * 创作上下文快照（Creative Brief）：
 * 把当前会话草稿、模型预设能力、预算、项目进度、最近结果 / 低分失败记录和下一步建议
 * 汇总成 workbench_context 的统一输出。只读，不修改任何状态，也不调用模型。
 */
import { getConfig, publicConfig, resolvePreset } from './config.js'
import { budgetState } from './budget.js'
import { getWorkbenchContext, previewWorkbenchDraft } from './context.js'
import { findHistory, queryHistory } from './history.js'
import { getPreferences, preferencesSummaryText } from './preferences.js'
import { getProject, projectSummaryText } from './projects.js'
import { isSelectableMode } from './prompt.js'
import { getProvider } from './providers/registry.js'
import { getRole } from './roles.js'
import { summarizeUnpricedUsage } from './usage.js'

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function clean(v, max = 200) { return typeof v === 'string' ? v.trim().slice(0, max) : '' }

function generationLimitsOf(cfg, preset) {
  const d = cfg && isObj(cfg.defaults) ? cfg.defaults : {}
  const caps = preset && preset.capabilities && isObj(preset.capabilities) ? preset.capabilities : {}
  return {
    promptMaxChars: Number(d.promptMaxChars) || 600,
    compactPrompt: d.compactPrompt !== false,
    agentConfirmBeforeGenerate: d.agentConfirmBeforeGenerate === true,
    autoReviewAfterGenerate: d.autoReviewAfterGenerate === true,
    maxRefs: Number(caps.maxRefs) || 10,
    priceKnown: !!(preset && preset.price && preset.price.known === true),
  }
}

function recentResultOf(record) {
  if (!isObj(record)) return null
  return {
    id: clean(record.id, 120),
    prompt: clean(record.prompt, 800),
    model: clean(record.model, 120),
    historyId: clean(record.id, 120),
    files: Array.isArray(record.files) ? record.files.filter((f) => typeof f === 'string').slice(0, 4) : [],
  }
}

function providerPrice(providerCfg, provider, resolution) {
  let unit = Number(providerCfg && providerCfg.pricePerImage)
  let currency = providerCfg && typeof providerCfg.priceCurrency === 'string' ? providerCfg.priceCurrency : ''
  const pricing = provider && isObj(provider.pricing) ? provider.pricing : null
  if (!(Number.isFinite(unit) && unit > 0) && pricing) {
    const byResolution = isObj(pricing.byResolution) ? pricing.byResolution : {}
    const candidate = resolution && byResolution[resolution] !== undefined ? byResolution[resolution] : pricing.perImage
    unit = Number(candidate)
    if (!currency && typeof pricing.currency === 'string') currency = pricing.currency
  }
  const known = Number.isFinite(unit) && unit > 0
  return {
    known,
    unitPrice: known ? unit : 0,
    currency: clean(currency, 8) || 'CNY',
  }
}

/**
 * 安全预设目录：只包含模型 / 能力 / 价格 / 凭据是否存在，不返回 API Key 明文。
 * 预设级能力覆盖已由 resolvePreset 合并到 caps。
 */
export function presetCatalog(cfg = getConfig(), env = process.env) {
  const pub = publicConfig(cfg, env)
  const presets = Array.isArray(pub.presets) ? pub.presets : []
  const activeId = pub.activePresetId || (presets[0] && presets[0].id) || ''
  return presets.map((preset) => {
    const provider = getProvider(preset.providerId)
    let resolved = null
    try { resolved = resolvePreset(cfg, preset.id, env) } catch { /* 配置不完整时仍返回基础信息 */ }
    const caps = resolved && isObj(resolved.caps) ? resolved.caps : {}
    const providerCfg = resolved && resolved.providerCfg ? resolved.providerCfg : preset
    const resolutions = Array.isArray(caps.resolutions) ? caps.resolutions.slice() : []
    return {
      id: preset.id,
      name: preset.name,
      active: preset.id === activeId,
      providerId: preset.providerId,
      model: (resolved && resolved.providerCfg && resolved.providerCfg.model) || preset.model || '',
      hasKey: preset.hasKey === true,
      keySource: preset.keySource || '',
      keyHint: preset.keyHint || '',
      capabilities: {
        resolutions,
        aspects: Array.isArray(caps.aspects) ? caps.aspects.slice() : [],
        outputFormats: Array.isArray(caps.outputFormats) ? caps.outputFormats.slice() : [],
        backgrounds: Array.isArray(caps.backgrounds) ? caps.backgrounds.slice() : [],
        supportsTransparent: caps.supportsTransparent !== false,
        maxRefs: Number(caps.maxRefs) || 10,
        maxImagesPerRequest: Number(caps.maxImagesPerRequest) || 1,
        maxImageMB: Number(caps.maxImageMB) || 30,
      },
      price: providerPrice(providerCfg, resolved && resolved.provider ? resolved.provider : provider, resolutions[0] || ''),
    }
  })
}

function shotStageOf(shot) {
  const s = isObj(shot) ? shot : {}
  const status = s.status || 'planned'
  const finalId = clean(s.finalHistoryId, 120)
  if (status === 'running') return 'running'
  if (status === 'failed') return 'failed'
  if (status === 'skipped') return 'skipped'
  if (status === 'done') return finalId ? 'final' : 'review'
  return 'planned'
}

function shotBrief(shot) {
  const s = isObj(shot) ? shot : {}
  const stage = shotStageOf(s)
  return {
    id: clean(s.id, 80),
    title: clean(s.title, 100) || '未命名镜头',
    status: clean(s.status, 20) || 'planned',
    stage,
    mode: clean(s.mode, 20) || 'free',
    historyId: clean(s.historyId, 120),
    finalHistoryId: clean(s.finalHistoryId, 120),
    promptPreview: clean(s.prompt || s.description, 180),
    aspect: clean(s.aspect, 20),
    resolution: clean(s.resolution, 20),
    style: clean(s.style, 80),
  }
}

/** 项目进度摘要：已定稿 / 待审片 / 待生成 / 失败等，并给出下一个建议处理的镜头。 */
export function projectProgressOf(project) {
  const p = isObj(project) ? project : {}
  const shots = Array.isArray(p.shots) ? p.shots : []
  const counts = { total: shots.length, final: 0, review: 0, planned: 0, running: 0, failed: 0, skipped: 0 }
  const rows = shots.map((shot) => {
    const row = shotBrief(shot)
    if (Object.hasOwn(counts, row.stage)) counts[row.stage]++
    return row
  })
  const order = ['failed', 'planned', 'review', 'running']
  let nextShot = null
  for (const stage of order) {
    const hit = rows.find((row) => row.stage === stage)
    if (hit) { nextShot = hit; break }
  }
  return {
    total: counts.total,
    finalized: counts.final,
    active: counts.total - counts.final - counts.skipped,
    pending: counts.planned + counts.failed,
    counts,
    nextShot,
    shots: rows,
  }
}

function reviewBrief(review) {
  if (!isObj(review)) return null
  const overall = Number(review.overall)
  return {
    overall: Number.isFinite(overall) ? Math.round(overall) : null,
    issues: Array.isArray(review.issues) ? review.issues.slice(0, 4).map((x) => clean(String(x), 240)) : [],
    suggestions: Array.isArray(review.suggestions) ? review.suggestions.slice(0, 3).map((x) => clean(String(x), 240)) : [],
    suggestedPrompt: clean(review.suggestedPrompt, 600),
    notes: clean(review.notes, 240),
  }
}

function historyBriefOf(record) {
  if (!isObj(record)) return null
  return {
    id: clean(record.id, 120),
    status: clean(record.status, 20),
    prompt: clean(record.prompt, 260),
    mode: clean(record.mode, 20) || 'free',
    style: clean(record.style, 80),
    aspect: clean(record.aspect, 20),
    resolution: clean(record.resolution, 20),
    model: clean(record.model, 120),
    presetId: clean(record.presetId, 80),
    presetName: clean(record.presetName, 120),
    projectId: clean(record.projectId, 80),
    shotId: clean(record.shotId, 80),
    favorite: record.favorite === true,
    error: clean(record.error, 300),
    createdAt: clean(record.createdAt || record.updatedAt, 40),
    hasImage: Array.isArray(record.files) && record.files.some((f) => typeof f === 'string' && f !== ''),
    review: reviewBrief(record.review),
  }
}

function recentHistoryBrief(context, sessionId = '') {
  const projectId = clean(context.projectId, 80)
  const sid = clean(sessionId, 160)
  const page = queryHistory({ limit: 120, offset: 0 })
  let records = page.items
  if (projectId) records = records.filter((record) => clean(record.projectId, 80) === projectId)
  if (sid) {
    const scoped = records.filter((record) => clean(record.sessionId, 160) === sid)
    const legacy = records.filter((record) => !clean(record.sessionId, 160))
    records = scoped.length ? scoped : legacy
  }
  const briefs = records.map(historyBriefOf).filter(Boolean)
  const recentResults = briefs.slice(0, 6)
  const recentId = clean(context.recentResult && context.recentResult.id, 120)
  if (recentId && !recentResults.some((item) => item.id === recentId) && recentResults.length < 6) {
    const record = findHistory(recentId)
    const brief = historyBriefOf(record)
    if (brief && (!projectId || brief.projectId === projectId)) recentResults.push(brief)
  }
  const recentFailures = briefs
    .filter((item) => item.status === 'failed' || (item.review && item.review.overall !== null && item.review.overall < 70))
    .slice(0, 6)
  const latestResult = recentResults.find((item) => item.status === 'done' && item.hasImage) || null
  return { recentResults: recentResults.slice(0, 6), recentFailures, latestResult }
}

function selectedRolesOf(context) {
  const ids = Array.isArray(context.selectedRoleIds) ? context.selectedRoleIds : []
  const list = []
  for (const id of ids.slice(0, 8)) {
    const role = getRole(clean(id, 80))
    if (role) list.push(roleBrief(role))
  }
  if (!list.length && isObj(context.selectedRole) && context.selectedRole.id) {
    const role = getRole(clean(context.selectedRole.id, 80))
    if (role) list.push(roleBrief(role))
  }
  return list
}

function roleBrief(role) {
  const refs = Array.isArray(role.refs) ? role.refs : []
  const primary = refs.find((ref) => ref && ref.primary) || refs[0] || null
  return {
    id: role.id,
    name: role.name,
    status: role.status || '',
    favorite: role.favorite === true,
    defaultOutfit: role.defaultOutfit || '',
    locks: Array.isArray(role.locks) ? role.locks.slice(0, 8) : [],
    refsCount: refs.length,
    primaryRef: primary ? { id: primary.id, label: primary.label || '', refRole: primary.refRole || '' } : null,
  }
}

function buildNextActions({ context, conflicts, project, projectProgress, presets, effectivePreset, recentResults, recentFailures }) {
  const actions = []
  if (!context.updatedAt) {
    actions.push({
      id: 'open_workbench',
      label: '打开图片工作台并同步当前草稿',
      tool: 'workbench_context',
      reason: '当前会话还没有同步工作台上下文',
    })
    return actions
  }
  if (conflicts.length) {
    actions.push({
      id: 'resolve_conflicts',
      label: '先处理草稿校验问题',
      tool: 'workbench_draft_update',
      args: { action: 'preview' },
      reason: conflicts.map((c) => c.message).join('；').slice(0, 500),
      requiresConfirmation: false,
    })
  }
  const latestDone = recentResults.find((item) => item.status === 'done' && item.hasImage)
  if (latestDone && !latestDone.review) {
    actions.push({
      id: 'review_recent',
      label: '对最近结果执行 AI 评图',
      tool: 'image_review',
      args: { historyId: latestDone.id },
      reason: '最近生成结果尚未评图，可先判断是否需要继续修改',
    })
  }
  const isLowReview = (item) => !!(item && item.review && (
    (item.review.overall !== null && item.review.overall < 70) || (item.review.issues && item.review.issues.length > 0)
  ))
  const lowResult = latestDone
    ? (isLowReview(latestDone) ? latestDone : null)
    : recentResults.find(isLowReview)
  if (lowResult && lowResult.review && lowResult.review.suggestedPrompt) {
    actions.push({
      id: 'preview_review_prompt',
      label: '预览 AI 评图建议提示词',
      tool: 'workbench_draft_update',
      args: { action: 'preview', prompt: lowResult.review.suggestedPrompt },
      reason: `最近结果 ${lowResult.id} 评分 ${lowResult.review.overall ?? '-'}，有可应用的修改建议`,
    })
  }
  if (project && projectProgress) {
    if (projectProgress.nextShot) {
      actions.push({
        id: 'next_shot',
        label: `载入下一个镜头「${projectProgress.nextShot.title}」`,
        tool: 'storyboard_manage',
        args: { action: 'next', projectId: project.id },
        reason: `项目还有 ${projectProgress.active} 个未定稿镜头；${projectProgress.nextShot.stage === 'failed' ? '优先重跑失败镜头' : projectProgress.nextShot.stage === 'review' ? '优先审片定稿' : '继续生成待处理镜头'}`,
      })
    } else if (!projectProgress.total) {
      actions.push({
        id: 'plan_shots',
        label: '为项目规划分镜镜头',
        tool: 'storyboard_manage',
        args: { action: 'add_shots', projectId: project.id },
        reason: '当前项目还没有镜头清单',
      })
    }
  }
  const requestedPresetMissing = !!clean(context.presetId, 80) && !presets.some((p) => p.id === clean(context.presetId, 80))
  if (requestedPresetMissing && effectivePreset) {
    actions.push({
      id: 'fix_preset',
      label: `重新选择模型预设（原预设已不存在）`,
      tool: 'workbench_draft_update',
      args: { action: 'preview', presetId: effectivePreset.id },
      reason: `草稿中的模型预设 ${context.presetId} 已不存在，可改用「${effectivePreset.name}」`,
    })
  }
  if (effectivePreset && effectivePreset.hasKey !== true) {
    actions.push({
      id: 'configure_preset',
      label: '到设置页配置模型凭据',
      tool: 'settings',
      reason: `当前模型预设「${effectivePreset.name}」还没有可用 API Key`,
    })
  } else if (!effectivePreset && presets.length) {
    actions.push({
      id: 'choose_preset',
      label: '选择生图模型预设',
      tool: 'workbench_draft_update',
      args: { action: 'preview' },
      reason: '当前上下文没有有效的模型预设，请从 presets 选择',
    })
  }
  const prompt = clean(context.prompt, 4000)
  if (!prompt) {
    actions.push({
      id: 'write_prompt',
      label: '先补全画面描述',
      tool: 'workbench_draft_update',
      args: { action: 'preview' },
      reason: '当前草稿还没有提示词',
    })
  } else if (!conflicts.length && effectivePreset && effectivePreset.hasKey !== false) {
    const recommended = {}
    if (isSelectableMode(context.mode)) recommended.mode = context.mode
    if (context.style) recommended.style = context.style
    if (context.aspect) recommended.aspect = context.aspect
    if (context.resolution) recommended.resolution = context.resolution
    if (context.projectId) recommended.projectId = context.projectId
    if (effectivePreset.id) recommended.presetId = effectivePreset.id
    actions.push({
      id: 'preview_generate',
      label: '预览当前草稿并确认生成',
      tool: 'image_generate',
      args: { prompt, ...recommended },
      reason: '当前提示词与参数已就绪；生成前必须先展示预览并得到用户确认，参考图按上下文 refs 传入',
      requiresConfirmation: true,
    })
  }
  if (recentFailures.length) {
    actions.push({
      id: 'avoid_recent_failures',
      label: '避开最近失败 / 低分问题',
      tool: 'workbench_context',
      reason: `最近有 ${recentFailures.length} 条失败或低分记录，提示词修改和方案建议应参考 recentFailures`,
    })
  }
  return actions.slice(0, 6)
}

/** 构建完整创作上下文快照（只读）。 */
export function creativeBriefSnapshot(sessionId = '') {
  const raw = getWorkbenchContext(sessionId)
  const context = { ...raw }
  delete context.draftUndo
  const prefs = getPreferences()
  const prefsSummary = preferencesSummaryText(prefs)
  const presets = presetCatalog()
  if (!context.updatedAt) {
    const activePreset = presets.find((p) => p.active) || null
    return {
      notice: '当前没有同步工作台上下文（请先在图片工作台打开对应工作区）。',
      preferences: prefsSummary ? { ...prefs, summary: prefsSummary } : {},
      activePresetId: activePreset ? activePreset.id : '',
      activePreset,
      presets,
      generationLimits: generationLimitsOf(getConfig(), activePreset),
      conflicts: [],
      nextActions: buildNextActions({
        context,
        conflicts: [],
        project: null,
        projectProgress: null,
        presets,
        effectivePreset: activePreset,
        recentResults: [],
        recentFailures: [],
      }),
    }
  }
  const preview = previewWorkbenchDraft({}, sessionId)
  const conflicts = preview.diff && Array.isArray(preview.diff.conflicts) ? preview.diff.conflicts : []
  const activeId = presets.find((p) => p.active)?.id || ''
  const effectivePresetId = clean(context.presetId, 80) || activeId
  const effectivePreset = presets.find((p) => p.id === effectivePresetId) || presets.find((p) => p.active) || null
  const project = context.projectId ? getProject(clean(context.projectId, 80)) : null
  const progress = project ? projectProgressOf(project) : null
  const selectedRoles = selectedRolesOf(context)
  const recent = recentHistoryBrief(context, sessionId)
  const budget = budgetState({ sessionId, projectId: clean(context.projectId, 80), presetId: effectivePreset ? effectivePreset.id : '' })
  const unpriced = summarizeUnpricedUsage({ sessionId, projectId: clean(context.projectId, 80) })
  const latestRecord = recent.latestResult ? findHistory(recent.latestResult.id) : null
  const recentResult = latestRecord ? recentResultOf(latestRecord) : (context.recentResult || null)
  const out = {
    ...context,
    recentResult,
    undoAvailable: Array.isArray(raw.draftUndo) && raw.draftUndo.length > 0,
    preferences: prefsSummary ? { ...prefs, summary: prefsSummary } : {},
    presetId: clean(context.presetId, 80),
    activePresetId: activeId,
    effectivePresetId: effectivePreset ? effectivePreset.id : '',
    activePreset: effectivePreset,
    presets,
    generationLimits: generationLimitsOf(getConfig(), effectivePreset),
    budget: {
      settings: budget.settings,
      pricing: budget.pricing,
      summary: {
        ...budget.summary,
        unpricedCount: unpriced.count,
        unpricedImages: unpriced.images,
      },
    },
    project: project
      ? {
        id: project.id,
        name: project.name,
        type: project.type || 'general',
        brief: project.brief || '',
        defaultPresetId: project.defaultPresetId || '',
        styleBible: projectSummaryText(project, 1400),
        shotsCount: progress.total,
        progress,
      }
      : context.projectId ? { id: context.projectId, missing: true } : null,
    selectedRoles,
    recentResults: recent.recentResults,
    recentFailures: recent.recentFailures,
    conflicts,
    nextActions: buildNextActions({
      context,
      conflicts,
      project,
      projectProgress: progress,
      presets,
      effectivePreset,
      recentResults: recent.recentResults,
      recentFailures: recent.recentFailures,
    }),
    warnings: [
      ...(conflicts.length ? [`草稿有 ${conflicts.length} 条校验问题`] : []),
      ...(recent.recentFailures.length ? [`最近有 ${recent.recentFailures.length} 条失败 / 低分记录`] : []),
      ...(context.presetId && !presets.some((p) => p.id === context.presetId) ? [`草稿中的模型预设 ${context.presetId} 已不存在`] : []),
      ...(context.mode && !isSelectableMode(context.mode) ? [`当前模式 ${context.mode} 不可直接生成`] : []),
    ],
  }
  return out
}

export function creativeBriefText(sessionId = '') {
  return JSON.stringify(creativeBriefSnapshot(sessionId), null, 2)
}

export const __test = { shotStageOf, historyBriefOf, buildNextActions }
