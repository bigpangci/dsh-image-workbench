// 历史结果相关弹窗（存素材、转角色参考、对比、任务中心、模板等）。
import { apiPost, cx, fileToDataUrl, hasFileDrop, isImageFile, readDroppedFiles } from '../shared/api.js'
import { saveCompareContext } from '../shared/ai-assist.js'
import { CompareCanvas } from './CompareCanvas.js'
import { taskProgressText, taskStatusInfo, taskSummary } from '../shared/studio-model.js'
import { formatBytes } from '../shared/config-model.js'
import { ASSET_SAVE_CATEGORIES, CATS, CAT_LABELS, JOB_KIND_LABELS, ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { baselineDefaultsForRecord, fileKeyOf, formatDurationMs, formatTime, resultUsageText } from '../shared/format.js'
import { IssueNotice } from '../shared/IssueNotice.js'
import { classifyWorkbenchIssue } from '../shared/issue.js'
import { historyImagePath } from '../shared/paths.js'
import { PromptExecutionList } from '../shared/prompt-display.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon, Img, useDialogA11y } from '../shared/ui.js'

function SaveHistoryAssetModal(props) {
  const record = props.record
  const onClose = props.onClose
  const toast = props.toast
  const onSaved = props.onSaved
  const [category, setCategory] = useState('outfits')
  const [name, setName] = useState(String((record && record.prompt) || '生成结果').trim().slice(0, 40) || '生成结果')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState(String((record && record.prompt) || ''))
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef(null)
  useDialogA11y(true, onClose, dialogRef)
  async function submit() {
    if (busy || !record) return
    setBusy(true)
    try {
      const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/library', {
        category: category,
        name: String(name || '').trim() || '生成结果',
        tags: tags,
        description: description,
      })
      if (onSaved) onSaved(res && res.entry)
      if (toast) toast('已保存到本地素材库', 'success')
      onClose()
    } catch (e) {
      if (toast) toast('保存素材失败：' + String((e && e.message) || e), 'error')
    } finally { setBusy(false) }
  }
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-save-asset-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-save-asset-title', className: 'iwb-modal-title' }, '存为本地素材'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '把这条生成结果保存到素材库，方便之后复用'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭保存素材', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      h(Field, { key: 'cat', label: '素材类型' },
        h('select', { className: 'iwb-input', value: category, onChange: function (e) { setCategory(e.target.value) } },
          ASSET_SAVE_CATEGORIES.map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
      h(Field, { key: 'name', label: '素材名称' },
        h('input', { type: 'text', className: 'iwb-input', value: name, onChange: function (e) { setName(e.target.value) } })),
      h(Field, { key: 'tags', label: '标签', hint: '用逗号分隔' },
        h('input', { type: 'text', className: 'iwb-input', value: tags, placeholder: '例如：连衣裙, 学院风', onChange: function (e) { setTags(e.target.value) } })),
      h(Field, { key: 'desc', label: '素材描述' },
        h('textarea', { className: 'iwb-textarea', rows: 4, value: description, onChange: function (e) { setDescription(e.target.value) } })),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '图片会复制到本地素材库，原生成结果保持不变'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存素材'),
      ]),
    ]),
  ]))
}

