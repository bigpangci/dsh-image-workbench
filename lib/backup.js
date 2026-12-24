/**
 * 备份导出：把角色库、本地素材库、项目 / 模板、脱敏配置打成标准 ZIP（store 模式，无第三方依赖）。
 *
 * 默认不包含生成结果目录（outputs）、history.jsonl 和 tasks.jsonl；`full=true` 时包含。
 * API Key 永远不会写入备份。
 */
import { randomUUID } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { inflateRawSync } from 'node:zlib'

import { getConfig, loadConfig, updateConfig } from './config.js'
import { exportHistoryRecords, findHistory, importHistoryRecords, invalidateHistoryCache, outputAbs } from './history.js'
import { CATEGORIES, categoryDir, invalidateLibrary } from './library.js'
import { configPath, historyPath, isInside, outputsRoot, workbenchRoot } from './paths.js'
import { exportProjectTemplates, importProjectTemplates, invalidateProjectTemplatesCache } from './project-templates.js'
import { exportProjects, importProjects, invalidateProjectsCache } from './projects.js'
import { exportTemplates, importTemplates, invalidateTemplatesCache } from './templates.js'
import { exportTaskRecords, importTaskRecords, __clearTaskCacheForTest } from './tasks.js'

export const MAX_IMPORT_ENTRY_BYTES = 64 * 1024 * 1024
export const MAX_IMPORT_TOTAL_BYTES = 256 * 1024 * 1024
const MAX_IMPORT_ENTRIES = 20000

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
    table[i] = c >>> 0
  }
  return table
})()

export function crc32Start() { return 0xFFFFFFFF }

export function crc32Update(crc, buf) {
  let c = crc >>> 0
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8)
  return c >>> 0
}

export function crc32Finish(crc) { return (crc ^ 0xFFFFFFFF) >>> 0 }

export function crc32(buf) {
  return crc32Finish(crc32Update(crc32Start(), buf))
}

function dosDateTime(date) {
  const d = date instanceof Date ? date : new Date()
  const year = Math.max(1980, d.getFullYear())
  return {
    time: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | (Math.floor(d.getSeconds() / 2) & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f),
  }
}

async function walkFiles(root, prefix, out) {
  if (!existsSync(root)) return
  let names = []
  try { names = await readdir(root, { withFileTypes: true }) } catch { return }
  names.sort((a, b) => a.name.localeCompare(b.name))
  for (const d of names) {
    if (d.name.startsWith('.') || d.name.includes('.tmp-')) continue
    const full = path.join(root, d.name)
    const name = `${prefix}/${d.name}`
    if (d.isDirectory()) await walkFiles(full, name, out)
    else if (d.isFile()) {
      let mtime = new Date()
      let size = 0
      try {
        const st = await stat(full)
        mtime = st.mtime
        size = st.size
      } catch { /* keep now */ }
      out.push({ name, file: full, mtime, size })
    }
  }
}

export function sanitizedConfigForBackup() {
  const cfg = JSON.parse(JSON.stringify(getConfig()))
  for (const account of Array.isArray(cfg.accounts) ? cfg.accounts : []) {
    account.apiKey = ''
    delete account.keyHint
    delete account.keySource
    delete account.hasKey
    delete account.modelCount
  }
  for (const preset of Array.isArray(cfg.presets) ? cfg.presets : []) {
    preset.apiKey = ''
    delete preset.keyHint
    delete preset.keySource
    delete preset.hasKey
    delete preset.accountName
  }
  return cfg
}

