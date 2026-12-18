// 工作台 AI 评图与参考图理解控制器：从 WorkbenchPanel 拆出的闭包工厂。
import { apiPost } from '../shared/api.js'
import { FALLBACK_MODES, SLOT_ORDER } from '../shared/constants.js'
import { roleUsageOfRecord } from '../shared/format.js'

export function createWorkbenchReview(ctx) {
  const { effectiveMode, projectId, prompt, refAnalyzeState, refreshLibrary, setHistory, setHistoryView, setPrompt, setRefAnalyzeState, setReviewState, setStyle, setTargetSlot, setWorkspace, showToast, switchMode } = ctx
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
  return { patchHistoryRecord, runImageReview, openImageReview, applyReviewPrompt, sourceOfRef, runReferenceAnalyze, applyRefAnalysisPrompt, applyRefAnalysisSettings, saveRefAnalysisAsset }
}
