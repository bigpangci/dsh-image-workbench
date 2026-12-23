// 在线参考图库：清单、缓存、规范化与展示组件。
import { cx, galleryBlobCache, useBlobUrl } from './api.js'
import { clipText } from './format.js'
import { h, useEffect, useRef, useState } from './react.js'
import { Icon } from './ui.js'

const GAL = {
  sources: [
    'https://ai-pose-gallery.smallyoung.cn/',
    'https://ai-pose-gallery.anhao.app/',
    'https://cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/',
    'https://fastly.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/',
    'https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/main/',
  ],
  bases: [
    'https://ai-pose-gallery.smallyoung.cn/',
    'https://ai-pose-gallery.anhao.app/',
    'https://cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/',
    'https://fastly.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/',
    'https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/main/',
  ],
  manifest: 'data/manifest.json',
  files: {
    face: 'data/portrait-zh.json',
    costume: [
      'data/costume-zh.json',
      'data/costume-shisei-zh.json',
      'data/costume-anime-zh.json',
      'data/costume-gia-anime-zh.json',
    ],
    pose: 'data/pose-zh.json',
  },
  sourceLabels: {
    gia: '现实穿搭',
    shisei: '中国历代',
    charadb: '二次元·CharaDB',
    'gia-anime': '二次元·ギア',
  },
  mapping: { pose: {}, costume: {}, face: {} },
  nsfwRe: /性感|缠绵|内衣|睡衣|泳装|魅力写真|双人互动|贴身穿搭|魅力穿搭/,
  cacheHours: 24,
  manifestLoaded: false,
  hashes: {},
  items: {},
  promises: {},
}

const GAL_LIBS = [['face', '发型'], ['costume', '服装'], ['pose', '姿势']]

const IMG_RE = /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i

const isAbsUrl = (s) => /^https?:/i.test(s)

const GAL_CACHE_PREFIX = 'dsh-iwb:gal:v1:'

function galCacheGet(key) {
  try {
    const raw = localStorage.getItem(GAL_CACHE_PREFIX + key)
    return raw ? JSON.parse(raw) : null
  } catch (e) { return null }
}

function galCacheSet(key, value) {
  try { localStorage.setItem(GAL_CACHE_PREFIX + key, JSON.stringify(value)) } catch (e) { /* 配额或隐私模式忽略 */ }
}

function galCacheDel(key) {
  try { localStorage.removeItem(GAL_CACHE_PREFIX + key) } catch (e) { /* ignore */ }
}

function galSignal(ms) {
  try { return AbortSignal.timeout(ms) } catch (e) {
    const c = new AbortController()
    setTimeout(function () { c.abort() }, ms)
    return c.signal
  }
}

async function galFetchText(url) {
  const res = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: galSignal(15000) })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.text()
}

function galMime(p) {
  return ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }[(String(p).split('?')[0].split('.').pop() || '').toLowerCase()] || 'image/jpeg')
}

function galToArray(j) {
  if (Array.isArray(j)) return j
  let best = []
  const walk = function (o, d) {
    if (!o || typeof o !== 'object' || d > 2) return
    Object.keys(o).forEach(function (k) {
      const v = o[k]
      if (Array.isArray(v)) { if (v.length > best.length && v[0] && typeof v[0] === 'object') best = v }
      else walk(v, d + 1)
    })
  }
  walk(j, 0)
  return best
}

function galApplyManifest(m, base) {
  if (!m || typeof m !== 'object' || !m.libraries) return
  GAL.bases = [base].concat(GAL.sources.filter(function (b) { return b !== base }))
  if (m.sourceLabels && typeof m.sourceLabels === 'object') Object.assign(GAL.sourceLabels, m.sourceLabels)
  if (m.mapping && typeof m.mapping === 'object') {
    Object.keys(m.mapping).forEach(function (k) {
      if (m.mapping[k] && typeof m.mapping[k] === 'object') Object.assign(GAL.mapping[k] = GAL.mapping[k] || {}, m.mapping[k])
    })
  }
  if (m.nsfwPattern && typeof m.nsfwPattern === 'string') {
    try { GAL.nsfwRe = new RegExp(m.nsfwPattern) } catch (e) { /* ignore */ }
  }
  Object.keys(m.libraries).forEach(function (lib) {
    const def = m.libraries[lib]
    if (!def || typeof def !== 'object') return
    if (Array.isArray(def.files) && def.files.length) GAL.files[lib] = def.files
    if (def.hash) GAL.hashes[lib] = String(def.hash)
  })
}

