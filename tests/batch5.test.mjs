import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

import { appendHistory, findHistory } from '../lib/history.js'
import { createHandler } from '../lib/http.js'
import { compareHistoryImages, normalizeComparison, comparisonSummaryText } from '../lib/image-review.js'
import { getEntry, saveEntry, updateEntry } from '../lib/library.js'
import { outputsRoot } from '../lib/paths.js'
import { analyzeReferenceBatch } from '../lib/reference-assist.js'
import { __test as reviewQueueTest } from '../lib/review-queue.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot } from './helpers.mjs'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
const dataUrl2 = `data:image/png;base64,${Buffer.concat([PNG_1X1, Buffer.from([0])]).toString('base64')}`

function mockVisionContext(handler) {
  const calls = []
  const saved = []
  const llm = {
    async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
    stream(options) {
      calls.push(options)
      const output = typeof handler === 'function' ? handler(options, calls.length) : handler
      return (async function* () {
        yield { type: 'text-delta', index: 0, text: output }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const attachments = {
    async saveImage(input) {
      saved.push(input)
      return { attachmentId: 'att-' + saved.length, mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
    },
  }
  return {
    calls,
    ctx: {
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'deepseek-official', model: 'deepseek-vision' } } }
        if (name === 'attachments') return attachments
        return undefined
      },
    },
  }
}

function addDoneHistory(id) {
  const rel = `${id}.png`
  writeFileSync(path.join(outputsRoot(), rel), PNG_1X1)
  appendHistory({
    id,
    status: 'done',
    files: [rel],
    prompt: `测试提示词 ${id}`,
    fullPrompt: `测试提示词 ${id}`,
    mode: 'free',
    aspect: '1:1',
    resolution: '1K',
    createdAt: new Date().toISOString(),
  })
  return rel
}

const COMPARE_JSON = JSON.stringify({
  summary: 'A 构图更干净，B 光线更有氛围',
  winner: 'A',
  dimensions: {
    promptAdherence: { a: 88, b: 78, winner: 'A', reason: 'A 更贴合主体位置' },
    composition: { a: 86, b: 72, winner: 'A', reason: 'A 留白更合理' },
    lighting: { a: 80, b: 90, winner: 'B', reason: 'B 层次更丰富' },
    characterConsistency: { a: 84, b: 84, winner: 'tie', reason: '角色一致' },
    artifacts: { a: 90, b: 70, winner: 'A', reason: 'B 手部略变形' },
    styleMatch: { a: 85, b: 86, winner: 'B', reason: 'B 更接近胶片色' },
  },
  differences: ['A 主体更居中', 'B 光影更暖'],
  recommendations: ['保留 A 的构图', '参考 B 的光线描述'],
  suggestedPrompt: '在 A 的构图上加入暖色侧光',
  notes: 'A 整体更稳定',
})

test('A/B comparison normalizes dimensions and supports HTTP endpoint', async () => {
  const dir = makeTempRoot()
  const mock = mockVisionContext(COMPARE_JSON)
  const handler = createHandler(mock.ctx)
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    addDoneHistory('cmp-a')
    addDoneHistory('cmp-b')
    const direct = await compareHistoryImages(mock.ctx, { aId: 'cmp-a', bId: 'cmp-b' })
    assert.equal(direct.ok, true)
    assert.equal(direct.comparison.winner, 'A')
    assert.equal(direct.comparison.scoreA, 86)
    assert.equal(direct.comparison.scoreB, 80)
    assert.equal(direct.comparison.dimensions.lighting.winner, 'B')
    assert.match(comparisonSummaryText(direct.comparison), /推荐保留 A/)

    const res = await fetch(`${base}/api/image-workbench/history/compare`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ aId: 'cmp-a', bId: 'cmp-b' }),
    })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.ok, true)
    assert.equal(body.comparison.winner, 'A')
    assert.equal(body.comparison.suggestedPrompt, '在 A 的构图上加入暖色侧光')
    assert.equal(mock.calls.length, 2)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})

test('normalizeComparison derives winner and scores when model output is sparse', () => {
  const cmp = normalizeComparison({
    dimensions: {
      composition: { a: 90, b: 60 },
      lighting: { a: 80, b: 70 },
    },
  })
  assert.equal(cmp.winner, 'A')
  assert.equal(cmp.dimensions.composition.winner, 'A')
  assert.equal(cmp.dimensions.lighting.winner, 'A')
  assert.equal(cmp.scoreA, 85)
  assert.equal(cmp.scoreB, 65)
})

