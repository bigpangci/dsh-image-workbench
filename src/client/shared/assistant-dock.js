// 工作台底部助手操作条的纯逻辑：目标定义、快捷动作推荐、线程恢复与聊天消息抽取。
import { AI_ASSIST_GOALS, compactAiHistory } from './ai-assist.js'

const DOCK_THREAD_PREFIX = 'dsh-iwb:assistant-dock:v1:'
const MAX_DOCK_ENTRIES = 30
const MAX_DOCK_CHAT_MESSAGES = 12

const DOCK_TARGETS = [
  {
    id: 'prompt', label: '画面描述', fieldLabel: '提示词', placeholder: '问助手，或输入调整意见…',
    hint: '画面描述 = 主体提示词：描述要生成的画面、人物、动作与场景。',
  },
  {
    id: 'requirement', label: '自动要求', fieldLabel: '自动要求', placeholder: '问助手，或输入调整意见…',
    hint: '自动要求 = 会拼接到提示词后的补充约束，例如保持角色一致、不要文字、背景干净。',
  },
]

function dockThreadStorageKey(sessionId) {
  return DOCK_THREAD_PREFIX + (sessionId ? String(sessionId) : 'default')
}

function dockTargetOf(id) {
  const key = id === 'requirement' ? 'requirement' : 'prompt'
  return DOCK_TARGETS.find(function (item) { return item.id === key }) || DOCK_TARGETS[0]
}

function goalOf(label, fallback) {
  const hit = AI_ASSIST_GOALS.find(function (item) { return item[0] === label })
  return hit ? hit[1] : fallback
}

/**
 * 按当前目标、字段内容与最近上下文给出规则驱动的快捷动作。
 * 不调用模型；按钮数量保持克制，主按钮排在最前。
 */
function recommendDockActions(input) {
  const src = input && typeof input === 'object' ? input : {}
  const target = dockTargetOf(src.target).id
  const value = String(src.value || '').trim()
  const context = src.context && typeof src.context === 'object' ? src.context : {}
  if (src.available === false) return []
  const list = []
  if (target === 'requirement') {
    if (!value) {
      list.push({
        id: 'requirement-write', label: '补全要求', kind: 'rewrite', primary: true,
        goal: '根据当前创作模式、项目风格与画面描述，补全一段简洁、明确的自动要求，不要重复画面描述本身。',
      })
    } else {
      list.push({
        id: 'requirement-optimize', label: '润色要求', kind: 'rewrite', primary: true,
        goal: '在保留原意的前提下优化当前自动要求，使其更清晰、可执行、少冗余。',
      })
      list.push({
        id: 'requirement-concise', label: '精简要求', kind: 'rewrite',
        goal: '精简当前自动要求，去掉重复和空泛表述，保留关键约束。',
      })
    }
    return list
  }
  const hasReview = !!String(context.recentReview || '').trim()
  const hasCompare = !!String(context.recentCompare || '').trim()
  if (!value) {
    list.push({
      id: 'prompt-write', label: '帮写一版', kind: 'rewrite', primary: true,
      goal: '根据当前创作模式、项目、画风与参考图信息，补全一版可以直接用于生成的画面描述；不要向用户提问。',
    })
    return list
  }
  if (hasReview) {
    list.push({
      id: 'prompt-review', label: '按评图建议优化', kind: 'rewrite', primary: true,
      goal: '结合最近一次 AI 评图指出的问题和建议，优化当前画面描述；保留已经有效的设定，优先修正被指出的问题。',
    })
    list.push({
      id: 'prompt-optimize', label: '优化润色', kind: 'rewrite',
      goal: '在保留原意与核心设定的前提下优化当前画面描述，使其更具体、更清晰、更有画面感。',
    })
  } else if (hasCompare) {
    list.push({
      id: 'prompt-compare', label: '按对比结论优化', kind: 'rewrite', primary: true,
      goal: '结合最近一次 A/B 对比结论，优化当前画面描述；保留有效设定并吸收推荐方案的优点。',
    })
    list.push({
      id: 'prompt-optimize', label: '优化润色', kind: 'rewrite',
      goal: '在保留原意与核心设定的前提下优化当前画面描述，使其更具体、更清晰、更有画面感。',
    })
  } else {
    list.push({
      id: 'prompt-optimize', label: '优化润色', kind: 'rewrite', primary: true,
      goal: '在保留原意与核心设定的前提下优化当前画面描述，使其更具体、更清晰、更有画面感。',
    })
    list.push({
      id: 'prompt-concrete', label: '更具体', kind: 'rewrite',
      goal: goalOf('更具体', '更具体，补足主体、动作、场景、光线与材质细节'),
    })
  }
  list.push({
    id: 'prompt-deai', label: '去 AI 味', kind: 'rewrite',
    goal: goalOf('去 AI 味', '减少电影感、精修感和空泛大片词，改成真实抓拍与生活化细节，保留原设定'),
  })
  list.push({
    id: 'prompt-concise', label: '更简洁', kind: 'rewrite',
    goal: goalOf('更简洁', '更简洁，去掉冗余形容词，保留关键设定'),
  })
  return list.slice(0, 4)
}

