/**
 * 存储占用统计与回收站/临时文件清理。
 *
 * 清理范围固定为已知目录：
 *   - workbench/tmp 下超过 24 小时的临时参考图
 *   - studio/.trash/library、studio/.trash/history、workbench/.trash/roles 下的回收站条目
 * 不会触碰素材库、角色库、生成目录中的正式文件。
 */
import { existsSync, lstatSync, readdirSync, rmSync } from 'node:fs'
import { lstat, readdir } from 'node:fs/promises'
import path from 'node:path'

import { pruneHistory } from './history.js'
import { listProjects } from './projects.js'
import { storageInfo } from './paths.js'
import { pruneTasks } from './tasks.js'

const DAY_MS = 24 * 60 * 60 * 1000

function measurePathSync(target) {
  let st
  try { st = lstatSync(target) } catch { return { files: 0, bytes: 0 } }
  if (st.isFile()) return { files: 1, bytes: st.size }
  if (!st.isDirectory()) return { files: 0, bytes: 0 }
  let files = 0
  let bytes = 0
  let names = []
  try { names = readdirSync(target, { withFileTypes: true }) } catch { return { files: 0, bytes: 0 } }
  for (const d of names) {
    const sub = measurePathSync(path.join(target, d.name))
    files += sub.files
    bytes += sub.bytes
  }
  return { files, bytes }
}

async function measurePath(target) {
  let st
  try { st = await lstat(target) } catch { return { files: 0, bytes: 0 } }
  if (st.isFile()) return { files: 1, bytes: st.size }
  if (!st.isDirectory()) return { files: 0, bytes: 0 }
  let names = []
  try { names = await readdir(target, { withFileTypes: true }) } catch { return { files: 0, bytes: 0 } }
  let files = 0
  let bytes = 0
  for (const d of names) {
    const sub = await measurePath(path.join(target, d.name))
    files += sub.files
    bytes += sub.bytes
  }
  return { files, bytes }
}

async function measureDir(dir) {
  const stats = await measurePath(dir)
  return { path: dir, files: stats.files, bytes: stats.bytes }
}

function trashDirs() {
  const info = storageInfo()
  return {
    library: path.join(info.root, '.trash', 'library'),
    history: path.join(info.root, '.trash', 'history'),
    roles: path.join(info.workbenchRoot, '.trash', 'roles'),
  }
}

export async function storageStats() {
  const info = storageInfo()
  const trash = trashDirs()
  const [library, outputs, workbench, roles, tmp, trashLibrary, trashHistory, trashRoles] = await Promise.all([
    measureDir(info.libraryRoot),
    measureDir(info.outputsRoot),
    measureDir(info.workbenchRoot),
    measureDir(path.join(info.workbenchRoot, 'roles')),
    measureDir(path.join(info.workbenchRoot, 'tmp')),
    measureDir(trash.library),
    measureDir(trash.history),
    measureDir(trash.roles),
  ])
  return {
    paths: {
      root: info.root,
      libraryRoot: info.libraryRoot,
      outputsRoot: info.outputsRoot,
      workbenchRoot: info.workbenchRoot,
      tmpRoot: path.join(info.workbenchRoot, 'tmp'),
    },
    library,
    outputs,
    workbench,
    roles,
    tmp,
    trash: { library: trashLibrary, history: trashHistory, roles: trashRoles },
    totalBytes: library.bytes + outputs.bytes + workbench.bytes + trashLibrary.bytes + trashHistory.bytes,
  }
}

