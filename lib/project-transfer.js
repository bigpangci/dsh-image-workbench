/**
 * 单项目导出 / 导入（.iwb-project.zip）
 *
 * 与完整备份的区别：只打包一个项目及其依赖，导入时重建 project / shot / history id
 * 并重写素材、角色、上传参考、定稿历史等引用，避免目标机器出现悬空引用。
 */
import { randomUUID } from 'node:crypto'
import {
  existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { parseBackupZip } from './backup.js'
import {
  findHistory, importHistoryRecords, invalidateHistoryCache, outputAbs,
} from './history.js'
import {
  CATEGORIES, categoryDir, getEntry, invalidateLibrary, scanAll,
} from './library.js'
import { ensureDirs, isInside, outputsRoot, tmpRoot, workbenchRoot } from './paths.js'
import { createProject, getProject, invalidateProjectsCache, listProjects } from './projects.js'
import { tempRefFile } from './refs.js'
import { getRole, invalidateRoleSummaries } from './roles.js'

const FORMAT = 'dsh-image-workbench-project'
const VERSION = 1
const MAX_PROJECTS = 200

function fail(message, status = 400) { return Object.assign(new Error(message), { status }) }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function boolOption(value, fallback = true) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  const s = String(value).trim().toLowerCase()
  if (['0', 'false', 'no', 'off'].includes(s)) return false
  if (['1', 'true', 'yes', 'on'].includes(s)) return true
  return fallback
}

function normalizeProjectExportOptions(raw = {}) {
  const r = isObj(raw) ? raw : {}
  return {
    includeAssets: boolOption(r.includeAssets !== undefined ? r.includeAssets : r.assets, true),
    includeRoles: boolOption(r.includeRoles !== undefined ? r.includeRoles : r.roles, true),
    includeFinals: boolOption(r.includeFinals !== undefined ? r.includeFinals : r.finals, true),
  }
}

function walkFilesUnder(root, prefix = '', out = []) {
  if (!existsSync(root)) return out
  let list = []
  try { list = readdirSync(root, { withFileTypes: true }) } catch { return out }
  list.sort((a, b) => a.name.localeCompare(b.name))
  for (const d of list) {
    if (d.name.startsWith('.') || d.name.includes('.tmp-')) continue
    const abs = path.join(root, d.name)
    const rel = prefix ? `${prefix}/${d.name}` : d.name
    if (d.isDirectory()) walkFilesUnder(abs, rel, out)
    else if (d.isFile()) {
      let size = 0
      let mtime = new Date()
      try { const st = statSync(abs); size = st.size; mtime = st.mtime } catch { /* ignore */ }
      out.push({ abs, rel, size, mtime })
    }
  }
  return out
}

function addLibraryRef(target, ref) {
  if (!ref || typeof ref !== 'object' || ref.type !== 'library') return
  const category = String(ref.category || '').trim()
  const id = String(ref.id || '').trim()
  if (!CATEGORIES.includes(category) || !id) return
  target.library.set(`${category}|${id}`, { category, id })
}

function addUploadRef(target, ref) {
  if (!ref || typeof ref !== 'object' || ref.type !== 'upload') return
  const tmpId = String(ref.tmpId || ref.id || '').trim()
  if (tmpId) target.uploads.add(tmpId)
}

function addHistoryRef(target, ref) {
  if (!ref || typeof ref !== 'object' || ref.type !== 'history') return
  const historyId = String(ref.historyId || ref.id || '').trim()
  if (historyId) target.histories.add(historyId)
}

function addRoleRef(target, ref) {
  if (!ref || typeof ref !== 'object' || ref.type !== 'role') return
  const roleId = String(ref.roleId || ref.id || '').trim()
  if (roleId) target.roles.add(roleId)
}

