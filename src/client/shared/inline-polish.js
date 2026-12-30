// 字段内 AI 润色：就近展示目标/原文/建议，生成期间可取消，只有用户确认才写入。
// 会话记录目标与生成时原文；目标、上下文或原文变化时阻止静默覆盖，晚到响应直接丢弃。
import { isAbortError } from './api.js'
import { h, useEffect, useRef, useState } from './react.js'
import { Icon } from './ui.js'

const INLINE_POLISH_ACTIONS = [
  { key: 'optimize', label: '优化润色', hint: '在保留原意与核心设定的前提下，让当前内容更具体、清晰、有画面感。' },
  { key: 'concrete', label: '更具体', hint: '补足主体、动作、环境、光线或材质等细节，保留原意与核心设定。' },
  { key: 'deai', label: '去 AI 味', hint: '减少空泛套话与过度精修感，改成真实自然、生活化的描述，保留原设定。' },
  { key: 'concise', label: '更简洁', hint: '去掉冗余形容词，保留关键设定。' },
]

const INLINE_POLISH_WRITE_ACTION = {
  key: 'write',
  label: '帮写一版',
  hint: '根据当前上下文补全一版可直接使用的内容，不向用户提问。',
}

function inlinePolishGoal(actionKey, targetLabel) {
  const label = String(targetLabel || '当前字段')
  if (actionKey === 'write') return '根据当前上下文补全一版可直接使用的' + label + '；不要向用户提问，不要改动其他字段。'
  const action = INLINE_POLISH_ACTIONS.find(function (item) { return item.key === actionKey }) || INLINE_POLISH_ACTIONS[0]
  if (action.key === 'optimize') return '只润色当前字段「' + label + '」：' + action.hint
  return '只润色当前字段「' + label + '」：' + action.hint
}

function inlinePolishAction(actionKey) {
  if (actionKey === 'write') return INLINE_POLISH_WRITE_ACTION
  return INLINE_POLISH_ACTIONS.find(function (item) { return item.key === actionKey }) || INLINE_POLISH_ACTIONS[0]
}

function inlinePolishStale(session, currentValue) {
  if (!session) return false
  return String(session.baseValue == null ? '' : session.baseValue) !== String(currentValue == null ? '' : currentValue)
}

function appendInlineSuggestion(base, suggestion) {
  const current = String(base == null ? '' : base)
  const addition = String(suggestion == null ? '' : suggestion).trim()
  if (!addition) return current
  const trimmed = current.replace(/\s+$/, '')
  if (!trimmed) return addition
  return trimmed + (/[。！？，,.;；!?~～]$/.test(trimmed) ? '' : '；') + addition
}

