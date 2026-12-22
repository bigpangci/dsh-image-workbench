/**
 * DSH 对话模型辅助的提示词优化。
 *
 * 只通过宿主可选的 ctx.llm / ctx.agentDefaultModel 调用当前对话模型，
 * 不 import @deepseek-ai/*，也不要求用户额外配置一套文本模型 Key。
 */
import { getPreferences, preferencesSummaryText } from './preferences.js'
import { MODE_DEFS, SLOT_DEFS, STYLE_GROUPS, STYLE_PRESETS } from './prompt.js'
import { getProject, projectSummaryText } from './projects.js'
import { recordUsage } from './usage.js'

const MAX_PROMPT = 2000
const MAX_REQUIREMENT = 2000
const MAX_REFS = 10
const MAX_REF_DESC = 500
const MAX_CHAT_MESSAGES = 12
const MAX_CHAT_MESSAGE_CHARS = 2000
const RESPONSE_TIMEOUT_MS = 45000

function text(value, max) {
  const s = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return s.length > max ? s.slice(0, max) : s
}

function clip(value, max) {
  const s = String(value || '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

export function readService(ctx, name) {
  if (!ctx) return null
  try {
    if (typeof ctx.get === 'function') {
      try {
        const svc = ctx.get(name, false)
        if (svc) return svc
      } catch { /* 某些 Cordis 版本不支持 non-strict 读取 */ }
    }
    if (ctx.reflect && typeof ctx.reflect.get === 'function') {
      try {
        const svc = ctx.reflect.get(name, false)
        if (svc) return svc
      } catch { /* ignore */ }
    }
    if (ctx[name]) return ctx[name]
  } catch { /* 服务可能未挂载或代理读取失败 */ }
  return null
}

export function resolveRoute(ctx) {
  const llm = readService(ctx, 'llm')
  const defaults = readService(ctx, 'agentDefaultModel')
  let selection = null
  try {
    if (defaults && typeof defaults.currentSelection === 'function') selection = defaults.currentSelection()
  } catch { /* ignore */ }
  if (!llm || !selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string' || !selection.provider || !selection.model) {
    return { llm: null, provider: '', model: '' }
  }
  return { llm, provider: selection.provider, model: selection.model }
}

/** 当前 DSH 是否具备可用于提示词辅助的对话模型。 */
export function promptAssistStatus(ctx) {
  const route = resolveRoute(ctx)
  return {
    available: !!route.llm,
    model: route.llm ? `${route.provider}/${route.model}` : '',
  }
}

function normalizeRefs(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const item of raw.slice(0, MAX_REFS)) {
    if (!item || typeof item !== 'object') continue
    const role = typeof item.role === 'string' && Object.hasOwn(SLOT_DEFS, item.role) ? item.role : 'extra'
    out.push({
      role,
      slotLabel: SLOT_DEFS[role]?.label || text(item.slotLabel, 20) || '参考图',
      type: text(item.type, 20),
      name: text(item.name, 80),
      description: text(item.description, MAX_REF_DESC),
    })
  }
  return out
}

function normalizeInput(body) {
  const src = body && typeof body === 'object' ? body : {}
  const mode = typeof src.mode === 'string' && Object.hasOwn(MODE_DEFS, src.mode) ? src.mode : 'free'
  const style = typeof src.style === 'string' ? src.style.trim().slice(0, 80) : ''
  const stylePreset = STYLE_PRESETS.find((s) => s.value === style)
  return {
    mode,
    target: src.target === 'requirement' ? 'requirement' : 'prompt',
    prompt: text(src.prompt, MAX_PROMPT),
    requirement: text(src.requirement, MAX_REQUIREMENT),
    style,
    styleText: stylePreset ? stylePreset.prompt : style,
    aspect: text(src.aspect, 20) || '3:4',
    resolution: text(src.resolution, 20),
    recentResult: text(src.recentResult, 800),
    recentReview: text(src.recentReview, 1600),
    recentCompare: text(src.recentCompare, 1200),
    projectId: text(src.projectId, 80),
    shotId: text(src.shotId, 80),
    refs: normalizeRefs(src.refs),
    iteration: Math.max(0, Math.min(3, Number(src.iteration) || 0)),
    goal: text(src.goal, 120),
  }
}

function normalizeAssistHistory(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const item of raw.slice(-MAX_CHAT_MESSAGES)) {
    if (!item || typeof item !== 'object') continue
    const role = item.role === 'assistant' ? 'assistant' : (item.role === 'user' ? 'user' : '')
    if (!role) continue
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, MAX_CHAT_MESSAGE_CHARS) : ''
    if (content) out.push({ role, content })
  }
  if (out.length && out[out.length - 1].role !== 'user') {
    throw Object.assign(new Error('请先输入想调整的内容'), { status: 400 })
  }
  return out
}