function removeOldEntries(dir, { all = false, cutoff = 0, filesOnly = false, nested = 0 } = {}) {
  const result = { removedEntries: 0, removedFiles: 0, freedBytes: 0 }
  if (!existsSync(dir)) return result
  let names = []
  try { names = readdirSync(dir, { withFileTypes: true }) } catch { return result }
  for (const d of names) {
    const full = path.join(dir, d.name)
    if (filesOnly && !d.isFile()) continue
    if (nested > 0 && d.isDirectory()) {
      // 素材回收站按类别分一层目录（.trash/library/<category>/<条目>），逐条判断时间。
      const sub = removeOldEntries(full, { all, cutoff, filesOnly, nested: nested - 1 })
      result.removedEntries += sub.removedEntries
      result.removedFiles += sub.removedFiles
      result.freedBytes += sub.freedBytes
      try {
        if (readdirSync(full).length === 0) rmSync(full, { recursive: false, force: true })
      } catch { /* ignore */ }
      continue
    }
    let st
    try { st = lstatSync(full) } catch { continue }
    if (!all && cutoff && st.mtimeMs >= cutoff) continue
    const size = measurePathSync(full)
    try {
      rmSync(full, { recursive: true, force: true })
      result.removedEntries++
      result.removedFiles += size.files
      result.freedBytes += size.bytes
    } catch { /* 单个条目清理失败不影响其他条目 */ }
  }
  return result
}

/**
 * 清理临时参考图、回收站，以及可选的旧历史 / 任务记录。
 * mode='expired'：只清理超过 maxAgeDays 的回收站条目和超过 24 小时的临时文件；
 * mode='all'：清空全部回收站条目（临时文件仍只清理超过 24 小时的文件，避免误删正在使用的参考图）。
 * historyDays / tasksDays 默认不启用，必须显式传入正数才会删除旧记录。
 */
export function cleanupMaintenance(input = {}) {
  const mode = input.mode === 'all' ? 'all' : 'expired'
  const daysInput = Number(input.days)
  const maxAgeDays = Number.isFinite(daysInput) && daysInput > 0 ? Math.min(3650, daysInput) : 30
  const now = Date.now()
  const trashCutoff = now - maxAgeDays * DAY_MS
  const tempCutoff = now - DAY_MS
  const info = storageInfo()
  const trash = trashDirs()
  const tmpDir = path.join(info.workbenchRoot, 'tmp')

  const details = {
    tmp: removeOldEntries(tmpDir, { all: false, cutoff: tempCutoff, filesOnly: true }),
    library: removeOldEntries(trash.library, { all: mode === 'all', cutoff: trashCutoff, nested: 1 }),
    roles: removeOldEntries(trash.roles, { all: mode === 'all', cutoff: trashCutoff }),
    history: removeOldEntries(trash.history, { all: mode === 'all', cutoff: trashCutoff }),
  }
  const historyDays = Number(input.historyDays)
  const tasksDays = Number(input.tasksDays)
  const retention = {}
  let historyPurgedBytes = 0
  if (Number.isFinite(historyDays) && historyDays > 0) {
    const protectedIds = new Set()
    for (const project of listProjects()) {
      for (const shot of Array.isArray(project.shots) ? project.shots : []) {
        if (shot && shot.finalHistoryId) protectedIds.add(shot.finalHistoryId)
      }
    }
    retention.history = pruneHistory({
      before: now - Math.min(3650, historyDays) * DAY_MS,
      keepFavorites: input.historyKeepFavorites !== false,
      purge: input.historyPurge !== false,
      protectedIds,
    })
    historyPurgedBytes = Number(retention.history.freedBytes) || 0
  }
  if (Number.isFinite(tasksDays) && tasksDays > 0) {
    retention.tasks = pruneTasks({ before: now - Math.min(3650, tasksDays) * DAY_MS })
  }
  const totals = Object.values(details).reduce((acc, item) => ({
    removedEntries: acc.removedEntries + item.removedEntries,
    removedFiles: acc.removedFiles + item.removedFiles,
    freedBytes: acc.freedBytes + item.freedBytes,
  }), { removedEntries: 0, removedFiles: 0, freedBytes: 0 })
  return { ok: true, mode, maxAgeDays, ...totals, freedBytes: totals.freedBytes + historyPurgedBytes, details, retention }
}
