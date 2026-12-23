import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { apply } from '../lib/index.js'
import { __resetBudgetForTest, getBudgetSettings, pricingStatus, updateBudgetSettings } from '../lib/budget.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { __resetContextForTest, setWorkbenchContext } from '../lib/context.js'
import { getJob } from '../lib/engine.js'
import { appendHistory, readHistory } from '../lib/history.js'
import { createHandler } from '../lib/http.js'
import { markEntryUsed, saveEntry } from '../lib/library.js'
import { createProject } from '../lib/projects.js'
import { saveTempRef } from '../lib/refs.js'
import { addRoleRef, createRole, getRole, recordConsistency, restoreVersionBaseline, setPrimaryRef, updateRole } from '../lib/roles.js'
import { searchSummaryText, searchWorkbench } from '../lib/search.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function postJson(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
}

async function withServer(fn) {
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base })
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

function pluginContext(services = {}) {
  const tools = []
  const effects = []
  const ctx = {
    get(name) { return services[name] || null },
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
    tools: { register(def) { tools.push(def); return () => {} } },
    webServer: { register() { return () => {} } },
    logger: { info() {}, warn() {}, error() {} },
  }
  apply(ctx)
  return {
    tools,
    tool(name) { return tools.find((t) => t.name === name) },
    dispose() {
      for (const fn of effects.reverse()) { try { fn() } catch { /* ignore */ } }
    },
  }
}

