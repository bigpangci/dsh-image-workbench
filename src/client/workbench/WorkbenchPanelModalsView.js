// 工作台弹窗与浮层视图：从 WorkbenchPanel 拆出的纯渲染片段。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { ImageReviewModal } from '../modals/ImageReviewModal.js'
import { ProjectManagerModal } from '../modals/ProjectManagerModal.js'
import { PromptDetailModal } from '../modals/PromptDetailModal.js'
import { ReferenceAnalyzeModal } from '../modals/ReferenceAnalyzeModal.js'
import { ReferenceBatchModal } from '../modals/ReferenceBatchModal.js'
import { cx } from '../shared/api.js'
import { ZoomableImage } from '../shared/gallery.js'
import { h } from '../shared/react.js'
import { Icon, Img } from '../shared/ui.js'
import { BatchReviewModal, CompareModal, HistoryToRoleRefModal, SaveHistoryAssetModal, TaskCenterModal, TemplateSaveModal } from './HistoryModals.js'

function renderLightbox(lightbox, lightboxRef, setLightbox, runReferenceAnalyze) {
  if (!lightbox) return null
  const items = Array.isArray(lightbox.items) && lightbox.items.length
    ? lightbox.items
    : [{ path: lightbox.path || '', caption: lightbox.caption || '' }]
  const index = Math.max(0, Math.min(items.length - 1, Number(lightbox.index) || 0))
  const current = items[index] || {}
  const path = current.path || ''
  const caption = current.caption || ''
  function setIndex(next) {
    if (items.length < 2) return
    const i = (next + items.length) % items.length
    const item = items[i] || {}
    setLightbox(Object.assign({}, lightbox, {
      items: items,
      index: i,
      path: item.path || '',
      caption: item.caption || '',
      ref: Object.prototype.hasOwnProperty.call(item, 'ref') ? (item.ref || null) : lightbox.ref,
    }))
  }
  return h('div', {
    className: 'iwb-lightbox', ref: lightboxRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': '图片预览',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setLightbox(null) },
  }, [
    lightbox.ref && typeof runReferenceAnalyze === 'function' ? h('button', {
      key: 'analyze', type: 'button', className: 'iwb-btn small iwb-lightbox-analyze',
      onClick: function () { const ref = lightbox.ref; setLightbox(null); runReferenceAnalyze(ref) },
    }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), 'AI 理解']) : null,
    items.length > 1 ? h('button', {
      key: 'prev', type: 'button', className: 'iwb-lightbox-nav prev', 'aria-label': '上一张', title: '上一张（←）',
      onClick: function () { setIndex(index - 1) },
    }, h(Icon, { name: 'chevronLeft', size: 22 })) : null,
    items.length > 1 ? h('button', {
      key: 'next', type: 'button', className: 'iwb-lightbox-nav next', 'aria-label': '下一张', title: '下一张（→）',
      onClick: function () { setIndex(index + 1) },
    }, h(Icon, { name: 'chevronRight', size: 22 })) : null,
    h('div', { key: 'in', className: 'iwb-lightbox-inner' }, [
      h(ZoomableImage, {
        key: 'im', path: path, alt: caption || '', kind: 'app',
        corner: h('button', {
          key: 'x', type: 'button', className: 'iwb-icon-btn iwb-lightbox-close',
          'aria-label': '关闭图片预览', title: '关闭（Esc）', onClick: function () { setLightbox(null) },
        }, h(Icon, { name: 'x', size: 20 })),
      }),
      caption || items.length > 1 ? h('div', { key: 'caprow', className: 'iwb-lightbox-caprow' }, [
        caption ? h('div', { key: 'cap', className: 'iwb-lightbox-cap' }, caption) : null,
        items.length > 1 ? h('span', { key: 'cnt', className: 'iwb-lightbox-counter' }, (index + 1) + ' / ' + items.length) : null,
      ]) : null,
      items.length > 1 ? h('div', { key: 'strip', className: 'iwb-lightbox-strip' }, items.map(function (it, i) {
        return h('button', {
          key: i, type: 'button',
          className: cx('iwb-lightbox-strip-item', i === index && 'active'),
          title: (it && it.caption) || ('第 ' + (i + 1) + ' 张'),
          onClick: function () { setIndex(i) },
        }, h(Img, { key: 'im', path: (it && (it.thumb || it.path)) || '', alt: (it && it.caption) || '' }))
      })) : null,
    ]),
  ])
}

