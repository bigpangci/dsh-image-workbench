import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import path from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

import { createHandler } from '../lib/http.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { deleteEntry, getEntry, saveEntry } from '../lib/library.js'
import { outputsRoot } from '../lib/paths.js'
import { addShots, createProject, getProject, updateProject, updateShot } from '../lib/projects.js'
import { saveTempRef } from '../lib/refs.js'
import { addRoleRef, createRole, deleteRole, getRole, updateRole } from '../lib/roles.js'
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
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

test('deleting a role or library asset cleans project references automatically', async () => {
  await withServer(async ({ base }) => {
    const role = createRole({ name: '将被删除的角色', appearance: '黑发' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl: PNG_DATA_URL, primary: true })
    const scene = saveEntry({ category: 'scenes', name: '将被删除的场景', images: [{ dataUrl: PNG_DATA_URL }] })
    const outfit = saveEntry({ category: 'outfits', name: '角色默认服饰', images: [{ dataUrl: PNG_DATA_URL }] })
    updateRole(role.id, { defaultOutfitId: outfit.id })

    const project = createProject({
      name: '引用清理项目', characterIds: [role.id],
      refs: [
        { type: 'role', roleId: role.id, role: 'character', roleMain: true, name: '将被删除的角色' },
        { type: 'library', category: scene.category, id: scene.id, file: scene.cover, role: 'scene', label: scene.name },
      ],
      outfitMode: 'reference',
      outfitRef: { type: 'library', category: outfit.category, id: outfit.id, file: outfit.cover, role: 'outfit', label: outfit.name },
    })
    const shot = addShots(project.id, [{
      title: '镜头一', prompt: '测试',
      refs: [
        { type: 'role', roleId: role.id, role: 'character', roleMain: true, name: '将被删除的角色' },
        { type: 'library', category: scene.category, id: scene.id, file: scene.cover, role: 'scene', label: scene.name },
      ],
      outfitMode: 'reference',
      outfitRef: { type: 'library', category: outfit.category, id: outfit.id, file: outfit.cover, role: 'outfit', label: outfit.name },
    }]).shots[0]

    const roleDelete = deleteRole(role.id)
    assert.equal(roleDelete.ok, true)
    assert.equal(roleDelete.projectsUpdated, 1)
    let updated = getProject(project.id)
    assert.equal(updated.characterIds.length, 0)
    assert.equal(updated.refs.some((r) => r.type === 'role' && r.roleId === role.id), false)
    assert.equal(updated.shots[0].refs.some((r) => r.type === 'role' && r.roleId === role.id), false)
    assert.equal(updated.refs.some((r) => r.type === 'library' && r.id === scene.id), true)

    const sceneDelete = deleteEntry(scene.category, scene.id)
    assert.equal(sceneDelete.ok, true)
    assert.equal(sceneDelete.projectsUpdated, 1)
    updated = getProject(project.id)
    assert.equal(updated.refs.some((r) => r.type === 'library' && r.id === scene.id), false)
    assert.equal(updated.shots[0].refs.some((r) => r.type === 'library' && r.id === scene.id), false)

    const outfitRole = createRole({ name: '服饰引用角色' })
    updateRole(outfitRole.id, { defaultOutfitId: outfit.id })
    const outfitDelete = await fetch(`${base}/api/image-workbench/library/${encodeURIComponent(outfit.category)}/${encodeURIComponent(outfit.id)}`, { method: 'DELETE' }).then((r) => r.json())
    assert.equal(outfitDelete.ok, true)
    assert.equal(outfitDelete.projectsUpdated, 1)
    assert.equal(outfitDelete.rolesUpdated, 1)
    assert.equal(getRole(role.id), null)
    assert.equal(getRole(outfitRole.id).defaultOutfitId, '')
    updated = getProject(project.id)
    assert.equal(updated.outfitRef, null)
    assert.equal(updated.shots[0].outfitRef, null)
    assert.equal(getEntry(scene.category, scene.id), null)
    assert.equal(shot.title, '镜头一')
  })
})

