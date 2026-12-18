// 角色草稿、参考图排序、槽位计划与一致性测试纯逻辑。
import { SLOT_ORDER } from '../shared/constants.js'
import { roleRefPath } from '../shared/paths.js'

const ROLE_KIND_LABELS = { portrait: '头像', fullBody: '全身图', threeView: '转面板', expression: '表情', turnaround: '转面板' }

function roleKindLabel(kind) { return ROLE_KIND_LABELS[kind] || '参考图' }

const BASELINE_SOURCE_LABELS = { manual: '手动设置', history: '生成结果采纳', consistency: '一致性测试采纳', generate: '角色生成', initial: '初始主参考' }

function roleBaselineSourceLabel(source) { return BASELINE_SOURCE_LABELS[source] || (source ? String(source) : '') }

const ROLE_STATUSES = ['草稿', '可用', '已锁定', '归档']

const CONSISTENCY_PROBLEM_TAGS = ['脸型漂移', '五官变化', '发型变化', '服装变化', '体型变化', '配饰变化', '场景串扰', '其他']

const ROLE_LOCK_FIELDS = [
  ['face', '脸型 / 五官', '例如：鹅蛋脸，眼尾微挑，鼻梁挺直'],
  ['hair', '发型 / 发色', '例如：银白色齐肩直发，薄刘海'],
  ['eyes', '眼睛', '例如：红瞳，眼型偏长'],
  ['body', '体型', '例如：身形纤细，肩线平直'],
  ['signature', '标志特征', '例如：左耳银色耳坠，锁骨小痣'],
  ['outfit', '服装', '默认服饰或图标服装'],
]

const ROLE_LOCK_LABELS = ROLE_LOCK_FIELDS.reduce(function (acc, x) { acc[x[0]] = x[1]; return acc }, {})

const ROLE_DEFAULT_LOCKS = ROLE_LOCK_FIELDS.map(function (x) { return x[0] })

function normalizeLocksClient(value) {
  if (!Array.isArray(value)) return ROLE_DEFAULT_LOCKS.slice()
  return ROLE_DEFAULT_LOCKS.filter(function (key) { return value.indexOf(key) >= 0 })
}

function emptyRoleDraft() {
  return {
    name: '', aliases: '', tags: '', status: '草稿',
    appearance: '', face: '', hair: '', eyes: '', body: '', signature: '',
    defaultOutfit: '', defaultOutfitId: '', persona: '',
    locks: ROLE_DEFAULT_LOCKS.slice(),
    // 旧版字段只用于保留 / 清理已有数据，不在新界面编辑。
    fixed: '', negative: '', hairVariants: '', situational: '',
  }
}

function roleToDraft(role) {
  const d = emptyRoleDraft()
  if (!role) return d
  Object.keys(d).forEach(function (k) {
    if (k !== 'locks' && typeof role[k] === 'string') d[k] = role[k]
  })
  if (role.status) d.status = role.status
  d.locks = normalizeLocksClient(role.locks)
  return d
}

function rolePrimaryRefOf(role) {
  if (!role) return null
  if (role.primaryRef) return role.primaryRef
  if (!Array.isArray(role.refs) || !role.refs.length) return null
  return role.refs.find(function (r) { return r.primary }) || role.refs[0]
}

function roleRefTypeOfClient(ref) {
  const text = [ref && ref.refRole, ref && ref.label].filter(Boolean).join(' ')
  if (/表情|九宫格/.test(text)) return 'expression'
  if (/三视图|转面板|设定图/.test(text)) return 'sheet'
  if (/全身|体型|身材/.test(text)) return 'fullBody'
  if (/服装|服饰|衣/.test(text)) return 'outfit'
  if (/头像|脸部|五官|封面|脸/.test(text)) return 'portrait'
  if (/姿势|动作/.test(text)) return 'pose'
  return 'other'
}

function roleRefIsSheetClient(ref) {
  const kind = roleRefTypeOfClient(ref)
  return kind === 'sheet' || kind === 'expression'
}

