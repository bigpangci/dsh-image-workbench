import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { updateConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { getEntry } from '../lib/library.js'
import {
  listOrganizeOps, processHistoryItem, resetAutoOrganizeForTest, undoOrganizeJob,
} from '../lib/organize.js'
import { outputsRoot } from '../lib/paths.js'
import { addShots, createProject, getProject } from '../lib/projects.js'
import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withServer(fn) {
  const dir = makeTempRoot()
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base, dir })
  } finally {
    resetAutoOrganizeForTest()
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

test('auto organize tags, detects duplicates, backfills project, archives library, auto favorites/finalizes, and undoes', async () => {
  await withServer(async ({ base }) => {
    updateConfig({
      defaults: {
        autoOrganizeAfterGenerate: true,
        autoOrganizeTag: true,
        autoOrganizeDuplicate: true,
        autoOrganizeThumbnail: true,
        autoOrganizeFavorite: true,
        autoOrganizeFavoriteScore: 85,
        autoOrganizeProject: true,
        autoOrganizeFinal: true,
        autoOrganizeLibrary: true,
        autoOrganizeLibraryCategory: '',
      },
    })
    const project = createProject({ name: '商品展示项目', type: 'product' })
    const shot = addShots(project.id, [{ title: '正面主图', prompt: '商品正面展示', mode: 'free' }]).shots[0]
    mkdirSync(path.join(outputsRoot(), '2026-12'), { recursive: true })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'img-1.png'), PNG_1X1)
    writeFileSync(path.join(outputsRoot(), '2026-12', 'img-2.png'), PNG_1X1)
    appendHistory({
      id: 'img-1', jobId: 'job-1', status: 'done', files: ['2026-12/img-1.png'],
      prompt: '商品正面展示，棚拍特写', mode: 'free', style: 'studio', projectId: project.id, shotId: shot.id,
      provider: 'ark-seedream', model: 'seedream', aspect: '1:1', resolution: '2K', refs: [],
    })

    const basePass = await processHistoryItem('img-1', { jobId: 'job-1', trigger: 'generate' })
    assert.equal(basePass.ok, true)
    let record = findHistory('img-1')
    assert.ok(record.tags.includes('商品物品'))
    assert.ok(record.tags.includes('商品展示项目'))
    assert.ok(record.tags.includes('正面主图'))
    assert.ok(record.tags.includes('特写'))
    assert.equal(record.org.baseDone, true)
    assert.match(record.org.sha256, /^[0-9a-f]{64}$/)
    assert.ok(record.org.suggestedCategory === 'props' || record.org.suggestedCategory === '')
    assert.equal(record.favorite, false)
    assert.equal(record.org.archivedLibrary.category, 'props')
    assert.ok(getEntry('props', record.org.archivedLibrary.id))
    const shotsAfterBase = getProject(project.id).shots
    assert.deepEqual(shotsAfterBase[0].candidateHistoryIds, ['img-1'])
    assert.equal(shotsAfterBase[0].historyId, 'img-1')
    assert.equal(shotsAfterBase[0].status, 'done')
    assert.equal(shotsAfterBase[0].finalHistoryId, '')

    const secondPass = await processHistoryItem('img-1', { jobId: 'job-1', trigger: 'generate' })
    assert.equal(secondPass.skipped, true)

    appendHistory({ id: 'img-1', review: { overall: 92, issues: [], suggestedPrompt: '' } })
    const reviewPass = await processHistoryItem('img-1', { trigger: 'review' })
    assert.equal(reviewPass.ok, true)
    record = findHistory('img-1')
    assert.equal(record.favorite, true)
    assert.equal(record.org.autoFavorite, true)
    assert.equal(record.org.autoFinal, true)
    assert.equal(getProject(project.id).shots[0].finalHistoryId, 'img-1')

    appendHistory({
      id: 'img-2', jobId: 'job-2', status: 'done', files: ['2026-12/img-2.png'],
      prompt: '商品正面展示，棚拍特写', mode: 'free', style: 'studio',
      provider: 'ark-seedream', model: 'seedream', aspect: '1:1', resolution: '2K', refs: [],
    })
    const dupPass = await processHistoryItem('img-2', { jobId: 'job-2', trigger: 'generate' })
    assert.equal(dupPass.ok, true)
    const dupRecord = findHistory('img-2')
    assert.equal(dupRecord.org.duplicateKind, 'exact')
    assert.equal(dupRecord.org.duplicateOf, 'img-1')

    const thumbRes = await fetch(`${base}/api/image-workbench/history/img-1/thumb`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dataUrl: PNG_DATA_URL, phash: '0000000000000000' }),
    }).then((r) => r.json())
    assert.equal(thumbRes.ok, true)
    assert.equal(thumbRes.duplicateKind, '')
    let thumbFile = await fetch(`${base}/api/image-workbench/file?thumb=img-1`)
    assert.equal(thumbFile.status, 200)
    assert.match(thumbFile.headers.get('content-type') || '', /image\//)

    appendHistory({ id: 'img-3', status: 'done', files: ['2026-12/img-3.png'], prompt: '近似图', mode: 'free', refs: [] })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'img-3.png'), PNG_1X1)
    const nearRes = await fetch(`${base}/api/image-workbench/history/img-3/thumb`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dataUrl: PNG_DATA_URL, phash: '0000000000000001' }),
    }).then((r) => r.json())
    assert.equal(nearRes.duplicateKind, 'similar')
    assert.equal(nearRes.record.org.duplicateOf, 'img-1')

    const ops = listOrganizeOps({ limit: 10 })
    assert.ok(ops.some((op) => op.historyId === 'img-1' && op.library))
    const undone = undoOrganizeJob('job-1')
    assert.equal(undone.ok, true)
    assert.ok(undone.undone >= 2)
    assert.equal(findHistory('img-1').favorite, false)
    assert.equal(findHistory('img-1').tags.length, 0)
    assert.equal(findHistory('img-1').org.baseDone, undefined)
    assert.equal(getProject(project.id).shots[0].finalHistoryId, '')
    assert.equal(getProject(project.id).shots[0].historyId, '')
    assert.deepEqual(getProject(project.id).shots[0].candidateHistoryIds, [])
    assert.equal(getEntry('props', record.org.archivedLibrary.id), null)
    assert.ok(existsSync(path.join(outputsRoot(), '2026-12', 'img-1.png')))
  })
})

