// 生成结果与历史列表。
import { apiGet, apiPost, cx } from '../shared/api.js'
import { formatDurationMs, formatTime, imageSizeText, recordUnitCostText, resultUsageText, roleUsageOfRecord, roleUsageText } from '../shared/format.js'
import { ensureHistoryThumbnail, historyThumbUrl } from '../shared/organize.js'
import { historyImagePath } from '../shared/paths.js'
import { threadView } from '../shared/history-thread.js'
import { ResultsRefsRow } from '../shared/ResultsRefsRow.js'
import { React, h, useCallback, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { taskItemStatusLabel, taskStatusInfo } from '../shared/studio-model.js'
import { Icon, Img, SearchInput, useDialogA11y, useInView } from '../shared/ui.js'

const RESULTS_COLLAPSED_KEY = 'dsh-iwb:results-collapsed:v2'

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

// 预览使用现有缩略图。延迟挂载，快速划过胶片时不额外加载图片。
function FilmPreview({ anchor, path, label }) {
  const node = useRef(null)
  useEffect(() => {
    const popup = node.current
    if (!popup?.showPopover || !anchor.isConnected) return
    const rect = anchor.getBoundingClientRect()
    const width = Math.min(280, window.innerWidth - 24)
    popup.style.width = width + 'px'
    popup.style.left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + (rect.width - width) / 2)) + 'px'
    popup.style.bottom = Math.max(12, window.innerHeight - rect.top + 8) + 'px'
    popup.showPopover()
    const hide = () => popup.hidePopover()
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [anchor])
  return h('div', { className: 'iwb-film-preview', popover: 'manual', ref: node, 'aria-hidden': true }, [
    h(Img, { key: 'photo', path, alt: '' }),
    h('span', { key: 'label' }, label),
  ])
}

