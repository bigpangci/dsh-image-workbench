// 主工作台面板。
import { ConfigModal } from '../modals/ConfigModal.js'
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { ImageReviewModal } from '../modals/ImageReviewModal.js'
import { ProjectManagerModal } from '../modals/ProjectManagerModal.js'
import { PromptDetailModal } from '../modals/PromptDetailModal.js'
import { ReferenceAnalyzeModal } from '../modals/ReferenceAnalyzeModal.js'
import { appendRoleItemToSlots, applyRolePlanToSlots, buildSmartRolePlanFromSlots, captureRolePlanFromSlots, insertRoleItemsInSlots, normalizeRoleMainInSlots, promoteRoleInSlots, readStoredRolePlans, removeRoleItemsFromSlots, roleRefToSlotItem, roleSummaryOf, slotsHaveRoleRefs, smartRoleRefsClient, sortedRoleRefsClient, writeStoredRolePlans } from '../roles/role-model.js'
import { mainWorkbenchIntent, openRightbarWorkbenchFromMain, requestFillChat, sessionContextStore, sessionJobKey, syncWorkbenchContext, useActiveSessionId } from '../session.js'
import { ACTIVE_CREATE_JOB_KEY, ACTIVE_ROLE_JOB_KEY, apiDelete, apiGet, apiPost, apiPut, appBlobCache, cx, galleryBlobCache, isAbortError, prepareReferenceDataUrl, readStoredJob, taskStore, useActiveTasks, writeStoredJob } from '../shared/api.js'
import { ASPECTS, ASPECT_LABELS, CATS, FALLBACK_MODES, MAX_REFS, MODE_ORDER, RESOLUTIONS, SLOT_ORDER, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { baselineDefaultsForRecord, groupLibraryItems, resultFileExt, roleUsageOfRecord, slotLabel } from '../shared/format.js'
import { ZoomableImage, galRefDescription } from '../shared/gallery.js'
import { historyImagePath, libraryPath } from '../shared/paths.js'
import { React, h, useCallback, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { activeRefsOf, emptySlots, refPayload } from '../shared/slots.js'
import { Icon, useDialogA11y, useGenerateConfirm, useStableCallback } from '../shared/ui.js'
import { AssetLibraryWorkspace } from './AssetLibraryWorkspace.js'
import { CompareModal, HistoryToRoleRefModal, SaveHistoryAssetModal, TaskCenterModal, TemplateSaveModal } from './HistoryModals.js'
import { PromptPanel } from './PromptPanel.js'
import { ResultsPanel } from './ResultsPanel.js'
import { RoleWorkspace } from './RoleWorkspace.js'
import { Shelf } from './Shelf.js'
import { SlotGrid } from './SlotGrid.js'

function findModeDef(modes, id) {
  if (modes && Array.isArray(modes)) {
    for (let i = 0; i < modes.length; i++) if (modes[i].id === id) return modes[i]
  }
  return FALLBACK_MODES[id] || FALLBACK_MODES.free
}

function fallbackModes() {
  return MODE_ORDER.map(function (id) { return FALLBACK_MODES[id] })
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
  const [library, setLibrary] = useState(null)
  const [history, setHistory] = useState([])
  const [historyView, setHistoryView] = useState([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyMore, setHistoryMore] = useState(false)
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyFavOnly, setHistoryFavOnly] = useState(false)
  const historyFilterRef = useRef({ query: '', favorite: false })
  const historyFilterReady = useRef(false)
  const historySeqRef = useRef(0)
  const historyAbortRef = useRef(null)
  const prevWorkspaceRef = useRef('create')
  const [roles, setRoles] = useState([])
  const [rolesTotal, setRolesTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [libLoading, setLibLoading] = useState(false)
  const [libLoadingMore, setLibLoadingMore] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [contextReady, setContextReady] = useState(false)
  const activeTasks = useActiveTasks()
  const genConfirm = useGenerateConfirm()

  const [mode, setMode] = useState('free')
  const [editKind, setEditKind] = useState('edit')
  const [prompt, setPrompt] = useState(FALLBACK_MODES.free.prompt)
  const [drafts, setDrafts] = useState({})
  const [requirementEdits, setRequirementEdits] = useState({})
  const [style, setStyle] = useState('')
  const [aspect, setAspect] = useState('3:4')
  const [resolution, setResolution] = useState('1K')
  const [count, setCount] = useState(1)
  const [transparent, setTransparent] = useState(false)
  const [slots, setSlots] = useState(emptySlots)
  const slotsRef = useRef(slots)
  slotsRef.current = slots
  const rolePlansRef = useRef({})
  const rolePlanRestoreKeyRef = useRef('')
  const [targetSlot, setTargetSlot] = useState('character')

  const [shelfCat, setShelfCat] = useState('all')
  const [shelfSearch, setShelfSearch] = useState('')
  const [uploading, setUploading] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [workspace, setWorkspace] = useState('create')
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
  const [showProjectModal, setShowProjectModal] = useState(false)
  const [activeShotId, setActiveShotId] = useState('')
  const [reviewState, setReviewState] = useState(null)
  const [refAnalyzeState, setRefAnalyzeState] = useState(null)
  const contextDraftRevRef = useRef(0)
  const pendingRoleIdsRef = useRef(null)
  const [assetSaveTarget, setAssetSaveTarget] = useState(null)
  const [roleRefTarget, setRoleRefTarget] = useState(null)
  const baselineBusyRef = useRef(false)
  const [compareA, setCompareA] = useState(null)
  const [compareB, setCompareB] = useState(null)
  const [promptViewRecord, setPromptViewRecord] = useState(null)
  const [showTasks, setShowTasks] = useState(false)
  const [taskJobs, setTaskJobs] = useState([])
  const [taskJobsBusy, setTaskJobsBusy] = useState(false)
  const [taskCancelBusy, setTaskCancelBusy] = useState('')
  const initRef = useRef(false)
  const toastTimer = useRef(null)
  const lightboxRef = useRef(null)
  useDialogA11y(!!lightbox, function () { setLightbox(null) }, lightboxRef)

  const showToast = useCallback(function (message, kind) {
    setToast({ message: String(message || ''), kind: kind || 'info' })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(function () { setToast(null) }, 3200)
  }, [])

  useEffect(function () {
    return function () { clearTimeout(toastTimer.current) }
  }, [])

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
  const refCount = activeRefs.length
  const config = state && state.config
  const providerId = (state && state.providerId) || 'ark-seedream'
  const providerCfg = (config && config.providers && config.providers[providerId]) || {}
  const defaults = (config && config.defaults) || {}
  const providerInfo = (state && state.providers && state.providers.find(function (p) { return p.id === providerId })) || {}
  const providerCap = (providerInfo && providerInfo.capabilities) || {}
  const options = (state && state.options) || {}
  const selectedProject = useMemo(function () { return (projects || []).find(function (p) { return p.id === projectId }) || null }, [projects, projectId])
  const maxRefs = Math.max(1, Math.round(Number(options.maxRefs || providerCap.maxRefs) || MAX_REFS))
  const providerLabel = providerInfo.label || '当前 Provider'
  const aspects = Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS
  const aspectLabels = options.aspectLabels || ASPECT_LABELS
  const resolutions = Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS
  const hasKey = !!providerCfg.hasKey

  useEffect(function () {
    if (aspects.indexOf(aspect) < 0 && aspects.length) setAspect(aspects[0])
    if (resolutions.indexOf(resolution) < 0 && resolutions.length) setResolution(resolutions[0])
    if (options.supportsTransparent === false && transparent) setTransparent(false)
  }, [aspects, resolutions, aspect, resolution, options.supportsTransparent, transparent])

  useEffect(function () {
    return function () {
      if (historyAbortRef.current) {
        try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
      }
    }
  }, [])

  const historyRequestUrl = useCallback(function (offset, limit) {
    const f = historyFilterRef.current || {}
    let url = '/history?limit=' + limit + '&offset=' + offset
    if (f.query) url += '&query=' + encodeURIComponent(f.query)
    if (f.favorite) url += '&favorite=1'
    return url
  }, [])

  const refreshHistory = useCallback(function () {
    const seq = ++historySeqRef.current
    if (historyAbortRef.current) {
      try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    historyAbortRef.current = ctrl
    setHistoryLoading(true)
    const f = historyFilterRef.current || {}
    const unfiltered = !f.query && !f.favorite
    return apiGet(historyRequestUrl(0, 30), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (seq !== historySeqRef.current) return
      const items = (r && r.items) || []
      setHistoryView(items)
      setHistoryTotal((r && r.total) || 0)
      setHistoryMore(!!(items.length === 30 && (r.total || 0) > items.length))
      if (unfiltered) setHistory(items)
    }).catch(function (e) {
      if (seq !== historySeqRef.current || isAbortError(e)) return
      showToast('读取历史失败：' + String(e.message || e), 'error')
    }).finally(function () {
      if (seq === historySeqRef.current) setHistoryLoading(false)
    })
  }, [historyRequestUrl, showToast])

  const refreshRecentHistory = useCallback(function () {
    return apiGet('/history?limit=30&offset=0').then(function (r) {
      setHistory((r && r.items) || [])
    }).catch(function () { /* 角色库/历史筛选不应阻塞最近生成列表 */ })
  }, [])

  // 切换回图片创作时自动刷新历史（例如角色库刚生成过参考图），避免只能手动点刷新。
  useEffect(function () {
    if (prevWorkspaceRef.current === workspace) return
    prevWorkspaceRef.current = workspace
    if (workspace !== 'create') return
    refreshHistory()
    const f = historyFilterRef.current || {}
    if (f.query || f.favorite) refreshRecentHistory()
  }, [workspace, refreshHistory, refreshRecentHistory])

  const refreshJobs = useCallback(function () {
    return apiGet('/jobs?limit=40').then(function (r) {
      const jobs = (r && Array.isArray(r.jobs)) ? r.jobs : []
      setTaskJobs(jobs)
      return jobs
    }).catch(function () { return [] })
  }, [])

  useEffect(function () {
    refreshJobs()
    const timer = setInterval(function () { refreshJobs() }, 4000)
    return function () { clearInterval(timer) }
  }, [refreshJobs])

  useEffect(function () {
    if (!showTasks) return undefined
    setTaskJobsBusy(true)
    refreshJobs().finally(function () { setTaskJobsBusy(false) })
    const timer = setInterval(function () { refreshJobs() }, 1500)
    return function () { clearInterval(timer) }
  }, [showTasks, refreshJobs])

  const loadMoreHistory = useCallback(function () {
    if (historyLoadingMore) return Promise.resolve()
    const seq = historySeqRef.current
    const ctrl = historyAbortRef.current
    const offset = historyView.length
    const f = historyFilterRef.current || {}
    const unfiltered = !f.query && !f.favorite
    setHistoryLoadingMore(true)
    return apiGet(historyRequestUrl(offset, 30), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (seq !== historySeqRef.current) return
      const incoming = (r && r.items) || []
      const merge = function (prev) {
        const seen = new Set(prev.map(function (x) { return x.id }))
        return prev.concat(incoming.filter(function (x) { return !seen.has(x.id) }))
      }
      setHistoryView(merge)
      if (unfiltered) setHistory(merge)
      setHistoryTotal((r && r.total) || 0)
      setHistoryMore(!!(incoming.length === 30 && (r.total || 0) > offset + incoming.length))
    }).catch(function (e) {
      if (seq !== historySeqRef.current || isAbortError(e)) return
      showToast('加载更多历史失败：' + String(e.message || e), 'error')
    }).finally(function () {
      setHistoryLoadingMore(false)
    })
  }, [historyRequestUrl, historyView.length, historyLoadingMore, showToast])

  const refreshLibrary = useCallback(function () {
    setLibLoading(true)
    return apiGet('/library?summary=1&limit=200&offset=0').then(function (r) {
      const items = (r && r.items) || []
      setLibrary({
        categories: (r && r.categories) || [],
        labels: (r && r.labels) || {},
        entries: groupLibraryItems(items),
        total: Number(r && r.total) || items.length,
        loaded: items.length,
      })
    }).catch(function (e) { showToast('读取素材库失败：' + String(e.message || e), 'error') })
      .finally(function () { setLibLoading(false) })
  }, [showToast])

  const loadMoreLibrary = useCallback(function () {
    if (libLoadingMore || !library) return Promise.resolve()
    const offset = Number(library.loaded) || 0
    setLibLoadingMore(true)
    return apiGet('/library?summary=1&limit=200&offset=' + offset).then(function (r) {
      const items = (r && r.items) || []
      setLibrary(function (prev) {
        if (!prev) return prev
        const existing = prev.entries || {}
        const merged = {}
        CATS.forEach(function (c) { merged[c] = (existing[c] || []).slice() })
        items.forEach(function (item) {
          if (!item || !item.category) return
          if (!merged[item.category]) merged[item.category] = []
          if (!merged[item.category].some(function (x) { return x.id === item.id })) merged[item.category].push(item)
        })
        return Object.assign({}, prev, {
          entries: merged,
          total: Number(r && r.total) || prev.total,
          loaded: (Number(prev.loaded) || 0) + items.length,
        })
      })
    }).catch(function (e) { showToast('加载更多素材失败：' + String(e.message || e), 'error') })
      .finally(function () { setLibLoadingMore(false) })
  }, [library, libLoadingMore, showToast])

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

  const loadAll = useCallback(function () {
    setLoading(true)
    setError('')
    const f = historyFilterRef.current || {}
    const needView = !!(f.query || f.favorite)
    const seq = ++historySeqRef.current
    if (historyAbortRef.current) {
      try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    historyAbortRef.current = ctrl
    const histOpts = ctrl ? { signal: ctrl.signal } : undefined
    return Promise.all([
      apiGet('/state'),
      apiGet('/library?summary=1&limit=200&offset=0'),
      apiGet('/history?limit=30&offset=0', histOpts),
      apiGet('/roles?summary=1&limit=200'),
      needView ? apiGet(historyRequestUrl(0, 30), histOpts) : Promise.resolve(null),
      apiGet('/templates'),
      apiGet('/projects'),
    ])
      .then(function (arr) {
        const st = arr[0]
        setState(st)
        setTemplates((arr[5] && Array.isArray(arr[5].items)) ? arr[5].items : [])
        setProjects((arr[6] && Array.isArray(arr[6].items)) ? arr[6].items : [])
        const libPage = arr[1] || {}
        const libItems = libPage.items || []
        setLibrary({
          categories: libPage.categories || [],
          labels: libPage.labels || {},
          entries: groupLibraryItems(libItems),
          total: Number(libPage.total) || libItems.length,
          loaded: libItems.length,
        })
        const base = arr[2] || { items: [], total: 0 }
        if (seq === historySeqRef.current) {
          setHistory(base.items || [])
          const view = arr[4] || base
          setHistoryView(view.items || [])
          setHistoryTotal(view.total || 0)
          setHistoryMore(!!(view.items && view.items.length === 30 && (view.total || 0) > view.items.length))
        }
        const rolePage = arr[3] || {}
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
        if (!isAbortError(e)) setError(String(e.message || e))
      })
      .finally(function () { setLoading(false) })
  }, [historyRequestUrl])

  useEffect(function () { loadAll() }, [loadAll])

  // 恢复当前会话的工作台上下文；在恢复完成前不把默认空表单写回 Host，避免覆盖。
  useEffect(function () {
    let alive = true
    setContextReady(false)
    contextDraftRevRef.current = 0
    if (!activeSessionId) {
      setContextReady(true)
      return function () { alive = false }
    }
    const apply = function (ctx) {
      if (!ctx || typeof ctx !== 'object') return
      if (typeof ctx.prompt === 'string' && ctx.prompt) setPrompt(ctx.prompt)
      if (typeof ctx.style === 'string') setStyle(ctx.style)
      if (ctx.aspect && ASPECTS.indexOf(ctx.aspect) >= 0) setAspect(ctx.aspect)
      if (ctx.resolution && RESOLUTIONS.indexOf(ctx.resolution) >= 0) setResolution(ctx.resolution)
      if (Number(ctx.count) > 0) setCount(Math.max(1, Math.min(4, Number(ctx.count))))
      if (typeof ctx.transparent === 'boolean') setTransparent(ctx.transparent)
      if (typeof ctx.projectId === 'string') setProjectId(ctx.projectId)
      if (ctx.requirement) {
        setRequirementEdits(function (prev) { return Object.assign({}, prev, { [ctx.mode || effectiveMode]: String(ctx.requirement) }) })
      }
      if (typeof ctx.mode === 'string' && ctx.mode && FALLBACK_MODES[ctx.mode]) setMode(ctx.mode)
      if (Array.isArray(ctx.selectedRoleIds) && ctx.selectedRoleIds.length) pendingRoleIdsRef.current = ctx.selectedRoleIds.slice()
      contextDraftRevRef.current = Number(ctx.draftRevision) || 0
    }
    const cached = sessionContextStore.get(activeSessionId)
    if (cached) {
      apply(cached)
      setContextReady(true)
      return function () { alive = false }
    }
    if (!state) return function () { alive = false }
    apiGet('/context?session=' + encodeURIComponent(activeSessionId)).then(function (r) {
      if (!alive) return
      const ctx = r && r.context
      if (ctx && ctx.updatedAt) {
        sessionContextStore.set(activeSessionId, ctx)
        apply(ctx)
      }
      setContextReady(true)
    }).catch(function () {
      if (alive) setContextReady(true)
    })
    return function () { alive = false }
  }, [activeSessionId, state])

  // Agent 通过 workbench_draft_update 修改草稿后，前端轮询当前会话上下文并实时应用。
  useEffect(function () {
    if (!activeSessionId || !contextReady) return undefined
    let alive = true
    async function poll() {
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
    const timer = setInterval(poll, 1500)
    return function () { alive = false; clearInterval(timer) }
  }, [activeSessionId, contextReady, roles, effectiveMode, maxRefs, aspects, resolutions, showToast])

  // 历史搜索/收藏筛选（防抖）；筛选变化后由服务端返回匹配结果。
  useEffect(function () {
    historyFilterRef.current = { query: String(historyQuery || '').trim(), favorite: !!historyFavOnly }
    if (!historyFilterReady.current) { historyFilterReady.current = true; return }
    const timer = setTimeout(function () { refreshHistory() }, 250)
    return function () { clearTimeout(timer) }
  }, [historyQuery, historyFavOnly, refreshHistory])

  // 当前模式槽位不存在时，自动选中第一个槽位
  useEffect(function () {
    const list = (modeDef && modeDef.slots) || []
    if (list.indexOf(targetSlot) < 0) setTargetSlot(list[0] || 'extra')
  }, [modeDef, targetSlot])

  // 组装预览（防抖）
  const composePayload = useMemo(function () {
    return JSON.stringify({
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: projectId,
      aspect: aspect,
      refs: activeRefs.map(refPayload),
    })
  }, [effectiveMode, prompt, requirement, style, projectId, aspect, activeRefs])

  useEffect(function () {
    let alive = true
    let controller = null
    setComposeError('')
    const timer = setTimeout(function () {
      controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      setComposeLoading(true)
      apiPost('/compose', JSON.parse(composePayload), controller ? { signal: controller.signal } : undefined).then(function (r) {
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
  }, [composePayload])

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

  // 把当前创作台状态同步给 Host，供 Agent 的 workbench_context 工具读取
  useEffect(function () {
    if (!contextReady) return undefined
    if (workspace !== 'create' && workspace !== 'assets') return undefined
    const timer = setTimeout(function () {
      if (workspace === 'assets') {
        syncWorkbenchContext({ workspace: 'assets' }, activeSessionId)
        return
      }
      const latest = history && history[0]
      const selectedRoleIds = []
      SLOT_ORDER.forEach(function (s) {
        (slots[s] || []).forEach(function (r) {
          if (r && r.type === 'role' && r.roleId && selectedRoleIds.indexOf(r.roleId) < 0) selectedRoleIds.push(r.roleId)
        })
      })
      syncWorkbenchContext({
        workspace: 'create',
        mode: effectiveMode,
        prompt: prompt,
        requirement: requirement,
        style: style,
        projectId: projectId,
        aspect: aspect,
        resolution: resolution,
        count: count,
        transparent: transparent,
        selectedRoleIds: selectedRoleIds,
        refs: activeRefs.map(function (r) {
          return {
            type: r.type, role: r.role, label: r.label || r.name || '', description: r.description || '',
            name: r.name || '', category: r.category || '', id: r.id || '',
            historyId: r.historyId || '', roleId: r.roleId || '', refId: r.refId || '',
            roleName: r.roleName || '', roleMain: typeof r.roleMain === 'boolean' ? r.roleMain : undefined,
          }
        }),
        recentResult: latest ? { id: latest.id, prompt: latest.prompt || '', model: latest.model || '', files: latest.files || [] } : null,
      }, activeSessionId)
    }, 350)
    return function () { clearTimeout(timer) }
  }, [workspace, effectiveMode, prompt, requirement, style, projectId, aspect, resolution, count, transparent, slots, activeRefs, history, activeSessionId, contextReady])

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

  function restoreRolePlan(modeId, opts) {
    const o = opts || {}
    const targetMode = modeId || effectiveMode
    const saved = rolePlansRef.current && rolePlansRef.current[targetMode]
    if (!saved || !saved.length) {
      if (!o.silent) showToast('当前模式没有保存的角色参考方案', 'info')
      return null
    }
    const prevSlots = slotsRef.current || slots
    const def = targetMode === effectiveMode ? modeDef : findModeDef(modes, targetMode)
    const next = applyRolePlanToSlots(prevSlots, saved, roles, def, maxRefs)
    const wanted = saved.reduce(function (n, entry) { return n + (Array.isArray(entry.refIds) ? entry.refIds.length : 0) }, 0)
    const applied = SLOT_ORDER.reduce(function (n, s) {
      return n + (next[s] || []).filter(function (x) { return x && x.type === 'role' }).length
    }, 0)
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(targetMode, next)
    const list = def.slots || []
    const reqs = def.required || []
    const missing = reqs.find(function (s) { return !(next[s] && next[s].length) })
    setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || 'extra')
    if (!o.silent) {
      if (applied > 0) {
        showToast('已恢复上次角色参考方案（' + applied + ' 张' + (applied < wanted ? '，已跳过失效角色 / 参考图' : '') + '）', 'success')
      } else {
        showToast('上次角色参考方案里的角色或参考图已失效', 'info')
      }
    }
    return next
  }

  function saveRolePlanForMode(modeId, nextSlots) {
    const plans = Object.assign({}, rolePlansRef.current || {})
    const plan = captureRolePlanFromSlots(nextSlots)
    if (plan.length) plans[modeId] = plan
    else delete plans[modeId]
    rolePlansRef.current = plans
    writeStoredRolePlans(activeSessionId, plans)
  }

  function commitRoleSlots(updater, modeId) {
    const prev = slotsRef.current || slots
    const next = updater(prev)
    if (!next || next === prev) return prev
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode(modeId || effectiveMode, next)
    return next
  }

  function applySelectedRoleIds(ids) {
    if (!roles || !roles.length) return
    const prev = slotsRef.current || slots
    let next = {}
    SLOT_ORDER.forEach(function (s) {
      next[s] = (prev[s] || []).filter(function (x) { return !x || x.type !== 'role' })
    })
    const wanted = Array.isArray(ids) ? ids : []
    for (let i = 0; i < wanted.length; i++) {
      const role = roles.find(function (r) { return r.id === wanted[i] })
      if (!role) continue
      const available = Math.max(0, maxRefs - countRefsInSlots(next))
      if (available <= 0) break
      let picks = smartRoleRefsClient(role, effectiveMode)
      if (!picks.length) continue
      picks = picks.slice(0, available)
      const slot = roleSlotOf(role.id, next)
      const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, slot) })
      next = normalizeRoleMainInSlots(insertRoleItemsInSlots(next, role.id, slot, items))
    }
    commitRoleSlots(function () { return next })
  }

  function applyAgentDraft(ctx) {
    if (!ctx || typeof ctx !== 'object') return
    const nextMode = ctx.mode && FALLBACK_MODES[ctx.mode] ? ctx.mode : effectiveMode
    if (nextMode !== effectiveMode) {
      setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
      setEditKind('edit')
      setMode(nextMode)
    }
    if (typeof ctx.prompt === 'string') setPrompt(ctx.prompt)
    if (typeof ctx.requirement === 'string') {
      setRequirementEdits(function (prev) { return Object.assign({}, prev, { [nextMode]: ctx.requirement }) })
    }
    if (typeof ctx.style === 'string') setStyle(ctx.style)
    if (ctx.aspect && aspects.indexOf(ctx.aspect) >= 0) setAspect(ctx.aspect)
    if (ctx.resolution && resolutions.indexOf(ctx.resolution) >= 0) setResolution(ctx.resolution)
    if (Number(ctx.count) > 0) setCount(Math.max(1, Math.min(4, Number(ctx.count))))
    if (typeof ctx.transparent === 'boolean') setTransparent(ctx.transparent)
    if (typeof ctx.projectId === 'string') setProjectId(ctx.projectId)
    if (Array.isArray(ctx.selectedRoleIds)) applySelectedRoleIds(ctx.selectedRoleIds)
    showToast('DSH Agent 已更新工作台草稿，请确认后生成', 'info')
  }

  function prepareRoleSlotsForMode(modeId, def, prevSlots) {
    if (!roles || !roles.length) return prevSlots
    const currentPlan = captureRolePlanFromSlots(prevSlots)
    const saved = rolePlansRef.current && rolePlansRef.current[modeId]
    let plan = Array.isArray(saved) && saved.length ? saved : null
    if (!plan) {
      if (!currentPlan.length) return prevSlots
      plan = buildSmartRolePlanFromSlots(prevSlots, roles, modeId)
    }
    if (!plan || !plan.length) return prevSlots
    let next = applyRolePlanToSlots(prevSlots, plan, roles, def, maxRefs)
    const hasRole = SLOT_ORDER.some(function (s) {
      return (next[s] || []).some(function (x) { return x && x.type === 'role' })
    })
    if (!hasRole && currentPlan.length) {
      const fallback = buildSmartRolePlanFromSlots(prevSlots, roles, modeId)
      if (fallback.length) next = applyRolePlanToSlots(prevSlots, fallback, roles, def, maxRefs)
    }
    return next
  }

  function switchMode(nextId) {
    if (nextId === mode) {
      if (nextId === 'edit' && editKind !== 'edit') {
        const prevSlots = slotsRef.current || slots
        saveRolePlanForMode(effectiveMode, prevSlots)
        const editDef = findModeDef(modes, 'edit')
        const nextSlots = prepareRoleSlotsForMode('edit', editDef, prevSlots)
        setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
        setEditKind('edit')
        setPrompt(drafts.edit !== undefined ? drafts.edit : (editDef.prompt || ''))
        setStyle('')
        if (nextSlots !== prevSlots) {
          slotsRef.current = nextSlots
          setSlots(nextSlots)
          saveRolePlanForMode('edit', nextSlots)
        }
        const list = editDef.slots || []
        const reqs = editDef.required || []
        const missing = reqs.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
        setTargetSlot(missing || (editDef.requiredAny || [])[0] || list[0] || 'extra')
      }
      return
    }
    const prevSlots = slotsRef.current || slots
    saveRolePlanForMode(effectiveMode, prevSlots)
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    const def = findModeDef(modes, nextId)
    const nextSlots = prepareRoleSlotsForMode(nextId, def, prevSlots)
    if (nextSlots !== prevSlots) {
      slotsRef.current = nextSlots
      setSlots(nextSlots)
      saveRolePlanForMode(nextId, nextSlots)
    }
    setEditKind('edit')
    setMode(nextId)
    setPrompt(drafts[nextId] !== undefined ? drafts[nextId] : (def.prompt || ''))
    setStyle('')
    const list = def.slots || []
    const reqs = def.required || []
    const missing = reqs.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
    setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || 'extra')
  }

  function switchEditKind(nextKind) {
    if (nextKind === editKind) return
    const prevSlots = slotsRef.current || slots
    saveRolePlanForMode(effectiveMode, prevSlots)
    const nextMode = nextKind === 'style' ? 'style' : 'edit'
    const nextDef = findModeDef(modes, nextMode)
    const nextSlots = prepareRoleSlotsForMode(nextMode, nextDef, prevSlots)
    if (nextSlots !== prevSlots) {
      slotsRef.current = nextSlots
      setSlots(nextSlots)
      saveRolePlanForMode(nextMode, nextSlots)
    }
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    setEditKind(nextKind)
    setPrompt(drafts[nextMode] !== undefined ? drafts[nextMode] : (nextDef.prompt || ''))
    setStyle('')
  }

  function addRef(slot, ref) {
    const def = modeDef
    const list = def.slots || []
    const safeSlot = list.indexOf(slot) >= 0 ? slot : (list[0] || 'extra')
    function advanceToMissingRequired(nextSlots) {
      const reqs = def.required || []
      for (let i = 0; i < reqs.length; i++) {
        if (!(nextSlots[reqs[i]] && nextSlots[reqs[i]].length)) {
          const nextTarget = reqs[i]
          setTimeout(function () { setTargetSlot(nextTarget) }, 0)
          break
        }
      }
      return nextSlots
    }
    setSlots(function (prev) {
      if (safeSlot === 'base') {
        const next = Object.assign({}, prev)
        const old = (prev.base || [])[0]
        if (old && old.type === 'role' && ref.type !== 'role' && list.indexOf('character') >= 0) {
          next.character = [Object.assign({}, old, { role: 'character' })]
        }
        next.base = [Object.assign({}, ref, { role: 'base' })]
        return advanceToMissingRequired(next)
      }
      const current = prev[safeSlot] || []
      const existing = current.findIndex(function (x) { return x.uid === ref.uid })
      if (existing >= 0) {
        const next = current.slice()
        next.splice(existing, 1)
        return Object.assign({}, prev, { [safeSlot]: next })
      }
      const total = activeRefsOf(prev, def).length
      if (total >= maxRefs) {
        setTimeout(function () { showToast('参考图最多 ' + maxRefs + ' 张', 'error') }, 0)
        return prev
      }
      return advanceToMissingRequired(Object.assign({}, prev, { [safeSlot]: current.concat([Object.assign({}, ref, { role: safeSlot })]) }))
    })
  }

  function removeRef(slot, uid) {
    setSlots(function (prev) {
      const current = prev[slot] || []
      return Object.assign({}, prev, { [slot]: current.filter(function (x) { return x.uid !== uid }) })
    })
  }

  function roleRefsForSlots(role, slot, modeId) {
    if (!role) return []
    const picks = smartRoleRefsClient(role, modeId || effectiveMode)
    return picks.slice(0, Math.max(1, maxRefs || 10)).map(function (ref) {
      return roleRefToSlotItem(role, ref, slot)
    })
  }

  function roleSlotOf(roleId, slotMap) {
    const map = slotMap || slotsRef.current || slots
    const list = modeDef.slots || []
    for (let i = 0; i < SLOT_ORDER.length; i++) {
      const slot = SLOT_ORDER[i]
      if (list.indexOf(slot) < 0) continue
      if ((map[slot] || []).some(function (r) { return r && r.type === 'role' && r.roleId === roleId })) return slot
    }
    if (list.indexOf('character') >= 0) return 'character'
    return (targetSlot && list.indexOf(targetSlot) >= 0) ? targetSlot : (list[0] || 'extra')
  }

  function roleAssociated(slotMap, roleId) {
    return SLOT_ORDER.some(function (s) {
      return (slotMap[s] || []).some(function (x) { return x && x.type === 'role' && x.roleId === roleId })
    })
  }

  function countRefsInSlots(slotMap) {
    return SLOT_ORDER.reduce(function (n, s) { return n + ((slotMap[s] || []).length) }, 0)
  }

  function toggleRoleRef(roleId, ref) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    if (!role || !ref || !ref.id) return
    const prev = slotsRef.current || slots
    const exists = SLOT_ORDER.some(function (s) {
      return (prev[s] || []).some(function (x) { return x && x.type === 'role' && x.roleId === roleId && x.refId === ref.id })
    })
    if (exists) {
      const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ref.id))
      const still = roleAssociated(next, roleId)
      commitRoleSlots(function () { return next })
      if (!still) showToast('已取消角色「' + role.name + '」的关联（角色资产仍保留）', 'info')
      return
    }
    if (countRefsInSlots(prev) >= maxRefs) {
      showToast('参考图最多 ' + maxRefs + ' 张，请先移除其他参考或关闭部分勾选', 'error')
      return
    }
    const slot = roleSlotOf(roleId, prev)
    const item = roleRefToSlotItem(role, ref, slot)
    const next = normalizeRoleMainInSlots(appendRoleItemToSlots(prev, roleId, slot, item))
    commitRoleSlots(function () { return next })
  }

  function applyRoleSelection(roleId, selection) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    if (!role) return
    const prev = slotsRef.current || slots
    const slot = roleSlotOf(roleId, prev)
    const all = sortedRoleRefsClient(role)
    if (!all.length) return
    let chosen = selection === 'all' ? all.slice() : smartRoleRefsClient(role, modeDef.id || effectiveMode)
    const currentRoleTotal = SLOT_ORDER.reduce(function (n, s) {
      return n + (prev[s] || []).filter(function (x) { return x && x.type === 'role' && x.roleId === roleId }).length
    }, 0)
    const total = countRefsInSlots(prev)
    const available = Math.max(0, maxRefs - (total - currentRoleTotal))
    if (available <= 0) {
      showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
      return
    }
    let truncated = false
    if (chosen.length > available) {
      chosen = chosen.slice(0, available)
      truncated = true
    }
    if (!chosen.length) return
    const items = chosen.map(function (ref) { return roleRefToSlotItem(role, ref, slot) })
    const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, slot, items))
    commitRoleSlots(function () { return next })
    if (selection === 'smart') showToast('已重置为智能推荐：启用 ' + items.length + ' / ' + all.length + ' 张角色参考', 'success')
    else showToast((truncated ? '受参考图上限限制，' : '') + '已启用 ' + items.length + ' / ' + all.length + ' 张角色参考', 'success')
  }

  function setPrimaryRole(roleId) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    const prev = slotsRef.current || slots
    if (!role || !roleAssociated(prev, roleId)) return
    const next = promoteRoleInSlots(prev, roleId, roleSlotOf(roleId, prev))
    commitRoleSlots(function () { return next })
    showToast('已把角色「' + role.name + '」设为主角', 'success')
  }

  function removeRole(roleId) {
    const role = (roles || []).find(function (r) { return r.id === roleId })
    const prev = slotsRef.current || slots
    const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ''))
    commitRoleSlots(function () { return next })
    showToast('已取消' + (role && role.name ? '角色「' + role.name + '」' : '角色') + '关联，角色库资产不受影响', 'info')
  }

  function selectRoleForMode(roleId) {
    if (!roleId) return
    const role = (roles || []).find(function (r) { return r.id === roleId })
    if (!role) return
    const prev = slotsRef.current || slots
    if (roleAssociated(prev, roleId)) {
      showToast('角色「' + role.name + '」已在当前参考中，可在角色卡中调整参考图', 'info')
      return
    }
    const total = countRefsInSlots(prev)
    const available = Math.max(0, maxRefs - total)
    if (available <= 0) {
      showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
      return
    }
    const roleSlot = roleSlotOf(roleId, prev)
    let picks = smartRoleRefsClient(role, modeDef.id || effectiveMode)
    const totalCount = Number(role.refsCount || (Array.isArray(role.refs) ? role.refs.length : picks.length)) || picks.length
    if (!picks.length) {
      showToast('角色「' + role.name + '」还没有参考图：先在角色库生成或上传参考图', 'error')
      return
    }
    let truncated = false
    if (picks.length > available) {
      picks = picks.slice(0, available)
      truncated = true
    }
    if (!picks.length) return
    const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, roleSlot) })
    const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, roleSlot, items))
    commitRoleSlots(function () { return next })
    setTargetSlot(roleSlot)
    showToast('已关联角色「' + role.name + '」，默认启用 ' + items.length + ' / ' + totalCount + ' 张' + (truncated ? '（受参考图上限限制）' : '') + '；可在角色卡中切换或继续添加角色', 'success')
  }

  function pickHistoryEntry(record, index) {
    if (!record || !record.files || !record.files[index]) {
      showToast('这条生成结果没有可用图片', 'error')
      return
    }
    const prompt = String(record.prompt || '').trim()
    const ref = {
      uid: 'history:' + record.id + ':' + index,
      type: 'history',
      historyId: record.id,
      index: index,
      name: prompt ? (prompt.length > 26 ? prompt.slice(0, 26) + '…' : prompt) : ('生成结果 ' + (index + 1)),
      label: '生成结果 ' + (index + 1),
      description: prompt,
      path: historyImagePath(record.id, index),
    }
    addRef(targetSlot, ref)
    showToast('已加入「' + slotLabel(targetSlot) + '」槽位', 'success')
  }

  function markLibraryUsed(category, id) {
    if (!category || !id) return
    apiPost('/library/' + encodeURIComponent(category) + '/' + encodeURIComponent(id) + '/use', {}).catch(function () { /* 使用记录不影响主流程 */ })
  }

  function pickEntry(entry) {
    const slot = targetSlot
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
    addRef(slot, ref)
    markLibraryUsed(entry.category, entry.id)
  }

  function useLibraryEntry(entry) {
    if (!entry) return
    const uid = 'library:' + entry.category + ':' + entry.id
    const current = slots[targetSlot] || []
    if (current.some(function (r) { return r.uid === uid })) {
      markLibraryUsed(entry.category, entry.id)
      setWorkspace('create')
      showToast('该素材已在「' + slotLabel(targetSlot) + '」槽位', 'info')
      return
    }
    pickEntry(entry)
    setWorkspace('create')
    showToast('已加入「' + slotLabel(targetSlot) + '」槽位', 'success')
  }

  async function pickGallery(item, dataUrl, fileName) {
    try {
      const r = await apiPost('/upload-ref', { name: fileName, dataUrl: dataUrl })
      const slot = targetSlot
      const ref = {
        uid: 'upload:' + r.ref.id,
        type: 'upload',
        tmpId: r.ref.id,
        name: item.title || fileName,
        label: item.title || '在线参考',
        description: galRefDescription(item),
        path: r.ref.urlPath,
        online: true,
      }
      addRef(slot, ref)
      showToast('已加入「' + slotLabel(slot) + '」槽位（在线参考仅作临时使用）', 'success')
    } catch (e) {
      showToast('添加在线参考失败：' + String(e.message || e), 'error')
    }
  }

  function startFillChat(pending) {
    if (!pending || (!String(pending.text || '').trim() && !(pending.fileSpecs && pending.fileSpecs.length))) {
      showToast('先填写提示词或添加参考图', 'error')
      return
    }
    if (typeof openConversation !== 'function') {
      showToast('当前环境无法切换对话面板，请手动复制提示词', 'error')
      return
    }
    requestFillChat(pending, openConversation)
  }

  function fillCurrentToChat() {
    const specs = activeRefs.filter(function (r) { return r.path }).map(function (r, i) {
      return { path: r.path, name: (r.role || 'ref') + '-' + (i + 1) + '-' + (r.name || 'image') }
    })
    const text = (composition && composition.fullPrompt) || prompt || ''
    startFillChat({ text: text, fileSpecs: specs })
  }

  function fillRecordToChat(record) {
    if (!record) return
    const specs = record.files && record.files[0]
      ? [{ path: historyImagePath(record.id, 0), name: 'result-' + String(record.id).slice(-8) }]
      : []
    const text = record.fullPrompt || record.apiPrompt || record.prompt || ''
    startFillChat({ text: text, fileSpecs: specs })
  }

  async function uploadFiles(files, forcedSlot) {
    const list = files || []
    if (!list.length) return
    const slot = forcedSlot || targetSlot
    setUploading(true)
    let added = 0
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i]
        if (!/^image\//.test(file.type)) { showToast('只支持图片文件', 'error'); continue }
        if (file.size > 30 * 1024 * 1024) { showToast('单张图片不能超过 30MB：' + file.name, 'error'); continue }
        try {
          const dataUrl = await prepareReferenceDataUrl(file)
          const r = await apiPost('/upload-ref', { name: file.name, dataUrl: dataUrl })
          const ref = {
            uid: 'upload:' + r.ref.id,
            type: 'upload',
            tmpId: r.ref.id,
            name: r.ref.name,
            label: r.ref.name,
            path: r.ref.urlPath,
          }
          addRef(slot, ref)
          added++
        } catch (e) {
          showToast('上传失败：' + String(e.message || e), 'error')
        }
      }
      if (added) showToast('已添加 ' + added + ' 张参考图到「' + slotLabel(slot) + '」', 'success')
    } finally { setUploading(false) }
  }

  async function generate() {
    if (job && (job.status === 'running' || job.status === 'submitting')) return
    const validation = composition && composition.validation
    if (!validation || !validation.ok) {
      showToast((validation && validation.errors && validation.errors[0]) || '请先补全提示词与必填参考图', 'error')
      return
    }
    const payload = {
      sessionId: activeSessionId,
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: projectId,
      aspect: aspect,
      resolution: resolution,
      count: count,
      background: transparent ? 'transparent' : (defaults.background || 'opaque'),
      watermark: defaults.watermark !== false,
      refs: activeRefs.map(refPayload),
    }
    setJob({ id: '', status: 'submitting', stage: '准备执行提示词…', items: [], count: count })
    try {
      const previewRes = await apiPost('/workbench/generate/preview', payload)
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setJob(null)
      genConfirm.open({
        title: '确认本次生成',
        subtitle: '请核对将发送给模型的提示词与参数，确认后才会提交任务',
        preview: previewRes.preview,
        confirmToken: previewRes.confirmToken,
        confirmLabel: payload.count > 1 ? '确认并生成 ' + payload.count + ' 张' : '确认并生成',
        onCancel: function () { setJob(null); taskStore.set('create', null) },
        onConfirm: async function (token) {
          setJob({ id: '', status: 'submitting', stage: '提交任务…', items: [], count: payload.count })
          try {
            const r = await apiPost('/workbench/generate', Object.assign({}, payload, { confirmToken: token }))
            if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: payload.count, savedAt: Date.now() })
            const nextJob = { id: r.jobId, status: 'running', stage: '准备中…', items: [], count: payload.count }
            setJob(nextJob)
            taskStore.set('create', { id: r.jobId, status: 'running', stage: '准备中…', count: payload.count, sessionId: activeSessionId })
          } catch (e) {
            setJob(null)
            taskStore.set('create', null)
            throw e
          }
        },
      })
    } catch (e) {
      setJob(null)
      taskStore.set('create', null)
      showToast('准备生成失败：' + String(e.message || e), 'error')
    }
  }

  async function cancel() {
    if (!job || !job.id) return
    try {
      await apiPost('/job/cancel', { id: job.id })
      showToast('已请求取消', 'info')
    } catch (e) { showToast(String(e.message || e), 'error') }
  }

  // 恢复上次未完成的任务（刷新页面 / 关闭面板后重新打开）
  useEffect(function () {
    const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId))
    if (saved && saved.jobId) {
      const restored = { id: saved.jobId, status: 'running', stage: '恢复进度…', items: [], count: saved.count || 1 }
      setJob(restored)
      taskStore.set('create', { id: saved.jobId, status: 'running', stage: '恢复进度…', count: saved.count || 1, sessionId: activeSessionId })
    }
    const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId))
    if (savedRole && savedRole.jobId) {
      taskStore.set('role', {
        id: savedRole.jobId, kind: savedRole.kind, roleId: savedRole.roleId || '',
        status: 'running', stage: '角色任务进行中…',
      })
    }
  }, [activeSessionId])

  // 轮询任务：404/连续失败停止并收敛，卸载或切走时静默停止。
  useEffect(function () {
    if (!job || !job.id || job.status !== 'running') return
    let alive = true
    let timer = null
    let failures = 0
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
      setJob(j)
      taskStore.set('create', { id: j.id, status: j.status, stage: j.stage || '', count: j.count, sessionId: j.sessionId || activeSessionId })
      if (j.status !== 'running') {
        writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null)
        taskStore.set('create', null)
        refreshHistory()
        const f = historyFilterRef.current || {}
        if (f.query || f.favorite) refreshRecentHistory()
        if (j.status === 'done' && activeShotId && projectId) {
          const hit = Array.isArray(j.items) ? j.items.find(function (it) { return it && it.historyId }) : null
          const hid = hit && hit.historyId ? String(hit.historyId) : ''
          if (hid) {
            apiPut('/projects/' + encodeURIComponent(projectId) + '/shots/' + encodeURIComponent(activeShotId), { historyId: hid, status: 'done' })
              .then(function (r) {
                if (r && r.project) {
                  setProjects(function (prev) { return prev.map(function (p) { return p.id === r.project.id ? r.project : p }) })
                  showToast('生成结果已回填到分镜镜头', 'success')
                }
              }).catch(function () { /* 回填失败不影响生成结果 */ })
          }
          setActiveShotId('')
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

  function reuseRecord(record) {
    if (!record || !record.files || !record.files[0]) return
    if (mode !== 'edit' || editKind !== 'edit') {
      setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
      const def = findModeDef(modes, 'edit')
      setEditKind('edit')
      setMode('edit')
      setPrompt(drafts.edit !== undefined ? drafts.edit : (def.prompt || ''))
      setStyle('')
    }
    const ref = {
      uid: 'history:' + record.id + ':0',
      type: 'history',
      historyId: record.id,
      index: 0,
      name: '上一轮生成结果',
      label: '上一轮结果',
      path: historyImagePath(record.id, 0),
    }
    setSlots(function (prev) { return Object.assign({}, prev, { base: [Object.assign({}, ref, { role: 'base' })] }) })
    setTargetSlot('base')
    showToast('已放入「原图」槽位，可以继续修改', 'success')
  }

  function patchHistoryRecord(id, patch) {
    setHistoryView(function (prev) { return prev.map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x }) })
    setHistory(function (prev) { return prev.map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x }) })
  }

  async function runImageReview(record, force) {
    if (!record) return
    if (!force && record.review) {
      setReviewState({ record: record, busy: false, result: record.review, error: '' })
      return
    }
    setReviewState({ record: record, busy: true, result: record.review || null, error: '' })
    try {
      const roleGroups = roleUsageOfRecord(record)
      const main = roleGroups.find(function (g) { return g.main }) || roleGroups[0]
      const r = await apiPost('/history/' + encodeURIComponent(record.id) + '/review', {
        roleId: main && main.roleId ? main.roleId : '',
        projectId: projectId || '',
      })
      const review = r && r.review
      if (review) patchHistoryRecord(record.id, { review: review })
      setReviewState({ record: Object.assign({}, record, review ? { review: review } : {}), busy: false, result: review, error: '' })
      showToast('AI 评图完成', 'success')
    } catch (e) {
      setReviewState(function (prev) { return prev ? Object.assign({}, prev, { busy: false, error: String((e && e.message) || e) }) : prev })
    }
  }

  function openImageReview(record) {
    if (!record) return
    if (record.review) {
      setReviewState({ record: record, busy: false, result: record.review, error: '' })
      return
    }
    runImageReview(record, true)
  }

  function applyReviewPrompt(text) {
    const next = String(text || '').trim()
    if (!next) return
    setPrompt(next)
    setReviewState(null)
    setWorkspace('create')
    showToast('已把 AI 建议提示词填入工作台，可继续编辑后生成', 'success')
  }

  function sourceOfRef(ref) {
    const r = ref || {}
    if (r.type === 'upload' || r.tmpId) return { tmpId: r.tmpId, name: r.name || r.label || '参考图' }
    if (r.type === 'library') return { category: r.category, id: r.id, file: r.file || '', name: r.name || r.label || '参考图' }
    if (r.type === 'history') return { historyId: r.historyId, index: r.index || 0, name: r.name || r.label || '生成结果' }
    if (r.type === 'role') return { roleId: r.roleId, refId: r.refId, name: r.name || r.label || '角色参考' }
    if (r.dataUrl) return { dataUrl: r.dataUrl, name: r.name || r.label || '参考图' }
    return null
  }

  async function runReferenceAnalyze(ref) {
    if (!ref) return
    const source = sourceOfRef(ref)
    if (!source) { showToast('这个参考图来源暂不支持 AI 理解', 'error'); return }
    setRefAnalyzeState({ ref: ref, busy: true, result: null, error: '', saving: false })
    try {
      const r = await apiPost('/reference/analyze', {
        source: source,
        prompt: prompt,
        mode: effectiveMode,
        projectId: projectId || '',
        name: ref.name || ref.label || '',
      })
      setRefAnalyzeState(function (prev) {
        if (!prev || prev.ref !== ref) return prev
        return Object.assign({}, prev, { busy: false, result: r.analysis, error: '' })
      })
    } catch (e) {
      setRefAnalyzeState(function (prev) {
        if (!prev || prev.ref !== ref) return prev
        return Object.assign({}, prev, { busy: false, error: String((e && e.message) || e) })
      })
    }
  }

  function applyRefAnalysisPrompt(analysis) {
    if (!analysis || !analysis.suggestedPrompt) return
    setPrompt(analysis.suggestedPrompt)
    setRefAnalyzeState(null)
    setWorkspace('create')
    showToast('已将参考图分析结果填入提示词', 'success')
  }

  function applyRefAnalysisSettings(analysis) {
    if (!analysis) return
    if (analysis.suggestedMode && FALLBACK_MODES[analysis.suggestedMode]) switchMode(analysis.suggestedMode)
    if (analysis.suggestedStyle) setStyle(analysis.suggestedStyle)
    if (analysis.suggestedSlot && SLOT_ORDER.indexOf(analysis.suggestedSlot) >= 0) setTargetSlot(analysis.suggestedSlot)
    setRefAnalyzeState(null)
    showToast('已应用参考图建议的模式 / 画风 / 槽位', 'success')
  }

  async function saveRefAnalysisAsset(saveAs) {
    const stateNow = refAnalyzeState
    if (!stateNow || !stateNow.ref || !saveAs) return
    const source = sourceOfRef(stateNow.ref)
    if (!source) return
    setRefAnalyzeState(function (prev) { return prev ? Object.assign({}, prev, { saving: true }) : prev })
    try {
      const r = await apiPost('/reference/save-asset', {
        source: source,
        category: saveAs.category,
        name: saveAs.name,
        description: saveAs.description,
        tags: stateNow.result && stateNow.result.tags,
      })
      setRefAnalyzeState(function (prev) { return prev ? Object.assign({}, prev, { saving: false }) : prev })
      refreshLibrary()
      showToast('已保存到素材库：' + ((r && r.entry && r.entry.name) || saveAs.name || ''), 'success')
    } catch (e) {
      setRefAnalyzeState(function (prev) { return prev ? Object.assign({}, prev, { saving: false, error: String((e && e.message) || e) }) : prev })
      showToast('保存素材失败：' + String((e && e.message) || e), 'error')
    }
  }

  function selectProject(id) {
    setProjectId(id || '')
  }

  function handleProjectsChanged(items, focus) {
    const list = Array.isArray(items) ? items : []
    setProjects(list)
    if (focus) setProjectId(focus.id)
    if (projectId && !list.some(function (p) { return p.id === projectId })) setProjectId('')
  }

  function handleProjectDeleted(id) {
    if (projectId === id) setProjectId('')
    setActiveShotId('')
  }

  function applyProjectShot(project, shot) {
    if (!project || !shot) return
    const targetMode = shot.mode && FALLBACK_MODES[shot.mode] ? shot.mode : 'free'
    if (targetMode !== effectiveMode || (targetMode === 'edit' && editKind !== 'edit')) switchMode(targetMode)
    setPrompt(shot.prompt || shot.description || shot.title || '')
    if (shot.requirement !== undefined) {
      setRequirementEdits(function (prev) { return Object.assign({}, prev, { [targetMode]: shot.requirement || '' }) })
    }
    if (shot.aspect && aspects.indexOf(shot.aspect) >= 0) setAspect(shot.aspect)
    if (shot.resolution && resolutions.indexOf(shot.resolution) >= 0) setResolution(shot.resolution)
    setStyle(shot.style || '')
    setProjectId(project.id)
    setActiveShotId(shot.id)
    setWorkspace('create')
    showToast('已载入镜头「' + (shot.title || '未命名镜头') + '」，生成后会回填到分镜', 'success')
  }

  async function toggleHistoryFavorite(record) {
    if (!record) return
    try {
      const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/favorite', { favorite: !record.favorite })
      const updated = res && res.record
      if (updated) {
        setHistoryView(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
        setHistory(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
        if (historyFavOnly && !updated.favorite) refreshHistory()
      } else {
        refreshHistory()
      }
      showToast(updated && updated.favorite ? '已收藏这条生成记录' : '已取消收藏', 'success')
    } catch (e) {
      showToast('操作失败：' + String(e.message || e), 'error')
    }
  }

  async function deleteHistoryRecord(record) {
    if (!record) return
    try {
      await apiDelete('/history/' + encodeURIComponent(record.id))
      setHistory(function (prev) { return prev.filter(function (x) { return x.id !== record.id }) })
      await refreshHistory()
      showToast('已删除历史记录，图片已移入回收站', 'success')
    } catch (e) {
      showToast('删除失败：' + String(e.message || e), 'error')
    }
  }

  function reuseParams(record) {
    if (!record) return
    const rawMode = record.mode === 'style' ? 'style' : (record.mode || 'free')
    const nextMode = rawMode === 'style' ? 'edit' : (FALLBACK_MODES[rawMode] ? rawMode : 'free')
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    setEditKind(rawMode === 'style' ? 'style' : 'edit')
    setMode(nextMode)
    setPrompt(record.prompt || '')
    setStyle(record.style || '')
    setRequirementEdits(function (prev) {
      const next = Object.assign({}, prev)
      if (record.requirement !== undefined) next[rawMode] = record.requirement || ''
      else delete next[rawMode]
      return next
    })
    if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect)
    if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution)
    setTransparent(record.background === 'transparent' && options.supportsTransparent !== false)
    setWorkspace('create')
    showToast(record.refs && record.refs.length ? '已复用参数；参考图需要重新选择' : '已复用提示词与参数', 'success')
  }

  async function retryHistoryRecord(record) {
    if (!record) return
    if (job && (job.status === 'running' || job.status === 'submitting')) {
      showToast('已有生成任务进行中，请稍候', 'error')
      return
    }
    setJob({ id: '', status: 'submitting', stage: '准备重试提示词…', items: [], count: 1 })
    try {
      const previewRes = await apiPost('/history/' + encodeURIComponent(record.id) + '/retry/preview', { sessionId: activeSessionId })
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setJob(null)
      genConfirm.open({
        title: '确认重试任务',
        subtitle: '将使用保存的参数与提示词重新生成，请核对本次执行的提示词',
        preview: previewRes.preview,
        confirmToken: previewRes.confirmToken,
        confirmLabel: '确认重试',
        note: '重试会重新调用模型生成 1 张图片，可能产生费用。',
        onCancel: function () { setJob(null); taskStore.set('create', null) },
        onConfirm: async function (token) {
          setJob({ id: '', status: 'submitting', stage: '提交重试任务…', items: [], count: 1 })
          try {
            const r = await apiPost('/history/' + encodeURIComponent(record.id) + '/retry', { confirmToken: token, sessionId: activeSessionId })
            if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: 1, savedAt: Date.now() })
            setJob({ id: r.jobId, status: 'running', stage: '重试中…', items: [], count: 1 })
            taskStore.set('create', { id: r.jobId, status: 'running', stage: '重试中…', count: 1, sessionId: activeSessionId })
            showToast('已提交重试任务', 'info')
          } catch (e) {
            setJob(null)
            taskStore.set('create', null)
            throw e
          }
        },
      })
    } catch (e) {
      setJob(null)
      taskStore.set('create', null)
      showToast('重试准备失败：' + String((e && e.message) || e), 'error')
    }
  }

  function onSavedConfig(cfg) {
    setState(function (prev) {
      if (!prev) return prev
      const nextId = (cfg && cfg.activeProvider) || prev.providerId
      const desc = (prev.providers || []).find(function (p) { return p.id === nextId }) || {}
      const cap = desc.capabilities || {}
      const fallbackBackgrounds = cap.supportsTransparent === false
        ? ['opaque', 'auto']
        : ['opaque', 'transparent', 'auto']
      const nextOptions = Object.assign({}, prev.options || {}, {
        resolutions: Array.isArray(cap.resolutions) && cap.resolutions.length ? cap.resolutions : RESOLUTIONS,
        aspects: Array.isArray(cap.aspects) && cap.aspects.length ? cap.aspects : ASPECTS,
        outputFormats: Array.isArray(cap.outputFormats) && cap.outputFormats.length ? cap.outputFormats : ['png', 'jpeg'],
        backgrounds: Array.isArray(cap.backgrounds) && cap.backgrounds.length ? cap.backgrounds : fallbackBackgrounds,
        supportsTransparent: cap.supportsTransparent !== false,
        maxRefs: Math.max(1, Math.round(Number(cap.maxRefs) || MAX_REFS)),
        maxImagesPerRequest: Math.max(1, Math.round(Number(cap.maxImagesPerRequest) || 1)),
      })
      return Object.assign({}, prev, { config: cfg, providerId: nextId, options: nextOptions })
    })
  }

  function onStorageSaved() {
    appBlobCache.clear()
    galleryBlobCache.clear()
    loadAll()
  }

  function useRoleInCreate(role) {
    if (!role) return
    const refs = roleRefsForSlots(role, 'character', 'character')
    if (refs.length === 0) {
      showToast('角色还没有参考图：先在角色库添加参考图', 'error')
      return
    }
    const prev = slotsRef.current || slots
    saveRolePlanForMode(effectiveMode, prev)
    let next
    if (roleAssociated(prev, role.id)) {
      next = promoteRoleInSlots(prev, role.id, 'character')
    } else {
      const available = Math.max(0, maxRefs - countRefsInSlots(prev))
      if (available <= 0) {
        showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
        return
      }
      const picks = refs.slice(0, available)
      const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, 'character') })
      next = promoteRoleInSlots(insertRoleItemsInSlots(prev, role.id, 'character', items), role.id, 'character')
    }
    if (mode !== 'character') {
      setDrafts(function (prevDrafts) { return Object.assign({}, prevDrafts, { [mode]: prompt }) })
      const def = findModeDef(modes, 'character')
      setMode('character')
      setEditKind('edit')
      setPrompt(drafts.character !== undefined ? drafts.character : (def.prompt || ''))
      setStyle('')
    }
    slotsRef.current = next
    setSlots(next)
    saveRolePlanForMode('character', next)
    setTargetSlot('character')
    setWorkspace('create')
    showToast('已把角色「' + role.name + '」带入角色出演模式，当前启用 ' + refs.length + ' 张参考图', 'success')
  }

  function downloadHistoryRecord(record) {
    if (!record || !record.files || !record.files[0]) return
    const link = document.createElement('a')
    link.href = historyImagePath(record.id, 0)
    link.download = `dsh-image-${String(record.id).slice(-12)}${resultFileExt(record)}`
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  function compareHistoryRecord(record) {
    if (!record) return
    if (!compareA) {
      setCompareA(record)
      showToast('已选择 A，再点另一条结果的「对比」开始对比', 'info')
      return
    }
    if (compareA.id === record.id) {
      setCompareA(null)
      showToast('已取消对比选择', 'info')
      return
    }
    setCompareB(record)
  }

  function closeCompare() {
    setCompareA(null)
    setCompareB(null)
  }

  function handleAssetSaved() {
    refreshLibrary()
  }

  function handleRoleRefSaved(role) {
    if (role) applyRoleMutation({ role: role })
  }

  async function adoptHistoryBaseline(record, roleId, defaults) {
    if (!record || !roleId || baselineBusyRef.current) return
    baselineBusyRef.current = true
    try {
      const d = defaults || baselineDefaultsForRecord(record)
      const label = String(d.label || '基准参考').slice(0, 80)
      const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/refs/from-history', {
        historyId: record.id,
        index: 0,
        name: label,
        label: label,
        refRole: d.refRole || '参考图',
        primary: true,
        source: 'history',
        note: '从生成结果采纳为角色基准',
      })
      if (res && res.role) {
        applyRoleMutation({ role: res.role })
        showToast('已设为角色「' + (res.role.name || '') + '」的新基准', 'success')
      }
    } catch (e) {
      showToast('设为角色基准失败：' + String((e && e.message) || e), 'error')
    } finally { baselineBusyRef.current = false }
  }

  function setHistoryAsBaseline(record) {
    if (!record) return
    const groups = roleUsageOfRecord(record)
    const mainGroup = groups.find(function (g) { return g.main }) || groups[0]
    const defaults = baselineDefaultsForRecord(record)
    if (groups.length === 1 && mainGroup && mainGroup.roleId) {
      adoptHistoryBaseline(record, mainGroup.roleId, defaults)
      return
    }
    setRoleRefTarget({
      record: record,
      mode: 'baseline',
      defaultRoleId: mainGroup && mainGroup.roleId,
      defaultRefRole: defaults.refRole,
      defaultLabel: defaults.label,
    })
  }

  function applyTemplate(tpl) {
    if (!tpl) return
    const rawMode = tpl.mode === 'style' ? 'style' : (tpl.mode || 'free')
    const nextMode = rawMode === 'style' ? 'edit' : (FALLBACK_MODES[rawMode] ? rawMode : 'free')
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    setEditKind(rawMode === 'style' ? 'style' : 'edit')
    setMode(nextMode)
    setPrompt(tpl.prompt || '')
    setStyle(tpl.style || '')
    if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect)
    if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution)
    setWorkspace('create')
    showToast('已应用模板「' + (tpl.name || '未命名模板') + '」', 'success')
  }

  function openSaveTemplate() {
    if (!String(prompt || '').trim()) {
      showToast('先填写提示词再保存模板', 'error')
      return
    }
    setTemplateDraft({
      name: String(prompt || '').trim().slice(0, 30),
      mode: effectiveMode,
      prompt: String(prompt || '').trim(),
      style: style || '',
      aspect: aspect || '',
      resolution: resolution || '',
    })
  }

  async function saveTemplateDraft(draft) {
    try {
      const r = await apiPost('/templates', draft)
      if (r && Array.isArray(r.items)) setTemplates(r.items)
      else if (r && r.template) setTemplates(function (prev) { return [r.template].concat(prev) })
      showToast('提示词模板已保存', 'success')
    } catch (e) {
      showToast('保存模板失败：' + String((e && e.message) || e), 'error')
      throw e
    }
  }

  async function toggleTemplateFavorite(tpl) {
    if (!tpl) return
    try {
      const r = await apiPost('/templates/' + encodeURIComponent(tpl.id) + '/favorite', { favorite: !tpl.favorite })
      if (r && Array.isArray(r.items)) setTemplates(r.items)
      else setTemplates(function (prev) { return prev.map(function (x) { return x.id === tpl.id ? Object.assign({}, x, { favorite: !tpl.favorite }) : x }) })
      showToast(tpl.favorite ? '已取消收藏模板' : '已收藏模板', 'success')
    } catch (e) { showToast('收藏模板失败：' + String((e && e.message) || e), 'error') }
  }

  async function deleteTemplate(tpl) {
    if (!tpl) return
    try {
      const r = await apiDelete('/templates/' + encodeURIComponent(tpl.id))
      if (r && Array.isArray(r.items)) setTemplates(r.items)
      else setTemplates(function (prev) { return prev.filter(function (x) { return x.id !== tpl.id }) })
      showToast('已删除模板「' + (tpl.name || '未命名模板') + '」', 'success')
    } catch (e) { showToast('删除模板失败：' + String((e && e.message) || e), 'error') }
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
      refreshJobs()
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
  const stablePickEntry = useStableCallback(pickEntry)
  const stableUseLibraryEntry = useStableCallback(useLibraryEntry)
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
  const stableGenerate = useStableCallback(generate)
  const stableCancel = useStableCallback(cancel)
  const stableFillCurrentToChat = useStableCallback(fillCurrentToChat)
  const stableFillRecordToChat = useStableCallback(fillRecordToChat)
  const stableReuseRecord = useStableCallback(reuseRecord)
  const stableToggleFavorite = useStableCallback(toggleHistoryFavorite)
  const stableDeleteHistory = useStableCallback(deleteHistoryRecord)
  const stableReuseParams = useStableCallback(reuseParams)
  const stableRetryHistory = useStableCallback(retryHistoryRecord)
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

  const stableAnalyzeRef = useStableCallback(function (_slot, ref) { runReferenceAnalyze(ref) })
  const stableOpenReview = useStableCallback(function (record) { openImageReview(record) })
  const stableSelectProject = useStableCallback(function (id) { selectProject(id) })
  const stableOpenProjectModal = useStableCallback(function () { setShowProjectModal(true) })
  const stableApplyProjectShot = useStableCallback(function (project, shot) { applyProjectShot(project, shot) })
  const stableAssistPrompt = useStableCallback(function (iteration, goal) {
    return apiPost('/prompt/assist', {
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: projectId,
      aspect: aspect,
      resolution: resolution,
      recentResult: latestResultPrompt(),
      refs: buildAssistRefs(),
      iteration: iteration || 0,
      goal: goal || '',
    })
  })

  const stableCreativeChat = useStableCallback(function (messages) {
    return apiPost('/creative/chat', {
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: projectId,
      aspect: aspect,
      resolution: resolution,
      recentResult: latestResultPrompt(),
      refs: buildAssistRefs(),
      messages: Array.isArray(messages) ? messages : [],
    })
  })
  const stableOnShelfError = useStableCallback(function (message) { showToast(message, 'error') })
  const stableOnOpenImage = useStableCallback(function (path, caption) { setLightbox({ path: path, caption: caption }) })
  const stableCloseConfig = useStableCallback(function () { setShowConfig(false) })
  const stableOnRoleCreated = useStableCallback(function () { refreshRoles() })
  const stableOnRoleMutation = useStableCallback(applyRoleMutation)
  const stableRefreshAssetLists = useStableCallback(function () {
    const f = historyFilterRef.current || {}
    const tasks = [refreshHistory(), refreshLibrary()]
    if (f.query || f.favorite) tasks.push(refreshRecentHistory())
    return Promise.all(tasks)
  })

  // 右侧栏点击“继续修改 / 复用参数 / 打开完整工作台”时，复用主工作台已有逻辑。
  useEffect(function () {
    if (!state) return undefined
    function applyIntent() {
      const intent = mainWorkbenchIntent.take()
      if (!intent) return
      if (intent.action === 'modify') reuseRecord(intent.record)
      else if (intent.action === 'reuse') reuseParams(intent.record)
    }
    mainWorkbenchIntent.listeners.add(applyIntent)
    applyIntent()
    return function () { mainWorkbenchIntent.listeners.delete(applyIntent) }
  }, [state])

  const busy = !!(job && (job.status === 'running' || job.status === 'submitting'))
  const runningJobCount = taskJobs.filter(function (j) { return j && j.status === 'running' }).length
  const visibleCreateTask = activeTasks.create && (!activeSessionId || !activeTasks.create.sessionId || activeTasks.create.sessionId === activeSessionId) ? activeTasks.create : null
  const modeLabel = modeDef.label || '图片创作'
  const simpleMode = mode !== 'free'
  const shelfVisible = !simpleMode || (modeDef.slots || []).some(function (s) { return s !== 'base' && s !== 'extra' && s !== 'character' })

  return h('div', { className: 'iwb-root' }, [
    h('header', { key: 'top', className: 'iwb-topbar' }, [
      h('div', { key: 'brand', className: 'iwb-brand' }, [
        h('div', { key: 'logo', className: 'iwb-logo' }, h(Icon, { name: 'sparkles', size: 20 })),
        h('div', { key: 'tx', className: 'iwb-tx' }, [
          h('div', { key: 't', className: 'iwb-title' }, '图片创作工作台'),
          h('div', { key: 's', className: 'iwb-subtitle' }, '创作与本地资产管理'),
        ]),
      ]),
      h('div', { key: 'ws', className: 'iwb-workspace-switch', role: 'group', 'aria-label': '工作区切换' }, [
        h('button', {
          key: 'create', type: 'button', className: cx('iwb-ws-btn', workspace === 'create' && 'active'),
          'aria-pressed': workspace === 'create',
          onClick: function () { setWorkspace('create') },
        }, [h(Icon, { key: 'i', name: 'image', size: 14 }), '图片创作']),
        h('button', {
          key: 'assets', type: 'button', className: cx('iwb-ws-btn', workspace === 'assets' && 'active'),
          'aria-pressed': workspace === 'assets',
          onClick: function () { setWorkspace('assets') },
        }, [h(Icon, { key: 'i', name: 'layers', size: 14 }), '素材库']),
        h('button', {
          key: 'role', type: 'button', className: cx('iwb-ws-btn', workspace === 'role' && 'active'),
          'aria-pressed': workspace === 'role',
          onClick: function () { setWorkspace('role') },
        }, [h(Icon, { key: 'i', name: 'user', size: 14 }), '角色库']),
      ]),
      h('div', { key: 'right', className: 'iwb-top-actions' }, [
        h('button', {
          key: 'rightbar', type: 'button', className: 'iwb-btn iwb-rb-open',
          title: '在右侧栏打开图片工作台，边聊边看',
          onClick: function () {
            openRightbarWorkbenchFromMain(function (e) {
              showToast('无法打开右侧栏：' + String((e && e.message) || e), 'error')
            })
          },
        }, [h(Icon, { key: 'i', name: 'expand', size: 14 }), '右侧栏']),
        h('button', {
          key: 'tasks', type: 'button',
          className: cx('iwb-btn iwb-task-entry', (visibleCreateTask || activeTasks.role) && 'active'),
          title: '全局任务中心',
          onClick: function () { setShowTasks(true) },
        }, [
          (visibleCreateTask || activeTasks.role)
            ? h('span', { key: 's', className: 'iwb-spinner' })
            : h(Icon, { key: 'i', name: 'tasks', size: 14 }),
          h('span', { key: 't', className: 'iwb-task-label' }, (visibleCreateTask && visibleCreateTask.stage) || (activeTasks.role && activeTasks.role.stage) || '任务'),
          runningJobCount > 0 ? h('span', { key: 'b', className: 'iwb-task-count' }, String(runningJobCount)) : null,
        ]),
        h('span', { key: 'div', className: 'iwb-top-divider', 'aria-hidden': true }),
        h('button', {
          key: 'status', type: 'button',
          className: cx('iwb-status-pill', !hasKey && 'warn'),
          title: hasKey ? ('模型设置 · Key ' + (providerCfg.keyHint || '已保存')) : '还没有填写 API Key，点击配置模型',
          'aria-label': '模型设置',
          onClick: function () { setShowConfig(true) },
        }, [
          h('span', { key: 'dot', className: cx('iwb-status-dot', hasKey ? 'ok' : 'bad') }),
          h('span', { key: 't', className: 'iwb-status-provider' }, providerLabel),
          h('span', { key: 'k', className: hasKey ? 'iwb-key-ok' : 'iwb-key-bad' }, hasKey ? '已连接' : '未配置'),
          h('span', { key: 'g', className: 'iwb-status-gear' }, h(Icon, { name: 'gear', size: 13 })),
        ]),
        h('button', { key: 'refresh', type: 'button', className: 'iwb-icon-btn', title: '刷新数据', 'aria-label': '刷新数据', onClick: function () { loadAll() } },
          h(Icon, { name: 'refresh', size: 16 })),
      ]),
    ]),
    workspace === 'create' ? h(React.Fragment, { key: 'create-workspace' }, [
      h('div', { key: 'modes', className: 'iwb-modebar' }, [
        h('div', { key: 'tabs', className: 'iwb-mode-tabs', role: 'tablist', 'aria-label': '创作模式' }, modes.map(function (m, index) {
          const mid = m.id || m
          const active = mode === mid
          return h('button', {
            key: mid, type: 'button', role: 'tab',
            'aria-selected': active,
            tabIndex: active ? 0 : -1,
            className: cx('iwb-mode-tab', active && 'active'),
            title: m.goal || m.label || '',
            onClick: function () { switchMode(mid) },
            onKeyDown: function (ev) {
              if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return
              ev.preventDefault()
              const ids = modes.map(function (x) { return x.id || x })
              const nextIndex = (index + (ev.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length
              switchMode(ids[nextIndex])
              const tabs = ev.currentTarget.parentNode ? ev.currentTarget.parentNode.querySelectorAll('[role="tab"]') : []
              if (tabs[nextIndex] && typeof tabs[nextIndex].focus === 'function') tabs[nextIndex].focus()
            },
          }, [h(Icon, { key: 'i', name: m.icon || 'sparkles', size: 14 }), h('span', { key: 't' }, m.label || mid)])
        })),
        h('div', { key: 'goal', className: 'iwb-mode-goal', title: modeDef.goal || '' }, modeDef.goal || ''),
      ]),
      error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
        h('span', { key: 't' }, '加载失败：' + error),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
      ]) : null,
      loading && !state ? h('div', { key: 'loading', className: 'iwb-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '载入工作台…']) : null,
      h('div', { key: 'workspace', className: cx('iwb-workspace', !shelfVisible && 'iwb-workspace-no-shelf') }, [
      shelfVisible ? h(MemoShelf, {
        key: 'shelf',
        library: library,
        loading: libLoading || (loading && !library),
        category: shelfCat,
        setCategory: setShelfCat,
        search: shelfSearch,
        setSearch: setShelfSearch,
        targetSlot: targetSlot,
        libraryRoot: state && state.paths && state.paths.libraryRoot,
        libraryHasMore: !!(library && Number(library.loaded) < Number(library.total)),
        libraryLoadingMore: libLoadingMore,
        onLoadMoreLibrary: loadMoreLibrary,
        roles: roles,
        history: history,
        onPick: stablePickEntry,
        onPickRole: stableSelectRoleForMode,
        onPickHistory: stablePickHistoryEntry,
        onPickGallery: stablePickGallery,
        onUploadFiles: stableUploadFiles,
        uploading: uploading,
        onManageLibrary: stableManageLibrary,
        toast: showToast,
        onError: stableOnShelfError,
      }) : null,
      h('main', { key: 'canvas', className: 'iwb-canvas' }, [
        h('div', { key: 'canvas-inner', className: 'iwb-canvas-inner' }, [
          h(MemoSlotGrid, {
            key: 'slots',
            modeDef: modeDef,
            slots: slots,
            targetSlot: targetSlot,
            setTargetSlot: setTargetSlot,
            onRemove: stableRemoveRef,
            onUploadFiles: stableUploadFiles,
            roles: roles,
            onSelectRole: stableSelectRoleForMode,
            onToggleRoleRef: stableToggleRoleRef,
            onApplyRoleSelection: stableApplyRoleSelection,
            onSetPrimaryRole: stableSetPrimaryRole,
            onRemoveRole: stableRemoveRole,
            hasSavedRolePlan: !!(rolePlansRef.current && rolePlansRef.current[effectiveMode] && rolePlansRef.current[effectiveMode].length),
            onRestoreRolePlan: stableRestoreRolePlan,
            onAnalyzeRef: stableAnalyzeRef,
            refCount: refCount,
            maxRefs: maxRefs,
            simple: simpleMode,
            hasShelf: shelfVisible,
          }),
          !simpleMode ? h('details', { key: 'tips', className: 'iwb-tips' }, [
            h('summary', { key: 't', className: 'iwb-tips-title' }, modeLabel + ' · 使用提示'),
            h('div', { key: 'g', className: 'iwb-tips-grid' }, [
              ['槽位', '先点中间参考槽位，再点左侧素材；再次点击同一素材可移除。'],
              ['原图', '局部修改 / 风格重绘 / 换装需要“原图”，可以从本地素材或上传添加。'],
              [providerLabel, '最多 ' + maxRefs + ' 张参考图；单次请求 ' + (Number(providerCap.maxImagesPerRequest) || 1) + ' 张，多张会按任务拆分。'],
              ['提示词', '完整提示词过长时会自动压缩为精简版发送，可在右侧预览。'],
            ].map(function (x) {
              return h('div', { key: x[0], className: 'iwb-tip' }, [h('b', { key: 'b' }, x[0]), h('span', { key: 's' }, x[1])])
            })),
          ]) : null,
        ]),
      ]),
      h(MemoPromptPanel, {
        key: 'prompt',
        simple: simpleMode,
        modeDef: modeDef,
        editKind: mode === 'edit' ? editKind : '',
        onEditKind: stableSwitchEditKind,
        prompt: prompt,
        setPrompt: setPrompt,
        requirement: requirement,
        defaultRequirement: modeDef.requirement || '',
        setRequirement: updateRequirement,
        onResetRequirement: resetRequirement,
        style: style,
        setStyle: setStyle,
        aspect: aspect,
        setAspect: setAspect,
        resolution: resolution,
        setResolution: setResolution,
        count: count,
        setCount: setCount,
        transparent: transparent,
        setTransparent: setTransparent,
        composition: composition,
        composeLoading: composeLoading,
        composeError: composeError,
        busy: busy,
        job: job,
        onGenerate: stableGenerate,
        onCancel: stableCancel,
        onFillChat: stableFillCurrentToChat,
        maxRefs: maxRefs,
        config: config,
        providerCapabilities: Object.assign({}, providerCap, {
          supportsTransparent: options.supportsTransparent,
          maxImagesPerRequest: options.maxImagesPerRequest || providerCap.maxImagesPerRequest,
        }),
        providerLabel: providerLabel,
        aspects: aspects,
        aspectLabels: aspectLabels,
        resolutions: resolutions,
        templates: templates,
        styles: options.styles || STYLE_PRESETS,
        styleGroups: options.styleGroups || STYLE_GROUP_LABELS,
        promptAssist: options.promptAssist || null,
        project: selectedProject,
        projects: projects,
        onSelectProject: stableSelectProject,
        onOpenProjectManager: stableOpenProjectModal,
        onAssist: stableAssistPrompt,
        onCreativeChat: stableCreativeChat,
        onApplyTemplate: stableApplyTemplate,
        onSaveTemplate: stableOpenSaveTemplate,
        onToggleTemplateFavorite: stableToggleTemplateFavorite,
        onDeleteTemplate: stableDeleteTemplate,
      }),
    ]),
      h(MemoResultsPanel, {
        key: 'results',
        history: historyView,
        job: job,
        onReuse: stableReuseRecord,
        onFillChat: stableFillRecordToChat,
        onOpenImage: stableOnOpenImage,
        onRefresh: refreshHistory,
        onFavorite: stableToggleFavorite,
        onDelete: stableDeleteHistory,
        onReuseParams: stableReuseParams,
        onRetry: stableRetryHistory,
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
        compareAId: compareA ? compareA.id : '',
      }),
    ]) : workspace === 'assets' ? h(React.Fragment, { key: 'asset-workspace' }, [
      error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
        h('span', { key: 't' }, '加载失败：' + error),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
      ]) : null,
      h(AssetLibraryWorkspace, {
        key: 'library',
        history: history,
        toast: showToast,
        onChanged: stableRefreshAssetLists,
        onUseEntry: stableUseLibraryEntry,
        onRoleCreated: stableOnRoleCreated,
        onOpenImage: stableOnOpenImage,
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
          library: library,
          rolePrompts: options.rolePrompts || null,
          roleAssist: options.roleAssist || null,
          onUseRole: useRoleInCreate,
          onOpenImage: function (path, caption) { setLightbox({ path: path, caption: caption }) },
          toast: showToast,
        }),
    ]),
    h(MemoConfigModal, {
      key: 'config',
      open: showConfig,
      onClose: stableCloseConfig,
      onSaved: stableOnSavedConfig,
      onStorageSaved: stableOnStorageSaved,
      toast: showToast,
    }),
    templateDraft ? h(TemplateSaveModal, {
      key: 'template-save',
      draft: templateDraft,
      onClose: function () { setTemplateDraft(null) },
      onSave: saveTemplateDraft,
    }) : null,
    assetSaveTarget ? h(SaveHistoryAssetModal, {
      key: 'save-asset',
      record: assetSaveTarget,
      toast: showToast,
      onClose: function () { setAssetSaveTarget(null) },
      onSaved: handleAssetSaved,
    }) : null,
    roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
      key: 'role-ref',
      record: roleRefTarget.record,
      mode: roleRefTarget.mode || 'ref',
      defaultRoleId: roleRefTarget.defaultRoleId || '',
      defaultRefRole: roleRefTarget.defaultRefRole || '',
      defaultLabel: roleRefTarget.defaultLabel || '',
      roles: roles,
      toast: showToast,
      onClose: function () { setRoleRefTarget(null) },
      onSaved: handleRoleRefSaved,
    }) : null,
    h(CompareModal, {
      key: 'compare-history',
      a: compareA,
      b: compareB,
      onClose: closeCompare,
    }),
    h(TaskCenterModal, {
      key: 'task-center',
      open: showTasks,
      jobs: taskJobs,
      loading: taskJobsBusy,
      cancelBusy: taskCancelBusy,
      onClose: function () { setShowTasks(false) },
      onRefresh: function () { refreshJobs() },
      onCancel: stableCancelTaskJob,
      onOpenWorkspace: openJobWorkspace,
    }),
    h(GenerateConfirmModal, {
      key: 'create-confirm',
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm,
    }),
    promptViewRecord ? h(PromptDetailModal, {
      key: 'prompt-detail',
      record: promptViewRecord,
      onClose: function () { setPromptViewRecord(null) },
    }) : null,
    reviewState && reviewState.record ? h(ImageReviewModal, {
      key: 'ai-review',
      state: reviewState,
      onClose: function () { setReviewState(null) },
      onRun: function () { runImageReview(reviewState.record, true) },
      onApplyPrompt: applyReviewPrompt,
    }) : null,
    refAnalyzeState && refAnalyzeState.ref ? h(ReferenceAnalyzeModal, {
      key: 'ref-analyze',
      state: refAnalyzeState,
      onClose: function () { setRefAnalyzeState(null) },
      onRetry: function () { runReferenceAnalyze(refAnalyzeState.ref) },
      onApplyPrompt: applyRefAnalysisPrompt,
      onApplySettings: applyRefAnalysisSettings,
      onSaveAsset: saveRefAnalysisAsset,
    }) : null,
    h(ProjectManagerModal, {
      key: 'project-manager',
      open: showProjectModal,
      projects: projects,
      activeId: projectId,
      onClose: function () { setShowProjectModal(false) },
      onChanged: function (_items, focus) { refreshProjects().then(function (items) { handleProjectsChanged(items, focus) }) },
      onSelect: function (id) { selectProject(id) },
      onDelete: handleProjectDeleted,
      onApplyShot: stableApplyProjectShot,
      toast: showToast,
    }),
    toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind) }, toast.message) : null,
    lightbox ? h('div', {
      key: 'lb', className: 'iwb-lightbox', ref: lightboxRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': '图片预览',
      onMouseDown: function (e) { if (e.target === e.currentTarget) setLightbox(null) },
    }, [
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn iwb-lightbox-close', 'aria-label': '关闭图片预览', onClick: function () { setLightbox(null) } }, h(Icon, { name: 'x', size: 20 })),
      h('div', { key: 'in', className: 'iwb-lightbox-inner' }, [
        h(ZoomableImage, { key: 'im', path: lightbox.path || '', alt: lightbox.caption || '', kind: 'app' }),
        lightbox.caption ? h('div', { key: 'cap', className: 'iwb-lightbox-cap' }, lightbox.caption) : null,
      ]),
    ]) : null,
  ])
}

export { findModeDef, fallbackModes, MemoShelf, MemoSlotGrid, MemoPromptPanel, MemoResultsPanel, MemoConfigModal, WorkbenchPanel }
