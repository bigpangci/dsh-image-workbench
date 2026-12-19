// 项目草稿 / 提交 payload 转换（纯函数）。
import { PROJECT_TYPES } from './constants.js'
import { historyImagePath } from './paths.js'

const PROJECT_TYPE_VALUES = new Set(PROJECT_TYPES.map(function (x) { return x.value }))

function normalizeProjectType(value) {
  const type = typeof value === 'string' ? value.trim() : ''
  return PROJECT_TYPE_VALUES.has(type) ? type : 'general'
}

function cloneRefs(list) {
  return Array.isArray(list) ? list.map(function (ref) { return Object.assign({}, ref || {}) }) : []
}

function projectDraftOf(project) {
  const p = project || {}
  return {
    type: normalizeProjectType(p.type),
    name: p.name || '', brief: p.brief || '', styleKeywords: p.styleKeywords || '', palette: p.palette || '',
    lighting: p.lighting || '', camera: p.camera || '', composition: p.composition || '', avoid: p.avoid || '',
    outfitMode: p.outfitMode || 'inherit', outfit: p.outfit || '', outfitRef: p.outfitRef || null,
    notes: p.notes || '', defaultPresetId: p.defaultPresetId || '',
    refs: cloneRefs(p.refs),
  }
}

function emptyProjectDraft() {
  return { type: 'general', name: '', brief: '', styleKeywords: '', palette: '', lighting: '', camera: '', composition: '', avoid: '', outfitMode: 'inherit', outfit: '', outfitRef: null, notes: '', defaultPresetId: '', refs: [] }
}

/** 分镜镜头阶段：由现有 status + finalHistoryId 推导，不改变持久化状态枚举。 */
function shotStageOf(shot) {
  const s = shot && typeof shot === 'object' ? shot : {}
  const status = s.status || 'planned'
  const finalId = typeof s.finalHistoryId === 'string' ? s.finalHistoryId.trim() : ''
  if (status === 'running') return { key: 'running', label: '生成中', tone: 'info', finalized: false }
  if (status === 'failed') return { key: 'failed', label: '需重跑', tone: 'bad', finalized: false }
  if (status === 'skipped') return { key: 'skipped', label: '已跳过', tone: 'muted', finalized: false }
  if (status === 'done') {
    return finalId
      ? { key: 'final', label: '已定稿', tone: 'ok', finalized: true }
      : { key: 'review', label: '待审片', tone: 'warn', finalized: false }
  }
  return { key: 'planned', label: '待生成', tone: 'neutral', finalized: false }
}

function shotCandidateIdsOf(shot) {
  const s = shot && typeof shot === 'object' ? shot : {}
  const ids = []
  const push = function (id) {
    if (typeof id === 'string' && id && ids.indexOf(id) < 0) ids.push(id)
  }
  push(s.finalHistoryId)
  push(s.historyId)
  if (Array.isArray(s.candidateHistoryIds)) s.candidateHistoryIds.forEach(push)
  return ids
}

function splitStyleKeywords(value) {
  return String(value || '').split(/[、,，;；\/|\n]+/).map(function (s) { return s.trim() }).filter(Boolean)
}

function normalizeStyleKeywords(items) {
  const out = []
  const list = Array.isArray(items) ? items : [items]
  list.forEach(function (item) {
    splitStyleKeywords(item).forEach(function (k) {
      if (k && out.indexOf(k) < 0) out.push(k)
    })
  })
  return out.join('、')
}

function shotReviewScore(record) {
  const review = record && record.review && typeof record.review === 'object' ? record.review : null
  const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null
  return overall
}

/** 把镜头按是否已定稿拆成「制作中」与「已定稿」两组。 */
function projectShotBuckets(shots) {
  const active = []
  const finalized = []
  const list = Array.isArray(shots) ? shots : []
  for (let i = 0; i < list.length; i++) {
    const shot = list[i]
    if (!shot) continue
    if (shotStageOf(shot).key === 'final') finalized.push(shot)
    else active.push(shot)
  }
  return { active, finalized }
}