function HistoryToRoleRefModal(props) {
  const record = props.record
  const roles = Array.isArray(props.roles) ? props.roles : []
  const onClose = props.onClose
  const toast = props.toast
  const onSaved = props.onSaved
  const isBaseline = props.mode === 'baseline'
  const defaults = isBaseline ? baselineDefaultsForRecord(record) : { label: '生成结果', refRole: '参考图' }
  const initialRoleId = props.defaultRoleId && roles.some(function (r) { return r.id === props.defaultRoleId })
    ? props.defaultRoleId
    : (roles[0] ? roles[0].id : '')
  const [roleId, setRoleId] = useState(initialRoleId)
  const [label, setLabel] = useState(props.defaultLabel || defaults.label)
  const [refRole, setRefRole] = useState(props.defaultRefRole || defaults.refRole)
  const [primary, setPrimary] = useState(isBaseline ? true : false)
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef(null)
  useDialogA11y(true, onClose, dialogRef)
  async function submit() {
    if (busy || !record) return
    if (!roleId) { if (toast) toast('角色库还没有角色，请先创建角色', 'error'); return }
    setBusy(true)
    try {
      const finalLabel = String(label || '').trim() || (isBaseline ? '基准参考' : '生成结果')
      const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/refs/from-history', {
        historyId: record.id,
        index: 0,
        name: finalLabel,
        label: finalLabel,
        refRole: refRole,
        primary: isBaseline ? true : primary,
        source: isBaseline ? 'history' : 'history',
        note: isBaseline ? '从生成结果采纳为角色基准' : '从生成结果设为角色参考',
      })
      if (onSaved && res && res.role) onSaved(res.role)
      if (toast) toast(isBaseline ? '已设为角色基准' : '已设为角色参考图', 'success')
      onClose()
    } catch (e) {
      if (toast) toast((isBaseline ? '设置角色基准失败：' : '设置角色参考失败：') + String((e && e.message) || e), 'error')
    } finally { setBusy(false) }
  }
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-role-ref-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-role-ref-title', className: 'iwb-modal-title' }, isBaseline ? '设为角色基准' : '设为角色参考图'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, isBaseline
          ? '把这张结果复制进角色参考图并设为主参考 / 新基准，后续生成会优先参考它'
          : '选择角色后会把这张结果复制进角色参考图并生成新版本'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭设为角色参考', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, roles.length === 0
      ? h('div', { key: 'empty', className: 'iwb-empty' }, ['角色库还没有角色', h('div', { key: 's', className: 'iwb-empty-sub' }, '请先到「角色库」创建角色，再回来设为参考图')])
      : [
        h(Field, { key: 'role', label: '目标角色' },
          h('select', { className: 'iwb-input', value: roleId, onChange: function (e) { setRoleId(e.target.value) } },
            roles.map(function (r) { return h('option', { key: r.id, value: r.id }, r.name || r.id) }))),
        h(Field, { key: 'label', label: isBaseline ? '基准标签' : '参考图标签' },
          h('input', { type: 'text', className: 'iwb-input', value: label, onChange: function (e) { setLabel(e.target.value) } })),
        h(Field, { key: 'rr', label: '参考图类型' },
          h('select', { className: 'iwb-input', value: refRole, onChange: function (e) { setRefRole(e.target.value) } },
            ROLE_REF_ROLE_OPTIONS.map(function (x) { return h('option', { key: x, value: x }, x) }))),
        h('label', { key: 'primary', className: 'iwb-check-row' }, [
          h('input', { key: 'i', type: 'checkbox', checked: isBaseline ? true : primary, disabled: isBaseline, onChange: function (e) { setPrimary(e.target.checked) } }),
          h('span', { key: 't' }, '设为主参考图 / 角色基准'),
        ]),
      ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '角色处于「已锁定」状态时无法添加参考图'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy || roles.length === 0, onClick: submit }, busy ? '保存中…' : (isBaseline ? '设为基准' : '设为参考图')),
      ]),
    ]),
  ]))
}

