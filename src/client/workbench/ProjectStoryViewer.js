// 项目一页一镜全屏查看器：按镜头顺序只读翻看定稿，可选「含未定稿」。
import { historyImagePath } from '../shared/paths.js'
import { shotReviewScore } from '../shared/project-model.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'
import { nextStoryIndex } from './project-workspace-model.js'

function ProjectStoryViewer(props) {
  const open = !!props.open
  const items = Array.isArray(props.items) ? props.items : []
  const records = props.records && typeof props.records === 'object' ? props.records : {}
  const total = items.length
  const initialIndex = Math.max(0, Math.min(Number(props.initialIndex || 0) || 0, Math.max(0, total - 1)))
  const [index, setIndex] = useState(initialIndex)
  const dialogRef = useRef(null)

  useEffect(function () {
    if (!open) return
    const max = Math.max(0, total - 1)
    setIndex(Math.max(0, Math.min(Number(props.initialIndex || 0) || 0, max)))
  }, [open, total, props.initialIndex])

  useDialogA11y(open, function () { if (typeof props.onClose === 'function') props.onClose() }, dialogRef)

  useEffect(function () {
    if (!open) return undefined
    const previousOverflow = typeof document !== 'undefined' && document.body ? document.body.style.overflow : ''
    if (document && document.body) document.body.style.overflow = 'hidden'
    function onKeyDown(ev) {
      if (!ev || ev.isComposing || !total) return
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'Home' || ev.key === 'End') {
        ev.preventDefault()
        setIndex(function (cur) { return nextStoryIndex(cur, total, ev.key) })
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return function () {
      document.removeEventListener('keydown', onKeyDown)
      if (document && document.body) document.body.style.overflow = previousOverflow
    }
  }, [open, total])

  if (!open) return null

  const safeIndex = total ? Math.max(0, Math.min(index, total - 1)) : 0
  const current = total ? items[safeIndex] : null
  const rec = current && current.historyId ? records[current.historyId] || null : null
  const score = shotReviewScore(rec)
  const canPrev = total > 0 && safeIndex > 0
  const canNext = total > 0 && safeIndex < total - 1

  function go(key) {
    if (!total) return
    setIndex(function (cur) { return nextStoryIndex(cur, total, key) })
  }

  return h('div', {
    className: 'iwb-modal-overlay iwb-story-overlay',
    onMouseDown: function (e) {
      if (e.target === e.currentTarget && typeof props.onClose === 'function') props.onClose()
    },
  }, h('div', {
    className: 'iwb-story-viewer', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-story-title',
  }, [
    h('div', { key: 'head', className: 'iwb-story-head' }, [
      h('div', { key: 't', className: 'iwb-story-head-copy' }, [
        h('div', { key: 'a', id: 'iwb-story-title', className: 'iwb-story-title' }, '一页一镜' + (props.projectName ? ' · ' + props.projectName : '')),
        h('div', { key: 'b', className: 'iwb-story-counter' }, total ? (safeIndex + 1) + ' / ' + total : '0 / 0'),
      ]),
      h('label', { key: 'toggle', className: 'iwb-story-toggle', title: '把还没有定稿、但有最新生成结果的镜头也放进查看序列' }, [
        h('input', {
          key: 'in', type: 'checkbox', checked: !!props.includeUnfinalized,
          onChange: function (e) { if (typeof props.onToggleIncludeUnfinalized === 'function') props.onToggleIncludeUnfinalized(!!e.target.checked) },
        }),
        '含未定稿',
      ]),
      h('button', {
        key: 'close', type: 'button', className: 'iwb-icon-btn iwb-story-close', 'aria-label': '关闭一页一镜',
        title: '关闭（Esc）', onClick: function () { if (typeof props.onClose === 'function') props.onClose() },
      }, h(Icon, { name: 'x', size: 20 })),
    ]),
    !total ? h('div', { key: 'empty', className: 'iwb-story-empty' }, [
      h(Icon, { key: 'i', name: 'image', size: 34 }),
      h('div', { key: 'a', className: 'iwb-story-empty-title' }, '还没有定稿镜头，定稿后会出现在这里'),
      h('div', { key: 'b', className: 'iwb-story-empty-sub' }, '在「分镜制作」里把候选设为定稿，或打开「含未定稿」先看最新结果。'),
    ]) : h(React.Fragment, { key: 'body' }, [
      h('div', { key: 'stage', className: 'iwb-story-stage' }, [
        h('button', {
          key: 'prev', type: 'button', className: 'iwb-story-nav prev', 'aria-label': '上一张',
          disabled: !canPrev, title: '上一张（←）', onClick: function () { go('ArrowLeft') },
        }, h(Icon, { name: 'chevronLeft', size: 26 })),
        h('div', { key: 'media', className: 'iwb-story-media' }, [
          current && current.historyId
            ? h(Img, {
              key: 'im', path: historyImagePath(current.historyId, 0), alt: current.title || '定稿图片',
              className: 'iwb-story-img',
            })
            : h(Icon, { key: 'ph', name: 'image', size: 40 }),
          current && current.unfinalized ? h('span', { key: 'badge', className: 'iwb-story-badge' }, '未定稿') : null,
        ]),
        h('button', {
          key: 'next', type: 'button', className: 'iwb-story-nav next', 'aria-label': '下一张',
          disabled: !canNext, title: '下一张（→）', onClick: function () { go('ArrowRight') },
        }, h(Icon, { name: 'chevronRight', size: 26 })),
      ]),
      h('div', { key: 'foot', className: 'iwb-story-foot' }, [
        h('div', { key: 'copy', className: 'iwb-story-foot-copy' }, [
          h('div', { key: 'title', className: 'iwb-story-item-title' }, (current && current.title) || '未命名镜头'),
          h('div', { key: 'meta', className: 'iwb-story-item-meta' }, [
            (safeIndex + 1) + ' / ' + total,
            score !== null ? '评图 ' + score + ' 分' : '',
            current && current.unfinalized ? '未定稿（显示最新结果）' : '已定稿',
          ].filter(Boolean).join(' · ')),
        ]),
        h('div', { key: 'keys', className: 'iwb-story-keys' }, '← / → 翻页 · Home / End 首尾 · Esc 退出'),
      ]),
    ]),
  ]))
}

export { ProjectStoryViewer }
