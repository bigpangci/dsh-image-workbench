/**
 * 导演流程（Director Run）：
 * - 持久化目标 / 分镜 / 待办进度（workbench/director-runs.json）
 * - 预览 → 一次性确认令牌 → 批量生成 → 自动 AI 评图 → 低分 / 失败镜头重跑建议
 *
 * 付费生成始终需要先预览并确认（confirmToken + 预算校验），不会静默提交。
 * 子任务由服务端任务队列执行，进度写入 run.todos 与项目镜头状态。
 */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { getConfig } from './config.js'
import { consumeConfirmation, createConfirmation } from './confirmations.js'
import { evaluateBudget } from './budget.js'
import { assertPlanMatchesExpectation, cancelJob, generationSnapshot, getJob, onJobFinished, planExpectation, planGeneration, startBatchPlannedJob } from './engine.js'
import { findHistory } from './history.js'
import { ensureDirs, workbenchRoot } from './paths.js'
import { outfitTextOf, previewProjectBatch } from './project-batch.js'
import { addShots, getProject, updateShot } from './projects.js'
import { startReviewBatch } from './review-queue.js'

const MAX_RUNS = 100
const MAX_RETRIES = 3
const TODO_KEYS = [
  ['goal', '明确目标'],
  ['shots', '确认镜头清单'],
  ['generate', '批量生成镜头'],
  ['review', '逐张 AI 评图'],
  ['retry', '重跑低分 / 失败镜头'],
  ['finalize', '整理结果并完成'],
]

let activeCtx = null
let unsubscribeFinish = null

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function clean(v, max = 200) { return typeof v === 'string' ? v.trim().slice(0, max) : '' }
function fail(message, status = 400) { return Object.assign(new Error(message), { status }) }
function nowIso() { return new Date().toISOString() }
function clone(v) { return JSON.parse(JSON.stringify(v)) }

function filePath() {
  return path.join(workbenchRoot(), 'director-runs.json')
}

function readAll() {
  const file = filePath()
  if (!existsSync(file)) return []
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    return Array.isArray(raw) ? raw : []
  } catch { return [] }
}

function writeAll(items) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = filePath()
  const list = (Array.isArray(items) ? items : []).slice(-MAX_RUNS)
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(list, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
}

function normalizeRun(raw) {
  const r = isObj(raw) ? raw : {}
  const now = nowIso()
  return {
    id: clean(r.id, 80) || `dir-${randomUUID().slice(0, 8)}`,
    projectId: clean(r.projectId, 80),
    projectName: clean(r.projectName, 120),
    name: clean(r.name, 120),
    goal: clean(r.goal, 1200),
    status: clean(r.status, 40) || 'ready',
    shotIds: Array.isArray(r.shotIds) ? r.shotIds.map((x) => clean(x, 80)).filter(Boolean) : [],
    activeShotIds: Array.isArray(r.activeShotIds) ? r.activeShotIds.map((x) => clean(x, 80)).filter(Boolean) : [],
    retryShotIds: Array.isArray(r.retryShotIds) ? r.retryShotIds.map((x) => clean(x, 80)).filter(Boolean) : [],
    maxRetries: Math.max(0, Math.min(MAX_RETRIES, Number.isInteger(Number(r.maxRetries)) ? Number(r.maxRetries) : 1)),
    retryCount: Math.max(0, Number(r.retryCount) || 0),
    jobId: clean(r.jobId, 120),
    reviewJobId: clean(r.reviewJobId, 120),
    historyIds: Array.isArray(r.historyIds) ? r.historyIds.map((x) => clean(x, 120)).filter(Boolean) : [],
    reviewSummary: isObj(r.reviewSummary) ? r.reviewSummary : null,
    progress: Array.isArray(r.progress) ? r.progress : [],
    todos: Array.isArray(r.todos) ? r.todos : TODO_KEYS.map(([id, title]) => ({ id, title, status: id === 'goal' || id === 'shots' ? 'done' : 'pending', detail: '', updatedAt: now })),
    nativeGoal: isObj(r.nativeGoal) ? {
      id: clean(r.nativeGoal.id, 120),
      revision: Number(r.nativeGoal.revision) || 0,
      phase: clean(r.nativeGoal.phase, 40),
      objective: clean(r.nativeGoal.objective, 1200),
      activation: clean(r.nativeGoal.activation, 40),
      attachedOnly: r.nativeGoal.attachedOnly === true,
      syncedAt: clean(r.nativeGoal.syncedAt, 40),
    } : null,
    nativeAgentSessionId: clean(r.nativeAgentSessionId, 160),
    nativePlanMode: clean(r.nativePlanMode, 40),
    nativePlanActive: r.nativePlanActive === true,
    nativeTodosAt: clean(r.nativeTodosAt, 40),
    error: clean(r.error, 500),
    warnings: Array.isArray(r.warnings) ? r.warnings.slice(0, 20) : [],
    createdAt: clean(r.createdAt, 40) || now,
    updatedAt: clean(r.updatedAt, 40) || now,
    completedAt: clean(r.completedAt, 40),
  }
}

function defaultTodos() {
  const now = nowIso()
  return TODO_KEYS.map(([id, title]) => ({
    id, title,
    status: id === 'goal' || id === 'shots' ? 'done' : 'pending',
    detail: '',
    updatedAt: now,
  }))
}

function setTodo(run, id, status, detail = '') {
  const now = nowIso()
  let found = false
  run.todos = (Array.isArray(run.todos) && run.todos.length ? run.todos : defaultTodos()).map((todo) => {
    if (!todo || todo.id !== id) return todo
    found = true
    return { ...todo, status, detail: String(detail || '').slice(0, 240), updatedAt: now }
  })
  if (!found) run.todos.push({ id, title: id, status, detail: String(detail || '').slice(0, 240), updatedAt: now })
}

function nativeWarn(run, message) {
  const text = String(message || '').trim().slice(0, 300)
  if (!text) return
  if (!Array.isArray(run.warnings)) run.warnings = []
  if (!run.warnings.includes(text)) run.warnings.push(text)
  if (run.warnings.length > 20) run.warnings = run.warnings.slice(-20)
}

function serviceFromScope(scope, name) {
  if (!scope) return null
  try {
    if (typeof scope.get === 'function') {
      const svc = scope.get(name, false)
      if (svc) return svc
    }
  } catch { /* 服务未加载时继续尝试其他入口 */ }
  try {
    if (scope.reflect && typeof scope.reflect.get === 'function') {
      const svc = scope.reflect.get(name, false)
      if (svc) return svc
    }
  } catch { /* ignore */ }
  try { return scope[name] || null } catch { return null }
}

function nativeService(name, agent) {
  // Preset 作用域内的服务（例如 agent 平面里的 planMode）挂在 agent.ctx 上，
  // 插件根上下文拿不到；优先从当前 agent 的作用域读取，再回退到插件上下文（goals 等宿主平面服务）。
  if (agent && agent.ctx) {
    const scoped = serviceFromScope(agent.ctx, name)
    if (scoped) return scoped
  }
  return serviceFromScope(activeCtx, name)
}

