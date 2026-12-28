import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk,
} from './helpers.mjs'
import { abortAllJobs, getJob, listJobs, runToolGeneration } from '../lib/engine.js'
import { getTask, listTasks, recoverInterruptedTasks, saveTask } from '../lib/tasks.js'
import { createHandler } from '../lib/http.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { apply } from '../lib/index.js'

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

test('persistent task log saves snapshots, recovers interrupted jobs, and serves historical tasks over HTTP', async () => {
  await withMock(async () => {
    const now = Date.now()
    saveTask({
      id: 'task-done', kind: 'generate', mode: 'free', status: 'done', stage: '完成',
      createdAt: now - 1000, finishedAt: now, prompt: '历史任务提示词',
      fullPrompt: '完整提示词', apiPrompt: '实际提示词', prompts: [{ index: 0, prompt: '历史任务提示词', fullPrompt: '完整提示词', apiPrompt: '实际提示词' }],
    })
    saveTask({ id: 'task-running', kind: 'generate', mode: 'free', status: 'running', stage: '生成中', createdAt: now, prompts: [] })
    saveTask({
      id: 'task-partial', kind: 'generate', mode: 'free', status: 'running', stage: '生成中', createdAt: now, count: 3, prompts: [],
      items: [
        { index: 0, status: 'done', historyId: 'img-1', filePath: '/f', error: '' },
        { index: 1, status: 'running', historyId: '', filePath: '', error: '' },
        { index: 2, status: 'queued', historyId: '', filePath: '', error: '' },
      ],
    })

    assert.equal(listTasks(10).length, 3)
    assert.equal(getTask('task-done').apiPrompt, '实际提示词')
    const recovery = recoverInterruptedTasks('测试重启中断')
    assert.equal(recovery.recovered, 2)
    const interrupted = getTask('task-running')
    assert.equal(interrupted.status, 'failed')
    assert.equal(interrupted.stage, '已中断')
    assert.equal(interrupted.error, '测试重启中断')
    // 中断任务的计数必须与条目状态一致：完成 1 张、取消 2 张、失败 0 张。
    const partial = getTask('task-partial')
    assert.equal(partial.completed, 1)
    assert.equal(partial.failed, 0)
    assert.equal(partial.cancelled, 2)
    assert.equal(partial.items.filter((it) => it.status === 'cancelled').length, 2)

    const handler = createHandler()
    const server = createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const list = await fetch(`${base}/api/image-workbench/jobs?limit=10`).then((r) => r.json())
      const row = list.jobs.find((j) => j.id === 'task-done')
      assert.ok(row)
      assert.equal(row.prompt, '历史任务提示词')
      assert.equal(row.apiPrompt, '实际提示词')
      assert.equal(row.prompts[0].fullPrompt, '完整提示词')
      const detail = await fetch(`${base}/api/image-workbench/job?id=task-done`).then((r) => r.json())
      assert.equal(detail.id, 'task-done')
      assert.equal(detail.fullPrompt, '完整提示词')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})

test('tool generation creates a persisted task record with prompt metadata', async () => {
  await withMock(async ({ mock }) => {
    const record = await runToolGeneration({ prompt: '聊天工具任务测试', mode: 'free' })
    assert.ok(record.jobId)
    const job = getJob(record.jobId)
    assert.equal(job.kind, 'tool-generate')
    assert.equal(job.status, 'done')
    assert.equal(job.prompt, '聊天工具任务测试')
    assert.equal(job.apiPrompt, mock.requests[0].body.prompt)
    assert.equal(job.prompts[0].apiPrompt, mock.requests[0].body.prompt)
    assert.equal(job.items[0].historyId, record.id)
    const persisted = listTasks(20).find((task) => task.id === record.jobId)
    assert.ok(persisted)
    assert.equal(persisted.status, 'done')
    assert.equal(persisted.apiPrompt, record.apiPrompt)
    assert.ok(listJobs(20).some((task) => task.id === record.jobId))
  })
})

test('image_generate dryRun exposes prompt warnings and confirmation metadata without side effects', async () => {
  await withMock(async ({ mock }) => {
    const current = getConfig().defaults
    updateConfig({ defaults: { ...current, agentConfirmBeforeGenerate: false, promptMaxChars: 120, compactPrompt: true } })
    const tools = []
    const effects = []
    const pluginCtx = {
      credentials: null,
      effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
      tools: { register(def) { tools.push(def); return () => {} } },
      webServer: { register() { return () => {} } },
      logger: { info() {}, warn() {}, error() {} },
    }
    try {
      apply(pluginCtx)
      const tool = tools.find((t) => t.name === 'image_generate')
      assert.ok(tool)
      const longPrompt = '雨夜街头的银发少女与霓虹灯牌'.repeat(12)
      const dry = await tool.execute({ prompt: longPrompt, requirement: '保持人物一致，不要文字', dryRun: true }, {})
      assert.equal(dry.ok, true)
      assert.equal(dry.dryRun, true)
      assert.equal(dry.compacted, true)
      assert.equal(dry.maxChars, 120)
      assert.equal(dry.promptChars <= 120, true)
      assert.equal(dry.confirmation, 'none')
      assert.equal(Array.isArray(dry.warnings), true)
      assert.ok(dry.warnings.some((w) => w.code === 'prompt_truncated' || w.code === 'requirement_truncated'))
      assert.equal(dry.files.length, 0)
      // DSH 要求工具返回值必须是可无损 JSON 序列化的对象（不能含 undefined / NaN / Infinity）。
      assert.deepEqual(JSON.parse(JSON.stringify(dry)), dry)
      assert.equal(dry.budget.known, true)
      assert.equal(typeof dry.budget.inputAmount, 'number')
      assert.equal(typeof dry.budget.outputAmount, 'number')
      assert.equal(dry.budget.outputAmount, 0.13)
      assert.equal(mock.requests.length, 0)
      assert.equal(listTasks(50).filter((task) => task.kind === 'tool-generate').length, 0)
      const rendered = tool.output.render({}, dry)[0].text
      assert.match(rendered, /预演完成/)
      assert.match(rendered, /提示词：\d+ \/ 120（已压缩）/)
      assert.match(rendered, /确认：none/)
      assert.match(rendered, /费用：0\.13/)
      assert.match(rendered, /生成前检查/)

      const done = await tool.execute({ prompt: longPrompt, requirement: '保持人物一致，不要文字' }, {})
      assert.equal(done.ok, true)
      assert.equal(done.compacted, true)
      assert.equal(done.confirmation, 'none')
      assert.equal(done.costKnown, true)
      assert.equal(done.maxChars, 120)
      assert.ok(done.warnings.some((w) => w.code === 'prompt_truncated' || w.code === 'requirement_truncated'))
      assert.equal(mock.requests.length, 1)
      const meta = tool.output.presentationMeta({}, done)
      assert.equal(meta.compacted, true)
      assert.equal(meta.warnings.length, done.warnings.length)
      assert.equal(meta.confirmation, 'none')
      const doneText = tool.output.render({}, done)[0].text
      assert.match(doneText, /提示词：\d+ \/ 120（已压缩）/)
      assert.match(doneText, /确认：none/)
      assert.match(doneText, /费用：0\.13/)
    } finally {
      for (const dispose of effects.reverse()) {
        try { dispose() } catch { /* ignore */ }
      }
    }
  })
})

test('agent confirmation policy pauses image_generate until confirmToken is provided', async () => {
  await withMock(async ({ mock }) => {
    updateConfig({ defaults: { agentConfirmBeforeGenerate: true } })
    const tools = []
    const effects = []
    const pluginCtx = {
      credentials: null,
      effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
      tools: { register(def) { tools.push(def); return () => {} } },
      webServer: { register() { return () => {} } },
      logger: { info() {}, warn() {}, error() {} },
    }
    try {
      apply(pluginCtx)
      const tool = tools.find((t) => t.name === 'image_generate')
      assert.ok(tool)
      const args = { prompt: '等待确认的猫', mode: 'free', aspect: '1:1' }

      const pending = await tool.execute(args, {})
      assert.equal(pending.ok, false)
      assert.equal(pending.pending, true)
      assert.equal(pending.requiresConfirmation, true)
      assert.equal(pending.confirmation, 'confirm-token')
      assert.ok(pending.confirmToken)
      assert.ok(pending.apiPrompt.includes('等待确认的猫'))
      assert.equal(pending.apiPrompt, pending.fullPrompt)
      assert.equal(mock.requests.length, 0)
      assert.equal(listTasks(20).filter((task) => task.kind === 'tool-generate').length, 0)
      assert.deepEqual(JSON.parse(JSON.stringify(pending)), pending)

      const done = await tool.execute({ ...args, confirmToken: pending.confirmToken }, {})
      assert.equal(done.ok, true)
      assert.deepEqual(JSON.parse(JSON.stringify(done)), done)
      assert.ok(done.id)
      assert.ok(done.jobId)
      assert.equal(done.apiPrompt, pending.apiPrompt)
      assert.equal(done.confirmation, 'confirm-token')
      assert.equal(mock.requests.length, 1)
      assert.equal(mock.requests[0].body.prompt, pending.apiPrompt)
      const job = getJob(done.jobId)
      assert.equal(job.kind, 'tool-generate')
      assert.equal(job.status, 'done')
      assert.equal(job.apiPrompt, pending.apiPrompt)
      assert.ok(listTasks(20).some((task) => task.id === done.jobId && task.apiPrompt === pending.apiPrompt))

      const reused = await tool.execute({ ...args, confirmToken: pending.confirmToken }, {})
      assert.equal(reused.ok, false)
      assert.match(reused.message, /过期|不存在/)
      assert.equal(mock.requests.length, 1)
    } finally {
      for (const dispose of effects.reverse()) {
        try { dispose() } catch { /* ignore */ }
      }
    }
  })
})
