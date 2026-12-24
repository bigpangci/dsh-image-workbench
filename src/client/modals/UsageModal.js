// 模型用量统计：按模型汇总成功生成张数与时间、按天 / 月分布与最近记录。
import { apiGet, cx } from '../shared/api.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

const RANGES = [
  { days: 7, label: '近 7 天' },
  { days: 30, label: '近 30 天' },
  { days: 90, label: '近 90 天' },
  { days: 365, label: '近一年' },
  { days: 0, label: '全部' },
]

const KIND_LABELS = {
  generate: '图片创作',
  'batch-generate': '批量生成',
  'tool-generate': 'Agent 生图',
  'role-generate': '角色生图',
  'role-consistency': '角色一致性',
  'asset-extract': '素材提取',
}

function kindLabel(kind) {
  return KIND_LABELS[kind] || kind || '生成'
}

function usageTimeText(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const now = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (d.toDateString() === now.toDateString()) return '今天 ' + hh + ':' + mm
  const date = (d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '/') + (d.getMonth() + 1) + '/' + d.getDate()
  return date + ' ' + hh + ':' + mm
}

function statNode(key, label, value) {
  return h('div', { key: key, className: 'iwb-usage-stat' }, [
    h('div', { key: 'l', className: 'iwb-usage-stat-label' }, label),
    h('div', { key: 'v', className: 'iwb-usage-stat-value' }, value),
  ])
}