async function galEnsureManifest() {
  if (GAL.manifestLoaded) return
  GAL.manifestLoaded = true
  const cached = galCacheGet('manifest')
  if (cached && cached.m && cached.base && Date.now() - cached.t < GAL.cacheHours * 3600e3) {
    galApplyManifest(cached.m, cached.base)
    return
  }
  for (let i = 0; i < GAL.sources.length; i++) {
    const base = GAL.sources[i]
    try {
      const m = JSON.parse(await galFetchText(base + GAL.manifest))
      if (!m || typeof m !== 'object' || !m.libraries) continue
      galApplyManifest(m, base)
      galCacheSet('manifest', { t: Date.now(), m: m, base: base })
      return
    } catch (e) { /* 尝试下一个源 */ }
  }
}

async function galLoadRaw(lib) {
  await galEnsureManifest()
  const remoteHash = GAL.hashes[lib] || ''
  const cacheKey = 'cache_v1_' + lib
  const cached = galCacheGet(cacheKey)
  if (cached && cached.d && cached.d.length) {
    if (remoteHash ? cached.h === remoteHash : (Date.now() - cached.t < GAL.cacheHours * 3600e3)) return cached.d
  }
  const rawFiles = Array.isArray(GAL.files[lib]) ? GAL.files[lib] : [GAL.files[lib]]
  const fileDefs = rawFiles.map(function (f) { return typeof f === 'string' ? { path: f } : f }).filter(function (f) { return f && f.path })
  let lastErr = null
  for (let bi = 0; bi < GAL.bases.length; bi++) {
    const base = GAL.bases[bi]
    try {
      const results = await Promise.all(fileDefs.map(async function (f) {
        const list = galToArray(JSON.parse(await galFetchText(base + f.path)))
        if (f.cat2 || f.source) {
          list.forEach(function (item) {
            if (item && typeof item === 'object') {
              if (f.cat2 && !item._cat2) item._cat2 = f.cat2
              if (f.source && !item.source) item.source = f.source
            }
          })
        }
        return list
      }))
      const arr = results.flat()
      if (!arr.length) throw new Error('数据为空')
      GAL.bases = [base].concat(GAL.sources.filter(function (b) { return b !== base }))
      galCacheSet(cacheKey, { t: Date.now(), h: remoteHash, d: arr })
      return arr
    } catch (e) { lastErr = e }
  }
  throw lastErr || new Error('在线图库加载失败')
}

function galReader(lib) {
  const m = GAL.mapping[lib] || {}
  return function (r, name, res) {
    if (m[name] && r[m[name]] != null) return String(r[m[name]])
    for (let i = 0; i < res.length; i++) {
      const keys = Object.keys(r)
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j]
        const v = r[k]
        if (res[i].test(k) && v != null && v !== '' && typeof v !== 'object') return String(v)
      }
    }
    return ''
  }
}

function galFixPath(v, kind, dir) {
  if (!v || isAbsUrl(v) || v.indexOf('/') >= 0) return v
  return (kind === 'thumb' ? 'thumbs/' : 'img/') + (dir ? dir + '/' : '') + v
}

function galAllText(r) {
  return Object.keys(r).map(function (k) { return r[k] }).filter(function (v) { return typeof v === 'string' || typeof v === 'number' }).join(' ').toLowerCase()
}