function CompareModal(props) {
  const a = props.a
  const b = props.b
  const onClose = props.onClose
  const onAnalyzeReference = props.onAnalyzeReference
  const onApplyPrompt = props.onApplyPrompt
  const dialogRef = useRef(null)
  const [diff, setDiff] = useState({ busy: false, result: null, error: '' })
  const aId = a && a.id ? a.id : ''
  const bId = b && b.id ? b.id : ''
  useDialogA11y(!!(a && b), onClose, dialogRef)
  useEffect(function () {
    setDiff({ busy: false, result: null, error: '' })
  }, [aId, bId])
  if (!a || !b) return null
  async function runDiff() {
    if (diff.busy) return
    setDiff({ busy: true, result: null, error: '' })
    try {
      const r = await apiPost('/history/compare', { aId: a.id, bId: b.id })
      const comparison = r && r.comparison ? r.comparison : null
      if (comparison) saveCompareContext(comparison)
      setDiff({ busy: false, result: comparison, error: '' })
    } catch (e) {
      setDiff({ busy: false, result: null, error: String((e && e.message) || e) })
    }
  }
  const card = function (record, label) {
    const path = historyImagePath(record.id, 0)
    return h('div', { key: label, className: 'iwb-compare-col' }, [
      h('div', { key: 'h', className: 'iwb-row' }, [
        h('span', { key: 'l', className: 'iwb-pill ok' }, label),
        h('span', { key: 't', className: 'iwb-foot-hint' }, formatTime(record.createdAt || record.updatedAt)),
      ]),
      h('div', { key: 'p', className: 'iwb-compare-prompt' }, record.prompt || '（无提示词）'),
      h('div', { key: 'm', className: 'iwb-foot-hint' }, [record.model, record.resolution, record.aspect, resultUsageText(record)].filter(Boolean).join(' · ')),
      onAnalyzeReference ? h('div', { key: 'act', className: 'iwb-row' }, [
        h('button', {
          key: 'ai', type: 'button', className: 'iwb-btn tiny', title: '用 DSH 视觉模型理解这张结果图',
          onClick: function () { onAnalyzeReference({ type: 'history', historyId: record.id, index: 0, name: record.prompt || record.id, path: path }) },
        }, [h(Icon, { key: 'i', name: 'sparkles', size: 12 }), 'AI 理解参考图']),
      ]) : null,
    ])
  }
  const cmp = diff.result
  const dims = cmp && cmp.dimensions ? [
    ['promptAdherence', '提示词符合'], ['composition', '构图'], ['lighting', '光线'],
    ['characterConsistency', '角色一致'], ['artifacts', '画面瑕疵'], ['styleMatch', '风格匹配'],
  ].filter(function (x) { return cmp.dimensions[x[0]] }) : []
  const diffNode = h('div', { key: 'diff', className: 'iwb-compare-diff' }, [
    h('div', { key: 'bar', className: 'iwb-row' }, [
      h('div', { key: 't', className: 'iwb-section-title' }, 'AI 差异分析'),
      h('button', {
        key: 'run', type: 'button', className: 'iwb-btn tiny primary', disabled: diff.busy, onClick: runDiff,
      }, diff.busy ? [h('span', { key: 's', className: 'iwb-spinner' }), '分析中…'] : (cmp ? '重新分析' : '开始 AI 差异分析')),
    ]),
    diff.error ? h('div', { key: 'err', className: 'iwb-validation' }, diff.error) : null,
    cmp ? h('div', { key: 'res', className: 'iwb-compare-diff-body' }, [
      cmp.summary ? h('div', { key: 'sum', className: 'iwb-compare-diff-summary' }, cmp.summary) : null,
      h('div', { key: 'win', className: 'iwb-row' }, [
        h('span', { key: 'a', className: 'iwb-pill' }, 'A ' + (cmp.scoreA ?? '-') + ' 分'),
        h('span', { key: 'b', className: 'iwb-pill' }, 'B ' + (cmp.scoreB ?? '-') + ' 分'),
        h('span', { key: 'w', className: cx('iwb-pill', cmp.winner === 'tie' ? '' : 'ok') }, cmp.winner === 'A' ? '推荐保留 A' : cmp.winner === 'B' ? '推荐保留 B' : '两者持平'),
      ]),
      dims.length ? h('div', { key: 'dims', className: 'iwb-compare-diff-dims' }, dims.map(function (x) {
        const d = cmp.dimensions[x[0]]
        return h('div', { key: x[0], className: 'iwb-compare-diff-dim' }, [
          h('span', { key: 'l', className: 'iwb-review-score-label' }, x[1]),
          h('span', { key: 's', className: 'iwb-foot-hint' }, 'A ' + d.a + ' · B ' + d.b + ' · ' + (d.winner === 'tie' ? '持平' : '胜 ' + d.winner)),
          d.reason ? h('span', { key: 'r' }, d.reason) : null,
        ])
      })) : null,
      cmp.differences && cmp.differences.length ? h('div', { key: 'diff-list', className: 'iwb-review-block' }, [
        h('div', { key: 't', className: 'iwb-review-block-title' }, '关键差异'),
        h('ul', { key: 'list' }, cmp.differences.map(function (x, i) { return h('li', { key: i }, x) })),
      ]) : null,
      cmp.recommendations && cmp.recommendations.length ? h('div', { key: 'rec', className: 'iwb-review-block' }, [
        h('div', { key: 't', className: 'iwb-review-block-title' }, '建议'),
        h('ul', { key: 'list' }, cmp.recommendations.map(function (x, i) { return h('li', { key: i }, x) })),
      ]) : null,
      cmp.suggestedPrompt ? h('div', { key: 'sp', className: 'iwb-review-block' }, [
        h('div', { key: 't', className: 'iwb-review-block-title' }, '建议提示词'),
        h('pre', { key: 'p', className: 'iwb-role-preview-text' }, cmp.suggestedPrompt),
      ]) : null,
      cmp.suggestedPrompt && onApplyPrompt ? h('div', { key: 'acts', className: 'iwb-row' }, [
        h('button', { key: 'a', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { onClose(); onApplyPrompt(cmp.suggestedPrompt) } }, '采用建议提示词'),
      ]) : null,
    ]) : null,
  ])
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', { className: 'iwb-modal iwb-compare-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-compare-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-compare-title', className: 'iwb-modal-title' }, 'A/B 对比'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '并排查看两条生成结果的构图与细节'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 A/B 对比', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-pair-scroll' }, [
      h(CompareCanvas, { key: JSON.stringify([aId, bId]), a, b }),
      h('div', { key: 'cards', className: 'iwb-compare-body' }, [card(a, 'A'), card(b, 'B')]),
      diffNode,
    ]),
  ]))
}

