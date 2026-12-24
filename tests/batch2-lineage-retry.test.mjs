import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { appendHistory, findHistory, readHistory } from '../lib/history.js'
import { abortAllJobs, getJob, startJob } from '../lib/engine.js'
import { createHandler } from '../lib/http.js'
import { threadIdOf, threadView } from '../src/client/shared/history-thread.js'
import { lineageOfRefs } from '../src/client/shared/slots.js'

function fakeGetReq(url, headers = { host: '127.0.0.1:1234' }) {
  const req = new EventEmitter()
  req.method = 'GET'
  req.url = url
  req.headers = headers
  req.socket = { remoteAddress: '127.0.0.1' }
  return req
}

function fakePostReq(url, body, headers = { host: '127.0.0.1:1234' }) {
  const req = new Readable({ read() {} })
  req.method = 'POST'
  req.url = url
  req.headers = headers
  req.socket = { remoteAddress: '127.0.0.1' }
  req.push(body === undefined ? '' : JSON.stringify(body))
  req.push(null)
  return req
}

function fakeRes() {
  const res = {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { res.status = status; res.headers = headers || {} },
    end(chunk) { res.body = chunk ? Buffer.from(chunk).toString('utf8') : '' },
    destroy() {},
  }
  return res
}

async function postJson(handler, url, body = {}) {
  const res = fakeRes()
  await handler(fakePostReq(url, body), res)
  let json = null
  try { json = JSON.parse(res.body) } catch { json = null }
  return { status: res.status, body: json, raw: res.body }
}

async function getJson(handler, url) {
  const res = fakeRes()
  await handler(fakeGetReq(url), res)
  let json = null
  try { json = JSON.parse(res.body) } catch { json = null }
  return { status: res.status, body: json, raw: res.body }
}

async function withEnv(fn) {
  const dir = makeTempRoot()
  try { return await fn(dir) } finally { abortAllJobs(); cleanupRoot(dir) }
}

function baseBody(overrides = {}) {
  return { mode: 'free', prompt: '一只猫', aspect: '1:1', resolution: '1K', count: 1, ...overrides }
}

test('threadView groups versions by threadId, hides older versions by default, and expands on demand', () => {
  const records = [
    { id: 'c', threadId: 'a', createdAt: '2026-01-03T00:00:00Z' },
    { id: 'b', threadId: 'a', createdAt: '2026-01-02T00:00:00Z' },
    { id: 'a', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'solo', createdAt: '2026-01-04T00:00:00Z' },
  ]
  assert.equal(threadIdOf(records[0]), 'a')
  assert.equal(threadIdOf(records[2]), 'a')
  assert.equal(threadIdOf(records[3]), 'solo')
  assert.equal(lineageOfRefs([{ type: 'history', role: 'extra', historyId: 'h1' }]), null)
  assert.equal(lineageOfRefs([{ type: 'history', role: 'history', historyId: 'h0' }]), null)
  assert.deepEqual(
    lineageOfRefs([{ type: 'upload', role: 'base', tmpId: 'u1' }, { type: 'history', role: 'base', historyId: 'h2', index: 2 }]),
    { parentHistoryId: 'h2', parentImageIndex: 2 },
  )

  const collapsed = threadView(records, {})
  assert.deepEqual(collapsed.visible.map((r) => r.id), ['c', 'solo'])
  assert.equal(collapsed.meta.a.count, 3)
  assert.equal(collapsed.meta.a.version, 1)
  assert.equal(collapsed.meta.b.version, 2)
  assert.equal(collapsed.meta.c.version, 3)
  assert.equal(collapsed.meta.c.isLatest, true)
  assert.equal(collapsed.meta.solo.count, 1)

  const expanded = threadView(records, { a: true })
  assert.deepEqual(expanded.visible.map((r) => r.id), ['c', 'b', 'a', 'solo'])
  assert.equal(expanded.meta.a.expanded, true)
})

