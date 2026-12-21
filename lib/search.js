/**
 * 历史 / 素材 / 角色 / 角色版本 / 分镜镜头的统一自然语言检索。
 *
 * 第一阶段不依赖 embedding：解析中文/英文关键词、类别、画风、模式、时间范围、
 * 收藏 / 未使用 / 状态等意图，再用分词 + 字段匹配打分。结果带有可复用 payload，
 * 供 GUI 一键复用参数 / 带入槽位 / 选用角色 / 设为角色基准 / 应用镜头。
 */
import { getWorkbenchContext } from './context.js'
import { exportHistoryRecords } from './history.js'
import { CATEGORIES, CATEGORY_LABEL, scanAll } from './library.js'
import { listProjects } from './projects.js'
import { MODE_DEFS, STYLE_PRESETS } from './prompt.js'
import { getRole, getRoleVersion, listRoles } from './roles.js'

export const SEARCH_TYPES = ['history', 'assets', 'roles', 'roleVersions', 'shots']
export const SEARCH_GROUP_LABELS = {
  history: '生成历史',
  assets: '本地素材',
  roles: '角色',
  roleVersions: '角色版本',
  shots: '分镜镜头',
}

const CATEGORY_ALIASES = [
  ['outfits', /服装|服饰|衣服|穿搭|套装|outfit/i],
  ['hairs', /发型|头发|发色|hair/i],
  ['poses', /姿势|动作|pose/i],
  ['scenes', /场景|背景|scene/i],
  ['props', /道具|物件|配饰|prop/i],
  ['characters', /人物素材|人物库|character/i],
]

const STYLE_ALIASES = {
  photo: ['写实', '人像', '摄影', '真实'],
  film: ['胶片', '电影', '电影感', '剧照', 'film'],
  documentary: ['纪实', '抓拍', '颗粒', 'documentary'],
  studio: ['棚拍', '杂志', 'studio'],
  anime: ['动漫', '二次元', '插画', 'anime'],
  webtoon: ['韩漫', '网漫', 'webtoon'],
  watercolor: ['水彩', '手绘', 'watercolor'],
  oil: ['油画', '厚涂', 'oil'],
  guofeng: ['国风', '工笔', '古风', 'guofeng'],
  pixel: ['像素', 'pixel'],
  '2.5d': ['2.5d', '立绘', '游戏立绘'],
  '3d': ['3d', '盲盒', '黏土', '手办'],
  cyber: ['赛博', '朋克', '霓虹', 'cyber'],
  dark: ['暗黑', '奇幻', 'dark'],
  y2k: ['y2k', '千禧', '复古'],
  sheet: ['设定图', '三视图', '白底', 'sheet'],
}

const MODE_ALIASES = {
  free: ['自由创作', '自由', '文生图', 'free'],
  edit: ['局部修改', '修改', '编辑', 'edit'],
  wardrobe: ['换装', '换衣服', 'wardrobe'],
  character: ['角色出演', '角色生成', 'character'],
  pose: ['姿势复刻', '复刻姿势', 'pose'],
  sheet: ['设定图', '三视图', 'sheet'],
  style: ['风格重绘', '重绘', 'style'],
}

const REMOVE_PHRASES = [
  '帮我找一下', '帮我找', '帮我', '找一下', '找找', '查找', '搜索', '查一下', '看看', '看一下',
  '有哪些', '哪个', '什么', '怎么', '那张', '这个', '那个', '这组', '那组', '上次', '上回', '最近',
  '之前', '以前', '目前', '现在', '还没用过', '没用过', '没有用过', '未用过', '没使用', '未使用',
  '用过', '可以使用', '能用', '给我', '一组', '一个', '版本', '最稳定', '稳定', '一致性',
  '角色', '项目', '镜头', '分镜', '历史', '生成记录', '图片', '照片', '素材', '风格', '参数',
  '服装', '服饰', '衣服', '发型', '头发', '姿势', '场景', '道具', '人物',
]

