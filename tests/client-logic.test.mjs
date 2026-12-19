import test from 'node:test'
import assert from 'node:assert/strict'
import { CATS, MODE_ORDER, SLOT_ORDER, STYLE_PACKAGES, STYLE_PRESETS, assetUseTargetOf, isSelectableMode } from '../src/client/shared/constants.js'
import { activeRefsOf, emptySlots, refPayload } from '../src/client/shared/slots.js'
import { aspectBox, baselineRefRoleForPrompt, clipText, groupLibraryItems, outfitSummaryOf, roleUsageOfRecord, roleUsageText } from '../src/client/shared/format.js'
import { buildProjectBriefMarkdown, buildProjectFinalListMarkdown, emptyProjectDraft, normalizeProjectType, normalizeStyleKeywords, projectDraftOf, projectPayloadOf, projectShotBuckets, shotCandidateIdsOf, shotReviewScore, shotStageOf, splitStyleKeywords } from '../src/client/shared/project-model.js'
import { effectiveCapabilities, formatBytes, presetConfigPatch, presetDraftConfig } from '../src/client/shared/config-model.js'
import { historyImagePath, libraryPath, roleRefPath } from '../src/client/shared/paths.js'
import {
  ROLE_ELEMENT_FIELDS,
  ROLE_GUIDE_STEPS,
  applyRolePlanToSlots,
  captureRolePlanFromSlots,
  elementChangeRolePatch,
  emptyRoleElementEdits,
  mergeConsistencyDraftAfterSave,
  normalizeLocksClient,
  roleDraftIsDirty,
  roleElementChangesOf,
  roleLifecycleOf,
  roleRefOriginOf,
  roleRefTypeOfClient,
  roleRefUseContainClient,
  roleRefsByOrigin,
  roleToDraft,
  roleVersionDiffRows,
  sanitizeRolePlans,
  smartRoleRefsClient,
  sortedRoleRefsClient,
} from '../src/client/roles/role-model.js'

test('role draft dirty detection covers fields, locks and version note', () => {
  const role = {
    name: '测试角色', status: '草稿', appearance: '银发', hair: '长发',
    locks: ['hair'], face: '', eyes: '', body: '', signature: '', defaultOutfit: '',
  }
  const draft = roleToDraft(role)
  assert.equal(roleDraftIsDirty(draft, role, ''), false)
  assert.equal(roleDraftIsDirty({ ...draft, hair: '短发' }, role, ''), true)
  assert.equal(roleDraftIsDirty({ ...draft, locks: ['hair', 'eyes'] }, role, ''), true)
  assert.equal(roleDraftIsDirty(draft, role, '补充说明'), true)
  assert.equal(roleDraftIsDirty(draft, null, '补充说明'), false)
})

test('role element helpers collect only enabled non-empty one-off changes', () => {
  assert.deepEqual(ROLE_ELEMENT_FIELDS.map((f) => f.key), ['face', 'hair', 'eyes', 'body', 'signature', 'defaultOutfit'])
  assert.ok(ROLE_GUIDE_STEPS.length >= 4)
  const edits = emptyRoleElementEdits()
  assert.deepEqual(roleElementChangesOf(edits), {})
  edits.hair = { enabled: true, value: ' 黑色短寸头 ' }
  edits.defaultOutfit = { enabled: false, value: '黑色西装' }
  edits.face = { enabled: true, value: '   ' }
  assert.deepEqual(roleElementChangesOf(edits), { hair: '黑色短寸头' })
})

test('applying one-off element changes updates stale appearance and signature text', () => {
  const role = {
    appearance: '银灰长发、深灰瞳孔、面部轮廓冷峻，身穿黑金长袍',
    hair: '银灰长发中分向后梳，两侧垂落细长发丝，发尾至肩下',
    signature: '银灰长发配浓黑平直眉，面部线条硬朗',
    defaultOutfit: '黑金长袍',
  }
  const patch = elementChangeRolePatch(role, { hair: '黑色短发' })
  assert.equal(patch.hair, '黑色短发')
  assert.equal(patch.appearance.includes('黑色短发'), true)
  assert.equal(patch.appearance.includes('银灰长发'), false)
  assert.equal(patch.signature.includes('黑色短发'), true)
  assert.equal(patch.signature.includes('银灰长发'), false)

  const outfitOnly = elementChangeRolePatch(role, { defaultOutfit: '白色衬衫' })
  assert.equal(outfitOnly.defaultOutfit, '白色衬衫')
  assert.equal(Object.hasOwn(outfitOnly, 'appearance'), false)
  assert.equal(Object.hasOwn(outfitOnly, 'signature'), false)
})

