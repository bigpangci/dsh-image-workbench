// 通用 UI 组件与 hooks。
import { copyText, cx, useBlobUrl } from './api.js'
import { STYLE_GROUP_LABELS, STYLE_PRESETS } from './constants.js'
import { isScrolling, onScrollIdle } from './scroll-activity.js'
import { React, h, useCallback, useEffect, useRef, useState } from './react.js'

function styleOptionNodes(styles, groupLabels) {
  const list = styles || STYLE_PRESETS
  const labels = groupLabels || STYLE_GROUP_LABELS
  const defaults = list.filter(function (s) { return !s.value })
  const grouped = list.filter(function (s) { return !!s.value })
  const map = {}
  grouped.forEach(function (s) {
    const group = s.group || 'utility'
    if (!map[group]) map[group] = []
    map[group].push(s)
  })
  const order = Object.keys(STYLE_GROUP_LABELS).concat(Object.keys(map).filter(function (g) { return !Object.hasOwn(STYLE_GROUP_LABELS, g) }))
  const nodes = defaults.map(function (s) { return h('option', { key: 'default:' + s.value, value: s.value }, s.label) })
  order.forEach(function (g) {
    if (!map[g] || !map[g].length) return
    nodes.push(h('optgroup', { key: g, label: labels[g] || g }, map[g].map(function (s) {
      return h('option', { key: s.value, value: s.value }, s.label)
    })))
  })
  return nodes
}

const ICONS = {
  sparkles: '<path d="M12 3l1.7 5 5 1.7-5 1.7L12 16l-1.7-4.6-5-1.7 5-1.7L12 3z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z"/>',
  edit: '<path d="M4 20h4l11-11-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  shirt: '<path d="M8 4l4 3 4-3 4 3-2.5 3.5L16 9v11H8V9l-1.5 1.5L4 7l4-3z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  pose: '<circle cx="12" cy="5" r="2"/><path d="M12 8v6l-4 5M12 14l4 5M8 11l4 1 4-1"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5M3 17l9 5 9-5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.4-1-2-1-3 0-1.2 1-2 2.4-2H18a3 3 0 0 0 3-3c0-4-4.2-8-9-8z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16" cy="10" r="1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7l2.8-2.8.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/>',
  upload: '<path d="M12 16V4m0 0L7 9m5-5l5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 15l-4.5-4.5L8 19"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
  chevronRight: '<path d="M9 5l7 7-7 7"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.4L4 8m0-4v4h4M4 13a8 8 0 0 0 14.6 4.4L20 16m0 4v-4h-4"/>',
  check: '<path d="M5 12l4.5 4.5L19 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
  star: '<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9L12 3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  download: '<path d="M12 4v12m0 0l-4-4m4 4l4-4"/><path d="M4 20h16"/>',
  tasks: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  expand: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10z"/><path d="M8 9h8M8 13h5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.6 2.6 0 1 1 4.3 1.9c-.8.6-1.7 1.1-1.7 2.2"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/>',
  aperture: '<circle cx="12" cy="12" r="9"/><path d="M12 3l3.4 5.9M20.8 12h-6.8M17.4 19.8l-3.4-5.9M12 21l-3.4-5.8M3.2 12h6.8M6.6 4.2l3.4 5.8"/>',
  listCheck: '<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
  messageCircle: '<path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.5-5.3A8.5 8.5 0 1 1 21 12z"/>',
  analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  template: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M9 9v11"/>',
  wand: '<path d="M15 4l5 5M4 20L16.5 7.5M6 5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  arrowUpRight: '<path d="M7 17L17 7M8 7h9v9"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  floppy: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  play: '<path d="M7 4l12 8-12 8V4z"/>',
  fileExport: '<path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M5 15v4h14v-4"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8m0-4v4h4"/><path d="M12 8v4l3 2"/>',
  adjustments: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h6M14 18h6"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="12" cy="18" r="2"/>',
  layoutGrid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  chevronDown: '<path d="M5 9l7 7 7-7"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.7"/>',
  minus: '<path d="M5 12h14"/>',
  folderOpen: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v1H5.6L3 17V7z"/><path d="M3 17l1.8-5h16L19.5 20H5a2 2 0 0 1-2-3z"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 15l-4.5-4.5L8 19"/>',
}

const Icon = React.memo(function Icon(props) {
  const name = props && props.name ? props.name : 'image'
  const size = props && props.size ? props.size : 16
  const inner = ICONS[name] || ICONS.image
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
    className: props && props.className ? props.className : undefined,
    'aria-hidden': true, style: { flexShrink: 0 },
  }, h('g', { dangerouslySetInnerHTML: { __html: inner } }))
})

