/**
 * 自动后处理与归档：
 * - 生成完成后异步打标签、计算哈希 / 重复检测、回填项目候选
 * - 评图完成后按分数自动收藏 / 定稿；可选归档到素材库
 * - 所有自动动作写入 organize-ops.json，并支持单条 / 整个任务撤销
 *
 * 原则：不移动、不删除 outputs 原始文件；不发起额外模型调用；所有规则可配置且幂等。
 */
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { getConfig } from './config.js'
import { onJobFinished } from './engine.js'
import { appendHistory, exportHistoryRecords, findHistory, outputAbs } from './history.js'
import { deleteEntry, getEntry, saveEntryFromFile, sniffImage } from './library.js'
import { ensureDirs, isInside, workbenchRoot } from './paths.js'
import { MODE_DEFS, STYLE_PRESETS } from './prompt.js'
import { getProject, updateProject, updateShot } from './projects.js'

const AUTO_ORGANIZE_KINDS = new Set(['generate', 'tool-generate', 'batch-generate', 'role-generate'])
const LIBRARY_CATEGORIES = ['outfits', 'scenes', 'props', 'hairs', 'poses']
const PROJECT_TYPE_LABELS = { general: '通用创作', character: '角色人物', scene: '场景环境', product: '商品物品', storyboard: '分镜故事' }
const PROMPT_TAGS = [
  ['特写', '近景', '中景', '全景', '远景', '俯拍', '仰拍', '低机位', '过肩镜头', '中心构图'],
  ['雨夜', '街道', '霓虹', '森林', '海边', '室内', '咖啡馆', '地铁', '天台', '废墟', '卧室', '办公室'],
  ['暖光', '冷光', '逆光', '侧光', '自然光', '胶片', '水彩', '赛博朋克', '国风'],
]
const MAX_ORG_TAGS = 16
const MAX_OPS = 500
const NEAR_HAMMING_THRESHOLD = 8

let active = false
let unsubscribeFinish = null
let chain = Promise.resolve()

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function clone(v) {
  if (v === undefined) return undefined
  try { return JSON.parse(JSON.stringify(v)) } catch { return v }
}
function nowIso() { return new Date().toISOString() }

function enqueue(fn) {
  const next = chain.then(fn, fn).catch(() => null)
  chain = next
  return next
}

function opsPath() {
  return path.join(workbenchRoot(), 'organize-ops.json')
}
function thumbDir() {
  return path.join(workbenchRoot(), 'thumbs')
}

function readOps() {
  const file = opsPath()
  if (!existsSync(file)) return []
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    return Array.isArray(raw) ? raw : []
  } catch { return [] }
}

function writeOps(list) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = opsPath()
  const trimmed = (Array.isArray(list) ? list : []).slice(-MAX_OPS)
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(trimmed, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
}

function settingsOf() {
  const defaults = getConfig().defaults || {}
  return {
    enabled: defaults.autoOrganizeAfterGenerate === true,
    tag: defaults.autoOrganizeTag !== false,
    duplicate: defaults.autoOrganizeDuplicate !== false,
    thumbnail: defaults.autoOrganizeThumbnail !== false,
    favorite: defaults.autoOrganizeFavorite === true,
    favoriteScore: Number.isFinite(Number(defaults.autoOrganizeFavoriteScore)) ? Number(defaults.autoOrganizeFavoriteScore) : 85,
    project: defaults.autoOrganizeProject !== false,
    autoFinal: defaults.autoOrganizeFinal === true,
    library: defaults.autoOrganizeLibrary === true,
    libraryCategory: LIBRARY_CATEGORIES.includes(defaults.autoOrganizeLibraryCategory) ? defaults.autoOrganizeLibraryCategory : '',
  }
}

function modeLabel(mode) {
  const def = MODE_DEFS[mode]
  return def && def.label ? def.label : ''
}

function styleLabel(style) {
  if (!style) return ''
  const hit = STYLE_PRESETS.find((item) => item.value === style)
  return hit && hit.value ? hit.label : ''
}

