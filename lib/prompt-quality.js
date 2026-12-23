/**
 * 提示词生成前质量检查（纯函数，无 I/O）：
 * - 截断风险：画面描述 / 服装 / 自动要求 / 画风 / 项目风格是否被压缩丢失；
 * - 风格风险：纪实抓拍项目混入电影感/浅景深/光斑等大片词，或大片词堆叠过多；
 * - 内容风险：角色模式缺少发型锚点、场景含招牌但未写文字虚化；
 * - 水印提示：当前默认开启平台水印时提醒。
 *
 * 输出 warning 供工作台预览、生成确认、批量预览与 AI 策划预览提前展示，不直接阻断生成。
 */

const CINEMATIC_TERMS = [
  '电影感', '电影级', '大片', '海报感', '浅景深', '奶油虚化', '光斑',
  '轮廓光', '棚拍', '杂志感', '网红', 'HDR', '超写实', '绝美', '极致',
]
const DOCUMENTARY_TERMS = ['纪实', '抓拍', '生活感', '随手拍', '真实皮肤', '现场光', '自然光', '自然阴影', '手机直出']
// 用于判断「纪实意图」的强词：单纯写「自然光」不代表纪实抓拍，避免场景项目选 film 被误报冲突。
const DOCUMENTARY_INTENT_TERMS = ['纪实', '抓拍', '生活感', '随手拍', '真实皮肤', '现场光', '手机直出']
const HAIR_ANCHOR_RE = /(发型|发髻|黑发|长发|短发|卷发|直发|辫|马尾|刘海|碎发|寸头|光头|盘发|披发)/
const SIGN_RE = /(招牌|店招|灯笼|菜单|海报|广告牌|路牌|标牌|文字)/
const SIGN_SAFE_RE = /(不可辨|看不清|文字虚化|虚化不可辨|不要文字|无文字|避免文字|勿出现文字|不清晰|模糊字样)/

function cleanText(value, max = 2000) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

function stripAvoid(projectStyle) {
  return cleanText(projectStyle).replace(/[；;]?\s*避免[:：][\s\S]*$/, '').trim()
}

function hitsOf(text, terms) {
  const out = []
  for (const term of terms) {
    if (text.includes(term) && !out.includes(term)) out.push(term)
  }
  return out
}

/**
 * @param {object} input
 * @param {string} [input.mode]
 * @param {string} [input.prompt]
 * @param {string} [input.outfit]
 * @param {string} [input.requirement]
 * @param {string} [input.styleText]
 * @param {string} [input.projectStyle]
 * @param {string} [input.projectType] scene / product 等项目类型，用于调整检查项与建议措辞
 * @param {Array<{role:string,label?:string}>} [input.refs] 参考图槽位摘要，用于检查姿势参考是否被弱化
 * @param {object} [input.truncation] { prompt, outfit, requirement, style, projectStyle }
 * @returns {{ code:string, severity:'warn'|'info', message:string }[]}
 */
