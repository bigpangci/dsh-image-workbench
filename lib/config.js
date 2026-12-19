/**
 * Provider 配置与默认生成参数。
 *
 * 配置文件：<DSH_HOME>/image-studio/workbench/config.json
 * API Key 只在 Host 侧保存和读取；/config 返回时只给脱敏尾号。
 *
 * Provider 通过 registry 注册并声明 configDefaults / configLimits；
 * 配置按 Provider 保存，activeProvider 决定当前生图使用的 Provider。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

import { getResolvedCredential } from './credentials.js'
import { configPath, ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'
import { getProvider, listProviders } from './providers/registry.js'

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

const DEFAULT_GENERATION = {
  resolution: '1K',
  aspect: '3:4',
  outputFormat: 'png',
  background: 'opaque',
  watermark: true,
  responseFormat: 'b64_json',
  promptMaxChars: 600,
  compactPrompt: true,
  agentConfirmBeforeGenerate: true,
  autoReviewAfterGenerate: false,
  autoOrganizeAfterGenerate: false,
  autoOrganizeTag: true,
  autoOrganizeDuplicate: true,
  autoOrganizeThumbnail: true,
  autoOrganizeFavorite: false,
  autoOrganizeFavoriteScore: 85,
  autoOrganizeProject: true,
  autoOrganizeFinal: false,
  autoOrganizeLibrary: false,
  autoOrganizeLibraryCategory: '',
  safetyIdentifier: '',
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

function providerDefaults(provider) {
  if (isObj(provider?.configDefaults)) return provider.configDefaults
  return {
    baseUrl: '',
    apiKey: '',
    apiKeyEnv: DEFAULT_API_KEY_ENV,
    model: '',
    timeoutSec: 180,
    retry: 1,
    concurrency: 2,
  }
}

/** 读取 Provider 能力并补齐前端/引擎需要的列表默认值。 */
export function capabilitiesOf(provider) {
  const raw = isObj(provider?.capabilities) ? provider.capabilities : {}
  const pickList = (value, fallback) => (Array.isArray(value) && value.length ? value.slice() : fallback.slice())
  const backgrounds = pickList(raw.backgrounds, BACKGROUNDS)
  const supportsTransparent = raw.supportsTransparent !== undefined
    ? raw.supportsTransparent !== false
    : backgrounds.includes('transparent')
  const usableBackgrounds = supportsTransparent ? backgrounds : backgrounds.filter((b) => b !== 'transparent')
  return {
    ...raw,
    maxRefs: Math.max(1, Math.round(Number(raw.maxRefs) || 10)),
    maxImageMB: Number(raw.maxImageMB) || 30,
    maxImagesPerRequest: Math.max(1, Math.round(Number(raw.maxImagesPerRequest) || 1)),
    resolutions: pickList(raw.resolutions, RESOLUTIONS),
    aspects: pickList(raw.aspects, ASPECTS),
    outputFormats: pickList(raw.outputFormats, OUTPUT_FORMATS),
    backgrounds: usableBackgrounds.length ? usableBackgrounds : (BACKGROUNDS.includes('opaque') ? ['opaque'] : BACKGROUNDS.slice()),
    supportsTransparent,
  }
}

function activeCapabilities(providerId) {
  return capabilitiesOf(getProvider(providerId))
}

export function activeApiKeyEnv(cfg = cache) {
  const id = cfg?.activeProvider || PROVIDER_ID
  return cfg?.providers?.[id]?.apiKeyEnv || DEFAULT_API_KEY_ENV
}

