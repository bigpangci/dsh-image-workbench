// 历史重试时原模型预设已被删除：让用户选择替代预设。
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { presetDisplayName } from '../shared/config-model.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

function RetryPresetModal(props) {
  const request = props.request
  const presets = Array.isArray(props.presets) ? props.presets : []
  const dialogRef = useRef(null)
  const fallbackId = props.activePresetId || (presets[0] && presets[0].id) || ''
  const [presetId, setPresetId] = useState(fallbackId)
  useEffect(function () {
    if (!request) return
    setPresetId(props.activePresetId || (presets[0] && presets[0].id) || '')
  }, [request, props.activePresetId, presets.length])
  useDialogA11y(!!request, function () { if (props.onCancel) props.onCancel() }, dialogRef)
  if (!request) return null
  const record = request.record || {}
  const missingName = request.missingPresetName || request.missingPresetId || '原预设'
  const canConfirm = !!presetId && presets.some(function (p) { return p.id === presetId })
  return h('div', {
    key: 'retry-preset', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && props.onCancel) props.onCancel() },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
    'aria-labelledby': 'iwb-retry-preset-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-retry-preset-title', className: 'iwb-modal-title' }, '原模型预设已不存在'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '重试不会静默切换模型，请明确选择本次使用的预设'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭选择预设', title: '关闭', onClick: props.onCancel }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      h('div', { key: 'note', className: 'iwb-confirm-note' }, '原预设：' + missingName + (request.missingPresetId ? '（' + request.missingPresetId + '）' : '') + '。请选择替代预设后重新生成预览。'),
      h('div', { key: 'prompt', className: 'iwb-result-banner' }, '原提示词：' + String(record.prompt || '（无提示词）')),
      h('label', { key: 'field', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '替代生图模型'),
        h('select', {
          key: 's', className: 'iwb-input', value: presetId,
          onChange: function (e) { setPresetId(e.target.value) },
        }, presets.length ? presets.map(function (p) {
          return h('option', { key: p.id, value: p.id, title: p.model || '' }, presetDisplayName(p))
        }) : [h('option', { key: '', value: '' }, '没有可用预设')]),
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, '确认后会先展示新的提示词与模型预览'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: props.onCancel }, '取消'),
        h('button', {
          key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: !canConfirm,
          onClick: function () { props.onConfirm(presetId) },
        }, '用所选预设重试'),
      ]),
    ]),
  ]))
}

export { RetryPresetModal }
