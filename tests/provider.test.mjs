import test from 'node:test'
import assert from 'node:assert/strict'

import { PNG_1X1, startMockArk } from './helpers.mjs'
import {
  ApiError, buildRequestBody, capabilitiesFor, generate, modelProfiles, pricingFor, priceForOutput, profileFor, testConnection, validateConfig,
} from '../lib/providers/ark-seedream.js'

const providerCfg = {
  baseUrl: 'https://ark.example.test/api/v3',
  apiKey: 'test-key',
  model: 'doubao-seedream-5-5-261028',
  timeoutSec: 30,
  retry: 1,
  concurrency: 2,
}
const defaults = {
  resolution: '1K',
  outputFormat: 'png',
  background: 'opaque',
  watermark: true,
  safetyIdentifier: '',
}

test('buildRequestBody: model/prompt/size/format/watermark, single vs multiple images', () => {
  const text = buildRequestBody({ providerCfg, defaults, prompt: '一只猫', refs: [], options: {} })
  assert.equal(text.model, 'doubao-seedream-5-5-261028')
  assert.equal(text.prompt, '一只猫')
  assert.equal(text.size, '1K')
  assert.equal(text.output_format, 'png')
  assert.equal(text.response_format, 'url')
  assert.equal(text.watermark, true)
  assert.equal(text.image, undefined)

  const one = buildRequestBody({ providerCfg, defaults, prompt: 'p', refs: ['data:image/png;base64,abc'], options: { resolution: '2K' } })
  assert.equal(one.image, 'data:image/png;base64,abc')
  assert.equal(one.size, '2K')

  const many = buildRequestBody({
    providerCfg, defaults, prompt: 'p',
    refs: [{ dataUri: 'data:image/png;base64,a' }, { dataUri: 'data:image/png;base64,b' }],
    options: { outputFormat: 'jpeg', watermark: false, background: 'opaque' },
  })
  assert.deepEqual(many.image, ['data:image/png;base64,a', 'data:image/png;base64,b'])
  assert.equal(many.output_format, 'jpeg')
  assert.equal(many.watermark, false)
  assert.equal(many.background, 'opaque')

  const b64 = buildRequestBody({
    providerCfg, defaults: { ...defaults, responseFormat: 'b64_json' }, prompt: 'p', refs: [], options: {},
  })
  assert.equal(b64.response_format, 'b64_json')
  const override = buildRequestBody({
    providerCfg, defaults, prompt: 'p', refs: [], options: { responseFormat: 'b64_json' },
  })
  assert.equal(override.response_format, 'b64_json')
  assert.deepEqual(validateConfig(providerCfg, { ...defaults, responseFormat: 'bad' }), ['返回格式必须是 url / b64_json'])
})

test('buildRequestBody rejects >10 refs and transparent + jpeg', () => {
  const refs = Array.from({ length: 11 }, () => 'data:image/png;base64,a')
  assert.throws(() => buildRequestBody({ providerCfg, defaults, prompt: 'p', refs }), /最多支持 10 张/)
  assert.throws(() => buildRequestBody({ providerCfg, defaults, prompt: 'p', refs: [], options: { background: 'transparent', outputFormat: 'jpeg' } }), /透明背景必须使用 PNG/)
})

test('validateConfig reports key/base errors', () => {
  const errs = validateConfig({ baseUrl: 'bad', apiKey: '', model: '' }, defaults)
  assert.ok(errs.some((e) => e.includes('API Key')))
  assert.ok(errs.some((e) => e.includes('Base URL')))
})