function normalizeProviderConfig(provider, raw) {
  const defs = providerDefaults(provider)
  const limits = isObj(provider?.configLimits) ? provider.configLimits : {}
  const input = isObj(raw) ? raw : {}
  const out = {}
  for (const [key, defVal] of Object.entries(defs)) {
    if (key === 'apiKeyEnv') {
      out[key] = keyEnvName(input[key], defVal || DEFAULT_API_KEY_ENV)
      continue
    }
    if (key === 'apiKey') {
      out[key] = str(input[key], 1024).trim()
      continue
    }
    if (typeof defVal === 'string') {
      const max = key === 'baseUrl' ? 512 : 200
      const val = str(input[key], max).trim()
      if (key === 'baseUrl') out[key] = (val || defVal).replace(/\/+$/, '')
      else out[key] = val || defVal
      continue
    }
    if (typeof defVal === 'number') {
      const lim = isObj(limits[key]) ? limits[key] : {}
      const min = Number.isFinite(lim.min) ? lim.min : -1e9
      const max = Number.isFinite(lim.max) ? lim.max : 1e9
      out[key] = int(input[key], min, max, defVal)
      continue
    }
    if (typeof defVal === 'boolean') {
      out[key] = typeof input[key] === 'boolean' ? input[key] : defVal
      continue
    }
    if (Array.isArray(defVal)) {
      out[key] = Array.isArray(input[key]) ? input[key].slice() : defVal.slice()
      continue
    }
    if (isObj(defVal)) {
      out[key] = isObj(input[key]) ? { ...clone(defVal), ...input[key] } : clone(defVal)
      continue
    }
    out[key] = input[key] !== undefined ? input[key] : defVal
  }
  return out
}

export function normalizeConfig(raw) {
  const r = isObj(raw) ? raw : {}
  const rawProviders = isObj(r.providers) ? r.providers : {}
  const providers = {}
  const list = listProviders()
  for (const meta of list) {
    const provider = getProvider(meta.id) || meta
    providers[meta.id] = normalizeProviderConfig(provider, rawProviders[meta.id])
  }
  if (Object.keys(providers).length === 0) {
    providers[PROVIDER_ID] = normalizeProviderConfig(getProvider(PROVIDER_ID) || { id: PROVIDER_ID }, rawProviders[PROVIDER_ID])
  }
  const defaultActive = providers[PROVIDER_ID] ? PROVIDER_ID : Object.keys(providers)[0]
  const activeProvider = typeof r.activeProvider === 'string' && providers[r.activeProvider]
    ? r.activeProvider
    : defaultActive
  const caps = activeCapabilities(activeProvider)
  const def = isObj(r.defaults) ? r.defaults : {}
  const defaultFormat = caps.outputFormats.includes(DEFAULT_GENERATION.outputFormat)
    ? DEFAULT_GENERATION.outputFormat
    : caps.outputFormats[0]
  let outputFormat = oneOf(def.outputFormat, caps.outputFormats, defaultFormat)
  const defaultBackground = caps.backgrounds.includes(DEFAULT_GENERATION.background)
    ? DEFAULT_GENERATION.background
    : caps.backgrounds[0]
  let background = oneOf(def.background, caps.backgrounds, defaultBackground)
  // 透明背景只支持 PNG；Provider 不支持透明时自动退回不透明/默认背景。
  if (background === 'transparent') {
    if (!caps.supportsTransparent) {
      background = caps.backgrounds.includes('opaque') ? 'opaque' : caps.backgrounds[0]
    } else if (!caps.outputFormats.includes('png')) {
      background = caps.backgrounds.includes('opaque') ? 'opaque' : caps.backgrounds[0]
    } else {
      outputFormat = 'png'
    }
  }
  const defaultResolution = caps.resolutions.includes(DEFAULT_GENERATION.resolution)
    ? DEFAULT_GENERATION.resolution
    : caps.resolutions[0]
  const defaultAspect = caps.aspects.includes(DEFAULT_GENERATION.aspect)
    ? DEFAULT_GENERATION.aspect
    : caps.aspects[0]
  return {
    version: 1,
    activeProvider,
    providers,
    defaults: {
      resolution: oneOf(def.resolution, caps.resolutions, defaultResolution),
      aspect: oneOf(def.aspect, caps.aspects, defaultAspect),
      outputFormat,
      background,
      watermark: typeof def.watermark === 'boolean' ? def.watermark : DEFAULT_GENERATION.watermark,
      responseFormat: 'b64_json',
      promptMaxChars: int(def.promptMaxChars, 100, 2000, DEFAULT_GENERATION.promptMaxChars),
      compactPrompt: typeof def.compactPrompt === 'boolean' ? def.compactPrompt : DEFAULT_GENERATION.compactPrompt,
      agentConfirmBeforeGenerate: typeof def.agentConfirmBeforeGenerate === 'boolean'
        ? def.agentConfirmBeforeGenerate
        : DEFAULT_GENERATION.agentConfirmBeforeGenerate,
      autoReviewAfterGenerate: typeof def.autoReviewAfterGenerate === 'boolean'
        ? def.autoReviewAfterGenerate
        : DEFAULT_GENERATION.autoReviewAfterGenerate,
      autoOrganizeAfterGenerate: typeof def.autoOrganizeAfterGenerate === 'boolean'
        ? def.autoOrganizeAfterGenerate
        : DEFAULT_GENERATION.autoOrganizeAfterGenerate,
      autoOrganizeTag: typeof def.autoOrganizeTag === 'boolean'
        ? def.autoOrganizeTag
        : DEFAULT_GENERATION.autoOrganizeTag,
      autoOrganizeDuplicate: typeof def.autoOrganizeDuplicate === 'boolean'
        ? def.autoOrganizeDuplicate
        : DEFAULT_GENERATION.autoOrganizeDuplicate,
      autoOrganizeThumbnail: typeof def.autoOrganizeThumbnail === 'boolean'
        ? def.autoOrganizeThumbnail
        : DEFAULT_GENERATION.autoOrganizeThumbnail,
      autoOrganizeFavorite: typeof def.autoOrganizeFavorite === 'boolean'
        ? def.autoOrganizeFavorite
        : DEFAULT_GENERATION.autoOrganizeFavorite,
      autoOrganizeFavoriteScore: int(def.autoOrganizeFavoriteScore, 50, 100, DEFAULT_GENERATION.autoOrganizeFavoriteScore),
      autoOrganizeProject: typeof def.autoOrganizeProject === 'boolean'
        ? def.autoOrganizeProject
        : DEFAULT_GENERATION.autoOrganizeProject,
      autoOrganizeFinal: typeof def.autoOrganizeFinal === 'boolean'
        ? def.autoOrganizeFinal
        : DEFAULT_GENERATION.autoOrganizeFinal,
      autoOrganizeLibrary: typeof def.autoOrganizeLibrary === 'boolean'
        ? def.autoOrganizeLibrary
        : DEFAULT_GENERATION.autoOrganizeLibrary,
      autoOrganizeLibraryCategory: ['', 'outfits', 'scenes', 'props', 'hairs', 'poses'].includes(def.autoOrganizeLibraryCategory)
        ? def.autoOrganizeLibraryCategory
        : DEFAULT_GENERATION.autoOrganizeLibraryCategory,
      safetyIdentifier: str(def.safetyIdentifier, 200).trim(),
    },
  }
}