function deriveTags(record, project) {
  const out = []
  const push = (tag) => {
    const value = String(tag || '').trim()
    if (!value || out.includes(value) || out.length >= MAX_ORG_TAGS) return
    out.push(value)
  }
  push(modeLabel(record.mode))
  push(styleLabel(record.style))
  if (project) {
    push(PROJECT_TYPE_LABELS[project.type] || '')
    push(project.name)
    const shot = Array.isArray(project.shots) ? project.shots.find((s) => s && s.id === record.shotId) : null
    if (shot) push(shot.title)
  }
  for (const ref of Array.isArray(record.refs) ? record.refs : []) {
    if (ref && ref.roleName) push(ref.roleName)
  }
  const promptText = `${record.prompt || ''}\n${record.fullPrompt || ''}`
  for (const group of PROMPT_TAGS) {
    for (const word of group) {
      if (out.length >= MAX_ORG_TAGS) break
      if (promptText.includes(word)) push(word)
    }
  }
  return out
}

function suggestCategory(record, project) {
  if (record.mode === 'wardrobe') return 'outfits'
  if (record.mode === 'pose') return 'poses'
  if (project && project.type === 'scene') return 'scenes'
  if (project && project.type === 'product') return 'props'
  return ''
}

function refKeyForFingerprint(ref) {
  const r = isObj(ref) ? ref : {}
  if (r.type === 'library') return `library|${r.category || ''}|${r.id || ''}`
  if (r.type === 'role') return `role|${r.roleId || ''}|${r.refId || r.refIds || ''}`
  if (r.type === 'history') return `history|${r.historyId || ''}|${r.index || 0}`
  if (r.type === 'upload') return `upload|${r.tmpId || ''}`
  return JSON.stringify(r)
}

function requestFingerprintOf(record) {
  const refs = Array.isArray(record.requestRefs) && record.requestRefs.length
    ? record.requestRefs
    : (Array.isArray(record.refs) ? record.refs : [])
  const payload = {
    prompt: record.apiPrompt || record.prompt || '',
    provider: record.provider || '',
    model: record.model || '',
    aspect: record.aspect || '',
    resolution: record.resolution || '',
    style: record.style || '',
    mode: record.mode || '',
    refs: refs.map(refKeyForFingerprint),
  }
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 32)
}

function hammingHex(a, b) {
  const x = String(a || '').toLowerCase()
  const y = String(b || '').toLowerCase()
  if (!/^[0-9a-f]{8,32}$/.test(x) || !/^[0-9a-f]{8,32}$/.test(y) || x.length !== y.length) return Infinity
  let dist = 0
  for (let i = 0; i < x.length; i++) {
    let n = parseInt(x[i], 16) ^ parseInt(y[i], 16)
    while (n) { dist += n & 1; n >>= 1 }
  }
  return dist
}

function sortedHistoryRecords() {
  return exportHistoryRecords().slice().sort((a, b) => {
    const ta = String((a && (a.createdAt || a.updatedAt)) || '')
    const tb = String((b && (b.createdAt || b.updatedAt)) || '')
    return ta.localeCompare(tb) || String((a && a.id) || '').localeCompare(String((b && b.id) || ''))
  })
}

async function fileSha256(abs) {
  try {
    const buf = await readFile(abs)
    return createHash('sha256').update(buf).digest('hex')
  } catch { return '' }
}

function recordOrg(record) {
  return isObj(record && record.org) ? clone(record.org) : {}
}

function recordTags(record) {
  return Array.isArray(record && record.tags) ? record.tags.slice() : []
}

function projectShotSnapshot(projectId, shotId) {
  const project = getProject(projectId)
  if (!project) return null
  const shot = Array.isArray(project.shots) ? project.shots.find((s) => s && s.id === shotId) : null
  if (!shot) return null
  return {
    project,
    shot,
    fields: {
      candidateHistoryIds: Array.isArray(shot.candidateHistoryIds) ? shot.candidateHistoryIds.slice() : [],
      historyId: shot.historyId || '',
      finalHistoryId: shot.finalHistoryId || '',
      status: shot.status || 'planned',
    },
  }
}

