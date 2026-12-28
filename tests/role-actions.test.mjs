import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { addRoleRef, createRole, getRole, importLegacyCharacters, listRoles, recordConsistency, rollbackRole, updateRole } from '../lib/roles.js'
import {
  generateRoleImage, generateRoleThreeView, previewRoleGeneration, runRoleConsistency, startRoleConsistencyJob, startRoleGenerationJob,
} from '../lib/role-actions.js'
import { getJob } from '../lib/engine.js'
import { saveEntry } from '../lib/library.js'
import { findHistory, outputAbs } from '../lib/history.js'
import { readHistory } from '../lib/history.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

test('three-view and consistency run through provider with role refs', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '小鱼', face: '鹅蛋脸，金色瞳孔', hair: '蓝灰长发', fixed: '金色瞳孔不可改变' })
    addRoleRef(role.id, { label: '脸部特写', refRole: '脸部', dataUrl, primary: true })

    const three = await generateRoleThreeView(role.id)
    assert.equal(three.role.refs.some((r) => r.label === '转面板'), true)
    assert.ok(three.historyId)
    assert.ok(existsSync(outputAbs(three.file)))
    // 参考图会传给 Provider（data URI）
    assert.ok(mock.requests[0].body.image)
    assert.ok(mock.requests[0].body.prompt.includes('转面板'))

    const consistency = await runRoleConsistency(role.id)
    assert.equal(consistency.results.length, 2)
    assert.equal(consistency.results.every((r) => r.historyId), true)
    assert.equal(consistency.role.consistency.status, 'pending')
    assert.equal(consistency.role.consistency.results.length, 2)
    assert.ok(mock.requests.length >= 3)
    const prompts = mock.requests.map((r) => r.body.prompt)
    const scenePrompt = prompts.find((p) => p.includes('雨夜城市街道'))
    assert.ok(scenePrompt)
    assert.ok(scenePrompt.includes('自然进入画面描述中的场景与动作'))
    assert.equal(scenePrompt.includes('不加入场景或动作'), false)
    const assetPrompt = prompts.find((p) => p.includes('转面板'))
    assert.ok(assetPrompt.includes('要求：严格保持角色身份与设定一致'))
    assert.equal(assetPrompt.includes('自然进入画面描述中的场景与动作'), false)

    const scored = recordConsistency(role.id, { status: 'passed', score: 92, note: '两张测试通过' })
    assert.equal(scored.consistency.status, 'passed')
    assert.equal(scored.consistency.score, 92)
    assert.equal(scored.consistency.note, '两张测试通过')
    assert.equal(scored.consistency.results.length, 2)
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('rollback keeps original role version reference in old history', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '回滚追溯角色', appearance: '旧外观' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    updateRole(role.id, { appearance: '新外观' }, '外观更新')
    const before = getRole(role.id)
    const versionBefore = before.versions[before.versions.length - 1].version
    const generated = await generateRoleImage(role.id, { kind: 'portrait' })
    const record = findHistory(generated.historyId)
    const ref = (record.refs || []).find((r) => r && r.roleId === role.id)
    assert.ok(ref)
    assert.equal(ref.roleVersion, versionBefore)
    rollbackRole(role.id, 'v1')
    const after = findHistory(generated.historyId)
    const refAfter = (after.refs || []).find((r) => r && r.roleId === role.id)
    assert.equal(refAfter.roleVersion, versionBefore)
    assert.equal(getRole(role.id).appearance, '旧外观')
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('role reference generation uses appearance params without existing refs', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '参数角色', appearance: '银发红瞳的少女，齐肩短发，白色衬衫，日系插画风格' })
    const portrait = await generateRoleImage(role.id, { kind: 'portrait' })
    assert.equal(portrait.kind, 'portrait')
    assert.equal(portrait.role.refs.length, 1)
    assert.equal(portrait.role.refs[0].label, '头像')
    assert.equal(portrait.role.refs[0].refRole, '头像')
    assert.equal(portrait.role.refs[0].primary, true)
    assert.equal(portrait.role.refs[0].origin, 'generated')
    assert.ok(portrait.historyId)
    assert.ok(existsSync(outputAbs(portrait.file)))
    const firstBody = mock.requests[0].body
    assert.equal(firstBody.image, undefined)
    assert.equal(firstBody.size, '2K')
    assert.equal(firstBody.watermark, false)
    assert.equal(firstBody.background, 'opaque')
    assert.ok(firstBody.prompt.includes('银发红瞳'))
    assert.ok(firstBody.prompt.includes('角色固定设定'))
    // 完整提示词不压缩：保留模式要求与完整设定，而不是被压成简短要求
    assert.equal(firstBody.prompt.includes('角色资产·头像'), true)
    assert.ok(firstBody.prompt.includes('要求：'))
    assert.ok(firstBody.prompt.includes('要求：严格保持角色身份与设定一致'))
    assert.equal(firstBody.prompt.includes('自然进入画面描述中的场景与动作'), false)
    assert.ok(firstBody.prompt.includes('不要分割'))
    assert.ok(firstBody.prompt.includes('标准角色档案照'))
    assert.ok(firstBody.prompt.includes('不要复刻参考图里的姿势、动作'))
    assert.ok(firstBody.prompt.includes('不要抬手'))

    const three = await generateRoleImage(role.id, { kind: 'threeView' })
    assert.equal(three.role.refs.length, 2)
    assert.equal(three.role.refs[1].label, '转面板')
    assert.equal(three.role.refs[1].refRole, '转面板')
    assert.equal(mock.requests[1].body.size, '2K')
    assert.ok(mock.requests[1].body.image)
    assert.ok(mock.requests[1].body.prompt.includes('转面板'))
    assert.ok(mock.requests[1].body.prompt.includes('角色固定设定'))

    const full = await generateRoleImage(role.id, { kind: 'fullBody' })
    assert.equal(full.role.refs.length, 3)
    assert.equal(full.role.refs[2].label, '全身图')
    assert.equal(full.role.refs[2].refRole, '全身')
    assert.ok(mock.requests[2].body.image)
    assert.ok(mock.requests[2].body.prompt.includes('全身'))
    assert.ok(mock.requests[2].body.prompt.includes('双臂自然下垂'))
    assert.ok(mock.requests[2].body.prompt.includes('不要叉腰'))
    assert.ok(mock.requests[2].body.prompt.includes('不要复刻参考图里的姿势、动作'))

    const expression = await generateRoleImage(role.id, { kind: 'expression' })
    assert.equal(expression.role.refs.length, 4)
    assert.equal(expression.role.refs[3].label, '表情')
    assert.equal(expression.role.refs[3].refRole, '表情')
    assert.ok(mock.requests[3].body.prompt.includes('表情'))
    assert.ok(mock.requests[3].body.prompt.includes('九宫格'))
    assert.equal(mock.requests[3].body.size, '2K')
    // 参考图说明要区分头像（锁脸）与全身图（锁服装）
    assert.ok(mock.requests[3].body.prompt.includes('角色头像'))
    assert.ok(mock.requests[3].body.prompt.includes('角色全身照'))

    const extra = await generateRoleImage(role.id, { kind: 'portrait', promptExtra: '背景偏暖白，外套改短款' })
    assert.equal(extra.kind, 'portrait')
    const extraBody = mock.requests[mock.requests.length - 1].body
    assert.ok(extraBody.prompt.includes('补充要求：背景偏暖白，外套改短款'))
    assert.ok(extraBody.prompt.includes('角色资产·头像'))
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('role asset prompts keep full settings with multiple refs without truncation warning', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1')
    const role = createRole({
      name: '多参考角色',
      appearance: '年轻女性，银白色齐肩直发带薄刘海，鹅蛋脸，眼尾微挑，深红色瞳，身形纤细，左耳戴银色月牙耳坠，冷淡安静的气质',
      face: '鹅蛋脸，眼尾微挑，鼻梁挺直',
      hair: '银白色齐肩直发，薄刘海',
      eyes: '深红色瞳孔，眼型偏长',
      body: '身形纤细，肩线平直',
      signature: '左耳银色月牙耳坠',
      defaultOutfit: '白色衬衫配深色背带裙，黑色短靴，左耳银色月牙耳坠',
      locks: ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'],
    })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    addRoleRef(role.id, { label: '服装', refRole: '服装', dataUrl })
    const { prep, preview } = previewRoleGeneration(role.id, { kind: 'fullBody' })
    assert.equal(prep.plan.fullPrompt, prep.plan.apiPrompt)
    assert.ok(prep.plan.apiPrompt.length <= 2000)
    assert.equal(preview.warnings.some((w) => w.code === 'prompt_truncated'), false)
    assert.ok(prep.plan.apiPrompt.includes('角色固定设定'))
    assert.ok(prep.plan.apiPrompt.includes('严格保持角色身份与设定一致'))
    assert.equal(prep.plan.apiPrompt.includes('进入画面描述中的场景与动作'), false)
    // appearance 与分项字段、signature 与 defaultOutfit 重复内容只保留一次
    assert.equal(prep.plan.apiPrompt.split('鹅蛋脸').length - 1, 1)
    assert.equal(prep.plan.apiPrompt.split('左耳银色月牙耳坠').length - 1, 1)
    assert.equal(prep.plan.apiPrompt.includes('外观描述：'), false)
  } finally { cleanupRoot(dir) }
})

