// 主工作台面板。
import { BudgetModal } from '../modals/BudgetModal.js'
import { UsageModal } from '../modals/UsageModal.js'
import { ConfigModal } from '../modals/ConfigModal.js'
import { ContinueEditModal } from '../modals/ContinueEditModal.js'
import { DraftDiffModal } from '../modals/DraftDiffModal.js'
import { GlobalSearchModal } from '../modals/GlobalSearchModal.js'
import { MaintenanceModal } from '../modals/MaintenanceModal.js'
import { PreferencesModal } from '../modals/PreferencesModal.js'
import { RetryPresetModal } from '../modals/RetryPresetModal.js'
import { ShortcutHelpModal } from '../modals/ShortcutHelpModal.js'
import { SpecialRefConfirmModal } from '../modals/SpecialRefConfirmModal.js'
import { readStoredRolePlans, roleSummaryOf, shouldConfirmRoleLeave, slotsHaveRoleRefs } from '../roles/role-model.js'
import { mainWorkbenchIntent, openRightbarWorkbenchFromMain, sessionContextStore, sessionJobKey, syncWorkbenchContext, useActiveSessionId } from '../session.js'
import { ACTIVE_CREATE_JOB_KEY, ACTIVE_ROLE_JOB_KEY, apiGet, apiPost, apiPut, isAbortError, readStoredJob, taskStore, useActiveTasks, writeStoredJob } from '../shared/api.js'
import { readCompareContext, readRefAnalysisCache, refAnalysisContextText, reviewContextText } from '../shared/ai-assist.js'
import { ASPECTS, ASPECT_LABELS, FALLBACK_MODES, JOB_KIND_LABELS, MAX_REFS, MODE_ORDER, RESOLUTIONS, SLOT_ORDER, STYLE_PRESETS, assetUseTargetOf, isSelectableMode } from '../shared/constants.js'
import { effectiveCapabilities } from '../shared/config-model.js'
import { slotLabel } from '../shared/format.js'
import { historyImagePath, libraryPath } from '../shared/paths.js'
import { React, h, useCallback, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { activeRefsOf, emptySlots, refPayload } from '../shared/slots.js'
import { readStyleDrafts, writeStyleDrafts } from '../shared/style-drafts.js'
import { Icon, useDialogA11y, useGenerateConfirm, useStableCallback } from '../shared/ui.js'
import { AssetLibraryWorkspace } from './AssetLibraryWorkspace.js'
import { planLibrarySelection, taskStatusInfo } from '../shared/studio-model.js'
import { AssistantDock } from './AssistantDock.js'
import { ProjectWorkspace } from './ProjectWorkspace.js'
import { PromptPanel } from './PromptPanel.js'
import { HistoryModal, ResultsPanel } from './ResultsPanel.js'
import { RoleWorkspace } from './RoleWorkspace.js'
import { Shelf } from './Shelf.js'
import { SlotGrid } from './SlotGrid.js'
import { createWorkbenchMiscActions } from './WorkbenchMiscActions.js'
import { createWorkbenchHistoryActions } from './WorkbenchHistoryActions.js'
import { createWorkbenchCreateActions } from './WorkbenchCreateActions.js'
import { createWorkbenchTemplates } from './WorkbenchTemplates.js'
import { createWorkbenchProjects } from './WorkbenchProjects.js'
import { createWorkbenchReview } from './WorkbenchReview.js'
import { createWorkbenchRoleSlots } from './WorkbenchRoleSlots.js'
import { slotsFromContextRefs } from './AgentDraftRefs.js'
import { useWorkbenchHistory } from './useWorkbenchHistory.js'
import { useWorkbenchLibrary } from './useWorkbenchLibrary.js'
import { renderWorkbenchTopbar } from './WorkbenchPanelChrome.js'
import { renderCreateModeBar, renderCreateWorkspace } from './WorkbenchPanelCreateView.js'
import { renderWorkbenchModals } from './WorkbenchPanelModalsView.js'
import { dataWarningsOf } from './useWorkbenchSettings.js'

function findModeDef(modes, id) {
  if (modes && Array.isArray(modes)) {
    for (let i = 0; i < modes.length; i++) if (modes[i].id === id) return modes[i]
  }
  return FALLBACK_MODES[id] || FALLBACK_MODES.free
}

function fallbackModes() {
  return MODE_ORDER.map(function (id) { return FALLBACK_MODES[id] })
}

function pageVisible() {
  try { return typeof document === 'undefined' || document.visibilityState !== 'hidden' } catch (e) { return true }
}

const MemoShelf = React.memo(Shelf)

const MemoSlotGrid = React.memo(SlotGrid)

const MemoPromptPanel = React.memo(PromptPanel)

const MemoResultsPanel = React.memo(ResultsPanel)

const MemoConfigModal = React.memo(ConfigModal)

function WorkbenchPanel(props) {
  const openConversation = props && props.openConversation
  const activeSessionId = useActiveSessionId()
  const [state, setState] = useState(null)
  const [dataWarnings, setDataWarnings] = useState([])
  const [roles, setRoles] = useState([])
  const [rolesTotal, setRolesTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [contextReady, setContextReady] = useState(false)
  const activeTasks = useActiveTasks()
  const genConfirm = useGenerateConfirm()

  const [mode, setMode] = useState('free')
  const [editKind, setEditKind] = useState('edit')
  const [prompt, setPrompt] = useState(FALLBACK_MODES.free.prompt)
  const [assistantTarget, setAssistantTarget] = useState('prompt')
  const [assistantOpenNonce, setAssistantOpenNonce] = useState(0)
  const [assistantReveal, setAssistantReveal] = useState(null)
  const [assistantDockOpen, setAssistantDockOpen] = useState(false)
  const [drafts, setDrafts] = useState({})
  const [styleDrafts, setStyleDrafts] = useState({})
  const [requirementEdits, setRequirementEdits] = useState({})
  const [style, setStyle] = useState('')
  const [aspect, setAspect] = useState('3:4')
  const [resolution, setResolution] = useState('1K')
  const [modelPresetId, setModelPresetId] = useState('')
  const [count, setCount] = useState(1)
  const [transparent, setTransparent] = useState(false)
  const [slots, setSlots] = useState(emptySlots)
  const slotsRef = useRef(slots)
  slotsRef.current = slots
  const rolePlansRef = useRef({})
  const rolePlanRestoreKeyRef = useRef('')
  const [targetSlot, setTargetSlot] = useState('character')
  const requestOpenAssistant = useCallback(function (target) {
    setAssistantDockOpen(true)
    setAssistantTarget(target === 'requirement' ? 'requirement' : 'prompt')
    setAssistantOpenNonce(function (n) { return n + 1 })
  }, [])
  const changeAssistantTarget = useCallback(function (next) {
    setAssistantTarget(next === 'requirement' ? 'requirement' : 'prompt')
  }, [])

  const [uploading, setUploading] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [slotUndo, setSlotUndo] = useState(null)
  const [workspace, setWorkspaceState] = useState('create')
  const roleDirtyRef = useRef(false)
  const setWorkspace = useStableCallback(function (next) {
    if (shouldConfirmRoleLeave(workspace, next, roleDirtyRef.current)) {
      const message = '角色设定有未保存修改，切换工作区将丢失这些修改。确定继续吗？'
      if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(message)) return
      roleDirtyRef.current = false
    }
    setWorkspaceState(next)
  })
  const [toast, setToast] = useState(null)
  const [lightbox, setLightbox] = useState(null)
  const [composition, setComposition] = useState(null)
  const [composeLoading, setComposeLoading] = useState(false)
  const [composeError, setComposeError] = useState('')
  const [job, setJob] = useState(null)
  const [templates, setTemplates] = useState([])
  const [templateDraft, setTemplateDraft] = useState(null)
  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState('')
  const [activeShotId, setActiveShotId] = useState('')
  const [reviewState, setReviewState] = useState(null)
  const [reviewBatchState, setReviewBatchState] = useState(null)
  const [refAnalyzeState, setRefAnalyzeState] = useState(null)
  const [refBatchState, setRefBatchState] = useState(null)
  const [draftChange, setDraftChange] = useState(null)
  const [draftDiffOpen, setDraftDiffOpen] = useState(false)
  const [retryPresetRequest, setRetryPresetRequest] = useState(null)
  const [continueEditRequest, setContinueEditRequest] = useState(null)
  const [returnContext, setReturnContext] = useState(null)
  const [historyFilter, setHistoryFilter] = useState('all')
  const [resultFocus, setResultFocus] = useState({ id: '', nonce: 0 })
  const [draftUndoBusy, setDraftUndoBusy] = useState(false)
  const [showPreferences, setShowPreferences] = useState(false)
  const [showMaintenance, setShowMaintenance] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showBudget, setShowBudget] = useState(false)
  const [showUsage, setShowUsage] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [historyReturn, setHistoryReturn] = useState(null)
  const [createPane, setCreatePane] = useState('')
  const [budgetInfo, setBudgetInfo] = useState(null)
  useEffect(function () {
    function onKey(ev) {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || '').toLowerCase() === 'k') {
        ev.preventDefault()
        setShowSearch(true)
        return
      }
      if (ev.key === '?' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const target = ev.target
        const tag = target && target.tagName ? String(target.tagName).toLowerCase() : ''
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return
        ev.preventDefault()
        setShowShortcuts(function (v) { return !v })
      }
    }
    document.addEventListener('keydown', onKey)
    return function () { document.removeEventListener('keydown', onKey) }
  }, [])
  const contextDraftRevRef = useRef(0)
  const pendingSyncRef = useRef(null)
  const pendingRoleIdsRef = useRef(null)
  const [assetSaveTarget, setAssetSaveTarget] = useState(null)
  const [roleRefTarget, setRoleRefTarget] = useState(null)
  const [roleOverrides, setRoleOverrides] = useState({})
  const [specialRefPending, setSpecialRefPending] = useState(null)
  const stableSetRoleOverrides = useStableCallback(function (next) { setRoleOverrides(next && typeof next === 'object' ? next : {}) })
  const baselineBusyRef = useRef(false)
  const [compareA, setCompareA] = useState(null)
  const [compareB, setCompareB] = useState(null)
  const [promptViewRecord, setPromptViewRecord] = useState(null)
  const [showTasks, setShowTasks] = useState(false)
  const [taskFocusId, setTaskFocusId] = useState('')
  const [taskJobs, setTaskJobs] = useState([])
  const [taskJobsBusy, setTaskJobsBusy] = useState(false)
  const [taskCancelBusy, setTaskCancelBusy] = useState('')
  const knownTaskStatusRef = useRef(new Map())
  const taskJobsSigRef = useRef('')
  const initRef = useRef(false)
  const toastTimer = useRef(null)
  const lightboxRef = useRef(null)
  useDialogA11y(!!lightbox, function () { setLightbox(null) }, lightboxRef)
  useEffect(function () {
    if (!lightbox) return undefined
    const items = Array.isArray(lightbox.items) ? lightbox.items : []
    if (items.length < 2) return undefined
    function onKey(ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return
      ev.preventDefault()
      const delta = ev.key === 'ArrowRight' ? 1 : -1
      setLightbox(function (prev) {
        if (!prev || !Array.isArray(prev.items) || prev.items.length < 2) return prev
        const count = prev.items.length
        const cur = Math.max(0, Math.min(count - 1, Number(prev.index) || 0))
        const nextIdx = (cur + delta + count) % count
        const item = prev.items[nextIdx] || {}
        return Object.assign({}, prev, {
          index: nextIdx,
          path: item.path || '',
          caption: item.caption || '',
          ref: Object.prototype.hasOwnProperty.call(item, 'ref') ? (item.ref || null) : prev.ref,
        })
      })
    }
    window.addEventListener('keydown', onKey)
    return function () { window.removeEventListener('keydown', onKey) }
  }, [lightbox])

  const showToast = useCallback(function (message, kind, action) {
    setToast({ message: String(message || ''), kind: kind || 'info', action: action && typeof action.onClick === 'function' ? action : null })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(function () { setToast(null) }, action && typeof action.onClick === 'function' ? 6000 : 3200)
  }, [])

  useEffect(function () {
    return function () { clearTimeout(toastTimer.current) }
  }, [])

  const {
    history, setHistory, historyView, setHistoryView, historyTotal, historyMore,
    historyQuery, setHistoryQuery, historyFavOnly, setHistoryFavOnly, historyLoading, historyLoadingMore,
    historyFilterRef,
    refreshHistory, refreshRecentHistory, loadMoreHistory,
  } = useWorkbenchHistory(showToast, workspace)
  useEffect(function () {
    if (showHistory && !historyReturn) refreshHistory()
  }, [showHistory, historyReturn, refreshHistory])
  const {
    library, libLoading, libLoadingMore, shelfCat, setShelfCat, shelfSearch, setShelfSearch,
    refreshLibrary, loadMoreLibrary,
  } = useWorkbenchLibrary(showToast)

  const modes = useMemo(function () {
    if (state && state.options && Array.isArray(state.options.modes) && state.options.modes.length) return state.options.modes
    return fallbackModes()
  }, [state])
  const effectiveMode = mode === 'edit' && editKind === 'style' ? 'style' : mode
  const modeDef = useMemo(function () { return findModeDef(modes, effectiveMode) }, [modes, effectiveMode])
  const requirement = requirementEdits[effectiveMode] !== undefined
    ? requirementEdits[effectiveMode]
    : (modeDef.requirement || '')
  const activeRefs = useMemo(function () { return activeRefsOf(slots, modeDef) }, [slots, modeDef])
  const activeRefsPayload = useMemo(function () { return activeRefs.map(refPayload) }, [activeRefs])
  const activeRefsSig = useMemo(function () { return JSON.stringify(activeRefsPayload) }, [activeRefsPayload])
  const shotRefsSyncRef = useRef({ shotId: '', sig: '' })

  // 镜头载入工作台后，槽位参考图变化时自动写回镜头，供项目批量生成复用。
  useEffect(function () {
    if (!activeShotId || !projectId || workspace !== 'create') {
      shotRefsSyncRef.current = { shotId: '', sig: '' }
      return
    }
    const state = shotRefsSyncRef.current
    if (state.shotId !== activeShotId) {
      shotRefsSyncRef.current = { shotId: activeShotId, sig: activeRefsSig }
      return
    }
    if (state.sig === activeRefsSig) return
    const timer = setTimeout(function () {
      shotRefsSyncRef.current = { shotId: activeShotId, sig: activeRefsSig }
      apiPut('/projects/' + encodeURIComponent(projectId) + '/shots/' + encodeURIComponent(activeShotId), { refs: activeRefsPayload })
        .then(function (r) {
          if (r && r.project) {
            setProjects(function (prev) { return prev.map(function (p) { return p.id === r.project.id ? r.project : p }) })
          }
        })
        .catch(function () { /* 镜头已删除或网络异常时忽略自动同步 */ })
    }, 500)
    return function () { clearTimeout(timer) }
  }, [activeShotId, projectId, workspace, activeRefsSig])
  const refCount = activeRefs.length
  const config = state && state.config
  const presets = (config && Array.isArray(config.presets)) ? config.presets : []
  const activePresetId = (state && state.presetId) || (config && config.activePresetId) || (presets[0] && presets[0].id) || ''
  const selectedPreset = presets.find(function (p) { return p.id === modelPresetId }) || presets.find(function (p) { return p.id === activePresetId }) || presets[0] || null
  const effectivePresetId = selectedPreset ? selectedPreset.id : ''
  const refreshBudget = useCallback(function () {
    const params = []
    if (activeSessionId) params.push('sessionId=' + encodeURIComponent(activeSessionId))
    if (projectId) params.push('projectId=' + encodeURIComponent(projectId))
    if (effectivePresetId) params.push('presetId=' + encodeURIComponent(effectivePresetId))
    return apiGet('/budget' + (params.length ? '?' + params.join('&') : '')).then(function (r) {
      setBudgetInfo(r || null)
      return r
    }).catch(function () { return null })
  }, [activeSessionId, projectId, effectivePresetId])
  useEffect(function () { refreshBudget() }, [refreshBudget])
  const providerId = (selectedPreset && selectedPreset.providerId) || (state && state.providerId) || 'ark-seedream'
  const providerCfg = selectedPreset || {}
  const defaults = (config && config.defaults) || {}
  const providerInfo = useMemo(function () {
    return (state && state.providers && state.providers.find(function (p) { return p.id === providerId })) || {}
  }, [state, providerId])
  const providerCap = useMemo(function () {
    return effectiveCapabilities((providerInfo && providerInfo.capabilities) || {}, selectedPreset && selectedPreset.capabilities)
  }, [providerInfo, selectedPreset])
  const rawOptions = useMemo(function () { return (state && state.options) || {} }, [state])
  const options = useMemo(function () {
    const merged = Object.assign({}, rawOptions, {
      resolutions: Array.isArray(providerCap.resolutions) && providerCap.resolutions.length ? providerCap.resolutions : rawOptions.resolutions,
      aspects: Array.isArray(providerCap.aspects) && providerCap.aspects.length ? providerCap.aspects : rawOptions.aspects,
      outputFormats: Array.isArray(providerCap.outputFormats) && providerCap.outputFormats.length ? providerCap.outputFormats : rawOptions.outputFormats,
      backgrounds: Array.isArray(providerCap.backgrounds) && providerCap.backgrounds.length ? providerCap.backgrounds : rawOptions.backgrounds,
      supportsTransparent: providerCap.supportsTransparent !== undefined ? providerCap.supportsTransparent !== false : rawOptions.supportsTransparent,
      maxRefs: Number(providerCap.maxRefs) || rawOptions.maxRefs,
      maxImagesPerRequest: Number(providerCap.maxImagesPerRequest) || rawOptions.maxImagesPerRequest,
      assistantDock: {
        target: assistantTarget,
        openNonce: assistantOpenNonce,
        reveal: assistantReveal,
        onOpen: requestOpenAssistant,
      },
    })
    merged.promptCapabilities = Object.assign({}, providerCap, {
      supportsTransparent: merged.supportsTransparent,
      maxImagesPerRequest: merged.maxImagesPerRequest || providerCap.maxImagesPerRequest,
    })
    return merged
  }, [rawOptions, providerCap, assistantTarget, assistantOpenNonce, assistantReveal, requestOpenAssistant])
  const selectedProject = useMemo(function () { return (projects || []).find(function (p) { return p.id === projectId }) || null }, [projects, projectId])
  const maxRefs = Math.max(1, Math.round(Number(options.maxRefs || providerCap.maxRefs) || MAX_REFS))
  const providerLabel = (selectedPreset && selectedPreset.name) || providerInfo.label || '当前 Provider'
  const aspects = Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS
  const aspectLabels = options.aspectLabels || ASPECT_LABELS
  const resolutions = Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS
  const hasKey = !!providerCfg.hasKey

  useEffect(function () {
    if (aspects.indexOf(aspect) < 0 && aspects.length) setAspect(aspects[0])
    if (resolutions.indexOf(resolution) < 0 && resolutions.length) setResolution(resolutions[0])
    if (options.supportsTransparent === false && transparent) setTransparent(false)
  }, [aspects, resolutions, aspect, resolution, options.supportsTransparent, transparent])

  const refreshJobs = useCallback(function (compact) {
    const url = '/jobs?limit=40' + (compact === false ? '' : '&compact=1')
    return apiGet(url).then(function (r) {
      const jobs = (r && Array.isArray(r.jobs)) ? r.jobs : []
      const sig = JSON.stringify(jobs)
      if (sig !== taskJobsSigRef.current) {
        taskJobsSigRef.current = sig
        setTaskJobs(jobs)
      }
      return jobs
    }).catch(function () { return [] })
  }, [])

  // 后台任务轮询：有运行中任务时 4 秒一刷，空闲时退到 10 秒；数据没变时不触发重渲染。
  useEffect(function () {
    if (showTasks) return undefined
    let alive = true
    let timer = null
    function schedule(delay) {
      if (!alive) return
      timer = setTimeout(run, delay)
    }
    function run() {
      timer = null
      if (!alive) return
      if (!pageVisible()) { schedule(4000); return }
      refreshJobs(true).then(function (jobs) {
        if (!alive) return
        const running = jobs.some(function (j) { return j && (j.status === 'running' || j.status === 'submitting') })
        schedule(running ? 4000 : 10000)
      })
    }
    run()
    return function () { alive = false; clearTimeout(timer) }
  }, [refreshJobs, showTasks])

  useEffect(function () {
    if (!showTasks) return undefined
    setTaskJobsBusy(true)
    refreshJobs(false).finally(function () { setTaskJobsBusy(false) })
    const timer = setInterval(function () { if (pageVisible()) refreshJobs(false) }, 1500)
    return function () { clearInterval(timer) }
  }, [showTasks, refreshJobs])

  // 切走会话后原任务仍在后台运行；完成后给出可定位任务中心的通知。
  useEffect(function () {
    const previous = knownTaskStatusRef.current
    const next = new Map()
    for (const job of taskJobs) {
      if (!job || !job.id) continue
      next.set(job.id, { status: job.status || '', sessionId: job.sessionId || '' })
      const before = previous.get(job.id)
      const wasRunning = !!before && (before.status === 'running' || before.status === 'submitting')
      const finished = job.status && job.status !== 'running' && job.status !== 'submitting'
      const otherSession = !!job.sessionId && job.sessionId !== activeSessionId
      if (!wasRunning || !finished || !otherSession) continue
      const info = taskStatusInfo(job)
      const kindLabel = JOB_KIND_LABELS[job.kind] || job.kind || '后台任务'
      const kind = info.key === 'failed' ? 'error' : (info.key === 'done' || info.key === 'partial') ? 'success' : 'info'
      showToast(kindLabel + info.label + '（其他会话）', kind, {
        label: '查看任务',
        onClick: function () {
          setTaskFocusId(job.id)
          setShowTasks(true)
        },
      })
    }
    knownTaskStatusRef.current = next
  }, [taskJobs, activeSessionId, showToast])

  const refreshProjects = useCallback(function () {
    return apiGet('/projects').then(function (r) {
      const items = (r && Array.isArray(r.items)) ? r.items : []
      setProjects(items)
      return items
    }).catch(function () { return [] })
  }, [])

  const refreshRoles = useCallback(function () {
    return apiGet('/roles?summary=1&limit=200').then(function (r) {
      const items = (r && r.roles) || []
      setRoles(items)
      setRolesTotal(Number(r && r.total) || items.length)
      return items
    }).catch(function (e) {
      showToast('读取角色库失败：' + String(e.message || e), 'error')
      return []
    })
  }, [showToast])

  const applyRoleMutation = useCallback(function (payload) {
    if (!payload) return
    if (payload.deletedId) {
      setRoles(function (prev) { return prev.filter(function (r) { return r.id !== payload.deletedId }) })
      setRolesTotal(function (n) { return Math.max(0, n - 1) })
      return
    }
    if (!payload.role) return
    const summary = roleSummaryOf(payload.role)
    if (!summary) return
    if (payload.created) setRolesTotal(function (n) { return n + 1 })
    setRoles(function (prev) {
      const index = prev.findIndex(function (r) { return r.id === summary.id })
      if (index < 0) return [summary].concat(prev)
      const next = prev.slice()
      next[index] = Object.assign({}, prev[index], summary)
      return next
    })
    refreshRecentHistory()
  }, [refreshRecentHistory])

  const startupRequest = useRef(null)
  const loadAll = useCallback(function () {
    startupRequest.current?.abort()
    const controller = new AbortController()
    startupRequest.current = controller
    const { signal } = controller
    setLoading(true)
    setError('')
    const filter = historyFilterRef.current
    return Promise.all([
      apiGet('/state'),
      apiGet('/roles?summary=1&limit=200', { signal }),
      apiGet('/templates', { signal }),
      apiGet('/projects', { signal }),
      refreshLibrary(),
      refreshHistory(),
      filter.query || filter.favorite ? refreshRecentHistory() : null,
    ])
      .then(function ([st, rolePage, templatesPage, projectsPage]) {
        if (signal.aborted) return
        setState(st)
        setDataWarnings(dataWarningsOf(st))
        setTemplates(templatesPage?.items || [])
        setProjects(projectsPage?.items || [])
        const roleItems = rolePage.roles || []
        setRoles(roleItems)
        setRolesTotal(Number(rolePage.total) || roleItems.length)
        if (!initRef.current) {
          initRef.current = true
          const d = (st.config && st.config.defaults) || {}
          if (d.aspect) setAspect(d.aspect)
          if (d.resolution) setResolution(d.resolution)
        }
      })
      .catch(function (e) {
        if (!signal.aborted && !isAbortError(e)) setError(String(e.message || e))
      })
      .finally(function () {
        if (!signal.aborted) setLoading(false)
      })
  }, [refreshHistory, refreshRecentHistory, refreshLibrary])

  useEffect(function () {
    loadAll()
    return () => startupRequest.current?.abort()
  }, [loadAll])

  // 仅切换会话时清理待确认操作，刷新模型配置时保留当前选择。
  useEffect(function () {
    setRoleOverrides({})
    setContinueEditRequest(null)
    setReturnContext(null)
    setHistoryReturn(null)
    setShowHistory(false)
    setResultFocus({ id: '', nonce: 0 })
    setSlotUndo(null)
    setSpecialRefPending(null)
    setRetryPresetRequest(null)
    setCompareA(null)
    setCompareB(null)
    genConfirm.cancel()
  }, [activeSessionId])

  // 恢复当前会话的工作台上下文；切会话时先完整重置草稿，避免旧会话的槽位 / 提示词串到新会话。
  // 在恢复完成前不把默认空表单写回 Host，避免覆盖。
  useEffect(function () {
    let alive = true
    const stalePending = pendingSyncRef.current
    if (stalePending && stalePending.sessionId && stalePending.sessionId !== activeSessionId) {
      pendingSyncRef.current = null
      syncWorkbenchContext(stalePending.payload, stalePending.sessionId)
    }
    setContextReady(false)
    contextDraftRevRef.current = 0
    setDraftChange(null)
    setDraftDiffOpen(false)
    const apply = function (ctx) {
      const hasCtx = !!(ctx && typeof ctx === 'object' && ctx.updatedAt)
      const stDefaults = (state && state.config && state.config.defaults) || {}
      const stOptions = (state && state.options) || {}
      const stPrefs = (state && state.preferences) || {}
      const availableAspects = Array.isArray(stOptions.aspects) && stOptions.aspects.length ? stOptions.aspects : ASPECTS
      const availableResolutions = Array.isArray(stOptions.resolutions) && stOptions.resolutions.length ? stOptions.resolutions : RESOLUTIONS
      const rawMode = hasCtx && typeof ctx.mode === 'string' ? ctx.mode : ''
      const legacySheet = rawMode === 'sheet'
      const nextMode = legacySheet ? 'free' : (hasCtx && isSelectableMode(rawMode) ? rawMode : 'free')
      const def = findModeDef(modes, nextMode)
      const nextPrompt = hasCtx && typeof ctx.prompt === 'string' ? ctx.prompt : (def.prompt || '')
      const nextStyle = hasCtx && typeof ctx.style === 'string' ? ctx.style : (stPrefs.defaultStyle || '')
      const nextAspect = hasCtx && availableAspects.indexOf(ctx.aspect) >= 0
        ? ctx.aspect
        : (availableAspects.indexOf(stDefaults.aspect) >= 0 ? stDefaults.aspect : (availableAspects[0] || '3:4'))
      const nextResolution = hasCtx && availableResolutions.indexOf(ctx.resolution) >= 0
        ? ctx.resolution
        : (availableResolutions.indexOf(stDefaults.resolution) >= 0 ? stDefaults.resolution : (availableResolutions[0] || '1K'))
      const nextCount = hasCtx && Number(ctx.count) > 0 ? Math.max(1, Math.min(4, Number(ctx.count))) : 1
      const nextTransparent = hasCtx ? ctx.transparent === true : false
      const nextProjectId = hasCtx && typeof ctx.projectId === 'string' ? ctx.projectId : ''
      const nextRequirement = hasCtx && typeof ctx.requirement === 'string' && ctx.requirement
        ? ctx.requirement
        : (legacySheet ? (FALLBACK_MODES.sheet.requirement || '') : '')
      const nextRoleIds = hasCtx && Array.isArray(ctx.selectedRoleIds) ? ctx.selectedRoleIds.slice() : []
      const presetList = (state && state.config && Array.isArray(state.config.presets)) ? state.config.presets : []
      const nextPresetId = hasCtx && typeof ctx.presetId === 'string' && presetList.some(function (p) { return p && p.id === ctx.presetId }) ? ctx.presetId : ''
      const empty = emptySlots()
      const nextSlots = hasCtx && Array.isArray(ctx.refs) && ctx.refs.length
        ? slotsFromContextRefs(ctx.refs, { roles: roles, currentSlots: empty, modeDef: def, maxRefs: MAX_REFS })
        : empty
      slotsRef.current = nextSlots
      setSlots(nextSlots)
      setDrafts({})
      const savedStyles = activeSessionId ? readStyleDrafts(activeSessionId) : {}
      const nextStyleDrafts = activeSessionId ? Object.assign({}, savedStyles, { [nextMode]: nextStyle || '' }) : {}
      setStyleDrafts(nextStyleDrafts)
      if (activeSessionId) writeStyleDrafts(activeSessionId, nextStyleDrafts)
      setRequirementEdits(nextRequirement ? { [nextMode]: nextRequirement } : {})
      setEditKind('edit')
      setMode(nextMode)
      const targetDef = findModeDef(modes, nextMode)
      const targetSlots = targetDef.slots || []
      const targetRequired = targetDef.required || []
      const targetMissing = targetRequired.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
      setTargetSlot(targetMissing || (targetDef.requiredAny || [])[0] || targetSlots[0] || 'extra')
      setPrompt(nextPrompt)
      setStyle(nextStyle)
      setAspect(nextAspect)
      setResolution(nextResolution)
      setCount(nextCount)
      setTransparent(nextTransparent)
      setProjectId(nextProjectId)
      setModelPresetId(nextPresetId)
      setActiveShotId('')
      pendingRoleIdsRef.current = nextRoleIds.length ? nextRoleIds : null
      contextDraftRevRef.current = hasCtx ? Number(ctx.draftRevision) || 0 : 0
      if (legacySheet) {
        showToast('旧版「设定图 / 三视图」模式已下线，已切换为自由创作并保留原提示词；角色三视图请到角色库生成转面板', 'info')
      }
    }
    if (!activeSessionId) {
      apply(null)
      setContextReady(true)
      return function () { alive = false }
    }
    const cached = sessionContextStore.get(activeSessionId)
    if (cached) apply(cached)
    else apply(null)
    if (!state) return function () { alive = false }
    apiGet('/context?session=' + encodeURIComponent(activeSessionId)).then(function (r) {
      if (!alive) return
      const ctx = r && r.context
      if (ctx && ctx.updatedAt) {
        const local = sessionContextStore.get(activeSessionId)
        const localAt = local && Number(local._localAt) || 0
        const hostAt = Date.parse(ctx.updatedAt) || 0
        if (localAt && hostAt < localAt) {
          syncWorkbenchContext(local, activeSessionId)
        } else {
          sessionContextStore.set(activeSessionId, ctx)
          apply(ctx)
        }
      }
      setContextReady(true)
    }).catch(function () {
      if (alive) setContextReady(true)
    })
    return function () { alive = false }
  }, [activeSessionId, state, modes, showToast])

  const updateStyleDrafts = useCallback(function (updater) {
    setStyleDrafts(function (prev) {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (!next || next === prev) return prev
      if (activeSessionId) writeStyleDrafts(activeSessionId, next)
      return next
    })
  }, [activeSessionId])

  useEffect(function () {
    if (!activeSessionId || !contextReady) return
    updateStyleDrafts(function (prev) {
      if ((prev[effectiveMode] || '') === (style || '')) return prev
      return Object.assign({}, prev, { [effectiveMode]: style || '' })
    })
  }, [style, effectiveMode, activeSessionId, contextReady, updateStyleDrafts])

  // Agent 通过 workbench_draft_update 修改草稿后，前端轮询当前会话上下文并实时应用。
  // 只在创作工作区轮询：切到项目 / 素材 / 角色时不发请求，切回创作时立即补一次并恢复轮询。
  useEffect(function () {
    if (!activeSessionId || !contextReady || workspace !== 'create') return undefined
    let alive = true
    async function poll() {
      if (!pageVisible()) return
      try {
        const r = await apiGet('/context?session=' + encodeURIComponent(activeSessionId))
        if (!alive) return
        const ctx = r && r.context
        if (!ctx || !ctx.updatedAt) return
        const rev = Number(ctx.draftRevision) || 0
        if (rev > (Number(contextDraftRevRef.current) || 0)) {
          if (Array.isArray(ctx.selectedRoleIds) && ctx.selectedRoleIds.length && (!roles || !roles.length)) return
          contextDraftRevRef.current = rev
          applyAgentDraft(ctx)
          const stored = sessionContextStore.get(activeSessionId) || {}
          sessionContextStore.set(activeSessionId, Object.assign({}, stored, ctx))
        }
      } catch (e) { /* 上下文轮询失败不影响编辑 */ }
    }
    poll()
    const timer = setInterval(poll, 1500)
    return function () { alive = false; clearInterval(timer) }
  }, [activeSessionId, contextReady, workspace, roles, effectiveMode, maxRefs, aspects, resolutions, showToast])

  // 当前槽位不属于当前模式时，回退到缺失的必填槽位或第一个槽位
  useEffect(function () {
    const list = (modeDef && modeDef.slots) || []
    const required = (modeDef && modeDef.required) || []
    const requiredAny = (modeDef && modeDef.requiredAny) || []
    if (list.indexOf(targetSlot) >= 0) return
    const missing = required.find(function (s) { return !(slots[s] && slots[s].length) })
    setTargetSlot(missing || requiredAny[0] || list[0] || 'extra')
  }, [modeDef, slots, targetSlot])

  // 组装预览（防抖）：只在创作工作区请求；直接复用对象，避免每次输入都 JSON 序列化再解析。
  const composePayload = useMemo(function () {
    return {
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: activeShotId ? projectId : '',
      shotId: activeShotId,
      aspect: aspect,
      presetId: effectivePresetId,
      roleOverrides,
      refs: activeRefs.map(refPayload),
    }
  }, [effectiveMode, prompt, requirement, style, projectId, activeShotId, aspect, effectivePresetId, activeRefs, roleOverrides])

  useEffect(function () {
    if (workspace !== 'create') return undefined
    let alive = true
    let controller = null
    setComposeError('')
    const timer = setTimeout(function () {
      controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      setComposeLoading(true)
      apiPost('/compose', composePayload, controller ? { signal: controller.signal } : undefined).then(function (r) {
        if (alive) setComposition(r)
      }).catch(function (e) {
        if (!alive || (e && e.name === 'AbortError')) return
        setComposition(null)
        setComposeError(String(e.message || e))
      }).finally(function () { if (alive) setComposeLoading(false) })
    }, 240)
    return function () {
      alive = false
      clearTimeout(timer)
      if (controller) {
        try { controller.abort() } catch (e) { /* ignore */ }
      }
    }
  }, [composePayload, workspace])

  // 角色参考方案按会话 + 创作模式保存；切换模式时恢复或按新模式重算智能选图。
  useEffect(function () {
    rolePlansRef.current = readStoredRolePlans(activeSessionId)
    rolePlanRestoreKeyRef.current = ''
  }, [activeSessionId, contextReady])

  // 刷新 / 重开恢复：若上下文里有 Agent 选定的角色，且本地角色方案还没恢复出角色，则应用一次。
  useEffect(function () {
    if (!contextReady || !roles || !roles.length) return
    const pending = pendingRoleIdsRef.current
    if (!pending) return
    pendingRoleIdsRef.current = null
    const currentSlots = slotsRef.current || slots
    const hasRole = SLOT_ORDER.some(function (s) {
      return (currentSlots[s] || []).some(function (x) { return x && x.type === 'role' })
    })
    if (!hasRole) applySelectedRoleIds(pending)
  }, [contextReady, roles, effectiveMode])

  // 刷新 / 重开 / 切回会话后，自动恢复当前模式下保存的角色参考方案。
  useEffect(function () {
    if (!contextReady || !state) return
    if (!roles || !roles.length) return
    const key = String(activeSessionId || '') + '|' + effectiveMode
    if (rolePlanRestoreKeyRef.current === key) return
    const prevSlots = slotsRef.current || slots
    rolePlanRestoreKeyRef.current = key
    if (slotsHaveRoleRefs(prevSlots)) return
    const saved = rolePlansRef.current && rolePlansRef.current[effectiveMode]
    if (!saved || !saved.length) return
    const next = restoreRolePlan(effectiveMode, { silent: true })
    if (next && slotsHaveRoleRefs(next)) {
      const applied = SLOT_ORDER.reduce(function (n, s) {
        return n + (next[s] || []).filter(function (x) { return x && x.type === 'role' }).length
      }, 0)
      showToast('已恢复上次角色参考方案（' + applied + ' 张）', 'info')
    }
  }, [contextReady, state, roles, effectiveMode, activeSessionId, modes, maxRefs, showToast])

  const buildWorkbenchContextPayload = useStableCallback(function () {
    if (workspace === 'assets') {
      return { workspace: 'assets', baseDraftRevision: Number(contextDraftRevRef.current) || 0 }
    }
    const latest = history && history[0]
    const selectedRoleIds = []
    SLOT_ORDER.forEach(function (s) {
      (slots[s] || []).forEach(function (r) {
        if (r && r.type === 'role' && r.roleId && selectedRoleIds.indexOf(r.roleId) < 0) selectedRoleIds.push(r.roleId)
      })
    })
    return {
      workspace: 'create',
      baseDraftRevision: Number(contextDraftRevRef.current) || 0,
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: activeShotId ? projectId : '',
      aspect: aspect,
      resolution: resolution,
      presetId: effectivePresetId,
      count: count,
      transparent: transparent,
      selectedRoleIds: selectedRoleIds,
      refs: activeRefs.map(function (r) {
        return {
          uid: r.uid || '', type: r.type, role: r.role, label: r.label || r.name || '', description: r.description || '',
          name: r.name || '', category: r.category || '', id: r.id || '', file: r.file || '',
          tmpId: r.tmpId || '', index: Number(r.index) || 0,
          historyId: r.historyId || '', roleId: r.roleId || '', refId: r.refId || '',
          refRole: r.refRole || '', roleName: r.roleName || '', primary: r.primary === true,
          roleMain: typeof r.roleMain === 'boolean' ? r.roleMain : undefined,
          annotation: r.annotation === true,
          annotationSource: r.annotationSource?.type === 'history' ? {
            type: 'history', historyId: r.annotationSource.historyId, index: r.annotationSource.index || 0,
          } : undefined,
        }
      }),
      recentResult: latest ? { id: latest.id, prompt: latest.prompt || '', model: latest.model || '', files: latest.files || [] } : null,
    }
  })

  const syncWorkbenchContextNow = useStableCallback(function () {
    if (!contextReady) return
    if (workspace !== 'create' && workspace !== 'assets') return
    syncWorkbenchContext(buildWorkbenchContextPayload(), activeSessionId)
  })

  // 把当前创作台状态同步给 Host，供 Agent 的 workbench_context 工具读取。
  // 本地缓存立即更新；Host 请求防抖 350ms，切换工作区/卸载前会立即 flush，避免快速点「带入对话」丢改动。
  useEffect(function () {
    if (!contextReady) return undefined
    if (workspace !== 'create' && workspace !== 'assets') {
      const pending = pendingSyncRef.current
      if (pending) {
        pendingSyncRef.current = null
        syncWorkbenchContext(pending.payload, pending.sessionId)
      }
      return undefined
    }
    const payload = buildWorkbenchContextPayload()
    if (activeSessionId) {
      const prev = sessionContextStore.get(activeSessionId) || {}
      sessionContextStore.set(activeSessionId, Object.assign({}, prev, payload, { _localAt: Date.now() }))
    }
    pendingSyncRef.current = { payload: payload, sessionId: activeSessionId }
    const timer = setTimeout(function () {
      pendingSyncRef.current = null
      syncWorkbenchContext(payload, activeSessionId)
    }, 350)
    return function () { clearTimeout(timer) }
  }, [workspace, effectiveMode, prompt, requirement, style, projectId, aspect, resolution, effectivePresetId, count, transparent, slots, activeRefs, history, activeSessionId, contextReady, buildWorkbenchContextPayload])

  useEffect(function () {
    return function () {
      const pending = pendingSyncRef.current
      if (!pending) return
      pendingSyncRef.current = null
      syncWorkbenchContext(pending.payload, pending.sessionId)
    }
  }, [])

  const updateRequirement = useStableCallback(function (value) {
    setRequirementEdits(function (prev) { return Object.assign({}, prev, { [effectiveMode]: value }) })
  })

  const resetRequirement = useStableCallback(function () {
    setRequirementEdits(function (prev) {
      if (!Object.prototype.hasOwnProperty.call(prev, effectiveMode)) return prev
      const next = Object.assign({}, prev)
      delete next[effectiveMode]
      return next
    })
  })

  const requestSpecialRefConfirm = useStableCallback(function (roleId, role, ref, apply) {
    setSpecialRefPending({ roleId: roleId, roleName: (role && role.name) || '', ref: ref, apply: apply })
  })
  const confirmSpecialRef = useStableCallback(function () {
    const current = specialRefPending
    setSpecialRefPending(null)
    if (current && typeof current.apply === 'function') {
      try { current.apply() } catch (e) { /* ignore */ }
    }
  })
  const roleSlots = createWorkbenchRoleSlots({ activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef, maxRefs, mode, modeDef, modes, prompt, requestSpecialRefConfirm, resolutions, rolePlansRef, roles, setAspect, setCount, setDraftChange, setDrafts, setEditKind, setMode, setModelPresetId, setProjectId, setPrompt, setRequirementEdits, setResolution, setSlots, setSlotUndo, setStyle, setStyleDrafts: updateStyleDrafts, setTargetSlot, setTransparent, showToast, slots, slotsRef, style, styleDrafts, targetSlot })
  const { restoreRolePlan, saveRolePlanForMode, commitRoleSlots, applySelectedRoleIds, applyAgentDraft, applyAssetEntry, applyShotRefs, prepareRoleSlotsForMode, switchMode, switchEditKind, addRef, removeRef, roleRefsForSlots, roleSlotOf, roleAssociated, countRefsInSlots, toggleRoleRef, applyRoleSelection, setPrimaryRole, removeRole, selectRoleForMode } = roleSlots

  function reorderSlotRef(slot, uid, direction) {
    const prev = slotsRef.current || slots
    const list = Array.isArray(prev[slot]) ? prev[slot].slice() : []
    const index = list.findIndex(function (item) { return item && item.uid === uid })
    const target = index + (Number(direction) < 0 ? -1 : 1)
    if (index < 0 || target < 0 || target >= list.length) return
    const moved = list[index]
    list[index] = list[target]
    list[target] = moved
    const next = Object.assign({}, prev, { [slot]: list })
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(effectiveMode, next)
  }

  function undoSlotReplace() {
    if (!slotUndo) return
    const prev = slotsRef.current || slots
    const current = (prev.base || [])[0]
    if (!current || current.uid !== slotUndo.afterUid) {
      setSlotUndo(null)
      showToast('原图槽位已被再次修改，无法撤销之前的替换', 'info')
      return
    }
    const next = Object.assign({}, prev, { base: Array.isArray(slotUndo.before) ? slotUndo.before.slice() : [] })
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(effectiveMode, next)
    setSlotUndo(null)
    showToast('已撤销原图替换（期间修改的描述和其他槽位保持不变）', 'success')
  }

  async function undoAgentDraft() {
    if (!activeSessionId || draftUndoBusy) return
    setDraftUndoBusy(true)
    try {
      const r = await apiPost('/context/undo', { sessionId: activeSessionId })
      const ctx = r && r.context
      if (!ctx) throw new Error('接口没有返回草稿上下文')
      contextDraftRevRef.current = Number(ctx.draftRevision) || 0
      sessionContextStore.set(activeSessionId, Object.assign({}, sessionContextStore.get(activeSessionId) || {}, ctx))
      applyAgentDraft(ctx, { silent: true })
      setDraftChange(ctx.draftChange || null)
      showToast('已撤销上一次 Agent 草稿修改', 'success')
    } catch (e) {
      showToast('撤销失败：' + String((e && e.message) || e), 'error')
    } finally { setDraftUndoBusy(false) }
  }

  const createActions = createWorkbenchCreateActions({ activeRefs, activeSessionId, addRef, aspect, composition, count, defaults, effectiveMode, flushContext: syncWorkbenchContextNow, genConfirm, job, maxRefs, modeDef, modeLabel: modeDef.label || effectiveMode, openConversation, projectId: activeShotId ? projectId : '', presetId: effectivePresetId, roleOverrides, shotId: activeShotId, prompt, requirement, resolution, setJob, setTargetSlot, setUploading, setWorkspace, showToast, slots, style, targetSlot, transparent })
  const { pickHistoryEntry, markLibraryUsed, pickEntry, useLibraryEntry, pickGallery, startFillChat, fillCurrentToChat, fillRecordToChat, dropRefToSlot, uploadFiles, generate, cancel } = createActions

  function useLibraryEntryInCreate(entry) {
    if (!entry) return
    const target = assetUseTargetOf(entry.category)
    if (!target || typeof applyAssetEntry !== 'function') {
      useLibraryEntry(entry)
      return
    }
    const ref = {
      uid: 'library:' + entry.category + ':' + entry.id,
      type: 'library',
      category: entry.category,
      id: entry.id,
      file: entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '',
      name: entry.name,
      label: entry.name,
      description: entry.description || '',
      path: libraryPath(entry),
    }
    const safeSlot = applyAssetEntry(target.mode, target.slot, ref)
    markLibraryUsed(entry.category, entry.id)
    setWorkspace('create')
    const modeLabel = (FALLBACK_MODES[target.mode] && FALLBACK_MODES[target.mode].label) || target.mode
    showToast('已切换到「' + modeLabel + '」并加入「' + slotLabel(safeSlot) + '」槽位', 'success')
  }

  // 恢复上次未完成的任务（刷新页面 / 关闭面板后重新打开）
  useEffect(function () {
    const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId))
    if (saved && saved.jobId) {
      const restored = { id: saved.jobId, status: 'running', stage: '恢复进度…', items: [], count: saved.count || 1 }
      setJob(restored)
      taskStore.set('create', { id: saved.jobId, status: 'running', stage: '恢复进度…', count: saved.count || 1, sessionId: activeSessionId })
    } else {
      setJob(null)
    }
    const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId))
    if (savedRole && savedRole.jobId) {
      taskStore.set('role', {
        id: savedRole.jobId, kind: savedRole.kind, roleId: savedRole.roleId || '',
        status: 'running', stage: '角色任务进行中…',
      })
    } else {
      taskStore.set('role', null)
    }
  }, [activeSessionId])

  // 轮询任务：404/连续失败停止并收敛，卸载或切走时静默停止。
  useEffect(function () {
    if (!job || !job.id || job.status !== 'running') return
    let alive = true
    let timer = null
    let failures = 0
    let pollSig = ''
    async function tick() {
      let j
      try {
        j = await apiGet('/job?id=' + encodeURIComponent(job.id))
        failures = 0
      } catch (e) {
        if (!alive || isAbortError(e)) return false
        failures++
        if (e && e.status === 404) {
          writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null)
          taskStore.set('create', null)
          setJob(null)
          refreshHistory()
          const f = historyFilterRef.current || {}
          if (f.query || f.favorite) refreshRecentHistory()
          showToast('任务不存在（可能已过期）', 'error')
          return false
        }
        if (failures >= 5) {
          taskStore.set('create', null)
          setJob(function (prev) { return prev ? Object.assign({}, prev, { stage: '查询任务状态失败，请稍后刷新' }) : prev })
          showToast('查询任务失败：' + String(e.message || e), 'error')
          return false
        }
        return true
      }
      if (!alive) return false
      // 任务状态没有可见变化时跳过重渲染，保持轮询节律即可。
      const jobSig = [
        j.status || '', j.stage || '', j.count || 0, j.completed || 0, j.failed || 0, j.cancelled || 0,
        Array.isArray(j.items) ? j.items.map(function (it) {
          return it ? [it.status || '', it.index, it.filePath || '', it.error ? 1 : 0].join(':') : ''
        }).join(',') : '',
      ].join('|')
      if (jobSig === pollSig) return true
      pollSig = jobSig
      setJob(j)
      const nextSnapshot = { id: j.id, status: j.status, stage: j.stage || '', count: j.count, sessionId: j.sessionId || activeSessionId }
      const prevSnapshot = taskStore.state && taskStore.state.create
      if (!prevSnapshot || prevSnapshot.id !== nextSnapshot.id || prevSnapshot.status !== nextSnapshot.status
        || prevSnapshot.stage !== nextSnapshot.stage || prevSnapshot.count !== nextSnapshot.count
        || prevSnapshot.sessionId !== nextSnapshot.sessionId) {
        taskStore.set('create', nextSnapshot)
      }
        if (j.status !== 'running') {
        writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null)
        taskStore.set('create', null)
        refreshHistory()
        refreshBudget()
        const f = historyFilterRef.current || {}
        if (f.query || f.favorite) refreshRecentHistory()
        if (j.status === 'done') {
          const targetProjectId = String(j.projectId || projectId || '')
          const targetShotId = String(j.shotId || activeShotId || '')
          const historyIds = Array.isArray(j.items)
            ? j.items.map(function (it) { return it && it.historyId ? String(it.historyId) : '' }).filter(Boolean)
            : []
          const hid = historyIds[0] || ''
          if (hid && targetShotId && targetProjectId) {
            apiPut('/projects/' + encodeURIComponent(targetProjectId) + '/shots/' + encodeURIComponent(targetShotId), {
              historyId: hid,
              candidateHistoryIds: historyIds,
              status: 'done',
            })
              .then(function (r) {
                if (r && r.project) {
                  setProjects(function (prev) { return prev.map(function (p) { return p.id === r.project.id ? r.project : p }) })
                  showToast('生成结果已回填到分镜镜头', 'success')
                }
              }).catch(function () { /* 回填失败不影响生成结果 */ })
          }
          if (targetShotId && targetShotId === activeShotId) {
            setActiveShotId('')
            setProjectId('')
          }
        }
        if (j.status === 'done') {
          const failedCount = Number(j.failed) || 0
          const cancelledCount = Number(j.cancelled) || 0
          if (failedCount > 0) showToast('生成完成，' + failedCount + ' 张失败：' + (j.error || ''), 'info')
          else if (cancelledCount > 0) showToast('生成完成，' + cancelledCount + ' 张已取消', 'info')
          else showToast('生成完成', 'success')
        } else if (j.status === 'cancelled') showToast('任务已取消', 'info')
        else showToast(j.error || '生成失败', 'error')
        return false
      }
      return true
    }
    async function loop() {
      if (!alive) return
      const cont = await tick()
      if (!alive || !cont) return
      const delay = failures > 0 ? Math.min(5000, 700 * Math.pow(2, failures - 1)) : 700
      timer = setTimeout(loop, delay)
    }
    loop()
    return function () { alive = false; clearTimeout(timer) }
  }, [job && job.id, job && job.status, refreshHistory, refreshRecentHistory, showToast, activeSessionId, activeShotId, projectId])

  const historyActions = createWorkbenchHistoryActions({ activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef, genConfirm, historyFavOnly, job, mode, modes, onMissingPreset: setRetryPresetRequest, options, presets, prompt, refreshHistory, resolutions, setAspect, setDrafts, setEditKind, setHistory, setHistoryView, setJob, setMode, setModelPresetId, setPrompt, setRequirementEdits, setResolution, setActiveShotId, setSlots, setStyle, setStyleDrafts: updateStyleDrafts, setTargetSlot, setTransparent, setWorkspace, showToast, style, styleDrafts })
  const { reuseRecord, toggleHistoryFavorite, deleteHistoryRecord, reuseParams, retryHistoryRecord, regenerateHistoryRecord, retryDownloadRecord } = historyActions
  const reviewActions = createWorkbenchReview({ effectiveMode, projectId, prompt, refAnalyzeState, refreshHistory, refreshLibrary, setHistory, setHistoryView, setPrompt, setRefAnalyzeState, setRefBatchState, setReviewBatchState, setReviewState, setActiveShotId, setStyle, setTargetSlot, setWorkspace, showToast, switchMode })
  const { patchHistoryRecord, runImageReview, openImageReview, runBatchReview, applyReviewPrompt, sourceOfRef, runReferenceAnalyze, runBatchReferenceAnalyze, applyRefAnalysisPrompt, applyRefAnalysisSettings, saveRefAnalysisAsset } = reviewActions

  const projectActions = createWorkbenchProjects({ activeShotId, applySelectedRoleIds, applyShotRefs, aspects, editKind, effectiveMode, projectId, resolutions, setActiveShotId, setAspect, setProjectId, setProjects, setPrompt, setRequirementEdits, setResolution, setStyle, setWorkspace, showToast, switchMode })
  const { selectProject, handleProjectsChanged, handleProjectDeleted, applyProjectShot } = projectActions

  const miscActions = createWorkbenchMiscActions({ applyRoleMutation, baselineBusyRef, compareA, countRefsInSlots, drafts, effectiveMode, findModeDef, loadAll, maxRefs, mode, modes, prompt, refreshLibrary, roleAssociated, roleRefsForSlots, saveRolePlanForMode, setCompareA, setCompareB, setDrafts, setEditKind, setMode, setPrompt, setRoleRefTarget, setSlots, setState, setStyle, setStyleDrafts: updateStyleDrafts, setTargetSlot, setWorkspace, showToast, slots, slotsRef, style, styleDrafts })
  const { onSavedConfig, onStorageSaved, useRoleInCreate, downloadHistoryRecord, compareHistoryRecord, closeCompare, handleAssetSaved, handleRoleRefSaved, adoptHistoryBaseline, setHistoryAsBaseline } = miscActions

  const templateActions = createWorkbenchTemplates({ aspect, aspects, effectiveMode, prompt, resolution, resolutions, setAspect, setDrafts, setEditKind, setMode, setPrompt, setResolution, setStyle, setTemplateDraft, setTemplates, setWorkspace, showToast, style })
  const { applyTemplate, openSaveTemplate, saveTemplateDraft, toggleTemplateFavorite, deleteTemplate } = templateActions

  async function adoptRoleVersionBaseline(roleId, version) {
    const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/versions/' + encodeURIComponent(version) + '/baseline', {})
    if (res && res.role) {
      applyRoleMutation({ role: res.role })
      showToast('已将版本 ' + version + ' 的参考图设为角色基准', 'success')
    }
    return res
  }

  async function cancelTaskJob(job) {
    if (!job || !job.id || taskCancelBusy) return
    setTaskCancelBusy(job.id)
    try {
      const r = await apiPost('/job/cancel', { id: job.id })
      if (r && r.ok) showToast('已请求取消任务', 'info')
      else showToast('任务已结束或无法取消', 'info')
      const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId))
      if (savedRole && savedRole.jobId === job.id) {
        writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId), null)
        taskStore.set('role', null)
      }
      refreshJobs(false)
    } catch (e) {
      showToast('取消失败：' + String((e && e.message) || e), 'error')
    } finally { setTaskCancelBusy('') }
  }

  function openJobWorkspace(job) {
    if (job && job.kind === 'asset-extract') {
      if (workspace === 'assets') stableRefreshAssetLists()
      setWorkspace('assets')
      return
    }
    const isRole = !!(job && (job.kind === 'role-generate' || job.kind === 'role-consistency' || job.kind === 'role'))
    setWorkspace(isRole ? 'role' : 'create')
    if (!isRole) {
      const item = job && Array.isArray(job.items) ? job.items.find(function (it) { return it && it.historyId }) : null
      if (item && item.historyId) setLightbox({ path: historyImagePath(item.historyId, 0), caption: job.prompt || job.apiPrompt || '' })
    }
  }

  const stableDownloadHistory = useStableCallback(downloadHistoryRecord)
  const stableViewPrompt = useStableCallback(function (record) { setPromptViewRecord(record || null) })
  const stableOpenSaveAsset = useStableCallback(function (record) { setAssetSaveTarget(record) })
  const stableOpenRoleRef = useStableCallback(function (record) { setRoleRefTarget({ record: record, mode: 'ref' }) })
  const stableSetHistoryBaseline = useStableCallback(function (record) { setHistoryAsBaseline(record) })
  const stableCompareHistory = useStableCallback(compareHistoryRecord)
  const stableApplyTemplate = useStableCallback(applyTemplate)
  const stableOpenSaveTemplate = useStableCallback(openSaveTemplate)
  const stableToggleTemplateFavorite = useStableCallback(toggleTemplateFavorite)
  const stableDeleteTemplate = useStableCallback(deleteTemplate)
  const stableCancelTaskJob = useStableCallback(cancelTaskJob)
  const stableCloseCompare = useStableCallback(closeCompare)
  const stablePickEntry = useStableCallback(pickEntry)
  const stableUseLibraryEntry = useStableCallback(useLibraryEntryInCreate)
  const stableManageLibrary = useStableCallback(function () { setWorkspace('assets') })
  const stableSelectRoleForMode = useStableCallback(selectRoleForMode)
  const stableToggleRoleRef = useStableCallback(toggleRoleRef)
  const stableApplyRoleSelection = useStableCallback(applyRoleSelection)
  const stableSetPrimaryRole = useStableCallback(setPrimaryRole)
  const stableRemoveRole = useStableCallback(removeRole)
  const stableRestoreRolePlan = useStableCallback(function () { return restoreRolePlan(effectiveMode) })
  const stablePickHistoryEntry = useStableCallback(pickHistoryEntry)
  const stablePickGallery = useStableCallback(pickGallery)
  const stableUploadFiles = useStableCallback(uploadFiles)
  const stableRemoveRef = useStableCallback(removeRef)
  const stableApplyAnnotationRef = useStableCallback(function (ref) {
    if (!ref) return
    addRef('base', ref)
    setTargetSlot('base')
    showToast('已把标注图填入原图槽位；生成时会要求只修改标注区域', 'success')
  })
  const stableGenerate = useStableCallback(generate)
  const stableCancel = useStableCallback(cancel)
  const stableFillCurrentToChat = useStableCallback(fillCurrentToChat)
  const stableFillCurrentChatFull = useStableCallback(function () { return fillCurrentToChat('full') })
  const stableFillRecordToChat = useStableCallback(fillRecordToChat)
  function openContinueEdit(kind, record, extra) {
    if (!record) return
    const ex = extra && typeof extra === 'object' ? extra : {}
    const explicitProjectId = typeof ex.projectId === 'string' ? ex.projectId : ''
    const explicitShotId = typeof ex.shotId === 'string' ? ex.shotId : ''
    const projectKey = explicitProjectId || record.projectId
    const project = projectKey && Array.isArray(projects) ? projects.find(function (p) { return p && p.id === projectKey }) : null
    setContinueEditRequest({
      kind,
      record,
      origin: typeof ex.origin === 'string' && ex.origin ? ex.origin : 'results',
      expandedThreads: ex.expandedThreads,
      filter: historyFilter,
      sessionId: activeSessionId,
      promptOverride: typeof ex.promptOverride === 'string' ? ex.promptOverride : '',
      projectName: (typeof ex.projectName === 'string' && ex.projectName) || (project ? (project.name || project.id) : ''),
      targetProjectId: explicitProjectId,
      targetShotId: explicitShotId,
      draft: {
        modeLabel: (modeDef && modeDef.label) || effectiveMode || mode,
        prompt: prompt || '',
        refCount: Number(refCount) || 0,
        projectName: selectedProject ? (selectedProject.name || selectedProject.id) : '',
        aspect: aspect || '',
        resolution: resolution || '',
        style: style || '',
        presetName: (selectedPreset && (selectedPreset.name || selectedPreset.model)) || '',
      },
    })
  }
  function confirmContinueEdit(presetId) {
    const req = continueEditRequest
    if (!req || req.sessionId !== activeSessionId) return
    setContinueEditRequest(null)
    const applied = req.kind === 'params'
      ? reuseParams(req.record, { presetId })
      : reuseRecord(req.record, { presetId, promptOverride: req.promptOverride })
    if (!applied) return
    if (req.targetProjectId) setProjectId(req.targetProjectId)
    if (req.targetShotId) setActiveShotId(req.targetShotId)
    setShowHistory(false)
    setHistoryReturn(null)
    setReturnContext({
      recordId: req.record.id, origin: req.origin, kind: req.kind,
      expandedThreads: req.expandedThreads, filter: req.filter,
    })
    setResultFocus({ id: req.record.id || '', nonce: Date.now() })
  }
  function returnToSource() {
    const ctx = returnContext
    if (!ctx) return
    setReturnContext(null)
    setWorkspace('create')
    if (ctx.origin === 'history') {
      setHistoryFilter(ctx.filter)
      setHistoryReturn(ctx)
      setShowHistory(true)
    } else {
      setResultFocus({ id: ctx.recordId, nonce: Date.now() })
    }
  }
  function openContinueShot(project, shot, record) {
    if (!project || !shot || !record) return
    openContinueEdit('edit', record, {
      origin: 'project-shot',
      projectId: project.id,
      shotId: shot.id,
      projectName: project.name || '',
    })
  }
  const stableContinueShot = useStableCallback(function (project, shot, record) { openContinueShot(project, shot, record) })
  const stableReuseRecord = useStableCallback(function (record, opts) { openContinueEdit('edit', record, opts) })
  const stableApplyReviewSuggestionEdit = useStableCallback(function (record, prompt) {
    if (!record) return
    openContinueEdit('edit', record, { promptOverride: prompt || '', origin: 'review' })
    setReviewState(null)
  })
  const stableToggleFavorite = useStableCallback(toggleHistoryFavorite)
  const stableDeleteHistory = useStableCallback(deleteHistoryRecord)
  const stableReuseParams = useStableCallback(function (record, opts) { openContinueEdit('params', record, opts) })
  const stableRetryHistory = useStableCallback(retryHistoryRecord)
  const stableRegenerateHistory = useStableCallback(regenerateHistoryRecord)
  const stableRetryDownload = useStableCallback(retryDownloadRecord)
  const stableRetrySuggestion = useStableCallback(function (record, prompt) { return retryHistoryRecord(record, prompt) })
  const stableUndoAgentDraft = useStableCallback(undoAgentDraft)
  const stableOpenPreferences = useStableCallback(function () { setShowPreferences(true) })
  const stableOpenMaintenance = useStableCallback(function () { setShowMaintenance(true) })
  const stableOpenSearch = useStableCallback(function () { setShowSearch(true) })
  const stableOpenShortcuts = useStableCallback(function () { setShowShortcuts(true) })
  const stableOpenBudget = useStableCallback(function () { setShowBudget(true) })
  const stableOpenUsage = useStableCallback(function () { setShowUsage(true) })
  const stableOpenHistory = useStableCallback(function () { setShowHistory(true) })
  const stableSetCreatePane = useStableCallback(function (pane) { setCreatePane(pane === 'shelf' || pane === 'inspector' ? pane : '') })
  const stableClearFinishedJobs = useStableCallback(async function () {
    try {
      await apiPost('/jobs/clear', {})
      await refreshJobs(false)
      showToast('已清除已完成任务', 'success')
    } catch (e) {
      showToast('清除任务失败：' + String((e && e.message) || e), 'error')
    }
  })
  const stableSearchHistoryRef = useStableCallback(function (record) {
    pickHistoryEntry(record, 0)
    setWorkspace('create')
  })
  const stableSearchPickEntry = useStableCallback(function (entry) {
    useLibraryEntryInCreate(entry)
  })
  const stableSearchUseRole = useStableCallback(function (role) {
    useRoleInCreate(role)
  })
  const stableSearchApplyShot = useStableCallback(function (project, shot) {
    applyProjectShot(project, shot)
  })
  const stableAdoptVersion = useStableCallback(adoptRoleVersionBaseline)
  const stableOnSavedConfig = useStableCallback(onSavedConfig)
  const stableOnStorageSaved = useStableCallback(onStorageSaved)
  const stableSwitchEditKind = useStableCallback(switchEditKind)
  function buildAssistRefs() {
    return activeRefs.map(function (r) {
      let name = r.name || r.label || ''
      let description = r.description || ''
      if (r.type === 'role') {
        const role = (roles || []).find(function (x) { return x && x.id === r.roleId })
        if (role) {
          const refHint = r.label || r.refRole || ''
          name = (role.name || name) + (refHint ? ' · ' + refHint : '')
          const parts = []
          if (role.appearance) parts.push(role.appearance)
          if (role.face) parts.push('五官：' + role.face)
          if (role.hair) parts.push('发型：' + role.hair)
          if (role.defaultOutfit) parts.push('默认服饰：' + role.defaultOutfit)
          if (parts.length) description = parts.join('；')
        }
      }
      const refAnalysis = readRefAnalysisCache(r)
      const refAnalysisText = refAnalysisContextText(refAnalysis)
      if (refAnalysisText) description = description ? (description + '；' + refAnalysisText) : refAnalysisText
      return {
        type: r.type || 'upload',
        role: r.role || 'extra',
        slotLabel: slotLabel(r.role),
        name: name,
        description: description,
      }
    })
  }

  function latestResultPrompt() {
    const latest = history && history[0]
    return latest ? String(latest.prompt || '').slice(0, 400) : ''
  }

  function latestReviewContext() {
    const latest = history && history[0]
    return reviewContextText(latest && latest.review).slice(0, 1600)
  }

  function latestCompareContext() {
    return readCompareContext().slice(0, 1200)
  }

  const stableAnalyzeRef = useStableCallback(function (_slot, ref) { runReferenceAnalyze(ref) })
  const stableAnalyzeRefs = useStableCallback(function (refs) { return runBatchReferenceAnalyze(refs) })
  const stableAnalyzeReference = useStableCallback(function (ref) { runReferenceAnalyze(ref) })
  const stableOpenReview = useStableCallback(function (record) { openImageReview(record) })
  const stableBatchReview = useStableCallback(function (records, force) { return runBatchReview(records, force) })
  const stableCloseBatchReview = useStableCallback(function () { setReviewBatchState(null) })
  const stableSelectProject = useStableCallback(function (id) { selectProject(id) })
  const stableClearProjectContext = useStableCallback(function () {
    setActiveShotId('')
    setProjectId('')
  })
  const stableOpenWorkProject = useStableCallback(function (project) {
    if (!project || !project.id) return
    selectProject(project.id)
    setWorkspace('project')
  })
  // 创作台「项目 / Style Bible」按钮：直接进入项目工作区并选中当前项目。
  // 完整流程（Style Bible / 分镜 / AI 助手 / 体检 / Director）只在项目工作区提供。
  const stableOpenProjectModal = useStableCallback(function () {
    if (projectId) selectProject(projectId)
    setWorkspace('project')
  })
  const stableApplyProjectShot = useStableCallback(function (project, shot) { applyProjectShot(project, shot) })
  const stableAssistPrompt = useStableCallback(function (request) {
    const req = request && typeof request === 'object' ? request : {}
    const target = req.target === 'requirement' ? 'requirement' : 'prompt'
    const body = {
      mode: effectiveMode,
      target: target,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: activeShotId ? projectId : '',
      aspect: aspect,
      resolution: resolution,
      recentResult: latestResultPrompt(),
      recentReview: latestReviewContext(),
      recentCompare: latestCompareContext(),
      refs: buildAssistRefs(),
      iteration: Math.max(0, Number(req.iteration) || 0),
      goal: typeof req.goal === 'string' ? req.goal : '',
    }
    if (Array.isArray(req.messages) && req.messages.length) body.messages = req.messages
    return apiPost('/prompt/assist', body, req.signal ? { signal: req.signal } : undefined)
  })

  const stableCreativeChat = useStableCallback(function (request) {
    const req = request && typeof request === 'object' ? request : {}
    return apiPost('/creative/chat', {
      mode: effectiveMode,
      target: req.target === 'requirement' ? 'requirement' : 'prompt',
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: activeShotId ? projectId : '',
      aspect: aspect,
      resolution: resolution,
      recentResult: latestResultPrompt(),
      recentReview: latestReviewContext(),
      recentCompare: latestCompareContext(),
      refs: buildAssistRefs(),
      messages: Array.isArray(req.messages) ? req.messages : [],
    }, req.signal ? { signal: req.signal } : undefined)
  })

  const stableAssistantApply = useStableCallback(function (target, value) {
    if (target === 'requirement') updateRequirement(value)
    else setPrompt(value)
    setAssistantReveal(function (prev) {
      return {
        target: target === 'requirement' ? 'requirement' : 'prompt',
        nonce: ((prev && prev.nonce) || 0) + 1,
      }
    })
  })

  const stableAssistantHandoff = useStableCallback(function (payload) {
    const p = payload && typeof payload === 'object' ? payload : {}
    const target = p.target === 'requirement' ? 'requirement' : 'prompt'
    const value = String(target === 'requirement' ? requirement : prompt || '').trim()
    const inputText = String(p.input || '').trim()
    const lines = []
    if (inputText) lines.push(inputText)
    if (target === 'requirement' && value) lines.push('当前自动要求：' + value)
    if (target !== 'prompt' && String(prompt || '').trim()) lines.push('当前画面描述：' + String(prompt || '').trim())
    if (!lines.length && value) lines.push((target === 'requirement' ? '继续处理当前自动要求' : '用当前工作台提示词继续创作') + '：' + value)
    if (!lines.length) lines.push('用当前工作台草稿继续创作')
    lines.push('请先读取工作台上下文，保持当前模式、画风、参考图与参数一致。')
    const specs = activeRefs.filter(function (r) { return r.path }).map(function (r, i) {
      return { path: r.path, name: (r.role || 'ref') + '-' + (i + 1) + '-' + (r.name || 'image') }
    })
    startFillChat({ text: lines.join('\n'), fileSpecs: specs })
  })
  const stableOnShelfError = useStableCallback(function (message) { showToast(message, 'error') })
  const stableDropRef = useStableCallback(function (slot, payload) { return dropRefToSlot(slot, payload) })
  const stableOnOpenImage = useStableCallback(function (path, caption, ref) { setLightbox({ path: path, caption: caption, ref: ref || null }) })
  const stableOpenGallery = useStableCallback(function (items, index, ref) {
    if (!Array.isArray(items) || !items.length) return
    const list = items.map(function (it) {
      const item = {
        path: (it && it.path) || '',
        caption: (it && it.caption) || '',
        thumb: (it && it.thumb) || '',
        ref: (it && it.ref) || null,
      }
      if (it && it.title) item.title = it.title
      if (it && Object.prototype.hasOwnProperty.call(it, 'body')) item.body = it.body
      if (it && (it.kindLabel || it.kind)) item.kindLabel = it.kindLabel || it.kind
      if (it && it.meta) item.meta = Array.isArray(it.meta) ? it.meta.slice(0, 8) : [it.meta]
      if (it && Array.isArray(it.actions)) item.actions = it.actions.slice(0, 16)
      return item
    })
    const idx = Math.max(0, Math.min(list.length - 1, Number(index) || 0))
    const item = list[idx] || {}
    setLightbox({ path: item.path || '', caption: item.caption || '', ref: ref || item.ref || null, items: list, index: idx })
  })
  const stableCloseConfig = useStableCallback(function () { setShowConfig(false) })
  const stableOpenConfig = useStableCallback(function () { setShowConfig(true) })
  const stableOnRoleCreated = useStableCallback(function () { refreshRoles() })
  const stableOnRoleMutation = useStableCallback(applyRoleMutation)
  const stableRefreshAssetLists = useStableCallback(function () {
    const f = historyFilterRef.current || {}
    const tasks = [refreshHistory(), refreshLibrary()]
    if (f.query || f.favorite) tasks.push(refreshRecentHistory())
    return Promise.all(tasks)
  })

  // 右侧栏点击“继续修改 / 复用参数 / 打开完整工作台”时，复用主工作台已有逻辑。
  const applyMainWorkbenchIntent = useStableCallback(function () {
    const intent = mainWorkbenchIntent.take()
    if (!intent) return
    if (intent.action === 'modify') openContinueEdit('edit', intent.record, { origin: 'rightbar' })
    else if (intent.action === 'reuse') openContinueEdit('params', intent.record, { origin: 'rightbar' })
    else if (intent.action === 'create') setWorkspace('create')
  })
  useEffect(function () {
    if (!state) return undefined
    mainWorkbenchIntent.listeners.add(applyMainWorkbenchIntent)
    applyMainWorkbenchIntent()
    return function () { mainWorkbenchIntent.listeners.delete(applyMainWorkbenchIntent) }
  }, [state, applyMainWorkbenchIntent])

  const busy = !!(job && (job.status === 'running' || job.status === 'submitting'))
  const runningJobCount = taskJobs.filter(function (j) { return j && j.status === 'running' }).length
  const visibleCreateTask = activeTasks.create && (!activeSessionId || !activeTasks.create.sessionId || activeTasks.create.sessionId === activeSessionId) ? activeTasks.create : null
  const modeLabel = modeDef.label || '图片创作'
  const assistantStyles = Array.isArray(options.styles) && options.styles.length ? options.styles : STYLE_PRESETS
  const assistantStylePreset = assistantStyles.find(function (s) { return s && s.value === style }) || null
  const assistantContext = {
    modeLabel: modeLabel,
    styleLabel: assistantStylePreset ? assistantStylePreset.label : (style || ''),
    aspect: aspect,
    resolution: resolution,
    refsCount: refCount,
    projectName: selectedProject && selectedProject.name ? selectedProject.name : '',
    hasRecentResult: !!(history && history.length),
    recentReview: latestReviewContext(),
    recentCompare: latestCompareContext(),
    qualityWarnings: composition && Array.isArray(composition.warnings) ? composition.warnings : [],
    hasPreferences: true,
  }
  const simpleMode = false
  const shelfVisible = true
  const historyPanelProps = useMemo(function () {
    return {
    history: historyView,
    job: job,
    onReuse: stableReuseRecord,
    onFillChat: stableFillRecordToChat,
    onOpenImage: stableOnOpenImage,
    onOpenGallery: stableOpenGallery,
    onRefresh: refreshHistory,
    onFavorite: stableToggleFavorite,
    onDelete: stableDeleteHistory,
    onReuseParams: stableReuseParams,
    onRetry: stableRetryHistory,
    onRegenerate: stableRegenerateHistory,
    onRetrySuggestion: stableRetryHistory,
    onRetryDownload: stableRetryDownload,
    autoThumb: !(config && config.defaults && config.defaults.autoOrganizeThumbnail === false),
    busy: busy,
    query: historyQuery,
    onQueryChange: setHistoryQuery,
    favoriteOnly: historyFavOnly,
    onFavoriteOnlyChange: setHistoryFavOnly,
    loading: historyLoading,
    total: historyTotal,
    hasMore: historyMore,
    loadingMore: historyLoadingMore,
    onLoadMore: loadMoreHistory,
    onDownload: stableDownloadHistory,
    onSaveAsset: stableOpenSaveAsset,
    onUseAsRoleRef: stableOpenRoleRef,
    onSetBaseline: stableSetHistoryBaseline,
    onCompare: stableCompareHistory,
    onViewPrompt: stableViewPrompt,
    onReview: stableOpenReview,
    onBatchReview: stableBatchReview,
    focusRecordId: resultFocus.id,
    focusNonce: resultFocus.nonce,
    compareAId: compareA ? compareA.id : '',
    compareBId: compareB ? compareB.id : '',
    onClearCompare: stableCloseCompare,
    }
  }, [
    historyView, job, busy, historyQuery, historyFavOnly, historyLoading, historyTotal, historyMore, historyLoadingMore,
    resultFocus, compareA, compareB, config, refreshHistory, loadMoreHistory, setHistoryQuery, setHistoryFavOnly,
    stableReuseRecord, stableFillRecordToChat, stableOnOpenImage, stableOpenGallery, stableToggleFavorite,
    stableDeleteHistory, stableReuseParams, stableRetryHistory, stableRegenerateHistory, stableRetryDownload,
    stableDownloadHistory, stableOpenSaveAsset, stableOpenRoleRef, stableSetHistoryBaseline, stableCompareHistory,
    stableViewPrompt, stableOpenReview, stableBatchReview, stableCloseCompare,
  ])

  return h('div', { className: 'iwb-root iwb-main-root' }, [
    h('div', { key: 'shell', className: 'iwb-root-shell' }, [
    renderWorkbenchTopbar({ activeTasks, hasKey, modeBar: workspace === 'create' ? renderCreateModeBar({ mode, modeDef, modes, switchMode, mobilePane: createPane, onMobilePane: stableSetCreatePane }) : null, onOpenHistory: stableOpenHistory, onOpenSearch: stableOpenSearch, onOpenShortcuts: stableOpenShortcuts, onOpenUsage: stableOpenUsage, providerCfg, providerLabel, runningJobCount, setShowConfig, setShowTasks: function () { setTaskFocusId(''); setShowTasks(true) }, setWorkspace, visibleCreateTask, workspace }),
    dataWarnings.length ? h('div', { key: 'data-warnings', className: 'iwb-error-banner' }, dataWarnings.join('；')) : null,
    draftChange ? h('div', { key: 'agent-draft-banner', className: 'iwb-agent-draft-banner' }, [
      h(Icon, { key: 'i', name: 'sparkles', size: 14 }),
      h('span', { key: 't', className: 'iwb-agent-draft-text' }, (draftChange.kind === 'undo' ? '已撤销 Agent 草稿修改：' : 'DSH Agent 已修改草稿：') + (draftChange.summary || '草稿已更新')),
      draftChange.conflicts && draftChange.conflicts.length ? h('span', { key: 'c', className: 'iwb-pill lock' }, draftChange.conflicts.length + ' 条冲突提示') : null,
      h('button', { key: 'v', type: 'button', className: 'iwb-btn tiny', onClick: function () { setDraftDiffOpen(true) } }, '查看差异'),
      draftChange.undoAvailable !== false ? h('button', {
        key: 'u', type: 'button', className: 'iwb-btn tiny', disabled: draftUndoBusy, onClick: stableUndoAgentDraft,
      }, draftUndoBusy ? '撤销中…' : (draftChange.kind === 'undo' ? '继续撤销' : '撤销')) : null,
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '关闭草稿变更提示', onClick: function () { setDraftChange(null) } }, h(Icon, { name: 'x', size: 12 })),
    ]) : null,
    returnContext ? h('div', { key: 'return-context-banner', className: 'iwb-return-banner' }, [
      h(Icon, { key: 'i', name: 'history', size: 14 }),
      h('span', { key: 't', className: 'iwb-return-banner-text' }, returnContext.kind === 'params' ? '已复用生成参数' : '已带入原图，可继续修改'),
      h('button', { key: 'v', type: 'button', className: 'iwb-btn tiny', onClick: returnToSource }, '返回原结果'),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '关闭续改来源提示', onClick: function () { setReturnContext(null) } }, h(Icon, { name: 'x', size: 12 })),
    ]) : null,
    workspace === 'create' ? renderCreateWorkspace({ mobilePane: createPane, onMobilePane: stableSetCreatePane, dropRef: stableDropRef, resultsProps: historyPanelProps, MemoPromptPanel, MemoResultsPanel, MemoShelf, MemoSlotGrid, aspect, aspectLabels, aspects, busy, compareA, composeError, composeLoading, composition, config, count, editKind, effectiveMode, error, history, historyFavOnly, historyLoading, historyLoadingMore, historyMore, historyQuery, historyTotal, historyView, job, libLoading, libLoadingMore, library, loadAll, loadMoreHistory, loadMoreLibrary, loading, maxRefs, mode, modeDef, modeLabel, modes, options, presets, presetId: effectivePresetId, onSelectPreset: setModelPresetId, onApplyAnnotation: stableApplyAnnotationRef, projects, prompt, providerCap, providerLabel, refCount, refreshHistory, requirement, resetRequirement, resolution, resolutions, rolePlansRef, roles, roleOverrides, onRoleOverridesChange: stableSetRoleOverrides, activeShotId, selectedProject, stableClearProjectContext, setAspect, setCount, setHistoryFavOnly, setHistoryQuery, setPrompt, setResolution, setShelfCat, setShelfSearch, setStyle, setTargetSlot, setTransparent, shelfCat, shelfSearch, shelfVisible, showToast, simpleMode, slots, stableAnalyzeRef, stableAnalyzeRefs, stableAnalyzeReference, stableApplyRoleSelection, stableBatchReview, stableApplyTemplate, stableOpenPreferences, stableAssistPrompt, stableCancel, stableCompareHistory, stableCreativeChat, stableDeleteHistory, stableDeleteTemplate, stableDownloadHistory, stableFillCurrentToChat, stableFillCurrentChatFull, stableFillRecordToChat, stableGenerate, stableManageLibrary, stableOnOpenImage, stableOnShelfError, stableOpenProjectModal, stableOpenReview, stableOpenRoleRef, stableOpenSaveAsset, stableOpenSaveTemplate, stablePickEntry, stablePickGallery, stablePickHistoryEntry, stableRemoveRef, stableRemoveRole, stableRestoreRolePlan, stableRetryHistory, stableReuseParams, stableReuseRecord, stableSelectProject, stableSelectRoleForMode, stableSetHistoryBaseline, stableSetPrimaryRole, stableSwitchEditKind, stableToggleFavorite, stableToggleRoleRef, stableToggleTemplateFavorite, stableUploadFiles, stableViewPrompt, state, style, switchMode, targetSlot, templates, transparent, updateRequirement, uploading, hasKey: hasKey, onOpenSettings: stableOpenConfig, slotUndo: slotUndo, onUndoSlot: undoSlotReplace, onReorderSlot: reorderSlotRef, onDropRejected: function (slot, reason) { showToast(reason || '无法放入该槽位', 'error') } }) : workspace === 'project' ? h(ProjectWorkspace, {
      key: 'project-workspace',
      projects: projects,
      roles: roles,
      presets: presets,
      aspects: aspects,
      resolutions: resolutions,
      styleSamples: options.styleSamples || [],
      activeId: projectId,
      onSelectProject: stableSelectProject,
      onProjectsChanged: handleProjectsChanged,
      onProjectDeleted: handleProjectDeleted,
      onApplyShot: stableApplyProjectShot,
      onRefreshProjects: refreshProjects,
      onOpenImage: stableOnOpenImage,
      onOpenGallery: stableOpenGallery,
      onDownloadHistory: stableDownloadHistory,
      onSaveAsset: stableOpenSaveAsset,
      onApplyReviewPrompt: applyReviewPrompt,
      onApplyReviewSuggestionEdit: stableApplyReviewSuggestionEdit,
      onRetryReviewSuggestion: stableRetrySuggestion,
      onContinueShot: stableContinueShot,
      onRefreshRoles: stableOnRoleCreated,
      assistAvailable: !!(options.promptAssist && options.promptAssist.available),
      assistModel: (options.promptAssist && options.promptAssist.model) || '',
      sessionId: activeSessionId,
      showToast: showToast,
    }) : workspace === 'assets' ? h(React.Fragment, { key: 'asset-workspace' }, [
      error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
        h('span', { key: 't' }, '加载失败：' + error),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
      ]) : null,
      h(AssetLibraryWorkspace, {
        key: 'library',
        selectionContext: { slots, modeDef, maxRefs, session: activeSessionId },
        onApplySelection: (entries, target) => {
          const plan = planLibrarySelection(entries, slotsRef.current, modeDef, maxRefs, target)
          if (!plan.valid) return showToast('槽位已变化，请重新核对选材', 'error')
          commitRoleSlots(() => plan.next)
          setTargetSlot(plan.rows[0].slot)
          entries.forEach(entry => markLibraryUsed(entry.category, entry.id))
          setWorkspace('create')
          showToast('已加入 ' + entries.length + ' 张参考图', 'success')
        },
        history: history,
        projects: projects,
        roles: roles,
        presets: presets,
        activePresetId: activePresetId,
        toast: showToast,
        onChanged: stableRefreshAssetLists,
        onRefreshProjects: refreshProjects,
        onOpenProject: stableOpenWorkProject,
        onSaveAsset: stableOpenSaveAsset,
        onDownloadHistory: stableDownloadHistory,
        onUseEntry: stableUseLibraryEntry,
        onRoleCreated: stableOnRoleCreated,
        onOpenImage: stableOnOpenImage,
        onOpenGallery: stableOpenGallery,
        onAnalyzeReference: stableAnalyzeReference,
      }),
    ]) : h(React.Fragment, { key: 'role-workspace' }, [
      error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
        h('span', { key: 't' }, '加载失败：' + error),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
      ]) : null,
      h(RoleWorkspace, {
        key: 'roles',
        roles: roles,
        rolesTotal: rolesTotal,
        onRoleMutation: stableOnRoleMutation,
        providerLabel: providerLabel,
        presets: presets,
        activePresetId: activePresetId,
        library: library,
        rolePrompts: options.rolePrompts || null,
        roleAssist: options.roleAssist || null,
        onUseRole: useRoleInCreate,
        onDirtyChange: function (dirty) { roleDirtyRef.current = dirty === true },
        onOpenImage: function (path, caption) { setLightbox({ path: path, caption: caption }) },
        onAnalyzeReference: stableAnalyzeReference,
        toast: showToast,
      }),
    ]),
    workspace === 'create' && assistantDockOpen ? h(AssistantDock, {
      key: 'assistant-dock',
      onClose: function () { setAssistantDockOpen(false) },
      sessionId: activeSessionId,
      available: !!(options.promptAssist && options.promptAssist.available),
      model: (options.promptAssist && options.promptAssist.model) || '',
      target: assistantTarget,
      onTargetChange: changeAssistantTarget,
      values: { prompt: prompt, requirement: requirement },
      context: assistantContext,
      onApply: stableAssistantApply,
      onRewrite: stableAssistPrompt,
      onChat: stableCreativeChat,
      onHandoff: stableAssistantHandoff,
      onOpenPreferences: stableOpenPreferences,
      openNonce: assistantOpenNonce,
    }) : null,
    ]),
    ...renderWorkbenchModals({ taskHistory: history, taskFocusId: taskFocusId, retryTaskImage: stableRetryHistory, MemoConfigModal, applyRefAnalysisPrompt, applyRefAnalysisSettings, applyReviewPrompt, applyReviewSuggestionEdit: stableApplyReviewSuggestionEdit, assetSaveTarget, closeCompare, compareA, compareB, genConfirm, handleAssetSaved, handleProjectDeleted, handleProjectsChanged, handleRoleRefSaved, lightbox, lightboxRef, onClearFinishedTasks: stableClearFinishedJobs, openJobWorkspace, projectId, projects, promptAssist: options.promptAssist || null, promptViewRecord, refAnalyzeState, refBatchState, setRefBatchState, refreshJobs, refreshProjects, reviewState, reviewBatchState, roleRefTarget, roles, runImageReview, runReferenceAnalyze, saveRefAnalysisAsset, saveTemplateDraft, selectProject, sessionId: activeSessionId, setAssetSaveTarget, setLightbox, setPromptViewRecord, setRefAnalyzeState, setReviewState, setRoleRefTarget, setShowTasks, setTemplateDraft, showConfig, showTasks, showToast, stableAnalyzeReference, stableAnalyzeRefs, stableRetrySuggestion, stableApplyProjectShot, stableBatchReview, stableCancelTaskJob, stableCloseBatchReview, stableCloseConfig, stableOnSavedConfig, stableOnStorageSaved, taskCancelBusy, taskJobs, taskJobsBusy, templateDraft, toast, onOpenBudget: stableOpenBudget, onOpenMaintenance: stableOpenMaintenance, onRefreshData: loadAll, onOpenRightbar: function () { openRightbarWorkbenchFromMain(function (err) { showToast('无法打开右侧栏：' + String((err && err.message) || err), 'error') }) } }),
    draftDiffOpen && draftChange ? h(DraftDiffModal, {
      key: 'draft-diff',
      change: draftChange,
      busy: draftUndoBusy,
      onUndo: draftChange.undoAvailable !== false ? stableUndoAgentDraft : null,
      onClose: function () { setDraftDiffOpen(false) },
    }) : null,
    showPreferences ? h(PreferencesModal, {
      key: 'preferences',
      open: true,
      toast: showToast,
      suggestedStyle: style || '',
      onClose: function () { setShowPreferences(false) },
    }) : null,
    showMaintenance ? h(MaintenanceModal, {
      key: 'maintenance',
      open: true,
      toast: showToast,
      onClose: function () { setShowMaintenance(false) },
    }) : null,
    showBudget ? h(BudgetModal, {
      key: 'budget',
      open: true,
      sessionId: activeSessionId,
      projectId: projectId,
      presetId: effectivePresetId,
      toast: showToast,
      onSaved: refreshBudget,
      onOpenUsage: function () { setShowBudget(false); stableOpenUsage() },
      onClose: function () { setShowBudget(false); refreshBudget() },
    }) : null,
    showUsage ? h(UsageModal, {
      key: 'usage',
      open: true,
      onClose: function () { setShowUsage(false) },
    }) : null,
    showShortcuts ? h(ShortcutHelpModal, {
      key: 'shortcuts',
      open: true,
      onClose: function () { setShowShortcuts(false) },
    }) : null,
    specialRefPending ? h(SpecialRefConfirmModal, {
      key: 'special-ref-confirm',
      pending: specialRefPending,
      onClose: function () { setSpecialRefPending(null) },
      onConfirm: confirmSpecialRef,
    }) : null,
    showHistory ? h(HistoryModal, Object.assign({}, historyPanelProps, {
      key: 'history',
      open: true,
      suspended: !!continueEditRequest,
      initialThreads: historyReturn?.expandedThreads,
      focusRecordId: historyReturn?.recordId || '',
      initialFilter: historyFilter,
      onFilterChange: setHistoryFilter,
      onClose: function () { setShowHistory(false); setHistoryReturn(null) },
    })) : null,
    continueEditRequest ? h(ContinueEditModal, {
      key: 'continue-edit',
      request: continueEditRequest,
      presets: presets,
      activePresetId: activePresetId,
      onCancel: function () { setContinueEditRequest(null) },
      onConfirm: confirmContinueEdit,
    }) : null,
    retryPresetRequest ? h(RetryPresetModal, {
      key: 'retry-preset',
      request: retryPresetRequest,
      presets: presets,
      activePresetId: activePresetId,
      onCancel: function () { setRetryPresetRequest(null) },
      onConfirm: function (presetId) {
        const req = retryPresetRequest
        setRetryPresetRequest(null)
        if (req) {
          if (req.mode === 'regenerate') regenerateHistoryRecord(req.record, { presetId: presetId })
          else retryHistoryRecord(req.record, req.overridePrompt, { presetId: presetId })
        }
      },
    }) : null,
    h(GlobalSearchModal, {
      key: 'global-search',
      open: showSearch,
      sessionId: activeSessionId,
      projectId: projectId,
      toast: showToast,
      onClose: function () { setShowSearch(false) },
      onReuseParams: stableReuseParams,
      onUseHistoryRef: stableSearchHistoryRef,
      onSetBaseline: setHistoryAsBaseline,
      onPickEntry: stableSearchPickEntry,
      onUseRole: stableSearchUseRole,
      onAdoptVersion: stableAdoptVersion,
      onApplyShot: stableSearchApplyShot,
      onOpenHistory: stableOpenHistory,
      onOpenSettings: function () { setShowConfig(true) },
      onOpenTasks: function () { setTaskFocusId(''); setShowTasks(true) },
      onNewProject: function () { setShowSearch(false); setWorkspace('project') },
    }),
  ])
}

export { findModeDef, fallbackModes, MemoShelf, MemoSlotGrid, MemoPromptPanel, MemoResultsPanel, MemoConfigModal, WorkbenchPanel }