export function analyzePromptQuality(input = {}) {
  const mode = cleanText(input.mode, 30) || 'free'
  const projectType = cleanText(input.projectType, 20)
  const prompt = cleanText(input.prompt, 20000)
  const apiPrompt = cleanText(input.apiPrompt, 20000)
  const promptGuidance = input.promptGuidance && typeof input.promptGuidance === 'object' ? input.promptGuidance : null
  const styleText = cleanText(input.styleText, 500)
  const projectPositive = stripAvoid(input.projectStyle)
  const truncation = input.truncation && typeof input.truncation === 'object' ? input.truncation : {}
  const refs = Array.isArray(input.refs) ? input.refs.filter((r) => r && typeof r === 'object') : []
  const poseIndexes = []
  refs.forEach((r, i) => { if (r.role === 'pose') poseIndexes.push(i + 1) })
  const warnings = []
  const seen = new Set()
  const add = (code, severity, message) => {
    if (seen.has(code)) return
    seen.add(code)
    warnings.push({ code, severity, message })
  }

  if (truncation.prompt) {
    add('prompt_truncated', 'warn', '实际提示词超出上限，末尾内容在发送时被截断；建议精简设定或描述，或在模型设置中提高提示词上限。')
  }
  if (truncation.outfit) {
    add('outfit_truncated', 'warn', '服装要求没有完整进入实际发送提示词，模型可能仍沿用角色默认服装。')
  }
  if (truncation.requirement) {
    add('requirement_truncated', 'warn', '角色或模式要求被截断，部分约束可能失效。')
  }
  if (truncation.style) {
    add('style_truncated', 'info', '画风预设被截断，部分画风描述未发送。')
  }
  if (truncation.projectStyle) {
    add('project_style_truncated', 'info', '项目风格只发送了一部分，后面的风格字段可能没有进入提示词。')
  }
  if (truncation.pose) {
    add('pose_rule_truncated', 'warn', '姿势强约束没有完整进入实际发送提示词，部分动作要求可能失效；建议精简画面描述后重试。')
  }
  if (truncation.refs) {
    add('refs_truncated', 'warn', '参考图说明没有完整进入实际发送提示词，模型可能无法准确区分每张参考图的作用；建议精简画面描述或减少参考图。')
  }
  if (promptGuidance && (prompt || apiPrompt)) {
    const checkText = apiPrompt || prompt
    const cjkCount = (checkText.match(/[\u3400-\u9fff]/g) || []).length
    const wordCount = checkText.trim() ? checkText.trim().split(/\s+/).filter(Boolean).length : 0
    const maxChars = Number(promptGuidance.recommendedChars)
    const maxWords = Number(promptGuidance.recommendedWords)
    const overChars = Number.isFinite(maxChars) && maxChars > 0 && cjkCount > maxChars
    const overWords = Number.isFinite(maxWords) && maxWords > 0 && wordCount > maxWords
    if (overChars || overWords) {
      const limitText = [
        Number.isFinite(maxChars) && maxChars > 0 ? `中文不超过 ${maxChars} 字` : '',
        Number.isFinite(maxWords) && maxWords > 0 ? `英文不超过 ${maxWords} 词` : '',
      ].filter(Boolean).join('，')
      add('prompt_long', 'info', `官方建议${limitText}；当前约 ${cjkCount} 个中文字 / ${wordCount} 个词，过长可能分散模型注意力，建议精简设定或把细节交给参考图。`)
    }
  }
  if (poseIndexes.length) {
    if (mode !== 'pose') {
      add('pose_mode_mismatch', 'warn', '已放入姿势参考图，但当前不是「姿势复刻」模式，姿势不会被设为强约束；要严格复刻动作与构图，请切换到「姿势复刻」。')
    }
    if (refs.length >= 5) {
      const positions = poseIndexes.map((n) => `图${n}`).join('、')
      add('pose_refs_crowded', 'info', `本次将发送 ${refs.length} 张参考图，姿势参考图位于 ${positions}；参考图较多时姿势更容易被人物和服饰图稀释，建议只保留必要的主角、服饰和姿势参考。`)
    }
  }

  if (mode === 'character' && prompt && !HAIR_ANCHOR_RE.test(prompt)) {
    add('character_hair_missing', 'warn', '角色出演画面描述没有写明固定发型；建议补充如“中分低发髻”，避免夜景、遮挡或近景镜头里被模型换成其他发型。')
  }

  // 画风预设 film 本身就是「电影感 / 浅景深 / 电影级」描述，不应把它当成用户堆砌的大片词；
  // 只统计画面描述与项目正向设定里的词，避免选中 film 就被误报。
  const cinematicText = `${prompt} ${styleText} ${projectPositive}`
  const cinematicHits = hitsOf(cinematicText, CINEMATIC_TERMS)
  const docText = `${prompt} ${projectPositive}`
  const documentaryIntent = hitsOf(docText, DOCUMENTARY_INTENT_TERMS).length > 0
  if (documentaryIntent && cinematicHits.length > 0) {
    add('style_conflict', 'warn', `当前偏纪实/自然抓拍，但提示词或画风里还有「${cinematicHits.slice(0, 4).join('、')}」，容易生成 AI 大片或广告感；建议改用纪实抓拍画风并删除这些词。`)
  } else {
    const clicheHits = hitsOf(`${prompt} ${projectPositive}`, CINEMATIC_TERMS)
    if (clicheHits.length >= 4) {
      const sceneLike = projectType === 'scene'
      const productLike = projectType === 'product'
      const advice = sceneLike
        ? '场景镜头建议减少这些词，补充具体建筑 / 街道材质、受光方向、前后景遮挡、天气与生活痕迹（如电线、排水口、招牌遮挡），让画面更像真实取景。'
        : productLike
          ? '商品镜头建议减少这些词，补充真实材质纹理、使用痕迹、环境摆放与自然受光。'
          : '建议减少这些词，补充真实皮肤纹理、现场混合光、日常杂物与轻微运动模糊。'
      add('ai_cliche', 'warn', `大片感词汇较多（${clicheHits.slice(0, 5).join('、')}），容易显得像 AI 广告图；${advice}`)
    }
  }

  if (prompt && SIGN_RE.test(prompt) && !SIGN_SAFE_RE.test(prompt)) {
    add('sign_text_risk', 'warn', '画面包含招牌、灯笼或文字元素，但没有说明文字虚化/不可辨，模型容易生成乱码；不需要可读文字时建议写明“招牌文字虚化不可辨”。')
  }

  return warnings
}

/** 平台水印提示（由 engine 在组装生成计划时追加）。 */
export function watermarkWarnings(enabled) {
  if (enabled !== true) return []
  return [{
    code: 'watermark_on',
    severity: 'info',
    message: '当前开启平台水印，生成的图片右下角会带「AI生成」标记；可在模型设置 → 水印中改为“不添加水印”。',
  }]
}

export const __test = { stripAvoid, hitsOf, CINEMATIC_TERMS, DOCUMENTARY_TERMS, DOCUMENTARY_INTENT_TERMS }
