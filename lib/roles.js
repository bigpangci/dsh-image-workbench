/**
 * 独立角色库：<DSH_HOME>/image-studio/workbench/roles/<roleId>/
 *
 *   role.json            角色设定与参考图列表
 *   refs/<refId>.png     参考图文件（删除参考图不删文件，保证版本回滚可用）
 *   versions/vN.json     每次保存的字段/参考图快照
 *
 * Host 侧提供真实版本快照、回滚、参考图管理；API 路由在 http.js。
 */
import { randomUUID } from 'node:crypto'
import {
  existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, utimesSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { getEntry, imagePath, mimeOf, scanAll, sniffImage } from './library.js'
import { ensureDirs, isInside, safeSegment, workbenchRoot } from './paths.js'
import { removeRoleRefsFromProjects } from './project-refs.js'

export const ROLE_STATUSES = ['草稿', '可用', '已锁定', '归档']
const REF_ROLES = ['封面', '脸部', '头像', '全身', '三视图', '转面板', '表情', '服装', '姿势', '参考图']
const MAX_REF_BYTES = 30 * 1024 * 1024
/** 角色生成时必须保持的视觉锚点；默认全部锁定，取消后可随场景变化。 */
export const ROLE_LOCK_KEYS = ['face', 'hair', 'eyes', 'body', 'signature', 'outfit']
export const ROLE_LOCK_LABELS = {
  face: '脸型/五官',
  hair: '发型/发色',
  eyes: '眼睛',
  body: '体型',
  signature: '标志特征',
  outfit: '服装',
}
const DEFAULT_ROLE_LOCKS = ROLE_LOCK_KEYS.slice()

export function normalizeRoleLocks(value) {
  if (!Array.isArray(value)) return DEFAULT_ROLE_LOCKS.slice()
  const picked = new Set(value.map(String))
  return ROLE_LOCK_KEYS.filter((key) => picked.has(key))
}

// 旧版 field 仍保留在存储中读取以兼容已有角色；新界面不再暴露，新角色不会产生。
const TEXT_FIELDS = {
  name: 80,
  aliases: 400,
  tags: 400,
  appearance: 4000,
  face: 2000,
  hair: 2000,
  eyes: 500,
  body: 500,
  signature: 1200,
  fixed: 2000,
  negative: 2000,
  persona: 4000,
  defaultOutfit: 120,
  defaultOutfitId: 120,
  hairVariants: 500,
  situational: 2000,
}

function rolesRoot() {
  return path.join(workbenchRoot(), 'roles')
}
function rolesTrashRoot() {
  return path.join(workbenchRoot(), '.trash', 'roles')
}

function roleDir(id) {
  safeSegment(id, '角色 id')
  return path.join(rolesRoot(), id)
}
function roleJsonPath(id) { return path.join(roleDir(id), 'role.json') }
function refsDir(id) { return path.join(roleDir(id), 'refs') }
function versionsDir(id) { return path.join(roleDir(id), 'versions') }

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function text(v, max) { return typeof v === 'string' ? v.slice(0, max) : '' }
function normStatus(v) { return ROLE_STATUSES.includes(v) ? v : '草稿' }
function normRefRole(v) { return REF_ROLES.includes(v) ? v : '参考图' }
function normRefOrigin(v, refRole) {
  if (v === 'upload' || v === 'generated') return v
  return normRefRole(refRole) === '参考图' ? 'upload' : 'generated'
}
function normBaseline(v) {
  if (!isObj(v)) return null
  const refId = text(v.refId, 80)
  if (!refId) return null
  return {
    refId,
    source: text(v.source, 40) || 'manual',
    historyId: text(v.historyId, 120),
    note: text(v.note, 200),
    setAt: text(v.setAt, 40) || new Date().toISOString(),
  }
}
function normConsistency(v) {
  const now = new Date().toISOString()
  if (!isObj(v)) return { status: 'pending', score: 0, note: '', version: '', results: [], updatedAt: now }
  const status = ['pending', 'passed', 'failed'].includes(v.status) ? v.status : 'pending'
  const score = Number.isFinite(Number(v.score)) ? Math.max(0, Math.min(100, Math.round(Number(v.score)))) : 0
  const results = Array.isArray(v.results)
    ? v.results.slice(0, 6).map((r) => ({
      historyId: text(r && r.historyId, 80),
      prompt: text(r && r.prompt, 500),
      fullPrompt: text(r && r.fullPrompt, 5000),
      apiPrompt: text(r && r.apiPrompt, 5000),
      status: text(r && r.status, 20) || (r && r.historyId ? 'done' : 'failed'),
      error: text(r && r.error, 300),
      score: r && r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score))
        ? Math.max(0, Math.min(100, Math.round(Number(r.score))))
        : null,
      problems: Array.isArray(r && r.problems)
        ? r.problems.map((x) => text(x, 40).trim()).filter(Boolean).slice(0, 8)
        : [],
      note: text(r && r.note, 400),
    })).filter((r) => r.historyId || r.error)
    : []
  return {
    status,
    score,
    note: text(v.note, 400),
    version: text(v.version, 20),
    results,
    updatedAt: text(v.updatedAt, 40) || now,
  }
}
function normRefs(v) {
  if (!Array.isArray(v)) return []
  return v.slice(0, 30).map((r) => ({
    id: text(r && r.id, 80),
    label: text(r && r.label, 80) || '参考图',
    refRole: normRefRole(r && r.refRole),
    origin: normRefOrigin(r && r.origin, r && r.refRole),
    file: text(r && r.file, 160),
    primary: !!(r && r.primary),
    createdAt: text(r && r.createdAt, 40),
  })).filter((r) => r.id && r.file && !r.file.includes('..') && !/[\\/]/.test(r.file))
}
function normVersions(v) {
  if (!Array.isArray(v)) return []
  return v.slice(-100).map((x) => ({
    version: text(x && x.version, 20),
    note: text(x && x.note, 200),
    time: text(x && x.time, 40),
  })).filter((x) => x.version)
}

