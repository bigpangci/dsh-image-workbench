/**
 * 路径约定：兼容已有 dsh-image-studio 的 <DSH_HOME>/image-studio 目录。
 *
 *   image-studio/library/          本地素材库（兼容旧数据，支持读取、保存、编辑、删除）
 *   image-studio/outputs/          生成结果（与旧插件共用）
 *   image-studio/.trash/library/   素材删除回收站
 *   image-studio/workbench/        本插件私有数据
 *     config.json                  Provider 配置（凭据服务不可用时才存 Key）
 *     history.jsonl                本插件生成历史
 *     roles/                       角色库（角色设定、参考图、版本快照）
 *     .trash/roles/                角色删除回收站
 *     tmp/                         临时参考图（可清理）
 *
 * 存储位置可在设置页修改；指针文件固定在 <DSH_HOME>/image-workbench-storage.json，
 * 也支持用环境变量 DSH_IMAGE_WORKBENCH_DATA_DIR 覆盖数据根目录。
 */
import {
  chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const STORAGE_ENV_NAME = 'DSH_IMAGE_WORKBENCH_DATA_DIR'
const STORAGE_POINTER_FILE = 'image-workbench-storage.json'

let dshHomeOverride = ''
let rootOverride = ''
let pointerCache

function dshHome() {
  if (dshHomeOverride !== '') return dshHomeOverride
  const env = process.env.DSH_HOME
  if (typeof env === 'string' && env.trim() !== '') return env.trim()
  return path.join(process.env.USERPROFILE || process.env.HOME || os.homedir(), '.dsh')
}

function absPath(v) {
  if (typeof v !== 'string') return ''
  const s = v.trim()
  if (s === '' || !path.isAbsolute(s)) return ''
  return path.resolve(s)
}

function defaultStudioRoot() {
  return path.join(dshHome(), 'image-studio')
}

function storagePointerPath() {
  return path.join(dshHome(), STORAGE_POINTER_FILE)
}

function envStorageRoot() {
  return absPath(process.env[STORAGE_ENV_NAME] || '')
}

function loadStoragePointer() {
  if (pointerCache !== undefined) return pointerCache
  if (rootOverride !== '') {
    pointerCache = null
    return pointerCache
  }
  try {
    const raw = JSON.parse(readFileSync(storagePointerPath(), 'utf8'))
    const root = absPath(raw && raw.root)
    const libraryDir = absPath(raw && raw.libraryDir)
    const outputsDir = absPath(raw && raw.outputsDir)
    pointerCache = (root || libraryDir || outputsDir) ? { root, libraryDir, outputsDir } : null
  } catch {
    pointerCache = null
  }
  return pointerCache
}

export function clearStorageCache() {
  pointerCache = undefined
}

/** 测试用：把数据根目录指向临时目录。 */
export function __setRootForTest(dir) {
  rootOverride = dir || ''
  pointerCache = undefined
}

/** 测试用：把 DSH_HOME 指向临时目录。 */
export function __setDshHomeForTest(dir) {
  dshHomeOverride = dir || ''
  pointerCache = undefined
}

/** 当前存储位置与来源；环境变量优先级高于指针文件，测试 override 优先级最高。 */
export function storageInfo() {
  const defaultRoot = defaultStudioRoot()
  const envRoot = envStorageRoot()
  if (rootOverride !== '') {
    return {
      root: rootOverride,
      defaultRoot,
      libraryRoot: path.join(rootOverride, 'library'),
      outputsRoot: path.join(rootOverride, 'outputs'),
      workbenchRoot: path.join(rootOverride, 'workbench'),
      overrides: { libraryDir: '', outputsDir: '' },
      source: 'test',
      envName: STORAGE_ENV_NAME,
      controllable: false,
      pointerPath: storagePointerPath(),
      envActive: false,
    }
  }
  if (envRoot) {
    return {
      root: envRoot,
      defaultRoot,
      libraryRoot: path.join(envRoot, 'library'),
      outputsRoot: path.join(envRoot, 'outputs'),
      workbenchRoot: path.join(envRoot, 'workbench'),
      overrides: { libraryDir: '', outputsDir: '' },
      source: 'env',
      envName: STORAGE_ENV_NAME,
      controllable: false,
      pointerPath: storagePointerPath(),
      envActive: true,
    }
  }
  const ptr = loadStoragePointer() || { root: '', libraryDir: '', outputsDir: '' }
  const root = ptr.root || defaultRoot
  return {
    root,
    defaultRoot,
    libraryRoot: ptr.libraryDir || path.join(root, 'library'),
    outputsRoot: ptr.outputsDir || path.join(root, 'outputs'),
    workbenchRoot: path.join(root, 'workbench'),
    overrides: { libraryDir: ptr.libraryDir || '', outputsDir: ptr.outputsDir || '' },
    source: (ptr.root || ptr.libraryDir || ptr.outputsDir) ? 'pointer' : 'default',
    envName: STORAGE_ENV_NAME,
    controllable: true,
    pointerPath: storagePointerPath(),
    envActive: false,
  }
}

/** 写入位置指针；全部为默认时删除指针文件。 */
export function writeStoragePointer({ root = '', libraryDir = '', outputsDir = '' } = {}) {
  const defaultRoot = defaultStudioRoot()
  const cleanRoot = absPath(root)
  const cleanLibrary = absPath(libraryDir)
  const cleanOutputs = absPath(outputsDir)
  const storedRoot = cleanRoot && path.resolve(cleanRoot) !== path.resolve(defaultRoot) ? cleanRoot : ''
  const storedLibrary = cleanLibrary && cleanLibrary !== path.join(storedRoot || defaultRoot, 'library') ? cleanLibrary : ''
  const storedOutputs = cleanOutputs && cleanOutputs !== path.join(storedRoot || defaultRoot, 'outputs') ? cleanOutputs : ''
  const file = storagePointerPath()
  if (!storedRoot && !storedLibrary && !storedOutputs) {
    try { rmSync(file, { force: true }) } catch { /* ignore */ }
    pointerCache = null
    return null
  }
  mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const record = { version: 1, root: storedRoot, libraryDir: storedLibrary, outputsDir: storedOutputs }
  writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, 'utf8')
  renameSync(tmp, file)
  pointerCache = record
  return record
}

export function studioRoot() {
  if (rootOverride !== '') return rootOverride
  return storageInfo().root
}

export function workbenchRoot() {
  return storageInfo().workbenchRoot
}

export function configPath() {
  return path.join(workbenchRoot(), 'config.json')
}

export function historyPath() {
  return path.join(workbenchRoot(), 'history.jsonl')
}

export function outputsRoot() {
  return storageInfo().outputsRoot
}

export function tmpRoot() {
  return path.join(workbenchRoot(), 'tmp')
}

export function libraryRoot() {
  return storageInfo().libraryRoot
}

export function ensureDirs() {
  for (const dir of [studioRoot(), workbenchRoot(), outputsRoot(), tmpRoot(), libraryRoot()]) {
    mkdirSync(dir, { recursive: true })
  }
}

/** 尽量收紧只含 Key 的配置文件权限；Windows 上失败不阻塞。 */
export function restrictFilePermissions(file) {
  try { chmodSync(file, 0o600) } catch { /* Windows / 某些文件系统不支持 */ }
}

export function safeSegment(seg, what = '参数') {
  if (typeof seg !== 'string' || seg === '' || seg === '.' || seg === '..' || /[\\/]/.test(seg) || seg.includes('\0')) {
    const err = new Error(`非法的${what}：${String(seg)}`)
    err.status = 400
    throw err
  }
  return seg
}

export function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}
