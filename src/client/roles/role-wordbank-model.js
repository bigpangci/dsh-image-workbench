// 角色词卡纯逻辑：字段上限、分类映射与追加去重。

/** 与服务端 lib/roles.js TEXT_FIELDS 保持一致的字段长度上限。 */
const ROLE_FIELD_LIMITS = {
  face: 2000,
  hair: 2000,
  eyes: 500,
  body: 500,
  signature: 1200,
  defaultOutfit: 120,
}

const WORDCARD_FIELD_TO_GROUP = {
  face: 'face',
  hair: 'hair',
  eyes: 'eyes',
  body: 'body',
  signature: 'accessories',
  defaultOutfit: 'outfit',
}

const WORDCARD_GROUP_LABELS = {
  hair: '发型',
  eyes: '眼睛',
  face: '脸型',
  body: '体型',
  accessories: '标志配饰',
  outfit: '默认服装',
}

const WORDCARD_GROUP_KEYS = ['hair', 'eyes', 'face', 'body', 'accessories', 'outfit']

function cleanWord(word) {
  return typeof word === 'string' ? word.trim() : ''
}

export function wordcardGroupForField(fieldKey) {
  return WORDCARD_FIELD_TO_GROUP[fieldKey] || ''
}

export function wordcardGroupLabel(groupKey) {
  return WORDCARD_GROUP_LABELS[groupKey] || ''
}

export function fieldMaxLenOf(fieldKey) {
  return ROLE_FIELD_LIMITS[fieldKey] || 0
}

export function fieldHasWord(value, word) {
  const w = cleanWord(word)
  if (!w) return false
  return String(value == null ? '' : value).includes(w)
}

/**
 * 把词条追加到字段：已有则返回 exists，无变化；非空字段用「，」连接。
 * 超过 maxLen 时不写入并返回 too_long。
 */
export function insertWord(value, word, maxLen = 0) {
  const current = String(value == null ? '' : value)
  const w = cleanWord(word)
  if (!w) return { ok: false, reason: 'invalid', value: current }
  if (fieldHasWord(current, w)) return { ok: false, reason: 'exists', value: current }
  const base = current.trim().replace(/[，,、\s]+$/, '')
  const next = base ? base + '，' + w : w
  const limit = Number(maxLen) > 0 ? Math.floor(Number(maxLen)) : 0
  if (limit && next.length > limit) return { ok: false, reason: 'too_long', value: current, limit: limit }
  return { ok: true, reason: 'added', value: next }
}

export {
  ROLE_FIELD_LIMITS,
  WORDCARD_FIELD_TO_GROUP,
  WORDCARD_GROUP_LABELS,
  WORDCARD_GROUP_KEYS,
}
