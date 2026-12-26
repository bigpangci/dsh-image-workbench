// 提示词 AI 助手共享纯逻辑：快捷目标、上下文摘要与提示词应用。
// 不依赖 React / DOM，供主工作台、右侧栏与单元测试共用。
import { markdownToPlainText, parseMarkdownBlocks } from './markdown.js'

const MAX_AI_MESSAGES = 12

const AI_ASSIST_GOALS = [
  ['更具体', '更具体，补足主体、动作、场景、光线与材质细节'],
  ['去 AI 味', '减少电影感、精修感和空泛大片词，改成真实抓拍、自然皮肤纹理、现场混合光与生活化细节，保留原设定'],
  ['更有电影感', '更有电影感与镜头语言，保持原意'],
  ['更简洁', '更简洁，去掉冗余形容词，保留关键设定'],
  ['补全细节', '补全缺失的画面细节，使描述可直接用于生成'],
]

const AI_CHAT_QUICK_ACTIONS = [
  ['3 个画面方向', '请结合当前创作上下文，给我 3 个有明显差异的画面方案；每个写清主体与场景、动作构图、光线氛围，以及适合当前模式的原因。'],
  ['推荐画风', '根据当前画面描述和参考图，从可用画风预设里推荐 2–3 个最合适的，并说明差异和对应的 style 值。'],
  ['诊断提示词', '请检查我当前的提示词，指出缺少的关键画面信息，并给出一版补全后的提示词。'],
  ['去 AI 味', '检查当前提示词里的 AI 味/大片感词汇，改成更真实的纪实抓拍描述，保留原设定；必要时补充发型锚点与招牌文字虚化说明。'],
  ['镜头与构图', '针对当前画面，给我 2–3 个更有画面感的镜头景别、机位和构图建议。'],
]

function compactAiHistory(messages, limit) {
  const max = Math.max(1, Math.min(MAX_AI_MESSAGES, Number(limit) || MAX_AI_MESSAGES))
  if (!Array.isArray(messages)) return []
  const out = []
  for (const item of messages) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue
    const content = typeof item.content === 'string' ? item.content.trim() : ''
    if (content) out.push({ role: item.role, content })
  }
  return out.slice(-max)
}

function promptContextItems(input) {
  const src = input && typeof input === 'object' ? input : {}
  const items = []
  if (src.modeLabel) items.push('模式：' + src.modeLabel)
  if (src.hasPrompt) items.push('当前提示词')
  if (src.projectName) items.push('项目：' + src.projectName)
  else if (src.hasProject) items.push('项目设定')
  if (src.styleLabel) items.push('画风：' + src.styleLabel)
  if (src.aspect || src.resolution) items.push('画幅：' + [src.aspect, src.resolution].filter(Boolean).join(' · '))
  if (Number(src.refsCount) > 0) items.push('参考图 ' + Math.max(1, Math.round(Number(src.refsCount))) + ' 张')
  if (src.hasRecentResult) items.push('最近生成')
  if (src.hasPreferences) items.push('长期偏好')
  if (src.extra) items.push(String(src.extra))
  return items
}

const PROMPT_HEADING_RE = /(提示词|prompt|画面描述|生成描述|补全后|改写后)/i
const PROMPT_HEADING_EXCLUDE_RE = /(诊断|检查|点评|分析|问题|说明|技巧|方法|结构|对比|差异|原因|思路|清单|修改建议|判断前提|结论)/
const PROMPT_LABEL_PREFIX = '(?:最终|完整|建议|优化后|优化后的|补全后|补全后的|改写后|改写后的|可直接使用|可直接复制|可直接生成|可用|生成用|画面)?'
const PROMPT_LABEL_RE = new RegExp('^\\s*' + PROMPT_LABEL_PREFIX + '\\s*(?:提示词|prompt|画面描述|生成描述)\\s*[:：]\\s*([\\s\\S]*)$', 'i')
const PROMPT_LABEL_ONLY_RE = new RegExp('^\\s*' + PROMPT_LABEL_PREFIX + '\\s*(?:提示词|prompt|画面描述|生成描述)\\s*$', 'i')
const CODE_BLOCK_SKIP_LANGS = new Set(['json', 'javascript', 'js', 'ts', 'typescript', 'python', 'py', 'bash', 'sh', 'shell', 'html', 'css', 'yaml', 'yml', 'xml'])

