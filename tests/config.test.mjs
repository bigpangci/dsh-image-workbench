import test from 'node:test'
import assert from 'node:assert/strict'

import { cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  __resetConfigCacheForTest, getConfig, getConfigLoadWarning, loadConfig, normalizeConfig, publicConfig,
  resolveProviderConfig, resolveProviderKey, updateConfig, validateConfig,
} from '../lib/config.js'
import { registerProvider } from '../lib/providers/registry.js'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { configPath } from '../lib/paths.js'

test('normalizeConfig: defaults, bounds, transparent -> png', () => {
  const c = normalizeConfig({
    providers: { 'ark-seedream': { timeoutSec: 5, retry: 99, concurrency: 0, apiKey: '  key-1234  ' } },
    defaults: { resolution: '8K', aspect: '5:4', outputFormat: 'jpeg', background: 'transparent', promptMaxChars: 10, watermark: 'yes' },
  })
  assert.equal(c.providers['ark-seedream'].timeoutSec, 30)
  assert.equal(c.providers['ark-seedream'].retry, 5)
  assert.equal(c.providers['ark-seedream'].concurrency, 1)
  assert.equal(c.providers['ark-seedream'].apiKey, 'key-1234')
  assert.equal(c.defaults.resolution, '1K')
  assert.equal(c.defaults.aspect, '3:4')
  assert.equal(c.defaults.background, 'transparent')
  assert.equal(c.defaults.outputFormat, 'png')
  assert.equal(c.defaults.promptMaxChars, 100)
  assert.equal(c.defaults.watermark, true)
  assert.equal(c.defaults.responseFormat, 'b64_json')
  assert.equal(c.defaults.agentConfirmBeforeGenerate, true)
})

test('loadConfig preserves corrupt config and reports a warning instead of silently overwriting', () => {
  const dir = makeTempRoot()
  try {
    const file = configPath()
    writeFileSync(file, '{"broken":', 'utf8')
    const cfg = loadConfig()
    assert.equal(cfg.defaults.agentConfirmBeforeGenerate, true)
    const warning = getConfigLoadWarning()
    assert.match(warning, /损坏副本/)
    assert.equal(readFileSync(file, 'utf8'), '{"broken":')
    const copies = readdirSync(path.dirname(file)).filter((name) => name.includes('config.json.corrupt-'))
    assert.equal(copies.length, 1)
    assert.equal(copies[0].includes('config.json.corrupt-'), true)
  } finally { cleanupRoot(dir) }
})

test('publicConfig masks API key and updateConfig preserves it when blank', () => {
  const dir = makeTempRoot()
  try {
    updateConfig({ providers: { 'ark-seedream': { apiKey: 'secret-abcd', baseUrl: 'https://example.com/api/v3', model: 'ep-demo' } } })
    const pub = publicConfig(getConfig(), {})
    assert.equal(pub.providers['ark-seedream'].apiKey, '')
    assert.equal(pub.providers['ark-seedream'].hasKey, true)
    assert.equal(pub.providers['ark-seedream'].keyHint, '••••abcd')
    assert.equal(pub.providers['ark-seedream'].model, 'ep-demo')

    // 前端提交其他字段时 API Key 留空：应保留旧 Key
    updateConfig({ providers: { 'ark-seedream': { apiKey: '', model: 'doubao-seedream-5-5-261028' } } })
    const saved = JSON.parse(readFileSync(configPath(), 'utf8'))
    assert.equal(saved.providers['ark-seedream'].apiKey, 'secret-abcd')
    assert.equal(saved.providers['ark-seedream'].model, 'doubao-seedream-5-5-261028')

    updateConfig({ clearKey: true })
    assert.equal(getConfig().providers['ark-seedream'].apiKey, '')
    assert.equal(publicConfig(getConfig(), {}).providers['ark-seedream'].hasKey, false)
  } finally { cleanupRoot(dir) }
})

test('validateConfig reports missing key/base/model', () => {
  __resetConfigCacheForTest()
  loadConfig()
  const errs = validateConfig(getConfig(), {})
  assert.ok(errs.some((e) => e.includes('API Key')))
  const c = normalizeConfig({
    providers: { 'ark-seedream': { baseUrl: 'ftp://x', model: '', apiKey: 'k' } },
  })
  const errs2 = validateConfig(c, {})
  assert.ok(errs2.some((e) => e.includes('http')))
  // normalizeConfig 会把空 model 回填为默认 Model ID
  assert.equal(c.providers['ark-seedream'].model, 'doubao-seedream-5-5-261028')
})