function roleRefUseHintClient(ref) {
  switch (roleRefTypeOfClient(ref)) {
    case 'portrait': return { label: '角色头像（锁定脸型五官与发型）', description: '严格保持脸型、五官、发型发色与气质一致' }
    case 'fullBody': return { label: '角色全身（锁定体型与服装）', description: '严格保持体型比例、服装款式、颜色、材质与配饰一致' }
    case 'outfit': return { label: '角色服装（锁定服装）', description: '严格保持服装款式、颜色、材质与配饰一致' }
    case 'sheet': return { label: '角色转面板（多角度结构参考）', description: '参考多角度结构、发型与服装设定，仅用于多视图任务，不要复刻拼图排版' }
    case 'expression': return { label: '角色表情设定（表情参考）', description: '仅参考表情变化与五官特征，不要复刻九宫格排版' }
    case 'pose': return { label: '角色姿势参考', description: '参考角色动作与体态，保持人物特征一致' }
    default: return { label: '角色参考', description: '严格保持角色脸型、发型、体型与服装特征一致' }
  }
}

function roleRefKindLabelClient(ref) {
  switch (roleRefTypeOfClient(ref)) {
    case 'portrait': return '脸部/发型'
    case 'fullBody': return '体型/服装'
    case 'outfit': return '服装'
    case 'sheet': return '设定图'
    case 'expression': return '表情设定'
    case 'pose': return '姿势'
    default: return '参考'
  }
}

function roleRefRankClient(ref) {
  switch (roleRefTypeOfClient(ref)) {
    case 'portrait': return 4
    case 'fullBody': return 3
    case 'outfit': return 2
    case 'pose': return 1
    default: return 0
  }
}

function sortedRoleRefsClient(role) {
  const list = role && Array.isArray(role.refs) ? role.refs.slice() : []
  if (!list.length && role && role.primaryRef && role.primaryRef.id) list.push(Object.assign({ primary: true }, role.primaryRef))
  return list.sort(function (a, b) {
    return (Number(b.primary) - Number(a.primary)) || (roleRefRankClient(b) - roleRefRankClient(a))
  })
}

function smartRoleRefsClient(role, modeId) {
  const all = sortedRoleRefsClient(role)
  if (!all.length) return []
  const clean = all.filter(function (ref) { return !roleRefIsSheetClient(ref) })
  if (!clean.length) return [all[0]]
  const primary = clean.find(function (ref) { return ref.primary }) || clean[0]
  const limit = (modeId === 'edit' || modeId === 'style') ? 1 : 2
  const chosen = [primary]
  if (limit > 1) {
    const kind = roleRefTypeOfClient(primary)
    let complement = null
    if (kind === 'portrait') {
      complement = clean.find(function (ref) { return ref !== primary && roleRefTypeOfClient(ref) === 'fullBody' })
    } else if (kind === 'fullBody') {
      complement = clean.find(function (ref) { return ref !== primary && roleRefTypeOfClient(ref) === 'portrait' })
    }
    if (!complement) complement = clean.find(function (ref) { return ref !== primary })
    if (complement) chosen.push(complement)
  }
  return chosen.slice(0, limit)
}

function roleRefToSlotItem(role, ref, slot) {
  const hint = roleRefUseHintClient(ref)
  return {
    uid: 'role:' + role.id + ':' + ref.id,
    type: 'role',
    roleId: role.id,
    refId: ref.id,
    name: role.name,
    roleName: role.name,
    label: ref.label || ref.refRole || role.name,
    refRole: ref.refRole || '',
    primary: ref.primary === true,
    roleMain: false,
    description: hint.description,
    path: roleRefPath(role.id, ref.id),
    role: slot,
  }
}

const ROLE_PLANS_STORAGE_PREFIX = 'dsh-iwb:role-plans:v1'

function rolePlansStorageKey(sessionId) {
  const sid = String(sessionId || '')
  return ROLE_PLANS_STORAGE_PREFIX + ':' + (sid ? encodeURIComponent(sid) : 'default')
}

function sanitizeRolePlans(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  Object.keys(raw).slice(0, 20).forEach(function (modeId) {
    const list = Array.isArray(raw[modeId]) ? raw[modeId] : []
    const plan = list.slice(0, 8).map(function (entry) {
      if (!entry || typeof entry.roleId !== 'string' || !entry.roleId) return null
      const refIds = Array.isArray(entry.refIds)
        ? entry.refIds.filter(function (id) { return typeof id === 'string' && id }).slice(0, 30)
        : []
      if (!refIds.length) return null
      return {
        roleId: entry.roleId,
        slot: typeof entry.slot === 'string' && entry.slot ? entry.slot : 'character',
        refIds: refIds,
        main: entry.main === true,
      }
    }).filter(Boolean)
    if (plan.length) out[modeId] = plan
  })
  return out
}

