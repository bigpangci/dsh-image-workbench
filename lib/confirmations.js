/**
 * 生成前二次确认：
 *   预览接口把完整生成计划暂存在服务端，返回一次性 token；
 *   正式提交必须携带 token，确保实际执行的提示词与用户确认的一致，
 *   同时避免客户端在预览与确认之间修改参数或参考图。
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

export function __clearConfirmations() {
  store.clear()
}
