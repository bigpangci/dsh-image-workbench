/**
 * 创作模式定义、槽位校验与提示词组装。
 * 完整提示词用于界面查看；实际发给 Seedream 5.5 的提示词按配置压缩到建议字数内。
 */
import { MAX_REFS, roleOverrideInstruction } from './refs.js'
import { analyzePromptQuality } from './prompt-quality.js'

export const SLOT_DEFS = {
  base: { label: '原图', role: 'base', hint: '被修改 / 换装 / 重绘的底图；换装时可关联角色代替' },
  character: { label: '角色', role: 'character', hint: '固定人物长相与特征' },
  outfit: { label: '服饰', role: 'outfit', hint: '服装、配饰参考' },
  pose: { label: '姿势', role: 'pose', hint: '动作与构图参考' },
  scene: { label: '场景', role: 'scene', hint: '环境、光线与氛围参考' },
  prop: { label: '道具', role: 'prop', hint: '道具或静物参考' },
  extra: { label: '补充', role: 'extra', hint: '其他参考图' },
}
export const SLOT_ORDER = ['base', 'character', 'outfit', 'pose', 'scene', 'prop', 'extra']

export const MODE_DEFS = {
  free: {
    label: '自由创作', icon: 'sparkles', goal: '从零开始，自由组合本地库、在线参考和上传素材',
    slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: [],
    promptLabel: '画面描述', prompt: '窝在卧室的床上看手机，午后阳光从窗帘缝隙照进来，氛围慵懒放松',
    button: '直接生成', showStyles: true,
    requirement: '根据画面描述和参考图生成一张完整图片，主体清晰、构图完整、光影自然。',
    compact: '按描述生成完整图片。',
  },
  edit: {
    label: '局部修改', icon: 'edit', goal: '只改指定局部内容（背景 / 物件 / 细节），其余保持不变',
    slots: ['base', 'character', 'extra'], required: ['base'],
    promptLabel: '修改描述', prompt: '把原图里的背景换成海边日落，人物姿势和服装保持不变',
    button: '生成编辑图', showStyles: false,
    requirement: '保持原图未被修改区域、人物长相、姿势、构图和背景不变，只修改描述中指定的内容，输出修改后的完整图片。',
    compact: '保留原图其余部分，只改指定区域。',
  },
  wardrobe: {
    label: '换装', icon: 'shirt', goal: '给人物换上指定服饰：有原图时保持姿势与构图，关联角色时可直接用角色参考',
    slots: ['base', 'character', 'outfit', 'scene', 'extra'], required: ['outfit'], requiredAny: ['base', 'character'],
    promptLabel: '换装要求', prompt: '把人物换成参考图中的服饰，保持人物长相与体型一致，注意服装材质与褶皱自然',
    button: '换装生成', showStyles: false,
    requirement: '保持人物长相、姿势、镜头和背景不变，只把服装替换为服饰参考图，服装材质、褶皱与光影自然，不改变人物身份。',
    compact: '保持人物与构图，只替换服装。',
  },
  character: {
    label: '角色出演', icon: 'user', goal: '固定角色长相与设定，让角色进入新的场景与姿势',
    slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['character'],
    promptLabel: '画面描述', prompt: '让角色出现在新的场景中，保持角色长相、发型和标志性特征一致，动作自然放松',
    button: '角色生成', showStyles: true,
    requirement: '保持角色参考图中的长相、发型、体型和标志性特征一致，让角色自然进入画面描述中的场景与动作。',
    compact: '保持角色特征一致，动作、服装与场景按画面描述，不复刻参考图姿势。',
  },
  pose: {
    label: '姿势复刻', icon: 'pose', goal: '复刻参考图中的动作、构图和镜头，人物与服装按你的设定',
    slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['pose'],
    promptLabel: '画面描述', prompt: '保持人物长相和服装设定，按姿势参考图中的动作与镜头构图重新绘制，场景氛围保持一致',
    button: '姿势生成', showStyles: true,
    requirement: '复刻姿势参考图中的动作、手势、身体朝向、景别和镜头构图，人物长相与服装按设定保持一致。',
    compact: '按参考动作与构图重绘。',
  },
  sheet: {
    // 旧版模式：不再出现在公开模式列表 / 新入口，仅保留用于旧历史重试与旧项目/草稿兼容。
    label: '设定图 / 三视图（旧版）', icon: 'layers', goal: '旧版兼容：生成标准三视图或设定稿',
    slots: ['character', 'outfit', 'prop', 'scene', 'extra'], requiredAny: ['character', 'outfit', 'prop', 'scene'],
    promptLabel: '设定图 / 三视图要求', prompt: '生成标准三视图设定图：正面、侧面、背面，中性展示姿态，纯色背景，比例一致，不添加无关场景元素',
    button: '生成设定图', showStyles: true,
    requirement: '生成标准三视图设定图：正面、侧面、背面，中性展示姿态，纯色背景，比例一致，不添加无关场景元素。',
    compact: '生成正面/侧面/背面三视图，纯色背景。',
  },
  style: {
    label: '风格重绘', icon: 'palette', goal: '保持原图主体与构图，只把画面转换成新的画风',
    slots: ['base', 'character', 'extra'], required: ['base'],
    promptLabel: '重绘要求', prompt: '保持原图主体、姿势、构图和场景布局不变，只转换画风、笔触与色彩质感，不要增删主要元素',
    button: '风格重绘', showStyles: true,
    requirement: '保持原图主体、姿势、构图和场景布局不变，只转换画风、笔触与色彩质感，不要增删主要元素。',
    compact: '保持构图主体，只转换画风。',
  },
}

