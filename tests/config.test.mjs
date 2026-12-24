import test from 'node:test'
import assert from 'node:assert/strict'

import { cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  __resetConfigCacheForTest, applyConfigPatch, capabilitiesOf, getConfig, getConfigLoadWarning, loadConfig, normalizeConfig, publicConfig,
  resolvePreset, resolveProviderConfig, resolveProviderKey, updateConfig, validateConfig,
} from '../lib/config.js'
import { registerProvider } from '../lib/providers/registry.js'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { configPath } from '../lib/paths.js'

function presetOf(cfg, providerId = 'ark-seedream') {
  return (cfg.presets || []).find((p) => p.providerId === providerId) || null
}

test('normalizeConfig: defaults, bounds, transparent -> png', () => {
  const c = normalizeConfig({
    providers: { 'ark-seedream': { timeoutSec: 5, retry: 99, concurrency: 0, apiKey: '  key-1234  ' } },
    defaults: { resolution: '8K', aspect: '5:4', outputFormat: 'jpeg', background: 'transparent', promptMaxChars: 10, watermark: 'yes' },
  })
  assert.equal(c.version, 3)
  const ark = presetOf(c)
  assert.ok(ark)
  assert.equal(c.activePresetId, ark.id)
  assert.equal(ark.timeoutSec, 30)
  assert.equal(ark.retry, 5)
  assert.equal(ark.concurrency, 1)
  assert.equal(ark.apiKey, 'key-1234')
  assert.equal(c.defaults.resolution, '1.5K')
  assert.equal(c.defaults.aspect, '3:4')
  assert.equal(c.defaults.background, 'transparent')
  assert.equal(c.defaults.outputFormat, 'png')
  assert.equal(c.defaults.promptMaxChars, 100)
  assert.equal(c.defaults.watermark, true)
  assert.equal(c.defaults.responseFormat, 'url')
  assert.equal(c.defaults.agentConfirmBeforeGenerate, true)

  const kept = normalizeConfig({
    providers: { 'ark-seedream': { apiKey: 'k' } },
    defaults: { resolution: '1K', responseFormat: 'b64_json' },
  })
  assert.equal(kept.defaults.resolution, '1K')
  assert.equal(kept.defaults.responseFormat, 'b64_json')
})

