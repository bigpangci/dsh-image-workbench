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
    refs: [],
    selectedRole: null,
    recentResult: null,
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
    refs: cleanRefs(input.refs),
    selectedRole: cleanSelectedRole(input.selectedRole),
    recentResult: cleanRecentResult(input.recentResult),
    updatedAt: cleanString(input.updatedAt, 40) || new Date().toISOString(),
  }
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

export function setWorkbenchContext(input = {}, sessionId = '') {
  const src = isObj(input) ? input : {}
  const next = normalizeContext({ ...src, updatedAt: new Date().toISOString() })
  const bytes = Buffer.byteLength(JSON.stringify(next), 'utf8')
  if (bytes > MAX_CONTEXT_BYTES) {
    throw Object.assign(new Error('工作台上下文过大'), { status: 413 })
  }
  const key = cleanString(sessionId, 160).trim()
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
  return JSON.stringify(context, null, 2)
}

export function __resetContextForTest() {
  contexts.clear()
  defaultContext = emptyContext()
}
