/**
 * 内置画风样张目录：读取 lib/style-samples/manifest.json，并校验图片文件存在。
 *
 * 样张随包内置（lib/ 会被打包发布），只暴露风格 id 与显示名；
 * 图片统一由 /api/image-workbench/file?style=<id> 返回，客户端不直接接触文件路径。
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SAMPLES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'style-samples')
const MANIFEST_FILE = path.join(SAMPLES_DIR, 'manifest.json')
const STYLE_ID_RE = /^[a-z0-9][a-z0-9.-]*$/i

let cache = { mtimeMs: -1, entries: [] }

function loadEntries() {
  try {
    const st = statSync(MANIFEST_FILE)
    if (st.mtimeMs !== cache.mtimeMs) {
      const raw = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8'))
      const list = Array.isArray(raw && raw.styles) ? raw.styles : []
      const seen = new Set()
      const entries = []
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        const id = typeof item.id === 'string' ? item.id.trim() : ''
        const file = typeof item.file === 'string' ? item.file.trim() : ''
        if (!id || !STYLE_ID_RE.test(id) || seen.has(id)) continue
        if (!file || file !== path.basename(file)) continue
        const abs = path.join(SAMPLES_DIR, file)
        if (!existsSync(abs)) continue
        try { if (!statSync(abs).isFile()) continue } catch { continue }
        seen.add(id)
        entries.push({
          id,
          label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : id,
          abs,
        })
      }
      cache = { mtimeMs: st.mtimeMs, entries }
    }
  } catch {
    cache = { mtimeMs: -1, entries: [] }
  }
  return cache.entries
}

/** 当前可用的内置样张元数据（按 manifest 顺序）。 */
export function listStyleSamples() {
  return loadEntries().map(({ id, label }) => ({ id, label }))
}

/** 按风格 id 取样张绝对路径；只接受 manifest 里登记过的安全 id。 */
export function styleSampleFile(id) {
  const key = typeof id === 'string' ? id.trim() : ''
  if (!key || !STYLE_ID_RE.test(key)) return null
  const hit = loadEntries().find((entry) => entry.id === key)
  return hit ? hit.abs : null
}