function agentsRegistry() {
  if (!activeCtx) return null
  try { if (activeCtx.agents) return activeCtx.agents } catch { /* ignore */ }
  try {
    if (typeof activeCtx.get === 'function') return activeCtx.get('agents', false) || null
  } catch { /* ignore */ }
  return null
}

function isSubagentAgent(agent) {
  return !!(agent && agent.session && agent.session.header && agent.session.header.origin === 'subagent')
}

function resolveLiveAgent(opts = {}) {
  const provided = opts && isObj(opts.agent) ? opts.agent : null
  const id = clean((provided && provided.id) || opts.sessionId || opts.agentSessionId, 160)
  const registry = agentsRegistry()
  if (registry && typeof registry.get === 'function' && id) {
    try {
      const live = registry.get(id)
      if (live) return live
    } catch { /* ignore */ }
  }
  return provided && provided.session ? provided : null
}

function nativeGoalSnapshot(goal, extra = {}) {
  if (!goal || !goal.id) return null
  return {
    id: clean(goal.id, 120),
    revision: Number(goal.revision) || 0,
    phase: clean(goal.phase, 40),
    objective: clean(goal.objective, 1200),
    activation: clean(goal.activation, 40),
    attachedOnly: extra.attachedOnly === true,
    syncedAt: nowIso(),
  }
}

function goalActionForRun(run, explicit) {
  if (explicit) return explicit
  if (run.status === 'completed') return 'complete'
  if (run.status === 'cancelled') return 'cancel'
  return 'sync'
}

function syncNativeGoal(run, agent, explicitAction = '') {
  if (!agent || isSubagentAgent(agent)) return false
  const goals = nativeService('goals', agent)
  if (!goals || typeof goals.get !== 'function' || typeof goals.create !== 'function') return false
  const live = resolveLiveAgent({ agent }) || agent
  const action = goalActionForRun(run, explicitAction)
  const objective = clean(run.goal, 1200) || clean(run.projectName, 120) || '完成项目镜头创作'
  try {
    const current = goals.get(live)
    if (action === 'create' || !run.nativeGoal) {
      if (!current) {
        const created = goals.create(live, { objective, maxGoalRounds: 8 })
        run.nativeGoal = nativeGoalSnapshot(created)
        run.nativeAgentSessionId = clean(live.id || live.session?.id, 160)
        return true
      }
      if (run.nativeGoal && current.id === run.nativeGoal.id) {
        const attachedOnly = run.nativeGoal.attachedOnly === true
        let next = current
        if (!attachedOnly && current.phase !== 'complete' && current.objective !== objective && action === 'create') {
          next = goals.edit(live, { id: current.id, revision: current.revision }, { objective })
        }
        run.nativeGoal = nativeGoalSnapshot(next, { attachedOnly })
        run.nativeAgentSessionId = clean(live.id || live.session?.id, 160)
        return true
      }
      if (current.phase !== 'complete') {
        if (!run.nativeGoal || run.nativeGoal.id !== current.id) {
          nativeWarn(run, '已存在进行中的 DSH 原生 Goal，未覆盖；导演计划继续使用插件内待办。')
        }
        run.nativeGoal = nativeGoalSnapshot(current, { attachedOnly: true })
        run.nativeAgentSessionId = clean(live.id || live.session?.id, 160)
        return true
      }
      const created = goals.create(live, { objective, maxGoalRounds: 8 })
      run.nativeGoal = nativeGoalSnapshot(created)
      run.nativeAgentSessionId = clean(live.id || live.session?.id, 160)
      return true
    }
    if (run.nativeGoal && current && current.id === run.nativeGoal.id) {
      // 沿用他人 Goal 时只观察，不暂停 / 不完成它，避免新计划取消或完成时误伤原计划的目标。
      if (run.nativeGoal.attachedOnly === true) {
        run.nativeGoal = nativeGoalSnapshot(current, { attachedOnly: true })
        return true
      }
      let next = current
      if (action === 'complete' && current.phase !== 'complete' && typeof goals.complete === 'function') {
        next = goals.complete(live, { id: current.id, revision: current.revision })
      } else if (action === 'cancel' && current.phase === 'active' && typeof goals.pause === 'function') {
        next = goals.pause(live, { id: current.id, revision: current.revision })
      }
      run.nativeGoal = nativeGoalSnapshot(next)
      return true
    }
  } catch (e) {
    nativeWarn(run, '同步原生 Goal 失败：' + String(e?.message || e))
  }
  return false
}

function pauseOwnedNativeGoal(run, agent) {
  if (!agent || isSubagentAgent(agent)) return false
  if (!run.nativeGoal || run.nativeGoal.attachedOnly === true) return false
  const goals = nativeService('goals', agent)
  if (!goals || typeof goals.get !== 'function' || typeof goals.pause !== 'function') return false
  const live = resolveLiveAgent({ agent }) || agent
  try {
    const current = goals.get(live)
    if (!current || current.id !== run.nativeGoal.id) return false
    if (current.phase !== 'active') {
      run.nativeGoal = nativeGoalSnapshot(current)
      return false
    }
    const paused = goals.pause(live, { id: current.id, revision: current.revision })
    run.nativeGoal = nativeGoalSnapshot(paused)
    return true
  } catch (e) {
    nativeWarn(run, '暂停原生 Goal 失败：' + String(e?.message || e))
    return false
  }
}

function resumeOwnedNativeGoal(run, agent) {
  if (!agent || isSubagentAgent(agent)) return false
  if (!run.nativeGoal || run.nativeGoal.attachedOnly === true) return false
  const goals = nativeService('goals', agent)
  if (!goals || typeof goals.get !== 'function' || typeof goals.resume !== 'function') return false
  const live = resolveLiveAgent({ agent }) || agent
  try {
    const current = goals.get(live)
    if (!current || current.id !== run.nativeGoal.id) return false
    if (current.phase === 'complete' || current.phase === 'active') {
      run.nativeGoal = nativeGoalSnapshot(current)
      return false
    }
    const resumed = goals.resume(live, { id: current.id, revision: current.revision })
    run.nativeGoal = nativeGoalSnapshot(resumed)
    return true
  } catch (e) {
    nativeWarn(run, '激活原生 Goal 失败：' + String(e?.message || e))
    return false
  }
}

function syncNativePlanMode(run, agent, active) {
  if (!agent || isSubagentAgent(agent)) return false
  const planMode = nativeService('planMode', agent)
  if (!planMode) {
    if (active === true) nativeWarn(run, 'DSH Plan mode 服务不可用，未进入 Plan mode（可手动 /plan 切换）。')
    return false
  }
  const live = resolveLiveAgent({ agent }) || agent
  try {
    if (typeof planMode.set === 'function') {
      const outcome = planMode.set(live, active === true)
      run.nativePlanMode = clean(outcome, 40)
    }
    if (typeof planMode.get === 'function') {
      const state = planMode.get(live)
      run.nativePlanActive = !!(state && (state.active === true || state.pending === true))
    }
    return true
  } catch (e) {
    nativeWarn(run, '同步 DSH Plan mode 失败：' + String(e?.message || e))
    return false
  }
}

