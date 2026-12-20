// 统一的提示词 AI 助手：主工作台与右侧栏共用同一套状态机与面板。
// 面板支持「优化 / 帮写」与「问答」两种模式，共享上下文摘要、多轮反馈、
// 应用/撤销与错误重试，避免各入口维护不同的 AI 交互。
import { cx } from './api.js'
import {
  AI_ASSIST_GOALS,
  AI_CHAT_QUICK_ACTIONS,
  applyPromptSuggestion,
  compactAiHistory,
  extractPromptCandidates,
} from './ai-assist.js'
import { markdownToPlainText, parseInlineMarkdown, parseMarkdownBlocks } from './markdown.js'
import { h, useEffect, useRef, useState } from './react.js'
import { Icon, useDialogA11y } from './ui.js'

function emptyChat(model) {
  return { messages: [], input: '', busy: false, error: '', model: model || '' }
}

const THREAD_STORAGE_PREFIX = 'dsh-iwb:ai-thread:v1:'

function readThread(storageKey) {
  if (!storageKey || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const value = JSON.parse(raw)
    return value && typeof value === 'object' ? value : null
  } catch (e) { return null }
}

function writeThread(storageKey, payload) {
  if (!storageKey || typeof localStorage === 'undefined') return
  try {
    if (!payload || (!payload.assist && !payload.chat)) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, JSON.stringify(payload))
  } catch (e) { /* 隐私模式或配额忽略 */ }
}

function reviveAssist(raw) {
  if (!raw || typeof raw !== 'object') return null
  const prompt = typeof raw.prompt === 'string' ? raw.prompt : ''
  const messages = compactAiHistory(raw.messages)
  if (!prompt && !messages.length) return null
  return {
    busy: false,
    iteration: Number(raw.iteration) || 0,
    goal: typeof raw.goal === 'string' ? raw.goal : '',
    prompt: prompt,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    messages: messages,
    feedback: typeof raw.feedback === 'string' ? raw.feedback : '',
    error: '',
    model: typeof raw.model === 'string' ? raw.model : '',
  }
}

function reviveChat(raw) {
  if (!raw || typeof raw !== 'object') return null
  const messages = compactAiHistory(raw.messages)
  const input = typeof raw.input === 'string' ? raw.input : ''
  if (!messages.length && !input) return null
  return {
    messages: messages,
    input: input,
    busy: false,
    error: '',
    model: typeof raw.model === 'string' ? raw.model : '',
  }
}

