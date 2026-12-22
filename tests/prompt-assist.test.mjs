import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { creativeChat, promptAssistStatus, refinePrompt, __test as promptAssistTest } from '../lib/prompt-assist.js'
import { createHandler } from '../lib/http.js'
import { createProject } from '../lib/projects.js'
import { summarizeUsage } from '../lib/usage.js'
import { cleanupRoot, makeTempRoot } from './helpers.mjs'

function mockContext(output, extra = {}) {
  const calls = []
  const llm = {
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
  const agentDefaultModel = {
    currentSelection() { return { provider: 'deepseek-account', model: 'deepseek-flash' } },
  }
  return {
    calls,
    llm,
    ctx: {
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') return agentDefaultModel
        return undefined
      },
    },
  }
}

test('prompt assist exposes availability and calls the DSH default model with mode/ref context', async () => {
  assert.deepEqual(promptAssistStatus({}), { available: false, model: '' })

  const { ctx, calls } = mockContext('{"prompt":"保持人物与背景不变，穿上雾蓝针织套装，面料柔软垂坠","notes":"补充了面料和穿着效果"}')
  assert.deepEqual(promptAssistStatus(ctx), { available: true, model: 'deepseek-account/deepseek-flash' })

  const result = await refinePrompt(ctx, {
    mode: 'wardrobe',
    prompt: '把衣服换成这件',
    requirement: '保持人物长相不变',
    style: 'photo',
    aspect: '3:4',
    resolution: '2K',
    goal: '更有电影感',
    refs: [{ role: 'outfit', name: '雾蓝针织套装', description: '蓝色开衫与半身裙' }],
  })
  assert.equal(result.ok, true)
  assert.equal(result.prompt, '保持人物与背景不变，穿上雾蓝针织套装，面料柔软垂坠')
  assert.equal(result.notes, '补充了面料和穿着效果')
  assert.equal(result.model, 'deepseek-flash')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].provider, 'deepseek-account')
  assert.equal(calls[0].model, 'deepseek-flash')
  assert.match(calls[0].system, /只写画面或修改描述本体/)
  const userText = calls[0].messages[0].content[0].text
  assert.match(userText, /创作模式：换装/)
  assert.match(userText, /雾蓝针织套装/)
  assert.match(userText, /保持人物长相不变/)
  assert.match(userText, /优化目标：更有电影感/)
  assert.equal(result.goal, '更有电影感')
})

