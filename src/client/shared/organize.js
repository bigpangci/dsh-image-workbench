// 客户端自动整理辅助：生成结果缩略图与 64 位 dHash（不依赖服务端图像解码）。
import { apiPost } from './api.js'
import { API } from './constants.js'
import { historyImagePath } from './paths.js'

const attempted = new Set()

function loadImage(blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob)
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = function () { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('缩略图加载失败')) }
    img.src = url
  })
}

function drawToCanvas(img, width, height) {
  const w = img.width || img.naturalWidth || 0
  const h = img.height || img.naturalHeight || 0
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas')
  ctx.drawImage(img, 0, 0, w || width, h || height, 0, 0, width, height)
  return { canvas, ctx }
}

function makeThumbnail(img) {
  const w = img.width || img.naturalWidth || 0
  const h = img.height || img.naturalHeight || 0
  const max = 256
  const scale = Math.min(1, max / Math.max(w || 1, h || 1))
  const tw = Math.max(1, Math.round((w || 256) * scale))
  const th = Math.max(1, Math.round((h || 256) * scale))
  const { canvas } = drawToCanvas(img, tw, th)
  let dataUrl = ''
  try { dataUrl = canvas.toDataURL('image/webp', 0.82) } catch (e) { dataUrl = '' }
  if (!/^data:image\/webp;base64,/.test(dataUrl)) dataUrl = canvas.toDataURL('image/jpeg', 0.82)
  return dataUrl
}

function makePhash(img) {
  const { ctx } = drawToCanvas(img, 9, 8)
  const data = ctx.getImageData(0, 0, 9, 8).data
  const gray = []
  for (let i = 0; i < 72; i++) {
    const o = i * 4
    gray.push(Math.round((data[o] * 299 + data[o + 1] * 587 + data[o + 2] * 114) / 1000))
  }
  let hex = ''
  let nibble = 0
  let bits = 0
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const bit = gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1 : 0
      nibble = (nibble << 1) | bit
      bits++
      if (bits === 4) {
        hex += nibble.toString(16)
        nibble = 0
        bits = 0
      }
    }
  }
  return hex
}

/** 为已完成的历史结果生成缩略图与 dHash 并上传；同一记录只尝试一次。 */
export async function ensureHistoryThumbnail(record, opts) {
  if (!record || !record.id || !record.files || !record.files[0]) return null
  if (record.org && record.org.thumb) return { ok: true, skipped: true }
  if (opts && opts.force) attempted.delete(record.id)
  if (attempted.has(record.id)) return null
  attempted.add(record.id)
  try {
    const res = await fetch(historyImagePath(record.id, 0), { credentials: 'same-origin', cache: 'no-store' })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const blob = await res.blob()
    const img = await loadImage(blob)
    const dataUrl = makeThumbnail(img)
    const phash = makePhash(img)
    if (typeof img.close === 'function') { try { img.close() } catch (e) { /* ignore */ } }
    const result = await apiPost('/history/' + encodeURIComponent(record.id) + '/thumb', { dataUrl, phash })
    return { ok: true, result, dataUrl }
  } catch (e) {
    attempted.delete(record.id)
    return null
  }
}

export function historyThumbUrl(historyId) {
  return API + '/file?thumb=' + encodeURIComponent(String(historyId || ''))
}

export const __test = { makePhash }
