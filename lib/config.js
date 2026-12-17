/**
 * Provider 配置与默认生成参数。
 *
 * 配置文件：<DSH_HOME>/image-studio/workbench/config.json
 * API Key 只在 Host 侧保存和读取；/config 返回时只给脱敏尾号。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { getResolvedCredential } from './credentials.js'
import { configPath, ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'

export const PROVIDER_ID = 'ark-seedream'
export const DEFAULT_API_KEY_ENV = 'ARK_API_KEY'
export const RESOLUTIONS = ['1K', '1.5K', '2K']
export const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']
export const OUTPUT_FORMATS = ['png', 'jpeg']
export const BACKGROUNDS = ['opaque', 'transparent', 'auto']
export const ASPECT_LABELS = {
  '1:1': '方形', '3:4': '竖幅', '4:3': '横幅', '2:3': '长竖幅',
  '3:2': '长横幅', '9:16': '手机竖屏', '16:9': '宽屏',
}

export const DEFAULT_CONFIG = {
  version: 1,
  activeProvider: PROVIDER_ID,
  providers: {
    [PROVIDER_ID]: {
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      apiKey: '',
      apiKeyEnv: DEFAULT_API_KEY_ENV,
      model: 'doubao-seedream-5-5-261028',
      timeoutSec: 180,
      retry: 1,
      concurrency: 2,
    },
  },
  defaults: {
    resolution: '1K',
    aspect: '3:4',
    outputFormat: 'png',
    background: 'opaque',
    watermark: true,
    responseFormat: 'b64_json',
    promptMaxChars: 300,
    compactPrompt: true,
    safetyIdentifier: '',
  },
}

function clone(v) { return JSON.parse(JSON.stringify(v)) }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }
function str(v, max = 2000) { return typeof v === 'string' ? v.slice(0, max) : '' }
function int(v, min, max, dflt) {
  const n = Math.round(Number(v))
  if (!Number.isFinite(n)) return dflt
  return Math.min(max, Math.max(min, n))
}
 function oneOf(v, list, dflt) { return list.includes(v) ? v : dflt }
 function keyEnvName(v, dflt = DEFAULT_API_KEY_ENV) {
  if (v === undefined || v === null) return dflt
  const s = str(v, 80).trim()
  if (s === '') return ''
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : dflt
}

export function normalizeConfig(raw) {
  const d = DEFAULT_CONFIG
  const r = isObj(raw) ? raw : {}
  const p = isObj(r.providers) && isObj(r.providers[PROVIDER_ID]) ? r.providers[PROVIDER_ID] : {}
  const def = isObj(r.defaults) ? r.defaults : {}
  const baseUrl = (str(p.baseUrl, 512).trim() || d.providers[PROVIDER_ID].baseUrl).replace(/\/+$/, '')
  const outputFormat = oneOf(def.outputFormat, OUTPUT_FORMATS, d.defaults.outputFormat)
  let background = oneOf(def.background, BACKGROUNDS, d.defaults.background)
  // Seedream 5.5：透明背景只支持 PNG。
  const safeFormat = background === 'transparent' ? 'png' : outputFormat
  if (background === 'transparent' && outputFormat !== 'png') background = 'transparent'
  return {
    version: 1,
    activeProvider: PROVIDER_ID,
    providers: {
      [PROVIDER_ID]: {
        baseUrl,
        apiKey: str(p.apiKey, 1024).trim(),
        apiKeyEnv: keyEnvName(p.apiKeyEnv, d.providers[PROVIDER_ID].apiKeyEnv),
        model: str(p.model, 200).trim() || d.providers[PROVIDER_ID].model,
        timeoutSec: int(p.timeoutSec, 30, 1800, d.providers[PROVIDER_ID].timeoutSec),
        retry: int(p.retry, 0, 5, d.providers[PROVIDER_ID].retry),
        concurrency: int(p.concurrency, 1, 8, d.providers[PROVIDER_ID].concurrency),
      },
    },
    defaults: {
      resolution: oneOf(def.resolution, RESOLUTIONS, d.defaults.resolution),
      aspect: oneOf(def.aspect, ASPECTS, d.defaults.aspect),
      outputFormat: safeFormat,
      background,
      watermark: typeof def.watermark === 'boolean' ? def.watermark : d.defaults.watermark,
      responseFormat: 'b64_json',
      promptMaxChars: int(def.promptMaxChars, 100, 2000, d.defaults.promptMaxChars),
      compactPrompt: typeof def.compactPrompt === 'boolean' ? def.compactPrompt : d.defaults.compactPrompt,
      safetyIdentifier: str(def.safetyIdentifier, 200).trim(),
    },
  }
}

 /** 解析实际使用的 Key：本地配置优先，其次读取 apiKeyEnv 指定的环境变量。 */
 export function resolveProviderKey(providerCfg, env = process.env) {
  const p = isObj(providerCfg) ? providerCfg : {}
  const own = typeof p.apiKey === 'string' ? p.apiKey.trim() : ''
  if (own !== '') return { key: own, source: 'config', envName: p.apiKeyEnv || '' }
  const name = typeof p.apiKeyEnv === 'string' ? p.apiKeyEnv.trim() : ''
  const resolved = getResolvedCredential(name)
  if (resolved && resolved.value) return { key: resolved.value, source: resolved.source || 'dsh-credentials', envName: name }
  const envVal = name && env && typeof env[name] === 'string' ? env[name].trim() : ''
  if (envVal !== '') return { key: envVal, source: 'env', envName: name }
  return { key: '', source: 'none', envName: name }
}

