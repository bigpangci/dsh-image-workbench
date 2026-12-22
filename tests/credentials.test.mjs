import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync } from 'node:fs'

import {
  PNG_1X1, cleanupRoot, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { updateConfig, getConfig } from '../lib/config.js'
import { resetCredentialBinding } from '../lib/credentials.js'
import { abortAllJobs, getJob } from '../lib/engine.js'
import { createHandler } from '../lib/http.js'
import { apply } from '../lib/index.js'
import { configPath } from '../lib/paths.js'

function createMockService(initial = {}) {
  const store = new Map(Object.entries(initial))
  const calls = { set: [], unset: [], resolve: [] }
  return {
    store,
    calls,
    async resolve(ref) {
      calls.resolve.push(ref)
      if (!store.has(ref)) return undefined
      return { value: store.get(ref), source: 'file' }
    },
    async describe(ref) {
      const configured = store.has(ref)
      return { configured, source: configured ? 'file' : undefined, writable: true, masked: configured ? `••••${store.get(ref).slice(-4)}` : '' }
    },
    async set(ref, value) {
      calls.set.push([ref, value])
      store.set(ref, value)
    },
    async unset(ref) {
      calls.unset.push(ref)
      store.delete(ref)
    },
  }
}

async function withServer(handler, fn) {
  const server = http.createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    return await fn(base)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
}

test('DSH credentials service resolves and stores API key without config plaintext', async () => {
  const dir = makeTempRoot()
  const prevEnv = process.env.ARK_API_KEY
  delete process.env.ARK_API_KEY
  try {
    const cfg0 = getConfig()
    const presetId = cfg0.presets[0].id
    updateConfig({
      presets: [{ id: presetId, name: 'DSH 预设', providerId: 'ark-seedream', baseUrl: 'https://example.test/api/v3', model: 'ep-dsh', apiKey: '', apiKeyEnv: 'ARK_API_KEY' }],
    })
    const service = createMockService({ ARK_API_KEY: 'dsh-key-5555' })
    const handler = createHandler({ credentials: service })

    await withServer(handler, async (base) => {
      const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
      const p = state.config.presets.find((item) => item.id === presetId)
      assert.equal(p.apiKey, '')
      assert.equal(p.hasKey, true)
      assert.equal(p.keySource, 'dsh-credentials')
      assert.equal(p.keyHint, '••••5555')
      assert.equal(p.apiKeyEnv, 'ARK_API_KEY')
      assert.ok(service.calls.resolve.includes('ARK_API_KEY'))

      const test = await fetch(`${base}/api/image-workbench/config/test`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ probe: false }),
      }).then((r) => r.json())
      assert.equal(test.ok, true)
      assert.equal(test.kind, 'validate')

      // 通过配置页保存新 Key：写入 DSH 凭据服务，不写进 config.json
      const saved = await fetch(`${base}/api/image-workbench/config`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          activePresetId: presetId,
          presets: [{ id: presetId, name: 'DSH 预设', providerId: 'ark-seedream', apiKey: 'dsh-new-9999', baseUrl: 'https://example.test/api/v3', model: 'ep-dsh', timeoutSec: 30, retry: 0, concurrency: 1, apiKeyEnv: 'ARK_API_KEY' }],
          defaults: { resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque', watermark: false, promptMaxChars: 300, compactPrompt: true },
        }),
      }).then((r) => r.json())
      assert.equal(saved.ok, true)
      const savedP = saved.config.presets.find((item) => item.id === presetId)
      assert.equal(savedP.keySource, 'dsh-credentials')
      assert.equal(savedP.keyHint, '••••9999')
      assert.equal(service.store.get('ARK_API_KEY'), 'dsh-new-9999')
      const disk = JSON.parse(readFileSync(configPath(), 'utf8'))
      assert.equal(disk.presets.find((item) => item.id === presetId).apiKey, '')

      // 清除：unset 凭据，同时清空本地配置
      const cleared = await fetch(`${base}/api/image-workbench/config`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ presets: [{ id: presetId, clearKey: true }] }),
      }).then((r) => r.json())
      assert.equal(cleared.ok, true)
      assert.equal(cleared.config.presets.find((item) => item.id === presetId).hasKey, false)
      assert.equal(service.store.has('ARK_API_KEY'), false)
      assert.ok(service.calls.unset.includes('ARK_API_KEY'))
    })
  } finally {
    resetCredentialBinding()
    if (prevEnv === undefined) delete process.env.ARK_API_KEY
    else process.env.ARK_API_KEY = prevEnv
    cleanupRoot(dir)
  }
})

