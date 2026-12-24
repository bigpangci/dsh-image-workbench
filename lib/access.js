/**
 * 请求准入策略：
 * - 本机 loopback + 本地 Host + 同源 Origin（或桌面壳 dsh-app://app）放行；
 * - 跨站请求一律拒绝（403），避免浏览器页面借同机请求触发写操作；
 * - 远端访问必须经宿主的 connection.admit() 校验，且只允许浏览器 owner peer；
 * - 远端默认只读（GET/HEAD + 白名单路径）；写入需在 config.json 手工设置
 *   `remoteAccess: "trusted-write"`，该字段不接受 HTTP / 补丁修改。
 */

const LOOPBACK_ADDRS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const DESKTOP_ORIGIN = 'dsh-app://app'

const READ_ONLY_ROOTS = [
  '/state', '/config', '/storage', '/maintenance', '/file', '/context',
  '/preferences', '/budget', '/usage', '/jobs', '/job', '/history',
  '/director/runs', '/organize/ops', '/roles', '/projects', '/templates',
  '/project-templates', '/sessions/search', '/sessions/trace', '/search',
  '/library',
]

function headerValue(req, name) {
  const raw = req && req.headers ? req.headers[name] : undefined
  if (Array.isArray(raw)) return raw.map((v) => String(v || '')).join(', ')
  return raw === undefined || raw === null ? '' : String(raw)
}

/** socket 来源是否为 IPv4/IPv6 loopback。 */
export function isLocalAddress(req) {
  const address = req && req.socket ? req.socket.remoteAddress : ''
  return typeof address === 'string' && LOOPBACK_ADDRS.has(address)
}

function hostUrlOf(req) {
  const host = headerValue(req, 'host').trim()
  if (!host) return null
  try { return new URL(`http://${host}`) } catch { return null }
}

function isLocalHost(req) {
  const url = hostUrlOf(req)
  if (!url) return false
  return url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]'
}

/** Sec-Fetch-Site 与 Origin 是否同源（无 Origin 的本机 fetch 也放行）。 */
export function isSameOriginRequest(req) {
  const site = headerValue(req, 'sec-fetch-site').trim().toLowerCase()
  if (site === 'cross-site') return false
  const origin = headerValue(req, 'origin').trim()
  if (!origin) return true
  if (origin === DESKTOP_ORIGIN) return true
  const host = hostUrlOf(req)
  if (!host) return false
  try {
    const parsed = new URL(origin)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    return parsed.host === host.host
  } catch {
    return false
  }
}

/** 本机请求：loopback 来源 + 本地 Host + 同源校验都满足。 */
export function isLoopbackRequest(req) {
  return isLocalAddress(req) && isLocalHost(req) && isSameOriginRequest(req)
}

/** 远端只读白名单：GET/HEAD，且路径属于可查看的读取接口。 */
export function isReadOnlyRequest(method, route) {
  const m = String(method || 'GET').toUpperCase()
  if (m !== 'GET' && m !== 'HEAD') return false
  const path = String(route || '/')
  for (const root of READ_ONLY_ROOTS) {
    if (path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}?`)) return true
  }
  return false
}

function deny(status, message) {
  return { status, message }
}

/**
 * 纯判定入口；返回 null 表示放行，否则返回 { status, message }。
 * resolveConnection 在调用时惰性解析宿主连接服务，缺失/抛错时 fail closed。
 */
export function checkRequestAccess(req, { route = '/', method = 'GET', remoteAccess = 'read-only', resolveConnection } = {}) {
  if (isLoopbackRequest(req)) return null

  const site = headerValue(req, 'sec-fetch-site').trim().toLowerCase()
  if (site === 'cross-site') return deny(403, '拒绝跨站请求')
  if (isLocalAddress(req) && !isSameOriginRequest(req)) return deny(403, '请求来源与当前地址不一致，已拒绝')

  let connection
  try { connection = typeof resolveConnection === 'function' ? resolveConnection() : undefined } catch { connection = undefined }
  if (!connection || typeof connection.admit !== 'function') {
    return deny(403, '当前请求来自远程且未通过宿主连接准入；默认仅允许本机访问')
  }

  let admission
  try { admission = connection.admit(req) } catch { return deny(403, '宿主连接准入校验失败，已拒绝') }
  if (!admission || typeof admission !== 'object') return deny(403, '宿主连接准入未返回结果，已拒绝')
  if (Object.hasOwn(admission, 'rejection')) {
    return deny(admission.rejection === 401 ? 401 : 403, '宿主身份校验未通过，已拒绝请求')
  }

  // 仅有共享浏览器 owner peer 可以执行写操作；其它 API / 匿名 peer 一律拒绝。
  const ownerId = connection.browserPeer && connection.browserPeer.id
  const peerId = admission.peer && admission.peer.id
  if (typeof ownerId !== 'string' || ownerId === '' || peerId !== ownerId) {
    return deny(403, '只有当前宿主的浏览器会话可以通过远程访问本接口')
  }

  if (remoteAccess !== 'trusted-write' && !isReadOnlyRequest(method, route)) {
    return deny(403, '当前为远程只读访问，仅允许查看；写入需在 config.json 设置 remoteAccess: "trusted-write" 并重启')
  }
  return null
}

/** 从宿主 ctx 解析 connection 服务（与插件其它可选服务一致，缺失返回 undefined）。 */
export function resolveHostConnection(ctx) {
  if (!ctx) return undefined
  try {
    if (typeof ctx.get === 'function') {
      const svc = ctx.get('connection', false)
      if (svc) return svc
    }
    if (ctx.reflect && typeof ctx.reflect.get === 'function') {
      const svc = ctx.reflect.get('connection', false)
      if (svc) return svc
    }
    if (ctx.connection) return ctx.connection
  } catch { /* 宿主服务不可用：按未连接处理 */ }
  return undefined
}
