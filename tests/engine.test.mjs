import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { composePreview, generationSnapshot, getJob, planGeneration, startJob, runToolGeneration, cancelJob, abortAllJobs } from '../lib/engine.js'
import { appendHistory, readHistory } from '../lib/history.js'
import { outputAbs } from '../lib/history.js'
import { saveTempRef } from '../lib/refs.js'
import { addRoleRef, createRole, getRole } from '../lib/roles.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { addShots, createProject, getProject } from '../lib/projects.js'
import { previewProjectBatch } from '../lib/project-batch.js'

async function withMock(fn) {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    await fn({ dir, mock })
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
}

test('provider failures keep a history id for single-image preview retries', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ status: 400, body: { error: { message: '图片参数错误' } } }))
  try {
    configureMockProvider(mock.baseUrl)
    const id = startJob({ mode: 'free', prompt: '测试失败记录', aspect: '1:1', resolution: '1K', count: 1 })
    const job = await waitForJob(getJob, id)
    assert.equal(job.failed, 1)
    assert.ok(job.items[0].historyId)
    assert.equal(readHistory(10).find(r => r.id === job.items[0].historyId)?.status, 'failed')
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('role overrides replace hair/outfit/accessory per creation without changing role profile', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: '替换测试', appearance: '旧外观描述', face: '鹅蛋脸', hair: '银白长发', defaultOutfit: '黑色长外套', signature: '银色耳环' })
    let updated = addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    updated = addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    const [refA, refB] = updated.refs
    const refs = [
      { type: 'role', roleId: role.id, refId: refA.id, role: 'character', label: refA.label, name: role.name },
      { type: 'role', roleId: role.id, refId: refB.id, role: 'character', label: refB.label, name: role.name },
    ]
    const planA = planGeneration({
      mode: 'character', prompt: '在雨中街道行走', refs,
      roleOverrides: [{ roleId: role.id, mode: 'replace', hair: '黑色短发', outfit: '白色连衣裙', accessory: '无配饰', refIds: [refA.id] }],
    })
    assert.equal(planA.refs.length, 1)
    assert.equal(planA.refs[0].refId, refA.id)
    assert.equal(planA.roleOverrides[0].roleName, '替换测试')
    assert.ok(planA.fullPrompt.includes('发型/发色改为：黑色短发'))
    assert.ok(planA.fullPrompt.includes('服装改为：白色连衣裙'))
    assert.ok(planA.fullPrompt.includes('配饰改为：无配饰'))
    assert.equal(planA.fullPrompt.includes('银白长发'), false)
    assert.equal(planA.fullPrompt.includes('黑色长外套'), false)
    assert.ok(planA.refs[0].description.includes('本次生成角色替换'))
    assert.ok(planA.requirement.includes('仅本次生效，不改角色档案'))

    const planB = planGeneration({
      mode: 'character', prompt: '在咖啡店', refs,
      roleOverrides: { [role.id]: { mode: 'replace', outfit: '蓝色牛仔外套', refIds: [refB.id] } },
    })
    assert.equal(planB.refs.length, 1)
    assert.equal(planB.refs[0].refId, refB.id)
    const implicit = { type: 'role', role: 'character', roleId: role.id }
    const selected = { mode: 'edit', prompt: '调整背景', refs: [implicit], roleOverrides: { [role.id]: { refIds: [refB.id] } } }
    assert.equal(composePreview(selected).refs[0].refId, refB.id)
    for (const build of [composePreview, planGeneration]) {
      assert.throws(() => build({ ...selected, refs: [refs[0]] }), /参考图已失效/)
      assert.throws(() => build({ ...selected, refs: [{ ...implicit, refIds: ['missing'] }] }), /参考图已失效/)
    }
    assert.ok(planB.fullPrompt.includes('服装改为：蓝色牛仔外套'))
    assert.notEqual(planA.fullPrompt, planB.fullPrompt)

    const current = getRole(role.id)
    assert.equal(current.hair, '银白长发')
    assert.equal(current.defaultOutfit, '黑色长外套')
    assert.equal(current.signature, '银色耳环')

    const outfitTmp = saveTempRef({ name: '新服装.png', dataUrl })
    const conflict = planGeneration({
      mode: 'wardrobe', prompt: '换上参考图里的服装',
      refs: [
        { type: 'role', roleId: role.id, refId: refA.id, role: 'character', label: refA.label, name: role.name },
        { type: 'upload', tmpId: outfitTmp.id, role: 'outfit', label: '新服装' },
      ],
      roleOverrides: [{ roleId: role.id, mode: 'replace', outfit: '白色连衣裙' }],
    })
    const conflictWarning = conflict.warnings.find((w) => w.code === 'role_outfit_override_conflict')
    assert.ok(conflictWarning)
    assert.match(conflictWarning.message, /两者可能冲突/)
    assert.match(conflictWarning.message, /二选一/)
    const noConflict = planGeneration({
      mode: 'wardrobe', prompt: '换上参考图里的服装',
      refs: [
        { type: 'role', roleId: role.id, refId: refA.id, role: 'character', label: refA.label, name: role.name },
        { type: 'upload', tmpId: outfitTmp.id, role: 'outfit', label: '新服装' },
      ],
      roleOverrides: [{ roleId: role.id, mode: 'replace', hair: '黑色短发' }],
    })
    assert.equal(noConflict.warnings.some((w) => w.code === 'role_outfit_override_conflict'), false)
  })
})