function unwrapPromptQuotes(value) {
  let text = String(value || '').trim()
  const pairs = [['“', '”'], ['"', '"'], ['「', '」'], ['『', '』'], ['‘', '’']]
  for (const pair of pairs) {
    if (text.length > 2 && text.startsWith(pair[0]) && text.endsWith(pair[1])) {
      const next = text.slice(pair[0].length, text.length - pair[1].length).trim()
      if (next) text = next
    }
  }
  return text
}

function normalizePromptCandidate(value) {
  let text = markdownToPlainText(value)
    .replace(/^```[A-Za-z0-9_+-]*\s*\n?/, '')
    .replace(/\n?```$/, '')
    .trim()
  const labeled = PROMPT_LABEL_RE.exec(text)
  if (labeled && String(labeled[1] || '').trim()) text = String(labeled[1]).trim()
  text = unwrapPromptQuotes(text)
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

function isUsablePromptCandidate(text) {
  if (!text || text.length < 8 || text.length > 2400) return false
  if (/^[\[{]/.test(text) && /[\]}]$/.test(text) && /["']\w+["']\s*:/.test(text)) return false
  if (/^(?:const|let|var|function|import|export|def|class|return)\b/.test(text)) return false
  const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length
  const words = (text.match(/[A-Za-z0-9]+/g) || []).length
  return cjk >= 6 || words >= 5
}

function usableCodeBlock(block) {
  if (!block || block.type !== 'code') return false
  const lang = String(block.lang || '').toLowerCase()
  if (CODE_BLOCK_SKIP_LANGS.has(lang)) return false
  const raw = String(block.text || '').trim()
  if (!raw) return false
  if (/^[\[{]/.test(raw) && /[\]}]$/.test(raw)) return false
  return true
}

function extractPromptCandidates(reply) {
  const blocks = parseMarkdownBlocks(reply)
  if (!blocks.length) return []
  const entries = []
  const used = new Set()
  function add(value, priority) {
    const text = normalizePromptCandidate(value)
    if (!isUsablePromptCandidate(text)) return
    const dedupeKey = text.replace(/\s+/g, ' ').toLowerCase()
    const existing = entries.find(function (item) { return item.key === dedupeKey })
    if (existing) {
      if (priority > existing.priority) existing.priority = priority
      return
    }
    entries.push({ key: dedupeKey, text: text, priority: priority, order: entries.length })
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    if (block.type === 'heading') {
      const heading = String(block.text || '').trim()
      if (!PROMPT_HEADING_RE.test(heading) || PROMPT_HEADING_EXCLUDE_RE.test(heading)) continue
      const section = []
      let j = i + 1
      while (j < blocks.length && blocks[j].type !== 'heading') {
        section.push({ index: j, block: blocks[j] })
        j++
      }
      const codeBlocks = section.filter(function (item) { return usableCodeBlock(item.block) })
      if (codeBlocks.length) {
        codeBlocks.forEach(function (item) {
          used.add(item.index)
          add(item.block.text, 6)
        })
      } else if (section.length) {
        add(section.map(function (item) { return markdownToPlainText(blockTypePlain(item.block)) }).filter(Boolean).join('\n'), 5)
      }
      continue
    }

    if (block.type === 'code') {
      if (used.has(i) || !usableCodeBlock(block)) continue
      add(block.text, 2)
      continue
    }

    const inlineTexts = []
    if (block.type === 'list') {
      (block.items || []).forEach(function (item) { inlineTexts.push({ text: String(item || ''), blockIndex: i }) })
    } else if (block.type === 'paragraph' || block.type === 'quote') {
      inlineTexts.push({ text: String(block.text || ''), blockIndex: i })
    }
    for (const item of inlineTexts) {
      const plain = markdownToPlainText(item.text)
      if (!plain) continue
      const matched = PROMPT_LABEL_RE.exec(plain)
      if (matched) {
        const value = String(matched[1] || '').trim()
        if (value && !/^(?:如下|以下|见下|见下方)[:：]?$/.test(value)) {
          add(value, 7)
        } else {
          const next = blocks[item.blockIndex + 1]
          if (next && next.type !== 'heading' && next.type !== 'list') {
            used.add(item.blockIndex + 1)
            add(next.type === 'code' ? next.text : blockTypePlain(next), 6)
          }
        }
        continue
      }
      if (PROMPT_LABEL_ONLY_RE.test(plain)) {
        const next = blocks[item.blockIndex + 1]
        if (next && next.type !== 'heading') {
          used.add(item.blockIndex + 1)
          add(next.type === 'code' ? next.text : blockTypePlain(next), 6)
        }
      }
    }
  }

  const seen = new Set()
  return entries
    .sort(function (a, b) { return b.priority - a.priority || a.order - b.order })
    .map(function (item) { return item.text })
    .filter(function (text) {
      if (seen.has(text)) return false
      seen.add(text)
      return true
    })
    .slice(0, 4)
}

function blockTypePlain(block) {
  if (!block || typeof block !== 'object') return ''
  if (block.type === 'code') return String(block.text || '')
  if (block.type === 'list') return (block.items || []).join('\n')
  if (block.type === 'table') {
    const rows = [block.header || []].concat(block.rows || [])
    return rows.map(function (row) { return (row || []).join(' | ') }).join('\n')
  }
  return String(block.text || '')
}

function applyPromptSuggestion(current, suggestion, mode) {
  const prev = String(current || '')
  const next = String(suggestion || '').trim()
  if (!next) return prev
  if (mode === 'append' && prev.trim()) return prev.replace(/\s+$/, '') + '\n' + next
  return next
}

function promptApplyLabel(mode) {
  return mode === 'append' ? '追加' : '替换'
}

function tokenizeDiffText(text) {
  return String(text || '').match(/[\u4e00-\u9fff]|[A-Za-z0-9]+|\s+|[^\s]/g) || []
}

function diffPromptText(before, after) {
  const prev = String(before || '')
  const next = String(after || '')
  if (prev === next) return prev ? [{ kind: 'same', text: prev }] : []
  const a = tokenizeDiffText(prev)
  const b = tokenizeDiffText(next)
  if (a.length > 320 || b.length > 320) {
    return [
      prev ? { kind: 'remove', text: prev } : null,
      next ? { kind: 'add', text: next } : null,
    ].filter(Boolean)
  }
  const rows = a.length + 1
  const cols = b.length + 1
  const table = new Uint16Array(rows * cols)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * cols + j] = a[i] === b[j]
        ? table[(i + 1) * cols + j + 1] + 1
        : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1])
    }
  }
  const ops = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { ops.push({ kind: 'same', text: a[i] }); i++; j++ }
    else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) { ops.push({ kind: 'remove', text: a[i] }); i++ }
    else { ops.push({ kind: 'add', text: b[j] }); j++ }
  }
  while (i < a.length) { ops.push({ kind: 'remove', text: a[i] }); i++ }
  while (j < b.length) { ops.push({ kind: 'add', text: b[j] }); j++ }
  const segments = []
  ops.forEach(function (op) {
    const last = segments[segments.length - 1]
    if (last && last.kind === op.kind) last.text += op.text
    else segments.push({ kind: op.kind, text: op.text })
  })
  return segments
}

