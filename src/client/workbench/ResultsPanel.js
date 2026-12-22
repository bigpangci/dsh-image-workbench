// 生成结果与历史列表。
import { apiGet, apiPost, cx } from '../shared/api.js'
import { formatDurationMs, formatTime, recordUnitCostText, resultUsageText, roleUsageOfRecord, roleUsageText } from '../shared/format.js'
import { ensureHistoryThumbnail, historyThumbUrl } from '../shared/organize.js'
import { historyImagePath } from '../shared/paths.js'
import { React, h, useCallback, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { Icon, Img, SearchInput, useDialogA11y } from '../shared/ui.js'

const RESULTS_COLLAPSED_KEY = 'dsh-iwb:results-collapsed:v2'
const MORE_MENU_WIDTH = 236

function readResultsCollapsed() {
  return readResultsCollapsedPreference() === true
}

function readResultsCollapsedPreference() {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(RESULTS_COLLAPSED_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
  } catch (e) { /* ignore */ }
  return null
}

/**
 * 结果卡「更多操作」浮层：锚定触发按钮、进入顶层（不遮挡卡片主内容、不会被祖先裁剪），
 * 点击外部 / Esc 关闭并回调重置危险操作状态。
 */
function useAnchoredMenu(onClosed) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const closedRef = useRef(onClosed)
  closedRef.current = onClosed

  const measure = useCallback(function () {
    const el = triggerRef.current
    if (!el || typeof window === 'undefined') return null
    const rect = el.getBoundingClientRect()
    const width = Math.min(MORE_MENU_WIDTH, Math.max(180, window.innerWidth - 24))
    const left = Math.min(Math.max(12, rect.right - width), Math.max(12, window.innerWidth - width - 12))
    const spaceBelow = window.innerHeight - rect.bottom
    const placeAbove = spaceBelow < 240 && rect.top > spaceBelow
    return {
      width: width,
      left: Math.round(left),
      top: placeAbove ? null : Math.round(rect.bottom + 6),
      bottom: placeAbove ? Math.round(window.innerHeight - rect.top + 6) : null,
    }
  }, [])

  const close = useCallback(function (restoreFocus) {
    setOpen(false)
    setPos(null)
    if (typeof closedRef.current === 'function') closedRef.current()
    if (restoreFocus && triggerRef.current && typeof triggerRef.current.focus === 'function') {
      try { triggerRef.current.focus() } catch (e) { /* 触发按钮已卸载时忽略 */ }
    }
  }, [])

  const openMenu = useCallback(function () {
    const next = measure()
    if (next) setPos(next)
    setOpen(true)
  }, [measure])

  useEffect(function () {
    if (!open) return undefined
    const node = menuRef.current
    if (node) {
      if (!node.hasAttribute('popover')) node.setAttribute('popover', 'manual')
      if (typeof node.showPopover === 'function') {
        try { node.showPopover() } catch (e) { /* 不支持 popover 时退回固定定位 */ }
      }
    }
    function items() {
      const el = menuRef.current
      if (!el) return []
      return Array.from(el.querySelectorAll('[role="menuitem"]')).filter(function (item) {
        return !item.disabled && item.getClientRects().length > 0
      })
    }
    const list = items()
    if (list.length) {
      try { list[0].focus() } catch (e) { /* ignore */ }
    }
    function onPointerDown(ev) {
      const target = ev.target
      if (menuRef.current && menuRef.current.contains(target)) return
      if (triggerRef.current && triggerRef.current.contains(target)) return
      close(false)
    }
    function onKeyDown(ev) {
      if (ev.isComposing) return
      if (ev.key === 'Escape') {
        // 捕获阶段拦截，避免同一次 Esc 顺带关闭外层弹窗
        ev.preventDefault()
        ev.stopPropagation()
        close(true)
        return
      }
      if (ev.key === 'Tab') {
        ev.preventDefault()
        close(true)
        return
      }
      const current = items()
      if (!current.length) return
      const index = current.indexOf(document.activeElement)
      let next = -1
      if (ev.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % current.length
      else if (ev.key === 'ArrowUp') next = index <= 0 ? current.length - 1 : index - 1
      else if (ev.key === 'Home') next = 0
      else if (ev.key === 'End') next = current.length - 1
      if (next < 0) return
      ev.preventDefault()
      ev.stopPropagation()
      try { current[next].focus() } catch (e) { /* ignore */ }
    }
    function reposition() {
      const next = measure()
      if (next) setPos(next)
    }
    document.addEventListener('mousedown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return function () {
      document.removeEventListener('mousedown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
      const el = menuRef.current
      if (el && typeof el.hidePopover === 'function') {
        try { if (el.matches(':popover-open')) el.hidePopover() } catch (e) { /* ignore */ }
      }
    }
  }, [open, measure, close])

  return { open: open, pos: pos, triggerRef: triggerRef, menuRef: menuRef, openMenu: openMenu, close: close }
}

function HistoryCard(props) {
  const r = props.record
  const onReuse = props.onReuse
  const onFillChat = props.onFillChat
  const onOpenImage = props.onOpenImage
  const onOpenGallery = props.onOpenGallery
  const galleryItems = props.galleryItems
  const galleryIndex = typeof props.galleryIndex === 'number' ? props.galleryIndex : -1
  const onFavorite = props.onFavorite
  const onDelete = props.onDelete
  const onReuseParams = props.onReuseParams
  const onRetry = props.onRetry
  const onDownload = props.onDownload
  const onSaveAsset = props.onSaveAsset
  const onUseAsRoleRef = props.onUseAsRoleRef
  const onSetBaseline = props.onSetBaseline
  const onCompare = props.onCompare
  const onViewPrompt = props.onViewPrompt
  const onReview = props.onReview
  const onRetrySuggestion = props.onRetrySuggestion
  const onAnalyzeReference = props.onAnalyzeReference
  const onUndoOrganize = props.onUndoOrganize
  const onTraceSession = props.onTraceSession
  const compareSelected = !!props.compareSelected
  const isBest = !!props.isBest
  const isNew = !!props.isNew
  const busy = !!props.busy
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [thumbReady, setThumbReady] = useState(!!(r.org && r.org.thumb))
  const [menuId] = useState(function () { return 'iwb-result-menu-' + Math.random().toString(36).slice(2, 9) })
  const menu = useAnchoredMenu(function () { setDeleteArmed(false) })
  const path = r.files && r.files[0] ? historyImagePath(r.id, 0) : ''
  const done = r.status === 'done'
  const ok = done && path
  useEffect(function () {
    if (!ok || props.autoThumb === false || (r.org && r.org.thumb) || thumbReady) return undefined
    let alive = true
    ensureHistoryThumbnail(r).then(function (res) {
      if (alive && res && res.ok) setThumbReady(true)
    })
    return function () { alive = false }
  }, [ok, r.id, r.org && r.org.thumb, props.autoThumb, thumbReady])
  const displayPath = thumbReady ? historyThumbUrl(r.id) : path
  const analyzeRef = { type: 'history', historyId: r.id, index: 0, name: r.prompt || r.id, path: path }
  const usageLine = resultUsageText(r)
  const createdTime = formatTime(r.createdAt || r.updatedAt)
  const metaSubLine = [r.presetName, r.resolution, r.aspect].filter(Boolean).join(' · ')
  const unitCostText = recordUnitCostText(r)
  const durationValue = formatDurationMs(r.ms)
  const durationText = durationValue ? '耗时 ' + durationValue : ''
  const metaLine = [
    createdTime,
    r.presetName ? ' · ' + r.presetName : '',
    r.model ? ' · ' + r.model : '',
    r.resolution ? ' · ' + r.resolution : '',
    r.aspect ? ' · ' + r.aspect : '',
  ].join('')
  const detailTitle = [metaLine, unitCostText ? '单张费用 ' + unitCostText : '', usageLine].filter(Boolean).join(' · ')
  const roleGroups = roleUsageOfRecord(r)
  const roleUsage = roleUsageText(r)
  const review = r.review && typeof r.review === 'object' ? r.review : null
  const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null
  const isProblem = overall !== null && overall < 70
  const canRetrySuggestion = !!(review && review.suggestedPrompt && isProblem && onRetrySuggestion)
  const tags = Array.isArray(r.tags) ? r.tags.filter(Boolean).slice(0, 8) : []
  const org = r.org && typeof r.org === 'object' ? r.org : null
  const dupLabel = org && org.duplicateKind === 'exact' ? '重复图' : org && org.duplicateKind === 'similar' ? '近似图' : org && org.duplicateKind === 'request' ? '同参数重复' : ''
  const archivedLabel = org && org.archivedLibrary ? '已归档素材库' : ''
  const canUndoOrganize = !!(org && org.lastOpId && onUndoOrganize)
  function openPreview() {
    if (onOpenGallery && galleryIndex >= 0 && Array.isArray(galleryItems) && galleryItems.length) {
      onOpenGallery(galleryItems, galleryIndex, analyzeRef)
    } else if (onOpenImage) {
      onOpenImage(path, r.prompt || '', analyzeRef)
    }
  }
  if (props.compact) {
    const scoreText = overall !== null ? Math.round(overall) + ' 分' : ''
    const compactMeta = [r.aspect, r.resolution, scoreText].filter(Boolean)
    const compactWidth = ({ '16:9': 184, '3:2': 166, '4:3': 154, '1:1': 138, '3:4': 128, '2:3': 118, '9:16': 112 }[r.aspect] || 164)
    return h('article', { className: cx('iwb-result-compact', r.favorite && 'favorite', compareSelected && 'compare-selected', isNew && 'is-new'), style: { width: compactWidth + 'px' } }, [
      h('button', {
        key: 'media', type: 'button', className: 'iwb-result-compact-media',
        title: '查看大图', 'aria-label': '查看 ' + (r.prompt || '生成结果') + ' 大图', onClick: openPreview,
      }, ok
        ? h(Img, { path: displayPath, alt: r.prompt || '生成结果' })
        : h('div', { key: 'fail', className: 'iwb-result-fail' }, h(Icon, { name: 'photo', size: 18 }), h('span', null, r.status === 'failed' ? '生成失败' : r.status === 'cancelled' ? '已取消' : '无图片'))),
      h('div', { key: 'info', className: 'iwb-result-compact-info' }, [
        h('button', {
          key: 'title', type: 'button', className: 'iwb-result-compact-title',
          title: (r.prompt || '') + ' · 点击查看完整提示词',
          onClick: function () { if (onViewPrompt) onViewPrompt(r) },
        }, r.prompt || '（无提示词）'),
        compactMeta.length ? h('div', { key: 'meta', className: 'iwb-result-compact-meta' }, compactMeta.map(function (item, i) {
          return h('span', { key: item + ':' + i, className: scoreText && i === compactMeta.length - 1 ? 'is-score' : undefined }, item)
        })) : null,
      ]),
      h('div', { key: 'foot', className: 'iwb-result-compact-foot' }, [
        h('button', {
          key: 'fav', type: 'button', className: cx('iwb-result-foot-btn', r.favorite && 'is-on'),
          title: r.favorite ? '取消收藏' : '收藏这条记录', 'aria-label': r.favorite ? '取消收藏' : '收藏', 'aria-pressed': !!r.favorite,
          onClick: function () { if (onFavorite) onFavorite(r) },
        }, h(Icon, { name: 'star', size: 14 })),
        h('button', {
          key: 'compare', type: 'button', className: cx('iwb-result-foot-btn', compareSelected && 'is-on'),
          title: '加入 A/B 对比', 'aria-label': '加入 A/B 对比', 'aria-pressed': compareSelected,
          onClick: function () { if (onCompare) onCompare(r) },
        }, h(Icon, { name: 'columns', size: 14 })),
        h('button', {
          key: 'reuse', type: 'button', className: 'iwb-result-foot-reuse',
          title: '把提示词与参考图带回创作台复用', onClick: function () { if (onReuse) onReuse(r) },
        }, '复用'),
      ]),
    ])
  }
  function handleDeleteClick() {
    if (!deleteArmed) { setDeleteArmed(true); return }
    setDeleteArmed(false)
    menu.close(true)
    if (onDelete) onDelete(r)
  }
  /** 危险操作统一：先武装再确认；失焦或菜单关闭即撤销武装。 */
  function deleteButton(key, inMenu) {
    return h('button', {
      key: key, type: 'button', role: inMenu ? 'menuitem' : undefined,
      className: cx('iwb-btn tiny danger', deleteArmed && 'confirm'),
      title: deleteArmed ? '再点一次确认删除；删除后图片移入回收站' : '删除这条生成记录（需要再点一次确认）',
      onClick: handleDeleteClick,
      onBlur: function () { setDeleteArmed(false) },
    }, deleteArmed ? '确认删除' : '删除')
  }
  function menuButton(key, label, title, action, className) {
    return h('button', {
      key: key, type: 'button', role: 'menuitem',
      className: cx('iwb-btn tiny', className || ''),
      title: title,
      onClick: function () { menu.close(true); action() },
    }, label)
  }
  return h('div', { className: cx('iwb-result-card', r.favorite && 'favorite', compareSelected && 'compare-selected', isNew && 'is-new') }, [
    h('div', { key: 'media', className: 'iwb-result-media' },
      ok
        ? h(Img, { path: displayPath, alt: r.prompt || '生成结果', onClick: openPreview })
        : h('div', { className: 'iwb-result-fail' }, h(Icon, { name: ok ? 'image' : 'x', size: 20 }), h('span', null, r.status === 'failed' ? '生成失败' : r.status === 'cancelled' ? '已取消' : '无图片'))),
    h('div', { key: 'body', className: 'iwb-result-body' }, [
      h('div', { key: 'top', className: 'iwb-result-top' }, [
        h('button', {
          key: 'prompt', type: 'button', className: 'iwb-result-prompt iwb-result-prompt-btn',
          title: (r.prompt || '') + ' · 点击查看本次执行的完整提示词',
          onClick: function () { if (onViewPrompt) onViewPrompt(r) },
        }, r.prompt || '（无提示词）'),
        h('button', {
          key: 'fav', type: 'button', className: cx('iwb-result-fav', r.favorite && 'on'),
          title: r.favorite ? '取消收藏' : '收藏这条记录',
          'aria-label': r.favorite ? '取消收藏这条记录' : '收藏这条记录',
          onClick: function () { if (onFavorite) onFavorite(r) },
        }, r.favorite ? '★' : '☆'),
      ]),
      // 状态优先：错误或评图结论紧跟提示词
      r.status !== 'done' && r.error ? h('div', { key: 'err', className: 'iwb-result-error', title: r.error }, r.error) : null,
      review ? h('button', {
        key: 'review-line', type: 'button', className: cx('iwb-result-review', Number(review.overall) >= 85 ? 'good' : Number(review.overall) >= 70 ? 'warn' : 'bad'),
        title: '点击查看 AI 评图详情',
        onClick: function () { if (onReview) onReview(r) },
      }, [
        isBest ? h('span', { key: 'best', className: 'iwb-pill ok iwb-result-badge' }, '最佳') : null,
        isProblem ? h('span', { key: 'problem', className: 'iwb-pill lock iwb-result-badge' }, '问题图') : null,
        'AI 评图 ' + (review.overall ?? '-') + ' 分' + (Array.isArray(review.issues) && review.issues.length ? ' · ' + review.issues.length + ' 个问题' : ''),
      ]) : null,
      tags.length || dupLabel || archivedLabel ? h('div', { key: 'org', className: 'iwb-result-org' }, [
        dupLabel ? h('span', { key: 'dup', className: 'iwb-result-org-badge warn' }, dupLabel) : null,
        archivedLabel ? h('span', { key: 'lib', className: 'iwb-result-org-badge ok' }, archivedLabel) : null,
        ...tags.map(function (tag) { return h('span', { key: 'tag:' + tag, className: 'iwb-result-tag' }, tag) }),
      ].filter(Boolean)) : null,
      // 主操作
      h('div', { key: 'actions', className: 'iwb-result-actions' }, done ? [
        h('button', { key: 'reuse', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { onReuse(r) } }, '用于修改'),
        h('button', { key: 'review', type: 'button', className: 'iwb-btn tiny', title: '用 DSH 视觉模型评审这张图', onClick: function () { if (onReview) onReview(r) } }, 'AI 评图'),
        h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', title: '查看大图', onClick: openPreview }, '大图'),
      ] : [
        h('button', {
          key: 'retry', type: 'button', className: 'iwb-btn tiny primary', disabled: busy,
          title: '使用保存的原始提示词与参考图来源重新提交生成',
          onClick: function () { if (onRetry) onRetry(r) },
        }, '重试'),
        h('button', { key: 'params', type: 'button', className: 'iwb-btn tiny', title: '把提示词、模式、画幅和分辨率带回创作台', onClick: function () { if (onReuseParams) onReuseParams(r) } }, '复用参数'),
        deleteButton('del', false),
      ]),
      // 次级信息：时间 / 模型 / 规格 / 单张费用 / 耗时，完整内容在 title 里
      h('div', { key: 'meta', className: 'iwb-result-meta', title: detailTitle }, [
        createdTime ? h('span', { key: 'time', className: 'iwb-result-meta-time' }, createdTime) : null,
        unitCostText ? h('span', { key: 'cost', className: 'iwb-result-meta-cost' }, unitCostText) : null,
        r.model ? h('span', { key: 'model', className: 'iwb-result-meta-model', title: r.model }, r.model) : null,
        metaSubLine ? h('span', { key: 'sub', className: 'iwb-result-meta-sub' }, metaSubLine) : null,
        durationText ? h('span', { key: 'dur', className: 'iwb-result-meta-sub' }, durationText) : null,
      ].filter(Boolean)),
      roleUsage ? h('div', { key: 'roles', className: 'iwb-result-roles', title: roleUsage }, roleUsage) : null,
      done ? h('button', {
        key: 'more', ref: menu.triggerRef, type: 'button',
        className: cx('iwb-result-more-btn', menu.open && 'open'),
        'aria-haspopup': 'menu',
        'aria-expanded': menu.open,
        'aria-controls': menu.open ? menuId : undefined,
        title: '更多操作：带入对话、角色参考、对比、下载、删除等',
        onClick: function () { if (menu.open) menu.close(false); else menu.openMenu() },
      }, ['更多操作', h('span', { key: 'c', className: 'iwb-result-more-caret', 'aria-hidden': true }, '▾')]) : null,
      done && menu.open ? h('div', {
        key: 'menu', ref: menu.menuRef, id: menuId, role: 'menu', 'aria-label': '更多操作',
        popover: 'manual', className: 'iwb-result-more-menu',
        style: menu.pos ? Object.assign({
          left: menu.pos.left + 'px',
          width: menu.pos.width + 'px',
        }, menu.pos.top != null ? { top: menu.pos.top + 'px' } : { bottom: menu.pos.bottom + 'px' }) : undefined,
      }, [
        menuButton('fill', '带入对话', '把结果图与提示词带入对话输入框', function () { onFillChat(r) }),
        menuButton('role-ref', '角色参考', '设为角色库中某个角色的参考图', function () { if (onUseAsRoleRef) onUseAsRoleRef(r) }),
        roleGroups.length && onSetBaseline ? menuButton('baseline', '设为基准', '把这张结果设为本次所用角色的新基准 / 主参考', function () { onSetBaseline(r) }) : null,
        canRetrySuggestion ? menuButton('retry-suggest', '按建议重跑', '使用 AI 评图建议的提示词重新生成 1 张图片（会先弹出确认）', function () { onRetrySuggestion(r, review.suggestedPrompt) }) : null,
        onAnalyzeReference ? menuButton('analyze', 'AI 理解', '用 DSH 视觉模型理解这张结果图', function () { onAnalyzeReference(analyzeRef) }) : null,
        onTraceSession ? menuButton('trace', '追溯对话', '查看这张结果对应的 DSH 会话中的提示词决策过程', function () { onTraceSession(r) }) : null,
        menuButton('compare', compareSelected ? '已选 A' : '对比', compareSelected ? '取消对比选择' : '选择两条结果进行 A/B 对比', function () { if (onCompare) onCompare(r) }, compareSelected ? 'active' : ''),
        menuButton('params', '复用参数', '把提示词、模式、画幅和分辨率带回创作台', function () { if (onReuseParams) onReuseParams(r) }),
        menuButton('download', '下载', '下载原图到本机', function () { if (onDownload) onDownload(r) }),
        menuButton('asset', '存素材', '保存到本地素材库', function () { if (onSaveAsset) onSaveAsset(r) }),
        canUndoOrganize ? menuButton('undo-org', '撤销自动整理', '撤销这张结果最近一次自动整理（标签 / 收藏 / 定稿 / 归档）', function () { onUndoOrganize(r) }) : null,
        deleteButton('del', true),
      ]) : null,
    ]),
  ])
}

const HistoryCardMemo = React.memo(HistoryCard)

function ResultsPanel(props) {
  const history = props.history
  const job = props.job
  const onReuse = props.onReuse
  const onFillChat = props.onFillChat
  const onOpenImage = props.onOpenImage
  const onOpenGallery = props.onOpenGallery
  const onFavorite = props.onFavorite
  const onDelete = props.onDelete
  const onReuseParams = props.onReuseParams
  const onRetry = props.onRetry
  const onDownload = props.onDownload
  const onSaveAsset = props.onSaveAsset
  const onUseAsRoleRef = props.onUseAsRoleRef
  const onSetBaseline = props.onSetBaseline
  const onCompare = props.onCompare
  const onViewPrompt = props.onViewPrompt
  const onReview = props.onReview
  const onRetrySuggestion = props.onRetrySuggestion
  const autoThumb = props.autoThumb !== false
  const embedded = !!props.embedded
  const collapsible = !!props.collapsible && !embedded
  const onBatchReview = props.onBatchReview
  const compareAId = props.compareAId || ''
  const compact = !!props.compact
  const minimalTools = !!props.minimalTools
  const busy = !!props.busy
  const refresh = props.onRefresh
  const loading = props.loading
  const onLoadMore = props.onLoadMore
  const hasMore = !!props.hasMore
  const loadingMore = !!props.loadingMore
  const total = props.total || 0
  const query = props.query || ''
  const favoriteOnly = !!props.favoriteOnly
  const activeItems = (job && job.status === 'running' && job.items) ? job.items : []
  const list = useMemo(function () {
    return (history || []).filter(function (r) { return r && r.id && ['done', 'failed', 'cancelled'].indexOf(r.status) >= 0 })
  }, [history])
  const gallery = useMemo(function () {
    const items = []
    const firstIndex = new Map()
    list.forEach(function (r) {
      if (!r || r.status !== 'done' || !Array.isArray(r.files)) return
      const prompt = r.prompt || ''
      const count = r.files.length
      let first = -1
      for (let i = 0; i < count; i++) {
        if (!r.files[i]) continue
        const path = historyImagePath(r.id, i)
        if (first < 0) first = items.length
        items.push({
          path: path,
          caption: count > 1 ? (prompt ? prompt + ' · 第 ' + (i + 1) + '/' + count + ' 张' : '第 ' + (i + 1) + '/' + count + ' 张') : prompt,
          thumb: i === 0 ? historyThumbUrl(r.id) : '',
          ref: { type: 'history', historyId: r.id, index: i, name: prompt || r.id, path: path },
        })
      }
      if (first >= 0) firstIndex.set(r.id, first)
    })
    return { items: items, firstIndex: firstIndex }
  }, [list])
  const bestId = useMemo(function () {
    const reviewed = list.filter(function (r) { return r.review && Number.isFinite(Number(r.review.overall)) })
    if (reviewed.length < 2) return ''
    const best = reviewed.reduce(function (acc, r) { return Number(r.review.overall) > Number(acc.review.overall) ? r : acc }, reviewed[0])
    return best ? best.id : ''
  }, [list])
  const [undoingId, setUndoingId] = useState('')
  const [traceState, setTraceState] = useState(null)
  const [rowEdges, setRowEdges] = useState({ left: false, right: false })
  const [newResultId, setNewResultId] = useState('')
  const initialPreference = useRef(collapsible ? readResultsCollapsedPreference() : null)
  const [collapsed, setCollapsed] = useState(collapsible ? readResultsCollapsed : false)
  const hasUserPreferenceRef = useRef(initialPreference.current !== null)
  const [pendingNew, setPendingNew] = useState(false)
  const traceDialogRef = useRef(null)
  const rowRef = useRef(null)
  const topId = list[0] && list[0].id ? list[0].id : ''
  const topIdRef = useRef(topId)
  const topIdReadyRef = useRef(false)
  useEffect(function () {
    if (!topId) return undefined
    if (!topIdReadyRef.current) {
      topIdReadyRef.current = true
      topIdRef.current = topId
      if (!hasUserPreferenceRef.current) setCollapsed(false)
      return undefined
    }
    const previous = topIdRef.current
    topIdRef.current = topId
    if (!previous || previous === topId || query || favoriteOnly) return undefined
    setNewResultId(topId)
    if (collapsed) {
      if (!hasUserPreferenceRef.current) setCollapsed(false)
      else setPendingNew(true)
    }
    const timer = setTimeout(function () {
      setNewResultId(function (cur) { return cur === topId ? '' : cur })
    }, 720)
    return function () { clearTimeout(timer) }
  }, [topId, query, favoriteOnly, collapsed])
  useEffect(function () {
    if (!collapsible || !hasUserPreferenceRef.current) return
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(RESULTS_COLLAPSED_KEY, collapsed ? '1' : '0') } catch (e) { /* ignore */ }
  }, [collapsible, collapsed])
  useEffect(function () {
    if (!collapsed) setPendingNew(false)
  }, [collapsed])
  useDialogA11y(!!traceState, function () { setTraceState(null) }, traceDialogRef)
  function updateRowEdges() {
    const el = rowRef.current
    if (!el) return
    const left = el.scrollLeft > 4
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setRowEdges(function (prev) {
      return prev.left === left && prev.right === right ? prev : { left: left, right: right }
    })
  }
  useEffect(function () {
    updateRowEdges()
    const el = rowRef.current
    if (!el) return undefined
    let observer = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateRowEdges)
      observer.observe(el)
    }
    window.addEventListener('resize', updateRowEdges)
    return function () {
      if (observer) observer.disconnect()
      window.removeEventListener('resize', updateRowEdges)
    }
  }, [list.length, loading, loadingMore, job && job.status])
  function scrollRow(direction) {
    const el = rowRef.current
    if (!el) return
    el.scrollBy({ left: direction * Math.max(260, el.clientWidth * 0.75), behavior: 'smooth' })
  }
  function openSessionTrace(record) {
    if (!record || !record.id) return
    setTraceState({ record: record, loading: true, error: '', data: null })
    apiPost('/sessions/trace', { historyId: record.id }).then(function (data) {
      setTraceState(function (prev) {
        if (!prev || prev.record.id !== record.id) return prev
        return { record: record, loading: false, error: '', data: data }
      })
    }).catch(function (e) {
      setTraceState(function (prev) {
        if (!prev || prev.record.id !== record.id) return prev
        return { record: record, loading: false, error: String((e && e.message) || e), data: null }
      })
    })
  }
  function undoOrganizeOf(record) {
    if (!record || !record.id || undoingId) return
    setUndoingId(record.id)
    apiPost('/history/' + encodeURIComponent(record.id) + '/undo-organize', {}).then(function () {
      if (refresh) refresh()
    }).catch(function () { /* 刷新后可看到最新状态 */ }).finally(function () { setUndoingId('') })
  }

  const isRunning = !!(job && (job.status === 'running' || job.status === 'submitting'))
  const countText = list.length
    ? (compact ? list.length + ' 条可用' : '最近 ' + list.length + ' 条' + (total ? ' / 共 ' + total + ' 条' : ''))
    : (loading ? '读取中…' : '暂无记录')
  const latestTime = list[0] ? formatTime(list[0].createdAt || list[0].updatedAt) : ''
  const toggleButton = collapsible ? h('button', {
    key: 'toggle', type: 'button',
    className: 'iwb-results-toggle',
    'aria-expanded': !collapsed,
    title: collapsed ? '展开展示生成结果' : '收起生成结果，给创作区留出空间',
    onClick: function () {
      hasUserPreferenceRef.current = true
      setCollapsed(function (v) { return !v })
    },
  }, compact ? h(Icon, { key: 'i', name: 'chevronDown', size: 13 }) : [h(Icon, { key: 'i', name: 'chevronRight', size: 12 }), collapsed ? '展开' : '收起']) : null
  return h('section', { className: cx('iwb-results', embedded && 'iwb-results-embedded', collapsible && 'iwb-results-collapsible', collapsed && 'is-collapsed') }, [
    h('div', { key: 'bar', className: 'iwb-results-bar' }, [
      h('div', { key: 'l', className: 'iwb-row iwb-results-title' }, [
        h('span', { key: 't', className: 'iwb-section-title' }, embedded ? '全部生成结果' : '最近结果'),
        h('span', { key: 'c', className: 'iwb-section-sub' }, countText),
        collapsed && isRunning ? h('span', { key: 'run', className: 'iwb-results-running' }, [
          h('span', { key: 's', className: 'iwb-spinner' }),
          (job && job.stage) || '生成中…',
        ]) : null,
        collapsed && pendingNew ? h('span', { key: 'new', className: 'iwb-pill ok iwb-results-new-dot' }, '有新结果') : null,
        collapsed && !pendingNew && !isRunning && latestTime ? h('span', { key: 'latest', className: 'iwb-results-latest' }, '最新 ' + latestTime) : null,
      ]),
      collapsed
        ? h('div', { key: 'tools', className: 'iwb-history-tools iwb-history-tools-collapsed' }, [toggleButton])
        : h('div', { key: 'tools', className: 'iwb-history-tools' }, [
          h(SearchInput, {
            key: 'q', className: 'iwb-history-search', value: query,
            placeholder: compact ? '搜索提示词或标题' : (minimalTools ? '搜索提示词、标签、来源或错误' : '搜索历史提示词 / 标签 / 模型 / 错误'),
            onChange: function (e) { if (props.onQueryChange) props.onQueryChange(e.target.value) },
            onClear: function () { if (props.onQueryChange) props.onQueryChange('') },
          }),
          !minimalTools ? h('button', {
            key: 'fav', type: 'button', className: cx('iwb-chip', favoriteOnly && 'active'),
            'aria-pressed': favoriteOnly,
            title: '只显示收藏的生成记录',
            onClick: function () { if (props.onFavoriteOnlyChange) props.onFavoriteOnlyChange(!favoriteOnly) },
          }, [h('span', { key: 'i', className: 'iwb-hico' }, h(Icon, { name: 'star', size: 12 })), '仅收藏']) : null,
          !compact && !minimalTools ? h('button', {
            key: 'r', type: 'button',
            className: cx('iwb-btn tiny iwb-results-refresh'),
            onClick: refresh, disabled: loading,
            title: loading ? '刷新中…' : '刷新历史', 'aria-label': '刷新历史',
          }, [
            h(Icon, { key: 'i', name: 'refresh', size: 12, className: loading ? 'iwb-spinning' : undefined }), '刷新',
          ]) : null,
          !compact && !minimalTools && onBatchReview ? h('button', {
            key: 'batch-review', type: 'button', className: 'iwb-btn tiny',
            disabled: !list.some(function (r) { return r.status === 'done' }),
            title: '批量评审当前列表里的完成结果（已有评图的记录会跳过）',
            'aria-label': '批量评图',
            onClick: function () { onBatchReview(list.filter(function (r) { return r.status === 'done' })) },
          }, '批量评图') : null,
          props.onCompare || props.compareAId ? h('button', {
            key: 'compare-hdr', type: 'button',
            className: cx('iwb-btn tiny iwb-compare-hdr', props.compareAId && 'active'),
            disabled: !props.compareAId,
            title: props.compareBId ? 'A/B 对比已打开' : props.compareAId ? '点击取消对比选择' : '在结果卡片「更多操作」里选择两条结果进行 A/B 对比',
            onClick: function () { if (props.compareAId && props.onClearCompare) props.onClearCompare() },
          }, [h(Icon, { key: 'i', name: 'columns', size: 12 }), '对比 ' + (props.compareAId ? (props.compareBId ? 2 : 1) : 0) + ' / 2']) : null,
          toggleButton,
        ]),
    ]),
    !collapsed && activeItems.length > 0 ? h('div', { key: 'live', className: 'iwb-live-row' }, activeItems.map(function (it) {
      return h('div', { key: it.index, className: 'iwb-live-card' }, [
        it.status === 'done' && it.filePath
          ? h(Img, { key: 'im', path: it.filePath, alt: '生成中', onClick: function () { onOpenImage(it.filePath, '') } })
          : h('div', { key: 'ph', className: 'iwb-live-ph' }, [
            it.status === 'failed' || it.status === 'cancelled' ? h(Icon, { key: 'i', name: 'x', size: 16 }) : h('span', { key: 's', className: 'iwb-spinner' }),
            h('span', { key: 't' }, it.status === 'queued' ? '排队中' : it.status === 'running' ? '生成中' : it.status === 'failed' ? '失败' : '已取消'),
          ]),
        it.error ? h('div', { key: 'e', className: 'iwb-live-err' }, it.error) : null,
      ])
    })) : null,
    !collapsed ? h('div', { key: 'list-wrap', className: cx('iwb-history-row-wrap', rowEdges.left && 'has-left', rowEdges.right && 'has-right') }, [
      h('div', { key: 'list', ref: rowRef, className: 'iwb-history-row', onScroll: updateRowEdges },
        loading && list.length === 0
          ? [0, 1, 2].map(function (i) {
            return h('div', { key: 'sk-' + i, className: 'iwb-result-card iwb-result-card-skeleton' }, [
              h('div', { key: 'm', className: 'iwb-result-media iwb-result-skeleton-media' }),
              h('div', { key: 'b', className: 'iwb-result-body', style: { gap: '8px', paddingTop: '12px' } }, [
                h('div', { key: 'l1', className: 'iwb-result-skeleton-line w70' }),
                h('div', { key: 'l2', className: 'iwb-result-skeleton-line w50' }),
                h('div', { key: 'l3', className: 'iwb-result-skeleton-line w35' }),
              ]),
            ])
          })
          : list.length === 0
            ? h('div', { className: 'iwb-empty' }, (query || favoriteOnly) ? '没有匹配的生成记录。' : '还没有生成记录，填写描述后生成第一张图吧。')
            : list.map(function (r) {
              return h(HistoryCardMemo, {
                key: r.id, record: r, onReuse: onReuse, onFillChat: onFillChat, onOpenImage: onOpenImage,
                onOpenGallery: onOpenGallery, galleryItems: gallery.items, galleryIndex: gallery.firstIndex.get(r.id),
                onFavorite: onFavorite, onDelete: onDelete, onReuseParams: onReuseParams,
                onRetry: onRetry, busy: busy,
                onDownload: onDownload, onSaveAsset: onSaveAsset, onUseAsRoleRef: onUseAsRoleRef,
                onSetBaseline: onSetBaseline,
                 onCompare: onCompare, onViewPrompt: onViewPrompt, onReview: onReview, onRetrySuggestion: onRetrySuggestion, onAnalyzeReference: props.onAnalyzeReference, compareSelected: compareAId === r.id || (props.compareBId || '') === r.id,
                 isBest: bestId === r.id, isNew: newResultId === r.id, onUndoOrganize: undoOrganizeOf, autoThumb: autoThumb, onTraceSession: openSessionTrace,
                 compact: compact,
              })
            }),
      ),
      rowEdges.left ? h('button', { key: 'prev', type: 'button', className: 'iwb-history-row-scroll prev', 'aria-label': '向左查看更早的结果', title: '向左查看', onClick: function () { scrollRow(-1) } }, '‹') : null,
      rowEdges.right ? h('button', { key: 'next', type: 'button', className: 'iwb-history-row-scroll next', 'aria-label': '向右查看更多结果', title: '向右查看', onClick: function () { scrollRow(1) } }, '›') : null,
    ]) : null,
    !collapsed && hasMore ? h('div', { key: 'more', className: 'iwb-history-more' }, [
      h('button', { key: 'b', type: 'button', className: 'iwb-btn small', disabled: loadingMore, onClick: onLoadMore }, loadingMore ? '加载中…' : '加载更多历史'),
    ]) : null,
    traceState ? h('div', {
      key: 'trace-modal', className: 'iwb-modal-overlay',
      onMouseDown: function (e) { if (e.target === e.currentTarget) setTraceState(null) },
    }, h('div', {
      className: 'iwb-modal iwb-session-trace-modal', ref: traceDialogRef, tabIndex: -1,
      role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-session-trace-title',
    }, [
      h('div', { key: 'head', className: 'iwb-modal-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', id: 'iwb-session-trace-title', className: 'iwb-modal-title' }, '追溯对话'),
          h('div', { key: 'b', className: 'iwb-modal-sub' }, traceState.record.prompt || traceState.record.id),
        ]),
        h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭追溯对话', onClick: function () { setTraceState(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
      ]),
      h('div', { key: 'body', className: 'iwb-modal-body iwb-session-trace-body' }, [
        traceState.loading ? h('div', { key: 'loading', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取会话记录…'])
          : traceState.error ? h('div', { key: 'err', className: 'iwb-validation' }, traceState.error)
            : traceState.data ? [
              traceState.data.session ? h('div', { key: 'session', className: 'iwb-session-trace-meta' }, [
                h('strong', { key: 't' }, traceState.data.session.title || traceState.data.session.id),
                traceState.data.session.cwd ? h('span', { key: 'c' }, traceState.data.session.cwd) : null,
              ].filter(Boolean)) : null,
              traceState.data.message ? h('div', { key: 'msg', className: 'iwb-settings-hint' }, traceState.data.message) : null,
              (traceState.data.matches && traceState.data.matches.length ? traceState.data.matches : (traceState.data.events || [])).map(function (ev, i) {
                return h('div', { key: 'ev:' + i, className: 'iwb-session-trace-event' }, [
                  h('div', { key: 'meta', className: 'iwb-session-trace-event-meta' }, [
                    ev.type || '', ev.seq !== undefined ? '#' + ev.seq : '', ev.time ? String(ev.time).slice(0, 19).replace('T', ' ') : '',
                  ].filter(Boolean).join(' · ')),
                  h('pre', { key: 'text', className: 'iwb-session-trace-text' }, ev.text || ''),
                ])
              }),
            ] : null,
      ]),
      h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
        traceState.data && traceState.data.reuse && traceState.data.reuse.prompt && onReuseParams ? h('button', {
          key: 'use', type: 'button', className: 'iwb-btn primary',
          onClick: function () { const reuse = traceState.data.reuse; setTraceState(null); onReuseParams(reuse) },
        }, '带入提示词') : null,
        h('button', { key: 'close', type: 'button', className: 'iwb-btn', onClick: function () { setTraceState(null) } }, '关闭'),
      ]),
    ])) : null,
  ])
}

