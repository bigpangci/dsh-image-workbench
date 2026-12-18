import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { getJob, planGeneration, startJob, runToolGeneration, cancelJob, abortAllJobs } from '../lib/engine.js'
import { readHistory } from '../lib/history.js'
import { outputAbs } from '../lib/history.js'
import { saveTempRef } from '../lib/refs.js'
import { addRoleRef, createRole } from '../lib/roles.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { addShots, createProject } from '../lib/projects.js'

async function withMock(fn) {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    await fn({ dir, mock })
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
}

test('startJob carries project and shot ids into job and history records', async () => {
  await withMock(async () => {
    const project = createProject({ name: '分镜关联项目' })
    const shot = addShots(project.id, [{ title: '镜头 A', prompt: '一只猫', mode: 'free' }]).shots[0]
    const jobId = startJob({ mode: 'free', prompt: '一只猫', projectId: project.id, shotId: shot.id, aspect: '1:1', resolution: '1K', count: 1 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.projectId, project.id)
    assert.equal(job.shotId, shot.id)
    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.projectId, project.id)
    assert.equal(rec.shotId, shot.id)
  })
})

test('startJob: generates and saves output + history', async () => {
  await withMock(async ({ mock }) => {
    const jobId = startJob({ mode: 'free', prompt: '一只猫', aspect: '1:1', resolution: '2K', count: 1 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.completed, 1)
    assert.equal(job.failed, 0)
    assert.equal(job.items.length, 1)
    assert.equal(job.items[0].status, 'done')
    assert.ok(job.items[0].historyId)
    assert.match(job.items[0].filePath, /^\/api\/image-workbench\/file\?h=/)

    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.status, 'done')
    assert.ok(rec.files.length === 1)
    const abs = outputAbs(rec.files[0])
    assert.ok(existsSync(abs))
    assert.equal(rec.apiPrompt.length <= getConfig().defaults.promptMaxChars, true)
    assert.equal(rec.resolution, '2K')
    assert.equal(rec.aspect, '1:1')
    assert.equal(mock.requests.length, 1)
    assert.equal(mock.requests[0].body.size, '2K')
    assert.ok(mock.requests[0].body.prompt.includes('【画幅：1:1】'))
  })
})

test('env API key fallback is used for provider requests', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const prev = process.env.TEST_IWB_ARK_KEY
  try {
    configureMockProvider(mock.baseUrl, { apiKey: '', apiKeyEnv: 'TEST_IWB_ARK_KEY' })
    delete process.env.TEST_IWB_ARK_KEY
    assert.throws(() => planGeneration({ mode: 'free', prompt: '没有 Key' }), /API Key/)
    process.env.TEST_IWB_ARK_KEY = 'env-secret-7777'
    const plan = planGeneration({ mode: 'free', prompt: '用环境变量 Key' })
    assert.equal(plan.providerCfg.apiKey, 'env-secret-7777')
    const rec = await runToolGeneration({ prompt: '用环境变量 Key' })
    assert.equal(rec.status, 'done')
    assert.equal(mock.requests.at(-1).headers.authorization, 'Bearer env-secret-7777')
  } finally {
    if (prev === undefined) delete process.env.TEST_IWB_ARK_KEY
    else process.env.TEST_IWB_ARK_KEY = prev
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('startJob: count 2 produces 2 independent requests and 2 results', async () => {
  await withMock(async ({ mock }) => {
    const jobId = startJob({ mode: 'free', prompt: '两朵花', count: 2 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.completed, 2)
    assert.equal(job.items.length, 2)
    assert.equal(mock.requests.length, 2)
    const ids = new Set(job.items.map((it) => it.historyId))
    assert.equal(ids.size, 2)
  })
})

test('planGeneration validates required slots and refs max', async () => {
  await withMock(async () => {
    assert.throws(() => planGeneration({ mode: 'edit', prompt: '换成红色', refs: [] }), /原图/)
    assert.throws(() => planGeneration({ mode: 'wardrobe', prompt: '换衣服', refs: [] }), /原图/)
    const tmp = saveTempRef({ name: 'a.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const plan = planGeneration({
      mode: 'edit', prompt: '把背景换成海边', requirement: '保持人物红色外套不变',
      refs: [{ type: 'upload', tmpId: tmp.id, role: 'base', label: '原图' }],
    })
    assert.equal(plan.refs.length, 1)
    assert.match(plan.providerRefs[0].dataUri, /^data:image\/png;base64,/)
    assert.ok(plan.fullPrompt.includes('图1'))
    assert.equal(plan.requirement, '保持人物红色外套不变')
    assert.ok(plan.fullPrompt.includes('要求：保持人物红色外套不变'))
  })
})

test('planGeneration expands role references with smart refs and typed prompt hints', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: '四图角色', appearance: '银发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    addRoleRef(role.id, { label: '表情', refRole: '表情', dataUrl })
    addRoleRef(role.id, { label: '转面板', refRole: '转面板', dataUrl })
    const plan = planGeneration({
      mode: 'character', prompt: '站在雨夜街头',
      refs: [{ type: 'role', roleId: role.id, role: 'character' }],
    })
    assert.equal(plan.refs.length, 2)
    assert.deepEqual(plan.refs.map((r) => r.label), ['头像', '全身'])
    assert.equal(plan.requestRefs.length, 2)
    assert.ok(plan.fullPrompt.includes('角色·头像'))
    assert.ok(plan.fullPrompt.includes('严格保持脸型'))
    assert.ok(plan.fullPrompt.includes('角色·全身'))
    assert.equal(plan.fullPrompt.includes('九宫格'), false)
  })
})