function UsageModal(props) {
  const open = !!props.open
  const onClose = props.onClose
  const dialogRef = useRef(null)
  const seqRef = useRef(0)
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useDialogA11y(open, onClose, dialogRef)

  function load(nextDays) {
    const value = nextDays === undefined ? days : nextDays
    const seq = ++seqRef.current
    setLoading(true)
    setError('')
    return apiGet('/usage?days=' + encodeURIComponent(String(value))).then(function (r) {
      if (seq === seqRef.current) setData(r || null)
    }).catch(function (e) {
      if (seq === seqRef.current) setError(String((e && e.message) || e))
    }).finally(function () {
      if (seq === seqRef.current) setLoading(false)
    })
  }

  useEffect(function () {
    if (!open) return undefined
    setDays(30)
    setData(null)
    setError('')
    load(30)
    return function () { seqRef.current++ }
  }, [open])

  if (!open) return null
  const totals = (data && data.totals) || { images: 0, records: 0, models: 0, todayImages: 0, firstAt: '', lastAt: '', textCalls: 0, textModels: 0, todayTextCalls: 0, textLastAt: '' }
  const models = (data && Array.isArray(data.models)) ? data.models : []
  const bucketInfo = (data && data.buckets) || { kind: 'day', items: [] }
  const buckets = Array.isArray(bucketInfo.items) ? bucketInfo.items : []
  const recent = (data && Array.isArray(data.recent)) ? data.recent : []
  const textModels = (data && Array.isArray(data.textModels)) ? data.textModels : []
  const textRecent = (data && Array.isArray(data.textRecent)) ? data.textRecent : []
  const maxCount = buckets.reduce(function (m, b) { return Math.max(m, Number(b.count) || 0) }, 0)
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 12))

  function selectRange(nextDays) {
    if (nextDays === days && !error) return
    setDays(nextDays)
    load(nextDays)
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-usage-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-usage-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-usage-title', className: 'iwb-modal-title' }, '模型用量'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '按模型统计成功生成的图片张数与时间；删除历史图片不会抹掉用量'),
      ]),
      h('div', { key: 'act', className: 'iwb-row' }, [
        h('button', {
          key: 'refresh', type: 'button', className: 'iwb-icon-btn', title: '刷新用量',
          'aria-label': '刷新用量', disabled: loading, onClick: function () { load(days) },
        }, h(Icon, { name: 'refresh', size: 16 })),
        h('button', {
          key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭模型用量',
          onClick: onClose, title: '关闭',
        }, h(Icon, { name: 'x', size: 18 })),
      ]),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-usage-body' }, [
      h('div', { key: 'ranges', className: 'iwb-usage-ranges', role: 'group', 'aria-label': '统计时间范围' }, [
        ...RANGES.map(function (range) {
          return h('button', {
            key: 'r' + range.days,
            type: 'button',
            className: cx('iwb-usage-range', days === range.days && 'active'),
            'aria-pressed': days === range.days,
            onClick: function () { selectRange(range.days) },
          }, range.label)
        }),
        loading && data ? h('span', { key: 'busy', className: 'iwb-usage-busy' }, [h('span', { key: 's', className: 'iwb-spinner' }), '刷新中…']) : null,
      ]),
      error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
      !data && loading ? h('div', { key: 'loading', className: 'iwb-modal-loading' }, '读取用量统计中…') : null,
      data ? h(React.Fragment, { key: 'data' }, [
        h('div', { key: 'stats', className: 'iwb-usage-stats' }, [
          statNode('s1', '区间生成', totals.images + ' 张'),
          statNode('s2', '文本辅助', (Number(totals.textCalls) || 0) + ' 次'),
          statNode('s3', '模型数', totals.models + ' 个'),
          statNode('s4', '今日生成', totals.todayImages + ' 张'),
          statNode('s5', '最近生成', totals.lastAt ? usageTimeText(totals.lastAt) : '—'),
          statNode('s6', '输入参考图', (Number(totals.inputImages) || 0) + ' 张'),
          statNode('s7', '输出 Token', Number(totals.outputTokens || 0).toLocaleString()),
          Number(totals.cost) > 0 ? statNode('s8', '估算消费', Number(totals.cost).toFixed(2) + ' ' + (totals.costCurrency || 'CNY')) : null,
        ].filter(Boolean)),
        totals.images === 0 && (Number(totals.textCalls) || 0) === 0
          ? h('div', { key: 'empty', className: 'iwb-usage-empty' }, [
            h('div', { key: 't' }, '该时间范围内暂无成功生成记录'),
            h('div', { key: 's' }, '成功生成的图片与文本辅助调用会自动按模型、日期计入用量统计'),
          ])
          : h(React.Fragment, { key: 'content' }, [
            totals.images > 0 ? h(React.Fragment, { key: 'images' }, [
            h('div', { key: 'models', className: 'iwb-usage-section' }, [
              h('div', { key: 'title', className: 'iwb-usage-section-title' }, '按模型统计'),
              h('div', { key: 'table', className: 'iwb-usage-table' }, [
                h('div', { key: 'head', className: 'iwb-usage-model-row head' }, [
                  h('span', { key: 'm' }, '模型'),
                  h('span', { key: 'c' }, '张数'),
                  h('span', { key: 'p' }, '占比'),
                  h('span', { key: 'l' }, '最近生成'),
                  h('span', { key: 'f' }, '首次生成'),
                ]),
                ...models.map(function (m) {
                  const pct = Number(m.percent) || 0
                  return h('div', { key: 'm:' + m.model, className: 'iwb-usage-model-row' }, [
                    h('div', { key: 'm', className: 'iwb-usage-model-main' }, [
                      h('div', { key: 'n', className: 'iwb-usage-model-name', title: m.model }, m.model),
                      (m.providerLabel || m.provider) ? h('div', { key: 'p', className: 'iwb-usage-model-sub' }, m.providerLabel || m.provider) : null,
                    ]),
                    h('span', { key: 'c', className: 'iwb-usage-model-count' }, String(m.images) + ' 张'),
                    h('span', { key: 'p', className: 'iwb-usage-model-pct' }, [
                      h('span', { key: 'bar', className: 'iwb-usage-pct-bar' }, h('span', { className: 'iwb-usage-pct-fill', style: { width: pct + '%' } })),
                      h('span', { key: 'v', className: 'iwb-usage-pct-val' }, pct + '%'),
                    ]),
                    h('span', { key: 'l', className: 'iwb-usage-model-time', title: m.lastAt || '' }, usageTimeText(m.lastAt)),
                    h('span', { key: 'f', className: 'iwb-usage-model-time', title: m.firstAt || '' }, usageTimeText(m.firstAt)),
                  ])
                }),
              ]),
            ]),
            buckets.length ? h('div', { key: 'chart', className: 'iwb-usage-section' }, [
              h('div', { key: 'title', className: 'iwb-usage-section-title' }, bucketInfo.kind === 'month' ? '按月生成分布' : '按天生成分布'),
              h('div', { key: 'bars', className: 'iwb-usage-bars' }, buckets.map(function (b, i) {
                const count = Number(b.count) || 0
                const pct = maxCount > 0 && count > 0 ? Math.max(8, Math.round((count / maxCount) * 100)) : 0
                return h('div', {
                  key: 'b:' + b.key,
                  className: cx('iwb-usage-bucket', count > 0 && 'has'),
                  title: b.key + '：' + count + ' 张',
                }, [
                  h('span', { key: 'n', className: 'iwb-usage-bucket-num' }, count > 0 ? String(count) : ''),
                  h('span', { key: 'w', className: 'iwb-usage-bucket-wrap' }, count > 0 ? h('span', { className: 'iwb-usage-bucket-bar', style: { height: pct + '%' } }) : null),
                  h('span', { key: 'l', className: 'iwb-usage-bucket-label' }, (i % labelEvery === 0 || i === buckets.length - 1) ? b.label : ''),
                ])
              })),
            ]) : null,
            recent.length ? h('div', { key: 'recent', className: 'iwb-usage-section' }, [
              h('div', { key: 'title', className: 'iwb-usage-section-title' }, '最近生成记录'),
              h('div', { key: 'list', className: 'iwb-usage-recent-list' }, recent.map(function (r, i) {
                return h('div', { key: (r.id || r.historyId || '') + ':' + r.at + ':' + i, className: 'iwb-usage-recent-row' }, [
                  h('span', { key: 't', className: 'iwb-usage-recent-time', title: r.at || '' }, usageTimeText(r.at)),
                  h('span', { key: 'm', className: 'iwb-usage-recent-model', title: r.model }, r.model),
                  h('span', { key: 'k', className: 'iwb-usage-recent-kind' }, kindLabel(r.kind)),
                  r.prompt ? h('span', { key: 'p', className: 'iwb-usage-recent-prompt', title: r.prompt }, r.prompt) : null,
                  h('span', { key: 'c', className: 'iwb-usage-recent-count' }, '×' + (Number(r.count) || 1)),
                ])
              })),
            ]) : null,
            ]) : null,
            (Number(totals.textCalls) || 0) > 0 ? h('div', { key: 'text-assist', className: 'iwb-usage-section' }, [
              h('div', { key: 'title', className: 'iwb-usage-section-title' }, '文本辅助调用（' + totals.textCalls + ' 次）'),
              h('div', { key: 'models', className: 'iwb-usage-text-list' }, textModels.map(function (m) {
                return h('div', { key: 'tm:' + m.model, className: 'iwb-usage-text-row' }, [
                  h('div', { key: 'main', className: 'iwb-usage-model-main' }, [
                    h('div', { key: 'n', className: 'iwb-usage-model-name', title: m.model }, m.model),
                    h('div', { key: 'p', className: 'iwb-usage-model-sub' }, [m.providerLabel || m.provider || 'DSH 对话模型', m.labels && m.labels.length ? m.labels.slice(0, 3).map(function (x) { return x.label + ' ' + x.calls }).join(' / ') : ''].filter(Boolean).join(' · ')),
                  ]),
                  h('span', { key: 'c', className: 'iwb-usage-model-count' }, String(m.calls) + ' 次'),
                  h('span', { key: 'l', className: 'iwb-usage-model-time', title: m.lastAt || '' }, usageTimeText(m.lastAt)),
                ])
              })),
              textRecent.length ? h('div', { key: 'recent-text', className: 'iwb-usage-recent-list' }, textRecent.slice(0, 20).map(function (r, i) {
                return h('div', { key: 'tr:' + (r.id || '') + ':' + r.at + ':' + i, className: 'iwb-usage-recent-row' }, [
                  h('span', { key: 't', className: 'iwb-usage-recent-time', title: r.at || '' }, usageTimeText(r.at)),
                  h('span', { key: 'm', className: 'iwb-usage-recent-model', title: r.model }, r.model),
                  h('span', { key: 'k', className: 'iwb-usage-recent-kind' }, r.label || '文本辅助'),
                  h('span', { key: 'c', className: 'iwb-usage-recent-count' }, '×1'),
                ])
              })) : null,
            ]) : null,
          ]),
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, '成功生成的图片与文本辅助调用按模型 / 日期计入；旧历史自动汇总，删除历史图片不会抹掉用量。'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'close', type: 'button', className: 'iwb-btn', onClick: onClose }, '关闭'),
      ]),
    ]),
  ]))
}

