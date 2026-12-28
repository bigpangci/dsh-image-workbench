// 工作台样式注入。
// styles/ 下的分层文件按固定顺序拼接，保持与拆分前完全一致的层叠顺序。
import { setScrolling } from './scroll-activity.js'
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

// 滚动期间给 <html> 加 iwb-scrolling：CSS 据此暂停卡片悬停位移 / 阴影 / 图片缩放，
// 避免滚轮滚动时鼠标掠过的卡片逐帧触发过渡与重绘。滚动结束后 140ms 自动恢复。
function installScrollActivity() {
  if (typeof document === 'undefined' || !document.documentElement || typeof document.addEventListener !== 'function') {
    return function () {}
  }
  const root = document.documentElement
  let timer = 0
  function onScroll() {
    setScrolling(true)
    if (!root.classList.contains('iwb-scrolling')) root.classList.add('iwb-scrolling')
    clearTimeout(timer)
    timer = setTimeout(function () {
      timer = 0
      root.classList.remove('iwb-scrolling')
      setScrolling(false)
    }, 140)
  }
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  return function () {
    document.removeEventListener('scroll', onScroll, { capture: true })
    clearTimeout(timer)
    root.classList.remove('iwb-scrolling')
    setScrolling(false)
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
  const removeScrollActivity = installScrollActivity()
  return function () {
    removeScrollActivity()
    const el = document.getElementById(id)
    if (el && el.parentNode) el.parentNode.removeChild(el)
  }
}

export { injectStyles }
