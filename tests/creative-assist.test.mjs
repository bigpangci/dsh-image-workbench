import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

import { getConfig, updateConfig } from '../lib/config.js'

import {
  getWorkbenchContext, setWorkbenchContext, updateWorkbenchDraft, workbenchContextText, __resetContextForTest,
} from '../lib/context.js'
import {
  imageReviewTool, projectManageTool, referenceAnalyzeTool, referenceSaveAssetTool, storyboardManageTool,
  workbenchDraftUpdateTool,
} from '../lib/creative-tools.js'
import { analyzeReference, saveReferenceAsAsset, __test as referenceTest } from '../lib/reference-assist.js'
import { reviewHistoryImage, normalizeReview } from '../lib/image-review.js'
import { listProjects, createProject, getProject, updateProject, deleteProject, addShots, updateShot, importProjects, __resetProjectsCacheForTest } from '../lib/projects.js'
import { planGeneration } from '../lib/engine.js'
import { refinePrompt } from '../lib/prompt-assist.js'
import { assistProject, assistProjectShot, auditProjectStoryboard, suggestProjectStyle, __test as projectAssistTest } from '../lib/project-assist.js'
import { createRole } from '../lib/roles.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { outputsRoot } from '../lib/paths.js'
import { registerCreativeSkills, CREATIVE_SKILLS } from '../lib/skills.js'
import { createHandler } from '../lib/http.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot } from './helpers.mjs'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function mockContext(output, extra = {}) {
  const calls = []
  const saved = []
  const llm = {
    async resolveModelInfo() { return extra.modelInfo || { inputModalities: ['text', 'image'] } },
    stream(options) {
      const index = calls.length
      calls.push(options)
      const text = Array.isArray(extra.outputs) ? extra.outputs[Math.min(index, extra.outputs.length - 1)] : output
      const kind = Array.isArray(extra.kinds) ? extra.kinds[Math.min(index, extra.kinds.length - 1)] : 'stop'
      return (async function* () {
        yield { type: 'text-delta', index: 0, text: text }
        yield { type: 'finish', reason: { kind } }
      })()
    },
  }
  const attachments = {
    async saveImage(input) {
      saved.push(input)
      return { attachmentId: 'att-' + saved.length, mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
    },
  }
  return {
    calls,
    saved,
    ctx: {
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'deepseek-official', model: 'deepseek-vision' } } }
        if (name === 'attachments') return attachments
        return undefined
      },
    },
  }
}

test('AI style suggestions normalize options and call the default model', async () => {
  const normalized = projectAssistTest.normalizeStyleOptions({
    options: [
      { name: '雨夜电影感', summary: '冷峻悬疑', keywords: '电影感、雨夜', palette: '青蓝', lighting: '侧逆光', camera: '中景', avoid: '不要文字' },
      { name: '' },
      { name: '温柔插画', keywords: '日系插画' },
      { name: '第四个会被截断' },
    ],
  })
  assert.equal(normalized.length, 3)
  assert.equal(normalized[0].name, '雨夜电影感')
  assert.equal(normalized[0].lighting, '侧逆光')
  assert.equal(projectAssistTest.normalizeStyleOptions({}).length, 0)

  const mock = mockContext('{"options":[{"name":"雨夜电影感","summary":"冷峻悬疑","keywords":"电影感、雨夜","palette":"青蓝","lighting":"侧逆光","camera":"中景","composition":"三分法","avoid":"不要文字"}]}')
  const res = await suggestProjectStyle(mock.ctx, { medium: '电影剧照', mood: '冷峻悬疑', extra: '雨夜城市' })
  assert.equal(res.ok, true)
  assert.equal(res.options.length, 1)
  assert.equal(res.options[0].name, '雨夜电影感')
  assert.match(mock.calls[0].messages[0].content[0].text, /电影剧照/)
  await assert.rejects(() => suggestProjectStyle(mock.ctx, {}), (e) => e.status === 400)
})