const STOP_BIGRAM_RE = /^[的了吗呢吧啊呀哦和与及或是在有我你他她它这那哪个些张组]+$/

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function clip(s, max = 60) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}
function roundScore(n) { return Math.round((Number(n) || 0) * 100) / 100 }

function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}
function addDays(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}
function startOfWeek(date) {
  const d = startOfDay(date)
  const day = d.getDay() || 7
  d.setDate(d.getDate() - (day - 1))
  return d
}

function parseTimeRange(lower, now) {
  const base = now instanceof Date ? now : new Date()
  const today = startOfDay(base)
  let since = null
  let until = null
  let label = ''
  if (/今天|今日/.test(lower)) { since = today; until = addDays(today, 1); label = '今天' }
  else if (/昨天|昨日/.test(lower)) { since = addDays(today, -1); until = today; label = '昨天' }
  else if (/前天/.test(lower)) { since = addDays(today, -2); until = addDays(today, -1); label = '前天' }
  else if (/本周|这周|本周内/.test(lower)) { since = startOfWeek(base); until = addDays(startOfWeek(base), 7); label = '本周' }
  else if (/上周/.test(lower)) { until = startOfWeek(base); since = addDays(until, -7); label = '上周' }
  else if (/本月|这个月/.test(lower)) { since = new Date(base.getFullYear(), base.getMonth(), 1); until = new Date(base.getFullYear(), base.getMonth() + 1, 1); label = '本月' }
  else if (/上月|上个月/.test(lower)) { since = new Date(base.getFullYear(), base.getMonth() - 1, 1); until = new Date(base.getFullYear(), base.getMonth(), 1); label = '上月' }
  else {
    const m = /(?:最近|过去|近)\s*(\d{1,3})\s*(?:天|日)/.exec(lower)
    if (m) {
      const days = Math.max(1, Math.min(365, Number(m[1]) || 1))
      since = addDays(base, -days)
      until = addDays(base, 1)
      label = `最近 ${days} 天`
    }
  }
  return {
    since: since ? since.toISOString() : '',
    until: until ? until.toISOString() : '',
    label,
  }
}

function inTimeRange(dateStr, time) {
  if (!time || (!time.since && !time.until)) return true
  const t = Date.parse(dateStr || '')
  if (!Number.isFinite(t)) return false
  if (time.since && t < Date.parse(time.since)) return false
  if (time.until && t >= Date.parse(time.until)) return false
  return true
}

function detectStyle(lower) {
  for (const [value, aliases] of Object.entries(STYLE_ALIASES)) {
    if (aliases.some((a) => lower.includes(a.toLowerCase()))) return value
  }
  return ''
}
function detectMode(lower) {
  for (const [value, aliases] of Object.entries(MODE_ALIASES)) {
    if (aliases.some((a) => lower.includes(a.toLowerCase()))) return value
  }
  return ''
}
function detectCategory(lower) {
  for (const [value, re] of CATEGORY_ALIASES) {
    if (re.test(lower)) return value
  }
  return ''
}
function detectStatus(lower) {
  if (/失败|报错|failed/.test(lower)) return 'failed'
  if (/取消|cancel/.test(lower)) return 'cancelled'
  if (/进行中|运行中|running/.test(lower)) return 'running'
  if (/已完成|完成|成功|done/.test(lower)) return 'done'
  return ''
}

function tokenize(query) {
  let text = String(query || '').toLowerCase()
  for (const phrase of REMOVE_PHRASES) text = text.split(phrase).join(' ')
  const tokens = new Set()
  for (const m of text.matchAll(/[a-z0-9]+(?:\.[0-9]+)?/g)) {
    if (m[0].length >= 2) tokens.add(m[0])
  }
  for (const m of text.matchAll(/[\u4e00-\u9fff]+/g)) {
    const run = m[0]
    if (run.length === 1) {
      if (!STOP_BIGRAM_RE.test(run)) tokens.add(run)
      continue
    }
    if (run.length === 2) {
      if (!STOP_BIGRAM_RE.test(run)) tokens.add(run)
      continue
    }
    for (let i = 0; i < run.length - 1; i++) {
      const bg = run.slice(i, i + 2)
      if (!STOP_BIGRAM_RE.test(bg)) tokens.add(bg)
    }
  }
  return [...tokens]
}

