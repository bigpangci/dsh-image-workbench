/**
 * 项目 AI 策划：根据项目名称 / 目标 / 关键词，调用 DSH 当前默认对话模型补全
 * Style Bible 字段并生成分镜镜头建议。
 *
 * - 只使用宿主可选的 ctx.llm / ctx.agentDefaultModel（复用 prompt-assist.callDefaultModel）；
 * - 不直接落盘：返回规范化后的建议，由前端预览后交给项目接口保存 / 添加镜头；
 * - 输出严格限制在项目与镜头字段白名单内，避免模型返回未知字段或非法模式。
 */
import { findHistory } from './history.js'
import { getPreferences, preferencesSummaryText } from './preferences.js'
import { STYLE_PRESETS, MODE_DEFS, MODE_ORDER } from './prompt.js'
import { analyzePromptQuality } from './prompt-quality.js'
import { callDefaultModel } from './prompt-assist.js'
import { getProject } from './projects.js'
import { lookupReferenceAnalysis } from './reference-assist.js'
import { getRole } from './roles.js'

const MAX_SHOT_SUGGESTIONS = 8
const MAX_EXISTING_SHOTS = 24
const MAX_PROJECT_HISTORY_CHARS = 8000
const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']
const RESOLUTIONS = ['1K', '1.5K', '2K']
const STYLE_VALUES = new Set(STYLE_PRESETS.map((s) => s.value))
const MODE_VALUES = new Set(MODE_ORDER)
const PROJECT_TYPE_GUIDE = {
  general: '通用创作项目：根据项目目标自由安排主体与镜头类型。',
  character: '角色 / 人物项目：重点是人物造型、表情、动作、换装与场景出演；镜头围绕角色展开，保持角色外观一致。',
  scene: '场景 / 环境项目：重点是空间、建筑、布局、材质、灯光与多角度；可以生成纯场景空镜，不要强行安排角色动作；镜头应覆盖建立镜头、多角度、局部细节、昼夜或天气变化。',
  product: '商品 / 物品项目：重点是商品多角度、细节、材质、包装与使用场景；保持商品外观一致，避免无关人物抢镜。',
  storyboard: '分镜 / 故事项目：重点是连续剧情、角色动作、镜头顺序与节奏，镜头之间要能看出叙事推进。',
}

const PROJECT_FIELDS = {
  styleKeywords: 500,
  palette: 240,
  lighting: 240,
  camera: 240,
  composition: 240,
  avoid: 500,
  outfit: 500,
  notes: 1200,
}

const SHOT_FIELDS = {
  title: 100,
  description: 1000,
  prompt: 2000,
  aspect: 20,
  resolution: 20,
  style: 80,
  requirement: 1200,
  outfit: 300,
}

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function clean(v, max) {
  return typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, max) : ''
}

function clip(v, max) {
  const s = String(v || '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function normalizeExistingShot(raw, index) {
  if (!isObj(raw)) return null
  const prompt = clean(raw.prompt || raw.description, 600)
  if (!prompt) return null
  return {
    id: clean(raw.id, 80),
    order: index + 1,
    title: clean(raw.title, 100) || `镜头 ${index + 1}`,
    prompt: clip(prompt, 320),
    mode: MODE_VALUES.has(clean(raw.mode, 30)) ? clean(raw.mode, 30) : '',
    aspect: ASPECTS.includes(clean(raw.aspect, 20)) ? clean(raw.aspect, 20) : '',
    style: STYLE_VALUES.has(clean(raw.style, 80)) ? clean(raw.style, 80) : '',
    outfit: clean(raw.outfit, 120),
  }
}

function normalizeExistingShots(raw) {
  const out = []
  const list = Array.isArray(raw) ? raw : []
  for (let i = 0; i < list.length && out.length < 40; i++) {
    const shot = normalizeExistingShot(list[i], i)
    if (shot) out.push(shot)
  }
  if (out.length <= MAX_EXISTING_SHOTS) return out
  const head = out.slice(0, 4)
  const tail = out.slice(-(MAX_EXISTING_SHOTS - 4))
  const omitted = out.length - head.length - tail.length
  if (omitted > 0) head.push({ omitted })
  return head.concat(tail)
}

function existingShotTotal(shots) {
  if (!Array.isArray(shots) || !shots.length) return 0
  for (let i = shots.length - 1; i >= 0; i--) {
    if (typeof shots[i].order === 'number') return shots[i].order
  }
  return 0
}

function normalizeConversation(raw, maxChars = MAX_PROJECT_HISTORY_CHARS) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const item of raw.slice(-8)) {
    if (!isObj(item)) continue
    const role = item.role === 'assistant' ? 'assistant' : (item.role === 'user' ? 'user' : '')
    if (!role) continue
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, maxChars) : ''
    if (content) out.push({ role, content })
  }
  if (out.length && out[out.length - 1].role !== 'user') {
    throw Object.assign(new Error('请先输入想调整的内容'), { status: 400 })
  }
  return out
}

function reviewBriefText(review) {
  if (!review || typeof review !== 'object') return ''
  const parts = []
  if (Number.isFinite(Number(review.overall))) parts.push(`综合 ${Number(review.overall)} 分`)
  if (Array.isArray(review.issues) && review.issues.length) parts.push('问题：' + review.issues.slice(0, 3).map((x) => clean(x, 100)).filter(Boolean).join('；'))
  if (Array.isArray(review.suggestions) && review.suggestions.length) parts.push('建议：' + review.suggestions.slice(0, 3).map((x) => clean(x, 100)).filter(Boolean).join('；'))
  if (review.suggestedPrompt) parts.push('建议提示词：' + clip(clean(review.suggestedPrompt, 240), 160))
  return parts.join('；')
}

function projectReviewsText(project) {
  if (!project || !Array.isArray(project.shots) || !project.shots.length) return ''
  const lines = []
  for (let i = 0; i < project.shots.length && lines.length < 12; i++) {
    const shot = project.shots[i]
    if (!shot) continue
    const ids = [shot.finalHistoryId, shot.historyId, ...(Array.isArray(shot.candidateHistoryIds) ? shot.candidateHistoryIds : [])]
      .filter((id, idx, arr) => typeof id === 'string' && id && arr.indexOf(id) === idx)
    let reviewText = ''
    for (const id of ids) {
      const record = findHistory(id)
      if (record && record.review) {
        reviewText = reviewBriefText(record.review)
        if (reviewText) break
      }
    }
    if (reviewText) lines.push(`- 镜头 ${i + 1}「${shot.title || '未命名镜头'}」：${reviewText}`)
  }
  return lines.join('\n').slice(0, 1600)
}