export const MODE_ORDER = ['free', 'edit', 'wardrobe', 'character', 'pose', 'style']

/** 新入口允许的模式（style 是局部修改内的二级切换，保留给 Agent / 旧模板兼容）。 */
export function isSelectableMode(mode) {
  return mode === 'style' || MODE_ORDER.includes(mode)
}

export const STYLE_GROUPS = {
  photo: '摄影',
  illustration: '插画',
  threeD: '3D / 手办',
  stylized: '风格化',
  utility: '功能',
}

export const STYLE_PRESETS = [
  { value: '', label: '不指定（跟随参考图）', prompt: '', group: 'utility' },
  { value: 'photo', label: '写实人像摄影', prompt: '写实人像摄影，自然光线，真实皮肤质感', group: 'photo' },
  { value: 'film', label: '电影感剧照', prompt: '电影感剧照，浅景深，电影级打光', group: 'photo' },
  { value: 'documentary', label: '纪实抓拍', prompt: '纪实摄影抓拍感，自然环境光，真实瞬间，轻微颗粒', group: 'photo' },
  { value: 'studio', label: '时尚棚拍', prompt: '时尚杂志棚拍，干净背景，专业布光，高级质感', group: 'photo' },
  { value: 'anime', label: '日系二次元插画', prompt: '日系二次元插画风格，干净线条，柔和上色', group: 'illustration' },
  { value: 'webtoon', label: '韩系网漫', prompt: '韩系网漫风格，清爽线稿，通透配色，人物精致', group: 'illustration' },
  { value: 'watercolor', label: '水彩手绘', prompt: '水彩手绘插画，透明叠色，纸张纹理，留白呼吸感', group: 'illustration' },
  { value: 'oil', label: '厚涂油画', prompt: '厚涂数字油画，明显笔触，丰富光影层次，油画质感', group: 'illustration' },
  { value: 'guofeng', label: '国风工笔', prompt: '国风工笔与东方幻想，细腻线描，雅致配色，留白构图', group: 'illustration' },
  { value: 'pixel', label: '像素艺术', prompt: '像素艺术，清晰像素格，复古游戏色彩', group: 'illustration' },
  { value: '2.5d', label: '2.5D 游戏立绘', prompt: '2.5D 游戏角色立绘，精致渲染', group: 'threeD' },
  { value: '3d', label: '3D 盲盒 / 黏土', prompt: '3D 盲盒手办质感，圆润黏土材质，柔和棚拍光，细节精致', group: 'threeD' },
  { value: 'cyber', label: '赛博朋克霓虹', prompt: '赛博朋克风格，霓虹灯光，夜景', group: 'stylized' },
  { value: 'dark', label: '暗黑奇幻', prompt: '暗黑奇幻概念艺术，戏剧性光影，厚重氛围，史诗感', group: 'stylized' },
  { value: 'y2k', label: 'Y2K 复古', prompt: 'Y2K 千禧复古风格，高饱和糖果色，金属与光泽质感', group: 'stylized' },
  { value: 'sheet', label: '白底全身展示', prompt: '纯白背景，全身展示，无文字无水印', group: 'utility' },
]

