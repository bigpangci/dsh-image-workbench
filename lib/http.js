/**
 * 同源 HTTP API：/api/image-workbench/*
 *
 * 路由由 DSH webServer 以 auth: 'required' 挂载；桌面版页面通过
 * dsh-app://app 的 IPC 转发并自动携带会话 Cookie，客户端只做相对 fetch。
 * 图片一律通过 /file 返回字节，客户端 fetch → blob URL 显示。
 */
import { createReadStream, existsSync, statSync } from 'node:fs'

import {
  ASPECTS, ASPECT_LABELS, BACKGROUNDS, DEFAULT_API_KEY_ENV, OUTPUT_FORMATS, PROVIDER_ID, RESOLUTIONS,
  getConfig, normalizeConfig, publicConfig, resolveProviderConfig, updateConfig, validateConfig,
} from './config.js'
import {
  bindCredentialService, clearCredential, hasCredentialService, refreshCredential, storeCredential,
} from './credentials.js'
import { writeBackupZip } from './backup.js'
import {
  cancelJob, composePreview, getJob, startJob,
} from './engine.js'
import {
  countHistory, deleteHistory, findHistory, outputAbs, readHistory, setHistoryFavorite,
} from './history.js'
import {
  CATEGORIES, CATEGORY_LABEL, compactLibrary, deleteEntry, imagePath, mimeOf, saveEntry, scanAll, updateEntry,
} from './library.js'
import { cleanupMaintenance, storageStats } from './maintenance.js'
import { ensureDirs, isInside, libraryRoot, outputsRoot, storageInfo, studioRoot, workbenchRoot } from './paths.js'
import { MODE_DEFS, MODE_ORDER, SLOT_DEFS, SLOT_ORDER, STYLE_PRESETS } from './prompt.js'
import { listProviders, getProvider } from './providers/registry.js'
import { saveTempRef, tempRefFile } from './refs.js'
import { updateStorageSettings } from './storage.js'
import { startRoleConsistencyJob, startRoleGenerationJob } from './role-actions.js'
import {
  addRoleRef, createRole, deleteRole, getRole, getRoleVersion, importLegacyCharacters, listRoleTrash, listRoles, recordConsistency,
  removeRoleRef, restoreRole, rollbackRole, roleRefFile, setFavorite, setPrimaryRef, updateRole,
} from './roles.js'

export const API_PREFIX = '/api/image-workbench'
const MAX_BODY = 80 * 1024 * 1024
const VERSION = '0.15.0'

function sendJson(res, status, body) {
  const bytes = Buffer.from(JSON.stringify(body), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(bytes.length),
    'cache-control': 'no-store',
  })
  res.end(bytes)
}

