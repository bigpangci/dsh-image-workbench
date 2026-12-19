/**
 * DSH 视觉辅助通用层：把本地图片交给 DSH 当前对话模型（需要视觉模型 + 附件服务），
 * 用于 AI 评图、参考图理解等能力。所有图片都经 DSH attachments 保存成持久引用后传入，
 * 不把 base64 写进会话日志；不额外要求用户配置模型 Key。
 */
import { existsSync, readFileSync } from 'node:fs'

import { findHistory, outputAbs } from './history.js'
import { imagePath, mimeOf, sniffImage } from './library.js'
import { callDefaultModel, readService, resolveRoute } from './prompt-assist.js'
import { decodeDataUrl, tempRefFile } from './refs.js'
import { roleRefFile } from './roles.js'

const MAX_IMAGES = 4

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function cleanText(value, max = 4000) {
  const s = typeof value === 'string' ? value.trim() : ''
  return s.length > max ? s.slice(0, max) : s
}

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

/** 当前 DSH 是否具备视觉辅助能力。 */
export async function visionStatus(ctx) {
  const route = resolveRoute(ctx)
  const attachments = readService(ctx, 'attachments')
  if (!route.llm) {
    return { available: false, model: '', visionAvailable: false, visionReason: 'DSH 当前没有可用的对话模型' }
  }
  const model = `${route.provider}/${route.model}`
  if (!attachments) {
    return { available: true, model, visionAvailable: false, visionReason: 'DSH 附件服务不可用，无法把图片交给模型' }
  }
  let explicitTextOnly = false
  try {
    if (typeof route.llm.resolveModelInfo === 'function') {
      const info = await route.llm.resolveModelInfo(route.provider, route.model)
      const modalities = info && Array.isArray(info.inputModalities) ? info.inputModalities : null
      if (modalities && !modalities.includes('image')) explicitTextOnly = true
    }
  } catch {
    // 目录信息不可用时允许尝试，实际不支持会由 DSH 适配器返回错误。
  }
  return {
    available: true,
    model,
    visionAvailable: !explicitTextOnly,
    visionReason: explicitTextOnly ? '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型' : '',
  }
}

export function imageFromBuffer(buf, name = 'image') {
  const ext = sniffImage(buf)
  if (!ext) throw fail('只支持 PNG / JPEG / WebP / GIF 图片', 400)
  return {
    buf,
    mediaType: mimeOf(`x${ext}`),
    name: cleanText(String(name || 'image'), 80) || 'image',
  }
}

export function imageFromDataUrl(dataUrl, name = 'image') {
  const { buf } = decodeDataUrl(dataUrl)
  return imageFromBuffer(buf, name)
}

/**
 * 从工作台常见来源加载图片：
 *   { dataUrl, name } / { tmpId } / { category, id, file } / { historyId, index } / { roleId, refId }
 * 只读取工作台受控目录，不接受任意本地路径。
 */
export function loadImageSource(src, fallbackName = 'image') {
  if (typeof src === 'string' && src.startsWith('data:')) {
    return imageFromDataUrl(src, fallbackName)
  }
  const input = isObj(src) ? src : {}
  const name = cleanText(input.name || input.label || fallbackName, 80) || fallbackName
  if (typeof input.dataUrl === 'string' && input.dataUrl) {
    return imageFromDataUrl(input.dataUrl, name)
  }
  if (input.tmpId) {
    const abs = tempRefFile(String(input.tmpId))
    if (!abs || !existsSync(abs)) throw fail('临时参考图不存在或已过期', 404)
    return imageFromBuffer(readFileSync(abs), name)
  }
  if (input.historyId) {
    const record = findHistory(String(input.historyId))
    if (!record) throw fail('历史记录不存在', 404)
    const index = Math.max(0, Math.min(99, Number(input.index || 0) | 0))
    const rel = Array.isArray(record.files) ? record.files[index] : ''
    const abs = rel ? outputAbs(rel) : null
    if (!abs || !existsSync(abs)) throw fail('该历史记录没有可用的图片', 404)
    return imageFromBuffer(readFileSync(abs), name)
  }
  if (input.roleId && input.refId) {
    const abs = roleRefFile(String(input.roleId), String(input.refId))
    if (!abs || !existsSync(abs)) throw fail('角色参考图不存在', 404)
    return imageFromBuffer(readFileSync(abs), name)
  }
  if (input.category && input.id) {
    const abs = imagePath(String(input.category), String(input.id), String(input.file || ''))
    if (!abs || !existsSync(abs)) throw fail('素材图片不存在', 404)
    return imageFromBuffer(readFileSync(abs), name)
  }
  if (input.libraryId && input.category) {
    const abs = imagePath(String(input.category), String(input.libraryId), String(input.file || ''))
    if (!abs || !existsSync(abs)) throw fail('素材图片不存在', 404)
    return imageFromBuffer(readFileSync(abs), name)
  }
  throw fail('缺少可读取的图片或图片参数不支持', 400)
}