function readStoredRolePlans(sessionId) {
  try {
    const raw = localStorage.getItem(rolePlansStorageKey(sessionId))
    return raw ? sanitizeRolePlans(JSON.parse(raw)) : {}
  } catch (e) { return {} }
}

function writeStoredRolePlans(sessionId, plans) {
  try {
    const key = rolePlansStorageKey(sessionId)
    if (!plans || !Object.keys(plans).length) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(plans))
  } catch (e) { /* 隐私模式或配额忽略 */ }
}

function slotsHaveRoleRefs(slots) {
  return SLOT_ORDER.some(function (s) {
    return (slots[s] || []).some(function (x) { return x && x.type === 'role' })
  })
}

function captureRolePlanFromSlots(slots) {
  const order = []
  const map = {}
  SLOT_ORDER.forEach(function (slot) {
    (slots[slot] || []).forEach(function (item) {
      if (!item || item.type !== 'role' || !item.roleId || !item.refId) return
      if (!map[item.roleId]) {
        map[item.roleId] = { roleId: item.roleId, slot: item.role || slot, refIds: [], main: false }
        order.push(item.roleId)
      }
      const entry = map[item.roleId]
      if (entry.refIds.indexOf(item.refId) < 0) entry.refIds.push(item.refId)
      if (item.roleMain === true) entry.main = true
    })
  })
  if (order.length) map[order[0]].main = true
  return order.map(function (id) { return map[id] })
}

function normalizeRoleMainInSlots(slots) {
  const order = []
  SLOT_ORDER.forEach(function (s) {
    (slots[s] || []).forEach(function (x) {
      if (x && x.type === 'role' && x.roleId && order.indexOf(x.roleId) < 0) order.push(x.roleId)
    })
  })
  const mainId = order[0] || ''
  const next = Object.assign({}, slots)
  SLOT_ORDER.forEach(function (s) {
    const list = slots[s] || []
    next[s] = list.map(function (x) {
      return x && x.type === 'role' ? Object.assign({}, x, { roleMain: x.roleId === mainId }) : x
    })
  })
  return next
}

function insertRoleItemsInSlots(prevSlots, roleId, slot, items) {
  const next = Object.assign({}, prevSlots)
  SLOT_ORDER.forEach(function (s) {
    next[s] = (prevSlots[s] || []).filter(function (x) { return !(x && x.type === 'role' && x.roleId === roleId) })
  })
  const oldList = prevSlots[slot] || []
  const firstOldIdx = oldList.findIndex(function (x) { return x && x.type === 'role' && x.roleId === roleId })
  const base = next[slot] || []
  let insertAt
  if (firstOldIdx >= 0) {
    insertAt = oldList.slice(0, firstOldIdx).filter(function (x) { return !(x && x.type === 'role' && x.roleId === roleId) }).length
  } else {
    insertAt = 0
    while (insertAt < base.length && base[insertAt] && base[insertAt].type === 'role') insertAt++
  }
  next[slot] = base.slice(0, insertAt).concat(items, base.slice(insertAt))
  return next
}

function appendRoleItemToSlots(prevSlots, roleId, slot, item) {
  const next = Object.assign({}, prevSlots)
  const list = prevSlots[slot] || []
  let lastIdx = -1
  list.forEach(function (x, i) { if (x && x.type === 'role' && x.roleId === roleId) lastIdx = i })
  let insertAt
  if (lastIdx >= 0) insertAt = lastIdx + 1
  else {
    insertAt = 0
    while (insertAt < list.length && list[insertAt] && list[insertAt].type === 'role') insertAt++
  }
  next[slot] = list.slice(0, insertAt).concat([item], list.slice(insertAt))
  return next
}

function removeRoleItemsFromSlots(prevSlots, roleId, refId) {
  const next = Object.assign({}, prevSlots)
  SLOT_ORDER.forEach(function (s) {
    next[s] = (prevSlots[s] || []).filter(function (x) {
      if (!x || x.type !== 'role' || x.roleId !== roleId) return true
      return refId ? x.refId !== refId : false
    })
  })
  return next
}

