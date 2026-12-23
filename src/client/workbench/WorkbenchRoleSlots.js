// 工作台角色槽位 / 模式切换控制器：从 WorkbenchPanel 拆出的闭包工厂。
import { appendRoleItemToSlots, applyRolePlanToSlots, buildSmartRolePlanFromSlots, captureRolePlanFromSlots, insertRoleItemsInSlots, normalizeRoleMainInSlots, promoteRoleInSlots, removeRoleItemsFromSlots, roleRefIsSheetClient, roleRefToSlotItem, smartRoleRefsClient, sortedRoleRefsClient, writeStoredRolePlans } from '../roles/role-model.js'
import { FALLBACK_MODES, SLOT_ORDER, isSelectableMode } from '../shared/constants.js'
import { activeRefsOf } from '../shared/slots.js'
import { draftChangeTouchesRefs, draftChangeTouchesRoles, slotsFromContextRefs } from './AgentDraftRefs.js'

export function createWorkbenchRoleSlots(ctx) {
  const { activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef, maxRefs, mode, modeDef, modes, prompt, requestSpecialRefConfirm, resolutions, rolePlansRef, roles, setAspect, setCount, setDraftChange, setDrafts, setEditKind, setMode, setModelPresetId, setProjectId, setPrompt, setRequirementEdits, setResolution, setSlots, setSlotUndo, setStyle, setStyleDrafts, setTargetSlot, setTransparent, showToast, slots, slotsRef, style, styleDrafts, targetSlot } = ctx

  function saveStyleForMode(modeId, value) {
    if (typeof setStyleDrafts !== 'function') return
    setStyleDrafts(function (prev) { return Object.assign({}, prev, { [modeId]: String(value || '') }) })
  }

  function styleForMode(modeId) {
    return styleDrafts && styleDrafts[modeId] !== undefined ? styleDrafts[modeId] : ''
  }

  function restoreRolePlan(modeId, opts) {
    const o = opts || {}
    const targetMode = modeId || effectiveMode
    const saved = rolePlansRef.current && rolePlansRef.current[targetMode]
    if (!saved || !saved.length) {
      if (!o.silent) showToast('当前模式没有保存的角色参考方案', 'info')
      return null
    }
    const prevSlots = slotsRef.current || slots
    const def = targetMode === effectiveMode ? modeDef : findModeDef(modes, targetMode)
    const next = applyRolePlanToSlots(prevSlots, saved, roles, def, maxRefs)
    const wanted = saved.reduce(function (n, entry) { return n + (Array.isArray(entry.refIds) ? entry.refIds.length : 0) }, 0)
    const applied = SLOT_ORDER.reduce(function (n, s) {
      return n + (next[s] || []).filter(function (x) { return x && x.type === 'role' }).length
    }, 0)
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(targetMode, next)
    const list = def.slots || []
    const reqs = def.required || []
    const missing = reqs.find(function (s) { return !(next[s] && next[s].length) })
    setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || 'extra')
    if (!o.silent) {
      if (applied > 0) {
        showToast('已恢复上次角色参考方案（' + applied + ' 张' + (applied < wanted ? '，已跳过失效角色 / 参考图' : '') + '）', 'success')
      } else {
        showToast('上次角色参考方案里的角色或参考图已失效', 'info')
      }
    }
    return next
  }

  function saveRolePlanForMode(modeId, nextSlots) {
    const plans = Object.assign({}, rolePlansRef.current || {})
    const plan = captureRolePlanFromSlots(nextSlots)
    if (plan.length) plans[modeId] = plan
    else delete plans[modeId]
    rolePlansRef.current = plans
    writeStoredRolePlans(activeSessionId, plans)
  }

  function commitRoleSlots(updater, modeId) {
    const prev = slotsRef.current || slots
    const next = updater(prev)
    if (!next || next === prev) return prev
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(modeId || effectiveMode, next)
    return next
  }

  function applySelectedRoleIds(ids, modeId) {
    if (!roles || !roles.length) return
    const targetMode = modeId || effectiveMode
    const prev = slotsRef.current || slots
    let next = {}
    SLOT_ORDER.forEach(function (s) {
      next[s] = (prev[s] || []).filter(function (x) { return !x || x.type !== 'role' })
    })
    const wanted = Array.isArray(ids) ? ids : []
    for (let i = 0; i < wanted.length; i++) {
      const role = roles.find(function (r) { return r.id === wanted[i] })
      if (!role) continue
      const available = Math.max(0, maxRefs - countRefsInSlots(next))
      if (available <= 0) break
      let picks = smartRoleRefsClient(role, targetMode)
      if (!picks.length) continue
      picks = picks.slice(0, available)
      const slot = roleSlotOf(role.id, next)
      const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, slot) })
      next = normalizeRoleMainInSlots(insertRoleItemsInSlots(next, role.id, slot, items))
    }
    commitRoleSlots(function () { return next }, targetMode)
  }

  function applyAgentDraft(ctx, opts) {
    if (!ctx || typeof ctx !== 'object') return
    const o = opts || {}
    const change = ctx.draftChange && typeof ctx.draftChange === 'object' ? ctx.draftChange : null
    const rawCtxMode = typeof ctx.mode === 'string' ? ctx.mode : ''
    const legacySheet = rawCtxMode === 'sheet'
    const nextMode = legacySheet ? 'free' : (rawCtxMode && isSelectableMode(rawCtxMode) ? rawCtxMode : effectiveMode)
    if (nextMode !== effectiveMode || legacySheet) {
      setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
      setEditKind('edit')
      setMode(nextMode)
      const targetDef = findModeDef(modes, nextMode)
      const currentSlots = slotsRef.current || slots
      const targetRequired = targetDef.required || []
      const targetMissing = targetRequired.find(function (s) { return !(currentSlots[s] && currentSlots[s].length) })
      setTargetSlot(targetMissing || (targetDef.requiredAny || [])[0] || (targetDef.slots || [])[0] || 'extra')
    }
    if (typeof ctx.prompt === 'string') setPrompt(ctx.prompt)
    if (typeof ctx.requirement === 'string') {
      const nextReq = ctx.requirement || (legacySheet ? (FALLBACK_MODES.sheet.requirement || '') : '')
      setRequirementEdits(function (prev) { return Object.assign({}, prev, { [nextMode]: nextReq }) })
    }
    if (typeof ctx.style === 'string') {
      setStyle(ctx.style)
      saveStyleForMode(nextMode, ctx.style)
    }
    if (ctx.aspect && aspects.indexOf(ctx.aspect) >= 0) setAspect(ctx.aspect)
    if (ctx.resolution && resolutions.indexOf(ctx.resolution) >= 0) setResolution(ctx.resolution)
    if (Number(ctx.count) > 0) setCount(Math.max(1, Math.min(4, Number(ctx.count))))
    if (typeof ctx.transparent === 'boolean') setTransparent(ctx.transparent)
    if (typeof ctx.projectId === 'string') setProjectId(ctx.projectId)
    if (typeof ctx.presetId === 'string' && typeof setModelPresetId === 'function') setModelPresetId(ctx.presetId)
    const refsChanged = draftChangeTouchesRefs(change)
    if (refsChanged && Array.isArray(ctx.refs)) {
      const def = findModeDef(modes, nextMode)
      const prevSlots = slotsRef.current || slots
      const nextSlots = slotsFromContextRefs(ctx.refs, {
        roles: roles,
        currentSlots: prevSlots,
        modeDef: def,
        maxRefs: maxRefs,
      })
      slotsRef.current = nextSlots
      setSlots(nextSlots)
      saveRolePlanForMode(nextMode, nextSlots)
    }
    const rolesChanged = draftChangeTouchesRoles(change)
    if (Array.isArray(ctx.selectedRoleIds) && !refsChanged) {
      const currentSlots = slotsRef.current || slots
      const hasRole = SLOT_ORDER.some(function (s) {
        return (currentSlots[s] || []).some(function (x) { return x && x.type === 'role' })
      })
      if (rolesChanged || !hasRole) applySelectedRoleIds(ctx.selectedRoleIds, nextMode)
    }
    if (change && typeof setDraftChange === 'function') setDraftChange(change)
    if (!o.silent) {
      const summary = change && change.summary ? change.summary : '草稿已更新'
      const conflictCount = change && Array.isArray(change.conflicts) ? change.conflicts.length : 0
      const legacyNote = legacySheet ? '；旧版设定图模式已下线，已切换为自由创作并保留原提示词' : ''
      showToast('DSH Agent 已更新工作台草稿：' + summary + (conflictCount ? '（' + conflictCount + ' 条冲突提示）' : '') + legacyNote, conflictCount ? 'info' : 'info')
    }
  }

  function prepareRoleSlotsForMode(modeId, def, prevSlots) {
    if (!roles || !roles.length) return prevSlots
    const currentPlan = captureRolePlanFromSlots(prevSlots)
    const saved = rolePlansRef.current && rolePlansRef.current[modeId]
    let plan = Array.isArray(saved) && saved.length ? saved : null
    if (!plan) {
      if (!currentPlan.length) return prevSlots
      plan = buildSmartRolePlanFromSlots(prevSlots, roles, modeId)
    }
    if (!plan || !plan.length) return prevSlots
    let next = applyRolePlanToSlots(prevSlots, plan, roles, def, maxRefs)
    const hasRole = SLOT_ORDER.some(function (s) {
      return (next[s] || []).some(function (x) { return x && x.type === 'role' })
    })
    if (!hasRole && currentPlan.length) {
      const fallback = buildSmartRolePlanFromSlots(prevSlots, roles, modeId)
      if (fallback.length) next = applyRolePlanToSlots(prevSlots, fallback, roles, def, maxRefs)
    }
    return next
  }

  function switchMode(nextId) {
    if (nextId === mode) {
      if (nextId === 'edit' && editKind !== 'edit') {
        const prevSlots = slotsRef.current || slots
        saveRolePlanForMode(effectiveMode, prevSlots)
        const editDef = findModeDef(modes, 'edit')
        const nextSlots = prepareRoleSlotsForMode('edit', editDef, prevSlots)
        setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
        saveStyleForMode(effectiveMode, style)
        setEditKind('edit')
        setPrompt(drafts.edit !== undefined ? drafts.edit : (editDef.prompt || ''))
        setStyle(styleForMode('edit'))
        if (nextSlots !== prevSlots) {
          slotsRef.current = nextSlots
          setSlots(nextSlots)
          saveRolePlanForMode('edit', nextSlots)
        }
        const list = editDef.slots || []
        const reqs = editDef.required || []
        const missing = reqs.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
        setTargetSlot(missing || (editDef.requiredAny || [])[0] || list[0] || 'extra')
      }
      return
    }
    const prevSlots = slotsRef.current || slots
    saveRolePlanForMode(effectiveMode, prevSlots)
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    saveStyleForMode(effectiveMode, style)
    const def = findModeDef(modes, nextId)
    const nextSlots = prepareRoleSlotsForMode(nextId, def, prevSlots)
    if (nextSlots !== prevSlots) {
      slotsRef.current = nextSlots
      setSlots(nextSlots)
      saveRolePlanForMode(nextId, nextSlots)
    }
    setEditKind('edit')
    setMode(nextId)
    setPrompt(drafts[nextId] !== undefined ? drafts[nextId] : (def.prompt || ''))
    setStyle(nextId === effectiveMode ? style : styleForMode(nextId))
    const list = def.slots || []
    const reqs = def.required || []
    const missing = reqs.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
    setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || 'extra')
  }

  function switchEditKind(nextKind) {
    if (nextKind === editKind) return
    const prevSlots = slotsRef.current || slots
    saveRolePlanForMode(effectiveMode, prevSlots)
    const nextMode = nextKind === 'style' ? 'style' : 'edit'
    const nextDef = findModeDef(modes, nextMode)
    const nextSlots = prepareRoleSlotsForMode(nextMode, nextDef, prevSlots)
    if (nextSlots !== prevSlots) {
      slotsRef.current = nextSlots
      setSlots(nextSlots)
      saveRolePlanForMode(nextMode, nextSlots)
    }
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    saveStyleForMode(effectiveMode, style)
    setEditKind(nextKind)
    setPrompt(drafts[nextMode] !== undefined ? drafts[nextMode] : (nextDef.prompt || ''))
    setStyle(styleForMode(nextMode))
  }

  function applyShotRefs(modeId, refs) {
    const list = Array.isArray(refs) ? refs : []
    if (!list.length) return false
    const targetMode = typeof modeId === 'string' && modeId ? modeId : effectiveMode
    const def = findModeDef(modes, targetMode)
    const next = slotsFromContextRefs(list, { modeDef: def, maxRefs: maxRefs, roles: roles })
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(targetMode, next)
    const allowed = def.slots || []
    const required = def.required || []
    const firstFilled = allowed.find(function (s) { return Array.isArray(next[s]) && next[s].length })
    const missing = required.find(function (s) { return !(next[s] && next[s].length) })
    setTargetSlot(missing || firstFilled || (def.requiredAny || [])[0] || allowed[0] || 'extra')
    return true
  }

  function applyAssetEntry(modeId, slot, ref) {
    if (!ref) return targetSlot
    const targetMode = typeof modeId === 'string' && modeId ? modeId : effectiveMode
    if (targetMode !== mode) switchMode(targetMode)
    const def = findModeDef(modes, targetMode)
    const allowed = def.slots || []
    const safeSlot = allowed.indexOf(slot) >= 0 ? slot : (allowed[0] || 'extra')
    const prev = slotsRef.current || slots
    const next = Object.assign({}, prev)
    const list = Array.isArray(next[safeSlot]) ? next[safeSlot].slice() : []
    if (!list.some(function (x) { return x && x.uid === ref.uid })) list.push(Object.assign({}, ref, { role: safeSlot }))
    next[safeSlot] = list
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(targetMode, next)
    setTargetSlot(safeSlot)
    return safeSlot
  }

  function addRef(slot, ref) {
    const def = modeDef
    const list = def.slots || []
    const safeSlot = list.indexOf(slot) >= 0 ? slot : (list[0] || 'extra')
    function advanceToMissingRequired(nextSlots) {
      const reqs = def.required || []
      for (let i = 0; i < reqs.length; i++) {
        if (!(nextSlots[reqs[i]] && nextSlots[reqs[i]].length)) {
          const nextTarget = reqs[i]
          setTimeout(function () { setTargetSlot(nextTarget) }, 0)
          break
        }
      }
      return nextSlots
    }
    setSlots(function (prev) {
      if (safeSlot === 'base') {
        const next = Object.assign({}, prev)
        const old = (prev.base || [])[0]
        if (old && old.type === 'role' && ref.type !== 'role' && list.indexOf('character') >= 0) {
          next.character = [Object.assign({}, old, { role: 'character' })]
        }
        next.base = [Object.assign({}, ref, { role: 'base' })]
        if (typeof setSlotUndo === 'function') {
          setSlotUndo(old && old.uid !== ref.uid
            ? { label: '已替换原图', slot: 'base', before: [old], afterUid: ref.uid }
            : null)
        }
        return advanceToMissingRequired(next)
      }
      const current = prev[safeSlot] || []
      const existing = current.findIndex(function (x) { return x.uid === ref.uid })
      if (existing >= 0) {
        const next = current.slice()
        next.splice(existing, 1)
        return Object.assign({}, prev, { [safeSlot]: next })
      }
      const total = activeRefsOf(prev, def).length
      if (total >= maxRefs) {
        setTimeout(function () { showToast('参考图最多 ' + maxRefs + ' 张', 'error') }, 0)
        return prev
      }
      return advanceToMissingRequired(Object.assign({}, prev, { [safeSlot]: current.concat([Object.assign({}, ref, { role: safeSlot })]) }))
    })
  }

  function removeRef(slot, uid) {
    setSlots(function (prev) {
      const current = prev[slot] || []
      return Object.assign({}, prev, { [slot]: current.filter(function (x) { return x.uid !== uid }) })
    })
  }

  function roleRefsForSlots(role, slot, modeId) {
    if (!role) return []
    const picks = smartRoleRefsClient(role, modeId || effectiveMode)
    return picks.slice(0, Math.max(1, maxRefs || 10)).map(function (ref) {
      return roleRefToSlotItem(role, ref, slot)
    })
  }

  function roleSlotOf(roleId, slotMap) {
    const map = slotMap || slotsRef.current || slots
    const list = modeDef.slots || []
    for (let i = 0; i < SLOT_ORDER.length; i++) {
      const slot = SLOT_ORDER[i]
      if (list.indexOf(slot) < 0) continue
      if ((map[slot] || []).some(function (r) { return r && r.type === 'role' && r.roleId === roleId })) return slot
    }
    if (list.indexOf('character') >= 0) return 'character'
    return (targetSlot && list.indexOf(targetSlot) >= 0) ? targetSlot : (list[0] || 'extra')
  }

  function roleAssociated(slotMap, roleId) {
    return SLOT_ORDER.some(function (s) {
      return (slotMap[s] || []).some(function (x) { return x && x.type === 'role' && x.roleId === roleId })
    })
  }

  function countRefsInSlots(slotMap) {
    return SLOT_ORDER.reduce(function (n, s) { return n + ((slotMap[s] || []).length) }, 0)
  }

  function toggleRoleRef(roleId, ref, opts) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    if (!role || !ref || !ref.id) return
    const prev = slotsRef.current || slots
    const exists = SLOT_ORDER.some(function (s) {
      return (prev[s] || []).some(function (x) { return x && x.type === 'role' && x.roleId === roleId && x.refId === ref.id })
    })
    if (exists) {
      const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ref.id))
      const still = roleAssociated(next, roleId)
      commitRoleSlots(function () { return next })
      if (!still) showToast('已取消角色「' + role.name + '」的关联（角色资产仍保留）', 'info')
      return
    }
    if (countRefsInSlots(prev) >= maxRefs) {
      showToast('参考图最多 ' + maxRefs + ' 张，请先移除其他参考或关闭部分勾选', 'error')
      return
    }
    if (roleRefIsSheetClient(ref) && !(opts && opts.confirmed)) {
      if (typeof requestSpecialRefConfirm === 'function') {
        requestSpecialRefConfirm(roleId, role, ref, function () { toggleRoleRef(roleId, ref, { confirmed: true }) })
      } else {
        showToast('特殊用途参考请在角色库中单独管理', 'info')
      }
      return
    }
    const slot = roleSlotOf(roleId, prev)
    const item = roleRefToSlotItem(role, ref, slot)
    const next = normalizeRoleMainInSlots(appendRoleItemToSlots(prev, roleId, slot, item))
    commitRoleSlots(function () { return next })
  }

  function applyRoleSelection(roleId, selection) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    if (!role) return
    const prev = slotsRef.current || slots
    const slot = roleSlotOf(roleId, prev)
    const all = sortedRoleRefsClient(role)
    if (!all.length) return
    let chosen
    if (selection === 'all') {
      chosen = all.filter(function (ref) { return !roleRefIsSheetClient(ref) })
      if (!chosen.length) {
        showToast('该角色只有转面板 / 表情等特殊用途参考，请逐个确认启用或在角色库调整', 'info')
        return
      }
    } else {
      chosen = smartRoleRefsClient(role, modeDef.id || effectiveMode).filter(function (ref) { return !roleRefIsSheetClient(ref) })
      if (!chosen.length) {
        showToast('该角色只有转面板 / 表情等特殊用途参考，请点击对应缩略图确认启用', 'info')
        return
      }
    }
    const currentRoleTotal = SLOT_ORDER.reduce(function (n, s) {
      return n + (prev[s] || []).filter(function (x) { return x && x.type === 'role' && x.roleId === roleId }).length
    }, 0)
    const total = countRefsInSlots(prev)
    const available = Math.max(0, maxRefs - (total - currentRoleTotal))
    if (available <= 0) {
      showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
      return
    }
    let truncated = false
    if (chosen.length > available) {
      chosen = chosen.slice(0, available)
      truncated = true
    }
    if (!chosen.length) return
    const items = chosen.map(function (ref) { return roleRefToSlotItem(role, ref, slot) })
    const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, slot, items))
    commitRoleSlots(function () { return next })
    if (selection === 'smart') showToast('已重置为智能推荐：启用 ' + items.length + ' / ' + all.length + ' 张角色参考', 'success')
    else showToast((truncated ? '受参考图上限限制，' : '') + '已启用 ' + items.length + ' / ' + all.length + ' 张角色参考', 'success')
  }

  function setPrimaryRole(roleId) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    const prev = slotsRef.current || slots
    if (!role || !roleAssociated(prev, roleId)) return
    const next = promoteRoleInSlots(prev, roleId, roleSlotOf(roleId, prev))
    commitRoleSlots(function () { return next })
    showToast('已把角色「' + role.name + '」设为主角', 'success')
  }

  function removeRole(roleId) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    const prev = slotsRef.current || slots
    const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ''))
    commitRoleSlots(function () { return next })
    showToast('已取消' + (role && role.name ? '角色「' + role.name + '」' : '角色') + '关联，角色库资产不受影响', 'info')
  }

  function selectRoleForMode(roleId) {
    if (!roleId) return
    const role = (roles || []).find(function (r) { return r.id === roleId })
    if (!role) return
    const prev = slotsRef.current || slots
    if (roleAssociated(prev, roleId)) {
      showToast('角色「' + role.name + '」已在当前参考中，可在角色卡中调整参考图', 'info')
      return
    }
    const total = countRefsInSlots(prev)
    const available = Math.max(0, maxRefs - total)
    if (available <= 0) {
      showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
      return
    }
    const roleSlot = roleSlotOf(roleId, prev)
    let picks = smartRoleRefsClient(role, modeDef.id || effectiveMode)
    const totalCount = Number(role.refsCount || (Array.isArray(role.refs) ? role.refs.length : picks.length)) || picks.length
    if (!picks.length) {
      showToast('角色「' + role.name + '」还没有参考图：先在角色库生成或上传参考图', 'error')
      return
    }
    let truncated = false
    if (picks.length > available) {
      picks = picks.slice(0, available)
      truncated = true
    }
    if (!picks.length) return
    const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, roleSlot) })
    const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, roleSlot, items))
    commitRoleSlots(function () { return next })
    setTargetSlot(roleSlot)
    showToast('已关联角色「' + role.name + '」，默认启用 ' + items.length + ' / ' + totalCount + ' 张' + (truncated ? '（受参考图上限限制）' : '') + '；可在角色卡中切换或继续添加角色', 'success')
  }
  return { restoreRolePlan, saveRolePlanForMode, commitRoleSlots, applySelectedRoleIds, applyAgentDraft, applyAssetEntry, applyShotRefs, prepareRoleSlotsForMode, switchMode, switchEditKind, addRef, removeRef, roleRefsForSlots, roleSlotOf, roleAssociated, countRefsInSlots, toggleRoleRef, applyRoleSelection, setPrimaryRole, removeRole, selectRoleForMode }
}