test('planGeneration supports multiple roles, main/supporting labels and explicit refIds', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const mainRole = createRole({ name: '主角甲', appearance: '银发少女' })
    const mainRefs = [
      addRoleRef(mainRole.id, { label: '头像', refRole: '头像', dataUrl, primary: true }).refs[0],
      addRoleRef(mainRole.id, { label: '全身', refRole: '全身', dataUrl }).refs[1],
      addRoleRef(mainRole.id, { label: '表情', refRole: '表情', dataUrl }).refs[2],
    ]
    const subRole = createRole({ name: '配角乙', appearance: '黑发少年' })
    addRoleRef(subRole.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(subRole.id, { label: '全身', refRole: '全身', dataUrl })

    const plan = planGeneration({
      mode: 'character', prompt: '两人在咖啡店聊天',
      refs: [
        { type: 'role', roleId: subRole.id, role: 'character', roleMain: false },
        { type: 'role', roleId: mainRole.id, role: 'character', roleMain: true },
      ],
    })
    assert.equal(plan.refs.length, 4)
    assert.ok(plan.fullPrompt.includes('主角「主角甲」'))
    assert.ok(plan.fullPrompt.includes('配角「配角乙」'))
    assert.ok(plan.refs.some((r) => r.roleName === '主角甲' && r.roleMain === true))
    assert.ok(plan.refs.some((r) => r.roleName === '配角乙' && r.roleMain === false))
    assert.ok(plan.refs.every((r) => r.roleId && r.refId && /^v\d+$/.test(r.roleVersion)))

    const explicit = planGeneration({
      mode: 'character', prompt: '只参考指定图',
      refs: [{
        type: 'role', role: 'character', roleId: mainRole.id, roleMain: true,
        refIds: [mainRefs[0].id, mainRefs[2].id],
      }],
    })
    assert.equal(explicit.refs.length, 2)
    assert.deepEqual(explicit.refs.map((r) => r.label), ['头像', '表情'])
    assert.ok(explicit.fullPrompt.includes('主角「主角甲」'))
  })
})

test('runToolGeneration works with upload ref and cancellation rejects', async () => {
  await withMock(async ({ mock }) => {
    const tmp = saveTempRef({ name: 'base.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const rec = await runToolGeneration({
      prompt: '换成蓝色背景',
      mode: 'edit',
      refs: [{ type: 'upload', tmpId: tmp.id, role: 'base' }],
    })
    assert.equal(rec.status, 'done')
    assert.ok(rec.files[0])
    assert.equal(mock.requests.length, 1)
    assert.ok(mock.requests[0].body.image.startsWith('data:image/png;base64,'))
    assert.equal(rec.requestRefs.length, 1)
    assert.equal(rec.requestRefs[0].type, 'upload')
    assert.equal(rec.requestRefs[0].tmpId, tmp.id)

    const ctrl = new AbortController()
    ctrl.abort()
    await assert.rejects(() => runToolGeneration({ prompt: 'x' }, { signal: ctrl.signal }))
  })
})

