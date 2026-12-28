/**
 * 角色库与生图引擎的联动动作：
 *   - 生成角色三视图（写入历史，并把结果加入角色参考图）
 *   - 运行角色一致性测试（生成 2 张测试图，交给用户评分）
 *
 * 都需要已配置可用的生图 Provider（Seedream 5.5）；调用会计费，由 UI 明确提示。
 */
import { readFileSync } from 'node:fs'

import { planGeneration, promptSummaryOfPlan, publicPlanPreview, runOne, startTaskJob } from './engine.js'
import { outputAbs } from './history.js'
import { mimeOf, sniffImage } from './library.js'
import {
  addRoleRef, averageConsistencyScore, getRole, recordConsistency, roleAssetIdentity, rolePromptIdentity,
} from './roles.js'

// 角色资产按可用最高分辨率输出，并强制使用完整提示词（不走全局压缩上限，避免设定被截断）。
// 上限与设置允许的最大值（2000）一致；基础提示词 + 角色设定 + 多张参考说明在 1000 字内会溢出。
const ROLE_PROMPT_MAX_CHARS = 2000
const ROLE_SETTING_MAX_CHARS = 600
const ROLE_ASSET_SETTING_MAX_CHARS = 360
const ROLE_ASSET_REQUIREMENT = '严格保持角色身份与设定一致；纯色背景、标准展示，不加入场景或动作，不复刻参考图姿势，无文字无水印。'
const ELEMENT_CHANGE_LABELS = {
  face: '脸型/五官',
  hair: '发型/发色',
  eyes: '眼睛',
  body: '体型',
  signature: '标志特征',
  defaultOutfit: '服装',
}
function normalizeElementChanges(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out = {}
  for (const key of Object.keys(ELEMENT_CHANGE_LABELS)) {
    if (typeof value[key] !== 'string') continue
    const cleaned = value[key].replace(/\s+/g, ' ').trim().slice(0, 500)
    if (cleaned) out[key] = cleaned
  }
  return out
}

const NO_ACTION_RULE = '参考图只用于人物外貌、发型与服装特征，不要复刻参考图里的姿势、动作、手势、道具、构图或背景；不要抬手、不要摸脸、不要扶首饰、不要拿道具、不要侧身或做动态姿势。'
const AVATAR_PROMPT = '角色资产·头像：标准角色档案照，单张正面胸像，人物居中，头部端正，双肩水平放松，自然中性表情直视镜头；纯白背景，中性柔光，高清细节；清晰完整展示脸部、发型发色、头饰、颈饰与上装。严格保持参考图人物的脸型、五官、肤色、发型发色和服装完全一致，不改变人物身份。' + NO_ACTION_RULE + '不要分割、不要三视图、不要表情组、无文字无水印。'
const FULL_BODY_PROMPT = '角色资产·全身照：标准角色档案照，单张正面全身站像，人物居中，标准中性站姿，身体直立，双肩放松，双臂自然下垂于身体两侧，双手自然放松，双脚自然站立；完整展示从头到脚的服装、鞋履、配饰与身材比例，纯白背景，中性柔光，高清细节。严格保持参考图人物的脸部、发型发色、肤色以及服装款式、颜色、材质、配饰完全一致，不改变人物身份和服装。' + NO_ACTION_RULE + '不要叉腰、不要行走或动态姿势、不要裁切、不要多视图、无文字无水印。'
const TURNAROUND_PROMPT = '角色资产·人物设定图（转面板）：一张完整设定图，纯白背景，整齐排版；左侧三张全身站姿（正面、侧面、背面），右侧六张头部特写（正面、45°侧脸、正侧、背面、微侧、俯仰）；所有人物保持标准中性站姿、双臂自然下垂，不做动作；全部为同一角色，严格保持脸型五官、发型发色、服装款式颜色材质与配饰完全一致，比例统一，高清细节，不要表情组，无文字无水印。'

