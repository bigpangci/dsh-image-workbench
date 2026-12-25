/**
 * 创作项目 / Style Bible / 分镜镜头：
 *   <DSH_HOME>/image-studio/workbench/projects.json
 *
 * 项目保存创作目标、风格圣经、固定角色、验收偏好与分镜清单。
 * 风格圣经会作为提示词的一部分参与生成（projectStyleBlock），并在 AI 助手 / Agent 上下文中可见。
 */
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { findHistory } from './history.js'
import { ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'
import { isSelectableMode } from './prompt.js'
import { isShotLocked, lockedShotIds } from './shot-locks.js'

const MAX_PROJECTS = 200
export const MAX_SHOTS = 120
const MAX_SHOT_CANDIDATES = 20
const MAX_SHOT_REFS = 10
const SHOT_REF_TYPES = ['library', 'upload', 'history', 'role']
const SHOT_STATUSES = ['planned', 'running', 'done', 'failed', 'skipped']
export const OUTFIT_MODES = ['inherit', 'role', 'text', 'reference']
const PROJECT_TYPE_VALUES = ['general', 'character', 'scene', 'product', 'storyboard']
const PROJECT_TYPE_LABELS = {
  general: '通用创作',
  character: '角色 / 人物',
  scene: '场景 / 环境',
  product: '商品 / 物品',
  storyboard: '分镜 / 故事',
}
const PROJECT_LIMITS = {
  type: 20,
  name: 80,
  brief: 1200,
  styleKeywords: 500,
  palette: 240,
  lighting: 240,
  camera: 240,
  composition: 240,
  avoid: 500,
  outfit: 500,
  notes: 1200,
  defaultPresetId: 80,
}
const SHOT_LIMITS = {
  title: 100,
  description: 1000,
  prompt: 2000,
  mode: 30,
  aspect: 20,
  resolution: 20,
  style: 80,
  requirement: 1200,
  outfitMode: 20,
  outfit: 500,
  note: 500,
  historyId: 120,
  finalHistoryId: 120,
  batchId: 80,
  axis: 200,
}
const ROLE_ID_LIMIT = 3
const HISTORY_REF_ROLE_LABELS = {
  character: '角色参考',
  outfit: '服装参考',
  pose: '姿势参考',
  scene: '场景参考',
  prop: '道具参考',
  extra: '镜头参考',
}
const HISTORY_REF_ROLES = Object.keys(HISTORY_REF_ROLE_LABELS)
const INTENDED_DIFF_KEYS = ['roles', 'outfit', 'refs']
const INTENDED_DIFF_VALUE_MAX = 2000
const INTENDED_DIFF_TOTAL_MAX = 4000

function filePath() {
  return path.join(workbenchRoot(), 'projects.json')
}

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function text(v, max) { return typeof v === 'string' ? v.slice(0, max) : '' }
function clean(v, max) { return text(v, max).replace(/\r/g, '').trim() }

function validateShotMode(mode) {
  if (typeof mode !== 'string') return
  const m = mode.trim()
  if (!m || isSelectableMode(m)) return
  throw fail('设定图 / 三视图模式已下线；角色三视图请到角色库生成「转面板」，新镜头请使用自由创作等模式', 400)
}

function normalizeOutfitMode(v, fallback = 'inherit') {
  const mode = clean(v, 20)
  return OUTFIT_MODES.includes(mode) ? mode : fallback
}

function normalizeOutfitRef(raw) {
  if (!raw) return null
  const list = normalizeShotRefs([isObj(raw) ? raw : null])
  if (!list.length) return null
  return { ...list[0], role: 'outfit' }
}

function validateShotsModes(shots) {
  const list = Array.isArray(shots) ? shots : (isObj(shots) ? [shots] : [])
  for (const shot of list) if (isObj(shot)) validateShotMode(shot.mode)
}

/** 校验整包镜头中的定稿引用：定稿必须属于该镜头自己的候选结果（含更新前已保存的候选）。 */
function validateShotFinals(currentShots, incomingShots) {
  const currentById = new Map((Array.isArray(currentShots) ? currentShots : []).map((shot) => [shot && shot.id, shot]))
  const list = Array.isArray(incomingShots) ? incomingShots : []
  for (const raw of list) {
    if (!isObj(raw)) continue
    const finalId = clean(raw.finalHistoryId, SHOT_LIMITS.finalHistoryId)
    if (!finalId) continue
    const id = clean(raw.id, 80)
    const current = currentById.get(id) || null
    const known = new Set()
    const add = (value) => { const v = clean(value, SHOT_LIMITS.historyId); if (v) known.add(v) }
    add(raw.historyId)
    for (const item of Array.isArray(raw.candidateHistoryIds) ? raw.candidateHistoryIds : []) add(item)
    if (current) {
      add(current.historyId)
      add(current.finalHistoryId)
      for (const item of Array.isArray(current.candidateHistoryIds) ? current.candidateHistoryIds : []) add(item)
    }
    if (!known.has(finalId)) throw fail('定稿结果必须属于该镜头的候选结果', 400)
  }
}

function normalizeShotRefs(raw) {
  const list = Array.isArray(raw) ? raw : []
  const out = []
  const seen = new Set()
  for (const item of list) {
    if (!isObj(item)) continue
    const type = clean(item.type, 20)
    if (!SHOT_REF_TYPES.includes(type)) continue
    const role = clean(item.role, 40) || 'extra'
    const ref = {
      type,
      role,
      label: clean(item.label || item.name, 80),
      description: text(item.description, 500),
    }
    if (type === 'library') {
      const category = clean(item.category, 40)
      const id = clean(item.id, 120)
      if (!category || !id) continue
      ref.category = category
      ref.id = id
      ref.file = clean(item.file, 200)
      ref.name = clean(item.name, 120)
    } else if (type === 'upload') {
      const tmpId = clean(item.tmpId || item.id, 120)
      if (!tmpId) continue
      ref.tmpId = tmpId
      ref.name = clean(item.name, 120)
    } else if (type === 'history') {
      const historyId = clean(item.historyId || item.id, 120)
      if (!historyId) continue
      ref.historyId = historyId
      ref.index = Math.max(0, Math.min(99, Number(item.index || 0) | 0))
      ref.name = clean(item.name, 120)
    } else if (type === 'role') {
      const roleId = clean(item.roleId || item.id, 80)
      if (!roleId) continue
      ref.roleId = roleId
      const refId = clean(item.refId, 80)
      if (refId) ref.refId = refId
      if (Array.isArray(item.refIds)) {
        const ids = [...new Set(item.refIds.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 80)))].slice(0, 30)
        if (ids.length) ref.refIds = ids
      }
      ref.name = clean(item.name, 120)
      if (typeof item.roleName === 'string') ref.roleName = clean(item.roleName, 120)
      if (typeof item.refRole === 'string') ref.refRole = clean(item.refRole, 80)
      if (typeof item.roleMain === 'boolean') ref.roleMain = item.roleMain
    }
    const key = [
      type, role, ref.category || '', ref.id || '', ref.file || '', ref.tmpId || '',
      ref.historyId || '', ref.index || 0, ref.roleId || '', ref.refId || '',
      Array.isArray(ref.refIds) ? ref.refIds.join(',') : '',
    ].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(ref)
    if (out.length >= MAX_SHOT_REFS) break
  }
  return out
}

