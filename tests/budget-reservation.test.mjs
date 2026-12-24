/** 预算共享预占、排队取消释放、逐张结算、待核对与重启去重回归。 */
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  __resetBudgetForTest, recordSpend, recoverInterruptedReservations, reservationPath, reserveBudget, settleReservation, summarizeSpend, updateBudgetSettings,
} from '../lib/budget.js'
import { abortAllJobs, cancelJob, getJob, planGeneration, startPlannedJob } from '../lib/engine.js'
import { PNG_1X1, cleanupRoot, configureMockProvider, makeTempRoot, startMockArk, waitForJob } from './helpers.mjs'

const success = () => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] })

function planOf(prompt, count = 1) {
  return planGeneration({ mode: 'free', prompt, aspect: '1:1', resolution: '1K', count })
}

test('按返回尺寸和输入图数量结算，替换提交时的预估金额', async () => {
  const dir = makeTempRoot()
  __resetBudgetForTest()
  const mock = await startMockArk(() => ({ ...success(), usage: { input_images: 1 } }))
  try {
    configureMockProvider(mock.baseUrl, { pricePerImage: 0 })
    const plan = planGeneration({ mode: 'free', prompt: '费用核对', aspect: '3:4', resolution: '2K' })
    const id = startPlannedJob(plan, { sessionId: 'actual-cost' })
    const job = await waitForJob(getJob, id)
    assert.equal(job.status, 'done')
    const summary = summarizeSpend({ sessionId: 'actual-cost' })
    assert.equal(summary.sessionSpent, 0.18)
    assert.equal(summary.reserved.session, 0)
  } finally {
    abortAllJobs()
    await mock.close()
    cleanupRoot(dir)
  }
})

