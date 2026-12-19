/**
 * AI 评图：让 DSH 当前视觉模型查看一张生成结果，输出结构化评分、问题与改进建议，
 * 并把评图结果写回历史记录（record.review），供工作台卡片展示和后续重生成参考。
 */
import { existsSync, readFileSync } from 'node:fs'

import { appendHistory, findHistory, outputAbs } from './history.js'
import { imageFromBuffer, runVisionJson } from './vision-assist.js'
import { getProject, projectStyleBlock } from './projects.js'
import { getRole, rolePromptIdentity, roleRefFile } from './roles.js'

const REVIEW_SYSTEM = [
  '你是资深视觉导演 / 商业图片质检，负责给图片创作工作台的生成结果做客观、可执行的评审。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"overall":0,"scores":{"promptAdherence":0,"composition":0,"lighting":0,"anatomy":0,"artifacts":0,"characterConsistency":0,"styleMatch":0},"issues":["..."],"suggestions":["..."],"suggestedPrompt":"...","notes":"..."}',
  '',
  '评分规则（全部 0–100 整数）：',
  '1. promptAdherence：画面与输入提示词 / 修改要求的一致程度。',
  '2. composition：构图、主体位置、景别、视觉重心与画面平衡。',
  '3. lighting：光线方向、明暗层次、氛围与材质表现。',
  '4. anatomy：人体比例、五官、手部、姿态与物理结构是否自然（非人物图按主体结构合理度评分）。',
  '5. artifacts：画面崩坏、畸变、多余肢体、错字、水印、重复纹理等瑕疵（越干净分越高）。',
  '6. characterConsistency：有角色设定 / 参考图时，脸型、发型、瞳色、体型、标志配饰和服装是否保持一致；没有角色参考时按 80 处理并在 notes 说明未提供角色参考。',
  '7. styleMatch：与所选画风 / 参考风格的接近程度；没有画风时按画面自洽度评分。',
  '',
  '输出要求：',
  '- overall 是综合分，按当前任务重点加权，不要简单机械平均。',
  '- issues 列 1–4 条具体问题（每条不超过 100 字）；没有明显问题时返回空数组。',
  '- suggestions 列 1–4 条可执行的修改建议（每条不超过 100 字，优先改提示词 / 参考图 / 模式 / 画风，不要泛泛而谈）。',
  '- suggestedPrompt 给出一版可直接用于重生成的完整中文提示词（不超过 300 字），保留原提示词中正确的设定，只修正问题；不要编造画面里不存在的角色或品牌。',
  '- notes 不超过 120 字，说明整体判断或评图依据。',
  '- 输出必须完整闭合，保持精简，避免输出过长导致 JSON 被截断。',
  '- 只评价画面本身与创作目标，不讨论模型身份、版权或真实人物身份。',
].join('\n')

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function clean(value, max) {
  const s = typeof value === 'string' ? value.trim() : ''
  return s.length > max ? s.slice(0, max) : s
}

function clampScore(value, fallback = 0) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.min(100, Math.round(n)))
}

function cleanList(value, maxItems, maxChars) {
  const list = Array.isArray(value) ? value : (typeof value === 'string' && value ? [value] : [])
  return list
    .map((item) => clean(typeof item === 'string' ? item : (item && (item.text || item.message || item.title)) || '', maxChars))
    .filter(Boolean)
    .slice(0, maxItems)
}

const SCORE_KEYS = ['promptAdherence', 'composition', 'lighting', 'anatomy', 'artifacts', 'characterConsistency', 'styleMatch']

export function normalizeReview(raw, meta = {}) {
  const src = isObj(raw) ? raw : {}
  const scoreInput = isObj(src.scores) ? src.scores : {}
  const scores = {}
  for (const key of SCORE_KEYS) scores[key] = clampScore(scoreInput[key], 0)
  let overall = clampScore(src.overall, NaN)
  if (!Number.isFinite(overall)) {
    const values = Object.values(scores).filter((n) => n > 0)
    overall = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0
  }
  return {
    overall,
    scores,
    issues: cleanList(src.issues, 8, 240),
    suggestions: cleanList(src.suggestions, 8, 260),
    suggestedPrompt: clean(src.suggestedPrompt || src.prompt || '', 2000),
    notes: clean(src.notes || src.summary || '', 400),
    ...meta,
  }
}

