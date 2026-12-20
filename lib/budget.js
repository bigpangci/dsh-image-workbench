/**
 * 成本估算与预算保护：
 *   - 单价来自 Provider 配置（pricePerImage / priceCurrency）或 Provider 模块静态 pricing。
 *   - 预算设置持久化到 <workbenchRoot>/budget.json。
 *   - 实际成功的生成写入 <workbenchRoot>/spend-ledger.jsonl，按会话 / 项目 / 总消费统计；
 *     历史被清理后消费记录仍保留。
 */
import { randomUUID } from 'node:crypto'
import {
  appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { getConfig, resolvePreset } from './config.js'
import { ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'

export const BUDGET_DEFAULTS = {
  currency: 'CNY',
  requestLimit: 0,
  sessionLimit: 0,
  projectLimit: 0,
  enforce: 'confirm',
}
export const BUDGET_ENFORCE = ['confirm', 'block']
const MAX_LEDGER_ROWS = 5000

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function num(v, min = 0, max = 1e9) {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100
}
function cleanCurrency(v) {
  const s = typeof v === 'string' ? v.trim().toUpperCase().slice(0, 8) : ''
  return s || BUDGET_DEFAULTS.currency
}

export function normalizeBudgetSettings(raw) {
  const src = isObj(raw) ? raw : {}
  return {
    currency: cleanCurrency(src.currency),
    requestLimit: num(src.requestLimit),
    sessionLimit: num(src.sessionLimit),
    projectLimit: num(src.projectLimit),
    enforce: BUDGET_ENFORCE.includes(src.enforce) ? src.enforce : BUDGET_DEFAULTS.enforce,
  }
}

export function budgetPath() { return path.join(workbenchRoot(), 'budget.json') }
export function spendLedgerPath() { return path.join(workbenchRoot(), 'spend-ledger.jsonl') }

let settingsCache = { sig: '', value: null }
let settingsWarning = ''
let ledgerCache = { sig: '', entries: null, rawRows: 0 }

function fileSignature(file) {
  try {
    const st = statSync(file)
    return `${file}:${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return `${file}:missing`
  }
}

function preserveCorrupt(file) {
  try {
    copyFileSync(file, `${file}.corrupt-${Date.now()}`)
  } catch { /* ignore */ }
}

export function getBudgetLoadWarning() {
  getBudgetSettings()
  return settingsWarning
}

export function getBudgetSettings() {
  const file = budgetPath()
  const sig = fileSignature(file)
  if (settingsCache.value && settingsCache.sig === sig) return { ...settingsCache.value }
  settingsWarning = ''
  if (!existsSync(file)) {
    settingsCache = { sig, value: normalizeBudgetSettings({}) }
    return { ...settingsCache.value }
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const value = normalizeBudgetSettings(parsed && isObj(parsed.settings) ? parsed.settings : parsed)
    settingsCache = { sig, value }
    return { ...value }
  } catch (e) {
    preserveCorrupt(file)
    settingsWarning = `预算配置文件无法读取或解析，已保留损坏副本：${e && e.message ? e.message : e}`
    settingsCache = { sig, value: normalizeBudgetSettings({}) }
    return { ...settingsCache.value }
  }
}

export function updateBudgetSettings(patch = {}) {
  const current = getBudgetSettings()
  const src = isObj(patch) ? patch : {}
  const next = normalizeBudgetSettings({ ...current, ...src })
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = budgetPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), settings: next }, null, 2)}\n`, 'utf8')
  renameSync(tmp, file)
  try { restrictFilePermissions(file) } catch { /* ignore */ }
  settingsCache = { sig: fileSignature(file), value: next }
  settingsWarning = ''
  return { ...next }
}

/** 读取 Provider 单价：配置优先，其次 Provider 模块静态 pricing（perImage / byResolution）。 */
function priceOf(plan) {
  const providerCfg = plan && plan.providerCfg ? plan.providerCfg : {}
  const provider = plan && plan.provider ? plan.provider : null
  const staticPricing = provider && isObj(provider.pricing) ? provider.pricing : null
  let unit = Number(providerCfg.pricePerImage)
  let currency = typeof providerCfg.priceCurrency === 'string' ? providerCfg.priceCurrency : ''
  if (!Number.isFinite(unit) || unit <= 0) {
    if (staticPricing) {
      const byResolution = isObj(staticPricing.byResolution) ? staticPricing.byResolution : {}
      const resolution = plan && plan.resolution ? plan.resolution : ''
      const candidate = byResolution[resolution] !== undefined ? byResolution[resolution] : staticPricing.perImage
      unit = Number(candidate)
      if (!currency && typeof staticPricing.currency === 'string') currency = staticPricing.currency
    }
  }
  const known = Number.isFinite(unit) && unit > 0
  return {
    known,
    unitPrice: known ? unit : 0,
    currency: cleanCurrency(currency || BUDGET_DEFAULTS.currency),
  }
}

/** 当前默认模型预设的单价配置状态，供预算界面明确区分是否启用费用保护。 */
export function pricingStatus(presetId = '') {
  try {
    const cfg = getConfig()
    const resolved = resolvePreset(cfg, typeof presetId === 'string' ? presetId : '')
    const providerCfg = resolved.providerCfg || {}
    const price = priceOf({
      providerCfg,
      provider: resolved.provider || null,
      resolution: (cfg.defaults && cfg.defaults.resolution) || '1K',
    })
    return {
      configured: price.known,
      unitPrice: price.known ? price.unitPrice : 0,
      currency: price.currency,
      presetId: resolved.presetId || '',
      presetName: resolved.presetName || '',
      model: providerCfg.model || '',
    }
  } catch {
    return {
      configured: false, unitPrice: 0, currency: BUDGET_DEFAULTS.currency,
      presetId: '', presetName: '', model: '',
    }
  }
}

/** 单张图片估算费用。 */
export function estimateImageCost(plan) {
  const price = priceOf(plan)
  return {
    known: price.known,
    amount: price.known ? Math.round(price.unitPrice * 1e6) / 1e6 : null,
    currency: price.currency,
    unitPrice: price.unitPrice,
    count: 1,
  }
}

/** 一次计划（包含 plan.count 张）估算费用。 */
export function estimatePlanCost(plan) {
  const count = Math.max(1, Math.min(8, Math.round(Number(plan && plan.count) || 1)))
  const one = estimateImageCost(plan)
  return {
    ...one,
    amount: one.known ? Math.round(one.unitPrice * count * 1e6) / 1e6 : null,
    count,
  }
}

/** 汇总多个计划（批量 / 一致性测试）。 */
export function estimatePlansCost(plans) {
  const list = Array.isArray(plans) ? plans : []
  const items = list.map((plan) => estimatePlanCost(plan))
  const count = items.reduce((sum, item) => sum + item.count, 0)
  if (items.length === 0) return { known: false, amount: null, currency: BUDGET_DEFAULTS.currency, unitPrice: 0, count: 0, items }
  const currencies = new Set(items.filter((i) => i.known).map((i) => i.currency))
  const known = items.every((i) => i.known) && currencies.size === 1
  const currency = currencies.size === 1 ? [...currencies][0] : (settingsCurrencyForEstimate(items) || BUDGET_DEFAULTS.currency)
  const amount = known ? Math.round(items.reduce((sum, i) => sum + Number(i.amount || 0), 0) * 1e6) / 1e6 : null
  return {
    known,
    amount,
    currency,
    unitPrice: items[0]?.unitPrice || 0,
    count,
    items,
    mixedCurrency: currencies.size > 1,
  }
}

function settingsCurrencyForEstimate(items) {
  const fallback = items.find((i) => i.currency)
  return fallback ? fallback.currency : ''
}

function loadLedger() {
  const file = spendLedgerPath()
  const sig = fileSignature(file)
  if (ledgerCache.entries && ledgerCache.sig === sig) return ledgerCache
  const entries = []
  let rawRows = 0
  if (existsSync(file)) {
    let lines = []
    try { lines = readFileSync(file, 'utf8').split(/\r?\n/) } catch { lines = [] }
    for (const line of lines) {
      if (!line.trim()) continue
      rawRows++
      try {
        const row = JSON.parse(line)
        if (!row || typeof row !== 'object') continue
        const amount = Number(row.amount)
        if (!Number.isFinite(amount) || amount <= 0) continue
        entries.push({
          id: typeof row.id === 'string' ? row.id : '',
          at: typeof row.at === 'string' ? row.at : '',
          amount,
          currency: cleanCurrency(row.currency),
          sessionId: typeof row.sessionId === 'string' ? row.sessionId : '',
          projectId: typeof row.projectId === 'string' ? row.projectId : '',
          historyId: typeof row.historyId === 'string' ? row.historyId : '',
          kind: typeof row.kind === 'string' ? row.kind : '',
          presetId: typeof row.presetId === 'string' ? row.presetId : '',
          presetName: typeof row.presetName === 'string' ? row.presetName : '',
          model: typeof row.model === 'string' ? row.model : '',
          count: Math.max(1, Number(row.count) || 1),
        })
      } catch { /* skip corrupt line */ }
    }
  }
  ledgerCache = { sig, entries, rawRows }
  return ledgerCache
}

function compactLedger(entries) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = spendLedgerPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const kept = entries.slice(-MAX_LEDGER_ROWS)
  writeFileSync(tmp, kept.length ? `${kept.map((e) => JSON.stringify(e)).join('\n')}\n` : '', 'utf8')
  renameSync(tmp, file)
  ledgerCache = { sig: fileSignature(file), entries: kept, rawRows: kept.length }
}

/** 生成成功后记录消费；金额未知或为 0 时跳过。 */
export function recordSpend(event = {}) {
  const amount = Number(event.amount)
  if (!Number.isFinite(amount) || amount <= 0) return null
  const row = {
    id: `sp-${randomUUID().slice(0, 12)}`,
    at: typeof event.at === 'string' && event.at ? event.at : new Date().toISOString(),
    amount: Math.round(amount * 1e6) / 1e6,
    currency: cleanCurrency(event.currency),
    sessionId: typeof event.sessionId === 'string' ? event.sessionId.slice(0, 160) : '',
    projectId: typeof event.projectId === 'string' ? event.projectId.slice(0, 80) : '',
    historyId: typeof event.historyId === 'string' ? event.historyId : '',
    kind: typeof event.kind === 'string' ? event.kind.slice(0, 40) : '',
    presetId: typeof event.presetId === 'string' ? event.presetId.slice(0, 80) : '',
    presetName: typeof event.presetName === 'string' ? event.presetName.slice(0, 120) : '',
    model: typeof event.model === 'string' ? event.model.slice(0, 160) : '',
    count: Math.max(1, Math.round(Number(event.count) || 1)),
  }
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  appendFileSync(spendLedgerPath(), `${JSON.stringify(row)}\n`, 'utf8')
  ledgerCache = { sig: fileSignature(spendLedgerPath()), entries: null, rawRows: 0 }
  const current = loadLedger()
  if (current.rawRows > MAX_LEDGER_ROWS + 500) compactLedger(current.entries)
  return row
}

/** 汇总消费；currency 不传时使用预算设置币种。 */
export function summarizeSpend({ sessionId = '', projectId = '', currency = '', recentLimit = 8 } = {}) {
  const settings = getBudgetSettings()
  const cur = cleanCurrency(currency || settings.currency)
  const sid = typeof sessionId === 'string' ? sessionId.trim() : ''
  const pid = typeof projectId === 'string' ? projectId.trim() : ''
  const entries = loadLedger().entries
  let total = 0
  let sessionSpent = 0
  let projectSpent = 0
  const recent = []
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]
    if (entry.currency !== cur) continue
    total += entry.amount
    if (sid && entry.sessionId === sid) sessionSpent += entry.amount
    if (pid && entry.projectId === pid) projectSpent += entry.amount
    if (recent.length < recentLimit && ((!sid && !pid) || (sid && entry.sessionId === sid) || (pid && entry.projectId === pid))) {
      recent.push(entry)
    }
  }
  const round = (n) => Math.round(n * 1e6) / 1e6
  return {
    currency: cur,
    total: round(total),
    sessionSpent: round(sessionSpent),
    projectSpent: round(projectSpent),
    count: entries.length,
    recent,
  }
}

