import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { abortAllJobs, getJob } from '../lib/engine.js'
import { createHandler } from '../lib/http.js'
import { saveEntry } from '../lib/library.js'
import { effectiveRoleIds, previewProjectBatch } from '../lib/project-batch.js'
import { addShots, createProject, getProject, updateShot } from '../lib/projects.js'
import { addRoleRef, createRole } from '../lib/roles.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withServer(fn) {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl, { defaults: { responseFormat: 'b64_json' } })
  const handler = createHandler({})
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base, mock })
  } finally {
    try { abortAllJobs() } catch { /* ignore */ }
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    await mock.close()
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

function matrixUrl(base, projectId, action) {
  return `${base}/api/image-workbench/projects/${encodeURIComponent(projectId)}/matrix/${action}`
}

function makeAsset(category, name) {
  return saveEntry({ category, name, images: [{ dataUrl: PNG_DATA_URL }] })
}

test('matrix preview/apply builds 5 outfits × 6 scenes = 30 character shots without model calls', async () => {
  await withServer(async ({ base, mock }) => {
    const castRole = createRole({ name: '项目默认角色', appearance: '黑发' })
    const role = createRole({ name: '林晚一', appearance: '银发少女' })
    const project = createProject({ name: '矩阵测试项目', characterIds: [castRole.id] })
    const outfits = Array.from({ length: 5 }, (_, i) => makeAsset('outfits', '服装' + (i + 1)))
    const scenes = Array.from({ length: 6 }, (_, i) => makeAsset('scenes', '场景' + (i + 1)))

    const preview = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: '午后的校园写真',
      roles: [role.id],
      outfits: { mode: 'library', ids: outfits.map((e) => e.id) },
      scenes: { mode: 'library', ids: scenes.map((e) => e.id) },
      poses: { mode: 'none' },
      combo: 'cartesian',
    })
    assert.equal(preview.status, 200, JSON.stringify(preview.body))
    assert.equal(preview.body.ok, true)
    assert.equal(preview.body.total, 30)
    assert.equal(preview.body.applied, 30)
    assert.equal(preview.body.truncated, false)
    assert.equal(preview.body.room, 120)
    assert.equal(preview.body.maxNew, 60)
    assert.equal(preview.body.items.length, 30)
    const first = preview.body.items[0]
    assert.equal(first.title, '林晚一 · 服装1 · 场景1')
    assert.equal(first.axis, '林晚一 · 服装1 · 场景1')
    assert.equal(first.description, '午后的校园写真')
    assert.equal(first.prompt, '午后的校园写真')
    assert.equal(first.mode, 'character')
    assert.equal(first.requirement, '')
    assert.deepEqual(first.roleIds, [role.id])
    assert.equal(first.outfitMode, 'reference')
    assert.equal(first.outfitRef.category, 'outfits')
    assert.equal(first.outfitRef.id, outfits[0].id)
    assert.equal(first.outfitRef.role, 'outfit')
    assert.equal(first.refs.length, 1)
    assert.equal(first.refs[0].role, 'scene')
    assert.equal(first.refs[0].id, scenes[0].id)
    assert.equal(preview.body.items[1].title, '林晚一 · 服装1 · 场景2')
    assert.equal(preview.body.items[7].title, '林晚一 · 服装2 · 场景2')

    const applied = await requestJson('POST', matrixUrl(base, project.id, 'apply'), { items: preview.body.items })
    assert.equal(applied.status, 200, JSON.stringify(applied.body))
    assert.equal(applied.body.ok, true)
    assert.match(applied.body.batchId, /^mtx-/)
    assert.equal(applied.body.shots.length, 30)
    const saved = getProject(project.id)
    assert.equal(saved.shots.length, 30)
    assert.equal(new Set(saved.shots.map((s) => s.batchId)).size, 1)
    assert.equal(saved.shots[0].batchId, applied.body.batchId)
    assert.equal(saved.shots[0].axis, '林晚一 · 服装1 · 场景1')
    assert.equal(saved.shots[0].status, 'planned')
    assert.deepEqual(saved.shots[0].roleIds, [role.id])
    assert.equal(saved.shots[0].outfitMode, 'reference')
    assert.equal(saved.shots[0].outfitRef.id, outfits[0].id)
    assert.equal(saved.shots[0].refs[0].id, scenes[0].id)
    assert.equal(mock.requests.length, 0, '矩阵铺镜头不应调用生图模型')
  })
})