function styleText(style) {
  if (!style) return ''
  const preset = STYLE_PRESETS.find((s) => s.value === style)
  return [style, preset && preset.label, preset && preset.prompt, ...(STYLE_ALIASES[style] || [])].filter(Boolean).join(' ')
}
function modeText(mode) {
  const def = MODE_DEFS[mode]
  return [mode, def && def.label, def && def.goal, ...(MODE_ALIASES[mode] || [])].filter(Boolean).join(' ')
}
function categoryText(category) {
  return [category, CATEGORY_LABEL[category] || '', ...CATEGORY_ALIASES.filter(([c]) => c === category).flatMap(([, re]) => re.source.split('|'))].join(' ')
}

function scoreHay(hay, tokens, phrase, base = 0) {
  const text = String(hay || '').toLowerCase()
  let score = base
  const matched = []
  if (phrase && phrase.length >= 2 && text.includes(phrase)) score += 12
  for (const token of tokens) {
    if (!token) continue
    if (text.includes(token)) {
      score += 2 + Math.min(4, token.length / 2)
      matched.push(token)
    }
  }
  return { score: roundScore(score), matched }
}

function sanitizeHistoryRecord(record) {
  if (!record || typeof record !== 'object') return null
  return {
    id: record.id || '',
    status: record.status || '',
    kind: record.kind || '',
    mode: record.mode || '',
    prompt: record.prompt || '',
    requirement: record.requirement || '',
    fullPrompt: record.fullPrompt || '',
    apiPrompt: record.apiPrompt || '',
    style: record.style || '',
    aspect: record.aspect || '',
    resolution: record.resolution || '',
    outputFormat: record.outputFormat || '',
    background: record.background || '',
    model: record.model || '',
    projectId: record.projectId || '',
    sessionId: record.sessionId || '',
    favorite: record.favorite === true,
    files: Array.isArray(record.files) ? record.files.slice(0, 8) : [],
    refs: Array.isArray(record.refs) ? record.refs.slice(0, 12) : [],
    requestRefs: Array.isArray(record.requestRefs) ? record.requestRefs.slice(0, 12) : [],
    review: record.review || null,
    error: record.error || '',
    cost: record.cost,
    currency: record.costCurrency || record.currency || '',
    createdAt: record.createdAt || '',
    updatedAt: record.updatedAt || '',
  }
}

function historyHay(record) {
  const refText = Array.isArray(record.refs)
    ? record.refs.map((r) => [r && r.roleName, r && r.label, r && r.roleVersion, r && r.description].filter(Boolean).join(' ')).join(' ')
    : ''
  const review = record.review && typeof record.review === 'object'
    ? [record.review.summary, record.review.suggestedPrompt, ...(Array.isArray(record.review.problems) ? record.review.problems : [])].join(' ')
    : ''
  return [
    record.id, record.prompt, record.requirement, record.fullPrompt, record.apiPrompt,
    record.model, modeText(record.mode), styleText(record.style), record.aspect, record.resolution,
    refText, review,
  ].filter(Boolean).join(' ').toLowerCase()
}

function assetHay(entry) {
  return [
    entry.id, entry.name, ...(entry.aliases || []), ...(entry.tags || []),
    entry.description, entry.defaultOutfit, entry.traits, entry.assetType, entry.persona,
    categoryText(entry.category), ...(entry.pieces || []).map((p) => p && p.name),
  ].filter(Boolean).join(' ').toLowerCase()
}

function roleHay(role) {
  return [
    role.id, role.name, role.aliases, role.tags, role.status, role.appearance, role.face, role.hair,
    role.eyes, role.body, role.signature, role.defaultOutfit, role.persona,
    ...(role.refs || []).map((r) => [r.label, r.refRole].filter(Boolean).join(' ')),
  ].filter(Boolean).join(' ').toLowerCase()
}