function HistoryModal(props) {
  const open = !!props.open
  const dialogRef = useRef(null)
  const [histFilter, setHistFilter] = useState('all')
  const [statusRows, setStatusRows] = useState(null)
  const [counts, setCounts] = useState({ all: Number(props.total) || 0, fav: 0, done: 0, failed: 0, cancelled: 0 })
  useDialogA11y(open, function () { if (props.onClose) props.onClose() }, dialogRef)
  useEffect(function () { if (open) { setHistFilter('all'); setStatusRows(null) } }, [open])
  useEffect(function () {
    if (!open) return undefined
    let alive = true
    Promise.all([
      apiGet('/history?limit=1&favorite=1').catch(function () { return null }),
      apiGet('/history?limit=1&status=done').catch(function () { return null }),
      apiGet('/history?limit=1&status=failed').catch(function () { return null }),
      apiGet('/history?limit=1&status=cancelled').catch(function () { return null }),
    ]).then(function (rows) {
      if (!alive) return
      setCounts(function (prev) {
        return {
          all: Number(props.total) || prev.all,
          fav: rows[0] && Number.isFinite(Number(rows[0].total)) ? Number(rows[0].total) : prev.fav,
          done: rows[1] && Number.isFinite(Number(rows[1].total)) ? Number(rows[1].total) : prev.done,
          failed: rows[2] && Number.isFinite(Number(rows[2].total)) ? Number(rows[2].total) : prev.failed,
          cancelled: rows[3] && Number.isFinite(Number(rows[3].total)) ? Number(rows[3].total) : prev.cancelled,
        }
      })
    })
    return function () { alive = false }
  }, [open, props.total])
  useEffect(function () {
    if (!open || histFilter === 'all') { setStatusRows(null); return undefined }
    let alive = true
    let url = '/history?limit=200&offset=0'
    if (props.query) url += '&query=' + encodeURIComponent(String(props.query))
    if (histFilter === 'fav') url += '&favorite=1'
    else url += '&status=' + encodeURIComponent(histFilter)
    apiGet(url).then(function (r) {
      if (!alive) return
      const items = (r && r.items) || []
      // 收藏筛选仍可能包含任意状态，结果区只显示有可预览图片或失败信息的记录
      setStatusRows(items)
    }).catch(function () { if (alive) setStatusRows([]) })
    return function () { alive = false }
  }, [open, histFilter, props.query])
  if (!open) return null
  const total = Number(props.total) || 0
  const allItems = Array.isArray(props.history) ? props.history.filter(function (r) { return r && r.id }) : []
  const histFilters = [
    ['all', '全部结果'],
    ['fav', '收藏'],
    ['done', '成功'],
    ['failed', '失败'],
    ['cancelled', '已取消'],
  ]
  const localFiltered = histFilter === 'all'
    ? allItems
    : (histFilter === 'fav'
      ? allItems.filter(function (r) { return r.favorite })
      : allItems.filter(function (r) { return r.status === histFilter }))
  const filteredHistory = histFilter === 'all' ? allItems : (statusRows || localFiltered)
  function closeThen(fn) {
    return function () {
      if (typeof fn === 'function') fn.apply(null, arguments)
      if (props.onClose) props.onClose()
    }
  }
  return h('div', {
    className: 'iwb-modal-overlay iwb-history-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-history-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-history-modal-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-history-modal-title', className: 'iwb-modal-title' }, '生成历史'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '全局共享' + (total ? ' · 共 ' + total + ' 条' : '') + ' · 图片创作 / 项目 / 角色库生成的结果都会汇总到这里'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭生成历史', title: '关闭', onClick: props.onClose }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-history-modal-body' },
      h('div', { key: 'layout', className: 'iwb-history-layout' }, [
        h('aside', { key: 'side', className: 'iwb-history-side' }, [
          h('div', { key: 'scroll', className: 'iwb-history-side-scroll' }, [
            h('div', { key: 'title', className: 'iwb-history-heading' }, '结果'),
            h('div', { key: 'nav', className: 'iwb-history-filters', role: 'group', 'aria-label': '历史状态筛选' }, histFilters.map(function (f) {
              return h('button', {
                key: f[0], type: 'button',
                className: cx('iwb-history-filter', histFilter === f[0] && 'active'),
                'aria-pressed': histFilter === f[0],
                onClick: function () { setHistFilter(f[0]) },
              }, [
                h('span', { key: 'l' }, f[1]),
                h('span', { key: 'c', className: 'iwb-history-count' }, String(f[0] === 'all' ? Math.max(counts.all || 0, counts.done + counts.failed + counts.cancelled) : (counts[f[0]] || 0))),
              ])
            })),
            h('div', { key: 'note', className: 'iwb-history-side-note' }, '这里同时保存任务失败与取消记录，它们不会产生可预览的图片。复用参数不会提交生成。'),
          ]),
        ]),
        h('div', { key: 'main', className: 'iwb-history-main' },
          h(ResultsPanel, Object.assign({}, props, {
            history: filteredHistory,
            embedded: true,
            collapsible: false,
            minimalTools: true,
            favoriteOnly: false,
            onFavoriteOnlyChange: function () {},
            onReuse: closeThen(props.onReuse),
            onReuseParams: closeThen(props.onReuseParams),
            onFillChat: closeThen(props.onFillChat),
          }))),
      ])),
  ]))
}

export { HistoryCard, HistoryCardMemo, ResultsPanel, HistoryModal }
