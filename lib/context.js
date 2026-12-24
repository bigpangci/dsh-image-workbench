/**
 * 工作台上下文（按 DSH 会话隔离，并落盘保存）：
 * 浏览器端把当前工作区、提示词、参考图摘要、选中角色/结果连同当前 sessionId 同步到 Host，
 * Agent 通过 workbench_context 工具读取自己会话对应的上下文，避免多会话串台。
 * 会话上下文同时写入 <workbenchRoot>/session-context/<hash>.json，
 * 页面刷新、插件重启或切换会话后仍可恢复；不保存图片二进制，只保存轻量元数据。
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { workbenchRoot } from './paths.js'
import { getPreferences, preferencesSummaryText } from './preferences.js'
import { getProject, projectSummaryText } from './projects.js'
import { MODE_DEFS, SLOT_DEFS, SLOT_ORDER } from './prompt.js'
import { getRole } from './roles.js'

function emptyContext() {
  return {
    workspace: '',
    mode: '',
    prompt: '',
    requirement: '',
    style: '',
    aspect: '',
    resolution: '',
    presetId: '',
    count: 1,
    transparent: false,
    projectId: '',
    selectedRoleIds: [],
    refs: [],
    selectedRole: null,
    recentResult: null,
    revision: 0,
    draftRevision: 0,
    draftUpdatedAt: null,
    draftChange: null,
    draftUndo: [],
    updatedAt: null,
  }
}

const MAX_CONTEXT_BYTES = 128 * 1024
const MAX_CONTEXT_SESSIONS = 40
const MAX_DRAFT_UNDO = 8
const contexts = new Map()
let defaultContext = emptyContext()

function sessionContextDir() {
  return path.join(workbenchRoot(), 'session-context')
}

function sessionContextFile(sessionId) {
  const hash = createHash('sha256').update(String(sessionId)).digest('hex').slice(0, 32)
  return path.join(sessionContextDir(), `${hash}.json`)
}

function persistContext(sessionId, context) {
  try {
    mkdirSync(sessionContextDir(), { recursive: true })
    const file = sessionContextFile(sessionId)
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
    writeFileSync(tmp, JSON.stringify({ sessionId, context }), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, file)
  } catch { /* 落盘失败不阻塞上下文同步 */ }
}

function loadPersistedContext(sessionId) {
  try {
    const file = sessionContextFile(sessionId)
    if (!existsSync(file)) return null
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const raw = parsed && isObj(parsed.context) ? parsed.context : null
    if (!raw || !raw.updatedAt) return null
    return normalizeContext(raw)
  } catch {
    return null
  }
}

