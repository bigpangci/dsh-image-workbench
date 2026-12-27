/**
 * 成本估算与预算保护：
 *   - 单价来自 Provider 配置（pricePerImage / priceCurrency）或 Provider 模块静态 pricing。
 *   - 预算设置持久化到 <workbenchRoot>/budget.json。
 *   - 实际成功的生成写入 <workbenchRoot>/spend-ledger.jsonl，按会话 / 项目 / 总消费统计；
 *     历史被清理后消费记录仍保留。
 *   - 入队前通过 budget-reservations.json 原子预占额度；成功结算写入消费账本并释放预占，
 *     排队取消直接释放，已发出但计费不明的项保留为待核对，重启不会重复扣记。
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
export function reservationPath() { return path.join(workbenchRoot(), 'budget-reservations.json') }

let settingsCache = { sig: '', value: null }
let settingsWarning = ''
let ledgerCache = { sig: '', entries: null, rawRows: 0 }
let reservationCache = { sig: '', items: null }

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

function round6(n) { return Math.round(Number(n) * 1e6) / 1e6 }

/** 图层拆分保守估算：最多生成 maxImages 个图层，每个图层按当前尺寸档位计价。 */
export function estimateLayerCost(plan) {
  const layer = plan && plan.layerDecomposition && typeof plan.layerDecomposition === 'object' ? plan.layerDecomposition : {}
  const maxImages = Math.max(2, Math.min(6, Math.round(Number(layer.maxImages) || 3)))
  const size = ['1K', '1.5K', '2K', 'auto'].includes(layer.size) ? layer.size : 'auto'
  const pricePlan = Object.assign({}, plan, {
    resolution: size === 'auto' ? '2K' : size,
    aspect: plan && plan.aspect ? plan.aspect : '3:4',
  })
  const info = pricingInfoOf(pricePlan)
  const outputAmount = info.known ? round6(info.outputUnit * maxImages) : null
  const inputAmount = info.known ? round6(info.inputUnit * Math.max(0, 1 - (info.inputFreePerRequest || 0))) : null
  const amount = info.known ? round6(outputAmount + inputAmount) : null
  return {
    known: info.known,
    amount,
    currency: info.currency,
    unitPrice: info.known ? info.outputUnit : 0,
    count: maxImages,
    mode: info.mode,
    requests: 1,
    inputImages: 1,
    inputUnitPrice: info.known ? info.inputUnit : 0,
    inputAmount,
    outputUnitPrice: info.known ? info.outputUnit : 0,
    outputAmount,
    layerDecomposition: { maxImages, size },
  }
}

/** 图层拆分结果的实际成本：按返回图层的宽高逐张取价，再加 1 张输入图。 */
export function estimateLayerResultCost(plan, layers = []) {
  const list = Array.isArray(layers) ? layers : []
  const providerCfg = plan && plan.providerCfg ? plan.providerCfg : {}
  const provider = plan && plan.provider ? plan.provider : null
  const model = typeof providerCfg.model === 'string' ? providerCfg.model : ''
  const modelProfile = typeof providerCfg.modelProfile === 'string' ? providerCfg.modelProfile : ''
  const pricing = provider && typeof provider.pricingFor === 'function'
    ? provider.pricingFor(model, modelProfile)
    : (provider && isObj(provider.pricing) ? provider.pricing : null)
  const info = pricingInfoOf(plan)
  if (!pricing || !provider || typeof provider.priceForOutput !== 'function') {
    return { ...estimateLayerCost(plan), known: false, amount: null }
  }
  let outputAmount = 0
  let known = true
  for (const layer of list) {
    const price = Number(provider.priceForOutput({
      model,
      modelProfile,
      width: layer && layer.width,
      height: layer && layer.height,
      resolution: plan && plan.resolution ? plan.resolution : '2K',
      aspect: plan && plan.aspect ? plan.aspect : '3:4',
    }))
    if (!Number.isFinite(price) || price <= 0) { known = false; break }
    outputAmount += price
  }
  const inputAmount = known ? info.inputUnit * Math.max(0, 1 - (info.inputFreePerRequest || 0)) : null
  const amount = known ? round6(outputAmount + inputAmount) : null
  return {
    known,
    amount,
    currency: info.currency,
    unitPrice: list.length ? round6(outputAmount / list.length) : info.outputUnit,
    count: list.length,
    mode: info.mode,
    requests: 1,
    inputImages: 1,
    inputUnitPrice: info.known ? info.inputUnit : 0,
    inputAmount: known ? round6(inputAmount) : null,
    outputUnitPrice: list.length ? round6(outputAmount / list.length) : info.outputUnit,
    outputAmount: known ? round6(outputAmount) : null,
    layerDecomposition: { count: list.length },
  }
}

