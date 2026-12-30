// 工作台弹窗与浮层视图：从 WorkbenchPanel 拆出的纯渲染片段。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { ImageReviewModal } from '../modals/ImageReviewModal.js'
import { PromptDetailModal } from '../modals/PromptDetailModal.js'
import { ReferenceAnalyzeModal } from '../modals/ReferenceAnalyzeModal.js'
import { ReferenceBatchModal } from '../modals/ReferenceBatchModal.js'
import { cx, prefetchBlobUrl } from '../shared/api.js'
import { ZoomableImage } from '../shared/gallery.js'
import { lightboxItemView } from '../shared/lightbox.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img, useCopyFeedback } from '../shared/ui.js'
import { BatchReviewModal, CompareModal, HistoryToRoleRefModal, SaveHistoryAssetModal, TaskCenterModal, TemplateSaveModal } from './HistoryModals.js'

function LightboxView(props) {
  const { lightbox, lightboxRef, setLightbox, runReferenceAnalyze } = props
  const items = lightbox
    ? (Array.isArray(lightbox.items) && lightbox.items.length
      ? lightbox.items
      : [{ path: lightbox.path || '', caption: lightbox.caption || '' }])
    : []
  const count = items.length
  const index = Math.max(0, Math.min(count - 1, Number(lightbox.index) || 0))
  const current = items[index] || {}
  const path = current.path || ''
  const caption = current.caption || ''
  const view = lightboxItemView(current)
  const feedback = useCopyFeedback()
  const stripRef = useRef(null)
  const [checker, setChecker] = useState(false)
  const [infoHidden, setInfoHidden] = useState(false)
  const [immersive, setImmersive] = useState(false)
  useEffect(() => {
    function release() { setImmersive(false) }
    function up(e) { if (e.code === 'Space') release() }
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
    }
  }, [])
  const [armedAction, setArmedAction] = useState('')

  useEffect(function () {
    setChecker(false)
    setArmedAction('')
  }, [path])

  // 胶片带只横向滚动，不重建整页；当前项在可视区内时不滚动，离开时才把它带到中间。
  useEffect(function () {
    if (!lightbox || count < 2) return
    const box = stripRef.current
    if (!box) return
    const active = box.querySelector('[data-active="true"]')
    if (!active) return
    const boxRect = box.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    const margin = 8
    if (activeRect.left >= boxRect.left + margin && activeRect.right <= boxRect.right - margin) return
    const currentLeft = box.scrollLeft
    const activeLeft = activeRect.left - boxRect.left + currentLeft
    const target = activeLeft - (box.clientWidth - activeRect.width) / 2
    const max = Math.max(0, box.scrollWidth - box.clientWidth)
    const next = Math.max(0, Math.min(max, target))
    if (Math.abs(next - currentLeft) < 1) return
    box.scrollLeft = next
  }, [index, path, count])

  // 预取前后图片并提前解码，切换上一张 / 下一张时不出现空白加载帧。
  useEffect(function () {
    if (!lightbox || count < 2) return
    const offsets = [-2, -1, 1, 2]
    offsets.forEach(function (off) {
      const item = items[(index + off + count * 4) % count]
      if (item && item.path) prefetchBlobUrl(item.path)
    })
  }, [lightbox, index, count, path])

  if (!lightbox) return null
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
  const activeRef = Object.prototype.hasOwnProperty.call(current, 'ref') ? (current.ref || null) : (lightbox.ref || null)
  const copyTarget = view.body || view.title
  const copied = feedback.copied === 'lightbox'
  const itemActions = Array.isArray(current.actions) ? current.actions : []
  const primaryAction = itemActions.find(function (action) { return action && action.key === 'edit' }) || null
  const moreActions = itemActions.filter(function (action) { return action && action.key !== 'edit' })
  function runItemAction(action) {
    if (!action) return
    const key = action.key || action.label
    if (action.danger && armedAction !== key) { setArmedAction(key); return }
    setArmedAction('')
    setLightbox(null)
    if (typeof action.onClick === 'function') action.onClick()
  }

  return h('div', {
    className: 'iwb-lightbox', ref: lightboxRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': '图片预览',
    onMouseDown: function (e) { if (e.target === e.currentTarget) setLightbox(null) },
  }, [
    h('div', {
      key: 'shell', className: cx('iwb-lb-shell', infoHidden && 'info-hidden', immersive && 'immersive'),
      onKeyDown: e => {
        if (e.code !== 'Space' || e.target.closest('input,textarea,button,select,[contenteditable]')) return
        e.preventDefault()
        setImmersive(true)
      },
    }, [
      h('header', { key: 'head', className: 'iwb-lb-head' }, [
        h('div', { key: 'copy', className: 'iwb-lb-head-copy' }, [
          h('span', { key: 'kind', className: 'iwb-lb-kind' }, view.kindLabel),
          h('h2', { key: 'title', id: 'iwb-lb-title', className: 'iwb-lb-title', title: view.title }, view.title),
        ]),
        count > 1 ? h('span', { key: 'count', className: 'iwb-lb-counter' }, (index + 1) + ' / ' + count) : null,
        h('button', {
          key: 'info', type: 'button', className: 'iwb-btn small', 'aria-expanded': !infoHidden,
          onClick: () => setInfoHidden(v => !v),
        }, infoHidden ? '显示信息' : '收起信息'),
        h('button', {
          key: 'x', type: 'button', className: 'iwb-icon-btn iwb-lb-close',
          'aria-label': '关闭图片预览', title: '关闭（Esc）', onClick: function () { setLightbox(null) },
        }, h(Icon, { name: 'x', size: 19 })),
      ]),
      h('div', { key: 'body', className: 'iwb-lb-body' }, [
        h('section', {
          key: 'stage', tabIndex: 0, className: cx('iwb-lb-stage', checker && 'is-checker'), 'aria-label': '图片查看区',
          onPointerDown: e => { if (!e.target.closest('button')) e.currentTarget.focus({ preventScroll: true }) },
        }, [
          count > 1 ? h('button', {
            key: 'prev', type: 'button', className: 'iwb-lb-nav prev', 'aria-label': '上一张', title: '上一张（←）',
            onClick: function () { setIndex(index - 1) },
          }, h(Icon, { name: 'chevronLeft', size: 21 })) : null,
          h('div', { key: 'canvas', className: 'iwb-lb-canvas' }, h(ZoomableImage, {
            key: 'im', path: path, alt: view.title, kind: 'app',
          })),
          count > 1 ? h('section', { key: 'film', className: 'iwb-lb-film' }, [
            h('div', { key: 'label', className: 'iwb-lb-label' }, '本组图片'),
            h('div', { key: 'strip', className: 'iwb-lb-strip', ref: stripRef }, items.map(function (it, i) {
              const itemTitle = lightboxItemView(it).title
              return h('button', {
                key: i, type: 'button',
                className: cx('iwb-lb-strip-item', i === index && 'active'),
                'data-active': i === index ? 'true' : undefined,
                'aria-label': '第 ' + (i + 1) + ' 张：' + itemTitle,
                'aria-current': i === index ? 'true' : undefined,
                title: itemTitle,
                onClick: function () { setIndex(i) },
              }, h(Img, { key: 'im', path: (it && (it.thumb || it.path)) || '', alt: itemTitle }))
            })),
          ]) : null,
          count > 1 ? h('button', {
            key: 'next', type: 'button', className: 'iwb-lb-nav next', 'aria-label': '下一张', title: '下一张（→）',
            onClick: function () { setIndex(index + 1) },
          }, h(Icon, { name: 'chevronRight', size: 21 })) : null,
          h('div', { key: 'stage-foot', className: 'iwb-lb-stage-foot' }, [
            h('span', { key: 'hint', className: 'iwb-lb-zoom-hint' }, '滚轮缩放 · 双击切换 · 聚焦画面后按住空格隐藏工具'),
            h('button', {
              key: 'checker', type: 'button', className: cx('iwb-lb-bg-btn', checker && 'is-active'),
              'aria-pressed': checker, title: '切换透明背景棋盘格',
              onClick: function () { setChecker(function (v) { return !v }) },
            }, '棋盘格'),
          ]),
        ]),
        h('aside', { key: 'info', className: 'iwb-lb-info', 'aria-label': '图片信息' }, [
          h('div', { key: 'scroll', className: 'iwb-lb-info-scroll' }, [
            view.body ? h('section', { key: 'desc', className: 'iwb-lb-block' }, [
              h('div', { key: 'label', className: 'iwb-lb-label' }, '提示词 / 说明'),
              h('p', { key: 'text', className: 'iwb-lb-body-text' }, view.body),
            ]) : null,
            view.meta.length ? h('section', { key: 'meta', className: 'iwb-lb-block' }, [
              h('div', { key: 'label', className: 'iwb-lb-label' }, '图片信息'),
              h('div', { key: 'chips', className: 'iwb-lb-meta' }, view.meta.map(function (part, i) {
                return h('span', { key: i, className: 'iwb-lb-meta-chip' }, part)
              })),
            ]) : null,
            h('section', { key: 'actions', className: 'iwb-lb-block' }, [
              h('div', { key: 'label', className: 'iwb-lb-label' }, '操作'),
              h('div', { key: 'row', className: 'iwb-lb-actions' }, [
                h('button', {
                  key: 'copy', type: 'button', className: 'iwb-btn small', disabled: !copyTarget,
                  title: copied ? '已复制到剪贴板' : '复制完整说明到剪贴板',
                  onClick: function () { feedback.copy('lightbox', copyTarget) },
                }, copied ? '已复制' : '复制提示词'),
                activeRef && typeof runReferenceAnalyze === 'function' ? h('button', {
                  key: 'analyze', type: 'button', className: 'iwb-btn small',
                  onClick: function () { setLightbox(null); runReferenceAnalyze(activeRef) },
                }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), 'AI 理解参考图']) : null,
                primaryAction ? (function (action) {
                  const key = action.key || action.label
                  return h('button', {
                    key: 'item-primary', type: 'button', className: 'iwb-btn small primary',
                    disabled: !!action.disabled, title: action.title || action.label,
                    onClick: function () { runItemAction(action) },
                  }, action.label)
                })(primaryAction) : null,
                moreActions.length ? h('details', { key: 'more', className: 'iwb-lb-more' }, [
                  h('summary', { key: 's', className: 'iwb-btn small' }, '更多操作'),
                  h('div', { key: 'm', className: 'iwb-lb-more-menu' }, moreActions.map(function (action) {
                    const key = action.key || action.label
                    const armed = !!action.danger && armedAction === key
                    return h('button', {
                      key: 'item-' + key, type: 'button',
                      className: cx('iwb-btn small', action.active && 'active', action.danger && 'danger', armed && 'confirm'),
                      disabled: !!action.disabled,
                      title: armed ? '再点一次确认' : (action.title || action.label),
                      onClick: function () { runItemAction(action) },
                    }, armed ? (action.confirmLabel || '确认') : action.label)
                  })),
                ]) : null,
              ]),
            ]),
            h('p', { key: 'keys', className: 'iwb-lb-keys' }, '← → 切换图片 · Esc 关闭'),
          ]),
        ]),
      ]),
    ]),
    h('div', { key: 'live', className: 'iwb-sr-only', role: 'status', 'aria-live': 'polite' }, (index + 1) + ' / ' + count + '，' + view.title),
  ])
}

