// 角色库列表、草稿编辑、AI 辅助、保存、后台任务轮询与生成请求动作：从 RoleWorkspace 拆出的闭包工厂。
import { ROLE_STATUSES, elementChangeRolePatch, emptyRoleDraft, emptyRoleElementEdits, normalizeLocksClient, roleFieldIsFixed, roleKindLabel, roleSummaryOf, roleToDraft } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey, sleepMs } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiDelete, apiGet, apiPost, apiPut, isAbortError, prepareReferenceDataUrl, taskStore, writeStoredJob } from '../shared/api.js'
import { ROLE_ASSIST_PREVIEW_FIELDS, buildRoleAssistPreviewFields, roleAssistSnapshotFields } from '../shared/role-assist-preview.js'

export function createRoleWorkspaceCoreActions(ctx) {
  const { actionBusy, assistInfo, createDirty, createGen, createGenTouched, createNameError, createRefBusy, creating, deleteArmed, draft, draftRef, draftRefs, fieldAssistBusy, filter, genConfirm, modelPresetId, note, onRoleMutation, providerLabel, roleAssistBusy, roleDirty, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateNameError, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setElementEdits, setElementsOpen, setFieldAssistBusy, setGenKind, setNote, setPreviewBusy, setPromptStep, setRoleAssistBusy, setRoleAssistNote, setRoleAssistScope, setRoleAssistUndo, setRoleJob, setRoleListBusy, setRoleMode, setRoleMoreBusy, setRoleModule, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, roleAssistAbortRef, roleAssistBusyRef, roleAssistContextRef, roleAssistLockedRef, roleAssistSeqRef, setRoleAssistPreview, toast } = ctx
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
      setGenKind('')
      applyRoleToList(role)
    }
    if (search || filter !== 'all') await loadRoleList({ keepCount: true })
  }

  function updateDraft(key, value) {
    if (key === 'name' && createNameError) setCreateNameError(false)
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
    if (!fields || typeof fields !== 'object') return { count: 0, skippedFixed: [] }
    const currentDraft = draftRef && draftRef.current ? draftRef.current : draft
    const allowed = ['appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'defaultOutfit']
    const updates = {}
    const skippedFixed = []
    allowed.forEach(function (key) {
      const next = typeof fields[key] === 'string' ? fields[key].trim() : ''
      if (!next) return
      if (roleFieldIsFixed(currentDraft, key)) {
        const field = ROLE_ASSIST_PREVIEW_FIELDS.find(function (item) { return item.key === key })
        skippedFixed.push(field ? field.label : key)
        return
      }
      if (currentDraft[key] !== next) updates[key] = next
    })
    if (typeof updates.defaultOutfit === 'string') updates.defaultOutfitId = ''
    const count = Object.keys(updates).length
    if (!count) return { count: 0, skippedFixed: skippedFixed }
    setDraft(function (prev) { return Object.assign({}, prev, updates) })
    return { count: count, skippedFixed: skippedFixed }
  }

  async function runFieldAssist(field, value, focus, assistAction, options) {
    const opts = options && typeof options === 'object' ? options : {}
    function fail(message, tone) {
      if (opts.silent) throw new Error(message)
      toast(message, tone || 'error')
      return ''
    }
    if (!field) return ''
    if (fieldAssistBusy) {
      if (opts.silent) throw new Error('正在润色其他字段，请稍候再试')
      return ''
    }
    if (!assistInfo.available) return fail('DSH 当前没有可用的对话模型，请先在 DSH 中选择模型', 'error')
    if (!creating && selectedRole && selectedRole.status === '已锁定') return fail('角色已锁定，解锁后才能使用 AI 修改设定', 'error')
    const currentValue = typeof value === 'string' ? value : String(draft[field] || '')
    const hasSeed = [currentValue, draft.name, draft.appearance, draft.face, draft.hair, draft.eyes, draft.body, draft.signature, draft.defaultOutfit, draft.persona]
      .some(function (item) { return String(item || '').trim() !== '' })
    if (!hasSeed) return fail('先写一个关键词或角色名称，AI 再帮你补全', 'info')
    setFieldAssistBusy(field)
    setRoleAssistNote('')
    setRoleAssistScope('')
    try {
      const fields = assistAction === 'change'
        ? Object.assign({}, draft)
        : Object.assign({}, draft, { [field]: currentValue })
      const res = await apiPost('/roles/assist', {
        action: assistAction === 'change' ? 'change' : 'refine',
        field: field,
        fields: fields,
        focus: focus || '',
      }, opts.signal ? { signal: opts.signal } : undefined)
      const next = res && res.fields ? res.fields[field] : ''
      if (!next) throw new Error('模型没有返回该字段内容')
      return String(next).trim()
    } catch (e) {
      if (opts.silent) throw e
      if (roleMountedRef.current) toast('AI 润色失败：' + String((e && e.message) || e), 'error')
      return ''
    } finally {
      if (roleMountedRef.current) setFieldAssistBusy('')
    }
  }

  async function applyElementChangesToRole(changes) {
    if (!selectedRole || !changes || typeof changes !== 'object') return false
    const keys = Object.keys(changes).filter(function (key) { return typeof changes[key] === 'string' && changes[key].trim() })
    if (!keys.length) return false
    if (selectedRole.status === '已锁定') {
      toast('角色已锁定：请先把状态改为「可用」或「草稿」再保存', 'error')
      return false
    }
    setSaving(true)
    try {
      const patch = Object.assign({ note: '应用本次元素修改' }, elementChangeRolePatch(selectedRole, changes))
      const res = await apiPut('/roles/' + encodeURIComponent(selectedRole.id), patch)
      if (res && res.role) await refreshRoleData(res.role)
      toast('已把本次修改写入角色设定并保存新版本', 'success')
      return true
    } catch (e) {
      if (roleMountedRef.current) toast('写入角色设定失败：' + String((e && e.message) || e), 'error')
      return false
    } finally {
      if (roleMountedRef.current) setSaving(false)
    }
  }

  async function runRoleAssist(action, focus, scope) {
    const busyNow = roleAssistBusyRef && typeof roleAssistBusyRef === 'object' && 'current' in roleAssistBusyRef
      ? roleAssistBusyRef.current
      : roleAssistBusy
    if (busyNow) return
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
    const currentDraft = draftRef && draftRef.current ? draftRef.current : draft
    const hasSeed = ['name', 'appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'persona']
      .some(function (key) { return String(currentDraft[key] || '').trim() !== '' })
    if (action === 'refine' && !hasSeed) {
      toast('先写一句角色描述或填写角色名称，AI 再帮你补全', 'info')
      return
    }
    const payload = { action: action, fields: currentDraft, focus: focus || '' }
    if (creating) {
      // AI 识别角色元素每次最多读取 2 张参考图（基准图优先），与服务端 MAX_IMAGES 保持一致。
      const refs = draftRefs.slice()
        .sort(function (a, b) { return Number(!!b.primary) - Number(!!a.primary) })
        .slice(0, 2)
        .map(function (r) { return { dataUrl: r.dataUrl, name: r.name, label: r.label, refRole: r.refRole, primary: !!r.primary } })
      if (action === 'extract' && !refs.length) { toast('先上传至少一张参考图，AI 识别角色元素才能读取图片', 'error'); return }
      if (refs.length) payload.refs = refs
    } else if (selectedRole) {
      payload.roleId = selectedRole.id
      if (action === 'extract' && !(selectedRole.refs && selectedRole.refs.length)) {
        toast('这个角色还没有参考图，先上传或生成一张参考图', 'error')
        return
      }
    }
    const isExtract = action === 'extract'
    // refine 与一致性页触发的 extract 都进入多字段预览；独立识别入口仍直接写非固定字段草稿。
    const previewRequested = !isExtract || scope === 'consistency'
    const previewScope = scope === 'consistency' ? 'consistency' : 'elements'
    const seq = roleAssistSeqRef && typeof roleAssistSeqRef === 'object' && 'current' in roleAssistSeqRef
      ? ++roleAssistSeqRef.current
      : 0
    const contextKey = roleAssistContextRef && typeof roleAssistContextRef === 'object' && 'current' in roleAssistContextRef
      ? String(roleAssistContextRef.current || '')
      : (creating ? 'new' : ((selectedRole && selectedRole.id) || 'none'))
    const controller = previewRequested && typeof AbortController !== 'undefined' ? new AbortController() : null
    if (roleAssistBusyRef && typeof roleAssistBusyRef === 'object' && 'current' in roleAssistBusyRef) roleAssistBusyRef.current = action
    if (previewRequested && roleAssistAbortRef && typeof roleAssistAbortRef === 'object') roleAssistAbortRef.current = controller
    setRoleAssistBusy(action)
    setRoleAssistNote('')
    if (previewRequested) {
      setRoleAssistScope(previewScope)
    } else {
      setRoleAssistScope('')
      if (typeof setRoleAssistUndo === 'function') setRoleAssistUndo(null)
    }
    const baseFields = previewRequested ? roleAssistSnapshotFields(currentDraft) : null
    const roleName = previewRequested
      ? (creating
        ? (String(currentDraft.name || '').trim() || '新建角色')
        : (String((selectedRole && selectedRole.name) || currentDraft.name || '').trim() || '当前角色'))
      : ''
    const previewBase = previewRequested ? {
      requestId: seq,
      contextKey: contextKey,
      roleName: roleName,
      scope: previewScope,
      focus: focus || '',
      action: action,
      baseFields: baseFields,
    } : null
    if (previewRequested && typeof setRoleAssistPreview === 'function') {
      setRoleAssistPreview(Object.assign({}, previewBase, {
        status: 'running',
        fields: [],
        notes: '',
        error: '',
      }))
    }
    try {
      const res = await apiPost('/roles/assist', payload, controller ? { signal: controller.signal } : undefined)
      if (roleAssistSeqRef && seq && roleAssistSeqRef.current !== seq) return
      if (roleAssistContextRef && String(roleAssistContextRef.current || '') !== contextKey) return
      if (roleAssistLockedRef && roleAssistLockedRef.current) return
      if (!roleMountedRef.current) return
      if (previewRequested) {
        const fields = buildRoleAssistPreviewFields(baseFields, res && res.fields)
        const notes = (res && res.notes) || ''
        if (!fields.length) {
          if (typeof setRoleAssistPreview === 'function') {
            setRoleAssistPreview(Object.assign({}, previewBase, {
              status: 'error',
              fields: [],
              notes: notes,
              error: '模型没有返回可应用的字段，请重试',
            }))
          }
          return
        }
        if (typeof setRoleAssistPreview === 'function') {
          setRoleAssistPreview(Object.assign({}, previewBase, {
            status: 'ready',
            fields: fields,
            notes: notes,
            error: '',
          }))
        }
        setRoleAssistNote('')
        return
      }
      const applyDraft = draftRef && draftRef.current ? draftRef.current : currentDraft
      const beforeDraft = Object.assign({}, applyDraft)
      const applied = applyRoleAssistFields(res && res.fields)
      const updatedCount = applied && applied.count ? applied.count : 0
      const skippedFixed = applied && Array.isArray(applied.skippedFixed) ? applied.skippedFixed : []
      if (updatedCount && typeof setRoleAssistUndo === 'function') setRoleAssistUndo(beforeDraft)
      let note = (res && res.notes) || '已根据最多 2 张参考图提取角色元素，请检查后保存'
      if (skippedFixed.length) note += '；固定字段不会覆盖，已跳过：' + skippedFixed.join('、')
      setRoleAssistNote(note)
      setRoleAssistScope(previewScope)
      if (!updatedCount) {
        toast(skippedFixed.length
          ? '固定字段不会被 AI 覆盖，已跳过：' + skippedFixed.join('、')
          : ('AI 没有补充新内容' + (note ? '：' + note : '，请先填写更多关键词再试')), 'info')
      } else {
        toast('AI 识别角色元素完成：已更新草稿' + (skippedFixed.length ? '（固定字段未覆盖：' + skippedFixed.join('、') + '）' : '') + '，点「保存角色设定」后才会写入角色', 'success')
      }
    } catch (e) {
      if (roleAssistSeqRef && seq && roleAssistSeqRef.current !== seq) return
      if (roleAssistContextRef && String(roleAssistContextRef.current || '') !== contextKey) return
      if (roleAssistLockedRef && roleAssistLockedRef.current) return
      if (previewRequested) {
        if (!roleMountedRef.current) return
        if (typeof setRoleAssistPreview === 'function') {
          setRoleAssistPreview(Object.assign({}, previewBase, {
            status: 'error',
            fields: [],
            notes: '',
            error: isAbortError(e) ? '生成已取消，请重试' : ('角色 AI 助手失败：' + String((e && e.message) || e)),
          }))
        }
        return
      }
      if (roleMountedRef.current) toast('角色 AI 助手失败：' + String((e && e.message) || e), 'error')
    } finally {
      if (previewRequested && roleAssistAbortRef && roleAssistAbortRef.current === controller) roleAssistAbortRef.current = null
      if (!roleAssistSeqRef || !seq || roleAssistSeqRef.current === seq) {
        if (roleAssistBusyRef && typeof roleAssistBusyRef === 'object' && 'current' in roleAssistBusyRef) roleAssistBusyRef.current = ''
        if (roleMountedRef.current) setRoleAssistBusy('')
      }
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
    if (!creating && selectedRole && selectedRole.id === role.id) return
    if (roleDirty && selectedRole && typeof window !== 'undefined') {
      if (!window.confirm('当前角色有未保存的修改，切换后这些修改会丢失。继续切换吗？')) return
    }
    setCreating(false)
    setSelectedId(role.id)
    setNote('')
    setRolePromptExtra('')
    setRoleAssistNote('')
    setRoleAssistScope('')
    setRolePreview(null)
    setDeleteArmed(false)
    setRoleMode(role.refs && role.refs.length ? 'ref' : (Array.isArray(role.refs) && role.refs.length === 0 ? 'prompt' : ''))
    setPromptStep(0)
    setElementEdits(emptyRoleElementEdits())
    setFieldAssistBusy('')
    setElementsOpen(false)
    setGenKind('')
    setCreateNameError(false)
    setRoleModule('dossier')
    if (Array.isArray(role.refs) && Array.isArray(role.versions)) {
      setSelectedRole(role)
      setDraft(roleToDraft(role))
    } else if (!(selectedRole && selectedRole.id === role.id)) {
      setSelectedRole(null)
      setDraft(emptyRoleDraft())
    }
  }

  function startCreate(mode) {
    if (typeof window !== 'undefined' && ((roleDirty && selectedRole) || (creating && createDirty))) {
      const message = creating && createDirty
        ? '当前新建角色还有未保存内容，重新开始会丢弃这些内容。继续吗？'
        : '当前角色有未保存的修改，新建角色会丢失这些修改。继续吗？'
      if (!window.confirm(message)) return
    }
    setCreating(true)
    setSelectedId('')
    setSelectedRole(null)
    setDraft(emptyRoleDraft())
    setNote('')
    setRolePromptExtra('')
    setRoleAssistNote('')
    setRoleAssistScope('')
    setRolePreview(null)
    setDeleteArmed(false)
    setDraftRefs([])
    setCreateGen('portrait')
    setCreateGenTouched(false)
    setRoleMode(mode === 'ref' ? 'ref' : 'prompt')
    setPromptStep(0)
    setElementEdits(emptyRoleElementEdits())
    setFieldAssistBusy('')
    setElementsOpen(false)
    setGenKind('')
    setCreateNameError(false)
    setRoleModule('dossier')
  }

  function draftCreateKind() {
    return createGen || 'portrait'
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
      setRoleMode('')
      setElementEdits(emptyRoleElementEdits())
      setElementsOpen(false)
      setGenKind('')
      setCreateNameError(false)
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
    return roleKindLabel(kind) + '已生成并加入角色资产'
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
      if (kind !== 'consistency') {
        setElementEdits(emptyRoleElementEdits())
        setRolePromptExtra('')
      }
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
      if (kind !== 'consistency') {
        setElementEdits(emptyRoleElementEdits())
        setRolePromptExtra('')
      }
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
    if (!String(draft.name || '').trim()) {
      setCreateNameError(true)
      toast('先填写角色名称', 'error')
      return
    }
    setCreateNameError(false)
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

  async function setRoleStatus(status) {
    if (!selectedRole || saving || actionBusy) return false
    if (ROLE_STATUSES.indexOf(status) < 0 || selectedRole.status === status) return false
    if (status === '归档' && typeof window !== 'undefined') {
      if (!window.confirm('归档角色？归档后角色会停用，改回草稿或可用后可继续使用。')) return false
    }
    if (status === '已锁定' && roleDirty && typeof window !== 'undefined') {
      if (!window.confirm('当前有未保存的角色设定修改。锁定只保存角色状态，未保存的修改会被丢弃。继续锁定吗？')) return false
    }
    setSaving(true)
    try {
      const res = await apiPut('/roles/' + encodeURIComponent(selectedRole.id), { status: status, note: '角色状态改为「' + status + '」' })
      const role = res && res.role
      if (!role) throw new Error('接口没有返回角色数据')
      if (roleMountedRef.current) {
        setSelectedRole(role)
        if (status === '已锁定') {
          setDraft(roleToDraft(role))
          setNote('')
        } else {
          setDraft(function (prev) { return Object.assign({}, prev, { status: role.status }) })
        }
        applyRoleToList(role)
      }
      toast(status === '已锁定' ? '角色已锁定；需要修改时在顶部状态菜单解锁' : '角色状态已改为「' + status + '」', 'success')
      return true
    } catch (e) {
      if (roleMountedRef.current) toast('修改角色状态失败：' + String((e && e.message) || e), 'error')
      return false
    } finally {
      if (roleMountedRef.current) setSaving(false)
    }
  }

  async function requestRoleGeneration(kind, targetRoleId, promptExtra, options) {
    const opts = options || {}
    const roleId = targetRoleId || (selectedRole && selectedRole.id)
    if (!roleId || actionBusy) return
    const changes = opts.elementChanges && typeof opts.elementChanges === 'object' ? opts.elementChanges : {}
    try {
      const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate/preview', {
        kind: kind,
        promptExtra: promptExtra || '',
        elementChanges: changes,
        presetId: modelPresetId || undefined,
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
            kind: kind,
            promptExtra: promptExtra || '',
            elementChanges: changes,
            confirmToken: token,
            sessionId: resolveActiveSessionId(),
            budgetOverride: !!(opts && opts.budgetOverride),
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
  return { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, runRoleAssist, runFieldAssist, applyElementChangesToRole, setRoleStatus, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration }
}