function normalizeMode(mode) {
  return typeof mode === 'string' && Object.hasOwn(MODE_DEFS, mode) ? mode : 'free'
}

/** 校验模式必填槽位与总参考图数量。refs 是按槽位分组的 map。 */
export function validateMode(mode, slots = {}, maxRefs = MAX_REFS) {
  const m = MODE_DEFS[normalizeMode(mode)]
  const errors = []
  const count = (slot) => (Array.isArray(slots?.[slot]) ? slots[slot].length : 0)
  for (const slot of m.required || []) {
    if (count(slot) === 0) {
      if (mode === 'wardrobe' && slot === 'outfit') {
        errors.push('「换装」需要至少一张服饰参考图；没有服饰素材、只想按文字设计新服装时，改用「角色出演」模式，并在角色引用中传 roleOverride:{outfit:"..."}（或顶层 roleOverrides），会在本次解除服装锁定且不改变角色档案')
      } else {
        errors.push(`「${m.label}」需要至少一张${SLOT_DEFS[slot]?.label || slot}参考图`)
      }
    }
  }
  if (Array.isArray(m.requiredAny) && m.requiredAny.length > 0 && !m.requiredAny.some((slot) => count(slot) > 0)) {
    errors.push(`「${m.label}」需要至少一张${m.requiredAny.map((s) => SLOT_DEFS[s]?.label || s).join(' / ')}参考图`)
  }
  const total = SLOT_ORDER.reduce((sum, slot) => sum + count(slot), 0)
  if (total > maxRefs) errors.push(`参考图共 ${total} 张，超过当前模型上限 ${maxRefs} 张`)
  if (count('base') > 1) errors.push('原图槽位只能放 1 张图片')
  return { ok: errors.length === 0, errors, total }
}

/** 输入可以是 [{role,...}] 扁平数组，或按槽位分组的 {slot: []}。 */
export function flattenRefs(refs) {
  if (Array.isArray(refs)) return refs
  const out = []
  if (!refs || typeof refs !== 'object') return out
  for (const slot of SLOT_ORDER) {
    const list = Array.isArray(refs[slot]) ? refs[slot] : []
    for (const r of list) out.push({ ...r, role: r.role || slot })
  }
  return out
}

function refsBySlot(refs) {
  const slots = {}
  if (Array.isArray(refs)) {
    for (const r of refs) {
      const role = Object.hasOwn(SLOT_DEFS, r.role) ? r.role : 'extra'
      if (!slots[role]) slots[role] = []
      slots[role].push(r)
    }
  } else if (refs && typeof refs === 'object') {
    for (const [key, list] of Object.entries(refs)) {
      if (Object.hasOwn(SLOT_DEFS, key) && Array.isArray(list)) slots[key] = list
    }
  }
  return slots
}

function clip(s, max) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  if (max <= 0) return ''
  if (t.length <= max) return t
  if (max === 1) return '…'
  let n = max - 1
  const code = t.charCodeAt(n - 1)
  if (code >= 0xD800 && code <= 0xDBFF) n = Math.max(0, n - 1)
  return `${t.slice(0, n)}…`
}

