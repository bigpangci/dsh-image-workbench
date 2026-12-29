// 角色参考图、基准、回收站与角色参考图生成动作：从 RoleWorkspace 拆出的闭包工厂。
import { apiDelete, apiGet, apiPatch, apiPost, prepareReferenceDataUrl } from '../shared/api.js'
import { ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { baselineDefaultsForPrompt } from '../shared/format.js'

export function createRoleWorkspaceReferenceActions(ctx) {
  const { actionBusy, applyRoleToList, elementChanges, filter, loadRoleList, onRoleMutation, refBusy, refreshRoleData, requestRoleGeneration, roleMountedRef, rolePromptExtra, selectedRole, setActionBusy, setCompare, setCreating, setNote, setRefBusy, setRoleTotal, setSelectedRole, setTrashBusy, setTrashItems, setTrashLoading, setTrashOpen, setVersionDetail, setVersionDetailBusy, setVersionDetailError, setVersionSelected, toast, trashBusy, uploadRefRole, versionReqRef } = ctx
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
    if (selectedRole.status === '已锁定') { toast('角色已锁定，解锁后才能修改基准', 'error'); return }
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
        source: o.source || 'history',
        note: o.note || '采纳为角色基准',
      })
      if (res && res.role) await refreshRoleData(res.role)
      toast('已采纳为新基准，后续生成会优先参考这张图', 'success')
    } catch (e) {
      toast('设为角色基准失败：' + String((e && e.message) || e), 'error')
    } finally { if (roleMountedRef.current) setActionBusy('') }
  }

  async function removeReference(refId, label) {
    if (!selectedRole) return
    if (selectedRole.status === '已锁定') { toast('角色已锁定，解锁后才能移除图片', 'error'); return }
    if (typeof window !== 'undefined' && !window.confirm('移除「' + (label || '图片') + '」？图片文件仍保留，可通过版本记录恢复列表。')) return
    try {
      const res = await apiDelete('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId))
      if (res && res.role) await refreshRoleData(res.role)
      toast('已移除：' + (label || refId), 'success')
    } catch (e) { toast('移除失败：' + String((e && e.message) || e), 'error') }
  }

  async function selectVersion(version) {
    if (!selectedRole || !version) return
    const versions = Array.isArray(selectedRole.versions) ? selectedRole.versions : []
    const latest = versions.length ? versions[versions.length - 1].version : ''
    const token = ++versionReqRef.current
    setVersionSelected(version)
    setVersionDetailError('')
    if (version === latest) {
      setVersionDetail(null)
      setVersionDetailBusy(false)
      return
    }
    setVersionDetailBusy(true)
    setVersionDetail(null)
    try {
      const res = await apiGet('/roles/' + encodeURIComponent(selectedRole.id) + '/versions/' + encodeURIComponent(version))
      if (!roleMountedRef.current || token !== versionReqRef.current) return
      setVersionDetail(res && res.snapshot ? res.snapshot : null)
    } catch (e) {
      if (!roleMountedRef.current || token !== versionReqRef.current) return
      const msg = String((e && e.message) || e)
      setVersionDetailError('读取版本快照失败：' + msg)
      toast('读取版本失败：' + msg, 'error')
    } finally {
      if (roleMountedRef.current && token === versionReqRef.current) setVersionDetailBusy(false)
    }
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

  async function rollback(version, options) {
    if (!selectedRole) return
    if (selectedRole.status === '已锁定') {
      toast('角色已锁定，解锁后才能回滚', 'error')
      return
    }
    const opts = options && typeof options === 'object' ? options : {}
    const impact = Array.isArray(opts.impact) ? opts.impact : []
    const added = Array.isArray(opts.added) ? opts.added : []
    const removed = Array.isArray(opts.removed) ? opts.removed : []
    const impactLines = []
    if (impact.length) impactLines.push('将恢复的差异：' + impact.join('、'))
    if (added.length) impactLines.push('旧版本没有的新增引用：' + added.join('、'))
    if (removed.length) impactLines.push('将重新恢复的引用：' + removed.join('、'))
    const message = '回滚到 ' + version + '？\n' + (impactLines.length ? impactLines.join('\n') + '\n' : '该版本与当前版本没有字段或引用差异。\n') + '回滚会生成新的版本快照；旧历史记录仍保留生成当时的角色引用版本。'
    if (typeof window !== 'undefined' && !window.confirm(message)) return
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/rollback', { version: version })
      await refreshRoleData(res.role)
      setNote('')
      toast('已回滚到 ' + version + '（会生成一个新版本快照）', 'success')
    } catch (e) { toast('回滚失败：' + String((e && e.message) || e), 'error') }
  }

  function generatePortrait() { return requestRoleGeneration('portrait', selectedRole && selectedRole.id, rolePromptExtra, { elementChanges: elementChanges, successMessage: '头像已生成并加入角色资产' }) }

  function generateFullBody() { return requestRoleGeneration('fullBody', selectedRole && selectedRole.id, rolePromptExtra, { elementChanges: elementChanges, successMessage: '全身图已生成并加入角色资产' }) }

  function generateThreeView() { return requestRoleGeneration('threeView', selectedRole && selectedRole.id, rolePromptExtra, { elementChanges: elementChanges, successMessage: '转面板已生成并加入角色资产' }) }

  function generateExpression() { return requestRoleGeneration('expression', selectedRole && selectedRole.id, rolePromptExtra, { elementChanges: elementChanges, successMessage: '表情已生成并加入角色资产' }) }
  return { toggleFavorite, addReferenceFile, setPrimary, setReferenceType, adoptHistoryBaseline, removeReference, compareVersion, selectVersion, rollback, loadTrash, openTrash, restoreFromTrash, generatePortrait, generateFullBody, generateThreeView, generateExpression }
}
