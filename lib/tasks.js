/**
 * 后台任务持久记录：<workbenchRoot>/tasks.jsonl
 *
 * 每行是一次任务快照 patch，按 id 合并成完整任务；只保留最近 MAX_TASKS 条。
 * 任务中心通过 engine.listJobs 合并「当前进程任务 + 历史任务」，
 * 插件重启后仍可查看已完成任务及其提示词、输出关联与错误信息。
 */
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { ensureDirs, workbenchRoot } from './paths.js'

const MAX_TASKS = 200
const MAX_ROWS_FACTOR = 2
const cache = {
  loaded: false,
  path: '',
  sig: '',
  map: new Map(),
  rawRows: 0,
}

function logPath() {
  return path.join(workbenchRoot(), 'tasks.jsonl')
}

function fileSignature() {
  try {
    const st = statSync(logPath())
    return `${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return 'missing'
  }
}

function load() {
  const map = new Map()
  let rawRows = 0
  const file = logPath()
  if (existsSync(file)) {
    let lines = []
    try { lines = readFileSync(file, 'utf8').split(/\r?\n/) } catch { lines = [] }
    for (const line of lines) {
      if (!line.trim()) continue
      rawRows++
      try {
        const row = JSON.parse(line)
        if (!row || typeof row.id !== 'string' || row.id === '') continue
        map.set(row.id, { ...(map.get(row.id) || {}), ...row })
      } catch { /* 忽略损坏行 */ }
    }
  }
  cache.map = map
  cache.rawRows = rawRows
  cache.path = logPath()
  cache.sig = fileSignature()
  cache.loaded = true
}

function ensureCache() {
  const currentPath = logPath()
  if (!cache.loaded || cache.path !== currentPath || cache.sig !== fileSignature()) load()
  return cache
}

function compact() {
  const recent = [...cache.map.values()]
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, MAX_TASKS)
  const file = logPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const lines = recent.map((task) => JSON.stringify(task)).join('\n')
  writeFileSync(tmp, lines ? `${lines}\n` : '', 'utf8')
  renameSync(tmp, file)
  cache.map = new Map(recent.map((task) => [task.id, task]))
  cache.rawRows = recent.length
  cache.path = file
  cache.sig = fileSignature()
}

/** 保存/更新一条任务快照（按 id 追加 patch）。 */
export function saveTask(task) {
  if (!task || typeof task.id !== 'string' || task.id === '') return null
  ensureDirs()
  ensureCache()
  const row = { ...task, id: task.id, updatedAt: new Date().toISOString() }
  mkdirSync(workbenchRoot(), { recursive: true })
  appendFileSync(logPath(), `${JSON.stringify(row)}\n`, 'utf8')
  cache.map.set(row.id, { ...(cache.map.get(row.id) || {}), ...row })
  cache.rawRows++
  cache.sig = fileSignature()
  if (cache.rawRows > MAX_TASKS * MAX_ROWS_FACTOR) compact()
  return cache.map.get(row.id)
}

/** 按 createdAt 倒序返回持久任务。 */
export function listTasks(limit = 50) {
  ensureCache()
  const safeLimit = Math.max(1, Math.min(500, Math.round(Number(limit) || 50)))
  return [...cache.map.values()]
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, safeLimit)
}

export function getTask(id) {
  const key = typeof id === 'string' ? id : ''
  if (!key) return null
  ensureCache()
  return cache.map.get(key) || null
}

/** 启动时把上次进程遗留的 running 任务标记为失败，避免任务中心出现永远运行中的记录。 */
export function recoverInterruptedTasks(reason = '插件重启或进程退出，任务已中断') {
  ensureCache()
  const now = Date.now()
  let recovered = 0
  for (const task of [...cache.map.values()]) {
    if (task.status !== 'running') continue
    // 中断时仍未结束的条目按「已取消」结算，让 completed/failed/cancelled 与 items 保持一致。
    const items = Array.isArray(task.items)
      ? task.items.map((it) => (it && (it.status === 'done' || it.status === 'failed' || it.status === 'cancelled')
        ? it
        : { ...it, status: 'cancelled', error: it && it.error ? it.error : reason }))
      : []
    const completed = items.filter((it) => it.status === 'done').length
    const failed = items.filter((it) => it.status === 'failed').length
    const cancelled = items.filter((it) => it.status === 'cancelled').length
    saveTask({
      ...task,
      status: 'failed',
      stage: '已中断',
      error: reason,
      items,
      completed,
      failed,
      cancelled,
      finishedAt: now,
      elapsedMs: Math.max(0, now - Number(task.createdAt || now)),
    })
    recovered++
  }
  return { recovered }
}

/** 导出当前合并后的任务快照（供完整备份使用）。 */
export function exportTaskRecords(limit = 500) {
  return listTasks(limit)
}

/** 导入备份中的任务快照：按 id 合并，已有且更新的任务不被旧备份覆盖。 */
export function importTaskRecords(records = []) {
  if (!Array.isArray(records)) return { imported: 0 }
  ensureCache()
  let imported = 0
  for (const raw of records) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || raw.id === '') continue
    const existing = cache.map.get(raw.id)
    const incomingAt = String(raw.updatedAt || '')
    const existingAt = String(existing?.updatedAt || '')
    if (existing && (!incomingAt || existingAt > incomingAt)) continue
    saveTask(raw)
    imported++
  }
  return { imported }
}

/** 清除所有已完成/失败/取消的持久任务，运行中的任务保留。 */
export function clearFinishedTasks() {
  ensureCache()
  const keep = []
  let cleared = 0
  for (const task of cache.map.values()) {
    if (task && task.status === 'running') keep.push(task)
    else cleared++
  }
  if (cleared > 0) {
    ensureDirs()
    mkdirSync(workbenchRoot(), { recursive: true })
    const file = logPath()
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
    const body = keep.map((task) => JSON.stringify(task)).join('\n')
    writeFileSync(tmp, body ? `${body}\n` : '', 'utf8')
    renameSync(tmp, file)
    cache.map = new Map(keep.map((task) => [task.id, task]))
    cache.rawRows = keep.length
    cache.path = file
    cache.sig = fileSignature()
  }
  return { cleared, remaining: cache.map.size }
}

/** 显式按创建时间清理任务记录；运行中任务与缺少时间戳的记录保留。 */
export function pruneTasks({ before } = {}) {
  const cutoff = Number(before)
  if (!Number.isFinite(cutoff)) throw Object.assign(new Error('pruneTasks 需要有效的 before 时间戳'), { status: 400 })
  ensureCache()
  const keep = []
  let pruned = 0
  let skippedRunning = 0
  for (const task of cache.map.values()) {
    if (task && task.status === 'running') { skippedRunning++; keep.push(task); continue }
    const raw = task && (task.createdAt ?? task.updatedAt)
    const stamp = typeof raw === 'number' ? raw : Date.parse(String(raw || ''))
    if (Number.isFinite(stamp) && stamp < cutoff) pruned++
    else keep.push(task)
  }
  if (pruned > 0) {
    ensureDirs()
    mkdirSync(workbenchRoot(), { recursive: true })
    const file = logPath()
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
    const body = keep.map((task) => JSON.stringify(task)).join('\n')
    writeFileSync(tmp, body ? `${body}\n` : '', 'utf8')
    renameSync(tmp, file)
    cache.map = new Map(keep.map((task) => [task.id, task]))
    cache.rawRows = keep.length
    cache.path = file
    cache.sig = fileSignature()
  }
  return { pruned, remaining: cache.map.size, skippedRunning }
}

export function __clearTaskCacheForTest() {
  cache.loaded = false
  cache.path = ''
  cache.sig = ''
  cache.map = new Map()
  cache.rawRows = 0
}