test('prompt assist rewrites the automatic requirement target separately from the prompt', async () => {
  const { ctx, calls } = mockContext('{"requirement":"保持角色发型与服装一致；背景干净无文字","notes":"补全约束"}')
  const result = await refinePrompt(ctx, {
    target: 'requirement',
    mode: 'character',
    prompt: '雨夜街头的银发少女',
    requirement: '保持人物一致',
    goal: '更清晰',
  })
  assert.equal(result.ok, true)
  assert.equal(result.target, 'requirement')
  assert.equal(result.requirement, '保持角色发型与服装一致；背景干净无文字')
  assert.equal(result.notes, '补全约束')
  assert.equal(Object.hasOwn(result, 'prompt'), false)
  assert.equal(calls.length, 1)
  assert.match(calls[0].system, /自动要求助手/)
  assert.doesNotMatch(calls[0].system, /改写后的提示词/)
  const userText = calls[0].messages[0].content[0].text
  assert.match(userText, /当前自动要求/)
  assert.match(userText, /优化目标：更清晰/)
  assert.match(userText, /只返回 JSON：\{"requirement"/)

  assert.equal(promptAssistTest.normalizeInput({ target: 'requirement' }).target, 'requirement')
  assert.equal(promptAssistTest.normalizeInput({ target: 'prompt' }).target, 'prompt')
  assert.equal(promptAssistTest.normalizeInput({}).target, 'prompt')
  assert.equal(promptAssistTest.parseModelOutput('{"requirement":"背景干净无文字","notes":"约束"}', 'requirement').prompt, '背景干净无文字')
  assert.equal(promptAssistTest.parseModelOutput('```json\n{"requirement":"无文字","notes":"n"}\n```', 'requirement').notes, 'n')
  assert.equal(promptAssistTest.cleanRequirement('自动要求：保持发型一致'), '保持发型一致')
})

test('creative chat sends conversation and workbench context through the DSH default model', async () => {
  const { ctx, calls } = mockContext('方向一：雨夜街头\n方向二：天台逆光')
  const result = await creativeChat(ctx, {
    mode: 'character',
    prompt: '银发少女在雨夜街道',
    style: 'film',
    aspect: '3:4',
    recentResult: '旧的雨夜肖像',
    refs: [{ role: 'character', name: '霜蓝 · 头像', description: '银发红瞳少女' }],
    messages: [{ role: 'user', content: '给我三个画面方向' }],
  })
  assert.equal(result.ok, true)
  assert.match(result.reply, /方向一/)
  assert.equal(result.model, 'deepseek-flash')
  assert.equal(calls.length, 1)
  assert.match(calls[0].system, /可用画风预设/)
  assert.match(calls[0].system, /## 建议提示词/)
  assert.match(calls[0].system, /film：电影感剧照/)
  assert.match(calls[0].system, /创作模式：角色出演/)
  assert.match(calls[0].system, /霜蓝 · 头像/)
  assert.match(calls[0].system, /最近生成：旧的雨夜肖像/)
  assert.equal(calls[0].messages[0].role, 'user')
  assert.match(calls[0].messages[0].content[0].text, /给我三个画面方向/)

  const multi = mockContext('继续回答')
  await creativeChat(multi.ctx, {
    messages: [
      { role: 'user', content: '第一问' },
      { role: 'assistant', content: '第一答' },
      { role: 'user', content: '第二问' },
    ],
  })
  assert.equal(multi.calls[0].messages.length, 3)
  assert.equal(multi.calls[0].messages[1].role, 'assistant')
  assert.deepEqual(multi.calls[0].messages[1].source, { kind: 'model', provider: 'deepseek-account', model: 'deepseek-flash' })

  await assert.rejects(creativeChat(ctx, { messages: [] }), (e) => e.status === 400)
  await assert.rejects(creativeChat({}, { messages: [{ role: 'user', content: '测试' }] }), (e) => e.status === 503)
})

test('model calls honor client abort signals', async () => {
  const { ctx } = mockContext('不应返回给已取消的请求')
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    creativeChat(ctx, { messages: [{ role: 'user', content: '测试取消' }] }, { signal: controller.signal }),
    (e) => e.status === 499 && /已取消/.test(e.message),
  )
  const assistController = new AbortController()
  assistController.abort()
  await assert.rejects(
    refinePrompt(ctx, { mode: 'free', prompt: '测试' }, { signal: assistController.signal }),
    (e) => e.status === 499 && /已取消/.test(e.message),
  )
})

test('prompt assist handles empty prompt drafting, fenced JSON, retries and model failures', async () => {
  const parsed = promptAssistTest.parseModelOutput('```json\n{"prompt":"窗边少女，午后柔光","notes":"补足光线"}\n```')
  assert.deepEqual(parsed, { prompt: '窗边少女，午后柔光', notes: '补足光线' })

  const empty = mockContext('{"prompt":"银发少女站在雨夜霓虹街道上，侧身回头","notes":"根据模式写首版"}')
  const draft = await refinePrompt(empty.ctx, { mode: 'character', prompt: '', refs: [] })
  assert.match(draft.prompt, /银发少女/)
  assert.match(empty.calls[0].messages[0].content[0].text, /写一版可以直接用于生成的画面描述/)

  const retry = mockContext('{"prompt":"另一版提示词","notes":"换角度"}')
  const second = await refinePrompt(retry.ctx, { mode: 'free', prompt: '床上的少女', iteration: 1 })
  assert.equal(second.prompt, '另一版提示词')
  assert.match(retry.calls[0].messages[0].content[0].text, /第 2 版改写/)

  const failed = mockContext('', {
    chunks: [{ type: 'finish', reason: { kind: 'error', failure: { message: '上游超时' } } }],
  })
  await assert.rejects(
    refinePrompt(failed.ctx, { mode: 'free', prompt: '测试' }),
    (e) => e.status === 502 && /上游超时/.test(e.message),
  )

  await assert.rejects(
    refinePrompt({}, { mode: 'free', prompt: '测试' }),
    (e) => e.status === 503 && /没有可用的对话模型/.test(e.message),
  )
})

test('prompt assist supports multi-turn feedback refinement', async () => {
  const { ctx, calls } = mockContext('{"prompt":"雨夜街角，短发少女回头，霓虹倒映","notes":"按反馈保留主体并缩短"}')
  const result = await refinePrompt(ctx, {
    mode: 'character',
    prompt: '银发少女在雨夜街道',
    messages: [
      { role: 'assistant', content: '银发少女站在雨夜霓虹街道上，侧身回头，霓虹灯光映在湿润路面' },
      { role: 'user', content: '把头发改成短发，构图收紧到上半身，不要那么长' },
    ],
  })
  assert.equal(result.ok, true)
  assert.equal(result.prompt, '雨夜街角，短发少女回头，霓虹倒映')
  assert.equal(result.turns, 2)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].messages.length, 3)
  assert.equal(calls[0].messages[0].role, 'user')
  assert.match(calls[0].messages[0].content[0].text, /在上一版建议基础上定向修改/)
  assert.equal(calls[0].messages[1].role, 'assistant')
  assert.deepEqual(calls[0].messages[1].source, { kind: 'model', provider: 'deepseek-account', model: 'deepseek-flash' })
  assert.match(calls[0].messages[1].content[0].text, /银发少女站在雨夜/)
  assert.equal(calls[0].messages[2].role, 'user')
  assert.match(calls[0].messages[2].content[0].text, /短发/)
  assert.match(calls[0].system, /多轮调整/)

  const invalid = mockContext('{"prompt":"x"}')
  await assert.rejects(
    refinePrompt(invalid.ctx, { mode: 'free', messages: [{ role: 'assistant', content: '上一版' }] }),
    (e) => e.status === 400,
  )
})

