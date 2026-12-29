import test from 'node:test'
import assert from 'node:assert/strict'
import { CATS, MODE_ORDER, SLOT_ORDER, STYLE_PACKAGES, STYLE_PRESETS, assetUseTargetOf, isSelectableMode } from '../src/client/shared/constants.js'
import {
  AI_ASSIST_GOALS, aiThreadStorageKey, applyPromptSuggestion, clearProjectAssistDraftThread, comparisonContextText, compactAiHistory,
  dropAiThread, extractPromptCandidates, projectAssistThreadKey, promptApplyLabel, promptContextItems, promptSuggestionDiff, readAiThread, readCompareContext, readRefAnalysisCache,
  refAnalysisContextText, reviewContextText, saveCompareContext, saveRefAnalysisCache, writeAiThread,
} from '../src/client/shared/ai-assist.js'
import {
  DOCK_TARGETS, MAX_DOCK_CHAT_MESSAGES, chatMessagesFromEntries, dockTargetOf, dockThreadStorageKey,
  isSuggestionStale, readDockThread, recommendDockActions, reviveDockEntries, writeDockThread,
} from '../src/client/shared/assistant-dock.js'
import { missingReferenceGroups, replaceSlotReference, activeRefsOf, emptySlots, lineageOfRefs, refPayload, slotForShelfAsset } from '../src/client/shared/slots.js'
import { nextTargetSlot, slotDropIntent } from '../src/client/shared/ref-drag.js'

import { markdownToPlainText, parseInlineMarkdown, parseMarkdownBlocks } from '../src/client/shared/markdown.js'
import { lightboxItemView } from '../src/client/shared/lightbox.js'
import { aspectBox, baselineRefRoleForPrompt, clipText, friendlyTaskError, groupLibraryItems, outfitSummaryOf, recordUnitCostText, resultChatIntent, roleUsageOfRecord, roleUsageText } from '../src/client/shared/format.js'
import { classifyWorkbenchIssue, redactTechnicalDetail } from '../src/client/shared/issue.js'
import { STYLE_DRAFTS_STORAGE_PREFIX, sanitizeStyleDrafts, styleDraftsStorageKey } from '../src/client/shared/style-drafts.js'
import { createWorkbenchProjects } from '../src/client/workbench/WorkbenchProjects.js'
import { requestRefSlots } from '../src/client/shared/result-refs.js'
import { ROLE_FIELD_LIMITS, WORDCARD_GROUP_LABELS, fieldHasWord, fieldMaxLenOf, insertWord, wordcardGroupForField } from '../src/client/roles/role-wordbank-model.js'
import { buildProjectBriefMarkdown, buildProjectFinalListMarkdown, emptyProjectDraft, normalizeProjectType, normalizeStyleKeywords, projectDraftOf, projectPayloadOf, projectShotBuckets, shotCandidateIdsOf, shotReviewScore, shotStageOf, splitStyleKeywords } from '../src/client/shared/project-model.js'
import { acknowledgeShotDiff, activeShotDiffHints, buildExportQuery, buildReviewSequence, buildShotCandidateGallery, bytesLabelOf, candidateIdsOfProject, effectiveRoleIds, filterReviewSequence, initialProjectWorkspaceState, isShotBatchGeneratable, nextReviewItem, nextSelectedProjectId, nextStoryIndex, projectShotSelection, projectSwitchState, shotAdjacentDiffHints, shotBatchIdsOf, skippedShotSummary, storyViewerItems } from '../src/client/workbench/project-workspace-model.js'
import {
  accountConfigPatch, accountDraftConfig, automationPatch, automationSettingsSnapshot, effectiveCapabilities,
  formatBytes, generationDefaultsPatch, modelConfigPatch, modelDraftConfig, modelSettingsSnapshot, newAccountDraft,
  newModelDraft, presetConfigPatch, presetDisplayName, presetDraftConfig, stableStringify, storageSettingsSnapshot,
} from '../src/client/shared/config-model.js'
import { historyImagePath, libraryPath, roleRefPath, styleSamplePath } from '../src/client/shared/paths.js'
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
  roleConsistencyScoreInfo,
  roleRefUseContainClient,
  roleRefsByOrigin,
  roleToDraft,
  roleVersionCompare,
  roleVersionDiffRows,
  roleVersionRefChanges,
  sanitizeRolePlans,
  shouldConfirmRoleLeave,
  smartRoleRefsClient,
  sortedRoleRefsClient,
} from '../src/client/roles/role-model.js'

test('换装必填提示随服饰和两种人物来源更新', () => {
  const wardrobe = { required: ['outfit'], requiredAny: ['base', 'character'] }
  assert.deepEqual(missingReferenceGroups(wardrobe, {}), [['outfit'], ['base', 'character']])
  assert.deepEqual(missingReferenceGroups(wardrobe, { outfit: [{}] }), [['base', 'character']])
  for (const slot of ['base', 'character']) {
    assert.deepEqual(missingReferenceGroups(wardrobe, { outfit: [{}], [slot]: [{}] }), [])
  }
})

test('替换保留多图顺序和其他槽位，目标已移除时不会追加', () => {
  const slots = { pose: [{ uid: 'a' }, { uid: 'b' }], outfit: [{ uid: 'c' }] }
  const next = replaceSlotReference(slots, 'pose', 'b', { uid: 'd' })
  assert.deepEqual(next.pose, [{ uid: 'a' }, { uid: 'd', role: 'pose' }])
  assert.equal(next.outfit, slots.outfit)
  assert.equal(slots.pose[1].uid, 'b')
  assert.equal(replaceSlotReference(next, 'pose', 'b', { uid: 'e' }), next)
})

test('shared AI assistant helpers summarize context, apply prompts and trim history', () => {
  assert.ok(AI_ASSIST_GOALS.some((g) => g[0] === '更具体'))
  const items = promptContextItems({
    modeLabel: '自由创作', hasPrompt: true, projectName: '雨夜侦探',
    styleLabel: '电影剧照', aspect: '16:9', resolution: '1K', refsCount: 2,
    hasRecentResult: true, hasPreferences: true,
  })
  assert.deepEqual(items, [
    '模式：自由创作', '当前提示词', '项目：雨夜侦探', '画风：电影剧照',
    '画幅：16:9 · 1K', '参考图 2 张', '最近生成', '长期偏好',
  ])
  assert.equal(promptApplyLabel('replace'), '替换')
  assert.equal(promptApplyLabel('append'), '追加')
  assert.equal(applyPromptSuggestion('旧提示词', '新提示词', 'replace'), '新提示词')
  assert.equal(applyPromptSuggestion('旧提示词', '新提示词', 'append'), '旧提示词\n新提示词')
  assert.equal(applyPromptSuggestion('', '新提示词', 'append'), '新提示词')
  assert.equal(applyPromptSuggestion('旧提示词', '   ', 'replace'), '旧提示词')
  const replaceDiff = promptSuggestionDiff('雨夜街道，红伞', '雨夜街道，蓝伞', 'replace')
  assert.equal(replaceDiff.filter((seg) => seg.kind === 'same').map((seg) => seg.text).join(''), '雨夜街道，伞')
  assert.match(replaceDiff.filter((seg) => seg.kind === 'remove').map((seg) => seg.text).join(''), /红/)
  assert.match(replaceDiff.filter((seg) => seg.kind === 'add').map((seg) => seg.text).join(''), /蓝/)
  const appendDiff = promptSuggestionDiff('雨夜街道', '增加霓虹倒影', 'append')
  assert.equal(appendDiff.filter((seg) => seg.kind === 'remove').length, 0)
  assert.match(appendDiff.filter((seg) => seg.kind === 'add').map((seg) => seg.text).join(''), /增加霓虹倒影/)
  const freshDiff = promptSuggestionDiff('', '全新画面', 'replace')
  assert.deepEqual(freshDiff.map((seg) => seg.kind), ['add'])
  assert.equal(promptSuggestionDiff('相同', '相同', 'replace')[0].kind, 'same')
  const longBefore = '旧'.repeat(400)
  const longAfter = '新'.repeat(400)
  assert.deepEqual(promptSuggestionDiff(longBefore, longAfter, 'replace').map((seg) => seg.kind), ['remove', 'add'])
  const history = compactAiHistory([
    { role: 'user', content: ' 你好 ' },
    { role: 'system', content: '忽略' },
    { role: 'assistant', content: ' 回复 ' },
    { role: 'user', content: '   ' },
  ], 1)
  assert.deepEqual(history, [{ role: 'assistant', content: '回复' }])
})