function versionHay(role, version, snapshot) {
  const c = snapshot && snapshot.consistency ? snapshot.consistency : null
  return [
    role.name, role.aliases, role.tags, version.version, version.note,
    snapshot && snapshot.name, snapshot && snapshot.appearance, snapshot && snapshot.face,
    snapshot && snapshot.hair, snapshot && snapshot.defaultOutfit,
    c && c.status, c && c.note,
    ...((c && Array.isArray(c.results)) ? c.results.map((r) => [r.note, ...(r.problems || [])].join(' ')) : []),
  ].filter(Boolean).join(' ').toLowerCase()
}

function shotHay(project, shot) {
  return [
    project.name, project.brief, project.styleKeywords, shot.title, shot.description, shot.prompt,
    shot.style, styleText(shot.style), modeText(shot.mode), shot.requirement, shot.note, shot.status,
  ].filter(Boolean).join(' ').toLowerCase()
}

function parseQuery(query, options = {}) {
  const raw = String(query || '').trim()
  const lower = raw.toLowerCase()
  const context = options.sessionId ? getWorkbenchContext(options.sessionId) : null
  const time = parseTimeRange(lower, options.now)
  const category = detectCategory(lower)
  const style = detectStyle(lower)
  const mode = detectMode(lower)
  const status = detectStatus(lower)
  const favorite = /收藏|喜欢|favorite/i.test(lower)
  const unused = /没用过|没有用过|没用|未用过|没使用|未使用|还没用|还没使用/i.test(lower)
  const stable = /最稳定|稳定|一致性|consistency/i.test(lower)
  const versionIntent = /版本|history|version/i.test(lower) && !/历史/.test(lower)
  const roleIntent = /角色|人物|脸|长相/.test(lower) && !category
  const shotIntent = /镜头|分镜|shot/i.test(lower)
  const historyIntent = /历史|生成记录|上次|上回|那张|之前|以前|参数|提示词|模型/.test(lower)
  const assetIntent = /素材|服装|服饰|衣服|发型|头发|姿势|场景|道具/.test(lower) || unused || !!category
  const explicitTypes = Array.isArray(options.types) && options.types.length
    ? options.types.filter((t) => SEARCH_TYPES.includes(t))
    : []
  let inferredTypes = []
  if (!explicitTypes.length) {
    if (unused || category) inferredTypes = ['assets']
    else if (stable || versionIntent) inferredTypes = ['roleVersions', ...(roleIntent ? ['roles'] : [])]
    else if (shotIntent) inferredTypes = ['shots']
    else if (time.since || time.until || style || mode || historyIntent) inferredTypes = ['history']
    else if (roleIntent) inferredTypes = ['roles']
    else if (assetIntent) inferredTypes = ['assets']
  }
  const types = explicitTypes.length ? explicitTypes : (inferredTypes.length ? [...new Set(inferredTypes)] : SEARCH_TYPES.slice())
  const phrase = raw.replace(/\s+/g, ' ').trim().toLowerCase()
  const tokens = tokenize(raw)
  const selectedRoleId = context && Array.isArray(context.selectedRoleIds) && context.selectedRoleIds.length
    ? String(context.selectedRoleIds[0])
    : (context && context.selectedRole && context.selectedRole.id ? String(context.selectedRole.id) : '')
  const hasIntent = tokens.length > 0 || !!category || !!style || !!mode || !!status || favorite || unused || stable
    || versionIntent || roleIntent || shotIntent || historyIntent || assetIntent
    || !!time.since || !!time.until || explicitTypes.length > 0
  return {
    query: raw,
    lower,
    tokens,
    phrase,
    types,
    explicitTypes,
    hasIntent,
    selectedRoleId,
    contextProjectId: context && context.projectId ? String(context.projectId) : '',
    filters: {
      category, style, mode, status, favorite, unused, stable,
      versionIntent, roleIntent, shotIntent, historyIntent, assetIntent,
      time,
      projectId: typeof options.projectId === 'string' && options.projectId
        ? options.projectId
        : (/当前项目|这个项目/.test(lower) && context ? String(context.projectId || '') : ''),
    },
  }
}