test('cancelJob aborts an in-flight job', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => new Promise(() => {}))
  configureMockProvider(mock.baseUrl, { concurrency: 1 })
  try {
    const jobId = startJob({ mode: 'free', prompt: 'slow', count: 1 })
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(cancelJob(jobId), true)
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'cancelled')
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('cancelJob counts cancelled items separately from failed ones', async () => {
  const dir = makeTempRoot()
  // 第一张立刻成功，剩余请求挂起，等取消生效。
  let served = 0
  const mock = await startMockArk(() => {
    served += 1
    if (served === 1) return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
    return new Promise(() => {})
  })
  configureMockProvider(mock.baseUrl, { concurrency: 1 })
  try {
    const jobId = startJob({ mode: 'free', prompt: 'partial', count: 3 })
    // 等第一张跑完、第二张开始后再取消。
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(cancelJob(jobId), true)
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.completed, 1)
    assert.equal(job.cancelled, 2)
    // 用户主动取消不应被算成失败。
    assert.equal(job.failed, 0)
    assert.match(job.stage, /已取消/)
    assert.doesNotMatch(job.stage, /失败/)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('http handler: state, config, upload-ref, compose, file endpoints', async () => {
  const dir = makeTempRoot()
  updateConfig({ providers: { 'ark-seedream': { baseUrl: 'https://example.test/api/v3', model: 'ep-test', apiKey: 'secret-9876' } } })
  try {
    const handler = createHandler()
    const http = await import('node:http')
    const server = http.createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
      assert.equal(state.providerId, 'ark-seedream')
      assert.equal(state.config.providers['ark-seedream'].hasKey, true)
      assert.equal(state.config.providers['ark-seedream'].apiKey, '')
      assert.ok(Array.isArray(state.options.modes))
      assert.equal(state.options.modes.length, 5)
      assert.equal(state.options.modes.some((m) => m.id === 'sheet'), false)
      assert.equal(state.options.modes.some((m) => m.id === 'style'), false)
      assert.equal(state.options.modes.some((m) => m.id === 'edit'), true)
      assert.ok(state.options.rolePrompts.assets.portrait.prompt.includes('角色资产·头像'))
      assert.equal(state.options.rolePrompts.consistency.length, 2)

      const cfg = await fetch(`${base}/api/image-workbench/config`).then((r) => r.json())
      assert.equal(cfg.config.providers['ark-seedream'].model, 'ep-test')

      const test = await fetch(`${base}/api/image-workbench/config/test`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ probe: false }),
      }).then((r) => r.json())
      assert.equal(test.ok, true)
      assert.equal(test.kind, 'validate')

      const upload = await fetch(`${base}/api/image-workbench/upload-ref`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'cat.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` }),
      }).then((r) => r.json())
      assert.equal(upload.ok, true)
      assert.ok(upload.ref.id.startsWith('ref-'))
      const fileRes = await fetch(`${base}${upload.ref.urlPath}`)
      assert.equal(fileRes.status, 200)
      assert.equal(fileRes.headers.get('content-type'), 'image/png')
      const bytes = Buffer.from(await fileRes.arrayBuffer())
      assert.equal(bytes.equals(PNG_1X1), true)

      const compose = await fetch(`${base}/api/image-workbench/compose`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'edit', prompt: '换成海边背景', aspect: '16:9',
          refs: [{ type: 'upload', tmpId: upload.ref.id, role: 'base' }],
        }),
      }).then((r) => r.json())
      assert.equal(compose.validation.ok, true)
      assert.ok(compose.fullPrompt.includes('【画幅：16:9】'))
      assert.ok(compose.apiPrompt.length <= 300)

      const bad = await fetch(`${base}/api/image-workbench/compose`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'edit', prompt: 'x', refs: [] }),
      }).then((r) => r.json())
      assert.equal(bad.validation.ok, false)
      assert.ok(bad.validation.errors.length > 0)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  } finally {
    cleanupRoot(dir)
  }
})
