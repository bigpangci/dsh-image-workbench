import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'
import { apply, __test as indexTest } from '../lib/index.js'
import { updateConfig } from '../lib/config.js'
import { getWorkbenchContext, setWorkbenchContext, __resetContextForTest } from '../lib/context.js'
import { creativeBriefSnapshot, projectProgressOf } from '../lib/creative-brief.js'
import { workbenchDraftUpdateTool, imageReviewTool, projectManageTool, storyboardManageTool } from '../lib/creative-tools.js'
import { assetManage, historyQuery, roleManage } from '../lib/agent-tools.js'
import { registerImageCommand } from '../lib/commands.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { getJob } from '../lib/engine.js'
import { outputsRoot } from '../lib/paths.js'
import { saveEntry, getEntry } from '../lib/library.js'
import { createProject } from '../lib/projects.js'
import { createRole, getRole, roleLibraryText } from '../lib/roles.js'
import { cardActionPrompt, cardActionAttachment, toolCardActions } from '../src/client/shared/tool-actions.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`
const REVIEW_JSON = JSON.stringify({
  overall: 55,
  scores: { promptAdherence: 60, composition: 55, lighting: 58, anatomy: 40, artifacts: 45, characterConsistency: 70, styleMatch: 60 },
  issues: ['手部变形', '光线偏平'],
  suggestions: ['减少手部动作', '补暖色侧光'],
  suggestedPrompt: '雨夜街头的银发少女，双手自然垂放，暖色侧光',
  notes: '需要修正手部与光线',
})

function mockVisionContext() {
  const calls = []
  const llm = {
    async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
    stream(options) {
      calls.push(options)
      return (async function* () {
        yield { type: 'text-delta', index: 0, text: REVIEW_JSON }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const attachments = {
    async saveImage(input) {
      return { attachmentId: 'att-1', mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
    },
  }
  return {
    calls,
    ctx: {
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'test', model: 'vision-test' } } }
        if (name === 'attachments') return attachments
        return undefined
      },
    },
  }
}

function writeOutput(rel) {
  const abs = path.join(outputsRoot(), rel)
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, PNG_1X1)
}

function makePluginCtx() {
  const tools = []
  const effects = []
  const ctx = {
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
    tools: { register(def) { tools.push(def); return () => {} } },
    webServer: { register() { return () => {} } },
    logger: { info() {}, warn() {}, error() {} },
  }
  return {
    ctx,
    tools,
    tool(name) { return tools.find((t) => t.name === name) },
    dispose() { for (const fn of effects.reverse()) { try { fn() } catch { /* ignore */ } } },
  }
}