/** 建议应用到当前目标后的差异片段：same / add / remove，供应用前预览。 */
function promptSuggestionDiff(current, suggestion, mode) {
  const before = String(current || '')
  const after = applyPromptSuggestion(before, suggestion, mode)
  return diffPromptText(before, after)
}

function reviewContextText(review) {
  if (!review || typeof review !== 'object') return ''
  const lines = []
  if (Number.isFinite(Number(review.overall))) lines.push('综合评分：' + Number(review.overall) + '/100')
  if (Array.isArray(review.issues) && review.issues.length) {
    lines.push('问题：' + review.issues.slice(0, 5).map(function (x) { return String(x || '').trim() }).filter(Boolean).join('；'))
  }
  if (Array.isArray(review.suggestions) && review.suggestions.length) {
    lines.push('建议：' + review.suggestions.slice(0, 5).map(function (x) { return String(x || '').trim() }).filter(Boolean).join('；'))
  }
  if (review.suggestedPrompt) lines.push('建议提示词：' + String(review.suggestedPrompt).trim().slice(0, 400))
  return lines.join('\n')
}

function comparisonContextText(comparison) {
  if (!comparison || typeof comparison !== 'object') return ''
  const lines = []
  if (comparison.summary) lines.push('结论：' + String(comparison.summary).trim())
  const winner = comparison.winner === 'A' ? 'A' : (comparison.winner === 'B' ? 'B' : '两者持平')
  lines.push('推荐：' + winner + '（A ' + (comparison.scoreA ?? '-') + ' 分 / B ' + (comparison.scoreB ?? '-') + ' 分）')
  if (Array.isArray(comparison.differences) && comparison.differences.length) {
    lines.push('关键差异：' + comparison.differences.slice(0, 4).map(function (x) { return String(x || '').trim() }).filter(Boolean).join('；'))
  }
  if (Array.isArray(comparison.recommendations) && comparison.recommendations.length) {
    lines.push('建议：' + comparison.recommendations.slice(0, 4).map(function (x) { return String(x || '').trim() }).filter(Boolean).join('；'))
  }
  if (comparison.suggestedPrompt) lines.push('建议提示词：' + String(comparison.suggestedPrompt).trim().slice(0, 400))
  return lines.join('\n')
}

