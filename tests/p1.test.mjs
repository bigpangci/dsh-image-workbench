import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { apply } from '../lib/index.js'
import { createHandler } from '../lib/http.js'
import { abortAllJobs, getJob, planGeneration, startJob } from '../lib/engine.js'
import { appendHistory, findHistory, queryHistory, recoverRunningHistory } from '../lib/history.js'
import { queryLibrary, saveEntry } from '../lib/library.js'
import { workbenchRoot } from '../lib/paths.js'
import { registerProvider } from '../lib/providers/registry.js'
import { importLegacyCharacters } from '../lib/roles.js'
import { cleanupRoot, configureMockProvider, makeTempRoot, PNG_1X1, startMockArk, waitForJob } from './helpers.mjs'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withServer(fn, ctx = {}) {
  const dir = makeTempRoot()
  const handler = createHandler(ctx)
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base, dir, handler })
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

test('P1 provider capabilities drive defaults, plan validation, state options and chat tool credentials', async () => {
  const credentialCalls = []
  const credentials = {
    async resolve(name) {
      credentialCalls.push(name)
      return { value: 'active-provider-key', source: 'test-store' }
    },
    async set() {},
    async unset() {},
  }
  const providerId = `p1-custom-${Date.now()}`
  registerProvider({
    id: providerId,
    label: 'Custom P1 Provider',
    description: '验证 Provider 能力驱动',
    capabilities: {
      maxRefs: 2,
      resolutions: ['S'],
      aspects: ['1:1'],
      outputFormats: ['png'],
      backgrounds: ['opaque'],
      supportsTransparent: false,
      maxImagesPerRequest: 1,
    },
    configDefaults: {
      apiKey: '', apiKeyEnv: 'CUSTOM_P1_KEY', model: 'custom-1',
      timeoutSec: 10, retry: 0, concurrency: 1,
    },
    configLimits: {
      timeoutSec: { min: 1, max: 20 },
      retry: { min: 0, max: 2 },
      concurrency: { min: 1, max: 2 },
    },
    validateConfig(providerCfg, defaults = {}) {
      const errors = []
      if (!providerCfg.apiKey) errors.push('请先填写 API Key')
      if (defaults.resolution && defaults.resolution !== 'S') errors.push('分辨率必须是 S')
      return errors
    },
    async generate() {
      return { images: [{ data: PNG_1X1, ext: '.png', mime: 'image/png' }], meta: { provider: providerId, model: 'custom-2' } }
    },
    async testConnection({ probe } = {}) {
      return { ok: true, kind: probe ? 'probe' : 'validate', message: '通过' }
    },
  })
  const ctx = {
    credentials,
    get(name) { return name === 'credentials' ? credentials : null },
  }
  await withServer(async ({ base }) => {
    const saved = await fetch(`${base}/api/image-workbench/config`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        activePresetId: 'p1-preset',
        presets: [{ id: 'p1-preset', name: 'P1 自定义', providerId, model: 'custom-2', timeoutSec: 999, apiKeyEnv: 'CUSTOM_P1_KEY' }],
        defaults: { resolution: '1K', aspect: '16:9', outputFormat: 'jpeg', background: 'transparent', agentConfirmBeforeGenerate: false },
      }),
    }).then((r) => r.json())
    assert.equal(saved.ok, true)
    assert.equal(saved.config.activePresetId, 'p1-preset')
    const savedPreset = saved.config.presets.find((p) => p.id === 'p1-preset')
    assert.equal(savedPreset.providerId, providerId)
    assert.equal(savedPreset.model, 'custom-2')
    assert.equal(savedPreset.timeoutSec, 20)
    assert.equal(saved.config.defaults.resolution, 'S')
    assert.equal(saved.config.defaults.aspect, '1:1')
    assert.equal(saved.config.defaults.outputFormat, 'png')
    assert.equal(saved.config.defaults.background, 'opaque')

    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.equal(state.providerId, providerId)
    assert.deepEqual(state.options.resolutions, ['S'])
    assert.deepEqual(state.options.aspects, ['1:1'])
    assert.deepEqual(state.options.outputFormats, ['png'])
    assert.deepEqual(state.options.backgrounds, ['opaque'])
    assert.equal(state.options.supportsTransparent, false)
    assert.equal(state.options.maxRefs, 2)

    const plan = planGeneration({ mode: 'free', prompt: 'provider plan' })
    assert.equal(plan.providerId, providerId)
    assert.equal(plan.presetId, 'p1-preset')
    assert.equal(plan.providerCfg.model, 'custom-2')
    assert.equal(plan.providerCfg.apiKey, 'active-provider-key')
    assert.equal(plan.resolution, 'S')
    assert.equal(plan.aspect, '1:1')
    assert.throws(() => planGeneration({ mode: 'free', prompt: 'x', resolution: '1K' }), /分辨率不合法/)
    assert.throws(() => planGeneration({ mode: 'free', prompt: 'x', background: 'transparent' }), /背景类型不合法/)

    // 聊天工具执行前刷新当前 activeProvider 的凭据引用，而不是硬编码 ARK_API_KEY。
    const tools = []
    const effects = []
    const pluginCtx = {
      credentials,
      get(name) { return name === 'credentials' ? credentials : null },
      effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
      tools: { register(def) { tools.push(def); return () => {} } },
      webServer: { register() { return () => {} } },
      logger: { info() {}, warn() {}, error() {} },
    }
    try {
      apply(pluginCtx)
      const tool = tools.find((t) => t.name === 'image_generate')
      assert.ok(tool)
      const result = await tool.execute({ prompt: 'chat tool uses active provider' }, {})
      assert.equal(result.ok, true)
      assert.equal(result.model, 'custom-2')
      assert.equal(credentialCalls.includes('CUSTOM_P1_KEY'), true)
    } finally {
      for (const dispose of effects.reverse()) {
        try { dispose() } catch { /* ignore */ }
      }
    }
  }, ctx)
})

