/**
 * Agent 创作工具实现（注册在 lib/index.js）：
 *   workbench_draft_update  反向修改工作台草稿（不直接生成）
 *   project_manage          项目管理 / Style Bible / 设为当前项目
 *   storyboard_manage       分镜镜头清单与结果回填
 *   image_review            AI 评图
 *   reference_analyze       参考图理解
 *   reference_save_asset    参考图直接保存为本地素材
 */
import { getConfig } from './config.js'
import { getWorkbenchContext, previewWorkbenchDraft, undoWorkbenchDraft, updateWorkbenchDraft } from './context.js'
import { projectProgressOf } from './creative-brief.js'
import { compareHistoryImages, comparisonSummaryText, reviewHistoryImage, reviewSummaryText } from './image-review.js'
import { reviewBatchSummaryText, startReviewBatch } from './review-queue.js'
import { waitForJob } from './engine.js'
import { findHistory } from './history.js'
import { getEntry, queryLibrary, updateEntry } from './library.js'
import { MODE_DEFS, MODE_ORDER, isSelectableMode } from './prompt.js'
import { preflightProjectShots } from './project-batch.js'
import {
  addShots, createProject, deleteProject, deleteShot, getProject, listProjects, projectSummaryText, updateProject, updateShot,
} from './projects.js'
import { analyzeReference, analyzeReferenceBatch, saveReferenceAsAsset } from './reference-assist.js'
import { getRole } from './roles.js'

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function fail(message, status = 400) { return Object.assign(new Error(message), { status }) }
function clean(v, max = 4000) { return typeof v === 'string' ? v.trim().slice(0, max) : '' }

function draftView(next) {
  return {
    mode: next.mode,
    prompt: next.prompt,
    requirement: next.requirement,
    style: next.style,
    aspect: next.aspect,
    resolution: next.resolution,
    presetId: next.presetId || '',
    count: next.count,
    transparent: next.transparent,
    projectId: next.projectId,
    selectedRoleIds: next.selectedRoleIds,
    refs: next.refs,
  }
}

function validatePresetId(value) {
  const id = clean(value, 80)
  if (!id) return ''
  const presets = getConfig().presets || []
  if (!presets.some((preset) => preset.id === id)) {
    throw fail(`模型预设不存在：${id}（可用：${presets.map((p) => `${p.id}(${p.name})`).join('、')}）`, 400)
  }
  return id
}

function resolveProject(args = {}) {
  const a = isObj(args) ? args : {}
  const id = clean(a.projectId || a.id || a.project, 80)
  if (id) {
    const p = getProject(id)
    if (!p) throw fail(`项目不存在：${id}`, 404)
    return p
  }
  const name = clean(a.name || a.query, 80)
  if (!name) throw fail('需要提供 projectId（或项目名称）')
  const all = listProjects('')
  const exact = all.filter((p) => p.name === name || p.id === name)
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) throw fail(`找到多个同名项目，请改用 projectId：${exact.map((p) => `${p.id}(${p.name})`).join('、')}`)
  const fuzzy = all.filter((p) => p.name.includes(name))
  if (fuzzy.length === 1) return fuzzy[0]
  if (fuzzy.length > 1) throw fail(`匹配到多个项目，请改用 projectId：${fuzzy.slice(0, 5).map((p) => `${p.id}(${p.name})`).join('、')}`)
  throw fail(`项目不存在：${name}`, 404)
}