function normalizeChatInput(body) {
  const src = body && typeof body === 'object' ? body : {}
  const base = normalizeInput(src)
  const messages = []
  for (const item of (Array.isArray(src.messages) ? src.messages.slice(-MAX_CHAT_MESSAGES) : [])) {
    if (!item || typeof item !== 'object') continue
    const role = item.role === 'assistant' ? 'assistant' : 'user'
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, MAX_CHAT_MESSAGE_CHARS) : ''
    if (content) messages.push({ role, content })
  }
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    throw Object.assign(new Error('请先输入想咨询的内容'), { status: 400 })
  }
  return { ...base, messages }
}

const SYSTEM_PROMPT = [
  '你是「图片创作工作台」内置的提示词助手，帮助用户把粗略想法或现有描述变成可直接交给生图模型的提示词。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"prompt":"改写后的提示词","notes":"一句话说明补充或调整了什么"}',
  '',
  '规则：',
  '1. prompt 只写画面或修改描述本体。不要写【画幅】、不要写「要求：」、不要写「图1」「参考图编号」等系统会自动追加的内容，也不要原样重复「当前自动要求」。',
  '2. 按创作模式决定重点：',
  '- 自由创作：补足主体外观、动作姿态、环境、构图景别、光线、材质或镜头氛围，避免空泛形容词。',
  '- 局部修改：明确只改什么，并明确保留原图哪些部分不变。',
  '- 换装：有原图时明确保持人物长相、姿势、镜头和背景不变，只描述目标服饰的款式、材质、颜色、细节与穿着效果；没有原图、仅关联角色时，保持角色长相与体型一致，描述服饰穿着效果与自然姿势。',
  '- 角色出演：明确保持角色识别特征一致，描述新场景、动作与氛围。',
  '- 姿势复刻：明确复刻参考姿势的动作、身体朝向、景别和构图，人物与服装按设定描述，不改姿势。',
  '- 风格重绘：明确保持主体与构图，只改造型、笔触、色彩和质感。',
  '3. 只使用用户描述和参考图信息里已有的事实；不要编造品牌、真实人物姓名或看不到的细节。参考图信息只是帮助理解，不要让 prompt 依赖「图1」这类编号。',
  '4. 用户描述为空时，结合模式与参考图信息写一版具体、可直接生成的描述；不要向用户提问。',
  '5. 保留用户原意与关键设定。已有描述足够好时只做必要精炼和补足，不要擅自改变主题。',
  '6. 如果用户给出「优化目标」，在保持原意的前提下优先完成该目标。',
  '7. 去 AI 味：避免堆砌空泛大片词（如电影感、电影级打光、浅景深、光斑、绝美、超写实）；当用户要自然、纪实或抓拍时，改写成现场混合光、日常杂物、轻微运动模糊、轻微高感噪点等具体描述，不要写电影海报感。人物镜头可补充真实皮肤纹理；纯场景 / 环境镜头改写建筑与街道材质、受光方向、前后景遮挡、天气与生活痕迹，不要给纯场景硬加皮肤纹理或人物动作。',
  '8. 角色出演且角色已有固定发型或标志配饰时，在 prompt 中明确写出（例如“中分低发髻”“银白蓝宝石耳坠”），不要只依赖参考图；除非用户明确要求改变造型。',
  '9. 画面含招牌、灯笼、菜单、海报等文字元素时，写明“招牌文字虚化不可辨”；只有用户明确要求可读文字时例外。',
  '10. 使用中文；prompt 以 60–160 字为宜，最多 220 字；notes 不超过 60 字。',
  '11. 多轮调整：如果对话中已有上一版建议，必须以上一版建议为基础，只按用户最新反馈做定向修改；不要退回最初描述重新改写，未被反馈提到的设定、发型锚点、约束与细节都要保留。如果用户只是说“换一版”，在保留核心设定的前提下换一个不同的补足角度，避免与上一版雷同。',
  '12. 每次返回的 prompt 必须是完整可用的新版本，不是差异说明；notes 用一句话说明这次具体改了什么。',
  '13. 分镜连续性：如果上下文中给出「当前镜头与相邻镜头」，改写要承接上一镜头的结尾与情绪、为下一镜头留出空间，不得重复相邻镜头的动作、场景或构图；当前镜头只承担它自己的分镜作用。',
  '14. 评图与对比回流：如果上下文给出「最近评图反馈」或「最近 A/B 对比结论」，优先修正其中指出的问题，并保留其中已经有效的画面设定，不要无视反馈重新泛化。',
].join('\n')

 const REQUIREMENT_SYSTEM_PROMPT = [
  '你是「图片创作工作台」的自动要求助手，帮助用户改写或补全「自动要求」文本。',
  '',
  '「自动要求」是附在画面描述之后、用于约束角色一致性、画风、构图、质量与限制的补充要求，不是完整画面描述。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"requirement":"改写后的自动要求","notes":"一句话说明补充或调整了什么"}',
  '',
  '规则：',
  '1. requirement 只写自动要求本体；不要写【画幅】、【主体】、参考图编号等系统会自动追加的内容，不要原样重复当前画面描述。',
  '2. 保留用户原有意图与关键限制；不要编造用户没提到的设定。',
  '3. 结合当前创作模式、项目风格与画面描述补全必要约束；要求应简洁、可执行、避免空泛形容词。',
  '4. 当前自动要求为空时，可根据模式补一段简短通用的质量 / 一致性要求，不要向用户提问。',
  '5. 多轮调整：以上一版建议为基础，只按用户最新反馈做定向修改，未被提到的约束要保留。',
  '6. 每次返回完整可用的新版本，不是差异说明；使用中文，requirement 最多 800 字，notes 不超过 60 字。',
].join('\n')

 const CREATIVE_SYSTEM_PROMPT = [
  '你是「图片创作工作台」的 AI 创作搭档，使用用户当前在 DSH 中选定的对话模型。',
  '你可以帮助用户：发散创作灵感、比较画面方案、推荐画风预设、诊断和改写提示词、规划角色 / 场景 / 镜头，以及判断当前参考图可以怎么用。',
  '',
  '回答规则：',
  '1. 先结合下方「当前创作上下文」理解用户现在在做什么；不要重复询问已经写在上下文里的信息。',
  '2. 用户要灵感或方案时，给 2–3 个有明显差异的方向；每个方向写清主体 / 场景、动作或构图、光线 / 氛围，以及为什么适合当前模式。',
  '3. 用户要风格建议时，优先从「可用画风预设」里推荐 2–3 个并说明差异，同时给出对应的 style 值；都不合适时可以补充自定义风格词。',
  '4. 用户要提示词修改、补全或诊断后给出一版时，先简洁说明判断与改动点，再把可直接使用的完整提示词单独放在二级标题「## 建议提示词」下，并用一个单独的 ```text 代码块包裹；代码块里只放画面描述本体，不要写【画幅】、要求、图1 编号等系统会自动追加的内容，也不要混入分析、列表或多个版本。若给出多个方案，只把最终推荐版本放进「## 建议提示词」代码块，其他方案放在正文。',
  '5. 用户要点评时，具体指出缺了什么（主体、动作、场景、构图、光线、风格、限制），再给出补全建议或补全版本。',
  '6. 不要编造参考图里看不到的事实；不确定时说明假设，或只问一个最关键的问题。',
  '7. 诊断或改写提示词时，主动检查：是否堆砌电影感/浅景深/光斑等 AI 大片词、角色发型锚点是否写明、含招牌文字的场景是否写了“文字虚化不可辨”、项目风格与画风是否冲突；并给出具体的去 AI 味改法。纯场景 / 环境项目不要建议补真实皮肤纹理或人物动作，应建议写清建筑 / 街道材质、受光方向、前后景遮挡与生活痕迹。',
  '8. 用中文回答，清晰、具体、有画面感，避免空泛形容词和长篇说教；优先使用短段落或列表。',
  '9. 回答里出现的代码块只用于「建议提示词」的纯文本提示词；不要在代码块里放 JSON、配置或解释。',
].join('\n')

