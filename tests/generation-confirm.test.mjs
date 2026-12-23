import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'

import {
  PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob,
} from './helpers.mjs'
import { getConfig, updateConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { __peekConfirmation } from '../lib/confirmations.js'
import { getJob } from '../lib/engine.js'
import { readHistory } from '../lib/history.js'
import { addRoleRef, createRole, getRole, updateRole } from '../lib/roles.js'
import { saveTempRef, tempRefFile } from '../lib/refs.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

async function withMock(fn) {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ mock, base })
  } finally {
    await new Promise((resolve) => server.close(resolve))
    await mock.close()
    cleanupRoot(dir)
  }
}

function postJson(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
}

test('workbench preview binds exact prompt and jobs/history retain it', async () => {
  await withMock(async ({ mock, base }) => {
    const longPrompt = '窗边的猫在午后阳光下睡觉，'.repeat(30)
    const body = {
      mode: 'free',
      prompt: longPrompt,
      requirement: '保持暖色调，不要添加文字',
      aspect: '1:1',
      resolution: '2K',
      count: 2,
    }
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, body).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.ok(preview.confirmToken)
    assert.equal(preview.preview.count, 2)
    assert.equal(preview.preview.compacted, true)
    assert.ok(preview.preview.fullPrompt.length > preview.preview.apiPrompt.length)
    assert.ok(preview.preview.fullPrompt.includes('保持暖色调'))
    assert.ok(preview.preview.apiPrompt.includes('保持暖色调'))

    const unconfirmed = await postJson(`${base}/api/image-workbench/workbench/generate`, body)
    assert.equal(unconfirmed.status, 409)

    const started = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken }).then((r) => r.json())
    assert.equal(started.ok, true)
    assert.equal(started.prompt, preview.preview.apiPrompt)
    const reuse = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken })
    assert.equal(reuse.status, 409)

    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.prompt, longPrompt)
    assert.equal(job.fullPrompt, preview.preview.fullPrompt)
    assert.equal(job.apiPrompt, preview.preview.apiPrompt)
    assert.equal(job.prompts.length, 2)
    assert.equal(job.prompts.every((p) => p.apiPrompt === preview.preview.apiPrompt && p.fullPrompt === preview.preview.fullPrompt), true)
    assert.equal(mock.requests.length, 2)
    assert.equal(mock.requests.every((r) => r.body.prompt === preview.preview.apiPrompt), true)

    const records = readHistory(10).filter((r) => r.status === 'done')
    assert.equal(records.length, 2)
    assert.equal(records.every((r) => r.fullPrompt === preview.preview.fullPrompt && r.apiPrompt === preview.preview.apiPrompt && r.prompt === longPrompt), true)
  })
})