function refreshNativePlanMode(run, agent) {
  if (!agent || isSubagentAgent(agent)) return false
  const planMode = nativeService('planMode', agent)
  if (!planMode || typeof planMode.get !== 'function') return false
  const live = resolveLiveAgent({ agent }) || agent
  try {
    const state = planMode.get(live)
    run.nativePlanActive = !!(state && (state.active === true || state.pending === true))
    return true
  } catch { return false }
}

function syncNativeTodos(run, agent) {
  if (!agent || isSubagentAgent(agent)) return false
  const live = resolveLiveAgent({ agent }) || agent
  const session = live && live.session
  if (!session || typeof session.append !== 'function') return false
  const seen = new Set()
  let activeCount = 0
  const todos = []
  for (let i = 0; i < (Array.isArray(run.todos) ? run.todos : []).length; i++) {
    const todo = run.todos[i]
    if (!todo) continue
    let content = `${todo.title || todo.id || '步骤'}${todo.detail ? '：' + todo.detail : ''}`.trim().slice(0, 240)
    if (!content) content = `步骤 ${i + 1}`
    if (seen.has(content)) content = `${content} (#${i + 1})`
    seen.add(content)
    let status = todo.status === 'done' || todo.status === 'skipped' ? 'completed' : todo.status === 'in_progress' ? 'in_progress' : 'pending'
    if (status === 'in_progress') {
      if (activeCount >= 1) status = 'pending'
      else activeCount++
    }
    todos.push({ content, status })
  }
  if (!todos.length) return false
  try {
    session.append('todo/write', { todos })
    run.nativeTodosAt = nowIso()
    return true
  } catch (e) {
    nativeWarn(run, '同步原生待办失败：' + String(e?.message || e))
    return false
  }
}

function syncNativeForRun(run, explicitGoalAction = '') {
  if (!run || !run.nativeAgentSessionId) return false
  const agent = resolveLiveAgent({ agentSessionId: run.nativeAgentSessionId })
  if (!agent) return false
  let changed = false
  if (syncNativeGoal(run, agent, explicitGoalAction)) changed = true
  if (syncNativeTodos(run, agent)) changed = true
  refreshNativePlanMode(run, agent)
  return changed
}

function saveRunWithNative(next, explicitGoalAction = '') {
  const normalized = normalizeRun(next)
  syncNativeForRun(normalized, explicitGoalAction)
  return saveRun(normalized)
}

function saveRun(next) {
  const all = readAll()
  const normalized = normalizeRun(next)
  normalized.updatedAt = nowIso()
  const index = all.findIndex((r) => r && r.id === normalized.id)
  if (index >= 0) all[index] = normalized
  else all.push(normalized)
  writeAll(all)
  return clone(normalized)
}

function requireRun(id) {
  const key = clean(id, 80)
  const run = readAll().find((r) => r && r.id === key)
  if (!run) throw fail('导演计划不存在', 404)
  return normalizeRun(run)
}

export function listDirectorRuns(projectId = '') {
  const pid = clean(projectId, 80)
  return readAll()
    .map(normalizeRun)
    .filter((r) => !pid || r.projectId === pid)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
}

export function getDirectorRun(id) {
  return requireRun(id)
}

export function createDirectorRun(input = {}) {
  const src = isObj(input) ? input : {}
  let project = getProject(clean(src.projectId, 80))
  if (!project) throw fail('项目不存在', 404)
  const aspectDefault = clean(src.aspect, 20)
  const resolutionDefault = clean(src.resolution, 20)
  const rawShots = Array.isArray(src.shots) ? src.shots.slice(0, 40) : []
  let createdIds = []
  if (rawShots.length) {
    const shotInputs = rawShots.map((item) => {
      const shot = isObj(item) ? { ...item } : {}
      if (aspectDefault && !clean(shot.aspect, 20)) shot.aspect = aspectDefault
      if (resolutionDefault && !clean(shot.resolution, 20)) shot.resolution = resolutionDefault
      return shot
    })
    const added = addShots(project.id, shotInputs)
    createdIds = added.shots.map((s) => s.id)
    project = added.project || getProject(project.id) || project
  }
  const allShots = Array.isArray(project.shots) ? project.shots : []
  if (!allShots.length) throw fail('项目还没有镜头，请先添加镜头再创建导演计划', 400)
  const explicitIds = Array.isArray(src.shotIds)
    ? [...new Set(src.shotIds.map((x) => clean(x, 80)).filter((id) => allShots.some((s) => s.id === id)))]
    : []
  const shotIds = Array.isArray(src.shotIds)
    ? [...new Set([...explicitIds, ...createdIds])]
    : (createdIds.length ? createdIds : allShots.map((s) => s.id))
  if (!shotIds.length) throw fail('没有可用的镜头', 400)
  const now = nowIso()
  const run = saveRun({
    id: `dir-${randomUUID().slice(0, 8)}`,
    projectId: project.id,
    projectName: project.name || '',
    name: clean(src.name, 120),
    goal: clean(src.goal, 1200) || project.brief || project.name || '',
    status: 'ready',
    shotIds,
    retryShotIds: [],
    maxRetries: src.maxRetries,
    retryCount: 0,
    jobId: '',
    reviewJobId: '',
    historyIds: [],
    reviewSummary: null,
    progress: [],
    todos: defaultTodos(),
    error: '',
    warnings: [],
    createdAt: now,
    updatedAt: now,
    completedAt: '',
  })
  return run
}

export function updateDirectorTodo(runId, todoId, input = {}) {
  const run = requireRun(runId)
  const id = clean(todoId, 40)
  if (!TODO_KEYS.some(([key]) => key === id)) throw fail('未知待办项', 400)
  const status = ['pending', 'in_progress', 'done', 'skipped', 'failed'].includes(input.status) ? input.status : 'done'
  setTodo(run, id, status, input.detail || '')
  return saveRun(run)
}


function assertBudgetAllowed(budget, body = {}) {
  if (!budget) return
  if (budget.blocked) throw fail(budget.message || '已超过预算上限，已阻止提交', 409)
  if (budget.requiresConfirmation && body.budgetOverride !== true) {
    throw fail(`${budget.message || '本次预计超出预算'}；需要明确确认超出预算后才可提交`, 409)
  }
}