function cleanRoleIds(list) {
  if (!Array.isArray(list)) return []
  return [...new Set(list.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 80)))].slice(0, 8)
}

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function cleanString(v, max = 4000) {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function cleanRefUid(ref) {
  const r = ref || {}
  if (r.type === 'role' || (r.roleId && r.refId)) return `role:${r.roleId}:${r.refId}`
  if (r.type === 'library' || (r.category && r.id)) return `library:${r.category}:${r.id}`
  if (r.type === 'history' || r.historyId) return `history:${r.historyId}:${Number(r.index) || 0}`
  if (r.type === 'upload' || r.tmpId) return `upload:${r.tmpId}`
  return `ref:${r.type || 'extra'}:${r.name || r.label || 'unnamed'}:${Number(r.index) || 0}`
}

function cleanRefs(list) {
  if (!Array.isArray(list)) return []
  return list.slice(0, 12).map((ref, i) => {
    const r = isObj(ref) ? ref : {}
    const item = {
      index: r.type === 'history' || r.historyId ? Math.max(0, Math.round(Number(r.index) || 0)) : i,
      ...(r.annotation === true ? { annotation: true } : {}),
      ...(r.annotationSource?.type === 'history' && r.annotationSource.historyId ? {
        annotationSource: {
          type: 'history',
          historyId: cleanString(r.annotationSource.historyId, 120),
          index: Math.max(0, Math.round(Number(r.annotationSource.index) || 0)),
        },
      } : {}),
      type: cleanString(r.type, 30),
      role: cleanString(r.role, 30),
      label: cleanString(r.label, 120),
      description: cleanString(r.description, 600),
      name: cleanString(r.name, 120),
      category: cleanString(r.category, 30),
      id: cleanString(r.id, 120),
      file: cleanString(r.file, 200),
      tmpId: cleanString(r.tmpId, 120),
      historyId: cleanString(r.historyId, 120),
      roleId: cleanString(r.roleId, 120),
      refId: cleanString(r.refId, 120),
      refRole: cleanString(r.refRole, 80),
      roleName: cleanString(r.roleName, 120),
      primary: r.primary === true,
      ...(typeof r.roleMain === 'boolean' ? { roleMain: r.roleMain } : {}),
    }
    item.uid = cleanString(r.uid, 200) || cleanRefUid(item)
    return item
  })
}

function cleanSelectedRole(role) {
  if (!isObj(role)) return null
  return {
    id: cleanString(role.id, 80),
    name: cleanString(role.name, 80),
    status: cleanString(role.status, 20),
    appearance: cleanString(role.appearance, 600),
    face: cleanString(role.face, 300),
    hair: cleanString(role.hair, 300),
    persona: cleanString(role.persona, 800),
    tags: cleanString(role.tags, 200),
    defaultOutfit: cleanString(role.defaultOutfit, 120),
    refsCount: Number.isFinite(Number(role.refsCount)) ? Number(role.refsCount) : 0,
  }
}

function cleanRecentResult(result) {
  if (!isObj(result)) return null
  return {
    id: cleanString(result.id, 120),
    prompt: cleanString(result.prompt, 800),
    model: cleanString(result.model, 120),
    historyId: cleanString(result.historyId || result.id, 120),
    files: Array.isArray(result.files) ? result.files.filter((f) => typeof f === 'string').slice(0, 4) : [],
  }
}

function cleanDraftFieldValues(src) {
  const input = isObj(src) ? src : {}
  const refs = cleanRefs(input.refs)
  const roleRefs = refs.filter((r) => r.type === 'role' && r.roleId)
  if (roleRefs.length && !roleRefs.some((r) => r.roleMain === true)) {
    const mainId = roleRefs[0].roleId
    for (const ref of roleRefs) ref.roleMain = ref.roleId === mainId
  }
  return {
    prompt: cleanString(input.prompt, 4000),
    requirement: cleanString(input.requirement, 2000),
    mode: cleanString(input.mode, 30),
    style: cleanString(input.style, 80),
    aspect: cleanString(input.aspect, 20),
    resolution: cleanString(input.resolution, 20),
    presetId: cleanString(input.presetId, 80),
    count: Math.max(1, Math.min(8, Math.round(Number(input.count) || 1))),
    transparent: input.transparent === true,
    projectId: cleanString(input.projectId, 80),
    selectedRoleIds: cleanRoleIds(input.selectedRoleIds),
    refs,
  }
}

function clipText(value, max = 2000) {
  const s = typeof value === 'string' ? value : String(value ?? '')
  return s.length > max ? `${s.slice(0, max)}…` : s
}

function cleanChangeRefs(list) {
  if (!Array.isArray(list)) return []
  return list.slice(0, 12).map((item) => {
    const r = isObj(item) ? item : {}
    return {
      uid: cleanString(r.uid, 200),
      type: cleanString(r.type, 30),
      slot: cleanString(r.slot, 30),
      from: cleanString(r.from, 30),
      to: cleanString(r.to, 30),
      label: cleanString(r.label, 120),
      refId: cleanString(r.refId, 120),
      roleId: cleanString(r.roleId, 120),
      historyId: cleanString(r.historyId, 120),
    }
  })
}

function normalizeDraftChange(raw) {
  if (!isObj(raw)) return null
  const fields = Array.isArray(raw.fields)
    ? raw.fields.slice(0, 24).map((item) => {
      const f = isObj(item) ? item : {}
      return {
        field: cleanString(f.field, 40),
        label: cleanString(f.label, 40),
        before: clipText(f.before, 2000),
        after: clipText(f.after, 2000),
      }
    }).filter((f) => f.field)
    : []
  const refsInput = isObj(raw.refs) ? raw.refs : {}
  const conflicts = Array.isArray(raw.conflicts)
    ? raw.conflicts.slice(0, 12).map((item) => {
      const c = isObj(item) ? item : {}
      return { code: cleanString(c.code, 50), message: cleanString(c.message, 300) }
    }).filter((c) => c.message)
    : []
  return {
    id: cleanString(raw.id, 80),
    at: cleanString(raw.at, 40),
    kind: raw.kind === 'undo' ? 'undo' : 'agent',
    summary: cleanString(raw.summary, 800),
    fields,
    refs: {
      added: cleanChangeRefs(refsInput.added),
      removed: cleanChangeRefs(refsInput.removed),
      moved: cleanChangeRefs(refsInput.moved),
    },
    conflicts,
    undoAvailable: raw.undoAvailable !== false,
  }
}

function normalizeDraftUndo(list) {
  if (!Array.isArray(list)) return []
  return list.slice(-MAX_DRAFT_UNDO).map((entry) => {
    if (!isObj(entry)) return null
    return {
      at: cleanString(entry.at, 40),
      summary: cleanString(entry.summary, 400),
      draft: cleanDraftFieldValues(entry.draft),
    }
  }).filter(Boolean)
}

function normalizeContext(src) {
  const input = isObj(src) ? src : {}
  const draft = cleanDraftFieldValues(input)
  return {
    workspace: cleanString(input.workspace, 30),
    ...draft,
    selectedRole: cleanSelectedRole(input.selectedRole),
    recentResult: cleanRecentResult(input.recentResult),
    revision: Number.isFinite(Number(input.revision)) ? Math.max(0, Math.round(Number(input.revision))) : 0,
    draftRevision: Number.isFinite(Number(input.draftRevision)) ? Math.max(0, Math.round(Number(input.draftRevision))) : 0,
    draftUpdatedAt: cleanString(input.draftUpdatedAt, 40) || null,
    draftChange: normalizeDraftChange(input.draftChange),
    draftUndo: normalizeDraftUndo(input.draftUndo),
    updatedAt: cleanString(input.updatedAt, 40) || new Date().toISOString(),
  }
}

function readContextForWrite(sessionId) {
  const key = cleanString(sessionId, 160).trim()
  if (!key) return defaultContext
  if (contexts.has(key)) return contexts.get(key)
  return loadPersistedContext(key) || emptyContext()
}

function writeContext(key, next) {
  const bytes = Buffer.byteLength(JSON.stringify(next), 'utf8')
  if (bytes > MAX_CONTEXT_BYTES) {
    throw Object.assign(new Error('工作台上下文过大'), { status: 413 })
  }
  if (!key) {
    defaultContext = next
    return defaultContext
  }
  contexts.delete(key)
  contexts.set(key, next)
  while (contexts.size > MAX_CONTEXT_SESSIONS) {
    const oldest = contexts.keys().next().value
    if (oldest === undefined) break
    contexts.delete(oldest)
  }
  persistContext(key, next)
  return next
}

const DRAFT_FIELDS = ['prompt', 'requirement', 'mode', 'style', 'aspect', 'resolution', 'presetId', 'count', 'transparent', 'projectId', 'selectedRoleIds', 'refs']

function draftFieldsOf(context) {
  return cleanDraftFieldValues(context)
}

export function setWorkbenchContext(input = {}, sessionId = '') {
  const src = isObj(input) ? input : {}
  const key = cleanString(sessionId, 160).trim()
  const prev = readContextForWrite(key)
  // 前端同步只更新界面状态；保留 Agent 写入的 draftRevision，下一次 Agent 修改仍能触发前端应用。
  // 如果前端提交时基于的是旧 draftRevision，说明 Agent 草稿已先一步更新：保留服务端草稿字段，
  // 只让非草稿字段（workspace / recentResult 等）更新，避免旧请求覆盖 Agent 刚写入的提示词、参考图或参数。
  const hasBase = Object.prototype.hasOwnProperty.call(src, 'baseDraftRevision')
  const baseDraft = hasBase ? Number(src.baseDraftRevision) : NaN
  const staleDraft = hasBase && baseDraft !== (Number(prev.draftRevision) || 0)
  const merged = {
    ...draftFieldsOf(prev),
    ...src,
    ...(staleDraft ? draftFieldsOf(prev) : {}),
    revision: (Number(prev.revision) || 0) + 1,
    draftRevision: prev.draftRevision || 0,
    draftUpdatedAt: prev.draftUpdatedAt || null,
    draftChange: prev.draftChange || null,
    draftUndo: prev.draftUndo || [],
    updatedAt: new Date().toISOString(),
  }
  const next = normalizeContext(merged)
  return writeContext(key, next)
}

const DRAFT_FIELD_LABELS = {
  prompt: '提示词',
  requirement: '自动要求',
  mode: '创作模式',
  style: '画风',
  aspect: '画幅',
  resolution: '分辨率',
  presetId: '模型预设',
  count: '张数',
  transparent: '透明背景',
  projectId: '项目',
  selectedRoleIds: '角色关联',
}

function displayFieldValue(field, value) {
  if (Array.isArray(value)) return value.length ? value.join('、') : '（无）'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (value === '' || value === undefined || value === null) return '（无）'
  if (field === 'mode' && MODE_DEFS[value]) return `${MODE_DEFS[value].label}（${value}）`
  return String(value)
}

function changeRefEntry(ref) {
  return {
    uid: ref.uid,
    type: ref.type,
    slot: ref.role,
    label: ref.label || ref.name || ref.roleName || ref.role || '参考图',
    refId: ref.refId,
    roleId: ref.roleId,
    historyId: ref.historyId,
  }
}

function computeDraftDiff(prev, next) {
  const before = cleanDraftFieldValues(prev)
  const after = cleanDraftFieldValues(next)
  const fields = []
  for (const field of Object.keys(DRAFT_FIELD_LABELS)) {
    const a = before[field]
    const b = after[field]
    if (JSON.stringify(a) === JSON.stringify(b)) continue
    fields.push({
      field,
      label: DRAFT_FIELD_LABELS[field],
      before: clipText(displayFieldValue(field, a), 2000),
      after: clipText(displayFieldValue(field, b), 2000),
    })
  }
  const prevRefs = new Map(before.refs.map((r) => [r.uid, r]))
  const nextRefs = new Map(after.refs.map((r) => [r.uid, r]))
  const added = []
  const removed = []
  const moved = []
  for (const [uid, ref] of nextRefs) {
    const old = prevRefs.get(uid)
    if (!old) { added.push(changeRefEntry(ref)); continue }
    if (old.role !== ref.role) moved.push({ ...changeRefEntry(ref), from: old.role, to: ref.role })
  }
  for (const [uid, ref] of prevRefs) {
    if (!nextRefs.has(uid)) removed.push(changeRefEntry(ref))
  }
  const mainBefore = (before.refs.find((r) => r.type === 'role' && r.roleMain === true) || {}).roleId || ''
  const mainAfter = (after.refs.find((r) => r.type === 'role' && r.roleMain === true) || {}).roleId || ''
  return { fields, refs: { added, removed, moved }, mainBefore, mainAfter }
}

function slotLabelOf(slot) {
  return (SLOT_DEFS[slot] && SLOT_DEFS[slot].label) || slot || '参考'
}

function draftDiffSummary(diff, conflicts) {
  const parts = []
  if (diff.fields.length) parts.push('修改' + diff.fields.map((f) => f.label).join('、'))
  for (const item of diff.refs.added.slice(0, 3)) parts.push(`新增${slotLabelOf(item.slot)}「${item.label}」`)
  for (const item of diff.refs.removed.slice(0, 3)) parts.push(`移除${slotLabelOf(item.slot)}「${item.label}」`)
  for (const item of diff.refs.moved.slice(0, 3)) parts.push(`移动「${item.label}」到${slotLabelOf(item.to)}`)
  if (diff.mainAfter && diff.mainAfter !== diff.mainBefore) parts.push(`主角调整为 ${diff.mainAfter}`)
  if (conflicts.length) parts.push(`${conflicts.length} 条冲突提示`)
  return parts.join('；') || '未产生草稿变更'
}

function detectDraftConflicts(context) {
  const conflicts = []
  const mode = context.mode || 'free'
  const def = MODE_DEFS[mode] || MODE_DEFS.free
  const allowed = def.slots || SLOT_ORDER
  const refs = Array.isArray(context.refs) ? context.refs : []
  const counts = {}
  for (const ref of refs) counts[ref.role] = (counts[ref.role] || 0) + 1
  const unsupported = []
  for (const ref of refs) {
    if (ref.role && allowed.indexOf(ref.role) < 0 && unsupported.indexOf(ref.role) < 0) unsupported.push(ref.role)
  }
  if (unsupported.length) {
    conflicts.push({
      code: 'unsupported_slot',
      message: `当前模式「${def.label}」不支持这些参考槽位，已保存但不会参与生成：${unsupported.map(slotLabelOf).join('、')}`,
    })
  }
  for (const slot of def.required || []) {
    if (!counts[slot]) conflicts.push({ code: 'missing_required_slot', message: `当前模式「${def.label}」缺少必填「${slotLabelOf(slot)}」参考` })
  }
  if (Array.isArray(def.requiredAny) && def.requiredAny.length && !def.requiredAny.some((slot) => counts[slot])) {
    conflicts.push({ code: 'missing_required_any', message: `当前模式「${def.label}」需要至少一张${def.requiredAny.map(slotLabelOf).join(' / ')}参考` })
  }
  if ((counts.base || 0) > 1) conflicts.push({ code: 'base_overflow', message: '「原图」槽位只能有一张，请移除多余原图' })
  if (refs.length > 10) conflicts.push({ code: 'too_many_refs', message: `参考图最多 10 张，当前 ${refs.length} 张` })
  const mainRoles = [...new Set(refs.filter((r) => r.type === 'role' && r.roleMain === true && r.roleId).map((r) => r.roleId))]
  if (mainRoles.length > 1) conflicts.push({ code: 'multiple_main_roles', message: `多个角色同时被标记为主角：${mainRoles.join('、')}；请重新指定主角` })
  if (mode === 'wardrobe') {
    const firstRoleId = (context.selectedRoleIds || [])[0] || ''
    const role = firstRoleId ? getRole(firstRoleId) : null
    const outfit = role ? (role.defaultOutfit || '') : ''
    if (role && outfit) {
      const textNow = `${context.prompt || ''}\n${context.requirement || ''}`
      if (textNow.includes('默认服饰') || textNow.includes('保持原服装') || textNow.includes('保留原服装') || (outfit.length >= 2 && textNow.includes(outfit.slice(0, Math.min(12, outfit.length))))) {
        conflicts.push({
          code: 'wardrobe_default_outfit',
          message: '换装模式会以服饰参考为准并跳过角色默认服饰，但当前描述仍提到默认服饰 / 原服装，可能产生冲突',
        })
      }
    }
  }
  return conflicts
}

function refMatchesCriteria(ref, criteria) {
  const keys = ['uid', 'type', 'roleId', 'refId', 'category', 'id', 'historyId', 'tmpId', 'name', 'label', 'roleName']
  return keys.every((key) => {
    const want = criteria[key]
    if (want === undefined || want === null || want === '') return true
    return String(ref[key] || '') === String(want)
  })
}

function inferRefType(raw) {
  const r = isObj(raw) ? raw : {}
  if (r.type) return cleanString(r.type, 30)
  if (r.roleId || r.refId) return 'role'
  if (r.historyId) return 'history'
  if (r.category && r.id) return 'library'
  if (r.tmpId) return 'upload'
  return 'extra'
}

function expandAddRefs(raw, slot) {
  const r = isObj(raw) ? raw : {}
  const type = inferRefType(r)
  const roleId = cleanString(r.roleId, 120)
  if (type === 'role') {
    if (!roleId) throw Object.assign(new Error('添加角色参考需要 roleId'), { status: 400 })
    const role = getRole(roleId)
    if (!role) throw Object.assign(new Error(`角色不存在：${roleId}`), { status: 404 })
    const wanted = Array.isArray(r.refIds) ? r.refIds.map((x) => cleanString(x, 120)).filter(Boolean) : (r.refId ? [cleanString(r.refId, 120)] : [])
    const refIds = wanted.length ? wanted : [((role.refs || []).find((x) => x.primary) || (role.refs || [])[0] || {}).id].filter(Boolean)
    if (!refIds.length) throw Object.assign(new Error(`角色「${role.name}」没有可用参考图`), { status: 400 })
    return refIds.map((refId) => {
      const ref = (role.refs || []).find((x) => x.id === refId)
      if (!ref) throw Object.assign(new Error(`角色「${role.name}」没有参考图 ${refId}`), { status: 400 })
      return {
        uid: `role:${roleId}:${refId}`,
        type: 'role',
        role: slot,
        roleId,
        refId,
        roleName: role.name,
        name: role.name,
        label: ref.label || ref.refRole || role.name,
        refRole: ref.refRole || '',
        primary: ref.primary === true,
        description: cleanString(r.description, 600),
        ...(typeof r.roleMain === 'boolean' ? { roleMain: r.roleMain } : {}),
      }
    })
  }
  return [{
    uid: cleanString(r.uid, 200),
    type,
    role: slot,
    label: cleanString(r.label, 120),
    description: cleanString(r.description, 600),
    name: cleanString(r.name, 120),
    category: cleanString(r.category, 30),
    id: cleanString(r.id, 120),
    file: cleanString(r.file, 200),
    tmpId: cleanString(r.tmpId, 120),
    historyId: cleanString(r.historyId, 120),
    index: Number.isFinite(Number(r.index)) ? Math.max(0, Math.round(Number(r.index))) : 0,
    ...(typeof r.roleMain === 'boolean' ? { roleMain: r.roleMain } : {}),
  }]
}

function applyRefOps(refs, ops, mode) {
  const def = MODE_DEFS[mode] || MODE_DEFS.free
  const allowed = def.slots || SLOT_ORDER
  let list = cleanRefs(refs).map((r) => ({ ...r }))
  if (!Array.isArray(ops)) return list
  for (const rawOp of ops) {
    if (!isObj(rawOp)) throw Object.assign(new Error('refOps 每一项必须是对象'), { status: 400 })
    const op = cleanString(rawOp.op, 20).toLowerCase()
    const slot = cleanString(rawOp.slot || (isObj(rawOp.ref) ? rawOp.ref.role || rawOp.ref.slot : ''), 30)
    if (!op) throw Object.assign(new Error('refOps 缺少 op'), { status: 400 })
    if (op === 'clear') {
      if (slot) {
        if (allowed.indexOf(slot) < 0) throw Object.assign(new Error(`当前模式「${def.label}」不支持槽位：${slot}`), { status: 400 })
        list = list.filter((r) => r.role !== slot)
      } else {
        list = []
      }
      continue
    }
    if (op === 'remove') {
      if (slot && allowed.indexOf(slot) < 0) throw Object.assign(new Error(`当前模式「${def.label}」不支持槽位：${slot}`), { status: 400 })
      if (Number.isInteger(rawOp.index)) {
        const pool = slot ? list.filter((r) => r.role === slot) : list
        const target = pool[rawOp.index]
        if (!target) throw Object.assign(new Error(`要移除的参考图不存在（${slot ? '槽位 ' + slot + ' / ' : ''}index ${rawOp.index}）`), { status: 400 })
        list = list.filter((r) => r.uid !== target.uid)
        continue
      }
      const criteria = Object.assign(
        {},
        isObj(rawOp.match) ? rawOp.match : {},
        isObj(rawOp.ref) ? rawOp.ref : {},
      )
      for (const key of ['uid', 'type', 'roleId', 'refId', 'category', 'id', 'historyId', 'tmpId', 'name', 'label', 'roleName']) {
        if (rawOp[key] !== undefined && rawOp[key] !== null && rawOp[key] !== '') criteria[key] = rawOp[key]
      }
      const hasIdentity = Object.keys(criteria).some((k) => criteria[k] !== undefined && criteria[k] !== '' && criteria[k] !== null)
      if (!hasIdentity && !slot) throw Object.assign(new Error('remove 需要指定 uid、match、slot+index 或 slot'), { status: 400 })
      const matches = list.filter((r) => (!slot || r.role === slot) && (!hasIdentity || refMatchesCriteria(r, criteria)))
      if (!matches.length) throw Object.assign(new Error('要移除的参考图不存在，请先读取 workbench_context.refs 确认 uid 或槽位'), { status: 400 })
      const target = matches[0]
      list = list.filter((r) => r.uid !== target.uid)
      continue
    }
    if (op === 'add' || op === 'replace') {
      const rawRef = isObj(rawOp.ref) ? rawOp.ref : rawOp
      const targetSlot = cleanString(rawOp.slot || rawRef.role || rawRef.slot, 30)
      if (!targetSlot) throw Object.assign(new Error(`${op} 需要指定 slot`), { status: 400 })
      if (allowed.indexOf(targetSlot) < 0) throw Object.assign(new Error(`当前模式「${def.label}」不支持槽位：${targetSlot}`), { status: 400 })
      if (op === 'replace') list = list.filter((r) => r.role !== targetSlot)
      const added = expandAddRefs(rawRef, targetSlot).map((r) => cleanRefs([r])[0])
      if (added.some((r) => r.type === 'role' && r.roleMain === true)) {
        list = list.map((r) => (r.type === 'role' ? { ...r, roleMain: false } : r))
      }
      if (targetSlot === 'base') {
        if (list.some((r) => r.role === 'base')) throw Object.assign(new Error('「原图」槽位只能有一张，请先 remove 或使用 replace'), { status: 400 })
        if (added.length > 1) throw Object.assign(new Error('「原图」槽位只能添加一张'), { status: 400 })
      }
      if (list.length + added.length > 10) throw Object.assign(new Error('参考图最多 10 张'), { status: 400 })
      list = list.concat(added)
      continue
    }
    if (op === 'set_main_role' || op === 'set_main') {
      const roleId = cleanString(rawOp.roleId, 120)
      if (!roleId) throw Object.assign(new Error('set_main_role 需要 roleId'), { status: 400 })
      if (!list.some((r) => r.type === 'role' && r.roleId === roleId)) {
        throw Object.assign(new Error(`草稿里没有该角色的参考图：${roleId}`), { status: 400 })
      }
      list = list.map((r) => (r.type === 'role' && r.roleId ? { ...r, roleMain: r.roleId === roleId } : r))
      continue
    }
    throw Object.assign(new Error(`不支持的 refOps 操作：${op}（支持 add / remove / replace / clear / set_main_role）`), { status: 400 })
  }
  return list
}

function buildDraftCandidate(prev, src) {
  const nextInput = { ...prev }
  for (const field of DRAFT_FIELDS) {
    if (field === 'refs') continue
    if (src[field] !== undefined) nextInput[field] = src[field]
  }
  if (src.refs !== undefined) nextInput.refs = src.refs
  const modeForOps = typeof src.mode === 'string' && MODE_DEFS[src.mode] ? src.mode : (nextInput.mode || 'free')
  const ops = Array.isArray(src.refOps) ? src.refOps : (Array.isArray(src.refOperations) ? src.refOperations : null)
  if (ops) {
    nextInput.refs = applyRefOps(nextInput.refs, ops, modeForOps)
    if (src.selectedRoleIds === undefined) {
      const ids = []
      for (const ref of nextInput.refs) {
        if (ref && ref.type === 'role' && ref.roleId && ids.indexOf(ref.roleId) < 0) ids.push(ref.roleId)
      }
      nextInput.selectedRoleIds = ids
    }
  }
  return normalizeContext(nextInput)
}

/**
 * Agent 反向修改工作台草稿：只更新指定的草稿字段与参考图操作，递增 draftRevision，
 * 同时记录变更 diff 与可撤销快照；前端轮询 /context 时发现 draftRevision 变化后应用到界面。
 */
export function updateWorkbenchDraft(patch = {}, sessionId = '') {
  const src = isObj(patch) ? patch : {}
  const key = cleanString(sessionId, 160).trim()
  const prev = readContextForWrite(key)
  const candidate = buildDraftCandidate(prev, src)
  const diff = computeDraftDiff(prev, candidate)
  const conflicts = detectDraftConflicts(candidate)
  const now = new Date().toISOString()
  const summary = draftDiffSummary(diff, conflicts)
  const change = normalizeDraftChange({
    id: `dchg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: now,
    kind: 'agent',
    summary,
    fields: diff.fields,
    refs: diff.refs,
    conflicts,
    undoAvailable: true,
  })
  const undo = (Array.isArray(prev.draftUndo) ? prev.draftUndo : [])
    .concat([{ at: now, summary, draft: cleanDraftFieldValues(prev) }])
    .slice(-MAX_DRAFT_UNDO)
  const next = normalizeContext({
    ...candidate,
    revision: (Number(prev.revision) || 0) + 1,
    draftRevision: (Number(prev.draftRevision) || 0) + 1,
    draftUpdatedAt: now,
    updatedAt: now,
    draftChange: change,
    draftUndo: undo,
  })
  return writeContext(key, next)
}

/** 预览 Agent 草稿修改差异，不写入上下文、不递增 draftRevision。 */
export function previewWorkbenchDraft(patch = {}, sessionId = '') {
  const src = isObj(patch) ? patch : {}
  const key = cleanString(sessionId, 160).trim()
  const prev = readContextForWrite(key)
  const candidate = buildDraftCandidate(prev, src)
  const diff = computeDraftDiff(prev, candidate)
  const conflicts = detectDraftConflicts(candidate)
  return {
    diff: {
      fields: diff.fields,
      refs: diff.refs,
      conflicts,
      summary: draftDiffSummary(diff, conflicts),
    },
    draft: cleanDraftFieldValues(candidate),
    draftRevision: Number(prev.draftRevision) || 0,
  }
}

/** 撤销最近一次 Agent 草稿修改（可连续撤销）。 */
export function undoWorkbenchDraft(sessionId = '') {
  const key = cleanString(sessionId, 160).trim()
  const prev = readContextForWrite(key)
  const undo = (Array.isArray(prev.draftUndo) ? prev.draftUndo : []).slice()
  const last = undo.pop()
  if (!last) throw Object.assign(new Error('没有可撤销的 Agent 草稿修改'), { status: 409 })
  const now = new Date().toISOString()
  const candidate = normalizeContext({ ...prev, ...(last.draft || {}) })
  const diff = computeDraftDiff(prev, candidate)
  const conflicts = detectDraftConflicts(candidate)
  const summary = `已撤销：${last.summary || '上一次 Agent 修改'}`
  const change = normalizeDraftChange({
    id: `dchg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: now,
    kind: 'undo',
    summary,
    fields: diff.fields,
    refs: diff.refs,
    conflicts,
    undoAvailable: undo.length > 0,
  })
  const next = normalizeContext({
    ...candidate,
    revision: (Number(prev.revision) || 0) + 1,
    draftRevision: (Number(prev.draftRevision) || 0) + 1,
    draftUpdatedAt: now,
    updatedAt: now,
    draftChange: change,
    draftUndo: undo,
  })
  return writeContext(key, next)
}

export function getWorkbenchContext(sessionId = '') {
  const key = cleanString(sessionId, 160).trim()
  if (!key) return defaultContext
  if (contexts.has(key)) return contexts.get(key)
  const persisted = loadPersistedContext(key)
  if (persisted) {
    contexts.set(key, persisted)
    while (contexts.size > MAX_CONTEXT_SESSIONS) {
      const oldest = contexts.keys().next().value
      if (oldest === undefined) break
      contexts.delete(oldest)
    }
    return persisted
  }
  return emptyContext()
}

export function workbenchContextText(sessionId = '') {
  const context = getWorkbenchContext(sessionId)
  const prefs = getPreferences()
  const prefsSummary = preferencesSummaryText(prefs)
  if (!context.updatedAt) {
    return JSON.stringify({
      notice: '当前没有同步工作台上下文（请先在图片工作台打开对应工作区）。',
      preferences: prefsSummary ? prefs : {},
    }, null, 2)
  }
  const out = { ...context }
  delete out.draftUndo
  out.undoAvailable = Array.isArray(context.draftUndo) && context.draftUndo.length > 0
  out.preferences = prefsSummary ? { ...prefs, summary: prefsSummary } : {}
  if (context.projectId) {
    const project = getProject(context.projectId)
    out.project = project
      ? { id: project.id, name: project.name, styleBible: projectSummaryText(project, 1400), shotsCount: project.shots.length }
      : { id: context.projectId, missing: true }
  }
  return JSON.stringify(out, null, 2)
}

export const __test = {
  cleanDraftFieldValues,
  computeDraftDiff,
  detectDraftConflicts,
  applyRefOps,
  cleanRefs,
  draftDiffSummary,
}

export function __resetContextForTest() {
  contexts.clear()
  defaultContext = emptyContext()
}
