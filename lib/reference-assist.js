/**
 * 参考图理解：对工作台任意参考图（上传临时图 / 本地素材 / 历史结果 / 角色参考）做视觉分析，
 * 输出画面拆解、可用提示词、建议模式 / 画风 / 槽位，以及可保存为素材的建议。
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { CATEGORIES, saveEntry } from './library.js'
import { ensureDirs, workbenchRoot } from './paths.js'
import { getProject, projectSummaryText } from './projects.js'
import { STYLE_PRESETS } from './prompt.js'
import { loadImageSource, runVisionJson } from './vision-assist.js'

const ALLOWED_MODES = ['free', 'edit', 'wardrobe', 'character', 'pose', 'style']
const ALLOWED_SLOTS = ['character', 'outfit', 'pose', 'scene', 'prop', 'extra', 'base']
const STYLE_VALUES = new Set(STYLE_PRESETS.map((s) => s.value).filter(Boolean))

const REFERENCE_SYSTEM = [
  '你是图片创作工作台的视觉分析师，负责把用户提供的参考图拆解成可直接用于生图的结构化信息。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"summary":"...","subject":"...","composition":"...","camera":"...","lighting":"...","color":"...","style":"...","clothing":"...","pose":"...","background":"...","tags":["..."],"suggestedPrompt":"...","suggestedMode":"free","suggestedStyle":"","suggestedSlot":"extra","saveAs":{"category":"outfits","name":"...","description":"..."}}',
  '',
  '规则：',
  '1. 只描述图中真实可见的内容；看不清的字段用空字符串，不要猜测身份、品牌、真实人物或画面外的信息。',
  '2. suggestedPrompt 是一段可直接用于生图的中文描述，忠实还原参考图的主体、动作、构图、光线和氛围；如果用户给了当前创作目标，则围绕该目标改写为可复用提示词，不要照抄原文。',
  '3. suggestedMode 只能从 free / edit / wardrobe / character / pose / style 中选（已下线的设定图模式不要使用）：',
  '   - 想复刻姿势或构图：pose',
  '   - 想提取 / 替换服装：wardrobe',
  '   - 想以人物为主体保持长相：character',
  '   - 想生成角色三视图 / 转面板：不要建议图片创作模式，suggestedMode 用 free，并在建议提示词中说明请到角色库生成「转面板」',
  '   - 想复刻画面风格到新主体：style',
  '   - 其它：free',
  '4. suggestedStyle 只能从这些值中选择最接近画风预设的一个，否则留空字符串：photo / film / documentary / studio / anime / webtoon / watercolor / oil / guofeng / pixel / 2.5d / 3d / cyber / dark / y2k / sheet。',
  '5. suggestedSlot 表示这张图最适合放进工作台哪个参考槽位：character / outfit / pose / scene / prop / extra / base。',
  '6. saveAs 给出适合保存为本地素材的建议：category 只能从 characters / outfits / scenes / props / hairs / poses 中选；如果图片适合提取为服饰 / 发型 / 姿势 / 场景 / 道具就给对应分类和简洁名称，否则 category 留空字符串。',
  '7. summary 用 40–100 字概括这张图最有价值的视觉信息；tags 给 3–8 个中文短标签。',
].join('\n')

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function clean(value, max) {
  const s = typeof value === 'string' ? value.trim() : ''
  return s.length > max ? s.slice(0, max) : s
}

export function normalizeReferenceAnalysis(raw, meta = {}) {
  const src = isObj(raw) ? raw : {}
  const tags = Array.isArray(src.tags)
    ? src.tags.map((t) => clean(typeof t === 'string' ? t : '', 24)).filter(Boolean).slice(0, 12)
    : []
  const mode = ALLOWED_MODES.includes(src.suggestedMode) ? src.suggestedMode : 'free'
  const style = STYLE_VALUES.has(src.suggestedStyle) ? src.suggestedStyle : ''
  const slot = ALLOWED_SLOTS.includes(src.suggestedSlot) ? src.suggestedSlot : 'extra'
  const saveInput = isObj(src.saveAs) ? src.saveAs : {}
  const category = CATEGORIES.includes(saveInput.category) ? saveInput.category : ''
  const saveAs = category ? {
    category,
    name: clean(saveInput.name, 80) || clean(src.subject, 40) || '参考图素材',
    description: clean(saveInput.description || src.summary, 600),
  } : null
  return {
    summary: clean(src.summary, 400),
    subject: clean(src.subject, 300),
    composition: clean(src.composition, 300),
    camera: clean(src.camera, 200),
    lighting: clean(src.lighting, 200),
    color: clean(src.color, 200),
    style: clean(src.style, 200),
    clothing: clean(src.clothing, 300),
    pose: clean(src.pose, 300),
    background: clean(src.background, 300),
    tags,
    suggestedPrompt: clean(src.suggestedPrompt, 2000),
    suggestedMode: mode,
    suggestedStyle: style,
    suggestedSlot: slot,
    saveAs,
    ...meta,
  }
}

function sourceOf(body) {
  const src = isObj(body) ? body : {}
  return isObj(src.source) ? src.source : src
}

function buildUserText(source, { prompt, mode, project, focus }) {
  const lines = [
    '【参考图来源】',
    source.historyId ? `生成结果 ${source.historyId}` : source.roleId ? `角色参考图 ${source.roleId}` : source.category ? `本地素材 ${source.category} / ${source.id || ''}` : '用户上传 / 临时参考图',
  ]
  if (prompt) lines.push('', '【当前工作台画面描述】', prompt)
  if (mode) lines.push('', '【当前创作模式】', mode)
  if (project) {
    const summary = projectSummaryText(project, 700)
    if (summary) lines.push('', '【当前项目背景】', summary)
  }
  if (focus) lines.push('', '【额外关注点】', focus)
  lines.push(
    '',
    '【任务】请分析随附的参考图，按系统要求输出严格 JSON。',
    '如果用户提供了当前工作台描述，请判断这张参考图最适合承担什么角色，并给出可以直接使用的提示词、模式与画风建议。',
  )
  return lines.join('\n')
}

/**
 * 分析一张参考图。
 * input: { source|dataUrl..., prompt?, mode?, projectId?, focus?, name? }
 */