function refsCountOf(plan) {
  if (Array.isArray(plan?.providerRefs)) return plan.providerRefs.length
  if (Array.isArray(plan?.refs)) return plan.refs.length
  return 0
}

/**
 * 读取单价口径：
 *   - pricePerImage > 0：人工总价覆盖（旧语义），不叠加输入图费用；
 *   - 否则使用 Provider 静态 pricing：优先像素档位，其次旧的 byResolution / perImage；
 *   - 输入图费用只在声明了 inputPerImage 时叠加。
 */
function pricingInfoOf(plan, opts = {}) {
  const providerCfg = plan && plan.providerCfg ? plan.providerCfg : {}
  const provider = plan && plan.provider ? plan.provider : null
  let currency = typeof providerCfg.priceCurrency === 'string' ? providerCfg.priceCurrency : ''
  const manual = Number(providerCfg.pricePerImage)
  if (Number.isFinite(manual) && manual > 0) {
    return {
      known: true,
      mode: 'manual',
      outputUnit: manual,
      inputUnit: 0,
      inputFreePerRequest: 0,
      currency: cleanCurrency(currency || BUDGET_DEFAULTS.currency),
    }
  }

  const model = typeof providerCfg.model === 'string' ? providerCfg.model : ''
  const modelProfile = typeof providerCfg.modelProfile === 'string' ? providerCfg.modelProfile : ''
  const staticPricing = provider && typeof provider.pricingFor === 'function'
    ? provider.pricingFor(model, modelProfile)
    : (provider && isObj(provider.pricing) ? provider.pricing : null)
  let outputUnit = null
  let inputUnit = 0
  let inputFreePerRequest = 0
  if (staticPricing) {
    if (typeof provider.priceForOutput === 'function') {
      outputUnit = Number(provider.priceForOutput({
        model,
        modelProfile,
        resolution: plan && plan.resolution ? plan.resolution : '',
        aspect: plan && plan.aspect ? plan.aspect : '',
        width: opts.width,
        height: opts.height,
      }))
    }
    if (!(Number.isFinite(outputUnit) && outputUnit > 0)) {
      const byResolution = isObj(staticPricing.byResolution) ? staticPricing.byResolution : {}
      const resolution = plan && plan.resolution ? plan.resolution : ''
      const candidate = resolution && byResolution[resolution] !== undefined ? byResolution[resolution] : staticPricing.perImage
      outputUnit = Number(candidate)
    }
    inputUnit = Number(staticPricing.inputPerImage)
    if (!Number.isFinite(inputUnit) || inputUnit < 0) inputUnit = 0
    inputFreePerRequest = Math.max(0, Math.floor(Number(staticPricing.inputFreePerRequest) || 0))
    if (!currency && typeof staticPricing.currency === 'string') currency = staticPricing.currency
  }
  const known = Number.isFinite(outputUnit) && outputUnit > 0
  return {
    known,
    mode: known ? 'provider' : 'unknown',
    outputUnit: known ? outputUnit : 0,
    inputUnit: known ? inputUnit : 0,
    inputFreePerRequest: known ? inputFreePerRequest : 0,
    currency: cleanCurrency(currency || BUDGET_DEFAULTS.currency),
  }
}

