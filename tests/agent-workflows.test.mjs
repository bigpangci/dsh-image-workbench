import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { apply, __test } from '../lib/index.js'
import { createHandler } from '../lib/http.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { findHistory, getJob } from '../lib/engine.js'
import { getEntry } from '../lib/library.js'
import { createProject } from '../lib/projects.js'
import { previewRoleConsistency, startRoleConsistencyJob } from '../lib/role-actions.js'
import { addRoleRef, createRole, getRole, scoreConsistencyResult } from '../lib/roles.js'
import { listTasks, saveTask } from '../lib/tasks.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withMock(fn) {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    await fn({ dir, mock })
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
}

async function withPluginTools(fn) {
  const tools = []
  const effects = []
  const ctx = {
    credentials: null,
    effect(fn2) { const dispose = fn2(); if (typeof dispose === 'function') effects.push(dispose) },
    tools: { register(def) { tools.push(def); return () => {} } },
    webServer: { register() { return () => {} } },
    logger: { info() {}, warn() {}, error() {} },
  }
  try {
    apply(ctx)
    await fn({ tools, tool: (name) => tools.find((t) => t.name === name) })
  } finally {
    for (const dispose of effects.reverse()) {
      try { dispose() } catch { /* ignore */ }
    }
  }
}

async function execJson(tool, args) {
  return JSON.parse(await tool.execute(args || {}, {}))
}

async function withServer(fn) {
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base })
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('workbench context syncs through HTTP and workbench_context tool', async () => {
  const dir = makeTempRoot()
  try {
    await withServer(async ({ base }) => {
      const saved = await fetch(`${base}/api/image-workbench/context`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          workspace: 'create', mode: 'edit', prompt: '把背景改成海边', requirement: '保持人物不变',
          aspect: '1:1', resolution: '2K', count: 1,
          refs: [{ type: 'upload', role: 'base', label: '原图' }],
          selectedRole: { id: 'role-x', name: '角色甲', appearance: '银发' },
          recentResult: { id: 'img-x', prompt: '旧结果', files: ['2026-01/x.png'] },
        }),
      }).then((r) => r.json())
      assert.equal(saved.ok, true)
      assert.equal(saved.context.prompt, '把背景改成海边')
      assert.equal(saved.context.selectedRole.name, '角色甲')
      const got = await fetch(`${base}/api/image-workbench/context`).then((r) => r.json())
      assert.equal(got.context.mode, 'edit')
      assert.equal(got.context.refs[0].label, '原图')
    })
    await withPluginTools(async ({ tool }) => {
      const names = ['role_manage', 'asset_manage', 'image_batch_generate', 'workbench_context', 'image_generate'].map((n) => tool(n) && tool(n).name)
      assert.deepEqual(names, ['role_manage', 'asset_manage', 'image_batch_generate', 'workbench_context', 'image_generate'])
      const text = await tool('workbench_context').execute({}, {})
      assert.match(text, /把背景改成海边/)
      assert.match(text, /角色甲/)
      assert.match(text, /旧结果/)
    })
  } finally {
    cleanupRoot(dir)
  }
})

test('normalizeToolArgs preserves multi-role refIds, roleMain and description', () => {
  const normalized = __test.normalizeToolArgs({
    prompt: '双人同框',
    mode: 'character',
    references: [
      { type: 'role', roleId: 'role-a', refIds: ['ref-1', 'ref-2'], roleMain: true, description: '保持银发', role: 'character' },
      { category: 'outfits', id: 'outfit-1', role: 'outfit' },
    ],
  })
  assert.equal(normalized.refs.length, 2)
  assert.equal(normalized.refs[0].type, 'role')
  assert.deepEqual(normalized.refs[0].refIds, ['ref-1', 'ref-2'])
  assert.equal(normalized.refs[0].roleMain, true)
  assert.equal(normalized.refs[0].description, '保持银发')
  assert.equal(normalized.refs[0].role, 'character')
  assert.equal(normalized.refs[1].type, 'library')
  assert.throws(() => __test.normalizeToolArgs({ prompt: '旧版设定图', mode: 'sheet' }), (e) => e.status === 400)
})

