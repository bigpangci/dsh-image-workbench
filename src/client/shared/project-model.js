// 项目草稿 / 提交 payload 转换（纯函数）。
function projectDraftOf(project) {
  const p = project || {}
  return {
    name: p.name || '', brief: p.brief || '', styleKeywords: p.styleKeywords || '', palette: p.palette || '',
    lighting: p.lighting || '', camera: p.camera || '', composition: p.composition || '', avoid: p.avoid || '',
    outfitMode: p.outfitMode || 'inherit', outfit: p.outfit || '', outfitRef: p.outfitRef || null,
    notes: p.notes || '',
  }
}

function emptyProjectDraft() {
  return { name: '', brief: '', styleKeywords: '', palette: '', lighting: '', camera: '', composition: '', avoid: '', outfitMode: 'inherit', outfit: '', outfitRef: null, notes: '' }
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

function projectPayloadOf(draft) {
  const d = draft || {}
  const out = {}
  ;['name', 'brief', 'styleKeywords', 'palette', 'lighting', 'camera', 'composition', 'avoid', 'outfitMode', 'outfit', 'notes'].forEach(function (k) {
    if (typeof d[k] === 'string') out[k] = d[k]
  })
  if (d.outfitRef !== undefined) out.outfitRef = d.outfitRef || null
  return out
}

export { projectDraftOf, emptyProjectDraft, projectPayloadOf, shotStageOf, shotCandidateIdsOf }
