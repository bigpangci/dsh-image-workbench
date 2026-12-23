import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { getJob } from '../lib/engine.js'
import { appendHistory } from '../lib/history.js'
import { createHandler } from '../lib/http.js'
import { __resetUsageForTest, recordUsage, summarizeUsage } from '../lib/usage.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'

function postJson(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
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

test('usage report aggregates per model, merges history without double counting, and filters by range', () => {
  const dir = makeTempRoot()
  try {
    __resetUsageForTest()
    const now = new Date(2026, 11, 20, 12, 0, 0)
    const ago = (ms) => new Date(now.getTime() - ms).toISOString()
    const DAY = 24 * 60 * 60 * 1000

    // 旧历史（没有 usage ledger）：45 天前 model-a
    appendHistory({
      id: 'hist-old-a', status: 'done', model: 'model-a', provider: 'ark-seedream',
      files: ['2026-11/a.png'], createdAt: ago(45 * DAY),
    })
    // history 与 ledger 同 historyId：只计一次
    appendHistory({
      id: 'hist-b', status: 'done', model: 'model-b', provider: 'ark-seedream',
      files: ['2026-12/b.png'], createdAt: ago(2 * DAY),
    })
    recordUsage({
      historyId: 'hist-b', model: 'model-b', provider: 'ark-seedream',
      kind: 'generate', count: 1, at: ago(2 * DAY),
    })
    // 失败记录不计入
    appendHistory({ id: 'hist-fail', status: 'failed', model: 'model-a', error: 'x', createdAt: ago(DAY) })
    // 历史已清理，仅 ledger 保留
    recordUsage({
      historyId: 'hist-cleaned', model: 'model-b', provider: 'ark-seedream',
      kind: 'role-generate', count: 1, at: ago(60 * 60 * 1000),
    })
    recordUsage({
      historyId: 'hist-a-2', model: 'model-a', provider: 'ark-seedream',
      kind: 'generate', count: 1, at: ago(3 * DAY),
    })
    recordUsage({
      historyId: 'hist-a-old', model: 'model-a', provider: 'ark-seedream',
      kind: 'generate', count: 1, at: ago(120 * DAY),
    })
    // 无模型旧历史 + 多文件：计入未知模型并按文件数计张数
    appendHistory({
      id: 'hist-multi', status: 'done', files: ['2026-12/m1.png', '2026-12/m2.png'],
      createdAt: ago(5 * DAY),
    })

    const monthly = summarizeUsage({ days: 30, now })
    assert.equal(monthly.totals.images, 5)
    assert.equal(monthly.totals.records, 4)
    assert.equal(monthly.totals.models, 3)
    assert.equal(monthly.totals.todayImages, 1)
    assert.equal(monthly.range.bucket, 'day')
    assert.equal(monthly.buckets.items.length, 30)
    assert.equal(monthly.buckets.items.reduce((sum, b) => sum + b.count, 0), 5)

    const modelA = monthly.models.find((m) => m.model === 'model-a')
    const modelB = monthly.models.find((m) => m.model === 'model-b')
    const unknown = monthly.models.find((m) => m.model === '未知模型')
    assert.equal(modelA.images, 1)
    assert.equal(modelB.images, 2)
    assert.equal(unknown.images, 2)
    assert.equal(modelB.providerLabel, '火山引擎方舟 · Seedream 5.5')
    assert.equal(modelB.percent, 40)
    assert.equal(unknown.percent, 40)
    assert.equal(modelA.percent, 20)

    // recent 倒序；已清理历史仍有 ledger 记录
    assert.equal(monthly.recent[0].historyId, 'hist-cleaned')
    assert.equal(monthly.recent[0].kind, 'role-generate')
    assert.equal(monthly.recent[1].historyId, 'hist-b')
    assert.equal(monthly.recent[3].model, '未知模型')
    assert.equal(monthly.recent[3].count, 2)

    const yearly = summarizeUsage({ days: 365, now })
    assert.equal(yearly.totals.images, 7)
    assert.equal(yearly.models.find((m) => m.model === 'model-a').images, 3)
    assert.equal(yearly.range.bucket, 'month')
    assert.equal(yearly.buckets.items.reduce((sum, b) => sum + b.count, 0), 7)

    const allTime = summarizeUsage({ days: 0, now })
    assert.equal(allTime.totals.images, 7)
    assert.equal(allTime.range.bucket, 'month')
    assert.equal(allTime.totals.lastAt, ago(60 * 60 * 1000))
  } finally {
    __resetUsageForTest()
    cleanupRoot(dir)
  }
})

test('successful generation records usage even without price and survives history deletion', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    await withServer(async ({ base }) => {
      const payload = { sessionId: 'sess-usage', mode: 'free', prompt: '用量统计测试', aspect: '1:1', resolution: '1K', count: 1 }
      const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, payload).then((r) => r.json())
      assert.equal(preview.ok, true)
      const started = await postJson(`${base}/api/image-workbench/workbench/generate`, {
        confirmToken: preview.confirmToken, sessionId: 'sess-usage',
      }).then((r) => r.json())
      assert.equal(started.ok, true)
      const job = await waitForJob(getJob, started.jobId)
      assert.equal(job.status, 'done')
      const historyId = job.items[0].historyId

      const first = await fetch(`${base}/api/image-workbench/usage?days=7`).then((r) => r.json())
      assert.equal(first.ok, true)
      assert.equal(first.totals.images, 1)
      assert.equal(first.models.length, 1)
      assert.equal(first.models[0].model, 'doubao-seedream-5-5-261028')
      assert.equal(first.models[0].images, 1)
      assert.equal(first.models[0].providerLabel, '火山引擎方舟 · Seedream 5.5')
      assert.equal(first.recent[0].historyId, historyId)
      assert.equal(first.recent[0].kind, 'generate')
      assert.equal(first.totals.cost, 0.13)
      assert.equal(first.totals.costCurrency, 'CNY')
      assert.equal(first.recent[0].width, 1)
      assert.equal(first.recent[0].height, 1)
      assert.equal(first.recent[0].responseFormat, 'url')
      assert.equal(first.recent[0].requestId, 'req-test-1')
      assert.equal(first.recent[0].cost, 0.13)

      // 删除历史后用量仍保留（ledger 独立）
      const del = await fetch(`${base}/api/image-workbench/history/${encodeURIComponent(historyId)}`, { method: 'DELETE' })
      assert.equal(del.status, 200)
      const afterDelete = await fetch(`${base}/api/image-workbench/usage?days=7`).then((r) => r.json())
      assert.equal(afterDelete.totals.images, 1)

      // 切换模型后再生成：按模型分开统计
      configureMockProvider(mock.baseUrl, { model: 'doubao-seedream-5-5-alt' })
      const preview2 = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, payload).then((r) => r.json())
      const started2 = await postJson(`${base}/api/image-workbench/workbench/generate`, {
        confirmToken: preview2.confirmToken, sessionId: 'sess-usage',
      }).then((r) => r.json())
      const job2 = await waitForJob(getJob, started2.jobId)
      assert.equal(job2.status, 'done')

      const second = await fetch(`${base}/api/image-workbench/usage?days=7`).then((r) => r.json())
      assert.equal(second.totals.images, 2)
      assert.equal(second.totals.models, 2)
      const alt = second.models.find((m) => m.model === 'doubao-seedream-5-5-alt')
      assert.equal(alt.images, 1)
      assert.equal(alt.cost, 0.13)
      assert.equal(second.recent[0].model, 'doubao-seedream-5-5-alt')
      assert.equal(second.totals.cost, 0.26)
    })
  } finally {
    await mock.close()
    __resetUsageForTest()
    cleanupRoot(dir)
  }
})
