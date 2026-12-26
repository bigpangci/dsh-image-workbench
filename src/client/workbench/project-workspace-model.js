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
  return [r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '', r.historyId || '', r.roleId || '', r.refId || ''].join('|')
}

function rolesOfShot(project, shot) {
  const projectRoles = Array.isArray(project.characterIds) ? project.characterIds.slice() : []
  const shotRoles = (Array.isArray(shot && shot.refs) ? shot.refs : [])
    .filter(function (ref) { return ref && (ref.type === 'role' || ref.roleId) })
    .map(function (ref) { return String(ref.roleId || ref.id || '') })
    .filter(Boolean)
  return projectRoles.concat(shotRoles).filter(function (id, i, arr) { return arr.indexOf(id) === i }).sort()
}

export function shotReferenceSignature(project = {}, shot = {}) {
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
export function shotAdjacentDiffHints(project = {}, shots = []) {
  const list = Array.isArray(shots) ? shots.filter(Boolean) : []
  const hints = []
  for (let i = 1; i < list.length; i++) {
    const prev = list[i - 1]
    const shot = list[i]
    const signature = shotReferenceSignature(project, shot)
    if (prev.status === 'skipped' || shot.status === 'skipped') continue
    const prevSig = JSON.parse(shotReferenceSignature(project, prev) || '{}')
    const nowSig = JSON.parse(signature || '{}')
    if (JSON.stringify(prevSig.roles) !== JSON.stringify(nowSig.roles)) {
      hints.push({ shotId: shot.id, prevShotId: prev.id, key: 'roles', label: '角色变化', detail: '角色关联与上一镜不同', signature })
    }
    if (prevSig.outfitMode !== nowSig.outfitMode || prevSig.outfit !== nowSig.outfit || prevSig.outfitRef !== nowSig.outfitRef) {
      hints.push({ shotId: shot.id, prevShotId: prev.id, key: 'outfit', label: '服装变化', detail: '服装来源/描述与上一镜不同', signature })
    }
    if (JSON.stringify(prevSig.refs) !== JSON.stringify(nowSig.refs)) {
      hints.push({ shotId: shot.id, prevShotId: prev.id, key: 'refs', label: '参考图变化', detail: '参考图引用与上一镜不同', signature })
    }
  }
  return hints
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

export function bytesLabelOf(bytes) {
  const n = Math.max(0, Number(bytes) || 0)
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}
