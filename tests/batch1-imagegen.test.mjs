import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { checkRequestAccess, isLoopbackRequest, isReadOnlyRequest } from '../lib/access.js'
import { readImageSize } from '../lib/image-meta.js'
import { __resetConfigCacheForTest, getConfig, loadConfig, normalizeConfig, updateConfig } from '../lib/config.js'
import { configPath } from '../lib/paths.js'
import { abortAllJobs, getJob, startJob } from '../lib/engine.js'
import { readHistory } from '../lib/history.js'
import { summarizeSpend } from '../lib/budget.js'
import { createHandler } from '../lib/http.js'
import { effectiveDownloadTimeoutMs } from '../lib/providers/ark-seedream.js'
import { imageSizeText } from '../src/client/shared/format.js'

function fakeReq({ method = 'GET', url = '/api/image-workbench/state', remoteAddress = '127.0.0.1', headers = { host: '127.0.0.1:1234' } } = {}) {
  const req = new EventEmitter()
  req.method = method
  req.url = url
  req.headers = headers
  req.socket = { remoteAddress }
  return req
}

function fakeRes() {
  const res = {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { res.status = status; res.headers = headers || {} },
    end(chunk) { res.body = chunk ? Buffer.from(chunk).toString('utf8') : '' },
    destroy() {},
  }
  return res
}

test('access policy: loopback same-origin passes, cross-site and mismatched origin reject', () => {
  assert.equal(isLoopbackRequest(fakeReq()), true)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: '127.0.0.1:1234', origin: 'http://127.0.0.1:1234' } })), true)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: '127.0.0.1:1234', origin: 'dsh-app://app' } })), true)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: '127.0.0.1:1234', origin: 'https://evil.example' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: '127.0.0.1:1234', 'sec-fetch-site': 'cross-site' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ remoteAddress: '10.0.0.8', headers: { host: '192.168.1.5:1234' } })), false)

  const blocked = checkRequestAccess(fakeReq({ headers: { host: '127.0.0.1:1234', origin: 'https://evil.example' } }))
  assert.equal(blocked?.status, 403)
  const crossSite = checkRequestAccess(fakeReq({ headers: { host: '127.0.0.1:1234', 'sec-fetch-site': 'cross-site' } }))
  assert.equal(crossSite?.status, 403)
})

test('access policy: remote access requires owner peer and respects read-only vs trusted-write', () => {
  const remote = fakeReq({ method: 'POST', url: '/api/image-workbench/config', remoteAddress: '10.0.0.8', headers: { host: '192.168.1.5:1234' } })
  assert.equal(checkRequestAccess(remote)?.status, 403)

  const conn = { browserPeer: { id: 'owner-1' }, admit: () => ({ peer: { id: 'owner-1' } }) }
  const resolve = () => conn
  assert.equal(checkRequestAccess(fakeReq({ remoteAddress: '10.0.0.8', headers: { host: '192.168.1.5:1234' } }), { route: '/state', method: 'GET', resolveConnection: resolve }), null)
  assert.equal(checkRequestAccess(remote, { route: '/config', method: 'POST', resolveConnection: resolve })?.status, 403)
  assert.equal(checkRequestAccess(remote, { route: '/config', method: 'POST', remoteAccess: 'trusted-write', resolveConnection: resolve }), null)

  const wrongPeer = { browserPeer: { id: 'owner-1' }, admit: () => ({ peer: { id: 'other' } }) }
  assert.equal(checkRequestAccess(remote, { resolveConnection: () => wrongPeer })?.status, 403)
  const rejected = { browserPeer: { id: 'owner-1' }, admit: () => ({ rejection: 401 }) }
  assert.equal(checkRequestAccess(remote, { resolveConnection: () => rejected })?.status, 401)
  assert.equal(isReadOnlyRequest('GET', '/state'), true)
  assert.equal(isReadOnlyRequest('POST', '/state'), false)
  assert.equal(isReadOnlyRequest('GET', '/library/extract'), true)
  assert.equal(isReadOnlyRequest('GET', '/workbench/generate'), false)
})