/** 给 Provider 适配器使用的临时配置（不落盘，不带出到 API 响应）。 */
export function resolveProviderConfig(providerCfg, env = process.env) {
  const p = isObj(providerCfg) ? providerCfg : {}
  const resolved = resolveProviderKey(p, env)
  return { ...p, apiKey: resolved.key, apiKeyEnv: resolved.envName }
}

let cache = normalizeConfig(clone(DEFAULT_CONFIG))

export function getConfig() { return cache }

export function loadConfig() {
  try {
    const raw = readFileSync(configPath(), 'utf8')
    cache = normalizeConfig(JSON.parse(raw))
  } catch {
    cache = normalizeConfig(clone(DEFAULT_CONFIG))
  }
  return cache
}

export function __resetConfigCacheForTest() {
  cache = normalizeConfig(clone(DEFAULT_CONFIG))
}

function writeConfigFile(cfg) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = configPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify(cfg, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
  restrictFilePermissions(file)
}

/**
 * 保存局部更新；空 API Key 视为“保持原值”，除非显式 clearKey。
 * 这样前端不需要拿到明文 Key 也能安全提交其他字段。
 */
export function updateConfig(patch) {
  const r = isObj(patch) ? patch : {}
  const current = clone(cache)
  const next = clone(current)

  if (isObj(r.providers) && isObj(r.providers[PROVIDER_ID])) {
    const input = r.providers[PROVIDER_ID]
    const target = next.providers[PROVIDER_ID]
    if (typeof input.baseUrl === 'string') target.baseUrl = input.baseUrl
    if (typeof input.model === 'string') target.model = input.model
    if (typeof input.apiKeyEnv === 'string') target.apiKeyEnv = input.apiKeyEnv
    if (typeof input.timeoutSec !== 'undefined') target.timeoutSec = input.timeoutSec
    if (typeof input.retry !== 'undefined') target.retry = input.retry
    if (typeof input.concurrency !== 'undefined') target.concurrency = input.concurrency
    if (typeof input.apiKey === 'string' && input.apiKey.trim() !== '') target.apiKey = input.apiKey.trim()
    if (r.clearKey === true) target.apiKey = ''
  }
  if (r.clearKey === true) next.providers[PROVIDER_ID].apiKey = ''
  if (isObj(r.defaults)) {
    for (const key of Object.keys(DEFAULT_CONFIG.defaults)) {
      if (Object.hasOwn(r.defaults, key)) next.defaults[key] = r.defaults[key]
    }
  }
  cache = normalizeConfig(next)
  writeConfigFile(cache)
  return cache
}

 export function publicConfig(cfg = cache, env = process.env) {
  const out = clone(cfg)
  for (const p of Object.values(out.providers)) {
    const resolved = resolveProviderKey(p, env)
    p.apiKey = ''
    p.keySource = resolved.source
    p.hasKey = resolved.key !== ''
    p.keyHint = resolved.key === '' ? '' : `••••${resolved.key.slice(-4)}`
  }
  return out
 }

/** 校验当前保存的（或传入的）配置；返回问题列表。 */
 export function validateConfig(cfg = cache, env = process.env) {
  const errors = []
  const p = cfg.providers?.[PROVIDER_ID] || {}
  if (!p.baseUrl) errors.push('缺少 Base URL')
  else {
    try {
      const u = new URL(p.baseUrl)
      if (!/^https?:$/.test(u.protocol)) errors.push('Base URL 必须使用 http 或 https')
    } catch { errors.push('Base URL 格式不正确') }
  }
  if (!p.model) errors.push('缺少 Model ID')
  if (!resolveProviderKey(p, env).key) errors.push('请先填写 API Key（或设置环境变量 ' + (p.apiKeyEnv || DEFAULT_API_KEY_ENV) + '）')
  if (!RESOLUTIONS.includes(cfg.defaults?.resolution)) errors.push('默认分辨率不合法')
  if (!ASPECTS.includes(cfg.defaults?.aspect)) errors.push('默认画幅不合法')
  return errors
}

export function configFileExists() {
  return existsSync(path.join(workbenchRoot(), 'config.json'))
}