function refsTextOf(input) {
  return input.refs.length
    ? input.refs.map((r, i) => {
      const label = [r.slotLabel, r.name].filter(Boolean).join(' · ')
      return `- 参考 ${i + 1}（${label}）${r.description ? `：${r.description}` : ''}`
    }).join('\n')
    : '（没有参考图）'
}

function shotContextText(project, shotId) {
  if (!project || !shotId || !Array.isArray(project.shots) || !project.shots.length) return ''
  const index = project.shots.findIndex((shot) => shot && shot.id === shotId)
  if (index < 0) return ''
  const rows = []
  const push = (label, shot, order) => {
    if (!shot) return
    const mode = shot.mode ? `（${shot.mode}）` : ''
    const text = String(shot.prompt || shot.description || '').trim().slice(0, 220)
    rows.push(`${label} ${order}${mode}：${shot.title || '未命名镜头'}${text ? ' — ' + text : ''}`)
  }
  if (index > 0) push('上一镜头', project.shots[index - 1], index)
  push('当前镜头', project.shots[index], index + 1)
  if (index + 1 < project.shots.length) push('下一镜头', project.shots[index + 1], index + 2)
  return rows.length ? `当前镜头与相邻镜头（按顺序）：\n${rows.join('\n')}` : ''
}

function contextLines(input, prefsText = '') {
  const def = MODE_DEFS[input.mode]
  const project = input.projectId ? getProject(input.projectId) : null
  const projectText = project ? projectSummaryText(project, 1000) : ''
  const shotText = project ? shotContextText(project, input.shotId) : ''
  return [
    `创作模式：${def.label}${def.goal ? `（${def.goal}）` : ''}`,
    projectText ? `当前项目与风格圣经：\n${projectText}` : '',
    shotText,
    prefsText ? `用户长期偏好（除非本次要求明确相反，否则优先遵循）：\n${prefsText}` : '',
    `用户当前描述：${input.prompt || '（空）'}`,
    `当前自动要求：${input.requirement || '（无）'}`,
    `画风：${input.styleText || '未指定（跟随参考图或模式）'}`,
    `画幅：${input.aspect}${input.resolution ? ` · 分辨率 ${input.resolution}` : ''}`,
    input.recentResult ? `最近生成：${input.recentResult}` : '',
    input.recentReview ? `最近评图反馈：\n${input.recentReview}` : '',
    input.recentCompare ? `最近 A/B 对比结论：\n${input.recentCompare}` : '',
    '参考图信息：',
    refsTextOf(input),
  ].filter((line, i, arr) => line !== '' || i === arr.length - 1)
}