test('projects store style bible, fixed fields and shots; prompt adds project style', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1')
    const project = createProject({
      name: '雨夜侦探', type: 'scene', brief: '一套 4 张分镜', styleKeywords: '电影感、雨夜霓虹', palette: '青蓝 + 暖橙',
      lighting: '低调侧逆光', camera: '35mm 浅景深', avoid: '不要文字',
      refs: [{ type: 'library', category: 'scenes', id: 'scene-ref', file: '01.png', role: 'scene', label: '雨夜街角' }],
    })
    assert.equal(project.type, 'scene')
    assert.equal(project.refs.length, 1)
    assert.equal(project.refs[0].category, 'scenes')
    assert.equal(updateProject(project.id, { type: 'nope' }).type, 'general')
    assert.equal(listProjects().length, 1)
    assert.match(project.name, /雨夜侦探/)
    assert.equal(project.shots.length, 0)
    const updated = updateProject(project.id, { notes: '主角固定为霜蓝' })
    assert.equal(updated.notes, '主角固定为霜蓝')
    const marked = updateProject(project.id, {
      intendedShotDiffs: { 'shot-a|outfit': 'sig-1', 'shot-b|unknown': 'sig-2', '|roles': 'sig-3', 'shot-c|refs': 42 },
    })
    assert.deepEqual(marked.intendedShotDiffs, { 'shot-a|outfit': 'sig-1' })
    assert.deepEqual(getProject(project.id).intendedShotDiffs, { 'shot-a|outfit': 'sig-1' })
    assert.deepEqual(updateProject(project.id, { notes: '保留有意变化标记' }).intendedShotDiffs, { 'shot-a|outfit': 'sig-1' })
    const added = addShots(project.id, [
      { title: '街角相遇', prompt: '雨夜街角，青蓝霓虹，主角撑伞回头', mode: 'character', aspect: '16:9', style: 'film' },
      { title: '天台远眺', description: '天台边缘，城市灯光背景' },
    ])
    assert.equal(added.shots.length, 2)
    const shot = added.shots[0]
    const put = updateShot(project.id, shot.id, { historyId: 'img-1', status: 'done' })
    assert.equal(put.shot.historyId, 'img-1')
    assert.equal(put.shot.status, 'done')
    const refsPut = updateShot(project.id, shot.id, {
      refs: [
        { type: 'library', category: 'outfits', id: 'look-1', file: '01.png', role: 'outfit', label: '外套' },
        { type: 'history', historyId: 'img-2', index: 1, role: 'base' },
        { type: 'role', roleId: 'role-1', refId: 'ref-1', role: 'character', roleMain: true, name: '主角' },
        { type: 'upload', tmpId: 'ref-tmp-1', role: 'pose' },
        { type: 'bogus', id: 'ignored' },
      ],
    })
    assert.equal(refsPut.shot.refs.length, 4)
    assert.equal(refsPut.shot.refs[0].category, 'outfits')
    assert.equal(refsPut.shot.refs[1].index, 1)
    assert.equal(refsPut.shot.refs[2].roleMain, true)
    assert.equal(refsPut.shot.refs[3].tmpId, 'ref-tmp-1')
    assert.equal(updateShot(project.id, shot.id, { refs: [{ type: 'library', role: 'outfit' }] }).shot.refs.length, 0)

    const plan = planGeneration({ prompt: '雨夜街角', projectId: project.id, refs: [], mode: 'free' })
    assert.match(plan.fullPrompt, /【项目风格】/)
    assert.match(plan.fullPrompt, /电影感、雨夜霓虹/)
    assert.match(plan.fullPrompt, /不要文字/)
    assert.equal(plan.projectId, project.id)
    const shotPlan = planGeneration({ prompt: '雨夜街角', projectId: project.id, shotId: shot.id, refs: [], mode: 'free' })
    assert.equal(shotPlan.shotId, shot.id)
    assert.throws(() => planGeneration({ prompt: 'x', projectId: project.id, shotId: 'missing-shot', refs: [], mode: 'free' }), (e) => e.status === 400)
    assert.throws(() => planGeneration({ prompt: 'x', shotId: shot.id, refs: [], mode: 'free' }), (e) => e.status === 400)

    const tool = projectManageTool({ action: 'get', projectId: project.id }, 'sess-1')
    assert.equal(tool.compact, true)
    assert.match(tool.message, /雨夜侦探/)
    assert.match(tool.project.name, /雨夜侦探/)
    const fullTool = projectManageTool({ action: 'get', projectId: project.id, compact: false }, 'sess-1')
    assert.match(fullTool.summary, /雨夜侦探/)
    assert.equal(fullTool.compact, undefined)
    assert.equal(fullTool.project.shots.length, 2)
    const active = projectManageTool({ action: 'set_active', projectId: project.id }, 'sess-1')
    assert.equal(active.draft.projectId, project.id)
    assert.equal(getWorkbenchContext('sess-1').projectId, project.id)
    assert.match(workbenchContextText('sess-1'), /雨夜侦探/)

    const board = storyboardManageTool({ action: 'get', projectId: project.id }, 'sess-1')
    assert.equal(board.shots.length, 2)
    const applied = storyboardManageTool({ action: 'apply_shot', projectId: project.id, shotId: shot.id }, 'sess-1')
    assert.equal(applied.draft.draft.prompt, shot.prompt)
    assert.equal(applied.draft.draft.mode, 'character')
    assert.equal(getWorkbenchContext('sess-1').draftRevision >= 1, true)

    deleteProject(project.id)
    assert.equal(listProjects().length, 0)
  } finally { cleanupRoot(dir) }
})