test('matrix zip/sample combinations, text axes and duplicate warnings', async () => {
  await withServer(async ({ base }) => {
    const roleA = createRole({ name: '角色甲', appearance: '黑发' })
    const roleB = createRole({ name: '角色乙', appearance: '棕发' })
    const project = createProject({ name: '组合测试' })

    const zip = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: '青春写真',
      roles: [roleA.id, roleB.id],
      outfits: { mode: 'text', texts: ['白衬衫', '黑裙'] },
      scenes: { mode: 'text', texts: ['教室', '天台', '海边'] },
      poses: { mode: 'none' },
      combo: 'zip',
    })
    assert.equal(zip.status, 200, JSON.stringify(zip.body))
    assert.equal(zip.body.total, 3)
    assert.equal(zip.body.applied, 3)
    assert.deepEqual(zip.body.items.map((x) => x.title), [
      '角色甲 · 白衬衫 · 教室',
      '角色乙 · 黑裙 · 天台',
      '角色甲 · 白衬衫 · 海边',
    ])
    assert.equal(zip.body.items[1].outfitMode, 'text')
    assert.equal(zip.body.items[1].outfit, '黑裙')
    assert.equal(zip.body.items[1].prompt, '青春写真。场景：天台')

    const sample = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: '青春写真',
      roles: [roleA.id, roleB.id],
      outfits: { mode: 'text', texts: ['白衬衫', '黑裙'] },
      scenes: { mode: 'text', texts: ['教室', '天台', '海边'] },
      poses: { mode: 'text', texts: ['回眸'] },
      combo: 'sample',
      sample: 5,
    })
    assert.equal(sample.status, 200, JSON.stringify(sample.body))
    assert.equal(sample.body.total, 5)
    assert.equal(sample.body.applied, 5)
    assert.equal(sample.body.items.length, 5)
    assert.equal(new Set(sample.body.items.map((x) => x.title + '|' + x.prompt)).size, 5)
    assert.ok(sample.body.items.every((x) => [roleA.id, roleB.id].includes(x.roleIds[0])))
    assert.ok(sample.body.items.every((x) => x.prompt.startsWith('青春写真。场景：') && x.prompt.endsWith('。姿势：回眸')))

    const duplicate = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: '写真',
      roles: [roleA.id, roleA.id],
      outfits: { mode: 'text', texts: ['白衬衫', '白衬衫'] },
    })
    assert.equal(duplicate.status, 200, JSON.stringify(duplicate.body))
    assert.ok(duplicate.body.warnings.includes('已忽略重复项'))
    assert.equal(duplicate.body.total, 1)
    assert.equal(duplicate.body.items[0].title, '角色甲 · 白衬衫')
  })
})

test('matrix maps library scene/pose refs, text outfit, and default title fallback', async () => {
  await withServer(async ({ base }) => {
    const role = createRole({ name: '主角', appearance: '黑发' })
    const project = createProject({ name: '映射测试' })
    const scene = makeAsset('scenes', '图书馆')
    const pose = makeAsset('poses', '侧身回眸')

    const mapped = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: '安静的午后',
      roles: [role.id],
      outfits: { mode: 'text', texts: ['红色毛衣'] },
      scenes: { mode: 'library', ids: [scene.id] },
      poses: { mode: 'library', ids: [pose.id] },
    })
    assert.equal(mapped.status, 200, JSON.stringify(mapped.body))
    assert.equal(mapped.body.total, 1)
    const item = mapped.body.items[0]
    assert.equal(item.title, '主角 · 红色毛衣 · 图书馆 · 侧身回眸')
    assert.equal(item.prompt, '安静的午后')
    assert.equal(item.outfitMode, 'text')
    assert.equal(item.outfit, '红色毛衣')
    assert.equal(item.refs.length, 2)
    assert.equal(item.refs[0].role, 'scene')
    assert.equal(item.refs[0].category, 'scenes')
    assert.equal(item.refs[0].id, scene.id)
    assert.equal(item.refs[1].role, 'pose')
    assert.equal(item.refs[1].category, 'poses')
    assert.equal(item.refs[1].id, pose.id)

    const fallback = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: '午后的校园写真',
    })
    assert.equal(fallback.status, 200, JSON.stringify(fallback.body))
    assert.equal(fallback.body.total, 1)
    const plain = fallback.body.items[0]
    assert.equal(plain.title, '角色写真')
    assert.equal(plain.prompt, '午后的校园写真')
    assert.deepEqual(plain.roleIds, [])
    assert.equal(plain.outfitMode, 'inherit')
    assert.equal(plain.outfitRef, null)
    assert.equal(plain.refs.length, 0)
  })
})