function buildUserMessage(input, prefsText = '', options = {}) {
  const followUp = !!(options && options.followUp)
  const lines = [
    '【本次创作上下文】',
    ...contextLines(input, prefsText),
    '',
  ]
  if (followUp) {
    lines.push('以上是本次创作的原始上下文。下面会给出上一版建议与用户的最新调整意见；请在上一版建议基础上定向修改，不要重新从原始描述另起一版。')
  } else if (input.prompt === '') {
    lines.push('请根据以上模式与参考信息，写一版可以直接用于生成的画面描述。')
  } else {
    lines.push('请优化以上用户描述，使其画面更具体、更符合当前创作模式，并保持用户原意。')
  }
  if (input.goal) lines.push(`优化目标：${input.goal}`)
  if (!followUp && input.iteration > 0) {
    lines.push(`这是第 ${input.iteration + 1} 版改写，请在保留核心设定的前提下换一个不同的补足角度，避免与上一版雷同。`)
  }
  lines.push('只返回 JSON：{"prompt":"...","notes":"..."}。')
  return lines.join('\n')
}

function styleCatalogText() {
  return STYLE_PRESETS.filter((s) => s.value).map((s) => {
    const group = STYLE_GROUPS[s.group] || '预设'
    return `- ${s.value}：${s.label}（${group}）— ${s.prompt}`
  }).join('\n')
}

 function buildRequirementUserMessage(input, prefsText = '', options = {}) {
  const followUp = !!(options && options.followUp)
  const lines = [
    '【本次创作上下文】',
    ...contextLines(input, prefsText),
    '',
  ]
  if (followUp) {
    lines.push('以上是本次创作的原始上下文。下面会给出上一版「自动要求」建议与用户的最新调整意见；请在上一版基础上定向修改，不要重新改写画面描述。')
  } else if (!input.requirement) {
    lines.push('当前「自动要求」为空。请根据以上创作模式、项目与画面描述，补全一段可直接拼接的自动要求。')
  } else {
    lines.push('请优化以上「当前自动要求」，保持用户原意，使其更清晰、明确、可执行。')
  }
  if (input.goal) lines.push(`优化目标：${input.goal}`)
  if (!followUp && input.iteration > 0) {
    lines.push(`这是第 ${input.iteration + 1} 版改写，请在保留核心约束的前提下换一个不同的补足角度，避免与上一版雷同。`)
  }
  lines.push('只返回 JSON：{"requirement":"...","notes":"..."}。')
  return lines.join('\n')
}

 function buildCreativeSystem(input, prefsText = '') {
  return [
    CREATIVE_SYSTEM_PROMPT,
    '',
    '【可用画风预设】',
    styleCatalogText(),
    '',
    '【当前创作上下文】',
    ...contextLines(input, prefsText),
  ].join('\n')
}