test('role asset refs distinguish uploaded baselines from generated avatars', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '来源区分角色', appearance: '黑发少女' })
    addRoleRef(role.id, { label: '上传参考图', refRole: '参考图', dataUrl, primary: true })
    await generateRoleImage(role.id, { kind: 'portrait' })
    const { prep } = previewRoleGeneration(role.id, { kind: 'fullBody' })
    const labels = prep.plan.refs.map((ref) => ref.label)
    assert.match(labels[0], /基准原图/)
    assert.ok(labels.some((label) => /生成角色头像/.test(label)))
    assert.ok(prep.plan.apiPrompt.includes('用户上传的角色身份基准原图'))
    assert.ok(prep.plan.apiPrompt.includes('生成角色头像'))
    assert.equal(labels.some((label) => /基准.*生成角色头像|生成角色头像.*基准/.test(label)), false)
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('one-off element changes compile into prompt without persisting role settings', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({
      name: '修改元素角色',
      appearance: '银发少女',
      face: '鹅蛋脸',
      hair: '银白色长发',
      defaultOutfit: '白色衬衫',
    })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    const { prep, preview } = previewRoleGeneration(role.id, {
      kind: 'fullBody',
      elementChanges: { hair: '黑色短寸头', defaultOutfit: '黑色西装', unknown: '忽略' },
    })
    assert.deepEqual(preview.elementChanges, { hair: '黑色短寸头', defaultOutfit: '黑色西装' })
    assert.ok(prep.plan.apiPrompt.includes('本次修改'))
    assert.ok(prep.plan.apiPrompt.includes('发型/发色：黑色短寸头'))
    assert.ok(prep.plan.apiPrompt.includes('服装：黑色西装'))
    assert.equal(prep.plan.apiPrompt.includes('银白色长发'), false)
    assert.ok(prep.plan.apiPrompt.includes('服装以本次修改要求为准'))
    assert.equal(preview.warnings.some((w) => w.code === 'prompt_truncated'), false)

    await generateRoleImage(role.id, { kind: 'fullBody', elementChanges: { hair: '黑色短寸头' } })
    const body = mock.requests[mock.requests.length - 1].body
    assert.ok(body.prompt.includes('发型/发色：黑色短寸头'))
    assert.ok(body.prompt.includes('本次修改'))
    // 仅影响本次生成，角色设定保持原样
    assert.equal(getRole(role.id).hair, '银白色长发')
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('sheet refs (three-view / expression) are not fed back into role image generation', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '参考图过滤', appearance: '黑发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '转面板', refRole: '转面板', dataUrl })
    addRoleRef(role.id, { label: '表情', refRole: '表情', dataUrl })

    await generateRoleImage(role.id, { kind: 'expression' })
    assert.equal(Array.isArray(mock.requests[0].body.image), false)
    assert.ok(mock.requests[0].body.image.startsWith('data:image/png;base64,'))
    assert.ok(mock.requests[0].body.prompt.includes('九宫格'))
    assert.ok(mock.requests[0].body.prompt.includes('不要三视图'))

    await generateRoleImage(role.id, { kind: 'threeView' })
    assert.equal(Array.isArray(mock.requests[1].body.image), false)
    assert.ok(mock.requests[1].body.prompt.includes('不要表情组'))

    // 只有设定图参考时回退使用它们，仍可生成
    const sheetOnly = createRole({ name: '仅设定图', appearance: '白发' })
    addRoleRef(sheetOnly.id, { label: '转面板', refRole: '转面板', dataUrl, primary: true })
    await generateRoleImage(sheetOnly.id, { kind: 'expression' })
    assert.ok(mock.requests[2].body.image)
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('expression prompt locks gender, grid positions, and restrained expressions', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1')
    const male = createRole({
      name: '男角色',
      appearance: '年轻男性，黑色短发，轮廓硬朗，真人写实摄影',
      face: '方脸，眉骨明显',
      hair: '黑色短发',
    })
    addRoleRef(male.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const { prep, preview } = previewRoleGeneration(male.id, { kind: 'expression' })
    assert.equal(preview.kind, 'expression')
    const p = prep.plan.apiPrompt
    assert.ok(p.includes('全图九格均为同一名男性角色'))
    assert.ok(p.includes('第2行第2列（害羞）也必须是同一名男性'))
    assert.ok(p.includes('禁止替换为女性'))
    assert.ok(p.includes('第1行第1列开心'))
    assert.ok(p.includes('第3行第3列思考'))
    assert.ok(p.includes('自然克制'))
    assert.ok(p.includes('不要夸张扭曲'))
    assert.ok(p.includes('不要动漫符号化表情'))
    assert.ok(p.includes('真人参考保持真实自然的人像摄影质感'))
    assert.ok(p.includes('不要过度磨皮'))
    assert.ok(p.includes('九格保持同一人物与相同性别'))
    assert.ok(p.includes('角色固定设定'))

    const neutral = createRole({ name: '中性角色', appearance: '银发人物，黑色外套' })
    const neutralPrompt = previewRoleGeneration(neutral.id, { kind: 'expression' }).prep.plan.apiPrompt
    assert.ok(neutralPrompt.includes('第2行第2列（害羞）也必须保持与参考图一致的性别'))
    assert.equal(neutralPrompt.includes('同一名男性角色'), false)
  } finally { cleanupRoot(dir) }
})

test('role generation and consistency run as queued jobs with progress state', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '排队角色', appearance: '银发红瞳的少女' })
    const started = startRoleGenerationJob(role.id, { kind: 'portrait' })
    assert.ok(started.jobId)
    assert.equal(started.kind, 'portrait')
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.kind, 'role-generate')
    assert.equal(job.roleId, role.id)
    assert.equal(job.roleKind, 'portrait')
    assert.equal(job.items[0].status, 'done')
    assert.equal(getRole(role.id).refs.length, 1)
    assert.equal(getRole(role.id).refs[0].label, '头像')

    const cstarted = startRoleConsistencyJob(role.id)
    assert.ok(cstarted.jobId)
    assert.equal(cstarted.count, 2)
    const cjob = await waitForJob(getJob, cstarted.jobId)
    assert.equal(cjob.status, 'done')
    assert.equal(cjob.kind, 'role-consistency')
    assert.equal(cjob.completed, 2)
    const updated = getRole(role.id)
    assert.equal(updated.consistency.status, 'pending')
    assert.equal(updated.consistency.results.length, 2)
    assert.equal(updated.consistency.results.every((r) => r.status === 'done'), true)
    assert.ok(mock.requests.length >= 3)
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('role actions report missing role/refs and locked provider config errors', async () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '空角色', appearance: '一个测试角色' })
    await assert.rejects(() => runRoleConsistency(role.id), /还没有参考图/)
    await assert.rejects(() => generateRoleThreeView('role-missing'), /角色不存在/)
    const locked = createRole({ name: '锁定角色', status: '已锁定', appearance: '一个锁定角色' })
    await assert.rejects(() => generateRoleThreeView(locked.id), /已锁定/)
  } finally { cleanupRoot(dir) }
})

test('importLegacyCharacters imports library/characters once and copies refs', () => {
  const dir = makeTempRoot()
  try {
    saveEntry({
      category: 'characters',
      name: '旧人物·阿星',
      tags: '少年, 短发',
      description: '清瘦脸型，琥珀色眼睛',
      images: [{ name: '正面', dataUrl }, { name: '侧面', dataUrl }],
    })
    const first = importLegacyCharacters()
    assert.equal(first.imported, 1)
    assert.equal(first.skipped, 0)
    assert.equal(first.roles.length, 1)
    const role = first.roles[0]
    assert.equal(role.name, '旧人物·阿星')
    assert.equal(role.face, '清瘦脸型，琥珀色眼睛')
    assert.equal(role.refs.length, 2)
    assert.equal(role.refs[0].primary, true)
    assert.equal(role.refs[1].primary, false)

    const second = importLegacyCharacters()
    assert.equal(second.imported, 0)
    assert.equal(second.skipped, 1)
    assert.equal(listRoles().length, 1)

    assert.ok(findHistory('nope') === null)
    assert.equal(readHistory(10).length, 0)
    assert.ok(getRole(role.id))
  } finally { cleanupRoot(dir) }
})
