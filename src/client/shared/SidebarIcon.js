// 侧边栏入口图标。
import { h } from './react.js'
import { ICONS } from './ui.js'

function SidebarIcon(props) {
  const size = (props && props.size) || 16
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  }, h('g', { dangerouslySetInnerHTML: { __html: ICONS.image + ICONS.sparkles } }))
}

export { SidebarIcon }
