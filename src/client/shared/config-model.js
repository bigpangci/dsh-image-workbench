// Provider 预设 / 存储配置草稿转换（纯函数）。
import { ASPECTS, RESOLUTIONS } from './constants.js'

/** 面向界面的模型预设名称：优先用户填写的名称，其次模型名，最后才退回预设 ID。 */
function presetDisplayName(p) {
  if (!p) return ''
  const name = typeof p.name === 'string' ? p.name.trim() : ''
  if (name) return name
  const model = typeof p.model === 'string' ? p.model.trim() : ''
  return model || (p.id ? String(p.id) : '')
}

const PROVIDER_FIELD_LABELS = {
  baseUrl: 'Base URL',
  model: 'Model ID',
  modelProfile: '模型档案（可选）',
  apiKeyEnv: 'API Key 环境变量 / 凭据名',
  timeoutSec: '超时（秒）',
  downloadTimeoutSec: '结果图下载超时（秒）',
  retry: '失败重试次数',
  concurrency: '并发请求数',
  pricePerImage: '单张价格（用于预算估算）',
  priceCurrency: '价格币种',
}

const PROVIDER_FIELD_HINTS = {
  baseUrl: '接口基础地址；可填官方端点或自定义 / 代理网关地址',
  model: '填写服务商模型 ID，或服务商要求的接入点 / 模型标识',
  modelProfile: '可选模型档案；留空按 Model ID 自动识别，ep- 接入点建议显式选择',
  apiKeyEnv: 'DSH 凭据存储中的引用名或本地环境变量名',
  timeoutSec: '单次请求超时时间',
  downloadTimeoutSec: '生成完成后下载结果图的预算（10–600 秒）；超时不会退费，但可在历史里重试下载',
  retry: '仅对 429 / 5xx 等可重试错误生效；网络超时可能已扣费',
  concurrency: '多张生成时同时请求的数量',
  pricePerImage: '填 0 使用 Provider 官方静态价格（含参考图 / 像素档位计费）；填 >0 使用人工单张总价覆盖（按张数估算，不叠加参考图费用）',
  priceCurrency: '预算与消费统计使用的币种，默认 CNY；与单价币种一致时才会按金额拦截',
}

function capabilityList(base, value) {
  if (!Array.isArray(base) || !Array.isArray(value)) return null
  const allowed = new Set(base)
  const list = value.filter(function (v) { return typeof v === 'string' && allowed.has(v) })
  return list.length ? list : null
}

function effectiveCapabilities(baseCap, override) {
  const base = Object.assign({}, baseCap || {})
  if (!override || typeof override !== 'object') return base
  const out = Object.assign({}, base)
  ;['resolutions', 'aspects', 'outputFormats', 'backgrounds'].forEach(function (key) {
    const list = capabilityList(base[key], override[key])
    if (list) out[key] = list
  })
  if (typeof override.supportsTransparent === 'boolean') {
    out.supportsTransparent = base.supportsTransparent !== false && override.supportsTransparent !== false
  }
  if (out.supportsTransparent === false && Array.isArray(out.backgrounds)) {
    const filtered = out.backgrounds.filter(function (b) { return b !== 'transparent' })
    out.backgrounds = filtered.length ? filtered : ['opaque']
  }
  ;['maxRefs', 'maxImagesPerRequest', 'maxImageMB'].forEach(function (key) {
    const n = Number(override[key])
    const baseN = Number(base[key])
    if (Number.isFinite(n) && n > 0) out[key] = Number.isFinite(baseN) && baseN > 0 ? Math.min(baseN, Math.round(n)) : Math.round(n)
  })
  return out
}

function capabilityOverridesOf(preset) {
  const cap = preset && preset.capabilities && typeof preset.capabilities === 'object' ? preset.capabilities : {}
  return {
    resolutions: Array.isArray(cap.resolutions) ? cap.resolutions.join(', ') : '',
    aspects: Array.isArray(cap.aspects) ? cap.aspects.join(', ') : '',
    outputFormats: Array.isArray(cap.outputFormats) ? cap.outputFormats.join(', ') : '',
    backgrounds: Array.isArray(cap.backgrounds) ? cap.backgrounds.join(', ') : '',
    supportsTransparent: typeof cap.supportsTransparent === 'boolean' ? (cap.supportsTransparent ? '1' : '0') : '',
    maxRefs: cap.maxRefs !== undefined && cap.maxRefs !== null ? String(cap.maxRefs) : '',
    maxImagesPerRequest: cap.maxImagesPerRequest !== undefined && cap.maxImagesPerRequest !== null ? String(cap.maxImagesPerRequest) : '',
  }
}

