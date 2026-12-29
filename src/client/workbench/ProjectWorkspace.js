// 项目 / 分镜工作区：项目设定（Style Bible）、镜头清单、候选结果与定稿。
import { ImageReviewModal } from '../modals/ImageReviewModal.js'
import { ProjectAssistModal } from '../modals/ProjectAssistModal.js'
import { DirectorModal } from '../modals/DirectorModal.js'
import { MatrixModal } from './MatrixModal.js'
import { apiDelete, apiGet, apiPost, apiPut, cx, prepareReferenceDataUrl } from '../shared/api.js'
import { aiThreadStorageKey, clearProjectAssistDraftThread, dropAiThread, readAiThread, readCompareContext, reviewContextText, writeAiThread } from '../shared/ai-assist.js'
import { API, ASPECT_LABELS, ASPECTS, CATS, CAT_LABELS, FALLBACK_MODES, MODE_ORDER, PROJECT_TYPES, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PACKAGES, STYLE_PRESETS } from '../shared/constants.js'
import { presetDisplayName } from '../shared/config-model.js'
import { formatTime, outfitSummaryOf } from '../shared/format.js'
import { OutfitControl } from '../shared/outfit-controls.js'
import { historyImagePath, libraryFilePath, libraryPath, roleRefPath } from '../shared/paths.js'
import { styleSamplePathOf } from '../shared/style-samples.js'
import { PromptWarnings } from '../shared/prompt-display.js'
import { buildProjectBriefMarkdown, buildProjectFinalListMarkdown, emptyProjectDraft, normalizeProjectType, normalizeStyleKeywords, projectDraftOf, projectPayloadOf, shotCandidateIdsOf, shotReviewScore, splitStyleKeywords } from '../shared/project-model.js'
import { React, h, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { loadHistoryRecords } from '../shared/history-thread.js'
import { Icon, Img, styleOptionNodes, useDialogA11y } from '../shared/ui.js'
import { CompareModal, HistoryToRoleRefModal } from './HistoryModals.js'
import { ShotHistoryRefModal } from './ShotHistoryRefModal.js'
import { ProjectExportModal } from './ProjectExportModal.js'
import { ProjectFinalGallery } from './ProjectFinalGallery.js'
import { ProjectReviewView } from './ProjectReviewView.js'
import { ProjectShotBoard } from './ProjectShotBoard.js'
import { ProjectShotCandidates } from './ProjectShotCandidates.js'
import { ProjectStoryViewer } from './ProjectStoryViewer.js'
import { acknowledgeShotDiff, activeShotDiffHints, buildExportQuery, buildShotCandidateGallery, candidateIdsOfProject, defaultProjectTab, effectiveRoleIds, initialProjectWorkspaceState, isShotBatchGeneratable, nextSelectedProjectId, projectReviewBatch, projectShotSelection, projectSwitchState, shotBatchIdsOf, skippedShotSummary, storyViewerItems } from './project-workspace-model.js'

const SHOT_ACTION_PRESETS = ['对峙', '回头', '奔跑', '坐姿', '站立', '行走', '低头', '交谈', '战斗', '拥抱']
const SHOT_SCENE_PRESETS = ['雨夜街道', '天台', '地铁', '咖啡馆', '室内', '森林', '废墟', '海边']
const SHOT_CAMERA_PRESETS = ['特写', '近景', '中景', '全景', '低机位', '俯拍', '过肩镜头', '三分法', '中心构图']
function emptyShotDraft() {
  return { title: '', prompt: '', mode: 'free', aspect: '', resolution: '', style: '', requirement: '', outfitMode: 'inherit', outfit: '', outfitRef: null }
}

function shotEditDraftOf(shot) {
  const legacy = shot && shot.mode === 'sheet'
  return {
    title: (shot && shot.title) || '',
    prompt: (shot && shot.prompt) || '',
    requirement: legacy ? ((shot && shot.requirement) || (FALLBACK_MODES.sheet.requirement || '')) : ((shot && shot.requirement) || ''),
    mode: legacy ? 'free' : ((shot && shot.mode) || 'free'),
    aspect: (shot && shot.aspect) || '',
    resolution: (shot && shot.resolution) || '',
    style: (shot && shot.style) || '',
    outfitMode: (shot && shot.outfitMode) || 'inherit',
    outfit: (shot && shot.outfit) || '',
    outfitRef: (shot && shot.outfitRef) || null,
  }
}

function shotEditDraftDirty(draft, shot) {
  if (!shot || !draft) return false
  const base = shotEditDraftOf(shot)
  return Object.keys(base).some(function (key) {
    if (key === 'outfitRef') return JSON.stringify(draft.outfitRef || null) !== JSON.stringify(base.outfitRef || null)
    return String(draft[key] === undefined || draft[key] === null ? '' : draft[key]) !== String(base[key] === undefined || base[key] === null ? '' : base[key])
  })
}

function outfitPlanLabel(o) {
  if (!o || !o.mode) return ''
  if (o.mode === 'role') return '服装：角色默认'
  if (o.mode === 'reference') return '服装：参考图' + (o.refName ? ' · ' + o.refName : '') + (o.text ? ' · ' + o.text : '')
  return o.text ? '服装：' + o.text : '服装：文字'
}

const PROJECT_MENU_SELECTOR = '.iwb-project-ws .iwb-project-more[open], .iwb-project-ws .iwb-project-menu[open], .iwb-project-ws .iwb-shot-assist[open]'

function closeProjectMenus() {
  if (typeof document === 'undefined') return
  const open = document.querySelectorAll(PROJECT_MENU_SELECTOR)
  open.forEach(function (details) { details.open = false })
}

function ProjectWorkspace(props) {
  const projects = Array.isArray(props.projects) ? props.projects : []
  const activeId = props.activeId || ''
  const aspectChoices = Array.isArray(props.aspects) && props.aspects.length ? props.aspects : ASPECTS
  const resolutionChoices = Array.isArray(props.resolutions) && props.resolutions.length ? props.resolutions : RESOLUTIONS
  const presetChoices = Array.isArray(props.presets) ? props.presets : []
  const [initialWorkspace] = useState(function () {
    return initialProjectWorkspaceState({ projects: projects, activeId: activeId })
  })
  const [selectedId, setSelectedId] = useState(initialWorkspace.selectedId || activeId || '')
  const [draft, setDraft] = useState(function () { return initialWorkspace.draft || emptyProjectDraft() })
  const [draftProjectId, setDraftProjectId] = useState(initialWorkspace.draftProjectId || '')
  const [newMode, setNewMode] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [armedShotId, setArmedShotId] = useState('')
  const [shotDraft, setShotDraft] = useState(emptyShotDraft)
  const [shotAddAiInstruction, setShotAddAiInstruction] = useState('')
  const [shotAddAiBusy, setShotAddAiBusy] = useState(false)
  const [shotAddAiNote, setShotAddAiNote] = useState('')
  const [shotAddAiError, setShotAddAiError] = useState('')
  const [shotAddAiHistory, setShotAddAiHistory] = useState([])
  const [shotAddAiFeedback, setShotAddAiFeedback] = useState('')
  const [records, setRecords] = useState({})
  const [recordsRevision, setRecordsRevision] = useState(0)
  const reviewPoll = useRef(null)
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewStage, setReviewStage] = useState('')
  const [reviewSummary, setReviewSummary] = useState('')
  const [batchPreview, setBatchPreview] = useState(null)
  const [batchBusy, setBatchBusy] = useState('')
  const [batchError, setBatchError] = useState('')
  const [batchBudgetAccepted, setBatchBudgetAccepted] = useState(false)
  const [batchProgress, setBatchProgress] = useState('')
  const [batchRunningIds, setBatchRunningIds] = useState([])
  const [batchShotIds, setBatchShotIds] = useState([])
  const [batchAspect, setBatchAspect] = useState('')
  const [batchResolution, setBatchResolution] = useState('')
  const [reviewModal, setReviewModal] = useState(null)
  const [compareA, setCompareA] = useState(null)
  const [compareB, setCompareB] = useState(null)
  const [assistOpen, setAssistOpen] = useState(false)
  const [assistTab, setAssistTab] = useState('shots')
  const [addShotOpen, setAddShotOpen] = useState(false)
  const [matrixOpen, setMatrixOpen] = useState(false)
  const [shotAddError, setShotAddError] = useState('')
  const [castBusy, setCastBusy] = useState(false)
  const [castIds, setCastIds] = useState(function () { return Array.isArray(initialWorkspace.castIds) ? initialWorkspace.castIds : [] })
  const [roleToAdd, setRoleToAdd] = useState('')
  const [expandedShotId, setExpandedShotId] = useState('')
  const [editingShotId, setEditingShotId] = useState('')
  const [shotEditDraft, setShotEditDraft] = useState(emptyShotDraft)
  const [shotFilter, setShotFilter] = useState('all')
  const [shotBatchFilter, setShotBatchFilter] = useState('all')
  const [shotQuery, setShotQuery] = useState('')
  const [batchDeleteTarget, setBatchDeleteTarget] = useState(null)
  const [batchDeleteBusy, setBatchDeleteBusy] = useState(false)
  const [batchDeleteError, setBatchDeleteError] = useState('')
  const [shotRefTarget, setShotRefTarget] = useState(null)
  const [roleRefTarget, setRoleRefTarget] = useState(null)
  const [storyOpen, setStoryOpen] = useState(false)
  const [storyIncludeUnfinalized, setStoryIncludeUnfinalized] = useState(false)
  const [finalsExportBusy, setFinalsExportBusy] = useState(false)
  const [finalsExportConfirm, setFinalsExportConfirm] = useState(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [activeTab, setActiveTab] = useState(initialWorkspace.activeTab || 'settings')
  const [outfitItems, setOutfitItems] = useState([])
  const [styleInput, setStyleInput] = useState('')
  const [stylePresetsOpen, setStylePresetsOpen] = useState(true)
  const [stylePresetPending, setStylePresetPending] = useState(null)
  const [styleRefOpen, setStyleRefOpen] = useState(false)
  const [styleRefSource, setStyleRefSource] = useState(null)
  const [styleRefBusy, setStyleRefBusy] = useState(false)
  const [styleRefError, setStyleRefError] = useState('')
  const [styleRefResult, setStyleRefResult] = useState(null)
  const [styleReuseOpen, setStyleReuseOpen] = useState(false)
  const [projectRefUploading, setProjectRefUploading] = useState(false)
  const [shotAssistSelections, setShotAssistSelections] = useState({})
  const [shotAssistCustom, setShotAssistCustom] = useState({})
  const [shotAiDraft, setShotAiDraft] = useState({})
  const [shotAiHistory, setShotAiHistory] = useState({})
  const [shotAiFeedback, setShotAiFeedback] = useState({})
  const [shotAiError, setShotAiError] = useState({})
  const [assistBusy, setAssistBusy] = useState('')
  const [posePicker, setPosePicker] = useState(null)
  const [projectTemplates, setProjectTemplates] = useState([])
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [templatesError, setTemplatesError] = useState('')
  const [templateArmedId, setTemplateArmedId] = useState('')
  const [templateUseBusy, setTemplateUseBusy] = useState('')
  const [templateSaveOpen, setTemplateSaveOpen] = useState(false)
  const [templateSaveName, setTemplateSaveName] = useState('')
  const [templateSaveDescription, setTemplateSaveDescription] = useState('')
  const [templateSaveBusy, setTemplateSaveBusy] = useState(false)
  const [templateSaveError, setTemplateSaveError] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportOptions, setExportOptions] = useState({ includeAssets: true, includeRoles: true, includeFinals: true })
  const [exportPreview, setExportPreview] = useState(null)
  const [exportPreviewLoading, setExportPreviewLoading] = useState(false)
  const [exportPreviewError, setExportPreviewError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [directorOpen, setDirectorOpen] = useState(false)
  const [directorSelectId, setDirectorSelectId] = useState('')
  const anyModalOpen = !!(
    batchPreview || addShotOpen || matrixOpen || batchDeleteTarget || shotRefTarget || roleRefTarget || storyOpen || finalsExportConfirm || reviewModal || compareA || compareB || assistOpen ||
    stylePresetPending || styleRefOpen || styleReuseOpen || posePicker ||
    templatesOpen || templateSaveOpen || exportOpen || importResult || directorOpen
  )
  useEffect(function () {
    let alive = true
    apiGet('/library?summary=1&limit=200&offset=0&category=outfits').then(function (r) {
      if (!alive) return
      setOutfitItems(r && Array.isArray(r.items) ? r.items : [])
    }).catch(function () { /* 素材库读取失败时仍可使用文字或上传服装图 */ })
    return function () { alive = false }
  }, [])
  const batchDialogRef = useRef(null)
  const batchDeleteDialogRef = useRef(null)
  const addDialogRef = useRef(null)
  const batchPreviewSeq = useRef(0)
  const stylePresetDialogRef = useRef(null)
  const styleRefDialogRef = useRef(null)
  const styleReuseDialogRef = useRef(null)
  const poseDialogRef = useRef(null)
  const templatesDialogRef = useRef(null)
  const templateSaveDialogRef = useRef(null)
  const exportDialogRef = useRef(null)
  const finalsExportDialogRef = useRef(null)
  const importResultDialogRef = useRef(null)
  const projectImportInputRef = useRef(null)
  const templateImportInputRef = useRef(null)
  const exportPreviewSeq = useRef(0)
  const editorRef = useRef(null)
  const repairShotRef = useRef(null)
  const [repairShotId, setRepairShotId] = useState('')
  useDialogA11y(!!batchPreview, closeBatchPreview, batchDialogRef)
  useDialogA11y(!!addShotOpen, closeAddShot, addDialogRef)
  useDialogA11y(!!stylePresetPending, function () { setStylePresetPending(null) }, stylePresetDialogRef)
  useDialogA11y(styleRefOpen, function () { if (!styleRefBusy) setStyleRefOpen(false) }, styleRefDialogRef)
  useDialogA11y(styleReuseOpen, function () { setStyleReuseOpen(false) }, styleReuseDialogRef)
  useDialogA11y(!!posePicker, function () { setPosePicker(null) }, poseDialogRef)
  useDialogA11y(templatesOpen, function () { if (!templateUseBusy) setTemplatesOpen(false) }, templatesDialogRef)
  useDialogA11y(templateSaveOpen, function () { if (!templateSaveBusy) setTemplateSaveOpen(false) }, templateSaveDialogRef)
  useDialogA11y(exportOpen, function () { if (!exportBusy) setExportOpen(false) }, exportDialogRef)
  useDialogA11y(!!importResult, function () { setImportResult(null) }, importResultDialogRef)
  useDialogA11y(!!batchDeleteTarget, function () { if (!batchDeleteBusy) setBatchDeleteTarget(null) }, batchDeleteDialogRef)
  useDialogA11y(!!finalsExportConfirm, function () { if (!finalsExportBusy) setFinalsExportConfirm(null) }, finalsExportDialogRef)

  const selected = projects.find(function (p) { return p.id === selectedId }) || null
  const shots = selected && Array.isArray(selected.shots) ? selected.shots : []
  const storyItems = useMemo(() => storyViewerItems(shots, storyIncludeUnfinalized, records), [shots, storyIncludeUnfinalized, records])
  const candidateIds = useMemo(() => candidateIdsOfProject(shots), [shots])
  const candidateKey = candidateIds.join(',')
  const reviewBatch = useMemo(() => projectReviewBatch(candidateIds, records), [candidateIds, records])
  const shotBatchIds = useMemo(() => shotBatchIdsOf(shots), [shots])
  const effectiveBatchFilter = shotBatchFilter === 'all' || shotBatchFilter === 'none' || shotBatchIds.indexOf(shotBatchFilter) >= 0
    ? shotBatchFilter
    : 'all'
  const batchScopedShots = useMemo(function () {
    if (effectiveBatchFilter === 'all') return shots
    if (effectiveBatchFilter === 'none') return shots.filter(function (shot) { return !shot.batchId })
    return shots.filter(function (shot) { return shot.batchId === effectiveBatchFilter })
  }, [shots, effectiveBatchFilter])
  const batchTargets = useMemo(
    () => batchScopedShots.filter(function (shot) { return isShotBatchGeneratable(shot, batchRunningIds) }),
    [batchScopedShots, batchRunningIds],
  )
  const { stageOfShot, activeShots, finalizedShots, stageCounts } = useMemo(
    () => projectShotSelection(shots, { shotFilter, batchRunningIds }),
    [shots, shotFilter, batchRunningIds],
  )
  const boardSelection = useMemo(
    () => projectShotSelection(batchScopedShots, { shotFilter, batchRunningIds }),
    [batchScopedShots, shotFilter, batchRunningIds],
  )
  const boardActiveShots = boardSelection.activeShots
  const boardFilteredShots = boardSelection.filteredShots
  const boardStageCounts = boardSelection.stageCounts
  const shotQueryText = String(shotQuery || '').trim().toLowerCase()
  const boardSearchedShots = useMemo(function () {
    if (!shotQueryText) return boardFilteredShots
    return boardFilteredShots.filter(function (shot) {
      return [shot && shot.title, shot && shot.prompt, shot && shot.description].some(function (value) {
        return String(value || '').toLowerCase().indexOf(shotQueryText) >= 0
      })
    })
  }, [boardFilteredShots, shotQueryText])
  const editingShot = editingShotId ? shots.find(function (shot) { return shot && shot.id === editingShotId }) || null : null
  const shotEditDirty = !!(editingShot && shotEditDraftDirty(shotEditDraft, editingShot))
  const activeDiffHints = useMemo(
    () => selected ? activeShotDiffHints(selected, activeShots, selected.intendedShotDiffs || {}) : [],
    [selected, activeShots],
  )
  const boardDiffHints = useMemo(
    () => selected ? activeShotDiffHints(selected, boardActiveShots, selected.intendedShotDiffs || {}) : [],
    [selected, boardActiveShots],
  )
  const activeBatchStats = useMemo(function () {
    if (effectiveBatchFilter === 'all' || effectiveBatchFilter === 'none') return null
    const list = shots.filter(function (shot) { return shot.batchId === effectiveBatchFilter })
    return {
      batchId: effectiveBatchFilter,
      total: list.length,
      finalizedCount: list.filter(function (shot) { return shot.status === 'done' && !!shot.finalHistoryId }).length,
    }
  }, [shots, effectiveBatchFilter])
  const finalGalleryItems = finalizedShots.map(function (item) {
    const hid = item.finalHistoryId
    const rec = hid ? records[hid] || null : null
    const path = historyImagePath(hid, 0)
    const title = item.title || '未命名镜头'
    const score = shotReviewScore(rec)
    return {
      path: path,
      caption: title + ' · 定稿',
      title: title,
      body: (rec && rec.prompt) || item.prompt || item.description || '项目定稿作品',
      kindLabel: '项目定稿',
      meta: [rec && rec.aspect, rec && rec.resolution, score !== null ? 'AI 评图 ' + score + ' 分' : '', '定稿'],
      ref: { type: 'history', historyId: hid, index: 0, name: title, path: path },
    }
  })
  const roles = Array.isArray(props.roles) ? props.roles : []
  const projectTypeDef = PROJECT_TYPES.find(function (t) { return t.value === normalizeProjectType(draft.type) }) || PROJECT_TYPES[0]
  const activeProjectType = projectTypeDef.value
  const dirtyKeyOf = function (d, ids) {
    const payload = Object.assign(projectPayloadOf(d || {}), { characterIds: Array.isArray(ids) ? ids.slice() : [] })
    return JSON.stringify(payload, function (key, value) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value
      const sorted = {}
      Object.keys(value).sort().forEach(function (k) { sorted[k] = value[k] })
      return sorted
    })
  }
  const currentDirtyKey = dirtyKeyOf(draft, castIds)
  const emptyDirtyKey = dirtyKeyOf(emptyProjectDraft(), [])
  const savedDirtyKey = selected ? dirtyKeyOf(projectDraftOf(selected), selected.characterIds || []) : emptyDirtyKey
  const projectDirty = newMode
    ? currentDirtyKey !== emptyDirtyKey
    : !!(selected && draftProjectId === selected.id && currentDirtyKey !== savedDirtyKey)

  function aspectOptions(current, emptyLabel) {
    const list = aspectChoices.slice()
    if (current && list.indexOf(current) < 0) list.push(current)
    return [h('option', { key: '', value: '' }, emptyLabel || '默认画幅')].concat(list.map(function (a) {
      return h('option', { key: a, value: a }, a + (ASPECT_LABELS[a] ? ' · ' + ASPECT_LABELS[a] : ''))
    }))
  }

  function resolutionOptions(current, emptyLabel) {
    const list = resolutionChoices.slice()
    if (current && list.indexOf(current) < 0) list.push(current)
    return [h('option', { key: '', value: '' }, emptyLabel || '默认分辨率')].concat(list.map(function (r) {
      return h('option', { key: r, value: r }, r)
    }))
  }
  const addableRoles = roles.filter(function (role) { return role && role.id && castIds.indexOf(role.id) < 0 })
  const castNames = castIds.map(function (id) {
    const role = roles.find(function (x) { return x && x.id === id })
    return role ? (role.name || '') : ''
  }).filter(Boolean)
  const assistSubjectPresets = castNames.length ? castNames : (draft.name ? [draft.name] : [])
  const assistActionPresets = activeProjectType === 'scene'
    ? ['全景建立', '俯视布局', '入口视角', '侧面视角', '材质特写', '夜晚版本', '雨天版本']
    : activeProjectType === 'product'
      ? ['正面展示', '45° 视角', '背面展示', '细节特写', '场景摆放', '包装展示']
      : SHOT_ACTION_PRESETS
  const assistScenePresets = activeProjectType === 'product'
    ? ['纯白背景', '浅灰棚拍', '木质桌面', '室内家居', '户外自然']
    : SHOT_SCENE_PRESETS
  const shotTemplates = Array.isArray(projectTypeDef.templates) ? projectTypeDef.templates : []

  useEffect(function () {
    if (newMode) return
    const target = nextSelectedProjectId({ projects, selectedId, activeId })
    if (target !== selectedId) setSelectedId(target)
  }, [projects, activeId, selectedId, newMode])

  useEffect(function () {
    if (newMode) return
    if (!selected) return
    if (draftProjectId === selected.id) return
    setDraft(projectDraftOf(selected))
    setDraftProjectId(selected.id)
    setCastIds(Array.isArray(selected.characterIds) ? selected.characterIds.slice() : [])
    setRoleToAdd('')
    setEditingShotId('')
    setShotFilter('all')
    setShotBatchFilter('all')
    setActiveTab(defaultProjectTab(selected.shots))
    setError('')
    setDeleteArmed(false)
    setArmedShotId('')
  }, [selected, draftProjectId, newMode])

  function resetProjectTransientState() {
    batchPreviewSeq.current += 1
    setBatchPreview(null)
    setBatchBusy('')
    setBatchError('')
    setBatchBudgetAccepted(false)
    setBatchProgress('')
    setBatchRunningIds([])
    setBatchShotIds([])
    setBatchAspect('')
    setBatchResolution('')
    setExpandedShotId('')
    setEditingShotId('')
    setShotEditDraft(emptyShotDraft())
    setShotFilter('all')
    setShotBatchFilter('all')
    setShotQuery('')
    setBatchDeleteTarget(null)
    setBatchDeleteBusy(false)
    setBatchDeleteError('')
    setShotRefTarget(null)
    setRoleRefTarget(null)
    setMatrixOpen(false)
    setStoryOpen(false)
    setStoryIncludeUnfinalized(false)
    setFinalsExportConfirm(null)
    setFinalsExportBusy(false)
    setAddShotOpen(false)
    setReviewModal(null)
    setCompareA(null)
    setCompareB(null)
    setReviewOpen(false)
    setReviewBusy(false)
    setReviewSummary('')
    setReviewStage('')
    setExportOpen(false)
    setExportPreview(null)
    setExportPreviewLoading(false)
    setExportPreviewError('')
    setTemplatesOpen(false)
    setTemplateSaveOpen(false)
    setDirectorOpen(false)
    setDirectorSelectId('')
    setImportResult(null)
    setRecords({})
    resetAssistState()
  }

  useEffect(function () {
    resetProjectTransientState()
    return () => {
      reviewPoll.current?.abort()
      reviewPoll.current = null
    }
  }, [selectedId])

  useEffect(function () {
    if (editorRef.current) editorRef.current.scrollTop = 0
  }, [selectedId, activeTab, newMode])

  // 离开新建流程（保存 / 应用建议 / 取消 / 切走）后立即丢弃草稿 AI 会话，
  // 避免下次新建项目时从共享的 draft 槽恢复上一个项目的分镜建议。
  useEffect(function () {
    if (!newMode) clearProjectAssistDraftThread()
  }, [newMode])

  useEffect(function () {
    if (!repairShotId) return
    const card = repairShotRef.current
    if (card) {
      card.focus({ preventScroll: true })
      card.scrollIntoView({ block: 'center' })
    }
    setRepairShotId('')
  }, [repairShotId])

  useEffect(function () {
    if (expandedShotId && !shots.some(function (shot) { return shot && shot.id === expandedShotId })) setExpandedShotId('')
    if (editingShotId && !shots.some(function (shot) { return shot && shot.id === editingShotId })) {
      setEditingShotId('')
      setShotEditDraft(emptyShotDraft())
    }
  }, [shots, expandedShotId, editingShotId])

  useEffect(function () {
    function onDocDown(ev) {
      const open = document.querySelectorAll(PROJECT_MENU_SELECTOR)
      open.forEach(function (details) {
        if (!details.contains(ev.target)) details.open = false
      })
    }
    function onDocKey(ev) {
      if (ev.key === 'Escape') closeProjectMenus()
    }
    document.addEventListener('mousedown', onDocDown, true)
    document.addEventListener('keydown', onDocKey)
    return function () {
      document.removeEventListener('mousedown', onDocDown, true)
      document.removeEventListener('keydown', onDocKey)
    }
  }, [])

  useEffect(function () {
    if (anyModalOpen) closeProjectMenus()
  }, [anyModalOpen])

  useEffect(function () {
    if (!addShotOpen) return
    const thread = addShotAiThreadKey()
    writeAiThread(thread.key, {
      projectId: thread.projectId,
      shotDraft: shotDraft,
      shotAddAiInstruction: shotAddAiInstruction,
      shotAddAiNote: shotAddAiNote,
      shotAddAiHistory: shotAddAiHistory,
      shotAddAiFeedback: shotAddAiFeedback,
    })
  }, [addShotOpen, selectedId, newMode, shotDraft, shotAddAiInstruction, shotAddAiNote, shotAddAiHistory, shotAddAiFeedback])

  useEffect(function () {
    if (typeof window === 'undefined' || !projectDirty) return undefined
    const handler = function (ev) {
      ev.preventDefault()
      ev.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return function () { window.removeEventListener('beforeunload', handler) }
  }, [projectDirty])

  useEffect(function () {
    if (!candidateKey) { setRecords({}); return }
    const controller = new AbortController()
    loadHistoryRecords(candidateKey.split(','), apiGet, controller.signal).then((map) => {
      if (!controller.signal.aborted) setRecords(map)
    }).catch((error) => {
      if (!controller.signal.aborted) toast('读取候选图片失败：' + error.message, 'error')
    })
    return () => controller.abort()
  }, [candidateKey, selectedId, recordsRevision])

  function resetAssistState() {
    setStyleInput('')
    setStylePresetPending(null)
    setStyleRefOpen(false)
    setStyleRefSource(null)
    setStyleRefBusy(false)
    setStyleRefError('')
    setStyleRefResult(null)
    setAssistOpen(false)
    setAssistTab('shots')
    setStyleReuseOpen(false)
    setShotAssistSelections({})
    setShotAssistCustom({})
    setShotAiDraft({})
    setAssistBusy('')
    setPosePicker(null)
  }

  function confirmDiscard(nextAction) {
    if (typeof window === 'undefined') return true
    if (projectDirty && !window.confirm('当前' + (newMode ? '新建项目' : '项目') + '有未保存的修改，' + (nextAction || '继续操作') + '会丢失这些修改。继续吗？')) return false
    if (shotEditDirty && !window.confirm('当前镜头有未保存的修改，' + (nextAction || '继续操作') + '会丢弃这些修改。继续吗？')) return false
    return true
  }

  function confirmDiscardShotEdit(action) {
    if (!shotEditDirty) return true
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true
    return window.confirm('当前镜头有未保存的修改，' + (action || '继续操作') + '会丢弃这些修改。继续吗？')
  }

  function discardShotEdit() {
    setEditingShotId('')
    setShotEditDraft(emptyShotDraft())
  }

  function toggleShotDetails(shot) {
    if (!shot) return
    const currentlyOpen = expandedShotId === shot.id
    if (currentlyOpen) {
      if (!confirmDiscardShotEdit('收起镜头')) return
      if (editingShotId === shot.id) discardShotEdit()
      setExpandedShotId('')
      return
    }
    if (!confirmDiscardShotEdit('切换镜头')) return
    if (editingShotId) discardShotEdit()
    setExpandedShotId(shot.id)
  }

  function startNew() {
    if (!confirmDiscard('新建项目')) return
    closeProjectMenus()
    // 新建项目草稿的 AI 分镜建议不能跨项目复用，否则会带出上一个项目的镜头。
    clearProjectAssistDraftThread()
    setNewMode(true)
    resetProjectTransientState()
    setSelectedId('')
    setDraft(emptyProjectDraft())
    setDraftProjectId('')
    setCastIds([])
    setRoleToAdd('')
    setEditingShotId('')
    setShotFilter('all')
    setActiveTab('settings')
    setError('')
    setDeleteArmed(false)
    setArmedShotId('')
    setShotDraft(emptyShotDraft())
  }

  function selectItem(project) {
    if (!project) return
    if (!newMode && selected && selected.id === project.id) return
    if (!confirmDiscard('切换项目')) return
    closeProjectMenus()
    const next = projectSwitchState(project)
    setNewMode(false)
    resetProjectTransientState()
    setSelectedId(next.selectedId)
    setDraft(next.draft)
    setDraftProjectId(next.draftProjectId)
    setCastIds(next.castIds)
    setRoleToAdd(next.roleToAdd)
    setEditingShotId(next.editingShotId)
    setShotFilter(next.shotFilter)
    setShotBatchFilter(next.batchFilter || 'all')
    setActiveTab(next.activeTab)
    setError(next.error)
    setDeleteArmed(next.deleteArmed)
    setArmedShotId(next.armedShotId)
  }

  function updateField(key, value) {
    setDraft(function (prev) { return Object.assign({}, prev || emptyProjectDraft(), { [key]: value }) })
  }

  function updateShotField(key, value) {
    setShotDraft(function (prev) { return Object.assign({}, prev || emptyShotDraft(), { [key]: value }) })
  }

  function defaultShotDraftForType() {
    const base = emptyShotDraft()
    const defAspect = projectTypeDef.defaultAspect || ''
    const defResolution = projectTypeDef.defaultResolution || ''
    if (defAspect && aspectChoices.indexOf(defAspect) >= 0) base.aspect = defAspect
    if (defResolution && resolutionChoices.indexOf(defResolution) >= 0) base.resolution = defResolution
    return base
  }

  async function persistCast(nextIds) {
    const prevIds = castIds.slice()
    setCastIds(nextIds.slice())
    setRoleToAdd('')
    if (!selected || newMode) return
    setCastBusy(true)
    setError('')
    try {
      const body = Object.assign(projectPayloadOf(projectDraftOf(selected)), { characterIds: nextIds.slice() })
      const r = await apiPut('/projects/' + encodeURIComponent(selected.id), body)
      const saved = r && r.project
      if (!saved) throw new Error('接口没有返回项目信息')
      const items = r && Array.isArray(r.items) ? r.items : projects.map(function (p) { return p.id === saved.id ? saved : p })
      if (props.onProjectsChanged) props.onProjectsChanged(items, null)
    } catch (e) {
      setCastIds(prevIds)
      setError('保存关联角色失败：' + String((e && e.message) || e))
    } finally { setCastBusy(false) }
  }

  function addCast(id) {
    const rid = String(id || '').trim()
    if (!rid || castIds.indexOf(rid) >= 0 || castBusy) return
    persistCast(castIds.concat([rid]))
  }

  function removeCast(id) {
    if (castBusy) return
    persistCast(castIds.filter(function (x) { return x !== id }))
  }

  function replaceProject(project) {
    if (!project) return
    const next = projects.map(function (p) { return p.id === project.id ? project : p })
    if (props.onProjectsChanged) props.onProjectsChanged(next, null)
  }

  function toast(message, kind) {
    if (props.showToast) props.showToast(message, kind)
  }

  async function saveProject() {
    if (busy) return
    if (!String(draft.name || '').trim()) { setError('项目名称不能为空'); return }
    const requestedType = normalizeProjectType(draft.type)
    setBusy('save')
    setError('')
    try {
      const body = Object.assign(projectPayloadOf(draft), { characterIds: castIds.slice() })
      const r = selected && !newMode
        ? await apiPut('/projects/' + encodeURIComponent(selected.id), body)
        : await apiPost('/projects', body)
      const saved = r && r.project
      if (!saved) throw new Error('接口没有返回项目信息')
      setNewMode(false)
      setSelectedId(saved.id)
      setDraftProjectId(saved.id)
      const returnedType = normalizeProjectType(saved.type)
      if (returnedType !== requestedType) {
        setDraft(Object.assign({}, projectDraftOf(saved), { type: requestedType }))
        setCastIds(Array.isArray(saved.characterIds) ? saved.characterIds.slice() : [])
        setRoleToAdd('')
        setDeleteArmed(false)
        if (props.onProjectsChanged) props.onProjectsChanged(r.items || [], null)
        const message = '项目类型未写入：当前 DSH 后台可能仍在运行旧版插件，请完全退出并重启 DSH 后再保存'
        setError(message)
        toast(message, 'error')
        return
      }
      setDraft(projectDraftOf(saved))
      setCastIds(Array.isArray(saved.characterIds) ? saved.characterIds.slice() : [])
      setRoleToAdd('')
      setDeleteArmed(false)
      if (props.onProjectsChanged) props.onProjectsChanged(r.items || [], null)
      if (newMode) setActiveTab('shots')
      toast('已保存项目「' + saved.name + '」', 'success')
    } catch (e) {
      setError('保存失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function applyProjectAssist(base, suggestion) {
    const shotList = suggestion && Array.isArray(suggestion.shots) ? suggestion.shots : []
    const appendOnly = !!(suggestion && suggestion.appendOnly) && !!selected && !newMode
    const nextDraft = Object.assign({}, draft, base || {}, (suggestion && suggestion.project) || {})
    if (!appendOnly && !String(nextDraft.name || '').trim()) throw new Error('项目名称不能为空')
    if (appendOnly && !shotList.length) throw new Error('AI 没有返回可追加的镜头')
    if (busy) throw new Error('当前有操作正在进行，请稍后再试')
    setBusy('assist')
    setError('')
    try {
      let finalProject = selected
      let beforeShots = selected && Array.isArray(selected.shots) ? selected.shots.length : 0
      let savedResponse = null
      if (!appendOnly) {
        const body = Object.assign(projectPayloadOf(nextDraft), { characterIds: castIds.slice() })
        savedResponse = selected && !newMode
          ? await apiPut('/projects/' + encodeURIComponent(selected.id), body)
          : await apiPost('/projects', body)
        const saved = savedResponse && savedResponse.project
        if (!saved) throw new Error('接口没有返回项目信息')
        finalProject = saved
        beforeShots = Array.isArray(saved.shots) ? saved.shots.length : 0
      }
      if (shotList.length) {
        const sres = await apiPost('/projects/' + encodeURIComponent(finalProject.id) + '/shots', { shots: shotList })
        if (sres && sres.project) finalProject = sres.project
      }
      if (props.onRefreshProjects) await props.onRefreshProjects()
      else if (appendOnly) replaceProject(finalProject)
      else if (props.onProjectsChanged && savedResponse && savedResponse.items) props.onProjectsChanged(savedResponse.items, null)
      setNewMode(false)
      setSelectedId(finalProject.id)
      setDraftProjectId(finalProject.id)
      setDraft(projectDraftOf(finalProject))
      setCastIds(Array.isArray(finalProject.characterIds) ? finalProject.characterIds.slice() : [])
      setDeleteArmed(false)
      const addedCount = Math.max(0, (Array.isArray(finalProject.shots) ? finalProject.shots.length : beforeShots) - beforeShots)
      if (addedCount) setActiveTab('shots')
      toast(appendOnly
        ? ('已追加 ' + addedCount + ' 个 AI 分镜镜头')
        : ('已应用 AI 建议：更新项目设定' + (addedCount ? '并追加 ' + addedCount + ' 个镜头' : '')), 'success')
      return finalProject
    } catch (e) {
      setError('应用 AI 建议失败：' + String((e && e.message) || e))
      throw e
    } finally { setBusy('') }
  }

  async function applyProjectAudit(audit, selectedShotIds) {
    if (!selected || newMode) throw new Error('请先保存或打开一个已有项目')
    const all = audit && Array.isArray(audit.shotSuggestions) ? audit.shotSuggestions : []
    const wanted = Array.isArray(selectedShotIds) && selectedShotIds.length ? selectedShotIds : null
    const list = all.filter(function (s) {
      if (!s || s.action !== 'rewrite' || !s.shotId || !s.prompt) return false
      return !wanted || wanted.indexOf(s.shotId) >= 0
    })
    if (!list.length) { toast('没有选中可应用的分镜改写建议', 'info'); return { applied: [], failed: [], project: selected } }
    if (busy) throw new Error('当前有操作正在进行，请稍后再试')
    setBusy('audit-apply')
    setError('')
    const applied = []
    const failed = []
    let finalProject = selected
    try {
      // 逐条写入并记录结果：单条失败不中断其余条目，最后明确汇报成功 / 失败数量。
      for (const item of list) {
        const patch = { prompt: item.prompt }
        if (item.outfit) { patch.outfitMode = 'text'; patch.outfit = item.outfit; patch.outfitRef = null }
        try {
          const r = await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(item.shotId), patch)
          if (r && r.project) finalProject = r.project
          applied.push(item.shotId)
        } catch (e) {
          failed.push({ shotId: item.shotId, title: item.title || '', message: String((e && e.message) || e) })
        }
      }
      if (applied.length) {
        replaceProject(finalProject)
        if (props.onRefreshProjects) {
          try { await props.onRefreshProjects() } catch (e) { /* 刷新失败不影响已写入的镜头 */ }
        }
      }
      if (failed.length) {
        const detail = failed.map(function (f) { return (f.title || f.shotId) + '（' + f.message + '）' }).join('；')
        const message = '已成功采用 ' + applied.length + ' 条，失败 ' + failed.length + ' 条：' + detail
        setError(message)
        toast('部分采用失败：成功 ' + applied.length + ' 条，失败 ' + failed.length + ' 条', 'error')
      } else {
        toast('已采用 ' + applied.length + ' 条分镜体检建议', 'success')
      }
      return { applied: applied, failed: failed, project: finalProject }
    } catch (e) {
      setError('采用分镜体检建议失败：' + String((e && e.message) || e))
      throw e
    } finally { setBusy('') }
  }

  async function sendProjectAssistToDirector(payload) {
    if (!selected || newMode) throw new Error('请先打开一个已有项目')
    const info = payload && typeof payload === 'object' ? payload : {}
    let targetProject = selected
    if (info.tab === 'shots' && info.result && info.result.shots && info.result.shots.length) {
      const base = info.form ? {
        name: String(info.form.name || '').trim(),
        brief: String(info.form.brief || '').trim(),
        styleKeywords: String(info.form.styleKeywords || '').trim(),
      } : {}
      targetProject = await applyProjectAssist(base, info.result)
    }
    const goalLines = []
    if (info.tab === 'audit' && info.audit) {
      const audit = info.audit
      goalLines.push('根据分镜体检结论继续批量生成与评审')
      if (audit.summary) goalLines.push(String(audit.summary).slice(0, 240))
      if (Array.isArray(audit.issues)) {
        for (const issue of audit.issues.slice(0, 5)) {
          if (issue && issue.message) goalLines.push(String(issue.message).slice(0, 160))
        }
      }
      if (audit.notes) goalLines.push(String(audit.notes).slice(0, 200))
    } else if (info.tab === 'shots' && info.result) {
      if (info.result.notes) goalLines.push(String(info.result.notes).slice(0, 240))
      if (info.form && info.form.brief) goalLines.push(String(info.form.brief).slice(0, 600))
    }
    const goal = goalLines.filter(Boolean).join('；').slice(0, 1200) || targetProject.brief || targetProject.name || ''
    const r = await apiPost('/director/runs', { projectId: targetProject.id, goal: goal })
    if (!r || !r.run) throw new Error('接口没有返回导演计划')
    setDirectorSelectId(r.run.id)
    setDirectorOpen(true)
    toast('已将项目交给 Director', 'success')
    return r.run
  }

  function setActiveProject() {
    if (!selected || !props.onSelectProject) return
    props.onSelectProject(selected.id)
    toast('已切换到项目「' + selected.name + '」', 'success')
  }

  async function deleteProject() {
    if (!selected || busy) return
    if (!deleteArmed) { setDeleteArmed(true); return }
    setBusy('delete')
    setError('')
    try {
      const r = await apiDelete('/projects/' + encodeURIComponent(selected.id))
      const items = r && Array.isArray(r.items) ? r.items : []
      const removedId = selected.id
      if (props.onProjectDeleted) props.onProjectDeleted(removedId)
      if (props.onProjectsChanged) props.onProjectsChanged(items, null)
      setDeleteArmed(false)
      if (items.length) selectItem(items[0])
      else startNew()
      toast('已删除项目', 'info')
    } catch (e) {
      setError('删除失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  function resetAddShotAi() {
    setShotAddAiInstruction('')
    setShotAddAiBusy(false)
    setShotAddAiNote('')
    setShotAddAiError('')
    setShotAddAiHistory([])
    setShotAddAiFeedback('')
  }

  function compactShotForAi(shot) {
    return {
      id: shot && shot.id || '',
      title: shot && shot.title || '',
      prompt: shot && (shot.prompt || shot.description) || '',
      mode: shot && shot.mode || '',
      aspect: shot && shot.aspect || '',
      resolution: shot && shot.resolution || '',
      style: shot && shot.style || '',
      outfit: shot && shot.outfit || '',
    }
  }

  function shotAssistContext() {
    const existingShots = selected && Array.isArray(selected.shots) ? selected.shots.map(compactShotForAi) : []
    return {
      projectId: selected && !newMode ? selected.id : '',
      type: draft.type || 'general',
      name: draft.name || '',
      brief: draft.brief || '',
      styleKeywords: draft.styleKeywords || '',
      palette: draft.palette || '',
      lighting: draft.lighting || '',
      camera: draft.camera || '',
      composition: draft.composition || '',
      avoid: draft.avoid || '',
      outfit: draft.outfit || '',
      notes: draft.notes || '',
      characterIds: castIds.slice(),
      existingShots: existingShots,
    }
  }

  function applyShotSuggestionToDraft(shot) {
    if (!shot) return
    setShotDraft(function (prev) {
      const base = Object.assign({}, prev || emptyShotDraft())
      const next = Object.assign({}, base, {
        title: String(shot.title || base.title || ''),
        prompt: String(shot.prompt || base.prompt || ''),
        mode: shot.mode || base.mode || 'free',
        aspect: shot.aspect || base.aspect || '',
        resolution: shot.resolution || base.resolution || '',
        style: shot.style !== undefined ? String(shot.style || '') : (base.style || ''),
        requirement: shot.requirement !== undefined ? String(shot.requirement || '') : (base.requirement || ''),
      })
      if (shot.outfitMode === 'text' || shot.outfit) {
        next.outfitMode = 'text'
        next.outfit = String(shot.outfit || '')
        next.outfitRef = null
      }
      return next
    })
  }

  async function generateAddShotAi(instruction, messages) {
    if (shotAddAiBusy) return
    const history = Array.isArray(messages) ? messages : []
    const followUp = history.length > 0
    const text = String(instruction !== undefined ? instruction : (followUp ? shotAddAiFeedback : shotAddAiInstruction) || '').trim()
    if (followUp && !text) return
    setShotAddAiBusy(true)
    setShotAddAiError('')
    try {
      const body = Object.assign({}, shotAssistContext(), {
        instruction: followUp ? '' : text,
      })
      const baseHistory = followUp ? history.slice() : []
      if (followUp) {
        // 以当前表单（包含用户手动修改）作为上一版基准，避免“继续反馈”把手改内容覆盖掉。
        const snapshot = compactShotForAi(shotDraft)
        if (snapshot.prompt) {
          let lastAssistant = -1
          for (let i = baseHistory.length - 1; i >= 0; i--) {
            if (baseHistory[i] && baseHistory[i].role === 'assistant') { lastAssistant = i; break }
          }
          if (lastAssistant >= 0) baseHistory[lastAssistant] = { role: 'assistant', content: JSON.stringify({ shot: snapshot }) }
          else baseHistory.push({ role: 'assistant', content: JSON.stringify({ shot: snapshot }) })
        }
        body.messages = baseHistory.concat([{ role: 'user', content: text }])
      }
      const r = await apiPost('/projects/shots/assist', body)
      const shot = r && r.shot ? r.shot : null
      if (!shot || !shot.prompt) throw new Error('接口没有返回镜头建议')
      applyShotSuggestionToDraft(shot)
      setShotAddAiNote((r && r.notes) || '')
      setShotAddAiHistory(followUp
        ? baseHistory.concat([{ role: 'user', content: text }, { role: 'assistant', content: JSON.stringify({ shot: shot }) }])
        : [{ role: 'assistant', content: JSON.stringify({ shot: shot }) }])
      setShotAddAiFeedback('')
    } catch (e) {
      setShotAddAiError(String((e && e.message) || e))
    } finally { setShotAddAiBusy(false) }
  }

  function refineAddShotAi(feedback) {
    if (!shotAddAiHistory.length) return
    const text = String(feedback !== undefined ? feedback : shotAddAiFeedback || '').trim()
    if (!text) return
    generateAddShotAi(text, shotAddAiHistory)
  }

  function addShotAiThreadKey() {
    const projectId = selected && !newMode ? selected.id : 'new'
    return { projectId: projectId, key: aiThreadStorageKey('add-shot', projectId) }
  }

  function openAddShot() {
    if (busy || !selected) return
    const thread = addShotAiThreadKey()
    const saved = readAiThread(thread.key)
    setError('')
    setShotAddError('')
    setShotAddAiError('')
    setShotAddAiBusy(false)
    if (saved && saved.projectId === thread.projectId && saved.shotDraft) {
      setShotDraft(Object.assign(defaultShotDraftForType(), saved.shotDraft || {}))
      setShotAddAiInstruction(String(saved.shotAddAiInstruction || ''))
      setShotAddAiNote(String(saved.shotAddAiNote || ''))
      setShotAddAiHistory(Array.isArray(saved.shotAddAiHistory) ? saved.shotAddAiHistory : [])
      setShotAddAiFeedback(String(saved.shotAddAiFeedback || ''))
    } else {
      resetAddShotAi()
      setShotDraft(defaultShotDraftForType())
    }
    setAddShotOpen(true)
  }

  function closeAddShot() {
    if (busy === 'shot-add' || shotAddAiBusy) return
    setShotAddError('')
    setAddShotOpen(false)
  }

  function openMatrixModal() {
    if (!selected || newMode) return
    setError('')
    setMatrixOpen(true)
  }

  function closeMatrixModal() {
    setMatrixOpen(false)
  }

  function applyMatrixResult(result) {
    if (result && result.project) replaceProject(result.project)
    setMatrixOpen(false)
    setShotFilter('all')
    setShotBatchFilter(result && result.batchId ? result.batchId : 'all')
    setActiveTab('shots')
    if (result) {
      const count = Array.isArray(result.shots) ? result.shots.length : 0
      const batchLabel = String(result.batchId || '').slice(-4)
      toast('已添加 ' + count + ' 个矩阵镜头（批次 ' + batchLabel + '）', 'success')
    }
  }

  async function addShot() {
    if (!selected || busy || shotAddAiBusy) return
    if (!String(shotDraft.title || shotDraft.prompt || '').trim()) {
      setShotAddError('镜头至少需要标题或提示词')
      return
    }
    setBusy('shot-add')
    setShotAddError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/shots', { shots: [shotDraft] })
      if (r && r.project) replaceProject(r.project)
      dropAiThread(addShotAiThreadKey().key)
      setShotDraft(defaultShotDraftForType())
      resetAddShotAi()
      setShotAddError('')
      setAddShotOpen(false)
      toast('已添加镜头', 'success')
    } catch (e) {
      setShotAddError('添加镜头失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function putShot(shotId, patch, successMessage) {
    if (!selected || busy) return false
    setBusy('shot:' + shotId)
    setError('')
    try {
      const r = await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(shotId), patch)
      if (r && r.project) replaceProject(r.project)
      if (successMessage) toast(successMessage, 'success')
      setArmedShotId('')
      return true
    } catch (e) {
      setError('更新镜头失败：' + String((e && e.message) || e))
      return false
    } finally { setBusy('') }
  }

  async function deleteShot(shot) {
    if (!selected || !shot || busy) return
    if (armedShotId !== shot.id) { setArmedShotId(shot.id); return }
    setBusy('shot:' + shot.id)
    setError('')
    try {
      const r = await apiDelete('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(shot.id))
      if (r && r.project) replaceProject(r.project)
      if (expandedShotId === shot.id) setExpandedShotId('')
      if (editingShotId === shot.id) discardShotEdit()
      setArmedShotId('')
      toast('已删除镜头', 'info')
    } catch (e) {
      setError('删除镜头失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  function updateShotParam(shot, key, value) {
    if (!shot || busy) return
    const patch = {}
    patch[key] = value
    putShot(shot.id, patch, key === 'aspect' ? '已更新镜头画幅' : '已更新镜头分辨率')
  }

  function toggleFinal(shot, historyId) {
    if (!shot || !historyId) return
    const next = shot.finalHistoryId === historyId ? '' : historyId
    putShot(shot.id, { finalHistoryId: next }, next ? '已设为定稿' : '已取消定稿')
  }

  async function setShotFinal(shot, historyId) {
    if (!shot || !historyId || busy) return false
    return putShot(shot.id, { finalHistoryId: historyId }, '已设为定稿')
  }

  async function markShotDiffIntent(hint) {
    if (!selected || newMode || busy) return
    const next = acknowledgeShotDiff(selected.intendedShotDiffs || {}, hint)
    setBusy('intent')
    setError('')
    try {
      const r = await apiPut('/projects/' + encodeURIComponent(selected.id), { intendedShotDiffs: next })
      if (r && r.project) replaceProject(r.project)
      toast('已标记为有意变化', 'success')
    } catch (e) {
      const message = String((e && e.message) || e)
      setError('标记有意变化失败：' + message)
      toast('标记有意变化失败：' + message, 'error')
    } finally { setBusy('') }
  }

  function closeMenu(e) {
    try {
      const details = e && e.currentTarget && e.currentTarget.closest ? e.currentTarget.closest('details') : null
      if (details) details.open = false
    } catch (x) { /* ignore */ }
  }

  function openStoryViewer() {
    if (!selected || newMode) return
    setStoryStartIndex(0)
    setStoryOpen(true)
  }

  function finalsDispositionFilename(disp, fallback) {
    let filename = ''
    const star = /filename\*=UTF-8''([^;]+)/i.exec(disp || '')
    if (star) { try { filename = decodeURIComponent(star[1]) } catch (e) { /* ignore */ } }
    if (!filename) {
      const plain = /filename="([^"]+)"/.exec(disp || '')
      if (plain) filename = plain[1]
    }
    return filename || fallback
  }

  async function fetchFinalsZipAndDownload(projectId) {
    const res = await fetch(API + '/projects/' + encodeURIComponent(projectId) + '/finals/export', { credentials: 'same-origin' })
    if (!res.ok) {
      let message = 'HTTP ' + res.status
      try { const data = await res.json(); if (data && data.error) message = data.error } catch (e) { /* ignore */ }
      throw new Error(message)
    }
    const blob = await res.blob()
    const fallback = (String((selected && selected.name) || draft.name || '项目').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 40) || '项目') + '-定稿.zip'
    const filename = finalsDispositionFilename(res.headers.get('content-disposition') || '', fallback)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 10000)
    return filename
  }

  async function exportFinalsZip() {
    if (!selected || newMode || finalsExportBusy) return
    setFinalsExportBusy(true)
    try {
      const preview = await apiGet('/projects/' + encodeURIComponent(selected.id) + '/finals/export/preview')
      if (!preview || !preview.count) {
        toast('项目还没有已定稿的镜头', 'info')
        return
      }
      const skipped = Array.isArray(preview.skipped) ? preview.skipped : []
      if (skipped.length) {
        setFinalsExportConfirm({ count: preview.count, skipped: skipped })
        return
      }
      const filename = await fetchFinalsZipAndDownload(selected.id)
      toast('已按顺序导出定稿 zip：' + filename, 'success')
    } catch (e) {
      toast('按顺序导出失败：' + String((e && e.message) || e), 'error')
    } finally {
      setFinalsExportBusy(false)
    }
  }

  async function confirmFinalsExport() {
    if (!selected || finalsExportBusy) return
    setFinalsExportBusy(true)
    try {
      const filename = await fetchFinalsZipAndDownload(selected.id)
      setFinalsExportConfirm(null)
      toast('已按顺序导出定稿 zip：' + filename, 'success')
    } catch (e) {
      toast('按顺序导出失败：' + String((e && e.message) || e), 'error')
    } finally {
      setFinalsExportBusy(false)
    }
  }

  function exportFinalList() {
    if (!selected || !finalizedShots.length) { toast('还没有定稿镜头', 'info'); return }
    const md = buildProjectFinalListMarkdown({
      type: draft.type,
      name: draft.name || selected.name,
      styleKeywords: draft.styleKeywords,
      brief: draft.brief,
    }, finalizedShots, records)
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = (String(selected.name || draft.name || '项目').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) || '项目') + '-定稿清单.md'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 1000)
    toast('已导出定稿清单', 'success')
  }

  function exportProjectBrief() {
    if (!selected || newMode) return
    const shots = Array.isArray(selected.shots) ? selected.shots : []
    const current = Object.assign({}, projectDraftOf(selected), draft, {
      name: (draft && draft.name) || selected.name || '',
      characterIds: Array.isArray(castIds) ? castIds.slice() : (Array.isArray(selected.characterIds) ? selected.characterIds.slice() : []),
    })
    const md = buildProjectBriefMarkdown(current, shots, {
      roles: roles,
      exportedAtText: new Date().toLocaleString(),
    })
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = (String(selected.name || draft.name || '项目').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) || '项目') + '-创作Brief.md'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 1000)
    toast('已导出创作 Brief 文档', 'success')
  }

  async function cleanupProjectRefs() {
    if (!selected || newMode || busy || importBusy) return
    setBusy('cleanup-refs')
    setError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/cleanup-refs', {})
      const project = r && r.project
      const items = r && Array.isArray(r.items) ? r.items : projects
      if (project) {
        if (props.onProjectsChanged) props.onProjectsChanged(items, null)
        if (selectedId === project.id) {
          const pd = projectDraftOf(project)
          setDraft(function (prev) {
            return Object.assign({}, prev || emptyProjectDraft(), { refs: pd.refs, outfitRef: pd.outfitRef })
          })
          setCastIds(Array.isArray(project.characterIds) ? project.characterIds.slice() : [])
        }
      }
      const total = Number(r && r.totalRemoved) || 0
      toast(total ? '已清理 ' + total + ' 个失效引用' : '项目里没有发现失效引用', total ? 'success' : 'info')
    } catch (e) {
      const message = '清理失效引用失败：' + String((e && e.message) || e)
      setError(message)
      toast(message, 'error')
    } finally { setBusy('') }
  }

  function loadProjectTemplatesList() {
    return apiGet('/project-templates').then(function (r) {
      const items = r && Array.isArray(r.items) ? r.items : []
      setProjectTemplates(items)
      return items
    })
  }

  function openTemplatesModal() {
    setTemplatesOpen(true)
    setTemplatesError('')
    setTemplateArmedId('')
    setTemplatesLoading(true)
    loadProjectTemplatesList().catch(function (e) {
      setTemplatesError('读取项目模板失败：' + String((e && e.message) || e))
    }).finally(function () { setTemplatesLoading(false) })
  }

  function openTemplateSaveModal() {
    if (!selected || newMode) return
    setTemplateSaveName((String(draft.name || selected.name || '项目').trim() || '项目') + ' 模板')
    setTemplateSaveDescription(String(draft.brief || ''))
    setTemplateSaveError('')
    setTemplateSaveOpen(true)
  }

  async function submitTemplateSave() {
    if (templateSaveBusy || !selected || newMode) return
    const name = String(templateSaveName || '').trim()
    if (!name) { setTemplateSaveError('请填写模板名称'); return }
    setTemplateSaveBusy(true)
    setTemplateSaveError('')
    try {
      const r = await apiPost('/project-templates', {
        projectId: selected.id,
        name: name,
        description: String(templateSaveDescription || '').trim(),
      })
      if (r && Array.isArray(r.items)) setProjectTemplates(r.items)
      setTemplateSaveOpen(false)
      toast('已保存为项目模板', 'success')
    } catch (e) {
      setTemplateSaveError('保存模板失败：' + String((e && e.message) || e))
    } finally { setTemplateSaveBusy(false) }
  }

  async function useProjectTemplate(tpl) {
    if (!tpl || templateUseBusy) return
    setTemplateUseBusy(tpl.id)
    setTemplatesError('')
    try {
      const r = await apiPost('/project-templates/' + encodeURIComponent(tpl.id) + '/apply', { name: tpl.name })
      const project = r && r.project
      if (!project) throw new Error('接口没有返回项目信息')
      const items = r && Array.isArray(r.items) ? r.items : projects
      if (props.onProjectsChanged) props.onProjectsChanged(items, project)
      selectItem(project)
      setTemplatesOpen(false)
      toast('已用模板「' + tpl.name + '」新建项目', 'success')
    } catch (e) {
      setTemplatesError('套用模板失败：' + String((e && e.message) || e))
    } finally { setTemplateUseBusy('') }
  }

  async function exportProjectTemplateFile(tpl) {
    if (!tpl || !tpl.id) return
    try {
      const res = await fetch(API + '/project-templates/' + encodeURIComponent(tpl.id) + '/export', { credentials: 'same-origin' })
      if (!res.ok) {
        let message = 'HTTP ' + res.status
        try { const data = await res.json(); if (data && data.error) message = data.error } catch (e) { /* ignore */ }
        throw new Error(message)
      }
      const blob = await res.blob()
      const disp = res.headers.get('content-disposition') || ''
      let filename = ''
      const star = /filename\*=UTF-8''([^;]+)/i.exec(disp)
      if (star) { try { filename = decodeURIComponent(star[1]) } catch (e) { /* ignore */ } }
      if (!filename) {
        const plain = /filename="([^"]+)"/.exec(disp)
        if (plain) filename = plain[1]
      }
      if (!filename) filename = (tpl.name || 'project-template') + '.iwb-template.json'
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 10000)
      toast('已导出模板：' + filename, 'success')
    } catch (e) {
      setTemplatesError('导出模板失败：' + String((e && e.message) || e))
    }
  }

  async function importProjectTemplateFile(file) {
    if (!file) return
    setTemplatesError('')
    try {
      const text = await file.text()
      let payload = null
      try { payload = JSON.parse(text) } catch (e) { throw new Error('模板文件不是合法 JSON') }
      const r = await apiPost('/project-templates/import', payload)
      if (r && Array.isArray(r.items)) setProjectTemplates(r.items)
      toast('已导入项目模板' + (r && r.template ? '：' + r.template.name : ''), 'success')
    } catch (e) {
      setTemplatesError('导入模板失败：' + String((e && e.message) || e))
    }
  }

  async function deleteProjectTemplate(tpl) {
    if (!tpl || tpl.builtIn || templateUseBusy) return
    if (templateArmedId !== tpl.id) { setTemplateArmedId(tpl.id); return }
    setTemplateUseBusy(tpl.id)
    setTemplatesError('')
    try {
      const r = await apiDelete('/project-templates/' + encodeURIComponent(tpl.id))
      if (r && Array.isArray(r.items)) setProjectTemplates(r.items)
      setTemplateArmedId('')
      toast('已删除项目模板', 'info')
    } catch (e) {
      setTemplatesError('删除模板失败：' + String((e && e.message) || e))
    } finally { setTemplateUseBusy('') }
  }

  function exportQueryOf(opts) {
    return buildExportQuery(opts || exportOptions)
  }

  function loadExportPreview(opts) {
    if (!selected || newMode) return
    const seq = ++exportPreviewSeq.current
    setExportPreviewLoading(true)
    setExportPreviewError('')
    apiGet('/projects/' + encodeURIComponent(selected.id) + '/export/preview' + exportQueryOf(opts)).then(function (r) {
      if (seq !== exportPreviewSeq.current) return
      setExportPreview(r || null)
    }).catch(function (e) {
      if (seq !== exportPreviewSeq.current) return
      setExportPreview(null)
      setExportPreviewError('读取导出预览失败：' + String((e && e.message) || e))
    }).finally(function () {
      if (seq === exportPreviewSeq.current) setExportPreviewLoading(false)
    })
  }

  function openExportModal() {
    if (!selected || newMode) return
    const opts = { includeAssets: true, includeRoles: true, includeFinals: true }
    setExportOptions(opts)
    setExportPreview(null)
    setExportPreviewError('')
    setExportOpen(true)
    loadExportPreview(opts)
  }

  function toggleExportOption(key, checked) {
    const next = Object.assign({}, exportOptions, { [key]: !!checked })
    setExportOptions(next)
    loadExportPreview(next)
  }

  async function downloadProjectExport() {
    if (!selected || newMode || exportBusy) return
    setExportBusy(true)
    setExportPreviewError('')
    try {
      const res = await fetch(API + '/projects/' + encodeURIComponent(selected.id) + '/export' + exportQueryOf(exportOptions), { credentials: 'same-origin' })
      if (!res.ok) {
        let message = 'HTTP ' + res.status
        try { const data = await res.json(); if (data && data.error) message = data.error } catch (e) { /* ignore */ }
        throw new Error(message)
      }
      const blob = await res.blob()
      const disp = res.headers.get('content-disposition') || ''
      let filename = ''
      const star = /filename\*=UTF-8''([^;]+)/i.exec(disp)
      if (star) { try { filename = decodeURIComponent(star[1]) } catch (e) { /* ignore */ } }
      if (!filename) {
        const plain = /filename="([^"]+)"/.exec(disp)
        if (plain) filename = plain[1]
      }
      if (!filename) filename = 'project-export.iwb-project.zip'
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 10000)
      toast('项目已导出：' + filename, 'success')
      setExportOpen(false)
    } catch (e) {
      setExportPreviewError('导出项目失败：' + String((e && e.message) || e))
    } finally { setExportBusy(false) }
  }

  function triggerProjectImport() {
    if (importBusy) return
    if (projectImportInputRef.current) projectImportInputRef.current.click()
  }

  async function importProjectFile(file) {
    if (!file || importBusy) return
    if (file.size > 256 * 1024 * 1024) { toast('项目包不能超过 256MB', 'error'); return }
    setImportBusy(true)
    try {
      const res = await fetch(API + '/projects/import', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/zip' }, body: file,
      })
      let data = null
      try { data = await res.json() } catch (e) { /* ignore */ }
      if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status))
      const project = data && data.project
      const items = data && Array.isArray(data.items) ? data.items : projects
      if (project) {
        if (props.onProjectsChanged) props.onProjectsChanged(items, project)
        selectItem(project)
      }
      setImportResult(data || { ok: true })
      toast('项目包已导入', 'success')
    } catch (e) {
      toast('导入项目失败：' + String((e && e.message) || e), 'error')
    } finally { setImportBusy(false) }
  }

  function addStyleKeywordFromInput() {
    const value = String(styleInput || '').trim()
    if (!value) return
    updateField('styleKeywords', normalizeStyleKeywords([draft.styleKeywords, value]))
    setStyleInput('')
  }

  function removeStyleKeyword(word) {
    updateField('styleKeywords', normalizeStyleKeywords(splitStyleKeywords(draft.styleKeywords).filter(function (k) { return k !== word })))
  }

  function styleHasContent(d) {
    return ['styleKeywords', 'palette', 'lighting', 'camera', 'composition', 'avoid'].some(function (k) {
      return !!String((d || {})[k] || '').trim()
    })
  }

  function styleFieldsOfPackage(pkg) {
    return {
      styleKeywords: pkg.keywords || '',
      palette: pkg.palette || '',
      lighting: pkg.lighting || '',
      camera: pkg.camera || '',
      composition: pkg.composition || '',
      avoid: pkg.avoid || '',
    }
  }

  function applyStyleFields(fields, mode) {
    if (!fields) return
    setDraft(function (prev) {
      const cur = Object.assign({}, prev || emptyProjectDraft())
      if (mode === 'merge') {
        cur.styleKeywords = normalizeStyleKeywords([cur.styleKeywords, fields.styleKeywords])
        ;['palette', 'lighting', 'camera', 'composition', 'avoid'].forEach(function (k) {
          if (!String(cur[k] || '').trim() && fields[k]) cur[k] = fields[k]
        })
        return cur
      }
      cur.styleKeywords = normalizeStyleKeywords([fields.styleKeywords])
      ;['palette', 'lighting', 'camera', 'composition', 'avoid'].forEach(function (k) {
        cur[k] = fields[k] || ''
      })
      return cur
    })
  }

  function applyStylePackage(pkg, mode) {
    if (!pkg) return
    applyStyleFields(styleFieldsOfPackage(pkg), mode)
    setStylePresetPending(null)
    toast(mode === 'merge' ? '已合并风格「' + pkg.label + '」' : '已应用风格「' + pkg.label + '」', 'success')
  }

  function requestApplyStylePackage(pkg) {
    if (!pkg) return
    if (styleHasContent(draft) && normalizeStyleKeywords([pkg.keywords]) !== normalizeStyleKeywords([draft.styleKeywords])) {
      setStylePresetPending(pkg)
      return
    }
    applyStylePackage(pkg, 'replace')
  }

  function applyReuseProjectStyle(project) {
    if (!project) return
    const src = projectDraftOf(project)
    applyStyleFields({
      styleKeywords: src.styleKeywords,
      palette: src.palette,
      lighting: src.lighting,
      camera: src.camera,
      composition: src.composition,
      avoid: src.avoid,
    }, 'replace')
    setStyleReuseOpen(false)
    toast('已沿用项目「' + (project.name || '未命名项目') + '」的风格设定', 'success')
  }

  function styleFieldsFromAnalysis(analysis) {
    const a = analysis && typeof analysis === 'object' ? analysis : {}
    const preset = STYLE_PRESETS.find(function (s) { return s.value === a.suggestedStyle })
    const words = []
    if (preset && preset.label) words.push(preset.label)
    if (a.style) words.push(a.style)
    if (Array.isArray(a.tags)) a.tags.slice(0, 4).forEach(function (t) { if (t) words.push(String(t)) })
    return {
      styleKeywords: normalizeStyleKeywords(words),
      palette: String(a.color || '').trim(),
      lighting: String(a.lighting || '').trim(),
      camera: String(a.camera || '').trim(),
      composition: String(a.composition || '').trim(),
      avoid: '',
    }
  }

  async function handleStyleRefUpload(file) {
    if (!file) return
    setStyleRefError('')
    setStyleRefResult(null)
    try {
      const dataUrl = await prepareReferenceDataUrl(file)
      setStyleRefSource({ kind: 'upload', dataUrl: dataUrl, name: file.name || '参考图', previewPath: dataUrl })
    } catch (e) {
      setStyleRefError('读取参考图失败：' + String((e && e.message) || e))
    }
  }

  function pickStyleRefHistory(shot) {
    if (!shot || !shot.finalHistoryId) return
    setStyleRefError('')
    setStyleRefResult(null)
    setStyleRefSource({
      kind: 'history',
      historyId: shot.finalHistoryId,
      name: (shot.title || '未命名镜头') + ' · 定稿',
      previewPath: historyImagePath(shot.finalHistoryId, 0),
    })
  }

  async function analyzeStyleRef() {
    if (!styleRefSource || styleRefBusy) return
    setStyleRefBusy(true)
    setStyleRefError('')
    setStyleRefResult(null)
    try {
      const source = styleRefSource
      const payload = {
        name: source.name || '参考图',
        mode: 'free',
        projectId: selected && !newMode ? selected.id : '',
        focus: '只提取画面的风格、艺术媒介、色彩、光线、景深、镜头语言与氛围，用于项目统一风格；不要复制画面中的具体人物身份、品牌或主体内容。',
      }
      if (source.kind === 'history') {
        payload.historyId = source.historyId
        payload.index = 0
        payload.source = { historyId: source.historyId, index: 0, name: source.name || '项目定稿' }
      } else {
        payload.dataUrl = source.dataUrl
      }
      const r = await apiPost('/reference/analyze', payload)
      const analysis = r && r.analysis
      if (!analysis) throw new Error('接口没有返回风格分析结果')
      setStyleRefResult(analysis)
    } catch (e) {
      setStyleRefError('提取风格失败：' + String((e && e.message) || e))
    } finally { setStyleRefBusy(false) }
  }

  function applyStyleRefResult() {
    if (!styleRefResult) return
    const fields = styleFieldsFromAnalysis(styleRefResult)
    setDraft(function (prev) {
      const cur = Object.assign({}, prev || emptyProjectDraft())
      if (fields.styleKeywords) cur.styleKeywords = fields.styleKeywords
      ;['palette', 'lighting', 'camera', 'composition'].forEach(function (k) {
        if (fields[k]) cur[k] = fields[k]
      })
      return cur
    })
    setStyleRefOpen(false)
    setStyleRefSource(null)
    setStyleRefResult(null)
    toast('已应用参考图提取的风格', 'success')
  }

  function openStyleAi() {
    setAssistTab('style')
    setAssistOpen(true)
  }

  function applyStyleAiOption(option) {
    if (!option) return
    applyStyleFields({
      styleKeywords: option.keywords || '',
      palette: option.palette || '',
      lighting: option.lighting || '',
      camera: option.camera || '',
      composition: option.composition || '',
      avoid: option.avoid || '',
    }, 'replace')
    toast('已应用 AI 推荐风格「' + (option.name || '方案') + '」', 'success')
  }

  function assistSelectionsOf(shot) {
    return (shot && shotAssistSelections[shot.id]) || { subjects: [], actions: [], scenes: [], cameras: [] }
  }

  function updateAssistSelection(shotId, group, updater) {
    if (!shotId) return
    setShotAssistSelections(function (prev) {
      const cur = prev[shotId] || { subjects: [], actions: [], scenes: [], cameras: [] }
      return Object.assign({}, prev, { [shotId]: Object.assign({}, cur, { [group]: updater(cur[group] || []) }) })
    })
    setShotAiDraft(function (prev) {
      if (!prev[shotId]) return prev
      const next = Object.assign({}, prev)
      delete next[shotId]
      return next
    })
  }

  function toggleAssistTag(shotId, group, value) {
    if (!value) return
    updateAssistSelection(shotId, group, function (list) {
      return list.indexOf(value) >= 0 ? list.filter(function (x) { return x !== value }) : list.concat([value])
    })
  }

  function addAssistTag(shotId, group, value) {
    const v = String(value || '').trim()
    if (!v) return
    updateAssistSelection(shotId, group, function (list) { return list.indexOf(v) >= 0 ? list : list.concat([v]) })
  }

  function updateShotAssistCustom(shotId, group, value) {
    setShotAssistCustom(function (prev) { return Object.assign({}, prev, { [shotId + ':' + group]: value }) })
  }

  function addShotAssistCustom(shotId, group) {
    const key = shotId + ':' + group
    const value = String(shotAssistCustom[key] || '').trim()
    if (!value) return
    addAssistTag(shotId, group, value)
    setShotAssistCustom(function (prev) { return Object.assign({}, prev, { [key]: '' }) })
  }

  function composeShotAssist(shot, sel) {
    const s = sel || { subjects: [], actions: [], scenes: [], cameras: [] }
    const subjects = s.subjects || []
    const actions = s.actions || []
    const scenes = s.scenes || []
    const cameras = s.cameras || []
    const parts = []
    if (subjects.length || scenes.length || actions.length) {
      let main = subjects.length ? subjects.join('、') : '画面主体'
      if (scenes.length) main += '在' + scenes.join('、')
      if (actions.length) main += '，' + actions.join('、')
      parts.push(main)
    }
    if (cameras.length) parts.push(cameras.join('、'))
    const style = normalizeStyleKeywords([draft.styleKeywords])
    if (style) parts.push(style)
    return parts.join('，')
  }

  function clearShotAiFor(shotId) {
    if (!shotId) return
    setShotAiDraft(function (prev) {
      if (!prev[shotId]) return prev
      const next = Object.assign({}, prev)
      delete next[shotId]
      return next
    })
    setShotAiHistory(function (prev) {
      if (!prev[shotId]) return prev
      const next = Object.assign({}, prev)
      delete next[shotId]
      return next
    })
    setShotAiFeedback(function (prev) {
      if (!prev[shotId]) return prev
      const next = Object.assign({}, prev)
      delete next[shotId]
      return next
    })
    setShotAiError(function (prev) {
      if (!prev[shotId]) return prev
      const next = Object.assign({}, prev)
      delete next[shotId]
      return next
    })
  }

  function saveShotPromptFromAssist(shot, text, mode) {
    const value = String(text || '').trim()
    if (!shot || !value) return
    if (mode === 'insert') {
      const base = String(shot.prompt || '').trim()
      const next = base ? (base.indexOf(value) >= 0 ? base : base + '，' + value) : value
      putShot(shot.id, { prompt: next }, '已插入分镜辅助描述')
    } else {
      putShot(shot.id, { prompt: value }, '已替换镜头描述')
    }
    clearShotAiFor(shot.id)
  }

  async function aiRewriteShot(shot, goal, options) {
    if (!shot || assistBusy) return
    const opts = options && typeof options === 'object' ? options : {}
    const fresh = opts.fresh === true
    const feedback = String(goal || '').trim()
    const sel = assistSelectionsOf(shot)
    const source = composeShotAssist(shot, sel) || shot.prompt || shot.description || shot.title || ''
    if (!String(source || '').trim()) { toast('请先选择分镜辅助标签或填写画面描述', 'info'); return }
    const draft = String(shotAiDraft[shot.id] || '').trim()
    const prior = (!fresh && draft)
      ? (Array.isArray(shotAiHistory[shot.id]) && shotAiHistory[shot.id].length
        ? shotAiHistory[shot.id]
        : [{ role: 'assistant', content: draft }])
      : []
    const followUp = !!(prior.length && !fresh)
    const instruction = feedback || (draft ? '请继续优化上一版，使画面描述更准确、更符合当前分镜。' : '优化分镜画面描述，补充动作、场景、构图与镜头语言')
    const messages = followUp
      ? (prior[prior.length - 1] && prior[prior.length - 1].role === 'user'
        ? prior.slice(0, -1).concat([{ role: 'user', content: instruction }])
        : prior.concat([{ role: 'user', content: instruction }]))
      : undefined
    setAssistBusy('ai:' + shot.id)
    setShotAiError(function (prev) {
      if (!prev[shot.id]) return prev
      const next = Object.assign({}, prev)
      delete next[shot.id]
      return next
    })
    try {
      const body = {
        prompt: source,
        mode: shot.mode || 'free',
        aspect: shot.aspect || '',
        resolution: shot.resolution || '',
        style: shot.style || '',
        projectId: selected && !newMode ? selected.id : '',
        shotId: shot.id || '',
        recentReview: (function () {
          const rec = shot.finalHistoryId ? records[shot.finalHistoryId] : (shot.historyId ? records[shot.historyId] : null)
          return reviewContextText(rec && rec.review).slice(0, 1600)
        })(),
        recentCompare: readCompareContext().slice(0, 1200),
        goal: followUp ? '' : (feedback || '根据当前分镜标签、角色与项目风格补全画面描述'),
      }
      if (followUp) body.messages = messages
      const r = await apiPost('/prompt/assist', body)
      const next = r && r.prompt ? String(r.prompt).trim() : ''
      if (!next) throw new Error('接口没有返回提示词')
      setShotAiDraft(function (prev) { return Object.assign({}, prev, { [shot.id]: next }) })
      setShotAiHistory(function (prev) {
        return Object.assign({}, prev, {
          [shot.id]: followUp ? messages.concat([{ role: 'assistant', content: next }]) : [{ role: 'assistant', content: next }],
        })
      })
      setShotAiFeedback(function (prev) {
        if (!prev[shot.id]) return prev
        const nextMap = Object.assign({}, prev)
        delete nextMap[shot.id]
        return nextMap
      })
      toast(followUp ? '已按你的反馈更新 AI 建议' : '已生成 AI 改写建议，可插入或替换提示词', 'success')
    } catch (e) {
      const msg = String((e && e.message) || e)
      setShotAiError(function (prev) { return Object.assign({}, prev, { [shot.id]: msg }) })
      toast('AI 改写失败：' + msg, 'error')
    } finally { setAssistBusy('') }
  }

  function aiRefineShot(shot) {
    if (!shot || assistBusy) return
    if (!String(shotAiDraft[shot.id] || '').trim()) { toast('先点「AI 起草镜头描述」生成一版建议，再继续调整', 'info'); return }
    const text = String(shotAiFeedback[shot.id] || '').trim()
    if (!text) { toast('告诉 AI 哪里需要调整', 'info'); return }
    aiRewriteShot(shot, text)
  }

  const ASSET_REF_ROLE = { poses: 'pose', scenes: 'scene', props: 'prop', outfits: 'outfit', hairs: 'extra' }

  function projectRefKey(ref) {
    const r = ref && typeof ref === 'object' ? ref : {}
    return [r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '', r.historyId || '', r.index || 0, r.roleId || '', r.refId || ''].join('|')
  }

  function projectRefPath(ref) {
    const r = ref && typeof ref === 'object' ? ref : {}
    if (r.type === 'library') return libraryFilePath(r, r.file)
    if (r.type === 'upload') return API + '/file?tmp=' + encodeURIComponent(r.tmpId || '')
    if (r.type === 'history') return historyImagePath(r.historyId, r.index || 0)
    if (r.type === 'role' && r.roleId && r.refId) return roleRefPath(r.roleId, r.refId)
    return ''
  }

  function projectRefTypeLabel(ref) {
    const r = ref && typeof ref === 'object' ? ref : {}
    if (r.type === 'library') return '素材库 · ' + (CAT_LABELS[r.category] || r.category || '素材')
    if (r.type === 'upload') return '上传参考'
    if (r.type === 'history') return '历史结果'
    if (r.type === 'role') return '角色参考'
    return '参考图'
  }

  function addProjectRefs(newRefs) {
    if (!Array.isArray(newRefs) || !newRefs.length) return
    setDraft(function (prev) {
      const cur = Object.assign({}, prev || emptyProjectDraft())
      const refs = Array.isArray(cur.refs) ? cur.refs.slice() : []
      const seen = refs.map(projectRefKey)
      newRefs.forEach(function (ref) {
        if (!ref || refs.length >= 10) return
        const key = projectRefKey(ref)
        if (seen.indexOf(key) >= 0) return
        seen.push(key)
        refs.push(ref)
      })
      return Object.assign({}, cur, { refs: refs })
    })
  }

  function removeProjectRef(ref) {
    const key = projectRefKey(ref)
    updateField('refs', (Array.isArray(draft.refs) ? draft.refs : []).filter(function (item) { return projectRefKey(item) !== key }))
  }

  async function uploadProjectRefFiles(files) {
    const list = Array.from(files || [])
    if (!list.length) return
    setProjectRefUploading(true)
    let added = 0
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i]
        if (!/^image\//.test(file.type)) { toast('只支持图片文件：' + file.name, 'error'); continue }
        if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB：' + file.name, 'error'); continue }
        try {
          const dataUrl = await prepareReferenceDataUrl(file)
          const r = await apiPost('/upload-ref', { name: file.name, dataUrl: dataUrl })
          const saved = r && r.ref
          if (!saved || !saved.id) continue
          addProjectRefs([{ type: 'upload', tmpId: saved.id, name: saved.name || file.name, label: saved.name || file.name, role: 'reference' }])
          added++
        } catch (e) {
          toast('上传参考图失败：' + String((e && e.message) || e), 'error')
        }
      }
      if (added) toast('已添加 ' + added + ' 张项目固定参考', 'success')
    } finally { setProjectRefUploading(false) }
  }

  async function openAssetPicker(target, shotId, category) {
    const cat = CATS.indexOf(category) >= 0 ? category : 'scenes'
    setPosePicker({ target: target, shotId: shotId || '', category: cat, items: [], loading: true, error: '' })
    try {
      const r = await apiGet('/library?summary=1&category=' + encodeURIComponent(cat) + '&limit=40&offset=0')
      setPosePicker(function (prev) {
        if (!prev || prev.target !== target || prev.shotId !== (shotId || '') || prev.category !== cat) return prev
        return Object.assign({}, prev, { items: r && Array.isArray(r.items) ? r.items : [], loading: false, error: '' })
      })
    } catch (e) {
      setPosePicker(function (prev) {
        if (!prev || prev.target !== target || prev.shotId !== (shotId || '') || prev.category !== cat) return prev
        return Object.assign({}, prev, { items: [], loading: false, error: String((e && e.message) || e) })
      })
    }
  }

  function changeAssetPickerCategory(category) {
    if (!posePicker) return
    openAssetPicker(posePicker.target, posePicker.shotId, category)
  }

  function applyAssetItem(item) {
    const picker = posePicker
    if (!picker || !item) return
    const category = item.category || picker.category || 'scenes'
    const file = item.cover || (item.images && item.images[0] && item.images[0].file) || ''
    const role = ASSET_REF_ROLE[category] || 'extra'
    const ref = { type: 'library', category: category, id: item.id, file: file, role: role, label: item.name || '素材参考', name: item.name || '' }
    if (picker.target === 'project') {
      addProjectRefs([ref])
      setPosePicker(null)
      toast('已添加项目固定参考', 'success')
      return
    }
    const shot = shots.find(function (s) { return s.id === picker.shotId })
    if (!shot) { setPosePicker(null); return }
    const refs = Array.isArray(shot.refs) ? shot.refs.slice() : []
    const exists = refs.some(function (r) { return r && r.type === 'library' && r.category === category && r.id === item.id })
    if (!exists && file) {
      if (refs.length >= 10) { toast('这个镜头的参考图已满（最多 10 张）', 'error'); return }
      refs.push(ref)
    }
    if (item.name && category === 'poses') addAssistTag(shot.id, 'actions', item.name)
    if (item.name && (category === 'scenes' || category === 'props')) addAssistTag(shot.id, 'scenes', item.name)
    putShot(shot.id, { refs: refs }, '已添加素材参考')
    setPosePicker(null)
  }

  function shotAssetButtons(shot, shotBusy) {
    const cats = activeProjectType === 'scene'
      ? [['scenes', '场景素材'], ['props', '道具素材']]
      : activeProjectType === 'product'
        ? [['props', '道具素材'], ['scenes', '场景素材']]
        : [['poses', '姿势素材']]
    const buttons = cats.map(function (entry) {
      return h('button', {
        key: 'asset:' + entry[0], type: 'button', className: 'iwb-shot-assist-chip ghost',
        disabled: !!shotBusy || !!assistBusy,
        title: '从素材库选择' + entry[1],
        onClick: function () { openAssetPicker('shot', shot.id, entry[0]) },
      }, entry[1])
    })
    buttons.push(h('label', {
      key: 'ref-file', className: 'iwb-shot-assist-chip ghost iwb-shot-assist-file',
      title: '上传参考图识别动作 / 场景 / 镜头语言',
    }, [
      h('input', {
        key: 'in', type: 'file', accept: 'image/*', style: { display: 'none' },
        disabled: !!shotBusy || !!assistBusy,
        onChange: function (e) {
          const file = e.target.files && e.target.files[0]
          e.target.value = ''
          if (file) analyzeShotRef(shot, file)
        },
      }),
      assistBusy === 'ref:' + shot.id ? '识别中…' : '参考图识别',
    ]))
    return buttons
  }

  async function analyzeShotRef(shot, file) {
    if (!shot || !file || assistBusy) return
    setAssistBusy('ref:' + shot.id)
    try {
      const dataUrl = await prepareReferenceDataUrl(file)
      const r = await apiPost('/reference/analyze', {
        dataUrl: dataUrl,
        name: file.name || '参考图',
        mode: shot.mode || 'free',
        projectId: selected && !newMode ? selected.id : '',
        prompt: shot.prompt || '',
        focus: '提取动作姿态、场景、构图与镜头语言，用于分镜画面描述辅助；不要复制人物身份、服装品牌或画面文字。',
      })
      const a = (r && r.analysis) || {}
      setShotAssistSelections(function (prev) {
        const cur = prev[shot.id] || { subjects: [], actions: [], scenes: [], cameras: [] }
        const add = function (list, value) {
          const v = String(value || '').trim()
          if (!v) return list
          return list.indexOf(v) >= 0 ? list : list.concat([v])
        }
        return Object.assign({}, prev, {
          [shot.id]: Object.assign({}, cur, {
            actions: add(cur.actions, a.pose),
            scenes: add(cur.scenes, a.background),
            cameras: add(add(cur.cameras, a.camera), a.composition),
          }),
        })
      })
      setShotAiDraft(function (prev) {
        if (!prev[shot.id]) return prev
        const next = Object.assign({}, prev)
        delete next[shot.id]
        return next
      })
      toast('已识别参考图，已填入动作 / 场景 / 镜头语言，可调整后插入提示词', 'success')
    } catch (e) {
      toast('参考图识别失败：' + String((e && e.message) || e), 'error')
    } finally { setAssistBusy('') }
  }

  function startEditShot(shot) {
    if (!shot) return
    if (editingShotId && editingShotId !== shot.id && !confirmDiscardShotEdit('切换镜头')) return
    const legacy = shot.mode === 'sheet'
    setExpandedShotId(shot.id)
    setEditingShotId(shot.id)
    setShotEditDraft(shotEditDraftOf(shot))
    if (legacy) toast('旧版设定图模式已下线，保存时将改为自由创作并保留原提示词', 'info')
  }

  function updateShotEdit(key, value) {
    setShotEditDraft(function (prev) { return Object.assign({}, prev || emptyShotDraft(), { [key]: value }) })
  }

  async function saveShotEdit(shot) {
    if (!shot || busy) return
    if (!String(shotEditDraft.title || shotEditDraft.prompt || '').trim()) {
      setError('镜头至少需要标题或提示词')
      return
    }
    const ok = await putShot(shot.id, {
      title: shotEditDraft.title,
      prompt: shotEditDraft.prompt,
      requirement: shotEditDraft.requirement,
      mode: shotEditDraft.mode,
      aspect: shotEditDraft.aspect,
      resolution: shotEditDraft.resolution,
      style: shotEditDraft.style,
      outfitMode: shotEditDraft.outfitMode || 'inherit',
      outfit: shotEditDraft.outfit || '',
      outfitRef: shotEditDraft.outfitRef || null,
    }, '已保存镜头修改')
    if (ok) {
      // 手动编辑后会成为新的基线，清掉旧 AI 线程，避免下次继续优化回退到手改前。
      clearShotAiFor(shot.id)
      setEditingShotId('')
      setShotEditDraft(emptyShotDraft())
    }
  }

  async function reviewProjectCandidates() {
    if (reviewBusy || reviewPoll.current || !reviewBatch.ids.length) return
    const controller = new AbortController()
    reviewPoll.current = controller
    const { signal } = controller
    setReviewBusy(true)
    setReviewStage('提交批量评图…')
    setReviewSummary('')
    try {
      const started = await apiPost('/history/review/batch', {
        historyIds: reviewBatch.ids,
        projectId: selected ? selected.id : '',
      })
      if (signal.aborted) return
      const jobId = started && started.jobId
      if (!jobId) throw new Error('批量评图没有返回任务 id')
      let job = null
      for (let i = 0; i < 600; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, 700) })
        if (signal.aborted) return
        job = await apiGet('/job?id=' + encodeURIComponent(jobId), { signal })
        if (signal.aborted) return
        if (!job || job.status !== 'running') break
        setReviewStage(job.stage || '批量评图中…')
      }
      if (!job || job.status === 'running') throw new Error('批量评图超时，可在任务中心查看')
      setRecordsRevision((value) => value + 1)
      if (job.status === 'cancelled') {
        setReviewSummary('批量评图已取消')
        return
      }
      if (job.status === 'failed') throw new Error(job.error || '批量评图失败')
      const result = job.result || null
      const summary = result
        ? ('新评 ' + (result.reviewed || 0) + ' 张' + (result.alreadyReviewed ? '，跳过已有 ' + result.alreadyReviewed + ' 张' : '') + (result.failed ? '，失败 ' + result.failed + ' 张' : '') + (result.averageOverall != null ? '，平均 ' + result.averageOverall + ' 分' : ''))
        : '批量评图完成'
      setReviewSummary(summary)
      toast('批量评图完成：' + summary, result && result.failed ? 'info' : 'success')
    } catch (e) {
      if (signal.aborted) return
      setReviewSummary('')
      toast('批量评图失败：' + String((e && e.message) || e), 'error')
    } finally {
      if (reviewPoll.current === controller) {
        reviewPoll.current = null
        setReviewBusy(false)
        setReviewStage('')
      }
    }
  }

  function closeBatchPreview() {
    if (batchBusy === 'confirm' || batchBusy === 'running') return
    batchPreviewSeq.current++
    setBatchPreview(null)
    setBatchShotIds([])
    setBatchAspect('')
    setBatchResolution('')
    setBatchError('')
    setBatchBudgetAccepted(false)
    setBatchBusy('')
  }

  async function requestBatchPreview(ids, aspectValue, resolutionValue) {
    if (!selected || !Array.isArray(ids) || !ids.length) return
    const seq = ++batchPreviewSeq.current
    setBatchBusy('preview')
    setBatchError('')
    setBatchBudgetAccepted(false)
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/batch-generate/preview', {
        shotIds: ids,
        aspect: aspectValue || '',
        resolution: resolutionValue || '',
        sessionId: props.sessionId || '',
      })
      if (seq !== batchPreviewSeq.current) return
      if (!r || !Array.isArray(r.items)) throw new Error('预览接口返回格式错误')
      setBatchPreview(r)
    } catch (e) {
      if (seq !== batchPreviewSeq.current) return
      const message = String((e && e.message) || e)
      setBatchError('准备预览失败：' + message)
      toast('准备批量生成失败：' + message, 'error')
    } finally {
      if (seq === batchPreviewSeq.current) setBatchBusy('')
    }
  }

  function requestDeleteBatch(batchId) {
    if (!selected || !batchId || busy) return
    const list = shots.filter(function (shot) { return shot.batchId === batchId })
    if (!list.length) { toast('没有找到要删除的镜头', 'info'); return }
    if (list.some(function (shot) { return batchRunningIds.indexOf(shot.id) >= 0 })) {
      toast('有镜头正在生成，请先取消或等待完成', 'error')
      return
    }
    setBatchDeleteError('')
    setBatchDeleteTarget({
      batchId: batchId,
      total: list.length,
      finalizedCount: list.filter(function (shot) { return shot.status === 'done' && !!shot.finalHistoryId }).length,
    })
  }

  async function confirmDeleteBatch() {
    if (!selected || !batchDeleteTarget || batchDeleteBusy || busy) return
    const batchId = batchDeleteTarget.batchId
    setBatchDeleteBusy(true)
    setBatchDeleteError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/shots/batch', { action: 'delete', batchId: batchId })
      if (r && r.project) replaceProject(r.project)
      if (shotBatchFilter === batchId) setShotBatchFilter('all')
      setBatchDeleteTarget(null)
      toast('已删除本批 ' + (Number(r && r.removed) || 0) + ' 个镜头', 'info')
    } catch (e) {
      const message = String((e && e.message) || e)
      setBatchDeleteError('删除批次失败：' + message)
      toast('删除批次失败：' + message, 'error')
    } finally {
      setBatchDeleteBusy(false)
    }
  }

  function openShotRefModal(shot, record) {
    if (!shot || !record || !record.id) return
    setShotRefTarget({ shot: shot, record: record })
  }

  function handleShotRefSaved(result) {
    if (result && result.project) replaceProject(result.project)
    toast('已设为镜头参考', 'success')
  }

  function openRoleRefModal(shot, record, mode) {
    if (!record || !record.id) return
    const roleIds = effectiveRoleIds(selected, shot)
    const defaultRoleId = roleIds[0] || (selected && Array.isArray(selected.characterIds) ? selected.characterIds[0] : '') || ''
    setRoleRefTarget({
      record: record,
      mode: mode === 'baseline' ? 'baseline' : 'ref',
      defaultRoleId: defaultRoleId,
      defaultLabel: shot && shot.title ? shot.title : '',
    })
  }

  function handleRoleRefSaved() {
    if (typeof props.onRefreshRoles === 'function') {
      try { props.onRefreshRoles() } catch (e) { /* 刷新角色库失败不影响参考图已保存 */ }
    }
  }

  function openBatchPreview(shotIds) {
    if (!selected || batchBusy) return
    const explicit = Array.isArray(shotIds) ? shotIds.filter(Boolean) : null
    const targets = explicit && explicit.length
      ? shots.filter(function (shot) { return explicit.indexOf(shot.id) >= 0 })
      : shots.filter(function (shot) { return shot.status === 'planned' || shot.status === 'failed' })
    if (!targets.length) { toast(explicit ? '没有可生成的镜头' : '没有待生成或失败的镜头', 'info'); return }
    const ids = targets.map(function (shot) { return shot.id })
    const single = explicit && explicit.length === 1 ? targets[0] : null
    const initAspect = single ? (single.aspect || '') : ''
    const initResolution = single ? (single.resolution || '') : ''
    setBatchShotIds(ids)
    setBatchAspect(initAspect)
    setBatchResolution(initResolution)
    requestBatchPreview(ids, initAspect, initResolution)
  }

  function changeBatchAspect(value) {
    setBatchAspect(value)
    if (batchShotIds.length) requestBatchPreview(batchShotIds, value, batchResolution)
  }

  function changeBatchResolution(value) {
    setBatchResolution(value)
    if (batchShotIds.length) requestBatchPreview(batchShotIds, batchAspect, value)
  }

  async function confirmBatchGenerate() {
    if (!batchPreview || batchBusy) return
    const budget = batchPreview.budget || {}
    if (budget.blocked) { setBatchError(budget.message || '本次批量生成已被预算策略阻止'); return }
    if (budget.requiresConfirmation && !batchBudgetAccepted) { setBatchError('请先勾选确认超出预算'); return }
    if (!batchPreview.confirmToken || !batchPreview.count) { setBatchError('没有可执行的镜头'); return }
    const appliedAspect = batchAspect
    const appliedResolution = batchResolution
    setBatchBusy('confirm')
    setBatchError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/batch-generate', {
        confirmToken: batchPreview.confirmToken,
        sessionId: props.sessionId || '',
        budgetOverride: budget.requiresConfirmation === true,
      })
      const jobId = r && r.jobId
      if (!jobId) throw new Error('接口没有返回任务 ID')
      const previewShotIds = (batchPreview.items || []).filter(function (it) { return it && it.ok && it.shotId }).map(function (it) { return it.shotId })
      const shotIds = Array.isArray(r.shotIds) && r.shotIds.length ? r.shotIds : previewShotIds
      if ((appliedAspect || appliedResolution) && shotIds.length) {
        const paramPatch = {}
        if (appliedAspect) paramPatch.aspect = appliedAspect
        if (appliedResolution) paramPatch.resolution = appliedResolution
        for (let i = 0; i < shotIds.length; i++) {
          try {
            await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(shotIds[i]), paramPatch)
          } catch (e) { /* 单个镜头参数回写失败不阻塞生成 */ }
        }
      }
      setBatchPreview(null)
      setBatchBudgetAccepted(false)
      setBatchRunningIds(shotIds.slice())
      setBatchBusy('running')
      setBatchProgress('排队中…')
      let job = null
      for (let i = 0; i < 600; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, 700) })
        job = await apiGet('/job?id=' + encodeURIComponent(jobId))
        if (!job || job.status !== 'running') break
        setBatchProgress(job.stage || '批量生成中…')
      }
      if (!job || job.status === 'running') throw new Error('批量生成超时，可在任务中心查看')
      const items = Array.isArray(job.items) ? job.items : []
      let attached = 0
      for (let i = 0; i < shotIds.length; i++) {
        const sid = shotIds[i]
        const item = items[i]
        if (!sid || !item) continue
        if (item.status === 'done' && item.historyId) {
          try {
            await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(sid), {
              historyId: item.historyId,
              candidateHistoryIds: [item.historyId],
              status: 'done',
            })
            attached++
          } catch (e) { /* 单个镜头回填失败不阻塞其它镜头 */ }
        } else if (item.status === 'failed') {
          const old = shots.find(function (shot) { return shot.id === sid })
          if (old && old.status === 'planned') {
            try {
              await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(sid), { status: 'failed' })
            } catch (e) { /* ignore */ }
          }
        }
      }
      if (props.onRefreshProjects) await props.onRefreshProjects()
      const failedCount = Number(job.failed) || 0
      const cancelledCount = Number(job.cancelled) || 0
      const summary = attached + ' 个镜头完成' + (failedCount ? '，' + failedCount + ' 个失败' : '') + (cancelledCount ? '，' + cancelledCount + ' 个取消' : '')
      toast('批量生成结束：' + summary, failedCount || cancelledCount ? 'info' : 'success')
    } catch (e) {
      const message = String((e && e.message) || e)
      setBatchError(message)
      toast('批量生成失败：' + message, 'error')
    } finally {
      setBatchRunningIds([])
      setBatchBusy('')
      setBatchProgress('')
    }
  }

  async function openShotReview(record, force) {
    if (!record || !record.id) return
    if (!force && record.review && typeof record.review === 'object') {
      setReviewModal({ record: record, busy: false, result: record.review, error: '' })
      return
    }
    const base = Object.assign({}, record, { id: record.id, files: record.files && record.files.length ? record.files : [''], prompt: record.prompt || '' })
    setReviewModal({ record: base, busy: true, result: base.review || null, error: '' })
    try {
      const r = await apiPost('/history/' + encodeURIComponent(base.id) + '/review', { projectId: selected ? selected.id : '' })
      const review = r && r.review
      const updated = review ? Object.assign({}, base, { review: review }) : base
      if (review) setRecords(function (prev) { return Object.assign({}, prev, { [base.id]: Object.assign({}, prev[base.id] || base, { review: review }) }) })
      setReviewModal({ record: updated, busy: false, result: review || null, error: '' })
      if (review) toast('AI 评图完成', 'success')
    } catch (e) {
      setReviewModal({ record: base, busy: false, result: null, error: String((e && e.message) || e) })
    }
  }

  function modeLabelOf(id) {
    const m = FALLBACK_MODES[id]
    return m ? m.label : (id || 'free')
  }

  const field = function (key, label, opts) {
    const o = opts || {}
    return h('label', { key: key, className: cx('iwb-project-field', o.wide && 'iwb-project-field-wide') }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, label),
      o.multiline
        ? h('textarea', {
          className: 'iwb-textarea', rows: o.rows || 2, value: draft[key] || '',
          placeholder: o.placeholder || '',
          onChange: function (e) { updateField(key, e.target.value) },
        })
        : h('input', {
          type: 'text', className: 'iwb-input', value: draft[key] || '',
          placeholder: o.placeholder || '',
          onChange: function (e) { updateField(key, e.target.value) },
        }),
    ])
  }

  function assistRow(shot, shotBusy, label, group, options, extraNodes) {
    const sel = assistSelectionsOf(shot)
    const selectedList = sel[group] || []
    const optionValues = options.map(function (o) { return typeof o === 'string' ? o : o.value })
    const customKey = shot.id + ':' + group
    const buttons = options.map(function (o) {
      const value = typeof o === 'string' ? o : o.value
      const text = typeof o === 'string' ? o : o.label
      const active = selectedList.indexOf(value) >= 0
      return h('button', {
        key: value, type: 'button',
        className: cx('iwb-shot-assist-chip', active && 'active'),
        disabled: shotBusy, title: text,
        onClick: function () { toggleAssistTag(shot.id, group, value) },
      }, text)
    })
    selectedList.forEach(function (value) {
      if (optionValues.indexOf(value) >= 0) return
      buttons.push(h('button', {
        key: 'sel:' + value, type: 'button',
        className: 'iwb-shot-assist-chip active', disabled: shotBusy, title: value,
        onClick: function () { toggleAssistTag(shot.id, group, value) },
      }, value))
    })
    if (extraNodes && extraNodes.length) extraNodes.forEach(function (node) { buttons.push(node) })
    if (group !== 'subjects') {
      buttons.push(h('input', {
        key: 'custom-input', type: 'text', className: 'iwb-input small iwb-shot-assist-custom',
        value: shotAssistCustom[customKey] || '', placeholder: '+ 自定义', disabled: shotBusy,
        'aria-label': label + '自定义',
        onChange: function (e) { updateShotAssistCustom(shot.id, group, e.target.value) },
        onKeyDown: function (e) {
          if (e.key === 'Enter') { e.preventDefault(); addShotAssistCustom(shot.id, group) }
        },
      }))
    }
    return h('div', { key: group, className: 'iwb-shot-assist-row' }, [
      h('span', { key: 'l', className: 'iwb-shot-assist-row-label' }, label),
      h('div', { key: 'c', className: 'iwb-shot-assist-chips' }, buttons.length ? buttons : [
        h('span', { key: 'empty', className: 'iwb-empty-sub' }, group === 'subjects' ? '先在项目设定关联角色' : '暂无可选项'),
      ]),
    ])
  }

  const shotCard = function (shot, index) {
    const running = batchRunningIds.indexOf(shot.id) >= 0
    const stage = stageOfShot(shot)
    const candidates = shotCandidateIdsOf(shot)
    const shotBusy = busy === 'shot:' + shot.id || running
    const editing = editingShotId === shot.id
    const primaryResultId = shot.finalHistoryId || shot.historyId || ''
    const primaryResult = primaryResultId ? records[primaryResultId] || null : null
    const assistSel = assistSelectionsOf(shot)
    const composedAssist = composeShotAssist(shot, assistSel)
    const previewText = shotAiDraft[shot.id] || composedAssist || shot.prompt || shot.description || ''
    const canApplyPreview = !!(shotAiDraft[shot.id] || composedAssist)
    const shotAiFeedbackText = shotAiFeedback[shot.id] || ''
    const shotAiLog = (Array.isArray(shotAiHistory[shot.id]) ? shotAiHistory[shot.id] : [])
      .filter(function (m) { return m && m.role === 'user' && m.content }).slice(-3)
    const styleSummary = normalizeStyleKeywords([draft.styleKeywords])
    const editField = function (key, label, placeholder) {
      return h('label', { key: key, className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, label),
        h('input', {
          key: 'i', type: 'text', className: 'iwb-input', value: shotEditDraft[key] || '', placeholder: placeholder || '',
          onChange: function (e) { updateShotEdit(key, e.target.value) },
        }),
      ])
    }
    const editBody = editing ? h('div', { key: 'edit', className: 'iwb-project-shot-edit' }, [
      shotTemplates.length ? h('div', { key: 'templates', className: 'iwb-shot-template-block' }, [
        h('div', { key: 'l', className: 'iwb-field-label' }, '镜头模板（' + projectTypeDef.label + '）'),
        h('div', { key: 'chips', className: 'iwb-shot-template-chips' }, shotTemplates.map(function (tpl) {
          return h('button', {
            key: tpl.title, type: 'button', className: cx('iwb-chip', shotEditDraft.title === tpl.title && 'active'),
            title: tpl.prompt,
            onClick: function () {
              setShotEditDraft(function (prev) { return Object.assign({}, prev || emptyShotDraft(), { title: tpl.title, prompt: tpl.prompt }) })
            },
          }, tpl.title)
        })),
      ]) : null,
      editField('title', '镜头标题', '镜头标题'),
      h('label', { key: 'prompt', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '镜头提示词 / 画面描述'),
        h('textarea', {
          key: 'i', className: 'iwb-textarea', rows: 3, value: shotEditDraft.prompt || '', placeholder: '镜头提示词 / 画面描述',
          onChange: function (e) { updateShotEdit('prompt', e.target.value) },
        }),
      ]),
      h('div', { key: 'row', className: 'iwb-project-shot-edit-row' }, [
        h('label', { key: 'mode', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '创作模式'),
          h('select', {
            key: 'i', className: 'iwb-input', value: shotEditDraft.mode,
            'aria-label': '镜头创作模式',
            onChange: function (e) { updateShotEdit('mode', e.target.value) },
          }, MODE_ORDER.map(function (m) { return h('option', { key: m, value: m }, (FALLBACK_MODES[m] && FALLBACK_MODES[m].label) || m) })),
        ]),
        h('label', { key: 'aspect', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
          h('select', {
            key: 'i', className: 'iwb-input', value: shotEditDraft.aspect,
            'aria-label': '镜头画幅',
            onChange: function (e) { updateShotEdit('aspect', e.target.value) },
          }, aspectOptions(shotEditDraft.aspect, '默认画幅')),
        ]),
        h('label', { key: 'resolution', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '分辨率'),
          h('select', {
            key: 'i', className: 'iwb-input', value: shotEditDraft.resolution,
            'aria-label': '镜头分辨率',
            onChange: function (e) { updateShotEdit('resolution', e.target.value) },
          }, resolutionOptions(shotEditDraft.resolution, '默认分辨率')),
        ]),
        h('label', { key: 'style', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
          h('select', {
            key: 'i', className: 'iwb-input', value: shotEditDraft.style,
            'aria-label': '镜头画风',
            onChange: function (e) { updateShotEdit('style', e.target.value) },
          }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS)),
        ]),
      ]),
      editField('requirement', '自定义自动要求（可选）', '可选；留空使用模式默认要求'),
      h(OutfitControl, {
        key: 'outfit',
        value: shotEditDraft,
        items: outfitItems,
        inheritLabel: '跟随项目服装',
        label: '此镜头服装',
        hint: '自定义服装时只保留角色脸部身份参考，批量生成按本镜头服装执行',
        onChange: function (next) {
          setShotEditDraft(function (prev) {
            return Object.assign({}, prev || emptyShotDraft(), {
              outfitMode: next.outfitMode, outfit: next.outfit, outfitRef: next.outfitRef,
            })
          })
        },
      }),
      h('div', { key: 'refhint', className: 'iwb-foot-hint' }, '参考图：载入工作台后可在槽位调整，修改会自动同步回此镜头；批量生成会复用这些参考图。'),
      h('div', { key: 'acts', className: 'iwb-row iwb-project-shot-edit-actions' }, [
        h('button', { type: 'button', className: 'iwb-btn small primary', disabled: shotBusy, onClick: function () { saveShotEdit(shot) } }, shotBusy ? '保存中…' : '保存修改'),
        h('button', { type: 'button', className: 'iwb-btn small', disabled: shotBusy, onClick: function () { discardShotEdit() } }, '取消'),
      ]),
    ]) : null
    const candidateGallery = buildShotCandidateGallery(shot, records)
    const shotRoleCount = effectiveRoleIds(selected, shot).length
    const expanded = expandedShotId === shot.id
    const editDirty = editing && shotEditDraftDirty(shotEditDraft, shot)
    const descriptionText = shot.prompt || shot.description || '（无提示词）'
    const thumbId = candidates[0] || ''
    const safeShotId = String(shot.id || index).replace(/[^a-zA-Z0-9_-]/g, '_')
    const titleId = 'iwb-shot-title-' + safeShotId
    const detailId = 'iwb-shot-detail-' + safeShotId
    const moreMenu = h('details', { key: 'more', className: 'iwb-project-more' }, [
      h('summary', { key: 's', className: 'iwb-project-more-summary', 'aria-label': '更多镜头操作：' + (shot.title || '未命名镜头') }, '更多 ▾'),
      h('div', { key: 'list', className: 'iwb-project-more-list' }, [
        props.onApplyShot ? h('button', {
          key: 'apply', type: 'button', className: 'iwb-project-menu-item',
          disabled: shotBusy,
          title: '把镜头参数载入图片创作工作台，生成后自动回填到此镜头',
          onClick: function (e) { closeMenu(e); props.onApplyShot(selected, shot) },
        }, '载入工作台') : null,
        primaryResultId ? h('button', {
          key: 'review', type: 'button', className: 'iwb-project-menu-item', disabled: shotBusy,
          title: '查看或运行当前结果的 AI 评图',
          onClick: function (e) {
            closeMenu(e)
            openShotReview(primaryResult || { id: primaryResultId, files: [''], prompt: shot.prompt || shot.description || '', aspect: shot.aspect || '', resolution: shot.resolution || '', model: '' })
          },
        }, '评图') : null,
        primaryResult && props.onDownloadHistory ? h('button', {
          key: 'download', type: 'button', className: 'iwb-project-menu-item',
          title: '下载当前定稿 / 最近结果',
          onClick: function (e) { closeMenu(e); props.onDownloadHistory(primaryResult) },
        }, '下载') : null,
        h('button', {
          key: 'del', type: 'button', className: 'iwb-project-menu-item danger',
          disabled: shotBusy,
          onClick: function () { deleteShot(shot) },
        }, armedShotId === shot.id ? '确认删除' : '删除'),
      ]),
    ])
    return h('article', {
      key: shot.id,
      className: cx('iwb-project-shot-card', expanded && 'is-expanded', editing && 'is-editing'),
      ref: shot.id === repairShotId ? repairShotRef : null, tabIndex: -1,
      'aria-labelledby': titleId,
    }, [
      h('div', { key: 'summary', className: 'iwb-project-shot-summary' }, [
        h('div', { key: 'thumb', className: cx('iwb-project-shot-thumb', !thumbId && 'is-empty') },
          thumbId ? h(Img, { key: 'img', path: historyImagePath(thumbId, 0), alt: (shot.title || '未命名镜头') + ' 缩略图' })
            : h(Icon, { key: 'ph', name: 'image', size: 18 })),
        h('div', { key: 'main', className: 'iwb-project-shot-summary-main' }, [
          h('div', { key: 'line', className: 'iwb-project-shot-summary-line' }, [
            h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(index + 1).padStart(2, '0')),
            h('span', { key: 't', id: titleId, className: 'iwb-project-shot-card-title' }, shot.title || '未命名镜头'),
            h('span', { key: 's', className: cx('iwb-shot-status', 'tone-' + stage.tone) }, stage.label),
            editDirty ? h('span', { key: 'draft', className: 'iwb-shot-draft-pill' }, '草稿未保存')
              : (editing ? h('span', { key: 'editing', className: 'iwb-shot-draft-pill' }, '编辑中') : null),
            h('span', { key: 'c', className: 'iwb-shot-candidate-count' }, candidates.length ? '候选 ' + candidates.length : '无候选'),
          ]),
          h('div', { key: 'desc', className: 'iwb-project-shot-summary-desc' }, descriptionText),
        ]),
        h('div', { key: 'acts', className: 'iwb-project-shot-summary-actions' }, [
          editing ? null : h('button', {
            key: 'gen', type: 'button', className: 'iwb-btn small primary',
            disabled: !!batchBusy || !!batchPreview || shotBusy,
            title: '使用当前镜头设置生成一张，结果会作为该镜头的新候选结果',
            onClick: function () { openBatchPreview([shot.id]) },
          }, '生成'),
          h('button', {
            key: 'toggle', type: 'button', className: 'iwb-btn small iwb-shot-toggle',
            'aria-expanded': expanded ? 'true' : 'false',
            'aria-controls': detailId,
            title: expanded ? '收起镜头详情' : '展开镜头详情',
            onClick: function () { toggleShotDetails(shot) },
          }, expanded ? '收起' : '详情 ▾'),
        ]),
      ]),
      expanded ? h('div', {
        key: 'detail', id: detailId, className: 'iwb-project-shot-detail',
        role: 'region', 'aria-label': (shot.title || '未命名镜头') + ' 详情',
      }, [
        editing ? editBody : h(React.Fragment, null, [
          h('div', { key: 'detail-head', className: 'iwb-project-shot-detail-head' }, [
            h('span', { key: 'title', className: 'iwb-project-shot-detail-title' }, '镜头详情'),
            h('div', { key: 'acts', className: 'iwb-project-shot-actions' }, [
              h('button', {
                key: 'edit', type: 'button', className: 'iwb-btn small',
                disabled: shotBusy,
                onClick: function () { startEditShot(shot) },
              }, '编辑'),
              moreMenu,
            ]),
          ]),
        h('section', { key: 'prompt', className: 'iwb-project-shot-detail-section' }, [
          h('div', { key: 'l', className: 'iwb-field-label' }, '提示词 / 画面描述'),
          h('div', { key: 'v', className: 'iwb-project-shot-card-prompt' }, descriptionText),
        ]),
        h('div', { key: 'meta', className: 'iwb-project-shot-card-meta' }, [
          modeLabelOf(shot.mode),
          shot.style || '',
          shot.outfitMode && shot.outfitMode !== 'inherit'
            ? '服装：' + outfitSummaryOf(shot.outfitMode, shot.outfit, shot.outfitRef)
            : (selected && selected.outfitMode && selected.outfitMode !== 'inherit' ? '服装：跟随项目' : ''),
          shotRoleCount ? '角色 ' + shotRoleCount : '',
          shot.batchId ? '批次 ' + String(shot.batchId).slice(-4) : '',
          shot.axis ? '轴：' + String(shot.axis).slice(0, 40) : '',
          shot.refs && shot.refs.length ? '参考 ' + shot.refs.length + ' 张' : '',
          shot.updatedAt ? formatTime(shot.updatedAt) : '',
        ].filter(Boolean).join(' · ')),
        h('div', { key: 'params', className: 'iwb-project-shot-params' }, [
          h('label', { key: 'aspect', className: 'iwb-project-shot-param' }, [
            h('span', { key: 'l' }, '画幅'),
            h('select', {
              key: 's', className: 'iwb-input small', value: shot.aspect || '', disabled: shotBusy,
              'aria-label': '镜头画幅',
              onChange: function (e) { updateShotParam(shot, 'aspect', e.target.value) },
            }, aspectOptions(shot.aspect, '默认画幅')),
          ]),
          h('label', { key: 'resolution', className: 'iwb-project-shot-param' }, [
            h('span', { key: 'l' }, '分辨率'),
            h('select', {
              key: 's', className: 'iwb-input small', value: shot.resolution || '', disabled: shotBusy,
              'aria-label': '镜头分辨率',
              onChange: function (e) { updateShotParam(shot, 'resolution', e.target.value) },
            }, resolutionOptions(shot.resolution, '默认分辨率')),
          ]),
        ]),
        h('details', { key: 'assist', className: 'iwb-shot-assist' }, [
          h('summary', { key: 's', className: 'iwb-shot-assist-summary' }, '分镜辅助 · ' + (projectTypeDef.subjectLabel || '主体') + ' / ' + (projectTypeDef.actionLabel || '动作') + ' / 场景 / 镜头语言'),
          h('div', { key: 'body', className: 'iwb-shot-assist-body' }, [
            h('div', { key: 'fields', className: 'iwb-shot-assist-fields' }, [
              assistRow(shot, shotBusy, projectTypeDef.subjectLabel || '主体', 'subjects', assistSubjectPresets),
              assistRow(shot, shotBusy, projectTypeDef.actionLabel || '动作', 'actions', assistActionPresets, shotAssetButtons(shot, shotBusy)),
              assistRow(shot, shotBusy, '场景', 'scenes', assistScenePresets),
              assistRow(shot, shotBusy, '镜头语言', 'cameras', SHOT_CAMERA_PRESETS),
            ]),
            h('div', { key: 'preview', className: 'iwb-shot-assist-preview' }, [
              h('div', { key: 'head', className: 'iwb-shot-assist-preview-head' }, [
                h('span', { key: 't' }, '画面描述预览'),
                h('button', {
                  key: 'ai', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!assistBusy || shotBusy,
                  onClick: function () { aiRewriteShot(shot, '根据当前分镜标签、角色与项目风格补全画面描述', { fresh: true }) },
                }, assistBusy === 'ai:' + shot.id ? '生成中…' : 'AI 起草镜头描述'),
              ]),
              h('div', { key: 'text', className: 'iwb-shot-assist-preview-text' }, previewText || '（暂无描述，选择标签或点 AI 起草镜头描述）'),
              h('div', { key: 'meta', className: 'iwb-shot-assist-preview-meta' }, [
                castNames.length ? '角色：' + castNames.join(' / ') : '',
                styleSummary ? '风格：' + styleSummary : '',
              ].filter(Boolean).join(' · ')),
              shotAiLog.length ? h('div', { key: 'ai-log', className: 'iwb-shot-ai-log' }, shotAiLog.map(function (m, i) {
                return h('div', { key: i, className: 'iwb-shot-ai-log-item' }, '你：' + m.content)
              })) : null,
              h('div', { key: 'ai-refine', className: 'iwb-shot-ai-refine' }, [
                h('input', {
                  type: 'text', className: 'iwb-input small',
                  value: shotAiFeedbackText,
                  placeholder: shotAiDraft[shot.id] ? '哪里不满意？告诉 AI 怎么改…' : '先点 AI 起草镜头描述，再在这里继续调整',
                  disabled: !!assistBusy || shotBusy,
                  'aria-label': '告诉 AI 怎么调整分镜描述',
                  onChange: function (e) {
                    const value = e.target.value
                    setShotAiFeedback(function (prev) { return Object.assign({}, prev, { [shot.id]: value }) })
                  },
                  onKeyDown: function (e) {
                    if (e.key === 'Enter') { e.preventDefault(); aiRefineShot(shot) }
                  },
                }),
                h('button', {
                  key: 'send', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!assistBusy || shotBusy || !shotAiDraft[shot.id] || !shotAiFeedbackText.trim(),
                  onClick: function () { aiRefineShot(shot) },
                }, '继续优化'),
              ]),
              shotAiError[shot.id] ? h('div', { key: 'ai-err', className: 'iwb-shot-ai-error' }, shotAiError[shot.id]) : null,
              h('div', { key: 'acts', className: 'iwb-row iwb-shot-assist-actions' }, [
                h('button', {
                  key: 'insert', type: 'button', className: 'iwb-btn tiny primary',
                  disabled: shotBusy || !canApplyPreview,
                  onClick: function () { saveShotPromptFromAssist(shot, previewText, 'insert') },
                }, '插入到提示词'),
                h('button', {
                  key: 'replace', type: 'button', className: 'iwb-btn tiny',
                  disabled: shotBusy || !canApplyPreview,
                  onClick: function () { saveShotPromptFromAssist(shot, previewText, 'replace') },
                }, '替换提示词'),
                h('button', {
                  key: 'goal-action', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!assistBusy || shotBusy,
                  onClick: function () { aiRewriteShot(shot, '保持主体与场景，只换一个更自然的动作') },
                }, '换个动作'),
                h('button', {
                  key: 'goal-camera', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!assistBusy || shotBusy,
                  onClick: function () { aiRewriteShot(shot, '保持主体与动作不变，只调整景别或机位') },
                }, '换个机位'),
                h('button', {
                  key: 'goal-mood', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!assistBusy || shotBusy,
                  onClick: function () { aiRewriteShot(shot, '保持内容不变，只调整情绪与氛围') },
                }, '调整情绪'),
                h('button', {
                  key: 'goal-comp', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!assistBusy || shotBusy,
                  onClick: function () { aiRewriteShot(shot, '保持主体与动作不变，只调整构图') },
                }, '只改构图'),
              ]),
            ]),
          ]),
        ]),
        h(ProjectShotCandidates, {
          key: 'candidates',
          shot: shot,
          candidates: candidates,
          records: records,
          candidateGallery: candidateGallery,
          shotBusy: shotBusy,
          compareA: compareA,
          compareB: compareB,
          onOpenGallery: props.onOpenGallery,
          onOpenImage: props.onOpenImage,
          onToggleFinal: toggleFinal,
          onSetCompareA: setCompareA,
          onSetCompareB: setCompareB,
          onContinue: function (shotItem, rec) { if (props.onContinueShot && selected) props.onContinueShot(selected, shotItem, rec) },
          onSetShotRef: openShotRefModal,
          onRoleRef: openRoleRefModal,
          onSaveAsset: props.onSaveAsset,
        }),
        ]),
      ]) : null,
    ])
  }

  function openStoryboardDraft() {
    setAssistTab('shots')
    setAssistOpen(true)
  }

  const projectFooter = (selected || newMode) ? h('div', { key: 'project-foot', className: 'iwb-project-footer' }, [
    h('span', { key: 'hint', className: 'iwb-foot-hint' }, '保存只写入当前项目，不触发生成'),
    h('span', { key: 'spacer', className: 'iwb-spacer' }),
    newMode && projects.length ? h('button', {
      key: 'cancel-new', type: 'button', className: 'iwb-btn', disabled: !!busy,
      onClick: function () { selectItem(projects[0]) },
    }, '取消') : null,
    h('button', {
      key: 'save', type: 'button', className: 'iwb-btn primary',
      disabled: !!busy || (!newMode && !!selected && !projectDirty),
      title: !newMode && selected && !projectDirty ? '当前没有未保存的修改' : '保存项目设定',
      onClick: saveProject,
    }, [h(Icon, { key: 'i', name: 'floppy', size: 14 }), busy === 'save' ? (newMode ? '创建中…' : '保存中…') : (newMode ? '创建项目' : '保存项目')]),
  ]) : null

  const listNode = h('aside', { key: 'side', className: 'iwb-side iwb-project-ws-side' }, [
    h('input', {
      key: 'import-file', ref: projectImportInputRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
      onChange: function (e) {
        const file = e.target.files && e.target.files[0]
        e.target.value = ''
        if (file) importProjectFile(file)
      },
    }),
    h('div', { key: 'head', className: 'iwb-side-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-side-title' }, '项目'),
        h('div', { key: 'b', className: 'iwb-side-sub' }, projects.length ? '共 ' + projects.length + ' 个项目' : 'Style Bible 与分镜'),
      ]),
      h('div', { key: 'acts', className: 'iwb-project-side-actions' }, [
        h('button', { key: 'new', type: 'button', className: 'iwb-btn small', disabled: importBusy, onClick: startNew }, [h(Icon, { key: 'i', name: 'plus', size: 13 }), '新建']),
        h('button', { key: 'tpl', type: 'button', className: 'iwb-btn small', disabled: importBusy, title: '从模板新建或管理项目模板', onClick: openTemplatesModal }, '模板'),
        h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: importBusy, title: '导入单项目包（.iwb-project.zip）', onClick: triggerProjectImport }, importBusy ? '导入中…' : '导入'),
      ]),
    ]),
    h('div', { key: 'list', className: 'iwb-project-ws-list' },
      projects.length === 0
        ? h('div', { key: 'empty', className: 'iwb-empty' }, [h('div', { key: 'a' }, '还没有项目'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击「新建」建立项目设定与分镜')])
        : projects.map(function (p) {
          const list = Array.isArray(p.shots) ? p.shots : []
          const finalCount = list.filter(function (shot) { return stageOfShot(shot).key === 'final' }).length
          return h('button', {
            key: p.id, type: 'button',
            className: cx('iwb-project-ws-item', p.id === selectedId && !newMode && 'active'),
            onClick: function () { selectItem(p) },
          }, [
            h('span', { key: 'n', className: 'iwb-project-ws-item-name', title: p.name || '未命名项目' }, p.name || '未命名项目'),
            h('span', { key: 'm', className: 'iwb-project-ws-item-meta' }, list.length + ' 镜头' + (finalCount ? ' · 已定稿 ' + finalCount : '') + (p.id === activeId ? ' · 当前' : '') + (p.updatedAt ? ' · ' + formatTime(p.updatedAt) : '')),
          ])
        }),
    ),
  ])

  const projectTitle = newMode ? '新建项目' : (selected ? (draft.name || selected.name || '未命名项目') : '')
  const tabDefs = [
    { key: 'settings', label: '项目设定' },
    { key: 'shots', label: '分镜制作', count: activeShots.length },
    { key: 'final', label: '定稿管理', count: finalizedShots.length },
  ]
  const projectHeader = selected || newMode ? h('div', { key: 'header', className: 'iwb-project-header' }, [
    h('div', { key: 'main', className: 'iwb-project-header-main' }, [
      h('div', { key: 'title', className: 'iwb-project-title', title: projectTitle }, projectTitle),
      h('span', { key: 'type', className: 'iwb-pill' }, projectTypeDef.label),
      selected && !newMode && selected.id === activeId ? h('span', { key: 'cur', className: 'iwb-pill ok' }, '当前项目') : null,
      projectDirty ? h('span', { key: 'dirty', className: 'iwb-pill warn' }, '未保存') : null,
    ]),
    h('div', { key: 'acts', className: 'iwb-project-header-actions' }, [
      selected && !newMode && selected.id !== activeId ? h('button', {
        key: 'use', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: setActiveProject,
      }, '设为当前') : null,
      selected && !newMode ? h('details', { key: 'more', className: 'iwb-project-menu' }, [
        h('summary', { key: 's', className: 'iwb-project-menu-summary' }, '更多 ▾'),
        h('div', { key: 'list', className: 'iwb-project-menu-list' }, [
          h('button', {
            key: 'director', type: 'button', className: 'iwb-project-menu-item', disabled: !!busy || importBusy,
            title: '持久化目标与待办：预览确认后批量生成，自动评图并给出低分 / 失败镜头重跑建议',
            onClick: function (e) { closeMenu(e); setDirectorOpen(true) },
          }, '导演模式'),
          h('button', {
            key: 'brief', type: 'button', className: 'iwb-project-menu-item', disabled: !!busy || importBusy,
            title: '导出当前项目的创作 Brief Markdown（目标、风格设定、角色、参考图与镜头清单）',
            onClick: function (e) { closeMenu(e); exportProjectBrief() },
          }, '导出 Brief 文档'),
          h('button', {
            key: 'cleanup', type: 'button', className: 'iwb-project-menu-item', disabled: !!busy || importBusy,
            title: '清理已不存在的角色、素材、上传参考与历史结果引用',
            onClick: function (e) { closeMenu(e); cleanupProjectRefs() },
          }, busy === 'cleanup-refs' ? '清理中…' : '清理失效引用'),
          h('button', {
            key: 'export', type: 'button', className: 'iwb-project-menu-item', disabled: !!busy || importBusy,
            onClick: function (e) { closeMenu(e); openExportModal() },
          }, '导出项目'),
          h('button', {
            key: 'save-tpl', type: 'button', className: 'iwb-project-menu-item', disabled: !!busy || importBusy,
            title: '把当前项目的风格设定与镜头结构保存为可复用模板',
            onClick: function (e) { closeMenu(e); openTemplateSaveModal() },
          }, '保存为模板'),
          h('button', {
            key: 'del', type: 'button', className: 'iwb-project-menu-item danger', disabled: !!busy, onClick: deleteProject,
          }, deleteArmed ? '确认删除项目' : '删除项目'),
        ]),
      ]) : null,
    ]),
  ]) : null
  const projectTabs = selected && !newMode ? h('div', { key: 'tabs', className: 'iwb-project-tabs', role: 'tablist', 'aria-label': '项目工作区' },
    tabDefs.map(function (tab) {
      const isActive = activeTab === tab.key
      return h('button', {
        key: tab.key, type: 'button', role: 'tab', 'aria-selected': isActive,
        className: cx('iwb-project-tab', isActive && 'active'),
        onClick: function () { setActiveTab(tab.key) },
      }, tab.label + (tab.count !== undefined ? ' (' + tab.count + ')' : ''))
    })) : null

  const projectTypeNode = h('label', { key: 'type', className: 'iwb-project-field' }, [
    h('span', { key: 'label', className: 'iwb-field-label' }, '项目类型'),
    h('select', { key: 'select', className: 'iwb-input', value: activeProjectType,
      onChange: e => updateField('type', e.target.value),
    }, PROJECT_TYPES.map(t => h('option', { key: t.value, value: t.value }, t.label))),
    h('span', { key: 'hint', className: 'iwb-foot-hint' }, projectTypeDef.summary),
  ])

  const currentStyleWords = splitStyleKeywords(draft.styleKeywords)
  const activeStyleKeywords = normalizeStyleKeywords([draft.styleKeywords])
  const recommendedStyleValues = Array.isArray(projectTypeDef.recommendedStyles) ? projectTypeDef.recommendedStyles : []
  const recommendedStylePkgs = STYLE_PACKAGES.filter(function (pkg) { return recommendedStyleValues.indexOf(pkg.value) >= 0 })
  const styleBlockNode = h('div', { key: 'style-picker', className: 'iwb-project-style-block' }, [
    h('div', { key: 'head', className: 'iwb-project-style-head' }, [
      h('div', { key: 't', className: 'iwb-project-style-title' }, '风格'),
      h('div', { key: 's', className: 'iwb-project-style-sub' }, '先选一套基调，再按需微调；应用到项目所有镜头'),
    ]),
    h('div', { key: 'current', className: 'iwb-project-style-current' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '当前风格'),
      h('div', { key: 'chips', className: 'iwb-style-chips' }, currentStyleWords.length
        ? currentStyleWords.map(function (word) {
          return h('span', { key: word, className: 'iwb-style-chip' }, [
            word,
            h('button', {
              key: 'x', type: 'button', title: '移除', 'aria-label': '移除风格词 ' + word,
              onClick: function () { removeStyleKeyword(word) },
            }, h(Icon, { name: 'x', size: 10 })),
          ])
        })
        : [h('span', { key: 'empty', className: 'iwb-empty-sub' }, '还没有风格，点下方预设或参考图提取')]),
      h('label', { key: 'add', className: 'iwb-style-add' }, [
        h('input', {
          key: 'in', type: 'text', className: 'iwb-input small', value: styleInput,
          placeholder: '手动补充风格词，回车添加',
          onChange: function (e) { setStyleInput(e.target.value) },
          onKeyDown: function (e) { if (e.key === 'Enter') { e.preventDefault(); addStyleKeywordFromInput() } },
        }),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', disabled: !styleInput.trim(), onClick: addStyleKeywordFromInput }, '添加'),
      ]),
    ]),
    h('div', { key: 'actions', className: 'iwb-style-actions' }, [
      h('button', {
        key: 'presets', type: 'button', className: cx('iwb-btn small', stylePresetsOpen && 'primary'),
        onClick: function () { setStylePresetsOpen(function (v) { return !v }) },
      }, '风格预设'),
      h('button', {
        key: 'ref', type: 'button', className: 'iwb-btn small',
        onClick: function () { setStyleRefError(''); setStyleRefResult(null); setStyleRefOpen(true) },
      }, '参考图提取'),
      h('button', {
        key: 'ai', type: 'button', className: 'iwb-btn small', disabled: props.assistAvailable === false,
        onClick: openStyleAi,
      }, 'AI 帮我选'),
      h('button', {
        key: 'reuse', type: 'button', className: 'iwb-btn small',
        onClick: function () { setStyleReuseOpen(true) },
      }, '沿用已有项目'),
    ]),
    recommendedStylePkgs.length ? h('div', { key: 'recommended', className: 'iwb-style-recommended' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '当前类型推荐'),
      h('div', { key: 'chips', className: 'iwb-style-recommended-chips' }, recommendedStylePkgs.map(function (pkg) {
        const active = !!activeStyleKeywords && normalizeStyleKeywords([pkg.keywords]) === activeStyleKeywords
        return h('button', {
          key: pkg.value, type: 'button', className: cx('iwb-chip', active && 'active'),
          title: pkg.summary, onClick: function () { requestApplyStylePackage(pkg) },
        }, pkg.label + (active ? ' ✓' : ''))
      })),
    ]) : null,
    stylePresetsOpen ? h('div', { key: 'preset-grid', className: 'iwb-style-preset-grid' }, STYLE_PACKAGES.map(function (pkg) {
      const active = !!activeStyleKeywords && normalizeStyleKeywords([pkg.keywords]) === activeStyleKeywords
      const recommended = recommendedStyleValues.indexOf(pkg.value) >= 0
      const samplePath = styleSamplePathOf(props.styleSamples, pkg.value)
      return h('div', { key: pkg.value, className: cx('iwb-style-preset-card', active && 'active', recommended && 'recommended') }, [
        samplePath ? h('button', {
          key: 'thumb', type: 'button', className: 'iwb-style-preset-thumb',
          title: '查看「' + pkg.label + '」样张', 'aria-label': '查看「' + pkg.label + '」样张',
          onClick: function () { if (props.onOpenImage) props.onOpenImage(samplePath, pkg.label + ' · 风格样张') },
        }, h(Img, { path: samplePath, alt: pkg.label })) : null,
        h('div', { key: 'head', className: 'iwb-style-preset-head' }, [
          h('span', { key: 'n', className: 'iwb-style-preset-name' }, pkg.label),
          h('span', { key: 'badges', className: 'iwb-style-preset-badges' }, [
            recommended ? h('span', { key: 'r', className: 'iwb-style-preset-rec' }, '推荐') : null,
            active ? h('span', { key: 'a', className: 'iwb-style-preset-applied' }, '已应用') : null,
          ].filter(Boolean)),
        ]),
        h('div', { key: 's', className: 'iwb-style-preset-summary' }, pkg.summary),
        h('div', { key: 'p', className: 'iwb-style-preset-meta' }, '色彩：' + pkg.palette),
        h('div', { key: 'l', className: 'iwb-style-preset-meta' }, '光线：' + pkg.lighting),
        h('div', { key: 'c', className: 'iwb-style-preset-meta' }, '镜头：' + pkg.camera),
        h('button', {
          key: 'b', type: 'button', className: cx('iwb-btn small', active && 'primary'),
          onClick: function () { requestApplyStylePackage(pkg) },
        }, active ? '已应用 ✓' : '应用这套'),
      ])
    })) : null,
    h('div', { key: 'hint', className: 'iwb-style-preset-hint' }, '应用后会写入：风格关键词 / 配色 / 光线 / 镜头 / 构图 / 避免项；已有内容时可选择替换或合并'),
  ])

  const projectRefTitle = activeProjectType === 'character' ? '角色主体参考'
    : activeProjectType === 'scene' ? '场景主参考'
      : activeProjectType === 'product' ? '商品主参考'
        : '项目固定参考'
  const projectRefPickerCategory = activeProjectType === 'product' ? 'props' : activeProjectType === 'character' ? 'outfits' : 'scenes'
  const projectRefHint = activeProjectType === 'scene'
    ? '固定参考会自动带入每个镜头；可添加场景全景、布局图或材质参考'
    : activeProjectType === 'product'
      ? '固定参考会自动带入每个镜头；建议添加商品多角度或主体参考图'
      : '固定参考会自动带入每个镜头；镜头仍可单独追加参考图'
  const projectRefEmpty = activeProjectType === 'scene'
    ? '还没有固定参考，可上传场景图或从素材库添加'
    : activeProjectType === 'product'
      ? '还没有固定参考，可上传商品参考图或从素材库添加'
      : '还没有固定参考，可上传参考图或从素材库添加'
  const projectRefsNode = h('div', { key: 'project-refs', className: 'iwb-project-refs-block' }, [
    h('div', { key: 'head', className: 'iwb-project-refs-head' }, [
      h('div', { key: 'title', className: 'iwb-project-refs-title-wrap' }, [
        h('div', { key: 't', className: 'iwb-project-style-title' }, projectRefTitle),
        h('div', { key: 's', className: 'iwb-project-style-sub' }, projectRefHint),
      ]),
      h('div', { key: 'acts', className: 'iwb-project-refs-actions' }, [
        h('label', { key: 'upload', className: 'iwb-btn small iwb-project-ref-upload' }, [
          h('input', {
            key: 'in', type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' },
            disabled: projectRefUploading,
            onChange: function (e) {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              if (files.length) uploadProjectRefFiles(files)
            },
          }),
          projectRefUploading ? '上传中…' : '上传参考图',
        ]),
        h('button', {
          key: 'lib', type: 'button', className: 'iwb-btn small',
          onClick: function () { openAssetPicker('project', '', projectRefPickerCategory) },
        }, '从素材库添加'),
      ]),
    ]),
    (draft.refs || []).length ? h('div', { key: 'list', className: 'iwb-project-refs-list' }, (draft.refs || []).map(function (ref, index) {
      const path = projectRefPath(ref)
      const label = ref.label || ref.name || '参考图'
      return h('div', { key: projectRefKey(ref) + ':' + index, className: 'iwb-project-ref-item' }, [
        h('div', { key: 'im', className: 'iwb-project-ref-thumb' }, path
          ? h(Img, { path: path, alt: label })
          : h(Icon, { name: 'image', size: 16 })),
        h('div', { key: 'meta', className: 'iwb-project-ref-meta' }, [
          h('div', { key: 'n', className: 'iwb-project-ref-name', title: label }, label),
          h('div', { key: 't', className: 'iwb-foot-hint' }, projectRefTypeLabel(ref)),
        ]),
        h('button', {
          key: 'x', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '移除固定参考 ' + label,
          title: '移除固定参考', onClick: function () { removeProjectRef(ref) },
        }, h(Icon, { name: 'x', size: 12 })),
      ])
    })) : h('div', { key: 'empty', className: 'iwb-project-refs-empty' }, [
      h(Icon, { key: 'i', name: 'image', size: 16 }),
      h('span', { key: 't' }, projectRefEmpty),
    ]),
  ])

  let mainContent
  if (!selected && !newMode) {
    mainContent = h('div', { key: 'empty-main', className: 'iwb-empty iwb-project-ws-empty' }, [
      h(Icon, { key: 'i', name: 'layers', size: 30 }),
      h('div', { key: 'a' }, '还没有项目'),
      h('div', { key: 'b', className: 'iwb-empty-sub' }, '新建项目后可以保存 Style Bible、管理分镜镜头并载入图片创作工作台。'),
      h('button', { key: 'c', type: 'button', className: 'iwb-btn primary', onClick: startNew }, '新建项目'),
    ])
  } else {
    const viewTab = newMode ? 'settings' : activeTab
    let tabContent = null
    if (viewTab === 'settings') {
      tabContent = h('section', { key: newMode ? 'new-project' : selected.id, className: 'iwb-project-ws-card' }, [
        h('div', { key: 'head', className: 'iwb-project-ws-card-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-section-title' }, newMode ? '新建项目' : 'Style Bible / 项目设定'),
            h('div', { key: 'b', className: 'iwb-section-sub' }, newMode ? '填写名称即可创建，接下来可添加第一个镜头' : '项目风格会自动加入提示词，并供 AI 助手与 Agent 读取'),
          ]),
          h('div', { key: 'a', className: 'iwb-row iwb-project-head-actions' }, [
            h('button', {
              key: 'ai', type: 'button', className: 'iwb-btn small',
              disabled: !!busy || props.assistAvailable === false,
              title: '打开项目 AI 助手：分镜策划 / 续写 / 风格推荐',
              onClick: openStoryboardDraft,
            }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '起草分镜']),
          ]),
        ]),
        h('div', { key: 'basic', className: 'iwb-project-basic-grid' }, [
          field('name', '项目名称（必填）', { placeholder: '例如：雨夜侦探分镜' }),
          projectTypeNode,
          field('brief', '项目简介（可选）', { multiline: true, rows: 3, wide: true, placeholder: '这组图要表达什么、使用场景、交付目标；也是 AI 生成设定与分镜的主要依据' }),
        ]),
        h('details', { key: 'visual', className: 'iwb-form-options' }, [
          h('summary', { key: 's' }, '风格与生成设置' + (draft.styleKeywords ? ' · ' + draft.styleKeywords : '')),
          h('div', { key: 'body', className: 'iwb-form-options-body' }, [
            styleBlockNode,
            presetChoices.length > 1 ? h('div', { key: 'preset-row', className: 'iwb-project-basic-grid' }, [
              h('label', { key: 'model-preset', className: 'iwb-project-field' }, [
                h('span', { key: 'l', className: 'iwb-field-label' }, '项目默认生图模型'),
                h('select', {
                  key: 's', className: 'iwb-input', value: draft.defaultPresetId || '',
                  onChange: function (e) { updateField('defaultPresetId', e.target.value) },
                }, [h('option', { key: '', value: '' }, '跟随全局默认模型')].concat(presetChoices.map(function (p) {
                  return h('option', { key: p.id, value: p.id, title: p.model || '' }, presetDisplayName(p))
                }))),
                h('span', { key: 'h', className: 'iwb-foot-note' }, '项目批量生成、导演模式与未单独选择模型的镜头会使用该预设'),
              ]),
            ]) : null,
            h('details', { key: 'advanced', className: 'iwb-project-advanced' }, [
              h('summary', { key: 'sum', className: 'iwb-project-advanced-summary' }, '更多风格与服装设定（可选 · 已填 ' + ['palette', 'lighting', 'camera', 'composition', 'avoid', 'outfit', 'notes'].filter(function (k) { return !!String(draft[k] || '').trim() || (k === 'outfit' && draft.outfitRef) }).length + ' / 7）'),
              h('div', { key: 'grid', className: 'iwb-project-grid iwb-project-advanced-grid' }, [
                field('palette', '配色', { placeholder: '例如：青蓝 + 暖橙点缀' }),
                field('lighting', '光线', { placeholder: '例如：低调侧逆光、湿润地面反光' }),
                field('camera', '镜头', { placeholder: '例如：35mm、浅景深、低机位' }),
                field('composition', '构图', { placeholder: '例如：留白、中心对称、电影宽银幕' }),
                field('avoid', '避免项', { placeholder: '例如：不要文字、不要卡通渲染、不要过曝' }),
                h('div', { key: 'outfit', className: 'iwb-project-field iwb-project-field-wide' }, h(OutfitControl, {
                  value: { outfitMode: draft.outfitMode || 'inherit', outfit: draft.outfit || '', outfitRef: draft.outfitRef || null },
                  items: outfitItems,
                  inheritLabel: '未指定（沿用角色默认 / 按描述）',
                  label: '项目服装（镜头可单独覆盖）',
                  hint: '项目统一服装；镜头可分别设置文字或参考图',
                  onChange: function (next) {
                    setDraft(function (prev) {
                      return Object.assign({}, prev || emptyProjectDraft(), {
                        outfitMode: next.outfitMode, outfit: next.outfit, outfitRef: next.outfitRef,
                      })
                    })
                  },
                })),
                field('notes', '备注 / 验收偏好', { multiline: true, rows: 2, wide: true, placeholder: '角色、道具、场景连续性等长期要求' }),
              ]),
            ]),
          ]),
        ]),
        h('details', { key: 'references', className: 'iwb-form-options' }, [
          h('summary', { key: 's' }, '固定参考与角色 · ' + (draft.refs || []).length + ' 张图 / ' + castIds.length + ' 个角色'),
          h('div', { key: 'body', className: 'iwb-form-options-body' }, [
            projectRefsNode,
            h('div', { key: 'cast', className: 'iwb-project-cast' }, [
              h('div', { key: 'head', className: 'iwb-row iwb-project-cast-head' }, [
                h('span', { key: 'l', className: 'iwb-field-label' }, '关联角色（项目角色表）'),
                h('span', { key: 'h', className: 'iwb-foot-hint' }, castBusy
                  ? '正在保存关联角色…'
                  : newMode ? '所选角色会随项目一起保存。' : (activeProjectType === 'scene' || activeProjectType === 'product'
                    ? '可选：场景 / 商品项目可以不关联角色；关联后会带入 AI 分镜与角色镜头'
                    : '选择即关联并保存；角色会带入 AI 分镜策划与角色镜头批量生成（最多前 3 个）')),
              ]),
              castIds.length ? h('div', { key: 'list', className: 'iwb-project-cast-list' }, castIds.map(function (id) {
                const role = roles.find(function (x) { return x && x.id === id })
                return h('span', { key: id, className: cx('iwb-project-cast-chip', !role && 'is-missing') }, [
                  h('span', { key: 'n', className: 'iwb-project-cast-name' }, role ? (role.name || '未命名角色') : ('已失效角色 ' + id)),
                  h('button', {
                    key: 'x', type: 'button', className: 'iwb-project-cast-remove',
                    disabled: castBusy,
                    'aria-label': '移除关联角色 ' + (role ? role.name : id), title: '移除关联角色',
                    onClick: function () { removeCast(id) },
                  }, h(Icon, { name: 'x', size: 11 })),
                ])
              })) : h('div', { key: 'empty', className: 'iwb-foot-hint' }, '暂无关联角色'),
              h('div', { key: 'add', className: 'iwb-row iwb-project-cast-add' }, [
                h('select', {
                  key: 'sel', className: 'iwb-input small', value: roleToAdd,
                  disabled: castBusy || !!busy,
                  'aria-label': '选择要关联的角色',
                  onChange: function (e) { addCast(e.target.value) },
                }, [h('option', { key: '', value: '' }, addableRoles.length ? '选择角色加入项目…' : '角色库暂无可关联角色')].concat(addableRoles.map(function (role) {
                  return h('option', { key: role.id, value: role.id }, (role.name || '未命名角色') + (role.status === '已锁定' ? ' · 已锁定' : ''))
                }))),
              ]),
            ]),
          ]),
        ]),
      ])
    } else if (viewTab === 'final') {
      tabContent = h(ProjectFinalGallery, {
        key: 'final',
        finalizedShots: finalizedShots,
        shots: shots,
        records: records,
        finalGalleryItems: finalGalleryItems,
        stageCounts: stageCounts,
        busy: busy,
        onExport: exportFinalList,
        onOpenStoryViewer: openStoryViewer,
        onExportFinalsZip: exportFinalsZip,
        exportZipBusy: finalsExportBusy,
        onOpenImage: props.onOpenImage,
        onOpenGallery: props.onOpenGallery,
        onDownloadHistory: props.onDownloadHistory,
        onSaveAsset: props.onSaveAsset,
        onToggleFinal: toggleFinal,
        onContinue: function (shotItem, rec) { if (props.onContinueShot && selected) props.onContinueShot(selected, shotItem, rec) },
        onSetShotRef: openShotRefModal,
        onRoleRef: openRoleRefModal,
      })
    } else {
      const filterDefs = [
        ['all', '全部未定稿', boardActiveShots.length],
        ['planned', '待生成', boardStageCounts.planned],
        ['review', '待审片', boardStageCounts.review],
        ['failed', '需重跑', boardStageCounts.failed],
      ]
      if (boardStageCounts.running) filterDefs.splice(1, 0, ['running', '生成中', boardStageCounts.running])
      tabContent = h(ProjectShotBoard, {
        key: 'shots',
        activeShots: boardActiveShots,
        filteredShots: boardSearchedShots,
        shots: shots,
        filterDefs: filterDefs,
        shotFilter: shotFilter,
        shotQuery: shotQuery,
        onSetShotQuery: setShotQuery,
        onSetShotFilter: setShotFilter,
        batchFilter: effectiveBatchFilter,
        batches: shotBatchIds,
        batchSummary: activeBatchStats,
        batchScope: effectiveBatchFilter,
        onSetBatchFilter: setShotBatchFilter,
        onDeleteBatch: requestDeleteBatch,
        busy: !!busy,
        assistAvailable: props.assistAvailable,
        reviewBusy: reviewBusy,
        batchBusy: batchBusy,
        batchPreviewing: !!batchPreview,
        batchTargetsCount: batchTargets.length,
        candidateIdsCount: reviewBatch.ids.length,
        pendingReviewCount: reviewBatch.total,
        batchProgress: batchProgress,
        reviewStage: reviewStage,
        reviewSummary: reviewSummary,
        activeDiffHints: boardDiffHints,
        onMarkIntent: markShotDiffIntent,
        hasCandidates: candidateIds.length > 0,
        onDraft: openStoryboardDraft,
        onAdd: openAddShot,
        onOpenMatrix: openMatrixModal,
        onReviewView: function () { setReviewOpen(true) },
        onAudit: function () { setAssistTab('audit'); setAssistOpen(true) },
        onBatch: function () { openBatchPreview(batchTargets.map(function (shot) { return shot.id })) },
        onReviewCandidates: reviewProjectCandidates,
        renderShot: shotCard,
      })
    }
    mainContent = h(React.Fragment, null, [
      projectHeader,
      projectTabs,
      h('div', { key: 'editor', ref: editorRef, className: 'iwb-project-ws-editor' }, [
        error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
        tabContent,
      ]),
      viewTab === 'settings' || projectDirty ? projectFooter : null,
    ])
  }

  const finalsSkippedSummary = finalsExportConfirm ? skippedShotSummary(finalsExportConfirm.skipped, 5) : null
  const finalsExportConfirmModal = finalsExportConfirm ? h('div', {
    key: 'finals-export-confirm', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !finalsExportBusy) setFinalsExportConfirm(null) },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: finalsExportDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-finals-export-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-finals-export-title', className: 'iwb-modal-title' }, '按顺序导出定稿'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '将导出 ' + finalsExportConfirm.count + ' 张定稿图片；有 ' + finalsExportConfirm.skipped.length + ' 个镜头会被跳过'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭按顺序导出确认',
        disabled: finalsExportBusy, title: '关闭', onClick: function () { setFinalsExportConfirm(null) },
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      h('div', { key: 'tip', className: 'iwb-foot-note' }, '按镜头顺序导出图片为「序号-标题.扩展名」，并写入 manifest.json；跳过镜头不会出现在 zip 中。'),
      finalsSkippedSummary && finalsSkippedSummary.lines.length ? h('div', { key: 'skip', className: 'iwb-validation' }, [
        h('div', { key: 't', className: 'iwb-field-label' }, '将被跳过的镜头：'),
        h('ul', { key: 'ul' }, finalsSkippedSummary.lines.map(function (line, i) { return h('li', { key: i }, line) })),
        finalsSkippedSummary.more > 0 ? h('div', { key: 'more', className: 'iwb-foot-hint' }, '还有 ' + finalsSkippedSummary.more + ' 个镜头未列出。') : null,
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: finalsExportBusy, onClick: function () { setFinalsExportConfirm(null) } }, '取消'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn small primary', disabled: finalsExportBusy, onClick: confirmFinalsExport }, finalsExportBusy ? '导出中…' : '仍然导出'),
    ]),
  ])) : null
  const batchDeleteModal = batchDeleteTarget ? h('div', {
    key: 'batch-delete-confirm', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !batchDeleteBusy) setBatchDeleteTarget(null) },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: batchDeleteDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-batch-delete-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-batch-delete-title', className: 'iwb-modal-title' }, '删除本批镜头'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '批次 ' + String(batchDeleteTarget.batchId || '').slice(-4) + ' · 共 ' + batchDeleteTarget.total + ' 个镜头'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭删除批次确认',
        disabled: batchDeleteBusy, title: '关闭', onClick: function () { setBatchDeleteTarget(null) },
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      h('div', { key: 'tip', className: 'iwb-foot-note' }, '删除批次会移除镜头条目；历史图片与历史记录仍保留，定稿镜头会从项目定稿列表消失。'),
      batchDeleteTarget.finalizedCount > 0 ? h('div', { key: 'final', className: 'iwb-validation' }, '其中 ' + batchDeleteTarget.finalizedCount + ' 个镜头已定稿；删除批次会移除镜头条目并从项目定稿列表消失，已定稿图片仍保留在历史中') : null,
      batchDeleteError ? h('div', { key: 'err', className: 'iwb-validation', role: 'alert' }, batchDeleteError) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: batchDeleteBusy, onClick: function () { setBatchDeleteTarget(null) } }, '取消'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn small primary danger', disabled: batchDeleteBusy, onClick: confirmDeleteBatch }, batchDeleteBusy ? '删除中…' : '确认删除'),
    ]),
  ])) : null
  const batchBg = batchPreview && batchPreview.budget ? batchPreview.budget : {}
  const batchModal = batchPreview ? h('div', {
    key: 'batch-confirm', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) closeBatchPreview() },
  }, h('div', {
    className: 'iwb-modal iwb-batch-modal', ref: batchDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-batch-confirm-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-batch-confirm-title', className: 'iwb-modal-title' }, '确认批量生成' + (selected ? ' · ' + selected.name : '')),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '共 ' + (batchPreview.total || 0) + ' 个镜头，可执行 ' + (batchPreview.count || 0) + ' 个；确认后才会调用模型并计费'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭批量生成确认',
        disabled: batchBusy === 'confirm' || batchBusy === 'running', onClick: closeBatchPreview, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-batch-body' }, [
      batchError ? h('div', { key: 'err', className: 'iwb-validation' }, batchError) : null,
      projectTypeDef.batchTip ? h('div', { key: 'type-tip', className: 'iwb-batch-type-tip' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 13 }),
        h('span', { key: 't' }, projectTypeDef.batchTip),
      ]) : null,
      h('div', { key: 'params', className: 'iwb-batch-params' }, [
        h('label', { key: 'aspect', className: 'iwb-batch-param' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '本次画幅'),
          h('select', {
            key: 's', className: 'iwb-input small', value: batchAspect, disabled: !!batchBusy,
            'aria-label': '本次生成画幅',
            onChange: function (e) { changeBatchAspect(e.target.value) },
          }, aspectOptions(batchAspect, batchShotIds.length > 1 ? '跟随各镜头设置' : '默认画幅（跟随全局）')),
        ]),
        h('label', { key: 'res', className: 'iwb-batch-param' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '本次分辨率'),
          h('select', {
            key: 's', className: 'iwb-input small', value: batchResolution, disabled: !!batchBusy,
            'aria-label': '本次生成分辨率',
            onChange: function (e) { changeBatchResolution(e.target.value) },
          }, resolutionOptions(batchResolution, batchShotIds.length > 1 ? '跟随各镜头设置' : '默认分辨率（跟随全局）')),
        ]),
        h('div', { key: 'hint', className: 'iwb-foot-hint iwb-batch-param-hint' }, batchBusy === 'preview' ? '正在更新预览…' : '修改后会重新生成预览；确认后同步保存到镜头设置'),
      ]),
      h('div', { key: 'list', className: 'iwb-batch-list' }, (batchPreview.items || []).map(function (item, index) {
        return h('div', { key: item.shotId || index, className: cx('iwb-batch-item', !item.ok && 'is-bad') }, [
          h('div', { key: 'head', className: 'iwb-batch-item-head' }, [
            h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(index + 1).padStart(2, '0')),
            h('span', { key: 't', className: 'iwb-batch-item-title' }, item.title || '未命名镜头'),
            h('span', { key: 's', className: cx('iwb-shot-status', item.ok ? 'tone-info' : 'tone-bad') }, item.ok ? '可生成' : '跳过'),
          ]),
          item.ok
            ? h('div', { key: 'meta', className: 'iwb-batch-item-meta' }, [modeLabelOf(item.mode), item.aspect || '', item.resolution || '', outfitPlanLabel(item.outfit), item.refsCount ? '参考 ' + item.refsCount + ' 张' : '', item.model || ''].filter(Boolean).join(' · '))
            : h('div', { key: 'err', className: 'iwb-validation' }, item.error || '无法生成'),
          item.ok && Array.isArray(item.warnings) && item.warnings.length
            ? h(PromptWarnings, { key: 'warnings', warnings: item.warnings, limit: 3 })
            : null,
          item.ok ? h('pre', { key: 'p', className: 'iwb-batch-item-prompt' }, item.apiPrompt || item.prompt || '') : null,
        ])
      })),
      h('div', { key: 'budget', className: 'iwb-batch-budget' }, [
        h('div', { key: 'msg', className: 'iwb-batch-budget-msg' }, batchBg.message || ''),
        batchBg.blocked ? h('div', { key: 'block', className: 'iwb-validation' }, batchBg.message || '已超过预算上限，已阻止提交') : null,
        batchBg.requiresConfirmation && !batchBg.blocked ? h('label', { key: 'ok', className: 'iwb-batch-budget-check' }, [
          h('input', {
            type: 'checkbox', checked: batchBudgetAccepted,
            onChange: function (e) { setBatchBudgetAccepted(e.target.checked) },
          }),
          h('span', { key: 't' }, '我确认本次预计超出预算并继续'),
        ]) : null,
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot iwb-batch-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: batchBusy === 'confirm', onClick: closeBatchPreview }, '取消'),
      h('button', {
        key: 'ok', type: 'button', className: 'iwb-btn primary',
        disabled: !!batchBusy || !batchPreview.count || batchBg.blocked || (batchBg.requiresConfirmation && !batchBudgetAccepted),
        onClick: confirmBatchGenerate,
      }, batchBusy === 'confirm' ? '提交中…' : (batchBusy === 'preview' ? '更新预览中…' : ('确认生成 ' + (batchPreview.count || 0) + ' 个镜头'))),
    ]),
  ])) : null

  const addShotExistingCount = selected && Array.isArray(selected.shots) ? selected.shots.length : 0
  const addShotAiHasResult = shotAddAiHistory.length > 0
  const addShotAiLog = shotAddAiHistory.filter(function (m) { return m && m.role === 'user' && m.content }).slice(-3)
  const addShotAiDirections = addShotExistingCount
    ? [
      ['紧接着上一镜', '紧接最后一个镜头的结尾继续推进剧情，保持人物、场景与情绪连贯'],
      ['补一个细节特写', '接在现有镜头之后，补一个细节或情绪特写镜头，推进节奏'],
      ['换个场景推进', '接在现有镜头之后，切换到新的场景继续推进剧情'],
      ['反转 / 收尾', '接在现有镜头之后，设计一个反转或收尾镜头'],
    ]
    : [
      ['开场建立', '作为第一个镜头，建立项目的主要环境、氛围与主体'],
      ['主体亮相', '作为第一个镜头，突出主角或商品主体的外观与特征'],
      ['动作开场', '作为第一个镜头，用明确动作快速抓住注意力'],
    ]
  const shotAddModal = addShotOpen ? h('div', {
    key: 'shot-add-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) closeAddShot() },
  }, h('div', {
    className: 'iwb-modal iwb-shot-modal', ref: addDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-shot-add-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-shot-add-title', className: 'iwb-modal-title' }, '添加镜头'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '标题和画面描述至少填写一项，参数可沿用默认值。'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭添加镜头',
        disabled: busy === 'shot-add' || shotAddAiBusy, onClick: closeAddShot, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-shot-modal-body' }, [
      h('label', { key: 'title', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '镜头标题'),
        h('input', {
          key: 'in', type: 'text', className: 'iwb-input',
          placeholder: '例如：雨夜街角相遇',
          value: shotDraft.title,
          onChange: function (e) { updateShotField('title', e.target.value) },
        }),
      ]),
      h('label', { key: 'prompt', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '画面描述 / 提示词'),
        h('textarea', {
          key: 'in', className: 'iwb-textarea', rows: 4,
          placeholder: '写清主体、动作、环境、构图与氛围',
          value: shotDraft.prompt,
          onChange: function (e) { updateShotField('prompt', e.target.value) },
        }),
      ]),
      h('details', { key: 'assist', className: 'iwb-form-options' }, [
        h('summary', { key: 's' }, 'AI 起草与镜头模板'),
        h('div', { key: 'body', className: 'iwb-form-options-body' }, [
          h('div', { key: 'ai', className: 'iwb-shot-ai-box' }, [
            h('div', { key: 'head', className: 'iwb-shot-ai-head' }, [
              h('span', { key: 't', className: 'iwb-shot-ai-title' }, [
                h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
                'AI 生成这个镜头',
              ]),
              h('span', { key: 'h', className: 'iwb-foot-hint' }, addShotExistingCount
                ? ('结合项目设定与现有 ' + addShotExistingCount + ' 个镜头续写')
                : '结合项目设定生成首版镜头'),
            ]),
            h('div', { key: 'chips', className: 'iwb-shot-ai-chips' }, addShotAiDirections.map(function (g) {
              return h('button', {
                key: g[0], type: 'button', className: 'iwb-chip',
                disabled: shotAddAiBusy || !!busy,
                title: addShotAiHasResult ? '基于当前 AI 建议按这个方向继续调整' : '按这个方向生成镜头',
                onClick: function () {
                  if (addShotAiHasResult) refineAddShotAi(g[1])
                  else {
                    setShotAddAiInstruction(g[1])
                    generateAddShotAi(g[1], [])
                  }
                },
              }, g[0])
            })),
            h('div', { key: 'compose', className: 'iwb-shot-ai-compose' }, [
              h('input', {
                key: 'in', type: 'text', className: 'iwb-input',
                value: shotAddAiInstruction,
                placeholder: addShotExistingCount
                  ? '可选：这个镜头想拍什么？例如：紧接着上一镜，补一个发现线索的特写'
                  : '可选：第一个镜头想拍什么？',
                disabled: shotAddAiBusy || !!busy,
                'aria-label': 'AI 生成镜头的方向要求',
                onChange: function (e) { setShotAddAiInstruction(e.target.value) },
                onKeyDown: function (e) {
                  if (e.key === 'Enter' && !e.isComposing) {
                    e.preventDefault()
                    generateAddShotAi(shotAddAiInstruction, [])
                  }
                },
              }),
              h('button', {
                key: 'go', type: 'button', className: 'iwb-btn primary small',
                disabled: shotAddAiBusy || !!busy,
                onClick: function () { generateAddShotAi(shotAddAiInstruction, []) },
              }, shotAddAiBusy ? '生成中…' : (addShotAiHasResult ? '重新生成' : 'AI 生成镜头')),
            ]),
            shotAddAiError ? h('div', { key: 'err', className: 'iwb-validation' }, shotAddAiError) : null,
            addShotAiHasResult ? h(React.Fragment, { key: 'result' }, [
              addShotAiLog.length ? h('div', { key: 'log', className: 'iwb-shot-ai-log' }, addShotAiLog.map(function (m, i) {
                return h('div', { key: i, className: 'iwb-shot-ai-log-item' }, '你：' + m.content)
              })) : null,
              shotAddAiNote ? h('div', { key: 'note', className: 'iwb-foot-hint' }, 'AI 说明：' + shotAddAiNote) : null,
              h('div', { key: 'refine', className: 'iwb-shot-ai-refine' }, [
                h('input', {
                  key: 'in', type: 'text', className: 'iwb-input',
                  value: shotAddAiFeedback,
                  placeholder: '对生成结果不满意？告诉 AI 哪里需要改…',
                  disabled: shotAddAiBusy || !!busy,
                  'aria-label': 'AI 镜头调整意见',
                  onChange: function (e) { setShotAddAiFeedback(e.target.value) },
                  onKeyDown: function (e) {
                    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); refineAddShotAi() }
                  },
                }),
                h('button', {
                  key: 'send', type: 'button', className: 'iwb-btn small',
                  disabled: shotAddAiBusy || !!busy || !shotAddAiFeedback.trim(),
                  onClick: function () { refineAddShotAi() },
                }, '继续优化'),
              ]),
            ]) : null,
          ]),
          shotTemplates.length ? h('div', { key: 'templates', className: 'iwb-shot-template-block' }, [
            h('div', { key: 'l', className: 'iwb-field-label' }, '镜头模板（' + projectTypeDef.label + '）'),
            h('div', { key: 'chips', className: 'iwb-shot-template-chips' }, shotTemplates.map(function (tpl) {
              return h('button', {
                key: tpl.title, type: 'button', className: cx('iwb-chip', shotDraft.title === tpl.title && 'active'),
                title: tpl.prompt,
                onClick: function () {
                  setShotDraft(function (prev) { return Object.assign({}, prev || emptyShotDraft(), { title: tpl.title, prompt: tpl.prompt }) })
                },
              }, tpl.title)
            })),
          ]) : null,
        ]),
      ]),
      h('details', { key: 'options', className: 'iwb-form-options' }, [
        h('summary', { key: 's' }, '画幅、风格与服装'),
        h('div', { key: 'body', className: 'iwb-form-options-body' }, [
          h('div', { key: 'grid', className: 'iwb-shot-modal-grid' }, [
            h('label', { key: 'mode', className: 'iwb-project-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '创作模式'),
              h('select', {
                key: 'in', className: 'iwb-input', value: shotDraft.mode,
                onChange: function (e) { updateShotField('mode', e.target.value) },
              }, MODE_ORDER.map(function (m) {
                return h('option', { key: m, value: m }, (FALLBACK_MODES[m] && FALLBACK_MODES[m].label) || m)
              })),
            ]),
            h('label', { key: 'aspect', className: 'iwb-project-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
              h('select', {
                key: 'in', className: 'iwb-input', value: shotDraft.aspect,
                onChange: function (e) { updateShotField('aspect', e.target.value) },
              }, aspectOptions(shotDraft.aspect, '默认画幅')),
            ]),
            h('label', { key: 'resolution', className: 'iwb-project-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '分辨率'),
              h('select', {
                key: 'in', className: 'iwb-input', value: shotDraft.resolution,
                onChange: function (e) { updateShotField('resolution', e.target.value) },
              }, resolutionOptions(shotDraft.resolution, '默认分辨率')),
            ]),
            h('label', { key: 'style', className: 'iwb-project-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
              h('select', {
                key: 'in', className: 'iwb-input', value: shotDraft.style,
                onChange: function (e) { updateShotField('style', e.target.value) },
              }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS)),
            ]),
          ]),
          h('label', { key: 'requirement', className: 'iwb-project-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '自定义自动要求（可选）'),
            h('input', {
              key: 'in', type: 'text', className: 'iwb-input',
              placeholder: '留空使用模式默认要求',
              value: shotDraft.requirement,
              onChange: function (e) { updateShotField('requirement', e.target.value) },
            }),
          ]),
          h(OutfitControl, {
            key: 'outfit',
            value: shotDraft,
            items: outfitItems,
            inheritLabel: '跟随项目服装',
            label: '此镜头服装',
            hint: '可为每个镜头设置不同服装',
            onChange: function (next) {
              setShotDraft(function (prev) {
                return Object.assign({}, prev || emptyShotDraft(), {
                  outfitMode: next.outfitMode, outfit: next.outfit, outfitRef: next.outfitRef,
                })
              })
            },
          }),
        ]),
      ]),
      shotAddError ? h('div', { key: 'err', className: 'iwb-validation' }, shotAddError) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('span', { key: 'hint', className: 'iwb-foot-hint' }, 'AI 只生成文本建议，不调用生图模型计费；添加镜头也不会触发生成或计费'),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy === 'shot-add' || shotAddAiBusy, onClick: closeAddShot }, '取消'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: !!busy || shotAddAiBusy, onClick: addShot }, busy === 'shot-add' ? '添加中…' : '添加镜头'),
    ]),
  ])) : null

  const stylePresetSamplePath = stylePresetPending ? styleSamplePathOf(props.styleSamples, stylePresetPending.value) : ''
  const stylePresetModal = stylePresetPending ? h('div', {
    key: 'style-preset-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setStylePresetPending(null) },
  }, h('div', { className: 'iwb-modal iwb-style-modal', ref: stylePresetDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-style-preset-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-style-preset-title', className: 'iwb-modal-title' }, '应用风格「' + (stylePresetPending.label || '') + '」'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '当前项目已有风格内容，请选择替换还是合并'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭风格确认', onClick: function () { setStylePresetPending(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      h('div', { key: 'summary', className: 'iwb-style-preset-preview' }, [
        stylePresetSamplePath ? h('div', { key: 'img', className: 'iwb-style-modal-sample' }, h(Img, { path: stylePresetSamplePath, alt: stylePresetPending.label || '风格样张' })) : null,
        h('div', { key: 's', className: 'iwb-style-preset-summary' }, stylePresetPending.summary || ''),
        h('div', { key: 'kw', className: 'iwb-style-preset-meta' }, '风格关键词：' + (stylePresetPending.keywords || '')),
        h('div', { key: 'p', className: 'iwb-style-preset-meta' }, '配色：' + (stylePresetPending.palette || '')),
        h('div', { key: 'l', className: 'iwb-style-preset-meta' }, '光线：' + (stylePresetPending.lighting || '')),
        h('div', { key: 'c', className: 'iwb-style-preset-meta' }, '镜头：' + (stylePresetPending.camera || '')),
        h('div', { key: 'co', className: 'iwb-style-preset-meta' }, '构图：' + (stylePresetPending.composition || '')),
        h('div', { key: 'a', className: 'iwb-style-preset-meta' }, '避免项：' + (stylePresetPending.avoid || '')),
      ]),
      h('div', { key: 'hint', className: 'iwb-foot-hint' }, '「合并」会保留已有风格关键词，只补充当前为空的配色 / 光线 / 镜头 / 构图 / 避免项。'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: function () { setStylePresetPending(null) } }, '取消'),
      h('button', { key: 'merge', type: 'button', className: 'iwb-btn', onClick: function () { applyStylePackage(stylePresetPending, 'merge') } }, '合并到现有风格'),
      h('button', { key: 'replace', type: 'button', className: 'iwb-btn primary', onClick: function () { applyStylePackage(stylePresetPending, 'replace') } }, '替换现有风格'),
    ]),
  ])) : null

  const styleRefFields = styleRefResult ? styleFieldsFromAnalysis(styleRefResult) : null
  const styleRefModal = styleRefOpen ? h('div', {
    key: 'style-ref-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !styleRefBusy) setStyleRefOpen(false) },
  }, h('div', { className: 'iwb-modal iwb-style-modal', ref: styleRefDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-style-ref-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-style-ref-title', className: 'iwb-modal-title' }, '参考图提取风格'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '上传一张喜欢的图，只提取画风、色彩、光线与镜头语言，不复制主体身份'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭参考图提取风格', disabled: styleRefBusy, onClick: function () { setStyleRefOpen(false) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-style-ref-body' }, [
      h('div', { key: 'upload-row', className: 'iwb-row' }, [
        h('label', { key: 'upload', className: 'iwb-btn small' }, [
          h('input', {
            key: 'in', type: 'file', accept: 'image/*', style: { display: 'none' }, disabled: styleRefBusy,
            onChange: function (e) {
              const file = e.target.files && e.target.files[0]
              e.target.value = ''
              if (file) handleStyleRefUpload(file)
            },
          }),
          '上传参考图',
        ]),
        h('span', { key: 'hint', className: 'iwb-foot-hint' }, styleRefSource ? '已选择：' + styleRefSource.name : '支持 PNG / JPEG / WebP'),
      ]),
      finalizedShots.length ? h('div', { key: 'history-pick', className: 'iwb-style-ref-history' }, [
        h('div', { key: 't', className: 'iwb-field-label' }, '或从项目定稿选择'),
        h('div', { key: 'list', className: 'iwb-style-ref-thumbs' }, finalizedShots.slice(0, 8).map(function (shotItem) {
          return h('button', {
            key: shotItem.id, type: 'button', className: 'iwb-style-ref-thumb', title: shotItem.title || '项目定稿', disabled: styleRefBusy,
            onClick: function () { pickStyleRefHistory(shotItem) },
          }, h(Img, { path: historyImagePath(shotItem.finalHistoryId, 0), alt: shotItem.title || '定稿' }))
        })),
      ]) : null,
      styleRefSource ? h('div', { key: 'source', className: 'iwb-style-ref-source' }, [
        styleRefSource.kind === 'history'
          ? h(Img, { key: 'im', path: styleRefSource.previewPath, alt: styleRefSource.name })
          : h('img', { key: 'im', src: styleRefSource.previewPath, alt: styleRefSource.name }),
        h('div', { key: 'meta', className: 'iwb-style-ref-source-meta' }, [
          h('div', { key: 'n', className: 'iwb-style-ref-source-name' }, styleRefSource.name || '参考图'),
          h('div', { key: 'h', className: 'iwb-foot-hint' }, '分析只用于项目风格设定，不会把参考图主体写入角色或分镜'),
        ]),
      ]) : null,
      styleRefError ? h('div', { key: 'err', className: 'iwb-validation' }, styleRefError) : null,
      styleRefResult ? h('div', { key: 'result', className: 'iwb-style-ref-result' }, [
        h('div', { key: 'sum', className: 'iwb-section-title' }, '提取结果'),
        styleRefResult.summary ? h('div', { key: 'desc', className: 'iwb-lib-desc' }, styleRefResult.summary) : null,
        Array.isArray(styleRefResult.tags) && styleRefResult.tags.length ? h('div', { key: 'tags', className: 'iwb-row' }, styleRefResult.tags.map(function (t) { return h('span', { key: t, className: 'iwb-chip' }, t) })) : null,
        h('div', { key: 'fields', className: 'iwb-style-ref-fields' }, [
          ['风格关键词', styleRefFields.styleKeywords],
          ['配色', styleRefFields.palette],
          ['光线', styleRefFields.lighting],
          ['镜头', styleRefFields.camera],
          ['构图', styleRefFields.composition],
        ].filter(function (x) { return !!x[1] }).map(function (x) {
          return h('div', { key: x[0], className: 'iwb-style-field-row' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, x[0]),
            h('span', { key: 'v', className: 'iwb-style-field-value' }, x[1]),
          ])
        })),
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: styleRefBusy, onClick: function () { setStyleRefOpen(false) } }, '关闭'),
      h('button', {
        key: 'analyze', type: 'button', className: 'iwb-btn', disabled: !styleRefSource || styleRefBusy,
        onClick: analyzeStyleRef,
      }, styleRefBusy ? '分析中…' : (styleRefResult ? '重新分析' : '分析风格')),
      h('button', {
        key: 'apply', type: 'button', className: 'iwb-btn primary', disabled: !styleRefResult || styleRefBusy,
        onClick: applyStyleRefResult,
      }, '应用到项目风格'),
    ]),
  ])) : null

  const reuseProjects = projects.filter(function (p) {
    return p && p.id && p.id !== (selected && !newMode ? selected.id : '')
  })
  const styleReuseModal = styleReuseOpen ? h('div', {
    key: 'style-reuse-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setStyleReuseOpen(false) },
  }, h('div', { className: 'iwb-modal iwb-style-modal', ref: styleReuseDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-style-reuse-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-style-reuse-title', className: 'iwb-modal-title' }, '沿用已有项目风格'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '复制其他项目的风格关键词、配色、光线、镜头、构图与避免项'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭沿用项目风格', onClick: function () { setStyleReuseOpen(false) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-style-reuse-body' }, reuseProjects.length ? reuseProjects.map(function (projectItem) {
      const d = projectDraftOf(projectItem)
      const summary = [d.styleKeywords, d.palette, d.lighting].filter(Boolean).join(' · ')
      return h('div', { key: projectItem.id, className: 'iwb-style-reuse-row' }, [
        h('div', { key: 'main', className: 'iwb-style-reuse-main' }, [
          h('div', { key: 'n', className: 'iwb-style-preset-name' }, projectItem.name || '未命名项目'),
          h('div', { key: 's', className: 'iwb-style-preset-summary' }, summary || '（该项目暂未填写风格设定）'),
        ]),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: function () { applyReuseProjectStyle(projectItem) } }, '沿用这套设定'),
      ])
    }) : h('div', { key: 'empty', className: 'iwb-empty' }, [
      h('div', { key: 'a' }, '没有其他项目可沿用'),
      h('div', { key: 'b', className: 'iwb-empty-sub' }, '先创建或保存另一个项目，再来复用它的风格设定。'),
    ])),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'close', type: 'button', className: 'iwb-btn', onClick: function () { setStyleReuseOpen(false) } }, '关闭'),
    ]),
  ])) : null

  const poseModal = posePicker ? h('div', {
    key: 'pose-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setPosePicker(null) },
  }, h('div', { className: 'iwb-modal iwb-style-modal', ref: poseDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-pose-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-pose-title', className: 'iwb-modal-title' }, posePicker.target === 'project' ? '选择项目固定参考' : '选择镜头素材参考'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, posePicker.target === 'project'
          ? '从素材库选择参考图，加入项目的固定参考，自动带入每个镜头'
          : '从素材库选择一张参考图添加到当前镜头，姿势 / 场景素材还会辅助生成描述'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭素材选择', onClick: function () { setPosePicker(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-pose-body' }, [
      h('div', { key: 'tabs', className: 'iwb-pose-tabs' }, CATS.map(function (cat) {
        return h('button', {
          key: cat, type: 'button', className: cx('iwb-chip', posePicker.category === cat && 'active'),
          onClick: function () { changeAssetPickerCategory(cat) },
        }, CAT_LABELS[cat] || cat)
      })),
      posePicker.loading ? h('div', { key: 'loading', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取素材…'])
        : posePicker.error ? h('div', { key: 'err', className: 'iwb-validation' }, posePicker.error)
          : posePicker.items.length ? h('div', { key: 'grid', className: 'iwb-pose-grid' }, posePicker.items.map(function (item) {
            return h('button', { key: item.id, type: 'button', className: 'iwb-pose-item', title: item.name, onClick: function () { applyAssetItem(item) } }, [
              h('div', { key: 'im', className: 'iwb-pose-thumb' }, h(Img, { path: libraryPath(item), alt: item.name })),
              h('div', { key: 'n', className: 'iwb-pose-name' }, item.name || '未命名素材'),
            ])
          })) : h('div', { key: 'empty', className: 'iwb-empty' }, [
            h('div', { key: 'a' }, '素材库里还没有「' + (CAT_LABELS[posePicker.category] || posePicker.category) + '」素材'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, '可切换到其他分类，或先到素材库添加素材。'),
          ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'close', type: 'button', className: 'iwb-btn', onClick: function () { setPosePicker(null) } }, '关闭'),
    ]),
  ])) : null

  const templatesModal = templatesOpen ? h('div', {
    key: 'templates-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !templateUseBusy) setTemplatesOpen(false) },
  }, h('div', {
    className: 'iwb-modal iwb-project-template-modal', ref: templatesDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-templates-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-project-templates-title', className: 'iwb-modal-title' }, '项目模板'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '模板只保存项目类型、风格设定与镜头结构，不包含图片、结果和引用素材'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭项目模板',
        disabled: !!templateUseBusy, onClick: function () { setTemplatesOpen(false) }, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-project-template-body' }, [
      templatesError ? h('div', { key: 'err', className: 'iwb-validation' }, templatesError) : null,
      templatesLoading ? h('div', { key: 'loading', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取项目模板…'])
        : projectTemplates.length ? h('div', { key: 'grid', className: 'iwb-project-template-grid' }, projectTemplates.map(function (tpl) {
          const typeDef = PROJECT_TYPES.find(function (t) { return t.value === normalizeProjectType(tpl.type) }) || PROJECT_TYPES[0]
          const styleText = [tpl.styleKeywords, tpl.palette, tpl.lighting].filter(Boolean).join(' · ')
          const busyTpl = templateUseBusy === tpl.id
          const shotsList = Array.isArray(tpl.shots) ? tpl.shots : []
          return h('article', { key: tpl.id, className: cx('iwb-project-template-card', tpl.builtIn && 'is-builtin') }, [
            h('div', { key: 'head', className: 'iwb-project-template-head' }, [
              h('div', { key: 'tw', className: 'iwb-project-template-title-wrap' }, [
                h('div', { key: 'n', className: 'iwb-project-template-name' }, tpl.name || '未命名模板'),
                h('div', { key: 'm', className: 'iwb-project-template-meta' }, [
                  tpl.builtIn ? '内置模板' : '自定义模板',
                  typeDef.label,
                  shotsList.length + ' 个镜头',
                ].join(' · ')),
              ]),
              tpl.builtIn ? h('span', { key: 'b', className: 'iwb-pill' }, '内置') : null,
            ]),
            tpl.description ? h('div', { key: 'd', className: 'iwb-project-template-desc', title: tpl.description }, tpl.description) : null,
            styleText ? h('div', { key: 's', className: 'iwb-project-template-style' }, styleText) : null,
            shotsList.length ? h('div', { key: 'shots', className: 'iwb-project-template-shots' }, shotsList.slice(0, 6).map(function (shot, i) {
              return h('span', { key: i, className: 'iwb-chip' }, shot.title || ('镜头 ' + (i + 1)))
            })) : null,
            h('div', { key: 'acts', className: 'iwb-project-template-actions' }, [
              h('button', {
                key: 'use', type: 'button', className: 'iwb-btn small primary', disabled: !!templateUseBusy,
                onClick: function () { useProjectTemplate(tpl) },
              }, busyTpl ? '新建中…' : '用此模板新建'),
              h('button', {
                key: 'export', type: 'button', className: 'iwb-btn small', disabled: !!templateUseBusy,
                title: '导出为可分享的 .iwb-template.json 文件',
                onClick: function () { exportProjectTemplateFile(tpl) },
              }, '导出'),
              !tpl.builtIn ? h('button', {
                key: 'del', type: 'button', className: cx('iwb-btn small danger', templateArmedId === tpl.id && 'confirm'),
                disabled: !!templateUseBusy,
                onClick: function () { deleteProjectTemplate(tpl) },
              }, templateArmedId === tpl.id ? '确认删除' : '删除') : null,
            ]),
          ])
        })) : h('div', { key: 'empty', className: 'iwb-empty' }, [
          h('div', { key: 'a' }, '还没有项目模板'),
          h('div', { key: 'b', className: 'iwb-empty-sub' }, '在项目右上角「更多」中可以把当前项目保存为模板。'),
        ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('label', { key: 'import', className: 'iwb-btn iwb-project-template-import' }, [
        h('input', {
          key: 'in', ref: templateImportInputRef, type: 'file', accept: '.json,.iwb-template.json,application/json', style: { display: 'none' },
          disabled: !!templateUseBusy,
          onChange: function (e) {
            const file = e.target.files && e.target.files[0]
            e.target.value = ''
            if (file) importProjectTemplateFile(file)
          },
        }),
        '导入模板文件',
      ]),
      h('button', { key: 'close', type: 'button', className: 'iwb-btn', disabled: !!templateUseBusy, onClick: function () { setTemplatesOpen(false) } }, '关闭'),
    ]),
  ])) : null

  const templateSaveModal = templateSaveOpen ? h('div', {
    key: 'template-save-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !templateSaveBusy) setTemplateSaveOpen(false) },
  }, h('div', {
    className: 'iwb-modal iwb-project-template-save-modal', ref: templateSaveDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-template-save-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-project-template-save-title', className: 'iwb-modal-title' }, '保存为项目模板'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '会复制当前项目的类型、风格设定和镜头结构；不保存参考图、角色、历史和生成结果'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭保存模板',
        disabled: templateSaveBusy, onClick: function () { setTemplateSaveOpen(false) }, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      templateSaveError ? h('div', { key: 'err', className: 'iwb-validation' }, templateSaveError) : null,
      h('label', { key: 'name', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '模板名称'),
        h('input', {
          key: 'in', type: 'text', className: 'iwb-input', value: templateSaveName, maxLength: 80,
          placeholder: '例如：雨夜角色套图',
          onChange: function (e) { setTemplateSaveName(e.target.value) },
        }),
      ]),
      h('label', { key: 'desc', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '模板说明（可选）'),
        h('textarea', {
          key: 'in', className: 'iwb-textarea', rows: 3, value: templateSaveDescription, maxLength: 400,
          placeholder: '这个模板适合什么场景、有哪些注意点',
          onChange: function (e) { setTemplateSaveDescription(e.target.value) },
        }),
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: templateSaveBusy, onClick: function () { setTemplateSaveOpen(false) } }, '取消'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: templateSaveBusy, onClick: submitTemplateSave }, templateSaveBusy ? '保存中…' : '保存模板'),
    ]),
  ])) : null

  const exportModal = exportOpen && selected ? h(ProjectExportModal, {
    key: 'export-modal',
    selected: selected,
    options: exportOptions,
    preview: exportPreview,
    loading: exportPreviewLoading,
    error: exportPreviewError,
    busy: exportBusy,
    dialogRef: exportDialogRef,
    onClose: function () { if (!exportBusy) setExportOpen(false) },
    onToggleOption: toggleExportOption,
    onDownload: downloadProjectExport,
  }) : null

  const importResultModal = importResult ? h('div', {
    key: 'import-result-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setImportResult(null) },
  }, h('div', {
    className: 'iwb-modal iwb-project-import-result-modal', ref: importResultDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-import-result-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-project-import-result-title', className: 'iwb-modal-title' }, '项目导入完成'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, (importResult.project && importResult.project.name) || '项目已导入'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭导入结果', onClick: function () { setImportResult(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-project-import-result-body' }, [
      h('div', { key: 'stats', className: 'iwb-project-export-counts' }, [
        h('span', { key: 'lib' }, '素材 ' + (importResult.libraryImported || 0)),
        h('span', { key: 'role' }, '角色 ' + (importResult.rolesImported || 0)),
        h('span', { key: 'up' }, '上传参考 ' + (importResult.uploadsImported || 0)),
        h('span', { key: 'his' }, '历史 ' + (importResult.historiesImported || 0)),
        h('span', { key: 'out' }, '输出图片 ' + (importResult.outputsImported || 0)),
        importResult.removedRefs ? h('span', { key: 'rm' }, '清理失效引用 ' + importResult.removedRefs) : null,
      ].filter(Boolean)),
      Array.isArray(importResult.warnings) && importResult.warnings.length ? h('div', { key: 'warn', className: 'iwb-project-export-missing' }, [
        h('div', { key: 't', className: 'iwb-field-label' }, '导入提示（' + importResult.warnings.length + '）'),
        h('ul', { key: 'ul' }, importResult.warnings.slice(0, 10).map(function (msg, i) { return h('li', { key: i }, msg) })),
        importResult.warnings.length > 10 ? h('div', { key: 'more', className: 'iwb-foot-hint' }, '还有 ' + (importResult.warnings.length - 10) + ' 项提示。') : null,
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', onClick: function () { setImportResult(null) } }, '好的'),
    ]),
  ])) : null

  const totalShots = activeShots.length + finalizedShots.length
  const progressPct = totalShots ? Math.round((finalizedShots.length / totalShots) * 100) : 0
  const outfitLabel = String(draft.outfit || '').trim() || (draft.outfitRef && (draft.outfitRef.name || draft.outfitRef.label)) || '未设置'
  const presetLabel = (function () {
    const wanted = String(draft.defaultPresetId || (selected && selected.defaultPresetId) || '')
    if (!wanted) return '跟随全局'
    const found = presetChoices.find(function (p) { return p && p.id === wanted })
    return (found && (presetDisplayName(found) || found.label)) || wanted
  })()
  const nextStep = (function () {
    if (projectDirty) return { title: '保存项目设定', copy: '当前有未保存修改，保存后即可使用最新设定制作分镜。', act: 'save', btn: '保存项目' }
    if (!totalShots) return { title: '添加第一个镜头', copy: '可以手动添加，或用 AI 起草分镜；项目风格会自动加入镜头提示词。', act: 'add', btn: '添加镜头' }
    if (finalizedShots.length < totalShots) return { title: '继续制作分镜', copy: '还有 ' + (totalShots - finalizedShots.length) + ' 个镜头未定稿。生成候选图后，选出每个镜头的定稿。', act: 'shots', btn: '查看分镜' }
    return { title: '查看定稿', copy: '所有镜头已定稿，可按镜头顺序检查最终结果。', act: 'final', btn: '查看定稿' }
  })()
  const projectOverview = selected && !newMode ? h('aside', { key: 'overview', className: 'iwb-project-overview', 'aria-label': '项目概览' }, [
    h('div', { key: 'head', className: 'iwb-project-overview-head' }, [
      h('h2', { key: 't' }, '项目概览'),
      h('span', { key: 's' }, '批量前核对'),
    ]),
    h('div', { key: 'body', className: 'iwb-project-overview-body' }, [
      h('section', { key: 'next', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '下一步'),
        h('div', { key: 'card', className: 'iwb-overview-next' }, [
          h('b', { key: 't' }, nextStep.title),
          h('p', { key: 'p' }, nextStep.copy),
          h('button', {
            key: 'a', type: 'button', className: 'iwb-btn small',
            onClick: function () {
              if (nextStep.act === 'add') openAddShot()
              else if (nextStep.act === 'save') saveProject()
              else setActiveTab(nextStep.act)
            },
          }, nextStep.btn),
        ]),
      ]),
      h('section', { key: 'style', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, 'Style Bible'),
        h('div', { key: 'v', className: 'iwb-overview-title' }, String(draft.styleKeywords || '').trim() || '尚未填写风格关键词'),
      ]),
      h('section', { key: 'progress', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '镜头进度'),
        h('div', { key: 'track', className: 'iwb-overview-track' }, h('div', { className: 'iwb-overview-fill', style: { width: progressPct + '%' } })),
        h('div', { key: 'meta', className: 'iwb-overview-meta' }, '已定稿 ' + finalizedShots.length + ' / ' + totalShots + ' · ' + progressPct + '%'),
      ]),
      h('section', { key: 'ctx', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '项目上下文'),
        h('div', { key: 'list', className: 'iwb-overview-kv' }, [
          h('div', { key: 'cast', className: 'iwb-overview-row' }, [h('span', { key: 'a' }, '角色'), h('b', { key: 'b' }, castNames.length ? castNames.join('、') : '未关联')]),
          h('div', { key: 'outfit', className: 'iwb-overview-row' }, [h('span', { key: 'a' }, '项目服装'), h('b', { key: 'b', title: outfitLabel }, outfitLabel)]),
          h('div', { key: 'model', className: 'iwb-overview-row' }, [h('span', { key: 'a' }, '默认模型'), h('b', { key: 'b', title: presetLabel }, presetLabel)]),
        ]),
      ]),
      h('section', { key: 'check', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '批量前核对'),
        h('div', { key: 'list', className: 'iwb-overview-kv' }, [
          h('div', { key: 'pending', className: 'iwb-overview-row' }, [h('span', { key: 'a' }, '待制作镜头'), h('b', { key: 'b' }, String(Math.max(0, totalShots - finalizedShots.length)) + ' 个')]),
          h('div', { key: 'type', className: 'iwb-overview-row' }, [h('span', { key: 'a' }, '项目类型'), h('b', { key: 'b' }, projectTypeDef.label)]),
        ]),
      ]),
    ]),
  ]) : null

  return h('div', { className: cx('iwb-project-workspace', projectOverview && 'iwb-project-workspace-3') }, [
    listNode,
    h('main', { key: 'main', className: 'iwb-canvas iwb-project-ws-main' }, mainContent),
    projectOverview,
    shotRefTarget ? h(ShotHistoryRefModal, {
      key: 'shot-ref-from-history',
      projectId: selected ? selected.id : '',
      target: shotRefTarget,
      toast: toast,
      onClose: function () { setShotRefTarget(null) },
      onSaved: handleShotRefSaved,
    }) : null,
    roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
      key: 'project-role-ref',
      record: roleRefTarget.record,
      mode: roleRefTarget.mode || 'ref',
      defaultRoleId: roleRefTarget.defaultRoleId || '',
      defaultRefRole: '',
      defaultLabel: roleRefTarget.defaultLabel || '',
      roles: roles,
      toast: toast,
      onClose: function () { setRoleRefTarget(null) },
      onSaved: handleRoleRefSaved,
    }) : null,
    h(MatrixModal, {
      key: 'matrix-modal',
      open: matrixOpen && !!selected && !newMode,
      project: selected,
      roles: roles,
      aspects: aspectChoices,
      resolutions: resolutionChoices,
      onClose: closeMatrixModal,
      onApplied: applyMatrixResult,
    }),
    h(ProjectStoryViewer, {
      key: 'story-viewer',
      open: storyOpen && !!selected && !newMode,
      items: storyItems,
      records: records,
      initialIndex: 0,
      projectName: selected ? (selected.name || draft.name || '') : '',
      includeUnfinalized: storyIncludeUnfinalized,
      onToggleIncludeUnfinalized: setStoryIncludeUnfinalized,
      onClose: function () { setStoryOpen(false) },
    }),
    finalsExportConfirmModal,
    batchDeleteModal,
    batchModal,
    shotAddModal,
    stylePresetModal,
    styleRefModal,
    styleReuseModal,
    poseModal,
    templatesModal,
    templateSaveModal,
    exportModal,
    importResultModal,
    reviewOpen && selected ? h(ProjectReviewView, {
      key: 'project-review-view',
      open: true,
      projectId: selected.id,
      projectName: selected.name || draft.name || '',
      shots: shots,
      records: records,
      hints: activeDiffHints,
      onSetFinal: setShotFinal,
      onRepair: function (shotId) {
        setReviewOpen(false)
        setActiveTab('shots')
        setShotFilter('all')
        setRepairShotId(shotId)
      },
      onMarkIntent: markShotDiffIntent,
      onOpenImage: props.onOpenImage,
      onClose: function () { setReviewOpen(false) },
    }) : null,
    h(DirectorModal, {
      key: 'director-modal',
      open: directorOpen && !!selected && !newMode,
      project: selected,
      selectRunId: directorSelectId,
      sessionId: props.sessionId || '',
      toast: toast,
      onRefreshProjects: props.onRefreshProjects,
      onClose: function () { setDirectorOpen(false); setDirectorSelectId('') },
    }),
    reviewModal ? h(ImageReviewModal, {
      key: 'project-review',
      state: reviewModal,
      onClose: function () { setReviewModal(null) },
      onRun: function () { const rec = reviewModal.record; setReviewModal(null); openShotReview(rec, true) },
      onApplyPrompt: function (prompt) {
        setReviewModal(null)
        if (props.onApplyReviewPrompt) props.onApplyReviewPrompt(prompt)
      },
      onApplySuggestionEdit: function (prompt) {
        const rec = reviewModal.record
        setReviewModal(null)
        if (props.onApplyReviewSuggestionEdit) props.onApplyReviewSuggestionEdit(rec, prompt)
      },
      onRetrySuggestion: function (prompt) {
        const rec = reviewModal.record
        setReviewModal(null)
        if (props.onRetryReviewSuggestion) props.onRetryReviewSuggestion(rec, prompt)
      },
    }) : null,
    compareA && compareB ? h(CompareModal, {
      key: 'project-compare',
      a: compareA,
      b: compareB,
      onClose: function () { setCompareA(null); setCompareB(null) },
      onApplyPrompt: props.onApplyReviewPrompt,
    }) : null,
    h(ProjectAssistModal, {
      key: 'project-assist',
      open: assistOpen,
      initialTab: assistTab,
      initial: { name: draft.name || '', brief: draft.brief || '', styleKeywords: draft.styleKeywords || '' },
      context: Object.assign({}, draft, { characterIds: castIds.slice(), recentCompare: readCompareContext().slice(0, 1200) }),
      existingShots: selected && !newMode && Array.isArray(selected.shots) ? selected.shots : [],
      castNames: castNames,
      projectId: selected && !newMode ? selected.id : '',
      assistAvailable: props.assistAvailable,
      assistModel: props.assistModel,
      onClose: function () { setAssistOpen(false) },
      onApply: applyProjectAssist,
      onApplyStyle: applyStyleAiOption,
      onApplyAudit: applyProjectAudit,
      onSendDirector: sendProjectAssistToDirector,
    }),
  ])
}

export { ProjectWorkspace }