function refCaption(r, labelMax) {
  const slot = SLOT_DEFS[r.role]?.label || '参考'
  const raw = typeof r.label === 'string' ? r.label.trim() : ''
  const label = raw && raw !== slot ? (labelMax ? clip(raw, labelMax) : raw) : ''
  return slot + (label ? `·${label}` : '')
}

// 素材库 / 上传参考图常常没有描述字段；按槽位给出可执行说明，避免只写“保持主体特征”。
const REF_FALLBACK_DESCRIPTIONS = {
  base: '保留原图主体、姿势与构图，仅按画面描述修改指定内容',
  character: '保持人物脸型、发型与气质一致',
  outfit: '保持服装款式、颜色、材质与配饰，仅参考服饰本身',
  pose: '复刻参考图的动作、手势、朝向与景别构图',
  scene: '参考场景布局、光线与色调',
  prop: '参考道具造型、颜色与材质',
  extra: '按画面描述合理参考图中元素',
}

function refDescriptionOf(r) {
  const desc = typeof r.description === 'string' ? r.description.trim() : ''
  return desc || REF_FALLBACK_DESCRIPTIONS[r.role] || '按参考图内容保持主体特征'
}

/**
 * 压缩提示词保留参考图编号、槽位标签与描述：先保证每张参考图都有编号与标签，
 * 再把剩余预算平均分给各图描述，避免固定截成 24 字后丢失角色身份 / 服装 / 姿势要点。
 */
function refsSummary(refs, budget, labelMax = 18, descMax = 240) {
  if (budget <= 0 || refs.length === 0) return ''
  const items = refs.map((r, i) => ({
    head: `图${i + 1}（${refCaption(r, labelMax)}）`,
    desc: refDescriptionOf(r).replace(/\s+/g, ' ').trim(),
  }))
  const baseLen = items.reduce((sum, item) => sum + item.head.length, 0) + Math.max(0, items.length - 1)
  if (baseLen > budget) {
    let out = ''
    for (const item of items) {
      const next = out ? `${out}、${item.head}` : item.head
      if (next.length > budget) break
      out = next
    }
    return out || clip(items[0].head, budget)
  }
  let remaining = Math.min(descMax * items.length + items.length, budget - baseLen)
  let descLeft = items.filter((item) => item.desc).length
  const parts = []
  for (const item of items) {
    if (!item.desc || descLeft <= 0) { parts.push(item.head); continue }
    const share = Math.floor(remaining / descLeft)
    const desc = share > 1 ? clip(item.desc, Math.min(descMax, share - 1)) : ''
    if (desc) {
      parts.push(`${item.head}：${desc}`)
      remaining -= 1 + desc.length
    } else {
      parts.push(item.head)
    }
    descLeft--
  }
  let out = ''
  for (const part of parts) {
    const next = out ? `${out}、${part}` : part
    if (next.length > budget) return out || clip(part, budget)
    out = next
  }
  return out
}

/** 按空格 / 标点边界截取，避免英文单词和中文半句被截断。 */
function clipAtBoundary(text, max) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim()
  if (max <= 0) return ''
  if (raw.length <= max) return raw
  if (max <= 1) return ''
  const hard = raw.slice(0, max)
  const minBoundary = Math.max(2, Math.floor(max * 0.45))
  const boundary = /[\s，。；：！？、,.;:!?]/
  for (let i = hard.length - 1; i >= minBoundary; i--) {
    if (!boundary.test(hard[i])) continue
    if (/\s/.test(hard[i])) {
      const head = raw.slice(0, i).trimEnd().replace(/[，,；;、：:]+$/, '')
      if (!head) continue
      return head.length + 1 <= max ? `${head}…` : head
    }
    if (/[。.!?！？]/.test(hard[i])) return raw.slice(0, i + 1).trimEnd()
    return raw.slice(0, i).trimEnd()
  }
  const n = Math.min(raw.length, Math.max(0, max - 1))
  const code = raw.charCodeAt(n - 1)
  const safe = code >= 0xD800 && code <= 0xDBFF ? Math.max(0, n - 1) : n
  return safe > 0 ? `${raw.slice(0, safe).trimEnd()}…` : '…'
}

