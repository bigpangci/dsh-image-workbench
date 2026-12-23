// 局部修改标注弹窗：在原图上拖拽框选需要修改的区域，合成带标注的 PNG 作为原图参考。
import { h, React, useEffect, useRef, useState } from '../shared/react.js'
import { useDialogA11y } from '../shared/ui.js'

function clamp01(v) { return Math.max(0, Math.min(1, v)) }

function drawAnnotations(ctx, img, boxes, width, height) {
  ctx.drawImage(img, 0, 0, width, height)
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    const x = b.x * width
    const y = b.y * height
    const w = b.w * width
    const hh = b.h * height
    ctx.save()
    ctx.fillStyle = 'rgba(255, 64, 64, 0.18)'
    ctx.strokeStyle = '#ff3b30'
    ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) / 220))
    ctx.fillRect(x, y, w, hh)
    ctx.strokeRect(x, y, w, hh)
    const label = String(i + 1)
    const fontSize = Math.max(14, Math.round(Math.min(width, height) / 40))
    ctx.font = `bold ${fontSize}px sans-serif`
    const tw = ctx.measureText(label).width + 10
    ctx.fillStyle = '#ff3b30'
    ctx.fillRect(x, Math.max(0, y - fontSize - 6), tw, fontSize + 6)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x + 5, Math.max(fontSize, y - 5))
    ctx.restore()
  }
}

function AnnotationModal(props) {
  const open = !!props.open
  const imagePath = props.imagePath || ''
  const dialogRef = useRef(null)
  const canvasRef = useRef(null)
  const dragRef = useRef(null)
  const [image, setImage] = useState(null)
  const [error, setError] = useState('')
  const [boxes, setBoxes] = useState([])
  const [drag, setDrag] = useState(null)
  const [busy, setBusy] = useState(false)
  useDialogA11y(open, function () { if (!busy && props.onCancel) props.onCancel() }, dialogRef)

  useEffect(function () {
    if (!open) return undefined
    setBoxes([])
    setDrag(null)
    setBusy(false)
    setError('')
    setImage(null)
    if (!imagePath) {
      setError('当前槽位没有可标注的图片')
      return undefined
    }
    let alive = true
    const img = new Image()
    img.onload = function () { if (alive) setImage(img) }
    img.onerror = function () { if (alive) setError('图片加载失败，无法标注') }
    img.src = imagePath
    return function () { alive = false }
  }, [open, imagePath])

  const maxW = 720
  const maxH = 520
  const iw = image ? image.naturalWidth || image.width || 1 : 1
  const ih = image ? image.naturalHeight || image.height || 1 : 1
  const scale = image ? Math.min(1, maxW / iw, maxH / ih) : 1
  const cw = Math.max(1, Math.round(iw * scale))
  const ch = Math.max(1, Math.round(ih * scale))

  useEffect(function () {
    const canvas = canvasRef.current
    if (!canvas || !image) return
    const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(2, window.devicePixelRatio) : 1
    canvas.width = Math.round(cw * dpr)
    canvas.height = Math.round(ch * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawAnnotations(ctx, image, drag ? boxes.concat([drag]) : boxes, cw, ch)
  }, [image, boxes, drag, cw, ch])

  if (!open) return null

  function pointerPos(ev) {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: clamp01((ev.clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((ev.clientY - rect.top) / Math.max(1, rect.height)),
    }
  }

  function onPointerDown(ev) {
    if (busy || !image) return
    const p = pointerPos(ev)
    dragRef.current = { id: ev.pointerId || 0, x1: p.x, y1: p.y }
    if (ev.currentTarget && typeof ev.currentTarget.setPointerCapture === 'function') {
      try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch { /* ignore */ }
    }
    setDrag({ x: p.x, y: p.y, w: 0, h: 0 })
  }

  function onPointerMove(ev) {
    const start = dragRef.current
    if (!start) return
    const p = pointerPos(ev)
    const x = Math.min(start.x1, p.x)
    const y = Math.min(start.y1, p.y)
    const w = Math.abs(p.x - start.x1)
    const hh = Math.abs(p.y - start.y1)
    const box = { x, y, w, h: hh }
    start.box = box
    setDrag(box)
  }

  function onPointerUp() {
    const current = dragRef.current && dragRef.current.box
    dragRef.current = null
    setDrag(null)
    if (current && current.w > 0.01 && current.h > 0.01) {
      setBoxes(function (prev) { return prev.length >= 5 ? prev : prev.concat([current]) })
    }
  }

  async function apply() {
    if (!image || busy) return
    if (!boxes.length) {
      setError('请先在图片上拖拽框选至少一个区域')
      return
    }
    setBusy(true)
    setError('')
    try {
      const maxSide = 2048
      const exportScale = Math.min(1, maxSide / Math.max(iw, ih))
      const ew = Math.max(1, Math.round(iw * exportScale))
      const eh = Math.max(1, Math.round(ih * exportScale))
      const canvas = document.createElement('canvas')
      canvas.width = ew
      canvas.height = eh
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('浏览器不支持 Canvas，无法生成标注图')
      drawAnnotations(ctx, image, boxes, ew, eh)
      const dataUrl = canvas.toDataURL('image/png')
      await props.onApply(dataUrl, boxes)
    } catch (e) {
      setError(String((e && e.message) || e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (ev) { if (ev.target === ev.currentTarget && !busy && props.onCancel) props.onCancel() },
  }, h('div', {
    key: 'dialog', className: 'iwb-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-annotation-title',
    style: { maxWidth: 820, width: 'calc(100vw - 32px)' },
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-annotation-title', className: 'iwb-modal-title' }, '标注修改区域'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '在原图上拖拽框选要修改的区域（最多 5 个）；生成时会明确要求只修改标注区域，其余保持原样'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭标注', disabled: busy, onClick: function () { if (props.onCancel) props.onCancel() }, title: '关闭' }, '×'),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body' }, [
      props.error || error ? h('div', { key: 'err', className: 'iwb-validation' }, String(props.error || error)) : null,
      image ? h('div', { key: 'stage', style: { display: 'flex', justifyContent: 'center', overflow: 'auto', background: 'var(--iwb-surface-2)', borderRadius: 8, padding: 8 } },
        h('canvas', {
          key: 'canvas', ref: canvasRef,
          style: { width: cw + 'px', height: ch + 'px', maxWidth: '100%', cursor: 'crosshair', touchAction: 'none', borderRadius: 4 },
          onPointerDown: onPointerDown,
          onPointerMove: onPointerMove,
          onPointerUp: onPointerUp,
          onPointerCancel: onPointerUp,
        })) : (error ? null : h('div', { key: 'loading', className: 'iwb-modal-loading' }, '读取图片中…')),
      h('div', { key: 'hint', className: 'iwb-foot-note', style: { marginTop: 8 } }, '已标注 ' + boxes.length + ' 个区域；应用后会生成一张带标注的原图并替换「原图」槽位。'),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, '标注仅用于本次局部修改；不会修改本地原始素材 / 历史文件'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'clear', type: 'button', className: 'iwb-btn', disabled: busy || !boxes.length, onClick: function () { setBoxes([]); setError('') } }, '清除标注'),
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: function () { if (props.onCancel) props.onCancel() } }, '取消'),
        h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy || !image || !boxes.length, onClick: apply }, busy ? '生成中…' : '应用标注'),
      ]),
    ]),
  ]))
}

export { AnnotationModal, drawAnnotations }
