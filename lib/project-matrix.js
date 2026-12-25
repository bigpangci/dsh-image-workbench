/**
 * 矩阵铺镜头：按 角色 × 服装 × 场景 × 姿势 组合出批量镜头。
 * - 只做本地数据组织与校验，不调用生图模型、不产生历史记录；
 * - preview 返回预览项与截断警告，apply 按客户端确认的 items 写入并统一批次 id；
 * - 有效角色规则：镜头 roleIds 非空时覆盖项目阵容，否则沿用 project.characterIds 前 3 个。
 */
import { randomBytes } from 'node:crypto'

import { getEntry } from './library.js'
import { addShots, getProject, MAX_SHOTS } from './projects.js'
import { getRole } from './roles.js'

const MAX_MATRIX_ITEMS = 60
const DEFAULT_SAMPLE = 12
const ROLE_LIMIT = 3
const OUT_FIT = 500
const SCENE_TEXT_MAX = 300
const POSE_TEXT_MAX = 300
const COMBOS = ['cartesian', 'zip', 'sample']

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function clean(v, max = 80) { return typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, max) : '' }

function normalizeIdList(raw, max = 120) {
  const list = Array.isArray(raw) ? raw : []
  const out = []
  let duplicate = false
  for (const item of list) {
    const value = typeof item === 'string' ? item : (isObj(item) ? item.id : '')
    const id = clean(value, max)
    if (!id) continue
    if (out.includes(id)) { duplicate = true; continue }
    out.push(id)
  }
  return { list: out, duplicate }
}

function normalizeTextList(raw, max = 500) {
  const list = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(/\r?\n/) : [])
  const out = []
  let duplicate = false
  for (const item of list) {
    const value = clean(item, max)
    if (!value) continue
    if (out.includes(value)) { duplicate = true; continue }
    out.push(value)
  }
  return { list: out, duplicate }
}

function normalizeAxis(raw, kind, textMax) {
  const r = isObj(raw) ? raw : {}
  const ids = normalizeIdList(r.ids)
  const texts = normalizeTextList(r.texts !== undefined ? r.texts : r.text, textMax)
  const allowed = kind === 'outfits' ? ['inherit', 'library', 'text'] : ['none', 'library', 'text']
  const fallback = kind === 'outfits' ? 'inherit' : 'none'
  let mode = clean(r.mode, 20)
  if (!allowed.includes(mode)) {
    mode = ids.list.length ? 'library' : (texts.list.length ? 'text' : fallback)
  }
  if (mode === 'library' && !ids.list.length) mode = fallback
  if (mode === 'text' && !texts.list.length) mode = fallback
  return { mode, ids: ids.list, texts: texts.list, duplicate: ids.duplicate || texts.duplicate }
}

function clampSample(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_SAMPLE
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n)) return DEFAULT_SAMPLE
  return Math.max(1, Math.min(MAX_MATRIX_ITEMS, n))
}

/** 规范化矩阵请求；不校验角色 / 素材是否存在（由 preview / apply 按项目上下文校验）。 */
export function normalizeMatrixInput(raw) {
  const r = isObj(raw) ? raw : {}
  const basePrompt = clean(r.basePrompt, 1000)
  const roles = normalizeIdList(r.roles)
  const outfits = normalizeAxis(r.outfits, 'outfits', OUT_FIT)
  const scenes = normalizeAxis(r.scenes, 'scenes', SCENE_TEXT_MAX)
  const poses = normalizeAxis(r.poses, 'poses', POSE_TEXT_MAX)
  const comboCandidate = clean(r.combo, 20)
  const combo = COMBOS.includes(comboCandidate) ? comboCandidate : 'cartesian'
  const warnings = []
  if (roles.duplicate || outfits.duplicate || scenes.duplicate || poses.duplicate) warnings.push('已忽略重复项')
  return {
    mode: 'character',
    basePrompt,
    roles: roles.list.slice(0, ROLE_LIMIT),
    outfits: { mode: outfits.mode, ids: outfits.ids, texts: outfits.texts },
    scenes: { mode: scenes.mode, ids: scenes.ids, texts: scenes.texts },
    poses: { mode: poses.mode, ids: poses.ids, texts: poses.texts },
    combo,
    sample: clampSample(r.sample),
    aspect: clean(r.aspect, 20),
    resolution: clean(r.resolution, 20),
    style: clean(r.style, 80),
    warnings,
  }
}

