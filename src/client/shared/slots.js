// 参考槽位纯函数：创建、展开、请求参数转换。
import { SLOT_ORDER } from './constants.js'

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
  return out
}

export { emptySlots, activeRefsOf, refPayload }