function EmptyState(props) {
  const actions = props && Array.isArray(props.actions) ? props.actions.filter(Boolean) : []
  const icon = props && props.icon ? props.icon : ''
  return h('div', { className: cx('iwb-empty-state', props && props.compact && 'is-compact', props && props.className) }, [
    icon ? h('span', { key: 'i', className: 'iwb-empty-state-icon' }, h(Icon, { name: icon, size: props && props.iconSize ? props.iconSize : 22 })) : null,
    props && props.title ? h('div', { key: 't', className: 'iwb-empty-state-title' }, props.title) : null,
    props && props.desc ? h('div', { key: 'd', className: 'iwb-empty-state-desc' }, props.desc) : null,
    actions.length ? h('div', { key: 'a', className: 'iwb-empty-state-actions' }, actions) : null,
  ])
}

function Skeleton(props) {
  const count = Math.max(1, Math.min(12, Number(props && props.count) || 1))
  const kind = props && props.kind === 'row' ? 'row' : 'card'
  const items = []
  for (let i = 0; i < count; i++) {
    items.push(h('div', { key: i, className: 'iwb-skeleton-item' }, kind === 'row'
      ? [
        h('span', { key: 'a', className: 'iwb-skeleton-block iwb-skeleton-avatar' }),
        h('span', { key: 'b', className: 'iwb-skeleton-lines' }, [
          h('span', { key: 'l1', className: 'iwb-skeleton-line' }),
          h('span', { key: 'l2', className: 'iwb-skeleton-line short' }),
        ]),
      ]
      : [
        h('span', { key: 'm', className: 'iwb-skeleton-block iwb-skeleton-media' }),
        h('span', { key: 'l1', className: 'iwb-skeleton-line' }),
        h('span', { key: 'l2', className: 'iwb-skeleton-line short' }),
      ]))
  }
  return h('div', {
    className: cx('iwb-skeleton', 'is-' + kind, props && props.className),
    role: 'status', 'aria-busy': 'true', 'aria-label': (props && props.label) || '加载中',
  }, items)
}

// 共享懒加载观察器：同一 rootMargin 只建一个 IntersectionObserver，
// 素材库 / 角色 / 项目里成百上千张图片不再各自 new 一个观察器。
// 滚动过程中进入视口附近的图片先排队，滚动停下后按帧分批揭示，避免边滚边解码造成卡顿。
const inViewGroups = new Map()
const revealQueue = []
let revealScheduled = false

function drainReveal() {
  revealScheduled = false
  if (isScrolling()) { onScrollIdle(scheduleReveal); return }
  const batch = revealQueue.splice(0, 4)
  for (let i = 0; i < batch.length; i++) {
    try { batch[i]() } catch (e) { /* ignore */ }
  }
  if (revealQueue.length) scheduleReveal()
}

function scheduleReveal() {
  if (revealScheduled) return
  if (isScrolling()) { onScrollIdle(scheduleReveal); return }
  revealScheduled = true
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(drainReveal)
  else setTimeout(drainReveal, 16)
}

function requestReveal(cb) {
  if (!isScrolling() && !revealQueue.length) {
    try { cb() } catch (e) { /* ignore */ }
    return
  }
  revealQueue.push(cb)
  if (isScrolling()) onScrollIdle(scheduleReveal)
  else scheduleReveal()
}

function observeInView(node, rootMargin, onEnter) {
  let group = inViewGroups.get(rootMargin)
  if (!group) {
    const callbacks = new Map()
    const observer = new IntersectionObserver(function (entries) {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        if (!entry || !entry.isIntersecting) continue
        const cb = callbacks.get(entry.target)
        if (!cb) continue
        callbacks.delete(entry.target)
        observer.unobserve(entry.target)
        requestReveal(cb)
      }
    }, { rootMargin: rootMargin })
    group = { observer: observer, callbacks: callbacks }
    inViewGroups.set(rootMargin, group)
  }
  group.callbacks.set(node, onEnter)
  group.observer.observe(node)
  return function () {
    if (group.callbacks.get(node) === onEnter) group.callbacks.delete(node)
    group.observer.unobserve(node)
    if (!group.callbacks.size) {
      group.observer.disconnect()
      inViewGroups.delete(rootMargin)
    }
  }
}

function useInView(rootMargin) {
  const ref = useRef(null)
  const [near, setNear] = useState(false)
  useEffect(function () {
    if (near) return undefined
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined }
    return observeInView(node, rootMargin || '240px 0px', function () { setNear(true) })
  }, [near, rootMargin])
  return [ref, near]
}