/** 修改当前会话的工作台草稿（不会触发付费生成）。 */
export function workbenchDraftUpdateTool(args = {}, sessionId = '') {
  const a = isObj(args) ? args : {}
  const action = clean(a.action, 20) || 'apply'
  if (action === 'undo') {
    const next = undoWorkbenchDraft(sessionId)
    const diff = next.draftChange || null
    return {
      ok: true,
      action: 'undo',
      undone: true,
      changed: ['undo'],
      draft: draftView(next),
      diff,
      conflicts: diff ? diff.conflicts || [] : [],
      undoAvailable: Array.isArray(next.draftUndo) && next.draftUndo.length > 0,
      note: '已撤销最近一次 Agent 草稿修改；尚未生成图片。',
      message: (diff && diff.summary) || '已撤销上一次草稿修改',
    }
  }
  const patch = {}
  const changed = []
  if (typeof a.prompt === 'string') { patch.prompt = a.prompt.slice(0, 4000); changed.push('prompt') }
  if (typeof a.requirement === 'string') { patch.requirement = a.requirement.slice(0, 2000); changed.push('requirement') }
  if (typeof a.mode === 'string' && a.mode) {
    if (!isSelectableMode(a.mode)) throw fail(`创作模式不可用：${a.mode}（支持：${MODE_ORDER.join(' / ')} / style）`)
    patch.mode = a.mode; changed.push('mode')
  }
  if (typeof a.style === 'string') { patch.style = a.style.slice(0, 80); changed.push('style') }
  if (typeof a.aspect === 'string' && a.aspect) { patch.aspect = a.aspect.slice(0, 20); changed.push('aspect') }
  if (typeof a.resolution === 'string' && a.resolution) { patch.resolution = a.resolution.slice(0, 20); changed.push('resolution') }
  if (a.presetId !== undefined) { patch.presetId = validatePresetId(a.presetId); changed.push('presetId') }
  if (a.count !== undefined) {
    const n = Math.round(Number(a.count))
    if (!Number.isFinite(n) || n < 1 || n > 4) throw fail('count 必须是 1–4 的整数')
    patch.count = n; changed.push('count')
  }
  if (typeof a.transparent === 'boolean') { patch.transparent = a.transparent; changed.push('transparent') }
  if (a.projectId !== undefined) {
    const id = clean(a.projectId, 80)
    if (id && !getProject(id)) throw fail(`项目不存在：${id}`, 404)
    patch.projectId = id; changed.push('projectId')
  }
  if (Array.isArray(a.roleIds) || Array.isArray(a.selectedRoleIds)) {
    const ids = (Array.isArray(a.roleIds) ? a.roleIds : a.selectedRoleIds).map((x) => clean(x, 80)).filter(Boolean).slice(0, 8)
    for (const id of ids) {
      if (!getRole(id)) throw fail(`角色不存在：${id}`, 404)
    }
    patch.selectedRoleIds = ids; changed.push('selectedRoleIds')
  }
  if (Array.isArray(a.refOps) || Array.isArray(a.refOperations)) {
    patch.refOps = Array.isArray(a.refOps) ? a.refOps : a.refOperations
    changed.push('refOps')
  }
  if (!changed.length) {
    throw fail('没有提供可修改的草稿字段（prompt / requirement / mode / style / aspect / resolution / presetId / count / transparent / projectId / roleIds / refOps）')
  }
  if (action === 'preview' || action === 'diff') {
    const preview = previewWorkbenchDraft(patch, sessionId)
    return {
      ok: true,
      action: 'preview',
      previewOnly: true,
      changed,
      draft: draftView(preview.draft),
      diff: preview.diff,
      conflicts: preview.diff.conflicts || [],
      note: '这是预览，尚未写入工作台草稿；确认后再用同样参数去掉 action:preview 应用。',
      message: '草稿变更预览：' + preview.diff.summary,
    }
  }
  if (action !== 'apply') throw fail(`不支持的 action：${action}（支持 apply / preview / undo）`)
  const next = updateWorkbenchDraft(patch, sessionId)
  const diff = next.draftChange || null
  return {
    ok: true,
    action: 'apply',
    changed,
    draft: draftView(next),
    diff,
    conflicts: diff ? diff.conflicts || [] : [],
    undoAvailable: Array.isArray(next.draftUndo) && next.draftUndo.length > 0,
    note: '已写入工作台草稿并同步到前端；尚未生成图片。请让用户确认后再调用 image_generate。如需撤销可用 action:undo。',
    message: '已更新工作台草稿：' + (diff ? diff.summary : changed.join(' / ')) + '；尚未生成图片',
  }
}