function capabilityPatchOfDraft(d) {
  const src = (d && d.capabilityOverrides) || {}
  const out = {}
  const split = function (v) {
    return String(v || '').split(/[,，\s]+/).map(function (x) { return x.trim() }).filter(Boolean)
  }
  ;['resolutions', 'aspects', 'outputFormats', 'backgrounds'].forEach(function (key) {
    const list = split(src[key])
    if (list.length) out[key] = list
  })
  if (src.supportsTransparent === '1') out.supportsTransparent = true
  else if (src.supportsTransparent === '0') out.supportsTransparent = false
  ;['maxRefs', 'maxImagesPerRequest'].forEach(function (key) {
    if (String(src[key] ?? '').trim() === '') return
    const n = Math.round(Number(src[key]))
    if (Number.isFinite(n) && n > 0) out[key] = n
  })
  return out
}

const MODEL_ONLY_KEYS = ['model', 'modelProfile', 'pricePerImage', 'priceCurrency']

function accountConfigKeys(desc) {
  const defs = (desc && desc.defaults) || {}
  return Object.keys(defs).filter(function (key) { return MODEL_ONLY_KEYS.indexOf(key) < 0 && key !== 'apiKey' })
}

function modelConfigKeys(desc) {
  const defs = (desc && desc.defaults) || {}
  return Object.keys(defs).filter(function (key) { return MODEL_ONLY_KEYS.indexOf(key) >= 0 })
}

function accountDraftConfig(cfg, account, desc) {
  const a = account || {}
  const providerDefaults = (desc && desc.defaults) || {}
  const configValues = {}
  accountConfigKeys(desc).forEach(function (key) {
    let value = a[key]
    if (value === undefined || value === null) value = providerDefaults[key]
    configValues[key] = value
  })
  return {
    id: a.id || '',
    name: a.name || (desc && desc.label) || '新供应商账号',
    providerId: a.providerId || (desc && desc.id) || 'ark-seedream',
    configValues: configValues,
    apiKey: '',
    hasKey: !!a.hasKey,
    keySource: a.keySource || 'none',
    keyHint: a.keyHint || '',
    clearKey: false,
    modelCount: Number(a.modelCount) || 0,
  }
}

function accountConfigPatch(d, desc) {
  const out = providerConfigPatch(d, desc)
  return Object.assign({}, out, {
    id: d && d.id ? d.id : '',
    name: d && typeof d.name === 'string' ? d.name.trim() : '',
    providerId: d && d.providerId ? d.providerId : 'ark-seedream',
  })
}

function newAccountDraft(id, providerId, desc) {
  return accountDraftConfig({}, { id: id, name: '新供应商账号', providerId: providerId || 'ark-seedream', hasKey: false, keySource: 'none', keyHint: '' }, desc)
}

function modelDraftConfig(cfg, preset, desc, account) {
  const draft = presetDraftConfig(cfg, preset, desc)
  const providerDefaults = (desc && desc.defaults) || {}
  const modelValues = {}
  modelConfigKeys(desc).forEach(function (key) {
    let value = preset && preset[key]
    if (value === undefined || value === null) value = providerDefaults[key]
    modelValues[key] = value
  })
  draft.accountId = (preset && preset.accountId) || (account && account.id) || ''
  draft.accountName = (account && account.name) || (preset && preset.accountName) || ''
  draft.configValues = modelValues
  draft.apiKey = ''
  draft.clearKey = false
  draft.hasKey = account ? !!account.hasKey : !!draft.hasKey
  draft.keySource = account ? (account.keySource || 'none') : (draft.keySource || 'none')
  draft.keyHint = account ? (account.keyHint || '') : (draft.keyHint || '')
  return draft
}

function newModelDraft(id, account, desc, cfg) {
  const providerId = (account && account.providerId) || (desc && desc.id) || 'ark-seedream'
  const modelDefault = ((desc && desc.defaults) || {}).model || ''
  const draft = modelDraftConfig(cfg, {
    id: id,
    name: '新模型',
    accountId: account && account.id ? account.id : '',
    providerId: providerId,
    model: modelDefault,
    hasKey: false,
    keySource: 'none',
    keyHint: '',
  }, desc, account)
  draft.hasKey = account ? !!account.hasKey : false
  draft.keySource = account ? (account.keySource || 'none') : 'none'
  draft.keyHint = account ? (account.keyHint || '') : ''
  return draft
}