test('双角色替换在实时预览、确认、实际请求与历史重试中按所选图片编号保持一致', async () => {
  await withMock(async ({ mock }) => {
    const dataUrl = 'data:image/png;base64,' + PNG_1X1.toString('base64')
    const first = createRole({ name: '雨辰', hair: '长发' })
    const second = createRole({ name: '小雪', defaultOutfit: '灰外套' })
    addRoleRef(first.id, { label: '正面', dataUrl, primary: true })
    const updated = addRoleRef(first.id, { label: '侧面', dataUrl })
    const other = addRoleRef(second.id, { label: '正面', dataUrl })
    const body = {
      mode: 'character', prompt: '两人并肩走在湖边，' + '晚霞映在湖面。'.repeat(50),
      requirement: '保留人物姿势', promptMaxChars: 150,
      refs: [updated, other].flatMap((role) => role.refs.map((ref) => ({
        type: 'role', role: 'character', roleId: role.id, refId: ref.id, roleMain: role.id === first.id,
      }))),
      roleOverrides: {
        [first.id]: { hair: '黑色短发', refIds: [updated.refs[1].id] },
        [second.id]: { outfit: '红色风衣' },
      },
    }
    const live = composePreview(body)
    const plan = planGeneration(body)
    assert.equal(live.refCount, 2)
    assert.equal(live.refs[0].refId, updated.refs[1].id)
    assert.equal(live.fullPrompt, plan.fullPrompt)
    assert.equal(live.apiPrompt, plan.apiPrompt)
    assert.ok(live.apiPrompt.length <= 150)
    assert.match(live.apiPrompt, /图1主角「雨辰」：发型\/发色改为：黑色短发/)
    assert.match(live.apiPrompt, /图2配角「小雪」：服装改为：红色风衣/)
    const snapshot = generationSnapshot(plan, body)
    assert.equal(planGeneration(snapshot).apiPrompt, live.apiPrompt)
    assert.equal(mock.requests.length, 0)
    const job = await waitForJob(getJob, startJob(snapshot))
    assert.equal(job.status, 'done')
    assert.equal(mock.requests[0].body.prompt, live.apiPrompt)
    const record = readHistory(1)[0]
    const retry = planGeneration({ ...snapshot, refs: record.requestRefs, requirement: record.requirement, roleOverrides: record.roleOverrides })
    assert.equal(retry.fullPrompt, plan.fullPrompt)
    assert.equal(retry.apiPrompt, live.apiPrompt)
  })
})

test('startJob carries project and shot ids into job and history records', async () => {
  await withMock(async () => {
    const project = createProject({ name: '分镜关联项目' })
    const shot = addShots(project.id, [{ title: '镜头 A', prompt: '一只猫', mode: 'free' }]).shots[0]
    const jobId = startJob({ mode: 'free', prompt: '一只猫', projectId: project.id, shotId: shot.id, aspect: '1:1', resolution: '1K', count: 1 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.projectId, project.id)
    assert.equal(job.shotId, shot.id)
    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.projectId, project.id)
    assert.equal(rec.shotId, shot.id)
  })
})

