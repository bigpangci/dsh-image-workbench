// 画风按创作模式草稿的 localStorage 持久化（按会话隔离）。
const STYLE_DRAFTS_STORAGE_PREFIX = 'dsh-iwb:style-drafts:v1'

function styleDraftsStorageKey(sessionId) {
  const sid = String(sessionId || '')
  return STYLE_DRAFTS_STORAGE_PREFIX + ':' + (sid ? encodeURIComponent(sid) : 'default')
}

function sanitizeStyleDrafts(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  Object.keys(raw).slice(0, 24).forEach(function (modeId) {
    if (!modeId || typeof modeId !== 'string') return
    const value = raw[modeId]
    if (typeof value === 'string') out[modeId] = value.slice(0, 80)
  })
  return out
}

function readStyleDrafts(sessionId) {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(styleDraftsStorageKey(sessionId))
    return raw ? sanitizeStyleDrafts(JSON.parse(raw)) : {}
  } catch (e) { return {} }
}

function writeStyleDrafts(sessionId, drafts) {
  if (typeof localStorage === 'undefined') return
  try {
    const key = styleDraftsStorageKey(sessionId)
    const clean = sanitizeStyleDrafts(drafts)
    if (!Object.keys(clean).length) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(clean))
  } catch (e) { /* 隐私模式或配额忽略 */ }
}

export { STYLE_DRAFTS_STORAGE_PREFIX, styleDraftsStorageKey, sanitizeStyleDrafts, readStyleDrafts, writeStyleDrafts }
