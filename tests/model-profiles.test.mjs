import test from 'node:test'
import assert from 'node:assert/strict'

import { cleanupRoot, configureMockProvider, makeTempRoot } from './helpers.mjs'
import { getConfig, publicConfig, resolvePreset, updateConfig } from '../lib/config.js'
import { planGeneration } from '../lib/engine.js'
import { estimatePlanCost, pricingStatus } from '../lib/budget.js'

test('model profiles flow into preset capabilities, pricing and planning', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1/api/v3')
    const base = getConfig().presets[0]
    const flashId = 'preset-flash'
    const epId = 'preset-ep-flash'
    updateConfig({
      activePresetId: base.id,
      presets: [
        { ...base, id: base.id, name: '5.5 主力', model: 'doubao-seedream-5-5-261028' },
        { ...base, id: flashId, name: '5.0-flash 草稿', model: 'doubao-seedream-5-0-flash-260915' },
        { ...base, id: epId, name: 'ep 草稿', model: 'ep-demo-endpoint', modelProfile: '5.0-flash' },
      ],
    })
    const cfg = getConfig()
    const pub = publicConfig(cfg, {})
    const flashPub = pub.presets.find((p) => p.id === flashId)
    assert.deepEqual(flashPub.capabilitiesResolved.backgrounds, ['opaque', 'transparent'])
    assert.equal(flashPub.capabilitiesResolved.supportsTransparentTextToImage, false)
    assert.equal(flashPub.capabilitiesResolved.supportsLayerDecomposition, false)
    assert.equal(flashPub.pricingResolved.inputPerImage, 0)
    assert.equal(flashPub.pricingResolved.perImage, 0.12)
    const mainPub = pub.presets.find((p) => p.id === base.id)
    assert.ok(mainPub.capabilitiesResolved.backgrounds.includes('auto'))
    assert.equal(mainPub.pricingResolved.inputPerImage, 0.05)

    const resolved = resolvePreset(cfg, flashId)
    assert.deepEqual(resolved.caps.backgrounds, ['opaque', 'transparent'])
    assert.equal(resolved.caps.supportsTransparentTextToImage, false)
    const epResolved = resolvePreset(cfg, epId)
    assert.deepEqual(epResolved.caps.backgrounds, ['opaque', 'transparent'])

    const status = pricingStatus(flashId)
    assert.equal(status.configured, true)
    assert.equal(status.unitPrice, 0.12)
    assert.equal(status.inputUnitPrice, 0)
    assert.equal(status.pricing.inputPerImage, 0)

    const plan = planGeneration({
      presetId: flashId,
      mode: 'free',
      prompt: '5.0-flash 草稿',
      aspect: '1:1',
      resolution: '2K',
      refs: [],
    })
    assert.equal(plan.providerCfg.model, 'doubao-seedream-5-0-flash-260915')
    const cost = estimatePlanCost(plan)
    assert.equal(cost.known, true)
    assert.equal(cost.amount, 0.12)
    assert.equal(cost.inputUnitPrice, 0)

    assert.throws(
      () => planGeneration({ presetId: flashId, mode: 'free', prompt: '自动背景', background: 'auto' }),
      (e) => e.status === 400 && /背景类型不合法/.test(e.message),
    )
    assert.throws(
      () => planGeneration({ presetId: flashId, mode: 'free', prompt: '透明文生图', background: 'transparent' }),
      (e) => e.status === 400 && /文生图透明背景/.test(e.message),
    )
  } finally {
    cleanupRoot(dir)
  }
})