test('shared AI context helpers keep review, compare, reference and thread state', () => {
  const review = reviewContextText({ overall: 76, issues: ['发型不一致'], suggestions: ['固定发型'], suggestedPrompt: '中分低发髻' })
  assert.match(review, /综合评分：76\/100/)
  assert.match(review, /发型不一致/)
  assert.match(review, /中分低发髻/)
  const cmp = comparisonContextText({ summary: 'B 更自然', winner: 'B', scoreA: 70, scoreB: 84, differences: ['B 光线更自然'], recommendations: ['保留 B 构图'], suggestedPrompt: '雨夜街角，自然光' })
  assert.match(cmp, /推荐：B/)
  assert.match(cmp, /B 光线更自然/)
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map()
  globalThis.localStorage = {
    getItem(k) { return store.has(k) ? store.get(k) : null },
    setItem(k, v) { store.set(k, String(v)) },
    removeItem(k) { store.delete(k) },
  }
  try {
    assert.equal(saveCompareContext({ winner: 'A', scoreA: 90, scoreB: 80, summary: 'A 更好' }).includes('A 更好'), true)
    assert.match(readCompareContext(), /推荐：A/)
    const threadKey = aiThreadStorageKey('project-assist', 'p1')
    writeAiThread(threadKey, { tab: 'audit', result: { score: 88 } })
    assert.equal(readAiThread(threadKey).tab, 'audit')
    dropAiThread(threadKey)
    assert.equal(readAiThread(threadKey), null)
    // 新建项目草稿的 AI 会话必须与已保存项目隔离，且清理草稿时不能误删项目自己的会话。
    const draftKey = projectAssistThreadKey('')
    const savedKey = projectAssistThreadKey('p1')
    assert.notEqual(draftKey, savedKey)
    assert.equal(draftKey, 'dsh-iwb:ai-thread:v1:project-assist:draft')
    writeAiThread(draftKey, { projectId: '', result: { shots: [{ title: '上一个项目的镜头' }] } })
    writeAiThread(savedKey, { projectId: 'p1', result: { shots: [{ title: '项目自己的镜头' }] } })
    clearProjectAssistDraftThread()
    assert.equal(readAiThread(draftKey), null)
    assert.equal(readAiThread(savedKey).result.shots[0].title, '项目自己的镜头')
    const ref = { type: 'library', category: 'outfits', id: 'o1', file: 'a.png' }
    saveRefAnalysisCache(ref, { summary: '黑色风衣', clothing: '风衣', tags: ['黑色', '风衣'] })
    const cached = readRefAnalysisCache(ref)
    assert.equal(cached.summary, '黑色风衣')
    assert.match(refAnalysisContextText(cached), /服装：风衣/)
  } finally {
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage)
    else delete globalThis.localStorage
  }
})

test('markdown parser turns AI headings, lists, strong text, code and tables into safe blocks', () => {
  const blocks = parseMarkdownBlocks([
    '## 先说结论',
    '',
    '这段有 **加粗** 和 `行内代码`，还有 *斜体*。',
    '',
    '- 第一点',
    '- 第二点',
    '',
    '1. 有序一',
    '2. 有序二',
    '',
    '```js',
    'const x = 1',
    '```',
    '',
    '---',
    '',
    '| 镜头 | 建议 |',
    '| --- | --- |',
    '| 1 | 修正重复 |',
  ].join('\n'))
  assert.equal(blocks[0].type, 'heading')
  assert.equal(blocks[0].text, '先说结论')
  assert.equal(blocks[1].type, 'paragraph')
  const inline = parseInlineMarkdown(blocks[1].text)
  assert.deepEqual(inline.map((x) => x.type), ['text', 'strong', 'text', 'code', 'text', 'em', 'text'])
  assert.equal(inline[1].text, '加粗')
  assert.equal(inline[3].text, '行内代码')
  assert.equal(blocks[2].type, 'list')
  assert.equal(blocks[2].ordered, false)
  assert.deepEqual(blocks[2].items, ['第一点', '第二点'])
  assert.equal(blocks[3].ordered, true)
  assert.equal(blocks[4].type, 'code')
  assert.equal(blocks[4].text, 'const x = 1')
  assert.equal(blocks[5].type, 'hr')
  assert.equal(blocks[6].type, 'table')
  assert.deepEqual(blocks[6].header, ['镜头', '建议'])
  assert.deepEqual(blocks[6].rows, [['1', '修正重复']])
  assert.equal(blocks.every((b) => b.type && b.type !== 'html'), true)
})

test('chat prompt extraction pulls clean prompt text out of Markdown replies', () => {
  const fenced = [
    '## 先说结论',
    '',
    '这版光线偏暗，**发型锚点**需要保留。',
    '',
    '## 建议提示词',
    '',
    '```text',
    '午后阴天散射光，住宅楼顶泳池边，年轻女性站在池沿，身体微侧，一手在脸侧比出 V 字；深棕色中分大波浪长卷发，裸米色细带比基尼，50mm 略低机位，白色马赛克池壁砖缝清楚。',
    '```',
    '',
    '## 改动说明',
    '',
    '- 固定发型与服装',
    '- 去掉电影感空词',
  ].join('\n')
  const candidates = extractPromptCandidates(fenced)
  assert.equal(candidates.length, 1)
  assert.match(candidates[0], /^午后阴天散射光/)
  assert.equal(candidates[0].includes('##'), false)
  assert.equal(candidates[0].includes('**'), false)
  assert.equal(candidates[0].includes('```'), false)

  const labeled = extractPromptCandidates([
    '### 诊断',
    '当前提示词缺少材质和光线。',
    '',
    '**建议提示词**：雨夜街角，短发少女回头，霓虹倒映在湿润路面，湿润发丝贴在颈侧，背景招牌文字虚化不可辨。',
  ].join('\n'))
  assert.equal(labeled.length, 1)
  assert.match(labeled[0], /^雨夜街角/)
  assert.equal(labeled[0].includes('**'), false)
  assert.equal(labeled[0].includes('建议提示词'), false)

  const multiple = extractPromptCandidates([
    '## 建议提示词',
    '```text',
    '方案 A：雨夜街角，短发少女回头看镜头，霓虹灯光映在湿润路面。',
    '```',
    '',
    '## 备选提示词',
    '```text',
    '方案 B：清晨巷口，短发少女撑透明伞走过积水，侧逆光勾出发丝。',
    '```',
  ].join('\n'))
  assert.equal(multiple.length, 2)
  assert.match(multiple[0], /^方案 A/)
  assert.match(multiple[1], /^方案 B/)

  const analysisOnly = extractPromptCandidates([
    '## 先说结论',
    '你给的这段我按最近生成那条来诊断。',
    '**发型锚点**在三个方案里都不改动。',
  ].join('\n'))
  assert.deepEqual(analysisOnly, [])

  const plain = markdownToPlainText('## 标题\n\n- **第一点**\n- `第二点`\n\n```js\nconst x = 1\n```')
  assert.equal(plain.includes('##'), false)
  assert.equal(plain.includes('**'), false)
  assert.equal(plain.includes('`'), false)
  assert.match(plain, /第一点/)
  assert.match(plain, /const x = 1/)
})

