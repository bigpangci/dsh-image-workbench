import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk,
} from './helpers.mjs'
import { addRoleRef, createRole, getRole, importLegacyCharacters, listRoles, recordConsistency } from '../lib/roles.js'
import { generateRoleThreeView, runRoleConsistency } from '../lib/role-actions.js'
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

test('role actions report missing role/refs and provider config errors', async () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '空角色' })
    await assert.rejects(() => generateRoleThreeView(role.id), /还没有参考图/)
    await assert.rejects(() => runRoleConsistency(role.id), /还没有参考图/)
    await assert.rejects(() => generateRoleThreeView('role-missing'), /角色不存在/)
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