function promoteRoleInSlots(prevSlots, roleId, preferredSlot) {
  const targetItems = []
  SLOT_ORDER.forEach(function (s) {
    (prevSlots[s] || []).forEach(function (x) {
      if (x && x.type === 'role' && x.roleId === roleId) targetItems.push(x)
    })
  })
  if (!targetItems.length) return prevSlots
  let mainSlot = SLOT_ORDER.indexOf(preferredSlot) >= 0 ? preferredSlot : ''
  if (!mainSlot) {
    for (let i = 0; i < SLOT_ORDER.length; i++) {
      const s = SLOT_ORDER[i]
      if ((prevSlots[s] || []).some(function (x) { return x && x.type === 'role' })) { mainSlot = s; break }
    }
  }
  if (!mainSlot) return prevSlots
  const next = Object.assign({}, prevSlots)
  SLOT_ORDER.forEach(function (s) {
    next[s] = (prevSlots[s] || []).filter(function (x) { return !(x && x.type === 'role' && x.roleId === roleId) })
  })
  next[mainSlot] = targetItems.concat(next[mainSlot] || [])
  return normalizeRoleMainInSlots(next)
}

function buildSmartRolePlanFromSlots(prevSlots, roles, modeId) {
  const current = captureRolePlanFromSlots(prevSlots)
  if (!current.length) return []
  return current.map(function (entry) {
    const role = (roles || []).find(function (r) { return r && r.id === entry.roleId })
    if (!role) return null
    const picks = smartRoleRefsClient(role, modeId)
    if (!picks.length) return null
    return {
      roleId: role.id,
      slot: entry.slot,
      refIds: picks.map(function (ref) { return ref.id }),
      main: entry.main,
    }
  }).filter(Boolean)
}

function applyRolePlanToSlots(prevSlots, plan, roles, modeDef, maxRefs) {
  const next = Object.assign({}, prevSlots)
  SLOT_ORDER.forEach(function (s) {
    next[s] = (prevSlots[s] || []).filter(function (x) { return !(x && x.type === 'role') })
  })
  const slotList = (modeDef && modeDef.slots) || []
  const nonRoleTotal = SLOT_ORDER.reduce(function (n, s) { return n + ((next[s] || []).length) }, 0)
  let available = Math.max(0, maxRefs - nonRoleTotal)
  const itemsBySlot = {}
  ;(plan || []).forEach(function (entry) {
    if (available <= 0 || !entry || !entry.roleId) return
    const role = (roles || []).find(function (r) { return r && r.id === entry.roleId })
    if (!role) return
    let slot = entry.slot || 'character'
    if (slotList.indexOf(slot) < 0) slot = slotList.indexOf('character') >= 0 ? 'character' : (slotList[0] || 'extra')
    const allRefs = sortedRoleRefsClient(role)
    const byId = {}
    allRefs.forEach(function (ref) { byId[ref.id] = ref })
    ;(entry.refIds || []).forEach(function (refId) {
      if (available <= 0) return
      const ref = byId[refId]
      if (!ref) return
      const item = roleRefToSlotItem(role, ref, slot)
      item.roleMain = entry.main === true
      if (!itemsBySlot[slot]) itemsBySlot[slot] = []
      itemsBySlot[slot].push(item)
      available--
    })
  })
  Object.keys(itemsBySlot).forEach(function (slot) {
    next[slot] = itemsBySlot[slot].concat(next[slot] || [])
  })
  return normalizeRoleMainInSlots(next)
}

