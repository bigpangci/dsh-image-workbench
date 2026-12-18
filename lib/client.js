/**
 * dsh-image-workbench —— 浏览器半边（DSH 0.3 懒加载 CJS bundle）
 *
 * 入口：
 *   sidebar.panellist + main : “图片工作台”面板（创作台 + 本地素材 + 历史）
 *   tool.call.toolview        : key = image_generate 的聊天出图卡片
 *
 * 与 Host 只走同源 fetch（/api/image-workbench/*）；图片一律 fetch → blob URL。
 * 修改后运行 `node --check lib/client.js`。
 */
window.__ModuleLoader__.load({
  id: 'dsh-image-workbench',
  factory: function (require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback } = React

    const API = '/api/image-workbench'
    const MAX_REFS = 10
    const IMAGE_WORKBENCH_TAB_ID = 'dsh-image-workbench'
    const IMAGE_WORKBENCH_TAB_KIND = 'image-workbench'

    const SLOT_DEFS = {
      base: { label: '原图', hint: '要修改 / 换装 / 重绘的原图' },
      character: { label: '角色', hint: '固定人物长相与特征' },
      outfit: { label: '服饰', hint: '服装、配饰参考' },
      pose: { label: '姿势', hint: '动作与构图参考' },
      scene: { label: '场景', hint: '环境、光线与氛围参考' },
      prop: { label: '道具', hint: '道具或静物参考' },
      extra: { label: '补充', hint: '其他参考图' },
    }
    const SLOT_ORDER = ['base', 'character', 'outfit', 'pose', 'scene', 'prop', 'extra']

    const FALLBACK_MODES = {
      free: { id: 'free', label: '自由创作', icon: 'sparkles', goal: '从零开始，自由组合本地库、上传素材', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: [], promptLabel: '画面描述', prompt: '窝在卧室的床上看手机，午后阳光从窗帘缝隙照进来，氛围慵懒放松', button: '直接生成', showStyles: true },
      edit: { id: 'edit', label: '局部修改', icon: 'edit', goal: '只改指定局部内容（背景 / 物件 / 细节），其余保持不变', slots: ['base', 'character', 'extra'], required: ['base'], promptLabel: '修改描述', prompt: '把原图里的背景换成海边日落，人物姿势和服装保持不变', button: '生成编辑图', showStyles: false },
      wardrobe: { id: 'wardrobe', label: '换装', icon: 'shirt', goal: '保持人物长相、姿势与构图，只替换服装', slots: ['base', 'character', 'outfit', 'scene', 'extra'], required: ['base', 'outfit'], promptLabel: '换装要求', prompt: '保持人物长相、姿势、镜头和背景不变，把衣服换成参考图中的服饰，注意服装材质与褶皱自然', button: '换装生成', showStyles: false },
      character: { id: 'character', label: '角色出演', icon: 'user', goal: '固定角色长相与设定，让角色进入新的场景与姿势', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['character'], promptLabel: '画面描述', prompt: '让角色出现在新的场景中，保持角色长相、发型和标志性特征一致，动作自然放松', button: '角色生成', showStyles: true },
      pose: { id: 'pose', label: '姿势复刻', icon: 'pose', goal: '复刻参考图中的动作、构图和镜头，人物与服装按你的设定', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['pose'], promptLabel: '画面描述', prompt: '保持人物长相和服装设定，按姿势参考图中的动作与镜头构图重新绘制，场景氛围保持一致', button: '姿势生成', showStyles: true },
      sheet: { id: 'sheet', label: '设定图 / 三视图', icon: 'layers', goal: '角色 / 服饰 / 道具 / 场景任选一个，生成标准三视图或设定稿', slots: ['character', 'outfit', 'prop', 'scene', 'extra'], requiredAny: ['character', 'outfit', 'prop', 'scene'], promptLabel: '设定图 / 三视图要求', prompt: '生成标准三视图设定图：正面、侧面、背面，中性展示姿态，纯色背景，比例一致，不添加无关场景元素', button: '生成设定图', showStyles: true },
      style: { id: 'style', label: '风格重绘', icon: 'palette', goal: '保持原图主体与构图，只把画面转换成新的画风', slots: ['base', 'character', 'extra'], required: ['base'], promptLabel: '重绘要求', prompt: '保持原图主体、姿势、构图和场景布局不变，只转换画风、笔触与色彩质感，不要增删主要元素', button: '风格重绘', showStyles: true },
    }
    const MODE_ORDER = ['free', 'edit', 'wardrobe', 'character', 'pose', 'sheet']
    const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']
    const ASPECT_LABELS = { '1:1': '方形', '3:4': '竖幅', '4:3': '横幅', '2:3': '长竖幅', '3:2': '长横幅', '9:16': '手机竖屏', '16:9': '宽屏' }
    const RESOLUTIONS = ['1K', '1.5K', '2K']
    const STYLE_GROUP_LABELS = { photo: '摄影', illustration: '插画', threeD: '3D / 手办', stylized: '风格化', utility: '功能' }
    const STYLE_PRESETS = [
      { value: '', label: '不指定（跟随参考图）', prompt: '', group: 'utility' },
      { value: 'photo', label: '写实人像摄影', prompt: '写实人像摄影，自然光线，真实皮肤质感', group: 'photo' },
      { value: 'film', label: '电影感剧照', prompt: '电影感剧照，浅景深，电影级打光', group: 'photo' },
      { value: 'documentary', label: '纪实抓拍', prompt: '纪实摄影抓拍感，自然环境光，真实瞬间，轻微颗粒', group: 'photo' },
      { value: 'studio', label: '时尚棚拍', prompt: '时尚杂志棚拍，干净背景，专业布光，高级质感', group: 'photo' },
      { value: 'anime', label: '日系二次元插画', prompt: '日系二次元插画风格，干净线条，柔和上色', group: 'illustration' },
      { value: 'webtoon', label: '韩系网漫', prompt: '韩系网漫风格，清爽线稿，通透配色，人物精致', group: 'illustration' },
      { value: 'watercolor', label: '水彩手绘', prompt: '水彩手绘插画，透明叠色，纸张纹理，留白呼吸感', group: 'illustration' },
      { value: 'oil', label: '厚涂油画', prompt: '厚涂数字油画，明显笔触，丰富光影层次，油画质感', group: 'illustration' },
      { value: 'guofeng', label: '国风工笔', prompt: '国风工笔与东方幻想，细腻线描，雅致配色，留白构图', group: 'illustration' },
      { value: 'pixel', label: '像素艺术', prompt: '像素艺术，清晰像素格，复古游戏色彩', group: 'illustration' },
      { value: '2.5d', label: '2.5D 游戏立绘', prompt: '2.5D 游戏角色立绘，精致渲染', group: 'threeD' },
      { value: '3d', label: '3D 盲盒 / 黏土', prompt: '3D 盲盒手办质感，圆润黏土材质，柔和棚拍光，细节精致', group: 'threeD' },
      { value: 'cyber', label: '赛博朋克霓虹', prompt: '赛博朋克风格，霓虹灯光，夜景', group: 'stylized' },
      { value: 'dark', label: '暗黑奇幻', prompt: '暗黑奇幻概念艺术，戏剧性光影，厚重氛围，史诗感', group: 'stylized' },
      { value: 'y2k', label: 'Y2K 复古', prompt: 'Y2K 千禧复古风格，高饱和糖果色，金属与光泽质感', group: 'stylized' },
      { value: 'sheet', label: '角色设定图（白底）', prompt: '角色设定图，纯白背景，全身展示', group: 'utility' },
    ]
    const CATS = ['outfits', 'scenes', 'props', 'hairs', 'poses']
    const CAT_LABELS = { characters: '人物素材', outfits: '服饰', scenes: '场景', props: '道具', hairs: '发型', poses: '姿势' }
    const ASSET_TYPES = [
      { id: 'outfitSet', label: '服饰套装', category: 'outfits', hint: '框选多个部件，合成一套服饰素材' },
      { id: 'outfit', label: '服饰单品', category: 'outfits', hint: '单件服装或配饰' },
      { id: 'hair', label: '发型', category: 'hairs', hint: '发型、发色与头饰参考' },
      { id: 'pose', label: '姿势', category: 'poses', hint: '动作、构图与镜头参考' },
      { id: 'scene', label: '场景', category: 'scenes', hint: '环境、光线与氛围参考' },
      { id: 'prop', label: '道具', category: 'props', hint: '道具、静物或配饰' },
    ]
    const LIB_ASSET_TYPES = { outfitSet: '套装', outfit: '单品', hair: '发型', pose: '姿势', scene: '场景', prop: '道具' }
    const LIB_SORT_OPTIONS = [['updated', '最近更新'], ['name', '名称'], ['created', '最近创建'], ['recent', '最近使用']]
    const LIB_PAGE_SIZE = 48

    // ---- 基础工具 -------------------------------------------------------------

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

    function apiGet(path, opts) {
      const init = { cache: 'no-store', credentials: 'same-origin' }
      if (opts && opts.signal) init.signal = opts.signal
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

    // 跨工作区的全局任务状态（仅当前页面生命周期；持久化由 localStorage 中的 jobId 负责）。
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

    function groupLibraryItems(items) {
      const entries = {}
      CATS.forEach(function (c) { entries[c] = [] })
      for (let i = 0; i < (items || []).length; i++) {
        const item = items[i]
        if (!item || !item.category) continue
        if (!entries[item.category]) entries[item.category] = []
        entries[item.category].push(item)
      }
      return entries
    }

    // 受管理的 Blob URL 缓存：引用计数 + LRU + 总字节上限；淘汰时 revokeObjectURL，避免内存泄漏。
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

      return { acquire: acquire, clear: clear }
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
      const [url, setUrl] = useState('')
      useEffect(function () {
        let alive = true
        setUrl('')
        if (!path) return function () { alive = false }
        const lease = appBlobCache.acquire(path, function () { return fetchBlobUrl(path) })
        lease.promise.then(function (u) { if (alive) setUrl(u) }).catch(function () {})
        return function () { alive = false; lease.release() }
      }, [path])
      return url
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

    /**
     * 参考图上传前压缩：最长边限制 2048px，超过 3MB 的图片转 JPEG（保留 PNG 透明图）；
     * 避免 30MB 原图直接变成 base64 占满内存和请求体。
     */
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

    function libraryFilePath(entry, file) {
      const f = file || entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || ''
      return API + '/file?lib=' + encodeURIComponent(entry.category) + '&id=' + encodeURIComponent(entry.id) + '&f=' + encodeURIComponent(f)
    }

    function libraryPath(entry) {
      return libraryFilePath(entry, entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '')
    }

    function libraryKey(entry) {
      return entry.category + ':' + entry.id
    }

    function isImageFile(file) {
      if (!file) return false
      if (file.type && /^image\//.test(file.type)) return true
      return /\.(png|jpe?g|webp|gif)$/i.test(String(file.name || ''))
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

    function historyImagePath(id, index) {
      return API + '/file?h=' + encodeURIComponent(id) + '&i=' + (index || 0)
    }

    function roleRefPath(roleId, refId) {
      return API + '/file?role=' + encodeURIComponent(roleId) + '&ref=' + encodeURIComponent(refId)
    }

    function formatTime(iso) {
      if (!iso) return ''
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return ''
      const now = new Date()
      const sameDay = d.toDateString() === now.toDateString()
      const hh = String(d.getHours()).padStart(2, '0')
      const mm = String(d.getMinutes()).padStart(2, '0')
      if (sameDay) return '今天 ' + hh + ':' + mm
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hh + ':' + mm
    }

    function formatDurationMs(ms) {
      const n = Number(ms)
      if (!Number.isFinite(n) || n <= 0) return ''
      if (n < 1000) return Math.round(n) + 'ms'
      if (n < 60_000) return (n / 1000).toFixed(1) + 's'
      return Math.floor(n / 60_000) + 'm' + Math.round((n % 60_000) / 1000) + 's'
    }

    function resultUsageText(record) {
      if (!record) return ''
      const parts = []
      const duration = formatDurationMs(record.ms)
      if (duration) parts.push('耗时 ' + duration)
      const meta = record.meta && typeof record.meta === 'object' ? record.meta : {}
      const usage = meta.usage
      if (usage && typeof usage === 'object') {
        if (usage.generated_images !== undefined) parts.push('图片 ' + usage.generated_images)
        else if (usage.images !== undefined) parts.push('图片 ' + usage.images)
        if (usage.total_tokens !== undefined) parts.push('Token ' + usage.total_tokens)
        else if (usage.output_tokens !== undefined) parts.push('输出 ' + usage.output_tokens + ' Token')
        else if (usage.output_image_tokens !== undefined) parts.push('图片 Token ' + usage.output_image_tokens)
      } else if (typeof usage === 'string' && usage.trim() !== '') {
        parts.push(usage.trim().slice(0, 36))
      }
      if (meta.requestId) parts.push('请求 ' + String(meta.requestId).slice(0, 12))
      return parts.join(' · ')
    }

    function roleUsageOfRecord(record) {
      const refs = Array.isArray(record && record.refs) ? record.refs : []
      const groups = []
      const map = {}
      refs.forEach(function (ref) {
        if (!ref) return
        const roleId = String(ref.roleId || '')
        const roleName = String(ref.roleName || ref.name || '')
        if (!roleId && !roleName) return
        const key = roleId || roleName
        if (!map[key]) {
          map[key] = { roleId: roleId, roleName: roleName, roleVersion: ref.roleVersion || '', main: false, labels: [] }
          groups.push(map[key])
        }
        const group = map[key]
        if (ref.roleVersion && !group.roleVersion) group.roleVersion = ref.roleVersion
        if (ref.roleMain === true) group.main = true
        const label = String(ref.label || ref.refRole || '参考图')
        if (label && group.labels.indexOf(label) < 0) group.labels.push(label)
      })
      if (groups.length === 1) groups[0].main = true
      return groups
    }

    function roleUsageText(record) {
      const groups = roleUsageOfRecord(record)
      if (!groups.length) return ''
      return '角色：' + groups.map(function (g) {
        const name = g.roleName || g.roleId
        const ver = g.roleVersion ? ' ' + g.roleVersion : ''
        const labels = g.labels.length ? '（' + g.labels.join(' / ') + '）' : ''
        return (g.main ? '主角 ' : '') + name + ver + labels
      }).join('；')
    }

    function baselineRefRoleForPrompt(prompt, mode) {
      const text = String(prompt || '')
      if (mode === 'wardrobe') return '服装'
      if (mode === 'pose') return '姿势'
      if (/三视图|转面板|设定图/.test(text)) return '转面板'
      if (/全身|站姿|立绘/.test(text)) return '全身'
      if (/头像|胸像|半身|特写/.test(text)) return '头像'
      if (/服装|换装|服饰/.test(text)) return '服装'
      return '参考图'
    }

    function baselineDefaultsForPrompt(prompt, mode) {
      const clean = String(prompt || '').replace(/\s+/g, ' ').trim()
      const label = clean ? ('基准 · ' + clean.slice(0, 26)) : '基准参考'
      return {
        refRole: baselineRefRoleForPrompt(clean, mode),
        label: label.slice(0, 80),
      }
    }

    function baselineDefaultsForRecord(record) {
      return baselineDefaultsForPrompt(record && record.prompt, record && record.mode)
    }

    function resultFileExt(record) {
      const rel = record && Array.isArray(record.files) ? record.files[0] : ''
      const m = /\.([a-z0-9]+)(?:\?|$)/i.exec(String(rel || ''))
      return m ? `.${m[1].toLowerCase()}` : '.png'
    }

    function aspectBox(aspect) {
      const parts = String(aspect || '1:1').split(':')
      const w = Number(parts[0]) || 1
      const hgt = Number(parts[1]) || 1
      const max = 22
      if (w >= hgt) return { width: max, height: Math.max(7, Math.round(max * hgt / w)) }
      return { width: Math.max(7, Math.round(max * w / hgt)), height: max }
    }

    function slotLabel(slot) {
      return (SLOT_DEFS[slot] && SLOT_DEFS[slot].label) || slot
    }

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

    function emptySlots() {
      const out = {}
      SLOT_ORDER.forEach(function (s) { out[s] = [] })
      return out
    }

    function activeRefsOf(slots, modeDef) {
      const out = []
      const list = (modeDef && modeDef.slots) || []
      for (let i = 0; i < list.length; i++) {
        const slot = list[i]
        const items = slots[slot] || []
        for (let j = 0; j < items.length; j++) out.push(Object.assign({}, items[j], { role: slot }))
      }
      return out
    }

    function refPayload(ref) {
      const out = {
        type: ref.type,
        role: ref.role || 'extra',
        label: ref.label || ref.name || '',
        description: ref.description || '',
        category: ref.category || '',
        id: ref.id || '',
        file: ref.file || '',
        tmpId: ref.tmpId || '',
        historyId: ref.historyId || '',
        roleId: ref.roleId || '',
        refId: ref.refId || '',
        index: ref.index || 0,
        name: ref.name || '',
      }
      if (ref.roleName) out.roleName = ref.roleName
      if (typeof ref.roleMain === 'boolean') out.roleMain = ref.roleMain
      return out
    }

    // ---- 图标 -----------------------------------------------------------------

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
      refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.4L4 8m0-4v4h4M4 13a8 8 0 0 0 14.6 4.4L20 16m0 4v-4h-4"/>',
      check: '<path d="M5 12l4.5 4.5L19 7"/>',
      trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
      folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
      star: '<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9L12 3z"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
      download: '<path d="M12 4v12m0 0l-4-4m4 4l4-4"/><path d="M4 20h16"/>',
      tasks: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
      expand: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
      send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
      chat: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10z"/><path d="M8 9h8M8 13h5"/>',
    }

    function Icon(props) {
      const name = props && props.name ? props.name : 'image'
      const size = props && props.size ? props.size : 16
      const inner = ICONS[name] || ICONS.image
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        className: props && props.className ? props.className : undefined,
        'aria-hidden': true, style: { flexShrink: 0 },
      }, h('g', { dangerouslySetInnerHTML: { __html: inner } }))
    }

    function Img(props) {
      const url = useBlobUrl(props.path || '')
      const style = Object.assign({}, props.style || {})
      if (!url) {
        return h('div', {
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
      })
    }

    // ---- 配置弹窗 -------------------------------------------------------------

    const PROVIDER_FIELD_LABELS = {
      baseUrl: 'Base URL',
      model: 'Model ID',
      apiKeyEnv: 'API Key 环境变量 / 凭据名',
      timeoutSec: '超时（秒）',
      retry: '失败重试次数',
      concurrency: '并发请求数',
    }
    const PROVIDER_FIELD_HINTS = {
      baseUrl: '接口基础地址；可填官方端点或自定义 / 代理网关地址',
      model: '填写服务商模型 ID，或服务商要求的接入点 / 模型标识',
      apiKeyEnv: 'DSH 凭据存储中的引用名或本地环境变量名',
      timeoutSec: '单次请求超时时间',
      retry: '仅对 429 / 5xx 等可重试错误生效；网络超时可能已扣费',
      concurrency: '多张生成时同时请求的数量',
    }

    function providerDraftConfig(cfg, providerId, desc) {
      const c = cfg || {}
      const pid = providerId || c.activeProvider || 'ark-seedream'
      const p = (c.providers && c.providers[pid]) || {}
      const providerDefaults = (desc && desc.defaults) || {}
      const cap = (desc && desc.capabilities) || {}
      const d = c.defaults || {}
      const configValues = {}
      Object.keys(providerDefaults).forEach(function (k) {
        if (k === 'apiKey') return
        const fallback = providerDefaults[k]
        let value = p[k]
        if (value === undefined || value === null) value = fallback
        configValues[k] = value
      })
      const resolutions = (Array.isArray(cap.resolutions) && cap.resolutions.length) ? cap.resolutions : RESOLUTIONS
      const aspects = (Array.isArray(cap.aspects) && cap.aspects.length) ? cap.aspects : ASPECTS
      const formats = (Array.isArray(cap.outputFormats) && cap.outputFormats.length) ? cap.outputFormats : ['png', 'jpeg']
      const rawBackgrounds = (Array.isArray(cap.backgrounds) && cap.backgrounds.length) ? cap.backgrounds : ['opaque', 'auto']
      const backgrounds = cap.supportsTransparent === false
        ? rawBackgrounds.filter(function (b) { return b !== 'transparent' })
        : rawBackgrounds
      const usableBackgrounds = backgrounds.length ? backgrounds : ['opaque']
      const pick = function (value, list, fallback) { return list.indexOf(value) >= 0 ? value : (list.indexOf(fallback) >= 0 ? fallback : list[0]) }
      const resolution = pick(d.resolution, resolutions, '1K')
      const aspect = pick(d.aspect, aspects, '3:4')
      const outputFormat = pick(d.outputFormat, formats, 'png')
      let background = pick(d.background, usableBackgrounds, 'opaque')
      if (background === 'transparent' && outputFormat !== 'png' && formats.indexOf('png') >= 0) {
        // 透明背景需要 PNG；只在默认生成参数里联动，不改变 Provider 配置。
      }
      return {
        providerId: pid,
        apiKey: '',
        hasKey: !!p.hasKey,
        keySource: p.keySource || 'none',
        keyHint: p.keyHint || '',
        configValues: configValues,
        resolution: resolution,
        aspect: aspect,
        outputFormat: background === 'transparent' && formats.indexOf('png') >= 0 ? 'png' : outputFormat,
        background: background,
        watermark: d.watermark !== false,
        promptMaxChars: d.promptMaxChars || 300,
        compactPrompt: d.compactPrompt !== false,
        agentConfirmBeforeGenerate: d.agentConfirmBeforeGenerate === true,
        safetyIdentifier: d.safetyIdentifier || '',
        clearKey: false,
        probe: false,
      }
    }

    function providerConfigPatch(d, desc) {
      const out = {}
      const defs = (desc && desc.defaults) || {}
      const values = (d && d.configValues) || {}
      Object.keys(values).forEach(function (key) {
        if (key === 'apiKey') return
        const value = values[key]
        if (typeof defs[key] === 'number') {
          const n = Number(value)
          out[key] = Number.isFinite(n) ? n : defs[key]
        } else if (typeof defs[key] === 'boolean') {
          out[key] = !!value
        } else if (defs[key] && typeof defs[key] === 'object') {
          try { out[key] = typeof value === 'string' ? JSON.parse(value) : value } catch (e) { out[key] = defs[key] }
        } else if (typeof value === 'string') {
          out[key] = value
        }
      })
      out.apiKey = d && d.apiKey ? d.apiKey : ''
      return out
    }

    function defaultsPatch(d) {
      return {
        resolution: d.resolution,
        aspect: d.aspect,
        outputFormat: d.outputFormat,
        background: d.background,
        watermark: !!d.watermark,
        promptMaxChars: Number(d.promptMaxChars),
        compactPrompt: !!d.compactPrompt,
        agentConfirmBeforeGenerate: !!d.agentConfirmBeforeGenerate,
        safetyIdentifier: d.safetyIdentifier || '',
      }
    }

    function draftPatch(d, desc) {
      return {
        activeProvider: d.providerId,
        providers: { [d.providerId]: providerConfigPatch(d, desc) },
        defaults: defaultsPatch(d),
        clearKey: !!d.clearKey,
        clearKeyProvider: d.providerId,
      }
    }

    function storageToDraft(info, stats) {
      const s = info || {}
      const overrides = s.overrides || {}
      return {
        root: s.root || s.defaultRoot || '',
        defaultRoot: s.defaultRoot || '',
        libraryDir: overrides.libraryDir || '',
        outputsDir: overrides.outputsDir || '',
        migrate: true,
        current: s,
        stats: stats || null,
      }
    }

    function formatBytes(n) {
      const v = Number(n) || 0
      if (v < 1024) return v + ' B'
      if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB'
      if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB'
      return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB'
    }

    function storageSourceLabel(info) {
      if (!info) return ''
      if (info.source === 'env') return '环境变量 ' + (info.envName || 'DSH_IMAGE_WORKBENCH_DATA_DIR')
      if (info.source === 'pointer') return '自定义位置'
      if (info.source === 'test') return '测试模式'
      return '默认位置'
    }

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

    /** 返回引用稳定的回调，始终调用最新闭包；用于避免父组件状态变化导致子列表无效重渲染。 */
    function useStableCallback(fn) {
      const ref = useRef(fn)
      ref.current = fn
      return useCallback(function () { return ref.current.apply(this, arguments) }, [])
    }

    /** 弹窗无障碍：Esc 关闭、打开时聚焦、Tab 焦点循环、关闭后恢复焦点。 */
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
            .filter(function (el) { return !el.disabled && el.getAttribute('aria-hidden') !== 'true' && el.offsetParent !== null })
        }
        const list = focusables()
        if (list.length) list[0].focus()
        else if (node && typeof node.focus === 'function') node.focus()
        function onKeyDown(ev) {
          if (ev.key === 'Escape') {
            ev.preventDefault()
            if (typeof closeRef.current === 'function') closeRef.current()
            return
          }
          if (ev.key !== 'Tab') return
          const items = focusables()
          if (!items.length) { ev.preventDefault(); return }
          const first = items[0]
          const last = items[items.length - 1]
          if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus() }
          else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus() }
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

    /** 生成前二次确认：预览阶段拿到的 token 与服务端暂存计划绑定，确认时才真正提交任务。 */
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
      const confirm = useCallback(async function () {
        if (busyRef.current || !requestRef.current) return
        const current = requestRef.current
        busyRef.current = true
        setBusy(true)
        setError('')
        try {
          await current.onConfirm(current.confirmToken)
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
          !title ? h('div', { key: 'l', className: 'iwb-prompt-exec-label' }, '实际发送给模型的提示词') : null,
          h('pre', { key: 'p', className: 'iwb-prompt-pre iwb-prompt-exec-pre' }, actual || '（空）'),
          showFull ? h('details', { key: 'd', className: 'iwb-prompt-exec-details' }, [
            h('summary', { key: 's' }, '完整提示词（压缩前）'),
            h('pre', { key: 'f', className: 'iwb-prompt-pre' }, full),
          ]) : null,
        ])
      }))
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

    function GenerateConfirmModal(props) {
      const request = props.request
      const busy = !!props.busy
      const error = props.error || ''
      const dialogRef = useRef(null)
      useDialogA11y(!!request, function () { if (!busy && props.onCancel) props.onCancel() }, dialogRef)
      if (!request) return null
      const preview = request.preview || {}
      const items = Array.isArray(preview.prompts) && preview.prompts.length ? preview.prompts : [preview]
      const refs = Array.isArray(preview.refs) ? preview.refs : (items[0] && Array.isArray(items[0].refs) ? items[0].refs : [])
      const chips = []
      if (preview.provider || preview.model) chips.push((preview.provider || '生图模型') + (preview.model ? ' · ' + preview.model : ''))
      if (preview.aspect) chips.push('画幅 ' + preview.aspect)
      if (preview.resolution) chips.push('分辨率 ' + preview.resolution)
      if (preview.count) chips.push(String(preview.count) + ' 张')
      if (preview.outputFormat) chips.push(String(preview.outputFormat).toUpperCase())
      if (preview.background === 'transparent') chips.push('透明背景')
      else if (preview.background === 'opaque') chips.push('纯色背景')
      if (preview.watermark === false) chips.push('无水印')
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
          h('div', { key: 'prompts', className: 'iwb-confirm-prompts' }, h(PromptExecutionList, {
            prompts: preview.prompts,
            prompt: preview.prompt,
            fullPrompt: preview.fullPrompt,
            apiPrompt: preview.apiPrompt,
            compacted: preview.compacted,
          })),
          h(PromptRefsList, { key: 'refs', refs: refs }),
          error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
          h('div', { key: 'note', className: 'iwb-confirm-note' }, request.note || '确认后会提交任务并调用模型，可能产生费用。'),
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'hint', className: 'iwb-foot-note' }, '提示词与参数已锁定；取消不会发起生成'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onCancel }, busy ? '提交中…' : '取消'),
            h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: props.onConfirm }, [
              busy ? h('span', { key: 's', className: 'iwb-spinner' }) : null,
              busy ? '提交中…' : (request.confirmLabel || '确认并生成'),
            ]),
          ]),
        ]),
      ]))
    }

    function PromptDetailModal(props) {
      const record = props.record
      const dialogRef = useRef(null)
      useDialogA11y(!!record, props.onClose, dialogRef)
      if (!record) return null
      const refs = Array.isArray(record.refs) ? record.refs : []
      const chips = []
      if (record.model) chips.push(record.model)
      if (record.aspect) chips.push('画幅 ' + record.aspect)
      if (record.resolution) chips.push('分辨率 ' + record.resolution)
      chips.push(formatTime(record.updatedAt || record.createdAt))
      const fullPrompt = record.fullPrompt || ''
      const apiPrompt = record.apiPrompt || ''
      return h('div', {
        className: 'iwb-modal-overlay',
        onMouseDown: function (e) { if (e.target === e.currentTarget) props.onClose() },
      }, h('div', {
        className: 'iwb-modal iwb-confirm-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
        'aria-labelledby': 'iwb-prompt-detail-title',
      }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-prompt-detail-title', className: 'iwb-modal-title' }, '本次执行提示词'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, record.prompt || '生成记录'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭提示词', onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body iwb-confirm-body' }, [
          chips.length ? h('div', { key: 'meta', className: 'iwb-confirm-chips' }, chips.map(function (c, i) {
            return h('span', { key: i, className: 'iwb-confirm-chip' }, c)
          })) : null,
          h('div', { key: 'prompts', className: 'iwb-confirm-prompts' }, h(PromptExecutionList, {
            prompt: record.prompt || '',
            requirement: record.requirement || '',
            fullPrompt: fullPrompt,
            apiPrompt: apiPrompt,
            compacted: !!fullPrompt && !!apiPrompt && fullPrompt !== apiPrompt,
          })),
          h(PromptRefsList, { key: 'refs', refs: refs }),
          record.error ? h('div', { key: 'err', className: 'iwb-validation' }, record.error) : null,
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'hint', className: 'iwb-foot-note' }, '实际发送内容以本次执行的提示词为准'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'close', type: 'button', className: 'iwb-btn primary', onClick: props.onClose }, '关闭'),
          ]),
        ]),
      ]))
    }

    function ImageReviewModal(props) {
      const state = props.state || {}
      const record = state.record
      const busy = !!state.busy
      const result = state.result
      const error = state.error || ''
      const dialogRef = useRef(null)
      useDialogA11y(!!record, function () { if (!busy && props.onClose) props.onClose() }, dialogRef)
      if (!record) return null
      const path = record.files && record.files[0] ? historyImagePath(record.id, 0) : ''
      const scores = (result && result.scores) || {}
      const scoreRows = [
        ['画面符合', scores.promptAdherence],
        ['构图', scores.composition],
        ['光线', scores.lighting],
        ['结构 / 人体', scores.anatomy],
        ['画面瑕疵', scores.artifacts],
        ['角色一致', scores.characterConsistency],
        ['风格匹配', scores.styleMatch],
      ]
      const scoreClass = function (n) { return n >= 85 ? 'good' : n >= 70 ? 'warn' : 'bad' }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
      }, h('div', { className: 'iwb-modal iwb-review-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-review-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-review-title', className: 'iwb-modal-title' }, 'AI 评图'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '用 DSH 当前视觉模型检查画面、提示词符合度与角色一致性'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 AI 评图', disabled: busy, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body iwb-review-body' }, [
          h('div', { key: 'left', className: 'iwb-review-media' }, [
            path ? h(Img, { key: 'im', path: path, alt: record.prompt || '生成结果' }) : h('div', { key: 'no', className: 'iwb-empty' }, '没有可评图的图片'),
            h('div', { key: 'p', className: 'iwb-review-prompt' }, record.prompt || '（无提示词）'),
            h('div', { key: 'm', className: 'iwb-foot-hint' }, [record.model, record.aspect, record.resolution].filter(Boolean).join(' · ')),
          ]),
          h('div', { key: 'right', className: 'iwb-review-result' }, [
            busy
              ? h('div', { key: 'busy', className: 'iwb-review-state' }, [h('span', { key: 's', className: 'iwb-spinner' }), h('span', { key: 't' }, '正在看图评审，请稍候…')])
              : error
                ? h('div', { key: 'err', className: 'iwb-review-state bad' }, [
                  h('div', { key: 'm', className: 'iwb-validation' }, error),
                  h('div', { key: 'acts', className: 'iwb-row' }, [
                    h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { if (props.onRun) props.onRun() } }, '重试'),
                    h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: props.onClose }, '关闭'),
                  ]),
                ])
                : result
                  ? h(React.Fragment, { key: 'res' }, [
                    h('div', { key: 'overall', className: cx('iwb-review-overall', scoreClass(result.overall)) }, [
                      h('span', { key: 'n', className: 'iwb-review-score' }, String(result.overall ?? '-')),
                      h('span', { key: 'u', className: 'iwb-review-score-unit' }, '/ 100 综合'),
                      result.model ? h('span', { key: 'm', className: 'iwb-foot-hint' }, result.model) : null,
                    ]),
                    h('div', { key: 'scores', className: 'iwb-review-scores' }, scoreRows.map(function (row) {
                      const n = Number(row[1])
                      const has = Number.isFinite(n)
                      return h('div', { key: row[0], className: 'iwb-review-score-row' }, [
                        h('span', { key: 'l', className: 'iwb-review-score-label' }, row[0]),
                        h('span', { key: 'b', className: 'iwb-review-bar' }, h('span', { className: cx('iwb-review-bar-fill', has && scoreClass(n)), style: { width: (has ? Math.max(0, Math.min(100, n)) : 0) + '%' } })),
                        h('span', { key: 'n', className: 'iwb-review-score-num' }, has ? String(n) : '-'),
                      ])
                    })),
                    result.issues && result.issues.length ? h('div', { key: 'issues', className: 'iwb-review-block' }, [
                      h('div', { key: 't', className: 'iwb-review-block-title' }, '发现的问题'),
                      h('ul', { key: 'list' }, result.issues.map(function (x, i) { return h('li', { key: i }, x) })),
                    ]) : null,
                    result.suggestions && result.suggestions.length ? h('div', { key: 'sugs', className: 'iwb-review-block' }, [
                      h('div', { key: 't', className: 'iwb-review-block-title' }, '修改建议'),
                      h('ul', { key: 'list' }, result.suggestions.map(function (x, i) { return h('li', { key: i }, x) })),
                    ]) : null,
                    result.suggestedPrompt ? h('div', { key: 'sp', className: 'iwb-review-block' }, [
                      h('div', { key: 't', className: 'iwb-review-block-title' }, '建议提示词'),
                      h('pre', { key: 'p', className: 'iwb-role-preview-text' }, result.suggestedPrompt),
                    ]) : null,
                    result.notes ? h('div', { key: 'notes', className: 'iwb-review-notes' }, result.notes) : null,
                    h('div', { key: 'acts', className: 'iwb-review-actions' }, [
                      result.suggestedPrompt && props.onApplyPrompt ? h('button', {
                        key: 'apply', type: 'button', className: 'iwb-btn primary',
                        title: '把建议提示词填入工作台提示词（不会立即生成）',
                        onClick: function () { props.onApplyPrompt(result.suggestedPrompt) },
                      }, '采用建议提示词') : null,
                      h('button', { key: 'again', type: 'button', className: 'iwb-btn', disabled: busy, onClick: function () { if (props.onRun) props.onRun() } }, '重新评图'),
                    ]),
                  ])
                  : h('div', { key: 'idle', className: 'iwb-review-state' }, [
                    h('div', { key: 't' }, '还没有评图结果'),
                    h('button', { key: 'run', type: 'button', className: 'iwb-btn primary', onClick: function () { if (props.onRun) props.onRun() } }, '开始 AI 评图'),
                  ]),
          ]),
        ]),
      ]))
    }

    function ReferenceAnalyzeModal(props) {
      const state = props.state || {}
      const ref = state.ref
      const busy = !!state.busy
      const result = state.result
      const error = state.error || ''
      const saving = !!state.saving
      const dialogRef = useRef(null)
      useDialogA11y(!!ref, function () { if (!busy && !saving && props.onClose) props.onClose() }, dialogRef)
      if (!ref) return null
      const analysis = result || null
      const modeLabel = function (id) {
        const m = FALLBACK_MODES[id]
        return m ? m.label : id
      }
      const styleLabel = function (id) {
        const s = STYLE_PRESETS.find(function (x) { return x.value === id })
        return s ? s.label : id
      }
      const slotLabelText = function (id) {
        return id === 'base' ? '原图' : (SLOT_DEFS[id] && SLOT_DEFS[id].label) || id
      }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && !saving && props.onClose) props.onClose() },
      }, h('div', { className: 'iwb-modal iwb-refanalyze-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-refanalyze-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-refanalyze-title', className: 'iwb-modal-title' }, 'AI 理解参考图'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, ref.name || ref.label || '参考图'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭参考图理解', disabled: busy || saving, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body iwb-refanalyze-body' }, [
          h('div', { key: 'media', className: 'iwb-refanalyze-media' }, ref.path ? h(Img, { path: ref.path, alt: ref.name || ref.label || '' }) : h('div', { className: 'iwb-empty' }, '没有预览图')),
          h('div', { key: 'content', className: 'iwb-refanalyze-content' }, [
            busy
              ? h('div', { key: 'busy', className: 'iwb-review-state' }, [h('span', { key: 's', className: 'iwb-spinner' }), h('span', { key: 't' }, '正在分析画面、风格与可复用信息…')])
              : error
                ? h('div', { key: 'err', className: 'iwb-review-state bad' }, [
                  h('div', { key: 'm', className: 'iwb-validation' }, error),
                  h('div', { key: 'acts', className: 'iwb-row' }, [
                    h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { if (props.onRetry) props.onRetry() } }, '重试'),
                    h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: props.onClose }, '关闭'),
                  ]),
                ])
                : analysis
                  ? h(React.Fragment, { key: 'res' }, [
                    h('div', { key: 'sum', className: 'iwb-refanalyze-summary' }, analysis.summary || '（无摘要）'),
                    analysis.tags && analysis.tags.length ? h('div', { key: 'tags', className: 'iwb-row iwb-refanalyze-tags' }, analysis.tags.map(function (t) { return h('span', { key: t, className: 'iwb-chip' }, t) })) : null,
                    h('div', { key: 'grid', className: 'iwb-refanalyze-grid' }, [
                      ['主体', analysis.subject], ['构图', analysis.composition], ['镜头', analysis.camera], ['光线', analysis.lighting],
                      ['色彩', analysis.color], ['风格', analysis.style], ['服装', analysis.clothing], ['姿态', analysis.pose], ['背景', analysis.background],
                    ].filter(function (x) { return x[1] }).map(function (x) {
                      return h('div', { key: x[0], className: 'iwb-refanalyze-item' }, [
                        h('span', { key: 'l', className: 'iwb-review-score-label' }, x[0]),
                        h('span', { key: 'v' }, x[1]),
                      ])
                    })),
                    analysis.suggestedPrompt ? h('div', { key: 'sp', className: 'iwb-review-block' }, [
                      h('div', { key: 't', className: 'iwb-review-block-title' }, '建议提示词'),
                      h('pre', { key: 'p', className: 'iwb-role-preview-text' }, analysis.suggestedPrompt),
                    ]) : null,
                    h('div', { key: 'meta', className: 'iwb-refanalyze-meta' }, [
                      h('span', { key: 'mode', className: 'iwb-pill' }, '建议模式：' + modeLabel(analysis.suggestedMode)),
                      analysis.suggestedStyle ? h('span', { key: 'style', className: 'iwb-pill' }, '建议画风：' + styleLabel(analysis.suggestedStyle)) : null,
                      h('span', { key: 'slot', className: 'iwb-pill' }, '建议槽位：' + slotLabelText(analysis.suggestedSlot)),
                    ]),
                    h('div', { key: 'acts', className: 'iwb-review-actions' }, [
                      analysis.suggestedPrompt && props.onApplyPrompt ? h('button', {
                        key: 'prompt', type: 'button', className: 'iwb-btn primary',
                        onClick: function () { props.onApplyPrompt(analysis) },
                      }, '填入提示词') : null,
                      props.onApplySettings ? h('button', {
                        key: 'settings', type: 'button', className: 'iwb-btn',
                        onClick: function () { props.onApplySettings(analysis) },
                      }, '应用模式 / 画风') : null,
                      analysis.saveAs && props.onSaveAsset ? h('button', {
                        key: 'save', type: 'button', className: 'iwb-btn', disabled: saving,
                        onClick: function () { props.onSaveAsset(analysis.saveAs) },
                      }, saving ? '保存中…' : '保存为' + (CAT_LABELS[analysis.saveAs.category] || '素材')) : null,
                      h('button', { key: 'again', type: 'button', className: 'iwb-btn', disabled: busy || saving, onClick: function () { if (props.onRetry) props.onRetry() } }, '重新分析'),
                    ]),
                  ])
                  : h('div', { key: 'idle', className: 'iwb-review-state' }, [
                    h('div', { key: 't' }, '还没有分析结果'),
                    h('button', { key: 'run', type: 'button', className: 'iwb-btn primary', onClick: function () { if (props.onRetry) props.onRetry() } }, '开始分析'),
                  ]),
          ]),
        ]),
      ]))
    }

    function ProjectManagerModal(props) {
      const open = !!props.open
      const projects = Array.isArray(props.projects) ? props.projects : []
      const activeId = props.activeId || ''
      const dialogRef = useRef(null)
      const [selectedId, setSelectedId] = useState('')
      const [draft, setDraft] = useState(null)
      const [newMode, setNewMode] = useState(false)
      const [busy, setBusy] = useState('')
      const [error, setError] = useState('')
      const [deleteArmed, setDeleteArmed] = useState(false)
      const [shotDraft, setShotDraft] = useState({ title: '', description: '', prompt: '', mode: 'free', aspect: '', resolution: '', style: '', requirement: '' })
      useDialogA11y(open, function () { if (!busy) props.onClose && props.onClose() }, dialogRef)
      useEffect(function () {
        if (!open) return
        setError('')
        setDeleteArmed(false)
        setNewMode(false)
        const target = projects.find(function (p) { return p.id === activeId }) || projects[0] || null
        if (target) {
          setSelectedId(target.id)
          setDraft(projectDraftOf(target))
        } else {
          setSelectedId('')
          setDraft(emptyProjectDraft())
          setNewMode(true)
        }
      }, [open])
      if (!open) return null
      const current = projects.find(function (p) { return p.id === selectedId }) || null
      const d = draft || emptyProjectDraft()
      const update = function (key, value) { setDraft(function (prev) { return Object.assign({}, prev || emptyProjectDraft(), { [key]: value }) }) }
      const refresh = function (nextItems, focusProject) {
        if (props.onChanged) props.onChanged(nextItems || [], focusProject || null)
      }
      async function saveProject() {
        if (busy) return
        if (!String(d.name || '').trim()) { setError('项目名称不能为空'); return }
        setBusy('save'); setError('')
        try {
          const body = projectPayloadOf(d)
          const r = selectedId && !newMode
            ? await apiPut('/projects/' + encodeURIComponent(selectedId), body)
            : await apiPost('/projects', body)
          const saved = r && r.project
          if (saved) {
            setSelectedId(saved.id)
            setNewMode(false)
            setDraft(projectDraftOf(saved))
            refresh(r.items || [], null)
            if (props.toast) props.toast('已保存项目「' + saved.name + '」', 'success')
          }
        } catch (e) { setError('保存失败：' + String(e.message || e)) } finally { setBusy('') }
      }
      async function activateProject(project) {
        if (!project || !props.onSelect) return
        props.onSelect(project.id)
        if (props.toast) props.toast('已切换到项目「' + project.name + '」', 'success')
      }
      async function deleteCurrent() {
        if (!current || busy) return
        if (!deleteArmed) { setDeleteArmed(true); return }
        setDeleteArmed(false); setBusy('delete'); setError('')
        try {
          const r = await apiDelete('/projects/' + encodeURIComponent(current.id))
          if (props.onDelete) props.onDelete(current.id)
          refresh(r.items || [], null)
          const next = (r.items || [])[0] || null
          if (next) { setSelectedId(next.id); setDraft(projectDraftOf(next)); setNewMode(false) }
          else { setSelectedId(''); setDraft(emptyProjectDraft()); setNewMode(true) }
          if (props.toast) props.toast('已删除项目「' + current.name + '」', 'info')
        } catch (e) { setError('删除失败：' + String(e.message || e)) } finally { setBusy('') }
      }
      async function addShot() {
        if (!current || busy) return
        if (!String(shotDraft.title || shotDraft.prompt || shotDraft.description || '').trim()) { setError('镜头至少需要标题、描述或提示词'); return }
        setBusy('shot'); setError('')
        try {
          const r = await apiPost('/projects/' + encodeURIComponent(current.id) + '/shots', { shots: [shotDraft] })
          if (r && r.project) {
            setDraft(projectDraftOf(r.project))
            refresh(props.projects, r.project)
            setShotDraft({ title: '', description: '', prompt: '', mode: 'free', aspect: '', resolution: '', style: '', requirement: '' })
            if (props.toast) props.toast('已添加镜头', 'success')
          }
        } catch (e) { setError('添加镜头失败：' + String(e.message || e)) } finally { setBusy('') }
      }
      async function removeShot(shot) {
        if (!current || !shot || busy) return
        setBusy('shot:' + shot.id); setError('')
        try {
          const r = await apiDelete('/projects/' + encodeURIComponent(current.id) + '/shots/' + encodeURIComponent(shot.id))
          if (r && r.project) { setDraft(projectDraftOf(r.project)); refresh(props.projects, r.project) }
        } catch (e) { setError('删除镜头失败：' + String(e.message || e)) } finally { setBusy('') }
      }
      const field = function (key, label, opts) {
        const o = opts || {}
        return h('label', { key: key, className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, label),
          o.multiline
            ? h('textarea', { className: 'iwb-textarea', rows: o.rows || 2, value: d[key] || '', placeholder: o.placeholder || '', onChange: function (e) { update(key, e.target.value) } })
            : h('input', { type: 'text', className: 'iwb-input', value: d[key] || '', placeholder: o.placeholder || '', onChange: function (e) { update(key, e.target.value) } }),
        ])
      }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
      }, h('div', { className: 'iwb-modal iwb-project-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-project-title', className: 'iwb-modal-title' }, '创作项目与 Style Bible'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '项目风格会自动加入提示词，并供 AI 助手与 DSH Agent 读取；分镜镜头可在此管理'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭项目', disabled: !!busy, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body iwb-project-body' }, [
          h('div', { key: 'left', className: 'iwb-project-list' }, [
            h('div', { key: 'head', className: 'iwb-row iwb-project-list-head' }, [
              h('span', { key: 't', className: 'iwb-field-label' }, '项目'),
              h('button', {
                key: 'new', type: 'button', className: 'iwb-btn tiny',
                onClick: function () { setNewMode(true); setSelectedId(''); setDraft(emptyProjectDraft()); setDeleteArmed(false); setError('') },
              }, '＋ 新建'),
            ]),
            projects.length === 0 ? h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有项目，新建一个保存风格圣经。') : null,
            projects.map(function (p) {
              return h('button', {
                key: p.id, type: 'button',
                className: cx('iwb-project-item', p.id === selectedId && !newMode && 'active'),
                onClick: function () {
                  setNewMode(false); setSelectedId(p.id); setDraft(projectDraftOf(p)); setDeleteArmed(false); setError('')
                },
              }, [
                h('span', { key: 'n', className: 'iwb-project-item-name' }, p.name || '未命名项目'),
                h('span', { key: 'm', className: 'iwb-project-item-meta' }, (p.shots ? p.shots.length + ' 镜头' : '0 镜头') + (p.id === activeId ? ' · 当前' : '')),
              ])
            }),
          ]),
          h('div', { key: 'right', className: 'iwb-project-editor' }, [
            error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
            h('div', { key: 'core', className: 'iwb-project-grid' }, [
              field('name', '项目名称', { placeholder: '例如：雨夜侦探分镜' }),
              field('brief', '项目目标 / 简介', { multiline: true, rows: 2, placeholder: '这组图要表达什么、使用场景、交付目标' }),
              field('styleKeywords', '风格关键词', { placeholder: '例如：电影感、暗调、雨夜霓虹、胶片颗粒' }),
              field('palette', '配色', { placeholder: '例如：青蓝 + 暖橙点缀' }),
              field('lighting', '光线', { placeholder: '例如：低调侧逆光、湿润地面反光' }),
              field('camera', '镜头', { placeholder: '例如：35mm、浅景深、低机位' }),
              field('composition', '构图', { placeholder: '例如：留白、中心对称、电影宽银幕' }),
              field('avoid', '避免项', { placeholder: '例如：不要文字、不要卡通渲染、不要过曝' }),
              field('notes', '备注 / 验收偏好', { multiline: true, rows: 2, placeholder: '角色、道具、场景连续性等长期要求' }),
            ]),
            h('div', { key: 'actions', className: 'iwb-project-actions' }, [
              h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: !!busy, onClick: saveProject }, busy === 'save' ? '保存中…' : (newMode ? '创建项目' : '保存项目')),
              current && !newMode ? h('button', {
                key: 'act', type: 'button', className: cx('iwb-btn', current.id === activeId && 'active'),
                disabled: current.id === activeId || !!busy,
                onClick: function () { activateProject(current) },
              }, current.id === activeId ? '当前项目' : '设为当前项目') : null,
              current && !newMode ? h('button', {
                key: 'del', type: 'button', className: cx('iwb-btn danger', deleteArmed && 'confirm'),
                disabled: !!busy, onClick: deleteCurrent,
              }, deleteArmed ? '确认删除项目' : '删除') : null,
            ]),
            current && !newMode ? h('div', { key: 'shots', className: 'iwb-project-shots' }, [
              h('div', { key: 'head', className: 'iwb-row iwb-project-shots-head' }, [
                h('span', { key: 't', className: 'iwb-field-label' }, '分镜 / 镜头清单（' + (current.shots ? current.shots.length : 0) + '）'),
                h('span', { key: 'h', className: 'iwb-foot-hint' }, '点「应用」把镜头载入工作台；也可让 DSH Agent 用 storyboard_manage 管理'),
              ]),
              (current.shots || []).length ? h('div', { key: 'list', className: 'iwb-project-shot-list' }, current.shots.map(function (shot, i) {
                return h('div', { key: shot.id, className: 'iwb-project-shot' }, [
                  h('div', { key: 'main', className: 'iwb-project-shot-main' }, [
                    h('div', { key: 't', className: 'iwb-project-shot-title' }, (i + 1) + '. ' + (shot.title || '未命名镜头')),
                    h('div', { key: 'p', className: 'iwb-project-shot-prompt' }, shot.prompt || shot.description || '（无提示词）'),
                    h('div', { key: 'm', className: 'iwb-project-item-meta' }, [shot.mode || 'free', shot.style || '', shot.aspect || '', shot.status || 'planned', shot.historyId ? '结果 ' + String(shot.historyId).slice(-8) : ''].filter(Boolean).join(' · ')),
                  ]),
                  h('div', { key: 'acts', className: 'iwb-project-shot-actions' }, [
                    h('button', {
                      key: 'apply', type: 'button', className: 'iwb-btn tiny primary',
                      onClick: function () { if (props.onApplyShot) { props.onApplyShot(current, shot); if (props.onClose) props.onClose() } },
                    }, '应用'),
                    h('button', {
                      key: 'del', type: 'button', className: 'iwb-btn tiny danger', disabled: !!busy,
                      onClick: function () { removeShot(shot) },
                    }, busy === 'shot:' + shot.id ? '…' : '×'),
                  ]),
                ])
              })) : h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有镜头。添加一个，或让 DSH Agent 按 iwb-storyboard 技能生成分镜清单。'),
              h('div', { key: 'add', className: 'iwb-project-shot-add' }, [
                h('input', { key: 'title', type: 'text', className: 'iwb-input', placeholder: '镜头标题，例如：雨夜街角相遇', value: shotDraft.title, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { title: e.target.value }) }) } }),
                h('textarea', { key: 'prompt', className: 'iwb-textarea', rows: 2, placeholder: '镜头提示词 / 画面描述', value: shotDraft.prompt, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { prompt: e.target.value }) }) } }),
                h('div', { key: 'row', className: 'iwb-project-shot-row' }, [
                  h('select', { key: 'mode', className: 'iwb-input', value: shotDraft.mode, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { mode: e.target.value }) }) } }, MODE_ORDER.map(function (m) {
                    return h('option', { key: m, value: m }, (FALLBACK_MODES[m] && FALLBACK_MODES[m].label) || m)
                  })),
                  h('select', { key: 'aspect', className: 'iwb-input', value: shotDraft.aspect, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { aspect: e.target.value }) }) } }, [h('option', { key: '', value: '' }, '默认画幅')].concat(ASPECTS.map(function (a) { return h('option', { key: a, value: a }, a) }))),
                  h('select', { key: 'style', className: 'iwb-input', value: shotDraft.style, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { style: e.target.value }) }) } }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS)),
                ]),
                h('button', { key: 'add', type: 'button', className: 'iwb-btn tiny', disabled: !!busy, onClick: addShot }, busy === 'shot' ? '添加中…' : '＋ 添加镜头'),
              ]),
            ]) : null,
          ]),
        ]),
      ]))
    }

    function projectDraftOf(project) {
      const p = project || {}
      return {
        name: p.name || '', brief: p.brief || '', styleKeywords: p.styleKeywords || '', palette: p.palette || '',
        lighting: p.lighting || '', camera: p.camera || '', composition: p.composition || '', avoid: p.avoid || '', notes: p.notes || '',
      }
    }

    function emptyProjectDraft() {
      return { name: '', brief: '', styleKeywords: '', palette: '', lighting: '', camera: '', composition: '', avoid: '', notes: '' }
    }

    function projectPayloadOf(draft) {
      const d = draft || {}
      const out = {}
      ;['name', 'brief', 'styleKeywords', 'palette', 'lighting', 'camera', 'composition', 'avoid', 'notes'].forEach(function (k) {
        if (typeof d[k] === 'string') out[k] = d[k]
      })
      return out
    }

    function ConfigModal(props) {
      const open = props.open
      const onClose = props.onClose
      const onSaved = props.onSaved
      const toast = props.toast
      const [draft, setDraft] = useState(null)
      const [providerList, setProviderList] = useState([])
      const [providerDrafts, setProviderDrafts] = useState({})
      const [saving, setSaving] = useState(false)
      const [testing, setTesting] = useState(false)
      const [result, setResult] = useState(null)
      const [loadError, setLoadError] = useState('')
      const [storageDraft, setStorageDraft] = useState(null)
      const [storageSaving, setStorageSaving] = useState(false)
      const [storageResult, setStorageResult] = useState(null)
      const [cleanupBusy, setCleanupBusy] = useState('')
      const [cleanupArmed, setCleanupArmed] = useState(false)
      const [backupBusy, setBackupBusy] = useState(false)
      const [importBusy, setImportBusy] = useState(false)
      const dialogRef = useRef(null)
      const backupInputRef = useRef(null)
      const onStorageSaved = props.onStorageSaved

      useDialogA11y(open, onClose, dialogRef)

      function applyConfigResponse(r, keepId) {
        const list = Array.isArray(r && r.providers) && r.providers.length ? r.providers : providerList
        const cfg = (r && r.config) || {}
        const fallbackId = (list[0] && list[0].id) || 'ark-seedream'
        const activeId = keepId && cfg.providers && cfg.providers[keepId] ? keepId : (cfg.activeProvider || fallbackId)
        const drafts = {}
        for (const p of list) {
          if (p && p.id) drafts[p.id] = providerDraftConfig(cfg, p.id, p)
        }
        const activeDesc = list.find(function (p) { return p && p.id === activeId }) || null
        if (!drafts[activeId]) drafts[activeId] = providerDraftConfig(cfg, activeId, activeDesc)
        if (list.length) setProviderList(list)
        setProviderDrafts(drafts)
        setDraft(function (prev) { return Object.assign({}, drafts[activeId], { probe: prev ? !!prev.probe : false }) })
      }

      function allDraftsNow() {
        const map = Object.assign({}, providerDrafts)
        if (draft) map[draft.providerId] = draft
        return map
      }

      useEffect(function () {
        if (!open) return
        let alive = true
        setResult(null)
        setLoadError('')
        setDraft(null)
        setStorageDraft(null)
        setStorageResult(null)
        setCleanupArmed(false)
        setProviderList([])
        setProviderDrafts({})
        apiGet('/config').then(function (r) {
          if (alive) applyConfigResponse(r, null)
        }).catch(function (e) {
          if (alive) setLoadError(String(e.message || e))
        })
        apiGet('/storage').then(function (r) {
          if (alive) setStorageDraft(storageToDraft(r && r.storage, r && r.stats))
        }).catch(function (e) {
          if (alive) setStorageResult({ ok: false, message: '读取存储位置失败：' + String(e.message || e) })
        })
        return function () { alive = false }
      }, [open])

      if (!open) return null

      function update(key, value) {
        setDraft(function (prev) {
          if (!prev) return prev
          const next = Object.assign({}, prev, { [key]: value })
          setProviderDrafts(function (map) { return Object.assign({}, map, { [next.providerId]: next }) })
          return next
        })
      }

      function updateConfigValue(key, value) {
        setDraft(function (prev) {
          if (!prev) return prev
          const values = Object.assign({}, prev.configValues || {}, { [key]: value })
          const next = Object.assign({}, prev, { configValues: values })
          setProviderDrafts(function (map) { return Object.assign({}, map, { [next.providerId]: next }) })
          return next
        })
      }

      function switchProvider(providerId) {
        if (!providerId || (draft && draft.providerId === providerId)) return
        const map = allDraftsNow()
        setProviderDrafts(map)
        if (map[providerId]) setDraft(map[providerId])
        setResult(null)
      }

      async function save() {
        if (!draft || saving) return
        setSaving(true)
        setResult(null)
        try {
          const all = allDraftsNow()
          const providers = {}
          for (const [id, d] of Object.entries(all)) {
            const desc = (providerList || []).find(function (p) { return p && p.id === id }) || null
            providers[id] = providerConfigPatch(d, desc)
          }
          const payload = {
            activeProvider: draft.providerId,
            providers: providers,
            defaults: defaultsPatch(draft),
            clearKey: !!draft.clearKey,
            clearKeyProvider: draft.providerId,
          }
          const r = await apiPost('/config', payload)
          applyConfigResponse(r, draft.providerId)
          if (onSaved && r && r.config) onSaved(r.config)
          toast('模型配置已保存', 'success')
        } catch (e) {
          setResult({ ok: false, message: String(e.message || e) })
        } finally { setSaving(false) }
      }

      async function validate(probe) {
        if (!draft || testing) return
        setTesting(true)
        setResult(null)
        try {
          const r = await apiPost('/config/test', { patch: draftPatch(draft, currentProvider), probe: !!probe })
          setResult(r)
        } catch (e) {
          setResult({ ok: false, message: String(e.message || e) })
        } finally { setTesting(false) }
      }

      function updateStorage(key, value) {
        setStorageDraft(function (prev) { return prev ? Object.assign({}, prev, { [key]: value }) : prev })
      }

      function resetStorageDefaults() {
        setStorageDraft(function (prev) {
          if (!prev) return prev
          return Object.assign({}, prev, { root: prev.defaultRoot || '', libraryDir: '', outputsDir: '' })
        })
        setStorageResult(null)
      }

      async function saveStorage() {
        if (!storageDraft || storageSaving || !storageDraft.current || !storageDraft.current.controllable) return
        setStorageSaving(true)
        setStorageResult(null)
        try {
          const r = await apiPost('/storage', {
            root: storageDraft.root,
            libraryDir: storageDraft.libraryDir,
            outputsDir: storageDraft.outputsDir,
            migrate: !!storageDraft.migrate,
          })
          setStorageDraft(storageToDraft(r && r.storage, r && r.stats))
          setCleanupArmed(false)
          const migrated = (r && Array.isArray(r.migrated)) ? r.migrated.length : 0
          const warns = (r && Array.isArray(r.warnings) && r.warnings.length) ? ('；警告：' + r.warnings.join('；')) : ''
          setStorageResult({ ok: true, message: (migrated > 0 ? ('存储位置已更新，已安全迁移 ' + migrated + ' 项数据') : '存储位置已更新') + warns })
          try {
            const fresh = await apiGet('/config')
            if (fresh && fresh.config) applyConfigResponse(fresh, draft ? draft.providerId : null)
          } catch { /* 存储已切换；配置读取失败不阻塞提示 */ }
          if (onStorageSaved) onStorageSaved(r)
          toast('存储位置已更新', 'success')
        } catch (e) {
          setStorageResult({ ok: false, message: String(e.message || e) })
        } finally { setStorageSaving(false) }
      }

      async function runCleanup(mode) {
        if (cleanupBusy) return
        setCleanupBusy(mode)
        setStorageResult(null)
        try {
          const r = await apiPost('/maintenance/cleanup', { mode: mode })
          setStorageDraft(function (prev) { return prev ? Object.assign({}, prev, { stats: (r && r.stats) || prev.stats }) : prev })
          const removed = (r && r.removedEntries) || 0
          const freed = (r && r.freedBytes) || 0
          setStorageResult({
            ok: true,
            message: (mode === 'all' ? '已清空回收站' : '已清理过期文件') + '：移除 ' + removed + ' 项，释放 ' + formatBytes(freed),
          })
          toast(mode === 'all' ? '回收站已清空' : '过期文件已清理', 'success')
        } catch (e) {
          setStorageResult({ ok: false, message: '清理失败：' + String(e.message || e) })
        } finally { setCleanupBusy('') }
      }

      async function importBackupFile(file) {
        if (!file || importBusy) return
        if (file.size > 256 * 1024 * 1024) {
          setStorageResult({ ok: false, message: '备份文件不能超过 256MB' })
          return
        }
        setImportBusy(true)
        setStorageResult(null)
        try {
          const res = await fetch(API + '/backup/import', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/zip' },
            body: file,
          })
          let data = null
          try { data = await res.json() } catch (e) { data = null }
          if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status))
          if (data && data.stats) setStorageDraft(function (prev) { return prev ? Object.assign({}, prev, { stats: data.stats }) : prev })
          if (data && data.config && Array.isArray(data.providers)) applyConfigResponse({ config: data.config, providers: data.providers }, null)
          setStorageResult({
            ok: true,
            message: '备份导入完成：角色 ' + (data.rolesImported || 0) + ' 个，素材 ' + (data.libraryImported || 0) + ' 个'
              + (data.outputsImported ? '；图片 ' + data.outputsImported + ' 张' : '')
              + (data.historyImported ? '；历史 ' + data.historyImported + ' 条' : '')
              + (data.tasksImported ? '；任务 ' + data.tasksImported + ' 条' : '')
              + (data.configImported ? '；配置已恢复（已有 API Key 保持不变）' : ''),
          })
          toast('备份已导入', 'success')
          if (onStorageSaved) onStorageSaved(data)
        } catch (e) {
          setStorageResult({ ok: false, message: '导入备份失败：' + String(e.message || e) })
        } finally { setImportBusy(false) }
      }

      async function exportBackup(full) {
        if (backupBusy) return
        setBackupBusy(true)
        setStorageResult(null)
        try {
          const res = await fetch(API + '/backup/export' + (full ? '?full=1' : ''), { credentials: 'same-origin' })
          if (!res.ok) {
            let message = 'HTTP ' + res.status
            try {
              const data = await res.json()
              if (data && data.error) message = data.error
            } catch (e) { /* ignore */ }
            throw new Error(message)
          }
          const blob = await res.blob()
          const disp = res.headers.get('content-disposition') || ''
          const match = /filename="([^"]+)"/.exec(disp)
          const filename = match ? match[1] : ('dsh-image-workbench-backup-' + Date.now() + '.zip')
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = url
          link.download = filename
          document.body.appendChild(link)
          link.click()
          link.remove()
          setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 10000)
          setStorageResult({ ok: true, message: (full ? '完整备份' : '备份') + '已导出：' + filename + '（' + formatBytes(blob.size) + '）' })
        } catch (e) {
          setStorageResult({ ok: false, message: '导出备份失败：' + String(e.message || e) })
        } finally { setBackupBusy(false) }
      }

      const currentProvider = (providerList || []).find(function (p) { return p.id === (draft && draft.providerId) }) || {
        id: draft && draft.providerId ? draft.providerId : '',
        label: draft && draft.providerId ? draft.providerId : 'Provider',
        description: '',
        capabilities: {},
        defaults: {},
        limits: {},
      }
      const providerDefaults = (currentProvider && currentProvider.defaults) || {}
      const providerConfigKeys = Object.keys(providerDefaults).filter(function (k) { return k !== 'apiKey' })
      const basicProviderKeys = providerConfigKeys.filter(function (k) {
        return typeof providerDefaults[k] === 'string' && k !== 'baseUrl' && k !== 'apiKeyEnv'
      })
      const advancedProviderKeys = providerConfigKeys.filter(function (k) { return basicProviderKeys.indexOf(k) < 0 })
      const cap = (currentProvider && currentProvider.capabilities) || {}
      const capResolutions = (Array.isArray(cap.resolutions) && cap.resolutions.length) ? cap.resolutions : RESOLUTIONS
      const capAspects = (Array.isArray(cap.aspects) && cap.aspects.length) ? cap.aspects : ASPECTS
      const capFormats = (Array.isArray(cap.outputFormats) && cap.outputFormats.length) ? cap.outputFormats : ['png', 'jpeg']
      const capBackgroundsRaw = (Array.isArray(cap.backgrounds) && cap.backgrounds.length) ? cap.backgrounds : ['opaque', 'transparent', 'auto']
      const capBackgrounds = cap.supportsTransparent === false
        ? capBackgroundsRaw.filter(function (b) { return b !== 'transparent' })
        : capBackgroundsRaw
      const usableBackgrounds = capBackgrounds.length ? capBackgrounds : ['opaque']
      const apiKeyEnvName = (draft && draft.configValues && draft.configValues.apiKeyEnv) || providerDefaults.apiKeyEnv || 'ARK_API_KEY'

      function renderProviderField(key) {
        if (!draft) return null
        const defVal = providerDefaults[key]
        const value = (draft.configValues && draft.configValues[key] !== undefined) ? draft.configValues[key] : defVal
        const lim = (currentProvider.limits && currentProvider.limits[key]) || {}
        const label = PROVIDER_FIELD_LABELS[key] || key
        const hint = PROVIDER_FIELD_HINTS[key] || ''
        if (typeof defVal === 'number') {
          return h(Field, { key: key, label: label, hint: hint },
            h('input', {
              type: 'number', min: lim.min, max: lim.max, step: lim.step || 1, className: 'iwb-input',
              value: value === undefined || value === null ? '' : value,
              onChange: function (e) { updateConfigValue(key, e.target.value) },
            }))
        }
        if (typeof defVal === 'boolean') {
          return h(Field, { key: key, label: label, hint: hint },
            h('select', { className: 'iwb-input', value: value ? '1' : '0', onChange: function (e) { updateConfigValue(key, e.target.value === '1') } },
              [['1', '开启'], ['0', '关闭']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) })))
        }
        if (defVal && typeof defVal === 'object') {
          const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
          return h(Field, { key: key, label: label, hint: hint || 'JSON 配置' },
            h('textarea', { className: 'iwb-textarea', rows: 2, value: text, onChange: function (e) { updateConfigValue(key, e.target.value) } }))
        }
        return h(Field, { key: key, label: label, hint: hint },
          h('input', {
            type: 'text', className: 'iwb-input',
            value: value === undefined || value === null ? '' : String(value),
            onChange: function (e) { updateConfigValue(key, e.target.value) },
          }))
      }

      const body = !draft
        ? h('div', { className: 'iwb-modal-loading' }, loadError || '读取配置中…')
        : h('div', { className: 'iwb-modal-body' }, [
          providerList.length > 1 ? h(Field, { key: 'provider-select', label: '当前生图 Provider', hint: '切换后保存即成为创作台默认使用的 Provider；每个 Provider 的配置独立保存' },
            h('select', {
              className: 'iwb-input', value: draft.providerId,
              onChange: function (e) { switchProvider(e.target.value) },
            }, providerList.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))) : null,
          h('div', { key: 'provider', className: 'iwb-provider-card' }, [
            h('div', { key: 'ic', className: 'iwb-provider-icon' }, h(Icon, { name: 'sparkles', size: 18 })),
            h('div', { key: 'tx' }, [
              h('div', { key: 't', className: 'iwb-provider-title' }, currentProvider.label || draft.providerId),
              h('div', { key: 'd', className: 'iwb-provider-desc' }, currentProvider.description || '通过统一 Provider 接口接入生图模型。'),
            ]),
          ]),
          h('div', { key: 'grid', className: 'iwb-config-grid iwb-config-grid-basic' }, [
            h(Field, { key: 'key', label: 'API Key', hint: draft.keySource === 'dsh-credentials'
              ? `当前使用 DSH 凭据存储 ${apiKeyEnvName}（${draft.keyHint}）；填写新 Key 会写入 DSH 凭据存储`
              : draft.keySource === 'env'
                ? `当前读取环境变量 ${apiKeyEnvName}（${draft.keyHint}）；填写 Key 会保存到 DSH 凭据存储或本地配置`
                : (draft.hasKey ? `已保存 ${draft.keyHint}，留空保持不变；输入新 Key 会覆盖` : `填写对应服务商的 API Key，或设置环境变量 ${apiKeyEnvName}`) },
              h('input', {
                type: 'password', autoComplete: 'off', className: 'iwb-input',
                value: draft.apiKey, disabled: !!draft.clearKey,
                placeholder: draft.hasKey ? '留空保持不变' : ('输入 ' + (currentProvider.label || 'Provider') + ' API Key'),
                onChange: function (e) { update('apiKey', e.target.value) },
              })),
            h('label', { key: 'clear', className: 'iwb-check-row' }, [
              h('input', { key: 'i', type: 'checkbox', checked: !!draft.clearKey, onChange: function (e) { update('clearKey', e.target.checked) } }),
              h('span', { key: 't' }, '清除已保存的 API Key'),
            ]),
          ].concat(basicProviderKeys.map(function (k) { return renderProviderField(k) }))),
          h('details', { key: 'adv-conn', className: 'iwb-config-section' }, [
            h('summary', { key: 's' }, '高级连接设置'),
            h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, advancedProviderKeys.length
              ? advancedProviderKeys.map(function (k) { return renderProviderField(k) })
              : [h('div', { key: 'none', className: 'iwb-foot-note' }, '当前 Provider 没有额外连接设置')]),
          ]),
          h('details', { key: 'adv-gen', className: 'iwb-config-section' }, [
            h('summary', { key: 's' }, '默认生成参数'),
            h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, [
              h(Field, { key: 'res', label: '默认分辨率' },
                h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { update('resolution', e.target.value) } },
                  capResolutions.map(function (r) { return h('option', { key: r, value: r }, r) }))),
              h(Field, { key: 'asp', label: '默认画幅' },
                h('div', { className: 'iwb-aspect-grid' }, capAspects.map(function (a) {
                  const box = aspectBox(a)
                  return h('button', {
                    key: a, type: 'button',
                    className: cx('iwb-aspect-btn', draft.aspect === a && 'active'),
                    'aria-pressed': draft.aspect === a,
                    title: a + ' · ' + (ASPECT_LABELS[a] || a),
                    onClick: function () { update('aspect', a) },
                  }, [
                    h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
                      h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
                    h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
                  ])
                }))),
              h(Field, { key: 'fmt', label: '输出格式' },
                h('select', { className: 'iwb-input', value: draft.outputFormat, onChange: function (e) { update('outputFormat', e.target.value) } },
                  capFormats.map(function (f) { return h('option', { key: f, value: f }, String(f).toUpperCase()) }))),
              h(Field, { key: 'bg', label: '背景类型', hint: '透明背景必须使用 PNG；是否支持取决于当前 Provider' },
                h('select', { className: 'iwb-input', value: draft.background, onChange: function (e) { update('background', e.target.value) } },
                  usableBackgrounds.map(function (b) {
                    const label = b === 'transparent' ? '透明背景' : b === 'auto' ? '自动判断' : '不透明背景'
                    return h('option', { key: b, value: b }, label)
                  }))),
              h(Field, { key: 'watermark', label: '水印' },
                h('select', { className: 'iwb-input', value: draft.watermark ? '1' : '0', onChange: function (e) { update('watermark', e.target.value === '1') } },
                  [['1', '添加水印'], ['0', '不添加水印']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
              h(Field, { key: 'maxc', label: '实际提示词上限（字）', hint: '完整提示词超出时自动压缩为精简版发送' },
                h('input', { type: 'number', min: 100, max: 2000, className: 'iwb-input', value: draft.promptMaxChars, onChange: function (e) { update('promptMaxChars', e.target.value) } })),
              h(Field, { key: 'comp', label: '提示词压缩' },
                h('select', { className: 'iwb-input', value: draft.compactPrompt ? '1' : '0', onChange: function (e) { update('compactPrompt', e.target.value === '1') } },
                  [['1', '开启（推荐）'], ['0', '关闭，完整发送']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
              h(Field, { key: 'agent-confirm', label: 'Agent 生图二次确认', hint: '开启后，对话里的 image_generate 会先返回提示词预览与确认令牌；你同意后 Agent 再次调用并传入 confirmToken 才会生成' },
                h('select', { className: 'iwb-input', value: draft.agentConfirmBeforeGenerate ? '1' : '0', onChange: function (e) { update('agentConfirmBeforeGenerate', e.target.value === '1') } },
                  [['1', '需要先确认提示词'], ['0', '直接生成（默认）']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
              h(Field, { key: 'safety', label: 'safety_identifier（可选）', hint: '按服务商文档用于安全标识，通常留空' },
                h('input', { type: 'text', className: 'iwb-input', value: draft.safetyIdentifier, onChange: function (e) { update('safetyIdentifier', e.target.value) } })),
            ]),
          ]),
          storageDraft ? h('details', { key: 'storage', className: 'iwb-config-section' }, [
            h('summary', { key: 's' }, '存储位置（数据根目录 / 素材库 / 生成图片）'),
            h('div', { key: 'body', className: 'iwb-storage-body' }, [
              h('div', { key: 'head', className: 'iwb-storage-head' }, [
                h('div', { key: 't', className: 'iwb-storage-title' }, '存储位置'),
                h('div', { key: 's', className: 'iwb-storage-source' }, storageSourceLabel(storageDraft.current)),
              ]),
              h('div', { key: 'hint', className: 'iwb-storage-hint' }, storageDraft.current && storageDraft.current.source === 'env'
                ? '当前由环境变量 ' + storageDraft.current.envName + ' 控制；如需在页面修改，请先移除该环境变量并重启 DSH。'
                : '修改后本地素材、生成图片、角色库、历史与配置会使用新位置；素材库 / 生成图片目录留空则跟随数据根目录。'),
              h('div', { key: 'grid', className: 'iwb-storage-grid' }, [
                h(Field, { key: 'root', label: '数据根目录', hint: '默认 ' + (storageDraft.defaultRoot || storageDraft.current.defaultRoot || '') },
                  h('input', {
                    type: 'text', className: 'iwb-input', value: storageDraft.root,
                    disabled: !storageDraft.current.controllable,
                    onChange: function (e) { updateStorage('root', e.target.value) },
                  })),
                h(Field, { key: 'lib', label: '本地素材库目录', hint: '留空 = 数据根目录/library' },
                  h('input', {
                    type: 'text', className: 'iwb-input', value: storageDraft.libraryDir,
                    disabled: !storageDraft.current.controllable, placeholder: '留空使用默认位置',
                    onChange: function (e) { updateStorage('libraryDir', e.target.value) },
                  })),
                h(Field, { key: 'out', label: '生成图片目录', hint: '留空 = 数据根目录/outputs' },
                  h('input', {
                    type: 'text', className: 'iwb-input', value: storageDraft.outputsDir,
                    disabled: !storageDraft.current.controllable, placeholder: '留空使用默认位置',
                    onChange: function (e) { updateStorage('outputsDir', e.target.value) },
                  })),
              ]),
              h('div', { key: 'cur', className: 'iwb-storage-current' }, '当前生效：素材 ' + (storageDraft.current.libraryRoot || '') + ' · 图片 ' + (storageDraft.current.outputsRoot || '')),
              storageDraft.stats ? h('div', { key: 'stats', className: 'iwb-storage-stats' }, [
                h('span', { key: 'lib' }, '素材库 ' + formatBytes(storageDraft.stats.library && storageDraft.stats.library.bytes)),
                h('span', { key: 'out' }, '生成图片 ' + formatBytes(storageDraft.stats.outputs && storageDraft.stats.outputs.bytes)),
                h('span', { key: 'wb' }, '工作台 ' + formatBytes(storageDraft.stats.workbench && storageDraft.stats.workbench.bytes)),
                h('span', { key: 'tmp' }, '临时文件 ' + formatBytes(storageDraft.stats.tmp && storageDraft.stats.tmp.bytes)),
                h('span', { key: 'trash' }, '回收站 ' + formatBytes(
                  ((storageDraft.stats.trash && storageDraft.stats.trash.library && storageDraft.stats.trash.library.bytes) || 0) +
                  ((storageDraft.stats.trash && storageDraft.stats.trash.roles && storageDraft.stats.trash.roles.bytes) || 0) +
                  ((storageDraft.stats.trash && storageDraft.stats.trash.history && storageDraft.stats.trash.history.bytes) || 0)
                )),
              ]) : null,
              h('label', { key: 'mig', className: 'iwb-check-row' }, [
                h('input', {
                  key: 'i', type: 'checkbox', checked: !!storageDraft.migrate,
                  disabled: !storageDraft.current.controllable,
                  onChange: function (e) { updateStorage('migrate', e.target.checked) },
                }),
                h('span', { key: 't' }, '迁移现有数据到新位置（先复制校验，全部成功后再切换；目标目录需为空；不勾选则直接使用新位置）'),
              ]),
              h('div', { key: 'actions', className: 'iwb-row' }, [
                h('button', { key: 'def', type: 'button', className: 'iwb-btn', disabled: !storageDraft.current.controllable || storageSaving, onClick: resetStorageDefaults }, '填入默认路径'),
                h('button', { key: 'save', type: 'button', className: 'iwb-btn', disabled: !storageDraft.current.controllable || storageSaving, onClick: saveStorage }, storageSaving ? '应用中…' : '应用存储位置'),
              ]),
              h('input', {
                key: 'backup-file', ref: backupInputRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
                onChange: function (ev) {
                  const file = ev.target.files && ev.target.files[0]
                  ev.target.value = ''
                  if (file) importBackupFile(file)
                },
              }),
              h('div', { key: 'maint', className: 'iwb-row', style: { flexWrap: 'wrap' } }, [
                h('button', { key: 'backup', type: 'button', className: 'iwb-btn small', disabled: backupBusy, onClick: function () { exportBackup(false) } }, backupBusy ? '导出中…' : '导出标准备份（ZIP）'),
                h('button', { key: 'backup-full', type: 'button', className: 'iwb-btn small', disabled: backupBusy, onClick: function () { exportBackup(true) } }, backupBusy ? '导出中…' : '导出完整备份（含图片 / 历史）'),
                h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: importBusy, onClick: function () { if (backupInputRef.current) backupInputRef.current.click() } }, importBusy ? '导入中…' : '导入备份（ZIP）'),
                h('button', { key: 'clean', type: 'button', className: 'iwb-btn small', disabled: !!cleanupBusy, onClick: function () { runCleanup('expired') } }, cleanupBusy === 'expired' ? '清理中…' : '清理过期文件'),
                h('button', {
                  key: 'empty', type: 'button', className: cx('iwb-btn small', cleanupArmed && 'danger confirm'), disabled: !!cleanupBusy,
                  onClick: function () {
                    if (!cleanupArmed) { setCleanupArmed(true); return }
                    setCleanupArmed(false)
                    runCleanup('all')
                  },
                }, cleanupArmed ? '确认清空回收站' : '清空回收站'),
              ]),
              h('div', { key: 'maint-hint', className: 'iwb-storage-hint' }, '标准备份包含角色库、素材库与脱敏配置；完整备份额外包含生成图片（outputs）与历史记录（history.jsonl）；两者均不含 API Key。导入时冲突的角色/素材会自动改名合并，已有 API Key 不会被覆盖。清理会删除 24 小时前的临时参考图与 30 天前的回收站条目，清空回收站会彻底删除所有回收站内容。'),
              storageResult ? h('div', { key: 'sres', className: cx('iwb-result-banner', storageResult.ok ? 'ok' : 'bad') }, storageResult.message) : null,
            ]),
          ]) : null,
          h('div', { key: 'probe', className: 'iwb-probe-row' }, [
            h('label', { key: 'l', className: 'iwb-check-row' }, [
              h('input', { key: 'i', type: 'checkbox', checked: !!draft.probe, onChange: function (e) { update('probe', e.target.checked) } }),
              h('span', { key: 't' }, '真实生成测试图（会调用当前 Provider，会计费）'),
            ]),
          ]),
          result ? h('div', { key: 'res', className: cx('iwb-result-banner', result.ok ? 'ok' : 'bad') }, result.message || (result.ok ? '通过' : '未通过')) : null,
        ])

      return h('div', { className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() } },
        h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-config-title' },
          h('div', { className: 'iwb-modal-head' }, [
            h('div', { key: 't' }, [h('div', { key: 'a', id: 'iwb-config-title', className: 'iwb-modal-title' }, '模型设置'), h('div', { key: 'b', className: 'iwb-modal-sub' }, '配置仅保存在本机；API Key 不会返回给页面')]),
            h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', onClick: onClose, title: '关闭', 'aria-label': '关闭模型设置' }, h(Icon, { name: 'x', size: 18 })),
          ]),
          body,
          h('div', { className: 'iwb-modal-foot' }, [
            h('div', { key: 'left', className: 'iwb-foot-note' }, (currentProvider.label || '当前 Provider') + ' 最多 ' + (cap.maxRefs || 10) + ' 张参考图' + (cap.supportsTransparent === false ? '；不支持透明背景' : '；透明背景必须 PNG')),
            h('div', { key: 'actions', className: 'iwb-row' }, [
              h('button', { key: 'test', type: 'button', className: 'iwb-btn', disabled: !draft || testing, onClick: function () { validate(!!(draft && draft.probe)) } },
                testing ? '测试中…' : (draft && draft.probe ? '真实测试连接' : '校验配置')),
              h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: !draft || saving, onClick: save },
                saving ? '保存中…' : '保存配置'),
            ]),
          ]),
        ),
      )
    }

    // ---- 在线参考图库（运行时从公开 CDN 拉取，不打包图片） --------------------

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
    const GAL_LIBS = [['face', '人像'], ['costume', '服装'], ['pose', '姿势']]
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
      if (item.lib === 'face') return clipText('人像参考：' + base + '。保持该人物的脸型、五官与发型', 360)
      if (item.lib === 'costume') return clipText('服装参考：' + base + '。保留款式、颜色与细节', 360)
      if (item.lib === 'pose') return clipText('姿势参考：' + base + (angle ? '（' + angle + '视角）' : '') + '。只参考动作与构图，不要保留人台外观', 360)
      return clipText(base, 360)
    }
    function clipText(s, max) {
      const t = String(s || '').replace(/\s+/g, ' ').trim()
      return t.length > max ? t.slice(0, max - 1) + '…' : t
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

    /**
     * 可缩放预览图：滚轮缩放（以指针为中心）、双击切换放大 / 还原、放大后拖拽平移，
     * 底部工具条支持缩小 / 显示比例（点击重置）/ 放大。
     */
    function ZoomableImage(props) {
      const kind = props.kind === 'gallery' ? 'gallery' : 'app'
      const path = props.path || ''
      const appUrl = useBlobUrl(kind === 'app' ? path : '')
      const galUrl = useGalleryBlobUrl(kind === 'gallery' ? path : '')
      const url = kind === 'gallery' ? galUrl : appUrl
      const MIN_SCALE = 1
      const MAX_SCALE = 8
      const [scale, setScale] = useState(1)
      const [offset, setOffset] = useState({ x: 0, y: 0 })
      const [dragging, setDragging] = useState(false)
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
        dragRef.current = null
      }, [path])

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
        else zoomAtPoint(2.5, ev.clientX, ev.clientY)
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
            style: { transform: 'translate(' + offset.x.toFixed(2) + 'px,' + offset.y.toFixed(2) + 'px) scale(' + scale + ')' },
          })
          : h('div', { key: 'loading', className: 'iwb-zoom-loading' }, '图片加载中…'),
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
            key: 'pct', type: 'button', className: 'iwb-zoom-pct', title: '点击重置为 100%', 'aria-label': '重置缩放',
            onClick: resetZoom,
          }, Math.round(scale * 100) + '%'),
          h('button', {
            key: 'in', type: 'button', className: 'iwb-zoom-btn', title: '放大（滚轮向上）', 'aria-label': '放大',
            disabled: scale >= MAX_SCALE - 0.001, onClick: function () { applyScale(scaleRef.current * 1.25) },
          }, '＋'),
        ]),
      ])
    }

    // ---- DSH 0.3 对话框填充桥 --------------------------------------------------

    const composerState = { pending: null, busy: false, ctx: null }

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

    function historyResourceAddress(historyId, index) {
      return 'dsh-resource://image-workbench/history/' + encodeURIComponent(String(historyId || '')) + '/' + (Number(index) || 0)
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
            apiPost('/context', Object.assign({ sessionId: sessionId }, payload)).catch(function () { /* 上下文重同步失败不阻塞会话 */ })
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
        el.textContent = String(message || '')
        el.style.display = 'block'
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
    }

    function syncWorkbenchContext(payload, explicitSessionId) {
      try {
        const sessionId = explicitSessionId !== undefined ? String(explicitSessionId || '') : resolveActiveSessionId()
        const prev = sessionId ? (sessionContextStore.get(sessionId) || {}) : {}
        const merged = sessionId ? Object.assign({}, prev, payload) : payload
        if (sessionId) sessionContextStore.set(sessionId, merged)
        apiPost('/context', Object.assign({ sessionId: sessionId }, merged)).catch(function () { /* 上下文同步失败不影响创作 */ })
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

    // ---- 左侧素材库 -----------------------------------------------------------

    function Shelf(props) {
      const library = props.library
      const loading = props.loading
      const category = props.category
      const setCategory = props.setCategory
      const search = props.search
      const setSearch = props.setSearch
      const targetSlot = props.targetSlot
      const onPick = props.onPick
      const onUploadFiles = props.onUploadFiles
      const uploading = props.uploading
      const onPickGallery = props.onPickGallery
      const onManageLibrary = props.onManageLibrary
      const fileInputRef = useRef(null)
      const [tab, setTab] = useState('local')
      const [galLib, setGalLib] = useState('face')
      const [galItems, setGalItems] = useState(null)
      const [galLoading, setGalLoading] = useState(false)
      const [galError, setGalError] = useState('')
      const [galSafe, setGalSafe] = useState(true)
      const [galLimit, setGalLimit] = useState(48)
      const [galPickKey, setGalPickKey] = useState('')
      const [preview, setPreview] = useState(null)
      const [previewBusy, setPreviewBusy] = useState(false)
      const previewDialogRef = useRef(null)
      useDialogA11y(!!preview, function () { if (!previewBusy) setPreview(null) }, previewDialogRef)

      const entries = useMemo(function () {
        const q = String(search || '').trim().toLowerCase()
        const out = []
        if (tab === 'local') {
          const src = (library && library.entries) || {}
          for (let i = 0; i < CATS.length; i++) {
            const c = CATS[i]
            if (category !== 'all' && category !== c) continue
            const list = src[c] || []
            for (let j = 0; j < list.length; j++) {
              const e = Object.assign({ category: c }, list[j])
              if (q) {
                const hay = [e.name, e.description, e.id].concat(e.tags || [], e.aliases || []).join(' ').toLowerCase()
                if (hay.indexOf(q) < 0) continue
              }
              out.push(e)
            }
            if (category === c) break
          }
          return out
        }
        if (tab === 'roles') {
          const roleList = props.roles || []
          for (let i = 0; i < roleList.length; i++) {
            const role = roleList[i]
            if (!role) continue
            const pr = rolePrimaryRefOf(role)
            if (q) {
              const hay = [role.name, role.appearance, role.status, role.tags].join(' ').toLowerCase()
              if (hay.indexOf(q) < 0) continue
            }
            const roleTags = String(role.tags || '').split(/[，,]/).map(function (x) { return x.trim() }).filter(Boolean)
            out.push({
              category: 'roles', id: role.id, virtual: 'role',
              name: role.name || '未命名角色',
              description: role.appearance || role.face || '',
              tags: [role.status || '草稿'].concat(roleTags).slice(0, 2),
              path: pr ? roleRefPath(role.id, pr.id) : '',
              roleId: role.id,
            })
          }
          return out
        }
        if (tab === 'history') {
          const hist = props.history || []
          for (let i = 0; i < hist.length; i++) {
            const record = hist[i]
            if (!record || record.status !== 'done' || !Array.isArray(record.files)) continue
            for (let j = 0; j < record.files.length; j++) {
              const prompt = String(record.prompt || '').trim()
              if (q) {
                const hay = [prompt, record.mode, record.id].join(' ').toLowerCase()
                if (hay.indexOf(q) < 0) continue
              }
              out.push({
                category: 'history', id: record.id + ':' + j, virtual: 'history',
                name: prompt ? (prompt.length > 26 ? prompt.slice(0, 26) + '…' : prompt) : ('生成结果 ' + (j + 1)),
                description: prompt,
                tags: [record.mode || '生成', formatTime(record.createdAt)].filter(Boolean),
                path: historyImagePath(record.id, j),
                record: record, index: j,
              })
            }
          }
          return out
        }
        return out
      }, [library, category, search, tab, props.roles, props.history])

      function onFiles(ev) {
        const files = ev.target.files ? Array.from(ev.target.files) : []
        ev.target.value = ''
        if (files.length) onUploadFiles(files)
      }

      // 在线图库懒加载
      useEffect(function () {
        if (tab !== 'online') return
        let alive = true
        setGalLoading(true)
        setGalError('')
        setGalLimit(48)
        galEnsureLib(galLib).then(function (items) {
          if (alive) setGalItems(items)
        }).catch(function (e) {
          if (alive) { setGalItems(null); setGalError(String(e.message || e)) }
        }).finally(function () { if (alive) setGalLoading(false) })
        return function () { alive = false }
      }, [tab, galLib])

      const galleryFiltered = useMemo(function () {
        let list = galItems || []
        if (galSafe) list = list.filter(function (it) { return !it.nsfw })
        const q = String(search || '').trim().toLowerCase()
        if (q) list = list.filter(function (it) { return String(it.search || '').indexOf(q) >= 0 || String(it.title || '').toLowerCase().indexOf(q) >= 0 })
        return list
      }, [galItems, galSafe, search])

      async function refreshGallery() {
        setGalLoading(true)
        setGalError('')
        try {
          const items = await galRefreshLib(galLib)
          setGalItems(items)
          setGalLimit(48)
        } catch (e) {
          setGalItems(null)
          setGalError(String(e.message || e))
        } finally { setGalLoading(false) }
      }

      async function pickGallery(item) {
        if (galPickKey) return
        const key = item.lib + ':' + item.id
        setGalPickKey(key)
        try {
          const rel = galFullPath(item)
          if (!rel) throw new Error('该条目缺少图片地址')
          const blob = await galFetchBlob(rel)
          const dataUrl = await galBlobDataUrl(blob)
          const ext = ((blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'))
          const safeId = String(item.angles && item.angles[item.cur] ? item.angles[item.cur].id : item.id).replace(/[^\w\-]+/g, '_').slice(0, 40)
          const name = 'online-' + item.lib + '-' + safeId + '.' + ext
          await onPickGallery(item, dataUrl, name)
          return true
        } catch (e) {
          props.onError && props.onError('加载在线参考失败：' + String(e.message || e))
          return false
        } finally { setGalPickKey('') }
      }

      function openPreview(e) {
        const kindLabel = e.category === 'roles' ? '角色库' : e.category === 'history' ? '生成结果' : CAT_LABELS[e.category]
        setPreview({
          virtual: e.virtual || 'local',
          entry: e,
          name: e.name || '素材预览',
          kindLabel: kindLabel,
          tags: e.tags || [],
          description: e.description || '',
          path: e.virtual ? e.path : libraryPath(e),
        })
      }

      async function confirmPreview() {
        if (!preview || previewBusy) return
        if (preview.virtual === 'online') {
          if (galPickKey) return
          setPreviewBusy(true)
          try {
            const ok = await pickGallery(preview.item)
            if (ok) setPreview(null)
          } finally { setPreviewBusy(false) }
          return
        }
        const e = preview.entry
        setPreview(null)
        if (e.virtual === 'role') {
          if (props.onPickRole) props.onPickRole(e.roleId)
        } else if (e.virtual === 'history') {
          if (props.onPickHistory) props.onPickHistory(e.record, e.index)
        } else if (onPick) {
          onPick(e)
        }
      }

      const roleCount = (props.roles || []).length
      const historyCount = (props.history || []).reduce(function (n, r) { return n + ((r && Array.isArray(r.files)) ? r.files.length : 0) }, 0)
      const libraryRoot = props.libraryRoot || '~/.dsh/image-studio/library/'
      const emptyTitle = tab === 'roles' ? '角色库还没有角色' : tab === 'history' ? '还没有生成结果' : ((category === 'all' && !search) ? '本地素材为空' : '没有匹配的素材')
      const emptySub = tab === 'roles'
        ? '去「角色库」新建角色'
        : tab === 'history'
          ? '在「图片创作」生成后会出现在这里'
          : (category === 'all' && !search && (roleCount || historyCount))
            ? (roleCount ? '角色库有 ' + roleCount + ' 个角色' : '') + (roleCount && historyCount ? '，' : '') + (historyCount ? '生成结果有 ' + historyCount + ' 张' : '') + '，可在上方标签查看；本地素材放到 ' + libraryRoot
            : '可以直接上传参考图；或把素材放到 ' + libraryRoot
      const localList = (tab === 'local' && loading)
        ? h('div', { className: 'iwb-empty' }, '读取本地素材库…')
        : entries.length === 0
          ? h('div', { className: 'iwb-empty' }, [
            h('div', { key: 'a' }, emptyTitle),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, emptySub),
          ])
          : entries.map(function (e) {
            const key = e.category + ':' + e.id
            const virtual = !!e.virtual
            const thumbPath = virtual ? e.path : libraryPath(e)
            const kindLabel = e.category === 'roles' ? '角色库' : e.category === 'history' ? '生成结果' : CAT_LABELS[e.category]
            return h('button', {
              key: key, type: 'button', className: 'iwb-asset-card',
              title: (e.description ? e.description + ' · ' : '') + '点击预览大图',
              onClick: function () { openPreview(e) },
            }, [
              h('div', { key: 'thumb', className: 'iwb-asset-thumb' }, thumbPath
                ? h(Img, { path: thumbPath, alt: e.name })
                : h('span', { key: 'init' }, String(e.name || '角').slice(0, 1))),
              h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                h('div', { key: 'n', className: 'iwb-asset-name' }, e.name),
                h('div', { key: 't', className: 'iwb-asset-tag' }, kindLabel + (e.tags && e.tags.length ? ' · ' + e.tags.slice(0, 2).join(' / ') : '')),
              ]),
            ])
          })

      const localListWithMore = (tab === 'local' && entries.length > 0 && props.onLoadMoreLibrary)
        ? h(React.Fragment, null, [
          localList,
          props.libraryHasMore
            ? h('button', {
              key: 'library-more', type: 'button', className: 'iwb-btn small',
              style: { margin: '6px 0', flexShrink: 0 }, disabled: !!props.libraryLoadingMore,
              onClick: props.onLoadMoreLibrary,
            }, props.libraryLoadingMore ? '加载中…' : '加载更多素材')
            : null,
        ])
        : localList

      const onlineList = tab === 'online'
        ? [
          h('div', { key: 'galchips', className: 'iwb-chip-row', style: { padding: '0 0 8px' } }, GAL_LIBS.map(function (x) {
            return h('button', {
              key: x[0], type: 'button',
              className: cx('iwb-chip', galLib === x[0] && 'active'),
              onClick: function () { setGalLib(x[0]) },
            }, x[1])
          }).concat([
            h('button', {
              key: 'safe', type: 'button',
              className: cx('iwb-chip', galSafe && 'active'),
              title: '过滤敏感内容',
              onClick: function () { setGalSafe(function (v) { return !v }) },
            }, galSafe ? '安全过滤 · 开' : '安全过滤 · 关'),
            h('button', { key: 'refresh', type: 'button', className: 'iwb-chip', title: '刷新在线数据', onClick: refreshGallery }, '刷新'),
          ])),
          galLoading
            ? h('div', { key: 'gl', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 加载在线图库…'])
            : galError
              ? h('div', { key: 'ge', className: 'iwb-empty' }, [
                h('div', { key: 'a' }, '在线图库加载失败'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, galError),
                h('button', { key: 'r', type: 'button', className: 'iwb-btn small', style: { marginTop: '8px' }, onClick: refreshGallery }, '重试'),
              ])
              : galleryFiltered.length === 0
                ? h('div', { key: 'g0', className: 'iwb-empty' }, '没有匹配的在线参考')
                : galleryFiltered.slice(0, galLimit).map(function (it) {
                  const key = it.lib + ':' + it.id
                  const angle = it.angles && it.angles[it.cur] ? it.angles[it.cur].angle : ''
                  return h('button', {
                    key: key, type: 'button', className: 'iwb-asset-card',
                    title: [it.title, it.cat, it.cat2, it.desc].filter(Boolean).join(' · '),
                    disabled: !!galPickKey,
                    onClick: function () {
                      setPreview({
                        virtual: 'online',
                        item: it,
                        name: it.title || it.id,
                        kindLabel: '在线参考',
                        tags: [it.cat, it.cat2, angle].filter(Boolean),
                        description: it.desc || '',
                        path: galThumbPath(it),
                      })
                    },
                  }, [
                    h('div', { key: 'thumb', className: 'iwb-asset-thumb' }, h(GalleryThumb, { path: galThumbPath(it), alt: it.title || '' })),
                    h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                      h('div', { key: 'n', className: 'iwb-asset-name' }, it.title || it.id),
                      h('div', { key: 't', className: 'iwb-asset-tag' }, [it.cat, it.cat2, angle].filter(Boolean).join(' · ') || it.lib),
                      galPickKey === key ? h('div', { key: 'p', className: 'iwb-asset-tag' }, '加入中…') : null,
                    ]),
                  ])
                }),
          galleryFiltered.length > galLimit
            ? h('button', { key: 'more', type: 'button', className: 'iwb-btn small', style: { marginTop: '2px' }, onClick: function () { setGalLimit(function (n) { return n + 48 }) } }, '加载更多（剩余 ' + (galleryFiltered.length - galLimit) + '）')
            : null,
          h('div', { key: 'lic', className: 'iwb-gal-license' }, '运行时从公开 CDN 拉取，不打包图片；非 CC0 图库仅供临时参考，不会保存到本地素材库或导出。'),
        ]
        : null

      const shelfSub = tab === 'online'
        ? '在线参考 · 点击加入「' + slotLabel(targetSlot) + '」'
        : tab === 'roles'
          ? '角色库 · 点击关联当前模式'
          : tab === 'history'
            ? '生成结果 · 点击加入「' + slotLabel(targetSlot) + '」'
            : '点击加入「' + slotLabel(targetSlot) + '」槽位'
      const searchPlaceholder = tab === 'online'
        ? '搜索在线图库描述 / 标签'
        : tab === 'roles'
          ? '搜索角色名称、外观、标签'
          : tab === 'history'
            ? '搜索生成提示词、模式'
            : '搜索名称、描述、标签'
      return h(React.Fragment, null, [
      h('aside', { key: 'aside', className: 'iwb-side' }, [
        h('div', { key: 'head', className: 'iwb-side-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-side-title' }, '素材库'),
            h('div', { key: 'b', className: 'iwb-side-sub' }, shelfSub),
          ]),
          h('div', { key: 'head-actions', className: 'iwb-side-head-actions' }, [
            h('button', {
              key: 'm', type: 'button', className: 'iwb-icon-btn tiny',
              title: '管理素材库', 'aria-label': '管理素材库',
              onClick: function () { if (onManageLibrary) onManageLibrary() },
            }, h(Icon, { name: 'folder', size: 14 })),
            h('button', {
              key: 'u', type: 'button', className: 'iwb-btn small',
              disabled: uploading,
              title: '上传参考图并加入当前槽位（不保存到素材库）',
              onClick: function () { if (fileInputRef.current) fileInputRef.current.click() },
            }, [h(Icon, { key: 'i', name: 'upload', size: 13 }), uploading ? '上传中…' : '上传']),
          ]),
          h('input', { key: 'f', ref: fileInputRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onFiles }),
        ]),
        h('div', { key: 'mode', className: 'iwb-side-tabs' }, [
          h('button', { key: 'local', type: 'button', className: cx('iwb-side-tab', tab === 'local' && 'active'), onClick: function () { setTab('local') }, title: '本地素材库' }, '本地'),
          h('button', { key: 'roles', type: 'button', className: cx('iwb-side-tab', tab === 'roles' && 'active'), onClick: function () { setTab('roles') }, title: '角色库' }, '角色'),
          h('button', { key: 'history', type: 'button', className: cx('iwb-side-tab', tab === 'history' && 'active'), onClick: function () { setTab('history') }, title: '生成结果' }, '生成'),
          h('button', { key: 'online', type: 'button', className: cx('iwb-side-tab', tab === 'online' && 'active'), onClick: function () { setTab('online') }, title: '在线参考图库' }, '在线'),
        ]),
        h('div', { key: 'search', className: 'iwb-search-row' }, h(SearchInput, {
          key: 's', value: search, placeholder: searchPlaceholder,
          onChange: function (e) { setSearch(e.target.value) },
          onClear: function () { setSearch('') },
        })),
        tab === 'local' ? h('div', { key: 'tabs', className: 'iwb-chip-row iwb-chip-row-shelf' },
          [['all', '全部']].concat(CATS.map(function (c) { return [c, CAT_LABELS[c]] })).map(function (x) {
            return h('button', {
              key: x[0], type: 'button',
              className: cx('iwb-chip', category === x[0] && 'active'),
              'aria-pressed': category === x[0],
              onClick: function () { setCategory(x[0]) },
            }, x[1])
          }),
        ) : null,
        h('div', { key: 'list', className: 'iwb-shelf-list' }, tab === 'online' ? onlineList : localListWithMore),
      ]),
      preview ? h('div', {
        key: 'preview-modal', className: 'iwb-modal-overlay',
        onMouseDown: function (e) { if (e.target === e.currentTarget && !previewBusy) setPreview(null) },
      }, h('div', { className: 'iwb-modal iwb-preview-modal', ref: previewDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-shelf-preview-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-shelf-preview-title', className: 'iwb-modal-title' }, preview.name || '素材预览'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, [preview.kindLabel].concat(preview.tags || []).filter(Boolean).join(' · ')),
          ]),
          h('button', {
            key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭素材预览', title: '关闭',
            onClick: function () { if (!previewBusy) setPreview(null) },
          }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body iwb-preview-body' }, [
          h('div', { key: 'img', className: 'iwb-preview-img' },
            h(ZoomableImage, { path: preview.path, alt: preview.name || '', kind: preview.virtual === 'online' ? 'gallery' : 'app' })),
          preview.description ? h('div', { key: 'desc', className: 'iwb-preview-desc' }, preview.description) : null,
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'note', className: 'iwb-foot-note' }, preview.virtual === 'online' ? '确认后下载为临时参考并加入当前槽位' : '确认后加入当前槽位'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: previewBusy, onClick: function () { setPreview(null) } }, '取消'),
            h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: previewBusy, onClick: confirmPreview }, previewBusy ? '加入中…' : ('使用并加入「' + slotLabel(targetSlot) + '」')),
          ]),
        ]),
      ])) : null,
    ])
    }

    // ---- 参考槽位 -------------------------------------------------------------

    function SlotGrid(props) {
      const modeDef = props.modeDef
      const slots = props.slots
      const targetSlot = props.targetSlot
      const setTargetSlot = props.setTargetSlot
      const onRemove = props.onRemove
      const onUploadFiles = props.onUploadFiles
      const refCount = props.refCount
      const maxRefs = props.maxRefs || MAX_REFS
      const simple = !!props.simple
      const hasShelf = !!props.hasShelf
      const required = modeDef.required || []
      const requiredAny = modeDef.requiredAny || []
      const allSlots = modeDef.slots || []
      const primarySlots = simple
        ? (function () {
            const req = allSlots.filter(function (s) { return required.indexOf(s) >= 0 || requiredAny.indexOf(s) >= 0 })
            return req.length ? req : allSlots.slice(0, 1)
          })()
        : allSlots
      const optionalSlots = simple ? allSlots.filter(function (s) { return primarySlots.indexOf(s) < 0 }) : []
      const optionalCount = optionalSlots.reduce(function (n, s) { return n + ((slots[s] && slots[s].length) || 0) }, 0)
      const roleList = props.roles || []
      const roleBindings = []
      const associatedRoleIds = {}
      allSlots.forEach(function (s) {
        (slots[s] || []).forEach(function (r) {
          if (r && r.type === 'role' && r.roleId && !associatedRoleIds[r.roleId]) {
            associatedRoleIds[r.roleId] = true
            roleBindings.push(r.roleId)
          }
        })
      })
      const roleSelectedTotal = allSlots.reduce(function (n, s) {
        return n + (slots[s] || []).filter(function (r) { return r && r.type === 'role' }).length
      }, 0)
      const allRolesAssociated = roleList.length > 0 && roleList.every(function (r) { return associatedRoleIds[r.id] })
      const rolePicker = allSlots.indexOf('character') >= 0 ? h('div', { key: 'role-picker', className: 'iwb-role-assoc' }, [
        h('span', { key: 'l', className: 'iwb-role-assoc-label' }, '关联角色'),
        h('select', {
          key: 's', className: 'iwb-input iwb-role-assoc-select',
          value: '',
          disabled: roleList.length === 0 || allRolesAssociated,
          title: allRolesAssociated ? '角色库中的角色都已关联' : '添加角色库中的角色，支持多角色同框',
          onChange: function (ev) {
            const next = ev.target.value
            if (!next) return
            props.onSelectRole && props.onSelectRole(next)
          },
        }, [
          h('option', { key: 'none', value: '' }, roleList.length ? (allRolesAssociated ? '已关联全部角色' : (roleBindings.length ? '＋ 添加角色' : '选择角色')) : '角色库暂无角色'),
        ].concat(roleList.map(function (r) {
          const hasRef = rolePrimaryRefOf(r)
          const count = Number(r.refsCount) || (Array.isArray(r.refs) ? r.refs.length : 0) || (hasRef ? 1 : 0)
          const linked = !!associatedRoleIds[r.id]
          return h('option', { key: r.id, value: r.id, disabled: linked }, r.name + (count ? '（' + count + ' 张参考图）' : '（无参考图）') + (linked ? ' · 已关联' : ''))
        }))),
        roleBindings.length
          ? h('span', { key: 'h', className: 'iwb-role-assoc-hint' }, '已关联 ' + roleBindings.length + ' 个角色 · 共启用 ' + roleSelectedTotal + ' 张参考')
          : h('span', { key: 'h', className: 'iwb-role-assoc-hint' }, '可选：添加角色后保持人物长相一致，支持多角色同框'),
        props.hasSavedRolePlan ? h('button', {
          key: 'restore', type: 'button', className: 'iwb-btn tiny iwb-role-restore-btn',
          title: '恢复当前模式上次保存的角色参考方案',
          onClick: function (ev) { ev.stopPropagation(); props.onRestoreRolePlan && props.onRestoreRolePlan() },
        }, '恢复上次方案') : null,
      ]) : null
      const headerSub = simple
        ? (requiredAny.length
          ? '至少选择 1 个：' + requiredAny.map(slotLabel).join(' / ')
          : (required.length ? '必填：' + required.map(slotLabel).join('、') : '可选参考') + (refCount ? ' · 已选 ' + refCount + ' 张' : ''))
        : '共 ' + refCount + ' / ' + maxRefs + ' 张'

      function renderRoleBinding(roleId, selectedItems) {
        const role = roleList.find(function (r) { return r.id === roleId })
        if (!role) return null
        const allRefs = sortedRoleRefsClient(role)
        if (!allRefs.length) return null
        const selectedIds = {}
        selectedItems.forEach(function (r) { if (r && r.refId) selectedIds[r.refId] = true })
        const activeCount = allRefs.filter(function (ref) { return selectedIds[ref.id] }).length
        const smartIds = smartRoleRefsClient(role, modeDef.id || '').map(function (ref) { return ref.id })
        const smartSame = activeCount === smartIds.length && smartIds.every(function (id) { return selectedIds[id] })
        const allSame = allRefs.length > 0 && activeCount === allRefs.length
        const isMainRole = roleBindings[0] === roleId
        return h('div', { key: 'role-binding:' + roleId, className: 'iwb-role-binding' }, [
          h('div', { key: 'hd', className: 'iwb-role-binding-head' }, [
            h('div', { key: 't', className: 'iwb-role-binding-title' }, [
              h('span', { key: 'n', className: 'iwb-role-binding-name' }, role.name || '未命名角色'),
              h('span', { key: 'tag', className: cx('iwb-role-binding-role-tag', isMainRole && 'main') }, isMainRole ? '主角' : '配角'),
              h('span', { key: 'c', className: 'iwb-role-binding-count' }, '启用 ' + activeCount + ' / ' + allRefs.length + ' 张'),
            ]),
            h('div', { key: 'a', className: 'iwb-role-binding-actions' }, [
              !isMainRole ? h('button', {
                key: 'main', type: 'button', className: 'iwb-role-bind-action',
                title: '设为主角：多角色同框时优先作为画面主体',
                onClick: function (ev) { ev.stopPropagation(); props.onSetPrimaryRole && props.onSetPrimaryRole(roleId) },
              }, '设为主角') : null,
              h('button', {
                key: 'smart', type: 'button', className: cx('iwb-role-bind-action', smartSame && 'active'),
                title: '按当前模式选择主参考 + 互补参考，默认不含表情 / 转面板设定图',
                onClick: function (ev) { ev.stopPropagation(); props.onApplyRoleSelection && props.onApplyRoleSelection(roleId, 'smart') },
              }, '智能推荐'),
              h('button', {
                key: 'all', type: 'button', className: cx('iwb-role-bind-action', allSame && 'active'),
                title: '启用该角色全部参考图（受单次参考图上限约束）',
                onClick: function (ev) { ev.stopPropagation(); props.onApplyRoleSelection && props.onApplyRoleSelection(roleId, 'all') },
              }, '全部'),
              h('button', {
                key: 'x', type: 'button', className: 'iwb-icon-btn tiny', title: '取消关联角色', 'aria-label': '取消关联角色',
                onClick: function (ev) { ev.stopPropagation(); props.onRemoveRole && props.onRemoveRole(roleId) },
              }, h(Icon, { name: 'x', size: 12 })),
            ]),
          ]),
          h('div', { key: 'note', className: 'iwb-role-binding-note' }, (isMainRole ? '主角优先作为画面主体；' : '') + '点击缩略图切换本次是否使用，不会删除角色资产'),
          h('div', { key: 'grid', className: 'iwb-role-binding-grid' }, allRefs.map(function (ref) {
            const on = !!selectedIds[ref.id]
            const sheet = roleRefIsSheetClient(ref)
            const hint = roleRefUseHintClient(ref)
            return h('button', {
              key: ref.id, type: 'button',
              className: cx('iwb-role-binding-tile', on && 'active', ref.primary && 'primary', sheet && 'sheet'),
              'aria-pressed': on,
              'aria-label': (ref.label || ref.refRole || '参考图') + (on ? '，已启用' : '，未启用'),
              title: hint.label + ' · ' + hint.description,
              onClick: function (ev) {
                ev.stopPropagation()
                props.onToggleRoleRef && props.onToggleRoleRef(roleId, ref)
              },
            }, [
              h('div', { key: 'im', className: 'iwb-role-binding-thumb' }, [
                h(Img, { key: 'i', path: roleRefPath(roleId, ref.id), alt: ref.label || ref.refRole || role.name || '' }),
                h('span', { key: 'chk', className: 'iwb-role-binding-check' }, on ? h(Icon, { name: 'check', size: 10 }) : null),
                ref.primary ? h('span', { key: 'p', className: 'iwb-role-binding-primary' }, '主') : null,
                sheet ? h('span', { key: 's', className: 'iwb-role-binding-sheet' }, '设定图') : null,
              ]),
              h('div', { key: 'meta', className: 'iwb-role-binding-meta' }, [
                h('span', { key: 'l', className: 'iwb-role-binding-label' }, ref.label || ref.refRole || '参考图'),
                h('span', { key: 'k', className: 'iwb-role-binding-kind' }, roleRefKindLabelClient(ref)),
              ]),
            ])
          })),
        ])
      }

      function renderSlot(slot) {
        const list = slots[slot] || []
        const isReq = required.indexOf(slot) >= 0 || requiredAny.indexOf(slot) >= 0
        const def = SLOT_DEFS[slot] || { label: slot, hint: '' }
        const compactEmpty = !simple && list.length === 0
        const roleGroups = {}
        const roleOrder = []
        const otherRefs = []
        list.forEach(function (r) {
          if (r && r.type === 'role' && r.roleId && roleList.some(function (role) { return role.id === r.roleId })) {
            if (!roleGroups[r.roleId]) {
              roleGroups[r.roleId] = []
              roleOrder.push(r.roleId)
            }
            roleGroups[r.roleId].push(r)
          } else {
            otherRefs.push(r)
          }
        })
        const refNodes = roleOrder.map(function (roleId) { return renderRoleBinding(roleId, roleGroups[roleId]) }).filter(Boolean).concat(otherRefs.map(function (r) {
          return h('div', { key: r.uid, className: 'iwb-ref-card' }, [
            h('div', { key: 'im', className: 'iwb-ref-thumb' }, h(Img, { path: r.path, alt: r.name || r.label || '' })),
            h('div', { key: 'tx', className: 'iwb-ref-text' }, [
              h('div', { key: 'n', className: 'iwb-ref-name' }, r.type === 'role' ? (r.label || r.refRole || r.name || '角色参考') : (r.name || r.label || '参考图')),
              h('div', { key: 's', className: 'iwb-ref-sub' }, r.online ? '在线参考 · 临时' : r.type === 'role' ? ('角色库' + (r.name ? ' · ' + r.name : '') + (r.primary ? ' · 主参考' : '')) : r.type === 'library' ? (CAT_LABELS[r.category] || '本地素材') : r.type === 'history' ? '生成结果' : '上传图片'),
              r.type !== 'role' && props.onAnalyzeRef ? h('button', {
                key: 'ai', type: 'button', className: 'iwb-ref-ai',
                title: '让 DSH 视觉模型分析这张参考图：拆解画面、生成提示词、建议模式与画风',
                onClick: function (ev) { ev.stopPropagation(); props.onAnalyzeRef(slot, r) },
              }, [h(Icon, { key: 'i', name: 'sparkles', size: 10 }), 'AI 理解']) : null,
            ]),
            h('button', {
              key: 'x', type: 'button', className: 'iwb-ref-remove', title: '移除',
              onClick: function (ev) { ev.stopPropagation(); onRemove(slot, r.uid) },
            }, h(Icon, { name: 'x', size: 12 })),
          ])
        }))
        const uploadInput = h('input', {
          key: 'i', type: 'file', accept: 'image/*', multiple: false, style: { display: 'none' },
          onChange: function (ev) {
            const files = ev.target.files ? Array.from(ev.target.files) : []
            ev.target.value = ''
            if (files.length) onUploadFiles(files, slot)
          },
        })
        return h('div', {
          key: slot,
          role: 'button',
          tabIndex: 0,
          'aria-pressed': targetSlot === slot,
          'aria-label': def.label + '参考槽位' + (isReq ? '（必填）' : '') + (list.length ? '，已放 ' + list.length + ' 张' : ''),
          className: cx('iwb-slot', targetSlot === slot && 'active', simple && isReq && 'required', compactEmpty && 'compact'),
          title: compactEmpty ? '点击选中槽位，再从左侧添加素材；也可以直接上传' : '',
          onClick: function () { setTargetSlot(slot) },
          onKeyDown: function (ev) {
            if (ev.target !== ev.currentTarget) return
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault()
              setTargetSlot(slot)
            }
          },
        }, [
          h('div', { key: 'hd', className: 'iwb-slot-head' }, [
            h('span', { key: 'l', className: 'iwb-slot-label' }, def.label),
            h('span', { key: 'r', className: cx('iwb-slot-badge', isReq ? 'req' : '') }, isReq ? (requiredAny.indexOf(slot) >= 0 && requiredAny.length > 1 ? '任选' : '必填') : '可选'),
            h('span', { key: 'c', className: 'iwb-slot-count' }, String(list.length)),
          ]),
          simple || compactEmpty ? null : h('div', { key: 'hint', className: 'iwb-slot-hint' }, def.hint),
          list.length > 0
            ? h('div', { key: 'refs', className: 'iwb-ref-list' }, refNodes)
            : (simple && isReq
              ? h('label', { key: 'upload', className: 'iwb-slot-upload', onClick: function (ev) { ev.stopPropagation() } }, [
                h(Icon, { key: 'i', name: 'upload', size: 18 }),
                h('span', { key: 't' }, slot === 'base' ? '上传原图' : '上传' + def.label),
                hasShelf ? h('span', { key: 's', className: 'iwb-slot-upload-sub' }, '或从左侧素材选择') : null,
                uploadInput,
              ])
              : compactEmpty
                ? h('label', { key: 'empty', className: 'iwb-slot-empty compact-add', onClick: function (ev) { ev.stopPropagation() } }, [
                  h(Icon, { key: 'i', name: 'upload', size: 12 }),
                  h('span', { key: 't' }, '添加图片'),
                  uploadInput,
                ])
                : h('div', { key: 'empty', className: 'iwb-slot-empty' }, [
                  h('span', { key: 't' }, slot === 'base' ? '尚未放入原图' : '点击左侧素材添加，或'),
                  h('label', { key: 'u', className: 'iwb-link', onClick: function (ev) { ev.stopPropagation() } }, ['上传图片', uploadInput]),
                ])),
        ])
      }

      return h('div', { className: 'iwb-slots-wrap' }, [
        h('div', { key: 'head', className: 'iwb-section-head' }, [
          h('div', { key: 'l' }, [
            h('span', { key: 'a', className: 'iwb-section-title' }, simple ? (requiredAny.length ? '主体参考' : '上传参考图') : '参考槽位'),
            h('span', { key: 'b', className: 'iwb-section-sub' }, headerSub),
          ]),
          h('div', { key: 'r', className: 'iwb-target-hint' }, '当前添加：', h('b', null, slotLabel(targetSlot))),
        ]),
        rolePicker,
        h('div', { key: 'grid', className: cx('iwb-slot-grid', simple && primarySlots.length === 1 && 'single') }, primarySlots.map(renderSlot)),
        optionalSlots.length ? h('details', { key: 'more', className: 'iwb-slot-more' }, [
          h('summary', { key: 's' }, '更多参考素材（可选）' + (optionalCount ? ' · 已选 ' + optionalCount + ' 张' : '')),
          h('div', { key: 'g', className: 'iwb-slot-grid' }, optionalSlots.map(renderSlot)),
        ]) : null,
      ])
    }

    // ---- 提示词与生成 ---------------------------------------------------------

    function PromptPanel(props) {
      const modeDef = props.modeDef
      const prompt = props.prompt
      const setPrompt = props.setPrompt
      const requirement = props.requirement !== undefined ? props.requirement : (modeDef.requirement || '')
      const defaultRequirement = props.defaultRequirement !== undefined ? props.defaultRequirement : (modeDef.requirement || '')
      const style = props.style
      const setStyle = props.setStyle
      const aspect = props.aspect
      const setAspect = props.setAspect
      const resolution = props.resolution
      const setResolution = props.setResolution
      const count = props.count
      const setCount = props.setCount
      const transparent = props.transparent
      const setTransparent = props.setTransparent
      const composition = props.composition
      const composeLoading = props.composeLoading
      const composeError = props.composeError
      const busy = props.busy
      const job = props.job
      const onGenerate = props.onGenerate
      const onCancel = props.onCancel
      const onFillChat = props.onFillChat
      const maxRefs = props.maxRefs
      const config = props.config
      const resolutions = Array.isArray(props.resolutions) && props.resolutions.length ? props.resolutions : RESOLUTIONS
      const aspects = Array.isArray(props.aspects) && props.aspects.length ? props.aspects : ASPECTS
      const aspectLabels = props.aspectLabels || ASPECT_LABELS
      const providerLabel = props.providerLabel || '生图模型'
      const project = props.project || null
      const projects = Array.isArray(props.projects) ? props.projects : []
      const templates = Array.isArray(props.templates) ? props.templates : []
      const styles = Array.isArray(props.styles) && props.styles.length ? props.styles : STYLE_PRESETS
      const styleGroups = props.styleGroups || STYLE_GROUP_LABELS
      const [tplDelete, setTplDelete] = useState('')
      const assistInfo = props.promptAssist || { available: false, model: '' }
      const [assistState, setAssistState] = useState(null)
      const [chatState, setChatState] = useState(null)
      const assistBusy = !!(assistState && assistState.busy)
      const chatBusy = !!(chatState && chatState.busy)
      const assistMounted = useRef(true)
      const assistRequestRef = useRef(0)
      const chatRequestRef = useRef(0)
      useEffect(function () {
        assistMounted.current = true
        return function () {
          assistMounted.current = false
          assistRequestRef.current += 1
          chatRequestRef.current += 1
        }
      }, [])
      const modeForAssist = modeDef.id || ''
      useEffect(function () {
        assistRequestRef.current += 1
        chatRequestRef.current += 1
        setAssistState(null)
        setChatState(null)
      }, [modeForAssist])

      function closeAssist() {
        assistRequestRef.current += 1
        setAssistState(null)
      }

      function runAssist(iteration, goal) {
        if (assistBusy || !assistInfo.available || typeof props.onAssist !== 'function') return
        const nextIteration = typeof iteration === 'number' ? iteration : 0
        const nextGoal = typeof goal === 'string' ? goal : ''
        const token = ++assistRequestRef.current
        setAssistState({ busy: true, iteration: nextIteration, goal: nextGoal, prompt: '', notes: '', error: '', model: '' })
        Promise.resolve(props.onAssist(nextIteration, nextGoal)).then(function (r) {
          if (!assistMounted.current || token !== assistRequestRef.current) return
          setAssistState({
            busy: false, iteration: nextIteration, goal: nextGoal,
            prompt: (r && r.prompt) || '',
            notes: (r && r.notes) || '',
            error: '',
            model: (r && r.model) || assistInfo.model || '',
          })
        }).catch(function (e) {
          if (!assistMounted.current || token !== assistRequestRef.current) return
          setAssistState({
            busy: false, iteration: nextIteration, goal: nextGoal,
            prompt: '', notes: '',
            error: String((e && e.message) || e),
            model: '',
          })
        })
      }

      function applyAssist(mode) {
        if (!assistState || !assistState.prompt) return
        if (mode === 'append' && String(prompt || '').trim()) {
          setPrompt(String(prompt).replace(/\s+$/, '') + '\n' + assistState.prompt)
        } else {
          setPrompt(assistState.prompt)
        }
        setAssistState(null)
      }

      function openChat() {
        if (!assistInfo.available) return
        setAssistState(null)
        setChatState(function (prev) {
          return prev || { messages: [], input: '', busy: false, error: '', model: assistInfo.model || '' }
        })
      }

      function closeChat() {
        chatRequestRef.current += 1
        setChatState(null)
      }

      function setChatInput(value) {
        setChatState(function (prev) {
          return prev ? Object.assign({}, prev, { input: value, error: '' }) : prev
        })
      }

      function sendChat(presetText) {
        if (!assistInfo.available || typeof props.onCreativeChat !== 'function') return
        if (chatBusy || !chatState) return
        const content = String(presetText !== undefined ? presetText : chatState.input || '').trim()
        if (!content) return
        const historyMessages = Array.isArray(chatState.messages) ? chatState.messages : []
        const nextMessages = historyMessages.concat([{ role: 'user', content: content }]).slice(-12)
        const token = ++chatRequestRef.current
        setChatState({
          messages: nextMessages,
          input: '',
          busy: true,
          error: '',
          model: chatState.model || assistInfo.model || '',
        })
        Promise.resolve(props.onCreativeChat(nextMessages)).then(function (r) {
          if (!assistMounted.current || token !== chatRequestRef.current) return
          setChatState(function (prev) {
            if (!prev) return prev
            return Object.assign({}, prev, {
              busy: false,
              error: '',
              model: (r && r.model) || prev.model || assistInfo.model || '',
              messages: (prev.messages || []).concat([{ role: 'assistant', content: (r && r.reply) || '' }]),
            })
          })
        }).catch(function (e) {
          if (!assistMounted.current || token !== chatRequestRef.current) return
          setChatState(function (prev) {
            return prev ? Object.assign({}, prev, {
              busy: false,
              error: String((e && e.message) || e),
              input: content,
              messages: historyMessages,
            }) : prev
          })
        })
      }

      function useChatReply(content) {
        const text = String(content || '').trim()
        if (!text) return
        setPrompt(text)
        setChatState(null)
      }

      const validation = composition && composition.validation
      const errors = (validation && validation.errors) || []
      const ok = !!(validation && validation.ok)
      const providerCap = props.providerCapabilities || {}
      const perRequest = Math.max(1, Math.round(Number(providerCap.maxImagesPerRequest) || 1))
      const simple = !!props.simple
      const modeId = modeDef.id || ''
      const currentStylePreset = styles.find(function (s) { return s.value === style }) || styles[0] || { label: '', prompt: '' }
      const styleControl = modeDef.showStyles ? h('div', { key: 'style', className: 'iwb-field' }, [
        h('div', { key: 'head', className: 'iwb-field-head' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
          h('span', { key: 'h', className: 'iwb-field-hint', title: currentStylePreset.prompt || '' }, currentStylePreset.prompt || '跟随参考图'),
        ]),
        h('select', {
          key: 's', className: 'iwb-input', value: style, 'aria-label': '画风预设',
          onChange: function (e) { setStyle(e.target.value) },
        }, styleOptionNodes(styles, styleGroups)),
      ]) : null
      const optionsNode = h(React.Fragment, { key: 'options' }, [
        h('div', { key: 'opts', className: 'iwb-gen-options' }, [
          h('div', { key: 'res', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '分辨率'),
            h('div', { key: 'b', className: 'iwb-seg' }, resolutions.map(function (r) {
              return h('button', {
                key: r, type: 'button', className: cx('iwb-seg-btn', resolution === r && 'active'),
                'aria-pressed': resolution === r, onClick: function () { setResolution(r) },
              }, r)
            })),
          ]),
          h('div', { key: 'cnt', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '张数'),
            h('div', { key: 'b', className: 'iwb-seg' }, [1, 2, 3, 4].map(function (n) {
              return h('button', {
                key: n, type: 'button', className: cx('iwb-seg-btn', count === n && 'active'),
                'aria-pressed': count === n, onClick: function () { setCount(n) },
              }, String(n))
            })),
          ]),
        ]),
        (providerCap.supportsTransparent !== false) ? h('button', {
          key: 'trans', type: 'button',
          className: cx('iwb-toggle', transparent && 'active'),
          'aria-pressed': transparent,
          onClick: function () { setTransparent(function (v) { return !v }) },
        }, [
          h('span', { key: 'c', className: 'iwb-toggle-dot' }),
          '透明背景（PNG，原生 RGBA）',
        ]) : null,
        count > perRequest && perRequest === 1 ? h('div', { key: 'note', className: 'iwb-note' }, providerLabel + ' 单次 1 张，将分 ' + count + ' 次独立请求') : null,
      ])
      const editKindControl = (modeId === 'edit' || modeId === 'style') ? h('div', { key: 'edit-kind', className: 'iwb-edit-kind' }, [
        h('button', {
          key: 'e', type: 'button',
          className: cx('iwb-edit-kind-btn', props.editKind === 'edit' && 'active'),
          onClick: function () { if (props.onEditKind) props.onEditKind('edit') },
        }, '局部修改'),
        h('button', {
          key: 's', type: 'button',
          className: cx('iwb-edit-kind-btn', props.editKind === 'style' && 'active'),
          onClick: function () { if (props.onEditKind) props.onEditKind('style') },
        }, '风格重绘'),
      ]) : null
      const templateNode = h('details', { key: 'templates', className: 'iwb-templates' }, [
        h('summary', { key: 's' }, [
          '提示词模板',
          h('span', { key: 'c', className: 'iwb-preview-len' }, templates.length ? templates.length + ' 个' : '暂无'),
        ]),
        h('div', { key: 'b', className: 'iwb-templates-body' }, [
          h('button', {
            key: 'save', type: 'button', className: 'iwb-btn tiny',
            onClick: function () { if (props.onSaveTemplate) props.onSaveTemplate() },
          }, '＋ 保存当前提示词'),
          templates.length === 0
            ? h('div', { key: 'empty', className: 'iwb-foot-hint' }, '把常用提示词保存为模板，下次点击即可套用。')
            : h('div', { key: 'list', className: 'iwb-template-list' }, templates.map(function (t) {
              const armed = tplDelete === t.id
              return h('div', { key: t.id, className: 'iwb-template-row' }, [
                h('button', {
                  key: 'fav', type: 'button', className: cx('iwb-role-star', t.favorite && 'on'),
                  title: t.favorite ? '取消收藏模板' : '收藏模板',
                  'aria-label': t.favorite ? '取消收藏模板' : '收藏模板',
                  onClick: function (ev) { ev.stopPropagation(); if (props.onToggleTemplateFavorite) props.onToggleTemplateFavorite(t) },
                }, t.favorite ? '★' : '☆'),
                h('div', {
                  key: 'main', role: 'button', tabIndex: 0, className: 'iwb-template-main',
                  title: t.prompt || '',
                  onClick: function () { if (props.onApplyTemplate) props.onApplyTemplate(t) },
                  onKeyDown: function (ev) {
                    if (ev.target !== ev.currentTarget) return
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault()
                      if (props.onApplyTemplate) props.onApplyTemplate(t)
                    }
                  },
                }, [
                  h('div', { key: 'n', className: 'iwb-template-name' }, t.name || '未命名模板'),
                  h('div', { key: 'm', className: 'iwb-template-meta' }, [t.mode || 'free', t.aspect || '', t.resolution || ''].filter(Boolean).join(' · ')),
                ]),
                h('button', {
                  key: 'del', type: 'button', className: cx('iwb-btn tiny', armed && 'danger'),
                  title: armed ? '再次点击确认删除' : '删除模板',
                  onClick: function () {
                    if (!armed) { setTplDelete(t.id); return }
                    setTplDelete('')
                    if (props.onDeleteTemplate) props.onDeleteTemplate(t)
                  },
                }, armed ? '确认' : '×'),
              ])
            })),
        ]),
      ])
      const ASSIST_GOALS = [
        ['更具体', '更具体，补足主体、动作、场景、光线与材质细节'],
        ['更有电影感', '更有电影感与镜头语言，保持原意'],
        ['更简洁', '更简洁，去掉冗余形容词，保留关键设定'],
        ['补全细节', '补全缺失的画面细节，使描述可直接用于生成'],
      ]
      const CHAT_QUICK_ACTIONS = [
        ['3 个画面方向', '请结合当前创作上下文，给我 3 个有明显差异的画面方案；每个写清主体与场景、动作构图、光线氛围，以及适合当前模式的原因。'],
        ['推荐画风', '根据当前画面描述和参考图，从可用画风预设里推荐 2–3 个最合适的，并说明差异和对应的 style 值。'],
        ['诊断提示词', '请检查我当前的提示词，指出缺少的关键画面信息，并给出一版补全后的提示词。'],
        ['镜头与构图', '针对当前画面，给我 2–3 个更有画面感的镜头景别、机位和构图建议。'],
      ]
      const assistNode = assistState ? h('div', { key: 'assist', className: cx('iwb-assist-panel', assistState.error && 'error') }, [
        h('div', { key: 'head', className: 'iwb-assist-head' }, [
          h('span', { key: 't', className: 'iwb-assist-title' }, [
            h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
            'AI 提示词建议',
          ]),
          assistState.busy
            ? h('span', { key: 'm', className: 'iwb-assist-model' }, '思考中…')
            : (assistState.model ? h('span', { key: 'm', className: 'iwb-assist-model', title: assistState.model }, assistState.model) : null),
          h('button', {
            key: 'x', type: 'button', className: 'iwb-icon-btn tiny iwb-assist-close',
            'aria-label': '关闭 AI 建议', title: '返回编辑',
            onClick: closeAssist,
          }, h(Icon, { name: 'x', size: 12 })),
        ]),
        assistState.busy
          ? h('div', { key: 'loading', className: 'iwb-assist-loading' }, [
            h('span', { key: 's', className: 'iwb-spinner' }),
            '正在结合模式与参考素材润色…',
          ])
          : assistState.error
            ? h('div', { key: 'body', className: 'iwb-assist-body' }, [
              h('div', { key: 'err', className: 'iwb-assist-error' }, assistState.error),
              h('div', { key: 'actions', className: 'iwb-assist-actions' }, [
                h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { runAssist(assistState.iteration || 0, assistState.goal || '') } }, '重试'),
                h('button', { key: 'back', type: 'button', className: 'iwb-btn tiny', onClick: closeAssist }, '返回编辑'),
              ]),
            ])
            : h('div', { key: 'body', className: 'iwb-assist-body' }, [
              h('div', { key: 'text', className: 'iwb-assist-prompt' }, assistState.prompt),
              assistState.notes ? h('div', { key: 'notes', className: 'iwb-assist-notes' }, assistState.notes) : null,
              h('div', { key: 'goals', className: 'iwb-assist-goals' }, ASSIST_GOALS.map(function (g) {
                return h('button', {
                  key: g[0], type: 'button', className: cx('iwb-chip iwb-assist-goal', assistState.goal === g[1] && 'active'),
                  disabled: assistBusy,
                  title: '按这个方向重新优化',
                  onClick: function () { runAssist((assistState.iteration || 0) + 1, g[1]) },
                }, g[0])
              })),
              h('div', { key: 'actions', className: 'iwb-assist-actions' }, [
                h('button', { key: 'replace', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { applyAssist('replace') } }, '替换提示词'),
                h('button', { key: 'append', type: 'button', className: 'iwb-btn tiny', onClick: function () { applyAssist('append') } }, '追加到末尾'),
                h('button', { key: 'again', type: 'button', className: 'iwb-btn tiny', onClick: function () { runAssist((assistState.iteration || 0) + 1, assistState.goal || '') } }, '换一版'),
              ]),
            ]),
      ]) : null
      const chatNode = chatState ? h('div', { key: 'chat', className: 'iwb-assist-panel iwb-chat-panel' }, [
        h('div', { key: 'head', className: 'iwb-assist-head' }, [
          h('span', { key: 't', className: 'iwb-assist-title' }, [
            h(Icon, { key: 'i', name: 'chat', size: 12 }),
            'AI 创作助手',
          ]),
          chatState.busy
            ? h('span', { key: 'm', className: 'iwb-assist-model' }, '思考中…')
            : (chatState.model ? h('span', { key: 'm', className: 'iwb-assist-model', title: chatState.model }, chatState.model) : null),
          h('button', {
            key: 'x', type: 'button', className: 'iwb-icon-btn tiny iwb-assist-close',
            'aria-label': '关闭 AI 创作助手', title: '返回编辑',
            onClick: closeChat,
          }, h(Icon, { name: 'x', size: 12 })),
        ]),
        h('div', { key: 'chips', className: 'iwb-chat-chips' }, CHAT_QUICK_ACTIONS.map(function (x) {
          return h('button', {
            key: x[0], type: 'button', className: 'iwb-chip iwb-chat-chip',
            disabled: chatBusy,
            onClick: function () { sendChat(x[1]) },
          }, x[0])
        })),
        h('div', { key: 'messages', className: 'iwb-chat-messages' },
          chatState.messages && chatState.messages.length
            ? chatState.messages.map(function (msg, i) {
              const isUser = msg.role === 'user'
              return h('div', { key: i, className: cx('iwb-chat-msg', isUser ? 'user' : 'assistant') }, [
                h('div', { key: 'role', className: 'iwb-chat-role' }, isUser ? '你' : '创作助手'),
                h('div', { key: 'content', className: 'iwb-chat-content' }, msg.content),
                !isUser ? h('div', { key: 'acts', className: 'iwb-chat-msg-actions' }, [
                  h('button', {
                    key: 'use', type: 'button', className: 'iwb-btn tiny',
                    title: '把这条回复填入提示词后继续编辑',
                    onClick: function () { useChatReply(msg.content) },
                  }, '填入提示词'),
                ]) : null,
              ])
            })
            : h('div', { key: 'empty', className: 'iwb-chat-empty' }, [
              h(Icon, { key: 'i', name: 'sparkles', size: 18 }),
              h('div', { key: 'a' }, '让 DSH 对话模型一起想'),
              h('div', { key: 'b' }, '会结合当前模式、提示词、画风与参考图回答，可问灵感、方案对比、风格推荐或提示词诊断。'),
            ])),
        chatState.busy ? h('div', { key: 'thinking', className: 'iwb-chat-thinking' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在思考…']) : null,
        chatState.error ? h('div', { key: 'err', className: 'iwb-assist-error iwb-chat-error' }, chatState.error) : null,
        h('div', { key: 'compose', className: 'iwb-chat-compose' }, [
          h('textarea', {
            key: 'ta', className: 'iwb-textarea iwb-chat-input', rows: 2,
            value: chatState.input || '',
            placeholder: '问灵感、比方案、推荐画风、检查提示词…（Enter 发送，Shift+Enter 换行）',
            'aria-label': 'AI 创作助手输入',
            onChange: function (e) { setChatInput(e.target.value) },
            onKeyDown: function (e) {
              if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault()
                sendChat()
              }
            },
          }),
          h('button', {
            key: 'send', type: 'button', className: 'iwb-btn primary small iwb-chat-send',
            disabled: chatBusy || !String(chatState.input || '').trim(),
            onClick: function () { sendChat() },
          }, chatBusy ? '思考中…' : '发送'),
        ]),
      ]) : null
      const previewNode = composition && composition.fullPrompt ? h('details', { key: 'preview', className: 'iwb-preview-box' }, [
        h('summary', { key: 's' }, [
          '完整提示词预览',
          h('span', { key: 'len', className: 'iwb-preview-len' }, (composition.promptChars || 0) + ' / ' + (composition.maxChars || 300) + ' 字' + (composition.compacted ? ' · 已压缩' : '')),
        ]),
        h('pre', { key: 'p', className: 'iwb-prompt-pre' }, composition.fullPrompt),
        composition.compacted ? h('div', { key: 'api', className: 'iwb-preview-sub' }, '实际发送（精简）：') : null,
        composition.compacted ? h('pre', { key: 'api2', className: 'iwb-prompt-pre' }, composition.apiPrompt) : null,
      ]) : (composeLoading ? h('div', { key: 'cl', className: 'iwb-note' }, '组装提示词中…') : null)

      const assistantNode = chatState ? chatNode : (assistState ? assistNode : null)
      const projectRow = h('div', { key: 'project', className: 'iwb-project-row' }, [
        h('span', { key: 'l', className: 'iwb-project-row-label' }, '项目'),
        h('select', {
          key: 's', className: 'iwb-input iwb-project-select', value: project ? project.id : '',
          'aria-label': '当前创作项目',
          onChange: function (e) { if (props.onSelectProject) props.onSelectProject(e.target.value) },
        }, [
          h('option', { key: '', value: '' }, '不关联项目'),
        ].concat(projects.map(function (p) { return h('option', { key: p.id, value: p.id }, p.name || '未命名项目') }))),
        h('button', {
          key: 'm', type: 'button', className: 'iwb-btn tiny', title: '管理创作项目与 Style Bible / 分镜',
          onClick: function () { if (props.onOpenProjectManager) props.onOpenProjectManager() },
        }, project ? 'Style Bible' : '项目'),
      ])
      return h('aside', { className: 'iwb-right' }, [
        h('div', { key: 'head', className: 'iwb-section-head' }, [
        h('span', { key: 't', className: 'iwb-section-title' }, '提示词与生成'),
        h('span', { key: 's', className: 'iwb-section-sub' }, providerLabel),
        ]),
        projectRow,
        assistantNode || h('div', { key: 'form', className: 'iwb-prompt-form' }, [
          editKindControl,
          h('div', { key: 'pl', className: 'iwb-field iwb-prompt-field' }, [
            h('div', { key: 'head', className: 'iwb-field-head' }, [
              h('label', { key: 'l', className: 'iwb-field-label', htmlFor: 'iwb-prompt-textarea' }, modeDef.promptLabel || '画面描述'),
              h('div', { key: 'acts', className: 'iwb-prompt-head-actions' }, [
                h('button', {
                  key: 'assist', type: 'button',
                  className: cx('iwb-assist-trigger', prompt.trim() && 'has-text', assistBusy && 'busy'),
                  disabled: !assistInfo.available || assistBusy || busy,
                  'aria-busy': assistBusy,
                  title: assistInfo.available
                    ? '用 DSH 当前对话模型' + (assistInfo.model ? '（' + assistInfo.model + '）' : '') + '优化提示词'
                    : 'DSH 尚未配置可用对话模型，请先在 DSH 设置中选择模型',
                  onClick: function () { runAssist(0) },
                }, [
                  h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
                  assistBusy ? 'AI 思考中…' : (prompt.trim() ? 'AI 优化' : 'AI 帮写'),
                ]),
                h('button', {
                  key: 'chat', type: 'button',
                  className: cx('iwb-assist-trigger iwb-chat-trigger', chatBusy && 'busy'),
                  disabled: !assistInfo.available || busy,
                  title: assistInfo.available
                    ? '用 DSH 当前对话模型做灵感问答、方案对比、风格推荐与提示词诊断'
                    : 'DSH 尚未配置可用对话模型，请先在 DSH 设置中选择模型',
                  onClick: openChat,
                }, [
                  h(Icon, { key: 'i', name: 'chat', size: 12 }),
                  '灵感问答',
                ]),
              ]),
            ]),
            h('textarea', {
              key: 'ta', id: 'iwb-prompt-textarea', className: 'iwb-textarea', rows: simple ? 4 : 7,
              value: prompt,
              placeholder: simple ? '描述想改动的部分或画面要求…' : '描述你想要的画面，越具体越好…',
              onChange: function (e) { setPrompt(e.target.value) },
            }),
          ]),
          h('details', {
            key: 'requirement', className: 'iwb-req-details',
            onToggle: function (ev) {
              if (!ev.currentTarget.open) return
              if (typeof ev.currentTarget.scrollIntoView === 'function') {
                try { ev.currentTarget.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
              }
            },
          }, [
            h('summary', { key: 's', className: 'iwb-req-summary', title: requirement || '未附加自动要求' }, [
              h('span', { key: 'l', className: 'iwb-req-label' }, '自动要求'),
              h('span', { key: 'v', className: 'iwb-req-value' }, requirement || '未附加'),
            ]),
            h('div', { key: 'b', className: 'iwb-req-body' }, [
              h('textarea', {
                key: 'ta', className: 'iwb-textarea iwb-req-textarea', rows: 2,
                value: requirement,
                placeholder: '留空则不自动附加要求',
                onChange: function (e) { if (props.setRequirement) props.setRequirement(e.target.value) },
              }),
              h('div', { key: 'row', className: 'iwb-req-row' }, [
                h('span', { key: 'h', className: 'iwb-foot-hint' }, '会作为「要求」拼进完整提示词；过长时自动压缩。'),
                h('button', {
                  key: 'reset', type: 'button', className: 'iwb-link-btn',
                  disabled: requirement === defaultRequirement,
                  title: '恢复当前模式的默认要求',
                  onClick: function () { if (props.onResetRequirement) props.onResetRequirement() },
                }, '恢复默认'),
              ]),
            ]),
          ]),
          templateNode,
          (!simple || modeId === 'style') ? styleControl : null,
          h('div', { key: 'aspect', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
            h('div', { key: 'g', className: cx('iwb-aspect-grid', simple && 'compact') }, aspects.map(function (a) {
              const box = aspectBox(a)
              return h('button', {
                key: a, type: 'button',
                className: cx('iwb-aspect-btn', aspect === a && 'active'),
                'aria-pressed': aspect === a,
                title: a + ' · ' + (aspectLabels[a] || a),
                onClick: function () { setAspect(a) },
              }, [
                h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
                  h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
                h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
              ])
            })),
          ]),
          simple
            ? h('details', { key: 'advanced', className: 'iwb-simple-advanced' }, [
              h('summary', { key: 's' }, '更多设置 · ' + resolution + ' · ' + count + ' 张' + (transparent ? ' · 透明背景' : '')),
              h('div', { key: 'body', className: 'iwb-simple-advanced-body' }, [
                (modeDef.showStyles && modeId !== 'style') ? styleControl : null,
                optionsNode,
                previewNode,
              ]),
            ])
            : [optionsNode, previewNode],
        ]),
        assistantNode ? null : h('div', { key: 'footer', className: 'iwb-prompt-footer' }, [
          errors.length > 0 && !busy ? h('div', { key: 'err', className: 'iwb-validation' }, errors.map(function (e, i) { return h('div', { key: i }, '· ' + e) })) : null,
          composeError ? h('div', { key: 'cerr', className: 'iwb-validation' }, composeError) : null,
          h('div', { key: 'actions', className: 'iwb-gen-actions' }, [
            h('button', {
              key: 'fill', type: 'button', className: 'iwb-btn', disabled: busy,
              title: '把当前提示词与参考图带入对话输入框（会切换到对话面板）',
              onClick: onFillChat,
            }, '带入对话'),
            h('button', {
              key: 'go', type: 'button', className: 'iwb-btn primary big', disabled: busy || !ok,
              onClick: onGenerate,
            }, busy ? [h('span', { key: 's', className: 'iwb-spinner' }), '生成中…'] : (modeDef.button || '开始生成')),
            busy && job && job.id ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn danger', title: '取消当前生成任务', onClick: onCancel }, '取消') : null,
          ]),
          busy && job ? h('div', { key: 'job', className: 'iwb-job-line' }, [
            h('span', { key: 'sp', className: 'iwb-spinner' }),
            h('span', { key: 'st' }, job.stage || '生成中…'),
          ]) : null,
          job && (job.status === 'failed' || job.status === 'cancelled') && job.error ? h('div', { key: 'jerr', className: 'iwb-validation' }, job.error) : null,
          simple ? null : h('div', { key: 'hint', className: 'iwb-foot-hint' }, '图片生成可能需要几十秒；结果会保存到本地 outputs 目录。'),
        ]),
      ])
    }

    // ---- 结果与历史 -----------------------------------------------------------

    function HistoryCard(props) {
      const r = props.record
      const onReuse = props.onReuse
      const onFillChat = props.onFillChat
      const onOpenImage = props.onOpenImage
      const onFavorite = props.onFavorite
      const onDelete = props.onDelete
      const onReuseParams = props.onReuseParams
      const onRetry = props.onRetry
      const onDownload = props.onDownload
      const onSaveAsset = props.onSaveAsset
      const onUseAsRoleRef = props.onUseAsRoleRef
      const onSetBaseline = props.onSetBaseline
      const onCompare = props.onCompare
      const onViewPrompt = props.onViewPrompt
      const onReview = props.onReview
      const compareSelected = !!props.compareSelected
      const busy = !!props.busy
      const [deleteArmed, setDeleteArmed] = useState(false)
      const moreRef = useRef(null)
      const path = r.files && r.files[0] ? historyImagePath(r.id, 0) : ''
      const done = r.status === 'done'
      const ok = done && path
      const usageLine = resultUsageText(r)
      const roleGroups = roleUsageOfRecord(r)
      const roleUsage = roleUsageText(r)
      const review = r.review && typeof r.review === 'object' ? r.review : null
      function closeMore() { if (moreRef.current) moreRef.current.open = false }
      function handleDeleteClick() {
        if (!deleteArmed) { setDeleteArmed(true); return }
        setDeleteArmed(false)
        closeMore()
        if (onDelete) onDelete(r)
      }
      return h('div', { className: cx('iwb-result-card', r.favorite && 'favorite', compareSelected && 'compare-selected') }, [
        h('div', { key: 'media', className: 'iwb-result-media' },
          ok
            ? h(Img, { path: path, alt: r.prompt || '生成结果', onClick: function () { onOpenImage(path, r.prompt || '') } })
            : h('div', { className: 'iwb-result-fail' }, h(Icon, { name: ok ? 'image' : 'x', size: 20 }), h('span', null, r.status === 'failed' ? '生成失败' : r.status === 'cancelled' ? '已取消' : '无图片'))),
        h('div', { key: 'body', className: 'iwb-result-body' }, [
          h('div', { key: 'top', className: 'iwb-result-top' }, [
            h('button', {
              key: 'prompt', type: 'button', className: 'iwb-result-prompt iwb-result-prompt-btn',
              title: (r.prompt || '') + ' · 点击查看本次执行的完整提示词',
              onClick: function () { if (onViewPrompt) onViewPrompt(r) },
            }, r.prompt || '（无提示词）'),
            h('button', {
              key: 'fav', type: 'button', className: cx('iwb-result-fav', r.favorite && 'on'),
              title: r.favorite ? '取消收藏' : '收藏这条记录',
              onClick: function () { if (onFavorite) onFavorite(r) },
            }, r.favorite ? '★' : '☆'),
          ]),
          r.status !== 'done' && r.error ? h('div', { key: 'err', className: 'iwb-result-error' }, r.error) : null,
          h('div', { key: 'meta', className: 'iwb-result-meta' }, [
            formatTime(r.updatedAt || r.createdAt),
            r.model ? ' · ' + r.model : '',
            r.resolution ? ' · ' + r.resolution : '',
            r.aspect ? ' · ' + r.aspect : '',
          ].join('')),
          usageLine ? h('div', { key: 'usage', className: 'iwb-result-usage', title: JSON.stringify(r.meta || {}).slice(0, 500) }, usageLine) : null,
          roleUsage ? h('div', { key: 'roles', className: 'iwb-result-roles', title: roleUsage }, roleUsage) : null,
          review ? h('button', {
            key: 'review-line', type: 'button', className: cx('iwb-result-review', Number(review.overall) >= 85 ? 'good' : Number(review.overall) >= 70 ? 'warn' : 'bad'),
            title: '点击查看 AI 评图详情',
            onClick: function () { if (onReview) onReview(r) },
          }, 'AI 评图 ' + (review.overall ?? '-') + ' 分' + (Array.isArray(review.issues) && review.issues.length ? ' · ' + review.issues.length + ' 个问题' : '')) : null,
          h('div', { key: 'actions', className: 'iwb-result-actions' }, done ? [
            h('button', { key: 'reuse', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { onReuse(r) } }, '用于修改'),
            roleGroups.length && onSetBaseline ? h('button', { key: 'baseline', type: 'button', className: 'iwb-btn tiny', title: '把这张结果设为本次所用角色的新基准 / 主参考', onClick: function () { onSetBaseline(r) } }, '设为基准') : null,
            h('button', { key: 'review', type: 'button', className: 'iwb-btn tiny', title: '用 DSH 视觉模型评审这张图', onClick: function () { if (onReview) onReview(r) } }, 'AI 评图'),
            h('button', { key: 'download', type: 'button', className: 'iwb-btn tiny', title: '下载原图到本机', onClick: function () { if (onDownload) onDownload(r) } }, '下载'),
            h('button', { key: 'asset', type: 'button', className: 'iwb-btn tiny', title: '保存到本地素材库', onClick: function () { if (onSaveAsset) onSaveAsset(r) } }, '存素材'),
            h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', onClick: function () { onOpenImage(path, r.prompt || '') } }, '大图'),
          ] : [
            h('button', {
              key: 'retry', type: 'button', className: 'iwb-btn tiny primary', disabled: busy,
              title: '使用保存的原始提示词与参考图来源重新提交生成',
              onClick: function () { if (onRetry) onRetry(r) },
            }, '重试'),
            h('button', { key: 'params', type: 'button', className: 'iwb-btn tiny', title: '把提示词、模式、画幅和分辨率带回创作台', onClick: function () { if (onReuseParams) onReuseParams(r) } }, '复用参数'),
            h('button', { key: 'del', type: 'button', className: cx('iwb-btn tiny', deleteArmed && 'danger confirm'), onClick: handleDeleteClick }, deleteArmed ? '确认删除' : '删除'),
          ]),
          done ? h('details', { key: 'more', ref: moreRef, className: 'iwb-result-more' }, [
            h('summary', { key: 's', className: 'iwb-result-more-summary' }, '更多操作'),
            h('div', { key: 'menu', className: 'iwb-result-more-menu' }, [
              h('button', { key: 'fill', type: 'button', className: 'iwb-btn tiny', title: '把结果图与提示词带入对话输入框', onClick: function () { closeMore(); onFillChat(r) } }, '带入对话'),
              h('button', { key: 'role-ref', type: 'button', className: 'iwb-btn tiny', title: '设为角色库中某个角色的参考图', onClick: function () { closeMore(); if (onUseAsRoleRef) onUseAsRoleRef(r) } }, '角色参考'),
              h('button', { key: 'review', type: 'button', className: 'iwb-btn tiny', title: '用 DSH 视觉模型评审这张图', onClick: function () { closeMore(); if (onReview) onReview(r) } }, 'AI 评图'),
              h('button', {
                key: 'compare', type: 'button',
                className: cx('iwb-btn tiny', compareSelected && 'active'),
                title: compareSelected ? '取消对比选择' : '选择两条结果进行 A/B 对比',
                onClick: function () { closeMore(); if (onCompare) onCompare(r) },
              }, compareSelected ? '已选 A' : '对比'),
              h('button', { key: 'params', type: 'button', className: 'iwb-btn tiny', title: '把提示词、模式、画幅和分辨率带回创作台', onClick: function () { closeMore(); if (onReuseParams) onReuseParams(r) } }, '复用参数'),
              h('button', { key: 'del', type: 'button', className: cx('iwb-btn tiny danger', deleteArmed && 'confirm'), onClick: handleDeleteClick }, deleteArmed ? '确认删除' : '删除'),
            ]),
          ]) : null,
        ]),
      ])
    }

    const HistoryCardMemo = React.memo(HistoryCard)

    function ResultsPanel(props) {
      const history = props.history
      const job = props.job
      const onReuse = props.onReuse
      const onFillChat = props.onFillChat
      const onOpenImage = props.onOpenImage
      const onFavorite = props.onFavorite
      const onDelete = props.onDelete
      const onReuseParams = props.onReuseParams
      const onRetry = props.onRetry
      const onDownload = props.onDownload
      const onSaveAsset = props.onSaveAsset
      const onUseAsRoleRef = props.onUseAsRoleRef
      const onSetBaseline = props.onSetBaseline
      const onCompare = props.onCompare
      const onViewPrompt = props.onViewPrompt
      const onReview = props.onReview
      const compareAId = props.compareAId || ''
      const busy = !!props.busy
      const refresh = props.onRefresh
      const loading = props.loading
      const onLoadMore = props.onLoadMore
      const hasMore = !!props.hasMore
      const loadingMore = !!props.loadingMore
      const total = props.total || 0
      const query = props.query || ''
      const favoriteOnly = !!props.favoriteOnly
      const activeItems = (job && job.status === 'running' && job.items) ? job.items : []
      const list = useMemo(function () {
        return (history || []).filter(function (r) { return r && r.id && ['done', 'failed', 'cancelled'].indexOf(r.status) >= 0 })
      }, [history])

      return h('section', { className: 'iwb-results' }, [
        h('div', { key: 'bar', className: 'iwb-results-bar' }, [
          h('div', { key: 'l', className: 'iwb-row iwb-results-title' }, [
            h('span', { key: 't', className: 'iwb-section-title' }, '生成结果'),
            h('span', { key: 'c', className: 'iwb-section-sub' }, list.length ? '最近 ' + list.length + ' 条' + (total ? ' / 共 ' + total + ' 条' : '') : ''),
          ]),
          h('div', { key: 'tools', className: 'iwb-history-tools' }, [
            h(SearchInput, {
              key: 'q', className: 'iwb-history-search', value: query,
              placeholder: '搜索历史提示词 / 模型 / 错误',
              onChange: function (e) { if (props.onQueryChange) props.onQueryChange(e.target.value) },
              onClear: function () { if (props.onQueryChange) props.onQueryChange('') },
            }),
            h('button', {
              key: 'fav', type: 'button', className: cx('iwb-chip', favoriteOnly && 'active'),
              'aria-pressed': favoriteOnly,
              title: '只显示收藏的生成记录',
              onClick: function () { if (props.onFavoriteOnlyChange) props.onFavoriteOnlyChange(!favoriteOnly) },
            }, [h('span', { key: 'i', className: 'iwb-hico' }, h(Icon, { name: 'star', size: 12 })), '仅收藏']),
            h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny iwb-results-refresh', onClick: refresh, disabled: loading }, [
              h(Icon, { key: 'i', name: 'refresh', size: 12, className: loading ? 'iwb-spinning' : undefined }), '刷新',
            ]),
          ]),
        ]),
        activeItems.length > 0 ? h('div', { key: 'live', className: 'iwb-live-row' }, activeItems.map(function (it) {
          return h('div', { key: it.index, className: 'iwb-live-card' }, [
            it.status === 'done' && it.filePath
              ? h(Img, { key: 'im', path: it.filePath, alt: '生成中', onClick: function () { onOpenImage(it.filePath, '') } })
              : h('div', { key: 'ph', className: 'iwb-live-ph' }, [
                it.status === 'failed' || it.status === 'cancelled' ? h(Icon, { key: 'i', name: 'x', size: 16 }) : h('span', { key: 's', className: 'iwb-spinner' }),
                h('span', { key: 't' }, it.status === 'queued' ? '排队中' : it.status === 'running' ? '生成中' : it.status === 'failed' ? '失败' : '已取消'),
              ]),
            it.error ? h('div', { key: 'e', className: 'iwb-live-err' }, it.error) : null,
          ])
        })) : null,
        h('div', { key: 'list', className: 'iwb-history-row' },
          loading && list.length === 0
            ? h('div', { className: 'iwb-empty' }, '读取历史…')
            : list.length === 0
              ? h('div', { className: 'iwb-empty' }, (query || favoriteOnly) ? '没有匹配的生成记录。' : '还没有生成记录，填写描述后生成第一张图吧。')
              : list.map(function (r) {
                return h(HistoryCardMemo, {
                  key: r.id, record: r, onReuse: onReuse, onFillChat: onFillChat, onOpenImage: onOpenImage,
                  onFavorite: onFavorite, onDelete: onDelete, onReuseParams: onReuseParams,
                  onRetry: onRetry, busy: busy,
                  onDownload: onDownload, onSaveAsset: onSaveAsset, onUseAsRoleRef: onUseAsRoleRef,
                  onSetBaseline: onSetBaseline,
                  onCompare: onCompare, onViewPrompt: onViewPrompt, onReview: onReview, compareSelected: compareAId === r.id,
                })
              }),
        ),
        hasMore ? h('div', { key: 'more', className: 'iwb-history-more' }, [
          h('button', { key: 'b', type: 'button', className: 'iwb-btn small', disabled: loadingMore, onClick: onLoadMore }, loadingMore ? '加载中…' : '加载更多历史'),
        ]) : null,
      ])
    }

    const ASSET_SAVE_CATEGORIES = [['outfits', '服饰'], ['scenes', '场景'], ['props', '道具'], ['hairs', '发型'], ['poses', '姿势']]
    const ROLE_REF_ROLE_OPTIONS = ['封面', '脸部', '头像', '全身', '三视图', '转面板', '表情', '服装', '姿势', '参考图']
    const ROLE_KIND_LABELS = { portrait: '头像', fullBody: '全身图', threeView: '转面板', expression: '表情', turnaround: '转面板' }
    function roleKindLabel(kind) { return ROLE_KIND_LABELS[kind] || '参考图' }
    const BASELINE_SOURCE_LABELS = { manual: '手动设置', history: '生成结果采纳', consistency: '一致性测试采纳', generate: '角色生成', initial: '初始主参考' }
    function roleBaselineSourceLabel(source) { return BASELINE_SOURCE_LABELS[source] || (source ? String(source) : '') }
    const JOB_KIND_LABELS = { generate: '图片生成', 'tool-generate': '对话生图', 'batch-generate': '批量生成', 'role-generate': '角色参考图', 'role-consistency': '角色一致性测试', 'asset-extract': '素材提取', task: '后台任务' }

    function SaveHistoryAssetModal(props) {
      const record = props.record
      const onClose = props.onClose
      const toast = props.toast
      const onSaved = props.onSaved
      const [category, setCategory] = useState('outfits')
      const [name, setName] = useState(String((record && record.prompt) || '生成结果').trim().slice(0, 40) || '生成结果')
      const [tags, setTags] = useState('')
      const [description, setDescription] = useState(String((record && record.prompt) || ''))
      const [busy, setBusy] = useState(false)
      const dialogRef = useRef(null)
      useDialogA11y(true, onClose, dialogRef)
      async function submit() {
        if (busy || !record) return
        setBusy(true)
        try {
          const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/library', {
            category: category,
            name: String(name || '').trim() || '生成结果',
            tags: tags,
            description: description,
          })
          if (onSaved) onSaved(res && res.entry)
          if (toast) toast('已保存到本地素材库', 'success')
          onClose()
        } catch (e) {
          if (toast) toast('保存素材失败：' + String((e && e.message) || e), 'error')
        } finally { setBusy(false) }
      }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
      }, h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-save-asset-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-save-asset-title', className: 'iwb-modal-title' }, '存为本地素材'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '把这条生成结果保存到素材库，方便之后复用'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭保存素材', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, [
          h(Field, { key: 'cat', label: '素材类型' },
            h('select', { className: 'iwb-input', value: category, onChange: function (e) { setCategory(e.target.value) } },
              ASSET_SAVE_CATEGORIES.map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'name', label: '素材名称' },
            h('input', { type: 'text', className: 'iwb-input', value: name, onChange: function (e) { setName(e.target.value) } })),
          h(Field, { key: 'tags', label: '标签', hint: '用逗号分隔' },
            h('input', { type: 'text', className: 'iwb-input', value: tags, placeholder: '例如：连衣裙, 学院风', onChange: function (e) { setTags(e.target.value) } })),
          h(Field, { key: 'desc', label: '素材描述' },
            h('textarea', { className: 'iwb-textarea', rows: 4, value: description, onChange: function (e) { setDescription(e.target.value) } })),
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'note', className: 'iwb-foot-note' }, '图片会复制到本地素材库，原生成结果保持不变'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
            h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存素材'),
          ]),
        ]),
      ]))
    }

    function HistoryToRoleRefModal(props) {
      const record = props.record
      const roles = Array.isArray(props.roles) ? props.roles : []
      const onClose = props.onClose
      const toast = props.toast
      const onSaved = props.onSaved
      const isBaseline = props.mode === 'baseline'
      const defaults = isBaseline ? baselineDefaultsForRecord(record) : { label: '生成结果', refRole: '参考图' }
      const initialRoleId = props.defaultRoleId && roles.some(function (r) { return r.id === props.defaultRoleId })
        ? props.defaultRoleId
        : (roles[0] ? roles[0].id : '')
      const [roleId, setRoleId] = useState(initialRoleId)
      const [label, setLabel] = useState(props.defaultLabel || defaults.label)
      const [refRole, setRefRole] = useState(props.defaultRefRole || defaults.refRole)
      const [primary, setPrimary] = useState(isBaseline ? true : false)
      const [busy, setBusy] = useState(false)
      const dialogRef = useRef(null)
      useDialogA11y(true, onClose, dialogRef)
      async function submit() {
        if (busy || !record) return
        if (!roleId) { if (toast) toast('角色库还没有角色，请先创建角色', 'error'); return }
        setBusy(true)
        try {
          const finalLabel = String(label || '').trim() || (isBaseline ? '基准参考' : '生成结果')
          const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/refs/from-history', {
            historyId: record.id,
            index: 0,
            name: finalLabel,
            label: finalLabel,
            refRole: refRole,
            primary: isBaseline ? true : primary,
            source: isBaseline ? 'history' : 'history',
            note: isBaseline ? '从生成结果采纳为角色基准' : '从生成结果设为角色参考',
          })
          if (onSaved && res && res.role) onSaved(res.role)
          if (toast) toast(isBaseline ? '已设为角色基准' : '已设为角色参考图', 'success')
          onClose()
        } catch (e) {
          if (toast) toast((isBaseline ? '设置角色基准失败：' : '设置角色参考失败：') + String((e && e.message) || e), 'error')
        } finally { setBusy(false) }
      }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
      }, h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-role-ref-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-role-ref-title', className: 'iwb-modal-title' }, isBaseline ? '设为角色基准' : '设为角色参考图'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, isBaseline
              ? '把这张结果复制进角色参考图并设为主参考 / 新基准，后续生成会优先参考它'
              : '选择角色后会把这张结果复制进角色参考图并生成新版本'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭设为角色参考', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, roles.length === 0
          ? h('div', { key: 'empty', className: 'iwb-empty' }, ['角色库还没有角色', h('div', { key: 's', className: 'iwb-empty-sub' }, '请先到「角色库」创建角色，再回来设为参考图')])
          : [
            h(Field, { key: 'role', label: '目标角色' },
              h('select', { className: 'iwb-input', value: roleId, onChange: function (e) { setRoleId(e.target.value) } },
                roles.map(function (r) { return h('option', { key: r.id, value: r.id }, r.name || r.id) }))),
            h(Field, { key: 'label', label: isBaseline ? '基准标签' : '参考图标签' },
              h('input', { type: 'text', className: 'iwb-input', value: label, onChange: function (e) { setLabel(e.target.value) } })),
            h(Field, { key: 'rr', label: '参考图类型' },
              h('select', { className: 'iwb-input', value: refRole, onChange: function (e) { setRefRole(e.target.value) } },
                ROLE_REF_ROLE_OPTIONS.map(function (x) { return h('option', { key: x, value: x }, x) }))),
            h('label', { key: 'primary', className: 'iwb-check-row' }, [
              h('input', { key: 'i', type: 'checkbox', checked: isBaseline ? true : primary, disabled: isBaseline, onChange: function (e) { setPrimary(e.target.checked) } }),
              h('span', { key: 't' }, '设为主参考图 / 角色基准'),
            ]),
          ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'note', className: 'iwb-foot-note' }, '角色处于「已锁定」状态时无法添加参考图'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
            h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy || roles.length === 0, onClick: submit }, busy ? '保存中…' : (isBaseline ? '设为基准' : '设为参考图')),
          ]),
        ]),
      ]))
    }

    function CompareModal(props) {
      const a = props.a
      const b = props.b
      const onClose = props.onClose
      const dialogRef = useRef(null)
      useDialogA11y(!!(a && b), onClose, dialogRef)
      if (!a || !b) return null
      const card = function (record, label) {
        const path = historyImagePath(record.id, 0)
        return h('div', { key: label, className: 'iwb-compare-col' }, [
          h('div', { key: 'h', className: 'iwb-row' }, [
            h('span', { key: 'l', className: 'iwb-pill ok' }, label),
            h('span', { key: 't', className: 'iwb-foot-hint' }, formatTime(record.updatedAt || record.createdAt)),
          ]),
          h('div', { key: 'im', className: 'iwb-compare-img' }, h(Img, { path: path, alt: record.prompt || label })),
          h('div', { key: 'p', className: 'iwb-compare-prompt' }, record.prompt || '（无提示词）'),
          h('div', { key: 'm', className: 'iwb-foot-hint' }, [record.model, record.resolution, record.aspect, resultUsageText(record)].filter(Boolean).join(' · ')),
        ])
      }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
      }, h('div', { className: 'iwb-modal iwb-compare-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-compare-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-compare-title', className: 'iwb-modal-title' }, 'A/B 对比'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '并排查看两条生成结果的构图与细节'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 A/B 对比', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body iwb-compare-body' }, [card(a, 'A'), card(b, 'B')]),
      ]))
    }

    function TaskCenterModal(props) {
      const open = props.open
      const jobs = Array.isArray(props.jobs) ? props.jobs : []
      const onClose = props.onClose
      const dialogRef = useRef(null)
      useDialogA11y(open, onClose, dialogRef)
      if (!open) return null
      function statusLabel(status) {
        return status === 'running' ? '进行中' : status === 'done' ? '已完成' : status === 'cancelled' ? '已取消' : '失败'
      }
      const body = props.loading && jobs.length === 0
        ? h('div', { key: 'loading', className: 'iwb-modal-loading' }, '读取任务中…')
        : jobs.length === 0
          ? h('div', { key: 'empty', className: 'iwb-empty' }, ['还没有后台任务', h('div', { key: 's', className: 'iwb-empty-sub' }, '生成图片、角色参考图或一致性测试时会出现在这里')])
          : h('div', { key: 'list', className: 'iwb-task-list' }, jobs.map(function (job) {
            const kindLabel = JOB_KIND_LABELS[job.kind] || job.kind || '后台任务'
            const isRole = job.kind === 'role-generate' || job.kind === 'role-consistency' || job.kind === 'role'
            const isAsset = job.kind === 'asset-extract'
            const running = job.status === 'running'
            return h('div', { key: job.id, className: 'iwb-task-row' }, [
              h('div', { key: 'main', className: 'iwb-task-main' }, [
                h('div', { key: 'top', className: 'iwb-row' }, [
                  h('span', { key: 'k', className: 'iwb-pill' }, kindLabel),
                  h('span', { key: 'st', className: cx('iwb-pill', job.status === 'done' && 'ok', job.status === 'failed' && 'lock') }, statusLabel(job.status)),
                  h('span', { key: 't', className: 'iwb-foot-hint' }, formatTime(new Date(job.createdAt || Date.now()).toISOString())),
                ]),
                h('div', { key: 'stage', className: 'iwb-task-stage' }, job.stage || (running ? '进行中…' : statusLabel(job.status))),
                h('div', { key: 'meta', className: 'iwb-foot-hint' }, [
                  job.count > 1 ? '完成 ' + job.completed + ' / ' + job.count : '',
                  Number(job.cancelled) > 0 ? '已取消 ' + Number(job.cancelled) : '',
                  job.elapsedMs ? '耗时 ' + formatDurationMs(job.elapsedMs) : '',
                  job.roleId ? '角色 ' + job.roleId : '',
                  job.sessionId ? '会话 ' + String(job.sessionId).slice(-8) : '',
                ].filter(Boolean).join(' · ')),
                job.error ? h('div', { key: 'err', className: 'iwb-live-err' }, job.error) : null,
                (Array.isArray(job.prompts) && job.prompts.length) || job.apiPrompt || job.fullPrompt || job.prompt ? h('details', { key: 'prompt', className: 'iwb-task-prompt' }, [
                  h('summary', { key: 's', className: 'iwb-task-prompt-summary' }, [
                    '本次执行提示词',
                    Array.isArray(job.prompts) && job.prompts.length > 1 ? '（' + job.prompts.length + ' 个）' : '',
                    job.model ? ' · ' + job.model : '',
                  ].join('')),
                  h('div', { key: 'b', className: 'iwb-task-prompt-body' }, h(PromptExecutionList, {
                    prompts: job.prompts,
                    prompt: job.prompt,
                    fullPrompt: job.fullPrompt,
                    apiPrompt: job.apiPrompt,
                    compacted: job.fullPrompt && job.apiPrompt && job.fullPrompt !== job.apiPrompt,
                  })),
                ]) : null,
              ]),
              h('div', { key: 'actions', className: 'iwb-task-actions' }, [
                running ? h('button', {
                  key: 'cancel', type: 'button', className: 'iwb-btn tiny',
                  disabled: props.cancelBusy === job.id,
                  onClick: function () { if (props.onCancel) props.onCancel(job) },
                }, props.cancelBusy === job.id ? '取消中…' : '取消') : null,
                h('button', {
                  key: 'view', type: 'button', className: 'iwb-btn tiny',
                  onClick: function () { if (props.onOpenWorkspace) props.onOpenWorkspace(job); onClose() },
                }, isRole ? '查看角色' : isAsset ? '查看素材' : '查看作品'),
              ]),
            ])
          }))
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
      }, h('div', { className: 'iwb-modal iwb-task-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-task-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-task-title', className: 'iwb-modal-title' }, '全局任务中心'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '查看当前与历史任务；任务提示词和结果关联会持久保留'),
          ]),
          h('div', { key: 'acts', className: 'iwb-row' }, [
            h('button', { key: 'r', type: 'button', className: 'iwb-btn small', disabled: !!props.loading, onClick: function () { if (props.onRefresh) props.onRefresh() } }, props.loading ? '刷新中…' : '刷新'),
            h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭任务中心', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
          ]),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, [body]),
      ]))
    }

    function TemplateSaveModal(props) {
      const draft = props.draft
      const onClose = props.onClose
      const [name, setName] = useState((draft && draft.name) || '')
      const [busy, setBusy] = useState(false)
      const dialogRef = useRef(null)
      useDialogA11y(!!draft, onClose, dialogRef)
      if (!draft) return null
      async function submit() {
        if (busy) return
        setBusy(true)
        try {
          await props.onSave(Object.assign({}, draft, { name: String(name || '').trim() || draft.name }))
          onClose()
        } catch (e) { /* 父级已 toast */ } finally { setBusy(false) }
      }
      return h('div', {
        className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
      }, h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-template-save-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-template-save-title', className: 'iwb-modal-title' }, '保存提示词模板'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '保存当前提示词、模式、画风与画幅参数，方便下次一键套用'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭保存模板', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, [
          h(Field, { key: 'name', label: '模板名称' },
            h('input', { type: 'text', className: 'iwb-input', value: name, placeholder: '例如：海边人像 / 服装三视图', onChange: function (e) { setName(e.target.value) } })),
          h('div', { key: 'preview', className: 'iwb-prompt-pre', style: { maxHeight: '180px', overflow: 'auto' } }, draft.prompt || ''),
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'note', className: 'iwb-foot-note' }, '模板只保存在本机，不包含参考图和 API Key'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onClose }, '取消'),
            h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存模板'),
          ]),
        ]),
      ]))
    }

    function AssetEditModal(props) {
      const entry = props.entry
      const toast = props.toast
      const [name, setName] = useState(entry.name || '')
      const [tags, setTags] = useState((entry.tags || []).join(', '))
      const [description, setDescription] = useState(entry.description || '')
      const [cover, setCover] = useState(entry.cover || '')
      const [pieces, setPieces] = useState(function () {
        return (entry.pieces || []).map(function (p) { return { name: p.name || '', label: p.label || '', cutout: !!p.cutout, box: p.box } })
      })
      const [busy, setBusy] = useState(false)
      const dialogRef = useRef(null)
      useDialogA11y(true, function () { if (!busy) props.onClose() }, dialogRef)

      const images = entry.images || []

      async function save() {
        if (busy) return
        setBusy(true)
        try {
          const patch = { name: name, tags: tags, description: description }
          if (images.length > 1) patch.cover = cover
          if (pieces.length) patch.pieces = pieces.map(function (p) { return { name: p.name, label: p.label, cutout: p.cutout, box: p.box } })
          await props.onSave(patch)
          props.onClose()
        } catch (e) {
          if (toast) toast('保存失败：' + String((e && e.message) || e), 'error')
        } finally { setBusy(false) }
      }
      return h('div', {
        className: 'iwb-modal-overlay',
        onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onClose() },
      }, h('div', {
        className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-edit-asset-title',
      }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-edit-asset-title', className: 'iwb-modal-title' }, '编辑素材'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, (CAT_LABELS[entry.category] || entry.category) + ' · ' + entry.id),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭编辑素材', title: '关闭', onClick: function () { if (!busy) props.onClose() } }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, [
          h(Field, { key: 'name', label: '素材名称' },
            h('input', { type: 'text', className: 'iwb-input', value: name, onChange: function (e) { setName(e.target.value) } })),
          h(Field, { key: 'tags', label: '标签', hint: '用逗号分隔，例如：学院, 水手服, 百褶裙' },
            h('input', { type: 'text', className: 'iwb-input', value: tags, onChange: function (e) { setTags(e.target.value) } })),
          h(Field, { key: 'desc', label: '外观描述', hint: '会写入后续生成的参考图说明' },
            h('textarea', { className: 'iwb-textarea', rows: 4, value: description, onChange: function (e) { setDescription(e.target.value) } })),
          images.length > 1 ? h(Field, { key: 'cover', label: '封面图片', hint: '选择一张图片作为列表与卡片封面' },
            h('select', { className: 'iwb-input', value: cover, onChange: function (e) { setCover(e.target.value) } },
              images.map(function (img) { return h('option', { key: img.file, value: img.file }, img.file) }))) : null,
          pieces.length ? h('div', { key: 'pieces', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '部件信息'),
            h('div', { key: 'list', className: 'iwb-lib-piece-edit' }, pieces.map(function (p, index) {
              return h('div', { key: index, className: 'iwb-lib-piece-edit-row' }, [
                h('input', {
                  key: 'n', type: 'text', className: 'iwb-input small', value: p.name, placeholder: '部件 ' + (index + 1),
                  onChange: function (e) { setPieces(function (prev) { return prev.map(function (x, i) { return i === index ? Object.assign({}, x, { name: e.target.value }) : x }) }) },
                }),
                h('input', {
                  key: 'lb', type: 'text', className: 'iwb-input small', value: p.label, placeholder: '标签 / 类型',
                  onChange: function (e) { setPieces(function (prev) { return prev.map(function (x, i) { return i === index ? Object.assign({}, x, { label: e.target.value }) : x }) }) },
                }),
                p.cutout ? h('span', { key: 'c', className: 'iwb-pill ok' }, '透明') : null,
              ])
            })),
          ]) : null,
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'note', className: 'iwb-foot-note' }, entry.kind === 'file' ? '保存后会转为标准文件夹素材，原图保持不变' : '图片文件与部件坐标保持不变'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onClose }, '取消'),
            h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: busy, onClick: save }, busy ? '保存中…' : '保存修改'),
          ]),
        ]),
      ]))
    }

    function fileKeyOf(file) {
      return String(file.name || '') + ':' + String(file.size || 0) + ':' + String(file.lastModified || 0)
    }

    function AddMaterialModal(props) {
      const toast = props.toast
      const initialCategory = props.category && CATS.indexOf(props.category) >= 0 ? props.category : 'outfits'
      const [category, setCategory] = useState(initialCategory)
      const [files, setFiles] = useState(function () { return Array.from(props.files || []).filter(isImageFile) })
      const [tags, setTags] = useState('')
      const [busy, setBusy] = useState(false)
      const [progress, setProgress] = useState('')
      const [dragOver, setDragOver] = useState(false)
      const inputRef = useRef(null)
      const dialogRef = useRef(null)
      useDialogA11y(true, function () { if (!busy) props.onClose() }, dialogRef)

      function addFiles(list) {
        const picked = Array.from(list || []).filter(isImageFile)
        if (!picked.length) {
          if (toast) toast('只支持 PNG / JPEG / WebP / GIF 图片', 'error')
          return
        }
        setFiles(function (prev) {
          const seen = new Set(prev.map(fileKeyOf))
          return prev.concat(picked.filter(function (f) {
            const key = fileKeyOf(f)
            if (seen.has(key)) return false
            seen.add(key)
            return true
          }))
        })
      }

      function onPick(ev) {
        const list = ev.target.files ? Array.from(ev.target.files) : []
        ev.target.value = ''
        addFiles(list)
      }

      function onDrop(ev) {
        ev.preventDefault()
        ev.stopPropagation()
        setDragOver(false)
        readDroppedFiles(ev.dataTransfer).then(addFiles).catch(function (e) {
          if (toast) toast('读取拖入文件失败：' + String((e && e.message) || e), 'error')
        })
      }

      async function importAll() {
        if (!files.length || busy) return
        setBusy(true)
        const imported = []
        let skipped = 0
        try {
          for (let i = 0; i < files.length; i++) {
            const file = files[i]
            if (file.size > 30 * 1024 * 1024) {
              skipped++
              continue
            }
            setProgress('导入中 ' + (i + 1) + ' / ' + files.length + '…')
            const dataUrl = await fileToDataUrl(file)
            const base = String(file.name || '').replace(/\.[^.]+$/, '') || '未命名素材'
            const r = await apiPost('/library/save', {
              category: category,
              name: base,
              tags: tags,
              description: '',
              images: [{ name: file.name, dataUrl: dataUrl }],
            })
            if (r && r.entry) imported.push(r.entry)
          }
          if (imported.length) {
            if (toast) toast('已导入 ' + imported.length + ' 个素材到「' + (CAT_LABELS[category] || category) + '」' + (skipped ? '，跳过 ' + skipped + ' 个大文件' : ''), 'success')
            if (props.onImported) props.onImported(imported)
            props.onClose()
          } else if (skipped) {
            if (toast) toast('没有导入：图片超过 30MB 上限', 'error')
          }
        } catch (e) {
          if (toast) toast('导入失败：' + String((e && e.message) || e), 'error')
        } finally {
          setBusy(false)
          setProgress('')
        }
      }

      return h('div', {
        className: 'iwb-modal-overlay',
        onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onClose() },
      }, h('div', {
        className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-add-material-title',
      }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-add-material-title', className: 'iwb-modal-title' }, '导入素材到素材库'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '支持多选图片或拖入文件夹，单张不超过 30MB'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭导入素材', title: '关闭', onClick: function () { if (!busy) props.onClose() } }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, [
          h(Field, { key: 'cat', label: '保存到分类' },
            h('select', { className: 'iwb-input', value: category, disabled: busy, onChange: function (e) { setCategory(e.target.value) } },
              CATS.map(function (c) { return h('option', { key: c, value: c }, CAT_LABELS[c] || c) }))),
          h('div', {
            key: 'drop', className: cx('iwb-lib-dropzone', dragOver && 'over'),
            onDragEnter: function (ev) { if (hasFileDrop(ev.dataTransfer)) { ev.preventDefault(); setDragOver(true) } },
            onDragOver: function (ev) { if (hasFileDrop(ev.dataTransfer)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; setDragOver(true) } },
            onDragLeave: function () { setDragOver(false) },
            onDrop: onDrop,
            onClick: function () { if (!busy && inputRef.current) inputRef.current.click() },
            role: 'button', tabIndex: 0,
            onKeyDown: function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && !busy) { ev.preventDefault(); if (inputRef.current) inputRef.current.click() } },
          }, [
            h(Icon, { key: 'i', name: 'upload', size: 22 }),
            h('div', { key: 'a' }, '点击选择图片，或把图片 / 文件夹拖到这里'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, files.length ? '已选择 ' + files.length + ' 张图片' : '支持 PNG / JPEG / WebP / GIF'),
          ]),
          h('input', { key: 'f', ref: inputRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onPick }),
          files.length ? h('div', { key: 'files', className: 'iwb-lib-add-files' }, files.map(function (file, index) {
            return h('div', { key: fileKeyOf(file) + ':' + index, className: 'iwb-lib-add-file' }, [
              h('span', { key: 'n', className: 'iwb-asset-name' }, file.name),
              h('span', { key: 's', className: 'iwb-asset-tag' }, formatBytes(file.size)),
              h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', disabled: busy, title: '移除文件', onClick: function () { setFiles(function (prev) { return prev.filter(function (_, i) { return i !== index }) }) } }, h(Icon, { name: 'x', size: 12 })),
            ])
          })) : null,
          h(Field, { key: 'tags', label: '统一标签（可选）', hint: '用逗号分隔，会应用到本次导入的所有素材' },
            h('input', { type: 'text', className: 'iwb-input', value: tags, disabled: busy, placeholder: '例如：学院, 水手服', onChange: function (e) { setTags(e.target.value) } })),
        ]),
        h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
          h('div', { key: 'note', className: 'iwb-foot-note' }, '图片会按当前分类保存到本地素材库'),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: props.onClose }, '取消'),
            h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy || !files.length, onClick: importAll }, busy ? (progress || '导入中…') : ('导入 ' + files.length + ' 张到素材库')),
          ]),
        ]),
      ]))
    }

    function AssetLibraryWorkspace(props) {
      const toast = props.toast
      const onChanged = props.onChanged
      const history = props.history || []
      const [query, setQuery] = useState('')
      const [category, setCategory] = useState('all')
      const [tag, setTag] = useState('')
      const [favoriteOnly, setFavoriteOnly] = useState(false)
      const [sort, setSort] = useState('updated')
      const [items, setItems] = useState([])
      const [total, setTotal] = useState(0)
      const [counts, setCounts] = useState({})
      const [favoriteCount, setFavoriteCount] = useState(0)
      const [tagFacets, setTagFacets] = useState([])
      const [loading, setLoading] = useState(true)
      const [loadingMore, setLoadingMore] = useState(false)
      const [error, setError] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [selectedKey, setSelectedKey] = useState('')
      const [detail, setDetail] = useState(null)
      const [detailFile, setDetailFile] = useState('')
      const [detailLoading, setDetailLoading] = useState(false)
      const [detailArmed, setDetailArmed] = useState(false)
      const [detailMoveCat, setDetailMoveCat] = useState('outfits')
      const [checked, setChecked] = useState({})
      const [batchCat, setBatchCat] = useState('outfits')
      const [batchArmed, setBatchArmed] = useState(false)
      const [batchBusy, setBatchBusy] = useState(false)
      const [editEntry, setEditEntry] = useState(null)
      const [addModal, setAddModal] = useState(null)
      const [extractOpen, setExtractOpen] = useState(false)
      const [dragOver, setDragOver] = useState(false)
      const querySeq = useRef(0)
      const detailSeq = useRef(0)
      const dragDepth = useRef(0)
      const extractDialogRef = useRef(null)
      useDialogA11y(extractOpen, function () { setExtractOpen(false) }, extractDialogRef)

      async function loadPage(offset, append, forcedSeq) {
        const seq = forcedSeq === undefined ? ++querySeq.current : forcedSeq
        if (append) setLoadingMore(true)
        else setLoading(true)
        const params = new URLSearchParams()
        params.set('summary', '1')
        params.set('limit', String(LIB_PAGE_SIZE))
        params.set('offset', String(offset || 0))
        params.set('sort', sort)
        if (String(query || '').trim()) params.set('query', String(query).trim())
        if (category && category !== 'all') params.set('category', category)
        if (tag) params.set('tag', tag)
        if (favoriteOnly) params.set('favorite', '1')
        try {
          const r = await apiGet('/library?' + params.toString())
          if (seq !== querySeq.current) return
          const incoming = (r && r.items) || []
          if (append) {
            setItems(function (prev) {
              const seen = new Set(prev.map(libraryKey))
              return prev.concat(incoming.filter(function (it) { return !seen.has(libraryKey(it)) }))
            })
          } else {
            setItems(incoming)
          }
          setTotal(Number(r && r.total) || 0)
          setCounts((r && r.counts) || {})
          setFavoriteCount(Number(r && r.favoriteCount) || 0)
          setTagFacets((r && r.tags) || [])
          setError('')
        } catch (e) {
          if (seq !== querySeq.current) return
          setError(String((e && e.message) || e))
          if (!append) setItems([])
        } finally {
          if (seq === querySeq.current) {
            setLoading(false)
            setLoadingMore(false)
          }
        }
      }

      useEffect(function () {
        const seq = ++querySeq.current
        const timer = setTimeout(function () { loadPage(0, false, seq) }, String(query || '').trim() ? 250 : 0)
        return function () { clearTimeout(timer) }
      }, [query, category, tag, favoriteOnly, sort])

      useEffect(function () {
        setChecked({})
        setBatchArmed(false)
        setDetailArmed(false)
      }, [query, category, tag, favoriteOnly, sort])

      async function notifyChanged() {
        if (!onChanged) return
        try { await onChanged() } catch (e) { /* ignore */ }
      }

      async function loadDetail(cat, id, key) {
        const seq = ++detailSeq.current
        setDetailLoading(true)
        try {
          const r = await apiGet('/library/' + encodeURIComponent(cat) + '/' + encodeURIComponent(id))
          if (seq !== detailSeq.current) return
          const e = r && r.entry
          if (!e) throw new Error('素材不存在')
          setDetail(e)
          setDetailFile(function (prev) {
            const list = e.images || []
            return prev && list.some(function (img) { return img.file === prev }) ? prev : (e.cover || (list[0] && list[0].file) || '')
          })
          setDetailMoveCat(CATS.indexOf(e.category) >= 0 ? e.category : CATS[0])
        } catch (e) {
          if (seq !== detailSeq.current) return
          setDetail(null)
          if (toast) toast('读取素材详情失败：' + String((e && e.message) || e), 'error')
        } finally {
          if (seq === detailSeq.current) setDetailLoading(false)
        }
      }

      function clearDetail() {
        detailSeq.current++
        setSelectedKey('')
        setDetail(null)
        setDetailFile('')
        setDetailLoading(false)
        setDetailArmed(false)
      }

      function selectEntry(entry) {
        if (!entry) return
        const key = libraryKey(entry)
        setSelectedKey(key)
        setDetail(null)
        setDetailArmed(false)
        setDetailFile(entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '')
        loadDetail(entry.category, entry.id, key)
      }

      async function refreshAll(silent) {
        if (!silent) setRefreshing(true)
        try {
          await loadPage(0, false)
          if (detail) await loadDetail(detail.category, detail.id, libraryKey(detail))
        } finally {
          if (!silent) setRefreshing(false)
        }
      }

      function syncDetailAfterUpdate(oldKey, updated) {
        if (!updated || selectedKey !== oldKey) return
        setSelectedKey(libraryKey(updated))
        setDetail(updated)
        const list = updated.images || []
        setDetailFile(function (prev) {
          return prev && list.some(function (img) { return img.file === prev }) ? prev : (updated.cover || (list[0] && list[0].file) || '')
        })
        setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0])
      }

      async function toggleFavorite(entry) {
        if (!entry) return
        const oldKey = libraryKey(entry)
        try {
          const r = await apiPut('/library/' + encodeURIComponent(entry.category) + '/' + encodeURIComponent(entry.id), { favorite: !entry.favorite })
          const updated = r && r.entry
          syncDetailAfterUpdate(oldKey, updated)
          if (toast) toast(updated && updated.favorite ? '已收藏素材' : '已取消收藏', 'success')
          await loadPage(0, false)
          await notifyChanged()
        } catch (e) {
          if (toast) toast('收藏失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function saveEdit(patch) {
        if (!detail) throw new Error('素材不存在')
        const r = await apiPut('/library/' + encodeURIComponent(detail.category) + '/' + encodeURIComponent(detail.id), patch)
        const updated = r && r.entry
        if (!updated) throw new Error('接口没有返回素材')
        setSelectedKey(libraryKey(updated))
        setDetail(updated)
        setDetailFile(updated.cover || (updated.images && updated.images[0] && updated.images[0].file) || '')
        setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0])
        await loadPage(0, false)
        await notifyChanged()
        if (toast) toast('素材已更新', 'success')
      }

      async function moveDetail() {
        if (!detail || detailMoveCat === detail.category) return
        try {
          const r = await apiPut('/library/' + encodeURIComponent(detail.category) + '/' + encodeURIComponent(detail.id), { category: detailMoveCat })
          const updated = r && r.entry
          if (!updated) throw new Error('接口没有返回素材')
          setSelectedKey(libraryKey(updated))
          setDetail(updated)
          setDetailFile(updated.cover || (updated.images && updated.images[0] && updated.images[0].file) || '')
          setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0])
          if (toast) toast('已移动到「' + (CAT_LABELS[updated.category] || updated.category) + '」', 'success')
          await loadPage(0, false)
          await notifyChanged()
        } catch (e) {
          if (toast) toast('移动失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function deleteDetail() {
        if (!detail) return
        if (!detailArmed) { setDetailArmed(true); return }
        const target = detail
        try {
          await apiDelete('/library/' + encodeURIComponent(target.category) + '/' + encodeURIComponent(target.id))
          if (toast) toast('已删除素材「' + target.name + '」（移入 .trash/library）', 'success')
          clearDetail()
          await loadPage(0, false)
          await notifyChanged()
        } catch (e) {
          if (toast) toast('删除失败：' + String((e && e.message) || e), 'error')
          setDetailArmed(false)
        }
      }

      async function handleSavedAsset(saved) {
        await loadPage(0, false)
        await notifyChanged()
        const entry = saved && saved.entry ? saved.entry : saved
        if (!entry) return
        const cat = entry.category
        const id = entry.id || entry.entryId
        if (!cat || !id) return
        const key = cat + ':' + id
        setSelectedKey(key)
        setDetail(null)
        setDetailArmed(false)
        setDetailFile('')
        loadDetail(cat, id, key)
      }

      async function handleImported(entries) {
        await loadPage(0, false)
        await notifyChanged()
        if (entries && entries.length) selectEntry(entries[0])
      }

      function toggleChecked(key) {
        setBatchArmed(false)
        setChecked(function (prev) {
          const next = Object.assign({}, prev)
          if (next[key]) delete next[key]
          else next[key] = true
          return next
        })
      }

      const selectedItems = useMemo(function () {
        return items.filter(function (it) { return !!checked[libraryKey(it)] })
      }, [items, checked])
      const allChecked = items.length > 0 && selectedItems.length === items.length

      function toggleAll() {
        setBatchArmed(false)
        if (allChecked) {
          setChecked({})
          return
        }
        const next = {}
        items.forEach(function (it) { next[libraryKey(it)] = true })
        setChecked(next)
      }

      async function batchMove() {
        if (batchBusy || !selectedItems.length) return
        setBatchBusy(true)
        let moved = 0
        let failed = 0
        const detailOldKey = detail ? libraryKey(detail) : ''
        let updatedDetail = null
        try {
          for (let i = 0; i < selectedItems.length; i++) {
            const it = selectedItems[i]
            if (it.category === batchCat) continue
            try {
              const r = await apiPut('/library/' + encodeURIComponent(it.category) + '/' + encodeURIComponent(it.id), { category: batchCat })
              if (r && r.entry) {
                moved++
                if (detailOldKey === libraryKey(it)) updatedDetail = r.entry
              }
            } catch (e) { failed++ }
          }
          if (updatedDetail) {
            setSelectedKey(libraryKey(updatedDetail))
            setDetail(updatedDetail)
            setDetailFile(updatedDetail.cover || '')
            setDetailMoveCat(CATS.indexOf(updatedDetail.category) >= 0 ? updatedDetail.category : CATS[0])
          }
          if (moved && toast) toast('已移动 ' + moved + ' 个素材到「' + (CAT_LABELS[batchCat] || batchCat) + '」' + (failed ? '，' + failed + ' 个失败' : ''), failed ? 'info' : 'success')
          else if (failed && toast) toast(failed + ' 个素材移动失败', 'error')
          setChecked({})
          setBatchArmed(false)
          await loadPage(0, false)
          await notifyChanged()
        } finally { setBatchBusy(false) }
      }

      async function batchFavorite() {
        if (batchBusy || !selectedItems.length) return
        setBatchBusy(true)
        let changed = 0
        let failed = 0
        try {
          for (let i = 0; i < selectedItems.length; i++) {
            const it = selectedItems[i]
            if (it.favorite) continue
            try {
              const r = await apiPut('/library/' + encodeURIComponent(it.category) + '/' + encodeURIComponent(it.id), { favorite: true })
              if (r && r.entry) changed++
            } catch (e) { failed++ }
          }
          if (toast) {
            if (changed) toast('已收藏 ' + changed + ' 个素材' + (failed ? '，' + failed + ' 个失败' : ''), failed ? 'info' : 'success')
            else if (failed) toast(failed + ' 个素材收藏失败', 'error')
          }
          setBatchArmed(false)
          await loadPage(0, false)
          await notifyChanged()
        } finally { setBatchBusy(false) }
      }

      async function batchDelete() {
        if (batchBusy || !selectedItems.length) return
        if (!batchArmed) { setBatchArmed(true); return }
        setBatchBusy(true)
        let deleted = 0
        let failed = 0
        const detailKey = detail ? libraryKey(detail) : ''
        try {
          for (let i = 0; i < selectedItems.length; i++) {
            const it = selectedItems[i]
            try {
              await apiDelete('/library/' + encodeURIComponent(it.category) + '/' + encodeURIComponent(it.id))
              deleted++
              if (detailKey && detailKey === libraryKey(it)) clearDetail()
            } catch (e) { failed++ }
          }
          if (deleted && toast) toast('已删除 ' + deleted + ' 个素材' + (failed ? '，' + failed + ' 个失败' : ''), failed ? 'info' : 'success')
          else if (failed && toast) toast(failed + ' 个素材删除失败', 'error')
          setChecked({})
          setBatchArmed(false)
          await loadPage(0, false)
          await notifyChanged()
        } finally { setBatchBusy(false) }
      }

      function openAdd(files) {
        setAddModal({
          files: files || [],
          category: category !== 'all' && CATS.indexOf(category) >= 0 ? category : 'outfits',
        })
      }

      function onDragEnter(ev) {
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        dragDepth.current++
        setDragOver(true)
      }

      function onDragOver(ev) {
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        ev.dataTransfer.dropEffect = 'copy'
      }

      function onDragLeave() {
        if (dragDepth.current <= 0) return
        dragDepth.current--
        if (!dragDepth.current) setDragOver(false)
      }

      function onDrop(ev) {
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        dragDepth.current = 0
        setDragOver(false)
        readDroppedFiles(ev.dataTransfer).then(function (files) {
          const imgs = files.filter(isImageFile)
          if (!imgs.length) {
            if (toast) toast('没有可导入的图片', 'error')
            return
          }
          openAdd(imgs)
        }).catch(function (e) {
          if (toast) toast('读取拖入文件失败：' + String((e && e.message) || e), 'error')
        })
      }

      const totalAll = CATS.reduce(function (n, c) { return n + (Number(counts[c]) || 0) }, 0)
      const detailImages = (detail && detail.images) || []
      const activeDetailFile = detail ? (detailFile || detail.cover || (detailImages[0] && detailImages[0].file) || '') : ''

      const detailPanel = detailLoading && !detail
        ? h('div', { className: 'iwb-empty', style: { margin: 'auto' } }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取素材详情…'])
        : !detail
          ? h('div', { className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
            h(Icon, { key: 'i', name: 'image', size: 30 }),
            h('div', { key: 'a' }, '选择一个素材查看详情'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, '支持编辑名称、标签、描述、封面、部件，移动分类或批量管理'),
          ])
          : h(React.Fragment, null, [
            h('div', { key: 'head', className: 'iwb-section-head' }, [
              h('div', { key: 'l', style: { minWidth: 0 } }, [
                h('div', { key: 'a', className: 'iwb-section-title', style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, detail.name),
                h('div', { key: 'b', className: 'iwb-section-sub' }, (CAT_LABELS[detail.category] || detail.category) + (LIB_ASSET_TYPES[detail.assetType] && LIB_ASSET_TYPES[detail.assetType] !== (CAT_LABELS[detail.category] || detail.category) ? ' · ' + LIB_ASSET_TYPES[detail.assetType] : '') + ' · ' + (detail.kind === 'file' ? '散图' : '文件夹素材')),
              ]),
              h('div', { key: 'r', className: 'iwb-row' }, [
                h('button', { key: 'fav', type: 'button', className: cx('iwb-icon-btn tiny', detail.favorite && 'iwb-lib-fav-on'), title: detail.favorite ? '取消收藏' : '收藏素材', onClick: function () { toggleFavorite(detail) } }, h(Icon, { name: 'star', size: 14 })),
                h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', title: '关闭详情', 'aria-label': '关闭详情', onClick: clearDetail }, h(Icon, { name: 'x', size: 13 })),
              ]),
            ]),
            h('div', { key: 'body', className: 'iwb-lib-detail-body' }, [
              h('button', {
                key: 'mainimg', type: 'button', className: 'iwb-lib-detail-img', title: '点击放大查看',
                onClick: function () { if (props.onOpenImage && activeDetailFile) props.onOpenImage(libraryFilePath(detail, activeDetailFile), detail.name) },
              }, h(Img, { key: 'im', path: libraryFilePath(detail, activeDetailFile), alt: detail.name })),
              detailImages.length > 1 ? h('div', { key: 'thumbs', className: 'iwb-lib-gallery' }, detailImages.map(function (img) {
                const active = img.file === activeDetailFile
                return h('button', { key: img.file, type: 'button', className: cx('iwb-lib-thumb', active && 'active'), title: img.file, onClick: function () { setDetailFile(img.file) } }, h(Img, { path: libraryFilePath(detail, img.file), alt: detail.name }))
              })) : null,
              h('div', { key: 'meta', className: 'iwb-lib-meta' }, [
                h('div', { key: 'counts', className: 'iwb-lib-meta-row' }, [
                  h('span', { key: 'imgs' }, '图片 ' + detailImages.length + ' 张'),
                  h('span', { key: 'uses' }, '使用 ' + (Number(detail.usageCount) || 0) + ' 次'),
                  h('span', { key: 'upd' }, '更新 ' + (formatTime(detail.updatedAt) || '—')),
                ]),
                detail.lastUsedAt ? h('div', { key: 'used', className: 'iwb-lib-meta-row' }, '最近使用 ' + formatTime(detail.lastUsedAt)) : null,
                h('div', { key: 'tags', className: 'iwb-lib-detail-tags' }, detail.tags && detail.tags.length
                  ? detail.tags.map(function (t) { return h('span', { key: t, className: 'iwb-chip' }, t) })
                  : [h('span', { key: 'none', className: 'iwb-empty-sub' }, '暂无标签')]),
                detail.description ? h('div', { key: 'desc', className: 'iwb-lib-desc' }, detail.description) : null,
                detail.pieces && detail.pieces.length ? h('div', { key: 'pieces', className: 'iwb-lib-pieces' }, [
                  h('div', { key: 't', className: 'iwb-field-label' }, '部件信息'),
                ].concat(detail.pieces.map(function (p, i) {
                  return h('div', { key: i, className: 'iwb-lib-piece' }, [
                    h('span', { key: 'n' }, p.name || ('部件 ' + (i + 1))),
                    p.label ? h('span', { key: 'l', className: 'iwb-pill' }, p.label) : null,
                    p.cutout ? h('span', { key: 'c', className: 'iwb-pill ok' }, '透明') : null,
                  ])
                }))) : null,
              ]),
            ]),
            h('div', { key: 'foot', className: 'iwb-prompt-footer iwb-lib-detail-foot' }, [
              h('div', { key: 'row1', className: 'iwb-lib-foot-row' }, [
                h('button', { key: 'use', type: 'button', className: 'iwb-btn primary', onClick: function () { if (props.onUseEntry) props.onUseEntry(detail) } }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '用于创作']),
                h('button', { key: 'edit', type: 'button', className: 'iwb-btn', onClick: function () { setEditEntry(detail) } }, [h(Icon, { key: 'i', name: 'edit', size: 14 }), '编辑']),
              ]),
              h('div', { key: 'row2', className: 'iwb-lib-foot-row' }, [
                h('select', { key: 'cat', className: 'iwb-input small', value: detailMoveCat, title: '移动到分类', onChange: function (e) { setDetailMoveCat(e.target.value) } },
                  CATS.map(function (c) { return h('option', { key: c, value: c }, '移动到 ' + (CAT_LABELS[c] || c)) })),
                h('button', { key: 'move', type: 'button', className: 'iwb-btn small', disabled: detailMoveCat === detail.category, onClick: moveDetail }, [h(Icon, { key: 'i', name: 'folder', size: 13 }), '移动']),
                h('button', { key: 'del', type: 'button', className: cx('iwb-btn small danger', detailArmed && 'confirm'), onClick: deleteDetail }, [h(Icon, { key: 'i', name: 'trash', size: 13 }), detailArmed ? '确认删除' : '删除']),
              ]),
            ]),
          ])

      return h('div', {
        className: 'iwb-library-layout',
        onDragEnter: onDragEnter,
        onDragOver: onDragOver,
        onDragLeave: onDragLeave,
        onDrop: onDrop,
      }, [
        h('aside', { key: 'side', className: 'iwb-side iwb-lib-side' }, [
          h('div', { key: 'head', className: 'iwb-side-head' }, [
            h('div', { key: 't' }, [
              h('div', { key: 'a', className: 'iwb-side-title' }, '素材库'),
              h('div', { key: 'b', className: 'iwb-side-sub' }, '统一管理本地素材'),
            ]),
          ]),
          h('div', { key: 'actions', className: 'iwb-lib-side-actions' }, [
            h('button', { key: 'add', type: 'button', className: 'iwb-btn small', onClick: function () { openAdd([]) } }, [h(Icon, { key: 'i', name: 'plus', size: 13 }), '添加素材']),
            h('button', { key: 'ext', type: 'button', className: 'iwb-btn small primary', onClick: function () { setExtractOpen(true) } }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), 'AI 提取']),
          ]),
          h('div', { key: 'nav', className: 'iwb-lib-nav' }, [
            h('div', { key: 'cats', className: 'iwb-lib-nav-section' }, [
              h('div', { key: 't', className: 'iwb-lib-nav-title' }, '分类'),
              h('button', { key: 'all', type: 'button', className: cx('iwb-lib-nav-item', category === 'all' && !favoriteOnly && 'active'), onClick: function () { setCategory('all'); setFavoriteOnly(false) } }, [
                h('span', { key: 'n' }, '全部'), h('span', { key: 'c', className: 'iwb-lib-count' }, String(totalAll)),
              ]),
            ].concat(CATS.map(function (c) {
              return h('button', { key: c, type: 'button', className: cx('iwb-lib-nav-item', category === c && 'active'), onClick: function () { setCategory(c); setFavoriteOnly(false) } }, [
                h('span', { key: 'n' }, CAT_LABELS[c] || c), h('span', { key: 'c', className: 'iwb-lib-count' }, String(Number(counts[c]) || 0)),
              ])
            }))),
            h('div', { key: 'favsec', className: 'iwb-lib-nav-section' }, [
              h('button', { key: 'fav', type: 'button', className: cx('iwb-lib-nav-item', favoriteOnly && 'active'), onClick: function () { setFavoriteOnly(function (v) { return !v }) } }, [
                h('span', { key: 'n' }, '收藏'), h('span', { key: 'c', className: 'iwb-lib-count' }, String(favoriteCount)),
              ]),
            ]),
            h('div', { key: 'tags', className: 'iwb-lib-nav-section' }, [
              h('div', { key: 't', className: 'iwb-lib-nav-title' }, '标签'),
              tagFacets.length === 0 ? h('div', { key: 'none', className: 'iwb-empty-sub', style: { padding: '2px 4px' } }, '暂无标签') : null,
              h('div', { key: 'chips', className: 'iwb-lib-tag-list' }, tagFacets.map(function (t) {
                const active = tag && tag.toLowerCase() === t.name.toLowerCase()
                return h('button', { key: t.name, type: 'button', className: cx('iwb-chip', active && 'active'), onClick: function () { setTag(active ? '' : t.name) } }, t.name + ' ' + t.count)
              }).concat(tag ? [h('button', { key: 'clear', type: 'button', className: 'iwb-chip', onClick: function () { setTag('') } }, '清除标签')] : [])),
            ]),
          ]),
        ]),
        h('main', { key: 'main', className: 'iwb-canvas iwb-lib-main' }, [
          h('div', { key: 'toolbar', className: 'iwb-lib-toolbar' }, [
            h(SearchInput, {
              key: 'q', className: 'iwb-lib-search', value: query, placeholder: '搜索名称、标签、描述',
              onChange: function (e) { setQuery(e.target.value) },
              onClear: function () { setQuery('') },
            }),
            h('select', { key: 'sort', className: 'iwb-input small iwb-lib-sort', value: sort, title: '排序', 'aria-label': '排序', onChange: function (e) { setSort(e.target.value) } },
              LIB_SORT_OPTIONS.map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) })),
            h('button', { key: 'ref', type: 'button', className: 'iwb-btn small', disabled: refreshing || loading, onClick: function () { refreshAll(false) } }, [
              h(Icon, { key: 'i', name: 'refresh', size: 13, className: refreshing ? 'iwb-spinning' : undefined }),
              refreshing ? '刷新中…' : '刷新',
            ]),
            h('button', { key: 'pickall', type: 'button', className: 'iwb-btn tiny', disabled: !items.length, onClick: toggleAll }, [
              h(Icon, { key: 'i', name: allChecked ? 'x' : 'check', size: 12 }),
              allChecked ? '取消全选' : '全选',
            ]),
            h('span', { key: 'cnt', className: 'iwb-lib-count-text' }, total + ' 个素材'),
          ]),
          selectedItems.length ? h('div', { key: 'batch', className: 'iwb-lib-batchbar' }, [
            h('span', { key: 'n', className: 'iwb-lib-batch-count' }, '已选 ' + selectedItems.length + ' 项'),
            h('select', { key: 'cat', className: 'iwb-input small', value: batchCat, disabled: batchBusy, onChange: function (e) { setBatchCat(e.target.value) } },
              CATS.map(function (c) { return h('option', { key: c, value: c }, CAT_LABELS[c] || c) })),
            h('button', { key: 'move', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: batchMove }, batchBusy ? '处理中…' : '移动到'),
            h('button', { key: 'fav', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: batchFavorite }, '收藏'),
            h('button', { key: 'del', type: 'button', className: cx('iwb-btn tiny danger', batchArmed && 'confirm'), disabled: batchBusy, onClick: batchDelete }, batchArmed ? '再次点击确认删除' : '删除'),
            h('button', { key: 'clear', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: function () { setChecked({}); setBatchArmed(false) } }, '取消选择'),
          ]) : null,
          h('div', { key: 'content', className: 'iwb-library-content' }, [
            error ? h('div', { key: 'err', className: 'iwb-empty' }, [
              h('div', { key: 'a' }, '读取素材库失败'),
              h('div', { key: 'b', className: 'iwb-empty-sub' }, error),
              h('button', { key: 'r', type: 'button', className: 'iwb-btn small', onClick: function () { loadPage(0, false) } }, '重试'),
            ])
              : loading && !items.length ? h('div', { key: 'loading', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取素材库…'])
                : items.length === 0 ? h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty' }, [
                  h(Icon, { key: 'i', name: 'folder', size: 30 }),
                  h('div', { key: 'a' }, query || tag || favoriteOnly || category !== 'all' ? '没有匹配的素材' : '素材库还是空的'),
                  h('div', { key: 'b', className: 'iwb-empty-sub' }, '导入图片，或用 AI 从参考图中提取干净素材'),
                  h('div', { key: 'acts', className: 'iwb-row' }, [
                    h('button', { key: 'add', type: 'button', className: 'iwb-btn small', onClick: function () { openAdd([]) } }, '添加素材'),
                    h('button', { key: 'ext', type: 'button', className: 'iwb-btn small primary', onClick: function () { setExtractOpen(true) } }, 'AI 提取素材'),
                  ]),
                ])
                  : h('div', { key: 'grid', className: 'iwb-library-grid' }, items.map(function (item) {
                    const key = libraryKey(item)
                    const selected = selectedKey === key
                    const isChecked = !!checked[key]
                    const catLabel = CAT_LABELS[item.category] || item.category
                    const rawTypeLabel = LIB_ASSET_TYPES[item.assetType] || ''
                    const typeLabel = rawTypeLabel && rawTypeLabel !== catLabel ? rawTypeLabel : ''
                    return h('div', {
                      key: key, role: 'button', tabIndex: 0,
                      className: cx('iwb-lib-card', selected && 'active', isChecked && 'checked'),
                      onClick: function () { selectEntry(item) },
                      onKeyDown: function (ev) { if (ev.target !== ev.currentTarget) return; if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectEntry(item) } },
                    }, [
                      h('input', { key: 'ck', type: 'checkbox', className: 'iwb-lib-check', checked: isChecked, 'aria-label': '选择 ' + item.name, onClick: function (e) { e.stopPropagation() }, onChange: function () { toggleChecked(key) } }),
                      h('button', { key: 'fav', type: 'button', className: cx('iwb-lib-fav', item.favorite && 'on'), title: item.favorite ? '取消收藏' : '收藏素材', 'aria-label': item.favorite ? '取消收藏' : '收藏素材', onClick: function (e) { e.stopPropagation(); toggleFavorite(item) } }, h(Icon, { name: 'star', size: 14 })),
                      h('div', { key: 'cover', className: 'iwb-lib-cover' }, [
                        h(Img, { key: 'im', path: libraryPath(item), alt: item.name }),
                        item.imageCount > 1 ? h('span', { key: 'n', className: 'iwb-lib-img-count' }, item.imageCount + ' 张') : null,
                      ]),
                      h('div', { key: 'meta', className: 'iwb-lib-card-meta' }, [
                        h('div', { key: 'name', className: 'iwb-lib-card-name', title: item.name }, item.name),
                        h('div', { key: 'tags', className: 'iwb-lib-card-tags' }, [
                          h('span', { key: 'cat', className: 'iwb-pill' }, catLabel),
                          typeLabel ? h('span', { key: 'type', className: 'iwb-pill' }, typeLabel) : null,
                        ].concat((item.tags || []).slice(0, 2).map(function (t, i) { return h('span', { key: 't' + i, className: 'iwb-lib-card-tag' }, t) }))),
                      ]),
                    ])
                  })),
          ]),
          items.length < total ? h('div', { key: 'more', className: 'iwb-lib-more' }, [
            h('button', { key: 'b', type: 'button', className: 'iwb-btn small', disabled: loadingMore, onClick: function () { loadPage(items.length, true) } }, loadingMore ? '加载中…' : '加载更多（已显示 ' + items.length + ' / ' + total + '）'),
          ]) : null,
        ]),
        h('aside', { key: 'detail', className: 'iwb-right iwb-lib-detail' }, detailPanel),
        dragOver ? h('div', { key: 'dropmask', className: 'iwb-lib-dropmask' }, [h(Icon, { key: 'i', name: 'upload', size: 28 }), h('div', { key: 'a' }, '松开导入图片 / 文件夹到素材库')]) : null,
        editEntry ? h(AssetEditModal, { key: 'edit-' + libraryKey(editEntry), entry: editEntry, toast: toast, onClose: function () { setEditEntry(null) }, onSave: saveEdit }) : null,
        addModal ? h(AddMaterialModal, { key: 'add-modal', files: addModal.files, category: addModal.category, toast: toast, onClose: function () { setAddModal(null) }, onImported: handleImported }) : null,
        extractOpen ? h('div', { key: 'extract-modal', className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) setExtractOpen(false) } },
          h('div', { className: 'iwb-modal iwb-extract-modal', ref: extractDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': 'AI 提取素材' }, [
            h('div', { key: 'head', className: 'iwb-modal-head' }, [
              h('div', { key: 't' }, [
                h('div', { key: 'a', className: 'iwb-modal-title' }, 'AI 提取素材'),
                h('div', { key: 'b', className: 'iwb-modal-sub' }, '上传或选择生成结果，调用当前生图模型提取干净素材并保存到素材库'),
              ]),
              h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 AI 提取素材', title: '关闭', onClick: function () { setExtractOpen(false) } }, h(Icon, { name: 'x', size: 18 })),
            ]),
            h('div', { key: 'body', className: 'iwb-extract-body' }, h(AssetWorkspace, {
              embedded: true,
              history: history,
              toast: toast,
              onRefresh: function () { notifyChanged() },
              onSaved: handleSavedAsset,
              onRoleCreated: props.onRoleCreated,
            })),
          ])) : null,
      ])
    }

    // ---- 素材创作工作区 --------------------------------------------------------

    function clamp01(v) { return Math.max(0, Math.min(1, v)) }

    function loadImageDataUrl(dataUrl) {
      return new Promise(function (resolve, reject) {
        const img = new Image()
        img.onload = function () { resolve(img) }
        img.onerror = function () { reject(new Error('图片加载失败，无法裁剪')) }
        img.src = dataUrl
      })
    }

    function cornerBackground(data, w, h) {
      const pts = []
      const patch = Math.max(1, Math.min(4, Math.floor(Math.min(w, h) / 16)))
      for (let y = 0; y < patch; y++) {
        for (let x = 0; x < patch; x++) {
          pts.push([x, y], [w - 1 - x, y], [x, h - 1 - y], [w - 1 - x, h - 1 - y])
        }
      }
      let r = 0, g = 0, b = 0
      for (const p of pts) {
        const i = (p[1] * w + p[0]) * 4
        r += data[i]; g += data[i + 1]; b += data[i + 2]
      }
      return { r: r / pts.length, g: g / pts.length, b: b / pts.length }
    }

    async function detectSubjectBox(sourceDataUrl, tolerance) {
      const img = await loadImageDataUrl(sourceDataUrl)
      const scale = Math.min(1, 720 / Math.max(1, img.naturalWidth, img.naturalHeight))
      const w = Math.max(1, Math.round(img.naturalWidth * scale))
      const h = Math.max(1, Math.round(img.naturalHeight * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return null
      ctx.drawImage(img, 0, 0, w, h)
      const image = ctx.getImageData(0, 0, w, h)
      const data = image.data
      const bg = cornerBackground(data, w, h)
      const tol = Math.max(8, Math.min(220, Number(tolerance) || 40))
      const tol2 = tol * tol
      let minX = w, minY = h, maxX = -1, maxY = -1, count = 0
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4
          const dr = data[p] - bg.r
          const dg = data[p + 1] - bg.g
          const db = data[p + 2] - bg.b
          if (dr * dr + dg * dg + db * db > tol2 && data[p + 3] > 10) {
            count++
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
        }
      }
      if (count < w * h * 0.005 || maxX < minX || maxY < minY) return null
      const bw = (maxX - minX + 1) / w
      const bh = (maxY - minY + 1) / h
      if (bw < 0.03 || bh < 0.03 || bw * bh > 0.96) return null
      const pad = 0.015
      const x = clamp01(minX / w - pad)
      const y = clamp01(minY / h - pad)
      const ww = Math.min(1 - x, bw + pad * 2)
      const hh = Math.min(1 - y, bh + pad * 2)
      return { x: x, y: y, w: ww, h: hh }
    }

    async function cropBoxDataUrl(sourceDataUrl, box) {
      const img = await loadImageDataUrl(sourceDataUrl)
      const sx = Math.max(0, Math.round(box.x * img.naturalWidth))
      const sy = Math.max(0, Math.round(box.y * img.naturalHeight))
      const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(box.w * img.naturalWidth)))
      const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(box.h * img.naturalHeight)))
      const canvas = document.createElement('canvas')
      canvas.width = sw
      canvas.height = sh
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('浏览器不支持 Canvas，无法裁剪')
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
      return canvas.toDataURL('image/png')
    }

    function AssetWorkspace(props) {
      const history = props.history || []
      const onRefresh = props.onRefresh
      const toast = props.toast
      const [source, setSource] = useState(null)
      const [assetType, setAssetType] = useState('outfitSet')
      const [boxes, setBoxes] = useState([])
      const [selectedId, setSelectedId] = useState('')
      const [name, setName] = useState('')
      const [tags, setTags] = useState('')
      const [description, setDescription] = useState('')
      const [saving, setSaving] = useState(false)
      const [savingStage, setSavingStage] = useState('')
      const [roleBusy, setRoleBusy] = useState(false)
      const [sourceBusy, setSourceBusy] = useState(false)
      const [refreshing, setRefreshing] = useState(false)
      const [dragBox, setDragBox] = useState(null)
      const [transparentBg, setTransparentBg] = useState(true)
      const [detectBusy, setDetectBusy] = useState(false)
      const stageRef = useRef(null)
      const dragRef = useRef(null)
      const fileRef = useRef(null)
      const genConfirm = useGenerateConfirm()

      const typeDef = useMemo(function () {
        return ASSET_TYPES.find(function (t) { return t.id === assetType }) || ASSET_TYPES[0]
      }, [assetType])
      const selectedBox = boxes.find(function (b) { return b.id === selectedId }) || null
      const historyItems = useMemo(function () {
        return history.filter(function (r) { return r && r.status === 'done' && r.files && r.files[0] }).slice(0, 8)
      }, [history])

      async function refreshAll(silent) {
        if (!onRefresh) return
        if (!silent) setRefreshing(true)
        try { await onRefresh() } finally { if (!silent) setRefreshing(false) }
      }

      // 进入素材创作时自动拉取最新「最近生成结果」与本地素材库，避免看到旧列表。
      useEffect(function () {
        if (onRefresh) onRefresh()
      }, [])

      function resetSource(nextSource, suggestedName) {
        setSource(nextSource)
        setBoxes([])
        setSelectedId('')
        setDragBox(null)
        dragRef.current = null
        if (suggestedName !== undefined) setName(suggestedName)
      }

      function onSourceFile(ev) {
        const file = ev.target.files && ev.target.files[0]
        ev.target.value = ''
        if (!file) return
        if (!/^image\//.test(file.type)) { toast('只支持图片文件', 'error'); return }
        if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB', 'error'); return }
        setSourceBusy(true)
        fileToDataUrl(file).then(function (dataUrl) {
          const base = file.name.replace(/\.[^.]+$/, '') || '素材原图'
          resetSource({ dataUrl: dataUrl, name: file.name, baseName: base }, base)
          toast('已载入源图，可在图上拖拽框选区域', 'success')
        }).catch(function (e) { toast('读取图片失败：' + String(e.message || e), 'error') })
          .finally(function () { setSourceBusy(false) })
      }

      async function pickHistory(record) {
        if (sourceBusy) return
        setSourceBusy(true)
        try {
          const res = await fetch(historyImagePath(record.id, 0), { credentials: 'same-origin', cache: 'no-store' })
          if (!res.ok) throw new Error('HTTP ' + res.status)
          const blob = await res.blob()
          const dataUrl = await fileToDataUrl(blob)
          const base = '生成结果-' + String(record.id).slice(-6)
          resetSource({ dataUrl: dataUrl, name: 'result.png', baseName: base }, base)
          toast('已使用生成结果作为源图', 'success')
        } catch (e) {
          toast('载入生成结果失败：' + String(e.message || e), 'error')
        } finally { setSourceBusy(false) }
      }

      function clampPoint(ev) {
        const rect = stageRef.current.getBoundingClientRect()
        return {
          x: clamp01((ev.clientX - rect.left) / Math.max(1, rect.width)),
          y: clamp01((ev.clientY - rect.top) / Math.max(1, rect.height)),
        }
      }

      function onPointerDown(ev) {
        if (ev.button !== 0 || !source || !stageRef.current) return
        if (ev.target && ev.target.closest && ev.target.closest('.iwb-box')) return
        const p = clampPoint(ev)
        dragRef.current = { start: p }
        try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch (e) { /* ignore */ }
        setDragBox({ x1: p.x, y1: p.y, x2: p.x, y2: p.y })
        setSelectedId('')
      }

      function onPointerMove(ev) {
        if (!dragRef.current || !stageRef.current) return
        const p = clampPoint(ev)
        setDragBox({ x1: dragRef.current.start.x, y1: dragRef.current.start.y, x2: p.x, y2: p.y })
      }

      function onPointerUp(ev) {
        if (!dragRef.current || !stageRef.current) return
        const p = clampPoint(ev)
        const start = dragRef.current.start
        dragRef.current = null
        try { ev.currentTarget.releasePointerCapture(ev.pointerId) } catch (e) { /* ignore */ }
        setDragBox(null)
        const x = Math.min(start.x, p.x)
        const y = Math.min(start.y, p.y)
        const w = Math.abs(p.x - start.x)
        const h = Math.abs(p.y - start.y)
        if (w < 0.015 || h < 0.015) return
        const id = 'box-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
        setBoxes(function (prev) {
          const box = {
            id: id, x: x, y: y, w: w, h: h,
            name: '部件 ' + (prev.length + 1),
            typeLabel: typeDef.label,
          }
          return prev.concat([box])
        })
        setSelectedId(id)
      }

      function updateBox(id, patch) {
        setBoxes(function (prev) { return prev.map(function (b) { return b.id === id ? Object.assign({}, b, patch) : b }) })
      }

      function removeBox(id) {
        setBoxes(function (prev) { return prev.filter(function (b) { return b.id !== id }) })
        if (selectedId === id) setSelectedId('')
      }

      function buildMeta() {
        return {
          category: typeDef.category,
          name: String(name || '').trim() || (source && source.baseName) || '未命名素材',
          tags: tags,
          description: description,
        }
      }

      async function saveOriginal() {
        if (!source || saving) return
        setSaving(true)
        try {
          const meta = buildMeta()
          const res = await apiPost('/library/save', {
            category: meta.category,
            name: meta.name,
            tags: meta.tags,
            description: meta.description,
            assetType: typeDef.id,
            images: [{ name: source.name || '原图', dataUrl: source.dataUrl }],
          })
          toast('已保存原图到本地素材库', 'success')
          if (props.onSaved) props.onSaved(res && res.entry)
          await refreshAll(true)
        } catch (e) {
          toast('保存失败：' + String(e.message || e), 'error')
        } finally { setSaving(false) }
      }

      async function createRoleFromSource() {
        if (!source || roleBusy || saving) return
        setRoleBusy(true)
        try {
          const roleName = String(name || '').trim() || source.baseName || '未命名角色'
          const res = await apiPost('/roles', {
            name: roleName,
            appearance: String(description || '').trim(),
            tags: String(tags || '').trim(),
            status: '草稿',
            note: '从素材创作源图创建',
            refs: [{
              name: source.name || 'source.png',
              label: '素材参考图',
              refRole: 'face',
              primary: true,
              dataUrl: source.dataUrl,
            }],
          })
          if (!res || !res.role) throw new Error('接口没有返回角色')
          toast('已创建角色「' + res.role.name + '」，可在「角色库」继续编辑或生成头像 / 全身图 / 转面板 / 表情', 'success')
          if (props.onRoleCreated) props.onRoleCreated(res.role)
        } catch (e) {
          toast('创建角色失败：' + String(e.message || e), 'error')
        } finally { setRoleBusy(false) }
      }

      async function autoDetectBox() {
        if (!source || detectBusy) return
        setDetectBusy(true)
        try {
          const box = await detectSubjectBox(source.dataUrl, 40)
          if (!box) {
            toast('没有检测到明显主体：背景可能较复杂，请手动拖拽框选', 'info')
            return
          }
          const id = 'box-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
          setBoxes(function (prev) { return prev.concat([{ id: id, x: box.x, y: box.y, w: box.w, h: box.h, name: '主体', typeLabel: typeDef.label }]) })
          setSelectedId(id)
          toast('已自动框选主体，可继续手动调整或直接提取', 'success')
        } catch (e) {
          toast('自动框选失败：' + String(e.message || e), 'error')
        } finally { setDetectBusy(false) }
      }

      async function pollExtractJob(jobId, meta, transparent) {
        setSaving(true)
        try {
          let job = null
          let failures = 0
          for (;;) {
            setSavingStage('AI 提取中…')
            try {
              job = await apiGet('/job?id=' + encodeURIComponent(jobId))
              failures = 0
            } catch (e) {
              if (e && e.status === 404) throw new Error('提取任务不存在（可能已过期）')
              failures++
              if (failures >= 5) throw e
              await sleepMs(Math.min(5000, 700 * Math.pow(2, failures - 1)))
              continue
            }
            if (!job || job.status !== 'running') break
            if (job.stage) setSavingStage(job.stage)
            await sleepMs(700)
          }
          if (!job || job.status !== 'done') {
            const cancelled = job && job.status === 'cancelled'
            const err = new Error(cancelled ? '已取消 AI 提取' : ((job && job.error) || 'AI 提取失败'))
            err.cancelled = cancelled
            throw err
          }
          const result = job.result && typeof job.result === 'object' ? job.result : {}
          toast('AI 已提取并保存素材「' + (result.name || meta.name) + '」到「' + (CAT_LABELS[meta.category] || meta.category) + '」' + (transparent ? '（透明背景 PNG）' : ''), 'success')
          setBoxes([])
          setSelectedId('')
          if (props.onSaved) props.onSaved({ category: result.category || meta.category, id: result.entryId, entryId: result.entryId, name: result.name || meta.name })
          await refreshAll(true)
        } catch (e) {
          if (e && e.cancelled) toast(String(e.message || e), 'info')
          else toast('AI 提取失败：' + String(e.message || e), 'error')
        } finally {
          setSaving(false)
          setSavingStage('')
        }
      }

      async function saveExtracted() {
        if (!source || saving) return
        setSaving(true)
        setSavingStage('准备参考图…')
        try {
          const meta = buildMeta()
          let dataUrl = source.dataUrl
          if (boxes.length > 0) {
            const minX = Math.min.apply(null, boxes.map(function (b) { return b.x }))
            const minY = Math.min.apply(null, boxes.map(function (b) { return b.y }))
            const maxX = Math.max.apply(null, boxes.map(function (b) { return b.x + b.w }))
            const maxY = Math.max.apply(null, boxes.map(function (b) { return b.y + b.h }))
            dataUrl = await cropBoxDataUrl(source.dataUrl, { x: minX, y: minY, w: maxX - minX, h: maxY - minY })
          }
          const previewRes = await apiPost('/library/extract/preview', {
            dataUrl: dataUrl,
            assetType: typeDef.id,
            background: transparentBg ? 'transparent' : 'opaque',
            name: meta.name,
            tags: meta.tags,
            description: meta.description,
            sourceName: source.name || '源图',
          })
          if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
          setSaving(false)
          setSavingStage('')
          genConfirm.open({
            title: '确认 AI 提取' + (previewRes.preview && previewRes.preview.label ? ' · ' + previewRes.preview.label : ''),
            subtitle: '请核对将发送给模型的提示词与输出参数，确认后才会开始提取并保存到素材库',
            preview: previewRes.preview,
            confirmToken: previewRes.confirmToken,
            confirmLabel: '确认并提取',
            note: '确认后会调用当前生图模型提取素材并写入本地素材库，可能产生费用。',
            onCancel: function () { setSaving(false); setSavingStage('') },
            onConfirm: async function (token) {
              setSaving(true)
              setSavingStage('提交提取任务…')
              let started
              try {
                started = await apiPost('/library/extract', { confirmToken: token, sessionId: resolveActiveSessionId() })
                if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
              } catch (e) {
                setSaving(false)
                setSavingStage('')
                throw e
              }
              pollExtractJob(started.jobId, meta, transparentBg)
              return started
            },
          })
        } catch (e) {
          setSaving(false)
          setSavingStage('')
          toast('AI 提取准备失败：' + String(e.message || e), 'error')
        }
      }

      function dragStyle(d) {
        const x = Math.min(d.x1, d.x2)
        const y = Math.min(d.y1, d.y2)
        return {
          left: (x * 100) + '%',
          top: (y * 100) + '%',
          width: (Math.abs(d.x2 - d.x1) * 100) + '%',
          height: (Math.abs(d.y2 - d.y1) * 100) + '%',
        }
      }

      return h(React.Fragment, null, [
        h('div', { key: 'layout', className: 'iwb-asset-layout' }, [
        h('aside', { key: 'src', className: 'iwb-side' }, [
          h('div', { key: 'hd', className: 'iwb-side-head' }, [
            h('div', { key: 't' }, [
              h('div', { key: 'a', className: 'iwb-side-title' }, props.embedded ? '源图' : 'AI 提取素材'),
              h('div', { key: 'b', className: 'iwb-side-sub' }, props.embedded ? '上传或选择一张生成结果' : '上传或选一张生成结果，提取成干净素材并保存到素材库'),
            ]),
            h('button', {
              key: 'u', type: 'button', className: 'iwb-btn small', disabled: sourceBusy,
              onClick: function () { if (fileRef.current) fileRef.current.click() },
            }, [h(Icon, { key: 'i', name: 'upload', size: 13 }), sourceBusy ? '载入中…' : '上传']),
            h('input', { key: 'f', ref: fileRef, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: onSourceFile }),
          ]),
          h('div', { key: 'list', className: 'iwb-shelf-list' }, [
            source
              ? h('div', { key: 'cur', className: 'iwb-source-card' }, [
                h('img', { key: 'im', src: source.dataUrl, alt: source.name || '源图' }),
                h('div', { key: 'm', className: 'iwb-row' }, [
                  h('span', { key: 'n', className: 'iwb-asset-name', style: { flex: 1 } }, source.name || '源图'),
                  h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: function () { resetSource(null, '') } }, '清除'),
                ]),
              ])
              : h('div', { key: 'empty', className: 'iwb-empty' }, [
                h('div', { key: 'a' }, '还没有源图'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击上方「上传」选择图片'),
              ]),
            h('div', { key: 'histt', className: 'iwb-row', style: { padding: '8px 4px 2px', alignItems: 'center' } }, [
              h('span', { key: 't', className: 'iwb-side-sub', style: { flex: 1 } }, '最近生成结果'),
              h('button', {
                key: 'r', type: 'button', className: 'iwb-btn tiny', disabled: refreshing,
                title: '刷新最近生成结果与本地素材库',
                onClick: function () { refreshAll(false) },
              }, refreshing ? '刷新中…' : '刷新'),
            ]),
            historyItems.length === 0
              ? h('div', { key: 'h0', className: 'iwb-empty-sub', style: { padding: '4px' } }, '暂无生成结果')
              : historyItems.map(function (r) {
                return h('button', {
                  key: r.id, type: 'button', className: 'iwb-asset-card',
                  title: r.prompt || '',
                  onClick: function () { pickHistory(r) },
                }, [
                  h('div', { key: 'th', className: 'iwb-asset-thumb' }, h(Img, { path: historyImagePath(r.id, 0), alt: r.prompt || '' })),
                  h('div', { key: 'm', className: 'iwb-asset-meta' }, [
                    h('div', { key: 'n', className: 'iwb-asset-name' }, r.prompt || '生成结果'),
                    h('div', { key: 't', className: 'iwb-asset-tag' }, formatTime(r.updatedAt || r.createdAt)),
                  ]),
                ])
              }),
          ]),
        ]),
        h('main', { key: 'stage', className: 'iwb-canvas' }, [
          h('div', { key: 'hd', className: 'iwb-section-head' }, [
            h('div', { key: 'l' }, [
              h('span', { key: 'a', className: 'iwb-section-title' }, '区域选择'),
              h('span', { key: 'b', className: 'iwb-section-sub' }, boxes.length ? '已框选 ' + boxes.length + ' 个区域（提取时合并裁切）' : '可选：在图上按住拖拽框选要提取的范围'),
            ]),
            h('div', { key: 'r', className: 'iwb-row' }, [
              source ? h('button', { key: 'auto', type: 'button', className: 'iwb-btn tiny', disabled: detectBusy, onClick: autoDetectBox }, detectBusy ? '检测中…' : '自动框选主体') : null,
              boxes.length ? h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny', onClick: function () { setBoxes([]); setSelectedId('') } }, '清空框选') : null,
            ]),
          ]),
          h('div', { key: 'body', className: 'iwb-asset-stage' }, source
            ? h('div', {
              key: 'canvas', className: 'iwb-asset-stage-canvas', ref: stageRef,
              onPointerDown: onPointerDown, onPointerMove: onPointerMove, onPointerUp: onPointerUp, onPointerCancel: onPointerUp,
            }, [
              h('img', { key: 'img', src: source.dataUrl, alt: source.name || '源图', draggable: false }),
              boxes.map(function (box) {
                return h('div', {
                  key: box.id,
                  className: cx('iwb-box', selectedId === box.id && 'active'),
                  style: { left: (box.x * 100) + '%', top: (box.y * 100) + '%', width: (box.w * 100) + '%', height: (box.h * 100) + '%' },
                  onPointerDown: function (ev) { ev.stopPropagation(); setSelectedId(box.id) },
                }, [
                  h('span', { key: 'l', className: 'iwb-box-label' }, box.name || '区域'),
                  h('button', {
                    key: 'x', type: 'button', className: 'iwb-box-x', title: '删除框选',
                    onPointerDown: function (ev) { ev.stopPropagation() },
                    onClick: function (ev) { ev.stopPropagation(); removeBox(box.id) },
                  }, h(Icon, { name: 'x', size: 10 })),
                ])
              }),
              dragBox ? h('div', { key: 'dragging', className: 'iwb-box dragging', style: dragStyle(dragBox) }) : null,
            ])
            : h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty' }, [
              h(Icon, { key: 'i', name: 'image', size: 30 }),
              h('div', { key: 'a' }, '从左侧上传图片，或选择一张生成结果'),
              h('div', { key: 'b', className: 'iwb-empty-sub' }, '载入后可整图 AI 提取，或拖拽框选要提取的服装、发型、姿势、场景或道具'),
            ])),
        ]),
        h('aside', { key: 'form', className: 'iwb-right' }, [
          h('div', { key: 'hd', className: 'iwb-section-head' }, [
            h('span', { key: 't', className: 'iwb-section-title' }, '素材信息'),
            h('span', { key: 's', className: 'iwb-section-sub' }, typeDef.label),
          ]),
          h('div', { key: 'form', className: 'iwb-prompt-form' }, [
            h('div', { key: 'type', className: 'iwb-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '素材类型'),
              h('div', { key: 'g', className: 'iwb-type-grid' }, ASSET_TYPES.map(function (t) {
                return h('button', {
                  key: t.id, type: 'button',
                  className: cx('iwb-type-btn', assetType === t.id && 'active'),
                  title: t.hint,
                  onClick: function () { setAssetType(t.id) },
                }, t.label)
              })),
            ]),
            h(Field, { key: 'name', label: '素材名称', hint: typeDef.hint },
              h('input', { type: 'text', className: 'iwb-input', value: name, placeholder: '例如：学院制服套装', onChange: function (e) { setName(e.target.value) } })),
            source ? h('div', { key: 'role-asset', className: 'iwb-role-asset' }, [
              h('div', { key: 'tx', className: 'iwb-role-asset-tx' }, [
                h('div', { key: 't', className: 'iwb-role-asset-title' }, '也可以保存为角色'),
                h('div', { key: 'h', className: 'iwb-field-hint' }, '用当前源图创建角色草稿，后续可生成头像 / 全身图 / 转面板 / 表情'),
              ]),
              h('button', {
                key: 'b', type: 'button', className: 'iwb-btn small',
                disabled: roleBusy || saving,
                onClick: createRoleFromSource,
              }, roleBusy ? '创建中…' : '创建角色'),
            ]) : null,
            selectedBox ? h(Field, { key: 'boxname', label: '当前区域名称' },
              h('input', {
                type: 'text', className: 'iwb-input',
                value: selectedBox.name, placeholder: '例如：上衣 / 百褶裙',
                onChange: function (e) { updateBox(selectedBox.id, { name: e.target.value }) },
              })) : null,
            h('div', { key: 'cutout', className: 'iwb-field' }, [
              h('label', { key: 'l', className: 'iwb-check-row' }, [
                h('input', { key: 'i', type: 'checkbox', checked: transparentBg, onChange: function (e) { setTransparentBg(e.target.checked) } }),
                h('span', { key: 't' }, '透明背景 PNG（生成抠图素材）'),
              ]),
              h('span', { key: 'h', className: 'iwb-field-hint' }, '勾选后向模型请求透明背景 PNG，适合直接当素材参考；取消则生成纯色背景。'),
            ]),
            h('details', { key: 'more', className: 'iwb-asset-more' }, [
              h('summary', { key: 's' }, '更多素材信息（标签、描述）'),
              h('div', { key: 'body', className: 'iwb-asset-more-body' }, [
                h(Field, { key: 'tags', label: '标签', hint: '用逗号分隔，例如：学院, 水手服, 百褶裙' },
                  h('input', { type: 'text', className: 'iwb-input', value: tags, placeholder: '学院, 水手服, 百褶裙', onChange: function (e) { setTags(e.target.value) } })),
                h(Field, { key: 'desc', label: '外观描述', hint: '会写入后续生成的参考图说明' },
                  h('textarea', { className: 'iwb-textarea', rows: 3, value: description, placeholder: '描述款式、颜色、材质与细节', onChange: function (e) { setDescription(e.target.value) } })),
              ]),
            ]),
          ]),
          h('div', { key: 'ft', className: 'iwb-prompt-footer' }, [
            h('div', { key: 'act', className: 'iwb-gen-actions' }, [
              h('button', {
                key: 'orig', type: 'button', className: 'iwb-btn', disabled: !source || saving,
                title: '不裁剪，直接把整张源图保存到本地素材库',
                onClick: saveOriginal,
              }, '保存原图'),
              h('button', {
                key: 'ext', type: 'button', className: 'iwb-btn primary big', disabled: !source || saving,
                title: '调用生图模型把服装 / 素材提取成干净的素材图并保存到本地素材库（会计费）',
                onClick: saveExtracted,
              }, saving ? (savingStage || 'AI 提取中…') : ('AI 提取并保存' + (boxes.length ? '（合并 ' + boxes.length + ' 框）' : ''))),
            ]),
            h('div', { key: 'hint', className: 'iwb-foot-hint' }, source && source.dataUrl ? '将调用生图模型（消耗额度）并保存到 library/' + typeDef.category + '/' : '先上传或选择源图'),
          ]),
        ]),
        ]),
        h(GenerateConfirmModal, {
          key: 'extract-confirm',
          request: genConfirm.request,
          busy: genConfirm.busy,
          error: genConfirm.error,
          onCancel: genConfirm.cancel,
          onConfirm: genConfirm.confirm,
        }),
      ])
    }

    // ---- 角色库工作区 ----------------------------------------------------------

    const ROLE_STATUSES = ['草稿', '可用', '已锁定', '归档']
    const CONSISTENCY_PROBLEM_TAGS = ['脸型漂移', '五官变化', '发型变化', '服装变化', '体型变化', '配饰变化', '场景串扰', '其他']
    const ROLE_LOCK_FIELDS = [
      ['face', '脸型 / 五官', '例如：鹅蛋脸，眼尾微挑，鼻梁挺直'],
      ['hair', '发型 / 发色', '例如：银白色齐肩直发，薄刘海'],
      ['eyes', '眼睛', '例如：红瞳，眼型偏长'],
      ['body', '体型', '例如：身形纤细，肩线平直'],
      ['signature', '标志特征', '例如：左耳银色耳坠，锁骨小痣'],
      ['outfit', '服装', '默认服饰或图标服装'],
    ]
    const ROLE_LOCK_LABELS = ROLE_LOCK_FIELDS.reduce(function (acc, x) { acc[x[0]] = x[1]; return acc }, {})
    const ROLE_DEFAULT_LOCKS = ROLE_LOCK_FIELDS.map(function (x) { return x[0] })

    function normalizeLocksClient(value) {
      if (!Array.isArray(value)) return ROLE_DEFAULT_LOCKS.slice()
      return ROLE_DEFAULT_LOCKS.filter(function (key) { return value.indexOf(key) >= 0 })
    }

    function emptyRoleDraft() {
      return {
        name: '', aliases: '', tags: '', status: '草稿',
        appearance: '', face: '', hair: '', eyes: '', body: '', signature: '',
        defaultOutfit: '', defaultOutfitId: '', persona: '',
        locks: ROLE_DEFAULT_LOCKS.slice(),
        // 旧版字段只用于保留 / 清理已有数据，不在新界面编辑。
        fixed: '', negative: '', hairVariants: '', situational: '',
      }
    }

    function roleToDraft(role) {
      const d = emptyRoleDraft()
      if (!role) return d
      Object.keys(d).forEach(function (k) {
        if (k !== 'locks' && typeof role[k] === 'string') d[k] = role[k]
      })
      if (role.status) d.status = role.status
      d.locks = normalizeLocksClient(role.locks)
      return d
    }

    function rolePrimaryRefOf(role) {
      if (!role) return null
      if (role.primaryRef) return role.primaryRef
      if (!Array.isArray(role.refs) || !role.refs.length) return null
      return role.refs.find(function (r) { return r.primary }) || role.refs[0]
    }

    function roleRefTypeOfClient(ref) {
      const text = [ref && ref.refRole, ref && ref.label].filter(Boolean).join(' ')
      if (/表情|九宫格/.test(text)) return 'expression'
      if (/三视图|转面板|设定图/.test(text)) return 'sheet'
      if (/全身|体型|身材/.test(text)) return 'fullBody'
      if (/服装|服饰|衣/.test(text)) return 'outfit'
      if (/头像|脸部|五官|封面|脸/.test(text)) return 'portrait'
      if (/姿势|动作/.test(text)) return 'pose'
      return 'other'
    }

    function roleRefIsSheetClient(ref) {
      const kind = roleRefTypeOfClient(ref)
      return kind === 'sheet' || kind === 'expression'
    }

    function roleRefUseHintClient(ref) {
      switch (roleRefTypeOfClient(ref)) {
        case 'portrait': return { label: '角色头像（锁定脸型五官与发型）', description: '严格保持脸型、五官、发型发色与气质一致' }
        case 'fullBody': return { label: '角色全身（锁定体型与服装）', description: '严格保持体型比例、服装款式、颜色、材质与配饰一致' }
        case 'outfit': return { label: '角色服装（锁定服装）', description: '严格保持服装款式、颜色、材质与配饰一致' }
        case 'sheet': return { label: '角色转面板（多角度结构参考）', description: '参考多角度结构、发型与服装设定，仅用于多视图任务，不要复刻拼图排版' }
        case 'expression': return { label: '角色表情设定（表情参考）', description: '仅参考表情变化与五官特征，不要复刻九宫格排版' }
        case 'pose': return { label: '角色姿势参考', description: '参考角色动作与体态，保持人物特征一致' }
        default: return { label: '角色参考', description: '严格保持角色脸型、发型、体型与服装特征一致' }
      }
    }

    function roleRefKindLabelClient(ref) {
      switch (roleRefTypeOfClient(ref)) {
        case 'portrait': return '脸部/发型'
        case 'fullBody': return '体型/服装'
        case 'outfit': return '服装'
        case 'sheet': return '设定图'
        case 'expression': return '表情设定'
        case 'pose': return '姿势'
        default: return '参考'
      }
    }

    function roleRefRankClient(ref) {
      switch (roleRefTypeOfClient(ref)) {
        case 'portrait': return 4
        case 'fullBody': return 3
        case 'outfit': return 2
        case 'pose': return 1
        default: return 0
      }
    }

    function sortedRoleRefsClient(role) {
      const list = role && Array.isArray(role.refs) ? role.refs.slice() : []
      if (!list.length && role && role.primaryRef && role.primaryRef.id) list.push(Object.assign({ primary: true }, role.primaryRef))
      return list.sort(function (a, b) {
        return (Number(b.primary) - Number(a.primary)) || (roleRefRankClient(b) - roleRefRankClient(a))
      })
    }

    /** 智能选图：主参考 + 互补参考；普通场景默认不带表情/转面板设定图。 */
    function smartRoleRefsClient(role, modeId) {
      const all = sortedRoleRefsClient(role)
      if (!all.length) return []
      const clean = all.filter(function (ref) { return !roleRefIsSheetClient(ref) })
      if (!clean.length) return [all[0]]
      const primary = clean.find(function (ref) { return ref.primary }) || clean[0]
      const limit = (modeId === 'edit' || modeId === 'style') ? 1 : 2
      const chosen = [primary]
      if (limit > 1) {
        const kind = roleRefTypeOfClient(primary)
        let complement = null
        if (kind === 'portrait') {
          complement = clean.find(function (ref) { return ref !== primary && roleRefTypeOfClient(ref) === 'fullBody' })
        } else if (kind === 'fullBody') {
          complement = clean.find(function (ref) { return ref !== primary && roleRefTypeOfClient(ref) === 'portrait' })
        }
        if (!complement) complement = clean.find(function (ref) { return ref !== primary })
        if (complement) chosen.push(complement)
      }
      return chosen.slice(0, limit)
    }

    function roleRefToSlotItem(role, ref, slot) {
      const hint = roleRefUseHintClient(ref)
      return {
        uid: 'role:' + role.id + ':' + ref.id,
        type: 'role',
        roleId: role.id,
        refId: ref.id,
        name: role.name,
        roleName: role.name,
        label: ref.label || ref.refRole || role.name,
        refRole: ref.refRole || '',
        primary: ref.primary === true,
        roleMain: false,
        description: hint.description,
        path: roleRefPath(role.id, ref.id),
        role: slot,
      }
    }

    const ROLE_PLANS_STORAGE_PREFIX = 'dsh-iwb:role-plans:v1'

    function rolePlansStorageKey(sessionId) {
      const sid = String(sessionId || '')
      return ROLE_PLANS_STORAGE_PREFIX + ':' + (sid ? encodeURIComponent(sid) : 'default')
    }

    function sanitizeRolePlans(raw) {
      const out = {}
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
      Object.keys(raw).slice(0, 20).forEach(function (modeId) {
        const list = Array.isArray(raw[modeId]) ? raw[modeId] : []
        const plan = list.slice(0, 8).map(function (entry) {
          if (!entry || typeof entry.roleId !== 'string' || !entry.roleId) return null
          const refIds = Array.isArray(entry.refIds)
            ? entry.refIds.filter(function (id) { return typeof id === 'string' && id }).slice(0, 30)
            : []
          if (!refIds.length) return null
          return {
            roleId: entry.roleId,
            slot: typeof entry.slot === 'string' && entry.slot ? entry.slot : 'character',
            refIds: refIds,
            main: entry.main === true,
          }
        }).filter(Boolean)
        if (plan.length) out[modeId] = plan
      })
      return out
    }

    function readStoredRolePlans(sessionId) {
      try {
        const raw = localStorage.getItem(rolePlansStorageKey(sessionId))
        return raw ? sanitizeRolePlans(JSON.parse(raw)) : {}
      } catch (e) { return {} }
    }

    function writeStoredRolePlans(sessionId, plans) {
      try {
        const key = rolePlansStorageKey(sessionId)
        if (!plans || !Object.keys(plans).length) localStorage.removeItem(key)
        else localStorage.setItem(key, JSON.stringify(plans))
      } catch (e) { /* 隐私模式或配额忽略 */ }
    }

    function slotsHaveRoleRefs(slots) {
      return SLOT_ORDER.some(function (s) {
        return (slots[s] || []).some(function (x) { return x && x.type === 'role' })
      })
    }

    function captureRolePlanFromSlots(slots) {
      const order = []
      const map = {}
      SLOT_ORDER.forEach(function (slot) {
        (slots[slot] || []).forEach(function (item) {
          if (!item || item.type !== 'role' || !item.roleId || !item.refId) return
          if (!map[item.roleId]) {
            map[item.roleId] = { roleId: item.roleId, slot: item.role || slot, refIds: [], main: false }
            order.push(item.roleId)
          }
          const entry = map[item.roleId]
          if (entry.refIds.indexOf(item.refId) < 0) entry.refIds.push(item.refId)
          if (item.roleMain === true) entry.main = true
        })
      })
      if (order.length) map[order[0]].main = true
      return order.map(function (id) { return map[id] })
    }

    function normalizeRoleMainInSlots(slots) {
      const order = []
      SLOT_ORDER.forEach(function (s) {
        (slots[s] || []).forEach(function (x) {
          if (x && x.type === 'role' && x.roleId && order.indexOf(x.roleId) < 0) order.push(x.roleId)
        })
      })
      const mainId = order[0] || ''
      const next = Object.assign({}, slots)
      SLOT_ORDER.forEach(function (s) {
        const list = slots[s] || []
        next[s] = list.map(function (x) {
          return x && x.type === 'role' ? Object.assign({}, x, { roleMain: x.roleId === mainId }) : x
        })
      })
      return next
    }

    function insertRoleItemsInSlots(prevSlots, roleId, slot, items) {
      const next = Object.assign({}, prevSlots)
      SLOT_ORDER.forEach(function (s) {
        next[s] = (prevSlots[s] || []).filter(function (x) { return !(x && x.type === 'role' && x.roleId === roleId) })
      })
      const oldList = prevSlots[slot] || []
      const firstOldIdx = oldList.findIndex(function (x) { return x && x.type === 'role' && x.roleId === roleId })
      const base = next[slot] || []
      let insertAt
      if (firstOldIdx >= 0) {
        insertAt = oldList.slice(0, firstOldIdx).filter(function (x) { return !(x && x.type === 'role' && x.roleId === roleId) }).length
      } else {
        insertAt = 0
        while (insertAt < base.length && base[insertAt] && base[insertAt].type === 'role') insertAt++
      }
      next[slot] = base.slice(0, insertAt).concat(items, base.slice(insertAt))
      return next
    }

    function appendRoleItemToSlots(prevSlots, roleId, slot, item) {
      const next = Object.assign({}, prevSlots)
      const list = prevSlots[slot] || []
      let lastIdx = -1
      list.forEach(function (x, i) { if (x && x.type === 'role' && x.roleId === roleId) lastIdx = i })
      let insertAt
      if (lastIdx >= 0) insertAt = lastIdx + 1
      else {
        insertAt = 0
        while (insertAt < list.length && list[insertAt] && list[insertAt].type === 'role') insertAt++
      }
      next[slot] = list.slice(0, insertAt).concat([item], list.slice(insertAt))
      return next
    }

    function removeRoleItemsFromSlots(prevSlots, roleId, refId) {
      const next = Object.assign({}, prevSlots)
      SLOT_ORDER.forEach(function (s) {
        next[s] = (prevSlots[s] || []).filter(function (x) {
          if (!x || x.type !== 'role' || x.roleId !== roleId) return true
          return refId ? x.refId !== refId : false
        })
      })
      return next
    }

    function promoteRoleInSlots(prevSlots, roleId, preferredSlot) {
      const targetItems = []
      SLOT_ORDER.forEach(function (s) {
        (prevSlots[s] || []).forEach(function (x) {
          if (x && x.type === 'role' && x.roleId === roleId) targetItems.push(x)
        })
      })
      if (!targetItems.length) return prevSlots
      let mainSlot = SLOT_ORDER.indexOf(preferredSlot) >= 0 ? preferredSlot : ''
      if (!mainSlot) {
        for (let i = 0; i < SLOT_ORDER.length; i++) {
          const s = SLOT_ORDER[i]
          if ((prevSlots[s] || []).some(function (x) { return x && x.type === 'role' })) { mainSlot = s; break }
        }
      }
      if (!mainSlot) return prevSlots
      const next = Object.assign({}, prevSlots)
      SLOT_ORDER.forEach(function (s) {
        next[s] = (prevSlots[s] || []).filter(function (x) { return !(x && x.type === 'role' && x.roleId === roleId) })
      })
      next[mainSlot] = targetItems.concat(next[mainSlot] || [])
      return normalizeRoleMainInSlots(next)
    }

    function buildSmartRolePlanFromSlots(prevSlots, roles, modeId) {
      const current = captureRolePlanFromSlots(prevSlots)
      if (!current.length) return []
      return current.map(function (entry) {
        const role = (roles || []).find(function (r) { return r && r.id === entry.roleId })
        if (!role) return null
        const picks = smartRoleRefsClient(role, modeId)
        if (!picks.length) return null
        return {
          roleId: role.id,
          slot: entry.slot,
          refIds: picks.map(function (ref) { return ref.id }),
          main: entry.main,
        }
      }).filter(Boolean)
    }

    function applyRolePlanToSlots(prevSlots, plan, roles, modeDef, maxRefs) {
      const next = Object.assign({}, prevSlots)
      SLOT_ORDER.forEach(function (s) {
        next[s] = (prevSlots[s] || []).filter(function (x) { return !(x && x.type === 'role') })
      })
      const slotList = (modeDef && modeDef.slots) || []
      const nonRoleTotal = SLOT_ORDER.reduce(function (n, s) { return n + ((next[s] || []).length) }, 0)
      let available = Math.max(0, maxRefs - nonRoleTotal)
      const itemsBySlot = {}
      ;(plan || []).forEach(function (entry) {
        if (available <= 0 || !entry || !entry.roleId) return
        const role = (roles || []).find(function (r) { return r && r.id === entry.roleId })
        if (!role) return
        let slot = entry.slot || 'character'
        if (slotList.indexOf(slot) < 0) slot = slotList.indexOf('character') >= 0 ? 'character' : (slotList[0] || 'extra')
        const allRefs = sortedRoleRefsClient(role)
        const byId = {}
        allRefs.forEach(function (ref) { byId[ref.id] = ref })
        ;(entry.refIds || []).forEach(function (refId) {
          if (available <= 0) return
          const ref = byId[refId]
          if (!ref) return
          const item = roleRefToSlotItem(role, ref, slot)
          item.roleMain = entry.main === true
          if (!itemsBySlot[slot]) itemsBySlot[slot] = []
          itemsBySlot[slot].push(item)
          available--
        })
      })
      Object.keys(itemsBySlot).forEach(function (slot) {
        next[slot] = itemsBySlot[slot].concat(next[slot] || [])
      })
      return normalizeRoleMainInSlots(next)
    }

    function roleSummaryOf(role) {
      if (!role) return null
      const primary = rolePrimaryRefOf(role)
      const refs = Array.isArray(role.refs) ? role.refs : []
      return {
        id: role.id,
        name: role.name || '未命名角色',
        status: role.status || '草稿',
        favorite: role.favorite === true,
        tags: role.tags || '',
        aliases: role.aliases || '',
        appearance: role.appearance || '',
        face: role.face || '',
        hair: role.hair || '',
        eyes: role.eyes || '',
        signature: role.signature || '',
        defaultOutfit: role.defaultOutfit || '',
        updatedAt: role.updatedAt || '',
        refsCount: role.refsCount !== undefined ? role.refsCount : refs.length,
        baseline: role.baseline || null,
        refs: refs.map(function (ref) {
          return {
            id: ref.id || '',
            label: ref.label || '',
            refRole: ref.refRole || '',
            primary: ref.primary === true,
          }
        }),
        primaryRef: primary ? {
          id: primary.id, label: primary.label, refRole: primary.refRole, file: primary.file, primary: true,
        } : null,
        description: role.description || [role.name, role.appearance, role.face].filter(Boolean).join('；').slice(0, 600),
      }
    }

    function RoleWorkspace(props) {
      const onRoleMutation = props.onRoleMutation
      const initialRoles = Array.isArray(props.roles) ? props.roles : []
      const onUseRole = props.onUseRole
      const onOpenImage = props.onOpenImage
      const toast = props.toast
      const providerLabel = props.providerLabel || '生图模型'
      const rolePrompts = props.rolePrompts || null
      const assistInfo = props.roleAssist || { available: false, model: '', visionAvailable: false, visionReason: '' }
      const outfitEntries = (props.library && props.library.entries && props.library.entries.outfits) || []
      const [roles, setRoles] = useState(initialRoles)
      const [roleTotal, setRoleTotal] = useState(props.rolesTotal !== undefined ? props.rolesTotal : initialRoles.length)
      const [roleListBusy, setRoleListBusy] = useState(false)
      const [roleMoreBusy, setRoleMoreBusy] = useState(false)
      const [selectedId, setSelectedId] = useState('')
      const [selectedRole, setSelectedRole] = useState(null)
      const [detailBusy, setDetailBusy] = useState(false)
      const [compare, setCompare] = useState(null)
      const [creating, setCreating] = useState(false)
      const [draft, setDraft] = useState(emptyRoleDraft)
      const [search, setSearch] = useState('')
      const [filter, setFilter] = useState('all')
      const [note, setNote] = useState('')
      const [saving, setSaving] = useState(false)
      const [refBusy, setRefBusy] = useState(false)
      const [uploadRefRole, setUploadRefRole] = useState('参考图')
      const [draftRefs, setDraftRefs] = useState([])
      const [createRefBusy, setCreateRefBusy] = useState(false)
      const [createGen, setCreateGen] = useState('portrait')
      const [createGenTouched, setCreateGenTouched] = useState(false)
      const [actionBusy, setActionBusy] = useState('')
      const [roleJob, setRoleJob] = useState(null)
      const [rolePromptExtra, setRolePromptExtra] = useState('')
      const rolePollTokenRef = useRef(0)
      const roleMountedRef = useRef(true)
      const detailReqRef = useRef(0)
      const roleListSeqRef = useRef(0)
      const roleListAbortRef = useRef(null)
      const roleFilterReadyRef = useRef(false)
      const [consistencyScore, setConsistencyScore] = useState('')
      const [consistencyNote, setConsistencyNote] = useState('')
      const [consistencyScenes, setConsistencyScenes] = useState(function () {
        return rolePrompts && Array.isArray(rolePrompts.consistency) ? rolePrompts.consistency.join('\n') : ''
      })
      const [consistencyDrafts, setConsistencyDrafts] = useState({})
      const [deleteArmed, setDeleteArmed] = useState(false)
      const [trashOpen, setTrashOpen] = useState(false)
      const [trashItems, setTrashItems] = useState([])
      const [trashLoading, setTrashLoading] = useState(false)
      const [trashBusy, setTrashBusy] = useState('')
      const [roleAssistBusy, setRoleAssistBusy] = useState('')
      const [roleAssistNote, setRoleAssistNote] = useState('')
      const [previewOpen, setPreviewOpen] = useState(false)
      const [rolePreview, setRolePreview] = useState(null)
      const [previewBusy, setPreviewBusy] = useState(false)
      const refFileRef = useRef(null)
      const draftRefFileRef = useRef(null)
      const compareDialogRef = useRef(null)
      const trashDialogRef = useRef(null)
      const genConfirm = useGenerateConfirm()
      useDialogA11y(!!compare, function () { setCompare(null) }, compareDialogRef)
      useDialogA11y(trashOpen, function () { setTrashOpen(false) }, trashDialogRef)
      useEffect(function () {
        const timer = setTimeout(function () {
          if (creating) {
            syncWorkbenchContext({
              workspace: 'role',
              selectedRole: String(draft.name || '').trim() ? {
                id: '', name: draft.name, status: draft.status, appearance: draft.appearance,
                face: draft.face, hair: draft.hair, persona: draft.persona, tags: draft.tags, refsCount: draftRefs.length,
              } : null,
            })
            return
          }
          if (selectedRole) {
            syncWorkbenchContext({
              workspace: 'role',
              selectedRole: {
                id: selectedRole.id, name: selectedRole.name, status: selectedRole.status,
                appearance: selectedRole.appearance, face: selectedRole.face, hair: selectedRole.hair,
                persona: selectedRole.persona, tags: selectedRole.tags, refsCount: Array.isArray(selectedRole.refs) ? selectedRole.refs.length : 0,
              },
            })
            return
          }
          syncWorkbenchContext({ workspace: 'role', selectedRole: null })
        }, 350)
        return function () { clearTimeout(timer) }
      }, [creating, selectedRole, draft.name, draft.status, draft.appearance, draft.face, draft.hair, draft.persona, draft.tags, draftRefs.length])

      async function loadRoleList(options) {
        const opts = options || {}
        const append = !!opts.append
        const limit = append ? 40 : (opts.keepCount ? Math.max(40, roles.length) : 40)
        const offset = append ? roles.length : 0
        let url = '/roles?summary=1&limit=' + limit + '&offset=' + offset
        const q = String(search || '').trim()
        if (q) url += '&query=' + encodeURIComponent(q)
        if (filter === 'favorite') url += '&favorite=1'
        let seq = roleListSeqRef.current
        let ctrl = roleListAbortRef.current
        if (!append) {
          seq = ++roleListSeqRef.current
          if (roleListAbortRef.current) {
            try { roleListAbortRef.current.abort() } catch (e) { /* ignore */ }
          }
          ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
          roleListAbortRef.current = ctrl
          setRoleListBusy(true)
        } else {
          if (roleMoreBusy) return []
          setRoleMoreBusy(true)
          if (!ctrl && typeof AbortController !== 'undefined') {
            ctrl = new AbortController()
            roleListAbortRef.current = ctrl
          }
        }
        if (!append) setRoleMoreBusy(false)
        try {
          const res = await apiGet(url, ctrl ? { signal: ctrl.signal } : undefined)
          if (seq !== roleListSeqRef.current || !roleMountedRef.current) return []
          const items = (res && Array.isArray(res.roles)) ? res.roles : []
          setRoleTotal(Number(res && res.total) || 0)
          setRoles(function (prev) {
            if (!append) return items
            const seen = new Set(prev.map(function (x) { return x.id }))
            return prev.concat(items.filter(function (x) { return !seen.has(x.id) }))
          })
          return items
        } catch (e) {
          if (isAbortError(e) || seq !== roleListSeqRef.current || !roleMountedRef.current) return []
          toast('读取角色库失败：' + String((e && e.message) || e), 'error')
          return []
        } finally {
          if (roleMountedRef.current) {
            if (append) setRoleMoreBusy(false)
            else if (seq === roleListSeqRef.current) setRoleListBusy(false)
          }
        }
      }

      function applyRoleToList(role, deletedId, created) {
        if (deletedId) {
          setRoles(function (prev) { return prev.filter(function (r) { return r.id !== deletedId }) })
          if (onRoleMutation) onRoleMutation({ deletedId: deletedId })
          return
        }
        if (!role) return
        const summary = roleSummaryOf(role)
        setRoles(function (prev) {
          const index = prev.findIndex(function (r) { return r.id === summary.id })
          if (index < 0) return [summary].concat(prev)
          const next = prev.slice()
          next[index] = Object.assign({}, prev[index], summary)
          return next
        })
        if (onRoleMutation) onRoleMutation({ role: role, created: !!created })
      }

      async function refreshRoleData(role) {
        if (role) {
          setSelectedRole(role)
          setSelectedId(role.id)
          setDraft(roleToDraft(role))
          setNote('')
          applyRoleToList(role)
        }
        if (search || filter !== 'all') await loadRoleList({ keepCount: true })
      }

      const visibleRoles = roles

      useEffect(function () {
        roleMountedRef.current = true
        if (!initialRoles.length) loadRoleList({})
        const saved = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()))
        if (saved && saved.roleId) {
          setSelectedId(saved.roleId)
          resumeRoleJob(saved)
        }
        return function () {
          roleMountedRef.current = false
          rolePollTokenRef.current++
          roleListSeqRef.current++
          if (roleListAbortRef.current) {
            try { roleListAbortRef.current.abort() } catch (e) { /* ignore */ }
          }
        }
      }, [])

      useEffect(function () {
        if (!roleFilterReadyRef.current) { roleFilterReadyRef.current = true; return undefined }
        const timer = setTimeout(function () { loadRoleList({}) }, 250)
        return function () { clearTimeout(timer) }
      }, [search, filter])

      useEffect(function () {
        if (!selectedRole) { setConsistencyScore(''); setConsistencyNote(''); return }
        const c = selectedRole.consistency || {}
        setConsistencyScore(c.score ? String(c.score) : '')
        setConsistencyNote(c.note || '')
      }, [selectedRole && selectedRole.id, selectedRole && selectedRole.consistency && selectedRole.consistency.updatedAt])

      useEffect(function () {
        if (creating) return
        if (roles.length === 0) {
          if (selectedId) {
            setSelectedId('')
            setSelectedRole(null)
            setDraft(emptyRoleDraft())
            setNote('')
          }
          return
        }
        if (!selectedId || !roles.some(function (r) { return r.id === selectedId })) {
          const first = roles[0]
          setSelectedId(first.id)
          setSelectedRole(null)
          setNote('')
        }
      }, [roles, selectedId, creating])

      useEffect(function () {
        if (creating || !selectedId) return undefined
        if (selectedRole && selectedRole.id === selectedId && Array.isArray(selectedRole.refs)) return undefined
        let alive = true
        const token = ++detailReqRef.current
        setDetailBusy(true)
        apiGet('/roles/' + encodeURIComponent(selectedId)).then(function (res) {
          if (!alive || token !== detailReqRef.current) return
          const role = res && res.role
          if (!role) return
          setSelectedRole(role)
          setDraft(roleToDraft(role))
          setNote('')
        }).catch(function (e) {
          if (alive) toast('读取角色详情失败：' + String((e && e.message) || e), 'error')
        }).finally(function () {
          if (alive && token === detailReqRef.current) setDetailBusy(false)
        })
        return function () { alive = false }
      }, [selectedId, creating])

      function updateDraft(key, value) {
        setDraft(function (prev) { return Object.assign({}, prev, { [key]: value }) })
      }

      function toggleRoleLock(key) {
        setDraft(function (prev) {
          const current = normalizeLocksClient(prev.locks)
          const next = current.indexOf(key) >= 0
            ? current.filter(function (k) { return k !== key })
            : current.concat([key])
          return Object.assign({}, prev, { locks: normalizeLocksClient(next) })
        })
      }

      function applyRoleAssistFields(fields) {
        if (!fields || typeof fields !== 'object') return
        const allowed = ['appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'defaultOutfit']
        setDraft(function (prev) {
          const next = Object.assign({}, prev)
          allowed.forEach(function (key) {
            if (typeof fields[key] === 'string' && fields[key].trim()) next[key] = fields[key].trim()
          })
          if (typeof fields.defaultOutfit === 'string' && fields.defaultOutfit.trim()) next.defaultOutfitId = ''
          return next
        })
      }

      async function runRoleAssist(action, focus) {
        if (roleAssistBusy) return
        if (!assistInfo.available) {
          toast('DSH 当前没有可用的对话模型，请先在 DSH 中选择模型', 'error')
          return
        }
        if (!creating && selectedRole && selectedRole.status === '已锁定') {
          toast('角色已锁定，解锁后才能使用 AI 修改设定', 'error')
          return
        }
        if (action === 'extract' && !assistInfo.visionAvailable) {
          toast(assistInfo.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型', 'error')
          return
        }
        const hasSeed = ['name', 'appearance', 'face', 'hair', 'eyes', 'body', 'signature', 'persona']
          .some(function (key) { return String(draft[key] || '').trim() !== '' })
        if (action === 'refine' && !hasSeed) {
          toast('先写一句角色描述或填写角色名称，AI 再帮你补全', 'info')
          return
        }
        const payload = { action: action, fields: draft, focus: focus || '' }
        if (creating) {
          const refs = draftRefs.slice()
            .sort(function (a, b) { return Number(!!b.primary) - Number(!!a.primary) })
            .slice(0, 2)
            .map(function (r) { return { dataUrl: r.dataUrl, name: r.name, label: r.label, refRole: r.refRole, primary: !!r.primary } })
          if (action === 'extract' && !refs.length) { toast('先上传一张参考图，AI 才能识别', 'error'); return }
          if (refs.length) payload.refs = refs
        } else if (selectedRole) {
          payload.roleId = selectedRole.id
          if (action === 'extract' && !(selectedRole.refs && selectedRole.refs.length)) {
            toast('这个角色还没有参考图，先上传或生成一张参考图', 'error')
            return
          }
        }
        setRoleAssistBusy(action)
        setRoleAssistNote('')
        try {
          const res = await apiPost('/roles/assist', payload)
          applyRoleAssistFields(res && res.fields)
          const note = (res && res.notes) || (action === 'extract' ? '已根据参考图提取设定，请检查后保存' : '已整理外观与视觉锚点，请检查后保存')
          setRoleAssistNote(note)
          toast(action === 'extract' ? 'AI 已识别参考图并更新草稿，确认后点保存' : 'AI 已整理角色设定并更新草稿，确认后点保存', 'success')
        } catch (e) {
          if (roleMountedRef.current) toast('角色 AI 助手失败：' + String((e && e.message) || e), 'error')
        } finally {
          if (roleMountedRef.current) setRoleAssistBusy('')
        }
      }

      async function loadRolePreview() {
        setPreviewBusy(true)
        try {
          const res = await apiPost('/roles/prompt-preview', { fields: draft })
          if (roleMountedRef.current) setRolePreview(res)
        } catch (e) {
          if (roleMountedRef.current) setRolePreview({ error: String((e && e.message) || e) })
        } finally {
          if (roleMountedRef.current) setPreviewBusy(false)
        }
      }

      useEffect(function () {
        if (!previewOpen) return undefined
        const timer = setTimeout(function () { loadRolePreview() }, 350)
        return function () { clearTimeout(timer) }
      }, [previewOpen, draft.name, draft.appearance, draft.face, draft.hair, draft.eyes, draft.body, draft.signature, draft.defaultOutfit, draft.defaultOutfitId, JSON.stringify(draft.locks)])

      function selectRole(role) {
        if (!role) return
        setCreating(false)
        setSelectedId(role.id)
        setNote('')
        setRolePromptExtra('')
        setRoleAssistNote('')
        setRolePreview(null)
        setDeleteArmed(false)
        if (Array.isArray(role.refs)) {
          setSelectedRole(role)
          setDraft(roleToDraft(role))
        } else if (!(selectedRole && selectedRole.id === role.id)) {
          setSelectedRole(null)
          setDraft(emptyRoleDraft())
        }
      }

      function startCreate() {
        setCreating(true)
        setSelectedId('')
        setSelectedRole(null)
        setDraft(emptyRoleDraft())
        setNote('')
        setRolePromptExtra('')
        setRoleAssistNote('')
        setRolePreview(null)
        setDeleteArmed(false)
        setDraftRefs([])
        setCreateGen('portrait')
        setCreateGenTouched(false)
      }

      function draftCreateKind() {
        if (createGenTouched) return createGen
        return draftRefs.length ? 'threeView' : 'portrait'
      }

      function updateDraftRef(localId, patch) {
        setDraftRefs(function (prev) { return prev.map(function (r) { return r.localId === localId ? Object.assign({}, r, patch) : r }) })
      }

      function setDraftPrimary(localId) {
        setDraftRefs(function (prev) { return prev.map(function (r) { return Object.assign({}, r, { primary: r.localId === localId }) }) })
      }

      function removeDraftRef(localId) {
        setDraftRefs(function (prev) {
          const next = prev.filter(function (r) { return r.localId !== localId })
          if (next.length && !next.some(function (r) { return r.primary })) next[0].primary = true
          return next
        })
      }

      async function addDraftRefFiles(fileList) {
        const files = Array.from(fileList || [])
        if (!files.length || createRefBusy) return
        const room = 6 - draftRefs.length
        if (room <= 0) { toast('参考图最多上传 6 张', 'error'); return }
        if (files.length > room) toast('最多上传 6 张参考图，已忽略多余文件', 'error')
        setCreateRefBusy(true)
        try {
          const added = []
          for (const file of files.slice(0, room)) {
            if (!/^image\//.test(file.type)) { toast('只支持图片文件：' + file.name, 'error'); continue }
            if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB：' + file.name, 'error'); continue }
            try {
              const dataUrl = await prepareReferenceDataUrl(file)
              added.push({
                localId: 'draft-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
                name: file.name || '参考图',
                dataUrl: dataUrl,
                label: '',
                refRole: '参考图',
                primary: false,
              })
            } catch (e) { toast('读取图片失败：' + file.name, 'error') }
          }
          if (!added.length) return
          setDraftRefs(function (prev) {
            const next = prev.concat(added.map(function (r, i) {
              return Object.assign({}, r, { label: r.label || ('参考图 ' + (prev.length + i + 1)) })
            }))
            if (!next.some(function (r) { return r.primary })) next[0].primary = true
            return next
          })
        } finally { setCreateRefBusy(false) }
      }

      async function removeSelectedRole() {
        if (!selectedRole || saving) return
        if (!deleteArmed) { setDeleteArmed(true); return }
        setSaving(true)
        try {
          const name = selectedRole.name
          const id = selectedRole.id
          await apiDelete('/roles/' + encodeURIComponent(id))
          setDeleteArmed(false)
          setCreating(false)
          setSelectedId('')
          setSelectedRole(null)
          setDraft(emptyRoleDraft())
          setNote('')
          applyRoleToList(null, id)
          setRoleTotal(function (n) { return Math.max(0, n - 1) })
          toast('已删除角色「' + name + '」（移入 workbench/.trash）', 'success')
        } catch (e) {
          toast('删除失败：' + String((e && e.message) || e), 'error')
        } finally { setSaving(false) }
      }

      function clearActiveRoleJob() {
        writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), null)
        taskStore.set('role', null)
      }

      async function pollRoleJob(jobId, kind, roleId) {
        const token = ++rolePollTokenRef.current
        const initial = { id: jobId, kind: kind, stage: '准备中…' }
        setRoleJob(initial)
        taskStore.set('role', { id: jobId, kind: kind, roleId: roleId || '', status: 'running', stage: initial.stage })
        let failures = 0
        for (;;) {
          if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null
          let job
          try {
            job = await apiGet('/job?id=' + encodeURIComponent(jobId))
            failures = 0
          } catch (e) {
            if (isAbortError(e)) return null
            if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null
            failures++
            if (e && e.status === 404) {
              const err = new Error('任务不存在（可能已过期）')
              err.status = 404
              err.expired = true
              throw err
            }
            if (failures >= 5) throw e
            await sleepMs(Math.min(5000, 700 * Math.pow(2, failures - 1)))
            continue
          }
          if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null
          if (job.status !== 'running') return job
          const next = { id: jobId, kind: kind, stage: job.stage || '生成中…' }
          setRoleJob(next)
          taskStore.set('role', { id: jobId, kind: kind, roleId: roleId || '', status: 'running', stage: next.stage })
          await sleepMs(700)
        }
      }

      function throwRoleJobError(job, fallback) {
        const cancelled = job && job.status === 'cancelled'
        const err = new Error(cancelled ? '已取消生成' : ((job && job.error) || fallback || '生成失败'))
        if (cancelled) err.cancelled = true
        throw err
      }

      function roleJobSuccessMessage(kind) {
        if (kind === 'consistency') return '一致性测试图已生成，请检查并评分'
        return roleKindLabel(kind) + '已生成并加入参考图'
      }

      async function resumeRoleJob(saved) {
        if (!saved || !saved.jobId) return
        const roleId = saved.roleId || ''
        const kind = saved.kind || 'portrait'
        if (roleId) setSelectedId(roleId)
        setActionBusy(kind)
        setRoleJob({ id: saved.jobId, kind: kind, stage: '恢复进度…' })
        taskStore.set('role', { id: saved.jobId, kind: kind, roleId: roleId, status: 'running', stage: '恢复进度…' })
        try {
          const job = await pollRoleJob(saved.jobId, kind, roleId)
          if (!job) return
          if (job.status !== 'done') throwRoleJobError(job, '生成')
          let updated = null
          try {
            const detail = await apiGet('/roles/' + encodeURIComponent(roleId))
            updated = detail && detail.role
          } catch (detailErr) { updated = null }
          if (!roleMountedRef.current) return
          await refreshRoleData(updated || null)
          clearActiveRoleJob()
          toast(roleJobSuccessMessage(kind), 'success')
        } catch (e) {
          if (!roleMountedRef.current) return
          clearActiveRoleJob()
          if (e && e.status === 404) toast('之前的生成任务已过期', 'info')
          else {
            const msg = String((e && e.message) || e)
            toast(e && e.cancelled ? msg : ('生成失败：' + msg), e && e.cancelled ? 'info' : 'error')
          }
        } finally {
          if (roleMountedRef.current) {
            setRoleJob(null)
            setActionBusy('')
          }
        }
      }

      async function cancelRoleJob() {
        const id = roleJob && roleJob.id
        if (!id) return
        try {
          await apiPost('/job/cancel', { id: id })
          toast('已请求取消生成', 'info')
        } catch (e) {
          toast('取消失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function runRoleJobFlow(jobId, kind, roleId, successMessage) {
        try {
          const job = await pollRoleJob(jobId, kind, roleId)
          if (!job) return
          if (job.status !== 'done') throwRoleJobError(job, kind === 'consistency' ? '一致性测试生成' : '生成')
          let updated = null
          try {
            const detail = await apiGet('/roles/' + encodeURIComponent(roleId))
            updated = detail && detail.role
          } catch (detailErr) { updated = null }
          if (!roleMountedRef.current) return
          await refreshRoleData(updated || null)
          clearActiveRoleJob()
          toast(successMessage || roleJobSuccessMessage(kind), 'success')
        } catch (e) {
          if (!roleMountedRef.current) return
          clearActiveRoleJob()
          const msg = String((e && e.message) || e)
          toast(e && e.cancelled ? msg : ((kind === 'consistency' ? '一致性测试失败：' : '生成失败：') + msg), e && e.cancelled ? 'info' : 'error')
        } finally {
          if (roleMountedRef.current) {
            setRoleJob(null)
            setActionBusy('')
          }
        }
      }

      async function saveRole(generateKind) {
        if (saving) return
        if (!String(draft.name || '').trim()) { toast('先填写角色名称', 'error'); return }
        setSaving(true)
        const wasCreating = creating
        const extra = rolePromptExtra
        try {
          const body = Object.assign({}, draft, { note: note.trim() || undefined })
          if (wasCreating && draftRefs.length) {
            body.refs = draftRefs.map(function (r) {
              return {
                dataUrl: r.dataUrl,
                name: r.name,
                label: String(r.label || '').trim() || r.name,
                refRole: r.refRole,
                primary: !!r.primary,
              }
            })
          }
          const res = wasCreating
            ? await apiPost('/roles', body)
            : await apiPut('/roles/' + encodeURIComponent(selectedId), body)
          const role = res.role
          applyRoleToList(role, null, wasCreating)
          if (wasCreating) setRoleTotal(function (n) { return n + 1 })
          if (search || filter !== 'all') await loadRoleList({ keepCount: true })
          setCreating(false)
          setSelectedRole(role)
          setSelectedId(role.id)
          setDraft(roleToDraft(role))
          setDraftRefs([])
          setNote('')
          setRolePromptExtra('')
          const latest = role.versions && role.versions.length ? role.versions[role.versions.length - 1].version : ''
          const kindLabel = generateKind ? roleKindLabel(generateKind) : ''
          if (wasCreating && generateKind) {
            toast('角色已创建，请确认提示词后生成' + kindLabel, 'success')
            requestRoleGeneration(generateKind, role.id, extra, {
              fromCreate: true,
              successMessage: kindLabel + '已生成并加入参考图',
              onCancel: function () { toast('已取消生成' + kindLabel + '；角色已保存，可稍后在详情页生成', 'info') },
            })
          } else if (wasCreating && draftRefs.length) toast('已创建角色并添加 ' + draftRefs.length + ' 张参考图，初始版本 ' + latest, 'success')
          else toast(wasCreating ? '已创建角色，初始版本 ' + latest : ('角色已保存' + (latest ? '，新版本 ' + latest : '')), 'success')
        } catch (e) {
          if (roleMountedRef.current) toast('保存失败：' + String((e && e.message) || e), 'error')
        } finally {
          if (roleMountedRef.current) setSaving(false)
        }
      }

      async function toggleFavorite(role, ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation()
        try {
          const res = await apiPost('/roles/' + encodeURIComponent(role.id) + '/favorite', { favorite: !role.favorite })
          const updated = res && res.role ? res.role : Object.assign({}, role, { favorite: !role.favorite })
          if (selectedRole && selectedRole.id === role.id) setSelectedRole(updated)
          applyRoleToList(updated)
          if (filter === 'favorite' && !updated.favorite) await loadRoleList({ keepCount: true })
        } catch (e) { toast('操作失败：' + String((e && e.message) || e), 'error') }
      }

      async function addReferenceFile(file) {
        if (!file || !selectedRole || refBusy) return
        if (!/^image\//.test(file.type)) { toast('只支持图片文件', 'error'); return }
        if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB', 'error'); return }
        setRefBusy(true)
        try {
          const dataUrl = await prepareReferenceDataUrl(file)
          const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/refs', {
            dataUrl: dataUrl,
            name: file.name,
            refRole: ROLE_REF_ROLE_OPTIONS.indexOf(uploadRefRole) >= 0 ? uploadRefRole : '参考图',
            primary: false,
          })
          await refreshRoleData(res.role)
          toast('已添加参考图：' + res.role.refs[res.role.refs.length - 1].label, 'success')
        } catch (e) {
          toast('添加参考图失败：' + String((e && e.message) || e), 'error')
        } finally { setRefBusy(false) }
      }

      async function setPrimary(refId) {
        if (!selectedRole) return
        try {
          const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId) + '/primary', {})
          if (res && res.role) await refreshRoleData(res.role)
          toast('已设为角色基准', 'success')
        } catch (e) { toast('设置失败：' + String((e && e.message) || e), 'error') }
      }

      async function setReferenceType(refId, refRole) {
        if (!selectedRole || selectedRole.status === '已锁定') return
        try {
          const res = await apiPatch('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId), {
            refRole: refRole,
            note: '修改参考图类型：' + (refRole || '参考图'),
          })
          if (res && res.role) await refreshRoleData(res.role)
          toast('已更新参考图类型：' + (refRole || '参考图'), 'success')
        } catch (e) { toast('修改参考图类型失败：' + String((e && e.message) || e), 'error') }
      }

      async function adoptHistoryBaseline(historyId, opts) {
        if (!selectedRole || !historyId || actionBusy) return
        if (selectedRole.status === '已锁定') { toast('角色已锁定，解锁后才能修改基准', 'error'); return }
        const o = opts || {}
        const defaults = baselineDefaultsForPrompt(o.prompt, o.mode)
        setActionBusy('baseline')
        try {
          const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/from-history', {
            historyId: historyId,
            index: 0,
            name: o.label || defaults.label,
            label: o.label || defaults.label,
            refRole: o.refRole || defaults.refRole,
            primary: true,
            source: o.source || 'consistency',
            note: o.note || '采纳为角色基准',
          })
          if (res && res.role) await refreshRoleData(res.role)
          toast('已采纳为新基准，后续生成会优先参考这张图', 'success')
        } catch (e) {
          toast('设为角色基准失败：' + String((e && e.message) || e), 'error')
        } finally { if (roleMountedRef.current) setActionBusy('') }
      }

      function adoptBestConsistencyBaseline(c) {
        const results = c && Array.isArray(c.results) ? c.results.filter(function (r) { return r && r.historyId }) : []
        if (!results.length) { toast('还没有可采纳的一致性测试结果', 'info'); return }
        const sorted = results.slice().sort(function (a, b) {
          const sa = Number.isFinite(Number(a.score)) ? Number(a.score) : -1
          const sb = Number.isFinite(Number(b.score)) ? Number(b.score) : -1
          return sb - sa
        })
        const best = sorted[0]
        adoptHistoryBaseline(best.historyId, {
          prompt: best.prompt,
          source: 'consistency',
          note: '一致性测试通过，采纳最佳结果为基准',
        })
      }

      async function removeReference(refId, label) {
        if (!selectedRole) return
        try {
          const res = await apiDelete('/roles/' + encodeURIComponent(selectedRole.id) + '/refs/' + encodeURIComponent(refId))
          if (res && res.role) await refreshRoleData(res.role)
          toast('已移除参考图：' + (label || refId), 'success')
        } catch (e) { toast('移除失败：' + String((e && e.message) || e), 'error') }
      }

      async function compareVersion(version) {
        if (!selectedRole) return
        try {
          const res = await apiGet('/roles/' + encodeURIComponent(selectedRole.id) + '/versions/' + encodeURIComponent(version))
          setCompare({ version: version, snapshot: res.snapshot || {} })
        } catch (e) {
          toast('读取版本失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function loadTrash() {
        setTrashLoading(true)
        try {
          const res = await apiGet('/roles/trash')
          setTrashItems(Array.isArray(res.items) ? res.items : [])
        } catch (e) {
          toast('读取回收站失败：' + String((e && e.message) || e), 'error')
        } finally { setTrashLoading(false) }
      }

      function openTrash() {
        setTrashOpen(true)
        loadTrash()
      }

      async function restoreFromTrash(item) {
        if (!item || trashBusy) return
        setTrashBusy(item.trashId)
        try {
          const res = await apiPost('/roles/trash/' + encodeURIComponent(item.trashId) + '/restore', {})
          setCreating(false)
          if (res && res.role) {
            await refreshRoleData(res.role)
            setRoleTotal(function (n) { return n + 1 })
            if (onRoleMutation) onRoleMutation({ role: res.role, created: true })
          } else {
            await loadRoleList({ keepCount: true })
          }
          toast('已恢复角色「' + ((res.role && res.role.name) || item.name) + '」', 'success')
          await loadTrash()
        } catch (e) {
          toast('恢复失败：' + String((e && e.message) || e), 'error')
        } finally { setTrashBusy('') }
      }

      async function requestRoleGeneration(kind, targetRoleId, promptExtra, options) {
        const opts = options || {}
        const roleId = targetRoleId || (selectedRole && selectedRole.id)
        if (!roleId || actionBusy) return
        try {
          const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate/preview', {
            kind: kind,
            promptExtra: promptExtra || '',
          })
          if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
          const preview = previewRes.preview || {}
          const label = preview.label || roleKindLabel(kind)
          genConfirm.open({
            title: '确认生成' + label,
            subtitle: opts.fromCreate
              ? '角色「' + (preview.roleName || '') + '」已创建 · 确认后才会调用模型生成' + label
              : '角色「' + (preview.roleName || '') + '」 · 确认后才会调用模型并加入参考图',
            preview: preview,
            confirmToken: previewRes.confirmToken,
            confirmLabel: '确认生成' + label,
            note: '确认后会调用 ' + providerLabel + ' 生成 1 张图片并可能产生费用。',
            onCancel: opts.onCancel,
            onConfirm: async function (token) {
              const started = await apiPost('/roles/' + encodeURIComponent(roleId) + '/generate', {
                kind: kind, promptExtra: promptExtra || '', confirmToken: token, sessionId: resolveActiveSessionId(),
              })
              if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
              writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind: kind, roleId: roleId, savedAt: Date.now() })
              setActionBusy(kind)
              runRoleJobFlow(started.jobId, kind, roleId, opts.successMessage || roleJobSuccessMessage(kind))
              return started
            },
          })
        } catch (e) {
          toast('准备生成失败：' + String((e && e.message) || e), 'error')
        }
      }

      function generatePortrait() { return requestRoleGeneration('portrait', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '头像已生成并加入参考图' }) }
      function generateFullBody() { return requestRoleGeneration('fullBody', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '全身图已生成并加入参考图' }) }
      function generateThreeView() { return requestRoleGeneration('threeView', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '转面板已生成并加入参考图' }) }
      function generateExpression() { return requestRoleGeneration('expression', selectedRole && selectedRole.id, rolePromptExtra, { successMessage: '表情已生成并加入参考图' }) }

      function parseConsistencyScenes() {
        return String(consistencyScenes || '').split(/\r?\n/).map(function (x) { return x.trim() }).filter(Boolean).slice(0, 3)
      }

      function consistencyAdviceFor(problems) {
        const set = new Set(Array.isArray(problems) ? problems : [])
        const out = []
        if (set.has('脸型漂移') || set.has('五官变化')) out.push('补充「脸型 / 五官」锚点并勾选锁定，优先用头像作为主参考图')
        if (set.has('发型变化')) out.push('补充「发型 / 发色」锚点（长度、刘海、发色、发饰）并勾选锁定')
        if (set.has('服装变化')) out.push('补充默认服饰或关联服饰素材，并保留全身图作为服装参考；换装模式会忽略默认服饰')
        if (set.has('体型变化')) out.push('补充「体型」锚点并勾选锁定，保留全身参考图')
        if (set.has('配饰变化')) out.push('将关键配饰写入「标志特征」并勾选锁定，避免模型自行增删')
        if (set.has('场景串扰')) out.push('减少转面板 / 表情图互相参考，只使用头像 / 全身图 / 上传图')
        if (set.has('其他')) out.push('修改该场景描述后点击「重跑本场景」验证')
        return out
      }

      function consistencyDraftOf(result, index) {
        const key = (result && result.historyId) || ('idx-' + index)
        const draft = consistencyDrafts[key] || {}
        return {
          key: key,
          score: draft.score !== undefined ? draft.score : (result && result.score !== null && result.score !== undefined ? String(result.score) : ''),
          problems: draft.problems !== undefined ? draft.problems : (result && Array.isArray(result.problems) ? result.problems : []),
          note: draft.note !== undefined ? draft.note : ((result && result.note) || ''),
        }
      }

      function updateConsistencyDraft(key, patch) {
        setConsistencyDrafts(function (prev) {
          return Object.assign({}, prev, { [key]: Object.assign({}, prev[key] || {}, patch) })
        })
      }

      async function saveConsistencyResult(index, key, patch) {
        if (!selectedRole) return
        const roleId = selectedRole.id
        try {
          const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency/result', Object.assign({ index: index }, patch))
          if (res && res.role) await refreshRoleData(res.role)
          setConsistencyDrafts(function (prev) {
            if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
            const next = Object.assign({}, prev)
            delete next[key]
            return next
          })
        } catch (e) {
          toast('保存测试评分失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function requestConsistencyRun(scenes, merge) {
        if (!selectedRole || actionBusy) return
        if (selectedRole.refs.length === 0) { toast('先添加至少一张参考图', 'error'); return }
        const roleId = selectedRole.id
        const body = { merge: !!merge }
        if (Array.isArray(scenes) && scenes.length) body.prompts = scenes
        try {
          const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency/preview', body)
          if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
          const preview = previewRes.preview || {}
          const testCount = preview.count || 2
          const versionLabel = preview.roleVersion ? ' · 版本 ' + preview.roleVersion : ''
          genConfirm.open({
            title: merge ? '确认重新生成测试场景' : '确认一致性测试',
            subtitle: '角色「' + (preview.roleName || selectedRole.name || '') + '」' + versionLabel + ' · 将' + (merge ? '重新生成 ' : '生成 ') + testCount + ' 张测试图',
            preview: preview,
            confirmToken: previewRes.confirmToken,
            confirmLabel: merge ? '确认重新生成' : ('确认生成 ' + testCount + ' 张'),
            note: '确认后会调用 ' + providerLabel + ' 生成测试图并可能产生费用。',
            onConfirm: async function (token) {
              const started = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency', { confirmToken: token, sessionId: resolveActiveSessionId() })
              if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
              writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind: 'consistency', roleId: roleId, savedAt: Date.now() })
              setActionBusy('consistency')
              runRoleJobFlow(started.jobId, 'consistency', roleId, merge ? '测试场景已重新生成，请检查并评分' : '一致性测试图已生成，请检查并评分')
              return started
            },
          })
        } catch (e) {
          toast('准备一致性测试失败：' + String((e && e.message) || e), 'error')
        }
      }

      function runConsistency() { return requestConsistencyRun(parseConsistencyScenes(), false) }

      function rerunConsistencyScene(scene) {
        const prompts = [String(scene || '').trim()].filter(Boolean)
        if (!prompts.length) return
        return requestConsistencyRun(prompts, true)
      }

      function rerunFailedOrLow() {
        const c = selectedRole && selectedRole.consistency
        const prompts = []
        for (const r of (c && Array.isArray(c.results) ? c.results : [])) {
          const score = r && r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score)) ? Number(r.score) : null
          if (!r || !r.prompt) continue
          if (r.status !== 'done' || !r.historyId || (score !== null && score < 60)) {
            if (!prompts.includes(r.prompt)) prompts.push(r.prompt)
          }
        }
        if (!prompts.length) { toast('没有失败或低于 60 分的场景', 'info'); return }
        return requestConsistencyRun(prompts.slice(0, 3), true)
      }

      async function saveConsistency(status) {
        if (!selectedRole || actionBusy) return
        const scoreNum = Math.max(0, Math.min(100, Number(consistencyScore) || 0))
        setActionBusy('score')
        try {
          const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/consistency/score', {
            status: status,
            score: scoreNum,
            note: String(consistencyNote || '').trim(),
          })
          await refreshRoleData(res.role)
          toast(status === 'passed' ? '已标记一致性通过' : '已标记一致性未通过', 'success')
        } catch (e) {
          toast('保存评分失败：' + String((e && e.message) || e), 'error')
        } finally { setActionBusy('') }
      }

      async function rollback(version) {
        if (!selectedRole) return
        try {
          const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/rollback', { version: version })
          await refreshRoleData(res.role)
          setNote('')
          toast('已回滚到 ' + version + '（会生成一个新版本快照）', 'success')
        } catch (e) { toast('回滚失败：' + String((e && e.message) || e), 'error') }
      }

      const primaryRef = rolePrimaryRefOf(selectedRole)
      const baselineInfo = selectedRole && selectedRole.baseline && primaryRef && selectedRole.baseline.refId === primaryRef.id
        ? selectedRole.baseline
        : null
      const baselineSourceText = baselineInfo ? roleBaselineSourceLabel(baselineInfo.source) : ''
      const latestVersion = selectedRole && selectedRole.versions && selectedRole.versions.length
        ? selectedRole.versions[selectedRole.versions.length - 1].version
        : ''

      const roleAssetPrompts = ['portrait', 'fullBody', 'expression', 'threeView']
        .map(function (kind) { return rolePrompts && rolePrompts.assets ? rolePrompts.assets[kind] : null })
        .filter(Boolean)
      const consistencyPrompts = rolePrompts && Array.isArray(rolePrompts.consistency) ? rolePrompts.consistency : []

      function promptExtraField() {
        return h('label', { key: 'prompt-extra', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '补充要求（可选）'),
          h('textarea', {
            key: 'ta', className: 'iwb-textarea iwb-role-extra-textarea', rows: 2,
            value: rolePromptExtra,
            placeholder: '例如：背景偏暖白，外套改短款，不要改变发型',
            onChange: function (e) { setRolePromptExtra(e.target.value) },
          }),
          h('span', { key: 'h', className: 'iwb-foot-hint' }, '会追加到本次角色生成提示词末尾；留空则只用默认提示词。'),
        ])
      }

      function roleAssistBar(opts) {
        const options = opts || {}
        const info = assistInfo
        const busy = !!roleAssistBusy
        const locked = !creating && selectedRole && selectedRole.status === '已锁定'
        const hasRefs = !!options.hasRefs
        const extractTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
          : !info.available ? 'DSH 当前没有可用的对话模型'
          : !info.visionAvailable ? (info.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型')
          : !hasRefs ? (creating ? '先上传一张参考图，AI 才能识别' : '这个角色还没有参考图，先上传或生成一张参考图')
          : '用 ' + (info.model || 'DSH 对话模型') + ' 从参考图提取外观描述与视觉锚点'
        const refineTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
          : !info.available ? 'DSH 当前没有可用的对话模型'
          : '用 ' + (info.model || 'DSH 对话模型') + ' 整理外观描述、补全视觉锚点'
        const hint = roleAssistNote || (info.available
          ? (info.visionAvailable ? 'AI 会结合当前资料补全，识别参考图需要模型支持图片输入。' : (info.visionReason || '当前模型不支持图片识别，可使用 AI 帮写 / 润色。'))
          : 'DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型。')
        return h('div', { key: 'role-assist', className: 'iwb-role-assist' }, [
          h('div', { key: 'acts', className: 'iwb-role-assist-actions' }, [
            h('button', {
              key: 'extract', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
              disabled: busy || locked || !info.available || !info.visionAvailable || !hasRefs,
              title: extractTitle,
              onClick: function () { runRoleAssist('extract') },
            }, roleAssistBusy === 'extract' ? '识别参考图中…' : 'AI 识别参考图'),
            h('button', {
              key: 'refine', type: 'button', className: 'iwb-btn tiny',
              disabled: busy || locked || !info.available,
              title: refineTitle,
              onClick: function () { runRoleAssist('refine') },
            }, roleAssistBusy === 'refine' ? '整理中…' : 'AI 帮写 / 润色'),
          ]),
          h('div', { key: 'hint', className: cx('iwb-role-assist-hint', roleAssistNote && 'ok') }, hint),
        ])
      }

      function roleDetailsNode() {
        const locks = normalizeLocksClient(draft.locks)
        return h('div', { key: 'role-details', className: 'iwb-role-details-body' }, [
          h(Field, { key: 'locks', label: '必须保持的特征', hint: '勾选后会作为必须保持的视觉锚点；取消可让该特征随场景变化' },
            h('div', { key: 'chips', className: 'iwb-role-lock-grid' }, ROLE_LOCK_FIELDS.map(function (f) {
              const on = locks.indexOf(f[0]) >= 0
              return h('button', {
                key: f[0], type: 'button',
                className: cx('iwb-role-lock-chip', on && 'on'),
                'aria-pressed': on,
                onClick: function () { toggleRoleLock(f[0]) },
              }, [
                on ? h(Icon, { key: 'i', name: 'check', size: 11 }) : null,
                h('span', { key: 't' }, f[1]),
              ])
            }))),
          h('div', { key: 'anchors', className: 'iwb-role-anchor-grid' }, ROLE_LOCK_FIELDS.filter(function (f) { return f[0] !== 'outfit' }).map(function (f) {
            const key = f[0]
            return h(Field, { key: key, label: f[1] },
              h('input', {
                type: 'text', className: 'iwb-input', value: draft[key] || '',
                placeholder: f[2],
                onChange: function (e) { updateDraft(key, e.target.value) },
              }))
          })),
          h(Field, { key: 'outfitLink', label: '默认服饰（可选）', hint: '关联本地素材库服饰；换装 / 局部修改模式会忽略默认服饰，不会和目标服装冲突' }, [
            h('select', {
              key: 'sel', className: 'iwb-input', value: draft.defaultOutfitId || '',
              onChange: function (e) {
                const id = e.target.value
                const linked = outfitEntries.find(function (x) { return x.id === id })
                updateDraft('defaultOutfitId', id)
                if (linked) updateDraft('defaultOutfit', linked.name)
              },
            }, [
              h('option', { key: '', value: '' }, '不关联素材库服饰'),
            ].concat(outfitEntries.map(function (o) { return h('option', { key: o.id, value: o.id }, o.name) })).concat(
              draft.defaultOutfitId && !outfitEntries.some(function (o) { return o.id === draft.defaultOutfitId })
                ? [h('option', { key: 'missing', value: draft.defaultOutfitId }, '已失效素材：' + draft.defaultOutfitId)]
                : []
            )),
            h('input', {
              key: 'txt', type: 'text', className: 'iwb-input', style: { marginTop: '6px' },
              value: draft.defaultOutfit, placeholder: '或填写默认服饰文本，例如：白色衬衫配深色背带裙',
              onChange: function (e) { updateDraft('defaultOutfit', e.target.value) },
            }),
          ]),
          h(Field, { key: 'persona', label: '人设（仅对话 / 灵感问答）', hint: '不会发给生图模型，用于对话创作、语气和故事背景' },
            h('textarea', {
              className: 'iwb-textarea', rows: 3, value: draft.persona || '',
              placeholder: '例如：外冷内热的赏金猎人，说话简短，习惯用行动表达关心',
              onChange: function (e) { updateDraft('persona', e.target.value) },
            })),
        ])
      }

      function roleManageNode() {
        const hasLegacy = ['fixed', 'negative', 'hairVariants', 'situational']
          .some(function (k) { return String(draft[k] || '').trim() !== '' })
        const nodes = [
          h('div', { key: 'row1', className: 'iwb-config-grid' }, [
            h(Field, { key: 'status', label: '状态', hint: '锁定后禁止编辑和生成；需要先改回可用或草稿再保存' },
              h('select', { className: 'iwb-input', value: draft.status, onChange: function (e) { updateDraft('status', e.target.value) } },
                ROLE_STATUSES.map(function (s) { return h('option', { key: s, value: s }, s) }))),
            h(Field, { key: 'tags', label: '标签' },
              h('input', { type: 'text', className: 'iwb-input', value: draft.tags, placeholder: '蓝发, 少女', onChange: function (e) { updateDraft('tags', e.target.value) } })),
          ]),
          h(Field, { key: 'aliases', label: '别名' },
            h('input', { type: 'text', className: 'iwb-input', value: draft.aliases, placeholder: '用逗号分隔', onChange: function (e) { updateDraft('aliases', e.target.value) } })),
          h(Field, { key: 'note', label: '版本说明（可选）', hint: '会记录在版本快照里' },
            h('input', { type: 'text', className: 'iwb-input', value: note, placeholder: '例如：补充脸部锚点与默认服饰', onChange: function (e) { setNote(e.target.value) } })),
        ]
        if (hasLegacy) {
          nodes.push(h('div', { key: 'legacy', className: 'iwb-role-legacy' }, [
            h('span', { key: 't' }, '检测到旧版固定特征 / 负面约束 / 发型变体 / 情境穿搭字段。它们仍保留兼容，但新界面不再编辑；可清除旧字段。'),
            h('button', {
              key: 'clear', type: 'button', className: 'iwb-btn tiny',
              onClick: function () { setDraft(function (prev) { return Object.assign({}, prev, { fixed: '', negative: '', hairVariants: '', situational: '' }) }) },
            }, '清除旧版字段'),
          ]))
        }
        return h('div', { key: 'role-manage', className: 'iwb-role-details-body' }, nodes)
      }

      function rolePreviewNode() {
        const preview = rolePreview
        return h('details', {
          key: 'role-preview', className: 'iwb-role-advanced',
          onToggle: function (e) { setPreviewOpen(!!e.currentTarget.open) },
        }, [
          h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '实际角色提示词预览'),
          h('div', { key: 'body', className: 'iwb-role-advanced-body iwb-role-preview-body' }, [
            previewBusy
              ? h('div', { key: 'loading', className: 'iwb-foot-hint' }, '生成预览中…')
              : preview && preview.error
                ? h('div', { key: 'err', className: 'iwb-live-err' }, '预览失败：' + preview.error)
                : preview
                  ? h(React.Fragment, { key: 'preview' }, [
                    h('div', { key: 'meta', className: 'iwb-role-preview-meta' }, [
                      h('span', { key: 't' }, '角色固定设定'),
                      h('span', { key: 'n', className: cx('iwb-pill', preview.clipped && 'lock') }, preview.identityLength + ' / ' + preview.maxChars + ' 字'),
                    ]),
                    h('pre', { key: 'p', className: 'iwb-role-preview-text' }, preview.identity || '（暂无角色设定内容）'),
                    preview.description ? h('div', { key: 'd', className: 'iwb-foot-hint' }, '角色出演参考说明：' + preview.description) : null,
                    preview.warnings && preview.warnings.length ? h('div', { key: 'w', className: 'iwb-role-preview-warn' }, preview.warnings.map(function (w, i) {
                      return h('div', { key: i }, '· ' + w)
                    })) : null,
                  ])
                  : h('div', { key: 'idle', className: 'iwb-foot-hint' }, '展开后根据当前表单自动生成。'),
          ]),
        ])
      }

      const consistencyNode = !creating && selectedRole ? (function () {
        const c = selectedRole.consistency || { status: 'pending', score: 0, note: '', version: '', results: [] }
        const statusLabel = c.status === 'passed' ? '通过' : c.status === 'failed' ? '未通过' : (c.results && c.results.length ? '待评分' : '未测试')
        const scenes = parseConsistencyScenes()
        const sceneCount = scenes.length || consistencyPrompts.length || 2
        const resultWithImage = c.results && c.results.length ? c.results.filter(function (r) { return r && r.historyId }) : []
        const adoptedConsistency = !!(selectedRole.baseline && selectedRole.baseline.source === 'consistency' && resultWithImage.some(function (r) { return r.historyId === selectedRole.baseline.historyId }))
        const baselineSuggestion = c.status === 'passed' && resultWithImage.length && !adoptedConsistency
          ? h('div', { key: 'baseline-suggest', className: 'iwb-baseline-suggest' }, [
            h('span', { key: 't' }, '一致性测试已通过，建议把通过测试的角色图采纳为新的角色基准'),
            h('button', {
              key: 'b', type: 'button', className: 'iwb-btn tiny primary',
              disabled: !!actionBusy || selectedRole.status === '已锁定',
              onClick: function () { adoptBestConsistencyBaseline(c) },
            }, '采纳最佳结果为基准'),
          ]) : null
        return h('div', { key: 'tools', className: 'iwb-role-section' }, [
          h('div', { key: 'h', className: 'iwb-section-head' }, [
            h('span', { key: 't', className: 'iwb-section-title' }, '一致性测试'),
            c.version ? h('span', { key: 'v', className: 'iwb-section-sub' }, '测试版本 ' + c.version) : null,
          ]),
          h('div', { key: 'line', className: 'iwb-row', style: { flexWrap: 'wrap' } }, [
            h('button', {
              key: 'ct', type: 'button', className: 'iwb-btn small',
              disabled: !!actionBusy || selectedRole.status === '已锁定' || selectedRole.refs.length === 0,
              title: '按下方场景生成测试图，用于人工检查角色一致性（会调用 ' + providerLabel + ' 计费）',
              onClick: runConsistency,
            }, actionBusy === 'consistency' ? '一致性测试生成中…' : ('生成 ' + sceneCount + ' 张测试图')),
            c.results && c.results.length ? h('button', {
              key: 'rerun-low', type: 'button', className: 'iwb-btn small',
              disabled: !!actionBusy || selectedRole.status === '已锁定',
              title: '重新生成失败或得分低于 60 的测试场景',
              onClick: rerunFailedOrLow,
            }, '重跑失败/低分') : null,
            actionBusy === 'consistency' && roleJob && roleJob.id
              ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: cancelRoleJob }, '取消')
              : null,
            roleJob && roleJob.kind === 'consistency'
              ? h('span', { key: 'stage', className: 'iwb-foot-hint' }, roleJob.stage || '生成中…')
              : null,
            h('span', { key: 's', className: cx('iwb-pill', c.status === 'passed' && 'ok', c.status === 'failed' && 'lock') }, statusLabel),
            c.score ? h('span', { key: 'sc', className: 'iwb-foot-hint' }, '平均分 ' + c.score) : null,
            h('span', { key: 'n', className: 'iwb-foot-hint' }, c.note || '尚未运行一致性测试'),
          ]),
          baselineSuggestion,
          h('details', { key: 'consistency-scenes', className: 'iwb-role-prompt-view' }, [
            h('summary', { key: 's' }, '自定义测试场景（每行一个，最多 3 个）'),
            h('div', { key: 'b', className: 'iwb-role-prompt-list' }, [
              h('textarea', {
                key: 'ta', className: 'iwb-textarea', rows: 3, value: consistencyScenes,
                placeholder: '每行一个测试场景；留空使用默认场景',
                onChange: function (e) { setConsistencyScenes(e.target.value) },
              }),
              h('div', { key: 'note', className: 'iwb-foot-hint' }, '会为每个场景生成一张测试图，并自动附加角色固定设定与一致性约束；留空使用默认场景。'),
            ]),
          ]),
          c.results && c.results.length ? h('div', { key: 'res', className: 'iwb-consistency-grid' }, c.results.map(function (r, i) {
            const d = consistencyDraftOf(r, i)
            const p = r.historyId ? historyImagePath(r.historyId, 0) : ''
            const advice = consistencyAdviceFor(d.problems)
            return h('div', { key: d.key, className: cx('iwb-consistency-card', !p && 'fail') }, [
              p
                ? h(Img, { key: 'im', path: p, alt: r.prompt || '', onClick: function () { onOpenImage(p, r.prompt || '') } })
                : h('div', { key: 'fail', className: 'iwb-live-err' }, r.error || '生成失败'),
              h('div', { key: 'body', className: 'iwb-consistency-body' }, [
                h('div', { key: 'p', className: 'iwb-consistency-prompt', title: r.prompt || '' }, r.prompt || '（未记录场景）'),
                h('div', { key: 'score', className: 'iwb-consistency-score' }, [
                  h('input', {
                    key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input small', placeholder: '得分 0-100',
                    value: d.score,
                    onChange: function (e) { updateConsistencyDraft(d.key, { score: e.target.value }) },
                    onBlur: function (e) {
                      const raw = String(e.target.value || '').trim()
                      const val = raw === '' ? null : Number(raw)
                      if (val !== null && (!Number.isFinite(val) || val < 0 || val > 100)) { toast('分数需为 0-100', 'error'); return }
                      saveConsistencyResult(i, d.key, { score: val })
                    },
                  }),
                  h('span', { key: 'h', className: 'iwb-foot-hint' }, '问题标签'),
                ]),
                h('div', { key: 'tags', className: 'iwb-consistency-tags' }, CONSISTENCY_PROBLEM_TAGS.map(function (tag) {
                  const active = d.problems.indexOf(tag) >= 0
                  return h('button', {
                    key: tag, type: 'button', className: cx('iwb-consistency-tag', active && 'active'),
                    'aria-pressed': active,
                    onClick: function () {
                      const next = active ? d.problems.filter(function (x) { return x !== tag }) : d.problems.concat([tag])
                      updateConsistencyDraft(d.key, { problems: next })
                      saveConsistencyResult(i, d.key, { problems: next })
                    },
                  }, tag)
                })),
                h('input', {
                  key: 'note', type: 'text', className: 'iwb-input small', placeholder: '本场景备注（可选）',
                  value: d.note,
                  onChange: function (e) { updateConsistencyDraft(d.key, { note: e.target.value }) },
                  onBlur: function (e) { saveConsistencyResult(i, d.key, { note: String(e.target.value || '') }) },
                }),
                (advice.length || assistInfo.available) ? h('div', { key: 'adv', className: 'iwb-consistency-advice' }, [
                  advice.map(function (x, j) {
                    return h('div', { key: 'a' + j }, '· ' + x)
                  }),
                  assistInfo.available ? h('div', { key: 'ai', className: 'iwb-consistency-ai' }, [
                    h('button', {
                      key: 'b', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
                      disabled: !!roleAssistBusy || selectedRole.status === '已锁定' || !assistInfo.available,
                      title: assistInfo.visionAvailable && selectedRole.refs.length
                        ? '用当前 DSH 模型结合参考图和一致性问题修复角色设定'
                        : '用当前 DSH 模型根据一致性问题整理角色设定',
                      onClick: function () {
                        const focus = '一致性测试问题：' + (d.problems.length ? d.problems.join('、') : '整体一致性')
                          + (d.note ? '；备注：' + d.note : '')
                          + '。请强化对应视觉锚点，给出一版更稳定的外观描述。'
                        const action = assistInfo.visionAvailable && selectedRole.refs.length ? 'extract' : 'refine'
                        runRoleAssist(action, focus)
                      },
                    }, roleAssistBusy === 'extract' || roleAssistBusy === 'refine'
                      ? 'AI 修复中…'
                      : (assistInfo.visionAvailable && selectedRole.refs.length ? 'AI 结合参考图修复设定' : 'AI 修复设定')),
                    roleAssistNote ? h('span', { key: 'n', className: 'iwb-foot-hint' }, roleAssistNote) : null,
                  ]) : null,
                ]) : null,
                h('div', { key: 'acts', className: 'iwb-consistency-actions' }, [
                  h('button', {
                    key: 'rerun', type: 'button', className: 'iwb-btn tiny',
                    disabled: !!actionBusy || selectedRole.status === '已锁定',
                    onClick: function () { rerunConsistencyScene(r.prompt) },
                  }, '重跑本场景'),
                  p ? h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', onClick: function () { onOpenImage(p, r.prompt || '') } }, '大图') : null,
                  p ? h('button', {
                    key: 'baseline', type: 'button', className: 'iwb-btn tiny',
                    disabled: !!actionBusy || selectedRole.status === '已锁定',
                    title: '把这张测试图采纳为角色新基准，后续生成优先参考它',
                    onClick: function () {
                      adoptHistoryBaseline(r.historyId, {
                        prompt: r.prompt,
                        source: 'consistency',
                        note: '从一致性测试结果采纳为基准',
                      })
                    },
                  }, '设为基准') : null,
                ]),
                r.error ? h('div', { key: 'e', className: 'iwb-live-err' }, r.error) : null,
              ]),
            ])
          })) : null,
          c.results && c.results.length ? h('div', { key: 'score', className: 'iwb-consistency-score' }, [
            h('input', { key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input small', placeholder: '总体分数 0-100', value: consistencyScore, onChange: function (e) { setConsistencyScore(e.target.value) } }),
            h('input', { key: 'n', type: 'text', className: 'iwb-input small', placeholder: '评分说明（可选）', value: consistencyNote, onChange: function (e) { setConsistencyNote(e.target.value) } }),
            h('button', { key: 'p', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy, onClick: function () { saveConsistency('passed') } }, '标记通过'),
            h('button', { key: 'f', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy, onClick: function () { saveConsistency('failed') } }, '未通过'),
          ]) : null,
        ])
      })() : null

      const versionsNode = !creating && selectedRole ? h('div', { key: 'versions', className: 'iwb-role-section' }, [
        h('div', { key: 'h', className: 'iwb-section-head' }, [
          h('span', { key: 't', className: 'iwb-section-title' }, '版本记录'),
          h('span', { key: 'c', className: 'iwb-section-sub' }, selectedRole.versions.length + ' 个版本'),
        ]),
        h('div', { key: 'list', className: 'iwb-version-list' }, selectedRole.versions.slice().reverse().map(function (v) {
          return h('div', { key: v.version, className: 'iwb-version-row' }, [
            h('div', { key: 'm', className: 'iwb-version-meta' }, [
              h('span', { key: 'v', className: 'iwb-version-tag' }, v.version),
              h('span', { key: 'n', className: 'iwb-version-note' }, v.note || '保存修改'),
              h('span', { key: 't', className: 'iwb-version-time' }, formatTime(v.time)),
            ]),
            v.version !== latestVersion
              ? h('div', { key: 'acts', className: 'iwb-row' }, [
                h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny', onClick: function () { compareVersion(v.version) } }, '对比'),
                h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny', onClick: function () { rollback(v.version) } }, '回滚'),
              ])
              : h('span', { key: 'cur', className: 'iwb-foot-hint' }, '当前版本'),
          ])
        })),
      ]) : null

      const dangerNode = !creating && selectedRole ? h('div', { key: 'danger', className: 'iwb-role-danger' }, [
        h('button', {
          key: 'del', type: 'button', className: cx('iwb-btn small', deleteArmed ? 'danger confirm' : 'danger'), disabled: saving,
          onClick: removeSelectedRole,
        }, deleteArmed ? '确认删除' : '删除角色'),
        deleteArmed ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: saving, onClick: function () { setDeleteArmed(false) } }, '取消') : null,
        h('span', { key: 'hint', className: 'iwb-foot-hint' }, '删除后会移入回收站，可在左侧「回收站」恢复'),
      ]) : null

      const createKind = draftCreateKind()
      const createKindLabel = roleKindLabel(createKind)

      return h(React.Fragment, null, [
        h('div', { key: 'layout', className: 'iwb-role-layout iwb-role-simple' }, [
        h('aside', { key: 'list', className: 'iwb-side' }, [
          h('div', { key: 'hd', className: 'iwb-side-head' }, [
            h('div', { key: 't' }, [
              h('div', { key: 'a', className: 'iwb-side-title' }, '角色库'),
              h('div', { key: 'b', className: 'iwb-side-sub' }, roleTotal ? '共 ' + roleTotal + ' 个角色' : '独立人物资产'),
            ]),
            h('button', { key: 'n', type: 'button', className: cx('iwb-btn small', roleTotal === 0 ? 'primary' : 'iwb-btn-soft'), onClick: startCreate }, [
              h(Icon, { key: 'i', name: 'plus', size: 13 }), '新建角色',
            ]),
          ]),
          h('div', { key: 'search', className: 'iwb-search-row' }, h(SearchInput, {
            key: 's', value: search, placeholder: '搜索角色',
            onChange: function (e) { setSearch(e.target.value) },
            onClear: function () { setSearch('') },
          })),
          h('div', { key: 'chips', className: 'iwb-chip-row' }, [['all', '全部'], ['favorite', '收藏']].map(function (x) {
            return h('button', {
              key: x[0], type: 'button',
              className: cx('iwb-chip', filter === x[0] && 'active'),
              'aria-pressed': filter === x[0],
              onClick: function () { setFilter(x[0]) },
            }, x[1])
          })),
          h('div', { key: 'roles', className: 'iwb-shelf-list' }, [
            roleListBusy && visibleRoles.length === 0
              ? h('div', { key: 'loading', className: 'iwb-empty' }, '读取角色库…')
              : visibleRoles.length === 0
                ? h('div', { key: 'empty', className: 'iwb-empty' }, [
                  h('div', { key: 'a' }, roleTotal === 0 ? '还没有角色' : '没有匹配的角色'),
                  h('div', { key: 'b', className: 'iwb-empty-sub' }, roleTotal === 0 ? '点击「新建角色」建立第一个角色资产' : '换个关键词或筛选条件'),
                ])
                : h(React.Fragment, { key: 'items' }, visibleRoles.map(function (role) {
                  const pr = rolePrimaryRefOf(role)
                  const sub = [role.status === '已锁定' ? '已锁定' : '', role.tags].filter(Boolean).join(' · ') || role.appearance || '未填写描述'
                  return h('div', {
                    key: role.id,
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': '角色 ' + (role.name || ''),
                    className: cx('iwb-asset-card', 'iwb-role-card', selectedId === role.id && !creating && 'active'),
                    onClick: function () { selectRole(role) },
                    onKeyDown: function (ev) {
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault()
                        selectRole(role)
                      }
                    },
                  }, [
                    h('div', { key: 'av', className: 'iwb-asset-thumb' },
                      pr ? h(Img, { path: roleRefPath(role.id, pr.id), alt: role.name }) : h('div', { className: 'iwb-role-initial' }, String(role.name || '角').slice(0, 1))),
                    h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                      h('div', { key: 'n', className: 'iwb-asset-name' }, role.name),
                      h('div', { key: 't', className: 'iwb-asset-tag' }, sub),
                    ]),
                    h('button', {
                      key: 'fav', type: 'button', className: cx('iwb-role-star', role.favorite && 'on'), title: role.favorite ? '取消收藏' : '收藏',
                      onClick: function (ev) { toggleFavorite(role, ev) },
                    }, role.favorite ? '★' : '☆'),
                  ])
                })),
            visibleRoles.length > 0 && visibleRoles.length < roleTotal
              ? h('button', {
                key: 'more', type: 'button', className: 'iwb-btn small',
                style: { margin: '6px 0', flexShrink: 0 }, disabled: roleMoreBusy,
                onClick: function () { loadRoleList({ append: true }) },
              }, roleMoreBusy ? '加载中…' : ('加载更多（' + visibleRoles.length + ' / ' + roleTotal + '）'))
              : null,
          ]),
          h('div', { key: 'foot', className: 'iwb-role-side-foot' }, [
            h('button', { key: 'trash', type: 'button', className: 'iwb-link', onClick: openTrash }, '回收站'),
          ]),
        ]),
        h('main', { key: 'main', className: 'iwb-role-main' }, [
          !creating && !selectedRole
            ? (selectedId || detailBusy
              ? h('div', { key: 'loading', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
                h('span', { key: 's', className: 'iwb-spinner' }),
                h('span', { key: 't' }, '读取角色详情…'),
              ])
              : h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
                h(Icon, { key: 'i', name: 'user', size: 30 }),
                h('div', { key: 'a' }, '还没有角色'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击「新建角色」，填名称和外观描述即可；也可以上传参考图后生成头像、全身图、转面板和表情。'),
              ]))
            : h('div', { key: 'panel', className: cx('iwb-role-panel', creating && 'iwb-role-creating') }, [
              h('div', { key: 'hd', className: cx('iwb-role-panel-head', creating && 'iwb-role-create-head') }, [
                h('div', { key: 't' }, [
                  h('div', { key: 'a', className: 'iwb-role-panel-title' }, creating ? '新建角色' : '角色详情'),
                  h('div', { key: 'b', className: 'iwb-role-panel-sub' }, creating
                    ? '填写名称和外观描述即可；参考图可选'
                    : (selectedRole ? '参考图 ' + selectedRole.refs.length + ' 张 · 版本 ' + selectedRole.versions.length + ' 个' + (selectedRole.status === '已锁定' ? ' · 已锁定' : '') : '')),
                ]),
                !creating && selectedRole ? h('div', { key: 'acts', className: 'iwb-row' }, [
                  h('button', {
                    key: 'use', type: 'button', className: 'iwb-btn small',
                    disabled: selectedRole.refs.length === 0,
                    title: selectedRole.refs.length === 0 ? '先生成或上传至少一张参考图' : '带入图片创作的「角色出演」模式',
                    onClick: function () { onUseRole && onUseRole(selectedRole) },
                  }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '用于角色出演']),
                ]) : null,
              ]),
              h('div', { key: 'body', className: cx('iwb-role-panel-body', creating && 'iwb-role-create-body') }, creating ? h('div', { key: 'create', className: 'iwb-role-create' }, [
                h('div', { key: 'grid', className: 'iwb-role-create-grid' }, [
                  h('section', { key: 'basics', className: 'iwb-role-create-card' }, [
                    h('div', { key: 'head', className: 'iwb-role-create-card-head' }, [
                      h('div', { key: 't' }, [
                        h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '基础设定'),
                        h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '名称与外观描述会写入后续参考图的生成提示词'),
                      ]),
                    ]),
                    h(Field, { key: 'name', label: '角色名称' },
                      h('input', { type: 'text', className: 'iwb-input', value: draft.name, placeholder: '例如：小鱼', onChange: function (e) { updateDraft('name', e.target.value) } })),
                    h(Field, { key: 'appearance', label: '外观描述', hint: '只写人物本体：发型、五官、体型、气质与标志配饰；服装交给默认服饰或参考图' },
                      h('textarea', {
                        className: 'iwb-textarea iwb-role-create-appearance', rows: 5, value: draft.appearance,
                        placeholder: '例如：银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
                        onChange: function (e) { updateDraft('appearance', e.target.value) },
                      })),
                    roleAssistBar({ hasRefs: draftRefs.length > 0 }),
                  ]),
                  h('div', { key: 'side', className: 'iwb-role-create-side' }, [
                    h('section', { key: 'refs', className: 'iwb-role-create-card' }, [
                      h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
                        h('div', { key: 't' }, [
                          h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '参考图'),
                          h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, draftRefs.length ? '已添加 ' + draftRefs.length + ' / 6 张，生成时会带入以保持角色一致' : '可选；上传后默认生成转面板'),
                        ]),
                        h('button', {
                          key: 'u', type: 'button', className: 'iwb-btn small',
                          disabled: createRefBusy || draftRefs.length >= 6,
                          onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
                        }, createRefBusy ? '读取中…' : [h(Icon, { key: 'i', name: 'upload', size: 12 }), draftRefs.length ? '继续上传' : '上传']),
                        h('input', {
                          key: 'f', ref: draftRefFileRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' },
                          onChange: function (ev) {
                            const files = ev.target.files ? Array.from(ev.target.files) : []
                            ev.target.value = ''
                            addDraftRefFiles(files)
                          },
                        }),
                      ]),
                      draftRefs.length ? h('div', { key: 'grid', className: 'iwb-ref-grid iwb-draft-ref-grid' }, draftRefs.map(function (ref) {
                        return h('div', { key: ref.localId, className: cx('iwb-role-ref', 'iwb-role-draft-ref', ref.primary && 'primary') }, [
                          h('div', { key: 'im', className: 'iwb-role-ref-img iwb-role-draft-ref-img' }, [
                            h('img', { key: 'img', src: ref.dataUrl, alt: ref.label || ref.name }),
                            ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok iwb-role-draft-ref-badge' }, '主参考') : null,
                            h('button', {
                              key: 'rm', type: 'button', className: 'iwb-role-draft-ref-remove', title: '移除', 'aria-label': '移除参考图',
                              onClick: function () { removeDraftRef(ref.localId) },
                            }, h(Icon, { name: 'x', size: 12 })),
                          ]),
                          h('div', { key: 'meta', className: 'iwb-role-draft-ref-body' }, [
                            h('input', {
                              key: 'l', type: 'text', className: 'iwb-input small', value: ref.label, placeholder: '标签（可选）',
                              'aria-label': '参考图标签',
                              onChange: function (e) { updateDraftRef(ref.localId, { label: e.target.value }) },
                            }),
                            h('select', {
                              key: 'rr', className: 'iwb-input small', value: ref.refRole || '参考图',
                              'aria-label': '参考图类型',
                              onChange: function (e) { updateDraftRef(ref.localId, { refRole: e.target.value }) },
                            }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                            h('button', {
                              key: 'sp', type: 'button', className: 'iwb-role-draft-ref-set',
                              disabled: ref.primary,
                              onClick: function () { setDraftPrimary(ref.localId) },
                            }, ref.primary ? '当前主参考' : '设为主参考'),
                          ]),
                        ])
                      })) : h('button', {
                        key: 'empty', type: 'button', className: 'iwb-role-ref-empty',
                        disabled: createRefBusy,
                        onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
                      }, [
                        h(Icon, { key: 'i', name: 'upload', size: 20 }),
                        h('strong', { key: 't' }, createRefBusy ? '读取中…' : '点击上传参考图'),
                        h('span', { key: 's' }, '支持多张图片，最多 6 张；也可以不上传直接按描述生成'),
                      ]),
                    ]),
                    h('section', { key: 'kind', className: 'iwb-role-create-card' }, [
                      h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
                        h('div', { key: 't' }, [
                          h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '创建后生成'),
                          h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '选择同步生成的第一张参考图；仅创建可先保存设定'),
                        ]),
                      ]),
                      h('div', { key: 'kinds', className: 'iwb-role-kind-grid' }, [
                        ['portrait', '头像', '正面头像 / 胸像'],
                        ['fullBody', '全身图', '正面全身站姿'],
                        ['threeView', '转面板', '多角度设定图'],
                        ['expression', '表情', '3×3 九宫格'],
                      ].map(function (x) {
                        const active = createKind === x[0]
                        return h('button', {
                          key: x[0], type: 'button',
                          className: cx('iwb-role-kind-btn', active && 'active'),
                          'aria-pressed': active,
                          onClick: function () { setCreateGenTouched(true); setCreateGen(x[0]) },
                        }, [
                          h('span', { key: 'l', className: 'iwb-role-kind-label' }, x[1]),
                          h('span', { key: 'd', className: 'iwb-role-kind-desc' }, x[2]),
                          active ? h('span', { key: 'c', className: 'iwb-role-kind-check' }, h(Icon, { name: 'check', size: 10 })) : null,
                        ])
                      })),
                      promptExtraField(),
                      h('div', { key: 'note', className: 'iwb-role-create-note' }, draftRefs.length
                        ? '生成会带入已上传参考图，并调用 ' + providerLabel + ' 计费。'
                        : '未上传参考图时会按外观描述直接生成；也可以点底部「仅创建」先保存角色。'),
                    ]),
                  ]),
                ]),
                h('details', { key: 'details', className: 'iwb-role-advanced' }, [
                  h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '角色细节（视觉锚点 / 锁定项 / 默认造型 / 人设）'),
                  h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleDetailsNode()),
                ]),
                h('details', { key: 'manage', className: 'iwb-role-advanced' }, [
                  h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '管理信息（状态 / 标签 / 别名 / 版本说明）'),
                  h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleManageNode()),
                ]),
                rolePreviewNode(),
              ]) : [
                selectedRole && selectedRole.status === '已锁定'
                  ? h('div', { key: 'locked', className: 'iwb-validation iwb-locked-hint' }, '该角色已锁定：编辑、参考图变更、生成和回滚都会被拒绝。需要修改时，在下方「管理信息」把状态改为「可用」或「草稿」再保存。')
                  : null,
                h('div', { key: 'identity', className: 'iwb-role-identity' }, [
                  h('div', { key: 'av', className: 'iwb-role-avatar' },
                    primaryRef
                      ? h(Img, { path: roleRefPath(selectedRole.id, primaryRef.id), alt: selectedRole.name, onClick: function () { onOpenImage(roleRefPath(selectedRole.id, primaryRef.id), selectedRole.name + ' · ' + primaryRef.label) } })
                      : h('div', { className: 'iwb-role-initial big' }, String(selectedRole.name || '角').slice(0, 1))),
                  h('div', { key: 'fields', style: { flex: 1, minWidth: 0 } }, [
                    h(Field, { key: 'name', label: '角色名称' },
                      h('input', {
                        type: 'text', className: 'iwb-input iwb-role-name-input', value: draft.name, placeholder: '角色名',
                        onChange: function (e) { updateDraft('name', e.target.value) },
                      })),
                    h('div', { key: 'meta', className: 'iwb-role-stats' }, '参考图 ' + selectedRole.refs.length + ' 张 · 基准：' + (primaryRef ? primaryRef.label : '未设置') + (baselineSourceText ? ' · ' + baselineSourceText : '')),
                  ]),
                ]),
                h(Field, { key: 'appearance', label: '外观描述', hint: '只写人物本体；服装交给默认服饰或参考图。细化的视觉锚点可展开下方「角色细节」' },
                  h('textarea', {
                    className: 'iwb-textarea', rows: 4, value: draft.appearance,
                    placeholder: '例如：银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
                    onChange: function (e) { updateDraft('appearance', e.target.value) },
                  })),
                roleAssistBar({ hasRefs: !!(selectedRole && selectedRole.refs && selectedRole.refs.length) }),
                h('div', { key: 'refs', className: 'iwb-role-section' }, [
                  h('div', { key: 'h', className: 'iwb-section-head' }, [
                    h('div', { key: 'l' }, [
                      h('span', { key: 't', className: 'iwb-section-title' }, '参考图'),
                      h('span', { key: 'c', className: 'iwb-section-sub' }, selectedRole.refs.length + ' 张'),
                    ]),
                    h('div', { key: 'a', className: 'iwb-row' }, [
                      h('select', {
                        key: 'rr', className: 'iwb-input small iwb-role-upload-type', value: uploadRefRole,
                        disabled: refBusy || selectedRole.status === '已锁定',
                        title: '上传参考图时使用的类型', 'aria-label': '上传参考图类型',
                        onChange: function (e) { setUploadRefRole(e.target.value) },
                      }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                      h('button', {
                        key: 'u', type: 'button', className: 'iwb-btn small',
                        disabled: refBusy || selectedRole.status === '已锁定',
                        onClick: function () { if (refFileRef.current) refFileRef.current.click() },
                      }, refBusy ? '上传中…' : '上传参考图'),
                      h('input', {
                        key: 'f', ref: refFileRef, type: 'file', accept: 'image/*', style: { display: 'none' },
                        onChange: function (ev) {
                          const file = ev.target.files && ev.target.files[0]
                          ev.target.value = ''
                          if (file) addReferenceFile(file)
                        },
                      }),
                    ]),
                  ]),
                  h('div', { key: 'hint', className: 'iwb-foot-hint' }, selectedRole.status === '已锁定'
                    ? '角色已锁定，解锁后才能修改参考图'
                    : '关联角色后默认按模式智能选图（主参考 + 互补参考），可在角色卡中切换或启用全部（最多 10 张）；上传时选择类型可让选图与提示词约束更准确；角色库内生成头像 / 全身图 / 转面板 / 表情时只参考非设定图参考，避免串图'),
                  selectedRole.refs.length === 0
                    ? h('div', { key: 'empty', className: 'iwb-empty', style: { padding: '16px 10px' } }, [
                      h('div', { key: 'a' }, '还没有参考图'),
                      h('div', { key: 'b', className: 'iwb-empty-sub' }, '上传一张角色图，或直接在下方按设定生成'),
                    ])
                    : h('div', { key: 'grid', className: 'iwb-ref-grid' }, selectedRole.refs.map(function (ref) {
                      const path = roleRefPath(selectedRole.id, ref.id)
                      return h('div', { key: ref.id, className: cx('iwb-role-ref', ref.primary && 'primary') }, [
                        h('div', { key: 'im', className: 'iwb-role-ref-img' }, h(Img, { path: path, alt: ref.label, onClick: function () { onOpenImage(path, selectedRole.name + ' · ' + ref.label) } })),
                        h('div', { key: 'meta', className: 'iwb-role-ref-meta' }, [
                          h('div', { key: 'l', className: 'iwb-row' }, [
                            h('span', { key: 'n', className: 'iwb-ref-name', style: { flex: 1 } }, ref.label),
                            h('select', {
                              key: 'r', className: 'iwb-input small iwb-role-ref-type-select',
                              value: ref.refRole || '参考图',
                              disabled: selectedRole.status === '已锁定',
                              'aria-label': '参考图类型：' + (ref.label || ''),
                              title: '修改参考图类型，会影响智能选图和提示词约束',
                              onChange: function (e) { setReferenceType(ref.id, e.target.value) },
                            }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                            ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok' }, '基准') : null,
                          ]),
                          h('div', { key: 'a', className: 'iwb-row iwb-role-ref-actions', style: { flexWrap: 'wrap' } }, [
                            !ref.primary ? h('button', { key: 'sp', type: 'button', className: 'iwb-btn tiny', onClick: function () { setPrimary(ref.id) } }, '设为基准') : null,
                            h('button', { key: 'rm', type: 'button', className: 'iwb-btn tiny', onClick: function () { removeReference(ref.id, ref.label) } }, '移除'),
                          ]),
                        ]),
                      ])
                    })),
                ]),
                h('div', { key: 'generate', className: 'iwb-role-section' }, [
                  h('div', { key: 'h', className: 'iwb-section-head' }, [h('span', { key: 't', className: 'iwb-section-title' }, '生成角色参考图')]),
                  promptExtraField(),
                  h('div', { key: 'buttons', className: 'iwb-role-gen-actions' }, [
                    h('button', {
                      key: 'pt', type: 'button', className: 'iwb-btn small',
                      disabled: !!actionBusy || selectedRole.status === '已锁定',
                      title: '按角色设定生成正面头像 / 胸像并加入参考图（会调用 ' + providerLabel + ' 计费）',
                      onClick: generatePortrait,
                    }, actionBusy === 'portrait' ? '头像生成中…' : '生成头像'),
                    h('button', {
                      key: 'fb', type: 'button', className: 'iwb-btn small',
                      disabled: !!actionBusy || selectedRole.status === '已锁定',
                      title: '生成正面全身站姿并加入参考图（会调用 ' + providerLabel + ' 计费）',
                      onClick: generateFullBody,
                    }, actionBusy === 'fullBody' ? '全身图生成中…' : '生成全身图'),
                    h('button', {
                      key: 'ex', type: 'button', className: 'iwb-btn small',
                      disabled: !!actionBusy || selectedRole.status === '已锁定',
                      title: '生成 3×3 九宫格表情并加入参考图（会调用 ' + providerLabel + ' 计费）',
                      onClick: generateExpression,
                    }, actionBusy === 'expression' ? '表情生成中…' : '生成表情'),
                    h('button', {
                      key: 'tv', type: 'button', className: 'iwb-btn small',
                      disabled: !!actionBusy || selectedRole.status === '已锁定',
                      title: '生成正面/侧面/背面全身与脸部特写转面板并加入参考图（会调用 ' + providerLabel + ' 计费）',
                      onClick: generateThreeView,
                    }, actionBusy === 'threeView' ? '转面板生成中…' : '生成转面板'),
                    (roleJob && ['portrait', 'fullBody', 'threeView', 'expression'].indexOf(roleJob.kind) >= 0 && roleJob.id)
                      ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', onClick: cancelRoleJob }, '取消生成')
                      : null,
                  ]),
                  (roleJob && ['portrait', 'fullBody', 'threeView', 'expression'].indexOf(roleJob.kind) >= 0)
                    ? h('div', { key: 'job', className: 'iwb-job-line' }, [
                      h('span', { key: 's', className: 'iwb-spinner' }),
                      h('span', { key: 't' }, roleJob.stage || '生成中…'),
                    ])
                    : null,
                  roleAssetPrompts.length ? h('details', { key: 'auto-prompts', className: 'iwb-role-prompt-view' }, [
                    h('summary', { key: 's' }, '查看自动提示词（头像 / 全身图 / 表情 / 转面板）'),
                    h('div', { key: 'list', className: 'iwb-role-prompt-list' }, roleAssetPrompts.map(function (x) {
                      return h('div', { key: x.kind, className: 'iwb-role-prompt-item' }, [
                        h('div', { key: 'h', className: 'iwb-role-prompt-head' }, [
                          h('b', { key: 'l' }, x.label),
                          h('span', { key: 'm' }, x.aspect + ' · ' + x.resolution),
                        ]),
                        h('p', { key: 'p' }, x.prompt),
                      ])
                    })),
                    h('div', { key: 'note', className: 'iwb-foot-hint' }, '实际发送时还会自动附带角色的固定设定（外观、脸部、发型等），并按「补充要求」追加。'),
                  ]) : null,
                  h('div', { key: 'hint', className: 'iwb-foot-hint' }, selectedRole.status === '已锁定'
                    ? '角色已锁定，请在下方「管理信息」改回可用或草稿后再生成'
                    : '会自动带入非设定图参考（头像 / 全身图等；转面板 / 表情不互相混入）；调用 ' + providerLabel + ' 会计费'),
                ]),
                h('details', { key: 'details', className: 'iwb-role-advanced' }, [
                  h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '角色细节（视觉锚点 / 锁定项 / 默认造型 / 人设）'),
                  h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleDetailsNode()),
                ]),
                h('details', { key: 'advanced', className: 'iwb-role-advanced' }, [
                  h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '一致性测试 / 版本记录 / 删除'),
                  h('div', { key: 'body', className: 'iwb-role-advanced-body' }, [consistencyNode, versionsNode, dangerNode]),
                ]),
                h('details', { key: 'manage', className: 'iwb-role-advanced' }, [
                  h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, '管理信息（状态 / 标签 / 别名 / 版本说明）'),
                  h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleManageNode()),
                ]),
                rolePreviewNode(),
              ]),
              h('div', { key: 'ft', className: cx('iwb-prompt-footer', creating && 'iwb-role-create-footer') }, [
                h('div', { key: 'act', className: 'iwb-gen-actions' }, creating ? [
                  h('button', {
                    key: 'cancel', type: 'button', className: 'iwb-btn',
                    onClick: function () {
                      setCreating(false); setDraftRefs([])
                      if (roles.length) selectRole(roles[0])
                      else { setSelectedId(''); setDraft(emptyRoleDraft()); setNote('') }
                    },
                  }, '取消'),
                  h('button', { key: 'create-only', type: 'button', className: 'iwb-btn', disabled: saving || createRefBusy, onClick: function () { saveRole(null) } }, '仅创建'),
                  h('button', {
                    key: 'create-gen', type: 'button', className: 'iwb-btn primary big', disabled: saving || createRefBusy,
                    onClick: function () { saveRole(createKind) },
                  }, saving ? '生成中…' : ('创建并生成' + createKindLabel)),
                ] : [
                  h('button', { key: 'save', type: 'button', className: 'iwb-btn primary big', disabled: saving, onClick: function () { saveRole() } }, saving ? '保存中…' : '保存修改'),
                ]),
                h('div', { key: 'hint', className: 'iwb-foot-hint' }, creating
                  ? '参考图会随角色创建一起保存；生成会带入参考图（如已上传）并调用 ' + providerLabel + ' 计费'
                  : (deleteArmed ? '再次点击「确认删除」将把角色移入回收站' : '保存会生成新版本；版本对比、回滚和删除在「一致性测试 / 版本记录 / 删除」中')),
              ]),
            ]),
        ]),
        compare ? h('div', {
          key: 'compare-modal', className: 'iwb-modal-overlay',
          onMouseDown: function (e) { if (e.target === e.currentTarget) setCompare(null) },
        }, h('div', { className: 'iwb-modal', ref: compareDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-compare-title' }, [
          h('div', { key: 'head', className: 'iwb-modal-head' }, [
            h('div', { key: 't' }, [
              h('div', { key: 'a', id: 'iwb-compare-title', className: 'iwb-modal-title' }, '版本对比'),
              h('div', { key: 'b', className: 'iwb-modal-sub' }, compare.version + ' → 当前版本' + (selectedRole ? ' ' + latestVersion : '')),
            ]),
            h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭版本对比', onClick: function () { setCompare(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
          ]),
          h('div', { key: 'body', className: 'iwb-modal-body' }, (function () {
            if (!selectedRole) return null
            const fields = [['name', '名称'], ['status', '状态'], ['appearance', '外观描述'], ['face', '脸型 / 五官'], ['hair', '发型 / 发色'], ['eyes', '眼睛'], ['body', '体型'], ['signature', '标志特征'], ['locks', '锁定项'], ['fixed', '固定特征'], ['negative', '负面约束'], ['defaultOutfit', '默认服饰'], ['defaultOutfitId', '关联服饰 ID'], ['hairVariants', '发型变体'], ['situational', '情境穿搭'], ['persona', '人设']]
            const rows = []
            for (const [k, label] of fields) {
              const before = String(compare.snapshot[k] || '')
              const now = String(selectedRole[k] || '')
              if (before !== now) rows.push({ label, before, now })
            }
            const oldRefs = Array.isArray(compare.snapshot.refs) ? compare.snapshot.refs : []
            const newRefs = Array.isArray(selectedRole.refs) ? selectedRole.refs : []
            if (oldRefs.length !== newRefs.length) rows.push({ label: '参考图数量', before: String(oldRefs.length), now: String(newRefs.length) })
            if (rows.length === 0) return h('div', { key: 'same', className: 'iwb-empty' }, [h('div', { key: 'a' }, '这个版本与当前版本没有差异'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '可以继续修改或回滚到其他版本')])
            return h('div', { key: 'diffs', style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, rows.map(function (r, i) {
              return h('div', { key: i, className: 'iwb-version-row', style: { alignItems: 'flex-start' } }, [
                h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
                  h('div', { key: 'l', className: 'iwb-version-note' }, r.label),
                  h('div', { key: 'o', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap' } }, '旧：' + (r.before || '（空）')),
                  h('div', { key: 'n', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap', color: 'var(--iwb-text)' } }, '新：' + (r.now || '（空）')),
                ]),
              ])
            }))
          })()),
        ])) : null,
        trashOpen ? h('div', {
          key: 'trash-modal', className: 'iwb-modal-overlay',
          onMouseDown: function (e) { if (e.target === e.currentTarget) setTrashOpen(false) },
        }, h('div', { className: 'iwb-modal', ref: trashDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-trash-title' }, [
          h('div', { key: 'head', className: 'iwb-modal-head' }, [
            h('div', { key: 't' }, [
              h('div', { key: 'a', id: 'iwb-trash-title', className: 'iwb-modal-title' }, '角色回收站'),
              h('div', { key: 'b', className: 'iwb-modal-sub' }, '删除的角色会保存在 workbench/.trash/roles，可在这里恢复'),
            ]),
            h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭角色回收站', onClick: function () { setTrashOpen(false) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
          ]),
          h('div', { key: 'body', className: 'iwb-modal-body' }, trashLoading
            ? h('div', { key: 'l', className: 'iwb-modal-loading' }, '读取回收站中…')
            : trashItems.length === 0
              ? h('div', { key: 'e', className: 'iwb-empty' }, [
                h('div', { key: 'a' }, '回收站是空的'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, '删除角色后会出现在这里'),
              ])
              : h('div', { key: 'list', className: 'iwb-row', style: { flexDirection: 'column', alignItems: 'stretch', gap: '8px' } }, trashItems.map(function (item) {
                return h('div', { key: item.trashId, className: 'iwb-version-row' }, [
                  h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
                    h('div', { key: 'n', className: 'iwb-version-note' }, item.name + ' · ' + item.status + ' · ' + item.refs + ' 张参考图'),
                    h('div', { key: 't', className: 'iwb-version-time' }, '删除于 ' + formatTime(item.deletedAt)),
                  ]),
                  h('button', {
                    key: 'r', type: 'button', className: 'iwb-btn tiny', disabled: !!trashBusy,
                    onClick: function () { restoreFromTrash(item) },
                  }, trashBusy === item.trashId ? '恢复中…' : '恢复'),
                ])
              }))),
        ])) : null,
        ]),
        h(GenerateConfirmModal, {
          key: 'role-confirm',
          request: genConfirm.request,
          busy: genConfirm.busy,
          error: genConfirm.error,
          onCancel: genConfirm.cancel,
          onConfirm: genConfirm.confirm,
        }),
      ])
    }

    // ---- 主面板 ---------------------------------------------------------------

    function findModeDef(modes, id) {
      if (modes && Array.isArray(modes)) {
        for (let i = 0; i < modes.length; i++) if (modes[i].id === id) return modes[i]
      }
      return FALLBACK_MODES[id] || FALLBACK_MODES.free
    }

    function fallbackModes() {
      return MODE_ORDER.map(function (id) { return FALLBACK_MODES[id] })
    }

    const MemoShelf = React.memo(Shelf)
    const MemoSlotGrid = React.memo(SlotGrid)
    const MemoPromptPanel = React.memo(PromptPanel)
    const MemoResultsPanel = React.memo(ResultsPanel)
    const MemoConfigModal = React.memo(ConfigModal)

    function WorkbenchPanel(props) {
      const openConversation = props && props.openConversation
      const activeSessionId = useActiveSessionId()
      const [state, setState] = useState(null)
      const [library, setLibrary] = useState(null)
      const [history, setHistory] = useState([])
      const [historyView, setHistoryView] = useState([])
      const [historyTotal, setHistoryTotal] = useState(0)
      const [historyMore, setHistoryMore] = useState(false)
      const [historyQuery, setHistoryQuery] = useState('')
      const [historyFavOnly, setHistoryFavOnly] = useState(false)
      const historyFilterRef = useRef({ query: '', favorite: false })
      const historyFilterReady = useRef(false)
      const historySeqRef = useRef(0)
      const historyAbortRef = useRef(null)
      const prevWorkspaceRef = useRef('create')
      const [roles, setRoles] = useState([])
      const [rolesTotal, setRolesTotal] = useState(0)
      const [loading, setLoading] = useState(true)
      const [libLoading, setLibLoading] = useState(false)
      const [libLoadingMore, setLibLoadingMore] = useState(false)
      const [historyLoading, setHistoryLoading] = useState(false)
      const [historyLoadingMore, setHistoryLoadingMore] = useState(false)
      const [error, setError] = useState('')
      const [contextReady, setContextReady] = useState(false)
      const activeTasks = useActiveTasks()
      const genConfirm = useGenerateConfirm()

      const [mode, setMode] = useState('free')
      const [editKind, setEditKind] = useState('edit')
      const [prompt, setPrompt] = useState(FALLBACK_MODES.free.prompt)
      const [drafts, setDrafts] = useState({})
      const [requirementEdits, setRequirementEdits] = useState({})
      const [style, setStyle] = useState('')
      const [aspect, setAspect] = useState('3:4')
      const [resolution, setResolution] = useState('1K')
      const [count, setCount] = useState(1)
      const [transparent, setTransparent] = useState(false)
      const [slots, setSlots] = useState(emptySlots)
      const slotsRef = useRef(slots)
      slotsRef.current = slots
      const rolePlansRef = useRef({})
      const rolePlanRestoreKeyRef = useRef('')
      const [targetSlot, setTargetSlot] = useState('character')

      const [shelfCat, setShelfCat] = useState('all')
      const [shelfSearch, setShelfSearch] = useState('')
      const [uploading, setUploading] = useState(false)
      const [showConfig, setShowConfig] = useState(false)
      const [workspace, setWorkspace] = useState('create')
      const [toast, setToast] = useState(null)
      const [lightbox, setLightbox] = useState(null)
      const [composition, setComposition] = useState(null)
      const [composeLoading, setComposeLoading] = useState(false)
      const [composeError, setComposeError] = useState('')
      const [job, setJob] = useState(null)
      const [templates, setTemplates] = useState([])
      const [templateDraft, setTemplateDraft] = useState(null)
      const [projects, setProjects] = useState([])
      const [projectId, setProjectId] = useState('')
      const [showProjectModal, setShowProjectModal] = useState(false)
      const [activeShotId, setActiveShotId] = useState('')
      const [reviewState, setReviewState] = useState(null)
      const [refAnalyzeState, setRefAnalyzeState] = useState(null)
      const contextDraftRevRef = useRef(0)
      const pendingRoleIdsRef = useRef(null)
      const [assetSaveTarget, setAssetSaveTarget] = useState(null)
      const [roleRefTarget, setRoleRefTarget] = useState(null)
      const baselineBusyRef = useRef(false)
      const [compareA, setCompareA] = useState(null)
      const [compareB, setCompareB] = useState(null)
      const [promptViewRecord, setPromptViewRecord] = useState(null)
      const [showTasks, setShowTasks] = useState(false)
      const [taskJobs, setTaskJobs] = useState([])
      const [taskJobsBusy, setTaskJobsBusy] = useState(false)
      const [taskCancelBusy, setTaskCancelBusy] = useState('')
      const initRef = useRef(false)
      const toastTimer = useRef(null)
      const lightboxRef = useRef(null)
      useDialogA11y(!!lightbox, function () { setLightbox(null) }, lightboxRef)

      const showToast = useCallback(function (message, kind) {
        setToast({ message: String(message || ''), kind: kind || 'info' })
        clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(function () { setToast(null) }, 3200)
      }, [])

      useEffect(function () {
        return function () { clearTimeout(toastTimer.current) }
      }, [])

      const modes = useMemo(function () {
        if (state && state.options && Array.isArray(state.options.modes) && state.options.modes.length) return state.options.modes
        return fallbackModes()
      }, [state])
      const effectiveMode = mode === 'edit' && editKind === 'style' ? 'style' : mode
      const modeDef = useMemo(function () { return findModeDef(modes, effectiveMode) }, [modes, effectiveMode])
      const requirement = requirementEdits[effectiveMode] !== undefined
        ? requirementEdits[effectiveMode]
        : (modeDef.requirement || '')
      const activeRefs = useMemo(function () { return activeRefsOf(slots, modeDef) }, [slots, modeDef])
      const refCount = activeRefs.length
      const config = state && state.config
      const providerId = (state && state.providerId) || 'ark-seedream'
      const providerCfg = (config && config.providers && config.providers[providerId]) || {}
      const defaults = (config && config.defaults) || {}
      const providerInfo = (state && state.providers && state.providers.find(function (p) { return p.id === providerId })) || {}
      const providerCap = (providerInfo && providerInfo.capabilities) || {}
      const options = (state && state.options) || {}
      const selectedProject = useMemo(function () { return (projects || []).find(function (p) { return p.id === projectId }) || null }, [projects, projectId])
      const maxRefs = Math.max(1, Math.round(Number(options.maxRefs || providerCap.maxRefs) || MAX_REFS))
      const providerLabel = providerInfo.label || '当前 Provider'
      const aspects = Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS
      const aspectLabels = options.aspectLabels || ASPECT_LABELS
      const resolutions = Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS
      const hasKey = !!providerCfg.hasKey

      useEffect(function () {
        if (aspects.indexOf(aspect) < 0 && aspects.length) setAspect(aspects[0])
        if (resolutions.indexOf(resolution) < 0 && resolutions.length) setResolution(resolutions[0])
        if (options.supportsTransparent === false && transparent) setTransparent(false)
      }, [aspects, resolutions, aspect, resolution, options.supportsTransparent, transparent])

      useEffect(function () {
        return function () {
          if (historyAbortRef.current) {
            try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
          }
        }
      }, [])

      const historyRequestUrl = useCallback(function (offset, limit) {
        const f = historyFilterRef.current || {}
        let url = '/history?limit=' + limit + '&offset=' + offset
        if (f.query) url += '&query=' + encodeURIComponent(f.query)
        if (f.favorite) url += '&favorite=1'
        return url
      }, [])

      const refreshHistory = useCallback(function () {
        const seq = ++historySeqRef.current
        if (historyAbortRef.current) {
          try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
        }
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
        historyAbortRef.current = ctrl
        setHistoryLoading(true)
        const f = historyFilterRef.current || {}
        const unfiltered = !f.query && !f.favorite
        return apiGet(historyRequestUrl(0, 30), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
          if (seq !== historySeqRef.current) return
          const items = (r && r.items) || []
          setHistoryView(items)
          setHistoryTotal((r && r.total) || 0)
          setHistoryMore(!!(items.length === 30 && (r.total || 0) > items.length))
          if (unfiltered) setHistory(items)
        }).catch(function (e) {
          if (seq !== historySeqRef.current || isAbortError(e)) return
          showToast('读取历史失败：' + String(e.message || e), 'error')
        }).finally(function () {
          if (seq === historySeqRef.current) setHistoryLoading(false)
        })
      }, [historyRequestUrl, showToast])

      const refreshRecentHistory = useCallback(function () {
        return apiGet('/history?limit=30&offset=0').then(function (r) {
          setHistory((r && r.items) || [])
        }).catch(function () { /* 角色库/历史筛选不应阻塞最近生成列表 */ })
      }, [])

      // 切换回图片创作时自动刷新历史（例如角色库刚生成过参考图），避免只能手动点刷新。
      useEffect(function () {
        if (prevWorkspaceRef.current === workspace) return
        prevWorkspaceRef.current = workspace
        if (workspace !== 'create') return
        refreshHistory()
        const f = historyFilterRef.current || {}
        if (f.query || f.favorite) refreshRecentHistory()
      }, [workspace, refreshHistory, refreshRecentHistory])

      const refreshJobs = useCallback(function () {
        return apiGet('/jobs?limit=40').then(function (r) {
          const jobs = (r && Array.isArray(r.jobs)) ? r.jobs : []
          setTaskJobs(jobs)
          return jobs
        }).catch(function () { return [] })
      }, [])

      useEffect(function () {
        refreshJobs()
        const timer = setInterval(function () { refreshJobs() }, 4000)
        return function () { clearInterval(timer) }
      }, [refreshJobs])

      useEffect(function () {
        if (!showTasks) return undefined
        setTaskJobsBusy(true)
        refreshJobs().finally(function () { setTaskJobsBusy(false) })
        const timer = setInterval(function () { refreshJobs() }, 1500)
        return function () { clearInterval(timer) }
      }, [showTasks, refreshJobs])

      const loadMoreHistory = useCallback(function () {
        if (historyLoadingMore) return Promise.resolve()
        const seq = historySeqRef.current
        const ctrl = historyAbortRef.current
        const offset = historyView.length
        const f = historyFilterRef.current || {}
        const unfiltered = !f.query && !f.favorite
        setHistoryLoadingMore(true)
        return apiGet(historyRequestUrl(offset, 30), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
          if (seq !== historySeqRef.current) return
          const incoming = (r && r.items) || []
          const merge = function (prev) {
            const seen = new Set(prev.map(function (x) { return x.id }))
            return prev.concat(incoming.filter(function (x) { return !seen.has(x.id) }))
          }
          setHistoryView(merge)
          if (unfiltered) setHistory(merge)
          setHistoryTotal((r && r.total) || 0)
          setHistoryMore(!!(incoming.length === 30 && (r.total || 0) > offset + incoming.length))
        }).catch(function (e) {
          if (seq !== historySeqRef.current || isAbortError(e)) return
          showToast('加载更多历史失败：' + String(e.message || e), 'error')
        }).finally(function () {
          setHistoryLoadingMore(false)
        })
      }, [historyRequestUrl, historyView.length, historyLoadingMore, showToast])

      const refreshLibrary = useCallback(function () {
        setLibLoading(true)
        return apiGet('/library?summary=1&limit=200&offset=0').then(function (r) {
          const items = (r && r.items) || []
          setLibrary({
            categories: (r && r.categories) || [],
            labels: (r && r.labels) || {},
            entries: groupLibraryItems(items),
            total: Number(r && r.total) || items.length,
            loaded: items.length,
          })
        }).catch(function (e) { showToast('读取素材库失败：' + String(e.message || e), 'error') })
          .finally(function () { setLibLoading(false) })
      }, [showToast])

      const loadMoreLibrary = useCallback(function () {
        if (libLoadingMore || !library) return Promise.resolve()
        const offset = Number(library.loaded) || 0
        setLibLoadingMore(true)
        return apiGet('/library?summary=1&limit=200&offset=' + offset).then(function (r) {
          const items = (r && r.items) || []
          setLibrary(function (prev) {
            if (!prev) return prev
            const existing = prev.entries || {}
            const merged = {}
            CATS.forEach(function (c) { merged[c] = (existing[c] || []).slice() })
            items.forEach(function (item) {
              if (!item || !item.category) return
              if (!merged[item.category]) merged[item.category] = []
              if (!merged[item.category].some(function (x) { return x.id === item.id })) merged[item.category].push(item)
            })
            return Object.assign({}, prev, {
              entries: merged,
              total: Number(r && r.total) || prev.total,
              loaded: (Number(prev.loaded) || 0) + items.length,
            })
          })
        }).catch(function (e) { showToast('加载更多素材失败：' + String(e.message || e), 'error') })
          .finally(function () { setLibLoadingMore(false) })
      }, [library, libLoadingMore, showToast])

      const refreshProjects = useCallback(function () {
        return apiGet('/projects').then(function (r) {
          const items = (r && Array.isArray(r.items)) ? r.items : []
          setProjects(items)
          return items
        }).catch(function () { return [] })
      }, [])

      const refreshRoles = useCallback(function () {
        return apiGet('/roles?summary=1&limit=200').then(function (r) {
          const items = (r && r.roles) || []
          setRoles(items)
          setRolesTotal(Number(r && r.total) || items.length)
          return items
        }).catch(function (e) {
          showToast('读取角色库失败：' + String(e.message || e), 'error')
          return []
        })
      }, [showToast])

      const applyRoleMutation = useCallback(function (payload) {
        if (!payload) return
        if (payload.deletedId) {
          setRoles(function (prev) { return prev.filter(function (r) { return r.id !== payload.deletedId }) })
          setRolesTotal(function (n) { return Math.max(0, n - 1) })
          return
        }
        if (!payload.role) return
        const summary = roleSummaryOf(payload.role)
        if (!summary) return
        if (payload.created) setRolesTotal(function (n) { return n + 1 })
        setRoles(function (prev) {
          const index = prev.findIndex(function (r) { return r.id === summary.id })
          if (index < 0) return [summary].concat(prev)
          const next = prev.slice()
          next[index] = Object.assign({}, prev[index], summary)
          return next
        })
        refreshRecentHistory()
      }, [refreshRecentHistory])

      const loadAll = useCallback(function () {
        setLoading(true)
        setError('')
        const f = historyFilterRef.current || {}
        const needView = !!(f.query || f.favorite)
        const seq = ++historySeqRef.current
        if (historyAbortRef.current) {
          try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
        }
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
        historyAbortRef.current = ctrl
        const histOpts = ctrl ? { signal: ctrl.signal } : undefined
        return Promise.all([
          apiGet('/state'),
          apiGet('/library?summary=1&limit=200&offset=0'),
          apiGet('/history?limit=30&offset=0', histOpts),
          apiGet('/roles?summary=1&limit=200'),
          needView ? apiGet(historyRequestUrl(0, 30), histOpts) : Promise.resolve(null),
          apiGet('/templates'),
          apiGet('/projects'),
        ])
          .then(function (arr) {
            const st = arr[0]
            setState(st)
            setTemplates((arr[5] && Array.isArray(arr[5].items)) ? arr[5].items : [])
            setProjects((arr[6] && Array.isArray(arr[6].items)) ? arr[6].items : [])
            const libPage = arr[1] || {}
            const libItems = libPage.items || []
            setLibrary({
              categories: libPage.categories || [],
              labels: libPage.labels || {},
              entries: groupLibraryItems(libItems),
              total: Number(libPage.total) || libItems.length,
              loaded: libItems.length,
            })
            const base = arr[2] || { items: [], total: 0 }
            if (seq === historySeqRef.current) {
              setHistory(base.items || [])
              const view = arr[4] || base
              setHistoryView(view.items || [])
              setHistoryTotal(view.total || 0)
              setHistoryMore(!!(view.items && view.items.length === 30 && (view.total || 0) > view.items.length))
            }
            const rolePage = arr[3] || {}
            const roleItems = rolePage.roles || []
            setRoles(roleItems)
            setRolesTotal(Number(rolePage.total) || roleItems.length)
            if (!initRef.current) {
              initRef.current = true
              const d = (st.config && st.config.defaults) || {}
              if (d.aspect) setAspect(d.aspect)
              if (d.resolution) setResolution(d.resolution)
            }
          })
          .catch(function (e) {
            if (!isAbortError(e)) setError(String(e.message || e))
          })
          .finally(function () { setLoading(false) })
      }, [historyRequestUrl])

      useEffect(function () { loadAll() }, [loadAll])

      // 恢复当前会话的工作台上下文；在恢复完成前不把默认空表单写回 Host，避免覆盖。
      useEffect(function () {
        let alive = true
        setContextReady(false)
        contextDraftRevRef.current = 0
        if (!activeSessionId) {
          setContextReady(true)
          return function () { alive = false }
        }
        const apply = function (ctx) {
          if (!ctx || typeof ctx !== 'object') return
          if (typeof ctx.prompt === 'string' && ctx.prompt) setPrompt(ctx.prompt)
          if (typeof ctx.style === 'string') setStyle(ctx.style)
          if (ctx.aspect && ASPECTS.indexOf(ctx.aspect) >= 0) setAspect(ctx.aspect)
          if (ctx.resolution && RESOLUTIONS.indexOf(ctx.resolution) >= 0) setResolution(ctx.resolution)
          if (Number(ctx.count) > 0) setCount(Math.max(1, Math.min(4, Number(ctx.count))))
          if (typeof ctx.transparent === 'boolean') setTransparent(ctx.transparent)
          if (typeof ctx.projectId === 'string') setProjectId(ctx.projectId)
          if (ctx.requirement) {
            setRequirementEdits(function (prev) { return Object.assign({}, prev, { [ctx.mode || effectiveMode]: String(ctx.requirement) }) })
          }
          if (typeof ctx.mode === 'string' && ctx.mode && FALLBACK_MODES[ctx.mode]) setMode(ctx.mode)
          if (Array.isArray(ctx.selectedRoleIds) && ctx.selectedRoleIds.length) pendingRoleIdsRef.current = ctx.selectedRoleIds.slice()
          contextDraftRevRef.current = Number(ctx.draftRevision) || 0
        }
        const cached = sessionContextStore.get(activeSessionId)
        if (cached) {
          apply(cached)
          setContextReady(true)
          return function () { alive = false }
        }
        if (!state) return function () { alive = false }
        apiGet('/context?session=' + encodeURIComponent(activeSessionId)).then(function (r) {
          if (!alive) return
          const ctx = r && r.context
          if (ctx && ctx.updatedAt) {
            sessionContextStore.set(activeSessionId, ctx)
            apply(ctx)
          }
          setContextReady(true)
        }).catch(function () {
          if (alive) setContextReady(true)
        })
        return function () { alive = false }
      }, [activeSessionId, state])

      // Agent 通过 workbench_draft_update 修改草稿后，前端轮询当前会话上下文并实时应用。
      useEffect(function () {
        if (!activeSessionId || !contextReady) return undefined
        let alive = true
        async function poll() {
          try {
            const r = await apiGet('/context?session=' + encodeURIComponent(activeSessionId))
            if (!alive) return
            const ctx = r && r.context
            if (!ctx || !ctx.updatedAt) return
            const rev = Number(ctx.draftRevision) || 0
            if (rev > (Number(contextDraftRevRef.current) || 0)) {
              if (Array.isArray(ctx.selectedRoleIds) && ctx.selectedRoleIds.length && (!roles || !roles.length)) return
              contextDraftRevRef.current = rev
              applyAgentDraft(ctx)
              const stored = sessionContextStore.get(activeSessionId) || {}
              sessionContextStore.set(activeSessionId, Object.assign({}, stored, ctx))
            }
          } catch (e) { /* 上下文轮询失败不影响编辑 */ }
        }
        const timer = setInterval(poll, 1500)
        return function () { alive = false; clearInterval(timer) }
      }, [activeSessionId, contextReady, roles, effectiveMode, maxRefs, aspects, resolutions, showToast])

      // 历史搜索/收藏筛选（防抖）；筛选变化后由服务端返回匹配结果。
      useEffect(function () {
        historyFilterRef.current = { query: String(historyQuery || '').trim(), favorite: !!historyFavOnly }
        if (!historyFilterReady.current) { historyFilterReady.current = true; return }
        const timer = setTimeout(function () { refreshHistory() }, 250)
        return function () { clearTimeout(timer) }
      }, [historyQuery, historyFavOnly, refreshHistory])

      // 当前模式槽位不存在时，自动选中第一个槽位
      useEffect(function () {
        const list = (modeDef && modeDef.slots) || []
        if (list.indexOf(targetSlot) < 0) setTargetSlot(list[0] || 'extra')
      }, [modeDef, targetSlot])

      // 组装预览（防抖）
      const composePayload = useMemo(function () {
        return JSON.stringify({
          mode: effectiveMode,
          prompt: prompt,
          requirement: requirement,
          style: style,
          projectId: projectId,
          aspect: aspect,
          refs: activeRefs.map(refPayload),
        })
      }, [effectiveMode, prompt, requirement, style, projectId, aspect, activeRefs])

      useEffect(function () {
        let alive = true
        let controller = null
        setComposeError('')
        const timer = setTimeout(function () {
          controller = typeof AbortController !== 'undefined' ? new AbortController() : null
          setComposeLoading(true)
          apiPost('/compose', JSON.parse(composePayload), controller ? { signal: controller.signal } : undefined).then(function (r) {
            if (alive) setComposition(r)
          }).catch(function (e) {
            if (!alive || (e && e.name === 'AbortError')) return
            setComposition(null)
            setComposeError(String(e.message || e))
          }).finally(function () { if (alive) setComposeLoading(false) })
        }, 240)
        return function () {
          alive = false
          clearTimeout(timer)
          if (controller) {
            try { controller.abort() } catch (e) { /* ignore */ }
          }
        }
      }, [composePayload])

      // 角色参考方案按会话 + 创作模式保存；切换模式时恢复或按新模式重算智能选图。
      useEffect(function () {
        rolePlansRef.current = readStoredRolePlans(activeSessionId)
        rolePlanRestoreKeyRef.current = ''
      }, [activeSessionId, contextReady])

      // 刷新 / 重开恢复：若上下文里有 Agent 选定的角色，且本地角色方案还没恢复出角色，则应用一次。
      useEffect(function () {
        if (!contextReady || !roles || !roles.length) return
        const pending = pendingRoleIdsRef.current
        if (!pending) return
        pendingRoleIdsRef.current = null
        const currentSlots = slotsRef.current || slots
        const hasRole = SLOT_ORDER.some(function (s) {
          return (currentSlots[s] || []).some(function (x) { return x && x.type === 'role' })
        })
        if (!hasRole) applySelectedRoleIds(pending)
      }, [contextReady, roles, effectiveMode])

      // 刷新 / 重开 / 切回会话后，自动恢复当前模式下保存的角色参考方案。
      useEffect(function () {
        if (!contextReady || !state) return
        if (!roles || !roles.length) return
        const key = String(activeSessionId || '') + '|' + effectiveMode
        if (rolePlanRestoreKeyRef.current === key) return
        const prevSlots = slotsRef.current || slots
        rolePlanRestoreKeyRef.current = key
        if (slotsHaveRoleRefs(prevSlots)) return
        const saved = rolePlansRef.current && rolePlansRef.current[effectiveMode]
        if (!saved || !saved.length) return
        const next = restoreRolePlan(effectiveMode, { silent: true })
        if (next && slotsHaveRoleRefs(next)) {
          const applied = SLOT_ORDER.reduce(function (n, s) {
            return n + (next[s] || []).filter(function (x) { return x && x.type === 'role' }).length
          }, 0)
          showToast('已恢复上次角色参考方案（' + applied + ' 张）', 'info')
        }
      }, [contextReady, state, roles, effectiveMode, activeSessionId, modes, maxRefs, showToast])

      // 把当前创作台状态同步给 Host，供 Agent 的 workbench_context 工具读取
      useEffect(function () {
        if (!contextReady) return undefined
        if (workspace !== 'create' && workspace !== 'assets') return undefined
        const timer = setTimeout(function () {
          if (workspace === 'assets') {
            syncWorkbenchContext({ workspace: 'assets' }, activeSessionId)
            return
          }
          const latest = history && history[0]
          const selectedRoleIds = []
          SLOT_ORDER.forEach(function (s) {
            (slots[s] || []).forEach(function (r) {
              if (r && r.type === 'role' && r.roleId && selectedRoleIds.indexOf(r.roleId) < 0) selectedRoleIds.push(r.roleId)
            })
          })
          syncWorkbenchContext({
            workspace: 'create',
            mode: effectiveMode,
            prompt: prompt,
            requirement: requirement,
            style: style,
            projectId: projectId,
            aspect: aspect,
            resolution: resolution,
            count: count,
            transparent: transparent,
            selectedRoleIds: selectedRoleIds,
            refs: activeRefs.map(function (r) {
              return {
                type: r.type, role: r.role, label: r.label || r.name || '', description: r.description || '',
                name: r.name || '', category: r.category || '', id: r.id || '',
                historyId: r.historyId || '', roleId: r.roleId || '', refId: r.refId || '',
                roleName: r.roleName || '', roleMain: typeof r.roleMain === 'boolean' ? r.roleMain : undefined,
              }
            }),
            recentResult: latest ? { id: latest.id, prompt: latest.prompt || '', model: latest.model || '', files: latest.files || [] } : null,
          }, activeSessionId)
        }, 350)
        return function () { clearTimeout(timer) }
      }, [workspace, effectiveMode, prompt, requirement, style, projectId, aspect, resolution, count, transparent, slots, activeRefs, history, activeSessionId, contextReady])

      const updateRequirement = useStableCallback(function (value) {
        setRequirementEdits(function (prev) { return Object.assign({}, prev, { [effectiveMode]: value }) })
      })

      const resetRequirement = useStableCallback(function () {
        setRequirementEdits(function (prev) {
          if (!Object.prototype.hasOwnProperty.call(prev, effectiveMode)) return prev
          const next = Object.assign({}, prev)
          delete next[effectiveMode]
          return next
        })
      })

      function restoreRolePlan(modeId, opts) {
        const o = opts || {}
        const targetMode = modeId || effectiveMode
        const saved = rolePlansRef.current && rolePlansRef.current[targetMode]
        if (!saved || !saved.length) {
          if (!o.silent) showToast('当前模式没有保存的角色参考方案', 'info')
          return null
        }
        const prevSlots = slotsRef.current || slots
        const def = targetMode === effectiveMode ? modeDef : findModeDef(modes, targetMode)
        const next = applyRolePlanToSlots(prevSlots, saved, roles, def, maxRefs)
        const wanted = saved.reduce(function (n, entry) { return n + (Array.isArray(entry.refIds) ? entry.refIds.length : 0) }, 0)
        const applied = SLOT_ORDER.reduce(function (n, s) {
          return n + (next[s] || []).filter(function (x) { return x && x.type === 'role' }).length
        }, 0)
        slotsRef.current = next
        setSlots(next)
        saveRolePlanForMode(targetMode, next)
        const list = def.slots || []
        const reqs = def.required || []
        const missing = reqs.find(function (s) { return !(next[s] && next[s].length) })
        setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || 'extra')
        if (!o.silent) {
          if (applied > 0) {
            showToast('已恢复上次角色参考方案（' + applied + ' 张' + (applied < wanted ? '，已跳过失效角色 / 参考图' : '') + '）', 'success')
          } else {
            showToast('上次角色参考方案里的角色或参考图已失效', 'info')
          }
        }
        return next
      }

      function saveRolePlanForMode(modeId, nextSlots) {
        const plans = Object.assign({}, rolePlansRef.current || {})
        const plan = captureRolePlanFromSlots(nextSlots)
        if (plan.length) plans[modeId] = plan
        else delete plans[modeId]
        rolePlansRef.current = plans
        writeStoredRolePlans(activeSessionId, plans)
      }

      function commitRoleSlots(updater, modeId) {
        const prev = slotsRef.current || slots
        const next = updater(prev)
        if (!next || next === prev) return prev
        slotsRef.current = next
        setSlots(next)
        saveRolePlanForMode(modeId || effectiveMode, next)
        return next
      }

      function applySelectedRoleIds(ids) {
        if (!roles || !roles.length) return
        const prev = slotsRef.current || slots
        let next = {}
        SLOT_ORDER.forEach(function (s) {
          next[s] = (prev[s] || []).filter(function (x) { return !x || x.type !== 'role' })
        })
        const wanted = Array.isArray(ids) ? ids : []
        for (let i = 0; i < wanted.length; i++) {
          const role = roles.find(function (r) { return r.id === wanted[i] })
          if (!role) continue
          const available = Math.max(0, maxRefs - countRefsInSlots(next))
          if (available <= 0) break
          let picks = smartRoleRefsClient(role, effectiveMode)
          if (!picks.length) continue
          picks = picks.slice(0, available)
          const slot = roleSlotOf(role.id, next)
          const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, slot) })
          next = normalizeRoleMainInSlots(insertRoleItemsInSlots(next, role.id, slot, items))
        }
        commitRoleSlots(function () { return next })
      }

      function applyAgentDraft(ctx) {
        if (!ctx || typeof ctx !== 'object') return
        const nextMode = ctx.mode && FALLBACK_MODES[ctx.mode] ? ctx.mode : effectiveMode
        if (nextMode !== effectiveMode) {
          setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
          setEditKind('edit')
          setMode(nextMode)
        }
        if (typeof ctx.prompt === 'string') setPrompt(ctx.prompt)
        if (typeof ctx.requirement === 'string') {
          setRequirementEdits(function (prev) { return Object.assign({}, prev, { [nextMode]: ctx.requirement }) })
        }
        if (typeof ctx.style === 'string') setStyle(ctx.style)
        if (ctx.aspect && aspects.indexOf(ctx.aspect) >= 0) setAspect(ctx.aspect)
        if (ctx.resolution && resolutions.indexOf(ctx.resolution) >= 0) setResolution(ctx.resolution)
        if (Number(ctx.count) > 0) setCount(Math.max(1, Math.min(4, Number(ctx.count))))
        if (typeof ctx.transparent === 'boolean') setTransparent(ctx.transparent)
        if (typeof ctx.projectId === 'string') setProjectId(ctx.projectId)
        if (Array.isArray(ctx.selectedRoleIds)) applySelectedRoleIds(ctx.selectedRoleIds)
        showToast('DSH Agent 已更新工作台草稿，请确认后生成', 'info')
      }

      function prepareRoleSlotsForMode(modeId, def, prevSlots) {
        if (!roles || !roles.length) return prevSlots
        const currentPlan = captureRolePlanFromSlots(prevSlots)
        const saved = rolePlansRef.current && rolePlansRef.current[modeId]
        let plan = Array.isArray(saved) && saved.length ? saved : null
        if (!plan) {
          if (!currentPlan.length) return prevSlots
          plan = buildSmartRolePlanFromSlots(prevSlots, roles, modeId)
        }
        if (!plan || !plan.length) return prevSlots
        let next = applyRolePlanToSlots(prevSlots, plan, roles, def, maxRefs)
        const hasRole = SLOT_ORDER.some(function (s) {
          return (next[s] || []).some(function (x) { return x && x.type === 'role' })
        })
        if (!hasRole && currentPlan.length) {
          const fallback = buildSmartRolePlanFromSlots(prevSlots, roles, modeId)
          if (fallback.length) next = applyRolePlanToSlots(prevSlots, fallback, roles, def, maxRefs)
        }
        return next
      }

      function switchMode(nextId) {
        if (nextId === mode) {
          if (nextId === 'edit' && editKind !== 'edit') {
            const prevSlots = slotsRef.current || slots
            saveRolePlanForMode(effectiveMode, prevSlots)
            const editDef = findModeDef(modes, 'edit')
            const nextSlots = prepareRoleSlotsForMode('edit', editDef, prevSlots)
            setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
            setEditKind('edit')
            setPrompt(drafts.edit !== undefined ? drafts.edit : (editDef.prompt || ''))
            setStyle('')
            if (nextSlots !== prevSlots) {
              slotsRef.current = nextSlots
              setSlots(nextSlots)
              saveRolePlanForMode('edit', nextSlots)
            }
            const list = editDef.slots || []
            const reqs = editDef.required || []
            const missing = reqs.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
            setTargetSlot(missing || (editDef.requiredAny || [])[0] || list[0] || 'extra')
          }
          return
        }
        const prevSlots = slotsRef.current || slots
        saveRolePlanForMode(effectiveMode, prevSlots)
        setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
        const def = findModeDef(modes, nextId)
        const nextSlots = prepareRoleSlotsForMode(nextId, def, prevSlots)
        if (nextSlots !== prevSlots) {
          slotsRef.current = nextSlots
          setSlots(nextSlots)
          saveRolePlanForMode(nextId, nextSlots)
        }
        setEditKind('edit')
        setMode(nextId)
        setPrompt(drafts[nextId] !== undefined ? drafts[nextId] : (def.prompt || ''))
        setStyle('')
        const list = def.slots || []
        const reqs = def.required || []
        const missing = reqs.find(function (s) { return !(nextSlots[s] && nextSlots[s].length) })
        setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || 'extra')
      }

      function switchEditKind(nextKind) {
        if (nextKind === editKind) return
        const prevSlots = slotsRef.current || slots
        saveRolePlanForMode(effectiveMode, prevSlots)
        const nextMode = nextKind === 'style' ? 'style' : 'edit'
        const nextDef = findModeDef(modes, nextMode)
        const nextSlots = prepareRoleSlotsForMode(nextMode, nextDef, prevSlots)
        if (nextSlots !== prevSlots) {
          slotsRef.current = nextSlots
          setSlots(nextSlots)
          saveRolePlanForMode(nextMode, nextSlots)
        }
        setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
        setEditKind(nextKind)
        setPrompt(drafts[nextMode] !== undefined ? drafts[nextMode] : (nextDef.prompt || ''))
        setStyle('')
      }

      function addRef(slot, ref) {
        const def = modeDef
        const list = def.slots || []
        const safeSlot = list.indexOf(slot) >= 0 ? slot : (list[0] || 'extra')
        function advanceToMissingRequired(nextSlots) {
          const reqs = def.required || []
          for (let i = 0; i < reqs.length; i++) {
            if (!(nextSlots[reqs[i]] && nextSlots[reqs[i]].length)) {
              const nextTarget = reqs[i]
              setTimeout(function () { setTargetSlot(nextTarget) }, 0)
              break
            }
          }
          return nextSlots
        }
        setSlots(function (prev) {
          if (safeSlot === 'base') {
            const next = Object.assign({}, prev)
            const old = (prev.base || [])[0]
            if (old && old.type === 'role' && ref.type !== 'role' && list.indexOf('character') >= 0) {
              next.character = [Object.assign({}, old, { role: 'character' })]
            }
            next.base = [Object.assign({}, ref, { role: 'base' })]
            return advanceToMissingRequired(next)
          }
          const current = prev[safeSlot] || []
          const existing = current.findIndex(function (x) { return x.uid === ref.uid })
          if (existing >= 0) {
            const next = current.slice()
            next.splice(existing, 1)
            return Object.assign({}, prev, { [safeSlot]: next })
          }
          const total = activeRefsOf(prev, def).length
          if (total >= maxRefs) {
            setTimeout(function () { showToast('参考图最多 ' + maxRefs + ' 张', 'error') }, 0)
            return prev
          }
          return advanceToMissingRequired(Object.assign({}, prev, { [safeSlot]: current.concat([Object.assign({}, ref, { role: safeSlot })]) }))
        })
      }

      function removeRef(slot, uid) {
        setSlots(function (prev) {
          const current = prev[slot] || []
          return Object.assign({}, prev, { [slot]: current.filter(function (x) { return x.uid !== uid }) })
        })
      }

      function roleRefsForSlots(role, slot, modeId) {
        if (!role) return []
        const picks = smartRoleRefsClient(role, modeId || effectiveMode)
        return picks.slice(0, Math.max(1, maxRefs || 10)).map(function (ref) {
          return roleRefToSlotItem(role, ref, slot)
        })
      }

      function roleSlotOf(roleId, slotMap) {
        const map = slotMap || slotsRef.current || slots
        const list = modeDef.slots || []
        for (let i = 0; i < SLOT_ORDER.length; i++) {
          const slot = SLOT_ORDER[i]
          if (list.indexOf(slot) < 0) continue
          if ((map[slot] || []).some(function (r) { return r && r.type === 'role' && r.roleId === roleId })) return slot
        }
        if (list.indexOf('character') >= 0) return 'character'
        return (targetSlot && list.indexOf(targetSlot) >= 0) ? targetSlot : (list[0] || 'extra')
      }

      function roleAssociated(slotMap, roleId) {
        return SLOT_ORDER.some(function (s) {
          return (slotMap[s] || []).some(function (x) { return x && x.type === 'role' && x.roleId === roleId })
        })
      }

      function countRefsInSlots(slotMap) {
        return SLOT_ORDER.reduce(function (n, s) { return n + ((slotMap[s] || []).length) }, 0)
      }

      function toggleRoleRef(roleId, ref) {
        const role = (roles || []).find(function (r) { return r.id === roleId })
        if (!role || !ref || !ref.id) return
        const prev = slotsRef.current || slots
        const exists = SLOT_ORDER.some(function (s) {
          return (prev[s] || []).some(function (x) { return x && x.type === 'role' && x.roleId === roleId && x.refId === ref.id })
        })
        if (exists) {
          const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ref.id))
          const still = roleAssociated(next, roleId)
          commitRoleSlots(function () { return next })
          if (!still) showToast('已取消角色「' + role.name + '」的关联（角色资产仍保留）', 'info')
          return
        }
        if (countRefsInSlots(prev) >= maxRefs) {
          showToast('参考图最多 ' + maxRefs + ' 张，请先移除其他参考或关闭部分勾选', 'error')
          return
        }
        const slot = roleSlotOf(roleId, prev)
        const item = roleRefToSlotItem(role, ref, slot)
        const next = normalizeRoleMainInSlots(appendRoleItemToSlots(prev, roleId, slot, item))
        commitRoleSlots(function () { return next })
      }

      function applyRoleSelection(roleId, selection) {
        const role = (roles || []).find(function (r) { return r.id === roleId })
        if (!role) return
        const prev = slotsRef.current || slots
        const slot = roleSlotOf(roleId, prev)
        const all = sortedRoleRefsClient(role)
        if (!all.length) return
        let chosen = selection === 'all' ? all.slice() : smartRoleRefsClient(role, modeDef.id || effectiveMode)
        const currentRoleTotal = SLOT_ORDER.reduce(function (n, s) {
          return n + (prev[s] || []).filter(function (x) { return x && x.type === 'role' && x.roleId === roleId }).length
        }, 0)
        const total = countRefsInSlots(prev)
        const available = Math.max(0, maxRefs - (total - currentRoleTotal))
        if (available <= 0) {
          showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
          return
        }
        let truncated = false
        if (chosen.length > available) {
          chosen = chosen.slice(0, available)
          truncated = true
        }
        if (!chosen.length) return
        const items = chosen.map(function (ref) { return roleRefToSlotItem(role, ref, slot) })
        const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, slot, items))
        commitRoleSlots(function () { return next })
        if (selection === 'smart') showToast('已重置为智能推荐：启用 ' + items.length + ' / ' + all.length + ' 张角色参考', 'success')
        else showToast((truncated ? '受参考图上限限制，' : '') + '已启用 ' + items.length + ' / ' + all.length + ' 张角色参考', 'success')
      }

      function setPrimaryRole(roleId) {
        const role = (roles || []).find(function (r) { return r.id === roleId })
        const prev = slotsRef.current || slots
        if (!role || !roleAssociated(prev, roleId)) return
        const next = promoteRoleInSlots(prev, roleId, roleSlotOf(roleId, prev))
        commitRoleSlots(function () { return next })
        showToast('已把角色「' + role.name + '」设为主角', 'success')
      }

      function removeRole(roleId) {
        const role = (roles || []).find(function (r) { return r.id === roleId })
        const prev = slotsRef.current || slots
        const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ''))
        commitRoleSlots(function () { return next })
        showToast('已取消' + (role && role.name ? '角色「' + role.name + '」' : '角色') + '关联，角色库资产不受影响', 'info')
      }

      function selectRoleForMode(roleId) {
        if (!roleId) return
        const role = (roles || []).find(function (r) { return r.id === roleId })
        if (!role) return
        const prev = slotsRef.current || slots
        if (roleAssociated(prev, roleId)) {
          showToast('角色「' + role.name + '」已在当前参考中，可在角色卡中调整参考图', 'info')
          return
        }
        const total = countRefsInSlots(prev)
        const available = Math.max(0, maxRefs - total)
        if (available <= 0) {
          showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
          return
        }
        const roleSlot = roleSlotOf(roleId, prev)
        let picks = smartRoleRefsClient(role, modeDef.id || effectiveMode)
        const totalCount = Number(role.refsCount || (Array.isArray(role.refs) ? role.refs.length : picks.length)) || picks.length
        if (!picks.length) {
          showToast('角色「' + role.name + '」还没有参考图：先在角色库生成或上传参考图', 'error')
          return
        }
        let truncated = false
        if (picks.length > available) {
          picks = picks.slice(0, available)
          truncated = true
        }
        if (!picks.length) return
        const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, roleSlot) })
        const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, roleSlot, items))
        commitRoleSlots(function () { return next })
        setTargetSlot(roleSlot)
        showToast('已关联角色「' + role.name + '」，默认启用 ' + items.length + ' / ' + totalCount + ' 张' + (truncated ? '（受参考图上限限制）' : '') + '；可在角色卡中切换或继续添加角色', 'success')
      }

      function pickHistoryEntry(record, index) {
        if (!record || !record.files || !record.files[index]) {
          showToast('这条生成结果没有可用图片', 'error')
          return
        }
        const prompt = String(record.prompt || '').trim()
        const ref = {
          uid: 'history:' + record.id + ':' + index,
          type: 'history',
          historyId: record.id,
          index: index,
          name: prompt ? (prompt.length > 26 ? prompt.slice(0, 26) + '…' : prompt) : ('生成结果 ' + (index + 1)),
          label: '生成结果 ' + (index + 1),
          description: prompt,
          path: historyImagePath(record.id, index),
        }
        addRef(targetSlot, ref)
        showToast('已加入「' + slotLabel(targetSlot) + '」槽位', 'success')
      }

      function markLibraryUsed(category, id) {
        if (!category || !id) return
        apiPost('/library/' + encodeURIComponent(category) + '/' + encodeURIComponent(id) + '/use', {}).catch(function () { /* 使用记录不影响主流程 */ })
      }

      function pickEntry(entry) {
        const slot = targetSlot
        const ref = {
          uid: 'library:' + entry.category + ':' + entry.id,
          type: 'library',
          category: entry.category,
          id: entry.id,
          file: entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '',
          name: entry.name,
          label: entry.name,
          description: entry.description || '',
          path: libraryPath(entry),
        }
        addRef(slot, ref)
        markLibraryUsed(entry.category, entry.id)
      }

      function useLibraryEntry(entry) {
        if (!entry) return
        const uid = 'library:' + entry.category + ':' + entry.id
        const current = slots[targetSlot] || []
        if (current.some(function (r) { return r.uid === uid })) {
          markLibraryUsed(entry.category, entry.id)
          setWorkspace('create')
          showToast('该素材已在「' + slotLabel(targetSlot) + '」槽位', 'info')
          return
        }
        pickEntry(entry)
        setWorkspace('create')
        showToast('已加入「' + slotLabel(targetSlot) + '」槽位', 'success')
      }

      async function pickGallery(item, dataUrl, fileName) {
        try {
          const r = await apiPost('/upload-ref', { name: fileName, dataUrl: dataUrl })
          const slot = targetSlot
          const ref = {
            uid: 'upload:' + r.ref.id,
            type: 'upload',
            tmpId: r.ref.id,
            name: item.title || fileName,
            label: item.title || '在线参考',
            description: galRefDescription(item),
            path: r.ref.urlPath,
            online: true,
          }
          addRef(slot, ref)
          showToast('已加入「' + slotLabel(slot) + '」槽位（在线参考仅作临时使用）', 'success')
        } catch (e) {
          showToast('添加在线参考失败：' + String(e.message || e), 'error')
        }
      }

      function startFillChat(pending) {
        if (!pending || (!String(pending.text || '').trim() && !(pending.fileSpecs && pending.fileSpecs.length))) {
          showToast('先填写提示词或添加参考图', 'error')
          return
        }
        if (typeof openConversation !== 'function') {
          showToast('当前环境无法切换对话面板，请手动复制提示词', 'error')
          return
        }
        requestFillChat(pending, openConversation)
      }

      function fillCurrentToChat() {
        const specs = activeRefs.filter(function (r) { return r.path }).map(function (r, i) {
          return { path: r.path, name: (r.role || 'ref') + '-' + (i + 1) + '-' + (r.name || 'image') }
        })
        const text = (composition && composition.fullPrompt) || prompt || ''
        startFillChat({ text: text, fileSpecs: specs })
      }

      function fillRecordToChat(record) {
        if (!record) return
        const specs = record.files && record.files[0]
          ? [{ path: historyImagePath(record.id, 0), name: 'result-' + String(record.id).slice(-8) }]
          : []
        const text = record.fullPrompt || record.apiPrompt || record.prompt || ''
        startFillChat({ text: text, fileSpecs: specs })
      }

      async function uploadFiles(files, forcedSlot) {
        const list = files || []
        if (!list.length) return
        const slot = forcedSlot || targetSlot
        setUploading(true)
        let added = 0
        try {
          for (let i = 0; i < list.length; i++) {
            const file = list[i]
            if (!/^image\//.test(file.type)) { showToast('只支持图片文件', 'error'); continue }
            if (file.size > 30 * 1024 * 1024) { showToast('单张图片不能超过 30MB：' + file.name, 'error'); continue }
            try {
              const dataUrl = await prepareReferenceDataUrl(file)
              const r = await apiPost('/upload-ref', { name: file.name, dataUrl: dataUrl })
              const ref = {
                uid: 'upload:' + r.ref.id,
                type: 'upload',
                tmpId: r.ref.id,
                name: r.ref.name,
                label: r.ref.name,
                path: r.ref.urlPath,
              }
              addRef(slot, ref)
              added++
            } catch (e) {
              showToast('上传失败：' + String(e.message || e), 'error')
            }
          }
          if (added) showToast('已添加 ' + added + ' 张参考图到「' + slotLabel(slot) + '」', 'success')
        } finally { setUploading(false) }
      }

      async function generate() {
        if (job && (job.status === 'running' || job.status === 'submitting')) return
        const validation = composition && composition.validation
        if (!validation || !validation.ok) {
          showToast((validation && validation.errors && validation.errors[0]) || '请先补全提示词与必填参考图', 'error')
          return
        }
        const payload = {
          sessionId: activeSessionId,
          mode: effectiveMode,
          prompt: prompt,
          requirement: requirement,
          style: style,
          projectId: projectId,
          aspect: aspect,
          resolution: resolution,
          count: count,
          background: transparent ? 'transparent' : (defaults.background || 'opaque'),
          watermark: defaults.watermark !== false,
          refs: activeRefs.map(refPayload),
        }
        setJob({ id: '', status: 'submitting', stage: '准备执行提示词…', items: [], count: count })
        try {
          const previewRes = await apiPost('/workbench/generate/preview', payload)
          if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
          setJob(null)
          genConfirm.open({
            title: '确认本次生成',
            subtitle: '请核对将发送给模型的提示词与参数，确认后才会提交任务',
            preview: previewRes.preview,
            confirmToken: previewRes.confirmToken,
            confirmLabel: payload.count > 1 ? '确认并生成 ' + payload.count + ' 张' : '确认并生成',
            onCancel: function () { setJob(null); taskStore.set('create', null) },
            onConfirm: async function (token) {
              setJob({ id: '', status: 'submitting', stage: '提交任务…', items: [], count: payload.count })
              try {
                const r = await apiPost('/workbench/generate', Object.assign({}, payload, { confirmToken: token }))
                if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
                writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: payload.count, savedAt: Date.now() })
                const nextJob = { id: r.jobId, status: 'running', stage: '准备中…', items: [], count: payload.count }
                setJob(nextJob)
                taskStore.set('create', { id: r.jobId, status: 'running', stage: '准备中…', count: payload.count, sessionId: activeSessionId })
              } catch (e) {
                setJob(null)
                taskStore.set('create', null)
                throw e
              }
            },
          })
        } catch (e) {
          setJob(null)
          taskStore.set('create', null)
          showToast('准备生成失败：' + String(e.message || e), 'error')
        }
      }

      async function cancel() {
        if (!job || !job.id) return
        try {
          await apiPost('/job/cancel', { id: job.id })
          showToast('已请求取消', 'info')
        } catch (e) { showToast(String(e.message || e), 'error') }
      }

      // 恢复上次未完成的任务（刷新页面 / 关闭面板后重新打开）
      useEffect(function () {
        const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId))
        if (saved && saved.jobId) {
          const restored = { id: saved.jobId, status: 'running', stage: '恢复进度…', items: [], count: saved.count || 1 }
          setJob(restored)
          taskStore.set('create', { id: saved.jobId, status: 'running', stage: '恢复进度…', count: saved.count || 1, sessionId: activeSessionId })
        }
        const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId))
        if (savedRole && savedRole.jobId) {
          taskStore.set('role', {
            id: savedRole.jobId, kind: savedRole.kind, roleId: savedRole.roleId || '',
            status: 'running', stage: '角色任务进行中…',
          })
        }
      }, [activeSessionId])

      // 轮询任务：404/连续失败停止并收敛，卸载或切走时静默停止。
      useEffect(function () {
        if (!job || !job.id || job.status !== 'running') return
        let alive = true
        let timer = null
        let failures = 0
        async function tick() {
          let j
          try {
            j = await apiGet('/job?id=' + encodeURIComponent(job.id))
            failures = 0
          } catch (e) {
            if (!alive || isAbortError(e)) return false
            failures++
            if (e && e.status === 404) {
              writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null)
              taskStore.set('create', null)
              setJob(null)
              refreshHistory()
              const f = historyFilterRef.current || {}
              if (f.query || f.favorite) refreshRecentHistory()
              showToast('任务不存在（可能已过期）', 'error')
              return false
            }
            if (failures >= 5) {
              taskStore.set('create', null)
              setJob(function (prev) { return prev ? Object.assign({}, prev, { stage: '查询任务状态失败，请稍后刷新' }) : prev })
              showToast('查询任务失败：' + String(e.message || e), 'error')
              return false
            }
            return true
          }
          if (!alive) return false
          setJob(j)
          taskStore.set('create', { id: j.id, status: j.status, stage: j.stage || '', count: j.count, sessionId: j.sessionId || activeSessionId })
          if (j.status !== 'running') {
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null)
            taskStore.set('create', null)
            refreshHistory()
            const f = historyFilterRef.current || {}
            if (f.query || f.favorite) refreshRecentHistory()
            if (j.status === 'done' && activeShotId && projectId) {
              const hit = Array.isArray(j.items) ? j.items.find(function (it) { return it && it.historyId }) : null
              const hid = hit && hit.historyId ? String(hit.historyId) : ''
              if (hid) {
                apiPut('/projects/' + encodeURIComponent(projectId) + '/shots/' + encodeURIComponent(activeShotId), { historyId: hid, status: 'done' })
                  .then(function (r) {
                    if (r && r.project) {
                      setProjects(function (prev) { return prev.map(function (p) { return p.id === r.project.id ? r.project : p }) })
                      showToast('生成结果已回填到分镜镜头', 'success')
                    }
                  }).catch(function () { /* 回填失败不影响生成结果 */ })
              }
              setActiveShotId('')
            }
            if (j.status === 'done') {
              const failedCount = Number(j.failed) || 0
              const cancelledCount = Number(j.cancelled) || 0
              if (failedCount > 0) showToast('生成完成，' + failedCount + ' 张失败：' + (j.error || ''), 'info')
              else if (cancelledCount > 0) showToast('生成完成，' + cancelledCount + ' 张已取消', 'info')
              else showToast('生成完成', 'success')
            } else if (j.status === 'cancelled') showToast('任务已取消', 'info')
            else showToast(j.error || '生成失败', 'error')
            return false
          }
          return true
        }
        async function loop() {
          if (!alive) return
          const cont = await tick()
          if (!alive || !cont) return
          const delay = failures > 0 ? Math.min(5000, 700 * Math.pow(2, failures - 1)) : 700
          timer = setTimeout(loop, delay)
        }
        loop()
        return function () { alive = false; clearTimeout(timer) }
      }, [job && job.id, job && job.status, refreshHistory, refreshRecentHistory, showToast, activeSessionId, activeShotId, projectId])

      function reuseRecord(record) {
        if (!record || !record.files || !record.files[0]) return
        if (mode !== 'edit' || editKind !== 'edit') {
          setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
          const def = findModeDef(modes, 'edit')
          setEditKind('edit')
          setMode('edit')
          setPrompt(drafts.edit !== undefined ? drafts.edit : (def.prompt || ''))
          setStyle('')
        }
        const ref = {
          uid: 'history:' + record.id + ':0',
          type: 'history',
          historyId: record.id,
          index: 0,
          name: '上一轮生成结果',
          label: '上一轮结果',
          path: historyImagePath(record.id, 0),
        }
        setSlots(function (prev) { return Object.assign({}, prev, { base: [Object.assign({}, ref, { role: 'base' })] }) })
        setTargetSlot('base')
        showToast('已放入「原图」槽位，可以继续修改', 'success')
      }

      function patchHistoryRecord(id, patch) {
        setHistoryView(function (prev) { return prev.map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x }) })
        setHistory(function (prev) { return prev.map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x }) })
      }

      async function runImageReview(record, force) {
        if (!record) return
        if (!force && record.review) {
          setReviewState({ record: record, busy: false, result: record.review, error: '' })
          return
        }
        setReviewState({ record: record, busy: true, result: record.review || null, error: '' })
        try {
          const roleGroups = roleUsageOfRecord(record)
          const main = roleGroups.find(function (g) { return g.main }) || roleGroups[0]
          const r = await apiPost('/history/' + encodeURIComponent(record.id) + '/review', {
            roleId: main && main.roleId ? main.roleId : '',
            projectId: projectId || '',
          })
          const review = r && r.review
          if (review) patchHistoryRecord(record.id, { review: review })
          setReviewState({ record: Object.assign({}, record, review ? { review: review } : {}), busy: false, result: review, error: '' })
          showToast('AI 评图完成', 'success')
        } catch (e) {
          setReviewState(function (prev) { return prev ? Object.assign({}, prev, { busy: false, error: String((e && e.message) || e) }) : prev })
        }
      }

      function openImageReview(record) {
        if (!record) return
        if (record.review) {
          setReviewState({ record: record, busy: false, result: record.review, error: '' })
          return
        }
        runImageReview(record, true)
      }

      function applyReviewPrompt(text) {
        const next = String(text || '').trim()
        if (!next) return
        setPrompt(next)
        setReviewState(null)
        setWorkspace('create')
        showToast('已把 AI 建议提示词填入工作台，可继续编辑后生成', 'success')
      }

      function sourceOfRef(ref) {
        const r = ref || {}
        if (r.type === 'upload' || r.tmpId) return { tmpId: r.tmpId, name: r.name || r.label || '参考图' }
        if (r.type === 'library') return { category: r.category, id: r.id, file: r.file || '', name: r.name || r.label || '参考图' }
        if (r.type === 'history') return { historyId: r.historyId, index: r.index || 0, name: r.name || r.label || '生成结果' }
        if (r.type === 'role') return { roleId: r.roleId, refId: r.refId, name: r.name || r.label || '角色参考' }
        if (r.dataUrl) return { dataUrl: r.dataUrl, name: r.name || r.label || '参考图' }
        return null
      }

      async function runReferenceAnalyze(ref) {
        if (!ref) return
        const source = sourceOfRef(ref)
        if (!source) { showToast('这个参考图来源暂不支持 AI 理解', 'error'); return }
        setRefAnalyzeState({ ref: ref, busy: true, result: null, error: '', saving: false })
        try {
          const r = await apiPost('/reference/analyze', {
            source: source,
            prompt: prompt,
            mode: effectiveMode,
            projectId: projectId || '',
            name: ref.name || ref.label || '',
          })
          setRefAnalyzeState(function (prev) {
            if (!prev || prev.ref !== ref) return prev
            return Object.assign({}, prev, { busy: false, result: r.analysis, error: '' })
          })
        } catch (e) {
          setRefAnalyzeState(function (prev) {
            if (!prev || prev.ref !== ref) return prev
            return Object.assign({}, prev, { busy: false, error: String((e && e.message) || e) })
          })
        }
      }

      function applyRefAnalysisPrompt(analysis) {
        if (!analysis || !analysis.suggestedPrompt) return
        setPrompt(analysis.suggestedPrompt)
        setRefAnalyzeState(null)
        setWorkspace('create')
        showToast('已将参考图分析结果填入提示词', 'success')
      }

      function applyRefAnalysisSettings(analysis) {
        if (!analysis) return
        if (analysis.suggestedMode && FALLBACK_MODES[analysis.suggestedMode]) switchMode(analysis.suggestedMode)
        if (analysis.suggestedStyle) setStyle(analysis.suggestedStyle)
        if (analysis.suggestedSlot && SLOT_ORDER.indexOf(analysis.suggestedSlot) >= 0) setTargetSlot(analysis.suggestedSlot)
        setRefAnalyzeState(null)
        showToast('已应用参考图建议的模式 / 画风 / 槽位', 'success')
      }

      async function saveRefAnalysisAsset(saveAs) {
        const stateNow = refAnalyzeState
        if (!stateNow || !stateNow.ref || !saveAs) return
        const source = sourceOfRef(stateNow.ref)
        if (!source) return
        setRefAnalyzeState(function (prev) { return prev ? Object.assign({}, prev, { saving: true }) : prev })
        try {
          const r = await apiPost('/reference/save-asset', {
            source: source,
            category: saveAs.category,
            name: saveAs.name,
            description: saveAs.description,
            tags: stateNow.result && stateNow.result.tags,
          })
          setRefAnalyzeState(function (prev) { return prev ? Object.assign({}, prev, { saving: false }) : prev })
          refreshLibrary()
          showToast('已保存到素材库：' + ((r && r.entry && r.entry.name) || saveAs.name || ''), 'success')
        } catch (e) {
          setRefAnalyzeState(function (prev) { return prev ? Object.assign({}, prev, { saving: false, error: String((e && e.message) || e) }) : prev })
          showToast('保存素材失败：' + String((e && e.message) || e), 'error')
        }
      }

      function selectProject(id) {
        setProjectId(id || '')
      }

      function handleProjectsChanged(items, focus) {
        const list = Array.isArray(items) ? items : []
        setProjects(list)
        if (focus) setProjectId(focus.id)
        if (projectId && !list.some(function (p) { return p.id === projectId })) setProjectId('')
      }

      function handleProjectDeleted(id) {
        if (projectId === id) setProjectId('')
        setActiveShotId('')
      }

      function applyProjectShot(project, shot) {
        if (!project || !shot) return
        const targetMode = shot.mode && FALLBACK_MODES[shot.mode] ? shot.mode : 'free'
        if (targetMode !== effectiveMode || (targetMode === 'edit' && editKind !== 'edit')) switchMode(targetMode)
        setPrompt(shot.prompt || shot.description || shot.title || '')
        if (shot.requirement !== undefined) {
          setRequirementEdits(function (prev) { return Object.assign({}, prev, { [targetMode]: shot.requirement || '' }) })
        }
        if (shot.aspect && aspects.indexOf(shot.aspect) >= 0) setAspect(shot.aspect)
        if (shot.resolution && resolutions.indexOf(shot.resolution) >= 0) setResolution(shot.resolution)
        setStyle(shot.style || '')
        setProjectId(project.id)
        setActiveShotId(shot.id)
        setWorkspace('create')
        showToast('已载入镜头「' + (shot.title || '未命名镜头') + '」，生成后会回填到分镜', 'success')
      }

      async function toggleHistoryFavorite(record) {
        if (!record) return
        try {
          const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/favorite', { favorite: !record.favorite })
          const updated = res && res.record
          if (updated) {
            setHistoryView(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
            setHistory(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
            if (historyFavOnly && !updated.favorite) refreshHistory()
          } else {
            refreshHistory()
          }
          showToast(updated && updated.favorite ? '已收藏这条生成记录' : '已取消收藏', 'success')
        } catch (e) {
          showToast('操作失败：' + String(e.message || e), 'error')
        }
      }

      async function deleteHistoryRecord(record) {
        if (!record) return
        try {
          await apiDelete('/history/' + encodeURIComponent(record.id))
          setHistory(function (prev) { return prev.filter(function (x) { return x.id !== record.id }) })
          await refreshHistory()
          showToast('已删除历史记录，图片已移入回收站', 'success')
        } catch (e) {
          showToast('删除失败：' + String(e.message || e), 'error')
        }
      }

      function reuseParams(record) {
        if (!record) return
        const rawMode = record.mode === 'style' ? 'style' : (record.mode || 'free')
        const nextMode = rawMode === 'style' ? 'edit' : (FALLBACK_MODES[rawMode] ? rawMode : 'free')
        setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
        setEditKind(rawMode === 'style' ? 'style' : 'edit')
        setMode(nextMode)
        setPrompt(record.prompt || '')
        setStyle(record.style || '')
        setRequirementEdits(function (prev) {
          const next = Object.assign({}, prev)
          if (record.requirement !== undefined) next[rawMode] = record.requirement || ''
          else delete next[rawMode]
          return next
        })
        if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect)
        if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution)
        setTransparent(record.background === 'transparent' && options.supportsTransparent !== false)
        setWorkspace('create')
        showToast(record.refs && record.refs.length ? '已复用参数；参考图需要重新选择' : '已复用提示词与参数', 'success')
      }

      async function retryHistoryRecord(record) {
        if (!record) return
        if (job && (job.status === 'running' || job.status === 'submitting')) {
          showToast('已有生成任务进行中，请稍候', 'error')
          return
        }
        setJob({ id: '', status: 'submitting', stage: '准备重试提示词…', items: [], count: 1 })
        try {
          const previewRes = await apiPost('/history/' + encodeURIComponent(record.id) + '/retry/preview', { sessionId: activeSessionId })
          if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
          setJob(null)
          genConfirm.open({
            title: '确认重试任务',
            subtitle: '将使用保存的参数与提示词重新生成，请核对本次执行的提示词',
            preview: previewRes.preview,
            confirmToken: previewRes.confirmToken,
            confirmLabel: '确认重试',
            note: '重试会重新调用模型生成 1 张图片，可能产生费用。',
            onCancel: function () { setJob(null); taskStore.set('create', null) },
            onConfirm: async function (token) {
              setJob({ id: '', status: 'submitting', stage: '提交重试任务…', items: [], count: 1 })
              try {
                const r = await apiPost('/history/' + encodeURIComponent(record.id) + '/retry', { confirmToken: token, sessionId: activeSessionId })
                if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
                writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: 1, savedAt: Date.now() })
                setJob({ id: r.jobId, status: 'running', stage: '重试中…', items: [], count: 1 })
                taskStore.set('create', { id: r.jobId, status: 'running', stage: '重试中…', count: 1, sessionId: activeSessionId })
                showToast('已提交重试任务', 'info')
              } catch (e) {
                setJob(null)
                taskStore.set('create', null)
                throw e
              }
            },
          })
        } catch (e) {
          setJob(null)
          taskStore.set('create', null)
          showToast('重试准备失败：' + String((e && e.message) || e), 'error')
        }
      }

      function onSavedConfig(cfg) {
        setState(function (prev) {
          if (!prev) return prev
          const nextId = (cfg && cfg.activeProvider) || prev.providerId
          const desc = (prev.providers || []).find(function (p) { return p.id === nextId }) || {}
          const cap = desc.capabilities || {}
          const fallbackBackgrounds = cap.supportsTransparent === false
            ? ['opaque', 'auto']
            : ['opaque', 'transparent', 'auto']
          const nextOptions = Object.assign({}, prev.options || {}, {
            resolutions: Array.isArray(cap.resolutions) && cap.resolutions.length ? cap.resolutions : RESOLUTIONS,
            aspects: Array.isArray(cap.aspects) && cap.aspects.length ? cap.aspects : ASPECTS,
            outputFormats: Array.isArray(cap.outputFormats) && cap.outputFormats.length ? cap.outputFormats : ['png', 'jpeg'],
            backgrounds: Array.isArray(cap.backgrounds) && cap.backgrounds.length ? cap.backgrounds : fallbackBackgrounds,
            supportsTransparent: cap.supportsTransparent !== false,
            maxRefs: Math.max(1, Math.round(Number(cap.maxRefs) || MAX_REFS)),
            maxImagesPerRequest: Math.max(1, Math.round(Number(cap.maxImagesPerRequest) || 1)),
          })
          return Object.assign({}, prev, { config: cfg, providerId: nextId, options: nextOptions })
        })
      }

      function onStorageSaved() {
        appBlobCache.clear()
        galleryBlobCache.clear()
        loadAll()
      }

      function useRoleInCreate(role) {
        if (!role) return
        const refs = roleRefsForSlots(role, 'character', 'character')
        if (refs.length === 0) {
          showToast('角色还没有参考图：先在角色库添加参考图', 'error')
          return
        }
        const prev = slotsRef.current || slots
        saveRolePlanForMode(effectiveMode, prev)
        let next
        if (roleAssociated(prev, role.id)) {
          next = promoteRoleInSlots(prev, role.id, 'character')
        } else {
          const available = Math.max(0, maxRefs - countRefsInSlots(prev))
          if (available <= 0) {
            showToast('当前参考图已占满 ' + maxRefs + ' 张，请先移除其他参考', 'error')
            return
          }
          const picks = refs.slice(0, available)
          const items = picks.map(function (ref) { return roleRefToSlotItem(role, ref, 'character') })
          next = promoteRoleInSlots(insertRoleItemsInSlots(prev, role.id, 'character', items), role.id, 'character')
        }
        if (mode !== 'character') {
          setDrafts(function (prevDrafts) { return Object.assign({}, prevDrafts, { [mode]: prompt }) })
          const def = findModeDef(modes, 'character')
          setMode('character')
          setEditKind('edit')
          setPrompt(drafts.character !== undefined ? drafts.character : (def.prompt || ''))
          setStyle('')
        }
        slotsRef.current = next
        setSlots(next)
        saveRolePlanForMode('character', next)
        setTargetSlot('character')
        setWorkspace('create')
        showToast('已把角色「' + role.name + '」带入角色出演模式，当前启用 ' + refs.length + ' 张参考图', 'success')
      }

      function downloadHistoryRecord(record) {
        if (!record || !record.files || !record.files[0]) return
        const link = document.createElement('a')
        link.href = historyImagePath(record.id, 0)
        link.download = `dsh-image-${String(record.id).slice(-12)}${resultFileExt(record)}`
        link.rel = 'noopener'
        document.body.appendChild(link)
        link.click()
        link.remove()
      }

      function compareHistoryRecord(record) {
        if (!record) return
        if (!compareA) {
          setCompareA(record)
          showToast('已选择 A，再点另一条结果的「对比」开始对比', 'info')
          return
        }
        if (compareA.id === record.id) {
          setCompareA(null)
          showToast('已取消对比选择', 'info')
          return
        }
        setCompareB(record)
      }

      function closeCompare() {
        setCompareA(null)
        setCompareB(null)
      }

      function handleAssetSaved() {
        refreshLibrary()
      }

      function handleRoleRefSaved(role) {
        if (role) applyRoleMutation({ role: role })
      }

      async function adoptHistoryBaseline(record, roleId, defaults) {
        if (!record || !roleId || baselineBusyRef.current) return
        baselineBusyRef.current = true
        try {
          const d = defaults || baselineDefaultsForRecord(record)
          const label = String(d.label || '基准参考').slice(0, 80)
          const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/refs/from-history', {
            historyId: record.id,
            index: 0,
            name: label,
            label: label,
            refRole: d.refRole || '参考图',
            primary: true,
            source: 'history',
            note: '从生成结果采纳为角色基准',
          })
          if (res && res.role) {
            applyRoleMutation({ role: res.role })
            showToast('已设为角色「' + (res.role.name || '') + '」的新基准', 'success')
          }
        } catch (e) {
          showToast('设为角色基准失败：' + String((e && e.message) || e), 'error')
        } finally { baselineBusyRef.current = false }
      }

      function setHistoryAsBaseline(record) {
        if (!record) return
        const groups = roleUsageOfRecord(record)
        const mainGroup = groups.find(function (g) { return g.main }) || groups[0]
        const defaults = baselineDefaultsForRecord(record)
        if (groups.length === 1 && mainGroup && mainGroup.roleId) {
          adoptHistoryBaseline(record, mainGroup.roleId, defaults)
          return
        }
        setRoleRefTarget({
          record: record,
          mode: 'baseline',
          defaultRoleId: mainGroup && mainGroup.roleId,
          defaultRefRole: defaults.refRole,
          defaultLabel: defaults.label,
        })
      }

      function applyTemplate(tpl) {
        if (!tpl) return
        const rawMode = tpl.mode === 'style' ? 'style' : (tpl.mode || 'free')
        const nextMode = rawMode === 'style' ? 'edit' : (FALLBACK_MODES[rawMode] ? rawMode : 'free')
        setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
        setEditKind(rawMode === 'style' ? 'style' : 'edit')
        setMode(nextMode)
        setPrompt(tpl.prompt || '')
        setStyle(tpl.style || '')
        if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect)
        if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution)
        setWorkspace('create')
        showToast('已应用模板「' + (tpl.name || '未命名模板') + '」', 'success')
      }

      function openSaveTemplate() {
        if (!String(prompt || '').trim()) {
          showToast('先填写提示词再保存模板', 'error')
          return
        }
        setTemplateDraft({
          name: String(prompt || '').trim().slice(0, 30),
          mode: effectiveMode,
          prompt: String(prompt || '').trim(),
          style: style || '',
          aspect: aspect || '',
          resolution: resolution || '',
        })
      }

      async function saveTemplateDraft(draft) {
        try {
          const r = await apiPost('/templates', draft)
          if (r && Array.isArray(r.items)) setTemplates(r.items)
          else if (r && r.template) setTemplates(function (prev) { return [r.template].concat(prev) })
          showToast('提示词模板已保存', 'success')
        } catch (e) {
          showToast('保存模板失败：' + String((e && e.message) || e), 'error')
          throw e
        }
      }

      async function toggleTemplateFavorite(tpl) {
        if (!tpl) return
        try {
          const r = await apiPost('/templates/' + encodeURIComponent(tpl.id) + '/favorite', { favorite: !tpl.favorite })
          if (r && Array.isArray(r.items)) setTemplates(r.items)
          else setTemplates(function (prev) { return prev.map(function (x) { return x.id === tpl.id ? Object.assign({}, x, { favorite: !tpl.favorite }) : x }) })
          showToast(tpl.favorite ? '已取消收藏模板' : '已收藏模板', 'success')
        } catch (e) { showToast('收藏模板失败：' + String((e && e.message) || e), 'error') }
      }

      async function deleteTemplate(tpl) {
        if (!tpl) return
        try {
          const r = await apiDelete('/templates/' + encodeURIComponent(tpl.id))
          if (r && Array.isArray(r.items)) setTemplates(r.items)
          else setTemplates(function (prev) { return prev.filter(function (x) { return x.id !== tpl.id }) })
          showToast('已删除模板「' + (tpl.name || '未命名模板') + '」', 'success')
        } catch (e) { showToast('删除模板失败：' + String((e && e.message) || e), 'error') }
      }

      async function cancelTaskJob(job) {
        if (!job || !job.id || taskCancelBusy) return
        setTaskCancelBusy(job.id)
        try {
          const r = await apiPost('/job/cancel', { id: job.id })
          if (r && r.ok) showToast('已请求取消任务', 'info')
          else showToast('任务已结束或无法取消', 'info')
          const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId))
          if (savedRole && savedRole.jobId === job.id) {
            writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId), null)
            taskStore.set('role', null)
          }
          refreshJobs()
        } catch (e) {
          showToast('取消失败：' + String((e && e.message) || e), 'error')
        } finally { setTaskCancelBusy('') }
      }

      function openJobWorkspace(job) {
        if (job && job.kind === 'asset-extract') {
          if (workspace === 'assets') stableRefreshAssetLists()
          setWorkspace('assets')
          return
        }
        const isRole = !!(job && (job.kind === 'role-generate' || job.kind === 'role-consistency' || job.kind === 'role'))
        setWorkspace(isRole ? 'role' : 'create')
        if (!isRole) {
          const item = job && Array.isArray(job.items) ? job.items.find(function (it) { return it && it.historyId }) : null
          if (item && item.historyId) setLightbox({ path: historyImagePath(item.historyId, 0), caption: job.prompt || job.apiPrompt || '' })
        }
      }

      const stableDownloadHistory = useStableCallback(downloadHistoryRecord)
      const stableViewPrompt = useStableCallback(function (record) { setPromptViewRecord(record || null) })
      const stableOpenSaveAsset = useStableCallback(function (record) { setAssetSaveTarget(record) })
      const stableOpenRoleRef = useStableCallback(function (record) { setRoleRefTarget({ record: record, mode: 'ref' }) })
      const stableSetHistoryBaseline = useStableCallback(function (record) { setHistoryAsBaseline(record) })
      const stableCompareHistory = useStableCallback(compareHistoryRecord)
      const stableApplyTemplate = useStableCallback(applyTemplate)
      const stableOpenSaveTemplate = useStableCallback(openSaveTemplate)
      const stableToggleTemplateFavorite = useStableCallback(toggleTemplateFavorite)
      const stableDeleteTemplate = useStableCallback(deleteTemplate)
      const stableCancelTaskJob = useStableCallback(cancelTaskJob)
      const stablePickEntry = useStableCallback(pickEntry)
      const stableUseLibraryEntry = useStableCallback(useLibraryEntry)
      const stableManageLibrary = useStableCallback(function () { setWorkspace('assets') })
      const stableSelectRoleForMode = useStableCallback(selectRoleForMode)
      const stableToggleRoleRef = useStableCallback(toggleRoleRef)
      const stableApplyRoleSelection = useStableCallback(applyRoleSelection)
      const stableSetPrimaryRole = useStableCallback(setPrimaryRole)
      const stableRemoveRole = useStableCallback(removeRole)
      const stableRestoreRolePlan = useStableCallback(function () { return restoreRolePlan(effectiveMode) })
      const stablePickHistoryEntry = useStableCallback(pickHistoryEntry)
      const stablePickGallery = useStableCallback(pickGallery)
      const stableUploadFiles = useStableCallback(uploadFiles)
      const stableRemoveRef = useStableCallback(removeRef)
      const stableGenerate = useStableCallback(generate)
      const stableCancel = useStableCallback(cancel)
      const stableFillCurrentToChat = useStableCallback(fillCurrentToChat)
      const stableFillRecordToChat = useStableCallback(fillRecordToChat)
      const stableReuseRecord = useStableCallback(reuseRecord)
      const stableToggleFavorite = useStableCallback(toggleHistoryFavorite)
      const stableDeleteHistory = useStableCallback(deleteHistoryRecord)
      const stableReuseParams = useStableCallback(reuseParams)
      const stableRetryHistory = useStableCallback(retryHistoryRecord)
      const stableOnSavedConfig = useStableCallback(onSavedConfig)
      const stableOnStorageSaved = useStableCallback(onStorageSaved)
      const stableSwitchEditKind = useStableCallback(switchEditKind)
      function buildAssistRefs() {
        return activeRefs.map(function (r) {
          let name = r.name || r.label || ''
          let description = r.description || ''
          if (r.type === 'role') {
            const role = (roles || []).find(function (x) { return x && x.id === r.roleId })
            if (role) {
              const refHint = r.label || r.refRole || ''
              name = (role.name || name) + (refHint ? ' · ' + refHint : '')
              const parts = []
              if (role.appearance) parts.push(role.appearance)
              if (role.face) parts.push('五官：' + role.face)
              if (role.hair) parts.push('发型：' + role.hair)
              if (role.defaultOutfit) parts.push('默认服饰：' + role.defaultOutfit)
              if (parts.length) description = parts.join('；')
            }
          }
          return {
            type: r.type || 'upload',
            role: r.role || 'extra',
            slotLabel: slotLabel(r.role),
            name: name,
            description: description,
          }
        })
      }

      function latestResultPrompt() {
        const latest = history && history[0]
        return latest ? String(latest.prompt || '').slice(0, 400) : ''
      }

      const stableAnalyzeRef = useStableCallback(function (_slot, ref) { runReferenceAnalyze(ref) })
      const stableOpenReview = useStableCallback(function (record) { openImageReview(record) })
      const stableSelectProject = useStableCallback(function (id) { selectProject(id) })
      const stableOpenProjectModal = useStableCallback(function () { setShowProjectModal(true) })
      const stableApplyProjectShot = useStableCallback(function (project, shot) { applyProjectShot(project, shot) })
      const stableAssistPrompt = useStableCallback(function (iteration, goal) {
        return apiPost('/prompt/assist', {
          mode: effectiveMode,
          prompt: prompt,
          requirement: requirement,
          style: style,
          projectId: projectId,
          aspect: aspect,
          resolution: resolution,
          recentResult: latestResultPrompt(),
          refs: buildAssistRefs(),
          iteration: iteration || 0,
          goal: goal || '',
        })
      })

      const stableCreativeChat = useStableCallback(function (messages) {
        return apiPost('/creative/chat', {
          mode: effectiveMode,
          prompt: prompt,
          requirement: requirement,
          style: style,
          projectId: projectId,
          aspect: aspect,
          resolution: resolution,
          recentResult: latestResultPrompt(),
          refs: buildAssistRefs(),
          messages: Array.isArray(messages) ? messages : [],
        })
      })
      const stableOnShelfError = useStableCallback(function (message) { showToast(message, 'error') })
      const stableOnOpenImage = useStableCallback(function (path, caption) { setLightbox({ path: path, caption: caption }) })
      const stableCloseConfig = useStableCallback(function () { setShowConfig(false) })
      const stableOnRoleCreated = useStableCallback(function () { refreshRoles() })
      const stableOnRoleMutation = useStableCallback(applyRoleMutation)
      const stableRefreshAssetLists = useStableCallback(function () {
        const f = historyFilterRef.current || {}
        const tasks = [refreshHistory(), refreshLibrary()]
        if (f.query || f.favorite) tasks.push(refreshRecentHistory())
        return Promise.all(tasks)
      })

      // 右侧栏点击“继续修改 / 复用参数 / 打开完整工作台”时，复用主工作台已有逻辑。
      useEffect(function () {
        if (!state) return undefined
        function applyIntent() {
          const intent = mainWorkbenchIntent.take()
          if (!intent) return
          if (intent.action === 'modify') reuseRecord(intent.record)
          else if (intent.action === 'reuse') reuseParams(intent.record)
        }
        mainWorkbenchIntent.listeners.add(applyIntent)
        applyIntent()
        return function () { mainWorkbenchIntent.listeners.delete(applyIntent) }
      }, [state])

      const busy = !!(job && (job.status === 'running' || job.status === 'submitting'))
      const runningJobCount = taskJobs.filter(function (j) { return j && j.status === 'running' }).length
      const visibleCreateTask = activeTasks.create && (!activeSessionId || !activeTasks.create.sessionId || activeTasks.create.sessionId === activeSessionId) ? activeTasks.create : null
      const modeLabel = modeDef.label || '图片创作'
      const simpleMode = mode !== 'free'
      const shelfVisible = !simpleMode || (modeDef.slots || []).some(function (s) { return s !== 'base' && s !== 'extra' && s !== 'character' })

      return h('div', { className: 'iwb-root' }, [
        h('header', { key: 'top', className: 'iwb-topbar' }, [
          h('div', { key: 'brand', className: 'iwb-brand' }, [
            h('div', { key: 'logo', className: 'iwb-logo' }, h(Icon, { name: 'sparkles', size: 20 })),
            h('div', { key: 'tx', className: 'iwb-tx' }, [
              h('div', { key: 't', className: 'iwb-title' }, '图片创作工作台'),
              h('div', { key: 's', className: 'iwb-subtitle' }, '创作与本地资产管理'),
            ]),
          ]),
          h('div', { key: 'ws', className: 'iwb-workspace-switch', role: 'group', 'aria-label': '工作区切换' }, [
            h('button', {
              key: 'create', type: 'button', className: cx('iwb-ws-btn', workspace === 'create' && 'active'),
              'aria-pressed': workspace === 'create',
              onClick: function () { setWorkspace('create') },
            }, [h(Icon, { key: 'i', name: 'image', size: 14 }), '图片创作']),
            h('button', {
              key: 'assets', type: 'button', className: cx('iwb-ws-btn', workspace === 'assets' && 'active'),
              'aria-pressed': workspace === 'assets',
              onClick: function () { setWorkspace('assets') },
            }, [h(Icon, { key: 'i', name: 'layers', size: 14 }), '素材库']),
            h('button', {
              key: 'role', type: 'button', className: cx('iwb-ws-btn', workspace === 'role' && 'active'),
              'aria-pressed': workspace === 'role',
              onClick: function () { setWorkspace('role') },
            }, [h(Icon, { key: 'i', name: 'user', size: 14 }), '角色库']),
          ]),
          h('div', { key: 'right', className: 'iwb-top-actions' }, [
            h('button', {
              key: 'rightbar', type: 'button', className: 'iwb-btn iwb-rb-open',
              title: '在右侧栏打开图片工作台，边聊边看',
              onClick: function () {
                openRightbarWorkbenchFromMain(function (e) {
                  showToast('无法打开右侧栏：' + String((e && e.message) || e), 'error')
                })
              },
            }, [h(Icon, { key: 'i', name: 'expand', size: 14 }), '右侧栏']),
            h('button', {
              key: 'tasks', type: 'button',
              className: cx('iwb-btn iwb-task-entry', (visibleCreateTask || activeTasks.role) && 'active'),
              title: '全局任务中心',
              onClick: function () { setShowTasks(true) },
            }, [
              (visibleCreateTask || activeTasks.role)
                ? h('span', { key: 's', className: 'iwb-spinner' })
                : h(Icon, { key: 'i', name: 'tasks', size: 14 }),
              h('span', { key: 't', className: 'iwb-task-label' }, (visibleCreateTask && visibleCreateTask.stage) || (activeTasks.role && activeTasks.role.stage) || '任务'),
              runningJobCount > 0 ? h('span', { key: 'b', className: 'iwb-task-count' }, String(runningJobCount)) : null,
            ]),
            h('span', { key: 'div', className: 'iwb-top-divider', 'aria-hidden': true }),
            h('button', {
              key: 'status', type: 'button',
              className: cx('iwb-status-pill', !hasKey && 'warn'),
              title: hasKey ? ('模型设置 · Key ' + (providerCfg.keyHint || '已保存')) : '还没有填写 API Key，点击配置模型',
              'aria-label': '模型设置',
              onClick: function () { setShowConfig(true) },
            }, [
              h('span', { key: 'dot', className: cx('iwb-status-dot', hasKey ? 'ok' : 'bad') }),
              h('span', { key: 't', className: 'iwb-status-provider' }, providerLabel),
              h('span', { key: 'k', className: hasKey ? 'iwb-key-ok' : 'iwb-key-bad' }, hasKey ? '已连接' : '未配置'),
              h('span', { key: 'g', className: 'iwb-status-gear' }, h(Icon, { name: 'gear', size: 13 })),
            ]),
            h('button', { key: 'refresh', type: 'button', className: 'iwb-icon-btn', title: '刷新数据', 'aria-label': '刷新数据', onClick: function () { loadAll() } },
              h(Icon, { name: 'refresh', size: 16 })),
          ]),
        ]),
        workspace === 'create' ? h(React.Fragment, { key: 'create-workspace' }, [
          h('div', { key: 'modes', className: 'iwb-modebar' }, [
            h('div', { key: 'tabs', className: 'iwb-mode-tabs', role: 'tablist', 'aria-label': '创作模式' }, modes.map(function (m, index) {
              const mid = m.id || m
              const active = mode === mid
              return h('button', {
                key: mid, type: 'button', role: 'tab',
                'aria-selected': active,
                tabIndex: active ? 0 : -1,
                className: cx('iwb-mode-tab', active && 'active'),
                title: m.goal || m.label || '',
                onClick: function () { switchMode(mid) },
                onKeyDown: function (ev) {
                  if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return
                  ev.preventDefault()
                  const ids = modes.map(function (x) { return x.id || x })
                  const nextIndex = (index + (ev.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length
                  switchMode(ids[nextIndex])
                  const tabs = ev.currentTarget.parentNode ? ev.currentTarget.parentNode.querySelectorAll('[role="tab"]') : []
                  if (tabs[nextIndex] && typeof tabs[nextIndex].focus === 'function') tabs[nextIndex].focus()
                },
              }, [h(Icon, { key: 'i', name: m.icon || 'sparkles', size: 14 }), h('span', { key: 't' }, m.label || mid)])
            })),
            h('div', { key: 'goal', className: 'iwb-mode-goal', title: modeDef.goal || '' }, modeDef.goal || ''),
          ]),
          error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
            h('span', { key: 't' }, '加载失败：' + error),
            h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
          ]) : null,
          loading && !state ? h('div', { key: 'loading', className: 'iwb-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '载入工作台…']) : null,
          h('div', { key: 'workspace', className: cx('iwb-workspace', !shelfVisible && 'iwb-workspace-no-shelf') }, [
          shelfVisible ? h(MemoShelf, {
            key: 'shelf',
            library: library,
            loading: libLoading || (loading && !library),
            category: shelfCat,
            setCategory: setShelfCat,
            search: shelfSearch,
            setSearch: setShelfSearch,
            targetSlot: targetSlot,
            libraryRoot: state && state.paths && state.paths.libraryRoot,
            libraryHasMore: !!(library && Number(library.loaded) < Number(library.total)),
            libraryLoadingMore: libLoadingMore,
            onLoadMoreLibrary: loadMoreLibrary,
            roles: roles,
            history: history,
            onPick: stablePickEntry,
            onPickRole: stableSelectRoleForMode,
            onPickHistory: stablePickHistoryEntry,
            onPickGallery: stablePickGallery,
            onUploadFiles: stableUploadFiles,
            uploading: uploading,
            onManageLibrary: stableManageLibrary,
            toast: showToast,
            onError: stableOnShelfError,
          }) : null,
          h('main', { key: 'canvas', className: 'iwb-canvas' }, [
            h('div', { key: 'canvas-inner', className: 'iwb-canvas-inner' }, [
              h(MemoSlotGrid, {
                key: 'slots',
                modeDef: modeDef,
                slots: slots,
                targetSlot: targetSlot,
                setTargetSlot: setTargetSlot,
                onRemove: stableRemoveRef,
                onUploadFiles: stableUploadFiles,
                roles: roles,
                onSelectRole: stableSelectRoleForMode,
                onToggleRoleRef: stableToggleRoleRef,
                onApplyRoleSelection: stableApplyRoleSelection,
                onSetPrimaryRole: stableSetPrimaryRole,
                onRemoveRole: stableRemoveRole,
                hasSavedRolePlan: !!(rolePlansRef.current && rolePlansRef.current[effectiveMode] && rolePlansRef.current[effectiveMode].length),
                onRestoreRolePlan: stableRestoreRolePlan,
                onAnalyzeRef: stableAnalyzeRef,
                refCount: refCount,
                maxRefs: maxRefs,
                simple: simpleMode,
                hasShelf: shelfVisible,
              }),
              !simpleMode ? h('details', { key: 'tips', className: 'iwb-tips' }, [
                h('summary', { key: 't', className: 'iwb-tips-title' }, modeLabel + ' · 使用提示'),
                h('div', { key: 'g', className: 'iwb-tips-grid' }, [
                  ['槽位', '先点中间参考槽位，再点左侧素材；再次点击同一素材可移除。'],
                  ['原图', '局部修改 / 风格重绘 / 换装需要“原图”，可以从本地素材或上传添加。'],
                  [providerLabel, '最多 ' + maxRefs + ' 张参考图；单次请求 ' + (Number(providerCap.maxImagesPerRequest) || 1) + ' 张，多张会按任务拆分。'],
                  ['提示词', '完整提示词过长时会自动压缩为精简版发送，可在右侧预览。'],
                ].map(function (x) {
                  return h('div', { key: x[0], className: 'iwb-tip' }, [h('b', { key: 'b' }, x[0]), h('span', { key: 's' }, x[1])])
                })),
              ]) : null,
            ]),
          ]),
          h(MemoPromptPanel, {
            key: 'prompt',
            simple: simpleMode,
            modeDef: modeDef,
            editKind: mode === 'edit' ? editKind : '',
            onEditKind: stableSwitchEditKind,
            prompt: prompt,
            setPrompt: setPrompt,
            requirement: requirement,
            defaultRequirement: modeDef.requirement || '',
            setRequirement: updateRequirement,
            onResetRequirement: resetRequirement,
            style: style,
            setStyle: setStyle,
            aspect: aspect,
            setAspect: setAspect,
            resolution: resolution,
            setResolution: setResolution,
            count: count,
            setCount: setCount,
            transparent: transparent,
            setTransparent: setTransparent,
            composition: composition,
            composeLoading: composeLoading,
            composeError: composeError,
            busy: busy,
            job: job,
            onGenerate: stableGenerate,
            onCancel: stableCancel,
            onFillChat: stableFillCurrentToChat,
            maxRefs: maxRefs,
            config: config,
            providerCapabilities: Object.assign({}, providerCap, {
              supportsTransparent: options.supportsTransparent,
              maxImagesPerRequest: options.maxImagesPerRequest || providerCap.maxImagesPerRequest,
            }),
            providerLabel: providerLabel,
            aspects: aspects,
            aspectLabels: aspectLabels,
            resolutions: resolutions,
            templates: templates,
            styles: options.styles || STYLE_PRESETS,
            styleGroups: options.styleGroups || STYLE_GROUP_LABELS,
            promptAssist: options.promptAssist || null,
            project: selectedProject,
            projects: projects,
            onSelectProject: stableSelectProject,
            onOpenProjectManager: stableOpenProjectModal,
            onAssist: stableAssistPrompt,
            onCreativeChat: stableCreativeChat,
            onApplyTemplate: stableApplyTemplate,
            onSaveTemplate: stableOpenSaveTemplate,
            onToggleTemplateFavorite: stableToggleTemplateFavorite,
            onDeleteTemplate: stableDeleteTemplate,
          }),
        ]),
          h(MemoResultsPanel, {
            key: 'results',
            history: historyView,
            job: job,
            onReuse: stableReuseRecord,
            onFillChat: stableFillRecordToChat,
            onOpenImage: stableOnOpenImage,
            onRefresh: refreshHistory,
            onFavorite: stableToggleFavorite,
            onDelete: stableDeleteHistory,
            onReuseParams: stableReuseParams,
            onRetry: stableRetryHistory,
            busy: busy,
            query: historyQuery,
            onQueryChange: setHistoryQuery,
            favoriteOnly: historyFavOnly,
            onFavoriteOnlyChange: setHistoryFavOnly,
            loading: historyLoading,
            total: historyTotal,
            hasMore: historyMore,
            loadingMore: historyLoadingMore,
            onLoadMore: loadMoreHistory,
            onDownload: stableDownloadHistory,
            onSaveAsset: stableOpenSaveAsset,
            onUseAsRoleRef: stableOpenRoleRef,
            onSetBaseline: stableSetHistoryBaseline,
            onCompare: stableCompareHistory,
            onViewPrompt: stableViewPrompt,
            onReview: stableOpenReview,
            compareAId: compareA ? compareA.id : '',
          }),
        ]) : workspace === 'assets' ? h(React.Fragment, { key: 'asset-workspace' }, [
          error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
            h('span', { key: 't' }, '加载失败：' + error),
            h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
          ]) : null,
          h(AssetLibraryWorkspace, {
            key: 'library',
            history: history,
            toast: showToast,
            onChanged: stableRefreshAssetLists,
            onUseEntry: stableUseLibraryEntry,
            onRoleCreated: stableOnRoleCreated,
            onOpenImage: stableOnOpenImage,
          }),
        ]) : h(React.Fragment, { key: 'role-workspace' }, [
          error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
            h('span', { key: 't' }, '加载失败：' + error),
            h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
          ]) : null,
            h(RoleWorkspace, {
              key: 'roles',
              roles: roles,
              rolesTotal: rolesTotal,
              onRoleMutation: stableOnRoleMutation,
              providerLabel: providerLabel,
              library: library,
              rolePrompts: options.rolePrompts || null,
              roleAssist: options.roleAssist || null,
              onUseRole: useRoleInCreate,
              onOpenImage: function (path, caption) { setLightbox({ path: path, caption: caption }) },
              toast: showToast,
            }),
        ]),
        h(MemoConfigModal, {
          key: 'config',
          open: showConfig,
          onClose: stableCloseConfig,
          onSaved: stableOnSavedConfig,
          onStorageSaved: stableOnStorageSaved,
          toast: showToast,
        }),
        templateDraft ? h(TemplateSaveModal, {
          key: 'template-save',
          draft: templateDraft,
          onClose: function () { setTemplateDraft(null) },
          onSave: saveTemplateDraft,
        }) : null,
        assetSaveTarget ? h(SaveHistoryAssetModal, {
          key: 'save-asset',
          record: assetSaveTarget,
          toast: showToast,
          onClose: function () { setAssetSaveTarget(null) },
          onSaved: handleAssetSaved,
        }) : null,
        roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
          key: 'role-ref',
          record: roleRefTarget.record,
          mode: roleRefTarget.mode || 'ref',
          defaultRoleId: roleRefTarget.defaultRoleId || '',
          defaultRefRole: roleRefTarget.defaultRefRole || '',
          defaultLabel: roleRefTarget.defaultLabel || '',
          roles: roles,
          toast: showToast,
          onClose: function () { setRoleRefTarget(null) },
          onSaved: handleRoleRefSaved,
        }) : null,
        h(CompareModal, {
          key: 'compare-history',
          a: compareA,
          b: compareB,
          onClose: closeCompare,
        }),
        h(TaskCenterModal, {
          key: 'task-center',
          open: showTasks,
          jobs: taskJobs,
          loading: taskJobsBusy,
          cancelBusy: taskCancelBusy,
          onClose: function () { setShowTasks(false) },
          onRefresh: function () { refreshJobs() },
          onCancel: stableCancelTaskJob,
          onOpenWorkspace: openJobWorkspace,
        }),
        h(GenerateConfirmModal, {
          key: 'create-confirm',
          request: genConfirm.request,
          busy: genConfirm.busy,
          error: genConfirm.error,
          onCancel: genConfirm.cancel,
          onConfirm: genConfirm.confirm,
        }),
        promptViewRecord ? h(PromptDetailModal, {
          key: 'prompt-detail',
          record: promptViewRecord,
          onClose: function () { setPromptViewRecord(null) },
        }) : null,
        reviewState && reviewState.record ? h(ImageReviewModal, {
          key: 'ai-review',
          state: reviewState,
          onClose: function () { setReviewState(null) },
          onRun: function () { runImageReview(reviewState.record, true) },
          onApplyPrompt: applyReviewPrompt,
        }) : null,
        refAnalyzeState && refAnalyzeState.ref ? h(ReferenceAnalyzeModal, {
          key: 'ref-analyze',
          state: refAnalyzeState,
          onClose: function () { setRefAnalyzeState(null) },
          onRetry: function () { runReferenceAnalyze(refAnalyzeState.ref) },
          onApplyPrompt: applyRefAnalysisPrompt,
          onApplySettings: applyRefAnalysisSettings,
          onSaveAsset: saveRefAnalysisAsset,
        }) : null,
        h(ProjectManagerModal, {
          key: 'project-manager',
          open: showProjectModal,
          projects: projects,
          activeId: projectId,
          onClose: function () { setShowProjectModal(false) },
          onChanged: function (_items, focus) { refreshProjects().then(function (items) { handleProjectsChanged(items, focus) }) },
          onSelect: function (id) { selectProject(id) },
          onDelete: handleProjectDeleted,
          onApplyShot: stableApplyProjectShot,
          toast: showToast,
        }),
        toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind) }, toast.message) : null,
        lightbox ? h('div', {
          key: 'lb', className: 'iwb-lightbox', ref: lightboxRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': '图片预览',
          onMouseDown: function (e) { if (e.target === e.currentTarget) setLightbox(null) },
        }, [
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn iwb-lightbox-close', 'aria-label': '关闭图片预览', onClick: function () { setLightbox(null) } }, h(Icon, { name: 'x', size: 20 })),
          h('div', { key: 'in', className: 'iwb-lightbox-inner' }, [
            h(ZoomableImage, { key: 'im', path: lightbox.path || '', alt: lightbox.caption || '', kind: 'app' }),
            lightbox.caption ? h('div', { key: 'cap', className: 'iwb-lightbox-cap' }, lightbox.caption) : null,
          ]),
        ]) : null,
      ])
    }

    // ---- 右侧栏图片工作台（会话级） ---------------------------------------------

    function ResourceImageInner(props) {
      const snap = props.useResource(props.address)
      const value = snap && snap.value
      if (snap && (snap.status === 'failed' || snap.status === 'none')) {
        return h(Img, { path: props.fallbackPath, alt: props.alt || '生成结果', className: props.className, onClick: props.onClick })
      }
      if (value && value.url) {
        return h('img', {
          src: value.url, alt: props.alt || '生成结果', className: props.className,
          onClick: props.onClick, draggable: false,
        })
      }
      return h('div', { className: 'iwb-rb-img-ph' }, h('span', { className: 'iwb-spinner' }))
    }

    function ResourceImage(props) {
      if (typeof props.useResource === 'function') return h(ResourceImageInner, props)
      return h(Img, { path: props.fallbackPath, alt: props.alt || '生成结果', className: props.className, onClick: props.onClick })
    }

    function RightbarWorkbench(props) {
      const sessionId = props && props.sessionId ? String(props.sessionId) : ''
      const useResourceHook = props && typeof props.useResource === 'function' ? props.useResource : null
      const [state, setState] = useState(null)
      const [history, setHistory] = useState([])
      const [templates, setTemplates] = useState([])
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [hydrated, setHydrated] = useState(false)
      const [prompt, setPrompt] = useState('')
      const [style, setStyle] = useState('')
      const [aspect, setAspect] = useState('3:4')
      const [resolution, setResolution] = useState('1K')
      const [count, setCount] = useState(1)
      const [transparent, setTransparent] = useState(false)
      const [templateId, setTemplateId] = useState('')
      const [job, setJob] = useState(null)
      const [toast, setToast] = useState(null)
      const [detail, setDetail] = useState(null)
      const [assist, setAssist] = useState(null)
      const [assetTarget, setAssetTarget] = useState(null)
      const [roleRefTarget, setRoleRefTarget] = useState(null)
      const [roleOptions, setRoleOptions] = useState([])
      const genConfirm = useGenerateConfirm()
      const loadedSessionRef = useRef('')
      const hydratedRef = useRef(false)
      const toastTimer = useRef(null)
      const detailRef = useRef(null)
      useDialogA11y(!!detail, function () { setDetail(null) }, detailRef)

      const showToast = useCallback(function (message, kind) {
        setToast({ message: String(message || ''), kind: kind || 'info' })
        clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(function () { setToast(null) }, 3000)
      }, [])

      useEffect(function () {
        return function () { clearTimeout(toastTimer.current) }
      }, [])

      const loadData = useCallback(function () {
        const sid = sessionId || resolveActiveSessionId()
        setLoading(true)
        setError('')
        return Promise.all([
          apiGet('/state'),
          apiGet('/history?limit=16&offset=0'),
          apiGet('/templates'),
          sid ? apiGet('/context?session=' + encodeURIComponent(sid)) : Promise.resolve(null),
        ]).then(function (arr) {
          const st = arr[0] || null
          const items = (arr[1] && arr[1].items) || []
          const tpl = (arr[2] && Array.isArray(arr[2].items)) ? arr[2].items : []
          setState(st)
          setHistory(items)
          setTemplates(tpl)
          if (loadedSessionRef.current !== sid) {
            loadedSessionRef.current = sid
            const hostCtx = arr[3] && arr[3].context && arr[3].context.updatedAt ? arr[3].context : null
            if (hostCtx && sid) sessionContextStore.set(sid, hostCtx)
            const stored = hostCtx || (sid ? sessionContextStore.get(sid) : null)
            const d = (st && st.config && st.config.defaults) || {}
            setPrompt(stored && typeof stored.prompt === 'string' ? stored.prompt : '')
            setStyle(stored && typeof stored.style === 'string' ? stored.style : '')
            setAspect((stored && stored.aspect) || d.aspect || '3:4')
            setResolution((stored && stored.resolution) || d.resolution || '1K')
            setCount(stored && Number(stored.count) > 0 ? Math.max(1, Math.min(4, Number(stored.count))) : 1)
            setTransparent(false)
            setJob(null)
            setAssist(null)
            setDetail(null)
          }
          hydratedRef.current = true
          setHydrated(true)
        }).catch(function (e) {
          hydratedRef.current = false
          setHydrated(false)
          setError(String((e && e.message) || e))
        }).finally(function () { setLoading(false) })
      }, [sessionId])

      useEffect(function () { loadData() }, [loadData])

      useEffect(function () {
        if (!sessionId) { setJob(null); return }
        const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sessionId))
        if (saved && saved.jobId) {
          setJob({ id: saved.jobId, status: 'running', stage: '恢复进度…', items: [], count: saved.count || 1 })
        } else {
          setJob(null)
        }
      }, [sessionId])

      useEffect(function () {
        if (!job || !job.id || job.status !== 'running') return undefined
        let alive = true
        let timer = null
        let failures = 0
        const storageKey = sessionJobKey(ACTIVE_CREATE_JOB_KEY, sessionId)
        async function tick() {
          let current
          try {
            current = await apiGet('/job?id=' + encodeURIComponent(job.id))
            failures = 0
          } catch (e) {
            if (!alive || isAbortError(e)) return false
            failures++
            if (e && e.status === 404) {
              writeStoredJob(storageKey, null)
              setJob(null)
              loadData()
              showToast('任务不存在（可能已过期）', 'error')
              return false
            }
            if (failures >= 5) {
              setJob(null)
              showToast('查询任务失败：' + String((e && e.message) || e), 'error')
              return false
            }
            return true
          }
          if (!alive) return false
          const activeSnapshot = taskStore.state && taskStore.state.create
          if (activeSnapshot && activeSnapshot.id === current.id) {
            taskStore.set('create', { id: current.id, status: current.status, stage: current.stage || '', count: current.count, sessionId: current.sessionId || sessionId })
          }
          if (current.status !== 'running') {
            writeStoredJob(storageKey, null)
            if (activeSnapshot && activeSnapshot.id === current.id) taskStore.set('create', null)
            setJob(null)
            loadData()
            if (current.status === 'done') {
              showToast(current.error ? ('生成完成，部分失败：' + current.error) : '生成完成', current.error ? 'info' : 'success')
            } else if (current.status === 'cancelled') {
              showToast('任务已取消', 'info')
            } else {
              showToast(current.error || '生成失败', 'error')
            }
            return false
          }
          setJob(current)
          return true
        }
        async function loop() {
          if (!alive) return
          const cont = await tick()
          if (!alive || !cont) return
          const delay = failures > 0 ? Math.min(5000, 700 * Math.pow(2, failures - 1)) : 700
          timer = setTimeout(loop, delay)
        }
        loop()
        return function () { alive = false; clearTimeout(timer) }
      }, [job && job.id, job && job.status, loadData, showToast, sessionId])

      useEffect(function () {
        const sid = sessionId || resolveActiveSessionId()
        if (!hydratedRef.current || !sid) return undefined
        const timer = setTimeout(function () {
          const stored = sessionContextStore.get(sid) || {}
          const latest = history && history[0]
          syncWorkbenchContext({
            workspace: 'create',
            mode: stored.mode || 'free',
            prompt: prompt,
            requirement: stored.requirement || '',
            style: style,
            aspect: aspect,
            resolution: resolution,
            count: count,
            refs: Array.isArray(stored.refs) ? stored.refs : [],
            recentResult: latest ? { id: latest.id, prompt: latest.prompt || '', model: latest.model || '', files: latest.files || [] } : null,
          }, sid)
        }, 350)
        return function () { clearTimeout(timer) }
      }, [sessionId, hydrated, prompt, style, aspect, resolution, count, history])

      const defaults = (state && state.config && state.config.defaults) || {}
      const options = (state && state.options) || {}
      const providerId = (state && state.providerId) || 'ark-seedream'
      const providerInfo = (state && state.providers && state.providers.find(function (p) { return p.id === providerId })) || {}
      const providerCfg = (state && state.config && state.config.providers && state.config.providers[providerId]) || {}
      const providerLabel = providerInfo.label || '当前 Provider'
      const hasKey = !!providerCfg.hasKey
      const noKey = !!state && !hasKey
      const aspects = Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS
      const resolutions = Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS
      const styles = Array.isArray(options.styles) && options.styles.length ? options.styles : STYLE_PRESETS
      const styleGroups = options.styleGroups || STYLE_GROUP_LABELS
      const supportsTransparent = options.supportsTransparent !== false
      const assistInfo = options.promptAssist || { available: false, model: '' }
      const busy = !!(job && (job.status === 'running' || job.status === 'submitting'))
      const sessionStored = sessionId ? sessionContextStore.get(sessionId) : null
      const sessionRefCount = sessionStored && Array.isArray(sessionStored.refs) ? sessionStored.refs.length : 0

      function applyTemplate(id) {
        setTemplateId(id)
        const tpl = templates.find(function (t) { return t.id === id })
        if (!tpl) return
        if (tpl.prompt) setPrompt(tpl.prompt)
        if (tpl.style !== undefined) setStyle(tpl.style || '')
        if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect)
        if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution)
      }

      function runAssist(iteration) {
        if (assist && assist.busy) return
        if (!assistInfo.available) { showToast('DSH 当前没有可用的对话模型，请先在 DSH 中选择模型', 'error'); return }
        const nextIteration = typeof iteration === 'number' ? iteration : 0
        const refs = (sessionStored && Array.isArray(sessionStored.refs) ? sessionStored.refs : []).map(function (r) {
          return {
            type: r.type || 'upload', role: r.role || 'extra', slotLabel: r.role || '参考图',
            name: r.name || r.label || '', description: r.description || '',
          }
        })
        setAssist({ busy: true, iteration: nextIteration, prompt: '', notes: '', error: '', model: assistInfo.model || '' })
        apiPost('/prompt/assist', {
          mode: 'free', prompt: prompt, requirement: '', style: style, aspect: aspect, resolution: resolution,
          recentResult: history && history[0] ? String(history[0].prompt || '').slice(0, 400) : '',
          refs: refs, iteration: nextIteration,
        }).then(function (r) {
          setAssist({
            busy: false, iteration: nextIteration,
            prompt: (r && r.prompt) || '', notes: (r && r.notes) || '', error: '',
            model: (r && r.model) || assistInfo.model || '',
          })
        }).catch(function (e) {
          setAssist({ busy: false, iteration: nextIteration, prompt: '', notes: '', error: String((e && e.message) || e), model: '' })
        })
      }

      function applyAssist(mode) {
        if (!assist || !assist.prompt) return
        if (mode === 'append') setPrompt(function (prev) { return String(prev || '').replace(/\s+$/, '') + '\n' + assist.prompt })
        else setPrompt(assist.prompt)
        setAssist(null)
      }

      async function quickGenerate(overrides) {
        if (busy) return
        const ov = overrides && typeof overrides === 'object' ? overrides : {}
        const text = String(ov.prompt !== undefined ? ov.prompt : prompt || '').trim()
        const nextAspect = ov.aspect || aspect
        const nextResolution = ov.resolution || resolution
        const nextCount = Math.max(1, Math.min(4, Number(ov.count || count) || 1))
        const sid = sessionId || resolveActiveSessionId()
        if (!text) { showToast('请先输入画面描述', 'error'); return }
        if (noKey) { showToast('还没有配置生图模型，请在完整工作台设置模型', 'error'); return }
        const payload = {
          sessionId: sid,
          mode: 'free',
          prompt: text,
          requirement: '',
          style: String(ov.style !== undefined ? ov.style : style || ''),
          aspect: nextAspect,
          resolution: nextResolution,
          count: nextCount,
          background: transparent ? 'transparent' : (defaults.background || 'opaque'),
          watermark: defaults.watermark !== false,
          refs: [],
        }
        setJob({ id: '', status: 'submitting', stage: '准备提示词…', items: [], count: nextCount })
        try {
          const previewRes = await apiPost('/workbench/generate/preview', payload)
          if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
          setJob(null)
          genConfirm.open({
            title: '确认本次生成',
            subtitle: '请核对将发送给模型的提示词与参数，确认后才会提交任务',
            preview: previewRes.preview,
            confirmToken: previewRes.confirmToken,
            confirmLabel: nextCount > 1 ? ('确认并生成 ' + nextCount + ' 张') : '确认并生成',
            onCancel: function () { setJob(null) },
            onConfirm: async function (token) {
              setJob({ id: '', status: 'submitting', stage: '提交任务…', items: [], count: nextCount })
              try {
                const r = await apiPost('/workbench/generate', Object.assign({}, payload, { confirmToken: token }))
                if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
                writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sid), { jobId: r.jobId, count: nextCount, savedAt: Date.now() })
                const next = { id: r.jobId, status: 'running', stage: '准备中…', items: [], count: nextCount, sessionId: sid }
                setJob(next)
                taskStore.set('create', { id: r.jobId, status: 'running', stage: '准备中…', count: nextCount, sessionId: sid })
              } catch (e) {
                setJob(null)
                throw e
              }
            },
          })
        } catch (e) {
          setJob(null)
          showToast('准备生成失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function cancelJob() {
        const id = (job && job.id) || ''
        if (!id) return
        try {
          await apiPost('/job/cancel', { id: id })
          showToast('已请求取消', 'info')
        } catch (e) {
          showToast('取消失败：' + String((e && e.message) || e), 'error')
        }
      }

      function openFullWorkbench(record, action) {
        if (record && action) {
          setDetail(null)
          mainWorkbenchIntent.set(action, record)
        }
        openMainWorkbenchFromRightbar(function (e) {
          showToast('无法打开完整工作台：' + String((e && e.message) || e), 'error')
        })
      }

      function applyRecordParams(record, closeDetail) {
        if (!record) return
        if (record.prompt) setPrompt(record.prompt)
        if (record.style !== undefined) setStyle(record.style || '')
        if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect)
        if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution)
        if (closeDetail) setDetail(null)
        showToast('已复用提示词与参数', 'success')
      }

      async function generateVariant(record) {
        if (!record) return
        setDetail(null)
        if (record.prompt) setPrompt(record.prompt)
        if (record.style !== undefined) setStyle(record.style || '')
        if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect)
        if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution)
        await quickGenerate({ prompt: record.prompt || '', style: record.style || style, aspect: record.aspect || aspect, resolution: record.resolution || resolution, count: 1 })
      }

      function fillRecordToChat(record) {
        if (!record) return
        const specs = record.files && record.files[0]
          ? [{ path: historyImagePath(record.id, 0), name: 'result-' + String(record.id).slice(-8) }]
          : []
        const text = record.fullPrompt || record.apiPrompt || record.prompt || ''
        requestFillChat({ text: text, fileSpecs: specs }, function () {})
      }

      async function toggleFavorite(record) {
        if (!record) return
        try {
          const res = await apiPost('/history/' + encodeURIComponent(record.id) + '/favorite', { favorite: !record.favorite })
          const updated = res && res.record ? res.record : Object.assign({}, record, { favorite: !record.favorite })
          setHistory(function (prev) { return prev.map(function (x) { return x.id === record.id ? Object.assign({}, x, updated) : x }) })
          setDetail(function (prev) { return prev && prev.id === record.id ? Object.assign({}, prev, updated) : prev })
          showToast(updated.favorite ? '已收藏这条生成记录' : '已取消收藏', 'success')
        } catch (e) {
          showToast('收藏失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function deleteRecord(record) {
        if (!record) return
        try {
          await apiDelete('/history/' + encodeURIComponent(record.id))
          setHistory(function (prev) { return prev.filter(function (x) { return x.id !== record.id }) })
          setDetail(null)
          showToast('已删除历史记录，图片已移入回收站', 'success')
        } catch (e) {
          showToast('删除失败：' + String((e && e.message) || e), 'error')
        }
      }

      async function openRoleRef(record, opts) {
        if (!record) return
        setDetail(null)
        try {
          const res = await apiGet('/roles?summary=1&limit=200')
          setRoleOptions(Array.isArray(res && res.roles) ? res.roles : [])
          setRoleRefTarget(Object.assign({ record: record, mode: 'ref' }, opts || {}))
        } catch (e) {
          showToast('读取角色库失败：' + String((e && e.message) || e), 'error')
        }
      }

      function openBaselineForDetail(record) {
        const groups = roleUsageOfRecord(record)
        const mainGroup = groups.find(function (g) { return g.main }) || groups[0]
        const defaults = baselineDefaultsForRecord(record)
        openRoleRef(record, {
          mode: 'baseline',
          defaultRoleId: mainGroup && mainGroup.roleId,
          defaultRefRole: defaults.refRole,
          defaultLabel: defaults.label,
        })
      }

      function copyResourceAddress(record) {
        if (!record) return
        const address = historyResourceAddress(record.id, 0)
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(address).then(function () { showToast('已复制图片资源地址', 'success') }, function () { showToast(address, 'info') })
          } else {
            showToast(address, 'info')
          }
        } catch (e) { showToast(address, 'info') }
      }

      const detailNode = detail ? h('div', {
        key: 'detail', className: 'iwb-rb-detail-backdrop',
        onMouseDown: function (e) { if (e.target === e.currentTarget) setDetail(null) },
      }, h('div', {
        className: 'iwb-rb-detail', ref: detailRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-rb-detail-title',
      }, [
        h('div', { key: 'head', className: 'iwb-rb-detail-head' }, [
          h('div', { key: 't', className: 'iwb-rb-detail-title', id: 'iwb-rb-detail-title' }, '生成结果'),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '关闭结果详情', onClick: function () { setDetail(null) } }, h(Icon, { name: 'x', size: 15 })),
        ]),
        h('div', { key: 'media', className: 'iwb-rb-detail-media' }, [
          h(ResourceImage, {
            key: 'im', useResource: useResourceHook, address: historyResourceAddress(detail.id, 0),
            fallbackPath: historyImagePath(detail.id, 0), alt: detail.prompt || '生成结果', className: 'iwb-rb-detail-img',
          }),
        ]),
        h('div', { key: 'prompt', className: 'iwb-rb-detail-prompt' }, detail.fullPrompt || detail.apiPrompt || detail.prompt || '（无提示词）'),
        h('div', { key: 'meta', className: 'iwb-rb-detail-meta' }, [
          formatTime(detail.updatedAt || detail.createdAt),
          detail.model ? detail.model : '',
          detail.resolution || '',
          detail.aspect || '',
        ].filter(Boolean).join(' · ')),
        roleUsageText(detail) ? h('div', { key: 'roles', className: 'iwb-result-roles iwb-rb-detail-roles', title: roleUsageText(detail) }, roleUsageText(detail)) : null,
        h('div', { key: 'actions', className: 'iwb-rb-detail-actions' }, [
          h('button', { key: 'reuse', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { applyRecordParams(detail, true) } }, '复用参数'),
          h('button', { key: 'modify', type: 'button', className: 'iwb-btn tiny', title: '在完整工作台打开为局部修改', onClick: function () { openFullWorkbench(detail, 'modify') } }, '继续修改'),
          h('button', { key: 'variant', type: 'button', className: 'iwb-btn tiny', disabled: busy || noKey, onClick: function () { generateVariant(detail) } }, '生成变体'),
          h('button', { key: 'chat', type: 'button', className: 'iwb-btn tiny', onClick: function () { fillRecordToChat(detail) } }, [h(Icon, { key: 'i', name: 'send', size: 11 }), '带入对话']),
          h('button', { key: 'asset', type: 'button', className: 'iwb-btn tiny', onClick: function () { setAssetTarget(detail) } }, '存素材'),
          h('button', { key: 'baseline', type: 'button', className: 'iwb-btn tiny', title: '把这张结果设为角色的新基准 / 主参考', onClick: function () { openBaselineForDetail(detail) } }, '设为基准'),
          h('button', { key: 'role', type: 'button', className: 'iwb-btn tiny', onClick: function () { openRoleRef(detail) } }, '角色参考'),
          h('button', { key: 'fav', type: 'button', className: 'iwb-btn tiny', onClick: function () { toggleFavorite(detail) } }, detail.favorite ? '取消收藏' : '收藏'),
          h('button', { key: 'res', type: 'button', className: 'iwb-btn tiny', title: '复制 dsh-resource 图片资源地址', onClick: function () { copyResourceAddress(detail) } }, '复制资源地址'),
          h('button', { key: 'full', type: 'button', className: 'iwb-btn tiny', onClick: function () { openFullWorkbench(detail, 'reuse') } }, '完整工作台'),
          h('button', { key: 'del', type: 'button', className: 'iwb-btn tiny danger', onClick: function () { deleteRecord(detail) } }, '删除'),
        ]),
      ])) : null

      const assistNode = assist ? h('div', { key: 'assist', className: cx('iwb-rb-assist', assist.error && 'error') }, [
        h('div', { key: 'head', className: 'iwb-rb-assist-head' }, [
          h('span', { key: 't', className: 'iwb-rb-card-title' }, [h(Icon, { key: 'i', name: 'sparkles', size: 12 }), 'AI 提示词建议']),
          assist.busy ? h('span', { key: 'm', className: 'iwb-rb-hint' }, '思考中…') : (assist.model ? h('span', { key: 'm', className: 'iwb-rb-hint', title: assist.model }, assist.model) : null),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '关闭 AI 建议', onClick: function () { setAssist(null) } }, h(Icon, { name: 'x', size: 12 })),
        ]),
        assist.busy ? h('div', { key: 'loading', className: 'iwb-rb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在润色提示词…'])
          : assist.error ? h('div', { key: 'body', className: 'iwb-rb-assist-body' }, [
            h('div', { key: 'e', className: 'iwb-rb-error' }, assist.error),
            h('div', { key: 'a', className: 'iwb-rb-assist-actions' }, [
              h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { runAssist(assist.iteration || 0) } }, '重试'),
              h('button', { key: 'b', type: 'button', className: 'iwb-btn tiny', onClick: function () { setAssist(null) } }, '返回编辑'),
            ]),
          ]) : h('div', { key: 'body', className: 'iwb-rb-assist-body' }, [
            h('div', { key: 'p', className: 'iwb-rb-assist-prompt' }, assist.prompt),
            assist.notes ? h('div', { key: 'n', className: 'iwb-rb-note' }, assist.notes) : null,
            h('div', { key: 'a', className: 'iwb-rb-assist-actions' }, [
              h('button', { key: 'replace', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { applyAssist('replace') } }, '替换'),
              h('button', { key: 'append', type: 'button', className: 'iwb-btn tiny', onClick: function () { applyAssist('append') } }, '追加'),
              h('button', { key: 'again', type: 'button', className: 'iwb-btn tiny', onClick: function () { runAssist((assist.iteration || 0) + 1) } }, '换一版'),
            ]),
          ]),
      ]) : null

      return h('div', { className: 'iwb-root iwb-rb-root' }, [
        h('header', { key: 'head', className: 'iwb-rb-head' }, [
          h('div', { key: 'title', className: 'iwb-rb-title' }, [
            h(Icon, { key: 'i', name: 'image', size: 15 }),
            h('span', { key: 't', className: 'iwb-rb-title-text' }, '图片工作台'),
            h('span', { key: 's', className: 'iwb-rb-session' }, sessionId ? '当前会话' : '未绑定会话'),
          ]),
          h('div', { key: 'actions', className: 'iwb-rb-head-actions' }, [
            h('button', {
              key: 'refresh', type: 'button', className: 'iwb-icon-btn tiny', title: '刷新数据', 'aria-label': '刷新数据',
              onClick: loadData,
            }, h(Icon, { name: 'refresh', size: 14 })),
            h('button', {
              key: 'full', type: 'button', className: 'iwb-btn tiny', title: '打开完整工作台',
              onClick: function () { openFullWorkbench(null, '') },
            }, [h(Icon, { key: 'i', name: 'expand', size: 13 }), '完整']),
          ]),
        ]),
        h('div', { key: 'scroll', className: 'iwb-rb-scroll' }, [
          error ? h('div', { key: 'err', className: 'iwb-rb-error' }, [
            h('span', { key: 't' }, '加载失败：' + error),
            h('button', { key: 'b', type: 'button', className: 'iwb-btn tiny', onClick: loadData }, '重试'),
          ]) : null,
          h('section', { key: 'quick', className: 'iwb-rb-card' }, [
            h('div', { key: 'h', className: 'iwb-rb-card-head' }, [
              h('div', { key: 't', className: 'iwb-rb-card-title' }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '快速创作']),
              h('span', { key: 's', className: cx('iwb-rb-hint', noKey && 'warn') }, noKey ? '未配置模型' : providerLabel),
            ]),
            assistNode || h('textarea', {
              key: 'p', className: 'iwb-input iwb-rb-prompt', rows: 3, value: prompt,
              placeholder: '描述你想生成的画面，例如：雨夜霓虹街道上的银发少女…',
              'aria-label': '快速创作画面描述',
              onChange: function (e) { setPrompt(e.target.value) },
              onKeyDown: function (e) {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); quickGenerate() }
              },
            }),
            assistNode ? null : h('div', { key: 'tools', className: 'iwb-rb-prompt-tools' }, [
              h('button', {
                key: 'ai', type: 'button', className: 'iwb-btn tiny iwb-rb-ai',
                disabled: !assistInfo.available || !!(assist && assist.busy),
                title: assistInfo.available ? ('使用 ' + (assistInfo.model || 'DSH 对话模型') + ' 优化提示词') : '当前没有可用的 DSH 对话模型',
                onClick: function () { runAssist(0) },
              }, [h(Icon, { key: 'i', name: 'sparkles', size: 12 }), prompt.trim() ? 'AI 优化' : 'AI 帮写']),
              templates.length ? h('select', {
                key: 'tpl', className: 'iwb-input small iwb-rb-tpl', value: templateId, 'aria-label': '提示词模板',
                onChange: function (e) { applyTemplate(e.target.value) },
              }, [h('option', { key: '', value: '' }, '提示词模板'), templates.map(function (t) {
                return h('option', { key: t.id, value: t.id }, (t.favorite ? '★ ' : '') + (t.name || '未命名模板'))
              })]) : null,
            ]),
            h('div', { key: 'opts', className: 'iwb-rb-opts' }, [
              h('label', { key: 'st', className: 'iwb-rb-opt' }, [
                h('span', { key: 'l' }, '画风'),
                h('select', {
                  key: 's', className: 'iwb-input small', value: style, 'aria-label': '画风预设',
                  onChange: function (e) { setStyle(e.target.value) },
                }, styleOptionNodes(styles, styleGroups)),
              ]),
              h('label', { key: 'a', className: 'iwb-rb-opt' }, [
                h('span', { key: 'l' }, '画幅'),
                h('select', {
                  key: 's', className: 'iwb-input small', value: aspect, 'aria-label': '画幅',
                  onChange: function (e) { setAspect(e.target.value) },
                }, aspects.map(function (a) { return h('option', { key: a, value: a }, a) })),
              ]),
              h('label', { key: 'r', className: 'iwb-rb-opt' }, [
                h('span', { key: 'l' }, '分辨率'),
                h('select', {
                  key: 's', className: 'iwb-input small', value: resolution, 'aria-label': '分辨率',
                  onChange: function (e) { setResolution(e.target.value) },
                }, resolutions.map(function (r) { return h('option', { key: r, value: r }, r) })),
              ]),
              h('label', { key: 'c', className: 'iwb-rb-opt' }, [
                h('span', { key: 'l' }, '张数'),
                h('select', {
                  key: 's', className: 'iwb-input small', value: String(count), 'aria-label': '生成张数',
                  onChange: function (e) { setCount(Math.max(1, Math.min(4, Number(e.target.value) || 1))) },
                }, [1, 2, 3, 4].map(function (n) { return h('option', { key: n, value: String(n) }, n + ' 张') })),
              ]),
            ]),
            h('div', { key: 'row', className: 'iwb-rb-generate-row' }, [
              supportsTransparent ? h('label', { key: 't', className: 'iwb-rb-check' }, [
                h('input', { type: 'checkbox', checked: transparent, onChange: function (e) { setTransparent(e.target.checked) } }),
                '透明背景',
              ]) : h('span', { key: 'spacer', className: 'iwb-rb-spacer' }),
              h('button', {
                key: 'go', type: 'button', className: 'iwb-btn primary iwb-rb-gen',
                disabled: busy || !prompt.trim() || noKey,
                onClick: function () { quickGenerate() },
              }, [
                busy ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: 'sparkles', size: 13 }),
                busy ? '生成中…' : '生成',
              ]),
            ]),
            sessionRefCount > 0 ? h('div', { key: 'refwarn', className: 'iwb-rb-refwarn' }, [
              h(Icon, { key: 'i', name: 'layers', size: 11 }),
              '当前会话有 ' + sessionRefCount + ' 张参考图；快速创作仅使用自由模式，需要带入参考图请打开完整工作台。',
            ]) : null,
            h('div', { key: 'foot', className: 'iwb-rb-note' }, noKey ? '请先在完整工作台配置生图模型' : '快速创作使用自由创作模式；换装、局部修改、角色出演请打开完整工作台'),
          ]),
          job ? h('section', { key: 'job', className: 'iwb-rb-card iwb-rb-job' }, [
            h('div', { key: 'head', className: 'iwb-rb-job-head' }, [
              h('div', { key: 't', className: 'iwb-rb-card-title' }, [
                job.status === 'running' || job.status === 'submitting' ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: 'image', size: 13 }),
                job.stage || (job.status === 'running' ? '生成中…' : '处理中…'),
              ]),
              busy && job.id ? h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny danger', onClick: cancelJob }, '取消') : null,
            ]),
            h('div', { key: 'meta', className: 'iwb-rb-job-meta' }, [
              job.count ? (job.count + ' 张') : '',
              job.id ? job.id.slice(0, 20) : '',
            ].filter(Boolean).join(' · ')),
          ]) : null,
          h('section', { key: 'results', className: 'iwb-rb-card iwb-rb-results-card' }, [
            h('div', { key: 'head', className: 'iwb-rb-card-head' }, [
              h('div', { key: 't', className: 'iwb-rb-card-title' }, [h(Icon, { key: 'i', name: 'image', size: 13 }), '最近生成']),
              history.length ? h('span', { key: 's', className: 'iwb-rb-hint' }, history.length + ' 条') : null,
            ]),
            loading && !history.length ? h('div', { key: 'load', className: 'iwb-rb-empty' }, [
              h('span', { key: 's', className: 'iwb-spinner' }), '读取中…',
            ]) : history.length ? h('div', { key: 'grid', className: 'iwb-rb-grid' }, history.map(function (record) {
              return h('div', { key: record.id, className: 'iwb-rb-item' }, [
                h('button', {
                  key: 'img', type: 'button', className: 'iwb-rb-thumb', title: record.prompt || '查看详情与操作',
                  onClick: function () { setDetail(record) },
                }, h(ResourceImage, {
                  useResource: useResourceHook,
                  address: historyResourceAddress(record.id, 0),
                  fallbackPath: historyImagePath(record.id, 0),
                  alt: record.prompt || '生成结果',
                  className: 'iwb-rb-img',
                })),
                h('div', { key: 'act', className: 'iwb-rb-item-actions' }, [
                  h('button', {
                    key: 'detail', type: 'button', className: 'iwb-btn tiny',
                    title: '查看详情与操作',
                    onClick: function () { setDetail(record) },
                  }, '详情'),
                  h('button', {
                    key: 'chat', type: 'button', className: 'iwb-btn tiny',
                    title: '带入当前对话输入框',
                    onClick: function () { fillRecordToChat(record) },
                  }, [h(Icon, { key: 'i', name: 'send', size: 11 }), '带入对话']),
                ]),
              ])
            })) : h('div', { key: 'empty', className: 'iwb-rb-empty' }, [
              h(Icon, { key: 'i', name: 'image', size: 22 }),
              h('span', { key: 't' }, '还没有生成结果'),
              h('button', { key: 'b', type: 'button', className: 'iwb-btn tiny', onClick: function () { openFullWorkbench(null, '') } }, '打开完整工作台'),
            ]),
          ]),
        ]),
        detailNode,
        h(GenerateConfirmModal, {
          key: 'confirm',
          request: genConfirm.request,
          busy: genConfirm.busy,
          error: genConfirm.error,
          onCancel: genConfirm.cancel,
          onConfirm: genConfirm.confirm,
        }),
        assetTarget ? h(SaveHistoryAssetModal, {
          key: 'save-asset',
          record: assetTarget,
          toast: showToast,
          onClose: function () { setAssetTarget(null) },
        }) : null,
        roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
          key: 'role-ref',
          record: roleRefTarget.record,
          mode: roleRefTarget.mode || 'ref',
          defaultRoleId: roleRefTarget.defaultRoleId || '',
          defaultRefRole: roleRefTarget.defaultRefRole || '',
          defaultLabel: roleRefTarget.defaultLabel || '',
          roles: roleOptions,
          toast: showToast,
          onClose: function () { setRoleRefTarget(null) },
          onSaved: function () { /* 角色库刷新由下一次打开角色面板完成 */ },
        }) : null,
        toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind) }, toast.message) : null,
      ])
    }

    function ImageWorkbenchSettings() {
      const [config, setConfig] = useState(null)
      const [providers, setProviders] = useState([])
      const [drafts, setDrafts] = useState({})
      const [providerId, setProviderId] = useState('')
      const [selected, setSelected] = useState('')
      const [storage, setStorage] = useState(null)
      const [stats, setStats] = useState(null)
      const [promptAssist, setPromptAssist] = useState(null)
      const [roleAssist, setRoleAssist] = useState(null)
      const [visionAssist, setVisionAssist] = useState(null)
      const [creativeSkills, setCreativeSkills] = useState([])
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [busy, setBusy] = useState('')
      const [result, setResult] = useState(null)
      const backupRef = useRef(null)

      const applyConfig = useCallback(function (r, keepId) {
        const list = Array.isArray(r && r.providers) ? r.providers : []
        const cfg = (r && r.config) || {}
        const nextDrafts = {}
        for (const p of list) {
          if (p && p.id) nextDrafts[p.id] = providerDraftConfig(cfg, p.id, p)
        }
        const active = keepId && nextDrafts[keepId] ? keepId : ((cfg.activeProvider && nextDrafts[cfg.activeProvider]) ? cfg.activeProvider : (list[0] ? list[0].id : ''))
        if (active && !nextDrafts[active]) nextDrafts[active] = providerDraftConfig(cfg, active, list.find(function (p) { return p.id === active }) || null)
        setConfig(cfg)
        setProviders(list)
        setDrafts(nextDrafts)
        setProviderId(active)
        setSelected(active)
      }, [])

      const load = useCallback(function () {
        setLoading(true)
        setError('')
        return Promise.all([
          apiGet('/config'),
          apiGet('/storage'),
          apiGet('/state'),
        ]).then(function (arr) {
          applyConfig(arr[0], selected || null)
          const st = arr[1] || {}
          setStorage(storageToDraft(st.storage, st.stats))
          setStats(st.stats || null)
          setPromptAssist((arr[2] && arr[2].options && arr[2].options.promptAssist) || null)
          setRoleAssist((arr[2] && arr[2].options && arr[2].options.roleAssist) || null)
          setVisionAssist((arr[2] && arr[2].options && arr[2].options.visionAssist) || null)
          setCreativeSkills((arr[2] && arr[2].options && Array.isArray(arr[2].options.creativeSkills)) ? arr[2].options.creativeSkills : [])
        }).catch(function (e) {
          setError(String((e && e.message) || e))
        }).finally(function () { setLoading(false) })
      }, [applyConfig, selected])

      useEffect(function () { load() }, [])

      const draft = drafts[providerId] || null
      const desc = providers.find(function (p) { return p && p.id === providerId; }) || null
      const defs = (desc && desc.defaults) || {}
      const configKeys = Object.keys(defs).filter(function (k) { return k !== 'apiKey' && k !== 'apiKeyEnv'; })

      function switchProvider(id) {
        setProviderId(id)
        if (!drafts[id] && config) {
          const next = providerDraftConfig(config, id, providers.find(function (p) { return p.id === id; }) || null)
          setDrafts(function (prev) { return Object.assign({}, prev, { [id]: next }) })
        }
        setResult(null)
      }

      function updateDraft(patch) {
        if (!draft) return
        const next = Object.assign({}, draft, patch)
        setDrafts(function (prev) { return Object.assign({}, prev, { [next.providerId]: next }) })
      }

      function updateConfigValue(key, value) {
        if (!draft) return
        const values = Object.assign({}, draft.configValues || {}, { [key]: value })
        updateDraft({ configValues: values })
      }

      async function saveModel() {
        if (!draft || busy) return
        setBusy('model')
        setResult(null)
        try {
          const r = await apiPost('/config', {
            activeProvider: draft.providerId,
            providers: { [draft.providerId]: providerConfigPatch(draft, desc) },
            defaults: defaultsPatch(draft),
            clearKey: !!draft.clearKey,
            clearKeyProvider: draft.providerId,
          })
          applyConfig(r, draft.providerId)
          setResult({ ok: true, message: '模型配置已保存' })
        } catch (e) {
          setResult({ ok: false, message: String((e && e.message) || e) })
        } finally { setBusy('') }
      }

      async function testModel() {
        if (!draft || busy) return
        setBusy('test')
        setResult(null)
        try {
          const r = await apiPost('/config/test', { patch: draftPatch(draft, desc), probe: false })
          setResult({ ok: r && r.ok !== false, message: (r && r.message) || (r && r.ok ? '连接校验通过' : '连接校验未通过') })
        } catch (e) {
          setResult({ ok: false, message: String((e && e.message) || e) })
        } finally { setBusy('') }
      }

      function updateStorage(key, value) {
        setStorage(function (prev) { return prev ? Object.assign({}, prev, { [key]: value }) : prev })
      }

      async function saveStorage() {
        if (!storage || busy || !storage.current || !storage.current.controllable) return
        setBusy('storage')
        setResult(null)
        try {
          const r = await apiPost('/storage', {
            root: storage.root,
            libraryDir: storage.libraryDir,
            outputsDir: storage.outputsDir,
            migrate: !!storage.migrate,
          })
          setStorage(storageToDraft(r && r.storage, r && r.stats))
          setStats((r && r.stats) || stats)
          setResult({ ok: true, message: '存储位置已更新' })
        } catch (e) {
          setResult({ ok: false, message: String((e && e.message) || e) })
        } finally { setBusy('') }
      }

      async function exportBackup() {
        if (busy) return
        setBusy('backup')
        setResult(null)
        try {
          const res = await fetch(API + '/backup/export?full=1', { credentials: 'same-origin' })
          if (!res.ok) throw new Error('HTTP ' + res.status)
          const blob = await res.blob()
          const disp = res.headers.get('content-disposition') || ''
          const m = /filename="([^"]+)"/.exec(disp)
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = m ? m[1] : ('dsh-image-workbench-backup-' + Date.now() + '.zip')
          document.body.appendChild(a)
          a.click()
          a.remove()
          setTimeout(function () { URL.revokeObjectURL(url) }, 1000)
          setResult({ ok: true, message: '完整备份已导出' })
        } catch (e) {
          setResult({ ok: false, message: String((e && e.message) || e) })
        } finally { setBusy('') }
      }

      async function importBackup(file) {
        if (!file || busy) return
        setBusy('import')
        setResult(null)
        try {
          const res = await fetch(API + '/backup/import', {
            method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/zip' }, body: file,
          })
          const data = await res.json().catch(function () { return null })
          if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status))
          setResult({ ok: true, message: '备份导入完成：角色 ' + (data.rolesImported || 0) + ' 个，素材 ' + (data.libraryImported || 0) + ' 个' })
          await load()
        } catch (e) {
          setResult({ ok: false, message: String((e && e.message) || e) })
        } finally { setBusy('') }
      }

      if (loading && !draft) {
        return h('div', { className: 'iwb-settings-page' }, h('div', { className: 'iwb-settings-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '读取配置中…']))
      }
      if (error && !draft) {
        return h('div', { className: 'iwb-settings-page' }, h('div', { className: 'iwb-error-banner' }, [
          h('span', { key: 't' }, '读取配置失败：' + error),
          h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: load }, '重试'),
        ]))
      }
      return h('div', { className: 'iwb-settings-page' }, [
        result ? h('div', { key: 'result', className: cx('iwb-settings-msg', result.ok ? 'ok' : 'bad') }, result.message) : null,
        h('section', { key: 'model', className: 'iwb-settings-card' }, [
          h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
            h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'sparkles', size: 15 }), '模型服务']),
            h('span', { key: 's', className: 'iwb-settings-card-sub' }, draft && draft.hasKey ? ('Key ' + (draft.keyHint || '已保存')) : '未配置 Key'),
          ]),
          h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
            h(Field, { key: 'provider', label: '生图 Provider' },
              h('select', {
                className: 'iwb-input', value: providerId, onChange: function (e) { switchProvider(e.target.value) },
              }, providers.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))),
            draft ? h(Field, { key: 'key', label: 'API Key', hint: draft.hasKey ? '已保存；留空不修改。来源：' + (draft.keySource || '本地') : '还没有配置 Key' },
              h('div', { key: 'krow', className: 'iwb-settings-inline' }, [
                h('input', {
                  key: 'i', type: 'password', className: 'iwb-input', value: draft.apiKey || '',
                  placeholder: draft.hasKey ? '已保存，留空不修改' : '输入 API Key',
                  onChange: function (e) { updateDraft({ apiKey: e.target.value, clearKey: false }) },
                }),
                draft.hasKey ? h('button', {
                  key: 'c', type: 'button', className: cx('iwb-btn small', draft.clearKey && 'danger'),
                  onClick: function () { updateDraft({ clearKey: !draft.clearKey, apiKey: '' }) },
                }, draft.clearKey ? '将清除' : '清除 Key') : null,
              ])) : null,
            draft && configKeys.length ? h('div', { key: 'fields', className: 'iwb-settings-grid2' }, configKeys.map(function (key) {
              const value = (draft.configValues || {})[key]
              const def = defs[key]
              if (typeof def === 'boolean') {
                return h('label', { key: key, className: 'iwb-settings-check' }, [
                  h('input', { type: 'checkbox', checked: !!value, onChange: function (e) { updateConfigValue(key, e.target.checked) } }),
                  key,
                ])
              }
              if (def && typeof def === 'object') return null
              return h(Field, { key: key, label: key }, h('input', {
                type: typeof def === 'number' ? 'number' : 'text', className: 'iwb-input',
                value: value === undefined || value === null ? '' : String(value),
                onChange: function (e) { updateConfigValue(key, typeof def === 'number' ? Number(e.target.value) : e.target.value) },
              }))
            })) : null,
            draft ? h('div', { key: 'defaults', className: 'iwb-settings-grid2' }, [
              h(Field, { key: 'aspect', label: '默认画幅' }, h('select', { className: 'iwb-input', value: draft.aspect, onChange: function (e) { updateDraft({ aspect: e.target.value }) } },
                (desc && desc.capabilities && desc.capabilities.aspects ? desc.capabilities.aspects : ASPECTS).map(function (a) { return h('option', { key: a, value: a }, a) }))),
              h(Field, { key: 'res', label: '默认分辨率' }, h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { updateDraft({ resolution: e.target.value }) } },
                (desc && desc.capabilities && desc.capabilities.resolutions ? desc.capabilities.resolutions : RESOLUTIONS).map(function (r) { return h('option', { key: r, value: r }, r) }))),
            ]) : null,
            draft ? h('label', { key: 'confirm', className: 'iwb-settings-check' }, [
              h('input', { type: 'checkbox', checked: !!draft.agentConfirmBeforeGenerate, onChange: function (e) { updateDraft({ agentConfirmBeforeGenerate: e.target.checked }) } }),
              'Agent 生图二次确认（调用模型前弹出原生确认 / 提示词确认）',
            ]) : null,
            promptAssist ? h('div', { key: 'assist', className: 'iwb-settings-hint' }, promptAssist.available ? ('提示词 AI 优化使用 DSH 对话模型：' + (promptAssist.model || '当前模型')) : '提示词 AI 优化当前不可用（DSH 未选择对话模型）') : null,
            roleAssist ? h('div', { key: 'role-assist-status', className: 'iwb-settings-hint' }, roleAssist.available
              ? ('角色 AI 助手使用 DSH 对话模型：' + (roleAssist.model || '当前模型') + (roleAssist.visionAvailable ? ' · 支持结合参考图识别' : (' · ' + (roleAssist.visionReason || '当前模型不支持图片识别，可使用 AI 帮写 / 润色'))))
              : '角色 AI 助手当前不可用（DSH 未选择对话模型）') : null,
            visionAssist ? h('div', { key: 'vision-assist-status', className: 'iwb-settings-hint' }, visionAssist.available
              ? (visionAssist.visionAvailable
                ? ('AI 评图 / 参考图理解可用：' + (visionAssist.model || '当前对话模型'))
                : ('AI 评图 / 参考图理解不可用：' + (visionAssist.visionReason || '当前对话模型不支持图片输入')))
              : 'AI 评图 / 参考图理解不可用：DSH 未选择对话模型') : null,
            creativeSkills.length ? h('div', { key: 'skills-status', className: 'iwb-settings-hint' }, 'DSH 创作 Skills 已注册：' + creativeSkills.map(function (s) { return s.name }).join(' · ')) : null,
            h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
              h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy, onClick: saveModel }, busy === 'model' ? '保存中…' : '保存模型配置'),
              h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: testModel }, busy === 'test' ? '校验中…' : '测试连接'),
            ]),
          ]),
        ]),
        h('section', { key: 'storage', className: 'iwb-settings-card' }, [
          h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
            h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'folder', size: 15 }), '存储位置']),
            h('span', { key: 's', className: 'iwb-settings-card-sub' }, storage ? storageSourceLabel(storage.current) : ''),
          ]),
          h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
            storage ? h('div', { key: 'fields', className: 'iwb-settings-grid2' }, [
              h(Field, { key: 'root', label: '数据根目录', hint: '默认 ' + (storage.defaultRoot || '') }, h('input', {
                type: 'text', className: 'iwb-input', value: storage.root || '', onChange: function (e) { updateStorage('root', e.target.value) },
              })),
              h(Field, { key: 'lib', label: '素材库目录（可选）' }, h('input', {
                type: 'text', className: 'iwb-input', value: storage.libraryDir || '', placeholder: '留空跟随根目录', onChange: function (e) { updateStorage('libraryDir', e.target.value) },
              })),
              h(Field, { key: 'out', label: '输出目录（可选）' }, h('input', {
                type: 'text', className: 'iwb-input', value: storage.outputsDir || '', placeholder: '留空跟随根目录', onChange: function (e) { updateStorage('outputsDir', e.target.value) },
              })),
            ]) : null,
            storage ? h('label', { key: 'migrate', className: 'iwb-settings-check' }, [
              h('input', { type: 'checkbox', checked: !!storage.migrate, onChange: function (e) { updateStorage('migrate', e.target.checked) } }),
              '迁移现有数据到新位置（copy → 校验 → 切换指针 → 删除旧数据）',
            ]) : null,
            stats ? h('div', { key: 'stats', className: 'iwb-settings-hint' }, '当前占用：' + formatBytes(stats.totalBytes || stats.bytes || 0) + (stats.files ? (' · ' + stats.files + ' 个文件') : '')) : null,
            h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
              h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy || !storage || !storage.current || !storage.current.controllable, onClick: saveStorage }, busy === 'storage' ? '保存中…' : '保存存储位置'),
              h('button', { key: 'export', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: exportBackup }, busy === 'backup' ? '导出中…' : '导出完整备份'),
              h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { if (backupRef.current) backupRef.current.click() } }, busy === 'import' ? '导入中…' : '导入备份'),
              h('input', {
                key: 'file', ref: backupRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
                onChange: function (e) { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) importBackup(file) },
              }),
            ]),
            storage && !storage.current.controllable ? h('div', { key: 'ro', className: 'iwb-settings-hint' }, '当前存储位置由环境变量或测试模式固定，无法在界面修改。') : null,
          ]),
        ]),
      ])
    }

    // ---- 聊天工具卡片 ---------------------------------------------------------

    function readToolArg(args, key) {
      try {
        if (!args) return ''
        if (typeof args.text === 'function') return args.text(key) || ''
        if (typeof args[key] === 'string') return args[key]
      } catch (e) { /* ignore */ }
      return ''
    }

    function ToolImageThumb(props) {
      const url = useBlobUrl(historyImagePath(props.id, props.index || 0))
      if (!url) return h('div', { className: 'iwb-tool-thumb-ph' }, h('span', { className: 'iwb-spinner' }))
      return h('img', { src: url, alt: props.alt || '生成结果', className: 'iwb-tool-thumb-img' })
    }

    function WorkbenchToolRow(props) {
      const phase = props && props.phase
      const block = props && props.block
      const meta = (block && block.meta) || {}
      const tool = meta.workbenchTool || ''
      const action = meta.action || ''
      const titleMap = {
        role_manage: { list: '角色库', get: '角色设定', create: '创建角色', update: '更新角色', favorite: '收藏角色', generate: '生成角色参考图', consistency: '角色一致性测试', addRefFromHistory: '设为角色参考图', rollback: '回滚角色版本' },
        asset_manage: { extract: '提取素材', saveHistory: '保存到素材库', use: '标记素材使用' },
        image_batch_generate: { '': '批量生图' },
        workbench_draft_update: { '': '更新工作台草稿' },
        image_review: { '': 'AI 评图' },
        reference_analyze: { '': '参考图理解' },
        reference_save_asset: { '': '保存参考素材' },
        project_manage: { list: '项目列表', get: '项目设定', create: '创建项目', update: '更新项目', delete: '删除项目', set_active: '切换项目', clear_active: '取消项目' },
        storyboard_manage: { list: '分镜列表', get: '分镜详情', add_shots: '添加镜头', update_shot: '更新镜头', remove_shot: '删除镜头', attach_result: '回填镜头结果', apply_shot: '载入镜头' },
      }
      const toolTitle = tool === 'image_batch_generate'
        ? '批量生图'
        : ((titleMap[tool] && titleMap[tool][action]) || (tool === 'role_manage' ? '角色操作' : tool === 'asset_manage' ? '素材操作' : (tool ? '图片工作台' : '图片工作台')))
      const prompt = meta.apiPrompt || meta.fullPrompt || meta.prompt || ''
      if (phase === 'preparing') {
        return h('div', { className: 'iwb-toolcard' }, [
          h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '准备' + toolTitle + '…']),
        ])
      }
      if (phase === 'start') {
        return h('div', { className: 'iwb-toolcard' }, [
          h('div', { key: 'h', className: 'iwb-tool-head' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在执行' + toolTitle + '…']),
          prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
        ])
      }
      if (phase !== 'result') return null
      if (meta.pending || meta.requiresConfirmation) {
        const prompts = Array.isArray(meta.prompts) ? meta.prompts : []
        return h('div', { className: 'iwb-toolcard' }, [
          h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '等待确认 · ' + toolTitle]),
          prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
          prompts.length ? h('div', { key: 'ps', className: 'iwb-tool-prompts' }, prompts.map(function (item, i) {
            return h('div', { key: i, className: 'iwb-tool-prompt' }, (i + 1) + '. ' + (item.apiPrompt || item.fullPrompt || item.prompt || ''))
          })) : null,
          h('div', { key: 'm', className: 'iwb-tool-msg' }, meta.message || '请在对话中确认后继续执行'),
          meta.model ? h('div', { key: 'f', className: 'iwb-tool-foot' }, meta.model) : null,
        ])
      }
      if (meta.ok === false) {
        const message = meta.error || meta.jobError || meta.message || (block && block.isError ? String(block.error || '操作失败') : '操作失败')
        return h('div', { className: 'iwb-toolcard' }, [
          h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'x', size: 14 }), toolTitle + '未完成']),
          h('div', { key: 'm', className: 'iwb-tool-msg' }, message),
        ])
      }
      const images = Array.isArray(meta.images) ? meta.images : []
      const entries = Array.isArray(meta.items) ? meta.items : []
      const summary = []
      if (meta.role && meta.role.name) summary.push('角色：' + meta.role.name)
      if (meta.entry && meta.entry.name) summary.push('素材：' + meta.entry.name + (meta.category ? '（' + meta.category + '）' : ''))
      if (meta.jobId) summary.push('任务 ' + String(meta.jobId).slice(0, 18) + (meta.jobStatus || meta.status ? ' · ' + (meta.jobStatus || meta.status) : ''))
      if (meta.count && tool === 'image_batch_generate') summary.push(meta.count + ' 项')
      if (meta.count && action === 'consistency') summary.push(meta.count + ' 个测试场景')
      return h('div', { className: 'iwb-toolcard' }, [
        h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), toolTitle + '完成']),
        images.length ? h('div', { key: 'imgs', className: 'iwb-tool-media-grid' }, images.map(function (id) {
          return h('div', { key: id, className: 'iwb-tool-thumb' }, h(ToolImageThumb, { id: id, alt: prompt || toolTitle }))
        })) : null,
        summary.length ? h('div', { key: 'sum', className: 'iwb-tool-summary' }, summary.join(' · ')) : null,
        prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
        entries.length ? h('div', { key: 'items', className: 'iwb-tool-items' }, entries.slice(0, 6).map(function (x) {
          return h('span', { key: x.id || x.name, className: 'iwb-tool-item' }, (x.favorite ? '★ ' : '') + (x.name || x.id || '角色'))
        })) : null,
        meta.message || meta.summary ? h('div', { key: 'm', className: 'iwb-tool-msg' }, meta.message || meta.summary) : null,
        meta.model || (meta.roleId || meta.role && meta.role.id) ? h('div', { key: 'f', className: 'iwb-tool-foot' }, [
          meta.model ? meta.model + ' · ' : '',
          (meta.roleId || (meta.role && meta.role.id)) ? String(meta.roleId || meta.role.id).slice(0, 18) : '',
        ].join('')) : null,
      ])
    }

    function ImageGenRow(props) {
      const phase = props && props.phase
      const block = props && props.block
      const args = props && props.args
      const meta = (block && block.meta) || {}
      const prompt = meta.apiPrompt || meta.fullPrompt || readToolArg(args, 'prompt') || meta.prompt || ''
      const id = meta.id || ''
      const ok = phase === 'result' ? meta.ok !== false && !!id : false
      const urlPath = ok ? historyImagePath(id, 0) : ''
      const url = useBlobUrl(urlPath)

      if (phase === 'preparing') {
        return h('div', { className: 'iwb-toolcard' }, [h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '准备生成图片…'])])
      }
      if (phase === 'start') {
        return h('div', { className: 'iwb-toolcard' }, [
          h('div', { key: 'h', className: 'iwb-tool-head' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在生成图片…']),
          prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
        ])
      }
      if (phase === 'result') {
        if (meta.requiresConfirmation || meta.pending) {
          const pendingPrompt = meta.apiPrompt || meta.fullPrompt || prompt
          return h('div', { className: 'iwb-toolcard' }, [
            h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '等待确认提示词']),
            pendingPrompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, pendingPrompt) : null,
            h('div', { key: 'm', className: 'iwb-tool-msg' }, meta.message || '请在对话中确认提示词后继续生成'),
            meta.model ? h('div', { key: 'f', className: 'iwb-tool-foot' }, meta.model) : null,
          ])
        }
        if (!ok) {
          const message = meta.message || (block && block.isError ? String(block.error || '生成失败') : '没有生成图片')
          return h('div', { className: 'iwb-toolcard' }, [
            h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'x', size: 14 }), '图片未生成']),
            h('div', { key: 'm', className: 'iwb-tool-msg' }, message),
          ])
        }
        return h('div', { className: 'iwb-toolcard' }, [
          h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '已生成图片']),
          url ? h('div', { key: 'm', className: 'iwb-tool-media' }, h('img', { src: url, alt: prompt || '生成图片' })) : h('div', { key: 'l', className: 'iwb-tool-msg' }, '图片加载中…'),
          h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt),
          h('div', { key: 'f', className: 'iwb-tool-foot' }, [
            meta.model ? meta.model + ' · ' : '',
            id ? id.slice(0, 18) : '',
          ].join('')),
        ])
      }
      return null
    }

    // ---- 样式 -----------------------------------------------------------------

    const CSS = `
    .iwb-root, .iwb-toolcard, .iwb-global-toast, .iwb-settings-page {
      --iwb-bg: #11100f;
      --iwb-panel: #181714;
      --iwb-panel-2: #211f1b;
      --iwb-line: rgba(255,255,255,.075);
      --iwb-line-2: rgba(255,255,255,.145);
      --iwb-text: #f1eee8;
      --iwb-muted: #a8a198;
      --iwb-faint: #777067;
      --iwb-accent: #e08a68;
      --iwb-accent-soft: rgba(224,138,104,.14);
      --iwb-primary: #c15e3b;
      --iwb-primary-hover: #d06c47;
      --iwb-accent-2: #7fa68c;
      --iwb-ok: #6aae8a;
      --iwb-bad: #e0675d;
      --iwb-warn: #d6a15a;
      font-family: "Inter", "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
    }
    .iwb-root {
      height: 100%; width: 100%; min-height: 520px; box-sizing: border-box;
      display: flex; flex-direction: column; overflow: hidden;
      background: var(--iwb-bg);
      color: var(--iwb-text);
      font-size: 13px; color-scheme: dark;
      container-type: inline-size;
    }
    .iwb-root *, .iwb-root *::before, .iwb-root *::after { box-sizing: border-box; }
    .iwb-root button, .iwb-root input, .iwb-root textarea, .iwb-root select { font: inherit; }
    .iwb-root button { -webkit-tap-highlight-color: transparent; }
    .iwb-root ::-webkit-scrollbar { width: 7px; height: 7px; }
    .iwb-root ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.14); border-radius: 8px; }
    .iwb-root ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.24); }
    .iwb-root ::-webkit-scrollbar-track { background: transparent; }

    .iwb-topbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 10px 18px; background: linear-gradient(180deg, #181d2b 0%, #121620 100%); border-bottom: 1px solid var(--iwb-line); flex-shrink: 0; box-shadow: 0 10px 28px rgba(0,0,0,.15); }
    .iwb-brand { display: flex; align-items: center; gap: 11px; min-width: 0; flex: 1 1 auto; }
    .iwb-brand > .iwb-tx { min-width: 0; }
    .iwb-logo { width: 36px; height: 36px; border-radius: 11px; display: flex; align-items: center; justify-content: center; color: #fff; background: linear-gradient(135deg, #8674ff 0%, #5c7df5 55%, #4aa6ee 100%); box-shadow: 0 8px 22px rgba(99,108,246,.32), inset 0 1px 0 rgba(255,255,255,.22); border: 1px solid rgba(255,255,255,.14); flex-shrink: 0; }
    .iwb-title { font-size: 15px; font-weight: 700; letter-spacing: .2px; white-space: nowrap; }
    .iwb-subtitle { font-size: 11px; color: var(--iwb-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-top-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .iwb-workspace-switch { display: flex; gap: 3px; padding: 3px; border-radius: 11px; background: rgba(5,8,14,.34); border: 1px solid var(--iwb-line); flex-shrink: 0; box-shadow: inset 0 1px 4px rgba(0,0,0,.24); }
    .iwb-ws-btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 13px; border-radius: 8px; border: 0; background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 12px; font-weight: 500; white-space: nowrap; transition: background .18s, color .18s, box-shadow .18s, transform .12s; }
    .iwb-ws-btn:hover { color: var(--iwb-text); background: rgba(255,255,255,.055); }
    .iwb-ws-btn:active { transform: translateY(1px); }
    .iwb-ws-btn.active { color: #fff; background: linear-gradient(135deg, rgba(139,124,246,.42), rgba(93,131,244,.30)); box-shadow: inset 0 0 0 1px rgba(139,124,246,.42), 0 3px 10px rgba(0,0,0,.2); }
    .iwb-status-pill { display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 10px; border-radius: 10px; background: linear-gradient(180deg, rgba(255,255,255,.065), rgba(255,255,255,.035)); border: 1px solid var(--iwb-line); color: var(--iwb-muted); cursor: pointer; max-width: 380px; white-space: nowrap; transition: border-color .18s, background .18s, box-shadow .18s, transform .12s; }
    .iwb-status-pill:hover { border-color: rgba(139,124,246,.38); color: var(--iwb-text); background: linear-gradient(180deg, rgba(255,255,255,.09), rgba(255,255,255,.045)); box-shadow: 0 4px 14px rgba(0,0,0,.16); transform: translateY(-1px); }
    .iwb-status-pill:active { transform: translateY(0); }
    .iwb-status-pill.warn { border-color: rgba(242,179,95,.35); }
    .iwb-status-provider { max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
    .iwb-status-gear { display: inline-flex; align-items: center; color: var(--iwb-faint); margin-left: 2px; transition: color .18s, transform .2s; }
    .iwb-status-pill:hover .iwb-status-gear { color: #cfc8ff; transform: rotate(20deg); }
    .iwb-top-divider { width: 1px; height: 20px; background: var(--iwb-line); flex-shrink: 0; }
    .iwb-task-entry { height: 32px; padding: 0 10px; font-size: 12px; border-radius: 10px; }
    .iwb-task-entry.active { border-color: rgba(139,124,246,.42); background: rgba(139,124,246,.14); color: #e2ddff; }
    .iwb-task-entry.active:hover:not(:disabled) { background: rgba(139,124,246,.22); }
    .iwb-task-label { max-width: 150px; overflow: hidden; text-overflow: ellipsis; }
    .iwb-task-count { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px; padding: 0 5px; border-radius: 999px; background: var(--iwb-accent); color: #fff; font-size: 10px; line-height: 1; box-shadow: 0 2px 6px rgba(93,112,246,.3); }
    .iwb-status-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--iwb-ok); flex-shrink: 0; box-shadow: 0 0 0 3px rgba(82,211,162,.12); }
    .iwb-status-dot.bad { background: var(--iwb-warn); box-shadow: 0 0 0 3px rgba(242,179,95,.12); }
    .iwb-status-model { color: var(--iwb-faint); font-family: ui-monospace, Consolas, monospace; font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; }
    .iwb-key-ok { color: var(--iwb-ok); font-size: 11px; }
    .iwb-key-bad { color: var(--iwb-warn); font-size: 11px; }
    @container (max-width: 1120px) {
      .iwb-topbar { padding: 10px 14px; gap: 10px; }
      .iwb-subtitle { display: none; }
      .iwb-status-model { display: none; }
      .iwb-status-pill { max-width: 270px; padding: 0 9px; }
      .iwb-ws-btn { padding: 0 9px; }
      .iwb-top-actions { gap: 6px; }
    }
    @container (max-width: 980px) {
      .iwb-brand > .iwb-tx { display: none; }
      .iwb-status-pill .iwb-key-ok, .iwb-status-pill .iwb-key-bad { display: none; }
      .iwb-workspace-switch { padding: 3px; }
      .iwb-ws-btn { padding: 0 7px; font-size: 11px; gap: 4px; }
      .iwb-task-label { max-width: 90px; }
    }

    .iwb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--iwb-line-2); background: linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035)); color: var(--iwb-text); cursor: pointer; white-space: nowrap; font-weight: 500; box-shadow: inset 0 1px 0 rgba(255,255,255,.035); transition: background .18s, border-color .18s, color .18s, box-shadow .18s, transform .12s; }
    .iwb-btn:hover:not(:disabled) { background: linear-gradient(180deg, rgba(255,255,255,.11), rgba(255,255,255,.055)); border-color: rgba(255,255,255,.22); transform: translateY(-1px); box-shadow: 0 5px 14px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.05); }
    .iwb-btn:active:not(:disabled) { transform: translateY(0); box-shadow: none; }
    .iwb-btn:disabled { opacity: .42; cursor: not-allowed; }
    .iwb-btn.primary { background: linear-gradient(135deg, #8b79ff 0%, #5f7ef6 52%, #50a5ee 100%); border-color: rgba(255,255,255,.1); color: #fff; font-weight: 600; box-shadow: 0 6px 18px rgba(93,112,246,.32), inset 0 1px 0 rgba(255,255,255,.18); }
    .iwb-btn.primary:hover:not(:disabled) { background: linear-gradient(135deg, #9584ff 0%, #6a88fa 52%, #5bb0f3 100%); border-color: rgba(255,255,255,.16); box-shadow: 0 8px 22px rgba(93,112,246,.4), inset 0 1px 0 rgba(255,255,255,.22); }
    .iwb-btn-soft { color: #dcd7ff; border-color: rgba(139,124,246,.35); background: rgba(139,124,246,.12); }
    .iwb-btn-soft:hover:not(:disabled) { background: rgba(139,124,246,.2); border-color: rgba(139,124,246,.5); }
    .iwb-btn.danger { color: #ffb4b4; border-color: rgba(255,95,109,.35); background: rgba(255,95,109,.08); }
    .iwb-btn.danger:hover:not(:disabled) { background: rgba(255,95,109,.16); border-color: rgba(255,95,109,.5); }
    .iwb-btn.danger.confirm { background: linear-gradient(135deg, #c23d4c, #9c2e3b); border-color: transparent; color: #fff; box-shadow: 0 5px 14px rgba(180,56,70,.28); }
    .iwb-btn.small { height: 28px; padding: 0 10px; font-size: 12px; border-radius: 8px; }
    .iwb-btn.tiny { height: 25px; padding: 0 8px; font-size: 11px; border-radius: 7px; }
    .iwb-btn.big { flex: 1; height: 40px; font-size: 14px; letter-spacing: .2px; }
    .iwb-icon-btn { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); color: var(--iwb-muted); cursor: pointer; transition: color .18s, border-color .18s, background .18s, transform .12s, box-shadow .18s; }
    .iwb-icon-btn:hover:not(:disabled) { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.075); transform: translateY(-1px); }
    .iwb-icon-btn:active:not(:disabled) { transform: translateY(0); }
    .iwb-icon-btn:disabled { opacity: .4; cursor: not-allowed; }
    .iwb-icon-btn.tiny { width: 26px; height: 26px; border-radius: 7px; padding: 0; font-size: 10px; flex-shrink: 0; }
    .iwb-icon-btn.tiny.danger { color: #ffb4b4; border-color: rgba(255,95,109,.4); background: rgba(255,95,109,.12); width: auto; padding: 0 5px; }
    .iwb-spinning { animation: iwb-spin .8s linear infinite; }
    .iwb-side-head-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .iwb-shelf-row { display: flex; align-items: center; gap: 4px; }
    .iwb-shelf-row > .iwb-asset-card { flex: 1; min-width: 0; width: auto; }
    .iwb-shelf-row-actions { display: flex; flex-direction: column; gap: 3px; flex-shrink: 0; }

    .iwb-library-layout { position: relative; display: grid; grid-template-columns: minmax(190px, 230px) minmax(0, 1fr) minmax(290px, 350px); gap: 12px; padding: 12px 16px 8px; flex: 1; min-height: 0; overflow: hidden; }
    .iwb-lib-side-actions { display: flex; gap: 7px; padding: 0 12px 10px; flex-shrink: 0; }
    .iwb-lib-side-actions .iwb-btn { flex: 1; justify-content: center; }
    .iwb-lib-nav { flex: 1; min-height: 0; overflow-y: auto; padding: 0 10px 10px; display: flex; flex-direction: column; gap: 13px; }
    .iwb-lib-nav-section { display: flex; flex-direction: column; gap: 3px; }
    .iwb-lib-nav-title { font-size: 10.5px; color: var(--iwb-faint); font-weight: 600; padding: 0 7px 4px; letter-spacing: .45px; }
    .iwb-lib-nav-item { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 32px; padding: 0 9px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 12px; text-align: left; transition: color .16s, background .16s, border-color .16s; }
    .iwb-lib-nav-item:hover { color: var(--iwb-text); background: rgba(255,255,255,.05); }
    .iwb-lib-nav-item.active { color: #e7e3ff; background: linear-gradient(90deg, rgba(139,124,246,.22), rgba(139,124,246,.1)); border-color: rgba(139,124,246,.36); }
    .iwb-lib-nav-item.active::before { content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; border-radius: 3px; background: var(--iwb-accent); box-shadow: 0 0 8px rgba(139,124,246,.55); }
    .iwb-lib-count { min-width: 24px; padding: 1px 6px; border-radius: 999px; background: rgba(255,255,255,.055); font-size: 10.5px; color: var(--iwb-faint); text-align: center; }
    .iwb-lib-nav-item.active .iwb-lib-count { color: #dcd7ff; background: rgba(139,124,246,.22); }
    .iwb-lib-tag-list { display: flex; flex-wrap: wrap; gap: 5px; padding: 0 4px; }
    .iwb-lib-main { min-width: 0; }
    .iwb-lib-toolbar { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--iwb-line); background: rgba(255,255,255,.012); flex-shrink: 0; flex-wrap: wrap; }
    .iwb-lib-toolbar .iwb-lib-search { flex: 1 1 160px; min-width: 128px; }
    .iwb-lib-toolbar .iwb-lib-sort { flex: 0 0 98px; width: 98px; min-width: 0; }
    .iwb-lib-count-text { margin-left: auto; padding: 3px 8px; border-radius: 999px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.035); font-size: 11px; color: var(--iwb-muted); white-space: nowrap; }
    .iwb-lib-batchbar { display: flex; align-items: center; gap: 7px; padding: 8px 12px; border-bottom: 1px solid rgba(139,124,246,.24); background: linear-gradient(90deg, rgba(139,124,246,.14), rgba(93,131,244,.06)); flex-shrink: 0; flex-wrap: wrap; box-shadow: inset 0 1px 0 rgba(255,255,255,.035); }
    .iwb-lib-batch-count { padding: 2px 8px; border-radius: 999px; background: rgba(139,124,246,.22); font-size: 11.5px; font-weight: 600; color: #e7e3ff; }
    .iwb-lib-batchbar .iwb-input { width: 104px; }
    .iwb-library-content { flex: 1; min-height: 0; overflow-y: auto; padding: 13px; background: linear-gradient(180deg, rgba(255,255,255,.012), transparent 120px); }
    .iwb-library-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(146px, 1fr)); gap: 12px; align-content: start; }
    .iwb-lib-card { position: relative; display: flex; flex-direction: column; border: 1px solid var(--iwb-line); border-radius: 13px; background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.022)); overflow: hidden; cursor: pointer; transition: border-color .18s, background .18s, transform .18s, box-shadow .18s; }
    .iwb-lib-card:hover { border-color: var(--iwb-line-2); background: linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035)); transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,.22); }
    .iwb-lib-card:active { transform: translateY(-1px); }
    .iwb-lib-card.active { border-color: rgba(139,124,246,.78); box-shadow: 0 0 0 1px rgba(139,124,246,.28), 0 10px 24px rgba(0,0,0,.18); }
    .iwb-lib-card.checked { border-color: rgba(98,214,196,.7); box-shadow: 0 0 0 1px rgba(98,214,196,.22); }
    .iwb-lib-cover { position: relative; aspect-ratio: 3 / 4; background: linear-gradient(145deg, #0c0f16, #090b10); display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .iwb-lib-cover .iwb-img { width: 100%; height: 100%; object-fit: contain; display: block; transition: transform .25s ease; }
    .iwb-lib-card:hover .iwb-lib-cover .iwb-img { transform: scale(1.025); }
    .iwb-lib-img-count { position: absolute; right: 7px; bottom: 7px; font-size: 10px; background: rgba(8,10,15,.74); border: 1px solid rgba(255,255,255,.18); color: #eef1f8; padding: 2px 7px; border-radius: 999px; backdrop-filter: blur(4px); }
    .iwb-lib-check { position: absolute; left: 8px; top: 8px; z-index: 2; appearance: none; -webkit-appearance: none; width: 18px; height: 18px; margin: 0; border-radius: 5px; border: 1.5px solid rgba(255,255,255,.62); background: rgba(8,11,17,.55); cursor: pointer; backdrop-filter: blur(4px); transition: background .15s, border-color .15s, box-shadow .15s; }
    .iwb-lib-check:hover { border-color: #fff; }
    .iwb-lib-check:checked { border-color: transparent; background-color: var(--iwb-accent); background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12l4.5 4.5L19 7'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: center; background-size: 12px; box-shadow: 0 2px 8px rgba(139,124,246,.45); }
    .iwb-lib-fav { position: absolute; right: 7px; top: 7px; z-index: 2; width: 28px; height: 28px; border-radius: 999px; border: 1px solid rgba(255,255,255,.16); background: rgba(10,13,19,.58); color: #aab2c4; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; backdrop-filter: blur(5px); transition: color .15s, background .15s, transform .15s, border-color .15s; }
    .iwb-lib-fav:hover { color: #ffd1a1; background: rgba(10,13,19,.82); border-color: rgba(242,179,95,.45); transform: scale(1.06); }
    .iwb-lib-fav.on { color: #f2b35f; border-color: rgba(242,179,95,.45); background: rgba(42,31,18,.7); }
    .iwb-lib-fav.on svg { fill: currentColor; }
    .iwb-lib-fav-on { color: #f2b35f; border-color: rgba(242,179,95,.45); background: rgba(242,179,95,.1); }
    .iwb-lib-fav-on svg { fill: currentColor; }
    .iwb-lib-card-meta { padding: 9px 10px 10px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .iwb-lib-card-name { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-lib-card-tags { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; overflow: hidden; max-height: 36px; }
    .iwb-lib-card-tag { font-size: 10px; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .iwb-lib-more { padding: 9px 12px 13px; display: flex; justify-content: center; flex-shrink: 0; }
    .iwb-lib-detail { min-width: 0; }
    .iwb-lib-detail-body { flex: 1; min-height: 0; overflow-y: auto; padding: 11px 13px 13px; display: flex; flex-direction: column; gap: 11px; }
    .iwb-lib-detail-img { width: 100%; min-height: 130px; max-height: 280px; border: 1px solid var(--iwb-line); border-radius: 12px; background: linear-gradient(145deg, #0c0f16, #090b10); overflow: hidden; padding: 0; cursor: zoom-in; display: flex; align-items: center; justify-content: center; transition: border-color .18s, box-shadow .18s; }
    .iwb-lib-detail-img:hover { border-color: rgba(139,124,246,.45); box-shadow: 0 8px 24px rgba(0,0,0,.2); }
    .iwb-lib-detail-img .iwb-img { width: 100%; height: 100%; max-height: 278px; object-fit: contain; display: block; }
    .iwb-lib-gallery { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 2px; }
    .iwb-lib-thumb { width: 56px; height: 72px; flex: 0 0 auto; border-radius: 8px; border: 1px solid var(--iwb-line); background: #0a0c11; padding: 0; overflow: hidden; cursor: pointer; transition: border-color .15s, transform .15s, box-shadow .15s; }
    .iwb-lib-thumb:hover { border-color: var(--iwb-line-2); transform: translateY(-1px); }
    .iwb-lib-thumb.active { border-color: var(--iwb-accent); box-shadow: 0 0 0 1px rgba(139,124,246,.35), 0 3px 10px rgba(0,0,0,.22); }
    .iwb-lib-thumb .iwb-img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .iwb-lib-meta { display: flex; flex-direction: column; gap: 9px; }
    .iwb-lib-meta-row { display: flex; flex-wrap: wrap; gap: 8px 12px; font-size: 11px; color: var(--iwb-muted); }
    .iwb-lib-detail-tags { display: flex; flex-wrap: wrap; gap: 5px; }
    .iwb-lib-desc { font-size: 11.5px; line-height: 1.65; color: var(--iwb-muted); white-space: pre-wrap; word-break: break-word; border: 1px solid var(--iwb-line); border-radius: 10px; padding: 9px 10px; background: rgba(255,255,255,.022); }
    .iwb-lib-pieces { display: flex; flex-direction: column; gap: 6px; }
    .iwb-lib-piece { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--iwb-muted); padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: 8px; background: rgba(255,255,255,.025); }
    .iwb-lib-piece-edit { display: flex; flex-direction: column; gap: 6px; }
    .iwb-lib-piece-edit-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 6px; align-items: center; }
    .iwb-lib-dropzone { border: 1.5px dashed var(--iwb-line-2); border-radius: 12px; padding: 20px 14px; display: flex; flex-direction: column; align-items: center; gap: 7px; text-align: center; cursor: pointer; color: var(--iwb-muted); background: rgba(255,255,255,.018); transition: border-color .18s, background .18s, color .18s; }
    .iwb-lib-dropzone:hover, .iwb-lib-dropzone.over { border-color: rgba(139,124,246,.65); background: rgba(139,124,246,.1); color: var(--iwb-text); }
    .iwb-lib-add-files { display: flex; flex-direction: column; gap: 5px; max-height: 180px; overflow-y: auto; }
    .iwb-lib-add-file { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: 9px; background: rgba(255,255,255,.025); }
    .iwb-lib-add-file .iwb-asset-name { flex: 1; }
    .iwb-lib-add-file .iwb-asset-tag { margin-top: 0; white-space: nowrap; flex-shrink: 0; }
    .iwb-lib-dropmask { position: absolute; inset: 0; z-index: 20; border-radius: 14px; border: 2px dashed rgba(139,124,246,.75); background: rgba(13,17,26,.86); color: #e2ddff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; font-size: 14px; font-weight: 600; pointer-events: none; backdrop-filter: blur(5px); }
    .iwb-lib-detail-foot { padding: 10px 12px 12px; gap: 7px; }
    .iwb-lib-foot-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .iwb-lib-foot-row > .iwb-btn.primary { flex: 1; }
    .iwb-lib-foot-row > .iwb-btn:not(.primary):not(.small) { flex: 1; }
    .iwb-lib-foot-row > select { flex: 1 1 auto; min-width: 0; }
    .iwb-lib-foot-row > .iwb-btn.small { flex: 0 0 auto; }
    .iwb-modal.iwb-extract-modal { width: min(1320px, 96vw); height: min(880px, 92vh); max-height: 92vh; display: flex; flex-direction: column; padding: 0; overflow: hidden; }
    .iwb-extract-body { flex: 1; min-height: 0; display: flex; overflow: hidden; }
    .iwb-extract-body > .iwb-asset-layout { flex: 1; min-height: 0; padding: 10px 12px; }
    .iwb-row { display: flex; align-items: center; gap: 8px; }
    .iwb-link { color: #b9afff; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }

    .iwb-modebar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 18px; border-bottom: 1px solid var(--iwb-line); background: linear-gradient(180deg, #10141d, #0e121a); flex-shrink: 0; flex-wrap: wrap; }
    .iwb-mode-tabs { display: flex; align-items: center; gap: 4px; flex-wrap: nowrap; overflow-x: auto; max-width: 100%; scrollbar-width: thin; padding: 2px; }
    .iwb-mode-tab { display: inline-flex; align-items: center; gap: 6px; height: 31px; padding: 0 12px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 12px; font-weight: 500; transition: color .16s, background .16s, border-color .16s, box-shadow .16s, transform .12s; }
    .iwb-mode-tab:hover { color: var(--iwb-text); background: rgba(255,255,255,.055); }
    .iwb-mode-tab:active { transform: translateY(1px); }
    .iwb-mode-tab.active { color: #fff; background: linear-gradient(135deg, rgba(139,124,246,.34), rgba(93,131,244,.2)); border-color: rgba(139,124,246,.48); box-shadow: 0 3px 12px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.08); }
    .iwb-mode-goal { color: var(--iwb-faint); font-size: 11px; max-width: 380px; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .iwb-workspace { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px 8px; flex: 1; min-height: 0; overflow: hidden; }
    .iwb-workspace-no-shelf { grid-template-columns: minmax(0, 1fr) minmax(300px, 350px); }
    .iwb-asset-layout { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px; flex: 1; min-height: 0; overflow: hidden; }
    .iwb-role-layout { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px; flex: 1; min-height: 0; overflow: hidden; }
    .iwb-role-layout.iwb-role-simple { grid-template-columns: minmax(220px, 280px) minmax(0, 1fr); }
    .iwb-role-main { min-height: 0; background: linear-gradient(180deg, rgba(24,30,43,.94), var(--iwb-panel)); border: 1px solid rgba(255,255,255,.09); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 12px 32px rgba(0,0,0,.16), inset 0 1px 0 rgba(255,255,255,.025); }
    .iwb-role-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .iwb-role-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--iwb-line); background: rgba(255,255,255,.012); flex-shrink: 0; }
    .iwb-role-panel-title { font-size: 14px; font-weight: 700; }
    .iwb-role-panel-sub { color: var(--iwb-muted); font-size: 11px; margin-top: 3px; }
    .iwb-role-panel-body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 14px; }
    .iwb-role-identity { display: flex; align-items: flex-start; gap: 14px; }
    .iwb-role-identity .iwb-role-avatar { width: 76px; height: 92px; }
    .iwb-role-name-input { font-size: 16px; font-weight: 700; }
    .iwb-role-side-foot { flex-shrink: 0; padding: 8px 12px; border-top: 1px solid var(--iwb-line); display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-role-side-foot .iwb-link { border: 0; background: transparent; padding: 0; font-size: 11px; }
    .iwb-role-danger { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 8px; border-top: 1px solid var(--iwb-line); }
    .iwb-role-card { cursor: pointer; }
    .iwb-role-card.active { border-color: rgba(139,124,246,.78); background: linear-gradient(90deg, rgba(139,124,246,.18), rgba(139,124,246,.07)); box-shadow: 0 0 0 1px rgba(139,124,246,.2); }
    .iwb-role-star { width: 26px; height: 26px; border: 0; border-radius: 7px; background: transparent; color: var(--iwb-faint); cursor: pointer; font-size: 15px; line-height: 1; flex-shrink: 0; transition: background .15s, color .15s, transform .15s; }
    .iwb-role-star:hover { background: rgba(255,255,255,.08); color: #ffd1a1; transform: scale(1.06); }
    .iwb-role-star.on { color: #f2b35f; }
    .iwb-role-gen-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
    .iwb-role-gen-actions .iwb-btn { width: 100%; }
    .iwb-role-initial { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 700; color: #cfc8ff; background: rgba(139,124,246,.16); }
    .iwb-role-initial.big { font-size: 32px; }
    .iwb-role-avatar { width: 96px; height: 112px; border-radius: 12px; overflow: hidden; flex-shrink: 0; background: #0a0c11; border: 1px solid var(--iwb-line); display: flex; align-items: center; justify-content: center; }
    .iwb-role-avatar .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; display: block; }
    .iwb-role-stats { color: var(--iwb-faint); font-size: 11px; margin-top: 5px; }
    .iwb-pill { font-size: 10px; padding: 2px 7px; border-radius: 999px; border: 1px solid var(--iwb-line); color: var(--iwb-muted); background: rgba(255,255,255,.04); white-space: nowrap; }
    .iwb-pill.ok { color: #b7f3df; border-color: rgba(82,211,162,.35); background: rgba(82,211,162,.1); }
    .iwb-pill.lock { color: #ffd1a1; border-color: rgba(242,179,95,.4); background: rgba(242,179,95,.12); }
    .iwb-pill.warn { color: #ffd1a1; border-color: rgba(242,179,95,.35); background: rgba(242,179,95,.1); }
    .iwb-role-section { display: flex; flex-direction: column; gap: 8px; }
    .iwb-role-section .iwb-section-head { padding: 0; }
    .iwb-role-advanced { border: 1px solid var(--iwb-line); border-radius: 9px; padding: 8px 10px; background: rgba(255,255,255,.02); }
    .iwb-role-advanced-summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }
    .iwb-role-advanced-body { display: flex; flex-direction: column; gap: 9px; margin-top: 9px; }
    .iwb-ref-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 9px; }
    .iwb-draft-ref-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 170px)); gap: 8px; }
    .iwb-draft-ref-grid .iwb-role-ref-img { height: 96px; }
    .iwb-draft-ref-grid .iwb-role-ref-meta { padding: 6px; }
    .iwb-role-ref { border: 1px solid var(--iwb-line); border-radius: 10px; overflow: hidden; background: rgba(255,255,255,.025); }
    .iwb-role-ref.primary { border-color: rgba(82,211,162,.5); }
    .iwb-role-ref-img { height: 120px; background: #090b10; overflow: hidden; }
    .iwb-role-ref-img .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; display: block; }
    .iwb-role-ref-meta { padding: 7px 8px; display: flex; flex-direction: column; gap: 3px; }
    .iwb-role-ref-type-select { width: auto; min-width: 68px; height: 24px; padding: 0 6px; font-size: 10.5px; border-radius: 6px; }
    .iwb-role-ref-actions { min-height: 20px; }
    @media (hover: hover) and (pointer: fine) {
      .iwb-role-ref-actions .iwb-btn { opacity: 0; pointer-events: none; transition: opacity .15s; }
      .iwb-role-ref:hover .iwb-role-ref-actions .iwb-btn, .iwb-role-ref:focus-within .iwb-role-ref-actions .iwb-btn { opacity: 1; pointer-events: auto; }
    }
    .iwb-version-list { display: flex; flex-direction: column; gap: 5px; }
    .iwb-version-row { display: flex; align-items: center; gap: 8px; border: 1px solid var(--iwb-line); border-radius: 8px; padding: 6px 8px; background: rgba(255,255,255,.022); }
    .iwb-version-meta { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .iwb-version-tag { font-family: ui-monospace, Consolas, monospace; font-size: 10px; color: #cfc8ff; background: rgba(139,124,246,.16); padding: 1px 5px; border-radius: 5px; }
    .iwb-version-note { font-size: 11px; color: var(--iwb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; }
    .iwb-version-time { font-size: 10px; color: var(--iwb-faint); }
    .iwb-consistency-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
    .iwb-consistency-card { border: 1px solid var(--iwb-line); border-radius: 8px; overflow: hidden; background: #090b10; min-height: 78px; }
    .iwb-baseline-suggest { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 8px 10px; border: 1px solid transparent; border-radius: 10px; background: var(--iwb-accent-soft); color: var(--iwb-text); font-size: 11px; }
    .iwb-role-restore-btn { height: 24px; padding: 0 8px; font-size: 10.5px; }
    .iwb-consistency-card .iwb-img { width: 100%; height: 96px; object-fit: cover; display: block; cursor: zoom-in; }
    .iwb-consistency-card.fail { display: flex; align-items: center; justify-content: center; }
    .iwb-consistency-score { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .iwb-consistency-score .iwb-input.small { width: auto; flex: 1 1 100px; min-width: 90px; }
    .iwb-source-card { border: 1px solid var(--iwb-line); border-radius: 10px; overflow: hidden; background: rgba(255,255,255,.03); padding: 6px; display: flex; flex-direction: column; gap: 6px; }
    .iwb-source-card img { display: block; width: 100%; max-height: 120px; object-fit: contain; background: #0a0c11; border-radius: 7px; }
    .iwb-asset-stage { flex: 1; min-height: 0; overflow: auto; display: flex; align-items: center; justify-content: center; padding: 14px; background: radial-gradient(circle at 50% 35%, rgba(139,124,246,.08), transparent 62%); }
    .iwb-asset-stage-canvas { position: relative; display: inline-block; max-width: 100%; line-height: 0; cursor: crosshair; user-select: none; touch-action: none; border-radius: 8px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,.35); }
    .iwb-asset-stage-canvas img { display: block; max-width: 100%; max-height: 460px; pointer-events: none; user-select: none; }
    .iwb-box { position: absolute; border: 1.5px solid rgba(139,124,246,.9); background: rgba(139,124,246,.16); border-radius: 3px; cursor: pointer; pointer-events: auto; min-width: 4px; min-height: 4px; }
    .iwb-box.active { border-color: #62d6c4; background: rgba(98,214,196,.18); box-shadow: 0 0 0 1px rgba(98,214,196,.35); }
    .iwb-box.dragging { border-style: dashed; border-color: #f2b35f; background: rgba(242,179,95,.14); pointer-events: none; }
    .iwb-box-label { position: absolute; left: -1px; top: -1px; transform: translateY(-100%); background: #6d5df0; color: #fff; font-size: 10px; line-height: 1.4; padding: 1px 5px; border-radius: 4px 4px 4px 0; white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
    .iwb-box.active .iwb-box-label { background: #2aa58f; }
    .iwb-box-x { position: absolute; right: -7px; top: -7px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--iwb-line-2); background: #1a1f2b; color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; line-height: 1; }
    .iwb-box-x:hover { background: #a33; }
    .iwb-asset-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; max-width: 380px; line-height: 1.6; }
    .iwb-type-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .iwb-type-btn { height: 30px; border-radius: 8px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); color: var(--iwb-muted); cursor: pointer; font-size: 11px; }
    .iwb-type-btn:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); }
    .iwb-type-btn.active { color: #e2ddff; border-color: rgba(139,124,246,.75); background: rgba(139,124,246,.16); }
    .iwb-asset-more { border: 1px solid var(--iwb-line); border-radius: 9px; padding: 9px 10px; background: rgba(255,255,255,.02); }
    .iwb-asset-more summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }
    .iwb-asset-more-body { display: flex; flex-direction: column; gap: 9px; margin-top: 9px; }
    .iwb-role-asset { display: flex; align-items: center; justify-content: space-between; gap: 8px; border: 1px solid var(--iwb-line); border-radius: 9px; padding: 8px 9px; background: rgba(255,255,255,.02); }
    .iwb-role-asset-tx { min-width: 0; }
    .iwb-role-asset-title { font-size: 11.5px; font-weight: 600; color: var(--iwb-muted); }
    .iwb-side, .iwb-canvas, .iwb-right { min-height: 0; background: linear-gradient(180deg, rgba(24,30,43,.96), var(--iwb-panel)); border: 1px solid rgba(255,255,255,.09); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 12px 32px rgba(0,0,0,.16), inset 0 1px 0 rgba(255,255,255,.025); }
    .iwb-side-head { padding: 13px 12px 9px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
    .iwb-side-title, .iwb-section-title { font-size: 13px; font-weight: 700; letter-spacing: .1px; }
    .iwb-side-sub, .iwb-section-sub { color: var(--iwb-muted); font-size: 11px; margin-top: 2px; }
    .iwb-side-tabs { display: flex; gap: 3px; padding: 3px; margin: 0 12px 9px; border-radius: 10px; border: 1px solid var(--iwb-line); background: rgba(0,0,0,.24); flex-shrink: 0; }
    .iwb-side-tab { flex: 1; min-width: 0; height: 26px; padding: 0 4px; border-radius: 7px; border: 0; background: transparent; color: var(--iwb-muted); font-size: 11px; cursor: pointer; white-space: nowrap; transition: color .16s, background .16s, box-shadow .16s; }
    .iwb-side-tab:hover { color: var(--iwb-text); background: rgba(255,255,255,.05); }
    .iwb-side-tab.active { color: #fff; background: linear-gradient(135deg, rgba(139,124,246,.36), rgba(93,131,244,.24)); box-shadow: inset 0 0 0 1px rgba(139,124,246,.38); }
    .iwb-gal-license { font-size: 9.5px; color: var(--iwb-faint); line-height: 1.55; padding: 7px 6px 2px; border-top: 1px solid var(--iwb-line); margin-top: 4px; }
    .iwb-search-row { padding: 0 12px 9px; flex-shrink: 0; }
    .iwb-search-box { position: relative; display: flex; align-items: center; width: 100%; min-width: 0; }
    .iwb-search-box > svg { position: absolute; left: 10px; color: var(--iwb-faint); pointer-events: none; }
    .iwb-search-box .iwb-search-input { width: 100%; padding-left: 30px; padding-right: 30px; height: 31px; border-radius: 9px; }
    .iwb-search-box .iwb-search-clear { position: absolute; right: 5px; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 50%; background: rgba(255,255,255,.08); color: var(--iwb-muted); display: flex; align-items: center; justify-content: center; cursor: pointer; transition: background .15s, color .15s; }
    .iwb-search-box .iwb-search-clear:hover { background: rgba(255,255,255,.17); color: var(--iwb-text); }
    .iwb-chip-row { display: flex; gap: 5px; padding: 0 12px 9px; flex-wrap: wrap; flex-shrink: 0; }
    .iwb-chip-row-shelf { max-height: 86px; overflow-y: auto; }
    .iwb-chip { display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); color: var(--iwb-muted); font-size: 11px; cursor: pointer; transition: color .16s, background .16s, border-color .16s, box-shadow .16s; }
    .iwb-chip:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.06); }
    .iwb-chip.active { color: #e7e3ff; background: rgba(139,124,246,.22); border-color: rgba(139,124,246,.48); box-shadow: 0 2px 8px rgba(0,0,0,.12); }
    .iwb-chip svg { opacity: .85; }
    .iwb-shelf-list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 10px 10px; display: flex; flex-direction: column; gap: 7px; }
    .iwb-asset-card { display: flex; align-items: center; gap: 9px; width: 100%; padding: 6px; border-radius: 11px; border: 1px solid transparent; background: rgba(255,255,255,.028); color: inherit; text-align: left; cursor: pointer; transition: background .16s, border-color .16s, transform .16s, box-shadow .16s; }
    .iwb-asset-card:hover { background: rgba(255,255,255,.07); border-color: var(--iwb-line); transform: translateX(2px); box-shadow: 0 4px 14px rgba(0,0,0,.14); }
    .iwb-asset-card:active { transform: translateX(1px); }
    .iwb-asset-thumb { width: 48px; height: 48px; border-radius: 9px; overflow: hidden; background: linear-gradient(145deg, #0c0f16, #090b10); border: 1px solid var(--iwb-line); flex-shrink: 0; display: flex; align-items: center; justify-content: center; transition: border-color .16s; }
    .iwb-asset-card:hover .iwb-asset-thumb { border-color: var(--iwb-line-2); }
    .iwb-asset-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; }
    .iwb-asset-meta { min-width: 0; flex: 1; }
    .iwb-asset-name { font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-asset-tag { font-size: 10.5px; color: var(--iwb-faint); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .iwb-canvas-inner { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; }
    .iwb-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 12px 8px; flex-shrink: 0; }
    .iwb-canvas-inner > .iwb-section-head { padding: 0 0 10px; }
    .iwb-canvas-inner .iwb-section-sub { display: inline-block; margin-left: 7px; }
    .iwb-target-hint { color: var(--iwb-muted); font-size: 11px; }
    .iwb-target-hint b { color: #cfc8ff; }
    .iwb-slot-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 9px; }
    .iwb-slot { padding: 10px; border-radius: 12px; border: 1px solid var(--iwb-line); background: linear-gradient(180deg, rgba(255,255,255,.035), rgba(255,255,255,.018)); cursor: pointer; transition: border-color .16s, background .16s, box-shadow .16s, transform .16s; min-height: 120px; display: flex; flex-direction: column; gap: 6px; }
    .iwb-slot.compact { min-height: 0; padding: 9px 10px; gap: 5px; background: rgba(255,255,255,.018); }
    .iwb-slot-grid.single { grid-template-columns: 1fr; }
    .iwb-slot.required { min-height: 150px; }
    .iwb-slot-upload { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1px dashed rgba(139,124,246,.42); border-radius: 11px; background: linear-gradient(180deg, rgba(139,124,246,.12), rgba(139,124,246,.06)); color: #e2ddff; cursor: pointer; padding: 18px 10px; text-align: center; font-size: 12px; font-weight: 600; transition: border-color .16s, background .16s, color .16s, box-shadow .16s; }
    .iwb-slot-upload:hover { border-color: rgba(139,124,246,.8); background: linear-gradient(180deg, rgba(139,124,246,.2), rgba(93,131,244,.1)); color: #fff; box-shadow: 0 4px 14px rgba(0,0,0,.14); }
    .iwb-slot-upload-sub { font-size: 10px; font-weight: 400; color: var(--iwb-faint); }
    .iwb-slot-more { margin-top: 12px; border: 1px solid var(--iwb-line); border-radius: 10px; padding: 9px 10px; background: rgba(255,255,255,.02); }
    .iwb-slot-more summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }
    .iwb-slot-more .iwb-slot-grid { margin-top: 9px; }
    .iwb-slot:hover { border-color: var(--iwb-line-2); transform: translateY(-1px); box-shadow: 0 6px 18px rgba(0,0,0,.16); }
    .iwb-slot.active { border-color: rgba(139,124,246,.78); background: linear-gradient(180deg, rgba(139,124,246,.14), rgba(139,124,246,.055)); box-shadow: 0 0 0 1px rgba(139,124,246,.22) inset, 0 5px 16px rgba(0,0,0,.14); }
    .iwb-slot-head { display: flex; align-items: center; gap: 6px; }
    .iwb-slot-label { font-weight: 700; font-size: 12px; }
    .iwb-slot-badge { font-size: 9px; padding: 1px 5px; border-radius: 999px; color: var(--iwb-muted); background: rgba(255,255,255,.05); }
    .iwb-slot-badge.req { color: #ffd1a1; background: rgba(242,179,95,.13); }
    .iwb-slot-count { margin-left: auto; color: var(--iwb-faint); font-size: 10px; }
    .iwb-slot-hint { font-size: 11px; color: var(--iwb-faint); line-height: 1.4; }
    .iwb-slot-empty { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; text-align: center; color: var(--iwb-faint); font-size: 11px; border: 1px dashed rgba(255,255,255,.12); border-radius: 8px; padding: 10px 6px; }
    .iwb-slot-empty.compact-add { flex: 0 0 auto; min-height: 27px; padding: 4px 7px; gap: 5px; color: var(--iwb-muted); font-size: 11px; cursor: pointer; background: rgba(255,255,255,.02); transition: color .15s, border-color .15s, background .15s; }
    .iwb-slot-empty.compact-add:hover { color: #e2ddff; border-color: rgba(139,124,246,.5); background: rgba(139,124,246,.08); }
    .iwb-ref-list { display: flex; flex-direction: column; gap: 5px; }
    .iwb-ref-card { display: flex; align-items: center; gap: 7px; padding: 4px; border-radius: 9px; border: 1px solid transparent; background: rgba(0,0,0,.24); transition: border-color .16s, background .16s; }
    .iwb-ref-card:hover { background: rgba(0,0,0,.32); border-color: var(--iwb-line); }
    .iwb-ref-thumb { width: 36px; height: 36px; border-radius: 6px; overflow: hidden; background: #0a0c11; flex-shrink: 0; }
    .iwb-ref-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; }
    .iwb-ref-text { min-width: 0; flex: 1; }
    .iwb-ref-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-ref-sub { font-size: 10px; color: var(--iwb-faint); margin-top: 1px; }
    .iwb-ref-remove { width: 22px; height: 22px; border: 0; border-radius: 6px; background: transparent; color: var(--iwb-muted); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: color .15s, background .15s; }
    .iwb-ref-remove:hover { color: var(--iwb-bad); background: rgba(255,108,124,.14); }

    .iwb-tips { margin-top: 12px; border-radius: 11px; background: rgba(255,255,255,.02); border: 1px solid var(--iwb-line); }
    .iwb-tips-title { font-size: 11px; font-weight: 700; color: var(--iwb-muted); padding: 9px 12px; cursor: pointer; user-select: none; list-style: none; display: flex; align-items: center; gap: 6px; }
    .iwb-tips-title::-webkit-details-marker { display: none; }
    .iwb-tips-title::before { content: '▸'; font-size: 10px; color: var(--iwb-faint); transition: transform .15s; }
    .iwb-tips[open] .iwb-tips-title::before { transform: rotate(90deg); }
    .iwb-tips-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 7px 14px; padding: 0 12px 11px; }
    .iwb-tip { font-size: 11px; line-height: 1.5; color: var(--iwb-faint); }
    .iwb-tip b { color: var(--iwb-muted); margin-right: 4px; }

    .iwb-right .iwb-section-head { padding: 12px 14px 5px; }
    .iwb-prompt-form { padding: 7px 14px 13px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
    .iwb-prompt-footer { flex-shrink: 0; padding: 11px 14px 12px; border-top: 1px solid var(--iwb-line); background: linear-gradient(180deg, #12161f, #0f131b); display: flex; flex-direction: column; gap: 9px; box-shadow: 0 -6px 18px rgba(0,0,0,.1); }
    .iwb-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .iwb-field-label { font-size: 11px; color: var(--iwb-muted); font-weight: 600; letter-spacing: .15px; }
    .iwb-field-hint { font-size: 11px; color: var(--iwb-faint); line-height: 1.45; }
    .iwb-input, .iwb-textarea { width: 100%; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--iwb-line-2); background: rgba(0,0,0,.26); color: var(--iwb-text); outline: none; transition: border-color .16s, box-shadow .16s, background .16s; }
    .iwb-input:hover, .iwb-textarea:hover { border-color: rgba(255,255,255,.23); }
    .iwb-input:focus, .iwb-textarea:focus { border-color: rgba(139,124,246,.78); background: rgba(0,0,0,.32); box-shadow: 0 0 0 3px rgba(139,124,246,.16); }
    .iwb-input::placeholder, .iwb-textarea::placeholder { color: var(--iwb-faint); }
    .iwb-input.small { padding: 6px 9px; font-size: 12px; }
    .iwb-role-assoc { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; border: 1px solid var(--iwb-line); border-radius: 10px; padding: 8px 10px; background: rgba(141,133,255,.055); margin-bottom: 10px; }
    .iwb-role-assoc-label { font-size: 11px; font-weight: 600; color: #d6d1ff; }
    .iwb-role-assoc-select { width: auto; min-width: 150px; max-width: 240px; padding: 5px 8px; font-size: 12px; }
    .iwb-role-assoc-hint { font-size: 11px; color: var(--iwb-muted); }
    .iwb-textarea { resize: vertical; min-height: 110px; line-height: 1.55; }
    .iwb-aspect-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .iwb-aspect-grid.compact { grid-template-columns: repeat(7, 1fr); gap: 4px; }
    .iwb-aspect-grid.compact .iwb-aspect-btn { padding: 5px 1px; gap: 3px; }
    .iwb-aspect-grid.compact .iwb-aspect-shape-wrap { height: 20px; }
    .iwb-aspect-grid.compact .iwb-aspect-label { font-size: 10px; }
    .iwb-simple-advanced { border: 1px solid var(--iwb-line); border-radius: 10px; padding: 9px 10px; background: rgba(255,255,255,.02); }
    .iwb-simple-advanced summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }
    .iwb-simple-advanced-body { display: flex; flex-direction: column; gap: 10px; margin-top: 9px; }
    .iwb-aspect-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 7px 2px; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); color: var(--iwb-muted); cursor: pointer; transition: color .16s, border-color .16s, background .16s, box-shadow .16s, transform .12s; }
    .iwb-aspect-btn:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.055); transform: translateY(-1px); }
    .iwb-aspect-btn.active { color: #e7e3ff; border-color: rgba(139,124,246,.78); background: linear-gradient(180deg, rgba(139,124,246,.22), rgba(139,124,246,.1)); box-shadow: 0 0 0 1px rgba(139,124,246,.18) inset; }
    .iwb-aspect-shape-wrap { height: 24px; display: flex; align-items: center; justify-content: center; }
    .iwb-aspect-shape { display: block; border-radius: 2px; border: 1.5px solid currentColor; }
    .iwb-aspect-label { font-size: 10px; }
    .iwb-edit-kind { display: flex; padding: 3px; gap: 3px; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(0,0,0,.22); }
    .iwb-edit-kind-btn { flex: 1; height: 26px; border: 0; border-radius: 6px; background: transparent; color: var(--iwb-muted); font-size: 11px; cursor: pointer; transition: background .15s, color .15s; }
    .iwb-edit-kind-btn:hover { color: var(--iwb-text); }
    .iwb-edit-kind-btn.active { color: #fff; background: linear-gradient(135deg, rgba(139,124,246,.34), rgba(93,131,244,.24)); box-shadow: inset 0 0 0 1px rgba(139,124,246,.35); }
    .iwb-gen-options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .iwb-seg { display: flex; gap: 2px; padding: 2px; border: 1px solid var(--iwb-line); border-radius: 9px; overflow: hidden; background: rgba(0,0,0,.24); }
    .iwb-seg-btn { flex: 1; height: 26px; border: 0; border-radius: 7px; background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 11px; transition: color .15s, background .15s, box-shadow .15s; }
    .iwb-seg-btn:hover { color: var(--iwb-text); background: rgba(255,255,255,.05); }
    .iwb-seg-btn.active { background: linear-gradient(135deg, rgba(139,124,246,.38), rgba(93,131,244,.26)); color: #fff; box-shadow: inset 0 0 0 1px rgba(139,124,246,.4); }
    .iwb-toggle { display: flex; align-items: center; gap: 7px; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.018); color: var(--iwb-muted); cursor: pointer; text-align: left; font-size: 11px; transition: color .16s, border-color .16s, background .16s; }
    .iwb-toggle:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.05); }
    .iwb-toggle-dot { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid currentColor; }
    .iwb-toggle.active { color: #c9f4eb; border-color: rgba(98,214,196,.45); background: rgba(98,214,196,.1); }
    .iwb-toggle.active .iwb-toggle-dot { background: var(--iwb-accent-2); border-color: var(--iwb-accent-2); }
    .iwb-note { font-size: 10px; color: var(--iwb-warn); line-height: 1.5; }
    .iwb-validation { font-size: 11px; color: #ffb3bc; line-height: 1.55; background: rgba(255,108,124,.08); border: 1px solid rgba(255,108,124,.2); border-radius: 8px; padding: 7px 9px; }
    .iwb-preview-box { border: 1px solid var(--iwb-line); border-radius: 9px; background: rgba(0,0,0,.14); padding: 7px 9px; }
    .iwb-preview-box summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-preview-len { color: var(--iwb-faint); font-size: 10px; }
    .iwb-prompt-pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 10.5px; line-height: 1.5; color: var(--iwb-muted); background: rgba(0,0,0,.22); border-radius: 6px; padding: 7px; margin: 7px 0 0; max-height: 160px; overflow: auto; }
    .iwb-preview-sub { font-size: 10px; color: var(--iwb-faint); margin-top: 6px; }
    .iwb-templates { border: 1px solid var(--iwb-line); border-radius: 9px; background: rgba(255,255,255,.02); padding: 7px 9px; }
    .iwb-templates > summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; display: flex; align-items: center; justify-content: flex-start; gap: 6px; list-style: none; }
    .iwb-templates > summary::-webkit-details-marker { display: none; }
    .iwb-templates > summary::before { content: '▸'; font-size: 10px; color: var(--iwb-faint); transition: transform .15s; }
    .iwb-templates > summary .iwb-preview-len { margin-left: auto; }
    .iwb-templates[open] > summary::before { transform: rotate(90deg); }
    .iwb-templates-body { display: flex; flex-direction: column; gap: 7px; margin-top: 8px; }
    .iwb-template-list { display: flex; flex-direction: column; gap: 5px; max-height: 190px; overflow-y: auto; }
    .iwb-template-row { display: flex; align-items: center; gap: 5px; padding: 5px 6px; border-radius: 8px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); }
    .iwb-template-main { flex: 1; min-width: 0; cursor: pointer; }
    .iwb-template-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-template-meta { font-size: 9.5px; color: var(--iwb-faint); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-gen-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .iwb-gen-actions > .iwb-btn:not(.big) { height: 38px; padding: 0 10px; }
    .iwb-job-line { display: flex; align-items: center; gap: 7px; color: var(--iwb-muted); font-size: 11px; }
    .iwb-foot-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }

    .iwb-results { flex-shrink: 0; margin: 0 16px 12px; background: linear-gradient(180deg, rgba(25,31,44,.96), var(--iwb-panel)); border: 1px solid rgba(255,255,255,.09); border-radius: 14px; overflow: hidden; box-shadow: 0 12px 32px rgba(0,0,0,.16), inset 0 1px 0 rgba(255,255,255,.025); }
    .iwb-results-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px 6px; }
    .iwb-history-tools { display: flex; align-items: center; gap: 8px; padding: 0 12px 8px; }
    .iwb-history-tools .iwb-history-search { flex: 1; max-width: 300px; }
    .iwb-history-tools .iwb-chip { height: 31px; }
    .iwb-history-row { display: flex; align-items: flex-start; gap: 10px; overflow-x: auto; padding: 4px 12px 12px; min-height: 82px; }
    .iwb-live-row { display: flex; gap: 10px; overflow-x: auto; padding: 0 12px 9px; }
    .iwb-live-card { width: 136px; flex-shrink: 0; border-radius: 10px; overflow: hidden; background: rgba(0,0,0,.22); border: 1px solid var(--iwb-line); }
    .iwb-live-card .iwb-img { width: 100%; height: 98px; object-fit: cover; display: block; }
    .iwb-live-ph { height: 98px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; color: var(--iwb-faint); font-size: 11px; }
    .iwb-live-err { padding: 5px 7px; font-size: 10px; color: #ffb3bc; }
    .iwb-result-card { width: 228px; flex-shrink: 0; border-radius: 12px; overflow: hidden; border: 1px solid var(--iwb-line); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.022)); display: flex; flex-direction: column; transition: transform .18s, border-color .18s, box-shadow .18s; }
    .iwb-result-card:hover { transform: translateY(-2px); border-color: var(--iwb-line-2); box-shadow: 0 10px 24px rgba(0,0,0,.24); }
    .iwb-result-card.favorite { border-color: rgba(242,179,95,.4); }
    .iwb-result-card.compare-selected { border-color: rgba(98,214,196,.68); box-shadow: 0 0 0 1px rgba(98,214,196,.3) inset; }
    .iwb-result-usage { font-size: 9.5px; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-result-roles { font-size: 10px; color: var(--iwb-accent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-rb-detail-roles { margin-top: 6px; white-space: normal; font-size: 10.5px; }
    .iwb-result-top { display: flex; align-items: flex-start; gap: 4px; min-width: 0; }
    .iwb-result-top .iwb-result-prompt { flex: 1; min-width: 0; }
    .iwb-result-fav { flex-shrink: 0; width: 22px; height: 22px; line-height: 20px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--iwb-faint); cursor: pointer; font-size: 13px; transition: color .15s, background .15s; }
    .iwb-result-fav:hover { color: var(--iwb-text); background: rgba(255,255,255,.08); }
    .iwb-result-fav.on { color: var(--iwb-warn); }
    .iwb-result-media { height: 122px; background: #090b10; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .iwb-result-media .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; transition: transform .25s ease; }
    .iwb-result-card:hover .iwb-result-media .iwb-img { transform: scale(1.025); }
    .iwb-result-fail { color: var(--iwb-faint); display: flex; flex-direction: column; align-items: center; gap: 5px; font-size: 11px; }
    .iwb-result-body { padding: 8px 9px 9px; display: flex; flex-direction: column; gap: 5px; }
    .iwb-result-prompt { font-size: 11.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-result-error { font-size: 10px; color: #ffb3bc; line-height: 1.4; max-height: 28px; overflow: hidden; }
    .iwb-result-meta { font-size: 9.5px; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-result-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
    .iwb-result-actions .iwb-btn { height: 24px; padding: 0 7px; font-size: 10.5px; border-radius: 6px; gap: 4px; }
    .iwb-result-actions .iwb-btn.primary { box-shadow: 0 3px 10px rgba(93,112,246,.24); }
    .iwb-result-more { margin-top: 1px; }
    .iwb-result-more-summary { list-style: none; cursor: pointer; user-select: none; font-size: 10.5px; color: var(--iwb-faint); padding: 3px 2px; display: flex; align-items: center; gap: 4px; transition: color .15s; }
    .iwb-result-more-summary::-webkit-details-marker { display: none; }
    .iwb-result-more-summary::before { content: '▸'; font-size: 9px; transition: transform .15s; }
    .iwb-result-more[open] .iwb-result-more-summary::before { transform: rotate(90deg); }
    .iwb-result-more-summary:hover { color: var(--iwb-text); }
    .iwb-result-more-menu { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; margin-top: 4px; padding-top: 5px; border-top: 1px solid var(--iwb-line); }
    .iwb-result-more-menu .iwb-btn { width: 100%; height: 24px; padding: 0 6px; font-size: 10.5px; border-radius: 6px; }
    .iwb-result-more-menu .iwb-btn:last-child:nth-child(odd) { grid-column: 1 / -1; }
    .iwb-history-more { display: flex; justify-content: center; padding: 0 12px 10px; }
    .iwb-empty { padding: 16px 8px; text-align: center; color: var(--iwb-faint); font-size: 11px; line-height: 1.6; }
    .iwb-empty-sub { font-size: 10px; color: #545c6d; margin-top: 3px; }

    .iwb-img-ph { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; color: #4e5669; background: #0a0c11; }

    .iwb-modal-overlay, .iwb-lightbox { position: fixed; inset: 0; z-index: 2000; background: rgba(4,6,10,.72); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 22px; animation: iwb-fade .16s ease-out; }
    .iwb-modal { width: min(760px, 100%); max-height: min(86vh, 820px); background: linear-gradient(180deg, #1a202e, #151a24); border: 1px solid rgba(255,255,255,.14); border-radius: 18px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 80px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.05); animation: iwb-pop .18s ease-out; }
    .iwb-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 18px 12px; border-bottom: 1px solid var(--iwb-line); flex-shrink: 0; }
    .iwb-modal-title { font-size: 15px; font-weight: 700; }
    .iwb-modal-sub { font-size: 11px; color: var(--iwb-muted); margin-top: 3px; }
    .iwb-modal-body { padding: 13px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
    .iwb-modal-loading { padding: 30px 18px; color: var(--iwb-muted); text-align: center; }
    .iwb-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--iwb-line); background: linear-gradient(180deg, #11151d, #0f131a); flex-shrink: 0; }
    .iwb-preview-modal { width: min(860px, 100%); height: min(90vh, 920px); max-height: min(90vh, 920px); }
    .iwb-preview-modal .iwb-modal-body { flex: 1 1 auto; min-height: 0; overflow: hidden; align-items: stretch; gap: 8px; }
    .iwb-preview-img { flex: 1 1 0; min-height: 0; width: 100%; display: flex; align-items: center; justify-content: center; background: #090b10; border: 1px solid var(--iwb-line); border-radius: 12px; overflow: hidden; }
    .iwb-preview-img > .iwb-zoom { flex: 1 1 0; min-height: 0; width: 100%; height: 100%; }
    .iwb-zoom { position: relative; width: 100%; height: 100%; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; touch-action: none; user-select: none; }
    .iwb-zoom-img { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block; transform-origin: center center; will-change: transform; cursor: zoom-in; }
    .iwb-zoom.zoomed .iwb-zoom-img { cursor: grab; }
    .iwb-zoom.dragging .iwb-zoom-img { cursor: grabbing; }
    .iwb-zoom-loading { padding: 30px 40px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-zoom-tools { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); display: flex; align-items: center; gap: 2px; padding: 4px 5px; border-radius: 999px; background: rgba(10,13,19,.74); border: 1px solid rgba(255,255,255,.16); z-index: 3; }
    .iwb-zoom-btn { width: 26px; height: 26px; border-radius: 999px; border: 0; background: transparent; color: #e6e9f2; cursor: pointer; font-size: 15px; line-height: 1; display: flex; align-items: center; justify-content: center; padding: 0; }
    .iwb-zoom-btn:hover:not(:disabled) { background: rgba(255,255,255,.14); }
    .iwb-zoom-btn:disabled { opacity: .35; cursor: default; }
    .iwb-zoom-pct { min-width: 46px; height: 26px; padding: 0 6px; border: 0; border-radius: 999px; background: transparent; color: #e6e9f2; font-size: 11px; cursor: pointer; }
    .iwb-zoom-pct:hover { background: rgba(255,255,255,.14); }
    .iwb-preview-desc { flex: 0 0 auto; width: 100%; font-size: 12px; line-height: 1.6; color: var(--iwb-muted); white-space: pre-wrap; word-break: break-word; max-height: 84px; overflow-y: auto; }
    .iwb-compare-modal { width: min(980px, 100%); }
    .iwb-compare-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
    .iwb-compare-col { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
    .iwb-compare-img { background: #090b10; border: 1px solid var(--iwb-line); border-radius: 10px; overflow: hidden; min-height: 180px; display: flex; align-items: center; justify-content: center; }
    .iwb-compare-img .iwb-img { width: 100%; max-height: 420px; object-fit: contain; display: block; }
    .iwb-compare-prompt { font-size: 11px; line-height: 1.5; color: var(--iwb-muted); max-height: 66px; overflow: auto; }
    .iwb-task-modal { width: min(720px, 100%); }
    .iwb-task-list { display: flex; flex-direction: column; gap: 8px; }
    .iwb-task-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 10px; border: 1px solid var(--iwb-line); border-radius: 10px; background: rgba(255,255,255,.025); }
    .iwb-task-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .iwb-task-stage { font-size: 11px; color: var(--iwb-text); word-break: break-word; }
    .iwb-task-actions { display: flex; flex-direction: column; gap: 4px; flex-shrink: 0; }
    @media (max-width: 760px) { .iwb-compare-body { grid-template-columns: 1fr; } .iwb-task-row { align-items: flex-start; flex-direction: column; } .iwb-task-actions { flex-direction: row; } }
    .iwb-foot-note { font-size: 10px; color: var(--iwb-faint); }
    .iwb-provider-card { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 11px; border: 1px solid rgba(139,124,246,.25); background: rgba(139,124,246,.08); }
    .iwb-provider-icon { width: 34px; height: 34px; border-radius: 9px; background: rgba(139,124,246,.2); color: #cfc8ff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .iwb-provider-title { font-size: 12px; font-weight: 700; }
    .iwb-provider-desc { font-size: 10.5px; color: var(--iwb-muted); margin-top: 2px; line-height: 1.45; }
    .iwb-config-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px 13px; }
    .iwb-config-grid.iwb-config-grid-basic { grid-template-columns: 1fr; }
    .iwb-config-grid-inner { margin-top: 10px; }
    .iwb-config-section { border: 1px solid var(--iwb-line); border-radius: 11px; padding: 9px 11px; background: rgba(255,255,255,.02); margin-top: 10px; }
    .iwb-config-section > summary { cursor: pointer; font-size: 12px; font-weight: 600; color: var(--iwb-muted); user-select: none; list-style: none; display: flex; align-items: center; gap: 7px; }
    .iwb-config-section > summary::-webkit-details-marker { display: none; }
    .iwb-config-section > summary::before { content: '▸'; font-size: 10px; color: var(--iwb-faint); transition: transform .15s; }
    .iwb-config-section[open] > summary::before { transform: rotate(90deg); }
    .iwb-storage-body { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
    .iwb-storage-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-storage-title { font-size: 12px; font-weight: 600; color: var(--iwb-text); }
    .iwb-storage-source { font-size: 10px; color: var(--iwb-muted); }
    .iwb-storage-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }
    .iwb-storage-current { font-size: 10px; color: var(--iwb-muted); line-height: 1.5; word-break: break-all; }
    .iwb-storage-stats { display: flex; flex-wrap: wrap; gap: 5px 10px; padding: 7px 8px; border-radius: 8px; border: 1px solid var(--iwb-line); background: rgba(0,0,0,.16); font-size: 10px; color: var(--iwb-muted); }
    .iwb-storage-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 13px; }
    .iwb-check-row { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--iwb-muted); cursor: pointer; grid-column: 1 / -1; }
    .iwb-check-row input { accent-color: #8b7cf6; }
    .iwb-probe-row { border-top: 1px solid var(--iwb-line); padding-top: 9px; }
    .iwb-result-banner { padding: 8px 10px; border-radius: 8px; font-size: 11px; line-height: 1.5; }
    .iwb-result-banner.ok { background: rgba(82,211,162,.1); border: 1px solid rgba(82,211,162,.25); color: #b7f3df; }
    .iwb-result-banner.bad { background: rgba(255,108,124,.1); border: 1px solid rgba(255,108,124,.25); color: #ffc0c7; }

    .iwb-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2500; max-width: min(520px, 88vw); padding: 10px 15px; border-radius: 11px; background: #232a39; border: 1px solid var(--iwb-line-2); color: #eef1f7; font-size: 12px; box-shadow: 0 12px 34px rgba(0,0,0,.48); animation: iwb-toast-in .2s ease-out; }
    .iwb-global-toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 99999; max-width: min(560px, 88vw); padding: 10px 15px; border-radius: 11px; background: #232a39; border: 1px solid var(--iwb-line-2); color: var(--iwb-text); font-size: 12px; box-shadow: 0 12px 34px rgba(0,0,0,.48); line-height: 1.5; pointer-events: none; animation: iwb-toast-in .2s ease-out; }
    .iwb-global-toast.error { border-color: rgba(255,108,124,.55); }
    .iwb-global-toast.success { border-color: rgba(82,211,162,.45); }
    .iwb-toast.success { border-color: rgba(82,211,162,.4); }
    .iwb-toast.error { border-color: rgba(255,108,124,.5); color: #ffc6cc; }
    .iwb-error-banner { margin: 8px 16px 0; padding: 8px 10px; border-radius: 9px; background: rgba(255,108,124,.1); border: 1px solid rgba(255,108,124,.25); color: #ffc0c7; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; }
    .iwb-loading { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 20px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-spinner { width: 13px; height: 13px; border-radius: 50%; border: 2px solid rgba(255,255,255,.2); border-top-color: #b9afff; animation: iwb-spin .8s linear infinite; display: inline-block; flex-shrink: 0; }
    @keyframes iwb-spin { to { transform: rotate(360deg); } }
    @keyframes iwb-fade { from { opacity: 0; } }
    @keyframes iwb-pop { from { opacity: 0; transform: translateY(8px) scale(.985); } }
    @keyframes iwb-toast-in { from { opacity: 0; transform: translate(-50%, 8px); } }
    .iwb-lightbox { z-index: 3000; }
    .iwb-lightbox-inner { width: min(92vw, 1200px); height: 86vh; max-width: 92vw; max-height: 86vh; display: flex; flex-direction: column; align-items: stretch; gap: 10px; }
    .iwb-lightbox-inner .iwb-zoom { flex: 1 1 0; min-height: 0; width: 100%; }
    .iwb-lightbox-inner .iwb-zoom-img { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; border-radius: 10px; box-shadow: 0 20px 70px rgba(0,0,0,.55); background: #0a0c11; }
    .iwb-lightbox-loading { padding: 40px 60px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-lightbox-cap { color: var(--iwb-muted); font-size: 12px; max-width: 760px; text-align: center; line-height: 1.5; }
    .iwb-lightbox-close { position: absolute; top: 16px; right: 16px; z-index: 1; background: rgba(15,19,27,.7); }

    .iwb-toolcard { border: 1px solid var(--iwb-line); border-radius: 11px; background: #151a24; color: var(--iwb-text); overflow: hidden; max-width: 420px; }
    .iwb-tool-head { padding: 8px 10px; font-size: 11px; color: var(--iwb-muted); display: flex; align-items: center; gap: 7px; border-bottom: 1px solid var(--iwb-line); }
    .iwb-tool-media { background: #090b10; }
    .iwb-tool-media img { display: block; width: 100%; max-height: 380px; object-fit: contain; }
    .iwb-tool-prompt { padding: 7px 10px; font-size: 11px; line-height: 1.5; color: var(--iwb-muted); }
    .iwb-tool-foot { padding: 0 10px 8px; font-size: 10px; color: var(--iwb-faint); }
    .iwb-tool-msg { padding: 9px 10px; font-size: 11px; color: #ffb3bc; line-height: 1.5; }
    .iwb-tool-summary { padding: 8px 10px; font-size: 11px; color: var(--iwb-muted); line-height: 1.5; }
    .iwb-tool-media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 6px; padding: 8px; background: #090b10; }
    .iwb-tool-thumb { aspect-ratio: 1 / 1; overflow: hidden; border-radius: 8px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); display: flex; align-items: center; justify-content: center; }
    .iwb-tool-thumb-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .iwb-tool-thumb-ph { color: var(--iwb-faint); }
    .iwb-tool-items { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 10px 2px; }
    .iwb-tool-item { padding: 2px 6px; border: 1px solid var(--iwb-line); border-radius: 999px; color: var(--iwb-muted); font-size: 10px; }

    @container (max-width: 1080px) {
      .iwb-workspace { grid-template-columns: minmax(190px, 220px) minmax(0, 1fr) minmax(270px, 300px); gap: 10px; padding: 10px 12px 8px; }
      .iwb-workspace-no-shelf { grid-template-columns: minmax(0, 1fr) minmax(270px, 300px); }
      .iwb-asset-layout { grid-template-columns: minmax(190px, 220px) minmax(0, 1fr) minmax(270px, 300px); gap: 10px; padding: 10px 12px; }
      .iwb-library-layout { grid-template-columns: minmax(170px, 200px) minmax(0, 1fr) minmax(260px, 300px); gap: 10px; padding: 10px 12px 8px; }
      .iwb-role-layout { grid-template-columns: minmax(190px, 220px) minmax(0, 1fr) minmax(270px, 300px); gap: 10px; padding: 10px 12px; }
      .iwb-role-layout.iwb-role-simple { grid-template-columns: minmax(200px, 240px) minmax(0, 1fr); }
      .iwb-side-head { padding: 10px 10px 7px; }
      .iwb-search-row { padding: 0 10px 7px; }
      .iwb-chip-row { padding: 0 10px 7px; gap: 4px; }
      .iwb-shelf-list { padding: 0 8px 8px; }
      .iwb-slot-grid { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; }
      .iwb-canvas-inner { padding: 10px; }
      .iwb-results { margin: 0 12px 10px; }
      .iwb-library-grid { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; }
      .iwb-lib-toolbar { padding: 8px 10px; }
      .iwb-library-content { padding: 10px; }
      .iwb-lib-side-actions { padding: 0 10px 7px; }
      .iwb-lib-nav { padding: 0 8px 8px; }
      .iwb-modebar { padding: 7px 12px; }
    }

    @media (max-width: 1100px) {
      .iwb-workspace, .iwb-workspace-no-shelf, .iwb-asset-layout, .iwb-role-layout, .iwb-library-layout { grid-template-columns: minmax(190px, 230px) minmax(0, 1fr); }
      .iwb-right { grid-column: 1 / -1; max-height: 360px; }
      .iwb-role-layout.iwb-role-simple { grid-template-columns: minmax(190px, 230px) minmax(0, 1fr); }
      .iwb-mode-goal { display: none; }
    }
    @media (max-width: 760px) {
      .iwb-workspace, .iwb-workspace-no-shelf, .iwb-asset-layout, .iwb-role-layout, .iwb-library-layout { grid-template-columns: 1fr; overflow-y: auto; }
      .iwb-side { max-height: 260px; }
      .iwb-canvas { min-height: 360px; }
      .iwb-right { grid-column: auto; }
      .iwb-role-main { min-height: 520px; }
      .iwb-top-actions .iwb-status-model { display: none; }
      .iwb-workspace-switch { display: none; }
    }

    .iwb-locked-hint { color: #cfc9ff; background: rgba(139,124,246,.1); border-color: rgba(139,124,246,.28); }

    /* 键盘焦点可见性 */
    .iwb-root button:focus-visible,
    .iwb-root [role="button"]:focus-visible,
    .iwb-root a:focus-visible,
    .iwb-root summary:focus-visible {
      outline: 2px solid var(--iwb-accent); outline-offset: 2px;
    }
    .iwb-root input:focus-visible,
    .iwb-root select:focus-visible,
    .iwb-root textarea:focus-visible {
      outline: 2px solid rgba(139,124,246,.55); outline-offset: 1px;
    }
    .iwb-modal:focus, .iwb-lightbox:focus { outline: none; }

    /* ---- Studio visual system ---- */
    .iwb-root {
      --iwb-bg: #09090b;
      --iwb-panel: #121214;
      --iwb-panel-2: #18181b;
      --iwb-surface: #121214;
      --iwb-surface-2: #18181b;
      --iwb-glass: rgba(18,18,21,.84);
      --iwb-line: rgba(255,255,255,.075);
      --iwb-line-2: rgba(255,255,255,.15);
      --iwb-text: #f4f4f5;
      --iwb-muted: #a1a1aa;
      --iwb-faint: #6b6b76;
      --iwb-accent: #8b7cff;
      --iwb-accent-soft: rgba(139,124,255,.14);
      --iwb-accent-2: #5eead4;
      --iwb-primary: #f4f4f5;
      --iwb-primary-hover: #ffffff;
      --iwb-cta-bg: #f4f4f5;
      --iwb-cta-fg: #09090b;
      --iwb-ok: #4ade80;
      --iwb-bad: #fb7185;
      --iwb-warn: #fbbf24;
      --iwb-dot: rgba(255,255,255,.08);
      --iwb-card-overlay: linear-gradient(180deg, rgba(9,9,11,0) 28%, rgba(9,9,11,.9) 100%);
      --iwb-shadow: 0 18px 48px rgba(0,0,0,.42), 0 2px 8px rgba(0,0,0,.22);
      font-family: "Geist", "Inter", "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
      font-feature-settings: "cv02", "cv03", "cv04", "cv11";
      -webkit-font-smoothing: antialiased;
    }
    .iwb-root button { cursor: pointer; }
    .iwb-root ::-webkit-scrollbar { width: 8px; height: 8px; }
    .iwb-root ::-webkit-scrollbar-thumb { background: var(--iwb-line-2); border: 2px solid transparent; background-clip: padding-box; border-radius: 99px; }
    .iwb-root ::-webkit-scrollbar-thumb:hover { background: var(--iwb-line-2); }

    /* App chrome */
    .iwb-topbar {
      height: 54px; padding: 0 18px; gap: 12px; flex-shrink: 0;
      background: var(--iwb-glass); border-bottom: 1px solid var(--iwb-line);
      box-shadow: none; backdrop-filter: blur(22px); position: relative; z-index: 5;
    }
    .iwb-brand { flex: 1 1 0; gap: 10px; min-width: 0; }
    .iwb-logo { width: 28px; height: 28px; border-radius: 9px; background: var(--iwb-text); color: var(--iwb-bg); border: 0; box-shadow: none; }
    .iwb-title { font-size: 13px; font-weight: 650; letter-spacing: -.01em; }
    .iwb-subtitle { display: none; }
    .iwb-top-actions { flex: 1 1 0; justify-content: flex-end; gap: 6px; }
    .iwb-workspace-switch { padding: 3px; gap: 2px; border-radius: 11px; background: var(--iwb-surface); border: 1px solid var(--iwb-line); box-shadow: none; }
    .iwb-ws-btn { height: 28px; padding: 0 12px; border-radius: 8px; color: var(--iwb-muted); font-size: 12px; font-weight: 500; transition: background .18s, color .18s; }
    .iwb-ws-btn:hover { color: var(--iwb-text); background: transparent; }
    .iwb-ws-btn:active { transform: none; }
    .iwb-ws-btn.active { color: var(--iwb-cta-fg); background: var(--iwb-cta-bg); box-shadow: none; font-weight: 600; }
    .iwb-btn.iwb-task-entry { height: 32px; padding: 0 9px; border: 0; background: transparent; color: var(--iwb-muted); box-shadow: none; }
    .iwb-btn.iwb-task-entry:hover:not(:disabled) { background: var(--iwb-surface); border-color: transparent; color: var(--iwb-text); box-shadow: none; transform: none; }
    .iwb-btn.iwb-task-entry.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); border-color: transparent; }
    .iwb-task-count { background: var(--iwb-accent); color: #fff; box-shadow: none; }
    .iwb-top-divider { height: 18px; background: var(--iwb-line); }
    .iwb-status-pill { height: 32px; padding: 0 10px; border-radius: 9px; background: var(--iwb-surface); border: 1px solid var(--iwb-line); color: var(--iwb-muted); max-width: 300px; box-shadow: none; }
    .iwb-status-pill:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); box-shadow: none; transform: none; }
    .iwb-status-pill.warn { border-color: var(--iwb-warn); }
    .iwb-status-provider { max-width: 170px; }
    .iwb-status-model { display: none; }
    .iwb-status-gear { color: var(--iwb-faint); }
    .iwb-status-pill:hover .iwb-status-gear { color: var(--iwb-text); transform: none; }
    .iwb-status-dot { width: 6px; height: 6px; box-shadow: none; }
    .iwb-status-dot.ok { background: var(--iwb-ok); box-shadow: 0 0 0 3px rgba(74,222,128,.12); }
    .iwb-status-dot.bad { background: var(--iwb-bad); box-shadow: 0 0 0 3px rgba(251,113,133,.12); }
    .iwb-key-ok { color: var(--iwb-muted); }
    .iwb-key-bad { color: var(--iwb-warn); }
    .iwb-icon-btn { border: 0; background: transparent; border-radius: 9px; color: var(--iwb-muted); box-shadow: none; }
    .iwb-icon-btn:hover:not(:disabled) { background: var(--iwb-surface); border: 0; color: var(--iwb-text); transform: none; box-shadow: none; }
    .iwb-icon-btn:active:not(:disabled) { transform: none; }
    .iwb-icon-btn.tiny { width: 28px; height: 28px; border-radius: 8px; }
    .iwb-icon-btn.tiny.danger { border: 1px solid var(--iwb-line); background: transparent; }

    /* Primitives */
    .iwb-btn { height: 34px; padding: 0 13px; border-radius: 10px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-text); font-weight: 500; box-shadow: none; transition: background .16s, border-color .16s, color .16s; }
    .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-line-2); color: var(--iwb-text); transform: none; box-shadow: none; }
    .iwb-btn:active:not(:disabled) { transform: none; box-shadow: none; }
    .iwb-btn:disabled { opacity: .38; }
    .iwb-root .iwb-btn.primary { background: var(--iwb-cta-bg); border-color: transparent; color: var(--iwb-cta-fg); font-weight: 600; box-shadow: none; }
    .iwb-root .iwb-btn.primary:hover:not(:disabled) { background: var(--iwb-cta-bg); border-color: transparent; color: var(--iwb-cta-fg); filter: brightness(1.06); transform: none; box-shadow: none; }
    .iwb-btn-soft { color: var(--iwb-accent); border-color: transparent; background: var(--iwb-accent-soft); }
    .iwb-btn-soft:hover:not(:disabled) { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }
    .iwb-btn.danger { color: var(--iwb-bad); border-color: var(--iwb-line); background: transparent; }
    .iwb-btn.danger:hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-bad); color: var(--iwb-bad); }
    .iwb-btn.danger.confirm { background: var(--iwb-bad); border-color: transparent; color: #fff; box-shadow: none; }
    .iwb-btn.small { height: 30px; padding: 0 10px; font-size: 12px; border-radius: 9px; }
    .iwb-btn.tiny { height: 26px; padding: 0 8px; font-size: 11px; border-radius: 8px; }
    .iwb-btn.big { height: 42px; font-size: 13px; letter-spacing: 0; }
    .iwb-link { color: var(--iwb-accent); text-decoration: none; }
    .iwb-link:hover { text-decoration: underline; text-underline-offset: 2px; }
    .iwb-chip { background: transparent; border: 1px solid var(--iwb-line); color: var(--iwb-muted); padding: 5px 10px; border-radius: 99px; font-size: 11px; box-shadow: none; }
    .iwb-chip:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); }
    .iwb-chip.active { background: var(--iwb-text); border-color: transparent; color: var(--iwb-bg); box-shadow: none; }
    .iwb-pill { background: var(--iwb-surface-2); border-color: var(--iwb-line); color: var(--iwb-muted); font-weight: 500; }
    .iwb-pill.ok { color: var(--iwb-ok); background: transparent; border-color: var(--iwb-ok); }
    .iwb-pill.lock, .iwb-pill.warn { color: var(--iwb-warn); background: transparent; border-color: var(--iwb-warn); }
    .iwb-input, .iwb-textarea { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 10px; padding: 9px 11px; color: var(--iwb-text); box-shadow: none; transition: border-color .16s, box-shadow .16s, background .16s; }
    .iwb-input:hover, .iwb-textarea:hover { border-color: var(--iwb-line-2); background: var(--iwb-surface-2); }
    .iwb-input:focus, .iwb-textarea:focus { border-color: var(--iwb-accent); background: var(--iwb-surface-2); box-shadow: 0 0 0 3px var(--iwb-accent-soft); }
    .iwb-input::placeholder, .iwb-textarea::placeholder { color: var(--iwb-faint); }
    .iwb-input.small { padding: 6px 9px; font-size: 12px; border-radius: 8px; }
    .iwb-search-box > svg { color: var(--iwb-faint); left: 10px; }
    .iwb-search-box .iwb-search-input { height: 34px; padding-left: 30px; padding-right: 30px; border-radius: 10px; background: var(--iwb-surface-2); border: 1px solid transparent; }
    .iwb-search-box .iwb-search-input:focus { background: var(--iwb-surface); border-color: var(--iwb-accent); box-shadow: 0 0 0 3px var(--iwb-accent-soft); }
    .iwb-search-box .iwb-search-clear { right: 4px; width: 24px; height: 24px; background: transparent; color: var(--iwb-faint); }
    .iwb-search-box .iwb-search-clear:hover { background: var(--iwb-surface); color: var(--iwb-text); }

    /* Creation mode tabs */
    .iwb-modebar { height: auto; min-height: 46px; padding: 8px 20px 2px; background: transparent; border-bottom: 0; align-items: center; gap: 12px; }
    .iwb-mode-tabs { gap: 2px; padding: 3px; height: 38px; align-items: center; background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: 11px; overflow-x: auto; }
    .iwb-mode-tab { height: 30px; padding: 0 11px; border: 0; border-radius: 8px; background: transparent; color: var(--iwb-muted); font-weight: 500; gap: 6px; white-space: nowrap; }
    .iwb-mode-tab:hover { color: var(--iwb-text); background: transparent; }
    .iwb-mode-tab:active { transform: none; }
    .iwb-mode-tab.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); border: 0; box-shadow: none; }
    .iwb-mode-goal { align-self: center; color: var(--iwb-faint); font-size: 11px; margin-left: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 48%; }

    /* Workspace surfaces */
    .iwb-workspace {
      margin: 0; border: 0; border-radius: 0; padding: 10px 20px 12px; gap: 16px;
      background-color: transparent;
      background-image: radial-gradient(var(--iwb-dot) 1px, transparent 1px);
      background-size: 22px 22px;
      overflow: hidden; flex: 1; min-height: 0;
    }
    .iwb-asset-layout { padding: 0; gap: 12px; background: transparent; }
    .iwb-workspace > .iwb-side, .iwb-library-layout > .iwb-side, .iwb-role-layout > .iwb-side,
    .iwb-workspace > .iwb-right, .iwb-library-layout > .iwb-lib-detail, .iwb-role-layout > .iwb-role-main {
      background: var(--iwb-glass); border: 1px solid var(--iwb-line); border-radius: 18px; overflow: hidden;
      box-shadow: var(--iwb-shadow); backdrop-filter: blur(22px);
    }
    .iwb-workspace > .iwb-canvas { background: transparent; border: 0; border-radius: 0; box-shadow: none; }
    .iwb-library-layout, .iwb-role-layout { margin: 0; border: 0; border-radius: 0; background: var(--iwb-bg); padding: 12px 20px 16px; gap: 16px; overflow: hidden; }
    .iwb-library-layout > .iwb-side, .iwb-role-layout > .iwb-side,
    .iwb-library-layout > .iwb-lib-detail, .iwb-role-layout > .iwb-role-main {
      background: var(--iwb-surface); backdrop-filter: none; box-shadow: none;
    }
    .iwb-library-layout > .iwb-lib-main { background: transparent; border: 0; border-radius: 0; box-shadow: none; }
    .iwb-asset-layout > .iwb-side, .iwb-asset-layout > .iwb-canvas, .iwb-asset-layout > .iwb-right { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 12px; }
    .iwb-side-head { padding: 14px 12px 10px; gap: 8px; }
    .iwb-side-head > div:first-child { min-width: 0; flex: 1; }
    .iwb-side-title, .iwb-section-title { font-size: 13px; font-weight: 650; letter-spacing: -.01em; }
    .iwb-side-sub, .iwb-section-sub { color: var(--iwb-faint); font-size: 11px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .iwb-section-head { padding: 0 0 12px; align-items: flex-start; }
    .iwb-side-tabs { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 10px; padding: 3px; margin: 0 12px 10px; gap: 2px; }
    .iwb-side-tab { height: 28px; border-radius: 7px; color: var(--iwb-muted); font-size: 11.5px; }
    .iwb-side-tab:hover { background: transparent; color: var(--iwb-text); }
    .iwb-side-tab.active { color: var(--iwb-text); background: var(--iwb-surface); border-color: transparent; box-shadow: 0 1px 0 rgba(255,255,255,.04), 0 0 0 1px var(--iwb-line); }
    .iwb-search-row { padding: 0 12px 10px; }
    .iwb-chip-row { padding: 0 12px 10px; gap: 6px; }
    .iwb-side > .iwb-chip-row { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    .iwb-side > .iwb-chip-row::-webkit-scrollbar { display: none; }
    .iwb-side > .iwb-chip-row .iwb-chip { flex-shrink: 0; }

    /* Shelf gallery */
    .iwb-shelf-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: 10px 8px; padding: 2px 12px 14px; overflow-y: auto; min-height: 0; flex: 1; }
    .iwb-shelf-list > .iwb-empty, .iwb-shelf-list > .iwb-btn, .iwb-shelf-list > .iwb-chip-row, .iwb-shelf-list > .iwb-gal-license { grid-column: 1 / -1; }
    .iwb-asset-card { display: flex; flex-direction: column; align-items: stretch; gap: 6px; width: 100%; min-width: 0; padding: 0; border: 0; border-radius: 0; background: transparent; text-align: left; position: relative; transform: none !important; box-shadow: none !important; }
    .iwb-asset-card:hover, .iwb-asset-card:active { background: transparent; border-color: transparent; }
    .iwb-asset-thumb { width: 100%; height: auto; aspect-ratio: 1 / 1; border-radius: 11px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); flex-shrink: 0; overflow: hidden; transition: transform .2s ease, border-color .2s ease; }
    .iwb-asset-card:hover .iwb-asset-thumb { border-color: var(--iwb-line-2); transform: translateY(-1px); }
    .iwb-asset-meta { min-width: 0; flex: 0 0 auto; padding: 0 2px; }
    .iwb-asset-name { font-size: 11.5px; font-weight: 500; color: var(--iwb-text); }
    .iwb-asset-tag { font-size: 10px; color: var(--iwb-faint); margin-top: 2px; }
    .iwb-role-card .iwb-role-star { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 7px; background: rgba(9,9,11,.52); backdrop-filter: blur(8px); color: rgba(255,255,255,.8); opacity: 0; z-index: 2; }
    .iwb-role-card:hover .iwb-role-star, .iwb-role-card .iwb-role-star.on { opacity: 1; }
    .iwb-role-card .iwb-role-star:hover { background: rgba(9,9,11,.78); color: var(--iwb-warn); transform: none; }
    .iwb-role-card .iwb-role-star.on { color: var(--iwb-warn); }
    .iwb-role-card.active .iwb-asset-thumb { border-color: var(--iwb-accent); box-shadow: 0 0 0 2px var(--iwb-accent-soft); }
    .iwb-role-initial { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 600; color: var(--iwb-accent); background: var(--iwb-accent-soft); }
    .iwb-gal-license { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }

    /* Canvas + slots */
    .iwb-workspace > .iwb-canvas .iwb-canvas-inner { flex: 1; min-height: 0; overflow-y: auto; padding: 2px 2px 12px; }
    .iwb-workspace > .iwb-canvas .iwb-section-head { padding: 2px 0 12px; align-items: center; flex-wrap: wrap; gap: 8px; }
    .iwb-workspace > .iwb-canvas .iwb-section-title { font-size: 14px; }
    .iwb-workspace > .iwb-canvas .iwb-section-sub { display: inline; margin-left: 8px; }
    .iwb-target-hint { display: inline-flex; align-items: center; gap: 4px; background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: 99px; padding: 6px 10px; font-size: 11px; color: var(--iwb-muted); }
    .iwb-target-hint b { color: var(--iwb-text); font-weight: 600; }
    .iwb-slot-grid { gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
    .iwb-slot { position: relative; padding: 14px; border-radius: 16px; border: 1px solid var(--iwb-line); background: var(--iwb-glass); backdrop-filter: blur(18px); box-shadow: 0 8px 24px rgba(0,0,0,.14); min-height: 128px; gap: 8px; transition: border-color .18s, background .18s, transform .18s, box-shadow .18s; }
    .iwb-slot:hover { border-color: var(--iwb-line-2); background: var(--iwb-surface); transform: translateY(-1px); box-shadow: 0 12px 30px rgba(0,0,0,.2); }
    .iwb-slot.active { border-color: var(--iwb-accent); background: var(--iwb-surface); box-shadow: 0 0 0 3px var(--iwb-accent-soft), 0 12px 30px rgba(0,0,0,.2); }
    .iwb-slot.compact { min-height: 0; padding: 12px 14px; background: var(--iwb-glass); }
    .iwb-slot.required { min-height: 180px; padding: 16px; }
    .iwb-slot-head { gap: 6px; }
    .iwb-slot-label { font-weight: 600; font-size: 12.5px; }
    .iwb-slot-badge { font-size: 9.5px; padding: 2px 7px; border-radius: 99px; background: var(--iwb-surface-2); color: var(--iwb-muted); }
    .iwb-slot-badge.req { background: var(--iwb-accent-soft); color: var(--iwb-accent); }
    .iwb-slot-count { margin-left: auto; color: var(--iwb-faint); font-size: 11px; }
    .iwb-slot-hint { font-size: 11px; color: var(--iwb-faint); line-height: 1.5; }
    .iwb-slot-upload { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; padding: 22px 12px; border: 1px dashed var(--iwb-line-2); border-radius: 14px; background: var(--iwb-surface-2); color: var(--iwb-text); font-size: 12.5px; font-weight: 550; text-align: center; transition: border-color .18s, background .18s, color .18s; }
    .iwb-slot-upload:hover { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-text); box-shadow: none; }
    .iwb-slot-upload-sub { font-size: 10.5px; font-weight: 400; color: var(--iwb-faint); }
    .iwb-slot-empty { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; text-align: center; color: var(--iwb-faint); font-size: 11px; border: 1px dashed var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); padding: 10px 8px; }
    .iwb-slot-empty.compact-add { flex: 0 0 auto; min-height: 32px; padding: 5px 9px; border-radius: 9px; border-color: var(--iwb-line); color: var(--iwb-muted); background: var(--iwb-surface-2); }
    .iwb-slot-empty.compact-add:hover { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-accent); }
    .iwb-ref-list { gap: 6px; }
    .iwb-ref-card { padding: 5px; border-radius: 11px; background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); }
    .iwb-ref-card:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); }
    .iwb-ref-thumb { width: 40px; height: 40px; border-radius: 8px; }
    .iwb-ref-name { font-size: 11.5px; }
    .iwb-ref-sub { font-size: 10px; color: var(--iwb-faint); }
    .iwb-role-binding { border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface); padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .iwb-role-binding-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .iwb-role-binding-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .iwb-role-binding-name { font-size: 12px; font-weight: 600; color: var(--iwb-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-role-binding-count { padding: 1px 6px; border: 1px solid var(--iwb-line); border-radius: 999px; color: var(--iwb-faint); font-size: 10px; white-space: nowrap; }
    .iwb-role-binding-role-tag { padding: 1px 5px; border: 1px solid var(--iwb-line); border-radius: 4px; background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: 9px; line-height: 1.4; white-space: nowrap; }
    .iwb-role-binding-role-tag.main { background: var(--iwb-accent-soft); border-color: transparent; color: var(--iwb-accent); font-weight: 600; }
    .iwb-role-binding-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
    .iwb-role-bind-action { height: 24px; padding: 0 7px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--iwb-faint); font-size: 10.5px; cursor: pointer; }
    .iwb-role-bind-action:hover { color: var(--iwb-text); background: var(--iwb-surface-2); }
    .iwb-role-bind-action.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); }
    .iwb-role-binding-note { color: var(--iwb-faint); font-size: 10px; line-height: 1.4; }
    .iwb-role-binding-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(68px, 1fr)); gap: 7px; max-height: 210px; overflow-y: auto; padding-right: 2px; }
    .iwb-role-binding-tile { min-width: 0; padding: 0; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface-2); color: var(--iwb-text); text-align: center; cursor: pointer; overflow: hidden; opacity: .55; transition: opacity .15s, border-color .15s, box-shadow .15s; }
    .iwb-role-binding-tile:hover { opacity: .9; border-color: var(--iwb-line-2); }
    .iwb-role-binding-tile.active { opacity: 1; border-color: var(--iwb-accent); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }
    .iwb-role-binding-tile.primary { border-color: var(--iwb-ok); }
    .iwb-role-binding-tile.primary.active { border-color: var(--iwb-ok); box-shadow: 0 0 0 1px rgba(74,222,128,.16); }
    .iwb-role-binding-tile.sheet .iwb-role-binding-kind { color: var(--iwb-warn); }
    .iwb-role-binding-thumb { position: relative; aspect-ratio: 1 / 1; background: var(--iwb-surface); overflow: hidden; }
    .iwb-role-binding-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .iwb-role-binding-check { position: absolute; top: 4px; right: 4px; width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(9,9,11,.62); color: transparent; border: 1px solid rgba(255,255,255,.35); backdrop-filter: blur(4px); }
    .iwb-role-binding-tile.active .iwb-role-binding-check { background: var(--iwb-accent); color: var(--iwb-bg); border-color: transparent; }
    .iwb-role-binding-primary { position: absolute; left: 4px; top: 4px; padding: 1px 4px; border-radius: 4px; background: rgba(9,9,11,.68); color: #fff; font-size: 9px; line-height: 1.35; backdrop-filter: blur(4px); }
    .iwb-role-binding-sheet { position: absolute; left: 4px; bottom: 4px; padding: 1px 4px; border-radius: 4px; background: rgba(9,9,11,.68); color: var(--iwb-warn); font-size: 9px; line-height: 1.35; backdrop-filter: blur(4px); }
    .iwb-role-binding-meta { padding: 5px 3px 4px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    .iwb-role-binding-label { font-size: 10.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-role-binding-kind { font-size: 9px; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-role-assoc { background: var(--iwb-accent-soft); border-color: transparent; border-radius: 11px; padding: 9px 10px; margin-bottom: 0; }
    .iwb-role-assoc-label { color: var(--iwb-accent); }
    .iwb-tips { margin-top: 14px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-glass); backdrop-filter: blur(18px); }
    .iwb-tips-title { padding: 10px 12px; color: var(--iwb-muted); font-weight: 600; }
    .iwb-tips-grid { padding: 0 12px 12px; }
    .iwb-tip b { color: var(--iwb-text); }
    .iwb-slot-more { border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-glass); backdrop-filter: blur(18px); }

    /* Prompt composer */
    .iwb-workspace > .iwb-right { display: flex; flex-direction: column; }
    .iwb-workspace > .iwb-right .iwb-section-head { padding: 15px 16px 8px; align-items: center; }
    .iwb-workspace > .iwb-right .iwb-section-head .iwb-section-sub { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 99px; padding: 3px 8px; font-size: 10px; color: var(--iwb-muted); margin: 0; white-space: nowrap; }
    .iwb-prompt-form { padding: 6px 16px 14px; gap: 14px; }
    .iwb-field { gap: 7px; }
    .iwb-field-label { color: var(--iwb-muted); font-size: 11px; font-weight: 500; letter-spacing: .01em; }
    .iwb-field-hint { color: var(--iwb-faint); }
    .iwb-workspace > .iwb-right .iwb-textarea { height: 86px; min-height: 86px; padding: 10px 12px; border-radius: 12px; line-height: 1.6; font-size: 13px; }
    .iwb-prompt-field { gap: 6px; }
    .iwb-field-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-assist-trigger { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border: 1px solid var(--iwb-line); border-radius: 7px; background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: 10.5px; font-weight: 500; cursor: pointer; flex-shrink: 0; transition: background .16s, border-color .16s, color .16s; }
    .iwb-assist-trigger.has-text { color: var(--iwb-accent); border-color: var(--iwb-line-2); background: var(--iwb-accent-soft); }
    .iwb-assist-trigger:hover:not(:disabled) { color: var(--iwb-text); border-color: var(--iwb-line-2); }
    .iwb-assist-trigger.has-text:hover:not(:disabled) { color: var(--iwb-accent); }
    .iwb-assist-trigger:disabled { opacity: .42; cursor: not-allowed; }
    .iwb-assist-trigger svg { flex-shrink: 0; }
    .iwb-prompt-head-actions { display: flex; align-items: center; justify-content: flex-end; gap: 4px; flex-wrap: wrap; }
    .iwb-field-head .iwb-field-hint { max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; }
    .iwb-assist-goals { display: flex; flex-wrap: wrap; gap: 4px; flex-shrink: 0; }
    .iwb-assist-goal { height: 24px; padding: 0 8px; font-size: 10.5px; }
    .iwb-chat-panel { padding-bottom: 10px; gap: 8px; }
    .iwb-chat-chips { display: flex; flex-wrap: wrap; gap: 4px; flex-shrink: 0; }
    .iwb-chat-chip { height: 24px; padding: 0 8px; font-size: 10.5px; }
    .iwb-chat-messages { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding: 2px 2px 4px; }
    .iwb-chat-msg { max-width: 94%; display: flex; flex-direction: column; gap: 3px; padding: 8px 9px; border-radius: 10px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); }
    .iwb-chat-msg.user { align-self: flex-end; background: var(--iwb-accent-soft); border-color: transparent; }
    .iwb-chat-msg.assistant { align-self: flex-start; }
    .iwb-chat-role { font-size: 9.5px; color: var(--iwb-faint); font-weight: 600; }
    .iwb-chat-msg.user .iwb-chat-role { color: var(--iwb-accent); }
    .iwb-chat-content { font-size: 12px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; color: var(--iwb-text); }
    .iwb-chat-msg-actions { display: flex; gap: 4px; margin-top: 2px; }
    .iwb-chat-empty { margin: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; padding: 18px 12px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-chat-empty svg { color: var(--iwb-accent); }
    .iwb-chat-empty > div:last-child { color: var(--iwb-faint); font-size: 10.5px; line-height: 1.5; max-width: 240px; }
    .iwb-chat-thinking { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--iwb-muted); flex-shrink: 0; }
    .iwb-chat-error { flex: 0 0 auto; padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: 8px; }
    .iwb-chat-compose { display: flex; gap: 6px; align-items: flex-end; flex-shrink: 0; }
    .iwb-chat-input { flex: 1; min-height: 44px; max-height: 110px; resize: vertical; font-size: 11.5px; padding: 8px 9px; }
    .iwb-chat-send { height: 32px; padding: 0 12px; flex-shrink: 0; }
    .iwb-assist-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 9px; padding: 8px 16px 14px; overflow: hidden; }
    .iwb-assist-head { display: flex; align-items: center; gap: 6px; min-width: 0; flex-shrink: 0; }
    .iwb-assist-title { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; color: var(--iwb-text); white-space: nowrap; }
    .iwb-assist-title svg { color: var(--iwb-accent); flex-shrink: 0; }
    .iwb-assist-model { margin-left: auto; min-width: 0; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--iwb-faint); font-size: 9.5px; }
    .iwb-assist-close { color: var(--iwb-faint); }
    .iwb-assist-loading { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-assist-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
    .iwb-assist-prompt { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 11px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); color: var(--iwb-text); font-size: 12.5px; line-height: 1.65; white-space: pre-wrap; word-break: break-word; }
    .iwb-assist-notes { flex-shrink: 0; color: var(--iwb-faint); font-size: 10.5px; line-height: 1.5; }
    .iwb-assist-error { flex: 1; min-height: 0; overflow-y: auto; color: var(--iwb-bad); font-size: 12px; line-height: 1.6; }
    .iwb-assist-actions { flex-shrink: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .iwb-assist-actions .iwb-btn.tiny { flex: 1; min-width: 0; white-space: nowrap; padding: 0 6px; }
    .iwb-req-details { border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); }
    .iwb-req-summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 8px 10px; font-size: 11px; user-select: none; }
    .iwb-req-summary::-webkit-details-marker { display: none; }
    .iwb-req-summary::before { content: '▸'; color: var(--iwb-faint); font-size: 9px; transition: transform .15s; flex-shrink: 0; }
    .iwb-req-details[open] > .iwb-req-summary::before { transform: rotate(90deg); }
    .iwb-req-label { color: var(--iwb-muted); font-weight: 500; flex-shrink: 0; }
    .iwb-req-value { flex: 1; min-width: 0; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-req-body { padding: 0 8px 8px; display: flex; flex-direction: column; gap: 6px; }
    .iwb-req-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-req-row .iwb-foot-hint { font-size: 10px; }
    .iwb-link-btn { border: 0; background: transparent; color: var(--iwb-accent); font-size: 11px; padding: 0; cursor: pointer; flex-shrink: 0; }
    .iwb-link-btn:hover:not(:disabled) { text-decoration: underline; text-underline-offset: 2px; }
    .iwb-link-btn:disabled { opacity: .35; cursor: default; }
    .iwb-workspace > .iwb-right .iwb-textarea.iwb-req-textarea { height: 58px; min-height: 58px; padding: 8px 10px; border-radius: 8px; font-size: 11.5px; line-height: 1.5; background: var(--iwb-surface); }
    .iwb-prompt-form { gap: 12px; }
    .iwb-gen-options { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 12px; padding: 10px; gap: 10px; }
    .iwb-seg { background: var(--iwb-surface); border-color: transparent; border-radius: 8px; padding: 2px; gap: 2px; }
    .iwb-seg-btn { height: 26px; border-radius: 6px; color: var(--iwb-muted); }
    .iwb-seg-btn:hover { background: transparent; color: var(--iwb-text); }
    .iwb-seg-btn.active { background: var(--iwb-accent-soft); color: var(--iwb-accent); box-shadow: none; }
    .iwb-edit-kind { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 10px; }
    .iwb-edit-kind-btn { border-radius: 7px; }
    .iwb-edit-kind-btn.active { background: var(--iwb-surface); color: var(--iwb-text); box-shadow: 0 1px 0 rgba(255,255,255,.04), 0 0 0 1px var(--iwb-line); }
    .iwb-aspect-grid { gap: 6px; }
    .iwb-aspect-btn { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 10px; padding: 8px 2px; }
    .iwb-aspect-btn:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); transform: none; }
    .iwb-aspect-btn.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); box-shadow: none; }
    .iwb-toggle { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 10px; }
    .iwb-toggle:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); }
    .iwb-toggle.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }
    .iwb-toggle.active .iwb-toggle-dot { background: var(--iwb-accent); border-color: var(--iwb-accent); }
    .iwb-templates, .iwb-simple-advanced, .iwb-preview-box { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 10px; }
    .iwb-template-row { background: var(--iwb-surface); border-color: var(--iwb-line); border-radius: 9px; }
    .iwb-prompt-pre { background: var(--iwb-surface); border-radius: 7px; }
    .iwb-validation { color: var(--iwb-bad); background: transparent; border-color: var(--iwb-bad); border-radius: 9px; }
    .iwb-note { color: var(--iwb-warn); }
    .iwb-workspace > .iwb-right .iwb-prompt-footer { padding: 12px 16px 14px; background: var(--iwb-glass); border-top: 1px solid var(--iwb-line); box-shadow: none; gap: 8px; }
    .iwb-workspace > .iwb-right .iwb-gen-actions { display: flex; flex-wrap: nowrap; align-items: center; gap: 8px; }
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn:not(.big) { height: 44px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-text); font-size: 12px; flex-shrink: 0; }
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn:not(.big):hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-line-2); }
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn.primary.big { flex: 1; height: 44px; border-radius: 12px; border: 0; background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); font-size: 13px; font-weight: 650; letter-spacing: -.01em; }
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn.primary.big:hover:not(:disabled) { background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); filter: brightness(1.06); }
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn.danger { color: var(--iwb-bad); border-color: var(--iwb-line); background: transparent; }
    .iwb-job-line { color: var(--iwb-muted); font-size: 11px; }
    .iwb-foot-hint { color: var(--iwb-faint); }

    /* Results feed */
    .iwb-results { flex-shrink: 0; display: flex; flex-direction: column; margin: 0 20px 12px; max-height: 186px; border: 1px solid var(--iwb-line); border-radius: 16px; background: var(--iwb-surface); box-shadow: none; overflow: hidden; }
    .iwb-results-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 14px; flex-shrink: 0; }
    .iwb-results-title { gap: 8px; min-width: 0; flex-shrink: 0; }
    .iwb-results-title .iwb-section-sub { margin: 0; white-space: nowrap; }
    .iwb-history-tools { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 0; flex: 1; min-width: 0; }
    .iwb-history-tools .iwb-history-search { flex: 1; max-width: 230px; }
    .iwb-history-tools .iwb-search-box .iwb-search-input { height: 30px; }
    .iwb-history-tools .iwb-chip { height: 30px; padding: 0 10px; display: inline-flex; align-items: center; gap: 5px; }
    .iwb-history-tools .iwb-hico { display: inline-flex; }
    .iwb-results-refresh { height: 30px; display: inline-flex; align-items: center; gap: 5px; }
    .iwb-history-row { align-items: flex-start; padding: 0 14px 10px; gap: 10px; min-height: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: var(--iwb-line) transparent; }
    .iwb-history-row::-webkit-scrollbar { height: 5px; }
    .iwb-history-row::-webkit-scrollbar-thumb { background: var(--iwb-line); border: 0; border-radius: 99px; }
    .iwb-live-row { padding: 0 14px 10px; gap: 10px; }
    .iwb-live-card { width: 150px; border-radius: 10px; background: var(--iwb-surface-2); border-color: var(--iwb-line); overflow: hidden; }
    .iwb-live-card .iwb-img, .iwb-live-ph { height: 96px; }
    .iwb-result-card { width: 312px; height: 112px; flex-shrink: 0; flex-direction: row; border-radius: 12px; background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); box-shadow: none; overflow: visible; transition: border-color .18s; }
    .iwb-result-card:hover { transform: none; border-color: var(--iwb-line-2); box-shadow: none; }
    .iwb-result-card.favorite { border-color: var(--iwb-warn); }
    .iwb-result-card.compare-selected { border-color: var(--iwb-accent-2); box-shadow: 0 0 0 1px var(--iwb-accent-2); }
    .iwb-result-media { width: 112px; height: 112px; flex-shrink: 0; background: #050506; border-radius: 11px 0 0 11px; overflow: hidden; }
    .iwb-result-card:hover .iwb-result-media .iwb-img { transform: scale(1.025); }
    .iwb-result-body { position: relative; flex: 1; min-width: 0; padding: 8px 9px 8px 10px; gap: 3px; justify-content: center; }
    .iwb-result-top { align-items: center; }
    .iwb-result-prompt { font-size: 11.5px; font-weight: 500; }
    .iwb-result-meta { font-size: 9.5px; color: var(--iwb-faint); }
    .iwb-result-usage { display: none; }
    .iwb-result-fav { width: 22px; height: 22px; line-height: 20px; }
    .iwb-result-fav:hover { background: var(--iwb-surface); }
    .iwb-result-actions { gap: 2px; margin-top: 1px; flex-wrap: nowrap; }
    .iwb-result-actions .iwb-btn { height: 23px; padding: 0 6px; border-radius: 7px; font-size: 10.5px; background: transparent; border-color: transparent; color: var(--iwb-muted); }
    .iwb-result-actions .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface); border-color: transparent; color: var(--iwb-text); }
    .iwb-result-actions .iwb-btn.primary { background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); }
    .iwb-result-actions .iwb-btn.primary:hover:not(:disabled) { background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); filter: brightness(1.06); }
    .iwb-result-actions .iwb-btn.danger { color: var(--iwb-bad); }
    .iwb-result-more { margin-top: 0; }
    .iwb-result-more-summary { color: var(--iwb-faint); font-size: 10px; padding: 1px 2px; }
    .iwb-result-more-summary:hover { color: var(--iwb-text); }
    .iwb-result-more-menu { position: absolute; inset: 0 0 18px 0; z-index: 30; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: center; gap: 4px; margin: 0; padding: 6px; background: var(--iwb-surface); border: 0; border-bottom: 1px solid var(--iwb-line); border-radius: 0; box-shadow: none; }
    .iwb-result-more-menu .iwb-btn { height: 26px; padding: 0 6px; font-size: 10.5px; background: transparent; border-color: transparent; color: var(--iwb-muted); border-radius: 7px; }
    .iwb-result-more-menu .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface-2); color: var(--iwb-text); }
    .iwb-result-more-menu .iwb-btn.danger { color: var(--iwb-bad); }
    .iwb-history-more { padding: 0 14px 10px; }

    /* Asset library */
    .iwb-lib-side-actions { padding: 0 12px 10px; gap: 6px; }
    .iwb-lib-side-actions .iwb-btn { flex: 1; }
    .iwb-lib-nav { padding: 0 8px 14px; gap: 12px; }
    .iwb-lib-nav-title { padding: 0 8px 4px; color: var(--iwb-faint); font-weight: 600; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; }
    .iwb-lib-nav-item { height: 32px; padding: 0 10px; border-radius: 8px; color: var(--iwb-muted); }
    .iwb-lib-nav-item:hover { background: var(--iwb-surface-2); color: var(--iwb-text); }
    .iwb-lib-nav-item.active { background: var(--iwb-surface-2); border-color: transparent; color: var(--iwb-text); box-shadow: inset 2px 0 0 var(--iwb-accent); }
    .iwb-lib-nav-item.active::before { display: none; }
    .iwb-lib-count { background: transparent; padding: 0; min-width: 0; color: var(--iwb-faint); }
    .iwb-lib-nav-item.active .iwb-lib-count { color: var(--iwb-accent); background: transparent; }
    .iwb-lib-tag-list { gap: 5px; }
    .iwb-lib-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
    .iwb-lib-toolbar { flex-shrink: 0; flex-wrap: nowrap; background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: 14px; padding: 8px 10px; margin: 0 0 12px; gap: 6px; }
    .iwb-lib-toolbar .iwb-search-box { flex: 1 1 110px; min-width: 90px; }
    .iwb-lib-toolbar > * { flex-shrink: 0; }
    .iwb-lib-toolbar .iwb-search-box { flex-shrink: 1; }
    .iwb-lib-toolbar .iwb-lib-sort { max-width: 92px; }
    .iwb-lib-count-text { display: none; }
    .iwb-history-row { scrollbar-width: thin; scrollbar-color: var(--iwb-line-2) transparent; }
    .iwb-lib-batchbar { background: var(--iwb-accent-soft); border: 1px solid var(--iwb-line); border-radius: 12px; margin-bottom: 12px; padding: 8px 10px; box-shadow: none; }
    .iwb-lib-batch-count { background: transparent; color: var(--iwb-accent); padding: 0; }
    .iwb-library-content { flex: 1; min-height: 0; overflow-y: auto; padding: 0 2px 2px 0; background: transparent; }
    .iwb-library-grid { gap: 12px; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
    .iwb-lib-card { position: relative; display: block; aspect-ratio: 4 / 5; border-radius: 14px; background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); box-shadow: none; overflow: hidden; transition: border-color .18s, box-shadow .18s; }
    .iwb-lib-card:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); transform: none; box-shadow: 0 12px 30px rgba(0,0,0,.24); }
    .iwb-lib-card.active { border-color: var(--iwb-accent); box-shadow: 0 0 0 2px var(--iwb-accent-soft); }
    .iwb-lib-card.checked { border-color: var(--iwb-accent); box-shadow: 0 0 0 2px var(--iwb-accent-soft); }
    .iwb-lib-cover { position: absolute; inset: 0; width: 100%; height: 100%; aspect-ratio: auto; background: var(--iwb-surface-2); }
    .iwb-lib-cover .iwb-img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .35s ease; }
    .iwb-lib-card:hover .iwb-lib-cover .iwb-img { transform: scale(1.035); }
    .iwb-lib-img-count { position: absolute; right: 8px; top: 8px; font-size: 10px; background: rgba(9,9,11,.64); border: 1px solid rgba(255,255,255,.16); color: #fff; padding: 2px 7px; border-radius: 99px; backdrop-filter: blur(8px); }
    .iwb-lib-check { position: absolute; top: 8px; left: 8px; width: 16px; height: 16px; border: 1.5px solid rgba(255,255,255,.85); background-color: rgba(9,9,11,.32); opacity: 0; z-index: 2; }
    .iwb-lib-card:hover .iwb-lib-check, .iwb-lib-card.checked .iwb-lib-check { opacity: 1; }
    .iwb-lib-check:hover { border-color: #fff; }
    .iwb-lib-check:checked { border-color: transparent; background-color: var(--iwb-accent); box-shadow: none; }
    .iwb-lib-fav { position: absolute; top: 8px; right: 8px; z-index: 2; width: 26px; height: 26px; background: rgba(9,9,11,.5); border: 1px solid rgba(255,255,255,.14); color: rgba(255,255,255,.86); backdrop-filter: blur(8px); opacity: 0; transition: opacity .16s, background .16s; }
    .iwb-lib-card:hover .iwb-lib-fav, .iwb-lib-fav.on { opacity: 1; }
    .iwb-lib-fav:hover { background: rgba(9,9,11,.78); border-color: rgba(255,255,255,.28); color: #fff; transform: none; }
    .iwb-lib-fav.on { color: var(--iwb-warn); background: rgba(9,9,11,.68); border-color: rgba(251,191,36,.4); }
    .iwb-lib-fav-on { color: var(--iwb-warn); border-color: transparent; background: var(--iwb-accent-soft); }
    .iwb-lib-card-meta { position: absolute; left: 0; right: 0; bottom: 0; padding: 34px 11px 10px; display: flex; flex-direction: column; gap: 4px; min-width: 0; background: var(--iwb-card-overlay); color: #fff; pointer-events: none; }
    .iwb-lib-card-name { color: #fff; font-size: 12.5px; font-weight: 600; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
    .iwb-lib-card-tags { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; overflow: hidden; max-height: 20px; }
    .iwb-lib-card-tags .iwb-pill { background: rgba(255,255,255,.16); border-color: rgba(255,255,255,.18); color: rgba(255,255,255,.92); font-size: 9px; padding: 2px 6px; backdrop-filter: blur(6px); }
    .iwb-lib-card-tag { font-size: 10px; color: rgba(255,255,255,.64); }
    .iwb-lib-detail { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .iwb-lib-detail .iwb-section-head { padding: 14px 14px 8px; }
    .iwb-lib-detail-body { padding: 12px 14px 14px; gap: 12px; }
    .iwb-lib-detail-img { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 12px; }
    .iwb-lib-detail-img:hover { border-color: var(--iwb-line-2); box-shadow: none; }
    .iwb-lib-thumb { width: 54px; height: 70px; background: var(--iwb-surface-2); border-radius: 8px; }
    .iwb-lib-thumb:hover { border-color: var(--iwb-line-2); transform: none; }
    .iwb-lib-thumb.active { border-color: var(--iwb-accent); box-shadow: 0 0 0 1px var(--iwb-accent); }
    .iwb-lib-desc, .iwb-lib-piece, .iwb-lib-dropzone { background: var(--iwb-surface-2); border-color: var(--iwb-line); }
    .iwb-lib-dropzone { border-color: var(--iwb-line-2); }
    .iwb-lib-dropzone:hover, .iwb-lib-dropzone.over { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }
    .iwb-lib-detail-foot { padding: 12px 14px; background: var(--iwb-surface); border-top: 1px solid var(--iwb-line); }
    .iwb-lib-more { padding-top: 12px; }

    /* Role library */
    .iwb-role-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .iwb-role-panel-head { background: transparent; padding: 18px 20px 14px; border-bottom: 1px solid var(--iwb-line); align-items: center; }
    .iwb-role-panel-title { font-size: 16px; font-weight: 650; letter-spacing: -.02em; }
    .iwb-role-panel-sub { color: var(--iwb-faint); font-size: 11px; margin-top: 3px; }
    .iwb-role-panel-body { padding: 18px 20px; gap: 18px; }
    .iwb-role-identity { display: flex; gap: 16px; align-items: center; padding: 14px; border: 1px solid var(--iwb-line); border-radius: 16px; background: var(--iwb-surface-2); }
    .iwb-role-avatar { width: 108px; height: 108px; border-radius: 14px; overflow: hidden; border: 1px solid var(--iwb-line); background: var(--iwb-surface); flex-shrink: 0; }
    .iwb-role-avatar .iwb-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .iwb-role-avatar .iwb-role-initial.big { width: 100%; height: 100%; font-size: 34px; }
    .iwb-role-stats { color: var(--iwb-faint); font-size: 11px; margin-top: 6px; }
    .iwb-role-section .iwb-section-head { padding: 0 0 8px; }
    .iwb-role-advanced { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 12px; }
    .iwb-role-advanced-summary { color: var(--iwb-muted); font-size: 12px; font-weight: 500; }
    .iwb-role-assist { display: flex; flex-direction: column; gap: 7px; padding: 10px; border: 1px solid var(--iwb-line); border-radius: 11px; background: var(--iwb-surface); }
    .iwb-role-assist-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .iwb-role-assist-hint { color: var(--iwb-faint); font-size: 10.5px; line-height: 1.5; }
    .iwb-role-assist-hint.ok { color: var(--iwb-ok); }
    .iwb-role-details-body { display: flex; flex-direction: column; gap: 11px; }
    .iwb-role-lock-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .iwb-role-lock-chip { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 9px; border: 1px solid var(--iwb-line); border-radius: 999px; background: transparent; color: var(--iwb-muted); font-size: 11px; cursor: pointer; transition: background .15s, border-color .15s, color .15s; }
    .iwb-role-lock-chip:hover { border-color: var(--iwb-line-2); color: var(--iwb-text); }
    .iwb-role-lock-chip.on { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-text); }
    .iwb-role-anchor-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 9px; }
    .iwb-role-anchor-grid .iwb-field { min-width: 0; gap: 5px; }
    .iwb-role-anchor-grid .iwb-input { height: 34px; font-size: 12px; }
    .iwb-role-legacy { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 9px; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface); color: var(--iwb-faint); font-size: 10.5px; line-height: 1.5; }
    .iwb-role-legacy > span { flex: 1 1 220px; }
    .iwb-role-preview-body { gap: 8px; }
    .iwb-role-preview-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--iwb-muted); }
    .iwb-role-preview-text { margin: 0; padding: 9px 10px; max-height: 150px; overflow: auto; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface); color: var(--iwb-text); font-size: 10.5px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; font-family: inherit; }
    .iwb-role-preview-warn { display: flex; flex-direction: column; gap: 3px; color: var(--iwb-warn); font-size: 10.5px; line-height: 1.5; }
    .iwb-consistency-ai { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 5px; }
    .iwb-role-ref-grid, .iwb-ref-grid { gap: 8px; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); }
    .iwb-role-ref, .iwb-consistency-card { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 12px; overflow: hidden; }
    .iwb-role-ref.primary { border-color: var(--iwb-accent); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }
    .iwb-role-ref-img { background: var(--iwb-surface); }
    .iwb-role-ref-meta { padding: 8px; gap: 6px; }
    .iwb-role-extra-textarea { min-height: 54px; padding: 8px 10px; font-size: 12px; line-height: 1.5; }
    .iwb-role-prompt-view { border: 1px solid var(--iwb-line); border-radius: 11px; background: var(--iwb-surface-2); padding: 9px 10px; }
    .iwb-role-prompt-view > summary { cursor: pointer; font-size: 11px; font-weight: 500; color: var(--iwb-muted); user-select: none; }
    .iwb-role-prompt-view > summary:hover { color: var(--iwb-text); }
    .iwb-role-prompt-list { display: flex; flex-direction: column; gap: 8px; margin-top: 9px; max-height: 260px; overflow-y: auto; }
    .iwb-role-prompt-item { padding: 8px; border-radius: 8px; background: var(--iwb-surface); border: 1px solid var(--iwb-line); }
    .iwb-role-prompt-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; margin-bottom: 4px; }
    .iwb-role-prompt-head b { font-weight: 600; color: var(--iwb-text); }
    .iwb-role-prompt-head span { color: var(--iwb-faint); font-size: 10px; }
    .iwb-role-prompt-item p { margin: 0; font-size: 10.5px; line-height: 1.55; color: var(--iwb-muted); white-space: pre-wrap; word-break: break-word; }
    .iwb-role-gen-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .iwb-role-gen-actions .iwb-btn { height: 38px; border-radius: 10px; background: var(--iwb-surface-2); border-color: var(--iwb-line); }
    .iwb-role-gen-actions .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-line-2); }
    .iwb-role-side-foot { border-top: 1px solid var(--iwb-line); padding: 10px 14px; }
    .iwb-role-layout .iwb-prompt-footer { padding: 12px 20px 14px; background: var(--iwb-surface); border-top: 1px solid var(--iwb-line); }
    .iwb-role-layout .iwb-gen-actions { flex-wrap: nowrap; gap: 8px; }
    .iwb-role-layout .iwb-gen-actions > .iwb-btn:not(.big) { height: 44px; border-radius: 12px; }
    .iwb-role-layout .iwb-gen-actions > .iwb-btn.primary.big { flex: 1; height: 44px; border-radius: 12px; font-size: 13px; font-weight: 650; }
    .iwb-version-tag { color: var(--iwb-accent); background: var(--iwb-accent-soft); }
    .iwb-role-assoc-hint { color: var(--iwb-muted); }

    /* Role creation layout */
    .iwb-role-panel { container-type: inline-size; }
    .iwb-role-panel-head.iwb-role-create-head,
    .iwb-role-layout .iwb-prompt-footer.iwb-role-create-footer {
      padding-left: max(24px, calc((100% - 1040px) / 2));
      padding-right: max(24px, calc((100% - 1040px) / 2));
    }
    .iwb-role-create-body { padding: 20px 24px 24px; }
    .iwb-role-create { width: 100%; max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .iwb-role-create-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(300px, .85fr); gap: 16px; align-items: start; }
    .iwb-role-create-side { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
    .iwb-role-create-card { min-width: 0; padding: 16px; display: flex; flex-direction: column; gap: 14px; border: 1px solid var(--iwb-line); border-radius: 16px; background: var(--iwb-surface-2); }
    .iwb-role-create-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .iwb-role-create-card-head > div:first-child { min-width: 0; flex: 1; }
    .iwb-role-create-card-head > .iwb-btn { flex-shrink: 0; }
    .iwb-role-create-card-title { font-size: 13px; font-weight: 650; color: var(--iwb-text); letter-spacing: -.01em; }
    .iwb-role-create-card-sub { margin-top: 3px; color: var(--iwb-faint); font-size: 11px; line-height: 1.5; }
    .iwb-role-create .iwb-field { gap: 7px; }
    .iwb-role-create .iwb-role-create-appearance { min-height: 132px; line-height: 1.6; resize: vertical; }
    .iwb-role-create .iwb-role-extra-textarea { min-height: 62px; }
    .iwb-role-create .iwb-draft-ref-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .iwb-role-draft-ref { display: flex; flex-direction: column; background: var(--iwb-surface); }
    .iwb-role-draft-ref-img { position: relative; height: 104px; background: var(--iwb-surface-2); }
    .iwb-role-draft-ref-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .iwb-role-draft-ref-badge { position: absolute; top: 6px; left: 6px; background: rgba(9,9,11,.72); backdrop-filter: blur(6px); }
    .iwb-role-draft-ref-remove { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: rgba(9,9,11,.68); color: #fff; cursor: pointer; backdrop-filter: blur(6px); transition: background .15s; }
    .iwb-role-draft-ref-remove:hover { background: var(--iwb-bad); }
    .iwb-role-draft-ref-body { padding: 7px; display: flex; flex-direction: column; gap: 5px; }
    .iwb-role-draft-ref-body .iwb-input { height: 28px; padding: 0 8px; font-size: 11px; border-radius: 7px; }
    .iwb-role-upload-type { width: auto; min-width: 82px; height: 28px; padding: 0 8px; font-size: 11px; border-radius: 7px; }
    .iwb-role-draft-ref-set { align-self: flex-start; padding: 0; border: 0; background: transparent; color: var(--iwb-faint); font-size: 10.5px; cursor: pointer; }
    .iwb-role-draft-ref-set:hover:not(:disabled) { color: var(--iwb-accent); }
    .iwb-role-draft-ref-set:disabled { color: var(--iwb-ok); opacity: 1; cursor: default; }
    .iwb-role-ref-empty { width: 100%; min-height: 116px; padding: 16px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1px dashed var(--iwb-line-2); border-radius: 12px; background: var(--iwb-surface); color: var(--iwb-muted); cursor: pointer; text-align: center; transition: border-color .16s, background .16s, color .16s; }
    .iwb-role-ref-empty:hover:not(:disabled) { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-text); }
    .iwb-role-ref-empty svg { color: var(--iwb-faint); }
    .iwb-role-ref-empty strong { font-size: 12px; font-weight: 600; color: var(--iwb-text); }
    .iwb-role-ref-empty span { font-size: 10.5px; color: var(--iwb-faint); line-height: 1.5; }
    .iwb-role-kind-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .iwb-role-kind-btn { position: relative; display: flex; flex-direction: column; gap: 2px; padding: 10px 10px 9px; border: 1px solid var(--iwb-line); border-radius: 11px; background: var(--iwb-surface); color: var(--iwb-text); text-align: left; cursor: pointer; transition: border-color .16s, background .16s, box-shadow .16s; }
    .iwb-role-kind-btn:hover { border-color: var(--iwb-line-2); background: var(--iwb-surface-2); }
    .iwb-role-kind-btn.active { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }
    .iwb-role-kind-label { padding-right: 18px; font-size: 12px; font-weight: 600; }
    .iwb-role-kind-desc { color: var(--iwb-faint); font-size: 10px; }
    .iwb-role-kind-check { position: absolute; top: 8px; right: 8px; width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--iwb-accent); color: var(--iwb-bg); }
    .iwb-role-create-note { padding-top: 2px; color: var(--iwb-faint); font-size: 10.5px; line-height: 1.55; }
    .iwb-role-create > .iwb-role-advanced { margin: 0; }
    .iwb-role-create-footer { flex-direction: row; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .iwb-role-create-footer > .iwb-gen-actions { order: 2; flex: 0 0 auto; gap: 8px; }
    .iwb-role-create-footer > .iwb-foot-hint { order: 1; flex: 1 1 240px; min-width: 0; line-height: 1.5; }
    .iwb-role-create-footer .iwb-gen-actions > .iwb-btn { height: 40px; border-radius: 10px; }
    .iwb-role-create-footer .iwb-gen-actions > .iwb-btn.primary.big { flex: 0 0 auto; min-width: 168px; padding: 0 22px; }
    @container (max-width: 720px) {
      .iwb-role-panel-head.iwb-role-create-head,
      .iwb-role-layout .iwb-prompt-footer.iwb-role-create-footer { padding-left: 14px; padding-right: 14px; }
      .iwb-role-create-body { padding: 14px; }
      .iwb-role-create-grid { grid-template-columns: 1fr; }
      .iwb-role-create-footer { align-items: stretch; }
      .iwb-role-create-footer > .iwb-gen-actions { width: 100%; flex-wrap: wrap; }
      .iwb-role-create-footer .iwb-gen-actions > .iwb-btn { flex: 1 1 auto; }
    }

    /* Settings section */
    .iwb-settings-page { display: flex; flex-direction: column; gap: 14px; padding: 4px 2px 24px; }
    .iwb-settings-loading { display: flex; align-items: center; gap: 8px; padding: 28px 4px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-settings-card { border: 1px solid var(--iwb-line); border-radius: 14px; background: var(--iwb-surface-2); overflow: hidden; }
    .iwb-settings-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--iwb-line); }
    .iwb-settings-card-title { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 600; color: var(--iwb-text); }
    .iwb-settings-card-sub { color: var(--iwb-faint); font-size: 11px; }
    .iwb-settings-card-body { display: flex; flex-direction: column; gap: 12px; padding: 14px; }
    .iwb-settings-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
    .iwb-settings-inline { display: flex; align-items: center; gap: 6px; }
    .iwb-settings-inline .iwb-input { flex: 1; min-width: 0; }
    .iwb-settings-check { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--iwb-muted); line-height: 1.5; cursor: pointer; }
    .iwb-settings-check input { accent-color: var(--iwb-accent); }
    .iwb-settings-hint { color: var(--iwb-faint); font-size: 11px; line-height: 1.55; }
    .iwb-settings-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; padding-top: 2px; }
    .iwb-settings-msg { padding: 9px 11px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); font-size: 12px; color: var(--iwb-muted); }
    .iwb-settings-msg.ok { color: var(--iwb-ok); border-color: var(--iwb-ok); }
    .iwb-settings-msg.bad { color: var(--iwb-bad); border-color: var(--iwb-bad); }

    /* AI 评图 / 参考图理解 / 项目与分镜 */
    .iwb-result-review { border: 0; background: transparent; padding: 0; margin: 0; text-align: left; font-size: 10px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-result-review.good { color: var(--iwb-ok); }
    .iwb-result-review.warn { color: var(--iwb-warn); }
    .iwb-result-review.bad { color: var(--iwb-bad); }
    .iwb-result-review:hover { text-decoration: underline; text-underline-offset: 2px; }
    .iwb-ref-ai { display: inline-flex; align-items: center; gap: 3px; margin-top: 3px; height: 20px; padding: 0 6px; border: 1px solid var(--iwb-line); border-radius: 6px; background: var(--iwb-surface); color: var(--iwb-accent); font-size: 9.5px; cursor: pointer; }
    .iwb-ref-ai:hover { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }
    .iwb-project-row { display: flex; align-items: center; gap: 6px; padding: 0 16px 9px; flex-shrink: 0; }
    .iwb-project-row-label { color: var(--iwb-faint); font-size: 10.5px; flex-shrink: 0; }
    .iwb-project-select { flex: 1; min-width: 0; height: 30px; font-size: 11.5px; padding: 0 8px; }
    .iwb-project-row .iwb-btn { height: 30px; flex-shrink: 0; }
    .iwb-modal.iwb-review-modal, .iwb-modal.iwb-refanalyze-modal { width: min(920px, 100%); }
    .iwb-modal.iwb-project-modal { width: min(1040px, 100%); }
    .iwb-review-body { display: grid; grid-template-columns: minmax(0, 280px) minmax(0, 1fr); gap: 16px; overflow: auto; }
    .iwb-review-media { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .iwb-review-media .iwb-img { width: 100%; max-height: 300px; object-fit: contain; border-radius: 12px; background: var(--iwb-surface-2); }
    .iwb-review-prompt { font-size: 12px; color: var(--iwb-muted); line-height: 1.55; max-height: 120px; overflow: auto; white-space: pre-wrap; }
    .iwb-review-result { min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 2px 2px 4px; overflow: auto; }
    .iwb-review-state { display: flex; flex-direction: column; align-items: flex-start; gap: 9px; padding: 18px 14px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: 12px; }
    .iwb-review-state:not(.bad) { flex-direction: row; align-items: center; }
    .iwb-review-overall { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
    .iwb-review-score { font-size: 34px; font-weight: 750; line-height: 1; }
    .iwb-review-overall.good .iwb-review-score { color: var(--iwb-ok); }
    .iwb-review-overall.warn .iwb-review-score { color: var(--iwb-warn); }
    .iwb-review-overall.bad .iwb-review-score { color: var(--iwb-bad); }
    .iwb-review-score-unit { color: var(--iwb-muted); font-size: 11px; }
    .iwb-review-scores { display: flex; flex-direction: column; gap: 6px; padding: 10px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); }
    .iwb-review-score-row { display: grid; grid-template-columns: 78px minmax(0, 1fr) 30px; align-items: center; gap: 7px; font-size: 10.5px; }
    .iwb-review-score-label { color: var(--iwb-faint); }
    .iwb-review-bar { height: 6px; border-radius: 999px; background: var(--iwb-line); overflow: hidden; }
    .iwb-review-bar-fill { display: block; height: 100%; border-radius: 999px; background: var(--iwb-accent); }
    .iwb-review-bar-fill.good { background: var(--iwb-ok); }
    .iwb-review-bar-fill.warn { background: var(--iwb-warn); }
    .iwb-review-bar-fill.bad { background: var(--iwb-bad); }
    .iwb-review-score-num { text-align: right; color: var(--iwb-muted); font-variant-numeric: tabular-nums; }
    .iwb-review-block { padding: 10px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); }
    .iwb-review-block-title { font-size: 10.5px; color: var(--iwb-faint); margin-bottom: 5px; }
    .iwb-review-block ul { margin: 0; padding-left: 16px; font-size: 11.5px; line-height: 1.65; color: var(--iwb-text); }
    .iwb-review-block li + li { margin-top: 2px; }
    .iwb-review-notes { color: var(--iwb-muted); font-size: 11px; line-height: 1.55; }
    .iwb-review-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; padding-top: 2px; }
    .iwb-refanalyze-body { display: grid; grid-template-columns: minmax(0, 220px) minmax(0, 1fr); gap: 16px; overflow: auto; }
    .iwb-refanalyze-media { display: flex; align-items: flex-start; }
    .iwb-refanalyze-media .iwb-img { width: 100%; max-height: 260px; object-fit: contain; border-radius: 12px; background: var(--iwb-surface-2); }
    .iwb-refanalyze-content { min-width: 0; display: flex; flex-direction: column; gap: 10px; overflow: auto; }
    .iwb-refanalyze-summary { font-size: 12px; line-height: 1.65; color: var(--iwb-text); }
    .iwb-refanalyze-tags { flex-wrap: wrap; gap: 4px; }
    .iwb-refanalyze-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 7px; }
    .iwb-refanalyze-item { display: flex; flex-direction: column; gap: 3px; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface-2); font-size: 10.5px; line-height: 1.5; color: var(--iwb-text); }
    .iwb-refanalyze-meta { display: flex; flex-wrap: wrap; gap: 5px; }
    .iwb-project-body { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 16px; overflow: auto; }
    .iwb-project-list { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .iwb-project-list-head { justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .iwb-project-item { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 8px 9px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--iwb-text); cursor: pointer; }
    .iwb-project-item:hover { background: var(--iwb-surface-2); }
    .iwb-project-item.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); }
    .iwb-project-item-name { font-size: 12px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .iwb-project-item-meta { font-size: 10px; color: var(--iwb-faint); }
    .iwb-project-editor { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .iwb-project-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 9px; }
    .iwb-project-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .iwb-project-field .iwb-input, .iwb-project-field .iwb-textarea { font-size: 12px; }
    .iwb-project-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
    .iwb-project-shots { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid var(--iwb-line); }
    .iwb-project-shots-head { justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .iwb-project-shot-list { display: flex; flex-direction: column; gap: 5px; max-height: 230px; overflow: auto; }
    .iwb-project-shot { display: flex; align-items: flex-start; gap: 8px; padding: 8px 9px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); }
    .iwb-project-shot-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .iwb-project-shot-title { font-size: 11.5px; font-weight: 550; }
    .iwb-project-shot-prompt { font-size: 10.5px; color: var(--iwb-muted); line-height: 1.5; max-height: 32px; overflow: hidden; }
    .iwb-project-shot-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
    .iwb-project-shot-add { display: flex; flex-direction: column; gap: 6px; padding: 9px; border: 1px dashed var(--iwb-line-2); border-radius: 10px; }
    .iwb-project-shot-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
    .iwb-project-shot-row .iwb-input { height: 30px; font-size: 11px; }
    .iwb-project-shot-add .iwb-textarea { font-size: 11.5px; }
    .iwb-project-shot-add > .iwb-btn { align-self: flex-start; }
    /* Modals, overlays, misc */
    .iwb-modal-overlay, .iwb-lightbox { background: rgba(0,0,0,.7); backdrop-filter: blur(14px); }
    .iwb-modal { border-radius: 20px; background: var(--iwb-surface); border: 1px solid var(--iwb-line-2); box-shadow: 0 32px 80px rgba(0,0,0,.55); }
    .iwb-modal-head { padding: 18px 22px 14px; }
    .iwb-modal-title { font-size: 16px; font-weight: 650; letter-spacing: -.01em; }
    .iwb-modal-sub { color: var(--iwb-faint); }
    .iwb-modal-body { padding: 16px 22px; }
    .iwb-modal-foot { padding: 14px 22px; background: var(--iwb-surface); }
    .iwb-provider-card { background: var(--iwb-accent-soft); border-color: transparent; border-radius: 12px; }
    .iwb-provider-icon { background: var(--iwb-accent-soft); color: var(--iwb-accent); }
    .iwb-storage-stats, .iwb-config-section { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 12px; }
    .iwb-toast, .iwb-global-toast { background: var(--iwb-text); color: var(--iwb-bg); border: 0; border-radius: 10px; box-shadow: 0 12px 34px rgba(0,0,0,.3); }
    .iwb-toast.error, .iwb-global-toast.error { background: var(--iwb-bad); color: #fff; }
    .iwb-toast.success, .iwb-global-toast.success { background: var(--iwb-text); color: var(--iwb-bg); }
    .iwb-spinner { border-color: var(--iwb-line-2); border-top-color: var(--iwb-accent); }
    .iwb-preview-img, .iwb-compare-img { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 12px; }
    .iwb-zoom-tools { background: var(--iwb-surface); border-color: var(--iwb-line); }
    .iwb-zoom-btn, .iwb-zoom-pct { color: var(--iwb-text); }
    .iwb-zoom-btn:hover:not(:disabled), .iwb-zoom-pct:hover { background: var(--iwb-surface-2); }
    .iwb-img-ph { background: var(--iwb-surface-2); color: var(--iwb-faint); }
    .iwb-toolcard { background: var(--iwb-surface); border-color: var(--iwb-line); border-radius: 14px; }
    .iwb-tool-media { background: var(--iwb-surface-2); }
    .iwb-result-error, .iwb-live-err, .iwb-tool-msg { color: var(--iwb-bad); }
    .iwb-error-banner, .iwb-result-banner.bad { color: var(--iwb-bad); background: transparent; border-color: var(--iwb-bad); }
    .iwb-result-banner.ok { color: var(--iwb-ok); background: transparent; border-color: var(--iwb-ok); }
    .iwb-locked-hint { color: var(--iwb-accent); background: var(--iwb-accent-soft); border-color: transparent; }
    .iwb-lightbox-inner .iwb-zoom-img { background: var(--iwb-surface-2); }
    .iwb-lightbox-close { background: var(--iwb-surface); border-color: var(--iwb-line); }
    .iwb-box-x { background: var(--iwb-surface); color: var(--iwb-text); border-color: var(--iwb-line-2); }
    .iwb-empty { color: var(--iwb-faint); }
    .iwb-empty-sub { color: var(--iwb-faint); opacity: .72; }
    .iwb-lib-detail-img .iwb-img { object-fit: contain; }
    .iwb-type-btn { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 10px; }
    .iwb-type-btn:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); }
    .iwb-type-btn.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }
    .iwb-source-card img { background: var(--iwb-surface-2); }
    .iwb-task-row, .iwb-version-row { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: 12px; }

    /* 浅色主题：DSH light 主题下 body 不带 data-ds-dark-theme */
    body:not([data-ds-dark-theme]) .iwb-root,
    body:not([data-ds-dark-theme]) .iwb-toolcard,
    body:not([data-ds-dark-theme]) .iwb-global-toast,
    body:not([data-ds-dark-theme]) .iwb-settings-page {
      --iwb-bg: #f2f2ef;
      --iwb-panel: #ffffff;
      --iwb-panel-2: #f5f5f2;
      --iwb-surface: #ffffff;
      --iwb-surface-2: #f5f5f2;
      --iwb-glass: rgba(255,255,255,.88);
      --iwb-line: rgba(9,9,11,.08);
      --iwb-line-2: rgba(9,9,11,.16);
      --iwb-text: #111113;
      --iwb-muted: #62626c;
      --iwb-faint: #9898a2;
      --iwb-accent: #5b4bff;
      --iwb-accent-soft: rgba(91,75,255,.10);
      --iwb-accent-2: #0f9f8f;
      --iwb-primary: #111113;
      --iwb-primary-hover: #000000;
      --iwb-cta-bg: #111113;
      --iwb-cta-fg: #ffffff;
      --iwb-ok: #16a34a;
      --iwb-bad: #e11d48;
      --iwb-warn: #d97706;
      --iwb-dot: rgba(9,9,11,.09);
      --iwb-card-overlay: linear-gradient(180deg, rgba(0,0,0,0) 28%, rgba(0,0,0,.78) 100%);
      --iwb-shadow: 0 18px 48px rgba(15,15,20,.14), 0 2px 8px rgba(15,15,20,.07);
    }
    body:not([data-ds-dark-theme]) .iwb-root { color-scheme: light; }
    body:not([data-ds-dark-theme]) .iwb-root ::-webkit-scrollbar-thumb { background: rgba(9,9,11,.2); border: 2px solid transparent; background-clip: padding-box; }
    body:not([data-ds-dark-theme]) .iwb-root ::-webkit-scrollbar-thumb:hover { background: rgba(9,9,11,.32); border: 2px solid transparent; background-clip: padding-box; }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-side-tab.active,
    body:not([data-ds-dark-theme]) .iwb-root .iwb-edit-kind-btn.active { box-shadow: 0 1px 2px rgba(15,15,20,.08), 0 0 0 1px var(--iwb-line); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-lib-card:hover { box-shadow: 0 12px 30px rgba(15,15,20,.16); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-modal-overlay,
    body:not([data-ds-dark-theme]) .iwb-root .iwb-lightbox { background: rgba(15,15,18,.38); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-modal { box-shadow: 0 32px 80px rgba(15,15,20,.24); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-slot { box-shadow: 0 8px 24px rgba(15,15,20,.06); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-slot:hover,
    body:not([data-ds-dark-theme]) .iwb-root .iwb-slot.active { box-shadow: 0 12px 30px rgba(15,15,20,.1); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-slot.active { box-shadow: 0 0 0 3px var(--iwb-accent-soft), 0 12px 30px rgba(15,15,20,.1); }
    body:not([data-ds-dark-theme]) .iwb-root .iwb-lib-check { border-color: rgba(255,255,255,.9); background-color: rgba(9,9,11,.3); }

    @media (max-width: 1100px) {
      .iwb-workspace > .iwb-right, .iwb-library-layout > .iwb-lib-detail { border-left: 0; border-top: 1px solid var(--iwb-line); }
    }
    @media (max-width: 760px) {
      .iwb-topbar { padding: 0 12px; }
      .iwb-brand .iwb-title { display: none; }
      .iwb-modebar { padding: 8px 12px 2px; }
      .iwb-mode-goal { display: none; }
      .iwb-workspace, .iwb-library-layout, .iwb-role-layout { padding: 10px 12px; overflow-y: auto; gap: 12px; }
      .iwb-results { margin: 0 12px 12px; }
      .iwb-results-bar { flex-wrap: wrap; gap: 8px; }
      .iwb-history-tools { flex: 1 1 100%; }
      .iwb-lib-toolbar { flex-wrap: wrap; }
      .iwb-workspace > .iwb-side, .iwb-library-layout > .iwb-side, .iwb-role-layout > .iwb-side { border-right: 0; border-bottom: 1px solid var(--iwb-line); }
      .iwb-workspace > .iwb-right, .iwb-library-layout > .iwb-lib-detail { border-left: 0; border-top: 1px solid var(--iwb-line); }
    }

    /* Right sidebar compact workbench */
    .iwb-rb-root { height: 100%; min-height: 0; overflow: hidden; background: var(--iwb-bg); }
    .iwb-rb-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--iwb-line); background: linear-gradient(180deg, rgba(255,255,255,.035), transparent); flex-shrink: 0; }
    .iwb-rb-title { display: flex; align-items: center; gap: 7px; min-width: 0; }
    .iwb-rb-title-text { font-size: 13px; font-weight: 600; white-space: nowrap; }
    .iwb-rb-session { font-size: 10px; color: var(--iwb-faint); border: 1px solid var(--iwb-line); border-radius: 999px; padding: 1px 6px; white-space: nowrap; }
    .iwb-rb-head-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .iwb-rb-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 10px; }
    .iwb-rb-card { border: 1px solid var(--iwb-line); border-radius: 12px; background: rgba(255,255,255,.022); padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .iwb-rb-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-rb-card-title { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; min-width: 0; }
    .iwb-rb-hint { font-size: 10.5px; color: var(--iwb-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .iwb-rb-hint.warn { color: var(--iwb-warn); }
    .iwb-rb-prompt { width: 100%; min-height: 76px; resize: vertical; line-height: 1.55; padding: 8px 9px; }
    .iwb-rb-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .iwb-rb-opt { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .iwb-rb-opt > span { font-size: 10px; color: var(--iwb-faint); }
    .iwb-rb-opt .iwb-input { width: 100%; min-width: 0; height: 28px; padding: 0 6px; }
    .iwb-rb-generate-row { display: flex; align-items: center; gap: 8px; justify-content: space-between; }
    .iwb-rb-check { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--iwb-muted); cursor: pointer; }
    .iwb-rb-check input { accent-color: var(--iwb-accent); }
    .iwb-rb-spacer { flex: 1; }
    .iwb-rb-gen { height: 30px; padding: 0 12px; font-size: 12px; }
    .iwb-rb-note { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }
    .iwb-rb-job { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }
    .iwb-rb-job-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-rb-job-meta { font-size: 10px; color: var(--iwb-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .iwb-rb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(108px, 1fr)); gap: 8px; }
    .iwb-rb-item { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
    .iwb-rb-thumb { display: block; width: 100%; padding: 0; border: 1px solid var(--iwb-line); border-radius: 10px; overflow: hidden; background: rgba(0,0,0,.16); aspect-ratio: 3 / 4; cursor: pointer; }
    .iwb-rb-thumb:hover { border-color: var(--iwb-line-2); }
    .iwb-rb-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .iwb-rb-item-actions { display: flex; justify-content: flex-end; gap: 4px; flex-wrap: wrap; }
    .iwb-rb-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px 8px; color: var(--iwb-muted); font-size: 11px; text-align: center; }
    .iwb-rb-error { display: flex; align-items: center; gap: 8px; justify-content: space-between; padding: 8px 10px; border: 1px solid rgba(224,103,93,.35); background: rgba(224,103,93,.1); border-radius: 10px; color: var(--iwb-bad); font-size: 11px; }
    .iwb-rb-img-ph { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; color: var(--iwb-faint); }
    .iwb-rb-prompt-tools { display: flex; align-items: center; gap: 6px; }
    .iwb-rb-tpl { flex: 1; min-width: 0; height: 28px; padding: 0 6px; }
    .iwb-rb-ai { height: 28px; padding: 0 8px; font-size: 11px; flex-shrink: 0; }
    .iwb-rb-refwarn { display: flex; align-items: flex-start; gap: 5px; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: 8px; background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: 10px; line-height: 1.5; }
    .iwb-rb-assist { border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); padding: 8px; display: flex; flex-direction: column; gap: 8px; }
    .iwb-rb-assist.error { border-color: rgba(224,103,93,.35); }
    .iwb-rb-assist-head { display: flex; align-items: center; gap: 6px; }
    .iwb-rb-assist-head .iwb-rb-hint { flex: 1; }
    .iwb-rb-assist-body { display: flex; flex-direction: column; gap: 6px; }
    .iwb-rb-assist-prompt { max-height: 150px; overflow-y: auto; padding: 8px; border: 1px solid var(--iwb-line); border-radius: 8px; background: var(--iwb-surface); color: var(--iwb-text); font-size: 11.5px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
    .iwb-rb-assist-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .iwb-rb-detail-backdrop { position: fixed; inset: 0; z-index: 200; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(0,0,0,.55); backdrop-filter: blur(6px); }
    .iwb-rb-detail { width: min(520px, 100%); max-height: 86vh; overflow-y: auto; padding: 14px; border: 1px solid var(--iwb-line-2); border-radius: 16px; background: var(--iwb-panel); color: var(--iwb-text); display: flex; flex-direction: column; gap: 10px; box-shadow: 0 24px 70px rgba(0,0,0,.4); }
    .iwb-rb-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .iwb-rb-detail-title { font-size: 13px; font-weight: 600; }
    .iwb-rb-detail-media { display: flex; align-items: center; justify-content: center; max-height: 52vh; overflow: hidden; border-radius: 12px; background: rgba(0,0,0,.22); border: 1px solid var(--iwb-line); }
    .iwb-rb-detail-img { max-width: 100%; max-height: 52vh; object-fit: contain; display: block; }
    .iwb-rb-detail-prompt { max-height: 132px; overflow-y: auto; padding: 8px 9px; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface-2); font-size: 11px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }
    .iwb-rb-detail-meta { color: var(--iwb-faint); font-size: 10px; }
    .iwb-rb-detail-actions { display: flex; flex-wrap: wrap; gap: 5px; }
    .iwb-rb-detail-actions .iwb-btn.tiny { height: 28px; padding: 0 8px; font-size: 11px; }
    body:not([data-ds-dark-theme]) .iwb-rb-card { background: rgba(9,9,11,.025); }
    body:not([data-ds-dark-theme]) .iwb-rb-thumb { background: rgba(9,9,11,.05); }
    body:not([data-ds-dark-theme]) .iwb-rb-head { background: rgba(9,9,11,.025); }

    /* Generation confirmation */
    .iwb-confirm-modal { width: min(780px, 100%); }
    .iwb-confirm-modal .iwb-modal-body { min-height: 0; overflow-y: auto; }
    .iwb-confirm-body { gap: 10px; }
    .iwb-confirm-chips { display: flex; flex-wrap: wrap; gap: 6px; flex-shrink: 0; }
    .iwb-confirm-chip { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 999px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: 10.5px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .iwb-confirm-prompts { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }
    .iwb-prompt-exec-list { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }
    .iwb-prompt-exec-block { display: flex; flex-direction: column; gap: 6px; padding: 10px 11px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); flex-shrink: 0; }
    .iwb-prompt-exec-title { display: flex; align-items: center; gap: 7px; font-size: 11.5px; font-weight: 600; color: var(--iwb-text); }
    .iwb-prompt-exec-label { font-size: 10.5px; color: var(--iwb-faint); font-weight: 500; }
    .iwb-prompt-exec-pre { margin: 0; max-height: 230px; overflow: auto; font-size: 11.5px; line-height: 1.6; color: var(--iwb-text); background: var(--iwb-surface); border: 1px solid var(--iwb-line); }
    .iwb-prompt-exec-details summary { cursor: pointer; font-size: 10.5px; color: var(--iwb-muted); user-select: none; }
    .iwb-prompt-exec-details .iwb-prompt-pre { margin-top: 6px; }
    .iwb-confirm-refs { display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); flex-shrink: 0; }
    .iwb-confirm-refs-label { flex-shrink: 0; font-size: 10.5px; color: var(--iwb-faint); font-weight: 500; padding-top: 1px; }
    .iwb-confirm-refs-list { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
    .iwb-confirm-ref-chip { padding: 2px 7px; border-radius: 999px; background: var(--iwb-surface); border: 1px solid var(--iwb-line); color: var(--iwb-muted); font-size: 10px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .iwb-confirm-note { font-size: 10.5px; color: var(--iwb-faint); line-height: 1.55; flex-shrink: 0; }
    .iwb-task-prompt { margin-top: 2px; }
    .iwb-task-prompt-summary { cursor: pointer; font-size: 10.5px; color: var(--iwb-muted); user-select: none; }
    .iwb-task-prompt-summary:hover { color: var(--iwb-text); }
    .iwb-task-prompt-body { margin-top: 7px; }
    .iwb-result-prompt-btn { display: block; width: 100%; border: 0; background: transparent; color: inherit; padding: 0; margin: 0; text-align: left; cursor: pointer; font: inherit; }
    .iwb-result-prompt-btn:hover { color: var(--iwb-accent); text-decoration: underline; text-underline-offset: 2px; }
    .iwb-consistency-grid { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); align-items: start; }
    .iwb-consistency-card { display: flex; flex-direction: column; }
    .iwb-consistency-card .iwb-img { height: 150px; }
    .iwb-consistency-card.fail { align-items: stretch; justify-content: flex-start; }
    .iwb-consistency-body { padding: 8px; display: flex; flex-direction: column; gap: 6px; }
    .iwb-consistency-body .iwb-consistency-score { gap: 5px; }
    .iwb-consistency-body .iwb-input.small { flex: 1 1 90px; min-width: 76px; }
    .iwb-consistency-prompt { font-size: 10.5px; line-height: 1.45; color: var(--iwb-muted); max-height: 44px; overflow: auto; }
    .iwb-consistency-tags { display: flex; flex-wrap: wrap; gap: 4px; }
    .iwb-consistency-tag { height: 22px; padding: 0 7px; border-radius: 999px; border: 1px solid var(--iwb-line); background: transparent; color: var(--iwb-muted); font-size: 10px; cursor: pointer; }
    .iwb-consistency-tag:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); }
    .iwb-consistency-tag.active { color: var(--iwb-accent); border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }
    .iwb-consistency-advice { font-size: 10.5px; color: var(--iwb-muted); background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: 8px; padding: 6px 8px; line-height: 1.5; }
    .iwb-consistency-ai .iwb-foot-hint { line-height: 1.4; }
    .iwb-consistency-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }

    @media (prefers-reduced-motion: reduce) {
      .iwb-root *, .iwb-root *::before, .iwb-root *::after,
      .iwb-toolcard *, .iwb-global-toast {
        animation-duration: .01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: .01ms !important;
        scroll-behavior: auto !important;
      }
      .iwb-root .iwb-spinner { animation: none; }
    }
    `

    function injectStyles() {
      const id = 'dsh-image-workbench-styles'
      let style = document.getElementById(id)
      if (!style) {
        style = document.createElement('style')
        style.id = id
        style.setAttribute('data-plugin', 'dsh-image-workbench')
        document.head.appendChild(style)
      }
      style.textContent = CSS
      return function () {
        const el = document.getElementById(id)
        if (el && el.parentNode) el.parentNode.removeChild(el)
      }
    }

    function SidebarIcon(props) {
      const size = (props && props.size) || 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      }, h('g', { dangerouslySetInnerHTML: { __html: ICONS.image + ICONS.sparkles } }))
    }

    return {
      name: 'image-workbench',
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply: function (ctx) {
        composerState.ctx = ctx
        ctx.effect(injectStyles, 'dsh-image-workbench: styles')
        registerWorkbenchResource(ctx)

        ctx.effect(function () {
          const timer = setInterval(function () {
            const pending = composerState.pending
            if (!pending || composerState.busy) return
            if (Date.now() - pending.at > 9000) {
              composerState.pending = null
              globalToast('没有找到对话输入框：请先打开或新建一个会话', 'error')
              return
            }
            composerState.busy = true
            performPendingFill(pending).then(function (result) {
              composerState.pending = null
              if (result && result.formal) globalToast('已通过 DSH 原生草案接口带入对话，检查后发送', 'success')
              else globalToast('已带入对话框，检查后发送', 'success')
            }).catch(function (e) {
              composerState.pending = null
              globalToast('填入失败：' + String((e && e.message) || e), 'error')
            }).finally(function () { composerState.busy = false })
          }, 180)
          return function () { clearInterval(timer) }
        }, 'dsh-image-workbench: composer fill')

        ctx.effect(function () {
          if (!ctx.sidebarRightTabs || typeof ctx.sidebarRightTabs.register !== 'function') return undefined
          return ctx.sidebarRightTabs.register({
            id: IMAGE_WORKBENCH_TAB_ID,
            kind: IMAGE_WORKBENCH_TAB_KIND,
            keepMounted: true,
            title: function () { return '图片工作台' },
            guide: [{
              id: 'image-workbench',
              order: 30,
              title: function () { return '图片工作台' },
              description: function () { return '边聊边看生成结果，快速创作图片' },
              icon: SidebarIcon,
            }],
          })
        }, 'image-workbench: rightbar tab type')

        ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: IMAGE_WORKBENCH_TAB_ID,
          }, RightbarWorkbench)
        })

        ctx.slots.inject('conversation.composer.dock', function () {
          return ctx.slots.register({
            name: 'conversation.composer.dock',
            id: 'image-workbench-session-bridge',
            order: 90,
          }, SessionWorkbenchBridge)
        })

        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: 'image-workbench',
            order: 24,
            label: function () { return '图片工作台' },
          }, SidebarIcon)
        })

        try {
          ctx.slots.inject('settings.section', function () {
            return ctx.slots.register({
              name: 'settings.section',
              id: 'image-workbench',
              order: 70,
              label: function () { return '图片工作台' },
            }, ImageWorkbenchSettings)
          })
        } catch (e) {
          try { console.warn('[dsh-image-workbench] 设置页注册失败：', e) } catch (x) { /* ignore */ }
        }

        ctx.slots.inject('main', function () {
          return ctx.slots.register({
            name: 'main',
            key: 'image-workbench',
          }, function () {
            return h(WorkbenchPanel, {
              openConversation: function () {
                try {
                  const layout = (typeof ctx.get === 'function' ? ctx.get('layout') : null) || ctx.layout
                  if (!layout || typeof layout.selectPanel !== 'function') throw new Error('layout 服务不可用')
                  layout.selectPanel(null)
                } catch (e) {
                  composerState.pending = null
                  globalToast('无法切换到对话面板：' + String((e && e.message) || e), 'error')
                }
              },
            })
          })
        })

        try {
          ctx.slots.inject('tool.call.toolview', function () {
            const disposers = []
            disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'image_generate' }, ImageGenRow))
            disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'role_manage' }, WorkbenchToolRow))
            disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'asset_manage' }, WorkbenchToolRow))
            disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'image_batch_generate' }, WorkbenchToolRow))
            ;['workbench_draft_update', 'image_review', 'reference_analyze', 'reference_save_asset', 'project_manage', 'storyboard_manage'].forEach(function (key) {
              disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: key }, WorkbenchToolRow))
            })
            return function () {
              disposers.forEach(function (fn) { try { if (typeof fn === 'function') fn() } catch (e) { /* ignore */ } })
            }
          })
        } catch (e) {
          try { console.warn('[dsh-image-workbench] 聊天出图卡片注册失败：', e) } catch (x) { /* ignore */ }
        }
      },
      __test: {
        WorkbenchPanel: WorkbenchPanel,
        RightbarWorkbench: RightbarWorkbench,
        SessionWorkbenchBridge: SessionWorkbenchBridge,
        ConfigModal: ConfigModal,
        ImageGenRow: ImageGenRow,
        WorkbenchToolRow: WorkbenchToolRow,
        ImageWorkbenchSettings: ImageWorkbenchSettings,
        SidebarIcon: SidebarIcon,
      },
    }
  },
})