const REFERENCE_CACHE_FILE = 'reference-analysis-cache.json'
const MAX_REFERENCE_CACHE = 100

function referenceCachePath() {
  return path.join(workbenchRoot(), REFERENCE_CACHE_FILE)
}

function readReferenceCache() {
  try {
    const raw = JSON.parse(readFileSync(referenceCachePath(), 'utf8'))
    if (!raw || typeof raw !== 'object' || !raw.entries || typeof raw.entries !== 'object' || Array.isArray(raw.entries)) return {}
    return raw.entries
  } catch {
    return {}
  }
}

function writeReferenceCache(entries) {
  try {
    ensureDirs()
    mkdirSync(workbenchRoot(), { recursive: true })
    const file = referenceCachePath()
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
    writeFileSync(tmp, `${JSON.stringify({ version: 1, entries }, null, 2)}\n`, 'utf8')
    renameSync(tmp, file)
  } catch { /* 缓存写入失败不影响分析结果 */ }
}

function sourceCacheKey(source) {
  const s = isObj(source) ? source : {}
  if (s.historyId) return `history:${s.historyId}:${Number(s.index) || 0}`
  if (s.roleId) return `role:${s.roleId}:${s.refId || ''}`
  if (s.category) return `library:${s.category}:${s.id || ''}:${s.file || ''}`
  if (s.tmpId) return `upload:${s.tmpId}`
  return 'inline'
}

function referenceCacheKey(source, image, context) {
  const imageHash = createHash('sha256').update(image.buf).digest('hex')
  const contextHash = createHash('sha256').update(JSON.stringify(context)).digest('hex').slice(0, 24)
  return `${sourceCacheKey(source)}|${imageHash}|${contextHash}`
}

function getCachedReference(key) {
  const entries = readReferenceCache()
  const hit = entries[key]
  return hit && typeof hit === 'object' ? hit : null
}

function putCachedReference(key, analysis) {
  const entries = readReferenceCache()
  entries[key] = analysis
  const rows = Object.entries(entries)
    .sort((a, b) => String((b[1] && b[1].analyzedAt) || '').localeCompare(String((a[1] && a[1].analyzedAt) || '')))
    .slice(0, MAX_REFERENCE_CACHE)
  writeReferenceCache(Object.fromEntries(rows))
}

/** 查找某张参考图最近一次 AI 理解结果（不要求本次 prompt/mode 与上次一致）。 */
export function lookupReferenceAnalysis(source) {
  const prefix = sourceCacheKey(source) + '|'
  const entries = readReferenceCache()
  let best = null
  for (const key of Object.keys(entries)) {
    if (!key.startsWith(prefix)) continue
    const item = entries[key]
    if (!item || typeof item !== 'object') continue
    if (!best || String(item.analyzedAt || '').localeCompare(String(best.analyzedAt || '')) > 0) best = item
  }
  return best
}