/** 项目风格压缩：按字段边界截取，预算极小时只保留关键词内容。 */
function compactProjectStyle(projectStyle, budget) {
  const raw = String(projectStyle || '').trim()
  if (!raw || budget <= 0) return ''
  if (raw.length <= budget) return raw
  const labelMatch = raw.match(/^([^：]{1,8})：(.+)$/s)
  if (labelMatch && budget < 24) {
    return clipAtBoundary(labelMatch[2], budget)
  }
  const segments = raw.split(/[；;]/).map((s) => s.trim()).filter(Boolean)
  let out = ''
  for (const seg of segments) {
    const next = out ? `${out}；${seg}` : seg
    if (next.length <= budget) { out = next; continue }
    if (!out) return clipAtBoundary(seg, budget)
    const spare = budget - out.length - 1
    if (spare >= 6) return `${out}；${clipAtBoundary(seg, spare)}`
    break
  }
  return clipAtBoundary(out || raw, budget)
}

function compactPoseRule(refs) {
  const poseRefs = (Array.isArray(refs) ? refs : []).map(function (ref, i) {
    return { ref: ref, index: i + 1 }
  }).filter(function (item) { return item.ref && item.ref.role === 'pose' })
  if (!poseRefs.length) return ''
  const indexes = poseRefs.map(function (item) { return `图${item.index}` }).join('、')
  const label = clip(poseRefs[0].ref.label || '', 24)
  return `姿势强约束：严格复刻${indexes}${label ? `「${label}」` : ''}的动作、手势、朝向、景别与构图；只学姿势，不复刻人台外观、原服装与背景。`
}

function buildCompact({ prompt, outfit, refs, aspect, styleText, projectStyle, requirement, priority, maxChars }) {
  const head = `【画幅：${aspect}】`
  const joinParts = (list) => {
    let out = ''
    for (const part of list) {
      if (!part) continue
      if (!out) { out = part; continue }
      out += /[。.!?！？]$/.test(out) ? part : `。${part}`
    }
    return out
  }
  const promptRaw = String(prompt || '').trim()
  const outfitRaw = String(outfit || '').trim()
  const reqRaw = String(requirement || '').trim()
  const styleRaw = String(styleText || '').trim()
  const projectRaw = String(projectStyle || '').trim()
  const poseRule = compactPoseRule(refs)
  const posePart = poseRule ? clipAtBoundary(poseRule, Math.min(84, Math.max(28, Math.floor(maxChars * 0.2)))) : ''

  // 用户 requirement 是显式约束，优先于画面描述与参考图摘要；不再固定压到 60 字。
  const outfitPart = outfitRaw ? clipAtBoundary(outfitRaw, Math.min(outfitRaw.length, Math.max(16, Math.floor(maxChars * 0.24)))) : ''
  const stylePart = styleRaw ? clipAtBoundary(styleRaw, Math.min(styleRaw.length, Math.max(10, Math.floor(maxChars * 0.12)), 40)) : ''
  const baseFixedParts = [priority, outfitPart, posePart, stylePart].filter(Boolean)
  const baseFixedLen = baseFixedParts.reduce((sum, part) => sum + part.length, 0) + baseFixedParts.length
  const promptFloor = Math.min(promptRaw.length, Math.max(24, Math.floor(maxChars * 0.15)))
  const reqBudget = Math.max(0, maxChars - head.length - baseFixedLen - promptFloor)
  const reqPart = reqRaw && reqBudget >= 8
    ? clipAtBoundary(reqRaw, Math.min(reqRaw.length, reqBudget))
    : ''
  const fixedParts = [priority, outfitPart, reqPart, posePart, stylePart].filter(Boolean)
  const fixedLen = fixedParts.reduce((sum, part) => sum + part.length, 0) + fixedParts.length
  const promptPart = clipAtBoundary(promptRaw, Math.min(promptRaw.length, Math.max(8, maxChars - head.length - fixedLen)))
  let out = joinParts([`${head}${promptPart}`].concat(fixedParts))

  let refsTruncated = false
  if (refs.length) {
    const prefix = '参考图：'
    const room = maxChars - out.length - (out ? 1 : 0) - prefix.length
    const refText = room >= 12 ? refsSummary(refs, room) : ''
    const fullRefs = refsSummary(refs, Number.MAX_SAFE_INTEGER)
    if (refText) out = joinParts([out, `${prefix}${refText}`])
    if (!refText || !out.includes(fullRefs)) refsTruncated = true
  }

  const appendProject = (raw) => {
    if (!raw) return
    const prefix = '项目风格：'
    const room = maxChars - out.length - 1 - prefix.length
    if (room < 6) return
    const body = compactProjectStyle(raw, Math.min(raw.length, room))
    if (body) out = joinParts([out, `${prefix}${body}`])
  }
  appendProject(projectRaw)

  if (out.length > maxChars) out = clipAtBoundary(out, maxChars)
  return {
    text: out,
    stats: {
      prompt: promptPart.length < promptRaw.length,
      outfit: !!outfitRaw && outfitPart.length < outfitRaw.length,
      requirement: (!!reqRaw && !out.includes(reqRaw)) || (!!priority && !out.includes(priority)),
      style: !!styleRaw && stylePart.length < styleRaw.length,
      projectStyle: !!projectRaw && !out.includes(projectRaw),
      pose: !!poseRule && posePart.length < poseRule.length,
      refs: refs.length > 0 && refsTruncated,
    },
  }
}