function compactProjectMetaOf(project) {
  const p = isObj(project) ? project : {}
  return {
    id: p.id || '',
    type: p.type || 'general',
    name: p.name || '',
    brief: p.brief || '',
    styleKeywords: p.styleKeywords || '',
    palette: p.palette || '',
    lighting: p.lighting || '',
    camera: p.camera || '',
    composition: p.composition || '',
    avoid: p.avoid || '',
    outfitMode: p.outfitMode || 'inherit',
    outfit: p.outfit || '',
    outfitRef: p.outfitRef || null,
    notes: p.notes || '',
    defaultPresetId: p.defaultPresetId || '',
    characterIds: Array.isArray(p.characterIds) ? p.characterIds : [],
    refs: Array.isArray(p.refs) ? p.refs : [],
    createdAt: p.createdAt || '',
    updatedAt: p.updatedAt || '',
  }
}

function compactProgressOf(progress) {
  const p = isObj(progress) ? progress : {}
  return {
    total: p.total || 0,
    finalized: p.finalized || 0,
    active: p.active || 0,
    pending: p.pending || 0,
    counts: p.counts || {},
    nextShot: p.nextShot || null,
  }
}

/** 项目操作默认精简视图：项目元信息 + 镜头预检摘要，完整提示词按需 compact:false 获取。 */
function projectManageView(action, project, options = {}) {
  const progress = projectProgressOf(project)
  if (options.full === true) {
    return {
      ok: true,
      action,
      project,
      progress,
      summary: projectSummaryText(project, options.maxSummary || (action === 'get' ? 2000 : 1600)),
    }
  }
  const checks = preflightProjectShots(project)
  const failed = checks.items.filter((item) => !item.ok).length
  const reviewCount = (progress.counts && progress.counts.review) || 0
  const notes = []
  if (failed) notes.push(`${failed} 个镜头预检未通过`)
  if (checks.truncatedCount) notes.push(`${checks.truncatedCount} 个镜头 apiPrompt 已压缩截断`)
  if (checks.warningCount) notes.push(`${checks.warningCount} 条提示词警告`)
  return {
    ok: true,
    action,
    compact: true,
    project: compactProjectMetaOf(project),
    progress: compactProgressOf(progress),
    shots: checks.items,
    checks: {
      ok: checks.ok,
      total: checks.total,
      okCount: checks.okCount,
      warningCount: checks.warningCount,
      truncatedCount: checks.truncatedCount,
      cost: checks.cost,
      presetError: checks.presetError,
    },
    message: `项目「${project.name}」：${progress.total} 个镜头（已定稿 ${progress.finalized} / 待审片 ${reviewCount} / 待生成 ${progress.pending || 0}）${notes.length ? '；' + notes.join('；') : ''}；完整项目（含完整提示词与 Style Bible 文本）用 compact:false 获取`,
  }
}