// 表情九宫格按行优先固定顺序，避免模型自行改顺序或把某一格换成其他人。
const EXPRESSION_GRID_CUES = [
  { row: 1, col: 1, name: '开心', cue: '轻微微笑，嘴角自然上扬，不咧嘴大笑' },
  { row: 1, col: 2, name: '微笑', cue: '平静微笑，嘴角轻扬' },
  { row: 1, col: 3, name: '生气', cue: '微微皱眉、眼神严肃，不怒目狰狞' },
  { row: 2, col: 1, name: '惊讶', cue: '轻微挑眉睁眼，不张嘴惊叫' },
  { row: 2, col: 2, name: '害羞', cue: '仅脸颊微红、目光略低、嘴角轻抿，保持原性别与长相，不要女性化或做夸张扭捏姿态' },
  { row: 2, col: 3, name: '难过', cue: '眉眼下垂、神情低落，不号啕大哭' },
  { row: 3, col: 1, name: '委屈', cue: '嘴唇微抿、眉眼略带委屈，不哭闹' },
  { row: 3, col: 2, name: '平静', cue: '自然放松、中性表情' },
  { row: 3, col: 3, name: '思考', cue: '目光略偏、神情专注，不做夸张动作' },
]

function roleGenderText(role) {
  if (!role) return ''
  const source = [role.appearance, role.face, role.hair, role.body, role.signature, role.tags, role.aliases]
    .filter(Boolean).join(' ')
  if (!source) return ''
  const explicit = /性别\s*[:：]?\s*(男|女)/.exec(source)
  if (explicit) return explicit[1] === '男' ? '男性' : '女性'
  const male = /男性|男生|男人|男子|男孩|男青年|男士|少年|男童|帅哥|(?:^|[，,。；;、\s])男(?=[，,。；;、\s]|$)/.test(source)
  const female = /女性|女生|女人|女子|女孩|少女|女士|女青年|女童|美女|(?:^|[，,。；;、\s])女(?=[，,。；;、\s]|$)/.test(source)
  if (male && !female) return '男性'
  if (female && !male) return '女性'
  return ''
}

function expressionPromptForRole(role) {
  const gender = roleGenderText(role)
  const identity = gender
    ? `全图九格均为同一名${gender}角色，第2行第2列（害羞）也必须是同一名${gender}，禁止替换为${gender === '男性' ? '女性' : '男性'}、儿童或其他人物；不得通过改变眼型、唇形、脸型或妆容让角色看起来像另一个人或另一性别。`
    : '全图九格均为参考图中的同一个人，第2行第2列（害羞）也必须保持与参考图一致的性别、年龄和长相，禁止替换为其他人物或改变性别；不得通过改变眼型、唇形、脸型或妆容让角色看起来像另一个人或另一性别。'
  const grid = EXPRESSION_GRID_CUES.map((cell) => `第${cell.row}行第${cell.col}列${cell.name}（${cell.cue}）`).join('；')
  return `角色资产·情绪九宫格：3×3 九宫格，纯白背景，同一角色正面胸像，统一服装、发型、光线和尺寸；按从左到右、从上到下固定排列：${grid}。所有表情自然克制、幅度中等偏轻，只改变眉眼、嘴角和面部肌肉的细微变化；不要夸张扭曲、不要表情包式夸张、不要假笑、不要动漫符号化表情、不要咧嘴尖叫或号啕大哭。严格保持参考图人物的脸型、五官、肤色、发型发色、服装和年龄一致；保持参考图的写实程度与画风：真人参考保持真实自然的人像摄影质感，保留自然皮肤纹理和光影，不要过度磨皮、不要塑料感、不要卡通化；动漫参考保持原画风。${identity}只画头像表情，保持正面胸像，双手不入镜，不复刻参考图动作或手势；不要全身、不要三视图、不要服装展示、无文字无水印。`
}

const EXPRESSION_PROMPT = expressionPromptForRole(null)

