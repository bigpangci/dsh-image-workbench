/**
 * 角色库 AI 助手：
 *   - extract：结合参考图（需要 DSH 当前模型支持视觉 + 附件服务）提取外观描述与视觉锚点
 *   - refine：只基于已有文本整理润色 / 补全视觉锚点（纯文本模型也可用）
 *
 * 只调用 DSH 当前对话模型；不额外要求用户配置文本模型 Key。
 * 图片通过 DSH 的附件服务保存成持久引用后以 ImageBlock 传入，不会把 base64 写进会话。
 */
import { existsSync, readFileSync } from 'node:fs'

import { mimeOf, sniffImage } from './library.js'
import { callDefaultModel, readService, resolveRoute } from './prompt-assist.js'
import { decodeDataUrl } from './refs.js'
import { getRole, normalizeRoleLocks, roleRefFile, roleRefTypeOf } from './roles.js'

const MAX_IMAGES = 2
const RESPONSE_TIMEOUT_LABEL = '角色 AI 助手'
const ROLE_FIELD_LIMITS = {
  appearance: 1200,
  face: 240,
  hair: 240,
  eyes: 160,
  body: 160,
  signature: 240,
  defaultOutfit: 180,
}

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function cleanText(value, max) {
  const s = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return s.length > max ? s.slice(0, max) : s
}

function stripFieldLabel(value) {
  return String(value || '')
    .replace(/^(外观描述|角色描述|人物描述|appearance|prompt|description)\s*[:：]\s*/i, '')
    .trim()
}

function normalizeInputFields(raw) {
  const src = isObj(raw) ? raw : {}
  const fields = {}
  for (const key of ['name', 'appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'defaultOutfit', 'defaultOutfitId', 'persona']) {
    if (typeof src[key] === 'string') fields[key] = cleanText(src[key], key === 'persona' ? 1000 : (ROLE_FIELD_LIMITS[key] || 300))
  }
  fields.locks = normalizeRoleLocks(src.locks)
  return fields
}

function normalizeOutputFields(raw) {
  const obj = isObj(raw) ? raw : {}
  const nested = isObj(obj.anchors) ? obj.anchors : {}
  const src = { ...obj, ...nested }
  const fields = {}
  for (const key of ['appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'defaultOutfit']) {
    const rawValue = key === 'defaultOutfit'
      ? (src.defaultOutfit ?? src.outfit)
      : (key === 'appearance' ? (src.appearance ?? src.description) : src[key])
    let value = cleanText(rawValue, ROLE_FIELD_LIMITS[key])
    if (key === 'appearance') value = cleanText(stripFieldLabel(value), ROLE_FIELD_LIMITS.appearance)
    if (key === 'defaultOutfit') value = cleanText(value.replace(/^(默认服饰|服装|outfit)\s*[:：]\s*/i, ''), ROLE_FIELD_LIMITS.defaultOutfit)
    if (value) fields[key] = value
  }
  return fields
}

/** 当前 DSH 是否具备角色 AI 助手能力；图片识别还要求模型/附件可用。 */
export async function roleAssistStatus(ctx) {
  const route = resolveRoute(ctx)
  const attachments = readService(ctx, 'attachments')
  if (!route.llm) {
    return { available: false, model: '', visionAvailable: false, visionReason: 'DSH 当前没有可用的对话模型' }
  }
  const model = `${route.provider}/${route.model}`
  if (!attachments) {
    return { available: true, model, visionAvailable: false, visionReason: 'DSH 附件服务不可用，无法把参考图交给模型' }
  }
  let explicitTextOnly = false
  try {
    if (typeof route.llm.resolveModelInfo === 'function') {
      const info = await route.llm.resolveModelInfo(route.provider, route.model)
      const modalities = info && Array.isArray(info.inputModalities) ? info.inputModalities : null
      if (modalities && !modalities.includes('image')) explicitTextOnly = true
    }
  } catch {
    // 查询不到目录信息时允许尝试；真正不支持时由 DSH 适配器返回明确错误。
  }
  return {
    available: true,
    model,
    visionAvailable: !explicitTextOnly,
    visionReason: explicitTextOnly ? '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型' : '',
  }
}

const ROLE_ASSIST_SYSTEM = [
  '你是「图片创作工作台」的角色设定助手，负责把角色参考图和用户已有设定整理成可直接用于生图模型的结构化角色设定。',
  '',
  '严格只输出一个 JSON 对象，不要 markdown 代码块，不要额外解释：',
  '{"appearance":"...","face":"...","hair":"...","eyes":"...","body":"...","signature":"...","defaultOutfit":"...","notes":"..."}',
  '',
  '规则：',
  '1. appearance 是 60–140 字的中文角色外观描述，只写人物本体：年龄/性别、发型发色、脸型五官、眼睛、体型肤色、标志性配饰与气质；不要写画幅、画风、背景、动作、镜头，不要堆“漂亮 / 可爱 / 高级感”等空泛形容词。',
  '2. 服装放到 defaultOutfit（例如“白色衬衫配深色背带裙”），appearance 里不要写服装，方便后续换装；看不清服装或用户没有给服装就留空字符串。',
  '3. face / hair / eyes / body / signature 各用一句短句描述，只写图中可见或用户明确给出的特征；不确定的字段返回空字符串，不要猜测身份、品牌、真实人物或看不到的细节。',
  '4. 用户已有设定时不要与用户明确写出的设定冲突；已有内容正确时保留，重复的合并，缺失的补全。',
  '5. 必须使用中文；JSON 字符串中不要换行；不要输出任何额外字段。',
  '6. notes 用不超过 60 字说明识别依据或不确定项。',
].join('\n')

function fieldsContextText(fields) {
  const lines = []
  const push = (label, value) => { if (value && String(value).trim()) lines.push(`${label}：${value}`) }
  push('角色名称', fields.name)
  push('外观描述', fields.appearance)
  push('脸型/五官', fields.face)
  push('发型/发色', fields.hair)
  push('眼睛', fields.eyes)
  push('体型', fields.body)
  push('标志特征', fields.signature)
  push('默认服饰', fields.defaultOutfit)
  push('人设（只作背景，不要写成画面）', fields.persona)
  push('锁定项', (fields.locks || []).join(', '))
  return lines.length ? lines.join('\n') : '（暂无已有设定）'
}

function buildUserMessage(input) {
  const lines = [
    '【已有角色设定】',
    fieldsContextText(input.fields),
    '',
  ]
  if (input.focus) lines.push(`【额外要求】${input.focus}`, '')
  if (input.action === 'extract') {
    lines.push(
      '【任务】请仔细观察提供的角色参考图，提取外观描述与视觉锚点。',
      '参考图是唯一视觉依据；已有设定只用于对齐命名和避免重复。看不清的字段请留空，并在 notes 说明。',
    )
  } else {
    lines.push(
      '【任务】请整理并润色以上角色设定：保留原意和已有具体特征，补全空白的视觉锚点。',
      '当前没有参考图，不要假设图中细节，也不要编造未给出的身份或品牌。',
    )
  }
  lines.push('只返回 JSON：{"appearance":"...","face":"...","hair":"...","eyes":"...","body":"...","signature":"...","defaultOutfit":"...","notes":"..."}。')
  return lines.join('\n')
}

function parseModelOutput(raw, action) {
  let textValue = String(raw || '').trim()
  if (!textValue) return null
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(textValue)
  if (fence) textValue = fence[1].trim()
  const start = textValue.indexOf('{')
  const end = textValue.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(textValue.slice(start, end + 1))
      if (isObj(obj)) {
        const fields = normalizeOutputFields(obj)
        if (Object.keys(fields).length) {
          return { fields, notes: cleanText(obj.notes ?? obj.reason ?? '', 160) }
        }
      }
    } catch { /* 模型偶尔返回非严格 JSON */ }
  }
  if (action === 'refine') {
    const fallback = cleanText(stripFieldLabel(textValue), ROLE_FIELD_LIMITS.appearance)
    if (fallback) return { fields: { appearance: fallback }, notes: '' }
  }
  return null
}

