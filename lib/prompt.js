/**
 * 创作模式定义、槽位校验与提示词组装。
 * 完整提示词用于界面查看；实际发给 Seedream 5.5 的提示词按配置压缩到建议字数内。
 */
import { MAX_REFS } from './refs.js'

export const SLOT_DEFS = {
  base: { label: '原图', role: 'base', hint: '要修改 / 换装 / 重绘的原图' },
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
    label: '换装', icon: 'shirt', goal: '保持人物长相、姿势与构图，只替换服装',
    slots: ['base', 'character', 'outfit', 'scene', 'extra'], required: ['base', 'outfit'],
    promptLabel: '换装要求', prompt: '保持人物长相、姿势、镜头和背景不变，把衣服换成参考图中的服饰，注意服装材质与褶皱自然',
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
    compact: '保持角色特征一致，进入描述场景。',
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

export const MODE_ORDER = ['free', 'edit', 'wardrobe', 'character', 'pose']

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
    if (count(slot) === 0) errors.push(`「${m.label}」需要至少一张${SLOT_DEFS[slot]?.label || slot}参考图`)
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
  return `${t.slice(0, max - 1)}…`
}

function refsSummary(refs, budget, detailMax = 80) {
  if (budget <= 0 || refs.length === 0) return ''
  const lines = []
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i]
    const slot = SLOT_DEFS[r.role]?.label || '参考'
    const desc = r.description ? clip(r.description, detailMax) : ''
    const line = `图${i + 1}（${slot}${r.label ? `·${clip(r.label, 28)}` : ''}）${desc ? `：${desc}` : ''}`
    lines.push(line)
  }
  let text = lines.join('\n')
  if (text.length <= budget) return text
  // 先减少每条说明长度，再丢弃末尾参考说明（参考图仍会作为 image 发送）
  const shorter = lines.map((line) => clip(line, Math.max(18, Math.floor(budget / Math.max(1, refs.length)) - 1))).join('\n')
  if (shorter.length <= budget) return shorter
  return clip(shorter, budget)
}

function buildCompact({ mode, prompt, refs, aspect, compactReq, maxChars }) {
  const head = `【画幅：${aspect}】`
  const req = compactReq === undefined ? MODE_DEFS[mode].compact : compactReq
  const reqPart = req ? `。${req}` : ''
  const fixed = head.length + reqPart.length + 1
  const remaining = Math.max(0, maxChars - fixed)
  // 优先保留画面描述，参考图说明占少量预算
  const refsWanted = refs.length ? Math.min(Math.floor(remaining * 0.35), 120) : 0
  const refText = refs.length ? refsSummary(refs.map((r) => ({ ...r })), refsWanted, 40) : ''
  const refPart = refText ? ` 参考图：${refText}` : ''
  const promptBudget = Math.max(8, remaining - refPart.length - 1)
  let body = clip(prompt, promptBudget)
  let out = `${head}${body}${reqPart}${refPart}`
  if (out.length > maxChars) {
    // 参考说明挤占了描述空间时，再收缩参考说明
    const spare = Math.max(0, maxChars - head.length - reqPart.length - 1 - Math.min(prompt.length, Math.max(8, remaining - 1)))
    const smallRefs = refs.length ? refsSummary(refs, Math.min(spare, 80), 24) : ''
    const smallRefPart = smallRefs ? ` 参考图：${smallRefs}` : ''
    const pb = Math.max(4, maxChars - head.length - reqPart.length - smallRefPart.length)
    body = clip(prompt, pb)
    out = `${head}${body}${reqPart}${smallRefPart}`
  }
  if (out.length > maxChars) out = clip(out, maxChars)
  return out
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

  const stylePreset = STYLE_PRESETS.find((s) => s.value === (o.style || '')) || STYLE_PRESETS[0]
  const styleText = stylePreset.prompt || String(o.style || '').trim()
  const maxChars = Math.max(100, Number(o.maxChars) || 300)
  const hasCustomRequirement = o.requirement !== undefined && o.requirement !== null
  const customRequirement = hasCustomRequirement
    ? String(o.requirement).replace(/\s+/g, ' ').trim().slice(0, 2000)
    : null
  const requirement = hasCustomRequirement ? customRequirement : def.requirement
  const projectStyle = typeof o.projectStyle === 'string' ? o.projectStyle.trim().slice(0, 600) : ''

  const fullParts = [`【画幅：${aspect}】`]
  if (styleText) fullParts.push(`【画风】${styleText}`)
  if (projectStyle) fullParts.push(`【项目风格】${projectStyle}`)
  fullParts.push(`【画面/修改描述】\n${prompt || '（未填写）'}`)
  if (requirement) fullParts.push(`要求：${requirement}`)
  if (flatRefs.length) {
    fullParts.push(`【参考图说明（按上传顺序编号）】\n${flatRefs.map((r, i) => {
      const slot = SLOT_DEFS[r.role]?.label || '参考'
      return `图${i + 1}（${slot}${r.label ? `·${r.label}` : ''}）：${r.description || '按参考图内容保持主体特征'}`
    }).join('\n')}`)
  }
  const fullPrompt = fullParts.join('\n')

  let apiPrompt = fullPrompt
  if (o.compact !== false) {
    if (fullPrompt.length <= maxChars) apiPrompt = fullPrompt
    else {
      const compactRequirement = hasCustomRequirement ? requirement : def.compact
      apiPrompt = buildCompact({
        mode, prompt, refs: flatRefs, aspect,
        compactReq: [styleText, projectStyle ? `项目风格：${projectStyle}` : '', compactRequirement].filter(Boolean).join('。'),
        maxChars,
      })
      if (styleText && apiPrompt.length > maxChars) {
        // 风格词可能较长，压缩到限制内
        apiPrompt = clip(apiPrompt, maxChars)
      }
    }
  }
  if (apiPrompt.length > maxChars && o.compact === false) apiPrompt = clip(apiPrompt, maxChars)

  return {
    mode,
    requirement,
    fullPrompt,
    apiPrompt,
    promptChars: apiPrompt.length,
    maxChars,
    compacted: apiPrompt !== fullPrompt,
    validation,
    refs: flatRefs.map((r) => ({ role: r.role, label: r.label || '', description: r.description || '' })),
  }
}