test('project cleanup endpoint removes dangling role, library, upload and history refs while keeping valid ones', async () => {
  await withServer(async ({ base }) => {
    const liveRole = createRole({ name: '有效角色' })
    const liveScene = saveEntry({ category: 'scenes', name: '有效场景', images: [{ dataUrl: PNG_DATA_URL }] })
    const liveUpload = saveTempRef({ name: '有效上传.png', dataUrl: PNG_DATA_URL })
    mkdirSync(path.join(outputsRoot(), '2026-12'), { recursive: true })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'ok.png'), PNG_1X1)
    appendHistory({ id: 'hist-live-ok', status: 'done', prompt: '有效结果', files: ['2026-12/ok.png'] })

    const project = createProject({
      name: '待清理项目',
      characterIds: ['role-missing', liveRole.id],
      refs: [
        { type: 'role', roleId: 'role-missing', role: 'character', name: '失效角色' },
        { type: 'library', category: 'scenes', id: 'scene-missing', role: 'scene' },
        { type: 'library', category: liveScene.category, id: liveScene.id, file: liveScene.cover, role: 'scene', label: liveScene.name },
        { type: 'upload', tmpId: 'ref-missing-upload', role: 'pose' },
        { type: 'upload', tmpId: liveUpload.id, role: 'pose', label: liveUpload.name },
      ],
      outfitMode: 'reference',
      outfitRef: { type: 'library', category: 'outfits', id: 'outfit-missing', role: 'outfit' },
    })
    addShots(project.id, [{
      title: '混合镜头', prompt: '保留有效引用',
      refs: [
        { type: 'role', roleId: 'role-missing', role: 'character' },
        { type: 'library', category: 'scenes', id: 'scene-missing', role: 'scene' },
        { type: 'library', category: liveScene.category, id: liveScene.id, file: liveScene.cover, role: 'scene', label: liveScene.name },
        { type: 'upload', tmpId: 'ref-missing-upload', role: 'pose' },
        { type: 'upload', tmpId: liveUpload.id, role: 'pose', label: liveUpload.name },
        { type: 'history', historyId: 'hist-missing', role: 'extra' },
        { type: 'history', historyId: 'hist-live-ok', role: 'extra' },
      ],
      outfitMode: 'reference',
      outfitRef: { type: 'library', category: 'outfits', id: 'outfit-missing', role: 'outfit' },
    }])
    const shot = getProject(project.id).shots[0]
    updateShot(project.id, shot.id, {
      status: 'done',
      historyId: 'hist-missing-result',
      finalHistoryId: 'hist-missing-final',
      candidateHistoryIds: ['hist-missing-result', 'hist-missing-final', 'hist-live-ok'],
      refs: [
        { type: 'history', historyId: 'hist-missing', role: 'extra' },
        { type: 'history', historyId: 'hist-live-ok', role: 'extra' },
      ],
    })

    const res = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/cleanup-refs`, { method: 'POST' }).then((r) => r.json())
    assert.equal(res.ok, true)
    assert.equal(res.projectsUpdated, 1)
    assert.ok(res.totalRemoved >= 6)
    const cleaned = res.project
    assert.deepEqual(cleaned.characterIds, [liveRole.id])
    assert.equal(cleaned.refs.some((r) => r.type === 'role'), false)
    assert.equal(cleaned.refs.some((r) => r.type === 'library' && r.id === 'scene-missing'), false)
    assert.equal(cleaned.refs.some((r) => r.type === 'library' && r.id === liveScene.id), true)
    assert.equal(cleaned.refs.some((r) => r.type === 'upload' && r.tmpId === 'ref-missing-upload'), false)
    assert.equal(cleaned.refs.some((r) => r.type === 'upload' && r.tmpId === liveUpload.id), true)
    assert.equal(cleaned.outfitRef, null)
    const cleanedShot = cleaned.shots[0]
    assert.equal(cleanedShot.refs.length, 1)
    assert.equal(cleanedShot.refs.some((r) => r.type === 'history' && r.historyId === 'hist-missing'), false)
    assert.equal(cleanedShot.refs.some((r) => r.type === 'history' && r.historyId === 'hist-live-ok'), true)
    assert.equal(cleanedShot.outfitRef, null)
    assert.equal(cleanedShot.historyId, '')
    assert.equal(cleanedShot.finalHistoryId, '')
    assert.deepEqual(cleanedShot.candidateHistoryIds, ['hist-live-ok'])
    assert.equal(cleanedShot.status, 'planned')
    assert.ok(findHistory('hist-live-ok'))
  })
})
