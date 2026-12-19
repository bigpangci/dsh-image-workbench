/**
 * 项目模板：可复用的项目创作配方（Style Bible + 镜头结构）。
 *
 * 模板不保存任何图片、参考图、角色 id、历史结果或运行时状态；
 * 内置模板写死在代码中（只读），用户模板持久化到
 * <DSH_HOME>/image-studio/workbench/project-templates.json。
 */
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'
import { isSelectableMode } from './prompt.js'
import { OUTFIT_MODES, createProject, getProject } from './projects.js'

export const MAX_PROJECT_TEMPLATES = 200
const MAX_TEMPLATE_SHOTS = 40
const PROJECT_TYPE_VALUES = ['general', 'character', 'scene', 'product', 'storyboard']

const TEXT_LIMITS = {
  type: 20,
  name: 80,
  description: 400,
  styleKeywords: 500,
  palette: 240,
  lighting: 240,
  camera: 240,
  composition: 240,
  avoid: 500,
  outfit: 500,
  notes: 1200,
}
const SHOT_TEXT_LIMITS = {
  title: 100,
  description: 1000,
  prompt: 2000,
  mode: 30,
  aspect: 20,
  resolution: 20,
  style: 80,
  requirement: 1200,
  outfitMode: 20,
  outfit: 500,
  note: 500,
}

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function text(v, max) { return typeof v === 'string' ? v.slice(0, max) : '' }
function clean(v, max) { return text(v, max).replace(/\r/g, '').trim() }
function fail(message, status = 400) { return Object.assign(new Error(message), { status }) }

function filePath() {
  return path.join(workbenchRoot(), 'project-templates.json')
}

function normalizeType(v) {
  const t = clean(v, 20)
  return PROJECT_TYPE_VALUES.includes(t) ? t : 'general'
}

function normalizeOutfitMode(v) {
  const m = clean(v, 20)
  return OUTFIT_MODES.includes(m) ? m : 'inherit'
}

function normalizeTemplateShot(raw) {
  const r = isObj(raw) ? raw : {}
  const mode = clean(r.mode, 30)
  const outfit = clean(r.outfit, SHOT_TEXT_LIMITS.outfit)
  let outfitMode = normalizeOutfitMode(r.outfitMode)
  if (outfitMode === 'reference') outfitMode = outfit ? 'text' : 'inherit'
  return {
    title: clean(r.title, SHOT_TEXT_LIMITS.title) || '未命名镜头',
    description: clean(r.description, SHOT_TEXT_LIMITS.description),
    prompt: clean(r.prompt, SHOT_TEXT_LIMITS.prompt),
    mode: mode && isSelectableMode(mode) ? mode : 'free',
    aspect: clean(r.aspect, SHOT_TEXT_LIMITS.aspect),
    resolution: clean(r.resolution, SHOT_TEXT_LIMITS.resolution),
    style: clean(r.style, SHOT_TEXT_LIMITS.style),
    requirement: text(r.requirement, SHOT_TEXT_LIMITS.requirement),
    outfitMode,
    outfit,
    note: clean(r.note, SHOT_TEXT_LIMITS.note),
  }
}

function normalizeTemplate(raw, fallbackId = '') {
  const r = isObj(raw) ? raw : {}
  const now = new Date().toISOString()
  const outfit = clean(r.outfit, TEXT_LIMITS.outfit)
  let outfitMode = normalizeOutfitMode(r.outfitMode)
  if (outfitMode === 'reference') outfitMode = outfit ? 'text' : 'inherit'
  const shots = (Array.isArray(r.shots) ? r.shots : [])
    .slice(0, MAX_TEMPLATE_SHOTS)
    .map((shot) => normalizeTemplateShot(shot))
  return {
    id: clean(r.id, 80) || fallbackId || `ptpl-${randomUUID().slice(0, 8)}`,
    name: clean(r.name, TEXT_LIMITS.name) || '未命名项目模板',
    description: clean(r.description, TEXT_LIMITS.description),
    type: normalizeType(r.type),
    builtIn: false,
    styleKeywords: clean(r.styleKeywords, TEXT_LIMITS.styleKeywords),
    palette: clean(r.palette, TEXT_LIMITS.palette),
    lighting: clean(r.lighting, TEXT_LIMITS.lighting),
    camera: clean(r.camera, TEXT_LIMITS.camera),
    composition: clean(r.composition, TEXT_LIMITS.composition),
    avoid: clean(r.avoid, TEXT_LIMITS.avoid),
    outfitMode,
    outfit,
    notes: clean(r.notes, TEXT_LIMITS.notes),
    shots,
    createdAt: text(r.createdAt, 40) || now,
    updatedAt: text(r.updatedAt, 40) || now,
  }
}