function projectRefsAnalysisText(project) {
  if (!project || !Array.isArray(project.refs) || !project.refs.length) return ''
  const lines = []
  for (const ref of project.refs.slice(0, 6)) {
    const analysis = lookupReferenceAnalysis(ref)
    if (!analysis) continue
    const label = clean(ref && (ref.label || ref.name), 60) || '项目参考图'
    const text = clean(analysis.summary || analysis.subject || '', 240)
    if (text) lines.push(`- ${label}：${text}`)
  }
  return lines.join('\n').slice(0, 1000)
}

function withProjectContext(input) {
  if (!input.projectId) return input
  const project = getProject(input.projectId)
  if (!project) return input
  const out = Object.assign({}, input)
  const textLimits = { name: 80, brief: 1200, styleKeywords: 500, palette: 240, lighting: 240, camera: 240, composition: 240, avoid: 500, outfit: 500, notes: 1200 }
  for (const [key, max] of Object.entries(textLimits)) {
    if (!out[key]) out[key] = clean(project[key], max)
  }
  if (!out.type || out.type === 'general') {
    const savedType = clean(project.type, 20)
    if (Object.hasOwn(PROJECT_TYPE_GUIDE, savedType)) out.type = savedType
  }
  if (!out.characterIds.length && Array.isArray(project.characterIds)) {
    out.characterIds = [...new Set(project.characterIds.filter((id) => typeof id === 'string' && id.trim()))].slice(0, 3)
  }
  if (!out.existingShots.length && Array.isArray(project.shots)) {
    out.existingShots = normalizeExistingShots(project.shots)
  }
  if (!out.recentReviews) out.recentReviews = projectReviewsText(project)
  if (!out.projectRefAnalysis) out.projectRefAnalysis = projectRefsAnalysisText(project)
  return out
}

function normalizeInput(body) {
  const src = isObj(body) ? body : {}
  const shotCount = Math.max(1, Math.min(MAX_SHOT_SUGGESTIONS, Math.round(Number(src.shotCount) || 6)))
  const seen = new Set()
  const characterIds = []
  if (Array.isArray(src.characterIds)) {
    for (const raw of src.characterIds) {
      const id = clean(raw, 80)
      if (!id || seen.has(id)) continue
      seen.add(id)
      characterIds.push(id)
      if (characterIds.length >= 3) break
    }
  }
  return {
    projectId: clean(src.projectId, 80),
    type: Object.hasOwn(PROJECT_TYPE_GUIDE, clean(src.type, 20)) ? clean(src.type, 20) : 'general',
    name: clean(src.name, 80),
    brief: clean(src.brief, 1200),
    styleKeywords: clean(src.styleKeywords, 500),
    palette: clean(src.palette, 240),
    lighting: clean(src.lighting, 240),
    camera: clean(src.camera, 240),
    composition: clean(src.composition, 240),
    avoid: clean(src.avoid, 500),
    outfit: clean(src.outfit, 500),
    notes: clean(src.notes, 1200),
    extra: clean(src.extra, 600),
    instruction: clean(src.instruction, 800),
    recentCompare: clean(src.recentCompare, 1200),
    existingShots: normalizeExistingShots(src.existingShots),
    appendOnly: src.appendOnly === true,
    characterIds,
    shotCount,
  }
}

function characterSummaryOf(role) {
  if (!role) return null
  const name = clean(role.name, 80)
  if (!name) return null
  const appearanceParts = []
  for (const value of [role.appearance, role.face, role.hair, role.eyes, role.body, role.signature]) {
    const valueClean = clean(value, 260)
    if (valueClean && !appearanceParts.includes(valueClean)) appearanceParts.push(valueClean)
  }
  const refs = Array.isArray(role.refs) ? role.refs.map((ref) => clean(ref && ref.label, 40)).filter(Boolean).slice(0, 6) : []
  return {
    name,
    appearance: clip(appearanceParts.join('；'), 700),
    persona: clean(role.persona, 600),
    defaultOutfit: clean(role.defaultOutfit, 160),
    refs,
  }
}

function loadCharacters(ids) {
  const out = []
  for (const id of Array.isArray(ids) ? ids : []) {
    const role = getRole(id)
    const summary = characterSummaryOf(role)
    if (summary) out.push(summary)
  }
  return out
}

function modeCatalogText() {
  return MODE_ORDER.map((id) => {
    const def = MODE_DEFS[id]
    return `- ${id}：${def.label}（${def.goal || ''}）`
  }).join('\n')
}

function styleCatalogText() {
  return STYLE_PRESETS.filter((s) => s.value).map((s) => `- ${s.value}：${s.label}（${s.prompt}）`).join('\n')
}