export function previewDirectorGeneration(runId, input = {}) {
  const run = requireRun(runId)
  if (run.status === 'review_failed') throw fail('AI 评图失败，请先重新评图', 409)
  if (!['ready', 'retry_ready', 'failed', 'needs_attention'].includes(run.status)) {
    throw fail(run.status === 'generating' || run.status === 'reviewing' ? '导演计划正在执行中' : '当前状态不需要重新生成', 409)
  }
  const isRetry = run.status === 'retry_ready'
  const baseTargetIds = isRetry && run.retryShotIds.length ? run.retryShotIds : run.shotIds
  if (!baseTargetIds.length) throw fail('没有可生成的镜头', 400)
  const body = isObj(input) ? input : {}
  let targetIds = baseTargetIds
  if (body.shotIds !== undefined) {
    if (!Array.isArray(body.shotIds) || !body.shotIds.length) throw fail('请至少选择一个镜头', 400)
    const selected = new Set(body.shotIds)
    if ([...selected].some((id) => !baseTargetIds.includes(id))) throw fail('所选镜头不在本轮范围内，请重新选择', 400)
    targetIds = [...selected]
  }
  const { items, successful } = previewProjectBatch(run.projectId, targetIds, {
    aspect: body.aspect, resolution: body.resolution, presetId: body.presetId,
  })
  const plans = successful.map((x) => x.plan)
  if (!plans.length) {
    const details = items
      .filter((item) => item && !item.ok)
      .slice(0, 8)
      .map((item) => `${item.title || item.shotId || '镜头'}：${item.error || '无法生成'}`)
      .join('；')
    throw fail(`所选镜头都无法生成：${details || '请查看预览中的校验错误'}`, 400)
  }
  const sessionId = clean(body.sessionId, 160)
  const budget = evaluateBudget({ plans, sessionId, projectId: run.projectId })
  const shotIds = successful.map((x) => x.shotId)
  const confirmToken = createConfirmation('director-generate', {
    status: run.status,
    previousJobId: run.jobId,
    reviewJobId: run.reviewJobId,
    runId: run.id,
    projectId: run.projectId,
    round: isRetry ? run.retryCount + 1 : 0,
    shotIds,
    snapshots: successful.map((x) => generationSnapshot(x.plan, x.body)),
    expected: plans.map(planExpectation),
  })
  return {
    ok: true,
    run,
    preview: {
      runId: run.id,
      projectId: run.projectId,
      target: isRetry ? 'retry' : 'initial',
      round: isRetry ? run.retryCount + 1 : 0,
      total: items.length,
      count: plans.length,
      shotIds,
      items,
      budget,
      confirmToken,
    },
  }
}

export function confirmDirectorGeneration(runId, input = {}) {
  const run = requireRun(runId)
  const body = isObj(input) ? input : {}
  const confirmed = consumeConfirmation(body.confirmToken, 'director-generate')
  if (confirmed.runId !== run.id || confirmed.projectId !== run.projectId) throw fail('导演确认信息与当前计划不匹配，请重新预览', 409)
  if (confirmed.status !== run.status || confirmed.previousJobId !== run.jobId || confirmed.reviewJobId !== run.reviewJobId) {
    throw fail('导演计划已变化，请刷新后重新预览', 409)
  }
  const snapshots = Array.isArray(confirmed.snapshots) ? confirmed.snapshots : []
  const expected = Array.isArray(confirmed.expected) ? confirmed.expected : []
  if (!snapshots.length) throw fail('没有可执行的镜头', 400)
  const plans = snapshots.map((snap) => planGeneration(snap))
  for (let i = 0; i < plans.length; i++) assertPlanMatchesExpectation(plans[i], expected[i])
  const sessionId = clean(body.sessionId, 160)
  const budget = evaluateBudget({ plans, sessionId, projectId: run.projectId })
  assertBudgetAllowed(budget, body)
  const isRetry = run.status === 'retry_ready'
  const jobId = startBatchPlannedJob(plans, { sessionId, budgetOverride: body.budgetOverride === true })
  run.status = 'generating'
  run.jobId = jobId
  run.reviewJobId = ''
  run.historyIds = []
  run.error = ''
  run.warnings = []
  if (isRetry) run.retryCount = Math.max(0, (run.retryCount || 0) + 1)
  run.retryShotIds = []
  run.activeShotIds = Array.isArray(confirmed.shotIds) ? confirmed.shotIds.slice() : []
  setTodo(run, 'generate', 'in_progress', isRetry ? `第 ${run.retryCount} 次重跑中（${plans.length} 个镜头）` : `生成中（${plans.length} 个镜头）`)
  setTodo(run, 'review', 'pending', '等待生成完成')
  setTodo(run, 'retry', 'pending', '')
  setTodo(run, 'finalize', 'pending', '')
  let saved = saveRun(run)
  // 用户确认生成后，才激活此前默认暂停的原生 Goal（界面确认同样生效）。
  if (saved.nativeAgentSessionId) {
    const live = resolveLiveAgent({ agentSessionId: saved.nativeAgentSessionId })
    if (live && resumeOwnedNativeGoal(saved, live)) saved = saveRun(saved)
  }
  return { ok: true, run: saved, jobId, count: plans.length, sessionId, budget }
}

export function cancelDirectorRun(runId) {
  const run = requireRun(runId)
  if (run.jobId) { try { cancelJob(run.jobId) } catch { /* ignore */ } }
  if (run.reviewJobId) { try { cancelJob(run.reviewJobId) } catch { /* ignore */ } }
  run.status = 'cancelled'
  run.error = '已取消'
  for (const todo of Array.isArray(run.todos) ? run.todos : []) {
    if (todo && todo.status === 'in_progress') todo.status = 'skipped'
  }
  return saveRunWithNative(run)
}

function progressOfRun(run) {
  const project = getProject(run.projectId)
  const shots = project && Array.isArray(project.shots) ? project.shots : []
  const byId = new Map(shots.map((s) => [s.id, s]))
  const out = []
  for (const shotId of run.shotIds) {
    const shot = byId.get(shotId)
    if (!shot) {
      out.push({ shotId, title: '(已删除镜头)', historyId: '', score: null, status: 'missing', retry: false })
      continue
    }
    const recId = shot.finalHistoryId || shot.historyId || (Array.isArray(shot.candidateHistoryIds) && shot.candidateHistoryIds[0]) || ''
    const rec = recId ? findHistory(recId) : null
    const score = rec && rec.review && Number.isFinite(Number(rec.review.overall)) ? Number(rec.review.overall) : null
    const ok = shot.status === 'done' && !!rec && rec.status === 'done'
    const low = score !== null && score < 70
    out.push({
      shotId, title: shot.title || '未命名镜头', historyId: recId || '',
      score, status: ok ? (low ? 'low' : 'ok') : 'missing', retry: !ok || low,
    })
  }
  return out
}

