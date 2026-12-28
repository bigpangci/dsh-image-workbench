// 角色库工作区。
import { emptyRoleDraft, emptyRoleElementEdits, roleBaselineSourceLabel, roleConsistencyStateOf, roleDraftIsDirty, roleKindLabel, roleElementChangesOf, rolePrimaryRefOf, roleToDraft } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey, syncWorkbenchContext } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiGet, readStoredJob } from '../shared/api.js'
import { aiThreadStorageKey, readAiThread, writeAiThread } from '../shared/ai-assist.js'
import { useEffect, useRef, useState } from '../shared/react.js'
import { useDialogA11y, useGenerateConfirm, useStableCallback } from '../shared/ui.js'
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
  const [wordcardField, setWordcardField] = useState('')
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
  const roleAssistThreadKey = aiThreadStorageKey('role-assist', creating ? 'new' : (selectedRole && selectedRole.id) || 'none')
  const roleAssistKeyRef = useRef(roleAssistThreadKey)
  const roleAssistSkipSaveRef = useRef(true)
  if (roleAssistKeyRef.current !== roleAssistThreadKey) {
    roleAssistKeyRef.current = roleAssistThreadKey
    roleAssistSkipSaveRef.current = true
  }
  const [roleModule, setRoleModule] = useState('dossier')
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
  const coreActions = createRoleWorkspaceCoreActions({ actionBusy, assistInfo, createDirty, createGen, createGenTouched, createNameError, createRefBusy, creating, deleteArmed, draft, draftRefs, fieldAssistBusy, filter, genConfirm, modelPresetId: rolePresetId, note, onRoleMutation, providerLabel, roleAssistBusy, roleDirty, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateNameError, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setElementEdits, setElementsOpen, setFieldAssistBusy, setGenKind, setNote, setPreviewBusy, setPromptStep, setRoleAssistBusy, setRoleAssistNote, setRoleAssistScope, setRoleAssistUndo, setRoleJob, setRoleListBusy, setRoleMode, setRoleMoreBusy, setRoleModule, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, toast })
  const { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, applyRoleAssistFields, runRoleAssist, runFieldAssist, applyElementChangesToRole, setRoleStatus, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration } = coreActions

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
    versionReqRef.current++
    setVersionSelected('')
    setVersionDetail(null)
    setVersionDetailError('')
    setVersionDetailBusy(false)
  }, [selectedRole && selectedRole.id])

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

  function chooseCreateMode(mode) {
    setRoleMode(mode === 'ref' || mode === 'prompt' ? mode : '')
    setPromptStep(0)
  }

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
    setRoleModule(module === 'assets' || module === 'consistency' || module === 'versions' || module === 'manage' ? module : 'dossier')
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

  async function polishDraftField(field) {
    const value = String(draft[field] || '')
    const next = await runFieldAssist(field, value, '只润色这个字段：保留已有事实，补全必要细节，保持简洁具体，不要改动其他字段。')
    if (next) updateDraft(field, next)
  }

  async function polishChangeField(field) {
    const current = elementEdits && elementEdits[field] ? String(elementEdits[field].value || '').trim() : ''
    const focus = current
      ? '用户本次希望把这个元素改为：' + current
      : '用户还没有写具体内容；请根据当前角色设定，给这个元素一句合理、具体、可用的修改建议，不要复述旧设定。'
    const next = await runFieldAssist(field, current, focus, 'change')
    if (next) updateElementEdit(field, next)
  }

  async function applyElementChanges() {
    const changes = roleElementChangesOf(elementEdits)
    const ok = await applyElementChangesToRole(changes)
    if (ok) {
      clearElementEdits()
      setRolePromptExtra('')
    }
  }

  const stableSelectRole = useStableCallback(selectRole)
  const stableToggleFavorite = useStableCallback(toggleFavorite)
  const stableLoadRoleList = useStableCallback(loadRoleList)
  const stableStartCreate = useStableCallback(startCreate)
  const stableOpenTrash = useStableCallback(openTrash)
  const view = {
    actionBusy,
    stableSelectRole,
    stableToggleFavorite,
    stableLoadRoleList,
    stableStartCreate,
    stableOpenTrash,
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
    chooseCreateMode,
    clearElementEdits,
    elementChanges,
    elementEdits,
    elementsOpen,
    wordcardField,
    openWordcard,
    closeWordcard,
    fieldAssistBusy,
    genKind,
    polishChangeField,
    polishDraftField,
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