/** 把图片通过 DSH attachments 保存成附件引用。 */
export async function saveImagesToAttachments(attachments, images) {
  if (!attachments) throw fail('DSH 附件服务不可用，无法把图片交给模型', 503)
  const list = Array.isArray(images) ? images.slice(0, MAX_IMAGES) : []
  if (!list.length) return []
  const saved = []
  let lastError = null
  for (const image of list) {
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
    const message = String(lastError?.message || lastError || '图片无法保存')
    const tooLarge = /too large|limit|dimension|exceeds|IMAGE_TOO_LARGE|IMAGES_TOO_LARGE/i.test(message)
    throw fail(
      tooLarge
        ? '图片超出 DSH 附件限制（默认单张 ≤ 3.5MB、边长 ≤ 2000px），请压缩或裁剪后重试'
        : `读取图片失败：${message}`,
      tooLarge ? 413 : 502,
    )
  }
  return saved
}

export function extractJsonObject(raw) {
  let text = String(raw || '').trim()
  if (!text) return null
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  if (fence) text = fence[1].trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const obj = JSON.parse(text.slice(start, end + 1))
    return isObj(obj) ? obj : null
  } catch {
    return null
  }
}

/**
 * 调用 DSH 当前对话模型并返回解析后的 JSON。
 * images 为 loadImageSource/imageFromBuffer 的结果数组。
 */
export async function runVisionJson(ctx, { system, userText, images = [], maxTokens = 1400, label = '视觉助手' } = {}) {
  const status = await visionStatus(ctx)
  if (!status.available) throw fail('DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型', 503)
  if (!status.visionAvailable) throw fail(status.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型', 503)
  const list = Array.isArray(images) ? images.filter(Boolean).slice(0, MAX_IMAGES) : []
  const attachments = readService(ctx, 'attachments')
  const imageRefs = list.length ? await saveImagesToAttachments(attachments, list) : []
  if (list.length && !imageRefs.length) throw fail('图片未能保存到 DSH 附件', 502)

  function userContent(text) {
    const content = [{ type: 'text', text: String(text || '') }]
    for (const ref of imageRefs) content.push({ type: 'image', attachment: ref })
    return content
  }
  async function callOnce(text, tokens) {
    try {
      return await callDefaultModel(ctx, {
        system: String(system || ''),
        messages: [{ role: 'user', content: userContent(text) }],
        maxTokens: tokens,
        label,
      })
    } catch (e) {
      if (/image|multimodal|unsupported.*content/i.test(String(e?.message || ''))) {
        throw fail('当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型后再试', 503)
      }
      throw e
    }
  }
  let out = await callOnce(userText, maxTokens)
  let data = extractJsonObject(out.text)
  if (!data) {
    // 视觉模型偶尔会在长 JSON 中途截断或带解释文字；用更精简的要求和更大的输出预算重试一次。
    const retryText = `${String(userText || '')}\n\n注意：上一次输出不是完整合法的 JSON。请重新只输出一个合法 JSON 对象，不要 markdown 或额外解释；issues / suggestions 各最多 3 条，每条不超过 80 字，suggestedPrompt 不超过 300 字，确保所有引号与括号闭合。`
    out = await callOnce(retryText, Math.max(Number(maxTokens) || 0, 3600))
    data = extractJsonObject(out.text)
  }
  if (!data) {
    const truncated = out.finishKind && !['stop', 'end_turn', 'completed'].includes(out.finishKind)
    throw fail(truncated ? '模型返回的结构化结果不完整（可能被截断），请重试' : '模型没有返回可用的结构化结果，请重试', 502)
  }
  return {
    data,
    raw: out.text,
    provider: out.provider,
    model: out.model,
    usedImages: imageRefs.length,
  }
}

export const __test = {
  extractJsonObject,
  imageFromBuffer,
  imageFromDataUrl,
  loadImageSource,
  runVisionJson,
  MAX_IMAGES,
}
