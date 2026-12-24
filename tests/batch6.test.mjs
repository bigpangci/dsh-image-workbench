import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import {
  getWorkbenchContext, previewWorkbenchDraft, setWorkbenchContext, undoWorkbenchDraft,
  updateWorkbenchDraft, workbenchContextText, __resetContextForTest,
} from '../lib/context.js'
import { workbenchDraftUpdateTool } from '../lib/creative-tools.js'
import { createHandler } from '../lib/http.js'
import { createRole } from '../lib/roles.js'
import {
  getPreferences, getPreferencesLoadWarning, preferencesPath, preferencesSummaryText,
  updatePreferences, __resetPreferencesCacheForTest,
} from '../lib/preferences.js'
import { creativeChat, refinePrompt } from '../lib/prompt-assist.js'
import { workbenchRoot } from '../lib/paths.js'
import { draftChangeTouchesRefs, draftChangeTouchesRoles, slotsFromContextRefs } from '../src/client/workbench/AgentDraftRefs.js'
import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function mockModelContext(output) {
  const calls = []
  const llm = {
    stream(options) {
      calls.push(options)
      return (async function* () {
        yield { type: 'text-delta', index: 0, text: output }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  return {
    calls,
    ctx: {
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'deepseek-account', model: 'deepseek-flash' } } }
        return undefined
      },
    },
  }
}

