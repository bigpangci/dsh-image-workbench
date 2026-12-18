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
  cache.sig = fileSignature()
  cache.loaded = true
}

function ensureCache() {
  if (!cache.loaded || cache.sig !== fileSignature()) load()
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
    saveTask({
      ...task,
      status: 'failed',
      stage: '已中断',
      error: reason,
      finishedAt: now,
      elapsedMs: Math.max(0, now - Number(task.createdAt || now)),
    })
    recovered++
  }
  return { recovered }
}

export function __clearTaskCacheForTest() {
  cache.loaded = false
  cache.sig = ''
  cache.map = new Map()
  cache.rawRows = 0
}