/** 项目管理 / Style Bible / 设为当前工作台项目。 */
export function projectManageTool(args = {}, sessionId = '') {
  const a = isObj(args) ? args : {}
  const action = clean(a.action, 30) || 'list'
  if (action === 'list') {
    const items = listProjects(a.query || '')
    return {
      ok: true,
      action,
      items: items.map((p) => {
        const progress = projectProgressOf(p)
        return {
          id: p.id, name: p.name, type: p.type || 'general', brief: p.brief, styleKeywords: p.styleKeywords, avoid: p.avoid,
          characters: p.characterIds.length, shots: p.shots.length, updatedAt: p.updatedAt,
          progress: { total: progress.total, finalized: progress.finalized, active: progress.active, counts: progress.counts, nextShot: progress.nextShot },
          active: (getWorkbenchContext(sessionId) || {}).projectId === p.id,
        }
      }),
      total: items.length,
    }
  }
  const compact = a.compact !== false
  if (action === 'get') {
    const project = resolveProject(a)
    return projectManageView(action, project, { full: !compact, maxSummary: 2000 })
  }
  if (action === 'create') {
    const project = createProject(a.patch && isObj(a.patch) ? a.patch : a)
    return projectManageView(action, project, { full: !compact })
  }
  if (action === 'update') {
    const project = resolveProject(a)
    const patch = a.patch && isObj(a.patch) ? a.patch : a
    const next = updateProject(project.id, patch)
    return projectManageView(action, next, { full: !compact })
  }
  if (action === 'delete') {
    const project = resolveProject(a)
    const result = deleteProject(project.id)
    if ((getWorkbenchContext(sessionId) || {}).projectId === project.id) {
      updateWorkbenchDraft({ projectId: '' }, sessionId)
    }
    return { ok: true, action, ...result }
  }
  if (action === 'set_active' || action === 'activate') {
    const project = resolveProject(a)
    const next = updateWorkbenchDraft({ projectId: project.id }, sessionId)
    return {
      ...projectManageView('set_active', project, { full: !compact, maxSummary: 1200 }),
      draft: { projectId: next.projectId },
    }
  }
  if (action === 'clear_active') {
    const next = updateWorkbenchDraft({ projectId: '' }, sessionId)
    return { ok: true, action, draft: { projectId: next.projectId } }
  }
  throw fail(`不支持的项目操作：${action}（支持 list / get / create / update / delete / set_active / clear_active）`)
}

function applyShotDraft(project, shot, sessionId, action) {
  const legacySheet = shot.mode === 'sheet'
  const draft = workbenchDraftUpdateTool({
    projectId: project.id,
    mode: legacySheet ? 'free' : (shot.mode || 'free'),
    prompt: shot.prompt || shot.description || shot.title,
    aspect: shot.aspect || undefined,
    resolution: shot.resolution || undefined,
    style: shot.style || undefined,
    requirement: !legacySheet
      ? shot.requirement
      : (shot.requirement || MODE_DEFS.sheet.requirement),
  }, sessionId)
  return {
    ok: true, action, projectId: project.id, shot, draft,
    ...(legacySheet ? {
      legacyModeMapped: true,
      note: '旧版设定图模式已下线，已按自由创作载入镜头并保留原提示词与要求；角色三视图请到角色库生成转面板',
    } : {}),
  }
}

