/**
 * 存储占用统计与回收站/临时文件清理。
 *
 * 清理范围固定为已知目录：
 *   - workbench/tmp 下超过 24 小时的临时参考图
 *   - studio/.trash/library、studio/.trash/history、workbench/.trash/roles 下的回收站条目
 * 不会触碰素材库、角色库、生成目录中的正式文件。
 */
import { existsSync, lstatSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'

import { storageInfo } from './paths.js'

const DAY_MS = 24 * 60 * 60 * 1000

function measurePath(target) {
  let st
  try { st = lstatSync(target) } catch { return { files: 0, bytes: 0 } }
  if (st.isFile()) return { files: 1, bytes: st.size }
  if (!st.isDirectory()) return { files: 0, bytes: 0 }
  let files = 0
  let bytes = 0
  let names = []
  try { names = readdirSync(target, { withFileTypes: true }) } catch { return { files: 0, bytes: 0 } }
  for (const d of names) {
    const sub = measurePath(path.join(target, d.name))
    files += sub.files
    bytes += sub.bytes
  }
  return { files, bytes }
}

function measureDir(dir) {
  const stats = measurePath(dir)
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

export function storageStats() {
  const info = storageInfo()
  const trash = trashDirs()
  const library = measureDir(info.libraryRoot)
  const outputs = measureDir(info.outputsRoot)
  const workbench = measureDir(info.workbenchRoot)
  const roles = measureDir(path.join(info.workbenchRoot, 'roles'))
  const tmp = measureDir(path.join(info.workbenchRoot, 'tmp'))
  const trashLibrary = measureDir(trash.library)
  const trashHistory = measureDir(trash.history)
  const trashRoles = measureDir(trash.roles)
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
    const size = measurePath(full)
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
 * 清理临时参考图与回收站。
 * mode='expired'：只清理超过 maxAgeDays 的回收站条目和超过 24 小时的临时文件；
 * mode='all'：清空全部回收站条目（临时文件仍只清理超过 24 小时的文件，避免误删正在使用的参考图）。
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
  const totals = Object.values(details).reduce((acc, item) => ({
    removedEntries: acc.removedEntries + item.removedEntries,
    removedFiles: acc.removedFiles + item.removedFiles,
    freedBytes: acc.freedBytes + item.freedBytes,
  }), { removedEntries: 0, removedFiles: 0, freedBytes: 0 })
  return { ok: true, mode, maxAgeDays, ...totals, details }
}