export const ROLE_IMAGE_KINDS = {
  portrait: {
    label: '头像',
    refRole: '头像',
    fileName: 'avatar.png',
    note: '生成头像',
    prompt: AVATAR_PROMPT,
    mode: 'character',
    aspect: '3:4',
    resolution: '2K',
  },
  fullBody: {
    label: '全身图',
    refRole: '全身',
    fileName: 'full-body.png',
    note: '生成全身图',
    prompt: FULL_BODY_PROMPT,
    mode: 'character',
    aspect: '2:3',
    resolution: '2K',
  },
  expression: {
    label: '表情',
    refRole: '表情',
    fileName: 'expression-sheet.png',
    note: '生成表情',
    prompt: EXPRESSION_PROMPT,
    mode: 'character',
    aspect: '3:4',
    resolution: '2K',
  },
  threeView: {
    label: '转面板',
    refRole: '转面板',
    fileName: 'turnaround.png',
    note: '生成转面板',
    prompt: TURNAROUND_PROMPT,
    mode: 'character',
    aspect: '16:9',
    resolution: '2K',
  },
}

const ROLE_KIND_ALIASES = {
  turnaround: 'threeView',
  avatar: 'portrait',
  expressionSheet: 'expression',
  expressionGroup: 'expression',
  fullbody: 'fullBody',
  'full-body': 'fullBody',
}

function normalizeRoleKind(kind) {
  const key = ROLE_KIND_ALIASES[kind] || kind
  return typeof key === 'string' && Object.hasOwn(ROLE_IMAGE_KINDS, key) ? key : 'threeView'
}

export const CONSISTENCY_PROMPTS = [
  '角色半身肖像，室内自然光，看镜头，表情自然放松',
  '角色全身站在雨夜城市街道上，自然站姿，霓虹灯光，夜景氛围',
]

const SHEET_REF_ROLES = ['三视图', '转面板', '表情']
const SHEET_LABEL_RE = /三视图|转面板|表情组|表情设定|六宫格|九宫格/

function isSheetRef(ref) {
  if (!ref) return false
  if (SHEET_REF_ROLES.includes(ref.refRole)) return true
  return SHEET_LABEL_RE.test(String(ref.label || ''))
}

const REF_NO_POSE = '；不复刻姿势与背景'
const REF_HINT_RULES = [
  { re: /全身/, label: '生成角色全身照（锁定服装与体型）', description: '严格保持服装、配饰与身材比例一致' + REF_NO_POSE },
  { re: /服装/, label: '生成角色服装（锁定服装）', description: '严格保持服装款式、材质与配饰一致' + REF_NO_POSE },
  { re: /头像|脸部|封面|脸|参考图/, label: '生成角色头像（锁定脸型五官发型）', description: '严格保持脸型、发型发色与气质一致' + REF_NO_POSE },
]

function refOriginOf(ref) {
  if (ref && (ref.origin === 'upload' || ref.origin === 'generated')) return ref.origin
  const text = `${ref?.refRole || ''} ${ref?.label || ''}`
  return /生成|头像|全身|服装|三视图|转面板|表情/.test(text) ? 'generated' : 'upload'
}

function refPromptHint(ref) {
  const text = `${ref.refRole || ''} ${ref.label || ''}`
  const origin = refOriginOf(ref)
  if (origin === 'upload') {
    if (/全身/.test(text)) {
      return { label: '基准全身原图（上传）', description: '用户上传的全身基准，优先保持服装与体型' + REF_NO_POSE }
    }
    if (/服装/.test(text)) {
      return { label: '基准服装原图（上传）', description: '用户上传的服装基准，优先保持服装款式与配饰' + REF_NO_POSE }
    }
    if (/头像|脸部|封面|脸|参考图/.test(text)) {
      return { label: '基准原图（上传）', description: '用户上传的角色身份基准原图，优先保持身份与特征，不要当作生成头像' + REF_NO_POSE }
    }
    return { label: '上传参考图（上传）', description: '用户上传的原始参考图，优先保持人物身份与可见特征' + REF_NO_POSE }
  }
  for (const rule of REF_HINT_RULES) {
    if (rule.re.test(text)) return { label: rule.label, description: rule.description }
  }
  return { label: ref.label || ref.refRole || '角色参考', description: '严格保持角色脸型、发型与服装一致' }
}