test('retry preview accepts an AI suggested prompt override and binds it in the plan', async () => {
  const dir = makeTempRoot()
  configureMockProvider('http://127.0.0.1:1')
  const handler = createHandler({})
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    addDoneHistory('retry-suggest')
    const res = await fetch(`${base}/api/image-workbench/history/retry-suggest/retry/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: '按建议修改后的提示词' }),
    })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.ok, true)
    assert.equal(body.suggestionApplied, true)
    assert.equal(body.preview.prompt, '按建议修改后的提示词')
    assert.match(body.preview.fullPrompt, /按建议修改后的提示词/)
    assert.ok(body.confirmToken && body.confirmToken.startsWith('cfm-'))

    const original = await fetch(`${base}/api/image-workbench/history/retry-suggest/retry/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }).then((r) => r.json())
    assert.equal(original.suggestionApplied, false)
    assert.equal(original.preview.prompt, '测试提示词 retry-suggest')
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})

test('review summary picks best and problem results', async () => {
  const result = reviewQueueTest.summarizeReviewJob({
    items: [
      { status: 'done', result: { historyId: 'r1', review: { overall: 88 } } },
      { status: 'done', result: { historyId: 'r2', review: { overall: 62 } } },
      { status: 'done', result: { historyId: 'r3', skipped: true, review: { overall: 75 } } },
      { status: 'failed', historyId: 'r4', error: 'failed' },
    ],
  })
  assert.equal(result.bestId, 'r1')
  assert.equal(result.bestOverall, 88)
  assert.deepEqual(result.problemIds, ['r2'])
  assert.match(reviewQueueTest.reviewBatchSummaryText(result), /推荐保留：r1/)
  assert.match(reviewQueueTest.reviewBatchSummaryText(result), /建议按 AI 建议重跑/)
})

test('batch reference analysis summarizes items, reuses cache and isolates failures', async () => {
  const dir = makeTempRoot()
  try {
    let visionCalls = 0
    const mock = mockVisionContext(() => {
      visionCalls++
      if (visionCalls === 3) throw new Error('vision failed')
      return JSON.stringify({
        summary: '银发少女室内柔光',
        subject: '银发少女',
        tags: ['人像', '柔光'],
        suggestedPrompt: '室内窗边柔光下的银发少女',
        suggestedMode: 'character',
        suggestedStyle: 'photo',
        suggestedSlot: 'character',
      })
    })
    const items = [
      { source: { dataUrl }, name: '参考一' },
      { source: { dataUrl: dataUrl2 }, name: '参考二' },
    ]
    const first = await analyzeReferenceBatch(mock.ctx, { items, prompt: '室内人像' })
    assert.equal(first.ok, true)
    assert.equal(first.total, 2)
    assert.equal(first.analyzed, 2)
    assert.equal(first.cached, 0)
    assert.match(first.summary, /批量参考图理解/)
    assert.equal(mock.calls.length, 2)

    const second = await analyzeReferenceBatch(mock.ctx, { items, prompt: '室内人像' })
    assert.equal(second.analyzed, 0)
    assert.equal(second.cached, 2)
    assert.equal(mock.calls.length, 2)

    const third = await analyzeReferenceBatch(mock.ctx, { items: [{ source: { dataUrl }, name: '失败图' }], force: true })
    assert.equal(third.failed, 1)
    assert.equal(third.items[0].ok, false)
    assert.match(third.summary, /失败 1 张/)
  } finally { cleanupRoot(dir) }
})

test('library re-extract flow analyzes existing asset and updates metadata', async () => {
  const dir = makeTempRoot()
  try {
    const entry = saveEntry({
      category: 'outfits',
      name: '旧名称',
      tags: ['旧标签'],
      description: '旧描述',
      images: [{ name: '服装图', dataUrl }],
    })
    const mock = mockVisionContext(JSON.stringify({
      summary: '红色长裙，适合换装素材',
      subject: '红色长裙',
      tags: ['红裙', '礼服', '连衣裙'],
      suggestedPrompt: '红色长裙',
      suggestedMode: 'wardrobe',
      suggestedStyle: 'photo',
      suggestedSlot: 'outfit',
      saveAs: { category: 'outfits', name: '红色长裙', description: '红色长裙，适合换装素材' },
    }))
    const analyzed = await analyzeReferenceBatch(mock.ctx, {
      items: [{ source: { category: 'outfits', id: entry.id, file: entry.cover }, name: entry.name }],
      focus: '从素材管理角度重新提取',
      force: true,
    })
    const analysis = analyzed.items[0].analysis
    assert.equal(analyzed.items[0].ok, true)
    const updated = updateEntry('outfits', entry.id, {
      name: analysis.saveAs.name,
      category: analysis.saveAs.category,
      tags: analysis.tags,
      description: analysis.saveAs.description,
    })
    assert.equal(updated.name, '红色长裙')
    assert.deepEqual(updated.tags, ['红裙', '礼服', '连衣裙'])
    assert.equal(updated.description, '红色长裙，适合换装素材')
    assert.ok(getEntry('outfits', updated.id))
  } finally { cleanupRoot(dir) }
})
