/**
 * 项目 AI 策划：根据项目名称 / 目标 / 关键词，调用 DSH 当前默认对话模型补全
 * Style Bible 字段并生成分镜镜头建议。
 *
 * - 只使用宿主可选的 ctx.llm / ctx.agentDefaultModel（复用 prompt-assist.callDefaultModel）；
 * - 不直接落盘：返回规范化后的建议，由前端预览后交给项目接口保存 / 添加镜头；
 * - 输出严格限制在项目与镜头字段白名单内，避免模型返回未知字段或非法模式。
 */
import { getPreferences, preferencesSummaryText } from './preferences.js'
import { STYLE_PRESETS, MODE_DEFS, MODE_ORDER } from './prompt.js'
import { analyzePromptQuality } from './prompt-quality.js'
import { callDefaultModel } from './prompt-assist.js'
import { getRole } from './roles.js'

const MAX_SHOT_SUGGESTIONS = 8
const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']
const RESOLUTIONS = ['1K', '1.5K', '2K']
const STYLE_VALUES = new Set(STYLE_PRESETS.map((s) => s.value))
const MODE_VALUES = new Set(MODE_ORDER)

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
  '3. 分镜镜头数量必须为请求的数量；镜头按叙事或交付顺序排列，每个镜头标题 4–12 字，prompt 写清主体、动作、环境、景别构图、光线与氛围，60–180 字。每个镜头必须填写 outfit（5–30 字），说明该镜头专属服装与造型；服装要符合场景、时间、活动与情绪，同一项目不同镜头应尽量更换服装，不能所有镜头默认同一套服装。',
  '4. 动作必须服务场景且不能重复：先明确每个镜头在叙事中的目的（建立环境、行动、发现线索、情绪反应、转折、对峙、收尾等），再据此设计角色的具体动作、姿态、表情、视线、身体朝向、手部动作和与道具/环境的互动；不同镜头必须给出明显不同的动作与姿态，禁止多个镜头复用同一站姿、同一动作或同一构图（例如全部正面站立、全部回头看镜头）。只有纯场景/道具空镜可以没有人物动作。',
  '5. 若【关联角色】非空：这些角色是本项目的固定演员。除非用户明确要求纯场景/空镜，否则每个镜头 mode 使用 character，并在 prompt 中写出场角色名字与固定外观特征；按场景为角色安排合理动作与情绪，不要把所有镜头写成同一种动作；单镜头主要角色不超过 2 个，避免角色漂移。角色信息中的默认服装只是人物设定参考，除非用户明确要求沿用，否则各镜头 outfit 必须根据场景重新设计，不能直接照搬角色默认服装。',
  '6. 提示词要具体可拍，避免堆砌空泛大片词（如电影感、电影级打光、浅景深、光斑、绝美、超写实）；多写具体动作、现场混合光、真实皮肤纹理、日常杂物、轻微运动模糊等可执行细节。若用户要纪实 / 抓拍 / 生活感 / 真实皮肤，镜头 style 优先选 documentary，不要选 film，也不要写电影感、浅景深、轮廓光等冲突词。',
  '7. 每个 character 镜头的 prompt 必须明确写出场角色的固定发型与关键配饰（例如中分低发髻、银白蓝宝石耳坠），不能只依赖参考图；除非用户明确要求改变造型。',
  '8. 画面出现招牌、灯笼、菜单、海报等文字元素时，在 prompt 中写明“招牌文字虚化不可辨”，避免生成乱码；只有用户明确要求可读文字时例外。',
  '9. 镜头 mode 只能从以下模式中选择；除非用户明确要求改图 / 换装 / 姿势复刻，否则优先 free 或 character，保证可以直接批量生成：',
  modeCatalogText(),
  '10. aspect 只能从 ' + ASPECTS.join(' / ') + ' 中选择或留空；resolution 只能从 ' + RESOLUTIONS.join(' / ') + ' 中选择或留空；style 只能从下方画风值中选择或留空（留空表示跟随项目风格）：',
  styleCatalogText(),
  '11. shot.prompt 只写画面描述本体：不要写【画幅】、不要写「要求：」、不要写「图1」「参考图」等系统会自动追加的内容。',
  '12. requirement 通常留空，让系统使用模式默认要求；只有用户明确要求额外约束时才填写简短要求。',
  '13. 使用中文。notes 不超过 80 字。',
].join('\n')

function buildUserMessage(input, prefsText) {
  const characters = Array.isArray(input.characters) ? input.characters : []
  const lines = [
    '【项目输入】',
    `项目名称：${input.name || '（未填写）'}`,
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
    prefsText ? `用户长期偏好（不违背本次项目要求时优先遵循）：\n${prefsText}` : '',
    `请补全项目风格圣经，并生成 ${input.shotCount} 个分镜镜头。`,
    '只返回 JSON。',
  ]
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

function annotateSuggestionWarnings(suggestion) {
  const projectStyle = projectStyleTextOf(suggestion.project)
  suggestion.shots = suggestion.shots.map((shot) => {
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
      }),
    }
  })
  return suggestion
}

function normalizeSuggestion(raw, input) {
  const obj = isObj(raw) ? raw : {}
  const project = normalizeProjectSuggestion(obj.project, input)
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
  const input = normalizeInput(body)
  if (!input.name && !input.brief && !input.styleKeywords && !input.extra) {
    throw Object.assign(new Error('请先填写项目名称、项目目标或风格关键词，再使用 AI 生成'), { status: 400 })
  }
  const characters = loadCharacters(input.characterIds)
  const promptInput = Object.assign({}, input, { characters })
  const prefsText = preferencesSummaryText(getPreferences())
  const out = await callDefaultModel(ctx, {
    system: SYSTEM_PROMPT,
    messages: [{
      role: 'user',
      content: [{ type: 'text', text: buildUserMessage(promptInput, prefsText) }],
    }],
    maxTokens: 2600,
    label: 'AI 项目策划',
  })
  const parsed = parseJsonObject(out.text)
  if (!parsed) {
    throw Object.assign(new Error('模型没有返回可用的项目设定与分镜建议，请重试'), { status: 502 })
  }
  const suggestion = normalizeSuggestion(parsed, input)
  if (!Object.keys(suggestion.project).length && !suggestion.shots.length) {
    throw Object.assign(new Error('模型返回的项目建议为空，请补充项目目标或关键词后重试'), { status: 502 })
  }
  annotateSuggestionWarnings(suggestion)
  return {
    ok: true,
    suggestion,
    characters: characters.map((c) => c.name),
    provider: out.provider,
    model: out.model,
    requestedShotCount: input.shotCount,
  }
}

export const __test = {
  SYSTEM_PROMPT,
  normalizeInput,
  normalizeSuggestion,
  normalizeCharacterSummary: characterSummaryOf,
  parseJsonObject,
  buildUserMessage,
}