test('style drafts persist safely and result chat intent stays concise', () => {
  assert.equal(styleDraftsStorageKey('sess 1'), STYLE_DRAFTS_STORAGE_PREFIX + ':sess%201')
  assert.deepEqual(sanitizeStyleDrafts({ free: 'photo', edit: 4, long: 'x'.repeat(120) }), {
    free: 'photo',
    long: 'x'.repeat(80),
  })
  const intent = resultChatIntent({ prompt: '雨夜街角', fullPrompt: '非常长的展开提示词'.repeat(20) })
  assert.match(intent, /雨夜街角/)
  assert.doesNotMatch(intent, /非常长的展开提示词/)
})

test('task error helper maps upstream failures to friendly summaries and keeps technical detail', () => {
  const copyright = friendlyTaskError('请求参数有误（HTTP 400）：The request failed because the output image may be related to copyright restrictions. Request id: 0217abc123')
  assert.match(copyright.summary, /版权或内容限制/)
  assert.equal(copyright.requestId, '0217abc123')
  assert.match(copyright.detail, /copyright restrictions/)
  const timeout = friendlyTaskError('请求超时')
  assert.match(timeout.summary, /请求超时/)
  assert.equal(timeout.detail, '请求超时')
  const generic = friendlyTaskError('{"error":{"code":"E_UNKNOWN","message":"upstream failed"}}')
  assert.ok(generic.summary.length > 0)
  assert.equal(generic.detail.includes('E_UNKNOWN'), true)
})

test('workbench issue classification gives next steps and redacts secrets', () => {
  const offline = classifyWorkbenchIssue('TypeError: fetch failed network error')
  assert.equal(offline.kind, 'offline')
  assert.equal(offline.canRetry, true)
  assert.match(offline.hint, /草稿|提示词/)
  const missing = classifyWorkbenchIssue('尚未配置 API Key')
  assert.equal(missing.kind, 'unconfigured')
  assert.equal(missing.canOpenSettings, true)
  assert.match(missing.actionLabel, /设置/)
  const unavailable = classifyWorkbenchIssue('HTTP 503 Service Unavailable: upstream busy')
  assert.equal(unavailable.kind, 'unavailable')
  assert.equal(unavailable.canRetry, true)
  const empty = classifyWorkbenchIssue('no rows', { kind: 'empty', query: '雨夜' })
  assert.equal(empty.kind, 'empty')
  assert.equal(empty.canClearSearch, true)
  assert.match(empty.title, /雨夜/)
  const raw = '401 Unauthorized api_key=sk-live-secret123456 Authorization: Bearer abc.def.ghi key 123e4567-e89b-12d3-a456-426614174000 https://x.test/?token=topsecret'
  const redacted = redactTechnicalDetail(raw)
  assert.equal(/sk-live-secret123456|abc\.def\.ghi|123e4567-e89b|topsecret/.test(redacted), false)
  assert.match(redacted, /••••/)
  const issues = classifyWorkbenchIssue(raw)
  assert.equal(issues.kind, 'unconfigured')
  assert.equal(/secret123456|topsecret/.test(issues.copyText), false)
  assert.equal(/secret123456|topsecret/.test(friendlyTaskError(raw).detail), false)
})

test('slot drop intent distinguishes append, replace and reject before drop', () => {
  const mode = { slots: ['base', 'character', 'outfit', 'extra'] }
  const libPayload = { kind: 'library', entry: { category: 'outfits', id: 'o1' } }
  const empty = slotDropIntent({ base: [], character: [], outfit: [], extra: [] }, 'outfit', libPayload, mode, 3)
  assert.equal(empty.action, 'append')
  assert.equal(empty.label, '追加到服饰')
  const replace = slotDropIntent({ base: [{ uid: 'old' }], character: [], outfit: [], extra: [] }, 'base', libPayload, mode, 3)
  assert.equal(replace.action, 'replace')
  assert.equal(replace.label, '替换原图')
  const duplicate = slotDropIntent({ base: [], character: [], outfit: [{ uid: 'library:outfits:o1' }], extra: [] }, 'outfit', libPayload, mode, 3)
  assert.equal(duplicate.action, 'reject')
  assert.match(duplicate.reason, /已在/)
  const full = slotDropIntent({ base: [], character: [{ uid: 'a' }], outfit: [{ uid: 'b' }], extra: [{ uid: 'c' }] }, 'outfit', libPayload, mode, 3)
  assert.equal(full.action, 'reject')
  assert.match(full.reason, /已满 3 张/)
  const missing = slotDropIntent({}, 'scene', libPayload, mode, 3)
  assert.equal(missing.action, 'reject')
  assert.match(missing.reason, /没有/)
  assert.equal(nextTargetSlot(['character', 'outfit', 'pose'], 'outfit', 1), 'pose')
  assert.equal(nextTargetSlot(['character', 'outfit', 'pose'], 'pose', 1), 'character')
  assert.equal(nextTargetSlot(['character', 'outfit', 'pose'], 'character', -1), 'pose')
})

test('initial project workspace opens directly on the shots tab without a settings flash', () => {
  const projects = [
    { id: 'p1', name: '设定项目', shots: [] },
    { id: 'p2', name: '分镜项目', shots: [{ id: 's1', title: '镜头一', status: 'planned' }], characterIds: ['r1'] },
  ]
  const state = initialProjectWorkspaceState({ projects, activeId: 'p2' })
  assert.equal(state.selectedId, 'p2')
  assert.equal(state.draftProjectId, 'p2')
  assert.equal(state.activeTab, 'shots')
  assert.deepEqual(state.castIds, ['r1'])
  assert.equal(state.draft.name, '分镜项目')
  const fallback = initialProjectWorkspaceState({ projects, activeId: '' })
  assert.equal(fallback.selectedId, 'p1')
  assert.equal(fallback.activeTab, 'settings')
  const empty = initialProjectWorkspaceState({ projects: [], activeId: '' })
  assert.equal(empty.selectedId, '')
  assert.equal(empty.activeTab, 'settings')
})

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

