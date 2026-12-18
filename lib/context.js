/**
 * 工作台上下文（按 DSH 会话隔离，并落盘保存）：
 * 浏览器端把当前工作区、提示词、参考图摘要、选中角色/结果连同当前 sessionId 同步到 Host，
 * Agent 通过 workbench_context 工具读取自己会话对应的上下文，避免多会话串台。
 * 会话上下文同时写入 <workbenchRoot>/session-context/<hash>.json，
 * 页面刷新、插件重启或切换会话后仍可恢复；不保存图片二进制，只保存轻量元数据。
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
 
import { workbenchRoot } from './paths.js'
import { getProject, projectSummaryText } from './projects.js'

function emptyContext() {
  return {
    workspace: '',
    mode: '',
    prompt: '',
    requirement: '',
    style: '',
    aspect: '',
    resolution: '',
    count: 1,
    transparent: false,
    projectId: '',
    selectedRoleIds: [],
    refs: [],
    selectedRole: null,
    recentResult: null,
    revision: 0,
    draftRevision: 0,
    draftUpdatedAt: null,
    updatedAt: null,
  }
}

const MAX_CONTEXT_BYTES = 128 * 1024
const MAX_CONTEXT_SESSIONS = 40
const contexts = new Map()
let defaultContext = emptyContext()

function sessionContextDir() {
  return path.join(workbenchRoot(), 'session-context')
}

function sessionContextFile(sessionId) {
  const hash = createHash('sha256').update(String(sessionId)).digest('hex').slice(0, 32)
  return path.join(sessionContextDir(), `${hash}.json`)
}

function persistContext(sessionId, context) {
  try {
    mkdirSync(sessionContextDir(), { recursive: true })
    const file = sessionContextFile(sessionId)
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
    writeFileSync(tmp, JSON.stringify({ sessionId, context }), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, file)
  } catch { /* 落盘失败不阻塞上下文同步 */ }
}

function loadPersistedContext(sessionId) {
  try {
    const file = sessionContextFile(sessionId)
    if (!existsSync(file)) return null
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const raw = parsed && isObj(parsed.context) ? parsed.context : null
    if (!raw || !raw.updatedAt) return null
    return normalizeContext(raw)
  } catch {
    return null
  }
}

function normalizeContext(src) {
  const input = isObj(src) ? src : {}
  return {
    workspace: cleanString(input.workspace, 30),
    mode: cleanString(input.mode, 30),
    prompt: cleanString(input.prompt, 4000),
    requirement: cleanString(input.requirement, 2000),
    style: cleanString(input.style, 80),
    aspect: cleanString(input.aspect, 20),
    resolution: cleanString(input.resolution, 20),
    count: Math.max(1, Math.min(8, Math.round(Number(input.count) || 1))),
    transparent: input.transparent === true,
    projectId: cleanString(input.projectId, 80),
    selectedRoleIds: cleanRoleIds(input.selectedRoleIds),
    refs: cleanRefs(input.refs),
    selectedRole: cleanSelectedRole(input.selectedRole),
    recentResult: cleanRecentResult(input.recentResult),
    revision: Number.isFinite(Number(input.revision)) ? Math.max(0, Math.round(Number(input.revision))) : 0,
    draftRevision: Number.isFinite(Number(input.draftRevision)) ? Math.max(0, Math.round(Number(input.draftRevision))) : 0,
    draftUpdatedAt: cleanString(input.draftUpdatedAt, 40) || null,
    updatedAt: cleanString(input.updatedAt, 40) || new Date().toISOString(),
  }
}