function hasAxisSelection(input) {
  const used = (axis) => (axis.mode === 'library' && axis.ids.length > 0) || (axis.mode === 'text' && axis.texts.length > 0)
  return !!(input.basePrompt || input.roles.length || used(input.outfits) || used(input.scenes) || used(input.poses))
}

function lookup(map, id) {
  if (!map) return null
  if (typeof map.get === 'function') return map.get(id) || null
  return isObj(map) ? (map[id] || null) : null
}

function roleValues(input, catalogs) {
  if (!input.roles.length) return [{ id: '', kind: 'inherit', label: '项目角色' }]
  return input.roles.map((id) => {
    const info = lookup(catalogs && catalogs.roles, id)
    return { id, kind: 'role', label: (info && info.label) || id }
  })
}

function outfitValues(axis, catalogs) {
  if (axis.mode === 'library' && axis.ids.length) {
    return axis.ids.map((id) => {
      const info = lookup(catalogs && catalogs.outfits, id)
      return { id, kind: 'library', label: (info && info.label) || id, file: (info && info.file) || '' }
    })
  }
  if (axis.mode === 'text' && axis.texts.length) {
    return axis.texts.map((text) => ({ kind: 'text', text, label: text }))
  }
  return [{ kind: 'inherit', label: '角色默认' }]
}

function refAxisValues(axis, catalogs, catalogKey) {
  if (axis.mode === 'library' && axis.ids.length) {
    return axis.ids.map((id) => {
      const info = lookup(catalogs && catalogs[catalogKey], id)
      return { id, kind: 'library', label: (info && info.label) || id, file: (info && info.file) || '' }
    })
  }
  if (axis.mode === 'text' && axis.texts.length) {
    return axis.texts.map((text) => ({ kind: 'text', text, label: text }))
  }
  return [{ kind: 'none', label: '' }]
}

export function buildMatrixItem(roleValue, outfitValue, sceneValue, poseValue, input) {
  const labels = [roleValue, outfitValue, sceneValue, poseValue]
    .map((value) => (value && value.label) || '')
    .filter(Boolean)
  const plainDefaults = !input.roles.length && outfitValue.kind === 'inherit' && sceneValue.kind === 'none' && poseValue.kind === 'none'
  const axisText = (plainDefaults ? '角色写真' : labels.join(' · ')).slice(0, 200)
  const title = axisText.slice(0, 100)

  const roleName = roleValue && roleValue.id ? roleValue.label : '主角'
  const parts = [input.basePrompt || `角色写真：${roleName}`]
  if (sceneValue.kind === 'text') parts.push(`场景：${sceneValue.text}`)
  if (poseValue.kind === 'text') parts.push(`姿势：${poseValue.text}`)
  const prompt = parts.join('。').slice(0, 2000).trim()

  let outfitMode = 'inherit'
  let outfit = ''
  let outfitRef = null
  if (outfitValue.kind === 'library') {
    outfitMode = 'reference'
    outfitRef = {
      type: 'library', role: 'outfit', category: 'outfits', id: outfitValue.id,
      file: outfitValue.file || '', label: outfitValue.label, name: outfitValue.label,
    }
  } else if (outfitValue.kind === 'text') {
    outfitMode = 'text'
    outfit = String(outfitValue.text || '').slice(0, OUT_FIT)
  }

  const refs = []
  if (sceneValue.kind === 'library') {
    refs.push({
      type: 'library', role: 'scene', category: 'scenes', id: sceneValue.id,
      file: sceneValue.file || '', label: sceneValue.label, name: sceneValue.label,
    })
  }
  if (poseValue.kind === 'library') {
    refs.push({
      type: 'library', role: 'pose', category: 'poses', id: poseValue.id,
      file: poseValue.file || '', label: poseValue.label, name: poseValue.label,
    })
  }

  return {
    title,
    description: input.basePrompt,
    prompt,
    mode: 'character',
    aspect: input.aspect,
    resolution: input.resolution,
    style: input.style,
    requirement: '',
    roleIds: roleValue && roleValue.id ? [roleValue.id] : [],
    outfitMode,
    outfit,
    outfitRef,
    refs,
    axis: axisText,
    note: '',
  }
}

