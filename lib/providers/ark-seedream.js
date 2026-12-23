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
import { MAX_REF_BYTES, MAX_REFS } from '../refs.js'

export const id = 'ark-seedream'
export const label = '火山引擎方舟 · Seedream 5.5'
export const description = '支持文生图、单图/多参考图编辑、原生透明背景；最多 10 张参考图，单次生成 1 张。'

export const configDefaults = {
  baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  apiKey: '',
  apiKeyEnv: 'ARK_API_KEY',
  model: 'doubao-seedream-5-5-261028',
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

export const capabilities = {
  maxRefs: MAX_REFS,
  maxImageMB: 30,
  maxImagesPerRequest: 1,
  resolutions: ['1K', '1.5K', '2K'],
  aspects: ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'],
  outputFormats: ['png', 'jpeg'],
  backgrounds: ['opaque', 'transparent', 'auto'],
  supportsTransparent: true,
  supportsGroup: false,
  supportsStreaming: false,
  supportsMask: false,
}

const DEFAULT_BASE = 'https://ark.cn-beijing.volces.com/api/v3'
const DEFAULT_MODEL = 'doubao-seedream-5-5-261028'
const RESOLUTIONS = new Set(['1K', '1.5K', '2K'])
const FORMATS = new Set(['png', 'jpeg'])
const BACKGROUNDS = new Set(['opaque', 'transparent', 'auto'])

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
  try { apiBase(providerCfg) } catch (e) { errors.push(e.message) }
  if (!String(providerCfg.model || DEFAULT_MODEL).trim()) errors.push('缺少 Model ID')
  if (!providerCfg.apiKey) errors.push('请先填写 API Key')
  if (defaults.resolution && !RESOLUTIONS.has(defaults.resolution)) errors.push('分辨率必须是 1K / 1.5K / 2K')
  if (defaults.outputFormat && !FORMATS.has(defaults.outputFormat)) errors.push('输出格式必须是 png / jpeg')
  if (defaults.background && !BACKGROUNDS.has(defaults.background)) errors.push('背景类型必须是 opaque / transparent / auto')
  if (defaults.background === 'transparent' && defaults.outputFormat === 'jpeg') errors.push('透明背景必须使用 PNG 格式')
  return errors
}

/** 组装 Seedream 请求体（单独导出便于单测）。 */
export function buildRequestBody({ providerCfg, defaults = {}, prompt, refs = [], options = {} }) {
  const text = String(prompt || '').trim()
  if (!text) throw new ApiError('提示词不能为空', { status: 400 })
  if (!Array.isArray(refs)) throw new ApiError('refs 必须是数组', { status: 400 })
  if (refs.length > MAX_REFS) throw new ApiError(`Seedream 5.5 最多支持 ${MAX_REFS} 张参考图，当前 ${refs.length} 张`, { status: 400 })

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
  if (!RESOLUTIONS.has(resolution)) throw new ApiError('分辨率必须是 1K / 1.5K / 2K', { status: 400 })

  let outputFormat = options.outputFormat || defaults.outputFormat || 'png'
  if (!FORMATS.has(outputFormat)) throw new ApiError('输出格式必须是 png / jpeg', { status: 400 })
  const background = options.background || defaults.background || 'opaque'
  if (!BACKGROUNDS.has(background)) throw new ApiError('背景类型不合法', { status: 400 })
  if (background === 'transparent') {
    if (outputFormat !== 'png') throw new ApiError('透明背景必须使用 PNG 输出格式', { status: 400 })
    outputFormat = 'png'
  }

  const body = {
    model: String(providerCfg?.model || DEFAULT_MODEL).trim(),
    prompt: text,
    size: resolution,
    output_format: outputFormat,
    background,
    response_format: 'b64_json',
    watermark: typeof options.watermark === 'boolean' ? options.watermark
      : (typeof defaults.watermark === 'boolean' ? defaults.watermark : true),
  }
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
      lastError = new ApiError(`连接生图接口失败：${netReason(e)}`, { retryable: true })
      if (attempt < maxRetries) { await sleep(1200 * (attempt + 1), signal); continue }
      throw lastError
    }

    if (!res.ok) {
      const err = await readError(res)
      const retryable = res.status === 429 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504
      if (retryable && attempt < maxRetries) {
        lastError = err
        await sleep(1200 * (attempt + 1), signal)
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
    const info = imageInfoOf(buf, body.output_format === 'jpeg' ? '.jpg' : '.png')
    const ext = info.ext
    const mime = info.mime
    return {
      images: [{ data: buf, ext, mime }],
      meta: {
        provider: id,
        model: body.model,
        size: body.size,
        outputFormat: body.output_format,
        background: body.background,
        remoteUrl,
        requestId: res.headers.get('x-request-id') || res.headers.get('x-tt-logid') || '',
        usage: payload?.usage || null,
      },
    }
  }
  throw lastError || new ApiError('生成失败', { status: 500 })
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
    options: { resolution: '1K', outputFormat: 'png', background: 'opaque', watermark: false },
    signal,
  })
  return {
    ok: true,
    kind: 'probe',
    message: `真实测试成功：生成 ${result.images[0].data.length} 字节图片（${result.meta.model} / ${result.meta.size}）。`,
    meta: result.meta,
  }
}
