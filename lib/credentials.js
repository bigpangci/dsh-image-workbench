/**
 * DSH credentials seam 的可选适配层。
 *
 * - 宿主提供 ctx.credentials 时：按 API Key 引用（默认 ARK_API_KEY）解析、写入、移除；
 *   本地配置里不再保存明文 Key。
 * - 宿主没有 credentials 服务时：继续使用 config.json 或进程环境变量回退。
 *
 * 该模块不直接 import @deepseek-ai/*，保持插件通过 link 安装时零依赖解析。
 */

let boundCtx = null
let boundService = null
const runtime = new Map()

function readService(ctx) {
  if (!ctx) return null
  try {
    if (typeof ctx.get === 'function') {
      try {
        const svc = ctx.get('credentials', false)
        if (svc) return svc
      } catch { /* 某些 Cordis 版本不支持 non-strict 读取 */ }
    }
    if (ctx.reflect && typeof ctx.reflect.get === 'function') {
      try {
        const svc = ctx.reflect.get('credentials', false)
        if (svc) return svc
      } catch { /* ignore */ }
    }
    if (ctx.credentials) return ctx.credentials
  } catch { /* 服务可能未挂载或代理读取失败 */ }
  return null
}

function currentService() {
  if (boundService) return boundService
  const found = readService(boundCtx)
  if (found) boundService = found
  return found
}

/** 绑定宿主上下文；不要求 credentials 服务存在。服务可能在插件 apply 之后才挂载。 */
export function bindCredentialService(ctx) {
  boundCtx = ctx || null
  boundService = readService(boundCtx)
  runtime.clear()
  return boundService
}

export function hasCredentialService() {
  return !!currentService()
}

export function resetCredentialBinding() {
  boundCtx = null
  boundService = null
  runtime.clear()
}

/**
 * 按引用名重新解析一次（每次操作前调用，不跨操作缓存）。
 * 有 credentials 服务时以服务结果为准；没有服务时读取进程环境变量。
 */
export async function refreshCredential(name, env = process.env) {
  const ref = typeof name === 'string' ? name.trim() : ''
  if (ref === '') return { value: '', source: 'none' }
  const service = currentService()
  if (service && typeof service.resolve === 'function') {
    try {
      const hit = await service.resolve(ref)
      if (hit && typeof hit.value === 'string' && hit.value.trim() !== '') {
        const entry = { value: hit.value.trim(), source: 'dsh-credentials', detail: String(hit.source || '') }
        runtime.set(ref, entry)
        return entry
      }
      runtime.delete(ref)
      return { value: '', source: 'none' }
    } catch (e) {
      runtime.delete(ref)
      throw e
    }
  }
  const envVal = env && typeof env[ref] === 'string' ? env[ref].trim() : ''
  if (envVal !== '') {
    const entry = { value: envVal, source: 'env' }
    runtime.set(ref, entry)
    return entry
  }
  runtime.delete(ref)
  return { value: '', source: 'none' }
}

export function getResolvedCredential(name) {
  const ref = typeof name === 'string' ? name.trim() : ''
  return ref === '' ? null : (runtime.get(ref) || null)
}

export function clearResolvedCredential(name) {
  const ref = typeof name === 'string' ? name.trim() : ''
  if (ref !== '') runtime.delete(ref)
}

/** 写入 DSH 凭据存储；无 credentials 服务时返回 false（由调用方回退到本地配置）。 */
export async function storeCredential(name, value) {
  const ref = typeof name === 'string' ? name.trim() : ''
  const secret = typeof value === 'string' ? value.trim() : ''
  const service = currentService()
  if (!service || typeof service.set !== 'function') return false
  if (!ref || !secret) return false
  await service.set(ref, secret)
  await refreshCredential(ref)
  return true
}

/** 从 DSH 凭据存储移除；无 credentials 服务时返回 false。 */
export async function clearCredential(name) {
  const ref = typeof name === 'string' ? name.trim() : ''
  const service = currentService()
  if (!service || typeof service.unset !== 'function') return false
  if (!ref) return false
  await service.unset(ref)
  runtime.delete(ref)
  return true
}
