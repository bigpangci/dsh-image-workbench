/**
 * 模型用量统计：
 *   - 每次成功生成写入 <workbenchRoot>/usage-ledger.jsonl（一行一张图），不依赖是否配置价格。
 *   - summarizeUsage() 合并 ledger 与 history 中 status=done 的记录（按 historyId 去重），
 *     历史记录被清理后用量仍保留，旧历史也能直接汇总。
 *   - 读取按文件签名缓存；日期分桶使用本机时区。
 */
import { randomUUID } from 'node:crypto'
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { exportHistoryRecords } from './history.js'
import { ensureDirs, storageInfo, workbenchRoot } from './paths.js'
import { listProviders } from './providers/registry.js'

export const USAGE_DEFAULT_DAYS = 30
export const USAGE_MAX_DAYS = 3650
const MAX_LEDGER_ROWS = 20000
const COMPACT_SLACK = 500
const MAX_RECENT = 40

let ledgerCache = { sig: '', rows: null, rawRows: 0 }

export function usageLedgerPath() { return path.join(workbenchRoot(), 'usage-ledger.jsonl') }

function text(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function validIso(v) {
  if (typeof v !== 'string' || !v.trim()) return ''
  const ms = Date.parse(v)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : ''
}

function countOf(v) {
  const n = Math.round(Number(v) || 1)
  return Math.max(1, Math.min(8, n))
}

function intOrUndef(v) {
  if (v === undefined || v === null || v === '') return undefined
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? n : undefined
}

function strOrUndef(v, max = 120) {
  const s = text(v, max)
  return s ? s : undefined
}

function optionalRowFields(row) {
  const out = {}
  for (const key of ['inputImages', 'generatedImages', 'outputTokens', 'width', 'height', 'ms', 'costActual']) {
    const n = intOrUndef(row && row[key])
    if (n !== undefined) out[key] = n
  }
  for (const key of ['requestId', 'responseFormat', 'costCurrency']) {
    const s = strOrUndef(row && row[key], key === 'requestId' ? 160 : 80)
    if (s !== undefined) out[key] = s
  }
  return out
}

function fileSignature(file) {
  try {
    const st = statSync(file)
    return `${file}:${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return `${file}:missing`
  }
}

function normalizeRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null
  const at = validIso(row.at)
  if (!at) return null
  return {
    id: text(row.id, 80),
    at,
    historyId: text(row.historyId, 120),
    model: text(row.model, 160),
    provider: text(row.provider, 80),
    presetId: text(row.presetId, 80),
    presetName: text(row.presetName, 120),
    kind: text(row.kind, 40) || 'generate',
    label: text(row.label, 80),
    projectId: text(row.projectId, 80),
    sessionId: text(row.sessionId, 160),
    count: countOf(row.count),
    ...(typeof row.costKnown === 'boolean' ? { costKnown: row.costKnown } : {}),
    cost: Number.isFinite(Number(row.cost)) ? Number(row.cost) : null,
    ...optionalRowFields(row),
  }
}

function loadLedger() {
  const file = usageLedgerPath()
  const sig = fileSignature(file)
  if (ledgerCache.rows && ledgerCache.sig === sig) return ledgerCache
  const rows = []
  let rawRows = 0
  if (existsSync(file)) {
    let lines = []
    try { lines = readFileSync(file, 'utf8').split(/\r?\n/) } catch { lines = [] }
    for (const line of lines) {
      if (!line.trim()) continue
      rawRows++
      try {
        const row = normalizeRow(JSON.parse(line))
        if (row) rows.push(row)
      } catch { /* 忽略损坏行 */ }
    }
  }
  ledgerCache = { sig, rows, rawRows }
  return ledgerCache
}

function compactLedger(rows) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = usageLedgerPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const kept = rows.slice(-MAX_LEDGER_ROWS)
  writeFileSync(tmp, kept.length ? `${kept.map((row) => JSON.stringify(row)).join('\n')}\n` : '', 'utf8')
  renameSync(tmp, file)
  ledgerCache = { sig: fileSignature(file), rows: kept, rawRows: kept.length }
}

function isTextAssistKind(kind) {
  return kind === 'text-assist'
}

/** 生成成功后记录一次用量；与价格无关，调用方负责 best-effort 捕获异常。 */
export function recordUsage(event = {}) {
  const kind = text(event.kind, 40) || 'generate'
  // 单元测试里未设置临时根目录的模型 mock 不应污染真实 DSH 用量账本。
  if (isTextAssistKind(kind) && process.env.NODE_TEST_CONTEXT && storageInfo().source === 'default') return null
  const row = {
    id: `us-${randomUUID().slice(0, 12)}`,
    at: validIso(event.at) || new Date().toISOString(),
    historyId: text(event.historyId, 120),
    model: text(event.model, 160),
    provider: text(event.provider, 80),
    presetId: text(event.presetId, 80),
    presetName: text(event.presetName, 120),
    kind,
    label: text(event.label, 80),
    projectId: text(event.projectId, 80),
    sessionId: text(event.sessionId, 160),
    count: countOf(event.count),
    ...(typeof event.costKnown === 'boolean' ? { costKnown: event.costKnown } : {}),
    cost: Number.isFinite(Number(event.cost)) ? Number(event.cost) : null,
    ...optionalRowFields(event),
  }
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  appendFileSync(usageLedgerPath(), `${JSON.stringify(row)}\n`, 'utf8')
  ledgerCache = { sig: '', rows: null, rawRows: 0 }
  const current = loadLedger()
  if (current.rawRows > MAX_LEDGER_ROWS + COMPACT_SLACK) compactLedger(current.rows)
  return row
}

function historyUsageRows() {
  let records = []
  try { records = exportHistoryRecords() } catch { records = [] }
  const out = []
  for (const record of records) {
    if (!record || record.status !== 'done') continue
    const at = validIso(record.createdAt) || validIso(record.updatedAt)
    if (!at) continue
    const files = Array.isArray(record.files) ? record.files.filter(Boolean).length : 0
    const usage = record.meta && record.meta.usage && typeof record.meta.usage === 'object' ? record.meta.usage : {}
    out.push({
      id: '',
      at,
      historyId: text(record.id, 120),
      model: text(record.model, 160),
      provider: text(record.provider, 80),
      presetId: text(record.presetId, 80),
      presetName: text(record.presetName, 120),
      kind: text(record.kind, 40) || 'generate',
      projectId: text(record.projectId, 80),
      sessionId: text(record.sessionId, 160),
      count: countOf(files || 1),
      ...(typeof record.costKnown === 'boolean' ? { costKnown: record.costKnown } : {}),
      cost: Number.isFinite(Number(record.cost)) ? Number(record.cost) : null,
      ...optionalRowFields({
        inputImages: usage.input_images,
        generatedImages: usage.generated_images,
        outputTokens: usage.output_tokens,
        width: record.width,
        height: record.height,
        requestId: record.meta && record.meta.requestId,
        responseFormat: record.responseFormat || (record.meta && record.meta.responseFormat),
        costCurrency: record.costCurrency,
        ms: record.ms,
      }),
      prompt: typeof record.prompt === 'string' ? record.prompt.slice(0, 120) : '',
    })
  }
  return out
}

function collectEntries() {
  const byHistory = new Map()
  const extras = []
  for (const row of loadLedger().rows) {
    const entry = { ...row, prompt: '' }
    if (row.historyId) byHistory.set(row.historyId, entry)
    else extras.push(entry)
  }
  for (const row of historyUsageRows()) {
    const existing = row.historyId ? byHistory.get(row.historyId) : null
    if (existing) {
      if (!existing.model && row.model) existing.model = row.model
      if (!existing.provider && row.provider) existing.provider = row.provider
      if (!existing.presetName && row.presetName) existing.presetName = row.presetName
      if (!existing.projectId && row.projectId) existing.projectId = row.projectId
      if (!existing.sessionId && row.sessionId) existing.sessionId = row.sessionId
      if (existing.costKnown === undefined && row.costKnown !== undefined) existing.costKnown = row.costKnown
      if (existing.cost === null && row.cost !== null) existing.cost = row.cost
      for (const key of ['inputImages', 'generatedImages', 'outputTokens', 'width', 'height', 'ms', 'costActual', 'requestId', 'responseFormat', 'costCurrency']) {
        if (existing[key] === undefined && row[key] !== undefined) existing[key] = row[key]
      }
      if (row.prompt) existing.prompt = row.prompt
      continue
    }
    if (row.historyId) byHistory.set(row.historyId, row)
    else extras.push(row)
  }
  return [...byHistory.values(), ...extras]
}

function providerLabelMap() {
  const map = new Map()
  try {
    for (const provider of listProviders()) map.set(provider.id, provider.label || provider.id)
  } catch { /* ignore */ }
  return map
}

function normalizeDays(raw) {
  if (raw === 0 || raw === '0') return 0
  const n = Number(raw)
  if (!Number.isFinite(n)) return USAGE_DEFAULT_DAYS
  const rounded = Math.round(n)
  if (rounded <= 0) return 0
  return Math.min(USAGE_MAX_DAYS, rounded)
}

function pad2(n) { return String(n).padStart(2, '0') }
function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()) }
function addDays(date, n) { return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n) }
function dayKey(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` }
function monthKey(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}` }

function buildBuckets({ bucketKind, rangeDays, nowDate, cutoff, counts }) {
  const items = []
  const seen = new Set()
  if (bucketKind === 'day') {
    const start = addDays(nowDate, -(rangeDays - 1))
    for (let i = 0; i < rangeDays; i++) {
      const d = addDays(start, i)
      const key = dayKey(d)
      seen.add(key)
      items.push({ key, label: `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, count: counts.get(key) || 0 })
    }
    for (const [key, count] of counts) {
      if (seen.has(key)) continue
      items.push({ key, label: key.slice(5), count })
    }
    items.sort((a, b) => a.key.localeCompare(b.key))
    return items
  }
  let startMonth = ''
  let endMonth = ''
  if (rangeDays > 0) {
    startMonth = monthKey(cutoff)
    endMonth = monthKey(nowDate)
  } else {
    const keys = [...counts.keys()].sort()
    if (keys.length) {
      startMonth = keys[0]
      endMonth = keys[keys.length - 1]
    }
  }
  if (startMonth && endMonth) {
    const [sy, sm] = startMonth.split('-').map(Number)
    const [ey, em] = endMonth.split('-').map(Number)
    let y = sy
    let m = sm
    while (y < ey || (y === ey && m <= em)) {
      const key = `${y}-${pad2(m)}`
      seen.add(key)
      items.push({ key, label: key, count: counts.get(key) || 0 })
      m++
      if (m > 12) { m = 1; y++ }
    }
  }
  for (const [key, count] of counts) {
    if (seen.has(key)) continue
    items.push({ key, label: key, count })
  }
  items.sort((a, b) => a.key.localeCompare(b.key))
  return items
}