function inspectProjectPackage(projectId, rawOptions = {}) {
  const project = getProject(projectId)
  if (!project) throw fail('项目不存在', 404)
  const options = normalizeProjectExportOptions(rawOptions)
  const refs = {
    library: new Map(),
    uploads: new Set(),
    histories: new Set(),
    roles: new Set(),
    finals: new Set(),
  }
  for (const id of Array.isArray(project.characterIds) ? project.characterIds : []) {
    if (id) refs.roles.add(String(id))
  }
  if (project.outfitRef) {
    addLibraryRef(refs, project.outfitRef)
    addUploadRef(refs, project.outfitRef)
    addHistoryRef(refs, project.outfitRef)
    addRoleRef(refs, project.outfitRef)
  }
  for (const ref of Array.isArray(project.refs) ? project.refs : []) {
    addLibraryRef(refs, ref); addUploadRef(refs, ref); addHistoryRef(refs, ref); addRoleRef(refs, ref)
  }
  for (const shot of Array.isArray(project.shots) ? project.shots : []) {
    if (shot.finalHistoryId) refs.finals.add(String(shot.finalHistoryId))
    for (const roleId of Array.isArray(shot.roleIds) ? shot.roleIds : []) {
      if (roleId) refs.roles.add(String(roleId))
    }
    if (shot.outfitRef) {
      addLibraryRef(refs, shot.outfitRef)
      addUploadRef(refs, shot.outfitRef)
      addHistoryRef(refs, shot.outfitRef)
      addRoleRef(refs, shot.outfitRef)
    }
    for (const ref of Array.isArray(shot.refs) ? shot.refs : []) {
      addLibraryRef(refs, ref); addUploadRef(refs, ref); addHistoryRef(refs, ref); addRoleRef(refs, ref)
    }
  }

  const missing = []
  const missingSeen = new Set()
  const miss = (message) => {
    if (missingSeen.has(message)) return
    missingSeen.add(message)
    missing.push(message)
  }

  if (options.includeAssets && options.includeRoles) {
    for (const roleId of refs.roles) {
      const role = getRole(roleId)
      if (role && role.defaultOutfitId && !refs.library.has(`outfits|${role.defaultOutfitId}`)) {
        refs.library.set(`outfits|${role.defaultOutfitId}`, { category: 'outfits', id: role.defaultOutfitId })
      }
    }
  }

  const library = []
  if (options.includeAssets) {
    for (const item of refs.library.values()) {
      const entry = getEntry(item.category, item.id)
      if (!entry) {
        miss(`素材库引用已失效：${item.category}/${item.id}`)
        continue
      }
      const root = categoryDir(item.category)
      if (entry.kind === 'file') {
        const abs = path.join(root, entry.file || entry.cover || '')
        if (!abs || !existsSync(abs) || !isInside(root, abs)) {
          miss(`素材文件缺失：${item.category}/${item.id}`)
          continue
        }
        const st = statSync(abs)
        library.push({
          category: item.category,
          id: entry.id,
          kind: 'file',
          originalFile: entry.file || path.basename(abs),
          files: [{ abs, rel: entry.file || path.basename(abs), size: st.size, mtime: st.mtime }],
        })
      } else {
        const dir = path.join(root, entry.id)
        const files = walkFilesUnder(dir).filter((f) => f.rel !== 'entry.json' || existsSync(f.abs))
        if (!files.length) {
          miss(`素材文件缺失：${item.category}/${item.id}`)
          continue
        }
        library.push({
          category: item.category,
          id: entry.id,
          kind: 'folder',
          files: files.map((f) => ({ abs: f.abs, rel: f.rel, size: f.size, mtime: f.mtime })),
        })
      }
    }
  }

  const uploads = []
  if (options.includeAssets) {
    for (const tmpId of refs.uploads) {
      let abs = null
      try { abs = tempRefFile(tmpId) } catch { abs = null }
      if (!abs || !existsSync(abs)) {
        miss(`上传参考图已过期或缺失：${tmpId}`)
        continue
      }
      const st = statSync(abs)
      uploads.push({ tmpId, abs, basename: path.basename(abs), size: st.size, mtime: st.mtime })
    }
  }

  const roles = []
  if (options.includeRoles) {
    for (const roleId of refs.roles) {
      const role = getRole(roleId)
      if (!role) {
        miss(`关联角色不存在：${roleId}`)
        continue
      }
      const dir = path.join(workbenchRoot(), 'roles', roleId)
      const files = walkFilesUnder(dir)
      if (!files.length) {
        miss(`角色文件缺失：${roleId}`)
        continue
      }
      roles.push({ id: roleId, files: files.map((f) => ({ abs: f.abs, rel: f.rel, size: f.size, mtime: f.mtime })) })
    }
  }

  const historyIds = new Set()
  if (options.includeAssets) {
    for (const id of refs.histories) historyIds.add(id)
  }
  if (options.includeFinals) {
    for (const id of refs.finals) historyIds.add(id)
  }
  const histories = []
  const outputs = new Map()
  for (const historyId of historyIds) {
    const record = findHistory(historyId)
    if (!record) {
      miss(`历史结果不存在：${historyId}`)
      continue
    }
    histories.push(record)
    for (const rel of Array.isArray(record.files) ? record.files : []) {
      const cleanRel = String(rel || '').replace(/\\/g, '/')
      if (!cleanRel || outputs.has(cleanRel)) continue
      const abs = outputAbs(rel)
      if (!abs || !existsSync(abs) || !isInside(outputsRoot(), abs)) {
        miss(`输出图片缺失：${cleanRel}`)
        continue
      }
      const st = statSync(abs)
      outputs.set(cleanRel, { rel: cleanRel, abs, size: st.size, mtime: st.mtime })
    }
  }

  let outputBytes = 0
  for (const out of outputs.values()) outputBytes += out.size
  const libraryFiles = library.reduce((n, item) => n + item.files.length, 0)
  const roleFiles = roles.reduce((n, item) => n + item.files.length, 0)
  let totalBytes = outputBytes
  for (const item of library) for (const f of item.files) totalBytes += f.size
  for (const item of roles) for (const f of item.files) totalBytes += f.size
  for (const item of uploads) totalBytes += item.size

  return {
    project,
    options,
    missing,
    library,
    uploads,
    roles,
    histories,
    outputs,
    counts: {
      shots: Array.isArray(project.shots) ? project.shots.length : 0,
      fixedRefs: Array.isArray(project.refs) ? project.refs.length : 0,
      libraryAssets: library.length,
      libraryFiles,
      uploads: uploads.length,
      roles: roles.length,
      roleFiles,
      histories: histories.length,
      finals: options.includeFinals ? refs.finals.size : 0,
      outputFiles: outputs.size,
      totalBytes,
    },
  }
}