test('unified search covers history, unused assets, stable role versions, shots and version baseline', async () => {
  const dir = makeTempRoot()
  try {
    __resetContextForTest()
    __resetBudgetForTest()
    const now = new Date('2026-12-18T12:00:00.000Z')
    const recent = new Date(now.getTime() - 2 * 86400000).toISOString()
    appendHistory({
      id: 'hist-blue', status: 'done', mode: 'free', prompt: '蓝色和服站在雨景街道，回眸',
      style: 'film', aspect: '3:4', resolution: '1K', files: ['2026-12/a.png'], createdAt: recent, updatedAt: recent,
    })
    appendHistory({
      id: 'hist-old', status: 'done', mode: 'free', prompt: '室内咖啡桌', style: 'photo',
      files: ['2026-11/b.png'], createdAt: new Date(now.getTime() - 45 * 86400000).toISOString(),
    })
    const unused = saveEntry({
      category: 'outfits', name: '水手服', tags: ['学院', '蓝色'], description: '蓝色水手服套装',
      images: [{ name: '水手服.png', dataUrl }],
    })
    const used = saveEntry({
      category: 'outfits', name: '旧外套', description: '黑色长外套',
      images: [{ name: '旧外套.png', dataUrl }],
    })
    markEntryUsed('outfits', used.id)

    const role = createRole({
      name: '雨宫', appearance: '银发红瞳', tags: '雨景', face: '圆脸',
      refs: [{ dataUrl, label: '正面', refRole: '脸部', primary: true }],
    })
    const refA = role.refs[0].id
    recordConsistency(role.id, { status: 'passed', score: 40, version: 'v1' })
    const updated = updateRole(role.id, { face: '鹅蛋脸' }, '脸部调整')
    const withSecond = addRoleRef(role.id, { dataUrl, label: '侧脸', refRole: '脸部', primary: false })
    const refB = withSecond.refs.find((r) => r.label === '侧脸').id
    setPrimaryRef(role.id, refB)
    const bestVersion = updated.versions[updated.versions.length - 1].version
    recordConsistency(role.id, { status: 'passed', score: 88, version: bestVersion })

    const project = createProject({
      name: '雨夜企划', brief: '雨夜和服短片', styleKeywords: '胶片',
      shots: [{ title: '雨景开场', prompt: '蓝色和服站在雨景街道，镜头缓慢推进', mode: 'free', style: 'film' }],
    })
    const otherProject = createProject({
      name: '晴天企划', brief: '晴天短片', styleKeywords: '明亮',
      shots: [{ title: '雨景远景', prompt: '雨景中的城市远景，蓝色和服人物站在天桥', mode: 'free', style: 'film' }],
    })
    setWorkbenchContext({ workspace: 'create', selectedRoleIds: [role.id], projectId: project.id, refs: [] }, 'sess-search')

    const historyResult = searchWorkbench({ query: '上次那张蓝色和服雨景', sessionId: 'sess-search', now })
    assert.equal(historyResult.ok, true)
    assert.equal(historyResult.groups.history[0].id, 'hist-blue')

    const unusedResult = searchWorkbench({ query: '还没用过的服装素材', sessionId: 'sess-search', now })
    assert.equal(unusedResult.groups.assets.some((x) => x.id === 'outfits:' + unused.id), true)
    assert.equal(unusedResult.groups.assets.some((x) => x.id === 'outfits:' + used.id), false)

    const stableResult = searchWorkbench({ query: '这个角色哪个版本的脸最稳定', sessionId: 'sess-search', now })
    assert.ok(stableResult.groups.roleVersions.length >= 1)
    const top = stableResult.groups.roleVersions[0]
    assert.equal(top.payload.roleId, role.id)
    assert.equal(top.payload.version, bestVersion)
    assert.equal(top.payload.consistency.score, 88)
    assert.equal(stableResult.groups.roles[0].id, role.id)

    const globalStable = searchWorkbench({ query: '这个角色哪个版本的脸最稳定', now })
    assert.ok(globalStable.groups.roleVersions.length >= 1)
    assert.equal(globalStable.groups.roleVersions[0].payload.roleId, role.id)

    const filmResult = searchWorkbench({ query: '最近 7 天胶片风参数', sessionId: 'sess-search', now })
    assert.equal(filmResult.groups.history[0].id, 'hist-blue')

    const shotResult = searchWorkbench({ query: '雨景分镜镜头', sessionId: 'sess-search', now })
    assert.ok(shotResult.groups.shots.some((x) => x.payload.project.id === project.id))
    assert.ok(shotResult.groups.shots.some((x) => x.payload.shot.title === '雨景开场'))

    const globalShots = searchWorkbench({ query: '雨景分镜镜头', sessionId: 'sess-search', now, limit: 20 })
    assert.ok(globalShots.groups.shots.some((x) => x.payload.project.id === project.id))
    assert.ok(globalShots.groups.shots.some((x) => x.payload.project.id === otherProject.id))
    const scopedShots = searchWorkbench({ query: '雨景分镜镜头', sessionId: 'sess-search', projectId: project.id, now, limit: 20 })
    assert.ok(scopedShots.groups.shots.length >= 1)
    assert.equal(scopedShots.groups.shots.every((x) => x.payload.project.id === project.id), true)
    const pagedShots = searchWorkbench({ query: '雨景分镜镜头', sessionId: 'sess-search', now, limit: 1 })
    assert.equal(pagedShots.groups.shots.length, 1)
    assert.equal(pagedShots.shown.shots, 1)
    assert.equal(pagedShots.totals.shots, 2)
    assert.match(searchSummaryText(pagedShots), /显示 1 \/ 共 2/)

    const plugin = pluginContext()
    try {
      assert.ok(plugin.tool('workbench_search'))
      const fromTool = JSON.parse(await plugin.tool('workbench_search').execute({ query: '蓝色和服雨景' }, { agent: { id: 'sess-search' } }))
      assert.equal(fromTool.ok, true)
      assert.equal(fromTool.groups.history[0].id, 'hist-blue')
    } finally { plugin.dispose() }

    await withServer(async ({ base }) => {
      const httpSearch = await fetch(`${base}/api/image-workbench/search?q=${encodeURIComponent('雨景分镜镜头')}&sessionId=sess-search`).then((r) => r.json())
      assert.equal(httpSearch.ok, true)
      assert.ok(httpSearch.groups.shots.length >= 1)
      const baseline = await postJson(`${base}/api/image-workbench/roles/${encodeURIComponent(role.id)}/versions/v1/baseline`, {}).then((r) => r.json())
      assert.equal(baseline.ok, true)
      assert.equal(baseline.role.refs.find((r) => r.primary).id, refA)
    })
    assert.equal(getRole(role.id).refs.find((r) => r.primary).id, refA)
    const restored = restoreVersionBaseline(role.id, 'v1')
    assert.equal(restored.refs.find((r) => r.primary).id, refA)
  } finally {
    __resetContextForTest()
    cleanupRoot(dir)
  }
})

