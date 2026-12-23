import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'

import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'
import { previewAssetExtract, startAssetExtractJob } from '../lib/asset-actions.js'
import { abortAllJobs, getJob } from '../lib/engine.js'
import { createHandler } from '../lib/http.js'
import { getEntry, imagePath } from '../lib/library.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { findHistory } from '../lib/history.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function layerResponse() {
  return {
    data: [
      { b64_json: PNG_1X1.toString('base64'), z_index: 0, name: '底图', description: '底图', bounding_box: { absolute: [0, 0, 1, 1] } },
      { b64_json: PNG_1X1.toString('base64'), z_index: 1, name: '上衣', description: '水手服上衣' },
      { b64_json: PNG_1X1.toString('base64'), z_index: 2, name: '百褶裙', description: '格纹百褶裙' },
    ],
    usage: { input_images: 1, generated_images: 3, output_tokens: 3, total_tokens: 3 },
  }
}

test('previewAssetExtract layer method validates capability/type and estimates max layers', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1/api/v3')
    const out = previewAssetExtract({
      dataUrl,
      type: 'outfitSet',
      method: 'layer',
      maxImages: 3,
      name: '学院制服',
      sourceName: '源图.png',
    })
    assert.equal(out.preview.method, 'layer')
    assert.equal(out.preview.maxImages, 3)
    assert.equal(out.preview.transparent, true)
    assert.equal(out.preview.layerDecomposition.maxImages, 3)
    assert.equal(out.recipe.method, 'layer')
    assert.equal(out.recipe.maxImages, 3)
    assert.equal(out.preview.cost.known, true)
    assert.equal(out.preview.cost.amount, 0.44)
    assert.match(out.preview.apiPrompt, /拆分/)

    assert.throws(
      () => previewAssetExtract({ dataUrl, type: 'pose', method: 'layer' }),
      (e) => e.status === 400 && /不支持图层拆分/.test(e.message),
    )

    const preset = getConfig().presets[0]
    updateConfig({
      presets: [{ ...preset, id: preset.id, model: 'doubao-seedream-5-0-flash-260915' }],
    })
    assert.throws(
      () => previewAssetExtract({ dataUrl, type: 'outfit', method: 'layer' }),
      (e) => e.status === 400 && /不支持图层拆分/.test(e.message),
    )
  } finally {
    cleanupRoot(dir)
  }
})

test('startAssetExtractJob layer: one request, multiple history files and library images', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk((record) => {
    if (record.url === '/api/v3/images/generations') return layerResponse()
    return { status: 404, body: 'not found' }
  })
  configureMockProvider(mock.baseUrl)
  try {
    const started = startAssetExtractJob({
      dataUrl,
      type: 'outfitSet',
      method: 'layer',
      maxImages: 3,
      name: '学院制服',
      tags: '学院, 制服',
      sourceName: '人物.png',
    })
    assert.equal(started.category, 'outfits')
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.result.method, 'layer')
    assert.equal(job.result.layers, 3)
    assert.equal(job.result.transparent, true)

    assert.equal(mock.requests.length, 1)
    const body = mock.requests[0].body
    assert.equal(body.layer_decomposition, true)
    assert.equal(body.layer_decomposition_options.max_images, 3)
    assert.equal(body.size, '1K')
    assert.equal(body.background, undefined)
    assert.equal(body.image.startsWith('data:image/png;base64,'), true)

    const entry = getEntry('outfits', job.result.entryId)
    assert.ok(entry)
    assert.equal(entry.images.length, 3)
    assert.equal(entry.pieces.length, 3)
    assert.equal(entry.cover, entry.images[0].file)
    for (const img of entry.images) {
      const abs = imagePath('outfits', entry.id, img.file)
      assert.ok(abs && existsSync(abs))
    }

    const record = findHistory(job.result.historyId)
    assert.ok(record)
    assert.equal(record.status, 'done')
    assert.equal(record.files.length, 3)
    assert.equal(record.meta.layers.length, 3)
    assert.equal(record.meta.layers[1].name, '上衣')
    assert.equal(record.costKnown, true)
    assert.equal(record.cost, 0.44)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('HTTP layer extraction preview -> confirm -> job keeps method/maxImages bound to token', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk((record) => {
    if (record.url === '/api/v3/images/generations') return layerResponse()
    return { status: 404, body: 'not found' }
  })
  configureMockProvider(mock.baseUrl)
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const previewRes = await fetch(`${base}/api/image-workbench/library/extract/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dataUrl, assetType: 'outfitSet', method: 'layer', maxImages: 2, name: '图层套装' }),
    }).then((r) => r.json())
    assert.equal(previewRes.ok, true)
    assert.equal(previewRes.preview.method, 'layer')
    assert.equal(previewRes.preview.cost.amount, 0.31)

    const startedRes = await fetch(`${base}/api/image-workbench/library/extract`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmToken: previewRes.confirmToken }),
    }).then((r) => r.json())
    assert.equal(startedRes.ok, true)
    assert.equal(startedRes.category, 'outfits')
    const job = await waitForJob(getJob, startedRes.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.result.layers, 3)
    assert.equal(mock.requests.length, 1)
    assert.equal(mock.requests[0].body.layer_decomposition_options.max_images, 2)

    const replay = await fetch(`${base}/api/image-workbench/library/extract`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmToken: previewRes.confirmToken }),
    })
    assert.equal(replay.status, 409)
  } finally {
    abortAllJobs()
    await mock.close()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})
