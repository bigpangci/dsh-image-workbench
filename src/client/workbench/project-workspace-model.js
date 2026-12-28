// 项目工作台纯逻辑：项目切换后的初始状态、镜头筛选与候选汇总、导出查询参数。
import { historyImagePath } from '../shared/paths.js'
import { projectDraftOf, projectShotBuckets, shotCandidateIdsOf, shotReviewScore, shotStageOf } from '../shared/project-model.js'

/** 当前选中项目失效或被删除时，决定下一个应选中的项目 id。 */
export function nextSelectedProjectId({ projects = [], selectedId = '', activeId = '', newMode = false } = {}) {
  if (newMode) return ''
  const list = Array.isArray(projects) ? projects.filter((p) => p && p.id) : []
  if (!list.length) return ''
  if (selectedId && list.some((p) => p.id === selectedId)) return selectedId
  if (activeId && list.some((p) => p.id === activeId)) return activeId
  return list[0].id
}

/** 切换项目 / 新建项目时重置的本地状态，避免上一项目的镜头编辑、筛选与对比串到新项目。 */
export function projectSwitchState(project) {
  const p = project && typeof project === 'object' ? project : null
  const shots = p && Array.isArray(p.shots) ? p.shots : []
  return {
    selectedId: p ? p.id : '',
    draft: p ? projectDraftOf(p) : null,
    draftProjectId: p ? p.id : '',
    castIds: p && Array.isArray(p.characterIds) ? p.characterIds.slice() : [],
    roleToAdd: '',
    editingShotId: '',
    shotFilter: 'all',
    batchFilter: 'all',
    activeTab: defaultProjectTab(shots),
    error: '',
    deleteArmed: false,
    armedShotId: '',
    compareA: null,
    compareB: null,
  }
}

/** 打开项目时进入当前制作阶段，保留手动切换三个标签的能力。 */
export function defaultProjectTab(shots) {
  if (!Array.isArray(shots) || !shots.length) return 'settings'
  return shots.every((shot) => shotStageOf(shot).finalized) ? 'final' : 'shots'
}

/** 首次进入项目工作区时的状态：直接落到当前项目与首个标签，避免先渲染「项目设定」再跳到分镜。 */
export function initialProjectWorkspaceState({ projects = [], activeId = '' } = {}) {
  const list = Array.isArray(projects) ? projects.filter((p) => p && p.id) : []
  const selectedId = nextSelectedProjectId({ projects: list, selectedId: '', activeId })
  const project = list.find((p) => p.id === selectedId) || null
  return projectSwitchState(project)
}

/** 仅汇总当前项目镜头里的候选结果 id，切项目不会混入旧项目候选。 */
export function candidateIdsOfProject(shots = []) {
  const out = new Set()
  for (const shot of Array.isArray(shots) ? shots : []) {
    for (const id of shotCandidateIdsOf(shot)) {
      if (id) out.add(id)
    }
  }
  return [...out]
}

/** 先排除已评和缺图记录，再按评图队列的单批上限取图。 */
export function projectReviewBatch(candidateIds, records) {
  const pending = candidateIds.filter((id) => {
    const record = records[id]
    return record?.status === 'done' && !record.review && record.files?.[0]
  })
  return { ids: pending.slice(0, 30), total: pending.length }
}

/** 根据运行中镜头与筛选条件派生镜头舞台、计数和筛选列表。 */
export function projectShotSelection(shots = [], { shotFilter = 'all', batchRunningIds = [] } = {}) {
  const running = new Set(Array.isArray(batchRunningIds) ? batchRunningIds : [])
  const stageOfShot = function (shot) {
    if (shot && running.has(shot.id)) return { key: 'running', label: '生成中', tone: 'info', finalized: false }
    return shotStageOf(shot)
  }
  const buckets = projectShotBuckets(Array.isArray(shots) ? shots : [])
  const activeShots = buckets.active
  const finalizedShots = buckets.finalized
  const stageCounts = { planned: 0, running: 0, review: 0, failed: 0, final: 0, skipped: 0 }
  for (const shot of Array.isArray(shots) ? shots : []) {
    const key = stageOfShot(shot).key
    if (Object.prototype.hasOwnProperty.call(stageCounts, key)) stageCounts[key]++
  }
  const filteredShots = !shotFilter || shotFilter === 'all'
    ? activeShots
    : activeShots.filter((shot) => stageOfShot(shot).key === shotFilter)
  return { stageOfShot, activeShots, finalizedShots, stageCounts, filteredShots }
}