test('startJob: generates and saves output + history', async () => {
  await withMock(async ({ mock }) => {
    const jobId = startJob({ mode: 'free', prompt: '一只猫', aspect: '1:1', resolution: '2K', count: 1 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.completed, 1)
    assert.equal(job.failed, 0)
    assert.equal(job.items.length, 1)
    assert.equal(job.items[0].status, 'done')
    assert.ok(job.items[0].historyId)
    assert.match(job.items[0].filePath, /^\/api\/image-workbench\/file\?h=/)

    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.status, 'done')
    assert.ok(rec.files.length === 1)
    const abs = outputAbs(rec.files[0])
    assert.ok(existsSync(abs))
    assert.equal(rec.apiPrompt.length <= getConfig().defaults.promptMaxChars, true)
    assert.equal(rec.resolution, '2K')
    assert.equal(rec.aspect, '1:1')
    assert.equal(mock.requests.length, 1)
    assert.equal(mock.requests[0].body.size, '2K')
    assert.ok(mock.requests[0].body.prompt.includes('【画幅：1:1】'))
  })
})

test('env API key fallback is used for provider requests', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const prev = process.env.TEST_IWB_ARK_KEY
  try {
    configureMockProvider(mock.baseUrl, { apiKey: '', apiKeyEnv: 'TEST_IWB_ARK_KEY' })
    delete process.env.TEST_IWB_ARK_KEY
    assert.throws(() => planGeneration({ mode: 'free', prompt: '没有 Key' }), /API Key/)
    process.env.TEST_IWB_ARK_KEY = 'env-secret-7777'
    const plan = planGeneration({ mode: 'free', prompt: '用环境变量 Key' })
    assert.equal(plan.providerCfg.apiKey, 'env-secret-7777')
    const rec = await runToolGeneration({ prompt: '用环境变量 Key' })
    assert.equal(rec.status, 'done')
    assert.equal(mock.requests.at(-1).headers.authorization, 'Bearer env-secret-7777')
  } finally {
    if (prev === undefined) delete process.env.TEST_IWB_ARK_KEY
    else process.env.TEST_IWB_ARK_KEY = prev
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('startJob: count 2 produces 2 independent requests and 2 results', async () => {
  await withMock(async ({ mock }) => {
    const jobId = startJob({ mode: 'free', prompt: '两朵花', count: 2 })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.completed, 2)
    assert.equal(job.items.length, 2)
    assert.equal(mock.requests.length, 2)
    const ids = new Set(job.items.map((it) => it.historyId))
    assert.equal(ids.size, 2)
  })
})

test('planGeneration wardrobe accepts role reference as base when no original image is uploaded', async () => {
  await withMock(async ({ mock }) => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: '换装角色', appearance: '黑长直少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身图', refRole: '全身', dataUrl })
    const outfit = saveTempRef({ name: '包臀裙.png', dataUrl })
    const body = {
      mode: 'wardrobe', prompt: '换上这套衣服', aspect: '1:1', resolution: '1K', count: 1,
      refs: [
        { type: 'role', roleId: role.id, role: 'character' },
        { type: 'upload', tmpId: outfit.id, role: 'outfit', label: outfit.name },
      ],
    }
    const plan = planGeneration(body)
    assert.equal(plan.refs.some((r) => r.role === 'base'), false)
    assert.equal(plan.refs.filter((r) => r.role === 'character').length, 2)
    assert.equal(plan.refs.some((r) => r.role === 'outfit'), true)
    assert.match(plan.fullPrompt, /保持角色参考图中的长相/)
    assert.match(plan.fullPrompt, /姿势与构图可自然参考角色参考图/)
    assert.doesNotMatch(plan.fullPrompt, /保持人物长相、姿势、镜头和背景不变/)
    const jobId = startJob(body)
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(mock.requests.length, 1)
    assert.match(mock.requests[0].body.prompt, /保持角色特征|保持角色参考/)
  })
})