const BUILTIN_TEMPLATES_RAW = [
  {
    id: 'ptpl-builtin-character',
    name: '角色套图',
    description: '围绕同一角色生成头像、半身、全身与动作抓拍，适合先固定人物形象再扩展场景。',
    type: 'character',
    styleKeywords: '自然光, 干净背景, 电影感',
    palette: '柔和肤色，低饱和背景',
    lighting: '柔和自然光',
    camera: '85mm 人像镜头，浅景深',
    composition: '主体居中，留白干净',
    avoid: '不要文字，不要多余肢体',
    shots: [
      { title: '头像特写', prompt: '正面头像特写，清晰展示角色五官、发型与自然表情，干净背景', aspect: '3:4', resolution: '1K', style: 'photo' },
      { title: '半身展示', prompt: '正面半身展示，自然站姿，展示发型、服装与上半身细节', aspect: '3:4', resolution: '1K', style: 'photo' },
      { title: '全身站姿', prompt: '全身正面站姿，完整展示体型比例与服装廓形，纯色棚拍背景', aspect: '3:4', resolution: '2K', style: 'photo' },
      { title: '动作抓拍', prompt: '自然行走中的动作抓拍，回眸瞬间，电影感自然光与浅景深', aspect: '3:4', resolution: '1K', style: 'film' },
    ],
  },
  {
    id: 'ptpl-builtin-product',
    name: '商品图',
    description: '商品多角度、细节特写与场景摆放，保持商品外观一致，适合电商与展示图。',
    type: 'product',
    styleKeywords: '棚拍, 干净背景, 高级质感',
    palette: '中性灰与白色',
    lighting: '专业柔光箱布光',
    camera: '50mm 商品摄影',
    composition: '主体居中，留白干净',
    avoid: '不要文字，不要杂乱背景',
    shots: [
      { title: '正面主图', prompt: '商品正面展示，纯白背景，突出外形、材质与品牌标识', aspect: '1:1', resolution: '2K', style: 'studio' },
      { title: '45° 视角', prompt: '商品 45 度侧前方展示，展示立体结构与表面材质', aspect: '1:1', resolution: '2K', style: 'studio' },
      { title: '细节特写', prompt: '商品关键细节微距特写，清晰展示材质、纹理与做工', aspect: '1:1', resolution: '2K', style: 'studio' },
      { title: '场景摆放', prompt: '商品摆放在简洁生活场景中，自然光氛围，主体突出', aspect: '4:3', resolution: '2K', style: 'photo' },
      { title: '包装展示', prompt: '商品与包装并列展示，干净背景，专业棚拍布光', aspect: '1:1', resolution: '2K', style: 'studio' },
    ],
  },
  {
    id: 'ptpl-builtin-scene',
    name: '场景概念',
    description: '从全景建立到材质特写与夜间氛围，适合场景设计、环境概念与建模参考。',
    type: 'scene',
    styleKeywords: '概念设计, 电影感, 细节丰富',
    palette: '统一色调，冷暖对比',
    lighting: '氛围光与体积光',
    camera: '广角环境镜头',
    composition: '前景中景背景层次分明',
    avoid: '不要文字，不要人物特写',
    shots: [
      { title: '全景建立', prompt: '远景建立镜头，展示场景整体外观、空间结构与环境氛围', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '俯视布局', prompt: '高位俯拍场景布局，清晰展示空间分区、道路与主要建筑关系', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '入口视角', prompt: '站在场景入口向内看的第一人称视角，强调空间纵深与引导线', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '材质特写', prompt: '场景局部材质特写，展示表面纹理、磨损与光影细节', aspect: '1:1', resolution: '2K', style: 'photo' },
      { title: '夜晚氛围', prompt: '同一场景的夜晚版本，灯光与霓虹点亮，营造不同时间段氛围', aspect: '16:9', resolution: '1K', style: 'cyber' },
    ],
  },
  {
    id: 'ptpl-builtin-poster',
    name: '海报 / 封面',
    description: '适合活动海报、视频封面与系列主视觉，包含主画面、人物特写、背景延展与留白构图。',
    type: 'general',
    styleKeywords: '视觉冲击, 电影感, 高对比',
    palette: '高对比主色与点缀色',
    lighting: '戏剧性主光与轮廓光',
    camera: '35mm 电影镜头',
    composition: '主体突出，预留标题留白',
    avoid: '不要水印，不要杂乱背景，不要直接生成文字',
    shots: [
      { title: '主视觉横版', prompt: '横版主视觉海报画面，主体突出，背景有氛围层次，预留标题留白区域', aspect: '16:9', resolution: '2K', style: 'film' },
      { title: '人物特写封面', prompt: '人物半身特写封面，强眼神光与轮廓光，背景虚化', aspect: '3:4', resolution: '2K', style: 'film' },
      { title: '竖版海报', prompt: '竖版海报构图，上方留白，主体位于中下部，强视觉焦点', aspect: '3:4', resolution: '2K', style: 'film' },
      { title: '氛围背景', prompt: '纯氛围背景图，无人物，留出大面积文字排版空间', aspect: '16:9', resolution: '1K', style: 'cyber' },
    ],
  },
  {
    id: 'ptpl-builtin-character-sheet',
    name: '人物设定',
    description: '角色正侧背三视图、面部表情与服装细节，适合建模、动画与角色制作参考。',
    type: 'character',
    styleKeywords: '角色设定, 干净背景, 细节清晰',
    palette: '中性灰背景与清晰轮廓',
    lighting: '均匀棚拍柔光',
    camera: '85mm 人像镜头',
    composition: '主体居中，全身完整入画',
    avoid: '不要文字，不要遮挡，不要裁切头部或脚部',
    shots: [
      { title: '正面全身', prompt: '角色正面全身站姿，中性表情，纯色背景，展示完整体型与服装', aspect: '3:4', resolution: '2K', style: 'photo' },
      { title: '侧面全身', prompt: '角色正侧面全身站姿，纯色背景，展示轮廓与发型侧面', aspect: '3:4', resolution: '2K', style: 'photo' },
      { title: '背面全身', prompt: '角色背面全身站姿，纯色背景，展示发型背面与服装背部设计', aspect: '3:4', resolution: '2K', style: 'photo' },
      { title: '表情特写', prompt: '角色面部表情特写，自然微笑，清晰五官与皮肤质感', aspect: '3:4', resolution: '2K', style: 'photo' },
      { title: '服装细节', prompt: '角色服装材质与配饰细节特写，清晰展示纹理与做工', aspect: '1:1', resolution: '2K', style: 'photo' },
    ],
  },
  {
    id: 'ptpl-builtin-scene-angles',
    name: '场景多角度',
    description: '同一场景的正面全景、俯视布局、侧面视角、局部细节与夜景版本，方便建模和美术设定。',
    type: 'scene',
    styleKeywords: '场景设定, 多角度, 一致性',
    palette: '统一环境色调',
    lighting: '统一自然氛围光',
    camera: '广角环境镜头',
    composition: '空间关系清晰，细节丰富',
    avoid: '不要文字，不要人物特写，不要随机改变建筑结构',
    shots: [
      { title: '正面全景', prompt: '场景正面全景，展示整体外观与空间结构，作为其他角度的主参考', aspect: '16:9', resolution: '2K', style: 'film' },
      { title: '俯视布局', prompt: '场景正俯视布局图，清晰展示建筑、道路、区域划分与比例关系', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '侧面视角', prompt: '场景侧面视角，与正面全景保持同一场景结构、材质与光线', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '局部细节', prompt: '场景局部建筑或材质特写，展示表面纹理与使用痕迹', aspect: '1:1', resolution: '2K', style: 'photo' },
      { title: '夜景版本', prompt: '同一场景的夜景版本，灯光点亮，保持结构一致，氛围切换为夜晚', aspect: '16:9', resolution: '1K', style: 'cyber' },
    ],
  },
  {
    id: 'ptpl-builtin-storyboard',
    name: '短分镜',
    description: '适用于一小段叙事的镜头结构：建立、动作、对话、特写与收尾空镜。',
    type: 'storyboard',
    styleKeywords: '电影感, 连贯镜头, 叙事',
    palette: '统一色调，情绪递进',
    lighting: '自然氛围光',
    camera: '24mm 与 50mm 电影镜头',
    composition: '三分法，强调空间关系',
    avoid: '不要文字，不要镜头跳轴',
    shots: [
      { title: '远景建立', prompt: '远景建立镜头，交代环境、时间与人物位置关系', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '中景动作', prompt: '中景镜头，人物处于动作进行中，背景保留环境信息', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '过肩对话', prompt: '过肩镜头，前景人物肩部虚化，焦点落在对面人物表情', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '细节特写', prompt: '手部或关键道具特写，强调情绪与剧情线索', aspect: '16:9', resolution: '1K', style: 'film' },
      { title: '结尾空镜', prompt: '无人物收尾空镜，环境氛围延续，留下余韵与想象空间', aspect: '16:9', resolution: '1K', style: 'film' },
    ],
  },
]