function refsText(record) {
  const refs = Array.isArray(record && record.refs) ? record.refs : []
  if (!refs.length) return '（无参考图）'
  return refs.map((ref, i) => {
    const r = isObj(ref) ? ref : {}
    const parts = [r.roleName || r.label || r.name || r.role || '参考图']
    if (r.roleVersion) parts.push('角色版本 ' + r.roleVersion)
    if (r.description) parts.push(String(r.description).slice(0, 300))
    return `${i + 1}. ${parts.join(' · ')}`
  }).join('\n')
}

function inferRoleId(record, explicit) {
  const direct = clean(explicit, 120)
  if (direct) return direct
  const refs = Array.isArray(record && record.refs) ? record.refs : []
  const roleRef = refs.find((r) => r && r.roleId && (r.roleMain === true || r.role === 'character')) || refs.find((r) => r && r.roleId)
  return roleRef && roleRef.roleId ? String(roleRef.roleId) : ''
}

function buildReviewUserText(record, { role, project, focus }) {
  const lines = [
    '【生成记录】',
    `历史 ID：${record.id}`,
    `创作模式：${record.mode || 'free'}`,
    record.style ? `画风预设：${record.style}` : '画风预设：（未指定）',
    record.aspect ? `画幅：${record.aspect}` : '',
    record.resolution ? `分辨率：${record.resolution}` : '',
    record.model ? `模型：${record.model}` : '',
    '',
    '【用户原始描述】',
    record.prompt || '（空）',
    '',
    '【发送给模型的完整提示词】',
    record.fullPrompt || record.apiPrompt || record.prompt || '（空）',
    '',
    '【参考图】',
    refsText(record),
  ].filter((x) => x !== '')
  if (role) {
    lines.push('', '【本次使用的角色设定】', `角色：${role.name}（${role.id}）`)
    const identity = rolePromptIdentity(role, 700)
    if (identity) lines.push(identity)
    if (role.persona) lines.push('人设（仅背景，不要求画进画面）：' + String(role.persona).slice(0, 300))
  }
  if (project) {
    const block = projectStyleBlock(project)
    if (block) lines.push('', '【项目风格 / 验收基准】', block)
  }
  if (focus) lines.push('', '【额外关注点】', focus)
  lines.push(
    '',
    '【任务】请查看随附的生成结果图片（如有角色基准参考图也会一并提供），按系统要求输出严格 JSON 评审结果。',
    '重点判断：是否达到创作目标、画面是否有明显瑕疵、角色是否保持一致、下一步应该改提示词还是参考图。',
  )
  return lines.join('\n')
}

/**
 * 对一条历史记录执行 AI 评图并持久化。
 * @param {object} ctx DSH context
 * @param {{ historyId: string, roleId?: string, focus?: string, projectId?: string }} input
 */