test('organize reindex rebuilds duplicate metadata without touching outputs', async () => {
  await withServer(async ({ base }) => {
    mkdirSync(path.join(outputsRoot(), '2026-12'), { recursive: true })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'r1.png'), PNG_1X1)
    writeFileSync(path.join(outputsRoot(), '2026-12', 'r2.png'), PNG_1X1)
    appendHistory({ id: 're-1', status: 'done', files: ['2026-12/r1.png'], prompt: '同参数', mode: 'free', provider: 'ark-seedream', model: 'seedream', aspect: '1:1', resolution: '1K', refs: [] })
    appendHistory({ id: 're-2', status: 'done', files: ['2026-12/r2.png'], prompt: '同参数', mode: 'free', provider: 'ark-seedream', model: 'seedream', aspect: '1:1', resolution: '1K', refs: [] })
    const res = await fetch(`${base}/api/image-workbench/organize/reindex`, { method: 'POST' }).then((r) => r.json())
    assert.equal(res.ok, true)
    assert.equal(res.scanned >= 2, true)
    assert.equal(res.duplicates >= 1, true)
    const second = findHistory('re-2')
    assert.equal(second.org.duplicateKind, 'exact')
    assert.equal(second.org.duplicateOf, 're-1')
    assert.ok(existsSync(path.join(outputsRoot(), '2026-12', 'r2.png')))
  })
})

