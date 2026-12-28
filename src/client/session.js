// DSH 会话上下文同步、对话框填充桥与资源注册。
import { apiPost } from './shared/api.js'
import { API, IMAGE_WORKBENCH_TAB_KIND } from './shared/constants.js'
import { useEffect, useState } from './shared/react.js'

const composerState = { pending: null, busy: false, ctx: null, startFillPoll: null }

function clientService(name) {
  const ctx = composerState.ctx
  if (!ctx) return null
  try {
    if (typeof ctx.get === 'function') return ctx.get(name) || null
    return ctx[name] || null
  } catch (e) { return null }
}

function sessionJobKey(baseKey, sessionId) {
  const sid = String(sessionId || '')
  return sid ? (baseKey + ':' + sid) : baseKey
}

const mainWorkbenchIntent = {
  action: '',
  record: null,
  listeners: new Set(),
  set: function (action, record) {
    this.action = action
    this.record = record
    this.listeners.forEach(function (fn) { try { fn() } catch (e) { /* ignore */ } })
  },
  take: function () {
    if (!this.record) return null
    const intent = { action: this.action, record: this.record }
    this.action = ''
    this.record = null
    return intent
  },
}

const sessionContextStore = {
  contexts: new Map(),
  preferredSessionId: '',
  set: function (sessionId, payload) {
    const key = String(sessionId || '')
    if (!key) return
    if (!this.contexts.has(key) && this.contexts.size >= 40) {
      const oldest = this.contexts.keys().next().value
      if (oldest !== undefined) this.contexts.delete(oldest)
    }
    this.contexts.set(key, payload)
  },
  get: function (sessionId) {
    const key = String(sessionId || '')
    return key ? (this.contexts.get(key) || null) : null
  },
  setPreferred: function (sessionId) {
    this.preferredSessionId = sessionId ? String(sessionId) : ''
  },
}

function resolveActiveSessionId() {
  try {
    const uiWorkspace = clientService('uiWorkspace')
    const selection = uiWorkspace && uiWorkspace.selection
    const snap = selection && typeof selection.getSnapshot === 'function' ? selection.getSnapshot() : null
    if (snap && snap.sessionId) return String(snap.sessionId)
  } catch (e) { /* fall through */ }
  try {
    const uiSession = clientService('uiSession')
    const current = uiSession && uiSession.adapter && uiSession.adapter.current
    const snap = current && typeof current.getSnapshot === 'function' ? current.getSnapshot() : null
    const id = snap && (snap.key || (snap.value && snap.value.sessionId))
    if (id) return String(id)
  } catch (e) { /* fall through */ }
  if (sessionContextStore.preferredSessionId) return sessionContextStore.preferredSessionId
  return ''
}

function currentSessionIdForFill() {
  const resolved = resolveActiveSessionId()
  if (resolved) return resolved
  const sessions = clientService('sessions')
  try {
    const list = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null
    const ids = list && Array.isArray(list.ids) ? list.ids : []
    for (let i = 0; i < ids.length; i++) {
      const row = list.byId && list.byId[ids[i]]
      if (row && row.retainedBy && Number(row.retainedBy.mainView) > 0) return String(ids[i])
    }
  } catch (e) { /* ignore */ }
  return ''
}

function useActiveSessionId() {
  const [sessionId, setSessionId] = useState(function () { return resolveActiveSessionId() })
  useEffect(function () {
    const offs = []
    function refresh() {
      setSessionId(function (prev) {
        const next = resolveActiveSessionId()
        return prev === next ? prev : next
      })
    }
    try {
      const uiWorkspace = clientService('uiWorkspace')
      const selection = uiWorkspace && uiWorkspace.selection
      if (selection && typeof selection.subscribe === 'function') {
        const off = selection.subscribe(refresh)
        if (typeof off === 'function') offs.push(off)
      }
    } catch (e) { /* ignore */ }
    try {
      const uiSession = clientService('uiSession')
      const current = uiSession && uiSession.adapter && uiSession.adapter.current
      if (current && typeof current.subscribe === 'function') {
        const off = current.subscribe(refresh)
        if (typeof off === 'function') offs.push(off)
      }
    } catch (e) { /* ignore */ }
    refresh()
    return function () {
      offs.forEach(function (off) { try { off() } catch (e) { /* ignore */ } })
    }
  }, [])
  return sessionId
}

