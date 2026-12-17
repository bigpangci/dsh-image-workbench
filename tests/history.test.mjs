import test from 'node:test'
import assert from 'node:assert/strict'

import { cleanupRoot, makeTempRoot } from './helpers.mjs'
import { appendHistory, countHistory, findHistory, readHistory } from '../lib/history.js'

test('history supports offset pagination, count and lookup', () => {
  const dir = makeTempRoot()
  try {
    for (let i = 1; i <= 5; i++) {
      appendHistory({ id: `h${i}`, status: 'done', prompt: `p${i}`, createdAt: `2026-01-0${i}T00:00:00.000Z`, updatedAt: `2026-01-0${i}T00:00:00.000Z` })
    }
    // 同一 id 的后续 patch 合并
    appendHistory({ id: 'h5', status: 'failed' })
    assert.equal(countHistory(), 5)
    const page1 = readHistory(2, 0)
    const page2 = readHistory(2, 2)
    const page3 = readHistory(2, 4)
    assert.equal(page1.length, 2)
    assert.equal(page2.length, 2)
    assert.equal(page3.length, 1)
    const ids = [...page1, ...page2, ...page3].map((r) => r.id)
    assert.deepEqual(ids.sort(), ['h1', 'h2', 'h3', 'h4', 'h5'])
    assert.equal(findHistory('h5').status, 'failed')
    assert.equal(findHistory('missing'), null)
  } finally { cleanupRoot(dir) }
})