function combinationsTotal(lengths) {
  return lengths.reduce((total, len) => total * Math.max(0, len), 1)
}

function decodeIndex(index, lengths) {
  const picked = new Array(lengths.length)
  let rest = index
  for (let i = lengths.length - 1; i >= 0; i--) {
    const len = Math.max(1, lengths[i])
    picked[i] = rest % len
    rest = Math.floor(rest / len)
  }
  return picked
}

function planNormalizedMatrixItems(project, input, catalogs = {}) {
  const axes = [
    roleValues(input, catalogs),
    outfitValues(input.outfits, catalogs),
    refAxisValues(input.scenes, catalogs, 'scenes'),
    refAxisValues(input.poses, catalogs, 'poses'),
  ]
  const lengths = axes.map((list) => list.length)
  const poolTotal = combinationsTotal(lengths)
  const sampleTotal = input.combo === 'sample' ? Math.min(input.sample, poolTotal) : 0
  const total = input.combo === 'sample' ? sampleTotal : (input.combo === 'zip' ? Math.max(...lengths) : poolTotal)
  const room = Math.max(0, MAX_SHOTS - (Array.isArray(project && project.shots) ? project.shots.length : 0))
  const maxNew = Math.min(MAX_MATRIX_ITEMS, room)
  const applied = Math.min(total, maxNew)
  const warnings = Array.isArray(input.warnings) ? input.warnings.slice() : []
  const pushWarning = (message) => { if (!warnings.includes(message)) warnings.push(message) }
  if (total > MAX_MATRIX_ITEMS) pushWarning(`超过单次上限 ${MAX_MATRIX_ITEMS}，仅保留前 ${MAX_MATRIX_ITEMS} 个`)
  if (room < Math.min(total, MAX_MATRIX_ITEMS)) pushWarning(`项目仅剩余 ${room} 个镜头位`)

  let selectedIndexes = null
  if (input.combo === 'sample') {
    selectedIndexes = []
    if (total >= poolTotal) {
      for (let i = 0; i < total; i++) selectedIndexes.push(i)
    } else {
      const picked = new Set()
      while (picked.size < total) picked.add(Math.floor(Math.random() * poolTotal))
      selectedIndexes = [...picked]
    }
  }

  const items = []
  for (let i = 0; i < applied; i++) {
    let values
    if (input.combo === 'zip') {
      values = axes.map((list, axisIndex) => list[i % list.length])
    } else if (input.combo === 'sample') {
      values = decodeIndex(selectedIndexes[i], lengths).map((idx, axisIndex) => axes[axisIndex][idx])
    } else {
      values = decodeIndex(i, lengths).map((idx, axisIndex) => axes[axisIndex][idx])
    }
    items.push(buildMatrixItem(values[0], values[1], values[2], values[3], input))
  }

  return {
    total,
    applied,
    truncated: total > applied,
    room,
    maxNew,
    warnings,
    items,
  }
}

/** 纯函数：组合轴、映射字段、截断并生成 warnings。 */
export function planMatrixItems(project, rawInput, catalogs = {}) {
  const input = normalizeMatrixInput(rawInput)
  if (!hasAxisSelection(input)) throw fail('请填写基础描述或至少选择一项角色 / 服装 / 场景 / 姿势', 400)
  return planNormalizedMatrixItems(project, input, catalogs)
}

