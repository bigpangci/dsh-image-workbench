/**
 * 路径约定：兼容已有 dsh-image-studio 的 <DSH_HOME>/image-studio 目录。
 *
 *   image-studio/library/          旧插件素材库（本插件只读取，不自动改）
 *   image-studio/outputs/          生成结果（与旧插件共用）
 *   image-studio/history.jsonl     旧插件历史（本插件只追加自己的记录）
 *   image-studio/workbench/        本插件私有数据
 *     config.json                  Provider 配置（只存本机）
 *     history.jsonl                本插件生成历史
 *     outputs/                     本插件生成结果（实际与旧 outputs 共用根目录以下）
 *     tmp/                         临时参考图（可清理）
 */
import { chmodSync, existsSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function dshHome() {
  const env = process.env.DSH_HOME
  if (typeof env === 'string' && env.trim() !== '') return env
  return path.join(process.env.USERPROFILE || process.env.HOME || os.homedir(), '.dsh')
}

let rootOverride = ''

/** 测试用：把数据根目录指向临时目录。 */
export function __setRootForTest(dir) {
  rootOverride = dir || ''
}

export function studioRoot() {
  return rootOverride || path.join(dshHome(), 'image-studio')
}

export function workbenchRoot() {
  return path.join(studioRoot(), 'workbench')
}

export function configPath() {
  return path.join(workbenchRoot(), 'config.json')
}

export function historyPath() {
  return path.join(workbenchRoot(), 'history.jsonl')
}

export function outputsRoot() {
  return path.join(studioRoot(), 'outputs')
}

export function tmpRoot() {
  return path.join(workbenchRoot(), 'tmp')
}

export function libraryRoot() {
  return path.join(studioRoot(), 'library')
}

export function trashRoot() {
  return path.join(studioRoot(), '.trash', 'image-workbench')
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

export function pathExists(p) {
  try { return existsSync(p) } catch { return false }
}
