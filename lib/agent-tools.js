/**
 * Agent 可调用的工作台写操作：
 *   - role_manage: 角色库查询 / 创建 / 更新 / 生图 / 一致性测试 / 上传或历史结果转参考图 / 回滚
 *   - asset_manage: 历史结果 AI 提取入库 / 历史结果保存为素材 / 标记素材使用
 * 这些函数本身不做二次确认拦截；由 lib/index.js 的工具执行层统一处理确认令牌。
 */
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { startAssetExtractJob } from './asset-actions.js'
import { getJob, waitForJob } from './engine.js'
import { findHistory, outputAbs, queryHistory } from './history.js'
import { getEntry, markEntryUsed, mimeOf, queryLibrary, saveEntry, sniffImage, updateEntry } from './library.js'
import { getProject } from './projects.js'
import { MAX_REF_BYTES, tempRefFile } from './refs.js'
import { startRoleConsistencyJob, startRoleGenerationJob } from './role-actions.js'
import {
  addRoleRef, createRole, getRole, listRoleSummaries, listRoles, rollbackRole, setFavorite, setPrimaryRef, updateRole, updateRoleRef,
} from './roles.js'

const ROLE_TEXT_FIELDS = [
  'name', 'aliases', 'tags', 'status', 'appearance', 'face', 'hair', 'eyes', 'body', 'signature',
  'fixed', 'negative', 'defaultOutfit', 'defaultOutfitId', 'hairVariants', 'situational', 'persona',
]

function bad(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function rolePatchOf(input) {
  const src = isObj(input) ? input : {}
  const patch = {}
  for (const key of ROLE_TEXT_FIELDS) {
    if (typeof src[key] === 'string') patch[key] = src[key]
  }
  if (Array.isArray(src.locks)) patch.locks = src.locks
  if (typeof src.favorite === 'boolean') patch.favorite = src.favorite
  return patch
}

function resolveRole(args = {}) {
  const id = typeof args.id === 'string' ? args.id.trim() : ''
  if (id) {
    const role = getRole(id)
    if (!role) throw bad(`角色不存在：${id}`, 404)
    return role
  }
  const hint = String(args.name || args.query || '').trim()
  if (!hint) throw bad('需要提供角色 id 或 name')
  const exact = listRoles().filter((role) =>
    role.name === hint || role.id === hint || String(role.aliases || '').split(/[,，]/).map((x) => x.trim()).includes(hint))
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) throw bad(`找到多个同名角色，请改用 id：${exact.map((r) => `${r.id}(${r.name})`).join('、')}`)
  const fuzzy = listRoles().filter((role) => role.name.includes(hint) || String(role.aliases || '').includes(hint))
  if (fuzzy.length === 1) return fuzzy[0]
  if (fuzzy.length > 1) throw bad(`匹配到多个角色，请改用 id：${fuzzy.slice(0, 8).map((r) => `${r.id}(${r.name})`).join('、')}`)
  throw bad(`角色不存在：${hint}`, 404)
}

function historySummaryOf(record) {
  if (!record || typeof record !== 'object') return null
  return {
    id: record.id || '',
    status: record.status || '',
    kind: record.kind || '',
    prompt: record.prompt || '',
    requirement: record.requirement || '',
    fullPrompt: record.fullPrompt || '',
    apiPrompt: record.apiPrompt || '',
    model: record.model || '',
    mode: record.mode || '',
    style: record.style || '',
    aspect: record.aspect || '',
    resolution: record.resolution || '',
    projectId: record.projectId || '',
    sessionId: record.sessionId || '',
    cost: record.cost,
    costCurrency: record.costCurrency || '',
    favorite: record.favorite === true,
    files: Array.isArray(record.files) ? record.files.slice(0, 8) : [],
    refs: Array.isArray(record.refs) ? record.refs.slice(0, 12) : [],
    review: record.review || null,
    error: record.error || '',
    createdAt: record.createdAt || '',
    updatedAt: record.updatedAt || '',
  }
}