function historyDetail(record) {
  const def = MODE_DEFS[record.mode]
  const stylePreset = STYLE_PRESETS.find((s) => s.value === record.style)
  const statusLabel = { done: '完成', failed: '失败', cancelled: '已取消', running: '生成中' }[record.status] || record.status || ''
  const prompt = record.prompt || record.fullPrompt || record.apiPrompt || record.id
  return {
    title: clip(prompt, 64),
    subtitle: [record.model, def && def.label, stylePreset && stylePreset.label, record.aspect, record.resolution].filter(Boolean).join(' · '),
    date: record.createdAt || record.updatedAt || '',
    tags: [statusLabel, record.favorite ? '收藏' : '', record.projectId ? '项目' : ''].filter(Boolean),
    cover: { kind: 'history', id: record.id, index: 0 },
  }
}

function assetDetail(entry) {
  return {
    title: entry.name,
    subtitle: [CATEGORY_LABEL[entry.category] || entry.category, entry.tags && entry.tags.length ? entry.tags.slice(0, 4).join(' / ') : '', entry.usageCount ? `使用 ${entry.usageCount} 次` : '未使用'].filter(Boolean).join(' · '),
    date: entry.updatedAt || entry.createdAt || '',
    tags: [entry.favorite ? '收藏' : '', entry.assetType || ''].filter(Boolean),
    cover: { kind: 'asset', category: entry.category, id: entry.id, file: entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '' },
  }
}

function roleDetail(role) {
  const primary = (role.refs || []).find((r) => r.primary) || (role.refs || [])[0] || null
  return {
    title: role.name,
    subtitle: [role.status, role.tags, (role.refs || []).length ? `${role.refs.length} 张参考图` : '无参考图'].filter(Boolean).join(' · '),
    date: role.updatedAt || role.createdAt || '',
    tags: [role.favorite ? '收藏' : '', role.defaultOutfit ? `默认服饰：${role.defaultOutfit}` : ''].filter(Boolean),
    cover: primary ? { kind: 'role', roleId: role.id, refId: primary.id } : { kind: 'none' },
  }
}

function versionDetail(role, version, consistency, primaryRef) {
  const score = consistency && Number.isFinite(Number(consistency.score)) ? Number(consistency.score) : null
  const statusLabel = consistency && consistency.status === 'passed' ? '通过' : consistency && consistency.status === 'failed' ? '未通过' : '未测试'
  return {
    title: `${role.name} · ${version.version}${score !== null && score > 0 ? ` · 一致性 ${score}` : ''}`,
    subtitle: [version.note || '版本快照', statusLabel, version.time ? version.time.slice(0, 10) : ''].filter(Boolean).join(' · '),
    date: version.time || role.updatedAt || '',
    tags: [version.version, consistency && consistency.status === 'passed' ? '最稳定候选' : ''].filter(Boolean),
    cover: primaryRef ? { kind: 'role', roleId: role.id, refId: primaryRef.id } : { kind: 'none' },
  }
}

function shotDetail(project, shot) {
  const def = MODE_DEFS[shot.mode]
  return {
    title: shot.title || clip(shot.prompt || shot.description, 48),
    subtitle: [project.name, def && def.label, shot.style, shot.aspect, shot.status].filter(Boolean).join(' · '),
    date: shot.updatedAt || shot.createdAt || '',
    tags: [shot.status || 'planned', shot.historyId ? '已有结果' : '未生成'].filter(Boolean),
    cover: shot.historyId ? { kind: 'history', id: shot.historyId, index: 0 } : { kind: 'none' },
  }
}

function itemBase(group, type, id, detail, scoreInfo, extra = {}) {
  return {
    type,
    group,
    id,
    ...detail,
    score: scoreInfo.score,
    matched: scoreInfo.matched,
    ...extra,
  }
}

