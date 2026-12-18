// 角色库工作区。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { CONSISTENCY_PROBLEM_TAGS, ROLE_LOCK_FIELDS, ROLE_STATUSES, emptyRoleDraft, normalizeLocksClient, roleBaselineSourceLabel, roleKindLabel, rolePrimaryRefOf, roleSummaryOf, roleToDraft } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey, sleepMs, syncWorkbenchContext } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiDelete, apiGet, apiPatch, apiPost, apiPut, cx, isAbortError, prepareReferenceDataUrl, readStoredJob, taskStore, writeStoredJob } from '../shared/api.js'
import { ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { baselineDefaultsForPrompt, formatTime } from '../shared/format.js'
import { historyImagePath, roleRefPath } from '../shared/paths.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon, Img, SearchInput, useDialogA11y, useGenerateConfirm } from '../shared/ui.js'import { renderRoleWorkspace } from './RoleWorkspaceViews.js'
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

  const coreActions = createRoleWorkspaceCoreActions({ actionBusy, assistInfo, createGen, createGenTouched, createRefBusy, creating, deleteArmed, draft, draftRefs, filter, genConfirm, note, onRoleMutation, providerLabel, roleAssistBusy, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setNote, setPreviewBusy, setRoleAssistBusy, setRoleAssistNote, setRoleJob, setRoleListBusy, setRoleMoreBusy, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, toast })
  const { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, applyRoleAssistFields, runRoleAssist, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration } = coreActions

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

  const referenceActions = createRoleWorkspaceReferenceActions({ actionBusy, applyRoleToList, filter, loadRoleList, onRoleMutation, refBusy, refreshRoleData, requestRoleGeneration, roleMountedRef, rolePromptExtra, selectedRole, setActionBusy, setCompare, setCreating, setRefBusy, setRoleTotal, setSelectedRole, setTrashBusy, setTrashItems, setTrashLoading, setTrashOpen, toast, trashBusy, uploadRefRole })
  const { toggleFavorite, addReferenceFile, setPrimary, setReferenceType, adoptHistoryBaseline, adoptBestConsistencyBaseline, removeReference, compareVersion, loadTrash, openTrash, restoreFromTrash, generatePortrait, generateFullBody, generateThreeView, generateExpression } = referenceActions

  const consistencyActions = createRoleWorkspaceConsistencyActions({ actionBusy, consistencyDrafts, consistencyNote, consistencyScenes, consistencyScore, genConfirm, providerLabel, refreshRoleData, runRoleJobFlow, selectedRole, setActionBusy, setConsistencyDrafts, setNote, toast })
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

  const view = {
    actionBusy,
    addDraftRefFiles,
    addReferenceFile,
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
    createKind,
    createKindLabel,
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
    roleJob,
    roleListBusy,
    roleMoreBusy,
    rolePreview,
    rolePromptExtra,
    roleTotal,
    roles,
    rollback,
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
    visibleRoles,
  }
  return renderRoleWorkspace(view)
}

export { RoleWorkspace }
