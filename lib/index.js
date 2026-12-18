/**
 * dsh-image-workbench —— Host 半边
 *
 *   HTTP API  /api/image-workbench/*   （配置、素材库只读、参考图上传、任务、历史）
 *   tool      image_generate            （对话中调用生图，写入同一份历史）
 *   tool      image_library             （查询本地素材库）
 *   tool      role_library              （查询角色库，配合 image_generate 角色引用）
 *
 * 只依赖 node: 内置模块和同目录文件；不 import 宿主的 @deepseek-ai/* 包，
 * 这样通过 profile link 安装时不需要额外依赖解析。
 */
import {
  activeApiKeyEnv, getConfig, loadConfig, publicConfig,
} from './config.js'
import { createConfirmation, consumeConfirmation } from './confirmations.js'
import { bindCredentialService, refreshCredential } from './credentials.js'
import { abortAllJobs, cleanupJobs, planGeneration, publicPlanPreview, runToolGeneration } from './engine.js'
import { recoverRunningHistory } from './history.js'
import { API_PREFIX, createHandler } from './http.js'
import { CATEGORIES, libraryQueryText } from './library.js'
import { ensureDirs } from './paths.js'
import { cleanupTempRefs } from './refs.js'
import { roleLibraryText } from './roles.js'
import { recoverInterruptedTasks } from './tasks.js'

export const name = 'image-workbench'
export const inject = ['tools', 'webServer']

function log(ctx, level, message) {
  try {
    const logger = typeof ctx.logger === 'function' ? ctx.logger('image-workbench') : ctx.logger
    const fn = logger?.[level]
    if (typeof fn === 'function') fn.call(logger, message)
  } catch { /* 日志失败不影响功能 */ }
}

const LOOSE_OBJECT = { type: 'object', additionalProperties: true }

const IMAGE_GENERATE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  required: ['prompt'],
  properties: {
    prompt: { type: 'string', description: '画面描述或修改要求' },
    mode: {
      type: 'string',
      enum: ['free', 'edit', 'wardrobe', 'character', 'pose', 'sheet', 'style'],
      description: '创作模式；默认 free',
    },
    aspect: { type: 'string', description: '画幅比例（如 1:1 / 3:4 / 16:9）；实际支持范围由当前 Provider 能力决定' },
    resolution: { type: 'string', description: '分辨率档位（如 1K / 2K）；实际支持范围由当前 Provider 能力决定' },
    style: { type: 'string', description: '可选风格值：photo / anime / 2.5d / film / cyber / sheet' },
    references: {
      type: 'array',
      description: '参考图：本地素材 { category, id, file? }（category 支持 outfits/scenes/props/hairs/poses/characters），或角色库 { type: "role", roleId, refId?, role? }',
      items: LOOSE_OBJECT,
    },
    extra_images: {
      type: 'array',
      description: '上一轮生成历史的 image id，作为参考图继续编辑',
      items: { type: 'string' },
    },
    confirmToken: {
      type: 'string',
      description: '当「Agent 生图二次确认」开启时：先不传 confirmToken 调用获取提示词预览与令牌，得到用户确认后再传入令牌和相同参数完成生成',
    },
  },
}

const LIBRARY_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    category: { type: 'string', enum: CATEGORIES },
    query: { type: 'string' },
    id: { type: 'string' },
  },
}

const ROLE_PARAMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string', description: '按名称 / 标签 / 外观搜索角色' },
    id: { type: 'string', description: '按 roleId 或角色名取完整设定' },
  },
}

