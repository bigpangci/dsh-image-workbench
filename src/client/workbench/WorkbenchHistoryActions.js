// 工作台历史结果复用、收藏、删除与重试动作：从 WorkbenchPanel 拆出的闭包工厂。
import { sessionJobKey } from '../session.js'
import { ACTIVE_CREATE_JOB_KEY, apiDelete, apiPost, taskStore, writeStoredJob } from '../shared/api.js'
import { FALLBACK_MODES, isSelectableMode } from '../shared/constants.js'
import { historyImagePath } from '../shared/paths.js'

export function createWorkbenchHistoryActions(ctx) {
  const { activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef, genConfirm, historyFavOnly, job, mode, modes, onMissingPreset, options, presets, prompt, refreshHistory, resolutions, setAspect, setDrafts, setEditKind, setHistory, setHistoryView, setJob, setMode, setModelPresetId, setPrompt, setRequirementEdits, setResolution, setActiveShotId, setSlots, setStyle, setStyleDrafts, setTargetSlot, setTransparent, setWorkspace, showToast, style, styleDrafts } = ctx
  function saveStyleDraft(modeId, value) {
    if (typeof setStyleDrafts !== 'function') return
    setStyleDrafts(function (prev) { return Object.assign({}, prev, { [modeId]: String(value || '') }) })
  }
  function reuseRecord(record, options) {
    if (!record || !record.files || !record.files[0]) return false
    const opts = options && typeof options === 'object' ? options : {}
    const hasPreset = Array.isArray(presets) && presets.length > 0
    const recordPresetExists = !!(record.presetId && hasPreset && presets.some(function (p) { return p.id === record.presetId }))
    if (record.presetId && !recordPresetExists && !opts.presetId) {
      showToast('原模型预设已不存在，请选择替代预设', 'error')
      return false
    }
    if (mode !== 'edit' || editKind !== 'edit') {
      setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
      const def = findModeDef(modes, 'edit')
      saveStyleDraft(effectiveMode, style)
      setEditKind('edit')
      setMode('edit')
      setPrompt(drafts.edit !== undefined ? drafts.edit : (def.prompt || ''))
      setStyle(styleDrafts && styleDrafts.edit !== undefined ? styleDrafts.edit : '')
    }
    const nextPresetId = opts.presetId || (recordPresetExists ? record.presetId : '')
    if (nextPresetId && typeof setModelPresetId === 'function') setModelPresetId(nextPresetId)
    if (typeof opts.promptOverride === 'string' && opts.promptOverride.trim()) setPrompt(opts.promptOverride.trim())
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
    if (typeof setActiveShotId === 'function') setActiveShotId('')
    setWorkspace('create')
    showToast('已放入「原图」槽位，可以继续修改', 'success')
    return true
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

  function reuseParams(record, overrides) {
    if (!record) return false
    const opts = overrides && typeof overrides === 'object' ? overrides : {}
    const hasPreset = Array.isArray(presets) && presets.length > 0
    const recordPresetExists = !!(record.presetId && hasPreset && presets.some(function (p) { return p.id === record.presetId }))
    if (record.presetId && !recordPresetExists && !opts.presetId) {
      showToast('原模型预设已不存在，请选择替代预设', 'error')
      return false
    }
    const rawMode = record.mode === 'style' ? 'style' : (record.mode || 'free')
    const legacySheet = rawMode === 'sheet'
    const nextMode = rawMode === 'style' ? 'edit' : (isSelectableMode(rawMode) && !legacySheet ? rawMode : 'free')
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    saveStyleDraft(effectiveMode, style)
    setEditKind(rawMode === 'style' ? 'style' : 'edit')
    setMode(nextMode)
    setPrompt(record.prompt || '')
    setStyle(record.style || '')
    saveStyleDraft(rawMode === 'style' ? 'style' : nextMode, record.style || '')
    setRequirementEdits(function (prev) {
      const next = Object.assign({}, prev)
      const reqKey = rawMode === 'style' ? 'style' : nextMode
      if (record.requirement !== undefined) next[reqKey] = record.requirement || (legacySheet ? (FALLBACK_MODES.sheet.requirement || '') : '')
      else if (legacySheet) next[reqKey] = FALLBACK_MODES.sheet.requirement || ''
      else delete next[reqKey]
      return next
    })
    if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect)
    if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution)
    const nextPresetId = opts.presetId || (recordPresetExists ? record.presetId : '')
    if (nextPresetId && Array.isArray(presets) && presets.some(function (p) { return p.id === nextPresetId }) && typeof setModelPresetId === 'function') setModelPresetId(nextPresetId)
    setTransparent(record.background === 'transparent' && options.supportsTransparent !== false)
    if (typeof setActiveShotId === 'function') setActiveShotId('')
    setWorkspace('create')
    showToast(
      legacySheet
        ? '旧版「设定图 / 三视图」模式已下线，已按自由创作复用提示词与参数'
        : (record.refs && record.refs.length ? '已复用参数；参考图需要重新选择' : '已复用提示词与参数'),
      'success',
    )
    return true
  }

  async function retryDownloadRecord(record) {
    if (!record || !record.id) return
    try {
      const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/download-retry', {})
      const updated = res && res.record
      if (updated) {
        setHistoryView(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
        setHistory(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
      } else {
        await refreshHistory()
      }
      showToast('已重新下载结果并保存', 'success')
    } catch (e) {
      showToast('重试下载失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function runHistoryGenerationFlow(record, overridePrompt, retryOptions, flowMode) {
    if (!record) return
    const isRegenerate = flowMode === 'regenerate'
    if (job && (job.status === 'running' || job.status === 'submitting')) {
      showToast('已有生成任务进行中，请稍候', 'error')
      return
    }
    const opts = retryOptions && typeof retryOptions === 'object' ? retryOptions : {}
    const promptOverride = !isRegenerate && typeof overridePrompt === 'string' && overridePrompt.trim() ? overridePrompt.trim().slice(0, 4000) : ''
    const chosenPresetId = typeof opts.presetId === 'string' ? opts.presetId : ''
    const flowLabel = isRegenerate ? '重新生成' : '重试'
    if (record.presetId && !chosenPresetId && Array.isArray(presets) && presets.length && !presets.some(function (p) { return p.id === record.presetId })) {
      if (typeof onMissingPreset === 'function') {
        onMissingPreset({
          record: record,
          overridePrompt: promptOverride,
          mode: isRegenerate ? 'regenerate' : 'retry',
          missingPresetId: record.presetId || '',
          missingPresetName: record.presetName || '',
        })
        return
      }
    }
    setJob({
      id: '', status: 'submitting',
      stage: isRegenerate ? '准备重新生成…' : (promptOverride ? '准备按建议重跑…' : '准备重试提示词…'),
      items: [], count: 1,
    })
    try {
      const basePath = '/history/' + encodeURIComponent(record.id)
      const previewRes = await apiPost(basePath + (isRegenerate ? '/regenerate/preview' : '/retry/preview'), {
        sessionId: activeSessionId,
        ...(chosenPresetId ? { presetId: chosenPresetId } : {}),
        ...(promptOverride ? { prompt: promptOverride } : {}),
      })
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setJob(null)
      genConfirm.open({
        title: isRegenerate ? '确认重新生成' : (promptOverride ? '确认按建议重跑' : '确认重试任务'),
        subtitle: isRegenerate
          ? '将按这条已保存的结果重新生成 1 张，原结果会保留在版本链中，请核对本次执行的提示词'
          : (promptOverride ? '将使用 AI 评图建议的提示词重新生成，请核对本次执行的提示词' : '将使用保存的参数与提示词重新生成，请核对本次执行的提示词'),
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: isRegenerate ? '确认重新生成' : (promptOverride ? '确认按建议重跑' : '确认重试'),
        note: isRegenerate
          ? '重新生成会重新调用模型生成 1 张图片，可能产生费用；原结果不会删除。'
          : (promptOverride ? '按建议重跑会重新调用模型生成 1 张图片，可能产生费用。' : '重试会重新调用模型生成 1 张图片，可能产生费用。'),
        onCancel: function () { setJob(null); taskStore.set('create', null) },
        onConfirm: async function (token, confirmOpts) {
          setJob({ id: '', status: 'submitting', stage: isRegenerate ? '提交重新生成任务…' : '提交重试任务…', items: [], count: 1 })
          try {
            const r = await apiPost(basePath + (isRegenerate ? '/regenerate' : '/retry'), {
              confirmToken: token,
              sessionId: activeSessionId,
              budgetOverride: !!(confirmOpts && confirmOpts.budgetOverride),
            })
            if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: 1, savedAt: Date.now() })
            const runningStage = isRegenerate ? '重新生成中…' : '重试中…'
            setJob({ id: r.jobId, status: 'running', stage: runningStage, items: [], count: 1 })
            taskStore.set('create', { id: r.jobId, status: 'running', stage: runningStage, count: 1, sessionId: activeSessionId })
            showToast(isRegenerate ? '已提交重新生成任务' : '已提交重试任务', 'info')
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
      const message = String((e && e.message) || e)
      if (record.presetId && !chosenPresetId && message.indexOf('模型预设不存在') >= 0 && typeof onMissingPreset === 'function') {
        onMissingPreset({
          record: record,
          overridePrompt: promptOverride,
          mode: isRegenerate ? 'regenerate' : 'retry',
          missingPresetId: record.presetId || '',
          missingPresetName: record.presetName || '',
        })
        return
      }
      showToast(flowLabel + '准备失败：' + message, 'error')
    }
  }

  async function retryHistoryRecord(record, overridePrompt, retryOptions) {
    return runHistoryGenerationFlow(record, overridePrompt, retryOptions, 'retry')
  }

  async function regenerateHistoryRecord(record, retryOptions) {
    return runHistoryGenerationFlow(record, '', retryOptions, 'regenerate')
  }

  return { reuseRecord, toggleHistoryFavorite, deleteHistoryRecord, reuseParams, retryHistoryRecord, regenerateHistoryRecord, retryDownloadRecord }
}
