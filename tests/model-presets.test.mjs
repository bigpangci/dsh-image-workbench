import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

import { cleanupRoot, makeTempRoot, PNG_1X1, startMockArk, waitForJob } from './helpers.mjs'
import { getConfig, updateConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { abortAllJobs, getJob, startJob } from '../lib/engine.js'
import { findHistory } from '../lib/history.js'
import { previewAssetExtract } from '../lib/asset-actions.js'
import { previewRoleGeneration } from '../lib/role-actions.js'
import { createProject, updateProject } from '../lib/projects.js'
import { previewProjectBatch } from '../lib/project-batch.js'
import { registerProvider } from '../lib/providers/registry.js'
import { createRole } from '../lib/roles.js'

function bodyOf(preview) {
  return {
    mode: 'free',
    prompt: 'preset switch test',
    count: 1,
    presetId: preview,
  }
}

test('冒烟命令使用活动预设，缺密钥可跳过，只有显式 probe 发请求', async () => {
  const dir = makeTempRoot()
  const mock = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const script = fileURLToPath(new URL('../scripts/smoke-seedream.mjs', import.meta.url))
  const env = { ...process.env, DSH_IMAGE_WORKBENCH_DATA_DIR: dir, ARK_API_KEY: '' }
  const run = (...args) => promisify(execFile)(process.execPath, [script, ...args], { env })
  try {
    assert.match((await run()).stdout, /SKIP/)
    await assert.rejects(run('--require-key'), (error) => error.code === 2)
    updateConfig({
      activePresetId: 'smoke-b',
      presets: ['smoke-a', 'smoke-b'].map((id) => ({
        id, name: id, model: id, providerId: 'ark-seedream', baseUrl: mock.baseUrl, apiKey: 'test-secret-smoke',
      })),
    })
    const local = await run('--require-key')
    assert.match(local.stdout, /model=smoke-b/)
    assert.doesNotMatch(local.stdout, /test-secret|key=/)
    assert.equal(mock.requests.length, 0)
    await run('--probe')
    assert.equal(mock.requests.length, 1)
    assert.equal(mock.requests[0].body.model, 'smoke-b')
  } finally {
    await mock.close()
    cleanupRoot(dir)
  }
})

test('model presets: per-generation override, confirm binding, history and project default', async () => {
  const dir = makeTempRoot()
  const mockA = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const mockB = await startMockArk(() => ({ data: [{ b64_json: PNG_1X1.toString('base64') }] }))
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const idA = 'preset-a'
    const idB = 'preset-b'
    updateConfig({
      activePresetId: idA,
      presets: [
        { id: idA, name: '主力 A', providerId: 'ark-seedream', baseUrl: mockA.baseUrl, apiKey: 'key-a', model: 'model-a', pricePerImage: 1, priceCurrency: 'CNY', concurrency: 1 },
        { id: idB, name: '备用 B', providerId: 'ark-seedream', baseUrl: mockB.baseUrl, apiKey: 'key-b', model: 'model-b', pricePerImage: 3, priceCurrency: 'CNY', concurrency: 1 },
      ],
      defaults: {
        resolution: '1K', aspect: '3:4', outputFormat: 'png', background: 'opaque', watermark: false,
        promptMaxChars: 300, compactPrompt: true,
      },
    })

    const preview = await fetch(`${base}/api/image-workbench/workbench/generate/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...bodyOf(idB), sessionId: 'preset-session' }),
    }).then((r) => r.json())
    assert.equal(preview.ok, true)
    assert.equal(preview.preview.presetId, idB)
    assert.equal(preview.preview.presetName, '备用 B')
    assert.equal(preview.preview.model, 'model-b')
    assert.equal(preview.preview.cost.known, true)
    assert.equal(preview.preview.cost.amount, 3)

    // 预览后修改预设模型：旧确认令牌必须 409，不能按新模型提交
    updateConfig({ presets: [{ id: idB, model: 'model-b2' }] })
    const stale = await fetch(`${base}/api/image-workbench/workbench/generate`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmToken: preview.confirmToken, sessionId: 'preset-session' }),
    })
    assert.equal(stale.status, 409)

    const preview2 = await fetch(`${base}/api/image-workbench/workbench/generate/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...bodyOf(idB), sessionId: 'preset-session' }),
    }).then((r) => r.json())
    assert.equal(preview2.preview.model, 'model-b2')
    const generated = await fetch(`${base}/api/image-workbench/workbench/generate`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmToken: preview2.confirmToken, sessionId: 'preset-session' }),
    }).then((r) => r.json())
    assert.equal(generated.ok, true)
    const job = await waitForJob(getJob, generated.jobId)
    assert.equal(job.status, 'done')
    assert.equal(job.presetId, idB)
    assert.equal(job.presetName, '备用 B')
    assert.equal(mockA.requests.length, 0)
    assert.equal(mockB.requests.length, 1)
    assert.equal(mockB.requests[0].body.model, 'model-b2')
    assert.equal(mockB.requests[0].headers.authorization, 'Bearer key-b')
    const record = findHistory(job.items[0].historyId)
    assert.equal(record.presetId, idB)
    assert.equal(record.presetName, '备用 B')
    assert.equal(record.model, 'model-b2')

    // 重试沿用历史记录的预设
    const retry = await fetch(`${base}/api/image-workbench/history/${encodeURIComponent(record.id)}/retry/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
    }).then((r) => r.json())
    assert.equal(retry.ok, true)
    assert.equal(retry.preview.presetId, idB)
    assert.equal(retry.preview.model, 'model-b2')

    // 显式未知预设报错
    const bad = await fetch(`${base}/api/image-workbench/workbench/generate/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...bodyOf('missing-preset') }),
    }).then((r) => r.json())
    assert.match(String(bad.error || ''), /模型预设不存在/)

    // 角色 / 素材提取请求可携带预设
    const role = createRole({ name: '预设角色', appearance: '短发、深色外套' })
    const rolePreview = previewRoleGeneration(role.id, { kind: 'portrait', presetId: idB })
    assert.equal(rolePreview.prep.plan.presetId, idB)
    assert.equal(rolePreview.preview.presetId, idB)
    assert.equal(rolePreview.preview.presetName, '备用 B')
    const assetPreview = previewAssetExtract({
      dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}`,
      type: 'outfit',
      background: 'opaque',
      presetId: idB,
    })
    assert.equal(assetPreview.prep.plan.presetId, idB)
    assert.equal(assetPreview.preview.presetId, idB)

    // 项目默认预设贯穿批量预览
    const project = createProject({ name: '预设项目', shots: [{ title: '镜头 1', prompt: 'project shot', mode: 'free' }] })
    updateProject(project.id, { defaultPresetId: idB })
    const batch = previewProjectBatch(project.id)
    assert.equal(batch.items[0].ok, true)
    assert.equal(batch.items[0].presetId, idB)
    assert.equal(batch.items[0].presetName, '备用 B')
    assert.equal(batch.successful[0].plan.presetId, idB)
    assert.equal(batch.successful[0].plan.providerCfg.model, 'model-b2')

    // 原预设被删除后，重试默认报错；显式选择替代预设可继续预览
    updateConfig({ removePresetIds: [idB] })
    const missingRetry = await fetch(`${base}/api/image-workbench/history/${encodeURIComponent(record.id)}/retry/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
    })
    assert.equal(missingRetry.status, 400)
    assert.match(String((await missingRetry.json()).error || ''), /模型预设不存在/)
    const replacementRetry = await fetch(`${base}/api/image-workbench/history/${encodeURIComponent(record.id)}/retry/preview`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ presetId: idA }),
    }).then((r) => r.json())
    assert.equal(replacementRetry.ok, true)
    assert.equal(replacementRetry.preview.presetId, idA)
    assert.equal(replacementRetry.preview.model, 'model-a')
  } finally {
    abortAllJobs()
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    await mockA.close()
    await mockB.close()
    cleanupRoot(dir)
  }
})