test('planGeneration validates required slots and refs max', async () => {
  await withMock(async () => {
    assert.throws(() => planGeneration({ mode: 'edit', prompt: '换成红色', refs: [] }), /原图/)
    assert.throws(() => planGeneration({ mode: 'wardrobe', prompt: '换衣服', refs: [] }), /原图/)
    const tmp = saveTempRef({ name: 'a.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const plan = planGeneration({
      mode: 'edit', prompt: '把背景换成海边', requirement: '保持人物红色外套不变',
      refs: [{ type: 'upload', tmpId: tmp.id, role: 'base', label: '原图' }],
    })
    assert.equal(plan.refs.length, 1)
    assert.match(plan.providerRefs[0].dataUri, /^data:image\/png;base64,/)
    assert.ok(plan.fullPrompt.includes('图1'))
    assert.equal(plan.requirement, '保持人物红色外套不变')
    assert.ok(plan.fullPrompt.includes('要求：保持人物红色外套不变'))
  })
})

test('planGeneration expands role references with smart refs and typed prompt hints', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: '四图角色', appearance: '银发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    addRoleRef(role.id, { label: '表情', refRole: '表情', dataUrl })
    addRoleRef(role.id, { label: '转面板', refRole: '转面板', dataUrl })
    const plan = planGeneration({
      mode: 'character', prompt: '站在雨夜街头',
      refs: [{ type: 'role', roleId: role.id, role: 'character' }],
    })
    assert.equal(plan.refs.length, 2)
    assert.deepEqual(plan.refs.map((r) => r.label), ['头像', '全身'])
    assert.equal(plan.requestRefs.length, 2)
    assert.ok(plan.fullPrompt.includes('角色·头像'))
    assert.ok(plan.fullPrompt.includes('严格保持脸型'))
    assert.ok(plan.fullPrompt.includes('角色·全身'))
    assert.equal(plan.fullPrompt.includes('九宫格'), false)
  })
})

test('outfit layering: per-shot text/reference overrides role outfit, inherit/role keeps role default', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: '宁宁', appearance: '黑色长发少女', defaultOutfit: '银白色珠饰礼服', locks: ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'] })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    const temp = saveTempRef({ name: '皮衣.png', dataUrl })
    const project = createProject({ name: '服装分层', styleKeywords: '都市夜景', outfitMode: 'text', outfit: '统一白衬衫', characterIds: [role.id] })
    assert.equal(getProject(project.id).outfit, '统一白衬衫')
    const shots = addShots(project.id, [
      { title: '街角', prompt: '街角侧身行走', mode: 'character', outfitMode: 'inherit' },
      { title: '泳池', prompt: '泳池边拨水', mode: 'character', outfitMode: 'text', outfit: '蓝色泳衣外搭白衬衫' },
      { title: '夜街', prompt: '夜街回望', mode: 'character', outfitMode: 'reference', outfit: '亮片细节', outfitRef: { type: 'upload', tmpId: temp.id, role: 'outfit', name: '黑色皮衣' } },
      { title: '舞台', prompt: '舞台中央表演', mode: 'character', outfitMode: 'role' },
    ]).shots
    assert.equal(shots[1].outfitMode, 'text')
    assert.equal(shots[2].outfitRef.type, 'upload')
    assert.equal(shots[3].outfitMode, 'role')

    const base = { projectId: project.id, mode: 'character', refs: [{ type: 'role', roleId: role.id, role: 'character' }] }
    const inherited = planGeneration({ ...base, shotId: shots[0].id, prompt: shots[0].prompt })
    assert.equal(inherited.outfit.source, 'project')
    assert.equal(inherited.outfit.mode, 'text')
    assert.equal(inherited.refs.length, 1)
    assert.equal(inherited.refs[0].label, '头像')
    assert.ok(inherited.fullPrompt.includes('服装：统一白衬衫'))
    assert.equal(inherited.fullPrompt.includes('银白色珠饰礼服'), false)
    assert.ok(inherited.apiPrompt.includes('统一白衬衫'))

    const overridden = planGeneration({ ...base, shotId: shots[1].id, prompt: shots[1].prompt })
    assert.equal(overridden.outfit.source, 'shot')
    assert.equal(overridden.outfit.mode, 'text')
    assert.equal(overridden.refs.length, 1)
    assert.ok(overridden.fullPrompt.includes('服装：蓝色泳衣外搭白衬衫'))
    assert.equal(overridden.fullPrompt.includes('统一白衬衫'), false)
    assert.equal(overridden.fullPrompt.includes('银白色珠饰礼服'), false)

    const referenced = planGeneration({ ...base, shotId: shots[2].id, prompt: shots[2].prompt })
    assert.equal(referenced.outfit.mode, 'reference')
    assert.equal(referenced.outfit.hasRef, true)
    assert.equal(referenced.refs.length, 2)
    assert.equal(referenced.refs[0].label, '头像')
    assert.equal(referenced.refs[1].role, 'outfit')
    assert.ok(referenced.fullPrompt.includes('服装以服饰参考图为准（亮片细节）'))
    assert.ok(referenced.requestRefs.some((r) => r.role === 'outfit' && r.tmpId === temp.id && r.auto === true))
    assert.equal(referenced.fullPrompt.includes('银白色珠饰礼服'), false)

    const roleDefault = planGeneration({ ...base, shotId: shots[3].id, prompt: shots[3].prompt })
    assert.equal(roleDefault.outfit.source, 'shot')
    assert.equal(roleDefault.outfit.mode, 'role')
    assert.equal(roleDefault.refs.length, 2)
    assert.deepEqual(roleDefault.refs.map((r) => r.label), ['头像', '全身'])
    assert.ok(roleDefault.fullPrompt.includes('银白色珠饰礼服'))

    const preview = previewProjectBatch(project.id, shots.map((s) => s.id))
    assert.equal(preview.items.every((it) => it.ok), true)
    const paramOverride = previewProjectBatch(project.id, [shots[0].id], { aspect: '16:9', resolution: '2K' })
    assert.equal(paramOverride.items[0].ok, true)
    assert.equal(paramOverride.items[0].aspect, '16:9')
    assert.equal(paramOverride.items[0].resolution, '2K')
    assert.equal(preview.items[0].outfit.mode, 'text')
    assert.ok(preview.items[0].apiPrompt.includes('统一白衬衫'))
    assert.equal(preview.items[1].outfit.text, '蓝色泳衣外搭白衬衫')
    assert.ok(preview.items[1].apiPrompt.includes('蓝色泳衣外搭白衬衫'))
    assert.equal(preview.items[2].outfit.mode, 'reference')
    assert.equal(preview.items[2].refsCount, 2)
    assert.equal(preview.items[3].outfit.mode, 'role')
    assert.equal(preview.items[3].refsCount, 2)
  })
})

