// 生成前二次确认弹窗。
import { cx } from '../shared/api.js'
import { PromptExecutionList, PromptRefsList, PromptWarnings } from '../shared/prompt-display.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

function moneyText(n) {
  const v = Number(n)
  return Number.isFinite(v) ? v.toFixed(2) : '0.00'
}

function GenerateConfirmModal(props) {
  const request = props.request
  const busy = !!props.busy
  const error = props.error || ''
  const dialogRef = useRef(null)
  const confirmingRef = useRef(false)
  const [budgetAck, setBudgetAck] = useState(false)
  useEffect(function () { setBudgetAck(false); confirmingRef.current = false }, [request])
  useEffect(function () { if (!busy) confirmingRef.current = false }, [busy, error])
  useDialogA11y(!!request, function () { if (!busy && props.onCancel) props.onCancel() }, dialogRef)
  if (!request) return null
  const preview = request.preview || {}
  const budget = request.budget || null
  const budgetBlocked = !!(budget && budget.blocked)
  const budgetNeedsAck = !!(budget && budget.requiresConfirmation && !budget.blocked)
  const canConfirm = !busy && !error && !budgetBlocked && (!budgetNeedsAck || budgetAck)
  const items = Array.isArray(preview.prompts) && preview.prompts.length ? preview.prompts : [preview]
  const refs = Array.isArray(preview.refs) ? preview.refs : (items[0] && Array.isArray(items[0].refs) ? items[0].refs : [])
  const warnings = []
  const warningKeys = new Set()
  function collectWarnings(list) {
    if (!Array.isArray(list)) return
    for (const w of list) {
      if (!w || !w.message) continue
      const key = (w.code || '') + '|' + w.message
      if (warningKeys.has(key)) continue
      warningKeys.add(key)
      warnings.push(w)
    }
  }
  collectWarnings(preview.warnings)
  for (const item of items) collectWarnings(item && item.warnings)
  const chips = []
  if (preview.presetName || preview.provider || preview.model) chips.push((preview.presetName ? preview.presetName + ' · ' : '') + (preview.provider || '生图模型') + (preview.model ? ' · ' + preview.model : ''))
  if (preview.aspect) chips.push('画幅 ' + preview.aspect)
  if (preview.resolution) chips.push('分辨率 ' + preview.resolution)
  if (preview.layerDecomposition) chips.push('图层拆分 · 最多 ' + (Number(preview.layerDecomposition.maxImages) || 3) + ' 张（含底图）')
  else if (preview.count) chips.push(String(preview.count) + ' 张')
  if (preview.outputFormat) chips.push(String(preview.outputFormat).toUpperCase())
  if (preview.background === 'transparent') chips.push('透明背景')
  else if (preview.background === 'opaque') chips.push('纯色背景')
  if (preview.watermark === false) chips.push('无水印')
  const cost = preview.cost || (budget && budget.known ? { known: true, amount: budget.amount, currency: budget.currency } : null)
  const estimate = cost?.known && Number.isFinite(cost.amount) ? moneyText(cost.amount) + ' ' + (cost.currency || '') : '费用未知'
  if (cost && cost.known && Number.isFinite(cost.amount) && Number(cost.inputAmount) > 0) {
    const refsPart = Number(cost.inputImages) > 0 ? ('参考图 ' + cost.inputImages + ' 张 × ' + (Number(cost.requests) || 1) + ' 次') : '输入图'
    chips.push('估算 ' + estimate + '（输出 ' + moneyText(cost.outputAmount) + ' + ' + refsPart + ' ' + moneyText(cost.inputAmount) + '）')
  } else {
    chips.push('估算 ' + estimate)
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onCancel() },
  }, h('div', {
    className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
    'aria-labelledby': 'iwb-confirm-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-confirm-title', className: 'iwb-modal-title' }, request.title || '确认本次生成'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, request.subtitle || '请核对本次执行的提示词与参数，确认后才会提交任务'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭确认', disabled: busy, onClick: props.onCancel, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
      chips.length ? h('div', { key: 'meta', className: 'iwb-confirm-chips' }, chips.map(function (c, i) {
        return h('span', { key: i, className: 'iwb-confirm-chip' }, c)
      })) : null,
      warnings.length ? h(PromptWarnings, { key: 'warnings', warnings: warnings, limit: 5 }) : null,
      request.referencePaths?.length === refs.length && refs.length > 0 && request.referencePaths.some(Boolean)
        ? h('div', { key: 'images', className: 'iwb-confirm-images' }, refs.map((ref, i) =>
          h('div', { key: i }, [
            request.referencePaths[i] ? h(Img, { key: 'img', path: request.referencePaths[i], alt: ref.label }) : null,
            h('span', { key: 'label', title: ref.description || ref.label }, (i + 1) + ' · ' + ref.label),
          ])))
        : h(PromptRefsList, { key: 'refs', refs }),
      h('div', { key: 'prompts', className: 'iwb-confirm-prompts' }, h(PromptExecutionList, {
        prompts: preview.prompts,
        prompt: preview.prompt,
        fullPrompt: preview.fullPrompt,
        apiPrompt: preview.apiPrompt,
        compacted: preview.compacted,
      })),
      budget ? h('div', {
        key: 'budget',
        className: cx('iwb-confirm-budget', budgetBlocked && 'blocked', budgetNeedsAck && 'warn', budget.status === 'unknown' && 'off'),
      }, [
        h('div', { key: 'h', className: 'iwb-confirm-budget-head' }, [
          h(Icon, { key: 'i', name: budgetBlocked || budgetNeedsAck || budget.status === 'unknown' ? 'gear' : 'sparkles', size: 13 }),
          h('span', { key: 't' }, budgetBlocked ? '预算拦截' : budgetNeedsAck ? '超出预算' : budget.status === 'unknown' ? '未启用费用保护' : '预计费用'),
        ]),
        h('div', { key: 'm', className: 'iwb-confirm-budget-msg' }, budget.message || ''),
        budget.known ? h('div', { key: 'd', className: 'iwb-confirm-budget-detail' }, [
          '本次 ' + moneyText(budget.amount) + ' ' + budget.currency,
          budget.limits && budget.limits.sessionLimit > 0 ? ' · 会话已用 ' + moneyText(budget.spent && budget.spent.session) + ' / 上限 ' + moneyText(budget.limits.sessionLimit) : '',
          budget.limits && budget.limits.projectLimit > 0 ? ' · 项目已用 ' + moneyText(budget.spent && budget.spent.project) + ' / 上限 ' + moneyText(budget.limits.projectLimit) : '',
          budget.limits && budget.limits.requestLimit > 0 ? ' · 单次上限 ' + moneyText(budget.limits.requestLimit) : '',
        ].join('')) : null,
        budgetNeedsAck ? h('label', { key: 'ack', className: 'iwb-check-row iwb-confirm-budget-ack' }, [
          h('input', { key: 'i', type: 'checkbox', checked: budgetAck, onChange: function (e) { setBudgetAck(e.target.checked) } }),
          h('span', { key: 't' }, '我已知晓本次预计超出预算，仍要生成'),
        ]) : null,
        budgetBlocked ? h('div', { key: 'b', className: 'iwb-confirm-budget-block' }, '请先在预算设置中提高上限，或减少张数 / 降低分辨率后重试。') : null,
      ]) : null,
      error ? h('div', { key: 'err', className: 'iwb-validation' }, [
        h('div', { key: 'message' }, error),
        h('div', { key: 'hint' }, '为避免使用失效确认或重复提交，请关闭后重新操作并获取最新预览。'),
      ]) : null,
      h('div', { key: 'note', className: 'iwb-confirm-note' }, request.note || '确认后会提交任务并调用模型，可能产生费用。'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, error ? '请重新发起操作，获取新的确认令牌' : (budgetBlocked ? '已超过预算上限，本次不会提交' : '预计费用 · ' + estimate)),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        error ? null : h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onCancel }, busy ? '提交中…' : (request.cancelLabel || '返回修改')),
        h('button', {
          key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy || (!error && !canConfirm),
          onKeyDown: function (e) {
            if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault()
          },
          onClick: function () {
            if (confirmingRef.current) return
            if (error) { props.onCancel(); return }
            if (busy || !canConfirm) return
            confirmingRef.current = true
            props.onConfirm({ budgetOverride: !!(budgetNeedsAck && budgetAck) })
          },
        }, [
          busy ? h('span', { key: 's', className: 'iwb-spinner' }) : null,
          busy ? '提交中…' : (error ? '关闭并重新操作' : (request.confirmLabel || '确认并生成')),
        ]),
      ]),
    ]),
  ]))
}

export { GenerateConfirmModal }