/** 只读历史查询：按 id 取单条，或按 query / status / favorite 分页检索。 */
export function historyQuery(args = {}) {
  const a = isObj(args) ? args : {}
  const id = typeof a.id === 'string' ? a.id.trim() : ''
  if (id) {
    const record = findHistory(id)
    if (!record) throw bad(`历史记录不存在：${id}`, 404)
    const item = historySummaryOf(record)
    return { ok: true, history: item, summary: `历史记录 ${item.id} · ${item.status || 'unknown'}${item.prompt ? ' · ' + item.prompt.slice(0, 120) : ''}` }
  }
  const ids = Array.isArray(a.ids)
    ? [...new Set(a.ids.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))].slice(0, 50)
    : []
  if (ids.length) {
    const items = []
    const missing = []
    for (const hid of ids) {
      const record = findHistory(hid)
      if (record) items.push(historySummaryOf(record))
      else missing.push(hid)
    }
    return {
      ok: true,
      requested: ids.length,
      items,
      missing,
      summary: `批量查询历史：找到 ${items.length} 条${missing.length ? `，未找到 ${missing.length} 条` : ''}`,
    }
  }
  const limit = Math.max(1, Math.min(50, Number(a.limit) || 20))
  const offset = Math.max(0, Number(a.offset) || 0)
  const filter = {
    query: typeof a.query === 'string' ? a.query : '',
    status: typeof a.status === 'string' ? a.status : '',
    favorite: a.favorite === true,
  }
  const page = queryHistory({ limit, offset, filter })
  const items = page.items.map(historySummaryOf)
  return {
    ok: true,
    total: page.total,
    limit,
    offset,
    query: filter.query,
    status: filter.status,
    favorite: filter.favorite,
    items,
  }
}

export function historyImageDataUrl(historyId, index = 0) {
  const record = findHistory(String(historyId || ''))
  if (!record) throw bad('历史记录不存在', 404)
  const i = Math.max(0, Math.min(99, Number(index || 0) | 0))
  const rel = Array.isArray(record.files) ? record.files[i] : ''
  const abs = rel ? outputAbs(rel) : null
  if (!abs) throw bad('该历史记录没有可用的图片', 404)
  const buf = readFileSync(abs)
  const ext = sniffImage(buf)
  if (!ext) throw bad('图片格式不支持', 400)
  return {
    record,
    dataUrl: `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`,
    rel,
    name: rel.split('/').pop() || 'result',
  }
}