function imageInputFromBuffer(buf, name) {
  const ext = sniffImage(buf)
  if (!ext) throw Object.assign(new Error('只支持 PNG / JPEG / WebP / GIF 图片'), { status: 400 })
  return {
    buf,
    mediaType: mimeOf(`x${ext}`),
    name: cleanText(name, 80) || 'role-ref',
  }
}

function imagesFromDraftRefs(refs) {
  if (!Array.isArray(refs)) return []
  const sorted = refs.slice().sort((a, b) => Number(!!(b && b.primary)) - Number(!!(a && a.primary)))
  const out = []
  for (const item of sorted) {
    if (!item || typeof item.dataUrl !== 'string') continue
    try {
      const { buf } = decodeDataUrl(item.dataUrl)
      out.push(imageInputFromBuffer(buf, item.name || item.label || 'role-ref'))
      if (out.length >= MAX_IMAGES) break
    } catch { /* 忽略无法解码的草稿图，继续尝试下一张 */ }
  }
  return out
}

function roleRefRankOf(ref) {
  const kind = roleRefTypeOf(ref)
  if (kind === 'portrait') return 4
  if (kind === 'fullBody') return 3
  if (kind === 'outfit') return 2
  if (kind === 'pose') return 1
  return 0
}

function imagesFromRole(roleId) {
  const role = getRole(roleId)
  if (!role) throw Object.assign(new Error('角色不存在'), { status: 404 })
  const refs = (Array.isArray(role.refs) ? role.refs : []).slice().sort((a, b) => {
    return (Number(!!b.primary) - Number(!!a.primary)) || (roleRefRankOf(b) - roleRefRankOf(a))
  })
  const out = []
  for (const ref of refs) {
    const abs = roleRefFile(role.id, ref.id)
    if (!abs || !existsSync(abs)) continue
    try {
      const buf = readFileSync(abs)
      out.push(imageInputFromBuffer(buf, ref.label || ref.refRole || role.name))
      if (out.length >= MAX_IMAGES) break
    } catch { /* 跳过损坏参考图 */ }
  }
  return out
}