function HistoryCard(props) {
  const r = props.record
  const onReuse = props.onReuse
  const onOpenImage = props.onOpenImage
  const onOpenGallery = props.onOpenGallery
  const galleryItems = props.galleryItems
  const galleryIndex = typeof props.galleryIndex === 'number' ? props.galleryIndex : -1
  const onFavorite = props.onFavorite
  const onDelete = props.onDelete
  const onReuseParams = props.onReuseParams
  const onRetry = props.onRetry
  const onRegenerate = props.onRegenerate
  const onRetryDownload = props.onRetryDownload
  const threadInfo = props.threadInfo || null
  const onToggleThread = props.onToggleThread
  const onCompare = props.onCompare
  const onViewPrompt = props.onViewPrompt
  const onReview = props.onReview
  const compareSelected = !!props.compareSelected
  const compareLabel = props.compareLabel || (compareSelected ? 'A' : '')
  const isBest = !!props.isBest
  const isNew = !!props.isNew
  const busy = !!props.busy
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [previewAnchor, setPreviewAnchor] = useState(null)
  const [cardRef, cardNear] = useInView('160px 320px')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  function dismissPreview() {
    clearTimeout(timer.current)
    setPreviewAnchor(null)
  }
  const [thumbReady, setThumbReady] = useState(!!(r.org && r.org.thumb))
  const path = r.files && r.files[0] ? historyImagePath(r.id, 0) : ''
  const done = r.status === 'done'
  const ok = done && path
  useEffect(function () {
    if (!ok || !cardNear || props.autoThumb === false || (r.org && r.org.thumb) || thumbReady) return undefined
    let alive = true
    ensureHistoryThumbnail(r).then(function (res) {
      if (alive && res && res.ok) setThumbReady(true)
    })
    return function () { alive = false }
  }, [ok, cardNear, r.id, r.org && r.org.thumb, props.autoThumb, thumbReady])
  const displayPath = thumbReady ? historyThumbUrl(r.id) : path
  const analyzeRef = { type: 'history', historyId: r.id, index: 0, name: r.prompt || r.id, path: path }
  const usageLine = resultUsageText(r)
  const createdTime = formatTime(r.createdAt || r.updatedAt)
  const metaSubLine = [
    r.presetName,
    r.resolution,
    r.aspect,
    threadInfo && threadInfo.count > 1 ? 'v' + threadInfo.version + '/' + threadInfo.count : (r.parentHistoryId ? '续改' : ''),
  ].filter(Boolean).join(' · ')
  const unitCostText = recordUnitCostText(r)
  const durationValue = formatDurationMs(r.ms)
  const durationText = durationValue ? '耗时 ' + durationValue : ''
  const actualSizeText = imageSizeText(r)
  const canRetryDownload = !done && r.downloadFailed === true && !!r.remoteUrl && typeof onRetryDownload === 'function'
  const metaLine = [
    createdTime,
    r.presetName ? ' · ' + r.presetName : '',
    r.model ? ' · ' + r.model : '',
    r.resolution ? ' · ' + r.resolution : '',
    r.aspect ? ' · ' + r.aspect : '',
  ].join('')
  const detailTitle = [metaLine, actualSizeText ? '实际像素 ' + actualSizeText : '', unitCostText ? '单张费用 ' + unitCostText : '', usageLine].filter(Boolean).join(' · ')
  const roleUsage = roleUsageText(r)
  const review = r.review && typeof r.review === 'object' ? r.review : null
  const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null
  const isProblem = overall !== null && overall < 70
  const tags = Array.isArray(r.tags) ? r.tags.filter(Boolean).slice(0, 8) : []
  const org = r.org && typeof r.org === 'object' ? r.org : null
  const dupLabel = org && org.duplicateKind === 'exact' ? '重复图' : org && org.duplicateKind === 'similar' ? '近似图' : org && org.duplicateKind === 'request' ? '同参数重复' : ''
  const archivedLabel = org && org.archivedLibrary ? '已归档素材库' : ''
  function openPreview() {
    if (onOpenGallery && galleryIndex >= 0 && Array.isArray(galleryItems) && galleryItems.length) {
      onOpenGallery(galleryItems, galleryIndex, analyzeRef)
    } else if (onOpenImage) {
      onOpenImage(path, r.prompt || '', analyzeRef)
    }
  }
  if (props.compact) {
    const scoreText = overall !== null ? Math.round(overall) + ' 分' : ''
    const compactMeta = [r.aspect, r.resolution, actualSizeText, r.parentHistoryId ? '续改' : '', scoreText].filter(Boolean)
    const compactWidth = ({ '16:9': 184, '3:2': 166, '4:3': 154, '1:1': 138, '3:4': 128, '2:3': 118, '9:16': 112 }[r.aspect] || 164)
    const compactRatio = ({ '16:9': 16 / 9, '3:2': 3 / 2, '4:3': 4 / 3, '1:1': 1, '3:4': 3 / 4, '2:3': 2 / 3, '9:16': 9 / 16 }[r.aspect] || 1)
    return h('article', {
      ref: cardRef,
      className: cx('iwb-result-compact', props.current && 'is-current', r.favorite && 'favorite', compareSelected && 'compare-selected', isNew && 'is-new'),
      style: { '--iwb-result-width': compactWidth + 'px', '--iwb-result-ratio': String(compactRatio) },
      'data-result-id': r.id,
    }, [
      props.index ? h('span', { key: 'idx', className: 'iwb-result-compact-index', 'aria-hidden': true }, String(props.index).padStart(2, '0')) : null,
      h('button', {
        key: 'media', type: 'button', className: 'iwb-result-compact-media',
        title: props.filmstrip ? undefined : '点击查看大图',
        onPointerEnter: e => {
          const anchor = e.currentTarget
          if (!ok || !props.filmstrip || props.current || e.pointerType !== 'mouse' || !anchor.showPopover) return
          clearTimeout(timer.current)
          timer.current = setTimeout(() => setPreviewAnchor(anchor), 420)
        },
        onPointerLeave: dismissPreview,
        onPointerDown: dismissPreview,
        'aria-current': props.current ? 'true' : undefined,
        'aria-label': (props.onSelectResult && !props.current ? '在画布查看：' : '查看大图：') + (r.prompt || '生成结果'),
        onClick: ok && props.onSelectResult && !props.current ? () => props.onSelectResult(r.id) : openPreview,
      }, ok
        ? h(Img, { path: displayPath, alt: r.prompt || '生成结果' })
        : h('div', { key: 'fail', className: 'iwb-result-fail' }, h(Icon, { name: 'photo', size: 18 }), h('span', null, r.status === 'failed' ? '生成失败' : r.status === 'cancelled' ? '已取消' : '无图片'))),
      previewAnchor && !props.current ? h(FilmPreview, { key: 'preview', anchor: previewAnchor, path: displayPath, label: [createdTime, ...compactMeta].filter(Boolean).join(' · ') }) : null,
      h('div', { key: 'info', className: 'iwb-result-compact-info' }, [
        h('button', {
          key: 'title', type: 'button', className: 'iwb-result-compact-title',
          title: (r.prompt || '') + ' · 点击查看完整提示词', 'aria-label': '查看完整提示词',
          onClick: function () { if (onViewPrompt) onViewPrompt(r) },
        }, props.filmstrip ? h(Icon, { name: 'eye', size: 14 }) : r.prompt || '（无提示词）'),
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
        done && typeof onRegenerate === 'function' ? h('button', {
          key: 'regenerate', type: 'button', className: 'iwb-result-foot-btn',
          title: '按这条结果的参数重新生成 1 张（会先确认，可能产生费用；原结果保留在版本链中）',
          'aria-label': '重新生成', onClick: function () { onRegenerate(r) },
        }, h(Icon, { name: 'refresh', size: 14 })) : null,
        h('button', {
          key: 'compare', type: 'button', className: cx('iwb-result-foot-btn', compareSelected && 'is-on'),
          title: compareLabel ? '当前对比选中 ' + compareLabel + '，点击取消' : '加入 A/B 对比', 'aria-label': compareLabel ? '取消对比选中 ' + compareLabel : '加入 A/B 对比', 'aria-pressed': compareSelected,
          onClick: function () { if (onCompare) onCompare(r) },
        }, compareLabel || h(Icon, { name: 'columns', size: 14 })),
        h('button', {
          key: 'reuse', type: 'button', className: 'iwb-result-foot-reuse',
          title: '把提示词与参考图带回创作台复用', onClick: function () { if (onReuse) onReuse(r) },
        }, '继续修改'),
      ]),
    ])
  }
  function handleDeleteClick() {
    if (!deleteArmed) { setDeleteArmed(true); return }
    setDeleteArmed(false)
    if (onDelete) onDelete(r)
  }
  /** 危险操作统一：先武装再确认；失焦即撤销武装。 */
  function deleteButton(key) {
    return h('button', {
      key: key, type: 'button',
      className: cx('iwb-btn tiny danger', deleteArmed && 'confirm'),
      title: deleteArmed ? '再点一次确认删除；删除后图片移入回收站' : '删除这条生成记录（需要再点一次确认）',
      onClick: handleDeleteClick,
      onBlur: function () { setDeleteArmed(false) },
    }, deleteArmed ? '确认删除' : '删除')
  }
  return h('div', { ref: cardRef, className: cx('iwb-result-card', r.favorite && 'favorite', compareSelected && 'compare-selected', isNew && 'is-new'), 'data-result-id': r.id }, [
    h('div', { key: 'media', className: 'iwb-result-media' },
      ok
        ? h(Img, { path: displayPath, alt: r.prompt || '生成结果', onClick: openPreview })
        : h('div', { className: 'iwb-result-fail' }, h(Icon, { name: ok ? 'image' : 'x', size: 20 }), h('span', null, r.status === 'failed' ? '生成失败' : r.status === 'cancelled' ? '已取消' : '无图片'))),
    h('div', { key: 'body', className: 'iwb-result-body' }, [
      h('div', { key: 'top', className: 'iwb-result-top' }, [
        compareLabel ? h('span', { key: 'compare-label', className: 'iwb-pill ok iwb-result-compare-badge', title: '当前对比选中 ' + compareLabel }, '对比 ' + compareLabel) : null,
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
        h('button', { key: 'reuse', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { onReuse(r) } }, '继续修改'),
        typeof onRegenerate === 'function' ? h('button', {
          key: 'regenerate', type: 'button', className: 'iwb-btn tiny', disabled: busy,
          title: '按这条结果的参数重新生成 1 张（会先确认，可能产生费用；原结果保留在版本链中）',
          onClick: function () { onRegenerate(r) },
        }, '重新生成') : null,
        h('button', { key: 'review', type: 'button', className: 'iwb-btn tiny', title: '用 DSH 视觉模型评审这张图', onClick: function () { if (onReview) onReview(r) } }, 'AI 评图'),
        h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', title: '查看大图', onClick: openPreview }, '大图'),
        threadInfo && threadInfo.count > 1 && typeof onToggleThread === 'function' ? h('button', {
          key: 'thread', type: 'button', className: 'iwb-btn tiny',
          title: threadInfo.expanded ? '收起同一版本链中的其它结果' : '展开同一版本链中的其它结果',
          'aria-expanded': threadInfo.expanded,
          onClick: function () { onToggleThread(threadInfo.threadId) },
        }, threadInfo.expanded ? '收起版本链' : '版本链 ' + threadInfo.count) : null,
      ].filter(Boolean) : [
        canRetryDownload ? h('button', {
          key: 'retry-download', type: 'button', className: 'iwb-btn tiny primary', disabled: busy,
          title: '图片已生成但下载失败：只重新下载结果，不会重新调用生成模型，也不产生生成费用',
          onClick: function () { onRetryDownload(r) },
        }, '重试下载') : null,
        h('button', {
          key: 'retry', type: 'button', className: cx('iwb-btn tiny', !canRetryDownload && 'primary'), disabled: busy,
          title: '使用保存的原始提示词与参考图来源重新提交生成（会先确认，可能产生费用）',
          onClick: function () { if (onRetry) onRetry(r) },
        }, '重新生成'),
        h('button', { key: 'params', type: 'button', className: 'iwb-btn tiny', title: '把提示词、模式、画幅和分辨率带回创作台', onClick: function () { if (onReuseParams) onReuseParams(r) } }, '复用参数'),
        threadInfo && threadInfo.count > 1 && typeof onToggleThread === 'function' ? h('button', {
          key: 'thread', type: 'button', className: 'iwb-btn tiny',
          title: threadInfo.expanded ? '收起同一版本链中的其它结果' : '展开同一版本链中的其它结果',
          'aria-expanded': threadInfo.expanded,
          onClick: function () { onToggleThread(threadInfo.threadId) },
        }, threadInfo.expanded ? '收起版本链' : '版本链 ' + threadInfo.count) : null,
        deleteButton('del'),
      ].filter(Boolean)),
      // 次级信息：时间 / 模型 / 规格 / 单张费用 / 耗时，完整内容在 title 里
      h('div', { key: 'meta', className: 'iwb-result-meta', title: detailTitle }, [
        createdTime ? h('span', { key: 'time', className: 'iwb-result-meta-time' }, createdTime) : null,
        unitCostText ? h('span', { key: 'cost', className: 'iwb-result-meta-cost' }, unitCostText) : null,
        r.model ? h('span', { key: 'model', className: 'iwb-result-meta-model', title: r.model }, r.model) : null,
        metaSubLine ? h('span', { key: 'sub', className: 'iwb-result-meta-sub' }, metaSubLine) : null,
        actualSizeText ? h('span', { key: 'size', className: 'iwb-result-meta-sub', title: '实际像素 ' + actualSizeText }, actualSizeText) : null,
        durationText ? h('span', { key: 'dur', className: 'iwb-result-meta-sub' }, durationText) : null,
      ].filter(Boolean)),
      roleUsage ? h('div', { key: 'roles', className: 'iwb-result-roles', title: roleUsage }, roleUsage) : null,
      h(ResultsRefsRow, { key: 'result-refs', record: r }),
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
  const onRegenerate = props.onRegenerate
  const onRetryDownload = props.onRetryDownload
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
  const threadMeta = props.threadMeta || null
  const onToggleThread = props.onToggleThread
  const activeItems = (job && job.status === 'running' && job.items) ? job.items : []
  const list = useMemo(function () {
    return (history || []).filter(function (r) { return r && r.id && ['done', 'failed', 'cancelled'].indexOf(r.status) >= 0 })
  }, [history])
  const undoingRef = useRef('')
  const [traceState, setTraceState] = useState(null)
  const openSessionTrace = useCallback(function (record) {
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
  }, [])
  const undoOrganizeOf = useCallback(function (record) {
    if (!record || !record.id || undoingRef.current) return
    undoingRef.current = record.id
    apiPost('/history/' + encodeURIComponent(record.id) + '/undo-organize', {}).then(function () {
      if (refresh) refresh()
    }).catch(function () { /* 刷新后可看到最新状态 */ }).finally(function () { undoingRef.current = '' })
  }, [refresh])
  const gallery = useMemo(function () {
    const items = []
    const firstIndex = new Map()
    function actionsFor(r) {
      if (!r || r.status !== 'done') return []
      const review = r.review && typeof r.review === 'object' ? r.review : null
      const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null
      const canRetry = !!(review && review.suggestedPrompt && overall !== null && overall < 70 && onRetrySuggestion)
      const roleGroups = roleUsageOfRecord(r)
      const org = r.org && typeof r.org === 'object' ? r.org : null
      const canUndo = !!(org && org.lastOpId)
      const selected = compareAId === r.id || (props.compareBId || '') === r.id
      const actions = []
      if (onReuse) actions.push({ key: 'edit', label: '继续修改', onClick: () => onReuse(r) })
      if (onFavorite) actions.push({ key: 'favorite', label: r.favorite ? '取消收藏' : '收藏', active: r.favorite, onClick: () => onFavorite(r) })
      if (onReview) actions.push({ key: 'review', label: 'AI 评图', onClick: () => onReview(r) })
      if (onFillChat) actions.push({ key: 'fill', label: '带入对话', title: '把结果图与提示词带入对话输入框', onClick: function () { onFillChat(r) } })
      if (onUseAsRoleRef) actions.push({ key: 'role-ref', label: '角色参考', title: '设为角色库中某个角色的参考图', onClick: function () { onUseAsRoleRef(r) } })
      if (roleGroups.length && onSetBaseline) actions.push({ key: 'baseline', label: '设为基准', title: '把这张结果设为本次所用角色的新基准 / 主参考', onClick: function () { onSetBaseline(r) } })
      if (canRetry) actions.push({ key: 'retry-suggest', label: '按建议重跑', title: '使用 AI 评图建议的提示词重新生成 1 张图片（会先弹出确认）', onClick: function () { onRetrySuggestion(r, review.suggestedPrompt) } })
      if (openSessionTrace) actions.push({ key: 'trace', label: '追溯对话', title: '查看这张结果对应的 DSH 会话中的提示词决策过程', onClick: function () { openSessionTrace(r) } })
      if (onCompare) actions.push({ key: 'compare', label: compareAId === r.id ? '已选 A' : ((props.compareBId || '') === r.id ? '已选 B' : '对比'), title: selected ? '取消对比选择' : '选择两条结果进行 A/B 对比', active: selected, onClick: function () { onCompare(r) } })
      if (onReuseParams) actions.push({ key: 'params', label: '复用参数', title: '把提示词、模式、画幅和分辨率带回创作台', onClick: function () { onReuseParams(r) } })
      if (onDownload) actions.push({ key: 'download', label: '下载', title: '下载原图到本机', onClick: function () { onDownload(r) } })
      if (onSaveAsset) actions.push({ key: 'asset', label: '存素材', title: '保存到本地素材库', onClick: function () { onSaveAsset(r) } })
      if (canUndo && undoOrganizeOf) actions.push({ key: 'undo-org', label: '撤销自动整理', title: '撤销这张结果最近一次自动整理（标签 / 收藏 / 定稿 / 归档）', onClick: function () { undoOrganizeOf(r) } })
      if (onDelete) actions.push({ key: 'delete', label: '删除', confirmLabel: '确认删除', danger: true, title: '删除这条生成记录（再次点击确认，删除后移入回收站）', onClick: function () { onDelete(r) } })
      return actions
    }
    list.forEach(function (r) {
      if (!r || r.status !== 'done' || !Array.isArray(r.files)) return
      const prompt = r.prompt || ''
      const count = r.files.length
      const actions = actionsFor(r)
      let first = -1
      for (let i = 0; i < count; i++) {
        if (!r.files[i]) continue
        const path = historyImagePath(r.id, i)
        if (first < 0) first = items.length
        const lightboxTitle = prompt ? (prompt.length > 36 ? prompt.slice(0, 36).trim() + '…' : prompt) : '生成结果'
        items.push({
          path: path,
          caption: count > 1 ? (prompt ? prompt + ' · 第 ' + (i + 1) + '/' + count + ' 张' : '第 ' + (i + 1) + '/' + count + ' 张') : prompt,
          title: lightboxTitle,
          body: prompt || '本次生成没有记录提示词。',
          kindLabel: '生成结果',
          meta: [
            r.aspect,
            r.resolution,
            r.presetName || r.model,
            r.review && Number.isFinite(Number(r.review.overall)) ? 'AI 评图 ' + r.review.overall + ' 分' : '',
            count > 1 ? '第 ' + (i + 1) + ' / ' + count + ' 张' : '',
          ],
          thumb: i === 0 ? historyThumbUrl(r.id) : '',
          ref: { type: 'history', historyId: r.id, index: i, name: prompt || r.id, path: path },
          actions: actions,
        })
      }
      if (first >= 0) firstIndex.set(r.id, first)
    })
    return { items: items, firstIndex: firstIndex }
  }, [list, compareAId, props.compareBId, onReuse, onReview, onFavorite, onFillChat, onUseAsRoleRef, onSetBaseline, onRetrySuggestion, onCompare, onReuseParams, onDownload, onSaveAsset, onDelete, openSessionTrace, undoOrganizeOf])
  const bestId = useMemo(function () {
    const reviewed = list.filter(function (r) { return r.review && Number.isFinite(Number(r.review.overall)) })
    if (reviewed.length < 2) return ''
    const best = reviewed.reduce(function (acc, r) { return Number(r.review.overall) > Number(acc.review.overall) ? r : acc }, reviewed[0])
    return best ? best.id : ''
  }, [list])
  const [rowEdges, setRowEdges] = useState({ left: false, right: false })
  const [newResultId, setNewResultId] = useState('')
  const initialPreference = useRef(collapsible ? readResultsCollapsedPreference() : null)
  const [collapsed, setCollapsed] = useState(collapsible ? readResultsCollapsed : false)
  const hasUserPreferenceRef = useRef(initialPreference.current !== null)
  const [pendingNew, setPendingNew] = useState(false)
  const traceDialogRef = useRef(null)
  const rowRef = useRef(null)
  const focusAvailable = !!props.focusRecordId && list.some((record) => record.id === props.focusRecordId)
  useEffect(function () {
    if (!focusAvailable || collapsed || !rowRef.current) return
    const cards = rowRef.current.querySelectorAll('[data-result-id]')
    const card = Array.from(cards).find((node) => node.getAttribute('data-result-id') === props.focusRecordId)
    if (card) card.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [props.focusRecordId, props.focusNonce, focusAvailable, collapsed])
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
  const isRunning = !!(job && (job.status === 'running' || job.status === 'submitting'))
  const countText = list.length
    ? (compact ? list.length + ' 条' : '最近 ' + list.length + ' 条' + (total ? ' / 共 ' + total + ' 条' : ''))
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
        h('span', { key: 't', className: 'iwb-section-title' }, embedded ? '全部生成结果' : (compact ? '结果印样' : '最近结果')),
        h('span', { key: 'c', className: 'iwb-section-sub' }, countText),
        collapsed && isRunning ? h('span', { key: 'run', className: 'iwb-results-running' }, [
          h('span', { key: 's', className: 'iwb-spinner' }),
          (job && job.stage) || taskStatusInfo(job).label + '…',
        ]) : null,
        collapsed && pendingNew ? h('span', { key: 'new', className: 'iwb-pill ok iwb-results-new-dot' }, '有新结果') : null,
        collapsed && !pendingNew && !isRunning && latestTime ? h('span', { key: 'latest', className: 'iwb-results-latest' }, '最新 ' + latestTime) : null,
        !collapsed && compareAId && !props.compareBId ? h('span', { key: 'compare-hint', className: 'iwb-results-compare-hint' }, [
          h('span', { key: 't' }, '已选 A，再选一张对比'),
          props.onClearCompare ? h('button', { key: 'c', type: 'button', className: 'iwb-results-compare-cancel', onClick: props.onClearCompare }, '取消') : null,
        ]) : null,
      ]),
      collapsed
        ? h('div', { key: 'tools', className: 'iwb-history-tools iwb-history-tools-collapsed' }, [toggleButton])
        : h('div', { key: 'tools', className: 'iwb-history-tools' }, [
          h(SearchInput, {
            key: 'q', className: 'iwb-history-search', value: query,
            placeholder: compact ? '搜索提示词' : (minimalTools ? '搜索提示词、标签或错误' : '搜索历史提示词 / 标签 / 模型 / 错误'),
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
            title: props.compareBId ? 'A/B 对比已打开' : props.compareAId ? '点击取消对比选择' : '打开结果大图的「操作」区域，选择两条结果进行 A/B 对比',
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
            h('span', { key: 't' }, taskItemStatusLabel(it.status) || '等待中'),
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
            ? h('div', { className: 'iwb-empty' }, (query || favoriteOnly) ? '没有匹配的记录。' : '还没有生成记录。')
            : list.map(function (r, index) {
              return h(HistoryCardMemo, {
                index: index + 1,
                key: r.id, record: r, onReuse: onReuse, onOpenImage: onOpenImage,
                onOpenGallery: onOpenGallery, galleryItems: gallery.items, galleryIndex: gallery.firstIndex.get(r.id),
                onFavorite: onFavorite, onDelete: onDelete, onReuseParams: onReuseParams,
                onRetry: onRetry, onRegenerate: onRegenerate, onRetryDownload: onRetryDownload, busy: busy,
                threadInfo: threadMeta ? threadMeta[r.id] || null : null, onToggleThread: onToggleThread,
                onCompare: onCompare, onViewPrompt: onViewPrompt, onReview: onReview,
                compareSelected: compareAId === r.id || (props.compareBId || '') === r.id,
                compareLabel: compareAId === r.id ? 'A' : ((props.compareBId || '') === r.id ? 'B' : ''),
                isBest: bestId === r.id, isNew: newResultId === r.id, autoThumb: autoThumb,
                compact: compact,
                filmstrip: props.filmstrip,
                current: props.activeId === r.id,
                onSelectResult: props.onSelectResult,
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
  const [histFilter, setHistFilter] = useState(props.initialFilter || 'all')
  const [statusRows, setStatusRows] = useState(null)
  const [expandedThreads, setExpandedThreads] = useState(props.initialThreads || {})
  const [counts, setCounts] = useState({ all: Number(props.total) || 0, fav: 0, done: 0, failed: 0, cancelled: 0 })
  useDialogA11y(open && !props.suspended, function () { if (props.onClose) props.onClose() }, dialogRef)
  function changeFilter(next) {
    setHistFilter(next)
    if (typeof props.onFilterChange === 'function') props.onFilterChange(next)
  }
  useEffect(function () { if (open) { setHistFilter(props.initialFilter || 'all'); setStatusRows(null) } }, [open, props.initialFilter])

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
  const threadData = threadView(filteredHistory, expandedThreads)
  function closeThen(fn) {
    return function () {
      if (typeof fn === 'function') fn.apply(null, arguments)
      if (props.onClose) props.onClose()
    }
  }
  return h('div', {
    className: 'iwb-modal-overlay iwb-history-modal-overlay',
    style: props.suspended ? { display: 'none' } : undefined,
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
                onClick: function () { changeFilter(f[0]) },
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
            history: threadData.visible,
            threadMeta: threadData.meta,
            onToggleThread: function (threadId) {
              setExpandedThreads(function (prev) {
                const next = Object.assign({}, prev)
                if (next[threadId]) delete next[threadId]
                else next[threadId] = true
                return next
              })
            },
            embedded: true,
            collapsible: false,
            minimalTools: true,
            favoriteOnly: false,
            onFavoriteOnlyChange: function () {},
            onReuse: (record) => props.onReuse?.(record, { origin: 'history', expandedThreads }),
            onReuseParams: (record) => props.onReuseParams?.(record, { origin: 'history', expandedThreads }),
            onFillChat: closeThen(props.onFillChat),
          }))),
      ])),
  ]))
}

export { HistoryCard, HistoryCardMemo, ResultsPanel, HistoryModal }