function normalizeRole(raw, fallbackId = '') {
  const r = isObj(raw) ? raw : {}
  const now = new Date().toISOString()
  const out = {
    id: text(r.id, 80) || fallbackId,
    status: normStatus(r.status),
    favorite: r.favorite === true,
    locks: normalizeRoleLocks(r.locks),
    refs: normRefs(r.refs),
    baseline: normBaseline(r.baseline),
    versions: normVersions(r.versions),
    consistency: normConsistency(r.consistency),
    createdAt: text(r.createdAt, 40) || now,
    updatedAt: text(r.updatedAt, 40) || now,
  }
  for (const [k, max] of Object.entries(TEXT_FIELDS)) out[k] = text(r[k], max)
  if (!out.name) out.name = '未命名角色'
  return out
}

function writeJson(file, value) {
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
}

const summaryCache = new Map()
const SUMMARY_LIST_TTL_MS = 2000
let summaryListCache = { root: '', at: 0, entries: [] }

export function invalidateRoleSummaries() {
  summaryCache.clear()
  summaryListCache = { root: '', at: 0, entries: [] }
}

function writeRole(role) {
  writeJson(roleJsonPath(role.id), role)
  summaryCache.delete(role.id)
  summaryListCache = { root: '', at: 0, entries: [] }
}

export function listRoles() {
  const root = rolesRoot()
  if (!existsSync(root)) return []
  let names = []
  try { names = readdirSync(root, { withFileTypes: true }) } catch { return [] }
  const roles = []
  for (const d of names) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue
    try {
      const raw = JSON.parse(readFileSync(path.join(root, d.name, 'role.json'), 'utf8'))
      roles.push(normalizeRole({ ...raw, id: d.name }, d.name))
    } catch { /* 忽略坏目录 */ }
  }
  roles.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
  return roles
}

function roleSearchText(role) {
  return [
    role.id, role.name, role.aliases, role.tags, role.appearance, role.face, role.hair,
    role.eyes, role.body, role.signature, role.fixed, role.negative, role.defaultOutfit,
    role.hairVariants, role.situational, role.persona,
    ...(role.refs || []).map((r) => r.label),
  ].filter(Boolean).join(' ').toLowerCase()
}

function roleSummaryOf(role) {
  const primary = rolePrimaryRef(role)
  return {
    id: role.id,
    name: role.name,
    status: role.status,
    favorite: role.favorite,
    tags: role.tags,
    aliases: role.aliases,
    appearance: text(role.appearance, 300),
    face: text(role.face, 120),
    hair: text(role.hair, 120),
    eyes: text(role.eyes, 80),
    signature: text(role.signature, 160),
    defaultOutfit: text(role.defaultOutfit, 120),
    locks: normalizeRoleLocks(role.locks),
    updatedAt: role.updatedAt,
    refsCount: role.refs.length,
    baseline: role.baseline || null,
    refs: role.refs.map((ref) => ({
      id: ref.id,
      label: ref.label,
      refRole: ref.refRole,
      primary: ref.primary === true,
    })),
    primaryRef: primary ? {
      id: primary.id,
      label: primary.label,
      refRole: primary.refRole,
      file: primary.file,
      primary: true,
    } : null,
    description: roleRefDescription(role).slice(0, 600),
  }
}

function loadRoleSummaryEntries() {
  const root = rolesRoot()
  if (!existsSync(root)) {
    summaryCache.clear()
    summaryListCache = { root, at: Date.now(), entries: [] }
    return []
  }
  if (summaryListCache.root === root && Date.now() - summaryListCache.at < SUMMARY_LIST_TTL_MS) {
    return summaryListCache.entries
  }
  let dirs = []
  try {
    dirs = readdirSync(root, { withFileTypes: true })
  } catch {
    return []
  }
  const seen = new Set()
  const entries = []
  for (const d of dirs) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue
    const file = path.join(root, d.name, 'role.json')
    let st
    try { st = statSync(file) } catch { continue }
    const sig = `${st.size}:${Math.floor(st.mtimeMs)}`
    const cached = summaryCache.get(d.name)
    if (cached && cached.sig === sig) {
      seen.add(d.name)
      entries.push(cached)
      continue
    }
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'))
      const role = normalizeRole({ ...raw, id: d.name }, d.name)
      const entry = { sig, summary: roleSummaryOf(role), hay: roleSearchText(role) }
      summaryCache.set(d.name, entry)
      seen.add(d.name)
      entries.push(entry)
    } catch { /* 忽略损坏目录 */ }
  }
  for (const key of Array.from(summaryCache.keys())) {
    if (!seen.has(key)) summaryCache.delete(key)
  }
  entries.sort((a, b) => String(b.summary.updatedAt || '').localeCompare(String(a.summary.updatedAt || '')))
  summaryListCache = { root, at: Date.now(), entries }
  return entries
}

/** 角色列表轻量摘要 + 服务端搜索/筛选/分页。 */
export function listRoleSummaries({ query = '', favorite = false, status = '', limit = 50, offset = 0 } = {}) {
  const q = String(query || '').trim().toLowerCase()
  const statusFilter = typeof status === 'string' ? status.trim() : ''
  const filtered = loadRoleSummaryEntries().filter((entry) => {
    if (favorite && !entry.summary.favorite) return false
    if (statusFilter && entry.summary.status !== statusFilter) return false
    if (q && !entry.hay.includes(q)) return false
    return true
  })
  const safeLimit = Math.max(1, Math.min(200, Math.round(Number(limit) || 50)))
  const safeOffset = Math.max(0, Math.round(Number(offset) || 0))
  return {
    roles: filtered.slice(safeOffset, safeOffset + safeLimit).map((entry) => entry.summary),
    total: filtered.length,
    limit: safeLimit,
    offset: safeOffset,
  }
}

export function getRole(id) {
  safeSegment(id, '角色 id')
  try {
    const raw = JSON.parse(readFileSync(roleJsonPath(id), 'utf8'))
    return normalizeRole({ ...raw, id: id })
  } catch {
    return null
  }
}

function requireRole(id) {
  const role = getRole(id)
  if (!role) {
    const err = new Error(`角色不存在：${String(id)}`)
    err.status = 404
    throw err
  }
  return role
}

function snapshotFile(id, version) {
  if (!/^v\d+$/.test(String(version || ''))) {
    const err = new Error('版本号不合法')
    err.status = 400
    throw err
  }
  return path.join(versionsDir(id), `${version}.json`)
}