test('consistency draft merge only clears the field that finished saving', () => {
  const draft = { score: '85', problems: ['发型变化'], note: '脸型基本一致' }
  const afterScore = mergeConsistencyDraftAfterSave(draft, { score: 85 })
  assert.deepEqual(afterScore, { problems: ['发型变化'], note: '脸型基本一致' })
  const afterNote = mergeConsistencyDraftAfterSave(afterScore, { note: '脸型基本一致' })
  assert.deepEqual(afterNote, { problems: ['发型变化'] })
  const whileEditing = mergeConsistencyDraftAfterSave({ score: '90' }, { score: 85 })
  assert.deepEqual(whileEditing, { score: '90' })
})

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
    type: 'general', name: '', brief: '', styleKeywords: '', palette: '', lighting: '',
    camera: '', composition: '', avoid: '', outfitMode: 'inherit', outfit: '', outfitRef: null, notes: '', defaultPresetId: '', refs: [],
  })
  assert.equal(normalizeProjectType('scene'), 'scene')
  assert.equal(normalizeProjectType('unknown'), 'general')
  assert.equal(projectDraftOf({ type: 'product' }).type, 'product')
  assert.equal(projectPayloadOf({ type: 'character', name: '角色项目' }).type, 'character')
  const draft = projectDraftOf({ name: '雨夜侦探', palette: '青蓝', extra: '忽略' })
  assert.equal(draft.name, '雨夜侦探')
  assert.equal(draft.palette, '青蓝')
  assert.equal(Object.hasOwn(draft, 'extra'), false)
  assert.deepEqual(projectPayloadOf({ name: '雨夜侦探', notes: 3, brief: '分镜' }), { name: '雨夜侦探', brief: '分镜' })
  const withOutfit = projectPayloadOf({ name: '雨夜侦探', outfitMode: 'reference', outfit: '白色连衣裙', outfitRef: { type: 'library', category: 'outfits', id: 'o1', name: '白裙' } })
  assert.equal(withOutfit.outfitMode, 'reference')
  assert.equal(withOutfit.outfitRef.id, 'o1')
  const sourceRefs = [{ type: 'library', category: 'scenes', id: 's1', file: '01.png', role: 'scene', label: '街角' }]
  const withRefs = projectPayloadOf({ name: '雨夜侦探', refs: sourceRefs })
  assert.deepEqual(withRefs.refs, sourceRefs)
  assert.notEqual(withRefs.refs[0], sourceRefs[0])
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

test('style packages map to known presets and style keywords normalize consistently', () => {
  const values = new Set(STYLE_PRESETS.map((x) => x.value))
  assert.ok(STYLE_PACKAGES.length >= 10)
  for (const pkg of STYLE_PACKAGES) {
    assert.ok(values.has(pkg.value), pkg.value)
    assert.ok(pkg.label && pkg.summary && pkg.keywords && pkg.palette)
  }
  assert.deepEqual(splitStyleKeywords('电影感、雨夜霓虹, 胶片颗粒'), ['电影感', '雨夜霓虹', '胶片颗粒'])
  assert.equal(normalizeStyleKeywords(['电影感', '雨夜霓虹、电影感', ' 冷青蓝 ']), '电影感、雨夜霓虹、冷青蓝')
  assert.equal(normalizeStyleKeywords([]), '')
})