function usePromptAssistant(options) {
  const opts = options || {}
  const available = !!opts.available
  const model = opts.model || ''
  const prompt = typeof opts.prompt === 'string' ? opts.prompt : ''
  const setPrompt = opts.setPrompt
  const resetKey = opts.resetKey === undefined ? '' : String(opts.resetKey)
  const runAssist = opts.runAssist
  const runChat = opts.runChat
  const persistKey = opts.persistKey ? String(opts.persistKey) : ''
  const storageKey = persistKey ? THREAD_STORAGE_PREFIX + persistKey : ''

  const mountedRef = useRef(true)
  const promptRef = useRef(prompt)
  const prevPromptRef = useRef(prompt)
  const assistRequestRef = useRef(0)
  const chatRequestRef = useRef(0)
  const assistBusyRef = useRef(false)
  const chatBusyRef = useRef(false)
  const assistAbortRef = useRef(null)
  const chatAbortRef = useRef(null)
  const firstResetRef = useRef(true)
  const storageKeyRef = useRef(storageKey)
  const skipSaveRef = useRef(false)
  promptRef.current = prompt
  if (storageKeyRef.current !== storageKey) {
    storageKeyRef.current = storageKey
    skipSaveRef.current = true
  }

  const [panel, setPanel] = useState(null)
  const [assist, setAssist] = useState(function () {
    if (!storageKey) return null
    const saved = readThread(storageKey)
    return reviveAssist(saved && saved.assist)
  })
  const [chat, setChat] = useState(function () {
    if (!storageKey) return null
    const saved = readThread(storageKey)
    return reviveChat(saved && saved.chat)
  })
  const [undo, setUndo] = useState(null)

  useEffect(function () {
    mountedRef.current = true
    return function () {
      mountedRef.current = false
      assistRequestRef.current += 1
      chatRequestRef.current += 1
      assistBusyRef.current = false
      chatBusyRef.current = false
      if (assistAbortRef.current) { try { assistAbortRef.current.abort() } catch (e) { /* ignore */ } assistAbortRef.current = null }
      if (chatAbortRef.current) { try { chatAbortRef.current.abort() } catch (e) { /* ignore */ } chatAbortRef.current = null }
    }
  }, [])

  useEffect(function () {
    if (firstResetRef.current) {
      firstResetRef.current = false
      return
    }
    assistRequestRef.current += 1
    chatRequestRef.current += 1
    assistBusyRef.current = false
    chatBusyRef.current = false
    if (assistAbortRef.current) { try { assistAbortRef.current.abort() } catch (e) { /* ignore */ } assistAbortRef.current = null }
    if (chatAbortRef.current) { try { chatAbortRef.current.abort() } catch (e) { /* ignore */ } chatAbortRef.current = null }
    setPanel(null)
    setUndo(null)
    if (storageKey) {
      const saved = readThread(storageKey)
      setAssist(reviveAssist(saved && saved.assist))
      setChat(reviveChat(saved && saved.chat))
    } else {
      setAssist(null)
      setChat(null)
    }
  }, [resetKey, storageKey])

  useEffect(function () {
    if (!storageKey) return
    if (skipSaveRef.current) {
      skipSaveRef.current = false
      return
    }
    writeThread(storageKey, {
      assist: assist ? Object.assign({}, assist, { busy: false, error: '' }) : null,
      chat: chat ? Object.assign({}, chat, { busy: false, error: '' }) : null,
    })
  }, [storageKey, assist, chat])

  useEffect(function () {
    const changed = prevPromptRef.current !== prompt
    if (!changed) return
    prevPromptRef.current = prompt
    if (undo && undo.applied === prompt) return
    setUndo(null)
    if (!panel && !assistBusyRef.current && !chatBusyRef.current) setAssist(null)
  }, [prompt])

  function setPromptSafe(value) {
    if (typeof setPrompt === 'function') setPrompt(value)
  }

  function startAssist(iteration, goal, messages, pendingFeedback) {
    if (assistBusyRef.current || !available || typeof runAssist !== 'function') return
    if (chatBusyRef.current) {
      chatRequestRef.current += 1
      chatBusyRef.current = false
      if (chatAbortRef.current) { try { chatAbortRef.current.abort() } catch (e) { /* ignore */ } chatAbortRef.current = null }
      setChat(function (prev) {
        if (!prev) return prev
        const msgs = Array.isArray(prev.messages) ? prev.messages.slice() : []
        let input = prev.input || ''
        if (msgs.length && msgs[msgs.length - 1].role === 'user') input = String(msgs.pop().content || input)
        return Object.assign({}, prev, { busy: false, input: input, messages: msgs, error: '' })
      })
    }
    const nextIteration = typeof iteration === 'number' ? iteration : 0
    const nextGoal = typeof goal === 'string' ? goal : ''
    const history = Array.isArray(messages) ? messages : []
    const followUp = history.length > 0
    const token = ++assistRequestRef.current
    assistBusyRef.current = true
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    assistAbortRef.current = controller
    setPanel(function (prev) { return prev || { tab: 'assist' } })
    setAssist(function (prev) {
      const keep = followUp && prev && prev.prompt
      return {
        busy: true,
        iteration: nextIteration,
        goal: nextGoal,
        prompt: keep ? (prev.prompt || '') : '',
        notes: keep ? (prev.notes || '') : '',
        messages: followUp ? history : [],
        feedback: keep
          ? (pendingFeedback !== undefined ? String(pendingFeedback || '') : String((prev && prev.feedback) || ''))
          : '',
        error: '',
        model: (prev && prev.model) || model || '',
      }
    })
    Promise.resolve(runAssist(nextIteration, nextGoal, followUp ? history : undefined, controller ? controller.signal : undefined)).then(function (r) {
      if (!mountedRef.current || token !== assistRequestRef.current) return
      const nextPrompt = (r && r.prompt) || ''
      const nextNotes = (r && r.notes) || ''
      setAssist(function (prev) {
        const baseMessages = followUp && prev && Array.isArray(prev.messages) ? prev.messages : []
        return {
          busy: false,
          iteration: nextIteration,
          goal: nextGoal,
          prompt: nextPrompt,
          notes: nextNotes,
          messages: followUp
            ? baseMessages.concat([{ role: 'assistant', content: nextPrompt }])
            : [{ role: 'assistant', content: nextPrompt }],
          feedback: '',
          error: '',
          model: (r && r.model) || model || '',
        }
      })
    }).catch(function (e) {
      if (!mountedRef.current || token !== assistRequestRef.current) return
      setAssist(function (prev) {
        const msg = String((e && e.message) || e)
        if (followUp && prev && prev.prompt) {
          return Object.assign({}, prev, { busy: false, error: msg, iteration: nextIteration, goal: nextGoal })
        }
        return {
          busy: false,
          iteration: nextIteration,
          goal: nextGoal,
          prompt: '',
          notes: '',
          messages: [],
          feedback: '',
          error: msg,
          model: '',
        }
      })
    }).finally(function () {
      if (token === assistRequestRef.current) {
        assistBusyRef.current = false
        if (assistAbortRef.current === controller) assistAbortRef.current = null
      }
    })
  }

  function openTab(tab) {
    if (!available) return
    const next = tab === 'chat' ? 'chat' : 'assist'
    setPanel({ tab: next })
    if (next === 'chat') {
      setChat(function (prev) { return prev || emptyChat(model) })
      return
    }
    if (!assist && !assistBusyRef.current) startAssist(0, '', undefined)
  }

  function switchTab(tab) {
    if (!available) return
    if (!panel) return openTab(tab)
    const next = tab === 'chat' ? 'chat' : 'assist'
    setPanel({ tab: next })
    if (next === 'chat') setChat(function (prev) { return prev || emptyChat(model) })
    else if (!assist && !assistBusyRef.current && !chatBusyRef.current) startAssist(0, '', undefined)
  }

  function close() {
    assistRequestRef.current += 1
    chatRequestRef.current += 1
    assistBusyRef.current = false
    chatBusyRef.current = false
    if (assistAbortRef.current) { try { assistAbortRef.current.abort() } catch (e) { /* ignore */ } assistAbortRef.current = null }
    if (chatAbortRef.current) { try { chatAbortRef.current.abort() } catch (e) { /* ignore */ } chatAbortRef.current = null }
    setPanel(null)
    setAssist(function (prev) { return prev ? Object.assign({}, prev, { busy: false }) : prev })
    setChat(function (prev) { return prev ? Object.assign({}, prev, { busy: false }) : prev })
  }

  function refineAssist(feedback) {
    if (assistBusyRef.current || !assist || !assist.prompt) return
    const content = String(feedback !== undefined ? feedback : (assist.feedback || '')).trim()
    if (!content) return
    const current = Array.isArray(assist.messages) && assist.messages.length
      ? assist.messages
      : [{ role: 'assistant', content: assist.prompt }]
    const base = current.length && current[current.length - 1].role === 'user' ? current.slice(0, -1) : current
    startAssist((assist.iteration || 0) + 1, '', base.concat([{ role: 'user', content: content }]), content)
  }

  function retryAssist() {
    if (assistBusyRef.current || !assist) return
    const st = assist
    const msgs = Array.isArray(st.messages) ? st.messages : []
    if (st.prompt && msgs.length && msgs[msgs.length - 1].role === 'user') {
      startAssist(st.iteration || 0, st.goal || '', msgs, st.feedback || '')
      return
    }
    startAssist(st.iteration || 0, st.goal || '')
  }

  function updateAssistFeedback(value) {
    setAssist(function (prev) { return prev ? Object.assign({}, prev, { feedback: value, error: '' }) : prev })
  }

  function applyAssist(mode) {
    if (!assist || !assist.prompt) return
    const before = promptRef.current
    const applied = applyPromptSuggestion(before, assist.prompt, mode)
    setUndo({ before: before, applied: applied, mode: mode === 'append' ? 'append' : 'replace', source: 'assist' })
    setPromptSafe(applied)
    setPanel(null)
  }

  function undoAssist() {
    if (!undo) return
    setPromptSafe(undo.before)
    setUndo(null)
  }

  function clearUndo() {
    if (undo) setUndo(null)
  }

  function setChatInput(value) {
    setChat(function (prev) { return prev ? Object.assign({}, prev, { input: value, error: '' }) : prev })
  }

  function sendChat(presetText) {
    if (!available || !chat || typeof runChat !== 'function') return
    if (chatBusyRef.current) return
    if (assistBusyRef.current) {
      assistRequestRef.current += 1
      assistBusyRef.current = false
      if (assistAbortRef.current) { try { assistAbortRef.current.abort() } catch (e) { /* ignore */ } assistAbortRef.current = null }
      setAssist(function (prev) {
        if (!prev) return prev
        return prev.prompt ? Object.assign({}, prev, { busy: false, error: '' }) : null
      })
    }
    const content = String(presetText !== undefined ? presetText : chat.input || '').trim()
    if (!content) return
    const historyMessages = compactAiHistory(chat.messages)
    const nextMessages = compactAiHistory(historyMessages.concat([{ role: 'user', content: content }]))
    const token = ++chatRequestRef.current
    chatBusyRef.current = true
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    chatAbortRef.current = controller
    setChat({
      messages: nextMessages,
      input: '',
      busy: true,
      error: '',
      model: chat.model || model || '',
    })
    Promise.resolve(runChat(nextMessages, controller ? controller.signal : undefined)).then(function (r) {
      if (!mountedRef.current || token !== chatRequestRef.current) return
      setChat(function (prev) {
        if (!prev) return prev
        return Object.assign({}, prev, {
          busy: false,
          error: '',
          model: (r && r.model) || prev.model || model || '',
          messages: (prev.messages || []).concat([{ role: 'assistant', content: (r && r.reply) || '' }]),
        })
      })
    }).catch(function (e) {
      if (!mountedRef.current || token !== chatRequestRef.current) return
      setChat(function (prev) {
        return prev ? Object.assign({}, prev, {
          busy: false,
          error: String((e && e.message) || e),
          input: content,
          messages: historyMessages,
        }) : prev
      })
    }).finally(function () {
      if (token === chatRequestRef.current) {
        chatBusyRef.current = false
        if (chatAbortRef.current === controller) chatAbortRef.current = null
      }
    })
  }

  function applyChatText(content, mode) {
    const text = String(content || '').trim()
    if (!text) return
    const before = promptRef.current
    const applied = applyPromptSuggestion(before, text, mode)
    setUndo({ before: before, applied: applied, mode: mode === 'append' ? 'append' : 'replace', source: 'chat' })
    setPromptSafe(applied)
    setPanel(null)
  }

  return {
    available,
    model,
    panel,
    assist,
    chat,
    undo,
    assistBusy: !!(assist && assist.busy),
    chatBusy: !!(chat && chat.busy),
    busy: !!(assist && assist.busy) || !!(chat && chat.busy),
    open: openTab,
    openChat: function () { openTab('chat') },
    switchTab,
    close,
    startAssist,
    refineAssist,
    retryAssist,
    updateAssistFeedback,
    applyAssist,
    undoAssist,
    clearUndo,
    setChatInput,
    sendChat,
    applyChatText,
  }
}