test('generate: posts request with bearer auth and parses b64_json', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    const result = await generate({
      providerCfg: { ...providerCfg, baseUrl: mock.baseUrl },
      defaults,
      prompt: 'hello',
      refs: [],
      options: {},
    })
    assert.equal(result.images.length, 1)
    assert.equal(result.images[0].ext, '.png')
    assert.equal(result.meta.model, 'doubao-seedream-5-5-261028')
    assert.equal(result.meta.requestId, 'req-test-1')
    assert.equal(mock.requests.length, 1)
    assert.equal(mock.requests[0].url, '/api/v3/images/generations')
    assert.equal(mock.requests[0].headers.authorization, 'Bearer test-key')
    assert.equal(mock.requests[0].headers['content-type'], 'application/json')
    assert.equal(mock.requests[0].body.model, 'doubao-seedream-5-5-261028')
    assert.equal(mock.requests[0].body.prompt, 'hello')
    assert.equal(mock.requests[0].body.response_format, 'url')
  } finally { await mock.close() }
})

test('generate: parses b64_json when requested', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    const result = await generate({
      providerCfg: { ...providerCfg, baseUrl: mock.baseUrl },
      defaults: { ...defaults, responseFormat: 'b64_json' },
      prompt: 'hello',
      refs: [],
      options: {},
    })
    assert.equal(result.images[0].data.equals(PNG_1X1), true)
    assert.equal(result.meta.responseFormat, 'b64_json')
    assert.equal(mock.requests[0].body.response_format, 'b64_json')
  } finally { await mock.close() }
})

test('generate: parses url results by downloading image', async () => {
  const mock = await startMockArk((record) => {
    if (record.url === '/api/v3/images/generations') {
      const host = record.headers.host
      return { data: [{ url: `http://${host}/result.png` }] }
    }
    if (record.url === '/result.png') return { status: 200, headers: { 'content-type': 'image/png' }, body: PNG_1X1 }
    return { status: 404, body: 'not found' }
  })
  try {
    const result = await generate({ providerCfg: { ...providerCfg, baseUrl: mock.baseUrl, retry: 0 }, defaults, prompt: 'p', refs: [], options: {} })
    assert.equal(result.images[0].data.equals(PNG_1X1), true)
    assert.match(result.meta.remoteUrl, /\/result\.png$/)
  } finally { await mock.close() }
})

test('generate: maps 401 and retries 429', async () => {
  const bad = await startMockArk(() => ({ status: 401, body: { error: { message: 'invalid key' } } }))
  try {
    await assert.rejects(
      () => generate({ providerCfg: { ...providerCfg, baseUrl: bad.baseUrl, retry: 0 }, defaults, prompt: 'p', refs: [], options: {} }),
      (err) => err instanceof ApiError && err.status === 401 && /API Key/.test(err.message),
    )
  } finally { await bad.close() }

  let calls = 0
  const retry = await startMockArk(() => {
    calls += 1
    if (calls === 1) return { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '1' }, body: { error: { message: 'rate limit' } } }
    return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
  })
  try {
    const started = Date.now()
    const result = await generate({ providerCfg: { ...providerCfg, baseUrl: retry.baseUrl, retry: 1 }, defaults, prompt: 'p', refs: [], options: {} })
    assert.equal(result.images.length, 1)
    assert.equal(calls, 2)
    assert.ok(Date.now() - started >= 800)
  } finally { await retry.close() }
})

test('generate: does not auto-retry a request that was already sent', async () => {
  const mock = await startMockArk((record, res) => { res.destroy() })
  try {
    await assert.rejects(
      () => generate({ providerCfg: { ...providerCfg, baseUrl: mock.baseUrl, retry: 2 }, defaults, prompt: 'p', refs: [], options: {} }),
      (err) => err instanceof ApiError && /未自动重试|可能已生成/.test(err.message),
    )
    assert.equal(mock.requests.length, 1)
  } finally { await mock.close() }
})

test('generate: aborts when signal is cancelled', async () => {
  const mock = await startMockArk(() => new Promise(() => {}))
  try {
    const ctrl = new AbortController()
    const p = generate({ providerCfg: { ...providerCfg, baseUrl: mock.baseUrl, retry: 0 }, defaults, prompt: 'p', refs: [], options: {}, signal: ctrl.signal })
    setTimeout(() => ctrl.abort(), 50)
    await assert.rejects(() => p, (err) => err instanceof ApiError)
  } finally { await mock.close() }
})