test('creative brief exposes presets, budget, progress, failures and next actions', async () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    updateConfig({
      activePresetId: 'brief-a',
      presets: [
        { id: 'brief-a', name: '草稿 A', providerId: 'ark-seedream', apiKey: 'secret-a', model: 'model-a', pricePerImage: 1, priceCurrency: 'CNY' },
        { id: 'brief-b', name: '定稿 B', providerId: 'ark-seedream', apiKey: 'secret-b', model: 'model-b', pricePerImage: 3, priceCurrency: 'CNY', capabilities: { resolutions: ['1K', '2K'], aspects: ['1:1', '3:4'] } },
      ],
      defaults: { resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque', watermark: false },
    })
    const project = createProject({
      name: '东京项目',
      type: 'scene',
      styleKeywords: '东京街景、雨后',
      shots: [
        { title: '失败镜头', prompt: '东京街角', mode: 'free', status: 'failed' },
        { title: '已定稿镜头', prompt: '东京夜景', mode: 'free', status: 'done', finalHistoryId: 'hist-final' },
      ],
    })
    appendHistory({
      id: 'hist-low', status: 'done', prompt: '低分结果', mode: 'free', aspect: '1:1', resolution: '1K',
      projectId: project.id, review: { overall: 52, issues: ['构图太散'], suggestions: ['收紧构图'], suggestedPrompt: '收紧构图的东京街景' },
      files: ['2026-01/low.png'],
    })
    setWorkbenchContext({
      workspace: 'create', mode: 'edit', prompt: '把背景换成海边', refs: [], projectId: project.id, presetId: 'brief-a',
    }, 'brief-session')

    const updated = workbenchDraftUpdateTool({ presetId: 'brief-b' }, 'brief-session')
    assert.equal(updated.draft.presetId, 'brief-b')
    assert.equal(getWorkbenchContext('brief-session').presetId, 'brief-b')
    assert.throws(() => workbenchDraftUpdateTool({ presetId: 'missing-preset' }, 'brief-session'), (e) => e.status === 400)
    assert.equal(getWorkbenchContext('brief-session').presetId, 'brief-b')

    const brief = creativeBriefSnapshot('brief-session')
    assert.equal(brief.presetId, 'brief-b')
    assert.equal(brief.effectivePresetId, 'brief-b')
    assert.equal(brief.activePreset.name, '定稿 B')
    assert.equal(brief.activePreset.price.known, true)
    assert.equal(brief.activePreset.price.unitPrice, 3)
    assert.equal(brief.activePreset.hasKey, true)
    assert.equal(Object.hasOwn(brief.presets[0], 'apiKey'), false)
    assert.equal(brief.presets.every((p) => !String(p.keyHint).includes('secret')), true)
    assert.deepEqual(brief.activePreset.capabilities.aspects, ['1:1', '3:4'])
    assert.equal(brief.budget.settings.currency, 'CNY')
    assert.equal(brief.project.progress.total, 2)
    assert.equal(brief.project.progress.finalized, 1)
    assert.equal(brief.project.progress.nextShot.title, '失败镜头')
    assert.equal(brief.conflicts.some((c) => c.code === 'missing_required_slot'), true)
    assert.equal(brief.recentFailures.some((h) => h.id === 'hist-low' && h.review.overall === 52), true)
    assert.equal(brief.nextActions.some((a) => a.id === 'resolve_conflicts'), true)
    assert.equal(brief.nextActions.some((a) => a.id === 'preview_review_prompt'), true)
    assert.equal(brief.nextActions.some((a) => a.id === 'next_shot'), true)
    assert.ok(projectProgressOf(project).counts.failed === 1)
    const h = makePluginCtx()
    try {
      apply(h.ctx)
      const raw = await h.tool('workbench_context').execute({}, { agent: { id: 'brief-session' } })
      const viaTool = JSON.parse(raw)
      assert.equal(viaTool.presetId, 'brief-b')
      assert.equal(viaTool.presets.length >= 2, true)
      assert.equal(viaTool.presets.some((p) => p.id === 'brief-a') && viaTool.presets.some((p) => p.id === 'brief-b'), true)
      assert.equal(viaTool.nextActions.some((a) => a.id === 'resolve_conflicts'), true)
    } finally {
      h.dispose()
    }
    const undone = workbenchDraftUpdateTool({ action: 'undo' }, 'brief-session')
    assert.equal(undone.ok, true)
    assert.equal(undone.draft.presetId, 'brief-a')
    assert.equal(getWorkbenchContext('brief-session').presetId, 'brief-a')
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('creative brief refreshes recentResult, session scope, unpriced usage and generation limits', () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    appendHistory({
      id: 'other-session-new', status: 'done', sessionId: 'other-session', prompt: '其他会话新图',
      files: ['2026-01/other.png'], costKnown: false, cost: null, createdAt: '2026-12-21T10:00:00.000Z',
    })
    appendHistory({
      id: 'hist-a', status: 'done', sessionId: 'brief-session-2', prompt: '旧结果',
      files: ['2026-01/a.png'], costKnown: false, cost: null, createdAt: '2026-12-20T10:00:00.000Z',
    })
    appendHistory({
      id: 'hist-b', status: 'done', sessionId: 'brief-session-2', prompt: '最新结果',
      files: ['2026-01/b.png'], costKnown: false, cost: null, createdAt: '2026-12-21T09:00:00.000Z',
    })
    setWorkbenchContext({
      workspace: 'create', mode: 'free', prompt: '继续', refs: [],
      recentResult: { id: 'old-context', prompt: '旧上下文', files: [] },
    }, 'brief-session-2')

    const brief = creativeBriefSnapshot('brief-session-2')
    assert.equal(brief.recentResult.id, 'hist-b')
    assert.equal(brief.recentResult.prompt, '最新结果')
    assert.equal(brief.recentResults[0].id, 'hist-b')
    assert.equal(brief.recentResults.some((item) => item.id === 'other-session-new'), false)
    assert.equal(brief.recentFailures.some((item) => item.id === 'other-session-new'), false)
    assert.equal(brief.budget.summary.unpricedCount, 2)
    assert.equal(brief.budget.summary.unpricedImages, 2)
    assert.equal(brief.budget.pricing.configured, true)
    assert.equal(brief.budget.pricing.unitPrice, 0.13)
    assert.equal(brief.generationLimits.promptMaxChars, 600)
    assert.equal(brief.generationLimits.maxRefs, 10)
    assert.equal(brief.generationLimits.agentConfirmBeforeGenerate, true)
  } finally {
    cleanupRoot(dir)
  }
})