function modelConfigPatch(d, desc) {
  const out = {
    id: d && d.id ? d.id : '',
    name: d && typeof d.name === 'string' ? d.name.trim() : '',
    accountId: d && d.accountId ? d.accountId : '',
    providerId: d && d.providerId ? d.providerId : 'ark-seedream',
    capabilities: capabilityPatchOfDraft(d),
  }
  const defs = (desc && desc.defaults) || {}
  const values = (d && d.configValues) || {}
  modelConfigKeys(desc).forEach(function (key) {
    const defVal = defs[key]
    const value = Object.hasOwn(values, key) ? values[key] : defVal
    if (key === 'pricePerImage') {
      const n = Number(value)
      out[key] = Number.isFinite(n) && n >= 0 ? n : (Number(defVal) || 0)
    } else if (key === 'priceCurrency') {
      out[key] = String(value || defVal || 'CNY')
    } else {
      out[key] = String(value === undefined || value === null ? (defVal || '') : value).trim()
    }
  })
  return out
}

function modelTestPayload(accountDraft, modelDraft, desc) {
  const a = accountDraft || {}
  const m = modelDraft || {}
  const merged = Object.assign({}, m, {
    configValues: Object.assign({}, a.configValues || {}, m.configValues || {}),
    apiKey: a.apiKey || '',
    clearKey: !!a.clearKey,
    hasKey: !!a.hasKey,
    keySource: a.keySource || 'none',
    keyHint: a.keyHint || '',
  })
  return presetTestPayload(merged, desc)
}