function useInlinePolish() {
  const [session, setSession] = useState(null)
  const sessionRef = useRef(null)
  const seqRef = useRef(0)
  const abortRef = useRef(null)

  function commit(next) {
    sessionRef.current = next
    setSession(next)
  }

  function stopPending() {
    seqRef.current += 1
    if (abortRef.current) {
      try { abortRef.current.abort() } catch (e) { /* ignore */ }
      abortRef.current = null
    }
  }

  useEffect(function () {
    return function () {
      seqRef.current += 1
      if (abortRef.current) {
        try { abortRef.current.abort() } catch (e) { /* ignore */ }
        abortRef.current = null
      }
    }
  }, [])

  function open(info) {
    const source = info && typeof info === 'object' ? info : {}
    stopPending()
    const next = {
      targetKey: String(source.targetKey || ''),
      targetLabel: String(source.targetLabel || '当前字段'),
      contextKey: String(source.contextKey || ''),
      baseValue: source.currentValue == null ? '' : String(source.currentValue),
      status: 'idle',
      actionKey: '',
      actionLabel: '',
      suggestion: '',
      notes: '',
      error: '',
    }
    commit(next)
    return next
  }

  function cancel() {
    stopPending()
    commit(null)
  }

  function generate(options) {
    const req = options && typeof options === 'object' ? options : {}
    const previous = sessionRef.current
    const targetKey = String(req.targetKey || (previous && previous.targetKey) || '')
    const targetLabel = String(req.targetLabel || (previous && previous.targetLabel) || '当前字段')
    const contextKey = String(req.contextKey || (previous && previous.contextKey) || '')
    const currentValue = req.currentValue == null ? '' : String(req.currentValue)
    const action = inlinePolishAction(req.actionKey)
    const actionKey = action.key
    const actionLabel = action.label
    stopPending()
    const seq = seqRef.current
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    abortRef.current = controller
    const running = {
      targetKey: targetKey,
      targetLabel: targetLabel,
      contextKey: contextKey,
      baseValue: currentValue,
      status: 'running',
      actionKey: actionKey,
      actionLabel: actionLabel,
      suggestion: '',
      notes: '',
      error: '',
    }
    commit(running)
    if (typeof req.run !== 'function') {
      abortRef.current = null
      commit(Object.assign({}, running, { status: 'error', error: '当前没有可用的 AI 润色入口' }))
      return Promise.resolve(false)
    }
    let pending
    try {
      pending = Promise.resolve(req.run({
        value: currentValue,
        goal: typeof req.goal === 'string' && req.goal ? req.goal : inlinePolishGoal(actionKey, targetLabel),
        actionKey: actionKey,
        actionLabel: actionLabel,
        signal: controller ? controller.signal : undefined,
      }))
    } catch (e) {
      pending = Promise.reject(e)
    }
    return pending.then(function (result) {
      if (seq !== seqRef.current) return false
      abortRef.current = null
      let suggestion = ''
      let notes = ''
      if (typeof req.extract === 'function') {
        const raw = req.extract(result)
        if (raw && typeof raw === 'object') {
          suggestion = raw.value == null ? '' : String(raw.value)
          notes = raw.notes == null ? '' : String(raw.notes)
        } else if (raw != null) {
          suggestion = String(raw)
        }
      } else if (typeof result === 'string') {
        suggestion = result
      } else if (result && typeof result === 'object') {
        suggestion = result.value == null ? '' : String(result.value)
        notes = result.notes == null ? '' : String(result.notes)
      }
      suggestion = suggestion.trim()
      notes = notes.trim()
      if (!suggestion) {
        commit(Object.assign({}, running, {
          status: 'error',
          error: req.emptyMessage || '模型没有返回可用内容，请重试',
        }))
        return false
      }
      commit(Object.assign({}, running, {
        status: 'ready',
        suggestion: suggestion,
        notes: notes,
        error: '',
      }))
      return true
    }, function (error) {
      if (seq !== seqRef.current) return false
      abortRef.current = null
      if (isAbortError(error)) {
        commit(Object.assign({}, running, { status: 'error', error: '生成已取消，请重试' }))
        return false
      }
      commit(Object.assign({}, running, {
        status: 'error',
        error: 'AI 润色失败：' + String((error && error.message) || error || '未知错误'),
      }))
      return false
    })
  }

  function apply(options) {
    const req = options && typeof options === 'object' ? options : {}
    const current = sessionRef.current
    if (!current || current.status !== 'ready' || !current.suggestion) return false
    const targetKey = req.targetKey == null ? current.targetKey : String(req.targetKey)
    if (targetKey !== current.targetKey) return false
    if (req.contextKey !== undefined && String(req.contextKey) !== current.contextKey) return false
    const currentValue = req.currentValue == null ? '' : String(req.currentValue)
    const stale = inlinePolishStale(current, currentValue)
    if (stale && !req.allowStale) return false
    const mode = req.mode === 'append' ? 'append' : 'replace'
    if (mode === 'append' && req.allowAppend === false) return false
    const next = mode === 'append'
      ? appendInlineSuggestion(currentValue, current.suggestion)
      : current.suggestion
    if (typeof req.onApply === 'function') req.onApply(next)
    stopPending()
    commit(null)
    return true
  }

  return {
    session: session,
    open: open,
    generate: generate,
    apply: apply,
    cancel: cancel,
  }
}