function appendVersion(role, note) {
  mkdirSync(versionsDir(role.id), { recursive: true })
  let maxN = 0
  for (const v of role.versions || []) {
    const m = /^v(\d+)$/.exec(v.version || '')
    if (m) maxN = Math.max(maxN, Number(m[1]))
  }
  const nextN = maxN + 1
  const version = `v${nextN}`
  const now = new Date().toISOString()
  const snapshot = { ...role, versions: undefined }
  writeJson(snapshotFile(role.id, version), snapshot)
  role.versions = (role.versions || []).concat([{ version, note: text(note, 200) || '保存修改', time: now }])
  role.updatedAt = now
  writeRole(role)
  return role
}

function applyFields(role, patch) {
  if (!isObj(patch)) return role
  for (const [k, max] of Object.entries(TEXT_FIELDS)) {
    if (typeof patch[k] === 'string') role[k] = patch[k].slice(0, max)
  }
  if (Array.isArray(patch.locks)) role.locks = normalizeRoleLocks(patch.locks)
  if (!role.name.trim()) role.name = '未命名角色'
  if (typeof patch.status === 'string') role.status = normStatus(patch.status)
  if (typeof patch.favorite === 'boolean') role.favorite = patch.favorite
  if (isObj(patch.consistency)) role.consistency = normConsistency(patch.consistency)
  return role
}

function prepareInitialRefs(inputRefs) {
  const list = Array.isArray(inputRefs) ? inputRefs.slice(0, 6) : []
  const prepared = []
  for (let i = 0; i < list.length; i++) {
    const r = isObj(list[i]) ? list[i] : {}
    const { buf, ext } = decodeDataUrl(r.dataUrl)
    const refId = `ref-${randomUUID().slice(0, 8)}`
    prepared.push({
      buf,
      id: refId,
      file: `${refId}${ext}`,
      label: text(r.label, 80).trim() || text(r.name, 80).trim() || `参考图 ${i + 1}`,
      refRole: normRefRole(r.refRole),
      origin: 'upload',
      primary: r.primary === true,
      createdAt: new Date().toISOString(),
    })
  }
  if (prepared.length && !prepared.some((r) => r.primary)) prepared[0].primary = true
  let primarySeen = false
  for (const r of prepared) {
    if (r.primary && !primarySeen) primarySeen = true
    else r.primary = false
  }
  return prepared
}

export function createRole(input = {}) {
  ensureDirs()
  const initialRefs = prepareInitialRefs(input.refs)
  const id = `role-${randomUUID().slice(0, 8)}`
  mkdirSync(refsDir(id), { recursive: true })
  mkdirSync(versionsDir(id), { recursive: true })
  const role = normalizeRole({
    ...input,
    id,
    status: input.status || '草稿',
    refs: initialRefs.map(({ buf, ...meta }) => meta),
    versions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }, id)
  for (const ref of initialRefs) {
    const abs = path.join(refsDir(id), ref.file)
    if (!isInside(refsDir(id), abs)) throw Object.assign(new Error('非法路径'), { status: 400 })
    writeFileSync(abs, ref.buf, { mode: 0o600 })
  }
  writeRole(role)
  appendVersion(role, input.note || (initialRefs.length ? '初始角色设定与参考图' : '初始角色设定'))
  return getRole(id)
}

function lockedError() {
  return Object.assign(new Error('角色已锁定：请先把状态改为「可用」或「草稿」解锁后再修改'), { status: 409 })
}

export function updateRole(id, patch = {}, note = '') {
  const role = requireRole(id)
  if (role.status === '已锁定' && (!isObj(patch) || typeof patch.status !== 'string' || normStatus(patch.status) === '已锁定')) {
    throw lockedError()
  }
  applyFields(role, patch)
  appendVersion(role, note || '保存角色修改')
  return getRole(id)
}

export function recordConsistency(id, data = {}) {
  const role = requireRole(id)
  role.consistency = normConsistency({ ...role.consistency, ...data, updatedAt: new Date().toISOString() })
  role.updatedAt = new Date().toISOString()
  writeRole(role)
  return role
}

export function averageConsistencyScore(results) {
  const scores = (Array.isArray(results) ? results : [])
    .filter((r) => r && r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score)))
    .map((r) => Number(r.score))
  if (!scores.length) return null
  return Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length)
}

/** 保存单张一致性测试图的评分 / 问题标签 / 备注，并自动更新总体平均分。 */
export function scoreConsistencyResult(id, data = {}) {
  const role = requireRole(id)
  const current = role.consistency || normConsistency(null)
  const results = (current.results || []).slice()
  let index = -1
  if (typeof data.historyId === 'string' && data.historyId !== '') {
    index = results.findIndex((r) => r.historyId === data.historyId)
  }
  if (index < 0 && Number.isInteger(Number(data.index))) index = Number(data.index)
  if (index < 0 || index >= results.length) {
    throw Object.assign(new Error('一致性测试结果不存在'), { status: 404 })
  }
  const next = { ...results[index] }
  if (data.score !== undefined) {
    if (data.score === null || data.score === '') next.score = null
    else if (Number.isFinite(Number(data.score))) next.score = Math.max(0, Math.min(100, Math.round(Number(data.score))))
  }
  if (Array.isArray(data.problems)) {
    next.problems = data.problems.map((x) => text(x, 40).trim()).filter(Boolean).slice(0, 8)
  }
  if (typeof data.note === 'string') next.note = text(data.note, 400)
  results[index] = next
  const avg = averageConsistencyScore(results)
  role.consistency = normConsistency({
    ...current,
    results,
    score: avg === null ? current.score : avg,
    updatedAt: new Date().toISOString(),
  })
  role.updatedAt = new Date().toISOString()
  writeRole(role)
  return getRole(id)
}

export function setFavorite(id, favorite) {
  const role = requireRole(id)
  role.favorite = !!favorite
  role.updatedAt = new Date().toISOString()
  writeRole(role)
  return role
}

function decodeDataUrl(dataUrl) {
  const raw = String(dataUrl || '')
  const m = /^data:([^;,]+)?;base64,(.*)$/s.exec(raw)
  if (!m) {
    const err = new Error('参考图数据不是合法的 base64 data URL')
    err.status = 400
    throw err
  }
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length === 0) throw Object.assign(new Error('参考图内容为空'), { status: 400 })
  if (buf.length > MAX_REF_BYTES) throw Object.assign(new Error('单张参考图不能超过 30MB'), { status: 413 })
  const ext = sniffImage(buf)
  if (!ext) throw Object.assign(new Error('只支持 PNG / JPEG / WebP / GIF 图片'), { status: 400 })
  return { buf, ext }
}

