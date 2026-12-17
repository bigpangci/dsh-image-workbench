import test from 'node:test'
import assert from 'node:assert/strict'

import { cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  __resetConfigCacheForTest, getConfig, loadConfig, normalizeConfig, publicConfig,
  resolveProviderConfig, resolveProviderKey, updateConfig, validateConfig,
} from '../lib/config.js'
import { readFileSync } from 'node:fs'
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