function renderInlineTokens(tokens, keyPrefix) {
  return (Array.isArray(tokens) ? tokens : []).map(function (token, index) {
    const key = keyPrefix + ':' + index
    if (token.type === 'strong') return h('strong', { key: key, className: 'iwb-md-strong' }, token.text)
    if (token.type === 'em') return h('em', { key: key, className: 'iwb-md-em' }, token.text)
    if (token.type === 'code') return h('code', { key: key, className: 'iwb-md-inline-code' }, token.text)
    return token.text
  })
}

function MarkdownContent(props) {
  const blocks = parseMarkdownBlocks(props && props.text)
  return h('div', { className: 'iwb-md' }, blocks.map(function (block, index) {
    const key = 'md-' + index
    if (block.type === 'heading') {
      return h('div', { key: key, className: 'iwb-md-heading iwb-md-h' + Math.min(4, block.level || 1) }, renderInlineTokens(parseInlineMarkdown(block.text), key))
    }
    if (block.type === 'code') {
      return h('pre', { key: key, className: 'iwb-md-code' }, h('code', { key: 'code' }, block.text))
    }
    if (block.type === 'hr') return h('div', { key: key, className: 'iwb-md-hr', role: 'separator' })
    if (block.type === 'quote') {
      return h('blockquote', { key: key, className: 'iwb-md-quote' }, renderInlineTokens(parseInlineMarkdown(block.text), key))
    }
    if (block.type === 'list') {
      return h(block.ordered ? 'ol' : 'ul', { key: key, className: 'iwb-md-list' }, (block.items || []).map(function (item, itemIndex) {
        return h('li', { key: key + ':li:' + itemIndex }, renderInlineTokens(parseInlineMarkdown(item), key + ':li:' + itemIndex))
      }))
    }
    if (block.type === 'table') {
      return h('div', { key: key, className: 'iwb-md-table-wrap' }, h('table', { key: 'table', className: 'iwb-md-table' }, [
        h('thead', { key: 'head' }, h('tr', null, (block.header || []).map(function (cell, cellIndex) {
          return h('th', { key: 'h:' + cellIndex }, renderInlineTokens(parseInlineMarkdown(cell), key + ':h:' + cellIndex))
        }))),
        h('tbody', { key: 'body' }, (block.rows || []).map(function (row, rowIndex) {
          return h('tr', { key: 'r:' + rowIndex }, (row || []).map(function (cell, cellIndex) {
            return h('td', { key: 'c:' + cellIndex }, renderInlineTokens(parseInlineMarkdown(cell), key + ':r' + rowIndex + ':c' + cellIndex))
          }))
        })),
      ]))
    }
    return h('p', { key: key, className: 'iwb-md-p' }, renderInlineTokens(parseInlineMarkdown(block.text), key))
  }))
}