function refPriority(ref) {
  const text = `${ref.refRole || ''} ${ref.label || ''}`
  if (refOriginOf(ref) === 'upload') {
    if (ref.primary === true) return 5
    if (/全身/.test(text)) return 4
    if (/服装/.test(text)) return 3
    return 4
  }
  if (/头像|脸部|封面/.test(text)) return 3
  if (/全身/.test(text)) return 2
  if (/服装/.test(text)) return 1
  return 0
}

/**
 * 选中要发给 Provider 的角色参考图：主参考优先，头像/全身/服装参考依次排前，最多 limit 张。
 * 转面板 / 表情是「设定图」产物，互相喂给彼此会污染构图（如表情组里混出三视图）；
 * 因此只要存在非设定图参考（头像、全身照、上传的脸部/服装图等），就只使用非设定图参考。
 * 每张参考图附带明确的角色/服装约束说明，让模型知道每张图锁定什么。
 */
function roleRefsForGeneration(role, limit = 3, elementChanges = {}, kind = '') {
  const all = role.refs || []
  const clean = all.filter((ref) => !isSheetRef(ref))
  const pool = clean.length ? clean : all
  const refs = pool.slice()
    .sort((a, b) => (Number(b.primary) - Number(a.primary)) || (refPriority(b) - refPriority(a)))
    .slice(0, limit)
  const changes = elementChanges || {}
  const changeKeys = Object.keys(changes)
  const outfitChanged = !!changes.defaultOutfit
  const featureChanged = ['face', 'hair', 'eyes', 'body', 'signature'].some((key) => !!changes[key])
  return refs.map((ref) => {
    const hint = refPromptHint(ref)
    let description = hint.description
    let label = hint.label
    if (outfitChanged && /服装/.test(description)) {
      description = '保持参考图中人物身份与未修改特征一致；服装以本次修改要求为准'
      label = label.replace('（锁定服装与体型）', '（体型参考）').replace('（锁定服装）', '（服装按本次修改）').replace('（上传）', '（体型参考）')
    } else if (featureChanged && /脸型|发型|五官|身份|特征/.test(description)) {
      description = '保持参考图中未修改的人物特征一致；被修改的特征以本次修改要求为准'
      label = label.replace('（锁定脸型五官发型）', '（未修改特征参考）').replace('（上传）', '（未修改特征参考）')
    } else if (changeKeys.length) {
      description = `${description}；本次修改要求优先于参考图锁定说明`
    }
    if (kind === 'expression') {
      description = `${description}；只参考人物外貌、服装和体型，九格保持同一人物与相同性别`
    }
    return {
      type: 'role',
      roleId: role.id,
      refId: ref.id,
      role: 'character',
      label,
      description,
      // 角色固定设定已写入主提示词，参考图说明只保留“锁定什么”，避免每张参考图重复附带完整设定导致提示词溢出。
      skipRoleIdentity: true,
      name: role.name,
    }
  })
}

function requireRole(roleId) {
  const role = getRole(roleId)
  if (!role) throw Object.assign(new Error(`角色不存在：${String(roleId)}`), { status: 404 })
  return role
}

function requireRoleForGeneration(roleId) {
  const role = requireRole(roleId)
  if (role.status === '已锁定') {
    throw Object.assign(new Error('角色已锁定：请先解锁后再生成新的参考图'), { status: 400 })
  }
  return role
}