function BatchReviewModal(props) {
  const state = props.state || null
  const onClose = props.onClose
  const dialogRef = useRef(null)
  useDialogA11y(!!state, onClose, dialogRef)
  if (!state) return null
  const job = state.job || null
  const result = state.result || null
  const busy = !!state.busy
  const total = Number(state.total || (job && job.count) || 0)
  const completed = Number((job && job.completed) || 0)
  const rows = result && Array.isArray(result.items)
    ? result.items
    : (job && Array.isArray(job.items) ? job.items.map(function (it) {
      const r = it && it.result && it.result.review ? it.result.review : null
      return { historyId: (it && it.historyId) || '', status: it && it.status, skipped: !!(it && it.result && it.result.skipped), overall: r ? r.overall : null, error: (it && it.error) || '' }
    }) : [])
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', { className: 'iwb-modal iwb-review-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-batch-review-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-batch-review-title', className: 'iwb-modal-title' }, '批量 AI 评图'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, busy ? '正在排队评审，结果会自动写回历史记录' : '汇总本次批量评审结果'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭批量评图', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-review-body' }, [
      busy && !result
        ? h('div', { key: 'busy', className: 'iwb-review-state' }, [
          h('span', { key: 's', className: 'iwb-spinner' }),
          h('span', { key: 't' }, (job && job.stage) || '批量评图中…'),
        ])
        : state.error
          ? h('div', { key: 'err', className: 'iwb-review-state bad' }, [
            h('div', { key: 'm', className: 'iwb-validation' }, state.error),
            h('div', { key: 'acts', className: 'iwb-row' }, [h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: onClose }, '关闭')]),
          ])
          : result
            ? h(React.Fragment, { key: 'res' }, [
              h('div', { key: 'summary', className: 'iwb-review-summary' }, [
                h('span', { key: 'n', className: 'iwb-pill ok' }, '共 ' + (result.total || total) + ' 张'),
                h('span', { key: 'new', className: 'iwb-pill' }, '新评 ' + (result.reviewed || 0)),
                result.alreadyReviewed ? h('span', { key: 'skip', className: 'iwb-pill' }, '跳过已有 ' + result.alreadyReviewed) : null,
                result.failed ? h('span', { key: 'fail', className: 'iwb-pill lock' }, '失败 ' + result.failed) : null,
                result.averageOverall != null ? h('span', { key: 'avg', className: 'iwb-pill ok' }, '平均 ' + result.averageOverall + ' 分') : null,
                result.bestId ? h('span', { key: 'best', className: 'iwb-pill ok' }, '最佳 ' + result.bestId + ' · ' + (result.bestOverall ?? '-') + ' 分') : null,
                result.lowCount ? h('span', { key: 'low', className: 'iwb-pill lock' }, '低分 ' + result.lowCount) : null,
              ]),
              h('div', { key: 'rows', className: 'iwb-task-list' }, rows.map(function (row, i) {
                const status = row.status === 'failed' ? '失败' : row.status === 'cancelled' ? '已取消' : row.skipped ? '已有评图' : '已评图'
                const score = row.overall == null ? '' : (row.overall + ' 分')
                const isBestRow = !!(result.bestId && row.historyId === result.bestId)
                const isProblemRow = !!(Array.isArray(result.problemIds) && result.problemIds.indexOf(row.historyId) >= 0)
                return h('div', { key: (row.historyId || 'row') + ':' + i, className: 'iwb-task-row' }, [
                  h('div', { key: 'main', className: 'iwb-task-main' }, [
                    h('div', { key: 'top', className: 'iwb-row' }, [
                      h('span', { key: 'id', className: 'iwb-task-stage' }, row.historyId || '未命名结果'),
                      h('span', { key: 'st', className: cx('iwb-pill', row.status === 'done' && 'ok', row.status === 'failed' && 'lock') }, status),
                      score ? h('span', { key: 'sc', className: 'iwb-foot-hint' }, score) : null,
                      isBestRow ? h('span', { key: 'best', className: 'iwb-pill ok' }, '最佳') : null,
                      isProblemRow ? h('span', { key: 'prob', className: 'iwb-pill lock' }, '问题图 · 建议重跑') : null,
                    ]),
                    row.error ? h('div', { key: 'e', className: 'iwb-live-err' }, row.error) : null,
                  ]),
                ])
              })),
            ])
            : h('div', { key: 'idle', className: 'iwb-review-state' }, '暂无批量评图结果'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '评图使用 DSH 当前视觉模型；可关闭弹窗，任务会在后台继续，可在任务中心查看。'),
      h('div', { key: 'acts', className: 'iwb-row' }, [
        h('button', { key: 'close', type: 'button', className: 'iwb-btn primary', onClick: onClose }, '关闭'),
      ]),
    ]),
  ]))
}

