import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { ASSET_EXTRACT_TYPES, previewAssetExtract, startAssetExtractJob } from '../lib/asset-actions.js'
import { abortAllJobs, getJob } from '../lib/engine.js'
import { getEntry, imagePath, scanAll } from '../lib/library.js'
import { createHandler } from '../lib/http.js'
import { updateConfig } from '../lib/config.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withMock(fn) {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    await fn({ dir, mock })
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
}

test('startAssetExtractJob: calls provider, saves generated image into library', async () => {
  await withMock(async ({ mock }) => {
    const started = startAssetExtractJob({
      dataUrl,
      type: 'outfit',
      name: '水手服',
      tags: '学院, 水手服',
      description: '深蓝色水手服上衣',
      background: 'transparent',
      sourceName: '人物参考.png',
    })
    assert.ok(started.jobId)
    assert.equal(started.category, 'outfits')

    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.kind, 'asset-extract')
    assert.ok(job.prompt.includes('提取'))
    assert.equal(job.apiPrompt, job.prompts[0].apiPrompt)
    assert.equal(job.fullPrompt, job.prompts[0].fullPrompt)
    assert.ok(job.result.entryId)
    assert.equal(job.result.name, '水手服')
    assert.equal(job.result.category, 'outfits')
    assert.equal(job.result.transparent, true)

    assert.equal(mock.requests.length, 1)
    const sent = mock.requests[0].body
    assert.equal(sent.background, 'transparent')
    assert.equal(sent.output_format, 'png')
    assert.equal(sent.watermark, false)
    assert.ok(sent.image.startsWith('data:image/png;base64,'))
    assert.match(sent.prompt, /提取/)
    assert.match(sent.prompt, /服装/)
    assert.ok(sent.prompt.length <= 300)

    const entry = getEntry('outfits', job.result.entryId)
    assert.ok(entry)
    assert.equal(entry.name, '水手服')
    assert.deepEqual(entry.tags, ['学院', '水手服'])
    assert.equal(entry.description, '深蓝色水手服上衣')
    assert.equal(entry.pieces[0].cutout, true)
    const abs = imagePath('outfits', entry.id, entry.cover)
    assert.ok(abs && existsSync(abs))
    assert.ok(scanAll(true).outfits.some((e) => e.id === entry.id))
  })
})

test('startAssetExtractJob: long sourceName falls back to short asset name', async () => {
  await withMock(async () => {
    const started = startAssetExtractJob({
      dataUrl,
      type: 'scene',
      background: 'opaque',
      sourceName: '东京雨夜街道，霓虹灯倒映在湿润路面上，远处有列车经过',
    })
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.result.name, '东京雨夜街道')
    const entry = getEntry('scenes', job.result.entryId)
    assert.ok(entry)
    assert.equal(entry.name, '东京雨夜街道')
  })
})

test('POST /library/extract: preview must be confirmed before starting job', async () => {
  await withMock(async ({ mock }) => {
    const handler = createHandler()
    const server = createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const preview = await fetch(`${base}/api/image-workbench/library/extract/preview`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dataUrl, assetType: 'hair', name: '齐肩短发', background: 'opaque' }),
      }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.ok(preview.confirmToken)
      assert.equal(preview.preview.kind, 'asset-extract')
      assert.equal(preview.preview.category, 'hairs')
      assert.ok(preview.preview.apiPrompt.includes('提取'))
      assert.equal(preview.preview.apiPrompt.includes('主体清晰、构图完整'), false)
      assert.equal(mock.requests.length, 0)

      const unconfirmed = await fetch(`${base}/api/image-workbench/library/extract`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dataUrl, assetType: 'hair' }),
      })
      assert.equal(unconfirmed.status, 409)

      const res = await fetch(`${base}/api/image-workbench/library/extract`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmToken: preview.confirmToken }),
      }).then((r) => r.json())
      assert.equal(res.ok, true)
      assert.ok(res.jobId)
      assert.equal(res.category, 'hairs')

      const job = await waitForJob(getJob, res.jobId)
      assert.equal(job.status, 'done')
      assert.equal(job.result.transparent, false)
      assert.equal(job.apiPrompt, preview.preview.apiPrompt)
      assert.ok(job.prompts.length === 1)
      assert.ok(getEntry('hairs', job.result.entryId))

      const reuse = await fetch(`${base}/api/image-workbench/library/extract`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmToken: preview.confirmToken }),
      })
      assert.equal(reuse.status, 409)

      const bad = await fetch(`${base}/api/image-workbench/library/extract/preview`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dataUrl, assetType: 'unknown' }),
      })
      assert.equal(bad.status, 400)
      const body = await bad.json()
      assert.match(body.error, /未知的素材提取类型/)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})

test('transparent extract preview uses transparent wording and no duplicate base label for every asset type', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1/api/v3')
    for (const type of Object.keys(ASSET_EXTRACT_TYPES)) {
      const out = previewAssetExtract({ dataUrl, type, background: 'transparent', sourceName: 'result.png' })
      assert.equal(out.preview.background, 'transparent', type)
      assert.equal(/纯色背景/.test(out.preview.apiPrompt), false, type)
      assert.match(out.preview.apiPrompt, /透明背景/, type)
      assert.doesNotMatch(out.preview.apiPrompt, /原图·(原图|源图)/, type)
    }
    const opaque = previewAssetExtract({ dataUrl, type: 'outfit', background: 'opaque', sourceName: 'result.png' })
    assert.match(opaque.preview.apiPrompt, /纯色背景/)
  } finally {
    cleanupRoot(dir)
  }
})

test('asset extract fails cleanly when API key missing', async () => {
  await withMock(async () => {
    updateConfig({ clearKey: true, clearKeyProvider: 'ark-seedream' })
    assert.throws(
      () => startAssetExtractJob({ dataUrl, type: 'outfit', name: '水手服' }),
      (e) => e.status === 400 && /API Key/.test(e.message),
    )
  })
})
