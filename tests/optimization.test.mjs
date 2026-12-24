import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { __test as hostTest, apply } from '../lib/index.js'
import { crc32 } from '../lib/backup.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { appendHistory, compactHistory, countHistory, deleteHistory, findHistory, readHistory, setHistoryFavorite } from '../lib/history.js'
import { cleanupMaintenance, storageStats } from '../lib/maintenance.js'
import { tmpRoot, outputsRoot, studioRoot, workbenchRoot } from '../lib/paths.js'
import { MAX_TOTAL_REF_BYTES, estimateDataUrlBytes, resolveRef, resolveRefMeta, saveTempRef } from '../lib/refs.js'
import { createRole, getRole, roleLibraryText } from '../lib/roles.js'
import { addRoleRef } from '../lib/roles.js'
import { addShots, createProject, getProject, updateProject, updateShot } from '../lib/projects.js'
import { saveEntry } from '../lib/library.js'
import { loadHistoryRecords } from '../src/client/shared/history-thread.js'
import { projectReviewBatch } from '../src/client/workbench/project-workspace-model.js'
import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk,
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

test('候选历史跨百条分批读取、跳过已评图片，切换项目后停止后续请求', async () => {
  await withServer(async ({ base }) => {
    const ids = Array.from({ length: 205 }, (_, index) => 'candidate-' + index)
    ids.forEach((id, index) => appendHistory({
      id, status: 'done', files: [id + '.png'], review: index < 170 ? { overall: 90 } : null,
    }))
    const calls = []
    const read = async (path, options) => {
      calls.push(path)
      const res = await fetch(base + '/api/image-workbench' + path, options)
      assert.equal(res.status, 200)
      return res.json()
    }
    const controller = new AbortController()
    const records = await loadHistoryRecords([...ids, ...ids, 'deleted'], read, controller.signal)
    assert.equal(calls.length, 3)
    assert.equal(Object.keys(records).length, 205)
    assert.equal(records[ids[204]].id, ids[204])
    const batch = projectReviewBatch([...ids, 'deleted'], records)
    assert.equal(batch.total, 35)
    assert.deepEqual(batch.ids, ids.slice(170, 200))
    for (const id of batch.ids) records[id].review = { overall: 85 }
    assert.deepEqual(projectReviewBatch(ids, records).ids, ids.slice(200))
    await assert.rejects(loadHistoryRecords(ids, async (path, options) => {
      const page = await read(path, options)
      controller.abort()
      return page
    }, controller.signal), { name: 'AbortError' })
    assert.equal(calls.length, 4)
  })
})

function parseStoredZip(buf) {
  const files = new Map()
  let offset = 0
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const crc = buf.readUInt32LE(offset + 14)
    const size = buf.readUInt32LE(offset + 18)
    const nameLen = buf.readUInt16LE(offset + 26)
    const extraLen = buf.readUInt16LE(offset + 28)
    const nameStart = offset + 30
    const dataStart = nameStart + nameLen + extraLen
    const name = buf.subarray(nameStart, nameStart + nameLen).toString('utf8')
    const data = buf.subarray(dataStart, dataStart + size)
    files.set(name, { data, crc })
    offset = dataStart + size
  }
  return files
}

test('ref metadata resolution does not read image bytes; full resolve keeps data URI', () => {
  const dir = makeTempRoot()
  try {
    const ref = saveTempRef({ name: 'meta.png', dataUrl: PNG_DATA_URL })
    const meta = resolveRefMeta({ type: 'upload', tmpId: ref.id, role: 'base', name: 'meta.png' })
    assert.equal(meta.dataUri, undefined)
    assert.equal(meta.label, 'meta.png')
    assert.equal(meta.source.tmpId, ref.id)
    const full = resolveRef({ type: 'upload', tmpId: ref.id, role: 'base', name: 'meta.png' })
    assert.match(full.dataUri, /^data:image\/png;base64,/)
    assert.equal(estimateDataUrlBytes(full.dataUri), PNG_1X1.length)
    assert.ok(MAX_TOTAL_REF_BYTES >= 32 * 1024 * 1024)
  } finally { cleanupRoot(dir) }
})