export function addRoleRef(id, input = {}) {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  const { buf, ext } = decodeDataUrl(input.dataUrl)
  mkdirSync(refsDir(id), { recursive: true })
  const refId = `ref-${randomUUID().slice(0, 8)}`
  const file = `${refId}${ext}`
  const abs = path.join(refsDir(id), file)
  writeFileSync(abs, buf, { mode: 0o600 })
  if (!isInside(refsDir(id), abs)) throw Object.assign(new Error('非法路径'), { status: 400 })
  const label = text(input.label, 80).trim() || text(input.name, 80).trim() || `参考图 ${role.refs.length + 1}`
  const refRole = normRefRole(input.refRole)
  const makePrimary = input.primary === true || role.refs.length === 0
  if (makePrimary) role.refs.forEach((r) => { r.primary = false })
  const now = new Date().toISOString()
  const origin = input.origin === 'generated' || input.origin === 'upload'
    ? input.origin
    : (input.source && input.source !== 'manual' ? 'generated' : 'upload')
  role.refs.push({
    id: refId,
    label,
    refRole,
    origin,
    file,
    primary: makePrimary,
    createdAt: now,
  })
  if (makePrimary) {
    role.baseline = normBaseline({
      refId,
      source: text(input.source, 40) || 'manual',
      historyId: text(input.historyId, 120),
      note: text(input.note, 200),
      setAt: now,
    })
  }
  appendVersion(role, input.note || `添加参考图：${label}`)
  return getRole(id)
}

export function removeRoleRef(id, refId, note = '') {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  const target = role.refs.find((r) => r.id === refId)
  if (!target) throw Object.assign(new Error('参考图不存在'), { status: 404 })
  role.refs = role.refs.filter((r) => r.id !== refId)
  if (target.primary && role.refs.length > 0) role.refs[0].primary = true
  // 不删除 refs 里的图片文件，保证回滚到旧版本后仍可显示
  appendVersion(role, note || `移除参考图：${target.label}`)
  return getRole(id)
}

export function setPrimaryRef(id, refId) {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  if (!role.refs.some((r) => r.id === refId)) throw Object.assign(new Error('参考图不存在'), { status: 404 })
  const now = new Date().toISOString()
  role.refs.forEach((r) => { r.primary = r.id === refId })
  role.baseline = normBaseline({ refId, source: 'manual', historyId: '', note: '', setAt: now })
  role.updatedAt = now
  writeRole(role)
  return getRole(id)
}

function applyRefFields(ref, patch = {}) {
  let changed = false
  if (typeof patch.label === 'string') {
    const next = text(patch.label, 80).trim()
    if (next && next !== ref.label) {
      ref.label = next
      changed = true
    }
  }
  if (patch.refRole !== undefined && patch.refRole !== null) {
    const next = normRefRole(patch.refRole)
    if (next !== ref.refRole) {
      ref.refRole = next
      changed = true
    }
  }
  let primaryChanged = false
  if (patch.primary === true && !ref.primary) {
    ref.primary = true
    primaryChanged = true
  }
  return { changed, primaryChanged }
}

/** 修改单张角色参考图的类型 / 标签（或设为主参考）并生成新版本。 */
export function updateRoleRef(id, refId, patch = {}, note = '') {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  const ref = role.refs.find((r) => r.id === refId)
  if (!ref) throw Object.assign(new Error('参考图不存在'), { status: 404 })
  const before = { label: ref.label, refRole: ref.refRole }
  const result = applyRefFields(ref, patch)
  if (result.primaryChanged) {
    role.refs.forEach((r) => { r.primary = r.id === ref.id })
    role.baseline = normBaseline({
      refId: ref.id,
      source: text(patch.source, 40) || 'manual',
      historyId: text(patch.historyId, 120),
      note: text(patch.note, 200),
      setAt: new Date().toISOString(),
    })
  }
  if (result.changed) {
    const desc = before.refRole !== ref.refRole
      ? `修改参考图类型：${ref.label} ${before.refRole} → ${ref.refRole}`
      : `修改参考图：${ref.label}`
    appendVersion(role, note || desc)
    return getRole(id)
  }
  if (result.primaryChanged) {
    role.updatedAt = new Date().toISOString()
    writeRole(role)
  }
  return getRole(id)
}

/** 批量修改参考图类型 / 标签（用于统一整理角色资产类型）。 */
export function updateRoleRefs(id, updates = [], note = '') {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  const list = Array.isArray(updates) ? updates.slice(0, 30) : []
  let changedAny = false
  let primaryChanged = false
  let count = 0
  for (const item of list) {
    if (!isObj(item) || !item.refId) continue
    const ref = role.refs.find((r) => r.id === item.refId)
    if (!ref) continue
    const result = applyRefFields(ref, item)
    if (result.changed) { changedAny = true; count++ }
    if (result.primaryChanged) {
      role.refs.forEach((r) => { r.primary = r.id === ref.id })
      role.baseline = normBaseline({
        refId: ref.id,
        source: text(item.source, 40) || 'manual',
        historyId: text(item.historyId, 120),
        note: text(item.note, 200),
        setAt: new Date().toISOString(),
      })
      primaryChanged = true
    }
  }
  if (changedAny) {
    appendVersion(role, note || `修改参考图类型（${count} 张）`)
    return getRole(id)
  }
  if (primaryChanged) {
    role.updatedAt = new Date().toISOString()
    writeRole(role)
  }
  return getRole(id)
}

/** 读取某个版本快照（用于版本对比，不改变当前角色）。 */
export function getRoleVersion(id, version) {
  const role = requireRole(id)
  const file = snapshotFile(id, version)
  if (!existsSync(file)) throw Object.assign(new Error(`版本快照不存在：${version}`), { status: 404 })
  let snapshot
  try { snapshot = JSON.parse(readFileSync(file, 'utf8')) } catch {
    throw Object.assign(new Error(`版本快照损坏：${version}`), { status: 500 })
  }
  return normalizeRole({ ...snapshot, id: role.id, versions: role.versions }, role.id)
}