function priceOf(plan, opts = {}) {
  const info = pricingInfoOf(plan, opts)
  return {
    known: info.known,
    unitPrice: info.outputUnit,
    currency: info.currency,
    mode: info.mode,
    inputUnitPrice: info.inputUnit,
  }
}

function pricingSummaryOf(provider, model = '', modelProfile = '') {
  const p = provider && typeof provider.pricingFor === 'function'
    ? provider.pricingFor(model, modelProfile)
    : (provider && isObj(provider.pricing) ? provider.pricing : null)
  if (!p) return null
  return {
    currency: cleanCurrency(p.currency),
    inputPerImage: Number.isFinite(Number(p.inputPerImage)) ? Number(p.inputPerImage) : 0,
    inputFreePerRequest: Math.max(0, Math.floor(Number(p.inputFreePerRequest) || 0)),
    outputByPixels: Array.isArray(p.outputByPixels)
      ? p.outputByPixels.filter((row) => row && Number(row.maxPixels) > 0 && Number(row.price) > 0)
        .map((row) => ({ maxPixels: Number(row.maxPixels), price: Number(row.price) }))
      : null,
    perImage: Number(p.perImage) > 0 ? Number(p.perImage) : null,
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : '',
    source: typeof p.source === 'string' ? p.source : '',
  }
}

/** 当前默认模型预设的单价配置状态，供预算界面明确区分是否启用费用保护。 */
export function pricingStatus(presetId = '') {
  try {
    const cfg = getConfig()
    const resolved = resolvePreset(cfg, typeof presetId === 'string' ? presetId : '')
    const providerCfg = resolved.providerCfg || {}
    const defaults = cfg.defaults || {}
    const cost = estimateImageCost({
      providerCfg,
      provider: resolved.provider || null,
      resolution: defaults.resolution || '1.5K',
      aspect: defaults.aspect || '3:4',
      providerRefs: [],
      refs: [],
    })
    return {
      configured: cost.known,
      unitPrice: cost.unitPrice,
      currency: cost.currency,
      mode: cost.mode,
      inputUnitPrice: cost.inputUnitPrice,
      pricing: pricingSummaryOf(resolved.provider, providerCfg.model || '', providerCfg.modelProfile || ''),
      presetId: resolved.presetId || '',
      presetName: resolved.presetName || '',
      model: providerCfg.model || '',
    }
  } catch {
    return {
      configured: false, unitPrice: 0, currency: BUDGET_DEFAULTS.currency,
      mode: 'unknown', inputUnitPrice: 0, pricing: null,
      presetId: '', presetName: '', model: '',
    }
  }
}

/** 单张图片估算费用；opts 可传实际宽高 / 实际输入图数用于结果回写。 */
export function estimateImageCost(plan, opts = {}) {
  const info = pricingInfoOf(plan, opts)
  const overrideInputs = Number(opts.inputImages)
  const inputImages = Number.isFinite(overrideInputs) && overrideInputs >= 0
    ? Math.round(overrideInputs)
    : refsCountOf(plan)
  const outputAmount = info.known ? round6(info.outputUnit) : null
  const inputAmount = info.known ? round6(info.inputUnit * Math.max(0, inputImages - (info.inputFreePerRequest || 0))) : null
  const amount = info.known ? round6(outputAmount + inputAmount) : null
  return {
    known: info.known,
    amount,
    currency: info.currency,
    unitPrice: info.known ? info.outputUnit : 0,
    count: 1,
    mode: info.mode,
    requests: 1,
    inputImages,
    inputFreePerRequest: info.known ? (info.inputFreePerRequest || 0) : 0,
    inputUnitPrice: info.known ? info.inputUnit : 0,
    inputAmount,
    outputUnitPrice: info.known ? info.outputUnit : 0,
    outputAmount,
  }
}

