import test from 'node:test'
import assert from 'node:assert/strict'

import { PNG_1X1, startMockArk } from './helpers.mjs'
import {
  ApiError, buildRequestBody, generate, testConnection, validateConfig,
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
  assert.equal(text.response_format, 'b64_json')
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
    if (calls === 1) return { status: 429, body: { error: { message: 'rate limit' } } }
    return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
  })
  try {
    const result = await generate({ providerCfg: { ...providerCfg, baseUrl: retry.baseUrl, retry: 1 }, defaults, prompt: 'p', refs: [], options: {} })
    assert.equal(result.images.length, 1)
    assert.equal(calls, 2)
  } finally { await retry.close() }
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
