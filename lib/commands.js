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
import { findHistory } from './history.js'
import { getProject, listProjects } from './projects.js'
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

function pullFlag(input, name) {
  const raw = String(input || '')
  const re = new RegExp(`(?:^|\\s)--${name}(?:=|\\s+)(?:"([^"]*)"|'([^']*)'|(\\S+))`, 'i')
  const match = re.exec(raw)
  if (!match) return { value: '', rest: raw.trim() }
  const value = String(match[1] || match[2] || match[3] || '').trim()
  const head = raw.slice(0, match.index).replace(/\s+$/, '')
  const tail = raw.slice(match.index + match[0].length).replace(/^\s+/, '')
  const rest = head && tail ? `${head} ${tail}` : (head || tail)
  return { value, rest: rest.trim() }
}

function resolvePresetFlag(value) {
  const q = String(value || '').trim()
  if (!q) return ''
  const presets = getConfig().presets || []
  const byId = presets.find((p) => p.id === q)
  if (byId) return byId.id
  const exact = presets.filter((p) => p.name === q)
  if (exact.length === 1) return exact[0].id
  if (exact.length > 1) throw Object.assign(new Error(`找到多个同名模型预设，请改用预设 id：${exact.map((p) => `${p.id}(${p.name})`).join('、')}`), { status: 400 })
  const fuzzy = presets.filter((p) => p.name.includes(q))
  if (fuzzy.length === 1) return fuzzy[0].id
  if (fuzzy.length > 1) throw Object.assign(new Error(`匹配到多个模型预设，请改用预设 id：${fuzzy.slice(0, 5).map((p) => `${p.id}(${p.name})`).join('、')}`), { status: 400 })
  throw Object.assign(new Error(`模型预设不存在：${q}`), { status: 400 })
}

function resolveProjectFlag(value) {
  const q = String(value || '').trim()
  if (!q) return ''
  if (getProject(q)) return q
  const projects = listProjects('')
  const exact = projects.filter((p) => p.name === q || p.id === q)
  if (exact.length === 1) return exact[0].id
  if (exact.length > 1) throw Object.assign(new Error(`找到多个同名项目，请改用 projectId：${exact.map((p) => `${p.id}(${p.name})`).join('、')}`), { status: 400 })
  const fuzzy = projects.filter((p) => p.name.includes(q))
  if (fuzzy.length === 1) return fuzzy[0].id
  if (fuzzy.length > 1) throw Object.assign(new Error(`匹配到多个项目，请改用 projectId：${fuzzy.slice(0, 5).map((p) => `${p.id}(${p.name})`).join('、')}`), { status: 400 })
  throw Object.assign(new Error(`项目不存在：${q}`), { status: 404 })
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
    description: '预览图片工作台生成提示词；支持 --preset / --project 与 edit <historyId> 继续修改历史结果；确认后发送 /image confirm <令牌> 才会调用生图模型',
    input: { hint: '用法：/image [--preset 预设] [--project 项目] <描述>；或 /image edit <historyId> <修改要求>；确认时输入 confirm <令牌>', images: true, attachments: true },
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
            text: `已确认并提交图片任务 ${jobId}（${plan.count || 1} 张）。\n模型：${plan.providerCfg?.model || ''}${plan.presetName ? `（${plan.presetName}）` : ''}\n提示词：${plan.apiPrompt}`,
          }
        }
        if (/^confirm(?:\s|$)/i.test(rawInput)) {
          return { kind: 'error', text: '用法：/image confirm <令牌>' }
        }
        let commandInput = rawInput
        const presetPart = pullFlag(commandInput, 'preset')
        const presetId = resolvePresetFlag(presetPart.value)
        commandInput = presetPart.rest
        const projectPart = pullFlag(commandInput, 'project')
        const projectId = resolveProjectFlag(projectPart.value)
        commandInput = projectPart.rest
        const refs = await refsFromAttachments(ctx, invocation && invocation.attachments, signal)
        const defaults = getConfig().defaults || {}
        const editMatch = /^edit(?:\s+([^\s]+))?(?:\s+([\s\S]+))?$/i.exec(commandInput)
        let prompt = commandInput
        let body = null
        if (editMatch) {
          const historyId = String(editMatch[1] || '').trim()
          if (!historyId) return { kind: 'error', text: '用法：/image edit <historyId> <修改要求>' }
          const record = findHistory(historyId)
          if (!record) return { kind: 'error', text: `历史记录不存在：${historyId}` }
          if (record.status && record.status !== 'done') return { kind: 'error', text: '这条历史记录尚未成功生成，无法继续修改' }
          if (!Array.isArray(record.files) || !record.files.some(Boolean)) return { kind: 'error', text: '这条历史记录没有可用的结果图片' }
          const instruction = String(editMatch[2] || '').trim()
          prompt = instruction || String(record.prompt || '').trim() || '基于原图继续修改，保持主体一致'
          for (const ref of refs) ref.role = 'extra'
          refs.unshift({ type: 'history', historyId, index: 0, role: 'base', label: '上一轮结果' })
          const recordPresetValid = record.presetId && (getConfig().presets || []).some((p) => p.id === record.presetId)
          const effectiveProjectId = projectId || (record.projectId && getProject(record.projectId) ? record.projectId : '')
          const effectivePresetId = presetId || (recordPresetValid ? record.presetId : '')
          body = {
            mode: 'edit',
            prompt,
            aspect: record.aspect || defaults.aspect || '3:4',
            resolution: record.resolution || defaults.resolution || '1K',
            count: 1,
            refs,
            ...(record.requirement ? { requirement: record.requirement } : {}),
            ...(record.style ? { style: record.style } : {}),
            ...(effectiveProjectId ? { projectId: effectiveProjectId } : {}),
            ...(effectivePresetId ? { presetId: effectivePresetId } : {}),
          }
        } else {
          if (!prompt && refs.length === 0) {
            return { kind: 'error', text: '用法：/image [--preset 预设] [--project 项目] <画面描述>，或 /image edit <historyId> <修改要求>；也可以附带图片作为参考图。' }
          }
          body = {
            mode: refs.length ? 'edit' : 'free',
            prompt: prompt || '参考这些图片生成一张完整、高清的图片',
            aspect: defaults.aspect || '3:4',
            resolution: defaults.resolution || '1K',
            count: 1,
            refs,
            ...(projectId ? { projectId } : {}),
            ...(presetId ? { presetId } : {}),
          }
        }
        const plan = planGeneration(body)
        const preview = publicPlanPreview(plan)
        const previewProject = preview.projectId ? getProject(preview.projectId) : null
        const confirmToken = createConfirmation('command-generate', {
          body,
          expected: planExpectation(plan),
        })
        return {
          kind: 'success',
          text: [
            '已准备图片生成，尚未调用生图模型。',
            `模型：${preview.presetName ? preview.presetName + ' · ' : ''}${preview.model || '未配置'}`,
            previewProject ? `项目：${previewProject.name}（${previewProject.id}）` : '',
            `模式：${preview.mode} · 参数：${preview.aspect} · ${preview.resolution}${preview.background ? ' · ' + preview.background : ''}${preview.refs && preview.refs.length ? ' · 参考图 ' + preview.refs.length + ' 张' : ''}`,
            `提示词：${preview.apiPrompt || preview.fullPrompt}`,
            `确认后请发送：/image confirm ${confirmToken}`,
            '确认令牌 10 分钟内有效，只能使用一次。',
          ].filter(Boolean).join('\n'),
        }
      } catch (e) {
        return { kind: 'error', text: String((e && e.message) || e) }
      }
    },
  })
}
