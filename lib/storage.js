/**
 * 存储位置设置与迁移。
 *
 * 指针文件固定在 <DSH_HOME>/image-workbench-storage.json，不随数据目录移动，
 * 避免「配置保存在要移动的目录里」的循环依赖。
 *
 * 迁移采用 copy → verify → switch pointer → delete old 的事务式流程：
 * 全部目标先复制到临时目录并逐文件校验，全部成功后才切换指针；任何一步失败都不会破坏原数据。
 */
import {
  copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, statSync, statfsSync,
} from 'node:fs'
import path from 'node:path'

import { loadConfig } from './config.js'
import { invalidateLibrary } from './library.js'
import {
  clearStorageCache, ensureDirs, isInside, storageInfo, writeStoragePointer,
} from './paths.js'

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function samePath(a, b) {
  const left = path.resolve(a)
  const right = path.resolve(b)
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

function absoluteInput(value, label) {
  if (typeof value !== 'string' || value.trim() === '') return ''
  const raw = value.trim()
  if (!path.isAbsolute(raw)) throw fail(`${label}必须是绝对路径：${raw}`)
  return path.resolve(raw)
}

function assertNotFileSystemRoot(target, label) {
  if (path.resolve(target) === path.resolve(path.parse(target).root)) {
    throw fail(`${label}不能直接使用磁盘根目录：${target}`)
  }
}

function assertDirectoryOrMissing(target, label) {
  if (!existsSync(target)) return
  let st
  try { st = statSync(target) } catch (e) { throw fail(`无法读取${label}：${target}（${e.message}）`) }
  if (!st.isDirectory()) throw fail(`${label}已存在且不是目录：${target}`)
}

/** 递归比较源目录与复制目标目录的相对路径、类型和文件大小。 */
function treeMap(root) {
  const out = new Map()
  function walk(dir, rel) {
    let names = []
    try { names = readdirSync(dir, { withFileTypes: true }) } catch (e) {
      throw fail(`无法读取迁移目录：${dir}（${e.message}）`, 500)
    }
    for (const d of names) {
      const full = path.join(dir, d.name)
      const childRel = rel ? `${rel}/${d.name}` : d.name
      if (d.isDirectory()) {
        out.set(childRel, 'dir')
        walk(full, childRel)
      } else if (d.isFile()) {
        let st
        try { st = lstatSync(full) } catch (e) { throw fail(`无法读取迁移文件：${full}（${e.message}）`, 500) }
        out.set(childRel, `file:${st.size}`)
      } else if (d.isSymbolicLink()) {
        out.set(childRel, 'link')
      }
    }
  }
  walk(root, '')
  return out
}

function verifyCopiedTree(src, dst) {
  const left = treeMap(src)
  const right = treeMap(dst)
  if (left.size !== right.size) {
    throw fail(`迁移校验失败：${src} → ${dst} 文件数量不一致（${left.size} / ${right.size}）`, 500)
  }
  for (const [key, kind] of left.entries()) {
    if (right.get(key) !== kind) {
      throw fail(`迁移校验失败：${src} → ${dst} 条目不一致（${key}）`, 500)
    }
  }
  return true
}

function legacyCustomLibraryDirs(root) {
  const file = path.join(root, 'config.json')
  if (!existsSync(file)) return []
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    const dirs = raw && typeof raw.dirs === 'object' && raw.dirs ? raw.dirs : {}
    return Object.entries(dirs)
      .filter(([, value]) => typeof value === 'string' && value.trim() !== '')
      .map(([category, value]) => ({ category, dir: path.resolve(value.trim()) }))
  } catch {
    return []
  }
}

function treeBytes(root) {
  let bytes = 0
  function walk(dir) {
    let names = []
    try { names = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const d of names) {
      const full = path.join(dir, d.name)
      if (d.isDirectory()) walk(full)
      else if (d.isFile()) {
        try { bytes += statSync(full).size } catch { /* ignore */ }
      }
    }
  }
  walk(root)
  return bytes
}