test('config remoteAccess defaults read-only, manual file value is kept, HTTP patch cannot elevate', () => {
  assert.equal(normalizeConfig({}).remoteAccess, 'read-only')
  assert.equal(normalizeConfig({ remoteAccess: 'trusted-write' }).remoteAccess, 'trusted-write')
  assert.equal(normalizeConfig({ remoteAccess: 'anything' }).remoteAccess, 'read-only')
  const dir = makeTempRoot()
  try {
    mkdirSync(path.dirname(configPath()), { recursive: true })
    writeFileSync(configPath(), JSON.stringify({ presets: [], remoteAccess: 'trusted-write' }), 'utf8')
    __resetConfigCacheForTest()
    loadConfig()
    assert.equal(getConfig().remoteAccess, 'trusted-write')
    updateConfig({ remoteAccess: 'read-only' })
    assert.equal(getConfig().remoteAccess, 'trusted-write')
  } finally { cleanupRoot(dir) }
})

test('http handler applies access policy to remote requests', async () => {
  const dir = makeTempRoot()
  try {
    const handler = createHandler({})
    const remote = fakeReq({ remoteAddress: '10.0.0.8', headers: { host: '192.168.1.5:1234' } })
    const res = fakeRes()
    await handler(remote, res)
    assert.equal(res.status, 403)

    const connection = { browserPeer: { id: 'owner-1' }, admit: () => ({ peer: { id: 'owner-1' } }) }
    const remoteRead = createHandler({ get: (name) => (name === 'connection' ? connection : null) })
    const stateRes = fakeRes()
    await remoteRead(fakeReq({ remoteAddress: '10.0.0.8', headers: { host: '192.168.1.5:1234' } }), stateRes)
    assert.equal(stateRes.status, 200)
    assert.ok(JSON.parse(stateRes.body).version)

    const postRes = fakeRes()
    await remoteRead(fakeReq({ method: 'POST', url: '/api/image-workbench/config', remoteAddress: '10.0.0.8', headers: { host: '192.168.1.5:1234' } }), postRes)
    assert.equal(postRes.status, 403)

    const localRes = fakeRes()
    await handler(fakeReq(), localRes)
    assert.equal(localRes.status, 200)
  } finally { cleanupRoot(dir) }
})

test('readImageSize parses PNG, GIF, WebP and JPEG headers', () => {
  assert.deepEqual(readImageSize(PNG_1X1), { width: 1, height: 1 })

  const gif = Buffer.alloc(12)
  gif.write('GIF89a', 0, 'ascii')
  gif.writeUInt16LE(320, 6)
  gif.writeUInt16LE(200, 8)
  assert.deepEqual(readImageSize(gif), { width: 320, height: 200 })

  const webp = Buffer.alloc(30)
  webp.write('RIFF', 0, 'ascii')
  webp.writeUInt32LE(22, 4)
  webp.write('WEBP', 8, 'ascii')
  webp.write('VP8X', 12, 'ascii')
  webp.writeUInt32LE(10, 16)
  webp.writeUIntLE(639, 24, 3)
  webp.writeUIntLE(479, 27, 3)
  assert.deepEqual(readImageSize(webp), { width: 640, height: 480 })

  const jpeg = Buffer.alloc(21)
  jpeg[0] = 0xff; jpeg[1] = 0xd8
  jpeg[2] = 0xff; jpeg[3] = 0xc0
  jpeg.writeUInt16BE(17, 4)
  jpeg[6] = 8
  jpeg.writeUInt16BE(32, 7)
  jpeg.writeUInt16BE(48, 9)
  assert.deepEqual(readImageSize(jpeg), { width: 48, height: 32 })

  assert.equal(readImageSize(Buffer.from('not an image')), null)
  assert.equal(readImageSize(PNG_1X1.subarray(0, 12)), null)
})

