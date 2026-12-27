import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { configureDirector, createDirectorRun, directorManageTool, getDirectorRun, resetDirectorForTest, retryDirectorReview } from '../lib/director.js'
import { createHandler } from '../lib/http.js'
import { appendHistory, findHistory } from '../lib/history.js'
import { addShots, createProject, getProject, importProjects, updateShot } from '../lib/projects.js'
import { outputsRoot, workbenchRoot } from '../lib/paths.js'
import { recoverInterruptedTasks, saveTask } from '../lib/tasks.js'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk } from './helpers.mjs'

async function withServer(fn) {
  const dir = makeTempRoot()
  const handler = createHandler({})
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base })
  } finally {
    resetDirectorForTest()
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

test('director run persists todos, requires confirm token, backfills shots, and completes with warnings when review is unavailable', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl)
      const project = createProject({ name: '导演测试项目', brief: '一套两张分镜' })
      const shots = addShots(project.id, [
        { title: '镜头一', prompt: '雨夜街角', mode: 'free', aspect: '16:9', resolution: '1K' },
        { title: '镜头二', prompt: '天台对峙', mode: 'free', aspect: '16:9', resolution: '1K' },
      ]).shots

      const created = await fetch(`${base}/api/image-workbench/director/runs`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectId: project.id, goal: '完成两张分镜并评图', maxRetries: 1 }),
      }).then((r) => r.json())
      assert.equal(created.ok, true)
      const run = created.run
      assert.equal(run.status, 'ready')
      assert.deepEqual(run.shotIds, shots.map((s) => s.id))
      assert.equal(run.todos.length, 6)
      assert.equal(run.todos.find((t) => t.id === 'goal').status, 'done')

      const preview = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: 'director-sess' }),
      }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.equal(preview.preview.count, 2)
      assert.equal(preview.preview.total, 2)
      assert.ok(preview.preview.confirmToken)
      assert.equal(preview.preview.items.every((it) => it.ok && it.apiPrompt), true)

      const noToken = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}/generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: 'director-sess' }),
      })
      assert.equal(noToken.status, 409)

      const second = await directorManageTool({ action: 'preview', runId: run.id })
      const started = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}/generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmToken: preview.preview.confirmToken, sessionId: 'director-sess' }),
      }).then((r) => r.json())
      assert.equal(started.ok, true)
      assert.ok(started.jobId)
      assert.equal(started.run.status, 'generating')
      assert.throws(
        () => directorManageTool({ action: 'confirm', runId: run.id, confirmToken: second.confirmToken }),
        (error) => error.status === 409 && /已变化/.test(error.message),
      )

      const jobsDuring = await fetch(`${base}/api/image-workbench/jobs?limit=20`).then((r) => r.json())
      const directorJob = jobsDuring.jobs.find((j) => j.id === started.jobId)
      assert.ok(directorJob)
      assert.equal(directorJob.director.runId, run.id)
      assert.equal(directorJob.director.status, 'generating')
      assert.equal(directorJob.director.todoTotal, 6)

      let latest = null
      for (let i = 0; i < 120; i++) {
        latest = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}`).then((r) => r.json())
        if (latest.run && !['generating', 'reviewing'].includes(latest.run.status)) break
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      assert.ok(latest && latest.run)
      assert.equal(latest.run.status, 'review_failed')
      assert.equal(latest.run.progress.length, 2)
      assert.equal(latest.run.progress.every((p) => p.status === 'ok' && p.historyId), true)
      assert.equal(latest.run.todos.find((t) => t.id === 'review').status, 'failed')
      assert.equal(latest.run.todos.find((t) => t.id === 'finalize').status, 'pending')
      assert.ok(latest.run.warnings.some((w) => w.includes('AI 评图未完成')))

      const after = getProject(project.id)
      assert.equal(after.shots.every((s) => s.status === 'done' && s.historyId && s.candidateHistoryIds.includes(s.historyId)), true)

      const list = await fetch(`${base}/api/image-workbench/director/runs?projectId=${encodeURIComponent(project.id)}`).then((r) => r.json())
      assert.equal(list.items.length, 1)
      assert.equal(list.items[0].id, run.id)

      const jobsAfter = await fetch(`${base}/api/image-workbench/jobs?limit=20`).then((r) => r.json())
      const doneJob = jobsAfter.jobs.find((j) => j.id === started.jobId)
      assert.equal(doneJob.director.status, 'review_failed')
      assert.match(doneJob.director.todoSummary, /\/6/)
    })
  } finally {
    await mock.close()
  }
})

test('director preview respects explicit shotIds and rejects invalid selections', async () => {
  await withServer(async ({ base }) => {
    configureMockProvider('http://127.0.0.1:1/api/v3')
    const project = createProject({ name: '导演子集项目', brief: '子集预览' })
    const shots = addShots(project.id, [
      { title: '镜头一', prompt: '雨夜', mode: 'free' },
      { title: '镜头二', prompt: '天台', mode: 'free' },
    ]).shots
    const run = createDirectorRun({ projectId: project.id, goal: '子集预览', shotIds: shots.map((s) => s.id) })
    const res = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shotIds: [shots[1].id] }),
    }).then((r) => r.json())
    assert.equal(res.ok, true)
    assert.deepEqual(res.preview.shotIds, [shots[1].id])
    assert.equal(res.preview.count, 1)
    assert.equal(res.preview.total, 1)
    assert.equal(Array.isArray(res.preview.items) && res.preview.items.length, 1)
    assert.equal(res.preview.items[0].shotId, shots[1].id)
    const pending = await directorManageTool({ action: 'generate', runId: run.id, shotIds: [shots[0].id] })
    assert.deepEqual(pending.preview.shotIds, [shots[0].id])
    for (const shotIds of [[], ['missing'], [shots[0].id, 'missing'], 'invalid']) {
      assert.throws(
        () => directorManageTool({ action: 'preview', runId: run.id, shotIds }),
        (error) => error.status === 400,
      )
    }
  })
})

test('director submits and backfills only the selected shot in a six-shot project', async () => {
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl)
      const project = createProject({ name: '六镜选拍' })
      const shots = addShots(project.id, Array.from({ length: 6 }, (_, i) => ({
        title: '镜头' + i, prompt: '街景' + i, mode: 'free',
      }))).shots
      const run = createDirectorRun({ projectId: project.id, goal: '仅拍第五镜' })
      const pending = directorManageTool({ action: 'preview', runId: run.id, shotIds: [shots[4].id] })
      assert.equal(pending.preview.count, 1)
      assert.equal(mock.requests.length, 0)
      const started = directorManageTool({ action: 'confirm', runId: run.id, confirmToken: pending.confirmToken })
      assert.deepEqual(started.run.activeShotIds, [shots[4].id])
      for (let i = 0; i < 120; i++) {
        const { run: latest } = await fetch(base + '/api/image-workbench/director/runs/' + run.id).then((r) => r.json())
        if (!['generating', 'reviewing'].includes(latest.status)) break
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      assert.equal(mock.requests.length, 1)
      assert.deepEqual(getProject(project.id).shots.filter((s) => s.historyId).map((s) => s.id), [shots[4].id])
    })
  } finally {
    await mock.close()
  }
})

test('director preview uses updated shot prompt after per-shot rewrite', async () => {
  await withServer(async () => {
    configureMockProvider('http://127.0.0.1:1/api/v3')
    const project = createProject({ name: '逐镜改词项目' })
    const shots = addShots(project.id, [
      { title: '镜头一', prompt: '原始雨夜街角', mode: 'free' },
      { title: '镜头二', prompt: '原始天台对峙', mode: 'free' },
    ]).shots
    const run = createDirectorRun({ projectId: project.id, goal: '逐镜改词', shotIds: shots.map((s) => s.id) })
    updateShot(project.id, shots[1].id, { prompt: '改词后的晨光天台，薄雾' })
    const preview = directorManageTool({ action: 'preview', runId: run.id })
    assert.equal(preview.summary, undefined)
    const item = preview.preview.items.find((row) => row.shotId === shots[1].id)
    assert.ok(item && item.ok)
    assert.equal(item.title, '镜头二')
    assert.equal(item.prompt, undefined)
    assert.equal(item.fullPrompt, undefined)
    assert.match(item.apiPrompt, /改词后的晨光天台/)
    assert.equal(typeof item.promptChars, 'number')
    assert.equal(typeof item.maxChars, 'number')
    assert.equal(item.outfit, '')
    assert.equal(item.cost.known, true)
    assert.equal(typeof item.cost.amount, 'number')
    const fullPreview = directorManageTool({ action: 'preview', runId: run.id, compact: false })
    const fullItem = fullPreview.preview.items.find((row) => row.shotId === shots[1].id)
    assert.ok(fullItem && fullItem.ok)
    assert.match(fullItem.prompt, /改词后的晨光天台/)
    assert.match(fullItem.fullPrompt, /改词后的晨光天台/)
    assert.match(fullPreview.summary, /导演计划/)
    assert.equal(getProject(project.id).shots[1].prompt, '改词后的晨光天台，薄雾')
  })
})

test('director startup recovery reconciles interrupted generation and review runs', async () => {
  await withServer(async () => {
    configureMockProvider('http://127.0.0.1:1/api/v3')
    const project = createProject({ name: '导演恢复项目' })
    const shots = addShots(project.id, [{ title: '镜头一', prompt: '雨夜', mode: 'free' }]).shots
    const gen = createDirectorRun({ projectId: project.id, goal: '中断生成', shotIds: [shots[0].id] })
    const review = createDirectorRun({ projectId: project.id, goal: '中断评图', shotIds: [shots[0].id] })
    const file = path.join(workbenchRoot(), 'director-runs.json')
    writeFileSync(file, JSON.stringify([
      { ...gen, status: 'generating', jobId: 'job-interrupted-gen', activeShotIds: [shots[0].id] },
      { ...review, status: 'reviewing', reviewJobId: 'job-interrupted-review', historyIds: [] },
    ], null, 2), 'utf8')
    saveTask({ id: 'job-interrupted-gen', kind: 'batch-generate', status: 'running', createdAt: Date.now(), items: [{ status: 'running' }] })
    recoverInterruptedTasks()
    configureDirector({})
    const recoveredGen = getDirectorRun(gen.id)
    assert.equal(recoveredGen.status, 'failed')
    assert.match(recoveredGen.error, /中断/)
    assert.equal(recoveredGen.todos.find((t) => t.id === 'generate').status, 'failed')
    const recoveredReview = getDirectorRun(review.id)
    assert.equal(recoveredReview.status, 'review_failed')
    assert.match(recoveredReview.error, /评图/)
    assert.equal(recoveredReview.todos.find((t) => t.id === 'review').status, 'failed')
    const preview = directorManageTool({ action: 'preview', runId: gen.id })
    assert.equal(preview.pending, true)
    assert.equal(preview.preview.shotIds.length, 1)
  })
})

test('director mixed failed and low-score retry selects only retry shots and flags missing shots', async () => {
  let failB = true
  const mock = await startMockArk((record) => {
    const prompt = String(record && record.body && record.body.prompt || '')
    if (failB && (prompt.includes('失败镜头') || prompt.includes('重写后的镜头'))) {
      return { status: 400, body: { error: { message: '模拟生成失败' } } }
    }
    return { data: [{ b64_json: PNG_1X1.toString('base64') }] }
  })
  try {
    await withServer(async ({ base }) => {
      configureMockProvider(mock.baseUrl)
      const llm = {
        async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
        stream(options) {
          const text = JSON.stringify(options.messages || '')
          const overall = text.includes('低分镜头') ? 50 : 90
          return (async function* () {
            yield { type: 'text-delta', index: 0, text: JSON.stringify({ overall, scores: {}, issues: [], suggestions: [], suggestedPrompt: '', notes: '' }) }
            yield { type: 'finish', reason: { kind: 'stop' } }
          })()
        },
      }
      const attachments = {
        async saveImage(input) { return { attachmentId: 'att-' + input.name, mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name } },
      }
      configureDirector({
        get(name) {
          if (name === 'llm') return llm
          if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'deepseek-account', model: 'deepseek-flash' } } }
          if (name === 'attachments') return attachments
          return null
        },
      })
      const project = createProject({ name: '混合重跑项目' })
      const shots = addShots(project.id, [
        { title: '正常镜头', prompt: '正常镜头，清晨街角', mode: 'free' },
        { title: '失败镜头', prompt: '失败镜头，雨夜', mode: 'free' },
        { title: '低分镜头', prompt: '低分镜头，天台', mode: 'free' },
      ]).shots
      const run = createDirectorRun({ projectId: project.id, goal: '混合重跑', shotIds: shots.map((s) => s.id), maxRetries: 1 })
      const waitDone = async () => {
        for (let i = 0; i < 200; i++) {
          const latest = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}`).then((r) => r.json())
          if (latest.run && !['generating', 'reviewing'].includes(latest.run.status)) return latest.run
          await new Promise((resolve) => setTimeout(resolve, 30))
        }
        throw new Error('director run did not settle')
      }
      const first = directorManageTool({ action: 'preview', runId: run.id })
      directorManageTool({ action: 'confirm', runId: run.id, confirmToken: first.confirmToken })
      const afterFirst = await waitDone()
      assert.equal(afterFirst.status, 'retry_ready')
      assert.deepEqual(afterFirst.retryShotIds, [shots[1].id, shots[2].id])
      assert.equal(afterFirst.progress.find((p) => p.shotId === shots[1].id).status, 'missing')
      assert.equal(afterFirst.progress.find((p) => p.shotId === shots[2].id).score, 50)
      const normalHistory = getProject(project.id).shots[0].historyId
      assert.ok(normalHistory)
      assert.equal(mock.requests.length, 3)

      updateShot(project.id, shots[1].id, { prompt: '重写后的镜头，晨光' })
      const retry = directorManageTool({ action: 'preview', runId: run.id })
      assert.deepEqual(retry.preview.shotIds, [shots[1].id, shots[2].id])
      assert.match(retry.preview.items[0].apiPrompt, /重写后的镜头/)
      directorManageTool({ action: 'confirm', runId: run.id, confirmToken: retry.confirmToken })
      const afterRetry = await waitDone()
      assert.equal(afterRetry.status, 'needs_attention')
      assert.equal(afterRetry.retryCount, 1)
      assert.equal(afterRetry.todos.find((t) => t.id === 'finalize').status, 'failed')
      assert.equal(mock.requests.length, 5)
      assert.equal(getProject(project.id).shots[0].historyId, normalHistory)
      assert.deepEqual(getProject(project.id).shots.filter((s) => s.historyId).map((s) => s.id).includes(shots[0].id), true)
    })
  } finally {
    await mock.close()
  }
})