/** 汇总模型用量：按区间过滤，返回按模型聚合、按天/月分布与最近记录。 */
/** 统计指定会话 / 项目下未定价的成功生成调用；未定价调用不写入消费金额账本。 */
export function summarizeUnpricedUsage({ sessionId = '', projectId = '' } = {}) {
  const sid = typeof sessionId === 'string' ? sessionId.trim() : ''
  const pid = typeof projectId === 'string' ? projectId.trim() : ''
  const hit = collectEntries().filter((entry) => {
    if (entry.costKnown !== false) return false
    if (!sid && !pid) return true
    return (sid && entry.sessionId === sid) || (pid && entry.projectId === pid)
  })
  return {
    count: hit.length,
    images: hit.reduce((sum, entry) => sum + countOf(entry.count), 0),
  }
}

export function summarizeUsage({ days = USAGE_DEFAULT_DAYS, now = new Date() } = {}) {
  const rangeDays = normalizeDays(days)
  const nowDate = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date()
  const todayKey = dayKey(nowDate)
  const cutoff = rangeDays > 0 ? startOfDay(addDays(nowDate, -(rangeDays - 1))) : null
  const cutoffMs = cutoff ? cutoff.getTime() : -Infinity
  const entries = []
  const textEntries = []
  for (const row of collectEntries()) {
    const ts = Date.parse(row.at)
    if (!Number.isFinite(ts)) continue
    if (cutoff && ts < cutoffMs) continue
    if (isTextAssistKind(row.kind)) textEntries.push({ ...row, ts })
    else entries.push({ ...row, ts })
  }
  entries.sort((a, b) => a.ts - b.ts)
  textEntries.sort((a, b) => a.ts - b.ts)

  const providerLabels = providerLabelMap()
  const modelsMap = new Map()
  const counts = new Map()
  let totalImages = 0
  let todayImages = 0
  let todayTextCalls = 0
  let totalInputImages = 0
  let totalOutputTokens = 0
  let totalCost = 0
  const costCurrencies = new Set()
  const textModelsMap = new Map()
  for (const entry of entries) {
    const count = countOf(entry.count)
    totalImages += count
    const atDate = new Date(entry.ts)
    if (dayKey(atDate) === todayKey) todayImages += count
    const key = entry.model || '未知模型'
    let item = modelsMap.get(key)
    if (!item) {
      item = {
        model: key,
        provider: entry.provider || '',
        providerLabel: providerLabels.get(entry.provider || '') || entry.provider || '',
        images: 0,
        records: 0,
        inputImages: 0,
        outputTokens: 0,
        cost: 0,
        costCurrency: '',
        firstAt: entry.at,
        lastAt: entry.at,
      }
      modelsMap.set(key, item)
    }
    if (!item.provider && entry.provider) {
      item.provider = entry.provider
      item.providerLabel = providerLabels.get(entry.provider) || entry.provider
    }
    item.images += count
    item.records += 1
    const inputImages = intOrUndef(entry.inputImages)
    if (inputImages !== undefined) {
      item.inputImages += inputImages
      totalInputImages += inputImages
    }
    const outputTokens = intOrUndef(entry.outputTokens)
    if (outputTokens !== undefined) {
      item.outputTokens += outputTokens
      totalOutputTokens += outputTokens
    }
    const cost = Number(entry.cost)
    if (Number.isFinite(cost) && cost > 0) {
      item.cost += cost
      totalCost += cost
      if (entry.costCurrency) {
        item.costCurrency = entry.costCurrency
        costCurrencies.add(entry.costCurrency)
      }
    }
    if (entry.at < item.firstAt) item.firstAt = entry.at
    if (entry.at > item.lastAt) item.lastAt = entry.at
  }

  const bucketKind = rangeDays > 0 && rangeDays <= 90 ? 'day' : 'month'
  for (const entry of entries) {
    const d = new Date(entry.ts)
    const key = bucketKind === 'day' ? dayKey(d) : monthKey(d)
    counts.set(key, (counts.get(key) || 0) + countOf(entry.count))
  }
  const items = buildBuckets({ bucketKind, rangeDays, nowDate, cutoff, counts })
  const models = [...modelsMap.values()].map((item) => ({
    ...item,
    percent: totalImages > 0 ? Math.round((item.images / totalImages) * 1000) / 10 : 0,
  })).sort((a, b) => b.images - a.images || String(b.lastAt).localeCompare(String(a.lastAt)))

  const recent = entries.slice(-MAX_RECENT).reverse().map((entry) => ({
    id: entry.id || entry.historyId || '',
    historyId: entry.historyId || '',
    at: entry.at,
    model: entry.model || '未知模型',
    provider: entry.provider || '',
    providerLabel: providerLabels.get(entry.provider || '') || entry.provider || '',
    presetName: entry.presetName || '',
    kind: entry.kind || 'generate',
    count: countOf(entry.count),
    projectId: entry.projectId || '',
    prompt: entry.prompt || '',
    inputImages: intOrUndef(entry.inputImages) || 0,
    outputTokens: intOrUndef(entry.outputTokens) || 0,
    width: intOrUndef(entry.width) || 0,
    height: intOrUndef(entry.height) || 0,
    responseFormat: entry.responseFormat || '',
    requestId: entry.requestId || '',
    cost: Number.isFinite(Number(entry.cost)) ? Number(entry.cost) : null,
    costCurrency: entry.costCurrency || '',
  }))
  for (const entry of textEntries) {
    if (dayKey(new Date(entry.ts)) === todayKey) todayTextCalls += 1
    const key = entry.model || '未知模型'
    let item = textModelsMap.get(key)
    if (!item) {
      item = {
        model: key,
        provider: entry.provider || '',
        providerLabel: providerLabels.get(entry.provider || '') || entry.provider || '',
        calls: 0,
        labels: new Map(),
        firstAt: entry.at,
        lastAt: entry.at,
      }
      textModelsMap.set(key, item)
    }
    if (!item.provider && entry.provider) {
      item.provider = entry.provider
      item.providerLabel = providerLabels.get(entry.provider) || entry.provider
    }
    item.calls += 1
    const label = entry.label || '文本辅助'
    item.labels.set(label, (item.labels.get(label) || 0) + 1)
    if (entry.at < item.firstAt) item.firstAt = entry.at
    if (entry.at > item.lastAt) item.lastAt = entry.at
  }
  const textModels = [...textModelsMap.values()].map((item) => ({
    model: item.model,
    provider: item.provider,
    providerLabel: item.providerLabel,
    calls: item.calls,
    firstAt: item.firstAt,
    lastAt: item.lastAt,
    labels: [...item.labels.entries()]
      .map(([label, calls]) => ({ label, calls }))
      .sort((a, b) => b.calls - a.calls || a.label.localeCompare(b.label)),
  })).sort((a, b) => b.calls - a.calls || String(b.lastAt).localeCompare(String(a.lastAt)))
  const textRecent = textEntries.slice(-MAX_RECENT).reverse().map((entry) => ({
    id: entry.id || '',
    at: entry.at,
    model: entry.model || '未知模型',
    provider: entry.provider || '',
    providerLabel: providerLabels.get(entry.provider || '') || entry.provider || '',
    kind: entry.kind || 'text-assist',
    label: entry.label || '文本辅助',
    count: 1,
    projectId: entry.projectId || '',
  }))
  const latest = entries[entries.length - 1]
  const latestText = textEntries[textEntries.length - 1]

  return {
    ok: true,
    range: {
      days: rangeDays,
      from: cutoff ? cutoff.toISOString() : null,
      to: nowDate.toISOString(),
      bucket: bucketKind,
    },
    totals: {
      images: totalImages,
      records: entries.length,
      models: modelsMap.size,
      todayImages,
      firstAt: entries.length ? entries[0].at : '',
      lastAt: latest ? latest.at : '',
      inputImages: totalInputImages,
      outputTokens: totalOutputTokens,
      cost: Math.round(totalCost * 1e6) / 1e6,
      costCurrency: costCurrencies.size === 1 ? [...costCurrencies][0] : '',
      textCalls: textEntries.length,
      textModels: textModelsMap.size,
      todayTextCalls,
      textFirstAt: textEntries.length ? textEntries[0].at : '',
      textLastAt: latestText ? latestText.at : '',
    },
    models,
    buckets: { kind: bucketKind, items },
    recent,
    textModels,
    textRecent,
  }
}

export function __resetUsageForTest() {
  ledgerCache = { sig: '', rows: null, rawRows: 0 }
}

export const __test = { MAX_LEDGER_ROWS, normalizeDays, dayKey, monthKey }