function galNormPose(recs) {
  const rd = galReader('pose')
  const groups = new Map()
  recs.forEach(function (r, i) {
    const sys = rd(r, 'sys', [/体系|系統/])
    const no = rd(r, 'no', [/姿势编号|ポーズ番号/])
    const key = sys + '|' + (no || r.id || i)
    let it = groups.get(key)
    if (!it) {
      const subCat = rd(r, 'cat', [/^分类$|分類/])
      it = {
        lib: 'pose', id: key, title: rd(r, 'title', [/姿势名称|ポーズ名/]) || no || key,
        cat: sys, cat2: subCat, angles: [], cur: 0,
        nsfw: Boolean(r['敏感']) || GAL.nsfwRe.test(sys + ' ' + subCat), s: '',
      }
      groups.set(key, it)
    }
    if (r['敏感']) it.nsfw = true
    it.angles.push({
      angle: rd(r, 'angle', [/角度|アングル/]),
      thumb: galFixPath(rd(r, 'thumb', [/缩略|サムネ|thumb/i]), 'thumb'),
      full: galFixPath(rd(r, 'full', [/^原图$|原寸|full/i]), 'full'),
      id: r.id || '',
    })
    it.s += ' ' + galAllText(r)
  })
  const out = Array.from(groups.values())
  out.forEach(function (it) {
    let f = -1
    it.angles.forEach(function (a, i) { if (f < 0 && /正面/.test(a.angle)) f = i })
    it.cur = f > -1 ? f : 0
    it.search = it.s
    it.thumb = it.angles[it.cur] ? it.angles[it.cur].thumb : ''
    it.full = it.angles[it.cur] ? it.angles[it.cur].full : ''
  })
  return out
}

function galNormGeneric(lib, recs) {
  const rd = galReader(lib)
  const dir = lib === 'face' ? 'portrait' : 'costume'
  return recs.map(function (r, i) {
    let thumb = rd(r, 'thumb', [/缩略|サムネ|thumb/i])
    let full = rd(r, 'full', [/^原图$|原寸|原图|full|origin/i])
    if (!thumb || !full) {
      const imgs = Object.keys(r).map(function (k) { return r[k] }).filter(function (v) { return typeof v === 'string' && IMG_RE.test(v) })
      thumb = thumb || imgs.find(function (v) { return /thumb/i.test(v) }) || imgs[0] || ''
      full = full || imgs.find(function (v) { return v !== thumb }) || imgs[0] || ''
    }
    const id = rd(r, 'id', [/^id$/i, /图片ID|编号/i]) || lib + '-' + i
    const isFace = lib === 'face'
    const rawTags = r['标签'] !== undefined ? r['标签'] : r.tags
    const hair = isFace ? rd(r, 'hair', [/细分发型|发型名称|发型/]) : ''
    const cat = isFace
      ? rd(r, 'cat', [/发长/])
      : (r['大类'] || r._cat2 || (r.source && GAL.sourceLabels[r.source]) || r['来源'] || (r['一级分类'] === '二次元' || isAbsUrl(thumb) ? '二次元' : '现实穿搭'))
    const rawSubCat = isFace ? hair : rd(r, 'cat2', [/^分类$/, /^类别$/, /^子分类$/, /穿搭|季节|分类/])
    const cat2 = (!isFace && (!rawSubCat || rawSubCat === cat) && Array.isArray(rawTags) && rawTags[0]) ? String(rawTags[0]) : rawSubCat
    const title = rd(r, 'title', isFace ? [/^标题$|^名称$/, /细分发型|发型名称/, /发型/] : [/中文.*(名|描述)|名称|款式|单品|name|title/i]) || id
    const desc = Array.isArray(rawTags) ? rawTags.filter(Boolean).join('、') : rd(r, 'desc', [/标签|tags/i])
    const en = rd(r, 'en', [/英文|prompt|english|关键词/i])
    const hasViews = Array.isArray(r.views) && r.views.length > 0
    const angles = hasViews
      ? r.views.map(function (v) {
        return {
          angle: v.label || v.id || '',
          thumb: galFixPath(v['缩略图'] || v.thumb || '', 'thumb', dir),
          full: galFixPath(v['原图'] || v['预览图'] || v.full || '', 'full', dir),
          id: id + '_' + (v.id || v.label || ''),
        }
      })
      : null
    const defIdx = hasViews && r.selectedView ? Math.max(0, r.views.findIndex(function (v) { return v.id === r.selectedView })) : 0
    const item = {
      lib: lib, id: id, title: title, cat: cat, cat2: cat2, hair: hair, desc: desc, en: en,
      thumb: galFixPath(thumb, 'thumb', dir), full: galFixPath(full, 'full', dir),
      nsfw: Boolean(r['敏感']) || GAL.nsfwRe.test(cat + ' ' + cat2),
      search: [rd(r, 'search', [/^检索$|search/i]) || galAllText(r), desc, cat, cat2].filter(Boolean).join(' ').toLowerCase(),
    }
    if (angles) { item.angles = angles; item.cur = defIdx < 0 ? 0 : defIdx }
    return item
  })
}