test('project shot buckets separate finalized shots and final list markdown includes key metadata', () => {
  const shots = [
    { id: 's1', title: '街角', status: 'planned', prompt: '雨夜街角' },
    { id: 's2', title: '天台', status: 'done', finalHistoryId: 'h2', prompt: '天台对峙', aspect: '16:9' },
    { id: 's3', title: '追逐', status: 'done', historyId: 'h3', prompt: '雨夜追逐' },
  ]
  const buckets = projectShotBuckets(shots)
  assert.deepEqual(buckets.active.map((shot) => shot.id), ['s1', 's3'])
  assert.deepEqual(buckets.finalized.map((shot) => shot.id), ['s2'])
  assert.equal(shotReviewScore({ review: { overall: '91' } }), 91)
  assert.equal(shotReviewScore({}), null)
  const md = buildProjectFinalListMarkdown(
    { name: '雨夜侦探', brief: '雨夜  分镜', styleKeywords: '电影感' },
    buckets.finalized,
    { h2: { id: 'h2', review: { overall: 91 } } },
    '2026-01-02 10:00',
  )
  assert.match(md, /# 雨夜侦探 · 定稿清单/)
  assert.match(md, /- 风格关键词：电影感/)
  assert.match(md, /- 导出时间：2026-01-02 10:00/)
  assert.match(md, /- 已定稿镜头：1 个/)
  assert.match(md, /## 01 天台/)
  assert.match(md, /- AI 评图：91 分/)
  assert.match(md, /- 画幅：16:9/)
  assert.ok(md.includes(historyImagePath('h2', 0)))
  assert.match(md, /天台对峙/)

  const brief = buildProjectBriefMarkdown({
    type: 'character', name: '雨夜侦探', brief: '一套角色分镜', styleKeywords: '电影感',
    palette: '青蓝', lighting: '侧逆光', camera: '35mm', composition: '三分法', avoid: '不要文字',
    outfitMode: 'reference', outfitRef: { type: 'library', category: 'outfits', id: 'o1', label: '黑色风衣' },
    characterIds: ['role-1', 'role-missing'],
    refs: [{ type: 'library', category: 'scenes', id: 's1', label: '雨夜街角' }],
  }, shots, {
    roles: [{ id: 'role-1', name: '主角' }],
    exportedAtText: '2026-01-02 10:00',
  })
  assert.match(brief, /# 雨夜侦探 · 创作 Brief/)
  assert.match(brief, /- 项目类型：角色 \/ 人物/)
  assert.match(brief, /- 镜头数量：3 个（已定稿 1，制作中 2）/)
  assert.match(brief, /一套角色分镜/)
  assert.match(brief, /- 配色：青蓝/)
  assert.match(brief, /- 项目服装：参考图：黑色风衣/)
  assert.match(brief, /- 主角/)
  assert.match(brief, /已失效角色 role-missing/)
  assert.match(brief, /- 1\. 雨夜街角（scenes）/)
  assert.match(brief, /### 02 天台 · 已定稿/)
  assert.match(brief, /- 画幅：16:9/)
  assert.match(brief, /- 定稿结果：h2/)
  assert.match(brief, /天台对峙/)
})

test('config helpers normalize provider defaults and coerce editable numeric fields', () => {
  const desc = {
    defaults: { baseUrl: 'https://api.example', model: 'seedream', timeoutSec: 30, retry: 2 },
    capabilities: {
      resolutions: ['1K', '2K'], aspects: ['1:1'], outputFormats: ['png', 'jpeg'],
      backgrounds: ['opaque', 'transparent'], supportsTransparent: false,
    },
  }
  const draft = presetDraftConfig({
    defaults: { resolution: '4K', aspect: '3:4', background: 'transparent', watermark: false },
  }, { id: 'p1', name: '主模型', providerId: 'p', hasKey: true, keyHint: '••••1234', model: 'custom-model' }, desc)
  assert.equal(draft.id, 'p1')
  assert.equal(draft.name, '主模型')
  assert.equal(draft.providerId, 'p')
  assert.equal(draft.hasKey, true)
  assert.equal(draft.configValues.baseUrl, 'https://api.example')
  assert.equal(draft.configValues.model, 'custom-model')
  assert.equal(Object.hasOwn(draft.configValues, 'apiKey'), false)
  assert.equal(draft.resolution, '1K')
  assert.equal(draft.aspect, '1:1')
  assert.equal(draft.background, 'opaque')
  assert.equal(draft.watermark, false)

  const patch = presetConfigPatch({
    id: 'p1', name: '主模型', providerId: 'p',
    configValues: { timeoutSec: '45', retry: 'bad', baseUrl: 'https://x', model: 123 },
    apiKey: 'secret',
  }, { defaults: { timeoutSec: 30, retry: 2, baseUrl: '', model: '' } })
  assert.equal(patch.id, 'p1')
  assert.equal(patch.name, '主模型')
  assert.equal(patch.providerId, 'p')
  assert.equal(patch.timeoutSec, 45)
  assert.equal(patch.retry, 2)
  assert.equal(patch.baseUrl, 'https://x')
  assert.equal(patch.apiKey, 'secret')
  assert.equal(formatBytes(1024 * 1024), '1.0 MB')

  const capPatch = presetConfigPatch({
    id: 'p1', name: '主模型', providerId: 'p',
    configValues: { model: 'custom-model' },
    capabilityOverrides: { resolutions: '1K, 2K', aspects: '1:1', supportsTransparent: '0', maxRefs: '2' },
    apiKey: '',
  }, desc)
  assert.deepEqual(capPatch.capabilities, { resolutions: ['1K', '2K'], aspects: ['1:1'], supportsTransparent: false, maxRefs: 2 })
  const eff = effectiveCapabilities({
    resolutions: ['1K', '2K'], aspects: ['1:1', '3:4'], outputFormats: ['png', 'jpeg'],
    backgrounds: ['opaque', 'transparent'], supportsTransparent: true, maxRefs: 10, maxImagesPerRequest: 1,
  }, capPatch.capabilities)
  assert.deepEqual(eff.resolutions, ['1K', '2K'])
  assert.equal(eff.supportsTransparent, false)
  assert.deepEqual(eff.backgrounds, ['opaque'])
  assert.equal(eff.maxRefs, 2)
  assert.equal(eff.maxImagesPerRequest, 1)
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
  assert.equal(complete.consistencyPending, false)

  const failed = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 'b', refRole: '全身' }], consistency: { status: 'failed', results: [{ historyId: 'h1' }] } })
  assert.equal(failed.stageKey, 'refs-complete')
  assert.equal(failed.nextKey, 'consistency_retry')

  const pendingScore = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 'b', refRole: '全身' }], consistency: { status: 'pending', results: [{ historyId: 'h1' }] } })
  assert.equal(pendingScore.stageKey, 'refs-complete')
  assert.equal(pendingScore.nextKey, 'consistency_score')
  assert.equal(pendingScore.consistencyPending, true)

  const verified = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 'b', refRole: '全身' }], consistency: { status: 'passed', score: 90 } })
  assert.equal(verified.stageKey, 'verified')
  assert.equal(verified.nextKey, 'use_or_lock')

  const unscoredPassed = roleLifecycleOf({ status: '可用', refs: [{ id: 'p', refRole: '头像' }, { id: 'b', refRole: '全身' }], consistency: { status: 'passed', score: 0, note: '等待人工评分', results: [{ historyId: 'h1', score: null }] } })
  assert.equal(unscoredPassed.stageKey, 'refs-complete')
  assert.equal(unscoredPassed.consistencyStatus, 'pending')
  assert.equal(unscoredPassed.nextKey, 'consistency_score')

  const locked = roleLifecycleOf({ status: '已锁定', refs: [{ id: 'p', refRole: '头像' }] })
  assert.equal(locked.stageKey, 'locked')
  assert.equal(locked.nextKey, 'unlock')
  const archived = roleLifecycleOf({ status: '归档', refs: [] })
  assert.equal(archived.stageKey, 'archived')
  assert.equal(archived.nextKey, 'restore')
})