test('history index: filters, favorite, soft delete moves image to trash and compaction keeps final rows', () => {
  const dir = makeTempRoot()
  try {
    const outDir = path.join(outputsRoot(), '2026-01')
    mkdirSync(outDir, { recursive: true })
    writeFileSync(path.join(outDir, 'del.png'), PNG_1X1)
    appendHistory({ id: 'h1', status: 'done', prompt: '红色礼服', files: ['2026-01/del.png'], createdAt: '2026-01-01T00:00:00.000Z' })
    appendHistory({ id: 'h2', status: 'failed', prompt: '蓝色背景', error: 'bad request', createdAt: '2026-01-02T00:00:00.000Z' })
    appendHistory({ id: 'h3', status: 'done', prompt: '绿色森林', createdAt: '2026-01-03T00:00:00.000Z' })

    assert.equal(countHistory(), 3)
    assert.equal(countHistory({ query: '红色' }), 1)
    assert.equal(readHistory(10, 0, { status: 'failed' })[0].id, 'h2')
    setHistoryFavorite('h1', true)
    assert.equal(readHistory(10, 0, { favorite: true }).length, 1)
    assert.equal(findHistory('h1').favorite, true)

    const deleted = deleteHistory('h1')
    assert.equal(deleted.ok, true)
    assert.equal(findHistory('h1'), null)
    assert.equal(countHistory(), 2)
    assert.equal(existsSync(path.join(outDir, 'del.png')), false)
    assert.ok(existsSync(deleted.trash))
    assert.equal(readdirSync(deleted.trash).length, 1)

    appendHistory({ id: 'h3', prompt: '绿色森林', status: 'done', extra: 'patch' })
    const beforeLines = readFileSync(path.join(workbenchRoot(), 'history.jsonl'), 'utf8').trim().split(/\r?\n/).length
    assert.ok(beforeLines > 2)
    assert.equal(countHistory(), 2)
    const compacted = compactHistory()
    assert.equal(compacted.after, 2)
    const afterLines = readFileSync(path.join(workbenchRoot(), 'history.jsonl'), 'utf8').trim().split(/\r?\n/).length
    assert.equal(afterLines, 2)
    assert.equal(findHistory('h3').extra, 'patch')
  } finally { cleanupRoot(dir) }
})

test('HTTP: streamed images support ETag/304 and file requests do not touch credentials', async () => {
  let resolveCalls = 0
  const credentials = {
    async resolve(name) {
      resolveCalls++
      return { value: 'cred-test-key', source: 'test-store' }
    },
    async set() {},
    async unset() {},
  }
  const ctx = {
    credentials,
    get(name) { return name === 'credentials' ? credentials : null },
  }
  await withServer(async ({ base }) => {
    updateConfig({ providers: { 'ark-seedream': { baseUrl: 'https://example.test/api/v3', model: 'ep-test', apiKey: '' } } })
    const ref = saveTempRef({ name: 'stream.png', dataUrl: PNG_DATA_URL })
    resolveCalls = 0
    const first = await fetch(`${base}${ref.urlPath}`)
    assert.equal(first.status, 200)
    assert.equal(first.headers.get('content-type'), 'image/png')
    const etag = first.headers.get('etag')
    assert.ok(etag)
    const bytes = Buffer.from(await first.arrayBuffer())
    assert.equal(bytes.equals(PNG_1X1), true)
    assert.equal(resolveCalls, 0, 'file streaming must not refresh credentials')

    const cached = await fetch(`${base}${ref.urlPath}`, { headers: { 'if-none-match': etag } })
    assert.equal(cached.status, 304)
    assert.equal(resolveCalls, 0)

    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.equal(state.config.presets[0].hasKey, true)
    assert.ok(resolveCalls >= 1)
  }, ctx)
})

