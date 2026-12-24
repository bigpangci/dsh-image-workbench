/**
 * 火山引擎方舟 · Seedream 5.5 Provider。
 *
 * 文档：POST {baseUrl}/images/generations
 * 字段：model / prompt / image / size / output_format / background / response_format / watermark
 *
 * 说明：
 * - Seedream 5.5 单次请求只出一张图；界面选择多张时由引擎拆成 N 次独立请求。
 * - 尺寸档位：1K / 1.5K / 2K；画幅通过提示词控制（【画幅：3:4】）。
 * - 参考图最多 10 张；单张 <= 30MB；透明背景必须配合 png。
 * - 不依赖任何第三方包，只用 Node 22+ 内置 fetch。
 */
import { readImageSize } from '../image-meta.js'
import { MAX_REF_BYTES, MAX_REFS } from '../refs.js'

export const id = 'ark-seedream'
export const label = '火山引擎方舟 · Seedream 5.5'
export const description = '支持文生图、单图/多参考图编辑、原生透明背景；最多 10 张参考图，单次生成 1 张。'

export const configDefaults = {
  baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  apiKey: '',
  apiKeyEnv: 'ARK_API_KEY',
  model: 'doubao-seedream-5-5-261028',
  modelProfile: '',
  timeoutSec: 180,
  downloadTimeoutSec: 60,
  retry: 1,
  concurrency: 2,
  pricePerImage: 0,
  priceCurrency: 'CNY',
}

export const configLimits = {
  timeoutSec: { min: 30, max: 1800 },
  downloadTimeoutSec: { min: 10, max: 600 },
  retry: { min: 0, max: 5 },
  concurrency: { min: 1, max: 8 },
  pricePerImage: { min: 0, max: 100000, step: 0.01 },
}

const PROMPT_GUIDANCE = { recommendedChars: 300, recommendedWords: 600 }

const CAPABILITIES_5_5 = {
  maxRefs: MAX_REFS,
  maxImageMB: 30,
  maxImagesPerRequest: 1,
  resolutions: ['1K', '1.5K', '2K'],
  aspects: ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'],
  outputFormats: ['png', 'jpeg'],
  backgrounds: ['opaque', 'transparent', 'auto'],
  supportsTransparent: true,
  supportsTransparentTextToImage: true,
  supportsGroup: false,
  supportsStreaming: false,
  supportsMask: false,
  supportsLayerDecomposition: true,
  layerDecompositionMaxImages: 99,
  supportsInteractiveEdit: true,
  promptGuidance: PROMPT_GUIDANCE,
}

const CAPABILITIES_5_0_PRO = {
  maxRefs: 10,
  maxImageMB: 30,
  maxImagesPerRequest: 1,
  resolutions: ['1K', '1.5K', '2K'],
  aspects: ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'],
  outputFormats: ['png', 'jpeg'],
  backgrounds: ['opaque', 'transparent'],
  supportsTransparent: true,
  supportsTransparentTextToImage: false,
  supportsGroup: false,
  supportsStreaming: false,
  supportsMask: false,
  // 5.0-pro 的图层拆分没有 max_images 参数，暂只开放 5.5 的素材图层提取链路。
  supportsLayerDecomposition: false,
  layerDecompositionMaxImages: 0,
  supportsInteractiveEdit: true,
  promptGuidance: PROMPT_GUIDANCE,
}

const CAPABILITIES_5_0_FLASH = {
  maxRefs: 10,
  maxImageMB: 30,
  maxImagesPerRequest: 1,
  resolutions: ['1K', '1.5K', '2K'],
  aspects: ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'],
  outputFormats: ['png', 'jpeg'],
  backgrounds: ['opaque', 'transparent'],
  supportsTransparent: true,
  supportsTransparentTextToImage: false,
  supportsGroup: false,
  supportsStreaming: false,
  supportsMask: false,
  supportsLayerDecomposition: false,
  layerDecompositionMaxImages: 0,
  supportsInteractiveEdit: true,
  promptGuidance: PROMPT_GUIDANCE,
}