test('project manage returns compact preflight checks and full project on demand', () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1')
    updateConfig({ defaults: { ...getConfig().defaults, promptMaxChars: 120, compactPrompt: true } })
    const longPrompt = '雨夜街角撑着透明雨伞回头的银发少女与霓虹灯牌倒影'.repeat(8)
    const created = projectManageTool({
      action: 'create',
      name: '预检项目',
      outfitMode: 'text',
      outfit: '黑色风衣',
      shots: [
        { title: '长镜头', prompt: longPrompt, mode: 'free', aspect: '16:9', style: 'film', outfitMode: 'text', outfit: '红色雨衣' },
        { title: '短镜头', prompt: '天台夜景', mode: 'free', outfitMode: 'inherit' },
      ],
    }, 'sess-preflight')
    assert.equal(created.ok, true)
    assert.equal(created.compact, true)
    assert.equal(created.project.shots, undefined)
    assert.equal(created.project.outfitMode, 'text')
    assert.equal(created.shots.length, 2)
    const first = created.shots[0]
    assert.equal(first.title, '长镜头')
    assert.equal(first.ok, true)
    assert.equal(first.outfit, '红色雨衣')
    assert.equal(first.maxChars, 120)
    assert.ok(first.promptChars <= 120)
    assert.equal(first.compacted, true)
    assert.equal(first.truncated, true)
    assert.ok(first.truncation && typeof first.truncation === 'object')
    assert.ok(first.warnings.some((w) => w.code === 'prompt_truncated' || w.code === 'requirement_truncated'))
    assert.equal(first.cost.known, true)
    assert.equal(typeof first.cost.amount, 'number')
    assert.equal(first.apiPrompt, undefined)
    assert.equal(created.shots[1].outfit, '黑色风衣')
    assert.equal(created.shots[1].truncated, false)
    assert.ok(created.checks.truncatedCount >= 1)
    assert.ok(created.checks.warningCount >= 1)
    assert.equal(created.checks.ok, true)
    assert.match(created.message, /完整项目/)

    const updated = projectManageTool({
      action: 'update',
      projectId: created.project.id,
      patch: {
        shots: [
          { id: first.shotId, title: '长镜头', prompt: '雨夜街角短提示词', mode: 'free', aspect: '16:9', style: 'film', outfitMode: 'text', outfit: '红色雨衣' },
          { id: created.shots[1].shotId, title: '短镜头', prompt: '天台夜景', mode: 'free', outfitMode: 'inherit' },
        ],
      },
    }, 'sess-preflight')
    assert.equal(updated.compact, true)
    assert.equal(updated.shots[0].truncated, false)
    assert.equal(updated.checks.truncatedCount, 0)

    const full = projectManageTool({ action: 'get', projectId: created.project.id, compact: false }, 'sess-preflight')
    assert.equal(full.compact, undefined)
    assert.equal(full.project.shots[0].prompt, '雨夜街角短提示词')
    assert.match(full.summary, /预检项目/)
    assert.match(full.summary, /雨夜街角短提示词/)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('project outfitMode can be switched after creation and persists', () => {
  const dir = makeTempRoot()
  try {
    const project = createProject({ name: '服装方案项目', outfitMode: 'text', outfit: '黑色风衣' })
    assert.equal(project.outfitMode, 'text')
    assert.equal(updateProject(project.id, { outfitMode: 'inherit' }).outfitMode, 'inherit')
    assert.equal(updateProject(project.id, { outfitMode: 'role', outfit: '' }).outfitMode, 'role')
    __resetProjectsCacheForTest()
    assert.equal(getProject(project.id).outfitMode, 'role')
    assert.equal(listProjects().find((p) => p.id === project.id).outfitMode, 'role')
    const back = updateProject(project.id, { outfitMode: 'text', outfit: '白色衬衫' })
    assert.equal(back.outfitMode, 'text')
    assert.equal(back.outfit, '白色衬衫')
  } finally { cleanupRoot(dir) }
})

test('prompt assist includes project style bible when projectId is active', async () => {
  const dir = makeTempRoot()
  try {
    const project = createProject({ name: '雨夜侦探', styleKeywords: '电影感、雨夜霓虹', avoid: '不要文字' })
    const mock = mockContext('{"prompt":"雨夜街角回头的少女，电影感霓虹","notes":"结合项目风格"}')
    const res = await refinePrompt(mock.ctx, { mode: 'free', prompt: '雨夜街角少女', projectId: project.id })
    assert.equal(res.ok, true)
    const userText = mock.calls[0].messages[0].content[0].text
    assert.match(userText, /雨夜侦探/)
    assert.match(userText, /电影感、雨夜霓虹/)
    assert.match(userText, /不要文字/)
  } finally { cleanupRoot(dir) }
})

test('project AI assist fills style bible fields and normalizes storyboard shots', async () => {
  const mock = mockContext(JSON.stringify({
    project: {
      styleKeywords: '电影感、雨夜霓虹、冷青蓝',
      palette: '冷青蓝 + 暖橙点缀',
      lighting: '低调侧逆光与湿润地面反光',
      camera: '35mm 浅景深',
      composition: '中心构图 + 大面积留白',
      avoid: '不要文字、不要卡通渲染',
      notes: '主角全程撑黑伞，保持雨夜连续性',
    },
    shots: [
      { title: '街角相遇', prompt: '雨夜街角，侦探撑黑伞回头，霓虹倒影与薄雾', mode: 'character', aspect: '16:9', resolution: '2K', style: 'film' },
      { title: '天台对峙', prompt: '天台边缘两人对峙，城市灯光在背后铺开', mode: 'sheet', aspect: '99:9', resolution: '8K', style: 'unknown' },
      { title: '空镜头', prompt: '', mode: 'free' },
    ],
    notes: '已按悬疑氛围补全',
  }))
  const res = await assistProject(mock.ctx, {
    name: '雨夜侦探',
    type: 'scene',
    brief: '一套悬疑短剧分镜，主角在雨夜城市追查线索',
    styleKeywords: '雨夜霓虹',
    shotCount: 3,
  })
  assert.match(mock.calls[0].messages[0].content[0].text, /项目类型：scene/)
  assert.equal(res.ok, true)
  assert.equal(res.suggestion.project.styleKeywords, '电影感、雨夜霓虹、冷青蓝')
  assert.equal(res.suggestion.project.palette, '冷青蓝 + 暖橙点缀')
  assert.equal(res.suggestion.shots.length, 2)
  assert.equal(res.suggestion.shots[0].mode, 'character')
  assert.equal(res.suggestion.shots[0].aspect, '16:9')
  assert.equal(res.suggestion.shots[1].mode, 'free')
  assert.equal(res.suggestion.shots[1].aspect, '')
  assert.equal(res.suggestion.shots[1].resolution, '')
  assert.equal(res.suggestion.shots[1].style, '')
  assert.equal(res.suggestion.notes, '已按悬疑氛围补全')
  const userText = mock.calls[0].messages[0].content[0].text
  assert.match(userText, /雨夜侦探/)
  assert.match(userText, /雨夜霓虹/)
  assert.match(userText, /3 个分镜镜头/)
})

test('project AI assist for Tokyo scenery scene does not warn for film preset wording and asks for environment details', async () => {
  const dir = makeTempRoot()
  try {
    const mock = mockContext(JSON.stringify({
      project: {
        styleKeywords: '电影感、浅景深、东京夜景',
        palette: '冷灰街道与暖橙灯笼',
        lighting: '傍晚至夜晚现场混合光，自然光与店铺灯光叠加',
        camera: '35mm 平视机位，背景自然虚化',
        composition: '前景街道遮挡与远景地标层次',
        avoid: '不要文字、不要塑料质感',
        notes: '保持东京街道与地标位置关系',
      },
      shots: [
        {
          title: '东京塔远景', prompt: '从增上寺前街口远望东京塔，画面带出电线、路牌与街边店铺杂物，店招文字虚化不可辨；东京塔远景大片，浅景深，傍晚现场混合光，前景电线杆形成遮挡层次',
          mode: 'free', aspect: '16:9', resolution: '2K', style: 'film',
        },
      ],
      notes: '东京场景分镜',
    }))
    const res = await assistProject(mock.ctx, {
      name: '东京风光', type: 'scene', brief: '东京城市风光与街景，场景环境', styleKeywords: '东京、城市、夜景', shotCount: 1,
    })
    assert.equal(res.ok, true)
    assert.equal(mock.calls[0].messages[0].content[0].text.includes('项目类型：scene'), true)
    assert.match(mock.calls[0].system, /场景 \/ 环境镜头多写建筑与街道材质/)
    assert.match(mock.calls[0].system, /场景 \/ 环境项目默认不要选 film/)
    const warnings = res.suggestion.shots[0].warnings
    assert.deepEqual(warnings, [])
  } finally { cleanupRoot(dir) }
})

test('project AI assist includes associated character identity and action diversity rules', async () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '宁宁', appearance: '黑色长发、红瞳', persona: '冷静敏锐的侦探' })
    const mock = mockContext(JSON.stringify({
      project: { styleKeywords: '电影感' },
      shots: [{ title: '巷口发现', prompt: '宁宁蹲在巷口查看地上的线索，雨水打湿衣角', mode: 'character', aspect: '16:9', resolution: '1K' }],
      notes: '已结合角色',
    }))
    const res = await assistProject(mock.ctx, {
      name: '雨夜侦探',
      brief: '悬疑短剧分镜',
      characterIds: [role.id],
      shotCount: 2,
    })
    assert.equal(res.ok, true)
    assert.deepEqual(res.characters, ['宁宁'])
    assert.match(mock.calls[0].system, /【关联角色】/)
    assert.match(mock.calls[0].system, /禁止多个镜头复用同一站姿/)
    assert.match(mock.calls[0].system, /去 AI 味|避免堆砌空泛大片词/)
    assert.match(mock.calls[0].system, /写着招牌文字虚化不可辨|招牌文字虚化不可辨/)
    assert.equal(Array.isArray(res.suggestion.shots[0].warnings), true)
    assert.ok(res.suggestion.shots[0].warnings.some((w) => w.code === 'character_hair_missing'))
    const userText = mock.calls[0].messages[0].content[0].text
    assert.match(userText, /【关联角色】/)
    assert.match(userText, /名字：宁宁/)
    assert.match(userText, /黑色长发、红瞳/)
    assert.match(userText, /冷静敏锐的侦探/)
  } finally { cleanupRoot(dir) }
})

