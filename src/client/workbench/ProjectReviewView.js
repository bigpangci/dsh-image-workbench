// 连续审片弹窗：当前镜头居中，前后已定稿镜头作为上下文；支持仅未定稿/仅异常筛选与「定稿并下一镜」。
import { historyImagePath } from '../shared/paths.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'
import { buildReviewSequence, filterReviewSequence, nextReviewItem, REVIEW_FILTERS } from './project-workspace-model.js'

function ProjectReviewView(props) {
  const open = !!props.open
  const dialogRef = useRef(null)
  const [filter, setFilter] = useState('unfinalized')
  const [currentId, setCurrentId] = useState('')
  const [busyId, setBusyId] = useState('')
  const shots = Array.isArray(props.shots) ? props.shots : []
  const sequence = buildReviewSequence(shots, props.records || {})
  const visible = filterReviewSequence(sequence, filter)
  const current = visible.find(function (item) { return item.shot.id === currentId })
    || visible[0]
    || sequence.find(function (item) { return item.shot.id === currentId })
    || sequence[0]
    || null
  useEffect(function () {
    if (!open) return
    setFilter(props.initialFilter === 'issues' ? 'issues' : 'unfinalized')
    setBusyId('')
  }, [open, props.initialFilter, props.projectId])
  useEffect(function () {
    if (!open || current) return
    const first = visible[0] || sequence[0] || null
    if (first) setCurrentId(first.shot.id)
  }, [open, visible.length, sequence.length])
  useDialogA11y(open, function () { if (!busyId && props.onClose) props.onClose() }, dialogRef)
  if (!open) return null
  const hints = (Array.isArray(props.hints) ? props.hints : []).filter(function (hint) { return current && hint.shotId === current.shot.id })
  function selectItem(item) {
    if (!item) return
    setCurrentId(item.shot.id)
  }
  function move(delta) {
    if (!visible.length) return
    const index = visible.findIndex(function (item) { return current && item.shot.id === current.shot.id })
    const next = visible[Math.max(0, Math.min(visible.length - 1, (index < 0 ? 0 : index) + delta))]
    if (next) setCurrentId(next.shot.id)
  }
  async function finalizeAndNext() {
    if (!current || busyId) return
    const hid = current.primaryHistoryId
    if (!hid || typeof props.onSetFinal !== 'function') return
    setBusyId(current.shot.id)
    try {
      const ok = await props.onSetFinal(current.shot, hid)
      if (!ok) return
      const next = nextReviewItem(visible, current.shot.id)
      if (next) setCurrentId(next.shot.id)
    } finally { setBusyId('') }
  }
  const pathOf = function (item) { return item && item.primaryHistoryId ? historyImagePath(item.primaryHistoryId, 0) : '' }
  const contextCard = function (key, item, label) {
    if (!item) {
      return h('div', { key: key, className: 'iwb-review-ctx is-empty' }, [
        h('span', { key: 'l', className: 'iwb-review-ctx-label' }, label),
        h('div', { key: 'ph', className: 'iwb-review-ctx-placeholder' }, [h(Icon, { key: 'i', name: 'photo', size: 16 }), h('span', { key: 't' }, '暂无定稿')]),
      ])
    }
    const path = pathOf(item)
    return h('button', {
      key: key, type: 'button', className: 'iwb-review-ctx', title: '点击切换到该上下文镜头',
      onClick: function () { selectItem(item) },
    }, [
      h('span', { key: 'l', className: 'iwb-review-ctx-label', title: label + ' · ' + (item.shot.title || '未命名镜头') }, label),
      path ? h('div', { key: 'im', className: 'iwb-review-ctx-img' }, h(Img, { path: path, alt: item.shot.title || '' })) : h('div', { key: 'ph', className: 'iwb-review-ctx-placeholder' }, [h(Icon, { key: 'i', name: 'photo', size: 16 }), h('span', { key: 't' }, '无图片')]),
      h('span', { key: 'n', className: 'iwb-review-ctx-name', title: item.shot.title || '未命名镜头' }, item.shot.title || '未命名镜头'),
    ])
  }
  const index = current ? visible.findIndex(function (item) { return item.shot.id === current.shot.id }) : -1
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busyId && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-review-continuous-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true,
    'aria-labelledby': 'iwb-review-continuous-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-review-continuous-title', className: 'iwb-modal-title' }, '连续审片' + (props.projectName ? ' · ' + props.projectName : '')),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '当前镜头居中，前后定稿作上下文 · 点击图片查看大图'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭连续审片', disabled: !!busyId, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-review-continuous-body' }, !sequence.length
      ? h('div', { key: 'empty', className: 'iwb-empty' }, '项目还没有镜头')
      : [
        h('div', { key: 'toolbar', className: 'iwb-row iwb-review-continuous-bar' }, [
          ...REVIEW_FILTERS.map(function (row) {
            return h('button', {
              key: row[0], type: 'button', className: 'iwb-chip' + (filter === row[0] ? ' active' : ''),
              'aria-pressed': filter === row[0], onClick: function () { setFilter(row[0]) },
            }, row[1] + '（' + filterReviewSequence(sequence, row[0]).length + '）')
          }),
          h('span', { key: 'pos', className: 'iwb-foot-hint' }, visible.length ? ((index >= 0 ? index + 1 : '—') + ' / ' + visible.length) : '当前筛选下没有镜头'),
        ]),
        (!visible.length || !current) ? h('div', { key: 'none', className: 'iwb-empty' }, '当前筛选下没有需要处理的镜头')
          : h(React.Fragment, { key: 'stage' }, [
            h('div', { key: 'contexts', className: 'iwb-review-continuous-grid' }, [
              contextCard('prev', current.prevFinalized, '上一已定稿'),
              h('div', { key: 'cur', className: 'iwb-review-continuous-current' }, [
                h('div', { key: 'titlebar', className: 'iwb-review-current-head' }, [
                  h('div', { key: 'title', className: 'iwb-review-current-title' }, current.shot.title || '未命名镜头'),
                  h('span', { key: 'meta', className: 'iwb-review-current-meta' }, [
                    current.stage.finalized ? '已定稿' : current.stage.label,
                    current.score !== null ? '评图 ' + current.score + ' 分' : '未评图',
                  ].join(' · ')),
                  pathOf(current) && typeof props.onOpenImage === 'function' ? h('button', {
                    key: 'open', type: 'button', className: 'iwb-btn tiny',
                    onClick: function () { props.onOpenImage(pathOf(current), current.shot.title || '') },
                  }, '查看大图') : null,
                ]),
                current.issue ? h('div', { key: 'issue', className: 'iwb-validation iwb-review-current-issue' }, '异常：' + current.reason) : null,
                pathOf(current)
                  ? h('button', {
                    key: 'img', type: 'button', className: 'iwb-review-continuous-img',
                    title: '点击查看大图',
                    onClick: function () { if (typeof props.onOpenImage === 'function' && pathOf(current)) props.onOpenImage(pathOf(current), current.shot.title || '') },
                  }, h(Img, { path: pathOf(current), alt: current.shot.title || '' }))
                  : h('div', { key: 'missing', className: 'iwb-review-missing' }, [
                    h(Icon, { key: 'i', name: 'photo', size: 26 }),
                    h('div', { key: 'a' }, '这个镜头缺少可用图片'),
                    h('div', { key: 'b', className: 'iwb-empty-sub' }, current.reason || '尚未生成或结果已缺失，请回到分镜制作补生成；不会用候选图静默替换定稿。'),
                    h('button', { key: 'fix', type: 'button', className: 'iwb-btn small', onClick: function () { if (props.onClose) props.onClose() } }, '去分镜修复'),
                  ]),
              ]),
              contextCard('next', current.nextFinalized, '下一已定稿'),
            ]),
            h('div', { key: 'foot', className: 'iwb-review-continuous-foot' }, [
              h('div', { key: 'left', className: 'iwb-review-continuous-left' }, hints.length ? hints.map(function (hint) {
                return h('div', { key: hint.key, className: 'iwb-review-continuous-hint' }, [
                  h('span', { key: 't' }, hint.label + '：' + hint.detail),
                  h('button', {
                    key: 'mark', type: 'button', className: 'iwb-btn tiny', onClick: function () { if (typeof props.onMarkIntent === 'function') props.onMarkIntent(hint) },
                  }, '标记为有意变化'),
                ])
              }) : [h('span', { key: 'hint', className: 'iwb-foot-hint' }, '点击图片查看大图；只在有记录依据时提示相邻镜头差异')]),
              h('div', { key: 'acts', className: 'iwb-row iwb-review-continuous-actions' }, [
                h('button', { key: 'prev', type: 'button', className: 'iwb-btn small', disabled: index <= 0, onClick: function () { move(-1) } }, '上一镜'),
                h('button', { key: 'next', type: 'button', className: 'iwb-btn small', disabled: index >= visible.length - 1, onClick: function () { move(1) } }, '下一镜'),
                !current.stage.finalized && current.primaryHistoryId ? h('button', {
                  key: 'final', type: 'button', className: 'iwb-btn small primary', disabled: !!busyId,
                  onClick: finalizeAndNext,
                }, busyId === current.shot.id ? '定稿中…' : '定稿并下一镜') : null,
              ]),
            ]),
          ]),
      ]),
  ]))
}

export { ProjectReviewView }