export async function reviewHistoryImage(ctx, input = {}) {
  const a = isObj(input) ? input : {}
  const historyId = clean(a.historyId || a.id, 120)
  if (!historyId) throw Object.assign(new Error('缺少 historyId'), { status: 400 })
  const record = findHistory(historyId)
  if (!record) throw Object.assign(new Error('历史记录不存在'), { status: 404 })
  const index = Math.max(0, Math.min(99, Number(a.index || 0) | 0))
  const rel = Array.isArray(record.files) ? record.files[index] : ''
  const abs = rel ? outputAbs(rel) : null
  if (!abs || !existsSync(abs)) throw Object.assign(new Error('该历史记录没有可评图的图片'), { status: 404 })
  if (record.status && record.status !== 'done') {
    throw Object.assign(new Error('这条记录尚未成功生成，无法评图'), { status: 400 })
  }

  const roleId = inferRoleId(record, a.roleId)
  const role = roleId ? getRole(roleId) : null
  const projectId = clean(a.projectId || record.projectId, 120)
  const project = projectId ? getProject(projectId) : null
  const focus = clean(a.focus, 500)

  const images = [imageFromBuffer(readFileSync(abs), 'result-' + historyId)]
  // 有角色主参考时附带一张，帮助模型判断一致性（最多总共 2 张）。
  if (role && Array.isArray(role.refs) && role.refs.length) {
    const primary = role.refs.find((r) => r && r.primary) || role.refs.find((r) => r && r.id)
    if (primary) {
      const refAbs = roleRefFile(role.id, primary.id)
      if (refAbs && existsSync(refAbs)) {
        try {
          images.push(imageFromBuffer(readFileSync(refAbs), 'role-' + (primary.label || 'ref')))
        } catch { /* 跳过损坏的角色参考图 */ }
      }
    }
  }

  const out = await runVisionJson(ctx, {
    system: REVIEW_SYSTEM,
    userText: buildReviewUserText(record, { role, project, focus }),
    images,
    maxTokens: 3500,
    label: 'AI 评图',
  })
  const review = normalizeReview(out.data, {
    historyId,
    roleId,
    projectId,
    model: out.model,
    provider: out.provider,
    usedImages: out.usedImages,
    reviewedAt: new Date().toISOString(),
  })
  appendHistory({
    id: historyId,
    review,
    projectId: projectId || record.projectId || '',
  })
  return { ok: true, review, record: findHistory(historyId) }
}

const COMPARE_DIMENSIONS = [
  ['promptAdherence', '提示词符合'],
  ['composition', '构图'],
  ['lighting', '光线'],
  ['characterConsistency', '角色一致性'],
  ['artifacts', '画面瑕疵'],
  ['styleMatch', '风格匹配'],
]

const COMPARE_SYSTEM = [
  '你是资深视觉导演，负责对两张候选生成图做 A/B 差异分析。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"summary":"...","winner":"A","dimensions":{"promptAdherence":{"a":0,"b":0,"winner":"A","reason":"..."},"composition":{"a":0,"b":0,"winner":"A","reason":"..."},"lighting":{"a":0,"b":0,"winner":"A","reason":"..."},"characterConsistency":{"a":0,"b":0,"winner":"A","reason":"..."},"artifacts":{"a":0,"b":0,"winner":"A","reason":"..."},"styleMatch":{"a":0,"b":0,"winner":"A","reason":"..."}},"differences":["..."],"recommendations":["..."],"suggestedPrompt":"...","notes":"..."}',
  '',
  '规则：',
  '1. 所有分数为 0–100 整数，分别给 A 和 B；winner 只能是 A / B / tie。',
  '2. 仅比较两张图真实可见的差异：构图、光线、角色一致性、瑕疵、风格与提示词目标贴合度。',
  '3. 如果两张图使用不同提示词或参数，在 differences 中明确说明差异来自提示词、参考图、参数还是模型随机性。',
  '4. 综合 winner 给出更值得保留的一张；如果不是同目标对比，可给 tie 并在 notes 说明。',
  '5. recommendations 给 1–4 条下一步建议；suggestedPrompt 给一版更适合重跑的完整中文提示词（不超过 300 字，优先基于表现更好的 A/B 改进）。',
  '6. 不讨论模型身份、版权或真实人物身份；输出保持精简并确保 JSON 完整闭合。',
].join('\n')

function normalizeWinner(value) {
  const s = String(value || '').trim().toLowerCase()
  if (s === 'a') return 'A'
  if (s === 'b') return 'B'
  return 'tie'
}