function presetEnvName(id) {
  const safe = String(id || '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()
  return ('IWB_PRESET_' + (safe || 'MODEL')).slice(0, 80)
}

function presetDraftConfig(cfg, preset, desc) {
  const c = cfg || {}
  const p = preset || {}
  const pid = p.providerId || 'ark-seedream'
  const providerDefaults = (desc && desc.defaults) || {}
  const cap = (p && p.capabilitiesResolved && typeof p.capabilitiesResolved === 'object')
    ? p.capabilitiesResolved
    : ((desc && desc.capabilities) || {})
  const d = c.defaults || {}
  const configValues = {}
  Object.keys(providerDefaults).forEach(function (k) {
    if (k === 'apiKey') return
    const fallback = providerDefaults[k]
    let value = p[k]
    if (value === undefined || value === null) value = fallback
    configValues[k] = value
  })
  const resolutions = (Array.isArray(cap.resolutions) && cap.resolutions.length) ? cap.resolutions : RESOLUTIONS
  const aspects = (Array.isArray(cap.aspects) && cap.aspects.length) ? cap.aspects : ASPECTS
  const formats = (Array.isArray(cap.outputFormats) && cap.outputFormats.length) ? cap.outputFormats : ['png', 'jpeg']
  const rawBackgrounds = (Array.isArray(cap.backgrounds) && cap.backgrounds.length) ? cap.backgrounds : ['opaque', 'auto']
  const backgrounds = cap.supportsTransparent === false
    ? rawBackgrounds.filter(function (b) { return b !== 'transparent' })
    : rawBackgrounds
  const usableBackgrounds = backgrounds.length ? backgrounds : ['opaque']
  const pick = function (value, list, fallback) { return list.indexOf(value) >= 0 ? value : (list.indexOf(fallback) >= 0 ? fallback : list[0]) }
  const resolution = pick(d.resolution, resolutions, '1K')
  const aspect = pick(d.aspect, aspects, '3:4')
  const outputFormat = pick(d.outputFormat, formats, 'png')
  const background = pick(d.background, usableBackgrounds, 'opaque')
  return {
    id: p.id || '',
    name: p.name || (desc && desc.label) || '新模型预设',
    providerId: pid,
    capabilityOverrides: capabilityOverridesOf(p),
    capabilitiesResolved: cap,
    pricingResolved: (p && p.pricingResolved) || null,
    apiKey: '',
    hasKey: !!p.hasKey,
    keySource: p.keySource || 'none',
    keyHint: p.keyHint || '',
    configValues: configValues,
    resolution: resolution,
    aspect: aspect,
    outputFormat: background === 'transparent' && formats.indexOf('png') >= 0 ? 'png' : outputFormat,
    background: background,
    watermark: d.watermark !== false,
    responseFormat: d.responseFormat === 'b64_json' ? 'b64_json' : 'url',
    promptMaxChars: d.promptMaxChars || 600,
    compactPrompt: d.compactPrompt !== false,
    agentConfirmBeforeGenerate: d.agentConfirmBeforeGenerate === true,
    autoReviewAfterGenerate: d.autoReviewAfterGenerate === true,
    autoOrganizeAfterGenerate: d.autoOrganizeAfterGenerate === true,
    autoOrganizeTag: d.autoOrganizeTag !== false,
    autoOrganizeDuplicate: d.autoOrganizeDuplicate !== false,
    autoOrganizeThumbnail: d.autoOrganizeThumbnail !== false,
    autoOrganizeFavorite: d.autoOrganizeFavorite === true,
    autoOrganizeFavoriteScore: Number(d.autoOrganizeFavoriteScore) || 85,
    autoOrganizeProject: d.autoOrganizeProject !== false,
    autoOrganizeFinal: d.autoOrganizeFinal === true,
    autoOrganizeLibrary: d.autoOrganizeLibrary === true,
    autoOrganizeLibraryCategory: d.autoOrganizeLibraryCategory || '',
    safetyIdentifier: d.safetyIdentifier || '',
    clearKey: false,
    probe: false,
  }
}

function newPresetDraft(id, providerId, desc, cfg) {
  const pid = providerId || 'ark-seedream'
  const providerDefaults = (desc && desc.defaults) || {}
  const envName = presetEnvName(id)
  const draft = presetDraftConfig(cfg, {
    id: id,
    name: '新模型预设',
    providerId: pid,
    hasKey: false,
    apiKeyEnv: envName,
    keySource: 'none',
    keyHint: '',
  }, desc)
  if (!Object.hasOwn(providerDefaults, 'apiKeyEnv')) delete draft.configValues.apiKeyEnv
  return draft
}

function providerConfigPatch(d, desc) {
  const out = {}
  const defs = (desc && desc.defaults) || {}
  const values = (d && d.configValues) || {}
  Object.keys(values).forEach(function (key) {
    if (key === 'apiKey') return
    const value = values[key]
    if (typeof defs[key] === 'number') {
      const n = Number(value)
      out[key] = Number.isFinite(n) ? n : defs[key]
    } else if (typeof defs[key] === 'boolean') {
      out[key] = !!value
    } else if (defs[key] && typeof defs[key] === 'object') {
      try { out[key] = typeof value === 'string' ? JSON.parse(value) : value } catch (e) { out[key] = defs[key] }
    } else if (typeof value === 'string') {
      out[key] = value
    }
  })
  out.apiKey = d && d.apiKey ? d.apiKey : ''
  return out
}

function presetConfigPatch(d, desc) {
  const out = Object.assign({}, providerConfigPatch(d, desc), {
    id: d && d.id ? d.id : '',
    name: d && typeof d.name === 'string' ? d.name.trim() : '',
    providerId: d && d.providerId ? d.providerId : 'ark-seedream',
    capabilities: capabilityPatchOfDraft(d),
  })
  if (d && d.clearKey) out.clearKey = true
  return out
}

function defaultsPatch(d) {
  return {
    resolution: d.resolution,
    aspect: d.aspect,
    outputFormat: d.outputFormat,
    background: d.background,
    watermark: !!d.watermark,
    responseFormat: d.responseFormat === 'b64_json' ? 'b64_json' : 'url',
    promptMaxChars: Number(d.promptMaxChars),
    compactPrompt: !!d.compactPrompt,
    agentConfirmBeforeGenerate: !!d.agentConfirmBeforeGenerate,
    autoReviewAfterGenerate: !!d.autoReviewAfterGenerate,
    autoOrganizeAfterGenerate: !!d.autoOrganizeAfterGenerate,
    autoOrganizeTag: d.autoOrganizeTag !== false,
    autoOrganizeDuplicate: d.autoOrganizeDuplicate !== false,
    autoOrganizeThumbnail: d.autoOrganizeThumbnail !== false,
    autoOrganizeFavorite: !!d.autoOrganizeFavorite,
    autoOrganizeFavoriteScore: Number(d.autoOrganizeFavoriteScore) || 85,
    autoOrganizeProject: d.autoOrganizeProject !== false,
    autoOrganizeFinal: !!d.autoOrganizeFinal,
    autoOrganizeLibrary: !!d.autoOrganizeLibrary,
    autoOrganizeLibraryCategory: d.autoOrganizeLibraryCategory || '',
    safetyIdentifier: d.safetyIdentifier || '',
  }
}

const AUTOMATION_DEFAULT_KEYS = [
  'agentConfirmBeforeGenerate', 'autoReviewAfterGenerate',
  'autoOrganizeAfterGenerate', 'autoOrganizeTag', 'autoOrganizeDuplicate', 'autoOrganizeThumbnail',
  'autoOrganizeFavorite', 'autoOrganizeFavoriteScore', 'autoOrganizeProject', 'autoOrganizeFinal',
  'autoOrganizeLibrary', 'autoOrganizeLibraryCategory',
]

function automationPatch(d) {
  const defaults = defaultsPatch(d)
  const out = {}
  AUTOMATION_DEFAULT_KEYS.forEach(function (key) { out[key] = defaults[key] })
  return out
}

/** 模型 / 默认生成参数作用域：只含生成相关默认值，不含自动整理字段（避免两处保存互相覆盖）。 */
function generationDefaultsPatch(d) {
  const defaults = defaultsPatch(d || {})
  const out = {}
  Object.keys(defaults).forEach(function (key) {
    if (AUTOMATION_DEFAULT_KEYS.indexOf(key) < 0) out[key] = defaults[key]
  })
  return out
}

function stableStringify(value) {
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ':' + stableStringify(value[key])
    }).join(',') + '}'
  }
  return JSON.stringify(value === undefined ? null : value)
}