/** 导出预览与 ZIP 下载共用的查询参数，保证两者内容一致。 */
export function buildExportQuery(options = {}) {
  const o = options && typeof options === 'object' ? options : {}
  return '?assets=' + (o.includeAssets ? '1' : '0') + '&roles=' + (o.includeRoles ? '1' : '0') + '&finals=' + (o.includeFinals ? '1' : '0')
}

/** 镜头候选结果 → 大图浏览项，供分镜候选区与定稿区共用。 */
export function buildShotCandidateGallery(shot, records = {}) {
  const s = shot && typeof shot === 'object' ? shot : {}
  const map = records && typeof records === 'object' ? records : {}
  const title = s.title || '未命名镜头'
  return shotCandidateIdsOf(s).map(function (cid) {
    const rec = map[cid] || null
    const path = historyImagePath(cid, 0)
    const overall = shotReviewScore(rec)
    return {
      path,
      caption: title + (cid === s.finalHistoryId ? ' · 定稿' : ' · 候选结果'),
      title,
      body: (rec && rec.prompt) || s.prompt || s.description || '镜头候选结果',
      kindLabel: cid === s.finalHistoryId ? '定稿作品' : '候选结果',
      meta: [rec && rec.aspect, rec && rec.resolution, overall !== null ? 'AI 评图 ' + overall + ' 分' : '', cid === s.finalHistoryId ? '当前定稿' : ''],
      ref: { type: 'history', historyId: cid, index: 0, name: title, path },
    }
  })
}

/** 连续审片：给每个镜头补上前后已定稿上下文、评分与异常原因。 */
export function buildReviewSequence(shots = [], records = {}) {
  const list = Array.isArray(shots) ? shots.filter(Boolean) : []
  const map = records && typeof records === 'object' ? records : {}
  const items = list.map(function (shot, index) {
    const stage = shotStageOf(shot)
    const primaryId = shot.finalHistoryId || shot.historyId || ''
    const record = primaryId ? map[primaryId] || null : null
    const score = shotReviewScore(record)
    const missing = !primaryId || !record || (record.status && record.status !== 'done') ||
      (Array.isArray(record.files) && !record.files[0])
    const low = score !== null && score < 70
    const failed = stage.key === 'failed' || stage.key === 'skipped'
    const issue = missing || low || failed
    const reasons = []
    if (failed) reasons.push(stage.label || '生成失败')
    if (missing) reasons.push('缺少可用图片')
    if (low) reasons.push('评图 ' + score + ' 分')
    return {
      shot, index, stage, score, missing, low, failed, issue,
      reason: reasons.join('；'),
      primaryHistoryId: primaryId,
      record,
    }
  })
  const finalIndexes = items.filter(function (item) { return item.stage.finalized && !item.missing }).map(function (item) { return item.index })
  const finalizedContext = function (item, direction) {
    if (direction < 0) {
      for (let i = finalIndexes.length - 1; i >= 0; i--) if (finalIndexes[i] < item.index) return items[finalIndexes[i]]
      return null
    }
    for (let i = 0; i < finalIndexes.length; i++) if (finalIndexes[i] > item.index) return items[finalIndexes[i]]
    return null
  }
  return items.map(function (item) {
    return Object.assign({}, item, {
      prevFinalized: finalizedContext(item, -1),
      nextFinalized: finalizedContext(item, 1),
    })
  })
}

export const REVIEW_FILTERS = [
  ['unfinalized', '仅未定稿'],
  ['issues', '仅异常'],
]

export function filterReviewSequence(items = [], filter = 'unfinalized') {
  const list = Array.isArray(items) ? items : []
  if (filter === 'issues') return list.filter(function (item) { return item.issue && !item.stage.finalized })
  return list.filter(function (item) { return !item.stage.finalized })
}

export function nextReviewItem(items = [], currentShotId = '') {
  const list = Array.isArray(items) ? items : []
  if (!list.length) return null
  const index = list.findIndex(function (item) { return item.shot && item.shot.id === currentShotId })
  if (index < 0) return list[0]
  return list[index + 1] || null
}