function UsageSettingsCard() {
  const [data, setData] = useState(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function load() {
    setLoading(true)
    return apiGet('/usage?days=30').then(function (r) {
      setData(r || null)
      setError('')
    }).catch(function (e) {
      setError(String((e && e.message) || e))
    }).finally(function () { setLoading(false) })
  }

  useEffect(function () { load() }, [])
  const totals = data && data.totals
  const topModel = data && Array.isArray(data.models) && data.models[0] ? data.models[0] : null
  const summary = totals
    ? (totals.images > 0 || (Number(totals.textCalls) || 0) > 0
      ? ('近 30 天生成 ' + totals.images + ' 张 · 文本辅助 ' + (Number(totals.textCalls) || 0) + ' 次 · ' + totals.models + ' 个图片模型' + (topModel ? (' · 最多：' + topModel.model + ' ' + topModel.images + ' 张') : ''))
      : '近 30 天暂无成功生成记录')
    : ''
  return h(React.Fragment, { key: 'usage-card' }, [
    h('section', { key: 'card', className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'chart', size: 15 }), '模型用量']),
        h('span', { key: 's', className: 'iwb-settings-card-sub' }, '近 30 天 · 按模型统计'),
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
        error ? h('div', { key: 'e', className: 'iwb-settings-hint' }, '读取用量失败：' + error) : null,
        summary ? h('div', { key: 'stats', className: 'iwb-settings-hint' }, summary)
          : (loading ? h('div', { key: 'loading', className: 'iwb-settings-hint' }, '读取用量中…') : null),
        h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
          h('button', { key: 'open', type: 'button', className: 'iwb-btn small', onClick: function () { setOpen(true) } }, '查看模型用量报表'),
        ]),
      ]),
    ]),
    open ? h(UsageModal, {
      key: 'usage-modal', open: true,
      onClose: function () { setOpen(false); load() },
    }) : null,
  ])
}

export { UsageModal, UsageSettingsCard }
