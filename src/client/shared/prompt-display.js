// 提示词与参考图展示组件。
import { SLOT_DEFS } from './constants.js'
import { h } from './react.js'

function PromptExecutionList(props) {
  const source = Array.isArray(props.prompts) ? props.prompts : []
  const items = source.length ? source : [{
    prompt: props.prompt || '',
    fullPrompt: props.fullPrompt || '',
    apiPrompt: props.apiPrompt || '',
    compacted: props.compacted === true,
  }]
  return h('div', { className: 'iwb-prompt-exec-list' }, items.map(function (p, i) {
    const actual = p.apiPrompt || p.fullPrompt || p.prompt || ''
    const full = p.fullPrompt || actual
    const showFull = !!full && full !== actual
    const title = p.title || (items.length > 1 ? ('提示词 ' + (i + 1)) : '')
    return h('div', { key: i, className: 'iwb-prompt-exec-block' }, [
      (title || p.compacted) ? h('div', { key: 't', className: 'iwb-prompt-exec-title' }, [
        h('span', { key: 'l' }, title || '实际发送给模型的提示词'),
        p.compacted ? h('span', { key: 'c', className: 'iwb-pill' }, '已压缩') : null,
      ]) : null,
      !title && !p.compacted ? h('div', { key: 'l', className: 'iwb-prompt-exec-label' }, '实际发送给模型的提示词') : null,
      h('pre', { key: 'p', className: 'iwb-prompt-pre iwb-prompt-exec-pre' }, actual || '（空）'),
      showFull ? h('details', { key: 'd', className: 'iwb-prompt-exec-details' }, [
        h('summary', { key: 's' }, '完整提示词（压缩前）'),
        h('pre', { key: 'f', className: 'iwb-prompt-pre' }, full),
      ]) : null,
    ])
  }))
}

function PromptWarnings(props) {
  const warnings = Array.isArray(props.warnings) ? props.warnings.filter(function (w) { return w && w.message }) : []
  if (!warnings.length) return null
  const limit = Number.isFinite(Number(props.limit)) && Number(props.limit) > 0 ? Number(props.limit) : warnings.length
  const shown = warnings.slice(0, limit)
  return h('div', { className: 'iwb-prompt-warnings' + (props.className ? ' ' + props.className : ''), role: 'status' }, [
    h('div', { key: 'h', className: 'iwb-prompt-warnings-head' }, [
      h('span', { key: 'i', className: 'iwb-prompt-warnings-icon', 'aria-hidden': 'true' }, '!'),
      h('span', { key: 't' }, '生成前检查：' + warnings.length + ' 项提示'),
    ]),
    h('div', { key: 'list', className: 'iwb-prompt-warnings-list' }, shown.map(function (w, i) {
      return h('div', { key: i, className: 'iwb-prompt-warning' + (w.severity === 'info' ? ' is-info' : '') }, w.message)
    })),
    warnings.length > shown.length
      ? h('div', { key: 'more', className: 'iwb-prompt-warnings-more' }, '还有 ' + (warnings.length - shown.length) + ' 项提示')
      : null,
  ])
}

function PromptRefsList(props) {
  const refs = Array.isArray(props.refs) ? props.refs : []
  if (!refs.length) return null
  return h('div', { className: 'iwb-confirm-refs' }, [
    h('span', { key: 'l', className: 'iwb-confirm-refs-label' }, '参考图'),
    h('div', { key: 'list', className: 'iwb-confirm-refs-list' }, refs.map(function (r, i) {
      const label = (r && (r.label || r.name || r.description)) || ('参考图 ' + (i + 1))
      const roleKey = r && r.role
      const role = roleKey && roleKey !== 'extra' && roleKey !== 'character'
        ? ' · ' + (SLOT_DEFS[roleKey] ? SLOT_DEFS[roleKey].label : roleKey)
        : ''
      return h('span', { key: i, className: 'iwb-confirm-ref-chip', title: (r && r.description) || '' }, label + role)
    })),
  ])
}

export { PromptExecutionList, PromptRefsList, PromptWarnings }
