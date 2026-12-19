/**
 * 项目批量生成：把项目内分镜镜头转换成独立生成计划并校验。
 * - 镜头可保存轻量参考图引用（library / upload / history / role），不保存 base64；
 * - character 模式优先使用项目关联角色（最多前 3 个角色），并合并镜头自己的非角色参考图；
 * - 局部修改 / 换装 / 姿势复刻等模式使用镜头已保存的参考图；缺失时由 planGeneration 返回明确校验错误。
 */
import { planGeneration, publicPlanPreview } from './engine.js'
import { getProject } from './projects.js'
import { getRole } from './roles.js'

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function clean(v, max = 80) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function characterRefsForProject(project, shot) {
  if (clean(shot && shot.mode, 30) !== 'character') return []
  const ids = Array.isArray(project.characterIds) ? project.characterIds.slice(0, 3) : []
  const refs = []
  ids.forEach((roleId, index) => {
    const role = getRole(clean(roleId, 80))
    if (!role) return
    refs.push({
      type: 'role',
      roleId: role.id,
      role: 'character',
      roleMain: index === 0,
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

function refsForShot(project, shot) {
  const fixed = Array.isArray(project && project.refs) ? project.refs : []
  const own = Array.isArray(shot && shot.refs) ? shot.refs : []
  if (clean(shot && shot.mode, 30) !== 'character') return mergeRefLists(fixed, own)
  const projectRefs = characterRefsForProject(project, shot)
  const ownRoleRefs = own.filter((ref) => ref && ref.type === 'role')
  const ownOtherRefs = own.filter((ref) => ref && ref.type !== 'role')
  const base = projectRefs.length ? projectRefs : ownRoleRefs
  return mergeRefLists(fixed, base, ownOtherRefs)
}

function bodyForShot(project, shot, presetId = '') {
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
  return { project, items, successful }
}
