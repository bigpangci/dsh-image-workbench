/**
 * 项目批量生成：把项目内分镜镜头转换成独立生成计划并校验。
 * - 镜头可保存轻量参考图引用（library / upload / history / role），不保存 base64；
 * - character 模式优先使用项目关联角色（最多前 3 个角色），并合并镜头自己的非角色参考图；
 * - 局部修改 / 换装 / 姿势复刻等模式使用镜头已保存的参考图；缺失时由 planGeneration 返回明确校验错误。
 */
import { estimatePlanCost } from './budget.js'
import { getConfig, resolvePreset } from './config.js'
import { composePreview, planGeneration, publicPlanPreview } from './engine.js'
import { getProject } from './projects.js'
import { getRole } from './roles.js'

const MAX_BATCH_ITEMS = 40

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function clean(v, max = 80) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

/** 有效角色规则：镜头 roleIds 非空时覆盖项目阵容，否则沿用项目角色前 3 个。 */
export function effectiveRoleIds(project, shot) {
  const shotIds = Array.isArray(shot && shot.roleIds)
    ? [...new Set(shot.roleIds.map((id) => clean(id, 80)).filter(Boolean))]
    : []
  const castIds = Array.isArray(project && project.characterIds)
    ? [...new Set(project.characterIds.map((id) => clean(id, 80)).filter(Boolean))]
    : []
  return (shotIds.length ? shotIds : castIds).slice(0, 3)
}

function characterRefsFor(project, shot) {
  if (clean(shot && shot.mode, 30) !== 'character') return []
  const ids = effectiveRoleIds(project, shot)
  const refs = []
  ids.forEach((roleId) => {
    const role = getRole(clean(roleId, 80))
    if (!role) return
    refs.push({
      type: 'role',
      roleId: role.id,
      role: 'character',
      roleMain: refs.length === 0,
      label: role.name || '',
    })
  })
  return refs
}

function refIdentityKey(ref) {
  const r = ref && typeof ref === 'object' ? ref : {}
  return [r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '', r.historyId || '', r.index || 0, r.roleId || '', r.refId || ''].join('|')
}

function mergeRefLists() {
  const out = []
  const seen = new Set()
  for (let i = 0; i < arguments.length; i++) {
    const list = Array.isArray(arguments[i]) ? arguments[i] : []
    for (const ref of list) {
      if (!ref || typeof ref !== 'object') continue
      const key = ref && ref.type === 'role'
        ? `role|${ref.role || ''}|${ref.roleId || ''}|${ref.refId || ''}`
        : refIdentityKey(ref)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(ref)
    }
  }
  return out
}

export function refsForShot(project, shot) {
  const fixed = Array.isArray(project && project.refs) ? project.refs : []
  const own = Array.isArray(shot && shot.refs) ? shot.refs : []
  if (clean(shot && shot.mode, 30) !== 'character') return mergeRefLists(fixed, own)
  const projectRefs = characterRefsFor(project, shot)
  const ownRoleRefs = own.filter((ref) => ref && ref.type === 'role')
  const ownOtherRefs = own.filter((ref) => ref && ref.type !== 'role')
  const hasConfiguredRoles = !!(shot && Array.isArray(shot.roleIds) && shot.roleIds.length) ||
    !!(project && Array.isArray(project.characterIds) && project.characterIds.length)
  const base = projectRefs.length ? projectRefs : (hasConfiguredRoles ? [] : ownRoleRefs)
  return mergeRefLists(fixed, base, ownOtherRefs)
}

export function bodyForShot(project, shot, presetId = '') {
  return {
    mode: clean(shot.mode, 30) || 'free',
    prompt: String(shot.prompt || shot.description || shot.title || '').trim(),
    requirement: shot.requirement ? String(shot.requirement) : undefined,
    style: clean(shot.style, 80),
    aspect: clean(shot.aspect, 20) || undefined,
    resolution: clean(shot.resolution, 20) || undefined,
    projectId: project.id,
    shotId: shot.id,
    presetId: clean(presetId, 80) || undefined,
    count: 1,
    refs: refsForShot(project, shot),
  }
}

/**
 * 为项目构建批量生成预览。
 * shotIds 未提供时默认选择 planned / failed 镜头；显式传入时按传入 ID 处理并校验存在性。
 */