test('loadConfig migrates v1 provider config into presets without losing key or active provider', () => {
  const dir = makeTempRoot()
  try {
    writeFileSync(configPath(), JSON.stringify({
      activeProvider: 'ark-seedream',
      providers: {
        'ark-seedream': { baseUrl: 'https://legacy.example/api/v3', model: 'legacy-model', apiKey: 'legacy-key-1234', apiKeyEnv: 'ARK_API_KEY' },
      },
      defaults: { promptMaxChars: 500 },
    }), 'utf8')
    const cfg = loadConfig()
    assert.equal(cfg.version, 3)
    assert.equal(cfg.presets.length, 1)
    const preset = cfg.presets[0]
    assert.equal(cfg.activePresetId, preset.id)
    assert.equal(preset.providerId, 'ark-seedream')
    assert.equal(preset.model, 'legacy-model')
    assert.equal(preset.apiKey, 'legacy-key-1234')
    assert.equal(preset.apiKeyEnv, 'ARK_API_KEY')
    assert.equal(cfg.defaults.promptMaxChars, 500)
  } finally { cleanupRoot(dir) }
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

test('publicConfig masks preset API key and updateConfig preserves it when blank', () => {
  const dir = makeTempRoot()
  try {
    const id = getConfig().presets[0].id
    updateConfig({ presets: [{ id, name: '主力', providerId: 'ark-seedream', apiKey: 'secret-abcd', baseUrl: 'https://example.com/api/v3', model: 'ep-demo' }] })
    const pub = publicConfig(getConfig(), {})
    const p = pub.presets.find((item) => item.id === id)
    assert.equal(p.name, '主力')
    assert.equal(p.apiKey, '')
    assert.equal(p.hasKey, true)
    assert.equal(p.keyHint, '••••abcd')
    assert.equal(p.model, 'ep-demo')

    // 前端提交其他字段时 API Key 留空：应保留旧 Key
    updateConfig({ presets: [{ id, apiKey: '', model: 'doubao-seedream-5-5-261028' }] })
    const saved = JSON.parse(readFileSync(configPath(), 'utf8'))
    const disk = saved.presets.find((item) => item.id === id)
    assert.equal(disk.apiKey, 'secret-abcd')
    assert.equal(disk.model, 'doubao-seedream-5-5-261028')

    updateConfig({ presets: [{ id, clearKey: true }] })
    assert.equal(getConfig().presets.find((item) => item.id === id).apiKey, '')
    assert.equal(publicConfig(getConfig(), {}).presets.find((item) => item.id === id).hasKey, false)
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
  assert.equal(presetOf(c).model, 'doubao-seedream-5-5-261028')
})

test('API key falls back to env when config key is empty', () => {
  const dir = makeTempRoot()
  try {
    const env = { ARK_API_KEY: 'env-key-wxyz' }
    const cfg = normalizeConfig({
      providers: { 'ark-seedream': { baseUrl: 'https://example.com/api/v3', model: 'ep-env', apiKey: '', apiKeyEnv: 'ARK_API_KEY' } },
    })
    const ark = presetOf(cfg)
    assert.equal(resolveProviderKey(ark, env).source, 'env')
    assert.equal(resolveProviderConfig(ark, env).apiKey, 'env-key-wxyz')

    const pub = publicConfig(cfg, env)
    const pubArk = pub.presets.find((item) => item.id === ark.id)
    assert.equal(pubArk.apiKey, '')
    assert.equal(pubArk.hasKey, true)
    assert.equal(pubArk.keySource, 'env')
    assert.equal(pubArk.keyHint, '••••wxyz')
    assert.equal(pubArk.apiKeyEnv, 'ARK_API_KEY')

    assert.equal(validateConfig(cfg, env).some((e) => e.includes('API Key')), false)
    assert.equal(validateConfig(cfg, {}).some((e) => e.includes('API Key')), true)

    // 本地保存的 Key 优先于环境变量
    const own = normalizeConfig({ providers: { 'ark-seedream': { apiKey: 'own-key-1234', apiKeyEnv: 'ARK_API_KEY' } } })
    assert.equal(resolveProviderKey(presetOf(own), env).source, 'config')

    // apiKeyEnv 留空可关闭环境变量回退
    const off = normalizeConfig({ providers: { 'ark-seedream': { apiKey: '', apiKeyEnv: '' } } })
    assert.equal(presetOf(off).apiKeyEnv, '')
    assert.equal(resolveProviderKey(presetOf(off), env).source, 'none')

    // 非法环境变量名回退到默认 ARK_API_KEY
    const bad = normalizeConfig({ providers: { 'ark-seedream': { apiKeyEnv: 'BAD-NAME' } } })
    assert.equal(presetOf(bad).apiKeyEnv, 'ARK_API_KEY')
  } finally { cleanupRoot(dir) }
})

test('multi-provider config migrates and supports multiple presets with independent keys and active selection', () => {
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
    const ark = presetOf(c, 'ark-seedream')
    const mock = presetOf(c, 'mock-provider')
    assert.equal(c.activePresetId, mock.id)
    assert.equal(ark.model, 'ark-x')
    assert.equal(ark.apiKey, 'ark-key-1')
    assert.equal(mock.model, 'mock-2')
    assert.equal(mock.timeoutSec, 120)
    assert.equal(mock.retry, 3)
    assert.equal(mock.apiKeyEnv, 'MOCK_PROVIDER_KEY')

    const arkId = ark.id
    const mockId = mock.id
    const secondArkId = 'preset-ark-fast'
    updateConfig({
      activePresetId: mockId,
      presets: [
        { id: arkId, providerId: 'ark-seedream', apiKey: 'ark-key-1', apiKeyEnv: 'ARK_API_KEY' },
        { id: mockId, providerId: 'mock-provider', apiKey: 'mock-key-2', apiKeyEnv: 'MOCK_PROVIDER_KEY' },
        { id: secondArkId, name: 'Seedream 快速', providerId: 'ark-seedream', model: 'ark-fast', apiKey: 'ark-fast-key' },
      ],
    })
    updateConfig({
      activePresetId: secondArkId,
      presets: [
        { id: arkId, model: 'ark-y' },
        { id: mockId, model: 'mock-z' },
        { id: secondArkId, name: 'Seedream 快速 2' },
      ],
      defaults: { promptMaxChars: 500 },
    })
    const saved = loadConfig()
    const savedArk = saved.presets.find((p) => p.id === arkId)
    const savedMock = saved.presets.find((p) => p.id === mockId)
    const savedFast = saved.presets.find((p) => p.id === secondArkId)
    assert.equal(saved.activePresetId, secondArkId)
    assert.equal(savedArk.model, 'ark-y')
    assert.equal(savedArk.apiKey, 'ark-key-1')
    assert.equal(savedMock.model, 'mock-z')
    assert.equal(savedMock.apiKey, 'mock-key-2')
    assert.equal(savedFast.model, 'ark-fast')
    assert.equal(savedFast.apiKey, 'ark-fast-key')
    assert.equal(savedFast.apiKeyEnv, 'IWB_PRESET_PRESET_ARK_FAST')
    assert.equal(saved.defaults.promptMaxChars, 500)
    const pub = publicConfig(saved)
    assert.equal(pub.presets.find((p) => p.id === mockId).hasKey, true)
    assert.equal(validateConfig(saved, {}, mockId).some((e) => e.includes('API Key')), false)
    const selected = resolvePreset(saved, secondArkId)
    assert.equal(selected.presetName, 'Seedream 快速 2')
    assert.equal(selected.providerCfg.model, 'ark-fast')
    assert.throws(() => resolvePreset(saved, 'missing-preset'), (e) => e.status === 400)

    updateConfig({ activePresetId: arkId })
    assert.equal(getConfig().activePresetId, arkId)

    const removeAll = () => applyConfigPatch(getConfig(), { removePresetIds: getConfig().presets.map((p) => p.id) })
    assert.throws(removeAll, (e) => e.status === 400 && /至少保留一个/.test(e.message))
  } finally { cleanupRoot(dir) }
})

test('partial defaults patch only updates automation fields and preserves model defaults', () => {
  const base = normalizeConfig({ defaults: { resolution: '2K', aspect: '16:9', agentConfirmBeforeGenerate: false } })
  const patched = applyConfigPatch(base, {
    defaults: {
      autoOrganizeAfterGenerate: true,
      autoOrganizeTag: false,
      autoOrganizeFavoriteScore: 91,
      autoOrganizeLibraryCategory: 'outfits',
    },
  })
  assert.equal(patched.defaults.resolution, '2K')
  assert.equal(patched.defaults.aspect, '16:9')
  assert.equal(patched.defaults.agentConfirmBeforeGenerate, false)
  assert.equal(patched.defaults.autoOrganizeAfterGenerate, true)
  assert.equal(patched.defaults.autoOrganizeTag, false)
  assert.equal(patched.defaults.autoOrganizeFavoriteScore, 91)
  assert.equal(patched.defaults.autoOrganizeLibraryCategory, 'outfits')
})

test('preset capability overrides only shrink provider capabilities', () => {
  const base = capabilitiesOf(resolvePreset(normalizeConfig({}), '').provider)
  assert.equal(base.supportsTransparent, true)
  const cfg = normalizeConfig({
    activePresetId: 'cap-preset',
    presets: [{
      id: 'cap-preset',
      name: '能力限制',
      providerId: 'ark-seedream',
      capabilities: {
        resolutions: ['1K'],
        aspects: ['1:1', '9:16', '99:1'],
        supportsTransparent: false,
        maxRefs: 2,
        maxImagesPerRequest: 99,
      },
    }],
  })
  const preset = cfg.presets.find((p) => p.id === 'cap-preset')
  assert.deepEqual(preset.capabilities.resolutions, ['1K'])
  assert.deepEqual(preset.capabilities.aspects, ['1:1', '9:16'])
  assert.equal(preset.capabilities.supportsTransparent, false)
  assert.equal(preset.capabilities.maxRefs, 2)
  const resolved = resolvePreset(cfg, 'cap-preset')
  assert.deepEqual(resolved.caps.resolutions, ['1K'])
  assert.deepEqual(resolved.caps.aspects, ['1:1', '9:16'])
  assert.equal(resolved.caps.supportsTransparent, false)
  assert.equal(resolved.caps.backgrounds.includes('transparent'), false)
  assert.equal(resolved.caps.maxRefs, 2)
  assert.equal(validateConfig(cfg, { ARK_API_KEY: 'k' }, 'cap-preset').length, 0)
})

test('legacy presets with the same provider/key migrate into one shared account', () => {
  const cfg = normalizeConfig({
    activePresetId: 'legacy-5-5',
    presets: [
      { id: 'legacy-5-5', name: '5.5', providerId: 'ark-seedream', baseUrl: 'https://ark.example/api/v3', apiKey: 'shared-key', apiKeyEnv: 'ARK_API_KEY', model: 'doubao-seedream-5-5-261028' },
      { id: 'legacy-flash', name: 'flash', providerId: 'ark-seedream', baseUrl: 'https://ark.example/api/v3', apiKey: 'shared-key', apiKeyEnv: 'ARK_API_KEY', model: 'doubao-seedream-5-0-flash-260915' },
      { id: 'legacy-other', name: 'other', providerId: 'ark-seedream', baseUrl: 'https://other.example/api/v3', apiKey: 'other-key', apiKeyEnv: 'ARK_API_KEY', model: 'doubao-seedream-5-5-261028' },
    ],
  })
  assert.equal(cfg.accounts.length, 2)
  const sharedId = cfg.presets.find((p) => p.id === 'legacy-5-5').accountId
  assert.equal(cfg.presets.find((p) => p.id === 'legacy-flash').accountId, sharedId)
  assert.notEqual(cfg.presets.find((p) => p.id === 'legacy-other').accountId, sharedId)
  assert.equal(cfg.accounts.find((a) => a.id === sharedId).apiKey, 'shared-key')
  assert.equal(cfg.presets.find((p) => p.id === 'legacy-flash').model, 'doubao-seedream-5-0-flash-260915')
  assert.equal(cfg.presets.find((p) => p.id === 'legacy-flash').baseUrl, 'https://ark.example/api/v3')
})

test('v3 accounts share key across models and update once for all models', () => {
  const dir = makeTempRoot()
  try {
    const initial = getConfig()
    updateConfig({
      removeAccountIds: initial.accounts.map((a) => a.id),
      removePresetIds: initial.presets.map((p) => p.id),
      accounts: [{
        id: 'account-ark',
        name: '火山方舟',
        providerId: 'ark-seedream',
        baseUrl: 'https://ark.example/api/v3',
        apiKey: 'shared-key-1234',
        apiKeyEnv: 'ARK_API_KEY',
        timeoutSec: 45,
        retry: 2,
        concurrency: 3,
      }],
      presets: [
        { id: 'model-5-5', name: '5.5 主力', accountId: 'account-ark', providerId: 'ark-seedream', model: 'doubao-seedream-5-5-261028' },
        { id: 'model-flash', name: 'flash 草稿', accountId: 'account-ark', providerId: 'ark-seedream', model: 'doubao-seedream-5-0-flash-260915' },
      ],
      activePresetId: 'model-flash',
    })
    const cfg = getConfig()
    assert.equal(cfg.accounts.length, 1)
    assert.equal(cfg.presets.find((p) => p.id === 'model-5-5').accountId, 'account-ark')
    assert.equal(cfg.presets.find((p) => p.id === 'model-flash').apiKey, 'shared-key-1234')
    assert.equal(cfg.presets.find((p) => p.id === 'model-flash').timeoutSec, 45)
    assert.equal(cfg.presets.find((p) => p.id === 'model-flash').concurrency, 3)
    assert.equal(cfg.activePresetId, 'model-flash')

    const pub = publicConfig(cfg, {})
    assert.equal(pub.accounts[0].apiKey, '')
    assert.equal(pub.accounts[0].hasKey, true)
    assert.equal(pub.accounts[0].keyHint, '••••1234')
    assert.equal(pub.accounts[0].modelCount, 2)
    assert.equal(pub.presets.find((p) => p.id === 'model-flash').accountName, '火山方舟')

    updateConfig({ accounts: [{ id: 'account-ark', apiKey: 'new-shared-5678' }] })
    assert.equal(getConfig().presets.every((p) => p.apiKey === 'new-shared-5678'), true)
    updateConfig({ presets: [{ id: 'model-5-5', model: 'doubao-seedream-5-0-pro-260628' }] })
    assert.equal(getConfig().presets.find((p) => p.id === 'model-5-5').apiKey, 'new-shared-5678')

    assert.throws(
      () => updateConfig({ removeAccountIds: ['account-ark'] }),
      (e) => e.status === 400 && /被删除的供应商账号/.test(e.message),
    )
    updateConfig({
      accounts: [{ id: 'account-backup', name: '备用账号', providerId: 'ark-seedream', apiKey: 'backup-key' }],
      presets: [{ id: 'model-4-0', name: '4.0', accountId: 'account-backup', providerId: 'ark-seedream', model: 'doubao-seedream-4-0-260415' }],
    })
    assert.equal(getConfig().presets.find((p) => p.id === 'model-4-0').accountId, 'account-backup')
    assert.equal(getConfig().accounts.length, 2)
  } finally { cleanupRoot(dir) }
})
