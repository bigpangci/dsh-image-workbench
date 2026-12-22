// 同源 API、后台任务存储、Blob 缓存与文件工具。
import { API } from './constants.js'
import { useEffect, useState } from './react.js'

function cx() {
  let out = ''
  for (let i = 0; i < arguments.length; i++) {
    if (arguments[i]) out += (out ? ' ' : '') + arguments[i]
  }
  return out
}

async function readJson(res) {
  const text = await res.text()
  let data = null
  try { data = text === '' ? null : JSON.parse(text) } catch (e) { data = null }
  if (!res.ok) {
    const err = new Error((data && data.error) || ('HTTP ' + res.status))
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}

let pendingState = null

function apiGet(path, opts) {
  const init = { cache: 'no-store', credentials: 'same-origin' }
  if (opts && opts.signal) init.signal = opts.signal
  if (path === '/state' && !init.signal) {
    if (pendingState) return pendingState
    const current = fetch(API + path, init).then(readJson)
    pendingState = current
    const clear = function () { if (pendingState === current) pendingState = null }
    current.then(clear, clear)
    return current
  }
  return fetch(API + path, init).then(readJson)
}

function isAbortError(e) {
  return !!(e && (e.name === 'AbortError' || e.code === 20))
}

const ACTIVE_CREATE_JOB_KEY = 'dsh-iwb:active-create-job:v1'

const ACTIVE_ROLE_JOB_KEY = 'dsh-iwb:active-role-job:v1'

const ACTIVE_JOB_TTL_MS = 2 * 60 * 60 * 1000

function readStoredJob(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (!value || typeof value.jobId !== 'string' || !value.jobId) return null
    if (value.savedAt && Date.now() - Number(value.savedAt) > ACTIVE_JOB_TTL_MS) {
      localStorage.removeItem(key)
      return null
    }
    return value
  } catch (e) { return null }
}

function writeStoredJob(key, value) {
  try {
    if (!value) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch (e) { /* 隐私模式或配额忽略 */ }
}

const taskStore = {
  state: { create: null, role: null },
  listeners: new Set(),
  set: function (kind, value) {
    if (taskStore.state[kind] === value) return
    taskStore.state = Object.assign({}, taskStore.state, { [kind]: value })
    taskStore.listeners.forEach(function (fn) {
      try { fn() } catch (e) { /* ignore */ }
    })
  },
  subscribe: function (fn) {
    taskStore.listeners.add(fn)
    return function () { taskStore.listeners.delete(fn) }
  },
}

function useActiveTasks() {
  const [snapshot, setSnapshot] = useState(taskStore.state)
  useEffect(function () {
    setSnapshot(taskStore.state)
    return taskStore.subscribe(function () { setSnapshot(taskStore.state) })
  }, [])
  return snapshot
}

function apiPost(path, body, opts) {
  const init = {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  }
  if (opts && opts.signal) init.signal = opts.signal
  return fetch(API + path, init).then(readJson)
}

function apiPut(path, body) {
  return fetch(API + path, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  }).then(readJson)
}

function apiPatch(path, body) {
  return fetch(API + path, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  }).then(readJson)
}

function apiDelete(path) {
  return fetch(API + path, { method: 'DELETE', credentials: 'same-origin' }).then(readJson)
}

