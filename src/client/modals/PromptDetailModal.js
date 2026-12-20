// 历史提示词详情弹窗。
import { cx } from '../shared/api.js'
import { formatTime } from '../shared/format.js'
import { PromptExecutionList, PromptRefsList } from '../shared/prompt-display.js'
import { h, useRef } from '../shared/react.js'
import { Icon, useCopyFeedback, useDialogA11y } from '../shared/ui.js'

function PromptDetailModal(props) {
  const record = props.record
  const dialogRef = useRef(null)
  const copyFeedback = useCopyFeedback()
  useDialogA11y(!!record, props.onClose, dialogRef)
  if (!record) return null
  const refs = Array.isArray(record.refs) ? record.refs : []
  const chips = []
  if (record.model) chips.push(record.model)
  if (record.aspect) chips.push('画幅 ' + record.aspect)
  if (record.resolution) chips.push('分辨率 ' + record.resolution)
  chips.push(formatTime(record.createdAt || record.updatedAt))
  const fullPrompt = record.fullPrompt || ''
  const apiPrompt = record.apiPrompt || ''
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
    'aria-labelledby': 'iwb-prompt-detail-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-prompt-detail-title', className: 'iwb-modal-title' }, '本次执行提示词'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, record.prompt || '生成记录'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭提示词', onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      chips.length ? h('div', { key: 'meta', className: 'iwb-confirm-chips' }, chips.map(function (c, i) {
        return h('span', { key: i, className: 'iwb-confirm-chip' }, c)
      })) : null,
      h('div', { key: 'prompts', className: 'iwb-confirm-prompts' }, h(PromptExecutionList, {
        prompt: record.prompt || '',
        requirement: record.requirement || '',
        fullPrompt: fullPrompt,
        apiPrompt: apiPrompt,
        compacted: !!fullPrompt && !!apiPrompt && fullPrompt !== apiPrompt,
      })),
      h(PromptRefsList, { key: 'refs', refs: refs }),
      record.error ? h('div', { key: 'err', className: 'iwb-validation' }, record.error) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, '实际发送内容以本次执行的提示词为准'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', {
          key: 'copy', type: 'button',
          className: cx('iwb-btn', copyFeedback.copied === 'prompt' && 'is-copied'),
          title: '复制本次实际执行的提示词',
          onClick: function () { copyFeedback.copy('prompt', fullPrompt || apiPrompt || record.prompt || '') },
        }, copyFeedback.copied === 'prompt' ? '已复制 ✓' : '复制提示词'),
        h('button', { key: 'close', type: 'button', className: 'iwb-btn primary', onClick: props.onClose }, '关闭'),
      ]),
    ]),
  ]))
}

export { PromptDetailModal }
