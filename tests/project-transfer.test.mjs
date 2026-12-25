import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { importBackupZip, parseBackupZip } from '../lib/backup.js'
import { createHandler } from '../lib/http.js'
import { appendHistory, findHistory, outputAbs } from '../lib/history.js'
import { getEntry, saveEntry } from '../lib/library.js'
import { outputsRoot } from '../lib/paths.js'
import { listProjectTemplates } from '../lib/project-templates.js'
import { addShots, createProject, updateShot } from '../lib/projects.js'
import { saveTempRef, tempRefFile } from '../lib/refs.js'
import { addRoleRef, createRole, getRole, updateRole } from '../lib/roles.js'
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

test('project templates: built-ins, save from project, apply, delete, and backup round-trip', async () => {
  await withServer(async ({ base }) => {
    const initial = await fetch(`${base}/api/image-workbench/project-templates`).then((r) => r.json())
    assert.equal(initial.items.length >= 7, true)
    assert.ok(initial.items.every((t) => t.builtIn === true && t.shots.length > 0))
    assert.ok(initial.items.some((t) => t.name.includes('海报')))
    assert.ok(initial.items.some((t) => t.name.includes('人物设定')))
    assert.ok(initial.items.some((t) => t.name.includes('场景多角度')))
    const builtIn = initial.items[0]

    const exportedRes = await fetch(`${base}/api/image-workbench/project-templates/${encodeURIComponent(builtIn.id)}/export`)
    assert.equal(exportedRes.status, 200)
    const exportedPayload = await exportedRes.json()
    assert.equal(exportedPayload.format, 'dsh-image-workbench-project-template')
    assert.equal(exportedPayload.template.name, builtIn.name)
    const importedRes = await fetch(`${base}/api/image-workbench/project-templates/import`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(exportedPayload),
    }).then((r) => r.json())
    assert.equal(importedRes.ok, true)
    assert.match(importedRes.template.name, /（导入）/)
    assert.equal(importedRes.template.builtIn, false)
    assert.ok(importedRes.items.some((t) => t.id === importedRes.template.id))

    const project = createProject({
      name: '模板源项目', type: 'character', styleKeywords: '电影感、自然光', palette: '暖色',
      lighting: '柔和侧光', camera: '85mm', composition: '居中', avoid: '不要文字',
    })
    addShots(project.id, [
      { title: '镜头一', prompt: '正面头像', mode: 'free', aspect: '3:4', resolution: '1K', style: 'photo' },
      { title: '镜头二', prompt: '街角行走', mode: 'character', aspect: '3:4', resolution: '2K', style: 'film' },
    ])

    const savedRes = await fetch(`${base}/api/image-workbench/project-templates`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId: project.id, name: '我的角色模板', description: '两镜头角色套图' }),
    })
    assert.equal(savedRes.status, 200)
    const saved = await savedRes.json()
    assert.equal(saved.template.name, '我的角色模板')
    assert.equal(saved.template.builtIn, false)
    assert.equal(saved.template.type, 'character')
    assert.equal(saved.template.shots.length, 2)
    assert.equal(saved.template.shots[0].prompt, '正面头像')
    assert.equal(Object.hasOwn(saved.template.shots[0], 'id'), false)
    assert.equal(Object.hasOwn(saved.template, 'refs'), false)
    assert.ok(saved.items.some((t) => t.id === saved.template.id && t.name === '我的角色模板'))

    const renamed = await fetch(`${base}/api/image-workbench/project-templates/${encodeURIComponent(saved.template.id)}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '改名角色模板' }),
    }).then((r) => r.json())
    assert.equal(renamed.template.name, '改名角色模板')

    const builtInDelete = await fetch(`${base}/api/image-workbench/project-templates/${encodeURIComponent(builtIn.id)}`, { method: 'DELETE' })
    assert.equal(builtInDelete.status, 409)

    const applied = await fetch(`${base}/api/image-workbench/project-templates/${encodeURIComponent(saved.template.id)}/apply`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '从模板创建' }),
    }).then((r) => r.json())
    assert.equal(applied.ok, true)
    assert.equal(applied.project.name, '从模板创建')
    assert.equal(applied.project.shots.length, 2)
    assert.equal(applied.project.styleKeywords, '电影感、自然光')
    assert.ok(applied.project.shots.every((s) => s.status === 'planned' && s.id.startsWith('shot-')))

    const backupRes = await fetch(`${base}/api/image-workbench/backup/export`)
    assert.equal(backupRes.status, 200)
    const backupBuf = Buffer.from(await backupRes.arrayBuffer())
    const files = parseBackupZip(backupBuf)
    const manifest = JSON.parse(files.get('manifest.json').toString('utf8'))
    assert.equal(manifest.includes.includes('project-templates'), true)
    assert.ok(files.has('project-templates.json'))
    const backupImported = importBackupZip(backupBuf)
    assert.equal(backupImported.projectTemplatesImported >= 2, true)
    assert.ok(listProjectTemplates().some((t) => !t.builtIn && t.name.includes('（导入）')))

    const deleted = await fetch(`${base}/api/image-workbench/project-templates/${encodeURIComponent(saved.template.id)}`, { method: 'DELETE' }).then((r) => r.json())
    assert.equal(deleted.ok, true)
    assert.equal(deleted.items.some((t) => t.id === saved.template.id), false)
  })
})

test('single project export and import remaps assets, roles, uploads, history and finals', async () => {
  await withServer(async ({ base }) => {
    const role = createRole({ name: '项目主角', appearance: '银发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl: PNG_DATA_URL, primary: true })
    const extraRole = createRole({ name: '镜头角色', appearance: '黑发少年' })
    addRoleRef(extraRole.id, { label: '头像', refRole: '头像', dataUrl: PNG_DATA_URL, primary: true })
    const sceneEntry = saveEntry({ category: 'scenes', name: '街景素材', images: [{ dataUrl: PNG_DATA_URL }] })
    const outfitEntry = saveEntry({ category: 'outfits', name: '主角服装', images: [{ dataUrl: PNG_DATA_URL }] })
    updateRole(role.id, { defaultOutfitId: outfitEntry.id })
    const roleFull = getRole(role.id)
    const roleRefId = roleFull.refs[0].id
    const upload = saveTempRef({ name: 'pose.png', dataUrl: PNG_DATA_URL })

    mkdirSync(path.join(outputsRoot(), '2026-12'), { recursive: true })
    writeFileSync(path.join(outputsRoot(), '2026-12', 'final.png'), PNG_1X1)
    writeFileSync(path.join(outputsRoot(), '2026-12', 'ref.png'), PNG_1X1)
    appendHistory({ id: 'hist-src-final', status: 'done', prompt: '定稿画面', files: ['2026-12/final.png'] })
    appendHistory({ id: 'hist-src-ref', status: 'done', prompt: '参考画面', files: ['2026-12/ref.png'] })

    const project = createProject({
      name: '迁移项目', type: 'character', brief: '单项目导出测试', styleKeywords: '电影感',
      refs: [
        { type: 'library', category: sceneEntry.category, id: sceneEntry.id, file: sceneEntry.cover, role: 'scene', label: sceneEntry.name },
        { type: 'upload', tmpId: upload.id, role: 'pose', label: upload.name },
      ],
      characterIds: [role.id],
      outfitMode: 'reference',
      outfitRef: { type: 'library', category: outfitEntry.category, id: outfitEntry.id, file: outfitEntry.cover, role: 'outfit', label: outfitEntry.name },
    })
    const shot = addShots(project.id, [{
      title: '镜头一', prompt: '角色站在雨夜街角', mode: 'free', aspect: '16:9', resolution: '1K', style: 'film',
      roleIds: [role.id, extraRole.id],
      outfitMode: 'reference',
      outfitRef: { type: 'library', category: outfitEntry.category, id: outfitEntry.id, file: outfitEntry.cover, role: 'outfit', label: outfitEntry.name },
      refs: [
        { type: 'library', category: sceneEntry.category, id: sceneEntry.id, file: sceneEntry.cover, role: 'scene', label: sceneEntry.name },
        { type: 'role', roleId: role.id, refId: roleRefId, role: 'character', roleMain: true, name: '项目主角' },
        { type: 'upload', tmpId: upload.id, role: 'pose', label: upload.name },
        { type: 'history', historyId: 'hist-src-ref', index: 0, role: 'extra', label: '参考画面' },
      ],
    }]).shots[0]
    updateShot(project.id, shot.id, {
      historyId: 'hist-src-final', candidateHistoryIds: ['hist-src-final'], finalHistoryId: 'hist-src-final',
    })

    const preview = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/export/preview`).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.equal(preview.missing.length, 0)
    assert.equal(preview.counts.libraryAssets, 2)
    assert.equal(preview.counts.uploads, 1)
    assert.equal(preview.counts.roles, 2)
    assert.equal(preview.counts.histories, 2)
    assert.equal(preview.counts.finals, 1)

    const exportRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/export`)
    assert.equal(exportRes.status, 200)
    assert.match(exportRes.headers.get('content-type') || '', /application\/zip/)
    assert.match(exportRes.headers.get('content-disposition') || '', /\.iwb-project\.zip/)
    const zipBuf = Buffer.from(await exportRes.arrayBuffer())
    const zipFiles = parseBackupZip(zipBuf)
    assert.equal(JSON.parse(zipFiles.get('manifest.json').toString('utf8')).format, 'dsh-image-workbench-project')
    assert.ok(zipFiles.has('project.json'))
    assert.ok(zipFiles.has('history.jsonl'))
    assert.ok([...zipFiles.keys()].some((n) => n.startsWith('library/scenes/')))
    assert.ok([...zipFiles.keys()].some((n) => n.startsWith('library/outfits/')))
    assert.ok([...zipFiles.keys()].some((n) => n.startsWith(`roles/${role.id}/`)))
    assert.ok([...zipFiles.keys()].some((n) => n.startsWith(`roles/${extraRole.id}/`)))
    assert.ok([...zipFiles.keys()].some((n) => n.startsWith('refs/uploads/')))
    assert.ok(zipFiles.has('outputs/2026-12/final.png'))
    assert.ok(zipFiles.has('outputs/2026-12/ref.png'))
    assert.equal(zipFiles.has('config.sanitized.json'), false)

    const lightRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/export?assets=0&roles=0&finals=0`)
    const lightFiles = parseBackupZip(Buffer.from(await lightRes.arrayBuffer()))
    assert.deepEqual([...lightFiles.keys()].sort(), ['manifest.json', 'project.json'])

    rmSync(path.join(outputsRoot(), '2026-12'), { recursive: true, force: true })
    const importRes = await fetch(`${base}/api/image-workbench/projects/import`, {
      method: 'POST', headers: { 'content-type': 'application/zip' }, body: zipBuf,
    }).then((r) => r.json())
    assert.equal(importRes.ok, true)
    assert.ok(importRes.project.id !== project.id)
    assert.match(importRes.project.name, /（导入）/)
    assert.equal(importRes.libraryImported, 2)
    assert.equal(importRes.rolesImported, 2)
    assert.equal(importRes.uploadsImported, 1)
    assert.equal(importRes.historiesImported, 2)
    assert.equal(importRes.outputsImported, 2)

    const imported = importRes.project
    const mappedRoleId = imported.characterIds[0]
    assert.ok(mappedRoleId && mappedRoleId !== role.id)
    const importedRole = getRole(mappedRoleId)
    assert.ok(importedRole)
    const mappedScene = imported.refs.find((r) => r.type === 'library' && r.category === 'scenes')
    assert.ok(mappedScene && mappedScene.id !== sceneEntry.id)
    assert.ok(getEntry('scenes', mappedScene.id))
    const mappedUpload = imported.refs.find((r) => r.type === 'upload')
    assert.ok(mappedUpload && mappedUpload.tmpId !== upload.id)
    assert.ok(tempRefFile(mappedUpload.tmpId))
    const mappedOutfit = imported.outfitRef
    assert.ok(mappedOutfit && mappedOutfit.id !== outfitEntry.id)
    assert.ok(getEntry('outfits', mappedOutfit.id))
    assert.equal(importedRole.defaultOutfitId, mappedOutfit.id)

    const importedShot = imported.shots[0]
    assert.equal(importedShot.roleIds.length, 2)
    assert.equal(importedShot.roleIds[0], mappedRoleId)
    const mappedExtraRoleId = importedShot.roleIds[1]
    assert.ok(mappedExtraRoleId && mappedExtraRoleId !== extraRole.id)
    assert.ok(getRole(mappedExtraRoleId))
    assert.ok(importedShot.historyId && importedShot.historyId !== 'hist-src-final')
    assert.equal(importedShot.finalHistoryId, importedShot.historyId)
    assert.ok(importedShot.candidateHistoryIds.includes(importedShot.historyId))
    const importedFinal = findHistory(importedShot.finalHistoryId)
    assert.ok(importedFinal)
    assert.ok(existsSync(outputAbs(importedFinal.files[0])))
    const mappedHistoryRef = importedShot.refs.find((r) => r.type === 'history')
    assert.ok(mappedHistoryRef && mappedHistoryRef.historyId !== 'hist-src-ref')
    assert.ok(findHistory(mappedHistoryRef.historyId))
    const mappedRoleRef = importedShot.refs.find((r) => r.type === 'role')
    assert.ok(mappedRoleRef)
    assert.equal(mappedRoleRef.roleId, mappedRoleId)
    assert.equal(mappedRoleRef.refId, roleRefId)
    assert.equal(importRes.removedRefs, 0)
    assert.equal(importRes.warnings.length, 0)
  })
})

test('project export reports missing refs and import removes them with warnings', async () => {
  await withServer(async ({ base }) => {
    const project = createProject({
      name: '失效引用项目',
      refs: [
        { type: 'library', category: 'scenes', id: 'missing-scene', file: 'missing.png', role: 'scene' },
        { type: 'upload', tmpId: 'ref-missing-upload', role: 'pose' },
      ],
    })
    addShots(project.id, [{
      title: '失效镜头', prompt: '街角',
      refs: [{ type: 'library', category: 'props', id: 'missing-prop', file: 'x.png', role: 'prop' }],
    }])

    const preview = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/export/preview`).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.equal(preview.missing.length, 3)

    const zipBuf = Buffer.from(await (await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/export`)).arrayBuffer())
    const result = await fetch(`${base}/api/image-workbench/projects/import`, {
      method: 'POST', headers: { 'content-type': 'application/zip' }, body: zipBuf,
    }).then((r) => r.json())
    assert.equal(result.ok, true)
    assert.equal(result.removedRefs, 3)
    assert.ok(result.warnings.some((w) => w.includes('失效')))
    assert.equal(result.project.refs.length, 0)
    assert.equal(result.project.shots[0].refs.length, 0)
  })
})
