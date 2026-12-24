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
    const proId = 'preset-pro'
    const fourId = 'preset-4-0'
    const epId = 'preset-ep-flash'
    updateConfig({
      activePresetId: base.id,
      presets: [
        { ...base, id: base.id, name: '5.5 主力', model: 'doubao-seedream-5-5-261028' },
        { ...base, id: flashId, name: '5.0-flash 草稿', model: 'doubao-seedream-5-0-flash-260915' },
        { ...base, id: proId, name: '5.0-pro 主力', model: 'doubao-seedream-5-0-pro-260628' },
        { ...base, id: fourId, name: '4.0 组图前草稿', model: 'doubao-seedream-4-0-260415' },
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

    const proPub = pub.presets.find((p) => p.id === proId)
    assert.deepEqual(proPub.capabilitiesResolved.backgrounds, ['opaque', 'transparent'])
    assert.equal(proPub.capabilitiesResolved.supportsTransparentTextToImage, false)
    assert.equal(proPub.pricingResolved.inputPerImage, 0.02)
    assert.equal(proPub.pricingResolved.inputFreePerRequest, 1)
    assert.equal(proPub.pricingResolved.outputByPixels[0].price, 0.30)
    const fourPub = pub.presets.find((p) => p.id === fourId)
    assert.equal(fourPub.capabilitiesResolved.maxRefs, 14)
    assert.deepEqual(fourPub.capabilitiesResolved.resolutions, ['1K', '2K', '4K'])
    assert.deepEqual(fourPub.capabilitiesResolved.outputFormats, ['jpeg'])
    assert.deepEqual(fourPub.capabilitiesResolved.backgrounds, ['opaque'])
    assert.equal(fourPub.pricingResolved.perImage, 0.20)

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

    const proResolved = resolvePreset(cfg, proId)
    assert.equal(proResolved.caps.maxRefs, 10)
    assert.equal(proResolved.caps.supportsInteractiveEdit, true)
    const fourResolved = resolvePreset(cfg, fourId)
    assert.equal(fourResolved.caps.maxRefs, 14)
    assert.equal(fourResolved.caps.supportsTransparent, false)
    assert.equal(fourResolved.caps.supportsInteractiveEdit, false)
    const fourPlan = planGeneration({
      presetId: fourId,
      mode: 'free',
      prompt: '4.0 草稿',
      aspect: '1:1',
      resolution: '4K',
      outputFormat: 'jpeg',
      background: 'opaque',
      refs: [],
    })
    assert.equal(fourPlan.providerCfg.model, 'doubao-seedream-4-0-260415')
    assert.equal(fourPlan.resolution, '4K')
    assert.equal(fourPlan.outputFormat, 'jpeg')
    const fourCost = estimatePlanCost(fourPlan)
    assert.equal(fourCost.known, true)
    assert.equal(fourCost.amount, 0.20)
    assert.throws(
      () => planGeneration({ presetId: fourId, mode: 'free', prompt: 'transparent', background: 'transparent' }),
      (e) => e.status === 400,
    )
    updateConfig({ activePresetId: fourId })
    const fourCfg = getConfig()
    assert.ok(['1K', '2K', '4K'].includes(fourCfg.defaults.resolution))
    assert.equal(fourCfg.defaults.outputFormat, 'jpeg')
    assert.equal(fourCfg.defaults.background, 'opaque')
  } finally {
    cleanupRoot(dir)
  }
})