async function saveAttachments(attachments, images) {
  if (!attachments) {
    throw Object.assign(new Error('DSH 附件服务不可用，无法把参考图交给模型'), { status: 503 })
  }
  const saved = []
  let lastError = null
  for (const image of images) {
    try {
      let ref = null
      if (typeof attachments.saveImage === 'function') {
        ref = await attachments.saveImage({
          data: new Uint8Array(image.buf),
          mediaType: image.mediaType,
          name: image.name,
        })
      } else if (typeof attachments.saveImages === 'function') {
        const refs = await attachments.saveImages([{
          data: new Uint8Array(image.buf),
          mediaType: image.mediaType,
          name: image.name,
        }])
        ref = Array.isArray(refs) ? refs[0] : null
      } else {
        throw new Error('DSH 附件服务不支持保存图片')
      }
      if (ref) saved.push(ref)
    } catch (e) {
      lastError = e
    }
  }
  if (!saved.length) {
    const message = String(lastError?.message || lastError || '参考图无法保存')
    const tooLarge = /too large|limit|dimension|exceeds|IMAGE_TOO_LARGE|IMAGES_TOO_LARGE/i.test(message)
    throw Object.assign(new Error(
      tooLarge
        ? '参考图超出 DSH 附件限制（默认单张 ≤ 3.5MB、边长 ≤ 2000px）。请上传更小或裁剪后的参考图后再试。'
        : `读取参考图失败：${message}`,
    ), { status: tooLarge ? 413 : 502 })
  }
  return saved
}

/**
 * 角色 AI 助手入口。
 * body: { action: 'extract'|'refine', fields, roleId?, refs?, focus? }
 * - extract 需要图片：新建角色时用 refs 里的 dataUrl，已有角色时用 roleId 的参考图
 * - refine 只需要文本字段，纯文本模型也可用
 */
export async function roleAssist(ctx, body) {
  const src = isObj(body) ? body : {}
  const action = src.action === 'extract' ? 'extract' : (src.action === 'refine' || src.action === undefined ? 'refine' : '')
  if (!action) throw Object.assign(new Error('不支持的角色 AI 操作，请使用 extract 或 refine'), { status: 400 })
  const fields = normalizeInputFields(src.fields)
  const focus = cleanText(src.focus, 500)
  const status = await roleAssistStatus(ctx)
  if (!status.available) {
    throw Object.assign(new Error('DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型'), { status: 503 })
  }

  let attachments = null
  let imageRefs = []
  if (action === 'extract') {
    if (!status.visionAvailable) {
      throw Object.assign(new Error(status.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型'), { status: 503 })
    }
    attachments = readService(ctx, 'attachments')
    let images = imagesFromDraftRefs(src.refs)
    if (!images.length && typeof src.roleId === 'string' && src.roleId.trim()) {
      images = imagesFromRole(src.roleId.trim())
    }
    if (!images.length) {
      throw Object.assign(new Error('请先上传至少一张参考图，或为角色添加参考图后再识别'), { status: 400 })
    }
    imageRefs = await saveAttachments(attachments, images)
  }

  const content = [{ type: 'text', text: buildUserMessage({ action, fields, focus }) }]
  for (const ref of imageRefs) content.push({ type: 'image', attachment: ref })
  let out
  try {
    out = await callDefaultModel(ctx, {
      system: ROLE_ASSIST_SYSTEM,
      messages: [{ role: 'user', content }],
      maxTokens: 1200,
      label: RESPONSE_TIMEOUT_LABEL,
    })
  } catch (e) {
    if (action === 'extract' && /image|multimodal|unsupported.*content/i.test(String(e?.message || ''))) {
      throw Object.assign(new Error('当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型后再试'), { status: 503 })
    }
    throw e
  }
  const parsed = parseModelOutput(out.text, action)
  if (!parsed) throw Object.assign(new Error('模型没有返回可用的角色设定，请重试'), { status: 502 })

  return {
    ok: true,
    action,
    fields: parsed.fields,
    notes: parsed.notes,
    provider: out.provider,
    model: out.model,
    usedImages: imageRefs.length,
  }
}

export const __test = {
  ROLE_ASSIST_SYSTEM,
  normalizeInputFields,
  normalizeOutputFields,
  parseModelOutput,
  buildUserMessage,
  imagesFromDraftRefs,
}