/** 解析实际使用的 Key：本地配置优先，其次读取 apiKeyEnv 指定的环境变量 / DSH 凭据。 */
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

let cache = normalizeConfig({})
let lastConfigLoadWarning = ''

export function getConfig() { return cache }

export function getConfigLoadWarning() { return lastConfigLoadWarning }

function preserveCorruptConfig(file) {
  try {
    if (!existsSync(file)) return ''
    const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)
    const backup = `${file}.corrupt-${stamp}-${process.pid}`
    copyFileSync(file, backup)
    restrictFilePermissions(backup)
    return backup
  } catch {
    return ''
  }
}

export function loadConfig() {
  lastConfigLoadWarning = ''
  try {
    const raw = readFileSync(configPath(), 'utf8')
    cache = normalizeConfig(JSON.parse(raw))
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      cache = normalizeConfig({})
      return cache
    }
    const backup = preserveCorruptConfig(configPath())
    lastConfigLoadWarning = backup
      ? `配置文件无法读取或解析，已保留损坏副本：${backup}`
      : `配置文件无法读取或解析：${String(e?.message || e)}`
    cache = normalizeConfig({})
  }
  return cache
}

export function __resetConfigCacheForTest() {
  cache = normalizeConfig({})
  lastConfigLoadWarning = ''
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

/** 把 patch 应用到当前配置（不落盘），供保存与测试校验共用。 */
export function applyConfigPatch(current, patch) {
  const r = isObj(patch) ? patch : {}
  const next = normalizeConfig(clone(current))
  if (typeof r.activeProvider === 'string' && next.providers[r.activeProvider]) {
    next.activeProvider = r.activeProvider
  }
  if (isObj(r.providers)) {
    for (const [id, input] of Object.entries(r.providers)) {
      if (!next.providers[id] || !isObj(input)) continue
      const target = next.providers[id]
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined) continue
        if (key === 'apiKey') {
          if (typeof value === 'string' && value.trim() !== '') target.apiKey = value.trim()
          continue
        }
        target[key] = value
      }
    }
  }
  if (r.clearKey === true) {
    const clearId = typeof r.clearKeyProvider === 'string' && next.providers[r.clearKeyProvider]
      ? r.clearKeyProvider
      : next.activeProvider
    if (next.providers[clearId]) next.providers[clearId].apiKey = ''
  }
  if (isObj(r.defaults)) {
    for (const key of Object.keys(DEFAULT_GENERATION)) {
      if (Object.hasOwn(r.defaults, key)) next.defaults[key] = r.defaults[key]
    }
  }
  return normalizeConfig(next)
}