test('HTTP history routes: favorite, filter, delete and trash move', async () => {
  await withServer(async ({ base }) => {
    const outDir = path.join(outputsRoot(), '2026-02')
    mkdirSync(outDir, { recursive: true })
    writeFileSync(path.join(outDir, 'web.png'), PNG_1X1)
    appendHistory({ id: 'web-1', status: 'done', prompt: '白色毛衣', files: ['2026-02/web.png'] })
    appendHistory({ id: 'web-2', status: 'failed', prompt: '旧图', error: 'oops' })

    const fav = await fetch(`${base}/api/image-workbench/history/web-1/favorite`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ favorite: true }),
    }).then((r) => r.json())
    assert.equal(fav.ok, true)
    assert.equal(fav.record.favorite, true)

    const filtered = await fetch(`${base}/api/image-workbench/history?favorite=1&query=${encodeURIComponent('白色')}`).then((r) => r.json())
    assert.equal(filtered.total, 1)
    assert.equal(filtered.items[0].id, 'web-1')
    const failed = await fetch(`${base}/api/image-workbench/history?status=failed`).then((r) => r.json())
    assert.equal(failed.total, 1)
    assert.equal(failed.items[0].id, 'web-2')

    const del = await fetch(`${base}/api/image-workbench/history/web-1`, { method: 'DELETE' }).then((r) => r.json())
    assert.equal(del.ok, true)
    assert.equal(del.historyCount, 1)
    assert.equal(existsSync(path.join(outDir, 'web.png')), false)
    assert.ok(existsSync(del.trash))
  })
})

test('HTTP role generation returns a queued jobId and completes asynchronously', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl)
      const role = createRole({ name: 'HTTP角色', appearance: '银发少女' })
      const preview = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'expression', promptExtra: '背景偏暖白' }),
      }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.ok(preview.confirmToken)
      assert.equal(preview.preview.kind, 'expression')
      assert.equal(preview.preview.label, '表情')
      assert.ok(preview.preview.apiPrompt.includes('九宫格'))
      assert.ok(preview.preview.apiPrompt.includes('角色固定设定'))
      assert.ok(preview.preview.apiPrompt.includes('补充要求：背景偏暖白'))

      const unconfirmed = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'expression' }),
      })
      assert.equal(unconfirmed.status, 409)

      const started = await fetch(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'expression', promptExtra: '背景偏暖白', confirmToken: preview.confirmToken }),
      }).then((r) => r.json())
      assert.equal(started.ok, true)
      assert.ok(started.jobId)
      assert.equal(started.kind, 'expression')
      assert.equal(started.prompt, preview.preview.apiPrompt)
      let job = null
      for (let i = 0; i < 100; i++) {
        job = await fetch(`${base}/api/image-workbench/job?id=${encodeURIComponent(started.jobId)}`).then((r) => r.json())
        if (job.status !== 'running') break
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      assert.equal(job.status, 'done')
      assert.equal(job.kind, 'role-generate')
      assert.equal(job.apiPrompt, preview.preview.apiPrompt)
      assert.equal(job.prompts.length, 1)
      assert.equal(job.prompts[0].fullPrompt, preview.preview.fullPrompt)
      const updated = getRole(role.id)
      assert.equal(updated.refs.length, 1)
      assert.equal(updated.refs[0].label, '表情')
    })
  } finally {
    await mock.close()
  }
})

test('backup import merges roles/library with conflict rename and restores sanitized config', async () => {
  await withServer(async ({ base }) => {
    updateConfig({ providers: { 'ark-seedream': { baseUrl: 'https://example.test/api/v3', model: 'ep-exported', apiKey: 'secret-keep' } } })
    saveEntry({ category: 'outfits', name: '导入外套', images: [{ dataUrl: PNG_DATA_URL }] })
    createRole({ name: '导入角色', appearance: '银发' })
    const backupBuf = Buffer.from(await (await fetch(`${base}/api/image-workbench/backup/export`)).arrayBuffer())
    updateConfig({ providers: { 'ark-seedream': { model: 'ep-changed' } } })
    const imported = await fetch(`${base}/api/image-workbench/backup/import`, {
      method: 'POST', headers: { 'content-type': 'application/zip' }, body: backupBuf,
    }).then((r) => r.json())
    assert.equal(imported.ok, true)
    assert.equal(imported.rolesImported, 1)
    assert.equal(imported.libraryImported, 1)
    assert.equal(imported.configImported, true)
    assert.equal(getConfig().presets[0].model, 'ep-exported')
    assert.equal(getConfig().presets[0].apiKey, 'secret-keep')

    const roles = await fetch(`${base}/api/image-workbench/roles?summary=1&limit=10`).then((r) => r.json())
    assert.equal(roles.total, 2)
    assert.equal(roles.roles.some((r) => r.name.includes('（导入）')), true)
    const library = await fetch(`${base}/api/image-workbench/library`).then((r) => r.json())
    assert.equal(library.entries.outfits.length, 2)
  })
})