const BUILTIN_TEMPLATES = BUILTIN_TEMPLATES_RAW.map((raw) => Object.assign(normalizeTemplate(raw, raw.id), { builtIn: true }))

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

export function getProjectTemplatesLoadWarning() { return lastLoadWarning }

export function invalidateProjectTemplatesCache() {
  cache = { path: '', sig: '', items: null }
  lastLoadWarning = ''
}

export function __resetProjectTemplatesCacheForTest() { invalidateProjectTemplatesCache() }

function readCustom() {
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
    if (!Array.isArray(raw)) throw new Error('项目模板文件不是数组')
    const items = raw.slice(0, MAX_PROJECT_TEMPLATES).map((item, index) => normalizeTemplate(item, `ptpl-legacy-${index}`))
    cache = { path: file, sig, items }
    lastLoadWarning = ''
    return items.slice()
  } catch (e) {
    const backup = preserveCorrupt(file)
    lastLoadWarning = backup
      ? `项目模板文件无法读取或解析，已保留损坏副本：${backup}`
      : `项目模板文件无法读取或解析：${String(e?.message || e)}`
    cache = { path: file, sig, items: [] }
    return []
  }
}

function writeCustom(items) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = filePath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(items, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
  cache = { path: file, sig: fileSignature(file), items: items.slice() }
  lastLoadWarning = ''
}

