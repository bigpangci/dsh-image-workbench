// 生成结果「本次参考图」纯函数：把 history.requestRefs 映射为可展示的缩略项。
import { API } from './constants.js'
import { historyImagePath, libraryFilePath, roleRefPath } from './paths.js'

const ROLE_LABELS = {
  role: '角色参考',
  character: '角色参考',
  outfit: '服装参考',
  scene: '场景参考',
  pose: '姿势参考',
  prop: '道具参考',
  extra: '镜头参考',
  base: '原图',
}

function clean(v, max = 120) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function roleLabelOf(role) {
  return ROLE_LABELS[role] || '参考图'
}

/** 把一条历史记录的 requestRefs 映射为结果详情缩略项；旧记录无该字段返回空数组。 */
export function requestRefSlots(record) {
  const list = record && Array.isArray(record.requestRefs) ? record.requestRefs : []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const raw = list[i]
    if (!raw || typeof raw !== 'object') continue
    const type = clean(raw.type, 20)
    const role = clean(raw.role, 40)
    const label = clean(raw.label, 80) || clean(raw.roleName, 80) || clean(raw.name, 80) || roleLabelOf(role)
    let url = ''
    let missing = raw.missing === true
    if (type === 'library') {
      const category = clean(raw.category, 40)
      const id = clean(raw.id, 120)
      if (!category || !id) missing = true
      else url = libraryFilePath({ category: category, id: id, file: clean(raw.file, 200) }, clean(raw.file, 200))
    } else if (type === 'history') {
      const historyId = clean(raw.historyId || raw.id, 120)
      if (!historyId) missing = true
      else url = historyImagePath(historyId, Math.max(0, Math.min(99, Number(raw.index || 0) | 0)))
    } else if (type === 'role') {
      const roleId = clean(raw.roleId || raw.id, 80)
      const refId = clean(raw.refId, 80)
      if (!roleId) missing = true
      else if (refId) url = roleRefPath(roleId, refId)
      else if (typeof raw.path === 'string' && raw.path) url = raw.path
      else missing = true
    } else if (type === 'upload') {
      const tmpId = clean(raw.tmpId || raw.id, 120)
      if (!tmpId) missing = true
      else url = API + '/file?tmp=' + encodeURIComponent(tmpId)
    } else if (typeof raw.path === 'string' && raw.path) {
      url = raw.path
    } else {
      missing = true
    }
    if (missing) url = ''
    out.push({
      key: (type || 'ref') + ':' + i,
      label: label,
      role: role,
      missing: missing,
      url: url,
    })
  }
  return out
}

export { ROLE_LABELS }