test('imageSizeText formats recorded dimensions and ignores legacy records', () => {
  assert.equal(imageSizeText({ width: 1024, height: 1536 }), '1024×1536')
  assert.equal(imageSizeText({}), '')
  assert.equal(imageSizeText(null), '')
})

test('download budget defaults, clamps and is normalized into preset config', () => {
  assert.equal(effectiveDownloadTimeoutMs(undefined), 60_000)
  assert.equal(effectiveDownloadTimeoutMs(1), 10_000)
  assert.equal(effectiveDownloadTimeoutMs(9999), 600_000)
  assert.equal(effectiveDownloadTimeoutMs('120'), 120_000)
  const cfg = normalizeConfig({ presets: [{ id: 'p1', providerId: 'ark-seedream', downloadTimeoutSec: 9999 }] })
  assert.equal(cfg.presets[0].downloadTimeoutSec, 600)
  const low = normalizeConfig({ presets: [{ id: 'p1', providerId: 'ark-seedream', downloadTimeoutSec: 1 }] })
  assert.equal(low.presets[0].downloadTimeoutSec, 10)
})

test('generated result records actual image dimensions', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const jobId = startJob({ mode: 'free', prompt: '一只猫', aspect: '1:1', resolution: '1K', count: 1 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.width, 1)
    assert.equal(rec.height, 1)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('result URL download failure keeps the upstream URL and can be retried without regenerating', async () => {
  const dir = makeTempRoot()
  let allowDownload = false
  const mock = await startMockArk(async (record) => {
    if (record.url === '/api/v3/images/generations') {
      return { data: [{ url: `http://${record.headers.host}/result.png` }] }
    }
    if (record.url === '/result.png') {
      if (!allowDownload) return { status: 404, body: { error: { message: 'not ready' } } }
      return { status: 200, headers: { 'content-type': 'image/png' }, body: PNG_1X1 }
    }
    return { status: 404, body: {} }
  })
  configureMockProvider(mock.baseUrl, { downloadTimeoutSec: 10, retry: 0, pricePerImage: 2 })
  try {
    const jobId = startJob({ mode: 'free', prompt: '一只猫', aspect: '1:1', resolution: '1K', count: 1 })
    const job = await waitForJob(getJob, jobId, 8000)
    assert.equal(job.status, 'failed')
    const failed = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(failed.status, 'failed')
    assert.equal(failed.downloadFailed, true)
    assert.match(failed.remoteUrl, /\/result\.png$/)
    assert.match(failed.error, /下载结果失败/)
    assert.equal(mock.requests.filter((r) => r.url === '/api/v3/images/generations').length, 1)

    allowDownload = true
    const initialDownloads = mock.requests.filter((r) => r.url === '/result.png').length
    assert.equal(summarizeSpend().pendingReview.count, 1)
    const handler = createHandler({})
    const retry = async () => {
      const response = fakeRes()
      await handler(fakeReq({
        method: 'POST',
        url: `/api/image-workbench/history/${encodeURIComponent(failed.id)}/download-retry`,
      }), response)
      return response
    }
    const [res, duplicate] = await Promise.all([retry(), retry()])
    assert.equal(duplicate.status, 409)
    assert.equal(res.status, 200)
    assert.equal((await retry()).status, 200)
    assert.equal(summarizeSpend().pendingReview.count, 0)
    assert.equal(summarizeSpend().total, 2)
    assert.equal(summarizeSpend().count, 1)
    assert.equal(mock.requests.filter((r) => r.url === '/result.png').length, initialDownloads + 1)
    const payload = JSON.parse(res.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.record.status, 'done')
    assert.equal(payload.record.width, 1)
    assert.equal(payload.record.height, 1)
    assert.ok(payload.record.files[0])
    assert.equal(mock.requests.filter((r) => r.url === '/api/v3/images/generations').length, 1)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})