function TaskCenterModal(props) {
  const open = props.open
  const jobs = Array.isArray(props.jobs) ? props.jobs : []
  const onClose = props.onClose
  const dialogRef = useRef(null)
  const focusRowRef = useRef(null)
  const [clearing, setClearing] = useState(false)
  useDialogA11y(open, onClose, dialogRef)
  useEffect(function () {
    if (open && focusRowRef.current && typeof focusRowRef.current.scrollIntoView === 'function') {
      focusRowRef.current.scrollIntoView({ block: 'nearest' })
    }
  }, [open, props.focusJobId])
  if (!open) return null
  const hasFinished = jobs.some(function (job) { return job && job.status !== 'running' })
  const records = new Map((props.history || []).map(r => [r.id, r]))
  async function clearFinished() {
    if (clearing || !props.onClearFinished) return
    setClearing(true)
    try { await props.onClearFinished() } catch (e) { /* 父级 toast */ } finally { setClearing(false) }
  }
  const body = props.loading && jobs.length === 0
    ? h('div', { key: 'loading', className: 'iwb-modal-loading' }, '读取任务中…')
    : jobs.length === 0
      ? h('div', { key: 'empty', className: 'iwb-empty' }, ['还没有后台任务', h('div', { key: 's', className: 'iwb-empty-sub' }, '生成图片、角色参考图或一致性测试时会出现在这里')])
      : h('div', { key: 'list', className: 'iwb-task-list' }, jobs.map(function (job) {
        const kindLabel = JOB_KIND_LABELS[job.kind] || job.kind || '后台任务'
        const isRole = job.kind === 'role-generate' || job.kind === 'role-consistency' || job.kind === 'role'
        const isAsset = job.kind === 'asset-extract'
        const running = job.status === 'running'
        const dir = job.director && typeof job.director === 'object' ? job.director : null
        const issue = job.error ? classifyWorkbenchIssue(job.error) : null
        const summary = taskSummary(job, records)
        const statusInfo = taskStatusInfo(job)
        const focused = props.focusJobId === job.id
        return h('div', {
          key: job.id, ref: focused ? focusRowRef : undefined, 'data-job-id': job.id,
          className: cx('iwb-task-row', focused && 'active'),
        }, [
          h('div', { key: 'main', className: 'iwb-task-main' }, [
            h('div', { key: 'top', className: 'iwb-row' }, [
              h('span', { key: 'k', className: 'iwb-pill' }, kindLabel),
              dir ? h('span', { key: 'd', className: 'iwb-pill' }, '导演模式') : null,
              h('span', { key: 'st', className: cx('iwb-pill', (statusInfo.key === 'done' || statusInfo.key === 'partial') && 'ok', statusInfo.key === 'failed' && 'lock') }, statusInfo.label),
              h('span', { key: 't', className: 'iwb-foot-hint' }, formatTime(new Date(job.createdAt || Date.now()).toISOString())),
            ]),
            h('div', { key: 'stage', className: 'iwb-task-stage' }, (job.stage || (running ? statusInfo.label + '…' : statusInfo.label)) + (running ? '' : '')),
            h('progress', { key: 'progress', className: 'iwb-task-progress', max: summary.count, value: summary.processed, 'aria-label': '已处理任务项' }),
            h('div', { key: 'stats', className: 'iwb-task-stats' }, [
              h('span', { key: 'done' }, '成功 ' + summary.done),
              h('span', { key: 'fail' }, '失败 ' + summary.failed),
              h('span', { key: 'cancel' }, '取消 ' + summary.cancelled),
              h('span', { key: 'cost' }, summary.amount ? '成功项估算 ' + summary.amount : '费用未知'),
            ]),
            dir ? h('div', { key: 'dir', className: 'iwb-task-stage' }, [
              '导演：', dir.statusLabel || dir.status || '',
              dir.todoSummary ? ' · ' + dir.todoSummary : '',
              dir.stage ? ' · ' + dir.stage : '',
              dir.reviewSummary && dir.reviewSummary.averageOverall !== null && dir.reviewSummary.averageOverall !== undefined ? ' · 平均 ' + dir.reviewSummary.averageOverall + ' 分' : '',
              dir.retryCount ? ' · 已重跑 ' + dir.retryCount + '/' + dir.maxRetries : '',
            ].join('')) : null,
            h('div', { key: 'meta', className: 'iwb-foot-hint' }, [
              taskProgressText(job),
              job.elapsedMs ? '耗时 ' + formatDurationMs(job.elapsedMs) : '',
              job.roleId ? '角色 ' + job.roleId : '',
              dir ? '导演计划 ' + dir.runId : '',
              job.sessionId ? '会话 ' + String(job.sessionId).slice(-8) : '',
            ].filter(Boolean).join(' · ')),
            issue ? h('div', { key: 'err', className: 'iwb-live-err iwb-task-error' }, h(IssueNotice, {
              issue: issue, compact: true, copyId: 'job:' + job.id,
            })) : null,
            (Array.isArray(job.prompts) && job.prompts.length) || job.apiPrompt || job.fullPrompt || job.prompt ? h('details', { key: 'prompt', className: 'iwb-task-prompt' }, [
              h('summary', { key: 's', className: 'iwb-task-prompt-summary' }, [
                '本次执行提示词',
                Array.isArray(job.prompts) && job.prompts.length > 1 ? '（' + job.prompts.length + ' 个）' : '',
                job.model ? ' · ' + job.model : '',
              ].join('')),
              h('div', { key: 'b', className: 'iwb-task-prompt-body' }, h(PromptExecutionList, {
                prompts: job.prompts,
                prompt: job.prompt,
                fullPrompt: job.fullPrompt,
                apiPrompt: job.apiPrompt,
                compacted: job.fullPrompt && job.apiPrompt && job.fullPrompt !== job.apiPrompt,
              })),
            ]) : null,
          ]),
          h('div', { key: 'actions', className: 'iwb-task-actions' }, [
            !running && !isRole && !isAsset && props.onRetry && summary.retries.map(item => h('button', {
              key: item.historyId, type: 'button', className: 'iwb-btn tiny',
              onClick: () => {
                onClose()
                props.onRetry(records.get(item.historyId) || { id: item.historyId, presetId: job.presetId })
              },
            }, '预览重试第 ' + (job.items.indexOf(item) + 1) + ' 张')),
            running ? h('button', {
              key: 'cancel', type: 'button', className: 'iwb-btn tiny',
              disabled: props.cancelBusy === job.id,
              onClick: function () { if (props.onCancel) props.onCancel(job) },
            }, props.cancelBusy === job.id ? '取消中…' : '取消') : null,
            h('button', {
              key: 'view', type: 'button', className: 'iwb-btn tiny',
              onClick: function () { if (props.onOpenWorkspace) props.onOpenWorkspace(job); onClose() },
            }, isRole ? '查看角色' : isAsset ? '查看素材' : '查看作品'),
          ]),
        ])
      }))
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', { className: 'iwb-modal iwb-task-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-task-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-task-title', className: 'iwb-modal-title' }, '全局任务中心'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '查看当前与历史任务；任务提示词和结果关联会持久保留'),
      ]),
      h('div', { key: 'acts', className: 'iwb-row' }, [
        props.onClearFinished ? h('button', {
          key: 'clear', type: 'button', className: 'iwb-btn small',
          disabled: !hasFinished || clearing,
          title: '清除已完成、失败与取消的任务记录（运行中的任务保留）',
          onClick: clearFinished,
        }, clearing ? '清除中…' : '清除已完成') : null,
        h('button', { key: 'r', type: 'button', className: 'iwb-btn small', disabled: !!props.loading, onClick: function () { if (props.onRefresh) props.onRefresh() } }, props.loading ? '刷新中…' : '刷新'),
        h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭任务中心', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
      ]),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [body]),
  ]))
}