test('Agent draft preview/apply/undo supports precise reference operations', () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    const role = createRole({
      name: '银发少女',
      appearance: '银发红瞳',
      refs: [{ dataUrl, label: '正面', refRole: '脸部', primary: true }],
    })
    setWorkbenchContext({
      workspace: 'create', mode: 'character', prompt: '角色在雨夜街道',
      refs: [{ type: 'history', role: 'character', historyId: 'old-h', index: 0, label: '旧角色图' }],
    }, 'draft-sess')
    const before = getWorkbenchContext('draft-sess')
    const preview = workbenchDraftUpdateTool({
      action: 'preview',
      refOps: [{ op: 'replace', slot: 'character', ref: { type: 'role', roleId: role.id } }],
    }, 'draft-sess')
    assert.equal(preview.previewOnly, true)
    assert.equal(preview.diff.refs.removed[0].historyId, 'old-h')
    assert.equal(preview.diff.refs.added[0].roleId, role.id)
    assert.equal(preview.draft.refs[0].roleId, role.id)
    assert.equal(preview.draft.refs[0].roleMain, true)
    assert.deepEqual(preview.draft.selectedRoleIds, [role.id])
    assert.equal(getWorkbenchContext('draft-sess').refs[0].historyId, 'old-h')
    assert.equal(getWorkbenchContext('draft-sess').draftRevision, before.draftRevision)

    const applied = workbenchDraftUpdateTool({
      refOps: [{ op: 'replace', slot: 'character', ref: { type: 'role', roleId: role.id } }],
    }, 'draft-sess')
    assert.equal(applied.ok, true)
    assert.equal(applied.action, 'apply')
    assert.equal(applied.undoAvailable, true)
    assert.match(applied.message, /新增角色/)
    assert.match(applied.message, /移除角色/)
    assert.equal(getWorkbenchContext('draft-sess').refs[0].refId, role.refs[0].id)
    assert.equal(getWorkbenchContext('draft-sess').refs[0].roleMain, true)

    const removed = updateWorkbenchDraft({
      refOps: [{ op: 'remove', uid: `role:${role.id}:${role.refs[0].id}` }],
    }, 'draft-sess')
    assert.equal(removed.refs.length, 0)
    assert.ok(removed.draftChange.conflicts.some((c) => c.code === 'missing_required_slot'))
    assert.match(removed.draftChange.summary, /冲突提示/)

    const undone = workbenchDraftUpdateTool({ action: 'undo' }, 'draft-sess')
    assert.equal(undone.action, 'undo')
    assert.equal(undone.undone, true)
    assert.equal(getWorkbenchContext('draft-sess').refs[0].roleId, role.id)
    assert.equal(undone.diff.kind, 'undo')
    assert.equal(getWorkbenchContext('draft-sess').draftChange.kind, 'undo')

    const role2 = createRole({
      name: '蓝发少女', appearance: '蓝发蓝瞳',
      refs: [{ dataUrl, label: '正面', refRole: '脸部', primary: true }],
    })
    const added = updateWorkbenchDraft({
      refOps: [
        { op: 'add', slot: 'character', ref: { type: 'role', roleId: role2.id } },
        { op: 'set_main_role', roleId: role2.id },
      ],
    }, 'draft-sess')
    const r1 = added.refs.find((r) => r.roleId === role.id)
    const r2 = added.refs.find((r) => r.roleId === role2.id)
    assert.equal(r2.roleMain, true)
    assert.equal(r1.roleMain, false)
    assert.match(added.draftChange.summary, /主角调整为/)
    assert.equal(undoWorkbenchDraft('draft-sess').refs.some((r) => r.roleId === role2.id), false)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('Agent draft conflicts detect required slots, unsupported slots and wardrobe outfit risk', () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    setWorkbenchContext({ mode: 'edit', prompt: '改背景', refs: [] }, 'conflict-sess')
    const missing = previewWorkbenchDraft({ prompt: '改背景为海边' }, 'conflict-sess')
    assert.ok(missing.diff.conflicts.some((c) => c.code === 'missing_required_slot'))
    assert.throws(() => previewWorkbenchDraft({
      refOps: [{ op: 'add', slot: 'pose', ref: { type: 'upload', tmpId: 'tmp-1' } }],
    }, 'conflict-sess'), (e) => e.status === 400 && /不支持槽位/.test(e.message))
    setWorkbenchContext({
      mode: 'edit', prompt: '改背景',
      refs: [{ type: 'upload', role: 'base', tmpId: 'base-1' }],
    }, 'conflict-sess')
    assert.throws(() => previewWorkbenchDraft({
      refOps: [{ op: 'add', slot: 'base', ref: { type: 'upload', tmpId: 'base-2' } }],
    }, 'conflict-sess'), (e) => e.status === 400 && /只能有一张/.test(e.message))

    const role = createRole({ name: '默认衣角色', defaultOutfit: '红色长裙', appearance: '黑发' })
    setWorkbenchContext({
      mode: 'wardrobe', prompt: '保持默认服饰不变',
      selectedRoleIds: [role.id],
      refs: [
        { type: 'upload', role: 'base', tmpId: 'base-r' },
        { type: 'upload', role: 'outfit', tmpId: 'outfit-r' },
      ],
    }, 'conflict-sess')
    const outfitRisk = previewWorkbenchDraft({ requirement: '保持默认服饰不变，只换外套' }, 'conflict-sess')
    assert.ok(outfitRisk.diff.conflicts.some((c) => c.code === 'wardrobe_default_outfit'))
    assert.match(outfitRisk.diff.summary, /冲突提示/)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('global preferences persist, expose HTTP endpoints and inject into prompt/chat context', async () => {
  const dir = makeTempRoot()
  const handler = createHandler({})
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    __resetPreferencesCacheForTest()
    const saved = updatePreferences({
      defaultStyle: 'film', avoid: '文字、水印', lighting: '暖色侧逆光',
      color: '低饱和暖调', negativeFeedback: '不要过度磨皮',
    })
    assert.equal(saved.defaultStyle, 'film')
    assert.equal(existsSync(preferencesPath()), true)
    assert.match(preferencesSummaryText(saved), /默认画风：film/)
    assert.match(preferencesSummaryText(saved), /避免元素：文字、水印/)

    const got = await fetch(`${base}/api/image-workbench/preferences`).then((r) => r.json())
    assert.equal(got.preferences.defaultStyle, 'film')
    const put = await fetch(`${base}/api/image-workbench/preferences`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ lighting: '自然柔光' }),
    }).then((r) => r.json())
    assert.equal(put.preferences.lighting, '自然柔光')
    assert.equal(put.preferences.defaultStyle, 'film')
    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.equal(state.preferences.defaultStyle, 'film')
    assert.equal(state.preferences.lighting, '自然柔光')

    setWorkbenchContext({ mode: 'free', prompt: '雨夜街头', refs: [] }, 'pref-sess')
    const contextText = workbenchContextText('pref-sess')
    assert.match(contextText, /"defaultStyle": "film"/)
    assert.match(contextText, /不要过度磨皮/)

    const mock = mockModelContext('{"prompt":"雨夜街头，暖色侧逆光下的胶片写真","notes":"已遵循长期偏好"}')
    const refined = await refinePrompt(mock.ctx, { mode: 'free', prompt: '雨夜街头', style: 'film' })
    assert.equal(refined.ok, true)
    assert.match(mock.calls[0].system, /用户长期偏好/)
    assert.match(mock.calls[0].system, /文字、水印/)
    const userText = mock.calls[0].messages[0].content[0].text
    assert.match(userText, /用户长期偏好/)
    assert.match(userText, /低饱和暖调/)
    const chat = await creativeChat(mock.ctx, {
      mode: 'free', prompt: '雨夜街头',
      messages: [{ role: 'user', content: '给我几个方向' }],
    })
    assert.equal(chat.ok, true)
    assert.match(mock.calls[1].system, /用户长期偏好/)
    assert.match(mock.calls[1].system, /暖色侧逆光|自然柔光/)

    writeFileSync(preferencesPath(), '{broken preferences')
    __resetPreferencesCacheForTest()
    const fallback = getPreferences()
    assert.equal(fallback.defaultStyle, '')
    assert.match(getPreferencesLoadWarning(), /全局偏好文件无法读取或解析/)
    assert.ok(readdirSync(workbenchRoot()).some((name) => name.startsWith('preferences.json.corrupt-')))
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    __resetPreferencesCacheForTest()
    cleanupRoot(dir)
  }
})