const SYSTEM_PROMPT = [
  '你是「图片创作工作台」的项目策划与分镜导演 AI 助手。',
  '用户会给出一个创作项目的名称、目标、风格关键词与可选补充要求。请补全项目的视觉风格圣经，并生成一套可直接用于生图的分镜镜头。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"project":{"styleKeywords":"...","palette":"...","lighting":"...","camera":"...","composition":"...","avoid":"...","outfit":"","notes":"..."},"shots":[{"title":"...","prompt":"...","mode":"free","aspect":"3:4","resolution":"1K","style":"","requirement":"","outfit":""}],"notes":"一句话说明"}',
  '',
  '规则：',
  '1. 只使用用户提供的项目目标、关键词、已有设定；不要编造真实品牌、真实人物姓名或项目没有依据的设定。用户已有字段保留原意，可适度补充具体细节但不要擅自改变主题。',
  '2. 项目字段简洁可执行：风格关键词写 3–6 个视觉关键词；配色、光线、镜头、构图分别写清一个明确方向；避免项写不希望出现的元素；备注写角色 / 场景 / 道具连续性与验收偏好。不要写空话。project.outfit 是整组统一服装，仅当用户明确要求所有镜头同一套服装时才填写，否则留空，改在 shots[].outfit 中按镜头设计。',
  '3. 分镜镜头数量必须为请求的数量；镜头按叙事或交付顺序排列，每个镜头标题 4–12 字，prompt 写清主体、动作、环境、景别构图、光线与氛围，60–180 字。角色 / 故事类项目每个镜头填写 outfit（5–30 字），说明该镜头专属服装与造型；服装要符合场景、时间、活动与情绪，同一项目不同镜头应尽量更换服装。场景 / 商品 / 通用项目如画面没有人物则 outfit 留空，若含人物再按镜头填写。',
  '4. 动作必须服务场景且不能重复：先明确每个镜头在叙事中的目的（建立环境、行动、发现线索、情绪反应、转折、对峙、收尾等），再据此设计角色的具体动作、姿态、表情、视线、身体朝向、手部动作和与道具/环境的互动；不同镜头必须给出明显不同的动作与姿态，禁止多个镜头复用同一站姿、同一动作或同一构图（例如全部正面站立、全部回头看镜头）。只有纯场景/道具空镜可以没有人物动作。',
  '5. 若【关联角色】非空且项目类型为角色 / 分镜 / 通用：这些角色是本项目的固定演员。除非用户明确要求纯场景/空镜，否则相关镜头 mode 使用 character，并在 prompt 中写出场角色名字与固定外观特征；按场景为角色安排合理动作与情绪，不要把所有镜头写成同一种动作；单镜头主要角色不超过 2 个，避免角色漂移。角色信息中的默认服装只是人物设定参考，除非用户明确要求沿用，否则各镜头 outfit 必须根据场景重新设计，不能直接照搬角色默认服装。场景 / 商品项目即使关联了角色，也应优先生成场景或商品主体镜头，不要把所有镜头都变成人物动作镜头。',
  '6. 提示词要具体可拍，避免堆砌空泛大片词（如电影感、电影级打光、浅景深、光斑、绝美、超写实）；人物镜头多写具体动作、现场混合光、真实皮肤纹理与轻微运动模糊，场景 / 环境镜头多写建筑与街道材质、受光方向、前后景遮挡、天气与生活痕迹（如电线、排水口、招牌遮挡），不要给纯场景硬加皮肤或人物动作。若用户要纪实 / 抓拍 / 生活感 / 真实皮肤，镜头 style 优先选 documentary，不要选 film，也不要写电影感、浅景深、轮廓光等冲突词。',
  '7. 每个 character 镜头的 prompt 必须明确写出场角色的固定发型与关键配饰（例如中分低发髻、银白蓝宝石耳坠），不能只依赖参考图；除非用户明确要求改变造型。',
  '8. 画面出现招牌、灯笼、菜单、海报等文字元素时，在 prompt 中写明“招牌文字虚化不可辨”，避免生成乱码；只有用户明确要求可读文字时例外。',
  '9. 镜头 mode 只能从以下模式中选择；除非用户明确要求改图 / 换装 / 姿势复刻，否则优先 free 或 character，保证可以直接批量生成：',
  modeCatalogText(),
  '10. aspect 只能从 ' + ASPECTS.join(' / ') + ' 中选择或留空；resolution 只能从 ' + RESOLUTIONS.join(' / ') + ' 中选择或留空；style 只能从下方画风值中选择或留空（留空表示跟随项目风格）。场景 / 环境项目默认不要选 film（除非用户明确要求电影感剧照），优先留空、photo、documentary、cyber 或 guofeng；project 字段也不要堆叠「电影感 / 电影级 / 大片 / 浅景深」：',
  styleCatalogText(),
  '11. shot.prompt 只写画面描述本体：不要写【画幅】、不要写「要求：」、不要写「图1」「参考图」等系统会自动追加的内容。',
  '12. requirement 通常留空，让系统使用模式默认要求；只有用户明确要求额外约束时才填写简短要求。',
  '13. 使用中文。notes 不超过 80 字。',
  '14. 已有镜头续写：如果提供了【已有镜头】，必须理解已有镜头的顺序、剧情阶段、场景、动作、服装与镜头语言；新生成或新追加的镜头要接在最后一个镜头之后继续推进，不得重复已有镜头的标题、主体、动作、场景或构图。角色 / 故事项目应体现叙事节奏（建立、行动、发现、反应、转折、收尾等），场景 / 商品项目应补充已有镜头未覆盖的角度、细节或氛围变化。',
  '15. 多轮调整：如果对话中已有上一版建议，必须以上一版建议为基础，只按用户最新反馈做定向修改；不要重新生成整套内容，未被反馈提到的设定、镜头与细节都要保留。每次返回完整的最新 JSON。',
  '16. 如果上下文提供了「项目参考图 AI 理解」或「已有镜头最近评图」，优先延续其中有效的风格 / 主体特征，并主动修正评图指出的问题。',
].join('\n')

function existingShotsText(shots) {
  const total = existingShotTotal(shots)
  if (!total) return '【已有镜头】\n（当前项目还没有镜头，这将是第一个镜头）'
  const lines = [`【已有镜头（按顺序共 ${total} 个，新镜头将接在最后一个镜头之后）】`]
  for (const shot of (Array.isArray(shots) ? shots : [])) {
    if (shot.omitted) {
      lines.push(`...（中间 ${shot.omitted} 个镜头略）`)
      continue
    }
    const meta = [shot.mode, shot.aspect, shot.style].filter(Boolean).join(' · ')
    const outfit = shot.outfit ? `；服装：${shot.outfit}` : ''
    lines.push(`${shot.order}. ${shot.title}${meta ? `（${meta}）` : ''}：${shot.prompt}${outfit}`)
  }
  return lines.join('\n')
}

