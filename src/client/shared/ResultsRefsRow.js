// 结果详情里的「本次参考图」缩略条：展示 requestRefs，缺失时显示灰色占位与标签。
import { cx } from './api.js'
import { h } from './react.js'
import { requestRefSlots } from './result-refs.js'
import { Icon, Img } from './ui.js'

function ResultsRefsRow(props) {
  const slots = requestRefSlots(props.record)
  if (!slots.length) return null
  return h('div', {
    className: cx('iwb-result-refs', props.className),
    role: 'group', 'aria-label': '本次参考图',
  }, [
    h('div', { key: 'head', className: 'iwb-result-refs-head' }, '本次参考图（' + slots.length + '）'),
    h('div', { key: 'list', className: 'iwb-result-refs-list' }, slots.map(function (slot) {
      return h('div', {
        key: slot.key,
        className: cx('iwb-result-ref', slot.missing && 'is-missing'),
        title: (slot.label || '参考图') + (slot.role ? ' · ' + slot.role : '') + (slot.missing ? '（文件缺失）' : ''),
      }, [
        slot.missing || !slot.url
          ? h('div', { key: 'ph', className: 'iwb-result-ref-ph' }, h(Icon, { key: 'i', name: 'image', size: 14 }))
          : h(Img, { key: 'im', path: slot.url, alt: slot.label || '参考图', className: 'iwb-result-ref-img' }),
        h('span', { key: 'l', className: 'iwb-result-ref-label' }, slot.label || '参考图'),
      ])
    })),
  ])
}

export { ResultsRefsRow }