/**
 * @param o { mode, prompt, refs, style, aspect, compact, maxChars, maxRefs }
 * refs 可传扁平的已解析参考图数组（由 engine 填好 role/label/description），或按槽位分组。
 */
export function buildPrompts(o = {}) {
  const mode = normalizeMode(o.mode)
  const def = MODE_DEFS[mode]
  const prompt = String(o.prompt || '').trim()
  const aspect = String(o.aspect || '3:4')
  const maxRefs = Math.max(1, Number(o.maxRefs) || MAX_REFS)
  const flatRefs = flattenRefs(o.refs).slice(0, maxRefs).map((r, i) => ({ ...r, index: i }))
  const slots = refsBySlot(o.refs)
  const validation = validateMode(mode, slots, maxRefs)
  if (prompt === '') validation.errors.push('先写一下要画什么')
  validation.ok = validation.errors.length === 0
  const roleOnlyWardrobe = mode === 'wardrobe' && !(slots.base || []).length && (slots.character || []).length > 0
  const defaultRequirement = roleOnlyWardrobe
    ? '保持角色参考图中的长相、发型、体型与身份一致，把服装替换为服饰参考图中的服装，姿势与构图可自然参考角色参考图，服装材质、褶皱与光影自然，不复刻角色原服装。'
    : def.requirement
  const defaultCompactRequirement = roleOnlyWardrobe ? '保持角色特征，换上服饰参考图中的服装。' : def.compact

  const stylePreset = STYLE_PRESETS.find((s) => s.value === (o.style || '')) || STYLE_PRESETS[0]
  const styleText = stylePreset.prompt || String(o.style || '').trim()
  const maxChars = Math.max(100, Number(o.maxChars) || 600)
  const hasCustomRequirement = o.requirement !== undefined && o.requirement !== null
  let customRequirement = hasCustomRequirement ? String(o.requirement).replace(/\s+/g, ' ').trim() : ''
  const annotationRule = o.annotation === true ? '只修改图中标注区域，其余内容保持不变。' : ''
  // 历史重试可能传回已组装的要求。只剥离匹配的自动文案，再按当前图片顺序生成。
  if (annotationRule && customRequirement.startsWith(annotationRule)) {
    customRequirement = customRequirement.slice(annotationRule.length).trim()
  }
  const roleNotes = []
  const compactNotes = []
  for (const change of o.roleOverrides || []) {
    const note = roleOverrideInstruction(change)
    const pictures = flatRefs.filter((ref) => ref.roleId === change.roleId)
    if (!note || !pictures.length) continue
    const numbers = pictures.map((ref) => '图' + (ref.index + 1)).join('、')
    const lead = pictures.find((ref) => typeof ref.roleMain === 'boolean')
    const tag = lead ? (lead.roleMain ? '主角' : '配角') : ''
    const target = numbers + tag + '「' + (pictures[0].roleName || change.roleName || change.roleId) + '」：'
    roleNotes.push(target + note)
    compactNotes.push(target + roleOverrideInstruction(change, true))
    customRequirement = customRequirement.replace(target + note, '').replace(note, '').trim()
  }
  customRequirement = customRequirement.slice(0, 2000)
  const explicit = hasCustomRequirement || roleNotes.length > 0
  const requirementBase = explicit ? customRequirement : defaultRequirement
  const requirement = [annotationRule + requirementBase, ...roleNotes].filter(Boolean).join(' ')
  const priority = annotationRule + compactNotes.join('。')
  const compactRequirement = explicit ? customRequirement : defaultCompactRequirement
  const projectStyle = typeof o.projectStyle === 'string' ? o.projectStyle.trim().slice(0, 600) : ''
  const outfit = typeof o.outfit === 'string' ? o.outfit.replace(/\s+/g, ' ').trim().slice(0, 600) : ''

  const fullParts = [`【画幅：${aspect}】`]
  if (styleText) fullParts.push(`【画风】${styleText}`)
  if (projectStyle) fullParts.push(`【项目风格】${projectStyle}`)
  fullParts.push(`【画面/修改描述】\n${prompt || '（未填写）'}`)
  if (outfit) fullParts.push(/^服装/.test(outfit) ? outfit : `服装：${outfit}`)
  if (requirement) fullParts.push(`要求：${requirement}`)
  if (flatRefs.length) {
    fullParts.push(`【参考图说明（按上传顺序编号）】\n${flatRefs.map((r, i) => (
      `图${i + 1}（${refCaption(r, 0)}）：${refDescriptionOf(r)}`
    )).join('\n')}`)
  }
  const fullPrompt = fullParts.join('\n')

  let apiPrompt = fullPrompt
  let truncation = null
  if (o.compact !== false) {
    if (fullPrompt.length <= maxChars) apiPrompt = fullPrompt
    else {
      const compacted = buildCompact({
        prompt, outfit, refs: flatRefs, aspect, styleText, projectStyle, requirement: compactRequirement, priority, maxChars,
      })
      apiPrompt = compacted.text
      truncation = compacted.stats
    }
  }
  if (apiPrompt.length > maxChars && o.compact === false) {
    apiPrompt = clip(apiPrompt, maxChars)
    truncation = {
      prompt: prompt.length > 0 && !apiPrompt.includes(prompt),
      outfit: !!outfit && !apiPrompt.includes(outfit),
      requirement: !!requirement && !apiPrompt.includes(requirement),
      style: !!styleText && !apiPrompt.includes(styleText),
      projectStyle: !!projectStyle && !apiPrompt.includes(projectStyle),
    }
  }
  const warnings = analyzePromptQuality({
    mode,
    prompt,
    outfit,
    requirement: [priority, compactRequirement].filter(Boolean).join(' '),
    styleText,
    projectStyle,
    projectType: typeof o.projectType === 'string' ? o.projectType.trim().slice(0, 20) : '',
    refs: flatRefs.map((r) => ({ role: r.role, label: r.label || '' })),
    truncation,
    promptGuidance: o.promptGuidance || null,
    apiPrompt,
  })

  return {
    mode,
    requirement,
    fullPrompt,
    apiPrompt,
    promptChars: apiPrompt.length,
    maxChars,
    compacted: apiPrompt !== fullPrompt,
    truncation,
    warnings,
    validation,
    refs: flatRefs.map((r) => ({ role: r.role, label: r.label || '', description: r.description || '' })),
  }
}