function refDataUrlFromBuffer(buf) {
  if (buf.length > MAX_REF_BYTES) throw bad('单张参考图不能超过 30MB', 413)
  const ext = sniffImage(buf)
  if (!ext) throw bad('只支持 PNG / JPEG / WebP / GIF 图片', 400)
  return `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
}

function refDataUrlFromFile(absPath) {
  let stat
  try {
    stat = statSync(absPath)
  } catch {
    throw bad(`图片文件不存在：${absPath}`, 400)
  }
  if (!stat.isFile()) throw bad(`图片文件不存在：${absPath}`, 400)
  if (stat.size > MAX_REF_BYTES) throw bad('单张参考图不能超过 30MB', 413)
  return refDataUrlFromBuffer(readFileSync(absPath))
}

function roleToolSummary(role) {
  if (!role || typeof role !== 'object') return null
  const refs = Array.isArray(role.refs) ? role.refs : []
  const versions = Array.isArray(role.versions) ? role.versions : []
  const baseline = role.baseline && typeof role.baseline === 'object'
    ? { refId: role.baseline.refId || '', source: role.baseline.source || '', historyId: role.baseline.historyId || '' }
    : null
  return {
    id: role.id || '',
    name: role.name || '',
    status: role.status || '',
    favorite: role.favorite === true,
    updatedAt: role.updatedAt || '',
    version: versions.length ? String(versions[versions.length - 1]?.version || '') : '',
    refCount: refs.length,
    refs: refs.map((ref) => ({
      id: ref.id || '',
      label: ref.label || '',
      refRole: ref.refRole || '',
      origin: ref.origin || '',
      primary: ref.primary === true,
      file: ref.file || '',
      createdAt: ref.createdAt || '',
    })),
    baseline,
  }
}

function roleToolJobSummary(job, fallbackStatus = '') {
  if (!job || typeof job !== 'object') return { jobId: '', status: fallbackStatus || '' }
  const items = Array.isArray(job.items) ? job.items : []
  const summaryItems = items.map((item) => ({
    status: item?.status || '',
    historyId: item?.historyId || '',
    file: item?.filePath || '',
    error: item?.error || '',
  }))
  const firstWithHistory = summaryItems.find((item) => item.historyId) || summaryItems[0] || null
  const prompts = Array.isArray(job.prompts) ? job.prompts : []
  const apiPrompt = String(job.apiPrompt || prompts[0]?.apiPrompt || '')
  const promptLimit = 400
  const prompt = apiPrompt.length > promptLimit ? `${apiPrompt.slice(0, promptLimit)}…` : apiPrompt
  return {
    jobId: job.id || '',
    status: job.status || fallbackStatus || '',
    kind: job.kind || '',
    elapsedMs: Number.isFinite(Number(job.elapsedMs))
      ? Number(job.elapsedMs)
      : (job.finishedAt && job.createdAt ? job.finishedAt - job.createdAt : 0),
    historyId: firstWithHistory?.historyId || job.result?.historyId || '',
    file: firstWithHistory?.file || '',
    historyIds: summaryItems.map((item) => item.historyId).filter(Boolean),
    items: summaryItems,
    prompt,
    promptChars: apiPrompt.length,
    promptDisplayLimit: promptLimit,
    promptDisplayTruncated: apiPrompt.length > promptLimit,
    promptNote: 'prompt 仅为 Agent 视图摘要（最多 400 字）；完整 apiPrompt 已写入任务与历史记录，可用 image_history 查看，不代表生成时被截断。',
    model: job.model || '',
    aspect: job.aspect || '',
    resolution: job.resolution || '',
    error: job.error || '',
  }
}

async function waitForToolJob(jobId, args = {}, signal) {
  if (args.wait === false) {
    const current = getJob(jobId)
    return { jobId, status: (current && current.status) || 'running', job: current || null }
  }
  const job = await waitForJob(jobId, { timeoutMs: 5 * 60 * 1000, signal })
  return { jobId, status: job.status, job }
}

/**
 * 角色库操作。
 * action: list | get | create | update | favorite | generate | consistency | addRef | addRefFromHistory | rollback
 */
export async function roleManage(args = {}, opts = {}) {
  const a = isObj(args) ? args : {}
  const action = String(a.action || 'list').trim()

  if (action === 'list') {
    const page = listRoleSummaries({
      query: typeof a.query === 'string' ? a.query : '',
      favorite: a.favorite === true,
      status: typeof a.status === 'string' ? a.status : '',
      limit: Math.max(1, Math.min(100, Number(a.limit) || 30)),
      offset: Math.max(0, Number(a.offset) || 0),
    })
    return { ok: true, action, ...page }
  }

  if (action === 'get') {
    const role = resolveRole(a)
    return { ok: true, action, role }
  }

  if (action === 'create') {
    const patch = rolePatchOf(a.patch || a)
    if (!String(patch.name || '').trim()) throw bad('创建角色需要 name')
    const role = createRole({ ...patch, note: typeof a.note === 'string' ? a.note : undefined })
    return { ok: true, action, role }
  }

  if (action === 'update') {
    const role = resolveRole(a)
    const patch = rolePatchOf(a.patch || a)
    const updated = updateRole(role.id, patch, typeof a.note === 'string' ? a.note : '')
    return { ok: true, action, role: updated }
  }

  if (action === 'favorite') {
    const role = resolveRole(a)
    const updated = setFavorite(role.id, a.favorite === true)
    return { ok: true, action, role: updated }
  }

  if (action === 'rollback') {
    const role = resolveRole(a)
    const version = String(a.version || '').trim()
    if (!/^v\d+$/.test(version)) throw bad('version 必须是 v1 / v2 这样的版本号')
    const updated = rollbackRole(role.id, version)
    return { ok: true, action, role: updated }
  }

  if (action === 'addRef') {
    const role = resolveRole(a)
    const dataUrl = typeof a.dataUrl === 'string' ? a.dataUrl.trim() : ''
    const tmpId = typeof a.tmpId === 'string' ? a.tmpId.trim() : ''
    const filePath = typeof a.filePath === 'string' ? a.filePath.trim() : ''
    const historyId = typeof a.historyId === 'string' ? a.historyId.trim() : ''
    const sourceCount = [dataUrl, tmpId, filePath, historyId].filter(Boolean).length
    if (!sourceCount) throw bad('addRef 需要 dataUrl / tmpId / filePath / historyId 之一')
    if (sourceCount > 1) throw bad('addRef 只能传 dataUrl / tmpId / filePath / historyId 之一')

    let addDataUrl = ''
    let recordId = ''
    let source = 'manual'
    let origin = 'upload'
    let sourceInfo = {}
    if (historyId) {
      const img = historyImageDataUrl(historyId, a.refIndex !== undefined ? a.refIndex : a.index)
      addDataUrl = img.dataUrl
      recordId = img.record.id
      source = 'history'
      origin = 'generated'
      sourceInfo = { historyId: recordId }
    } else if (dataUrl) {
      addDataUrl = dataUrl
      sourceInfo = { source: 'dataUrl' }
    } else if (tmpId) {
      const abs = tempRefFile(tmpId)
      if (!abs) throw bad('临时参考图不存在或已过期', 404)
      addDataUrl = refDataUrlFromFile(abs)
      sourceInfo = { tmpId }
    } else {
      if (!path.isAbsolute(filePath)) throw bad('filePath 必须是绝对路径', 400)
      addDataUrl = refDataUrlFromFile(filePath)
      sourceInfo = { filePath }
    }

    const label = String(a.label || a.name || '').trim() || (historyId ? '生成结果' : '上传参考图')
    const beforeIds = new Set(role.refs.map((r) => r.id))
    const updated = addRoleRef(role.id, {
      dataUrl: addDataUrl,
      name: label,
      label,
      refRole: a.refRole || '参考图',
      primary: a.primary === true,
      source,
      origin,
      historyId: recordId,
      note: typeof a.note === 'string' ? a.note : (historyId ? '从生成结果设为角色参考' : '从上传图片设为角色参考'),
    })
    const added = updated.refs.find((r) => !beforeIds.has(r.id)) || updated.refs[updated.refs.length - 1]
    return {
      ok: true,
      action,
      role: updated,
      roleId: role.id,
      refId: added ? added.id : '',
      source: historyId ? 'history' : (tmpId ? 'tmpId' : (filePath ? 'filePath' : 'dataUrl')),
      ...(sourceInfo.tmpId ? { tmpId: sourceInfo.tmpId } : {}),
      ...(sourceInfo.filePath ? { filePath: sourceInfo.filePath } : {}),
      ...(sourceInfo.historyId ? { historyId: sourceInfo.historyId } : {}),
    }
  }

  if (action === 'addRefFromHistory') {
    const role = resolveRole(a)
    const img = historyImageDataUrl(a.historyId, a.refIndex !== undefined ? a.refIndex : a.index)
    const label = String(a.label || '').trim() || '生成结果'
    const updated = addRoleRef(role.id, {
      dataUrl: img.dataUrl,
      name: label,
      label,
      refRole: a.refRole || '参考图',
      primary: a.primary === true,
      note: typeof a.note === 'string' ? a.note : '从生成结果设为角色参考',
    })
    return { ok: true, action, role: updated, roleId: role.id, historyId: img.record.id }
  }

  if (action === 'setPrimaryRef' || action === 'set_primary_ref' || action === 'set_primary') {
    const role = resolveRole(a)
    const refId = String(a.refId || a.ref || '').trim().slice(0, 80)
    if (!refId) throw bad('setPrimaryRef 需要 refId')
    const updated = setPrimaryRef(role.id, refId)
    return { ok: true, action: 'setPrimaryRef', role: updated, roleId: role.id, refId, message: `已把「${updated.refs.find((r) => r.id === refId)?.label || refId}」设为角色「${updated.name}」主参考 / 基准` }
  }

  if (action === 'updateRef' || action === 'update_ref') {
    const role = resolveRole(a)
    const refId = String(a.refId || a.ref || '').trim().slice(0, 80)
    if (!refId) throw bad('updateRef 需要 refId')
    const patch = {}
    if (typeof a.label === 'string') patch.label = a.label
    if (typeof a.refRole === 'string') patch.refRole = a.refRole
    if (typeof a.primary === 'boolean') patch.primary = a.primary
    if (!Object.keys(patch).length) throw bad('updateRef 需要 label / refRole / primary 至少一项')
    const updated = updateRoleRef(role.id, refId, patch, typeof a.note === 'string' ? a.note : '')
    return { ok: true, action: 'updateRef', role: updated, roleId: role.id, refId }
  }

  if (action === 'generate') {
    const role = resolveRole(a)
    const kind = typeof a.kind === 'string' && a.kind ? a.kind : 'threeView'
    const started = startRoleGenerationJob(role.id, {
      kind,
      promptExtra: typeof a.promptExtra === 'string' ? a.promptExtra : '',
      prepared: opts.prepared || null,
      sessionId: opts.sessionId || '',
      toolCall: opts.toolCall || null,
      budgetOverride: opts.budgetOverride === true,
    })
    const waited = await waitForToolJob(started.jobId, a, opts.signal)
    const roleAfter = getRole(role.id)
    if (a.includeDetails === true) {
      return {
        ok: waited.status === 'done',
        action,
        kind: started.kind,
        roleId: role.id,
        ...(waited.status === 'done' ? {} : { message: waited.job?.error || '角色参考图仍在生成中' }),
        ...waited,
        role: roleAfter,
      }
    }
    const beforeRefIds = new Set((role.refs || []).map((ref) => ref.id))
    const addedRef = (roleAfter.refs || []).find((ref) => !beforeRefIds.has(ref.id)) || null
    const summary = roleToolJobSummary(waited.job, waited.status)
    return {
      ok: waited.status === 'done',
      action,
      kind: started.kind,
      roleId: role.id,
      refId: addedRef ? addedRef.id : '',
      ...(waited.status === 'done' ? {} : { message: waited.job?.error || '角色参考图仍在生成中' }),
      ...summary,
      role: roleToolSummary(roleAfter),
    }
  }

  if (action === 'consistency') {
    const role = resolveRole(a)
    const started = startRoleConsistencyJob(role.id, {
      prompts: Array.isArray(a.prompts) ? a.prompts : undefined,
      prepared: opts.prepared || null,
      sessionId: opts.sessionId || '',
      toolCall: opts.toolCall || null,
      budgetOverride: opts.budgetOverride === true,
    })
    const waited = await waitForToolJob(started.jobId, a, opts.signal)
    const roleAfter = getRole(role.id)
    if (a.includeDetails === true) {
      return {
        ok: waited.status === 'done',
        action,
        roleId: role.id,
        count: started.count,
        ...(waited.status === 'done' ? {} : { message: waited.job?.error || '一致性测试仍在生成中' }),
        ...waited,
        role: roleAfter,
      }
    }
    const summary = roleToolJobSummary(waited.job, waited.status)
    return {
      ok: waited.status === 'done',
      action,
      roleId: role.id,
      count: started.count,
      ...(waited.status === 'done' ? {} : { message: waited.job?.error || '一致性测试仍在生成中' }),
      ...summary,
      role: roleToolSummary(roleAfter),
    }
  }

  throw bad(`未知角色操作：${action}`)
}

const ASSET_PATCH_FIELDS = ['name', 'tags', 'description', 'assetType', 'favorite', 'category']

function assetBrief(entry) {
  if (!entry || typeof entry !== 'object') return null
  return {
    id: entry.id,
    category: entry.category,
    name: entry.name || '',
    tags: Array.isArray(entry.tags) ? entry.tags.slice() : [],
    description: entry.description || '',
    aliases: Array.isArray(entry.aliases) ? entry.aliases.slice() : [],
    assetType: entry.assetType || '',
    favorite: entry.favorite === true,
    usageCount: Number(entry.usageCount) || 0,
    lastUsedAt: entry.lastUsedAt || '',
    updatedAt: entry.updatedAt || '',
    source: entry.source || null,
    cover: entry.cover || '',
    imageCount: Number(entry.imageCount) || (Array.isArray(entry.images) ? entry.images.length : 0),
  }
}

function assetTargetCategoryOf(src) {
  const a = isObj(src) ? src : {}
  const value = typeof a.toCategory === 'string' ? a.toCategory : (typeof a.targetCategory === 'string' ? a.targetCategory : '')
  return value.trim()
}

function assetPatchOf(src, allowCategory = false) {
  const a = isObj(src) ? src : {}
  const patch = {}
  if (typeof a.name === 'string' && a.name.trim()) patch.name = a.name.trim().slice(0, 80)
  if (a.tags !== undefined) patch.tags = a.tags
  if (typeof a.description === 'string') patch.description = a.description.slice(0, 4000)
  if (typeof a.assetType === 'string') patch.assetType = a.assetType.slice(0, 40)
  if (typeof a.favorite === 'boolean') patch.favorite = a.favorite
  if (allowCategory && assetTargetCategoryOf(a)) patch.category = assetTargetCategoryOf(a)
  return patch
}

function assetChanges(before, after) {
  const changes = []
  for (const key of ASSET_PATCH_FIELDS) {
    const a = before[key]
    const b = after[key]
    if (JSON.stringify(a) === JSON.stringify(b)) continue
    changes.push({
      field: key,
      before: Array.isArray(a) ? a.slice() : a,
      after: Array.isArray(b) ? b.slice() : b,
    })
  }
  return changes
}

function previewAssetUpdate(category, id, patch, allowCategory = false) {
  const entry = getEntry(category, id)
  if (!entry) throw bad(`素材不存在：${category}/${id}`, 404)
  if (patch.category && patch.category !== category) {
    // 分类移动先在预览里校验，实际写入由 updateEntry 负责。
    const allowed = ['characters', 'outfits', 'scenes', 'props', 'hairs', 'poses']
    if (!allowed.includes(patch.category)) throw bad(`未知的库：${patch.category}`, 400)
  }
  const before = assetBrief(entry)
  const after = {
    ...before,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.tags !== undefined ? { tags: Array.isArray(patch.tags) ? patch.tags.slice() : patch.tags } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.assetType !== undefined ? { assetType: patch.assetType } : {}),
    ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
    ...(allowCategory && patch.category !== undefined ? { category: patch.category } : {}),
  }
  return {
    category,
    id,
    before,
    after,
    patch,
    changes: assetChanges(before, after),
  }
}

/**
 * 素材操作。
 * action: list | update | batch_update | extract | saveHistory | use
 */
export async function assetManage(args = {}, opts = {}) {
  const a = isObj(args) ? args : {}
  const action = String(a.action || 'extract').trim()

  if (action === 'list') {
    const page = queryLibrary({
      query: typeof a.query === 'string' ? a.query : '',
      category: typeof a.category === 'string' ? a.category : '',
      tag: typeof a.tag === 'string' ? a.tag : '',
      favorite: a.favorite === true,
      sort: typeof a.sort === 'string' ? a.sort : 'name',
      limit: a.limit,
      offset: a.offset,
    })
    return { ok: true, action, ...page, items: page.items.map(assetBrief) }
  }

  if (action === 'update') {
    if (!a.category || !a.id) throw bad('update 需要 category 与 id')
    const patch = assetPatchOf(a, true)
    if (!Object.keys(patch).length) throw bad('update 需要 name / tags / description / assetType / favorite / toCategory 至少一项')
    const preview = previewAssetUpdate(String(a.category), String(a.id), patch, true)
    if (a.apply !== true) {
      return {
        ok: true,
        action,
        previewOnly: true,
        ...preview,
        message: '这是素材更新预览，尚未写入；确认后传 apply:true 再调用',
      }
    }
    const entry = updateEntry(String(a.category), String(a.id), patch)
    return { ok: true, action, applied: true, ...preview, entry }
  }

  if (action === 'batch_update') {
    const items = Array.isArray(a.items) ? a.items.slice(0, 30) : []
    if (!items.length) throw bad('batch_update 需要 items 列表')
    const allowCategory = a.allowCategory !== false
    const previews = items.map((item, index) => {
      const src = isObj(item) ? item : {}
      if (!src.category || !src.id) throw bad(`items[${index}] 需要 category 与 id`, 400)
      const patch = assetPatchOf(src, allowCategory)
      if (!Object.keys(patch).length) throw bad(`items[${index}] 没有可更新字段`, 400)
      return previewAssetUpdate(String(src.category), String(src.id), patch, allowCategory)
    })
    if (a.apply !== true) {
      return {
        ok: true,
        action,
        previewOnly: true,
        count: previews.length,
        items: previews,
        message: `这是 ${previews.length} 条素材变更预览，尚未写入；确认后传 apply:true 再调用`,
      }
    }
    const applied = []
    for (const item of previews) {
      const entry = updateEntry(item.category, item.id, item.patch)
      applied.push({ ...item, entry })
    }
    return { ok: true, action, applied: true, count: applied.length, items: applied }
  }

  if (action === 'extract') {
    let source = {
      dataUrl: typeof a.dataUrl === 'string' ? a.dataUrl : '',
      tmpId: typeof a.tmpId === 'string' ? a.tmpId : '',
      sourceName: typeof a.sourceName === 'string' ? a.sourceName : '',
    }
    if (!source.dataUrl && !source.tmpId) {
      if (!a.historyId) throw bad('extract 需要 historyId、tmpId 或 dataUrl 之一')
      const img = historyImageDataUrl(a.historyId, a.sourceIndex !== undefined ? a.sourceIndex : a.index)
      source.dataUrl = img.dataUrl
      source.sourceName = source.sourceName || img.name
    }
    const options = {
      dataUrl: source.dataUrl,
      tmpId: source.tmpId,
      type: typeof a.type === 'string' && a.type ? a.type : (typeof a.assetType === 'string' && a.assetType ? a.assetType : 'outfit'),
      name: typeof a.name === 'string' ? a.name : undefined,
      tags: a.tags,
      description: typeof a.description === 'string' ? a.description : undefined,
      background: typeof a.background === 'string' ? a.background : 'opaque',
      sourceName: source.sourceName || undefined,
    }
    const started = startAssetExtractJob(options, {
      prepared: opts.prepared || null,
      sessionId: opts.sessionId || '',
      toolCall: opts.toolCall || null,
      budgetOverride: opts.budgetOverride === true,
    })
    const waited = await waitForToolJob(started.jobId, a, opts.signal)
    const result = waited.job && waited.job.result && typeof waited.job.result === 'object' ? waited.job.result : {}
    const entry = result.category && result.entryId ? getEntry(result.category, result.entryId) : null
    return {
      ok: waited.status === 'done',
      action,
      type: started.type,
      category: started.category,
      ...(waited.status === 'done' ? {} : { message: waited.job?.error || '素材提取仍在进行中' }),
      ...waited,
      entry,
    }
  }

  if (action === 'saveHistory') {
    if (!a.historyId) throw bad('saveHistory 需要 historyId')
    const img = historyImageDataUrl(a.historyId, a.index)
    const record = img.record
    const source = { historyId: record.id, projectId: record.projectId || '', shotId: record.shotId || '' }
    if (source.projectId) {
      const project = getProject(source.projectId)
      if (project) {
        source.projectName = project.name || ''
        const shot = Array.isArray(project.shots) ? project.shots.find((item) => item && item.id === source.shotId) : null
        if (shot) source.shotTitle = shot.title || ''
      }
    }
    const entry = saveEntry({
      category: typeof a.category === 'string' && a.category ? a.category : 'outfits',
      name: String(a.name || '').trim() || (String(record.prompt || '').trim().slice(0, 40) || '生成结果'),
      tags: a.tags,
      description: typeof a.description === 'string' ? a.description : (record.prompt || ''),
      images: [{ name: String(a.name || '').trim() || '生成结果', dataUrl: img.dataUrl }],
      source,
    })
    return { ok: true, action, entry }
  }

  if (action === 'use') {
    if (!a.category || !a.id) throw bad('use 需要 category 与 id')
    const entry = markEntryUsed(a.category, a.id)
    return { ok: true, action, entry }
  }

  throw bad(`未知素材操作：${action}`)
}
