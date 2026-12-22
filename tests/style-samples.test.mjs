import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

import { createHandler } from '../lib/http.js'
import { STYLE_PRESETS } from '../lib/prompt.js'
import { listStyleSamples, styleSampleFile } from '../lib/style-samples.js'
import { cleanupRoot, makeTempRoot } from './helpers.mjs'

test('内置画风样张覆盖全部风格预设并通过 /file 提供图片', async () => {
  const root = makeTempRoot()
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const styles = STYLE_PRESETS.filter((s) => s.value)
    const samples = listStyleSamples()
    assert.equal(samples.length, styles.length)
    const ids = new Set(samples.map((s) => s.id))
    for (const style of styles) assert.ok(ids.has(style.value), style.value)

    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.deepEqual(state.options.styleSamples, samples)
    assert.equal(Object.hasOwn(state.options.styleSamples[0], 'file'), false)

    const file = styleSampleFile('photo')
    assert.ok(file)
    const res = await fetch(`${base}/api/image-workbench/file?style=photo`)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'image/jpeg')
    const bytes = Buffer.from(await res.arrayBuffer())
    assert.equal(bytes.length, readFileSync(file).length)

    const bad = await fetch(`${base}/api/image-workbench/file?style=..%2Fmanifest`)
    assert.equal(bad.status, 404)
    assert.equal(styleSampleFile('../manifest'), null)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(root)
  }
})