export async function collectBackupEntries({ version = '', now = new Date(), full = false } = {}) {
  const entries = []
  const manifest = {
    format: 'dsh-image-workbench-backup',
    version: 1,
    appVersion: version,
    exportedAt: now.toISOString(),
    includes: full ? ['roles', 'library', 'config', 'projects', 'templates', 'project-templates', 'outputs', 'history', 'tasks'] : ['roles', 'library', 'config', 'projects', 'templates', 'project-templates', 'final-outputs', 'final-history'],
    excluded: full ? ['trash', 'tmp', 'apiKey'] : ['outputs (non-final)', 'history (non-final)', 'tasks', 'trash', 'tmp', 'apiKey'],
  }
  entries.push({ name: 'manifest.json', data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'), mtime: now })
  entries.push({ name: 'config.sanitized.json', data: Buffer.from(`${JSON.stringify(sanitizedConfigForBackup(), null, 2)}\n`, 'utf8'), mtime: now })
  const projects = exportProjects()
  const finalHistoryIds = new Set()
  if (!full) {
    for (const project of projects) {
      for (const shot of Array.isArray(project.shots) ? project.shots : []) {
        if (shot && shot.finalHistoryId) finalHistoryIds.add(shot.finalHistoryId)
      }
    }
  }
  entries.push({ name: 'projects.json', data: Buffer.from(`${JSON.stringify(projects, null, 2)}\n`, 'utf8'), mtime: now })
  entries.push({ name: 'prompt-templates.json', data: Buffer.from(`${JSON.stringify(exportTemplates(), null, 2)}\n`, 'utf8'), mtime: now })
  entries.push({ name: 'project-templates.json', data: Buffer.from(`${JSON.stringify(exportProjectTemplates(), null, 2)}\n`, 'utf8'), mtime: now })
  if (full) {
    const records = exportHistoryRecords()
    const body = records.map((record) => JSON.stringify(record)).join('\n')
    entries.push({ name: 'history.jsonl', data: Buffer.from(body ? `${body}\n` : '', 'utf8'), mtime: now })
    const tasks = exportTaskRecords(500)
    const taskBody = tasks.map((task) => JSON.stringify(task)).join('\n')
    entries.push({ name: 'tasks.jsonl', data: Buffer.from(taskBody ? `${taskBody}\n` : '', 'utf8'), mtime: now })
  } else if (finalHistoryIds.size) {
    const records = exportHistoryRecords().filter((record) => record && finalHistoryIds.has(record.id))
    if (records.length) {
      const body = records.map((record) => JSON.stringify(record)).join('\n')
      entries.push({ name: 'history.jsonl', data: Buffer.from(`${body}\n`, 'utf8'), mtime: now })
    }
  }

  for (const category of CATEGORIES) {
    let dir = ''
    try { dir = categoryDir(category) } catch { continue }
    await walkFiles(dir, `library/${category}`, entries)
  }
  await walkFiles(path.join(workbenchRoot(), 'roles'), 'roles', entries)
  if (full) {
    await walkFiles(outputsRoot(), 'outputs', entries)
  } else {
    const seenRel = new Set()
    for (const id of finalHistoryIds) {
      const record = findHistory(id)
      if (!record) continue
      for (const rel of Array.isArray(record.files) ? record.files : []) {
        const cleanRel = String(rel || '').replace(/\\/g, '/')
        if (!cleanRel || seenRel.has(cleanRel)) continue
        seenRel.add(cleanRel)
        const abs = outputAbs(rel)
        if (!abs || !existsSync(abs)) continue
        let mtime = now
        let size = 0
        try {
          const st = await stat(abs)
          mtime = st.mtime
          size = st.size
        } catch { /* ignore */ }
        entries.push({ name: `outputs/${cleanRel}`, file: abs, mtime, size })
      }
    }
  }
  return entries
}

function writeChunk(stream, buf) {
  return new Promise((resolve, reject) => {
    if (stream.destroyed) { reject(Object.assign(new Error('连接已关闭'), { code: 'ECONNRESET' })); return }
    function finish(err) {
      stream.off('drain', onDrain)
      stream.off('error', onError)
      stream.off('close', onClose)
      if (err) reject(err)
      else resolve()
    }
    function onDrain() { finish() }
    function onError(e) { finish(e) }
    function onClose() { finish(Object.assign(new Error('连接已关闭'), { code: 'ECONNRESET' })) }
    stream.once('drain', onDrain)
    stream.once('error', onError)
    stream.once('close', onClose)
    if (stream.write(buf)) finish()
  })
}

function zipFileCountError() {
  return Object.assign(new Error('备份内容超过 ZIP 限制（最多 65535 个文件 / 4GB）'), { status: 413 })
}

function badZip(message) {
  return Object.assign(new Error(message), { status: 400 })
}

function tooLargeZip(message) {
  return Object.assign(new Error(message), { status: 413 })
}

function safeZipName(raw) {
  const name = String(raw || '').replace(/\\/g, '/')
  if (name === '' || name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.includes('\0')) {
    throw badZip(`备份内包含非法路径：${raw}`)
  }
  const parts = name.split('/')
  if (parts.some((p) => p === '' || p === '.' || p === '..')) {
    throw badZip(`备份内包含非法路径：${raw}`)
  }
  return name
}

export function parseBackupZip(buf, limits = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw badZip('不是有效的 ZIP 文件')
  const maxEntryBytes = Number.isFinite(limits.maxEntryBytes) && limits.maxEntryBytes > 0
    ? Math.floor(limits.maxEntryBytes)
    : MAX_IMPORT_ENTRY_BYTES
  const maxTotalBytes = Number.isFinite(limits.maxTotalBytes) && limits.maxTotalBytes > 0
    ? Math.floor(limits.maxTotalBytes)
    : MAX_IMPORT_TOTAL_BYTES
  let eocd = -1
  const min = Math.max(0, buf.length - 22 - 0xFFFF)
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw badZip('ZIP 文件缺少结束目录')
  const count = buf.readUInt16LE(eocd + 10)
  const cdSize = buf.readUInt32LE(eocd + 12)
  const cdOffset = buf.readUInt32LE(eocd + 16)
  if (count === 0xFFFF || cdOffset === 0xFFFFFFFF || cdSize === 0xFFFFFFFF) throw badZip('暂不支持 ZIP64 备份')
  if (count > MAX_IMPORT_ENTRIES) throw tooLargeZip(`备份文件数量超过限制（最多 ${MAX_IMPORT_ENTRIES} 项）`)
  if (cdOffset + cdSize > buf.length) throw badZip('ZIP 中央目录损坏')
  const files = new Map()
  let totalDeclared = 0
  let totalActual = 0
  let pos = cdOffset
  for (let i = 0; i < count; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) throw badZip('ZIP 中央目录条目损坏')
    const flags = buf.readUInt16LE(pos + 8)
    const method = buf.readUInt16LE(pos + 10)
    const crc = buf.readUInt32LE(pos + 16)
    const compSize = buf.readUInt32LE(pos + 20)
    const uncompSize = buf.readUInt32LE(pos + 24)
    const nameLen = buf.readUInt16LE(pos + 28)
    const extraLen = buf.readUInt16LE(pos + 30)
    const commentLen = buf.readUInt16LE(pos + 32)
    const localOffset = buf.readUInt32LE(pos + 42)
    if (compSize === 0xFFFFFFFF || uncompSize === 0xFFFFFFFF || localOffset === 0xFFFFFFFF) throw badZip('暂不支持 ZIP64 备份')
    if ((flags & 1) !== 0) throw badZip('不支持加密 ZIP 备份')
    if (method !== 0 && method !== 8) throw badZip('备份包含不支持的压缩方式')
    if (pos + 46 + nameLen + extraLen + commentLen > buf.length) throw badZip('ZIP 条目损坏')
    const rawName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8')
    pos += 46 + nameLen + extraLen + commentLen
    if (rawName.endsWith('/')) continue
    const name = safeZipName(rawName)
    if (uncompSize > maxEntryBytes) {
      throw tooLargeZip(`备份内单个文件「${name}」超过解压大小限制（${Math.round(maxEntryBytes / 1024 / 1024)}MB）`)
    }
    totalDeclared += uncompSize
    if (totalDeclared > maxTotalBytes) {
      throw tooLargeZip(`备份解压后总大小超过限制（${Math.round(maxTotalBytes / 1024 / 1024)}MB）`)
    }
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) throw badZip('ZIP 本地文件头损坏')
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    if (dataStart + compSize > buf.length) throw badZip('ZIP 数据截断')
    let data = buf.subarray(dataStart, dataStart + compSize)
    if (method === 8) {
      try {
        // 以声明大小和单文件上限中的较小值作为硬限制，防止头部谎报大小时发生解压炸弹。
        data = inflateRawSync(data, { maxOutputLength: Math.max(1, Math.min(uncompSize, maxEntryBytes)) })
      } catch (e) {
        if (e && (e.code === 'ERR_BUFFER_TOO_LARGE' || /larger than|output length/i.test(String(e.message || '')))) {
          throw tooLargeZip(`备份内单个文件「${name}」解压后超过大小限制`)
        }
        throw badZip('ZIP 解压失败')
      }
    }
    if (data.length !== uncompSize) throw badZip('ZIP 文件大小校验失败')
    totalActual += data.length
    if (totalActual > maxTotalBytes) {
      throw tooLargeZip(`备份解压后总大小超过限制（${Math.round(maxTotalBytes / 1024 / 1024)}MB）`)
    }
    if (crc32(data) !== crc) throw badZip('ZIP 文件 CRC 校验失败')
    files.set(name, Buffer.from(data))
  }
  return files
}