test('matrix enforces 60-item cap, project room limits and apply capacity errors', async () => {
  await withServer(async ({ base }) => {
    const outfits = Array.from({ length: 5 }, (_, i) => '服装文字' + (i + 1))
    const scenes = Array.from({ length: 6 }, (_, i) => '场景文字' + (i + 1))
    const poses = Array.from({ length: 3 }, (_, i) => '姿势文字' + (i + 1))

    const full = createProject({ name: '容量充足项目' })
    const capped = await requestJson('POST', matrixUrl(base, full.id, 'preview'), {
      basePrompt: '写真',
      outfits: { mode: 'text', texts: outfits },
      scenes: { mode: 'text', texts: scenes },
      poses: { mode: 'text', texts: poses },
    })
    assert.equal(capped.status, 200, JSON.stringify(capped.body))
    assert.equal(capped.body.total, 90)
    assert.equal(capped.body.applied, 60)
    assert.equal(capped.body.truncated, true)
    assert.ok(capped.body.warnings.includes('超过单次上限 60，仅保留前 60 个'))
    assert.equal(capped.body.items.length, 60)

    const tooMany = Array.from({ length: 61 }, (_, i) => ({ title: '镜头' + i, prompt: '测试', mode: 'character' }))
    const tooManyRes = await requestJson('POST', matrixUrl(base, full.id, 'apply'), { items: tooMany })
    assert.equal(tooManyRes.status, 400)
    assert.match(tooManyRes.body.error, /单次最多铺设 60 个镜头/)

    const applied = await requestJson('POST', matrixUrl(base, full.id, 'apply'), { items: capped.body.items })
    assert.equal(applied.status, 200, JSON.stringify(applied.body))
    assert.equal(applied.body.shots.length, 60)

    const crowded = createProject({ name: '只剩十位项目' })
    addShots(crowded.id, Array.from({ length: 110 }, (_, i) => ({ title: '已有镜头' + i, prompt: '测试' })))
    const roomLimited = await requestJson('POST', matrixUrl(base, crowded.id, 'preview'), {
      basePrompt: '写真',
      outfits: { mode: 'text', texts: outfits },
      scenes: { mode: 'text', texts: scenes },
    })
    assert.equal(roomLimited.status, 200, JSON.stringify(roomLimited.body))
    assert.equal(roomLimited.body.room, 10)
    assert.equal(roomLimited.body.maxNew, 10)
    assert.equal(roomLimited.body.applied, 10)
    assert.equal(roomLimited.body.truncated, true)
    assert.ok(roomLimited.body.warnings.includes('项目仅剩余 10 个镜头位'))

    const overCapacity = await requestJson('POST', matrixUrl(base, crowded.id, 'apply'), {
      items: Array.from({ length: 11 }, (_, i) => ({ title: '超限' + i, prompt: '测试', mode: 'character' })),
    })
    assert.equal(overCapacity.status, 409)
    assert.equal(overCapacity.body.error, '项目镜头容量不足：还可添加 10 个，本次尝试添加 11 个')
  })
})