function collectHistory(parsed, options) {
  const f = parsed.filters
  const hasStructuredFilter = Boolean(f.status || f.favorite || f.style || f.mode || f.time.since || f.time.until)
  const out = []
  for (const record of exportHistoryRecords()) {
    if (f.status && record.status !== f.status) continue
    if (f.favorite && record.favorite !== true) continue
    if (f.style && record.style !== f.style) continue
    if (f.mode && record.mode !== f.mode) continue
    if (!inTimeRange(record.createdAt || record.updatedAt, f.time)) continue
    const sc = scoreHay(historyHay(record), parsed.tokens, parsed.phrase)
    if (!sc.score && !hasStructuredFilter && parsed.tokens.length) continue
    const detail = historyDetail(record)
    out.push(itemBase('history', 'history', record.id, detail, sc, {
      payload: { record: sanitizeHistoryRecord(record) },
      reuse: {
        historyId: record.id,
        prompt: record.prompt || '',
        mode: record.mode || 'free',
        style: record.style || '',
        aspect: record.aspect || '',
        resolution: record.resolution || '',
        refCount: Array.isArray(record.refs) ? record.refs.length : 0,
      },
    }))
  }
  out.sort((a, b) => (b.score - a.score) || String(b.date).localeCompare(String(a.date)))
  return out
}

function collectAssets(parsed) {
  const f = parsed.filters
  const out = []
  const lib = scanAll()
  for (const category of CATEGORIES) {
    if (f.category && category !== f.category) continue
    for (const entry of lib[category] || []) {
      if (f.favorite && entry.favorite !== true) continue
      if (f.unused && (Number(entry.usageCount) || 0) > 0) continue
      if (!inTimeRange(entry.updatedAt || entry.createdAt, f.time)) continue
      const sc = scoreHay(assetHay(entry), parsed.tokens, parsed.phrase)
      if (!sc.score && !f.unused && !f.category && !f.favorite && parsed.tokens.length) continue
      const detail = assetDetail(entry)
      const payload = {
        category: entry.category,
        id: entry.id,
        name: entry.name,
        description: entry.description || '',
        tags: entry.tags || [],
        aliases: entry.aliases || [],
        cover: entry.cover || '',
        images: (entry.images || []).map((i) => ({ file: i.file, size: i.size })),
        usageCount: Number(entry.usageCount) || 0,
        favorite: entry.favorite === true,
        assetType: entry.assetType || '',
      }
      out.push(itemBase('assets', 'asset', `${entry.category}:${entry.id}`, detail, sc, {
        payload: { entry: payload },
        reuse: { category: entry.category, id: entry.id, name: entry.name },
      }))
    }
  }
  out.sort((a, b) => (b.score - a.score) || String(b.date).localeCompare(String(a.date)))
  return out
}

function collectRoles(parsed) {
  const f = parsed.filters
  const out = []
  const selectedOnly = !!(parsed.selectedRoleId && /这个角色|当前角色|该角色/.test(parsed.lower))
  for (const role of listRoles()) {
    if (selectedOnly && role.id !== parsed.selectedRoleId) continue
    if (f.favorite && role.favorite !== true) continue
    if (f.status && !['done', 'failed', 'cancelled', 'running'].includes(f.status) && role.status !== f.status) continue
    if (!inTimeRange(role.updatedAt || role.createdAt, f.time)) continue
    const sc = scoreHay(roleHay(role), parsed.tokens, parsed.phrase)
    const selected = f.roleIntent && parsed.selectedRoleId && role.id === parsed.selectedRoleId
    if (!sc.score && !selected && !f.favorite && parsed.tokens.length) continue
    if (!sc.score && !selected && !f.favorite && !selectedOnly && !parsed.tokens.length && !f.roleIntent) continue
    const detail = roleDetail(role)
    out.push(itemBase('roles', 'role', role.id, detail, sc, {
      payload: { role },
      reuse: { roleId: role.id, name: role.name, primaryRefId: ((role.refs || []).find((r) => r.primary) || (role.refs || [])[0] || {}).id || '' },
    }))
  }
  out.sort((a, b) => (b.score - a.score) || String(b.date).localeCompare(String(a.date)))
  return out
}