test('project AI assist asks for per-shot outfits and keeps role default outfit optional', async () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '宁宁', appearance: '黑色长发、红瞳', defaultOutfit: '银白色珠饰礼服' })
    const mock = mockContext(JSON.stringify({
      project: { styleKeywords: '电影感', outfit: '' },
      shots: [
        { title: '街角', prompt: '宁宁在街角侧身行走', mode: 'character', outfit: '白 T 恤 + 短牛仔裤' },
        { title: '泳池', prompt: '宁宁在泳池边坐下拨水', mode: 'character', outfit: '浅蓝泳衣外搭白衬衫' },
      ],
    }))
    const res = await assistProject(mock.ctx, {
      name: '夏日写真', brief: '城市与泳池的夏日分镜', characterIds: [role.id], shotCount: 2,
    })
    assert.equal(res.ok, true)
    assert.equal(res.suggestion.shots[0].outfit, '白 T 恤 + 短牛仔裤')
    assert.equal(res.suggestion.shots[0].outfitMode, 'text')
    assert.equal(res.suggestion.shots[1].outfit, '浅蓝泳衣外搭白衬衫')
    assert.equal(res.suggestion.shots[1].outfitMode, 'text')
    assert.equal(res.suggestion.project.outfit || '', '')
    assert.equal(res.suggestion.project.outfitMode, undefined)
    assert.match(mock.calls[0].system, /角色 \/ 故事类项目每个镜头填写 outfit/)
    assert.match(mock.calls[0].system, /场景 \/ 商品 \/ 通用项目如画面没有人物则 outfit 留空/)
    assert.match(mock.calls[0].system, /同一项目不同镜头应尽量更换服装/)
    assert.match(mock.calls[0].system, /不能直接照搬角色默认服装/)
    const userText = mock.calls[0].messages[0].content[0].text
    assert.match(userText, /默认服装（仅作设定参考，不要在每个镜头照搬）：银白色珠饰礼服/)
  } finally { cleanupRoot(dir) }
})

test('project AI assist retries once when the model truncates JSON and reports truncation clearly', async () => {
  const dir = makeTempRoot()
  try {
    const valid = JSON.stringify({
      project: { styleKeywords: '写实人像、自然光' },
      shots: [{ title: '窗边侧影', prompt: '窗边自然光下的少女侧身回头，白衬衫，浅景深虚化背景', mode: 'character' }],
      notes: '已补全',
    })
    const retryMock = mockContext('', {
      outputs: ['{"project":{"styleKeywords":"写实人像、自然光"}', valid],
      kinds: ['length', 'stop'],
    })
    const res = await assistProject(retryMock.ctx, { name: '小宁写真', brief: '自然光 JK 写真', shotCount: 1 })
    assert.equal(res.ok, true)
    assert.equal(res.suggestion.project.styleKeywords, '写实人像、自然光')
    assert.equal(res.suggestion.shots.length, 1)
    assert.equal(retryMock.calls.length, 2)
    assert.match(retryMock.calls[1].messages[2].content[0].text, /不是完整合法的 JSON/)
    assert.match(retryMock.calls[1].messages[2].content[0].text, /shots 必须正好 1 条/)
    assert.ok(retryMock.calls[1].maxTokens > retryMock.calls[0].maxTokens)

    const broken = mockContext('', {
      outputs: ['{"project":{"styleKeywords":"写实人像"'],
      kinds: ['length'],
    })
    await assert.rejects(
      assistProject(broken.ctx, { name: '小宁写真', shotCount: 1 }),
      (e) => e.status === 502 && /截断/.test(e.message),
    )
    assert.equal(broken.calls.length, 2)

    const shotRetryMock = mockContext('', {
      outputs: ['{"shot":{"title":"窗边', JSON.stringify({ shot: { title: '窗边侧影', prompt: '窗边自然光下的少女侧身回头，白衬衫', mode: 'character' } })],
      kinds: ['length', 'stop'],
    })
    const shotRes = await assistProjectShot(shotRetryMock.ctx, { name: '小宁写真', shotCount: 1 })
    assert.equal(shotRes.ok, true)
    assert.equal(shotRes.shot.title, '窗边侧影')
    assert.equal(shotRetryMock.calls.length, 2)
  } finally { cleanupRoot(dir) }
})

