import test from 'node:test'
import assert from 'node:assert/strict'

import * as seedream from '../lib/providers/ark-seedream.js'
import { estimateImageCost, estimatePlanCost } from '../lib/budget.js'

const providerCfg = { pricePerImage: 0, priceCurrency: 'CNY' }

function planOf(overrides = {}) {
  return {
    provider: seedream,
    providerCfg,
    resolution: '1K',
    aspect: '3:4',
    count: 1,
    providerRefs: [],
    ...overrides,
  }
}

test('Seedream pricing maps standard resolution/aspect pairs to official tiers', () => {
  assert.equal(seedream.estimateOutputPixels('1K', '3:4'), 864 * 1152)
  assert.equal(seedream.estimateOutputPixels('1.5K', '3:4'), 1344 * 1792)
  assert.equal(seedream.estimateOutputPixels('2K', '3:4'), 1776 * 2368)
  assert.equal(seedream.estimateOutputPixels('2K', 'unknown'), null)

  assert.equal(seedream.priceForOutput({ resolution: '1K', aspect: '3:4' }), 0.13)
  assert.equal(seedream.priceForOutput({ resolution: '1.5K', aspect: '3:4' }), 0.13)
  assert.equal(seedream.priceForOutput({ resolution: '2K', aspect: '3:4' }), 0.23)
  assert.equal(seedream.priceForOutput({ resolution: '2K', aspect: '16:9' }), 0.23)
  assert.equal(seedream.priceForOutputPixels(2_610_000), 0.13)
  assert.equal(seedream.priceForOutputPixels(2_610_001), 0.23)
  assert.equal(seedream.priceForOutputPixels(4_630_001), 0.52)
  assert.equal(seedream.priceForOutputPixels(8_300_001), null)
})

test('estimatePlanCost includes input images repeated per request', () => {
  const refs = Array.from({ length: 10 }, () => ({ dataUri: 'data:image/png;base64,a' }))

  const twoK = estimatePlanCost(planOf({ resolution: '2K', count: 4, providerRefs: refs }))
  assert.equal(twoK.known, true)
  assert.equal(twoK.requests, 4)
  assert.equal(twoK.inputImages, 10)
  assert.equal(twoK.inputAmount, 2)
  assert.equal(twoK.outputAmount, 0.92)
  assert.equal(twoK.amount, 2.92)
  assert.equal(twoK.unitPrice, 0.23)

  const onePointFiveK = estimatePlanCost(planOf({ resolution: '1.5K', count: 4, providerRefs: refs }))
  assert.equal(onePointFiveK.outputAmount, 0.52)
  assert.equal(onePointFiveK.amount, 2.52)
})

test('5.0-pro profile prices first input image free per request and pixel tiers', () => {
  const refs = Array.from({ length: 2 }, () => ({ dataUri: 'data:image/png;base64,a' }))
  const cost = estimatePlanCost(planOf({
    providerCfg: { ...providerCfg, model: 'doubao-seedream-5-0-pro-260628' },
    resolution: '1.5K',
    aspect: '3:4',
    count: 2,
    providerRefs: refs,
  }))
  assert.equal(cost.known, true)
  assert.equal(cost.outputUnitPrice, 0.30)
  assert.equal(cost.outputAmount, 0.60)
  assert.equal(cost.inputUnitPrice, 0.02)
  assert.equal(cost.inputFreePerRequest, 1)
  assert.equal(cost.inputAmount, 0.04)
  assert.equal(cost.amount, 0.64)

  const single = estimatePlanCost(planOf({
    providerCfg: { ...providerCfg, model: 'doubao-seedream-5-0-pro-260628' },
    resolution: '2K',
    aspect: '3:4',
    count: 1,
    providerRefs: refs.slice(0, 1),
  }))
  assert.equal(single.outputAmount, 0.60)
  assert.equal(single.inputAmount, 0)
  assert.equal(single.amount, 0.60)
})

test('4.0 profile uses flat output price and free input images', () => {
  const refs = Array.from({ length: 14 }, () => ({ dataUri: 'data:image/png;base64,a' }))
  const cost = estimatePlanCost(planOf({
    providerCfg: { ...providerCfg, model: 'doubao-seedream-4-0-260415' },
    resolution: '4K',
    aspect: '1:1',
    count: 1,
    providerRefs: refs,
  }))
  assert.equal(cost.known, true)
  assert.equal(cost.outputUnitPrice, 0.20)
  assert.equal(cost.outputAmount, 0.20)
  assert.equal(cost.inputImages, 14)
  assert.equal(cost.inputAmount, 0)
  assert.equal(cost.amount, 0.20)
})

test('5.0-flash profile uses flat output price with free input images', () => {
  const refs = Array.from({ length: 10 }, () => ({ dataUri: 'data:image/png;base64,a' }))
  const cost = estimatePlanCost(planOf({
    providerCfg: { ...providerCfg, model: 'doubao-seedream-5-0-flash-260915' },
    resolution: '2K',
    count: 4,
    providerRefs: refs,
  }))
  assert.equal(cost.known, true)
  assert.equal(cost.outputUnitPrice, 0.12)
  assert.equal(cost.outputAmount, 0.48)
  assert.equal(cost.inputImages, 10)
  assert.equal(cost.inputAmount, 0)
  assert.equal(cost.amount, 0.48)
})

test('layer decomposition estimate uses max layers plus one input image', () => {
  const plan = planOf({
    resolution: '1K',
    aspect: '3:4',
    providerRefs: [{ dataUri: 'data:image/png;base64,a' }],
    layerDecomposition: { maxImages: 3, size: '1K' },
  })
  const cost = estimatePlanCost(plan)
  assert.equal(cost.known, true)
  assert.equal(cost.requests, 1)
  assert.equal(cost.outputAmount, 0.39)
  assert.equal(cost.inputAmount, 0.05)
  assert.equal(cost.amount, 0.44)
})

test('manual pricePerImage remains an all-in per-image override', () => {
  const refs = Array.from({ length: 10 }, () => ({ dataUri: 'data:image/png;base64,a' }))
  const cost = estimatePlanCost(planOf({
    providerCfg: { pricePerImage: 0.5, priceCurrency: 'CNY' },
    resolution: '2K',
    count: 4,
    providerRefs: refs,
  }))
  assert.equal(cost.known, true)
  assert.equal(cost.mode, 'manual')
  assert.equal(cost.amount, 2)
  assert.equal(cost.inputAmount, 0)
})

test('providers without static pricing stay unknown when manual price is unset', () => {
  const cost = estimatePlanCost({
    provider: { capabilities: { maxImagesPerRequest: 1 } },
    providerCfg,
    resolution: '1K',
    aspect: '1:1',
    count: 1,
    providerRefs: [],
  })
  assert.equal(cost.known, false)
  assert.equal(cost.amount, null)
  assert.equal(cost.mode, 'unknown')
})

test('estimateImageCost prefers actual result dimensions and input image count', () => {
  const plan = planOf({ resolution: '2K', aspect: '3:4', providerRefs: [{}, {}] })
  const actual = estimateImageCost(plan, { width: 1344, height: 1792, inputImages: 2 })
  assert.equal(actual.outputUnitPrice, 0.13)
  assert.equal(actual.inputImages, 2)
  assert.equal(actual.inputAmount, 0.1)
  assert.equal(actual.amount, 0.23)
})
