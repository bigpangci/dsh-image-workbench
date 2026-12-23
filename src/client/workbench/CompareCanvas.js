/** 双图共享归一化视口。分割模式保持原始宽高比，避免变形。 */
import { h, useRef, useState, useEffect } from '../shared/react.js'
import { Img } from '../shared/ui.js'
import { historyImagePath } from '../shared/paths.js'
import { clampView, compareVisibleSide, zoomView } from '../shared/studio-model.js'

const initial = clampView(1, 0, 0)

export function CompareCanvas({ a, b }) {
  const [split, setSplit] = useState(false)
  const [position, setPosition] = useState(50)
  const [linked, setLinked] = useState(true)
  const [pinned, setPinned] = useState('')
  const [held, setHeld] = useState('')
  const [views, setViews] = useState([initial, initial])
  const drag = useRef(null)
  const box = useRef(null)
  const visibleSide = compareVisibleSide(split, pinned, held)
  useEffect(() => {
    function reset() { setHeld('') }
    window.addEventListener('blur', reset)
    return () => window.removeEventListener('blur', reset)
  }, [])
  function change(i, transform) {
    setViews(prev => {
      const view = transform(prev[i])
      return linked || split ? [view, view] : prev.map((v, j) => j === i ? view : v)
    })
  }
  useEffect(() => {
    const node = box.current
    function wheel(e) {
      const pane = e.target.closest('.iwb-pair-pane')
      if (!pane) return
      e.preventDefault()
      const r = pane.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width - .5
      const y = (e.clientY - r.top) / r.height - .5
      change(Number(pane.dataset.index), v => zoomView(v, e.deltaY < 0 ? 1.15 : 1 / 1.15, x, y))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [linked, split])
  function control(key, text, action, pressed) {
    return h('button', { key, type: 'button', className: 'iwb-btn small' + (pressed ? ' active' : ''), 'aria-pressed': pressed, onClick: action }, text)
  }
  const differences = [['model', '模型'], ['resolution', '分辨率'], ['aspect', '画幅'], ['style', '画风'], ['mode', '模式']]
    .filter(([key]) => a[key] !== b[key])
  return h('div', { className: 'iwb-pair' }, [
    h('div', { key: 'tools', className: 'iwb-row' }, [
      control('parallel', '并排', () => setSplit(false), !split),
      control('wipe', '滑动对比', () => { setViews(v => [v[0], v[0]]); setSplit(true) }, split),
      !split && control('link', linked ? '联动缩放' : '独立缩放', () => {
        if (!linked) setViews(v => [v[0], v[0]])
        setLinked(!linked)
      }, linked),
      control('out', '−', () => setViews(v => v.map(x => zoomView(x, .8)))),
      control('fit', '复位', () => { setViews([initial, initial]); setPosition(50); setPinned(''); setHeld('') }),
      control('in', '＋', () => setViews(v => v.map(x => zoomView(x, 1.25)))),
      !split && control('show-a', 'A', () => setPinned(pinned === 'a' ? '' : 'a'), pinned === 'a'),
      !split && control('show-b', 'B', () => setPinned(pinned === 'b' ? '' : 'b'), pinned === 'b'),
      !split && (() => {
        const other = pinned === 'a' ? 'b' : 'a'
        return h('button', {
          key: 'peek', type: 'button', className: 'iwb-btn small' + (held ? ' active' : ''),
          'aria-pressed': held === other, disabled: split,
          onPointerDown: e => { e.currentTarget.setPointerCapture?.(e.pointerId); setHeld(other) },
          onPointerUp: () => setHeld(''), onPointerCancel: () => setHeld(''), onLostPointerCapture: () => setHeld(''),
          onKeyDown: e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); setHeld(other) } },
          onKeyUp: e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setHeld('') } },
          onBlur: () => setHeld(''),
        }, '按住看 ' + other.toUpperCase())
      })(),
      h('small', { key: 'hint' }, split && a.aspect !== b.aspect ? '画幅不同，按原比例居中' : '滚轮缩放 · 拖动画面 · 按住看另一张'),
    ]),
    h('div', { key: 'box', ref: box, className: 'iwb-pair-box' + (split ? ' split' : '') }, [
      ...[a, b].map((record, i) => {
        const v = views[i]
        const hidden = !split && visibleSide !== 'both' && visibleSide !== 'ab'[i]
        return h('div', {
          key: i, 'data-index': i, className: 'iwb-pair-pane' + (hidden ? ' is-hidden' : ''),
          style: split && i ? { clipPath: 'inset(0 0 0 ' + position + '%)' } : (hidden ? { display: 'none' } : undefined),
          onPointerDown: e => {
            if (e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, v }
          },
          onPointerMove: e => {
            const d = drag.current
            if (d?.id !== e.pointerId) return
            const x = d.v.x + (e.clientX - d.x) / e.currentTarget.clientWidth
            const y = d.v.y + (e.clientY - d.y) / e.currentTarget.clientHeight
            change(i, () => clampView(d.v.scale, x, y))
          },
          onLostPointerCapture: () => { drag.current = null },
          onDoubleClick: () => change(i, x => x.scale === 1 ? zoomView(x, 2) : initial),
        }, [
          h('div', { key: 'image', style: { transform: 'translate(' + v.x * 100 + '%, ' + v.y * 100 + '%) scale(' + v.scale + ')' } },
            h(Img, { path: historyImagePath(record.id, 0), alt: record.prompt || 'AB'[i] })),
          h('span', { key: 'id' }, 'AB'[i] + ' · ' + Math.round(v.scale * 100) + '%'),
        ])
      }),
      split && h('div', { key: 'divider', className: 'iwb-pair-divider', style: { left: position + '%' } }),
      split && h('input', { key: 'range', type: 'range', min: 0, max: 100, value: position, 'aria-label': '移动 A/B 分割线', onChange: e => setPosition(Number(e.target.value)) }),
    ]),
    h('div', { key: 'diff', className: 'iwb-confirm-chips' }, differences.length
      ? differences.map(([key, label]) => h('span', { key, className: 'iwb-confirm-chip' }, label + '　' + (a[key] || '—') + ' → ' + (b[key] || '—')))
      : '模型、分辨率、画幅、画风与模式无差异'),
  ])
}