function renderContextRow(items) {
  if (!Array.isArray(items) || !items.length) return null
  return h('div', { key: 'context', className: 'iwb-ai-context' }, [
    h('span', { key: 'l', className: 'iwb-ai-context-label' }, '读取上下文：'),
    h('span', { key: 'items', className: 'iwb-ai-context-items' }, items.map(function (item) {
      return h('span', { key: item, className: 'iwb-ai-context-chip' }, item)
    })),
  ])
}

function renderTabs(ai) {
  const tab = ai.panel && ai.panel.tab === 'chat' ? 'chat' : 'assist'
  return h('div', { key: 'tabs', className: 'iwb-ai-tabs', role: 'tablist', 'aria-label': 'AI 助手模式' }, [
    h('button', {
      key: 'assist', type: 'button', role: 'tab', 'aria-selected': tab === 'assist',
      className: cx('iwb-ai-tab', tab === 'assist' && 'active'),
      onClick: function () { ai.switchTab('assist') },
    }, [h(Icon, { key: 'i', name: 'sparkles', size: 12 }), '优化 / 帮写']),
    h('button', {
      key: 'chat', type: 'button', role: 'tab', 'aria-selected': tab === 'chat',
      className: cx('iwb-ai-tab', tab === 'chat' && 'active'),
      onClick: function () { ai.switchTab('chat') },
    }, [h(Icon, { key: 'i', name: 'chat', size: 12 }), '问答 / 方案']),
  ])
}