test('workbench_context refreshes DSH credentials on cold start', async () => {
  const dir = makeTempRoot()
  const prevEnv = process.env.ARK_API_KEY
  delete process.env.ARK_API_KEY
  try {
    const cfg0 = getConfig()
    const presetId = cfg0.presets[0].id
    updateConfig({
      presets: [{ id: presetId, name: '冷启动预设', providerId: 'ark-seedream', baseUrl: 'https://example.test/api/v3', model: 'ep-cold', apiKey: '', apiKeyEnv: 'ARK_API_KEY' }],
    })
    const service = createMockService({ ARK_API_KEY: 'dsh-cold-7777' })
    const tools = []
    const effects = []
    const pluginCtx = {
      credentials: service,
      get(name) { return name === 'credentials' ? service : undefined },
      effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
      tools: { register(def) { tools.push(def); return () => {} } },
      webServer: { register() { return () => {} } },
      logger: { info() {}, warn() {}, error() {} },
    }
    try {
      resetCredentialBinding()
      apply(pluginCtx)
      const tool = tools.find((item) => item.name === 'workbench_context')
      assert.ok(tool)
      const brief = JSON.parse(await tool.execute({}, {}))
      const preset = brief.presets.find((item) => item.id === presetId)
      assert.equal(preset.hasKey, true)
      assert.equal(preset.keySource, 'dsh-credentials')
      assert.equal(preset.keyHint, '••••7777')
      assert.ok(service.calls.resolve.includes('ARK_API_KEY'))
    } finally {
      for (const dispose of effects.reverse()) {
        try { dispose() } catch { /* ignore */ }
      }
    }
  } finally {
    resetCredentialBinding()
    if (prevEnv === undefined) delete process.env.ARK_API_KEY
    else process.env.ARK_API_KEY = prevEnv
    cleanupRoot(dir)
  }
})

test('DSH credentials key is used for generation requests', async () => {
  const dir = makeTempRoot()
  const prevEnv = process.env.ARK_API_KEY
  delete process.env.ARK_API_KEY
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    updateConfig({
      providers: { 'ark-seedream': { baseUrl: mock.baseUrl, apiKey: '', apiKeyEnv: 'ARK_API_KEY', timeoutSec: 30, retry: 0, concurrency: 1 } },
      defaults: { resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque', watermark: false, promptMaxChars: 300, compactPrompt: true },
    })
    const service = createMockService({ ARK_API_KEY: 'dsh-gen-4321' })
    const handler = createHandler({ credentials: service })
    await withServer(handler, async (base) => {
      const preview = await fetch(`${base}/api/image-workbench/workbench/generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'free', prompt: 'credentials smoke', count: 1 }),
      }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.ok(preview.confirmToken)
      assert.ok(preview.preview.apiPrompt.includes('credentials smoke'))
      const gen = await fetch(`${base}/api/image-workbench/workbench/generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirmToken: preview.confirmToken }),
      }).then((r) => r.json())
      assert.equal(gen.ok, true)
      assert.equal(gen.prompt, preview.preview.apiPrompt)
      const job = await waitForJob(getJob, gen.jobId)
      assert.equal(job.status, 'done')
      assert.equal(mock.requests.at(-1).headers.authorization, 'Bearer dsh-gen-4321')
    })
  } finally {
    abortAllJobs()
    resetCredentialBinding()
    if (prevEnv === undefined) delete process.env.ARK_API_KEY
    else process.env.ARK_API_KEY = prevEnv
    await mock.close()
    cleanupRoot(dir)
  }
})
