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
 */
import { chmodSync, mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

function dshHome() {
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