test('P1 history single-pass query cache and orphan running recovery', () => {
  const dir = makeTempRoot()
  try {
    appendHistory({ id: 'p1-h1', status: 'done', prompt: '红色礼服', createdAt: '2026-03-01T00:00:00.000Z' })
    appendHistory({ id: 'p1-h2', status: 'running', prompt: '红色背景', createdAt: '2026-03-02T00:00:00.000Z' })
    appendHistory({ id: 'p1-h3', status: 'done', prompt: '蓝色森林', createdAt: '2026-03-03T00:00:00.000Z' })
    const page = queryHistory({ limit: 1, offset: 1, filter: { query: '红色' } })
    assert.equal(page.total, 2)
    assert.equal(page.items.length, 1)
    assert.equal(page.items[0].id, 'p1-h1')

    const recovered = recoverRunningHistory('测试中断')
    assert.equal(recovered.recovered, 1)
    assert.equal(findHistory('p1-h2').status, 'failed')
    assert.equal(findHistory('p1-h2').error, '测试中断')
    assert.equal(queryHistory({ limit: 10, filter: { status: 'failed' } }).total, 1)
  } finally { cleanupRoot(dir) }
})

test('P1 legacy role import marker short-circuits scanning after first check', () => {
  const dir = makeTempRoot()
  try {
    const first = importLegacyCharacters()
    assert.equal(first.checked, true)
    assert.equal(first.imported, 0)
    const markerFile = path.join(workbenchRoot(), 'roles', '.legacy-imported.json')
    const marker = JSON.parse(readFileSync(markerFile, 'utf8'))
    assert.equal(marker.checked, true)
    assert.deepEqual(marker.ids, [])

    saveEntry({ category: 'characters', name: '检查后新增旧角色', images: [{ dataUrl: PNG_DATA_URL }] })
    const second = importLegacyCharacters()
    assert.equal(second.imported, 0)
    assert.equal(second.checked, true)
    assert.equal(second.skipped, 0)
  } finally { cleanupRoot(dir) }
})

test('P1 library summary pagination and legacy full response compatibility', async () => {
  await withServer(async ({ base }) => {
    saveEntry({ category: 'outfits', name: '红色外套', tags: '外套', images: [{ dataUrl: PNG_DATA_URL }, { dataUrl: PNG_DATA_URL }] })
    saveEntry({ category: 'outfits', name: '蓝色外套', tags: '外套', images: [{ dataUrl: PNG_DATA_URL }] })
    saveEntry({ category: 'scenes', name: '海边日落', images: [{ dataUrl: PNG_DATA_URL }] })

    const page = queryLibrary({ query: '外套', limit: 1, offset: 1 })
    assert.equal(page.total, 2)
    assert.equal(page.items.length, 1)
    const item = page.items[0]
    assert.equal(Object.hasOwn(item, 'pieces'), false)
    assert.equal(item.imageCount, 1)
    assert.equal(item.images.length, 1)

    const summary = await fetch(`${base}/api/image-workbench/library?summary=1&limit=1&offset=0`).then((r) => r.json())
    assert.equal(summary.total, 3)
    assert.equal(summary.items.length, 1)
    const legacy = await fetch(`${base}/api/image-workbench/library`).then((r) => r.json())
    assert.equal(legacy.entries.outfits.length, 2)
    assert.equal(legacy.entries.outfits.find((e) => e.name === '红色外套').images.length, 2)
    const searched = await fetch(`${base}/api/image-workbench/library?summary=1&query=${encodeURIComponent('日落')}`).then((r) => r.json())
    assert.equal(searched.total, 1)
    assert.equal(searched.items[0].name, '海边日落')
  })
})

test('P1 abortAllJobs cancels running and queued jobs on plugin unload', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => new Promise(() => {}))
  configureMockProvider(mock.baseUrl, { concurrency: 1 })
  try {
    const jobId = startJob({ mode: 'free', prompt: 'unload', count: 3 })
    await new Promise((resolve) => setTimeout(resolve, 80))
    abortAllJobs()
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'cancelled')
    assert.equal(job.items.every((it) => it.status === 'cancelled'), true)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})