test('并发提交按共享预占原子校验，block 模式只允许一笔', async () => {
  const dir = makeTempRoot()
  __resetBudgetForTest()
  const mock = await startMockArk(success)
  try {
    configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
    updateBudgetSettings({ currency: 'CNY', requestLimit: 0, sessionLimit: 10, projectLimit: 0, enforce: 'block' })
    recordSpend({ amount: 8, currency: 'CNY', sessionId: 'sess-concurrent' })
    const first = startPlannedJob(planOf('并发预算一'), { sessionId: 'sess-concurrent' })
    let second = null
    let failure = null
    try { second = startPlannedJob(planOf('并发预算二'), { sessionId: 'sess-concurrent' }) } catch (e) { failure = e }
    assert.ok(first)
    assert.equal(second, null)
    assert.equal(failure?.status, 409)
    assert.equal(failure?.budget?.blocked, true)
    const job = await waitForJob(getJob, first)
    assert.equal(job.status, 'done')
    assert.equal(mock.requests.length, 1)
    const summary = summarizeSpend({ sessionId: 'sess-concurrent', currency: 'CNY' })
    assert.equal(summary.sessionSpent, 10)
    assert.equal(summary.reserved.session, 0)
    assert.equal(summary.recent.length, 2)
  } finally {
    abortAllJobs()
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('排队取消释放预占，额度可立即再次使用', async () => {
  const dir = makeTempRoot()
  __resetBudgetForTest()
  const mock = await startMockArk(success)
  try {
    configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
    updateBudgetSettings({ currency: 'CNY', requestLimit: 0, sessionLimit: 2, projectLimit: 0, enforce: 'block' })
    const cancelled = startPlannedJob(planOf('排队取消'), { sessionId: 'sess-cancel' })
    assert.equal(cancelJob(cancelled), true)
    const afterCancel = summarizeSpend({ sessionId: 'sess-cancel', currency: 'CNY' })
    assert.equal(afterCancel.reserved.session, 0)
    assert.equal(afterCancel.sessionSpent, 0)
    const next = startPlannedJob(planOf('取消后提交'), { sessionId: 'sess-cancel' })
    const job = await waitForJob(getJob, next)
    assert.equal(job.status, 'done')
    assert.equal(mock.requests.length, 1)
    const summary = summarizeSpend({ sessionId: 'sess-cancel', currency: 'CNY' })
    assert.equal(summary.sessionSpent, 2)
    assert.equal(summary.reserved.session, 0)
  } finally {
    abortAllJobs()
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('部分成功按张结算，明确 4xx 失败释放预占', async () => {
  const dir = makeTempRoot()
  __resetBudgetForTest()
  let index = 0
  const mock = await startMockArk(() => (index++ === 0
    ? success()
    : { status: 400, body: { error: { message: '参数错误' } } }))
  try {
    configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
    updateBudgetSettings({ currency: 'CNY', requestLimit: 0, sessionLimit: 20, projectLimit: 0, enforce: 'block' })
    const jobId = startPlannedJob(planOf('部分成功', 2), { sessionId: 'sess-partial' })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.completed, 1)
    assert.equal(job.failed, 1)
    const summary = summarizeSpend({ sessionId: 'sess-partial', currency: 'CNY' })
    assert.equal(summary.sessionSpent, 2)
    assert.equal(summary.reserved.session, 0)
    assert.equal(summary.pendingReview.count, 0)
    assert.equal(summary.recent.length, 1)
  } finally {
    abortAllJobs()
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('会话与项目按各自维度统计预占，同一项结算后不重复计入', () => {
  const dir = makeTempRoot()
  __resetBudgetForTest()
  try {
    updateBudgetSettings({ currency: 'CNY', requestLimit: 0, sessionLimit: 0, projectLimit: 10, enforce: 'block' })
    recordSpend({ amount: 8, currency: 'CNY', sessionId: 'sess-old', projectId: 'proj-dim' })
    const plan = {
      mode: 'free', prompt: '维度预算', aspect: '1:1', resolution: '1K', count: 1,
      providerId: 'ark-seedream', providerCfg: { pricePerImage: 2, priceCurrency: 'CNY', model: 'm', baseUrl: 'http://local' },
      presetId: 'preset-test', presetName: '测试', providerRefs: [],
    }
    const first = reserveBudget({ plans: [plan], jobId: 'job-dim-1', sessionId: 'sess-a', projectId: 'proj-dim' })
    let failure = null
    try { reserveBudget({ plans: [plan], jobId: 'job-dim-2', sessionId: 'sess-b', projectId: 'proj-dim' }) } catch (e) { failure = e }
    assert.equal(first.ids.length, 1)
    assert.equal(failure?.status, 409)
    assert.equal(failure?.budget?.projectExceeded, true)
    const held = summarizeSpend({ projectId: 'proj-dim', currency: 'CNY' })
    assert.equal(held.projectSpent, 10)
    assert.equal(held.reserved.project, 2)
    assert.equal(held.sessionSpent, 0)
    settleReservation(first.ids[0], { historyId: 'hist-dim' })
    const settled = summarizeSpend({ projectId: 'proj-dim', sessionId: 'sess-a', currency: 'CNY' })
    assert.equal(settled.projectSpent, 10)
    assert.equal(settled.sessionSpent, 2)
    assert.equal(settled.reserved.project, 0)
  } finally {
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})

test('已发出但计费不明的失败标为待核对，重启不重复扣记', async () => {
  const dir = makeTempRoot()
  __resetBudgetForTest()
  const mock = await startMockArk(() => ({ status: 500, body: { error: { message: '上游异常' } } }))
  try {
    configureMockProvider(mock.baseUrl, { pricePerImage: 2, priceCurrency: 'CNY' })
    updateBudgetSettings({ currency: 'CNY', requestLimit: 0, sessionLimit: 20, projectLimit: 0, enforce: 'block' })
    const jobId = startPlannedJob(planOf('计费不明'), { sessionId: 'sess-pending' })
    const job = await waitForJob(getJob, jobId)
    assert.equal(job.failed, 1)
    const pending = summarizeSpend({ sessionId: 'sess-pending', currency: 'CNY' })
    assert.equal(pending.pendingReview.count, 1)
    assert.equal(pending.pendingReview.amount, 2)
    assert.equal(pending.sessionSpent, 2)
    assert.equal(pending.recent.length, 0)

    // 模拟进程重启：保留文件，清空内存缓存再恢复。
    __resetBudgetForTest()
    recoverInterruptedReservations()
    recoverInterruptedReservations()
    const recovered = summarizeSpend({ sessionId: 'sess-pending', currency: 'CNY' })
    assert.equal(recovered.pendingReview.count, 1)
    assert.equal(recovered.sessionSpent, 2)

    // 账本已有同一预占的结算行时，恢复直接剔除预占，不重复计入。
    const extra = reserveBudget({ plans: [planOf('已结算')], jobId: 'job-settled', sessionId: 'sess-settled' })
    recordSpend({ amount: 2, currency: 'CNY', sessionId: 'sess-settled', reservationId: extra.ids[0] })
    __resetBudgetForTest()
    recoverInterruptedReservations()
    const settled = summarizeSpend({ sessionId: 'sess-settled', currency: 'CNY' })
    assert.equal(settled.sessionSpent, 2)
    assert.equal(settled.reserved.session, 0)
    assert.equal(settled.pendingReview.count, 0)
    assert.ok(reservationPath().endsWith('budget-reservations.json'))
  } finally {
    abortAllJobs()
    await mock.close()
    __resetBudgetForTest()
    cleanupRoot(dir)
  }
})
