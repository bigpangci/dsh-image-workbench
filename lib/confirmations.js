/**
 * 生成前二次确认：
 *   预览接口把轻量的生成参数/引用（不含参考图 base64）暂存在服务端，返回一次性 token；
 *   正式提交时按这些参数重建生成计划并校验提示词未变化，
 *   确保实际执行的提示词与用户确认的一致，同时避免确认期间占用大图内存。
 */
import { randomUUID } from 'node:crypto'

const TTL_MS = 10 * 60 * 1000
const MAX_ENTRIES = 24
const store = new Map()

function cleanup(now = Date.now()) {
  for (const [token, entry] of store) {
    if (!entry || entry.expiresAt <= now) store.delete(token)
  }
  while (store.size >= MAX_ENTRIES) {
    const first = store.keys().next().value
    if (first === undefined) break
    store.delete(first)
  }
}

export function createConfirmation(kind, payload) {
  const now = Date.now()
  cleanup(now)
  const token = `cfm-${randomUUID()}`
  store.set(token, { kind, payload, createdAt: now, expiresAt: now + TTL_MS })
  return token
}

export function consumeConfirmation(token, kind) {
  const now = Date.now()
  cleanup(now)
  const key = typeof token === 'string' ? token : ''
  const entry = key ? store.get(key) : null
  if (!entry) {
    throw Object.assign(new Error('生成确认已过期或不存在，请重新点击生成并确认提示词'), { status: 409 })
  }
  if (entry.kind !== kind) {
    throw Object.assign(new Error('生成确认类型不匹配，请重新操作'), { status: 400 })
  }
  store.delete(key)
  return entry.payload
}

export function __peekConfirmation(token) {
  cleanup()
  const entry = typeof token === 'string' ? store.get(token) : null
  return entry ? { kind: entry.kind, payload: entry.payload, expiresAt: entry.expiresAt } : null
}

export function __clearConfirmations() {
  store.clear()
}