test('manual reorganize existing results backfills tags, duplicates, project shots, and ops even with master switch off', async () => {
  await withServer(async ({ base }) => {
    updateConfig({ defaults: { autoOrganizeAfterGenerate: false, autoOrganizeFavorite: false, autoOrganizeFinal: false, autoOrganizeLibrary: false } })
    const project = createProject({ name: '手动整理项目', type: 'scene' })
    const shot = addShots(project.id, [{ title: '雨夜街道', prompt: '雨夜街道全景', mode: 'free' }]).shots[0]
    mkdirSync(path.join(outputsRoot(), '2026-12'), { recursive: true })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'm1.png'), PNG_1X1)
    writeFileSync(path.join(outputsRoot(), '2026-12', 'm2.png'), PNG_1X1)
    appendHistory({
      id: 'reorg-1', status: 'done', files: ['2026-12/m1.png'], prompt: '雨夜街道全景，霓虹灯',
      mode: 'free', projectId: project.id, shotId: shot.id, provider: 'ark-seedream', model: 'seedream', aspect: '16:9', resolution: '1K', refs: [],
    })
    appendHistory({
      id: 'reorg-2', status: 'done', files: ['2026-12/m2.png'], prompt: '雨夜街道全景，霓虹灯',
      mode: 'free', provider: 'ark-seedream', model: 'seedream', aspect: '16:9', resolution: '1K', refs: [],
    })
    const res = await fetch(`${base}/api/image-workbench/organize/reorganize`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ limit: 200 }),
    }).then((r) => r.json())
    assert.equal(res.ok, true)
    assert.equal(res.scanned, 2)
    assert.equal(res.updated, 2)
    assert.equal(res.ops, 2)
    assert.equal(res.projectUpdated, 1)
    const first = findHistory('reorg-1')
    assert.equal(first.org.baseDone, true)
    assert.ok(first.tags.includes('场景环境'))
    assert.ok(first.tags.includes('雨夜'))
    assert.equal(first.org.suggestedCategory, 'scenes')
    assert.ok(getProject(project.id).shots[0].candidateHistoryIds.includes('reorg-1'))
    const second = findHistory('reorg-2')
    assert.equal(second.org.duplicateKind, 'exact')
    assert.equal(second.org.duplicateOf, 'reorg-1')
    assert.equal(listOrganizeOps({ limit: 10 }).filter((op) => op.trigger === 'manual').length, 2)
    assert.ok(existsSync(path.join(outputsRoot(), '2026-12', 'm2.png')))

    const again = await fetch(`${base}/api/image-workbench/organize/reorganize`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ limit: 200 }),
    }).then((r) => r.json())
    assert.equal(again.skipped, 2)
    assert.equal(again.updated, 0)
  })
})

test('organize respects disabled master switch and score threshold', async () => {
  await withServer(async () => {
    await processHistoryItem('missing', {})
    updateConfig({ defaults: { autoOrganizeAfterGenerate: false } })
    mkdirSync(path.join(outputsRoot(), '2026-12'), { recursive: true })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'off.png'), PNG_1X1)
    appendHistory({ id: 'img-off', status: 'done', files: ['2026-12/off.png'], prompt: '关闭自动整理', mode: 'free', refs: [] })
    const off = await processHistoryItem('img-off', { trigger: 'generate' })
    assert.equal(off, null)
    assert.equal(findHistory('img-off').tags, undefined)

    updateConfig({ defaults: { autoOrganizeAfterGenerate: true, autoOrganizeFavorite: true, autoOrganizeFavoriteScore: 90, autoOrganizeFinal: true, autoOrganizeProject: true } })
    const project = createProject({ name: '阈值项目' })
    const shot = addShots(project.id, [{ title: '镜头', prompt: '测试', mode: 'free' }]).shots[0]
    appendHistory({
      id: 'img-low', status: 'done', jobId: 'job-low', files: ['2026-12/off.png'], prompt: '低分结果',
      mode: 'free', projectId: project.id, shotId: shot.id, refs: [], review: { overall: 70, issues: [] },
    })
    await processHistoryItem('img-low', { jobId: 'job-low', trigger: 'generate' })
    const low = findHistory('img-low')
    assert.equal(low.favorite, false)
    assert.equal(getProject(project.id).shots[0].finalHistoryId, '')
    assert.ok(getProject(project.id).shots[0].candidateHistoryIds.includes('img-low'))
  })
})
