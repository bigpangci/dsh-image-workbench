/**
 * 本地素材库：兼容读取 dsh-image-studio 的 library/<category> 结构。
 *
 *   <库目录>/<条目名>/entry.json + 若干参考图
 *   <库目录>/<条目名>/若干参考图（无 entry.json）
 *   <库目录>/<散图>.png
 *
 * 支持读取旧素材库、「素材创作」保存新条目（服饰 / 发型 / 姿势 / 场景 / 道具），
 * 以及自定义素材库根目录。
 */
import {
  copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { isInside, libraryRoot, storageInfo, studioRoot } from './paths.js'
import { removeLibraryRefsFromProjects } from './project-refs.js'

export const CATEGORIES = ['characters', 'outfits', 'scenes', 'props', 'hairs', 'poses']
export const CATEGORY_LABEL = { characters: '人物', outfits: '服饰', scenes: '场景', props: '道具', hairs: '发型', poses: '姿势' }
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif']
const META = 'entry.json'
const CACHE_TTL_MS = 15_000

const isImage = (f) => IMAGE_EXT.includes(path.extname(f).toLowerCase())
const natural = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

export function mimeOf(file) {
  const ext = path.extname(file).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.gif') return 'image/gif'
  return 'application/octet-stream'
}

/** 按文件头判断图片类型，返回扩展名；不是图片返回空串。 */
export function sniffImage(buf) {
  if (!buf || buf.length < 12) return ''
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg'
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return '.webp'
  if (buf.toString('ascii', 0, 3) === 'GIF') return '.gif'
  return ''
}

let legacyDirsCache = { path: '', sig: '', dirs: null }

function legacyFileSignature(file) {
  try {
    const st = statSync(file)
    return `${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return 'missing'
  }
}

/** 读取旧插件的 config.json 以获得用户自定义的库目录（不读取新插件自己的 workbench/config.json）。 */
function legacyDirs() {
  const file = path.join(studioRoot(), 'config.json')
  const sig = legacyFileSignature(file)
  if (legacyDirsCache.dirs && legacyDirsCache.path === file && legacyDirsCache.sig === sig) return legacyDirsCache.dirs
  if (sig === 'missing') {
    legacyDirsCache = { path: file, sig, dirs: {} }
    return {}
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    const dirs = raw && typeof raw.dirs === 'object' && raw.dirs ? raw.dirs : {}
    legacyDirsCache = { path: file, sig, dirs }
    return dirs
  } catch {
    legacyDirsCache = { path: file, sig, dirs: {} }
    return {}
  }
}

export function categoryDir(category) {
  if (!CATEGORIES.includes(category)) {
    const err = new Error(`未知的库：${String(category)}`)
    err.status = 400
    throw err
  }
  // 在设置页显式指定了素材库目录时，优先于旧插件按分类的 dirs 配置。
  if (!storageInfo().overrides.libraryDir) {
    const custom = legacyDirs()[category]
    if (typeof custom === 'string' && custom.trim() !== '') return path.resolve(custom.trim())
  }
  return path.join(libraryRoot(), category)
}

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')
const strList = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,，、\n]/) : [])
  .map((s) => String(s).trim()).filter(Boolean).slice(0, 30)

function readMeta(dir) {
  try {
    const parsed = JSON.parse(readFileSync(path.join(dir, META), 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch { return {} }
}

function statImage(dir, file) {
  try {
    const st = statSync(path.join(dir, file))
    return st.isFile() ? { file, size: st.size, mtime: st.mtimeMs } : null
  } catch { return null }
}

function normalizeSource(src) {
  if (!src || typeof src !== 'object') return null
  const out = {}
  const historyId = text(src.historyId, 120).trim()
  const projectId = text(src.projectId, 80).trim()
  const shotId = text(src.shotId, 80).trim()
  const projectName = text(src.projectName, 120).trim()
  const shotTitle = text(src.shotTitle, 120).trim()
  if (historyId) out.historyId = historyId
  if (projectId) out.projectId = projectId
  if (shotId) out.shotId = shotId
  if (projectName) out.projectName = projectName
  if (shotTitle) out.shotTitle = shotTitle
  return Object.keys(out).length ? out : null
}

function imageTimeRange(images) {
  const times = (images || []).map((i) => Number(i && i.mtime) || 0).filter((n) => n > 0)
  if (!times.length) return { created: '', updated: '' }
  return {
    created: new Date(Math.min(...times)).toISOString(),
    updated: new Date(Math.max(...times)).toISOString(),
  }
}

function folderEntry(category, root, dirName) {
  const dir = path.join(root, dirName)
  const meta = readMeta(dir)
  let files = []
  try { files = readdirSync(dir).filter((f) => !f.startsWith('.') && isImage(f)) } catch { /* ignore */ }
  files.sort((a, b) => natural.compare(a, b))
  let images = files.map((f) => statImage(dir, f)).filter(Boolean)
  const cover = typeof meta.cover === 'string' && images.some((i) => i.file === meta.cover) ? meta.cover : (images[0]?.file ?? '')
  if (cover) images = [images.find((i) => i.file === cover), ...images.filter((i) => i.file !== cover)]
  const timeRange = imageTimeRange(images)
  const createdAt = text(meta.createdAt, 40) || timeRange.created
  const updatedAt = text(meta.updatedAt, 40) || timeRange.updated
  return {
    id: dirName,
    category,
    kind: 'folder',
    name: text(meta.name, 80).trim() || dirName,
    aliases: strList(meta.aliases),
    tags: strList(meta.tags),
    description: text(meta.description, 4000),
    persona: text(meta.persona, 8000),
    traits: text(meta.traits, 2000),
    defaultOutfit: text(meta.defaultOutfit, 120),
    assetType: text(meta.assetType, 40),
    favorite: meta.favorite === true,
    lastUsedAt: text(meta.lastUsedAt, 40),
    usageCount: Math.max(0, Math.round(Number(meta.usageCount) || 0)),
    createdAt,
    updatedAt,
    pieces: Array.isArray(meta.pieces) ? meta.pieces.slice(0, 40) : [],
    source: normalizeSource(meta.source),
    cover,
    images,
  }
}

function fileEntry(category, root, file, id) {
  const img = statImage(root, file)
  if (!img) return null
  const iso = Number(img.mtime) ? new Date(img.mtime).toISOString() : ''
  return {
    id,
    category,
    kind: 'file',
    name: path.basename(file, path.extname(file)),
    aliases: [],
    tags: [],
    description: '',
    persona: '',
    traits: '',
    defaultOutfit: '',
    assetType: '',
    favorite: false,
    lastUsedAt: '',
    usageCount: 0,
    createdAt: iso,
    updatedAt: iso,
    pieces: [],
    source: null,
    cover: file,
    images: [img],
    file,
  }
}

function scanCategory(category) {
  const root = categoryDir(category)
  let names = []
  try {
    mkdirSync(root, { recursive: true })
    names = readdirSync(root, { withFileTypes: true })
  } catch { return [] }
  const folders = new Set()
  const entries = []
  const usedIds = new Set()
  for (const d of names) {
    if (d.name.startsWith('.')) continue
    if (d.isDirectory()) {
      folders.add(d.name)
      entries.push(folderEntry(category, root, d.name))
      usedIds.add(d.name)
    }
  }
  for (const d of names) {
    if (d.name.startsWith('.') || !d.isFile() || !isImage(d.name)) continue
    const stem = path.basename(d.name, path.extname(d.name))
    const id = folders.has(stem) || usedIds.has(stem) ? d.name : stem
    const e = fileEntry(category, root, d.name, id)
    if (e) {
      entries.push(e)
      usedIds.add(id)
    }
  }
  entries.sort((a, b) => natural.compare(a.name, b.name))
  return entries
}

let cache = null
let cacheAt = 0

export function invalidateLibrary() {
  cache = null
  legacyDirsCache = { path: '', sig: '', dirs: null }
}

export function scanAll(force = false) {
  if (!force && cache !== null && Date.now() - cacheAt < CACHE_TTL_MS) return cache
  const out = {}
  for (const c of CATEGORIES) {
    try { out[c] = scanCategory(c) } catch { out[c] = [] }
  }
  cache = out
  cacheAt = Date.now()
  return out
}

export function getEntry(category, id) {
  if (!CATEGORIES.includes(category)) return null
  return (scanAll()[category] || []).find((e) => e.id === id) || null
}

/** 安全解析某个条目下的图片绝对路径；失败返回 null。 */
export function imagePath(category, id, file) {
  if (!CATEGORIES.includes(category)) return null
  if (typeof id !== 'string' || id === '' || id === '.' || id === '..' || /[\\/]/.test(id)) return null
  const root = categoryDir(category)
  const entry = getEntry(category, id)
  let abs = null
  if (entry && entry.kind === 'folder') {
    const f = typeof file === 'string' && file !== '' ? file : entry.cover
    if (typeof f !== 'string' || f === '' || f === '.' || f === '..' || /[\\/]/.test(f)) return null
    abs = path.join(root, id, f)
  } else if (entry && entry.kind === 'file') {
    abs = path.join(root, entry.file)
  } else {
    // 兜底：允许直接传文件名，限制在库根目录内
    const f = typeof file === 'string' && file !== '' ? file : id
    if (typeof f !== 'string' || f === '' || f === '.' || f === '..' || /[\\/]/.test(f)) return null
    abs = path.join(root, f)
  }
  if (!existsSync(abs) || !isInside(root, abs)) return null
  return abs
}

/** 给提示词和 UI 用的简短外观描述。 */
export function describeEntry(entry) {
  const parts = []
  if (entry.description) parts.push(entry.description)
  if (entry.traits) parts.push(`神态/特点：${entry.traits}`)
  if (entry.defaultOutfit) parts.push(`默认服饰：${entry.defaultOutfit}`)
  return parts.join('；').slice(0, 360)
}

function summaryEntry(category, e) {
  const coverImage = e.images.find((i) => i.file === e.cover) || e.images[0] || null
  return {
    id: e.id,
    category,
    kind: e.kind,
    name: e.name,
    aliases: e.aliases,
    tags: e.tags,
    description: e.description,
    traits: e.traits,
    defaultOutfit: e.defaultOutfit,
    assetType: e.assetType || '',
    favorite: e.favorite === true,
    lastUsedAt: e.lastUsedAt || '',
    usageCount: Number(e.usageCount) || 0,
    createdAt: e.createdAt || '',
    updatedAt: e.updatedAt || '',
    source: e.source || null,
    cover: e.cover,
    imageCount: e.images.length,
    images: coverImage ? [{ file: coverImage.file, size: coverImage.size }] : [],
  }
}

export function compactLibrary() {
  const lib = scanAll()
  return Object.fromEntries(CATEGORIES.map((c) => [c, (lib[c] || []).map((e) => ({
    id: e.id,
    category: c,
    kind: e.kind,
    name: e.name,
    aliases: e.aliases,
    tags: e.tags,
    description: e.description,
    traits: e.traits,
    defaultOutfit: e.defaultOutfit,
    assetType: e.assetType || '',
    favorite: e.favorite === true,
    lastUsedAt: e.lastUsedAt || '',
    usageCount: Number(e.usageCount) || 0,
    createdAt: e.createdAt || '',
    updatedAt: e.updatedAt || '',
    pieces: e.pieces || [],
    source: e.source || null,
    cover: e.cover,
    images: e.images.map((i) => ({ file: i.file, size: i.size })),
  }))]))
}

function libraryMatchesQuery(entry, query) {
  if (!query) return true
  const hay = [entry.id, entry.name, ...(entry.aliases || []), ...(entry.tags || []), entry.description, entry.defaultOutfit]
    .join(' ').toLowerCase()
  return hay.includes(query)
}

function sortLibraryEntries(entries, sort) {
  const time = (value) => {
    const n = Date.parse(value || '')
    return Number.isFinite(n) ? n : 0
  }
  const list = entries.slice()
  if (sort === 'updated') {
    list.sort((a, b) => (time(b.updatedAt) - time(a.updatedAt)) || natural.compare(a.name, b.name))
  } else if (sort === 'created') {
    list.sort((a, b) => (time(b.createdAt) - time(a.createdAt)) || natural.compare(a.name, b.name))
  } else if (sort === 'recent') {
    list.sort((a, b) => (time(b.lastUsedAt) - time(a.lastUsedAt)) || (time(b.updatedAt) - time(a.updatedAt)) || natural.compare(a.name, b.name))
  } else {
    list.sort((a, b) => natural.compare(a.name, b.name))
  }
  return list
}

/** 素材库摘要 + 服务端搜索/筛选/排序/分页；不返回全部图片元数据与部件明细。 */
export function queryLibrary({
  query = '', category = '', tag = '', favorite = false, sort = 'name', limit = 120, offset = 0,
} = {}) {
  const q = String(query || '').trim().toLowerCase()
  const tagKey = String(tag || '').trim().toLowerCase()
  const favOnly = favorite === true || favorite === '1' || favorite === 'true'
  const catFilter = category && CATEGORIES.includes(category) ? category : ''
  const sortKey = ['name', 'updated', 'created', 'recent'].includes(sort) ? sort : 'name'
  const lib = scanAll()
  const safeLimit = Math.max(1, Math.min(500, Math.round(Number(limit) || 120)))
  const safeOffset = Math.max(0, Math.round(Number(offset) || 0))
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]))
  const matched = []
  let favoriteCount = 0
  for (const c of CATEGORIES) {
    for (const e of lib[c] || []) {
      if (!libraryMatchesQuery(e, q)) continue
      if (e.favorite) favoriteCount++
      if (favOnly && !e.favorite) continue
      counts[c] = (counts[c] || 0) + 1
      matched.push(e)
    }
  }
  const tagCounts = new Map()
  for (const e of matched) {
    if (catFilter && e.category !== catFilter) continue
    for (const raw of e.tags || []) {
      const name = String(raw || '').trim()
      if (!name) continue
      const key = name.toLowerCase()
      const current = tagCounts.get(key)
      if (current) current.count++
      else tagCounts.set(key, { name, count: 1 })
    }
  }
  const filtered = matched.filter((e) => {
    if (catFilter && e.category !== catFilter) return false
    if (tagKey && !(e.tags || []).some((t) => String(t).trim().toLowerCase() === tagKey)) return false
    return true
  })
  const sorted = sortLibraryEntries(filtered, sortKey)
  const items = sorted.slice(safeOffset, safeOffset + safeLimit).map((e) => summaryEntry(e.category, e))
  const tags = [...tagCounts.values()]
    .sort((a, b) => (b.count - a.count) || natural.compare(a.name, b.name))
    .slice(0, 40)
  return { items, total: filtered.length, limit: safeLimit, offset: safeOffset, counts, favoriteCount, tags }
}

/** 文件夹/文件名清洗：去掉 Windows 非法字符与首尾点空格。 */
function safeName(name) {
  const cleaned = String(name ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 80)
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(cleaned)) return `${cleaned}_`
  return cleaned
}

function decodeImageDataUrl(dataUrl) {
  const raw = String(dataUrl || '')
  const m = /^data:([^;,]+)?;base64,(.*)$/s.exec(raw)
  if (!m) {
    const err = new Error('图片数据不是合法的 base64 data URL')
    err.status = 400
    throw err
  }
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length === 0) {
    const err = new Error('图片内容为空')
    err.status = 400
    throw err
  }
  if (buf.length > 30 * 1024 * 1024) {
    const err = new Error('单张图片不能超过 30MB')
    err.status = 413
    throw err
  }
  const ext = sniffImage(buf)
  if (!ext) {
    const err = new Error('只支持 PNG / JPEG / WebP / GIF 图片')
    err.status = 400
    throw err
  }
  return { buf, ext }
}

/** 保存一条本地素材（素材创作/提取结果）。 */
export function saveEntry({ category, name, tags, description, images, pieces, assetType, source } = {}) {
  if (!CATEGORIES.includes(category)) {
    const err = new Error(`未知的库：${String(category)}`)
    err.status = 400
    throw err
  }
  const title = text(name, 80).trim() || `${CATEGORY_LABEL[category]}-${Date.now()}`
  const root = categoryDir(category)
  mkdirSync(root, { recursive: true })
  const base = safeName(title) || 'asset'
  let dirName = base
  let n = 2
  while (existsSync(path.join(root, dirName))) dirName = `${base}-${n++}`
  const dir = path.join(root, dirName)
  mkdirSync(dir, { recursive: true })

  const list = Array.isArray(images) ? images.slice(0, 12) : []
  if (list.length === 0) {
    const err = new Error('至少需要一张图片')
    err.status = 400
    throw err
  }
  const written = []
  for (let i = 0; i < list.length; i++) {
    const { buf, ext } = decodeImageDataUrl(list[i] && list[i].dataUrl)
    const fileName = `${String(i + 1).padStart(2, '0')}${ext === '.jpg' ? '.jpg' : ext}`
    writeFileSync(path.join(dir, fileName), buf)
    written.push({ file: fileName, name: text(list[i] && list[i].name, 80).trim() || `图 ${i + 1}` })
  }
  const now = new Date().toISOString()
  const meta = {
    name: title,
    aliases: [],
    tags: strList(tags),
    description: text(description, 4000),
    persona: '',
    traits: '',
    defaultOutfit: '',
    situationOutfits: {},
    assetType: text(assetType, 40),
    favorite: false,
    lastUsedAt: '',
    usageCount: 0,
    cover: written[0].file,
    pieces: Array.isArray(pieces) && pieces.length
      ? pieces.slice(0, 20).map((p, i) => ({
        name: text(p && p.name, 80).trim() || written[i]?.name || `部件 ${i + 1}`,
        label: text(p && p.label, 40).trim(),
        box: p && p.box && typeof p.box === 'object' ? p.box : undefined,
        cutout: !!(p && p.cutout),
      }))
      : written.map((w) => ({ name: w.name })),
    createdAt: now,
    updatedAt: now,
    source: normalizeSource(source),
  }
  writeFileSync(path.join(dir, 'entry.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  invalidateLibrary()
  return {
    id: dirName,
    category,
    name: title,
    tags: meta.tags,
    description: meta.description,
    assetType: meta.assetType,
    favorite: meta.favorite,
    lastUsedAt: meta.lastUsedAt,
    usageCount: meta.usageCount,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    pieces: meta.pieces,
    source: meta.source || null,
    cover: meta.cover,
    images: written,
  }
}

/** 直接从已有图片文件保存本地素材，避免把输出图再转成 base64 来回拷贝。 */
export function saveEntryFromFile({ category, name, tags, description, assetType, source, file, ext } = {}) {
  if (!CATEGORIES.includes(category)) {
    const err = new Error(`未知的库：${String(category)}`)
    err.status = 400
    throw err
  }
  if (typeof file !== 'string' || !existsSync(file)) throw Object.assign(new Error('源图片不存在'), { status: 404 })
  const buf = readFileSync(file)
  const realExt = sniffImage(buf) || (typeof ext === 'string' ? ext.toLowerCase() : '')
  if (!realExt) throw Object.assign(new Error('图片格式不支持'), { status: 400 })
  const title = text(name, 80).trim() || `${CATEGORY_LABEL[category]}-${Date.now()}`
  const root = categoryDir(category)
  mkdirSync(root, { recursive: true })
  const base = safeName(title) || 'asset'
  let dirName = base
  let n = 2
  while (existsSync(path.join(root, dirName))) dirName = `${base}-${n++}`
  const dir = path.join(root, dirName)
  mkdirSync(dir, { recursive: true })
  const fileName = `01${realExt === '.jpeg' ? '.jpg' : realExt}`
  copyFileSync(file, path.join(dir, fileName))
  const now = new Date().toISOString()
  const meta = {
    name: title,
    aliases: [],
    tags: strList(tags),
    description: text(description, 4000),
    persona: '',
    traits: '',
    defaultOutfit: '',
    situationOutfits: {},
    assetType: text(assetType, 40),
    favorite: false,
    lastUsedAt: '',
    usageCount: 0,
    cover: fileName,
    pieces: [{ name: title }],
    createdAt: now,
    updatedAt: now,
    source: normalizeSource(source),
  }
  writeFileSync(path.join(dir, 'entry.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  invalidateLibrary()
  return {
    id: dirName,
    category,
    name: title,
    tags: meta.tags,
    description: meta.description,
    assetType: meta.assetType,
    favorite: meta.favorite,
    lastUsedAt: meta.lastUsedAt,
    usageCount: meta.usageCount,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    pieces: meta.pieces,
    source: meta.source || null,
    cover: fileName,
    images: [{ file: fileName, name: title }],
  }
}

function movePath(src, target) {
  try {
    renameSync(src, target)
    return
  } catch (e) {
    if (!e || !['EXDEV', 'EPERM', 'EACCES'].includes(e.code)) throw e
  }
  try {
    copyPath(src, target)
    rmSync(src, { recursive: true, force: true })
  } catch (copyErr) {
    try { rmSync(target, { recursive: true, force: true }) } catch { /* ignore */ }
    throw copyErr
  }
}

/** 散图第一次被管理操作命中时，自动升级为带 entry.json 的文件夹素材。 */
function ensureFolderEntry(category, entry) {
  if (!entry || entry.kind !== 'file') return entry
  const root = categoryDir(category)
  const src = path.join(root, entry.file)
  if (!isInside(root, src) || !existsSync(src)) throw Object.assign(new Error('素材不存在'), { status: 404 })
  const ext = path.extname(entry.file).toLowerCase()
  const base = safeName(entry.name) || safeName(entry.id) || 'asset'
  let dirName = base
  let n = 2
  while (existsSync(path.join(root, dirName))) dirName = `${base}-${n++}`
  const dir = path.join(root, dirName)
  if (!isInside(root, dir)) throw Object.assign(new Error('非法路径'), { status: 400 })
  const fileName = `01${ext === '.jpeg' ? '.jpg' : ext}`
  mkdirSync(dir, { recursive: true })
  try {
    movePath(src, path.join(dir, fileName))
    const timeRange = imageTimeRange(entry.images)
    const now = new Date().toISOString()
    const meta = {
      name: entry.name || base,
      aliases: [],
      tags: entry.tags || [],
      description: entry.description || '',
      persona: '',
      traits: '',
      defaultOutfit: '',
      situationOutfits: {},
      assetType: entry.assetType || '',
      favorite: entry.favorite === true,
      lastUsedAt: entry.lastUsedAt || '',
      usageCount: Number(entry.usageCount) || 0,
      cover: fileName,
      pieces: [{ name: path.basename(entry.file, ext), label: '' }],
      createdAt: entry.createdAt || timeRange.created || now,
      updatedAt: now,
      source: normalizeSource(entry.source),
    }
    writeFileSync(path.join(dir, META), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  } catch (e) {
    try {
      const moved = path.join(dir, fileName)
      if (existsSync(moved) && !existsSync(src)) movePath(moved, src)
      rmSync(dir, { recursive: true, force: true })
    } catch { /* ignore */ }
    throw e
  }
  invalidateLibrary()
  return folderEntry(category, root, dirName)
}

/** 更新素材元数据；散图会自动转为文件夹素材，支持跨分类移动、换封面与收藏。 */
export function updateEntry(category, id, patch = {}) {
  if (!CATEGORIES.includes(category)) throw Object.assign(new Error(`未知的库：${String(category)}`), { status: 400 })
  const found = getEntry(category, id)
  if (!found) throw Object.assign(new Error('素材不存在'), { status: 404 })
  const entry = found.kind === 'file' ? ensureFolderEntry(category, found) : found
  let currentCategory = category
  let currentId = entry.id
  let root = categoryDir(currentCategory)
  let dir = path.join(root, currentId)
  if (!isInside(root, dir)) throw Object.assign(new Error('非法路径'), { status: 400 })

  if (typeof patch.cover === 'string' && patch.cover.trim() !== '') {
    let files = []
    try { files = readdirSync(dir).filter((f) => !f.startsWith('.') && isImage(f)) } catch { /* ignore */ }
    if (!files.includes(patch.cover)) throw Object.assign(new Error('封面图片不存在'), { status: 400 })
  }

  if (typeof patch.category === 'string' && patch.category && patch.category !== currentCategory) {
    if (!CATEGORIES.includes(patch.category)) throw Object.assign(new Error(`未知的库：${String(patch.category)}`), { status: 400 })
    const targetRoot = categoryDir(patch.category)
    mkdirSync(targetRoot, { recursive: true })
    const baseId = safeName(currentId) || 'asset'
    let targetId = baseId
    let n = 2
    while (existsSync(path.join(targetRoot, targetId))) targetId = `${baseId}-${n++}`
    const targetDir = path.join(targetRoot, targetId)
    if (!isInside(targetRoot, targetDir)) throw Object.assign(new Error('非法路径'), { status: 400 })
    movePath(dir, targetDir)
    currentCategory = patch.category
    currentId = targetId
    root = targetRoot
    dir = targetDir
  }

  const meta = readMeta(dir)
  if (typeof patch.name === 'string' && patch.name.trim() !== '') meta.name = text(patch.name, 80).trim()
  if (patch.tags !== undefined) meta.tags = strList(patch.tags)
  if (typeof patch.description === 'string') meta.description = text(patch.description, 4000)
  if (patch.favorite !== undefined) meta.favorite = patch.favorite === true || patch.favorite === 'true'
  if (typeof patch.assetType === 'string') meta.assetType = text(patch.assetType, 40)
  if (typeof patch.cover === 'string' && patch.cover.trim() !== '') meta.cover = patch.cover
  if (Array.isArray(patch.pieces)) {
    meta.pieces = patch.pieces.slice(0, 20).map((p, i) => ({
      name: text(p && p.name, 80).trim() || `部件 ${i + 1}`,
      label: text(p && p.label, 40).trim(),
      box: p && p.box && typeof p.box === 'object' ? p.box : undefined,
      cutout: !!(p && p.cutout),
    }))
  }
  meta.updatedAt = new Date().toISOString()
  writeFileSync(path.join(dir, META), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  invalidateLibrary()
  return folderEntry(currentCategory, root, currentId)
}

/** 记录素材被用于创作的时间与次数（用于「最近使用」排序）。 */
export function markEntryUsed(category, id, at = new Date().toISOString()) {
  if (!CATEGORIES.includes(category)) throw Object.assign(new Error(`未知的库：${String(category)}`), { status: 400 })
  const found = getEntry(category, id)
  if (!found) throw Object.assign(new Error('素材不存在'), { status: 404 })
  const entry = found.kind === 'file' ? ensureFolderEntry(category, found) : found
  const root = categoryDir(category)
  const dir = path.join(root, entry.id)
  if (!isInside(root, dir)) throw Object.assign(new Error('非法路径'), { status: 400 })
  const meta = readMeta(dir)
  meta.lastUsedAt = typeof at === 'string' && at.trim() ? at : new Date().toISOString()
  meta.usageCount = Math.max(0, Math.round(Number(meta.usageCount) || 0)) + 1
  writeFileSync(path.join(dir, META), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  invalidateLibrary()
  return folderEntry(category, root, entry.id)
}

function copyPath(src, target) {
  const st = statSync(src)
  if (st.isDirectory()) cpSync(src, target, { recursive: true, errorOnExist: true, force: false })
  else copyFileSync(src, target)
}

/** 把素材移入回收站；跨盘（EXDEV）或无权限 rename 时回退为复制后删除。 */
export function moveEntryToTrash(src, target, rename = renameSync) {
  try {
    rename(src, target)
  } catch (e) {
    if (!e || !['EXDEV', 'EPERM', 'EACCES'].includes(e.code)) throw e
    try {
      copyPath(src, target)
      rmSync(src, { recursive: true, force: true })
    } catch (copyErr) {
      try { rmSync(target, { recursive: true, force: true }) } catch { /* ignore */ }
      throw copyErr
    }
  }
  // rename 会保留原 mtime，回收站清理按删除时间计算，因此必须重置目标时间戳。
  const now = new Date()
  utimesSync(target, now, now)
}

/** 删除素材：移入 image-studio/.trash/library/<category>/，不直接永久删除。 */
export function deleteEntry(category, id) {
  if (!CATEGORIES.includes(category)) throw Object.assign(new Error(`未知的库：${String(category)}`), { status: 400 })
  const entry = getEntry(category, id)
  if (!entry) throw Object.assign(new Error('素材不存在'), { status: 404 })
  const root = categoryDir(category)
  const src = entry.kind === 'folder' ? path.join(root, entry.id) : path.join(root, entry.file)
  if (!isInside(root, src)) throw Object.assign(new Error('非法路径'), { status: 400 })
  const trashBase = path.join(studioRoot(), '.trash', 'library', category)
  mkdirSync(trashBase, { recursive: true })
  const base = safeName(entry.id) || 'asset'
  let target = path.join(trashBase, `${base}-${Date.now()}`)
  let n = 2
  while (existsSync(target)) target = path.join(trashBase, `${base}-${Date.now()}-${n++}`)
  moveEntryToTrash(src, target)
  invalidateLibrary()
  let projectsUpdated = 0
  try { projectsUpdated = removeLibraryRefsFromProjects(category, entry.id).projectsUpdated } catch { /* 尽力清理项目引用 */ }
  return { ok: true, category, id: entry.id, trash: target, projectsUpdated }
}

export function libraryQueryText({ category, query, id } = {}, maxChars = 6000) {
  const cats = CATEGORIES.includes(category) ? [category] : CATEGORIES
  const lib = scanAll()
  if (id) {
    for (const c of cats) {
      const e = (lib[c] || []).find((x) => x.id === id || x.name === id)
      if (!e) continue
      return [
        `${CATEGORY_LABEL[c]}「${e.name}」 id: ${e.id}`,
        e.aliases.length ? `别名：${e.aliases.join('、')}` : '',
        e.tags.length ? `标签：${e.tags.join('、')}` : '',
        `参考图：${e.images.length} 张`,
        e.description ? `外观描述：${e.description}` : '',
        e.defaultOutfit ? `默认服饰：${e.defaultOutfit}` : '',
        e.traits ? `神态特点：${e.traits}` : '',
        e.persona ? `人设：\n${e.persona}` : '',
      ].filter(Boolean).join('\n')
    }
    return `没找到 id 或名字为「${id}」的条目。`
  }
  const q = String(query ?? '').trim().toLowerCase()
  const out = []
  for (const c of cats) {
    const hits = (lib[c] || []).filter((e) => q === '' || [e.id, e.name, ...e.aliases, ...e.tags, e.description].some((s) => String(s).toLowerCase().includes(q)))
    if (!hits.length) continue
    out.push(`## ${CATEGORY_LABEL[c]}（${c}）`)
    for (const e of hits.slice(0, 60)) {
      out.push(`- ${e.name} [id: ${e.id}] ${e.images.length} 张图${e.tags.length ? ` · ${e.tags.join('/')}` : ''}${e.description ? ` — ${e.description.replace(/\s+/g, ' ').slice(0, 80)}` : ''}`)
    }
    if (hits.length > 60) out.push(`…还有 ${hits.length - 60} 项`)
  }
  const result = out.length ? out.join('\n') : (q ? `没有匹配「${query}」的条目。` : '参考库是空的。')
  return result.slice(0, maxChars)
}