function buildUserMessage(input, prefsText, options = {}) {
  const characters = Array.isArray(input.characters) ? input.characters : []
  const followUp = !!(options && options.followUp)
  const existingShots = Array.isArray(input.existingShots) ? input.existingShots : []
  const existingCount = existingShotTotal(existingShots)
  const lines = [
    '【项目输入】',
    `项目名称：${input.name || '（未填写）'}`,
    `项目类型：${input.type || 'general'}（${PROJECT_TYPE_GUIDE[input.type] || PROJECT_TYPE_GUIDE.general}）`,
    `项目目标 / 简介：${input.brief || '（未填写）'}`,
    `风格关键词：${input.styleKeywords || '（未填写）'}`,
    input.palette ? `配色：${input.palette}` : '',
    input.lighting ? `光线：${input.lighting}` : '',
    input.camera ? `镜头：${input.camera}` : '',
    input.composition ? `构图：${input.composition}` : '',
    input.avoid ? `避免项：${input.avoid}` : '',
    input.outfit ? `当前统一服装设定（若已有，可据此细化；未指定则按镜头设计）：${input.outfit}` : '',
    input.notes ? `备注 / 验收偏好：${input.notes}` : '',
    input.extra ? `补充要求：${input.extra}` : '',
    requestCharactersText(characters),
    input.projectRefAnalysis ? `【项目参考图 AI 理解】\n${input.projectRefAnalysis}` : '',
    existingShots.length ? existingShotsText(existingShots) : '',
    input.recentReviews ? `【已有镜头最近评图】\n${input.recentReviews}` : '',
    input.recentCompare ? `【最近 A/B 对比结论】\n${input.recentCompare}` : '',
    prefsText ? `用户长期偏好（不违背本次项目要求时优先遵循）：\n${prefsText}` : '',
  ]
  if (followUp) {
    lines.push('以上是当前项目与已有镜头的原始上下文。下面会给出上一版建议与用户的最新调整意见；请在上一版建议基础上定向修改，不要从头重新生成。')
  } else if (input.appendOnly && existingCount) {
    lines.push(`请只生成 ${input.shotCount} 个新的续写分镜镜头，接在现有第 ${existingCount} 个镜头之后；保持项目设定不变（project 返回空对象 {}），不要重复已有镜头。`)
  } else {
    lines.push(`请补全项目风格圣经，并生成 ${input.shotCount} 个分镜镜头${existingCount ? `（接在现有第 ${existingCount} 个镜头之后续写，不要重复已有内容）` : ''}。`)
  }
  lines.push('只返回 JSON。')
  return lines.filter(Boolean).join('\n')
}

function requestCharactersText(characters) {
  if (!characters.length) return ''
  const lines = ['【关联角色】']
  characters.forEach((character, index) => {
    lines.push(`${index + 1}. 名字：${character.name}`)
    if (character.appearance) lines.push(`   固定外观：${character.appearance}`)
    if (character.defaultOutfit) lines.push(`   默认服装（仅作设定参考，不要在每个镜头照搬）：${character.defaultOutfit}`)
    if (character.persona) lines.push(`   人设 / 性格（仅用于设计动作与情绪，不要写进画面提示词）：${character.persona}`)
    if (character.refs && character.refs.length) lines.push(`   参考图标签：${character.refs.join('、')}`)
  })
  lines.push('请在分镜中让这些角色按场景推进做出不同且合理的动作；保持外貌一致，不要把角色写成多余人物。')
  return lines.join('\n')
}

function parseJsonObject(raw) {
  let value = String(raw || '').trim()
  if (!value) return null
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(value)
  if (fence) value = fence[1].trim()
  const start = value.indexOf('{')
  const end = value.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const obj = JSON.parse(value.slice(start, end + 1))
    return isObj(obj) ? obj : null
  } catch {
    return null
  }
}

function isTruncatedFinish(finishKind) {
  return ['length', 'max_tokens', 'max-tokens'].includes(finishKind)
}

/**
 * 调用默认模型并解析 JSON；失败时按精简要求与更大输出预算重试一次，
 * 避免长分镜 JSON 被截断或夹带解释文字时直接报错。
 */
async function callJsonModel(ctx, { system, messages, maxTokens, retryMaxTokens, retryHint, label }) {
  let out = await callDefaultModel(ctx, { system, messages, maxTokens, label })
  let parsed = parseJsonObject(out.text)
  if (parsed) return { out, parsed }
  const retryMessages = messages.concat([
    { role: 'assistant', content: [{ type: 'text', text: clip(out.text, 1600) || '（上一版输出为空）' }] },
    { role: 'user', content: [{ type: 'text', text: retryHint }] },
  ])
  out = await callDefaultModel(ctx, { system, messages: retryMessages, maxTokens: retryMaxTokens, label })
  parsed = parseJsonObject(out.text)
  return { out, parsed }
}

function parseFailure(out, message, truncatedMessage = '模型返回的结果不完整（可能被截断），请重试') {
  let detail = message
  if (isTruncatedFinish(out.finishKind)) detail = truncatedMessage
  else if (!out.text.trim()) detail = '对话模型未返回正文，请检查 DSH 当前选择的文本模型后重试'
  return Object.assign(new Error(detail + '（' + out.model + '）'), { status: 502 })
}

function normalizeProjectSuggestion(raw, input) {
  const src = isObj(raw) ? raw : {}
  const out = {}
  for (const [key, max] of Object.entries(PROJECT_FIELDS)) {
    const value = clean(src[key], max)
    if (value) out[key] = value
    else if (input[key]) out[key] = input[key]
  }
  if (out.outfit) out.outfitMode = 'text'
  return out
}

function normalizeShotSuggestion(raw, index) {
  const src = isObj(raw) ? raw : {}
  const prompt = clean(src.prompt || src.description, SHOT_FIELDS.prompt)
  if (!prompt) return null
  const title = clean(src.title, SHOT_FIELDS.title) || `镜头 ${index + 1}`
  const mode = MODE_VALUES.has(clean(src.mode, 30)) ? clean(src.mode, 30) : 'free'
  const aspect = ASPECTS.includes(clean(src.aspect, 20)) ? clean(src.aspect, 20) : ''
  const resolution = RESOLUTIONS.includes(clean(src.resolution, 20)) ? clean(src.resolution, 20) : ''
  const style = STYLE_VALUES.has(clean(src.style, 80)) ? clean(src.style, 80) : ''
  const outfit = clean(src.outfit, SHOT_FIELDS.outfit)
  const out = {
    title,
    description: clean(src.description, SHOT_FIELDS.description),
    prompt,
    mode,
    aspect,
    resolution,
    style,
    requirement: clean(src.requirement, SHOT_FIELDS.requirement),
    outfit,
    outfitMode: outfit ? 'text' : 'inherit',
  }
  return out
}