function sortCustom(items) {
  return items.slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
}

/** 列出内置模板（只读）+ 用户自定义模板。 */
export function listProjectTemplates() {
  return sortCustom(readCustom()).concat(BUILTIN_TEMPLATES)
}

export function getProjectTemplate(id) {
  const key = clean(id, 80)
  if (!key) return null
  return listProjectTemplates().find((t) => t.id === key) || null
}

/** 备份导出用：只导出用户自定义模板（内置模板随代码版本走）。 */
export function exportProjectTemplates() {
  return sortCustom(readCustom())
}

/** 备份导入用：按 id 合并，冲突时改名追加。 */
export function importProjectTemplates(records = []) {
  const list = Array.isArray(records) ? records : []
  const all = readCustom()
  const ids = new Set(all.map((t) => t.id).concat(BUILTIN_TEMPLATES.map((t) => t.id)))
  let imported = 0
  let skipped = 0
  for (const raw of list) {
    if (!isObj(raw)) { skipped++; continue }
    if (all.length >= MAX_PROJECT_TEMPLATES) { skipped++; continue }
    const item = normalizeTemplate(raw)
    if (!item.name || item.name === '未命名项目模板') { skipped++; continue }
    if (ids.has(item.id)) {
      do { item.id = `ptpl-${randomUUID().slice(0, 8)}` } while (ids.has(item.id))
      item.name = `${item.name}（导入）`
    }
    all.push(item)
    ids.add(item.id)
    imported++
  }
  if (imported > 0) writeCustom(all)
  return { imported, skipped, total: all.length }
}

export function createProjectTemplate(input = {}) {
  const src = isObj(input) ? input : {}
  const projectId = clean(src.projectId, 80)
  let raw = src
  if (projectId) {
    const project = getProject(projectId)
    if (!project) throw fail('项目不存在', 404)
    raw = {
      name: clean(src.name, TEXT_LIMITS.name) || `${project.name} 模板`,
      description: clean(src.description, TEXT_LIMITS.description) || project.brief || '',
      type: project.type,
      styleKeywords: project.styleKeywords,
      palette: project.palette,
      lighting: project.lighting,
      camera: project.camera,
      composition: project.composition,
      avoid: project.avoid,
      outfitMode: project.outfitMode,
      outfit: project.outfit,
      notes: project.notes,
      shots: (Array.isArray(project.shots) ? project.shots : []).map((shot) => normalizeTemplateShot(shot)),
    }
  }
  const items = readCustom()
  if (items.length >= MAX_PROJECT_TEMPLATES) throw fail(`项目模板最多保存 ${MAX_PROJECT_TEMPLATES} 个`, 413)
  const now = new Date().toISOString()
  const template = normalizeTemplate({
    ...(isObj(raw) ? raw : {}),
    id: `ptpl-${randomUUID().slice(0, 8)}`,
    createdAt: now,
    updatedAt: now,
  })
  if (!template.name || template.name === '未命名项目模板') throw fail('模板名称不能为空')
  if (!template.shots.length) throw fail('模板至少需要一个镜头')
  items.push(template)
  writeCustom(items)
  return template
}

