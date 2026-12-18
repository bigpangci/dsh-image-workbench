import test from 'node:test'
import assert from 'node:assert/strict'
import { CATS, MODE_ORDER, SLOT_ORDER, STYLE_PRESETS, assetUseTargetOf, isSelectableMode } from '../src/client/shared/constants.js'
import { activeRefsOf, emptySlots, refPayload } from '../src/client/shared/slots.js'
import { aspectBox, baselineRefRoleForPrompt, clipText, groupLibraryItems, outfitSummaryOf, roleUsageOfRecord, roleUsageText } from '../src/client/shared/format.js'
import { emptyProjectDraft, projectDraftOf, projectPayloadOf, shotCandidateIdsOf, shotStageOf } from '../src/client/shared/project-model.js'
import { formatBytes, providerConfigPatch, providerDraftConfig } from '../src/client/shared/config-model.js'
import { historyImagePath, libraryPath, roleRefPath } from '../src/client/shared/paths.js'
import {
  applyRolePlanToSlots,
  captureRolePlanFromSlots,
  normalizeLocksClient,
  roleLifecycleOf,
  roleRefTypeOfClient,
  roleToDraft,
  sanitizeRolePlans,
  smartRoleRefsClient,
  sortedRoleRefsClient,
} from '../src/client/roles/role-model.js'

test('client mode order hides legacy sheet mode and renames the white-background style preset', () => {
  assert.deepEqual(MODE_ORDER, ['free', 'edit', 'wardrobe', 'character', 'pose'])
  assert.equal(isSelectableMode('sheet'), false)
  assert.equal(isSelectableMode('free'), true)
  assert.equal(isSelectableMode('style'), true)
  const preset = STYLE_PRESETS.find((x) => x.value === 'sheet')
  assert.equal(preset.label, '白底全身展示')
  assert.deepEqual(assetUseTargetOf('outfits'), { mode: 'wardrobe', slot: 'outfit' })
  assert.deepEqual(assetUseTargetOf('poses'), { mode: 'pose', slot: 'pose' })
  assert.equal(assetUseTargetOf('unknown'), null)
})

test('slot helpers create independent slots, flatten active mode refs and normalize payload fields', () => {
  const empty = emptySlots()
  assert.deepEqual(Object.keys(empty), SLOT_ORDER)
  empty.character.push({ id: 'only-in-first' })
  assert.equal(emptySlots().character.length, 0)

  const slots = {
    character: [{ id: 'r1', type: 'role' }],
    outfit: [{ id: 'o1', type: 'file' }],
    scene: [{ id: 's1', type: 'file' }],
  }
  assert.deepEqual(activeRefsOf(slots, { slots: ['character', 'outfit'] }), [
    { id: 'r1', type: 'role', role: 'character' },
    { id: 'o1', type: 'file', role: 'outfit' },
  ])
  assert.deepEqual(activeRefsOf(slots, null), [])

  const payload = refPayload({
    type: 'role', role: 'character', roleName: '霜蓝', roleMain: true,
    label: '主参考', roleId: 'r1', refId: 'f1',
  })
  assert.equal(payload.role, 'character')
  assert.equal(payload.label, '主参考')
  assert.equal(payload.roleName, '霜蓝')
  assert.equal(payload.roleMain, true)
  assert.equal(payload.roleId, 'r1')
  assert.equal(payload.refId, 'f1')
  const fallback = refPayload({ type: 'file', name: '雨夜.png' })
  assert.equal(fallback.role, 'extra')
  assert.equal(fallback.label, '雨夜.png')
  assert.equal(Object.hasOwn(fallback, 'roleName'), false)
  assert.equal(Object.hasOwn(fallback, 'roleMain'), false)
})

test('format helpers group library items, compute aspect shape and describe role usage', () => {
  const grouped = groupLibraryItems([
    { id: 'a', category: 'outfits' },
    { id: 'b', category: 'scenes' },
    { id: 'c', category: 'unknown' },
    { id: 'd' },
  ])
  for (const cat of CATS) assert.ok(Array.isArray(grouped[cat]))
  assert.deepEqual(grouped.outfits.map((x) => x.id), ['a'])
  assert.deepEqual(grouped.scenes.map((x) => x.id), ['b'])
  assert.deepEqual(grouped.unknown.map((x) => x.id), ['c'])
  assert.equal(Object.values(grouped).flat().some((x) => x.id === 'd'), false)

  assert.deepEqual(aspectBox('16:9'), { width: 22, height: 12 })
  assert.deepEqual(aspectBox('9:16'), { width: 12, height: 22 })
  assert.deepEqual(aspectBox(''), { width: 22, height: 22 })
  assert.equal(baselineRefRoleForPrompt('三视图设定', 'free'), '转面板')
  assert.equal(baselineRefRoleForPrompt('随便写', 'wardrobe'), '服装')
  assert.equal(clipText('  a   b   ', 10), 'a b')
  assert.equal(clipText('123456', 4), '123…')

  const record = {
    refs: [
      { roleId: 'r1', roleName: '霜蓝', label: '头像', roleVersion: 'v2' },
      { roleId: 'r1', roleName: '霜蓝', label: '全身', roleMain: false },
      { roleId: 'r2', roleName: '艾拉', label: '头像', roleMain: true },
    ],
  }
  const groups = roleUsageOfRecord(record)
  assert.equal(groups.length, 2)
  assert.equal(groups[0].main, false)
  assert.deepEqual(groups[0].labels, ['头像', '全身'])
  assert.equal(groups[1].main, true)
  assert.equal(roleUsageText(record), '角色：霜蓝 v2（头像 / 全身）；主角 艾拉（头像）')
})