test('project shot assist continues existing shots and supports append-only mode and feedback refinement', async () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '宁宁', appearance: '黑色长发、红瞳', defaultOutfit: '银白色珠饰礼服' })
    const existingShots = [
      { title: '街角相遇', prompt: '雨夜街角，宁宁撑黑伞回头', mode: 'character', aspect: '16:9', resolution: '1K', outfit: '黑色风衣' },
      { title: '追踪脚步', prompt: '宁宁沿着湿漉漉的巷子快步追踪', mode: 'character', outfit: '黑色风衣' },
    ]
    const shotMock = mockContext(JSON.stringify({
      shot: { title: '巷口线索', prompt: '宁宁蹲在巷口查看地上的反光碎片，雨水打湿风衣下摆，霓虹倒映在积水中', mode: 'character', aspect: '16:9', resolution: '1K', style: '', outfit: '湿透的黑色风衣' },
      notes: '紧接追踪镜头，补一个发现线索的动作特写',
    }))
    const shotRes = await assistProjectShot(shotMock.ctx, {
      name: '雨夜侦探', type: 'storyboard', brief: '雨夜追查线索的悬疑短剧分镜',
      styleKeywords: '雨夜霓虹', characterIds: [role.id], shotCount: 1,
      existingShots,
      instruction: '紧接上一镜，补一个发现线索的特写',
    })
    assert.equal(shotRes.ok, true)
    assert.equal(shotRes.shot.title, '巷口线索')
    assert.equal(shotRes.shot.outfitMode, 'text')
    assert.equal(shotRes.shot.outfit, '湿透的黑色风衣')
    assert.equal(shotRes.existingShotsCount, 2)
    assert.equal(Array.isArray(shotRes.shot.warnings), true)
    const shotUserText = shotMock.calls[0].messages[0].content[0].text
    assert.match(shotUserText, /【已有镜头（按顺序共 2 个/)
    assert.match(shotUserText, /1\. 街角相遇/)
    assert.match(shotUserText, /2\. 追踪脚步/)
    assert.match(shotUserText, /【本次镜头要求】紧接上一镜/)
    assert.match(shotUserText, /名字：宁宁/)
    assert.match(shotMock.calls[0].system, /新镜头接在最后一个镜头之后继续推进/)
    assert.match(shotMock.calls[0].system, /多轮调整/)

    const refineMock = mockContext(JSON.stringify({
      shot: { title: '巷口线索', prompt: '低机位贴近积水的巷口，宁宁蹲下拾起反光碎片，低机位构图与雨夜霓虹倒影', mode: 'character', aspect: '16:9', resolution: '1K', outfit: '湿透的黑色风衣' },
      notes: '按反馈改成低机位并保留线索动作',
    }))
    const refined = await assistProjectShot(refineMock.ctx, {
      name: '雨夜侦探', type: 'storyboard', brief: '雨夜追查线索的悬疑短剧分镜',
      existingShots,
      messages: [
        { role: 'assistant', content: JSON.stringify(shotRes.shot) },
        { role: 'user', content: '改成低机位，保留蹲下拾取线索的动作' },
      ],
    })
    assert.equal(refined.ok, true)
    assert.match(refined.shot.prompt, /低机位/)
    assert.equal(refineMock.calls[0].messages.length, 3)
    assert.equal(refineMock.calls[0].messages[1].role, 'assistant')
    assert.deepEqual(refineMock.calls[0].messages[1].source, { kind: 'model', provider: 'deepseek-official', model: 'deepseek-vision' })
    assert.match(refineMock.calls[0].messages[1].content[0].text, /巷口线索/)
    assert.equal(refineMock.calls[0].messages[2].role, 'user')
    assert.match(refineMock.calls[0].messages[0].content[0].text, /在上一版镜头基础上定向修改/)
    await assert.rejects(
      assistProjectShot(refineMock.ctx, { name: '雨夜侦探', messages: [{ role: 'assistant', content: '上一版' }] }),
      (e) => e.status === 400,
    )

    const appendMock = mockContext(JSON.stringify({
      project: { styleKeywords: '不应写入的设定' },
      shots: [{ title: '天台对峙', prompt: '天台边缘，宁宁与神秘人对峙，雨后城市灯光在背后铺开', mode: 'character', aspect: '16:9', resolution: '1K', outfit: '湿透的黑色风衣' }],
      notes: '接在追踪镜头之后，补一个对峙转折',
    }))
    const appendRes = await assistProject(appendMock.ctx, {
      name: '雨夜侦探', brief: '雨夜追查线索的悬疑短剧分镜',
      existingShots, appendOnly: true, shotCount: 1, extra: '补一个天台对峙的转折镜头',
    })
    assert.equal(appendRes.ok, true)
    assert.equal(appendRes.suggestion.appendOnly, true)
    assert.deepEqual(appendRes.suggestion.project, {})
    assert.equal(appendRes.suggestion.shots.length, 1)
    assert.equal(appendRes.suggestion.shots[0].title, '天台对峙')
    assert.equal(appendRes.existingShotsCount, 2)
    const appendUserText = appendMock.calls[0].messages[0].content[0].text
    assert.match(appendUserText, /1\. 街角相遇/)
    assert.match(appendUserText, /请只生成 1 个新的续写分镜镜头/)
    assert.match(appendUserText, /补充要求：补一个天台对峙的转折镜头/)
    assert.match(appendMock.calls[0].system, /已有镜头续写/)

    const project = createProject({
      name: '已保存项目', brief: '雨夜追查线索', type: 'storyboard',
      shots: existingShots,
    })
    const savedMock = mockContext(JSON.stringify({
      shots: [{ title: '续写镜头', prompt: '接在天台对峙之后，宁宁站在天台边缘收起黑伞', mode: 'character' }],
      notes: '读取已保存项目镜头',
    }))
    const savedRes = await assistProject(savedMock.ctx, {
      projectId: project.id, appendOnly: true, shotCount: 1,
      messages: [
        { role: 'assistant', content: '{"shots":[{"title":"上一版"}]}' },
        { role: 'user', content: '把动作改成收起黑伞' },
      ],
    })
    assert.equal(savedRes.ok, true)
    const savedUserText = savedMock.calls[0].messages[0].content[0].text
    assert.match(savedUserText, /1\. 街角相遇/)
    assert.deepEqual(savedMock.calls[0].messages[1].source, { kind: 'model', provider: 'deepseek-official', model: 'deepseek-vision' })
    assert.match(savedMock.calls[0].messages[1].content[0].text, /上一版/)
    assert.match(savedMock.calls[0].messages[2].content[0].text, /收起黑伞/)
    assert.match(savedUserText, /在上一版建议基础上定向修改/)
  } finally { cleanupRoot(dir) }
})

test('project storyboard audit reports issues, reads shot reviews, and maps shot suggestions by index', async () => {
  const dir = makeTempRoot()
  try {
    const project = createProject({
      name: '雨夜侦探', brief: '雨夜追查线索的悬疑短剧分镜', type: 'storyboard',
      shots: [
        { title: '街角相遇', prompt: '雨夜街角，主角撑黑伞回头', historyId: 'hist-audit-1' },
        { title: '巷口线索', prompt: '主角蹲在巷口查看积水碎片', historyId: 'hist-audit-2' },
      ],
    })
    appendHistory({
      id: 'hist-audit-1', status: 'done', model: 'm', files: ['2026-12/a.png'],
      review: { overall: 68, issues: ['发型与角色设定不一致'], suggestions: ['固定中分低发髻'], suggestedPrompt: '雨夜街角，中分低发髻主角撑黑伞回头' },
    })
    const mock = mockContext(JSON.stringify({
      summary: '两个镜头动作重复，且角色发型不连续', score: 72,
      issues: [{ type: 'repeat_action', severity: 'high', shotIndexes: [1, 2], message: '两个镜头都在回头', suggestion: '把第二镜改成蹲下查看线索' }],
      shotSuggestions: [
        { index: 2, action: 'rewrite', prompt: '雨夜巷口，中分低发髻主角蹲下查看积水中的反光碎片，低机位构图', outfit: '湿透的黑色风衣', reason: '修正动作重复与发型锚点' },
        { index: 1, action: 'keep', prompt: '', reason: '保留开场' },
      ],
      notes: '优先修正第二镜头',
    }))
    const result = await auditProjectStoryboard(mock.ctx, { projectId: project.id, instruction: '重点检查重复动作' })
    assert.equal(result.ok, true)
    assert.equal(result.audit.score, 72)
    assert.equal(result.audit.issues[0].type, 'repeat_action')
    assert.deepEqual(result.audit.issues[0].shotIndexes, [1, 2])
    assert.equal(result.audit.shotSuggestions.length, 2)
    assert.equal(result.audit.shotSuggestions[0].shotId, project.shots[1].id)
    assert.equal(result.audit.shotSuggestions[0].action, 'rewrite')
    assert.equal(result.audit.shotSuggestions[0].outfit, '湿透的黑色风衣')
    assert.equal(result.audit.shotSuggestions[1].action, 'keep')
    const userText = mock.calls[0].messages[0].content[0].text
    assert.match(userText, /已有镜头最近评图/)
    assert.match(userText, /发型与角色设定不一致/)
    assert.match(userText, /【本次重点关注】重点检查重复动作/)
    assert.match(mock.calls[0].system, /分镜一致性审查助手/)
    await assert.rejects(auditProjectStoryboard(mock.ctx, { name: '空项目', existingShots: [] }), (e) => e.status === 400)

    const retryMock = mockContext('', {
      outputs: [
        '{"summary":"被截断的输出"',
        JSON.stringify({ audit: { summary: '重试成功', score: 81, issues: [], shotSuggestions: [], notes: '' } }),
      ],
    })
    const retried = await auditProjectStoryboard(retryMock.ctx, { name: '雨夜侦探', existingShots: [{ id: 's1', title: '镜头一', prompt: '雨夜街角' }] })
    assert.equal(retried.ok, true)
    assert.equal(retried.audit.summary, '重试成功')
    assert.equal(retried.audit.score, 81)
    assert.equal(retryMock.calls.length, 2)
    assert.match(retryMock.calls[1].messages[2].content[0].text, /不是合法 JSON/)
    assert.ok(retryMock.calls[1].maxTokens > retryMock.calls[0].maxTokens)
    const body = { projectId: project.id }
    for (const [output, kind, expected] of [
      ['', 'stop', /未返回正文/],
      ['{"summary":', 'length', /输出长度上限/],
      ['我建议调整第二个镜头', 'stop', /无法读取 JSON/],
    ]) {
      const failed = mockContext(output, { kinds: [kind] })
      await assert.rejects(auditProjectStoryboard(failed.ctx, body), (e) =>
        e.status === 502 && expected.test(e.message) && e.message.includes(failed.calls[1].model))
      assert.equal(failed.calls.length, 2)
    }
  } finally { cleanupRoot(dir) }
})

