// 生成前二次确认弹窗。
import { PromptExecutionList, PromptRefsList } from '../shared/prompt-display.js'
import { h, useRef } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

function GenerateConfirmModal(props) {
  const request = props.request
  const busy = !!props.busy
  const error = props.error || ''
  const dialogRef = useRef(null)
  useDialogA11y(!!request, function () { if (!busy && props.onCancel) props.onCancel() }, dialogRef)
  if (!request) return null
  const preview = request.preview || {}
  const items = Array.isArray(preview.prompts) && preview.prompts.length ? preview.prompts : [preview]
  const refs = Array.isArray(preview.refs) ? preview.refs : (items[0] && Array.isArray(items[0].refs) ? items[0].refs : [])
  const chips = []
  if (preview.provider || preview.model) chips.push((preview.provider || '生图模型') + (preview.model ? ' · ' + preview.model : ''))
  if (preview.aspect) chips.push('画幅 ' + preview.aspect)
  if (preview.resolution) chips.push('分辨率 ' + preview.resolution)
  if (preview.count) chips.push(String(preview.count) + ' 张')
  if (preview.outputFormat) chips.push(String(preview.outputFormat).toUpperCase())
  if (preview.background === 'transparent') chips.push('透明背景')
  else if (preview.background === 'opaque') chips.push('纯色背景')
  if (preview.watermark === false) chips.push('无水印')
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onCancel() },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
    'aria-labelledby': 'iwb-confirm-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-confirm-title', className: 'iwb-modal-title' }, request.title || '确认本次生成'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, request.subtitle || '请核对本次执行的提示词与参数，确认后才会提交任务'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭确认', disabled: busy, onClick: props.onCancel, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      chips.length ? h('div', { key: 'meta', className: 'iwb-confirm-chips' }, chips.map(function (c, i) {
        return h('span', { key: i, className: 'iwb-confirm-chip' }, c)
      })) : null,
      h('div', { key: 'prompts', className: 'iwb-confirm-prompts' }, h(PromptExecutionList, {
        prompts: preview.prompts,
        prompt: preview.prompt,
        fullPrompt: preview.fullPrompt,
        apiPrompt: preview.apiPrompt,
        compacted: preview.compacted,
      })),
      h(PromptRefsList, { key: 'refs', refs: refs }),
      error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
      h('div', { key: 'note', className: 'iwb-confirm-note' }, request.note || '确认后会提交任务并调用模型，可能产生费用。'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, '提示词与参数已锁定；取消不会发起生成'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onCancel }, busy ? '提交中…' : '取消'),
        h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: props.onConfirm }, [
          busy ? h('span', { key: 's', className: 'iwb-spinner' }) : null,
          busy ? '提交中…' : (request.confirmLabel || '确认并生成'),
        ]),
      ]),
    ]),
  ]))
}

export { GenerateConfirmModal }