function TemplateSaveModal(props) {
  const draft = props.draft
  const onClose = props.onClose
  const [name, setName] = useState((draft && draft.name) || '')
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef(null)
  useDialogA11y(!!draft, onClose, dialogRef)
  if (!draft) return null
  async function submit() {
    if (busy) return
    setBusy(true)
    try {
      await props.onSave(Object.assign({}, draft, { name: String(name || '').trim() || draft.name }))
      onClose()
    } catch (e) { /* 父级已 toast */ } finally { setBusy(false) }
  }
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-template-save-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-template-save-title', className: 'iwb-modal-title' }, '保存提示词模板'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '保存当前提示词、模式、画风与画幅参数，方便下次一键套用'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭保存模板', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      h(Field, { key: 'name', label: '模板名称' },
        h('input', { type: 'text', className: 'iwb-input', value: name, placeholder: '例如：海边人像 / 服装三视图', onChange: function (e) { setName(e.target.value) } })),
      h('div', { key: 'preview', className: 'iwb-prompt-pre', style: { maxHeight: '180px', overflow: 'auto' } }, draft.prompt || ''),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '模板只保存在本机，不包含参考图和 API Key'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存模板'),
      ]),
    ]),
  ]))
}

function AssetEditModal(props) {
  const entry = props.entry
  const toast = props.toast
  const [name, setName] = useState(entry.name || '')
  const [tags, setTags] = useState((entry.tags || []).join(', '))
  const [description, setDescription] = useState(entry.description || '')
  const [cover, setCover] = useState(entry.cover || '')
  const [pieces, setPieces] = useState(function () {
    return (entry.pieces || []).map(function (p) { return { name: p.name || '', label: p.label || '', cutout: !!p.cutout, box: p.box } })
  })
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef(null)
  useDialogA11y(true, function () { if (!busy) props.onClose() }, dialogRef)

  const images = entry.images || []

  async function save() {
    if (busy) return
    setBusy(true)
    try {
      const patch = { name: name, tags: tags, description: description }
      if (images.length > 1) patch.cover = cover
      if (pieces.length) patch.pieces = pieces.map(function (p) { return { name: p.name, label: p.label, cutout: p.cutout, box: p.box } })
      await props.onSave(patch)
      props.onClose()
    } catch (e) {
      if (toast) toast('保存失败：' + String((e && e.message) || e), 'error')
    } finally { setBusy(false) }
  }
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onClose() },
  }, h('div', {
    className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-edit-asset-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-edit-asset-title', className: 'iwb-modal-title' }, '编辑素材'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, (CAT_LABELS[entry.category] || entry.category) + ' · ' + entry.id),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭编辑素材', title: '关闭', onClick: function () { if (!busy) props.onClose() } }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      h(Field, { key: 'name', label: '素材名称' },
        h('input', { type: 'text', className: 'iwb-input', value: name, onChange: function (e) { setName(e.target.value) } })),
      h(Field, { key: 'tags', label: '标签', hint: '用逗号分隔，例如：学院, 水手服, 百褶裙' },
        h('input', { type: 'text', className: 'iwb-input', value: tags, onChange: function (e) { setTags(e.target.value) } })),
      h(Field, { key: 'desc', label: '外观描述', hint: '会写入后续生成的参考图说明' },
        h('textarea', { className: 'iwb-textarea', rows: 4, value: description, onChange: function (e) { setDescription(e.target.value) } })),
      images.length > 1 ? h(Field, { key: 'cover', label: '封面图片', hint: '选择一张图片作为列表与卡片封面' },
        h('select', { className: 'iwb-input', value: cover, onChange: function (e) { setCover(e.target.value) } },
          images.map(function (img) { return h('option', { key: img.file, value: img.file }, img.file) }))) : null,
      pieces.length ? h('div', { key: 'pieces', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '部件信息'),
        h('div', { key: 'list', className: 'iwb-lib-piece-edit' }, pieces.map(function (p, index) {
          return h('div', { key: index, className: 'iwb-lib-piece-edit-row' }, [
            h('input', {
              key: 'n', type: 'text', className: 'iwb-input small', value: p.name, placeholder: '部件 ' + (index + 1),
              onChange: function (e) { setPieces(function (prev) { return prev.map(function (x, i) { return i === index ? Object.assign({}, x, { name: e.target.value }) : x }) }) },
            }),
            h('input', {
              key: 'lb', type: 'text', className: 'iwb-input small', value: p.label, placeholder: '标签 / 类型',
              onChange: function (e) { setPieces(function (prev) { return prev.map(function (x, i) { return i === index ? Object.assign({}, x, { label: e.target.value }) : x }) }) },
            }),
            p.cutout ? h('span', { key: 'c', className: 'iwb-pill ok' }, '透明') : null,
          ])
        })),
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, entry.kind === 'file' ? '保存后会转为标准文件夹素材，原图保持不变' : '图片文件与部件坐标保持不变'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onClose }, '取消'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: save }, busy ? '保存中…' : '保存修改'),
      ]),
    ]),
  ]))
}

