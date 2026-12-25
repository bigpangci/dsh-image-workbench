import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { cancelJob, getJob } from '../lib/engine.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { createHandler } from '../lib/http.js'
import { addShots, createProject, finalHistoryReferences, getProject, updateProject } from '../lib/projects.js'
import { clearShotLocksForTest } from '../lib/shot-locks.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'

async function withServer(fn) {
  const dir = makeTempRoot()
  const handler = createHandler({})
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

async function requestJson(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let json = null
  try { json = await res.json() } catch { json = null }
  return { status: res.status, body: json }
}

function batchUrl(base, projectId) {
  return `${base}/api/image-workbench/projects/${encodeURIComponent(projectId)}/shots/batch`
}

test('batch delete removes shots by batchId or shotIds while keeping history and clearing final references', async () => {
  await withServer(async ({ base }) => {
    appendHistory({ id: 'hist-batch-final', status: 'done', prompt: '定稿图', files: ['2026-12/final.png'] })
    const project = createProject({ name: '批次删除项目' })
    const created = addShots(project.id, [
      { title: 'A1', prompt: 'p', batchId: 'mtx-a-1111', status: 'planned' },
      { title: 'A2', prompt: 'p', batchId: 'mtx-a-1111', status: 'done', historyId: 'hist-batch-final', finalHistoryId: 'hist-batch-final' },
      { title: 'B1', prompt: 'p', batchId: 'mtx-b-2222', status: 'planned' },
      { title: '无批次', prompt: 'p' },
    ]).shots
    assert.equal(finalHistoryReferences('hist-batch-final').length, 1)

    const deleted = await requestJson('POST', batchUrl(base, project.id), { action: 'delete', batchId: 'mtx-a-1111' })
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body))
    assert.equal(deleted.body.ok, true)
    assert.equal(deleted.body.removed, 2)
    const afterBatch = getProject(project.id)
    assert.deepEqual(afterBatch.shots.map((s) => s.title), ['B1', '无批次'])
    assert.equal(finalHistoryReferences('hist-batch-final').length, 0)
    assert.ok(findHistory('hist-batch-final'), '历史记录应保留')

    const byIds = await requestJson('POST', batchUrl(base, project.id), { action: 'delete', shotIds: [created[2].id, 'missing-shot'] })
    assert.equal(byIds.status, 200, JSON.stringify(byIds.body))
    assert.equal(byIds.body.removed, 1)
    assert.deepEqual(getProject(project.id).shots.map((s) => s.title), ['无批次'])

    const noneMatched = await requestJson('POST', batchUrl(base, project.id), { action: 'delete', shotIds: ['missing-only'] })
    assert.equal(noneMatched.status, 404)
    assert.equal(noneMatched.body.error, '没有找到要删除的镜头')

    const noTarget = await requestJson('POST', batchUrl(base, project.id), { action: 'delete' })
    assert.equal(noTarget.status, 400)
    assert.equal(noTarget.body.error, '请指定要删除的批次或镜头')

    const badAction = await requestJson('POST', batchUrl(base, project.id), { action: 'archive', batchId: 'mtx-a-1111' })
    assert.equal(badAction.status, 400)
    assert.equal(badAction.body.error, '不支持的批量操作')

    const tooManyIds = await requestJson('POST', batchUrl(base, project.id), {
      action: 'delete',
      shotIds: Array.from({ length: 121 }, (_, i) => 'shot-' + i),
    })
    assert.equal(tooManyIds.status, 400)
    assert.match(tooManyIds.body.error, /单次最多删除 120 个镜头/)

    const missingProject = await requestJson('POST', batchUrl(base, 'missing-project'), { action: 'delete', batchId: 'mtx-a-1111' })
    assert.equal(missingProject.status, 404)
  })
})

test('batch delete and single/ project delete are blocked while a batch job is actually running', async () => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const mock = await startMockArk(async () => {
    await gate
    return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
  })
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl, { defaults: { responseFormat: 'b64_json' } })
      const project = createProject({ name: '运行锁项目' })
      const shot = addShots(project.id, [{ title: '生成中镜头', prompt: '雨夜', mode: 'free' }]).shots[0]
      const projectUrl = `${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}`
      const preview = await requestJson('POST', `${projectUrl}/batch-generate/preview`, {
        shotIds: [shot.id], sessionId: 'lock-test',
      })
      assert.equal(preview.status, 200, JSON.stringify(preview.body))
      const confirm = await requestJson('POST', `${projectUrl}/batch-generate`, {
        confirmToken: preview.body.confirmToken, sessionId: 'lock-test',
      })
      assert.equal(confirm.status, 200, JSON.stringify(confirm.body))
      assert.ok(confirm.body.jobId)

      const singleDelete = await requestJson('DELETE', `${projectUrl}/shots/${encodeURIComponent(shot.id)}`)
      assert.equal(singleDelete.status, 409)
      assert.equal(singleDelete.body.error, '有镜头正在生成，请先取消或等待完成')
      const batchDelete = await requestJson('POST', batchUrl(base, project.id), { action: 'delete', shotIds: [shot.id] })
      assert.equal(batchDelete.status, 409)
      const projectDelete = await requestJson('DELETE', projectUrl)
      assert.equal(projectDelete.status, 409)
      assert.equal(getProject(project.id).shots.length, 1)

      assert.equal(cancelJob(confirm.body.jobId), true)
      const job = await waitForJob(getJob, confirm.body.jobId)
      assert.equal(job.status, 'cancelled')
      const after = await requestJson('DELETE', `${projectUrl}/shots/${encodeURIComponent(shot.id)}`)
      assert.equal(after.status, 200, JSON.stringify(after.body))
    })
  } finally {
    release()
    clearShotLocksForTest()
    await mock.close()
  }
})

test('project full update validates finalized shot references', () => {
  const project = createProject({ name: '镜头校验项目' })
  const shot = addShots(project.id, [{ title: '镜头', prompt: 'p' }]).shots[0]
  assert.throws(
    () => updateProject(project.id, { shots: [{ ...shot, finalHistoryId: 'injected-final' }] }),
    (e) => e.status === 400 && /定稿结果必须属于该镜头的候选结果/.test(e.message),
  )
  const updated = updateProject(project.id, {
    shots: [{ ...shot, historyId: 'h-ok', candidateHistoryIds: ['h-ok'], finalHistoryId: 'h-ok' }],
  })
  assert.equal(updated.shots[0].finalHistoryId, 'h-ok')
})

test('batch delete returns 409 while any matched shot is running and leaves the batch intact', async () => {
  await withServer(async ({ base }) => {
    const project = createProject({ name: '生成中批次项目' })
    addShots(project.id, [
      { title: '运行中镜头', prompt: 'p', batchId: 'mtx-run-3333', status: 'running' },
      { title: '同批其他镜头', prompt: 'p', batchId: 'mtx-run-3333', status: 'planned' },
      { title: '可删除其他批', prompt: 'p', batchId: 'mtx-ok-4444', status: 'planned' },
    ])
    const blocked = await requestJson('POST', batchUrl(base, project.id), { action: 'delete', batchId: 'mtx-run-3333' })
    assert.equal(blocked.status, 409)
    assert.equal(blocked.body.error, '有镜头正在生成，请先取消或等待完成')
    assert.equal(getProject(project.id).shots.length, 3)

    const other = await requestJson('POST', batchUrl(base, project.id), { action: 'delete', shotIds: [getProject(project.id).shots[2].id] })
    assert.equal(other.status, 200, JSON.stringify(other.body))
    assert.equal(other.body.removed, 1)
    assert.equal(getProject(project.id).shots.length, 2)
  })
})