/**
 * 保存局部更新；空 API Key 视为“保持原值”，除非显式 clearKey。
 * 这样前端不需要拿到明文 Key 也能安全提交其他字段。
 */
export function updateConfig(patch) {
  cache = applyConfigPatch(cache, patch)
  writeConfigFile(cache)
  lastConfigLoadWarning = ''
  return cache
}

export function publicConfig(cfg = cache, env = process.env) {
  const out = clone(cfg)
  for (const p of Object.values(out.providers || {})) {
    const resolved = resolveProviderKey(p, env)
    p.apiKey = ''
    p.keySource = resolved.source
    p.hasKey = resolved.key !== ''
    p.keyHint = resolved.key === '' ? '' : `••••${resolved.key.slice(-4)}`
  }
  return out
}

/** 校验当前保存的（或传入的）配置；返回问题列表。Provider 专属字段交给 Provider 自己校验。 */
export function validateConfig(cfg = cache, env = process.env) {
  const errors = []
  const active = cfg?.activeProvider || PROVIDER_ID
  const provider = getProvider(active)
  if (!provider) return [`未知 Provider：${active}`]
  const p = cfg?.providers?.[active] || {}
  const resolved = resolveProviderConfig(p, env)
  const caps = capabilitiesOf(provider)
  const defaults = isObj(cfg?.defaults) ? cfg.defaults : {}
  if (defaults.resolution && !caps.resolutions.includes(defaults.resolution)) errors.push('默认分辨率不合法')
  if (defaults.aspect && !caps.aspects.includes(defaults.aspect)) errors.push('默认画幅不合法')
  if (defaults.outputFormat && !caps.outputFormats.includes(defaults.outputFormat)) errors.push('默认输出格式不合法')
  if (defaults.background && !caps.backgrounds.includes(defaults.background)) errors.push('默认背景类型不合法')
  if (defaults.background === 'transparent' && defaults.outputFormat && defaults.outputFormat !== 'png') {
    errors.push('透明背景必须使用 PNG 格式')
  }
  if (typeof provider.validateConfig === 'function') {
    const own = provider.validateConfig(resolved, { ...defaults })
    if (Array.isArray(own)) errors.push(...own)
  } else {
    const defs = providerDefaults(provider)
    if (Object.hasOwn(defs, 'baseUrl')) {
      if (!resolved.baseUrl) errors.push('缺少 Base URL')
      else {
        try {
          const u = new URL(resolved.baseUrl)
          if (!/^https?:$/.test(u.protocol)) errors.push('Base URL 必须使用 http 或 https')
        } catch { errors.push('Base URL 格式不正确') }
      }
    }
    if (Object.hasOwn(defs, 'model') && !resolved.model) errors.push('缺少 Model ID')
    if ((Object.hasOwn(defs, 'apiKey') || Object.hasOwn(defs, 'apiKeyEnv')) && !resolveProviderKey(p, env).key) {
      errors.push('请先填写 API Key（或设置环境变量 ' + (p.apiKeyEnv || DEFAULT_API_KEY_ENV) + '）')
    }
  }
  return errors
}