test('model preset queue concurrency is enforced per preset', async () => {
  const dir = makeTempRoot()
  const providerId = `preset-queue-provider-${Date.now()}`
  const pending = []
  registerProvider({
    id: providerId,
    label: 'Preset Queue Provider',
    description: '验证按预设并发',
    capabilities: {
      maxRefs: 1,
      resolutions: ['1K'],
      aspects: ['1:1'],
      outputFormats: ['png'],
      backgrounds: ['opaque'],
      supportsTransparent: false,
      maxImagesPerRequest: 1,
    },
    configDefaults: {
      baseUrl: 'https://queue.example/v1',
      apiKey: '',
      apiKeyEnv: 'QUEUE_KEY',
      model: 'queue',
      timeoutSec: 10,
      retry: 0,
      concurrency: 1,
    },
    validateConfig() { return [] },
    generate({ providerCfg, prompt }) {
      return new Promise((resolve) => {
        pending.push({
          model: providerCfg.model,
          prompt,
          finish() { resolve({ images: [{ data: PNG_1X1, ext: '.png', mime: 'image/png' }], meta: { model: providerCfg.model } }) },
        })
      })
    },
  })
  try {
    updateConfig({
      activePresetId: 'queue-a',
      presets: [
        { id: 'queue-a', name: 'Queue A', providerId, model: 'queue-a', apiKey: 'key-a', concurrency: 1 },
        { id: 'queue-b', name: 'Queue B', providerId, model: 'queue-b', apiKey: 'key-b', concurrency: 1 },
      ],
      defaults: {
        resolution: '1K', aspect: '1:1', outputFormat: 'png', background: 'opaque',
        watermark: false, promptMaxChars: 300, compactPrompt: true,
      },
    })
    const jobA1 = startJob({ mode: 'free', prompt: 'a1', count: 1, presetId: 'queue-a' })
    const jobA2 = startJob({ mode: 'free', prompt: 'a2', count: 1, presetId: 'queue-a' })
    const jobB1 = startJob({ mode: 'free', prompt: 'b1', count: 1, presetId: 'queue-b' })
    const waitForPending = async (count) => {
      const deadline = Date.now() + 1500
      while (pending.length < count && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10))
    }
    await waitForPending(2)
    const labelOf = (item) => (item.prompt.includes('a1') ? 'a1' : item.prompt.includes('b1') ? 'b1' : item.prompt.includes('a2') ? 'a2' : '')
    assert.deepEqual(pending.map(labelOf).sort(), ['a1', 'b1'])
    pending[0].finish()
    await waitForPending(3)
    assert.equal(labelOf(pending[2]), 'a2')
    pending[1].finish()
    pending[2].finish()
    for (const id of [jobA1, jobA2, jobB1]) {
      const job = await waitForJob(getJob, id)
      assert.equal(job.status, 'done')
      assert.equal(Boolean(job.presetId), true)
    }
  } finally {
    abortAllJobs()
    cleanupRoot(dir)
  }
})