function entryFile(entry) {
  if (!entry) return ''
  if (typeof entry.cover === 'string' && entry.cover) return entry.cover
  const first = Array.isArray(entry.images) && entry.images[0]
  return first && typeof first.file === 'string' ? first.file : ''
}

function buildCatalogs(input) {
  const roles = new Map()
  for (const id of input.roles) {
    const role = getRole(id)
    if (!role) throw fail(`角色不存在：${id}`, 400)
    roles.set(id, { label: role.name || id })
  }
  const libraryMap = (axis, category) => {
    const map = new Map()
    if (axis.mode !== 'library') return map
    for (const id of axis.ids) {
      const entry = getEntry(category, id)
      if (!entry) throw fail(`参考素材不存在：${id}`, 404)
      map.set(id, { label: entry.name || id, file: entryFile(entry) })
    }
    return map
  }
  return {
    roles,
    outfits: libraryMap(input.outfits, 'outfits'),
    scenes: libraryMap(input.scenes, 'scenes'),
    poses: libraryMap(input.poses, 'poses'),
  }
}

/** 预览矩阵铺镜头：校验项目 / 角色 / 素材后返回预览项，不写入项目。 */
export function previewProjectMatrix(projectId, rawInput) {
  const project = getProject(clean(projectId, 80))
  if (!project) throw fail('项目不存在', 404)
  const input = normalizeMatrixInput(rawInput)
  if (!hasAxisSelection(input)) throw fail('请填写基础描述或至少选择一项角色 / 服装 / 场景 / 姿势', 400)
  const catalogs = buildCatalogs(input)
  const plan = planNormalizedMatrixItems(project, input, catalogs)
  return { ok: true, ...plan }
}

function validateLibraryRef(ref) {
  if (!isObj(ref) || clean(ref.type, 20) !== 'library') return
  const category = clean(ref.category, 40)
  const id = clean(ref.id, 120)
  if (!category || !id) return
  if (!getEntry(category, id)) throw fail(`参考素材不存在：${id}`, 404)
}

function validateApplyItem(raw) {
  if (!isObj(raw)) throw fail('镜头数据格式错误', 400)
  const roleIds = Array.isArray(raw.roleIds) ? raw.roleIds : []
  for (const item of roleIds) {
    const id = clean(typeof item === 'string' ? item : (isObj(item) ? item.id : ''), 80)
    if (id && !getRole(id)) throw fail(`角色不存在：${id}`, 400)
  }
  validateLibraryRef(raw.outfitRef)
  if (Array.isArray(raw.refs)) raw.refs.forEach(validateLibraryRef)
}

function makeBatchId() {
  return `mtx-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}`
}

/** 应用矩阵铺镜头：以客户端确认的 items 为准，统一写入服务端批次 id。 */
export function applyProjectMatrix(projectId, payload = {}) {
  const project = getProject(clean(projectId, 80))
  if (!project) throw fail('项目不存在', 404)
  const body = isObj(payload) ? payload : {}
  if (!Array.isArray(body.items)) throw fail('请提供镜头列表', 400)
  const items = body.items
  if (!items.length) throw fail('请至少提供一个镜头', 400)
  if (items.length > MAX_MATRIX_ITEMS) throw fail(`单次最多铺设 ${MAX_MATRIX_ITEMS} 个镜头`, 400)
  for (const item of items) validateApplyItem(item)
  const room = Math.max(0, MAX_SHOTS - project.shots.length)
  if (items.length > room) {
    throw fail(`项目镜头容量不足：还可添加 ${room} 个，本次尝试添加 ${items.length} 个`, 409)
  }
  const batchId = makeBatchId()
  const prepared = items.map((item) => ({ ...item, batchId }))
  const created = addShots(project.id, prepared)
  return { ok: true, project: created.project, shots: created.shots, batchId }
}

export const __test = {
  MAX_MATRIX_ITEMS,
  normalizeMatrixInput,
  planMatrixItems,
  buildMatrixItem,
  makeBatchId,
}
