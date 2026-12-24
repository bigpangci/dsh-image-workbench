// 续改前确认：展示带入的原图、参数、项目与将被覆盖的当前草稿；原预设缺失时必须明确选择替代预设。
import { historyImagePath } from '../shared/paths.js'
import { presetDisplayName } from '../shared/config-model.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

function ContinueEditModal(props) {
  const request = props.request
  const presets = Array.isArray(props.presets) ? props.presets : []
  const dialogRef = useRef(null)
  const record = request && request.record ? request.record : null
  const missingPreset = !!(record && record.presetId && !presets.some(function (p) { return p && p.id === record.presetId }))
  const fallbackPresetId = record && record.presetId && !missingPreset ? record.presetId : ''
  const [presetId, setPresetId] = useState(missingPreset ? '' : fallbackPresetId)
  useEffect(function () {
    if (!request) return
    setPresetId(missingPreset ? '' : fallbackPresetId)
  }, [request, missingPreset, fallbackPresetId])
  useDialogA11y(!!request, function () { if (props.onCancel) props.onCancel() }, dialogRef)
  if (!request || !record) return null
  const draft = request.draft || {}
  const canConfirm = !missingPreset || (!!presetId && presets.some(function (p) { return p.id === presetId }))
  const params = [
    record.aspect ? '画幅 ' + record.aspect : '',
    record.resolution ? '分辨率 ' + record.resolution : '',
    record.presetName || record.model ? '模型 ' + (record.presetName || record.model) : '',
    record.style ? '画风 ' + record.style : '',
    record.background === 'transparent' ? '透明背景' : '',
  ].filter(Boolean)
  const overrideRows = [
    ['模式', draft.modeLabel || '—'],
    ['提示词', draft.prompt ? (String(draft.prompt).length > 64 ? String(draft.prompt).slice(0, 64) + '…' : String(draft.prompt)) : '（空）'],
    ['参考图', (Number(draft.refCount) || 0) + ' 张'],
    ['项目', draft.projectName || '未关联项目'],
    ['画幅 / 分辨率', [draft.aspect, draft.resolution].filter(Boolean).join(' · ') || '—'],
    ['画风', draft.style || '默认'],
  ]
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && props.onCancel) props.onCancel() },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
    'aria-labelledby': 'iwb-continue-edit-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-continue-edit-title', className: 'iwb-modal-title' }, request.kind === 'params' ? '确认复用这些参数' : '确认带入原图继续修改'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '带入后会覆盖当前创作草稿，请先核对待入内容；不会自动提交生成'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭续改确认', title: '关闭', onClick: props.onCancel }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      h('div', { key: 'source', className: 'iwb-confirm-source' }, [
        record.files && record.files[0] ? h('div', { key: 'im', className: 'iwb-confirm-source-media' }, h(Img, { path: historyImagePath(record.id, 0), alt: record.prompt || '原结果' })) : null,
        h('div', { key: 'copy', className: 'iwb-confirm-source-copy' }, [
          h('div', { key: 'k', className: 'iwb-confirm-source-kind' }, '带入来源 · 生成结果 ' + String(record.id || '').slice(-12)),
          h('div', { key: 'p', className: 'iwb-confirm-source-prompt' }, record.prompt || '（无提示词）'),
          params.length ? h('div', { key: 'm', className: 'iwb-confirm-chips' }, params.map(function (p, i) {
            return h('span', { key: i, className: 'iwb-confirm-chip' }, p)
          })) : null,
          h('div', { key: 'proj', className: 'iwb-foot-note' }, '所属项目：' + (request.projectName || '未关联项目') + (request.promptOverride ? ' · 已带入建议提示词' : '')),
        ]),
      ]),
      missingPreset ? h('div', { key: 'preset', className: 'iwb-confirm-budget blocked' }, [
        h('div', { key: 'h', className: 'iwb-confirm-budget-head' }, [
          h(Icon, { key: 'i', name: 'gear', size: 13 }),
          h('span', { key: 't' }, '原模型预设已不存在'),
        ]),
        h('div', { key: 'm', className: 'iwb-confirm-budget-msg' }, '原预设：' + (record.presetName || record.presetId) + '（' + record.presetId + '）。不会静默切换模型，请明确选择替代预设。'),
        h('label', { key: 'field', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '替代生图模型'),
          h('select', {
            key: 's', className: 'iwb-input', value: presetId,
            onChange: function (e) { setPresetId(e.target.value) },
          }, [
            h('option', { key: '', value: '' }, '请选择替代预设'),
            ...presets.map(function (p) {
              return h('option', { key: p.id, value: p.id, title: p.model || '' }, presetDisplayName(p))
            }),
          ]),
        ]),
      ]) : null,
      h('section', { key: 'override', className: 'iwb-confirm-override' }, [
        h('div', { key: 't', className: 'iwb-confirm-override-title' }, '将被覆盖的当前草稿'),
        h('div', { key: 'rows', className: 'iwb-confirm-override-rows' }, overrideRows.map(function (row) {
          return h('div', { key: row[0], className: 'iwb-confirm-override-row' }, [
            h('span', { key: 'l', className: 'iwb-confirm-override-label' }, row[0]),
            h('span', { key: 'v', className: 'iwb-confirm-override-value', title: row[1] }, row[1]),
          ])
        })),
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, missingPreset ? '请选择替代预设后继续；也可取消并保留当前草稿' : '带入后可继续编辑提示词与参考图；返回原结果不会重置筛选和位置'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: props.onCancel }, '取消'),
        h('button', {
          key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: !canConfirm,
          onClick: function () { if (canConfirm) props.onConfirm(presetId || '') },
        }, request.kind === 'params' ? '覆盖草稿并复用参数' : '覆盖草稿并带入原图'),
      ]),
    ]),
  ]))
}

export { ContinueEditModal }
