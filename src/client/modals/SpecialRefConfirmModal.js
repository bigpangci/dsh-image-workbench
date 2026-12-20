// 特殊角色参考（转面板 / 表情设定图）启用前的二次确认弹窗。
import { roleRefKindLabelClient, roleRefUseHintClient } from '../roles/role-model.js'
import { roleRefPath } from '../shared/paths.js'
import { h, useRef } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

function SpecialRefConfirmModal(props) {
  const pending = props.pending
  const onClose = props.onClose
  const onConfirm = props.onConfirm
  const dialogRef = useRef(null)
  useDialogA11y(!!pending, function () { if (onClose) onClose() }, dialogRef)
  if (!pending) return null
  const roleId = pending.roleId || ''
  const ref = pending.ref || {}
  const roleName = pending.roleName || '角色'
  const hint = roleRefUseHintClient(ref)
  const kind = roleRefKindLabelClient(ref)
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && onClose) onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-special-ref-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-special-ref-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-special-ref-title', className: 'iwb-modal-title' }, '启用特殊用途参考'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '确认后才会把这个角色参考加入本次普通生图参考组'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭特殊参考确认',
        title: '关闭', onClick: onClose,
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-special-ref-body' }, [
      h('div', { key: 'preview', className: 'iwb-special-ref-preview' }, [
        h('div', { key: 'im', className: 'iwb-special-ref-thumb' }, h(Img, {
          path: roleRefPath(roleId, ref.id || ''), alt: ref.label || kind,
        })),
        h('div', { key: 'info', className: 'iwb-special-ref-info' }, [
          h('div', { key: 'name', className: 'iwb-special-ref-name' }, roleName),
          h('div', { key: 'kind', className: 'iwb-special-ref-kind' }, (ref.label || kind) + ' · ' + kind),
          h('div', { key: 'desc', className: 'iwb-special-ref-desc' }, hint.description || hint.label || '特殊用途参考'),
        ]),
      ]),
      h('div', { key: 'warn', className: 'iwb-special-ref-warn' }, [
        h(Icon, { key: 'i', name: 'help', size: 14 }),
        h('div', { key: 'tx' }, [
          h('div', { key: 't' }, '可能影响普通生图构图'),
          h('div', { key: 's' }, '转面板 / 表情设定图常包含多视图或九宫格拼图，只应在确实需要多视图结构或表情参考时启用。'),
        ]),
      ]),
      h('div', { key: 'note', className: 'iwb-foot-hint' }, '启用后会持续显示「特殊参考」标记；再次点击缩略图即可关闭。'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, '不会修改角色资产或角色库设置'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
        h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', onClick: onConfirm }, '确认启用'),
      ]),
    ]),
  ]))
}

export { SpecialRefConfirmModal }
