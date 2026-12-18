/**
 * DSH Slash Command 集成：/image
 * 直接在当前会话里提交一次图片工作台自由创作生图，
 * 支持文字描述与命令附件中的图片（作为参考图）。
 */
import { startJob } from './engine.js'
import { getConfig } from './config.js'
import { saveTempRef } from './refs.js'

function serviceOf(ctx, name) {
  if (!ctx) return null
  try {
    if (typeof ctx.get === 'function') {
      const svc = ctx.get(name, false)
      if (svc) return svc
    }
    if (ctx.reflect && typeof ctx.reflect.get === 'function') {
      const svc = ctx.reflect.get(name, false)
      if (svc) return svc
    }
    if (ctx[name]) return ctx[name]
  } catch { /* ignore */ }
  return null
}

async function refsFromAttachments(ctx, attachments, signal) {
  const list = Array.isArray(attachments) ? attachments : []
  if (!list.length) return []
  const store = serviceOf(ctx, 'attachments')
  const refs = []
  for (const block of list) {
    if (!block || block.type !== 'image') continue
    if (!block.attachment || !store || typeof store.readImage !== 'function') {
      throw Object.assign(new Error('/image 当前无法读取该附件图片，请改用文字描述或在工作台内上传参考图'), { status: 400 })
    }
    const stored = await store.readImage(block.attachment, signal)
    const mime = block.attachment.mediaType || stored.ref?.mediaType || 'image/png'
    const dataUrl = `data:${mime};base64,${Buffer.from(stored.data).toString('base64')}`
    const saved = saveTempRef({ name: block.attachment.name || '命令附件', dataUrl })
    refs.push({ type: 'upload', tmpId: saved.id, role: 'base', label: saved.name })
  }
  return refs
}

/**
 * 注册 /image 命令；commands 服务不可用时返回 null。
 * @param {object} ctx host context
 */
export function registerImageCommand(ctx, commandsService) {
  const commands = commandsService || serviceOf(ctx, 'commands')
  if (!commands || typeof commands.register !== 'function') return null
  return commands.register({
    name: 'image',
    description: '用文字与可选图片直接提交一次图片工作台自由创作生图',
    input: { hint: '描述画面内容；可附带图片作为参考图', attachments: true },
    async handler(invocation) {
      try {
        const signal = invocation && invocation.signal
        const prompt = String((invocation && invocation.rawInput) || '').trim()
        const refs = await refsFromAttachments(ctx, invocation && invocation.attachments, signal)
        if (!prompt && refs.length === 0) {
          return { kind: 'error', text: '用法：/image <画面描述>，也可以附带图片作为参考图。' }
        }
        const defaults = getConfig().defaults || {}
        const body = {
          mode: refs.length ? 'edit' : 'free',
          prompt: prompt || '参考这些图片生成一张完整、高清的图片',
          aspect: defaults.aspect || '3:4',
          resolution: defaults.resolution || '1K',
          count: 1,
          refs,
        }
        const sessionId = invocation && invocation.agent && invocation.agent.session && invocation.agent.session.id
          ? String(invocation.agent.session.id)
          : ''
        const jobId = startJob(body, { sessionId })
        return {
          kind: 'success',
          text: `已提交图片任务 ${jobId}（${refs.length ? '带参考图' : '自由创作'}，1 张）。可在任务中心或当前会话的后台任务中查看进度。`,
        }
      } catch (e) {
        return { kind: 'error', text: String((e && e.message) || e) }
      }
    },
  })
}