export function rollbackRole(id, version) {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  const file = snapshotFile(id, version)
  if (!existsSync(file)) throw Object.assign(new Error(`版本快照不存在：${version}`), { status: 404 })
  let snapshot
  try { snapshot = JSON.parse(readFileSync(file, 'utf8')) } catch {
    throw Object.assign(new Error(`版本快照损坏：${version}`), { status: 500 })
  }
  const restored = normalizeRole({ ...snapshot, id, versions: role.versions }, id)
  // 保留创建时间与版本历史，恢复字段和参考图列表
  restored.createdAt = role.createdAt
  restored.versions = role.versions
  restored.updatedAt = new Date().toISOString()
  appendVersion(restored, `回滚到 ${version}`)
  return getRole(id)
}

/** 把某个历史版本的基准参考图设为当前角色基准；文件仍在时可直接恢复该参考。 */
export function restoreVersionBaseline(id, version) {
  const role = requireRole(id)
  if (role.status === '已锁定') throw lockedError()
  const snapshot = getRoleVersion(id, version)
  const refs = Array.isArray(snapshot.refs) ? snapshot.refs : []
  const primary = refs.find((r) => r.primary) || refs.find((r) => r.id === (snapshot.baseline && snapshot.baseline.refId)) || refs[0]
  if (!primary) throw Object.assign(new Error('该版本没有参考图可作为基准'), { status: 400 })
  const existing = role.refs.find((r) => r.id === primary.id)
  if (!existing) {
    const abs = path.join(refsDir(id), primary.file)
    if (!existsSync(abs)) throw Object.assign(new Error('该版本的基准参考图文件不存在'), { status: 404 })
    role.refs.push({ ...primary, primary: false })
  }
  role.refs.forEach((r) => { r.primary = r.id === primary.id })
  const now = new Date().toISOString()
  role.baseline = normBaseline({
    refId: primary.id,
    source: 'version',
    historyId: (snapshot.baseline && snapshot.baseline.historyId) || '',
    note: `来自版本 ${version}`,
    setAt: now,
  })
  role.updatedAt = now
  appendVersion(role, `从版本 ${version} 设为基准`)
  return getRole(id)
}

/** 服饰素材删除后：清掉角色里指向它的 defaultOutfitId（保留文字兜底）。 */
export function clearRoleOutfitReference(outfitId) {
  const id = text(outfitId, 120).trim()
  if (!id) return { updated: 0 }
  let updated = 0
  for (const role of listRoles()) {
    if (role.defaultOutfitId !== id) continue
    role.defaultOutfitId = ''
    role.updatedAt = new Date().toISOString()
    writeRole(role)
    updated++
  }
  return { updated }
}

export function deleteRole(id) {
  const role = requireRole(id)
  const trash = path.join(rolesTrashRoot(), `${id}-${Date.now()}`)
  mkdirSync(rolesTrashRoot(), { recursive: true })
  renameSync(roleDir(role.id), trash)
  const now = new Date()
  utimesSync(trash, now, now)
  invalidateRoleSummaries()
  let projectsUpdated = 0
  try { projectsUpdated = removeRoleRefsFromProjects(role.id).projectsUpdated } catch { /* 尽力清理项目引用 */ }
  return { ok: true, id: role.id, projectsUpdated }
}

/** 列出回收站里的角色条目（只返回概要，不读取图片）。 */
export function listRoleTrash() {
  const root = rolesTrashRoot()
  if (!existsSync(root)) return []
  const out = []
  for (const name of readdirSync(root)) {
    const dir = path.join(root, name)
    let stat
    try { stat = statSync(dir) } catch { continue }
    if (!stat.isDirectory()) continue
    try {
      const raw = JSON.parse(readFileSync(path.join(dir, 'role.json'), 'utf8'))
      out.push({
        trashId: name,
        id: text(raw.id, 80),
        name: text(raw.name, 80) || '未命名角色',
        status: normStatus(raw.status),
        tags: text(raw.tags, 400),
        refs: Array.isArray(raw.refs) ? raw.refs.length : 0,
        deletedAt: stat.mtime.toISOString(),
      })
    } catch { /* 损坏或被手动放入的目录忽略 */ }
  }
  return out.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
}

/** 从回收站恢复角色；目标角色 id 已存在时拒绝覆盖。 */
export function restoreRole(trashId) {
  safeSegment(trashId, '回收站条目')
  const root = rolesTrashRoot()
  const src = path.join(root, trashId)
  if (!isInside(root, src) || !existsSync(src)) throw Object.assign(new Error('回收站条目不存在'), { status: 404 })
  let raw
  try { raw = JSON.parse(readFileSync(path.join(src, 'role.json'), 'utf8')) } catch {
    throw Object.assign(new Error('回收站条目损坏'), { status: 500 })
  }
  const id = safeSegment(String(raw.id || ''), '角色 id')
  const dest = roleDir(id)
  if (existsSync(dest)) throw Object.assign(new Error(`角色 ${id} 已存在，无法恢复`), { status: 409 })
  mkdirSync(rolesRoot(), { recursive: true })
  renameSync(src, dest)
  invalidateRoleSummaries()
  return getRole(id)
}

/** 找到角色参考图文件绝对路径；失败返回 null。 */
export function roleRefFile(roleId, refId) {
  const role = getRole(roleId)
  if (!role) return null
  const ref = role.refs.find((r) => r.id === refId)
  if (!ref) return null
  const abs = path.join(refsDir(role.id), ref.file)
  if (!isInside(refsDir(role.id), abs) || !existsSync(abs)) return null
  return abs
}

function roleOutfitText(role) {
  if (!role) return ''
  let outfitText = role.defaultOutfit || ''
  if (role.defaultOutfitId) {
    try {
      const linked = getEntry('outfits', role.defaultOutfitId)
      if (linked) outfitText = linked.name + (linked.description ? `（${linked.description}）` : '')
    } catch { /* 素材库不可用或已删除时回退到文本 */ }
  }
  return String(outfitText || '').trim()
}

function roleAnchorValues(role, outfitText) {
  return {
    face: role.face,
    hair: role.hair,
    eyes: role.eyes,
    body: role.body,
    signature: role.signature,
    outfit: outfitText,
  }
}

function roleLockedLabels(role, outfitText, includeOutfit = true, excludeKeys = null) {
  const locks = new Set(normalizeRoleLocks(role.locks))
  const excluded = excludeKeys instanceof Set ? excludeKeys : new Set(Array.isArray(excludeKeys) ? excludeKeys : [])
  const values = roleAnchorValues(role, outfitText)
  return ROLE_LOCK_KEYS
    .filter((key) => includeOutfit !== false || key !== 'outfit')
    .filter((key) => !excluded.has(key) && !(key === 'outfit' && excluded.has('defaultOutfit')))
    .filter((key) => locks.has(key) && values[key] && String(values[key]).trim())
    .map((key) => ROLE_LOCK_LABELS[key])
}