function createBlobUrlCache(options) {
  const maxEntries = (options && options.maxEntries) || 160
  const maxBytes = (options && options.maxBytes) || 128 * 1024 * 1024
  const entries = new Map()
  let totalBytes = 0
  let tick = 0

  function removeEntry(key, entry) {
    if (entries.get(key) !== entry) return
    entries.delete(key)
    if (entry.bytes) totalBytes = Math.max(0, totalBytes - entry.bytes)
    if (entry.url) {
      try { URL.revokeObjectURL(entry.url) } catch (e) { /* ignore */ }
    }
    entry.removed = true
  }

  function evict() {
    let changed = true
    while (changed) {
      changed = false
      for (const pair of entries) {
        if (pair[1].evictWhenFree && pair[1].refs <= 0) {
          removeEntry(pair[0], pair[1])
          changed = true
        }
      }
    }
    while (entries.size > maxEntries || totalBytes > maxBytes) {
      let victimKey = ''
      let victim = null
      for (const pair of entries) {
        const entry = pair[1]
        if (entry.refs > 0 || !entry.url) continue
        if (!victim || entry.lastUsed < victim.lastUsed) {
          victim = entry
          victimKey = pair[0]
        }
      }
      if (!victim) break
      removeEntry(victimKey, victim)
    }
  }

  function release(entry) {
    if (entry.refs > 0) entry.refs--
    entry.lastUsed = ++tick
    if (entry.refs <= 0) {
      if (entry.evictWhenFree) removeEntry(entry.key, entry)
      else evict()
    }
  }

  function acquire(key, loader) {
    let entry = entries.get(key)
    if (!entry) {
      entry = { key: key, refs: 0, lastUsed: ++tick, url: '', bytes: 0, evictWhenFree: false, removed: false }
      const current = entry
      current.promise = Promise.resolve().then(loader).then(function (loaded) {
        const url = typeof loaded === 'string' ? loaded : (loaded && loaded.url)
        const bytes = loaded && loaded.bytes ? loaded.bytes : 0
        if (!url) throw new Error('图片加载失败')
        if (current.removed || entries.get(key) !== current) {
          try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ }
          throw new Error('图片已释放')
        }
        current.url = url
        current.bytes = bytes
        totalBytes += bytes
        evict()
        return url
      }).catch(function (err) {
        if (entries.get(key) === current) entries.delete(key)
        throw err
      })
      entries.set(key, current)
    }
    entry.refs++
    entry.lastUsed = ++tick
    return {
      promise: entry.promise,
      release: function () { release(entry) },
    }
  }

  function clear() {
    for (const entry of Array.from(entries.values())) {
      if (entry.refs <= 0) removeEntry(entry.key, entry)
      else entry.evictWhenFree = true
    }
  }

  function peek(key) {
    const entry = entries.get(key)
    return entry && entry.url ? entry.url : ''
  }

  return { acquire: acquire, peek: peek, clear: clear }
}

const appBlobCache = createBlobUrlCache({ maxEntries: 160, maxBytes: 128 * 1024 * 1024 })

const galleryBlobCache = createBlobUrlCache({ maxEntries: 180, maxBytes: 80 * 1024 * 1024 })

function fetchBlobUrl(path) {
  return fetch(path, { credentials: 'same-origin' })
    .then(function (res) {
      if (!res.ok) throw new Error('图片加载失败 HTTP ' + res.status)
      return res.blob()
    })
    .then(function (blob) { return { url: URL.createObjectURL(blob), bytes: blob.size } })
}

function useBlobUrl(path) {
  const key = path || ''
  const [loaded, setLoaded] = useState(function () {
    return { path: key, url: key ? appBlobCache.peek(key) : '' }
  })
  useEffect(function () {
    let alive = true
    if (!path) {
      setLoaded(function (prev) { return prev.path === '' && prev.url === '' ? prev : { path: '', url: '' } })
      return function () { alive = false }
    }
    const known = appBlobCache.peek(path)
    if (known) {
      setLoaded(function (prev) { return prev.path === path && prev.url === known ? prev : { path: path, url: known } })
    }
    const lease = appBlobCache.acquire(path, function () { return fetchBlobUrl(path) })
    lease.promise.then(function (u) {
      if (alive) setLoaded(function (prev) { return prev.path === path && prev.url === u ? prev : { path: path, url: u } })
    }).catch(function () {})
    return function () { alive = false; lease.release() }
  }, [path])
  if (!path) return ''
  if (loaded.path === path && loaded.url) return loaded.url
  return appBlobCache.peek(path)
}

function preloadImageUrl(url) {
  if (!url || typeof Image === 'undefined') return Promise.resolve()
  return new Promise(function (resolve) {
    const img = new Image()
    img.onload = function () { resolve() }
    img.onerror = function () { resolve() }
    img.src = url
  })
}

function prefetchBlobUrl(path) {
  if (!path) return
  const lease = appBlobCache.acquire(path, function () { return fetchBlobUrl(path) })
  lease.promise.then(function (url) {
    return preloadImageUrl(url)
  }, function () {}).then(function () { lease.release() })
}

function fileToDataUrl(file) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader()
    reader.onload = function () { resolve(String(reader.result || '')) }
    reader.onerror = function () { reject(new Error('读取图片失败')) }
    reader.readAsDataURL(file)
  })
}

function loadImageFromFile(file) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = function () { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片加载失败')) }
    img.src = url
  })
}

