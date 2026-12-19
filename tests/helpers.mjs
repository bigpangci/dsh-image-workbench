import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { __setRootForTest, ensureDirs } from '../lib/paths.js'
import { __resetConfigCacheForTest, getConfig, loadConfig, updateConfig } from '../lib/config.js'
import { invalidateLibrary } from '../lib/library.js'

export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nX0AAAAASUVORK5CYII=',
  'base64',
)

export function makeTempRoot(prefix = 'dsh-iwb-') {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix))
  __setRootForTest(dir)
  __resetConfigCacheForTest()
  loadConfig()
  invalidateLibrary()
  ensureDirs()
  return dir
}

export function restoreRoot() {
  __setRootForTest('')
  __resetConfigCacheForTest()
  loadConfig()
}

export function cleanupRoot(dir) {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
  restoreRoot()
}

/** 配置一个指向本地 mock Ark 服务的 Provider。 */
export function configureMockProvider(baseUrl, extra = {}) {
  const cfg = getConfig()
  const preset = (cfg.presets || []).find((p) => p.providerId === 'ark-seedream') || (cfg.presets || [])[0] || null
  const id = preset ? preset.id : 'preset-ark-seedream'
  const { defaults: extraDefaults, ...presetExtra } = extra || {}
  updateConfig({
    activePresetId: id,
    presets: [{
      id,
      name: (preset && preset.name) || 'Seedream 测试',
      providerId: 'ark-seedream',
      baseUrl,
      apiKey: 'test-key',
      model: 'doubao-seedream-5-5-261028',
      timeoutSec: 30,
      retry: 0,
      concurrency: 2,
      ...presetExtra,
    }],
    defaults: {
      resolution: '1K',
      aspect: '3:4',
      outputFormat: 'png',
      background: 'opaque',
      watermark: false,
      promptMaxChars: 300,
      compactPrompt: true,
      ...(extraDefaults || {}),
    },
  })
}

export async function startMockArk(handler) {
  const requests = []
  const server = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const text = Buffer.concat(chunks).toString('utf8')
    let body = null
    try { body = text ? JSON.parse(text) : null } catch { body = text }
    const record = { method: req.method, url: req.url, headers: req.headers, body }
    requests.push(record)
    await new Promise((r) => setTimeout(r, 0))
    try {
      const out = handler ? await handler(record, res) : null
      if (out && !res.writableEnded) {
        const payload = out.body !== undefined ? out.body : out
        const raw = Buffer.isBuffer(payload) || payload instanceof Uint8Array
          ? payload
          : typeof payload === 'string' ? payload : JSON.stringify(payload)
        res.writeHead(out.status || 200, out.headers || { 'content-type': 'application/json', 'x-request-id': 'req-test-1' })
        res.end(raw)
      }
    } catch (e) {
      if (!res.writableEnded) {
        res.writeHead(500, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { message: String(e?.message || e) } }))
      }
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const addr = server.address()
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v3`
  return {
    baseUrl,
    requests,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.()
      server.close(resolve)
    }),
  }
}

export async function waitForJob(getJob, id, timeoutMs = 4000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const job = getJob(id)
    if (job && job.status !== 'running') return job
    await new Promise((r) => setTimeout(r, 20))
  }
  throw new Error('job did not finish in time')
}