export function normalizeComparison(raw, meta = {}) {
  const src = isObj(raw) ? raw : {}
  const dimInput = isObj(src.dimensions) ? src.dimensions : {}
  const dimensions = {}
  let aTotal = 0
  let bTotal = 0
  let aWins = 0
  let bWins = 0
  let count = 0
  for (const [key] of COMPARE_DIMENSIONS) {
    const has = isObj(dimInput[key])
    const d = has ? dimInput[key] : {}
    const a = clampScore(d.a ?? d.A, 0)
    const b = clampScore(d.b ?? d.B, 0)
    const winner = normalizeWinner(d.winner || (a > b ? 'A' : b > a ? 'B' : 'tie'))
    if (has) {
      if (winner === 'A') aWins++
      else if (winner === 'B') bWins++
      aTotal += a
      bTotal += b
      count++
    }
    dimensions[key] = { a, b, winner, reason: clean(d.reason || d.note, 300) }
  }
  let winner = normalizeWinner(src.winner)
  if (!src.winner) {
    if (aWins > bWins) winner = 'A'
    else if (bWins > aWins) winner = 'B'
    else if (count) {
      const aAvg = aTotal / count
      const bAvg = bTotal / count
      winner = aAvg > bAvg ? 'A' : bAvg > aAvg ? 'B' : 'tie'
    }
  }
  return {
    summary: clean(src.summary, 600),
    winner,
    dimensions,
    scoreA: count ? Math.round(aTotal / count) : 0,
    scoreB: count ? Math.round(bTotal / count) : 0,
    differences: cleanList(src.differences, 8, 300),
    recommendations: cleanList(src.recommendations, 8, 300),
    suggestedPrompt: clean(src.suggestedPrompt || src.prompt || '', 2000),
    notes: clean(src.notes, 400),
    ...meta,
  }
}

function buildCompareUserText(a, b, { project, focus }) {
  const lines = [
    '【候选 A】',
    `历史 ID：${a.id}`,
    `提示词：${a.prompt || '（空）'}`,
    `完整提示词：${a.fullPrompt || a.apiPrompt || a.prompt || '（空）'}`,
    `参数：模式 ${a.mode || 'free'} · 画幅 ${a.aspect || '-'} · 分辨率 ${a.resolution || '-'} · 画风 ${a.style || '-'} · 模型 ${a.model || '-'}`,
    '参考图：' + refsText(a).replace(/\n/g, '；'),
    '',
    '【候选 B】',
    `历史 ID：${b.id}`,
    `提示词：${b.prompt || '（空）'}`,
    `完整提示词：${b.fullPrompt || b.apiPrompt || b.prompt || '（空）'}`,
    `参数：模式 ${b.mode || 'free'} · 画幅 ${b.aspect || '-'} · 分辨率 ${b.resolution || '-'} · 画风 ${b.style || '-'} · 模型 ${b.model || '-'}`,
    '参考图：' + refsText(b).replace(/\n/g, '；'),
  ]
  if (project) {
    const block = projectStyleBlock(project)
    if (block) lines.push('', '【项目风格 / 验收基准】', block)
  }
  if (focus) lines.push('', '【额外关注点】', focus)
  lines.push('', '【任务】随附两张图片：第 1 张为候选 A，第 2 张为候选 B。请比较差异并按要求输出严格 JSON。')
  return lines.join('\n')
}

/** A/B 对比两张历史生成结果，输出各维度差异、推荐保留项与重跑建议。不生成新图片。 */
export async function compareHistoryImages(ctx, input = {}) {
  const a = isObj(input) ? input : {}
  const aId = clean(a.aId || a.historyA || a.idA, 120)
  const bId = clean(a.bId || a.historyB || a.idB, 120)
  if (!aId || !bId) throw Object.assign(new Error('A/B 对比需要 aId 与 bId'), { status: 400 })
  if (aId === bId) throw Object.assign(new Error('A 和 B 不能是同一条历史记录'), { status: 400 })
  const recA = findHistory(aId)
  const recB = findHistory(bId)
  if (!recA) throw Object.assign(new Error('A 历史记录不存在'), { status: 404 })
  if (!recB) throw Object.assign(new Error('B 历史记录不存在'), { status: 404 })
  for (const [label, rec] of [['A', recA], ['B', recB]]) {
    if (rec.status && rec.status !== 'done') throw Object.assign(new Error(`${label} 结果尚未成功生成，无法对比`), { status: 400 })
    const rel = Array.isArray(rec.files) ? rec.files[0] : ''
    const abs = rel ? outputAbs(rel) : null
    if (!abs || !existsSync(abs)) throw Object.assign(new Error(`${label} 没有可分析的图片`), { status: 404 })
  }
  const relA = recA.files[0]
  const relB = recB.files[0]
  const images = [
    imageFromBuffer(readFileSync(outputAbs(relA)), 'compare-a-' + aId),
    imageFromBuffer(readFileSync(outputAbs(relB)), 'compare-b-' + bId),
  ]
  const projectId = clean(a.projectId || recA.projectId || recB.projectId, 120)
  const project = projectId ? getProject(projectId) : null
  const focus = clean(a.focus, 500)
  const out = await runVisionJson(ctx, {
    system: COMPARE_SYSTEM,
    userText: buildCompareUserText(recA, recB, { project, focus }),
    images,
    maxTokens: 4000,
    label: 'A/B 差异分析',
  })
  const comparison = normalizeComparison(out.data, {
    aId,
    bId,
    aPrompt: recA.prompt || '',
    bPrompt: recB.prompt || '',
    model: out.model,
    provider: out.provider,
    usedImages: out.usedImages,
    analyzedAt: new Date().toISOString(),
  })
  return { ok: true, comparison }
}