/** 给生图提示词用的角色外观描述（不包含 persona，人设只给对话模型看）。 */
export function roleRefDescription(role, options = {}) {
  if (!role) return ''
  const opts = options && typeof options === 'object' ? options : {}
  const includeOutfit = opts.includeOutfit !== false
  const excluded = new Set(Array.isArray(opts.excludeKeys) ? opts.excludeKeys.map(String) : [])
  const skip = (key) => excluded.has(key)
  const maxChars = Math.max(80, Number(opts.maxChars) || 900)
  const outfitText = roleOutfitText(role)
  const parts = []
  const push = (label, value) => { if (value && String(value).trim()) parts.push(`${label}：${String(value).trim()}`) }
  push('名字', role.name)
  if (!skip('appearance')) push('外观描述', role.appearance)
  push('脸型/五官', role.face)
  if (!skip('hair')) push('发型/发色', role.hair)
  push('眼睛', role.eyes)
  push('体型', role.body)
  if (!skip('signature')) push('标志特征', role.signature)
  const locked = roleLockedLabels(role, outfitText, includeOutfit, excluded)
  if (locked.length) push('必须保持', locked.join('、'))
  // 旧版字段只读兼容：已有角色里的固定/禁止文本继续生效，新界面不再产生。
  push('固定特征（不要改变）', role.fixed)
  push('禁止项', role.negative)
  if (includeOutfit && !skip('defaultOutfit') && !skip('outfit')) push('默认服饰', outfitText)
  return parts.join('；').slice(0, maxChars)
}

/**
 * 生图提示词里的角色固定设定（高优先级字段在前，限制字符数，确保不被截断丢失）。
 * 名字/人设/发型变体/情境穿搭不参与画面生成。
 */
export function rolePromptIdentity(role, maxChars = 600, options = {}) {
  if (!role) return ''
  const opts = options && typeof options === 'object' ? options : {}
  const includeOutfit = opts.includeOutfit !== false
  const limit = Math.max(0, Number(maxChars) || 600)
  const excluded = new Set(Array.isArray(opts.excludeKeys) ? opts.excludeKeys.map(String) : [])
  const skip = (key) => excluded.has(key)
  const outfitText = roleOutfitText(role)
  const locks = new Set(normalizeRoleLocks(role.locks))
  const parts = []
  const push = (label, value) => { if (value && String(value).trim()) parts.push(`${label}：${String(value).trim()}`) }
  const locked = roleLockedLabels(role, outfitText, includeOutfit, excluded)
  if (locked.length) push('必须保持', locked.join('、'))
  if (!skip('face')) push('脸型/五官', role.face)
  if (!skip('hair')) push('发型/发色', role.hair)
  if (!skip('signature')) push('标志特征', role.signature)
  if (!skip('eyes')) push('眼睛', role.eyes)
  if (!skip('body')) push('体型', role.body)
  if (includeOutfit && !skip('outfit') && !skip('defaultOutfit')) {
    push(locks.has('outfit') ? '服装（必须保持）' : '默认服饰（可调整）', outfitText)
  }
  push('固定特征（必须保持）', role.fixed)
  push('禁止出现', role.negative)
  if (!skip('appearance')) push('外观描述', role.appearance)
  return parts.join('；').slice(0, limit)
}

function roleClauseParts(value) {
  return String(value || '').split(/[，,。；;、\n]+/).map((s) => s.trim()).filter(Boolean)
}

function roleClauseKey(value) {
  return String(value || '').replace(/[\s，,。；;、：:（）()\-—_/]/g, '').toLowerCase()
}

function roleClauseBigrams(key) {
  const out = new Set()
  if (!key) return out
  if (key.length === 1) return new Set([key])
  for (let i = 0; i < key.length - 1; i++) out.add(key.slice(i, i + 2))
  return out
}

function roleClauseCovered(key, seenKeys) {
  if (!key) return true
  if (seenKeys.includes(key)) return true
  if (key.length < 3 || !seenKeys.length) return false
  const grams = roleClauseBigrams(key)
  if (!grams.size) return false
  let covered = 0
  for (const gram of grams) {
    if (seenKeys.some((seen) => seen.includes(gram))) covered++
  }
  return covered / grams.size >= 0.72
}

function dedupeRoleText(value, seenKeys) {
  const kept = []
  for (const part of roleClauseParts(value)) {
    const key = roleClauseKey(part)
    if (!key || roleClauseCovered(key, seenKeys)) continue
    seenKeys.push(key)
    kept.push(part)
  }
  return kept.join('，')
}

/**
 * 角色资产照专用的精简角色 profile：优先保留锁定锚点，去掉 appearance 与分项字段、
 * signature 与服饰之间的重复片段；有参考图时默认不再把整段外观描述拼进提示词。
 */
export function roleAssetIdentity(role, maxChars = 360, options = {}) {
  if (!role) return ''
  const opts = options && typeof options === 'object' ? options : {}
  const includeOutfit = opts.includeOutfit !== false
  const lockOnly = opts.lockOnly === true
  const includeAppearance = opts.includeAppearance !== false
  const limit = Math.max(0, Number(maxChars) || 360)
  const excluded = new Set(Array.isArray(opts.excludeKeys) ? opts.excludeKeys.map(String) : [])
  const skip = (key) => excluded.has(key)
  const outfitText = roleOutfitText(role)
  const locks = new Set(normalizeRoleLocks(role.locks))
  const hasStructuredSource = ['face', 'hair', 'eyes', 'body', 'signature'].some((key) => (
    !skip(key) && (!lockOnly || locks.has(key)) && String(role[key] || '').trim()
  )) || (
    includeOutfit && !skip('outfit') && !skip('defaultOutfit')
    && (!lockOnly || locks.has('outfit')) && String(outfitText || '').trim()
  )
  const seenKeys = []
  const parts = []
  const push = (label, value, lockedKey = '') => {
    if (lockedKey) {
      if (skip(lockedKey) || (lockedKey === 'outfit' && skip('defaultOutfit'))) return
      if (lockOnly && !locks.has(lockedKey)) return
    }
    const text = dedupeRoleText(value, seenKeys)
    if (text) parts.push(`${label}：${text}`)
  }
  push('脸型/五官', role.face, 'face')
  push('发型/发色', role.hair, 'hair')
  push('眼睛', role.eyes, 'eyes')
  push('体型', role.body, 'body')
  push('标志特征', role.signature, 'signature')
  if (includeOutfit) push(locks.has('outfit') ? '服装（必须保持）' : '默认服饰（可调整）', outfitText, 'outfit')
  push('固定特征（必须保持）', role.fixed)
  push('禁止出现', role.negative)
  // 有参考图且已有结构化锚点时，外观描述交给参考图，避免与分项字段重复。
  if (includeAppearance && !skip('appearance') && !(lockOnly && hasStructuredSource)) {
    push('外观描述', role.appearance)
  }
  return parts.join('；').slice(0, limit)
}