const CAPABILITIES_4_0 = {
  maxRefs: 14,
  maxImageMB: 30,
  maxImagesPerRequest: 1,
  resolutions: ['1K', '2K', '4K'],
  aspects: ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'],
  outputFormats: ['jpeg'],
  backgrounds: ['opaque'],
  supportsTransparent: false,
  supportsTransparentTextToImage: false,
  supportsGroup: false,
  supportsStreaming: false,
  supportsMask: false,
  supportsLayerDecomposition: false,
  layerDecompositionMaxImages: 0,
  supportsInteractiveEdit: false,
  promptGuidance: PROMPT_GUIDANCE,
}

export const capabilities = CAPABILITIES_5_5

/**
 * 官方静态计费（2026-12-23 查阅）：
 *   - 输入参考图 ¥0.05/张
 *   - 输出图按单图像素档位：≤2.61M ¥0.13；2.61–4.63M ¥0.23；4.63–8.30M ¥0.52
 * 仅作为 Provider 元信息与预算估算，不参与请求体；价格变化只改这里。
 */
const PIXEL_TABLE = {
  '1K': {
    '1:1': [1024, 1024], '3:4': [864, 1152], '4:3': [1152, 864],
    '2:3': [832, 1248], '3:2': [1248, 832], '9:16': [800, 1424], '16:9': [1424, 800],
  },
  '1.5K': {
    '1:1': [1536, 1536], '3:4': [1344, 1792], '4:3': [1792, 1344],
    '2:3': [1248, 1872], '3:2': [1872, 1248], '9:16': [1152, 2048], '16:9': [2048, 1152],
  },
  '2K': {
    '1:1': [2048, 2048], '3:4': [1776, 2368], '4:3': [2368, 1776],
    '2:3': [1664, 2496], '3:2': [2496, 1664], '9:16': [1584, 2816], '16:9': [2816, 1584],
  },
}

/**
 * 官方静态计费（2026-12-23 查阅）：
 *   - 5.5：输入参考图 ¥0.05/张；输出按单图像素档位 ≤2.61M ¥0.13 / ≤4.63M ¥0.23 / ≤8.30M ¥0.52
 *   - 5.0-flash：输入图免费；输出 ¥0.12/张
 * 仅作为 Provider 元信息与预算估算，不参与请求体；价格变化只改这里。
 */
const PRICING_5_5 = {
  currency: 'CNY',
  inputPerImage: 0.05,
  outputByPixels: [
    { maxPixels: 2_610_000, price: 0.13 },
    { maxPixels: 4_630_000, price: 0.23 },
    { maxPixels: 8_300_000, price: 0.52 },
  ],
  pixelTable: PIXEL_TABLE,
  updatedAt: '2026-12-23',
  source: 'https://ark.volcengine.com/region:cn-beijing/docs/model-pricing',
}

const PRICING_5_0_FLASH = {
  currency: 'CNY',
  inputPerImage: 0,
  perImage: 0.12,
  outputByPixels: [{ maxPixels: 1_000_000_000_000, price: 0.12 }],
  pixelTable: PIXEL_TABLE,
  updatedAt: '2026-12-23',
  source: 'https://ark.volcengine.com/region:cn-beijing/docs/model-pricing',
}

const PRICING_5_0_PRO = {
  currency: 'CNY',
  inputPerImage: 0.02,
  inputFreePerRequest: 1,
  outputByPixels: [
    { maxPixels: 2_610_000, price: 0.30 },
    { maxPixels: 1_000_000_000_000, price: 0.60 },
  ],
  pixelTable: PIXEL_TABLE,
  updatedAt: '2026-12-23',
  source: 'https://ark.volcengine.com/region:cn-beijing/docs/model-pricing',
}

const PRICING_4_0 = {
  currency: 'CNY',
  inputPerImage: 0,
  perImage: 0.20,
  outputByPixels: [{ maxPixels: 1_000_000_000_000, price: 0.20 }],
  pixelTable: PIXEL_TABLE,
  updatedAt: '2026-12-23',
  source: 'https://ark.volcengine.com/region:cn-beijing/docs/model-pricing',
}

export const pricing = PRICING_5_5

