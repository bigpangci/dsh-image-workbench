// 格式化与结果展示辅助（纯函数）。
import { CATS, SLOT_DEFS } from './constants.js'
import { redactTechnicalDetail } from './issue.js'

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

/** 历史记录里记录的图片实际像素（宽×高）；旧记录没有时返回空串。 */
function imageSizeText(record) {
  if (!record) return ''
  const width = Number(record.width)
  const height = Number(record.height)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return ''
  return Math.round(width) + '×' + Math.round(height)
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

function moneySymbol(currency) {
  const cur = String(currency || '').trim().toUpperCase()
  if (!cur || cur === 'CNY' || cur === 'RMB') return '¥'
  if (cur === 'USD') return '$'
  return cur + ' '
}

/** 单张费用：优先用记录里的单价，其次用总费用按图片张数折算；未知时返回空串。 */
function recordUnitCostText(record) {
  if (!record) return ''
  const symbol = moneySymbol(record.costCurrency || record.currency)
  const unit = Number(record.unitPrice)
  if (Number.isFinite(unit) && unit > 0) return symbol + unit.toFixed(2) + '/张'
  const total = Number(record.cost)
  const files = Array.isArray(record.files) ? record.files.filter(Boolean).length : 0
  if (record.costKnown !== false && Number.isFinite(total) && total > 0 && files > 0) {
    return symbol + (total / files).toFixed(2) + '/张'
  }
  return ''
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

function resultChatIntent(record) {
  if (!record || typeof record !== 'object') return ''
  const prompt = String(record.prompt || '').trim()
  return [
    '用这条生成结果继续创作' + (prompt ? '：' + prompt : ''),
    '已附带结果图；请先读取工作台上下文，保持原模式、画风与参数一致。',
  ].join('\n')
}

function friendlyTaskError(raw) {
  const detail = redactTechnicalDetail(String(raw || '').trim())
  if (!detail) return { summary: '', detail: '', requestId: '' }
  const lower = detail.toLowerCase()
  const ridMatch = /request\s*id\s*[:：]?\s*([A-Za-z0-9-]{6,})/i.exec(detail)
  const requestId = ridMatch ? ridMatch[1] : ''
  let summary = ''
  if (/copyright|版权|知识产权/.test(lower)) summary = '可能涉及版权或内容限制，请调整提示词或参考图后重试'
  else if (/sensitive|moderation|safety|内容安全|审核|违规/.test(lower)) summary = '内容可能触发安全审核，请调整提示词或参考图后重试'
  else if (/rate limit|too many requests|429|频繁|限流/.test(lower)) summary = '请求过于频繁，请稍后重试'
  else if (/timeout|timed out|超时/.test(lower)) summary = '请求超时，请稍后重试'
  else if (/invalid api key|unauthorized|401|api key.*(无效|过期)/.test(lower)) summary = 'API Key 无效或已过期，请检查模型设置'
  else if (/quota|balance|余额|配额|402/.test(lower)) summary = '账户余额不足或配额用尽，请检查模型账户'
  else if (/403|forbidden|permission|权限/.test(lower)) summary = '没有权限或请求被拒绝，请检查模型配置后重试'
  else if (/fetch failed|network|econn|网络|socket/.test(lower)) summary = '网络连接失败，请检查网络或接口地址'
  else if (/502|503|504|500|upstream|网关|暂时不可用|服务繁忙/.test(lower)) summary = '上游服务暂时不可用，请稍后重试'
  else if (/请求参数|400|invalid|参数有误/.test(lower)) summary = '请求参数有误，请检查模型设置与提示词后重试'
  else if (/[\u4e00-\u9fff]/.test(detail) && !requestId && detail.length <= 120) summary = detail
  else summary = '生成失败，请展开技术详情查看原始错误，或调整后重试'
  return { summary, detail, requestId }
}

export { groupLibraryItems, formatTime, formatDurationMs, imageSizeText, resultUsageText, recordUnitCostText, roleUsageOfRecord, roleUsageText, baselineRefRoleForPrompt, baselineDefaultsForPrompt, baselineDefaultsForRecord, resultFileExt, aspectBox, slotLabel, clipText, fileKeyOf, outfitSummaryOf, friendlyTaskError, resultChatIntent }
