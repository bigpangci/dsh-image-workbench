// 工作台配置回调、角色带入、下载、对比与基准动作：从 WorkbenchPanel 拆出的闭包工厂。
import { insertRoleItemsInSlots, promoteRoleInSlots } from '../roles/role-model.js'
import { apiPost, appBlobCache, galleryBlobCache } from '../shared/api.js'
import { ASPECTS, MAX_REFS, RESOLUTIONS, SLOT_ORDER } from '../shared/constants.js'
import { baselineDefaultsForRecord, resultFileExt, roleUsageOfRecord } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'

export function createWorkbenchMiscActions(ctx) {
  const { applyRoleMutation, baselineBusyRef, compareA, countRefsInSlots, drafts, effectiveMode, findModeDef, loadAll, maxRefs, mode, modes, prompt, refreshLibrary, roleAssociated, roleRefsForSlots, saveRolePlanForMode, setCompareA, setCompareB, setDrafts, setEditKind, setMode, setPrompt, setRoleRefTarget, setSlots, setState, setStyle, setStyleDrafts, setTargetSlot, setWorkspace, showToast, slots, slotsRef, style, styleDrafts } = ctx
  function onSavedConfig(cfg) {
    setState(function (prev) {
      if (!prev) return prev
      const activeId = (cfg && cfg.activePresetId) || prev.presetId || ''
      const preset = ((cfg && cfg.presets) || []).find(function (p) { return p.id === activeId }) || ((cfg && cfg.presets) || [])[0] || null
      const nextId = (preset && preset.providerId) || prev.providerId
      const desc = (prev.providers || []).find(function (p) { return p.id === nextId }) || {}
      const cap = desc.capabilities || {}
      const fallbackBackgrounds = cap.supportsTransparent === false
        ? ['opaque', 'auto']
        : ['opaque', 'transparent', 'auto']
      const nextOptions = Object.assign({}, prev.options || {}, {
        resolutions: Array.isArray(cap.resolutions) && cap.resolutions.length ? cap.resolutions : RESOLUTIONS,
        aspects: Array.isArray(cap.aspects) && cap.aspects.length ? cap.aspects : ASPECTS,
        outputFormats: Array.isArray(cap.outputFormats) && cap.outputFormats.length ? cap.outputFormats : ['png', 'jpeg'],
        backgrounds: Array.isArray(cap.backgrounds) && cap.backgrounds.length ? cap.backgrounds : fallbackBackgrounds,
        supportsTransparent: cap.supportsTransparent !== false,
        maxRefs: Math.max(1, Math.round(Number(cap.maxRefs) || MAX_REFS)),
        maxImagesPerRequest: Math.max(1, Math.round(Number(cap.maxImagesPerRequest) || 1)),
      })
      return Object.assign({}, prev, { config: cfg, presetId: activeId, providerId: nextId, options: nextOptions })
    })
  }

  function onStorageSaved() {
    appBlobCache.clear()
    galleryBlobCache.clear()
    loadAll()
  }

  function useRoleInCreate(role) {
    if (!role) return
    const refs = roleRefsForSlots(role, 'character', 'character')
    if (refs.length === 0) {
      showToast('角色还没有参考图：先在角色库添加参考图', 'error')
      return
    }
    const prev = slotsRef.current || slots
    saveRolePlanForMode(effectiveMode, prev)
    let next
    if (roleAssociated(prev, role.id)) {
      next = promoteRoleInSlots(prev, role.id, 'character')
    } else {
      const available = Math.max(0, maxRefs - countRefsInSlots(prev))
      if (available <= 0) {
        showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
        return
      }
      const items = refs.slice(0, available)
      next = promoteRoleInSlots(insertRoleItemsInSlots(prev, role.id, 'character', items), role.id, 'character')
    }
    if (mode !== 'character') {
      setDrafts(function (prevDrafts) { return Object.assign({}, prevDrafts, { [mode]: prompt }) })
      if (typeof setStyleDrafts === 'function') {
        setStyleDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: String(style || '') }) })
      }
      const def = findModeDef(modes, 'character')
      setMode('character')
      setEditKind('edit')
      setPrompt(drafts.character !== undefined ? drafts.character : (def.prompt || ''))
      setStyle(styleDrafts && styleDrafts.character !== undefined ? styleDrafts.character : '')
    }
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode('character', next)
    setTargetSlot('character')
    setWorkspace('create')
    const enabledCount = SLOT_ORDER.reduce(function (n, slotKey) {
      return n + ((next[slotKey] || []).filter(function (x) { return x && x.type === 'role' && x.roleId === role.id }).length)
    }, 0)
    showToast('已把角色「' + role.name + '」带入角色出演模式，当前启用 ' + enabledCount + ' 张参考图', 'success')
  }

  function downloadHistoryRecord(record) {
    if (!record || !record.files || !record.files[0]) return
    const link = document.createElement('a')
    link.href = historyImagePath(record.id, 0)
    link.download = `dsh-image-${String(record.id).slice(-12)}${resultFileExt(record)}`
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  function compareHistoryRecord(record) {
    if (!record) return
    if (!compareA) {
      setCompareA(record)
      showToast('已选择 A，再点另一条结果的「对比」开始对比', 'info')
      return
    }
    if (compareA.id === record.id) {
      setCompareA(null)
      showToast('已取消对比选择', 'info')
      return
    }
    setCompareB(record)
  }

  function closeCompare() {
    setCompareA(null)
    setCompareB(null)
  }

  function handleAssetSaved() {
    refreshLibrary()
  }

  function handleRoleRefSaved(role) {
    if (role) applyRoleMutation({ role: role })
  }

  async function adoptHistoryBaseline(record, roleId, defaults) {
    if (!record || !roleId || baselineBusyRef.current) return
    baselineBusyRef.current = true
    try {
      const d = defaults || baselineDefaultsForRecord(record)
      const label = String(d.label || '基准参考').slice(0, 80)
      const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/refs/from-history', {
        historyId: record.id,
        index: 0,
        name: label,
        label: label,
        refRole: d.refRole || '参考图',
        primary: true,
        source: 'history',
        note: '从生成结果采纳为角色基准',
      })
      if (res && res.role) {
        applyRoleMutation({ role: res.role })
        showToast('已设为角色「' + (res.role.name || '') + '」的新基准', 'success')
      }
    } catch (e) {
      showToast('设为角色基准失败：' + String((e && e.message) || e), 'error')
    } finally { baselineBusyRef.current = false }
  }

  function setHistoryAsBaseline(record) {
    if (!record) return
    const groups = roleUsageOfRecord(record)
    const mainGroup = groups.find(function (g) { return g.main }) || groups[0]
    const defaults = baselineDefaultsForRecord(record)
    if (groups.length === 1 && mainGroup && mainGroup.roleId) {
      adoptHistoryBaseline(record, mainGroup.roleId, defaults)
      return
    }
    setRoleRefTarget({
      record: record,
      mode: 'baseline',
      defaultRoleId: mainGroup && mainGroup.roleId,
      defaultRefRole: defaults.refRole,
      defaultLabel: defaults.label,
    })
  }
  return { onSavedConfig, onStorageSaved, useRoleInCreate, downloadHistoryRecord, compareHistoryRecord, closeCompare, handleAssetSaved, handleRoleRefSaved, adoptHistoryBaseline, setHistoryAsBaseline }
}