function summaryFromProgress(progress) {
  const scores = progress.map((p) => p.score).filter((n) => Number.isFinite(n))
  const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const best = progress.filter((p) => Number.isFinite(p.score)).sort((a, b) => b.score - a.score)[0] || null
  return {
    total: progress.length,
    done: progress.filter((p) => p.status === 'ok' || p.status === 'low').length,
    lowCount: progress.filter((p) => p.status === 'low').length,
    missing: progress.filter((p) => p.status === 'missing').length,
    reviewed: scores.length,
    averageOverall: average,
    bestShotId: best ? best.shotId : '',
    bestHistoryId: best ? best.historyId : '',
    bestOverall: best ? best.score : null,
  }
}

function reviewFailureMessage(job) {
  if (job && job.error) return String(job.error)
  const items = Array.isArray(job && job.items) ? job.items : []
  const failed = items.find((item) => item && item.error)
  return (failed && failed.error) || 'AI 评图失败或不可用'
}

function finalizeReview(run, reviewJob) {
  const progress = progressOfRun(run)
  const summary = summaryFromProgress(progress)
  run.progress = progress
  run.reviewSummary = summary
  const reviewFailed = reviewJob && reviewJob.status !== 'done'
  const noScores = summary.reviewed === 0
  if (reviewFailed || noScores) {
    const msg = reviewFailed ? reviewFailureMessage(reviewJob) : '没有可用的评图结果'
    if (!run.warnings.includes('AI 评图未完成：' + msg)) run.warnings.push('AI 评图未完成：' + msg)
    if (noScores) {
      setTodo(run, 'review', 'failed', msg)
      run.status = 'review_failed'
      run.error = 'AI 评图失败：' + msg
      setTodo(run, 'retry', 'pending', '等待重新评图')
      setTodo(run, 'finalize', 'pending', '评图失败，重新评图后再判断重跑或完成')
      return saveRunWithNative(run)
    }
    setTodo(run, 'review', 'failed', `${msg}（已评 ${summary.reviewed}/${summary.total}）`)
  } else {
    setTodo(run, 'review', 'done', `已评图 ${summary.reviewed}/${summary.total} 个镜头` + (summary.averageOverall !== null ? `，平均 ${summary.averageOverall} 分` : ''))
  }
  const retryShotIds = progress.filter((p) => p.retry).map((p) => p.shotId)
  run.retryShotIds = retryShotIds
  if (retryShotIds.length && run.retryCount < run.maxRetries) {
    run.status = 'retry_ready'
    setTodo(run, 'retry', 'pending', `建议重跑 ${retryShotIds.length} 个低分 / 失败镜头（已重跑 ${run.retryCount}/${run.maxRetries} 次）`)
    setTodo(run, 'finalize', 'pending', '等待重跑完成')
    return saveRunWithNative(run)
  }
  if (retryShotIds.length) {
    setTodo(run, 'retry', 'skipped', `已达最大重跑次数（${run.maxRetries}），剩余 ${retryShotIds.length} 个镜头建议人工处理`)
  } else {
    setTodo(run, 'retry', 'skipped', '无需重跑')
  }
  const missing = progress.filter((p) => p.status === 'missing').length
  if (missing > 0) {
    run.status = 'needs_attention'
    run.error = '仍有镜头未生成成功'
    setTodo(run, 'finalize', 'failed', `${missing} 个镜头没有可用结果`)
  } else {
    run.status = 'completed'
    run.completedAt = nowIso()
    setTodo(run, 'finalize', 'done', `完成：${summary.done}/${summary.total} 个镜头已有结果` + (summary.averageOverall !== null ? `，平均 ${summary.averageOverall} 分` : ''))
  }
  return saveRunWithNative(run)
}

/** 重新评图：评图失败或当前没有评分时，对当前镜头结果重新排入 AI 评图队列。 */
export function retryDirectorReview(runId, input = {}) {
  const run = requireRun(runId)
  if (run.status === 'generating' || run.status === 'reviewing') throw fail('导演计划正在执行中', 409)
  if (run.status === 'cancelled') throw fail('已取消的导演计划不能重新评图', 409)
  const histIds = []
  for (const id of Array.isArray(run.historyIds) ? run.historyIds : []) {
    if (id && !histIds.includes(id)) histIds.push(id)
  }
  for (const item of progressOfRun(run)) {
    if (item && item.historyId && !histIds.includes(item.historyId)) histIds.push(item.historyId)
  }
  if (!histIds.length) throw fail('没有可重新评图的生成结果', 400)
  if (!activeCtx) throw fail('AI 评图服务不可用', 503)
  const review = startReviewBatch(activeCtx, { historyIds: histIds, projectId: run.projectId, force: true })
  run.status = 'reviewing'
  run.reviewJobId = review.jobId || ''
  run.error = ''
  run.warnings = (Array.isArray(run.warnings) ? run.warnings : []).filter((w) => !String(w).startsWith('AI 评图未完成'))
  run.retryShotIds = []
  setTodo(run, 'review', 'in_progress', `正在重新评图（${histIds.length} 张）`)
  setTodo(run, 'retry', 'pending', '')
  setTodo(run, 'finalize', 'pending', '')
  return saveRun(run)
}

function findRunByJobId(jobId) {
  const id = clean(jobId, 120)
  if (!id) return null
  const raw = readAll().find((r) => r && (r.jobId === id || r.reviewJobId === id))
  return raw ? normalizeRun(raw) : null
}

function onBatchJobFinished(job) {
  const run = findRunByJobId(job.id)
  if (!run || run.jobId !== job.id) return
  const items = Array.isArray(job.items) ? job.items : []
  const historyIds = []
  for (let index = 0; index < items.length; index++) {
    const item = items[index]
    if (item && item.status === 'done' && item.historyId && !historyIds.includes(item.historyId)) historyIds.push(item.historyId)
    const shotId = Array.isArray(run.activeShotIds) ? run.activeShotIds[index] : ''
    if (!shotId) continue
    try {
      if (item && item.status === 'done' && item.historyId) {
        updateShot(run.projectId, shotId, {
          historyId: item.historyId,
          candidateHistoryIds: [item.historyId],
          status: 'done',
        })
      } else if (item && (item.status === 'failed' || item.status === 'cancelled')) {
        updateShot(run.projectId, shotId, { status: item.status === 'cancelled' ? 'skipped' : 'failed' })
      }
    } catch { /* 镜头可能已删除；不阻塞任务结果 */ }
  }
  run.historyIds = historyIds
  if (job.status === 'cancelled') {
    run.status = 'cancelled'
    run.error = '任务已取消'
    setTodo(run, 'generate', 'skipped', '已取消')
    setTodo(run, 'review', 'skipped', '')
    setTodo(run, 'finalize', 'skipped', '')
    saveRunWithNative(run)
    return
  }
  setTodo(run, 'generate', job.status === 'done' ? 'done' : 'failed', `成功 ${historyIds.length} / ${items.length} 个镜头` + (job.error ? ' · ' + job.error : ''))
  if (!historyIds.length) {
    run.status = 'failed'
    run.error = job.error || '批量生成没有成功结果'
    setTodo(run, 'review', 'skipped', '没有生成结果')
    setTodo(run, 'finalize', 'failed', run.error)
    saveRunWithNative(run)
    return
  }
  run.status = 'reviewing'
  setTodo(run, 'review', 'in_progress', '正在逐张评图')
  const autoReviewEnabled = getConfig().defaults?.autoReviewAfterGenerate === true
  if (autoReviewEnabled) {
    run.reviewJobId = ''
    saveRunWithNative(run)
    return
  }
  try {
    const review = startReviewBatch(activeCtx, { historyIds, projectId: run.projectId, force: false })
    run.reviewJobId = review.jobId || ''
    saveRunWithNative(run)
  } catch (e) {
    run.reviewJobId = ''
    finalizeReview(run, { status: 'failed', error: String((e && e.message) || e) })
  }
}