test('director manage syncs native goal, plan mode, native todos, briefs, and rejects subagent mutations', async () => {
  await withServer(async () => {
    const appended = []
    let currentGoal = null
    let planActive = false
    const agent = {
      id: 'agent-native',
      session: {
        header: { origin: 'user' },
        append(type, data) { appended.push({ type, data }) },
      },
    }
    const goals = {
      get(a) { assert.equal(a, agent); return currentGoal ? { ...currentGoal } : undefined },
      create(a, request) {
        assert.equal(a, agent)
        currentGoal = { id: 'goal-native-1', revision: 1, phase: 'active', objective: request.objective, activation: 'armed', maxGoalRounds: request.maxGoalRounds }
        return { ...currentGoal }
      },
      edit(a, ref, request) {
        currentGoal = { ...currentGoal, revision: currentGoal.revision + 1, objective: request.objective }
        return { ...currentGoal }
      },
      pause(a, ref) {
        currentGoal = { ...currentGoal, revision: currentGoal.revision + 1, phase: 'paused', activation: 'disarmed' }
        return { ...currentGoal }
      },
      complete(a, ref) {
        currentGoal = { ...currentGoal, revision: currentGoal.revision + 1, phase: 'complete', activation: 'disarmed' }
        return { ...currentGoal }
      },
    }
    const planMode = {
      get() { return { active: planActive } },
      set(a, active) { assert.equal(a, agent); planActive = active; return 'queued' },
    }
    // 真实 DSH 预设里 planMode 属于 agent 作用域，只有 agent.ctx 能读到；插件根上下文只能读到宿主平面的 goals。
    agent.ctx = {
      get(name) {
        if (name === 'planMode') return planMode
        return null
      },
    }
    configureDirector({
      get(name) {
        if (name === 'goals') return goals
        return null
      },
      agents: { get(id) { return id === agent.id ? agent : null } },
    })
    const project = createProject({ name: '原生集成项目', brief: '东京夜景分镜' })
    addShots(project.id, [{ title: '镜头一', prompt: '东京塔远景，霓虹街道', mode: 'free', aspect: '16:9', resolution: '1K' }])

    const created = directorManageTool({ action: 'create', projectId: project.id, goal: '完成东京夜景分镜' }, { agent, sessionId: agent.id })
    assert.equal(created.ok, true)
    assert.equal(created.run.nativeGoal.id, 'goal-native-1')
    assert.equal(created.run.nativeGoal.phase, 'paused')
    assert.equal(currentGoal.phase, 'paused')
    assert.equal(created.run.nativePlanActive, true)
    assert.equal(planActive, true)
    assert.ok(appended.some((e) => e.type === 'todo/write' && e.data.todos.length === 6))
    assert.ok(appended.some((e) => e.type === 'todo/write' && e.data.todos.every((t) => ['pending', 'in_progress', 'completed'].includes(t.status))))

    const briefs = directorManageTool({ action: 'briefs', runId: created.run.id }, { agent, sessionId: agent.id })
    assert.equal(briefs.ok, true)
    assert.equal(briefs.briefs.length, 3)
    assert.ok(briefs.briefs.every((b) => b.prompt.includes('不要生成图片')))
    assert.ok(briefs.briefs.some((b) => b.name === 'style-review'))

    const subAgent = { id: 'sub-1', session: { header: { origin: 'subagent' }, append() {} } }
    assert.throws(
      () => directorManageTool({ action: 'create', projectId: project.id }, { agent: subAgent, sessionId: subAgent.id }),
      (e) => e.status === 403 && /子 Agent/.test(e.message),
    )
    assert.throws(
      () => directorManageTool({ action: 'confirm', runId: created.run.id, confirmToken: 'x' }, { agent: subAgent, sessionId: subAgent.id }),
      (e) => e.status === 403,
    )

    const beforeTodos = appended.filter((e) => e.type === 'todo/write').length
    const updated = directorManageTool({ action: 'update_todo', runId: created.run.id, todoId: 'generate', status: 'in_progress', detail: '生成中' }, { agent, sessionId: agent.id })
    assert.equal(updated.ok, true)
    assert.ok(appended.filter((e) => e.type === 'todo/write').length > beforeTodos)
    const lastTodos = appended.filter((e) => e.type === 'todo/write').pop().data.todos
    assert.equal(lastTodos.filter((t) => t.status === 'in_progress').length, 1)

    const cancelled = directorManageTool({ action: 'cancel', runId: created.run.id }, { agent, sessionId: agent.id })
    assert.equal(cancelled.run.status, 'cancelled')
    assert.equal(cancelled.run.nativeGoal.phase, 'paused')
    assert.equal(planActive, false)
    assert.equal(cancelled.run.nativePlanActive, false)

    const second = directorManageTool({ action: 'create', projectId: project.id, goal: '第二个目标' }, { agent, sessionId: agent.id })
    assert.equal(second.run.nativeGoal.id, 'goal-native-1')
    assert.equal(second.run.nativeGoal.attachedOnly, true)
    assert.ok(second.run.warnings.some((w) => w.includes('未覆盖')))

    // 显式 goalMode:"active" 可让原生 Goal 立即激活；默认 paused 不会触发自动续跑。
    currentGoal = null
    const activeRun = directorManageTool({ action: 'create', projectId: project.id, goal: '立即激活目标', goalMode: 'active', planMode: false }, { agent, sessionId: agent.id })
    assert.equal(activeRun.run.nativeGoal.attachedOnly, false)
    assert.equal(activeRun.run.nativeGoal.phase, 'active')
    assert.equal(currentGoal.phase, 'active')
    const activeCancel = directorManageTool({ action: 'cancel', runId: activeRun.run.id }, { agent, sessionId: agent.id })
    assert.equal(activeCancel.run.status, 'cancelled')
    assert.equal(currentGoal.phase, 'paused')

    // 需要先有一个进行中的 Goal 才能验证「沿用他人 Goal 时不误暂停原目标」
    currentGoal = { id: 'goal-native-2', revision: 1, phase: 'active', objective: '原目标', activation: 'armed', maxGoalRounds: 8 }
    const owner = directorManageTool({ action: 'create', projectId: project.id, goal: '原目标' }, { agent, sessionId: agent.id })
    assert.equal(owner.run.nativeGoal.attachedOnly, true)
    const attached = directorManageTool({ action: 'create', projectId: project.id, goal: '跟随计划' }, { agent, sessionId: agent.id })
    assert.equal(attached.run.nativeGoal.id, 'goal-native-2')
    assert.equal(attached.run.nativeGoal.attachedOnly, true)
    const attachedCancel = directorManageTool({ action: 'cancel', runId: attached.run.id }, { agent, sessionId: agent.id })
    assert.equal(attachedCancel.run.status, 'cancelled')
    assert.equal(currentGoal.phase, 'active')
    assert.equal(currentGoal.id, 'goal-native-2')
  })
})