test('project shot custom outfit survives prompt compaction end to end', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: 'idol', appearance: '黑色低发髻、鹅蛋脸', defaultOutfit: '银白色珠饰礼服' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    const project = createProject({
      name: '生活居家',
      styleKeywords: '韩式公寓居家、柔和粉色系、温馨日常、自然窗光、真实肤质、生活感抓拍',
      palette: '奶油白与浅粉为主调，辅以雾灰、原木色和少量深棕作点缀，整体低饱和、柔和通透',
      lighting: '以大面积柔和的自然窗光侧向进入为主，暖白低对比',
      camera: '以35mm与50mm生活感平视为主，中景到近景，浅景深',
      composition: '采用三分法与留白，保留沙发与绿植等居住空间细节',
      avoid: '避免过度磨皮与虚假塑料肤质、夸张大眼和网红滤镜',
      characterIds: [role.id],
    })
    const shotPrompt = '同一位中分黑发低发髻、鹅蛋脸白净、深棕杏眼略上挑的东亚年轻女性，耳上仍戴银白镶钻月牙与深蓝蓝宝石耳坠；她盘腿坐在客厅地毯上，背轻靠沙发，低头翻开一本厚相册，一只手的指尖点在纸页照片上，另一只手撑在膝侧，唇角有克制的小幅笑意；周围散着粉色抱枕、毛绒拖鞋和一杯温水，午后窗光在木地板上投出窗框影子；低机位近景，人物位于画面右下三分线，前景虚化的抱枕边角，暖调柔光，安静回忆的氛围。'
    const outfit = '雾灰蓝宽松粗针织毛衣，下身米白棉质短裤，光脚，发髻略松不佩戴发饰'
    const shot = addShots(project.id, [{
      title: '沙发翻看旧相册', prompt: shotPrompt, mode: 'character', aspect: '3:4', resolution: '1.5K', style: 'film',
      outfitMode: 'text', outfit,
    }]).shots[0]
    const plan = planGeneration({
      mode: 'character',
      prompt: shotPrompt,
      projectId: project.id,
      shotId: shot.id,
      aspect: '3:4',
      style: 'film',
      refs: [{ type: 'role', roleId: role.id, role: 'character' }],
    })
    assert.equal(plan.refs.length, 1)
    assert.equal(plan.outfit.mode, 'text')
    assert.ok(plan.apiPrompt.length <= 300)
    assert.ok(plan.apiPrompt.includes(`服装：${outfit}`))
    assert.ok(plan.apiPrompt.includes('盘腿坐在客厅地毯上'))
    assert.ok(plan.apiPrompt.includes('安静回忆的氛围'))
    assert.ok(plan.apiPrompt.includes('保持角色特征一致'))
    assert.equal(plan.fullPrompt.includes(`服装：${outfit}`), true)
  })
})

