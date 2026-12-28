// 快捷键帮助弹窗：集中展示创作台可用的键盘快捷键。
import { h, useRef } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

const SHORTCUTS = [
  ['Ctrl / Cmd + K', '搜索与跳转（历史 / 素材 / 角色 / 版本 / 分镜 / 会话）'],
  ['Ctrl / Cmd + Enter', '在画面描述框中生成预览（先确认提示词，再提交）'],
  ['?', '打开 / 关闭快捷键帮助'],
  ['Esc', '关闭当前弹窗或抽屉'],
  ['← / →', '在灯箱中切换上一张 / 下一张'],
  ['Enter / 空格', '激活当前聚焦的卡片、镜头或模板'],
]

function ShortcutHelpModal(props) {
  const open = props.open !== false
  const onClose = props.onClose
  const dialogRef = useRef(null)
  useDialogA11y(open, function () { if (typeof onClose === 'function') onClose() }, dialogRef)
  if (!open) return null
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && typeof onClose === 'function') onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-shortcut-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'iwb-shortcut-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-shortcut-title', className: 'iwb-modal-title' }, '快捷键与帮助'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '按 ? 可随时打开本说明；Esc 关闭'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭快捷键帮助', title: '关闭',
        onClick: onClose,
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-shortcut-body' }, SHORTCUTS.map(function (row, i) {
      return h('div', { key: i, className: 'iwb-shortcut-row' }, [
        h('kbd', { key: 'k', className: 'iwb-shortcut-key' }, row[0]),
        h('span', { key: 'd', className: 'iwb-shortcut-desc' }, row[1]),
      ])
    })),
  ]))
}

export { ShortcutHelpModal, SHORTCUTS }