export async function analyzeReference(ctx, input = {}) {
  const body = isObj(input) ? input : {}
  const source = sourceOf(body)
  const name = clean(body.name || source.name || source.label, 80)
  const image = loadImageSource({ ...source, name: name || 'reference' }, name || 'reference')
  const project = body.projectId ? getProject(clean(body.projectId, 80)) : null
  const context = {
    prompt: clean(body.prompt, 1200),
    mode: clean(body.mode, 30),
    projectId: project ? project.id : '',
    projectUpdatedAt: project ? project.updatedAt : '',
    focus: clean(body.focus, 400),
  }
  const cacheKey = referenceCacheKey(source, image, context)
  const force = body.force === true || body.refresh === true
  if (!force) {
    const cached = getCachedReference(cacheKey)
    if (cached) {
      const analysis = { ...cached, cached: true }
      if (!ALLOWED_MODES.includes(analysis.suggestedMode)) analysis.suggestedMode = 'free'
      return { ok: true, analysis, cached: true }
    }
  }
  const out = await runVisionJson(ctx, {
    system: REFERENCE_SYSTEM,
    userText: buildUserText(source, {
      prompt: context.prompt,
      mode: context.mode,
      project,
      focus: context.focus,
    }),
    images: [image],
    maxTokens: 1500,
    label: '参考图理解',
  })
  const analysis = normalizeReferenceAnalysis(out.data, {
    model: out.model,
    provider: out.provider,
    usedImages: out.usedImages,
    analyzedAt: new Date().toISOString(),
    sourceName: name || image.name,
    cached: false,
  })
  putCachedReference(cacheKey, analysis)
  return { ok: true, analysis, cached: false }
}

const MAX_REFERENCE_BATCH = 8

function referenceBatchSummaryText(items) {
  const lines = [`批量参考图理解：共 ${items.length} 张，新分析 ${items.filter((x) => x.ok && !x.cached).length} 张，缓存 ${items.filter((x) => x.ok && x.cached).length} 张，失败 ${items.filter((x) => !x.ok).length} 张`]
  for (const item of items) {
    if (!item.ok) {
      lines.push(`- ${item.name || '参考图'}：失败（${item.error || '未知错误'}）`)
      continue
    }
    const a = item.analysis || {}
    const tags = Array.isArray(a.tags) && a.tags.length ? `｜标签：${a.tags.join('、')}` : ''
    lines.push(`- ${item.name || '参考图'}${item.cached ? '（缓存）' : ''}：${a.summary || a.subject || '（无摘要）'}${tags}`)
  }
  return lines.join('\n')
}

/**
 * 批量分析多张参考图；每张复用单图分析缓存，失败项不阻塞其他参考图。
 * input: { items: [{ source, name }] | sources: [...], prompt?, mode?, projectId?, focus?, force? }
 */
export async function analyzeReferenceBatch(ctx, input = {}) {
  const body = isObj(input) ? input : {}
  const rawList = Array.isArray(body.items) ? body.items : (Array.isArray(body.sources) ? body.sources : [])
  const list = rawList.slice(0, MAX_REFERENCE_BATCH)
  if (!list.length) throw Object.assign(new Error('批量参考图理解需要至少一张参考图'), { status: 400 })
  const items = []
  for (const raw of list) {
    const entry = isObj(raw) ? raw : {}
    const source = isObj(entry.source) ? entry.source : entry
    const name = clean(entry.name || source.name || source.label, 80) || '参考图'
    try {
      const result = await analyzeReference(ctx, {
        source,
        name,
        prompt: body.prompt,
        mode: body.mode,
        projectId: body.projectId,
        focus: body.focus,
        force: body.force === true,
      })
      items.push({ ok: true, name, source, analysis: result.analysis, cached: result.cached === true })
    } catch (e) {
      items.push({ ok: false, name, source, error: clean(e && e.message, 300) || '分析失败' })
    }
  }
  return {
    ok: true,
    total: items.length,
    analyzed: items.filter((x) => x.ok && !x.cached).length,
    cached: items.filter((x) => x.ok && x.cached).length,
    failed: items.filter((x) => !x.ok).length,
    items,
    summary: referenceBatchSummaryText(items),
  }
}

export function clearReferenceAnalysisCache() {
  try { writeReferenceCache({}) } catch { /* ignore */ }
}

/** 把参考图直接保存为本地素材（不调用生图模型，不做二次生成）。 */
export function saveReferenceAsAsset(input = {}) {
  const body = isObj(input) ? input : {}
  const source = sourceOf(body)
  const image = loadImageSource({ ...source, name: clean(body.name || source.name, 80) || 'reference' })
  const wantedCategory = body.category || source.category
  const category = CATEGORIES.includes(wantedCategory) ? wantedCategory : ''
  if (!category) throw Object.assign(new Error('请选择素材分类（characters / outfits / scenes / props / hairs / poses）'), { status: 400 })
  const dataUrl = `data:${image.mediaType};base64,${image.buf.toString('base64')}`
  const entry = saveEntry({
    category,
    name: clean(body.name, 80) || image.name,
    tags: Array.isArray(body.tags) ? body.tags : [],
    description: clean(body.description, 600),
    images: [{ name: clean(body.name, 80) || image.name, dataUrl }],
  })
  return { ok: true, entry }
}

export const __test = {
  REFERENCE_SYSTEM,
  normalizeReferenceAnalysis,
  buildUserText,
  STYLE_VALUES,
  referenceCachePath,
  referenceCacheKey,
  sourceCacheKey,
  referenceBatchSummaryText,
  lookupReferenceAnalysis,
}