const Img = React.memo(function Img(props) {
  const path = props.path || ''
  const [holderRef, near] = useInView()
  const url = useBlobUrl(near ? path : '')
  const style = Object.assign({}, props.style || {})
  if (!url) {
    return h('div', {
      ref: holderRef,
      className: cx('iwb-img-ph', props.className),
      style: style,
      title: props.alt || '',
    }, h(Icon, { name: 'image', size: 18 }))
  }
  return h('img', {
    src: url,
    alt: props.alt || '',
    className: cx('iwb-img', props.className),
    style: style,
    onClick: props.onClick,
    draggable: false,
    decoding: 'async',
  })
})

function Field(props) {
  return h('label', { className: 'iwb-field' }, [
    h('span', { key: 'l', className: 'iwb-field-label' }, props.label),
    props.children,
    props.hint ? h('span', { key: 'h', className: 'iwb-field-hint' }, props.hint) : null,
  ])
}

function SearchInput(props) {
  const value = props.value == null ? '' : String(props.value)
  return h('div', { className: cx('iwb-search-box', props.className) }, [
    h(Icon, { key: 'i', name: 'search', size: 14 }),
    h('input', {
      key: 'in', type: 'text', className: 'iwb-input small iwb-search-input',
      value: value, placeholder: props.placeholder || '搜索',
      'aria-label': props.placeholder || '搜索',
      onChange: props.onChange,
    }),
    value ? h('button', {
      key: 'x', type: 'button', className: 'iwb-search-clear',
      title: '清空搜索', 'aria-label': '清空搜索',
      onClick: function () { if (props.onClear) props.onClear() },
    }, h(Icon, { name: 'x', size: 12 })) : null,
  ])
}

function useCopyFeedback(duration) {
  const [copied, setCopied] = useState('')
  const timerRef = useRef(null)
  useEffect(function () {
    return function () { clearTimeout(timerRef.current) }
  }, [])
  const copy = useCallback(async function (id, text) {
    const ok = await copyText(text)
    if (!ok) return false
    setCopied(id)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(function () { setCopied('') }, duration || 1200)
    return true
  }, [duration])
  return { copied: copied, copy: copy }
}

function useStableCallback(fn) {
  const ref = useRef(fn)
  ref.current = fn
  return useCallback(function () { return ref.current.apply(this, arguments) }, [])
}