test('role workspace navigation guard only blocks leaving a dirty role workspace', () => {
  assert.equal(shouldConfirmRoleLeave('role', 'create', true), true)
  assert.equal(shouldConfirmRoleLeave('role', 'assets', true), true)
  assert.equal(shouldConfirmRoleLeave('role', 'role', true), false)
  assert.equal(shouldConfirmRoleLeave('role', 'create', false), false)
  assert.equal(shouldConfirmRoleLeave('create', 'role', true), false)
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
  assert.deepEqual(MODE_ORDER, ['free', 'edit', 'wardrobe', 'character', 'pose', 'style'])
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

test('shelf asset routing sends categories to natural slots and respects extra', () => {
  const free = { slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'] }
  assert.equal(slotForShelfAsset('library', 'outfits', 'character', free), 'outfit')
  assert.equal(slotForShelfAsset('library', 'characters', 'outfit', free), 'character')
  assert.equal(slotForShelfAsset('library', 'poses', 'character', free), 'pose')
  assert.equal(slotForShelfAsset('library', 'outfits', 'extra', free), 'extra')
  assert.equal(slotForShelfAsset('gallery', 'costume', 'character', free), 'outfit')
  assert.equal(slotForShelfAsset('gallery', 'pose', 'outfit', free), 'pose')
  assert.equal(slotForShelfAsset('gallery', 'face', 'character', free), 'extra')
  const edit = { slots: ['base', 'character', 'extra'] }
  assert.equal(slotForShelfAsset('library', 'poses', 'character', edit), 'extra')
  assert.equal(slotForShelfAsset('library', 'unknown', 'base', edit), 'base')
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

  assert.equal(recordUnitCostText({ unitPrice: 1.5, costCurrency: 'CNY' }), '¥1.50/张')
  assert.equal(recordUnitCostText({ cost: 3, costCurrency: 'USD', files: ['a.png', 'b.png'] }), '$1.50/张')
  assert.equal(recordUnitCostText({ cost: 3, costCurrency: 'EUR', files: ['a.png'] }), 'EUR 3.00/张')
  assert.equal(recordUnitCostText({ cost: 3, costKnown: false, files: ['a.png'] }), '')
  assert.equal(recordUnitCostText({ cost: 0, files: ['a.png'] }), '')
  assert.equal(recordUnitCostText(null), '')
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

  const automation = automationPatch({
    resolution: '2K', aspect: '16:9', agentConfirmBeforeGenerate: false,
    autoOrganizeAfterGenerate: true, autoOrganizeTag: false, autoOrganizeFavoriteScore: 91,
    autoOrganizeLibraryCategory: 'outfits',
  })
  assert.deepEqual(Object.keys(automation), [
    'agentConfirmBeforeGenerate', 'autoReviewAfterGenerate',
    'autoOrganizeAfterGenerate', 'autoOrganizeTag', 'autoOrganizeDuplicate', 'autoOrganizeThumbnail',
    'autoOrganizeFavorite', 'autoOrganizeFavoriteScore', 'autoOrganizeProject', 'autoOrganizeFinal',
    'autoOrganizeLibrary', 'autoOrganizeLibraryCategory',
  ])
  assert.equal(automation.autoOrganizeAfterGenerate, true)
  assert.equal(automation.autoOrganizeTag, false)
  assert.equal(automation.autoOrganizeFavoriteScore, 91)
  assert.equal(automation.autoOrganizeLibraryCategory, 'outfits')
  assert.equal(Object.hasOwn(automation, 'resolution'), false)
  assert.equal(automation.agentConfirmBeforeGenerate, false)
  assert.equal(automation.autoReviewAfterGenerate, false)

  const generation = generationDefaultsPatch({
    resolution: '2K', aspect: '16:9', agentConfirmBeforeGenerate: false,
    autoOrganizeAfterGenerate: true, autoOrganizeTag: false,
  })
  assert.equal(generation.resolution, '2K')
  assert.equal(generation.aspect, '16:9')
  assert.equal(Object.hasOwn(generation, 'agentConfirmBeforeGenerate'), false)
  assert.equal(Object.hasOwn(generation, 'autoReviewAfterGenerate'), false)
  assert.equal(Object.keys(generation).some((key) => key.startsWith('autoOrganize')), false)

  const preset = {
    id: 'p1', name: '主模型', providerId: 'ark-seedream', apiKey: '', clearKey: false,
    configValues: { model: 'seedream' }, capabilityOverrides: {},
  }
  const settingsDraft = { resolution: '1K', aspect: '3:4', autoOrganizeAfterGenerate: false }
  const modelBase = modelSettingsSnapshot([preset], 'p1', settingsDraft)
  assert.equal(modelSettingsSnapshot([preset], 'p1', { ...settingsDraft, autoOrganizeAfterGenerate: true }), modelBase)
  assert.equal(modelSettingsSnapshot([preset], 'p1', { ...settingsDraft, agentConfirmBeforeGenerate: true }), modelBase)
  assert.notEqual(modelSettingsSnapshot([preset], 'p1', { ...settingsDraft, resolution: '2K' }), modelBase)
  assert.notEqual(modelSettingsSnapshot([{ ...preset, name: '新名称' }], 'p1', settingsDraft), modelBase)

  const automationBase = automationSettingsSnapshot(settingsDraft)
  assert.equal(automationSettingsSnapshot({ ...settingsDraft, resolution: '2K' }), automationBase)
  assert.notEqual(automationSettingsSnapshot({ ...settingsDraft, autoOrganizeAfterGenerate: true }), automationBase)
  assert.notEqual(automationSettingsSnapshot({ ...settingsDraft, agentConfirmBeforeGenerate: true }), automationBase)

  const account = accountDraftConfig({
    defaults: { resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque' },
  }, {
    id: 'acct-1', name: '方舟', providerId: 'ark-seedream', baseUrl: 'https://ark.example/api/v3',
    apiKeyEnv: 'ARK_API_KEY', timeoutSec: 45, retry: 2, concurrency: 3, hasKey: true, keyHint: '••••1234',
  }, {
    defaults: { baseUrl: '', apiKey: '', apiKeyEnv: 'ARK_API_KEY', model: 'seedream', modelProfile: '', timeoutSec: 30, retry: 1, concurrency: 2, pricePerImage: 0, priceCurrency: 'CNY' },
  })
  assert.equal(account.id, 'acct-1')
  assert.equal(account.hasKey, true)
  assert.equal(Object.hasOwn(account.configValues, 'model'), false)
  assert.equal(account.configValues.baseUrl, 'https://ark.example/api/v3')
  assert.equal(account.configValues.timeoutSec, 45)
  const accountPatch = accountConfigPatch({ ...account, apiKey: 'secret-new' }, {
    defaults: { baseUrl: '', apiKey: '', apiKeyEnv: 'ARK_API_KEY', model: 'seedream', timeoutSec: 30, retry: 1, concurrency: 2, pricePerImage: 0, priceCurrency: 'CNY' },
  })
  assert.equal(accountPatch.id, 'acct-1')
  assert.equal(accountPatch.providerId, 'ark-seedream')
  assert.equal(accountPatch.apiKey, 'secret-new')
  assert.equal(Object.hasOwn(accountPatch, 'model'), false)

  const model = modelDraftConfig({
    defaults: { resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque' },
  }, {
    id: 'model-1', name: '5.5 主力', accountId: 'acct-1', providerId: 'ark-seedream', model: 'doubao-seedream-5-5-261028', modelProfile: '5.5', pricePerImage: 0, priceCurrency: 'CNY', hasKey: true,
  }, {
    defaults: { baseUrl: '', apiKey: '', apiKeyEnv: 'ARK_API_KEY', model: 'seedream', modelProfile: '', timeoutSec: 30, retry: 1, concurrency: 2, pricePerImage: 0, priceCurrency: 'CNY' },
  }, account)
  assert.equal(model.accountId, 'acct-1')
  assert.equal(model.accountName, '方舟')
  assert.equal(model.configValues.model, 'doubao-seedream-5-5-261028')
  assert.equal(Object.hasOwn(model.configValues, 'baseUrl'), false)
  assert.equal(model.apiKey, '')
  const modelPatch = modelConfigPatch(model, {
    defaults: { baseUrl: '', apiKey: '', apiKeyEnv: 'ARK_API_KEY', model: 'seedream', modelProfile: '', timeoutSec: 30, retry: 1, concurrency: 2, pricePerImage: 0, priceCurrency: 'CNY' },
  })
  assert.equal(modelPatch.accountId, 'acct-1')
  assert.equal(modelPatch.model, 'doubao-seedream-5-5-261028')
  assert.equal(Object.hasOwn(modelPatch, 'apiKey'), false)
  assert.equal(Object.hasOwn(modelPatch, 'baseUrl'), false)

  const freshAccount = newAccountDraft('acct-2', 'ark-seedream', { defaults: { baseUrl: '', apiKey: '', apiKeyEnv: 'ARK_API_KEY', model: 'seedream', timeoutSec: 30, retry: 1, concurrency: 2 } })
  assert.equal(freshAccount.providerId, 'ark-seedream')
  const freshModel = newModelDraft('model-2', freshAccount, { id: 'ark-seedream', defaults: { baseUrl: '', apiKey: '', apiKeyEnv: 'ARK_API_KEY', model: 'seedream', modelProfile: '', timeoutSec: 30, retry: 1, concurrency: 2 } }, { defaults: {} })
  assert.equal(freshModel.accountId, 'acct-2')
  assert.equal(presetDisplayName({ id: 'p1', name: 'Seedream 5.5 主力', model: 'doubao-seedream-5-5-261028' }), 'Seedream 5.5 主力')
  assert.equal(presetDisplayName({ id: 'p2', name: '', model: 'doubao-seedream-4-0-260415' }), 'doubao-seedream-4-0-260415')
  assert.equal(presetDisplayName({ id: 'p3', name: '   ', model: '' }), 'p3')
  assert.equal(presetDisplayName(null), '')

  const storageBase = storageSettingsSnapshot({ root: 'D:/data', libraryDir: '', outputsDir: '', migrate: false })
  assert.equal(storageSettingsSnapshot({ root: 'D:/data', libraryDir: '', outputsDir: '', migrate: true }), storageBase)
  assert.notEqual(storageSettingsSnapshot({ root: 'E:/data', libraryDir: '', outputsDir: '', migrate: false }), storageBase)
  assert.equal(stableStringify({ b: 1, a: 2 }), stableStringify({ a: 2, b: 1 }))
})

test('annotation base ref preserves history lineage and marks request payload', () => {
  const source = { type: 'history', historyId: 'h-ann', index: 2 }
  const annotated = {
    type: 'upload', role: 'base', tmpId: 'u-ann', annotation: true, annotationSource: source,
  }
  assert.deepEqual(lineageOfRefs([annotated]), { parentHistoryId: 'h-ann', parentImageIndex: 2 })
  assert.equal(refPayload(annotated).annotation, true)
  assert.equal(Object.hasOwn(refPayload(annotated), 'annotationSource'), false)
  assert.equal(lineageOfRefs([{ type: 'upload', role: 'base', annotation: true, annotationSource: { type: 'history', historyId: 'h2', index: 0 } }]).parentHistoryId, 'h2')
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

  assert.equal(roleConsistencyScoreInfo({ consistency: { status: 'pending' } }).label, '无评分')
  assert.equal(roleConsistencyScoreInfo({ consistency: { status: 'failed', score: 0 } }).label, '0 分')
  assert.equal(roleConsistencyScoreInfo({ consistency: { status: 'passed', score: 0 } }).text, '0 分 · 通过')
  assert.deepEqual(
    roleVersionRefChanges(
      { refs: [{ id: 'r1', label: '正面' }, { id: 'r2', label: '旧发型' }] },
      { refs: [{ id: 'r1', label: '正面' }, { id: 'r3', label: '新服装' }] },
    ),
    { added: ['新服装'], removed: ['旧发型'] },
  )
  const compare = roleVersionCompare(
    { appearance: '旧外观', refs: [{ id: 'r1', label: '正面', primary: true }], consistency: { score: 0, status: 'failed' } },
    { appearance: '新外观', refs: [{ id: 'r1', label: '正面' }, { id: 'r2', label: '头像', primary: true }], consistency: { status: 'pending' } },
  )
  assert.deepEqual(compare.added, ['头像'])
  assert.deepEqual(compare.removed, [])
  assert.equal(compare.beforeScore.label, '0 分')
  assert.equal(compare.afterScore.label, '无评分')
  assert.equal(compare.beforePrimary.id, 'r1')
  assert.equal(compare.afterPrimary.id, 'r2')
  assert.ok(compare.rows.some((r) => r.label === '外观描述'))
})

test('project switch resets shot editing/filter/compare and keeps candidates scoped to current project', () => {
  const projects = [
    { id: 'p1', name: '项目一', characterIds: ['r1'], shots: [{ id: 's1', status: 'done', historyId: 'h1', candidateHistoryIds: ['h1'] }] },
    { id: 'p2', name: '项目二', shots: [{ id: 's2', status: 'planned' }, { id: 's3', status: 'done', historyId: 'h2', candidateHistoryIds: ['h2', 'h3'] }] },
  ]
  assert.equal(nextSelectedProjectId({ projects, selectedId: 'missing', activeId: 'p2' }), 'p2')
  assert.equal(nextSelectedProjectId({ projects, selectedId: 'p1', activeId: 'p2' }), 'p1')
  assert.equal(nextSelectedProjectId({ projects: [], selectedId: 'p1', activeId: 'p1' }), '')
  assert.equal(nextSelectedProjectId({ projects, selectedId: 'p1', newMode: true }), '')
  const finalShot = { status: 'done', finalHistoryId: 'final-image' }
  assert.equal(projectSwitchState({ shots: [finalShot] }).activeTab, 'final')
  assert.equal(projectSwitchState({ shots: [finalShot, { status: 'planned' }] }).activeTab, 'shots')

  const switched = projectSwitchState(projects[1])
  assert.equal(switched.selectedId, 'p2')
  assert.equal(switched.shotFilter, 'all')
  assert.equal(switched.editingShotId, '')
  assert.equal(switched.activeTab, 'shots')
  assert.equal(switched.compareA, null)
  assert.deepEqual(switched.castIds, [])
  assert.equal(switched.draft.name, '项目二')

  assert.deepEqual(candidateIdsOfProject(projects[0].shots), ['h1'])
  assert.deepEqual(candidateIdsOfProject(projects[1].shots), ['h2', 'h3'])

  const selection = projectShotSelection(projects[1].shots, { shotFilter: 'review', batchRunningIds: ['s2'] })
  assert.deepEqual(selection.activeShots.map((s) => s.id), ['s2', 's3'])
  assert.deepEqual(selection.filteredShots.map((s) => s.id), ['s3'])
  assert.equal(selection.stageCounts.running, 1)
  assert.equal(selection.stageCounts.review, 1)
  const runningFilter = projectShotSelection(projects[1].shots, { shotFilter: 'running', batchRunningIds: ['s2'] })
  assert.deepEqual(runningFilter.filteredShots.map((s) => s.id), ['s2'])

  assert.equal(buildExportQuery({ includeAssets: true, includeRoles: false, includeFinals: true }), '?assets=1&roles=0&finals=1')
  assert.equal(buildExportQuery(), '?assets=0&roles=0&finals=0')
  assert.equal(bytesLabelOf(0), '0 B')
  assert.equal(bytesLabelOf(2048), '2.0 KB')

  const shots = [
    { id: 'a', title: '一', status: 'done', finalHistoryId: 'h-a', historyId: 'h-a' },
    { id: 'b', title: '二', status: 'done', historyId: 'h-b' },
    { id: 'c', title: '三', status: 'failed' },
  ]
  const sequence = buildReviewSequence(shots, { 'h-a': { id: 'h-a', review: { overall: 88 } }, 'h-b': { id: 'h-b', review: { overall: 55 } } })
  const unfinalized = filterReviewSequence(sequence, 'unfinalized')
  assert.deepEqual(unfinalized.map((item) => item.shot.id), ['b', 'c'])
  const issues = filterReviewSequence(sequence, 'issues')
  assert.deepEqual(issues.map((item) => item.shot.id), ['b', 'c'])
  assert.equal(issues[0].low, true)
  assert.equal(issues[1].failed, true)
  assert.equal(unfinalized[0].prevFinalized.shot.id, 'a')
  assert.equal(nextReviewItem(unfinalized, 'b').shot.id, 'c')
  assert.equal(nextReviewItem(unfinalized, 'c'), null)

  const project = { characterIds: ['role-1'], outfitMode: 'inherit', outfit: '', refs: [] }
  const adjacent = [
    { id: 's1', status: 'done', finalHistoryId: 'h1', outfitMode: 'text', outfit: '白衬衫', refs: [] },
    { id: 's2', status: 'planned', outfitMode: 'text', outfit: '蓝外套', refs: [] },
  ]
  const hints = shotAdjacentDiffHints(project, adjacent)
  assert.ok(hints.some((hint) => hint.key === 'outfit'))
  const targetHint = hints.find((hint) => hint.key === 'outfit')
  const intended = acknowledgeShotDiff({}, targetHint)
  assert.equal(activeShotDiffHints(project, adjacent, intended).some((hint) => hint.key === 'outfit'), false)
  adjacent[1].outfit = '红外套'
  assert.equal(activeShotDiffHints(project, adjacent, intended).some((hint) => hint.key === 'outfit'), true)

  const gallery = buildShotCandidateGallery(
    { id: 's9', title: '候选镜头', prompt: '雨夜', historyId: 'h2', finalHistoryId: 'h1', candidateHistoryIds: ['h1', 'h2'] },
    { h1: { id: 'h1', prompt: '定稿提示', aspect: '16:9', review: { overall: 88 } }, h2: { id: 'h2', prompt: '候选提示', aspect: '16:9' } },
  )
  assert.deepEqual(gallery.map((item) => item.ref.historyId), ['h1', 'h2'])
  assert.match(gallery[0].caption, /定稿/)
  assert.match(gallery[1].caption, /候选结果/)
  assert.match(gallery[0].meta.join(' '), /AI 评图 88 分/)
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

test('assistant dock recommends context actions without calling a model', () => {
  assert.deepEqual(DOCK_TARGETS.map((t) => t.id), ['prompt', 'requirement'])
  assert.equal(dockTargetOf('unknown').id, 'prompt')
  assert.equal(dockTargetOf('requirement').label, '自动要求')
  assert.deepEqual(recommendDockActions({ target: 'prompt', value: '', context: {}, available: false }), [])

  const empty = recommendDockActions({ target: 'prompt', value: '', context: {}, available: true })
  assert.deepEqual(empty.map((a) => a.id), ['prompt-write'])
  assert.equal(empty[0].primary, true)

  const basic = recommendDockActions({ target: 'prompt', value: '雨夜少女', context: {}, available: true })
  assert.deepEqual(basic.map((a) => a.id), ['prompt-optimize', 'prompt-concrete', 'prompt-deai', 'prompt-concise'])
  assert.equal(basic[0].primary, true)
  assert.ok(basic.length <= 4)
  assert.ok(basic.every((a) => a.kind === 'rewrite'))

  const reviewed = recommendDockActions({ target: 'prompt', value: '雨夜少女', context: { recentReview: '综合评分：72/100' }, available: true })
  assert.equal(reviewed[0].id, 'prompt-review')
  assert.equal(reviewed[0].primary, true)
  assert.equal(reviewed[0].goal.includes('评图'), true)
  assert.equal(reviewed.filter((a) => a.id === 'prompt-optimize').length, 1)

  const compared = recommendDockActions({ target: 'prompt', value: '雨夜少女', context: { recentCompare: '推荐：B' }, available: true })
  assert.equal(compared[0].id, 'prompt-compare')

  const reqEmpty = recommendDockActions({ target: 'requirement', value: '', context: {}, available: true })
  assert.equal(reqEmpty[0].id, 'requirement-write')
  const req = recommendDockActions({ target: 'requirement', value: '保持人物一致', context: {}, available: true })
  assert.deepEqual(req.map((a) => a.id), ['requirement-optimize', 'requirement-concise'])
  assert.equal(req[0].primary, true)
})

test('assistant dock guards stale suggestions and restores compact threads safely', () => {
  assert.equal(isSuggestionStale({ baseValue: '旧值' }, '旧值'), false)
  assert.equal(isSuggestionStale({ baseValue: '旧值' }, '新值'), true)
  assert.equal(isSuggestionStale(null, '新值'), false)

  const entries = [
    { id: 'u1', kind: 'chat', role: 'user', content: '  问一句  ' },
    { id: 's1', kind: 'suggestion', target: 'prompt', text: '建议文本', status: 'running' },
    { id: 's2', kind: 'suggestion', target: 'requirement', baseline: 'x', baseValue: '旧要求', text: '新要求', status: 'ready', applied: 'replace', actionLabel: '优化要求' },
    { id: 'e1', kind: 'suggestion', target: 'prompt', text: '失败', status: 'error' },
    { id: 'a1', kind: 'chat', role: 'assistant', content: '  回复  ', model: 'm1' },
  ]
  const revived = reviveDockEntries({ entries })
  assert.deepEqual(revived.map((e) => e.id), ['u1', 's2', 'a1'])
  assert.equal(revived[1].target, 'requirement')
  assert.equal(revived[1].targetLabel, '自动要求')
  assert.equal(revived[1].applied, 'replace')
  assert.equal(revived[1].status, 'ready')
  assert.deepEqual(chatMessagesFromEntries(entries), [
    { role: 'user', content: '问一句' },
    { role: 'assistant', content: '回复' },
  ])
  const many = []
  for (let i = 0; i < MAX_DOCK_CHAT_MESSAGES + 4; i++) many.push({ id: 'c' + i, kind: 'chat', role: i % 2 ? 'assistant' : 'user', content: '内容 ' + i })
  assert.equal(chatMessagesFromEntries(many).length, MAX_DOCK_CHAT_MESSAGES)
  assert.equal(chatMessagesFromEntries(many).slice(-1)[0].content, '内容 ' + (MAX_DOCK_CHAT_MESSAGES + 3))

  assert.equal(dockThreadStorageKey('s1'), 'dsh-iwb:assistant-dock:v1:s1')
  assert.equal(dockThreadStorageKey(''), 'dsh-iwb:assistant-dock:v1:default')
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map()
  globalThis.localStorage = {
    getItem(k) { return store.has(k) ? store.get(k) : null },
    setItem(k, v) { store.set(k, String(v)) },
    removeItem(k) { store.delete(k) },
  }
  try {
    writeDockThread('s1', revived)
    const loaded = readDockThread('s1')
    assert.deepEqual(loaded.map((e) => e.id), ['u1', 's2', 'a1'])
    writeDockThread('s1', [])
    assert.deepEqual(readDockThread('s1'), [])
    assert.equal(store.has(dockThreadStorageKey('s1')), false)
  } finally {
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage)
    else delete globalThis.localStorage
  }
})

test('applyProjectShot restores effective roles even when the shot also has scene refs', () => {
  const roleCalls = []
  const ctx = {
    activeShotId: '', editKind: 'create', effectiveMode: 'free', projectId: '',
    aspects: ['1:1'], resolutions: ['1K'],
    applySelectedRoleIds: function (ids, mode) { roleCalls.push([ids.slice(), mode]) },
    applyShotRefs: function () { return true },
    setActiveShotId: function () {}, setAspect: function () {}, setProjectId: function () {},
    setProjects: function () {}, setPrompt: function () {}, setRequirementEdits: function () {},
    setResolution: function () {}, setStyle: function () {}, setWorkspace: function () {},
    showToast: function () {}, switchMode: function () {},
  }
  const actions = createWorkbenchProjects(ctx)
  const project = { id: 'p1', characterIds: ['cast-1', 'cast-2'], refs: [] }
  const shotWithRole = {
    id: 's1', title: '镜头一', mode: 'character', prompt: 'p', roleIds: ['role-c'], refs: [
      { type: 'library', category: 'scenes', id: 'scene-1', role: 'scene', label: '教室', file: 's.png' },
    ],
  }
  actions.applyProjectShot(project, shotWithRole)
  assert.deepEqual(roleCalls[0], [['role-c'], 'character'])
  const shotInherited = { id: 's2', title: '镜头二', mode: 'character', prompt: 'p', roleIds: [], refs: shotWithRole.refs }
  actions.applyProjectShot(project, shotInherited)
  assert.deepEqual(roleCalls[1], [['cast-1', 'cast-2'], 'character'])
})

test('role wordcard mapping and field limits match server role fields', () => {
  assert.equal(wordcardGroupForField('hair'), 'hair')
  assert.equal(wordcardGroupForField('signature'), 'accessories')
  assert.equal(wordcardGroupForField('defaultOutfit'), 'outfit')
  assert.equal(wordcardGroupForField('unknown'), '')
  assert.equal(WORDCARD_GROUP_LABELS.accessories, '标志配饰')
  assert.equal(fieldMaxLenOf('defaultOutfit'), 120)
  assert.equal(fieldMaxLenOf('face'), 2000)
  assert.equal(fieldMaxLenOf('missing'), 0)
  assert.equal(ROLE_FIELD_LIMITS.eyes, 500)
})

test('insertWord appends with Chinese comma, skips duplicates and rejects overflow', () => {
  assert.deepEqual(insertWord('', '黑长直', 2000), { ok: true, reason: 'added', value: '黑长直' })
  assert.deepEqual(insertWord('黑长直', '红瞳', 500), { ok: true, reason: 'added', value: '黑长直，红瞳' })
  assert.deepEqual(insertWord('黑长直，', ' 红瞳 ', 500), { ok: true, reason: 'added', value: '黑长直，红瞳' })
  assert.deepEqual(insertWord('黑长直，红瞳', '黑长直', 2000), { ok: false, reason: 'exists', value: '黑长直，红瞳' })
  assert.deepEqual(insertWord('黑长直', '  ', 2000), { ok: false, reason: 'invalid', value: '黑长直' })
  assert.equal(fieldHasWord('银色长发，黑框眼镜', '黑框眼镜'), true)
  assert.equal(fieldHasWord('银色长发', '黑长直'), false)
  assert.equal(fieldHasWord('abc', ''), false)

  const limit = insertWord('已经写了十个字的描述', '新词条', 12)
  assert.equal(limit.ok, false)
  assert.equal(limit.reason, 'too_long')
  assert.equal(limit.value, '已经写了十个字的描述')
  assert.equal(limit.limit, 12)
  assert.equal('已经写了十个字的描述，新词条'.length > 12, true)

  const exact = insertWord('ab', 'cd', 5)
  assert.equal(exact.ok, true)
  assert.equal(exact.value, 'ab，cd')
  const overByOne = insertWord('ab', 'cde', 5)
  assert.equal(overByOne.ok, false)
  assert.equal(overByOne.reason, 'too_long')
})

test('storyViewerItems keeps shot order, defaults to finals, and optionally includes latest unfinalized results', () => {
  const shots = [
    { id: 's1', title: '一', finalHistoryId: 'h1' },
    { id: 's2', title: '二', historyId: 'h2', candidateHistoryIds: ['h0'] },
    { id: 's3', title: '三', candidateHistoryIds: ['h3a', 'h3b'] },
    { id: 's4', title: '四', finalHistoryId: 'h4', historyId: 'h4-latest' },
    { id: 's5' },
  ]
  assert.deepEqual(storyViewerItems(shots), [
    { shotId: 's1', title: '一', historyId: 'h1', unfinalized: false },
    { shotId: 's4', title: '四', historyId: 'h4', unfinalized: false },
  ])
  assert.deepEqual(storyViewerItems(shots, true), [
    { shotId: 's1', title: '一', historyId: 'h1', unfinalized: false },
    { shotId: 's2', title: '二', historyId: 'h2', unfinalized: true },
    { shotId: 's3', title: '三', historyId: 'h3a', unfinalized: true },
    { shotId: 's4', title: '四', historyId: 'h4', unfinalized: false },
  ])
  assert.deepEqual(storyViewerItems(null, true), [])

  const records = {
    h1: { id: 'h1', status: 'done', files: ['a.png'] },
    h2: { id: 'h2', status: 'done', files: [] },
    h3a: { id: 'h3a', status: 'failed', files: ['x.png'] },
    h3b: { id: 'h3b', status: 'done', files: ['b.png'] },
    h4: { id: 'h4', status: 'done', files: ['c.png'] },
  }
  assert.deepEqual(storyViewerItems([
    { id: 's1', title: '有效定稿', finalHistoryId: 'h1' },
    { id: 's2', title: '缺失定稿', finalHistoryId: 'missing' },
    { id: 's3', title: '空文件定稿', finalHistoryId: 'h2' },
    { id: 's4', title: '缺定稿但有候选', historyId: 'h2', candidateHistoryIds: ['h3a', 'h3b'] },
    { id: 's5', title: '无有效结果', historyId: 'h2' },
  ], true, records), [
    { shotId: 's1', title: '有效定稿', historyId: 'h1', unfinalized: false },
    { shotId: 's4', title: '缺定稿但有候选', historyId: 'h3b', unfinalized: true },
  ])
})

test('isShotBatchGeneratable only includes planned/failed shots not already running locally', () => {
  const shots = [
    { id: 's1', status: 'planned' },
    { id: 's2', status: 'failed' },
    { id: 's3', status: 'done' },
    { id: 's4', status: 'running' },
    { id: 's5', status: 'skipped' },
    { id: 's6', status: 'planned' },
  ]
  assert.deepEqual(shots.filter((shot) => isShotBatchGeneratable(shot, ['s6'])).map((shot) => shot.id), ['s1', 's2'])
  assert.equal(isShotBatchGeneratable(null), false)
})

test('nextStoryIndex clamps at boundaries and handles Home/End', () => {
  assert.equal(nextStoryIndex(0, 0, 'ArrowRight'), 0)
  assert.equal(nextStoryIndex(0, 3, 'ArrowRight'), 1)
  assert.equal(nextStoryIndex(2, 3, 'ArrowRight'), 2)
  assert.equal(nextStoryIndex(0, 3, 'ArrowLeft'), 0)
  assert.equal(nextStoryIndex(2, 3, 'ArrowLeft'), 1)
  assert.equal(nextStoryIndex(1, 3, 'Home'), 0)
  assert.equal(nextStoryIndex(1, 3, 'End'), 2)
  assert.equal(nextStoryIndex(99, 3, 'End'), 2)
  assert.equal(nextStoryIndex(-5, 3, 'ArrowLeft'), 0)
  assert.equal(nextStoryIndex(1, 3, 'Enter'), 1)
})

test('skippedShotSummary limits listed titles and reports remaining count', () => {
  const skipped = Array.from({ length: 7 }, (_, i) => ({ shotId: 's' + i, title: '镜头' + i, reason: '没有定稿图' }))
  const summary = skippedShotSummary(skipped, 5)
  assert.equal(summary.count, 7)
  assert.equal(summary.lines.length, 5)
  assert.equal(summary.lines[0], '镜头0（没有定稿图）')
  assert.equal(summary.more, 2)
  assert.deepEqual(skippedShotSummary(null, 5), { count: 0, lines: [], more: 0 })
  assert.deepEqual(skippedShotSummary([{ shotId: 'raw', reason: '定稿文件缺失' }], 5), {
    count: 1, lines: ['raw（定稿文件缺失）'], more: 0,
  })
})

test('requestRefSlots maps library/history/role/upload refs to urls and marks missing ones', () => {
  assert.deepEqual(requestRefSlots(null), [])
  assert.deepEqual(requestRefSlots({}), [])
  const slots = requestRefSlots({
    requestRefs: [
      { type: 'library', category: 'outfits', id: 'l1', file: 'shirt.png', role: 'outfit', label: '白衬衫' },
      { type: 'history', historyId: 'h1', index: 2, role: 'base', label: '上一轮结果' },
      { type: 'role', roleId: 'r1', refId: 'f1', role: 'character', label: '主角' },
      { type: 'upload', tmpId: 't1', role: 'pose', label: '上传姿势' },
      { type: 'library', category: 'scenes', id: '', role: 'scene', label: '缺失场景' },
      { type: 'role', roleId: 'r2', role: 'character' },
    ],
  })
  assert.equal(slots.length, 6)
  assert.deepEqual({ label: slots[0].label, role: slots[0].role, missing: slots[0].missing, url: slots[0].url }, {
    label: '白衬衫', role: 'outfit', missing: false,
    url: '/api/image-workbench/file?lib=outfits&id=l1&f=shirt.png',
  })
  assert.equal(slots[1].url, '/api/image-workbench/file?h=h1&i=2')
  assert.equal(slots[1].missing, false)
  assert.equal(slots[2].url, '/api/image-workbench/file?role=r1&ref=f1')
  assert.equal(slots[2].missing, false)
  assert.equal(slots[3].url, '/api/image-workbench/file?tmp=t1')
  assert.equal(slots[3].missing, false)
  assert.equal(slots[4].missing, true)
  assert.equal(slots[4].url, '')
  assert.equal(slots[4].label, '缺失场景')
  assert.equal(slots[5].missing, true)
  assert.equal(slots[5].label, '角色参考')
  assert.equal(new Set(slots.map((s) => s.key)).size, 6)
})

test('acknowledgeShotDiff and activeShotDiffHints persist acknowledged differences until signatures change', () => {
  const project = { characterIds: [], outfitMode: 'inherit', outfit: '', refs: [] }
  const shots = [
    { id: 's1', status: 'planned', outfitMode: 'text', outfit: '白衬衫', refs: [] },
    { id: 's2', status: 'planned', outfitMode: 'text', outfit: '蓝外套', refs: [] },
  ]
  const hints = shotAdjacentDiffHints(project, shots)
  const outfitHint = hints.find((hint) => hint.key === 'outfit')
  assert.ok(outfitHint)
  assert.equal(activeShotDiffHints(project, shots, {}).some((hint) => hint.key === 'outfit'), true)

  const intended = acknowledgeShotDiff({}, outfitHint)
  assert.equal(intended['s2|outfit'], outfitHint.signature)
  assert.equal(activeShotDiffHints(project, shots, intended).some((hint) => hint.key === 'outfit'), false)

  const changed = [shots[0], { ...shots[1], outfit: '红外套' }]
  assert.equal(activeShotDiffHints(project, changed, intended).some((hint) => hint.key === 'outfit'), true)

  const refsChanged = [
    shots[0],
    { ...shots[1], refs: [{ type: 'library', category: 'scenes', id: 'scene-new', role: 'scene' }] },
  ]
  assert.equal(activeShotDiffHints(project, refsChanged, intended).some((hint) => hint.key === 'outfit'), false)
  assert.equal(activeShotDiffHints(project, refsChanged, intended).some((hint) => hint.key === 'refs'), true)

  const longRefs = Array.from({ length: 20 }, (_, i) => ({
    type: 'library', role: 'scene', category: 'scenes', id: 'ref-' + i + '-' + 'x'.repeat(100), file: 'f'.repeat(180), label: 'L' + i,
  }))
  const longHints = shotAdjacentDiffHints(project, [
    { id: 'l1', status: 'planned', outfitMode: 'text', outfit: '白衬衫', refs: [] },
    { id: 'l2', status: 'planned', outfitMode: 'text', outfit: '蓝外套', refs: longRefs },
  ])
  assert.ok(longHints.length >= 2)
  assert.ok(longHints.every((hint) => typeof hint.signature === 'string' && hint.signature.length <= 32))

  const cleared = { ...intended }
  delete cleared['s2|outfit']
  assert.equal(activeShotDiffHints(project, shots, cleared).some((hint) => hint.key === 'outfit'), true)

  assert.deepEqual(shotBatchIdsOf([
    { id: 'a', batchId: 'mtx-a' }, { id: 'b', batchId: '' }, { id: 'c', batchId: 'mtx-b' }, { id: 'd', batchId: 'mtx-a' },
  ]), ['mtx-a', 'mtx-b'])
})

test('effectiveRoleIds prefers shot roleIds and falls back to project cast capped at three', () => {
  assert.deepEqual(effectiveRoleIds({ characterIds: ['a', 'b', 'c', 'd'] }, { roleIds: [] }), ['a', 'b', 'c'])
  assert.deepEqual(effectiveRoleIds({ characterIds: ['a', 'b'] }, { roleIds: ['x', 'x', 'y', 'z', 'w'] }), ['x', 'y', 'z'])
  assert.deepEqual(effectiveRoleIds({}, { roleIds: ['x'] }), ['x'])
  assert.deepEqual(effectiveRoleIds({}, {}), [])
})

test('path helpers encode ids and keep the shared API prefix', () => {
  assert.equal(historyImagePath('id/a', 2), '/api/image-workbench/file?h=id%2Fa&i=2')
  assert.equal(roleRefPath('r 1', 'f/2'), '/api/image-workbench/file?role=r%201&ref=f%2F2')
  assert.equal(libraryPath({ category: 'outfits', id: 'o1', cover: 'c.png' }), '/api/image-workbench/file?lib=outfits&id=o1&f=c.png')
  assert.equal(styleSamplePath('2.5d'), '/api/image-workbench/file?style=2.5d')
})

test('lightbox item view normalizes titles, bodies and metadata', () => {
  const history = lightboxItemView({
    caption: '雨夜街景', title: '雨夜街景 · 冷调', body: '  霓虹灯下的人物  ',
    kindLabel: '生成结果', meta: ['16:9', '2K', '', '  3:4  ', null],
  })
  assert.deepEqual(history, {
    title: '雨夜街景 · 冷调', body: '霓虹灯下的人物', kindLabel: '生成结果', meta: ['16:9', '2K', '3:4'],
  })
  const longCaption = '这是一段很长的提示词，需要收进灯箱的说明区而不是标题栏。'.repeat(3)
  const fallback = lightboxItemView({ caption: longCaption })
  assert.equal(fallback.title, '图片预览')
  assert.equal(fallback.kindLabel, '图片预览')
  assert.equal(fallback.body, longCaption)
  const explicitBody = lightboxItemView({ caption: '短标题', body: '', meta: '单条信息' })
  assert.equal(explicitBody.title, '短标题')
  assert.equal(explicitBody.body, '')
  assert.deepEqual(explicitBody.meta, ['单条信息'])
  assert.deepEqual(lightboxItemView(null), { title: '图片预览', body: '', kindLabel: '图片预览', meta: [] })
})
