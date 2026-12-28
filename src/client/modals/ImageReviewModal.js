// AI 评图弹窗。
import { cx } from '../shared/api.js'
import { historyImagePath } from '../shared/paths.js'
import { React, h, useRef, useState, useEffect } from '../shared/react.js'
import { reviewSuggestionText } from '../shared/studio-model.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

function ImageReviewModal(props) {
  const state = props.state || {}
  const record = state.record
  const busy = !!state.busy
  const result = state.result
  const [picked, setPicked] = useState([])
  const [edit, setEdit] = useState(null)
  useEffect(() => { setPicked([]); setEdit(null) }, [record?.id, result])
  const error = state.error || ''
  const dialogRef = useRef(null)
  useDialogA11y(!!record, function () { if (!busy && props.onClose) props.onClose() }, dialogRef)
  if (!record) return null
  const suggestion = reviewSuggestionText({
    prompt: record.prompt || '',
    suggestions: result?.suggestions,
    picked,
    suggestedPrompt: result?.suggestedPrompt || '',
    edited: edit,
  })
  const path = record.files && record.files[0] ? historyImagePath(record.id, 0) : ''
  const scores = (result && result.scores) || {}
  const scoreRows = [
    ['画面符合', scores.promptAdherence],
    ['构图', scores.composition],
    ['光线', scores.lighting],
    ['结构 / 人体', scores.anatomy],
    ['画面瑕疵', scores.artifacts],
    ['角色一致', scores.characterConsistency],
    ['风格匹配', scores.styleMatch],
  ]
  const scoreClass = function (n) { return n >= 85 ? 'good' : n >= 70 ? 'warn' : 'bad' }
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
  }, h('div', { className: 'iwb-modal iwb-review-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-review-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-review-title', className: 'iwb-modal-title' }, 'AI 评图'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '用 DSH 当前视觉模型检查画面、提示词符合度与角色一致性'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 AI 评图', disabled: busy, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-review-body' }, [
      h('div', { key: 'left', className: 'iwb-review-media' }, [
        path ? h(Img, { key: 'im', path: path, alt: record.prompt || '生成结果' }) : h('div', { key: 'no', className: 'iwb-empty' }, '没有可评图的图片'),
        h('div', { key: 'p', className: 'iwb-review-prompt' }, record.prompt || '（无提示词）'),
        h('div', { key: 'm', className: 'iwb-foot-hint' }, [record.model, record.aspect, record.resolution].filter(Boolean).join(' · ')),
      ]),
      h('div', { key: 'right', className: 'iwb-review-result' }, [
        busy
          ? h('div', { key: 'busy', className: 'iwb-review-state' }, [h('span', { key: 's', className: 'iwb-spinner' }), h('span', { key: 't' }, '正在看图评审，请稍候…')])
          : error
            ? h('div', { key: 'err', className: 'iwb-review-state bad' }, [
              h('div', { key: 'm', className: 'iwb-validation' }, error),
              h('div', { key: 'acts', className: 'iwb-row' }, [
                h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { if (props.onRun) props.onRun() } }, '重试'),
                h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: props.onClose }, '关闭'),
              ]),
            ])
            : result
              ? h(React.Fragment, { key: 'res' }, [
                h('div', { key: 'overall', className: cx('iwb-review-overall', scoreClass(result.overall)) }, [
                  h('span', { key: 'n', className: 'iwb-review-score' }, String(result.overall ?? '-')),
                  h('span', { key: 'u', className: 'iwb-review-score-unit' }, '/ 100 综合'),
                  result.model ? h('span', { key: 'm', className: 'iwb-foot-hint' }, result.model) : null,
                ]),
                h('div', { key: 'scores', className: 'iwb-review-scores' }, scoreRows.map(function (row) {
                  const n = Number(row[1])
                  const has = Number.isFinite(n)
                  return h('div', { key: row[0], className: 'iwb-review-score-row' }, [
                    h('span', { key: 'l', className: 'iwb-review-score-label' }, row[0]),
                    h('span', { key: 'b', className: 'iwb-review-bar' }, h('span', { className: cx('iwb-review-bar-fill', has && scoreClass(n)), style: { width: (has ? Math.max(0, Math.min(100, n)) : 0) + '%' } })),
                    h('span', { key: 'n', className: 'iwb-review-score-num' }, has ? String(n) : '-'),
                  ])
                })),
                result.issues && result.issues.length ? h('div', { key: 'issues', className: 'iwb-review-block' }, [
                  h('div', { key: 't', className: 'iwb-review-block-title' }, '发现的问题'),
                  h('ul', { key: 'list' }, result.issues.map(function (x, i) { return h('li', { key: i }, x) })),
                ]) : null,
                result.suggestions && result.suggestions.length ? h('div', { key: 'sugs', className: 'iwb-review-block' }, [
                  h('div', { key: 't', className: 'iwb-review-block-title' }, '修改建议'),
                  h('div', { key: 'hint', className: 'iwb-foot-hint', title: '勾选后仅将所选建议追加到原描述；清空选择可恢复完整建议' }, '只追加所选建议到原描述'),
                  ...result.suggestions.map((x, i) => h('label', { key: i, className: 'iwb-review-choice' }, [
                    h('input', { key: 'check', type: 'checkbox', checked: picked.includes(i), disabled: edit !== null,
                      onChange: () => setPicked(p => p.includes(i) ? p.filter(n => n !== i) : [...p, i]) }),
                    x,
                  ])),
                ]) : null,
                suggestion || edit !== null ? h('div', { key: 'sp', className: 'iwb-review-block' }, [
                  h('div', { key: 't', className: 'iwb-review-block-title' }, '建议提示词'),
                  h('textarea', { key: 'p', className: 'iwb-textarea', rows: 5, value: suggestion, 'aria-label': '编辑建议提示词', onChange: e => setEdit(e.target.value) }),
                  edit !== null && h('button', { key: 'reset', type: 'button', className: 'iwb-btn tiny', onClick: () => setEdit(null) }, '撤销手动编辑，继续选择建议'),
                ]) : null,
                result.notes ? h('div', { key: 'notes', className: 'iwb-review-notes' }, result.notes) : null,
                h('div', { key: 'acts', className: 'iwb-review-actions' }, [
                  suggestion.trim() && props.onApplyPrompt ? h('button', {
                    key: 'apply', type: 'button', className: 'iwb-btn',
                    title: '把建议提示词填入工作台提示词（不会立即生成）',
                    onClick: function () { props.onApplyPrompt(suggestion) },
                  }, '采用建议提示词') : null,
                  suggestion.trim() && props.onApplySuggestionEdit ? h('button', {
                    key: 'apply-edit', type: 'button', className: 'iwb-btn',
                    title: '把这张结果作为原图放入局部修改，并填入建议提示词（不会立即生成）',
                    onClick: function () { props.onApplySuggestionEdit(suggestion) },
                  }, '带入原图继续修改') : null,
                  suggestion.trim() && props.onRetrySuggestion ? h('button', {
                    key: 'retry-suggestion', type: 'button', className: 'iwb-btn primary',
                    title: '使用建议提示词重新生成 1 张图片（会先弹出确认）',
                    onClick: function () { props.onRetrySuggestion(suggestion) },
                  }, '按建议重跑') : null,
                  h('button', { key: 'again', type: 'button', className: 'iwb-btn', disabled: busy, onClick: function () { if (props.onRun) props.onRun() } }, '重新评图'),
                ]),
              ])
              : h('div', { key: 'idle', className: 'iwb-review-state' }, [
                h('div', { key: 't' }, '还没有评图结果'),
                h('button', { key: 'run', type: 'button', className: 'iwb-btn primary', onClick: function () { if (props.onRun) props.onRun() } }, '开始 AI 评图'),
              ]),
      ]),
    ]),
  ]))
}

export { ImageReviewModal }