function browserStorage() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null
    return localStorage
  } catch (e) { return null }
}

const AI_THREAD_PREFIX = 'dsh-iwb:ai-thread:v1:'

function aiThreadStorageKey(scope, id) {
  return AI_THREAD_PREFIX + String(scope || 'assist') + ':' + String(id || 'default')
}

// 项目 AI 助手会话：已保存项目按 projectId 隔离；未保存的新建项目共用同一个草稿槽。
// 草稿槽只属于当前这次「新建项目」流程，新建 / 取消 / 保存 / 应用建议后都必须清理，
// 否则下一次新建项目时会恢复上一次的建议（把上一个项目的分镜镜头带进来）。
const PROJECT_ASSIST_SCOPE = 'project-assist'
const PROJECT_ASSIST_DRAFT_ID = 'draft'

function projectAssistThreadKey(projectId) {
  return aiThreadStorageKey(PROJECT_ASSIST_SCOPE, projectId || PROJECT_ASSIST_DRAFT_ID)
}

function clearProjectAssistDraftThread() {
  dropAiThread(projectAssistThreadKey(''))
}

function readAiThread(key) {
  const store = browserStorage()
  if (!key || !store) return null
  try {
    const raw = store.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw)
    return value && typeof value === 'object' ? value : null
  } catch (e) { return null }
}

function writeAiThread(key, value) {
  const store = browserStorage()
  if (!key || !store) return
  try {
    if (!value || (typeof value === 'object' && !Object.keys(value).length)) store.removeItem(key)
    else store.setItem(key, JSON.stringify(value))
  } catch (e) { /* ignore */ }
}

function dropAiThread(key) {
  const store = browserStorage()
  if (!key || !store) return
  try { store.removeItem(key) } catch (e) { /* ignore */ }
}

const COMPARE_CONTEXT_KEY = 'dsh-iwb:last-compare-context:v1'
const REF_ANALYSIS_CACHE_PREFIX = 'dsh-iwb:ref-analysis:v1:'

function saveCompareContext(comparison) {
  const summary = comparisonContextText(comparison)
  const store = browserStorage()
  if (!summary || !store) return ''
  try {
    store.setItem(COMPARE_CONTEXT_KEY, JSON.stringify({ summary: summary, at: new Date().toISOString() }))
  } catch (e) { /* ignore */ }
  return summary
}