function renderAssistBody(ai, props) {
  const assist = ai.assist
  if (!assist) {
    return h('div', { key: 'empty', className: 'iwb-ai-empty' }, [
      h(Icon, { key: 'i', name: 'sparkles', size: 18 }),
      h('div', { key: 'a' }, '让 AI 帮你优化或补写当前提示词'),
      h('div', { key: 'b', className: 'iwb-foot-hint' }, '会结合当前模式、项目设定、画风、画幅与参考图信息；生成后可继续告诉它哪里需要改。'),
      h('button', {
        key: 'go', type: 'button', className: 'iwb-btn tiny primary',
        disabled: !ai.available,
        onClick: function () { ai.startAssist(0, '', undefined) },
      }, '开始优化'),
    ])
  }
  if (assist.busy) {
    return h('div', { key: 'loading', className: 'iwb-assist-loading' }, [
      h('span', { key: 's', className: 'iwb-spinner' }),
      '正在结合模式、参考素材与你的反馈调整…',
    ])
  }
  if (assist.error && !assist.prompt) {
    return h('div', { key: 'body', className: 'iwb-assist-body' }, [
      h('div', { key: 'err', className: 'iwb-assist-error' }, assist.error),
      h('div', { key: 'actions', className: 'iwb-assist-actions' }, [
        h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: ai.retryAssist }, '重试'),
        h('button', { key: 'back', type: 'button', className: 'iwb-btn tiny', onClick: ai.close }, '返回编辑'),
      ]),
    ])
  }
  const assistBusy = !!(assist && assist.busy)
  const userMessages = Array.isArray(assist.messages)
    ? assist.messages.filter(function (m) { return m && m.role === 'user' && m.content }).slice(-4)
    : []
  return h('div', { key: 'body', className: 'iwb-assist-body' }, [
    assist.error ? h('div', { key: 'err', className: 'iwb-assist-error iwb-assist-error-inline' }, [
      h('span', { key: 't' }, assist.error),
      h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny', onClick: ai.retryAssist }, '重试'),
    ]) : null,
    h('div', { key: 'text', className: 'iwb-assist-prompt' }, assist.prompt),
    assist.notes ? h('div', { key: 'notes', className: 'iwb-assist-notes' }, assist.notes) : null,
    userMessages.length ? h('div', { key: 'log', className: 'iwb-assist-feedback-log' }, userMessages.map(function (m, i) {
      return h('div', { key: i, className: 'iwb-assist-feedback-item' }, '你：' + m.content)
    })) : null,
    h('div', { key: 'goals', className: 'iwb-assist-goals' }, AI_ASSIST_GOALS.map(function (g) {
      return h('button', {
        key: g[0], type: 'button', className: 'iwb-chip iwb-assist-goal',
        disabled: assistBusy,
        title: '基于当前建议按这个方向继续调整',
        onClick: function () { ai.refineAssist(g[1]) },
      }, g[0])
    })),
    h('div', { key: 'compose', className: 'iwb-chat-compose iwb-assist-compose' }, [
      h('textarea', {
        key: 'ta', className: 'iwb-textarea iwb-chat-input iwb-assist-feedback-input', rows: 2,
        value: assist.feedback || '',
        placeholder: '哪里不满意？直接告诉 AI 怎么改…（Enter 发送，Shift+Enter 换行）',
        'aria-label': 'AI 调整意见',
        disabled: assistBusy,
        onChange: function (e) { ai.updateAssistFeedback(e.target.value) },
        onKeyDown: function (e) {
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault()
            ai.refineAssist()
          }
        },
      }),
      h('button', {
        key: 'send', type: 'button', className: 'iwb-btn primary small iwb-chat-send',
        disabled: assistBusy || !String(assist.feedback || '').trim(),
        onClick: function () { ai.refineAssist() },
      }, '继续优化'),
    ]),
    h('div', { key: 'actions', className: 'iwb-assist-actions' }, [
      h('button', { key: 'replace', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { ai.applyAssist('replace') } }, '替换提示词'),
      h('button', { key: 'append', type: 'button', className: 'iwb-btn tiny', onClick: function () { ai.applyAssist('append') } }, '追加到末尾'),
      h('button', { key: 'again', type: 'button', className: 'iwb-btn tiny', onClick: function () { ai.refineAssist('请在保留核心设定的前提下换一个不同的补足角度，避免与上一版雷同') } }, '换一版'),
      h('button', { key: 'regen', type: 'button', className: 'iwb-btn tiny', title: '忽略当前建议与历史，按当前上下文重新生成一版', onClick: function () { ai.startAssist(0, '', undefined) } }, '重新生成'),
      props.onFillChat ? h('button', { key: 'fill', type: 'button', className: 'iwb-btn tiny', onClick: props.onFillChat, title: '把当前提示词与参考图带入 DSH 对话' }, '带入对话') : null,
    ]),
  ])
}

