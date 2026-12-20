import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { createHandler } from '../lib/http.js'
import { appendHistory } from '../lib/history.js'
import { cleanupRoot, makeTempRoot } from './helpers.mjs'

async function withServer(ctx, fn) {
  const dir = makeTempRoot()
  const handler = createHandler(ctx || {})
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

function mockSessionQuery() {
  const searchRequests = []
  const service = {
    async filterSessions(filters) {
      if (filters.some((f) => f.kind === 'id' && f.values.includes('sess-1'))) {
        return [{ header: { id: 'sess-1', cwd: 'D:/workspace/photo', createdAt: Date.parse('2026-01-02T10:00:00Z') } }]
      }
      return []
    },
    async searchSessions(request) {
      searchRequests.push(request)
      return {
        items: [{
          header: { id: 'sess-1', cwd: 'D:/workspace/photo', createdAt: Date.parse('2026-01-02T10:00:00Z') },
          live: false,
          persisted: true,
          bestMatch: { sessionId: 'sess-1', seq: 2, type: 'user/message', time: Date.parse('2026-01-02T10:00:00Z'), surface: 'current', snippet: '我要一张雨夜和服街景写真' },
        }],
      }
    },
    async readTitleSnapshots() {
      return [{ status: 'fulfilled', value: { session: { id: 'sess-1' }, title: '雨夜和服创作' } }]
    },
    async readTitleSnapshot() {
      return { title: '雨夜和服创作' }
    },
    async readSession(id) {
      assert.equal(id, 'sess-1')
      return {
        session: { id: 'sess-1', cwd: 'D:/workspace/photo', createdAt: Date.parse('2026-01-02T10:00:00Z') },
        events: [
          { seq: 1, type: 'user/message', time: Date.parse('2026-01-02T10:00:00Z'), data: { content: [{ type: 'text', text: '我要一张雨夜和服街景写真' }] } },
          { seq: 2, type: 'tool/call', time: Date.parse('2026-01-02T10:01:00Z'), data: { name: 'image_generate', arguments: '{"prompt":"雨夜和服街景写真","mode":"free"}' } },
          { seq: 3, type: 'turn/start', time: Date.parse('2026-01-02T10:02:00Z'), data: {} },
        ],
      }
    },
  }
  return { service, searchRequests }
}

test('session search and history trace integrate with ctx.sessionQuery', async () => {
  const mock = mockSessionQuery()
  await withServer({ sessionQuery: mock.service }, async ({ base }) => {
    appendHistory({
      id: 'hist-sess-1', sessionId: 'sess-1', status: 'done', prompt: '雨夜和服街景写真',
      mode: 'free', files: ['2026-01/a.png'], refs: [], createdAt: new Date().toISOString(),
    })
    const search = await fetch(`${base}/api/image-workbench/sessions/search`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '雨夜和服', sessionId: 'sess-1', limit: 5 }),
    }).then((r) => r.json())
    assert.equal(search.ok, true)
    assert.equal(search.unavailable, false)
    assert.equal(search.items.length, 1)
    assert.equal(search.items[0].title, '雨夜和服创作')
    assert.equal(search.items[0].type, 'session')
    assert.match(search.items[0].snippet, /雨夜和服/)
    assert.equal(search.items[0].payload.sessionId, 'sess-1')
    assert.equal(mock.searchRequests.length, 1)
    assert.deepEqual(mock.searchRequests[0].sessionFilters, [{ kind: 'cwd', values: ['D:/workspace/photo'] }])

    const trace = await fetch(`${base}/api/image-workbench/sessions/trace`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ historyId: 'hist-sess-1' }),
    }).then((r) => r.json())
    assert.equal(trace.ok, true)
    assert.equal(trace.session.title, '雨夜和服创作')
    assert.equal(trace.matches.length, 2)
    assert.match(trace.matches[0].text, /雨夜和服/)
    assert.equal(trace.reuse.prompt, '雨夜和服街景写真')
    assert.match(trace.reuse.mode, /free/)
  })
})

test('session search degrades gracefully when ctx rejects undeclared sessionQuery access', async () => {
  const ctx = {}
  Object.defineProperty(ctx, 'sessionQuery', {
    get() { throw new Error('cannot get property "sessionQuery" without inject') },
  })
  await withServer(ctx, async ({ base }) => {
    appendHistory({
      id: 'hist-throw-session', sessionId: 'sess-throw', status: 'done', prompt: '未声明服务测试', files: [], refs: [],
    })
    const search = await fetch(`${base}/api/image-workbench/sessions/search?q=${encodeURIComponent('未声明')}`).then((r) => r.json())
    assert.equal(search.ok, false)
    assert.equal(search.unavailable, true)
    assert.equal(search.items.length, 0)
    assert.doesNotMatch(search.message, /sessionQuery|inject|cannot get/i)
    const trace = await fetch(`${base}/api/image-workbench/sessions/trace`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ historyId: 'hist-throw-session' }),
    }).then((r) => r.json())
    assert.equal(trace.ok, false)
    assert.equal(trace.unavailable, true)
    assert.doesNotMatch(trace.message, /sessionQuery|inject|cannot get/i)
  })
})

test('session search degrades gracefully when sessionQuery is unavailable', async () => {
  await withServer({}, async ({ base }) => {
    appendHistory({ id: 'hist-no-session', status: 'done', prompt: '无会话记录', files: [], refs: [] })
    const search = await fetch(`${base}/api/image-workbench/sessions/search?q=${encodeURIComponent('雨夜')}&sessionId=missing`).then((r) => r.json())
    assert.equal(search.ok, false)
    assert.equal(search.unavailable, true)
    assert.equal(search.items.length, 0)
    const trace = await fetch(`${base}/api/image-workbench/sessions/trace`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ historyId: 'hist-no-session' }),
    }).then((r) => r.json())
    assert.equal(trace.ok, true)
    assert.equal(trace.session, null)
    assert.match(trace.message, /没有关联 DSH 会话/)
  })
})