function SessionWorkbenchBridge(props) {
  const sessionId = props && props.sessionId ? String(props.sessionId) : ''
  useEffect(function () {
    if (!sessionId) return undefined
    sessionContextStore.setPreferred(sessionId)
    const payload = sessionContextStore.get(sessionId)
    if (payload) {
      try {
        const body = Object.assign({ sessionId: sessionId }, payload)
        if (!Object.prototype.hasOwnProperty.call(body, 'baseDraftRevision')) {
          body.baseDraftRevision = Number(payload.draftRevision) || 0
        }
        apiPost('/context', body).catch(function () { /* 上下文重同步失败不阻塞会话 */ })
      } catch (e) { /* ignore */ }
    }
    return function () {
      if (sessionContextStore.preferredSessionId === sessionId) sessionContextStore.preferredSessionId = ''
    }
  }, [sessionId])
  return null
}

async function performFormalFill(pending) {
  const uiWorkspace = clientService('uiWorkspace')
  const sessions = clientService('sessions')
  const conversation = clientService('conversation')
  const text = String((pending && pending.text) || '')
  const specs = pending && Array.isArray(pending.fileSpecs) ? pending.fileSpecs : []
  if (!text && !specs.length) return null
  const sessionId = currentSessionIdForFill()
  if (sessionId && sessions && conversation && typeof sessions.binding === 'function') {
    let input = null
    try {
      const binding = sessions.binding(sessionId)
      if (binding && binding.ctx && conversation.input && typeof conversation.input.for === 'function') {
        input = conversation.input.for(binding.ctx)
      }
    } catch (e) { input = null }
    if (input) {
      const files = []
      for (let i = 0; i < specs.length; i++) {
        try { files.push(await fetchPathAsFile(specs[i])) } catch (e) { /* 单张失败继续 */ }
      }
      if (files.length) {
        if (typeof conversation.createDrafts !== 'function' || typeof input.addAttachments !== 'function') return null
        const drafts = conversation.createDrafts(sessionId, files, true)
        const ids = (Array.isArray(drafts) ? drafts : []).map(function (d) { return d && d.id }).filter(Boolean)
        if (!ids.length || !input.addAttachments(ids)) return null
      }
      if (text) {
        if (typeof input.setDraft !== 'function') return null
        input.setDraft(text)
      }
      if (typeof input.focus === 'function') {
        try { input.focus() } catch (e) { /* ignore */ }
      }
      return { files: files.length, sessionId: sessionId, formal: true }
    }
  }
  // 没有当前会话时，用 DSH 原生 startSession 初始化草稿（仅文字；附件仍走 DOM 回退）
  if (!specs.length && uiWorkspace && typeof uiWorkspace.startSession === 'function') {
    try {
      uiWorkspace.startSession(undefined, { prompt: text, whenDraftExists: 'replace' })
      return { files: 0, sessionId: '', formal: true }
    } catch (e) { /* fallback */ }
  }
  return null
}

function findComposerInput() {
  const ce = document.querySelector('[data-composer-card] [data-composer-input]') || document.querySelector('[data-composer-input]')
  if (ce && (ce.isContentEditable || ce.getAttribute('contenteditable') === 'true')) return { kind: 'lexical', el: ce }
  const ta = document.querySelector('[data-composer-card] textarea') || document.querySelector('[data-slot="conversation.input"] textarea')
  if (ta) return { kind: 'textarea', el: ta }
  return null
}

function composerAttachmentCount() {
  return document.querySelectorAll('[data-slot="conversation.input.attachments"] img').length
}