/** 角色设定预览：展示实际会发给生图模型的内容与截断风险。 */
export function rolePromptPreview(input, options = {}) {
  const role = normalizeRole(input && typeof input === 'object' ? input : {})
  const maxChars = Math.max(80, Math.min(4000, Number(options.maxChars) || 600))
  const full = rolePromptIdentity(role, 100000)
  const identity = full.length > maxChars ? full.slice(0, maxChars) : full
  const description = roleRefDescription(role, {
    includeOutfit: options.includeOutfit !== false,
    maxChars: 900,
  })
  const warnings = []
  if (full.length > maxChars) {
    warnings.push(`角色固定设定约 ${full.length} 字，超过 ${maxChars} 字上限，超出部分不会发送；建议精简外观描述或锚点`)
  }
  const hasIdentity = !!(role.appearance || role.face || role.hair || role.eyes || role.body || role.signature)
  if (!hasIdentity) warnings.push('还没有外观描述或视觉锚点，生成时只能依赖参考图')
  if (role.defaultOutfitId && !roleOutfitText(role)) warnings.push('关联的默认服饰素材已失效，且没有填写服饰文本')
  return {
    identity,
    identityLength: identity.length,
    identityRawLength: full.length,
    maxChars,
    clipped: full.length > maxChars,
    description,
    descriptionLength: description.length,
    warnings,
    locks: normalizeRoleLocks(role.locks),
  }
}

/** 用角色参考图生成一份可用于 Provider 的引用描述。 */
export function rolePrimaryRef(role, refId = '') {
  if (!role || !Array.isArray(role.refs) || role.refs.length === 0) return null
  if (refId) return role.refs.find((r) => r.id === refId) || null
  return role.refs.find((r) => r.primary) || role.refs[0]
}

/** 角色参考图类型：头像 / 全身 / 服装 / 转面板 / 表情等，用于选图和提示词约束。 */
export function roleRefTypeOf(ref) {
  const text = `${ref && ref.refRole ? ref.refRole : ''} ${ref && ref.label ? ref.label : ''}`
  if (/表情|九宫格/.test(text)) return 'expression'
  if (/三视图|转面板|设定图/.test(text)) return 'sheet'
  if (/全身|体型|身材/.test(text)) return 'fullBody'
  if (/服装|服饰|衣/.test(text)) return 'outfit'
  if (/头像|脸部|五官|封面|脸/.test(text)) return 'portrait'
  if (/姿势|动作/.test(text)) return 'pose'
  return 'other'
}

function isRoleSheetRef(ref) {
  const kind = roleRefTypeOf(ref)
  return kind === 'sheet' || kind === 'expression'
}

export function roleRefUseHint(ref) {
  switch (roleRefTypeOf(ref)) {
    case 'portrait':
      return { label: '角色头像（锁定脸型五官与发型）', description: '严格保持脸型、五官、发型发色与气质一致' }
    case 'fullBody':
      return { label: '角色全身（锁定体型与服装）', description: '严格保持体型比例、服装款式、颜色、材质与配饰一致' }
    case 'outfit':
      return { label: '角色服装（锁定服装）', description: '严格保持服装款式、颜色、材质与配饰一致' }
    case 'sheet':
      return { label: '角色转面板（多角度结构参考）', description: '参考多角度结构、发型与服装设定，仅用于多视图任务，不要复刻拼图排版' }
    case 'expression':
      return { label: '角色表情设定（表情参考）', description: '仅参考表情变化与五官特征，不要复刻九宫格排版' }
    case 'pose':
      return { label: '角色姿势参考', description: '参考角色动作与体态，保持人物特征一致' }
    default:
      return { label: '角色参考', description: '严格保持角色脸型、发型、体型与服装特征一致' }
  }
}

function roleRefRank(ref) {
  switch (roleRefTypeOf(ref)) {
    case 'portrait': return 4
    case 'fullBody': return 3
    case 'outfit': return 2
    case 'pose': return 1
    default: return 0
  }
}

/** 主参考优先；普通场景默认取主参考 + 互补参考，不默认带入表情/转面板设定图。 */
export function pickRoleRefsForMode(role, mode = '', options = {}) {
  const all = (Array.isArray(role && role.refs) ? role.refs.slice() : [])
    .sort((a, b) => (Number(b.primary) - Number(a.primary)) || (roleRefRank(b) - roleRefRank(a)))
  if (all.length === 0) return []
  const clean = all.filter((ref) => !isRoleSheetRef(ref))
  if (clean.length === 0) return [all[0]]
  const primary = clean.find((ref) => ref.primary) || clean[0]
  if (options && options.identityOnly === true) {
    // 换装 / 自定义服装时只取脸部身份参考，避免全身图的服装与动作反向覆盖分镜描述。
    const identity = clean.filter((ref) => roleRefTypeOf(ref) === 'portrait')
    return [identity[0] || primary]
  }
  const limit = (mode === 'edit' || mode === 'style') ? 1 : 2
  const chosen = [primary]
  if (limit > 1) {
    const kind = roleRefTypeOf(primary)
    let complement = null
    if (kind === 'portrait') {
      complement = clean.find((ref) => ref !== primary && roleRefTypeOf(ref) === 'fullBody')
    } else if (kind === 'fullBody') {
      complement = clean.find((ref) => ref !== primary && roleRefTypeOf(ref) === 'portrait')
    }
    if (!complement) complement = clean.find((ref) => ref !== primary)
    if (complement) chosen.push(complement)
  }
  return chosen.slice(0, limit)
}