function renderWorkbenchModals(v) {
  const { MemoConfigModal, applyRefAnalysisPrompt, applyRefAnalysisSettings, applyReviewPrompt, applyReviewSuggestionEdit, assetSaveTarget, closeCompare, compareA, compareB, genConfirm, handleAssetSaved, handleRoleRefSaved, lightbox, lightboxRef, onClearFinishedTasks, openJobWorkspace, promptViewRecord, refAnalyzeState, refreshJobs, reviewState, roleRefTarget, roles, runImageReview, runReferenceAnalyze, saveRefAnalysisAsset, saveTemplateDraft, setAssetSaveTarget, setLightbox, setPromptViewRecord, setRefAnalyzeState, setReviewState, setRoleRefTarget, setShowTasks, setTemplateDraft, showConfig, showTasks, showToast, stableCancelTaskJob, stableCloseConfig, stableOnSavedConfig, stableOnStorageSaved, taskCancelBusy, taskJobs, taskJobsBusy, templateDraft, toast } = v
  return [
    h(MemoConfigModal, {
      key: 'config',
      open: showConfig,
      onClose: stableCloseConfig,
      onSaved: stableOnSavedConfig,
      onStorageSaved: stableOnStorageSaved,
      sessionId: v.sessionId || '',
      projectId: v.projectId || '',
      toast: showToast,
      extraActions: [
        v.onOpenUsage ? { key: 'usage', label: '用量统计', onClick: v.onOpenUsage } : null,
        v.onOpenBudget ? { key: 'budget', label: '费用与预算', onClick: v.onOpenBudget } : null,
        v.onOpenMaintenance ? { key: 'maintenance', label: '维护与备份', onClick: v.onOpenMaintenance } : null,
        v.onRefreshData ? { key: 'refresh', label: '刷新数据', onClick: v.onRefreshData } : null,
        v.onOpenRightbar ? { key: 'rightbar', label: '在右侧栏打开', onClick: v.onOpenRightbar } : null,
      ].filter(Boolean),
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
      focusJobId: v.taskFocusId || '',
      history: v.taskHistory,
      onRetry: v.retryTaskImage,
      loading: taskJobsBusy,
      cancelBusy: taskCancelBusy,
      onClose: function () { setShowTasks(false) },
      onRefresh: function () { refreshJobs(false) },
      onClearFinished: onClearFinishedTasks,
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
    toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind), role: 'status' }, [
      h('span', { key: 'i', className: 'iwb-toast-icon', 'aria-hidden': true }, toast.kind === 'success' ? '✓' : toast.kind === 'error' ? '!' : 'i'),
      h('span', { key: 't' }, toast.message),
      toast.action ? h('button', {
        key: 'a', type: 'button', className: 'iwb-toast-action',
        onClick: function () { toast.action.onClick() },
      }, toast.action.label || '查看') : null,
    ]) : null,
    lightbox ? h(LightboxView, {
      key: 'lightbox',
      lightbox: lightbox,
      lightboxRef: lightboxRef,
      setLightbox: setLightbox,
      runReferenceAnalyze: runReferenceAnalyze,
    }) : null,
  ]
}

export { renderWorkbenchModals }