/** 一次计划（包含 plan.count 张）估算费用：每个请求重复携带参考图，按请求数计输入图费。 */
export function estimatePlanCost(plan) {
  if (plan && plan.layerDecomposition && typeof plan.layerDecomposition === 'object') {
    return estimateLayerCost(plan)
  }
  const count = Math.max(1, Math.min(8, Math.round(Number(plan && plan.count) || 1)))
  const maxPerRequest = Math.max(1, Math.round(Number(plan?.provider?.capabilities?.maxImagesPerRequest) || 1))
  const requests = Math.max(1, Math.ceil(count / maxPerRequest))
  const one = estimateImageCost(plan)
  const outputAmount = one.known ? round6(one.outputUnitPrice * count) : null
  const inputAmount = one.known ? round6(one.inputUnitPrice * Math.max(0, one.inputImages - (one.inputFreePerRequest || 0)) * requests) : null
  const amount = one.known ? round6(outputAmount + inputAmount) : null
  return {
    ...one,
    amount,
    count,
    requests,
    inputAmount,
    outputAmount,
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
          reservationId: typeof row.reservationId === 'string' ? row.reservationId : '',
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

function reservationRow(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id : ''
  if (!id) return null
  const status = ['held', 'sent', 'pending'].includes(raw.status) ? raw.status : 'held'
  const amount = Number(raw.amount)
  return {
    id,
    jobId: typeof raw.jobId === 'string' ? raw.jobId : '',
    index: Math.max(0, Number(raw.index) || 0),
    amount: Number.isFinite(amount) && amount > 0 ? Math.round(amount * 1e6) / 1e6 : 0,
    currency: cleanCurrency(raw.currency),
    known: raw.known === true,
    status,
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId.slice(0, 160) : '',
    projectId: typeof raw.projectId === 'string' ? raw.projectId.slice(0, 80) : '',
    historyId: typeof raw.historyId === 'string' ? raw.historyId : '',
    kind: typeof raw.kind === 'string' ? raw.kind.slice(0, 40) : '',
    presetId: typeof raw.presetId === 'string' ? raw.presetId.slice(0, 80) : '',
    presetName: typeof raw.presetName === 'string' ? raw.presetName.slice(0, 120) : '',
    model: typeof raw.model === 'string' ? raw.model.slice(0, 160) : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  }
}

function loadReservations() {
  const file = reservationPath()
  const sig = fileSignature(file)
  if (reservationCache.items && reservationCache.sig === sig) return reservationCache.items
  let items = []
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : [])
      items = list.map(reservationRow).filter(Boolean)
    } catch {
      preserveCorrupt(file)
      items = []
    }
  }
  // 账本里已有同一 reservationId 的消费行，说明结算已完成，避免重启后重复扣记。
  const settled = new Set(loadLedger().entries.map((entry) => entry.reservationId).filter(Boolean))
  if (settled.size) items = items.filter((item) => !settled.has(item.id))
  reservationCache = { sig, items }
  return items
}

function persistReservations(items) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = reservationPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const kept = items.slice(-2000)
  writeFileSync(tmp, `${JSON.stringify({ version: 1, items: kept }, null, 2)}\n`, 'utf8')
  renameSync(tmp, file)
  try { restrictFilePermissions(file) } catch { /* ignore */ }
  reservationCache = { sig: fileSignature(file), items: kept }
  return kept
}

function budgetFailure(budget) {
  const message = budget.blocked
    ? (budget.message || '已超过预算上限，已阻止提交')
    : `${budget.message || '本次预计超出预算'}；需要明确确认超出预算后才可提交`
  return Object.assign(new Error(message), { status: 409, budget })
}