test('context refs rebuild client slots with existing paths and role-main state', () => {
  const roles = [{
    id: 'role-a', name: '银发少女',
    refs: [{ id: 'ref-a', label: '正面', refRole: '脸部', primary: true }],
  }]
  const refs = [
    { uid: `role:role-a:ref-a`, type: 'role', role: 'character', roleId: 'role-a', refId: 'ref-a', roleMain: true, label: '正面' },
    { uid: 'library:outfits:o1', type: 'library', role: 'outfit', category: 'outfits', id: 'o1', file: '01.png', name: '红裙' },
    { uid: 'history:h1:0', type: 'history', role: 'pose', historyId: 'h1', index: 0, name: '姿势图' },
    { uid: 'upload:t1', type: 'upload', role: 'scene', tmpId: 't1', name: '场景',
      annotation: true, annotationSource: { type: 'history', historyId: 'h2', index: 1 } },
  ]
  const currentSlots = {
    character: [{ uid: `role:role-a:ref-a`, type: 'role', roleId: 'role-a', refId: 'ref-a', path: '/custom/existing-role.png', roleMain: true }],
    library: [], outfit: [], pose: [], scene: [], prop: [], extra: [], base: [],
  }
  const slots = slotsFromContextRefs(refs, { roles, currentSlots, modeDef: { slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'] }, maxRefs: 10 })
  assert.equal(slots.character[0].path, '/custom/existing-role.png')
  assert.equal(slots.character[0].roleMain, true)
  assert.equal(slots.outfit[0].path, '/api/image-workbench/file?lib=outfits&id=o1&f=01.png')
  assert.match(slots.pose[0].path, /h=h1&i=0/)
  assert.match(slots.scene[0].path, /tmp=t1/)
  assert.equal(slots.scene[0].annotation, true)
  assert.deepEqual(slots.scene[0].annotationSource, refs[3].annotationSource)
  const change = { kind: 'agent', refs: { added: [], removed: [{}], moved: [] }, fields: [{ field: 'selectedRoleIds' }] }
  assert.equal(draftChangeTouchesRefs(change), true)
  assert.equal(draftChangeTouchesRoles(change), true)
  assert.equal(draftChangeTouchesRefs({ kind: 'agent', fields: [{ field: 'prompt' }] }), false)
})
