import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { roleAssist, roleAssistStatus, __test as roleAssistTest } from '../lib/role-assist.js'
import { addRoleRef, createRole } from '../lib/roles.js'
import { createHandler } from '../lib/http.js'
import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function mockContext(output, extra = {}) {
  const calls = []
  const saved = []
  const llm = {
    async resolveModelInfo() {
      return extra.modelInfo || { inputModalities: ['text', 'image'] }
    },
    stream(options) {
      calls.push(options)
      return (async function* () {
        if (extra.chunks) {
          for (const chunk of extra.chunks) yield chunk
          return
        }
        yield { type: 'text-delta', index: 0, text: output }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const attachments = extra.noAttachments ? undefined : {
    async saveImage(input) {
      saved.push(input)
      return {
        attachmentId: 'att-' + saved.length,
        mediaType: input.mediaType,
        bytes: input.data.byteLength,
        width: 1,
        height: 1,
        name: input.name,
      }
    },
  }
  return {
    calls,
    saved,
    ctx: {
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') {
          return { currentSelection() { return { provider: 'deepseek-official', model: 'deepseek-vision' } } }
        }
        if (name === 'attachments') return attachments
        return undefined
      },
    },
  }
}

test('role AI status exposes vision support and refine works with text-only models', async () => {
  const status = await roleAssistStatus(mockContext('x').ctx)
  assert.equal(status.available, true)
  assert.equal(status.visionAvailable, true)
  assert.equal(status.model, 'deepseek-official/deepseek-vision')

  const textOnly = await roleAssistStatus(mockContext('x', { modelInfo: { inputModalities: ['text'] } }).ctx)
  assert.equal(textOnly.available, true)
  assert.equal(textOnly.visionAvailable, false)
  assert.match(textOnly.visionReason, /不支持图片/)

  const noAttachments = await roleAssistStatus(mockContext('x', { noAttachments: true }).ctx)
  assert.equal(noAttachments.visionAvailable, false)
  assert.match(noAttachments.visionReason, /附件服务/)

  const missing = await roleAssistStatus({})
  assert.equal(missing.available, false)
  assert.equal(missing.visionAvailable, false)

  const mock = mockContext('```json\n{"appearance":"银发红瞳的少女，齐肩直发，左耳银色耳坠","hair":"银白色齐肩直发","notes":"根据已有设定补全"}\n```', { noAttachments: true })
  const result = await roleAssist(mock.ctx, {
    action: 'refine',
    fields: { name: '霜蓝', appearance: '银发红瞳的少女' },
    focus: '一致性测试问题：发型变化',
  })
  assert.equal(result.ok, true)
  assert.equal(result.action, 'refine')
  assert.match(result.fields.appearance, /银发红瞳/)
  assert.equal(result.fields.hair, '银白色齐肩直发')
  assert.equal(result.notes, '根据已有设定补全')
  assert.equal(result.usedImages, 0)
  const call = mock.calls[0]
  assert.equal(call.messages[0].content.length, 1)
  assert.match(call.messages[0].content[0].text, /霜蓝/)
  assert.match(call.messages[0].content[0].text, /一致性测试问题：发型变化/)
  assert.match(call.messages[0].content[0].text, /不要默认写成女性/)
  assert.match(call.system, /只写人物本体/)
  assert.match(call.system, /不能默认女性/)
  assert.match(call.messages[0].content[0].text, /本次不读取参考图/)
  assert.doesNotMatch(call.messages[0].content[0].text, /当前没有参考图/)
})

test('role refine keeps an all-empty JSON response out of the appearance field', async () => {
  const raw = '{"appearance":"","face":"","hair":"","eyes":"","body":"","signature":"","defaultOutfit":"","notes":"未提供参考图与具体特征描述，未作推测。"}'
  const parsed = roleAssistTest.parseModelOutput(raw, 'refine')
  assert.deepEqual(parsed.fields, {})
  assert.match(parsed.notes, /未作推测/)
  assert.equal(roleAssistTest.parseModelOutput('{broken json', 'refine'), null)

  const mock = mockContext(raw, { noAttachments: true })
  const result = await roleAssist(mock.ctx, {
    action: 'refine',
    fields: { name: '测试角色B' },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.fields, {})
  assert.match(result.notes, /未作推测/)
})

test('role change action writes the requested modification instead of repeating old setting', async () => {
  const mock = mockContext('{"hair":"紫色双马尾配黑色蝴蝶结","notes":"已按本次要求改写"}', { noAttachments: true })
  const result = await roleAssist(mock.ctx, {
    action: 'change',
    field: 'hair',
    fields: { name: '测试角色A', hair: '银灰色中分长发' },
    focus: '用户本次希望把这个元素改为：紫色双马尾',
  })
  assert.equal(result.ok, true)
  assert.equal(result.action, 'change')
  assert.deepEqual(result.fields, { hair: '紫色双马尾配黑色蝴蝶结' })
  const call = mock.calls[0]
  assert.equal(call.system, roleAssistTest.ROLE_CHANGE_SYSTEM)
  assert.match(call.system, /不要复述旧设定/)
  assert.match(call.messages[0].content[0].text, /用户本次希望把这个元素改为：紫色双马尾/)
  assert.match(call.messages[0].content[0].text, /不要复述当前设定/)
  assert.match(call.messages[0].content[0].text, /\{"hair":"\.\.\."/)

  await assert.rejects(
    roleAssist(mock.ctx, { action: 'change', fields: { hair: 'x' } }),
    (e) => e.status === 400 && /需要指定字段/.test(e.message),
  )
})

test('role extract sends reference images through DSH attachments and parses fields', async () => {
  const mock = mockContext('{"appearance":"银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠","face":"鹅蛋脸，眼尾微挑","hair":"银白色齐肩直发，薄刘海","eyes":"红瞳","body":"身形纤细","signature":"左耳银色耳坠","defaultOutfit":"白色衬衫配深色背带裙","notes":"参考图清晰"}')
  const result = await roleAssist(mock.ctx, {
    action: 'extract',
    fields: { name: '霜蓝', locks: ['face', 'hair'], appearance: '旧描述' },
    refs: [{ dataUrl, name: 'front.png', primary: true }],
    focus: '一致性测试问题：脸型漂移',
  })
  assert.equal(result.ok, true)
  assert.equal(result.action, 'extract')
  assert.equal(result.usedImages, 1)
  assert.equal(mock.saved.length, 1)
  assert.equal(mock.saved[0].mediaType, 'image/png')
  assert.equal(mock.saved[0].name, 'front.png')
  const content = mock.calls[0].messages[0].content
  assert.equal(content.length, 2)
  assert.equal(content[1].type, 'image')
  assert.equal(content[1].attachment.attachmentId, 'att-1')
  assert.match(content[0].text, /已有角色设定/)
  assert.match(content[0].text, /角色名称：霜蓝/)
  assert.match(content[0].text, /旧描述/)
  assert.match(content[0].text, /脸型漂移/)
  assert.match(content[0].text, /按参考图判断，不能默认写成女性/)
  assert.equal(result.fields.face, '鹅蛋脸，眼尾微挑')
  assert.equal(result.fields.defaultOutfit, '白色衬衫配深色背带裙')
  assert.equal(result.notes, '参考图清晰')
})

test('role extract reads existing role reference images when roleId is supplied', async () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '已有角色', appearance: '黑发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const mock = mockContext('{"appearance":"黑发少女，深色瞳，冷淡气质","face":"鹅蛋脸","notes":"从角色参考图提取"}')
    const result = await roleAssist(mock.ctx, {
      action: 'extract',
      roleId: role.id,
      fields: { name: role.name },
    })
    assert.equal(result.ok, true)
    assert.equal(result.usedImages, 1)
    assert.equal(mock.saved.length, 1)
    assert.equal(mock.saved[0].name, '头像')
  } finally { cleanupRoot(dir) }
})

test('role assistant field target only returns the requested field', async () => {
  const mock = mockContext('{"hair":"银白色齐肩直发，薄刘海","face":"不应返回"}', { noAttachments: true })
  const result = await roleAssist(mock.ctx, {
    action: 'refine',
    field: 'hair',
    fields: { name: '霜蓝', appearance: '银发少女', hair: '银发' },
    focus: '只润色发型',
  })
  assert.equal(result.field, 'hair')
  assert.deepEqual(result.fields, { hair: '银白色齐肩直发，薄刘海' })
  const text = mock.calls[0].messages[0].content[0].text
  assert.match(text, /本次只处理字段/)
  assert.match(text, /发型\/发色/)
  assert.match(text, /\{"hair":"\.\.\."/)

  await assert.rejects(
    roleAssist(mock.ctx, { action: 'refine', field: 'bad', fields: { hair: 'x' } }),
    (e) => e.status === 400 && /不支持的角色 AI 字段/.test(e.message),
  )
})

test('role assistant rejects missing model, missing vision, missing image and invalid output', async () => {
  await assert.rejects(
    roleAssist({}, { action: 'refine', fields: { appearance: '银发少女' } }),
    (e) => e.status === 503 && /没有可用的对话模型/.test(e.message),
  )

  const textOnly = mockContext('{"appearance":"x"}', { modelInfo: { inputModalities: ['text'] } })
  await assert.rejects(
    roleAssist(textOnly.ctx, { action: 'extract', refs: [{ dataUrl }] }),
    (e) => e.status === 503 && /不支持图片/.test(e.message),
  )

  const noImage = mockContext('{"appearance":"x"}')
  await assert.rejects(
    roleAssist(noImage.ctx, { action: 'extract', fields: {} }),
    (e) => e.status === 400 && /参考图/.test(e.message),
  )

  const invalid = mockContext('not json')
  await assert.rejects(
    roleAssist(invalid.ctx, { action: 'extract', refs: [{ dataUrl }] }),
    (e) => e.status === 502 && /没有返回可用/.test(e.message),
  )

  const parsed = roleAssistTest.parseModelOutput('```json\n{"appearance":"银发少女","notes":"整理完成"}\n```', 'refine')
  assert.equal(parsed.fields.appearance, '银发少女')
  assert.equal(roleAssistTest.parseModelOutput('纯文本润色结果', 'refine').fields.appearance, '纯文本润色结果')
})

test('role assist and prompt preview are exposed over HTTP', async () => {
  const dir = makeTempRoot()
  const mock = mockContext('{"appearance":"银发红瞳的少女，齐肩直发","face":"鹅蛋脸","notes":"已整理"}', { noAttachments: true })
  const handler = createHandler(mock.ctx)
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const res = await fetch(`${base}/api/image-workbench/roles/assist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'refine', fields: { name: '霜蓝', appearance: '银发少女' } }),
    })
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.equal(data.ok, true)
    assert.equal(data.fields.face, '鹅蛋脸')

    const previewRes = await fetch(`${base}/api/image-workbench/roles/prompt-preview`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fields: { appearance: '银发少女', face: '鹅蛋脸', locks: ['face'] } }),
    })
    assert.equal(previewRes.status, 200)
    const preview = await previewRes.json()
    assert.equal(preview.ok, true)
    assert.match(preview.identity, /脸型\/五官：鹅蛋脸/)
    assert.match(preview.identity, /必须保持：脸型\/五官/)
    assert.doesNotMatch(preview.identity, /必须保持：[^；]*发型/)
    assert.equal(preview.maxChars, 600)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})
