/**
 * 生图模型预设配置与默认生成参数。
 *
 * 配置文件：<DSH_HOME>/image-studio/workbench/config.json
 * API Key 只在 Host 侧保存和读取；/config 返回时只给脱敏尾号。
 *
 * v2 配置：presets 保存多套生图模型预设，activePresetId 决定默认预设。
 * 旧版 v1（activeProvider + providers）在读取 / 备份恢复时自动迁移为预设。
 */
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

import { getResolvedCredential } from './credentials.js'
import { configPath, ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'
import { getProvider, listProviders } from './providers/registry.js'

export const CONFIG_VERSION = 2
export const PROVIDER_ID = 'ark-seedream'
export const DEFAULT_API_KEY_ENV = 'ARK_API_KEY'
export const RESOLUTIONS = ['1K', '1.5K', '2K', '4K']
export const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']
export const OUTPUT_FORMATS = ['png', 'jpeg']
export const BACKGROUNDS = ['opaque', 'transparent', 'auto']
export const ASPECT_LABELS = {
  '1:1': '方形', '3:4': '竖幅', '4:3': '横幅', '2:3': '长竖幅',
  '3:2': '长横幅', '9:16': '手机竖屏', '16:9': '宽屏',
}

const DEFAULT_GENERATION = {
  resolution: '1.5K',
  aspect: '3:4',
  outputFormat: 'png',
  background: 'opaque',
  watermark: true,
  responseFormat: 'url',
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
function safePresetId(v) {
  const s = str(v, 64).trim()
  return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : ''
}
export function newPresetId(used = new Set()) {
  for (let i = 0; i < 20; i++) {
    const id = `preset-${randomBytes(5).toString('hex')}`
    if (!used.has(id)) return id
  }
  return `preset-${Date.now().toString(36)}`
}
export function dedicatedEnvName(id) {
  const safe = String(id || '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()
  return `IWB_PRESET_${safe || 'MODEL'}`.slice(0, 80)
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

function capabilityList(base, value) {
  if (!Array.isArray(value)) return null
  const allowed = new Set(base)
  const filtered = value.filter((v) => typeof v === 'string' && allowed.has(v))
  return filtered.length ? [...new Set(filtered)] : null
}

function applyCapabilityOverride(base, override) {
  if (!isObj(override)) return base
  const out = { ...base }
  const resolutions = capabilityList(base.resolutions, override.resolutions)
  if (resolutions) out.resolutions = resolutions
  const aspects = capabilityList(base.aspects, override.aspects)
  if (aspects) out.aspects = aspects
  const outputFormats = capabilityList(base.outputFormats, override.outputFormats)
  if (outputFormats) out.outputFormats = outputFormats
  const backgrounds = capabilityList(base.backgrounds, override.backgrounds)
  if (backgrounds) out.backgrounds = backgrounds
  if (typeof override.supportsTransparent === 'boolean') {
    out.supportsTransparent = base.supportsTransparent !== false && override.supportsTransparent !== false
  }
  if (!out.supportsTransparent) out.backgrounds = out.backgrounds.filter((b) => b !== 'transparent')
  if (!out.backgrounds.length) out.backgrounds = ['opaque']
  if (Number.isFinite(Number(override.maxRefs))) out.maxRefs = Math.max(1, Math.min(base.maxRefs, Math.round(Number(override.maxRefs))))
  if (Number.isFinite(Number(override.maxImagesPerRequest))) out.maxImagesPerRequest = Math.max(1, Math.min(base.maxImagesPerRequest, Math.round(Number(override.maxImagesPerRequest))))
  if (Number.isFinite(Number(override.maxImageMB))) out.maxImageMB = Math.max(1, Math.min(base.maxImageMB, Math.round(Number(override.maxImageMB))))
  return out
}

/** 读取 Provider 能力并补齐前端/引擎需要的列表默认值；可叠加预设级覆盖（只允许缩小 Provider 能力）。 */
export function capabilitiesOf(provider, override = null, opts = {}) {
  const profileCaps = provider && typeof provider.capabilitiesFor === 'function'
    ? provider.capabilitiesFor(opts && opts.model, opts && opts.modelProfile)
    : null
  const raw = isObj(profileCaps) ? profileCaps : (isObj(provider?.capabilities) ? provider.capabilities : {})
  const pickList = (value, fallback) => (Array.isArray(value) && value.length ? value.slice() : fallback.slice())
  const backgrounds = pickList(raw.backgrounds, BACKGROUNDS)
  const supportsTransparent = raw.supportsTransparent !== undefined
    ? raw.supportsTransparent !== false
    : backgrounds.includes('transparent')
  const usableBackgrounds = supportsTransparent ? backgrounds : backgrounds.filter((b) => b !== 'transparent')
  const base = {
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
  return applyCapabilityOverride(base, override)
}

function normalizeCapabilityOverride(raw, provider, opts = {}) {
  if (!isObj(raw)) return {}
  const base = capabilitiesOf(provider, null, opts)
  const input = raw
  const out = {}
  const resolutions = capabilityList(base.resolutions, input.resolutions)
  if (resolutions && resolutions.slice().sort().join('|') !== base.resolutions.slice().sort().join('|')) out.resolutions = resolutions
  const aspects = capabilityList(base.aspects, input.aspects)
  if (aspects && aspects.slice().sort().join('|') !== base.aspects.slice().sort().join('|')) out.aspects = aspects
  const outputFormats = capabilityList(base.outputFormats, input.outputFormats)
  if (outputFormats && outputFormats.slice().sort().join('|') !== base.outputFormats.slice().sort().join('|')) out.outputFormats = outputFormats
  const backgrounds = capabilityList(base.backgrounds, input.backgrounds)
  if (backgrounds && backgrounds.slice().sort().join('|') !== base.backgrounds.slice().sort().join('|')) out.backgrounds = backgrounds
  if (typeof input.supportsTransparent === 'boolean' && input.supportsTransparent !== base.supportsTransparent) out.supportsTransparent = input.supportsTransparent
  if (Number.isFinite(Number(input.maxRefs))) {
    const n = Math.max(1, Math.min(base.maxRefs, Math.round(Number(input.maxRefs))))
    if (n !== base.maxRefs) out.maxRefs = n
  }
  if (Number.isFinite(Number(input.maxImagesPerRequest))) {
    const n = Math.max(1, Math.min(base.maxImagesPerRequest, Math.round(Number(input.maxImagesPerRequest))))
    if (n !== base.maxImagesPerRequest) out.maxImagesPerRequest = n
  }
  if (Number.isFinite(Number(input.maxImageMB))) {
    const n = Math.max(1, Math.min(base.maxImageMB, Math.round(Number(input.maxImageMB))))
    if (n !== base.maxImageMB) out.maxImageMB = n
  }
  return out
}

function activeCapabilities(providerId, override = null, opts = {}) {
  return capabilitiesOf(getProvider(providerId), override, opts)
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

function normalizePreset(raw, provider, id, index = 0) {
  const input = isObj(raw) ? raw : {}
  const cfg = normalizeProviderConfig(provider, input)
  const fallbackName = provider?.label || provider?.id || '生图模型'
  const name = str(input.name, 80).trim() || (index > 0 ? `${fallbackName} 预设 ${index + 1}` : fallbackName)
  return {
    id,
    name,
    providerId: provider.id,
    ...cfg,
    capabilities: normalizeCapabilityOverride(input.capabilities, provider, { model: cfg.model, modelProfile: cfg.modelProfile }),
  }
}

function migratedPresets(raw) {
  const rawProviders = isObj(raw.providers) ? raw.providers : {}
  const activeProvider = typeof raw.activeProvider === 'string' ? raw.activeProvider : ''
  const list = listProviders()
  const presets = []
  const used = new Set()
  for (const meta of list) {
    const provider = getProvider(meta.id) || meta
    const rawInput = rawProviders[meta.id]
    const shouldInclude = isObj(rawInput) || meta.id === activeProvider || (meta.id === PROVIDER_ID && Object.keys(rawProviders).length === 0)
    if (!shouldInclude) continue
    let id = safePresetId(`preset-${meta.id}`) || newPresetId(used)
    while (used.has(id)) id = newPresetId(used)
    used.add(id)
    const merged = Object.assign({}, isObj(rawInput) ? rawInput : {}, { id, name: (isObj(rawInput) && rawInput.name) || (provider.label || provider.id) })
    presets.push(normalizePreset(merged, provider, id, presets.length))
  }
  if (!presets.length) {
    const provider = getProvider(PROVIDER_ID) || list[0]
    if (!provider) throw new Error('没有可用的生图 Provider')
    const id = safePresetId(`preset-${provider.id}`) || newPresetId(used)
    presets.push(normalizePreset({ id, name: provider.label || provider.id }, provider, id, 0))
  }
  const activePresetId = (activeProvider && presets.find((p) => p.providerId === activeProvider)?.id) || presets[0].id
  return { presets, activePresetId }
}

export function normalizeConfig(raw) {
  const r = isObj(raw) ? raw : {}
  let presets = []
  const used = new Set()
  if (Array.isArray(r.presets)) {
    for (let i = 0; i < r.presets.length; i++) {
      const input = r.presets[i]
      if (!isObj(input)) continue
      const provider = getProvider(typeof input.providerId === 'string' ? input.providerId : '')
      if (!provider) continue
      let id = safePresetId(input.id) || newPresetId(used)
      if (used.has(id)) {
        let n = 2
        while (used.has(`${id}-${n}`)) n++
        id = `${id}-${n}`
      }
      used.add(id)
      presets.push(normalizePreset(Object.assign({}, input, { id }), provider, id, presets.length))
    }
  }
  let migratedActiveId = ''
  if (!presets.length) {
    const migrated = migratedPresets(r)
    presets = migrated.presets
    migratedActiveId = migrated.activePresetId || ''
  }
  let activePresetId = typeof r.activePresetId === 'string' && presets.some((p) => p.id === r.activePresetId)
    ? r.activePresetId
    : (migratedActiveId && presets.some((p) => p.id === migratedActiveId) ? migratedActiveId : presets[0].id)
  const activePreset = presets.find((p) => p.id === activePresetId) || presets[0]
  const caps = activeCapabilities(activePreset.providerId, activePreset.capabilities, { model: activePreset.model, modelProfile: activePreset.modelProfile })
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
    version: CONFIG_VERSION,
    remoteAccess: oneOf(r.remoteAccess, ['read-only', 'trusted-write'], 'read-only'),
    activePresetId,
    presets,
    defaults: {
      resolution: oneOf(def.resolution, caps.resolutions, defaultResolution),
      aspect: oneOf(def.aspect, caps.aspects, defaultAspect),
      outputFormat,
      background,
      watermark: typeof def.watermark === 'boolean' ? def.watermark : DEFAULT_GENERATION.watermark,
      responseFormat: oneOf(def.responseFormat, ['url', 'b64_json'], DEFAULT_GENERATION.responseFormat),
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

function findPresetIndex(presets, presetId) {
  if (!presetId) return -1
  return presets.findIndex((p) => p.id === presetId)
}

function upsertPreset(presets, input, provider, indexHint = -1) {
  const inputObj = isObj(input) ? input : {}
  const existingIndex = findPresetIndex(presets, safePresetId(inputObj.id))
  const existing = existingIndex >= 0 ? presets[existingIndex] : null
  const providerId = typeof inputObj.providerId === 'string' && inputObj.providerId ? inputObj.providerId : (existing?.providerId || provider.id)
  const effectiveProvider = getProvider(providerId)
  if (!effectiveProvider) throw Object.assign(new Error(`未知 Provider：${providerId}`), { status: 400 })
  const used = new Set(presets.map((p) => p.id))
  const id = existing ? existing.id : (safePresetId(inputObj.id) || newPresetId(used))
  if (!existing || existing.providerId !== providerId) {
    const base = existing ? Object.assign({}, existing) : { id, providerId, name: `${effectiveProvider.label || providerId} 预设` }
    if (!existing || inputObj.providerId) {
      base.providerId = providerId
      if (!existing) base.id = id
    }
    const merged = Object.assign({}, base, inputObj, { id, providerId })
    if (!existing && inputObj.apiKeyEnv === undefined) merged.apiKeyEnv = dedicatedEnvName(id)
    if (existing && existing.providerId !== providerId) {
      if (!inputObj.apiKey) merged.apiKey = ''
      if (inputObj.apiKeyEnv === undefined) merged.apiKeyEnv = dedicatedEnvName(id)
    }
    if (inputObj.clearKey === true) merged.apiKey = ''
    const normalized = normalizePreset(merged, effectiveProvider, id, existingIndex >= 0 ? existingIndex : (indexHint >= 0 ? indexHint : presets.length))
    if (existingIndex >= 0) presets[existingIndex] = normalized
    else presets.push(normalized)
    return normalized
  }
  const merged = Object.assign({}, existing, inputObj, { id, providerId })
  if (!inputObj.apiKey) merged.apiKey = existing.apiKey
  if (inputObj.clearKey === true) merged.apiKey = ''
  const normalized = normalizePreset(merged, effectiveProvider, id, existingIndex)
  presets[existingIndex] = normalized
  return normalized
}

function legacyProviderPatch(next, r) {
  const rawProviders = isObj(r.providers) ? r.providers : null
  if (!rawProviders) return
  for (const [providerId, input] of Object.entries(rawProviders)) {
    if (!isObj(input)) continue
    const provider = getProvider(providerId)
    if (!provider) continue
    let existing = next.presets.find((p) => p.providerId === providerId && (r.activeProvider === providerId ? p.id === next.activePresetId : false))
      || next.presets.find((p) => p.providerId === providerId)
    const target = existing || next.presets.find((p) => p.id === `preset-${providerId}`) || null
    const patchInput = Object.assign({}, input)
    if (target) patchInput.id = target.id
    else patchInput.id = `preset-${providerId}`
    if (patchInput.name === undefined && !target) patchInput.name = provider.label || providerId
    if (patchInput.providerId === undefined) patchInput.providerId = providerId
    if (r.clearKey === true && (r.clearKeyProvider === providerId || (!r.clearKeyProvider && r.activeProvider === providerId))) patchInput.clearKey = true
    upsertPreset(next.presets, patchInput, provider)
  }
}

/**
 * 把 patch 应用到当前配置（不落盘），供保存与测试校验共用。
 * 新格式：{ activePresetId, presets, removePresetIds, defaults }；同时兼容旧版 providers / activeProvider 补丁用于迁移与备份导入。
 */
export function applyConfigPatch(current, patch) {
  const r = isObj(patch) ? patch : {}
  const next = normalizeConfig(clone(current))
  const presets = next.presets.slice()
  let activePresetId = next.activePresetId

  if (!Array.isArray(r.presets) && isObj(r.providers)) {
    legacyProviderPatch({ presets, activePresetId, defaults: next.defaults }, r)
    if (typeof r.activeProvider === 'string') {
      const hit = presets.find((p) => p.providerId === r.activeProvider)
      if (hit) activePresetId = hit.id
    }
  } else {
    if (Array.isArray(r.removePresetIds)) {
      const remove = new Set(r.removePresetIds.filter((id) => typeof id === 'string'))
      for (let i = presets.length - 1; i >= 0; i--) {
        if (remove.has(presets[i].id)) presets.splice(i, 1)
      }
      if (!presets.length) throw Object.assign(new Error('至少保留一个模型预设'), { status: 400 })
    }
    if (Array.isArray(r.presets)) {
      for (const input of r.presets) {
        if (!isObj(input)) continue
        const providerId = typeof input.providerId === 'string' && input.providerId
          ? input.providerId
          : (presets.find((p) => p.id === safePresetId(input.id))?.providerId || PROVIDER_ID)
        const provider = getProvider(providerId)
        if (!provider) throw Object.assign(new Error(`未知 Provider：${providerId}`), { status: 400 })
        if (input.providerId === undefined) input.providerId = providerId
        upsertPreset(presets, input, provider)
      }
    }
  }

  if ((r.clearKey === true || r.clearKeyProvider) && !isObj(r.providers)) {
    const clearId = r.clearKeyProvider
    const target = presets.find((p) => p.id === safePresetId(clearId)) || presets.find((p) => p.id === activePresetId)
    if (target && r.clearKey === true) target.apiKey = ''
  }

  if (Array.isArray(r.removePresetIds) && !presets.length) throw Object.assign(new Error('至少保留一个模型预设'), { status: 400 })
  if (typeof r.activePresetId === 'string' && presets.some((p) => p.id === r.activePresetId)) activePresetId = r.activePresetId
  if (!presets.some((p) => p.id === activePresetId)) activePresetId = presets[0]?.id || ''
  const defaults = Object.assign({}, next.defaults)
  if (isObj(r.defaults)) {
    for (const key of Object.keys(DEFAULT_GENERATION)) {
      if (Object.hasOwn(r.defaults, key)) defaults[key] = r.defaults[key]
    }
  }
  // remoteAccess 只允许手工改 config.json；HTTP / 补丁无法提权，迁移时保留现有值。
  return normalizeConfig({ version: CONFIG_VERSION, remoteAccess: next.remoteAccess, activePresetId, presets, defaults })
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

/** 按 id 解析预设；省略 id 时使用 activePresetId。显式传入未知 id 报错，避免误用默认模型。 */
export function resolvePreset(cfg = cache, presetId = '', env = process.env) {
  const presets = Array.isArray(cfg?.presets) ? cfg.presets : []
  const requested = typeof presetId === 'string' ? presetId.trim() : ''
  let preset = null
  if (requested) {
    preset = presets.find((p) => p.id === requested) || null
    if (!preset) throw Object.assign(new Error(`模型预设不存在：${requested}`), { status: 400 })
  } else {
    const activeId = typeof cfg?.activePresetId === 'string' ? cfg.activePresetId : ''
    preset = presets.find((p) => p.id === activeId) || presets[0] || null
  }
  if (!preset) throw Object.assign(new Error('没有可用的模型预设，请先在设置中配置'), { status: 400 })
  const provider = getProvider(preset.providerId)
  if (!provider) throw Object.assign(new Error(`未知的 Provider：${preset.providerId}`), { status: 400 })
  const providerCfg = resolveProviderConfig(preset, env)
  return {
    preset,
    presetId: preset.id,
    presetName: preset.name,
    providerId: preset.providerId,
    provider,
    providerCfg,
    caps: capabilitiesOf(provider, preset.capabilities, { model: providerCfg.model, modelProfile: providerCfg.modelProfile }),
  }
}

export function activeApiKeyEnv(cfg = cache, presetId = '') {
  const presets = Array.isArray(cfg?.presets) ? cfg.presets : []
  const id = typeof presetId === 'string' && presetId.trim() ? presetId.trim() : (cfg?.activePresetId || '')
  const p = presets.find((row) => row.id === id) || presets[0]
  return p?.apiKeyEnv || DEFAULT_API_KEY_ENV
}

/** 所有需要刷新 DSH 凭据的引用名。 */
export function credentialEnvNames(cfg = cache) {
  const names = new Set()
  for (const p of Array.isArray(cfg?.presets) ? cfg.presets : []) {
    if (typeof p.apiKeyEnv === 'string' && p.apiKeyEnv.trim()) names.add(p.apiKeyEnv.trim())
  }
  if (!names.size) names.add(DEFAULT_API_KEY_ENV)
  return [...names]
}

export function publicConfig(cfg = cache, env = process.env) {
  const out = clone(cfg)
  out.presets = (Array.isArray(out.presets) ? out.presets : []).map((p) => {
    const resolved = resolveProviderKey(p, env)
    p.apiKey = ''
    p.keySource = resolved.source
    p.hasKey = resolved.key !== ''
    p.keyHint = resolved.key === '' ? '' : `••••${resolved.key.slice(-4)}`
    const provider = getProvider(p.providerId)
    if (provider) {
      p.capabilitiesResolved = capabilitiesOf(provider, p.capabilities || null, { model: p.model, modelProfile: p.modelProfile || '' })
      const pricing = typeof provider.pricingFor === 'function'
        ? provider.pricingFor(p.model, p.modelProfile || '')
        : (isObj(provider.pricing) ? provider.pricing : null)
      if (pricing) {
        p.pricingResolved = {
          currency: typeof pricing.currency === 'string' ? pricing.currency : 'CNY',
          inputPerImage: Number.isFinite(Number(pricing.inputPerImage)) ? Number(pricing.inputPerImage) : 0,
          inputFreePerRequest: Math.max(0, Math.floor(Number(pricing.inputFreePerRequest) || 0)),
          perImage: Number(pricing.perImage) > 0 ? Number(pricing.perImage) : null,
          outputByPixels: Array.isArray(pricing.outputByPixels)
            ? pricing.outputByPixels.map((row) => ({ maxPixels: Number(row.maxPixels), price: Number(row.price) }))
            : null,
          updatedAt: typeof pricing.updatedAt === 'string' ? pricing.updatedAt : '',
        }
      }
    }
    return p
  })
  return out
}

/** 校验指定（默认当前 active）预设；返回问题列表。Provider 专属字段交给 Provider 自己校验。 */
export function validateConfig(cfg = cache, env = process.env, presetId = '') {
  const errors = []
  let target
  try { target = resolvePreset(cfg, presetId, env) } catch (e) { return [String(e?.message || e)] }
  const { preset, provider, providerCfg, caps } = target
  const defaults = isObj(cfg?.defaults) ? cfg.defaults : {}
  if (defaults.resolution && !caps.resolutions.includes(defaults.resolution)) errors.push('默认分辨率不合法')
  if (defaults.aspect && !caps.aspects.includes(defaults.aspect)) errors.push('默认画幅不合法')
  if (defaults.outputFormat && !caps.outputFormats.includes(defaults.outputFormat)) errors.push('默认输出格式不合法')
  if (defaults.background && !caps.backgrounds.includes(defaults.background)) errors.push('默认背景类型不合法')
  if (defaults.background === 'transparent' && defaults.outputFormat && defaults.outputFormat !== 'png') {
    errors.push('透明背景必须使用 PNG 格式')
  }
  if (defaults.responseFormat && !['url', 'b64_json'].includes(defaults.responseFormat)) {
    errors.push('默认返回方式不合法')
  }
  if (typeof provider.validateConfig === 'function') {
    const own = provider.validateConfig(providerCfg, { ...defaults })
    if (Array.isArray(own)) errors.push(...own)
  } else {
    const defs = providerDefaults(provider)
    if (Object.hasOwn(defs, 'baseUrl')) {
      if (!providerCfg.baseUrl) errors.push('缺少 Base URL')
      else {
        try {
          const u = new URL(providerCfg.baseUrl)
          if (!/^https?:$/.test(u.protocol)) errors.push('Base URL 必须使用 http 或 https')
        } catch { errors.push('Base URL 格式不正确') }
      }
    }
    if (Object.hasOwn(defs, 'model') && !providerCfg.model) errors.push('缺少 Model ID')
    if ((Object.hasOwn(defs, 'apiKey') || Object.hasOwn(defs, 'apiKeyEnv')) && !resolveProviderKey(preset, env).key) {
      errors.push('请先填写 API Key（或设置环境变量 ' + (preset.apiKeyEnv || DEFAULT_API_KEY_ENV) + '）')
    }
  }
  return errors
}

export const __test = { DEFAULT_GENERATION, dedicatedEnvName, newPresetId, normalizeCapabilityOverride }