function AddMaterialModal(props) {
  const toast = props.toast
  const initialCategory = props.category && CATS.indexOf(props.category) >= 0 ? props.category : 'outfits'
  const [category, setCategory] = useState(initialCategory)
  const [files, setFiles] = useState(function () { return Array.from(props.files || []).filter(isImageFile) })
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef(null)
  const dialogRef = useRef(null)
  useDialogA11y(true, function () { if (!busy) props.onClose() }, dialogRef)

  function addFiles(list) {
    const picked = Array.from(list || []).filter(isImageFile)
    if (!picked.length) {
      if (toast) toast('只支持 PNG / JPEG / WebP / GIF 图片', 'error')
      return
    }
    setFiles(function (prev) {
      const seen = new Set(prev.map(fileKeyOf))
      return prev.concat(picked.filter(function (f) {
        const key = fileKeyOf(f)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      }))
    })
  }

  function onPick(ev) {
    const list = ev.target.files ? Array.from(ev.target.files) : []
    ev.target.value = ''
    addFiles(list)
  }

  function onDrop(ev) {
    ev.preventDefault()
    ev.stopPropagation()
    setDragOver(false)
    readDroppedFiles(ev.dataTransfer).then(addFiles).catch(function (e) {
      if (toast) toast('读取拖入文件失败：' + String((e && e.message) || e), 'error')
    })
  }

  async function importAll() {
    if (!files.length || busy) return
    setBusy(true)
    const imported = []
    let skipped = 0
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        if (file.size > 30 * 1024 * 1024) {
          skipped++
          continue
        }
        setProgress('导入中 ' + (i + 1) + ' / ' + files.length + '…')
        const dataUrl = await fileToDataUrl(file)
        const base = String(file.name || '').replace(/\.[^.]+$/, '') || '未命名素材'
        const r = await apiPost('/library/save', {
          category: category,
          name: base,
          tags: tags,
          description: '',
          images: [{ name: file.name, dataUrl: dataUrl }],
        })
        if (r && r.entry) imported.push(r.entry)
      }
      if (imported.length) {
        if (toast) toast('已导入 ' + imported.length + ' 个素材到「' + (CAT_LABELS[category] || category) + '」' + (skipped ? '，跳过 ' + skipped + ' 个大文件' : ''), 'success')
        if (props.onImported) props.onImported(imported)
        props.onClose()
      } else if (skipped) {
        if (toast) toast('没有导入：图片超过 30MB 上限', 'error')
      }
    } catch (e) {
      if (toast) toast('导入失败：' + String((e && e.message) || e), 'error')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onClose() },
  }, h('div', {
    className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-add-material-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-add-material-title', className: 'iwb-modal-title' }, '导入素材到素材库'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '支持多选图片或拖入文件夹，单张不超过 30MB'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭导入素材', title: '关闭', onClick: function () { if (!busy) props.onClose() } }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      h(Field, { key: 'cat', label: '保存到分类' },
        h('select', { className: 'iwb-input', value: category, disabled: busy, onChange: function (e) { setCategory(e.target.value) } },
          CATS.map(function (c) { return h('option', { key: c, value: c }, CAT_LABELS[c] || c) }))),
      h('div', {
        key: 'drop', className: cx('iwb-lib-dropzone', dragOver && 'over'),
        onDragEnter: function (ev) { if (hasFileDrop(ev.dataTransfer)) { ev.preventDefault(); setDragOver(true) } },
        onDragOver: function (ev) { if (hasFileDrop(ev.dataTransfer)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; setDragOver(true) } },
        onDragLeave: function () { setDragOver(false) },
        onDrop: onDrop,
        onClick: function () { if (!busy && inputRef.current) inputRef.current.click() },
        role: 'button', tabIndex: 0,
        onKeyDown: function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && !busy) { ev.preventDefault(); if (inputRef.current) inputRef.current.click() } },
      }, [
        h(Icon, { key: 'i', name: 'upload', size: 22 }),
        h('div', { key: 'a' }, '点击选择图片，或把图片 / 文件夹拖到这里'),
        h('div', { key: 'b', className: 'iwb-empty-sub' }, files.length ? '已选择 ' + files.length + ' 张图片' : '支持 PNG / JPEG / WebP / GIF'),
      ]),
      h('input', { key: 'f', ref: inputRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onPick }),
      files.length ? h('div', { key: 'files', className: 'iwb-lib-add-files' }, files.map(function (file, index) {
        return h('div', { key: fileKeyOf(file) + ':' + index, className: 'iwb-lib-add-file' }, [
          h('span', { key: 'n', className: 'iwb-asset-name', title: file.name }, file.name),
          h('span', { key: 's', className: 'iwb-asset-tag' }, formatBytes(file.size)),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', disabled: busy, title: '移除文件', onClick: function () { setFiles(function (prev) { return prev.filter(function (_, i) { return i !== index }) }) } }, h(Icon, { name: 'x', size: 12 })),
        ])
      })) : null,
      h(Field, { key: 'tags', label: '统一标签（可选）', hint: '用逗号分隔，会应用到本次导入的所有素材' },
        h('input', { type: 'text', className: 'iwb-input', value: tags, disabled: busy, placeholder: '例如：学院, 水手服', onChange: function (e) { setTags(e.target.value) } })),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '图片会按当前分类保存到本地素材库'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onClose }, '取消'),
        h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy || !files.length, onClick: importAll }, busy ? (progress || '导入中…') : ('导入 ' + files.length + ' 张到素材库')),
      ]),
    ]),
  ]))
}

export { SaveHistoryAssetModal, HistoryToRoleRefModal, CompareModal, BatchReviewModal, TaskCenterModal, TemplateSaveModal, AssetEditModal, AddMaterialModal }
