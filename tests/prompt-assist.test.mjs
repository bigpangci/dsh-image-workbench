import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { creativeChat, promptAssistStatus, refinePrompt, __test as promptAssistTest } from '../lib/prompt-assist.js'
import { createHandler } from '../lib/http.js'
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

  await assert.rejects(creativeChat(ctx, { messages: [] }), (e) => e.status === 400)
  await assert.rejects(creativeChat({}, { messages: [{ role: 'user', content: '测试' }] }), (e) => e.status === 503)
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