test('project assist HTTP endpoint returns normalized suggestion and rejects empty input', async () => {
  const dir = makeTempRoot()
  try {
    const mock = mockContext(JSON.stringify({
      project: { styleKeywords: '电影感', palette: '青蓝' },
      shots: [{ title: '镜头一', prompt: '雨夜街头，主角撑伞前行', mode: 'free', aspect: '4:3', resolution: '1K' }],
      shot: { title: '新增镜头', prompt: '雨夜街头，主角在屋檐下回头', mode: 'free', aspect: '4:3', resolution: '1K' },
      notes: '已补全',
    }))
    const handler = createHandler(mock.ctx)
    const server = createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const emptyRes = await fetch(`${base}/api/image-workbench/projects/assist`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
      })
      assert.equal(emptyRes.status, 400)
      const res = await fetch(`${base}/api/image-workbench/projects/assist`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: '雨夜侦探', brief: '悬疑短剧分镜', shotCount: 2 }),
      })
      assert.equal(res.status, 200)
      const data = await res.json()
      assert.equal(data.ok, true)
      assert.equal(data.suggestion.project.styleKeywords, '电影感')
      assert.equal(data.suggestion.shots.length, 1)
      assert.equal(data.suggestion.shots[0].title, '镜头一')
      const shotRes = await fetch(`${base}/api/image-workbench/projects/shots/assist`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: '雨夜侦探', brief: '悬疑短剧分镜',
          existingShots: [{ title: '镜头一', prompt: '雨夜街头，主角撑伞前行' }],
        }),
      })
      assert.equal(shotRes.status, 200)
      const shotData = await shotRes.json()
      assert.equal(shotData.ok, true)
      assert.equal(shotData.shot.title, '新增镜头')
      assert.equal(shotData.existingShotsCount, 1)
      const auditRes = await fetch(`${base}/api/image-workbench/projects/audit`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: '雨夜侦探', brief: '悬疑短剧分镜',
          existingShots: [{ id: 's1', title: '镜头一', prompt: '雨夜街头，主角撑伞前行' }],
        }),
      })
      assert.equal(auditRes.status, 200)
      const auditData = await auditRes.json()
      assert.equal(auditData.ok, true)
      assert.equal(auditData.shotCount, 1)
    } finally {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }
  } finally { cleanupRoot(dir) }
})

test('Agent workbench draft updates keep revision and frontend sync does not clobber draftRevision', () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    setWorkbenchContext({ prompt: '旧提示词', mode: 'free', workspace: 'create' }, 'sess-ctx')
    const before = getWorkbenchContext('sess-ctx')
    const updated = workbenchDraftUpdateTool({
      prompt: '新提示词', mode: 'character', style: 'film', aspect: '16:9', count: 2,
      requirement: '保持角色一致', projectId: '', roleIds: [],
    }, 'sess-ctx')
    assert.equal(updated.ok, true)
    assert.match(updated.message, /尚未生成/)
    const after = getWorkbenchContext('sess-ctx')
    assert.equal(after.prompt, '新提示词')
    assert.equal(after.mode, 'character')
    assert.equal(after.style, 'film')
    assert.equal(after.count, 2)
    assert.equal(after.draftRevision, before.draftRevision + 1)
    // 前端随后把自己的草稿写回，不能把 draftRevision 清零（否则下一次 Agent 修改无法被识别）。
    const sync = setWorkbenchContext({ prompt: '用户继续改了', mode: 'character', workspace: 'create' }, 'sess-ctx')
    assert.equal(sync.draftRevision, after.draftRevision)
    assert.equal(sync.prompt, '用户继续改了')
    const second = updateWorkbenchDraft({ prompt: 'Agent 再改一次' }, 'sess-ctx')
    assert.equal(second.draftRevision, after.draftRevision + 1)
    assert.throws(() => workbenchDraftUpdateTool({ mode: 'bad-mode' }, 'sess-ctx'), (e) => e.status === 400)
    assert.throws(() => workbenchDraftUpdateTool({ mode: 'sheet' }, 'sess-ctx'), (e) => e.status === 400)
    assert.throws(() => workbenchDraftUpdateTool({ count: 9 }, 'sess-ctx'), (e) => e.status === 400)
  } finally { cleanupRoot(dir) }
})