export function normalizeToolArgs(args) {
  const a = args && typeof args === 'object' ? args : {}
  const refs = []
  if (Array.isArray(a.references)) {
    for (const r of a.references.slice(0, 10)) {
      if (!r || typeof r !== 'object') continue
      if (r.type === 'role' || r.roleId) {
        if (!r.roleId) continue
        refs.push({
          type: 'role',
          roleId: String(r.roleId),
          refId: r.refId ? String(r.refId) : '',
          label: r.label ? String(r.label) : '',
          role: r.role ? String(r.role) : 'character',
        })
        continue
      }
      if (!r.category || !r.id) continue
      refs.push({
        type: 'library',
        category: String(r.category),
        id: String(r.id),
        file: r.file ? String(r.file) : '',
        label: r.label ? String(r.label) : '',
        role: r.role ? String(r.role) : 'extra',
      })
    }
  }
  if (Array.isArray(a.extra_images)) {
    for (const id of a.extra_images.slice(0, 10)) {
      if (typeof id !== 'string' || id === '') continue
      refs.push({ type: 'history', historyId: id, role: 'base', label: '上一轮结果' })
    }
  }
  if (refs.length > 10) refs.length = 10
  return {
    prompt: a.prompt,
    mode: a.mode || 'free',
    aspect: a.aspect,
    resolution: a.resolution,
    style: a.style || '',
    refs,
    count: 1,
  }
}

function registerToolSafely(ctx, def) {
  ctx.effect(() => {
    try {
      const dispose = ctx.tools.register(def)
      return typeof dispose === 'function' ? dispose : () => {}
    } catch (e) {
      if (e instanceof Error && /already|duplicate|exists/i.test(e.message)) return () => {}
      throw e
    }
  }, `image-workbench: tool ${def.name}`)
}

