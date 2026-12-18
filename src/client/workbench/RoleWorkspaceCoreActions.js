// 角色库列表、草稿编辑、AI 辅助、保存、后台任务轮询与生成请求动作：从 RoleWorkspace 拆出的闭包工厂。
import { emptyRoleDraft, normalizeLocksClient, roleKindLabel, roleSummaryOf, roleToDraft } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey, sleepMs } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiDelete, apiGet, apiPost, apiPut, isAbortError, prepareReferenceDataUrl, taskStore, writeStoredJob } from '../shared/api.js'

export function createRoleWorkspaceCoreActions(ctx) {
  const { actionBusy, assistInfo, createGen, createGenTouched, createRefBusy, creating, deleteArmed, draft, draftRefs, filter, genConfirm, note, onRoleMutation, providerLabel, roleAssistBusy, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setNote, setPreviewBusy, setRoleAssistBusy, setRoleAssistNote, setRoleJob, setRoleListBusy, setRoleMoreBusy, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, toast } = ctx
  async function loadRoleList(options) {
    const opts = options || {}
    const append = !!opts.append
    const limit = append ? 40 : (opts.keepCount ? Math.max(40, roles.length) : 40)
    const offset = append ? roles.length : 0
    let url = '/roles?summary=1&limit=' + limit + '&offset=' + offset
    const q = String(search || '').trim()
    if (q) url += '&query=' + encodeURIComponent(q)
    if (filter === 'favorite') url += '&favorite=1'
    let seq = roleListSeqRef.current
    let ctrl = roleListAbortRef.current
    if (!append) {
      seq = ++roleListSeqRef.current
      if (roleListAbortRef.current) {
        try { roleListAbortRef.current.abort() } catch (e) { /* ignore */ }
      }
      ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
      roleListAbortRef.current = ctrl
      setRoleListBusy(true)
    } else {
      if (roleMoreBusy) return []
      setRoleMoreBusy(true)
      if (!ctrl && typeof AbortController !== 'undefined') {
        ctrl = new AbortController()
        roleListAbortRef.current = ctrl
      }
    }
    if (!append) setRoleMoreBusy(false)
    try {
      const res = await apiGet(url, ctrl ? { signal: ctrl.signal } : undefined)
      if (seq !== roleListSeqRef.current || !roleMountedRef.current) return []
      const items = (res && Array.isArray(res.roles)) ? res.roles : []
      setRoleTotal(Number(res && res.total) || 0)
      setRoles(function (prev) {
        if (!append) return items
        const seen = new Set(prev.map(function (x) { return x.id }))
        return prev.concat(items.filter(function (x) { return !seen.has(x.id) }))
      })
      return items
    } catch (e) {
      if (isAbortError(e) || seq !== roleListSeqRef.current || !roleMountedRef.current) return []
      toast('读取角色库失败：' + String((e && e.message) || e), 'error')
      return []
    } finally {
      if (roleMountedRef.current) {
        if (append) setRoleMoreBusy(false)
        else if (seq === roleListSeqRef.current) setRoleListBusy(false)
      }
    }
  }

  function applyRoleToList(role, deletedId, created) {
    if (deletedId) {
      setRoles(function (prev) { return prev.filter(function (r) { return r.id !== deletedId }) })
      if (onRoleMutation) onRoleMutation({ deletedId: deletedId })
      return
    }
    if (!role) return
    const summary = roleSummaryOf(role)
    setRoles(function (prev) {
      const index = prev.findIndex(function (r) { return r.id === summary.id })
      if (index < 0) return [summary].concat(prev)
      const next = prev.slice()
      next[index] = Object.assign({}, prev[index], summary)
      return next
    })
    if (onRoleMutation) onRoleMutation({ role: role, created: !!created })
  }

  async function refreshRoleData(role) {
    if (role) {
      setSelectedRole(role)
      setSelectedId(role.id)
      setDraft(roleToDraft(role))
      setNote('')
      applyRoleToList(role)
    }
    if (search || filter !== 'all') await loadRoleList({ keepCount: true })
  }

  function updateDraft(key, value) {
    setDraft(function (prev) { return Object.assign({}, prev, { [key]: value }) })
  }

  function toggleRoleLock(key) {
    setDraft(function (prev) {
      const current = normalizeLocksClient(prev.locks)
      const next = current.indexOf(key) >= 0
        ? current.filter(function (k) { return k !== key })
        : current.concat([key])
      return Object.assign({}, prev, { locks: normalizeLocksClient(next) })
    })
  }

  function applyRoleAssistFields(fields) {
    if (!fields || typeof fields !== 'object') return
    const allowed = ['appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'defaultOutfit']
    setDraft(function (prev) {
      const next = Object.assign({}, prev)
      allowed.forEach(function (key) {
        if (typeof fields[key] === 'string' && fields[key].trim()) next[key] = fields[key].trim()
      })
      if (typeof fields.defaultOutfit === 'string' && fields.defaultOutfit.trim()) next.defaultOutfitId = ''
      return next
    })
  }

  async function runRoleAssist(action, focus) {
    if (roleAssistBusy) return
    if (!assistInfo.available) {
      toast('DSH 当前没有可用的对话模型，请先在 DSH 中选择模型', 'error')
      return
    }
    if (!creating && selectedRole && selectedRole.status === '已锁定') {
      toast('角色已锁定，解锁后才能使用 AI 修改设定', 'error')
      return
    }
    if (action === 'extract' && !assistInfo.visionAvailable) {
      toast(assistInfo.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型', 'error')
      return
    }
    const hasSeed = ['name', 'appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'persona']
      .some(function (key) { return String(draft[key] || '').trim() !== '' })
    if (action === 'refine' && !hasSeed) {
      toast('先写一句角色描述或填写角色名称，AI 再帮你补全', 'info')
      return
    }
    const payload = { action: action, fields: draft, focus: focus || '' }
    if (creating) {
      const refs = draftRefs.slice()
        .sort(function (a, b) { return Number(!!b.primary) - Number(!!a.primary) })
        .slice(0, 2)
        .map(function (r) { return { dataUrl: r.dataUrl, name: r.name, label: r.label, refRole: r.refRole, primary: !!r.primary } })
      if (action === 'extract' && !refs.length) { toast('先上传一张参考图，AI 才能识别', 'error'); return }
      if (refs.length) payload.refs = refs
    } else if (selectedRole) {
      payload.roleId = selectedRole.id
      if (action === 'extract' && !(selectedRole.refs && selectedRole.refs.length)) {
        toast('这个角色还没有参考图，先上传或生成一张参考图', 'error')
        return
      }
    }
    setRoleAssistBusy(action)
    setRoleAssistNote('')
    try {
      const res = await apiPost('/roles/assist', payload)
      applyRoleAssistFields(res && res.fields)
      const note = (res && res.notes) || (action === 'extract' ? '已根据参考图提取设定，请检查后保存' : '已整理外观与视觉锚点，请检查后保存')
      setRoleAssistNote(note)
      toast(action === 'extract' ? 'AI 已识别参考图并更新草稿，确认后点保存' : 'AI 已整理角色设定并更新草稿，确认后点保存', 'success')
    } catch (e) {
      if (roleMountedRef.current) toast('角色 AI 助手失败：' + String((e && e.message) || e), 'error')
    } finally {
      if (roleMountedRef.current) setRoleAssistBusy('')
    }
  }

  async function loadRolePreview() {
    setPreviewBusy(true)
    try {
      const res = await apiPost('/roles/prompt-preview', { fields: draft })
      if (roleMountedRef.current) setRolePreview(res)
    } catch (e) {
      if (roleMountedRef.current) setRolePreview({ error: String((e && e.message) || e) })
    } finally {
      if (roleMountedRef.current) setPreviewBusy(false)
    }
  }

  function selectRole(role) {
    if (!role) return
    setCreating(false)
    setSelectedId(role.id)
    setNote('')
    setRolePromptExtra('')
    setRoleAssistNote('')
    setRolePreview(null)
    setDeleteArmed(false)
    if (Array.isArray(role.refs) && Array.isArray(role.versions)) {
      setSelectedRole(role)
      setDraft(roleToDraft(role))
    } else if (!(selectedRole && selectedRole.id === role.id)) {
      setSelectedRole(null)
      setDraft(emptyRoleDraft())
    }
  }

  function startCreate() {
    setCreating(true)
    setSelectedId('')
    setSelectedRole(null)
    setDraft(emptyRoleDraft())
    setNote('')
    setRolePromptExtra('')
    setRoleAssistNote('')
    setRolePreview(null)
    setDeleteArmed(false)
    setDraftRefs([])
    setCreateGen('portrait')
    setCreateGenTouched(false)
  }

  function draftCreateKind() {
    if (createGenTouched) return createGen
    return draftRefs.length ? 'threeView' : 'portrait'
  }

  function updateDraftRef(localId, patch) {
    setDraftRefs(function (prev) { return prev.map(function (r) { return r.localId === localId ? Object.assign({}, r, patch) : r }) })
  }

  function setDraftPrimary(localId) {
    setDraftRefs(function (prev) { return prev.map(function (r) { return Object.assign({}, r, { primary: r.localId === localId }) }) })
  }

  function removeDraftRef(localId) {
    setDraftRefs(function (prev) {
      const next = prev.filter(function (r) { return r.localId !== localId })
      if (next.length && !next.some(function (r) { return r.primary })) next[0].primary = true
      return next
    })
  }

  async function addDraftRefFiles(fileList) {
    const files = Array.from(fileList || [])
    if (!files.length || createRefBusy) return
    const room = 6 - draftRefs.length
    if (room <= 0) { toast('参考图最多上传 6 张', 'error'); return }
    if (files.length > room) toast('最多上传 6 张参考图，已忽略多余文件', 'error')
    setCreateRefBusy(true)
    try {
      const added = []
      for (const file of files.slice(0, room)) {
        if (!/^image\//.test(file.type)) { toast('只支持图片文件：' + file.name, 'error'); continue }
        if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB：' + file.name, 'error'); continue }
        try {
          const dataUrl = await prepareReferenceDataUrl(file)
          added.push({
            localId: 'draft-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
            name: file.name || '参考图',
            dataUrl: dataUrl,
            label: '',
            refRole: '参考图',
            primary: false,
          })
        } catch (e) { toast('读取图片失败：' + file.name, 'error') }
      }
      if (!added.length) return
      setDraftRefs(function (prev) {
        const next = prev.concat(added.map(function (r, i) {
          return Object.assign({}, r, { label: r.label || ('参考图 ' + (prev.length + i + 1)) })
        }))
        if (!next.some(function (r) { return r.primary })) next[0].primary = true
        return next
      })
    } finally { setCreateRefBusy(false) }
  }

  async function removeSelectedRole() {
    if (!selectedRole || saving) return
    if (!deleteArmed) { setDeleteArmed(true); return }
    setSaving(true)
    try {
      const name = selectedRole.name
      const id = selectedRole.id
      await apiDelete('/roles/' + encodeURIComponent(id))
      setDeleteArmed(false)
      setCreating(false)
      setSelectedId('')
      setSelectedRole(null)
      setDraft(emptyRoleDraft())
      setNote('')
      applyRoleToList(null, id)
      setRoleTotal(function (n) { return Math.max(0, n - 1) })
      toast('已删除角色「' + name + '」（移入 workbench/.trash）', 'success')
    } catch (e) {
      toast('删除失败：' + String((e && e.message) || e), 'error')
    } finally { setSaving(false) }
  }

  function clearActiveRoleJob() {
    writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), null)
    taskStore.set('role', null)
  }

  async function pollRoleJob(jobId, kind, roleId) {
    const token = ++rolePollTokenRef.current
    const initial = { id: jobId, kind: kind, stage: '准备中…' }
    setRoleJob(initial)
    taskStore.set('role', { id: jobId, kind: kind, roleId: roleId || '', status: 'running', stage: initial.stage })
    let failures = 0
    for (;;) {
      if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null
      let job
      try {
        job = await apiGet('/job?id=' + encodeURIComponent(jobId))
        failures = 0
      } catch (e) {
        if (isAbortError(e)) return null
        if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null
        failures++
        if (e && e.status === 404) {
          const err = new Error('任务不存在（可能已过期）')
          err.status = 404
          err.expired = true
          throw err
        }
        if (failures >= 5) throw e
        await sleepMs(Math.min(5000, 700 * Math.pow(2, failures - 1)))
        continue
      }
      if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null
      if (job.status !== 'running') return job
      const next = { id: jobId, kind: kind, stage: job.stage || '生成中…' }
      setRoleJob(next)
      taskStore.set('role', { id: jobId, kind: kind, roleId: roleId || '', status: 'running', stage: next.stage })
      await sleepMs(700)
    }
  }

  function throwRoleJobError(job, fallback) {
    const cancelled = job && job.status === 'cancelled'
    const err = new Error(cancelled ? '已取消生成' : ((job && job.error) || fallback || '生成失败'))
    if (cancelled) err.cancelled = true
    throw err
  }

  function roleJobSuccessMessage(kind) {
    if (kind === 'consistency') return '一致性测试图已生成，请检查并评分'
    return roleKindLabel(kind) + '已生成并加入参考图'
  }

  async function resumeRoleJob(saved) {
    if (!saved || !saved.jobId) return
    const roleId = saved.roleId || ''
    const kind = saved.kind || 'portrait'
    if (roleId) setSelectedId(roleId)
    setActionBusy(kind)
    setRoleJob({ id: saved.jobId, kind: kind, stage: '恢复进度…' })
    taskStore.set('role', { id: saved.jobId, kind: kind, roleId: roleId, status: 'running', stage: '恢复进度…' })
    try {
      const job = await pollRoleJob(saved.jobId, kind, roleId)
      if (!job) return
      if (job.status !== 'done') throwRoleJobError(job, '生成')
      let updated = null
      try {
        const detail = await apiGet('/roles/' + encodeURIComponent(roleId))
        updated = detail && detail.role
      } catch (detailErr) { updated = null }
      if (!roleMountedRef.current) return
      await refreshRoleData(updated || null)
      clearActiveRoleJob()
      toast(roleJobSuccessMessage(kind), 'success')
    } catch (e) {
      if (!roleMountedRef.current) return
      clearActiveRoleJob()
      if (e && e.status === 404) toast('之前的生成任务已过期', 'info')
      else {
        const msg = String((e && e.message) || e)
        toast(e && e.cancelled ? msg : ('生成失败：' + msg), e && e.cancelled ? 'info' : 'error')
      }
    } finally {
      if (roleMountedRef.current) {
        setRoleJob(null)
        setActionBusy('')
      }
    }
  }

  async function cancelRoleJob() {
    const id = roleJob && roleJob.id
    if (!id) return
    try {
      await apiPost('/job/cancel', { id: id })
      toast('已请求取消生成', 'info')
    } catch (e) {
      toast('取消失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function runRoleJobFlow(jobId, kind, roleId, successMessage) {
    try {
      const job = await pollRoleJob(jobId, kind, roleId)
      if (!job) return
      if (job.status !== 'done') throwRoleJobError(job, kind === 'consistency' ? '一致性测试生成' : '生成')
      let updated = null
      try {
        const detail = await apiGet('/roles/' + encodeURIComponent(roleId))
        updated = detail && detail.role
      } catch (detailErr) { updated = null }
      if (!roleMountedRef.current) return
      await refreshRoleData(updated || null)
      clearActiveRoleJob()
      toast(successMessage || roleJobSuccessMessage(kind), 'success')
    } catch (e) {
      if (!roleMountedRef.current) return
      clearActiveRoleJob()
      const msg = String((e && e.message) || e)
      toast(e && e.cancelled ? msg : ((kind === 'consistency' ? '一致性测试失败：' : '生成失败：') + msg), e && e.cancelled ? 'info' : 'error')
    } finally {
      if (roleMountedRef.current) {
        setRoleJob(null)
        setActionBusy('')
      }
    }
  }

  async function saveRole(generateKind) {
    if (saving) return
    if (!String(draft.name || '').trim()) { toast('先填写角色名称', 'error'); return }
    setSaving(true)
    const wasCreating = creating
    const extra = rolePromptExtra
    try {
      const body = Object.assign({}, draft, { note: note.trim() || undefined })
      if (wasCreating && draftRefs.length) {
        body.refs = draftRefs.map(function (r) {
          return {
            dataUrl: r.dataUrl,
            name: r.name,
            label: String(r.label || '').trim() || r.name,
            refRole: r.refRole,
            primary: !!r.primary,
          }
        })
      }
      const res = wasCreating
        ? await apiPost('/roles', body)
        : await apiPut('/roles/' + encodeURIComponent(selectedId), body)
      const role = res.role
      applyRoleToList(role, null, wasCreating)
      if (wasCreating) setRoleTotal(function (n) { return n + 1 })
      if (search || filter !== 'all') await loadRoleList({ keepCount: true })
      setCreating(false)
      setSelectedRole(role)
      setSelectedId(role.id)
      setDraft(roleToDraft(role))
      setDraftRefs([])
      setNote('')
      setRolePromptExtra('')
      const latest = role.versions && role.versions.length ? role.versions[role.versions.length - 1].version : ''
      const kindLabel = generateKind ? roleKindLabel(generateKind) : ''
      if (wasCreating && generateKind) {
        toast('角色已创建，请确认提示词后生成' + kindLabel, 'success')
        requestRoleGeneration(generateKind, role.id, extra, {
          fromCreate: true,
          successMessage: kindLabel + '已生成并加入参考图',
          onCancel: function () { toast('已取消生成' + kindLabel + '；角色已保存，可稍后在详情页生成', 'info') },
        })
      } else if (wasCreating && draftRefs.length) toast('已创建角色并添加 ' + draftRefs.length + ' 张参考图，初始版本 ' + latest, 'success')
      else toast(wasCreating ? '已创建角色，初始版本 ' + latest : ('角色已保存' + (latest ? '，新版本 ' + latest : '')), 'success')
    } catch (e) {
      if (roleMountedRef.current) toast('保存失败：' + String((e && e.message) || e), 'error')
    } finally {
      if (roleMountedRef.current) setSaving(false)
    }
  }

  async function requestRoleGeneration(kind, targetRoleId, promptExtra, options) {
    const opts = options || {}
    const roleId = targetRoleId || (selectedRole && selectedRole.id)
    if (!roleId || actionBusy) return
    try {
      const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate/preview', {
        kind: kind,
        promptExtra: promptExtra || '',
        sessionId: resolveActiveSessionId(),
      })
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      const preview = previewRes.preview || {}
      const label = preview.label || roleKindLabel(kind)
      genConfirm.open({
        title: '确认生成' + label,
        subtitle: opts.fromCreate
          ? '角色「' + (preview.roleName || '') + '」已创建 · 确认后才会调用模型生成' + label
          : '角色「' + (preview.roleName || '') + '」 · 确认后才会调用模型并加入参考图',
        preview: preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: '确认生成' + label,
        note: '确认后会调用 ' + providerLabel + ' 生成 1 张图片并可能产生费用。',
        onCancel: opts.onCancel,
        onConfirm: async function (token, opts) {
          const started = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate', {
            kind: kind, promptExtra: promptExtra || '', confirmToken: token, sessionId: resolveActiveSessionId(), budgetOverride: !!(opts && opts.budgetOverride),
          })
          if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
          writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind: kind, roleId: roleId, savedAt: Date.now() })
          setActionBusy(kind)
          runRoleJobFlow(started.jobId, kind, roleId, opts.successMessage || roleJobSuccessMessage(kind))
          return started
        },
      })
    } catch (e) {
      toast('准备生成失败：' + String((e && e.message) || e), 'error')
    }
  }
  return { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, applyRoleAssistFields, runRoleAssist, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration }
}
