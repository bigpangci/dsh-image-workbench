/**
 * 生图模型预设配置与默认生成参数。
 *
 * 配置文件：<DSH_HOME>/image-studio/workbench/config.json
 * API Key 只在 Host 侧保存和读取；/config 返回时只给脱敏尾号。
 *
 * v3 配置：accounts 保存供应商账号（共享 Base URL / Key / 超时 / 并发），
 * presets 保存模型选项（accountId + Model ID / 模型档案 + 能力与价格覆盖），
 * activePresetId 决定默认模型选项。
 * 旧版 v2（presets 内嵌完整 Provider 配置）与 v1（activeProvider + providers）在读取 / 备份恢复时自动迁移。
 */
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

import { getResolvedCredential } from './credentials.js'
import { configPath, ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'
import { getProvider, listProviders } from './providers/registry.js'

export const CONFIG_VERSION = 3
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
export function newAccountId(used = new Set()) {
  for (let i = 0; i < 20; i++) {
    const id = `account-${randomBytes(5).toString('hex')}`
    if (!used.has(id)) return id
  }
  return `account-${Date.now().toString(36)}`
}
export function dedicatedEnvName(id) {
  const safe = String(id || '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()
  return `IWB_PRESET_${safe || 'MODEL'}`.slice(0, 80)
}
export function dedicatedAccountEnvName(id) {
  const safe = String(id || '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()
  return `IWB_ACCOUNT_${safe || 'PROVIDER'}`.slice(0, 80)
}

// 模型级配置键；其余 Provider 默认字段归供应商账号共享。
const MODEL_CONFIG_KEYS = new Set(['model', 'modelProfile', 'pricePerImage', 'priceCurrency'])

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

function pickProviderDefaults(provider, includeModel) {
  const defs = providerDefaults(provider)
  const out = {}
  for (const [key, value] of Object.entries(defs)) {
    if (MODEL_CONFIG_KEYS.has(key) === includeModel) out[key] = value
  }
  return out
}

function providerAccountDefaults(provider) { return pickProviderDefaults(provider, false) }
function providerModelDefaults(provider) { return pickProviderDefaults(provider, true) }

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

function normalizeFields(defs, limits, raw) {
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
      const lim = isObj(limits) && isObj(limits[key]) ? limits[key] : {}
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

function normalizeProviderConfig(provider, raw) {
  return normalizeFields(providerDefaults(provider), isObj(provider?.configLimits) ? provider.configLimits : {}, raw)
}

function normalizeAccountConfig(provider, raw) {
  return normalizeFields(providerAccountDefaults(provider), isObj(provider?.configLimits) ? provider.configLimits : {}, raw)
}

function normalizeModelConfig(provider, raw) {
  return normalizeFields(providerModelDefaults(provider), isObj(provider?.configLimits) ? provider.configLimits : {}, raw)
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

function normalizeAccount(raw, provider, id, index = 0) {
  const input = isObj(raw) ? raw : {}
  const cfg = normalizeAccountConfig(provider, input)
  const fallbackName = provider?.label || provider?.id || '生图供应商'
  const name = str(input.name, 80).trim() || (index > 0 ? `${fallbackName} 账号 ${index + 1}` : fallbackName)
  return { id, name, providerId: provider.id, ...cfg }
}

function normalizeModelPreset(raw, provider, id, account, index = 0) {
  const input = isObj(raw) ? raw : {}
  const cfg = normalizeModelConfig(provider, input)
  const fallbackName = provider?.label || provider?.id || '生图模型'
  const name = str(input.name, 80).trim() || (index > 0 ? `${fallbackName} 模型 ${index + 1}` : fallbackName)
  return {
    id,
    name,
    accountId: account.id,
    providerId: provider.id,
    ...cfg,
    capabilities: normalizeCapabilityOverride(input.capabilities, provider, { model: cfg.model, modelProfile: cfg.modelProfile }),
  }
}

/** 运行期把账号级配置投影到模型预设上；现有引擎 / 前端可继续读取 preset 上的连接字段。 */
function projectAccountToPreset(preset, account) {
  const projected = { ...preset, accountId: account.id, providerId: account.providerId }
  for (const [key, value] of Object.entries(account)) {
    if (key === 'id' || key === 'name' || key === 'providerId') continue
    projected[key] = value
  }
  return projected
}

function accountSignature(providerId, cfg) {
  return JSON.stringify([providerId, ...Object.keys(cfg).sort().map((key) => [key, cfg[key]])])
}

function uniqueId(base, used, next) {
  let id = safePresetId(base) || next(used)
  if (!used.has(id)) return id
  let n = 2
  while (used.has(`${id}-${n}`)) n++
  return `${id}-${n}`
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
  const rawPresets = Array.isArray(r.presets) ? r.presets.filter(isObj) : []
  const migrated = (!rawPresets.length && isObj(r.providers)) ? migratedPresets(r) : null
  const presetInputs = rawPresets.length ? rawPresets : (migrated ? migrated.presets : [])
  const accounts = []
  const usedAccounts = new Set()
  const addAccount = (input, provider, baseName = '') => {
    const source = isObj(input) ? input : {}
    const id = uniqueId(source.id || `account-${provider.id}`, usedAccounts, newAccountId)
    usedAccounts.add(id)
    const account = normalizeAccount(
      Object.assign({}, source, { id, name: source.name || baseName || provider.label || provider.id }),
      provider,
      id,
      accounts.length,
    )
    accounts.push(account)
    return account
  }
  if (Array.isArray(r.accounts)) {
    for (const input of r.accounts) {
      if (!isObj(input)) continue
      const provider = getProvider(typeof input.providerId === 'string' ? input.providerId : '')
      if (!provider) continue
      const id = uniqueId(input.id || `account-${provider.id}`, usedAccounts, newAccountId)
      usedAccounts.add(id)
      accounts.push(normalizeAccount(Object.assign({}, input, { id }), provider, id, accounts.length))
    }
  }
  const findAccountByInput = (provider, input) => {
    const cfg = normalizeAccountConfig(provider, input)
    const sig = accountSignature(provider.id, cfg)
    return accounts.find((account) => {
      const accountProvider = getProvider(account.providerId)
      return accountProvider && accountSignature(account.providerId, normalizeAccountConfig(accountProvider, account)) === sig
    }) || null
  }
  const ensureAccount = (input, provider) => {
    if (isObj(input) && typeof input.accountId === 'string' && input.accountId) {
      const hit = accounts.find((account) => account.id === input.accountId)
      if (hit) return hit
    }
    return findAccountByInput(provider, input || {}) || addAccount(input || {}, provider)
  }
  const presets = []
  const usedPresets = new Set()
  for (const input of presetInputs) {
    const accountHint = typeof input.accountId === 'string' && input.accountId
      ? accounts.find((account) => account.id === input.accountId)
      : null
    const providerId = typeof input.providerId === 'string' && input.providerId
      ? input.providerId
      : (accountHint?.providerId || '')
    const provider = getProvider(providerId)
    if (!provider) continue
    const account = ensureAccount(input, provider)
    let id = safePresetId(input.id) || newPresetId(usedPresets)
    if (usedPresets.has(id)) {
      let n = 2
      while (usedPresets.has(`${id}-${n}`)) n++
      id = `${id}-${n}`
    }
    usedPresets.add(id)
    const model = normalizeModelPreset(Object.assign({}, input, { id }), provider, id, account, presets.length)
    presets.push(projectAccountToPreset(model, account))
  }
  if (!presets.length) {
    const fallbackProvider = getProvider(PROVIDER_ID) || getProvider((listProviders()[0] || {}).id || '') || null
    if (fallbackProvider) {
      const account = accounts[0] || addAccount({ name: fallbackProvider.label || fallbackProvider.id }, fallbackProvider)
      const id = uniqueId(`preset-${account.id}`, new Set(), newPresetId)
      const model = normalizeModelPreset({}, fallbackProvider, id, account, 0)
      presets.push(projectAccountToPreset(model, account))
    }
  }
  let migratedActiveId = migrated?.activePresetId || ''
  let activePresetId = typeof r.activePresetId === 'string' && presets.some((p) => p.id === r.activePresetId)
    ? r.activePresetId
    : (migratedActiveId && presets.some((p) => p.id === migratedActiveId) ? migratedActiveId : (presets[0] ? presets[0].id : ''))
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
    accounts,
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

function accountFieldsOfInput(input, provider) {
  const source = isObj(input) ? input : {}
  const defs = providerAccountDefaults(provider)
  const out = {}
  for (const key of Object.keys(defs)) {
    if (Object.hasOwn(source, key) && key !== 'apiKey') out[key] = source[key]
  }
  if (Object.hasOwn(source, 'apiKey')) out.apiKey = source.apiKey
  return out
}

function hasAccountPatch(input, provider) {
  const source = isObj(input) ? input : {}
  if (source.clearKey === true) return true
  const defs = providerAccountDefaults(provider)
  return Object.keys(defs).some((key) => Object.hasOwn(source, key))
}

function upsertAccount(accounts, input, provider, idHint = '') {
  const source = isObj(input) ? input : {}
  const wantedId = safePresetId(idHint) || safePresetId(source.id)
  const existingIndex = wantedId ? accounts.findIndex((a) => a.id === wantedId) : -1
  const existing = existingIndex >= 0 ? accounts[existingIndex] : null
  const used = new Set(accounts.map((a) => a.id))
  const id = existing ? existing.id : uniqueId(source.id || `account-${provider.id}`, used, newAccountId)
  const providerChanged = !!existing && existing.providerId !== provider.id
  const base = existing && !providerChanged
    ? existing
    : { id, providerId: provider.id, name: source.name || existing?.name || provider.label || provider.id }
  const merged = Object.assign({}, base, accountFieldsOfInput(source, provider), { id, providerId: provider.id })
  if (!existing || providerChanged) {
    if (!source.name) merged.name = existing?.name || provider.label || provider.id
    if (source.apiKeyEnv === undefined) merged.apiKeyEnv = dedicatedAccountEnvName(id)
    if (providerChanged && !source.apiKey) merged.apiKey = ''
  }
  if (source.clearKey === true) merged.apiKey = ''
  else if (typeof source.apiKey === 'string' && source.apiKey.trim() !== '') merged.apiKey = source.apiKey.trim()
  else merged.apiKey = existing && !providerChanged ? existing.apiKey : ''
  const normalized = normalizeAccount(merged, provider, id, existingIndex >= 0 ? existingIndex : accounts.length)
  if (existingIndex >= 0) accounts[existingIndex] = normalized
  else accounts.push(normalized)
  return normalized
}

function upsertModelPreset(accounts, presets, input, account, provider, idHint = '') {
  const source = isObj(input) ? input : {}
  const wantedId = safePresetId(idHint) || safePresetId(source.id)
  const existingIndex = wantedId ? presets.findIndex((p) => p.id === wantedId) : -1
  const existing = existingIndex >= 0 ? presets[existingIndex] : null
  const used = new Set(presets.map((p) => p.id))
  const id = existing ? existing.id : uniqueId(source.id || `preset-${account.id}`, used, newPresetId)
  const merged = Object.assign({}, existing || {}, source, { id, accountId: account.id, providerId: provider.id })
  const model = normalizeModelPreset(merged, provider, id, account, existingIndex >= 0 ? existingIndex : presets.length)
  const projected = projectAccountToPreset(model, account)
  if (existingIndex >= 0) presets[existingIndex] = projected
  else presets.push(projected)
  return projected
}

function applyLegacyProviderPatch(accounts, presets, r) {
  const rawProviders = isObj(r.providers) ? r.providers : null
  if (!rawProviders) return
  for (const [providerId, input] of Object.entries(rawProviders)) {
    if (!isObj(input)) continue
    const provider = getProvider(providerId)
    if (!provider) continue
    let existing = presets.find((p) => p.providerId === providerId && (r.activeProvider === providerId ? p.id === r.activePresetId : false))
      || presets.find((p) => p.providerId === providerId)
    const target = existing || presets.find((p) => p.id === `preset-${providerId}`) || null
    const patchInput = Object.assign({}, input)
    if (target) patchInput.id = target.id
    else patchInput.id = `preset-${providerId}`
    if (patchInput.name === undefined && !target) patchInput.name = provider.label || providerId
    if (patchInput.providerId === undefined) patchInput.providerId = providerId
    if (patchInput.apiKeyEnv === undefined && !target) patchInput.apiKeyEnv = dedicatedEnvName(patchInput.id)
    if (r.clearKey === true && (r.clearKeyProvider === providerId || (!r.clearKeyProvider && r.activeProvider === providerId))) patchInput.clearKey = true
    const account = target?.accountId
      ? upsertAccount(accounts, patchInput, provider, target.accountId)
      : upsertAccount(accounts, patchInput, provider)
    upsertModelPreset(accounts, presets, patchInput, account, provider, target?.id || patchInput.id)
  }
}

/**
 * 把 patch 应用到当前配置（不落盘），供保存与测试校验共用。
 * 新格式：{ activePresetId, accounts, removeAccountIds, presets, removePresetIds, defaults }；
 * 同时兼容旧版 providers / activeProvider 与内嵌完整 Provider 配置的 presets 补丁。
 */
export function applyConfigPatch(current, patch) {
  const r = isObj(patch) ? patch : {}
  const next = normalizeConfig(clone(current))
  const accounts = next.accounts.slice()
  const presets = next.presets.slice()
  let activePresetId = next.activePresetId

  if (!Array.isArray(r.presets) && !Array.isArray(r.accounts) && isObj(r.providers)) {
    applyLegacyProviderPatch(accounts, presets, r)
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
    }
    if (Array.isArray(r.removeAccountIds)) {
      const remove = new Set(r.removeAccountIds.filter((id) => typeof id === 'string'))
      for (let i = accounts.length - 1; i >= 0; i--) {
        if (remove.has(accounts[i].id)) accounts.splice(i, 1)
      }
    }
    if (Array.isArray(r.accounts)) {
      for (const input of r.accounts) {
        if (!isObj(input)) continue
        const providerId = typeof input.providerId === 'string' && input.providerId ? input.providerId : PROVIDER_ID
        const provider = getProvider(providerId)
        if (!provider) throw Object.assign(new Error(`未知 Provider：${providerId}`), { status: 400 })
        upsertAccount(accounts, input, provider)
      }
    }
    if (Array.isArray(r.presets)) {
      for (const input of r.presets) {
        if (!isObj(input)) continue
        const existing = presets.find((p) => p.id === safePresetId(input.id)) || null
        const accountId = (typeof input.accountId === 'string' && input.accountId) || existing?.accountId || ''
        let account = accountId ? accounts.find((a) => a.id === accountId) || null : null
        const providerId = (typeof input.providerId === 'string' && input.providerId) || account?.providerId || existing?.providerId || PROVIDER_ID
        const provider = getProvider(providerId)
        if (!provider) throw Object.assign(new Error(`未知 Provider：${providerId}`), { status: 400 })
        const hasOwnAccount = hasAccountPatch(input, provider)
        const legacyInput = !account || account.providerId !== provider.id
        if (legacyInput) {
          const presetId = existing ? existing.id : (safePresetId(input.id) || newPresetId(new Set(presets.map((p) => p.id))))
          const patchInput = Object.assign({}, input, { providerId })
          if (patchInput.apiKeyEnv === undefined && !Array.isArray(r.accounts) && !existing) {
            patchInput.apiKeyEnv = dedicatedEnvName(presetId)
          }
          account = existing?.accountId
            ? upsertAccount(accounts, patchInput, provider, existing.accountId)
            : upsertAccount(accounts, patchInput, provider)
        } else if (hasOwnAccount) {
          account = upsertAccount(accounts, input, provider, account.id)
        }
        upsertModelPreset(accounts, presets, input, account, provider, existing?.id)
      }
    }
  }

  if ((r.clearKey === true || r.clearKeyProvider) && !isObj(r.providers)) {
    const clearId = r.clearKeyProvider
    const target = presets.find((p) => p.id === safePresetId(clearId)) || presets.find((p) => p.id === activePresetId)
    if (target && r.clearKey === true) {
      const account = accounts.find((a) => a.id === target.accountId)
      if (account) account.apiKey = ''
    }
  }

  if (Array.isArray(r.removePresetIds) && !presets.length) throw Object.assign(new Error('至少保留一个模型预设'), { status: 400 })
  const accountIds = new Set(accounts.map((a) => a.id))
  for (const preset of presets) {
    if (!accountIds.has(preset.accountId)) {
      throw Object.assign(new Error('仍有模型预设使用被删除的供应商账号'), { status: 400 })
    }
  }
  if (!presets.length) throw Object.assign(new Error('至少保留一个模型预设'), { status: 400 })
  if (typeof r.activePresetId === 'string' && presets.some((p) => p.id === r.activePresetId)) activePresetId = r.activePresetId
  if (!presets.some((p) => p.id === activePresetId)) activePresetId = presets[0]?.id || ''
  const defaults = Object.assign({}, next.defaults)
  if (isObj(r.defaults)) {
    for (const key of Object.keys(DEFAULT_GENERATION)) {
      if (Object.hasOwn(r.defaults, key)) defaults[key] = r.defaults[key]
    }
  }
  // remoteAccess 只允许手工改 config.json；HTTP / 补丁无法提权，迁移时保留现有值。
  return normalizeConfig({ version: CONFIG_VERSION, remoteAccess: next.remoteAccess, activePresetId, accounts, presets, defaults })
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
  for (const account of Array.isArray(cfg?.accounts) ? cfg.accounts : []) {
    if (typeof account.apiKeyEnv === 'string' && account.apiKeyEnv.trim()) names.add(account.apiKeyEnv.trim())
  }
  for (const p of Array.isArray(cfg?.presets) ? cfg.presets : []) {
    if (typeof p.apiKeyEnv === 'string' && p.apiKeyEnv.trim()) names.add(p.apiKeyEnv.trim())
  }
  if (!names.size) names.add(DEFAULT_API_KEY_ENV)
  return [...names]
}

export function publicConfig(cfg = cache, env = process.env) {
  const out = clone(cfg)
  const accountNames = new Map()
  out.accounts = (Array.isArray(out.accounts) ? out.accounts : []).map((account) => {
    const resolved = resolveProviderKey(account, env)
    account.apiKey = ''
    account.keySource = resolved.source
    account.hasKey = resolved.key !== ''
    account.keyHint = resolved.key === '' ? '' : `••••${resolved.key.slice(-4)}`
    account.modelCount = (Array.isArray(out.presets) ? out.presets : []).filter((p) => p.accountId === account.id).length
    accountNames.set(account.id, account.name)
    return account
  })
  out.presets = (Array.isArray(out.presets) ? out.presets : []).map((p) => {
    const resolved = resolveProviderKey(p, env)
    p.apiKey = ''
    p.keySource = resolved.source
    p.hasKey = resolved.key !== ''
    p.keyHint = resolved.key === '' ? '' : `••••${resolved.key.slice(-4)}`
    p.accountName = accountNames.get(p.accountId) || ''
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
