// Agent 草稿修改前后差异与冲突提示弹窗。
import { cx } from '../shared/api.js'
import { h, useRef } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

function slotLabel(slot) {
  const map = { base: '原图', character: '角色', outfit: '服饰', pose: '姿势', scene: '场景', prop: '道具', extra: '补充' }
  return map[slot] || slot || '参考'
}

function DraftDiffModal(props) {
  const change = props.change || null
  const busy = !!props.busy
  const onClose = props.onClose
  const onUndo = props.onUndo
  const dialogRef = useRef(null)
  useDialogA11y(!!change, onClose, dialogRef)
  if (!change) return null
  const fields = Array.isArray(change.fields) ? change.fields : []
  const refs = change.refs || {}
  const added = Array.isArray(refs.added) ? refs.added : []
  const removed = Array.isArray(refs.removed) ? refs.removed : []
  const moved = Array.isArray(refs.moved) ? refs.moved : []
  const conflicts = Array.isArray(change.conflicts) ? change.conflicts : []
  const hasRefs = added.length || removed.length || moved.length
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) onClose() },
  }, h('div', { className: 'iwb-modal iwb-diff-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-diff-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-diff-title', className: 'iwb-modal-title' }, change.kind === 'undo' ? 'Agent 草稿撤销差异' : 'Agent 草稿修改差异'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, change.summary || '草稿变更'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭差异预览', disabled: busy, onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-diff-body' }, [
      conflicts.length ? h('div', { key: 'conflicts', className: 'iwb-diff-conflicts' }, [
        h('div', { key: 't', className: 'iwb-review-block-title' }, '冲突 / 注意'),
        conflicts.map(function (c, i) {
          return h('div', { key: c.code + ':' + i, className: 'iwb-validation' }, c.message)
        }),
      ]) : null,
      fields.length ? h('div', { key: 'fields', className: 'iwb-diff-fields' }, fields.map(function (f) {
        return h('div', { key: f.field, className: 'iwb-diff-field' }, [
          h('div', { key: 'l', className: 'iwb-diff-field-label' }, f.label || f.field),
          h('div', { key: 'vals', className: 'iwb-diff-field-vals' }, [
            h('div', { key: 'b', className: 'iwb-diff-before' }, [h('span', { key: 't', className: 'iwb-diff-tag' }, '之前'), h('pre', { key: 'p' }, f.before || '（无）')]),
            h('div', { key: 'a', className: 'iwb-diff-after' }, [h('span', { key: 't', className: 'iwb-diff-tag' }, '之后'), h('pre', { key: 'p' }, f.after || '（无）')]),
          ]),
        ])
      })) : null,
      hasRefs ? h('div', { key: 'refs', className: 'iwb-diff-refs' }, [
        h('div', { key: 't', className: 'iwb-review-block-title' }, '参考图变更'),
        added.map(function (r, i) {
          return h('div', { key: 'a:' + i, className: 'iwb-diff-ref-row' }, [
            h('span', { key: 'tag', className: 'iwb-pill ok' }, '+ 新增'),
            h('span', { key: 'slot', className: 'iwb-pill' }, slotLabel(r.slot)),
            h('span', { key: 'label' }, r.label || r.type || '参考图'),
          ])
        }),
        removed.map(function (r, i) {
          return h('div', { key: 'r:' + i, className: 'iwb-diff-ref-row' }, [
            h('span', { key: 'tag', className: 'iwb-pill lock' }, '− 移除'),
            h('span', { key: 'slot', className: 'iwb-pill' }, slotLabel(r.slot)),
            h('span', { key: 'label' }, r.label || r.type || '参考图'),
          ])
        }),
        moved.map(function (r, i) {
          return h('div', { key: 'm:' + i, className: 'iwb-diff-ref-row' }, [
            h('span', { key: 'tag', className: 'iwb-pill' }, '→ 移动'),
            h('span', { key: 'slot' }, slotLabel(r.from) + ' → ' + slotLabel(r.to)),
            h('span', { key: 'label' }, r.label || '参考图'),
          ])
        }),
      ]) : null,
      !fields.length && !hasRefs && !conflicts.length ? h('div', { key: 'empty', className: 'iwb-review-state' }, '草稿字段值没有变化') : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '差异来自 DSH Agent 对当前会话草稿的修改；可随时撤销最近一次修改，不会触发付费生成。'),
      h('div', { key: 'acts', className: 'iwb-row' }, [
        onUndo ? h('button', { key: 'undo', type: 'button', className: cx('iwb-btn', 'small'), disabled: busy, onClick: onUndo }, busy ? '撤销中…' : (change.kind === 'undo' ? '继续撤销' : '撤销这次修改')) : null,
        h('button', { key: 'close', type: 'button', className: 'iwb-btn primary small', onClick: onClose }, '关闭'),
      ]),
    ]),
  ]))
}

export { DraftDiffModal }
