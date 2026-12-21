// 工作台 AI 评图与参考图理解控制器：从 WorkbenchPanel 拆出的闭包工厂。
import { apiGet, apiPost } from '../shared/api.js'
import { saveRefAnalysisCache } from '../shared/ai-assist.js'
import { SLOT_ORDER, isSelectableMode } from '../shared/constants.js'
import { roleUsageOfRecord } from '../shared/format.js'

export function createWorkbenchReview(ctx) {
  const { effectiveMode, projectId, prompt, refAnalyzeState, refreshHistory, refreshLibrary, setHistory, setHistoryView, setPrompt, setRefAnalyzeState, setRefBatchState, setReviewBatchState, setReviewState, setActiveShotId, setStyle, setTargetSlot, setWorkspace, showToast, switchMode } = ctx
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

  async function runBatchReview(records, force) {
    const ids = (Array.isArray(records) ? records : [])
      .filter(function (r) { return r && r.status === 'done' && r.id })
      .map(function (r) { return r.id })
    if (!ids.length) {
      showToast('当前列表没有可评图的完成结果', 'info')
      return
    }
    if (setReviewBatchState) setReviewBatchState({ busy: true, jobId: '', total: ids.length, job: null, result: null, error: '' })
    try {
      const started = await apiPost('/history/review/batch', {
        historyIds: ids,
        projectId: projectId || '',
        force: force === true,
      })
      const jobId = started && started.jobId
      if (!jobId) throw new Error('批量评图没有返回任务 id')
      if (setReviewBatchState) setReviewBatchState({ busy: true, jobId: jobId, total: ids.length, job: null, result: null, error: '' })
      let job = null
      for (let i = 0; i < 600; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, 700) })
        job = await apiGet('/job?id=' + encodeURIComponent(jobId))
        if (!job || job.status !== 'running') break
        if (setReviewBatchState) setReviewBatchState({ busy: true, jobId: jobId, total: ids.length, job: job, result: null, error: '' })
      }
      if (!job || job.status === 'running') throw new Error('批量评图超时，可在任务中心查看')
      const result = job.result || null
      if (refreshHistory) await refreshHistory()
      if (setReviewBatchState) setReviewBatchState({ busy: false, jobId: jobId, total: ids.length, job: job, result: result, error: job.status === 'failed' ? (job.error || '批量评图失败') : '' })
      if (job.status === 'done') {
        const summary = result
          ? ('批量评图完成：新评 ' + (result.reviewed || 0) + ' 张' + (result.alreadyReviewed ? '，跳过已有 ' + result.alreadyReviewed + ' 张' : '') + (result.failed ? '，失败 ' + result.failed + ' 张' : '') + (result.averageOverall != null ? '，平均 ' + result.averageOverall + ' 分' : ''))
          : '批量评图完成'
        showToast(summary, result && result.failed ? 'info' : 'success')
      } else {
        showToast(job.error || '批量评图失败', 'error')
      }
    } catch (e) {
      const message = String((e && e.message) || e)
      if (setReviewBatchState) setReviewBatchState(function (prev) { return Object.assign({}, prev || { total: ids.length }, { busy: false, error: message }) })
      showToast('批量评图失败：' + message, 'error')
    }
  }

  function applyReviewPrompt(text) {
    const next = String(text || '').trim()
    if (!next) return
    setPrompt(next)
    setReviewState(null)
    if (typeof setActiveShotId === 'function') setActiveShotId('')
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

  async function runReferenceAnalyze(ref, force) {
    if (!ref) return
    const source = sourceOfRef(ref)
    if (!source) { showToast('这个参考图来源暂不支持 AI 理解参考图', 'error'); return }
    setRefAnalyzeState(function (prev) {
      const keep = prev && prev.ref === ref
      return { ref: ref, busy: true, result: keep ? prev.result : null, error: '', saving: false }
    })
    try {
      const r = await apiPost('/reference/analyze', {
        source: source,
        prompt: prompt,
        mode: effectiveMode,
        projectId: projectId || '',
        name: ref.name || ref.label || '',
        force: force === true,
      })
      if (r && r.analysis) saveRefAnalysisCache(ref, r.analysis)
      setRefAnalyzeState(function (prev) {
        if (!prev || prev.ref !== ref) return prev
        return Object.assign({}, prev, { busy: false, result: r.analysis, cached: r.cached === true, error: '' })
      })
      if (r && r.cached === true) showToast('已读取参考图分析缓存', 'info')
    } catch (e) {
      setRefAnalyzeState(function (prev) {
        if (!prev || prev.ref !== ref) return prev
        return Object.assign({}, prev, { busy: false, error: String((e && e.message) || e) })
      })
    }
  }

  async function runBatchReferenceAnalyze(refs) {
    const list = (Array.isArray(refs) ? refs : []).map(function (ref) {
      return { ref: ref, source: sourceOfRef(ref) }
    }).filter(function (x) { return !!x.source })
    if (!list.length) { showToast('没有可批量理解的参考图', 'info'); return }
    if (setRefBatchState) setRefBatchState({ busy: true, refs: refs, result: null, error: '' })
    try {
      const r = await apiPost('/reference/analyze/batch', {
        items: list.slice(0, 8).map(function (x) {
          return { source: x.source, name: x.ref.name || x.ref.label || '' }
        }),
        prompt: prompt,
        mode: effectiveMode,
        projectId: projectId || '',
      })
      if (r && Array.isArray(r.items)) {
        r.items.forEach(function (item, index) {
          const entry = list[index]
          if (entry && entry.ref && item && item.ok && item.analysis) saveRefAnalysisCache(entry.ref, item.analysis)
        })
      }
      if (setRefBatchState) setRefBatchState({ busy: false, refs: refs, result: r, error: '' })
    } catch (e) {
      if (setRefBatchState) setRefBatchState({ busy: false, refs: refs, result: null, error: String((e && e.message) || e) })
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
    const legacySheet = analysis.suggestedMode === 'sheet'
    if (analysis.suggestedMode && !legacySheet && isSelectableMode(analysis.suggestedMode)) switchMode(analysis.suggestedMode)
    if (analysis.suggestedStyle) setStyle(analysis.suggestedStyle)
    if (analysis.suggestedSlot && SLOT_ORDER.indexOf(analysis.suggestedSlot) >= 0) setTargetSlot(analysis.suggestedSlot)
    setRefAnalyzeState(null)
    showToast(
      legacySheet
        ? '旧版设定图模式已下线，已应用画风 / 槽位建议；角色三视图请到角色库生成转面板'
        : '已应用参考图建议的模式 / 画风 / 槽位',
      'success',
    )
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
  return { patchHistoryRecord, runImageReview, openImageReview, runBatchReview, applyReviewPrompt, sourceOfRef, runReferenceAnalyze, runBatchReferenceAnalyze, applyRefAnalysisPrompt, applyRefAnalysisSettings, saveRefAnalysisAsset }
}