function renderChatApply(ai, apply, setApply, applyRef) {
  if (!apply) return null
  const fallback = !!apply.fallback
  const candidates = Array.isArray(apply.candidates) ? apply.candidates : []
  return h('div', { key: 'apply', className: cx('iwb-chat-apply', fallback && 'is-fallback'), ref: applyRef }, [
    h('div', { key: 'head', className: 'iwb-chat-apply-head' }, [
      h('span', { key: 't', className: 'iwb-chat-apply-title' }, fallback ? '未识别到明确的提示词段落' : '已提取提示词，确认后应用'),
      !fallback && candidates.length > 1 ? h('span', { key: 'c', className: 'iwb-chat-apply-count' }, candidates.length + ' 个候选') : null,
    ]),
    fallback ? h('div', { key: 'hint', className: 'iwb-chat-apply-hint' }, '已把整条回复转为纯文本预览；建议让 AI 单独给一版可直接使用的提示词，再填入。') : null,
    !fallback && candidates.length > 1 ? h('div', { key: 'choices', className: 'iwb-chat-apply-choices' }, candidates.map(function (text, idx) {
      return h('button', {
        key: idx, type: 'button',
        className: cx('iwb-chip iwb-chat-apply-choice', apply.candidateIndex === idx && 'active'),
        title: text.slice(0, 120),
        onClick: function () {
          setApply(Object.assign({}, apply, { candidateIndex: idx, text: text }))
        },
      }, '候选 ' + (idx + 1))
    })) : null,
    h('textarea', {
      key: 'ta', className: 'iwb-textarea iwb-chat-apply-text', rows: 4,
      value: apply.text || '',
      placeholder: '确认或微调要填入的提示词…',
      'aria-label': '确认填入的提示词',
      onChange: function (e) { setApply(Object.assign({}, apply, { text: e.target.value })) },
    }),
    h('div', { key: 'meta', className: 'iwb-chat-apply-meta' }, [
      h('span', { key: 'n' }, String(apply.text || '').trim().length + ' 字'),
      fallback ? h('span', { key: 'tip' }, '不会把 Markdown 标记带入提示词') : h('span', { key: 'tip' }, '只保留纯文本，可继续删改'),
    ]),
    h('div', { key: 'actions', className: 'iwb-chat-apply-actions' }, fallback ? [
      h('button', {
        key: 'ask', type: 'button', className: 'iwb-btn tiny primary',
        disabled: ai.chat && ai.chat.busy,
        onClick: function () {
          setApply(null)
          ai.sendChat('请根据上面的分析，给出一版可直接复制到提示词框的完整提示词。只输出提示词本身，不要分析。')
        },
      }, '让 AI 给一版提示词'),
      h('button', {
        key: 'replace', type: 'button', className: 'iwb-btn tiny',
        onClick: function () { ai.applyChatText(apply.text, 'replace'); setApply(null) },
      }, '仍替换为纯文本'),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: function () { setApply(null) } }, '取消'),
    ] : [
      h('button', {
        key: 'replace', type: 'button', className: 'iwb-btn tiny primary',
        disabled: !String(apply.text || '').trim(),
        onClick: function () { ai.applyChatText(apply.text, 'replace'); setApply(null) },
      }, '替换提示词'),
      h('button', {
        key: 'append', type: 'button', className: 'iwb-btn tiny',
        disabled: !String(apply.text || '').trim(),
        onClick: function () { ai.applyChatText(apply.text, 'append'); setApply(null) },
      }, '追加到末尾'),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: function () { setApply(null) } }, '取消'),
    ]),
  ])
}