export function apply(ctx) {
  ensureDirs()
  loadConfig()
  cleanupTempRefs()
  cleanupJobs()
  try { recoverRunningHistory() } catch { /* 历史损坏时不阻塞插件加载 */ }
  try { recoverInterruptedTasks() } catch { /* 任务记录损坏时不阻塞插件加载 */ }
  bindCredentialService(ctx)

  registerToolSafely(ctx, {
    name: 'image_generate',
    description: '用当前配置的生图 Provider 生成一张图片，结果保存在本地并可在此工作台历史中查看。支持自由创作、局部修改、换装、角色出演、姿势复刻、设定图、风格重绘；references 可引用本地素材库或角色库（role_library 可查角色 id）。',
    parameters: IMAGE_GENERATE_PARAMS,
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          id: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } },
          message: { type: 'string' },
          prompt: { type: 'string' },
          fullPrompt: { type: 'string' },
          apiPrompt: { type: 'string' },
          model: { type: 'string' },
          pending: { type: 'boolean' },
          requiresConfirmation: { type: 'boolean' },
          confirmToken: { type: 'string' },
          jobId: { type: 'string' },
        },
      },
      render: (_args, value) => {
        const v = value && typeof value === 'object' ? value : {}
        const text = v.ok
          ? `已生成图片：${v.id}${v.path ? `\n保存路径：${v.path}` : ''}${v.model ? `\n模型：${v.model}` : ''}`
          : v.requiresConfirmation
            ? `已暂停生图，等待用户确认提示词：\n${v.apiPrompt || v.fullPrompt || ''}\n${v.message || ''}`
            : `未生成图片：${v.message || '未知错误'}`
        return [{ type: 'text', text }]
      },
      presentationMeta: (_args, value) => {
        const v = value && typeof value === 'object' ? value : {}
        return {
          workbench: true,
          ok: v.ok === true,
          id: v.id || '',
          files: Array.isArray(v.files) ? v.files : [],
          message: v.message || '',
          prompt: v.prompt || '',
          fullPrompt: v.fullPrompt || '',
          apiPrompt: v.apiPrompt || '',
          model: v.model || '',
          pending: v.pending === true,
          requiresConfirmation: v.requiresConfirmation === true,
          jobId: v.jobId || '',
        }
      },
    },
    async execute(args, exec) {
      const signal = exec?.signal
      const raw = args && typeof args === 'object' ? args : {}
      try {
        await refreshCredential(activeApiKeyEnv(getConfig())).catch(() => {})
        const cfg = getConfig()
        const requireConfirm = cfg.defaults?.agentConfirmBeforeGenerate === true
        const hasToken = typeof raw.confirmToken === 'string' && raw.confirmToken.trim() !== ''
        if (requireConfirm && !hasToken) {
          const normalized = normalizeToolArgs(raw)
          if (!String(normalized.prompt || '').trim()) return { ok: false, files: [], message: '缺少画面描述（prompt）' }
          const plan = planGeneration({ ...normalized, count: 1 })
          const preview = publicPlanPreview(plan)
          const confirmToken = createConfirmation('tool-generate', {
            args: normalized,
            expectedFullPrompt: plan.fullPrompt,
            expectedApiPrompt: plan.apiPrompt,
          })
          return {
            ok: false,
            pending: true,
            requiresConfirmation: true,
            confirmToken,
            files: [],
            message: '需要用户确认：请把本次提示词展示给用户，得到明确同意后再次调用 image_generate，传入相同参数与 confirmToken 才会生成图片。',
            prompt: preview.fullPrompt,
            fullPrompt: preview.fullPrompt,
            apiPrompt: preview.apiPrompt,
            model: preview.model,
            aspect: preview.aspect,
            resolution: preview.resolution,
            refs: preview.refs,
          }
        }
        let record
        if (requireConfirm && hasToken) {
          const confirmed = consumeConfirmation(raw.confirmToken, 'tool-generate')
          const plan = planGeneration({ ...confirmed.args, count: 1 })
          if (plan.fullPrompt !== confirmed.expectedFullPrompt || plan.apiPrompt !== confirmed.expectedApiPrompt) {
            throw Object.assign(new Error('本次生成的参考素材或提示词已变化，请重新调用 image_generate 获取新的确认提示词'), { status: 409 })
          }
          record = await runToolGeneration(confirmed.args, { signal, plan })
        } else {
          record = await runToolGeneration(normalizeToolArgs(raw), { signal })
        }
        return {
          ok: true,
          id: record.id,
          files: record.files,
          path: record.files?.[0] || '',
          prompt: record.fullPrompt,
          fullPrompt: record.fullPrompt,
          apiPrompt: record.apiPrompt,
          requirement: record.requirement,
          model: record.model,
          aspect: record.aspect,
          resolution: record.resolution,
          refs: record.refs,
          ms: record.ms,
          meta: record.meta || {},
          jobId: record.jobId || '',
        }
      } catch (e) {
        return {
          ok: false,
          id: e?.historyId || '',
          files: [],
          message: signal?.aborted ? '已取消' : String(e?.message || e),
        }
      }
    },
  })

  registerToolSafely(ctx, {
    name: 'image_library',
    description: '查询本地生图素材库（服饰 / 发型 / 姿势 / 场景 / 道具，并兼容旧人物分类）：按关键词搜，或按 id 看条目完整描述。',
    parameters: LIBRARY_PARAMS,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value ?? '') }],
    },
    async execute(args) {
      const a = args && typeof args === 'object' ? args : {}
      return libraryQueryText({ category: a.category, query: a.query, id: a.id })
    },
  })

  registerToolSafely(ctx, {
    name: 'role_library',
    description: '查询角色库（独立人物资产）：按关键词搜角色，或按角色 id / 名称查看设定；返回的 roleId 可直接用于 image_generate 的 references。',
    parameters: ROLE_PARAMS,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value ?? '') }],
    },
    async execute(args) {
      const a = args && typeof args === 'object' ? args : {}
      return roleLibraryText({ query: a.query, id: a.id })
    },
  })

  ctx.effect(() => {
    const dispose = ctx.webServer.register({
      kind: 'prefix',
      path: API_PREFIX,
      handler: createHandler(ctx),
    })
    return () => {
      abortAllJobs()
      if (typeof dispose === 'function') dispose()
    }
  }, 'image-workbench: http')

  ctx.effect(() => {
    const timer = setInterval(() => {
      try { cleanupTempRefs() } catch { /* ignore */ }
    }, 60 * 60 * 1000)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearInterval(timer)
  }, 'image-workbench: temp cleanup')

  const cfg = getConfig()
  const pub = publicConfig(cfg)
  log(ctx, 'info', `图片创作工作台已加载 · ${cfg.providers[cfg.activeProvider]?.model || '未配置模型'} · ${pub.providers[cfg.activeProvider]?.hasKey ? '已配置 Key' : '未配置 Key'}`)
}

export const __test = {
  IMAGE_GENERATE_PARAMS, LIBRARY_PARAMS, ROLE_PARAMS, normalizeToolArgs,
}