function InlinePolishPanel(props) {
  const session = props.session
  if (!session) return null
  const currentValue = props.currentValue == null ? '' : String(props.currentValue)
  const available = props.available !== false
  const fixed = props.fixed === true
  const allowAppend = props.allowAppend !== false
  const running = session.status === 'running'
  const ready = session.status === 'ready'
  const stale = ready && inlinePolishStale(session, currentValue)
  const empty = currentValue.trim() === ''
  const actions = empty ? [INLINE_POLISH_WRITE_ACTION].concat(INLINE_POLISH_ACTIONS) : INLINE_POLISH_ACTIONS
  const originalText = session.status === 'idle' ? currentValue : String(session.baseValue || '')
  const targetLabel = session.targetLabel || '当前字段'
  const callGenerate = function (actionKey) {
    if (!available || running || typeof props.onGenerate !== 'function') return
    props.onGenerate(actionKey)
  }
  const callApply = function (mode, allowStale) {
    if (!available || fixed || !ready || typeof props.onApply !== 'function') return
    if (stale && !allowStale) return
    props.onApply(mode, { allowStale: !!allowStale })
  }
  const callCancel = function (event) {
    if (event) {
      event.preventDefault()
      event.stopPropagation()
    }
    if (typeof props.onCancel === 'function') props.onCancel()
  }
  const optionsRow = h('div', { key: 'options', className: 'iwb-inline-polish-options', role: 'group', 'aria-label': '润色方式' }, [
    h('span', { key: 'l', className: 'iwb-inline-polish-label' }, session.status === 'idle' ? '选择润色方式' : '换一种方式'),
  ].concat(actions.map(function (action) {
    const active = !!session.actionKey && session.actionKey === action.key && session.status !== 'idle'
    return h('button', {
      key: action.key,
      type: 'button',
      className: 'iwb-btn tiny' + (active ? ' active' : ''),
      disabled: running || !available,
      'aria-pressed': active ? 'true' : 'false',
      title: action.hint,
      onClick: function () { callGenerate(action.key) },
    }, action.label)
  })))
  const nodes = [
    h('div', { key: 'head', className: 'iwb-inline-polish-head' }, [
      h('div', { key: 'title', className: 'iwb-inline-polish-title' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
        h('span', { key: 't' }, 'AI 润色 · ' + targetLabel),
      ]),
      h('button', {
        key: 'close',
        type: 'button',
        className: 'iwb-btn tiny iwb-inline-polish-close',
        title: '关闭 AI 润色（Esc）',
        'aria-label': '关闭 AI 润色',
        onClick: callCancel,
      }, '取消'),
    ]),
    h('div', { key: 'scope', className: 'iwb-foot-hint' }, '仅作用于当前' + (session.targetKey.indexOf('change:') === 0 ? '修改要求' : '字段') + '；不会自动替换、生成或保存。'),
  ]
  if (fixed) {
    nodes.push(h('div', { key: 'fixed', className: 'iwb-inline-polish-error', role: 'status' }, '当前字段已固定：仅展示 AI 建议，不会默认勾选或应用。如需应用，请先在字段卡片上点「固定」取消固定，再重新生成或应用。'))
  }
  if (!available) {
    nodes.push(h('div', { key: 'unavailable', className: 'iwb-inline-polish-error', role: 'status' }, 'DSH 当前没有可用的对话模型，或角色已锁定。'))
  }
  nodes.push(h('div', { key: 'compare', className: 'iwb-inline-polish-compare' }, [
    h('div', { key: 'orig', className: 'iwb-inline-polish-block' }, [
      h('div', { key: 'l', className: 'iwb-inline-polish-label' }, session.status === 'idle' ? '当前原文' : '原文（生成时）'),
      h('div', { key: 'v', className: 'iwb-inline-polish-text' }, originalText || '（空）'),
    ]),
    ready ? h('div', { key: 'sug', className: 'iwb-inline-polish-block is-suggestion' }, [
      h('div', { key: 'l', className: 'iwb-inline-polish-label' }, 'AI 建议'),
      h('div', { key: 'v', className: 'iwb-inline-polish-text', role: 'region', 'aria-label': 'AI 润色建议' }, session.suggestion),
    ]) : null,
  ]))
  nodes.push(optionsRow)
  if (session.status === 'idle') {
    nodes.push(h('div', { key: 'idle-hint', className: 'iwb-foot-hint' }, empty
      ? '当前内容为空；点「帮写一版」或其他方式生成建议，确认后才会写入。'
      : '选择一种方式生成建议；生成后先对比原文与建议，再由你决定替换、插入或取消。'))
  }
  if (running) {
    nodes.push(h('div', { key: 'running', className: 'iwb-inline-polish-status', role: 'status' }, [
      h(Icon, { key: 'i', name: 'refresh', size: 12 }),
      '正在生成「' + (session.actionLabel || '润色') + '」建议… 修改原文不会自动应用旧结果。',
    ]))
  }
  if (session.status === 'error') {
    nodes.push(h('div', { key: 'error', className: 'iwb-inline-polish-error', role: 'alert' }, session.error || 'AI 润色失败，请重试。'))
    nodes.push(h('div', { key: 'error-actions', className: 'iwb-inline-polish-actions' }, [
      session.actionKey ? h('button', {
        key: 'retry', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
        disabled: running || !available,
        onClick: function () { callGenerate(session.actionKey) },
      }, '重试') : null,
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: callCancel }, '取消'),
    ]))
  }
  if (ready) {
    if (session.notes) nodes.push(h('div', { key: 'notes', className: 'iwb-foot-hint' }, '说明：' + session.notes))
    if (stale) {
      nodes.push(h('div', { key: 'stale', className: 'iwb-inline-polish-warn', role: 'alert' }, '原文已修改，这份建议基于生成时的内容。请重新生成，或确认仍要替换当前内容。'))
      nodes.push(h('div', { key: 'stale-actions', className: 'iwb-inline-polish-actions' }, [
        h('span', { key: 'h', className: 'iwb-foot-hint' }, '不会自动覆盖当前原文'),
        h('button', {
          key: 'regen', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
          disabled: running || !available,
          onClick: function () { callGenerate(session.actionKey || 'optimize') },
        }, '重新生成'),
        h('button', {
          key: 'force', type: 'button', className: 'iwb-btn tiny',
          disabled: !available || fixed,
          title: '明确用生成时的 AI 建议替换当前原文',
          onClick: function () { callApply('replace', true) },
        }, '仍要替换当前内容'),
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: callCancel }, '取消'),
      ]))
    } else {
      nodes.push(h('div', { key: 'ready-actions', className: 'iwb-inline-polish-actions' }, [
        h('span', { key: 'h', className: 'iwb-foot-hint' }, '确认后才会写入当前字段'),
        h('button', {
          key: 'replace', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
          disabled: !available || fixed || !session.suggestion,
          onClick: function () { callApply('replace', false) },
        }, '替换原文'),
        allowAppend ? h('button', {
          key: 'append', type: 'button', className: 'iwb-btn tiny',
          disabled: !available || fixed || !session.suggestion,
          title: '保留当前原文，把 AI 建议追加到末尾',
          onClick: function () { callApply('append', false) },
        }, '插入到末尾') : null,
        h('button', {
          key: 'regen', type: 'button', className: 'iwb-btn tiny',
          disabled: running || !available,
          onClick: function () { callGenerate(session.actionKey || 'optimize') },
        }, '重新生成'),
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: callCancel }, '取消'),
      ]))
    }
  }
  return h('section', {
    key: 'inline-polish',
    className: 'iwb-inline-polish',
    role: 'region',
    'aria-label': 'AI 润色：' + targetLabel,
    onKeyDown: function (event) {
      if (event.key === 'Escape') callCancel(event)
    },
  }, nodes)
}

export {
  INLINE_POLISH_ACTIONS,
  inlinePolishGoal,
  inlinePolishAction,
  inlinePolishStale,
  appendInlineSuggestion,
  useInlinePolish,
  InlinePolishPanel,
}