test('role reference origin split and version diff rows', () => {
  assert.equal(roleRefOriginOf({ refRole: '参考图' }), 'upload')
  assert.equal(roleRefOriginOf({ refRole: '头像' }), 'generated')
  assert.equal(roleRefOriginOf({ refRole: '头像', origin: 'upload' }), 'upload')
  const groups = roleRefsByOrigin({
    refs: [
      { id: 'r1', label: '正面', refRole: '参考图', origin: 'upload' },
      { id: 'r2', label: '头像', refRole: '头像', origin: 'generated' },
    ],
  })
  assert.deepEqual(groups.uploads.map((r) => r.id), ['r1'])
  assert.deepEqual(groups.assets.map((r) => r.id), ['r2'])
  const rows = roleVersionDiffRows(
    { appearance: '旧外观', locks: ['face'], refs: [{ id: 'r1', label: '正面', refRole: '参考图', origin: 'upload' }] },
    { appearance: '新外观', locks: ['face', 'hair'], refs: [{ id: 'r1', label: '正面', refRole: '参考图', origin: 'upload' }, { id: 'r2', label: '头像', refRole: '头像', origin: 'generated' }] },
  )
  assert.deepEqual(rows.map((r) => r.label), ['外观描述', '固定字段', '参考图 / 角色资产'])
})

test('role reference helper keeps full-body and pose sheets contained in thumbnails', () => {
  assert.equal(roleRefUseContainClient({ refRole: '全身' }), true)
  assert.equal(roleRefUseContainClient({ refRole: '姿势' }), true)
  assert.equal(roleRefUseContainClient({ refRole: '转面板' }), true)
  assert.equal(roleRefUseContainClient({ refRole: '表情' }), true)
  assert.equal(roleRefUseContainClient({ refRole: '头像' }), false)
  assert.equal(roleRefUseContainClient({ refRole: '参考图' }), false)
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