test('API key falls back to env when config key is empty', () => {
  const dir = makeTempRoot()
  try {
    const env = { ARK_API_KEY: 'env-key-wxyz' }
    const cfg = normalizeConfig({
      providers: { 'ark-seedream': { baseUrl: 'https://example.com/api/v3', model: 'ep-env', apiKey: '' } },
    })
    assert.equal(resolveProviderKey(cfg.providers['ark-seedream'], env).source, 'env')
    assert.equal(resolveProviderConfig(cfg.providers['ark-seedream'], env).apiKey, 'env-key-wxyz')

    const pub = publicConfig(cfg, env)
    assert.equal(pub.providers['ark-seedream'].apiKey, '')
    assert.equal(pub.providers['ark-seedream'].hasKey, true)
    assert.equal(pub.providers['ark-seedream'].keySource, 'env')
    assert.equal(pub.providers['ark-seedream'].keyHint, '••••wxyz')
    assert.equal(pub.providers['ark-seedream'].apiKeyEnv, 'ARK_API_KEY')

    assert.equal(validateConfig(cfg, env).some((e) => e.includes('API Key')), false)
    assert.equal(validateConfig(cfg, {}).some((e) => e.includes('API Key')), true)

    // 本地保存的 Key 优先于环境变量
    const own = normalizeConfig({ providers: { 'ark-seedream': { apiKey: 'own-key-1234', apiKeyEnv: 'ARK_API_KEY' } } })
    assert.equal(resolveProviderKey(own.providers['ark-seedream'], env).source, 'config')

    // apiKeyEnv 留空可关闭环境变量回退
    const off = normalizeConfig({ providers: { 'ark-seedream': { apiKey: '', apiKeyEnv: '' } } })
    assert.equal(off.providers['ark-seedream'].apiKeyEnv, '')
    assert.equal(resolveProviderKey(off.providers['ark-seedream'], env).source, 'none')

    // 非法环境变量名回退到默认 ARK_API_KEY
    const bad = normalizeConfig({ providers: { 'ark-seedream': { apiKeyEnv: 'BAD-NAME' } } })
    assert.equal(bad.providers['ark-seedream'].apiKeyEnv, 'ARK_API_KEY')
  } finally { cleanupRoot(dir) }
})

test('multi-provider config: normalization, activeProvider, patch and persistence', () => {
  const dir = makeTempRoot()
  try {
    registerProvider({
      id: 'mock-provider',
      label: 'Mock Provider',
      description: '测试用第二 Provider',
      capabilities: { maxRefs: 4, supportsTransparent: false },
      configDefaults: {
        baseUrl: 'https://mock.example/v1', apiKey: '', apiKeyEnv: 'MOCK_PROVIDER_KEY',
        model: 'mock-1', timeoutSec: 60, retry: 2, concurrency: 3,
      },
      configLimits: {
        timeoutSec: { min: 10, max: 120 },
        retry: { min: 0, max: 3 },
        concurrency: { min: 1, max: 4 },
      },
      async generate() { return { images: [] } },
    })
    const c = normalizeConfig({
      activeProvider: 'mock-provider',
      providers: {
        'ark-seedream': { model: 'ark-x', apiKey: 'ark-key-1' },
        'mock-provider': { model: 'mock-2', apiKey: 'mock-key-2', timeoutSec: 999, retry: 9 },
      },
    })
    assert.equal(c.activeProvider, 'mock-provider')
    assert.equal(c.providers['ark-seedream'].model, 'ark-x')
    assert.equal(c.providers['ark-seedream'].apiKey, 'ark-key-1')
    assert.equal(c.providers['mock-provider'].model, 'mock-2')
    assert.equal(c.providers['mock-provider'].timeoutSec, 120)
    assert.equal(c.providers['mock-provider'].retry, 3)
    assert.equal(c.providers['mock-provider'].apiKeyEnv, 'MOCK_PROVIDER_KEY')

    updateConfig({
      activeProvider: 'mock-provider',
      providers: {
        'ark-seedream': { apiKey: 'ark-key-1' },
        'mock-provider': { apiKey: 'mock-key-2' },
      },
    })
    updateConfig({
      activeProvider: 'mock-provider',
      providers: {
        'ark-seedream': { model: 'ark-y' },
        'mock-provider': { model: 'mock-z' },
      },
      defaults: { promptMaxChars: 500 },
    })
    const saved = loadConfig()
    assert.equal(saved.activeProvider, 'mock-provider')
    assert.equal(saved.providers['ark-seedream'].model, 'ark-y')
    assert.equal(saved.providers['ark-seedream'].apiKey, 'ark-key-1')
    assert.equal(saved.providers['mock-provider'].model, 'mock-z')
    assert.equal(saved.defaults.promptMaxChars, 500)
    const pub = publicConfig(saved)
    assert.equal(pub.providers['mock-provider'].hasKey, true)
    assert.equal(pub.providers['ark-seedream'].hasKey, true)
    assert.equal(validateConfig(saved, {}).some((e) => e.includes('API Key')), false)

    updateConfig({ activeProvider: 'ark-seedream' })
    assert.equal(getConfig().activeProvider, 'ark-seedream')
  } finally { cleanupRoot(dir) }
})