async function galEnsureLib(lib) {
  if (GAL.items[lib]) return GAL.items[lib]
  if (!GAL.promises[lib]) {
    GAL.promises[lib] = (async function () {
      const raw = await galLoadRaw(lib)
      const items = lib === 'pose' ? galNormPose(raw) : galNormGeneric(lib, raw)
      GAL.items[lib] = items
      return items
    })().catch(function (e) {
      delete GAL.promises[lib]
      throw e
    })
  }
  return GAL.promises[lib]
}

async function galRefreshLib(lib) {
  delete GAL.items[lib]
  delete GAL.promises[lib]
  galCacheDel('cache_v1_' + lib)
  GAL.manifestLoaded = false
  GAL.bases = GAL.sources.slice()
  return galEnsureLib(lib)
}

function galThumbPath(it) {
  if (it.angles && it.angles.length) return (it.angles[it.cur] && it.angles[it.cur].thumb) || it.thumb || ''
  return it.thumb || ''
}

function galFullPath(it) {
  if (it.angles && it.angles.length) return (it.angles[it.cur] && it.angles[it.cur].full) || (it.angles[it.cur] && it.angles[it.cur].thumb) || it.full || ''
  return it.full || it.thumb || ''
}

async function galFetchBlob(rel) {
  const urls = isAbsUrl(rel) ? [rel] : GAL.bases.map(function (b) { return b + rel })
  let lastErr = null
  for (let i = 0; i < urls.length; i++) {
    try {
      const res = await fetch(urls[i], { credentials: 'omit', cache: 'no-store', signal: galSignal(25000) })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      let blob = await res.blob()
      if (!blob.type || blob.type.indexOf('image/') !== 0) blob = new Blob([blob], { type: galMime(rel) })
      return blob
    } catch (e) { lastErr = e }
  }
  throw lastErr || new Error('图片加载失败')
}

let galActive = 0

const galQueue = []

function galRunLimited(fn) {
  if (galActive >= 6) {
    return new Promise(function (resolve, reject) {
      galQueue.push(function () { galRunLimited(fn).then(resolve, reject) })
    })
  }
  galActive++
  return Promise.resolve().then(fn).finally(function () {
    galActive--
    const next = galQueue.shift()
    if (next) next()
  })
}

function acquireGalThumb(rel) {
  return galleryBlobCache.acquire(rel, function () {
    return galRunLimited(function () { return galFetchBlob(rel) }).then(function (blob) {
      return { url: URL.createObjectURL(blob), bytes: blob.size }
    })
  })
}

function galBlobDataUrl(blob) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader()
    reader.onload = function () { resolve(String(reader.result || '')) }
    reader.onerror = function () { reject(new Error('读取在线图片失败')) }
    reader.readAsDataURL(blob)
  })
}

function galRefDescription(item) {
  const angle = item.angles && item.angles[item.cur] ? item.angles[item.cur].angle : ''
  const base = [item.title, item.desc, item.cat, item.cat2].filter(Boolean).join('，')
  if (item.lib === 'face') return clipText('发型参考：' + base + '。只参考发型、发长、发色与刘海，不要改变人物脸型与五官，也不要用图中人物的脸替换角色', 360)
  if (item.lib === 'costume') return clipText('服装参考：' + base + '。保留款式、颜色与细节', 360)
  if (item.lib === 'pose') return clipText('姿势参考：' + base + (angle ? '（' + angle + '视角）' : '') + '。只参考动作与构图，不要保留人台外观', 360)
  return clipText(base, 360)
}

function useGalleryBlobUrl(path) {
  const [url, setUrl] = useState('')
  useEffect(function () {
    let alive = true
    setUrl('')
    if (!path) return function () { alive = false }
    const lease = acquireGalThumb(path)
    lease.promise.then(function (u) { if (alive) setUrl(u) }).catch(function () {})
    return function () { alive = false; lease.release() }
  }, [path])
  return url
}

function GalleryThumb(props) {
  const url = useGalleryBlobUrl(props.path || '')
  if (!url) return h('div', { className: 'iwb-img-ph' }, h(Icon, { name: 'image', size: 16 }))
  return h('img', { src: url, alt: props.alt || '', loading: 'lazy', draggable: false })
}