test('project helpers keep only known draft fields and serialize string values', () => {
  assert.deepEqual(emptyProjectDraft(), {
    name: '', brief: '', styleKeywords: '', palette: '', lighting: '',
    camera: '', composition: '', avoid: '', outfitMode: 'inherit', outfit: '', outfitRef: null, notes: '',
  })
  const draft = projectDraftOf({ name: '雨夜侦探', palette: '青蓝', extra: '忽略' })
  assert.equal(draft.name, '雨夜侦探')
  assert.equal(draft.palette, '青蓝')
  assert.equal(Object.hasOwn(draft, 'extra'), false)
  assert.deepEqual(projectPayloadOf({ name: '雨夜侦探', notes: 3, brief: '分镜' }), { name: '雨夜侦探', brief: '分镜' })
  const withOutfit = projectPayloadOf({ name: '雨夜侦探', outfitMode: 'reference', outfit: '白色连衣裙', outfitRef: { type: 'library', category: 'outfits', id: 'o1', name: '白裙' } })
  assert.equal(withOutfit.outfitMode, 'reference')
  assert.equal(withOutfit.outfitRef.id, 'o1')
  assert.equal(outfitSummaryOf('text', '白 T 恤', null, '跟随项目'), '文字：白 T 恤')
  assert.equal(outfitSummaryOf('reference', '', { name: '泳装' }, '跟随项目'), '参考图：泳装')
  assert.equal(outfitSummaryOf('inherit', '', null, '跟随项目'), '跟随项目')
})

test('shot stage derives from status and finalHistoryId, candidate ids keep final and latest', () => {
  assert.equal(shotStageOf({ status: 'planned' }).label, '待生成')
  assert.equal(shotStageOf({ status: 'running' }).label, '生成中')
  assert.equal(shotStageOf({ status: 'failed' }).label, '需重跑')
  assert.equal(shotStageOf({ status: 'skipped' }).label, '已跳过')
  assert.equal(shotStageOf({ status: 'done' }).label, '待审片')
  assert.equal(shotStageOf({ status: 'done', finalHistoryId: 'h1' }).label, '已定稿')
  assert.deepEqual(shotCandidateIdsOf({ historyId: 'h2', candidateHistoryIds: ['h2', 'h1'], finalHistoryId: 'h1' }), ['h1', 'h2'])
})

test('config helpers normalize provider defaults and coerce editable numeric fields', () => {
  const desc = {
    defaults: { baseUrl: 'https://api.example', model: 'seedream', timeoutSec: 30, retry: 2 },
    capabilities: {
      resolutions: ['1K', '2K'], aspects: ['1:1'], outputFormats: ['png', 'jpeg'],
      backgrounds: ['opaque', 'transparent'], supportsTransparent: false,
    },
  }
  const draft = providerDraftConfig({
    activeProvider: 'p',
    defaults: { resolution: '4K', aspect: '3:4', background: 'transparent', watermark: false },
    providers: { p: { hasKey: true, model: 'custom-model' } },
  }, 'p', desc)
  assert.equal(draft.providerId, 'p')
  assert.equal(draft.hasKey, true)
  assert.equal(draft.configValues.baseUrl, 'https://api.example')
  assert.equal(draft.configValues.model, 'custom-model')
  assert.equal(Object.hasOwn(draft.configValues, 'apiKey'), false)
  assert.equal(draft.resolution, '1K')
  assert.equal(draft.aspect, '1:1')
  assert.equal(draft.background, 'opaque')
  assert.equal(draft.watermark, false)

  const patch = providerConfigPatch({
    configValues: { timeoutSec: '45', retry: 'bad', baseUrl: 'https://x', model: 123 },
    apiKey: 'secret',
  }, { defaults: { timeoutSec: 30, retry: 2, baseUrl: '', model: '' } })
  assert.equal(patch.timeoutSec, 45)
  assert.equal(patch.retry, 2)
  assert.equal(patch.baseUrl, 'https://x')
  assert.equal(patch.apiKey, 'secret')
  assert.equal(formatBytes(1024 * 1024), '1.0 MB')
})