function existingAncestor(target) {
  let cur = path.resolve(target)
  for (;;) {
    if (existsSync(cur)) return cur
    const parent = path.dirname(cur)
    if (parent === cur) return cur
    cur = parent
  }
}

function checkFreeSpace(src, dst, label) {
  if (typeof statfsSync !== 'function') return
  try {
    const bytes = treeBytes(src)
    const ancestor = existingAncestor(path.dirname(dst))
    const stats = statfsSync(ancestor)
    const free = Number(stats.bavail) * Number(stats.bsize)
    if (Number.isFinite(free) && bytes > free) {
      throw fail(`${label}目标所在磁盘空间不足：需要约 ${bytes} 字节，可用约 ${free} 字节（${dst}）`, 507)
    }
  } catch (e) {
    if (e && typeof e.status === 'number') throw e
    // 某些文件系统不支持 statfs：继续执行，复制失败时仍会完整回滚。
  }
}

function stageCopy(move) {
  const parent = path.dirname(move.dst)
  mkdirSync(parent, { recursive: true })
  const staging = `${move.dst}.iwb-migrate-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  try {
    cpSync(move.src, staging, { recursive: true, errorOnExist: true, force: false })
    verifyCopiedTree(move.src, staging)
    move.staging = staging
  } catch (e) {
    try { rmSync(staging, { recursive: true, force: true }) } catch { /* ignore */ }
    if (e && typeof e.status === 'number') throw e
    throw fail(`复制迁移数据失败（${move.label}）：${e.message}`, 500)
  }
}

function moveStagingIntoPlace(move) {
  if (existsSync(move.dst)) {
    // 迁移前校验允许“已存在的空目录”；rename 不能覆盖目录，必须先用 rmdir 移除空目录。
    if (!statSync(move.dst).isDirectory()) throw fail(`${move.label}目标已存在且不是目录：${move.dst}`)
    if (readdirSync(move.dst).length > 0) throw fail(`${move.label}目标目录不为空：${move.dst}`)
    rmdirSync(move.dst)
    move.dstRemoved = true
  }
  try {
    renameSync(move.staging, move.dst)
  } catch (e) {
    if (e && (e.code === 'EXDEV' || e.code === 'EPERM' || e.code === 'EACCES')) {
      cpSync(move.staging, move.dst, { recursive: true, errorOnExist: true, force: false })
      verifyCopiedTree(move.src, move.dst)
      rmSync(move.staging, { recursive: true, force: true })
    } else {
      throw e
    }
  }
  move.staging = ''
  move.committed = true
}

function rollbackMoves(moves) {
  for (const move of moves) {
    if (move.committed) {
      try { rmSync(move.dst, { recursive: true, force: true }) } catch { /* ignore */ }
      if (move.hadDst) {
        try { mkdirSync(move.dst, { recursive: true }) } catch { /* ignore */ }
      }
      move.committed = false
    } else if (move.dstRemoved && move.hadDst && !existsSync(move.dst)) {
      try { mkdirSync(move.dst, { recursive: true }) } catch { /* ignore */ }
    }
    if (move.staging && existsSync(move.staging)) {
      try { rmSync(move.staging, { recursive: true, force: true }) } catch { /* ignore */ }
      move.staging = ''
    }
  }
}

/** 应用新的存储位置；可选迁移当前数据。返回新的 storageInfo 与迁移记录。 */
export function updateStorageSettings(input = {}) {
  const current = storageInfo()
  if (!current.controllable) {
    if (current.source === 'env') {
      throw fail(`当前存储位置由环境变量 ${current.envName} 控制，请先移除该环境变量后重试`, 409)
    }
    throw fail('当前处于测试模式，无法修改存储位置', 409)
  }

  const has = (key) => Object.prototype.hasOwnProperty.call(input, key)
  const hasRoot = has('root')
  const hasLibrary = has('libraryDir')
  const hasOutputs = has('outputsDir')

  const rootInput = hasRoot ? absoluteInput(input.root, '数据根目录') : current.root
  const newRoot = rootInput || current.defaultRoot
  if (!newRoot) throw fail('数据根目录不能为空')
  assertNotFileSystemRoot(newRoot, '数据根目录')

  const libraryInput = hasLibrary ? absoluteInput(input.libraryDir, '本地素材库目录') : ''
  const outputsInput = hasOutputs ? absoluteInput(input.outputsDir, '生成图片目录') : ''
  const newLibrary = hasLibrary
    ? (libraryInput || path.join(newRoot, 'library'))
    : (current.overrides.libraryDir || path.join(newRoot, 'library'))
  const newOutputs = hasOutputs
    ? (outputsInput || path.join(newRoot, 'outputs'))
    : (current.overrides.outputsDir || path.join(newRoot, 'outputs'))
  const newWorkbench = path.join(newRoot, 'workbench')

  assertNotFileSystemRoot(newLibrary, '本地素材库目录')
  assertNotFileSystemRoot(newOutputs, '生成图片目录')
  assertDirectoryOrMissing(newRoot, '数据根目录')
  assertDirectoryOrMissing(newLibrary, '本地素材库目录')
  assertDirectoryOrMissing(newOutputs, '生成图片目录')
  assertDirectoryOrMissing(newWorkbench, '工作台数据目录')

  if (samePath(newLibrary, newOutputs)) throw fail('本地素材库目录和生成图片目录不能相同')
  if (samePath(newLibrary, newRoot)) throw fail('本地素材库目录不能与数据根目录相同')
  if (samePath(newOutputs, newRoot)) throw fail('生成图片目录不能与数据根目录相同')
  if (samePath(newLibrary, newWorkbench) || samePath(newOutputs, newWorkbench)) {
    throw fail('素材库 / 生成图片目录不能与工作台数据目录相同')
  }

  const migrate = input.migrate !== false
  const old = {
    root: current.root,
    library: current.libraryRoot,
    outputs: current.outputsRoot,
    workbench: current.workbenchRoot,
    trash: path.join(current.root, '.trash', 'library'),
    historyTrash: path.join(current.root, '.trash', 'history'),
  }
  const newTrash = path.join(newRoot, '.trash', 'library')
  const newHistoryTrash = path.join(newRoot, '.trash', 'history')
  const candidates = [
    { key: 'workbench', label: '工作台数据', src: old.workbench, dst: newWorkbench },
    { key: 'library', label: '本地素材库', src: old.library, dst: newLibrary },
    { key: 'outputs', label: '生成图片目录', src: old.outputs, dst: newOutputs },
    { key: 'libraryTrash', label: '素材回收站', src: old.trash, dst: newTrash },
    { key: 'historyTrash', label: '历史回收站', src: old.historyTrash, dst: newHistoryTrash },
  ]
  const moves = candidates.filter((m) => !samePath(m.src, m.dst))

  for (const move of moves) {
    if (isInside(move.src, move.dst)) {
      throw fail(`${move.label}目标目录不能位于源目录内：${move.dst}`)
    }
    if (isInside(move.dst, move.src)) {
      throw fail(`${move.label}源目录不能位于目标目录内：${move.src}`)
    }
  }
  // 任一待迁移源的路径都不能与另一项的新目标路径重叠，否则提交后的清理会删掉刚迁入的数据。
  for (const move of moves) {
    for (const other of moves) {
      if (move === other) continue
      if (samePath(move.src, other.dst) || isInside(move.src, other.dst) || isInside(other.dst, move.src)) {
        throw fail(`迁移目录存在交叉复用：${move.label}源目录（${move.src}）与${other.label}目标目录（${other.dst}）重叠`)
      }
    }
  }

  if (migrate) {
    // 先整体校验，避免迁移到一半才发现目标不可用。
    const targets = new Set()
    for (const move of moves) {
      const targetKey = process.platform === 'win32' ? path.resolve(move.dst).toLowerCase() : path.resolve(move.dst)
      if (targets.has(targetKey)) throw fail(`多个数据目录指向了同一目标：${move.dst}`)
      targets.add(targetKey)
      if (!existsSync(move.src)) continue
      assertDirectoryOrMissing(move.dst, `${move.label}目标`)
      if (existsSync(move.dst) && readdirSync(move.dst).length > 0) {
        throw fail(`${move.label}目标目录不为空：${move.dst}；请清空目标目录，或取消勾选“迁移现有数据”后重试`)
      }
      checkFreeSpace(move.src, move.dst, move.label)
    }
  }

  const stagedMoves = []
  const migrated = []
  const warnings = []

  if (migrate) {
    try {
      for (const move of moves) {
        if (!existsSync(move.src)) continue
        const item = { ...move, hadDst: existsSync(move.dst), dstRemoved: false, staging: '', committed: false }
        stageCopy(item)
        stagedMoves.push(item)
      }
    } catch (e) {
      rollbackMoves(stagedMoves)
      throw e
    }
    try {
      for (const item of stagedMoves) {
        moveStagingIntoPlace(item)
        migrated.push(`${item.label}: ${item.src} → ${item.dst}`)
      }
    } catch (e) {
      rollbackMoves(stagedMoves)
      throw fail(`切换迁移目录失败：${e.message}`, 500)
    }
  }

  // 未迁移时，至少把 Provider 配置复制到新工作台目录，避免模型设置 / Key 丢失。
  try {
    mkdirSync(newWorkbench, { recursive: true })
    const oldProviderConfig = path.join(old.workbench, 'config.json')
    const newProviderConfig = path.join(newWorkbench, 'config.json')
    if (!existsSync(newProviderConfig) && existsSync(oldProviderConfig)) {
      copyFileSync(oldProviderConfig, newProviderConfig)
    }
    if (!samePath(old.root, newRoot)) {
      const oldLegacyConfig = path.join(old.root, 'config.json')
      const newLegacyConfig = path.join(newRoot, 'config.json')
      if (existsSync(oldLegacyConfig) && !existsSync(newLegacyConfig)) {
        mkdirSync(newRoot, { recursive: true })
        copyFileSync(oldLegacyConfig, newLegacyConfig)
      }
    }
  } catch (e) {
    if (migrate) rollbackMoves(stagedMoves)
    throw fail(`保存存储位置失败（复制配置）：${e.message}`)
  }

  const pointer = {
    root: newRoot,
    libraryDir: hasLibrary ? (libraryInput || '') : current.overrides.libraryDir,
    outputsDir: hasOutputs ? (outputsInput || '') : current.overrides.outputsDir,
  }
  if (!hasRoot && !samePath(newRoot, current.root)) pointer.root = newRoot
  try {
    writeStoragePointer(pointer)
  } catch (e) {
    if (migrate) rollbackMoves(stagedMoves)
    throw fail(`保存存储位置失败：${e.message}`)
  }

  // 指针已切换成功，再删除旧数据；删除失败只留下副本并给出警告，不影响新位置使用。
  // 任何新目标路径（包括嵌套在旧目录内的新目标）都不能被清理阶段删除。
  if (migrate) {
    const destinations = moves.map((m) => m.dst)
    for (const item of stagedMoves) {
      if (destinations.some((dst) => samePath(dst, item.src) || isInside(item.src, dst))) {
        warnings.push(`${item.label}旧目录与新目标路径重叠，已跳过清理：${item.src}`)
        continue
      }
      try { rmSync(item.src, { recursive: true, force: true }) } catch (e) {
        warnings.push(`${item.label}旧目录清理失败：${item.src}（${e.message}）`)
      }
    }
  }
  if (!samePath(old.root, newRoot)) {
    const legacyDirs = legacyCustomLibraryDirs(old.root)
    if (legacyDirs.length) {
      warnings.push(
        '旧插件按分类自定义的素材目录未迁移，仍保持原路径：'
        + legacyDirs.map((item) => `${item.category}=${item.dir}`).join('；'),
      )
    }
  }
  clearStorageCache()
  loadConfig()
  invalidateLibrary()
  ensureDirs()
  return { ok: true, storage: storageInfo(), migrated, warnings }
}