function uniqueChildName(root, base, reserved = new Set()) {
  if (!reserved.has(base) && !existsSync(path.join(root, base))) return base
  const ext = path.extname(base)
  const stem = ext ? base.slice(0, -ext.length) : base
  let n = 2
  for (;;) {
    const candidate = ext ? `${stem}-${n}${ext}` : `${base}-${n}`
    if (!reserved.has(candidate) && !existsSync(path.join(root, candidate))) return candidate
    n++
  }
}

function writeZipFile(root, rel, data) {
  const abs = path.join(root, ...rel.split('/'))
  if (!isInside(root, abs)) throw badZip('备份内的路径越界')
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, data)
}

function parseBackupArray(files, name, label) {
  if (!files.has(name)) return null
  let raw
  try { raw = JSON.parse(files.get(name).toString('utf8')) } catch { throw badZip(`${label}文件不是合法 JSON`) }
  if (!Array.isArray(raw)) throw badZip(`${label}文件必须是数组`)
  if (raw.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
    throw badZip(`${label}文件包含非法记录`)
  }
  return raw
}

/** 导入 backup/export 生成的 ZIP：角色、素材按冲突改名合并，脱敏配置可恢复（不覆盖已有 API Key）。 */
export function importBackupZip(buf) {
  const files = parseBackupZip(buf)
  const manifestData = files.get('manifest.json')
  if (!manifestData) throw badZip('备份缺少 manifest.json')
  let manifest
  try { manifest = JSON.parse(manifestData.toString('utf8')) } catch { throw badZip('manifest.json 不是合法 JSON') }
  if (!manifest || manifest.format !== 'dsh-image-workbench-backup') throw badZip('不是图片工作台的备份文件')

  // 先解析待恢复配置，但等所有文件校验/写入完成后再应用，避免失败时留下半套配置。
  let pendingConfigPatch = null
  if (files.has('config.sanitized.json')) {
    try {
      const cfgPatch = JSON.parse(files.get('config.sanitized.json').toString('utf8'))
      if (cfgPatch && typeof cfgPatch === 'object' && !Array.isArray(cfgPatch)) {
        pendingConfigPatch = Array.isArray(cfgPatch.presets)
          ? {
            activePresetId: cfgPatch.activePresetId,
            ...(Array.isArray(cfgPatch.accounts) ? { accounts: cfgPatch.accounts } : {}),
            presets: cfgPatch.presets,
            defaults: cfgPatch.defaults,
          }
          : { activeProvider: cfgPatch.activeProvider, providers: cfgPatch.providers, defaults: cfgPatch.defaults }
      }
    } catch { /* 配置文件损坏时只跳过配置，不阻塞角色/素材恢复 */ }
  }

  // ---- 校验阶段：只读文件系统，不写任何角色 / 素材 / 配置 ----
  const rolesRoot = path.join(workbenchRoot(), 'roles')
  const roleGroups = new Map()
  for (const [name, data] of files.entries()) {
    if (!name.startsWith('roles/')) continue
    const parts = name.split('/')
    if (parts.length < 3) continue
    const sourceId = parts[1]
    if (!/^[A-Za-z0-9_-]+$/.test(sourceId)) throw badZip(`备份内包含非法角色目录：${sourceId}`)
    const rel = parts.slice(2).join('/')
    if (!roleGroups.has(sourceId)) roleGroups.set(sourceId, new Map())
    roleGroups.get(sourceId).set(rel, data)
  }
  const rolePlans = []
  const reservedRoleIds = new Set()
  for (const [sourceId, map] of roleGroups.entries()) {
    if (!map.has('role.json')) continue
    let role
    try { role = JSON.parse(map.get('role.json').toString('utf8')) } catch { throw badZip(`角色 ${sourceId} 的 role.json 损坏`) }
    if (!role || typeof role !== 'object' || Array.isArray(role)) throw badZip(`角色 ${sourceId} 的 role.json 格式错误`)
    let targetId = sourceId
    let conflict = false
    if (existsSync(path.join(rolesRoot, targetId)) || reservedRoleIds.has(targetId)) {
      conflict = true
      do { targetId = `role-${randomUUID().slice(0, 8)}` } while (existsSync(path.join(rolesRoot, targetId)) || reservedRoleIds.has(targetId))
    }
    if (conflict) {
      role.id = targetId
      if (typeof role.name === 'string' && role.name.trim() !== '') role.name = `${role.name.trim()}（导入）`
      map.set('role.json', Buffer.from(`${JSON.stringify(role, null, 2)}\n`, 'utf8'))
    }
    reservedRoleIds.add(targetId)
    rolePlans.push({ targetDir: path.join(rolesRoot, targetId), files: [...map.entries()] })
  }

  const libraryGroups = new Map()
  for (const [name, data] of files.entries()) {
    if (!name.startsWith('library/')) continue
    const parts = name.split('/')
    if (parts.length < 3) continue
    const category = parts[1]
    if (!CATEGORIES.includes(category)) continue
    const rest = parts.slice(2)
    if (!libraryGroups.has(category)) libraryGroups.set(category, new Map())
    const groups = libraryGroups.get(category)
    if (rest.length === 1) {
      const key = `file:${rest[0]}`
      if (!groups.has(key)) groups.set(key, new Map())
      groups.get(key).set(rest[0], data)
    } else {
      const key = `dir:${rest[0]}`
      if (!groups.has(key)) groups.set(key, new Map())
      groups.get(key).set(rest.slice(1).join('/'), data)
    }
  }
  const libraryPlans = []
  for (const [category, groups] of libraryGroups.entries()) {
    const root = categoryDir(category)
    const reserved = new Set()
    for (const [key, map] of groups.entries()) {
      if (key.startsWith('file:')) {
        const original = key.slice(5)
        if (original === '' || original.includes('/') || original.includes('\\') || original === '.' || original === '..') throw badZip('素材文件名不合法')
        const targetName = uniqueChildName(root, original, reserved)
        reserved.add(targetName)
        libraryPlans.push({ kind: 'file', root, targetName, data: map.values().next().value })
      } else {
        const original = key.slice(4)
        if (original === '' || original.includes('/') || original.includes('\\') || original === '.' || original === '..') throw badZip('素材目录名不合法')
        const targetName = uniqueChildName(root, original, reserved)
        reserved.add(targetName)
        libraryPlans.push({ kind: 'dir', root, targetName, files: [...map.entries()] })
      }
    }
  }

  // ---- 输出图片与历史（完整版备份）----
  const outputRoot = outputsRoot()
  const outputPlans = []
  for (const [name, data] of files.entries()) {
    if (!name.startsWith('outputs/')) continue
    const rel = name.slice('outputs/'.length)
    const parts = rel.split('/')
    if (!rel || parts.some((p) => p === '' || p === '.' || p === '..')) throw badZip(`备份内包含非法输出路径：${name}`)
    const dest = path.resolve(outputRoot, ...parts)
    if (!isInside(outputRoot, dest)) throw badZip('备份内的路径越界')
    outputPlans.push({ rel, dest, data })
  }
  const projectRecords = parseBackupArray(files, 'projects.json', '项目')
  const templateRecords = parseBackupArray(files, 'prompt-templates.json', '提示词模板')
  const projectTemplateRecords = parseBackupArray(files, 'project-templates.json', '项目模板')
  const taskRecords = []
  if (files.has('tasks.jsonl')) {
    const rawTasks = files.get('tasks.jsonl').toString('utf8')
    for (const line of rawTasks.split(/\r?\n/)) {
      if (!line.trim()) continue
      let record
      try { record = JSON.parse(line) } catch { throw badZip('tasks.jsonl 包含损坏的 JSON') }
      if (!record || typeof record !== 'object' || Array.isArray(record) || typeof record.id !== 'string' || record.id === '') {
        throw badZip('tasks.jsonl 记录缺少 id')
      }
      taskRecords.push(record)
    }
  }
  const historyRecords = []
  if (files.has('history.jsonl')) {
    const rawHistory = files.get('history.jsonl').toString('utf8')
    for (const line of rawHistory.split(/\r?\n/)) {
      if (!line.trim()) continue
      let record
      try { record = JSON.parse(line) } catch { throw badZip('history.jsonl 包含损坏的 JSON') }
      if (!record || typeof record !== 'object' || Array.isArray(record) || typeof record.id !== 'string' || record.id === '') {
        throw badZip('history.jsonl 记录缺少 id')
      }
      historyRecords.push(record)
    }
  }

  // ---- 写入阶段：所有目标都是校验阶段确认不存在的新路径，失败时逐个清理 ----
  const createdPaths = []
  const snapshots = []
  const snapshotSeen = new Set()
  function snapshotFile(file) {
    if (snapshotSeen.has(file)) return
    snapshotSeen.add(file)
    const existed = existsSync(file)
    snapshots.push({ file, existed, data: existed ? readFileSync(file) : null })
  }
  function restoreSnapshots() {
    for (const snap of snapshots.reverse()) {
      try {
        if (snap.existed) {
          mkdirSync(path.dirname(snap.file), { recursive: true })
          writeFileSync(snap.file, snap.data)
        } else {
          rmSync(snap.file, { force: true })
        }
      } catch { /* 回滚尽力而为 */ }
    }
  }
  // 只快照本次备份实际会改动的文件，避免标准备份导入把大体积 history / tasks 读入内存。
  if (pendingConfigPatch) snapshotFile(configPath())
  if (projectRecords && projectRecords.length) snapshotFile(path.join(workbenchRoot(), 'projects.json'))
  if (templateRecords && templateRecords.length) snapshotFile(path.join(workbenchRoot(), 'prompt-templates.json'))
  if (projectTemplateRecords && projectTemplateRecords.length) snapshotFile(path.join(workbenchRoot(), 'project-templates.json'))
  if (historyRecords.length) snapshotFile(historyPath())
  if (taskRecords.length) snapshotFile(path.join(workbenchRoot(), 'tasks.jsonl'))
  let configImported = false
  let rolesImported = 0
  let libraryImported = 0
  let outputsImported = 0
  let outputsSkipped = 0
  let projectsImported = 0
  let templatesImported = 0
  let projectTemplatesImported = 0
  let historyImported = 0
  let tasksImported = 0
  try {
    mkdirSync(outputRoot, { recursive: true })
    for (const plan of outputPlans) {
      if (existsSync(plan.dest)) { outputsSkipped++; continue }
      mkdirSync(path.dirname(plan.dest), { recursive: true })
      createdPaths.push(plan.dest)
      writeFileSync(plan.dest, plan.data)
      outputsImported++
    }
    if (rolePlans.length) mkdirSync(rolesRoot, { recursive: true })
    for (const plan of rolePlans) {
      if (existsSync(plan.targetDir)) throw badZip(`目标角色目录已存在：${plan.targetDir}`)
      createdPaths.push(plan.targetDir)
      for (const [rel, data] of plan.files) writeZipFile(plan.targetDir, rel, data)
      rolesImported++
    }
    for (const plan of libraryPlans) {
      mkdirSync(plan.root, { recursive: true })
      const target = path.join(plan.root, plan.targetName)
      if (existsSync(target)) throw badZip(`目标素材路径已存在：${target}`)
      createdPaths.push(target)
      if (plan.kind === 'file') writeZipFile(plan.root, plan.targetName, plan.data)
      else for (const [rel, data] of plan.files) writeZipFile(target, rel, data)
      libraryImported++
    }
    if (projectRecords && projectRecords.length) {
      const imported = importProjects(projectRecords)
      projectsImported = imported.imported
    }
    if (templateRecords && templateRecords.length) {
      const imported = importTemplates(templateRecords)
      templatesImported = imported.imported
    }
    if (projectTemplateRecords && projectTemplateRecords.length) {
      const imported = importProjectTemplates(projectTemplateRecords)
      projectTemplatesImported = imported.imported
    }
    if (historyRecords.length) {
      const imported = importHistoryRecords(historyRecords)
      historyImported = imported.imported
    }
    if (taskRecords.length) {
      const imported = importTaskRecords(taskRecords)
      tasksImported = imported.imported
    }
    if (pendingConfigPatch) {
      updateConfig(pendingConfigPatch)
      configImported = true
    }
  } catch (e) {
    for (const target of createdPaths.reverse()) {
      try { rmSync(target, { recursive: true, force: true }) } catch { /* 回滚尽力而为 */ }
    }
    restoreSnapshots()
    invalidateLibrary()
    invalidateHistoryCache()
    __clearTaskCacheForTest()
    invalidateProjectsCache()
    invalidateTemplatesCache()
    invalidateProjectTemplatesCache()
    loadConfig()
    throw e
  }

  invalidateLibrary()
  invalidateHistoryCache()
  __clearTaskCacheForTest()
  invalidateProjectsCache()
  invalidateTemplatesCache()
  invalidateProjectTemplatesCache()
  return {
    ok: true,
    rolesImported,
    libraryImported,
    outputsImported,
    outputsSkipped,
    projectsImported,
    templatesImported,
    projectTemplatesImported,
    historyImported,
    tasksImported,
    configImported,
    manifest: { exportedAt: manifest.exportedAt || '', appVersion: manifest.appVersion || '' },
  }
}

