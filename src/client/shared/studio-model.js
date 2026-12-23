/** 工作台交互纯函数。选材只生成计划，确认前不写入槽位或使用记录。 */
import { activeRefsOf, slotForShelfAsset } from './slots.js'
import { libraryPath } from './paths.js'

export function planLibrarySelection(entries, slots, mode, limit, target = '') {
  const next = { ...slots }
  const available = Math.max(0, (Number(limit) || 0) - activeRefsOf(slots, mode).length)
  const added = []
  const rows = entries.map(entry => {
    const slot = target || slotForShelfAsset('library', entry.category, '', mode)
    const uid = 'library:' + entry.category + ':' + entry.id
    const current = next[slot] || []
    const file = entry.cover || entry.images?.[0]?.file
    let error = ''
    if (!mode.slots.includes(slot) || slot === 'base') error = '请选择其他槽位'
    else if (!file) error = '缺少封面'
    else if (current.some(r => r.uid === uid || (r.type === 'library' && r.id === entry.id && r.category === entry.category))) error = '已在槽位中'
    else if (added.length >= available) error = '超出上限'
    if (!error) {
      next[slot] = current.concat({
        uid, role: slot, type: 'library', category: entry.category, id: entry.id, file,
        name: entry.name, label: entry.name, description: entry.description || '', path: libraryPath(entry),
      })
      added.push(entry)
    }
    return { entry, slot, error }
  })
  return { rows, next, available, valid: added.length > 0 && added.length === rows.length }
}

export function reviewSuggestionText({ prompt = '', suggestions = [], picked = [], suggestedPrompt = '', edited = null } = {}) {
  if (edited !== null && edited !== undefined) return edited
  const list = Array.isArray(suggestions) ? suggestions : []
  const chosen = (Array.isArray(picked) ? picked : []).map((i) => list[i]).filter(Boolean)
  if (chosen.length) return [prompt, ...chosen].filter(Boolean).join('\n')
  return suggestedPrompt || ''
}

export function compareVisibleSide(split, pinned, held) {
  if (split) return 'both'
  if (held === 'a' || held === 'b') return held
  if (pinned === 'a' || pinned === 'b') return pinned
  return 'both'
}

export function clampView(scale, x, y) {
  const zoom = Math.min(8, Math.max(1, scale))
  if (zoom === 1) return { scale: 1, x: 0, y: 0 }
  const bound = (zoom - 1) / 2
  const clamp = n => Math.max(-bound, Math.min(bound, n))
  return { scale: zoom, x: clamp(x), y: clamp(y) }
}

export function zoomView(view, factor, x = 0, y = 0) {
  const scale = Math.min(8, Math.max(1, view.scale * factor))
  const ratio = scale / view.scale
  return clampView(scale, x - (x - view.x) * ratio, y - (y - view.y) * ratio)
}

export function taskStatusInfo(job) {
  const status = String((job && job.status) || '')
  const stage = String((job && job.stage) || '')
  const done = Math.max(0, Number(job && job.completed) || 0)
  const failed = Math.max(0, Number(job && job.failed) || 0)
  const cancelled = Math.max(0, Number(job && job.cancelled) || 0)
  if (status === 'submitting') {
    if (/保存|写入|落盘/.test(stage)) return { key: 'saving', label: '保存中' }
    return { key: 'queued', label: '提交中' }
  }
  if (status === 'running') {
    if (/保存|写入|落盘/.test(stage)) return { key: 'saving', label: '保存中' }
    if (/排队|准备|恢复/.test(stage)) return { key: 'queued', label: '排队中' }
    return { key: 'running', label: '生成中' }
  }
  if (status === 'cancelled') return { key: 'cancelled', label: '已取消' }
  if (status === 'failed') return { key: 'failed', label: '失败' }
  if (status === 'done') {
    if ((failed > 0 || cancelled > 0) && done > 0) return { key: 'partial', label: '部分完成' }
    if (failed > 0 && done === 0) return { key: 'failed', label: '失败' }
    if (cancelled > 0 && done === 0) return { key: 'cancelled', label: '已取消' }
    return { key: 'done', label: '已完成' }
  }
  return { key: 'unknown', label: status || '未知' }
}

export function taskStatusLabel(status) {
  if (status === 'running') return '生成中'
  if (status === 'submitting') return '提交中'
  if (status === 'done') return '已完成'
  if (status === 'failed') return '失败'
  if (status === 'cancelled') return '已取消'
  return status || ''
}

export function taskItemStatusLabel(status) {
  if (status === 'queued') return '排队中'
  if (status === 'running') return '生成中'
  if (status === 'done') return '已完成'
  if (status === 'failed') return '失败'
  if (status === 'cancelled') return '已取消'
  return ''
}

export function taskProgressText(job) {
  const count = Math.max(1, Number(job && job.count) || 1)
  const done = Math.max(0, Number(job && job.completed) || 0)
  const failed = Math.max(0, Number(job && job.failed) || 0)
  const cancelled = Math.max(0, Number(job && job.cancelled) || 0)
  const processed = Math.min(count, done + failed + cancelled)
  return '已完成 ' + processed + ' / ' + count + ' 张'
}

export function taskSummary(job, records) {
  const count = Math.max(1, Number(job.count) || 1)
  const done = Number(job.completed) || 0
  const failed = Number(job.failed) || 0
  const cancelled = Number(job.cancelled) || 0
  const items = job.items || []
  const retries = items.filter(it => it.status === 'failed' && it.historyId)
  const finished = items.filter(it => it.status === 'done').map(it => records.get(it.historyId))
  const currency = finished[0]?.costCurrency
  const priced = done > 0 && finished.length === done && currency && finished.every(r =>
    r?.costKnown && Number.isFinite(r.cost) && r.costCurrency === currency)
  return {
    count, done, failed, cancelled, retries,
    processed: Math.min(count, done + failed + cancelled),
    amount: priced ? finished.reduce((sum, r) => sum + r.cost, 0).toFixed(2) + ' ' + currency : '',
  }
}