function projectStyleTextOf(project) {
  if (!project || typeof project !== 'object') return ''
  const parts = []
  const push = (label, value) => {
    if (typeof value === 'string' && value.trim()) parts.push(`${label}：${value.trim()}`)
  }
  push('风格关键词', project.styleKeywords)
  push('配色', project.palette)
  push('光线', project.lighting)
  push('镜头', project.camera)
  push('构图', project.composition)
  push('避免', project.avoid)
  return parts.join('；')
}

function withShotWarnings(shot, projectStyle, projectType) {
  const preset = STYLE_PRESETS.find((s) => s.value === shot.style)
  return {
    ...shot,
    warnings: analyzePromptQuality({
      mode: shot.mode,
      prompt: shot.prompt,
      outfit: shot.outfit,
      requirement: shot.requirement,
      styleText: preset ? preset.prompt : '',
      projectStyle,
      projectType,
    }),
  }
}

function annotateSuggestionWarnings(suggestion, projectType = '') {
  const projectStyle = projectStyleTextOf(suggestion.project)
  suggestion.shots = suggestion.shots.map((shot) => withShotWarnings(shot, projectStyle, projectType))
  return suggestion
}

function normalizeSuggestion(raw, input) {
  const obj = isObj(raw) ? raw : {}
  const project = input.appendOnly ? {} : normalizeProjectSuggestion(obj.project, input)
  const shotsSource = Array.isArray(obj.shots) ? obj.shots.slice(0, input.shotCount) : []
  const shots = []
  for (let i = 0; i < shotsSource.length; i++) {
    const shot = normalizeShotSuggestion(shotsSource[i], i)
    if (shot) shots.push(shot)
  }
  const notes = clip(clean(obj.notes, 180), 120)
  return { project, shots, notes }
}

/**
 * 调用 DSH 当前默认对话模型生成项目设定与分镜建议。
 * @throws 带有 status 的错误（400 缺输入 / 502 模型失败 / 503 无可用模型 / 504 超时）
 */
export async function assistProject(ctx, body) {
  const input = withProjectContext(normalizeInput(body))
  const history = normalizeConversation(body && body.messages)
  if (!input.name && !input.brief && !input.styleKeywords && !input.extra && !input.existingShots.length) {
    throw Object.assign(new Error('请先填写项目名称、项目目标或风格关键词，再使用 AI 生成'), { status: 400 })
  }
  const characters = loadCharacters(input.characterIds)
  const promptInput = Object.assign({}, input, { characters })
  const prefsText = preferencesSummaryText(getPreferences())
  const messages = [{
    role: 'user',
    content: [{ type: 'text', text: buildUserMessage(promptInput, prefsText, { followUp: history.length > 0 }) }],
  }]
  for (const item of history) {
    messages.push({ role: item.role, content: [{ type: 'text', text: item.content }] })
  }
  const maxTokens = Math.min(6000, 1800 + input.shotCount * 500)
  const { out, parsed } = await callJsonModel(ctx, {
    system: SYSTEM_PROMPT,
    messages,
    maxTokens,
    retryMaxTokens: Math.min(7000, maxTokens + 1600),
    retryHint: `上一次输出不是完整合法的 JSON。请重新只输出一个合法 JSON 对象，不要 markdown、不要解释；project 各字段每项不超过 60 字，shots 必须正好 ${input.shotCount} 条，每条 prompt 不超过 110 字、requirement 留空、outfit 不超过 20 字，notes 不超过 40 字，确保所有引号与括号闭合。`,
    label: 'AI 项目策划',
  })
  if (!parsed) {
    throw parseFailure(out, '模型没有返回可用的项目设定与分镜建议，请重试', '模型返回的项目建议不完整（可能被截断），请减少镜头数量后重试')
  }
  const suggestion = normalizeSuggestion(parsed, input)
  if (input.appendOnly) suggestion.appendOnly = true
  if (!Object.keys(suggestion.project).length && !suggestion.shots.length) {
    throw Object.assign(new Error('模型返回的项目建议为空，请补充项目目标或关键词后重试'), { status: 502 })
  }
  annotateSuggestionWarnings(suggestion, input.type)
  return {
    ok: true,
    suggestion,
    characters: characters.map((c) => c.name),
    provider: out.provider,
    model: out.model,
    requestedShotCount: input.shotCount,
    existingShotsCount: existingShotTotal(input.existingShots),
  }
}

const SHOT_ASSIST_SYSTEM = [
  '你是「图片创作工作台」的项目分镜导演 AI 助手，负责为一个已有项目单独生成 / 续写下一个分镜镜头。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"shot":{"title":"...","prompt":"...","mode":"free","aspect":"3:4","resolution":"1K","style":"","requirement":"","outfit":""},"notes":"一句话说明本镜头作用与衔接"}',
  '',
  '规则：',
  '1. 必须结合【当前项目设定】与【已有镜头】：新镜头接在最后一个镜头之后继续推进，不得重复已有镜头的标题、主体、动作、场景或构图；角色 / 故事项目体现叙事推进与节奏，场景 / 商品项目补充已有镜头未覆盖的角度、细节或氛围变化。',
  '2. 如果给出【本次镜头要求】或后续用户反馈，优先满足；没有额外要求时，根据项目目标与已有镜头自然推断下一步。',
  '3. 多轮调整：如果对话中已有上一版镜头 JSON，必须以上一版镜头为基础，只按用户最新反馈做定向修改；未被反馈提到的字段、角色、场景、动作、服装与镜头语言都要保留；返回完整最新 JSON。',
  '4. title 写 4–12 字；prompt 写清主体、动作、环境、景别构图、光线与氛围，60–180 字；只写画面描述本体，不要写【画幅】、要求、图1/参考图等系统会追加的内容。',
  '5. 角色 / 故事 / 通用项目若关联角色且画面含人物，mode 使用 character（除非用户明确要求其它模式），prompt 写出场角色名字、固定发型与关键配饰，保持外貌一致；单镜头主要角色不超过 2 个。场景 / 商品项目优先场景或商品主体，不要强行安排人物动作。',
  '6. 服装：角色 / 故事项目人物镜头填写 outfit（5–30 字），按场景、时间、活动和情绪设计，不要照搬角色默认服装；已有统一服装时才沿用；场景 / 商品 / 无人物镜头 outfit 留空。',
  '7. 去 AI 味：避免堆砌空泛大片词（电影感、电影级打光、浅景深、光斑、绝美、超写实）；人物写具体动作、现场混合光、真实皮肤纹理与轻微运动模糊，场景写建筑街道材质、受光方向、前后景遮挡、天气与生活痕迹。纪实 / 抓拍 / 生活感 style 优先 documentary，不要选 film 且不要写冲突词。',
  '8. 画面出现招牌、灯笼、菜单、海报等文字元素时，prompt 写明“招牌文字虚化不可辨”。',
  '9. mode 只能从以下模式中选择；角色镜头优先 character，其它优先 free：',
  modeCatalogText(),
  '10. aspect 只能从 ' + ASPECTS.join(' / ') + ' 中选择或留空；resolution 只能从 ' + RESOLUTIONS.join(' / ') + ' 中选择或留空；style 只能从下方画风值中选择或留空（留空表示跟随项目风格）；场景 / 环境项目默认不要选 film：',
  styleCatalogText(),
  '11. requirement 通常留空；只有用户明确要求额外约束才填写。',
  '12. 使用中文；notes 不超过 60 字，说明本镜头的叙事作用与如何衔接上一镜头。',
  '13. 如果上下文提供了「项目参考图 AI 理解」或「已有镜头最近评图」，优先延续其中有效的风格 / 主体特征，并主动修正评图指出的问题。',
].join('\n')

