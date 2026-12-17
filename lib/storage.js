/**
 * 存储位置设置与迁移。
 *
 * 指针文件固定在 <DSH_HOME>/image-workbench-storage.json，不随数据目录移动，
 * 避免「配置保存在要移动的目录里」的循环依赖。
 */
import {
  copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync,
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

function moveEntry(move) {
  const { src, dst } = move
  if (samePath(src, dst) || !existsSync(src)) return false
  mkdirSync(path.dirname(dst), { recursive: true })
  if (existsSync(dst)) {
    // 调用前已经确认目标为空目录；移除空目录后整体 rename，失败再走跨盘复制。
    rmSync(dst, { recursive: false, force: true })
  }
  try {
    renameSync(src, dst)
  } catch (e) {
    if (e && (e.code === 'EXDEV' || e.code === 'EPERM' || e.code === 'EACCES')) {
      cpSync(src, dst, { recursive: true, errorOnExist: true, force: false })
      rmSync(src, { recursive: true, force: true })
    } else {
      throw e
    }
  }
  return true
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
  }
  const newTrash = path.join(newRoot, '.trash', 'library')
  const candidates = [
    { key: 'workbench', label: '工作台数据', src: old.workbench, dst: newWorkbench },
    { key: 'library', label: '本地素材库', src: old.library, dst: newLibrary },
    { key: 'outputs', label: '生成图片目录', src: old.outputs, dst: newOutputs },
    { key: 'libraryTrash', label: '素材回收站', src: old.trash, dst: newTrash },
  ]
  const moves = candidates.filter((m) => !samePath(m.src, m.dst))

  for (const move of moves) {
    if (isInside(move.src, move.dst)) {
      throw fail(`${move.label}目标目录不能位于源目录内：${move.dst}`)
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
    }
  }

  const migrated = []
  if (migrate) {
    for (const move of moves) {
      if (moveEntry(move)) migrated.push(`${move.label}: ${move.src} → ${move.dst}`)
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
    throw fail(`保存存储位置失败：${e.message}`)
  }
  clearStorageCache()
  loadConfig()
  invalidateLibrary()
  ensureDirs()
  return { ok: true, storage: storageInfo(), migrated }
}