function renderChatBody(ai, props, apply, setApply, scrollRef, applyRef) {
  const chat = ai.chat || emptyChat(ai.model)
  const messages = Array.isArray(chat.messages) ? chat.messages : []
  function startApply(index, content) {
    const candidates = extractPromptCandidates(content)
    setApply({
      index: index,
      candidates: candidates,
      candidateIndex: 0,
      text: candidates[0] || markdownToPlainText(content),
      fallback: !candidates.length,
    })
  }
  function sendChat(text) {
    setApply(null)
    ai.sendChat(text)
  }
  return h('div', { key: 'chat', className: 'iwb-ai-chat-body' }, [
    props.chatIntro !== false ? h('div', { key: 'chips', className: 'iwb-chat-chips' }, AI_CHAT_QUICK_ACTIONS.map(function (x) {
      return h('button', {
        key: x[0], type: 'button', className: 'iwb-chip iwb-chat-chip',
        disabled: chat.busy,
        onClick: function () { sendChat(x[1]) },
      }, x[0])
    })) : null,
    h('div', { key: 'messages', className: 'iwb-chat-messages', ref: scrollRef },
      messages.length
        ? messages.map(function (msg, i) {
          const isUser = msg.role === 'user'
          return h('div', { key: i, className: cx('iwb-chat-msg', isUser ? 'user' : 'assistant') }, [
            h('div', { key: 'role', className: 'iwb-chat-role' }, isUser ? '你' : '创作助手'),
            h('div', { key: 'content', className: 'iwb-chat-content' }, isUser ? msg.content : h(MarkdownContent, { text: msg.content })),
            !isUser ? h('div', { key: 'acts', className: 'iwb-chat-msg-actions' }, [
              h('button', {
                key: 'use', type: 'button', className: 'iwb-btn tiny',
                title: '从这条回复提取提示词，确认后再替换或追加（可撤销）',
                onClick: function () { startApply(i, msg.content) },
              }, '填入提示词'),
            ]) : null,
            apply && apply.index === i ? renderChatApply(ai, apply, setApply, applyRef) : null,
          ])
        })
        : h('div', { key: 'empty', className: 'iwb-chat-empty' }, [
          h(Icon, { key: 'i', name: 'sparkles', size: 18 }),
          h('div', { key: 'a' }, '让 DSH 对话模型一起想'),
          h('div', { key: 'b' }, '会结合当前模式、提示词、画风与参考图回答，可问灵感、方案对比、风格推荐或提示词诊断。'),
        ])),
    chat.busy ? h('div', { key: 'thinking', className: 'iwb-chat-thinking' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在思考…']) : null,
    chat.error ? h('div', { key: 'err', className: 'iwb-assist-error iwb-chat-error' }, [
      h('span', { key: 't' }, chat.error),
      h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny', onClick: function () { sendChat() } }, '重试'),
    ]) : null,
    h('div', { key: 'compose', className: 'iwb-chat-compose' }, [
      h('textarea', {
        key: 'ta', className: 'iwb-textarea iwb-chat-input', rows: 2,
        value: chat.input || '',
        placeholder: '问灵感、比方案、推荐画风、检查提示词…（Enter 发送，Shift+Enter 换行）',
        'aria-label': 'AI 助手输入',
        disabled: chat.busy,
        onChange: function (e) { ai.setChatInput(e.target.value) },
        onKeyDown: function (e) {
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
            e.preventDefault()
            sendChat()
          }
        },
      }),
      h('button', {
        key: 'send', type: 'button', className: 'iwb-btn primary small iwb-chat-send',
        disabled: chat.busy || !String(chat.input || '').trim(),
        onClick: function () { sendChat() },
      }, chat.busy ? '思考中…' : '发送'),
    ]),
  ])
}

function PromptAssistantPanel(props) {
  const ai = props.ai
  const [chatApply, setChatApply] = useState(null)
  const chatScrollRef = useRef(null)
  const applyRef = useRef(null)
  const panelOpen = !!(ai && ai.panel)
  const tab = panelOpen && ai.panel.tab === 'chat' ? 'chat' : 'assist'
  const chat = ai && ai.chat ? ai.chat : null
  const chatLen = chat && Array.isArray(chat.messages) ? chat.messages.length : 0
  const chatBusy = !!(chat && chat.busy)
  useEffect(function () {
    if (!panelOpen || tab !== 'chat') return
    const el = chatScrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [panelOpen, tab, chatLen, chatBusy])
  useEffect(function () {
    if (!panelOpen) { setChatApply(null); return }
    if (!chatApply || !applyRef.current) return
    try { applyRef.current.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
  }, [panelOpen, chatApply && chatApply.index])
  useEffect(function () {
    setChatApply(null)
  }, [tab])
  if (!ai || !ai.panel) return null
  const state = tab === 'chat' ? ai.chat : ai.assist
  const busy = !!(state && state.busy)
  const model = (state && state.model) || ai.model || ''
  return h('div', {
    key: 'ai-panel',
    className: cx('iwb-assist-panel iwb-ai-panel', props.compact && 'iwb-ai-panel-compact', tab === 'chat' && 'iwb-chat-panel'),
  }, [
    h('div', { key: 'head', className: 'iwb-assist-head' }, [
      h('span', { key: 't', className: 'iwb-assist-title' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
        'AI 助手',
      ]),
      busy
        ? h('span', { key: 'm', className: 'iwb-assist-model' }, '思考中…')
        : (model ? h('span', { key: 'm', className: 'iwb-assist-model', title: model }, model) : null),
      props.onOpenPreferences ? h('button', {
        key: 'pref', type: 'button', className: 'iwb-link-btn iwb-ai-pref',
        title: '编辑全局创作偏好（默认画风、避免元素、光线、色彩、负面反馈）',
        disabled: busy,
        onClick: props.onOpenPreferences,
      }, '偏好') : null,
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn tiny iwb-assist-close',
        'aria-label': '关闭 AI 助手', title: '关闭 AI 助手',
        onClick: ai.close,
      }, h(Icon, { name: 'x', size: 12 })),
    ]),
    renderTabs(ai),
    renderContextRow(props.contextItems),
    h('div', { key: 'content', className: 'iwb-ai-panel-body' },
      tab === 'chat' ? renderChatBody(ai, props, chatApply, setChatApply, chatScrollRef, applyRef) : renderAssistBody(ai, props)),
    h('div', { key: 'hint', className: 'iwb-ai-panel-hint' }, '只生成文本建议，不会调用生图模型计费；应用后可一键撤销。'),
  ])
}

function PromptAssistantDialog(props) {
  const ai = props.ai
  const dialogRef = useRef(null)
  useDialogA11y(true, function () { if (ai) ai.close() }, dialogRef)
  function close() { if (ai) ai.close() }
  return h('div', {
    className: 'iwb-modal-overlay iwb-ai-dialog-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) close() },
  }, h('div', {
    className: 'iwb-modal iwb-ai-dialog',
    ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': 'AI 助手',
  }, h(PromptAssistantPanel, Object.assign({}, props, { dialog: true }))))
}

function AiUndoBar(props) {
  const ai = props.ai
  if (!ai || !ai.undo) return null
  const isChat = ai.undo.source === 'chat'
  const verb = ai.undo.mode === 'append' ? '追加' : (isChat ? '填入' : '应用')
  return h('div', { className: 'iwb-ai-undo' }, [
    h('span', { key: 't' }, '已' + verb + (isChat ? ' AI 提示词' : ' AI 建议')),
    h('button', { key: 'u', type: 'button', className: 'iwb-btn tiny', onClick: ai.undoAssist }, '撤销'),
  ])
}

export { usePromptAssistant, PromptAssistantPanel, PromptAssistantDialog, MarkdownContent, AiUndoBar, AI_ASSIST_GOALS, AI_CHAT_QUICK_ACTIONS }
