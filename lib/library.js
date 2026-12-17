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

/** 读取旧插件的 config.json 以获得用户自定义的库目录（不读取新插件自己的 workbench/config.json）。 */
function legacyDirs() {
  const file = path.join(studioRoot(), 'config.json')
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    return raw && typeof raw.dirs === 'object' && raw.dirs ? raw.dirs : {}
  } catch { return {} }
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

function folderEntry(category, root, dirName) {
  const dir = path.join(root, dirName)
  const meta = readMeta(dir)
  let files = []
  try { files = readdirSync(dir).filter((f) => !f.startsWith('.') && isImage(f)) } catch { /* ignore */ }
  files.sort((a, b) => natural.compare(a, b))
  let images = files.map((f) => statImage(dir, f)).filter(Boolean)
  const cover = typeof meta.cover === 'string' && images.some((i) => i.file === meta.cover) ? meta.cover : (images[0]?.file ?? '')
  if (cover) images = [images.find((i) => i.file === cover), ...images.filter((i) => i.file !== cover)]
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
    pieces: Array.isArray(meta.pieces) ? meta.pieces.slice(0, 40) : [],
    cover,
    images,
  }
}

function fileEntry(category, root, file, id) {
  const img = statImage(root, file)
  if (!img) return null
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
    pieces: [],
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
  for (const d of names) {
    if (d.name.startsWith('.')) continue
    if (d.isDirectory()) {
      folders.add(d.name)
      entries.push(folderEntry(category, root, d.name))
    }
  }
  for (const d of names) {
    if (d.name.startsWith('.') || !d.isFile() || !isImage(d.name)) continue
    const stem = path.basename(d.name, path.extname(d.name))
    const id = folders.has(stem) || entries.some((e) => e.id === stem) ? d.name : stem
    const e = fileEntry(category, root, d.name, id)
    if (e) entries.push(e)
  }
  entries.sort((a, b) => natural.compare(a.name, b.name))
  return entries
}

let cache = null
let cacheAt = 0

export function invalidateLibrary() { cache = null }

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
    pieces: e.pieces || [],
    cover: e.cover,
    images: e.images.map((i) => ({ file: i.file, size: i.size })),
  }))]))
}

/** 素材库摘要 + 服务端搜索/分页；不返回全部图片元数据与部件明细。 */
export function queryLibrary({ query = '', category = '', limit = 120, offset = 0 } = {}) {
  const q = String(query || '').trim().toLowerCase()
  const cats = category && CATEGORIES.includes(category) ? [category] : CATEGORIES
  const lib = scanAll()
  const safeLimit = Math.max(1, Math.min(500, Math.round(Number(limit) || 120)))
  const safeOffset = Math.max(0, Math.round(Number(offset) || 0))
  const items = []
  let total = 0
  for (const c of cats) {
    for (const e of lib[c] || []) {
      if (q) {
        const hay = [e.id, e.name, ...(e.aliases || []), ...(e.tags || []), e.description, e.defaultOutfit]
          .join(' ').toLowerCase()
        if (!hay.includes(q)) continue
      }
      if (total >= safeOffset && items.length < safeLimit) items.push(summaryEntry(c, e))
      total++
    }
  }
  return { items, total, limit: safeLimit, offset: safeOffset }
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
export function saveEntry({ category, name, tags, description, images, pieces } = {}) {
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
  }
  writeFileSync(path.join(dir, 'entry.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  invalidateLibrary()
  return {
    id: dirName,
    category,
    name: title,
    tags: meta.tags,
    description: meta.description,
    pieces: meta.pieces,
    cover: meta.cover,
    images: written,
  }
}

/** 更新文件夹类素材的名称、标签、描述与部件元数据（散图条目不支持）。 */
export function updateEntry(category, id, patch = {}) {
  if (!CATEGORIES.includes(category)) throw Object.assign(new Error(`未知的库：${String(category)}`), { status: 400 })
  const entry = getEntry(category, id)
  if (!entry) throw Object.assign(new Error('素材不存在'), { status: 404 })
  if (entry.kind !== 'folder') throw Object.assign(new Error('散图条目不支持编辑元数据'), { status: 400 })
  const root = categoryDir(category)
  const dir = path.join(root, entry.id)
  if (!isInside(root, dir)) throw Object.assign(new Error('非法路径'), { status: 400 })
  const meta = readMeta(dir)
  if (typeof patch.name === 'string' && patch.name.trim() !== '') meta.name = text(patch.name, 80).trim()
  if (patch.tags !== undefined) meta.tags = strList(patch.tags)
  if (typeof patch.description === 'string') meta.description = text(patch.description, 4000)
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
  return { ok: true, category, id: entry.id, trash: target }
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
