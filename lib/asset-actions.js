/**
 * 素材创作与生图引擎的联动：
 *   把参考图中的服饰 / 发型 / 姿势 / 场景 / 道具「拆」出来，
 *   调用当前生图 Provider 生成干净的素材图（类似在线素材库的服装图），
 *   并把结果写入本地素材库（library/<category>/），之后可直接当作参考素材使用。
 *
 * 需要已配置可用的生图 Provider；调用会计费，由 UI 明确提示。
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { estimateLayerResultCost, recordSpend } from './budget.js'
import { getConfig, resolvePreset } from './config.js'
import { planGeneration, promptSummaryOfPlan, publicPlanPreview, runOne, saveOutput, startTaskJob } from './engine.js'
import { appendHistory, outputAbs } from './history.js'
import { readImageSize } from './image-meta.js'
import { mimeOf, saveEntry, sniffImage } from './library.js'
import { saveTempRef } from './refs.js'
import { recordUsage } from './usage.js'

export const ASSET_EXTRACT_TYPES = {
  outfitSet: {
    label: '服饰套装',
    category: 'outfits',
    aspect: '3:4',
    layerSupported: true,
    layerPrompt: '把画面中整套服装与配饰按件拆分为独立图层，去掉人物身体与背景；只拆分不重绘，保留原图版型、颜色、花纹与材质，不要新增元素。',
    prompt: '从参考图中完整提取整套服装与配饰，去掉人物、身体和背景，以干净的服装素材图展示：服装平铺或正面完整展示，版型、颜色、花纹、材质与细节与参考图一致，纯色背景，居中，无人物，无文字，无水印，不要添加原图没有的装饰。',
  },
  outfit: {
    label: '服饰单品',
    category: 'outfits',
    aspect: '3:4',
    layerSupported: true,
    layerPrompt: '把画面中这件服装或配饰拆分为独立图层，去掉人物身体与背景；只拆分不重绘，保留原图版型、颜色、纹理与材质，不要新增元素。',
    prompt: '从参考图中完整提取这件服装或配饰，去掉人物、身体和背景，以干净的服装素材图展示：单件平铺或正面完整展示，版型、颜色、花纹、材质与细节与参考图一致，纯色背景，居中，无人物，无文字，无水印，不要添加原图没有的装饰。',
  },
  hair: {
    label: '发型',
    category: 'hairs',
    aspect: '3:4',
    layerSupported: true,
    layerPrompt: '把画面中人物的发型与发饰拆分为独立图层，尽量去掉脸部、身体与背景；只拆分不重绘，保留原图发色、长度、刘海、卷度与发饰。',
    prompt: '从参考图中提取发型与发色，展示在无脸模特头模上：发色、长度、刘海、卷度与发饰与参考图一致，纯色背景，居中，无人物五官，无文字，无水印。',
  },
  pose: {
    label: '姿势',
    category: 'poses',
    aspect: '3:4',
    layerSupported: false,
    prompt: '提取参考图中人物的动作与姿势，重绘为干净的姿势参考图：全身入镜，中性体型，简洁纯色服装，自然光影，保持动作、手势、朝向与镜头角度一致，纯色背景，无场景，无文字，无水印。',
  },
  scene: {
    label: '场景',
    category: 'scenes',
    aspect: '4:3',
    layerSupported: true,
    layerPrompt: '把画面中的场景环境拆分为独立图层（背景、建筑、主要陈设），尽量去掉人物与主体；只拆分不重绘，保留布局、光线与色调。',
    prompt: '从参考图中提取场景环境，生成没有人物的干净场景素材图：保持环境布局、建筑、光线、色调与氛围一致，去除人物与主体，画面干净完整，无文字，无水印。',
  },
  prop: {
    label: '道具',
    category: 'props',
    aspect: '1:1',
    layerSupported: true,
    layerPrompt: '把画面中这件道具拆分为独立图层，去掉人物、手部与背景；只拆分不重绘，保留造型、颜色、材质与细节，不要新增元素。',
    prompt: '从参考图中完整提取这件道具，去掉人物、手部和背景，以干净的道具素材图展示：物体居中完整，造型、颜色、材质与细节与参考图一致，纯色背景，无文字，无水印，不要添加原图没有的装饰。',
  },
}

function fallbackAssetName(value) {
  const raw = String(value || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s+/g, ' ').trim()
  const first = raw.split(/[，,。；;：:\n\r]/)[0].trim()
  return (first || raw).slice(0, 18)
}

function requireAssetType(type) {
  const key = type === undefined || type === null || type === '' ? 'outfit' : String(type)
  const spec = Object.hasOwn(ASSET_EXTRACT_TYPES, key) ? ASSET_EXTRACT_TYPES[key] : null
  if (!spec) throw Object.assign(new Error(`未知的素材提取类型：${key}`), { status: 400 })
  return { key, spec }
}

function extractPromptFor(spec, transparent) {
  if (!transparent) return spec.prompt
  const rewritten = String(spec.prompt || '').replace(/纯色背景/g, '透明背景')
  const suffix = rewritten.includes('透明背景')
    ? '无场景背景，主体边缘干净，不要添加纯色底板。'
    : '透明背景 PNG，无场景背景，主体边缘干净，不要添加纯色底板。'
  return rewritten + suffix
}

function normalizeExtractMethod(value, spec, caps) {
  const method = value === 'layer' ? 'layer' : 'generate'
  if (method !== 'layer') return 'generate'
  if (spec.layerSupported !== true) throw Object.assign(new Error(`「${spec.label}」不支持图层拆分，请使用重绘生成`), { status: 400 })
  if (caps.supportsLayerDecomposition !== true) throw Object.assign(new Error('当前模型预设不支持图层拆分（需要 Seedream 5.5）'), { status: 400 })
  return 'layer'
}

function normalizeLayerMaxImages(value) {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.max(2, Math.min(6, n)) : 3
}

function buildExtractPlan(options = {}) {
  const { dataUrl, tmpId, type, name, sourceName, background, presetId } = options
  const { key, spec } = requireAssetType(type)
  let refId = typeof tmpId === 'string' ? tmpId.trim() : ''
  let refName = sourceName || name || '源图'
  if (!refId) {
    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      throw Object.assign(new Error('缺少源图数据'), { status: 400 })
    }
    const tmp = saveTempRef({ name: refName, dataUrl })
    refId = tmp.id
    refName = tmp.name
  }
  const cfg = getConfig()
  const resolved = resolvePreset(cfg, typeof presetId === 'string' ? presetId : '')
  const caps = resolved.caps
  const method = normalizeExtractMethod(options.method, spec, caps)
  const maxImages = normalizeLayerMaxImages(options.maxImages)
  const transparent = method === 'layer' || (background === 'transparent' && caps.supportsTransparent && caps.outputFormats.includes('png'))
  const basePlanOptions = {
    presetId: resolved.presetId,
    mode: 'free',
    refs: [{ type: 'upload', tmpId: refId, role: 'base', label: '', name: refName }],
    aspect: spec.aspect,
    resolution: '1K',
    outputFormat: 'png',
    background: transparent ? 'transparent' : 'opaque',
    watermark: false,
    count: 1,
  }
  const plan = planGeneration({
    ...basePlanOptions,
    prompt: method === 'layer' ? spec.layerPrompt : extractPromptFor(spec, transparent),
    // 提取素材不是生成完整场景图：不要追加自由创作的默认要求。
    requirement: '',
  })
  if (method === 'layer') {
    plan.layerDecomposition = { maxImages, textRecognition: false, size: '1K' }
  }
  return { key, spec, plan, transparent, tmpId: refId, method, maxImages, layerSize: '1K' }
}

export function previewAssetExtract(options = {}) {
  const prep = buildExtractPlan(options)
  return {
    prep,
    recipe: {
      tmpId: prep.tmpId,
      type: prep.key,
      name: options.name,
      sourceName: options.sourceName,
      background: options.background,
      method: prep.method,
      maxImages: prep.maxImages,
      presetId: prep.plan.presetId,
    },
    preview: {
      kind: 'asset-extract',
      type: prep.key,
      category: prep.spec.category,
      label: prep.spec.label,
      transparent: prep.transparent,
      method: prep.method,
      maxImages: prep.maxImages,
      layerDecomposition: prep.plan.layerDecomposition || null,
      ...publicPlanPreview(prep.plan),
    },
  }
}

/**
 * 创建素材提取后台 job：调用生图模型把参考图中的素材单独呈现，
 * 结果写入本地素材库并返回 { jobId, type, category }。
 */