export function previewProjectBatch(projectId, shotIds, overrides = {}) {
  const project = getProject(clean(projectId, 80))
  if (!project) throw fail('项目不存在', 404)
  const aspectOverride = clean(overrides && overrides.aspect, 20)
  const resolutionOverride = clean(overrides && overrides.resolution, 20)
  const presetId = clean(overrides && overrides.presetId, 80) || clean(project.defaultPresetId, 80)
  const requested = Array.isArray(shotIds)
    ? [...new Set(shotIds.map((id) => clean(id, 80)).filter(Boolean))]
    : []
  let shots = []
  if (requested.length) {
    for (const id of requested) {
      const shot = project.shots.find((item) => item.id === id)
      if (!shot) throw fail(`镜头不存在或已删除：${id}`, 400)
      shots.push(shot)
    }
  } else {
    shots = project.shots.filter((shot) => shot.status === 'planned' || shot.status === 'failed')
  }
  if (!shots.length) throw fail('没有可批量生成的镜头', 400)

  const items = []
  const successful = []
  for (const shot of shots) {
    const title = shot.title || '未命名镜头'
    if (shot.mode === 'sheet') {
      items.push({ shotId: shot.id, title, ok: false, mode: shot.mode, prompt: shot.prompt || '', error: '旧版设定图模式已下线，请先载入工作台转换后使用' })
      continue
    }
    const body = bodyForShot(project, shot, presetId)
    if (aspectOverride) body.aspect = aspectOverride
    if (resolutionOverride) body.resolution = resolutionOverride
    try {
      const plan = planGeneration(body)
      const preview = publicPlanPreview(plan)
      successful.push({ shotId: shot.id, plan, body })
      items.push({
        shotId: shot.id,
        title,
        ok: true,
        mode: preview.mode,
        prompt: preview.prompt,
        fullPrompt: preview.fullPrompt,
        apiPrompt: preview.apiPrompt,
        promptChars: preview.promptChars,
        maxChars: preview.maxChars,
        compacted: preview.compacted === true,
        truncation: preview.truncation || null,
        aspect: preview.aspect,
        resolution: preview.resolution,
        model: preview.model,
        presetId: preview.presetId || '',
        presetName: preview.presetName || '',
        cost: preview.cost,
        outfit: preview.outfit || null,
        warnings: Array.isArray(preview.warnings) ? preview.warnings : [],
        refsCount: Array.isArray(preview.refs) ? preview.refs.length : (Array.isArray(body.refs) ? body.refs.length : 0),
        error: '',
      })
    } catch (e) {
      items.push({
        shotId: shot.id,
        title,
        ok: false,
        mode: body.mode,
        prompt: body.prompt,
        outfit: null,
        refsCount: Array.isArray(body.refs) ? body.refs.length : 0,
        error: String((e && e.message) || e),
      })
    }
  }
  if (successful.length > MAX_BATCH_ITEMS) {
    throw fail(`单次批量任务最多 ${MAX_BATCH_ITEMS} 项（当前 ${successful.length} 项），请先筛选或分批生成`, 400)
  }
  return { project, items, successful }
}

/** 服装方案的简短文字描述（供 Agent 精简视图展示）。 */
export function outfitTextOf(outfit) {
  const o = outfit && typeof outfit === 'object' ? outfit : null
  if (!o) return ''
  if (o.mode === 'text') return o.text || ''
  if (o.mode === 'reference') {
    const name = o.refName || o.text || '已选服装参考图'
    return `参考图：${name}${o.refName && o.text ? `（${o.text}）` : ''}`
  }
  if (o.mode === 'role') return '角色默认服装'
  return o.text || ''
}

function roundCost(n) { return Math.round(Number(n) * 1e6) / 1e6 }

/**
 * 保存前 / 查询时逐镜预检：不读取参考图字节、不调用模型，
 * 返回 apiPrompt 字数、截断与质量警告、生效服装方案和预估费用。
 */
