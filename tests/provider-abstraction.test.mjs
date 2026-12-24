import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { createHandler } from '../lib/http.js'
import { registerProvider } from '../lib/providers/registry.js'
import { cleanupRoot, makeTempRoot } from './helpers.mjs'

test('HTTP config exposes provider descriptors and switches activeProvider generically', async () => {
  const dir = makeTempRoot()
  registerProvider({
    id: 'test-provider',
    label: 'Test Image Provider',
    description: '用于验证多 Provider 配置抽象',
    capabilities: { maxRefs: 4, supportsTransparent: false },
    configDefaults: {
      baseUrl: 'https://provider.example/v1', apiKey: '', apiKeyEnv: 'TEST_PROVIDER_KEY',
      model: 'test-model-1', timeoutSec: 45, retry: 2, concurrency: 3,
    },
    configLimits: {
      timeoutSec: { min: 10, max: 120 },
      retry: { min: 0, max: 4 },
      concurrency: { min: 1, max: 4 },
    },
    async generate() { return { images: [] } },
  })
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const initial = await fetch(`${base}/api/image-workbench/config`).then((r) => r.json())
    assert.ok(Array.isArray(initial.providers))
    assert.equal(initial.providers.length >= 2, true)
    const desc = initial.providers.find((p) => p.id === 'test-provider')
    assert.equal(desc.label, 'Test Image Provider')
    assert.equal(desc.description, '用于验证多 Provider 配置抽象')
    assert.equal(desc.capabilities.maxRefs, 4)
    assert.equal(desc.defaults.model, 'test-model-1')
    assert.equal(desc.limits.timeoutSec.max, 120)

    const saved = await fetch(`${base}/api/image-workbench/config`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        activePresetId: 'preset-test',
        presets: [{
          id: 'preset-test',
          name: 'Test 预设',
          providerId: 'test-provider',
          baseUrl: 'https://provider.example/v1',
          apiKey: 'test-secret-1234',
          apiKeyEnv: 'TEST_PROVIDER_KEY',
          model: 'test-model-2',
          timeoutSec: 999,
          retry: 9,
          concurrency: 8,
        }],
        defaults: { promptMaxChars: 420 },
      }),
    }).then((r) => r.json())
    assert.equal(saved.ok, true)
    assert.equal(saved.config.activePresetId, 'preset-test')
    const p = saved.config.presets.find((item) => item.id === 'preset-test')
    assert.equal(p.providerId, 'test-provider')
    assert.equal(p.model, 'test-model-2')
    assert.equal(p.timeoutSec, 120)
    assert.equal(p.retry, 4)
    assert.equal(p.concurrency, 4)
    assert.equal(p.hasKey, true)
    assert.equal(p.apiKey, '')
    assert.equal(saved.config.defaults.promptMaxChars, 420)

    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.equal(state.providerId, 'test-provider')
    assert.equal(state.presetId, 'preset-test')
    assert.equal(state.config.activePresetId, 'preset-test')
    assert.equal(state.providers.some((x) => x.id === 'test-provider'), true)

    const probe = await fetch(`${base}/api/image-workbench/config/test`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ preset: { id: 'preset-test', providerId: 'test-provider', model: 'test-model-3' }, probe: false }),
    }).then((r) => r.json())
    assert.equal(probe.ok, true)
    assert.match(probe.message || '', /配置格式有效|通过/)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})

test('HTTP config saves a shared provider account key once for multiple models', async () => {
  const dir = makeTempRoot()
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const initial = await fetch(`${base}/api/image-workbench/config`).then((r) => r.json())
    const saved = await fetch(`${base}/api/image-workbench/config`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        removeAccountIds: (initial.config.accounts || []).map((a) => a.id),
        removePresetIds: (initial.config.presets || []).map((p) => p.id),
        accounts: [{
          id: 'account-main', name: '火山方舟', providerId: 'ark-seedream',
          baseUrl: 'https://ark.example/api/v3', apiKey: 'shared-secret-1234', apiKeyEnv: 'ARK_API_KEY',
          timeoutSec: 45, retry: 2, concurrency: 3,
        }],
        presets: [
          { id: 'model-55', name: '5.5', accountId: 'account-main', providerId: 'ark-seedream', model: 'doubao-seedream-5-5-261028' },
          { id: 'model-flash', name: 'flash', accountId: 'account-main', providerId: 'ark-seedream', model: 'doubao-seedream-5-0-flash-260915' },
        ],
        activePresetId: 'model-flash',
      }),
    }).then((r) => r.json())
    assert.equal(saved.ok, true)
    assert.equal(saved.config.accounts.length, 1)
    assert.equal(saved.config.accounts[0].apiKey, '')
    assert.equal(saved.config.accounts[0].hasKey, true)
    assert.equal(saved.config.accounts[0].modelCount, 2)
    assert.equal(saved.config.presets.every((p) => p.accountId === 'account-main' && p.hasKey === true), true)
    assert.equal(saved.config.activePresetId, 'model-flash')

    const cleared = await fetch(`${base}/api/image-workbench/config`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accounts: [{ id: 'account-main', clearKey: true }] }),
    }).then((r) => r.json())
    assert.equal(cleared.ok, true)
    assert.equal(cleared.config.accounts[0].hasKey, false)
    assert.equal(cleared.config.presets.every((p) => p.hasKey === false), true)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})
