import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { addRoleRef, createRole, getRole, importLegacyCharacters, listRoles, recordConsistency } from '../lib/roles.js'
import {
  generateRoleImage, generateRoleThreeView, runRoleConsistency, startRoleConsistencyJob, startRoleGenerationJob,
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
    assert.equal(three.role.refs.some((r) => r.label === '三视图'), true)
    assert.ok(three.historyId)
    assert.ok(existsSync(outputAbs(three.file)))
    // 参考图会传给 Provider（data URI）
    assert.ok(mock.requests[0].body.image)
    assert.ok(mock.requests[0].body.prompt.includes('三视图'))

    const consistency = await runRoleConsistency(role.id)
    assert.equal(consistency.results.length, 2)
    assert.equal(consistency.results.every((r) => r.historyId), true)
    assert.equal(consistency.role.consistency.status, 'pending')
    assert.equal(consistency.role.consistency.results.length, 2)
    assert.ok(mock.requests.length >= 3)
    const prompts = mock.requests.map((r) => r.body.prompt)
    assert.ok(prompts.some((p) => p.includes('雨夜城市街道')))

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

test('role reference generation uses appearance params without existing refs', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    const role = createRole({ name: '参数角色', appearance: '银发红瞳的少女，齐肩短发，白色衬衫，日系插画风格' })
    const portrait = await generateRoleImage(role.id, { kind: 'portrait' })
    assert.equal(portrait.kind, 'portrait')
    assert.equal(portrait.role.refs.length, 1)
    assert.equal(portrait.role.refs[0].label, '初始参考图')
    assert.equal(portrait.role.refs[0].refRole, '脸部')
    assert.equal(portrait.role.refs[0].primary, true)
    assert.ok(portrait.historyId)
    assert.ok(existsSync(outputAbs(portrait.file)))
    const firstBody = mock.requests[0].body
    assert.equal(firstBody.image, undefined)
    assert.ok(firstBody.prompt.includes('银发红瞳'))
    assert.ok(firstBody.prompt.includes('角色设定'))

    const three = await generateRoleImage(role.id, { kind: 'threeView' })
    assert.equal(three.role.refs.length, 2)
    assert.equal(three.role.refs[1].label, '三视图')
    assert.equal(three.role.refs[1].refRole, '三视图')
    assert.ok(mock.requests[1].body.image)
    assert.ok(mock.requests[1].body.prompt.includes('三视图'))

    const expression = await generateRoleImage(role.id, { kind: 'expression' })
    assert.equal(expression.role.refs.length, 3)
    assert.equal(expression.role.refs[2].refRole, '表情')
    assert.ok(mock.requests[2].body.prompt.includes('表情'))
    assert.ok(mock.requests[2].body.prompt.includes('六宫格'))
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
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
    assert.equal(getRole(role.id).refs[0].label, '初始参考图')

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
