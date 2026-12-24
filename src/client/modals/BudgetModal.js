// 预算与消费设置：预算上限、拦截策略、会话 / 项目消费统计。
import { apiGet, apiPut } from '../shared/api.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon, useDialogA11y } from '../shared/ui.js'

function moneyText(n) {
  const v = Number(n)
  return Number.isFinite(v) ? v.toFixed(2) : '0.00'
}

function formOf(settings) {
  const s = settings || {}
  return {
    currency: s.currency || 'CNY',
    requestLimit: s.requestLimit || 0,
    sessionLimit: s.sessionLimit || 0,
    projectLimit: s.projectLimit || 0,
    enforce: s.enforce === 'block' ? 'block' : 'confirm',
  }
}

function hasBudgetLimits(settings) {
  const s = settings || {}
  return Number(s.requestLimit) > 0 || Number(s.sessionLimit) > 0 || Number(s.projectLimit) > 0
}

function pricingHint(pricing) {
  if (!pricing || pricing.configured === false) return ''
  if (pricing.mode === 'manual') return '人工单价 ' + moneyText(pricing.unitPrice) + ' ' + (pricing.currency || 'CNY') + '/张（按张数覆盖，不叠加参考图费）'
  const parts = []
  if (Number(pricing.inputUnitPrice) > 0) parts.push('参考图 ' + moneyText(pricing.inputUnitPrice) + ' ' + (pricing.currency || 'CNY') + '/张')
  parts.push('输出 ' + moneyText(pricing.unitPrice) + ' ' + (pricing.currency || 'CNY') + '/张（按像素档位）')
  return parts.join(' · ')
}

function limitSummary(settings, pricing) {
  const s = settings || {}
  const parts = []
  if (Number(s.requestLimit) > 0) parts.push('单次 ≤ ' + moneyText(s.requestLimit))
  if (Number(s.sessionLimit) > 0) parts.push('会话 ≤ ' + moneyText(s.sessionLimit))
  if (Number(s.projectLimit) > 0) parts.push('项目 ≤ ' + moneyText(s.projectLimit))
  if (parts.length) return parts.join(' · ') + ' ' + (s.currency || 'CNY')
  if (pricing && pricing.configured === false) return '未设置上限 · 未配置模型单价（未启用费用保护）'
  return '未设置上限（仅显示估算，不拦截）'
}