test('matrix validates empty input, missing project, roles and library refs', async () => {
  await withServer(async ({ base }) => {
    const project = createProject({ name: '校验项目' })
    const empty = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {})
    assert.equal(empty.status, 400)
    assert.match(empty.body.error, /请填写基础描述或至少选择一项角色 \/ 服装 \/ 场景 \/ 姿势/)

    const missingProject = await requestJson('POST', matrixUrl(base, 'missing', 'preview'), { basePrompt: 'x' })
    assert.equal(missingProject.status, 404)
    assert.match(missingProject.body.error, /项目不存在/)

    const badRole = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: 'x', roles: ['no-such-role'],
    })
    assert.equal(badRole.status, 400)
    assert.equal(badRole.body.error, '角色不存在：no-such-role')

    const badOutfit = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: 'x', outfits: { mode: 'library', ids: ['no-such-outfit'] },
    })
    assert.equal(badOutfit.status, 404)
    assert.equal(badOutfit.body.error, '参考素材不存在：no-such-outfit')

    const badScene = await requestJson('POST', matrixUrl(base, project.id, 'preview'), {
      basePrompt: 'x', scenes: { mode: 'library', ids: ['no-such-scene'] },
    })
    assert.equal(badScene.status, 404)
    assert.equal(badScene.body.error, '参考素材不存在：no-such-scene')

    const noItems = await requestJson('POST', matrixUrl(base, project.id, 'apply'), {})
    assert.equal(noItems.status, 400)
    const emptyItems = await requestJson('POST', matrixUrl(base, project.id, 'apply'), { items: [] })
    assert.equal(emptyItems.status, 400)

    const applyBadRole = await requestJson('POST', matrixUrl(base, project.id, 'apply'), {
      items: [{ title: 't', prompt: 'p', mode: 'character', roleIds: ['missing-role'] }],
    })
    assert.equal(applyBadRole.status, 400)
    assert.equal(applyBadRole.body.error, '角色不存在：missing-role')

    const applyBadRef = await requestJson('POST', matrixUrl(base, project.id, 'apply'), {
      items: [{ title: 't', prompt: 'p', mode: 'character', refs: [{ type: 'library', role: 'scene', category: 'scenes', id: 'missing-scene' }] }],
    })
    assert.equal(applyBadRef.status, 404)
    assert.equal(applyBadRef.body.error, '参考素材不存在：missing-scene')

    const applyBadOutfitRef = await requestJson('POST', matrixUrl(base, project.id, 'apply'), {
      items: [{ title: 't', prompt: 'p', mode: 'character', outfitMode: 'reference', outfitRef: { type: 'library', role: 'outfit', category: 'outfits', id: 'missing-outfit' } }],
    })
    assert.equal(applyBadOutfitRef.status, 404)
    assert.equal(applyBadOutfitRef.body.error, '参考素材不存在：missing-outfit')

    const applyMissingProject = await requestJson('POST', matrixUrl(base, 'missing', 'apply'), {
      items: [{ title: 't', prompt: 'p' }],
    })
    assert.equal(applyMissingProject.status, 404)
  })
})

test('character batch generation uses effective roles and falls back to own role refs only without configured roles', async () => {
  await withServer(async () => {
    const roleA = createRole({ name: '角色A', appearance: '黑发' })
    const roleB = createRole({ name: '角色B', appearance: '棕发' })
    const roleC = createRole({ name: '角色C', appearance: '金发' })
    const roleD = createRole({ name: '角色D', appearance: '红发' })
    for (const role of [roleA, roleB, roleC, roleD]) {
      addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl: PNG_DATA_URL, primary: true })
    }
    const project = createProject({ name: '角色规则项目', characterIds: [roleA.id, roleB.id] })
    const created = addShots(project.id, [
      { title: '指定角色', prompt: '测试', mode: 'character', roleIds: [roleC.id] },
      { title: '继承阵容', prompt: '测试', mode: 'character', roleIds: [] },
    ])
    const specified = previewProjectBatch(project.id, [created.shots[0].id])
    assert.equal(specified.items[0].ok, true, specified.items[0].error)
    assert.deepEqual(specified.successful[0].body.refs.filter((r) => r.type === 'role').map((r) => r.roleId), [roleC.id])
    assert.equal(specified.successful[0].body.refs.find((r) => r.type === 'role').roleMain, true)

    const inherited = previewProjectBatch(project.id, [created.shots[1].id])
    assert.equal(inherited.items[0].ok, true, inherited.items[0].error)
    assert.deepEqual(inherited.successful[0].body.refs.filter((r) => r.type === 'role').map((r) => r.roleId), [roleA.id, roleB.id])

    const emptyProject = createProject({ name: '无阵容项目' })
    const fallbackShot = addShots(emptyProject.id, [{
      title: '自带角色', prompt: '测试', mode: 'character', roleIds: [],
      refs: [{ type: 'role', roleId: roleD.id, role: 'character', roleMain: true, label: roleD.name }],
    }]).shots[0]
    const fallback = previewProjectBatch(emptyProject.id, [fallbackShot.id])
    assert.equal(fallback.items[0].ok, true, fallback.items[0].error)
    assert.deepEqual(fallback.successful[0].body.refs.filter((r) => r.type === 'role').map((r) => r.roleId), [roleD.id])

    assert.deepEqual(effectiveRoleIds({ characterIds: [roleA.id, roleB.id] }, { roleIds: [roleC.id, roleC.id, roleD.id, roleA.id] }), [roleC.id, roleD.id, roleA.id])
    assert.deepEqual(effectiveRoleIds({ characterIds: [] }, {}), [])
  })
})

