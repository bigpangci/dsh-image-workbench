/**
 * 本插件的生成历史：<DSH_HOME>/image-studio/workbench/history.jsonl
 * 每行是一个 patch，读取时按 id 合并取最后状态。
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { ensureDirs, historyPath, outputsRoot, isInside } from './paths.js'

export function appendHistory(patch) {
  ensureDirs()
  const row = { ...patch, updatedAt: new Date().toISOString() }
  appendFileSync(historyPath(), `${JSON.stringify(row)}\n`, 'utf8')
}

export function readHistory(limit = 100) {
  const file = historyPath()
  if (!existsSync(file)) return []
  let lines = []
  try { lines = readFileSync(file, 'utf8').split(/\r?\n/) } catch { return [] }
  const byId = new Map()
  for (const line of lines) {
    if (!line.trim()) continue
    try {
      const row = JSON.parse(line)
      if (!row || typeof row.id !== 'string') continue
      byId.set(row.id, { ...(byId.get(row.id) || {}), ...row })
    } catch { /* 忽略坏行 */ }
  }
  return [...byId.values()]
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
    .slice(0, Math.max(1, limit))
}

export function findHistory(id) {
  if (typeof id !== 'string' || id === '') return null
  return readHistory(1000).find((r) => r.id === id) || null
}

/** 结果图相对 outputs/ 的路径 → 绝对路径；越界返回 null。 */
export function outputAbs(rel) {
  if (typeof rel !== 'string' || rel === '') return null
  const abs = path.resolve(outputsRoot(), ...rel.split('/'))
  if (!isInside(outputsRoot(), abs)) return null
  return abs
}