test('role reference type updates work over HTTP', async () => {
  const dir = makeTempRoot()
  try {
    await withServer(async ({ base }) => {
      const role = createRole({ name: '类型更新角色', appearance: '银发少女' })
      const withRef = addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
      const refId = withRef.refs[0].id
      const single = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/refs/${encodeURIComponent(refId)}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refRole: '服装' }),
      })
      assert.equal(single.status, 200)
      const one = await single.json()
      assert.equal(one.role.refs[0].refRole, '服装')
      const batch = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/refs`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ updates: [{ refId, refRole: '姿势' }] }),
      })
      assert.equal(batch.status, 200)
      const many = await batch.json()
      assert.equal(many.role.refs[0].refRole, '姿势')
    })
  } finally { cleanupRoot(dir) }
})

test('workbench context is isolated per DSH session', async () => {
  await withServer(async ({ base }) => {
    const post = (sessionId, prompt) => fetch(`${base}/api/image-workbench/context`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId, workspace: 'create', mode: 'generate', prompt, aspect: '1:1', resolution: '2K', count: 1 }),
    }).then((r) => r.json())
    const a = await post('session-a', 'A 会话的提示词')
    const b = await post('session-b', 'B 会话的提示词')
    assert.equal(a.sessionId, 'session-a')
    assert.equal(b.sessionId, 'session-b')
    const gotA = await fetch(`${base}/api/image-workbench/context?session=session-a`).then((r) => r.json())
    const gotB = await fetch(`${base}/api/image-workbench/context?session=session-b`).then((r) => r.json())
    assert.equal(gotA.context.prompt, 'A 会话的提示词')
    assert.equal(gotB.context.prompt, 'B 会话的提示词')
  })
  await withPluginTools(async ({ tool }) => {
    const contextTool = tool('workbench_context')
    const textA = await contextTool.execute({}, { agent: { id: 'session-a' } })
    const textB = await contextTool.execute({}, { agent: { id: 'session-b' } })
    assert.match(textA, /A 会话的提示词/)
    assert.doesNotMatch(textA, /B 会话的提示词/)
    assert.match(textB, /B 会话的提示词/)
    assert.doesNotMatch(textB, /A 会话的提示词/)
  })
})

test('agent role, asset, and batch tools operate end to end', async () => {
  await withMock(async ({ mock }) => {
    // 本用例验证无确认的底层工具链路；确认策略另有专门用例覆盖。
    updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: false } })
    await withPluginTools(async ({ tool }) => {
  const roleManage = tool('role_manage')
  const assetManage = tool('asset_manage')
  const batchTool = tool('image_batch_generate')

  const created = await execJson(roleManage, {
    action: 'create',
    patch: { name: '工具角色', appearance: '银发红瞳的少女', face: '鹅蛋脸', fixed: '红瞳不可改变' },
  })
  assert.equal(created.ok, true)
  const roleId = created.role.id

  const updated = await execJson(roleManage, { action: 'update', id: roleId, patch: { hair: '银白长发' }, note: '补充发型' })
  assert.equal(updated.role.hair, '银白长发')
  const listed = await execJson(roleManage, { action: 'list', query: '工具角色' })
  assert.ok(listed.roles.some((r) => r.id === roleId))

  const generated = await execJson(roleManage, { action: 'generate', id: roleId, kind: 'portrait' })
  assert.equal(generated.ok, true)
  assert.equal(generated.kind, 'role-generate')
  assert.equal(generated.status, 'done')
  assert.equal(generated.role.refs.some((r) => r.label === '头像'), true)
  assert.ok(generated.roleId)
  assert.ok(Number.isFinite(generated.elapsedMs))
  assert.ok(generated.prompt.includes('红瞳不可改变'))
  assert.equal(generated.promptDisplayLimit, 400)
  assert.equal(typeof generated.promptDisplayTruncated, 'boolean')
  assert.match(generated.promptNote, /不代表生成时被截断/)
  assert.equal(Object.hasOwn(generated, 'promptTruncated'), false)
  assert.equal(generated.job, undefined)
  const historyId = generated.historyId
  assert.ok(historyId)
  assert.ok(generated.file)

  const consistency = await execJson(roleManage, {
    action: 'consistency', id: roleId, prompts: ['室内看镜头', '雨夜街道'],
  })
  assert.equal(consistency.ok, true)
  assert.equal(consistency.historyIds.length, 2)
  assert.equal(consistency.job, undefined)
  assert.ok(consistency.role.version)

  const refAdded = await execJson(roleManage, {
    action: 'addRefFromHistory', id: roleId, historyId, label: '生成头像参考', refRole: '脸部', primary: false,
  })
  assert.equal(refAdded.ok, true)
  assert.equal(refAdded.role.refs.length, 2)

  const detailed = await execJson(roleManage, { action: 'generate', id: roleId, kind: 'portrait', includeDetails: true })
  assert.equal(detailed.ok, true)
  assert.equal(detailed.job.kind, 'role-generate')
  assert.equal(Array.isArray(detailed.role.versions), true)
  const roleLibrary = tool('role_library')
  const roleDetail = await roleLibrary.execute({ id: roleId }, {})
  assert.match(roleDetail, /\[refId: /)
  assert.match(roleDetail, /类型：脸部/)
  assert.match(roleDetail, /refIds/)

  const extracted = await execJson(assetManage, {
    action: 'extract', historyId, type: 'outfit', name: '工具提取服饰', background: 'transparent',
  })
  assert.equal(extracted.ok, true)
  assert.ok(extracted.entry && getEntry(extracted.entry.category, extracted.entry.id))

  const saved = await execJson(assetManage, { action: 'saveHistory', historyId, category: 'poses', name: '工具保存姿势' })
  assert.equal(saved.ok, true)
  assert.equal(saved.entry.category, 'poses')

  const batchStarted = await execJson(batchTool, {
    tasks: [
      { prompt: '批量猫一', aspect: '1:1' },
      { prompt: '批量猫二', aspect: '3:4' },
    ],
  })
  assert.equal(batchStarted.ok, true)
  assert.ok(batchStarted.jobId)
  assert.equal(batchStarted.prompts, undefined)
  assert.equal(batchStarted.items.length, 2)
  const batchJob = await waitForJob(getJob, batchStarted.jobId)
  assert.equal(batchJob.status, 'done')
  assert.equal(batchJob.kind, 'batch-generate')
  assert.equal(batchJob.prompts.length, 2)
  assert.equal(batchJob.items.filter((it) => it.status === 'done').length, 2)
  assert.equal(mock.requests.length, 1 + 2 + 1 + 1 + 2)
  assert.ok(listTasks(50).some((task) => task.id === batchStarted.jobId && task.prompts.length === 2))

  const outfitRole = await execJson(roleManage, {
    action: 'create',
    patch: { name: '换装角色', appearance: '银发少女', face: '鹅蛋脸', hair: '银白长发', defaultOutfit: '黑色皮质飞行夹克', locks: ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'] },
  })
  await execJson(roleManage, { action: 'addRef', id: outfitRole.role.id, dataUrl, label: '头像', refRole: '头像', primary: true })
  const imageTool = tool('image_generate')
  const outfitPreview = await imageTool.execute({
    dryRun: true,
    mode: 'character',
    prompt: '站在白色摄影棚中，给角色换上白色衬衫配深色背带裙',
    references: [{ type: 'role', roleId: outfitRole.role.id, roleOverride: { outfit: '白色衬衫配深色背带裙' } }],
  }, {})
  assert.equal(outfitPreview.ok, true)
  assert.equal(outfitPreview.mode, 'character')
  assert.ok(outfitPreview.apiPrompt.includes('服装改为：白色衬衫配深色背带裙'))
  assert.equal(outfitPreview.apiPrompt.includes('黑色皮质飞行夹克'), false)
  assert.equal(outfitPreview.apiPrompt.includes('服装（必须保持）'), false)
    })
  })
})

test('image_generate and image_batch_generate inherit project shot prompt, outfit and refs via shotId', async () => {
  await withMock(async ({ mock }) => {
    updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: true } })
    const role = createRole({ name: '镜头角色', appearance: '银发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const project = createProject({
      name: '逐镜换装项目',
      characterIds: [role.id],
      outfitMode: 'text',
      outfit: '项目默认黑风衣',
      shots: [
        { id: 'shot-a', title: '街角', prompt: '雨夜街角撑伞回头', mode: 'character', aspect: '16:9', style: 'film', outfitMode: 'text', outfit: '红色雨衣' },
        { id: 'shot-b', title: '天台', description: '天台边缘，城市灯光', mode: 'character', aspect: '3:4', outfitMode: 'inherit' },
      ],
    })

    const inherited = __test.normalizeToolArgs({ shotId: 'shot-a' })
    assert.equal(inherited.prompt, '雨夜街角撑伞回头')
    assert.equal(inherited.mode, 'character')
    assert.equal(inherited.aspect, '16:9')
    assert.equal(inherited.style, 'film')
    assert.equal(inherited.projectId, project.id)
    assert.equal(inherited.shotId, 'shot-a')
    assert.equal(inherited.refs.length, 1)
    assert.equal(inherited.refs[0].type, 'role')
    assert.equal(inherited.refs[0].roleId, role.id)
    assert.ok(inherited.inheritedFrom.includes('shot.prompt'))
    assert.ok(inherited.inheritedFrom.includes('shot.refs'))
    const overridden = __test.normalizeToolArgs({ shotId: 'shot-a', prompt: '自定义画面', requirement: '自定义要求', aspect: '1:1' })
    assert.equal(overridden.prompt, '自定义画面')
    assert.equal(overridden.requirement, '自定义要求')
    assert.equal(overridden.aspect, '1:1')
    assert.equal(overridden.style, 'film')
    assert.throws(() => __test.normalizeToolArgs({ shotId: 'missing-shot' }), (e) => e.status === 404)

    await withPluginTools(async ({ tool }) => {
      const gen = tool('image_generate')
      const dry = await gen.execute({ shotId: 'shot-a', dryRun: true }, {})
      assert.equal(dry.ok, true)
      assert.equal(dry.dryRun, true)
      assert.equal(dry.shotId, 'shot-a')
      assert.equal(dry.projectId, project.id)
      assert.match(dry.fullPrompt, /雨夜街角撑伞回头/)
      assert.match(dry.apiPrompt, /红色雨衣/)
      assert.equal(typeof dry.budget.outputAmount, 'number')
      assert.deepEqual(JSON.parse(JSON.stringify(dry)), dry)
      assert.equal(mock.requests.length, 0)

      const pending = await gen.execute({ shotId: 'shot-a' }, {})
      assert.equal(pending.ok, false)
      assert.equal(pending.pending, true)
      assert.ok(pending.confirmToken)
      assert.equal(pending.shotId, 'shot-a')
      assert.match(pending.apiPrompt, /红色雨衣/)
      assert.equal(mock.requests.length, 0)
      const done = await gen.execute({ shotId: 'shot-a', confirmToken: pending.confirmToken }, {})
      assert.equal(done.ok, true)
      assert.equal(done.shotId, 'shot-a')
      assert.equal(done.projectId, project.id)
      assert.equal(mock.requests.length, 1)
      assert.match(mock.requests[0].body.prompt, /雨夜街角撑伞回头/)
      assert.match(mock.requests[0].body.prompt, /红色雨衣/)
      assert.equal(findHistory(done.id).shotId, 'shot-a')

      const missing = await gen.execute({ shotId: 'missing-shot' }, {})
      assert.equal(missing.ok, false)
      assert.match(missing.message, /分镜镜头不存在/)

      const batch = tool('image_batch_generate')
      const tasks = [{ shotId: 'shot-a' }, { shotId: 'shot-b', prompt: '天台改词' }]
      const pendingBatch = JSON.parse(await batch.execute({ tasks }, {}))
      assert.equal(pendingBatch.pending, true)
      assert.equal(pendingBatch.prompts.length, 2)
      assert.equal(pendingBatch.prompts[0].shotId, 'shot-a')
      assert.equal(pendingBatch.prompts[0].prompt, '雨夜街角撑伞回头')
      assert.match(pendingBatch.prompts[0].apiPrompt, /红色雨衣/)
      assert.equal(pendingBatch.prompts[1].shotId, 'shot-b')
      assert.equal(pendingBatch.prompts[1].prompt, '天台改词')
      assert.match(pendingBatch.prompts[1].apiPrompt, /项目默认黑风衣/)
      assert.equal(mock.requests.length, 1)

      const batchDone = JSON.parse(await batch.execute({ tasks, confirmToken: pendingBatch.confirmToken, wait: true }, {}))
      assert.equal(batchDone.ok, true)
      assert.equal(batchDone.job.status, 'done')
      assert.equal(batchDone.job.items.length, 2)
      assert.equal(mock.requests.length, 3)
      const sentPrompts = mock.requests.slice(1).map((r) => r.body.prompt)
      assert.ok(sentPrompts.some((p) => /红色雨衣/.test(p)))
      assert.ok(sentPrompts.some((p) => /项目默认黑风衣/.test(p) && /天台改词/.test(p)))
      assert.equal(findHistory(batchDone.job.items[0].historyId).shotId, 'shot-a')
      assert.equal(findHistory(batchDone.job.items[1].historyId).shotId, 'shot-b')
    })
  })
})

test('generate_project_shots previews project shots, confirms once and submits a batch job', async () => {
  await withMock(async ({ mock }) => {
    updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: true } })
    await withPluginTools(async ({ tool }) => {
      const project = createProject({
        name: '项目套图',
        styleKeywords: '雨夜霓虹',
        outfitMode: 'text',
        outfit: '项目黑风衣',
        shots: [
          { id: 'shot-p1', title: '街角', prompt: '雨夜街角撑伞', mode: 'free', aspect: '16:9', outfitMode: 'text', outfit: '红色雨衣' },
          { id: 'shot-p2', title: '天台', prompt: '天台夜景', mode: 'free', aspect: '3:4', outfitMode: 'inherit' },
          { id: 'shot-p3', title: '已定稿', prompt: '已完成的镜头', mode: 'free', status: 'done' },
        ],
      })
      const shotsTool = tool('generate_project_shots')
      assert.ok(shotsTool)
      const pending = JSON.parse(await shotsTool.execute({ projectId: project.id }, {}))
      assert.equal(pending.ok, false)
      assert.equal(pending.pending, true)
      assert.equal(pending.requiresConfirmation, true)
      assert.equal(pending.action, 'generate_project_shots')
      assert.ok(pending.confirmToken)
      assert.equal(pending.count, 2)
      assert.equal(pending.total, 2)
      assert.deepEqual(pending.shotIds, ['shot-p1', 'shot-p2'])
      assert.equal(pending.prompts.length, 2)
      const p1 = pending.prompts[0]
      assert.equal(p1.shotId, 'shot-p1')
      assert.equal(p1.title, '街角')
      assert.equal(p1.outfit, '红色雨衣')
      assert.match(p1.apiPrompt, /雨夜街角撑伞/)
      assert.match(p1.apiPrompt, /红色雨衣/)
      assert.equal(p1.maxChars, 300)
      assert.equal(p1.promptChars <= 300, true)
      assert.equal(p1.prompt, undefined)
      assert.equal(p1.fullPrompt, undefined)
      assert.equal(p1.cost.known, true)
      assert.equal(typeof p1.cost.amount, 'number')
      assert.equal(pending.prompts[1].outfit, '项目黑风衣')
      assert.match(pending.prompts[1].apiPrompt, /项目黑风衣/)
      assert.equal(pending.budget.known, true)
      assert.equal(mock.requests.length, 0)
      const meta = shotsTool.output.presentationMeta({}, JSON.stringify(pending))
      assert.equal(meta.workbenchTool, 'generate_project_shots')
      assert.equal(meta.count, 2)
      assert.equal(meta.prompts.length, 2)

      const fullPending = JSON.parse(await shotsTool.execute({ projectId: project.id, compact: false }, {}))
      assert.equal(fullPending.pending, true)
      assert.equal(fullPending.prompts[0].prompt, '雨夜街角撑伞')
      assert.match(fullPending.prompts[0].fullPrompt, /雨夜街角撑伞/)
      assert.equal(mock.requests.length, 0)

      const done = JSON.parse(await shotsTool.execute({
        projectId: project.id, confirmToken: pending.confirmToken, wait: true,
      }, {}))
      assert.equal(done.ok, true)
      assert.equal(done.action, 'generate_project_shots')
      assert.equal(done.job.status, 'done')
      assert.equal(done.job.kind, 'batch-generate')
      assert.equal(done.job.items.length, 2)
      assert.equal(done.shotIds.length, 2)
      assert.equal(mock.requests.length, 2)
      const sent = mock.requests.map((r) => r.body.prompt)
      assert.ok(sent.some((p) => /红色雨衣/.test(p)))
      assert.ok(sent.some((p) => /项目黑风衣/.test(p)))
      assert.equal(findHistory(done.job.items[0].historyId).shotId, 'shot-p1')
      assert.equal(findHistory(done.job.items[1].historyId).shotId, 'shot-p2')

      const reused = JSON.parse(await shotsTool.execute({ projectId: project.id, confirmToken: pending.confirmToken }, {}))
      assert.equal(reused.ok, false)
      assert.match(reused.error, /过期|不存在/)

      const subset = JSON.parse(await shotsTool.execute({ projectId: project.id, shotIds: ['shot-p2'] }, {}))
      assert.equal(subset.pending, true)
      assert.deepEqual(subset.shotIds, ['shot-p2'])
      const badShot = JSON.parse(await shotsTool.execute({ projectId: project.id, shotIds: ['missing-shot'] }, {}))
      assert.equal(badShot.ok, false)
      assert.match(badShot.error, /镜头不存在/)
      const noProject = JSON.parse(await shotsTool.execute({ projectId: 'missing-project' }, {}))
      assert.equal(noProject.ok, false)
      assert.match(noProject.error, /项目不存在/)

      updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: false } })
      const direct = JSON.parse(await shotsTool.execute({ projectId: project.id, shotIds: ['shot-p2'], wait: true }, {}))
      assert.equal(direct.ok, true)
      assert.equal(direct.job.status, 'done')
      assert.equal(mock.requests.length, 3)
    })
  })
})

test('agent confirmation policy applies to role, asset, and batch tools', async () => {
  await withMock(async ({ mock }) => {
    await withPluginTools(async ({ tool }) => {
  updateConfig({ defaults: { agentConfirmBeforeGenerate: true } })
  const roleManage = tool('role_manage')
  const assetManage = tool('asset_manage')
  const batchTool = tool('image_batch_generate')

  const created = await execJson(roleManage, { action: 'create', patch: { name: '确认工具角色', appearance: '黑发少女' } })
  const roleId = created.role.id

  const pendingRole = await execJson(roleManage, { action: 'generate', id: roleId, kind: 'portrait' })
  assert.equal(pendingRole.requiresConfirmation, true)
  assert.ok(pendingRole.confirmToken)
  assert.ok(pendingRole.apiPrompt.includes('黑发少女'))
  assert.equal(mock.requests.length, 0)
  const roleDone = await execJson(roleManage, { action: 'generate', id: roleId, kind: 'portrait', confirmToken: pendingRole.confirmToken })
  assert.equal(roleDone.ok, true)
  assert.equal(mock.requests.length, 1)
  const historyId = roleDone.historyId
  assert.ok(historyId)

  const pendingAsset = await execJson(assetManage, { action: 'extract', historyId, type: 'outfit' })
  assert.equal(pendingAsset.requiresConfirmation, true)
  assert.ok(pendingAsset.confirmToken)
  assert.equal(mock.requests.length, 1)
  const assetDone = await execJson(assetManage, { action: 'extract', historyId, type: 'outfit', confirmToken: pendingAsset.confirmToken })
  assert.equal(assetDone.ok, true)
  assert.equal(mock.requests.length, 2)

  const tasks = [{ prompt: '批量确认一' }, { prompt: '批量确认二' }]
  const dryBatch = await execJson(batchTool, { tasks, dryRun: true })
  assert.equal(dryBatch.ok, true)
  assert.equal(dryBatch.dryRun, true)
  assert.equal(dryBatch.prompts.length, 2)
  assert.equal(dryBatch.prompts[0].fullPrompt, undefined)
  assert.ok(Array.isArray(dryBatch.prompts[0].warnings))
  assert.equal(dryBatch.confirmation, 'native-or-token')
  assert.equal(mock.requests.length, 2)
  const pendingBatch = await execJson(batchTool, { tasks })
  assert.equal(pendingBatch.requiresConfirmation, true)
  assert.equal(pendingBatch.prompts.length, 2)
  assert.equal(pendingBatch.prompts[0].fullPrompt, undefined)
  assert.ok(Array.isArray(pendingBatch.prompts[0].warnings))
  assert.equal(mock.requests.length, 2)
  const batchDone = await execJson(batchTool, { tasks, confirmToken: pendingBatch.confirmToken, wait: true })
  assert.equal(batchDone.ok, true)
  assert.equal(batchDone.kind, 'batch-generate')
  assert.equal(batchDone.status, 'done')
  assert.equal(batchDone.items.length, 2)
  assert.equal(batchDone.historyIds.length, 2)
  assert.equal(batchDone.job.kind, 'batch-generate')
  assert.equal(batchDone.job.status, 'done')
  assert.equal(batchDone.job.prompts, undefined)
  assert.ok(Array.isArray(batchDone.items[0].warnings))
  assert.equal(mock.requests.length, 4)

  const batchAgain = await execJson(batchTool, { tasks, confirmToken: pendingBatch.confirmToken })
  assert.equal(batchAgain.ok, false)
  assert.match(batchAgain.error, /过期|不存在/)
    })
  })
})

test('consistency workflow supports custom scenes, per-image scoring, version tracking and merge rerun', async () => {
  await withMock(async () => {
    const role = createRole({ name: '评分角色', appearance: '银发少女', fixed: '银发不可改变' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })

    const prep = previewRoleConsistency(role.id, { prompts: ['室内看镜头', '雨夜街道'] })
    assert.equal(prep.preview.count, 2)
    assert.ok(prep.preview.roleVersion)
    const started = startRoleConsistencyJob(role.id, { prepared: prep.prep })
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    let after = getRole(role.id)
    assert.equal(after.consistency.results.length, 2)
    assert.equal(after.consistency.version, prep.preview.roleVersion)
    assert.equal(after.consistency.results.every((r) => r.score === null && Array.isArray(r.problems)), true)

    after = scoreConsistencyResult(role.id, {
      index: 0, score: 82, problems: ['脸型漂移', '发型变化'], note: '脸部略漂移',
    })
    assert.equal(after.consistency.score, 82)
    assert.equal(after.consistency.results[0].score, 82)
    assert.deepEqual(after.consistency.results[0].problems, ['脸型漂移', '发型变化'])
    assert.equal(after.consistency.results[0].note, '脸部略漂移')

    await withServer(async ({ base }) => {
      const res = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/consistency/result`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ historyId: after.consistency.results[1].historyId, score: 38, problems: ['服装变化'], note: '服装变了' }),
      }).then((r) => r.json())
      assert.equal(res.ok, true)
      assert.equal(res.role.consistency.score, 60)
      assert.equal(res.role.consistency.results[1].score, 38)
    })

    const rerun = previewRoleConsistency(role.id, { prompts: ['新场景：海边奔跑'], merge: true })
    const rerunStarted = startRoleConsistencyJob(role.id, { prepared: rerun.prep })
    const rerunJob = await waitForJob(getJob, rerunStarted.jobId)
    assert.equal(rerunJob.status, 'done')
    after = getRole(role.id)
    assert.equal(after.consistency.results.length, 3)
    assert.equal(after.consistency.results[0].score, 82)
    assert.equal(after.consistency.results[1].score, 38)
    assert.equal(after.consistency.results[2].prompt, '新场景：海边奔跑')
    assert.equal(after.consistency.results[2].score, null)
    assert.equal(after.consistency.score, 60)
    assert.match(after.consistency.note, /重新生成 1 张/)
  })
})