export function startAssetExtractJob(options = {}, { prepared = null, sessionId = '', toolCall = null, budgetOverride = false } = {}) {
  const prep = prepared || buildExtractPlan(options)
  const title = typeof options.name === 'string' ? options.name.trim().slice(0, 80) : ''
  const fallbackName = fallbackAssetName(options.sourceName)
  if (prep.method === 'layer') return startLayerExtractJob(prep, { title, fallbackName, options, sessionId, toolCall })
  const jobId = startTaskJob({
    kind: 'asset-extract',
    mode: 'free',
    count: 1,
    sessionId,
    toolCall,
    plans: [prep.plan],
    budgetOverride,
    stage: `AI 提取${prep.spec.label}`,
    prompt: prep.plan.prompt,
    requirement: prep.plan.requirement,
    fullPrompt: prep.plan.fullPrompt,
    apiPrompt: prep.plan.apiPrompt,
    model: prep.plan.providerCfg?.model || '',
    aspect: prep.plan.aspect,
    resolution: prep.plan.resolution,
    prompts: [promptSummaryOfPlan(prep.plan, 0)],
    presetId: prep.plan.presetId || '',
    presetName: prep.plan.presetName || '',
    task: async ({ signal, onProgress, job, item }) => {
      const record = await runOne(prep.plan, {
        signal, onProgress, sessionId: job.sessionId, kind: job.kind,
        reservationId: item?.reservationId || '',
      })
      const rel = record.files && record.files[0]
      const abs = rel ? outputAbs(rel) : null
      if (!abs) throw Object.assign(new Error(`${prep.spec.label}已生成，但找不到输出文件`), { status: 500 })
      const buf = readFileSync(abs)
      const ext = sniffImage(buf) || '.png'
      const dataUrl = `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
      const entry = saveEntry({
        category: prep.spec.category,
        name: title || fallbackName || prep.spec.label,
        tags: options.tags,
        description: options.description,
        assetType: prep.key,
        images: [{ name: prep.spec.label, dataUrl }],
        pieces: [{ name: title || prep.spec.label, label: prep.spec.label, cutout: prep.transparent }],
      })
      const summary = {
        type: prep.key,
        category: entry.category,
        entryId: entry.id,
        name: entry.name,
        historyId: record.id,
        file: rel,
        transparent: prep.transparent,
      }
      return {
        historyId: record.id,
        filePath: `/api/image-workbench/file?h=${encodeURIComponent(record.id)}&i=0`,
        result: summary,
        jobResult: summary,
      }
    },
  })
  return { jobId, type: prep.key, category: prep.spec.category }
}

/** 图层拆分后台任务：一次请求返回多个图层，保存历史和素材库条目。 */
function startLayerExtractJob(prep, { title = '', fallbackName = '', options = {}, sessionId = '', toolCall = null } = {}) {
  const plan = prep.plan
  const titleName = title || fallbackName || prep.spec.label
  const jobId = startTaskJob({
    kind: 'asset-extract',
    mode: 'free',
    count: 1,
    sessionId,
    toolCall,
    stage: `图层拆分${prep.spec.label}`,
    prompt: plan.prompt,
    requirement: plan.requirement,
    fullPrompt: plan.fullPrompt,
    apiPrompt: plan.apiPrompt,
    model: plan.providerCfg?.model || '',
    aspect: plan.aspect,
    resolution: plan.resolution,
    prompts: [promptSummaryOfPlan(plan, 0)],
    presetId: plan.presetId || '',
    presetName: plan.presetName || '',
    task: async ({ signal, onProgress, job }) => {
      const sourceDataUri = plan.providerRefs && plan.providerRefs[0] && plan.providerRefs[0].dataUri
      if (!sourceDataUri) throw new Error('缺少图层拆分源图数据')
      const id = `img-${randomUUID()}`
      const started = Date.now()
      const base = {
        id,
        jobId: job.id,
        sessionId: typeof sessionId === 'string' ? sessionId.slice(0, 160) : '',
        kind: job.kind || 'asset-extract',
        mode: 'free',
        prompt: plan.prompt,
        requirement: plan.requirement,
        fullPrompt: plan.fullPrompt,
        apiPrompt: plan.apiPrompt,
        promptChars: plan.promptChars,
        maxChars: plan.maxChars,
        compacted: plan.compacted === true,
        truncation: plan.truncation || null,
        warnings: plan.warnings || [],
        inheritedFrom: [],
        parentHistoryId: '',
        parentImageIndex: 0,
        threadId: id,
        style: '',
        projectId: '',
        shotId: '',
        aspect: plan.aspect,
        resolution: plan.resolution,
        outputFormat: 'png',
        background: 'transparent',
        watermark: false,
        responseFormat: plan.responseFormat || 'url',
        provider: plan.providerId,
        presetId: plan.presetId || '',
        presetName: plan.presetName || '',
        model: plan.providerCfg.model,
        refs: plan.refs,
        requestRefs: [],
        status: 'running',
        files: [],
        error: '',
        createdAt: new Date().toISOString(),
      }
      appendHistory(base)
      try {
        const result = await plan.provider.layerDecompose({
          providerCfg: plan.providerCfg,
          defaults: { ...plan.cfg.defaults, responseFormat: plan.responseFormat, watermark: false },
          image: sourceDataUri,
          prompt: plan.apiPrompt,
          maxImages: prep.maxImages,
          textRecognition: false,
          size: prep.layerSize,
          signal,
          onProgress: (ev) => onProgress?.(ev),
        })
        const layers = Array.isArray(result.layers) ? result.layers : []
        if (!layers.length) throw new Error('图层拆分没有返回图层')
        const files = []
        const layerMeta = []
        const images = []
        const pieces = []
        for (let i = 0; i < layers.length; i++) {
          const layer = layers[i]
          const rel = saveOutput(`${id}-layer-${i + 1}`, { data: layer.data, ext: layer.ext || '.png' })
          files.push(rel)
          const size = layer.width && layer.height ? { width: layer.width, height: layer.height } : readImageSize(layer.data)
          const name = layer.meta && layer.meta.name ? layer.meta.name : `${prep.spec.label} 图层 ${i + 1}`
          layerMeta.push({
            index: i,
            name,
            description: layer.meta && layer.meta.description ? layer.meta.description : '',
            zIndex: layer.meta && Number.isFinite(Number(layer.meta.zIndex)) ? Number(layer.meta.zIndex) : i,
            boundingBox: layer.meta && layer.meta.boundingBox ? layer.meta.boundingBox : null,
            width: size ? size.width : 0,
            height: size ? size.height : 0,
            file: rel,
          })
          const ext = layer.ext || '.png'
          const mime = layer.mime || mimeOf(`x${ext}`)
          images.push({ name, dataUrl: `data:${mime};base64,${layer.data.toString('base64')}` })
          pieces.push({ name, label: name, cutout: true })
        }
        const actualCost = estimateLayerResultCost(plan, layers)
        const done = {
          id,
          status: 'done',
          files,
          meta: { ...(result.meta || {}), layers: layerMeta },
          ms: Date.now() - started,
          error: '',
          cost: actualCost.known ? actualCost.amount : null,
          costCurrency: actualCost.currency,
          costKnown: actualCost.known === true,
          unitPrice: actualCost.unitPrice,
        }
        appendHistory(done)
        try {
          recordUsage({
            historyId: id,
            model: plan.providerCfg.model || '',
            provider: plan.providerId || '',
            presetId: plan.presetId || '',
            presetName: plan.presetName || '',
            kind: job.kind || 'asset-extract',
            projectId: '',
            sessionId: sessionId || '',
            count: layers.length,
            costKnown: actualCost.known === true,
            cost: actualCost.known ? actualCost.amount : null,
            costActual: actualCost.known ? actualCost.amount : null,
            costCurrency: actualCost.currency,
            inputImages: 1,
            generatedImages: layers.length,
            outputTokens: Number(result.meta?.usage?.output_tokens),
            width: layerMeta[0] ? layerMeta[0].width : undefined,
            height: layerMeta[0] ? layerMeta[0].height : undefined,
            requestId: result.meta?.requestId || '',
            responseFormat: result.meta?.responseFormat || plan.responseFormat || '',
            ms: done.ms,
          })
        } catch { /* 用量记录失败不阻塞结果 */ }
        if (actualCost.known && actualCost.amount > 0) {
          try {
            recordSpend({
              amount: actualCost.amount,
              currency: actualCost.currency,
              sessionId: sessionId || '',
              projectId: '',
              historyId: id,
              kind: job.kind || 'asset-extract',
              presetId: plan.presetId || '',
              presetName: plan.presetName || '',
              model: plan.providerCfg.model || '',
              count: layers.length,
            })
          } catch { /* 消费记录失败不阻塞结果 */ }
        }
        onProgress?.({ stage: '保存素材…' })
        const entry = saveEntry({
          category: prep.spec.category,
          name: titleName,
          tags: options.tags,
          description: options.description,
          assetType: prep.key,
          images,
          pieces,
        })
        const summary = {
          type: prep.key,
          category: entry.category,
          entryId: entry.id,
          name: entry.name,
          historyId: id,
          file: files[0],
          transparent: true,
          method: 'layer',
          layers: layers.length,
        }
        return {
          historyId: id,
          filePath: `/api/image-workbench/file?h=${encodeURIComponent(id)}&i=0`,
          result: summary,
          jobResult: summary,
        }
      } catch (e) {
        const aborted = signal?.aborted === true
        appendHistory({ id, status: aborted ? 'cancelled' : 'failed', error: aborted ? '已取消' : String(e?.message || e), ms: Date.now() - started })
        throw e
      }
    },
  })
  return { jobId, type: prep.key, category: prep.spec.category }
}