function BudgetModal(props) {
  const open = !!props.open
  const onClose = props.onClose
  const toast = props.toast
  const dialogRef = useRef(null)
  const [data, setData] = useState(null)
  const [form, setForm] = useState(formOf(null))
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  useDialogA11y(open, onClose, dialogRef)

  function query() {
    const params = []
    if (props.sessionId) params.push('sessionId=' + encodeURIComponent(props.sessionId))
    if (props.projectId) params.push('projectId=' + encodeURIComponent(props.projectId))
    if (props.presetId) params.push('presetId=' + encodeURIComponent(props.presetId))
    return params.length ? '?' + params.join('&') : ''
  }

  function load() {
    setLoading(true)
    setReady(false)
    setError('')
    return apiGet('/budget' + query()).then(function (r) {
      setData(r)
      setForm(formOf(r && r.settings))
      setReady(true)
    }).catch(function (e) {
      setReady(false)
      setError(String((e && e.message) || e))
    }).finally(function () { setLoading(false) })
  }

  useEffect(function () {
    if (!open) return
    setMessage('')
    load()
  }, [open, props.sessionId, props.projectId, props.presetId])

  if (!open) return null
  const summary = (data && data.summary) || { total: 0, sessionSpent: 0, projectSpent: 0, recent: [], currency: form.currency }
  const recent = Array.isArray(summary.recent) ? summary.recent : []
  const pendingReview = summary.pendingReview && Number(summary.pendingReview.count) > 0 ? summary.pendingReview : null
  const pricing = data && data.pricing ? data.pricing : null
  const pricingOff = !!(pricing && pricing.configured === false)
  const limitsOff = !hasBudgetLimits(form)

  function update(key, value) {
    setForm(function (prev) { return Object.assign({}, prev, { [key]: value }) })
    setMessage('')
  }

  async function save() {
    if (saving || !ready) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const r = await apiPut('/budget', Object.assign({}, form, {
        sessionId: props.sessionId || '',
        projectId: props.projectId || '',
        presetId: props.presetId || '',
      }))
      setData(r)
      setForm(formOf(r && r.settings))
      setMessage('预算设置已保存')
      if (toast) toast('预算设置已保存', 'success')
      if (typeof props.onSaved === 'function') props.onSaved(r)
    } catch (e) {
      setError(String((e && e.message) || e))
    } finally { setSaving(false) }
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !saving) onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-budget-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-budget-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-budget-title', className: 'iwb-modal-title' }, '预算与消费'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '按模型单价估算费用；按会话 / 项目累计成功生成的消费'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭预算设置', disabled: saving, onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
     h('div', { key: 'body', className: 'iwb-modal-body iwb-budget-body' }, [
      loading && !data ? h('div', { key: 'loading', className: 'iwb-modal-loading' }, '读取预算信息中…') : null,
      data && data.warning ? h('div', { key: 'warn', className: 'iwb-result-banner bad' }, data.warning) : null,
      pricingOff ? h('div', { key: 'pricing-warn', className: 'iwb-budget-warning' }, [
        h(Icon, { key: 'i', name: 'gear', size: 14 }),
        h('div', { key: 'tx' }, [
          h('div', { key: 't', className: 'iwb-budget-warning-t' }, '未启用费用保护：当前模型未配置单张价格'),
          h('div', { key: 's', className: 'iwb-budget-warning-s' }, '费用估算与预算拦截不会生效。请到「设置 → 生成与模型 → 编辑预设」填写「单张价格（用于预算估算）」与「价格币种」' + (pricing.presetName ? '（预设：' + pricing.presetName + '）' : '') + '，保存模型配置后再设置至少一个预算上限。'),
        ]),
      ]) : null,
      data && !pricingOff && limitsOff ? h('div', { key: 'limit-warn', className: 'iwb-budget-warning soft' }, [
        h(Icon, { key: 'i', name: 'gear', size: 14 }),
        h('div', { key: 'tx' }, [
          h('div', { key: 't', className: 'iwb-budget-warning-t' }, '尚未设置预算上限'),
          h('div', { key: 's', className: 'iwb-budget-warning-s' }, '已配置模型单价，但未设置任何上限：本次只显示估算费用，不会拦截。设置单次、会话或项目上限后才会按金额保护。'),
        ]),
      ]) : null,
      data && pricingHint(pricing) ? h('div', { key: 'price-info', className: 'iwb-settings-hint' }, '当前计费口径：' + pricingHint(pricing)) : null,
      pendingReview ? h('div', { key: 'pending-review', className: 'iwb-budget-warning soft' }, [
        h(Icon, { key: 'i', name: 'gear', size: 14 }),
        h('div', { key: 'tx' }, [
          h('div', { key: 't', className: 'iwb-budget-warning-t' }, '待核对消费 ' + pendingReview.count + ' 项'),
          h('div', { key: 's', className: 'iwb-budget-warning-s' }, '这些请求已发出但结果失败或取消，无法确认是否计费；已按估算 ' + moneyText(pendingReview.amount) + ' ' + (pendingReview.currency || form.currency) + ' 计入预占，避免重复提交超出预算。'),
        ]),
      ]) : null,

      data ? h('div', { key: 'stats', className: 'iwb-budget-stats' }, [
        h('div', { key: 'total', className: 'iwb-budget-stat' }, [
          h('div', { key: 'l', className: 'iwb-budget-stat-label' }, '累计消费'),
          h('div', { key: 'v', className: 'iwb-budget-stat-value' }, moneyText(summary.total) + ' ' + (summary.currency || form.currency)),
        ]),
        h('div', { key: 'session', className: 'iwb-budget-stat' }, [
          h('div', { key: 'l', className: 'iwb-budget-stat-label' }, '当前会话'),
          h('div', { key: 'v', className: 'iwb-budget-stat-value' }, props.sessionId ? moneyText(summary.sessionSpent) + ' ' + (summary.currency || form.currency) : '未绑定会话'),
        ]),
        h('div', { key: 'project', className: 'iwb-budget-stat' }, [
          h('div', { key: 'l', className: 'iwb-budget-stat-label' }, '当前项目'),
          h('div', { key: 'v', className: 'iwb-budget-stat-value' }, props.projectId ? moneyText(summary.projectSpent) + ' ' + (summary.currency || form.currency) : '未关联项目'),
        ]),
      ]) : null,
      h('div', { key: 'form', className: 'iwb-budget-form' }, [
        h('div', { key: 'r1', className: 'iwb-budget-grid3' }, [
          h(Field, { key: 'cur', label: '币种', hint: '与模型单张价格币种一致时才按金额拦截' },
            h('input', { type: 'text', className: 'iwb-input', value: form.currency, onChange: function (e) { update('currency', e.target.value) } })),
          h(Field, { key: 'req', label: '单次上限', hint: '0 = 不限制' },
            h('input', { type: 'number', min: 0, step: '0.01', className: 'iwb-input', value: form.requestLimit, onChange: function (e) { update('requestLimit', Number(e.target.value)) } })),
          h(Field, { key: 'enforce', label: '超预算处理', hint: '警告确认：需勾选确认；直接拦截：禁止提交' },
            h('select', { className: 'iwb-input', value: form.enforce, onChange: function (e) { update('enforce', e.target.value) } }, [
              h('option', { key: 'confirm', value: 'confirm' }, '超出时要求明确确认'),
              h('option', { key: 'block', value: 'block' }, '超出时直接拦截'),
            ])),
        ]),
        h('div', { key: 'r2', className: 'iwb-budget-grid2' }, [
          h(Field, { key: 'sess', label: '会话预算上限', hint: '0 = 不限制；按会话累计成功生成的估算费用' },
            h('input', { type: 'number', min: 0, step: '0.01', className: 'iwb-input', value: form.sessionLimit, onChange: function (e) { update('sessionLimit', Number(e.target.value)) } })),
          h(Field, { key: 'proj', label: '项目预算上限', hint: '0 = 不限制；按项目累计成功生成的估算费用' },
            h('input', { type: 'number', min: 0, step: '0.01', className: 'iwb-input', value: form.projectLimit, onChange: function (e) { update('projectLimit', Number(e.target.value)) } })),
        ]),
        h('div', { key: 'hint', className: 'iwb-budget-hint' }, '「单张价格」填 0 时使用 Provider 官方静态价格（含输入参考图费用）；填大于 0 时按人工总价覆盖并只乘张数。模型单张价格在「设置 → 生成与模型 → 编辑预设」填写，保存后生效。'),
      ]),
      recent.length ? h('div', { key: 'recent', className: 'iwb-budget-recent' }, [
        h('div', { key: 't', className: 'iwb-budget-recent-title' }, '最近消费记录'),
        h('div', { key: 'list', className: 'iwb-budget-recent-list' }, recent.map(function (entry) {
          return h('div', { key: entry.id || (entry.at + entry.amount), className: 'iwb-budget-recent-row' }, [
            h('span', { key: 'a', className: 'iwb-budget-recent-amount' }, moneyText(entry.amount) + ' ' + (entry.currency || '')),
            h('span', { key: 'm', className: 'iwb-budget-recent-meta' }, [entry.model, entry.kind, entry.at ? String(entry.at).slice(0, 16).replace('T', ' ') : ''].filter(Boolean).join(' · ')),
          ])
        })),
      ]) : null,
      error ? h('div', { key: 'err', className: 'iwb-validation' }, [
        h('span', { key: 'message' }, error),
        !ready ? h('button', { key: 'retry', type: 'button', className: 'iwb-btn small', disabled: loading, onClick: load }, '重新读取') : null,
      ]) : null,
      message ? h('div', { key: 'msg', className: 'iwb-result-banner ok' }, message) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, limitSummary(form, pricing)),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        props.onOpenUsage ? h('button', { key: 'usage', type: 'button', className: 'iwb-btn', disabled: saving, onClick: props.onOpenUsage }, '查看用量') : null,
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: saving, onClick: onClose }, '关闭'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: saving || loading || !ready, onClick: save }, saving ? '保存中…' : '保存预算设置'),
      ]),
    ]),
  ]))
}