test('planGeneration uses opaque for multi-round edits unless transparent is explicit', async () => {
  await withMock(async () => {
    const current = getConfig().defaults
    updateConfig({ defaults: { ...current, background: 'auto' } })
    appendHistory({
      id: 'multi-parent', status: 'done', files: ['2026-12/parent.png'], prompt: '原图',
      mode: 'edit', aspect: '3:4', resolution: '1K',
    })
    const upload = saveTempRef({ name: 'parent.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const baseRef = { type: 'upload', tmpId: upload.id, role: 'base' }
    const plan = planGeneration({
      mode: 'edit', prompt: '把背景换成海边', refs: [baseRef], parentHistoryId: 'multi-parent',
    })
    assert.equal(plan.background, 'opaque')

    const transparent = planGeneration({
      mode: 'edit', prompt: '把背景换成海边', refs: [baseRef], parentHistoryId: 'multi-parent', background: 'transparent',
    })
    assert.equal(transparent.background, 'transparent')
    assert.ok(transparent.warnings.some((w) => w.code === 'multi_round_transparent'))
  })
})

test('planGeneration and startJob carry responseFormat to the provider request', async () => {
  await withMock(async ({ mock }) => {
    updateConfig({ defaults: { ...getConfig().defaults, responseFormat: 'b64_json' } })
    const plan = planGeneration({ mode: 'free', prompt: '返回格式测试' })
    assert.equal(plan.responseFormat, 'b64_json')
    const jobId = startJob({ mode: 'free', prompt: '返回格式测试' })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    assert.equal(mock.requests[0].body.response_format, 'b64_json')
  })
})

test('annotated base reference adds region-only rule while keeping parent lineage', async () => {
  await withMock(async ({ mock }) => {
    appendHistory({
      id: 'annot-parent', status: 'done', files: ['2026-12/parent.png'], prompt: '原图',
      mode: 'edit', aspect: '3:4', resolution: '1K',
    })
    const upload = saveTempRef({ name: 'annotated.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const baseRef = { type: 'upload', tmpId: upload.id, role: 'base', label: '标注区域', annotation: true }
    const plan = planGeneration({
      mode: 'edit', prompt: '把背景换成海边', refs: [baseRef], parentHistoryId: 'annot-parent',
    })
    assert.match(plan.fullPrompt, /只修改图中标注区域/)
    assert.match(plan.apiPrompt, /只修改图中标注区域/)
    assert.equal(plan.parentHistoryId, 'annot-parent')
    assert.equal(plan.refs[0].annotation, true)

    const jobId = startJob({
      mode: 'edit', prompt: '把背景换成海边', refs: [baseRef], parentHistoryId: 'annot-parent',
      aspect: '3:4', resolution: '1K', count: 1,
    })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    const body = mock.requests[0].body
    assert.match(body.prompt, /只修改图中标注区域/)
    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.parentHistoryId, 'annot-parent')
  })
})

test('successful generation writes actual reference-aware cost to history', async () => {
  await withMock(async () => {
    const upload = saveTempRef({ name: 'ref.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const jobId = startJob({
      mode: 'free', prompt: '成本回写测试', aspect: '1:1', resolution: '1K',
      refs: [{ type: 'upload', tmpId: upload.id, role: 'extra', label: '参考' }],
    })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'done')
    const rec = readHistory(10).find((r) => r.id === job.items[0].historyId)
    assert.equal(rec.costKnown, true)
    assert.equal(rec.cost, 0.18)
    assert.equal(rec.costCurrency, 'CNY')
  })
})

test('planGeneration exposes prompt quality warnings and watermark reminder', async () => {
  await withMock(async () => {
    updateConfig({ defaults: { watermark: true } })
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const role = createRole({ name: 'idol' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const plan = planGeneration({
      mode: 'character',
      prompt: '夜晚街口，主角站在灯笼和招牌下，镜头电影感浅景深，光斑明显。',
      style: 'film',
      refs: [{ type: 'role', roleId: role.id, role: 'character' }],
    })
    const codes = plan.warnings.map((w) => w.code)
    assert.ok(codes.includes('character_hair_missing'))
    assert.ok(codes.includes('sign_text_risk'))
    assert.ok(codes.includes('watermark_on'))
    assert.equal(codes.includes('style_conflict'), false) // 未设定纪实项目风格时不误报冲突
  })
})

test('planGeneration passes scene project type into prompt quality warnings', async () => {
  await withMock(async () => {
    const project = createProject({
      name: '东京风光', type: 'scene',
      styleKeywords: '电影感、电影级大片、浅景深',
    })
    const shot = addShots(project.id, [{
      title: '东京塔夜景', mode: 'free', style: 'film',
      prompt: '东京塔远景，电影感大片，电影级光影，浅景深，城市夜景',
    }]).shots[0]
    const plan = planGeneration({
      mode: 'free', prompt: shot.prompt, projectId: project.id, shotId: shot.id, refs: [],
    })
    const cliche = plan.warnings.find((w) => w.code === 'ai_cliche')
    assert.ok(cliche)
    assert.match(cliche.message, /建筑|街道材质/)
    assert.equal(cliche.message.includes('皮肤'), false)
  })
})

test('planGeneration supports multiple roles, main/supporting labels and explicit refIds', async () => {
  await withMock(async () => {
    const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
    const mainRole = createRole({ name: '主角甲', appearance: '银发少女' })
    const mainRefs = [
      addRoleRef(mainRole.id, { label: '头像', refRole: '头像', dataUrl, primary: true }).refs[0],
      addRoleRef(mainRole.id, { label: '全身', refRole: '全身', dataUrl }).refs[1],
      addRoleRef(mainRole.id, { label: '表情', refRole: '表情', dataUrl }).refs[2],
    ]
    const subRole = createRole({ name: '配角乙', appearance: '黑发少年' })
    addRoleRef(subRole.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(subRole.id, { label: '全身', refRole: '全身', dataUrl })

    const plan = planGeneration({
      mode: 'character', prompt: '两人在咖啡店聊天',
      refs: [
        { type: 'role', roleId: subRole.id, role: 'character', roleMain: false },
        { type: 'role', roleId: mainRole.id, role: 'character', roleMain: true },
      ],
    })
    assert.equal(plan.refs.length, 4)
    assert.ok(plan.fullPrompt.includes('主角「主角甲」'))
    assert.ok(plan.fullPrompt.includes('配角「配角乙」'))
    assert.ok(plan.refs.some((r) => r.roleName === '主角甲' && r.roleMain === true))
    assert.ok(plan.refs.some((r) => r.roleName === '配角乙' && r.roleMain === false))
    assert.ok(plan.refs.every((r) => r.roleId && r.refId && /^v\d+$/.test(r.roleVersion)))

    const explicit = planGeneration({
      mode: 'character', prompt: '只参考指定图',
      refs: [{
        type: 'role', role: 'character', roleId: mainRole.id, roleMain: true,
        refIds: [mainRefs[0].id, mainRefs[2].id],
      }],
    })
    assert.equal(explicit.refs.length, 2)
    assert.deepEqual(explicit.refs.map((r) => r.label), ['头像', '表情'])
    assert.ok(explicit.fullPrompt.includes('主角「主角甲」'))
  })
})

test('runToolGeneration works with upload ref and cancellation rejects', async () => {
  await withMock(async ({ mock }) => {
    const tmp = saveTempRef({ name: 'base.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })
    const rec = await runToolGeneration({
      prompt: '换成蓝色背景',
      mode: 'edit',
      refs: [{ type: 'upload', tmpId: tmp.id, role: 'base' }],
    })
    assert.equal(rec.status, 'done')
    assert.ok(rec.files[0])
    assert.equal(mock.requests.length, 1)
    assert.ok(mock.requests[0].body.image.startsWith('data:image/png;base64,'))
    assert.equal(rec.requestRefs.length, 1)
    assert.equal(rec.requestRefs[0].type, 'upload')
    assert.equal(rec.requestRefs[0].tmpId, tmp.id)

    const ctrl = new AbortController()
    ctrl.abort()
    await assert.rejects(() => runToolGeneration({ prompt: 'x' }, { signal: ctrl.signal }))
  })
})

test('cancelJob aborts an in-flight job', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => new Promise(() => {}))
  configureMockProvider(mock.baseUrl, { concurrency: 1 })
  try {
    const jobId = startJob({ mode: 'free', prompt: 'slow', count: 1 })
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(cancelJob(jobId), true)
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.status, 'cancelled')
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('cancelJob counts cancelled items separately from failed ones', async () => {
  const dir = makeTempRoot()
  // 第一张立刻成功，剩余请求挂起，等取消生效。
  let served = 0
  const mock = await startMockArk(() => {
    served += 1
    if (served === 1) return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
    return new Promise(() => {})
  })
  configureMockProvider(mock.baseUrl, { concurrency: 1 })
  try {
    const jobId = startJob({ mode: 'free', prompt: 'partial', count: 3 })
    // 等第一张跑完、第二张开始后再取消。
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(cancelJob(jobId), true)
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.completed, 1)
    assert.equal(job.cancelled, 2)
    // 用户主动取消不应被算成失败。
    assert.equal(job.failed, 0)
    assert.match(job.stage, /已取消/)
    assert.doesNotMatch(job.stage, /失败/)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('http handler: state, config, upload-ref, compose, file endpoints', async () => {
  const dir = makeTempRoot()
  updateConfig({ providers: { 'ark-seedream': { baseUrl: 'https://example.test/api/v3', model: 'ep-test', apiKey: 'secret-9876' } } })
  try {
    const handler = createHandler()
    const http = await import('node:http')
    const server = http.createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
      assert.equal(state.providerId, 'ark-seedream')
      assert.equal(state.config.presets[0].hasKey, true)
      assert.equal(state.config.presets[0].apiKey, '')
      assert.ok(Array.isArray(state.options.modes))
      assert.equal(state.options.modes.length, 6)
      assert.equal(state.options.modes.some((m) => m.id === 'sheet'), false)
      assert.equal(state.options.modes.some((m) => m.id === 'style'), true)
      assert.equal(state.options.modes.some((m) => m.id === 'edit'), true)
      assert.ok(state.options.rolePrompts.assets.portrait.prompt.includes('角色资产·头像'))
      assert.equal(state.options.rolePrompts.consistency.length, 2)

      const cfg = await fetch(`${base}/api/image-workbench/config`).then((r) => r.json())
      assert.equal(cfg.config.presets[0].model, 'ep-test')

      const test = await fetch(`${base}/api/image-workbench/config/test`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ probe: false }),
      }).then((r) => r.json())
      assert.equal(test.ok, true)
      assert.equal(test.kind, 'validate')

      const upload = await fetch(`${base}/api/image-workbench/upload-ref`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'cat.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` }),
      }).then((r) => r.json())
      assert.equal(upload.ok, true)
      assert.ok(upload.ref.id.startsWith('ref-'))
      const fileRes = await fetch(`${base}${upload.ref.urlPath}`)
      assert.equal(fileRes.status, 200)
      assert.equal(fileRes.headers.get('content-type'), 'image/png')
      const bytes = Buffer.from(await fileRes.arrayBuffer())
      assert.equal(bytes.equals(PNG_1X1), true)

      const compose = await fetch(`${base}/api/image-workbench/compose`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'edit', prompt: '换成海边背景', aspect: '16:9',
          refs: [{ type: 'upload', tmpId: upload.ref.id, role: 'base' }],
        }),
      }).then((r) => r.json())
      assert.equal(compose.validation.ok, true)
      assert.ok(compose.fullPrompt.includes('【画幅：16:9】'))
      assert.ok(compose.apiPrompt.length <= 300)

      const bad = await fetch(`${base}/api/image-workbench/compose`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'edit', prompt: 'x', refs: [] }),
      }).then((r) => r.json())
      assert.equal(bad.validation.ok, false)
      assert.ok(bad.validation.errors.length > 0)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  } finally {
    cleanupRoot(dir)
  }
})