/**
 * 把备份直接流式写入 HTTP 响应（Content-Type: application/zip）。
 * 生成的是标准 store ZIP；包含 UTF-8 文件名标志，Windows 资源管理器 / 7-Zip / macOS 归档工具均可打开。
 */
async function fileDigest(file) {
  let crc = crc32Start()
  let size = 0
  for await (const chunk of createReadStream(file, { highWaterMark: 64 * 1024 })) {
    crc = crc32Update(crc, chunk)
    size += chunk.length
  }
  return { crc: crc32Finish(crc), size }
}

async function streamFileToResponse(res, file) {
  for await (const chunk of createReadStream(file, { highWaterMark: 64 * 1024 })) {
    await writeChunk(res, chunk)
  }
}

/** 把任意 entries（data 或本地 file）写成标准 store ZIP 响应；供完整备份与单项目导出共用。 */
export async function writeZipEntries(res, entries, { filename = 'dsh-image-workbench-export.zip', now = new Date(), headers = {} } = {}) {
  if (!Array.isArray(entries)) entries = []
  if (entries.length > 0xFFFF) throw zipFileCountError()
  const prepared = []
  let declaredTotal = 0
  for (const entry of entries) {
    if (entry.file) {
      const digest = await fileDigest(entry.file)
      prepared.push({ ...entry, crc: digest.crc, size: digest.size })
      declaredTotal += digest.size
    } else {
      const data = entry.data
      prepared.push({ ...entry, crc: crc32(data), size: data.length })
      declaredTotal += data.length
    }
  }
  if (declaredTotal > 0xFFFFFFFF) throw zipFileCountError()
  const rawFilename = String(filename).replace(/["\r\n]/g, '_')
  const disposition = /^[\x20-\x7E]+$/.test(rawFilename)
    ? `attachment; filename="${rawFilename}"`
    : `attachment; filename="dsh-image-workbench-export.zip"; filename*=UTF-8''${encodeURIComponent(rawFilename)}`
  res.writeHead(200, {
    'content-type': 'application/zip',
    'content-disposition': disposition,
    'cache-control': 'no-store',
    ...headers,
  })

  const central = []
  let offset = 0
  try {
    for (const entry of prepared) {
      const nameBuf = Buffer.from(entry.name, 'utf8')
      const { crc, size } = entry
      if (offset + 30 + nameBuf.length + size > 0xFFFFFFFF) throw zipFileCountError()
      const dt = dosDateTime(entry.mtime || now)
      const local = Buffer.alloc(30)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(0x0800, 6)
      local.writeUInt16LE(0, 8)
      local.writeUInt16LE(dt.time, 10)
      local.writeUInt16LE(dt.date, 12)
      local.writeUInt32LE(crc, 14)
      local.writeUInt32LE(size, 18)
      local.writeUInt32LE(size, 22)
      local.writeUInt16LE(nameBuf.length, 26)
      local.writeUInt16LE(0, 28)
      central.push({ nameBuf, crc, size, offset, time: dt.time, date: dt.date })
      await writeChunk(res, local)
      await writeChunk(res, nameBuf)
      if (entry.data) await writeChunk(res, entry.data)
      else await streamFileToResponse(res, entry.file)
      offset += local.length + nameBuf.length + size
    }
    const cdStart = offset
    for (const rec of central) {
      const header = Buffer.alloc(46)
      header.writeUInt32LE(0x02014b50, 0)
      header.writeUInt16LE(20, 4)
      header.writeUInt16LE(20, 6)
      header.writeUInt16LE(0x0800, 8)
      header.writeUInt16LE(0, 10)
      header.writeUInt16LE(rec.time, 12)
      header.writeUInt16LE(rec.date, 14)
      header.writeUInt32LE(rec.crc, 16)
      header.writeUInt32LE(rec.size, 20)
      header.writeUInt32LE(rec.size, 24)
      header.writeUInt16LE(rec.nameBuf.length, 28)
      header.writeUInt16LE(0, 30)
      header.writeUInt16LE(0, 32)
      header.writeUInt16LE(0, 34)
      header.writeUInt16LE(0, 36)
      header.writeUInt32LE(0, 38)
      header.writeUInt32LE(rec.offset, 42)
      await writeChunk(res, header)
      await writeChunk(res, rec.nameBuf)
      offset += header.length + rec.nameBuf.length
    }
    const cdSize = offset - cdStart
    if (offset + 22 > 0xFFFFFFFF) throw zipFileCountError()
    const eocd = Buffer.alloc(22)
    eocd.writeUInt32LE(0x06054b50, 0)
    eocd.writeUInt16LE(0, 4)
    eocd.writeUInt16LE(0, 6)
    eocd.writeUInt16LE(central.length, 8)
    eocd.writeUInt16LE(central.length, 10)
    eocd.writeUInt32LE(cdSize, 12)
    eocd.writeUInt32LE(cdStart, 16)
    eocd.writeUInt16LE(0, 20)
    await writeChunk(res, eocd)
    res.end()
  } catch (e) {
    try { res.destroy() } catch { /* ignore */ }
    throw e
  }
}

export async function writeBackupZip(res, { version = '', now = new Date(), full = false } = {}) {
  const entries = await collectBackupEntries({ version, now, full })
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`
  await writeZipEntries(res, entries, { filename: `dsh-image-workbench-backup-${stamp}${full ? '-full' : ''}.zip`, now })
}