function onReviewJobFinished(job) {
  const key = clean(job.id, 120)
  if (!key) return
  const all = readAll().map(normalizeRun)
  const jobHistoryIds = []
  for (const item of Array.isArray(job.items) ? job.items : []) {
    const result = item && isObj(item.result) ? item.result : {}
    const hid = result.historyId || item && item.historyId || ''
    if (hid) jobHistoryIds.push(hid)
  }
  const candidates = all.filter((run) => {
    if (run.reviewJobId === key) return true
    if (run.status === 'reviewing' && !run.reviewJobId) {
      return jobHistoryIds.some((hid) => run.historyIds.includes(hid))
    }
    return false
  })
  for (const run of candidates) {
    run.reviewJobId = key
    try { finalizeReview(run, job) } catch (e) {
      run.status = 'needs_attention'
      run.error = '整理评图结果失败：' + String((e && e.message) || e)
      saveRunWithNative(run)
    }
  }
}

/**
 * 启动恢复：上次进程遗留的生成 / 评图计划不能永久停在执行中。
 * 有任务记录时沿用任务结果补写镜头 / 评图；没有记录时退回可再次预览或重新评图的状态。
 */
export function recoverInterruptedDirectorRuns(reason = '插件重启或进程退出，任务已中断') {
  let recovered = 0
  for (const run of readAll().map(normalizeRun)) {
    const generating = run.status === 'generating'
    const reviewing = run.status === 'reviewing'
    if (!generating && !reviewing) continue
    const jobId = generating ? run.jobId : run.reviewJobId
    const job = jobId ? getJob(jobId) : null
    if (job && (job.status === 'running' || job.status === 'submitting')) continue
    recovered++
    let handled = false
    if (job) {
      try {
        if (generating) onBatchJobFinished(job)
        else onReviewJobFinished(job)
        handled = true
      } catch { /* 任务快照不可用时走中断兜底 */ }
    }
    if (handled) continue
    if (generating) {
      run.status = 'failed'
      run.error = reason
      setTodo(run, 'generate', 'failed', reason)
      setTodo(run, 'review', 'skipped', '生成已中断')
      setTodo(run, 'finalize', 'failed', '生成已中断，请检查镜头后重新预览')
    } else {
      run.status = 'review_failed'
      run.error = 'AI 评图失败：' + reason
      setTodo(run, 'review', 'failed', reason)
      setTodo(run, 'retry', 'pending', '等待重新评图')
      setTodo(run, 'finalize', 'pending', '评图已中断，重新评图后再判断重跑或完成')
    }
    saveRunWithNative(run)
  }
  return { recovered }
}

export function configureDirector(ctx = null) {
  activeCtx = ctx || null
  if (unsubscribeFinish) {
    try { unsubscribeFinish() } catch { /* ignore */ }
    unsubscribeFinish = null
  }
  unsubscribeFinish = onJobFinished((job) => {
    if (!job || !job.id) return
    try {
      if (job.kind === 'batch-generate') onBatchJobFinished(job)
      else if (job.kind === 'image-review') onReviewJobFinished(job)
    } catch { /* 导演状态更新失败不阻塞任务结果 */ }
  })
  try { recoverInterruptedDirectorRuns() } catch { /* 恢复失败不阻塞 HTTP 初始化 */ }
}

export function resetDirectorForTest() {
  activeCtx = null
  if (unsubscribeFinish) {
    try { unsubscribeFinish() } catch { /* ignore */ }
    unsubscribeFinish = null
  }
}

/** 给任务中心任务附加导演阶段摘要（按 jobId / reviewJobId 关联）。 */
export function decorateDirectorJobs(jobs = []) {
  if (!Array.isArray(jobs) || !jobs.length) return jobs
  let runs = []
  try { runs = readAll().map(normalizeRun) } catch { return jobs }
  const byJob = new Map()
  for (const run of runs) {
    if (run.jobId) byJob.set(run.jobId, run)
    if (run.reviewJobId) byJob.set(run.reviewJobId, run)
  }
  if (!byJob.size) return jobs
  const statusLabels = {
    ready: '待生成', generating: '生成中', reviewing: 'AI 评图中', retry_ready: '待确认重跑',
    completed: '已完成', failed: '失败', review_failed: '评图失败', needs_attention: '需人工处理', cancelled: '已取消',
  }
  return jobs.map((job) => {
    const run = job && byJob.get(job.id)
    if (!run) return job
    const todos = Array.isArray(run.todos) ? run.todos : []
    const activeTodo = todos.find((t) => t && t.status === 'in_progress') || todos.find((t) => t && t.status !== 'done' && t.status !== 'skipped')
    const doneCount = todos.filter((t) => t && t.status === 'done').length
    const director = {
      runId: run.id,
      projectId: run.projectId,
      goal: run.goal || run.projectName || '',
      status: run.status,
      statusLabel: statusLabels[run.status] || run.status,
      stage: activeTodo ? `${activeTodo.title}${activeTodo.detail ? '：' + activeTodo.detail : ''}` : (run.error || statusLabels[run.status] || run.status),
      todoDone: doneCount,
      todoTotal: todos.length,
      todoSummary: `${doneCount}/${todos.length} 步完成`,
      retryCount: run.retryCount,
      maxRetries: run.maxRetries,
      reviewSummary: run.reviewSummary,
      retryShotIds: run.retryShotIds,
      nativeGoal: run.nativeGoal ? { id: run.nativeGoal.id, phase: run.nativeGoal.phase, attachedOnly: run.nativeGoal.attachedOnly === true } : null,
    }
    return { ...job, director }
  })
}