test('full backup exports and restores persistent task records', async () => {
  const dir1 = makeTempRoot()
  let zip = null
  try {
    saveTask({
      id: 'task-backup-1', kind: 'generate', mode: 'free', status: 'done', stage: '完成',
      createdAt: Date.now() - 1000, finishedAt: Date.now(), prompt: '备份任务提示词',
      fullPrompt: '完整备份提示词', apiPrompt: '实际备份提示词',
      prompts: [{ index: 0, prompt: '备份任务提示词', fullPrompt: '完整备份提示词', apiPrompt: '实际备份提示词' }],
      items: [{ index: 0, historyId: 'img-backup-1', status: 'done', filePath: '', error: '', result: null }],
    })
    await withServer(async ({ base }) => {
      const res = await fetch(`${base}/api/image-workbench/backup/export?full=1`)
      assert.equal(res.status, 200)
      zip = Buffer.from(await res.arrayBuffer())
    })
  } finally {
    cleanupRoot(dir1)
  }
  assert.ok(zip)
  const dir2 = makeTempRoot()
  try {
    await withServer(async ({ base }) => {
      const imported = await fetch(`${base}/api/image-workbench/backup/import`, {
        method: 'POST', headers: { 'content-type': 'application/zip' }, body: zip,
      }).then((r) => r.json())
      assert.equal(imported.ok, true)
      assert.ok(imported.tasksImported >= 1)
      const task = await fetch(`${base}/api/image-workbench/job?id=task-backup-1`).then((r) => r.json())
      assert.equal(task.id, 'task-backup-1')
      assert.equal(task.prompt, '备份任务提示词')
      assert.equal(task.apiPrompt, '实际备份提示词')
      assert.ok(listTasks(20).some((row) => row.id === 'task-backup-1'))
    })
  } finally {
    cleanupRoot(dir2)
  }
})
