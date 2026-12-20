/**
 * DSH 会话搜索联动：
 * - 调用宿主 ctx.sessionQuery 搜索历史会话（按当前会话的 cwd 限定范围）
 * - 从生成历史追溯对应 DSH 会话中的用户消息 / 工具调用 / 评图等事件
 *
 * 不直接依赖 @deepseek-ai/* 包，全部通过 ctx.sessionQuery 反射调用；
 * 宿主未启用 sessionQuery 时返回 unavailable，不抛出未处理错误。
 */
import { findHistory } from './history.js'

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function clip(s, max = 400) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}

function eventTextOf(event) {
  if (!isObj(event)) return ''
  const type = String(event.type || '')
  const data = isObj(event.data) ? event.data : {}
  const parts = []
  const push = (v) => { if (typeof v === 'string' && v.trim()) parts.push(v.trim()) }
  const blockText = (blocks) => {
    for (const block of Array.isArray(blocks) ? blocks : []) {
      if (!isObj(block)) continue
      if (block.type === 'text') push(block.text)
      else if (block.type === 'tool-call') { push(block.name); push(block.arguments) }
    }
  }
  if (type === 'user/message') {
    blockText(data.content)
    if (Array.isArray(data.content)) for (const b of data.content) if (isObj(b) && b.type === 'text') push(b.text)
  } else if (type === 'assistant/message') {
    const msg = isObj(data.message) ? data.message : {}
    blockText(msg.content)
    if (Array.isArray(msg.content)) for (const b of msg.content) if (isObj(b) && b.type === 'text') push(b.text)
  } else if (type === 'tool/call') {
    push(data.name)
    push(data.arguments)
  } else if (type === 'tool/result') {
    const msg = isObj(data.message) ? data.message : {}
    blockText(msg.content)
    if (isObj(data.error)) { push(data.error.name); push(data.error.code) }
  } else if (type === 'todo/write') {
    for (const todo of Array.isArray(data.todos) ? data.todos : []) {
      if (isObj(todo)) { push(todo.status); push(todo.content) }
    }
  } else if (type === 'turn/end') {
    const reason = isObj(data.reason) ? data.reason : {}
    if (reason.kind === 'error' && isObj(reason.error)) push(reason.error.message)
  }
  return parts.join('\n').trim()
}

function sessionTimeText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    try { return new Date(value).toISOString() } catch { return '' }
  }
  return typeof value === 'string' ? value : ''
}

function serviceOf(ctx, name) {
  if (!ctx) return null
  try {
    if (typeof ctx.get === 'function') {
      const service = ctx.get(name, false)
      if (service) return service
    }
  } catch { /* 未声明的 Cordis 服务通过 get 安全返回空值 */ }
  try {
    if (ctx.reflect && typeof ctx.reflect.get === 'function') {
      const service = ctx.reflect.get(name, false)
      if (service) return service
    }
  } catch { /* 反射读取失败视为不可用 */ }
  try { return ctx[name] || null } catch { return null }
}

function queryService(ctx) {
  const service = serviceOf(ctx, 'sessionQuery')
  if (!service || typeof service !== 'object') return null
  if (typeof service.searchSessions !== 'function' && typeof service.readSession !== 'function' && typeof service.searchEvents !== 'function') return null
  return service
}

async function workspaceCwdOf(service, sessionId) {
  if (!sessionId || typeof service.filterSessions !== 'function') return ''
  try {
    const records = await service.filterSessions([{ kind: 'id', values: [sessionId] }])
    const hit = Array.isArray(records) ? records.find((r) => r && r.header && r.header.id === sessionId) || records[0] : null
    return hit && hit.header && typeof hit.header.cwd === 'string' ? hit.header.cwd : ''
  } catch { return '' }
}

export async function searchSessionsForWorkbench(ctx, input = {}) {
  const query = clip(input.query, 200)
  if (!query) return { ok: false, status: 400, error: '请输入要搜索的会话内容' }
  const service = queryService(ctx)
  if (!service || typeof service.searchSessions !== 'function') {
    return { ok: false, unavailable: true, items: [], total: 0, message: '当前环境未启用 DSH 会话搜索，请使用历史 / 素材范围查找' }
  }
  const sessionId = typeof input.sessionId === 'string' ? input.sessionId.trim() : ''
  const cwd = await workspaceCwdOf(service, sessionId)
  const limit = Math.max(1, Math.min(30, Number(input.limit) || 8))
  const filters = cwd ? [{ kind: 'cwd', values: [cwd] }] : []
  let result
  try {
    result = await service.searchSessions({ query, sessionFilters: filters, eventFilters: [], limit }, {})
  } catch {
    return {
      ok: false, unavailable: true, items: [], total: 0,
      message: '会话搜索暂不可用，请稍后重试',
    }
  }
  const rawItems = Array.isArray(result && result.items) ? result.items : []
  const ids = rawItems.map((hit) => hit && hit.header && hit.header.id).filter(Boolean)
  const titleMap = new Map()
  if (ids.length && typeof service.readTitleSnapshots === 'function') {
    try {
      const snapshots = await service.readTitleSnapshots(ids, undefined)
      for (const snap of Array.isArray(snapshots) ? snapshots : []) {
        if (snap && snap.status === 'fulfilled' && snap.value && snap.value.session) {
          titleMap.set(snap.value.session.id, snap.value.title || '')
        } else if (snap && snap.session && snap.session.id) {
          titleMap.set(snap.session.id, snap.title || '')
        }
      }
    } catch { /* 标题读取失败不影响搜索 */ }
  } else if (ids.length && typeof service.readTitleSnapshot === 'function') {
    for (const id of ids) {
      try {
        const snap = await service.readTitleSnapshot(id)
        if (snap && snap.title) titleMap.set(id, snap.title)
      } catch { /* ignore */ }
    }
  }
  const items = rawItems.map((hit) => {
    const header = hit && isObj(hit.header) ? hit.header : {}
    const best = hit && isObj(hit.bestMatch) ? hit.bestMatch : {}
    const id = String(header.id || '')
    const title = titleMap.get(id) || ('会话 ' + id.slice(0, 8))
    const date = sessionTimeText(header.createdAt)
    const snippet = clip(best.snippet || '', 260)
    return {
      type: 'session',
      id: id,
      sessionId: id,
      title: title,
      subtitle: [date ? date.slice(0, 16).replace('T', ' ') : '', header.cwd || '', best.type || ''].filter(Boolean).join(' · '),
      date: date,
      tags: ['DSH 会话', best.type || ''].filter(Boolean),
      snippet: snippet,
      payload: {
        sessionId: id,
        title: title,
        cwd: header.cwd || '',
        createdAt: date,
        seq: best.seq,
        eventType: best.type || '',
        snippet: snippet,
        live: hit.live === true,
        persisted: hit.persisted === true,
        reusePrompt: snippet,
      },
    }
  })
  return {
    ok: true,
    unavailable: false,
    items,
    total: items.length,
    nextCursor: result && result.nextCursor ? result.nextCursor : '',
  }
}