function normalizeRoleIds(raw) {
  const list = Array.isArray(raw) ? raw : []
  const out = []
  for (const item of list) {
    const value = typeof item === 'string' ? item : (isObj(item) ? item.id : '')
    const id = clean(value, 80)
    if (!id || out.includes(id)) continue
    out.push(id)
    if (out.length >= ROLE_ID_LIMIT) break
  }
  return out
}

function normalizeIntendedDiffs(raw) {
  const r = isObj(raw) ? raw : {}
  const out = {}
  for (const key of INTENDED_DIFF_KEYS) {
    const value = typeof r[key] === 'string' ? r[key].slice(0, INTENDED_DIFF_VALUE_MAX) : ''
    if (!value) continue
    const trial = { ...out, [key]: value }
    if (JSON.stringify(trial).length > INTENDED_DIFF_TOTAL_MAX) continue
    out[key] = value
  }
  return out
}

function normalizeShotCandidates(r) {
  const historyId = clean(r.historyId, SHOT_LIMITS.historyId)
  const finalHistoryId = clean(r.finalHistoryId, SHOT_LIMITS.finalHistoryId)
  const source = Array.isArray(r.candidateHistoryIds) ? r.candidateHistoryIds : []
  const ids = []
  for (const item of [historyId, ...source]) {
    const id = clean(typeof item === 'string' ? item : '', SHOT_LIMITS.historyId)
    if (id && !ids.includes(id)) ids.push(id)
  }
  if (finalHistoryId && !ids.includes(finalHistoryId)) ids.push(finalHistoryId)
  let limited = ids.slice(0, MAX_SHOT_CANDIDATES)
  if (finalHistoryId && !limited.includes(finalHistoryId)) {
    limited = ids.filter((id) => id !== finalHistoryId).slice(0, MAX_SHOT_CANDIDATES - 1).concat(finalHistoryId)
  }
  return { historyId, finalHistoryId, candidateHistoryIds: limited }
}

