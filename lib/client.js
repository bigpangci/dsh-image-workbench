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
    const NS = 'dsh-image-workbench'
    const MAX_REFS = 10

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
      edit: { id: 'edit', label: '局部修改', icon: 'edit', goal: '保留原图其余部分，只修改指定区域的内容', slots: ['base', 'extra'], required: ['base'], promptLabel: '修改描述', prompt: '把原图里需要修改的部分改为：换成米白色针织毛衣，保持姿势和背景不变', button: '生成编辑图', showStyles: false },
      wardrobe: { id: 'wardrobe', label: '换装', icon: 'shirt', goal: '保持人物长相、姿势与构图，只替换服装', slots: ['base', 'outfit', 'scene', 'extra'], required: ['base', 'outfit'], promptLabel: '换装要求', prompt: '保持人物长相、姿势、镜头和背景不变，把衣服换成参考图中的服饰，注意服装材质与褶皱自然', button: '换装生成', showStyles: false },
      character: { id: 'character', label: '角色出演', icon: 'user', goal: '固定角色长相与设定，让角色进入新的场景与姿势', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['character'], promptLabel: '画面描述', prompt: '让角色出现在新的场景中，保持角色长相、发型和标志性特征一致，动作自然放松', button: '角色生成', showStyles: true },
      pose: { id: 'pose', label: '姿势复刻', icon: 'pose', goal: '复刻参考图中的动作、构图和镜头，人物与服装按你的设定', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['pose'], promptLabel: '画面描述', prompt: '保持人物长相和服装设定，按姿势参考图中的动作与镜头构图重新绘制，场景氛围保持一致', button: '姿势生成', showStyles: true },
      sheet: { id: 'sheet', label: '设定图', icon: 'layers', goal: '为人物、服饰、道具或场景生成标准三视图 / 设定图', slots: ['character', 'outfit', 'prop', 'scene', 'extra'], requiredAny: ['character', 'outfit', 'prop', 'scene'], promptLabel: '设定图要求', prompt: '生成标准三视图设定图：正面、侧面、背面，中性展示姿态，纯色背景，比例一致，不添加无关场景元素', button: '生成设定图', showStyles: true },
      style: { id: 'style', label: '风格重绘', icon: 'palette', goal: '保持原图主体与构图，只把画面转换成新的画风', slots: ['base', 'extra'], required: ['base'], promptLabel: '重绘要求', prompt: '保持原图主体、姿势、构图和场景布局不变，只转换画风、笔触与色彩质感，不要增删主要元素', button: '风格重绘', showStyles: true },
    }
    const MODE_ORDER = ['free', 'edit', 'wardrobe', 'character', 'pose', 'sheet', 'style']
    const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']
    const ASPECT_LABELS = { '1:1': '方形', '3:4': '竖幅', '4:3': '横幅', '2:3': '长竖幅', '3:2': '长横幅', '9:16': '手机竖屏', '16:9': '宽屏' }
    const RESOLUTIONS = ['1K', '1.5K', '2K']
    const STYLE_PRESETS = [
      { value: '', label: '不指定（跟随参考图）' },
      { value: 'photo', label: '写实人像摄影' },
      { value: 'anime', label: '日系二次元插画' },
      { value: '2.5d', label: '2.5D 游戏立绘' },
      { value: 'film', label: '电影感剧照' },
      { value: 'cyber', label: '赛博朋克霓虹' },
      { value: 'sheet', label: '角色设定图（白底）' },
    ]
    const CATS = ['characters', 'outfits', 'scenes', 'props']
    const CAT_LABELS = { characters: '人物', outfits: '服饰', scenes: '场景', props: '道具' }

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

    function apiGet(path) {
      return fetch(API + path, { cache: 'no-store', credentials: 'same-origin' }).then(readJson)
    }

    function apiPost(path, body) {
      return fetch(API + path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      }).then(readJson)
    }

    const blobCache = new Map()
    function loadBlobUrl(path) {
      if (!path) return Promise.resolve('')
      if (blobCache.has(path)) return blobCache.get(path)
      const p = fetch(path, { credentials: 'same-origin', cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('图片加载失败 HTTP ' + res.status)
          return res.blob()
        })
        .then(function (blob) { return URL.createObjectURL(blob) })
        .catch(function (e) { blobCache.delete(path); throw e })
      blobCache.set(path, p)
      return p
    }

    function useBlobUrl(path) {
      const [url, setUrl] = useState('')
      useEffect(function () {
        let alive = true
        setUrl('')
        if (!path) return function () { alive = false }
        loadBlobUrl(path).then(function (u) { if (alive) setUrl(u) }).catch(function () {})
        return function () { alive = false }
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

    function libraryPath(entry) {
      const file = entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || ''
      return API + '/file?lib=' + encodeURIComponent(entry.category) + '&id=' + encodeURIComponent(entry.id) + '&f=' + encodeURIComponent(file)
    }

    function historyImagePath(id, index) {
      return API + '/file?h=' + encodeURIComponent(id) + '&i=' + (index || 0)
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
      return {
        type: ref.type,
        role: ref.role || 'extra',
        label: ref.label || ref.name || '',
        description: ref.description || '',
        category: ref.category || '',
        id: ref.id || '',
        file: ref.file || '',
        tmpId: ref.tmpId || '',
        historyId: ref.historyId || '',
        index: ref.index || 0,
        name: ref.name || '',
      }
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
      play: '<path d="M7 4l13 8-13 8V4z"/>',
      stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
      chevron: '<path d="M6 9l6 6 6-6"/>',
    }

    function Icon(props) {
      const name = props && props.name ? props.name : 'image'
      const size = props && props.size ? props.size : 16
      const inner = ICONS[name] || ICONS.image
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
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

    function configToDraft(cfg) {
      const c = cfg || {}
      const p = (c.providers && c.providers['ark-seedream']) || {}
      const d = c.defaults || {}
      return {
        baseUrl: p.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3',
        model: p.model || 'doubao-seedream-5-5-261028',
        apiKey: '',
        hasKey: !!p.hasKey,
        keyHint: p.keyHint || '',
        timeoutSec: p.timeoutSec || 180,
        retry: p.retry === undefined ? 1 : p.retry,
        concurrency: p.concurrency || 2,
        resolution: d.resolution || '1K',
        aspect: d.aspect || '3:4',
        outputFormat: d.outputFormat || 'png',
        background: d.background || 'opaque',
        watermark: d.watermark !== false,
        promptMaxChars: d.promptMaxChars || 300,
        compactPrompt: d.compactPrompt !== false,
        safetyIdentifier: d.safetyIdentifier || '',
        clearKey: false,
        probe: false,
      }
    }

    function draftPatch(d) {
      return {
        providers: {
          'ark-seedream': {
            baseUrl: d.baseUrl,
            model: d.model,
            apiKey: d.apiKey,
            timeoutSec: Number(d.timeoutSec),
            retry: Number(d.retry),
            concurrency: Number(d.concurrency),
          },
        },
        defaults: {
          resolution: d.resolution,
          aspect: d.aspect,
          outputFormat: d.outputFormat,
          background: d.background,
          watermark: !!d.watermark,
          promptMaxChars: Number(d.promptMaxChars),
          compactPrompt: !!d.compactPrompt,
          safetyIdentifier: d.safetyIdentifier || '',
        },
        clearKey: !!d.clearKey,
      }
    }

    function Field(props) {
      return h('label', { className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, props.label),
        props.children,
        props.hint ? h('span', { key: 'h', className: 'iwb-field-hint' }, props.hint) : null,
      ])
    }

    function ConfigModal(props) {
      const open = props.open
      const onClose = props.onClose
      const onSaved = props.onSaved
      const toast = props.toast
      const [draft, setDraft] = useState(null)
      const [saving, setSaving] = useState(false)
      const [testing, setTesting] = useState(false)
      const [result, setResult] = useState(null)
      const [loadError, setLoadError] = useState('')

      useEffect(function () {
        if (!open) return
        let alive = true
        setResult(null)
        setLoadError('')
        setDraft(null)
        apiGet('/config').then(function (r) {
          if (alive) setDraft(configToDraft(r && r.config))
        }).catch(function (e) {
          if (alive) setLoadError(String(e.message || e))
        })
        return function () { alive = false }
      }, [open])

      if (!open) return null

      function update(key, value) {
        setDraft(function (prev) { return prev ? Object.assign({}, prev, { [key]: value }) : prev })
      }

      async function save() {
        if (!draft || saving) return
        setSaving(true)
        setResult(null)
        try {
          const r = await apiPost('/config', draftPatch(draft))
          const fresh = configToDraft(r.config)
          setDraft(function (prev) { return Object.assign({}, fresh, { probe: prev ? prev.probe : false }) })
          onSaved(r.config)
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
          const r = await apiPost('/config/test', { patch: draftPatch(draft), probe: !!probe })
          setResult(r)
        } catch (e) {
          setResult({ ok: false, message: String(e.message || e) })
        } finally { setTesting(false) }
      }

      const body = !draft
        ? h('div', { className: 'iwb-modal-loading' }, loadError || '读取配置中…')
        : h('div', { className: 'iwb-modal-body' }, [
          h('div', { key: 'provider', className: 'iwb-provider-card' }, [
            h('div', { key: 'ic', className: 'iwb-provider-icon' }, h(Icon, { name: 'sparkles', size: 18 })),
            h('div', { key: 'tx' }, [
              h('div', { key: 't', className: 'iwb-provider-title' }, '火山引擎方舟 · Seedream 5.5'),
              h('div', { key: 'd', className: 'iwb-provider-desc' }, '支持文生图、单图/多参考图编辑、原生透明背景；最多 10 张参考图，单次生成 1 张。'),
            ]),
          ]),
          h('div', { key: 'grid', className: 'iwb-config-grid' }, [
            h(Field, { key: 'key', label: 'API Key', hint: draft.hasKey ? `已保存 ${draft.keyHint}，留空保持不变；输入新 Key 会覆盖` : '在火山引擎方舟控制台创建 API Key' },
              h('input', {
                type: 'password', autoComplete: 'off', className: 'iwb-input',
                value: draft.apiKey, disabled: !!draft.clearKey,
                placeholder: draft.hasKey ? '留空保持已保存的 Key' : '输入 ARK API Key',
                onChange: function (e) { update('apiKey', e.target.value) },
              })),
            h('label', { key: 'clear', className: 'iwb-check-row' }, [
              h('input', { key: 'i', type: 'checkbox', checked: !!draft.clearKey, onChange: function (e) { update('clearKey', e.target.checked) } }),
              h('span', { key: 't' }, '清除已保存的 API Key'),
            ]),
            h(Field, { key: 'base', label: 'Base URL', hint: '默认北京区域；也可填自定义 / 代理网关地址' },
              h('input', { type: 'text', className: 'iwb-input', value: draft.baseUrl, onChange: function (e) { update('baseUrl', e.target.value) } })),
            h(Field, { key: 'model', label: 'Model ID', hint: '可填官方 Model ID 或 ep- 开头的推理接入点' },
              h('input', { type: 'text', className: 'iwb-input', value: draft.model, onChange: function (e) { update('model', e.target.value) } })),
            h(Field, { key: 'timeout', label: '超时（秒）' },
              h('input', { type: 'number', min: 30, max: 1800, className: 'iwb-input', value: draft.timeoutSec, onChange: function (e) { update('timeoutSec', e.target.value) } })),
            h(Field, { key: 'retry', label: '失败重试次数', hint: '仅对 429 / 5xx 等可重试错误生效；网络超时可能已扣费' },
              h('input', { type: 'number', min: 0, max: 5, className: 'iwb-input', value: draft.retry, onChange: function (e) { update('retry', e.target.value) } })),
            h(Field, { key: 'conc', label: '并发请求数', hint: '多张生成时同时请求的数量' },
              h('input', { type: 'number', min: 1, max: 8, className: 'iwb-input', value: draft.concurrency, onChange: function (e) { update('concurrency', e.target.value) } })),
            h(Field, { key: 'res', label: '默认分辨率' },
              h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { update('resolution', e.target.value) } },
                RESOLUTIONS.map(function (r) { return h('option', { key: r, value: r }, r) }))),
            h(Field, { key: 'asp', label: '默认画幅' },
              h('select', { className: 'iwb-input', value: draft.aspect, onChange: function (e) { update('aspect', e.target.value) } },
                ASPECTS.map(function (a) { return h('option', { key: a, value: a }, a + ' · ' + ASPECT_LABELS[a]) }))),
            h(Field, { key: 'fmt', label: '输出格式' },
              h('select', { className: 'iwb-input', value: draft.outputFormat, onChange: function (e) { update('outputFormat', e.target.value) } },
                [['png', 'PNG'], ['jpeg', 'JPEG']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
            h(Field, { key: 'bg', label: '背景类型', hint: '透明背景必须使用 PNG；Seedream 5.5 原生支持 RGBA' },
              h('select', { className: 'iwb-input', value: draft.background, onChange: function (e) { update('background', e.target.value) } },
                [['opaque', '不透明背景'], ['transparent', '透明背景'], ['auto', '自动判断']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
            h(Field, { key: 'watermark', label: '水印' },
              h('select', { className: 'iwb-input', value: draft.watermark ? '1' : '0', onChange: function (e) { update('watermark', e.target.value === '1') } },
                [['1', '添加水印'], ['0', '不添加水印']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
            h(Field, { key: 'maxc', label: '实际提示词上限（字）', hint: '完整提示词超出时自动压缩为精简版发送' },
              h('input', { type: 'number', min: 100, max: 2000, className: 'iwb-input', value: draft.promptMaxChars, onChange: function (e) { update('promptMaxChars', e.target.value) } })),
            h(Field, { key: 'comp', label: '提示词压缩' },
              h('select', { className: 'iwb-input', value: draft.compactPrompt ? '1' : '0', onChange: function (e) { update('compactPrompt', e.target.value === '1') } },
                [['1', '开启（推荐）'], ['0', '关闭，完整发送']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
            h(Field, { key: 'safety', label: 'safety_identifier（可选）', hint: '按方舟文档用于安全标识，通常留空' },
              h('input', { type: 'text', className: 'iwb-input', value: draft.safetyIdentifier, onChange: function (e) { update('safetyIdentifier', e.target.value) } })),
          ]),
          h('div', { key: 'probe', className: 'iwb-probe-row' }, [
            h('label', { key: 'l', className: 'iwb-check-row' }, [
              h('input', { key: 'i', type: 'checkbox', checked: !!draft.probe, onChange: function (e) { update('probe', e.target.checked) } }),
              h('span', { key: 't' }, '真实生成测试图（会调用 Seedream，会计费）'),
            ]),
          ]),
          result ? h('div', { key: 'res', className: cx('iwb-result-banner', result.ok ? 'ok' : 'bad') }, result.message || (result.ok ? '通过' : '未通过')) : null,
        ])

      return h('div', { className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() } },
        h('div', { className: 'iwb-modal', role: 'dialog', 'aria-modal': true },
          h('div', { className: 'iwb-modal-head' }, [
            h('div', { key: 't' }, [h('div', { key: 'a', className: 'iwb-modal-title' }, '模型与接口配置'), h('div', { key: 'b', className: 'iwb-modal-sub' }, '配置仅保存在本机；API Key 不会返回给页面')]),
            h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
          ]),
          body,
          h('div', { className: 'iwb-modal-foot' }, [
            h('div', { key: 'left', className: 'iwb-foot-note' }, 'Seedream 5.5 最多 10 张参考图；透明背景必须 PNG'),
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
      const fileInputRef = useRef(null)

      const entries = useMemo(function () {
        const src = (library && library.entries) || {}
        const q = String(search || '').trim().toLowerCase()
        const out = []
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
      }, [library, category, search])

      function onFiles(ev) {
        const files = ev.target.files ? Array.from(ev.target.files) : []
        ev.target.value = ''
        if (files.length) onUploadFiles(files)
      }

      return h('aside', { className: 'iwb-side' }, [
        h('div', { key: 'head', className: 'iwb-side-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-side-title' }, '素材库'),
            h('div', { key: 'b', className: 'iwb-side-sub' }, '点击素材加入「' + slotLabel(targetSlot) + '」槽位'),
          ]),
          h('button', {
            key: 'u', type: 'button', className: 'iwb-btn small primary',
            disabled: uploading,
            onClick: function () { if (fileInputRef.current) fileInputRef.current.click() },
          }, [h(Icon, { key: 'i', name: 'upload', size: 13 }), uploading ? '上传中…' : '上传']),
          h('input', { key: 'f', ref: fileInputRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onFiles }),
        ]),
        h('div', { key: 'search', className: 'iwb-search-row' }, [
          h('input', {
            key: 's', type: 'text', className: 'iwb-input small', placeholder: '搜索名称、描述、标签',
            value: search, onChange: function (e) { setSearch(e.target.value) },
          }),
        ]),
        h('div', { key: 'tabs', className: 'iwb-chip-row' },
          [['all', '全部']].concat(CATS.map(function (c) { return [c, CAT_LABELS[c]] })).map(function (x) {
            return h('button', {
              key: x[0], type: 'button',
              className: cx('iwb-chip', category === x[0] && 'active'),
              onClick: function () { setCategory(x[0]) },
            }, x[1])
          }),
        ),
        h('div', { key: 'list', className: 'iwb-shelf-list' },
          loading
            ? h('div', { className: 'iwb-empty' }, '读取本地素材库…')
            : entries.length === 0
              ? h('div', { className: 'iwb-empty' }, [
                h('div', { key: 'a' }, category === 'all' && !search ? '本地素材库为空' : '没有匹配的素材'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, '可以直接上传参考图；或把素材放到 ~/.dsh/image-studio/library/'),
              ])
              : entries.map(function (e) {
                return h('button', {
                  key: e.category + ':' + e.id,
                  type: 'button', className: 'iwb-asset-card',
                  title: e.description || e.name,
                  onClick: function () { onPick(e) },
                }, [
                  h('div', { key: 'thumb', className: 'iwb-asset-thumb' }, h(Img, { path: libraryPath(e), alt: e.name })),
                  h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                    h('div', { key: 'n', className: 'iwb-asset-name' }, e.name),
                    h('div', { key: 't', className: 'iwb-asset-tag' }, CAT_LABELS[e.category] + (e.tags && e.tags.length ? ' · ' + e.tags.slice(0, 2).join(' / ') : '')),
                  ]),
                ])
              }),
        ),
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
      const required = modeDef.required || []
      const requiredAny = modeDef.requiredAny || []

      return h('div', { className: 'iwb-slots-wrap' }, [
        h('div', { key: 'head', className: 'iwb-section-head' }, [
          h('div', { key: 'l' }, [
            h('span', { key: 'a', className: 'iwb-section-title' }, '参考槽位'),
            h('span', { key: 'b', className: 'iwb-section-sub' }, '共 ' + refCount + ' / ' + MAX_REFS + ' 张'),
          ]),
          h('div', { key: 'r', className: 'iwb-target-hint' }, '当前添加位置：', h('b', null, slotLabel(targetSlot))),
        ]),
        h('div', { key: 'grid', className: 'iwb-slot-grid' },
          (modeDef.slots || []).map(function (slot) {
            const list = slots[slot] || []
            const isReq = required.indexOf(slot) >= 0 || requiredAny.indexOf(slot) >= 0
            const def = SLOT_DEFS[slot] || { label: slot, hint: '' }
            return h('div', {
              key: slot,
              className: cx('iwb-slot', targetSlot === slot && 'active'),
              onClick: function () { setTargetSlot(slot) },
            }, [
              h('div', { key: 'hd', className: 'iwb-slot-head' }, [
                h('span', { key: 'l', className: 'iwb-slot-label' }, def.label),
                h('span', { key: 'r', className: cx('iwb-slot-badge', isReq ? 'req' : '') }, isReq ? '必填' : '可选'),
                h('span', { key: 'c', className: 'iwb-slot-count' }, String(list.length)),
              ]),
              h('div', { key: 'hint', className: 'iwb-slot-hint' }, def.hint),
              list.length > 0
                ? h('div', { key: 'refs', className: 'iwb-ref-list' }, list.map(function (r) {
                  return h('div', { key: r.uid, className: 'iwb-ref-card' }, [
                    h('div', { key: 'im', className: 'iwb-ref-thumb' }, h(Img, { path: r.path, alt: r.name || r.label || '' })),
                    h('div', { key: 'tx', className: 'iwb-ref-text' }, [
                      h('div', { key: 'n', className: 'iwb-ref-name' }, r.name || r.label || '参考图'),
                      h('div', { key: 's', className: 'iwb-ref-sub' }, r.type === 'library' ? (CAT_LABELS[r.category] || '本地素材') : r.type === 'history' ? '生成结果' : '上传图片'),
                    ]),
                    h('button', {
                      key: 'x', type: 'button', className: 'iwb-ref-remove', title: '移除',
                      onClick: function (ev) { ev.stopPropagation(); onRemove(slot, r.uid) },
                    }, h(Icon, { name: 'x', size: 12 })),
                  ])
                }))
                : h('div', { key: 'empty', className: 'iwb-slot-empty' }, [
                  h('span', { key: 't' }, slot === 'base' ? '尚未放入原图' : '点击左侧素材添加，或'),
                  h('label', { key: 'u', className: 'iwb-link', onClick: function (ev) { ev.stopPropagation() } }, [
                    '上传图片',
                    h('input', {
                      key: 'i', type: 'file', accept: 'image/*', multiple: false, style: { display: 'none' },
                      onChange: function (ev) {
                        const files = ev.target.files ? Array.from(ev.target.files) : []
                        ev.target.value = ''
                        if (files.length) onUploadFiles(files, slot)
                      },
                    }),
                  ]),
                ]),
            ])
          }),
        ),
      ])
    }

    // ---- 提示词与生成 ---------------------------------------------------------

    function PromptPanel(props) {
      const modeDef = props.modeDef
      const prompt = props.prompt
      const setPrompt = props.setPrompt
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
      const maxRefs = props.maxRefs
      const config = props.config

      const validation = composition && composition.validation
      const errors = (validation && validation.errors) || []
      const ok = !!(validation && validation.ok)
      const providerCap = props.providerCapabilities || {}

      return h('aside', { className: 'iwb-right' }, [
        h('div', { key: 'head', className: 'iwb-section-head' }, [
          h('span', { key: 't', className: 'iwb-section-title' }, '提示词与生成'),
          h('span', { key: 's', className: 'iwb-section-sub' }, 'Seedream 5.5'),
        ]),
        h('div', { key: 'form', className: 'iwb-prompt-form' }, [
          h('label', { key: 'pl', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, modeDef.promptLabel || '画面描述'),
            h('textarea', {
              key: 'ta', className: 'iwb-textarea', rows: 7,
              value: prompt,
              placeholder: '描述你想要的画面，越具体越好…',
              onChange: function (e) { setPrompt(e.target.value) },
            }),
          ]),
          modeDef.showStyles ? h('label', { key: 'style', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
            h('select', { key: 's', className: 'iwb-input', value: style, onChange: function (e) { setStyle(e.target.value) } },
              STYLE_PRESETS.map(function (s) { return h('option', { key: s.value, value: s.value }, s.label) })),
          ]) : null,
          h('div', { key: 'aspect', className: 'iwb-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
            h('div', { key: 'g', className: 'iwb-aspect-grid' }, ASPECTS.map(function (a) {
              const box = aspectBox(a)
              return h('button', {
                key: a, type: 'button',
                className: cx('iwb-aspect-btn', aspect === a && 'active'),
                title: a + ' · ' + ASPECT_LABELS[a],
                onClick: function () { setAspect(a) },
              }, [
                h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
                  h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
                h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
              ])
            })),
          ]),
          h('div', { key: 'opts', className: 'iwb-gen-options' }, [
            h('div', { key: 'res', className: 'iwb-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '分辨率'),
              h('div', { key: 'b', className: 'iwb-seg' }, RESOLUTIONS.map(function (r) {
                return h('button', { key: r, type: 'button', className: cx('iwb-seg-btn', resolution === r && 'active'), onClick: function () { setResolution(r) } }, r)
              })),
            ]),
            h('div', { key: 'cnt', className: 'iwb-field' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '张数'),
              h('div', { key: 'b', className: 'iwb-seg' }, [1, 2, 3, 4].map(function (n) {
                return h('button', { key: n, type: 'button', className: cx('iwb-seg-btn', count === n && 'active'), onClick: function () { setCount(n) } }, String(n))
              })),
            ]),
          ]),
          (providerCap.supportsTransparent !== false) ? h('button', {
            key: 'trans', type: 'button',
            className: cx('iwb-toggle', transparent && 'active'),
            onClick: function () { setTransparent(function (v) { return !v }) },
          }, [
            h('span', { key: 'c', className: 'iwb-toggle-dot' }),
            '透明背景（PNG，原生 RGBA）',
          ]) : null,
          count > 1 ? h('div', { key: 'note', className: 'iwb-note' }, 'Seedream 5.5 单次 1 张，将分 ' + count + ' 次独立请求') : null,
          composition && composition.fullPrompt ? h('details', { key: 'preview', className: 'iwb-preview-box' }, [
            h('summary', { key: 's' }, [
              '完整提示词预览',
              h('span', { key: 'len', className: 'iwb-preview-len' }, (composition.promptChars || 0) + ' / ' + (composition.maxChars || 300) + ' 字' + (composition.compacted ? ' · 已压缩' : '')),
            ]),
            h('pre', { key: 'p', className: 'iwb-prompt-pre' }, composition.fullPrompt),
            composition.compacted ? h('div', { key: 'api', className: 'iwb-preview-sub' }, '实际发送（精简）：') : null,
            composition.compacted ? h('pre', { key: 'api2', className: 'iwb-prompt-pre' }, composition.apiPrompt) : null,
          ]) : (composeLoading ? h('div', { key: 'cl', className: 'iwb-note' }, '组装提示词中…') : null),
        ]),
        h('div', { key: 'footer', className: 'iwb-prompt-footer' }, [
          errors.length > 0 && !busy ? h('div', { key: 'err', className: 'iwb-validation' }, errors.map(function (e, i) { return h('div', { key: i }, '· ' + e) })) : null,
          composeError ? h('div', { key: 'cerr', className: 'iwb-validation' }, composeError) : null,
          h('div', { key: 'actions', className: 'iwb-gen-actions' }, [
            h('button', {
              key: 'go', type: 'button', className: 'iwb-btn primary big', disabled: busy || !ok,
              onClick: onGenerate,
            }, busy ? '生成中…' : (modeDef.button || '开始生成')),
            busy && job && job.id ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: onCancel }, '取消') : null,
          ]),
          busy && job ? h('div', { key: 'job', className: 'iwb-job-line' }, [
            h('span', { key: 'sp', className: 'iwb-spinner' }),
            h('span', { key: 'st' }, job.stage || '生成中…'),
          ]) : null,
          job && (job.status === 'failed' || job.status === 'cancelled') && job.error ? h('div', { key: 'jerr', className: 'iwb-validation' }, job.error) : null,
          h('div', { key: 'hint', className: 'iwb-foot-hint' }, '图片生成可能需要几十秒；结果会保存到本地 outputs 目录。'),
        ]),
      ])
    }

    // ---- 结果与历史 -----------------------------------------------------------

    function HistoryCard(props) {
      const r = props.record
      const onReuse = props.onReuse
      const onOpenImage = props.onOpenImage
      const path = r.files && r.files[0] ? historyImagePath(r.id, 0) : ''
      const ok = r.status === 'done' && path
      return h('div', { className: 'iwb-result-card' }, [
        h('div', { key: 'media', className: 'iwb-result-media' },
          ok
            ? h(Img, { path: path, alt: r.prompt || '生成结果', onClick: function () { onOpenImage(path, r.prompt || '') } })
            : h('div', { className: 'iwb-result-fail' }, h(Icon, { name: ok ? 'image' : 'x', size: 20 }), h('span', null, r.status === 'failed' ? '生成失败' : r.status === 'cancelled' ? '已取消' : '无图片'))),
        h('div', { key: 'body', className: 'iwb-result-body' }, [
          h('div', { key: 'prompt', className: 'iwb-result-prompt', title: r.prompt || '' }, r.prompt || '（无提示词）'),
          r.status !== 'done' && r.error ? h('div', { key: 'err', className: 'iwb-result-error' }, r.error) : null,
          h('div', { key: 'meta', className: 'iwb-result-meta' }, [
            formatTime(r.updatedAt || r.createdAt),
            r.model ? ' · ' + r.model : '',
            r.resolution ? ' · ' + r.resolution : '',
            r.aspect ? ' · ' + r.aspect : '',
          ].join('')),
          r.status === 'done' ? h('div', { key: 'actions', className: 'iwb-result-actions' }, [
            h('button', { key: 'reuse', type: 'button', className: 'iwb-btn tiny', onClick: function () { onReuse(r) } }, '用于修改'),
            h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', onClick: function () { onOpenImage(path, r.prompt || '') } }, '查看大图'),
          ]) : null,
        ]),
      ])
    }

    function ResultsPanel(props) {
      const history = props.history
      const job = props.job
      const onReuse = props.onReuse
      const onOpenImage = props.onOpenImage
      const refresh = props.onRefresh
      const loading = props.loading
      const activeItems = (job && job.status === 'running' && job.items) ? job.items : []
      const list = useMemo(function () {
        return (history || []).filter(function (r) { return r && r.id && ['done', 'failed', 'cancelled'].indexOf(r.status) >= 0 })
      }, [history])

      return h('section', { className: 'iwb-results' }, [
        h('div', { key: 'head', className: 'iwb-results-head' }, [
          h('div', { key: 'l', className: 'iwb-row' }, [
            h('span', { key: 't', className: 'iwb-section-title' }, '生成结果'),
            h('span', { key: 'c', className: 'iwb-section-sub' }, list.length ? '最近 ' + list.length + ' 条' : ''),
          ]),
          h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny', onClick: refresh, disabled: loading }, [
            h(Icon, { key: 'i', name: 'refresh', size: 12 }), '刷新',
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
              ? h('div', { className: 'iwb-empty' }, '还没有生成记录，填写描述后生成第一张图吧。')
              : list.map(function (r) { return h(HistoryCard, { key: r.id, record: r, onReuse: onReuse, onOpenImage: onOpenImage }) }),
        ),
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

    function WorkbenchPanel() {
      const [state, setState] = useState(null)
      const [library, setLibrary] = useState(null)
      const [history, setHistory] = useState([])
      const [loading, setLoading] = useState(true)
      const [libLoading, setLibLoading] = useState(false)
      const [historyLoading, setHistoryLoading] = useState(false)
      const [error, setError] = useState('')

      const [mode, setMode] = useState('free')
      const [prompt, setPrompt] = useState(FALLBACK_MODES.free.prompt)
      const [drafts, setDrafts] = useState({})
      const [style, setStyle] = useState('')
      const [aspect, setAspect] = useState('3:4')
      const [resolution, setResolution] = useState('1K')
      const [count, setCount] = useState(1)
      const [transparent, setTransparent] = useState(false)
      const [slots, setSlots] = useState(emptySlots)
      const [targetSlot, setTargetSlot] = useState('character')

      const [shelfCat, setShelfCat] = useState('all')
      const [shelfSearch, setShelfSearch] = useState('')
      const [uploading, setUploading] = useState(false)
      const [showConfig, setShowConfig] = useState(false)
      const [toast, setToast] = useState(null)
      const [lightbox, setLightbox] = useState(null)
      const [composition, setComposition] = useState(null)
      const [composeLoading, setComposeLoading] = useState(false)
      const [composeError, setComposeError] = useState('')
      const [job, setJob] = useState(null)
      const initRef = useRef(false)
      const toastTimer = useRef(null)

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
      const modeDef = useMemo(function () { return findModeDef(modes, mode) }, [modes, mode])
      const activeRefs = useMemo(function () { return activeRefsOf(slots, modeDef) }, [slots, modeDef])
      const refCount = activeRefs.length
      const maxRefs = (state && state.providers && state.providers[0] && state.providers[0].capabilities && state.providers[0].capabilities.maxRefs) || MAX_REFS
      const config = state && state.config
      const providerId = (state && state.providerId) || 'ark-seedream'
      const providerCfg = (config && config.providers && config.providers[providerId]) || {}
      const defaults = (config && config.defaults) || {}
      const providerInfo = (state && state.providers && state.providers.find(function (p) { return p.id === providerId })) || {}
      const hasKey = !!providerCfg.hasKey

      const refreshHistory = useCallback(function () {
        setHistoryLoading(true)
        return apiGet('/history?limit=30').then(function (r) {
          setHistory((r && r.items) || [])
        }).catch(function (e) { showToast('读取历史失败：' + String(e.message || e), 'error') })
          .finally(function () { setHistoryLoading(false) })
      }, [showToast])

      const refreshLibrary = useCallback(function () {
        setLibLoading(true)
        return apiGet('/library').then(function (r) { setLibrary(r) })
          .catch(function (e) { showToast('读取素材库失败：' + String(e.message || e), 'error') })
          .finally(function () { setLibLoading(false) })
      }, [showToast])

      const loadAll = useCallback(function () {
        setLoading(true)
        setError('')
        return Promise.all([apiGet('/state'), apiGet('/library'), apiGet('/history?limit=30')])
          .then(function (arr) {
            const st = arr[0]
            setState(st)
            setLibrary(arr[1])
            setHistory((arr[2] && arr[2].items) || [])
            if (!initRef.current) {
              initRef.current = true
              const d = (st.config && st.config.defaults) || {}
              if (d.aspect) setAspect(d.aspect)
              if (d.resolution) setResolution(d.resolution)
            }
          })
          .catch(function (e) { setError(String(e.message || e)) })
          .finally(function () { setLoading(false) })
      }, [])

      useEffect(function () { loadAll() }, [loadAll])

      // 当前模式槽位不存在时，自动选中第一个槽位
      useEffect(function () {
        const list = (modeDef && modeDef.slots) || []
        if (list.indexOf(targetSlot) < 0) setTargetSlot(list[0] || 'extra')
      }, [modeDef, targetSlot])

      // 组装预览（防抖）
      const composePayload = useMemo(function () {
        return JSON.stringify({
          mode: mode,
          prompt: prompt,
          style: style,
          aspect: aspect,
          refs: activeRefs.map(refPayload),
        })
      }, [mode, prompt, style, aspect, activeRefs])

      useEffect(function () {
        let alive = true
        setComposeError('')
        const timer = setTimeout(function () {
          setComposeLoading(true)
          apiPost('/compose', JSON.parse(composePayload)).then(function (r) {
            if (alive) setComposition(r)
          }).catch(function (e) {
            if (alive) { setComposition(null); setComposeError(String(e.message || e)) }
          }).finally(function () { if (alive) setComposeLoading(false) })
        }, 240)
        return function () { alive = false; clearTimeout(timer) }
      }, [composePayload])

      function switchMode(nextId) {
        if (nextId === mode) return
        setDrafts(function (prev) { return Object.assign({}, prev, { [mode]: prompt }) })
        const def = findModeDef(modes, nextId)
        setMode(nextId)
        setPrompt(drafts[nextId] !== undefined ? drafts[nextId] : (def.prompt || ''))
        setStyle('')
        const list = def.slots || []
        setTargetSlot(list[0] || 'extra')
      }

      function addRef(slot, ref) {
        const def = modeDef
        const list = def.slots || []
        const safeSlot = list.indexOf(slot) >= 0 ? slot : (list[0] || 'extra')
        setSlots(function (prev) {
          if (safeSlot === 'base') {
            return Object.assign({}, prev, { base: [Object.assign({}, ref, { role: 'base' })] })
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
          return Object.assign({}, prev, { [safeSlot]: current.concat([Object.assign({}, ref, { role: safeSlot })]) })
        })
      }

      function removeRef(slot, uid) {
        setSlots(function (prev) {
          const current = prev[slot] || []
          return Object.assign({}, prev, { [slot]: current.filter(function (x) { return x.uid !== uid }) })
        })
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
              const dataUrl = await fileToDataUrl(file)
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
        setJob({ id: '', status: 'submitting', stage: '提交任务…', items: [] })
        try {
          const r = await apiPost('/workbench/generate', {
            mode: mode,
            prompt: prompt,
            style: style,
            aspect: aspect,
            resolution: resolution,
            count: count,
            background: transparent ? 'transparent' : (defaults.background || 'opaque'),
            watermark: defaults.watermark !== false,
            refs: activeRefs.map(refPayload),
          })
          if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
          setJob({ id: r.jobId, status: 'running', stage: '准备中…', items: [], count: count })
        } catch (e) {
          setJob(null)
          showToast(String(e.message || e), 'error')
        }
      }

      async function cancel() {
        if (!job || !job.id) return
        try {
          await apiPost('/job/cancel', { id: job.id })
          showToast('已请求取消', 'info')
        } catch (e) { showToast(String(e.message || e), 'error') }
      }

      // 轮询任务
      useEffect(function () {
        if (!job || !job.id || job.status !== 'running') return
        let alive = true
        let timer = null
        async function tick() {
          try {
            const j = await apiGet('/job?id=' + encodeURIComponent(job.id))
            if (!alive) return
            setJob(j)
            if (j.status !== 'running') {
              refreshHistory()
              if (j.status === 'done') {
                showToast(j.error ? ('生成完成，部分失败：' + j.error) : '生成完成', j.error ? 'info' : 'success')
              } else if (j.status === 'cancelled') showToast('任务已取消', 'info')
              else showToast(j.error || '生成失败', 'error')
            }
          } catch (e) {
            if (alive) showToast('查询任务失败：' + String(e.message || e), 'error')
          }
        }
        function schedule() {
          timer = setTimeout(function () {
            tick().then(function () { if (alive) schedule() })
          }, 700)
        }
        schedule()
        return function () { alive = false; clearTimeout(timer) }
      }, [job && job.id, job && job.status, refreshHistory, showToast])

      function reuseRecord(record) {
        if (!record || !record.files || !record.files[0]) return
        if (mode !== 'edit') {
          setDrafts(function (prev) { return Object.assign({}, prev, { [mode]: prompt }) })
          const def = findModeDef(modes, 'edit')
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

      function onSavedConfig(cfg) {
        setState(function (prev) { return prev ? Object.assign({}, prev, { config: cfg }) : prev })
      }

      const busy = !!(job && (job.status === 'running' || job.status === 'submitting'))
      const modeLabel = modeDef.label || '图片创作'

      return h('div', { className: 'iwb-root' }, [
        h('header', { key: 'top', className: 'iwb-topbar' }, [
          h('div', { key: 'brand', className: 'iwb-brand' }, [
            h('div', { key: 'logo', className: 'iwb-logo' }, h(Icon, { name: 'sparkles', size: 20 })),
            h('div', { key: 'tx' }, [
              h('div', { key: 't', className: 'iwb-title' }, '图片创作工作台'),
              h('div', { key: 's', className: 'iwb-subtitle' }, '创作模式 · 参考槽位 · 本地素材 · Seedream 5.5'),
            ]),
          ]),
          h('div', { key: 'right', className: 'iwb-top-actions' }, [
            h('button', {
              key: 'status', type: 'button',
              className: cx('iwb-status-pill', !hasKey && 'warn'),
              title: hasKey ? '模型配置' : '还没有填写 API Key，点击配置',
              onClick: function () { setShowConfig(true) },
            }, [
              h('span', { key: 'dot', className: cx('iwb-status-dot', hasKey ? 'ok' : 'bad') }),
              h('span', { key: 't' }, providerInfo.label || 'Seedream 5.5'),
              h('span', { key: 'm', className: 'iwb-status-model' }, providerCfg.model || '未配置'),
              h('span', { key: 'k', className: hasKey ? 'iwb-key-ok' : 'iwb-key-bad' }, hasKey ? ('Key ' + (providerCfg.keyHint || '已保存')) : '未填 Key'),
            ]),
            h('button', { key: 'cfg', type: 'button', className: 'iwb-btn', onClick: function () { setShowConfig(true) } }, [
              h(Icon, { key: 'i', name: 'gear', size: 14 }), '模型与接口',
            ]),
            h('button', { key: 'refresh', type: 'button', className: 'iwb-icon-btn', title: '刷新数据', onClick: function () { loadAll(); refreshLibrary(); refreshHistory() } },
              h(Icon, { name: 'refresh', size: 16 })),
          ]),
        ]),
        h('div', { key: 'modes', className: 'iwb-modebar' }, [
          h('div', { key: 'tabs', className: 'iwb-mode-tabs' }, modes.map(function (m) {
            return h('button', {
              key: m.id || m, type: 'button',
              className: cx('iwb-mode-tab', mode === (m.id || m) && 'active'),
              onClick: function () { switchMode(m.id || m) },
            }, [h(Icon, { key: 'i', name: m.icon || 'sparkles', size: 14 }), h('span', { key: 't' }, m.label || m.id || m)])
          })),
          h('div', { key: 'goal', className: 'iwb-mode-goal' }, modeDef.goal || ''),
        ]),
        error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
          h('span', { key: 't' }, '加载失败：' + error),
          h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
        ]) : null,
        loading && !state ? h('div', { key: 'loading', className: 'iwb-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '载入工作台…']) : null,
        h('div', { key: 'workspace', className: 'iwb-workspace' }, [
          h(Shelf, {
            key: 'shelf',
            library: library,
            loading: libLoading || (loading && !library),
            category: shelfCat,
            setCategory: setShelfCat,
            search: shelfSearch,
            setSearch: setShelfSearch,
            targetSlot: targetSlot,
            onPick: pickEntry,
            onUploadFiles: function (files) { uploadFiles(files) },
            uploading: uploading,
          }),
          h('main', { key: 'canvas', className: 'iwb-canvas' }, [
            h('div', { key: 'canvas-inner', className: 'iwb-canvas-inner' }, [
              h(SlotGrid, {
                key: 'slots',
                modeDef: modeDef,
                slots: slots,
                targetSlot: targetSlot,
                setTargetSlot: setTargetSlot,
                onRemove: removeRef,
                onUploadFiles: uploadFiles,
                refCount: refCount,
              }),
              h('div', { key: 'tips', className: 'iwb-tips' }, [
                h('div', { key: 't', className: 'iwb-tips-title' }, modeLabel + ' · 使用提示'),
                h('div', { key: 'g', className: 'iwb-tips-grid' }, [
                  ['槽位', '先点中间参考槽位，再点左侧素材；再次点击同一素材可移除。'],
                  ['原图', '局部修改 / 风格重绘 / 换装需要“原图”，可以从本地素材或上传添加。'],
                  ['Seedream', '最多 10 张参考图；单次只出 1 张，选多张会拆成多次请求。'],
                  ['提示词', '完整提示词过长时会自动压缩为精简版发送，可在右侧预览。'],
                ].map(function (x) {
                  return h('div', { key: x[0], className: 'iwb-tip' }, [h('b', { key: 'b' }, x[0]), h('span', { key: 's' }, x[1])])
                })),
              ]),
            ]),
          ]),
          h(PromptPanel, {
            key: 'prompt',
            modeDef: modeDef,
            prompt: prompt,
            setPrompt: setPrompt,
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
            onGenerate: generate,
            onCancel: cancel,
            maxRefs: maxRefs,
            config: config,
            providerCapabilities: providerInfo.capabilities || {},
          }),
        ]),
        h(ResultsPanel, {
          key: 'results',
          history: history,
          job: job,
          onReuse: reuseRecord,
          onOpenImage: function (path, caption) { setLightbox({ path: path, caption: caption }) },
          onRefresh: refreshHistory,
          loading: historyLoading,
        }),
        h(ConfigModal, {
          key: 'config',
          open: showConfig,
          onClose: function () { setShowConfig(false) },
          onSaved: onSavedConfig,
          toast: showToast,
        }),
        toast ? h('div', { key: 'toast', className: cx('iwb-toast', toast.kind) }, toast.message) : null,
        lightbox ? h('div', { key: 'lb', className: 'iwb-lightbox', onMouseDown: function (e) { if (e.target === e.currentTarget) setLightbox(null) } }, [
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn iwb-lightbox-close', onClick: function () { setLightbox(null) } }, h(Icon, { name: 'x', size: 20 })),
          h('div', { key: 'in', className: 'iwb-lightbox-inner' }, [
            h(LightboxImage, { key: 'im', path: lightbox.path, caption: lightbox.caption || '' }),
            lightbox.caption ? h('div', { key: 'cap', className: 'iwb-lightbox-cap' }, lightbox.caption) : null,
          ]),
        ]) : null,
      ])
    }

    function LightboxImage(props) {
      const url = useBlobUrl(props.path || '')
      if (!url) return h('div', { className: 'iwb-lightbox-loading' }, '图片加载中…')
      return h('img', { src: url, alt: props.caption || '' })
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

    function ImageGenRow(props) {
      const phase = props && props.phase
      const block = props && props.block
      const args = props && props.args
      const meta = (block && block.meta) || {}
      const prompt = readToolArg(args, 'prompt') || meta.prompt || ''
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
    .iwb-root {
      --iwb-bg: #0d0f14;
      --iwb-panel: #141821;
      --iwb-panel-2: #1a1f2b;
      --iwb-line: rgba(255,255,255,.085);
      --iwb-line-2: rgba(255,255,255,.15);
      --iwb-text: #edf0f7;
      --iwb-muted: #9aa3b5;
      --iwb-faint: #6c7487;
      --iwb-accent: #8b7cf6;
      --iwb-accent-2: #62d6c4;
      --iwb-ok: #52d3a2;
      --iwb-bad: #ff6c7c;
      --iwb-warn: #f2b35f;
      height: 100%; width: 100%; min-height: 520px; box-sizing: border-box;
      display: flex; flex-direction: column; overflow: hidden;
      background: var(--iwb-bg); color: var(--iwb-text);
      font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
      font-size: 13px; color-scheme: dark;
    }
    .iwb-root *, .iwb-root *::before, .iwb-root *::after { box-sizing: border-box; }
    .iwb-root button, .iwb-root input, .iwb-root textarea, .iwb-root select { font: inherit; }
    .iwb-root ::-webkit-scrollbar { width: 8px; height: 8px; }
    .iwb-root ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.13); border-radius: 8px; }
    .iwb-root ::-webkit-scrollbar-track { background: transparent; }

    .iwb-topbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 18px; background: linear-gradient(180deg, #151923, #11151d); border-bottom: 1px solid var(--iwb-line); flex-shrink: 0; }
    .iwb-brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
    .iwb-logo { width: 36px; height: 36px; border-radius: 11px; display: flex; align-items: center; justify-content: center; color: #fff; background: linear-gradient(135deg, #7b6cf6, #4a8cf7); box-shadow: 0 6px 18px rgba(99,108,246,.28); flex-shrink: 0; }
    .iwb-title { font-size: 15px; font-weight: 700; letter-spacing: .2px; }
    .iwb-subtitle { font-size: 11px; color: var(--iwb-muted); margin-top: 2px; }
    .iwb-top-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .iwb-status-pill { display: inline-flex; align-items: center; gap: 7px; padding: 6px 10px; border-radius: 999px; background: rgba(255,255,255,.045); border: 1px solid var(--iwb-line); color: var(--iwb-muted); cursor: pointer; max-width: 380px; white-space: nowrap; }
    .iwb-status-pill:hover { border-color: var(--iwb-line-2); color: var(--iwb-text); }
    .iwb-status-pill.warn { border-color: rgba(242,179,95,.35); }
    .iwb-status-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--iwb-ok); flex-shrink: 0; }
    .iwb-status-dot.bad { background: var(--iwb-warn); }
    .iwb-status-model { color: var(--iwb-faint); font-family: ui-monospace, Consolas, monospace; font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; }
    .iwb-key-ok { color: var(--iwb-ok); font-size: 11px; }
    .iwb-key-bad { color: var(--iwb-warn); font-size: 11px; }

    .iwb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--iwb-line-2); background: rgba(255,255,255,.045); color: var(--iwb-text); cursor: pointer; white-space: nowrap; transition: .15s; }
    .iwb-btn:hover:not(:disabled) { background: rgba(255,255,255,.09); }
    .iwb-btn:disabled { opacity: .45; cursor: not-allowed; }
    .iwb-btn.primary { background: linear-gradient(135deg, #7b6cf6, #5d83f4); border-color: transparent; color: #fff; font-weight: 600; box-shadow: 0 4px 14px rgba(99,108,246,.22); }
    .iwb-btn.primary:hover:not(:disabled) { filter: brightness(1.08); }
    .iwb-btn.small { height: 28px; padding: 0 9px; font-size: 12px; }
    .iwb-btn.tiny { height: 25px; padding: 0 8px; font-size: 11px; border-radius: 6px; }
    .iwb-btn.big { flex: 1; height: 38px; font-size: 14px; }
    .iwb-icon-btn { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; border: 1px solid var(--iwb-line); background: transparent; color: var(--iwb-muted); cursor: pointer; }
    .iwb-icon-btn:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.05); }
    .iwb-row { display: flex; align-items: center; gap: 8px; }
    .iwb-link { color: #b9afff; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }

    .iwb-modebar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 18px; border-bottom: 1px solid var(--iwb-line); background: #10141c; flex-shrink: 0; flex-wrap: wrap; }
    .iwb-mode-tabs { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .iwb-mode-tab { display: inline-flex; align-items: center; gap: 6px; padding: 7px 11px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 12px; }
    .iwb-mode-tab:hover { color: var(--iwb-text); background: rgba(255,255,255,.04); }
    .iwb-mode-tab.active { color: #fff; background: rgba(139,124,246,.18); border-color: rgba(139,124,246,.4); }
    .iwb-mode-goal { color: var(--iwb-faint); font-size: 11px; max-width: 520px; text-align: right; }

    .iwb-workspace { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px 8px; flex: 1; min-height: 0; overflow: hidden; }
    .iwb-side, .iwb-canvas, .iwb-right { min-height: 0; background: var(--iwb-panel); border: 1px solid var(--iwb-line); border-radius: 13px; overflow: hidden; display: flex; flex-direction: column; }
    .iwb-side-head { padding: 12px 12px 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
    .iwb-side-title, .iwb-section-title { font-size: 13px; font-weight: 700; }
    .iwb-side-sub, .iwb-section-sub { color: var(--iwb-muted); font-size: 11px; margin-top: 2px; }
    .iwb-search-row { padding: 0 12px 8px; flex-shrink: 0; }
    .iwb-chip-row { display: flex; gap: 5px; padding: 0 12px 8px; flex-wrap: wrap; flex-shrink: 0; }
    .iwb-chip { padding: 4px 9px; border-radius: 999px; border: 1px solid var(--iwb-line); background: transparent; color: var(--iwb-muted); font-size: 11px; cursor: pointer; }
    .iwb-chip:hover { color: var(--iwb-text); }
    .iwb-chip.active { color: #dcd7ff; background: rgba(139,124,246,.2); border-color: rgba(139,124,246,.45); }
    .iwb-shelf-list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 10px 10px; display: flex; flex-direction: column; gap: 6px; }
    .iwb-asset-card { display: flex; align-items: center; gap: 9px; width: 100%; padding: 6px; border-radius: 10px; border: 1px solid transparent; background: rgba(255,255,255,.028); color: inherit; text-align: left; cursor: pointer; }
    .iwb-asset-card:hover { background: rgba(255,255,255,.065); border-color: var(--iwb-line); }
    .iwb-asset-thumb { width: 46px; height: 46px; border-radius: 7px; overflow: hidden; background: #0a0c11; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
    .iwb-asset-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; }
    .iwb-asset-meta { min-width: 0; flex: 1; }
    .iwb-asset-name { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-asset-tag { font-size: 10px; color: var(--iwb-faint); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .iwb-canvas-inner { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; }
    .iwb-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 12px 8px; flex-shrink: 0; }
    .iwb-canvas-inner > .iwb-section-head { padding: 0 0 10px; }
    .iwb-canvas-inner .iwb-section-sub { display: inline-block; margin-left: 7px; }
    .iwb-target-hint { color: var(--iwb-muted); font-size: 11px; }
    .iwb-target-hint b { color: #cfc8ff; }
    .iwb-slot-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 9px; }
    .iwb-slot { padding: 10px; border-radius: 11px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); cursor: pointer; transition: .15s; min-height: 120px; display: flex; flex-direction: column; gap: 6px; }
    .iwb-slot:hover { border-color: var(--iwb-line-2); }
    .iwb-slot.active { border-color: rgba(139,124,246,.75); background: rgba(139,124,246,.085); box-shadow: 0 0 0 1px rgba(139,124,246,.2) inset; }
    .iwb-slot-head { display: flex; align-items: center; gap: 6px; }
    .iwb-slot-label { font-weight: 700; font-size: 12px; }
    .iwb-slot-badge { font-size: 9px; padding: 1px 5px; border-radius: 999px; color: var(--iwb-muted); background: rgba(255,255,255,.05); }
    .iwb-slot-badge.req { color: #ffd1a1; background: rgba(242,179,95,.13); }
    .iwb-slot-count { margin-left: auto; color: var(--iwb-faint); font-size: 10px; }
    .iwb-slot-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.4; }
    .iwb-slot-empty { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; text-align: center; color: var(--iwb-faint); font-size: 11px; border: 1px dashed rgba(255,255,255,.12); border-radius: 8px; padding: 10px 6px; }
    .iwb-ref-list { display: flex; flex-direction: column; gap: 5px; }
    .iwb-ref-card { display: flex; align-items: center; gap: 7px; padding: 4px; border-radius: 8px; background: rgba(0,0,0,.24); }
    .iwb-ref-thumb { width: 34px; height: 34px; border-radius: 5px; overflow: hidden; background: #0a0c11; flex-shrink: 0; }
    .iwb-ref-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; }
    .iwb-ref-text { min-width: 0; flex: 1; }
    .iwb-ref-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-ref-sub { font-size: 9px; color: var(--iwb-faint); margin-top: 1px; }
    .iwb-ref-remove { width: 20px; height: 20px; border: 0; border-radius: 5px; background: transparent; color: var(--iwb-muted); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .iwb-ref-remove:hover { color: var(--iwb-bad); background: rgba(255,108,124,.12); }

    .iwb-tips { margin-top: 14px; padding: 11px 12px; border-radius: 11px; background: rgba(255,255,255,.025); border: 1px solid var(--iwb-line); }
    .iwb-tips-title { font-size: 11px; font-weight: 700; color: var(--iwb-muted); margin-bottom: 7px; }
    .iwb-tips-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 7px 14px; }
    .iwb-tip { font-size: 11px; line-height: 1.5; color: var(--iwb-faint); }
    .iwb-tip b { color: var(--iwb-muted); margin-right: 4px; }

    .iwb-right .iwb-section-head { padding: 12px 14px 4px; }
    .iwb-prompt-form { padding: 6px 14px 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 11px; flex: 1; min-height: 0; }
    .iwb-prompt-footer { flex-shrink: 0; padding: 10px 14px 11px; border-top: 1px solid var(--iwb-line); background: #12161f; display: flex; flex-direction: column; gap: 8px; }
    .iwb-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
    .iwb-field-label { font-size: 11px; color: var(--iwb-muted); font-weight: 600; }
    .iwb-field-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.4; }
    .iwb-input, .iwb-textarea { width: 100%; padding: 8px 9px; border-radius: 8px; border: 1px solid var(--iwb-line-2); background: rgba(0,0,0,.24); color: var(--iwb-text); outline: none; }
    .iwb-input:focus, .iwb-textarea:focus { border-color: rgba(139,124,246,.75); box-shadow: 0 0 0 2px rgba(139,124,246,.14); }
    .iwb-input.small { padding: 6px 8px; font-size: 12px; }
    .iwb-textarea { resize: vertical; min-height: 110px; line-height: 1.55; }
    .iwb-aspect-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .iwb-aspect-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 7px 2px; border-radius: 8px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); color: var(--iwb-muted); cursor: pointer; }
    .iwb-aspect-btn:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); }
    .iwb-aspect-btn.active { color: #e2ddff; border-color: rgba(139,124,246,.75); background: rgba(139,124,246,.16); }
    .iwb-aspect-shape-wrap { height: 24px; display: flex; align-items: center; justify-content: center; }
    .iwb-aspect-shape { display: block; border-radius: 2px; border: 1.5px solid currentColor; }
    .iwb-aspect-label { font-size: 10px; }
    .iwb-gen-options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .iwb-seg { display: flex; border: 1px solid var(--iwb-line-2); border-radius: 8px; overflow: hidden; background: rgba(0,0,0,.2); }
    .iwb-seg-btn { flex: 1; height: 28px; border: 0; border-right: 1px solid var(--iwb-line); background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 11px; }
    .iwb-seg-btn:last-child { border-right: 0; }
    .iwb-seg-btn:hover { color: var(--iwb-text); }
    .iwb-seg-btn.active { background: rgba(139,124,246,.24); color: #fff; }
    .iwb-toggle { display: flex; align-items: center; gap: 7px; padding: 7px 9px; border-radius: 8px; border: 1px solid var(--iwb-line); background: transparent; color: var(--iwb-muted); cursor: pointer; text-align: left; font-size: 11px; }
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
    .iwb-gen-actions { display: flex; align-items: center; gap: 8px; }
    .iwb-job-line { display: flex; align-items: center; gap: 7px; color: var(--iwb-muted); font-size: 11px; }
    .iwb-foot-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }

    .iwb-results { flex-shrink: 0; margin: 0 16px 12px; background: var(--iwb-panel); border: 1px solid var(--iwb-line); border-radius: 13px; overflow: hidden; }
    .iwb-results-head { display: flex; align-items: center; justify-content: space-between; padding: 9px 12px 6px; }
    .iwb-history-row { display: flex; gap: 9px; overflow-x: auto; padding: 4px 12px 11px; min-height: 82px; }
    .iwb-live-row { display: flex; gap: 9px; overflow-x: auto; padding: 0 12px 8px; }
    .iwb-live-card { width: 130px; flex-shrink: 0; border-radius: 9px; overflow: hidden; background: rgba(0,0,0,.22); border: 1px solid var(--iwb-line); }
    .iwb-live-card .iwb-img { width: 100%; height: 94px; object-fit: cover; display: block; }
    .iwb-live-ph { height: 94px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; color: var(--iwb-faint); font-size: 11px; }
    .iwb-live-err { padding: 5px 7px; font-size: 10px; color: #ffb3bc; }
    .iwb-result-card { width: 180px; flex-shrink: 0; border-radius: 10px; overflow: hidden; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); display: flex; flex-direction: column; }
    .iwb-result-media { height: 108px; background: #090b10; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .iwb-result-media .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; }
    .iwb-result-fail { color: var(--iwb-faint); display: flex; flex-direction: column; align-items: center; gap: 5px; font-size: 11px; }
    .iwb-result-body { padding: 7px 8px 8px; display: flex; flex-direction: column; gap: 4px; }
    .iwb-result-prompt { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-result-error { font-size: 10px; color: #ffb3bc; line-height: 1.4; max-height: 28px; overflow: hidden; }
    .iwb-result-meta { font-size: 9.5px; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .iwb-result-actions { display: flex; gap: 5px; margin-top: 2px; }
    .iwb-empty { padding: 16px 8px; text-align: center; color: var(--iwb-faint); font-size: 11px; line-height: 1.6; }
    .iwb-empty-sub { font-size: 10px; color: #545c6d; margin-top: 3px; }

    .iwb-img-ph { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; color: #4e5669; background: #0a0c11; }

    .iwb-modal-overlay, .iwb-lightbox { position: fixed; inset: 0; z-index: 2000; background: rgba(4,6,10,.72); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 22px; }
    .iwb-modal { width: min(760px, 100%); max-height: min(86vh, 820px); background: #151a24; border: 1px solid var(--iwb-line-2); border-radius: 16px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 80px rgba(0,0,0,.55); }
    .iwb-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 15px 18px 10px; border-bottom: 1px solid var(--iwb-line); flex-shrink: 0; }
    .iwb-modal-title { font-size: 15px; font-weight: 700; }
    .iwb-modal-sub { font-size: 11px; color: var(--iwb-muted); margin-top: 3px; }
    .iwb-modal-body { padding: 13px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
    .iwb-modal-loading { padding: 30px 18px; color: var(--iwb-muted); text-align: center; }
    .iwb-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 18px; border-top: 1px solid var(--iwb-line); background: #11151d; flex-shrink: 0; }
    .iwb-foot-note { font-size: 10px; color: var(--iwb-faint); }
    .iwb-provider-card { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 11px; border: 1px solid rgba(139,124,246,.25); background: rgba(139,124,246,.08); }
    .iwb-provider-icon { width: 34px; height: 34px; border-radius: 9px; background: rgba(139,124,246,.2); color: #cfc8ff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .iwb-provider-title { font-size: 12px; font-weight: 700; }
    .iwb-provider-desc { font-size: 10.5px; color: var(--iwb-muted); margin-top: 2px; line-height: 1.45; }
    .iwb-config-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px 13px; }
    .iwb-check-row { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--iwb-muted); cursor: pointer; grid-column: 1 / -1; }
    .iwb-check-row input { accent-color: #8b7cf6; }
    .iwb-probe-row { border-top: 1px solid var(--iwb-line); padding-top: 9px; }
    .iwb-result-banner { padding: 8px 10px; border-radius: 8px; font-size: 11px; line-height: 1.5; }
    .iwb-result-banner.ok { background: rgba(82,211,162,.1); border: 1px solid rgba(82,211,162,.25); color: #b7f3df; }
    .iwb-result-banner.bad { background: rgba(255,108,124,.1); border: 1px solid rgba(255,108,124,.25); color: #ffc0c7; }

    .iwb-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2500; max-width: min(520px, 88vw); padding: 9px 14px; border-radius: 10px; background: #232a39; border: 1px solid var(--iwb-line-2); color: #eef1f7; font-size: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.45); }
    .iwb-toast.success { border-color: rgba(82,211,162,.4); }
    .iwb-toast.error { border-color: rgba(255,108,124,.5); color: #ffc6cc; }
    .iwb-error-banner { margin: 8px 16px 0; padding: 8px 10px; border-radius: 9px; background: rgba(255,108,124,.1); border: 1px solid rgba(255,108,124,.25); color: #ffc0c7; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; }
    .iwb-loading { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 20px; color: var(--iwb-muted); font-size: 12px; }
    .iwb-spinner { width: 13px; height: 13px; border-radius: 50%; border: 2px solid rgba(255,255,255,.2); border-top-color: #b9afff; animation: iwb-spin .8s linear infinite; display: inline-block; flex-shrink: 0; }
    @keyframes iwb-spin { to { transform: rotate(360deg); } }
    .iwb-lightbox { z-index: 3000; }
    .iwb-lightbox-inner { max-width: 90vw; max-height: 84vh; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .iwb-lightbox-inner img { max-width: 100%; max-height: 76vh; border-radius: 10px; box-shadow: 0 20px 70px rgba(0,0,0,.55); background: #0a0c11; }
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

    @media (max-width: 1100px) {
      .iwb-workspace { grid-template-columns: minmax(190px, 230px) minmax(0, 1fr); }
      .iwb-right { grid-column: 1 / -1; max-height: 360px; }
      .iwb-mode-goal { display: none; }
    }
    @media (max-width: 760px) {
      .iwb-workspace { grid-template-columns: 1fr; overflow-y: auto; }
      .iwb-side { max-height: 260px; }
      .iwb-canvas { min-height: 360px; }
      .iwb-right { grid-column: auto; }
      .iwb-top-actions .iwb-status-model { display: none; }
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
      inject: ['slots'],
      apply: function (ctx) {
        ctx.effect(injectStyles, 'dsh-image-workbench: styles')

        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: 'image-workbench',
            order: 24,
            label: function () { return '图片工作台' },
          }, SidebarIcon)
        })

        ctx.slots.inject('main', function () {
          return ctx.slots.register({
            name: 'main',
            key: 'image-workbench',
          }, function () { return h(WorkbenchPanel) })
        })

        try {
          ctx.slots.inject('tool.call.toolview', function () {
            return ctx.slots.register({
              name: 'tool.call.toolview',
              key: 'image_generate',
            }, ImageGenRow)
          })
        } catch (e) {
          try { console.warn('[dsh-image-workbench] 聊天出图卡片注册失败：', e) } catch (x) { /* ignore */ }
        }
      },
      __test: { WorkbenchPanel: WorkbenchPanel, ConfigModal: ConfigModal, ImageGenRow: ImageGenRow, SidebarIcon: SidebarIcon },
    }
  },
})