function buildShotUserMessage(input, prefsText, options = {}) {
  const characters = Array.isArray(input.characters) ? input.characters : []
  const followUp = !!(options && options.followUp)
  const lines = [
    '【当前项目设定】',
    `项目名称：${input.name || '（未填写）'}`,
    `项目类型：${input.type || 'general'}（${PROJECT_TYPE_GUIDE[input.type] || PROJECT_TYPE_GUIDE.general}）`,
    `项目目标 / 简介：${input.brief || '（未填写）'}`,
    `风格关键词：${input.styleKeywords || '（未填写）'}`,
    input.palette ? `配色：${input.palette}` : '',
    input.lighting ? `光线：${input.lighting}` : '',
    input.camera ? `镜头：${input.camera}` : '',
    input.composition ? `构图：${input.composition}` : '',
    input.avoid ? `避免项：${input.avoid}` : '',
    input.outfit ? `项目统一服装设定：${input.outfit}` : '',
    input.notes ? `备注 / 验收偏好：${input.notes}` : '',
    requestCharactersText(characters),
    input.projectRefAnalysis ? `【项目参考图 AI 理解】\n${input.projectRefAnalysis}` : '',
    existingShotsText(input.existingShots),
    input.recentReviews ? `【已有镜头最近评图】\n${input.recentReviews}` : '',
    input.recentCompare ? `【最近 A/B 对比结论】\n${input.recentCompare}` : '',
    input.instruction ? `【本次镜头要求】${input.instruction}` : '',
    prefsText ? `用户长期偏好（不违背本次要求时优先遵循）：\n${prefsText}` : '',
  ]
  if (followUp) {
    lines.push('以上是当前项目与已有镜头的原始上下文。下面会给出上一版镜头建议与用户的最新反馈；请在上一版镜头基础上定向修改，不要重新生成无关内容。')
  } else {
    lines.push('请生成 1 个新的分镜镜头，接在现有镜头之后。只返回 JSON。')
  }
  return lines.filter(Boolean).join('\n')
}

/** 为已有项目单独生成 / 续写一个分镜镜头，支持基于上一版建议的多轮反馈调整。 */
export async function assistProjectShot(ctx, body) {
  const input = withProjectContext(normalizeInput(body))
  const history = normalizeConversation(body && body.messages)
  if (!input.name && !input.brief && !input.styleKeywords && !input.extra && !input.instruction && !input.existingShots.length) {
    throw Object.assign(new Error('请先填写项目名称或目标，再让 AI 生成镜头'), { status: 400 })
  }
  const characters = loadCharacters(input.characterIds)
  const promptInput = Object.assign({}, input, { characters })
  const prefsText = preferencesSummaryText(getPreferences())
  const messages = [{
    role: 'user',
    content: [{ type: 'text', text: buildShotUserMessage(promptInput, prefsText, { followUp: history.length > 0 }) }],
  }]
  for (const item of history) messages.push({ role: item.role, content: [{ type: 'text', text: item.content }] })
  const { out, parsed } = await callJsonModel(ctx, {
    system: SHOT_ASSIST_SYSTEM,
    messages,
    maxTokens: 2000,
    retryMaxTokens: 3600,
    retryHint: '上一次输出不是完整合法的 JSON。请重新只输出一个合法 JSON 对象，不要 markdown、不要解释；shot.prompt 不超过 120 字、requirement 留空、notes 不超过 40 字，确保所有引号与括号闭合。',
    label: 'AI 生成镜头',
  })
  if (!parsed) throw parseFailure(out, '模型没有返回可用的镜头建议，请重试')
  const rawShot = isObj(parsed.shot) ? parsed.shot : (parsed.project ? null : parsed)
  const shot = normalizeShotSuggestion(rawShot, 0)
  if (!shot) throw Object.assign(new Error('模型没有返回可用的镜头建议，请重试'), { status: 502 })
  return {
    ok: true,
    shot: withShotWarnings(shot, projectStyleTextOf(input), input.type),
    notes: clip(clean(parsed.notes, 180), 120),
    characters: characters.map((c) => c.name),
    provider: out.provider,
    model: out.model,
    existingShotsCount: existingShotTotal(input.existingShots),
  }
}

const STYLE_SUGGEST_SYSTEM = [
  '你是图片创作工作台的风格顾问，帮助不懂绘画术语的用户把简单偏好变成可执行的画面风格设定。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"options":[{"name":"风格名","summary":"一句话白话说明","keywords":"逗号分隔的风格关键词","palette":"配色","lighting":"光线","camera":"镜头语言","composition":"构图","avoid":"避免项"}]}',
  '',
  '规则：',
  '1. 给 2–3 套差异明显的方向，不要超过 3 套。',
  '2. 名称和 summary 用普通用户能听懂的话，例如“雨夜电影感”“温柔日系插画”。',
  '3. keywords 写 2–4 个中文关键词，用顿号或逗号分隔，不要堆砌空泛形容词。',
  '4. palette / lighting / camera / composition / avoid 各用一句短描述；不要编造用户没提到的品牌或具体人物。',
  '5. 全部使用中文。',
].join('\n')