/** 分镜 / 套图导演：镜头清单管理与结果回填。 */
export function storyboardManageTool(args = {}, sessionId = '') {
  const a = isObj(args) ? args : {}
  const action = clean(a.action, 30) || 'list'
  if (action === 'list') {
    const items = listProjects(a.query || '')
    return {
      ok: true,
      action,
      items: items.map((p) => {
        const progress = projectProgressOf(p)
        return {
          id: p.id, name: p.name,
          progress: { total: progress.total, finalized: progress.finalized, active: progress.active, counts: progress.counts, nextShot: progress.nextShot },
          shots: p.shots.map((s) => ({ id: s.id, title: s.title, status: s.status, historyId: s.historyId, finalHistoryId: s.finalHistoryId || '' })),
        }
      }),
    }
  }
  if (action === 'get') {
    const project = resolveProject(a)
    return { ok: true, action, project, shots: project.shots, progress: projectProgressOf(project) }
  }
  if (action === 'add_shots') {
    const project = resolveProject(a)
    const shots = Array.isArray(a.shots) ? a.shots : (isObj(a.shot) ? [a.shot] : [])
    const result = addShots(project.id, shots)
    return { ok: true, action, projectId: project.id, shots: result.shots, total: result.project.shots.length, progress: projectProgressOf(result.project) }
  }
  if (action === 'update_shot') {
    const project = resolveProject(a)
    const shotId = clean(a.shotId || a.shot, 80)
    if (!shotId) throw fail('需要 shotId')
    const patch = a.patch && isObj(a.patch) ? a.patch : a
    const result = updateShot(project.id, shotId, patch)
    return { ok: true, action, projectId: project.id, shot: result.shot, progress: projectProgressOf(result.project) }
  }
  if (action === 'remove_shot') {
    const project = resolveProject(a)
    const shotId = clean(a.shotId || a.shot, 80)
    if (!shotId) throw fail('需要 shotId')
    const result = deleteShot(project.id, shotId)
    return { ok: true, action, projectId: project.id, ...result }
  }
  if (action === 'attach_result') {
    const project = resolveProject(a)
    const shotId = clean(a.shotId || a.shot, 80)
    if (!shotId) throw fail('需要 shotId')
    const historyId = clean(a.historyId || a.id, 120)
    if (!historyId) throw fail('需要 historyId')
    const status = ['planned', 'running', 'done', 'failed', 'skipped'].includes(a.status) ? a.status : 'done'
    const result = updateShot(project.id, shotId, {
      historyId,
      status,
      ...(a.final === true ? { finalHistoryId: historyId } : {}),
      ...(typeof a.note === 'string' ? { note: a.note } : {}),
    })
    return { ok: true, action, projectId: project.id, shot: result.shot, progress: projectProgressOf(result.project) }
  }
  if (action === 'apply_shot') {
    const project = resolveProject(a)
    const shotId = clean(a.shotId || a.shot, 80)
    const shot = project.shots.find((s) => s.id === shotId)
    if (!shot) throw fail('镜头不存在', 404)
    return applyShotDraft(project, shot, sessionId, action)
  }
  if (action === 'next' || action === 'apply_next') {
    const project = resolveProject(a)
    const progress = projectProgressOf(project)
    if (!progress.nextShot) throw fail('没有待处理的镜头（全部已定稿或跳过）', 409)
    const shot = project.shots.find((s) => s.id === progress.nextShot.id)
    if (!shot) throw fail('镜头不存在', 404)
    const result = applyShotDraft(project, shot, sessionId, 'next')
    return { ...result, progress, remainingActive: progress.active }
  }
  throw fail(`不支持的分镜操作：${action}（支持 list / get / add_shots / update_shot / remove_shot / attach_result / apply_shot / next）`)
}

function buildReviewDraftPatch(record, review, opts = {}) {
  const o = isObj(opts) ? opts : {}
  const patch = {}
  const suggested = clean(review && review.suggestedPrompt, 4000)
  if (suggested) patch.prompt = suggested
  else if (record && typeof record.prompt === 'string' && record.prompt.trim()) patch.prompt = record.prompt
  if (o.includeParams !== false && isObj(record)) {
    if (typeof record.mode === 'string' && isSelectableMode(record.mode)) patch.mode = record.mode
    if (typeof record.style === 'string') patch.style = record.style.slice(0, 80)
    if (typeof record.aspect === 'string' && record.aspect) patch.aspect = record.aspect.slice(0, 20)
    if (typeof record.resolution === 'string' && record.resolution) patch.resolution = record.resolution.slice(0, 20)
    if (typeof record.requirement === 'string') patch.requirement = record.requirement.slice(0, 2000)
    const presetId = clean(record.presetId, 80)
    if (presetId && (getConfig().presets || []).some((preset) => preset.id === presetId)) patch.presetId = presetId
  }
  if (o.attachSource === true && isObj(record) && record.id) {
    patch.mode = 'edit'
    patch.refOps = [{
      op: 'replace',
      slot: 'base',
      ref: {
        type: 'history',
        historyId: record.id,
        index: Math.max(0, Math.round(Number(o.index) || 0)),
        label: '评图来源',
      },
    }]
  }
  return patch
}