function briefProjectContext(run) {
  const project = getProject(run.projectId)
  if (!project) return { project: null, shots: [] }
  const shotIds = new Set(Array.isArray(run.shotIds) ? run.shotIds : [])
  const shots = (Array.isArray(project.shots) ? project.shots : [])
    .filter((shot) => shotIds.has(shot.id))
    .map((shot) => ({
      id: shot.id,
      title: shot.title || '',
      prompt: String(shot.prompt || '').slice(0, 800),
      requirement: String(shot.requirement || '').slice(0, 300),
      mode: shot.mode || 'free',
      aspect: shot.aspect || '',
      resolution: shot.resolution || '',
      style: shot.style || '',
      refs: Array.isArray(shot.refs) ? shot.refs.map((ref) => ({
        type: ref && ref.type, category: ref && ref.category, id: ref && ref.id,
        roleId: ref && ref.roleId, label: ref && (ref.label || ref.name),
      })).slice(0, 8) : [],
    }))
  return {
    project: {
      id: project.id,
      name: project.name || '',
      type: project.type || 'general',
      brief: project.brief || '',
      styleKeywords: project.styleKeywords || '',
      palette: project.palette || '',
      lighting: project.lighting || '',
      camera: project.camera || '',
      composition: project.composition || '',
      avoid: project.avoid || '',
      notes: String(project.notes || '').slice(0, 600),
    },
    shots,
  }
}

/** 生成供主 Agent 交给原生子 Agent 并行执行的只读文本任务简报。 */
export function directorSubagentBriefs(runId) {
  const run = requireRun(runId)
  const context = briefProjectContext(run)
  const payload = JSON.stringify({ goal: run.goal, ...context }, null, 2)
  const guard = '你是主 Agent 委派的只读子 Agent。只做文本策划 / 评审，不要调用任何生图工具、director_manage、storyboard_manage、project_manage 或文件写入工具；不要生成图片。'
  return {
    ok: true,
    runId: run.id,
    projectId: run.projectId,
    instruction: '主 Agent 使用 DSH 原生子 Agent 工具（如 subagent / task）并行启动以下简报，汇总建议后再调用 director_manage preview → 用户确认 → confirm。子 Agent 不得执行付费生成。',
    briefs: [
      {
        name: 'storyboard-draft',
        description: '并行分镜草案',
        kind: 'text',
        prompt: `${guard}\n任务：基于以下项目与镜头信息，提出 2 套分镜优化方案；保持镜头数量与数量级，覆盖不同景别 / 动作 / 构图。输出 JSON：{"plans":[{"name":"","shots":[{"title":"","prompt":"","requirement":"","aspect":"","resolution":"","style":""}]}],"notes":""}。\n\n${payload}`,
      },
      {
        name: 'style-review',
        description: '并行风格评审',
        kind: 'text',
        prompt: `${guard}\n任务：评审以下项目风格与镜头提示词。检查是否堆砌 AI 大片词（电影感、电影级、大片、浅景深等）、风格是否与项目类型一致（场景 / 环境项目不要要求皮肤纹理或人物动作）、镜头覆盖是否单调。输出 JSON：{"issues":[{"shotId":"","problem":"","suggestion":""}],"rewrites":[{"shotId":"","prompt":""}],"notes":""}。\n\n${payload}`,
      },
      {
        name: 'consistency-review',
        description: '并行角色 / 参考一致性评审',
        kind: 'review',
        prompt: `${guard}\n任务：检查以下项目中角色、固定参考图、服装、画幅与分辨率的一致性风险，以及重跑 / 缺失镜头风险。输出 JSON：{"issues":[{"shotId":"","risk":"","suggestion":""}],"riskShotIds":[],"notes":""}。\n\n${payload}`,
      },
    ],
  }
}

function compactPreviewItem(item) {
  if (!item || typeof item !== 'object') return item
  if (item.ok !== true) {
    return {
      shotId: item.shotId || '',
      title: item.title || '',
      ok: false,
      mode: item.mode || '',
      outfit: '',
      outfitMode: '',
      prompt: item.prompt || '',
      refsCount: Number(item.refsCount) || 0,
      error: item.error || '',
    }
  }
  const apiPrompt = typeof item.apiPrompt === 'string' ? item.apiPrompt : ''
  const cost = item.cost && typeof item.cost === 'object' ? item.cost : null
  return {
    shotId: item.shotId || '',
    title: item.title || '',
    ok: true,
    mode: item.mode || '',
    outfit: outfitTextOf(item.outfit),
    outfitMode: (item.outfit && item.outfit.mode) || '',
    aspect: item.aspect || '',
    resolution: item.resolution || '',
    promptChars: Number.isFinite(Number(item.promptChars)) ? Number(item.promptChars) : apiPrompt.length,
    maxChars: Number(item.maxChars) || 0,
    fullPromptChars: typeof item.fullPrompt === 'string' ? item.fullPrompt.length : 0,
    compacted: item.compacted === true,
    truncation: item.truncation || null,
    warnings: Array.isArray(item.warnings) ? item.warnings : [],
    cost: cost ? {
      known: cost.known === true,
      amount: cost.known ? cost.amount : null,
      currency: cost.currency || '',
    } : null,
    model: item.model || '',
    presetId: item.presetId || '',
    presetName: item.presetName || '',
    refsCount: Number(item.refsCount) || 0,
    apiPrompt,
    error: '',
  }
}

function previewPayloadOf(result, compact) {
  const preview = result && result.preview && typeof result.preview === 'object' ? result.preview : {}
  if (compact !== true) return preview
  return {
    ...preview,
    items: (Array.isArray(preview.items) ? preview.items : []).map(compactPreviewItem),
  }
}