function sameFields(a, b) {
  return !!a && !!b &&
    JSON.stringify(a.candidateHistoryIds || []) === JSON.stringify(b.candidateHistoryIds || []) &&
    (a.historyId || '') === (b.historyId || '') &&
    (a.finalHistoryId || '') === (b.finalHistoryId || '') &&
    (a.status || '') === (b.status || '')
}

export async function processHistoryItem(historyId, { jobId = '', trigger = 'generate', force = false } = {}) {
  const record = findHistory(historyId)
  if (!record || record.status !== 'done') return null
  const cfg = settingsOf()
  if (!cfg.enabled && !force) return null
  const oldOrg = recordOrg(record)
  const review = isObj(record.review) ? record.review : null
  const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null
  const needBase = oldOrg.baseDone !== true
  const needReview = overall !== null && oldOrg.reviewScore !== overall
  if (!needBase && !needReview) return { ok: true, skipped: true, reason: 'already-organized' }
  if (trigger === 'review' && !needReview && !needBase) return { ok: true, skipped: true, reason: 'already-organized' }

  const projectId = record.projectId || ''
  const shotId = record.shotId || ''
  const projectSnap = projectId && shotId ? projectShotSnapshot(projectId, shotId) : null
  const project = projectSnap ? projectSnap.project : null

  const before = {
    favorite: record.favorite === true,
    tags: recordTags(record),
    org: clone(oldOrg),
  }
  let nextFavorite = before.favorite
  let nextTags = before.tags.slice()
  const nextOrg = clone(oldOrg)
  const now = nowIso()

  if (needBase) {
    if (cfg.tag) {
      const autoTags = deriveTags(record, project)
      for (const tag of autoTags) if (tag && !nextTags.includes(tag)) nextTags.push(tag)
      nextOrg.suggestedCategory = nextOrg.suggestedCategory || suggestCategory(record, project)
    }
    if (cfg.duplicate) {
      const rel = Array.isArray(record.files) ? record.files[0] : ''
      const abs = rel ? outputAbs(rel) : ''
      const sha = oldOrg.sha256 || (abs && existsSync(abs) ? await fileSha256(abs) : '')
      const fingerprint = oldOrg.requestFingerprint || requestFingerprintOf(record)
      nextOrg.sha256 = sha
      nextOrg.requestFingerprint = fingerprint
      const others = sortedHistoryRecords().filter((item) => item && item.id !== record.id && item.status === 'done')
      const exact = sha ? others.find((item) => item.org && item.org.sha256 === sha) : null
      if (exact) {
        nextOrg.duplicateOf = exact.id
        nextOrg.duplicateKind = 'exact'
      } else {
        const same = others.find((item) => {
          const fp = item.org && item.org.requestFingerprint ? item.org.requestFingerprint : requestFingerprintOf(item)
          return fp === fingerprint
        })
        if (same) {
          nextOrg.duplicateOf = same.id
          nextOrg.duplicateKind = 'request'
        } else {
          const near = nextOrg.phash
            ? others.find((item) => item.org && item.org.phash && hammingHex(nextOrg.phash, item.org.phash) <= NEAR_HAMMING_THRESHOLD)
            : null
          if (near) {
            nextOrg.duplicateOf = near.id
            nextOrg.duplicateKind = 'similar'
          } else {
            delete nextOrg.duplicateOf
            delete nextOrg.duplicateKind
          }
        }
      }
    }
    nextOrg.baseDone = true
    nextOrg.baseAt = now
  }

  let libraryChange = null
  if (needBase && cfg.library && !nextOrg.archivedLibrary) {
    const category = cfg.libraryCategory || suggestCategory(record, project) || nextOrg.suggestedCategory || ''
    const rel = Array.isArray(record.files) ? record.files[0] : ''
    const abs = rel ? outputAbs(rel) : ''
    if (LIBRARY_CATEGORIES.includes(category) && abs && existsSync(abs)) {
      try {
        const source = {
          historyId: record.id,
          projectId: record.projectId || '',
          shotId: record.shotId || '',
          projectName: project ? project.name || '' : '',
          shotTitle: projectSnap && projectSnap.shot ? projectSnap.shot.title || '' : '',
        }
        const entry = saveEntryFromFile({
          category,
          name: (String(record.prompt || '').trim().slice(0, 40)) || '自动归档结果',
          tags: nextTags,
          description: record.prompt || '',
          source,
          file: abs,
        })
        nextOrg.archivedLibrary = { category: entry.category, id: entry.id }
        libraryChange = { category: entry.category, id: entry.id }
        delete nextOrg.archiveError
      } catch (e) {
        nextOrg.archiveError = String(e?.message || e)
      }
    }
  }

  if (overall !== null && (cfg.favorite || cfg.autoFinal)) {
    if (cfg.favorite && overall >= cfg.favoriteScore && !nextFavorite) {
      nextFavorite = true
      nextOrg.autoFavorite = true
    }
    if (cfg.autoFinal && overall >= cfg.favoriteScore && projectSnap && !projectSnap.shot.finalHistoryId) {
      nextOrg.autoFinal = true
    }
    nextOrg.reviewScore = overall
    nextOrg.reviewDone = true
  } else if (overall !== null && needReview) {
    nextOrg.reviewScore = overall
    nextOrg.reviewDone = true
  }

  let projectChange = null
  if (projectSnap && (cfg.project || (cfg.autoFinal && overall !== null && overall >= cfg.favoriteScore))) {
    const beforeFields = projectSnap.fields
    const afterFields = {
      candidateHistoryIds: beforeFields.candidateHistoryIds.slice(),
      historyId: beforeFields.historyId,
      finalHistoryId: beforeFields.finalHistoryId,
      status: beforeFields.status,
    }
    if (cfg.project) {
      if (!afterFields.candidateHistoryIds.includes(record.id)) afterFields.candidateHistoryIds.unshift(record.id)
      if (afterFields.candidateHistoryIds.length > 20) afterFields.candidateHistoryIds = afterFields.candidateHistoryIds.slice(0, 20)
      afterFields.historyId = record.id
      afterFields.status = 'done'
    }
    if (cfg.autoFinal && overall !== null && overall >= cfg.favoriteScore && !afterFields.finalHistoryId) {
      if (!afterFields.candidateHistoryIds.includes(record.id)) afterFields.candidateHistoryIds.unshift(record.id)
      afterFields.finalHistoryId = record.id
      afterFields.status = 'done'
    }
    if (!sameFields(beforeFields, afterFields)) {
      try {
        updateShot(projectId, shotId, afterFields)
        projectChange = { projectId, shotId, before: beforeFields, after: afterFields }
      } catch (e) {
        if (nextOrg.autoFinal) delete nextOrg.autoFinal
        nextOrg.projectError = String(e?.message || e)
      }
    }
  }

  const historyChanged = before.favorite !== nextFavorite ||
    JSON.stringify(before.tags) !== JSON.stringify(nextTags) ||
    JSON.stringify(before.org) !== JSON.stringify(nextOrg)
  if (!historyChanged && !projectChange && !libraryChange) return { ok: true, skipped: true, reason: 'no-change' }

  const opId = `org-${randomUUID().slice(0, 10)}`
  nextOrg.lastOpId = opId
  nextOrg.processedAt = now
  const after = { favorite: nextFavorite, tags: nextTags, org: clone(nextOrg) }

  if (historyChanged || libraryChange || projectChange) {
    appendHistory({ id: record.id, favorite: nextFavorite, tags: nextTags, org: nextOrg })
  }
  const op = {
    id: opId,
    jobId: jobId || record.jobId || '',
    historyId: record.id,
    trigger,
    createdAt: now,
    undoneAt: '',
    before,
    after,
    project: projectChange,
    library: libraryChange,
  }
  const ops = readOps()
  ops.push(op)
  writeOps(ops)
  return { ok: true, opId, historyId: record.id, projectChange, libraryChange, favorite: nextFavorite, tags: nextTags, org: nextOrg }
}