function sendImage(req, res, file) {
  let st
  try { st = statSync(file) } catch {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ error: '图片不存在' }))
    return
  }
  if (!st.isFile()) {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ error: '图片不存在' }))
    return
  }
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`
  const headers = {
    'content-type': mimeOf(file),
    'content-length': String(st.size),
    'cache-control': 'private, max-age=3600',
    etag,
    'last-modified': new Date(st.mtimeMs).toUTCString(),
  }
  const inm = req && req.headers ? String(req.headers['if-none-match'] || '') : ''
  if (inm && inm.split(',').map((s) => s.trim()).includes(etag)) {
    res.writeHead(304, {
      etag,
      'last-modified': headers['last-modified'],
      'cache-control': headers['cache-control'],
    })
    res.end()
    return
  }
  res.writeHead(200, headers)
  const stream = createReadStream(file)
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    try { res.destroy() } catch { /* ignore */ }
  })
  stream.pipe(res)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        req.destroy()
        reject(Object.assign(new Error('请求体过大（单次请求请控制在 80MB 内）'), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text.trim() === '' ? {} : JSON.parse(text))
      } catch (error) {
        reject(Object.assign(new Error(`请求体不是合法 JSON：${error.message}`), { status: 400 }))
      }
    })
    req.on('error', reject)
  })
}

function bad(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function clone(v) { return JSON.parse(JSON.stringify(v)) }

function statePayload() {
  const cfg = getConfig()
  const lib = scanAll()
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, (lib[c] || []).length]))
  return {
    version: VERSION,
    config: publicConfig(cfg),
    providerId: PROVIDER_ID,
    providers: listProviders(),
    options: {
      resolutions: RESOLUTIONS,
      aspects: ASPECTS,
      aspectLabels: ASPECT_LABELS,
      outputFormats: OUTPUT_FORMATS,
      backgrounds: BACKGROUNDS,
      modes: MODE_ORDER.map((id) => ({
        id,
        ...MODE_DEFS[id],
      })),
      slots: SLOT_DEFS,
      slotOrder: SLOT_ORDER,
      styles: STYLE_PRESETS,
      categories: CATEGORIES,
      categoryLabels: CATEGORY_LABEL,
    },
    counts,
    paths: { studioRoot: studioRoot(), libraryRoot: libraryRoot(), outputsRoot: outputsRoot(), workbenchRoot: workbenchRoot() },
    historyCount: countHistory(),
  }
}

/** 用当前保存配置和可选 patch 生成临时配置（不落盘，Key 为空时保留旧值）。 */
function temporaryConfig(patch) {
  if (!patch || typeof patch !== 'object') return getConfig()
  const temp = clone(getConfig())
  if (patch.providers && typeof patch.providers === 'object' && patch.providers[PROVIDER_ID]) {
    const input = patch.providers[PROVIDER_ID]
    const target = temp.providers[PROVIDER_ID]
    if (typeof input.baseUrl === 'string') target.baseUrl = input.baseUrl
    if (typeof input.model === 'string') target.model = input.model
    if (typeof input.apiKeyEnv === 'string') target.apiKeyEnv = input.apiKeyEnv
    if (typeof input.timeoutSec !== 'undefined') target.timeoutSec = input.timeoutSec
    if (typeof input.retry !== 'undefined') target.retry = input.retry
    if (typeof input.concurrency !== 'undefined') target.concurrency = input.concurrency
    if (typeof input.apiKey === 'string' && input.apiKey.trim() !== '') target.apiKey = input.apiKey.trim()
  }
  if (patch.clearKey === true) temp.providers[PROVIDER_ID].apiKey = ''
  if (patch.defaults && typeof patch.defaults === 'object') {
    for (const key of Object.keys(temp.defaults)) {
      if (Object.hasOwn(patch.defaults, key)) temp.defaults[key] = patch.defaults[key]
    }
  }
  return normalizeConfig(temp)
}

export function createHandler(ctx = {}) {
  bindCredentialService(ctx)
  async function hydrate(envName) {
    try {
      await refreshCredential(envName)
    } catch { /* 凭据服务暂不可用：按未配置处理，不阻塞配置页 */ }
  }
  return async function handler(req, res) {
    ensureDirs()
    const url = new URL(req.url ?? '/', 'http://localhost')
    const route = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) || '/' : url.pathname
    const q = url.searchParams
    const m = req.method || 'GET'
    try {
      if (route === '/state' && m === 'GET') {
        await hydrate(getConfig().providers[PROVIDER_ID]?.apiKeyEnv)
        return sendJson(res, 200, statePayload())
      }

      if (route === '/config' && m === 'GET') {
        await hydrate(getConfig().providers[PROVIDER_ID]?.apiKeyEnv)
        return sendJson(res, 200, { config: publicConfig(getConfig()), provider: getProvider(PROVIDER_ID) ? {
          id: PROVIDER_ID,
          label: getProvider(PROVIDER_ID).label,
          capabilities: getProvider(PROVIDER_ID).capabilities,
        } : null })
      }
      if (route === '/storage' && m === 'GET') {
        return sendJson(res, 200, { storage: storageInfo(), stats: storageStats() })
      }
      if (route === '/storage' && m === 'POST') {
        const body = await readBody(req)
        const result = updateStorageSettings(body)
        return sendJson(res, 200, { ...result, stats: storageStats() })
      }
      if (route === '/maintenance' && m === 'GET') {
        return sendJson(res, 200, { stats: storageStats() })
      }
      if (route === '/maintenance/cleanup' && m === 'POST') {
        const body = await readBody(req)
        const result = cleanupMaintenance({ mode: body.mode, days: body.days })
        return sendJson(res, 200, { ...result, stats: storageStats() })
      }
      if (route === '/backup/export' && m === 'GET') {
        await writeBackupZip(res, { version: VERSION })
        return
      }
      if (route === '/config' && m === 'POST') {
        const body = await readBody(req)
        let patch = body
        const input = body && body.providers && typeof body.providers === 'object' ? body.providers[PROVIDER_ID] : null
        if (hasCredentialService()) {
          const currentEnv = getConfig().providers[PROVIDER_ID]?.apiKeyEnv || DEFAULT_API_KEY_ENV
          const nextEnv = input && typeof input.apiKeyEnv === 'string' ? input.apiKeyEnv.trim() : currentEnv
          const refName = nextEnv || DEFAULT_API_KEY_ENV
          const newKey = input && typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
          if (body.clearKey === true) await clearCredential(refName)
          if (newKey !== '') await storeCredential(refName, newKey)
          patch = clone(body)
          if (!patch.providers || typeof patch.providers !== 'object') patch.providers = {}
          if (!patch.providers[PROVIDER_ID] || typeof patch.providers[PROVIDER_ID] !== 'object') patch.providers[PROVIDER_ID] = {}
          patch.providers[PROVIDER_ID].apiKey = ''
          if (newKey !== '') {
            patch.clearKey = true
            patch.providers[PROVIDER_ID].apiKeyEnv = refName
          }
        }
        const cfg = updateConfig(patch)
        await hydrate(cfg.providers[PROVIDER_ID]?.apiKeyEnv)
        return sendJson(res, 200, { ok: true, config: publicConfig(cfg) })
      }
      if (route === '/config/test' && m === 'POST') {
        const body = await readBody(req)
        const temp = temporaryConfig(body.patch)
        await hydrate(temp.providers[temp.activeProvider]?.apiKeyEnv)
        const errors = validateConfig(temp)
        if (errors.length) return sendJson(res, 200, { ok: false, kind: 'validate', errors, message: errors.join('；') })
        const provider = getProvider(temp.activeProvider)
        if (!provider) return sendJson(res, 200, { ok: false, message: '当前 Provider 不存在' })
        try {
          const result = await provider.testConnection({
            providerCfg: resolveProviderConfig(temp.providers[temp.activeProvider]),
            defaults: temp.defaults,
            probe: body.probe === true,
          })
          return sendJson(res, 200, result)
        } catch (e) {
          return sendJson(res, 200, { ok: false, kind: body.probe === true ? 'probe' : 'validate', message: String(e?.message || e) })
        }
      }

      if (route === '/library' && m === 'GET') {
        return sendJson(res, 200, {
          categories: CATEGORIES,
          labels: CATEGORY_LABEL,
          entries: compactLibrary(),
        })
      }
      if (route === '/library/save' && m === 'POST') {
        const body = await readBody(req)
        const entry = saveEntry({
          category: body.category,
          name: body.name,
          tags: body.tags,
          description: body.description,
          images: body.images,
          pieces: body.pieces,
        })
        return sendJson(res, 200, { ok: true, entry, entries: compactLibrary() })
      }
      const libItemRoute = /^\/library\/([^/]+)\/([^/]+)$/.exec(route)
      if (libItemRoute && m === 'PUT') {
        const body = await readBody(req)
        const entry = updateEntry(decodeURIComponent(libItemRoute[1]), decodeURIComponent(libItemRoute[2]), body)
        return sendJson(res, 200, { ok: true, entry, entries: compactLibrary() })
      }
      if (libItemRoute && m === 'DELETE') {
        const result = deleteEntry(decodeURIComponent(libItemRoute[1]), decodeURIComponent(libItemRoute[2]))
        return sendJson(res, 200, { ...result, entries: compactLibrary() })
      }

      if (route === '/file' && m === 'GET') {
        if (q.get('role')) {
          const abs = roleRefFile(q.get('role') || '', q.get('ref') || '')
          if (!abs || !existsSync(abs)) throw bad('角色参考图不存在', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('h')) {
          const record = findHistory(q.get('h'))
          const i = Math.max(0, Number(q.get('i') || 0) | 0)
          const rel = record?.files?.[i]
          const abs = rel ? outputAbs(rel) : null
          if (!abs || !existsSync(abs) || !isInside(outputsRoot(), abs)) throw bad('图片不存在', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('tmp')) {
          const abs = tempRefFile(q.get('tmp'))
          if (!abs || !existsSync(abs)) throw bad('临时参考图不存在或已过期', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('lib') || q.get('c')) {
          const category = q.get('lib') || q.get('c')
          if (!CATEGORIES.includes(category)) throw bad('未知的库', 400)
          const abs = imagePath(category, q.get('id') || '', q.get('f') || '')
          if (!abs || !existsSync(abs)) throw bad('图片不存在', 404)
          return sendImage(req, res, abs)
        }
        throw bad('缺少图片参数', 400)
      }

      if (route === '/upload-ref' && m === 'POST') {
        const body = await readBody(req)
        const saved = saveTempRef({ name: body.name, dataUrl: body.dataUrl })
        return sendJson(res, 200, { ok: true, ref: saved })
      }

      if (route === '/compose' && m === 'POST') {
        const body = await readBody(req)
        const result = composePreview(body)
        return sendJson(res, 200, result)
      }

      if (route === '/workbench/generate' && m === 'POST') {
        const body = await readBody(req)
        await hydrate(getConfig().providers[PROVIDER_ID]?.apiKeyEnv)
        const jobId = startJob(body)
        return sendJson(res, 200, { ok: true, jobId })
      }
      if (route === '/job' && m === 'GET') {
        const job = getJob(q.get('id') || '')
        if (!job) throw bad('任务不存在（可能已过期）', 404)
        return sendJson(res, 200, job)
      }
      if (route === '/job/cancel' && m === 'POST') {
        const body = await readBody(req)
        const ok = cancelJob(String(body.id || ''))
        return sendJson(res, 200, { ok })
      }

      if (route === '/history' && m === 'GET') {
        const limit = Math.min(200, Math.max(1, Number(q.get('limit') || 40) | 0))
        const offset = Math.max(0, Number(q.get('offset') || 0) | 0)
        const favorite = q.get('favorite') === '1' || q.get('favorite') === 'true'
        const filter = {
          query: q.get('query') || '',
          favorite,
          status: q.get('status') || '',
        }
        return sendJson(res, 200, {
          items: readHistory(limit, offset, filter),
          total: countHistory(filter),
          limit,
          offset,
          query: filter.query,
          favorite,
          status: filter.status,
        })
      }
      const historyItemRoute = /^\/history\/([^/]+)(?:\/(favorite))?$/.exec(route)
      if (historyItemRoute) {
        const historyId = decodeURIComponent(historyItemRoute[1])
        if (historyItemRoute[2] === 'favorite' && m === 'POST') {
          const body = await readBody(req)
          const record = setHistoryFavorite(historyId, body.favorite === true)
          return sendJson(res, 200, { ok: true, record, historyCount: countHistory() })
        }
        if (!historyItemRoute[2] && m === 'DELETE') {
          const result = deleteHistory(historyId)
          return sendJson(res, 200, { ...result, historyCount: countHistory() })
        }
      }

      // ---- 角色库 ----
      if (route === '/roles' && m === 'GET') {
        try { importLegacyCharacters() } catch { /* 旧数据损坏时不阻塞角色库 */ }
        return sendJson(res, 200, { roles: listRoles() })
      }
      if (route === '/roles' && m === 'POST') {
        const body = await readBody(req)
        if (!String(body.name || '').trim()) throw bad('角色名称不能为空')
        const role = createRole(body)
        return sendJson(res, 200, { ok: true, role })
      }
      if (route === '/roles/import-legacy' && m === 'POST') {
        const result = importLegacyCharacters()
        return sendJson(res, 200, { ok: true, ...result })
      }
      if (route === '/roles/trash' && m === 'GET') {
        return sendJson(res, 200, { items: listRoleTrash() })
      }
      const restoreRoute = /^\/roles\/trash\/([^/]+)\/restore$/.exec(route)
      if (restoreRoute && m === 'POST') {
        const role = restoreRole(decodeURIComponent(restoreRoute[1]))
        return sendJson(res, 200, { ok: true, role })
      }
      const roleRoute = /^\/roles\/([^/]+)(?:\/(.*))?$/.exec(route)
      if (roleRoute) {
        const roleId = decodeURIComponent(roleRoute[1])
        const sub = roleRoute[2] || ''
        if (sub === '' && m === 'GET') {
          const role = getRole(roleId)
          if (!role) throw bad('角色不存在', 404)
          return sendJson(res, 200, { role })
        }
        if (sub === '' && m === 'PUT') {
          const body = await readBody(req)
          const role = updateRole(roleId, body, body.note || '')
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === '' && m === 'DELETE') {
          return sendJson(res, 200, deleteRole(roleId))
        }
        if (sub === 'refs' && m === 'POST') {
          const body = await readBody(req)
          const role = addRoleRef(roleId, body)
          return sendJson(res, 200, { ok: true, role })
        }
        const verMatch = /^versions\/(v\d+)$/.exec(sub)
        if (verMatch && m === 'GET') {
          const snapshot = getRoleVersion(roleId, verMatch[1])
          return sendJson(res, 200, { ok: true, version: verMatch[1], snapshot })
        }
        if (sub === 'rollback' && m === 'POST') {
          const body = await readBody(req)
          const role = rollbackRole(roleId, String(body.version || ''))
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'generate' && m === 'POST') {
          const body = await readBody(req)
          const kind = ['portrait', 'threeView', 'expression'].includes(body.kind) ? body.kind : 'threeView'
          await hydrate(getConfig().providers[PROVIDER_ID]?.apiKeyEnv)
          const started = startRoleGenerationJob(roleId, { kind })
          return sendJson(res, 200, { ok: true, ...started })
        }
        if (sub === 'three-view' && m === 'POST') {
          await hydrate(getConfig().providers[PROVIDER_ID]?.apiKeyEnv)
          const started = startRoleGenerationJob(roleId, { kind: 'threeView' })
          return sendJson(res, 200, { ok: true, ...started })
        }
        if (sub === 'consistency' && m === 'POST') {
          const body = await readBody(req)
          await hydrate(getConfig().providers[PROVIDER_ID]?.apiKeyEnv)
          const started = startRoleConsistencyJob(roleId, { prompts: body.prompts })
          return sendJson(res, 200, { ok: true, ...started })
        }
        if (sub === 'consistency/score' && m === 'POST') {
          const body = await readBody(req)
          const status = ['pending', 'passed', 'failed'].includes(body.status) ? body.status : 'pending'
          const role = recordConsistency(roleId, { status, score: body.score, note: body.note })
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'favorite' && m === 'POST') {
          const body = await readBody(req)
          const role = setFavorite(roleId, body.favorite === true)
          return sendJson(res, 200, { ok: true, role })
        }
        const refPrimary = /^refs\/([^/]+)\/primary$/.exec(sub)
        if (refPrimary && m === 'POST') {
          const role = setPrimaryRef(roleId, decodeURIComponent(refPrimary[1]))
          return sendJson(res, 200, { ok: true, role })
        }
        const refDelete = /^refs\/([^/]+)$/.exec(sub)
        if (refDelete && m === 'DELETE') {
          const role = removeRoleRef(roleId, decodeURIComponent(refDelete[1]))
          return sendJson(res, 200, { ok: true, role })
        }
      }

      return sendJson(res, 404, { error: `未知接口：${m} ${route}` })
    } catch (error) {
      if (res.headersSent) {
        try { res.destroy() } catch { /* ignore */ }
        return
      }
      const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 600 ? error.status : 500
      return sendJson(res, status, { error: String(error?.message || error), validation: error?.validation || undefined })
    }
  }
}
