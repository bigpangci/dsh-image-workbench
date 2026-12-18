/**
 * 全局长期创作偏好：跨项目 / 跨会话保存默认画风、避免元素、光线 / 色彩偏好与负面反馈。
 * 存储位置：<workbenchRoot>/preferences.json。读取失败会保留 .corrupt-* 副本并给出 warning。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { ensureDirs, workbenchRoot } from './paths.js'

const FIELDS = ['defaultStyle', 'avoid', 'lighting', 'color', 'negativeFeedback']
const FIELD_LIMITS = {
  defaultStyle: 80,
  avoid: 600,
  lighting: 300,
  color: 300,
  negativeFeedback: 600,
}
const FIELD_LABELS = {
  defaultStyle: '默认画风',
  avoid: '避免元素',
  lighting: '光线偏好',
  color: '色彩偏好',
  negativeFeedback: '负面反馈',
}

let cache = { sig: '', value: null }
let loadWarning = ''

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function clean(value, max) {
  const s = typeof value === 'string' ? value.trim() : ''
  return s.length > max ? s.slice(0, max) : s
}

export function preferencesPath() {
  return path.join(workbenchRoot(), 'preferences.json')
}

function fileSignature() {
  const file = preferencesPath()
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
  } catch { /* 保留副本失败不阻塞 */ }
}

export function normalizePreferences(raw) {
  const src = isObj(raw) ? raw : {}
  const out = {}
  for (const field of FIELDS) out[field] = clean(src[field], FIELD_LIMITS[field])
  return out
}

export function getPreferencesLoadWarning() {
  getPreferences()
  return loadWarning
}

export function getPreferences() {
  const file = preferencesPath()
  const sig = fileSignature()
  if (cache.value && cache.sig === sig) return { ...cache.value }
  loadWarning = ''
  if (!existsSync(file)) {
    cache = { sig, value: normalizePreferences({}) }
    return { ...cache.value }
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const value = normalizePreferences(parsed && isObj(parsed.preferences) ? parsed.preferences : parsed)
    cache = { sig, value }
    return { ...value }
  } catch (e) {
    preserveCorrupt(file)
    loadWarning = `全局偏好文件无法读取或解析，已保留损坏副本：${e && e.message ? e.message : e}`
    cache = { sig, value: normalizePreferences({}) }
    return { ...cache.value }
  }
}

export function updatePreferences(patch = {}) {
  const current = getPreferences()
  const src = isObj(patch) ? patch : {}
  const next = normalizePreferences({ ...current, ...src })
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = preferencesPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), preferences: next }, null, 2)}\n`, 'utf8')
  renameSync(tmp, file)
  cache = { sig: fileSignature(), value: next }
  loadWarning = ''
  return { ...next }
}

export function preferencesSummaryText(prefs = getPreferences()) {
  const p = normalizePreferences(prefs)
  const lines = []
  for (const field of FIELDS) {
    if (p[field]) lines.push(`- ${FIELD_LABELS[field]}：${p[field]}`)
  }
  return lines.join('\n')
}

export function __resetPreferencesCacheForTest() {
  cache = { sig: '', value: null }
  loadWarning = ''
}

export const __test = { FIELDS, FIELD_LIMITS, FIELD_LABELS }
