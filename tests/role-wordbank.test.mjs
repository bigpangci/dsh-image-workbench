import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { createHandler } from '../lib/http.js'
import { __resetRoleWordbankCacheForTest, wordbankPath } from '../lib/role-wordbank.js'
import { workbenchRoot } from '../lib/paths.js'
import { cleanupRoot, makeTempRoot } from './helpers.mjs'

async function withServer(fn) {
  __resetRoleWordbankCacheForTest()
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
    __resetRoleWordbankCacheForTest()
    cleanupRoot(dir)
  }
}

async function getBank(base) {
  const res = await fetch(`${base}/api/image-workbench/role-wordbank`)
  return { status: res.status, body: await res.json() }
}

async function putBank(base, payload) {
  const res = await fetch(`${base}/api/image-workbench/role-wordbank`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  return { status: res.status, body: await res.json() }
}

test('role wordbank returns six built-in groups and persists custom replacements', async () => {
  await withServer(async ({ base }) => {
    const initial = await getBank(base)
    assert.equal(initial.status, 200)
    assert.equal(initial.body.ok, true)
    assert.deepEqual(initial.body.groups.map((g) => g.key), ['hair', 'eyes', 'face', 'body', 'accessories', 'outfit'])
    for (const group of initial.body.groups) {
      assert.ok(group.label && group.label.length > 0)
      assert.ok(Array.isArray(group.builtin) && group.builtin.length >= 5)
      assert.ok(group.builtin.every((word) => typeof word === 'string' && word.length > 0 && word.length <= 20))
      assert.deepEqual(group.custom, [])
    }
    const hair = initial.body.groups.find((g) => g.key === 'hair')
    assert.ok(hair.builtin.includes('黑长直'))

    const updated = await putBank(base, { key: 'hair', custom: [' 银白长发 ', '银白长发', '', '   ', '染发渐变', '挑染'] })
    assert.equal(updated.status, 200, JSON.stringify(updated.body))
    assert.equal(updated.body.ok, true)
    const hairAfter = updated.body.groups.find((g) => g.key === 'hair')
    assert.deepEqual(hairAfter.custom, ['银白长发', '染发渐变', '挑染'])
    assert.deepEqual(hairAfter.builtin, hair.builtin)

    const reloaded = await getBank(base)
    assert.deepEqual(reloaded.body.groups.find((g) => g.key === 'hair').custom, ['银白长发', '染发渐变', '挑染'])

    const cleared = await putBank(base, { key: 'eyes', custom: [] })
    assert.equal(cleared.status, 200)
    assert.deepEqual(cleared.body.groups.find((g) => g.key === 'eyes').custom, [])

    const replaced = await putBank(base, { key: 'hair', custom: ['新发型'] })
    assert.deepEqual(replaced.body.groups.find((g) => g.key === 'hair').custom, ['新发型'])

    const file = wordbankPath()
    assert.ok(existsSync(file))
    const stored = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(stored.version, 1)
    assert.deepEqual(stored.custom.hair, ['新发型'])
    assert.deepEqual(stored.custom.eyes, [])
  })
})

test('role wordbank PUT rejects unknown category and invalid custom lists with Chinese errors', async () => {
  await withServer(async ({ base }) => {
    const unknown = await putBank(base, { key: 'scene', custom: ['x'] })
    assert.equal(unknown.status, 400)
    assert.equal(unknown.body.error, '未知的词卡分类：scene')

    const missingKey = await putBank(base, { key: '', custom: ['x'] })
    assert.equal(missingKey.status, 400)
    assert.equal(missingKey.body.error, '未知的词卡分类：')

    const notArray = await putBank(base, { key: 'hair', custom: '黑长直' })
    assert.equal(notArray.status, 400)
    assert.equal(notArray.body.error, 'custom 必须是字符串数组')

    const badItem = await putBank(base, { key: 'hair', custom: ['黑长直', 123] })
    assert.equal(badItem.status, 400)
    assert.equal(badItem.body.error, '自定义词条必须是字符串')

    const tooLong = await putBank(base, { key: 'hair', custom: ['长'.repeat(41)] })
    assert.equal(tooLong.status, 400)
    assert.match(tooLong.body.error, /^词条不能超过 40 个字符：/)

    const tooMany = await putBank(base, { key: 'hair', custom: Array.from({ length: 81 }, (_, i) => 'w' + i) })
    assert.equal(tooMany.status, 400)
    assert.equal(tooMany.body.error, '每个分类最多保存 80 个自定义词条')

    const maxAllowed = await putBank(base, { key: 'hair', custom: Array.from({ length: 80 }, (_, i) => 'w' + i) })
    assert.equal(maxAllowed.status, 200)
    assert.equal(maxAllowed.body.groups.find((g) => g.key === 'hair').custom.length, 80)
  })
})

test('role wordbank survives cache reset and falls back from corrupt or legacy files', async () => {
  await withServer(async ({ base }) => {
    const saved = await putBank(base, { key: 'outfit', custom: ['校服外套', '风衣'] })
    assert.equal(saved.status, 200)
    __resetRoleWordbankCacheForTest()
    const afterReset = await getBank(base)
    assert.deepEqual(afterReset.body.groups.find((g) => g.key === 'outfit').custom, ['校服外套', '风衣'])

    writeFileSync(wordbankPath(), '{ not valid json', 'utf8')
    __resetRoleWordbankCacheForTest()
    const corrupt = await getBank(base)
    assert.equal(corrupt.status, 200)
    assert.ok(corrupt.body.groups.every((g) => Array.isArray(g.custom) && g.custom.length === 0))
    const backups = readdirSync(workbenchRoot()).filter((name) => name.startsWith('role-wordbank.json.corrupt-'))
    assert.equal(backups.length, 1)

    writeFileSync(wordbankPath(), JSON.stringify({
      version: 1,
      custom: { hair: ['旧词条', '  ', '旧词条', 42, 'x'.repeat(60)], scene: ['未知分类'], eyes: ['短词'] },
    }), 'utf8')
    __resetRoleWordbankCacheForTest()
    const legacy = await getBank(base)
    assert.equal(legacy.status, 200)
    const hair = legacy.body.groups.find((g) => g.key === 'hair')
    assert.equal(hair.custom.length, 2)
    assert.equal(hair.custom[0], '旧词条')
    assert.equal(hair.custom[1].length, 40)
    assert.deepEqual(legacy.body.groups.find((g) => g.key === 'eyes').custom, ['短词'])

    writeFileSync(wordbankPath(), JSON.stringify({ hair: ['直接扁平存储'] }), 'utf8')
    __resetRoleWordbankCacheForTest()
    const flat = await getBank(base)
    assert.deepEqual(flat.body.groups.find((g) => g.key === 'hair').custom, ['直接扁平存储'])
  })
})