test('model profiles: 5.0-flash capabilities and pricing differ from 5.5', () => {
  const flash = { ...providerCfg, model: 'doubao-seedream-5-0-flash-260915' }
  const caps = capabilitiesFor(flash.model)
  assert.deepEqual(caps.backgrounds, ['opaque', 'transparent'])
  assert.equal(caps.supportsTransparentTextToImage, false)
  assert.equal(caps.supportsLayerDecomposition, false)
  assert.equal(pricingFor(flash.model).inputPerImage, 0)
  assert.equal(priceForOutput({ model: flash.model, resolution: '2K', aspect: '3:4' }), 0.12)
  assert.equal(priceForOutput({ model: flash.model, width: 1776, height: 2368 }), 0.12)
  assert.equal(profileFor('ep-custom-endpoint').id, '5.5')
  assert.equal(profileFor('ep-custom-endpoint', '5.0-flash').id, '5.0-flash')

  assert.throws(
    () => buildRequestBody({ providerCfg: flash, defaults, prompt: 'p', refs: [], options: { background: 'auto' } }),
    /支持背景类型/,
  )
  assert.throws(
    () => buildRequestBody({ providerCfg: flash, defaults, prompt: 'p', refs: [], options: { background: 'transparent' } }),
    /文生图透明背景/,
  )
  const withRef = buildRequestBody({
    providerCfg: flash, defaults, prompt: 'p', refs: ['data:image/png;base64,a'], options: { background: 'transparent' },
  })
  assert.equal(withRef.background, 'transparent')
  assert.equal(withRef.output_format, 'png')
  assert.equal(withRef.model, 'doubao-seedream-5-0-flash-260915')
})

test('model profiles: 5.0-pro and 4.0 capabilities, pricing and request fields', () => {
  const profiles = Object.fromEntries(modelProfiles.map((p) => [p.id, p]))
  assert.equal(profiles['5.0-pro'].model, 'doubao-seedream-5-0-pro-260628')
  assert.equal(profiles['4.0'].model, 'doubao-seedream-4-0-260415')
  assert.equal(profileFor('doubao-seedream-5-0-pro-260628').id, '5.0-pro')
  assert.equal(profileFor('doubao-seedream-4-0-260415').id, '4.0')
  assert.equal(profileFor('doubao-seedream-4-0-20260415').id, '4.0')

  const pro = { ...providerCfg, model: 'doubao-seedream-5-0-pro-260628' }
  const proCaps = capabilitiesFor(pro.model)
  assert.deepEqual(proCaps.resolutions, ['1K', '1.5K', '2K'])
  assert.deepEqual(proCaps.backgrounds, ['opaque', 'transparent'])
  assert.equal(proCaps.supportsTransparentTextToImage, false)
  assert.equal(proCaps.supportsInteractiveEdit, true)
  assert.equal(pricingFor(pro.model).inputPerImage, 0.02)
  assert.equal(pricingFor(pro.model).inputFreePerRequest, 1)
  assert.equal(priceForOutput({ model: pro.model, resolution: '1.5K', aspect: '3:4' }), 0.30)
  assert.equal(priceForOutput({ model: pro.model, resolution: '2K', aspect: '3:4' }), 0.60)
  const proBody = buildRequestBody({
    providerCfg: pro, defaults: { ...defaults, resolution: '2K' }, prompt: 'pro', refs: [], options: {},
  })
  assert.equal(proBody.output_format, 'png')
  assert.equal(proBody.background, 'opaque')
  assert.throws(
    () => buildRequestBody({ providerCfg: pro, defaults, prompt: 'p', refs: [], options: { background: 'auto' } }),
    /支持背景类型/,
  )
  assert.throws(
    () => buildRequestBody({ providerCfg: pro, defaults, prompt: 'p', refs: [], options: { background: 'transparent' } }),
    /文生图透明背景/,
  )

  const four = { ...providerCfg, model: 'doubao-seedream-4-0-260415' }
  const fourCaps = capabilitiesFor(four.model)
  assert.equal(fourCaps.maxRefs, 14)
  assert.deepEqual(fourCaps.resolutions, ['1K', '2K', '4K'])
  assert.deepEqual(fourCaps.outputFormats, ['jpeg'])
  assert.deepEqual(fourCaps.backgrounds, ['opaque'])
  assert.equal(fourCaps.supportsTransparent, false)
  assert.equal(fourCaps.supportsInteractiveEdit, false)
  assert.equal(priceForOutput({ model: four.model, resolution: '4K', aspect: '1:1' }), 0.20)
  assert.equal(priceForOutput({ model: four.model, width: 4096, height: 4096 }), 0.20)
  const refs14 = Array.from({ length: 14 }, () => 'data:image/png;base64,a')
  const fourBody = buildRequestBody({
    providerCfg: four,
    defaults: { ...defaults, resolution: '4K', outputFormat: 'jpeg', background: 'opaque' },
    prompt: '4.0',
    refs: refs14,
    options: {},
  })
  assert.equal(fourBody.size, '4K')
  assert.equal(fourBody.image.length, 14)
  assert.equal(fourBody.output_format, undefined)
  assert.equal(fourBody.background, undefined)
  assert.throws(
    () => buildRequestBody({ providerCfg: four, defaults, prompt: 'p', refs: refs14.concat('data:image/png;base64,b'), options: {} }),
    /最多支持 14 张/,
  )
  assert.throws(
    () => buildRequestBody({ providerCfg: four, defaults, prompt: 'p', refs: [], options: { outputFormat: 'png' } }),
    /输出格式必须是 jpeg/,
  )
})

