import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'
import { roleManage } from '../lib/agent-tools.js'
import { updateConfig } from '../lib/config.js'
import { resetCredentialBinding } from '../lib/credentials.js'
import { appendHistory } from '../lib/history.js'
import { apply, __test as indexTest } from '../lib/index.js'
import { outputsRoot } from '../lib/paths.js'
import { MAX_REF_BYTES, saveTempRef } from '../lib/refs.js'
import { createRole, getRole, updateRole } from '../lib/roles.js'
import { __test as skillsTest } from '../lib/skills.js'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function writeHistoryOutput(id) {
  const rel = `2026-12/${id}.png`
  const abs = path.join(outputsRoot(), rel)
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, PNG_1X1)
  appendHistory({ id, status: 'done', prompt: '角色历史结果', files: [rel] })
  return rel
}

function withRoot(fn) {
  const dir = makeTempRoot()
  const scratch = path.join(os.tmpdir(), `iwb-addref-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
  mkdirSync(scratch, { recursive: true })
  return Promise.resolve(fn({ dir, scratch })).finally(() => {
    try { rmSync(scratch, { recursive: true, force: true }) } catch { /* ignore */ }
    cleanupRoot(dir)
  })
}

test('role_manage addRef accepts dataUrl, tmpId, filePath and historyId sources', async () => {
  await withRoot(async ({ dir, scratch }) => {
    const role = createRole({ name: '上传参考角色', appearance: '银发少女' })
    const before = getRole(role.id)

    const fromDataUrl = await roleManage({
      action: 'addRef', id: role.id, dataUrl: PNG_DATA_URL, label: '头像', refRole: '头像', primary: true,
    })
    assert.equal(fromDataUrl.ok, true)
    assert.equal(fromDataUrl.source, 'dataUrl')
    assert.ok(fromDataUrl.refId)
    const afterDataUrl = getRole(role.id)
    assert.equal(afterDataUrl.refs.length, before.refs.length + 1)
    const dataRef = afterDataUrl.refs.find((r) => r.id === fromDataUrl.refId)
    assert.equal(dataRef.label, '头像')
    assert.equal(dataRef.primary, true)
    assert.equal(afterDataUrl.baseline.refId, fromDataUrl.refId)
    assert.equal(afterDataUrl.versions.length, before.versions.length + 1)

    const tmp = saveTempRef({ name: 'upload.png', dataUrl: PNG_DATA_URL })
    const fromTmp = await roleManage({ action: 'addRef', id: role.id, tmpId: tmp.id })
    assert.equal(fromTmp.ok, true)
    assert.equal(fromTmp.source, 'tmpId')
    assert.equal(fromTmp.tmpId, tmp.id)
    assert.equal(fromTmp.role.refs.find((r) => r.id === fromTmp.refId).label, '上传参考图')
    assert.equal(fromTmp.role.refs.find((r) => r.id === fromTmp.refId).origin, 'upload')

    const localFile = path.join(scratch, '上传图.png')
    writeFileSync(localFile, PNG_1X1)
    const fromFile = await roleManage({ action: 'addRef', id: role.id, filePath: localFile, name: '本地图', primary: false })
    assert.equal(fromFile.ok, true)
    assert.equal(fromFile.source, 'filePath')
    assert.equal(fromFile.filePath, localFile)
    assert.equal(fromFile.role.refs.find((r) => r.id === fromFile.refId).label, '本地图')
    assert.equal(fromFile.role.refs.find((r) => r.id === fromFile.refId).primary, false)

    const historyId = 'hist-addref-1'
    writeHistoryOutput(historyId)
    const fromHistory = await roleManage({ action: 'addRef', id: role.id, historyId, primary: true })
    assert.equal(fromHistory.ok, true)
    assert.equal(fromHistory.source, 'history')
    assert.equal(fromHistory.historyId, historyId)
    const historyRef = fromHistory.role.refs.find((r) => r.id === fromHistory.refId)
    assert.equal(historyRef.label, '生成结果')
    assert.equal(historyRef.origin, 'generated')
    assert.equal(fromHistory.role.baseline.historyId, historyId)

    assert.equal(getRole(role.id).refs.length, before.refs.length + 4)
    assert.ok(dir)
  })
})

test('role_manage addRef validates sources, files and locked roles', async () => {
  await withRoot(async ({ scratch }) => {
    const role = createRole({ name: '校验参考角色', appearance: '黑发少年' })

    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id }),
      (e) => e.status === 400 && /需要 dataUrl \/ tmpId \/ filePath \/ historyId 之一/.test(e.message),
    )
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, dataUrl: PNG_DATA_URL, tmpId: 'ref-a' }),
      (e) => e.status === 400 && /只能传 dataUrl/.test(e.message),
    )
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, tmpId: 'ref-missing' }),
      (e) => e.status === 404 && /临时参考图不存在或已过期/.test(e.message),
    )
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, filePath: 'relative.png' }),
      (e) => e.status === 400 && /必须是绝对路径/.test(e.message),
    )
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, filePath: path.join(scratch, 'missing.png') }),
      (e) => e.status === 400 && /图片文件不存在/.test(e.message),
    )
    const badFile = path.join(scratch, 'not-image.txt')
    writeFileSync(badFile, 'this is not an image')
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, filePath: badFile }),
      (e) => e.status === 400 && /只支持 PNG \/ JPEG \/ WebP \/ GIF 图片/.test(e.message),
    )
    const bigFile = path.join(scratch, 'big.png')
    writeFileSync(bigFile, PNG_1X1)
    truncateSync(bigFile, MAX_REF_BYTES + 1)
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, filePath: bigFile }),
      (e) => e.status === 413 && /不能超过 30MB/.test(e.message),
    )
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, dataUrl: 'not-a-data-url' }),
      (e) => e.status === 400,
    )
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: 'role-missing', dataUrl: PNG_DATA_URL }),
      (e) => e.status === 404 && /角色不存在/.test(e.message),
    )
    updateRole(role.id, { status: '已锁定' })
    await assert.rejects(
      () => roleManage({ action: 'addRef', id: role.id, dataUrl: PNG_DATA_URL }),
      (e) => e.status === 409 && /角色已锁定/.test(e.message),
    )
    assert.equal(getRole(role.id).refs.length, 0)
  })
})

test('role_manage refreshes cold DSH credentials before role generation preview', async () => {
  await withRoot(async () => {
    const prevEnv = process.env.ARK_API_KEY
    delete process.env.ARK_API_KEY
    const calls = []
    const credentials = {
      async resolve(name) {
        calls.push(name)
        return { value: 'cold-start-key-1234', source: 'test-store' }
      },
      async set() {},
      async unset() {},
    }
    updateConfig({
      presets: [{
        id: 'preset-ark-seedream', name: 'DSH 冷启动预设', providerId: 'ark-seedream',
        baseUrl: 'https://example.test/api/v3', model: 'ep-cold-test', apiKey: '', apiKeyEnv: 'ARK_API_KEY',
      }],
      defaults: { agentConfirmBeforeGenerate: true },
    })
    resetCredentialBinding()
    const tools = []
    const effects = []
    const ctx = {
      credentials,
      get(name) { return name === 'credentials' ? credentials : null },
      effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
      tools: { register(def) { tools.push(def); return () => {} } },
      webServer: { register() { return () => {} } },
      logger: { info() {}, warn() {}, error() {} },
    }
    try {
      apply(ctx)
      const role = createRole({ name: '冷启动角色', appearance: '银发少女' })
      const tool = tools.find((item) => item.name === 'role_manage')
      assert.ok(tool)
      calls.length = 0
      const pending = JSON.parse(await tool.execute({
        action: 'generate', id: role.id, kind: 'portrait', presetId: 'preset-ark-seedream',
      }, {}))
      assert.equal(pending.pending, true)
      assert.ok(pending.confirmToken)
      assert.ok(calls.includes('ARK_API_KEY'), 'role_manage 应在生成前刷新 DSH 凭据')
      assert.doesNotMatch(JSON.stringify(pending), /请先填写 API Key/)
    } finally {
      for (const dispose of effects.reverse()) {
        try { dispose() } catch { /* ignore */ }
      }
      resetCredentialBinding()
      if (prevEnv === undefined) delete process.env.ARK_API_KEY
      else process.env.ARK_API_KEY = prevEnv
    }
  })
})

test('role_manage schema and character skill expose addRef workflow', () => {
  const params = indexTest.ROLE_MANAGE_PARAMS
  assert.ok(params.properties.action.enum.includes('addRef'))
  for (const key of ['dataUrl', 'tmpId', 'filePath']) {
    assert.equal(params.properties[key].type, 'string')
  }
  const skill = skillsTest.CREATIVE_SKILLS.find((item) => item.name === 'iwb-character-sheet')
  assert.ok(skill)
  assert.match(skill.content, /role_manage\(addRef/)
  assert.match(skill.content, /不要读取插件源码/)
  assert.match(indexTest.WORKFLOW_GUIDANCE, /role_manage\(addRefFromHistory\)/)
  assert.match(indexTest.WORKFLOW_GUIDANCE, /不要为了确认能力阅读插件源码/)
  assert.match(indexTest.WORKFLOW_GUIDANCE, /不要额外调用 image_review/)
  assert.match(skill.content, /不要主动追加评图/)
  assert.doesNotMatch(skill.content, /使用 image_review 评图（传入 roleId）/)
  assert.equal(params.properties.includeDetails.type, 'boolean')
})
