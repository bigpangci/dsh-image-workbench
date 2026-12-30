// 角色库工作区。
import { emptyRoleDraft, emptyRoleElementEdits, roleBaselineSourceLabel, roleConsistencyStateOf, roleDraftIsDirty, roleFieldIsFixed, roleKindLabel, roleElementChangesOf, rolePrimaryRefOf, roleToDraft } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey, syncWorkbenchContext } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiGet, readStoredJob } from '../shared/api.js'
import { aiThreadStorageKey, readAiThread, writeAiThread } from '../shared/ai-assist.js'
import { inlinePolishGoal, useInlinePolish } from '../shared/inline-polish.js'
import { collectRoleAssistApply } from '../shared/role-assist-preview.js'
import { useEffect, useRef, useState } from '../shared/react.js'
import { useDialogA11y, useGenerateConfirm } from '../shared/ui.js'
import { renderRoleWorkspace } from './RoleWorkspaceMainView.js'
import { createRoleWorkspaceConsistencyActions } from './RoleWorkspaceConsistencyActions.js'
import { createRoleWorkspaceReferenceActions } from './RoleWorkspaceReferenceActions.js'
import { createRoleWorkspaceCoreActions } from './RoleWorkspaceCoreActions.js'

function RoleWorkspace(props) {
  const onRoleMutation = props.onRoleMutation
  const initialRoles = Array.isArray(props.roles) ? props.roles : []
  const onUseRole = props.onUseRole
  const onOpenImage = props.onOpenImage
  const onAnalyzeReference = props.onAnalyzeReference
  const toast = props.toast
  const providerLabel = props.providerLabel || '生图模型'
  const presets = Array.isArray(props.presets) ? props.presets : []
  const activePresetId = props.activePresetId || ''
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
  const draftRef = useRef(draft)
  draftRef.current = draft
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
  const [roleMode, setRoleMode] = useState('')
  const [promptStep, setPromptStep] = useState(0)
  const [elementEdits, setElementEdits] = useState(emptyRoleElementEdits)
  const [fieldAssistBusy, setFieldAssistBusy] = useState('')
  const [elementsOpen, setElementsOpen] = useState(false)
  const [activeRoleField, setActiveRoleField] = useState('')
  const [wordcardField, setWordcardField] = useState('')
  const fieldPolish = useInlinePolish()
  const rolePolishContextKey = creating ? 'new' : ((selectedRole && selectedRole.id) || 'none')
  const [genKind, setGenKind] = useState('')
  const [modelPresetId, setModelPresetId] = useState('')
  const [createNameError, setCreateNameError] = useState(false)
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
  const [roleAssistScope, setRoleAssistScope] = useState('')
  const [roleAssistFeedback, setRoleAssistFeedback] = useState('')
  const [roleAssistUndo, setRoleAssistUndo] = useState(null)
  const [roleAssistPreview, setRoleAssistPreview] = useState(null)
  const roleAssistPreviewRef = useRef(null)
  const roleAssistSeqRef = useRef(0)
  const roleAssistAbortRef = useRef(null)
  const roleAssistBusyRef = useRef('')
  const roleAssistContextKey = creating ? 'new' : ((selectedRole && selectedRole.id) || 'none')
  const roleAssistContextRef = useRef(roleAssistContextKey)
  roleAssistContextRef.current = roleAssistContextKey
  const roleAssistLocked = !creating && !!(selectedRole && selectedRole.status === '已锁定')
  const roleAssistLockedRef = useRef(roleAssistLocked)
  roleAssistLockedRef.current = roleAssistLocked
  roleAssistPreviewRef.current = roleAssistPreview
  const roleAssistThreadKey = aiThreadStorageKey('role-assist', creating ? 'new' : (selectedRole && selectedRole.id) || 'none')
  const roleAssistKeyRef = useRef(roleAssistThreadKey)
  const roleAssistSkipSaveRef = useRef(true)
  if (roleAssistKeyRef.current !== roleAssistThreadKey) {
    roleAssistKeyRef.current = roleAssistThreadKey
    roleAssistSkipSaveRef.current = true
  }
  const [roleModule, setRoleModule] = useState('dossier')
  const roleModuleRef = useRef(roleModule)
  const [assetFilter, setAssetFilter] = useState('all')
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [versionSelected, setVersionSelected] = useState('')
  const [versionDetail, setVersionDetail] = useState(null)
  const [versionDetailBusy, setVersionDetailBusy] = useState(false)
  const [versionDetailError, setVersionDetailError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [rolePreview, setRolePreview] = useState(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const refFileRef = useRef(null)
  const draftRefFileRef = useRef(null)
  const compareDialogRef = useRef(null)
  const trashDialogRef = useRef(null)
  const versionReqRef = useRef(0)
  const genConfirm = useGenerateConfirm()
  useDialogA11y(!!compare, function () { setCompare(null) }, compareDialogRef)
  useDialogA11y(trashOpen, function () { setTrashOpen(false) }, trashDialogRef)
  useEffect(function () {
    if (typeof document === 'undefined') return undefined
    function closeRefMenus() {
      var open = document.querySelectorAll('.iwb-role-ref-more[open]')
      open.forEach(function (details) { details.open = false })
    }
    function onDocDown(ev) {
      var open = document.querySelectorAll('.iwb-role-ref-more[open]')
      open.forEach(function (details) {
        if (!details.contains(ev.target)) details.open = false
      })
    }
    function onDocKey(ev) { if (ev.key === 'Escape') closeRefMenus() }
    document.addEventListener('mousedown', onDocDown, true)
    document.addEventListener('keydown', onDocKey)
    return function () {
      document.removeEventListener('mousedown', onDocDown, true)
      document.removeEventListener('keydown', onDocKey)
    }
  }, [])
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

  const roleDirty = !creating && selectedRole ? roleDraftIsDirty(draft, selectedRole, note) : false
  const emptyBase = creating ? emptyRoleDraft() : null
  const createDirty = creating && (draftRefs.length > 0 || Object.keys(draft).some(function (key) {
    if (key === 'locks') return false
    return String(draft[key] || '') !== String(emptyBase[key] || '')
  }))
  const rolePresetId = modelPresetId || activePresetId || (presets[0] && presets[0].id) || ''
  const coreActions = createRoleWorkspaceCoreActions({ actionBusy, assistInfo, createDirty, createGen, createGenTouched, createNameError, createRefBusy, creating, deleteArmed, draft, draftRef, draftRefs, fieldAssistBusy, filter, genConfirm, modelPresetId: rolePresetId, note, onRoleMutation, providerLabel, roleAssistBusy, roleDirty, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateNameError, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setElementEdits, setElementsOpen, setFieldAssistBusy, setGenKind, setNote, setPreviewBusy, setPromptStep, setRoleAssistBusy, setRoleAssistNote, setRoleAssistScope, setRoleAssistUndo, setRoleJob, setRoleListBusy, setRoleMode, setRoleMoreBusy, setRoleModule, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, roleAssistAbortRef, roleAssistBusyRef, roleAssistContextRef, roleAssistLockedRef, roleAssistSeqRef, setRoleAssistPreview: commitRoleAssistPreview, toast })
  const { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, runRoleAssist, runFieldAssist, applyElementChangesToRole, setRoleStatus, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration } = coreActions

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
      roleAssistSeqRef.current += 1
      if (roleAssistAbortRef.current) {
        try { roleAssistAbortRef.current.abort() } catch (e) { /* ignore */ }
        roleAssistAbortRef.current = null
      }
      if (roleListAbortRef.current) {
        try { roleListAbortRef.current.abort() } catch (e) { /* ignore */ }
      }
    }
  }, [])

  useEffect(function () {
    if (typeof props.onDirtyChange === 'function') props.onDirtyChange(roleDirty || createDirty)
  }, [roleDirty, createDirty])

  useEffect(function () {
    if (typeof window === 'undefined') return undefined
    if (!roleDirty && !createDirty) return undefined
    const handler = function (ev) {
      ev.preventDefault()
      ev.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return function () { window.removeEventListener('beforeunload', handler) }
  }, [roleDirty, createDirty])

  useEffect(function () {
    if (!roleFilterReadyRef.current) { roleFilterReadyRef.current = true; return undefined }
    const timer = setTimeout(function () { loadRoleList({}) }, 250)
    return function () { clearTimeout(timer) }
  }, [search, filter])

  useEffect(function () {
    cancelRoleAssistPreview()
  }, [roleAssistContextKey])

  useEffect(function () {
    if (roleAssistLocked) cancelRoleAssistPreview()
  }, [roleAssistLocked])

  useEffect(function () {
    if (roleModuleRef.current === roleModule) return
    roleModuleRef.current = roleModule
    cancelRoleAssistPreview()
  }, [roleModule])

  useEffect(function () {
    const saved = readAiThread(roleAssistThreadKey)
    if (saved && typeof saved === 'object') {
      setRoleAssistScope(saved.scope === 'consistency' ? 'consistency' : 'elements')
      setRoleAssistNote(typeof saved.note === 'string' ? saved.note : '')
      setRoleAssistFeedback(typeof saved.feedback === 'string' ? saved.feedback : '')
      setRoleAssistUndo(saved.undo && typeof saved.undo === 'object' ? saved.undo : null)
    } else {
      setRoleAssistScope('')
      setRoleAssistNote('')
      setRoleAssistFeedback('')
      setRoleAssistUndo(null)
    }
  }, [roleAssistThreadKey])

  useEffect(function () {
    if (roleAssistSkipSaveRef.current) { roleAssistSkipSaveRef.current = false; return }
    if (!creating && !selectedRole) return
    writeAiThread(roleAssistThreadKey, {
      scope: roleAssistScope,
      note: roleAssistNote,
      feedback: roleAssistFeedback,
      undo: roleAssistUndo,
      savedAt: new Date().toISOString(),
    })
  }, [roleAssistThreadKey, roleAssistScope, roleAssistNote, roleAssistFeedback, roleAssistUndo])

  useEffect(function () {
    setConsistencyDrafts({})
    if (!selectedRole) { setConsistencyScore(''); setConsistencyNote(''); return }
    const c = selectedRole.consistency || {}
    const consistencyState = roleConsistencyStateOf(selectedRole)
    const autoPendingNote = consistencyState.status === 'pending' && /等待人工评分/.test(c.note || '')
    setConsistencyScore(c.score ? String(c.score) : '')
    setConsistencyNote(autoPendingNote ? '' : (c.note || ''))
  }, [selectedRole && selectedRole.id])

  useEffect(function () {
    if (creating) return
    if (roles.length === 0) {
      if (String(search || '').trim() !== '' || filter !== 'all') return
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
  }, [roles, selectedId, creating, search, filter])

  useEffect(function () {
    if (creating || !selectedId) return undefined
    if (selectedRole && selectedRole.id === selectedId && Array.isArray(selectedRole.refs) && Array.isArray(selectedRole.versions)) return undefined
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
      setRoleMode(role.refs && role.refs.length ? 'ref' : 'prompt')
      setPromptStep(0)
      setElementEdits(emptyRoleElementEdits())
      setFieldAssistBusy('')
      setElementsOpen(false)
      setGenKind('')
      setRoleModule('dossier')
    }).catch(function (e) {
      if (alive) toast('读取角色详情失败：' + String((e && e.message) || e), 'error')
    }).finally(function () {
      if (alive && token === detailReqRef.current) setDetailBusy(false)
    })
    return function () { alive = false }
  }, [selectedId, creating])

  useEffect(function () {
    if (!previewOpen) return undefined
    const timer = setTimeout(function () { loadRolePreview() }, 350)
    return function () { clearTimeout(timer) }
  }, [previewOpen, draft.name, draft.appearance, draft.face, draft.hair, draft.eyes, draft.body, draft.signature, draft.defaultOutfit, draft.defaultOutfitId, JSON.stringify(draft.locks)])

  useEffect(function () {
    setAssetFilter('all')
    setAdjustOpen(false)
    setActiveRoleField('')
    versionReqRef.current++
    setVersionSelected('')
    setVersionDetail(null)
    setVersionDetailError('')
    setVersionDetailBusy(false)
  }, [selectedRole && selectedRole.id])

  useEffect(function () {
    if (fieldPolish.session && fieldPolish.session.contextKey !== rolePolishContextKey) fieldPolish.cancel()
  }, [rolePolishContextKey])

  useEffect(function () {
    if (roleModule !== 'dossier') fieldPolish.cancel()
  }, [roleModule])

  useEffect(function () {
    versionReqRef.current++
    setVersionSelected('')
    setVersionDetail(null)
    setVersionDetailError('')
    setVersionDetailBusy(false)
  }, [selectedRole && selectedRole.id, selectedRole && selectedRole.versions && selectedRole.versions.length])

  const elementChanges = roleElementChangesOf(elementEdits)
  const referenceActions = createRoleWorkspaceReferenceActions({ actionBusy, applyRoleToList, elementChanges, filter, loadRoleList, onRoleMutation, refBusy, refreshRoleData, requestRoleGeneration, roleMountedRef, rolePromptExtra, selectedRole, setActionBusy, setCompare, setCreating, setRefBusy, setRoleTotal, setSelectedRole, setTrashBusy, setTrashItems, setTrashLoading, setTrashOpen, setVersionDetail, setVersionDetailBusy, setVersionDetailError, setVersionSelected, toast, trashBusy, uploadRefRole, versionReqRef })
  const { toggleFavorite, addReferenceFile, setPrimary, setReferenceType, adoptHistoryBaseline, adoptBestConsistencyBaseline, removeReference, compareVersion, selectVersion, loadTrash, openTrash, restoreFromTrash, generatePortrait, generateFullBody, generateThreeView, generateExpression } = referenceActions

  const consistencyActions = createRoleWorkspaceConsistencyActions({ actionBusy, consistencyDrafts, consistencyNote, consistencyScenes, consistencyScore, genConfirm, modelPresetId: rolePresetId, providerLabel, refreshRoleData, runRoleJobFlow, selectedRole, setActionBusy, setConsistencyDrafts, setNote, toast })
  const { parseConsistencyScenes, consistencyAdviceFor, consistencyDraftOf, updateConsistencyDraft, saveConsistencyResult, requestConsistencyRun, runConsistency, rerunConsistencyScene, rerunFailedOrLow, saveConsistency, rollback } = consistencyActions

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

  const createKind = draftCreateKind()
  const createKindLabel = roleKindLabel(createKind)

  function toggleElementEdit(key, enabled) {
    setElementEdits(function (prev) {
      return Object.assign({}, prev, { [key]: Object.assign({}, prev[key] || {}, { enabled: !!enabled }) })
    })
  }

  function updateElementEdit(key, value) {
    setElementEdits(function (prev) {
      return Object.assign({}, prev, { [key]: { enabled: true, value: value } })
    })
  }

  function clearElementEdits() {
    setElementEdits(emptyRoleElementEdits())
  }

  function goToModule(module) {
    setRoleModule(module === 'consistency' || module === 'versions' || module === 'manage' ? module : 'dossier')
  }

  function openWordcard(fieldKey) {
    if (!fieldKey) return
    setWordcardField(fieldKey)
  }

  function closeWordcard() {
    setWordcardField('')
  }

  function goToConsistencyScore() {
    setRoleModule('consistency')
    if (typeof window === 'undefined') return
    setTimeout(function () {
      const body = document.querySelector('.iwb-role-panel-body')
      const card = body && body.querySelector('.iwb-consistency-card')
      const target = card || body
      if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 60)
  }

  function selectActiveRoleField(key) {
    if (fieldPolish.session && fieldPolish.session.targetKey !== 'field:' + key) fieldPolish.cancel()
    setActiveRoleField(key)
  }

  function fieldPolishTargetKey(kind, key) {
    return (kind === 'change' ? 'change:' : 'field:') + String(key || '')
  }

  function fieldPolishFieldKey(targetKey) {
    const raw = String(targetKey || '')
    const isChange = raw.indexOf('change:') === 0
    if (isChange) return { isChange: true, fieldKey: raw.slice('change:'.length) }
    if (raw.indexOf('field:') === 0) return { isChange: false, fieldKey: raw.slice('field:'.length) }
    return { isChange: false, fieldKey: raw }
  }

  function fieldPolishCurrentValue(kind, key, fieldDraft) {
    if (kind === 'change') return String((elementEdits && elementEdits[key] && elementEdits[key].value) || '')
    const source = fieldDraft || draft
    return String(source[key] == null ? '' : source[key])
  }

  function openFieldPolish(kind, key, label) {
    if (!key) return
    const targetKey = fieldPolishTargetKey(kind, key)
    const contextKey = rolePolishContextKey
    if (fieldPolish.session && fieldPolish.session.targetKey === targetKey && fieldPolish.session.contextKey === contextKey) {
      fieldPolish.cancel()
      return
    }
    fieldPolish.open({
      targetKey: targetKey,
      targetLabel: label || '当前字段',
      contextKey: contextKey,
      currentValue: fieldPolishCurrentValue(kind, key),
    })
  }

  function runFieldPolish(actionKey) {
    const session = fieldPolish.session
    if (!session) return Promise.resolve(false)
    const targetKey = session.targetKey
    const target = fieldPolishFieldKey(targetKey)
    const targetLabel = session.targetLabel || '当前字段'
    const fieldKey = target.fieldKey
    return fieldPolish.generate({
      targetKey: targetKey,
      targetLabel: targetLabel,
      contextKey: rolePolishContextKey,
      currentValue: fieldPolishCurrentValue(target.isChange ? 'change' : 'field', fieldKey),
      actionKey: actionKey,
      goal: inlinePolishGoal(actionKey, targetLabel),
      run: function (req) {
        return runFieldAssist(fieldKey, req.value, req.goal, target.isChange ? 'change' : 'refine', {
          signal: req.signal,
          silent: true,
        })
      },
      extract: function (res) {
        if (typeof res === 'string') return res
        return res && typeof res.value === 'string' ? res.value : ''
      },
      emptyMessage: '模型没有返回可用的字段内容，请重试',
    })
  }

  function applyFieldPolish(mode, params) {
    const session = fieldPolish.session
    if (!session) return false
    const targetKey = session.targetKey
    const target = fieldPolishFieldKey(targetKey)
    const fieldKey = target.fieldKey
    const latestDraft = draftRef.current || draft
    if (roleFieldIsFixed(latestDraft, fieldKey)) {
      if (toast) toast('字段已固定，请先取消固定后再应用 AI 建议', 'error')
      return false
    }
    return fieldPolish.apply({
      mode: mode,
      targetKey: targetKey,
      contextKey: rolePolishContextKey,
      currentValue: fieldPolishCurrentValue(target.isChange ? 'change' : 'field', fieldKey, latestDraft),
      allowStale: !!(params && params.allowStale),
      onApply: function (next) {
        if (target.isChange) updateElementEdit(fieldKey, next)
        else updateDraft(fieldKey, next)
      },
    })
  }

  function cancelFieldPolish() {
    fieldPolish.cancel()
  }

  async function applyElementChanges() {
    const changes = roleElementChangesOf(elementEdits)
    const ok = await applyElementChangesToRole(changes)
    if (ok) {
      clearElementEdits()
      setRolePromptExtra('')
    }
  }

  function commitRoleAssistPreview(next) {
    roleAssistPreviewRef.current = next
    setRoleAssistPreview(next)
  }

  function cancelRoleAssistPreview() {
    const previewWasActive = !!roleAssistPreviewRef.current
    const busyAction = roleAssistBusyRef.current
    const hasPreview = previewWasActive || busyAction === 'refine'
    if (!hasPreview) return false
    roleAssistSeqRef.current += 1
    if (roleAssistAbortRef.current) {
      try { roleAssistAbortRef.current.abort() } catch (e) { /* ignore */ }
      roleAssistAbortRef.current = null
    }
    if (busyAction === 'refine' || (previewWasActive && busyAction === 'extract')) {
      roleAssistBusyRef.current = ''
      if (roleMountedRef.current) setRoleAssistBusy('')
    }
    roleAssistPreviewRef.current = null
    setRoleAssistPreview(null)
    return true
  }

  function retryRoleAssistPreview() {
    const preview = roleAssistPreviewRef.current
    if (!preview) return
    const focus = preview.focus || ''
    const scope = preview.scope === 'consistency' ? 'consistency' : 'elements'
    const action = preview.action === 'extract' ? 'extract' : 'refine'
    runRoleAssist(action, focus, scope)
  }

  function applyRoleAssistPreview(selectedKeys, confirmedStaleValues) {
    const preview = roleAssistPreviewRef.current
    if (!preview || preview.status !== 'ready') return false
    if (String(roleAssistContextRef.current || '') !== String(preview.contextKey || '')) {
      cancelRoleAssistPreview()
      return false
    }
    if (roleAssistLocked || (roleAssistLockedRef && roleAssistLockedRef.current)) {
      if (toast) toast('角色已锁定，解锁后才能应用 AI 建议', 'error')
      return false
    }
    if (!assistInfo || !assistInfo.available) {
      if (toast) toast('DSH 当前没有可用的对话模型，无法应用建议', 'error')
      return false
    }
    const latestDraft = draftRef.current || draft
    const result = collectRoleAssistApply(preview, latestDraft, selectedKeys, confirmedStaleValues)
    if (result.blocked.length) {
      const blocked = result.blocked[0]
      if (toast) toast(blocked.reason === '字段已固定'
        ? '「' + blocked.label + '」已固定，请先取消固定后再应用 AI 建议'
        : '「' + blocked.label + '」原文已变化，请确认后再应用', 'error')
      return false
    }
    const updates = result.updates || {}
    const changedKeys = Object.keys(updates)
    if (!changedKeys.length) {
      if (toast) toast('所选字段没有可应用的变化', 'info')
      return false
    }
    if (typeof updates.defaultOutfit === 'string') updates.defaultOutfitId = ''
    const before = Object.assign({}, latestDraft)
    setDraft(function (prev) { return Object.assign({}, prev, updates) })
    if (typeof setRoleAssistUndo === 'function') setRoleAssistUndo(before)
    setRoleAssistNote('已应用所选 AI 建议到草稿，点「保存角色设定」后才会写入角色')
    setRoleAssistScope(preview.scope === 'consistency' ? 'consistency' : 'elements')
    roleAssistPreviewRef.current = null
    setRoleAssistPreview(null)
    if (toast) toast('已应用 ' + changedKeys.length + ' 个字段到草稿，尚未保存', 'success')
    return true
  }

  const view = {
    actionBusy,
    addDraftRefFiles,
    addReferenceFile,
    adjustOpen,
    assetFilter,
    adoptBestConsistencyBaseline,
    adoptHistoryBaseline,
    assistInfo,
    baselineSourceText,
    cancelRoleJob,
    compare,
    compareDialogRef,
    compareVersion,
    consistencyAdviceFor,
    consistencyDraftOf,
    consistencyNote,
    consistencyPrompts,
    consistencyScenes,
    consistencyScore,
    createDirty,
    createKind,
    createKindLabel,
    createNameError,
    createRefBusy,
    creating,
    deleteArmed,
    detailBusy,
    draft,
    draftRefFileRef,
    draftRefs,
    filter,
    genConfirm,
    generateExpression,
    generateFullBody,
    generatePortrait,
    generateThreeView,
    latestVersion,
    loadRoleList,
    note,
    onOpenImage,
    onAnalyzeReference,
    onUseRole,
    openTrash,
    outfitEntries,
    parseConsistencyScenes,
    previewBusy,
    primaryRef,
    providerLabel,
    presets,
    modelPresetId: rolePresetId,
    setModelPresetId,
    refBusy,
    refFileRef,
    removeDraftRef,
    removeReference,
    removeSelectedRole,
    rerunConsistencyScene,
    rerunFailedOrLow,
    restoreFromTrash,
    roleAssetPrompts,
    roleAssistBusy,
    roleAssistNote,
    roleAssistScope,
    roleAssistFeedback,
    roleAssistUndo,
    roleAssistPreview,
    applyRoleAssistPreview,
    cancelRoleAssistPreview,
    retryRoleAssistPreview,
    setRoleAssistFeedback,
    undoRoleAssist: function () {
      if (!roleAssistUndo) return
      setDraft(Object.assign({}, roleAssistUndo))
      setRoleAssistUndo(null)
      setRoleAssistNote('已撤销最近一次 AI 修改')
      if (toast) toast('已撤销 AI 修改', 'info')
    },
    roleDirty,
    roleJob,
    roleListBusy,
    roleMode,
    roleModule,
    roleMoreBusy,
    rolePreview,
    rolePromptExtra,
    applyElementChanges,
    clearElementEdits,
    elementChanges,
    elementEdits,
    elementsOpen,
    activeRoleField,
    setActiveRoleField: selectActiveRoleField,
    wordcardField,
    fieldPolishSession: fieldPolish.session,
    fieldPolishContextKey: rolePolishContextKey,
    openFieldPolish,
    runFieldPolish,
    applyFieldPolish,
    cancelFieldPolish,
    openWordcard,
    closeWordcard,
    fieldAssistBusy,
    genKind,
    promptStep,
    setPromptStep,
    setRoleMode,
    toggleElementEdit,
    updateElementEdit,
    goToModule,
    goToConsistencyScore,
    setRoleModule,
    setRoleStatus,
    roleTotal,
    roles,
    rollback,
    selectVersion,
    runConsistency,
    runRoleAssist,
    saveConsistency,
    saveConsistencyResult,
    saveRole,
    saving,
    search,
    selectRole,
    selectedId,
    selectedRole,
    setCompare,
    setAdjustOpen,
    setAssetFilter,
    setConsistencyNote,
    setConsistencyScenes,
    setConsistencyScore,
    setCreateGen,
    setCreateGenTouched,
    setCreating,
    setDeleteArmed,
    setDraft,
    setDraftPrimary,
    setDraftRefs,
    setFilter,
    setNote,
    setPreviewOpen,
    setPrimary,
    setReferenceType,
    setRolePromptExtra,
    setSearch,
    setElementsOpen,
    setGenKind,
    setSelectedId,
    setTrashOpen,
    setUploadRefRole,
    startCreate,
    toast,
    toggleFavorite,
    toggleRoleLock,
    trashBusy,
    trashDialogRef,
    trashItems,
    trashLoading,
    trashOpen,
    updateConsistencyDraft,
    updateDraft,
    updateDraftRef,
    uploadRefRole,
    versionDetail,
    versionDetailBusy,
    versionDetailError,
    versionSelected,
    visibleRoles,
  }
  return renderRoleWorkspace(view)
}

export { RoleWorkspace }
