// 多张参考图批量 AI 理解汇总弹窗。
import { h, useRef } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

function ReferenceBatchModal(props) {
  const state = props.state || {}
  const busy = !!state.busy
  const result = state.result || null
  const error = state.error || ''
  const dialogRef = useRef(null)
  useDialogA11y(!!props.state, function () { if (!busy && props.onClose) props.onClose() }, dialogRef)
  if (!props.state) return null
  const items = result && Array.isArray(result.items) ? result.items : []
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
  }, h('div', { className: 'iwb-modal iwb-refbatch-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-refbatch-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-refbatch-title', className: 'iwb-modal-title' }, '批量 AI 理解参考图'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '一次分析多张参考图并汇总可复用的画面信息'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭批量参考图理解', disabled: busy, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-refbatch-body' }, [
      busy
        ? h('div', { key: 'busy', className: 'iwb-review-state' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在逐张分析参考图…'])
        : error
          ? h('div', { key: 'err', className: 'iwb-review-state bad' }, [
            h('div', { key: 'm', className: 'iwb-validation' }, error),
            h('div', { key: 'acts', className: 'iwb-row' }, [
              h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { if (props.onRetry) props.onRetry() } }, '重试'),
              h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: props.onClose }, '关闭'),
            ]),
          ])
          : result ? h('div', { key: 'res', className: 'iwb-refbatch-res' }, [
            h('div', { key: 'summary', className: 'iwb-review-summary' }, [
              h('span', { key: 't', className: 'iwb-pill ok' }, '共 ' + (result.total || items.length) + ' 张'),
              h('span', { key: 'a', className: 'iwb-pill' }, '新分析 ' + (result.analyzed || 0)),
              h('span', { key: 'c', className: 'iwb-pill' }, '缓存 ' + (result.cached || 0)),
              result.failed ? h('span', { key: 'f', className: 'iwb-pill lock' }, '失败 ' + result.failed) : null,
            ]),
            h('div', { key: 'rows', className: 'iwb-refbatch-list' }, items.map(function (item, index) {
              const a = item.analysis || null
              return h('div', { key: index, className: 'iwb-refbatch-item' }, [
                h('div', { key: 'top', className: 'iwb-row' }, [
                  h('span', { key: 'n', className: 'iwb-task-stage' }, item.name || ('参考图 ' + (index + 1))),
                  item.ok ? (item.cached ? h('span', { key: 'c', className: 'iwb-pill' }, '缓存') : null) : h('span', { key: 'f', className: 'iwb-pill lock' }, '失败'),
                ]),
                !item.ok ? h('div', { key: 'e', className: 'iwb-live-err' }, item.error || '分析失败') : null,
                a ? h('div', { key: 'body', className: 'iwb-refbatch-content' }, [
                  h('div', { key: 's', className: 'iwb-refbatch-summary' }, a.summary || a.subject || '（无摘要）'),
                  a.tags && a.tags.length ? h('div', { key: 'tags', className: 'iwb-row iwb-refanalyze-tags' }, a.tags.map(function (t) { return h('span', { key: t, className: 'iwb-chip' }, t) })) : null,
                  a.suggestedPrompt && props.onApplyPrompt ? h('div', { key: 'acts', className: 'iwb-row' }, [
                    h('button', {
                      key: 'p', type: 'button', className: 'iwb-btn tiny', title: '把这条建议提示词填入工作台',
                      onClick: function () { props.onApplyPrompt(a) },
                    }, '填入提示词'),
                  ]) : null,
                ]) : null,
              ])
            })),
          ]) : h('div', { key: 'idle', className: 'iwb-review-state' }, '暂无批量分析结果'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '批量理解使用 DSH 当前视觉模型；同一图片与上下文会复用缓存。'),
      h('div', { key: 'acts', className: 'iwb-row' }, [
        h('button', { key: 'close', type: 'button', className: 'iwb-btn primary', onClick: props.onClose }, '关闭'),
      ]),
    ]),
  ]))
}

export { ReferenceBatchModal }