function normalizeShot(raw, fallbackId = '') {
  const r = isObj(raw) ? raw : {}
  const now = new Date().toISOString()
  const status = SHOT_STATUSES.includes(r.status) ? r.status : 'planned'
  const candidates = normalizeShotCandidates(r)
  return {
    id: text(r.id, 80) || fallbackId || `shot-${randomUUID().slice(0, 8)}`,
    title: clean(r.title, SHOT_LIMITS.title) || '未命名镜头',
    description: clean(r.description, SHOT_LIMITS.description),
    prompt: text(r.prompt, SHOT_LIMITS.prompt).trim(),
    mode: clean(r.mode, SHOT_LIMITS.mode) || 'free',
    aspect: clean(r.aspect, SHOT_LIMITS.aspect),
    resolution: clean(r.resolution, SHOT_LIMITS.resolution),
    style: clean(r.style, SHOT_LIMITS.style),
    requirement: text(r.requirement, SHOT_LIMITS.requirement),
    outfitMode: normalizeOutfitMode(r.outfitMode),
    outfit: clean(r.outfit, SHOT_LIMITS.outfit),
    outfitRef: normalizeOutfitRef(r.outfitRef),
    refs: normalizeShotRefs(r.refs),
    roleIds: normalizeRoleIds(r.roleIds),
    batchId: clean(r.batchId, SHOT_LIMITS.batchId),
    axis: clean(r.axis, SHOT_LIMITS.axis),
    intendedDiffs: normalizeIntendedDiffs(r.intendedDiffs),
    status,
    historyId: candidates.historyId,
    candidateHistoryIds: candidates.candidateHistoryIds,
    finalHistoryId: candidates.finalHistoryId,
    note: text(r.note, SHOT_LIMITS.note),
    createdAt: text(r.createdAt, 40) || now,
    updatedAt: text(r.updatedAt, 40) || now,
  }
}

function normalizeProjectType(value) {
  const type = clean(value, 20)
  return PROJECT_TYPE_VALUES.includes(type) ? type : 'general'
}

function normalizeProject(raw, fallbackId = '') {
  const r = isObj(raw) ? raw : {}
  const now = new Date().toISOString()
  const shots = Array.isArray(r.shots) ? r.shots.slice(0, MAX_SHOTS).map((s, i) => normalizeShot(s, `shot-legacy-${i}`)) : []
  const characterIds = Array.isArray(r.characterIds)
    ? [...new Set(r.characterIds.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 80)))].slice(0, 30)
    : []
  const out = {
    id: text(r.id, 80) || fallbackId || `proj-${randomUUID().slice(0, 8)}`,
    type: normalizeProjectType(r.type),
    name: clean(r.name, PROJECT_LIMITS.name) || '未命名项目',
    brief: text(r.brief, PROJECT_LIMITS.brief).trim(),
    styleKeywords: clean(r.styleKeywords, PROJECT_LIMITS.styleKeywords),
    palette: clean(r.palette, PROJECT_LIMITS.palette),
    lighting: clean(r.lighting, PROJECT_LIMITS.lighting),
    camera: clean(r.camera, PROJECT_LIMITS.camera),
    composition: clean(r.composition, PROJECT_LIMITS.composition),
    avoid: clean(r.avoid, PROJECT_LIMITS.avoid),
    outfitMode: normalizeOutfitMode(r.outfitMode),
    outfit: clean(r.outfit, PROJECT_LIMITS.outfit),
    outfitRef: normalizeOutfitRef(r.outfitRef),
    notes: text(r.notes, PROJECT_LIMITS.notes).trim(),
    defaultPresetId: clean(r.defaultPresetId, 80),
    refs: normalizeShotRefs(r.refs),
    characterIds,
    shots,
    createdAt: text(r.createdAt, 40) || now,
    updatedAt: text(r.updatedAt, 40) || now,
  }
  return out
}