function renderWorkbenchModals(v) {
  const { MemoConfigModal, applyRefAnalysisPrompt, applyRefAnalysisSettings, applyReviewPrompt, applyReviewSuggestionEdit, assetSaveTarget, closeCompare, compareA, compareB, genConfirm, handleAssetSaved, handleProjectDeleted, handleProjectsChanged, handleRoleRefSaved, lightbox, lightboxRef, openJobWorkspace, projectId, projects, promptAssist, promptViewRecord, refAnalyzeState, refreshJobs, refreshProjects, reviewState, roleRefTarget, roles, runImageReview, runReferenceAnalyze, saveRefAnalysisAsset, saveTemplateDraft, selectProject, setAssetSaveTarget, setLightbox, setPromptViewRecord, setRefAnalyzeState, setReviewState, setRoleRefTarget, setShowProjectModal, setShowTasks, setTemplateDraft, showConfig, showProjectModal, showTasks, showToast, stableApplyProjectShot, stableCancelTaskJob, stableCloseConfig, stableOnSavedConfig, stableOnStorageSaved, taskCancelBusy, taskJobs, taskJobsBusy, templateDraft, toast } = v
  return [
    h(MemoConfigModal, {
      key: 'config',
      open: showConfig,
      onClose: stableCloseConfig,
      onSaved: stableOnSavedConfig,
      onStorageSaved: stableOnStorageSaved,
      sessionId: v.sessionId || '',
      projectId: projectId || '',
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
      onAnalyzeReference: v.stableAnalyzeReference,
      onApplyPrompt: v.applyReviewPrompt,
    }),
    v.reviewBatchState ? h(BatchReviewModal, {
      key: 'batch-review',
      state: v.reviewBatchState,
      onClose: v.stableCloseBatchReview,
    }) : null,
    h(TaskCenterModal, {
      key: 'task-center',
      open: showTasks,
      jobs: taskJobs,
      loading: taskJobsBusy,
      cancelBusy: taskCancelBusy,
      onClose: function () { setShowTasks(false) },
      onRefresh: function () { refreshJobs(false) },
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
      onApplySuggestionEdit: function (prompt) {
        const record = reviewState.record
        if (applyReviewSuggestionEdit) applyReviewSuggestionEdit(record, prompt)
      },
      onRetrySuggestion: function (prompt) {
        const record = reviewState.record
        setReviewState(null)
        if (v.stableRetrySuggestion) v.stableRetrySuggestion(record, prompt)
      },
    }) : null,
    refAnalyzeState && refAnalyzeState.ref ? h(ReferenceAnalyzeModal, {
      key: 'ref-analyze',
      state: refAnalyzeState,
      onClose: function () { setRefAnalyzeState(null) },
      onRetry: function () { runReferenceAnalyze(refAnalyzeState.ref, true) },
      onApplyPrompt: applyRefAnalysisPrompt,
      onApplySettings: applyRefAnalysisSettings,
      onSaveAsset: saveRefAnalysisAsset,
    }) : null,
    v.refBatchState ? h(ReferenceBatchModal, {
      key: 'ref-batch',
      state: v.refBatchState,
      onClose: function () { if (v.setRefBatchState) v.setRefBatchState(null) },
      onRetry: function () { if (v.stableAnalyzeRefs && v.refBatchState.refs) v.stableAnalyzeRefs(v.refBatchState.refs) },
      onApplyPrompt: function (analysis) {
        if (v.setRefBatchState) v.setRefBatchState(null)
        applyRefAnalysisPrompt(analysis)
      },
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
      roles: roles,
      assistAvailable: !!(promptAssist && promptAssist.available),
      assistModel: (promptAssist && promptAssist.model) || '',
      toast: showToast,
    }),
    toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind), role: 'status' }, [
      h('span', { key: 'i', className: 'iwb-toast-icon', 'aria-hidden': true }, toast.kind === 'success' ? '✓' : toast.kind === 'error' ? '!' : 'i'),
      h('span', { key: 't' }, toast.message),
    ]) : null,
    renderLightbox(lightbox, lightboxRef, setLightbox, runReferenceAnalyze)
  ]
}

export { renderWorkbenchModals }