function normalizeStyleInput(body) {
  const src = isObj(body) ? body : {}
  return {
    name: clean(src.name, 80),
    brief: clean(src.brief, 600),
    purpose: clean(src.purpose, 120),
    medium: clean(src.medium, 120),
    mood: clean(src.mood, 120),
    extra: clean(src.extra, 600),
    projectId: clean(src.projectId, 80),
  }
}

function normalizeStyleOptions(raw) {
  const obj = isObj(raw) ? raw : {}
  const list = Array.isArray(obj.options) ? obj.options : []
  const out = []
  for (let i = 0; i < list.length; i++) {
    if (out.length >= 3) break
    const item = list[i]
    if (!isObj(item)) continue
    const name = clean(item.name, 40)
    if (!name) continue
    out.push({
      name,
      summary: clean(item.summary, 120),
      keywords: clean(item.keywords, 200),
      palette: clean(item.palette, 120),
      lighting: clean(item.lighting, 120),
      camera: clean(item.camera, 120),
      composition: clean(item.composition, 120),
      avoid: clean(item.avoid, 200),
    })
  }
  return out
}

function buildStyleUserMessage(input) {
  const lines = []
  if (input.name) lines.push(`项目名称：${input.name}`)
  if (input.brief) lines.push(`项目简介：${input.brief}`)
  if (input.purpose) lines.push(`用途：${input.purpose}`)
  if (input.medium) lines.push(`想要的画面类型：${input.medium}`)
  if (input.mood) lines.push(`氛围偏好：${input.mood}`)
  if (input.extra) lines.push(`补充要求：${input.extra}`)
  if (!lines.length) lines.push('用户暂时没有明确想法，请给出 3 套适合通用图片创作、差异明显的风格方向。')
  return lines.join('\n')
}

export async function suggestProjectStyle(ctx, body) {
  const input = normalizeStyleInput(body)
  if (!input.name && !input.brief && !input.purpose && !input.medium && !input.mood && !input.extra) {
    throw Object.assign(new Error('请先选择画面类型、氛围或填写补充要求'), { status: 400 })
  }
  const { out, parsed } = await callJsonModel(ctx, {
    system: STYLE_SUGGEST_SYSTEM,
    messages: [{ role: 'user', content: [{ type: 'text', text: buildStyleUserMessage(input) }] }],
    maxTokens: 1800,
    retryMaxTokens: 3000,
    retryHint: '上一次输出不是完整合法的 JSON。请重新只输出一个合法 JSON 对象，不要 markdown、不要解释；最多 2 套 options，每项字段不超过 30 字，确保所有引号与括号闭合。',
    label: 'AI 风格推荐',
  })
  if (!parsed) throw parseFailure(out, '模型没有返回可用的风格建议，请重试')
  const options = normalizeStyleOptions(parsed)
  if (!options.length) throw Object.assign(new Error('模型返回的风格建议为空，请补充描述后重试'), { status: 502 })
  return { ok: true, options, provider: out.provider, model: out.model }
}

const AUDIT_ISSUE_TYPES = new Set([
  'repeat_action', 'repeat_scene', 'repeat_composition', 'character_continuity',
  'outfit_consistency', 'rhythm', 'style_conflict', 'prompt_quality', 'other',
])

const AUDIT_SYSTEM = [
  '你是「图片创作工作台」的项目分镜一致性审查助手，负责检查已有项目分镜是否存在重复、断裂、角色漂移或节奏问题，并给出可执行的逐镜头修改建议。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"summary":"总体判断，不超过80字","score":0,"issues":[{"type":"repeat_action","severity":"high","shotIndexes":[1,2],"message":"问题说明","suggestion":"怎么改"}],"shotSuggestions":[{"shotId":"...","index":1,"title":"...","action":"keep|rewrite","prompt":"改写后的完整画面描述；keep 时留空","outfit":"可选服装调整","reason":"一句话原因"}],"notes":"可选补充"}',
  '',
  '规则：',
  '1. 只基于输入中的项目设定、已有镜头、角色、参考图理解与最近评图反馈判断；不要编造看不到的角色、品牌或剧情。',
  '2. type 只能使用 repeat_action / repeat_scene / repeat_composition / character_continuity / outfit_consistency / rhythm / style_conflict / prompt_quality / other；severity 只能使用 high / medium / low。',
  '3. 重点检查：连续镜头是否重复同一动作、同一姿态、同一场景或同一构图；角色发型 / 配饰 / 服装锚点是否一致；叙事是否有建立、行动、发现、反应、转折或收尾的推进；镜头提示词是否过度堆砌大片词或缺少具体动作与环境；已有评图指出的问题是否仍然存在。',
  '4. shotSuggestions 只对有必要的镜头给出；每项最多覆盖 12 个镜头。action=rewrite 时必须给出完整可用的 prompt（60–180 字，只写画面描述本体，不要写【画幅】/要求/图1），action=keep 时 prompt 留空。',
  '5. 改写建议必须保留该项目已确定的有效设定，修正问题但不擅自改变主题；不要把全部镜头改写成同一套动作。',
  '6. score 为 0–100 的整数，代表当前分镜整体一致性、连续性与可执行性。issues 按严重程度排序，最多 12 条。',
  '7. 使用中文；summary 不超过 80 字，reason 不超过 80 字。如果项目镜头本身已经一致且完整，可返回空 issues 与 keep 建议。',
].join('\n')