export function comparisonSummaryText(comparison) {
  if (!comparison || typeof comparison !== 'object') return ''
  const lines = [
    `A/B 对比：推荐保留 ${comparison.winner === 'A' ? 'A' : comparison.winner === 'B' ? 'B' : '两者均可'}（A ${comparison.scoreA ?? '-'} 分 / B ${comparison.scoreB ?? '-'} 分）`,
  ]
  if (comparison.summary) lines.push(comparison.summary)
  for (const [key, label] of COMPARE_DIMENSIONS) {
    const d = comparison.dimensions && comparison.dimensions[key]
    if (!d) continue
    lines.push(`- ${label}：A ${d.a} / B ${d.b}，胜出 ${d.winner === 'tie' ? '持平' : d.winner}${d.reason ? '（' + d.reason + '）' : ''}`)
  }
  if (Array.isArray(comparison.differences) && comparison.differences.length) lines.push('关键差异：\n' + comparison.differences.map((x, i) => `${i + 1}. ${x}`).join('\n'))
  if (Array.isArray(comparison.recommendations) && comparison.recommendations.length) lines.push('建议：\n' + comparison.recommendations.map((x, i) => `${i + 1}. ${x}`).join('\n'))
  if (comparison.suggestedPrompt) lines.push('建议提示词：\n' + comparison.suggestedPrompt)
  if (comparison.notes) lines.push('说明：' + comparison.notes)
  return lines.join('\n')
}

export function reviewSummaryText(review) {
  if (!review || typeof review !== 'object') return ''
  const scores = review.scores && typeof review.scores === 'object' ? review.scores : {}
  const lines = [
    `综合评分：${Number(review.overall) || 0} / 100`,
    `分项：画面符合 ${scores.promptAdherence ?? '-'} · 构图 ${scores.composition ?? '-'} · 光线 ${scores.lighting ?? '-'} · 结构 ${scores.anatomy ?? '-'} · 瑕疵 ${scores.artifacts ?? '-'} · 角色一致 ${scores.characterConsistency ?? '-'} · 风格 ${scores.styleMatch ?? '-'}`,
  ]
  if (Array.isArray(review.issues) && review.issues.length) lines.push('问题：\n' + review.issues.map((x, i) => `${i + 1}. ${x}`).join('\n'))
  if (Array.isArray(review.suggestions) && review.suggestions.length) lines.push('建议：\n' + review.suggestions.map((x, i) => `${i + 1}. ${x}`).join('\n'))
  if (review.suggestedPrompt) lines.push('建议提示词：\n' + review.suggestedPrompt)
  if (review.notes) lines.push('评语：' + review.notes)
  return lines.join('\n')
}

export const __test = {
  REVIEW_SYSTEM,
  normalizeReview,
  buildReviewUserText,
  COMPARE_SYSTEM,
  normalizeComparison,
  buildCompareUserText,
}
