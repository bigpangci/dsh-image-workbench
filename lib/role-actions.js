/**
 * 角色库与生图引擎的联动动作：
 *   - 生成角色三视图（写入历史，并把结果加入角色参考图）
 *   - 运行角色一致性测试（生成 2 张测试图，交给用户评分）
 *
 * 都需要已配置可用的生图 Provider（Seedream 5.5）；调用会计费，由 UI 明确提示。
 */
import { readFileSync } from 'node:fs'

import { planGeneration, runOne, startTaskJob } from './engine.js'
import { outputAbs } from './history.js'
import { mimeOf, sniffImage } from './library.js'
import {
  addRoleRef, getRole, recordConsistency, roleRefDescription,
} from './roles.js'

const THREE_VIEW_PROMPT = '生成角色三视图设定图：正面、侧面、背面，全身，中性站姿，纯白背景，保持角色长相、发型、服装和标志性特征一致，不添加无关场景元素。'
const PORTRAIT_PROMPT = '角色设定参考图：正面半身肖像，自然站姿，中性光线，纯色浅灰背景，清晰展示脸部、发型、服装和标志性特征，保持角色设定一致。'
const EXPRESSION_PROMPT = '生成角色表情设定图：3×2 六宫格，同一角色的正面胸像，分别展示开心、生气、惊讶、害羞、难过、平静六种表情，统一光线、服装、发型和背景，保持角色长相与标志性特征一致，格子整齐排列。'

const ROLE_IMAGE_KINDS = {
  portrait: {
    label: '初始参考图',
    refRole: '脸部',
    fileName: 'portrait.png',
    note: '生成初始参考图',
    prompt: PORTRAIT_PROMPT,
    mode: 'character',
  },
  threeView: {
    label: '三视图',
    refRole: '三视图',
    fileName: 'three-view.png',
    note: '生成三视图',
    prompt: THREE_VIEW_PROMPT,
    mode: 'sheet',
  },
  expression: {
    label: '表情组',
    refRole: '表情',
    fileName: 'expression-sheet.png',
    note: '生成表情组',
    prompt: EXPRESSION_PROMPT,
    mode: 'sheet',
  },
}

const CONSISTENCY_PROMPTS = [
  '角色半身肖像，室内自然光，看镜头，表情自然放松',
  '角色全身站在雨夜城市街道上，自然站姿，霓虹灯光，夜景氛围',
]

function roleRefsForGeneration(role, limit = 3) {
  const refs = (role.refs || []).slice().sort((a, b) => Number(b.primary) - Number(a.primary)).slice(0, limit)
  return refs.map((ref) => ({
    type: 'role',
    roleId: role.id,
    refId: ref.id,
    role: 'character',
    label: role.name,
    name: role.name,
  }))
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

function promptWithRoleSetting(role, basePrompt) {
  const setting = roleRefDescription(role)
  return setting ? `${basePrompt}\n角色设定：${setting}` : basePrompt
}

function buildRoleImagePlan(roleId, kind = 'threeView') {
  const kindKey = Object.hasOwn(ROLE_IMAGE_KINDS, kind) ? kind : 'threeView'
  const spec = ROLE_IMAGE_KINDS[kindKey]
  const role = requireRoleForGeneration(roleId)
  const refs = roleRefsForGeneration(role, 3)
  const plan = planGeneration({
    mode: refs.length ? spec.mode : 'free',
    prompt: promptWithRoleSetting(role, spec.prompt),
    refs,
    aspect: '3:4',
    resolution: '1K',
    count: 1,
  })
  return { role, spec, kind: kindKey, plan }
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
    note: spec.note,
  })
  return { role: updated, historyId: record.id, file: rel }
}

/**
 * 按角色设定生成参考图（可完全没有参考图，用文字参数造图；有参考图时自动带入保持一致性）。
 * kind: portrait（初始参考图）/ threeView（三视图）/ expression（表情组）。
 */
export async function generateRoleImage(roleId, { kind = 'threeView', signal } = {}) {
  const prep = buildRoleImagePlan(roleId, kind)
  const record = await runOne(prep.plan, { signal })
  const attached = attachRoleImageRef(prep.role, prep.spec, record)
  return { ...attached, kind: prep.kind }
}

/** 创建角色参考图后台 job，返回 { jobId, kind, roleId }。 */
export function startRoleGenerationJob(roleId, { kind = 'threeView' } = {}) {
  const prep = buildRoleImagePlan(roleId, kind)
  const jobId = startTaskJob({
    kind: 'role-generate',
    mode: 'role',
    count: 1,
    roleId: prep.role.id,
    roleKind: prep.kind,
    stage: `生成${prep.spec.label}`,
    task: async ({ signal, onProgress }) => {
      const record = await runOne(prep.plan, { signal, onProgress })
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

/** 创建一致性测试后台 job：每张测试图独立进入并发队列，全部完成后写回角色一致性结果。 */
export function startRoleConsistencyJob(roleId, { prompts } = {}) {
  const role = requireRoleWithRefs(roleId)
  const tests = consistencyPromptList(prompts)
  const refs = roleRefsForGeneration(role, 3)
  const plans = tests.map((prompt) => planGeneration({
    mode: 'character',
    prompt,
    refs,
    aspect: '3:4',
    resolution: '1K',
    count: 1,
  }))
  const results = new Array(tests.length).fill(null)
  const jobId = startTaskJob({
    kind: 'role-consistency',
    mode: 'character',
    count: tests.length,
    roleId: role.id,
    roleKind: 'consistency',
    stage: '一致性测试准备中',
    task: async ({ index, signal, onProgress }) => {
      try {
        const record = await runOne(plans[index], { signal, onProgress })
        results[index] = { historyId: record.id, prompt: tests[index], status: 'done', error: '' }
        return {
          historyId: record.id,
          filePath: `/api/image-workbench/file?h=${encodeURIComponent(record.id)}&i=0`,
        }
      } catch (e) {
        results[index] = {
          historyId: e?.historyId || '',
          prompt: tests[index],
          status: 'failed',
          error: String(e?.message || e),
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
      const updated = recordConsistency(role.id, {
        status: 'pending',
        score: 0,
        note: `已生成 ${okCount} 张测试图，等待人工评分`,
        results: usable,
      })
      const summary = { roleId: updated.id, okCount, results: usable }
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
  const role = requireRoleWithRefs(roleId)
  const tests = consistencyPromptList(prompts)
  const refs = roleRefsForGeneration(role, 3)
  const results = []
  for (const prompt of tests) {
    try {
      const plan = planGeneration({
        mode: 'character',
        prompt,
        refs,
        aspect: '3:4',
        resolution: '1K',
        count: 1,
      })
      const record = await runOne(plan, { signal })
      results.push({ historyId: record.id, prompt, status: 'done', error: '' })
    } catch (e) {
      results.push({ historyId: e?.historyId || '', prompt, status: 'failed', error: String(e?.message || e) })
    }
  }
  const okCount = results.filter((r) => r.historyId && r.status === 'done').length
  if (okCount === 0) {
    const err = new Error(results.find((r) => r.error)?.error || '一致性测试生成失败')
    err.status = 502
    err.results = results
    throw err
  }
  const updated = recordConsistency(role.id, {
    status: 'pending',
    score: 0,
    note: `已生成 ${okCount} 张测试图，等待人工评分`,
    results,
  })
  return { role: updated, results }
}