export function listOrganizeOps({ limit = 50 } = {}) {
  const n = Math.max(1, Math.min(MAX_OPS, Number(limit) || 50))
  return readOps().slice(-n).reverse()
}

function undoOne(op) {
  if (!op || op.undoneAt) return { ok: true, alreadyUndone: true, warnings: [] }
  const warnings = []
  if (op.library && op.library.category && op.library.id) {
    try {
      if (getEntry(op.library.category, op.library.id)) deleteEntry(op.library.category, op.library.id)
    } catch (e) {
      warnings.push('撤销素材归档失败：' + String(e?.message || e))
    }
  }
  if (op.project && op.project.projectId && op.project.shotId) {
    try {
      const snap = projectShotSnapshot(op.project.projectId, op.project.shotId)
      if (!snap) warnings.push('项目镜头已不存在，跳过项目引用撤销')
      else if (!sameFields(snap.fields, op.project.after)) warnings.push('项目镜头已被后续修改，跳过项目引用撤销')
      else {
        const shots = (Array.isArray(snap.project.shots) ? snap.project.shots : []).map((shot) => {
          if (!shot || shot.id !== op.project.shotId) return shot
          return Object.assign({}, shot, {
            candidateHistoryIds: Array.isArray(op.project.before.candidateHistoryIds) ? op.project.before.candidateHistoryIds.slice() : [],
            historyId: op.project.before.historyId || '',
            finalHistoryId: op.project.before.finalHistoryId || '',
            status: op.project.before.status || 'planned',
          })
        })
        updateProject(op.project.projectId, { shots })
      }
    } catch (e) {
      warnings.push('撤销项目引用失败：' + String(e?.message || e))
    }
  }
  if (op.historyId && findHistory(op.historyId)) {
    const current = findHistory(op.historyId)
    const patch = { id: op.historyId }
    const before = isObj(op.before) ? op.before : {}
    const after = isObj(op.after) ? op.after : {}
    if (after.favorite !== before.favorite) {
      if ((current.favorite === true) === (after.favorite === true)) patch.favorite = before.favorite === true
      else warnings.push('收藏状态已被手动修改，跳过收藏撤销')
    }
    patch.tags = Array.isArray(before.tags) ? before.tags : []
    patch.org = isObj(before.org) ? clone(before.org) : {}
    appendHistory(patch)
  }
  op.undoneAt = nowIso()
  return { ok: true, warnings }
}