function requireRoleWithRefs(roleId) {
  const role = requireRole(roleId)
  if (role.status === '已锁定') {
    throw Object.assign(new Error('角色已锁定：请先解锁后再运行一致性测试'), { status: 400 })
  }
  if (!role.refs || role.refs.length === 0) {
    throw Object.assign(new Error('角色还没有参考图：请先上传至少一张参考图'), { status: 400 })
  }
  return role
}

function promptWithRoleSetting(role, basePrompt, settingLimit = ROLE_SETTING_MAX_CHARS, elementChanges = {}, options = {}) {
  const changes = elementChanges || {}
  const changeKeys = Object.keys(changes)
  // 一次性修改元素时，跳过被修改字段和总览描述，避免旧设定与本次修改冲突。
  const excludeKeys = changeKeys.length ? changeKeys.concat(['appearance']) : []
  const profileOptions = {
    excludeKeys,
    lockOnly: options.lockOnly === true,
    includeAppearance: options.includeAppearance !== false,
  }
  const setting = options.assetProfile === true
    ? roleAssetIdentity(role, settingLimit, profileOptions)
    : rolePromptIdentity(role, settingLimit, profileOptions)
  let out = setting ? `${basePrompt}\n角色固定设定（必须逐项保持，不得改变）：${setting}` : basePrompt
  if (changeKeys.length) {
    const labels = changeKeys.map((key) => ELEMENT_CHANGE_LABELS[key] || key)
    const parts = changeKeys.map((key) => `${ELEMENT_CHANGE_LABELS[key] || key}：${changes[key]}`)
    out += `\n本次修改（仅本次生成，优先执行）：仅修改 ${labels.join('、')}——${parts.join('；')}。其余特征严格保持参考图与角色设定一致，不要改动。`
  }
  return out
}

function rolePlanOptions(role, basePrompt, elementChanges = {}, options = {}) {
  const assetProfile = options.assetProfile === true
  const settingLimit = assetProfile ? ROLE_ASSET_SETTING_MAX_CHARS : ROLE_SETTING_MAX_CHARS
  return {
    prompt: promptWithRoleSetting(role, basePrompt, settingLimit, elementChanges, options),
    // 角色资产不是场景出演：覆盖角色模式的默认要求，避免追加“进入场景与动作”与标准站姿冲突。
    ...(options.requirement !== undefined ? { requirement: options.requirement } : {}),
    compact: false,
    promptMaxChars: ROLE_PROMPT_MAX_CHARS,
    // 角色资产必须干净可用：不带水印、不透明纯背景、PNG 输出
    watermark: false,
    background: 'opaque',
    outputFormat: 'png',
  }
}

function normalizePromptExtra(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 500) : ''
}

function buildRoleImagePlan(roleId, kind = 'threeView', promptExtra = '', elementChanges = {}, presetId = '') {
  const kindKey = normalizeRoleKind(kind)
  const spec = ROLE_IMAGE_KINDS[kindKey]
  const role = requireRoleForGeneration(roleId)
  const changes = normalizeElementChanges(elementChanges)
  const refs = roleRefsForGeneration(role, 3, changes, kindKey)
  const extra = normalizePromptExtra(promptExtra)
  const kindPrompt = kindKey === 'expression' ? expressionPromptForRole(role) : spec.prompt
  const basePrompt = extra ? `${kindPrompt}\n补充要求：${extra}` : kindPrompt
  const plan = planGeneration({
    presetId: typeof presetId === 'string' ? presetId : '',
    mode: refs.length ? spec.mode : 'free',
    ...rolePlanOptions(role, basePrompt, changes, {
      assetProfile: true,
      requirement: ROLE_ASSET_REQUIREMENT,
      lockOnly: refs.length > 0,
    }),
    refs,
    aspect: spec.aspect || '3:4',
    resolution: spec.resolution || '2K',
    count: 1,
  })
  return { role, spec, kind: kindKey, elementChanges: changes, plan }
}