const MODEL_PROFILES = {
  '5.5': {
    id: '5.5',
    label: 'Seedream 5.5',
    model: 'doubao-seedream-5-5-261028',
    matches: ['5-5', '5.5'],
    capabilities: CAPABILITIES_5_5,
    pricing: PRICING_5_5,
    supportsBackgroundParam: true,
    supportsOutputFormatParam: true,
  },
  '5.0-pro': {
    id: '5.0-pro',
    label: 'Seedream 5.0-pro',
    model: 'doubao-seedream-5-0-pro-260628',
    matches: ['5-0-pro', '5.0-pro'],
    capabilities: CAPABILITIES_5_0_PRO,
    pricing: PRICING_5_0_PRO,
    supportsBackgroundParam: true,
    supportsOutputFormatParam: true,
  },
  '5.0-flash': {
    id: '5.0-flash',
    label: 'Seedream 5.0-flash',
    model: 'doubao-seedream-5-0-flash-260915',
    matches: ['5-0-flash', '5.0-flash'],
    capabilities: CAPABILITIES_5_0_FLASH,
    pricing: PRICING_5_0_FLASH,
    supportsBackgroundParam: true,
    supportsOutputFormatParam: true,
  },
  '4.0': {
    id: '4.0',
    label: 'Seedream 4.0',
    model: 'doubao-seedream-4-0-260415',
    matches: ['4-0', '4.0'],
    capabilities: CAPABILITIES_4_0,
    pricing: PRICING_4_0,
    supportsBackgroundParam: false,
    supportsOutputFormatParam: false,
  },
}

export const modelProfiles = Object.values(MODEL_PROFILES).map((profile) => ({
  id: profile.id,
  label: profile.label,
  model: profile.model || '',
  matches: profile.matches.slice(),
  capabilities: profile.capabilities,
  pricing: profile.pricing,
}))

export function profileFor(model, explicitProfile = '') {
  const requested = String(explicitProfile || '').trim().toLowerCase()
  if (requested) {
    const hit = Object.values(MODEL_PROFILES).find((p) => p.id.toLowerCase() === requested || p.matches.includes(requested))
    if (hit) return hit
  }
  const text = String(model || '').toLowerCase()
  if (text) {
    const hit = Object.values(MODEL_PROFILES).find((p) => p.matches.some((m) => text.includes(m)))
    if (hit) return hit
  }
  return MODEL_PROFILES['5.5']
}

export function capabilitiesFor(model, modelProfile = '') {
  return profileFor(model, modelProfile).capabilities
}

export function pricingFor(model, modelProfile = '') {
  return profileFor(model, modelProfile).pricing
}

/** 按官方标准尺寸表估算输出像素；未知组合返回 null。 */
export function estimateOutputPixels(resolution, aspect) {
  const pair = PIXEL_TABLE[String(resolution || '')]?.[String(aspect || '')]
  if (!Array.isArray(pair) || pair.length < 2) return null
  const pixels = Number(pair[0]) * Number(pair[1])
  return Number.isFinite(pixels) && pixels > 0 ? pixels : null
}

/** 按单图像素取输出单价；超出最高档返回 null。 */
export function priceForOutputPixels(pixels, model = '', modelProfile = '') {
  const n = Number(pixels)
  if (!Number.isFinite(n) || n <= 0) return null
  const definition = pricingFor(model, modelProfile)
  for (const tier of definition.outputByPixels || []) {
    if (n <= tier.maxPixels) return tier.price
  }
  return definition.perImage > 0 ? definition.perImage : null
}

/** 按实际宽高（优先）或 resolution+aspect 取输出单价。 */
export function priceForOutput({ model = '', modelProfile = '', resolution, aspect, width, height } = {}) {
  const w = Number(width)
  const h = Number(height)
  const pixels = Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0 ? w * h : estimateOutputPixels(resolution, aspect)
  if (!Number.isFinite(pixels) || pixels <= 0) {
    const definition = pricingFor(model, modelProfile)
    return Number(definition.perImage) > 0 ? Number(definition.perImage) : null
  }
  return priceForOutputPixels(pixels, model, modelProfile)
}

const DEFAULT_BASE = 'https://ark.cn-beijing.volces.com/api/v3'
const DEFAULT_MODEL = 'doubao-seedream-5-5-261028'
const RESOLUTIONS = new Set(['1K', '1.5K', '2K'])
const FORMATS = new Set(['png', 'jpeg'])
const BACKGROUNDS = new Set(['opaque', 'transparent', 'auto'])
const RESPONSE_FORMATS = new Set(['url', 'b64_json'])
const RETRYABLE_CONNECT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'])