export function undoOrganizeOp(id) {
  const ops = readOps()
  const index = ops.findIndex((op) => op && op.id === id)
  if (index < 0) throw Object.assign(new Error('自动整理记录不存在'), { status: 404 })
  const result = undoOne(ops[index])
  if (!result.alreadyUndone) writeOps(ops)
  return { ...result, op: ops[index], record: ops[index].historyId ? findHistory(ops[index].historyId) : null }
}

export function undoOrganizeJob(jobId) {
  const key = String(jobId || '')
  if (!key) throw Object.assign(new Error('缺少任务 id'), { status: 400 })
  const ops = readOps()
  let undone = 0
  const warnings = []
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i]
    if (!op || op.jobId !== key || op.undoneAt) continue
    const res = undoOne(op)
    if (!res.alreadyUndone) undone++
    if (Array.isArray(res.warnings) && res.warnings.length) warnings.push(...res.warnings)
  }
  if (undone > 0) writeOps(ops)
  return { ok: true, undone, warnings }
}

export function undoLatestOrganizeForHistory(historyId) {
  const key = String(historyId || '')
  if (!key) throw Object.assign(new Error('缺少历史记录 id'), { status: 400 })
  const ops = readOps()
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i]
    if (!op || op.historyId !== key || op.undoneAt) continue
    const result = undoOne(op)
    writeOps(ops)
    return { ...result, op, record: findHistory(historyId) }
  }
  throw Object.assign(new Error('这条记录没有可撤销的自动整理操作'), { status: 404 })
}