/** 生成定稿清单 Markdown，供项目工作区一键导出。 */
function buildProjectFinalListMarkdown(project, shots, records, exportedAtText) {
  const p = project || {}
  const map = records && typeof records === 'object' ? records : {}
  const list = Array.isArray(shots) ? shots : []
  const lines = ['# ' + (p.name || '未命名项目') + ' · 定稿清单', '']
  const typeDef = PROJECT_TYPES.find(function (t) { return t.value === normalizeProjectType(p.type) })
  if (typeDef) lines.push('- 项目类型：' + typeDef.label)
  if (p.styleKeywords) lines.push('- 风格关键词：' + p.styleKeywords)
  if (p.brief) lines.push('- 项目简介：' + String(p.brief).replace(/\s+/g, ' ').trim())
  lines.push('- 导出时间：' + (exportedAtText || new Date().toLocaleString()))
  lines.push('- 已定稿镜头：' + list.length + ' 个')
  lines.push('')
  list.forEach(function (shot, index) {
    const hid = shot && shot.finalHistoryId ? shot.finalHistoryId : ''
    const rec = hid ? map[hid] || null : null
    const score = shotReviewScore(rec)
    lines.push('## ' + String(index + 1).padStart(2, '0') + ' ' + ((shot && shot.title) || '未命名镜头'))
    lines.push('')
    if (score !== null) lines.push('- AI 评图：' + score + ' 分')
    if (shot && shot.aspect) lines.push('- 画幅：' + shot.aspect)
    if (shot && shot.resolution) lines.push('- 分辨率：' + shot.resolution)
    if (hid) lines.push('- 图片：' + historyImagePath(hid, 0))
    lines.push('')
    lines.push('提示词：')
    lines.push('')
    lines.push('```text')
    lines.push((shot && (shot.prompt || shot.description)) || '')
    lines.push('```')
    lines.push('')
  })
  return lines.join('\n')
}