let cache = { path: '', sig: '', items: null }
let lastLoadWarning = ''

function fileSignature(file) {
  try {
    const st = statSync(file)
    return `${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return 'missing'
  }
}

function preserveCorrupt(file) {
  try {
    if (!existsSync(file)) return ''
    const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)
    const backup = `${file}.corrupt-${stamp}-${process.pid}`
    copyFileSync(file, backup)
    restrictFilePermissions(backup)
    return backup
  } catch {
    return ''
  }
}

export function getProjectsLoadWarning() { return lastLoadWarning }

export function invalidateProjectsCache() {
  cache = { path: '', sig: '', items: null }
  lastLoadWarning = ''
}

function readAll() {
  const file = filePath()
  const sig = fileSignature(file)
  if (cache.items && cache.path === file && cache.sig === sig) return cache.items.slice()
  if (sig === 'missing') {
    cache = { path: file, sig, items: [] }
    lastLoadWarning = ''
    return []
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(raw)) throw new Error('项目文件不是数组')
    const items = raw.slice(0, MAX_PROJECTS).map((item, i) => normalizeProject(item, `proj-legacy-${i}`))
    cache = { path: file, sig, items }
    lastLoadWarning = ''
    return items.slice()
  } catch (e) {
    const backup = preserveCorrupt(file)
    lastLoadWarning = backup
      ? `项目文件无法读取或解析，已保留损坏副本：${backup}`
      : `项目文件无法读取或解析：${String(e?.message || e)}`
    cache = { path: file, sig, items: [] }
    return []
  }
}

function writeAll(items) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = filePath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(items, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
  cache = { path: file, sig: fileSignature(file), items: items.slice() }
  lastLoadWarning = ''
}

function sortProjects(items) {
  return items.slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
}

export function listProjects(query = '') {
  const items = sortProjects(readAll())
  const q = clean(query, 100).toLowerCase()
  const filtered = q
    ? items.filter((p) => [p.name, p.brief, p.styleKeywords, p.notes, ...p.shots.map((s) => `${s.title} ${s.description} ${s.prompt}`)].join(' ').toLowerCase().includes(q))
    : items
  return filtered
}

export function getProject(id) {
  const key = clean(id, 80)
  if (!key) return null
  return readAll().find((p) => p.id === key) || null
}

export function createProject(input = {}) {
  const src = isObj(input) ? input : {}
  const name = clean(src.name, PROJECT_LIMITS.name)
  if (!name) throw fail('项目名称不能为空')
  validateShotsModes(src.shots)
  const all = readAll()
  if (all.length >= MAX_PROJECTS) throw fail(`最多保存 ${MAX_PROJECTS} 个项目，请先删除旧项目`, 400)
  const project = normalizeProject({ ...src, name, id: `proj-${randomUUID().slice(0, 8)}` })
  all.push(project)
  writeAll(all)
  return project
}

export function updateProject(id, patch = {}) {
  const key = clean(id, 80)
  const all = readAll()
  const index = all.findIndex((p) => p.id === key)
  if (index < 0) throw fail('项目不存在', 404)
  const current = all[index]
  const src = isObj(patch) ? patch : {}
  const merged = { ...current }
  for (const field of Object.keys(PROJECT_LIMITS)) {
    if (typeof src[field] === 'string') merged[field] = src[field]
  }
  if (Object.hasOwn(src, 'outfitRef')) merged.outfitRef = src.outfitRef
  if (Array.isArray(src.refs)) merged.refs = src.refs
  if (Array.isArray(src.characterIds)) merged.characterIds = src.characterIds
  if (Array.isArray(src.shots)) {
    validateShotsModes(src.shots)
    validateShotFinals(current.shots, src.shots)
    merged.shots = src.shots
  }
  merged.id = current.id
  merged.createdAt = current.createdAt
  merged.updatedAt = new Date().toISOString()
  const next = normalizeProject(merged)
  if (!next.name) next.name = '未命名项目'
  all[index] = next
  writeAll(all)
  return next
}

/** 查找把某条历史结果设为定稿的项目 / 镜头。 */
export function finalHistoryReferences(historyId) {
  const id = clean(historyId, 120)
  if (!id) return []
  const out = []
  for (const project of readAll()) {
    for (const shot of Array.isArray(project.shots) ? project.shots : []) {
      if (shot && shot.finalHistoryId === id) {
        out.push({
          projectId: project.id,
          projectName: project.name || '未命名项目',
          shotId: shot.id,
          shotTitle: shot.title || '未命名镜头',
        })
      }
    }
  }
  return out
}

export function deleteProject(id) {
  const key = clean(id, 80)
  const all = readAll()
  const next = all.filter((p) => p.id !== key)
  if (next.length === all.length) throw fail('项目不存在', 404)
  if (lockedShotIds(key).length) throw fail('有镜头正在生成，请先取消或等待完成', 409)
  writeAll(next)
  return { ok: true, id: key }
}

/** 备份导出用：返回全部项目（规范化后）。 */
export function exportProjects() {
  return sortProjects(readAll())
}

/** 备份导入用：按 id 合并，冲突的项目生成新 id 并追加（导入）。 */
export function importProjects(records = []) {
  const list = Array.isArray(records) ? records : []
  const all = readAll()
  const ids = new Set(all.map((p) => p.id))
  let imported = 0
  let skipped = 0
  for (const raw of list) {
    if (!isObj(raw)) { skipped++; continue }
    if (all.length >= MAX_PROJECTS) { skipped++; continue }
    const item = normalizeProject(raw)
    if (ids.has(item.id)) {
      do { item.id = `proj-${randomUUID().slice(0, 8)}` } while (ids.has(item.id))
      if (item.name) item.name = `${item.name}（导入）`
    }
    all.push(item)
    ids.add(item.id)
    imported++
  }
  if (imported > 0) writeAll(all)
  return { imported, skipped, total: all.length }
}

export function addShots(projectId, inputs = []) {
  const key = clean(projectId, 80)
  const all = readAll()
  const index = all.findIndex((p) => p.id === key)
  if (index < 0) throw fail('项目不存在', 404)
  const list = Array.isArray(inputs) ? inputs : (isObj(inputs) ? [inputs] : [])
  if (!list.length) throw fail('请提供至少一个镜头', 400)
  validateShotsModes(list)
  const project = all[index]
  const room = Math.max(0, MAX_SHOTS - project.shots.length)
  if (room <= 0) throw fail(`每个项目最多 ${MAX_SHOTS} 个镜头`, 400)
  const created = list.slice(0, room).map((item) => normalizeShot({ ...(isObj(item) ? item : {}), id: `shot-${randomUUID().slice(0, 8)}` }))
  project.shots = project.shots.concat(created)
  project.updatedAt = new Date().toISOString()
  all[index] = normalizeProject(project)
  writeAll(all)
  return { project: all[index], shots: created }
}

export function updateShot(projectId, shotId, patch = {}) {
  const pid = clean(projectId, 80)
  const sid = clean(shotId, 80)
  const all = readAll()
  const pIndex = all.findIndex((p) => p.id === pid)
  if (pIndex < 0) throw fail('项目不存在', 404)
  const project = all[pIndex]
  const sIndex = project.shots.findIndex((s) => s.id === sid)
  if (sIndex < 0) throw fail('镜头不存在', 404)
  const src = isObj(patch) ? patch : {}
  if (Object.hasOwn(src, 'mode')) validateShotMode(src.mode)
  const current = project.shots[sIndex]
  const merged = { ...current }
  for (const field of Object.keys(SHOT_LIMITS)) {
    if (typeof src[field] === 'string') merged[field] = src[field]
  }
  if (Object.hasOwn(src, 'roleIds')) merged.roleIds = normalizeRoleIds(Array.isArray(src.roleIds) ? src.roleIds : [])
  if (Object.hasOwn(src, 'intendedDiffs')) {
    const incoming = src.intendedDiffs
    if (!isObj(incoming)) throw fail('有意变化标记格式错误', 400)
    const next = Object.assign({}, normalizeIntendedDiffs(current.intendedDiffs))
    for (const key of INTENDED_DIFF_KEYS) {
      if (!Object.hasOwn(incoming, key)) continue
      const value = incoming[key]
      if (value === '' || value === null) {
        delete next[key]
        continue
      }
      if (typeof value !== 'string') throw fail('有意变化标记格式错误', 400)
      next[key] = value.slice(0, INTENDED_DIFF_VALUE_MAX)
    }
    if (JSON.stringify(next).length > INTENDED_DIFF_TOTAL_MAX) throw fail('有意变化标记过大', 400)
    merged.intendedDiffs = next
  }
  if (Object.hasOwn(src, 'outfitRef')) merged.outfitRef = src.outfitRef
  if (Object.hasOwn(src, 'refs')) merged.refs = src.refs
  if (SHOT_STATUSES.includes(src.status)) merged.status = src.status
  if (Array.isArray(src.candidateHistoryIds)) {
    const incoming = src.candidateHistoryIds
      .filter((id) => typeof id === 'string')
      .map((id) => clean(id, SHOT_LIMITS.historyId))
      .filter(Boolean)
    const existing = Array.isArray(current.candidateHistoryIds) ? current.candidateHistoryIds : []
    merged.candidateHistoryIds = [...new Set([...incoming, ...existing])]
  }
  if (Object.hasOwn(src, 'historyId')) {
    const nextHistoryId = clean(src.historyId, SHOT_LIMITS.historyId)
    const prevHistoryId = clean(current.historyId, SHOT_LIMITS.historyId)
    if (prevHistoryId && prevHistoryId !== nextHistoryId) {
      const existing = Array.isArray(merged.candidateHistoryIds) ? merged.candidateHistoryIds : []
      merged.candidateHistoryIds = [...new Set([nextHistoryId, prevHistoryId, ...existing].filter(Boolean))]
    }
  }
  if (Object.hasOwn(src, 'finalHistoryId')) {
    const finalHistoryId = clean(src.finalHistoryId, SHOT_LIMITS.finalHistoryId)
    if (finalHistoryId) {
      const known = new Set([
        clean(merged.historyId, SHOT_LIMITS.historyId),
        clean(current.historyId, SHOT_LIMITS.historyId),
        ...(Array.isArray(merged.candidateHistoryIds) ? merged.candidateHistoryIds : []),
        ...(Array.isArray(current.candidateHistoryIds) ? current.candidateHistoryIds : []),
      ].map((id) => clean(id, SHOT_LIMITS.historyId)).filter(Boolean))
      if (!known.has(finalHistoryId)) throw fail('定稿结果必须属于该镜头的候选结果', 400)
    }
    merged.finalHistoryId = finalHistoryId
  }
  merged.id = current.id
  merged.createdAt = current.createdAt
  merged.updatedAt = new Date().toISOString()
  project.shots[sIndex] = normalizeShot(merged)
  project.updatedAt = new Date().toISOString()
  all[pIndex] = normalizeProject(project)
  writeAll(all)
  return { project: all[pIndex], shot: all[pIndex].shots[sIndex] }
}

/** 把历史生成结果设为镜头参考（outfit 写 outfitRef，其余追加到 shot.refs）。 */
export function addShotRefFromHistory(projectId, shotId, input = {}) {
  const pid = clean(projectId, 80)
  const sid = clean(shotId, 80)
  const all = readAll()
  const pIndex = all.findIndex((p) => p.id === pid)
  if (pIndex < 0) throw fail('项目不存在', 404)
  const project = all[pIndex]
  const sIndex = project.shots.findIndex((s) => s.id === sid)
  if (sIndex < 0) throw fail('镜头不存在', 404)
  const body = isObj(input) ? input : {}
  const historyId = clean(body.historyId, 120)
  const record = historyId ? findHistory(historyId) : null
  if (!record) throw fail(`找不到历史记录：${historyId}`, 400)
  const roleCandidate = clean(body.role, 20)
  const role = HISTORY_REF_ROLES.includes(roleCandidate) ? roleCandidate : 'extra'
  const rawIndex = Number(body.index)
  const index = Number.isFinite(rawIndex) && rawIndex >= 0 ? Math.min(99, Math.floor(rawIndex)) : 0
  const label = clean(body.label, 80) || HISTORY_REF_ROLE_LABELS[role] || '镜头参考'
  const current = project.shots[sIndex]
  const merged = { ...current }

  if (role === 'outfit') {
    const existing = current.outfitMode === 'reference' && current.outfitRef && current.outfitRef.type === 'history' &&
      current.outfitRef.historyId === record.id && Number(current.outfitRef.index || 0) === index && current.outfitRef.role === 'outfit'
    if (existing) return { ok: true, project: all[pIndex], shot: current }
    merged.outfitMode = 'reference'
    merged.outfitRef = { type: 'history', role: 'outfit', historyId: record.id, index, label }
  } else {
    const refs = Array.isArray(current.refs) ? current.refs : []
    const duplicate = refs.some((ref) => ref && ref.type === 'history' && ref.historyId === record.id &&
      Number(ref.index || 0) === index && ref.role === role)
    if (duplicate) return { ok: true, project: all[pIndex], shot: current }
    if (refs.length >= MAX_SHOT_REFS) {
      throw fail(`镜头参考图已达上限（${MAX_SHOT_REFS} 张），请先删除不用的镜头参考图`, 400)
    }
    merged.refs = refs.concat([{ type: 'history', historyId: record.id, index, role, label }])
  }

  merged.id = current.id
  merged.createdAt = current.createdAt
  merged.updatedAt = new Date().toISOString()
  project.shots[sIndex] = normalizeShot(merged)
  project.updatedAt = new Date().toISOString()
  all[pIndex] = normalizeProject(project)
  writeAll(all)
  return { ok: true, project: all[pIndex], shot: all[pIndex].shots[sIndex] }
}

export function deleteShots(projectId, options = {}) {
  const pid = clean(projectId, 80)
  const all = readAll()
  const pIndex = all.findIndex((p) => p.id === pid)
  if (pIndex < 0) throw fail('项目不存在', 404)
  const project = all[pIndex]
  const opts = isObj(options) ? options : {}
  const batchId = clean(opts.batchId, SHOT_LIMITS.batchId)
  const rawIds = Array.isArray(opts.shotIds) ? opts.shotIds : []
  if (!batchId && !rawIds.length) throw fail('请指定要删除的批次或镜头', 400)
  if (rawIds.length > MAX_SHOTS) throw fail(`单次最多删除 ${MAX_SHOTS} 个镜头`, 400)
  const idSet = new Set(rawIds.map((id) => clean(typeof id === 'string' ? id : '', 80)).filter(Boolean))
  const matches = batchId
    ? (shot) => shot.batchId === batchId
    : (shot) => idSet.has(shot.id)
  const targets = project.shots.filter(matches)
  if (!targets.length) throw fail('没有找到要删除的镜头', 404)
  if (targets.some((shot) => shot.status === 'running' || isShotLocked(pid, shot.id))) {
    throw fail('有镜头正在生成，请先取消或等待完成', 409)
  }
  project.shots = project.shots.filter((shot) => !matches(shot))
  project.updatedAt = new Date().toISOString()
  all[pIndex] = normalizeProject(project)
  writeAll(all)
  return { ok: true, removed: targets.length, project: all[pIndex] }
}

export function deleteShot(projectId, shotId) {
  const pid = clean(projectId, 80)
  const sid = clean(shotId, 80)
  const all = readAll()
  const pIndex = all.findIndex((p) => p.id === pid)
  if (pIndex < 0) throw fail('项目不存在', 404)
  const project = all[pIndex]
  const target = project.shots.find((s) => s.id === sid)
  if (!target) throw fail('镜头不存在', 404)
  if (target.status === 'running' || isShotLocked(pid, sid)) {
    throw fail('有镜头正在生成，请先取消或等待完成', 409)
  }
  project.shots = project.shots.filter((s) => s.id !== sid)
  project.updatedAt = new Date().toISOString()
  all[pIndex] = normalizeProject(project)
  writeAll(all)
  return { ok: true, id: sid, project: all[pIndex] }
}

/**
 * 解析镜头与项目叠加后的服装方案：
 * 镜头 outfitMode 不为 inherit 时优先；否则继承项目；都未指定时返回空模式（沿用角色默认服装）。
 * 文字缺少时回退参考图，参考图缺少时回退文字，避免空配置悄悄套回角色默认服装。
 */
export function resolveOutfitPlan(project, shot) {
  const shotMode = normalizeOutfitMode(shot && shot.outfitMode)
  const projectMode = normalizeOutfitMode(project && project.outfitMode)
  const source = shotMode !== 'inherit' ? 'shot' : (projectMode !== 'inherit' ? 'project' : '')
  const holder = source === 'shot' ? (shot || {}) : (source === 'project' ? (project || {}) : {})
  let mode = source ? normalizeOutfitMode(holder.outfitMode) : ''
  let text = clean(holder.outfit, 500)
  let ref = normalizeOutfitRef(holder.outfitRef)
  if (mode === 'text' && !text) mode = ref ? 'reference' : ''
  if (mode === 'reference' && !ref) mode = text ? 'text' : ''
  return { source, mode, text, ref }
}

/** 给生图提示词用的项目风格基准（只包含视觉指令，不包含项目名 / 备注，避免干扰画面）。 */
export function projectStyleBlock(project, maxChars = 600) {
  if (!project || typeof project !== 'object') return ''
  const parts = []
  const push = (label, value) => {
    if (typeof value === 'string' && value.trim()) parts.push(`${label}：${value.trim()}`)
  }
  push('风格关键词', project.styleKeywords)
  push('配色', project.palette)
  push('光线', project.lighting)
  push('镜头', project.camera)
  push('构图', project.composition)
  push('避免', project.avoid)
  return parts.join('；').slice(0, Math.max(40, Number(maxChars) || 600))
}

/** 给 AI 助手 / Agent 看的完整项目摘要（含目标与备注）。 */
export function projectSummaryText(project, maxChars = 1800) {
  if (!project || typeof project !== 'object') return ''
  const lines = [`项目：${project.name}（${project.id}）`]
  const typeLabel = PROJECT_TYPE_LABELS[normalizeProjectType(project.type)] || PROJECT_TYPE_LABELS.general
  if (typeLabel) lines.push(`项目类型：${typeLabel}`)
  const push = (label, value) => {
    if (typeof value === 'string' && value.trim()) lines.push(`${label}：${value.trim()}`)
  }
  push('简介 / 目标', project.brief)
  const style = projectStyleBlock(project, 600)
  if (style) lines.push(`风格圣经：${style}`)
  push('备注 / 偏好', project.notes)
  if (Array.isArray(project.refs) && project.refs.length) lines.push('项目固定参考：' + project.refs.length + ' 张')
  if (Array.isArray(project.characterIds) && project.characterIds.length) lines.push('固定角色：' + project.characterIds.join(', '))
  if (Array.isArray(project.shots) && project.shots.length) {
    lines.push(`分镜（${project.shots.length} 个）：`)
    project.shots.slice(0, 12).forEach((shot, i) => {
      lines.push(`${i + 1}. [${shot.id}] ${shot.title} · ${shot.status}${shot.historyId ? ' · ' + shot.historyId : ''}${shot.prompt ? ' · ' + shot.prompt.slice(0, 100) : ''}`)
    })
    if (project.shots.length > 12) lines.push(`… 其余 ${project.shots.length - 12} 个镜头可通过 project_manage 查看`)
  }
  return lines.join('\n').slice(0, maxChars)
}

export const __test = {
  normalizeProject,
  normalizeProjectType,
  normalizeShot,
  normalizeShotRefs,
  normalizeRoleIds,
  normalizeIntendedDiffs,
  addShotRefFromHistory,
  deleteShots,
  resolveOutfitPlan,
  MAX_SHOT_REFS,
  SHOT_STATUSES,
  OUTFIT_MODES,
}