test('project shots keep candidate history ids and allow choosing only a known final result', () => {
  const dir = makeTempRoot()
  try {
    const project = createProject({ name: '候选结果项目' })
    const shot = addShots(project.id, [{ title: '镜头 1', prompt: '第一版', mode: 'free' }]).shots[0]
    const first = updateShot(project.id, shot.id, { historyId: 'img-1', status: 'done' }).shot
    assert.deepEqual(first.candidateHistoryIds, ['img-1'])
    assert.equal(first.finalHistoryId, '')
    const second = updateShot(project.id, shot.id, { historyId: 'img-2', status: 'done' }).shot
    assert.equal(second.historyId, 'img-2')
    assert.deepEqual(second.candidateHistoryIds, ['img-2', 'img-1'])
    const final = updateShot(project.id, shot.id, { finalHistoryId: 'img-1' }).shot
    assert.equal(final.finalHistoryId, 'img-1')
    assert.throws(() => updateShot(project.id, shot.id, { finalHistoryId: 'img-unknown' }), (e) => e.status === 400 && /候选结果/.test(e.message))
    const cleared = updateShot(project.id, shot.id, { finalHistoryId: '' }).shot
    assert.equal(cleared.finalHistoryId, '')
  } finally { cleanupRoot(dir) }
})

test('legacy sheet project shots remain readable and map to free on apply; new sheet shots are rejected', () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    importProjects([{
      id: 'proj-legacy-sheet', name: '旧版项目',
      shots: [{ id: 'shot-sheet', title: '旧三视图', prompt: '旧版三视图提示词', mode: 'sheet' }],
    }])
    const project = getProject('proj-legacy-sheet')
    assert.equal(project.shots[0].mode, 'sheet')
    const applied = storyboardManageTool({ action: 'apply_shot', projectId: project.id, shotId: 'shot-sheet' }, 'sess-legacy-sheet')
    assert.equal(applied.ok, true)
    assert.equal(applied.legacyModeMapped, true)
    assert.equal(applied.draft.draft.mode, 'free')
    assert.match(applied.draft.draft.requirement, /三视图/)
    assert.throws(() => addShots(project.id, [{ title: '新镜头', prompt: 'x', mode: 'sheet' }]), (e) => e.status === 400 && /已下线/.test(e.message))
    const attached = updateShot(project.id, 'shot-sheet', { historyId: 'h1', status: 'done' })
    assert.equal(attached.shot.mode, 'sheet')
    assert.throws(() => updateShot(project.id, 'shot-sheet', { mode: 'sheet' }), (e) => e.status === 400 && /已下线/.test(e.message))
  } finally { cleanupRoot(dir) }
})

test('AI image review calls DSH vision model, attaches result, parses and persists review', async () => {
  const dir = makeTempRoot()
  try {
    writeFileSync(path.join(outputsRoot(), 'review-source.png'), PNG_1X1)
    appendHistory({
      id: 'img-review-1', status: 'done', files: ['review-source.png'], prompt: '雨夜街道上的银发少女',
      fullPrompt: '【画幅：3:4】雨夜街道上的银发少女', mode: 'character', aspect: '3:4', resolution: '1K',
      refs: [{ role: 'character', label: '头像', description: '银发红瞳少女' }],
    })
    const mock = mockContext('{"overall":86,"scores":{"promptAdherence":88,"composition":84,"lighting":82,"anatomy":90,"artifacts":92,"characterConsistency":80,"styleMatch":85},"issues":["右手手指略僵硬"],"suggestions":["调整手势描述，补一点环境反光"],"suggestedPrompt":"雨夜街道上的银发少女，单手撑透明伞回头，霓虹在湿润地面反射","notes":"整体完成度高"}')
    const result = await reviewHistoryImage(mock.ctx, { historyId: 'img-review-1' })
    assert.equal(result.ok, true)
    assert.equal(result.review.overall, 86)
    assert.equal(result.review.scores.composition, 84)
    assert.deepEqual(result.review.issues, ['右手手指略僵硬'])
    assert.equal(result.review.usedImages, 1)
    assert.equal(mock.saved.length, 1)
    assert.equal(mock.saved[0].mediaType, 'image/png')
    assert.match(mock.calls[0].messages[0].content[0].text, /雨夜街道上的银发少女/)
    assert.match(mock.calls[0].system, /characterConsistency/)
    assert.equal(findHistory('img-review-1').review.overall, 86)
    const tool = await imageReviewTool(mock.ctx, { historyId: 'img-review-1' })
    assert.match(tool.summary, /综合评分：86/)

    const normalized = normalizeReview({ scores: { composition: 150, lighting: -3 }, issues: 'x'.repeat(300), suggestedPrompt: 'p' })
    assert.equal(normalized.scores.composition, 100)
    assert.equal(normalized.scores.lighting, 0)
    assert.ok(normalized.issues[0].length <= 240)
    assert.equal(normalized.overall, 100)

    await assert.rejects(reviewHistoryImage({}, { historyId: 'img-review-1' }), (e) => e.status === 503)
    await assert.rejects(reviewHistoryImage(mock.ctx, { historyId: 'missing' }), (e) => e.status === 404)
  } finally { cleanupRoot(dir) }
})

test('AI image review retries once when vision model truncates JSON and reports truncation clearly', async () => {
  const dir = makeTempRoot()
  try {
    writeFileSync(path.join(outputsRoot(), 'review-retry.png'), PNG_1X1)
    appendHistory({
      id: 'img-review-retry', status: 'done', files: ['review-retry.png'], prompt: '东京街角抓拍',
      fullPrompt: '【画幅：4:3】东京街角抓拍', mode: 'free', aspect: '4:3', resolution: '1K', refs: [],
    })
    function setup(outputs) {
      const calls = []
      let saved = 0
      const llm = {
        async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
        stream(options) {
          const index = Math.min(calls.length, outputs.length - 1)
          calls.push(options)
          return (async function* () {
            yield { type: 'text-delta', index: 0, text: outputs[index].text }
            yield { type: 'finish', reason: { kind: outputs[index].kind || 'stop' } }
          })()
        },
      }
      const attachments = {
        async saveImage(input) { saved++; return { attachmentId: 'att-' + saved, mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name } },
      }
      return {
        calls,
        get saved() { return saved },
        ctx: {
          get(name) {
            if (name === 'llm') return llm
            if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'deepseek-official', model: 'deepseek-vision' } } }
            if (name === 'attachments') return attachments
            return undefined
          },
        },
      }
    }
    const valid = '{"overall":88,"scores":{"promptAdherence":88,"composition":86,"lighting":84,"anatomy":90,"artifacts":90,"characterConsistency":80,"styleMatch":86},"issues":[],"suggestions":["保持当前抓拍感"],"suggestedPrompt":"东京街角抓拍，现场混合光，轻微运动模糊","notes":"整体自然"}'
    const retry = setup([{ text: '{"overall":88,"scores":{"composition":86', kind: 'length' }, { text: valid, kind: 'stop' }])
    const result = await reviewHistoryImage(retry.ctx, { historyId: 'img-review-retry' })
    assert.equal(result.ok, true)
    assert.equal(result.review.overall, 88)
    assert.equal(retry.calls.length, 2)
    assert.equal(retry.saved, 1)
    assert.ok(retry.calls[0].maxTokens >= 3500)
    assert.ok(retry.calls[1].maxTokens >= 3600)
    assert.match(retry.calls[1].messages[0].content[0].text, /上一次输出不是完整合法的 JSON/)

    const broken = setup([{ text: '{"overall":88', kind: 'length' }])
    await assert.rejects(
      reviewHistoryImage(broken.ctx, { historyId: 'img-review-retry' }),
      (e) => e.status === 502 && /截断/.test(e.message),
    )
    assert.equal(broken.calls.length, 2)
  } finally { cleanupRoot(dir) }
})

