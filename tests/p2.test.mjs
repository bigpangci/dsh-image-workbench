import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { importBackupZip, parseBackupZip } from '../lib/backup.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { abortAllJobs, getJob, startJob } from '../lib/engine.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { createHandler } from '../lib/http.js'
import { getEntry, saveEntry } from '../lib/library.js'
import { outputsRoot } from '../lib/paths.js'
import { createRole } from '../lib/roles.js'
import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withServer(fn, ctx = {}) {
  const dir = makeTempRoot()
  const handler = createHandler(ctx)
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base, dir })
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

test('P2 prompt templates: CRUD, favorite, sorting and persistence', async () => {
  await withServer(async ({ base }) => {
    const created = await fetch(`${base}/api/image-workbench/templates`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '海边人像', mode: 'free', prompt: '海边日落人像，柔和逆光', style: 'photo', aspect: '3:4', resolution: '1K' }),
    }).then((r) => r.json())
    assert.equal(created.ok, true)
    assert.ok(created.template.id.startsWith('tpl-'))
    assert.equal(created.items.length, 1)
    const firstId = created.template.id

    const second = await fetch(`${base}/api/image-workbench/templates`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '服装三视图', mode: 'sheet', prompt: '生成服装标准三视图' }),
    }).then((r) => r.json())
    assert.equal(second.items.length, 2)

    const fav = await fetch(`${base}/api/image-workbench/templates/${firstId}/favorite`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ favorite: true }),
    }).then((r) => r.json())
    assert.equal(fav.template.favorite, true)
    assert.equal(fav.items[0].id, firstId)

    const updated = await fetch(`${base}/api/image-workbench/templates/${firstId}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '海边人像 2' }),
    }).then((r) => r.json())
    assert.equal(updated.template.name, '海边人像 2')
    assert.equal(updated.template.prompt, '海边日落人像，柔和逆光')

    const listed = await fetch(`${base}/api/image-workbench/templates`).then((r) => r.json())
    assert.equal(listed.items.length, 2)

    const removed = await fetch(`${base}/api/image-workbench/templates/${firstId}`, { method: 'DELETE' }).then((r) => r.json())
    assert.equal(removed.ok, true)
    assert.equal(removed.items.length, 1)

    const bad = await fetch(`${base}/api/image-workbench/templates`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '空模板', prompt: '   ' }),
    })
    assert.equal(bad.status, 400)
  })
})

test('P2 result actions: save history image to library and set as role reference', async () => {
  await withServer(async ({ base }) => {
    const rel = '2026-04/p2-result.png'
    const abs = path.join(outputsRoot(), '2026-04', 'p2-result.png')
    mkdirSync(path.dirname(abs), { recursive: true })
    writeFileSync(abs, PNG_1X1)
    appendHistory({
      id: 'p2-result-h1', status: 'done', prompt: '银色连衣裙', files: [rel],
      meta: { requestId: 'req-p2-1', usage: { generated_images: 1 } }, ms: 1200,
    })

    const saved = await fetch(`${base}/api/image-workbench/history/p2-result-h1/library`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: 'outfits', name: '银裙素材', tags: '裙, 银色', description: '来自生成结果' }),
    }).then((r) => r.json())
    assert.equal(saved.ok, true)
    const entry = getEntry('outfits', saved.entry.id)
    assert.ok(entry)
    assert.equal(entry.name, '银裙素材')
    assert.equal(entry.images.length, 1)
    assert.equal(entry.source.historyId, 'p2-result-h1')

    const role = createRole({ name: 'P2 角色', appearance: '银发少女' })
    const ref = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/refs/from-history`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ historyId: 'p2-result-h1', label: '生成参考', refRole: '服装', primary: true }),
    }).then((r) => r.json())
    assert.equal(ref.ok, true)
    assert.equal(ref.role.refs.length, 1)
    assert.equal(ref.role.refs[0].label, '生成参考')
    assert.equal(ref.role.refs[0].refRole, '服装')
    assert.equal(ref.role.refs[0].primary, true)
  })
})

test('P2 jobs endpoint lists running jobs and supports cancellation across workspaces', async () => {
  const mock = await startMockArk(() => new Promise(() => {}))
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl, { concurrency: 1 })
      const jobId = startJob({ mode: 'free', prompt: '任务中心测试', count: 2 })
      await new Promise((resolve) => setTimeout(resolve, 80))
      const list = await fetch(`${base}/api/image-workbench/jobs?limit=10`).then((r) => r.json())
      assert.ok(list.jobs.some((j) => j.id === jobId && j.status === 'running'))
      const cancel = await fetch(`${base}/api/image-workbench/job/cancel`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: jobId }),
      }).then((r) => r.json())
      assert.equal(cancel.ok, true)
      const job = await waitForJob(getJob, jobId)
      assert.equal(job.status, 'cancelled')
      const after = await fetch(`${base}/api/image-workbench/jobs?limit=10`).then((r) => r.json())
      const row = after.jobs.find((j) => j.id === jobId)
      assert.equal(row.status, 'cancelled')
    })
  } finally {
    abortAllJobs()
    await mock.close()
  }
})

test('P2 full backup exports and restores outputs and history', async () => {
  const dir1 = makeTempRoot()
  let backupBuf = null
  try {
    updateConfig({ providers: { 'ark-seedream': { apiKey: 'secret-p2-backup', model: 'ep-p2' } } })
    saveEntry({ category: 'outfits', name: '完整备份衣服', images: [{ dataUrl: PNG_DATA_URL }] })
    createRole({ name: '完整备份角色', appearance: '银发' })
    const rel = '2026-05/full-backup.png'
    const abs = path.join(outputsRoot(), '2026-05', 'full-backup.png')
    mkdirSync(path.dirname(abs), { recursive: true })
    writeFileSync(abs, PNG_1X1)
    appendHistory({
      id: 'p2-full-h1', status: 'done', prompt: '完整备份测试', files: [rel],
      meta: { requestId: 'req-full', usage: { generated_images: 1 } }, ms: 1234,
      createdAt: '2026-05-01T00:00:00.000Z',
    })

    const handler = createHandler()
    const server = createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const res = await fetch(`${base}/api/image-workbench/backup/export?full=1`)
      assert.equal(res.status, 200)
      assert.match(res.headers.get('content-disposition') || '', /-full\.zip/)
      backupBuf = Buffer.from(await res.arrayBuffer())
    } finally {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }

    const files = parseBackupZip(backupBuf)
    const manifest = JSON.parse(files.get('manifest.json').toString('utf8'))
    assert.equal(manifest.includes.includes('outputs'), true)
    assert.equal(manifest.includes.includes('history'), true)
    assert.ok(files.has('outputs/2026-05/full-backup.png'))
    assert.ok(files.has('history.jsonl'))
    assert.ok(files.get('history.jsonl').toString('utf8').includes('完整备份测试'))
  } finally {
    cleanupRoot(dir1)
  }

  const dir2 = makeTempRoot()
  try {
    const imported = importBackupZip(backupBuf)
    assert.equal(imported.ok, true)
    assert.equal(imported.outputsImported, 1)
    assert.equal(imported.historyImported, 1)
    assert.equal(imported.rolesImported, 1)
    assert.equal(imported.libraryImported, 1)
    assert.equal(existsSync(path.join(outputsRoot(), '2026-05', 'full-backup.png')), true)
    assert.equal(findHistory('p2-full-h1').prompt, '完整备份测试')
    assert.equal(getConfig().providers['ark-seedream'].apiKey, '')
  } finally {
    cleanupRoot(dir2)
  }
})