function systemWithPreferences(base, prefsText = '') {
  if (!prefsText) return base
  return [
    base,
    '',
    '【用户长期偏好】',
    prefsText,
    '规则补充：在不违背本次明确要求的前提下优先遵循以上长期偏好；如果本次要求与偏好冲突，以本次为准并在 notes 中简短说明。',
  ].join('\n')
}

function cleanPrompt(value) {
  let s = typeof value === 'string' ? value.trim() : ''
  s = s.replace(/^```[a-zA-Z]*\s*/i, '').replace(/```$/i, '').trim()
  s = s.replace(/^(提示词|画面描述|prompt)\s*[:：]\s*/i, '')
  s = s.replace(/\s+/g, ' ').trim()
  return clip(s, 600)
}

function cleanRequirement(value) {
  let s = typeof value === 'string' ? value.trim() : ''
  s = s.replace(/^```[a-zA-Z]*\s*/i, '').replace(/```$/i, '').trim()
  s = s.replace(/^(自动要求|要求|requirement)\s*[:：]\s*/i, '')
  s = s.replace(/\s+/g, ' ').trim()
  return clip(s, 800)
}

function parseModelOutput(raw, target) {
  const isRequirement = target === 'requirement'
  const clean = isRequirement ? cleanRequirement : cleanPrompt
  let textValue = String(raw || '').trim()
  if (!textValue) return null
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(textValue)
  if (fence) textValue = fence[1].trim()
  const start = textValue.indexOf('{')
  const end = textValue.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(textValue.slice(start, end + 1))
      if (obj && typeof obj === 'object') {
        const rawValue = isRequirement
          ? (obj.requirement ?? obj.prompt ?? obj.text ?? obj.description)
          : (obj.prompt ?? obj.text ?? obj.description)
        const prompt = clean(rawValue)
        if (!prompt) return null
        return { prompt, notes: clip(text(obj.notes ?? obj.reason ?? '', 180), 180) }
      }
    } catch { /* 模型偶尔返回非严格 JSON，按纯文本回退 */ }
  }
  const prompt = clean(textValue)
  return prompt ? { prompt, notes: '' } : null
}

function withAssistantSource(messages, route) {
  return (Array.isArray(messages) ? messages : []).map((message) => {
    if (!message || typeof message !== 'object' || message.role !== 'assistant') return message
    const source = message.source && typeof message.source === 'object' ? message.source : null
    if (source && source.kind === 'model' && typeof source.provider === 'string' && source.provider && typeof source.model === 'string' && source.model) {
      return message
    }
    return {
      ...message,
      source: { kind: 'model', provider: route.provider, model: route.model },
    }
  })
}