test('role_library and image_history support batch id queries', async () => {
  const dir = makeTempRoot()
  try {
    const a = createRole({ name: '批量角色甲', appearance: '银发' })
    const b = createRole({ name: '批量角色乙', appearance: '黑发' })
    const text = roleLibraryText({ ids: [a.id, b.id, 'missing-role'] })
    assert.match(text, /批量角色甲/)
    assert.match(text, /批量角色乙/)
    assert.match(text, /没找到角色：「missing-role」/)
    appendHistory({ id: 'hist-batch-a', status: 'done', prompt: '历史 A', files: ['2026-01/a.png'] })
    appendHistory({ id: 'hist-batch-b', status: 'done', prompt: '历史 B', files: ['2026-01/b.png'] })
    const out = historyQuery({ ids: ['hist-batch-a', 'hist-batch-b', 'missing-history'] })
    assert.equal(out.ok, true)
    assert.deepEqual(out.items.map((item) => item.id), ['hist-batch-a', 'hist-batch-b'])
    assert.deepEqual(out.missing, ['missing-history'])
  } finally {
    cleanupRoot(dir)
  }
})

test('image_generate sourceHistoryId continues from history and passes requirement', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    configureMockProvider(mock.baseUrl, { defaults: { agentConfirmBeforeGenerate: false } })
    writeOutput('2026-01/source.png')
    appendHistory({ id: 'source-h', status: 'done', files: ['2026-01/source.png'], prompt: '雨夜东京少女', mode: 'free', aspect: '1:1', resolution: '1K' })
    const h = makePluginCtx()
    try {
      apply(h.ctx)
      const tool = h.tool('image_generate')
      assert.ok(tool)
      const out = await tool.execute({
        sourceHistoryId: 'source-h',
        prompt: '把背景换成海边日落',
        requirement: '保持人物姿势和服装不变',
        aspect: '1:1',
        resolution: '1K',
      }, {})
      assert.equal(out.ok, true)
      assert.ok(out.id)
      const record = findHistory(out.id)
      assert.equal(record.mode, 'edit')
      assert.equal(record.requirement, '保持人物姿势和服装不变')
      assert.equal(record.refs.some((r) => r.role === 'base'), true)
      assert.match(record.apiPrompt, /把背景换成海边日落/)
      assert.match(mock.requests[0].body.prompt, /保持人物姿势和服装不变/)
      const missing = await tool.execute({ sourceHistoryId: 'missing-history', prompt: '继续改' }, {})
      assert.equal(missing.ok, false)
      assert.match(missing.message, /历史记录不存在/)
      const meta = tool.output.presentationMeta({}, out)
      assert.equal(meta.actions.some((a) => a.id === 'edit' && a.historyId === out.id), true)
      assert.equal(meta.presetId, record.presetId)
      assert.ok(meta.presetName)
      const normalized = indexTest.normalizeToolArgs({
        prompt: '多来源参考',
        references: [
          { type: 'history', historyId: 'source-h', role: 'base' },
          { type: 'upload', tmpId: 'tmp-1', role: 'extra' },
        ],
      })
      assert.deepEqual(normalized.refs.map((r) => r.type), ['history', 'upload'])
      assert.equal(normalized.refs[0].role, 'base')
      assert.equal(normalized.refs[1].tmpId, 'tmp-1')
      const inherited = indexTest.normalizeToolArgs({ sourceHistoryId: 'source-h', prompt: '继承源参数' })
      assert.equal(inherited.mode, 'edit')
      assert.equal(inherited.aspect, '1:1')
      assert.equal(inherited.resolution, '1K')
      assert.ok(inherited.inheritedFrom.includes('aspect'))
      assert.ok(inherited.inheritedFrom.includes('resolution'))
      const overridden = indexTest.normalizeToolArgs({ sourceHistoryId: 'source-h', prompt: '覆盖画幅', aspect: '3:4' })
      assert.equal(overridden.aspect, '3:4')
      assert.equal(overridden.inheritedFrom.includes('aspect'), false)
    } finally {
      h.dispose()
    }
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('image_review returns suggestedDraftPatch and can apply review suggestions to workbench draft', async () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    writeOutput('2026-01/review-src.png')
    appendHistory({
      id: 'review-src', status: 'done', files: ['2026-01/review-src.png'], prompt: '雨夜街头银发少女',
      mode: 'free', style: 'film', aspect: '1:1', resolution: '1K', requirement: '保持自然',
    })
    setWorkbenchContext({ workspace: 'create', mode: 'free', prompt: '旧草稿', refs: [] }, 'review-session')
    const mock = mockVisionContext()
    const result = await imageReviewTool(mock.ctx, {
      historyId: 'review-src', applyToDraft: true, attachSource: true,
    }, { sessionId: 'review-session' })
    assert.equal(result.ok, true)
    assert.equal(result.review.overall, 55)
    assert.equal(result.suggestedDraftPatch.prompt, '雨夜街头的银发少女，双手自然垂放，暖色侧光')
    assert.equal(result.suggestedActions.some((a) => a.tool === 'workbench_draft_update'), true)
    assert.equal(result.draftApplied, true)
    assert.equal(result.draftUpdate.action, 'apply')
    assert.equal(result.draftUpdate.draft.mode, 'edit')
    assert.equal(result.draftUpdate.draft.prompt, '雨夜街头的银发少女，双手自然垂放，暖色侧光')
    assert.equal(result.draftUpdate.draft.refs.some((r) => r.type === 'history' && r.historyId === 'review-src' && r.role === 'base'), true)
    assert.equal(getWorkbenchContext('review-session').prompt, '雨夜街头的银发少女，双手自然垂放，暖色侧光')
    assert.equal(getWorkbenchContext('review-session').mode, 'edit')
    await assert.rejects(
      imageReviewTool(mock.ctx, { historyIds: ['review-src'], applyToDraft: true }),
      (e) => e.status === 400 && /批量评图不支持/.test(e.message),
    )
    assert.equal(mock.calls.length, 1)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('asset_manage previews and applies metadata changes, role_manage sets primary ref, storyboard next loads pending shot', async () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    const first = saveEntry({ category: 'outfits', name: '旧外套', tags: ['旧'], description: '旧说明', images: [{ name: '图', dataUrl }] })
    const second = saveEntry({ category: 'outfits', name: '旧衬衫', tags: ['旧'], description: '旧说明', images: [{ name: '图', dataUrl }] })

    const listed = await assetManage({ action: 'list', category: 'outfits', query: '旧' })
    assert.equal(listed.ok, true)
    assert.equal(listed.items.length, 2)
    assert.equal(listed.items.some((e) => e.name === '旧外套'), true)

    const preview = await assetManage({ action: 'update', category: 'outfits', id: first.id, name: '新外套', tags: ['秋装', '外套'], description: '新说明' })
    assert.equal(preview.ok, true)
    assert.equal(preview.previewOnly, true)
    assert.equal(preview.changes.some((c) => c.field === 'name' && c.after === '新外套'), true)
    assert.equal(getEntry('outfits', first.id).name, '旧外套')

    const applied = await assetManage({ action: 'update', category: 'outfits', id: first.id, name: '新外套', tags: ['秋装', '外套'], description: '新说明', apply: true })
    assert.equal(applied.ok, true)
    assert.equal(applied.applied, true)
    assert.equal(getEntry('outfits', first.id).name, '新外套')

    const batchPreview = await assetManage({
      action: 'batch_update',
      items: [
        { category: 'outfits', id: first.id, name: '批量外套', tags: ['批量'] },
        { category: 'outfits', id: second.id, toCategory: 'props', name: '批量道具' },
      ],
    })
    assert.equal(batchPreview.previewOnly, true)
    assert.equal(batchPreview.count, 2)
    assert.equal(getEntry('outfits', second.id).name, '旧衬衫')
    const batchApplied = await assetManage({
      action: 'batch_update', apply: true,
      items: [
        { category: 'outfits', id: first.id, name: '批量外套', tags: ['批量'] },
        { category: 'outfits', id: second.id, toCategory: 'props', name: '批量道具' },
      ],
    })
    assert.equal(batchApplied.applied, true)
    assert.equal(getEntry('outfits', first.id).name, '批量外套')
    assert.equal(getEntry('props', second.id).name, '批量道具')

    const role = createRole({
      name: '基准角色', appearance: '银发少女',
      refs: [
        { dataUrl, label: '旧基准', refRole: '脸部', primary: true },
        { dataUrl, label: '备用图', refRole: '参考图' },
      ],
    })
    const roleBefore = getRole(role.id)
    assert.equal(roleBefore.refs.find((r) => r.primary).label, '旧基准')
    const primary = await roleManage({ action: 'setPrimaryRef', id: role.id, refId: roleBefore.refs[1].id })
    assert.equal(primary.ok, true)
    assert.equal(primary.role.refs.find((r) => r.primary).id, roleBefore.refs[1].id)
    const refUpdated = await roleManage({ action: 'updateRef', id: role.id, refId: roleBefore.refs[1].id, label: '新基准', refRole: '头像' })
    assert.equal(refUpdated.ok, true)
    assert.equal(refUpdated.role.refs.find((r) => r.id === roleBefore.refs[1].id).refRole, '头像')

    const project = createProject({
      name: '分镜项目',
      shots: [
        { title: '镜头 A', prompt: '第一镜', mode: 'free', status: 'done', finalHistoryId: 'final-1' },
        { title: '镜头 B', prompt: '第二镜', mode: 'free', status: 'failed' },
      ],
    })
    const next = storyboardManageTool({ action: 'next', projectId: project.id }, 'storyboard-session')
    assert.equal(next.ok, true)
    assert.equal(next.shot.title, '镜头 B')
    assert.equal(next.draft.draft.prompt, '第二镜')
    assert.equal(next.progress.nextShot.id, next.shot.id)
    assert.equal(getWorkbenchContext('storyboard-session').prompt, '第二镜')

    const attached = storyboardManageTool({
      action: 'attach_result', projectId: project.id, shotId: next.shot.id, historyId: 'new-result', final: true,
    }, 'storyboard-session')
    assert.equal(attached.ok, true)
    assert.equal(attached.shot.status, 'done')
    assert.equal(attached.shot.finalHistoryId, 'new-result')
    assert.equal(attached.progress.finalized, 2)
    const projectStatus = projectManageTool({ action: 'get', projectId: project.id }, 'storyboard-session')
    assert.equal(projectStatus.progress.finalized, 2)
    assert.equal(projectStatus.progress.nextShot, null)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('/image command supports --preset, --project and edit <historyId>', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const commands = []
  try {
    updateConfig({
      activePresetId: 'cmd-a',
      presets: [
        { id: 'cmd-a', name: '命令 A', providerId: 'ark-seedream', baseUrl: mock.baseUrl, apiKey: 'key-a', model: 'model-a' },
        { id: 'cmd-b', name: '命令 B', providerId: 'ark-seedream', baseUrl: mock.baseUrl, apiKey: 'key-b', model: 'model-b' },
      ],
      defaults: { resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque', watermark: false, agentConfirmBeforeGenerate: false },
    })
    registerImageCommand({}, { register(def) { commands.push(def); return () => {} } })
    const cmd = commands[0]
    assert.ok(cmd)
    const project = createProject({ name: '东京项目', styleKeywords: '东京雨夜', shots: [] })
    const preview = await cmd.handler({
      rawInput: '--preset "命令 B" --project 东京项目 一只坐在窗边的猫',
      agent: { session: { id: 'cmd-session' } }, attachments: [], signal: new AbortController().signal,
    })
    assert.equal(preview.kind, 'success')
    assert.match(preview.text, /模型：命令 B · model-b/)
    assert.match(preview.text, /项目：东京项目/)
    const token = /\/image confirm (cfm-[A-Za-z0-9-]+)/.exec(preview.text)[1]
    const confirmed = await cmd.handler({
      rawInput: 'confirm ' + token,
      agent: { session: { id: 'cmd-session' } }, attachments: [], signal: new AbortController().signal,
    })
    assert.equal(confirmed.kind, 'success')
    const jobId = /job-[A-Za-z0-9-]+/.exec(confirmed.text)[0]
    const done = await waitForJob(getJob, jobId, 5000)
    assert.equal(done.status, 'done')
    assert.equal(done.presetId, 'cmd-b')
    assert.equal(findHistory(done.items[0].historyId).projectId, project.id)
    assert.equal(mock.requests[0].body.model, 'model-b')
    assert.match(mock.requests[0].body.prompt, /东京雨夜/)

    writeOutput('2026-01/cmd-source.png')
    appendHistory({
      id: 'cmd-source', status: 'done', files: ['2026-01/cmd-source.png'], prompt: '旧猫图',
      mode: 'free', aspect: '1:1', resolution: '1K', presetId: 'cmd-a',
    })
    const editPreview = await cmd.handler({
      rawInput: 'edit cmd-source 把背景换成海边',
      agent: { session: { id: 'cmd-session' } }, attachments: [], signal: new AbortController().signal,
    })
    assert.equal(editPreview.kind, 'success')
    assert.match(editPreview.text, /模式：edit/)
    assert.match(editPreview.text, /命令 A · model-a/)
    const editToken = /\/image confirm (cfm-[A-Za-z0-9-]+)/.exec(editPreview.text)[1]
    const editConfirmed = await cmd.handler({
      rawInput: 'confirm ' + editToken,
      agent: { session: { id: 'cmd-session' } }, attachments: [], signal: new AbortController().signal,
    })
    assert.equal(editConfirmed.kind, 'success')
    const editJobId = /job-[A-Za-z0-9-]+/.exec(editConfirmed.text)[0]
    const editDone = await waitForJob(getJob, editJobId, 5000)
    assert.equal(editDone.status, 'done')
    const editRecord = findHistory(editDone.items[0].historyId)
    assert.equal(editRecord.mode, 'edit')
    assert.match(editRecord.apiPrompt, /把背景换成海边/)
    assert.equal(editRecord.requestRefs.some((r) => r.type === 'history' && r.historyId === 'cmd-source'), true)
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('client tool card actions derive actionable buttons and prompts', () => {
  const meta = {
    ok: true,
    historyId: 'hist-12345678',
    prompt: '雨夜街头',
    actions: [
      { id: 'edit', historyId: 'hist-12345678' },
      { id: 'review', historyId: 'hist-12345678' },
      { id: 'save_asset', historyId: 'hist-12345678' },
    ],
  }
  const actions = toolCardActions(meta)
  assert.deepEqual(actions.map((a) => a.label), ['继续修改', 'AI 评图', '存素材'])
  assert.match(cardActionPrompt('review', 'hist-12345678', meta), /AI 评图/)
  assert.match(cardActionPrompt('chat', 'hist-12345678', meta), /雨夜街头/)
  assert.equal(cardActionAttachment('hist-12345678').path, '/api/image-workbench/file?h=hist-12345678&i=0')
  assert.deepEqual(toolCardActions({ ok: false, historyId: 'x' }), [])
  const fallback = toolCardActions({ ok: true, images: ['h-1'] })
  assert.equal(fallback.some((a) => a.id === 'edit'), true)
})
