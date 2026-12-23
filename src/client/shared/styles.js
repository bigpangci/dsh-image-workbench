// 工作台样式注入。
import CSS from '../styles.css'
import studio from '../studio.css'
import library from '../library.css'

function injectStyles() {
  const id = 'dsh-image-workbench-styles'
  let style = document.getElementById(id)
  if (!style) {
    style = document.createElement('style')
    style.id = id
    style.setAttribute('data-plugin', 'dsh-image-workbench')
    document.head.appendChild(style)
  }
  style.textContent = [CSS, studio, library].join('\n')
  return function () {
    const el = document.getElementById(id)
    if (el && el.parentNode) el.parentNode.removeChild(el)
  }
}

export { injectStyles }