test('director create supports shots directly, rejects unknown args, and preview errors include shot details', async () => {
  await withServer(async ({ base }) => {
    const project = createProject({ name: '空项目', brief: '直接建镜头' })
    assert.equal(getProject(project.id).shots.length, 0)
    const created = directorManageTool({
      action: 'create', projectId: project.id, goal: '新建镜头计划', name: '东京新套图',
      aspect: '16:9', resolution: '1K', planMode: false,
      shots: [{ title: '新镜头一', prompt: '东京塔远景，城市夜景' }],
    })
    assert.equal(created.ok, true)
    assert.equal(created.run.name, '东京新套图')
    const after = getProject(project.id)
    assert.equal(after.shots.length, 1)
    assert.equal(after.shots[0].title, '新镜头一')
    assert.equal(after.shots[0].aspect, '16:9')
    assert.equal(after.shots[0].resolution, '1K')
    assert.deepEqual(created.run.shotIds, [after.shots[0].id])

    assert.throws(
      () => directorManageTool({ action: 'create', projectId: project.id, bogus: true }),
      (e) => e.status === 400 && /未知参数：bogus/.test(e.message),
    )

    importProjects([{
      id: 'proj-preview-err', name: '旧项目',
      shots: [{ id: 'shot-old', title: '旧三视图', prompt: '旧提示词', mode: 'sheet' }],
    }])
    const run = createDirectorRun({ projectId: 'proj-preview-err', goal: '预览错误', shotIds: ['shot-old'] })
    const res = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    })
    assert.equal(res.status, 400)
    const body = await res.json()
    assert.match(body.error, /旧三视图/)
    assert.match(body.error, /旧版设定图模式已下线/)
  })
})