const FRIENDLY = {
  400: '请求参数有误',
  401: 'API Key 无效或已过期',
  402: '余额不足或 Key 配额用尽',
  403: '没有权限（模型 / 接入点不对，或被内容审核拦下）',
  404: '接口或模型不存在（检查 Base URL 与 Model ID）',
  413: '请求太大（参考图太多或太大）',
  429: '请求太频繁，被限流了',
  500: '方舟服务内部错误',
  502: '上游暂时不可用',
  503: '服务繁忙或暂无可用渠道',
  504: '网关超时',
}

export class ApiError extends Error {
  constructor(message, extra = {}) {
    super(message)
    this.name = 'ApiError'
    Object.assign(this, extra)
  }
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason || new ApiError('已取消', { aborted: true }))
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => { clearTimeout(timer); reject(signal.reason || new ApiError('已取消', { aborted: true })) }
    signal?.addEventListener?.('abort', onAbort, { once: true })
  })
}

function withTimeout(signal, ms) {
  const timeout = AbortSignal.timeout(ms)
  if (!signal) return timeout
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout])
  return timeout
}

function authHeaders(providerCfg) {
  if (!providerCfg?.apiKey) throw new ApiError('还没填 API Key（工作台右上角 → 模型与接口）', { status: 401 })
  return { Authorization: `Bearer ${providerCfg.apiKey}`, 'Content-Type': 'application/json' }
}

function apiBase(providerCfg) {
  const base = String(providerCfg?.baseUrl || DEFAULT_BASE).trim().replace(/\/+$/, '')
  if (!base) throw new ApiError('还没填 Base URL', { status: 400 })
  let url
  try { url = new URL(base) } catch { throw new ApiError('Base URL 格式不正确', { status: 400 }) }
  if (!/^https?:$/.test(url.protocol)) throw new ApiError('Base URL 必须使用 http 或 https', { status: 400 })
  return base
}

async function readError(res) {
  let text = ''
  try { text = await res.text() } catch { /* ignore */ }
  let detail = ''
  try {
    const j = JSON.parse(text)
    detail = j?.error?.message || j?.message || j?.error || ''
    if (typeof detail !== 'string') detail = JSON.stringify(detail)
  } catch {
    detail = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
  }
  const head = FRIENDLY[res.status] ? `${FRIENDLY[res.status]}（HTTP ${res.status}）` : `HTTP ${res.status}`
  return new ApiError(detail ? `${head}：${detail}` : head, { status: res.status })
}

function retryableConnectError(err) {
  const code = err?.cause?.code || err?.cause?.errors?.[0]?.code || err?.code || ''
  return RETRYABLE_CONNECT_CODES.has(code)
}

function retryAfterMsOf(res) {
  const raw = res?.headers?.get?.('retry-after')
  if (!raw) return null
  const text = String(raw).trim()
  if (/^\d+(\.\d+)?$/.test(text)) {
    return Math.min(60000, Math.max(1000, Math.round(Number(text) * 1000)))
  }
  const at = Date.parse(text)
  if (Number.isFinite(at)) return Math.min(60000, Math.max(1000, at - Date.now()))
  return null
}

function netReason(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError' && err?.message === 'The operation was aborted due to timeout') return '请求超时'
  const code = err?.cause?.code || err?.cause?.errors?.[0]?.code || err?.code || ''
  const words = {
    UND_ERR_CONNECT_TIMEOUT: '连接超时',
    ETIMEDOUT: '连接超时',
    ECONNRESET: '连接被重置',
    ECONNREFUSED: '连接被拒绝',
    ENOTFOUND: '域名解析失败',
    EAI_AGAIN: '域名解析失败',
    UND_ERR_SOCKET: '连接中断',
    UND_ERR_HEADERS_TIMEOUT: '等待响应超时',
    UND_ERR_BODY_TIMEOUT: '下载超时',
  }
  if (words[code]) return `${words[code]}，${code}`
  return err?.message || String(err)
}

function sniffExt(buf) {
  if (!buf || buf.length < 12) return ''
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg'
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return '.webp'
  if (buf.toString('ascii', 0, 3) === 'GIF') return '.gif'
  return ''
}

