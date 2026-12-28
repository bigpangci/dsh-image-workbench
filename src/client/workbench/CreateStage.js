// 创作工作区参考舞台：当前目标槽位的参考图与最近生成结果大图预览。
import { apiPost, cx } from '../shared/api.js'
import { SLOT_DEFS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img } from '../shared/ui.js'
import { AnnotationModal } from './AnnotationModal.js'

function refSubLabel(ref) {
  if (!ref) return ''
  if (ref.type === 'role') return '角色参考'
  if (ref.type === 'history') return '生成结果'
  if (ref.online) {
    const desc = String(ref.description || '')
    if (desc.indexOf('发型参考') === 0) return '在线发型'
    if (desc.indexOf('服装参考') === 0) return '在线服装'
    if (desc.indexOf('姿势参考') === 0) return '在线姿势'
    return '在线参考'
  }
  if (ref.type === 'library') return '本地素材'
  return '上传'
}

// 用图片的实际显示尺寸约束平移。换图后通过 key 重置缩放，不修改生成画幅。
function CanvasImage({ path, caption, onOpen }) {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const drag = useRef(null)
  function resize(value) {
    setPan({ x: 0, y: 0 })
    setZoom(Math.min(4, Math.max(1, value)))
  }
  function move(e) {
    const start = drag.current
    if (!start || start.id !== e.pointerId) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (!start.moved && Math.hypot(dx, dy) < 4) return
    start.moved = true
    const img = e.currentTarget.querySelector('img')
    if (!img) return
    const limit = (value, bound) => Math.sign(value) * Math.min(Math.abs(value), Math.max(0, bound / 2))
    setPan({
      x: limit(start.pan.x + dx, img.offsetWidth * zoom - e.currentTarget.clientWidth),
      y: limit(start.pan.y + dy, img.offsetHeight * zoom - e.currentTarget.clientHeight),
    })
  }
  function tool(name, label, onClick, disabled) {
    return h('button', { key: name, type: 'button', title: label, 'aria-label': label, onClick, disabled },
      h(Icon, { name, size: 15 }))
  }
  return h('div', { className: cx('iwb-canvas-image', zoom > 1 && 'zoomed') }, [
    h('button', {
      key: 'img', type: 'button', className: 'iwb-stage-image-btn',
      title: '查看大图',
      'aria-label': '查看大图：' + caption,
      onDragStart: e => e.preventDefault(),
      onPointerDown: e => {
        drag.current = null
        if (zoom === 1 || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pan }
      },
      onPointerMove: move,
      onLostPointerCapture: () => { if (drag.current) drag.current.id = null },
      onClick: e => { if (!e.detail || !drag.current?.moved) onOpen() },
    }, h('span', {
      className: 'iwb-canvas-transform',
      style: { transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom + ')' },
    }, h(Img, { path, alt: caption }))),
    h('div', { key: 'tools', className: 'iwb-canvas-tools', role: 'group', 'aria-label': '图片查看工具' }, [
      tool('minus', '缩小', () => resize(zoom - .25), zoom <= 1),
      h('button', { key: 'fit', type: 'button', title: '适应画布', onClick: () => resize(1) }, zoom === 1 ? '适应' : Math.round(zoom * 100) + '%'),
      tool('plus', '放大', () => resize(zoom + .25), zoom >= 4),
      tool('expand', '打开大图', onOpen),
    ]),
  ])
}

