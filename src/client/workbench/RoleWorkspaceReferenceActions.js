// 角色参考图、基准、回收站与角色参考图生成动作：从 RoleWorkspace 拆出的闭包工厂。
import { apiDelete, apiGet, apiPatch, apiPost, prepareReferenceDataUrl } from '../shared/api.js'
import { ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { baselineDefaultsForPrompt } from '../shared/format.js'

export function createRoleWorkspaceReferenceActions(ctx) {
  const { actionBusy, applyRoleToList, filter, loadRoleList, onRoleMutation, refBusy, refreshRoleData, requestRoleGeneration, roleMountedRef, rolePromptExtra, selectedRole, setActionBusy, setCompare, setCreating, setRefBusy, setRoleTotal, setSelectedRole, setTrashBusy, setTrashItems, setTrashLoading, setTrashOpen, toast, trashBusy, uploadRefRole } = ctx
  async function toggleFavorite(role, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation()
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(role.id) + '/favorite', { favorite: !role.favorite })
      const updated = res && res.role ? res.role : Object.assign({}, role, { favorite: !role.favorite })
      if (selectedRole && selectedRole.id === role.id) setSelectedRole(updated)
      applyRoleToList(updated)
      if (filter === 'favorite' && !updated.favorite) await loadRoleList({ keepCount: true })
    } catch (e) { toast('操作失败：' + String((e && e.message) || e), 'error') }
  }

  async function addReferenceFile(file) {
    if (!file || !selectedRole || refBusy) return
    if (!/^image\//.test(file.type)) { toast('只支持图片文件', 'error'); return }
    if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB', 'error'); return }
    setRefBusy(true)
    try {
      const dataUrl = await prepareReferenceDataUrl(file)
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/refs', {
        dataUrl: dataUrl,
        name: file.name,
        refRole: ROLE_REF_ROLE_OPTIONS.indexOf(uploadRefRole) >= 0 ? uploadRefRole : '参考图',
        primary: false,
      })
      await refreshRoleData(res.role)
      toast('已添加参考图：' + res.role.refs[res.role.refs.length - 1].label, 'success')
    } catch (e) {
      toast('添加参考图失败：' + String((e && e.message) || e), 'error')
    } finally { setRefBusy(false) }
  }

  async function setPrimary(refId) {
    if (!selectedRole) return
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId) + '/primary', {})
      if (res && res.role) await refreshRoleData(res.role)
      toast('已设为角色基准', 'success')
    } catch (e) { toast('设置失败：' + String((e && e.message) || e), 'error') }
  }

  async function setReferenceType(refId, refRole) {
    if (!selectedRole || selectedRole.status === '已锁定') return
    try {
      const res = await apiPatch('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId), {
        refRole: refRole,
        note: '修改参考图类型：' + (refRole || '参考图'),
      })
      if (res && res.role) await refreshRoleData(res.role)
      toast('已更新参考图类型：' + (refRole || '参考图'), 'success')
    } catch (e) { toast('修改参考图类型失败：' + String((e && e.message) || e), 'error') }
  }

  async function adoptHistoryBaseline(historyId, opts) {
    if (!selectedRole || !historyId || actionBusy) return
    if (selectedRole.status === '已锁定') { toast('角色已锁定，解锁后才能修改基准', 'error'); return }
    const o = opts || {}
    const defaults = baselineDefaultsForPrompt(o.prompt, o.mode)
    setActionBusy('baseline')
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/from-history', {
        historyId: historyId,
        index: 0,
        name: o.label || defaults.label,
        label: o.label || defaults.label,
        refRole: o.refRole || defaults.refRole,
        primary: true,
        source: o.source || 'consistency',
        note: o.note || '采纳为角色基准',
      })
      if (res && res.role) await refreshRoleData(res.role)
      toast('已采纳为新基准，后续生成会优先参考这张图', 'success')
    } catch (e) {
      toast('设为角色基准失败：' + String((e && e.message) || e), 'error')
    } finally { if (roleMountedRef.current) setActionBusy('') }
  }

  function adoptBestConsistencyBaseline(c) {
    const results = c && Array.isArray(c.results) ? c.results.filter(function (r) { return r && r.historyId }) : []
    if (!results.length) { toast('还没有可采纳的一致性测试结果', 'info'); return }
    const sorted = results.slice().sort(function (a, b) {
      const sa = Number.isFinite(Number(a.score)) ? Number(a.score) : -1
      const sb = Number.isFinite(Number(b.score)) ? Number(b.score) : -1
      return sb - sa
    })
    const best = sorted[0]
    adoptHistoryBaseline(best.historyId, {
      prompt: best.prompt,
      source: 'consistency',
      note: '一致性测试通过，采纳最佳结果为基准',
    })
  }

  async function removeReference(refId, label) {
    if (!selectedRole) return
    try {
      const res = await apiDelete('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId))
      if (res && res.role) await refreshRoleData(res.role)
      toast('已移除参考图：' + (label || refId), 'success')
    } catch (e) { toast('移除失败：' + String((e && e.message) || e), 'error') }
  }

  async function compareVersion(version) {
    if (!selectedRole) return
    try {
      const res = await apiGet('/roles/' + encodeURIComponent(selectedRole.id) + '/versions/' + encodeURIComponent(version))
      setCompare({ version: version, snapshot: res.snapshot || {} })
    } catch (e) {
      toast('读取版本失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function loadTrash() {
    setTrashLoading(true)
    try {
      const res = await apiGet('/roles/trash')
      setTrashItems(Array.isArray(res.items) ? res.items : [])
    } catch (e) {
      toast('读取回收站失败：' + String((e && e.message) || e), 'error')
    } finally { setTrashLoading(false) }
  }

  function openTrash() {
    setTrashOpen(true)
    loadTrash()
  }

  async function restoreFromTrash(item) {
    if (!item || trashBusy) return
    setTrashBusy(item.trashId)
    try {
      const res = await apiPost('/roles/trash/' + encodeURIComponent(item.trashId) + '/restore', {})
      setCreating(false)
      if (res && res.role) {
        await refreshRoleData(res.role)
        setRoleTotal(function (n) { return n + 1 })
        if (onRoleMutation) onRoleMutation({ role: res.role, created: true })
      } else {
        await loadRoleList({ keepCount: true })
      }
      toast('已恢复角色「' + ((res.role && res.role.name) || item.name) + '」', 'success')
      await loadTrash()
    } catch (e) {
      toast('恢复失败：' + String((e && e.message) || e), 'error')
    } finally { setTrashBusy('') }
  }

  function generatePortrait() { return requestRoleGeneration('portrait', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '头像已生成并加入参考图' }) }

  function generateFullBody() { return requestRoleGeneration('fullBody', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '全身图已生成并加入参考图' }) }

  function generateThreeView() { return requestRoleGeneration('threeView', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '转面板已生成并加入参考图' }) }

  function generateExpression() { return requestRoleGeneration('expression', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '表情已生成并加入参考图' }) }
  return { toggleFavorite, addReferenceFile, setPrimary, setReferenceType, adoptHistoryBaseline, adoptBestConsistencyBaseline, removeReference, compareVersion, loadTrash, openTrash, restoreFromTrash, generatePortrait, generateFullBody, generateThreeView, generateExpression }
}
