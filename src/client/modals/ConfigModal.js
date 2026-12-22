// 工作台设置弹窗：只做容器（标题、关闭、未保存修改提示），内容全部来自 ImageWorkbenchSettings，
// 与 DSH 设置页共用同一套模型 / 预算 / 自动化 / 存储维护能力，避免两处入口漂移。
import { h, useCallback, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'
import { ImageWorkbenchSettings } from '../workbench/ImageWorkbenchSettings.js'

function ConfigModal(props) {
  const open = !!props.open
  const onClose = props.onClose
  const dialogRef = useRef(null)
  const dirtyRef = useRef(false)
  const [dirty, setDirty] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)

  const handleDirtyChange = useCallback(function (value) {
    dirtyRef.current = value === true
    setDirty(value === true)
    if (!value) setConfirmClose(false)
  }, [])

  const requestClose = useCallback(function () {
    if (dirtyRef.current) {
      setConfirmClose(true)
      return
    }
    setConfirmClose(false)
    if (typeof onClose === 'function') onClose()
  }, [onClose])

  useDialogA11y(open, requestClose, dialogRef)

  useEffect(function () {
    if (!open) return
    dirtyRef.current = false
    setDirty(false)
    setConfirmClose(false)
  }, [open])

  if (!open) return null

  return h('div', { className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) requestClose() } },
    h('div', {
      className: 'iwb-modal iwb-settings-modal', ref: dialogRef, tabIndex: -1,
      role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-config-title',
    }, [
      h('div', { key: 'head', className: 'iwb-modal-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', id: 'iwb-config-title', className: 'iwb-modal-title' }, '工作台设置'),
          h('div', { key: 'b', className: 'iwb-modal-sub' }, '按标签页分为生成与模型、自动化与偏好、数据与存储；费用与用量在顶栏「费用与用量」，备份清理在顶栏「维护」；配置仅保存在本机，API Key 不会返回给页面'),
        ]),
        h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', onClick: requestClose, title: '关闭', 'aria-label': '关闭工作台设置' }, h(Icon, { name: 'x', size: 18 })),
      ]),
      Array.isArray(props.extraActions) && props.extraActions.length ? h('div', { key: 'extra', className: 'iwb-config-extra-links' }, props.extraActions.map(function (a) {
        return h('button', { key: a.key || a.label, type: 'button', className: 'iwb-btn tiny', onClick: a.onClick }, a.label)
      })) : null,
      h('div', { key: 'body', className: 'iwb-modal-body' },
        h(ImageWorkbenchSettings, {
          active: open,
          variant: 'modal',
          toast: props.toast,
          sessionId: props.sessionId || '',
          projectId: props.projectId || '',
          onSaved: props.onSaved,
          onStorageSaved: props.onStorageSaved,
          onDirtyChange: handleDirtyChange,
        })),
      h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
        h('div', { key: 'note', className: 'iwb-foot-note' }, confirmClose
          ? '有未保存的修改：关闭后这些修改会丢失。'
          : (dirty ? '有未保存的修改，请点击页面底部「保存修改」后再关闭。' : '模型、自动化与偏好通过页面底部「保存修改」统一保存；存储位置在对应卡片内应用。')),
        h('div', { key: 'actions', className: 'iwb-row' }, confirmClose ? [
          h('button', { key: 'stay', type: 'button', className: 'iwb-btn', onClick: function () { setConfirmClose(false) } }, '继续编辑'),
          h('button', { key: 'discard', type: 'button', className: 'iwb-btn danger', onClick: function () { setConfirmClose(false); dirtyRef.current = false; if (typeof onClose === 'function') onClose() } }, '放弃修改并关闭'),
        ] : [
          h('button', { key: 'close', type: 'button', className: 'iwb-btn', onClick: requestClose }, '关闭'),
        ]),
      ]),
    ]))
}

export { ConfigModal }