test('reference analysis and direct save to library work for uploaded / data URL sources', async () => {
  const dir = makeTempRoot()
  try {
    const mock = mockContext('{"summary":"室内柔和自然光人像，侧光突出面部轮廓","subject":"银发少女","composition":"半身居中","camera":"50mm 中景","lighting":"窗边柔光","color":"低饱和暖灰","style":"写实人像摄影","clothing":"白色衬衫","pose":"侧身回头","background":"浅色室内","tags":["人像","柔光","银发"],"suggestedPrompt":"室内窗边柔光下的银发少女半身像，白色衬衫，侧身回头","suggestedMode":"character","suggestedStyle":"photo","suggestedSlot":"character","saveAs":{"category":"outfits","name":"白色衬衫","description":"白色宽松衬衫"}}')
    const result = await analyzeReference(mock.ctx, { dataUrl, prompt: '做一张室内人像' })
    assert.equal(result.ok, true)
    assert.equal(result.analysis.suggestedMode, 'character')
    assert.equal(result.analysis.suggestedStyle, 'photo')
    assert.equal(result.analysis.suggestedSlot, 'character')
    assert.equal(result.analysis.saveAs.category, 'outfits')
    assert.equal(result.analysis.saveAs.name, '白色衬衫')
    assert.equal(result.analysis.usedImages, 1)
    assert.equal(mock.saved.length, 1)
    const tool = await referenceAnalyzeTool(mock.ctx, { source: { dataUrl }, mode: 'free' })
    assert.equal(tool.analysis.suggestedMode, 'character')

    const saved = saveReferenceAsAsset({ dataUrl, category: 'outfits', name: '白色衬衫', description: '白色宽松衬衫', tags: ['人像'] })
    assert.equal(saved.ok, true)
    assert.equal(saved.entry.category, 'outfits')
    assert.equal(saved.entry.name, '白色衬衫')
    const savedTool = referenceSaveAssetTool({ dataUrl, category: 'poses', name: '侧身回头', description: '侧身回头姿势' })
    assert.equal(savedTool.entry.category, 'poses')

    const bad = referenceTest.normalizeReferenceAnalysis({ suggestedMode: 'nope', suggestedStyle: 'nope', suggestedSlot: 'nope', saveAs: { category: 'unknown' } })
    assert.equal(bad.suggestedMode, 'free')
    const legacySheet = referenceTest.normalizeReferenceAnalysis({ suggestedMode: 'sheet' })
    assert.equal(legacySheet.suggestedMode, 'free')
    assert.equal(bad.suggestedStyle, '')
    assert.equal(bad.suggestedSlot, 'extra')
    assert.equal(bad.saveAs, null)
  } finally { cleanupRoot(dir) }
})

test('creative skills register with DSH skills service and are loadable', () => {
  assert.equal(CREATIVE_SKILLS.length >= 8, true)
  const names = CREATIVE_SKILLS.map((s) => s.name)
  for (const expected of ['iwb-character-sheet', 'iwb-outfit-extract', 'iwb-style-clone', 'iwb-storyboard', 'iwb-product-shot', 'iwb-prompt-debug', 'iwb-role-consistency-qa', 'iwb-batch-variants']) {
    assert.ok(names.includes(expected), expected)
  }
  const registered = []
  const service = { register(s) { registered.push(s); return () => { registered.pop() } } }
  const dispose = registerCreativeSkills(service)
  assert.equal(registered.length, CREATIVE_SKILLS.length)
  assert.equal(registered[0].invocation.modelInvocable, true)
  assert.match(registered[0].content, /role_library/)
  assert.match(registered[0].content, /二次确认|确认/)
  dispose()
  assert.equal(registered.length, 0)
  // 没有 skills 服务时不抛错
  assert.equal(typeof registerCreativeSkills(null), 'function')
})

test('creative capabilities are exposed over HTTP endpoints', async () => {
  const dir = makeTempRoot()
  try {
    const mock = mockContext('{"summary":"参考图摘要","subject":"人物","suggestedPrompt":"参考图提示词","suggestedMode":"free","suggestedStyle":"","suggestedSlot":"extra","tags":["参考"]}')
    const handler = createHandler(mock.ctx)
    const server = createServer((req, res) => { handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const createRes = await fetch(`${base}/api/image-workbench/projects`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'HTTP 项目', styleKeywords: '电影感' }),
      })
      assert.equal(createRes.status, 200)
      const created = await createRes.json()
      assert.equal(created.project.name, 'HTTP 项目')
      const shotRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(created.project.id)}/shots`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ shots: [{ title: '镜头 1', prompt: '雨夜街角' }] }),
      })
      assert.equal(shotRes.status, 200)
      const shotData = await shotRes.json()
      assert.equal(shotData.project.shots.length, 1)
      const putRes = await fetch(`${base}/api/image-workbench/projects/${encodeURIComponent(created.project.id)}/shots/${encodeURIComponent(shotData.shots[0].id)}`, {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'done', historyId: 'img-x' }),
      })
      assert.equal(putRes.status, 200)
      assert.equal((await putRes.json()).shot.historyId, 'img-x')

      const analyzeRes = await fetch(`${base}/api/image-workbench/reference/analyze`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dataUrl }),
      })
      assert.equal(analyzeRes.status, 200)
      const analyzed = await analyzeRes.json()
      assert.equal(analyzed.analysis.summary, '参考图摘要')

      const saveRes = await fetch(`${base}/api/image-workbench/reference/save-asset`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dataUrl, category: 'scenes', name: '雨夜街道' }),
      })
      assert.equal(saveRes.status, 200)
      assert.equal((await saveRes.json()).entry.category, 'scenes')
    } finally {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }
  } finally { cleanupRoot(dir) }
})
