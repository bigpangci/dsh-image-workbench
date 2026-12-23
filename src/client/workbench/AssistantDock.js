// 工作台底部助手操作条：上下文推荐的快捷动作、单字段回填与按需展开的本地会话。
import { cx, isAbortError } from '../shared/api.js'
import { AI_CHAT_QUICK_ACTIONS, applyPromptSuggestion, extractPromptCandidates, promptContextItems, promptSuggestionDiff } from '../shared/ai-assist.js'
import {
  DOCK_TARGETS,
  MAX_DOCK_ENTRIES,
  chatMessagesFromEntries,
  dockTargetOf,
  isSuggestionStale,
  readDockThread,
  recommendDockActions,
  writeDockThread,
} from '../shared/assistant-dock.js'
import { markdownToPlainText } from '../shared/markdown.js'
import { MarkdownContent } from '../shared/prompt-assistant.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon } from '../shared/ui.js'

function isAbortedError(e, controller) {
  return !!(controller && controller.signal && controller.signal.aborted) || isAbortError(e) || !!(e && e.status === 499)
}

function AssistantDock(props) {
  const available = props.available !== false
  const model = props.model || ''
  const target = dockTargetOf(props.target).id
  const targetDef = dockTargetOf(target)
  const values = props.values && typeof props.values === 'object' ? props.values : {}
  const currentValue = String(values[target] || '')
  const context = props.context && typeof props.context === 'object' ? props.context : {}
  const sessionSeed = props.sessionId || ''
  const openNonce = Number(props.openNonce) || 0
  const onTargetChange = props.onTargetChange
  const onApply = props.onApply
  const onRewrite = props.onRewrite
  const onChat = props.onChat
  const onHandoff = props.onHandoff
  const onOpenPreferences = props.onOpenPreferences

  const [entries, setEntries] = useState(function () { return readDockThread(sessionSeed) })
  const [expanded, setExpanded] = useState(false)
  const [input, setInput] = useState('')
  const [busyKind, setBusyKind] = useState('')
  const [busyEntryId, setBusyEntryId] = useState('')
  const [error, setError] = useState('')
  const [failedChat, setFailedChat] = useState('')
  const [undo, setUndo] = useState(null)
  const [diffMode, setDiffMode] = useState('replace')

  const mountedRef = useRef(true)
  const storageKeyRef = useRef(sessionSeed)
  const skipSaveRef = useRef(false)
  const seqRef = useRef(0)
  const reqTokenRef = useRef(0)
  const abortRef = useRef(null)
  const busyKindRef = useRef('')
  const valuesRef = useRef(values)
  valuesRef.current = values
  const targetRef = useRef(target)
  targetRef.current = target
  const inputRef = useRef(null)
  const bodyRef = useRef(null)
  const prevOpenNonceRef = useRef(openNonce)

  function nextId(prefix) {
    seqRef.current += 1
    return prefix + '-' + Date.now().toString(36) + '-' + seqRef.current
  }

  function markBusy(kind, entryId) {
    busyKindRef.current = kind || ''
    setBusyKind(kind || '')
    setBusyEntryId(entryId || '')
  }

  function abortInFlight() {
    if (abortRef.current) {
      try { abortRef.current.abort() } catch (e) { /* ignore */ }
      abortRef.current = null
    }
  }

  function requestStop() {
    abortInFlight()
  }

  function updateEntry(id, patch) {
    setEntries(function (prev) {
      return prev.map(function (item) {
        if (!item || item.id !== id) return item
        return Object.assign({}, item, typeof patch === 'function' ? patch(item) : patch)
      })
    })
  }

  function appendEntry(entry) {
    setEntries(function (prev) { return prev.concat([entry]).slice(-MAX_DOCK_ENTRIES) })
  }

  function removeEntry(id) {
    setEntries(function (prev) { return prev.filter(function (item) { return !item || item.id !== id }) })
  }

  function clearThread() {
    if (busyKindRef.current) return
    setEntries([])
    setUndo(null)
    setError('')
    setFailedChat('')
    setInput('')
  }

  useEffect(function () {
    mountedRef.current = true
    return function () {
      mountedRef.current = false
      reqTokenRef.current += 1
      abortInFlight()
      busyKindRef.current = ''
    }
  }, [])

  useEffect(function () {
    if (storageKeyRef.current === sessionSeed) return
    storageKeyRef.current = sessionSeed
    skipSaveRef.current = true
    reqTokenRef.current += 1
    abortInFlight()
    busyKindRef.current = ''
    setEntries(readDockThread(sessionSeed))
    setExpanded(false)
    setInput('')
    setBusyKind('')
    setBusyEntryId('')
    setError('')
    setFailedChat('')
    setUndo(null)
  }, [sessionSeed])

  useEffect(function () {
    if (storageKeyRef.current !== sessionSeed) return
    if (skipSaveRef.current) {
      skipSaveRef.current = false
      return
    }
    writeDockThread(sessionSeed, entries)
  }, [sessionSeed, entries])

  useEffect(function () {
    if (!openNonce || prevOpenNonceRef.current === openNonce) return undefined
    prevOpenNonceRef.current = openNonce
    setExpanded(true)
    setError('')
    const timer = setTimeout(function () {
      const el = inputRef.current
      if (el && typeof el.focus === 'function') {
        try { el.focus() } catch (e) { /* ignore */ }
      }
    }, 0)
    return function () { clearTimeout(timer) }
  }, [openNonce])

  useEffect(function () {
    if (!undo) return
    const current = String((values && values[undo.target]) || '')
    if (current !== undo.applied) setUndo(null)
  }, [values.prompt, values.requirement, undo])

  useEffect(function () {
    if (!expanded) return
    const el = bodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [expanded, entries.length, busyKind])

  function startRewrite(options) {
    if (!available || busyKindRef.current) return
    if (typeof onRewrite !== 'function') return
    const opts = options && typeof options === 'object' ? options : {}
    const targetId = dockTargetOf(opts.target || targetRef.current).id
    const targetVal = String((valuesRef.current || {})[targetId] || '')
    const id = opts.id || nextId('s')
    const entry = {
      id: id,
      kind: 'suggestion',
      target: targetId,
      targetLabel: dockTargetOf(targetId).label,
      baseValue: targetVal,
      text: '',
      notes: '',
      goal: String(opts.goal || ''),
      actionLabel: String(opts.actionLabel || 'AI 建议'),
      source: opts.source === 'chat' ? 'chat' : 'action',
      status: 'running',
      error: '',
      applied: '',
      createdAt: Date.now(),
    }
    setExpanded(true)
    setError('')
    setFailedChat('')
    if (opts.id) {
      setEntries(function (prev) {
        let found = false
        const next = prev.map(function (item) {
          if (item && item.id === id) { found = true; return entry }
          return item
        })
        return found ? next : prev.concat([entry]).slice(-MAX_DOCK_ENTRIES)
      })
    } else {
      appendEntry(entry)
    }
    markBusy('rewrite', id)
    const token = ++reqTokenRef.current
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    abortRef.current = controller
    Promise.resolve(onRewrite({
      target: targetId,
      value: targetVal,
      goal: entry.goal,
      iteration: 0,
      signal: controller ? controller.signal : undefined,
    })).then(function (r) {
      if (!mountedRef.current || token !== reqTokenRef.current) return
      const text = String(targetId === 'requirement'
        ? ((r && r.requirement) || '')
        : ((r && r.prompt) || '')).trim()
      if (!text) throw new Error(targetId === 'requirement' ? '模型没有返回可用的自动要求，请重试' : '模型没有返回可用的提示词，请重试')
      updateEntry(id, {
        status: 'ready',
        text: text,
        notes: String((r && r.notes) || ''),
        model: String((r && r.model) || ''),
        error: '',
      })
    }).catch(function (e) {
      if (!mountedRef.current || token !== reqTokenRef.current) return
      const aborted = isAbortedError(e, controller)
      updateEntry(id, { status: 'error', error: aborted ? '已取消生成' : String((e && e.message) || e) })
    }).finally(function () {
      if (token === reqTokenRef.current) {
        markBusy('', '')
        if (abortRef.current === controller) abortRef.current = null
      }
    })
  }

  function runAction(action) {
    if (!action || !available || busyKindRef.current) return
    if (action.kind === 'chat') {
      sendChat(action.chatText || action.label)
      return
    }
    startRewrite({ target: target, goal: action.goal || '', actionLabel: action.label || 'AI 建议', source: 'action' })
  }

  function rerunSuggestion(entry) {
    if (!entry || !entry.goal || busyKindRef.current) return
    startRewrite({
      id: entry.id,
      target: entry.target,
      goal: entry.goal,
      actionLabel: entry.actionLabel || 'AI 建议',
      source: entry.source || 'action',
    })
  }

  function sendChat(textOverride) {
    if (!available || typeof onChat !== 'function' || busyKindRef.current) return
    const content = String(textOverride !== undefined ? textOverride : input || '').trim()
    if (!content) return
    const targetId = targetRef.current
    const userEntry = {
      id: nextId('c'),
      kind: 'chat',
      role: 'user',
      content: content,
      target: targetId,
      targetLabel: dockTargetOf(targetId).label,
      createdAt: Date.now(),
    }
    const nextMessages = chatMessagesFromEntries(entries.concat([userEntry]))
    setExpanded(true)
    setError('')
    setFailedChat('')
    setInput('')
    appendEntry(userEntry)
    markBusy('chat', userEntry.id)
    const token = ++reqTokenRef.current
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    abortRef.current = controller
    const requestValue = String((valuesRef.current || {})[targetId] || '')
    Promise.resolve(onChat({
      target: targetId,
      value: requestValue,
      messages: nextMessages,
      signal: controller ? controller.signal : undefined,
    })).then(function (r) {
      if (!mountedRef.current || token !== reqTokenRef.current) return
      const reply = String((r && r.reply) || '').trim()
      if (!reply) throw new Error('模型没有返回内容，请重试')
      appendEntry({
        id: nextId('c'),
        kind: 'chat',
        role: 'assistant',
        content: reply,
        model: String((r && r.model) || ''),
        createdAt: Date.now(),
      })
    }).catch(function (e) {
      if (!mountedRef.current || token !== reqTokenRef.current) return
      removeEntry(userEntry.id)
      setInput(content)
      setFailedChat(content)
      const aborted = isAbortedError(e, controller)
      setError(aborted ? '已取消生成' : String((e && e.message) || e))
    }).finally(function () {
      if (token === reqTokenRef.current) {
        markBusy('', '')
        if (abortRef.current === controller) abortRef.current = null
      }
    })
  }

  function applyFromChat(entry) {
    if (!entry || entry.kind !== 'chat' || entry.role !== 'assistant') return
    const candidates = extractPromptCandidates(entry.content || '')
    const fallback = !candidates.length
    const text = candidates[0] || markdownToPlainText(entry.content || '').trim()
    if (!text) {
      setExpanded(true)
      setError('这条回复没有可填入的文本内容。')
      return
    }
    const targetId = targetRef.current
    const base = String((valuesRef.current || {})[targetId] || '')
    appendEntry({
      id: nextId('s'),
      kind: 'suggestion',
      target: targetId,
      targetLabel: dockTargetOf(targetId).label,
      baseValue: base,
      text: text,
      notes: fallback ? '未识别到独立提示词，已把整条回复转为纯文本，请检查后再应用。' : '',
      goal: '',
      actionLabel: '来自对话',
      source: 'chat',
      fallback: fallback,
      status: 'ready',
      error: '',
      applied: '',
      createdAt: Date.now(),
    })
    setExpanded(true)
    setError('')
  }

  function applySuggestion(entry, mode) {
    if (!entry || entry.kind !== 'suggestion' || entry.status !== 'ready' || entry.applied) return
    const targetId = dockTargetOf(entry.target).id
    const current = String((valuesRef.current || {})[targetId] || '')
    if (isSuggestionStale(entry, current)) return
    const next = applyPromptSuggestion(current, entry.text, mode)
    if (next === current) return
    if (typeof onApply === 'function') onApply(targetId, next)
    const appliedMode = mode === 'append' ? 'append' : 'replace'
    setUndo({
      entryId: entry.id,
      target: targetId,
      targetLabel: dockTargetOf(targetId).label,
      before: current,
      applied: next,
      mode: appliedMode,
    })
    updateEntry(entry.id, { applied: appliedMode, error: '' })
    setError('')
  }

  function undoApply() {
    if (!undo) return
    if (typeof onApply === 'function') onApply(undo.target, undo.before)
    updateEntry(undo.entryId, { applied: '' })
    setUndo(null)
  }

  function handoff() {
    if (typeof onHandoff !== 'function') return
    onHandoff({ target: target, value: currentValue, input: String(input || '').trim() })
  }

  const contextItems = promptContextItems({
    modeLabel: context.modeLabel || '',
    hasPrompt: !!String(values.prompt || '').trim(),
    projectName: context.projectName || '',
    styleLabel: context.styleLabel || '',
    aspect: context.aspect || '',
    resolution: context.resolution || '',
    refsCount: Number(context.refsCount) || 0,
    hasRecentResult: !!context.hasRecentResult,
    hasPreferences: !!context.hasPreferences,
    extra: context.recentReview ? '最近评图' : (context.recentCompare ? '最近对比' : ''),
  })
  const actions = recommendDockActions({
    target: target,
    value: currentValue,
    context: context,
    available: available,
    busy: !!busyKind,
  })
  const recommendedLabels = {}
  actions.forEach(function (action) { recommendedLabels[action.label] = true })
  const chatQuickActions = AI_CHAT_QUICK_ACTIONS.filter(function (item) { return !recommendedLabels[item[0]] })
  const busy = !!busyKind
  const canSend = available && !!String(input || '').trim() && !busy
  const panelOpen = expanded

  function renderSuggestion(entry) {
    const targetId = dockTargetOf(entry.target).id
    const targetInfo = dockTargetOf(targetId)
    const current = String(values[targetId] || '')
    const stale = entry.status === 'ready' && !entry.applied && isSuggestionStale(entry, current)
    const titleLabel = entry.actionLabel || (entry.source === 'chat' ? '来自对话' : 'AI 建议')
    const running = entry.status === 'running' && busyEntryId === entry.id
    const modeText = entry.applied === 'append' ? '已追加到' : (entry.applied === 'replace' ? '已替换' : '')
    const diffSegments = !entry.applied && !stale && entry.status === 'ready' && String(entry.text || '').trim()
      ? promptSuggestionDiff(current, entry.text, diffMode)
      : []
    return h('article', { key: entry.id, className: cx('iwb-dock-card', entry.status === 'error' && 'is-error', entry.applied && 'is-applied') }, [
      h('div', { key: 'head', className: 'iwb-dock-card-head' }, [
        h('span', { key: 't', className: 'iwb-dock-card-title' }, [
          h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
          titleLabel + ' → ' + targetInfo.label,
        ]),
        entry.applied
          ? h('span', { key: 'applied', className: 'iwb-dock-card-badge ok' }, modeText)
          : (running ? h('span', { key: 'run', className: 'iwb-dock-card-badge' }, '生成中…') : null),
      ]),
      running
        ? h('div', { key: 'loading', className: 'iwb-dock-loading' }, [
          h('span', { key: 's', className: 'iwb-spinner' }),
          h('span', { key: 't' }, '正在结合当前上下文生成…'),
          h('button', { key: 'stop', type: 'button', className: 'iwb-btn tiny', onClick: requestStop }, '取消'),
        ])
        : entry.status === 'error'
          ? h('div', { key: 'err', className: 'iwb-dock-card-error' }, [
            h('span', { key: 'm' }, entry.error || '生成失败'),
            h('div', { key: 'acts', className: 'iwb-dock-card-actions' }, [
              entry.goal ? h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny', disabled: !available || busy, onClick: function () { rerunSuggestion(entry) } }, '重试') : null,
              h('button', { key: 'rm', type: 'button', className: 'iwb-btn tiny', onClick: function () { removeEntry(entry.id) } }, '移除'),
            ]),
          ])
          : h('div', { key: 'body', className: 'iwb-dock-card-body' }, [
            entry.notes ? h('div', { key: 'notes', className: 'iwb-dock-card-notes' }, entry.notes) : null,
            h('textarea', {
              key: 'text', className: 'iwb-textarea iwb-dock-suggestion-text', rows: 3,
              value: entry.text, disabled: !!entry.applied,
              'aria-label': titleLabel + '建议内容',
              onChange: function (e) { updateEntry(entry.id, { text: e.target.value }) },
            }),
            h('div', { key: 'meta', className: 'iwb-dock-card-meta' }, [
              h('span', { key: 'len' }, String(entry.text || '').trim().length + ' 字'),
              h('span', { key: 'tip' }, entry.applied ? ('已写入' + targetInfo.label + '，可在上方撤销') : ('仅写入' + targetInfo.label + '，不会触发生成')),
            ]),
            stale ? h('div', { key: 'stale', className: 'iwb-dock-card-stale' }, [
              h('span', { key: 't' }, '目标内容在生成后已变化，建议重新生成或先撤销修改。'),
              entry.goal ? h('button', { key: 'regen', type: 'button', className: 'iwb-btn tiny', disabled: !available || busy, onClick: function () { rerunSuggestion(entry) } }, '重新生成') : null,
            ]) : null,
            diffSegments.length ? h('div', { key: 'diff', className: 'iwb-dock-diff' }, [
              h('div', { key: 'head', className: 'iwb-dock-diff-head' }, [
                h('span', { key: 't', className: 'iwb-dock-diff-title' }, '修改差异 · 写入' + targetInfo.label),
                h('div', { key: 'mode', className: 'iwb-dock-diff-modes' }, [
                  h('button', {
                    key: 'replace', type: 'button', className: cx('iwb-btn tiny', diffMode === 'replace' && 'primary'),
                    'aria-pressed': diffMode === 'replace',
                    onClick: function () { setDiffMode('replace') },
                  }, '替换效果'),
                  h('button', {
                    key: 'append', type: 'button', className: cx('iwb-btn tiny', diffMode === 'append' && 'primary'),
                    'aria-pressed': diffMode === 'append',
                    onClick: function () { setDiffMode('append') },
                  }, '追加效果'),
                ]),
              ]),
              h('div', { key: 'body', className: 'iwb-dock-diff-body' }, diffSegments.map(function (seg, idx) {
                if (seg.kind === 'add') return h('ins', { key: idx, className: 'iwb-dock-diff-add' }, seg.text)
                if (seg.kind === 'remove') return h('del', { key: idx, className: 'iwb-dock-diff-del' }, seg.text)
                return h('span', { key: idx, className: 'iwb-dock-diff-same' }, seg.text)
              })),
              h('div', { key: 'legend', className: 'iwb-dock-diff-legend' }, [
                h('span', { key: 'add', className: 'iwb-dock-diff-add' }, '新增'),
                h('span', { key: 'del', className: 'iwb-dock-diff-del' }, '删除'),
                h('span', { key: 'tip' }, '确认后再点下方按钮写入，不会自动触发生成'),
              ]),
            ]) : null,
            h('div', { key: 'actions', className: 'iwb-dock-card-actions' }, entry.applied ? [
              h('button', { key: 'rm', type: 'button', className: 'iwb-btn tiny', onClick: function () { removeEntry(entry.id) } }, '移除记录'),
            ] : [
              entry.fallback ? h('button', {
                key: 'ask', type: 'button', className: 'iwb-btn tiny primary',
                disabled: !available || busy,
                onClick: function () {
                  sendChat('请根据上面的分析，给出一版可直接填入「' + targetInfo.label + '」的完整文本。只输出该文本本身，不要分析。')
                },
              }, '让助手给一版' + targetInfo.label) : null,
              h('button', {
                key: 'replace', type: 'button', className: cx('iwb-btn tiny', !entry.fallback && 'primary'),
                disabled: stale || !available || !String(entry.text || '').trim(),
                onClick: function () { applySuggestion(entry, 'replace') },
              }, '替换' + targetInfo.fieldLabel),
              h('button', {
                key: 'append', type: 'button', className: 'iwb-btn tiny',
                disabled: stale || !available || !String(entry.text || '').trim(),
                onClick: function () { applySuggestion(entry, 'append') },
              }, '追加到末尾'),
              h('button', { key: 'rm', type: 'button', className: 'iwb-btn tiny', onClick: function () { removeEntry(entry.id) } }, '移除'),
            ]),
          ]),
    ])
  }

  function renderChat(entry) {
    const isUser = entry.role === 'user'
    return h('div', { key: entry.id, className: cx('iwb-chat-msg', isUser ? 'user' : 'assistant') }, [
      h('div', { key: 'role', className: 'iwb-chat-role' }, isUser ? '你' : '工作台助手'),
      h('div', { key: 'content', className: 'iwb-chat-content' }, isUser ? entry.content : h(MarkdownContent, { text: entry.content })),
      !isUser ? h('div', { key: 'acts', className: 'iwb-dock-chat-acts' }, [
        h('button', {
          key: 'fill', type: 'button', className: 'iwb-btn tiny',
          title: '从这条回复提取提示词建议，确认后再应用到当前目标',
          onClick: function () { applyFromChat(entry) },
        }, '填入' + targetDef.label),
      ]) : null,
    ])
  }

  const undoNode = undo ? h('div', { key: 'undo', className: 'iwb-dock-undo', role: 'status' }, [
    h('span', { key: 't' }, '已' + (undo.mode === 'append' ? '追加' : '替换') + '到' + undo.targetLabel),
    h('button', { key: 'u', type: 'button', className: 'iwb-btn tiny', onClick: undoApply }, '撤销'),
  ]) : null

  const targetSelectNode = h('select', {
    key: 'target', className: 'iwb-input small iwb-dock-target', value: target,
    disabled: !!busy, 'aria-label': '助手作用目标',
    title: '作用目标：' + targetDef.label + ' — ' + targetDef.hint,
    onChange: function (e) { if (typeof onTargetChange === 'function') onTargetChange(e.target.value) },
  }, DOCK_TARGETS.map(function (item) {
    return h('option', { key: item.id, value: item.id, title: item.hint }, item.label)
  }))

  const inputNode = h('textarea', {
    key: 'input', ref: inputRef, className: 'iwb-textarea iwb-dock-input', rows: panelOpen ? 2 : 1,
    value: input,
    placeholder: available ? targetDef.placeholder : 'DSH 当前没有可用的对话模型',
    'aria-label': '工作台助手输入',
    disabled: !available,
    onChange: function (e) { setInput(e.target.value) },
    onKeyDown: function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault()
        if (canSend) sendChat()
      }
    },
  })

  const sendNode = busy
    ? h('button', { key: 'stop', type: 'button', className: 'iwb-btn tiny danger iwb-dock-send', title: '停止当前生成', onClick: requestStop }, '停止')
    : h('button', {
      key: 'send', type: 'button', className: 'iwb-btn tiny primary iwb-dock-send',
      disabled: !canSend, title: '向工作台助手提问（Enter 发送，Shift+Enter 换行）',
      onClick: function () { sendChat() },
    }, [h(Icon, { key: 'i', name: 'send', size: 12 }), '发送'])

  const panelNode = panelOpen ? h('section', {
    key: 'panel', className: 'iwb-dock-panel', 'aria-label': '工作台助手对话',
  }, [
    h('div', { key: 'head', className: 'iwb-dock-panel-head' }, [
      h('div', { key: 'title', className: 'iwb-dock-panel-title' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 13 }),
        h('span', { key: 't' }, '工作台助手'),
        h('span', { key: 'badge', className: 'iwb-dock-target-badge' }, '目标：' + targetDef.label),
        model ? h('span', { key: 'm', className: 'iwb-dock-panel-model', title: model }, model) : null,
      ]),
      h('div', { key: 'acts', className: 'iwb-dock-panel-actions' }, [
        onOpenPreferences ? h('button', { key: 'pref', type: 'button', className: 'iwb-btn tiny', disabled: busy, onClick: onOpenPreferences }, '偏好') : null,
        onHandoff ? h('button', { key: 'handoff', type: 'button', className: 'iwb-btn tiny', title: '把当前内容交给 DSH 对话继续', disabled: busy, onClick: handoff }, '交给 DSH 对话') : null,
        h('button', { key: 'clear', type: 'button', className: 'iwb-btn tiny', title: '清空当前助手线程（不影响表单内容）', disabled: busy || !entries.length, onClick: clearThread }, '清空'),
        h('button', { key: 'fold', type: 'button', className: 'iwb-btn tiny', title: '收起助手对话', onClick: function () { setExpanded(false) } }, [h(Icon, { key: 'i', name: 'x', size: 12 }), '收起']),
      ]),
    ]),
    h('div', { key: 'target-hint', className: 'iwb-dock-target-hint' }, targetDef.hint),
    contextItems.length ? h('div', { key: 'context', className: 'iwb-ai-context iwb-dock-context-row' }, [
      h('span', { key: 'l', className: 'iwb-ai-context-label' }, '读取上下文：'),
      h('span', { key: 'items', className: 'iwb-ai-context-items' }, contextItems.map(function (item) {
        return h('span', { key: item, className: 'iwb-ai-context-chip' }, item)
      })),
    ]) : null,
    h('div', { key: 'body', className: 'iwb-dock-panel-body', ref: bodyRef }, [
      (actions.length || chatQuickActions.length) ? h('div', { key: 'quick', className: 'iwb-dock-quick' }, [
        actions.length ? h('div', { key: 'rewrite', className: 'iwb-dock-quick-row' }, [
          h('span', { key: 'label', className: 'iwb-dock-quick-label' }, '改写'),
          h('div', { key: 'chips', className: 'iwb-dock-chip-row', role: 'group', 'aria-label': 'AI 改写快捷动作' }, actions.map(function (action) {
            return h('button', {
              key: action.id, type: 'button',
              className: cx('iwb-chip iwb-dock-chip', action.primary && 'primary'),
              disabled: !available || busy,
              title: '改写当前' + targetDef.label + '，结果是可应用的建议',
              onClick: function () { runAction(action) },
            }, action.label)
          })),
        ]) : null,
        chatQuickActions.length ? h('div', { key: 'ask', className: 'iwb-dock-quick-row' }, [
          h('span', { key: 'label', className: 'iwb-dock-quick-label' }, '问答'),
          h('div', { key: 'chips', className: 'iwb-dock-chip-row', role: 'group', 'aria-label': '向助手提问' }, chatQuickActions.map(function (item) {
            return h('button', {
              key: item[0], type: 'button', className: 'iwb-chip iwb-dock-chip',
              disabled: !available || busy,
              onClick: function () { sendChat(item[1]) },
            }, item[0])
          })),
        ]) : null,
      ]) : null,
      entries.length
        ? entries.map(function (entry) {
          return entry && entry.kind === 'suggestion' ? renderSuggestion(entry) : (entry && entry.kind === 'chat' ? renderChat(entry) : null)
        })
        : h('div', { key: 'empty', className: 'iwb-dock-empty' }, [
          h(Icon, { key: 'i', name: 'sparkles', size: 18 }),
          h('div', { key: 'a' }, '点上方快捷按钮改写「' + targetDef.label + '」，或直接提问'),
          h('div', { key: 'b' }, '只生成文本建议，不会触发生图；需要生图、评图或批量操作请交给 DSH 对话。'),
        ]),
      busyKind === 'chat' ? h('div', { key: 'thinking', className: 'iwb-chat-thinking' }, [
        h('span', { key: 's', className: 'iwb-spinner' }), '正在思考…',
      ]) : null,
      error ? h('div', { key: 'err', className: 'iwb-dock-error', role: 'alert' }, [
        h('span', { key: 't' }, error),
        failedChat ? h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny', disabled: !available || busy, onClick: function () { sendChat(failedChat) } }, '重试') : null,
      ]) : null,
    ]),
    undoNode,
    h('div', { key: 'composer', className: 'iwb-dock-composer' }, [targetSelectNode, inputNode, sendNode]),
    h('div', { key: 'hint', className: 'iwb-dock-panel-hint' }, '仅文本建议；应用后写入当前表单，不触发生成，也不自动保存。'),
  ]) : null

  const barNode = h('div', { key: 'bar', className: 'iwb-assistant-dock' }, [
    targetSelectNode,
    contextItems.length ? h('span', {
      key: 'ctx', className: 'iwb-dock-context',
      title: '读取上下文：' + contextItems.join('，'),
    }, contextItems.slice(0, 2).join(' · ')) : null,
    h('div', { key: 'actions', className: 'iwb-dock-actions', role: 'group', 'aria-label': 'AI 快捷动作' }, actions.length
      ? actions.map(function (action) {
        return h('button', {
          key: action.id, type: 'button',
          className: cx('iwb-chip iwb-dock-chip', action.primary && 'primary'),
          disabled: !available || busy,
          title: action.kind === 'chat' ? '向工作台助手提问' : '改写当前' + targetDef.label + '，结果是可应用的建议',
          onClick: function () { runAction(action) },
        }, action.label)
      })
      : [h('span', { key: 'none', className: 'iwb-dock-unavailable' }, available ? '当前没有快捷动作' : 'DSH 未配置可用的对话模型')]),
    inputNode,
    sendNode,
    onHandoff ? h('button', {
      key: 'handoff', type: 'button', className: 'iwb-btn tiny iwb-dock-handoff',
      title: '把当前目标和输入内容交给 DSH 对话继续',
      disabled: busy,
      onClick: handoff,
    }, [h(Icon, { key: 'i', name: 'chat', size: 12 }), h('span', { key: 't', className: 'iwb-dock-btn-label' }, '交给对话')]) : null,
    h('button', {
      key: 'toggle', type: 'button', className: 'iwb-btn tiny iwb-dock-toggle',
      'aria-expanded': false,
      title: '展开助手对话与记录',
      onClick: function () { setExpanded(true) },
    }, [
      h(Icon, { key: 'i', name: 'chat', size: 12 }),
      h('span', { key: 't', className: 'iwb-dock-btn-label' }, '展开'),
      entries.length ? h('span', { key: 'c', className: 'iwb-task-count' }, String(entries.length)) : null,
    ]),
    props.onClose ? h('button', {
      key: 'close', type: 'button', className: 'iwb-icon-btn tiny iwb-dock-close',
      title: '关闭工作台助手', 'aria-label': '关闭工作台助手',
      onClick: function () { props.onClose() },
    }, h(Icon, { key: 'i', name: 'x', size: 13 })) : null,
  ])

  return h('div', { className: cx('iwb-assistant-dock-wrap', panelOpen && 'is-expanded') }, [
    h('div', { key: 'inner', className: 'iwb-assistant-dock-inner' }, panelOpen ? [panelNode] : [undoNode, barNode]),
  ])
}

export { AssistantDock }