test('history retry requeues stored requests and rejects legacy refs without source', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl)
      appendHistory({
        id: 'retry-ok', status: 'failed', mode: 'free', prompt: '重试的猫',
        requirement: '保留红色外套',
        aspect: '1:1', resolution: '1K', outputFormat: 'png', background: 'opaque',
        watermark: false, refs: [], requestRefs: [], files: [], error: 'old fail',
      })
      const idsLookup = await fetch(`${base}/api/image-workbench/history?ids=retry-ok,missing`).then((r) => r.json())
      assert.equal(idsLookup.ok, true)
      assert.equal(idsLookup.items.length, 1)
      assert.equal(idsLookup.items[0].id, 'retry-ok')
      const preview = await fetch(`${base}/api/image-workbench/history/retry-ok/retry/preview`, { method: 'POST' }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.ok(preview.confirmToken)
      assert.equal(preview.sourceId, 'retry-ok')
      assert.ok(preview.preview.apiPrompt.includes('重试的猫'))
      assert.ok(preview.preview.apiPrompt.includes('保留红色外套'))

      const unconfirmed = await fetch(`${base}/api/image-workbench/history/retry-ok/retry`, { method: 'POST' })
      assert.equal(unconfirmed.status, 409)

      const started = await fetch(`${base}/api/image-workbench/history/retry-ok/retry`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmToken: preview.confirmToken }),
      }).then((r) => r.json())
      assert.equal(started.ok, true)
      assert.ok(started.jobId)
      assert.equal(started.prompt, preview.preview.apiPrompt)
      let job = null
      for (let i = 0; i < 100; i++) {
        job = await fetch(`${base}/api/image-workbench/job?id=${encodeURIComponent(started.jobId)}`).then((r) => r.json())
        if (job.status !== 'running') break
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      assert.equal(job.status, 'done')
      assert.equal(job.apiPrompt, preview.preview.apiPrompt)
      assert.ok(job.prompts.length === 1)
      const done = readHistory(20).filter((r) => r.prompt === '重试的猫' && r.status === 'done')
      assert.equal(done.length, 1)
      assert.equal(done[0].requirement, '保留红色外套')
      assert.equal(done[0].fullPrompt.includes('保留红色外套'), true)
      assert.equal(mock.requests.at(-1).body.prompt.includes('重试的猫'), true)

      // 旧版 sheet 历史记录仍可预览重试，不被静默改成自由创作。
      const sheetTmp = saveTempRef({ name: '旧版服装.png', dataUrl: PNG_DATA_URL })
      appendHistory({
        id: 'retry-sheet-old', status: 'failed', mode: 'sheet', prompt: '旧版设定图记录',
        requirement: '正面、侧面、背面，纯色背景',
        aspect: '2:3', resolution: '1K', outputFormat: 'png', background: 'opaque',
        watermark: false, refs: [{ index: 0, role: 'outfit', label: '旧版服装', description: '' }],
        requestRefs: [{ type: 'upload', role: 'outfit', label: '旧版服装', tmpId: sheetTmp.id }],
        files: [], error: 'old sheet fail',
      })
      const sheetPreview = await fetch(`${base}/api/image-workbench/history/retry-sheet-old/retry/preview`, { method: 'POST' }).then((r) => r.json())
      assert.equal(sheetPreview.ok, true)
      assert.equal(sheetPreview.preview.mode, 'sheet')
      assert.ok(sheetPreview.preview.apiPrompt.includes('旧版设定图记录'))
      assert.ok(sheetPreview.preview.apiPrompt.includes('正面、侧面、背面'))

      appendHistory({
        id: 'retry-legacy', status: 'failed', mode: 'edit', prompt: '旧图',
        refs: [{ index: 0, role: 'base', label: '原图', description: '' }],
        files: [], error: 'fail',
      })
      const legacy = await fetch(`${base}/api/image-workbench/history/retry-legacy/retry/preview`, { method: 'POST' })
      assert.equal(legacy.status, 409)
      const legacyBody = await legacy.json()
      assert.match(legacyBody.error, /参考图来源/)
    })
  } finally {
    await mock.close()
  }
})