test('director review action re-queues failed review and completes after successful evaluation', async () => {
  await withServer(async ({ base }) => {
    const calls = []
    const saved = []
    const llm = {
      async resolveModelInfo() { return { inputModalities: ['text', 'image'] } },
      stream(options) {
        calls.push(options)
        return (async function* () {
          yield { type: 'text-delta', index: 0, text: '{"overall":87,"scores":{"promptAdherence":88,"composition":86,"lighting":85,"anatomy":90,"artifacts":90,"characterConsistency":80,"styleMatch":88},"issues":[],"suggestions":["保持"],"suggestedPrompt":"东京街景","notes":"通过"}' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    }
    const attachments = {
      async saveImage(input) {
        saved.push(input)
        return { attachmentId: 'att-' + saved.length, mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
      },
    }
    configureDirector({
      get(name) {
        if (name === 'llm') return llm
        if (name === 'agentDefaultModel') return { currentSelection() { return { provider: 'deepseek-account', model: 'deepseek-flash' } } }
        if (name === 'attachments') return attachments
        return null
      },
    })
    writeFileSync(path.join(outputsRoot(), 'retry-review.png'), PNG_1X1)
    appendHistory({
      id: 'img-retry-review', status: 'done', files: ['retry-review.png'], prompt: '东京街景',
      fullPrompt: '【画幅：4:3】东京街景', mode: 'free', aspect: '4:3', resolution: '1K', refs: [],
    })
    const project = createProject({ name: '评图重试项目', brief: '东京街景' })
    const shot = addShots(project.id, [{ title: '镜头一', prompt: '东京街景', mode: 'free' }]).shots[0]
    updateShot(project.id, shot.id, { historyId: 'img-retry-review', finalHistoryId: 'img-retry-review', status: 'done' })
    const run = createDirectorRun({ projectId: project.id, goal: '评图重试', shotIds: [shot.id] })

    const started = directorManageTool({ action: 'review', runId: run.id })
    assert.equal(started.ok, true)
    assert.equal(started.run.status, 'reviewing')
    assert.equal(started.run.todos.find((t) => t.id === 'review').status, 'in_progress')

    let latest = null
    for (let i = 0; i < 120; i++) {
      latest = await fetch(`${base}/api/image-workbench/director/runs/${encodeURIComponent(run.id)}`).then((r) => r.json())
      if (latest.run && !['generating', 'reviewing'].includes(latest.run.status)) break
      await new Promise((resolve) => setTimeout(resolve, 30))
    }
    assert.ok(latest && latest.run)
    assert.equal(latest.run.status, 'completed')
    assert.equal(latest.run.reviewSummary.reviewed, 1)
    assert.equal(latest.run.reviewSummary.averageOverall, 87)
    assert.equal(findHistory('img-retry-review').review.overall, 87)
    assert.equal(calls.length >= 1, true)
    assert.equal(saved.length, 1)
  })
})