function collectRoleVersions(parsed) {
  const f = parsed.filters
  const out = []
  const roles = listRoles()
  let targetRoles = []
  if (parsed.selectedRoleId && (/这个角色|当前角色|该角色/.test(parsed.lower) || (f.stable && !parsed.tokens.length))) {
    const role = getRole(parsed.selectedRoleId)
    if (role) targetRoles = [role]
  }
  if (!targetRoles.length) {
    const scored = roles.map((role) => ({ role, sc: scoreHay(roleHay(role), parsed.tokens, parsed.phrase) }))
      .filter((x) => x.sc.score > 0)
      .sort((a, b) => b.sc.score - a.sc.score)
    targetRoles = scored.slice(0, f.stable || f.versionIntent ? 6 : 3).map((x) => x.role)
  }
  if (!targetRoles.length && (f.stable || f.versionIntent) && parsed.selectedRoleId) {
    const role = getRole(parsed.selectedRoleId)
    if (role) targetRoles = [role]
  }
  // 全局范围（没有会话上下文）时按全部角色返回版本，避免「这个角色…」这类说法直接没有结果。
  if (!targetRoles.length && (f.stable || f.versionIntent) && !parsed.selectedRoleId) {
    targetRoles = roles.slice()
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
      .slice(0, 6)
  }
  for (const role of targetRoles) {
    const versions = (role.versions || []).slice().reverse()
    const latestVersion = versions[0] ? versions[0].version : ''
    for (const version of versions.slice(0, 40)) {
      let snapshot
      try { snapshot = getRoleVersion(role.id, version.version) } catch { continue }
      let consistency = snapshot.consistency || null
      if (role.consistency && (role.consistency.version === version.version || (!role.consistency.version && version.version === latestVersion))) {
        consistency = role.consistency
      }
      const sc = scoreHay(versionHay(role, version, snapshot), parsed.tokens, parsed.phrase)
      if (!sc.score && !f.stable && !f.versionIntent && parsed.tokens.length) continue
      const primary = (snapshot.refs || []).find((r) => r.primary) || (snapshot.refs || []).find((r) => r.id === (snapshot.baseline && snapshot.baseline.refId)) || (snapshot.refs || [])[0] || null
      const detail = versionDetail(role, version, consistency, primary)
      const scoreValue = consistency && Number.isFinite(Number(consistency.score)) ? Number(consistency.score) : -1
      out.push(itemBase('roleVersions', 'roleVersion', `${role.id}@${version.version}`, detail, sc, {
        payload: {
          roleId: role.id,
          roleName: role.name,
          version: version.version,
          refId: primary ? primary.id : '',
          consistency: consistency ? { status: consistency.status, score: consistency.score, note: consistency.note, updatedAt: consistency.updatedAt } : null,
          snapshot: {
            id: snapshot.id, name: snapshot.name, appearance: snapshot.appearance, face: snapshot.face,
            hair: snapshot.hair, defaultOutfit: snapshot.defaultOutfit,
            refs: (snapshot.refs || []).map((r) => ({ id: r.id, label: r.label, refRole: r.refRole, primary: r.primary === true })),
            consistency: snapshot.consistency || null,
          },
        },
        reuse: { roleId: role.id, version: version.version, refId: primary ? primary.id : '' },
        _stableScore: f.stable ? scoreValue : -1,
        _versionNumber: Number(String(version.version).replace(/^v/, '')) || 0,
      }))
    }
  }
  if (f.stable) {
    out.sort((a, b) => (b._stableScore - a._stableScore) || (b._versionNumber - a._versionNumber))
  } else {
    out.sort((a, b) => (b.score - a.score) || (b._versionNumber - a._versionNumber))
  }
  return out.map((item) => {
    const { _stableScore, _versionNumber, ...rest } = item
    return rest
  })
}

