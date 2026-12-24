// 历史版本链分组：同一 threadId 的结果折叠为一条版本链，旧记录无 threadId 时视为单版本链。
function threadIdOf(record) {
  if (!record || typeof record !== 'object') return ''
  return String(record.threadId || record.id || '')
}

function timeOf(record) {
  return String((record && (record.createdAt || record.updatedAt)) || '')
}

function chronological(list) {
  return list.slice().sort(function (a, b) {
    const left = timeOf(a)
    const right = timeOf(b)
    if (left !== right) return left.localeCompare(right)
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
}

/**
 * 返回 { visible, meta }。
 * - meta[recordId] = { threadId, count, version, latestId, isLatest, expanded }
 *   version 按创建时间升序从 1 开始；latest 为链内最新一条。
 * - visible 默认每链只显示最新一条；expandedThreads[threadId] 为真时按新→旧顺序展开整条链。
 * - 输入顺序应保持历史列表的“新→旧”，输出链顺序按输入中首次出现的位置排列。
 */
export function threadView(records, expandedThreads) {
  const list = (Array.isArray(records) ? records : []).filter(function (r) { return r && r.id })
  const expanded = expandedThreads && typeof expandedThreads === 'object' ? expandedThreads : {}
  const groups = new Map()
  for (const record of list) {
    const key = threadIdOf(record)
    if (!key) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(record)
  }
  const meta = {}
  const visible = []
  for (const [threadId, group] of groups) {
    const sorted = chronological(group)
    const count = sorted.length
    const latest = sorted[count - 1]
    const isExpanded = expanded[threadId] === true
    sorted.forEach(function (record, index) {
      meta[record.id] = {
        threadId: threadId,
        count: count,
        version: index + 1,
        latestId: latest.id,
        isLatest: record.id === latest.id,
        expanded: isExpanded,
      }
    })
    if (count <= 1) {
      visible.push(sorted[0])
    } else if (isExpanded) {
      for (let i = count - 1; i >= 0; i--) visible.push(sorted[i])
    } else {
      visible.push(latest)
    }
  }
  return { visible: visible, meta: meta }
}

export { threadIdOf }

/** /history?ids 单次只返回前 100 项。顺序分批，切换工作区后停止后续读取。 */
export async function loadHistoryRecords(ids, read, signal) {
  const unique = [...new Set(ids.filter(Boolean))]
  const records = Object.create(null)
  for (let offset = 0; offset < unique.length; offset += 100) {
    signal.throwIfAborted()
    const batch = unique.slice(offset, offset + 100)
    const page = await read('/history?ids=' + encodeURIComponent(batch.join(',')), { signal })
    signal.throwIfAborted()
    for (const record of page.items) {
      if (record?.id) records[record.id] = record
    }
  }
  return records
}