export async function callDefaultModel(ctx, { system, messages, maxTokens = 1200, label = 'AI 优化', signal }) {
  const route = resolveRoute(ctx)
  if (!route.llm) {
    throw Object.assign(new Error('DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型'), { status: 503 })
  }
  const controller = new AbortController()
  let timedOut = false
  let externallyAborted = !!(signal && signal.aborted)
  const onExternalAbort = () => {
    externallyAborted = true
    try { controller.abort() } catch { /* ignore */ }
  }
  if (signal) {
    if (signal.aborted) onExternalAbort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer = setTimeout(() => {
    timedOut = true
    try { controller.abort() } catch { /* ignore */ }
  }, RESPONSE_TIMEOUT_MS)
  if (typeof timer.unref === 'function') timer.unref()

  let streamed = ''
  let finalText = ''
  let finish = null
  try {
    const stream = route.llm.stream({
      provider: route.provider,
      model: route.model,
      system,
      messages: withAssistantSource(messages, route),
      maxTokens,
      signal: controller.signal,
    })
    for await (const chunk of stream) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta') streamed += String(chunk.text || '')
      else if (chunk.type === 'block-end' && chunk.block && chunk.block.type === 'text') finalText += String(chunk.block.text || '')
      else if (chunk.type === 'finish') finish = chunk.reason || null
    }
  } catch (e) {
    if (externallyAborted) throw Object.assign(new Error(`${label}已取消`), { status: 499 })
    if (timedOut) throw Object.assign(new Error(`${label}超时，请稍后重试`), { status: 504 })
    throw Object.assign(new Error(`${label}失败：${String(e?.message || e)}`), { status: 502 })
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onExternalAbort)
  }

  if (finish && finish.kind === 'error') {
    throw Object.assign(new Error(`${label}失败：${String(finish.failure?.message || '模型返回错误')}`), { status: 502 })
  }
  if (timedOut) throw Object.assign(new Error(`${label}超时，请稍后重试`), { status: 504 })
  if (externallyAborted) {
    throw Object.assign(new Error(`${label}已取消`), { status: 499 })
  }
  if (finish && finish.kind === 'aborted') {
    throw Object.assign(new Error(`${label}已取消`), { status: 502 })
  }
  try {
    recordUsage({
      kind: 'text-assist',
      provider: route.provider,
      model: route.model,
      label,
      count: 1,
      at: new Date().toISOString(),
    })
  } catch { /* 用量记录失败不影响 AI 建议 */ }
  return {
    text: streamed.trim() || finalText.trim(),
    provider: route.provider,
    model: route.model,
    finishKind: finish && typeof finish.kind === 'string' ? finish.kind : '',
  }
}

/**
 * 调用 DSH 当前默认对话模型，生成一条可应用的提示词建议。
 * @throws 带有 status 的错误（503 无可用模型 / 502 模型失败 / 504 超时）。
 */
export async function refinePrompt(ctx, body, options = {}) {
  const input = normalizeInput(body)
  const target = input.target === 'requirement' ? 'requirement' : 'prompt'
  const history = normalizeAssistHistory(body && body.messages)
  const prefsText = preferencesSummaryText(getPreferences())
  const messages = [{
    role: 'user',
    content: [{
      type: 'text',
      text: target === 'requirement'
        ? buildRequirementUserMessage(input, prefsText, { followUp: history.length > 0 })
        : buildUserMessage(input, prefsText, { followUp: history.length > 0 }),
    }],
  }]
  for (const item of history) {
    messages.push({ role: item.role, content: [{ type: 'text', text: item.content }] })
  }
  const out = await callDefaultModel(ctx, {
    system: systemWithPreferences(target === 'requirement' ? REQUIREMENT_SYSTEM_PROMPT : SYSTEM_PROMPT, prefsText),
    messages,
    maxTokens: 1200,
    label: target === 'requirement' ? 'AI 自动要求助手' : 'AI 优化',
    signal: options && options.signal,
  })
  const parsed = parseModelOutput(out.text, target)
  if (!parsed) {
    throw Object.assign(new Error(target === 'requirement' ? '模型没有返回可用的自动要求，请重试' : '模型没有返回可用的提示词，请重试'), { status: 502 })
  }
  const base = {
    ok: true,
    target,
    notes: parsed.notes,
    provider: out.provider,
    model: out.model,
    iteration: input.iteration,
    goal: input.goal,
    turns: history.length,
  }
  return target === 'requirement'
    ? { ...base, requirement: parsed.prompt }
    : { ...base, prompt: parsed.prompt }
}

/** 创作搭档多轮问答：灵感、方案比较、风格建议、提示词诊断。 */
export async function creativeChat(ctx, body, options = {}) {
  const input = normalizeChatInput(body)
  const prefsText = preferencesSummaryText(getPreferences())
  const out = await callDefaultModel(ctx, {
    system: buildCreativeSystem(input, prefsText),
    messages: input.messages.map((m) => ({
      role: m.role,
      content: [{ type: 'text', text: m.content }],
    })),
    maxTokens: 2400,
    label: 'AI 创作助手',
    signal: options && options.signal,
  })
  if (!out.text) throw Object.assign(new Error('模型没有返回内容，请重试'), { status: 502 })
  return {
    ok: true,
    reply: out.text,
    provider: out.provider,
    model: out.model,
  }
}

export const __test = {
  SYSTEM_PROMPT, REQUIREMENT_SYSTEM_PROMPT, CREATIVE_SYSTEM_PROMPT, buildUserMessage, buildRequirementUserMessage, buildCreativeSystem,
  parseModelOutput, normalizeInput, normalizeAssistHistory, normalizeChatInput, systemWithPreferences,
  withAssistantSource, shotContextText, cleanRequirement,
}