/** 校验 Provider 配置（不发起网络请求）。 */
export function validateConfig(providerCfg, defaults = {}) {
  const errors = []
  if (!providerCfg || typeof providerCfg !== 'object') return ['缺少 Provider 配置']
  const model = String(providerCfg.model || DEFAULT_MODEL).trim()
  const caps = capabilitiesFor(model, providerCfg.modelProfile || '')
  try { apiBase(providerCfg) } catch (e) { errors.push(e.message) }
  if (!model) errors.push('缺少 Model ID')
  if (!providerCfg.apiKey) errors.push('请先填写 API Key')
  if (defaults.resolution && !caps.resolutions.includes(defaults.resolution)) errors.push(`分辨率必须是 ${caps.resolutions.join(' / ')}`)
  if (defaults.outputFormat && !caps.outputFormats.includes(defaults.outputFormat)) errors.push(`输出格式必须是 ${caps.outputFormats.join(' / ')}`)
  if (defaults.background && !caps.backgrounds.includes(defaults.background)) errors.push(`当前模型支持背景类型：${caps.backgrounds.join(' / ')}`)
  if (defaults.background === 'transparent' && defaults.outputFormat === 'jpeg') errors.push('透明背景必须使用 PNG 格式')
  if (defaults.responseFormat && !RESPONSE_FORMATS.has(defaults.responseFormat)) errors.push('返回格式必须是 url / b64_json')
  return errors
}

/** 组装 Seedream 请求体（单独导出便于单测）。 */
export function buildRequestBody({ providerCfg, defaults = {}, prompt, refs = [], options = {} }) {
  const text = String(prompt || '').trim()
  if (!text) throw new ApiError('提示词不能为空', { status: 400 })
  if (!Array.isArray(refs)) throw new ApiError('refs 必须是数组', { status: 400 })
  const profile = profileFor(providerCfg?.model || DEFAULT_MODEL, providerCfg?.modelProfile || '')
  const caps = profile.capabilities
  const maxRefs = Math.max(1, Number(caps.maxRefs) || MAX_REFS)
  if (refs.length > maxRefs) throw new ApiError(`当前模型最多支持 ${maxRefs} 张参考图，当前 ${refs.length} 张`, { status: 400 })

  const images = []
  for (let i = 0; i < refs.length; i++) {
    const item = refs[i]
    const uri = typeof item === 'string' ? item : (item?.dataUri || item?.url || '')
    if (typeof uri !== 'string' || uri === '') throw new ApiError(`第 ${i + 1} 张参考图数据为空`, { status: 400 })
    if (uri.startsWith('data:') && uri.length > MAX_REF_BYTES * 1.4) {
      throw new ApiError(`第 ${i + 1} 张参考图过大（单张不超过 30MB）`, { status: 413 })
    }
    images.push(uri)
  }

  const resolution = options.resolution || defaults.resolution || '1K'
  if (!caps.resolutions.includes(resolution)) throw new ApiError(`分辨率必须是 ${caps.resolutions.join(' / ')}`, { status: 400 })

  let outputFormat = options.outputFormat || defaults.outputFormat || caps.outputFormats[0] || 'png'
  if (!caps.outputFormats.includes(outputFormat)) throw new ApiError(`输出格式必须是 ${caps.outputFormats.join(' / ')}`, { status: 400 })
  const background = options.background || defaults.background || 'opaque'
  if (!caps.backgrounds.includes(background)) throw new ApiError(`当前模型支持背景类型：${caps.backgrounds.join(' / ')}`, { status: 400 })
  if (background === 'transparent') {
    if (outputFormat !== 'png') throw new ApiError('透明背景必须使用 PNG 输出格式', { status: 400 })
    if (images.length === 0 && caps.supportsTransparentTextToImage === false) {
      throw new ApiError('当前模型不支持文生图透明背景（需提供参考图）', { status: 400 })
    }
    outputFormat = 'png'
  }

  const responseFormat = options.responseFormat || defaults.responseFormat || 'url'
  if (!RESPONSE_FORMATS.has(responseFormat)) throw new ApiError('返回格式必须是 url / b64_json', { status: 400 })

  const body = {
    model: String(providerCfg?.model || DEFAULT_MODEL).trim(),
    prompt: text,
    size: resolution,
  }
  if (profile.supportsOutputFormatParam !== false) body.output_format = outputFormat
  if (profile.supportsBackgroundParam !== false) body.background = background
  body.response_format = responseFormat
  body.watermark = typeof options.watermark === 'boolean' ? options.watermark
    : (typeof defaults.watermark === 'boolean' ? defaults.watermark : true)
  if (images.length === 1) body.image = images[0]
  else if (images.length > 1) body.image = images
  const safety = String(options.safetyIdentifier ?? defaults.safetyIdentifier ?? '').trim()
  if (safety) body.safety_identifier = safety
  return body
}