/** 入队前原子校验并预占预算；返回与任务子项一一对应的预占 id。 */
export function reserveBudget({ plans = [], jobId = '', sessionId = '', projectId = '', budgetOverride = false } = {}) {
  const list = Array.isArray(plans) ? plans.filter(Boolean) : []
  if (!list.length) return { ids: [], budget: null }
  const project = projectId || list.map((plan) => plan.projectId).find(Boolean) || ''
  const budget = evaluateBudget({ plans: list, sessionId, projectId: project })
  if (budget.blocked || (budget.requiresConfirmation && budgetOverride !== true)) throw budgetFailure(budget)
  const at = new Date().toISOString()
  const existing = loadReservations().slice()
  const ids = []
  let index = 0
  for (const plan of list) {
    const one = estimateImageCost(plan)
    const count = Math.max(1, Math.min(8, Math.round(Number(plan.count) || 1)))
    for (let i = 0; i < count; i++) {
      const id = `${jobId || `res-${randomUUID().slice(0, 12)}`}:${index}`
      existing.push({
        id,
        jobId: jobId || '',
        index,
        amount: one.known ? one.amount : 0,
        currency: one.currency,
        known: one.known,
        status: 'held',
        sessionId: typeof sessionId === 'string' ? sessionId.slice(0, 160) : '',
        projectId: typeof (plan.projectId || project) === 'string' ? String(plan.projectId || project).slice(0, 80) : '',
        historyId: '',
        kind: '',
        presetId: typeof plan.presetId === 'string' ? plan.presetId.slice(0, 80) : '',
        presetName: typeof plan.presetName === 'string' ? plan.presetName.slice(0, 120) : '',
        model: typeof plan.providerCfg?.model === 'string' ? plan.providerCfg.model.slice(0, 160) : '',
        createdAt: at,
        updatedAt: at,
      })
      ids.push(id)
      index++
    }
  }
  persistReservations(existing)
  return { ids, budget }
}

function updateReservation(id, patch, { remove = false } = {}) {
  if (!id) return null
  const items = loadReservations()
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) return null
  const current = items[index]
  if (remove) {
    const next = items.slice()
    next.splice(index, 1)
    persistReservations(next)
    return current
  }
  const updated = { ...current, ...patch, updatedAt: new Date().toISOString() }
  const next = items.slice()
  next[index] = updated
  persistReservations(next)
  return updated
}

/** Provider 请求已发出：后续失败无法确认是否计费。 */
export function markReservationSent(id, { historyId = '', kind = '' } = {}) {
  const current = loadReservations().find((item) => item.id === id)
  if (!current) return null
  if (current.status !== 'held') return current
  return updateReservation(id, {
    status: 'sent',
    ...(historyId ? { historyId } : {}),
    ...(kind ? { kind: String(kind).slice(0, 40) } : {}),
  })
}

/** 成功后结算：写消费账本并释放预占；同一 reservationId 只记一次。 */
export function settleReservation(id, { historyId = '', cost } = {}) {
  const current = loadReservations().find((item) => item.id === id)
  if (!current) return null
  const charge = cost?.known && Number.isFinite(cost.amount) && cost.amount >= 0 ? cost : current
  let row = null
  if (charge.known && charge.amount > 0) {
    row = recordSpend({
      amount: charge.amount,
      currency: charge.currency,
      sessionId: current.sessionId,
      projectId: current.projectId,
      historyId: historyId || current.historyId,
      reservationId: current.id,
      kind: current.kind || 'generate',
      presetId: current.presetId,
      presetName: current.presetName,
      model: current.model,
      count: 1,
    })
  }
  updateReservation(id, {}, { remove: true })
  return row
}

/** 重新下载成功后，按历史编号核销原请求的待核对预占，兼容旧历史。 */
export function settleDownloadSpend(event) {
  const pending = loadReservations().find((item) => item.historyId === event.historyId && item.status === 'pending')
  if (pending) return settleReservation(pending.id)
  return recordSpend(event)
}

/**
 * 失败/取消时处理预占：未发出直接释放；已发出且计费不明转为待核对；
 * 明确未计费（如 4xx 参数拒绝）释放。
 */
export function failReservation(id, { historyId = '', release = false } = {}) {
  const current = loadReservations().find((item) => item.id === id)
  if (!current) return null
  if (current.status === 'pending' && !release) return current
  const paidUnknown = !release && current.status === 'sent'
  if (!paidUnknown) return updateReservation(id, {}, { remove: true })
  return updateReservation(id, { status: 'pending', ...(historyId ? { historyId } : {}) })
}

export function releaseReservation(id) {
  return updateReservation(id, {}, { remove: true })
}

