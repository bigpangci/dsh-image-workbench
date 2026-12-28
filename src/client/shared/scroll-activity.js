// 全局滚动活动状态：滚动中暂停卡片悬停动效与图片懒加载，滚动停下后再继续。
// 不依赖 React，供样式注入层与共享 UI 组件复用。
let scrolling = false
const idleListeners = new Set()

function isScrolling() {
  return scrolling
}

function onScrollIdle(fn) {
  if (typeof fn !== 'function') return function () {}
  idleListeners.add(fn)
  return function () { idleListeners.delete(fn) }
}

function setScrolling(next) {
  const value = next === true
  if (scrolling === value) return
  scrolling = value
  if (value) return
  const listeners = Array.from(idleListeners)
  idleListeners.clear()
  for (let i = 0; i < listeners.length; i++) {
    try { listeners[i]() } catch (e) { /* ignore */ }
  }
}

export { isScrolling, onScrollIdle, setScrolling }
