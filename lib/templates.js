/**
 * 提示词模板收藏：<DSH_HOME>/image-studio/workbench/prompt-templates.json
 *
 * 模板只保存提示词与常用生成参数，不保存任何图片或 API Key。
 */
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'

const MAX_TEMPLATES = 300
const MAX_PROMPT_CHARS = 4000
const MAX_NAME_CHARS = 80

function filePath() {
  return path.join(workbenchRoot(), 'prompt-templates.json')
}

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function text(v, max) { return typeof v === 'string' ? v.slice(0, max) : '' }

function normalizeTemplate(raw, fallbackId = '') {
  const r = isObj(raw) ? raw : {}
  const now = new Date().toISOString()
  const prompt = text(r.prompt, MAX_PROMPT_CHARS).trim()
  const name = text(r.name, MAX_NAME_CHARS).trim() || (prompt ? prompt.slice(0, 24) : '未命名模板')
  return {
    id: text(r.id, 80) || fallbackId || `tpl-${randomUUID().slice(0, 8)}`,
    name,
    mode: text(r.mode, 40).trim() || 'free',
    prompt,
    style: text(r.style, 80).trim(),
    aspect: text(r.aspect, 20).trim(),
    resolution: text(r.resolution, 20).trim(),
    favorite: r.favorite === true,
    createdAt: text(r.createdAt, 40) || now,
    updatedAt: text(r.updatedAt, 40) || now,
  }
}

let cache = { path: '', sig: '', items: null }
let lastLoadWarning = ''

function fileSignature(file) {
  try {
    const st = statSync(file)
    return `${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return 'missing'
  }
}

function preserveCorrupt(file) {
  try {
    if (!existsSync(file)) return ''
    const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)
    const backup = `${file}.corrupt-${stamp}-${process.pid}`
    copyFileSync(file, backup)
    restrictFilePermissions(backup)
    return backup
  } catch {
    return ''
  }
}

export function getTemplatesLoadWarning() { return lastLoadWarning }

export function invalidateTemplatesCache() {
  cache = { path: '', sig: '', items: null }
  lastLoadWarning = ''
}

export function __resetTemplatesCacheForTest() { invalidateTemplatesCache() }

function readAll() {
  const file = filePath()
  const sig = fileSignature(file)
  if (cache.items && cache.path === file && cache.sig === sig) return cache.items.slice()
  if (sig === 'missing') {
    cache = { path: file, sig, items: [] }
    lastLoadWarning = ''
    return []
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(raw)) throw new Error('模板文件不是数组')
    const items = raw.slice(0, MAX_TEMPLATES).map((item, index) => normalizeTemplate(item, `tpl-legacy-${index}`))
    cache = { path: file, sig, items }
    lastLoadWarning = ''
    return items.slice()
  } catch (e) {
    const backup = preserveCorrupt(file)
    lastLoadWarning = backup
      ? `模板文件无法读取或解析，已保留损坏副本：${backup}`
      : `模板文件无法读取或解析：${String(e?.message || e)}`
    cache = { path: file, sig, items: [] }
    return []
  }
}

function writeAll(items) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = filePath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(items, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
  cache = { path: file, sig: fileSignature(file), items: items.slice() }
  lastLoadWarning = ''
}

function sortTemplates(items) {
  return items.slice().sort((a, b) => {
    const fav = Number(b.favorite) - Number(a.favorite)
    if (fav !== 0) return fav
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  })
}

export function listTemplates() {
  return sortTemplates(readAll())
}

/** 备份导出用：返回全部模板（规范化后）。 */
export function exportTemplates() {
  return sortTemplates(readAll())
}

/** 备份导入用：按 id 合并，冲突的模板生成新 id 并追加（导入）。 */
export function importTemplates(records = []) {
  const list = Array.isArray(records) ? records : []
  const all = readAll()
  const ids = new Set(all.map((t) => t.id))
  let imported = 0
  let skipped = 0
  for (const raw of list) {
    if (!isObj(raw)) { skipped++; continue }
    if (all.length >= MAX_TEMPLATES) { skipped++; continue }
    const item = normalizeTemplate(raw)
    if (!item.prompt) { skipped++; continue }
    if (ids.has(item.id)) {
      do { item.id = `tpl-${randomUUID().slice(0, 8)}` } while (ids.has(item.id))
      if (item.name) item.name = `${item.name}（导入）`
    }
    all.push(item)
    ids.add(item.id)
    imported++
  }
  if (imported > 0) writeAll(all)
  return { imported, skipped, total: all.length }
}

export function createTemplate(input = {}) {
  const prompt = text(input.prompt, MAX_PROMPT_CHARS).trim()
  if (!prompt) throw fail('提示词不能为空')
  const items = readAll()
  if (items.length >= MAX_TEMPLATES) throw fail(`提示词模板最多保存 ${MAX_TEMPLATES} 个`, 413)
  const now = new Date().toISOString()
  const template = normalizeTemplate({
    ...input,
    id: `tpl-${randomUUID().slice(0, 8)}`,
    prompt,
    name: text(input.name, MAX_NAME_CHARS).trim() || prompt.slice(0, 24),
    favorite: input.favorite === true,
    createdAt: now,
    updatedAt: now,
  })
  items.push(template)
  writeAll(items)
  return template
}

export function updateTemplate(id, input = {}) {
  const items = readAll()
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) throw fail('模板不存在', 404)
  const current = items[index]
  const next = normalizeTemplate({
    ...current,
    ...input,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  })
  if (input.prompt !== undefined && text(input.prompt, MAX_PROMPT_CHARS).trim() === '') {
    throw fail('提示词不能为空')
  }
  items[index] = next
  writeAll(items)
  return next
}

export function deleteTemplate(id) {
  const items = readAll()
  const next = items.filter((item) => item.id !== id)
  if (next.length === items.length) throw fail('模板不存在', 404)
  writeAll(next)
  return { ok: true, id }
}

export function setTemplateFavorite(id, favorite) {
  const items = readAll()
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) throw fail('模板不存在', 404)
  items[index] = {
    ...items[index],
    favorite: favorite === true,
    updatedAt: new Date().toISOString(),
  }
  writeAll(items)
  return items[index]
}