export function preflightProjectShots(project, shots = null, overrides = {}) {
  const list = Array.isArray(shots) ? shots : (project && Array.isArray(project.shots) ? project.shots : [])
  const presetOverride = clean(overrides && overrides.presetId, 80)
  const presetId = presetOverride || clean(project && project.defaultPresetId, 80)
  let resolvedPreset = null
  try { resolvedPreset = resolvePreset(getConfig(), presetId) } catch { resolvedPreset = null }
  const aspectOverride = clean(overrides && overrides.aspect, 20)
  const resolutionOverride = clean(overrides && overrides.resolution, 20)
  const items = list.map((shot) => {
    const title = clean(shot && shot.title, 100) || '未命名镜头'
    const shotId = clean(shot && shot.id, 80)
    const status = clean(shot && shot.status, 20) || 'planned'
    if (!shot) return { shotId, title, status, ok: false, mode: '', outfit: '', error: '镜头不存在' }
    if (shot.mode === 'sheet') {
      return { shotId, title, status, ok: false, mode: shot.mode, outfit: '', error: '旧版设定图模式已下线，请先载入工作台转换后使用' }
    }
    const body = bodyForShot(project, shot, presetId)
    if (aspectOverride) body.aspect = aspectOverride
    if (resolutionOverride) body.resolution = resolutionOverride
    try {
      if (resolvedPreset && body.aspect && !resolvedPreset.caps.aspects.includes(body.aspect)) {
        throw fail(`画幅不合法：${body.aspect}（支持：${resolvedPreset.caps.aspects.join(' / ')}）`, 400)
      }
      if (resolvedPreset && body.resolution && !resolvedPreset.caps.resolutions.includes(body.resolution)) {
        throw fail(`分辨率不合法：${body.resolution}（支持：${resolvedPreset.caps.resolutions.join(' / ')}）`, 400)
      }
      const preview = composePreview(body)
      const validation = preview.validation && preview.validation.ok === false ? preview.validation : null
      const errors = validation && Array.isArray(validation.errors) ? validation.errors.filter(Boolean) : []
      if (errors.length) throw fail(errors.join('；'), 400)
      const rawCost = resolvedPreset ? estimatePlanCost({
        providerCfg: resolvedPreset.providerCfg,
        provider: resolvedPreset.provider,
        resolution: preview.resolution || body.resolution || '',
        aspect: preview.aspect || body.aspect || '',
        count: 1,
        refs: preview.refs,
      }) : null
      return {
        shotId,
        title,
        status,
        ok: true,
        mode: preview.mode,
        outfit: outfitTextOf(preview.outfit),
        aspect: preview.aspect || '',
        resolution: preview.resolution || '',
        style: clean(shot.style, 80),
        promptChars: Number(preview.promptChars) || 0,
        maxChars: Number(preview.maxChars) || 0,
        compacted: preview.compacted === true,
        truncated: !!preview.truncation,
        truncation: preview.truncation || null,
        warnings: Array.isArray(preview.warnings) ? preview.warnings : [],
        cost: rawCost ? {
          known: rawCost.known === true,
          amount: rawCost.known ? rawCost.amount : null,
          currency: rawCost.currency || '',
        } : null,
        error: '',
      }
    } catch (e) {
      return {
        shotId, title, status, ok: false,
        mode: body.mode, outfit: '', error: String((e && e.message) || e),
      }
    }
  })
  const okItems = items.filter((item) => item.ok)
  const costs = okItems.map((item) => item.cost).filter(Boolean)
  const currencies = [...new Set(costs.map((c) => c.currency).filter(Boolean))]
  const known = okItems.length > 0 && okItems.length === costs.length && costs.every((c) => c.known) && currencies.length === 1
  return {
    ok: items.length > 0 && items.every((item) => item.ok),
    total: items.length,
    okCount: okItems.length,
    warningCount: items.reduce((sum, item) => sum + (Array.isArray(item.warnings) ? item.warnings.length : 0), 0),
    truncatedCount: items.filter((item) => item.truncated === true).length,
    cost: {
      known,
      amount: known ? roundCost(costs.reduce((sum, c) => sum + (Number(c.amount) || 0), 0)) : null,
      currency: currencies.length === 1 ? currencies[0] : (costs[0] && costs[0].currency) || '',
    },
    presetError: resolvedPreset ? '' : '模型预设不可用，无法估算费用',
    items,
  }
}