function refKey(ref) {
  const r = ref && typeof ref === 'object' ? ref : {}
  return [
    r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '',
    r.historyId || '', r.index || 0, r.roleId || '', r.refId || '',
    Array.isArray(r.refIds) ? r.refIds.join(',') : '',
  ].join('|')
}

/** 有效角色规则：镜头 roleIds 非空时覆盖项目阵容，否则沿用项目角色前 3 个（与服务端 project-batch 一致）。 */
export function effectiveRoleIds(project, shot) {
  const cleanIds = function (list) {
    return (Array.isArray(list) ? list : [])
      .map(function (id) { return typeof id === 'string' ? id.trim() : '' })
      .filter(Boolean)
      .filter(function (id, i, arr) { return arr.indexOf(id) === i })
  }
  const shotIds = cleanIds(shot && shot.roleIds)
  const castIds = cleanIds(project && project.characterIds)
  return (shotIds.length ? shotIds : castIds).slice(0, 3)
}

function rolesOfShot(project, shot) {
  const effective = effectiveRoleIds(project, shot)
  if (effective.length) return effective.slice().sort()
  const shotRoles = (Array.isArray(shot && shot.refs) ? shot.refs : [])
    .filter(function (ref) { return ref && (ref.type === 'role' || ref.roleId) })
    .map(function (ref) { return String(ref.roleId || ref.id || '') })
    .filter(Boolean)
  return shotRoles.filter(function (id, i, arr) { return arr.indexOf(id) === i }).sort()
}

function shotReferenceSignature(project = {}, shot = {}) {
  const roleIds = rolesOfShot(project, shot)
  const fixed = Array.isArray(project.refs) ? project.refs.map(refKey) : []
  const own = Array.isArray(shot.refs) ? shot.refs.map(refKey) : []
  return JSON.stringify({
    roles: roleIds,
    refs: fixed.concat(own),
    outfitMode: shot.outfitMode || project.outfitMode || 'inherit',
    outfit: shot.outfit || project.outfit || '',
    outfitRef: refKey(shot.outfitRef || project.outfitRef || null),
  })
}

/** 相邻镜头差异提示：只基于角色 / 引用 / 服装记录生成；缺少记录依据时不提示。 */
function shortSignature(value) {
  const text = JSON.stringify(value === undefined ? null : value)
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 0x01000193)
    h2 = Math.imul(h2 ^ code, 0x85ebca6b)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

export function shotAdjacentDiffHints(project = {}, shots = []) {
  const list = Array.isArray(shots) ? shots.filter(Boolean) : []
  const hints = []
  for (let i = 1; i < list.length; i++) {
    const prev = list[i - 1]
    const shot = list[i]
    if (prev.status === 'skipped' || shot.status === 'skipped') continue
    const prevSig = JSON.parse(shotReferenceSignature(project, prev) || '{}')
    const nowSig = JSON.parse(shotReferenceSignature(project, shot) || '{}')
    if (JSON.stringify(prevSig.roles) !== JSON.stringify(nowSig.roles)) {
      hints.push({ shotId: shot.id, prevShotId: prev.id, key: 'roles', label: '角色变化', detail: '角色关联与上一镜不同', signature: shortSignature(nowSig.roles) })
    }
    const prevOutfit = [prevSig.outfitMode, prevSig.outfit, prevSig.outfitRef]
    const nowOutfit = [nowSig.outfitMode, nowSig.outfit, nowSig.outfitRef]
    if (JSON.stringify(prevOutfit) !== JSON.stringify(nowOutfit)) {
      hints.push({ shotId: shot.id, prevShotId: prev.id, key: 'outfit', label: '服装变化', detail: '服装来源/描述与上一镜不同', signature: shortSignature(nowOutfit) })
    }
    if (JSON.stringify(prevSig.refs) !== JSON.stringify(nowSig.refs)) {
      hints.push({ shotId: shot.id, prevShotId: prev.id, key: 'refs', label: '参考图变化', detail: '参考图引用与上一镜不同', signature: shortSignature(nowSig.refs) })
    }
  }
  return hints
}