const DEFAULT_DOWNLOAD_TIMEOUT_SECONDS = 60
const MIN_DOWNLOAD_TIMEOUT_SECONDS = 10
const MAX_DOWNLOAD_TIMEOUT_SECONDS = 600

/** 结果图下载预算（毫秒）：默认 60s，硬钳 10–600s。 */
export function effectiveDownloadTimeoutMs(value) {
  const n = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN)
  const seconds = Number.isFinite(n) ? Math.min(MAX_DOWNLOAD_TIMEOUT_SECONDS, Math.max(MIN_DOWNLOAD_TIMEOUT_SECONDS, Math.round(n))) : DEFAULT_DOWNLOAD_TIMEOUT_SECONDS
  return seconds * 1000
}

function imageInfoOf(buf, fallbackExt = '.png') {
  const ext = sniffExt(buf) || fallbackExt
  const mime = ext === '.png' ? 'image/png' : ext === '.jpg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png'
  return { ext, mime }
}

async function downloadUrl(url, signal, timeoutMs = effectiveDownloadTimeoutMs()) {
  if (typeof url !== 'string' || url === '') throw new ApiError('接口返回了空的图片地址')
  let lastErr = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: withTimeout(signal, timeoutMs) })
      if (!res.ok) throw await readError(res)
      const ab = await res.arrayBuffer()
      return Buffer.from(ab)
    } catch (e) {
      if (signal?.aborted) throw new ApiError('已取消', { aborted: true })
      lastErr = e
      if (attempt < 2) await sleep(1000 * (attempt + 1), signal)
    }
  }
  const budget = Math.round(timeoutMs / 1000)
  throw new ApiError(`图片已生成，但下载结果失败：${netReason(lastErr)}（本次下载预算 ${budget} 秒，可在预设「结果图下载超时」调整）`, { downloadFailed: true, remoteUrl: url })
}

/** 重试下载已生成但下载失败的结果（不重新请求生图接口，不产生生成费用）。 */
export async function downloadResult({ providerCfg, url, signal } = {}) {
  if (typeof url !== 'string' || url === '') throw new ApiError('没有可下载的图片地址')
  const data = await downloadUrl(url, signal, effectiveDownloadTimeoutMs(providerCfg?.downloadTimeoutSec))
  const info = imageInfoOf(data)
  return { data, ext: info.ext, mime: info.mime }
}

/**
 * 调用 Seedream 5.5 生成 1 张图片。
 * @returns {Promise<{images:Array<{data:Buffer,ext:string,mime:string}>, meta:object}>}
 */