export async function saveHistoryThumbnail(historyId, { dataUrl = '', phash = '' } = {}) {
  const record = findHistory(historyId)
  if (!record) throw Object.assign(new Error('历史记录不存在'), { status: 404 })
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(historyId))) throw Object.assign(new Error('历史记录 id 不合法'), { status: 400 })
  let buf = null
  const m = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''))
  if (m) {
    try { buf = Buffer.from(m[1].replace(/\s+/g, ''), 'base64') } catch { buf = null }
  }
  const ext = buf ? sniffImage(buf) : ''
  if (!buf || !ext) throw Object.assign(new Error('缩略图必须是 PNG / JPEG / WebP 图片'), { status: 400 })
  if (buf.length > 2 * 1024 * 1024) throw Object.assign(new Error('缩略图不能超过 2MB'), { status: 413 })
  ensureDirs()
  mkdirSync(thumbDir(), { recursive: true })
  const filename = `${historyId}${ext === '.jpeg' ? '.jpg' : ext}`
  const dest = path.join(thumbDir(), filename)
  if (!isInside(thumbDir(), dest)) throw Object.assign(new Error('非法缩略图路径'), { status: 400 })
  const tmp = `${dest}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, buf, { mode: 0o600 })
  renameSync(tmp, dest)

  const nextOrg = recordOrg(record)
  nextOrg.thumb = filename
  nextOrg.thumbAt = nowIso()
  const cleanHash = String(phash || '').trim().toLowerCase()
  if (/^[0-9a-f]{8,32}$/.test(cleanHash)) {
    nextOrg.phash = cleanHash
    if (!nextOrg.duplicateKind) {
      const others = sortedHistoryRecords().filter((item) => item && item.id !== record.id && item.status === 'done' && item.org && item.org.phash)
      const near = others.find((item) => hammingHex(cleanHash, item.org.phash) <= NEAR_HAMMING_THRESHOLD)
      if (near) {
        nextOrg.duplicateOf = near.id
        nextOrg.duplicateKind = 'similar'
      }
    }
  }
  appendHistory({ id: record.id, org: nextOrg })
  return { ok: true, record: findHistory(record.id), thumb: filename, phash: nextOrg.phash || '', duplicateKind: nextOrg.duplicateKind || '' }
}

export function historyThumbPath(historyId) {
  const id = String(historyId || '')
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return null
  const record = findHistory(id)
  const name = record && record.org && typeof record.org.thumb === 'string' ? record.org.thumb : ''
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) return null
  const abs = path.join(thumbDir(), name)
  return isInside(thumbDir(), abs) && existsSync(abs) ? abs : null
}

/** 手动重新整理已有完成结果：补自动标签 / 分类建议 / 重复标记，并按当前选项回填项目候选与可选定稿 / 归档。 */
export async function reorganizeExistingHistory({ limit = 200 } = {}) {
  return enqueue(async () => {
    const max = Math.max(1, Math.min(1000, Number(limit) || 200))
    const records = sortedHistoryRecords().filter((r) => r && r.status === 'done').slice(-max)
    const summary = {
      ok: true, scanned: records.length, updated: 0, ops: 0, skipped: 0, failed: 0,
      projectUpdated: 0, libraryArchived: 0, warnings: [],
    }
    for (const record of records) {
      try {
        const result = await processHistoryItem(record.id, {
          jobId: record.jobId || '', trigger: 'manual', force: true,
        })
        if (!result || result.skipped) { summary.skipped++; continue }
        summary.updated++
        if (result.opId) summary.ops++
        if (result.projectChange) summary.projectUpdated++
        if (result.libraryChange) summary.libraryArchived++
      } catch (e) {
        summary.failed++
        if (summary.warnings.length < 10) summary.warnings.push(`${record.id}: ${String(e?.message || e)}`)
      }
    }
    return summary
  })
}

/** 重建最近已完成历史记录的 SHA-256 / 请求指纹 / 近似图重复索引（只改历史元数据，不动文件）。 */
export async function reindexOrganizeDuplicates({ limit = 200 } = {}) {
  const records = sortedHistoryRecords().filter((r) => r && r.status === 'done').slice(-Math.max(1, Math.min(1000, Number(limit) || 200)))
  const seenSha = new Map()
  const seenFp = new Map()
  const seenPhash = []
  const updated = []
  let duplicates = 0
  for (const record of records) {
    const rel = Array.isArray(record.files) ? record.files[0] : ''
    const abs = rel ? outputAbs(rel) : ''
    const sha = abs && existsSync(abs) ? await fileSha256(abs) : ''
    const fp = requestFingerprintOf(record)
    const org = recordOrg(record)
    const previous = clone(org)
    org.sha256 = sha
    org.requestFingerprint = fp
    org.reindexAt = nowIso()
    let duplicateKind = ''
    let duplicateOf = ''
    if (sha && seenSha.has(sha)) { duplicateKind = 'exact'; duplicateOf = seenSha.get(sha) }
    else if (seenFp.has(fp)) { duplicateKind = 'request'; duplicateOf = seenFp.get(fp) }
    else if (org.phash) {
      const near = seenPhash.find((item) => hammingHex(org.phash, item.phash) <= NEAR_HAMMING_THRESHOLD)
      if (near) { duplicateKind = 'similar'; duplicateOf = near.id }
    }
    if (duplicateKind) {
      org.duplicateKind = duplicateKind
      org.duplicateOf = duplicateOf
      duplicates++
    } else {
      delete org.duplicateKind
      delete org.duplicateOf
    }
    if (!sha && org.sha256 === '') delete org.sha256
    if (JSON.stringify(previous) !== JSON.stringify(org)) {
      appendHistory({ id: record.id, org })
      updated.push(record.id)
    }
    if (sha && !seenSha.has(sha)) seenSha.set(sha, record.id)
    if (!seenFp.has(fp)) seenFp.set(fp, record.id)
    if (org.phash) seenPhash.push({ id: record.id, phash: org.phash })
  }
  return { ok: true, scanned: records.length, updated: updated.length, duplicates }
}

export function configureAutoOrganize(ctx = null) {
  active = !!ctx || true
  if (unsubscribeFinish) {
    try { unsubscribeFinish() } catch { /* ignore */ }
    unsubscribeFinish = null
  }
  unsubscribeFinish = onJobFinished((job) => {
    if (!job || !job.id) return
    if (job.kind === 'image-review') {
      const ids = []
      for (const item of Array.isArray(job.items) ? job.items : []) {
        const result = item && item.result && typeof item.result === 'object' ? item.result : {}
        const hid = result.historyId || item.historyId || ''
        if (item && item.status === 'done' && hid && !ids.includes(hid)) ids.push(hid)
      }
      if (ids.length) enqueue(() => Promise.all(ids.map((hid) => processHistoryItem(hid, { jobId: '', trigger: 'review' }))))
      return
    }
    if (!AUTO_ORGANIZE_KINDS.has(job.kind)) return
    const ids = []
    for (const item of Array.isArray(job.items) ? job.items : []) {
      if (item && item.status === 'done' && item.historyId && !ids.includes(item.historyId)) ids.push(item.historyId)
    }
    if (ids.length) enqueue(() => Promise.all(ids.map((hid) => processHistoryItem(hid, { jobId: job.id, trigger: 'generate' }))))
  })
}

export function resumePendingAutoOrganize(limit = 20) {
  if (!settingsOf().enabled) return 0
  const pending = sortedHistoryRecords()
    .filter((record) => record && record.status === 'done' && !(record.org && record.org.baseDone))
    .slice(-Math.max(1, Number(limit) || 20))
  if (!pending.length) return 0
  enqueue(() => Promise.all(pending.map((record) => processHistoryItem(record.id, { jobId: record.jobId || '', trigger: 'generate' }))))
  return pending.length
}

export function resetAutoOrganizeForTest() {
  active = false
  if (unsubscribeFinish) {
    try { unsubscribeFinish() } catch { /* ignore */ }
    unsubscribeFinish = null
  }
  chain = Promise.resolve()
}

export const __test = {
  deriveTags,
  suggestCategory,
  requestFingerprintOf,
  hammingHex,
  settingsOf,
  readOps,
}
