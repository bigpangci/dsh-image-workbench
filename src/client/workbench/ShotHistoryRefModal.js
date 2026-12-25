// 把历史生成结果设为镜头参考：选择用途（角色/服装/场景/姿势/道具/额外）后写入镜头字段。
import { apiPost } from '../shared/api.js'
import { historyImagePath } from '../shared/paths.js'
import { h, useRef, useState } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

const REF_ROLE_OPTIONS = [
  ['scene', '场景参考'],
  ['pose', '姿势参考'],
  ['character', '角色参考'],
  ['outfit', '服装参考'],
  ['prop', '道具参考'],
  ['extra', '镜头参考（额外）'],
]

function ShotHistoryRefModal(props) {
  const target = props.target || {}
  const shot = target.shot || null
  const record = target.record || null
  const projectId = props.projectId || ''
  const dialogRef = useRef(null)
  const [role, setRole] = useState('scene')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selectedLabel = (REF_ROLE_OPTIONS.find(function (x) { return x[0] === role }) || [])[1] || '参考图'
  useDialogA11y(true, function () { if (!busy && props.onClose) props.onClose() }, dialogRef)

  async function submit() {
    if (!projectId || !shot || !record || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await apiPost('/projects/' + encodeURIComponent(projectId) + '/shots/' + encodeURIComponent(shot.id) + '/refs/from-history', {
        historyId: record.id,
        index: 0,
        role: role,
        label: String(label || '').trim(),
      })
      if (props.onSaved) props.onSaved(res, role)
      if (props.onClose) props.onClose()
    } catch (e) {
      const message = String((e && e.message) || e)
      setError('设置镜头参考失败：' + message)
      if (props.toast) props.toast('设置镜头参考失败：' + message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-shot-history-ref-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-shot-history-ref-title', className: 'iwb-modal-title' }, '设为镜头参考'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '镜头：' + ((shot && shot.title) || '未命名镜头') + ' · 引用历史结果 ' + String((record && record.id) || '').slice(-12)),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭设为镜头参考',
        disabled: busy, title: '关闭', onClick: props.onClose,
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      record && record.id ? h('div', { key: 'src', className: 'iwb-confirm-source' }, [
        h('div', { key: 'im', className: 'iwb-confirm-source-media', style: { width: '72px', height: '72px' } }, h(Img, { path: historyImagePath(record.id, 0), alt: record.prompt || '历史结果' })),
        h('div', { key: 'copy', className: 'iwb-confirm-source-copy' }, [
          h('div', { key: 'p', className: 'iwb-confirm-source-prompt' }, record.prompt || '（无提示词）'),
          h('div', { key: 'n', className: 'iwb-foot-note' }, '服装参考会写入镜头服装参考；其它用途追加到镜头参考图（上限 10 张），重复添加不会重复写入。'),
        ]),
      ]) : null,
      h('label', { key: 'role', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '用途'),
        h('select', {
          key: 's', className: 'iwb-input', value: role, disabled: busy,
          onChange: function (e) { setRole(e.target.value) },
        }, REF_ROLE_OPTIONS.map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) })),
      ]),
      h('label', { key: 'label', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '参考图标签（可选）'),
        h('input', {
          key: 'i', type: 'text', className: 'iwb-input', value: label, disabled: busy,
          placeholder: selectedLabel,
          onChange: function (e) { setLabel(e.target.value) },
        }),
      ]),
      error ? h('div', { key: 'err', className: 'iwb-validation', role: 'alert' }, error) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: busy, onClick: props.onClose }, '取消'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn small primary', disabled: busy || !shot || !record, onClick: submit }, busy ? '保存中…' : '设为参考'),
    ]),
  ]))
}

export { ShotHistoryRefModal, REF_ROLE_OPTIONS }