test('generation records lineage: first generation is its own thread, edit child joins the thread', async () => {
  await withEnv(async () => {
    const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
    configureMockProvider(mock.baseUrl)
    try {
      const handler = createHandler({})
      const jobId = startJob(baseBody())
      const job = await waitForJob(getJob, jobId)
      assert.equal(job.status, 'done')
      const base = findHistory(job.items[0].historyId)
      assert.equal(base.threadId, base.id)
      assert.equal(base.parentHistoryId, '')
      assert.equal(base.parentImageIndex, 0)

      const preview = await postJson(handler, '/api/image-workbench/workbench/generate/preview', {
        mode: 'edit',
        prompt: '把猫改成橘色',
        aspect: '1:1',
        resolution: '1K',
        count: 1,
        sessionId: 's-lineage',
        refs: [{ type: 'history', role: 'base', historyId: base.id, index: 0, label: '上一轮结果' }],
        parentHistoryId: base.id,
        parentImageIndex: 0,
      })
      assert.equal(preview.status, 200, preview.raw)
      assert.equal(preview.body.preview.parentHistoryId, base.id)
      assert.equal(preview.body.preview.parentImageIndex, 0)
      assert.equal(preview.body.preview.threadId, base.threadId)

      const confirmed = await postJson(handler, '/api/image-workbench/workbench/generate', {
        confirmToken: preview.body.confirmToken,
        sessionId: 's-lineage',
      })
      assert.equal(confirmed.status, 200, confirmed.raw)
      const next = await waitForJob(getJob, confirmed.body.jobId)
      assert.equal(next.status, 'done')
      const child = findHistory(next.items[0].historyId)
      assert.equal(child.parentHistoryId, base.id)
      assert.equal(child.parentImageIndex, 0)
      assert.equal(child.threadId, base.threadId)
      assert.notEqual(child.id, base.id)
      assert.equal(findHistory(base.id).status, 'done')

      const invalid = await postJson(handler, '/api/image-workbench/workbench/generate/preview', {
        ...baseBody(),
        parentHistoryId: 'img-does-not-exist',
      })
      assert.equal(invalid.status, 400)
      assert.match(invalid.body.error, /来源历史记录不存在/)
    } finally {
      await mock.close()
    }
  })
})

test('failed history retry creates a child record in the source thread', async () => {
  await withEnv(async () => {
    let calls = 0
    const mock = await startMockArk(async () => {
      calls++
      if (calls === 1) return { status: 500, body: { error: { message: 'server busy' } } }
      return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
    })
    configureMockProvider(mock.baseUrl, { retry: 0 })
    try {
      const handler = createHandler({})
      const jobId = startJob({ ...baseBody(), prompt: '海边日落'.repeat(100), promptMaxChars: 137, compact: false })
      const job = await waitForJob(getJob, jobId)
      assert.equal(job.status, 'failed')
      const failed = findHistory(job.items[0].historyId)
      assert.equal(failed.status, 'failed')

      const preview = await postJson(handler, `/api/image-workbench/history/${encodeURIComponent(failed.id)}/retry/preview`, { sessionId: 's-retry' })
      assert.equal(preview.status, 200, preview.raw)
      assert.equal(preview.body.preview.parentHistoryId, failed.id)
      assert.equal(preview.body.preview.maxChars, 137)
      assert.equal(preview.body.preview.apiPrompt, failed.apiPrompt)
      assert.equal(failed.compact, false)
      assert.equal(preview.body.preview.threadId, failed.threadId || failed.id)

      const confirmed = await postJson(handler, `/api/image-workbench/history/${encodeURIComponent(failed.id)}/retry`, {
        confirmToken: preview.body.confirmToken,
        sessionId: 's-retry',
      })
      assert.equal(confirmed.status, 200, confirmed.raw)
      const next = await waitForJob(getJob, confirmed.body.jobId)
      assert.equal(next.status, 'done')
      const child = findHistory(next.items[0].historyId)
      assert.equal(child.parentHistoryId, failed.id)
      assert.equal(child.threadId, failed.threadId || failed.id)
      assert.equal(findHistory(failed.id).status, 'failed')
    } finally {
      await mock.close()
    }
  })
})

