// 参考槽位纯函数：创建、展开、请求参数转换。
import { SLOT_ORDER } from './constants.js'

export function missingReferenceGroups(mode, slots) {
  const missing = (mode.required || []).filter(id => !slots[id]?.length).map(id => [id])
  const alternatives = mode.requiredAny || []
  if (alternatives.length && !alternatives.some(id => slots[id]?.length)) missing.push(alternatives)
  return missing
}

export function replaceSlotReference(slots, slot, uid, ref) {
  const items = slots[slot] || []
  const index = items.findIndex(item => item.uid === uid)
  if (index < 0) return slots
  const next = items.slice()
  next[index] = { ...ref, role: slot }
  return { ...slots, [slot]: next }
}

function emptySlots() {
  const out = {}
  SLOT_ORDER.forEach(function (s) { out[s] = [] })
  return out
}

function activeRefsOf(slots, modeDef) {
  const out = []
  const list = (modeDef && modeDef.slots) || []
  for (let i = 0; i < list.length; i++) {
    const slot = list[i]
    const items = slots[slot] || []
    for (let j = 0; j < items.length; j++) out.push(Object.assign({}, items[j], { role: slot }))
  }
  return out
}

// 素材 / 在线图库的类别到自然槽位的映射。
const SHELF_CATEGORY_SLOTS = {
  characters: 'character',
  hairs: 'character',
  outfits: 'outfit',
  poses: 'pose',
  scenes: 'scene',
  props: 'prop',
}

const GALLERY_LIB_SLOTS = {
  face: 'extra',
  costume: 'outfit',
  pose: 'pose',
}

/**
 * 根据素材类别选择目标槽位：优先自然槽位；不在当前模式时退到 extra；
 * 用户明确选择 extra 时保留 extra，便于把任意素材装进补充槽位。
 */
function slotForShelfAsset(kind, value, targetSlot, modeDef) {
  const allowed = (modeDef && modeDef.slots) || []
  const current = typeof targetSlot === 'string' ? targetSlot : ''
  const map = kind === 'gallery' ? GALLERY_LIB_SLOTS : SHELF_CATEGORY_SLOTS
  const natural = value ? map[value] : ''
  if (current === 'extra' && allowed.indexOf('extra') >= 0) return 'extra'
  if (natural && allowed.indexOf(natural) >= 0) return natural
  if (natural && allowed.length && allowed.indexOf('extra') >= 0) return 'extra'
  return current || (allowed[0] || 'extra')
}

/** 从当前生效参考槽位推导图片血缘：原图槽位是历史结果，或历史结果经标注后上传时建立父子关系。 */
function lineageOfRefs(refs) {
  const list = Array.isArray(refs) ? refs : []
  const baseList = list.filter(function (r) { return r && r.role === 'base' })
  const annotated = baseList.find(function (r) { return r.annotationSource && r.annotationSource.type === 'history' })
  const history = baseList.find(function (r) { return r.type === 'history' && r.historyId })
  const base = annotated ? annotated.annotationSource : history
  if (!base || !base.historyId) return null
  return {
    parentHistoryId: String(base.historyId),
    parentImageIndex: Math.max(0, Math.min(99, Math.round(Number(base.index) || 0))),
  }
}

function refPayload(ref) {
  const out = {
    type: ref.type,
    role: ref.role || 'extra',
    label: ref.label || ref.name || '',
    description: ref.description || '',
    category: ref.category || '',
    id: ref.id || '',
    file: ref.file || '',
    tmpId: ref.tmpId || '',
    historyId: ref.historyId || '',
    roleId: ref.roleId || '',
    refId: ref.refId || '',
    index: ref.index || 0,
    name: ref.name || '',
  }
  if (ref.roleName) out.roleName = ref.roleName
  if (typeof ref.roleMain === 'boolean') out.roleMain = ref.roleMain
  if (ref.annotation === true) out.annotation = true
  return out
}

export { emptySlots, activeRefsOf, lineageOfRefs, refPayload, slotForShelfAsset }