/** 启动恢复：已结算的预占剔除，未发出的释放，已发出的转待核对，避免重复扣记。 */
export function recoverInterruptedReservations() {
  reservationCache = { sig: '', items: null }
  const items = loadReservations()
  const next = []
  let changed = false
  for (const item of items) {
    if (item.status === 'held') { changed = true; continue }
    if (item.status === 'sent') {
      next.push({ ...item, status: 'pending', updatedAt: new Date().toISOString() })
      changed = true
      continue
    }
    next.push(item)
  }
  if (changed || existsSync(reservationPath())) {
    try { persistReservations(next) } catch { /* 恢复失败不阻塞插件加载 */ }
  }
  return { pending: next.filter((item) => item.status === 'pending').length, released: items.length - next.length }
}

/** 生成成功后记录消费；金额未知或为 0 时跳过；同一 reservationId 不重复入账。 */
export function recordSpend(event = {}) {
  const reservationId = typeof event.reservationId === 'string' ? event.reservationId : ''
  if (reservationId) {
    const existing = loadLedger().entries.find((entry) => entry.reservationId === reservationId)
    if (existing) return existing
  }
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
    reservationId,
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
  const active = loadReservations().filter((item) => item.currency === cur)
  let reservedTotal = 0
  let reservedSession = 0
  let reservedProject = 0
  let pendingCount = 0
  let pendingAmount = 0
  for (const item of active) {
    const amount = item.known ? item.amount : 0
    reservedTotal += amount
    if (sid && item.sessionId === sid) reservedSession += amount
    if (pid && item.projectId === pid) reservedProject += amount
    const inScope = (!sid && !pid) || (sid && item.sessionId === sid) || (pid && item.projectId === pid)
    if (item.status === 'pending' && inScope) { pendingCount++; pendingAmount += amount }
  }
  total += reservedTotal
  sessionSpent += reservedSession
  projectSpent += reservedProject
  const round = (n) => Math.round(n * 1e6) / 1e6
  return {
    currency: cur,
    total: round(total),
    sessionSpent: round(sessionSpent),
    projectSpent: round(projectSpent),
    count: entries.length,
    recent,
    reserved: {
      currency: cur,
      total: round(reservedTotal),
      session: round(reservedSession),
      project: round(reservedProject),
    },
    pendingReview: {
      count: pendingCount,
      amount: round(pendingAmount),
      currency: cur,
    },
  }
}

/** 评估一组生成计划的预算状态（只读，不启动任务）。 */
export function evaluateBudget({ plans = [], sessionId = '', projectId = '', settings = null } = {}) {
  const cfg = settings ? normalizeBudgetSettings(settings) : getBudgetSettings()
  const estimate = estimatePlansCost(plans)
  const spend = summarizeSpend({ sessionId, projectId, currency: cfg.currency, recentLimit: 0 })
  const estimateItems = Array.isArray(estimate.items) ? estimate.items : []
  const firstItem = estimateItems[0] || {}
  const sumItem = (key) => round6(estimateItems.reduce((sum, item) => sum + (Number(item && item[key]) || 0), 0))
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
    mode: estimate.mode || firstItem.mode || 'unknown',
    requests: estimate.requests || sumItem('requests') || estimate.count,
    inputImages: estimate.inputImages || Number(firstItem.inputImages) || 0,
    inputUnitPrice: estimate.inputUnitPrice || Number(firstItem.inputUnitPrice) || 0,
    inputAmount: known ? sumItem('inputAmount') : null,
    outputUnitPrice: estimate.outputUnitPrice || Number(firstItem.outputUnitPrice) || 0,
    outputAmount: known ? sumItem('outputAmount') : null,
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
    reserved: spend.reserved,
    pendingReview: spend.pendingReview,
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
  reservationCache = { sig: '', items: null }
}

export const __test = {
  BUDGET_DEFAULTS, BUDGET_ENFORCE, normalizeBudgetSettings, priceOf, pricingStatus, pricingSummaryOf, MAX_LEDGER_ROWS,
  loadReservations, budgetFailure,
}