test('budget estimates cost, requires explicit override, blocks over limit and persists ledger', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
  updateBudgetSettings({ currency: 'CNY', requestLimit: 3, sessionLimit: 10, projectLimit: 8, enforce: 'confirm' })
  try {
    await withServer(async ({ base }) => {
      const payload = {
        sessionId: 'sess-budget', mode: 'free', prompt: '预算测试两张',
        aspect: '1:1', resolution: '1K', count: 2,
      }
      const budgetReport = await fetch(`${base}/api/image-workbench/budget?sessionId=sess-budget`).then((r) => r.json())
      assert.equal(budgetReport.pricing.configured, true)
      assert.equal(budgetReport.pricing.unitPrice, 2)
      assert.equal(budgetReport.pricing.currency, 'CNY')
      const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, payload).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.equal(preview.preview.cost.known, true)
      assert.equal(preview.preview.cost.amount, 4)
      assert.equal(preview.budget.requiresConfirmation, true)
      assert.equal(preview.budget.status, 'warning')
      assert.equal(preview.budget.amount, 4)

      const denied = await postJson(`${base}/api/image-workbench/workbench/generate`, {
        confirmToken: preview.confirmToken, sessionId: 'sess-budget',
      })
      assert.equal(denied.status, 409)
      const deniedBody = await denied.json()
      assert.ok(deniedBody.budget && deniedBody.budget.requiresConfirmation)
      assert.equal(mock.requests.length, 0)

      const preview2 = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, payload).then((r) => r.json())
      const started = await postJson(`${base}/api/image-workbench/workbench/generate`, {
        confirmToken: preview2.confirmToken, sessionId: 'sess-budget', budgetOverride: true,
      }).then((r) => r.json())
      assert.equal(started.ok, true)
      const job = await waitForJob(getJob, started.jobId)
      assert.equal(job.status, 'done')
      assert.equal(mock.requests.length, 2)

      const historyId = job.items[0].historyId
      const consumed = await fetch(`${base}/api/image-workbench/budget?sessionId=sess-budget`).then((r) => r.json())
      assert.equal(consumed.summary.sessionSpent, 4)
      assert.equal(consumed.summary.total, 4)
      assert.equal(consumed.summary.recent.length, 2)

      const del = await fetch(`${base}/api/image-workbench/history/${encodeURIComponent(historyId)}`, { method: 'DELETE' })
      assert.equal(del.status, 200)
      const afterDelete = await fetch(`${base}/api/image-workbench/budget?sessionId=sess-budget`).then((r) => r.json())
      assert.equal(afterDelete.summary.sessionSpent, 4)

      const put = await fetch(`${base}/api/image-workbench/budget`, {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currency: 'CNY', requestLimit: 1, sessionLimit: 10, projectLimit: 8, enforce: 'block' }),
      }).then((r) => r.json())
      assert.equal(put.settings.enforce, 'block')
      assert.equal(put.settings.requestLimit, 1)

      const preview3 = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, payload).then((r) => r.json())
      assert.equal(preview3.budget.blocked, true)
      assert.equal(preview3.budget.status, 'blocked')
      const blocked = await postJson(`${base}/api/image-workbench/workbench/generate`, {
        confirmToken: preview3.confirmToken, sessionId: 'sess-budget', budgetOverride: true,
      })
      assert.equal(blocked.status, 409)
      assert.equal(mock.requests.length, 2)
    })
  } finally {
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('budget report uses official Seedream pricing when manual price is unset', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl)
  try {
    await withServer(async ({ base }) => {
      const report = await fetch(`${base}/api/image-workbench/budget`).then((r) => r.json())
      assert.equal(report.pricing.configured, true)
      assert.equal(report.pricing.unitPrice, 0.13)
      assert.equal(report.pricing.inputUnitPrice, 0.05)
      assert.equal(report.pricing.mode, 'provider')
      assert.ok(report.pricing.presetName.length > 0)
      assert.equal(report.pricing.pricing.inputPerImage, 0.05)
      const preview = await postJson(`${base}/api/image-workbench/workbench/generate/preview`, {
        sessionId: 'sess-official-price', mode: 'free', prompt: '官方价格预算测试', aspect: '1:1', resolution: '1K', count: 1,
      }).then((r) => r.json())
      assert.equal(preview.ok, true)
      assert.equal(preview.budget.status, 'ok')
      assert.equal(preview.budget.known, true)
      assert.equal(preview.budget.amount, 0.13)
      assert.equal(preview.preview.cost.amount, 0.13)
      assert.equal(preview.preview.cost.outputAmount, 0.13)
      assert.equal(preview.preview.cost.inputAmount, 0)
      assert.match(preview.budget.message, /本次预计 0\.13/)
      assert.deepEqual(preview.budget.limits, { currency: 'CNY', requestLimit: 0, sessionLimit: 0, projectLimit: 0 })
    })
  } finally {
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('budget pricing status follows the requested preset', async () => {
  const dir = makeTempRoot()
  try {
    configureMockProvider('http://127.0.0.1:1/api/v3', { pricePerImage: 1, priceCurrency: 'CNY' })
    const cfg = getConfig()
    const base = cfg.presets[0]
    updateConfig({
      activePresetId: base.id,
      presets: [
        base,
        Object.assign({}, base, { id: 'preset-price-5', name: '价格 5 预设', pricePerImage: 5, priceCurrency: 'CNY' }),
      ],
    })
    assert.equal(pricingStatus('').unitPrice, 1)
    assert.equal(pricingStatus('preset-price-5').configured, true)
    assert.equal(pricingStatus('preset-price-5').unitPrice, 5)
    await withServer(async ({ base: httpBase }) => {
      const report = await fetch(`${httpBase}/api/image-workbench/budget?presetId=preset-price-5`).then((r) => r.json())
      assert.equal(report.pricing.configured, true)
      assert.equal(report.pricing.unitPrice, 5)
      assert.equal(report.pricing.presetName, '价格 5 预设')
    })
  } finally {
    cleanupRoot(dir)
  }
})

test('agent generation uses ask_user_question on over-budget and respects decline and approval', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl, { pricePerImage: 5, priceCurrency: 'CNY' })
  updateBudgetSettings({ currency: 'CNY', requestLimit: 2, sessionLimit: 0, projectLimit: 0, enforce: 'confirm' })
  updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: false } })
  try {
    const asked = []
    let answer = '取消本次生成 (Recommended)'
    const userQuestions = {
      ask(req) {
        asked.push(req)
        return Promise.resolve({ answers: [{ id: req.questions[0].id, selected: [answer] }] })
      },
    }
    const plugin = pluginContext({ userQuestions })
    try {
      const tool = plugin.tool('image_generate')
      const exec = { agent: { id: 'sess-agent-budget' }, signal: new AbortController().signal }
      const args = { prompt: '超出预算的单张图', aspect: '1:1', resolution: '1K' }
      const declined = await tool.execute(args, exec)
      assert.equal(declined.ok, false)
      assert.match(declined.message, /未确认|取消/)
      assert.equal(mock.requests.length, 0)
      assert.equal(asked.length, 1)
      const q = asked[0].questions[0]
      assert.equal(q.id, 'budget_override')
      assert.ok(q.options[0].label.includes('Recommended'))
      assert.ok(q.options.some((o) => o.label === '仍要生成（超出预算）'))
      assert.equal(readHistory(10).length, 0)

      answer = '仍要生成（超出预算）'
      const approved = await tool.execute(args, exec)
      assert.equal(approved.ok, true)
      assert.equal(mock.requests.length, 1)
      assert.equal(asked.length, 2)
      const spend = getBudgetSettings()
      assert.equal(spend.requestLimit, 2)
      // 生成成功后记录消费；再用同一会话提交会再次询问预算
      const again = await tool.execute({ ...args, prompt: '第二张超预算图' }, exec)
      assert.equal(again.ok, true)
      assert.equal(asked.length, 3)
      assert.equal(mock.requests.length, 2)
    } finally { plugin.dispose() }
  } finally {
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('budget guard covers role, asset and batch agent tools', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
  updateBudgetSettings({ currency: 'CNY', requestLimit: 1, sessionLimit: 0, projectLimit: 0, enforce: 'confirm' })
  updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: false } })
  try {
    const plugin = pluginContext({})
    try {
      const exec = { agent: { id: 'sess-tools-budget' }, signal: new AbortController().signal }
      const role = createRole({ name: '预算角色', appearance: '黑发少女' })
      const roleRes = JSON.parse(await plugin.tool('role_manage').execute({ action: 'generate', id: role.id, kind: 'portrait' }, exec))
      assert.equal(roleRes.ok, false)
      assert.equal(roleRes.requiresBudgetConfirmation, true)
      assert.equal(mock.requests.length, 0)

      const tmp = saveTempRef({ name: 'src.png', dataUrl })
      const assetRes = JSON.parse(await plugin.tool('asset_manage').execute({ action: 'extract', tmpId: tmp.id, type: 'outfit' }, exec))
      assert.equal(assetRes.ok, false)
      assert.equal(assetRes.requiresBudgetConfirmation, true)
      assert.equal(mock.requests.length, 0)

      const batchRes = JSON.parse(await plugin.tool('image_batch_generate').execute({
        tasks: [{ prompt: '批量预算一' }, { prompt: '批量预算二' }],
      }, exec))
      assert.equal(batchRes.ok, false)
      assert.equal(batchRes.requiresBudgetConfirmation, true)
      assert.equal(mock.requests.length, 0)

      const roleAllowed = JSON.parse(await plugin.tool('role_manage').execute({
        action: 'generate', id: role.id, kind: 'portrait', budgetOverride: true,
      }, exec))
      assert.equal(roleAllowed.ok, true)
      assert.equal(mock.requests.length, 1)
    } finally { plugin.dispose() }
  } finally {
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('agent budget confirmation falls back to pending token with budgetOverride', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  configureMockProvider(mock.baseUrl, { pricePerImage: 5, priceCurrency: 'CNY' })
  updateBudgetSettings({ currency: 'CNY', requestLimit: 2, sessionLimit: 0, projectLimit: 0, enforce: 'confirm' })
  updateConfig({ defaults: { ...getConfig().defaults, agentConfirmBeforeGenerate: true } })
  try {
    const plugin = pluginContext({})
    try {
      const tool = plugin.tool('image_generate')
      const exec = { agent: { id: 'sess-agent-pending' }, signal: new AbortController().signal }
      const args = { prompt: '待确认预算的图', aspect: '1:1', resolution: '1K' }
      const pending = await tool.execute(args, exec)
      assert.equal(pending.ok, false)
      assert.equal(pending.pending, true)
      assert.equal(pending.requiresBudgetConfirmation, true)
      assert.ok(pending.confirmToken)
      assert.equal(mock.requests.length, 0)

      const again = await tool.execute({ ...args, confirmToken: pending.confirmToken }, exec)
      assert.equal(again.ok, false)
      assert.equal(again.requiresBudgetConfirmation, true)
      assert.ok(again.confirmToken)
      assert.equal(mock.requests.length, 0)

      const done = await tool.execute({ ...args, confirmToken: again.confirmToken, budgetOverride: true }, exec)
      assert.equal(done.ok, true)
      assert.equal(mock.requests.length, 1)
      const records = readHistory(10).filter((r) => r.status === 'done')
      assert.equal(records.length, 1)
      assert.equal(records[0].sessionId, 'sess-agent-pending')
      assert.equal(records[0].cost, 5)
    } finally { plugin.dispose() }
  } finally {
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})