function collectShots(parsed) {
  const f = parsed.filters
  const out = []
  for (const project of listProjects()) {
    if (f.projectId && project.id !== f.projectId) continue
    for (const shot of project.shots || []) {
      if (!inTimeRange(shot.updatedAt || shot.createdAt, f.time)) continue
      const sc = scoreHay(shotHay(project, shot), parsed.tokens, parsed.phrase)
      if (!sc.score && !f.projectId && !f.shotIntent && parsed.tokens.length) continue
      const detail = shotDetail(project, shot)
      out.push(itemBase('shots', 'shot', `${project.id}:${shot.id}`, detail, sc, {
        payload: { project: { id: project.id, name: project.name }, shot: { ...shot } },
        reuse: { projectId: project.id, shotId: shot.id },
      }))
    }
  }
  out.sort((a, b) => (b.score - a.score) || String(b.date).localeCompare(String(a.date)))
  return out
}

/** 主入口：统一检索。 */
export function searchWorkbench(options = {}) {
  const opts = isObj(options) ? options : {}
  const query = String(opts.query || '').trim().slice(0, 300)
  const limit = Math.max(1, Math.min(30, Math.round(Number(opts.limit) || 8)))
  const parsed = parseQuery(query, opts)
  const full = { history: [], assets: [], roles: [], roleVersions: [], shots: [] }
  const selected = parsed.types
  if ((!query && !selected.length) || (query && !parsed.hasIntent)) {
    return {
      ok: true,
      query,
      limit,
      parsed: { tokens: parsed.tokens, filters: parsed.filters },
      groups: full,
      totals: countsOf(full),
      shown: countsOf(full),
      flat: [],
      groupLabels: SEARCH_GROUP_LABELS,
    }
  }
  if (selected.includes('history')) full.history = collectHistory(parsed, opts)
  if (selected.includes('assets')) full.assets = collectAssets(parsed)
  if (selected.includes('roles')) full.roles = collectRoles(parsed)
  if (selected.includes('roleVersions')) full.roleVersions = collectRoleVersions(parsed)
  if (selected.includes('shots')) full.shots = collectShots(parsed)
  // totals 是「共 N」（完整命中数），groups 是「显示 M」（受 limit 截断）。
  const totals = countsOf(full)
  const groups = {}
  for (const type of SEARCH_TYPES) groups[type] = (full[type] || []).slice(0, limit)
  const flat = []
  for (const type of SEARCH_TYPES) {
    for (const item of groups[type]) flat.push(item)
  }
  flat.sort((a, b) => (b.score - a.score) || String(b.date).localeCompare(String(a.date)))
  return {
    ok: true,
    query,
    limit,
    parsed: {
      tokens: parsed.tokens,
      types: parsed.types,
      selectedRoleId: parsed.selectedRoleId,
      contextProjectId: parsed.contextProjectId,
      filters: parsed.filters,
    },
    groups,
    totals,
    shown: countsOf(groups),
    flat: flat.slice(0, Math.max(limit * 2, 24)),
    groupLabels: SEARCH_GROUP_LABELS,
  }
}

function countsOf(groups) {
  return Object.fromEntries(SEARCH_TYPES.map((t) => [t, Array.isArray(groups[t]) ? groups[t].length : 0]))
}

/** 供 Agent 工具使用的紧凑文本搜索（仍返回完整 JSON 由调用方格式化）。 */
export function searchSummaryText(result) {
  if (!result || !result.ok) return '搜索失败'
  const total = Object.values(result.totals || {}).reduce((a, b) => a + b, 0)
  if (!total) return `没有找到与「${result.query}」匹配的内容。`
  const lines = [`搜索「${result.query}」共 ${total} 条结果：`]
  for (const type of SEARCH_TYPES) {
    const list = (result.groups && result.groups[type]) || []
    if (!list.length) continue
    const full = Number(result.totals && result.totals[type]) || list.length
    lines.push(`## ${SEARCH_GROUP_LABELS[type]}（显示 ${list.length} / 共 ${full}）`)
    list.slice(0, 8).forEach((item, i) => {
      lines.push(`${i + 1}. ${item.title}${item.subtitle ? ' — ' + item.subtitle : ''}`)
    })
    if (full > list.length) lines.push(`… 还有 ${full - list.length} 条未显示，可缩小关键词或提高 limit 后重试`)
  }
  return lines.join('\n')
}

export const __test = { parseQuery, tokenize, parseTimeRange, styleText, modeText }