export async function generate({ providerCfg, defaults = {}, prompt, refs = [], options = {}, signal, onProgress }) {
  const errors = validateConfig(providerCfg, { ...defaults, ...options })
  if (errors.length) throw new ApiError(errors[0], { status: 400 })

  const body = buildRequestBody({ providerCfg, defaults, prompt, refs, options })
  const base = apiBase(providerCfg)
  const endpoint = `${base}/images/generations`
  const timeoutMs = Math.max(30, Number(providerCfg.timeoutSec) || 180) * 1000
  const maxRetries = Math.max(0, Math.min(5, Number(providerCfg.retry) || 0))

  let lastError = null
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) throw new ApiError('已取消', { aborted: true })
    onProgress?.({ stage: attempt === 0 ? '提交生图任务' : `重试（第 ${attempt + 1} 次）` })
    let res
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: authHeaders(providerCfg),
        body: JSON.stringify(body),
        signal: withTimeout(signal, timeoutMs),
      })
    } catch (e) {
      if (signal?.aborted) throw new ApiError('已取消', { aborted: true })
      const connectFailure = retryableConnectError(e)
      const message = connectFailure
        ? `连接生图接口失败：${netReason(e)}`
        : `生图请求中断或超时：${netReason(e)}（服务端可能已生成并计费，未自动重试，请先确认结果/余额再决定是否重新生成）`
      lastError = new ApiError(message, { retryable: connectFailure })
      if (connectFailure && attempt < maxRetries) {
        await sleep(1200 * (2 ** attempt) + Math.floor(Math.random() * 200), signal)
        continue
      }
      throw lastError
    }

    if (!res.ok) {
      const err = await readError(res)
      const retryable = res.status === 429 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504
      if (retryable && attempt < maxRetries) {
        lastError = err
        const delayMs = retryAfterMsOf(res) ?? (1200 * (2 ** attempt) + Math.floor(Math.random() * 200))
        await sleep(delayMs, signal)
        continue
      }
      throw err
    }

    let payload
    try { payload = await res.json() } catch (e) {
      if (signal?.aborted) throw new ApiError('已取消', { aborted: true })
      throw new ApiError('生图接口返回的不是合法 JSON', { status: res.status })
    }
    const item = Array.isArray(payload?.data) ? payload.data[0] : null
    if (!item) {
      const msg = payload?.error?.message || payload?.message || '接口没有返回图片数据'
      throw new ApiError(String(msg), { status: 502 })
    }

    let buf = null
    let remoteUrl = ''
    if (typeof item.b64_json === 'string' && item.b64_json !== '') {
      buf = Buffer.from(item.b64_json, 'base64')
    } else if (typeof item.url === 'string' && item.url !== '') {
      remoteUrl = item.url
      onProgress?.({ stage: '下载生图结果' })
      buf = await downloadUrl(item.url, signal, effectiveDownloadTimeoutMs(providerCfg?.downloadTimeoutSec))
    }
    if (!buf || buf.length === 0) throw new ApiError('接口返回的图片数据为空', { status: 502 })
    const outputFormat = body.output_format || options.outputFormat || defaults.outputFormat || 'png'
    const background = body.background || options.background || defaults.background || 'opaque'
    const info = imageInfoOf(buf, outputFormat === 'jpeg' ? '.jpg' : '.png')
    const ext = info.ext
    const mime = info.mime
    return {
      images: [{ data: buf, ext, mime }],
      meta: {
        provider: id,
        model: body.model,
        size: body.size,
        outputFormat,
        background,
        responseFormat: body.response_format,
        remoteUrl,
        requestId: res.headers.get('x-request-id') || res.headers.get('x-tt-logid') || '',
        usage: payload?.usage || null,
      },
    }
  }
  throw lastError || new ApiError('生成失败', { status: 500 })
}

/**
 * Seedream 5.5 图层拆分：输入单张图，返回底图 + 多个透明图层。
 * 不传 background（官方图层拆分场景传入会报错）；max_images 默认 3、硬钳 2–6。
 */
