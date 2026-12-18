// 角色库工作区。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { CONSISTENCY_PROBLEM_TAGS, ROLE_LOCK_FIELDS, ROLE_STATUSES, emptyRoleDraft, normalizeLocksClient, roleBaselineSourceLabel, roleKindLabel, rolePrimaryRefOf, roleSummaryOf, roleToDraft } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey, sleepMs, syncWorkbenchContext } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiDelete, apiGet, apiPatch, apiPost, apiPut, cx, isAbortError, prepareReferenceDataUrl, readStoredJob, taskStore, writeStoredJob } from '../shared/api.js'
import { ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { baselineDefaultsForPrompt, formatTime } from '../shared/format.js'
import { historyImagePath, roleRefPath } from '../shared/paths.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon, Img, SearchInput, useDialogA11y, useGenerateConfirm } from '../shared/ui.js'

function RoleWorkspace(props) {
  const onRoleMutation = props.onRoleMutation
  const initialRoles = Array.isArray(props.roles) ? props.roles : []
  const onUseRole = props.onUseRole
  const onOpenImage = props.onOpenImage
  const toast = props.toast
  const providerLabel = props.providerLabel || '生图模型'
  const rolePrompts = props.rolePrompts || null
  const assistInfo = props.roleAssist || { available: false, model: '', visionAvailable: false, visionReason: '' }
  const outfitEntries = (props.library && props.library.entries && props.library.entries.outfits) || []
  const [roles, setRoles] = useState(initialRoles)
  const [roleTotal, setRoleTotal] = useState(props.rolesTotal !== undefined ? props.rolesTotal : initialRoles.length)
  const [roleListBusy, setRoleListBusy] = useState(false)
  const [roleMoreBusy, setRoleMoreBusy] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [selectedRole, setSelectedRole] = useState(null)
  const [detailBusy, setDetailBusy] = useState(false)
  const [compare, setCompare] = useState(null)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState(emptyRoleDraft)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [refBusy, setRefBusy] = useState(false)
  const [uploadRefRole, setUploadRefRole] = useState('参考图')
  const [draftRefs, setDraftRefs] = useState([])
  const [createRefBusy, setCreateRefBusy] = useState(false)
  const [createGen, setCreateGen] = useState('portrait')
  const [createGenTouched, setCreateGenTouched] = useState(false)
  const [actionBusy, setActionBusy] = useState('')
  const [roleJob, setRoleJob] = useState(null)
  const [rolePromptExtra, setRolePromptExtra] = useState('')
  const rolePollTokenRef = useRef(0)
  const roleMountedRef = useRef(true)
  const detailReqRef = useRef(0)
  const roleListSeqRef = useRef(0)
  const roleListAbortRef = useRef(null)
  const roleFilterReadyRef = useRef(false)
  const [consistencyScore, setConsistencyScore] = useState('')
  const [consistencyNote, setConsistencyNote] = useState('')
  const [consistencyScenes, setConsistencyScenes] = useState(function () {
    return rolePrompts && Array.isArray(rolePrompts.consistency) ? rolePrompts.consistency.join('\n') : ''
  })
  const [consistencyDrafts, setConsistencyDrafts] = useState({})
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [trashOpen, setTrashOpen] = useState(false)
  const [trashItems, setTrashItems] = useState([])
  const [trashLoading, setTrashLoading] = useState(false)
  const [trashBusy, setTrashBusy] = useState('')
  const [roleAssistBusy, setRoleAssistBusy] = useState('')
  const [roleAssistNote, setRoleAssistNote] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [rolePreview, setRolePreview] = useState(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const refFileRef = useRef(null)
  const draftRefFileRef = useRef(null)
  const compareDialogRef = useRef(null)
  const trashDialogRef = useRef(null)
  const genConfirm = useGenerateConfirm()
  useDialogA11y(!!compare, function () { setCompare(null) }, compareDialogRef)
  useDialogA11y(trashOpen, function () { setTrashOpen(false) }, trashDialogRef)
  useEffect(function () {
    const timer = setTimeout(function () {
      if (creating) {
        syncWorkbenchContext({
          workspace: 'role',
          selectedRole: String(draft.name || '').trim() ? {
            id: '', name: draft.name, status: draft.status, appearance: draft.appearance,
            face: draft.face, hair: draft.hair, persona: draft.persona, tags: draft.tags, refsCount: draftRefs.length,
          } : null,
        })
        return
      }
      if (selectedRole) {
        syncWorkbenchContext({
          workspace: 'role',
          selectedRole: {
            id: selectedRole.id, name: selectedRole.name, status: selectedRole.status,
            appearance: selectedRole.appearance, face: selectedRole.face, hair: selectedRole.hair,
            persona: selectedRole.persona, tags: selectedRole.tags, refsCount: Array.isArray(selectedRole.refs) ? selectedRole.refs.length : 0,
          },
        })
        return
      }
      syncWorkbenchContext({ workspace: 'role', selectedRole: null })
    }, 350)
    return function () { clearTimeout(timer) }
  }, [creating, selectedRole, draft.name, draft.status, draft.appearance, draft.face, draft.hair, draft.persona, draft.tags, draftRefs.length])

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

  const visibleRoles = roles

  useEffect(function () {
    roleMountedRef.current = true
    if (!initialRoles.length) loadRoleList({})
    const saved = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()))
    if (saved && saved.roleId) {
      setSelectedId(saved.roleId)
      resumeRoleJob(saved)
    }
    return function () {
      roleMountedRef.current = false
      rolePollTokenRef.current++
      roleListSeqRef.current++
      if (roleListAbortRef.current) {
        try { roleListAbortRef.current.abort() } catch (e) { /* ignore */ }
      }
    }
  }, [])

  useEffect(function () {
    if (!roleFilterReadyRef.current) { roleFilterReadyRef.current = true; return undefined }
    const timer = setTimeout(function () { loadRoleList({}) }, 250)
    return function () { clearTimeout(timer) }
  }, [search, filter])

  useEffect(function () {
    if (!selectedRole) { setConsistencyScore(''); setConsistencyNote(''); return }
    const c = selectedRole.consistency || {}
    setConsistencyScore(c.score ? String(c.score) : '')
    setConsistencyNote(c.note || '')
  }, [selectedRole && selectedRole.id, selectedRole && selectedRole.consistency && selectedRole.consistency.updatedAt])

  useEffect(function () {
    if (creating) return
    if (roles.length === 0) {
      if (selectedId) {
        setSelectedId('')
        setSelectedRole(null)
        setDraft(emptyRoleDraft())
        setNote('')
      }
      return
    }
    if (!selectedId || !roles.some(function (r) { return r.id === selectedId })) {
      const first = roles[0]
      setSelectedId(first.id)
      setSelectedRole(null)
      setNote('')
    }
  }, [roles, selectedId, creating])

  useEffect(function () {
    if (creating || !selectedId) return undefined
    if (selectedRole && selectedRole.id === selectedId && Array.isArray(selectedRole.refs)) return undefined
    let alive = true
    const token = ++detailReqRef.current
    setDetailBusy(true)
    apiGet('/roles/' + encodeURIComponent(selectedId)).then(function (res) {
      if (!alive || token !== detailReqRef.current) return
      const role = res && res.role
      if (!role) return
      setSelectedRole(role)
      setDraft(roleToDraft(role))
      setNote('')
    }).catch(function (e) {
      if (alive) toast('读取角色详情失败：' + String((e && e.message) || e), 'error')
    }).finally(function () {
      if (alive && token === detailReqRef.current) setDetailBusy(false)
    })
    return function () { alive = false }
  }, [selectedId, creating])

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

  useEffect(function () {
    if (!previewOpen) return undefined
    const timer = setTimeout(function () { loadRolePreview() }, 350)
    return function () { clearTimeout(timer) }
  }, [previewOpen, draft.name, draft.appearance, draft.face, draft.hair, draft.eyes, draft.body, draft.signature, draft.defaultOutfit, draft.defaultOutfitId, JSON.stringify(draft.locks)])

  function selectRole(role) {
    if (!role) return
    setCreating(false)
    setSelectedId(role.id)
    setNote('')
    setRolePromptExtra('')
    setRoleAssistNote('')
    setRolePreview(null)
    setDeleteArmed(false)
    if (Array.isArray(role.refs)) {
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

  async function requestRoleGeneration(kind, targetRoleId, promptExtra, options) {
    const opts = options || {}
    const roleId = targetRoleId || (selectedRole && selectedRole.id)
    if (!roleId || actionBusy) return
    try {
      const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate/preview', {
        kind: kind,
        promptExtra: promptExtra || '',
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
        confirmToken: previewRes.confirmToken,
        confirmLabel: '确认生成' + label,
        note: '确认后会调用 ' + providerLabel + ' 生成 1 张图片并可能产生费用。',
        onCancel: opts.onCancel,
        onConfirm: async function (token) {
          const started = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate', {
            kind: kind, promptExtra: promptExtra || '', confirmToken: token, sessionId: resolveActiveSessionId(),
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

  function generatePortrait() { return requestRoleGeneration('portrait', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '头像已生成并加入参考图' }) }
  function generateFullBody() { return requestRoleGeneration('fullBody', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '全身图已生成并加入参考图' }) }
  function generateThreeView() { return requestRoleGeneration('threeView', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '转面板已生成并加入参考图' }) }
  function generateExpression() { return requestRoleGeneration('expression', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '表情已生成并加入参考图' }) }

  function parseConsistencyScenes() {
    return String(consistencyScenes || '').split(/\r?\n/).map(function (x) { return x.trim() }).filter(Boolean).slice(0, 3)
  }

  function consistencyAdviceFor(problems) {
    const set = new Set(Array.isArray(problems) ? problems : [])
    const out = []
    if (set.has('脸型漂移') || set.has('五官变化')) out.push('补充「脸型 / 五官」锚点并勾选锁定，优先用头像作为主参考图')
    if (set.has('发型变化')) out.push('补充「发型 / 发色」锚点（长度、刘海、发色、发饰）并勾选锁定')
    if (set.has('服装变化')) out.push('补充默认服饰或关联服饰素材，并保留全身图作为服装参考；换装模式会忽略默认服饰')
    if (set.has('体型变化')) out.push('补充「体型」锚点并勾选锁定，保留全身参考图')
    if (set.has('配饰变化')) out.push('将关键配饰写入「标志特征」并勾选锁定，避免模型自行增删')
    if (set.has('场景串扰')) out.push('减少转面板 / 表情图互相参考，只使用头像 / 全身图 / 上传图')
    if (set.has('其他')) out.push('修改该场景描述后点击「重跑本场景」验证')
    return out
  }

  function consistencyDraftOf(result, index) {
    const key = (result && result.historyId) || ('idx-' + index)
    const draft = consistencyDrafts[key] || {}
    return {
      key: key,
      score: draft.score !== undefined ? draft.score : (result && result.score !== null && result.score !== undefined ? String(result.score) : ''),
      problems: draft.problems !== undefined ? draft.problems : (result && Array.isArray(result.problems) ? result.problems : []),
      note: draft.note !== undefined ? draft.note : ((result && result.note) || ''),
    }
  }

  function updateConsistencyDraft(key, patch) {
    setConsistencyDrafts(function (prev) {
      return Object.assign({}, prev, { [key]: Object.assign({}, prev[key] || {}, patch) })
    })
  }

  async function saveConsistencyResult(index, key, patch) {
    if (!selectedRole) return
    const roleId = selectedRole.id
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency/result', Object.assign({ index: index }, patch))
      if (res && res.role) await refreshRoleData(res.role)
      setConsistencyDrafts(function (prev) {
        if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
        const next = Object.assign({}, prev)
        delete next[key]
        return next
      })
    } catch (e) {
      toast('保存测试评分失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function requestConsistencyRun(scenes, merge) {
    if (!selectedRole || actionBusy) return
    if (selectedRole.refs.length === 0) { toast('先添加至少一张参考图', 'error'); return }
    const roleId = selectedRole.id
    const body = { merge: !!merge }
    if (Array.isArray(scenes) && scenes.length) body.prompts = scenes
    try {
      const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency/preview', body)
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      const preview = previewRes.preview || {}
      const testCount = preview.count || 2
      const versionLabel = preview.roleVersion ? ' · 版本 ' + preview.roleVersion : ''
      genConfirm.open({
        title: merge ? '确认重新生成测试场景' : '确认一致性测试',
        subtitle: '角色「' + (preview.roleName || selectedRole.name || '') + '」' + versionLabel + ' · 将' + (merge ? '重新生成 ' : '生成 ') + testCount + ' 张测试图',
        preview: preview,
        confirmToken: previewRes.confirmToken,
        confirmLabel: merge ? '确认重新生成' : ('确认生成 ' + testCount + ' 张'),
        note: '确认后会调用 ' + providerLabel + ' 生成测试图并可能产生费用。',
        onConfirm: async function (token) {
          const started = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency', { confirmToken: token, sessionId: resolveActiveSessionId() })
          if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
          writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind: 'consistency', roleId: roleId, savedAt: Date.now() })
          setActionBusy('consistency')
          runRoleJobFlow(started.jobId, 'consistency', roleId, merge ? '测试场景已重新生成，请检查并评分' : '一致性测试图已生成，请检查并评分')
          return started
        },
      })
    } catch (e) {
      toast('准备一致性测试失败：' + String((e && e.message) || e), 'error')
    }
  }

  function runConsistency() { return requestConsistencyRun(parseConsistencyScenes(), false) }

  function rerunConsistencyScene(scene) {
    const prompts = [String(scene || '').trim()].filter(Boolean)
    if (!prompts.length) return
    return requestConsistencyRun(prompts, true)
  }

  function rerunFailedOrLow() {
    const c = selectedRole && selectedRole.consistency
    const prompts = []
    for (const r of (c && Array.isArray(c.results) ? c.results : [])) {
      const score = r && r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score)) ? Number(r.score) : null
      if (!r || !r.prompt) continue
      if (r.status !== 'done' || !r.historyId || (score !== null && score < 60)) {
        if (!prompts.includes(r.prompt)) prompts.push(r.prompt)
      }
    }
    if (!prompts.length) { toast('没有失败或低于 60 分的场景', 'info'); return }
    return requestConsistencyRun(prompts.slice(0, 3), true)
  }

  async function saveConsistency(status) {
    if (!selectedRole || actionBusy) return
    const scoreNum = Math.max(0, Math.min(100, Number(consistencyScore) || 0))
    setActionBusy('score')
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/consistency/score', {
        status: status,
        score: scoreNum,
        note: String(consistencyNote || '').trim(),
      })
      await refreshRoleData(res.role)
      toast(status === 'passed' ? '已标记一致性通过' : '已标记一致性未通过', 'success')
    } catch (e) {
      toast('保存评分失败：' + String((e && e.message) || e), 'error')
    } finally { setActionBusy('') }
  }

  async function rollback(version) {
    if (!selectedRole) return
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/rollback', { version: version })
      await refreshRoleData(res.role)
      setNote('')
      toast('已回滚到 ' + version + '（会生成一个新版本快照）', 'success')
    } catch (e) { toast('回滚失败：' + String((e && e.message) || e), 'error') }
  }

  const primaryRef = rolePrimaryRefOf(selectedRole)
  const baselineInfo = selectedRole && selectedRole.baseline && primaryRef && selectedRole.baseline.refId === primaryRef.id
    ? selectedRole.baseline
    : null
  const baselineSourceText = baselineInfo ? roleBaselineSourceLabel(baselineInfo.source) : ''
  const latestVersion = selectedRole && selectedRole.versions && selectedRole.versions.length
    ? selectedRole.versions[selectedRole.versions.length - 1].version
    : ''

  const roleAssetPrompts = ['portrait', 'fullBody', 'expression', 'threeView']
    .map(function (kind) { return rolePrompts && rolePrompts.assets ? rolePrompts.assets[kind] : null })
    .filter(Boolean)
  const consistencyPrompts = rolePrompts && Array.isArray(rolePrompts.consistency) ? rolePrompts.consistency : []

  function promptExtraField() {
    return h('label', { key: 'prompt-extra', className: 'iwb-field' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '补充要求（可选）'),
      h('textarea', {
        key: 'ta', className: 'iwb-textarea iwb-role-extra-textarea', rows: 2,
        value: rolePromptExtra,
        placeholder: '例如：背景偏暖白，外套改短款，不要改变发型',
        onChange: function (e) { setRolePromptExtra(e.target.value) },
      }),
      h('span', { key: 'h', className: 'iwb-foot-hint' }, '会追加到本次角色生成提示词末尾；留空则只用默认提示词。'),
    ])
  }

  function roleAssistBar(opts) {
    const options = opts || {}
    const info = assistInfo
    const busy = !!roleAssistBusy
    const locked = !creating && selectedRole && selectedRole.status === '已锁定'
    const hasRefs = !!options.hasRefs
    const extractTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
      : !info.available ? 'DSH 当前没有可用的对话模型'
      : !info.visionAvailable ? (info.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型')
      : !hasRefs ? (creating ? '先上传一张参考图，AI 才能识别' : '这个角色还没有参考图，先上传或生成一张参考图')
      : '用 ' + (info.model || 'DSH 对话模型') + ' 从参考图提取外观描述与视觉锚点'
    const refineTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
      : !info.available ? 'DSH 当前没有可用的对话模型'
      : '用 ' + (info.model || 'DSH 对话模型') + ' 整理外观描述、补全视觉锚点'
    const hint = roleAssistNote || (info.available
      ? (info.visionAvailable ? 'AI 会结合当前资料补全，识别参考图需要模型支持图片输入。' : (info.visionReason || '当前模型不支持图片识别，可使用 AI 帮写 / 润色。'))
      : 'DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型。')
    return h('div', { key: 'role-assist', className: 'iwb-role-assist' }, [
      h('div', { key: 'acts', className: 'iwb-role-assist-actions' }, [
        h('button', {
          key: 'extract', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
          disabled: busy || locked || !info.available || !info.visionAvailable || !hasRefs,
          title: extractTitle,
          onClick: function () { runRoleAssist('extract') },
        }, roleAssistBusy === 'extract' ? '识别参考图中…' : 'AI 识别参考图'),
        h('button', {
          key: 'refine', type: 'button', className: 'iwb-btn tiny',
          disabled: busy || locked || !info.available,
          title: refineTitle,
          onClick: function () { runRoleAssist('refine') },
        }, roleAssistBusy === 'refine' ? '整理中…' : 'AI 帮写 / 润色'),
      ]),
      h('div', { key: 'hint', className: cx('iwb-role-assist-hint', roleAssistNote && 'ok') }, hint),
    ])
  }

  function roleDetailsNode() {
    const locks = normalizeLocksClient(draft.locks)
    return h('div', { key: 'role-details', className: 'iwb-role-details-body' }, [
      h(Field, { key: 'locks', label: '必须保持的特征', hint: '勾选后会作为必须保持的视觉锚点；取消可让该特征随场景变化' },
        h('div', { key: 'chips', className: 'iwb-role-lock-grid' }, ROLE_LOCK_FIELDS.map(function (f) {
          const on = locks.indexOf(f[0]) >= 0
          return h('button', {
            key: f[0], type: 'button',
            className: cx('iwb-role-lock-chip', on && 'on'),
            'aria-pressed': on,
            onClick: function () { toggleRoleLock(f[0]) },
          }, [
            on ? h(Icon, { key: 'i', name: 'check', size: 11 }) : null,
            h('span', { key: 't' }, f[1]),
          ])
        }))),
      h('div', { key: 'anchors', className: 'iwb-role-anchor-grid' }, ROLE_LOCK_FIELDS.filter(function (f) { return f[0] !== 'outfit' }).map(function (f) {
        const key = f[0]
        return h(Field, { key: key, label: f[1] },
          h('input', {
            type: 'text', className: 'iwb-input', value: draft[key] || '',
            placeholder: f[2],
            onChange: function (e) { updateDraft(key, e.target.value) },
          }))
      })),
      h(Field, { key: 'outfitLink', label: '默认服饰（可选）', hint: '关联本地素材库服饰；换装 / 局部修改模式会忽略默认服饰，不会和目标服装冲突' }, [
        h('select', {
          key: 'sel', className: 'iwb-input', value: draft.defaultOutfitId || '',
          onChange: function (e) {
            const id = e.target.value
            const linked = outfitEntries.find(function (x) { return x.id === id })
            updateDraft('defaultOutfitId', id)
            if (linked) updateDraft('defaultOutfit', linked.name)
          },
        }, [
          h('option', { key: '', value: '' }, '不关联素材库服饰'),
        ].concat(outfitEntries.map(function (o) { return h('option', { key: o.id, value: o.id }, o.name) })).concat(
          draft.defaultOutfitId && !outfitEntries.some(function (o) { return o.id === draft.defaultOutfitId })
            ? [h('option', { key: 'missing', value: draft.defaultOutfitId }, '已失效素材：' + draft.defaultOutfitId)]
            : []
        )),
        h('input', {
          key: 'txt', type: 'text', className: 'iwb-input', style: { marginTop: '6px' },
          value: draft.defaultOutfit, placeholder: '或填写默认服饰文本，例如：白色衬衫配深色背带裙',
          onChange: function (e) { updateDraft('defaultOutfit', e.target.value) },
        }),
      ]),
      h(Field, { key: 'persona', label: '人设（仅对话 / 灵感问答）', hint: '不会发给生图模型，用于对话创作、语气和故事背景' },
        h('textarea', {
          className: 'iwb-textarea', rows: 3, value: draft.persona || '',
          placeholder: '例如：外冷内热的赏金猎人，说话简短，习惯用行动表达关心',
          onChange: function (e) { updateDraft('persona', e.target.value) },
        })),
    ])
  }

  function roleManageNode() {
    const hasLegacy = ['fixed', 'negative', 'hairVariants', 'situational']
      .some(function (k) { return String(draft[k] || '').trim() !== '' })
    const nodes = [
      h('div', { key: 'row1', className: 'iwb-config-grid' }, [
        h(Field, { key: 'status', label: '状态', hint: '锁定后禁止编辑和生成；需要先改回可用或草稿再保存' },
          h('select', { className: 'iwb-input', value: draft.status, onChange: function (e) { updateDraft('status', e.target.value) } },
            ROLE_STATUSES.map(function (s) { return h('option', { key: s, value: s }, s) }))),
        h(Field, { key: 'tags', label: '标签' },
          h('input', { type: 'text', className: 'iwb-input', value: draft.tags, placeholder: '蓝发, 少女', onChange: function (e) { updateDraft('tags', e.target.value) } })),
      ]),
      h(Field, { key: 'aliases', label: '别名' },
        h('input', { type: 'text', className: 'iwb-input', value: draft.aliases, placeholder: '用逗号分隔', onChange: function (e) { updateDraft('aliases', e.target.value) } })),
      h(Field, { key: 'note', label: '版本说明（可选）', hint: '会记录在版本快照里' },
        h('input', { type: 'text', className: 'iwb-input', value: note, placeholder: '例如：补充脸部锚点与默认服饰', onChange: function (e) { setNote(e.target.value) } })),
    ]
    if (hasLegacy) {
      nodes.push(h('div', { key: 'legacy', className: 'iwb-role-legacy' }, [
        h('span', { key: 't' }, '检测到旧版固定特征 / 负面约束 / 发型变体 / 情境穿搭字段。它们仍保留兼容，但新界面不再编辑；可清除旧字段。'),
        h('button', {
          key: 'clear', type: 'button', className: 'iwb-btn tiny',
          onClick: function () { setDraft(function (prev) { return Object.assign({}, prev, { fixed: '', negative: '', hairVariants: '', situational: '' }) }) },
        }, '清除旧版字段'),
      ]))
    }
    return h('div', { key: 'role-manage', className: 'iwb-role-details-body' }, nodes)
  }

  function rolePreviewNode() {
    const preview = rolePreview
    return h('details', {
      key: 'role-preview', className: 'iwb-role-advanced',
      onToggle: function (e) { setPreviewOpen(!!e.currentTarget.open) },
    }, [
      h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '实际角色提示词预览'),
      h('div', { key: 'body', className: 'iwb-role-advanced-body iwb-role-preview-body' }, [
        previewBusy
          ? h('div', { key: 'loading', className: 'iwb-foot-hint' }, '生成预览中…')
          : preview && preview.error
            ? h('div', { key: 'err', className: 'iwb-live-err' }, '预览失败：' + preview.error)
            : preview
              ? h(React.Fragment, { key: 'preview' }, [
                h('div', { key: 'meta', className: 'iwb-role-preview-meta' }, [
                  h('span', { key: 't' }, '角色固定设定'),
                  h('span', { key: 'n', className: cx('iwb-pill', preview.clipped && 'lock') }, preview.identityLength + ' / ' + preview.maxChars + ' 字'),
                ]),
                h('pre', { key: 'p', className: 'iwb-role-preview-text' }, preview.identity || '（暂无角色设定内容）'),
                preview.description ? h('div', { key: 'd', className: 'iwb-foot-hint' }, '角色出演参考说明：' + preview.description) : null,
                preview.warnings && preview.warnings.length ? h('div', { key: 'w', className: 'iwb-role-preview-warn' }, preview.warnings.map(function (w, i) {
                  return h('div', { key: i }, '· ' + w)
                })) : null,
              ])
              : h('div', { key: 'idle', className: 'iwb-foot-hint' }, '展开后根据当前表单自动生成。'),
      ]),
    ])
  }

  const consistencyNode = !creating && selectedRole ? (function () {
    const c = selectedRole.consistency || { status: 'pending', score: 0, note: '', version: '', results: [] }
    const statusLabel = c.status === 'passed' ? '通过' : c.status === 'failed' ? '未通过' : (c.results && c.results.length ? '待评分' : '未测试')
    const scenes = parseConsistencyScenes()
    const sceneCount = scenes.length || consistencyPrompts.length || 2
    const resultWithImage = c.results && c.results.length ? c.results.filter(function (r) { return r && r.historyId }) : []
    const adoptedConsistency = !!(selectedRole.baseline && selectedRole.baseline.source === 'consistency' && resultWithImage.some(function (r) { return r.historyId === selectedRole.baseline.historyId }))
    const baselineSuggestion = c.status === 'passed' && resultWithImage.length && !adoptedConsistency
      ? h('div', { key: 'baseline-suggest', className: 'iwb-baseline-suggest' }, [
        h('span', { key: 't' }, '一致性测试已通过，建议把通过测试的角色图采纳为新的角色基准'),
        h('button', {
          key: 'b', type: 'button', className: 'iwb-btn tiny primary',
          disabled: !!actionBusy || selectedRole.status === '已锁定',
          onClick: function () { adoptBestConsistencyBaseline(c) },
        }, '采纳最佳结果为基准'),
      ]) : null
    return h('div', { key: 'tools', className: 'iwb-role-section' }, [
      h('div', { key: 'h', className: 'iwb-section-head' }, [
        h('span', { key: 't', className: 'iwb-section-title' }, '一致性测试'),
        c.version ? h('span', { key: 'v', className: 'iwb-section-sub' }, '测试版本 ' + c.version) : null,
      ]),
      h('div', { key: 'line', className: 'iwb-row', style: { flexWrap: 'wrap' } }, [
        h('button', {
          key: 'ct', type: 'button', className: 'iwb-btn small',
          disabled: !!actionBusy || selectedRole.status === '已锁定' || selectedRole.refs.length === 0,
          title: '按下方场景生成测试图，用于人工检查角色一致性（会调用 ' + providerLabel + ' 计费）',
          onClick: runConsistency,
        }, actionBusy === 'consistency' ? '一致性测试生成中…' : ('生成 ' + sceneCount + ' 张测试图')),
        c.results && c.results.length ? h('button', {
          key: 'rerun-low', type: 'button', className: 'iwb-btn small',
          disabled: !!actionBusy || selectedRole.status === '已锁定',
          title: '重新生成失败或得分低于 60 的测试场景',
          onClick: rerunFailedOrLow,
        }, '重跑失败/低分') : null,
        actionBusy === 'consistency' && roleJob && roleJob.id
          ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: cancelRoleJob }, '取消')
          : null,
        roleJob && roleJob.kind === 'consistency'
          ? h('span', { key: 'stage', className: 'iwb-foot-hint' }, roleJob.stage || '生成中…')
          : null,
        h('span', { key: 's', className: cx('iwb-pill', c.status === 'passed' && 'ok', c.status === 'failed' && 'lock') }, statusLabel),
        c.score ? h('span', { key: 'sc', className: 'iwb-foot-hint' }, '平均分 ' + c.score) : null,
        h('span', { key: 'n', className: 'iwb-foot-hint' }, c.note || '尚未运行一致性测试'),
      ]),
      baselineSuggestion,
      h('details', { key: 'consistency-scenes', className: 'iwb-role-prompt-view' }, [
        h('summary', { key: 's' }, '自定义测试场景（每行一个，最多 3 个）'),
        h('div', { key: 'b', className: 'iwb-role-prompt-list' }, [
          h('textarea', {
            key: 'ta', className: 'iwb-textarea', rows: 3, value: consistencyScenes,
            placeholder: '每行一个测试场景；留空使用默认场景',
            onChange: function (e) { setConsistencyScenes(e.target.value) },
          }),
          h('div', { key: 'note', className: 'iwb-foot-hint' }, '会为每个场景生成一张测试图，并自动附加角色固定设定与一致性约束；留空使用默认场景。'),
        ]),
      ]),
      c.results && c.results.length ? h('div', { key: 'res', className: 'iwb-consistency-grid' }, c.results.map(function (r, i) {
        const d = consistencyDraftOf(r, i)
        const p = r.historyId ? historyImagePath(r.historyId, 0) : ''
        const advice = consistencyAdviceFor(d.problems)
        return h('div', { key: d.key, className: cx('iwb-consistency-card', !p && 'fail') }, [
          p
            ? h(Img, { key: 'im', path: p, alt: r.prompt || '', onClick: function () { onOpenImage(p, r.prompt || '') } })
            : h('div', { key: 'fail', className: 'iwb-live-err' }, r.error || '生成失败'),
          h('div', { key: 'body', className: 'iwb-consistency-body' }, [
            h('div', { key: 'p', className: 'iwb-consistency-prompt', title: r.prompt || '' }, r.prompt || '（未记录场景）'),
            h('div', { key: 'score', className: 'iwb-consistency-score' }, [
              h('input', {
                key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input small', placeholder: '得分 0-100',
                value: d.score,
                onChange: function (e) { updateConsistencyDraft(d.key, { score: e.target.value }) },
                onBlur: function (e) {
                  const raw = String(e.target.value || '').trim()
                  const val = raw === '' ? null : Number(raw)
                  if (val !== null && (!Number.isFinite(val) || val < 0 || val > 100)) { toast('分数需为 0-100', 'error'); return }
                  saveConsistencyResult(i, d.key, { score: val })
                },
              }),
              h('span', { key: 'h', className: 'iwb-foot-hint' }, '问题标签'),
            ]),
            h('div', { key: 'tags', className: 'iwb-consistency-tags' }, CONSISTENCY_PROBLEM_TAGS.map(function (tag) {
              const active = d.problems.indexOf(tag) >= 0
              return h('button', {
                key: tag, type: 'button', className: cx('iwb-consistency-tag', active && 'active'),
                'aria-pressed': active,
                onClick: function () {
                  const next = active ? d.problems.filter(function (x) { return x !== tag }) : d.problems.concat([tag])
                  updateConsistencyDraft(d.key, { problems: next })
                  saveConsistencyResult(i, d.key, { problems: next })
                },
              }, tag)
            })),
            h('input', {
              key: 'note', type: 'text', className: 'iwb-input small', placeholder: '本场景备注（可选）',
              value: d.note,
              onChange: function (e) { updateConsistencyDraft(d.key, { note: e.target.value }) },
              onBlur: function (e) { saveConsistencyResult(i, d.key, { note: String(e.target.value || '') }) },
            }),
            (advice.length || assistInfo.available) ? h('div', { key: 'adv', className: 'iwb-consistency-advice' }, [
              advice.map(function (x, j) {
                return h('div', { key: 'a' + j }, '· ' + x)
              }),
              assistInfo.available ? h('div', { key: 'ai', className: 'iwb-consistency-ai' }, [
                h('button', {
                  key: 'b', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
                  disabled: !!roleAssistBusy || selectedRole.status === '已锁定' || !assistInfo.available,
                  title: assistInfo.visionAvailable && selectedRole.refs.length
                    ? '用当前 DSH 模型结合参考图和一致性问题修复角色设定'
                    : '用当前 DSH 模型根据一致性问题整理角色设定',
                  onClick: function () {
                    const focus = '一致性测试问题：' + (d.problems.length ? d.problems.join('、') : '整体一致性')
                      + (d.note ? '；备注：' + d.note : '')
                      + '。请强化对应视觉锚点，给出一版更稳定的外观描述。'
                    const action = assistInfo.visionAvailable && selectedRole.refs.length ? 'extract' : 'refine'
                    runRoleAssist(action, focus)
                  },
                }, roleAssistBusy === 'extract' || roleAssistBusy === 'refine'
                  ? 'AI 修复中…'
                  : (assistInfo.visionAvailable && selectedRole.refs.length ? 'AI 结合参考图修复设定' : 'AI 修复设定')),
                roleAssistNote ? h('span', { key: 'n', className: 'iwb-foot-hint' }, roleAssistNote) : null,
              ]) : null,
            ]) : null,
            h('div', { key: 'acts', className: 'iwb-consistency-actions' }, [
              h('button', {
                key: 'rerun', type: 'button', className: 'iwb-btn tiny',
                disabled: !!actionBusy || selectedRole.status === '已锁定',
                onClick: function () { rerunConsistencyScene(r.prompt) },
              }, '重跑本场景'),
              p ? h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', onClick: function () { onOpenImage(p, r.prompt || '') } }, '大图') : null,
              p ? h('button', {
                key: 'baseline', type: 'button', className: 'iwb-btn tiny',
                disabled: !!actionBusy || selectedRole.status === '已锁定',
                title: '把这张测试图采纳为角色新基准，后续生成优先参考它',
                onClick: function () {
                  adoptHistoryBaseline(r.historyId, {
                    prompt: r.prompt,
                    source: 'consistency',
                    note: '从一致性测试结果采纳为基准',
                  })
                },
              }, '设为基准') : null,
            ]),
            r.error ? h('div', { key: 'e', className: 'iwb-live-err' }, r.error) : null,
          ]),
        ])
      })) : null,
      c.results && c.results.length ? h('div', { key: 'score', className: 'iwb-consistency-score' }, [
        h('input', { key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input small', placeholder: '总体分数 0-100', value: consistencyScore, onChange: function (e) { setConsistencyScore(e.target.value) } }),
        h('input', { key: 'n', type: 'text', className: 'iwb-input small', placeholder: '评分说明（可选）', value: consistencyNote, onChange: function (e) { setConsistencyNote(e.target.value) } }),
        h('button', { key: 'p', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy, onClick: function () { saveConsistency('passed') } }, '标记通过'),
        h('button', { key: 'f', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy, onClick: function () { saveConsistency('failed') } }, '未通过'),
      ]) : null,
    ])
  })() : null

  const versionsNode = !creating && selectedRole ? h('div', { key: 'versions', className: 'iwb-role-section' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('span', { key: 't', className: 'iwb-section-title' }, '版本记录'),
      h('span', { key: 'c', className: 'iwb-section-sub' }, selectedRole.versions.length + ' 个版本'),
    ]),
    h('div', { key: 'list', className: 'iwb-version-list' }, selectedRole.versions.slice().reverse().map(function (v) {
      return h('div', { key: v.version, className: 'iwb-version-row' }, [
        h('div', { key: 'm', className: 'iwb-version-meta' }, [
          h('span', { key: 'v', className: 'iwb-version-tag' }, v.version),
          h('span', { key: 'n', className: 'iwb-version-note' }, v.note || '保存修改'),
          h('span', { key: 't', className: 'iwb-version-time' }, formatTime(v.time)),
        ]),
        v.version !== latestVersion
          ? h('div', { key: 'acts', className: 'iwb-row' }, [
            h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny', onClick: function () { compareVersion(v.version) } }, '对比'),
            h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny', onClick: function () { rollback(v.version) } }, '回滚'),
          ])
          : h('span', { key: 'cur', className: 'iwb-foot-hint' }, '当前版本'),
      ])
    })),
  ]) : null

  const dangerNode = !creating && selectedRole ? h('div', { key: 'danger', className: 'iwb-role-danger' }, [
    h('button', {
      key: 'del', type: 'button', className: cx('iwb-btn small', deleteArmed ? 'danger confirm' : 'danger'), disabled: saving,
      onClick: removeSelectedRole,
    }, deleteArmed ? '确认删除' : '删除角色'),
    deleteArmed ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: saving, onClick: function () { setDeleteArmed(false) } }, '取消') : null,
    h('span', { key: 'hint', className: 'iwb-foot-hint' }, '删除后会移入回收站，可在左侧「回收站」恢复'),
  ]) : null

  const createKind = draftCreateKind()
  const createKindLabel = roleKindLabel(createKind)

  return h(React.Fragment, null, [
    h('div', { key: 'layout', className: 'iwb-role-layout iwb-role-simple' }, [
    h('aside', { key: 'list', className: 'iwb-side' }, [
      h('div', { key: 'hd', className: 'iwb-side-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', className: 'iwb-side-title' }, '角色库'),
          h('div', { key: 'b', className: 'iwb-side-sub' }, roleTotal ? '共 ' + roleTotal + ' 个角色' : '独立人物资产'),
        ]),
        h('button', { key: 'n', type: 'button', className: cx('iwb-btn small', roleTotal === 0 ? 'primary' : 'iwb-btn-soft'), onClick: startCreate }, [
          h(Icon, { key: 'i', name: 'plus', size: 13 }), '新建角色',
        ]),
      ]),
      h('div', { key: 'search', className: 'iwb-search-row' }, h(SearchInput, {
        key: 's', value: search, placeholder: '搜索角色',
        onChange: function (e) { setSearch(e.target.value) },
        onClear: function () { setSearch('') },
      })),
      h('div', { key: 'chips', className: 'iwb-chip-row' }, [['all', '全部'], ['favorite', '收藏']].map(function (x) {
        return h('button', {
          key: x[0], type: 'button',
          className: cx('iwb-chip', filter === x[0] && 'active'),
          'aria-pressed': filter === x[0],
          onClick: function () { setFilter(x[0]) },
        }, x[1])
      })),
      h('div', { key: 'roles', className: 'iwb-shelf-list' }, [
        roleListBusy && visibleRoles.length === 0
          ? h('div', { key: 'loading', className: 'iwb-empty' }, '读取角色库…')
          : visibleRoles.length === 0
            ? h('div', { key: 'empty', className: 'iwb-empty' }, [
              h('div', { key: 'a' }, roleTotal === 0 ? '还没有角色' : '没有匹配的角色'),
              h('div', { key: 'b', className: 'iwb-empty-sub' }, roleTotal === 0 ? '点击「新建角色」建立第一个角色资产' : '换个关键词或筛选条件'),
            ])
            : h(React.Fragment, { key: 'items' }, visibleRoles.map(function (role) {
              const pr = rolePrimaryRefOf(role)
              const sub = [role.status === '已锁定' ? '已锁定' : '', role.tags].filter(Boolean).join(' · ') || role.appearance || '未填写描述'
              return h('div', {
                key: role.id,
                role: 'button',
                tabIndex: 0,
                'aria-label': '角色 ' + (role.name || ''),
                className: cx('iwb-asset-card', 'iwb-role-card', selectedId === role.id && !creating && 'active'),
                onClick: function () { selectRole(role) },
                onKeyDown: function (ev) {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault()
                    selectRole(role)
                  }
                },
              }, [
                h('div', { key: 'av', className: 'iwb-asset-thumb' },
                  pr ? h(Img, { path: roleRefPath(role.id, pr.id), alt: role.name }) : h('div', { className: 'iwb-role-initial' }, String(role.name || '角').slice(0, 1))),
                h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                  h('div', { key: 'n', className: 'iwb-asset-name' }, role.name),
                  h('div', { key: 't', className: 'iwb-asset-tag' }, sub),
                ]),
                h('button', {
                  key: 'fav', type: 'button', className: cx('iwb-role-star', role.favorite && 'on'), title: role.favorite ? '取消收藏' : '收藏',
                  onClick: function (ev) { toggleFavorite(role, ev) },
                }, role.favorite ? '★' : '☆'),
              ])
            })),
        visibleRoles.length > 0 && visibleRoles.length < roleTotal
          ? h('button', {
            key: 'more', type: 'button', className: 'iwb-btn small',
            style: { margin: '6px 0', flexShrink: 0 }, disabled: roleMoreBusy,
            onClick: function () { loadRoleList({ append: true }) },
          }, roleMoreBusy ? '加载中…' : ('加载更多（' + visibleRoles.length + ' / ' + roleTotal + '）'))
          : null,
      ]),
      h('div', { key: 'foot', className: 'iwb-role-side-foot' }, [
        h('button', { key: 'trash', type: 'button', className: 'iwb-link', onClick: openTrash }, '回收站'),
      ]),
    ]),
    h('main', { key: 'main', className: 'iwb-role-main' }, [
      !creating && !selectedRole
        ? (selectedId || detailBusy
          ? h('div', { key: 'loading', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
            h('span', { key: 's', className: 'iwb-spinner' }),
            h('span', { key: 't' }, '读取角色详情…'),
          ])
          : h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
            h(Icon, { key: 'i', name: 'user', size: 30 }),
            h('div', { key: 'a' }, '还没有角色'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击「新建角色」，填名称和外观描述即可；也可以上传参考图后生成头像、全身图、转面板和表情。'),
          ]))
        : h('div', { key: 'panel', className: cx('iwb-role-panel', creating && 'iwb-role-creating') }, [
          h('div', { key: 'hd', className: cx('iwb-role-panel-head', creating && 'iwb-role-create-head') }, [
            h('div', { key: 't' }, [
              h('div', { key: 'a', className: 'iwb-role-panel-title' }, creating ? '新建角色' : '角色详情'),
              h('div', { key: 'b', className: 'iwb-role-panel-sub' }, creating
                ? '填写名称和外观描述即可；参考图可选'
                : (selectedRole ? '参考图 ' + selectedRole.refs.length + ' 张 · 版本 ' + selectedRole.versions.length + ' 个' + (selectedRole.status === '已锁定' ? ' · 已锁定' : '') : '')),
            ]),
            !creating && selectedRole ? h('div', { key: 'acts', className: 'iwb-row' }, [
              h('button', {
                key: 'use', type: 'button', className: 'iwb-btn small',
                disabled: selectedRole.refs.length === 0,
                title: selectedRole.refs.length === 0 ? '先生成或上传至少一张参考图' : '带入图片创作的「角色出演」模式',
                onClick: function () { onUseRole && onUseRole(selectedRole) },
              }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '用于角色出演']),
            ]) : null,
          ]),
          h('div', { key: 'body', className: cx('iwb-role-panel-body', creating && 'iwb-role-create-body') }, creating ? h('div', { key: 'create', className: 'iwb-role-create' }, [
            h('div', { key: 'grid', className: 'iwb-role-create-grid' }, [
              h('section', { key: 'basics', className: 'iwb-role-create-card' }, [
                h('div', { key: 'head', className: 'iwb-role-create-card-head' }, [
                  h('div', { key: 't' }, [
                    h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '基础设定'),
                    h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '名称与外观描述会写入后续参考图的生成提示词'),
                  ]),
                ]),
                h(Field, { key: 'name', label: '角色名称' },
                  h('input', { type: 'text', className: 'iwb-input', value: draft.name, placeholder: '例如：小鱼', onChange: function (e) { updateDraft('name', e.target.value) } })),
                h(Field, { key: 'appearance', label: '外观描述', hint: '只写人物本体：发型、五官、体型、气质与标志配饰；服装交给默认服饰或参考图' },
                  h('textarea', {
                    className: 'iwb-textarea iwb-role-create-appearance', rows: 5, value: draft.appearance,
                    placeholder: '例如：银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
                    onChange: function (e) { updateDraft('appearance', e.target.value) },
                  })),
                roleAssistBar({ hasRefs: draftRefs.length > 0 }),
              ]),
              h('div', { key: 'side', className: 'iwb-role-create-side' }, [
                h('section', { key: 'refs', className: 'iwb-role-create-card' }, [
                  h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
                    h('div', { key: 't' }, [
                      h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '参考图'),
                      h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, draftRefs.length ? '已添加 ' + draftRefs.length + ' / 6 张，生成时会带入以保持角色一致' : '可选；上传后默认生成转面板'),
                    ]),
                    h('button', {
                      key: 'u', type: 'button', className: 'iwb-btn small',
                      disabled: createRefBusy || draftRefs.length >= 6,
                      onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
                    }, createRefBusy ? '读取中…' : [h(Icon, { key: 'i', name: 'upload', size: 12 }), draftRefs.length ? '继续上传' : '上传']),
                    h('input', {
                      key: 'f', ref: draftRefFileRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' },
                      onChange: function (ev) {
                        const files = ev.target.files ? Array.from(ev.target.files) : []
                        ev.target.value = ''
                        addDraftRefFiles(files)
                      },
                    }),
                  ]),
                  draftRefs.length ? h('div', { key: 'grid', className: 'iwb-ref-grid iwb-draft-ref-grid' }, draftRefs.map(function (ref) {
                    return h('div', { key: ref.localId, className: cx('iwb-role-ref', 'iwb-role-draft-ref', ref.primary && 'primary') }, [
                      h('div', { key: 'im', className: 'iwb-role-ref-img iwb-role-draft-ref-img' }, [
                        h('img', { key: 'img', src: ref.dataUrl, alt: ref.label || ref.name }),
                        ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok iwb-role-draft-ref-badge' }, '主参考') : null,
                        h('button', {
                          key: 'rm', type: 'button', className: 'iwb-role-draft-ref-remove', title: '移除', 'aria-label': '移除参考图',
                          onClick: function () { removeDraftRef(ref.localId) },
                        }, h(Icon, { name: 'x', size: 12 })),
                      ]),
                      h('div', { key: 'meta', className: 'iwb-role-draft-ref-body' }, [
                        h('input', {
                          key: 'l', type: 'text', className: 'iwb-input small', value: ref.label, placeholder: '标签（可选）',
                          'aria-label': '参考图标签',
                          onChange: function (e) { updateDraftRef(ref.localId, { label: e.target.value }) },
                        }),
                        h('select', {
                          key: 'rr', className: 'iwb-input small', value: ref.refRole || '参考图',
                          'aria-label': '参考图类型',
                          onChange: function (e) { updateDraftRef(ref.localId, { refRole: e.target.value }) },
                        }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                        h('button', {
                          key: 'sp', type: 'button', className: 'iwb-role-draft-ref-set',
                          disabled: ref.primary,
                          onClick: function () { setDraftPrimary(ref.localId) },
                        }, ref.primary ? '当前主参考' : '设为主参考'),
                      ]),
                    ])
                  })) : h('button', {
                    key: 'empty', type: 'button', className: 'iwb-role-ref-empty',
                    disabled: createRefBusy,
                    onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
                  }, [
                    h(Icon, { key: 'i', name: 'upload', size: 20 }),
                    h('strong', { key: 't' }, createRefBusy ? '读取中…' : '点击上传参考图'),
                    h('span', { key: 's' }, '支持多张图片，最多 6 张；也可以不上传直接按描述生成'),
                  ]),
                ]),
                h('section', { key: 'kind', className: 'iwb-role-create-card' }, [
                  h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
                    h('div', { key: 't' }, [
                      h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '创建后生成'),
                      h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '选择同步生成的第一张参考图；仅创建可先保存设定'),
                    ]),
                  ]),
                  h('div', { key: 'kinds', className: 'iwb-role-kind-grid' }, [
                    ['portrait', '头像', '正面头像 / 胸像'],
                    ['fullBody', '全身图', '正面全身站姿'],
                    ['threeView', '转面板', '多角度设定图'],
                    ['expression', '表情', '3×3 九宫格'],
                  ].map(function (x) {
                    const active = createKind === x[0]
                    return h('button', {
                      key: x[0], type: 'button',
                      className: cx('iwb-role-kind-btn', active && 'active'),
                      'aria-pressed': active,
                      onClick: function () { setCreateGenTouched(true); setCreateGen(x[0]) },
                    }, [
                      h('span', { key: 'l', className: 'iwb-role-kind-label' }, x[1]),
                      h('span', { key: 'd', className: 'iwb-role-kind-desc' }, x[2]),
                      active ? h('span', { key: 'c', className: 'iwb-role-kind-check' }, h(Icon, { name: 'check', size: 10 })) : null,
                    ])
                  })),
                  promptExtraField(),
                  h('div', { key: 'note', className: 'iwb-role-create-note' }, draftRefs.length
                    ? '生成会带入已上传参考图，并调用 ' + providerLabel + ' 计费。'
                    : '未上传参考图时会按外观描述直接生成；也可以点底部「仅创建」先保存角色。'),
                ]),
              ]),
            ]),
            h('details', { key: 'details', className: 'iwb-role-advanced' }, [
              h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '角色细节（视觉锚点 / 锁定项 / 默认造型 / 人设）'),
              h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleDetailsNode()),
            ]),
            h('details', { key: 'manage', className: 'iwb-role-advanced' }, [
              h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '管理信息（状态 / 标签 / 别名 / 版本说明）'),
              h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleManageNode()),
            ]),
            rolePreviewNode(),
          ]) : [
            selectedRole && selectedRole.status === '已锁定'
              ? h('div', { key: 'locked', className: 'iwb-validation iwb-locked-hint' }, '该角色已锁定：编辑、参考图变更、生成和回滚都会被拒绝。需要修改时，在下方「管理信息」把状态改为「可用」或「草稿」再保存。')
              : null,
            h('div', { key: 'identity', className: 'iwb-role-identity' }, [
              h('div', { key: 'av', className: 'iwb-role-avatar' },
                primaryRef
                  ? h(Img, { path: roleRefPath(selectedRole.id, primaryRef.id), alt: selectedRole.name, onClick: function () { onOpenImage(roleRefPath(selectedRole.id, primaryRef.id), selectedRole.name + ' · ' + primaryRef.label) } })
                  : h('div', { className: 'iwb-role-initial big' }, String(selectedRole.name || '角').slice(0, 1))),
              h('div', { key: 'fields', style: { flex: 1, minWidth: 0 } }, [
                h(Field, { key: 'name', label: '角色名称' },
                  h('input', {
                    type: 'text', className: 'iwb-input iwb-role-name-input', value: draft.name, placeholder: '角色名',
                    onChange: function (e) { updateDraft('name', e.target.value) },
                  })),
                h('div', { key: 'meta', className: 'iwb-role-stats' }, '参考图 ' + selectedRole.refs.length + ' 张 · 基准：' + (primaryRef ? primaryRef.label : '未设置') + (baselineSourceText ? ' · ' + baselineSourceText : '')),
              ]),
            ]),
            h(Field, { key: 'appearance', label: '外观描述', hint: '只写人物本体；服装交给默认服饰或参考图。细化的视觉锚点可展开下方「角色细节」' },
              h('textarea', {
                className: 'iwb-textarea', rows: 4, value: draft.appearance,
                placeholder: '例如：银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
                onChange: function (e) { updateDraft('appearance', e.target.value) },
              })),
            roleAssistBar({ hasRefs: !!(selectedRole && selectedRole.refs && selectedRole.refs.length) }),
            h('div', { key: 'refs', className: 'iwb-role-section' }, [
              h('div', { key: 'h', className: 'iwb-section-head' }, [
                h('div', { key: 'l' }, [
                  h('span', { key: 't', className: 'iwb-section-title' }, '参考图'),
                  h('span', { key: 'c', className: 'iwb-section-sub' }, selectedRole.refs.length + ' 张'),
                ]),
                h('div', { key: 'a', className: 'iwb-row' }, [
                  h('select', {
                    key: 'rr', className: 'iwb-input small iwb-role-upload-type', value: uploadRefRole,
                    disabled: refBusy || selectedRole.status === '已锁定',
                    title: '上传参考图时使用的类型', 'aria-label': '上传参考图类型',
                    onChange: function (e) { setUploadRefRole(e.target.value) },
                  }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                  h('button', {
                    key: 'u', type: 'button', className: 'iwb-btn small',
                    disabled: refBusy || selectedRole.status === '已锁定',
                    onClick: function () { if (refFileRef.current) refFileRef.current.click() },
                  }, refBusy ? '上传中…' : '上传参考图'),
                  h('input', {
                    key: 'f', ref: refFileRef, type: 'file', accept: 'image/*', style: { display: 'none' },
                    onChange: function (ev) {
                      const file = ev.target.files && ev.target.files[0]
                      ev.target.value = ''
                      if (file) addReferenceFile(file)
                    },
                  }),
                ]),
              ]),
              h('div', { key: 'hint', className: 'iwb-foot-hint' }, selectedRole.status === '已锁定'
                ? '角色已锁定，解锁后才能修改参考图'
                : '关联角色后默认按模式智能选图（主参考 + 互补参考），可在角色卡中切换或启用全部（最多 10 张）；上传时选择类型可让选图与提示词约束更准确；角色库内生成头像 / 全身图 / 转面板 / 表情时只参考非设定图参考，避免串图'),
              selectedRole.refs.length === 0
                ? h('div', { key: 'empty', className: 'iwb-empty', style: { padding: '16px 10px' } }, [
                  h('div', { key: 'a' }, '还没有参考图'),
                  h('div', { key: 'b', className: 'iwb-empty-sub' }, '上传一张角色图，或直接在下方按设定生成'),
                ])
                : h('div', { key: 'grid', className: 'iwb-ref-grid' }, selectedRole.refs.map(function (ref) {
                  const path = roleRefPath(selectedRole.id, ref.id)
                  return h('div', { key: ref.id, className: cx('iwb-role-ref', ref.primary && 'primary') }, [
                    h('div', { key: 'im', className: 'iwb-role-ref-img' }, h(Img, { path: path, alt: ref.label, onClick: function () { onOpenImage(path, selectedRole.name + ' · ' + ref.label) } })),
                    h('div', { key: 'meta', className: 'iwb-role-ref-meta' }, [
                      h('div', { key: 'l', className: 'iwb-row' }, [
                        h('span', { key: 'n', className: 'iwb-ref-name', style: { flex: 1 } }, ref.label),
                        h('select', {
                          key: 'r', className: 'iwb-input small iwb-role-ref-type-select',
                          value: ref.refRole || '参考图',
                          disabled: selectedRole.status === '已锁定',
                          'aria-label': '参考图类型：' + (ref.label || ''),
                          title: '修改参考图类型，会影响智能选图和提示词约束',
                          onChange: function (e) { setReferenceType(ref.id, e.target.value) },
                        }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                        ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok' }, '基准') : null,
                      ]),
                      h('div', { key: 'a', className: 'iwb-row iwb-role-ref-actions', style: { flexWrap: 'wrap' } }, [
                        !ref.primary ? h('button', { key: 'sp', type: 'button', className: 'iwb-btn tiny', onClick: function () { setPrimary(ref.id) } }, '设为基准') : null,
                        h('button', { key: 'rm', type: 'button', className: 'iwb-btn tiny', onClick: function () { removeReference(ref.id, ref.label) } }, '移除'),
                      ]),
                    ]),
                  ])
                })),
            ]),
            h('div', { key: 'generate', className: 'iwb-role-section' }, [
              h('div', { key: 'h', className: 'iwb-section-head' }, [h('span', { key: 't', className: 'iwb-section-title' }, '生成角色参考图')]),
              promptExtraField(),
              h('div', { key: 'buttons', className: 'iwb-role-gen-actions' }, [
                h('button', {
                  key: 'pt', type: 'button', className: 'iwb-btn small',
                  disabled: !!actionBusy || selectedRole.status === '已锁定',
                  title: '按角色设定生成正面头像 / 胸像并加入参考图（会调用 ' + providerLabel + ' 计费）',
                  onClick: generatePortrait,
                }, actionBusy === 'portrait' ? '头像生成中…' : '生成头像'),
                h('button', {
                  key: 'fb', type: 'button', className: 'iwb-btn small',
                  disabled: !!actionBusy || selectedRole.status === '已锁定',
                  title: '生成正面全身站姿并加入参考图（会调用 ' + providerLabel + ' 计费）',
                  onClick: generateFullBody,
                }, actionBusy === 'fullBody' ? '全身图生成中…' : '生成全身图'),
                h('button', {
                  key: 'ex', type: 'button', className: 'iwb-btn small',
                  disabled: !!actionBusy || selectedRole.status === '已锁定',
                  title: '生成 3×3 九宫格表情并加入参考图（会调用 ' + providerLabel + ' 计费）',
                  onClick: generateExpression,
                }, actionBusy === 'expression' ? '表情生成中…' : '生成表情'),
                h('button', {
                  key: 'tv', type: 'button', className: 'iwb-btn small',
                  disabled: !!actionBusy || selectedRole.status === '已锁定',
                  title: '生成正面/侧面/背面全身与脸部特写转面板并加入参考图（会调用 ' + providerLabel + ' 计费）',
                  onClick: generateThreeView,
                }, actionBusy === 'threeView' ? '转面板生成中…' : '生成转面板'),
                (roleJob && ['portrait', 'fullBody', 'threeView', 'expression'].indexOf(roleJob.kind) >= 0 && roleJob.id)
                  ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', onClick: cancelRoleJob }, '取消生成')
                  : null,
              ]),
              (roleJob && ['portrait', 'fullBody', 'threeView', 'expression'].indexOf(roleJob.kind) >= 0)
                ? h('div', { key: 'job', className: 'iwb-job-line' }, [
                  h('span', { key: 's', className: 'iwb-spinner' }),
                  h('span', { key: 't' }, roleJob.stage || '生成中…'),
                ])
                : null,
              roleAssetPrompts.length ? h('details', { key: 'auto-prompts', className: 'iwb-role-prompt-view' }, [
                h('summary', { key: 's' }, '查看自动提示词（头像 / 全身图 / 表情 / 转面板）'),
                h('div', { key: 'list', className: 'iwb-role-prompt-list' }, roleAssetPrompts.map(function (x) {
                  return h('div', { key: x.kind, className: 'iwb-role-prompt-item' }, [
                    h('div', { key: 'h', className: 'iwb-role-prompt-head' }, [
                      h('b', { key: 'l' }, x.label),
                      h('span', { key: 'm' }, x.aspect + ' · ' + x.resolution),
                    ]),
                    h('p', { key: 'p' }, x.prompt),
                  ])
                })),
                h('div', { key: 'note', className: 'iwb-foot-hint' }, '实际发送时还会自动附带角色的固定设定（外观、脸部、发型等），并按「补充要求」追加。'),
              ]) : null,
              h('div', { key: 'hint', className: 'iwb-foot-hint' }, selectedRole.status === '已锁定'
                ? '角色已锁定，请在下方「管理信息」改回可用或草稿后再生成'
                : '会自动带入非设定图参考（头像 / 全身图等；转面板 / 表情不互相混入）；调用 ' + providerLabel + ' 会计费'),
            ]),
            h('details', { key: 'details', className: 'iwb-role-advanced' }, [
              h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '角色细节（视觉锚点 / 锁定项 / 默认造型 / 人设）'),
              h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleDetailsNode()),
            ]),
            h('details', { key: 'advanced', className: 'iwb-role-advanced' }, [
              h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '一致性测试 / 版本记录 / 删除'),
              h('div', { key: 'body', className: 'iwb-role-advanced-body' }, [consistencyNode, versionsNode, dangerNode]),
            ]),
            h('details', { key: 'manage', className: 'iwb-role-advanced' }, [
              h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '管理信息（状态 / 标签 / 别名 / 版本说明）'),
              h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleManageNode()),
            ]),
            rolePreviewNode(),
          ]),
          h('div', { key: 'ft', className: cx('iwb-prompt-footer', creating && 'iwb-role-create-footer') }, [
            h('div', { key: 'act', className: 'iwb-gen-actions' }, creating ? [
              h('button', {
                key: 'cancel', type: 'button', className: 'iwb-btn',
                onClick: function () {
                  setCreating(false); setDraftRefs([])
                  if (roles.length) selectRole(roles[0])
                  else { setSelectedId(''); setDraft(emptyRoleDraft()); setNote('') }
                },
              }, '取消'),
              h('button', { key: 'create-only', type: 'button', className: 'iwb-btn', disabled: saving || createRefBusy, onClick: function () { saveRole(null) } }, '仅创建'),
              h('button', {
                key: 'create-gen', type: 'button', className: 'iwb-btn primary big', disabled: saving || createRefBusy,
                onClick: function () { saveRole(createKind) },
              }, saving ? '生成中…' : ('创建并生成' + createKindLabel)),
            ] : [
              h('button', { key: 'save', type: 'button', className: 'iwb-btn primary big', disabled: saving, onClick: function () { saveRole() } }, saving ? '保存中…' : '保存修改'),
            ]),
            h('div', { key: 'hint', className: 'iwb-foot-hint' }, creating
              ? '参考图会随角色创建一起保存；生成会带入参考图（如已上传）并调用 ' + providerLabel + ' 计费'
              : (deleteArmed ? '再次点击「确认删除」将把角色移入回收站' : '保存会生成新版本；版本对比、回滚和删除在「一致性测试 / 版本记录 / 删除」中')),
          ]),
        ]),
    ]),
    compare ? h('div', {
      key: 'compare-modal', className: 'iwb-modal-overlay',
      onMouseDown: function (e) { if (e.target === e.currentTarget) setCompare(null) },
    }, h('div', { className: 'iwb-modal', ref: compareDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-compare-title' }, [
      h('div', { key: 'head', className: 'iwb-modal-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', id: 'iwb-compare-title', className: 'iwb-modal-title' }, '版本对比'),
          h('div', { key: 'b', className: 'iwb-modal-sub' }, compare.version + ' → 当前版本' + (selectedRole ? ' ' + latestVersion : '')),
        ]),
        h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭版本对比', onClick: function () { setCompare(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
      ]),
      h('div', { key: 'body', className: 'iwb-modal-body' }, (function () {
        if (!selectedRole) return null
        const fields = [['name', '名称'], ['status', '状态'], ['appearance', '外观描述'], ['face', '脸型 / 五官'], ['hair', '发型 / 发色'], ['eyes', '眼睛'], ['body', '体型'], ['signature', '标志特征'], ['locks', '锁定项'], ['fixed', '固定特征'], ['negative', '负面约束'], ['defaultOutfit', '默认服饰'], ['defaultOutfitId', '关联服饰 ID'], ['hairVariants', '发型变体'], ['situational', '情境穿搭'], ['persona', '人设']]
        const rows = []
        for (const [k, label] of fields) {
          const before = String(compare.snapshot[k] || '')
          const now = String(selectedRole[k] || '')
          if (before !== now) rows.push({ label, before, now })
        }
        const oldRefs = Array.isArray(compare.snapshot.refs) ? compare.snapshot.refs : []
        const newRefs = Array.isArray(selectedRole.refs) ? selectedRole.refs : []
        if (oldRefs.length !== newRefs.length) rows.push({ label: '参考图数量', before: String(oldRefs.length), now: String(newRefs.length) })
        if (rows.length === 0) return h('div', { key: 'same', className: 'iwb-empty' }, [h('div', { key: 'a' }, '这个版本与当前版本没有差异'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '可以继续修改或回滚到其他版本')])
        return h('div', { key: 'diffs', style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, rows.map(function (r, i) {
          return h('div', { key: i, className: 'iwb-version-row', style: { alignItems: 'flex-start' } }, [
            h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
              h('div', { key: 'l', className: 'iwb-version-note' }, r.label),
              h('div', { key: 'o', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap' } }, '旧：' + (r.before || '（空）')),
              h('div', { key: 'n', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap', color: 'var(--iwb-text)' } }, '新：' + (r.now || '（空）')),
            ]),
          ])
        }))
      })()),
    ])) : null,
    trashOpen ? h('div', {
      key: 'trash-modal', className: 'iwb-modal-overlay',
      onMouseDown: function (e) { if (e.target === e.currentTarget) setTrashOpen(false) },
    }, h('div', { className: 'iwb-modal', ref: trashDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-trash-title' }, [
      h('div', { key: 'head', className: 'iwb-modal-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', id: 'iwb-trash-title', className: 'iwb-modal-title' }, '角色回收站'),
          h('div', { key: 'b', className: 'iwb-modal-sub' }, '删除的角色会保存在 workbench/.trash/roles，可在这里恢复'),
        ]),
        h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭角色回收站', onClick: function () { setTrashOpen(false) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
      ]),
      h('div', { key: 'body', className: 'iwb-modal-body' }, trashLoading
        ? h('div', { key: 'l', className: 'iwb-modal-loading' }, '读取回收站中…')
        : trashItems.length === 0
          ? h('div', { key: 'e', className: 'iwb-empty' }, [
            h('div', { key: 'a' }, '回收站是空的'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, '删除角色后会出现在这里'),
          ])
          : h('div', { key: 'list', className: 'iwb-row', style: { flexDirection: 'column', alignItems: 'stretch', gap: '8px' } }, trashItems.map(function (item) {
            return h('div', { key: item.trashId, className: 'iwb-version-row' }, [
              h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
                h('div', { key: 'n', className: 'iwb-version-note' }, item.name + ' · ' + item.status + ' · ' + item.refs + ' 张参考图'),
                h('div', { key: 't', className: 'iwb-version-time' }, '删除于 ' + formatTime(item.deletedAt)),
              ]),
              h('button', {
                key: 'r', type: 'button', className: 'iwb-btn tiny', disabled: !!trashBusy,
                onClick: function () { restoreFromTrash(item) },
              }, trashBusy === item.trashId ? '恢复中…' : '恢复'),
            ])
          }))),
    ])) : null,
    ]),
    h(GenerateConfirmModal, {
      key: 'role-confirm',
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm,
    }),
  ])
}

export { RoleWorkspace }