/** AI 评图工具：返回结构化结果 + 文本摘要；传 applyToDraft 可把建议直接写入当前会话草稿（不生成）。 */
export async function imageReviewTool(ctx, args = {}, opts = {}) {
  const a = isObj(args) ? args : {}
  const sessionId = isObj(opts) ? (opts.sessionId || '') : ''
  const batchIds = Array.isArray(a.historyIds) ? a.historyIds.filter((id) => typeof id === 'string' && id.trim()) : []
  if (batchIds.length) {
    if (a.applyToDraft === true) throw fail('批量评图不支持 applyToDraft；请对单张 historyId 使用', 400)
    const started = startReviewBatch(ctx, {
      historyIds: batchIds,
      roleId: a.roleId,
      projectId: a.projectId,
      focus: a.focus,
      force: a.force === true,
    })
    const job = await waitForJob(started.jobId, { timeoutMs: 10 * 60 * 1000 })
    const summary = job && job.result ? reviewBatchSummaryText(job.result) : ''
    return {
      ok: job && job.status === 'done',
      batch: true,
      jobId: started.jobId,
      status: job ? job.status : 'unknown',
      summary,
      ...(job && job.result ? job.result : {}),
    }
  }
  if (!a.historyId) throw Object.assign(new Error('image_review 需要 historyId 或 historyIds'), { status: 400 })
  const result = await reviewHistoryImage(ctx, a)
  const review = result.review
  const record = result.record || findHistory(a.historyId)
  const suggestedDraftPatch = buildReviewDraftPatch(record, review, { includeParams: true, attachSource: false, index: a.index })
  const applyPatch = buildReviewDraftPatch(record, review, {
    includeParams: a.includeParams !== false,
    attachSource: a.attachSource === true,
    index: a.index,
  })
  const suggestedActions = []
  if (Object.keys(applyPatch).length) {
    suggestedActions.push({
      id: 'preview_review_draft',
      label: '预览 AI 评图建议草稿',
      tool: 'workbench_draft_update',
      args: { action: 'preview', ...applyPatch },
      reason: '仅预览草稿差异，不会生成图片',
    })
    suggestedActions.push({
      id: 'apply_review_draft',
      label: '应用 AI 评图建议到草稿',
      tool: 'workbench_draft_update',
      args: { action: 'apply', ...applyPatch },
      reason: '写入当前会话草稿并同步工作台，不调用生图模型',
    })
  }
  let draftUpdate = null
  if (a.applyToDraft === true) {
    if (!Object.keys(applyPatch).length) throw fail('这条评图没有可写入草稿的建议', 400)
    draftUpdate = workbenchDraftUpdateTool({
      ...applyPatch,
      action: a.previewDraft === true ? 'preview' : 'apply',
    }, sessionId)
  }
  return {
    ok: true,
    historyId: review.historyId,
    review,
    summary: reviewSummaryText(review),
    model: review.model || '',
    suggestedDraftPatch,
    suggestedActions,
    ...(draftUpdate ? { draftUpdate, draftApplied: a.previewDraft !== true } : {}),
    message: draftUpdate
      ? (a.previewDraft === true ? '已生成草稿变更预览，尚未写入工作台' : '已把 AI 评图建议写入当前工作台草稿；尚未生成图片')
      : '评图完成；可把 suggestedDraftPatch 交给 workbench_draft_update 预览 / 应用',
  }
}

export async function referenceAnalyzeTool(ctx, args = {}) {
  const a = isObj(args) ? args : {}
  if (Array.isArray(a.items) || Array.isArray(a.sources)) return analyzeReferenceBatch(ctx, a)
  return analyzeReference(ctx, a)
}

export async function imageCompareTool(ctx, args = {}) {
  const a = isObj(args) ? args : {}
  const result = await compareHistoryImages(ctx, a)
  return {
    ok: true,
    comparison: result.comparison,
    summary: comparisonSummaryText(result.comparison),
  }
}

export function referenceSaveAssetTool(args = {}) {
  return saveReferenceAsAsset(args)
}

export const __test = { resolveProject, buildReviewDraftPatch }