/** 批次内可进入批量生成的镜头：未定稿且不在本地运行中列表里。 */
export function isShotBatchGeneratable(shot, batchRunningIds = []) {
  if (!shot || typeof shot !== 'object') return false
  const running = Array.isArray(batchRunningIds) ? batchRunningIds : []
  if (running.indexOf(shot.id) >= 0) return false
  return shot.status === 'planned' || shot.status === 'failed'
}

export function shotBatchIdsOf(shots = []) {
  const out = []
  const seen = new Set()
  for (const shot of Array.isArray(shots) ? shots : []) {
    const id = shot && typeof shot.batchId === 'string' ? shot.batchId.trim() : ''
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function acknowledgeShotDiff(intended = {}, hint = {}) {
  const map = intended && typeof intended === 'object' ? Object.assign({}, intended) : {}
  if (!hint || !hint.shotId || !hint.key) return map
  map[hint.shotId + '|' + hint.key] = hint.signature || ''
  return map
}

export function activeShotDiffHints(project = {}, shots = [], intended = {}) {
  const map = intended && typeof intended === 'object' ? intended : {}
  return shotAdjacentDiffHints(project, shots).filter(function (hint) {
    return map[hint.shotId + '|' + hint.key] !== hint.signature
  })
}

function storyRecordPlayable(records, id) {
  if (!id) return false
  if (!records || typeof records !== 'object') return true
  const record = records[id]
  if (!record) return false
  if (record.status && record.status !== 'done') return false
  return Array.isArray(record.files) && !!record.files[0]
}

/**
 * 一页一镜条目：按 project.shots 原顺序；默认只含定稿，可选包含最新结果（标 unfinalized）。
 * 传入 records 时过滤记录缺失 / 非完成态 / 没有输出文件的条目，避免出现空白页。
 */
export function storyViewerItems(shots = [], includeUnfinalized = false, records = null) {
  const out = []
  const hasRecords = !!records && typeof records === 'object'
  for (const shot of Array.isArray(shots) ? shots : []) {
    if (!shot) continue
    const title = String(shot.title || '未命名镜头')
    const finalId = typeof shot.finalHistoryId === 'string' ? shot.finalHistoryId.trim() : ''
    if (finalId) {
      if (!hasRecords || storyRecordPlayable(records, finalId)) {
        out.push({ shotId: shot.id || '', title, historyId: finalId, unfinalized: false })
      }
      continue
    }
    if (!includeUnfinalized) continue
    const candidates = Array.isArray(shot.candidateHistoryIds) ? shot.candidateHistoryIds : []
    const ordered = [shot.historyId].concat(candidates).map(function (id) { return typeof id === 'string' ? id.trim() : '' }).filter(Boolean)
    const latest = hasRecords
      ? ordered.find(function (id) { return storyRecordPlayable(records, id) }) || ''
      : (ordered[0] || '')
    if (!latest) continue
    out.push({ shotId: shot.id || '', title, historyId: latest, unfinalized: true })
  }
  return out
}

/** 一页一镜键盘导航：边界不循环（←→↑↓ / Home / End）。 */
export function nextStoryIndex(index = 0, total = 0, key = '') {
  const count = Math.max(0, Number(total) || 0)
  if (!count) return 0
  const current = Math.max(0, Math.min(count - 1, Math.floor(Number(index) || 0)))
  if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, current - 1)
  if (key === 'ArrowRight' || key === 'ArrowDown') return Math.min(count - 1, current + 1)
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return current
}

/** 导出跳过镜头摘要：最多列出 max 个标题，其余用 more 表示。 */
export function skippedShotSummary(skipped = [], max = 5) {
  const list = Array.isArray(skipped) ? skipped : []
  const limit = Math.max(0, Number(max) || 0)
  const lines = list.slice(0, limit).map(function (item) {
    const title = item && item.title ? String(item.title) : (item && item.shotId ? String(item.shotId) : '未命名镜头')
    const reason = item && item.reason ? '（' + String(item.reason) + '）' : ''
    return title + reason
  })
  return { count: list.length, lines: lines, more: Math.max(0, list.length - lines.length) }
}

export function bytesLabelOf(bytes) {
  const n = Math.max(0, Number(bytes) || 0)
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}
