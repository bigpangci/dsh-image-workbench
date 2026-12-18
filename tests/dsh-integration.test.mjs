import test from 'node:test'
import assert from 'node:assert/strict'

import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'
import { apply } from '../lib/index.js'
import { attachDshHost } from '../lib/dsh-jobs.js'
import { getWorkbenchContext, setWorkbenchContext, __resetContextForTest } from '../lib/context.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { getJob, planGeneration, startPlannedJob } from '../lib/engine.js'

function waitForSettled(promise, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout waiting for DSH job')), timeoutMs)
    promise.then((value) => { clearTimeout(timer); resolve(value) }, (err) => { clearTimeout(timer); reject(err) })
  })
}

function makeCtx(extra = {}) {
  const tools = []
  const effects = []
  const ctx = {
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') effects.push(dispose)
    },
    tools: { register(def) { tools.push(def); return () => {} } },
    webServer: { register() { return () => {} } },
    logger: { info() {}, warn() {}, error() {} },
    ...extra,
  }
  return {
    ctx,
    tools,
    tool(name) { return tools.find((t) => t.name === name) },
    dispose() { for (const fn of effects.reverse()) { try { fn() } catch { /* ignore */ } } },
  }
}

test('workbench context persists per session across memory reset', () => {
  const dir = makeTempRoot()
  try {
    setWorkbenchContext({ workspace: 'create', mode: 'edit', prompt: '落盘后的会话提示词', aspect: '16:9', count: 2 }, 'session-persist')
    __resetContextForTest()
    const restored = getWorkbenchContext('session-persist')
    assert.equal(restored.prompt, '落盘后的会话提示词')
    assert.equal(restored.aspect, '16:9')
    assert.equal(restored.count, 2)
    assert.equal(getWorkbenchContext('session-other').updatedAt, null)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('DSH Jobs bridge registers session-owned jobs and reports completed outcomes', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const started = []
  let waited = null
  const fakeJobs = {
    start(spec) {
      const handle = { progress: '', log: '', updateProgress(line) { this.progress = line }, append(text) { this.log += text } }
      const hooks = spec.run(handle)
      started.push({ spec, handle, hooks })
      return 'image-workbench-job-1'
    },
    wait(id, timeoutMs, caller) {
      waited = { id, timeoutMs, caller }
      return new Promise(() => {})
    },
  }
  attachDshHost({ get(name) { return name === 'jobs' ? fakeJobs : null } })
  try {
    configureMockProvider(mock.baseUrl)
    const plan = planGeneration({ mode: 'free', prompt: 'DSH Jobs 桥接测试', aspect: '1:1', resolution: '1K', count: 1 })
    const jobId = startPlannedJob(plan, { sessionId: 'session-jobs' })
    assert.equal(getJob(jobId).sessionId, 'session-jobs')
    await waitForJob(getJob, jobId, 5000)
    assert.equal(started.length, 1)
    assert.equal(started[0].spec.kind, 'image-workbench')
    assert.equal(started[0].spec.owner, 'session-jobs')
    assert.match(started[0].spec.label, /DSH Jobs 桥接测试/)
    assert.equal(waited.id, 'image-workbench-job-1')
    assert.equal(waited.caller, 'session-jobs')
    assert.match(started[0].handle.log, /DSH Jobs 桥接测试/)
    const outcome = await waitForSettled(started[0].hooks.done)
    assert.equal(outcome.status, 'completed')
    assert.match(outcome.result, new RegExp(jobId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  } finally {
    attachDshHost(null)
    await mock.close()
    cleanupRoot(dir)
  }
})

test('agent confirmation uses DSH native approval when available and falls back to confirmToken', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    configureMockProvider(mock.baseUrl)
    const current = getConfig().defaults
    updateConfig({ defaults: { ...current, agentConfirmBeforeGenerate: true } })

    let mode = 'allowed-once'
    let seen = null
    const approval = {
      async request(req) { seen = req; return mode },
    }
    const h = makeCtx({ get(name) { return name === 'approval' ? approval : null } })
    try {
      apply(h.ctx)
      const tool = h.tool('image_generate')
      assert.ok(tool)
      const exec = { agent: { id: 'session-approval' }, callId: 'call-approval-1', signal: new AbortController().signal }

      const allowed = await tool.execute({ prompt: '原生审批生成', aspect: '1:1', resolution: '1K' }, exec)
      assert.equal(allowed.ok, true)
      assert.equal(seen.toolName, 'image_generate')
      assert.equal(seen.callId, 'call-approval-1')
      assert.match(seen.reason, /原生审批生成/)
      const generatedJob = getJob(allowed.jobId)
      assert.equal(generatedJob.sessionId, 'session-approval')

      mode = 'rejected'
      const rejected = await tool.execute({ prompt: '不应生成', aspect: '1:1', resolution: '1K' }, exec)
      assert.equal(rejected.ok, false)
      assert.equal(rejected.cancelled, true)

      mode = 'unavailable'
      const fallback = await tool.execute({ prompt: '回退确认令牌', aspect: '1:1', resolution: '1K' }, exec)
      assert.equal(fallback.pending, true)
      assert.equal(fallback.requiresConfirmation, true)
      assert.ok(fallback.confirmToken)
    } finally {
      h.dispose()
    }
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('/image command registers and submits a session-owned job', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const commands = []
  try {
    configureMockProvider(mock.baseUrl)
    const h = makeCtx({
      commands: { register(def) { commands.push(def); return () => {} } },
    })
    try {
      apply(h.ctx)
      const cmd = commands.find((c) => c.name === 'image')
      assert.ok(cmd)
      assert.equal(cmd.input.attachments, true)
      const result = await cmd.handler({
        rawInput: '一只坐在窗台上的猫',
        agent: { session: { id: 'session-command' } },
        attachments: [],
        signal: new AbortController().signal,
      })
      assert.equal(result.kind, 'success')
      const match = /job-[A-Za-z0-9-]+/.exec(result.text)
      assert.ok(match)
      const job = getJob(match[0])
      assert.equal(job.sessionId, 'session-command')
      await waitForJob(getJob, match[0], 5000)
    } finally {
      h.dispose()
    }
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('workbench tool outputs expose unified presentation metadata', async () => {
  const h = makeCtx()
  try {
    apply(h.ctx)
    const roleMeta = h.tool('role_manage').output.presentationMeta({ action: 'list' }, JSON.stringify({
      ok: true, action: 'list', items: [{ id: 'role-1', name: '角色甲', favorite: true }],
    }))
    assert.equal(roleMeta.workbenchTool, 'role_manage')
    assert.equal(roleMeta.items[0].name, '角色甲')
    assert.equal(roleMeta.items[0].favorite, true)

    const batchMeta = h.tool('image_batch_generate').output.presentationMeta({}, JSON.stringify({
      ok: true, jobId: 'job-batch', count: 2, status: 'done',
      job: { status: 'done', items: [{ historyId: 'h-1' }, { historyId: 'h-2' }] },
    }))
    assert.equal(batchMeta.workbenchTool, 'image_batch_generate')
    assert.deepEqual(batchMeta.images, ['h-1', 'h-2'])
    assert.equal(batchMeta.jobId, 'job-batch')
  } finally {
    h.dispose()
  }
})