test('shot model persists roleIds, batchId, axis and merges intendedDiffs safely', async () => {
  await withServer(async () => {
    const project = createProject({ name: '字段测试' })
    const shot = addShots(project.id, [{
      title: '镜头', prompt: '测试',
      roleIds: ['role-1', 'role-1', 'role-2', 'role-3', 'role-4'],
      batchId: 'mtx-abc-1234', axis: '轴标签',
      intendedDiffs: { roles: 'sig-roles', outfit: 'sig-outfit', unknown: 'ignored' },
    }]).shots[0]
    assert.deepEqual(shot.roleIds, ['role-1', 'role-2', 'role-3'])
    assert.equal(shot.batchId, 'mtx-abc-1234')
    assert.equal(shot.axis, '轴标签')
    assert.deepEqual(shot.intendedDiffs, { roles: 'sig-roles', outfit: 'sig-outfit' })

    const merged = updateShot(project.id, shot.id, { intendedDiffs: { roles: '', refs: 'sig-refs' } }).shot
    assert.deepEqual(merged.intendedDiffs, { outfit: 'sig-outfit', refs: 'sig-refs' })
    assert.throws(
      () => updateShot(project.id, shot.id, { intendedDiffs: { roles: 'x'.repeat(2001), outfit: 'y'.repeat(2001) } }),
      (e) => e.status === 400 && /有意变化标记过大/.test(e.message),
    )
    const cleared = updateShot(project.id, shot.id, { roleIds: [], batchId: '', axis: '' }).shot
    assert.deepEqual(cleared.roleIds, [])
    assert.equal(cleared.batchId, '')
    assert.equal(cleared.axis, '')
  })
})

test('batch preview rejects more than 40 successful shots before confirmation', async () => {
  await withServer(async ({ base }) => {
    const project = createProject({ name: '批量上限项目' })
    const shots = addShots(project.id, Array.from({ length: 41 }, (_, i) => ({
      title: '镜头' + (i + 1), prompt: '测试' + (i + 1), mode: 'free',
    }))).shots
    const preview = await requestJson('POST', `${base}/api/image-workbench/projects/${encodeURIComponent(project.id)}/batch-generate/preview`, {
      shotIds: shots.map((s) => s.id), sessionId: 's-batch-limit',
    })
    assert.equal(preview.status, 400)
    assert.match(preview.body.error, /单次批量任务最多 40 项/)
  })
})

test('character mode generation does not persist role refs back into shot.refs', async () => {
  await withServer(async ({ base }) => {
    const role = createRole({ name: '回写角色', appearance: '银发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl: PNG_DATA_URL, primary: true })
    const scene = makeAsset('scenes', '教室场景')
    const project = createProject({ name: '回写项目', characterIds: [role.id] })
    const shot = addShots(project.id, [{
      title: '角色镜头', prompt: '测试回写', mode: 'character', roleIds: [role.id],
    }]).shots[0]

    const preview = await requestJson('POST', `${base}/api/image-workbench/workbench/generate/preview`, {
      mode: 'character',
      prompt: '测试回写',
      aspect: '1:1',
      resolution: '1K',
      count: 1,
      sessionId: 's-matrix-role',
      projectId: project.id,
      shotId: shot.id,
      refs: [
        { type: 'role', roleId: role.id, role: 'character', roleMain: true, label: role.name },
        { type: 'library', category: 'scenes', id: scene.id, file: scene.cover, role: 'scene', label: scene.name },
      ],
    })
    assert.equal(preview.status, 200, JSON.stringify(preview.body))
    const generated = await requestJson('POST', `${base}/api/image-workbench/workbench/generate`, {
      confirmToken: preview.body.confirmToken,
      sessionId: 's-matrix-role',
    })
    assert.equal(generated.status, 200, JSON.stringify(generated.body))
    const job = await waitForJob(getJob, generated.body.jobId)
    assert.equal(job.status, 'done')
    const savedShot = getProject(project.id).shots.find((s) => s.id === shot.id)
    assert.equal(savedShot.refs.some((r) => r.type === 'role'), false)
    assert.equal(savedShot.refs.some((r) => r.type === 'library' && r.id === scene.id), true)
    assert.deepEqual(savedShot.roleIds, [role.id])
  })
})