function readCompareContext(maxAgeMs) {
  const store = browserStorage()
  if (!store) return ''
  try {
    const raw = store.getItem(COMPARE_CONTEXT_KEY)
    if (!raw) return ''
    const value = JSON.parse(raw)
    if (!value || typeof value.summary !== 'string' || !value.summary.trim()) return ''
    const at = Date.parse(value.at || '')
    const maxAge = Number(maxAgeMs) > 0 ? Number(maxAgeMs) : 24 * 60 * 60 * 1000
    if (Number.isFinite(at) && Date.now() - at > maxAge) return ''
    return value.summary.trim()
  } catch (e) { return '' }
}

function refAnalysisCacheKey(ref) {
  const r = ref && typeof ref === 'object' ? ref : {}
  if (r.type === 'upload' || r.tmpId) return 'upload:' + String(r.tmpId || '')
  if (r.type === 'library') return 'library:' + String(r.category || '') + ':' + String(r.id || '') + ':' + String(r.file || '')
  if (r.type === 'history') return 'history:' + String(r.historyId || '') + ':' + String(Number(r.index) || 0)
  if (r.type === 'role') return 'role:' + String(r.roleId || '') + ':' + String(r.refId || '')
  return ''
}

function compactRefAnalysis(analysis) {
  if (!analysis || typeof analysis !== 'object') return null
  return {
    summary: String(analysis.summary || '').slice(0, 400),
    subject: String(analysis.subject || '').slice(0, 300),
    style: String(analysis.style || '').slice(0, 200),
    clothing: String(analysis.clothing || '').slice(0, 300),
    pose: String(analysis.pose || '').slice(0, 300),
    lighting: String(analysis.lighting || '').slice(0, 200),
    background: String(analysis.background || '').slice(0, 300),
    tags: Array.isArray(analysis.tags) ? analysis.tags.slice(0, 8).map(function (x) { return String(x || '').slice(0, 24) }).filter(Boolean) : [],
    suggestedPrompt: String(analysis.suggestedPrompt || '').slice(0, 1200),
    analyzedAt: String(analysis.analyzedAt || ''),
  }
}

function saveRefAnalysisCache(ref, analysis) {
  const key = refAnalysisCacheKey(ref)
  const store = browserStorage()
  const compact = compactRefAnalysis(analysis)
  if (!key || !store || !compact) return null
  try { store.setItem(REF_ANALYSIS_CACHE_PREFIX + key, JSON.stringify(compact)) } catch (e) { /* ignore */ }
  return compact
}

function readRefAnalysisCache(ref) {
  const key = refAnalysisCacheKey(ref)
  const store = browserStorage()
  if (!key || !store) return null
  try {
    const raw = store.getItem(REF_ANALYSIS_CACHE_PREFIX + key)
    if (!raw) return null
    const value = JSON.parse(raw)
    return value && typeof value === 'object' ? value : null
  } catch (e) { return null }
}

function refAnalysisContextText(analysis) {
  if (!analysis || typeof analysis !== 'object') return ''
  const parts = []
  if (analysis.summary) parts.push(analysis.summary)
  if (analysis.subject) parts.push('主体：' + analysis.subject)
  if (analysis.clothing) parts.push('服装：' + analysis.clothing)
  if (analysis.pose) parts.push('姿态：' + analysis.pose)
  if (analysis.style) parts.push('风格：' + analysis.style)
  if (analysis.lighting) parts.push('光线：' + analysis.lighting)
  if (analysis.background) parts.push('背景：' + analysis.background)
  if (Array.isArray(analysis.tags) && analysis.tags.length) parts.push('标签：' + analysis.tags.join('、'))
  return parts.join('；').slice(0, 500)
}

export {
  MAX_AI_MESSAGES,
  extractPromptCandidates,
  AI_ASSIST_GOALS,
  AI_CHAT_QUICK_ACTIONS,
  compactAiHistory,
  promptContextItems,
  applyPromptSuggestion,
  promptApplyLabel,
  promptSuggestionDiff,
  aiThreadStorageKey,
  projectAssistThreadKey,
  clearProjectAssistDraftThread,
  readAiThread,
  writeAiThread,
  dropAiThread,
  reviewContextText,
  comparisonContextText,
  saveCompareContext,
  readCompareContext,
  refAnalysisCacheKey,
  saveRefAnalysisCache,
  readRefAnalysisCache,
  refAnalysisContextText,
}