function composerAttachmentNames() {
  return new Set(Array.from(document.querySelectorAll('[data-slot="conversation.input.attachments"] img')).map(function (i) { return i.alt || '' }))
}

function sleepMs(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms) }) }

async function waitUntil(cond, timeoutMs) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (cond()) return true
    await sleepMs(100)
  }
  return cond()
}

function normComposerText(s) {
  return String(s || '').replace(/\u200b/g, '').replace(/\u00a0/g, ' ').trim()
}

async function setComposerText(text, append) {
  const target = findComposerInput()
  if (!target) throw new Error('没有找到 DSH 对话输入框')
  if (target.kind === 'textarea') {
    const ta = target.el
    const current = ta.value || ''
    const next = append && current.trim() ? current.replace(/\s+$/, '') + '\n' + text : text
    ta.focus()
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
      if (desc && desc.set) desc.set.call(ta, next)
      else ta.value = next
    } catch (e) { ta.value = next }
    ta.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    ta.dispatchEvent(new Event('change', { bubbles: true }))
    return
  }

  // DSH 0.3 桌面版实际使用 Lexical contenteditable（data-composer-input）
  const el = target.el
  const cur = normComposerText(el.innerText)
  const next = append && cur ? cur + '\n' + text : text
  const probe = normComposerText(next).slice(0, 6)
  el.focus()
  await sleepMs(70)
  try { document.execCommand('selectAll') } catch (e) { /* ignore */ }
  await sleepMs(160)
  const dt = new DataTransfer()
  dt.setData('text/plain', next)
  try {
    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
  } catch (e) { /* ignore */ }
  await sleepMs(180)
  if (probe && normComposerText(el.innerText).includes(probe)) return
  try {
    el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertFromPaste', dataTransfer: dt }))
  } catch (e) { /* ignore */ }
  await sleepMs(180)
  if (probe && normComposerText(el.innerText).includes(probe)) return
  try { document.execCommand('insertText', false, next) } catch (e) { /* ignore */ }
  await sleepMs(150)
  if (probe && !normComposerText(el.innerText).includes(probe)) {
    throw new Error('输入框未接受文字，请手动粘贴提示词')
  }
}

function makeFileDataTransfer(files) {
  const dt = new DataTransfer()
  files.forEach(function (f) { dt.items.add(f) })
  return dt
}

async function attachFilesToComposer(files) {
  if (!files || files.length === 0) return 'none'
  const target = findComposerInput()
  if (!target) throw new Error('没有找到 DSH 对话输入框')
  const editor = target.el
  const existing = composerAttachmentNames()
  const fresh = files.filter(function (f) { return !existing.has(f.name) })
  if (!fresh.length) return 'existing'
  const before = composerAttachmentCount()

  // 1) composer 里的隐藏 input[type=file]（DSH 0.3 桌面版本地实测存在）
  const fileInput = document.querySelector('[data-composer-card] input[type="file"]')
  if (fileInput && sameFileInputUsable(fileInput)) {
    try {
      const dt = makeFileDataTransfer(fresh)
      fileInput.files = dt.files
      fileInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      fileInput.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
      if (await waitUntil(function () { return composerAttachmentCount() > before }, 2200)) return 'file'
    } catch (e) { /* try next */ }
  }

  // 2) document 级 drop：DSH 附件栏监听 document drop
  const tryDrop = async function (dropTarget) {
    const dt = makeFileDataTransfer(fresh)
    const opts = { bubbles: true, cancelable: true, dataTransfer: dt }
    dropTarget.dispatchEvent(new DragEvent('dragenter', opts))
    dropTarget.dispatchEvent(new DragEvent('dragover', opts))
    dropTarget.dispatchEvent(new DragEvent('drop', opts))
    return waitUntil(function () { return composerAttachmentCount() > before }, 1800)
  }
  if (await tryDrop(document)) return 'drop'

  // 3) Lexical / textarea paste
  try {
    editor.focus()
    const dt = makeFileDataTransfer(fresh)
    editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
    if (await waitUntil(function () { return composerAttachmentCount() > before }, 1800)) return 'paste'
  } catch (e) { /* try next */ }

  // 4) 在 editor / composer card 上 drop
  const card = editor.closest('[data-composer-card]') || editor
  if (await tryDrop(editor) || await tryDrop(card)) return 'drop'

  throw new Error('图片未能加入对话输入框，请手动把图片拖入输入框')
}