async function prepareReferenceDataUrl(file) {
  if (!file || file.type === 'image/gif') return fileToDataUrl(file)
  let img
  try { img = await loadImageFromFile(file) } catch (e) { return fileToDataUrl(file) }
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  if (!w || !h) return fileToDataUrl(file)
  const maxSide = 1920
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const needResize = scale < 1
  if (!needResize && file.size <= 3 * 1024 * 1024) return fileToDataUrl(file)
  const cw = Math.max(1, Math.round(w * scale))
  const ch = Math.max(1, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return fileToDataUrl(file)
  ctx.drawImage(img, 0, 0, cw, ch)
  const keepPng = file.type === 'image/png'
  let dataUrl = keepPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86)
  // DSH 视觉附件默认单张 ≤ 3.5MB；超出时退回 JPEG，保证后续角色 AI 识别也能直接用。
  const maxDataUrlChars = Math.floor(3.4 * 1024 * 1024 * 4 / 3)
  if (dataUrl.length > maxDataUrlChars) dataUrl = canvas.toDataURL('image/jpeg', 0.86)
  if (dataUrl.length > maxDataUrlChars) dataUrl = canvas.toDataURL('image/jpeg', 0.72)
  return dataUrl
}

function isImageFile(file) {
  if (!file) return false
  if (file.type && /^image\//.test(file.type)) return true
  return /\.(png|jpe?g|webp|gif)$/i.test(String(file.name || ''))
}

async function copyText(value) {
  const text = String(value == null ? '' : value)
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) { /* fall through to execCommand */ }
  try {
    if (typeof document === 'undefined') return false
    const input = document.createElement('textarea')
    input.value = text
    input.setAttribute('readonly', '')
    input.style.position = 'fixed'
    input.style.opacity = '0'
    input.style.pointerEvents = 'none'
    document.body.appendChild(input)
    input.select()
    const ok = document.execCommand('copy')
    input.remove()
    return !!ok
  } catch (e) { return false }
}

function hasFileDrop(dataTransfer) {
  if (!dataTransfer) return false
  const types = dataTransfer.types || []
  for (let i = 0; i < types.length; i++) if (types[i] === 'Files') return true
  return false
}

function readFsEntry(entry) {
  if (!entry) return Promise.resolve([])
  if (entry.isFile) {
    return new Promise(function (resolve, reject) { entry.file(resolve, reject) }).then(function (file) { return [file] })
  }
  if (entry.isDirectory) {
    const reader = entry.createReader()
    function readBatch() {
      return new Promise(function (resolve, reject) { reader.readEntries(resolve, reject) })
    }
    return readBatch().then(function walk(batch) {
      if (!batch || !batch.length) return []
      return Promise.all(batch.map(readFsEntry)).then(function (groups) {
        const flat = []
        groups.forEach(function (list) { list.forEach(function (f) { flat.push(f) }) })
        return readBatch().then(function (next) { return next && next.length ? walk(next).then(function (rest) { return flat.concat(rest) }) : flat })
      })
    })
  }
  return Promise.resolve([])
}

function readDroppedFiles(dataTransfer) {
  const items = dataTransfer && dataTransfer.items
  if (items && items.length && typeof items[0].webkitGetAsEntry === 'function') {
    const entries = []
    for (let i = 0; i < items.length; i++) {
      const en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry()
      if (en) entries.push(en)
    }
    if (entries.length) {
      return Promise.all(entries.map(readFsEntry)).then(function (groups) {
        const flat = []
        groups.forEach(function (list) { list.forEach(function (f) { flat.push(f) }) })
        return flat
      })
    }
  }
  return Promise.resolve(Array.from((dataTransfer && dataTransfer.files) || []))
}

export { cx, readJson, copyText, apiGet, isAbortError, ACTIVE_CREATE_JOB_KEY, ACTIVE_ROLE_JOB_KEY, ACTIVE_JOB_TTL_MS, readStoredJob, writeStoredJob, taskStore, useActiveTasks, apiPost, apiPut, apiPatch, apiDelete, createBlobUrlCache, appBlobCache, galleryBlobCache, fetchBlobUrl, useBlobUrl, prefetchBlobUrl, fileToDataUrl, loadImageFromFile, prepareReferenceDataUrl, isImageFile, hasFileDrop, readFsEntry, readDroppedFiles }