function CreateStage(props) {
  const slots = props.slots || {}
  const targetSlot = props.targetSlot || 'character'
  const list = slots[targetSlot] || []
  const ref = list.find(function (r) { return r && (r.path || r.type === 'role') }) || list[0] || null
  const history = Array.isArray(props.history) ? props.history : []
  const latest = props.selected || history.find(function (r) { return r && r.status === 'done' && Array.isArray(r.files) && r.files.length > 0 }) || null
  const resultPath = latest ? historyImagePath(latest.id, 0) : ''
  // 历史记录可能晚于首次渲染到达。手动切换前优先显示当前槽位，其次显示最新作品。
  const { tab, onTab: setTab } = props
  const [annotOpen, setAnnotOpen] = useState(false)
  const [annotBusy, setAnnotBusy] = useState(false)
  const [annotError, setAnnotError] = useState('')
  const uploadInputRef = useRef(null)
  const scrollRef = useRef(null)
  const lightRef = useRef(null)
  // 灯台追光：监听只挂在灯台自身，矩形在指针进入/布局变化时缓存，直接写光斑 transform；
  // 指针不在灯台上时完全不调度 rAF，避免全局 pointermove 驱动整页样式重算。
  useEffect(function () {
    const scroll = scrollRef.current
    const light = lightRef.current
    if (!scroll || !light || typeof scroll.addEventListener !== 'function') return undefined
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
      if (window.matchMedia('(hover: none)').matches) return undefined
    }
    let frame = 0
    let rect = null
    let pointerX = 0
    let pointerY = 0
    let lastX = -1
    let lastY = -1
    let lit = false
    function measure() { rect = scroll.getBoundingClientRect() }
    function invalidate() { rect = null }
    function apply() {
      frame = 0
      if (!rect) measure()
      if (!rect) return
      const x = pointerX - rect.left
      const y = pointerY - rect.top
      const inside = pointerX >= 0 && pointerY >= 0 && x >= 0 && y >= 0 && x <= rect.width && y <= rect.height
      if (inside) {
        const px = Math.round(x)
        const py = Math.round(y)
        if (px !== lastX || py !== lastY) {
          lastX = px
          lastY = py
          light.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0)'
        }
      }
      if (inside !== lit) {
        lit = inside
        light.style.opacity = inside ? '1' : '0'
      }
    }
    function schedule() {
      if (!frame && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(apply)
    }
    function onMove(ev) {
      if (ev.pointerType === 'touch') return
      pointerX = ev.clientX
      pointerY = ev.clientY
      schedule()
    }
    function onLeave() {
      pointerX = -1
      pointerY = -1
      schedule()
    }
    function onResize() { rect = null }
    scroll.addEventListener('pointerenter', onResize, { passive: true })
    scroll.addEventListener('wheel', onResize, { passive: true })
    scroll.addEventListener('pointermove', onMove, { passive: true })
    scroll.addEventListener('pointerleave', onLeave, { passive: true })
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', onResize, { passive: true })
    }
    let observer = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize)
      observer.observe(scroll)
    }
    return function () {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
      if (typeof scroll.removeEventListener === 'function') {
        scroll.removeEventListener('pointerenter', onResize)
        scroll.removeEventListener('wheel', onResize)
        scroll.removeEventListener('pointermove', onMove)
        scroll.removeEventListener('pointerleave', onLeave)
      }
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', onResize)
      }
      if (observer) observer.disconnect()
    }
  }, [])
  const modeDef = props.modeDef || {}
  const slotDef = SLOT_DEFS[targetSlot] || { label: targetSlot, hint: '' }
  const showResult = !!resultPath && (tab === 'result' || (tab === 'auto' && !ref))
  const activePath = showResult ? resultPath : (ref && ref.path ? ref.path : '')
  const caption = showResult
    ? (latest.apiPrompt || latest.prompt || '最近生成结果')
    : (ref ? (ref.name || ref.label || '参考图') : '')
  const latestScore = latest && latest.review && Number.isFinite(Number(latest.review.overall)) ? 'AI 评图 ' + Math.round(Number(latest.review.overall)) + ' 分' : ''
  const sub = showResult
    ? [latest.aspect || '', latest.resolution || '', latestScore, latest.createdAt ? formatTime(latest.createdAt) : ''].filter(Boolean).join(' / ')
    : (ref ? [slotDef.label + '参考', props.aspect || '', refSubLabel(ref)].filter(Boolean).join(' / ') : '')
  const capTitle = activePath ? caption : '暂无参考图'
  const shortTitle = showResult ? (latest.prompt || caption).slice(0, 48) : capTitle
  const capSub = activePath ? sub : ('为「' + slotDef.label + '」槽位选择参考图')
  const compareLatest = !!(latest && (props.compareAId === latest.id || props.compareBId === latest.id))
  function focusShelf() {
    const el = document.querySelector('.iwb-workspace > .iwb-side .iwb-search-box .iwb-search-input')
    if (el && typeof el.focus === 'function') el.focus()
  }
  function focusPrompt() {
    const el = typeof document !== 'undefined' ? document.getElementById('iwb-prompt-textarea') : null
    if (!el) return
    if (typeof el.scrollIntoView === 'function') {
      try { el.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
    }
    if (typeof el.focus === 'function') el.focus()
  }
  const uploadInput = h('input', {
    key: 'file', ref: uploadInputRef, type: 'file', accept: 'image/*', multiple: false, style: { display: 'none' },
    onChange: function (ev) {
      const files = ev.target.files ? Array.from(ev.target.files) : []
      ev.target.value = ''
      if (files.length && typeof props.onUploadFiles === 'function') props.onUploadFiles(files, targetSlot)
    },
  })
  const canAnnotate = !!(targetSlot === 'base' && ref && ref.path && (props.interactiveEdit !== false))
  async function applyAnnotation(dataUrl, boxes) {
    if (!ref || annotBusy) return
    setAnnotBusy(true)
    setAnnotError('')
    try {
      const uploaded = await apiPost('/upload-ref', {
        name: '标注区域-' + (ref.name || ref.label || '原图') + '.png',
        dataUrl: dataUrl,
      })
      if (!uploaded || !uploaded.ref || !uploaded.ref.id) throw new Error('标注图上传失败')
      const annotatedRef = {
        uid: 'upload:' + uploaded.ref.id,
        type: 'upload',
        tmpId: uploaded.ref.id,
        name: '标注区域-' + (ref.name || ref.label || '原图'),
        label: '标注区域',
        description: '带框选标注的原图（只修改标记区域）',
        path: uploaded.ref.urlPath,
        annotation: true,
        annotationSource: ref.annotationSource || ref,
      }
      if (typeof props.onApplyAnnotation === 'function') props.onApplyAnnotation(annotatedRef)
      setAnnotOpen(false)
    } catch (e) {
      setAnnotError(String((e && e.message) || e))
    } finally {
      setAnnotBusy(false)
    }
  }
  return h('section', { className: 'iwb-stage', 'aria-label': '参考舞台' }, [
    h('div', { key: 'head', className: 'iwb-pane-head iwb-stage-head' }, [
      h('div', { key: 'title', className: 'iwb-pane-title' }, [
        h('h2', { key: 't' }, '创作画布'),
      ]),
      h('div', { key: 'tabs', className: 'iwb-stage-tabs', role: 'tablist', 'aria-label': '舞台显示内容' }, [
        h('button', {
          key: 'ref', type: 'button', role: 'tab',
          className: cx('iwb-stage-tab', !showResult && 'active'),
          'aria-selected': !showResult,
          onClick: function () { setTab('ref') },
        }, '参考图'),
        h('button', {
          key: 'result', type: 'button', role: 'tab',
          className: cx('iwb-stage-tab', showResult && 'active'),
          'aria-selected': showResult,
          disabled: !resultPath,
          title: resultPath ? '查看最近生成结果' : '还没有生成结果',
          onClick: function () { setTab('result') },
        }, props.selected && showResult ? '返回最新' : '最新结果'),
      ]),
    ]),
    h('div', { key: 'scroll', ref: scrollRef, className: 'iwb-stage-scroll' }, [
      h('span', { key: 'light', ref: lightRef, className: 'iwb-stage-light', 'aria-hidden': true }),
      h('div', { key: 'area', className: cx('iwb-stage-area', showResult && 'is-result') }, [
        activePath
          ? h(CanvasImage, {
            key: activePath, path: activePath, caption,
            onOpen: () => props.onOpenImage?.(activePath, caption),
          })
          : h('div', { key: 'empty', className: 'iwb-stage-empty', 'data-drop-slot': targetSlot }, [
            h('span', { key: 'i', className: 'iwb-stage-empty-icon' }, h(Icon, { name: 'aperture', size: 24 })),
            h('span', { key: 'k', className: 'iwb-stage-empty-kicker', 'aria-hidden': true }, 'First Light'),
            h('b', { key: 't' }, '开始第一张图'),
            h('p', { key: 'p' }, (modeDef.required && modeDef.required.indexOf(targetSlot) >= 0)
              ? '写一句描述，或放一张「' + slotDef.label + '」参考图。'
              : '写一句画面描述，或从素材架放一张参考图。'),
            h('div', { key: 'a', className: 'iwb-stage-empty-actions' }, [
              h('button', { key: 'write', type: 'button', className: 'iwb-btn iwb-btn-secondary small primary', onClick: focusPrompt }, [h(Icon, { key: 'i', name: 'edit', size: 13 }), '写描述']),
              h('button', { key: 'pick', type: 'button', className: 'iwb-btn iwb-btn-secondary small', onClick: focusShelf, title: '从素材架选择或上传参考图' }, [h(Icon, { key: 'i', name: 'layoutGrid', size: 13 }), '放参考图']),
            ]),
          ]),
      ]),
      h('div', { key: 'cap', className: 'iwb-stage-caption' }, [
        h('div', { key: 'copy', className: 'iwb-stage-caption-copy' }, [
          h('b', { key: 'n', title: capTitle }, shortTitle + (showResult && (latest.prompt || caption).length > 48 ? '…' : '')),
          h('span', { key: 's', title: capSub }, capSub),
        ]),
        activePath ? h('div', { key: 'acts', className: 'iwb-stage-caption-actions' }, showResult
          ? [
            props.onReuseLatest ? h('button', {
              key: 'reuse', type: 'button', className: 'iwb-btn small',
              title: '复用当前作品的提示词与参数',
              onClick: function () { props.onReuseLatest(latest) },
            }, [h(Icon, { key: 'i', name: 'refresh', size: 13 }), '复用参数']) : null,
            props.onCompareLatest ? h('button', {
              key: 'compare', type: 'button', className: cx('iwb-btn small', compareLatest && 'active'),
              'aria-pressed': compareLatest,
              title: '加入 A/B 对比',
              onClick: function () { props.onCompareLatest(latest) },
            }, [h(Icon, { key: 'i', name: 'columns', size: 13 }), '加入对比']) : null,
          ]
          : [
            canAnnotate ? h('button', {
              key: 'annotate', type: 'button', className: 'iwb-btn small',
              title: '在原图上框选要修改的区域，生成带标注的原图参考',
              onClick: function () { setAnnotError(''); setAnnotOpen(true) },
            }, '标注区域') : null,
            h('button', {
              key: 'replace', type: 'button', className: 'iwb-btn small',
              title: '替换当前槽位参考图',
              onClick: function () { if (uploadInputRef.current) uploadInputRef.current.click() },
            }, [h(Icon, { key: 'i', name: 'refresh', size: 13 }), '替换']),
            ref && targetSlot ? h('button', {
              key: 'rm', type: 'button', className: 'iwb-btn small',
              title: '移除当前参考',
              onClick: function () { if (typeof props.onRemove === 'function') props.onRemove(targetSlot, ref.uid) },
            }, [h(Icon, { key: 'i', name: 'trash', size: 13 }), '移除']) : null,
          ]) : null,
      ]),
    ]),
    uploadInput,
    annotOpen ? h(AnnotationModal, {
      key: 'annotation-modal',
      open: annotOpen,
      imagePath: ref && ref.path ? ref.path : '',
      busy: annotBusy,
      error: annotError,
      onCancel: function () { if (!annotBusy) { setAnnotOpen(false); setAnnotError('') } },
      onApply: applyAnnotation,
    }) : null,
  ])
}

export { CreateStage }
