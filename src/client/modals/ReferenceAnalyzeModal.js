// 参考图 AI 理解弹窗。
import { CAT_LABELS, FALLBACK_MODES, SLOT_DEFS, STYLE_PRESETS } from '../shared/constants.js'
import { React, h, useRef } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

function ReferenceAnalyzeModal(props) {
  const state = props.state || {}
  const ref = state.ref
  const busy = !!state.busy
  const result = state.result
  const error = state.error || ''
  const saving = !!state.saving
  const dialogRef = useRef(null)
  useDialogA11y(!!ref, function () { if (!saving && props.onClose) props.onClose() }, dialogRef)
  if (!ref) return null
  const analysis = result || null
  const modeLabel = function (id) {
    const m = FALLBACK_MODES[id]
    return m ? m.label : id
  }
  const styleLabel = function (id) {
    const s = STYLE_PRESETS.find(function (x) { return x.value === id })
    return s ? s.label : id
  }
  const slotLabelText = function (id) {
    return id === 'base' ? '原图' : (SLOT_DEFS[id] && SLOT_DEFS[id].label) || id
  }
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !saving && props.onClose) props.onClose() },
  }, h('div', { className: 'iwb-modal iwb-refanalyze-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-refanalyze-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-refanalyze-title', className: 'iwb-modal-title' }, 'AI 理解参考图'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, ref.name || ref.label || '参考图'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭参考图理解', disabled: saving, onClick: props.onClose, title: busy ? '关闭（分析会在后台结束）' : '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-refanalyze-body' }, [
      h('div', { key: 'media', className: 'iwb-refanalyze-media' }, ref.path ? h(Img, { path: ref.path, alt: ref.name || ref.label || '' }) : h('div', { className: 'iwb-empty' }, '没有预览图')),
      h('div', { key: 'content', className: 'iwb-refanalyze-content' }, [
        busy
          ? h('div', { key: 'busy', className: 'iwb-review-state' }, [h('span', { key: 's', className: 'iwb-spinner' }), h('span', { key: 't' }, '正在分析画面、风格与可复用信息…')])
          : error
            ? h('div', { key: 'err', className: 'iwb-review-state bad' }, [
              h('div', { key: 'm', className: 'iwb-validation' }, error),
              h('div', { key: 'acts', className: 'iwb-row' }, [
                h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { if (props.onRetry) props.onRetry() } }, '重试'),
                h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: props.onClose }, '关闭'),
              ]),
            ])
            : analysis
              ? h(React.Fragment, { key: 'res' }, [
                h('div', { key: 'sum', className: 'iwb-refanalyze-summary' }, [
                  analysis.cached ? h('span', { key: 'cache', className: 'iwb-pill ok', title: '同一图片与上下文会复用上次分析结果；点“重新分析”可强制刷新' }, '缓存结果') : null,
                  ' ',
                  analysis.summary || '（无摘要）',
                ]),
                analysis.tags && analysis.tags.length ? h('div', { key: 'tags', className: 'iwb-row iwb-refanalyze-tags' }, analysis.tags.map(function (t) { return h('span', { key: t, className: 'iwb-chip' }, t) })) : null,
                h('div', { key: 'grid', className: 'iwb-refanalyze-grid' }, [
                  ['主体', analysis.subject], ['构图', analysis.composition], ['镜头', analysis.camera], ['光线', analysis.lighting],
                  ['色彩', analysis.color], ['风格', analysis.style], ['服装', analysis.clothing], ['姿态', analysis.pose], ['背景', analysis.background],
                ].filter(function (x) { return x[1] }).map(function (x) {
                  return h('div', { key: x[0], className: 'iwb-refanalyze-item' }, [
                    h('span', { key: 'l', className: 'iwb-review-score-label' }, x[0]),
                    h('span', { key: 'v' }, x[1]),
                  ])
                })),
                analysis.suggestedPrompt ? h('div', { key: 'sp', className: 'iwb-review-block' }, [
                  h('div', { key: 't', className: 'iwb-review-block-title' }, '建议提示词'),
                  h('pre', { key: 'p', className: 'iwb-role-preview-text' }, analysis.suggestedPrompt),
                ]) : null,
                h('div', { key: 'meta', className: 'iwb-refanalyze-meta' }, [
                  h('span', { key: 'mode', className: 'iwb-pill' }, '建议模式：' + modeLabel(analysis.suggestedMode)),
                  analysis.suggestedStyle ? h('span', { key: 'style', className: 'iwb-pill' }, '建议画风：' + styleLabel(analysis.suggestedStyle)) : null,
                  h('span', { key: 'slot', className: 'iwb-pill' }, '建议槽位：' + slotLabelText(analysis.suggestedSlot)),
                ]),
                h('div', { key: 'acts', className: 'iwb-review-actions' }, [
                  analysis.suggestedPrompt && props.onApplyPrompt ? h('button', {
                    key: 'prompt', type: 'button', className: 'iwb-btn primary',
                    onClick: function () { props.onApplyPrompt(analysis) },
                  }, '填入提示词') : null,
                  props.onApplySettings ? h('button', {
                    key: 'settings', type: 'button', className: 'iwb-btn',
                    onClick: function () { props.onApplySettings(analysis) },
                  }, '应用模式 / 画风') : null,
                  analysis.saveAs && props.onSaveAsset ? h('button', {
                    key: 'save', type: 'button', className: 'iwb-btn', disabled: saving,
                    onClick: function () { props.onSaveAsset(analysis.saveAs) },
                  }, saving ? '保存中…' : '保存为' + (CAT_LABELS[analysis.saveAs.category] || '素材')) : null,
                  props.onUpdateEntry ? h('button', {
                    key: 'update-entry', type: 'button', className: 'iwb-btn', disabled: saving,
                    title: '把 AI 重新识别信息的名称、分类、标签与描述写回当前素材',
                    onClick: function () { props.onUpdateEntry(analysis) },
                  }, saving ? '更新中…' : (props.entryActionLabel || '更新素材信息')) : null,
                  h('button', { key: 'again', type: 'button', className: 'iwb-btn', disabled: busy || saving, onClick: function () { if (props.onRetry) props.onRetry() } }, '重新分析'),
                ]),
              ])
              : h('div', { key: 'idle', className: 'iwb-review-state' }, [
                h('div', { key: 't' }, '还没有分析结果'),
                h('button', { key: 'run', type: 'button', className: 'iwb-btn primary', onClick: function () { if (props.onRetry) props.onRetry() } }, '开始分析'),
              ]),
      ]),
    ]),
  ]))
}

export { ReferenceAnalyzeModal }
