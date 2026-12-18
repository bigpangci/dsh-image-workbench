/**
 * 批量 AI 评图队列 + 生成后自动评图。
 *
 * 批量任务复用 engine 的统一后台任务队列（任务中心可见、可取消、持久化），
 * 每项调用 reviewHistoryImage 并写回历史记录；finalize 生成汇总结果。
 */
import { getConfig } from './config.js'
import { onJobFinished, startTaskJob } from './engine.js'
import { findHistory } from './history.js'
import { reviewHistoryImage, reviewSummaryText } from './image-review.js'

const MAX_BATCH_REVIEW = 30
const AUTO_REVIEW_KINDS = new Set(['generate', 'tool-generate', 'batch-generate', 'role-generate'])

let activeReviewCtx = null
let unsubscribeFinish = null

function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function normalizeIds(input) {
  const list = Array.isArray(input) ? input : (typeof input === 'string' && input ? [input] : [])
  const out = []
  const seen = new Set()
  for (const raw of list) {
    const id = clean(raw, 120)
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= MAX_BATCH_REVIEW) break
  }
  return out
}

function summarizeReviewJob(job) {
  const items = Array.isArray(job.items) ? job.items : []
  const rows = []
  let reviewed = 0
  let alreadyReviewed = 0
  let failed = 0
  let cancelled = 0
  const scores = []
  for (const item of items) {
    const result = item && item.result && typeof item.result === 'object' ? item.result : {}
    const status = item.status
    if (status === 'failed') failed++
    if (status === 'cancelled') cancelled++
    const review = result.review || null
    if (status === 'done' && result.skipped) alreadyReviewed++
    else if (status === 'done' && review) reviewed++
    if (review && Number.isFinite(Number(review.overall))) scores.push(Number(review.overall))
    rows.push({
      historyId: result.historyId || item.historyId || '',
      status,
      skipped: result.skipped === true,
      overall: review ? Number(review.overall) : null,
      error: item.error || '',
    })
  }
  const averageOverall = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const lowCount = rows.filter((row) => Number.isFinite(row.overall) && row.overall < 70).length
  const ranked = rows.filter((row) => row.historyId && Number.isFinite(row.overall)).sort((a, b) => b.overall - a.overall)
  const best = ranked[0] || null
  const problemIds = rows.filter((row) => row.historyId && Number.isFinite(row.overall) && row.overall < 70).map((row) => row.historyId)
  return {
    total: items.length,
    reviewed,
    alreadyReviewed,
    failed,
    cancelled,
    averageOverall,
    lowCount,
    bestId: best ? best.historyId : '',
    bestOverall: best ? best.overall : null,
    problemIds,
    items: rows,
  }
}

export function reviewBatchSummaryText(result) {
  if (!result || typeof result !== 'object') return ''
  const lines = [
    `批量评图完成：共 ${result.total || 0} 张，新评 ${result.reviewed || 0} 张`
      + (result.alreadyReviewed ? `，跳过已有评图 ${result.alreadyReviewed} 张` : '')
      + (result.failed ? `，失败 ${result.failed} 张` : '')
      + (result.cancelled ? `，已取消 ${result.cancelled} 张` : ''),
  ]
  if (result.averageOverall != null) lines.push(`平均综合评分：${result.averageOverall} / 100`)
  if (result.bestId) lines.push(`推荐保留：${result.bestId}（${result.bestOverall ?? '-'} 分）`)
  if (result.lowCount) lines.push(`低于 70 分：${result.lowCount} 张`)
  const low = (result.items || []).filter((row) => Number.isFinite(row.overall) && row.overall < 70)
  for (const row of low.slice(0, 8)) lines.push(`- ${row.historyId}：${row.overall} 分（建议按 AI 建议重跑）`)
  return lines.join('\n')
}

/**
 * 创建批量评图任务；返回 { jobId, count }。
 * input: { historyIds, roleId?, projectId?, focus?, force? }
 */
export function startReviewBatch(ctx, input = {}) {
  const body = input && typeof input === 'object' ? input : {}
  const ids = normalizeIds(body.historyIds || body.ids || [])
  if (!ids.length) throw Object.assign(new Error('批量评图需要至少一个 historyId'), { status: 400 })
  const force = body.force === true
  const roleId = clean(body.roleId, 120)
  const projectId = clean(body.projectId, 120)
  const focus = clean(body.focus, 500)
  const jobId = startTaskJob({
    kind: 'image-review',
    mode: 'batch',
    count: ids.length,
    stage: `排队中（共 ${ids.length} 张）`,
    prompt: 'AI 批量评图',
    task: async ({ index, signal }) => {
      if (signal && signal.aborted) {
        const err = new Error('已取消')
        err.aborted = true
        throw err
      }
      const historyId = ids[index]
      const record = findHistory(historyId)
      if (!record) throw Object.assign(new Error(`历史记录不存在：${historyId}`), { status: 404 })
      if (record.status !== 'done') throw Object.assign(new Error(`历史记录未成功生成，无法评图：${historyId}`), { status: 400 })
      if (record.review && !force) {
        const payload = { historyId, skipped: true, review: record.review }
        return { historyId, result: payload, review: record.review }
      }
      const result = await reviewHistoryImage(ctx, {
        historyId,
        roleId: roleId || undefined,
        projectId: projectId || record.projectId || undefined,
        focus: focus || undefined,
      })
      return { historyId, result: { historyId, skipped: false, review: result.review }, review: result.review }
    },
    finalize: (job) => summarizeReviewJob(job),
  })
  return { jobId, count: ids.length }
}

function autoReviewForJob(ctx, job) {
  if (!ctx || !job || !AUTO_REVIEW_KINDS.has(job.kind)) return
  const cfg = getConfig()
  if (cfg.defaults?.autoReviewAfterGenerate !== true) return
  const historyIds = []
  for (const item of Array.isArray(job.items) ? job.items : []) {
    if (item && item.status === 'done' && item.historyId) historyIds.push(item.historyId)
  }
  if (!historyIds.length) return
  try {
    startReviewBatch(ctx, { historyIds, force: false })
  } catch { /* 自动评图失败不影响生成任务 */ }
}

/** 注册插件上下文：生成任务完成后按设置自动排入评图队列。 */
export function configureAutoReview(ctx) {
  activeReviewCtx = ctx || null
  if (unsubscribeFinish) {
    try { unsubscribeFinish() } catch { /* ignore */ }
    unsubscribeFinish = null
  }
  unsubscribeFinish = onJobFinished((job) => {
    autoReviewForJob(activeReviewCtx, job)
  })
}

export function resetAutoReviewForTest() {
  activeReviewCtx = null
  if (unsubscribeFinish) {
    try { unsubscribeFinish() } catch { /* ignore */ }
    unsubscribeFinish = null
  }
}

export const __test = {
  summarizeReviewJob,
  normalizeIds,
  reviewBatchSummaryText,
}
