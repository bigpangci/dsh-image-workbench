// 对话工具卡片操作：从 presentationMeta 推导可点击动作，并生成带入对话的提示词 / 附件。
import { historyImagePath } from './paths.js'

const ACTION_LABELS = {
  edit: '继续修改',
  reuse: '复用参数',
  chat: '带入对话',
  review: 'AI 评图',
  variant: '生成变体',
  save_asset: '存素材',
}

const DEFAULT_ACTIONS = ['edit', 'reuse', 'chat', 'review', 'variant', 'save_asset']

function cardHistoryId(meta) {
  const m = meta && typeof meta === 'object' ? meta : {}
  if (typeof m.historyId === 'string' && m.historyId) return m.historyId
  if (typeof m.id === 'string' && m.id) return m.id
  if (Array.isArray(m.images)) {
    const first = m.images.find(function (id) { return typeof id === 'string' && id })
    if (first) return first
  }
  return ''
}

/** 返回 [{ id, label, historyId }]，优先使用服务端 presentationMeta.actions。 */
function toolCardActions(meta) {
  const m = meta && typeof meta === 'object' ? meta : {}
  if (m.ok === false) return []
  const fallbackId = cardHistoryId(m)
  const source = Array.isArray(m.actions) && m.actions.length
    ? m.actions
    : (fallbackId ? DEFAULT_ACTIONS.map(function (id) { return { id: id, historyId: fallbackId } }) : [])
  const out = []
  const seen = new Set()
  for (let i = 0; i < source.length; i++) {
    const raw = source[i]
    const action = typeof raw === 'string' ? { id: raw, historyId: fallbackId } : (raw && typeof raw === 'object' ? raw : null)
    if (!action) continue
    const id = String(action.id || '')
    if (!Object.prototype.hasOwnProperty.call(ACTION_LABELS, id)) continue
    const historyId = String(action.historyId || fallbackId || '')
    if (!historyId || seen.has(id + ':' + historyId)) continue
    seen.add(id + ':' + historyId)
    out.push({ id: id, label: ACTION_LABELS[id], historyId: historyId })
  }
  return out
}

function cardActionNeedsChat(actionId) {
  return actionId === 'chat' || actionId === 'review' || actionId === 'variant' || actionId === 'save_asset'
}

function cardActionPrompt(actionId, historyId, meta) {
  const id = String(historyId || '')
  const m = meta && typeof meta === 'object' ? meta : {}
  const prompt = String(m.apiPrompt || m.fullPrompt || m.prompt || '').trim()
  if (actionId === 'review') return `请对生成结果 ${id} 进行 AI 评图，指出问题并给出下一步修改建议。`
  if (actionId === 'variant') return `请基于生成结果 ${id} 生成 2 个变体，保持主体一致，分别调整画风或光线；请先给我预览让我确认。`
  if (actionId === 'save_asset') return `请把生成结果 ${id} 保存到素材库，根据画面内容选择合适分类、名称和标签，并先告诉我整理结果。`
  if (actionId === 'chat') {
    return prompt
      ? `请基于生成结果 ${id} 继续创作。原提示词：${prompt.slice(0, 600)}\n请先告诉我准备怎么调整。`
      : `请基于生成结果 ${id} 继续创作，先告诉我准备怎么调整。`
  }
  return ''
}

function cardActionAttachment(historyId) {
  const id = String(historyId || '')
  if (!id) return null
  return { path: historyImagePath(id, 0), name: 'result-' + id.slice(-8) }
}

export { ACTION_LABELS, cardHistoryId, toolCardActions, cardActionNeedsChat, cardActionPrompt, cardActionAttachment }