test('completed record regenerate uses job-item-retry confirmation kind, validates source and preserves old result', async () => {
  await withEnv(async () => {
    const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
    configureMockProvider(mock.baseUrl)
    try {
      const handler = createHandler({})
      const firstJobId = startJob(baseBody())
      const firstJob = await waitForJob(getJob, firstJobId)
      assert.equal(firstJob.status, 'done')
      const base = findHistory(firstJob.items[0].historyId)
      const historyPath = `/api/image-workbench/history/${encodeURIComponent(base.id)}`

      const preview = await postJson(handler, `${historyPath}/regenerate/preview`, { sessionId: 's-regen' })
      assert.equal(preview.status, 200, preview.raw)
      assert.equal(preview.body.preview.sourceId, base.id)
      assert.equal(preview.body.preview.parentHistoryId, base.id)
      assert.equal(preview.body.preview.threadId, base.threadId)

      // 确认令牌 kind 隔离：job-item-retry 不能用于 history-retry。
      const wrongKind = await postJson(handler, `${historyPath}/retry`, { confirmToken: preview.body.confirmToken, sessionId: 's-regen' })
      assert.equal(wrongKind.status, 400)
      assert.match(wrongKind.body.error, /确认类型不匹配/)

      const confirmed = await postJson(handler, `${historyPath}/regenerate`, { confirmToken: preview.body.confirmToken, sessionId: 's-regen' })
      assert.equal(confirmed.status, 200, confirmed.raw)
      const secondJob = await waitForJob(getJob, confirmed.body.jobId)
      assert.equal(secondJob.status, 'done')
      const child = findHistory(secondJob.items[0].historyId)
      assert.equal(child.parentHistoryId, base.id)
      assert.equal(child.threadId, base.threadId)
      assert.notEqual(child.id, base.id)
      assert.equal(findHistory(base.id).status, 'done')
      assert.equal(mock.requests.filter((r) => r.url === '/api/v3/images/generations').length, 2)

      // 确认前模型变化 → 409。
      const preview2 = await postJson(handler, `${historyPath}/regenerate/preview`, { sessionId: 's-regen' })
      assert.equal(preview2.status, 200, preview2.raw)
      configureMockProvider(mock.baseUrl, { model: 'changed-model' })
      const stale = await postJson(handler, `${historyPath}/regenerate`, { confirmToken: preview2.body.confirmToken, sessionId: 's-regen' })
      assert.equal(stale.status, 409)
    } finally {
      await mock.close()
    }
  })
})

test('regenerate rejects non-done records and mismatched sourceId', async () => {
  await withEnv(async () => {
    const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
    configureMockProvider(mock.baseUrl)
    try {
      const handler = createHandler({})
      appendHistory({ id: 'img-failed-x', status: 'failed', mode: 'free', prompt: '失败图', error: 'boom', createdAt: '2026-01-01T00:00:00Z' })
      const failed = await postJson(handler, '/api/image-workbench/history/img-failed-x/regenerate/preview', {})
      assert.equal(failed.status, 409)
      assert.match(failed.body.error, /只有已完成的生成记录/)

      const jobId = startJob(baseBody())
      const job = await waitForJob(getJob, jobId)
      const base = findHistory(job.items[0].historyId)
      const jobId2 = startJob(baseBody({ prompt: '另一只猫' }))
      const job2 = await waitForJob(getJob, jobId2)
      const other = findHistory(job2.items[0].historyId)
      const preview = await postJson(handler, `/api/image-workbench/history/${encodeURIComponent(other.id)}/regenerate/preview`, { sessionId: 's-x' })
      assert.equal(preview.status, 200, preview.raw)
      const mismatch = await postJson(handler, `/api/image-workbench/history/${encodeURIComponent(base.id)}/regenerate`, { confirmToken: preview.body.confirmToken })
      assert.equal(mismatch.status, 409)
      assert.match(mismatch.body.error, /重新生成确认信息/)
    } finally {
      await mock.close()
    }
  })
})