export function updateProjectTemplate(id, patch = {}) {
  const key = clean(id, 80)
  if (BUILTIN_TEMPLATES.some((t) => t.id === key)) throw fail('内置模板只读，不能修改', 409)
  const items = readCustom()
  const index = items.findIndex((t) => t.id === key)
  if (index < 0) throw fail('项目模板不存在', 404)
  const current = items[index]
  const src = isObj(patch) ? patch : {}
  const next = normalizeTemplate({
    ...current,
    ...src,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  })
  if (src.shots !== undefined && !next.shots.length) throw fail('模板至少需要一个镜头')
  items[index] = next
  writeCustom(items)
  return next
}

export function deleteProjectTemplate(id) {
  const key = clean(id, 80)
  if (BUILTIN_TEMPLATES.some((t) => t.id === key)) throw fail('内置模板只读，不能删除', 409)
  const items = readCustom()
  const next = items.filter((t) => t.id !== key)
  if (next.length === items.length) throw fail('项目模板不存在', 404)
  writeCustom(next)
  return { ok: true, id: key }
}

/** 用模板新建一个普通项目（镜头全部从待生成开始）。 */
export function applyProjectTemplate(id, options = {}) {
  const template = getProjectTemplate(id)
  if (!template) throw fail('项目模板不存在', 404)
  const opts = isObj(options) ? options : {}
  const name = clean(opts.name, TEXT_LIMITS.name) || template.name
  const shots = template.shots.map((shot) => Object.assign({}, shot, { id: `shot-${randomUUID().slice(0, 8)}` }))
  return createProject({
    name,
    type: template.type,
    brief: template.description,
    styleKeywords: template.styleKeywords,
    palette: template.palette,
    lighting: template.lighting,
    camera: template.camera,
    composition: template.composition,
    avoid: template.avoid,
    outfitMode: template.outfitMode,
    outfit: template.outfit,
    notes: template.notes,
    shots,
  })
}

/** 导出单个项目模板为可分享 JSON（内置模板也可导出）。 */
export function exportProjectTemplate(id) {
  const template = getProjectTemplate(id)
  if (!template) throw fail('项目模板不存在', 404)
  const copy = normalizeTemplate(template, template.id)
  delete copy.id
  delete copy.builtIn
  delete copy.createdAt
  delete copy.updatedAt
  return {
    format: 'dsh-image-workbench-project-template',
    version: 1,
    exportedAt: new Date().toISOString(),
    template: copy,
  }
}

/** 导入项目模板 JSON：始终生成新 id，重名时追加（导入）。 */
export function importProjectTemplatePayload(input = {}) {
  const src = isObj(input) ? input : {}
  const raw = isObj(src.template) ? src.template : src
  if (src.format && src.format !== 'dsh-image-workbench-project-template') throw fail('不是图片工作台的项目模板文件')
  if (src.version !== undefined && Number(src.version) > 1) throw fail('模板文件版本较新，请先升级工作台后再导入')
  const items = readCustom()
  if (items.length >= MAX_PROJECT_TEMPLATES) throw fail(`项目模板最多保存 ${MAX_PROJECT_TEMPLATES} 个`, 413)
  const now = new Date().toISOString()
  const template = normalizeTemplate({
    ...raw,
    id: `ptpl-${randomUUID().slice(0, 8)}`,
    builtIn: false,
    createdAt: now,
    updatedAt: now,
  })
  if (!template.name || template.name === '未命名项目模板') throw fail('模板名称不能为空')
  if (!template.shots.length) throw fail('模板至少需要一个镜头')
  const taken = new Set(items.map((t) => t.name).concat(BUILTIN_TEMPLATES.map((t) => t.name)))
  if (taken.has(template.name)) {
    let name = `${template.name}（导入）`
    let n = 2
    while (taken.has(name)) name = `${template.name}（导入 ${n++}）`
    template.name = name
  }
  items.push(template)
  writeCustom(items)
  return { template, items: listProjectTemplates() }
}

export const __test = {
  normalizeTemplate,
  BUILTIN_TEMPLATES,
}