function promptKeywordsOf(record) {
  const out = []
  const push = (text) => {
    const raw = String(text || '').trim()
    if (!raw) return
    const chunks = raw.split(/[，。！？、,.!?\s\n]+/).map((s) => s.trim()).filter((s) => s.length >= 2)
    for (const chunk of chunks) {
      if (!out.includes(chunk)) out.push(chunk)
      if (out.length >= 10) return
    }
  }
  push(record.prompt)
  push(record.apiPrompt)
  const full = String(record.fullPrompt || '').trim()
  if (full.length <= 240) push(full)
  return out
}

export async function traceSessionForHistory(ctx, input = {}) {
  const historyId = typeof input.historyId === 'string' ? input.historyId.trim() : ''
  if (!historyId) return { ok: false, status: 400, error: '缺少 historyId' }
  const record = findHistory(historyId)
  if (!record) return { ok: false, status: 404, error: '历史记录不存在' }
  const sessionId = typeof record.sessionId === 'string' ? record.sessionId.trim() : ''
  const reusePrompt = record.prompt || record.apiPrompt || ''
  if (!sessionId) {
    return {
      ok: true, session: null, matches: [], events: [],
      reuse: { historyId: record.id, prompt: reusePrompt, mode: record.mode || 'free', style: record.style || '', aspect: record.aspect || '', resolution: record.resolution || '' },
      message: '这条生成记录没有关联 DSH 会话（可能是旧记录或命令生成）',
    }
  }
  const service = queryService(ctx)
  if (!service) {
    return {
      ok: false, unavailable: true, session: { id: sessionId }, matches: [], events: [],
      message: '当前环境未启用 DSH 会话读取，请稍后重试',
    }
  }
  let loaded = null
  if (typeof service.readSession === 'function') {
    try { loaded = await service.readSession(sessionId) } catch {
      return { ok: false, unavailable: true, session: { id: sessionId }, matches: [], events: [], message: '读取会话失败，请稍后重试' }
    }
  }
  if (!loaded) {
    return { ok: false, unavailable: true, session: { id: sessionId }, matches: [], events: [], message: '当前会话查询服务不支持完整会话读取' }
  }
  const header = isObj(loaded.session) ? loaded.session : { id: sessionId }
  const events = Array.isArray(loaded.events) ? loaded.events : []
  const semantic = []
  for (const event of events) {
    const text = eventTextOf(event)
    if (!text) continue
    semantic.push({
      seq: event.seq,
      type: String(event.type || ''),
      time: sessionTimeText(event.time),
      text: clip(text, 1200),
    })
  }
  const keys = promptKeywordsOf(record)
  const matches = []
  for (const ev of semantic) {
    const lower = ev.text.toLowerCase()
    let hit = false
    if (record.id && lower.includes(String(record.id).toLowerCase())) hit = true
    if (!hit && keys.some((k) => lower.includes(k.toLowerCase()))) hit = true
    if (!hit && /image_generate|workbench_search|session_search/.test(ev.text) && (ev.type === 'tool/call' || ev.type === 'assistant/message')) hit = true
    if (hit) matches.push(ev)
    if (matches.length >= 8) break
  }
  let title = ''
  if (typeof service.readTitleSnapshot === 'function') {
    try { const snap = await service.readTitleSnapshot(sessionId); title = snap && snap.title || '' } catch { /* ignore */ }
  }
  return {
    ok: true,
    session: {
      id: String(header.id || sessionId),
      title: title || ('会话 ' + String(header.id || sessionId).slice(0, 8)),
      cwd: header.cwd || '',
      createdAt: sessionTimeText(header.createdAt),
    },
    matches,
    events: semantic.slice(-12),
    reuse: {
      historyId: record.id,
      prompt: reusePrompt,
      mode: record.mode || 'free',
      style: record.style || '',
      aspect: record.aspect || '',
      resolution: record.resolution || '',
      refCount: Array.isArray(record.requestRefs) ? record.requestRefs.length : 0,
    },
    message: matches.length ? '' : '未在会话事件中找到与这条生成记录直接匹配的提示词，以下展示会话最近事件',
  }
}

export const __test = { eventTextOf, promptKeywordsOf }
