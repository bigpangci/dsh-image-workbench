import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { createHandler } from '../lib/http.js'
import { saveEntry } from '../lib/library.js'
import { cleanupRoot, makeTempRoot, PNG_1X1 } from './helpers.mjs'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withServer(fn) {
  const dir = makeTempRoot()
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base })
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

async function json(url, init) {
  const res = await fetch(url, init)
  const body = await res.json()
  return { status: res.status, body }
}

test('HTTP library management: detail, edit, favorite, use, move and query facets', async () => {
  await withServer(async ({ base }) => {
    const saved = saveEntry({
      category: 'outfits',
      name: '学院套装',
      tags: '学院, 水手服',
      images: [{ name: '正面', dataUrl: PNG_DATA_URL }, { name: '背面', dataUrl: PNG_DATA_URL }],
    })
    const root = `${base}/api/image-workbench/library`

    const detail = await json(`${root}/outfits/${encodeURIComponent(saved.id)}`)
    assert.equal(detail.status, 200)
    assert.equal(detail.body.entry.images.length, 2)
    assert.equal(detail.body.entry.assetType, '')

    const updated = await json(`${root}/outfits/${encodeURIComponent(saved.id)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '学院制服', tags: '学院, 套装', description: '新描述', favorite: true, cover: '02.png' }),
    })
    assert.equal(updated.status, 200)
    assert.equal(updated.body.entry.name, '学院制服')
    assert.equal(updated.body.entry.favorite, true)
    assert.equal(updated.body.entry.cover, '02.png')
    assert.deepEqual(updated.body.entry.tags, ['学院', '套装'])

    const used = await json(`${root}/outfits/${encodeURIComponent(saved.id)}/use`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    })
    assert.equal(used.status, 200)
    assert.equal(used.body.entry.usageCount, 1)
    assert.ok(used.body.entry.lastUsedAt)

    const moved = await json(`${root}/outfits/${encodeURIComponent(saved.id)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: 'scenes' }),
    })
    assert.equal(moved.status, 200)
    assert.equal(moved.body.entry.category, 'scenes')
    assert.equal(moved.body.entry.id, saved.id)

    const page = await json(`${root}?summary=1&query=${encodeURIComponent('学院')}&tag=${encodeURIComponent('套装')}&favorite=1&sort=recent`)
    assert.equal(page.status, 200)
    assert.equal(page.body.total, 1)
    assert.equal(page.body.items[0].category, 'scenes')
    assert.equal(page.body.favoriteCount, 1)
    assert.ok(page.body.counts.scenes >= 1)
    assert.ok(page.body.tags.some((t) => t.name === '套装'))

    const missing = await json(`${root}/outfits/${encodeURIComponent(saved.id)}`)
    assert.equal(missing.status, 404)
  })
})
