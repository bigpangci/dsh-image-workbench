/**
 * 工作台上下文（内存级，按 DSH 会话隔离）：
 * 浏览器端把当前工作区、提示词、参考图摘要、选中角色/结果连同当前 sessionId 同步到 Host，
 * Agent 通过 workbench_context 工具读取自己会话对应的上下文，避免多会话串台。
 * 不保存图片二进制，只保存轻量元数据；没有会话身份时写入默认槽位作为兜底。
 */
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
  const next = {
    workspace: cleanString(src.workspace, 30),
    mode: cleanString(src.mode, 30),
    prompt: cleanString(src.prompt, 4000),
    requirement: cleanString(src.requirement, 2000),
    style: cleanString(src.style, 80),
    aspect: cleanString(src.aspect, 20),
    resolution: cleanString(src.resolution, 20),
    count: Math.max(1, Math.min(8, Math.round(Number(src.count) || 1))),
    refs: cleanRefs(src.refs),
    selectedRole: cleanSelectedRole(src.selectedRole),
    recentResult: cleanRecentResult(src.recentResult),
    updatedAt: new Date().toISOString(),
  }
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
  return next
}

export function getWorkbenchContext(sessionId = '') {
  const key = cleanString(sessionId, 160).trim()
  if (key && contexts.has(key)) return contexts.get(key)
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