function sameFileInputUsable(input) {
  try { return input && input.tagName === 'INPUT' && input.type === 'file' } catch (e) { return false }
}

async function fetchPathAsFile(spec) {
  const res = await fetch(spec.path, { credentials: 'same-origin', cache: 'no-store' })
  if (!res.ok) throw new Error('读取参考图失败 HTTP ' + res.status)
  const blob = await res.blob()
  const ext = ((blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg')) || 'png'
  const baseName = String(spec.name || 'workbench-ref').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 48) || 'workbench-ref'
  const fileName = /\.(png|jpe?g|webp|gif)$/i.test(baseName) ? baseName : (baseName + '-' + Date.now().toString(36) + '.' + ext)
  return new File([blob], fileName, { type: blob.type || 'image/png' })
}

function globalToast(message, kind) {
  try {
    let el = document.getElementById('iwb-global-toast')
    if (!el) {
      el = document.createElement('div')
      el.id = 'iwb-global-toast'
      document.body.appendChild(el)
    }
    el.className = 'iwb-global-toast' + (kind ? ' ' + kind : '')
    el.setAttribute('role', 'status')
    el.textContent = ''
    const icon = document.createElement('span')
    icon.className = 'iwb-toast-icon'
    icon.setAttribute('aria-hidden', 'true')
    icon.textContent = kind === 'success' ? '✓' : kind === 'error' ? '!' : 'i'
    const text = document.createElement('span')
    text.textContent = String(message || '')
    el.appendChild(icon)
    el.appendChild(text)
    el.style.display = 'flex'
    clearTimeout(el._iwbTimer)
    el._iwbTimer = setTimeout(function () { if (el && el.parentNode) el.style.display = 'none' }, 3200)
  } catch (e) { /* ignore */ }
}

async function performPendingFill(pending) {
  try {
    const formal = await performFormalFill(pending)
    if (formal) return formal
  } catch (e) { /* 原生接口不可用或当前会话未保留：回退 DOM 桥 */ }
  await waitUntil(function () { return !!findComposerInput() }, 4000)
  if (!findComposerInput()) throw new Error('没有找到对话输入框：请先打开或新建一个会话')
  const files = []
  for (let i = 0; i < (pending.fileSpecs || []).length; i++) {
    try { files.push(await fetchPathAsFile(pending.fileSpecs[i])) } catch (e) { /* 单张失败继续 */ }
  }
  if (files.length) await attachFilesToComposer(files)
  if (pending.text) await setComposerText(pending.text, false)
  return { files: files.length, formal: false }
}

function requestFillChat(pending, openConversation) {
  if (!pending || (!pending.text && !(pending.fileSpecs && pending.fileSpecs.length))) return
  composerState.pending = { text: pending.text || '', fileSpecs: pending.fileSpecs || [], at: Date.now() }
  if (typeof openConversation === 'function') openConversation()
  if (typeof composerState.startFillPoll === 'function') composerState.startFillPoll()
}

function syncWorkbenchContext(payload, explicitSessionId) {
  try {
    const sessionId = explicitSessionId !== undefined ? String(explicitSessionId || '') : resolveActiveSessionId()
    const prev = sessionId ? (sessionContextStore.get(sessionId) || {}) : {}
    const merged = sessionId ? Object.assign({}, prev, payload) : payload
    if (sessionId) sessionContextStore.set(sessionId, Object.assign({}, merged, { _localAt: Date.now() }))
    const body = Object.assign({ sessionId: sessionId }, merged)
    delete body._localAt
    if (!Object.prototype.hasOwnProperty.call(body, 'baseDraftRevision')) {
      body.baseDraftRevision = Number(prev.draftRevision) || 0
    }
    apiPost('/context', body).catch(function () { /* 上下文同步失败不影响创作 */ })
  } catch (e) { /* ignore */ }
}

function openRightbarWorkbenchFromMain(onError) {
  const layout = clientService('layout')
  if (layout && typeof layout.selectPanel === 'function') {
    try { layout.selectPanel(null) } catch (e) {
      if (typeof onError === 'function') onError(e)
      return
    }
  }
  let attempts = 0
  function attempt() {
    attempts++
    const service = clientService('sidebarRight')
    try {
      if (service && typeof service.openTab === 'function') {
        service.openTab(IMAGE_WORKBENCH_TAB_KIND)
        return
      }
    } catch (e) {
      if (attempts >= 12) {
        if (typeof onError === 'function') onError(e)
        return
      }
      setTimeout(attempt, 90)
      return
    }
    if (attempts >= 12) {
      if (typeof onError === 'function') onError(new Error('右侧栏服务不可用'))
      return
    }
    setTimeout(attempt, 90)
  }
  setTimeout(attempt, 50)
}

function openMainWorkbenchFromRightbar(onError) {
  const layout = clientService('layout')
  try {
    if (!layout || typeof layout.selectPanel !== 'function') throw new Error('layout 服务不可用')
    layout.selectPanel('image-workbench')
  } catch (e) {
    if (typeof onError === 'function') onError(e)
  }
}

function registerWorkbenchResource(ctx) {
  const resources = clientService('resources')
    || (typeof ctx.get === 'function' ? ctx.get('resources', false) : null)
    || ctx.resources
  if (!resources || typeof resources.register !== 'function') return
  try {
    ctx.effect(function () {
      const dispose = resources.register({
        protocol: 'image-workbench',
        async *open(address, openCtx) {
          const signal = openCtx && openCtx.signal
          try {
            const u = new URL(address)
            const parts = u.pathname.split('/').filter(Boolean)
            if (parts[0] !== 'history' || !parts[1]) throw new Error('不支持的图片资源地址')
            const id = decodeURIComponent(parts[1])
            const index = Math.max(0, Number(parts[2] || 0) | 0)
            const res = await fetch(API + '/file?h=' + encodeURIComponent(id) + '&i=' + index, {
              credentials: 'same-origin', signal: signal,
            })
            if (!res.ok) throw new Error('图片读取失败 HTTP ' + res.status)
            const blob = await res.blob()
            const url = URL.createObjectURL(blob)
            const revoke = function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }
            if (signal) {
              if (signal.aborted) { revoke(); return }
              signal.addEventListener('abort', revoke, { once: true })
            }
            yield { ok: true, value: { historyId: id, index: index, url: url, mediaType: blob.type || 'image/png' } }
          } catch (e) {
            if (signal && signal.aborted) return
            yield { ok: false, error: { code: 'IMAGE_READ_FAILED', message: String((e && e.message) || e) } }
          }
        },
      })
      return function () { try { if (typeof dispose === 'function') dispose() } catch (e) { /* ignore */ } }
    }, 'image-workbench: resource protocol')
  } catch (e) {
    try { console.warn('[dsh-image-workbench] 图片资源协议注册失败：', e) } catch (x) { /* ignore */ }
  }
}

export { composerState, clientService, sessionJobKey, mainWorkbenchIntent, sessionContextStore, resolveActiveSessionId, currentSessionIdForFill, useActiveSessionId, SessionWorkbenchBridge, performFormalFill, findComposerInput, composerAttachmentCount, composerAttachmentNames, sleepMs, waitUntil, normComposerText, setComposerText, makeFileDataTransfer, attachFilesToComposer, sameFileInputUsable, fetchPathAsFile, globalToast, performPendingFill, requestFillChat, syncWorkbenchContext, openRightbarWorkbenchFromMain, openMainWorkbenchFromRightbar, registerWorkbenchResource }