function isSuggestionStale(entry, currentValue) {
  if (!entry || typeof entry !== 'object') return false
  return String(entry.baseValue == null ? '' : entry.baseValue) !== String(currentValue == null ? '' : currentValue)
}

function chatMessagesFromEntries(entries) {
  const out = []
  for (const item of Array.isArray(entries) ? entries : []) {
    if (!item || item.kind !== 'chat') continue
    const role = item.role === 'user' ? 'user' : (item.role === 'assistant' ? 'assistant' : '')
    if (!role) continue
    const content = typeof item.content === 'string' ? item.content.trim() : ''
    if (content) out.push({ role: role, content: content })
  }
  return compactAiHistory(out, MAX_DOCK_CHAT_MESSAGES)
}

function reviveDockEntries(raw) {
  const list = Array.isArray(raw)
    ? raw
    : (raw && typeof raw === 'object' && Array.isArray(raw.entries) ? raw.entries : [])
  const out = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    if (item.kind === 'chat') {
      const role = item.role === 'user' ? 'user' : (item.role === 'assistant' ? 'assistant' : '')
      const content = typeof item.content === 'string' ? item.content.trim() : ''
      if (!role || !content) continue
      out.push({
        id: String(item.id || ''),
        kind: 'chat',
        role: role,
        content: content,
        model: typeof item.model === 'string' ? item.model : '',
        createdAt: Number(item.createdAt) || 0,
      })
      continue
    }
    if (item.kind === 'suggestion') {
      if (item.status === 'running' || item.status === 'error') continue
      const target = dockTargetOf(item.target).id
      const text = typeof item.text === 'string' ? item.text.trim() : ''
      if (!text) continue
      const applied = item.applied === 'replace' || item.applied === 'append' ? item.applied : ''
      out.push({
        id: String(item.id || ''),
        kind: 'suggestion',
        target: target,
        targetLabel: dockTargetOf(target).label,
        baseValue: typeof item.baseValue === 'string' ? item.baseValue : '',
        text: text,
        notes: typeof item.notes === 'string' ? item.notes : '',
        goal: typeof item.goal === 'string' ? item.goal : '',
        actionLabel: typeof item.actionLabel === 'string' ? item.actionLabel : '',
        source: item.source === 'chat' ? 'chat' : 'action',
        fallback: item.fallback === true,
        status: 'ready',
        error: '',
        applied: applied,
        createdAt: Number(item.createdAt) || 0,
      })
    }
  }
  return out.slice(-MAX_DOCK_ENTRIES)
}

function readDockThread(sessionId) {
  if (typeof localStorage === 'undefined' || !localStorage) return []
  try {
    const raw = localStorage.getItem(dockThreadStorageKey(sessionId))
    return raw ? reviveDockEntries(JSON.parse(raw)) : []
  } catch (e) { return [] }
}

function writeDockThread(sessionId, entries) {
  if (typeof localStorage === 'undefined' || !localStorage) return
  try {
    const key = dockThreadStorageKey(sessionId)
    const list = reviveDockEntries(entries)
    if (!list.length) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ entries: list }))
  } catch (e) { /* 隐私模式或配额忽略 */ }
}

export {
  DOCK_TARGETS,
  MAX_DOCK_ENTRIES,
  MAX_DOCK_CHAT_MESSAGES,
  dockThreadStorageKey,
  dockTargetOf,
  recommendDockActions,
  isSuggestionStale,
  chatMessagesFromEntries,
  reviveDockEntries,
  readDockThread,
  writeDockThread,
}