/** 生成可交付 / 可评审的项目创作 Brief Markdown。 */
function buildProjectBriefMarkdown(project, shots, options) {
  const p = project || {}
  const opts = options || {}
  const roles = Array.isArray(opts.roles) ? opts.roles : []
  const list = Array.isArray(shots) ? shots : []
  const typeDef = PROJECT_TYPES.find(function (t) { return t.value === normalizeProjectType(p.type) }) || PROJECT_TYPES[0]
  const buckets = projectShotBuckets(list)
  const lines = ['# ' + (p.name || '未命名项目') + ' · 创作 Brief', '']
  lines.push('- 项目类型：' + typeDef.label)
  lines.push('- 导出时间：' + (opts.exportedAtText || new Date().toLocaleString()))
  lines.push('- 镜头数量：' + list.length + ' 个（已定稿 ' + buckets.finalized.length + '，制作中 ' + buckets.active.length + '）')
  lines.push('')
  lines.push('## 项目目标')
  lines.push('')
  lines.push(String(p.brief || '（未填写项目目标 / 简介）').trim() || '（未填写项目目标 / 简介）')
  lines.push('')
  lines.push('## 风格设定')
  lines.push('')
  const styleRows = [
    ['风格关键词', p.styleKeywords],
    ['配色', p.palette],
    ['光线', p.lighting],
    ['镜头', p.camera],
    ['构图', p.composition],
    ['避免项', p.avoid],
    ['备注 / 偏好', p.notes],
  ].filter(function (row) { return row[1] && String(row[1]).trim() })
  if (styleRows.length) styleRows.forEach(function (row) { lines.push('- ' + row[0] + '：' + String(row[1]).trim()) })
  else lines.push('- （未填写风格设定）')
  const outfitMode = p.outfitMode || 'inherit'
  let outfitText = ''
  if (outfitMode === 'role') outfitText = '角色默认服装'
  else if (outfitMode === 'text') outfitText = p.outfit ? '文字描述：' + p.outfit : '文字描述（未填写）'
  else if (outfitMode === 'reference') outfitText = '参考图：' + ((p.outfitRef && (p.outfitRef.label || p.outfitRef.name)) || '已选服装参考图')
  else outfitText = '未指定（沿用角色默认 / 按描述）'
  lines.push('- 项目服装：' + outfitText)
  lines.push('')
  lines.push('## 关联角色')
  lines.push('')
  const characterIds = Array.isArray(p.characterIds) ? p.characterIds : []
  if (characterIds.length) {
    characterIds.forEach(function (id) {
      const role = roles.find(function (r) { return r && r.id === id })
      lines.push('- ' + (role ? (role.name || '未命名角色') : '已失效角色 ' + id))
    })
  } else lines.push('- （未关联角色）')
  lines.push('')
  lines.push('## 项目固定参考')
  lines.push('')
  const projectRefs = Array.isArray(p.refs) ? p.refs : []
  if (projectRefs.length) {
    projectRefs.forEach(function (ref, index) {
      const label = (ref && (ref.label || ref.name)) || ((ref && ref.type) || '参考图')
      const typeLabel = ref && ref.type === 'library' ? (ref.category || '素材') : (ref && ref.type) || 'ref'
      lines.push('- ' + (index + 1) + '. ' + label + '（' + typeLabel + '）')
    })
  } else lines.push('- （未设置项目固定参考）')
  lines.push('')
  lines.push('## 镜头清单')
  lines.push('')
  if (!list.length) lines.push('（还没有镜头）')
  list.forEach(function (shot, index) {
    const s = shot && typeof shot === 'object' ? shot : {}
    const stage = shotStageOf(s)
    lines.push('### ' + String(index + 1).padStart(2, '0') + ' ' + (s.title || '未命名镜头') + ' · ' + stage.label)
    lines.push('')
    const meta = [
      s.mode ? '模式：' + s.mode : '',
      s.aspect ? '画幅：' + s.aspect : '',
      s.resolution ? '分辨率：' + s.resolution : '',
      s.style ? '画风：' + s.style : '',
    ].filter(Boolean)
    if (meta.length) lines.push('- ' + meta.join(' · '))
    if (s.outfitMode && s.outfitMode !== 'inherit') {
      let shotOutfit = ''
      if (s.outfitMode === 'role') shotOutfit = '角色默认服装'
      else if (s.outfitMode === 'text') shotOutfit = s.outfit ? '文字描述：' + s.outfit : '文字描述（未填写）'
      else if (s.outfitMode === 'reference') shotOutfit = '参考图：' + ((s.outfitRef && (s.outfitRef.label || s.outfitRef.name)) || '已选服装参考图')
      lines.push('- 服装：' + shotOutfit)
    }
    if (Array.isArray(s.refs) && s.refs.length) {
      lines.push('- 参考图：' + s.refs.map(function (ref) {
        return (ref && (ref.label || ref.name)) || ((ref && ref.type) || '参考图')
      }).join(' / '))
    }
    if (s.finalHistoryId) lines.push('- 定稿结果：' + s.finalHistoryId)
    lines.push('')
    lines.push('画面描述 / 提示词：')
    lines.push('')
    lines.push('```text')
    lines.push(String(s.prompt || s.description || '').trim())
    lines.push('```')
    if (s.requirement && String(s.requirement).trim()) {
      lines.push('')
      lines.push('附加要求：')
      lines.push('')
      lines.push('```text')
      lines.push(String(s.requirement).trim())
      lines.push('```')
    }
    lines.push('')
  })
  return lines.join('\n')
}

function projectPayloadOf(draft) {
  const d = draft || {}
  const out = {}
  ;['type', 'name', 'brief', 'styleKeywords', 'palette', 'lighting', 'camera', 'composition', 'avoid', 'outfitMode', 'outfit', 'notes', 'defaultPresetId'].forEach(function (k) {
    if (typeof d[k] === 'string') out[k] = d[k]
  })
  if (d.outfitRef !== undefined) out.outfitRef = d.outfitRef || null
  if (Array.isArray(d.refs)) out.refs = cloneRefs(d.refs)
  return out
}

export { projectDraftOf, emptyProjectDraft, projectPayloadOf, shotStageOf, shotCandidateIdsOf, shotReviewScore, projectShotBuckets, buildProjectFinalListMarkdown, buildProjectBriefMarkdown, splitStyleKeywords, normalizeStyleKeywords, normalizeProjectType, cloneRefs }