test('role consistency preview lists every prompt and results retain full prompts', async () => {
  await withMock(async ({ mock, base }) => {
    const role = createRole({
      name: '测试角色',
      appearance: '银发红瞳的少女',
      fixed: '红瞳不可改变',
      face: '鹅蛋脸',
    })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })

    const preview = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/consistency/preview`, {}).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.ok(preview.confirmToken)
    assert.equal(preview.preview.kind, 'role-consistency')
    assert.equal(preview.preview.count, 2)
    assert.equal(preview.preview.prompts.length, 2)
    assert.ok(preview.preview.prompts.every((p) => p.apiPrompt.includes('红瞳不可改变') && p.apiPrompt.includes('角色一致性测试')))
    assert.ok(preview.preview.prompts[0].apiPrompt.includes('半身肖像'))
    assert.ok(preview.preview.prompts[1].apiPrompt.includes('雨夜城市街道'))

    const unconfirmed = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/consistency`, {})
    assert.equal(unconfirmed.status, 409)

    const started = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/consistency`, { confirmToken: preview.confirmToken }).then((r) => r.json())
    assert.equal(started.ok, true)
    assert.equal(started.prompts.length, 2)
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.prompts.length, 2)
    assert.equal(job.prompts[0].apiPrompt, preview.preview.prompts[0].apiPrompt)
    assert.equal(job.prompts[1].apiPrompt, preview.preview.prompts[1].apiPrompt)
    assert.equal(mock.requests.length, 2)

    const updated = getRole(role.id)
    assert.equal(updated.consistency.results.length, 2)
    assert.equal(updated.consistency.results.every((r) => r.fullPrompt && r.apiPrompt), true)
    assert.equal(updated.consistency.results[0].apiPrompt, preview.preview.prompts[0].apiPrompt)
    assert.equal(updated.consistency.results[1].apiPrompt, preview.preview.prompts[1].apiPrompt)
  })
})

test('confirmation tokens store reference ids instead of base64 plans', async () => {
  await withMock(async ({ mock, base }) => {
    const tmp = saveTempRef({ name: 'ref.png', dataUrl })
    const body = {
      mode: 'edit',
      prompt: '把背景换成海边',
      refs: [{ type: 'upload', tmpId: tmp.id, role: 'base', label: '原图' }],
      aspect: '1:1',
      resolution: '1K',
    }
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, body).then((r) => r.json())
    assert.equal(preview.ok, true)
    const peek = __peekConfirmation(preview.confirmToken)
    assert.ok(peek)
    const stored = JSON.stringify(peek.payload)
    assert.equal(stored.includes('data:image/'), false)
    assert.ok(stored.includes(tmp.id))
    assert.equal(mock.requests.length, 0)

    const started = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken }).then((r) => r.json())
    assert.equal(started.ok, true)
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(mock.requests.length, 1)
    assert.ok(mock.requests[0].body.image.startsWith('data:image/png;base64,'))
    assert.equal(job.apiPrompt, preview.preview.apiPrompt)
  })
})

test('confirmation rejects stale role prompt when role changes before confirm', async () => {
  await withMock(async ({ mock, base }) => {
    const role = createRole({ name: '变化角色', appearance: '银发少女' })
    const preview = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate/preview`, {
      kind: 'portrait',
    }).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.ok(preview.preview.apiPrompt.includes('银发少女'))

    updateRole(role.id, { appearance: '黑发少女' }, '测试修改')
    const stale = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate`, {
      kind: 'portrait', confirmToken: preview.confirmToken,
    })
    assert.equal(stale.status, 409)
    const body = await stale.json()
    assert.match(body.error, /已变化/)
    assert.equal(mock.requests.length, 0)
  })
})

test('confirmation carries one-off element changes through preview and confirm', async () => {
  await withMock(async ({ mock, base }) => {
    const role = createRole({ name: '元素确认', appearance: '银发角色', hair: '银白长发' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const preview = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate/preview`, {
      kind: 'portrait',
      elementChanges: { hair: '黑色短发' },
    }).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.equal(preview.preview.elementChanges.hair, '黑色短发')
    assert.ok(preview.preview.apiPrompt.includes('发型/发色：黑色短发'))
    assert.equal(mock.requests.length, 0)

    const started = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate`, {
      kind: 'portrait', elementChanges: { hair: '黑色短发' }, confirmToken: preview.confirmToken,
    }).then((r) => r.json())
    assert.equal(started.ok, true)
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.ok(mock.requests[0].body.prompt.includes('发型/发色：黑色短发'))
    assert.equal(getRole(role.id).hair, '银白长发')
  })
})

test('confirmation freezes resolved defaults and rejects pricing or model drift', async () => {
  await withMock(async ({ mock, base }) => {
    configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
    const body = { mode: 'free', prompt: '冻结快照', aspect: '1:1' }
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, body).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.equal(preview.preview.resolution, '1K')
    const cfg = getConfig()
    updateConfig({ defaults: { ...cfg.defaults, resolution: '2K', watermark: true } })
    const started = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken }).then((r) => r.json())
    assert.equal(started.ok, true)
    const job = await waitForJob(getJob, started.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.resolution, '1K')
    assert.equal(mock.requests[0].body.size, '1K')
    assert.equal(mock.requests[0].body.watermark, false)
    assert.equal(readHistory(10).find((r) => r.id === job.items[0].historyId)?.watermark, false)
  })

  await withMock(async ({ mock, base }) => {
    configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, {
      mode: 'free', prompt: '单价变化', aspect: '1:1', resolution: '1K',
    }).then((r) => r.json())
    const cfg = getConfig()
    updateConfig({ presets: cfg.presets.map((p) => ({ ...p, pricePerImage: 3 })) })
    const stale = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken })
    assert.equal(stale.status, 409)
    assert.match((await stale.json()).error, /单价|已变化/)
    assert.equal(mock.requests.length, 0)
  })

  await withMock(async ({ mock, base }) => {
    configureMockProvider(mock.baseUrl)
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, {
      mode: 'free', prompt: '模型变化', aspect: '1:1', resolution: '1K',
    }).then((r) => r.json())
    const cfg = getConfig()
    updateConfig({ presets: cfg.presets.map((p) => ({ ...p, model: 'other-model' })) })
    const stale = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken })
    assert.equal(stale.status, 409)
    assert.match((await stale.json()).error, /模型已变化/)
    assert.equal(mock.requests.length, 0)
  })
})

test('confirmation rejects reference content changed after preview', async () => {
  await withMock(async ({ mock, base }) => {
    const tmp = saveTempRef({ name: 'ref.png', dataUrl })
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, {
      mode: 'edit',
      prompt: '改写背景',
      refs: [{ type: 'upload', tmpId: tmp.id, role: 'base', label: '原图' }],
      aspect: '1:1',
      resolution: '1K',
    }).then((r) => r.json())
    assert.equal(preview.ok, true)
    const file = tempRefFile(tmp.id)
    assert.ok(file)
    writeFileSync(file, Buffer.concat([PNG_1X1, Buffer.from([7])]))
    const stale = await postJson(`${base}/api/image-workbench/workbench/generate`, { confirmToken: preview.confirmToken })
    assert.equal(stale.status, 409)
    assert.match((await stale.json()).error, /参考图内容或顺序已变化/)
    assert.equal(mock.requests.length, 0)
  })
})

test('confirmation tokens are scoped to their generation kind', async () => {
  await withMock(async ({ base }) => {
    const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, {
      mode: 'free', prompt: '作用域测试',
    }).then((r) => r.json())
    const role = createRole({ name: '作用域角色', appearance: '黑发' })
    const wrong = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/generate`, {
      kind: 'portrait', confirmToken: preview.confirmToken,
    })
    assert.equal(wrong.status, 400)
    const body = await wrong.json()
    assert.match(body.error, /类型不匹配/)
  })
})