test('project batch generate previews shots, maps project cast refs, rejects invalid shots and consumes confirm token', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl)
      const role = createRole({ name: '项目主角', appearance: '银发少女' })
      addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl: PNG_DATA_URL, primary: true })
      const baseEntry = saveEntry({ category: 'outfits', name: '换装原图', images: [{ dataUrl: PNG_DATA_URL }] })
      const outfitEntry = saveEntry({ category: 'outfits', name: '换装服饰', images: [{ dataUrl: PNG_DATA_URL }] })
      const project = createProject({ name: '批量生成项目', styleKeywords: '雨夜霓虹', characterIds: [role.id] })
      const shots = addShots(project.id, [
        { title: '待生成一', prompt: '雨夜街角', mode: 'free', aspect: '1:1', resolution: '1K' },
        { title: '角色镜头', prompt: '角色站在天台', mode: 'character', aspect: '1:1', resolution: '1K' },
        { title: '缺参考', prompt: '换装', mode: 'wardrobe', aspect: '1:1', resolution: '1K' },
        {
          title: '换装镜头', prompt: '换成参考服饰', mode: 'wardrobe', aspect: '1:1', resolution: '1K',
          refs: [
            { type: 'library', category: baseEntry.category, id: baseEntry.id, file: baseEntry.cover, role: 'base', label: baseEntry.name },
            { type: 'library', category: outfitEntry.category, id: outfitEntry.id, file: outfitEntry.cover, role: 'outfit', label: outfitEntry.name },
          ],
        },
      ]).shots
      const preview = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/batch-generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ shotIds: shots.map((s) => s.id), sessionId: 'batch-sess' }),
      }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.equal(preview.total, 4)
      assert.equal(preview.count, 3)
      assert.equal(preview.items.filter((x) => x.ok).length, 3)
      assert.equal(preview.items.find((x) => x.title === '缺参考').ok, false)
      const wardrobePreview = preview.items.find((x) => x.title === '换装镜头')
      assert.equal(wardrobePreview.ok, true)
      assert.equal(wardrobePreview.refsCount, 2)
      assert.ok(preview.confirmToken)
      assert.equal(preview.budget.known !== undefined, true)
      const overridePreview = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/batch-generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ shotIds: [shots[0].id], aspect: '16:9', resolution: '2K', sessionId: 'batch-sess' }),
      }).then((r) => r.json())
      assert.equal(overridePreview.ok, true)
      assert.equal(overridePreview.items[0].aspect, '16:9')
      assert.equal(overridePreview.items[0].resolution, '2K')

      const noToken = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/batch-generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      })
      assert.equal(noToken.status, 409)

      const confirm = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/batch-generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmToken: preview.confirmToken, sessionId: 'batch-sess' }),
      }).then((r) => r.json())
      assert.equal(confirm.ok, true)
      assert.ok(confirm.jobId)
      assert.deepEqual(confirm.shotIds, [shots[0].id, shots[1].id, shots[3].id])

      let job = null
      for (let i = 0; i < 100; i++) {
        job = await fetch(`${base}/api/image-workbench/job?id=${encodeURIComponent(confirm.jobId)}`).then((r) => r.json())
        if (job.status !== 'running') break
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      assert.equal(job.status, 'done')
      assert.equal(job.kind, 'batch-generate')
      assert.equal(job.projectId, project.id)
      assert.equal(job.items.filter((it) => it.status === 'done').length, 3)
      assert.equal(job.items.filter((it) => it.historyId).length, 3)

      const reused = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/batch-generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmToken: preview.confirmToken, sessionId: 'batch-sess' }),
      })
      assert.equal(reused.status, 409)
      assert.equal(getProject(project.id).shots.length, 4)

      const draftProject = createProject({ name: '预览保存参考' })
      const draftShot = addShots(draftProject.id, [{ title: '参考同步', prompt: '街角', mode: 'free' }]).shots[0]
      const syncRes = await fetch(`${base}/api/image-workbench/workbench/generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          projectId: draftProject.id, shotId: draftShot.id, mode: 'free', prompt: '街角',
          refs: [{ type: 'library', category: baseEntry.category, id: baseEntry.id, file: baseEntry.cover, role: 'scene', label: baseEntry.name }],
        }),
      })
      assert.equal(syncRes.status, 200)
      const syncedShot = getProject(draftProject.id).shots[0]
      assert.equal(syncedShot.refs.length, 1)
      assert.equal(syncedShot.refs[0].type, 'library')
      assert.equal(syncedShot.refs[0].category, 'outfits')
      assert.equal(syncedShot.refs[0].role, 'scene')

      const fixedRef = { type: 'library', category: baseEntry.category, id: baseEntry.id, file: baseEntry.cover, role: 'scene', label: baseEntry.name }
      updateProject(draftProject.id, { refs: [fixedRef] })
      const filteredRes = await fetch(`${base}/api/image-workbench/workbench/generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          projectId: draftProject.id, shotId: draftShot.id, mode: 'free', prompt: '街角',
          refs: [fixedRef],
        }),
      })
      assert.equal(filteredRes.status, 200)
      assert.equal(getProject(draftProject.id).shots[0].refs.length, 0)

      const fixedProject = createProject({ name: '固定参考项目', refs: [fixedRef] })
      const fixedShot = addShots(fixedProject.id, [{ title: '固定参考镜头', prompt: '街角', mode: 'free' }]).shots[0]
      const fixedPreview = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(fixedProject.id)}/batch-generate/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ shotIds: [fixedShot.id], sessionId: 'batch-sess' }),
      }).then((r) => r.json())
      assert.equal(fixedPreview.ok, true)
      assert.equal(fixedPreview.items[0].ok, true)
      assert.equal(fixedPreview.items[0].refsCount, 1)

      appendHistory({ id: 'final-protect-hist', status: 'done', prompt: '定稿保护', files: ['final-protect.png'] })
      writeFileSync(path.join(outputsRoot(), 'final-protect.png'), PNG_1X1)
      updateShot(draftProject.id, draftShot.id, {
        historyId: 'final-protect-hist', candidateHistoryIds: ['final-protect-hist'], finalHistoryId: 'final-protect-hist',
      })
      const blockedDelete = await fetch(`${base}/api/image-workbench/history/final-protect-hist`, { method: 'DELETE' })
      assert.equal(blockedDelete.status, 409)
      const blockedBody = await blockedDelete.json()
      assert.match(blockedBody.error, /定稿/)
      assert.match(blockedBody.error, /参考同步/)
      assert.ok(findHistory('final-protect-hist'))
    })
  } finally {
    await mock.close()
  }
})