function useDialogA11y(active, onClose, ref) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(function () {
    if (!active) return undefined
    const node = ref && ref.current
    const previous = document.activeElement
    function focusables() {
      if (!node) return []
      return Array.from(node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter(function (el) {
          return !el.disabled && el.getAttribute('aria-hidden') !== 'true' && el.getClientRects().length > 0
        })
    }
    const list = focusables()
    if (list.length) list[0].focus()
    else if (node && typeof node.focus === 'function') node.focus()
    function onKeyDown(ev) {
      if (ev.isComposing) return
      if (ev.key === 'Escape') {
        ev.preventDefault()
        if (typeof closeRef.current === 'function') closeRef.current()
        return
      }
      if (ev.key !== 'Tab') return
      const items = focusables()
      if (!items.length) { ev.preventDefault(); if (node && typeof node.focus === 'function') node.focus(); return }
      const current = document.activeElement
      if (!node || !node.contains(current)) {
        ev.preventDefault()
        ;(ev.shiftKey ? items[items.length - 1] : items[0]).focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (ev.shiftKey && current === first) { ev.preventDefault(); last.focus() }
      else if (!ev.shiftKey && current === last) { ev.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return function () {
      document.removeEventListener('keydown', onKeyDown)
      if (previous && typeof previous.focus === 'function') {
        try { previous.focus() } catch (e) { /* ignore */ }
      }
    }
  }, [active, ref])
}

function useGenerateConfirm() {
  const [request, setRequest] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef(null)
  const busyRef = useRef(false)
  const mountedRef = useRef(true)
  useEffect(function () {
    mountedRef.current = true
    return function () { mountedRef.current = false }
  }, [])
  const open = useCallback(function (next) {
    requestRef.current = next || null
    setError('')
    setBusy(false)
    busyRef.current = false
    setRequest(next || null)
  }, [])
  const cancel = useCallback(function () {
    if (busyRef.current || !requestRef.current) return
    const current = requestRef.current
    requestRef.current = null
    setRequest(null)
    setError('')
    if (typeof current.onCancel === 'function') {
      try { current.onCancel() } catch (e) { /* 取消回调不应阻塞关闭弹窗 */ }
    }
  }, [])
  const confirm = useCallback(async function (options) {
    if (busyRef.current || !requestRef.current) return
    const current = requestRef.current
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await current.onConfirm(current.confirmToken, options || {})
      if (!mountedRef.current) return
      requestRef.current = null
      setRequest(null)
    } catch (e) {
      if (mountedRef.current) setError(String((e && e.message) || e))
    } finally {
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [])
  return { request: request, busy: busy, error: error, open: open, cancel: cancel, confirm: confirm }
}

function HelpTip(props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const [tipId] = useState(function () { return 'iwb-help-' + Math.random().toString(36).slice(2, 9) })
  const btnRef = useRef(null)
  const bubbleRef = useRef(null)
  const closeTimerRef = useRef(null)
  const pinnedRef = useRef(false)

  const clearCloseTimer = useCallback(function () {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const measure = useCallback(function () {
    const el = btnRef.current
    if (!el || typeof window === 'undefined') return null
    const r = el.getBoundingClientRect()
    const width = Math.min(320, Math.max(200, window.innerWidth - 24))
    const left = Math.min(Math.max(12, r.left - 12), Math.max(12, window.innerWidth - width - 12))
    const spaceBelow = window.innerHeight - r.bottom
    const placeAbove = spaceBelow < 200 && r.top > spaceBelow
    return {
      width: width,
      left: Math.round(left),
      top: placeAbove ? null : Math.round(r.bottom + 8),
      bottom: placeAbove ? Math.round(window.innerHeight - r.top + 8) : null,
    }
  }, [])

  const show = useCallback(function () {
    clearCloseTimer()
    const next = measure()
    if (next) setPos(next)
    setOpen(true)
  }, [clearCloseTimer, measure])

  const hide = useCallback(function () {
    clearCloseTimer()
    pinnedRef.current = false
    setOpen(false)
  }, [clearCloseTimer])

  const scheduleHide = useCallback(function () {
    if (pinnedRef.current) return
    clearCloseTimer()
    closeTimerRef.current = setTimeout(function () {
      if (!pinnedRef.current) setOpen(false)
    }, 160)
  }, [clearCloseTimer])

  useEffect(function () {
    return function () { clearCloseTimer() }
  }, [clearCloseTimer])

  useEffect(function () {
    if (!open) return undefined
    const bubble = bubbleRef.current
    if (bubble && typeof bubble.showPopover === 'function') {
      try { bubble.showPopover() } catch (e) { /* ignore */ }
    }
    function reposition() {
      const next = measure()
      if (next) setPos(next)
    }
    function onDocDown(ev) {
      const target = ev.target
      if (btnRef.current && btnRef.current.contains(target)) return
      if (bubbleRef.current && bubbleRef.current.contains(target)) return
      pinnedRef.current = false
      setOpen(false)
    }
    function onKeyDown(ev) {
      if (ev.key !== 'Escape') return
      pinnedRef.current = false
      setOpen(false)
    }
    document.addEventListener('mousedown', onDocDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return function () {
      document.removeEventListener('mousedown', onDocDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
      const node = bubbleRef.current
      if (node && typeof node.hidePopover === 'function') {
        try { if (node.matches(':popover-open')) node.hidePopover() } catch (e) { /* ignore */ }
      }
    }
  }, [open, measure])

  const lines = Array.isArray(props.body) ? props.body : (props.body ? [props.body] : [])
  const label = props.label || (props.title ? '查看「' + props.title + '」说明' : '查看说明')
  return h('span', { className: cx('iwb-help-wrap', props.className) }, [
    h('button', {
      key: 'btn', ref: btnRef, type: 'button',
      className: cx('iwb-help-btn', open && 'open'),
      'aria-label': label,
      'aria-expanded': open ? 'true' : 'false',
      'aria-describedby': open ? tipId : undefined,
      onMouseEnter: function () { show() },
      onMouseLeave: function () { scheduleHide() },
      onFocus: function () { show() },
      onBlur: function () { scheduleHide() },
      onMouseDown: function (ev) { ev.stopPropagation() },
      onClick: function (ev) {
        ev.preventDefault()
        ev.stopPropagation()
        if (pinnedRef.current) hide()
        else {
          pinnedRef.current = true
          show()
        }
      },
    }, h(Icon, { name: 'help', size: 13 })),
    open ? h('div', {
      key: 'bubble', id: tipId, ref: bubbleRef,
      role: 'tooltip', popover: 'manual',
      className: 'iwb-help-bubble',
      style: pos ? Object.assign({
        left: pos.left + 'px',
        width: pos.width + 'px',
      }, pos.top != null ? { top: pos.top + 'px' } : { bottom: pos.bottom + 'px' }) : undefined,
      onMouseEnter: function () { clearCloseTimer() },
      onMouseLeave: function () { scheduleHide() },
    }, [
      props.title ? h('div', { key: 't', className: 'iwb-help-title' }, props.title) : null,
      lines.length ? h('div', { key: 'b', className: 'iwb-help-body' }, lines.map(function (line, i) {
        return h('p', { key: i }, line)
      })) : null,
    ]) : null,
  ])
}

export { styleOptionNodes, ICONS, Icon, Img, Field, SearchInput, HelpTip, EmptyState, Skeleton, useInView, useStableCallback, useCopyFeedback, useDialogA11y, useGenerateConfirm }