function cleanRoleIds(list) {
  if (!Array.isArray(list)) return []
  return [...new Set(list.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 80)))].slice(0, 8)
}

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function cleanString(v, max = 4000) {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function cleanRefs(list) {
  if (!Array.isArray(list)) return []
  return list.slice(0, 12).map((ref, i) => {
    const r = isObj(ref) ? ref : {}
    return {
      index: i,
      type: cleanString(r.type, 30),
      role: cleanString(r.role, 30),
      label: cleanString(r.label, 120),
      description: cleanString(r.description, 600),
      name: cleanString(r.name, 120),
      category: cleanString(r.category, 30),
      id: cleanString(r.id, 120),
      historyId: cleanString(r.historyId, 120),
      roleId: cleanString(r.roleId, 120),
      refId: cleanString(r.refId, 120),
      ...(typeof r.roleMain === 'boolean' ? { roleMain: r.roleMain } : {}),
      ...(r.roleName ? { roleName: cleanString(r.roleName, 120) } : {}),
    }
  })
}

function cleanSelectedRole(role) {
  if (!isObj(role)) return null
  return {
    id: cleanString(role.id, 80),
    name: cleanString(role.name, 80),
    status: cleanString(role.status, 20),
    appearance: cleanString(role.appearance, 600),
    face: cleanString(role.face, 300),
    hair: cleanString(role.hair, 300),
    persona: cleanString(role.persona, 800),
    tags: cleanString(role.tags, 200),
    refsCount: Number.isFinite(Number(role.refsCount)) ? Number(role.refsCount) : 0,
  }
}

function cleanRecentResult(result) {
  if (!isObj(result)) return null
  return {
    id: cleanString(result.id, 120),
    prompt: cleanString(result.prompt, 800),
    model: cleanString(result.model, 120),
    historyId: cleanString(result.historyId || result.id, 120),
    files: Array.isArray(result.files) ? result.files.filter((f) => typeof f === 'string').slice(0, 4) : [],
  }
}

function readContextForWrite(sessionId) {
  const key = cleanString(sessionId, 160).trim()
  if (!key) return defaultContext
  if (contexts.has(key)) return contexts.get(key)
  return loadPersistedContext(key) || emptyContext()
}

function writeContext(key, next) {
  const bytes = Buffer.byteLength(JSON.stringify(next), 'utf8')
  if (bytes > MAX_CONTEXT_BYTES) {
    throw Object.assign(new Error('工作台上下文过大'), { status: 413 })
  }
  if (!key) {
    defaultContext = next
    return defaultContext
  }
  contexts.delete(key)
  contexts.set(key, next)
  while (contexts.size > MAX_CONTEXT_SESSIONS) {
    const oldest = contexts.keys().next().value
    if (oldest === undefined) break
    contexts.delete(oldest)
  }
  persistContext(key, next)
  return next
}

const DRAFT_FIELDS = ['prompt', 'requirement', 'mode', 'style', 'aspect', 'resolution', 'count', 'transparent', 'projectId', 'selectedRoleIds']

function draftFieldsOf(context) {
  const src = isObj(context) ? context : {}
  const out = {}
  for (const field of DRAFT_FIELDS) {
    if (src[field] !== undefined) out[field] = src[field]
  }
  return out
}

export function setWorkbenchContext(input = {}, sessionId = '') {
  const src = isObj(input) ? input : {}
  const key = cleanString(sessionId, 160).trim()
  const prev = readContextForWrite(key)
  // 前端同步只更新界面状态；保留 Agent 写入的 draftRevision，下一次 Agent 修改仍能触发前端应用。
  // 如果前端提交时基于的是旧 draftRevision，说明 Agent 草稿已先一步更新：保留服务端草稿字段，
  // 只让非草稿字段（workspace / refs / recentResult 等）更新，避免旧请求覆盖 Agent 刚写入的提示词或参数。
  const hasBase = Object.prototype.hasOwnProperty.call(src, 'baseDraftRevision')
  const baseDraft = hasBase ? Number(src.baseDraftRevision) : NaN
  const staleDraft = hasBase && Number.isFinite(baseDraft) && baseDraft !== (Number(prev.draftRevision) || 0)
  const merged = {
    ...src,
    ...(staleDraft ? draftFieldsOf(prev) : {}),
    revision: (Number(prev.revision) || 0) + 1,
    draftRevision: prev.draftRevision || 0,
    draftUpdatedAt: prev.draftUpdatedAt || null,
    updatedAt: new Date().toISOString(),
  }
  const next = normalizeContext(merged)
  return writeContext(key, next)
}

/**
 * Agent 反向修改工作台草稿：只更新指定的草稿字段，递增 draftRevision，
 * 前端轮询 /context 时发现 draftRevision 变化后应用到界面（不会直接触发付费生成）。
 */
export function updateWorkbenchDraft(patch = {}, sessionId = '') {
  const src = isObj(patch) ? patch : {}
  const key = cleanString(sessionId, 160).trim()
  const prev = readContextForWrite(key)
  const nextInput = { ...prev }
  for (const field of DRAFT_FIELDS) {
    if (src[field] !== undefined) nextInput[field] = src[field]
  }
  const now = new Date().toISOString()
  nextInput.updatedAt = now
  nextInput.revision = (Number(prev.revision) || 0) + 1
  nextInput.draftRevision = (Number(prev.draftRevision) || 0) + 1
  nextInput.draftUpdatedAt = now
  const next = normalizeContext(nextInput)
  return writeContext(key, next)
}

export function getWorkbenchContext(sessionId = '') {
  const key = cleanString(sessionId, 160).trim()
  if (!key) return defaultContext
  if (contexts.has(key)) return contexts.get(key)
  const persisted = loadPersistedContext(key)
  if (persisted) {
    contexts.set(key, persisted)
    while (contexts.size > MAX_CONTEXT_SESSIONS) {
      const oldest = contexts.keys().next().value
      if (oldest === undefined) break
      contexts.delete(oldest)
    }
    return persisted
  }
  return defaultContext
}

export function workbenchContextText(sessionId = '') {
  const context = getWorkbenchContext(sessionId)
  if (!context.updatedAt) return '当前没有同步工作台上下文（请先在图片工作台打开对应工作区）。'
  const out = { ...context }
  if (context.projectId) {
    const project = getProject(context.projectId)
    out.project = project
      ? { id: project.id, name: project.name, styleBible: projectSummaryText(project, 1400), shotsCount: project.shots.length }
      : { id: context.projectId, missing: true }
  }
  return JSON.stringify(out, null, 2)
}

export function __resetContextForTest() {
  contexts.clear()
  defaultContext = emptyContext()
}
