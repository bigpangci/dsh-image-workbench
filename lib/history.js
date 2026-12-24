/**
 * 本插件的生成历史：<DSH_HOME>/image-studio/workbench/history.jsonl
 * 每行是一个 patch，读取时按 id 合并取最后状态。
 *
 * 读路径带内存索引：文件签名（size + mtime）变化时才重新解析；追加写入会增量更新索引。
 * 删除记录写入 deleted 墓碑并把图片移入 .trash/history；超过阈值或手动调用时压缩 JSONL。
 */
import {
  appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { ensureDirs, historyPath, isInside, outputsRoot, studioRoot } from './paths.js'

const AUTO_COMPACT_MIN_STALE = 500
const CACHE = {
  loaded: false,
  sig: '',
  map: new Map(),
  hay: new Map(),
  list: null,
  rawRows: 0,
}

function searchTextOf(record) {
  const refText = Array.isArray(record && record.refs)
    ? record.refs.map((ref) => [ref && ref.roleName, ref && ref.label, ref && ref.roleVersion].filter(Boolean).join(' ')).join(' ')
    : ''
  const tagText = Array.isArray(record && record.tags) ? record.tags.join(' ') : ''
  return [
    record && record.id, record && record.prompt, record && record.fullPrompt, record && record.apiPrompt,
    record && record.model, record && record.mode, record && record.error, record && record.style, refText, tagText,
  ].filter(Boolean).join(' ').toLowerCase()
}

function fileSignature() {
  try {
    const st = statSync(historyPath())
    return `${historyPath()}:${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return `${historyPath()}:missing`
  }
}

function loadCache() {
  const file = historyPath()
  const byId = new Map()
  let rawRows = 0
  if (existsSync(file)) {
    let lines = []
    try { lines = readFileSync(file, 'utf8').split(/\r?\n/) } catch { lines = [] }
    for (const line of lines) {
      if (!line.trim()) continue
      rawRows++
      try {
        const row = JSON.parse(line)
        if (!row || typeof row.id !== 'string') continue
        if (row.deleted === true) {
          byId.delete(row.id)
          continue
        }
        byId.set(row.id, { ...(byId.get(row.id) || {}), ...row })
      } catch { /* 忽略坏行 */ }
    }
  }
  CACHE.map = byId
  CACHE.hay = new Map()
  for (const [id, record] of byId) CACHE.hay.set(id, searchTextOf(record))
  CACHE.rawRows = rawRows
  CACHE.list = null
  CACHE.loaded = true
  CACHE.sig = fileSignature()
}

function ensureCache() {
  if (!CACHE.loaded || CACHE.sig !== fileSignature()) loadCache()
  return CACHE
}

function sortedList() {
  ensureCache()
  if (!CACHE.list) {
    CACHE.list = [...CACHE.map.values()]
      .sort((a, b) => String(b.createdAt || b.updatedAt || '').localeCompare(String(a.createdAt || a.updatedAt || '')))
  }
  return CACHE.list
}

export function appendHistory(patch) {
  ensureDirs()
  if (CACHE.loaded && CACHE.sig !== fileSignature()) loadCache()
  const row = { ...patch, updatedAt: new Date().toISOString() }
  appendFileSync(historyPath(), `${JSON.stringify(row)}\n`, 'utf8')
  if (CACHE.loaded) {
    if (typeof row.id === 'string' && row.id !== '') {
      if (row.deleted === true) {
        CACHE.map.delete(row.id)
        CACHE.hay.delete(row.id)
      } else {
        const merged = { ...(CACHE.map.get(row.id) || {}), ...row }
        CACHE.map.set(row.id, merged)
        CACHE.hay.set(row.id, searchTextOf(merged))
      }
    }
    CACHE.rawRows++
    CACHE.list = null
    CACHE.sig = fileSignature()
    if (CACHE.rawRows > CACHE.map.size * 2 + AUTO_COMPACT_MIN_STALE) compactHistory()
  }
}

/** 结果图相对 outputs/ 的路径 → 绝对路径；越界返回 null。 */
export function outputAbs(rel) {
  if (typeof rel !== 'string' || rel === '') return null
  const abs = path.resolve(outputsRoot(), ...rel.split('/'))
  if (!isInside(outputsRoot(), abs)) return null
  return abs
}

function hasFilter(filter) {
  if (!filter || typeof filter !== 'object') return false
  return !!(String(filter.query || '').trim() || filter.status || filter.favorite === true || filter.favorite === '1' || filter.favorite === 'true')
}

function matchFilter(record, filter, hay) {
  if (!filter || typeof filter !== 'object') return true
  const favorite = filter.favorite === true || filter.favorite === '1' || filter.favorite === 'true'
  if (favorite && record.favorite !== true) return false
  const status = typeof filter.status === 'string' ? filter.status.trim() : ''
  if (status && record.status !== status) return false
  const query = typeof filter.query === 'string' ? filter.query.trim().toLowerCase() : ''
  if (!query) return true
  const text = hay !== undefined ? hay : (CACHE.hay.get(record.id) || searchTextOf(record))
  return text.includes(query)
}

/** 单次遍历完成筛选、分页与总数统计。 */
export function queryHistory({ limit = 100, offset = 0, filter = null } = {}) {
  const start = Math.max(0, Math.round(Number(offset) || 0))
  const count = Math.max(1, Math.min(500, Math.round(Number(limit) || 100)))
  const list = sortedList()
  if (!hasFilter(filter)) return { items: list.slice(start, start + count), total: ensureCache().map.size }
  const items = []
  let total = 0
  for (const record of list) {
    const hay = CACHE.hay.get(record.id)
    if (!matchFilter(record, filter, hay)) continue
    if (total >= start && items.length < count) items.push(record)
    total++
  }
  return { items, total }
}

export function readHistory(limit = 100, offset = 0, filter = null) {
  return queryHistory({ limit, offset, filter }).items
}

export function countHistory(filter = null) {
  if (!hasFilter(filter)) return ensureCache().map.size
  return queryHistory({ limit: 1, offset: 0, filter }).total
}

export function findHistory(id) {
  if (typeof id !== 'string' || id === '') return null
  return ensureCache().map.get(id) || null
}

/** 一批候选图共用同一份索引，只检查一次历史文件签名。 */
export function findHistoryBatch(ids) {
  const { map } = ensureCache()
  return ids.map((id) => map.get(id)).filter(Boolean)
}

/** 收藏/取消收藏一条历史；返回更新后的记录。 */
export function setHistoryFavorite(id, favorite) {
  const record = findHistory(id)
  if (!record) throw Object.assign(new Error('历史记录不存在'), { status: 404 })
  appendHistory({ id, favorite: favorite === true })
  return findHistory(id)
}

function moveFileToTrash(src, destDir) {
  if (!existsSync(src) || !isInside(outputsRoot(), src)) return ''
  mkdirSync(destDir, { recursive: true })
  let dest = path.join(destDir, path.basename(src))
  if (existsSync(dest)) dest = path.join(destDir, `${Date.now()}-${path.basename(src)}`)
  try {
    renameSync(src, dest)
  } catch (e) {
    if (e && ['EXDEV', 'EPERM', 'EACCES'].includes(e.code)) {
      copyFileSync(src, dest)
      unlinkSync(src)
    } else {
      throw e
    }
  }
  return dest
}

/** 软删除一条历史：图片移入 studio/.trash/history/<id>-<ts>/，JSONL 写入墓碑。 */
export function deleteHistory(id) {
  const record = findHistory(id)
  if (!record) throw Object.assign(new Error('历史记录不存在'), { status: 404 })
  const safe = String(id).replace(/[^A-Za-z0-9_-]/g, '_')
  const trash = path.join(studioRoot(), '.trash', 'history', `${safe}-${Date.now()}`)
  const moved = []
  for (const rel of Array.isArray(record.files) ? record.files : []) {
    const abs = outputAbs(rel)
    if (!abs) continue
    const dest = moveFileToTrash(abs, trash)
    if (dest) moved.push(dest)
  }
  appendHistory({ id, deleted: true, deletedAt: new Date().toISOString() })
  return { ok: true, id, trash, files: moved }
}

/** 把 JSONL 压缩为每个有效记录一行；旧记录（墓碑/历史 patch）会被清理。 */
export function compactHistory() {
  ensureCache()
  const before = CACHE.rawRows
  const rows = [...CACHE.map.values()].sort((a, b) => {
    const left = String(a.createdAt || a.updatedAt || '')
    const right = String(b.createdAt || b.updatedAt || '')
    return left.localeCompare(right)
  })
  ensureDirs()
  const file = historyPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const body = rows.map((row) => JSON.stringify(row)).join('\n')
  writeFileSync(tmp, body ? `${body}\n` : '', 'utf8')
  renameSync(tmp, file)
  CACHE.map = new Map(rows.map((row) => [row.id, row]))
  CACHE.hay = new Map(rows.map((row) => [row.id, searchTextOf(row)]))
  CACHE.list = null
  CACHE.rawRows = rows.length
  CACHE.loaded = true
  CACHE.sig = fileSignature()
  return { before, after: rows.length }
}

export function invalidateHistoryCache() {
  CACHE.loaded = false
  CACHE.sig = ''
  CACHE.map = new Map()
  CACHE.hay = new Map()
  CACHE.list = null
  CACHE.rawRows = 0
}

/** 导出当前有效历史记录快照（用于完整备份）。 */
export function exportHistoryRecords() {
  return sortedList().map((record) => ({ ...record }))
}

/** 批量导入历史记录；已存在的 id 跳过，避免覆盖当前状态。 */
export function importHistoryRecords(records) {
  ensureCache()
  const existing = new Set(CACHE.map.keys())
  const rows = []
  for (const raw of Array.isArray(records) ? records : []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    if (typeof raw.id !== 'string' || raw.id === '' || existing.has(raw.id)) continue
    const record = { ...raw }
    CACHE.map.set(record.id, record)
    CACHE.hay.set(record.id, searchTextOf(record))
    existing.add(record.id)
    rows.push(JSON.stringify(record))
  }
  if (rows.length === 0) return { imported: 0 }
  ensureDirs()
  appendFileSync(historyPath(), `${rows.join('\n')}\n`, 'utf8')
  CACHE.list = null
  CACHE.rawRows += rows.length
  CACHE.sig = fileSignature()
  return { imported: rows.length }
}

/**
 * 按时间清理历史记录（显式调用；默认保留收藏与运行中记录）。
 * purge=true 时直接删除输出的图片并写墓碑（立即释放磁盘）；purge=false 沿用 deleteHistory 移入 .trash/history。
 */
export function pruneHistory({ before, keepFavorites = true, purge = true, protectedIds = [] } = {}) {
  const cutoff = Number(before)
  if (!Number.isFinite(cutoff)) throw Object.assign(new Error('pruneHistory 需要有效的 before 时间戳'), { status: 400 })
  const protect = protectedIds instanceof Set ? protectedIds : new Set(Array.isArray(protectedIds) ? protectedIds.filter(Boolean) : [])
  const list = [...sortedList()]
  let pruned = 0
  let skippedFavorites = 0
  let skippedRunning = 0
  let skippedProtected = 0
  let filesMoved = 0
  let filesRemoved = 0
  let freedBytes = 0
  for (const record of list) {
    if (!record || !record.id) continue
    if (protect.has(record.id)) { skippedProtected++; continue }
    if (keepFavorites && record.favorite === true) { skippedFavorites++; continue }
    if (record.status === 'running') { skippedRunning++; continue }
    const stamp = Date.parse(record.createdAt || record.updatedAt || '')
    if (!Number.isFinite(stamp) || stamp >= cutoff) continue
    if (purge) {
      for (const rel of Array.isArray(record.files) ? record.files : []) {
        const abs = outputAbs(rel)
        if (!abs || !existsSync(abs)) continue
        try {
          const st = statSync(abs)
          rmSync(abs, { force: true })
          filesRemoved++
          freedBytes += st.size
        } catch { /* 单个文件删除失败不阻塞其他记录 */ }
      }
      appendHistory({ id: record.id, deleted: true, deletedAt: new Date().toISOString() })
      pruned++
    } else {
      const result = deleteHistory(record.id)
      pruned++
      filesMoved += Array.isArray(result.files) ? result.files.length : 0
    }
  }
  return { pruned, skippedFavorites, skippedRunning, skippedProtected, filesMoved, filesRemoved, freedBytes }
}

/** 插件重启后回收已失效的 running 记录，避免界面永久停在“生成中”。 */
export function recoverRunningHistory(reason = '插件重启或任务已中断') {
  ensureCache()
  const running = [...CACHE.map.values()].filter((record) => record && record.status === 'running')
  for (const record of running) {
    appendHistory({ id: record.id, status: 'failed', error: reason, finishedAt: new Date().toISOString() })
  }
  return { recovered: running.length }
}

/** 测试/诊断用：当前 JSONL 行数与有效记录数。 */
export function historyIndexInfo() {
  const cache = ensureCache()
  return { rawRows: cache.rawRows, entries: cache.map.size }
}
