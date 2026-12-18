// 项目草稿 / 提交 payload 转换（纯函数）。
function projectDraftOf(project) {
  const p = project || {}
  return {
    name: p.name || '', brief: p.brief || '', styleKeywords: p.styleKeywords || '', palette: p.palette || '',
    lighting: p.lighting || '', camera: p.camera || '', composition: p.composition || '', avoid: p.avoid || '', notes: p.notes || '',
  }
}

function emptyProjectDraft() {
  return { name: '', brief: '', styleKeywords: '', palette: '', lighting: '', camera: '', composition: '', avoid: '', notes: '' }
}

function projectPayloadOf(draft) {
  const d = draft || {}
  const out = {}
  ;['name', 'brief', 'styleKeywords', 'palette', 'lighting', 'camera', 'composition', 'avoid', 'notes'].forEach(function (k) {
    if (typeof d[k] === 'string') out[k] = d[k]
  })
  return out
}

export { projectDraftOf, emptyProjectDraft, projectPayloadOf }