test('layerDecompose: posts layer_decomposition without background and parses layers', async () => {
  const mock = await startMockArk(() => ({
    data: [
      { b64_json: PNG_1X1.toString('base64'), z_index: 0, name: '底图', description: '底图', bounding_box: { absolute: [0, 0, 1, 1] } },
      { b64_json: PNG_1X1.toString('base64'), z_index: 1, name: '外套', description: '蓝色外套' },
    ],
    usage: { input_images: 1, generated_images: 2, output_tokens: 16, total_tokens: 16 },
  }))
  try {
    const { layerDecompose } = await import('../lib/providers/ark-seedream.js')
    const result = await layerDecompose({
      providerCfg: { ...providerCfg, baseUrl: mock.baseUrl },
      defaults: { ...defaults, responseFormat: 'url' },
      image: 'data:image/png;base64,a',
      prompt: '拆分服装',
      maxImages: 3,
      size: '1K',
    })
    assert.equal(result.layers.length, 2)
    assert.equal(result.layers[1].meta.name, '外套')
    assert.equal(result.layers[0].width, 1)
    assert.equal(result.meta.layerCount, 2)
    assert.equal(result.meta.responseFormat, 'url')
    const body = mock.requests[0].body
    assert.equal(body.layer_decomposition, true)
    assert.equal(body.layer_decomposition_options.max_images, 3)
    assert.equal(body.size, '1K')
    assert.equal(body.background, undefined)
    assert.equal(body.image, 'data:image/png;base64,a')
    assert.equal(body.prompt, '拆分服装')
  } finally { await mock.close() }
})

test('testConnection: validate without network; probe calls API', async () => {
  const ok = await testConnection({ providerCfg, defaults, probe: false })
  assert.equal(ok.ok, true)
  assert.equal(ok.kind, 'validate')

  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    const r = await testConnection({ providerCfg: { ...providerCfg, baseUrl: mock.baseUrl }, defaults, probe: true })
    assert.equal(r.ok, true)
    assert.equal(r.kind, 'probe')
    assert.equal(mock.requests.length, 1)
  } finally { await mock.close() }
})
