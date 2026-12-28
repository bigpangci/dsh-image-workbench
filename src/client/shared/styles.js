// 工作台样式注入。
// styles/ 下的分层文件按固定顺序拼接，保持与拆分前完全一致的层叠顺序。
import base from '../styles/base.css'
import uiSystem from '../styles/ui-system.css'
import studioV2 from '../styles/studio-v2.css'
import studioV2Details from '../styles/studio-v2-details.css'
import studioV2Fidelity from '../styles/studio-v2-fidelity.css'
import views from '../styles/views.css'
import themeLight from '../styles/theme-light.css'
import studio from '../studio.css'
import library from '../library.css'
import studioV5 from '../styles/studio-v5.css'
import studioV6 from '../styles/studio-v6.css'
import studioV7 from '../styles/studio-v7.css'
import studioV8 from '../styles/studio-v8.css'
import studioV9 from '../styles/studio-v9.css'

const CSS = [base, uiSystem, studioV2, studioV2Details, studioV2Fidelity, views, themeLight].join('')

// 灯台追光：把指针坐标写进 .iwb-stage-scroll 的 CSS 变量，样式层用固定尺寸光斑 transform 跟随
// （只走合成层，不重绘整块灯台）。降动效或触屏环境下不装监听。
function installStageLight() {
  if (typeof document === 'undefined'
    || typeof document.addEventListener !== 'function'
    || typeof document.querySelector !== 'function') return function () {}
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return function () {}
    if (window.matchMedia('(hover: none)').matches) return function () {}
  }
  let frame = 0
  let pointerX = 0
  let pointerY = 0
  let stage = null
  let lit = false
  function apply() {
    frame = 0
    if (!stage || !stage.isConnected) {
      const next = document.querySelector('.iwb-main-root .iwb-studio .iwb-stage-scroll')
      if (next !== stage) lit = false
      stage = next
    }
    if (!stage || typeof stage.getBoundingClientRect !== 'function') return
    const rect = stage.getBoundingClientRect()
    const inside = pointerX >= rect.left - 60 && pointerX <= rect.right + 60
      && pointerY >= rect.top - 60 && pointerY <= rect.bottom + 60
    if (inside) {
      const x = Math.max(0, Math.min(rect.width, pointerX - rect.left))
      const y = Math.max(0, Math.min(rect.height, pointerY - rect.top))
      stage.style.setProperty('--iwb-light-x', x.toFixed(0) + 'px')
      stage.style.setProperty('--iwb-light-y', y.toFixed(0) + 'px')
    }
    if (inside !== lit) {
      lit = inside
      stage.style.setProperty('--iwb-light-a', inside ? '1' : '0')
    }
  }
  function onMove(ev) {
    if (ev.pointerType === 'touch') return
    pointerX = ev.clientX
    pointerY = ev.clientY
    if (!frame && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(apply)
  }
  document.addEventListener('pointermove', onMove, { passive: true })
  return function () {
    if (typeof document.removeEventListener === 'function') document.removeEventListener('pointermove', onMove)
    if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
    frame = 0
    stage = null
  }
}

function injectStyles() {
  const id = 'dsh-image-workbench-styles'
  let style = document.getElementById(id)
  if (!style) {
    style = document.createElement('style')
    style.id = id
    style.setAttribute('data-plugin', 'dsh-image-workbench')
    document.head.appendChild(style)
  }
  style.textContent = [CSS, studio, library, studioV5, studioV6, studioV7, studioV8, studioV9].join('\n')
  const removeStageLight = installStageLight()
  return function () {
    removeStageLight()
    const el = document.getElementById(id)
    if (el && el.parentNode) el.parentNode.removeChild(el)
  }
}

export { injectStyles }