test('prompt assist includes neighboring shot context when shotId is provided', async () => {
  const dir = makeTempRoot()
  try {
    const project = createProject({
      name: '雨夜侦探', type: 'storyboard',
      shots: [
        { title: '街角相遇', prompt: '雨夜街角，主角撑黑伞回头' },
        { title: '巷口线索', prompt: '巷口积水里反光碎片，主角蹲下查看' },
        { title: '天台对峙', prompt: '天台边缘，主角与神秘人对峙' },
      ],
    })
    const target = project.shots[1]
    const { ctx, calls } = mockContext('{"prompt":"低机位贴近积水的巷口，主角蹲下查看反光碎片","notes":"收紧到当前镜头"}')
    const result = await refinePrompt(ctx, {
      mode: 'character', prompt: target.prompt, projectId: project.id, shotId: target.id,
    })
    assert.equal(result.ok, true)
    const userText = calls[0].messages[0].content[0].text
    assert.match(userText, /当前镜头与相邻镜头（按顺序）/)
    assert.match(userText, /上一镜头 1[^：]*：街角相遇/)
    assert.match(userText, /当前镜头 2[^：]*：巷口线索/)
    assert.match(userText, /下一镜头 3[^：]*：天台对峙/)
    assert.match(calls[0].system, /分镜连续性/)
    const missing = await refinePrompt(ctx, { mode: 'character', prompt: 'test', projectId: project.id, shotId: 'not-exist' })
    assert.equal(missing.ok, true)
    assert.doesNotMatch(calls[1].messages[0].content[0].text, /当前镜头与相邻镜头/)
  } finally { cleanupRoot(dir) }
})

test('prompt assist sends recent review/compare context and records text assistant usage', async () => {
  const dir = makeTempRoot()
  try {
    const { ctx, calls } = mockContext('{"prompt":"修正后的提示词","notes":"已按评图修正"}')
    const result = await refinePrompt(ctx, {
      mode: 'free', prompt: '雨夜少女',
      recentReview: '综合评分：68/100\n问题：发型不一致\n建议提示词：固定中分低发髻',
      recentCompare: '结论：B 更有电影感\n推荐：B',
    })
    assert.equal(result.ok, true)
    const text = calls[0].messages[0].content[0].text
    assert.match(text, /最近评图反馈/)
    assert.match(text, /发型不一致/)
    assert.match(text, /最近 A\/B 对比结论/)
    assert.match(calls[0].system, /评图与对比回流/)
    const usage = summarizeUsage({ days: 7 })
    assert.equal(usage.totals.textCalls, 1)
    assert.equal(usage.totals.images, 0)
    assert.equal(usage.textModels[0].model, 'deepseek-flash')
    assert.equal(usage.textModels[0].labels[0].label, 'AI 优化')
    assert.equal(usage.textRecent[0].label, 'AI 优化')
  } finally { cleanupRoot(dir) }
})

test('HTTP state reports prompt assist and /prompt/assist returns the suggestion', async () => {
  const dir = makeTempRoot()
  const { ctx } = mockContext('{"prompt":"优化后的提示词","notes":"更具体"}')
  const handler = createHandler(ctx)
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const state = await fetch(`${base}/api/image-workbench/state`).then((r) => r.json())
    assert.equal(state.options.promptAssist.available, true)
    assert.equal(state.options.promptAssist.model, 'deepseek-account/deepseek-flash')
    assert.ok(state.options.styles.some((s) => s.value === 'film' && s.group === 'photo'))
    assert.equal(state.options.styleGroups.illustration, '插画')

    const res = await fetch(`${base}/api/image-workbench/prompt/assist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'free',
        prompt: '床上的少女',
        requirement: '主体清晰',
        refs: [{ role: 'character', name: '林雾', description: '银发红瞳' }],
      }),
    })
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.equal(data.ok, true)
    assert.equal(data.prompt, '优化后的提示词')
    assert.equal(data.notes, '更具体')

    const followRes = await fetch(`${base}/api/image-workbench/prompt/assist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'free',
        prompt: '床上的少女',
        messages: [
          { role: 'assistant', content: '上一版提示词' },
          { role: 'user', content: '更简洁一点' },
        ],
      }),
    })
    assert.equal(followRes.status, 200)
    const follow = await followRes.json()
    assert.equal(follow.turns, 2)

    const chatRes = await fetch(`${base}/api/image-workbench/creative/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'free',
        prompt: '床上的少女',
        style: 'watercolor',
        messages: [{ role: 'user', content: '推荐画风和方案' }],
      }),
    })
    assert.equal(chatRes.status, 200)
    const chat = await chatRes.json()
    assert.equal(chat.ok, true)
    assert.ok(chat.reply)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
})
