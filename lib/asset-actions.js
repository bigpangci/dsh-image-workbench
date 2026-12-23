/**
 * 素材创作与生图引擎的联动：
 *   把参考图中的服饰 / 发型 / 姿势 / 场景 / 道具「拆」出来，
 *   调用当前生图 Provider 生成干净的素材图（类似在线素材库的服装图），
 *   并把结果写入本地素材库（library/<category>/），之后可直接当作参考素材使用。
 *
 * 需要已配置可用的生图 Provider；调用会计费，由 UI 明确提示。
 */
import { readFileSync } from 'node:fs'

import { getConfig, resolvePreset } from './config.js'
import { planGeneration, promptSummaryOfPlan, publicPlanPreview, runOne, startTaskJob } from './engine.js'
import { outputAbs } from './history.js'
import { mimeOf, saveEntry, sniffImage } from './library.js'
import { saveTempRef } from './refs.js'

export const ASSET_EXTRACT_TYPES = {
  outfitSet: {
    label: '服饰套装',
    category: 'outfits',
    aspect: '3:4',
    prompt: '从参考图中完整提取整套服装与配饰，去掉人物、身体和背景，以干净的服装素材图展示：服装平铺或正面完整展示，版型、颜色、花纹、材质与细节与参考图一致，纯色背景，居中，无人物，无文字，无水印，不要添加原图没有的装饰。',
  },
  outfit: {
    label: '服饰单品',
    category: 'outfits',
    aspect: '3:4',
    prompt: '从参考图中完整提取这件服装或配饰，去掉人物、身体和背景，以干净的服装素材图展示：单件平铺或正面完整展示，版型、颜色、花纹、材质与细节与参考图一致，纯色背景，居中，无人物，无文字，无水印，不要添加原图没有的装饰。',
  },
  hair: {
    label: '发型',
    category: 'hairs',
    aspect: '3:4',
    prompt: '从参考图中提取发型与发色，展示在无脸模特头模上：发色、长度、刘海、卷度与发饰与参考图一致，纯色背景，居中，无人物五官，无文字，无水印。',
  },
  pose: {
    label: '姿势',
    category: 'poses',
    aspect: '3:4',
    prompt: '提取参考图中人物的动作与姿势，重绘为干净的姿势参考图：全身入镜，中性体型，简洁纯色服装，自然光影，保持动作、手势、朝向与镜头角度一致，纯色背景，无场景，无文字，无水印。',
  },
  scene: {
    label: '场景',
    category: 'scenes',
    aspect: '4:3',
    prompt: '从参考图中提取场景环境，生成没有人物的干净场景素材图：保持环境布局、建筑、光线、色调与氛围一致，去除人物与主体，画面干净完整，无文字，无水印。',
  },
  prop: {
    label: '道具',
    category: 'props',
    aspect: '1:1',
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

function buildExtractPlan({ dataUrl, tmpId, type, name, sourceName, background, presetId } = {}) {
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
  const transparent = background === 'transparent' && caps.supportsTransparent && caps.outputFormats.includes('png')
  const plan = planGeneration({
    presetId: resolved.presetId,
    mode: 'free',
    prompt: extractPromptFor(spec, transparent),
    refs: [{ type: 'upload', tmpId: refId, role: 'base', label: '', name: refName }],
    aspect: spec.aspect,
    resolution: '1K',
    outputFormat: 'png',
    background: transparent ? 'transparent' : 'opaque',
    watermark: false,
    count: 1,
  })
  return { key, spec, plan, transparent, tmpId: refId }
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
      presetId: prep.plan.presetId,
    },
    preview: {
      kind: 'asset-extract',
      type: prep.key,
      category: prep.spec.category,
      label: prep.spec.label,
      transparent: prep.transparent,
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
