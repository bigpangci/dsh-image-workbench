import test from 'node:test'
import assert from 'node:assert/strict'

import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'
import { apply } from '../lib/index.js'
import { attachDshHost } from '../lib/dsh-jobs.js'
import { getWorkbenchContext, setWorkbenchContext, updateWorkbenchDraft, __resetContextForTest } from '../lib/context.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { getJob, planGeneration, startPlannedJob } from '../lib/engine.js'
import { appendHistory } from '../lib/history.js'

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

test('stale frontend context sync cannot overwrite Agent draft', () => {
  const dir = makeTempRoot()
  try {
    setWorkbenchContext({ workspace: 'create', mode: 'free', prompt: '旧提示词', aspect: '3:4' }, 'session-race')
    updateWorkbenchDraft({
      prompt: 'Agent 新提示词', mode: 'wardrobe', selectedRoleIds: ['role-x'],
      refs: [{ type: 'upload', role: 'base', label: 'Agent 参考图' }],
    }, 'session-race')
    const stale = setWorkbenchContext({
      workspace: 'create', mode: 'free', prompt: '迟到的旧同步', aspect: '1:1',
      refs: [{ type: 'upload', label: '迟到的旧参考图' }],
      baseDraftRevision: 0,
    }, 'session-race')
    assert.equal(stale.prompt, 'Agent 新提示词')
    assert.equal(stale.mode, 'wardrobe')
    assert.deepEqual(stale.selectedRoleIds, ['role-x'])
    assert.equal(stale.aspect, '3:4')
    assert.equal(stale.refs[0].label, 'Agent 参考图')
    const invalid = setWorkbenchContext({ prompt: '无效版本', baseDraftRevision: 'bad' }, 'session-race')
    assert.equal(invalid.prompt, 'Agent 新提示词')

    const fresh = setWorkbenchContext({
      workspace: 'create', mode: 'wardrobe', prompt: '用户确认后的编辑', aspect: '3:4',
      selectedRoleIds: ['role-x'], baseDraftRevision: 1,
    }, 'session-race')
    assert.equal(fresh.prompt, '用户确认后的编辑')
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('workbench context persists per session across memory reset', () => {
  const dir = makeTempRoot()
  try {
    const source = { type: 'history', historyId: 'img-source', index: 2 }
    setWorkbenchContext({
      workspace: 'create', mode: 'edit', prompt: '落盘后的会话提示词', aspect: '16:9', count: 2,
      refs: [
        { type: 'upload', tmpId: 'tmp-test', annotation: true, annotationSource: source },
        { type: 'history', historyId: 'img-other', index: 0 },
        source,
      ],
    }, 'session-persist')
    setWorkbenchContext({ workspace: 'assets' }, 'session-persist')
    __resetContextForTest()
    const restored = getWorkbenchContext('session-persist')
    assert.equal(restored.prompt, '落盘后的会话提示词')
    assert.equal(restored.aspect, '16:9')
    assert.equal(restored.count, 2)
    assert.equal(restored.refs[0].annotation, true)
    assert.deepEqual(restored.refs[0].annotationSource, source)
    assert.equal(restored.refs[1].index, 0)
    assert.equal(restored.refs[2].index, 2)
    assert.deepEqual(setWorkbenchContext({ refs: [] }, 'session-persist').refs, [])
    setWorkbenchContext({ prompt: '未关联会话的草稿' })
    assert.equal(getWorkbenchContext().prompt, '未关联会话的草稿')
    assert.equal(getWorkbenchContext('session-other').updatedAt, null)
    assert.equal(getWorkbenchContext('session-other').prompt, '')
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
      assert.equal(allowed.confirmation, 'native-allowed-once')
      assert.equal(seen.toolName, 'image_generate')
      assert.equal(seen.callId, 'call-approval-1')
      assert.match(seen.reason, /原生审批生成/)
      const generatedJob = getJob(allowed.jobId)
      assert.equal(generatedJob.sessionId, 'session-approval')

      const roleTool = h.tool('role_manage')
      const createdRole = JSON.parse(await roleTool.execute({ action: 'create', patch: { name: '原生审批角色', appearance: '黑发少女' } }, exec))
      assert.equal(createdRole.ok, true)
      const roleAllowed = JSON.parse(await roleTool.execute({ action: 'generate', id: createdRole.role.id, kind: 'portrait' }, exec))
      assert.equal(roleAllowed.ok, true)
      assert.equal(roleAllowed.confirmation, 'native-allowed-once')
      assert.equal(roleAllowed.pending, undefined)
      assert.equal(seen.toolName, 'role_manage')

      mode = 'rejected'
      const rejected = await tool.execute({ prompt: '不应生成', aspect: '1:1', resolution: '1K' }, exec)
      assert.equal(rejected.ok, false)
      assert.equal(rejected.cancelled, true)
      assert.equal(rejected.confirmation, 'native-rejected')

      const warned = await tool.execute({ prompt: '长'.repeat(700), aspect: '1:1', resolution: '1K' }, exec)
      assert.equal(warned.ok, false)
      assert.match(seen.reason, /提示词长度/)
      assert.match(seen.reason, /生成前检查/)

      const batchTool = h.tool('image_batch_generate')
      const warnedBatch = JSON.parse(await batchTool.execute({ tasks: [{ prompt: '长'.repeat(700) }] }, exec))
      assert.equal(warnedBatch.ok, false)
      assert.match(seen.reason, /第 1 项/)
      assert.match(seen.reason, /生成前检查/)

      mode = 'unavailable'
      const fallback = await tool.execute({ prompt: '回退确认令牌', aspect: '1:1', resolution: '1K' }, exec)
      assert.equal(fallback.pending, true)
      assert.equal(fallback.requiresConfirmation, true)
      assert.equal(fallback.confirmation, 'confirm-token')
      assert.ok(fallback.confirmToken)

      const roleFallback = JSON.parse(await roleTool.execute({ action: 'generate', id: createdRole.role.id, kind: 'portrait' }, exec))
      assert.equal(roleFallback.pending, true)
      assert.equal(roleFallback.requiresConfirmation, true)
      assert.equal(roleFallback.confirmation, 'confirm-token')
      assert.ok(roleFallback.confirmToken)
    } finally {
      h.dispose()
    }
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('/image command previews prompt and requires confirm token before submitting', async () => {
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
      assert.equal(cmd.input.images, true)
      assert.equal(cmd.input.attachments, true)
      const preview = await cmd.handler({
        rawInput: '一只坐在窗台上的猫',
        agent: { session: { id: 'session-command' } },
        attachments: [],
        signal: new AbortController().signal,
      })
      assert.equal(preview.kind, 'success')
      assert.match(preview.text, /尚未调用生图模型/)
      assert.match(preview.text, /一只坐在窗台上的猫/)
      assert.match(preview.text, /提示词：/)
      assert.equal(mock.requests.length, 0)
      const tokenMatch = /\/image confirm (cfm-[A-Za-z0-9-]+)/.exec(preview.text)
      assert.ok(tokenMatch)

      const confirmed = await cmd.handler({
        rawInput: 'confirm ' + tokenMatch[1],
        agent: { session: { id: 'session-command' } },
        attachments: [],
        signal: new AbortController().signal,
      })
      assert.equal(confirmed.kind, 'success')
      const match = /job-[A-Za-z0-9-]+/.exec(confirmed.text)
      assert.ok(match)
      const job = getJob(match[0])
      assert.equal(job.sessionId, 'session-command')
      const done = await waitForJob(getJob, match[0], 5000)
      assert.equal(done.status, 'done')
      assert.match(done.apiPrompt, /一只坐在窗台上的猫/)
      assert.equal(mock.requests.length, 1)

      const replay = await cmd.handler({
        rawInput: 'confirm ' + tokenMatch[1],
        agent: { session: { id: 'session-command' } },
        attachments: [],
        signal: new AbortController().signal,
      })
      assert.equal(replay.kind, 'error')
    } finally {
      h.dispose()
    }
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('image_history tool queries history by id and filters', async () => {
  const dir = makeTempRoot()
  try {
    appendHistory({ id: 'hist-1', status: 'done', prompt: '雨夜街头', model: 'm1', files: ['2026-01/a.png'], refs: [{ roleName: '霜蓝' }] })
    appendHistory({ id: 'hist-2', status: 'failed', prompt: '蓝色背景', error: 'bad' })
    const h = makeCtx()
    try {
      apply(h.ctx)
      const tool = h.tool('image_history')
      assert.ok(tool)
      const byQuery = JSON.parse(await tool.execute({ query: '雨夜' }, {}))
      assert.equal(byQuery.total, 1)
      assert.equal(byQuery.items[0].id, 'hist-1')
      assert.match(byQuery.items[0].fullPrompt || byQuery.items[0].prompt, /雨夜/)
      const byId = JSON.parse(await tool.execute({ id: 'hist-2' }, {}))
      assert.equal(byId.history.status, 'failed')
      const failed = JSON.parse(await tool.execute({ status: 'failed' }, {}))
      assert.equal(failed.total, 1)
      const missing = JSON.parse(await tool.execute({ id: 'missing' }, {}))
      assert.equal(missing.ok, false)
    } finally {
      h.dispose()
    }
  } finally { cleanupRoot(dir) }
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