test('backup export returns a store ZIP with roles, library and sanitized config', async () => {
  await withServer(async ({ base }) => {
    updateConfig({ providers: { 'ark-seedream': { baseUrl: 'https://example.test/api/v3', model: 'ep-test', apiKey: 'secret-backup-key' } } })
    saveEntry({ category: 'outfits', name: '备份外套', images: [{ dataUrl: PNG_DATA_URL }] })
    const role = createRole({ name: '备份角色', appearance: '银发' })
    const res = await fetch(`${base}/api/image-workbench/backup/export`)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') || '', /application\/zip/)
    assert.match(res.headers.get('content-disposition') || '', /attachment; filename="dsh-image-workbench-backup-/)
    const buf = Buffer.from(await res.arrayBuffer())
    assert.equal(buf.readUInt32LE(0), 0x04034b50)
    const files = parseStoredZip(buf)
    assert.ok(files.has('manifest.json'))
    assert.ok(files.has('config.sanitized.json'))
    assert.ok(files.has('library/outfits/备份外套/01.png'))
    assert.ok(files.has(`roles/${role.id}/role.json`))
    const configText = files.get('config.sanitized.json').data.toString('utf8')
    assert.equal(configText.includes('secret-backup-key'), false)
    assert.equal(JSON.parse(configText).presets[0].apiKey, '')
    for (const entry of files.values()) {
      assert.equal(crc32(entry.data), entry.crc)
    }
    assert.ok(buf.includes(Buffer.from('manifest.json')))
  })
})

test('maintenance stats and cleanup remove old temp/trash files only', async () => {
  const dir = makeTempRoot()
  try {
    const oldTime = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
    const tmpDir = tmpRoot()
    const newTmp = path.join(tmpDir, 'new-ref.png')
    const oldTmp = path.join(tmpDir, 'old-ref.png')
    writeFileSync(newTmp, PNG_1X1)
    writeFileSync(oldTmp, PNG_1X1)
    utimesSync(oldTmp, oldTime, oldTime)

    const roleTrashOld = path.join(workbenchRoot(), '.trash', 'roles', 'old-role')
    const roleTrashNew = path.join(workbenchRoot(), '.trash', 'roles', 'new-role')
    mkdirSync(roleTrashOld, { recursive: true })
    mkdirSync(roleTrashNew, { recursive: true })
    writeFileSync(path.join(roleTrashOld, 'role.json'), '{}')
    writeFileSync(path.join(roleTrashNew, 'role.json'), '{}')
    utimesSync(roleTrashOld, oldTime, oldTime)

    const libTrashOld = path.join(studioRoot(), '.trash', 'library', 'outfits', 'old')
    mkdirSync(libTrashOld, { recursive: true })
    writeFileSync(path.join(libTrashOld, '01.png'), PNG_1X1)
    utimesSync(libTrashOld, oldTime, oldTime)

    const stats = await storageStats()
    assert.ok(stats.tmp.files >= 2)
    assert.ok(stats.trash.roles.files >= 2)
    assert.ok(stats.trash.library.files >= 1)

    const expired = cleanupMaintenance({ mode: 'expired' })
    assert.equal(expired.ok, true)
    assert.equal(existsSync(oldTmp), false)
    assert.equal(existsSync(newTmp), true)
    assert.equal(existsSync(roleTrashOld), false)
    assert.equal(existsSync(roleTrashNew), true)
    assert.equal(existsSync(libTrashOld), false)
    assert.ok(expired.freedBytes > 0)

    const all = cleanupMaintenance({ mode: 'all' })
    assert.equal(all.ok, true)
    assert.equal(existsSync(roleTrashNew), false)
    assert.equal(existsSync(newTmp), true)
  } finally { cleanupRoot(dir) }
})

test('chat tool schemas cover hair/pose and role references; role_library returns usable ids', () => {
  const dir = makeTempRoot()
  try {
    const enumCats = hostTest.LIBRARY_PARAMS.properties.category.enum
    assert.ok(enumCats.includes('hairs'))
    assert.ok(enumCats.includes('poses'))
    const parsed = hostTest.normalizeToolArgs({
      prompt: '穿这套衣服',
      references: [
        { type: 'role', roleId: 'role-123', refId: 'ref-1' },
        { category: 'hairs', id: 'blue-hair' },
      ],
      extra_images: ['img-old'],
    })
    assert.equal(parsed.refs[0].type, 'role')
    assert.equal(parsed.refs[0].roleId, 'role-123')
    assert.equal(parsed.refs[0].role, 'character')
    assert.equal(parsed.refs[1].type, 'library')
    assert.equal(parsed.refs[1].category, 'hairs')
    assert.equal(parsed.refs[2].type, 'history')
    assert.equal(parsed.refs[2].historyId, 'img-old')

    const role = createRole({ name: '工具角色', appearance: '蓝色短发' })
    const text = roleLibraryText({ query: '工具' })
    assert.ok(text.includes(role.id))
    assert.ok(roleLibraryText({ id: role.id }).includes('蓝色短发'))
  } finally { cleanupRoot(dir) }
})

test('plugin apply registers role_library tool', () => {
  const dir = makeTempRoot()
  const tools = []
  const effects = []
  const ctx = {
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
    tools: { register(def) { tools.push(def); return () => {} } },
    webServer: { register() { return () => {} } },
    credentials: null,
    get() { return null },
    logger: { info() {}, warn() {}, error() {} },
  }
  try {
    apply(ctx)
    assert.ok(tools.some((t) => t.name === 'image_generate'))
    assert.ok(tools.some((t) => t.name === 'image_library'))
    assert.ok(tools.some((t) => t.name === 'role_library'))
  } finally {
    for (const dispose of effects.reverse()) {
      try { dispose() } catch { /* ignore */ }
    }
    cleanupRoot(dir)
  }
})
