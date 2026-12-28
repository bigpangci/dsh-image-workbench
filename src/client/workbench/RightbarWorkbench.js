// 右侧栏会话级工作台。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { mainWorkbenchIntent, openMainWorkbenchFromRightbar, requestFillChat, resolveActiveSessionId, sessionContextStore, sessionJobKey, syncWorkbenchContext } from '../session.js'
import { ACTIVE_CREATE_JOB_KEY, apiDelete, apiGet, apiPost, cx, isAbortError, readStoredJob, taskStore, writeStoredJob } from '../shared/api.js'
import { ASPECTS, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { effectiveCapabilities } from '../shared/config-model.js'
import { baselineDefaultsForRecord, formatTime, imageSizeText, resultChatIntent, roleUsageOfRecord, roleUsageText } from '../shared/format.js'
import { historyImagePath, historyResourceAddress } from '../shared/paths.js'
import { ResultsRefsRow } from '../shared/ResultsRefsRow.js'
import { promptContextItems, readCompareContext, reviewContextText } from '../shared/ai-assist.js'
import { AiUndoBar, PromptAssistantPanel, usePromptAssistant } from '../shared/prompt-assistant.js'
import { h, useCallback, useEffect, useRef, useState } from '../shared/react.js'
import { EmptyState, Icon, Img, Skeleton, styleOptionNodes, useCopyFeedback, useDialogA11y, useGenerateConfirm, useInView } from '../shared/ui.js'
import { HistoryToRoleRefModal, SaveHistoryAssetModal } from './HistoryModals.js'
import { ShortcutHelpModal } from '../modals/ShortcutHelpModal.js'
import { dataWarningsOf } from './useWorkbenchSettings.js'

function ResourceImageInner(props) {
  const snap = props.useResource(props.address)
  const value = snap && snap.value
  if (snap && (snap.status === 'failed' || snap.status === 'none')) {
    return h(Img, { path: props.fallbackPath, alt: props.alt || '生成结果', className: props.className, onClick: props.onClick })
  }
  if (value && value.url) {
    return h('img', {
      src: value.url, alt: props.alt || '生成结果', className: props.className,
      onClick: props.onClick, draggable: false, decoding: 'async',
    })
  }
  return h('div', { className: 'iwb-rb-img-ph' }, h('span', { className: 'iwb-spinner' }))
}

function LazyResourceImage(props) {
  const [holderRef, near] = useInView()
  if (!near) {
    return h('div', { ref: holderRef, className: 'iwb-rb-img-ph' }, h('span', { className: 'iwb-spinner' }))
  }
  return h(ResourceImageInner, props)
}

function ResourceImage(props) {
  if (typeof props.useResource === 'function') return h(LazyResourceImage, props)
  return h(Img, { path: props.fallbackPath, alt: props.alt || '生成结果', className: props.className, onClick: props.onClick })
}

function RightbarWorkbench(props) {
  const sessionId = props && props.sessionId ? String(props.sessionId) : ''
  const useResourceHook = props && typeof props.useResource === 'function' ? props.useResource : null
  const [state, setState] = useState(null)
  const [dataWarnings, setDataWarnings] = useState([])
  const [history, setHistory] = useState([])
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hydrated, setHydrated] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState('')
  const [aspect, setAspect] = useState('3:4')
  const [resolution, setResolution] = useState('1K')
  const [count, setCount] = useState(1)
  const [transparent, setTransparent] = useState(false)
  const [templateId, setTemplateId] = useState('')
  const [job, setJob] = useState(null)
  const [toast, setToast] = useState(null)
  const [detail, setDetail] = useState(null)
  const [deleteArmedId, setDeleteArmedId] = useState('')
  const [assetTarget, setAssetTarget] = useState(null)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [roleRefTarget, setRoleRefTarget] = useState(null)
  const [roleOptions, setRoleOptions] = useState([])
  const [reviewBusy, setReviewBusy] = useState('')
  const genConfirm = useGenerateConfirm()
  const copyFeedback = useCopyFeedback()
  const loadedSessionRef = useRef('')
  const hydratedRef = useRef(false)
  const toastTimer = useRef(null)
  const detailRef = useRef(null)
  useEffect(function () { setDeleteArmedId('') }, [detail && detail.id])
  useDialogA11y(!!detail, function () { setDetail(null) }, detailRef)

  const showToast = useCallback(function (message, kind) {
    setToast({ message: String(message || ''), kind: kind || 'info' })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(function () { setToast(null) }, 3000)
  }, [])

  useEffect(function () {
    return function () { clearTimeout(toastTimer.current) }
  }, [])

  const loadData = useCallback(function () {
    const sid = sessionId || resolveActiveSessionId()
    setLoading(true)
    setError('')
    return Promise.all([
      apiGet('/state'),
      apiGet('/history?limit=16&offset=0'),
      apiGet('/templates'),
      sid ? apiGet('/context?session=' + encodeURIComponent(sid)) : Promise.resolve(null),
    ]).then(function (arr) {
      const st = arr[0] || null
      const items = (arr[1] && arr[1].items) || []
      const tpl = (arr[2] && Array.isArray(arr[2].items)) ? arr[2].items : []
      setState(st)
      setDataWarnings(dataWarningsOf(st))
      setHistory(items)
      setTemplates(tpl)
      if (loadedSessionRef.current !== sid) {
        loadedSessionRef.current = sid
        const hostCtx = arr[3] && arr[3].context && arr[3].context.updatedAt ? arr[3].context : null
        if (hostCtx && sid) sessionContextStore.set(sid, hostCtx)
        const stored = hostCtx || (sid ? sessionContextStore.get(sid) : null)
        const d = (st && st.config && st.config.defaults) || {}
        const prefStyle = (st && st.preferences && st.preferences.defaultStyle) || ''
        setPrompt(stored && typeof stored.prompt === 'string' ? stored.prompt : '')
        setStyle(stored && typeof stored.style === 'string' ? stored.style : prefStyle)
        setAspect((stored && stored.aspect) || d.aspect || '3:4')
        setResolution((stored && stored.resolution) || d.resolution || '1K')
        setCount(stored && Number(stored.count) > 0 ? Math.max(1, Math.min(4, Number(stored.count))) : 1)
        setTransparent(stored && stored.transparent === true)
        setJob(null)
        setDetail(null)
      }
      hydratedRef.current = true
      setHydrated(true)
    }).catch(function (e) {
      hydratedRef.current = false
      setHydrated(false)
      setError(String((e && e.message) || e))
    }).finally(function () { setLoading(false) })
  }, [sessionId])

  useEffect(function () { loadData() }, [loadData])

  useEffect(function () {
    if (!sessionId) { setJob(null); return }
    const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sessionId))
    if (saved && saved.jobId) {
      setJob({ id: saved.jobId, status: 'running', stage: '恢复进度…', items: [], count: saved.count || 1 })
    } else {
      setJob(null)
    }
  }, [sessionId])

  useEffect(function () {
    if (!job || !job.id || job.status !== 'running') return undefined
    let alive = true
    let timer = null
    let failures = 0
    let pollSig = ''
    const storageKey = sessionJobKey(ACTIVE_CREATE_JOB_KEY, sessionId)
    async function tick() {
      let current
      try {
        current = await apiGet('/job?id=' + encodeURIComponent(job.id))
        failures = 0
      } catch (e) {
        if (!alive || isAbortError(e)) return false
        failures++
        if (e && e.status === 404) {
          writeStoredJob(storageKey, null)
          setJob(null)
          loadData()
          showToast('任务不存在（可能已过期）', 'error')
          return false
        }
        if (failures >= 5) {
          setJob(null)
          showToast('查询任务失败：' + String((e && e.message) || e), 'error')
          return false
        }
        return true
      }
      if (!alive) return false
      const activeSnapshot = taskStore.state && taskStore.state.create
      if (activeSnapshot && activeSnapshot.id === current.id
        && (activeSnapshot.status !== current.status || activeSnapshot.stage !== (current.stage || '')
          || activeSnapshot.count !== current.count || activeSnapshot.sessionId !== (current.sessionId || sessionId))) {
        taskStore.set('create', { id: current.id, status: current.status, stage: current.stage || '', count: current.count, sessionId: current.sessionId || sessionId })
      }
      if (current.status !== 'running') {
        writeStoredJob(storageKey, null)
        if (activeSnapshot && activeSnapshot.id === current.id) taskStore.set('create', null)
        setJob(null)
        loadData()
        if (current.status === 'done') {
          showToast(current.error ? ('生成完成，部分失败：' + current.error) : '生成完成', current.error ? 'info' : 'success')
        } else if (current.status === 'cancelled') {
          showToast('任务已取消', 'info')
        } else {
          showToast(current.error || '生成失败', 'error')
        }
        return false
      }
      const jobSig = [
        current.status || '', current.stage || '', current.count || 0, current.completed || 0, current.failed || 0, current.cancelled || 0,
        Array.isArray(current.items) ? current.items.map(function (it) {
          return it ? [it.status || '', it.index, it.filePath || '', it.error ? 1 : 0].join(':') : ''
        }).join(',') : '',
      ].join('|')
      if (jobSig !== pollSig) {
        pollSig = jobSig
        setJob(current)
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
  }, [job && job.id, job && job.status, loadData, showToast, sessionId])

  const latestHistoryId = history && history[0] ? String(history[0].id || '') : ''
  useEffect(function () {
    const sid = sessionId || resolveActiveSessionId()
    if (!hydratedRef.current || !sid) return undefined
    const timer = setTimeout(function () {
      const stored = sessionContextStore.get(sid) || {}
      const latest = history && history[0]
      const presetList = (state && state.config && Array.isArray(state.config.presets)) ? state.config.presets : []
      const fallbackPresetId = (state && state.presetId) || (state && state.config && state.config.activePresetId) || (presetList[0] && presetList[0].id) || ''
      const presetId = typeof stored.presetId === 'string' && stored.presetId
        ? stored.presetId
        : (presetList.some(function (p) { return p && p.id === fallbackPresetId }) ? fallbackPresetId : '')
      syncWorkbenchContext({
        workspace: 'create',
        mode: stored.mode || 'free',
        prompt: prompt,
        requirement: stored.requirement || '',
        style: style,
        aspect: aspect,
        resolution: resolution,
        presetId: presetId,
        count: count,
        transparent: transparent,
        refs: Array.isArray(stored.refs) ? stored.refs : [],
        recentResult: latest ? { id: latest.id, prompt: latest.prompt || '', model: latest.model || '', files: latest.files || [] } : null,
      }, sid)
    }, 350)
    return function () { clearTimeout(timer) }
  }, [sessionId, hydrated, prompt, style, aspect, resolution, count, transparent, latestHistoryId])

  const defaults = (state && state.config && state.config.defaults) || {}
  const options = (state && state.options) || {}
  const presets = (state && state.config && Array.isArray(state.config.presets)) ? state.config.presets : []
  const activePresetId = (state && state.presetId) || (state && state.config && state.config.activePresetId) || (presets[0] && presets[0].id) || ''
  const activePreset = presets.find(function (p) { return p.id === activePresetId }) || presets[0] || null
  const providerId = (activePreset && activePreset.providerId) || (state && state.providerId) || 'ark-seedream'
  const providerInfo = (state && state.providers && state.providers.find(function (p) { return p.id === providerId })) || {}
  const providerCap = effectiveCapabilities((providerInfo && providerInfo.capabilities) || {}, activePreset && activePreset.capabilities)
  const providerCfg = activePreset || {}
  const providerLabel = (activePreset && activePreset.name) || providerInfo.label || '当前 Provider'
  const hasKey = !!providerCfg.hasKey
  const noKey = !!state && !hasKey
  const aspects = Array.isArray(providerCap.aspects) && providerCap.aspects.length ? providerCap.aspects : (Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS)
  const resolutions = Array.isArray(providerCap.resolutions) && providerCap.resolutions.length ? providerCap.resolutions : (Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS)
  const styles = Array.isArray(options.styles) && options.styles.length ? options.styles : STYLE_PRESETS
  const styleGroups = options.styleGroups || STYLE_GROUP_LABELS
  const supportsTransparent = providerCap.supportsTransparent !== undefined ? providerCap.supportsTransparent !== false : options.supportsTransparent !== false
  const assistInfo = options.promptAssist || { available: false, model: '' }
  const busy = !!(job && (job.status === 'running' || job.status === 'submitting'))
  const sessionStored = sessionId ? sessionContextStore.get(sessionId) : null
  const sessionRefCount = sessionStored && Array.isArray(sessionStored.refs) ? sessionStored.refs.length : 0
  function assistRefsPayload() {
    return (sessionStored && Array.isArray(sessionStored.refs) ? sessionStored.refs : []).map(function (r) {
      return {
        type: r.type || 'upload', role: r.role || 'extra', slotLabel: r.role || '参考图',
        name: r.name || r.label || '', description: r.description || '',
      }
    })
  }
  const ai = usePromptAssistant({
    available: !!assistInfo.available,
    model: assistInfo.model || '',
    prompt: prompt,
    setPrompt: setPrompt,
    resetKey: sessionId || '',
    persistKey: 'rightbar:' + (sessionId || 'default'),
    runAssist: function (iteration, goal, messages, signal) {
      const payload = {
        mode: 'free', prompt: prompt, requirement: '', style: style, aspect: aspect, resolution: resolution,
        recentResult: history && history[0] ? String(history[0].prompt || '').slice(0, 400) : '',
        recentReview: reviewContextText(history && history[0] && history[0].review).slice(0, 1600),
        recentCompare: readCompareContext().slice(0, 1200),
        refs: assistRefsPayload(), iteration: iteration || 0, goal: goal || '',
      }
      if (Array.isArray(messages) && messages.length) payload.messages = messages
      return apiPost('/prompt/assist', payload, signal ? { signal: signal } : undefined)
    },
    runChat: function (messages, signal) {
      return apiPost('/creative/chat', {
        mode: 'free', prompt: prompt, requirement: '', style: style, aspect: aspect, resolution: resolution,
        recentResult: history && history[0] ? String(history[0].prompt || '').slice(0, 400) : '',
        recentReview: reviewContextText(history && history[0] && history[0].review).slice(0, 1600),
        recentCompare: readCompareContext().slice(0, 1200),
        refs: assistRefsPayload(),
        messages: Array.isArray(messages) ? messages : [],
      }, signal ? { signal: signal } : undefined)
    },
  })

  function applyTemplate(id) {
    setTemplateId(id)
    const tpl = templates.find(function (t) { return t.id === id })
    if (!tpl) return
    if (tpl.prompt) setPrompt(tpl.prompt)
    if (tpl.style !== undefined) setStyle(tpl.style || '')
    if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect)
    if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution)
  }

  async function quickGenerate(overrides) {
    if (busy) return
    const ov = overrides && typeof overrides === 'object' ? overrides : {}
    const text = String(ov.prompt !== undefined ? ov.prompt : prompt || '').trim()
    const nextAspect = ov.aspect || aspect
    const nextResolution = ov.resolution || resolution
    const nextCount = Math.max(1, Math.min(4, Number(ov.count || count) || 1))
    const sid = sessionId || resolveActiveSessionId()
    if (!text) { showToast('请先输入画面描述', 'error'); return }
    if (noKey) { showToast('还没有配置生图模型，请在完整工作台设置模型', 'error'); return }
    const payload = {
      sessionId: sid,
      mode: 'free',
      prompt: text,
      requirement: '',
      style: String(ov.style !== undefined ? ov.style : style || ''),
      aspect: nextAspect,
      resolution: nextResolution,
      count: nextCount,
      background: transparent ? 'transparent' : (defaults.background || 'opaque'),
      watermark: defaults.watermark !== false,
      presetId: activePresetId || '',
      refs: [],
    }
    setJob({ id: '', status: 'submitting', stage: '准备提示词…', items: [], count: nextCount })
    try {
      const previewRes = await apiPost('/workbench/generate/preview', payload)
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setJob(null)
      genConfirm.open({
        title: '确认本次生成',
        subtitle: '请核对将发送给模型的提示词与参数，确认后才会提交任务',
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: nextCount > 1 ? ('确认并生成 ' + nextCount + ' 张') : '确认并生成',
        onCancel: function () { setJob(null) },
        onConfirm: async function (token, opts) {
          setJob({ id: '', status: 'submitting', stage: '提交任务…', items: [], count: nextCount })
          try {
            const r = await apiPost('/workbench/generate', Object.assign({}, payload, { confirmToken: token, budgetOverride: !!(opts && opts.budgetOverride) }))
            if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sid), { jobId: r.jobId, count: nextCount, savedAt: Date.now() })
            const next = { id: r.jobId, status: 'running', stage: '准备中…', items: [], count: nextCount, sessionId: sid }
            setJob(next)
            taskStore.set('create', { id: r.jobId, status: 'running', stage: '准备中…', count: nextCount, sessionId: sid })
          } catch (e) {
            setJob(null)
            throw e
          }
        },
      })
    } catch (e) {
      setJob(null)
      showToast('准备生成失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function cancelJob() {
    const id = (job && job.id) || ''
    if (!id) return
    try {
      await apiPost('/job/cancel', { id: id })
      showToast('已请求取消', 'info')
    } catch (e) {
      showToast('取消失败：' + String((e && e.message) || e), 'error')
    }
  }

  function openFullWorkbench(record, action) {
    if (record && action) {
      setDetail(null)
      mainWorkbenchIntent.set(action, record)
    }
    openMainWorkbenchFromRightbar(function (e) {
      showToast('无法打开完整工作台：' + String((e && e.message) || e), 'error')
    })
  }

  function applyRecordParams(record, closeDetail) {
    if (!record) return
    if (record.prompt) setPrompt(record.prompt)
    if (record.style !== undefined) setStyle(record.style || '')
    if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect)
    if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution)
    if (closeDetail) setDetail(null)
    showToast('已复用提示词与参数', 'success')
  }

  async function runRecordReview(record) {
    if (!record || reviewBusy) return
    setReviewBusy(record.id)
    try {
      const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/review', { force: true })
      const review = res && res.review ? res.review : null
      if (review) {
        setHistory(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, { review: review }) : x }) })
        setDetail(function (prev) { return prev && prev.id === record.id ? Object.assign({}, prev, { review: review }) : prev })
      }
      showToast('AI 评图完成', 'success')
    } catch (e) {
      showToast('AI 评图失败：' + String((e && e.message) || e), 'error')
    } finally { setReviewBusy('') }
  }

  async function rerunRecord(record, promptOverride, flowMode) {
    if (!record || busy || noKey) return
    const isRegenerate = flowMode === 'regenerate'
    const flowLabel = isRegenerate ? '重新生成' : '重试'
    if (record.presetId && presets.length && !presets.some(function (p) { return p.id === record.presetId })) {
      showToast('原模型预设已不存在，请打开完整工作台选择替代预设后' + flowLabel, 'error')
      return
    }
    const override = isRegenerate ? '' : String(promptOverride || (record.review && record.review.suggestedPrompt) || '').trim()
    const sid = sessionId || resolveActiveSessionId()
    setDetail(null)
    setJob({
      id: '', status: 'submitting',
      stage: isRegenerate ? '准备重新生成…' : (override ? '准备按建议重跑…' : '准备重试提示词…'),
      items: [], count: 1,
    })
    try {
      const basePath = '/history/' + encodeURIComponent(record.id)
      const previewRes = await apiPost(basePath + (isRegenerate ? '/regenerate/preview' : '/retry/preview'), {
        sessionId: sid,
        ...(!isRegenerate && override ? { prompt: override } : {}),
      })
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setJob(null)
      genConfirm.open({
        title: isRegenerate ? '确认重新生成' : (override ? '确认按建议重跑' : '确认重试任务'),
        subtitle: isRegenerate
          ? '将按这条已保存的结果重新生成 1 张图片，原结果保留在版本链中，请核对本次执行的提示词'
          : (override ? '将使用 AI 评图建议的提示词重新生成 1 张图片，请核对本次执行的提示词' : '将使用保存的参数与提示词重新生成 1 张图片，请核对本次执行的提示词'),
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: isRegenerate ? '确认重新生成' : (override ? '确认按建议重跑' : '确认重试'),
        note: isRegenerate
          ? '重新生成会重新调用模型生成 1 张图片，可能产生费用；原结果不会删除。'
          : '重试会重新调用模型生成 1 张图片，可能产生费用。',
        onCancel: function () { setJob(null); taskStore.set('create', null) },
        onConfirm: async function (token, opts) {
          setJob({ id: '', status: 'submitting', stage: isRegenerate ? '提交重新生成任务…' : '提交重试任务…', items: [], count: 1 })
          try {
            const r = await apiPost(basePath + (isRegenerate ? '/regenerate' : '/retry'), { confirmToken: token, sessionId: sid, budgetOverride: !!(opts && opts.budgetOverride) })
            if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sid), { jobId: r.jobId, count: 1, savedAt: Date.now() })
            const stage = isRegenerate ? '重新生成中…' : (override ? '按建议重跑中…' : '重试中…')
            const next = { id: r.jobId, status: 'running', stage: stage, items: [], count: 1, sessionId: sid }
            setJob(next)
            taskStore.set('create', { id: r.jobId, status: 'running', stage: next.stage, count: 1, sessionId: sid })
            showToast(isRegenerate ? '已提交重新生成任务' : (override ? '已提交按建议重跑任务' : '已提交重试任务'), 'info')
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
      showToast(flowLabel + '准备失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function rerunWithSuggestion(record, promptOverride) {
    return rerunRecord(record, promptOverride, 'retry')
  }

  async function regenerateRecord(record) {
    return rerunRecord(record, '', 'regenerate')
  }

  async function generateVariant(record) {
    if (!record) return
    setDetail(null)
    await quickGenerate({ prompt: record.prompt || '', style: record.style || style, aspect: record.aspect || aspect, resolution: record.resolution || resolution, count: 1 })
  }

  function fillRecordToChat(record) {
    if (!record) return
    const specs = record.files && record.files[0]
      ? [{ path: historyImagePath(record.id, 0), name: 'result-' + String(record.id).slice(-8) }]
      : []
    requestFillChat({ text: resultChatIntent(record), fileSpecs: specs }, function () {})
  }

  async function toggleFavorite(record) {
    if (!record) return
    try {
      const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/favorite', { favorite: !record.favorite })
      const updated = res && res.record ? res.record : Object.assign({}, record, { favorite: !record.favorite })
      setHistory(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
      setDetail(function (prev) { return prev && prev.id === record.id ? Object.assign({}, prev, updated) : prev })
      showToast(updated.favorite ? '已收藏这条生成记录' : '已取消收藏', 'success')
    } catch (e) {
      showToast('收藏失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function deleteRecord(record) {
    if (!record) return
    try {
      await apiDelete('/history/' + encodeURIComponent(record.id))
      setHistory(function (prev) { return prev.filter(function (x) { return x.id !== record.id }) })
      setDetail(null)
      setDeleteArmedId('')
      showToast('已删除历史记录，图片已移入回收站', 'success')
    } catch (e) {
      showToast('删除失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function openRoleRef(record, opts) {
    if (!record) return
    setDetail(null)
    try {
      const res = await apiGet('/roles?summary=1&limit=200')
      setRoleOptions(Array.isArray(res && res.roles) ? res.roles : [])
      setRoleRefTarget(Object.assign({ record: record, mode: 'ref' }, opts || {}))
    } catch (e) {
      showToast('读取角色库失败：' + String((e && e.message) || e), 'error')
    }
  }

  function openBaselineForDetail(record) {
    const groups = roleUsageOfRecord(record)
    const mainGroup = groups.find(function (g) { return g.main }) || groups[0]
    const defaults = baselineDefaultsForRecord(record)
    openRoleRef(record, {
      mode: 'baseline',
      defaultRoleId: mainGroup && mainGroup.roleId,
      defaultRefRole: defaults.refRole,
      defaultLabel: defaults.label,
    })
  }

  function copyResourceAddress(record) {
    if (!record) return
    const address = historyResourceAddress(record.id, 0)
    copyFeedback.copy(record.id, address).then(function (ok) {
      if (ok) showToast('已复制图片资源地址', 'success')
      else showToast(address, 'info')
    }, function () { showToast(address, 'info') })
  }

  const detailNode = detail ? h('div', {
    key: 'detail', className: 'iwb-rb-detail-backdrop',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setDetail(null) },
  }, h('div', {
    className: 'iwb-rb-detail', ref: detailRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-rb-detail-title',
  }, [
    h('div', { key: 'head', className: 'iwb-rb-detail-head' }, [
      h('div', { key: 't', className: 'iwb-rb-detail-title', id: 'iwb-rb-detail-title' }, '生成结果'),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '关闭结果详情', onClick: function () { setDetail(null) } }, h(Icon, { name: 'x', size: 15 })),
    ]),
    h('div', { key: 'media', className: 'iwb-rb-detail-media' }, [
      h(ResourceImage, {
        key: 'im', useResource: useResourceHook, address: historyResourceAddress(detail.id, 0),
        fallbackPath: historyImagePath(detail.id, 0), alt: detail.prompt || '生成结果', className: 'iwb-rb-detail-img',
      }),
    ]),
    h('div', { key: 'prompt', className: 'iwb-rb-detail-prompt' }, detail.fullPrompt || detail.apiPrompt || detail.prompt || '（无提示词）'),
    h('div', { key: 'meta', className: 'iwb-rb-detail-meta' }, [
      formatTime(detail.createdAt || detail.updatedAt),
      detail.model ? detail.model : '',
      detail.resolution || '',
      detail.aspect || '',
      imageSizeText(detail) ? '实际 ' + imageSizeText(detail) : '',
    ].filter(Boolean).join(' · ')),
    roleUsageText(detail) ? h('div', { key: 'roles', className: 'iwb-result-roles iwb-rb-detail-roles', title: roleUsageText(detail) }, roleUsageText(detail)) : null,
    h(ResultsRefsRow, { key: 'refs', record: detail, className: 'iwb-rb-detail-refs' }),
    detail.review ? h('div', { key: 'review', className: 'iwb-rb-review' }, [
      h('div', { key: 'top', className: 'iwb-row' }, [
        h('span', { key: 's', className: cx('iwb-result-review', Number(detail.review.overall) >= 85 ? 'good' : Number(detail.review.overall) >= 70 ? 'warn' : 'bad') }, 'AI 评图 ' + (detail.review.overall ?? '-') + ' 分'),
        detail.review.suggestedPrompt ? h('button', {
          key: 'retry', type: 'button', className: 'iwb-btn tiny primary', disabled: busy || noKey,
          title: '使用 AI 建议提示词重新生成 1 张图片（会先弹出确认）',
          onClick: function () { rerunWithSuggestion(detail) },
        }, '按建议重跑') : null,
      ]),
      detail.review.issues && detail.review.issues.length ? h('div', { key: 'issues', className: 'iwb-rb-note' }, '问题：' + detail.review.issues.join('；')) : null,
      detail.review.suggestedPrompt ? h('pre', { key: 'sp', className: 'iwb-role-preview-text iwb-rb-review-prompt' }, detail.review.suggestedPrompt) : null,
    ]) : null,
    h('div', { key: 'actions', className: 'iwb-rb-detail-actions' }, [
      h('button', { key: 'reuse', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { applyRecordParams(detail, true) } }, '复用参数'),
      h('button', { key: 'modify', type: 'button', className: 'iwb-btn tiny', title: '在完整工作台打开为局部修改', onClick: function () { openFullWorkbench(detail, 'modify') } }, '继续修改'),
      h('button', {
        key: 'review', type: 'button', className: 'iwb-btn tiny', disabled: reviewBusy === detail.id || busy,
        title: '用 DSH 视觉模型评审这张图', onClick: function () { runRecordReview(detail) },
      }, reviewBusy === detail.id ? '评图中…' : (detail.review ? '重新评图' : 'AI 评图')),
      h('button', { key: 'chat', type: 'button', className: 'iwb-btn tiny', onClick: function () { fillRecordToChat(detail) } }, [h(Icon, { key: 'i', name: 'send', size: 11 }), '带入对话']),
    ]),
    h('details', { key: 'more', className: 'iwb-rb-more', onToggle: function (ev) { if (!ev.currentTarget.open) setDeleteArmedId('') } }, [
      h('summary', { key: 's', className: 'iwb-rb-more-summary' }, '更多操作'),
      h('div', { key: 'menu', className: 'iwb-rb-more-menu' }, [
        h('button', { key: 'variant', type: 'button', className: 'iwb-btn tiny', disabled: busy || noKey, onClick: function () { generateVariant(detail) } }, '生成变体'),
        detail.status === 'done' ? h('button', {
          key: 'regenerate', type: 'button', className: 'iwb-btn tiny', disabled: busy || noKey,
          title: '按原参数重新生成 1 张，原结果保留在版本链中（会先确认）',
          onClick: function () { regenerateRecord(detail) },
        }, '重新生成') : null,
        h('button', { key: 'asset', type: 'button', className: 'iwb-btn tiny', onClick: function () { setAssetTarget(detail) } }, '存素材'),
        h('button', { key: 'baseline', type: 'button', className: 'iwb-btn tiny', title: '把这张结果设为角色的新基准 / 主参考', onClick: function () { openBaselineForDetail(detail) } }, '设为基准'),
        h('button', { key: 'role', type: 'button', className: 'iwb-btn tiny', onClick: function () { openRoleRef(detail) } }, '角色参考'),
        h('button', { key: 'fav', type: 'button', className: 'iwb-btn tiny', onClick: function () { toggleFavorite(detail) } }, detail.favorite ? '取消收藏' : '收藏'),
        h('button', {
          key: 'res', type: 'button',
          className: cx('iwb-btn tiny', copyFeedback.copied === detail.id && 'is-copied'),
          title: '复制 dsh-resource 图片资源地址',
          onClick: function () { copyResourceAddress(detail) },
        }, copyFeedback.copied === detail.id ? '已复制 ✓' : '复制资源地址'),
        h('button', { key: 'full', type: 'button', className: 'iwb-btn tiny', onClick: function () { openFullWorkbench(detail, 'reuse') } }, '完整工作台'),
        h('button', {
          key: 'del', type: 'button',
          className: cx('iwb-btn tiny danger', deleteArmedId === detail.id && 'confirm'),
          title: deleteArmedId === detail.id ? '再点一次确认删除；删除后图片移入回收站' : '删除这条生成记录（需要再点一次确认）',
          onClick: function () {
            if (deleteArmedId !== detail.id) setDeleteArmedId(detail.id)
            else deleteRecord(detail)
          },
          onBlur: function () { setDeleteArmedId('') },
        }, deleteArmedId === detail.id ? '确认删除' : '删除'),
      ]),
    ]),
  ])) : null

  const assistContextItems = promptContextItems({
    modeLabel: '快速创作',
    hasPrompt: !!String(prompt || '').trim(),
    styleLabel: style || '',
    aspect: aspect,
    resolution: resolution,
    refsCount: sessionRefCount,
    hasRecentResult: !!(history && history.length),
    hasPreferences: true,
  })
  const assistantNode = ai.panel ? h(PromptAssistantPanel, {
    key: 'assistant',
    ai: ai,
    contextItems: assistContextItems,
    compact: true,
    onFillChat: function () {
      const text = String(prompt || '').trim()
      if (!text) { showToast('请先输入画面描述', 'info'); return }
      requestFillChat({ text: text, fileSpecs: [] }, function () {})
      showToast('已带入对话输入框', 'success')
    },
  }) : null
  const undoNode = ai.undo ? h(AiUndoBar, { key: 'ai-undo', ai: ai }) : null

  return h('div', { className: 'iwb-root iwb-rb-root' }, [
    h('header', { key: 'head', className: 'iwb-rb-head' }, [
      h('div', { key: 'title', className: 'iwb-rb-title' }, [
        h('span', { key: 'logo', className: 'iwb-logo iwb-brand-mark iwb-rb-logo' }, h(Icon, { key: 'i', name: 'aperture', size: 15 })),
        h('span', { key: 't', className: 'iwb-rb-title-text' }, '图片工作台'),
      ]),
      h('div', { key: 'actions', className: 'iwb-rb-head-actions' }, [
        h('button', {
          key: 'help', type: 'button', className: 'iwb-icon-btn tiny iwb-shortcuts-open', title: '快捷键与帮助（?）', 'aria-label': '快捷键与帮助',
          onClick: function () { setShowShortcuts(true) },
        }, h(Icon, { name: 'help', size: 14 })),
        h('button', {
          key: 'refresh', type: 'button', className: 'iwb-icon-btn tiny', title: '刷新数据', 'aria-label': '刷新数据',
          onClick: loadData,
        }, h(Icon, { name: 'refresh', size: 14 })),
        h('button', {
          key: 'full', type: 'button', className: 'iwb-btn tiny', title: '打开完整工作台（换装、局部修改、角色出演）',
          onClick: function () { openFullWorkbench(null, '') },
        }, [h(Icon, { key: 'i', name: 'expand', size: 13 }), '完整']),
      ]),
    ]),
    h('div', { key: 'scroll', className: 'iwb-rb-scroll' }, [
      dataWarnings.length ? h('div', { key: 'data-warnings', className: 'iwb-rb-error' }, dataWarnings.join('；')) : null,
      error ? h('div', { key: 'err', className: 'iwb-rb-error' }, [
        h('span', { key: 't' }, '加载失败：' + error),
        h('button', { key: 'b', type: 'button', className: 'iwb-btn tiny', onClick: loadData }, '重试'),
      ]) : null,
      h('section', { key: 'quick', className: 'iwb-rb-card' }, [
        h('div', { key: 'h', className: 'iwb-rb-card-head' }, [
          h('div', { key: 't', className: 'iwb-rb-card-title' }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '快速创作']),
          h('span', { key: 's', className: cx('iwb-rb-hint', noKey && 'warn') }, noKey ? '未配置模型' : providerLabel),
        ]),
        assistantNode || h('textarea', {
          key: 'p', className: 'iwb-input iwb-rb-prompt', rows: 3, value: prompt,
          title: 'Ctrl + Enter 生成',
          placeholder: '描述你想生成的画面，例如：雨夜霓虹街道上的银发少女…',
          'aria-label': '快速创作画面描述',
          onChange: function (e) { ai.clearUndo(); setPrompt(e.target.value) },
          onKeyDown: function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); quickGenerate() }
          },
        }),
        assistantNode ? null : h('div', { key: 'prompt-meta', className: 'iwb-rb-prompt-meta' }, [
          h('span', { key: 'c', className: 'iwb-rb-hint' }, String(prompt || '').length + ' 字'),
        ]),
        assistantNode ? null : h('div', { key: 'tools', className: 'iwb-rb-prompt-tools' }, [
          h('button', {
            key: 'ai', type: 'button', className: 'iwb-btn tiny iwb-rb-ai',
            disabled: !assistInfo.available || ai.busy,
            title: assistInfo.available ? ('打开 AI 助手：优化 / 帮写 / 问答（使用 ' + (assistInfo.model || 'DSH 对话模型') + '）') : '当前没有可用的 DSH 对话模型',
            onClick: function () { ai.open('assist') },
          }, [h(Icon, { key: 'i', name: 'sparkles', size: 12 }), ai.busy ? 'AI 思考中…' : 'AI 助手']),
          templates.length ? h('select', {
            key: 'tpl', className: 'iwb-input small iwb-rb-tpl', value: templateId, 'aria-label': '提示词模板',
            onChange: function (e) { applyTemplate(e.target.value) },
          }, [h('option', { key: '', value: '' }, '提示词模板'), templates.map(function (t) {
            return h('option', { key: t.id, value: t.id }, (t.favorite ? '★ ' : '') + (t.name || '未命名模板'))
          })]) : null,
        ]),
        assistantNode ? null : undoNode,
        h('div', { key: 'opts', className: 'iwb-rb-opts' }, [
          h('label', { key: 'st', className: 'iwb-rb-opt' }, [
            h('span', { key: 'l' }, '画风'),
            h('select', {
              key: 's', className: 'iwb-input small', value: style, 'aria-label': '画风预设',
              onChange: function (e) { setStyle(e.target.value) },
            }, styleOptionNodes(styles, styleGroups)),
          ]),
          h('label', { key: 'a', className: 'iwb-rb-opt' }, [
            h('span', { key: 'l' }, '画幅'),
            h('select', {
              key: 's', className: 'iwb-input small', value: aspect, 'aria-label': '画幅',
              onChange: function (e) { setAspect(e.target.value) },
            }, aspects.map(function (a) { return h('option', { key: a, value: a }, a) })),
          ]),
          h('label', { key: 'r', className: 'iwb-rb-opt' }, [
            h('span', { key: 'l' }, '分辨率'),
            h('select', {
              key: 's', className: 'iwb-input small', value: resolution, 'aria-label': '分辨率',
              onChange: function (e) { setResolution(e.target.value) },
            }, resolutions.map(function (r) { return h('option', { key: r, value: r }, r) })),
          ]),
          h('label', { key: 'c', className: 'iwb-rb-opt' }, [
            h('span', { key: 'l' }, '张数'),
            h('select', {
              key: 's', className: 'iwb-input small', value: String(count), 'aria-label': '生成张数',
              onChange: function (e) { setCount(Math.max(1, Math.min(4, Number(e.target.value) || 1))) },
            }, [1, 2, 3, 4].map(function (n) { return h('option', { key: n, value: String(n) }, n + ' 张') })),
          ]),
        ]),
        h('div', { key: 'row', className: 'iwb-rb-generate-row' }, [
          supportsTransparent ? h('label', { key: 't', className: 'iwb-rb-check' }, [
            h('input', { type: 'checkbox', checked: transparent, onChange: function (e) { setTransparent(e.target.checked) } }),
            '透明背景',
          ]) : h('span', { key: 'spacer', className: 'iwb-rb-spacer' }),
          h('button', {
            key: 'go', type: 'button', className: 'iwb-btn primary iwb-rb-gen',
            title: '生成（Ctrl + Enter）',
            disabled: busy || !prompt.trim() || noKey,
            onClick: function () { quickGenerate() },
          }, [
            busy ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: 'sparkles', size: 13 }),
            h('span', { key: 't' }, busy ? '生成中…' : '生成'),
          ]),
        ]),
        sessionRefCount > 0 ? h('div', { key: 'refwarn', className: 'iwb-rb-refwarn', title: '需要沿用参考图请打开完整工作台' }, [
          h(Icon, { key: 'i', name: 'layers', size: 11 }),
          '快速创作不发送参考图（当前会话有 ' + sessionRefCount + ' 张）',
        ]) : null,
        noKey ? h('div', { key: 'foot', className: 'iwb-rb-note' }, '请先在完整工作台配置生图模型') : null,
      ]),
      job ? h('section', { key: 'job', className: 'iwb-rb-card iwb-rb-job' }, [
        h('div', { key: 'head', className: 'iwb-rb-job-head' }, [
          h('div', { key: 't', className: 'iwb-rb-card-title' }, [
            job.status === 'running' || job.status === 'submitting' ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: 'image', size: 13 }),
            job.stage || (job.status === 'running' ? '生成中…' : '处理中…'),
          ]),
          busy && job.id ? h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny danger', onClick: cancelJob }, '取消') : null,
        ]),
        h('div', { key: 'meta', className: 'iwb-rb-job-meta' }, [
          job.count ? (job.count + ' 张') : '',
          job.id ? job.id.slice(0, 20) : '',
        ].filter(Boolean).join(' · ')),
      ]) : null,
      h('section', { key: 'results', className: 'iwb-rb-card iwb-rb-results-card' }, [
        h('div', { key: 'head', className: 'iwb-rb-card-head' }, [
          h('div', { key: 't', className: 'iwb-rb-card-title' }, [h(Icon, { key: 'i', name: 'image', size: 13 }), '最近生成']),
          history.length ? h('span', { key: 's', className: 'iwb-rb-hint' }, history.length + ' 条') : null,
        ]),
        loading && !history.length ? h(Skeleton, { key: 'load', kind: 'card', count: 4, className: 'iwb-rb-skeleton', label: '读取最近生成' }) : history.length ? h('div', { key: 'grid', className: 'iwb-rb-grid' }, history.map(function (record, index) {
          return h('div', { key: record.id, className: 'iwb-rb-item' }, [
            h('button', {
              key: 'img', type: 'button', className: 'iwb-rb-thumb', title: record.prompt || '查看详情与操作',
              onClick: function () { setDetail(record) },
            }, [
              h(ResourceImage, {
                key: 'im',
                useResource: useResourceHook,
                address: historyResourceAddress(record.id, 0),
                fallbackPath: historyImagePath(record.id, 0),
                alt: record.prompt || '生成结果',
                className: 'iwb-rb-img',
              }),
              h('span', { key: 'no', className: 'iwb-rb-frame' }, String(index + 1).padStart(2, '0')),
            ]),
            h('div', { key: 'act', className: 'iwb-rb-item-actions' }, [
              h('button', {
                key: 'detail', type: 'button', className: 'iwb-btn tiny',
                title: '查看详情与操作',
                onClick: function () { setDetail(record) },
              }, '详情'),
              h('button', {
                key: 'chat', type: 'button', className: 'iwb-btn tiny',
                title: '带入当前对话输入框',
                onClick: function () { fillRecordToChat(record) },
              }, [h(Icon, { key: 'i', name: 'send', size: 11 }), '带入对话']),
            ]),
          ])
        })) : h(EmptyState, {
          key: 'empty',
          compact: true,
          className: 'iwb-rb-empty',
          icon: 'image',
          title: '还没有生成结果',
          desc: '写一句描述，生成后会显示在这里。',
          actions: [h('button', { key: 'b', type: 'button', className: 'iwb-btn tiny', onClick: function () { openFullWorkbench(null, '') } }, '打开完整工作台')],
        }),
      ]),
    ]),
    detailNode,
    showShortcuts ? h(ShortcutHelpModal, { key: 'shortcuts', open: true, onClose: function () { setShowShortcuts(false) } }) : null,
    h(GenerateConfirmModal, {
      key: 'confirm',
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm,
    }),
    assetTarget ? h(SaveHistoryAssetModal, {
      key: 'save-asset',
      record: assetTarget,
      toast: showToast,
      onClose: function () { setAssetTarget(null) },
    }) : null,
    roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
      key: 'role-ref',
      record: roleRefTarget.record,
      mode: roleRefTarget.mode || 'ref',
      defaultRoleId: roleRefTarget.defaultRoleId || '',
      defaultRefRole: roleRefTarget.defaultRefRole || '',
      defaultLabel: roleRefTarget.defaultLabel || '',
      roles: roleOptions,
      toast: showToast,
      onClose: function () { setRoleRefTarget(null) },
      onSaved: function () { /* 角色库刷新由下一次打开角色面板完成 */ },
    }) : null,
    toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind) }, toast.message) : null,
  ])
}

export { ResourceImageInner, ResourceImage, RightbarWorkbench }