function ZoomableImage(props) {
  const kind = props.kind === 'gallery' ? 'gallery' : 'app'
  const path = props.path || ''
  const appUrl = useBlobUrl(kind === 'app' ? path : '')
  const galUrl = useGalleryBlobUrl(kind === 'gallery' ? path : '')
  const url = kind === 'gallery' ? galUrl : appUrl
  const MIN_SCALE = 1
  const MAX_SCALE = 32
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [imgBox, setImgBox] = useState(null)
  const [imgLoadTick, setImgLoadTick] = useState(0)
  const wrapRef = useRef(null)
  const imgRef = useRef(null)
  const scaleRef = useRef(1)
  const offsetRef = useRef({ x: 0, y: 0 })
  const dragRef = useRef(null)
  scaleRef.current = scale
  offsetRef.current = offset

  function clampScale(v) { return Math.max(MIN_SCALE, Math.min(MAX_SCALE, v)) }

  function clampOffset(next, s) {
    const wrap = wrapRef.current
    const img = imgRef.current
    if (!wrap || !img) return next
    const maxX = Math.max(0, (img.offsetWidth * s - wrap.clientWidth) / 2)
    const maxY = Math.max(0, (img.offsetHeight * s - wrap.clientHeight) / 2)
    return {
      x: Math.max(-maxX, Math.min(maxX, next.x)),
      y: Math.max(-maxY, Math.min(maxY, next.y)),
    }
  }

  function applyScale(nextScale, cx, cy) {
    const prev = scaleRef.current
    const next = clampScale(nextScale)
    if (Math.abs(next - prev) < 0.001) return
    const off = offsetRef.current
    let nextOffset = off
    if (next <= 1) {
      nextOffset = { x: 0, y: 0 }
    } else if (cx !== undefined && cy !== undefined) {
      const ratio = next / prev
      nextOffset = clampOffset({ x: cx - (cx - off.x) * ratio, y: cy - (cy - off.y) * ratio }, next)
    } else {
      nextOffset = clampOffset(off, next)
    }
    setScale(next)
    setOffset(nextOffset)
  }

  function zoomAtPoint(factor, clientX, clientY) {
    const wrap = wrapRef.current
    if (!wrap) return
    const rect = wrap.getBoundingClientRect()
    const cx = clientX - (rect.left + rect.width / 2)
    const cy = clientY - (rect.top + rect.height / 2)
    applyScale(scaleRef.current * factor, cx, cy)
  }

  function resetZoom() {
    setScale(1)
    setOffset({ x: 0, y: 0 })
  }

  useEffect(function () {
    setScale(1)
    setOffset({ x: 0, y: 0 })
    setDragging(false)
    setImgBox(null)
    dragRef.current = null
  }, [path])

  useEffect(function () {
    if (!url) { setImgBox(null); return undefined }
    const wrap = wrapRef.current
    function measure() {
      const img = imgRef.current
      if (!wrap || !img) return
      const w = img.offsetWidth
      const h = img.offsetHeight
      if (!w || !h) return
      const left = Math.max(0, (wrap.clientWidth - w) / 2)
      const top = Math.max(0, (wrap.clientHeight - h) / 2)
      setImgBox(function (prev) {
        if (prev && Math.abs(prev.left - left) < 1 && Math.abs(prev.top - top) < 1 && prev.width === w && prev.height === h) return prev
        return { left: left, top: top, width: w, height: h }
      })
    }
    measure()
    let raf = 0
    if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(measure)
    let observer = null
    if (wrap && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(wrap)
    }
    if (typeof window !== 'undefined') window.addEventListener('resize', measure)
    return function () {
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
      if (observer) observer.disconnect()
      if (typeof window !== 'undefined') window.removeEventListener('resize', measure)
    }
  }, [url, imgLoadTick])

  useEffect(function () {
    const wrap = wrapRef.current
    if (!wrap) return undefined
    function onWheel(ev) {
      ev.preventDefault()
      const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15
      zoomAtPoint(factor, ev.clientX, ev.clientY)
    }
    wrap.addEventListener('wheel', onWheel, { passive: false })
    return function () { wrap.removeEventListener('wheel', onWheel) }
  }, [path])

  function onPointerDown(ev) {
    if (ev.button !== 0 || scaleRef.current <= 1) return
    dragRef.current = { startX: ev.clientX, startY: ev.clientY, base: offsetRef.current }
    try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch (e) { /* ignore */ }
    setDragging(true)
  }

  function onPointerMove(ev) {
    const d = dragRef.current
    if (!d) return
    setOffset(clampOffset({
      x: d.base.x + ev.clientX - d.startX,
      y: d.base.y + ev.clientY - d.startY,
    }, scaleRef.current))
  }

  function endDrag(ev) {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    try { ev.currentTarget.releasePointerCapture(ev.pointerId) } catch (e) { /* ignore */ }
  }

  function onDoubleClick(ev) {
    if (ev.target && ev.target.closest && ev.target.closest('.iwb-zoom-tools')) return
    if (scaleRef.current > 1.01) resetZoom()
    else {
      const img = imgRef.current
      const original = img?.offsetWidth ? img.naturalWidth / img.offsetWidth : 1
      zoomAtPoint(original > 1.01 ? original : 2, ev.clientX, ev.clientY)
    }
  }

  return h('div', {
    ref: wrapRef,
    className: cx('iwb-zoom', scale > 1.001 && 'zoomed', dragging && 'dragging'),
    onPointerDown: onPointerDown, onPointerMove: onPointerMove,
    onPointerUp: endDrag, onPointerCancel: endDrag,
    onDoubleClick: onDoubleClick,
  }, [
    url
      ? h('img', {
        key: 'img', ref: imgRef, src: url, alt: props.alt || '', className: 'iwb-zoom-img', draggable: false,
        onLoad: function () { setImgLoadTick(function (v) { return v + 1 }) },
        style: { transform: 'translate(' + offset.x.toFixed(2) + 'px,' + offset.y.toFixed(2) + 'px) scale(' + scale + ')' },
      })
       : h('div', { key: 'loading', className: 'iwb-zoom-loading' }, '图片加载中…'),
    props.corner ? h('div', {
      key: 'corner', className: 'iwb-zoom-corner',
      style: scale > 1.001 || !imgBox
        ? { right: 10, top: 10 }
        : { left: Math.max(0, imgBox.left + imgBox.width - 10), top: Math.max(0, imgBox.top + 10), transform: 'translateX(-100%)' },
      onPointerDown: function (ev) { ev.stopPropagation() },
      onDoubleClick: function (ev) { ev.stopPropagation() },
    }, props.corner) : null,
    h('div', {
      key: 'tools', className: 'iwb-zoom-tools',
      onPointerDown: function (ev) { ev.stopPropagation() },
      onDoubleClick: function (ev) { ev.stopPropagation() },
    }, [
      h('button', {
        key: 'out', type: 'button', className: 'iwb-zoom-btn', title: '缩小（滚轮向下）', 'aria-label': '缩小',
        disabled: scale <= 1.001, onClick: function () { applyScale(scaleRef.current / 1.25) },
      }, '−'),
      h('button', {
        key: 'pct', type: 'button', className: 'iwb-zoom-pct', title: '适应窗口，百分比相对于适应尺寸', 'aria-label': '重置缩放',
        onClick: resetZoom,
      }, Math.round(scale * 100) + '%'),
      h('button', {
        key: 'in', type: 'button', className: 'iwb-zoom-btn', title: '放大（滚轮向上）', 'aria-label': '放大',
        disabled: scale >= MAX_SCALE - 0.001, onClick: function () { applyScale(scaleRef.current * 1.25) },
      }, '＋'),
      h('button', {
        key: 'native', type: 'button', className: 'iwb-zoom-btn', title: '原始尺寸', 'aria-label': '原始尺寸',
        onClick: function () {
          const img = imgRef.current
          if (img?.offsetWidth) applyScale(img.naturalWidth / img.offsetWidth, 0, 0)
        },
      }, '1:1'),
    ]),
  ])
}

export { GAL, GAL_LIBS, IMG_RE, isAbsUrl, GAL_CACHE_PREFIX, galCacheGet, galCacheSet, galCacheDel, galSignal, galFetchText, galMime, galToArray, galApplyManifest, galEnsureManifest, galLoadRaw, galReader, galFixPath, galAllText, galNormPose, galNormGeneric, galEnsureLib, galRefreshLib, galThumbPath, galFullPath, galFetchBlob, galActive, galQueue, galRunLimited, acquireGalThumb, galBlobDataUrl, galRefDescription, useGalleryBlobUrl, GalleryThumb, ZoomableImage }
