/**
 * DSH Slash Command 集成：/image
 * 先在当前会话里预览图片工作台自由创作生图提示词与确认令牌，
 * 用户发送 /image confirm <令牌> 后才提交任务；支持文字描述与命令附件图片。
 */
import {
  planExpectation, planGeneration, planMatchesExpectation, publicPlanPreview, startPlannedJob,
} from './engine.js'
import { getConfig } from './config.js'
import { consumeConfirmation, createConfirmation } from './confirmations.js'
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
    description: '预览图片工作台自由创作提示词；确认后发送 /image confirm <令牌> 才会调用生图模型',
    input: { hint: '描述画面内容；可附带图片作为参考图；确认时输入 confirm <令牌>', images: true, attachments: true },
    async handler(invocation) {
      try {
        const signal = invocation && invocation.signal
        const rawInput = String((invocation && invocation.rawInput) || '').trim()
        const sessionId = invocation && invocation.agent && invocation.agent.session && invocation.agent.session.id
          ? String(invocation.agent.session.id)
          : ''
        const confirmMatch = /^confirm(?:\s+(\S+))?$/i.exec(rawInput)
        if (confirmMatch) {
          const token = confirmMatch[1] || ''
          if (!token) return { kind: 'error', text: '用法：/image confirm <令牌>' }
          const confirmed = consumeConfirmation(token, 'command-generate')
          const plan = planGeneration(confirmed.body)
          if (!planMatchesExpectation(plan, confirmed.expected)) {
            throw Object.assign(new Error('提示词或模型已变化，请重新发送 /image 获取新的确认令牌'), { status: 409 })
          }
          const jobId = startPlannedJob(plan, { sessionId })
          return {
            kind: 'success',
            text: `已确认并提交图片任务 ${jobId}（${plan.count || 1} 张）。\n模型：${plan.providerCfg?.model || ''}\n提示词：${plan.apiPrompt}`,
          }
        }
        if (/^confirm(?:\s|$)/i.test(rawInput)) {
          return { kind: 'error', text: '用法：/image confirm <令牌>' }
        }
        const prompt = rawInput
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
        const plan = planGeneration(body)
        const preview = publicPlanPreview(plan)
        const confirmToken = createConfirmation('command-generate', {
          body,
          expected: planExpectation(plan),
        })
        return {
          kind: 'success',
          text: [
            '已准备图片生成，尚未调用生图模型。',
            `模型：${preview.model || '未配置'}`,
            `参数：${preview.aspect} · ${preview.resolution}${preview.background ? ' · ' + preview.background : ''}${preview.refs && preview.refs.length ? ' · 参考图 ' + preview.refs.length + ' 张' : ''}`,
            `提示词：${preview.apiPrompt || preview.fullPrompt}`,
            `确认后请发送：/image confirm ${confirmToken}`,
            '确认令牌 10 分钟内有效，只能使用一次。',
          ].join('\n'),
        }
      } catch (e) {
        return { kind: 'error', text: String((e && e.message) || e) }
      }
    },
  })
}