test('role lifecycle derives read-only progress from refs, consistency and manual status', () => {
  const draft = roleLifecycleOf({ status: '草稿', refs: [] })
  assert.equal(draft.stageKey, 'draft')
  assert.equal(draft.nextKey, 'refs-basic')
  assert.equal(draft.steps[0].done, true)
  assert.equal(draft.steps[1].done, false)

  const basic = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }] })
  assert.equal(basic.stageKey, 'refs-basic')
  assert.equal(basic.hasPortrait, true)
  assert.equal(basic.refsComplete, false)

  const complete = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 's', refRole: '转面板' }] })
  assert.equal(complete.stageKey, 'refs-complete')
  assert.equal(complete.nextKey, 'consistency')

  const failed = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 'b', refRole: '全身' }], consistency: { status: 'failed', results: [{ historyId: 'h1' }] } })
  assert.equal(failed.stageKey, 'refs-complete')
  assert.equal(failed.nextKey, 'consistency_retry')

  const verified = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 'b', refRole: '全身' }], consistency: { status: 'passed' } })
  assert.equal(verified.stageKey, 'verified')
  assert.equal(verified.nextKey, 'use_or_lock')

  const locked = roleLifecycleOf({ status: '已锁定', refs: [{ id: 'p', refRole: '头像' }] })
  assert.equal(locked.stageKey, 'locked')
  assert.equal(locked.nextKey, 'unlock')
  const archived = roleLifecycleOf({ status: '归档', refs: [] })
  assert.equal(archived.stageKey, 'archived')
  assert.equal(archived.nextKey, 'restore')
})

test('role reference sorting and smart selection prefer primary portrait + full-body and skip sheets', () => {
  const role = {
    id: 'r1',
    refs: [
      { id: 'sheet', refRole: '三视图' },
      { id: 'pose', refRole: '姿势' },
      { id: 'body', refRole: '全身' },
      { id: 'face', refRole: '头像', primary: true },
    ],
  }
  assert.equal(roleRefTypeOfClient({ refRole: '三视图' }), 'sheet')
  assert.deepEqual(sortedRoleRefsClient(role).map((r) => r.id), ['face', 'body', 'pose', 'sheet'])
  assert.deepEqual(smartRoleRefsClient(role, 'character').map((r) => r.id), ['face', 'body'])
  assert.deepEqual(smartRoleRefsClient(role, 'edit').map((r) => r.id), ['face'])
  assert.deepEqual(smartRoleRefsClient({ id: 'r2', refs: [{ id: 'sheet', refRole: '三视图', primary: true }] }, 'free').map((r) => r.id), ['sheet'])
})

test('role slots capture, sanitize and apply plans while respecting reference capacity', () => {
  const locks = normalizeLocksClient(['hair', 'outfit', 'unknown'])
  assert.deepEqual(locks, ['hair', 'outfit'])
  const draft = roleToDraft({ name: '霜蓝', appearance: '银发', locks: ['hair'], extra: 'ignored' })
  assert.equal(draft.name, '霜蓝')
  assert.equal(draft.appearance, '银发')
  assert.deepEqual(draft.locks, ['hair'])
  assert.equal(Object.hasOwn(draft, 'extra'), false)

  const slots = {
    character: [{ type: 'role', roleId: 'r1', refId: 'face', role: 'character' }],
    outfit: [{ type: 'role', roleId: 'r1', refId: 'face', role: 'outfit' }],
    scene: [{ type: 'file', id: 'bg' }],
  }
  const captured = captureRolePlanFromSlots(slots)
  assert.deepEqual(captured, [{ roleId: 'r1', slot: 'character', refIds: ['face'], main: true }])

  const sanitized = sanitizeRolePlans({
    free: [
      { roleId: 'r1', slot: 'outfit', refIds: ['face', 'face'] },
      { roleId: '', refIds: ['x'] },
      { roleId: 'r2', refIds: [] },
    ],
    bad: 'not-an-array',
  })
  assert.deepEqual(sanitized, { free: [{ roleId: 'r1', slot: 'outfit', refIds: ['face', 'face'], main: false }] })

  const role = {
    id: 'r1', name: '霜蓝',
    refs: [
      { id: 'face', refRole: '头像' },
      { id: 'pose', refRole: '姿势' },
    ],
  }
  const applied = applyRolePlanToSlots(
    { character: [{ type: 'file', id: 'old' }], outfit: [{ type: 'role', roleId: 'old', refId: 'x' }], scene: [{ type: 'file', id: 'bg' }] },
    [{ roleId: 'r1', slot: 'outfit', refIds: ['pose'], main: true }],
    [role],
    { slots: ['character', 'outfit', 'scene'] },
    3,
  )
  assert.equal(applied.character.length, 1)
  assert.equal(applied.character[0].id, 'old')
  assert.equal(applied.scene.length, 1)
  assert.equal(applied.outfit.length, 1)
  assert.equal(applied.outfit[0].refId, 'pose')
  assert.equal(applied.outfit[0].roleMain, true)
})

test('path helpers encode ids and keep the shared API prefix', () => {
  assert.equal(historyImagePath('id/a', 2), '/api/image-workbench/file?h=id%2Fa&i=2')
  assert.equal(roleRefPath('r 1', 'f/2'), '/api/image-workbench/file?role=r%201&ref=f%2F2')
  assert.equal(libraryPath({ category: 'outfits', id: 'o1', cover: 'c.png' }), '/api/image-workbench/file?lib=outfits&id=o1&f=c.png')
})