export function previewRoleGeneration(roleId, { kind = 'threeView', promptExtra = '', elementChanges = {}, presetId = '' } = {}) {
  const prep = buildRoleImagePlan(roleId, kind, promptExtra, elementChanges, presetId)
  return {
    prep,
    preview: {
      kind: prep.kind,
      roleId: prep.role.id,
      roleName: prep.role.name,
      label: prep.spec.label,
      elementChanges: prep.elementChanges,
      ...publicPlanPreview(prep.plan),
    },
  }
}

function attachRoleImageRef(role, spec, record) {
  const rel = record.files && record.files[0]
  const abs = rel ? outputAbs(rel) : null
  if (!abs) throw Object.assign(new Error(`${spec.label}已生成，但找不到输出文件`), { status: 500 })
  const buf = readFileSync(abs)
  const ext = sniffImage(buf) || '.png'
  const dataUrl = `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
  // addRoleRef 会在角色还没有参考图时自动设为主参考；这里不再用旧快照判断主参考。
  const updated = addRoleRef(role.id, {
    dataUrl,
    name: spec.fileName,
    label: spec.label,
    refRole: spec.refRole,
    source: 'generate',
    historyId: record.id,
    note: spec.note,
  })
  return { role: updated, historyId: record.id, file: rel }
}

/**
 * 按角色设定生成参考图（可完全没有参考图，用文字参数造图；有参考图时自动带入保持一致性）。
 * kind: portrait（初始参考图）/ threeView（三视图）/ expression（表情组）。
 */
export async function generateRoleImage(roleId, { kind = 'threeView', promptExtra = '', elementChanges = {}, presetId = '', signal } = {}) {
  const prep = buildRoleImagePlan(roleId, kind, promptExtra, elementChanges, presetId)
  const record = await runOne(prep.plan, { signal })
  const attached = attachRoleImageRef(prep.role, prep.spec, record)
  return { ...attached, kind: prep.kind }
}

/** 创建角色参考图后台 job，返回 { jobId, kind, roleId }。 */
export function startRoleGenerationJob(roleId, { kind = 'threeView', promptExtra = '', elementChanges = {}, presetId = '', prepared = null, sessionId = '', toolCall = null, budgetOverride = false } = {}) {
  const prep = prepared || buildRoleImagePlan(roleId, kind, promptExtra, elementChanges, presetId)
  if (prep.role.id !== roleId) throw Object.assign(new Error('角色确认信息与当前角色不匹配，请重新操作'), { status: 409 })
  const jobId = startTaskJob({
    kind: 'role-generate',
    mode: 'role',
    count: 1,
    sessionId,
    toolCall,
    plans: [prep.plan],
    budgetOverride,
    roleId: prep.role.id,
    roleKind: prep.kind,
    stage: `生成${prep.spec.label}`,
    prompt: prep.plan.prompt,
    requirement: prep.plan.requirement,
    fullPrompt: prep.plan.fullPrompt,
    apiPrompt: prep.plan.apiPrompt,
    model: prep.plan.providerCfg?.model || '',
    aspect: prep.plan.aspect,
    resolution: prep.plan.resolution,
    prompts: [promptSummaryOfPlan(prep.plan, 0)],
    presetId: prep.plan.presetId || '',
    presetName: prep.plan.presetName || '',
    task: async ({ signal, onProgress, job, item }) => {
      const record = await runOne(prep.plan, {
        signal, onProgress, sessionId: job.sessionId, kind: job.kind,
        reservationId: item?.reservationId || '',
      })
      const attached = attachRoleImageRef(prep.role, prep.spec, record)
      const summary = { kind: prep.kind, roleId: attached.role.id, historyId: attached.historyId, file: attached.file }
      return {
        historyId: attached.historyId,
        filePath: `/api/image-workbench/file?h=${encodeURIComponent(attached.historyId)}&i=0`,
        result: summary,
        jobResult: summary,
      }
    },
  })
  return { jobId, kind: prep.kind, roleId: prep.role.id }
}

function consistencyPromptList(prompts) {
  return Array.isArray(prompts) && prompts.length
    ? prompts.slice(0, 3).map((p) => String(p).slice(0, 500)).filter(Boolean)
    : CONSISTENCY_PROMPTS
}

function buildRoleConsistencyPreparation(roleId, prompts, merge = false, presetId = '') {
  const role = requireRoleWithRefs(roleId)
  const tests = consistencyPromptList(prompts)
  const refs = roleRefsForGeneration(role, 3)
  const plans = tests.map((prompt) => planGeneration({
    presetId: typeof presetId === 'string' ? presetId : '',
    mode: 'character',
    ...rolePlanOptions(
      role,
      `角色一致性测试：${prompt}。严格保持参考图中同一角色的脸型五官、发型发色、肤色、体型以及服装款式、颜色、材质、配饰完全一致，不改变人物身份；自然光影，高清细节，无文字无水印。`,
    ),
    refs,
    aspect: '3:4',
    resolution: '2K',
    count: 1,
  }))
  const roleVersion = role.versions && role.versions.length
    ? role.versions[role.versions.length - 1].version
    : ''
  return { role, tests, refs, plans, roleVersion, merge: !!merge }
}

export function previewRoleConsistency(roleId, { prompts, merge = false, presetId = '' } = {}) {
  const prep = buildRoleConsistencyPreparation(roleId, prompts, merge, presetId)
  const list = prep.plans.map((plan, i) => ({
    index: i,
    title: `测试场景 ${i + 1}`,
    scene: prep.tests[i],
    ...publicPlanPreview(plan),
  }))
  return {
    prep,
    preview: {
      kind: 'role-consistency',
      roleId: prep.role.id,
      roleName: prep.role.name,
      roleVersion: prep.roleVersion,
      merge: prep.merge,
      mode: 'character',
      provider: prep.plans[0]?.providerId || '',
      presetId: prep.plans[0]?.presetId || '',
      presetName: prep.plans[0]?.presetName || '',
      model: prep.plans[0]?.providerCfg?.model || '',
      aspect: '3:4',
      resolution: '2K',
      count: prep.tests.length,
      prompts: list,
    },
  }
}

/** 创建一致性测试后台 job：每张测试图独立进入并发队列，全部完成后写回角色一致性结果。 */
export function startRoleConsistencyJob(roleId, { prompts, presetId = '', prepared = null, sessionId = '', toolCall = null, budgetOverride = false } = {}) {
  const prep = prepared || buildRoleConsistencyPreparation(roleId, prompts, false, presetId)
  if (prep.role.id !== roleId) throw Object.assign(new Error('角色确认信息与当前角色不匹配，请重新操作'), { status: 409 })
  const role = prep.role
  const tests = prep.tests
  const plans = prep.plans
  const results = new Array(tests.length).fill(null)
  const promptSummaries = plans.map((plan, i) => promptSummaryOfPlan(plan, i))
  const first = plans[0] || null
  const jobId = startTaskJob({
    kind: 'role-consistency',
    mode: 'character',
    count: tests.length,
    sessionId,
    toolCall,
    plans,
    budgetOverride,
    roleId: role.id,
    roleKind: 'consistency',
    stage: '一致性测试准备中',
    prompt: first?.prompt || '',
    requirement: first?.requirement || '',
    fullPrompt: first?.fullPrompt || '',
    apiPrompt: first?.apiPrompt || '',
    model: first?.providerCfg?.model || '',
    aspect: '3:4',
    resolution: '2K',
    prompts: promptSummaries,
    presetId: first?.presetId || '',
    presetName: first?.presetName || '',
    task: async ({ index, signal, onProgress, job, item }) => {
      try {
        const record = await runOne(plans[index], {
          signal, onProgress, sessionId: job.sessionId, kind: job.kind,
          reservationId: item?.reservationId || '',
        })
        results[index] = {
          historyId: record.id, prompt: tests[index], fullPrompt: record.fullPrompt, apiPrompt: record.apiPrompt,
          status: 'done', error: '', score: null, problems: [], note: '',
        }
        return {
          historyId: record.id,
          filePath: `/api/image-workbench/file?h=${encodeURIComponent(record.id)}&i=0`,
        }
      } catch (e) {
        results[index] = {
          historyId: e?.historyId || '',
          prompt: tests[index],
          fullPrompt: plans[index].fullPrompt,
          apiPrompt: plans[index].apiPrompt,
          status: 'failed',
          error: String(e?.message || e),
          score: null, problems: [], note: '',
        }
        throw e
      }
    },
    finalize: async (job) => {
      const usable = results.filter(Boolean)
      const okCount = usable.filter((r) => r.status === 'done' && r.historyId).length
      if (okCount === 0) {
        const err = new Error(usable.find((r) => r.error)?.error || '一致性测试生成失败')
        err.status = 502
        throw err
      }
      const currentRole = getRole(role.id) || role
      const existing = prep.merge && currentRole.consistency && Array.isArray(currentRole.consistency.results)
        ? currentRole.consistency.results.slice()
        : []
      const merged = existing.slice()
      for (const item of usable) {
        if (!item || !item.prompt) continue
        const idx = merged.findIndex((r) => r && r.prompt === item.prompt)
        if (idx >= 0) merged[idx] = { ...merged[idx], ...item }
        else merged.push(item)
      }
      const bounded = merged.slice(-6)
      const avg = averageConsistencyScore(bounded)
      const updated = recordConsistency(role.id, {
        status: 'pending',
        score: avg === null ? 0 : avg,
        version: prep.roleVersion || '',
        note: prep.merge
          ? `已重新生成 ${okCount} 张测试图，等待人工评分`
          : `已生成 ${okCount} 张测试图，等待人工评分`,
        results: bounded,
      })
      const summary = { roleId: updated.id, okCount, results: bounded }
      job.result = summary
      return summary
    },
  })
  return { jobId, roleId: role.id, kind: 'consistency', count: tests.length }
}

/** 生成三视图并加入角色参考图（会生成新版本）。 */
export async function generateRoleThreeView(roleId, { signal } = {}) {
  return generateRoleImage(roleId, { kind: 'threeView', signal })
}

/** 生成一致性测试图；结果记录在 role.consistency.results，等待用户评分。 */
export async function runRoleConsistency(roleId, { prompts, signal } = {}) {
  const prep = buildRoleConsistencyPreparation(roleId, prompts)
  const role = prep.role
  const tests = prep.tests
  const plans = prep.plans
  const results = []
  for (let i = 0; i < tests.length; i++) {
    const prompt = tests[i]
    const plan = plans[i]
    try {
      const record = await runOne(plan, { signal })
      results.push({
        historyId: record.id, prompt, fullPrompt: record.fullPrompt, apiPrompt: record.apiPrompt,
        status: 'done', error: '', score: null, problems: [], note: '',
      })
    } catch (e) {
      results.push({
        historyId: e?.historyId || '', prompt, fullPrompt: plan.fullPrompt, apiPrompt: plan.apiPrompt,
        status: 'failed', error: String(e?.message || e), score: null, problems: [], note: '',
      })
    }
  }
  const okCount = results.filter((r) => r.historyId && r.status === 'done').length
  if (okCount === 0) {
    const err = new Error(results.find((r) => r.error)?.error || '一致性测试生成失败')
    err.status = 502
    err.results = results
    throw err
  }
  const avg = averageConsistencyScore(results)
  const updated = recordConsistency(role.id, {
    status: 'pending',
    score: avg === null ? 0 : avg,
    version: prep.roleVersion || '',
    note: `已生成 ${okCount} 张测试图，等待人工评分`,
    results,
  })
  return { role: updated, results }
}
