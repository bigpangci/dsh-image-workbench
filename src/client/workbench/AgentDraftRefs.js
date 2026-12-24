// Agent 草稿 refs → 工作台槽位对象的重建（保留已有对象的本地 path / 附加字段）。
import { roleRefToSlotItem } from '../roles/role-model.js'
import { API, SLOT_ORDER } from '../shared/constants.js'
import { historyImagePath, libraryFilePath, roleRefPath } from '../shared/paths.js'

function existingRefsByUid(slots) {
  const map = {}
  SLOT_ORDER.forEach(function (slot) {
    (slots && slots[slot] || []).forEach(function (ref) {
      if (ref && ref.uid) map[ref.uid] = ref
    })
  })
  return map
}

function tempRefPath(tmpId) {
  return API + '/file?tmp=' + encodeURIComponent(String(tmpId || ''))
}

function buildSlotItem(c, slot, existingByUid, roles) {
  const src = c && typeof c === 'object' ? c : {}
  const uid = src.uid || (src.type === 'role' ? 'role:' + src.roleId + ':' + src.refId
    : src.type === 'library' ? 'library:' + src.category + ':' + src.id
      : src.type === 'history' ? 'history:' + src.historyId + ':' + (Number(src.index) || 0)
        : src.type === 'upload' ? 'upload:' + src.tmpId
          : 'ref:' + (src.type || 'extra') + ':' + (src.name || src.label || 'unnamed'))
  const existing = existingByUid[uid] || null
  const type = src.type || (src.roleId ? 'role' : src.historyId ? 'history' : (src.category && src.id) ? 'library' : src.tmpId ? 'upload' : 'extra')
  const desc = src.description || (existing && existing.description) || ''
  let item = null
  if (type === 'role') {
    const roleId = src.roleId || ''
    const refId = src.refId || ''
    if (!roleId || !refId) return existing ? Object.assign({}, existing, { role: slot }) : null
    const role = (roles || []).find(function (r) { return r && r.id === roleId })
    const ref = role && Array.isArray(role.refs) ? role.refs.find(function (r) { return r && r.id === refId }) : null
    if (!existing && role && ref) {
      item = roleRefToSlotItem(role, ref, slot)
    } else if (!existing) {
      item = {
        uid: uid, type: 'role', roleId: roleId, refId: refId,
        name: (role && role.name) || src.roleName || src.name || '角色',
        roleName: src.roleName || (role && role.name) || src.name || '',
        label: src.label || src.refRole || src.name || '角色参考',
        refRole: src.refRole || '', primary: src.primary === true,
        description: desc, path: roleRefPath(roleId, refId), role: slot,
      }
    } else {
      item = Object.assign({}, existing)
    }
    item.roleId = roleId
    item.refId = refId
    item.role = slot
    item.name = item.name || src.name || src.roleName || ''
    item.roleName = item.roleName || src.roleName || item.name || ''
    item.label = item.label || src.label || ''
    item.refRole = item.refRole || src.refRole || ''
    item.primary = typeof item.primary === 'boolean' ? item.primary : src.primary === true
    if (desc) item.description = desc
    if (typeof src.roleMain === 'boolean') item.roleMain = src.roleMain
  } else if (type === 'library') {
    const file = src.file || (existing && existing.file) || ''
    item = Object.assign({}, existing || {}, {
      uid: uid, type: 'library', role: slot,
      category: src.category || '', id: src.id || '', file: file,
      name: src.name || src.label || (existing && existing.name) || '素材',
      label: src.label || src.name || (existing && existing.label) || '素材',
      description: desc,
      path: src.path || (existing && existing.path) || libraryFilePath({ category: src.category, id: src.id, cover: file }, file),
    })
  } else if (type === 'history') {
    const index = Number(src.index) || 0
    item = Object.assign({}, existing || {}, {
      uid: uid, type: 'history', role: slot,
      historyId: src.historyId || '', index: index,
      name: src.name || src.label || (existing && existing.name) || '生成结果',
      label: src.label || src.name || (existing && existing.label) || '生成结果',
      description: desc,
      path: src.path || (existing && existing.path) || historyImagePath(src.historyId, index),
    })
  } else if (type === 'upload') {
    item = Object.assign({}, existing || {}, {
      uid: uid, type: 'upload', role: slot,
      tmpId: src.tmpId || '',
      annotation: src.annotation === true,
      annotationSource: src.annotationSource,
      name: src.name || src.label || (existing && existing.name) || '上传图片',
      label: src.label || src.name || (existing && existing.label) || '上传图片',
      description: desc,
      path: src.path || (existing && existing.path) || tempRefPath(src.tmpId),
    })
  } else {
    if (!existing && !src.path && !src.name && !src.label) return null
    item = Object.assign({}, existing || {}, {
      uid: uid, type: type, role: slot,
      name: src.name || (existing && existing.name) || src.label || '参考图',
      label: src.label || (existing && existing.label) || src.name || '参考图',
      description: desc,
      path: src.path || (existing && existing.path) || '',
    })
  }
  if (typeof src.roleMain === 'boolean' && type === 'role') item.roleMain = src.roleMain
  return item
}

function normalizeMainRole(slots) {
  const roleItems = []
  SLOT_ORDER.forEach(function (s) {
    (slots[s] || []).forEach(function (r) { if (r && r.type === 'role' && r.roleId) roleItems.push(r) })
  })
  if (!roleItems.length || roleItems.some(function (r) { return r.roleMain === true })) return
  const mainId = roleItems[0].roleId
  roleItems.forEach(function (r) { r.roleMain = r.roleId === mainId })
}

function slotsFromContextRefs(refs, opts) {
  const options = opts || {}
  const allowed = (options.modeDef && options.modeDef.slots) || SLOT_ORDER
  const maxRefs = Math.max(1, Number(options.maxRefs) || 10)
  const existingByUid = existingRefsByUid(options.currentSlots)
  const next = {}
  SLOT_ORDER.forEach(function (s) { next[s] = [] })
  let count = 0
  for (const raw of Array.isArray(refs) ? refs : []) {
    if (!raw || count >= maxRefs) continue
    let slot = raw.role || 'extra'
    if (allowed.indexOf(slot) < 0) slot = allowed.indexOf('extra') >= 0 ? 'extra' : allowed[0]
    if (!slot) continue
    const item = buildSlotItem(raw, slot, existingByUid, options.roles)
    if (!item) continue
    next[slot].push(item)
    count++
  }
  normalizeMainRole(next)
  return next
}

function draftChangeTouchesRefs(change) {
  if (!change || typeof change !== 'object') return false
  if (change.kind !== 'undo' && change.kind !== 'agent') return false
  const refs = change.refs || {}
  if (Array.isArray(refs.added) && refs.added.length) return true
  if (Array.isArray(refs.removed) && refs.removed.length) return true
  if (Array.isArray(refs.moved) && refs.moved.length) return true
  return false
}

function draftChangeTouchesRoles(change) {
  if (!change || typeof change !== 'object') return false
  if (!Array.isArray(change.fields)) return false
  return change.fields.some(function (f) { return f && f.field === 'selectedRoleIds' })
}

export { slotsFromContextRefs, draftChangeTouchesRefs, draftChangeTouchesRoles, tempRefPath }
