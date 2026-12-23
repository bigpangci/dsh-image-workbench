// 参考图拖拽共享状态与落槽意图：拖入前即可显示「追加 / 替换 / 拒绝」。
import { SLOT_DEFS } from './constants.js'

let activePayload = null

function setRefDragPayload(payload) {
  activePayload = payload && typeof payload === 'object' ? payload : null
}

function peekRefDragPayload() {
  return activePayload
}

function clearRefDragPayload() {
  activePayload = null
}

function payloadUid(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (payload.uid) return String(payload.uid)
  if (payload.kind === 'library' && payload.entry) return 'library:' + payload.entry.category + ':' + payload.entry.id
  if (payload.kind === 'history' && payload.id) return 'history:' + payload.id + ':' + (payload.index || 0)
  return ''
}

/**
 * 判断把 payload 拖到某个槽位会发生什么。
 * 返回 { action: 'append' | 'replace' | 'reject', label, reason }。
 */
function slotDropIntent(slots, slot, payload, modeDef, maxRefs) {
  const map = slots && typeof slots === 'object' ? slots : {}
  const allowed = (modeDef && modeDef.slots) || []
  const def = SLOT_DEFS[slot] || { label: slot }
  if (allowed.length && allowed.indexOf(slot) < 0) {
    return { action: 'reject', label: '无法放入', reason: '当前模式没有「' + def.label + '」槽位' }
  }
  const list = Array.isArray(map[slot]) ? map[slot] : []
  const uid = payloadUid(payload)
  if (uid && list.some(function (item) { return item && item.uid === uid })) {
    return { action: 'reject', label: '无法放入', reason: '这张参考图已在「' + def.label + '」槽位中' }
  }
  const limit = Math.max(1, Number(maxRefs) || 10)
  let total = 0
  allowed.forEach(function (s) { total += (map[s] || []).length })
  if (!allowed.length) total = list.length
  if (total >= limit) {
    return { action: 'reject', label: '无法放入', reason: '参考图已满 ' + limit + ' 张，请先移除一张' }
  }
  if (slot === 'base') {
    return { action: list.length ? 'replace' : 'append', label: list.length ? '替换原图' : '放到原图', reason: '' }
  }
  return { action: 'append', label: '追加到' + def.label, reason: '' }
}

function nextTargetSlot(order, current, step) {
  const list = Array.isArray(order) ? order : []
  if (!list.length) return current
  const index = Math.max(0, list.indexOf(current))
  const next = (index + step + list.length) % list.length
  return list[next]
}

export { setRefDragPayload, peekRefDragPayload, clearRefDragPayload, payloadUid, slotDropIntent, nextTargetSlot }
