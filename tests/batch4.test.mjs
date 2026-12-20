import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { getConfig, updateConfig } from '../lib/config.js'
import { imageReviewTool } from '../lib/creative-tools.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { createHandler } from '../lib/http.js'
import { outputsRoot, workbenchRoot } from '../lib/paths.js'
import { analyzeReference, lookupReferenceAnalysis } from '../lib/reference-assist.js'
import { configureAutoReview, resetAutoReviewForTest, startReviewBatch } from '../lib/review-queue.js'
import { startTaskJob, waitForJob } from '../lib/engine.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot } from './helpers.mjs'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function mockVisionContext(output) {
  const calls = []
  const saved = []
  const llm = {
    async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
    stream(options) {
      calls.push(options)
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
    saved,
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
    prompt: `测试结果 ${id}`,
    fullPrompt: `测试结果 ${id}`,
    mode: 'free',
    aspect: '1:1',
    resolution: '1K',
    createdAt: new Date().toISOString(),
  })
  return rel
}

const REVIEW_JSON = JSON.stringify({
  overall: 86,
  scores: { promptAdherence: 88, composition: 84, lighting: 82, anatomy: 90, artifacts: 92, characterConsistency: 80, styleMatch: 85 },
  issues: ['手指略僵硬'],
  suggestions: ['调整手势描述'],
  suggestedPrompt: '调整后的提示词',
  notes: '整体完成度高',
})

test('reference analysis caches by image and context, with force refresh', async () => {
  const dir = makeTempRoot()
  try {
    const mock = mockVisionContext(JSON.stringify({
      summary: '室内柔光人像',
      subject: '银发少女',
      tags: ['人像', '柔光'],
      suggestedPrompt: '室内窗边柔光下的银发少女',
      suggestedMode: 'character',
      suggestedStyle: 'photo',
      suggestedSlot: 'character',
    }))
    const input = { dataUrl, prompt: '室内人像', mode: 'character' }
    const first = await analyzeReference(mock.ctx, input)
    assert.equal(first.cached, false)
    assert.equal(first.analysis.cached, false)
    assert.equal(mock.calls.length, 1)

    const second = await analyzeReference(mock.ctx, input)
    assert.equal(second.cached, true)
    assert.equal(second.analysis.cached, true)
    assert.equal(mock.calls.length, 1)

    const differentContext = await analyzeReference(mock.ctx, { ...input, prompt: '换一个目标' })
    assert.equal(differentContext.cached, false)
    assert.equal(mock.calls.length, 2)
    const cachedBySource = lookupReferenceAnalysis({ dataUrl })
    assert.equal(cachedBySource && cachedBySource.summary, '室内柔光人像')

    const forced = await analyzeReference(mock.ctx, { ...input, force: true })
    assert.equal(forced.cached, false)
    assert.equal(mock.calls.length, 3)
    assert.equal(existsSync(path.join(workbenchRoot(), 'reference-analysis-cache.json')), true)
  } finally { cleanupRoot(dir) }
})

test('batch review queue reviews, skips existing, supports force and tool summary', async () => {
  const dir = makeTempRoot()
  try {
    addDoneHistory('review-a')
    addDoneHistory('review-b')
    const mock = mockVisionContext(REVIEW_JSON)

    const started = startReviewBatch(mock.ctx, { historyIds: ['review-a', 'review-b'] })
    const job = await waitForJob(started.jobId, { timeoutMs: 5000 })
    assert.equal(job.status, 'done')
    assert.equal(job.kind, 'image-review')
    assert.equal(job.result.total, 2)
    assert.equal(job.result.reviewed, 2)
    assert.equal(job.result.failed, 0)
    assert.equal(job.result.averageOverall, 86)
    assert.equal(findHistory('review-a').review.overall, 86)
    assert.equal(findHistory('review-b').review.overall, 86)

    const second = startReviewBatch(mock.ctx, { historyIds: ['review-a', 'review-b'] })
    const job2 = await waitForJob(second.jobId, { timeoutMs: 5000 })
    assert.equal(job2.result.reviewed, 0)
    assert.equal(job2.result.alreadyReviewed, 2)
    assert.equal(mock.calls.length, 2)

    const tool = await imageReviewTool(mock.ctx, { historyIds: ['review-a'], force: true })
    assert.equal(tool.ok, true)
    assert.equal(tool.batch, true)
    assert.equal(tool.reviewed, 1)
    assert.match(tool.summary, /批量评图完成/)
    assert.equal(mock.calls.length, 3)
  } finally { cleanupRoot(dir) }
})

test('auto review runs after generation when enabled and does not loop on review jobs', async () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1')
    updateConfig({ defaults: { autoReviewAfterGenerate: true } })
    addDoneHistory('auto-review-1')
    const mock = mockVisionContext(REVIEW_JSON)
    configureAutoReview(mock.ctx)
    const jobId = startTaskJob({
      kind: 'generate',
      count: 1,
      stage: '生成中',
      task: async () => ({ historyId: 'auto-review-1' }),
    })
    const job = await waitForJob(jobId, { timeoutMs: 5000 })
    assert.equal(job.status, 'done')
    let reviewed = null
    for (let i = 0; i < 150; i++) {
      reviewed = findHistory('auto-review-1').review
      if (reviewed) break
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.ok(reviewed)
    assert.equal(reviewed.overall, 86)
    assert.equal(mock.calls.length, 1)
  } finally {
    resetAutoReviewForTest()
    updateConfig({ defaults: { autoReviewAfterGenerate: false } })
    cleanupRoot(dir)
  }
})

test('state reports corrupt project/template warnings and config auto-review default', async () => {
  const dir = makeTempRoot()
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    writeFileSync(path.join(workbenchRoot(), 'projects.json'), '{broken projects')
    writeFileSync(path.join(workbenchRoot(), 'prompt-templates.json'), '{broken templates')
    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.match(state.projectsWarning, /项目文件无法读取或解析/)
    assert.match(state.templatesWarning, /模板文件无法读取或解析/)
    assert.equal(getConfig().defaults.autoReviewAfterGenerate, false)
    assert.equal(state.config.defaults.autoReviewAfterGenerate, false)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})