function BudgetSettingsCard(props) {
  const options = props || {}
  const [data, setData] = useState(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  function load() {
    return apiGet('/budget').then(function (r) {
      setData(r)
      setError('')
    }).catch(function (e) { setError(String((e && e.message) || e)) })
  }
  useEffect(function () { load() }, [])
  const settings = data && data.settings
  const summary = data && data.summary
  return h(React.Fragment, { key: 'budget-card' }, [
    h('section', { key: 'card', className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'tasks', size: 15 }), '预算与消费']),
        h('span', { key: 's', className: 'iwb-settings-card-sub' }, settings ? limitSummary(settings, data.pricing) : '读取中…'),
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
        error ? h('div', { key: 'e', className: 'iwb-settings-hint' }, '读取预算失败：' + error) : null,
        data && data.warning ? h('div', { key: 'w', className: 'iwb-settings-hint' }, data.warning) : null,
        data && data.pricing && data.pricing.configured === false ? h('div', { key: 'poff', className: 'iwb-settings-hint iwb-budget-off-hint' }, '当前模型没有官方静态价格且未填写单张价格，费用估算和预算拦截未启用') : null,
        summary ? h('div', { key: 'stats', className: 'iwb-settings-hint' }, '累计消费 ' + moneyText(summary.total) + ' ' + (summary.currency || 'CNY') + ' · 共 ' + (summary.count || 0) + ' 条记录') : null,
        h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
          h('button', { key: 'open', type: 'button', className: 'iwb-btn small', onClick: function () { setOpen(true) } }, '设置预算与查看消费'),
        ]),
      ]),
    ]),
    open ? h(BudgetModal, {
      key: 'budget-modal', open: true,
      sessionId: options.sessionId || '',
      projectId: options.projectId || '',
      onClose: function () { setOpen(false); load() },
      onSaved: function () { load() },
    }) : null,
  ])
}

export { BudgetModal, BudgetSettingsCard, moneyText }
