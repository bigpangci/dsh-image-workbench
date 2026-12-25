import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { parseBackupZip } from '../lib/backup.js'
import { createHandler } from '../lib/http.js'
import { appendHistory } from '../lib/history.js'
import { outputsRoot } from '../lib/paths.js'
import {
  finalExportFileName, sanitizeFinalExportTitle,
} from '../lib/project-transfer.js'
import { addShots, createProject, updateShot } from '../lib/projects.js'
import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'

async function withServer(fn) {
  const dir = makeTempRoot()
  const handler = createHandler()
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

function writeOutput(rel, data = PNG_1X1) {
  const abs = path.join(outputsRoot(), ...rel.split('/'))
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, data)
  return abs
}

test('sanitizeFinalExportTitle and finalExportFileName handle windows rules and sequence', () => {
  assert.equal(sanitizeFinalExportTitle('林晚一 · 白衬衫'), '林晚一 · 白衬衫')
  assert.equal(sanitizeFinalExportTitle('a/b:c*d?e"f<g>h|i'), 'a_b_c_d_e_f_g_h_i')
  assert.equal(sanitizeFinalExportTitle('  . 名字 .  '), '名字')
  assert.equal(sanitizeFinalExportTitle('a\u0001b\nc\td'), 'a_b_c_d')
  assert.equal(sanitizeFinalExportTitle(''), '镜头')
  assert.equal(sanitizeFinalExportTitle(' ... '), '镜头')
  assert.equal(sanitizeFinalExportTitle('CON'), '_CON')
  assert.equal(sanitizeFinalExportTitle('lpt1'), '_lpt1')
  assert.equal(sanitizeFinalExportTitle('COM9'), '_COM9')
  assert.equal(sanitizeFinalExportTitle('CON.txt'), '_CON.txt')
  assert.equal(sanitizeFinalExportTitle('lpt1.tar.gz'), '_lpt1.tar.gz')
  assert.equal(sanitizeFinalExportTitle('COM0.txt'), 'COM0.txt')
  assert.equal(sanitizeFinalExportTitle('COM0'), 'COM0')
  const long = '长'.repeat(60)
  assert.equal(sanitizeFinalExportTitle(long).length, 40)
  assert.equal(finalExportFileName(1, '林晚一 · 白衬衫', '.png'), '01-林晚一 · 白衬衫.png')
  assert.equal(finalExportFileName(12, 'CON', '.jpg'), '12-_CON.jpg')
  assert.equal(finalExportFileName(3, '', ''), '03-镜头.png')
})

test('finals export preview and zip follow shot order, sanitize names, and include skipped items in manifest', async () => {
  await withServer(async ({ base }) => {
    writeOutput('2026-12/final-a.png')
    writeOutput('2026-12/final-b.jpg')
    writeOutput('2026-12/final-c.png')
    appendHistory({ id: 'hist-final-a', status: 'done', prompt: 'A', files: ['2026-12/final-a.png'] })
    appendHistory({ id: 'hist-final-b', status: 'done', prompt: 'B', files: ['2026-12/final-b.jpg'] })
    appendHistory({ id: 'hist-final-c', status: 'done', prompt: 'C', files: ['2026-12/final-c.png'] })

    const project = createProject({ name: '雨夜项目' })
    const created = addShots(project.id, [
      { title: '林晚一 · 白衬衫' },
      { title: '未定稿镜头' },
      { title: '缺失定稿' },
      { title: 'CON' },
      { title: 'a/b:c*d' },
      { title: '没有输出文件' },
    ]).shots
    updateShot(project.id, created[0].id, { finalHistoryId: 'hist-final-a', candidateHistoryIds: ['hist-final-a'] })
    updateShot(project.id, created[2].id, { finalHistoryId: 'hist-missing', candidateHistoryIds: ['hist-missing'] })
    updateShot(project.id, created[3].id, { finalHistoryId: 'hist-final-b', candidateHistoryIds: ['hist-final-b'] })
    updateShot(project.id, created[4].id, { finalHistoryId: 'hist-final-c', candidateHistoryIds: ['hist-final-c'] })
    updateShot(project.id, created[5].id, { finalHistoryId: 'hist-no-files', candidateHistoryIds: ['hist-no-files'] })
    appendHistory({ id: 'hist-no-files', status: 'done', prompt: '缺失文件', files: ['2026-12/missing.png'] })

    const previewRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/finals/export/preview`)
    assert.equal(previewRes.status, 200)
    const preview = await previewRes.json()
    assert.equal(preview.ok, true)
    assert.equal(preview.count, 3)
    assert.deepEqual(preview.items.map((item) => ({
      index: item.index, shotId: item.shotId, title: item.title, historyId: item.historyId, fileName: item.fileName,
    })), [
      { index: 1, shotId: created[0].id, title: '林晚一 · 白衬衫', historyId: 'hist-final-a', fileName: '01-林晚一 · 白衬衫.png' },
      { index: 2, shotId: created[3].id, title: 'CON', historyId: 'hist-final-b', fileName: '02-_CON.jpg' },
      { index: 3, shotId: created[4].id, title: 'a/b:c*d', historyId: 'hist-final-c', fileName: '03-a_b_c_d.png' },
    ])
    assert.deepEqual(preview.skipped, [
      { shotId: created[1].id, title: '未定稿镜头', reason: '没有定稿图' },
      { shotId: created[2].id, title: '缺失定稿', reason: '定稿文件缺失' },
      { shotId: created[5].id, title: '没有输出文件', reason: '定稿文件缺失' },
    ])

    const exportRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/finals/export`)
    assert.equal(exportRes.status, 200)
    assert.match(exportRes.headers.get('content-type') || '', /application\/zip/)
    assert.match(exportRes.headers.get('content-disposition') || '', /\.zip/)
    const files = parseBackupZip(Buffer.from(await exportRes.arrayBuffer()))
    assert.deepEqual([...files.keys()], [
      '01-林晚一 · 白衬衫.png',
      '02-_CON.jpg',
      '03-a_b_c_d.png',
      'manifest.json',
    ])
    assert.deepEqual(files.get('01-林晚一 · 白衬衫.png'), PNG_1X1)
    const manifest = JSON.parse(files.get('manifest.json').toString('utf8'))
    assert.equal(manifest.version, 1)
    assert.equal(manifest.projectId, project.id)
    assert.equal(manifest.projectName, '雨夜项目')
    assert.equal(manifest.count, 3)
    assert.ok(manifest.exportedAt && !Number.isNaN(Date.parse(manifest.exportedAt)))
    assert.deepEqual(manifest.items, preview.items.map((item) => ({
      index: item.index, shotId: item.shotId, title: item.title, historyId: item.historyId, file: item.fileName,
    })))
    assert.deepEqual(manifest.skipped, preview.skipped)
  })
})

test('finals export preview returns zero and export returns 400 when no shot is finalized', async () => {
  await withServer(async ({ base }) => {
    const project = createProject({ name: '空白项目' })
    const created = addShots(project.id, [{ title: '未定稿一' }, { title: '未定稿二' }]).shots
    const preview = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/finals/export/preview`).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.equal(preview.count, 0)
    assert.deepEqual(preview.items, [])
    assert.deepEqual(preview.skipped.map((x) => x.shotId), [created[0].id, created[1].id])

    const exportRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/finals/export`)
    assert.equal(exportRes.status, 400)
    const body = await exportRes.json()
    assert.equal(body.error, '项目还没有已定稿的镜头')

    const missing = await fetch(`${base}/api/image-workbench/projects/missing-project/finals/export/preview`)
    assert.equal(missing.status, 404)
  })
})