export function directorManageTool(input = {}, opts = {}) {
  const a = isObj(input) ? input : {}
  const action = clean(a.action, 30) || 'list'
  const agent = resolveLiveAgent(opts)
  if (isSubagentAgent(agent) && !['list', 'get', 'status', 'briefs'].includes(action)) {
    throw fail('子 Agent 只允许文本分析或评图；导演计划的创建、状态修改与付费生成必须由主 Agent 执行', 403)
  }
  if (action === 'list') {
    const items = listDirectorRuns(a.projectId || '')
    return { ok: true, items, total: items.length }
  }
  if (action === 'get' || action === 'status') {
    let run = requireRun(clean(a.runId || a.id, 80))
    if (agent && !isSubagentAgent(agent)) {
      refreshNativePlanMode(run, agent)
      syncNativeGoal(run, agent)
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return { ok: true, run, summary: directorRunSummaryText(run), native: { goal: run.nativeGoal, planMode: run.nativePlanMode, planActive: run.nativePlanActive, todosAt: run.nativeTodosAt } }
  }
  if (action === 'create') {
    const createAllowed = new Set(['action', 'projectId', 'goal', 'name', 'shotIds', 'shots', 'maxRetries', 'planMode', 'goalMode', 'aspect', 'resolution'])
    const unknown = Object.keys(a).filter((key) => !createAllowed.has(key))
    if (unknown.length) {
      throw fail(`未知参数：${unknown.join('、')}。create 支持 action / projectId / goal / name / shotIds / shots / maxRetries / planMode / goalMode / aspect / resolution`, 400)
    }
    let run = createDirectorRun({
      projectId: a.projectId, goal: a.goal, name: a.name, shotIds: a.shotIds, shots: a.shots,
      maxRetries: a.maxRetries, aspect: a.aspect, resolution: a.resolution,
    })
    const goalMode = a.goalMode === 'active' ? 'active' : 'paused'
    if (agent && !isSubagentAgent(agent)) {
      syncNativeGoal(run, agent, 'create')
      if (goalMode === 'paused') pauseOwnedNativeGoal(run, agent)
      if (a.planMode !== false) syncNativePlanMode(run, agent, true)
      else refreshNativePlanMode(run, agent)
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return {
      ok: true, run, summary: directorRunSummaryText(run), items: listDirectorRuns(run.projectId),
      native: { goal: run.nativeGoal, planMode: run.nativePlanMode, planActive: run.nativePlanActive, todosAt: run.nativeTodosAt },
      next: '原生 Goal 默认暂停，用户确认 preview 后 confirm 时才激活，避免 Agent 自动多轮续跑；如需立即激活可传 goalMode:"active"。可调用 action:"briefs" 获取给原生子 Agent 的并行简报；随后 preview 返回提示词与 confirmToken，向用户展示并得到明确同意后再 confirm。',
    }
  }
  if (action === 'briefs') {
    return directorSubagentBriefs(clean(a.runId || a.id, 80))
  }
  if (action === 'sync_native') {
    let run = requireRun(clean(a.runId || a.id, 80))
    if (agent && !isSubagentAgent(agent)) {
      if (a.planMode === true || a.planMode === false) syncNativePlanMode(run, agent, a.planMode === true)
      else refreshNativePlanMode(run, agent)
      syncNativeGoal(run, agent)
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return { ok: true, run, summary: directorRunSummaryText(run), native: { goal: run.nativeGoal, planMode: run.nativePlanMode, planActive: run.nativePlanActive, todosAt: run.nativeTodosAt } }
  }
  if (action === 'review') {
    let run = retryDirectorReview(clean(a.runId || a.id, 80))
    if (agent && !isSubagentAgent(agent)) {
      refreshNativePlanMode(run, agent)
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return { ok: true, run, summary: directorRunSummaryText(run), message: '已重新排入 AI 评图，完成后自动更新导演计划。' }
  }
  if (action === 'update_todo') {
    let run = updateDirectorTodo(a.runId || a.id, a.todoId || a.todo, { status: a.status, detail: a.detail })
    if (agent && !isSubagentAgent(agent)) {
      syncNativeTodos(run, agent)
      syncNativeGoal(run, agent)
      run = saveRun(run)
    }
    return { ok: true, run, summary: directorRunSummaryText(run) }
  }
  if (action === 'preview') {
    const compact = a.compact !== false
    const result = previewDirectorGeneration(a.runId || a.id, {
      sessionId: opts.sessionId || '',
      aspect: a.aspect,
      resolution: a.resolution,
      shotIds: a.shotIds,
    })
    let run = result.run
    if (agent && !isSubagentAgent(agent)) {
      refreshNativePlanMode(run, agent)
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return {
      ok: true,
      pending: true,
      requiresConfirmation: true,
      confirmToken: result.preview.confirmToken,
      run,
      preview: previewPayloadOf(result, compact),
      ...(compact ? {} : { summary: directorRunSummaryText(run) }),
      message: compact
        ? '请先向用户展示各镜预览（含实际 apiPrompt、字数、截断/警告与预算）；用户明确同意后，用 action:"confirm"、runId 与 confirmToken 再次调用才会提交付费生成。需要原始 prompt / fullPrompt 时传 compact:false 重新预览。'
        : '请先向用户展示镜头预览、提示词与预算；用户明确同意后，用 action:"confirm"、runId 与 confirmToken 再次调用才会提交付费生成。',
    }
  }
  if (action === 'confirm' || action === 'generate') {
    const runId = clean(a.runId || a.id, 80)
    const token = clean(a.confirmToken, 200)
    if (!token) {
      const compact = a.compact !== false
      const result = previewDirectorGeneration(runId, { sessionId: opts.sessionId || '', shotIds: a.shotIds })
      return {
        ok: true,
        pending: true,
        requiresConfirmation: true,
        confirmToken: result.preview.confirmToken,
        run: result.run,
        preview: previewPayloadOf(result, compact),
        ...(compact ? {} : { summary: directorRunSummaryText(result.run) }),
        message: '未提供 confirmToken，已返回预览与确认令牌；向用户确认后再调用 action:"confirm"。',
      }
    }
    const result = confirmDirectorGeneration(runId, {
      confirmToken: token,
      budgetOverride: a.budgetOverride === true,
      sessionId: opts.sessionId || '',
    })
    let run = result.run
    if (agent && !isSubagentAgent(agent)) {
      syncNativePlanMode(run, agent, false)
      syncNativeGoal(run, agent)
      resumeOwnedNativeGoal(run, agent)
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return { ok: true, ...result, run, summary: directorRunSummaryText(run) }
  }
  if (action === 'cancel') {
    let run = cancelDirectorRun(a.runId || a.id)
    if (agent && !isSubagentAgent(agent)) {
      syncNativePlanMode(run, agent, false)
      syncNativeGoal(run, agent, 'cancel')
      syncNativeTodos(run, agent)
      run = saveRun(run)
    }
    return { ok: true, run, summary: directorRunSummaryText(run) }
  }
  throw fail(`未知导演操作：${action}`)
}

export function directorRunSummaryText(run) {
  if (!run) return ''
  const lines = [
    `导演计划：${run.name ? run.name + ' · ' : ''}${run.goal || run.projectName || run.id}`,
    `状态：${run.status} · 镜头 ${run.shotIds.length} 个 · 重跑 ${run.retryCount}/${run.maxRetries}`,
  ]
  if (run.reviewSummary) {
    const s = run.reviewSummary
    lines.push(`评图：已评 ${s.reviewed}/${s.total}，平均 ${s.averageOverall ?? '-'} 分，低分 ${s.lowCount}，缺失 ${s.missing}`)
  }
  if (run.retryShotIds.length) lines.push(`建议重跑镜头：${run.retryShotIds.join(', ')}`)
  if (run.nativeGoal) lines.push(`原生 Goal：${run.nativeGoal.id} · ${run.nativeGoal.phase}${run.nativeGoal.attachedOnly ? `（沿用会话已有 Goal，目标：${run.nativeGoal.objective || '-'}）` : ''}`)
  if (run.nativePlanMode || run.nativePlanActive) lines.push(`DSH Plan mode：${run.nativePlanActive ? 'active' : 'inactive'}${run.nativePlanMode ? ' · ' + run.nativePlanMode : ''}`)
  if (run.error) lines.push(`错误：${run.error}`)
  for (const todo of run.todos || []) lines.push(`- [${todo.status}] ${todo.title}${todo.detail ? ' · ' + todo.detail : ''}`)
  return lines.join('\n')
}

export const __test = { normalizeRun, progressOfRun, summaryFromProgress, generationSnapshot, planExpectation }