function presetDraftSnapshot(list) {
  return (Array.isArray(list) ? list : []).map(function (d) {
    return {
      id: d && d.id ? d.id : '',
      name: d && typeof d.name === 'string' ? d.name : '',
      accountId: d && d.accountId ? d.accountId : '',
      providerId: d && d.providerId ? d.providerId : '',
      apiKey: d && d.apiKey ? d.apiKey : '',
      clearKey: !!(d && d.clearKey),
      configValues: (d && d.configValues) || {},
      capabilityOverrides: (d && d.capabilityOverrides) || {},
    }
  })
}

function accountDraftSnapshot(list) {
  return (Array.isArray(list) ? list : []).map(function (d) {
    return {
      id: d && d.id ? d.id : '',
      name: d && typeof d.name === 'string' ? d.name : '',
      providerId: d && d.providerId ? d.providerId : '',
      apiKey: d && d.apiKey ? d.apiKey : '',
      clearKey: !!(d && d.clearKey),
      configValues: (d && d.configValues) || {},
    }
  })
}

/** 模型作用域快照：账号列表 + 模型列表 + 默认模型 + 默认生成参数；用于判断是否有未保存修改。 */
function modelSettingsSnapshot(list, activePresetId, draft, accounts) {
  return stableStringify({
    activePresetId: activePresetId || '',
    accounts: accountDraftSnapshot(accounts || []),
    presets: presetDraftSnapshot(list),
    defaults: generationDefaultsPatch(draft || {}),
  })
}

/** 自动整理作用域快照：仅自动整理字段。 */
function automationSettingsSnapshot(draft) {
  return stableStringify(automationPatch(draft || {}))
}

/** 存储作用域快照：仅位置字段；migrate / 清理天数属于一次性操作参数，不计入未保存修改。 */
function storageSettingsSnapshot(storage) {
  const s = storage || {}
  return stableStringify({
    root: s.root || '',
    libraryDir: s.libraryDir || '',
    outputsDir: s.outputsDir || '',
  })
}

function presetTestPayload(d, desc) {
  return {
    preset: presetConfigPatch(d, desc),
    defaults: defaultsPatch(d),
    probe: !!(d && d.probe),
  }
}

function storageToDraft(info, stats) {
  const s = info || {}
  const overrides = s.overrides || {}
  return {
    root: s.root || s.defaultRoot || '',
    defaultRoot: s.defaultRoot || '',
    libraryDir: overrides.libraryDir || '',
    outputsDir: overrides.outputsDir || '',
    migrate: true,
    current: s,
    stats: stats || null,
  }
}

function formatBytes(n) {
  const v = Number(n) || 0
  if (v < 1024) return v + ' B'
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB'
  if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB'
  return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}

function storageSourceLabel(info) {
  if (!info) return ''
  if (info.source === 'env') return '环境变量 ' + (info.envName || 'DSH_IMAGE_WORKBENCH_DATA_DIR')
  if (info.source === 'pointer') return '自定义位置'
  if (info.source === 'test') return '测试模式'
  return '默认位置'
}

export {
  presetDisplayName,
  PROVIDER_FIELD_LABELS, PROVIDER_FIELD_HINTS, presetDraftConfig, newPresetDraft, providerConfigPatch,
  presetConfigPatch, defaultsPatch, generationDefaultsPatch, automationPatch, presetTestPayload, presetEnvName,
  accountDraftConfig, newAccountDraft, accountConfigPatch, modelDraftConfig, newModelDraft, modelConfigPatch, modelTestPayload,
  effectiveCapabilities, capabilityOverridesOf, capabilityPatchOfDraft, storageToDraft, formatBytes, storageSourceLabel,
  modelSettingsSnapshot, automationSettingsSnapshot, storageSettingsSnapshot, stableStringify,
}