function buildAuditUserMessage(input, prefsText) {
  const characters = Array.isArray(input.characters) ? input.characters : []
  const shots = Array.isArray(input.existingShots) ? input.existingShots : []
  const lines = [
    '【项目设定】',
    `项目名称：${input.name || '（未填写）'}`,
    `项目类型：${input.type || 'general'}（${PROJECT_TYPE_GUIDE[input.type] || PROJECT_TYPE_GUIDE.general}）`,
    `项目目标 / 简介：${input.brief || '（未填写）'}`,
    `风格关键词：${input.styleKeywords || '（未填写）'}`,
    input.palette ? `配色：${input.palette}` : '',
    input.lighting ? `光线：${input.lighting}` : '',
    input.camera ? `镜头：${input.camera}` : '',
    input.composition ? `构图：${input.composition}` : '',
    input.avoid ? `避免项：${input.avoid}` : '',
    input.outfit ? `项目统一服装设定：${input.outfit}` : '',
    input.notes ? `备注 / 验收偏好：${input.notes}` : '',
    requestCharactersText(characters),
    input.projectRefAnalysis ? `【项目参考图 AI 理解】\n${input.projectRefAnalysis}` : '',
    shots.length ? existingShotsText(shots) : '【已有镜头】\n（项目还没有镜头）',
    input.recentReviews ? `【已有镜头最近评图】\n${input.recentReviews}` : '',
    input.instruction ? `【本次重点关注】${input.instruction}` : '',
    prefsText ? `用户长期偏好（不违背本次要求时优先遵循）：\n${prefsText}` : '',
    '请对以上分镜做一致性体检，只返回 JSON。',
  ]
  return lines.filter(Boolean).join('\n')
}

function normalizeAuditResult(raw, input) {
  const initial = isObj(raw) ? raw : {}
  const obj = !Object.hasOwn(initial, 'issues') && !Object.hasOwn(initial, 'score') && isObj(initial.audit) ? initial.audit : initial
  const shots = (Array.isArray(input && input.existingShots) ? input.existingShots : []).filter((s) => s && !s.omitted)
  const byId = new Map(shots.filter((s) => s.id).map((s) => [s.id, s]))
  const byOrder = new Map(shots.map((s) => [Number(s.order), s]))
  const score = Math.max(0, Math.min(100, Math.round(Number(obj.score) || 0)))
  const issues = []
  for (const item of (Array.isArray(obj.issues) ? obj.issues : []).slice(0, 12)) {
    if (!isObj(item)) continue
    const message = clean(item.message, 300)
    if (!message) continue
    const type = AUDIT_ISSUE_TYPES.has(clean(item.type, 40)) ? clean(item.type, 40) : 'other'
    const severity = ['high', 'medium', 'low'].includes(item.severity) ? item.severity : 'medium'
    const indexes = (Array.isArray(item.shotIndexes) ? item.shotIndexes : [])
      .map((n) => Math.round(Number(n) || 0)).filter((n) => n > 0).slice(0, 12)
    issues.push({ type, severity, shotIndexes: [...new Set(indexes)], message, suggestion: clean(item.suggestion, 300) })
  }
  const shotSuggestions = []
  for (const item of (Array.isArray(obj.shotSuggestions) ? obj.shotSuggestions : []).slice(0, 24)) {
    if (!isObj(item)) continue
    const rawId = clean(item.shotId || item.id, 80)
    const rawIndex = Math.max(1, Math.round(Number(item.index) || 0))
    const shot = (rawId && byId.get(rawId)) || byOrder.get(rawIndex) || null
    if (!shot) continue
    const action = item.action === 'keep' ? 'keep' : 'rewrite'
    const prompt = clean(item.prompt, SHOT_FIELDS.prompt)
    if (action === 'rewrite' && !prompt) continue
    shotSuggestions.push({
      shotId: shot.id || rawId,
      index: shot.order,
      title: shot.title,
      action,
      prompt: action === 'keep' ? '' : prompt,
      outfit: clean(item.outfit, SHOT_FIELDS.outfit),
      reason: clean(item.reason, 200),
    })
  }
  return {
    summary: clean(obj.summary, 240),
    score,
    issues,
    shotSuggestions,
    notes: clean(obj.notes, 400),
  }
}

/** 项目级分镜一致性体检：只读分析，返回问题与逐镜头改写建议，不直接修改项目。 */
export async function auditProjectStoryboard(ctx, body) {
  const src = isObj(body) ? body : {}
  const base = normalizeInput(src)
  base.existingShots = normalizeExistingShots(src.existingShots)
  const input = withProjectContext(base)
  if (!input.existingShots.length) {
    throw Object.assign(new Error('项目还没有镜头，请先添加镜头后再体检'), { status: 400 })
  }
  const history = normalizeConversation(src.messages)
  const characters = loadCharacters(input.characterIds)
  const promptInput = Object.assign({}, input, { characters })
  const prefsText = preferencesSummaryText(getPreferences())
  const messages = [{
    role: 'user',
    content: [{ type: 'text', text: buildAuditUserMessage(promptInput, prefsText) }],
  }]
  for (const item of history) messages.push({ role: item.role, content: [{ type: 'text', text: item.content }] })
  const { out, parsed } = await callJsonModel(ctx, {
    system: AUDIT_SYSTEM,
    messages,
    maxTokens: 3000,
    retryMaxTokens: 4600,
    retryHint: '上面的结果不是合法 JSON 或已截断。请只返回一个完整、合法、紧凑的 JSON 对象，不要 markdown、不要额外解释；最多保留 8 条 issues 与 8 条 shotSuggestions，prompt/notes 尽量简洁。',
    label: 'AI 分镜体检',
  })
  if (!parsed) throw parseFailure(out, '分镜体检回复格式有误，已重试一次，仍无法读取 JSON', '分镜体检回复已达到输出长度上限，请缩小体检范围或切换文本模型')
  return {
    ok: true,
    audit: normalizeAuditResult(parsed, input),
    provider: out.provider,
    model: out.model,
    shotCount: input.existingShots.filter((s) => s && !s.omitted).length,
    turns: history.length,
  }
}

export const __test = {
  SYSTEM_PROMPT,
  SHOT_ASSIST_SYSTEM,
  AUDIT_SYSTEM,
  normalizeStyleOptions,
  PROJECT_TYPE_GUIDE,
  normalizeInput,
  normalizeExistingShots,
  normalizeSuggestion,
  normalizeAuditResult,
  normalizeCharacterSummary: characterSummaryOf,
  parseJsonObject,
  buildUserMessage,
  buildShotUserMessage,
  buildAuditUserMessage,
  existingShotsText,
}
