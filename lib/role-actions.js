/**
 * 角色库与生图引擎的联动动作：
 *   - 生成角色三视图（写入历史，并把结果加入角色参考图）
 *   - 运行角色一致性测试（生成 2 张测试图，交给用户评分）
 *
 * 都需要已配置可用的生图 Provider（Seedream 5.5）；调用会计费，由 UI 明确提示。
 */
import { readFileSync } from 'node:fs'

import { planGeneration, runOne } from './engine.js'
import { outputAbs } from './history.js'
import { mimeOf, sniffImage } from './library.js'
import {
  addRoleRef, getRole, recordConsistency,
} from './roles.js'

const THREE_VIEW_PROMPT = '生成角色三视图设定图：正面、侧面、背面，全身，中性站姿，纯白背景，保持角色长相、发型、服装和标志性特征一致，不添加无关场景元素。'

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

function requireRoleWithRefs(roleId) {
  const role = getRole(roleId)
  if (!role) throw Object.assign(new Error(`角色不存在：${String(roleId)}`), { status: 404 })
  if (!role.refs || role.refs.length === 0) {
    throw Object.assign(new Error('角色还没有参考图：请先上传至少一张参考图'), { status: 400 })
  }
  return role
}

/** 生成三视图并加入角色参考图（会生成新版本）。 */
export async function generateRoleThreeView(roleId, { signal } = {}) {
  const role = requireRoleWithRefs(roleId)
  const plan = planGeneration({
    mode: 'sheet',
    prompt: THREE_VIEW_PROMPT,
    refs: roleRefsForGeneration(role, 3),
    aspect: '3:4',
    resolution: '1K',
    count: 1,
  })
  const record = await runOne(plan, { signal })
  const rel = record.files && record.files[0]
  const abs = rel ? outputAbs(rel) : null
  if (!abs) throw Object.assign(new Error('三视图已生成，但找不到输出文件'), { status: 500 })
  const buf = readFileSync(abs)
  const ext = sniffImage(buf) || '.png'
  const dataUrl = `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
  const updated = addRoleRef(role.id, {
    dataUrl,
    name: 'three-view.png',
    label: '三视图',
    refRole: '三视图',
    primary: false,
    note: '生成三视图',
  })
  return { role: updated, historyId: record.id, file: rel }
}

/** 生成一致性测试图；结果记录在 role.consistency.results，等待用户评分。 */
export async function runRoleConsistency(roleId, { prompts, signal } = {}) {
  const role = requireRoleWithRefs(roleId)
  const tests = Array.isArray(prompts) && prompts.length
    ? prompts.slice(0, 3).map((p) => String(p).slice(0, 500)).filter(Boolean)
    : CONSISTENCY_PROMPTS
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