/** 只读角色进度推导：不修改持久化状态，也不自动锁定。 */
function roleLifecycleOf(role) {
  const r = role && typeof role === 'object' ? role : {}
  const refs = Array.isArray(r.refs) ? r.refs : []
  const kinds = refs.map(roleRefTypeOfClient)
  const hasPortrait = kinds.indexOf('portrait') >= 0
  const hasFullBody = kinds.indexOf('fullBody') >= 0
  const hasSheet = kinds.indexOf('sheet') >= 0
  const hasAnyRefs = refs.length > 0
  const refsComplete = hasPortrait && (hasFullBody || hasSheet)
  const c = r.consistency && typeof r.consistency === 'object' ? r.consistency : {}
  const consistencyStatus = c.status === 'passed' || c.status === 'failed' ? c.status : 'pending'
  const consistencyResults = Array.isArray(c.results) ? c.results : []
  const consistencyPassed = consistencyStatus === 'passed'
  const locked = r.status === '已锁定'
  const archived = r.status === '归档'
  let stageKey = 'draft'
  if (archived) stageKey = 'archived'
  else if (locked) stageKey = 'locked'
  else if (consistencyPassed) stageKey = 'verified'
  else if (refsComplete) stageKey = 'refs-complete'
  else if (hasAnyRefs) stageKey = 'refs-basic'
  const stageLabels = {
    draft: '草稿',
    'refs-basic': '基础参考',
    'refs-complete': '完整参考',
    verified: '一致性通过',
    locked: '已锁定',
    archived: '已归档',
  }
  let nextKey = stageKey
  if (stageKey === 'refs-complete') nextKey = consistencyStatus === 'failed' ? 'consistency_retry' : 'consistency'
  else if (stageKey === 'draft') nextKey = 'refs-basic'
  else if (stageKey === 'refs-basic') nextKey = 'refs-complete'
  else if (stageKey === 'verified') nextKey = 'use_or_lock'
  else if (stageKey === 'locked') nextKey = 'unlock'
  else if (stageKey === 'archived') nextKey = 'restore'
  const steps = [
    { key: 'draft', label: '草稿', done: true },
    { key: 'refs-basic', label: '基础参考', done: hasAnyRefs },
    { key: 'refs-complete', label: '完整参考', done: refsComplete },
    { key: 'verified', label: '一致性通过', done: consistencyPassed },
    { key: 'locked', label: '已锁定', done: locked },
  ]
  return {
    stageKey,
    stageLabel: stageLabels[stageKey],
    nextKey,
    steps,
    hasPortrait,
    hasFullBody,
    hasSheet,
    hasAnyRefs,
    refsComplete,
    consistencyStatus,
    hasConsistencyResults: consistencyResults.length > 0,
    consistencyPassed,
    locked,
    archived,
  }
}

function roleSummaryOf(role) {
  if (!role) return null
  const primary = rolePrimaryRefOf(role)
  const refs = Array.isArray(role.refs) ? role.refs : []
  return {
    id: role.id,
    name: role.name || '未命名角色',
    status: role.status || '草稿',
    favorite: role.favorite === true,
    tags: role.tags || '',
    aliases: role.aliases || '',
    appearance: role.appearance || '',
    face: role.face || '',
    hair: role.hair || '',
    eyes: role.eyes || '',
    signature: role.signature || '',
    defaultOutfit: role.defaultOutfit || '',
    updatedAt: role.updatedAt || '',
    refsCount: role.refsCount !== undefined ? role.refsCount : refs.length,
    baseline: role.baseline || null,
    refs: refs.map(function (ref) {
      return {
        id: ref.id || '',
        label: ref.label || '',
        refRole: ref.refRole || '',
        primary: ref.primary === true,
      }
    }),
    primaryRef: primary ? {
      id: primary.id, label: primary.label, refRole: primary.refRole, file: primary.file, primary: true,
    } : null,
    description: role.description || [role.name, role.appearance, role.face].filter(Boolean).join('；').slice(0, 600),
  }
}

export { ROLE_KIND_LABELS, roleKindLabel, BASELINE_SOURCE_LABELS, roleBaselineSourceLabel, ROLE_STATUSES, CONSISTENCY_PROBLEM_TAGS, ROLE_LOCK_FIELDS, ROLE_LOCK_LABELS, ROLE_DEFAULT_LOCKS, normalizeLocksClient, emptyRoleDraft, roleToDraft, rolePrimaryRefOf, roleRefTypeOfClient, roleRefIsSheetClient, roleRefUseHintClient, roleRefKindLabelClient, roleRefRankClient, sortedRoleRefsClient, smartRoleRefsClient, roleRefToSlotItem, ROLE_PLANS_STORAGE_PREFIX, rolePlansStorageKey, sanitizeRolePlans, readStoredRolePlans, writeStoredRolePlans, slotsHaveRoleRefs, captureRolePlanFromSlots, normalizeRoleMainInSlots, insertRoleItemsInSlots, appendRoleItemToSlots, removeRoleItemsFromSlots, promoteRoleInSlots, buildSmartRolePlanFromSlots, applyRolePlanToSlots, roleLifecycleOf, roleSummaryOf }
