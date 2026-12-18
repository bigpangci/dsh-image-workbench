// 格式化与结果展示辅助（纯函数）。
import { CATS, SLOT_DEFS } from './constants.js'

function groupLibraryItems(items) {
  const entries = {}
  CATS.forEach(function (c) { entries[c] = [] })
  for (let i = 0; i < (items || []).length; i++) {
    const item = items[i]
    if (!item || !item.category) continue
    if (!entries[item.category]) entries[item.category] = []
    entries[item.category].push(item)
  }
  return entries
}

function formatTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (sameDay) return '今天 ' + hh + ':' + mm
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hh + ':' + mm
}

function formatDurationMs(ms) {
  const n = Number(ms)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 1000) return Math.round(n) + 'ms'
  if (n < 60_000) return (n / 1000).toFixed(1) + 's'
  return Math.floor(n / 60_000) + 'm' + Math.round((n % 60_000) / 1000) + 's'
}

function resultUsageText(record) {
  if (!record) return ''
  const parts = []
  const duration = formatDurationMs(record.ms)
  if (duration) parts.push('耗时 ' + duration)
  const meta = record.meta && typeof record.meta === 'object' ? record.meta : {}
  const usage = meta.usage
  if (usage && typeof usage === 'object') {
    if (usage.generated_images !== undefined) parts.push('图片 ' + usage.generated_images)
    else if (usage.images !== undefined) parts.push('图片 ' + usage.images)
    if (usage.total_tokens !== undefined) parts.push('Token ' + usage.total_tokens)
    else if (usage.output_tokens !== undefined) parts.push('输出 ' + usage.output_tokens + ' Token')
    else if (usage.output_image_tokens !== undefined) parts.push('图片 Token ' + usage.output_image_tokens)
  } else if (typeof usage === 'string' && usage.trim() !== '') {
    parts.push(usage.trim().slice(0, 36))
  }
  if (meta.requestId) parts.push('请求 ' + String(meta.requestId).slice(0, 12))
  return parts.join(' · ')
}

function roleUsageOfRecord(record) {
  const refs = Array.isArray(record && record.refs) ? record.refs : []
  const groups = []
  const map = {}
  refs.forEach(function (ref) {
    if (!ref) return
    const roleId = String(ref.roleId || '')
    const roleName = String(ref.roleName || ref.name || '')
    if (!roleId && !roleName) return
    const key = roleId || roleName
    if (!map[key]) {
      map[key] = { roleId: roleId, roleName: roleName, roleVersion: ref.roleVersion || '', main: false, labels: [] }
      groups.push(map[key])
    }
    const group = map[key]
    if (ref.roleVersion && !group.roleVersion) group.roleVersion = ref.roleVersion
    if (ref.roleMain === true) group.main = true
    const label = String(ref.label || ref.refRole || '参考图')
    if (label && group.labels.indexOf(label) < 0) group.labels.push(label)
  })
  if (groups.length === 1) groups[0].main = true
  return groups
}

function roleUsageText(record) {
  const groups = roleUsageOfRecord(record)
  if (!groups.length) return ''
  return '角色：' + groups.map(function (g) {
    const name = g.roleName || g.roleId
    const ver = g.roleVersion ? ' ' + g.roleVersion : ''
    const labels = g.labels.length ? '（' + g.labels.join(' / ') + '）' : ''
    return (g.main ? '主角 ' : '') + name + ver + labels
  }).join('；')
}

function baselineRefRoleForPrompt(prompt, mode) {
  const text = String(prompt || '')
  if (mode === 'wardrobe') return '服装'
  if (mode === 'pose') return '姿势'
  if (/三视图|转面板|设定图/.test(text)) return '转面板'
  if (/全身|站姿|立绘/.test(text)) return '全身'
  if (/头像|胸像|半身|特写/.test(text)) return '头像'
  if (/服装|换装|服饰/.test(text)) return '服装'
  return '参考图'
}

function baselineDefaultsForPrompt(prompt, mode) {
  const clean = String(prompt || '').replace(/\s+/g, ' ').trim()
  const label = clean ? ('基准 · ' + clean.slice(0, 26)) : '基准参考'
  return {
    refRole: baselineRefRoleForPrompt(clean, mode),
    label: label.slice(0, 80),
  }
}

function baselineDefaultsForRecord(record) {
  return baselineDefaultsForPrompt(record && record.prompt, record && record.mode)
}

function resultFileExt(record) {
  const rel = record && Array.isArray(record.files) ? record.files[0] : ''
  const m = /\.([a-z0-9]+)(?:\?|$)/i.exec(String(rel || ''))
  return m ? `.${m[1].toLowerCase()}` : '.png'
}

function aspectBox(aspect) {
  const parts = String(aspect || '1:1').split(':')
  const w = Number(parts[0]) || 1
  const hgt = Number(parts[1]) || 1
  const max = 22
  if (w >= hgt) return { width: max, height: Math.max(7, Math.round(max * hgt / w)) }
  return { width: Math.max(7, Math.round(max * w / hgt)), height: max }
}

function slotLabel(slot) {
  return (SLOT_DEFS[slot] && SLOT_DEFS[slot].label) || slot
}

function clipText(s, max) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}

function fileKeyOf(file) {
  return String(file.name || '') + ':' + String(file.size || 0) + ':' + String(file.lastModified || 0)
}

function outfitSummaryOf(mode, outfit, ref, inheritLabel) {
  if (mode === 'role') return '角色默认服装'
  if (mode === 'text') return outfit ? '文字：' + String(outfit).trim() : '文字（未填）'
  if (mode === 'reference') {
    if (!ref) return '参考图（未选）'
    return '参考图：' + (ref.name || ref.label || '服饰素材')
  }
  return inheritLabel || '跟随项目'
}

export { groupLibraryItems, formatTime, formatDurationMs, resultUsageText, roleUsageOfRecord, roleUsageText, baselineRefRoleForPrompt, baselineDefaultsForPrompt, baselineDefaultsForRecord, resultFileExt, aspectBox, slotLabel, clipText, fileKeyOf, outfitSummaryOf }