export async function layerDecompose({
  providerCfg, defaults = {}, image, prompt = '', maxImages = 3, textRecognition = false, size = 'auto', signal, onProgress,
} = {}) {
  const text = String(prompt || '').trim()
  if (typeof image !== 'string' || !image.trim()) throw new ApiError('图层拆分需要一张源图', { status: 400 })
  const profile = profileFor(providerCfg?.model || DEFAULT_MODEL, providerCfg?.modelProfile || '')
  if (!profile.capabilities.supportsLayerDecomposition) throw new ApiError('当前模型不支持图层拆分', { status: 400 })
  const maxCap = Math.max(2, Math.min(6, Number(profile.capabilities.layerDecompositionMaxImages) || 3))
  const maxCount = Math.max(2, Math.min(maxCap, Math.round(Number(maxImages) || 3)))
  const layerSize = ['auto', '1K', '1.5K', '2K'].includes(String(size)) ? String(size) : 'auto'
  const responseFormat = defaults.responseFormat === 'b64_json' ? 'b64_json' : 'url'
  const body = {
    model: String(providerCfg?.model || DEFAULT_MODEL).trim(),
    image,
    layer_decomposition: true,
    layer_decomposition_options: {
      max_images: maxCount,
      text_recognition: textRecognition === true && profile.id === '5.5',
    },
    size: layerSize,
    output_format: 'png',
    response_format: responseFormat,
    watermark: typeof defaults.watermark === 'boolean' ? defaults.watermark : true,
  }
  if (text) body.prompt = text

  const base = apiBase(providerCfg)
  const endpoint = `${base}/images/generations`
  const timeoutMs = Math.max(30, Number(providerCfg.timeoutSec) || 180) * 1000
  const maxRetries = Math.max(0, Math.min(5, Number(providerCfg.retry) || 0))
  let lastError = null
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) throw new ApiError('已取消', { aborted: true })
    onProgress?.({ stage: attempt === 0 ? '提交图层拆分任务' : `重试（第 ${attempt + 1} 次）` })
    let res
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: authHeaders(providerCfg),
        body: JSON.stringify(body),
        signal: withTimeout(signal, timeoutMs),
      })
    } catch (e) {
      if (signal?.aborted) throw new ApiError('已取消', { aborted: true })
      const connectFailure = retryableConnectError(e)
      lastError = new ApiError(connectFailure
        ? `连接生图接口失败：${netReason(e)}`
        : `图层拆分请求中断或超时：${netReason(e)}（服务端可能已生成并计费，未自动重试）`, { retryable: connectFailure })
      if (connectFailure && attempt < maxRetries) {
        await sleep(1200 * (2 ** attempt) + Math.floor(Math.random() * 200), signal)
        continue
      }
      throw lastError
    }
    if (!res.ok) {
      const err = await readError(res)
      const retryable = res.status === 429 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504
      if (retryable && attempt < maxRetries) {
        lastError = err
        await sleep(retryAfterMsOf(res) ?? (1200 * (2 ** attempt) + Math.floor(Math.random() * 200)), signal)
        continue
      }
      throw err
    }
    let payload
    try { payload = await res.json() } catch { throw new ApiError('图层拆分接口返回的不是合法 JSON', { status: 502 }) }
    const items = Array.isArray(payload?.data) ? payload.data : []
    if (!items.length) {
      const msg = payload?.error?.message || payload?.message || '接口没有返回图层数据'
      throw new ApiError(String(msg), { status: 502 })
    }
    const layers = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {}
      let buf = null
      let remoteUrl = ''
      if (typeof item.b64_json === 'string' && item.b64_json !== '') {
        buf = Buffer.from(item.b64_json, 'base64')
      } else if (typeof item.url === 'string' && item.url !== '') {
        remoteUrl = item.url
        onProgress?.({ stage: `下载图层（${i + 1}/${items.length}）` })
        buf = await downloadUrl(item.url, signal, effectiveDownloadTimeoutMs(providerCfg?.downloadTimeoutSec))
      }
      if (!buf || buf.length === 0) throw new ApiError(`第 ${i + 1} 个图层数据为空`, { status: 502 })
      const info = imageInfoOf(buf, '.png')
      const dim = readImageSize(buf)
      layers.push({
        data: buf,
        ext: info.ext,
        mime: info.mime,
        width: dim ? dim.width : 0,
        height: dim ? dim.height : 0,
        meta: {
          zIndex: Number.isFinite(Number(item.z_index)) ? Number(item.z_index) : i,
          name: typeof item.name === 'string' ? item.name : '',
          description: typeof item.description === 'string' ? item.description : '',
          boundingBox: item.bounding_box && typeof item.bounding_box === 'object' ? item.bounding_box : null,
          textRecognition: item.text_recognition && typeof item.text_recognition === 'object' ? item.text_recognition : null,
          remoteUrl,
        },
      })
    }
    return {
      layers,
      meta: {
        provider: id,
        model: body.model,
        size: body.size,
        responseFormat,
        requestId: res.headers.get('x-request-id') || res.headers.get('x-tt-logid') || '',
        usage: payload?.usage || null,
        layerCount: layers.length,
      },
    }
  }
  throw lastError || new ApiError('图层拆分失败', { status: 500 })
}

/**
 * 配置测试：默认只做本地校验；probe=true 时真实生成一张低分辨率测试图（会计费）。
 */
export async function testConnection({ providerCfg, defaults = {}, probe = false, signal } = {}) {
  const errors = validateConfig(providerCfg, defaults)
  if (errors.length) return { ok: false, kind: 'validate', errors, message: errors.join('；') }
  if (!probe) {
    return {
      ok: true,
      kind: 'validate',
      message: '配置格式校验通过；未调用付费接口。需要验证 Key 时可勾选「真实生成测试图（会计费）」。',
    }
  }
  const result = await generate({
    providerCfg,
    defaults,
    prompt: '一个极简的纯白圆点，纯白背景，干净构图',
    refs: [],
    options: { resolution: '1K', outputFormat: 'png', background: 'opaque', watermark: false, responseFormat: 'url' },
    signal,
  })
  return {
    ok: true,
    kind: 'probe',
    message: `真实测试成功：生成 ${result.images[0].data.length} 字节图片（${result.meta.model} / ${result.meta.size}）。`,
    meta: result.meta,
  }
}