/** 评估一组生成计划的预算状态（只读，不启动任务）。 */
export function evaluateBudget({ plans = [], sessionId = '', projectId = '', settings = null } = {}) {
  const cfg = settings ? normalizeBudgetSettings(settings) : getBudgetSettings()
  const estimate = estimatePlansCost(plans)
  const spend = summarizeSpend({ sessionId, projectId, currency: cfg.currency, recentLimit: 0 })
  const reasons = []
  let known = estimate.known
  if (!known) {
    if (estimate.mixedCurrency) reasons.push('本次任务包含不同币种的模型，无法统一估算')
    else reasons.push('当前模型未配置单张价格，无法估算费用')
  } else if (estimate.currency !== cfg.currency) {
    known = false
    reasons.push(`模型价格币种 ${estimate.currency} 与预算币种 ${cfg.currency} 不一致，无法按预算拦截`)
  }
  let requestExceeded = false
  let sessionExceeded = false
  let projectExceeded = false
  if (known) {
    const amount = Number(estimate.amount) || 0
    if (cfg.requestLimit > 0 && amount > cfg.requestLimit) {
      requestExceeded = true
      reasons.push(`本次预计 ${amount.toFixed(2)} ${cfg.currency}，超过单次上限 ${cfg.requestLimit.toFixed(2)}`)
    }
    if (cfg.sessionLimit > 0 && spend.sessionSpent + amount > cfg.sessionLimit) {
      sessionExceeded = true
      reasons.push(`本会话已用 ${spend.sessionSpent.toFixed(2)}，加上本次 ${(spend.sessionSpent + amount).toFixed(2)} 超过会话上限 ${cfg.sessionLimit.toFixed(2)}`)
    }
    if (cfg.projectLimit > 0 && spend.projectSpent + amount > cfg.projectLimit) {
      projectExceeded = true
      reasons.push(`本项目已用 ${spend.projectSpent.toFixed(2)}，加上本次 ${(spend.projectSpent + amount).toFixed(2)} 超过项目上限 ${cfg.projectLimit.toFixed(2)}`)
    }
  }
  const exceeded = requestExceeded || sessionExceeded || projectExceeded
  const blocked = exceeded && cfg.enforce === 'block'
  const requiresConfirmation = exceeded && !blocked
  const amount = known ? estimate.amount : null
  const status = blocked ? 'blocked' : requiresConfirmation ? 'warning' : known ? 'ok' : 'unknown'
  const message = blocked
    ? `已超过预算上限：${reasons.join('；')}`
    : requiresConfirmation
      ? `本次预计超出预算：${reasons.join('；')}`
      : known
        ? `本次预计 ${Number(estimate.amount || 0).toFixed(2)} ${estimate.currency}`
        : `未启用费用保护：${reasons[0] || '未配置价格，无法估算费用'}。请在「模型设置」核对单张价格与币种，并在「预算」设置上限`
  return {
    status,
    known,
    amount,
    currency: known ? estimate.currency : cfg.currency,
    count: estimate.count,
    unitPrice: estimate.unitPrice,
    reasons,
    message,
    blocked,
    requiresConfirmation,
    requestExceeded,
    sessionExceeded,
    projectExceeded,
    enforce: cfg.enforce,
    limits: { currency: cfg.currency, requestLimit: cfg.requestLimit, sessionLimit: cfg.sessionLimit, projectLimit: cfg.projectLimit },
    spent: { currency: cfg.currency, total: spend.total, session: spend.sessionSpent, project: spend.projectSpent },
    projected: {
      request: amount,
      session: known ? Math.round((spend.sessionSpent + amount) * 1e6) / 1e6 : null,
      project: known ? Math.round((spend.projectSpent + amount) * 1e6) / 1e6 : null,
    },
  }
}

export function budgetState({ sessionId = '', projectId = '', presetId = '' } = {}) {
  const settings = getBudgetSettings()
  return {
    ok: true,
    settings,
    pricing: pricingStatus(presetId),
    warning: getBudgetLoadWarning(),
    summary: summarizeSpend({ sessionId, projectId, currency: settings.currency, recentLimit: 10 }),
  }
}

export function __resetBudgetForTest() {
  settingsCache = { sig: '', value: null }
  settingsWarning = ''
  ledgerCache = { sig: '', entries: null, rawRows: 0 }
}

export const __test = { BUDGET_DEFAULTS, BUDGET_ENFORCE, normalizeBudgetSettings, priceOf, pricingStatus, MAX_LEDGER_ROWS }