export function previewProjectExport(projectId, rawOptions = {}) {
  const info = inspectProjectPackage(projectId, rawOptions)
  return {
    ok: true,
    project: {
      id: info.project.id,
      name: info.project.name || '未命名项目',
      type: info.project.type,
      shots: Array.isArray(info.project.shots) ? info.project.shots.length : 0,
    },
    includes: info.options,
    counts: info.counts,
    missing: info.missing,
  }
}

export async function collectProjectExportEntries(projectId, rawOptions = {}, { version = '', now = new Date() } = {}) {
  const info = inspectProjectPackage(projectId, rawOptions)
  const entries = []
  const manifest = {
    format: FORMAT,
    version: VERSION,
    appVersion: version || '',
    exportedAt: now.toISOString(),
    projectId: info.project.id,
    projectName: info.project.name || '未命名项目',
    includes: info.options,
    counts: info.counts,
    missing: info.missing,
  }
  entries.push({ name: 'manifest.json', data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'), mtime: now })
  entries.push({ name: 'project.json', data: Buffer.from(`${JSON.stringify(info.project, null, 2)}\n`, 'utf8'), mtime: now })
  for (const item of info.library) {
    for (const f of item.files) {
      const name = item.kind === 'file'
        ? `library/${item.category}/${item.originalFile || path.basename(f.abs)}`
        : `library/${item.category}/${item.id}/${f.rel}`
      entries.push({ name, file: f.abs, mtime: f.mtime, size: f.size })
    }
  }
  for (const item of info.roles) {
    for (const f of item.files) {
      entries.push({ name: `roles/${item.id}/${f.rel}`, file: f.abs, mtime: f.mtime, size: f.size })
    }
  }
  for (const item of info.uploads) {
    entries.push({ name: `refs/uploads/${item.basename}`, file: item.abs, mtime: item.mtime, size: item.size })
  }
  for (const out of info.outputs.values()) {
    entries.push({ name: `outputs/${out.rel}`, file: out.abs, mtime: out.mtime, size: out.size })
  }
  if (info.histories.length) {
    const body = info.histories.map((record) => JSON.stringify(record)).join('\n')
    entries.push({ name: 'history.jsonl', data: Buffer.from(`${body}\n`, 'utf8'), mtime: now })
  }
  return { entries, manifest, info, now }
}

function exportTimestamp(now = new Date()) {
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`
}

function safeExportBase(project, fallback = 'project') {
  const base = String((project && project.name) || fallback).replace(/[\\/:*?"<>|\r\n]+/g, '_').trim().slice(0, 40)
  return base || fallback
}

export function projectExportFilename(project, now = new Date()) {
  return `${safeExportBase(project)}-${exportTimestamp(now)}.iwb-project.zip`
}

const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

function isWindowsReservedName(title) {
  const base = String(title || '').split('.')[0].trim()
  return WINDOWS_RESERVED_NAME.test(base)
}

/** 定稿导出文件名净化：非法字符/控制符→_，去首尾空格与点，≤40，空用「镜头」，Windows 保留名加 _。 */
export function sanitizeFinalExportTitle(raw) {
  let title = String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, '_')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '')
  title = title.slice(0, 40).replace(/^[\s.]+|[\s.]+$/g, '')
  if (!title) title = '镜头'
  if (isWindowsReservedName(title)) title = '_' + title
  return title
}

export function finalExportFileName(index, title, ext = '.png') {
  const safeExt = String(ext || '').trim() || '.png'
  const seq = String(index).padStart(2, '0')
  return `${seq}-${sanitizeFinalExportTitle(title)}${safeExt}`
}

function resolveFinalOutput(record) {
  for (const rel of Array.isArray(record.files) ? record.files : []) {
    const cleanRel = String(rel || '').replace(/\\/g, '/')
    if (!cleanRel) continue
    const abs = outputAbs(cleanRel)
    if (!abs || !isInside(outputsRoot(), abs) || !existsSync(abs)) continue
    let mtime = new Date()
    try { mtime = statSync(abs).mtime } catch { /* ignore */ }
    return { rel: cleanRel, abs, mtime }
  }
  return null
}

/** 按镜头顺序收集定稿导出项：只取 finalHistoryId 且输出文件存在的镜头。 */
export function inspectProjectFinalsExport(projectId) {
  const project = getProject(projectId)
  if (!project) throw fail('项目不存在', 404)
  const shots = Array.isArray(project.shots) ? project.shots : []
  const items = []
  const skipped = []
  for (const shot of shots) {
    const shotId = String((shot && shot.id) || '')
    const title = String((shot && shot.title) || '未命名镜头')
    const historyId = String((shot && shot.finalHistoryId) || '').trim()
    if (!historyId) {
      skipped.push({ shotId, title, reason: '没有定稿图' })
      continue
    }
    const record = findHistory(historyId)
    const output = record ? resolveFinalOutput(record) : null
    if (!output) {
      skipped.push({ shotId, title, reason: '定稿文件缺失' })
      continue
    }
    const index = items.length + 1
    const ext = path.extname(output.rel) || '.png'
    items.push({
      index,
      shotId,
      title,
      historyId,
      file: output.rel,
      abs: output.abs,
      mtime: output.mtime,
      fileName: finalExportFileName(index, title, ext),
    })
  }
  return { project, items, skipped }
}

export function previewProjectFinalsExport(projectId) {
  const info = inspectProjectFinalsExport(projectId)
  return {
    ok: true,
    count: info.items.length,
    items: info.items.map((item) => ({
      index: item.index,
      shotId: item.shotId,
      title: item.title,
      historyId: item.historyId,
      fileName: item.fileName,
    })),
    skipped: info.skipped,
  }
}

export async function collectProjectFinalsExportEntries(projectId, { now = new Date() } = {}) {
  const info = inspectProjectFinalsExport(projectId)
  if (!info.items.length) throw fail('项目还没有已定稿的镜头', 400)
  const entries = []
  for (const item of info.items) {
    entries.push({ name: item.fileName, file: item.abs, mtime: item.mtime })
  }
  const manifest = {
    version: 1,
    projectId: info.project.id,
    projectName: info.project.name || '未命名项目',
    exportedAt: now.toISOString(),
    count: info.items.length,
    items: info.items.map((item) => ({
      index: item.index,
      shotId: item.shotId,
      title: item.title,
      historyId: item.historyId,
      file: item.fileName,
    })),
    skipped: info.skipped,
  }
  entries.push({ name: 'manifest.json', data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'), mtime: now })
  return { entries, manifest, info, now }
}

export function projectFinalsExportFilename(project, now = new Date()) {
  return `${safeExportBase(project)}-定稿-${exportTimestamp(now)}.zip`
}

function badZip(message) { return fail(message, 400) }

function parseJsonBuffer(buf, label) {
  try { return JSON.parse(buf.toString('utf8')) } catch { throw badZip(`${label}不是合法 JSON`) }
}

function parseHistoryJsonl(buf) {
  const records = []
  const lines = buf.toString('utf8').split(/\r?\n/)
  for (const line of lines) {
    if (!line.trim()) continue
    let record
    try { record = JSON.parse(line) } catch { throw badZip('history.jsonl 包含损坏的 JSON') }
    if (!record || typeof record !== 'object' || Array.isArray(record) || typeof record.id !== 'string' || !record.id) {
      throw badZip('history.jsonl 记录缺少 id')
    }
    records.push(record)
  }
  return records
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

function safePart(value) {
  const s = String(value || '')
  if (!s || s === '.' || s === '..' || s.includes('/') || s.includes('\\') || s.includes('\0')) return ''
  return s
}

function writeRel(root, rel, data) {
  const dest = path.join(root, ...String(rel).split('/'))
  if (!isInside(root, dest)) throw badZip('项目包含非法路径')
  mkdirSync(path.dirname(dest), { recursive: true })
  writeFileSync(dest, data)
  return dest
}

function uniqueProjectName(rawName) {
  const names = new Set(listProjects().map((p) => p.name).filter(Boolean))
  const base = String(rawName || '').trim() || '未命名项目'
  if (!names.has(base)) return base
  let n = 1
  for (;;) {
    const candidate = n === 1 ? `${base}（导入）` : `${base}（导入 ${n}）`
    if (!names.has(candidate)) return candidate
    n++
  }
}

export function importProjectZip(buf) {
  const files = parseBackupZip(buf)
  const manifestBuf = files.get('manifest.json')
  if (!manifestBuf) throw badZip('项目包缺少 manifest.json')
  const manifest = parseJsonBuffer(manifestBuf, 'manifest.json')
  if (!manifest || manifest.format !== FORMAT) throw badZip('不是图片工作台的项目包')
  if (Number(manifest.version) > VERSION) throw badZip('项目包版本较新，请先升级工作台后再导入')
  const projectBuf = files.get('project.json')
  if (!projectBuf) throw badZip('项目包缺少 project.json')
  const rawProject = parseJsonBuffer(projectBuf, 'project.json')
  if (!isObj(rawProject)) throw badZip('project.json 格式错误')
  if (listProjects().length >= MAX_PROJECTS) throw fail(`最多保存 ${MAX_PROJECTS} 个项目，请先删除旧项目`, 400)

  const warnings = []
  let removedRefs = 0
  const stats = {
    libraryImported: 0,
    rolesImported: 0,
    uploadsImported: 0,
    historiesImported: 0,
    outputsImported: 0,
    outputsSkipped: 0,
    removedRefs: 0,
  }
  const warn = (message) => { if (warnings.length < 60) warnings.push(message) }

  // ---- 校验 & 规划（此时不写任何文件）----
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
        const original = safePart(key.slice(5))
        if (!original) throw badZip('素材文件名不合法')
        const targetName = uniqueChildName(root, original, reserved)
        reserved.add(targetName)
        libraryPlans.push({ category, kind: 'file', root, original, targetName, data: map.values().next().value })
      } else {
        const original = safePart(key.slice(4))
        if (!original) throw badZip('素材目录名不合法')
        const targetName = uniqueChildName(root, original, reserved)
        reserved.add(targetName)
        libraryPlans.push({ category, kind: 'folder', root, original, targetName, files: [...map.entries()] })
      }
    }
  }

  const rolesRoot = path.join(workbenchRoot(), 'roles')
  const roleGroups = new Map()
  for (const [name, data] of files.entries()) {
    if (!name.startsWith('roles/')) continue
    const parts = name.split('/')
    if (parts.length < 3) continue
    const sourceId = safePart(parts[1])
    if (!sourceId) throw badZip(`项目包内包含非法角色目录：${parts[1]}`)
    if (!roleGroups.has(sourceId)) roleGroups.set(sourceId, new Map())
    roleGroups.get(sourceId).set(parts.slice(2).join('/'), data)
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
      if (typeof role.name === 'string' && role.name.trim()) role.name = `${role.name.trim()}（导入）`
    } else {
      role.id = targetId
    }
    reservedRoleIds.add(targetId)
    rolePlans.push({ sourceId, targetId, role, files: map })
  }

  const uploadPlans = []
  for (const [name, data] of files.entries()) {
    if (!name.startsWith('refs/uploads/')) continue
    const base = safePart(name.slice('refs/uploads/'.length))
    if (!base) throw badZip('上传参考路径不合法')
    const ext = path.extname(base)
    const oldId = path.basename(base, ext)
    if (!oldId) continue
    const newId = `ref-${randomUUID()}`
    uploadPlans.push({ oldId, newId, ext: /^\.[A-Za-z0-9]{1,8}$/.test(ext) ? ext : '.png', data })
  }

  const outputPlans = []
  const outputRoot = outputsRoot()
  for (const [name, data] of files.entries()) {
    if (!name.startsWith('outputs/')) continue
    const rel = name.slice('outputs/'.length)
    const parts = rel.split('/')
    if (!rel || parts.some((p) => p === '' || p === '.' || p === '..')) throw badZip(`项目包包含非法输出路径：${name}`)
    const dest = path.resolve(outputRoot, ...parts)
    if (!isInside(outputRoot, dest)) throw badZip('项目包内的输出路径越界')
    outputPlans.push({ rel, dest, data })
  }

  const rawHistory = files.has('history.jsonl') ? parseHistoryJsonl(files.get('history.jsonl')) : []
  const historyPlans = []
  const historyIdMap = new Map()
  const usedHistoryIds = new Set()
  for (const record of rawHistory) {
    if (historyIdMap.has(record.id)) continue
    let nextId = ''
    do { nextId = `hist-${randomUUID().slice(0, 8)}` } while (usedHistoryIds.has(nextId) || findHistory(nextId))
    usedHistoryIds.add(nextId)
    historyIdMap.set(record.id, nextId)
    historyPlans.push({ oldId: record.id, newId: nextId, record })
  }

  // ---- 写入阶段：先快照，失败时整体回滚 ----
  const snapshots = []
  const snapshotSeen = new Set()
  function snapshotFile(file) {
    if (snapshotSeen.has(file)) return
    snapshotSeen.add(file)
    const existed = existsSync(file)
    snapshots.push({ file, existed, data: existed ? readFileSync(file) : null })
  }
  const createdPaths = []
  const snap = (p) => createdPaths.push(p)
  const libraryMap = new Map()
  const uploadMap = new Map()
  const roleMap = new Map()
  snapshotFile(path.join(workbenchRoot(), 'projects.json'))
  if (historyPlans.length) snapshotFile(path.join(workbenchRoot(), 'history.jsonl'))

  function rewriteRef(ref) {
    if (!ref || typeof ref !== 'object') return null
    const out = { ...ref }
    if (out.type === 'library') {
      const category = String(out.category || '')
      const id = String(out.id || '')
      const mapped = libraryMap.get(`${category}|${id}`)
      if (mapped) {
        out.id = mapped.id
        if (mapped.file) out.file = mapped.file
        return out
      }
      if (getEntry(category, id)) return out
      removedRefs++
      warn(`已移除失效的素材引用：${category}/${id}`)
      return null
    }
    if (out.type === 'role') {
      const roleId = String(out.roleId || out.id || '')
      if (roleMap.has(roleId)) {
        out.roleId = roleMap.get(roleId)
        return out
      }
      if (roleId && getRole(roleId)) return out
      removedRefs++
      warn(`已移除失效的角色引用：${roleId || '未知角色'}`)
      return null
    }
    if (out.type === 'upload') {
      const tmpId = String(out.tmpId || out.id || '')
      if (uploadMap.has(tmpId)) {
        out.tmpId = uploadMap.get(tmpId)
        if (out.id) out.id = uploadMap.get(tmpId)
        return out
      }
      let exists = null
      try { exists = tmpId ? tempRefFile(tmpId) : null } catch { exists = null }
      if (exists) return out
      removedRefs++
      warn(`已移除失效的上传参考：${tmpId || '未知文件'}`)
      return null
    }
    if (out.type === 'history') {
      const hid = String(out.historyId || out.id || '')
      if (historyIdMap.has(hid)) {
        out.historyId = historyIdMap.get(hid)
        return out
      }
      if (hid && findHistory(hid)) return out
      removedRefs++
      warn(`已移除失效的历史引用：${hid || '未知结果'}`)
      return null
    }
    return out
  }

  function rewriteRefs(list) {
    const out = []
    for (const ref of Array.isArray(list) ? list : []) {
      const next = rewriteRef(ref)
      if (next) out.push(next)
    }
    return out
  }

  try {
    // 1. 素材库
    for (const plan of libraryPlans) {
      mkdirSync(plan.root, { recursive: true })
      if (plan.kind === 'file') {
        const dest = path.join(plan.root, plan.targetName)
        snap(dest)
        writeFileSync(dest, plan.data)
        stats.libraryImported++
      } else {
        const targetDir = path.join(plan.root, plan.targetName)
        snap(targetDir)
        for (const [rel, data] of plan.files) writeRel(targetDir, rel, data)
        stats.libraryImported++
        libraryMap.set(`${plan.category}|${plan.original}`, { id: plan.targetName, file: '' })
      }
    }
    if (libraryPlans.length) invalidateLibrary()
    if (libraryPlans.some((p) => p.kind === 'file')) {
      invalidateLibrary()
      const scanned = scanAll(true)
      for (const plan of libraryPlans) {
        if (plan.kind !== 'file') continue
        const entries = scanned[plan.category] || []
        const entry = entries.find((e) => e.kind === 'file' && (e.file === plan.targetName || e.cover === plan.targetName))
        const targetId = entry ? entry.id : path.basename(plan.targetName, path.extname(plan.targetName))
        const stem = path.basename(plan.original, path.extname(plan.original))
        const mapped = { id: targetId, file: plan.targetName }
        libraryMap.set(`${plan.category}|${stem}`, mapped)
        libraryMap.set(`${plan.category}|${plan.original}`, mapped)
      }
    }

    // 2. 上传参考
    if (uploadPlans.length) ensureDirs()
    for (const plan of uploadPlans) {
      const dest = path.join(tmpRoot(), `${plan.newId}${plan.ext}`)
      mkdirSync(path.dirname(dest), { recursive: true })
      snap(dest)
      writeFileSync(dest, plan.data, { mode: 0o600 })
      uploadMap.set(plan.oldId, plan.newId)
      stats.uploadsImported++
    }

    // 3. 输出图片
    if (outputPlans.length) mkdirSync(outputRoot, { recursive: true })
    for (const plan of outputPlans) {
      if (existsSync(plan.dest)) {
        stats.outputsSkipped++
        continue
      }
      mkdirSync(path.dirname(plan.dest), { recursive: true })
      snap(plan.dest)
      writeFileSync(plan.dest, plan.data)
      stats.outputsImported++
    }

    // 4. 角色
    for (const plan of rolePlans) {
      roleMap.set(plan.sourceId, plan.targetId)
      const role = plan.role
      if (role.defaultOutfitId) {
        const mapped = libraryMap.get(`outfits|${role.defaultOutfitId}`)
        if (mapped) role.defaultOutfitId = mapped.id
        else if (!getEntry('outfits', role.defaultOutfitId)) role.defaultOutfitId = ''
      }
      plan.files.set('role.json', Buffer.from(`${JSON.stringify(role, null, 2)}\n`, 'utf8'))
      const targetDir = path.join(rolesRoot, plan.targetId)
      if (!isInside(rolesRoot, targetDir)) throw badZip('角色目录路径越界')
      snap(targetDir)
      for (const [rel, data] of plan.files) writeRel(targetDir, rel, data)
      stats.rolesImported++
    }
    if (rolePlans.length) invalidateRoleSummaries()

    // 5. 历史记录
    if (historyPlans.length) {
      const records = historyPlans.map((plan) => {
        const record = { ...plan.record, id: plan.newId }
        if (Array.isArray(record.requestRefs)) record.requestRefs = rewriteRefs(record.requestRefs)
        return record
      })
      const imported = importHistoryRecords(records)
      stats.historiesImported = imported.imported
    }

    // 6. 项目：重写所有引用
    const now = new Date().toISOString()
    const project = { ...rawProject }
    project.name = uniqueProjectName(rawProject.name)
    project.characterIds = []
    for (const rid of Array.isArray(rawProject.characterIds) ? rawProject.characterIds : []) {
      const key = String(rid || '')
      if (!key) continue
      const mapped = roleMap.get(key) || (getRole(key) ? key : '')
      if (mapped) {
        if (!project.characterIds.includes(mapped)) project.characterIds.push(mapped)
      } else {
        removedRefs++
        warn(`已移除失效的关联角色：${key}`)
      }
    }
    project.refs = rewriteRefs(rawProject.refs)
    project.outfitRef = rewriteRef(rawProject.outfitRef)
    project.createdAt = now
    project.updatedAt = now
    project.shots = (Array.isArray(rawProject.shots) ? rawProject.shots : []).map((rawShot) => {
      const shot = { ...rawShot }
      const shotTitle = String(rawShot.title || '未命名镜头')
      const roleIds = []
      for (const rid of Array.isArray(rawShot.roleIds) ? rawShot.roleIds : []) {
        const key = String(rid || '')
        if (!key) continue
        const mapped = roleMap.get(key) || (getRole(key) ? key : '')
        if (mapped) {
          if (!roleIds.includes(mapped)) roleIds.push(mapped)
        } else {
          removedRefs++
          warn(`镜头「${shotTitle}」的角色引用缺失，已清除`)
        }
      }
      shot.roleIds = roleIds
      shot.refs = rewriteRefs(rawShot.refs)
      shot.outfitRef = rewriteRef(rawShot.outfitRef)
      const mapHistory = (id) => {
        const key = String(id || '')
        if (!key) return ''
        if (historyIdMap.has(key)) return historyIdMap.get(key)
        if (findHistory(key)) return key
        return ''
      }
      const oldHistoryId = shot.historyId
      const oldFinalId = shot.finalHistoryId
      const oldCandidates = Array.isArray(shot.candidateHistoryIds) ? shot.candidateHistoryIds : []
      const historyId = mapHistory(oldHistoryId)
      const finalHistoryId = mapHistory(oldFinalId)
      if (oldHistoryId && !historyId) warn(`镜头「${shot.title || '未命名镜头'}」的历史结果缺失，已清除`)
      if (oldFinalId && !finalHistoryId) warn(`镜头「${shot.title || '未命名镜头'}」的定稿结果缺失，已清除定稿`)
      const candidates = []
      for (const cid of oldCandidates.concat([oldHistoryId, oldFinalId]).filter(Boolean)) {
        const mapped = mapHistory(cid)
        if (mapped && !candidates.includes(mapped)) candidates.push(mapped)
      }
      shot.historyId = historyId
      shot.finalHistoryId = finalHistoryId
      shot.candidateHistoryIds = candidates
      if (shot.status === 'running') shot.status = historyId ? 'done' : 'planned'
      if (shot.status === 'done' && !historyId && !finalHistoryId) shot.status = 'planned'
      if (shot.status === 'skipped' && !historyId) shot.status = 'planned'
      return shot
    })
    stats.removedRefs = removedRefs
    const created = createProject(project)
    if (removedRefs > 0) warn(`导入时移除了 ${removedRefs} 个失效引用`)
    return {
      ok: true,
      project: created,
      items: listProjects(),
      warnings,
      ...stats,
      manifest: { exportedAt: manifest.exportedAt || '', appVersion: manifest.appVersion || '' },
    }
  } catch (e) {
    for (const target of createdPaths.reverse()) {
      try { rmSync(target, { recursive: true, force: true }) } catch { /* 回滚尽力而为 */ }
    }
    for (const snapItem of snapshots.reverse()) {
      try {
        if (snapItem.existed) {
          mkdirSync(path.dirname(snapItem.file), { recursive: true })
          writeFileSync(snapItem.file, snapItem.data)
        } else {
          rmSync(snapItem.file, { force: true })
        }
      } catch { /* ignore */ }
    }
    invalidateLibrary()
    invalidateRoleSummaries()
    invalidateHistoryCache()
    invalidateProjectsCache()
    throw e
  }
}