/** 给聊天工具用的角色库摘要：返回 id、名称、状态、主参考与外观设定。 */
export function roleLibraryText({ query, id, ids } = {}, maxChars = 4000) {
  const refsOf = (role) => (Array.isArray(role && role.refs) ? role.refs : [])
  const fmt = (role, detail) => {
    const refs = refsOf(role)
    const lines = [
      `${role.name} [roleId: ${role.id}]`,
      `状态：${role.status}${role.favorite ? ' · 收藏' : ''} · 参考图 ${role.refsCount} 张${role.primaryRef ? `（主参考：${role.primaryRef.label}）` : ''}`,
      role.tags ? `标签：${role.tags}` : '',
      role.description ? `设定：${role.description}` : '',
    ]
    if (detail) {
      lines.push('参考图明细（可在 image_generate 的 references 里用 refId 或 refIds 精确选择）：')
      if (refs.length) {
        refs.forEach((ref) => {
          lines.push(`- [refId: ${ref.id}] ${ref.label} · 类型：${ref.refRole || '参考图'}${ref.primary ? ' · 主参考' : ''}`)
        })
      } else {
        lines.push('- （暂无参考图）')
      }
    } else if (refs.length) {
      const brief = refs.slice(0, 6).map((ref) => `${ref.label}[refId:${ref.id}]`).join('、')
      lines.push(`参考图：${brief}${refs.length > 6 ? ` …还有 ${refs.length - 6} 张，按角色 id 查询可看完整明细` : ''}`)
    }
    return lines.filter(Boolean).join('\n')
  }
  const summaryOfKey = (raw) => {
    const key = String(raw || '').trim()
    if (!key) return null
    let summary = null
    try { const role = getRole(key); if (role) summary = roleSummaryOf(role) } catch { summary = null }
    if (!summary) {
      const page = listRoleSummaries({ query: key, limit: 200 })
      summary = page.roles.find((r) => r.id === key || r.name.toLowerCase() === key.toLowerCase()) || null
    }
    return summary
  }
  if (Array.isArray(ids) && ids.length) {
    const keys = [...new Set(ids.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))].slice(0, 20)
    const blocks = keys.map((key) => {
      const summary = summaryOfKey(key)
      return summary ? fmt(summary, true) : `没找到角色：「${key}」。`
    })
    return blocks.join('\n\n---\n\n').slice(0, Math.max(maxChars, 6000))
  }
  if (typeof id === 'string' && id.trim() !== '') {
    const key = id.trim()
    const summary = summaryOfKey(key)
    return summary ? fmt(summary, true).slice(0, maxChars) : `没找到角色：「${id}」。`
  }
  const q = typeof query === 'string' ? query.trim() : ''
  const page = listRoleSummaries({ query: q, limit: 40 })
  if (page.total === 0) return q ? `没有匹配「${query}」的角色。` : '角色库还是空的。'
  const lines = page.roles.map((r) => {
    const refs = refsOf(r)
    const brief = refs.length ? ` · 参考图：${refs.slice(0, 6).map((ref) => `${ref.label}[refId:${ref.id}]`).join('、')}${refs.length > 6 ? '…' : ''}` : ''
    return `- ${r.name} [roleId: ${r.id}] · ${r.status} · 参考图 ${r.refsCount} 张${r.tags ? ' · ' + r.tags : ''}${r.appearance ? ' — ' + r.appearance.replace(/\s+/g, ' ').slice(0, 80) : ''}${brief}`
  })
  if (page.total > page.roles.length) lines.push(`…还有 ${page.total - page.roles.length} 个角色，可用 query 缩小范围`)
  return lines.join('\n').slice(0, maxChars)
}

function legacyMarkerPath() {
  return path.join(rolesRoot(), '.legacy-imported.json')
}
function legacyMarkerState() {
  try {
    const raw = JSON.parse(readFileSync(legacyMarkerPath(), 'utf8'))
    if (Array.isArray(raw)) return { checked: true, ids: raw.map(String) }
    if (raw && typeof raw === 'object') {
      return { checked: raw.checked === true, ids: Array.isArray(raw.ids) ? raw.ids.map(String) : [] }
    }
  } catch { /* 尚未检查过 */ }
  return { checked: false, ids: [] }
}


/**
 * 把旧 image-studio 的 library/characters 人物素材导入为角色库草稿。
 * 只导入一次，首次检查（即使没有旧素材）也会写入标记，后续请求直接短路，不再扫描素材库。
 */
export function importLegacyCharacters(options = {}) {
  ensureDirs()
  mkdirSync(rolesRoot(), { recursive: true })
  const marker = legacyMarkerState()
  const withRoles = options.withRoles !== false
  if (marker.checked && options.force !== true) {
    return { imported: 0, skipped: marker.ids.length, roleIds: [], roles: withRoles ? listRoles() : [], checked: true }
  }
  const importedIds = new Set(marker.ids)
  const entries = (scanAll(true).characters) || []
  let imported = 0
  let skipped = 0
  const created = []
  for (const entry of entries) {
    if (importedIds.has(entry.id)) { skipped++; continue }
    const role = createRole({
      name: entry.name || '旧人物素材',
      aliases: (entry.aliases || []).join(', '),
      tags: (entry.tags || []).join(', '),
      face: entry.description || '',
      signature: entry.traits || '',
      persona: entry.persona || '',
      defaultOutfit: entry.defaultOutfit || '',
      status: '草稿',
      note: '从旧人物素材导入',
    })
    const images = Array.isArray(entry.images) ? entry.images.slice(0, 5) : []
    for (let i = 0; i < images.length; i++) {
      const abs = imagePath('characters', entry.id, images[i].file)
      if (!abs) continue
      try {
        const buf = readFileSync(abs)
        const ext = sniffImage(buf)
        if (!ext) continue
        const dataUrl = `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
        addRoleRef(role.id, {
          dataUrl,
          label: i === 0 ? '导入参考图' : `导入参考图 ${i + 1}`,
          refRole: '参考图',
          primary: i === 0,
          note: `导入旧素材图片：${images[i].file}`,
        })
      } catch { /* 单张图片失败继续 */ }
    }
    importedIds.add(entry.id)
    imported++
    created.push(role.id)
  }
  writeJson(legacyMarkerPath(), { version: 1, checked: true, ids: [...importedIds] })
  return { imported, skipped, roleIds: created, roles: withRoles ? listRoles() : [], checked: true }
}
