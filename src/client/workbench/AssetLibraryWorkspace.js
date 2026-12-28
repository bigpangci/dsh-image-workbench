// 本地素材库管理工作区。
import { apiDelete, apiGet, apiPost, apiPut, cx, hasFileDrop, isImageFile, readDroppedFiles } from '../shared/api.js'
import { CATS, CAT_LABELS, LIB_ASSET_TYPES, LIB_PAGE_SIZE, LIB_SORT_OPTIONS } from '../shared/constants.js'
import { formatTime, slotLabel } from '../shared/format.js'
import { planLibrarySelection } from '../shared/studio-model.js'
import { loadHistoryRecords } from '../shared/history-thread.js'
import { historyImagePath, libraryFilePath, libraryKey, libraryPath } from '../shared/paths.js'
import { shotReviewScore, shotStageOf } from '../shared/project-model.js'
import { React, h, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { IssueNotice } from '../shared/IssueNotice.js'
import { EmptyState, Icon, Img, SearchInput, Skeleton, useDialogA11y, useStableCallback } from '../shared/ui.js'
import { ReferenceAnalyzeModal } from '../modals/ReferenceAnalyzeModal.js'
import { AssetWorkspace } from './AssetWorkspace.js'
import { AddMaterialModal, AssetEditModal } from './HistoryModals.js'

function sourceText(source) {
  if (!source || typeof source !== 'object') return ''
  const parts = []
  if (source.projectName) parts.push(source.projectName + (source.shotTitle ? ' · ' + source.shotTitle : ''))
  else if (source.projectId) parts.push('项目 ' + source.projectId)
  else if (source.shotTitle) parts.push(source.shotTitle)
  if (source.historyId) parts.push('历史 ' + String(source.historyId).slice(0, 10))
  return parts.join(' · ')
}

function splitStyleKeywords(value) {
  return String(value || '').split(/[、,，;；\/|\n]+/).map(function (s) { return s.trim() }).filter(Boolean).slice(0, 6)
}

function shortHistoryId(id) {
  const s = String(id || '')
  return s.length > 12 ? s.slice(0, 12) : s
}

// 素材卡片复用：勾选 / 选中 / 加入选材只重渲染变化的卡片，长列表不再整网格重建 DOM。
const LibraryCard = React.memo(function LibraryCard(props) {
  const item = props.item
  const key = props.itemKey
  const order = props.order
  const catLabel = CAT_LABELS[item.category] || item.category
  const rawTypeLabel = LIB_ASSET_TYPES[item.assetType] || ''
  const typeLabel = rawTypeLabel && rawTypeLabel !== catLabel ? rawTypeLabel : ''
  const tags = Array.isArray(item.tags) ? item.tags : []
  return h('div', {
    role: 'button', tabIndex: 0,
    className: cx('iwb-lib-card', props.selected && 'active', props.checked && 'checked', order >= 0 && 'in-tray'),
    onClick: function () { props.onSelect(item) },
    onKeyDown: function (ev) {
      if (ev.target !== ev.currentTarget) return
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); props.onSelect(item) }
    },
  }, [
    h('input', {
      key: 'ck', type: 'checkbox', className: 'iwb-lib-check', checked: props.checked,
      'aria-label': '选择 ' + item.name, onClick: function (e) { e.stopPropagation() },
      onChange: function () { props.onToggleChecked(key) },
    }),
    h('button', {
      key: 'fav', type: 'button', className: cx('iwb-lib-fav', item.favorite && 'on'),
      title: item.favorite ? '取消收藏' : '收藏素材', 'aria-label': item.favorite ? '取消收藏' : '收藏素材',
      onClick: function (e) { e.stopPropagation(); props.onToggleFavorite(item) },
    }, h(Icon, { name: 'star', size: 14 })),
    h('div', { key: 'cover', className: 'iwb-lib-cover' }, [
      h(Img, { key: 'im', path: libraryPath(item), alt: item.name }),
      item.imageCount > 1 ? h('span', { key: 'n', className: 'iwb-lib-img-count' }, item.imageCount + ' 张') : null,
    ]),
    props.canTray ? h('button', {
      key: 'pick', type: 'button', className: 'iwb-tray-pick', 'aria-pressed': order >= 0,
      title: order >= 0 ? '从选材移除' : '加入选材', 'aria-label': (order >= 0 ? '移除选材 ' : '加入选材 ') + item.name,
      onClick: function (e) { e.stopPropagation(); props.onToggleTray(item) },
    }, order >= 0 ? order + 1 : h(Icon, { name: 'plus', size: 15 })) : null,
    h('button', {
      key: 'preview', type: 'button', className: 'iwb-lib-quick', title: '查看封面', 'aria-label': '查看封面 ' + item.name,
      onClick: function (e) { e.stopPropagation(); props.onOpenPreview(item, item.cover) },
    }, h(Icon, { name: 'expand', size: 15 })),
    h('div', { key: 'meta', className: 'iwb-lib-card-meta' }, [
      h('div', { key: 'name', className: 'iwb-lib-card-name', title: item.name }, item.name),
      h('div', { key: 'tags', className: 'iwb-lib-card-tags' }, [
        h('span', { key: 'cat', className: 'iwb-pill' }, catLabel),
        typeLabel ? h('span', { key: 'type', className: 'iwb-pill' }, typeLabel) : null,
      ].concat(tags.slice(0, 2).map(function (t, i) { return h('span', { key: 't' + i, className: 'iwb-lib-card-tag' }, t) })).concat(tags.length > 2 ? [h('span', {
        key: 'more', className: 'iwb-lib-card-tag iwb-lib-card-tag-more', title: tags.join('、'),
      }, '+' + (tags.length - 2))] : [])),
      item.source ? h('div', { key: 'source', className: 'iwb-lib-card-source', title: sourceText(item.source) }, '来源：' + sourceText(item.source)) : null,
    ]),
  ])
})

function AssetLibraryWorkspace(props) {
  const toast = props.toast
  const onChanged = props.onChanged
  const onAnalyzeReference = props.onAnalyzeReference
  const history = props.history || []
  const projects = Array.isArray(props.projects) ? props.projects : []
  const roles = Array.isArray(props.roles) ? props.roles : []
  const presets = Array.isArray(props.presets) ? props.presets : []
  const activePresetId = props.activePresetId || ''
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [tag, setTag] = useState('')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [sort, setSort] = useState('updated')
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState({})
  const [favoriteCount, setFavoriteCount] = useState(0)
  const [tagFacets, setTagFacets] = useState([])
  const [tagsExpanded, setTagsExpanded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [selectedKey, setSelectedKey] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailFile, setDetailFile] = useState('')
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailArmed, setDetailArmed] = useState(false)
  const [detailMoveCat, setDetailMoveCat] = useState('outfits')
  const [checked, setChecked] = useState({})
  const [density, setDensity] = useState(176)
  const [fit, setFit] = useState('contain')
  // 管理勾选只作用于当前列表；选材托盘可以跨分类，不参与移动、收藏或删除。
  const [tray, setTray] = useState([])
  const [target, setTarget] = useState('')
  const [checking, setChecking] = useState(false)
  const context = props.selectionContext
  const plan = context && planLibrarySelection(tray, context.slots, context.modeDef, context.maxRefs, target)
  const selectionVersion = useRef(0)
  const stableSelectEntry = useStableCallback(selectEntry)
  const stableToggleChecked = useStableCallback(toggleChecked)
  const stableToggleFavorite = useStableCallback(toggleFavorite)
  const stableToggleTray = useStableCallback(toggleTray)
  const stableOpenDetailGallery = useStableCallback(openDetailGallery)
  useEffect(() => {
    if (!tray.length) setTarget('')
  }, [tray.length])
  useEffect(() => {
    setTray([])
    setTarget('')
  }, [context?.session])
  useEffect(() => {
    setChecking(false)
    return () => { selectionVersion.current++ }
  }, [tray, target, context?.slots, context?.session, context?.modeDef?.id, context?.maxRefs])
  function toggleTray(entry) {
    const key = libraryKey(entry)
    setTray(prev => prev.some(e => libraryKey(e) === key)
      ? prev.filter(e => libraryKey(e) !== key)
      : prev.concat(entry))
  }
  async function applyTray() {
    if (checking || !plan?.valid) return
    const version = ++selectionVersion.current
    setChecking(true)
    try {
      const fresh = await Promise.all(tray.map(async entry => {
        const data = await apiGet('/library/' + encodeURIComponent(entry.category) + '/' + encodeURIComponent(entry.id))
        if (!data?.entry || libraryKey(data.entry) !== libraryKey(entry) || data.entry.cover !== entry.cover) {
          throw new Error('「' + entry.name + '」已变化，请刷新后重新选择')
        }
        return data.entry
      }))
      if (version === selectionVersion.current) props.onApplySelection(fresh, target)
    } catch (error) {
      if (version === selectionVersion.current) props.toast('未加入素材：' + error.message, 'error')
    } finally {
      if (version === selectionVersion.current) setChecking(false)
    }
  }
  const [batchCat, setBatchCat] = useState('outfits')
  const [batchArmed, setBatchArmed] = useState(false)
  const [batchBusy, setBatchBusy] = useState(false)
  const [editEntry, setEditEntry] = useState(null)
  const [addModal, setAddModal] = useState(null)
  const [extractOpen, setExtractOpen] = useState(false)
  const [extractRunning, setExtractRunning] = useState(false)
  const [reextractState, setReextractState] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [activeTab, setActiveTab] = useState('assets')
  const [workRecords, setWorkRecords] = useState({})
  const [selectedSeriesId, setSelectedSeriesId] = useState('')
  const [selectedWorkKey, setSelectedWorkKey] = useState('')
  const [workQuery, setWorkQuery] = useState('')
  const [workRoleFilter, setWorkRoleFilter] = useState('')
  const [workBusy, setWorkBusy] = useState('')
  const querySeq = useRef(0)
  const detailSeq = useRef(0)
  const dragDepth = useRef(0)
  const extractDialogRef = useRef(null)
  function requestCloseExtract() {
    if (extractRunning && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const message = 'AI 提取仍在后台执行，关闭窗口不会取消任务，可在任务中心继续查看。确定关闭吗？'
      if (!window.confirm(message)) return
    }
    setExtractOpen(false)
  }
  useDialogA11y(extractOpen, requestCloseExtract, extractDialogRef)

  async function loadPage(offset, append, forcedSeq) {
    const seq = forcedSeq === undefined ? ++querySeq.current : forcedSeq
    if (append) setLoadingMore(true)
    else setLoading(true)
    const params = new URLSearchParams()
    params.set('summary', '1')
    params.set('limit', String(LIB_PAGE_SIZE))
    params.set('offset', String(offset || 0))
    params.set('sort', sort)
    if (String(query || '').trim()) params.set('query', String(query).trim())
    if (category && category !== 'all') params.set('category', category)
    if (tag) params.set('tag', tag)
    if (favoriteOnly) params.set('favorite', '1')
    try {
      const r = await apiGet('/library?' + params.toString())
      if (seq !== querySeq.current) return
      const incoming = (r && r.items) || []
      if (append) {
        setItems(function (prev) {
          const seen = new Set(prev.map(libraryKey))
          return prev.concat(incoming.filter(function (it) { return !seen.has(libraryKey(it)) }))
        })
      } else {
        setItems(incoming)
      }
      setTotal(Number(r && r.total) || 0)
      setCounts((r && r.counts) || {})
      setFavoriteCount(Number(r && r.favoriteCount) || 0)
      setTagFacets((r && r.tags) || [])
      setError('')
    } catch (e) {
      if (seq !== querySeq.current) return
      setError(String((e && e.message) || e))
      if (!append) setItems([])
    } finally {
      if (seq === querySeq.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }

  useEffect(function () {
    const seq = ++querySeq.current
    const timer = setTimeout(function () { loadPage(0, false, seq) }, String(query || '').trim() ? 250 : 0)
    return function () { clearTimeout(timer) }
  }, [query, category, tag, favoriteOnly, sort])

  useEffect(function () {
    setChecked({})
    setBatchArmed(false)
    setDetailArmed(false)
  }, [query, category, tag, favoriteOnly, sort])

  async function notifyChanged() {
    if (!onChanged) return
    try { await onChanged() } catch (e) { /* ignore */ }
  }

  async function loadDetail(cat, id, key) {
    const seq = ++detailSeq.current
    setDetailLoading(true)
    try {
      const r = await apiGet('/library/' + encodeURIComponent(cat) + '/' + encodeURIComponent(id))
      if (seq !== detailSeq.current) return
      const e = r && r.entry
      if (!e) throw new Error('素材不存在')
      setDetail(e)
      setDetailFile(function (prev) {
        const list = e.images || []
        return prev && list.some(function (img) { return img.file === prev }) ? prev : (e.cover || (list[0] && list[0].file) || '')
      })
      setDetailMoveCat(CATS.indexOf(e.category) >= 0 ? e.category : CATS[0])
    } catch (e) {
      if (seq !== detailSeq.current) return
      setDetail(null)
      if (toast) toast('读取素材详情失败：' + String((e && e.message) || e), 'error')
    } finally {
      if (seq === detailSeq.current) setDetailLoading(false)
    }
  }

  function clearDetail() {
    detailSeq.current++
    setSelectedKey('')
    setDetail(null)
    setDetailFile('')
    setDetailLoading(false)
    setDetailArmed(false)
  }

  function selectEntry(entry) {
    if (!entry) return
    const key = libraryKey(entry)
    setSelectedKey(key)
    setDetail(null)
    setDetailArmed(false)
    setDetailFile(entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '')
    loadDetail(entry.category, entry.id, key)
  }

  async function refreshAll(silent) {
    if (!silent) setRefreshing(true)
    try {
      await loadPage(0, false)
      if (detail) await loadDetail(detail.category, detail.id, libraryKey(detail))
    } finally {
      if (!silent) setRefreshing(false)
    }
  }

  function syncDetailAfterUpdate(oldKey, updated) {
    if (!updated || selectedKey !== oldKey) return
    setSelectedKey(libraryKey(updated))
    setDetail(updated)
    const list = updated.images || []
    setDetailFile(function (prev) {
      return prev && list.some(function (img) { return img.file === prev }) ? prev : (updated.cover || (list[0] && list[0].file) || '')
    })
    setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0])
  }

  async function toggleFavorite(entry) {
    if (!entry) return
    const oldKey = libraryKey(entry)
    try {
      const r = await apiPut('/library/' + encodeURIComponent(entry.category) + '/' + encodeURIComponent(entry.id), { favorite: !entry.favorite })
      const updated = r && r.entry
      syncDetailAfterUpdate(oldKey, updated)
      if (toast) toast(updated && updated.favorite ? '已收藏素材' : '已取消收藏', 'success')
      await loadPage(0, false)
      await notifyChanged()
    } catch (e) {
      if (toast) toast('收藏失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function saveEdit(patch) {
    if (!detail) throw new Error('素材不存在')
    const r = await apiPut('/library/' + encodeURIComponent(detail.category) + '/' + encodeURIComponent(detail.id), patch)
    const updated = r && r.entry
    if (!updated) throw new Error('接口没有返回素材')
    setSelectedKey(libraryKey(updated))
    setDetail(updated)
    setDetailFile(updated.cover || (updated.images && updated.images[0] && updated.images[0].file) || '')
    setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0])
    await loadPage(0, false)
    await notifyChanged()
    if (toast) toast('素材已更新', 'success')
  }

  async function openReextract(entry, file) {
    if (!entry) return
    const relFile = file || entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || ''
    const ref = { type: 'library', category: entry.category, id: entry.id, file: relFile, name: entry.name, path: libraryFilePath(entry, relFile) }
    setReextractState({ ref: ref, busy: true, result: null, error: '', saving: false })
    try {
      const r = await apiPost('/reference/analyze', {
        source: { category: entry.category, id: entry.id, file: relFile, name: entry.name },
        name: entry.name,
        mode: 'free',
        focus: '从素材管理角度重新提取：判断最合适的素材分类、简洁名称、3-8 个标签和便于搜索的素材描述；只描述图中真实可见内容。',
        force: true,
      })
      setReextractState(function (prev) {
        if (!prev || prev.ref !== ref) return prev
        return Object.assign({}, prev, { busy: false, result: r && r.analysis ? r.analysis : null, error: '' })
      })
    } catch (e) {
      setReextractState(function (prev) {
        if (!prev || prev.ref !== ref) return prev
        return Object.assign({}, prev, { busy: false, error: String((e && e.message) || e) })
      })
    }
  }

  async function applyReextract(analysis) {
    if (!detail || !analysis) return
    const saveAs = analysis.saveAs && typeof analysis.saveAs === 'object' ? analysis.saveAs : {}
    const patch = {
      description: saveAs.description || analysis.summary || detail.description || '',
      tags: Array.isArray(analysis.tags) && analysis.tags.length ? analysis.tags : detail.tags,
    }
    if (saveAs.name) patch.name = saveAs.name
    if (saveAs.category && CATS.indexOf(saveAs.category) >= 0 && saveAs.category !== detail.category) patch.category = saveAs.category
    setReextractState(function (prev) { return prev ? Object.assign({}, prev, { saving: true, error: '' }) : prev })
    try {
      const oldKey = libraryKey(detail)
      const r = await apiPut('/library/' + encodeURIComponent(detail.category) + '/' + encodeURIComponent(detail.id), patch)
      const updated = r && r.entry
      if (!updated) throw new Error('接口没有返回素材')
      syncDetailAfterUpdate(oldKey, updated)
      await loadPage(0, false)
      await notifyChanged()
      setReextractState(null)
      if (toast) toast('已按 AI 重新识别的结果更新素材信息', 'success')
    } catch (e) {
      setReextractState(function (prev) { return prev ? Object.assign({}, prev, { saving: false, error: String((e && e.message) || e) }) : prev })
      if (toast) toast('更新素材信息失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function moveDetail() {
    if (!detail || detailMoveCat === detail.category) return
    try {
      const r = await apiPut('/library/' + encodeURIComponent(detail.category) + '/' + encodeURIComponent(detail.id), { category: detailMoveCat })
      const updated = r && r.entry
      if (!updated) throw new Error('接口没有返回素材')
      setSelectedKey(libraryKey(updated))
      setDetail(updated)
      setDetailFile(updated.cover || (updated.images && updated.images[0] && updated.images[0].file) || '')
      setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0])
      if (toast) toast('已移动到「' + (CAT_LABELS[updated.category] || updated.category) + '」', 'success')
      await loadPage(0, false)
      await notifyChanged()
    } catch (e) {
      if (toast) toast('移动失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function deleteDetail() {
    if (!detail) return
    if (!detailArmed) { setDetailArmed(true); return }
    const target = detail
    try {
      await apiDelete('/library/' + encodeURIComponent(target.category) + '/' + encodeURIComponent(target.id))
      if (toast) toast('已删除素材「' + target.name + '」（移入 .trash/library）', 'success')
      clearDetail()
      await loadPage(0, false)
      await notifyChanged()
    } catch (e) {
      if (toast) toast('删除失败：' + String((e && e.message) || e), 'error')
      setDetailArmed(false)
    }
  }

  async function handleSavedAsset(saved) {
    await loadPage(0, false)
    await notifyChanged()
    const entry = saved && saved.entry ? saved.entry : saved
    if (!entry) return
    const cat = entry.category
    const id = entry.id || entry.entryId
    if (!cat || !id) return
    const key = cat + ':' + id
    setSelectedKey(key)
    setDetail(null)
    setDetailArmed(false)
    setDetailFile('')
    loadDetail(cat, id, key)
  }

  async function handleImported(entries) {
    await loadPage(0, false)
    await notifyChanged()
    if (entries && entries.length) selectEntry(entries[0])
  }

  function toggleChecked(key) {
    setBatchArmed(false)
    setChecked(function (prev) {
      const next = Object.assign({}, prev)
      if (next[key]) delete next[key]
      else next[key] = true
      return next
    })
  }

  const selectedItems = useMemo(function () {
    return items.filter(function (it) { return !!checked[libraryKey(it)] })
  }, [items, checked])
  const allChecked = items.length > 0 && selectedItems.length === items.length

  function toggleAll() {
    setBatchArmed(false)
    if (allChecked) {
      setChecked({})
      return
    }
    const next = {}
    items.forEach(function (it) { next[libraryKey(it)] = true })
    setChecked(next)
  }

  const assetFiltering = !!String(query || '').trim() || !!tag || favoriteOnly || category !== 'all'
  function clearAssetFilters() {
    setQuery('')
    setTag('')
    setFavoriteOnly(false)
    setCategory('all')
  }

  async function batchMove() {
    if (batchBusy || !selectedItems.length) return
    const movable = selectedItems.filter(function (it) { return it.category !== batchCat })
    if (!movable.length) {
      if (toast) toast('所选 ' + selectedItems.length + ' 个素材都已在「' + (CAT_LABELS[batchCat] || batchCat) + '」，无需移动', 'info')
      return
    }
    setBatchBusy(true)
    let moved = 0
    let failed = 0
    const detailOldKey = detail ? libraryKey(detail) : ''
    let updatedDetail = null
    try {
      for (let i = 0; i < selectedItems.length; i++) {
        const it = selectedItems[i]
        if (it.category === batchCat) continue
        try {
          const r = await apiPut('/library/' + encodeURIComponent(it.category) + '/' + encodeURIComponent(it.id), { category: batchCat })
          if (r && r.entry) {
            moved++
            if (detailOldKey === libraryKey(it)) updatedDetail = r.entry
          }
        } catch (e) { failed++ }
      }
      if (updatedDetail) {
        setSelectedKey(libraryKey(updatedDetail))
        setDetail(updatedDetail)
        setDetailFile(updatedDetail.cover || '')
        setDetailMoveCat(CATS.indexOf(updatedDetail.category) >= 0 ? updatedDetail.category : CATS[0])
      }
      if (moved && toast) toast('已移动 ' + moved + ' 个素材到「' + (CAT_LABELS[batchCat] || batchCat) + '」' + (failed ? '，' + failed + ' 个失败' : ''), failed ? 'info' : 'success')
      else if (failed && toast) toast(failed + ' 个素材移动失败', 'error')
      setChecked({})
      setBatchArmed(false)
      await loadPage(0, false)
      await notifyChanged()
    } finally { setBatchBusy(false) }
  }

  async function batchFavorite() {
    if (batchBusy || !selectedItems.length) return
    const notFavorite = selectedItems.filter(function (it) { return !it.favorite })
    if (!notFavorite.length) {
      if (toast) toast('所选 ' + selectedItems.length + ' 个素材都已收藏，无需重复操作', 'info')
      return
    }
    setBatchBusy(true)
    let changed = 0
    let failed = 0
    try {
      for (let i = 0; i < selectedItems.length; i++) {
        const it = selectedItems[i]
        if (it.favorite) continue
        try {
          const r = await apiPut('/library/' + encodeURIComponent(it.category) + '/' + encodeURIComponent(it.id), { favorite: true })
          if (r && r.entry) changed++
        } catch (e) { failed++ }
      }
      if (toast) {
        if (changed) toast('已收藏 ' + changed + ' 个素材' + (failed ? '，' + failed + ' 个失败' : ''), failed ? 'info' : 'success')
        else if (failed) toast(failed + ' 个素材收藏失败', 'error')
      }
      setBatchArmed(false)
      await loadPage(0, false)
      await notifyChanged()
    } finally { setBatchBusy(false) }
  }

  async function batchDelete() {
    if (batchBusy || !selectedItems.length) return
    if (!batchArmed) { setBatchArmed(true); return }
    setBatchBusy(true)
    let deleted = 0
    let failed = 0
    const detailKey = detail ? libraryKey(detail) : ''
    try {
      for (let i = 0; i < selectedItems.length; i++) {
        const it = selectedItems[i]
        try {
          await apiDelete('/library/' + encodeURIComponent(it.category) + '/' + encodeURIComponent(it.id))
          deleted++
          if (detailKey && detailKey === libraryKey(it)) clearDetail()
        } catch (e) { failed++ }
      }
      if (deleted && toast) toast('已删除 ' + deleted + ' 个素材' + (failed ? '，' + failed + ' 个失败' : ''), failed ? 'info' : 'success')
      else if (failed && toast) toast(failed + ' 个素材删除失败', 'error')
      setChecked({})
      setBatchArmed(false)
      await loadPage(0, false)
      await notifyChanged()
    } finally { setBatchBusy(false) }
  }

  function openAdd(files) {
    setAddModal({
      files: files || [],
      category: category !== 'all' && CATS.indexOf(category) >= 0 ? category : 'outfits',
    })
  }

  function onDragEnter(ev) {
    if (!hasFileDrop(ev.dataTransfer)) return
    ev.preventDefault()
    dragDepth.current++
    setDragOver(true)
  }

  function onDragOver(ev) {
    if (!hasFileDrop(ev.dataTransfer)) return
    ev.preventDefault()
    ev.dataTransfer.dropEffect = 'copy'
  }

  function onDragLeave() {
    if (dragDepth.current <= 0) return
    dragDepth.current--
    if (!dragDepth.current) setDragOver(false)
  }

  function onDrop(ev) {
    if (!hasFileDrop(ev.dataTransfer)) return
    ev.preventDefault()
    dragDepth.current = 0
    setDragOver(false)
    readDroppedFiles(ev.dataTransfer).then(function (files) {
      const imgs = files.filter(isImageFile)
      if (!imgs.length) {
        if (toast) toast('没有可导入的图片', 'error')
        return
      }
      openAdd(imgs)
    }).catch(function (e) {
      if (toast) toast('读取拖入文件失败：' + String((e && e.message) || e), 'error')
    })
  }

  const seriesList = useMemo(function () {
    return projects.filter(function (project) { return project && project.id }).map(function (project) {
      const shots = Array.isArray(project.shots) ? project.shots : []
      const works = []
      shots.forEach(function (shot, index) {
        if (!shot || !shot.finalHistoryId) return
        if (shotStageOf(shot).key !== 'final') return
        works.push({
          key: String(project.id) + ':' + String(shot.id || index) + ':' + String(shot.finalHistoryId),
          project: project,
          shot: shot,
          shotIndex: index,
          historyId: shot.finalHistoryId,
        })
      })
      return { project: project, shots: shots, works: works, finalizedCount: works.length, totalShots: shots.length }
    })
  }, [projects])

  const workIdsKey = useMemo(function () {
    const ids = new Set()
    seriesList.forEach(function (series) {
      series.works.forEach((entry) => ids.add(entry.historyId))
    })
    return [...ids].sort().join(',')
  }, [seriesList])

  useEffect(function () {
    if (!workIdsKey) { setWorkRecords({}); return }
    if (activeTab !== 'works') return
    const controller = new AbortController()
    loadHistoryRecords(workIdsKey.split(','), apiGet, controller.signal).then(function (records) {
      if (!controller.signal.aborted) setWorkRecords(records)
    }).catch(function (error) {
      if (!controller.signal.aborted) toast('读取作品历史失败：' + error.message, 'error')
    })
    return () => controller.abort()
  }, [workIdsKey, activeTab])

  function projectRoleNames(project) {
    const ids = project && Array.isArray(project.characterIds) ? project.characterIds : []
    return ids.map(function (id) {
      const role = roles.find(function (r) { return r && r.id === id })
      return role ? (role.name || '') : ''
    }).filter(Boolean)
  }

  const workRoleOptions = useMemo(function () {
    const seen = {}
    const out = []
    projects.forEach(function (project) {
      const ids = project && Array.isArray(project.characterIds) ? project.characterIds : []
      ids.forEach(function (id) {
        if (!id || seen[id]) return
        seen[id] = true
        const role = roles.find(function (r) { return r && r.id === id })
        if (role) out.push(role)
      })
    })
    return out
  }, [projects, roles])

  const workQueryText = workQuery.trim().toLowerCase()
  const workFiltering = !!workQueryText || !!workRoleFilter
  function clearWorkFilters() {
    setWorkQuery('')
    setWorkRoleFilter('')
  }
  function matchesWorkRole(project) {
    if (!workRoleFilter) return true
    return !!(project && Array.isArray(project.characterIds) && project.characterIds.indexOf(workRoleFilter) >= 0)
  }
  function workHay(entry) {
    return [
      entry.project && entry.project.name,
      entry.project && entry.project.styleKeywords,
      entry.shot && entry.shot.title,
      entry.shot && entry.shot.prompt,
      entry.shot && entry.shot.description,
      entry.historyId,
    ].join(' ').toLowerCase()
  }
  function matchesWorkQuery(entry) {
    return !workQueryText || workHay(entry).indexOf(workQueryText) >= 0
  }
  const filteredSeriesList = useMemo(function () {
    return seriesList.filter(function (series) {
      if (!matchesWorkRole(series.project)) return false
      if (!workQueryText) return true
      const projectHay = [series.project.name, series.project.styleKeywords].concat(projectRoleNames(series.project)).join(' ').toLowerCase()
      if (projectHay.indexOf(workQueryText) >= 0) return true
      return series.works.some(matchesWorkQuery)
    })
  }, [seriesList, workRoleFilter, workQueryText, roles])
  const favoriteWorks = useMemo(function () {
    const out = []
    seriesList.forEach(function (series) {
      series.works.forEach(function (entry) {
        const rec = workRecords[entry.historyId]
        if (rec && rec.favorite === true) out.push(entry)
      })
    })
    return out
  }, [seriesList, workRecords])
  const filteredFavoriteWorks = useMemo(function () {
    return favoriteWorks.filter(function (entry) {
      return matchesWorkRole(entry.project) && matchesWorkQuery(entry)
    })
  }, [favoriteWorks, workRoleFilter, workQueryText, roles])
  const activeSeries = selectedSeriesId && selectedSeriesId !== '__favorites__'
    ? seriesList.find(function (series) { return series.project.id === selectedSeriesId }) || null
    : null
  const currentWorks = useMemo(function () {
    if (selectedSeriesId === '__favorites__') return filteredFavoriteWorks
    return activeSeries ? activeSeries.works.filter(matchesWorkQuery) : []
  }, [selectedSeriesId, filteredFavoriteWorks, activeSeries, workQueryText])
  const selectedWork = currentWorks.find(function (entry) { return entry.key === selectedWorkKey }) || currentWorks[0] || null
  const totalWorksCount = seriesList.reduce(function (n, series) { return n + series.finalizedCount }, 0)

  async function toggleWorkFavorite(entry) {
    if (!entry || workBusy) return
    const rec = workRecords[entry.historyId]
    if (!rec) { if (toast) toast('历史记录尚未加载，请稍后再试', 'info'); return }
    const busyKey = 'fav:' + entry.historyId
    setWorkBusy(busyKey)
    try {
      const r = await apiPost('/history/' + encodeURIComponent(entry.historyId) + '/favorite', { favorite: !(rec.favorite === true) })
      const updated = r && r.record ? r.record : Object.assign({}, rec, { favorite: !(rec.favorite === true) })
      setWorkRecords(function (prev) {
        return Object.assign({}, prev, { [entry.historyId]: Object.assign({}, prev[entry.historyId] || rec, updated) })
      })
      if (toast) toast(updated.favorite ? '已收藏项目定稿作品' : '已取消收藏', 'success')
    } catch (e) {
      if (toast) toast('收藏失败：' + String((e && e.message) || e), 'error')
    } finally { setWorkBusy('') }
  }

  async function unfinalizeWork(entry) {
    if (!entry || workBusy) return
    const busyKey = 'unfinal:' + entry.shot.id
    setWorkBusy(busyKey)
    try {
      await apiPut('/projects/' + encodeURIComponent(entry.project.id) + '/shots/' + encodeURIComponent(entry.shot.id), { finalHistoryId: '' })
      if (props.onRefreshProjects) await props.onRefreshProjects()
      if (toast) toast('已取消定稿，镜头回到分镜制作 / 待审片', 'info')
    } catch (e) {
      if (toast) toast('取消定稿失败：' + String((e && e.message) || e), 'error')
    } finally { setWorkBusy('') }
  }

  function openWorkGallery(entry) {
    if (!entry || !entry.historyId) return
    const list = currentWorks.length ? currentWorks : [entry]
    const found = list.findIndex(function (item) { return item.key === entry.key })
    const items = list.map(function (item) {
      const no = String(item.shotIndex + 1).padStart(2, '0')
      const rec = workRecords[item.historyId] || null
      const score = shotReviewScore(rec)
      const path = historyImagePath(item.historyId, 0)
      const title = item.shot.title || '未命名镜头'
      return {
        path: path,
        caption: [no, item.shot.title || '未命名镜头', item.project.name || ''].filter(Boolean).join(' · '),
        title: title,
        body: (rec && rec.prompt) || item.shot.prompt || item.shot.description || '项目定稿作品',
        kindLabel: '项目定稿',
        meta: [item.project.name, '镜头 ' + no, rec && rec.aspect, rec && rec.resolution, score !== null ? 'AI 评图 ' + score + ' 分' : ''],
        ref: { type: 'history', historyId: item.historyId, index: 0, name: title, path: path },
      }
    })
    const index = found >= 0 ? found : 0
    if (props.onOpenGallery) props.onOpenGallery(items, index)
    else if (props.onOpenImage && items[index]) props.onOpenImage(items[index].path, items[index].caption)
  }

  function relationNode(key, title, sub, variant, tooltip) {
    return h('div', { key: key, className: cx('iwb-work-relation-node', variant && 'is-' + variant), title: tooltip || title }, [
      h('div', { key: 't', className: 'iwb-work-relation-node-title' }, title),
      h('div', { key: 's', className: 'iwb-work-relation-node-sub' }, sub),
    ])
  }

  function relationPanel(entry) {
    if (!entry) return null
    const rec = workRecords[entry.historyId] || null
    const score = shotReviewScore(rec)
    const no = String(entry.shotIndex + 1).padStart(2, '0')
    const title = entry.shot.title || '未命名镜头'
    const roleNames = projectRoleNames(entry.project)
    const refs = rec && Array.isArray(rec.requestRefs) ? rec.requestRefs : (rec && Array.isArray(rec.refs) ? rec.refs : [])
    const refText = refs.length ? '参考 ' + refs.length + ' 张' : (roleNames.length ? '角色：' + roleNames.join('、') : '无参考记录')
    const hid = entry.historyId
    return h('section', { key: 'relation', className: 'iwb-works-card iwb-work-relation' }, [
      h('div', { key: 'head', className: 'iwb-work-relation-head' }, [
        h('div', { key: 't', className: 'iwb-work-relation-title-wrap' }, [
          h('div', { key: 'a', className: 'iwb-work-relation-title' }, '项目定稿作品关系'),
          h('div', { key: 'b', className: 'iwb-work-relation-sub' }, [no, title, score !== null ? '评图 ' + score : ''].filter(Boolean).join(' · ')),
        ]),
      ]),
      h('div', { key: 'chain', className: 'iwb-work-relation-chain' }, [
        relationNode('src', '参考素材 / 角色', refText),
        h('span', { key: 'a1', className: 'iwb-work-relation-arrow' }, '→'),
        relationNode('result', '生成结果 ' + shortHistoryId(hid), rec && rec.model ? rec.model : '历史记录', null, hid),
        h('span', { key: 'a2', className: 'iwb-work-relation-arrow' }, '→'),
        relationNode('shot', '镜头 ' + no + ' 定稿', 'finalHistoryId = ' + shortHistoryId(hid), 'accent', hid),
        h('span', { key: 'a3', className: 'iwb-work-relation-arrow' }, '→'),
        relationNode('work', '项目定稿作品', (entry.project.name || '未命名项目') + ' / ' + no, 'success'),
        h('span', { key: 'a4', className: 'iwb-work-relation-arrow' }, '→'),
        relationNode('asset', '存为素材', '可复用副本 + 来源'),
      ]),
      h('div', { key: 'note', className: 'iwb-work-relation-note' }, '项目定稿作品只是对已定稿结果的引用：取消定稿只移除引用，不删除历史图片；「存为素材」会复制一份到素材库并记录来源'),
    ])
  }

  // 右栏：当前选中定稿的详情与操作（取代静态「关于定稿」说明，避免与主区关系面板重复按钮）。
  function workAside(entry) {
    if (!entry) return null
    const rec = workRecords[entry.historyId] || null
    const score = shotReviewScore(rec)
    const no = String(entry.shotIndex + 1).padStart(2, '0')
    const title = entry.shot.title || '未命名镜头'
    const favBusy = workBusy === 'fav:' + entry.historyId
    const unfinalBusy = workBusy === 'unfinal:' + entry.shot.id
    const hid = entry.historyId
    return h('aside', { key: 'about', className: 'iwb-works-about iwb-works-work-aside', 'aria-label': '当前定稿' }, [
      h('div', { key: 'head', className: 'iwb-works-about-head' }, [
        h('h2', {
          key: 't',
          title: '项目定稿是镜头里选定的结果引用：可带入对话或复制到素材库，但不会自动变成可复用素材；取消定稿只移除引用，不删除历史。',
        }, '当前定稿'),
        h('span', { key: 's', className: 'iwb-works-about-count' }, '镜头 ' + no),
      ]),
      h('div', { key: 'body', className: 'iwb-works-about-body iwb-work-detail-body' }, [
        h('button', {
          key: 'thumb', type: 'button', className: 'iwb-work-detail-thumb', title: '预览大图', 'aria-label': '预览 ' + title,
          disabled: (!props.onOpenGallery && !props.onOpenImage) || !hid,
          onClick: function () { openWorkGallery(entry) },
        }, h(Img, { key: 'im', path: historyImagePath(hid, 0), alt: title })),
        h('div', { key: 'title', className: 'iwb-work-detail-title' }, title),
        h('div', { key: 'meta', className: 'iwb-work-detail-meta' }, [
          entry.project.name || '未命名项目',
          '镜头 ' + no,
          score !== null ? '评图 ' + score + ' 分' : '未评图',
        ].filter(Boolean).join(' · ')),
        entry.shot.updatedAt ? h('div', { key: 'time', className: 'iwb-work-detail-sub' }, formatTime(entry.shot.updatedAt) + ' 定稿') : null,
        h('div', { key: 'acts', className: 'iwb-work-detail-actions' }, [
          h('button', {
            key: 'preview', type: 'button', className: 'iwb-btn small', disabled: (!props.onOpenGallery && !props.onOpenImage) || !hid,
            onClick: function () { openWorkGallery(entry) },
          }, [h(Icon, { key: 'i', name: 'expand', size: 13 }), '预览']),
          h('button', {
            key: 'download', type: 'button', className: 'iwb-btn small', disabled: !rec || !props.onDownloadHistory,
            onClick: function () { if (props.onDownloadHistory && rec) props.onDownloadHistory(rec) },
          }, [h(Icon, { key: 'i', name: 'download', size: 13 }), '下载']),
          h('button', {
            key: 'fav', type: 'button', className: 'iwb-btn small', disabled: !rec || !!favBusy,
            onClick: function () { toggleWorkFavorite(entry) },
          }, [h(Icon, { key: 'i', name: 'star', size: 13 }), rec && rec.favorite ? '取消收藏' : '收藏']),
          h('button', {
            key: 'asset', type: 'button', className: 'iwb-btn small', disabled: !rec || !props.onSaveAsset,
            title: '保存为可复用素材（会记录来源）',
            onClick: function () { if (props.onSaveAsset) props.onSaveAsset(rec) },
          }, [h(Icon, { key: 'i', name: 'folderOpen', size: 13 }), '存为素材']),
          props.onOpenProject ? h('button', {
            key: 'project', type: 'button', className: 'iwb-btn small',
            onClick: function () { props.onOpenProject(entry.project) },
          }, [h(Icon, { key: 'i', name: 'arrowUpRight', size: 13 }), '打开项目']) : null,
          h('button', {
            key: 'unfinal', type: 'button', className: 'iwb-btn small danger', disabled: !!unfinalBusy || !hid,
            onClick: function () { unfinalizeWork(entry) },
          }, [h(Icon, { key: 'i', name: 'trash', size: 13 }), unfinalBusy ? '处理中…' : '取消定稿']),
        ]),
      ]),
    ])
  }

  function workCard(entry, opts, selected) {
    const rec = workRecords[entry.historyId] || null
    const score = shotReviewScore(rec)
    const title = entry.shot.title || '未命名镜头'
    const no = String(entry.shotIndex + 1).padStart(2, '0')
    const meta = [
      score !== null ? '评图 ' + score : '未评图',
      entry.shot.updatedAt ? formatTime(entry.shot.updatedAt) + ' 定稿' : '',
    ].filter(Boolean).join(' · ')
    function select() { setSelectedWorkKey(entry.key) }
    return h('article', {
      key: entry.key, tabIndex: 0,
      className: cx('iwb-work-card', selected && 'active'),
      onClick: select,
      onKeyDown: function (ev) {
        if (ev.target !== ev.currentTarget) return
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select() }
      },
    }, [
      h('button', {
        key: 'thumb', type: 'button', className: 'iwb-work-thumb', title: '预览大图', 'aria-label': '预览 ' + title,
        onClick: function (ev) { ev.stopPropagation(); select(); openWorkGallery(entry) },
      }, [
        h(Img, { key: 'im', path: historyImagePath(entry.historyId, 0), alt: title }),
        h('span', { key: 'badge', className: 'iwb-work-final-badge' }, '已定稿'),
        h('span', { key: 'hint', className: 'iwb-work-thumb-hint' }, '点击预览'),
      ]),
      h('div', { key: 'title', className: 'iwb-work-title', title: title }, [
        h('span', { key: 'no', className: 'iwb-work-index' }, no),
        h('span', { key: 't', className: 'iwb-work-title-text' }, title),
      ]),
      h('div', { key: 'meta', className: 'iwb-work-meta' }, meta),
      h('div', { key: 'badges', className: 'iwb-work-badges' }, [
        opts && opts.seriesName ? h('span', { key: 'series', className: 'iwb-pill' }, opts.seriesName) : null,
        h('span', { key: 'shot', className: 'iwb-pill' }, '镜头 ' + no),
      ].filter(Boolean)),
    ])
  }

  function seriesOverviewCard(series) {
    const first = series.works[0]
    const roleNames = projectRoleNames(series.project)
    const chips = splitStyleKeywords(series.project.styleKeywords).slice(0, 2).concat(roleNames.slice(0, 1).map(function (n) { return '角色：' + n }))
    function select() { setSelectedSeriesId(series.project.id); setSelectedWorkKey('') }
    return h('div', {
      key: series.project.id, role: 'button', tabIndex: 0, className: 'iwb-works-series-card',
      onClick: select,
      onKeyDown: function (ev) {
        if (ev.target !== ev.currentTarget) return
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select() }
      },
    }, [
      h('div', { key: 'cover', className: 'iwb-works-series-cover' }, first
        ? h(Img, { key: 'im', path: historyImagePath(first.historyId, 0), alt: series.project.name || '系列封面' })
        : h(Icon, { key: 'ph', name: 'image', size: 22 })),
      h('div', { key: 'title', className: 'iwb-works-series-card-title', title: series.project.name || '' }, series.project.name || '未命名项目'),
      h('div', { key: 'meta', className: 'iwb-works-series-card-meta' }, '已定稿 ' + series.finalizedCount + ' / 镜头 ' + series.totalShots),
      h('div', { key: 'chips', className: 'iwb-works-chips' }, chips.map(function (label, i) {
        return h('span', { key: 'c' + i, className: 'iwb-pill' }, label)
      })),
    ])
  }

  function seriesHeadNode(series) {
    const roleNames = projectRoleNames(series.project)
    const chips = splitStyleKeywords(series.project.styleKeywords).concat(roleNames.map(function (n) { return '角色：' + n }))
    return h('section', { key: 'series-head', className: 'iwb-works-card iwb-works-series-head' }, [
      h('div', { key: 'main', className: 'iwb-works-series-main' }, [
        h('div', { key: 'title', className: 'iwb-works-series-title' }, series.project.name || '未命名项目'),
        h('div', { key: 'chips', className: 'iwb-works-chips' }, chips.map(function (label, i) {
          return h('span', { key: 'c' + i, className: 'iwb-pill' }, label)
        })),
      ]),
      h('div', { key: 'side', className: 'iwb-works-series-side' }, [
        h('div', { key: 'prog', className: 'iwb-works-progress' }, '已定稿 ' + series.finalizedCount + ' / 镜头 ' + series.totalShots),
        h('button', {
          key: 'open', type: 'button', className: 'iwb-btn small', disabled: !props.onOpenProject,
          onClick: function () { if (props.onOpenProject) props.onOpenProject(series.project) },
        }, '打开项目'),
      ]),
    ])
  }

  const worksMainChildren = []
  let worksEmpty = false
  if (selectedSeriesId === '__favorites__') {
    worksMainChildren.push(h('section', { key: 'fav-head', className: 'iwb-works-card iwb-works-series-head' }, [
      h('div', { key: 'main', className: 'iwb-works-series-main' }, [
        h('div', { key: 'title', className: 'iwb-works-series-title' }, '收藏的项目定稿作品'),
        h('div', { key: 'sub', className: 'iwb-works-series-sub' }, '来自各项目系列的已收藏定稿；只是引用，素材库里另存的可复用副本仍算素材'),
      ]),
      h('div', { key: 'prog', className: 'iwb-works-progress' }, filteredFavoriteWorks.length + ' 张'),
    ]))
    if (filteredFavoriteWorks.length) {
      worksMainChildren.push(h('div', { key: 'grid', className: 'iwb-works-grid' }, filteredFavoriteWorks.map(function (entry) {
        return workCard(entry, { seriesName: entry.project.name || '未命名项目' }, selectedWork && selectedWork.key === entry.key)
      })))
      if (selectedWork) worksMainChildren.push(relationPanel(selectedWork))
    } else {
      worksEmpty = true
      worksMainChildren.push(h(EmptyState, {
        key: 'empty',
        className: 'iwb-works-empty',
        icon: 'star',
        title: workFiltering ? '当前筛选条件下没有收藏的定稿作品' : '还没有收藏的项目定稿作品',
        desc: workFiltering ? '清空搜索或筛选后查看全部收藏。' : '在定稿作品详情里点「收藏」。',
        actions: workFiltering ? [h('button', { key: 'clear', type: 'button', className: 'iwb-btn small', onClick: clearWorkFilters }, '清空筛选')] : null,
      }))
    }
  } else if (activeSeries) {
    worksMainChildren.push(seriesHeadNode(activeSeries))
    if (currentWorks.length) {
      worksMainChildren.push(h('div', { key: 'grid', className: 'iwb-works-grid' }, currentWorks.map(function (entry) {
        return workCard(entry, null, selectedWork && selectedWork.key === entry.key)
      })))
      if (selectedWork) worksMainChildren.push(relationPanel(selectedWork))
    } else {
      worksEmpty = true
      worksMainChildren.push(h(EmptyState, {
        key: 'empty',
        className: 'iwb-works-empty',
        icon: 'image',
        title: activeSeries.finalizedCount ? '当前筛选条件下没有定稿作品' : '该系列还没有定稿作品',
        desc: activeSeries.finalizedCount ? '清空搜索或筛选后查看全部定稿。' : '把候选结果设为定稿后会出现在这里。',
        actions: activeSeries.finalizedCount
          ? (workFiltering ? [h('button', {
            key: 'clear', type: 'button', className: 'iwb-btn small', onClick: clearWorkFilters,
          }, '清空筛选')] : null)
          : [h('button', {
            key: 'open', type: 'button', className: 'iwb-btn small primary',
            disabled: !props.onOpenProject,
            onClick: function () { if (props.onOpenProject) props.onOpenProject(activeSeries.project) },
          }, '打开项目')],
      }))
    }
  } else {
    worksMainChildren.push(h('section', { key: 'all-head', className: 'iwb-works-card iwb-works-series-head' }, [
      h('div', { key: 'main', className: 'iwb-works-series-main' }, [
        h('div', { key: 'title', className: 'iwb-works-series-title' }, '全部系列'),
        h('div', { key: 'sub', className: 'iwb-works-series-sub', title: '项目定稿作品按项目系列与镜头顺序归档；它们引用项目里已定稿的生成结果，不是素材库里的可复用素材' }, '项目定稿作品（非素材库素材）'),
      ]),
      h('div', { key: 'prog', className: 'iwb-works-progress' }, filteredSeriesList.length + ' 个系列 · ' + totalWorksCount + ' 张定稿'),
    ]))
    if (filteredSeriesList.length) {
      worksMainChildren.push(h('div', { key: 'series-grid', className: 'iwb-works-series-grid' }, filteredSeriesList.map(seriesOverviewCard)))
    } else {
      worksEmpty = true
      worksMainChildren.push(h(EmptyState, {
        key: 'empty',
        className: 'iwb-works-empty',
        icon: 'layers',
        title: projects.length ? '没有匹配的系列' : '还没有项目系列',
        desc: projects.length ? '清空搜索或筛选后重试。' : '在项目里把候选设为定稿后会显示在这里。',
        actions: projects.length && workFiltering ? [h('button', { key: 'clear', type: 'button', className: 'iwb-btn small', onClick: clearWorkFilters }, '清空筛选')] : null,
      }))
    }
  }

  const showWorkAside = !worksEmpty && !!selectedWork
  const worksView = h('div', { key: 'works', className: cx('iwb-works-layout', !showWorkAside && 'iwb-works-layout-no-about') }, [
    h('aside', { key: 'side', className: 'iwb-side iwb-works-side' }, [
      h('div', { key: 'list', className: 'iwb-works-side-list' }, [
        h('button', {
          key: 'all', type: 'button', className: cx('iwb-works-nav-item', !selectedSeriesId && 'active'),
          onClick: function () { setSelectedSeriesId(''); setSelectedWorkKey('') },
        }, [
          h('span', { key: 'main', className: 'iwb-works-nav-main' }, [
            h('span', { key: 'n', className: 'iwb-works-nav-name' }, '全部系列'),
            h('span', { key: 'm', className: 'iwb-works-nav-meta' }, totalWorksCount + ' 张定稿'),
          ]),
          filteredSeriesList.length ? h('span', { key: 'c', className: 'iwb-works-nav-count' }, String(filteredSeriesList.length)) : null,
        ]),
      ].concat(filteredSeriesList.map(function (series) {
        return h('button', {
          key: series.project.id, type: 'button',
          className: cx('iwb-works-nav-item', selectedSeriesId === series.project.id && 'active'),
          onClick: function () { setSelectedSeriesId(series.project.id); setSelectedWorkKey('') },
        }, [
          h('span', { key: 'main', className: 'iwb-works-nav-main' }, [
            h('span', { key: 'n', className: 'iwb-works-nav-name', title: series.project.name || '' }, series.project.name || '未命名项目'),
            h('span', { key: 'm', className: 'iwb-works-nav-meta' }, '已定稿 ' + series.finalizedCount + ' / 镜头 ' + series.totalShots),
          ]),
          series.finalizedCount ? h('span', { key: 'c', className: 'iwb-works-nav-count' }, String(series.finalizedCount)) : null,
        ])
      })).concat([
        h('button', {
          key: 'fav', type: 'button', className: cx('iwb-works-nav-item', selectedSeriesId === '__favorites__' && 'active'),
          onClick: function () { setSelectedSeriesId('__favorites__'); setSelectedWorkKey('') },
        }, [
          h('span', { key: 'main', className: 'iwb-works-nav-main' }, [
            h('span', { key: 'n', className: 'iwb-works-nav-name' }, '收藏'),
            h('span', { key: 'm', className: 'iwb-works-nav-meta' }, '已收藏的定稿'),
          ]),
          favoriteWorks.length ? h('span', { key: 'c', className: 'iwb-works-nav-count' }, String(favoriteWorks.length)) : null,
        ]),
        workRoleOptions.length ? h('div', { key: 'roles', className: 'iwb-works-side-roles' }, [
          h('div', { key: 't', className: 'iwb-works-side-roles-title' }, '关联角色'),
          h('div', { key: 'chips', className: 'iwb-works-side-roles-list' }, workRoleOptions.map(function (role) {
            const active = workRoleFilter === role.id
            return h('button', {
              key: role.id, type: 'button', className: cx('iwb-chip', active && 'active'),
              onClick: function () {
                setWorkRoleFilter(active ? '' : role.id)
                setSelectedSeriesId('')
                setSelectedWorkKey('')
              },
            }, role.name || '未命名角色')
          })),
        ]) : null,
      ])),
    ]),
    h('main', { key: 'main', className: 'iwb-canvas iwb-works-main' },
      h('div', { key: 'scroll', className: 'iwb-works-scroll' }, worksMainChildren)),
    showWorkAside ? workAside(selectedWork) : null,
  ])

  const modeBar = h('div', { key: 'modebar', className: 'iwb-asset-modebar' }, [
    h('div', { key: 'tabs', className: 'iwb-asset-mode-tabs' }, [
      h('button', {
        key: 'assets', type: 'button', className: cx('iwb-asset-mode-btn', activeTab === 'assets' && 'active'),
        onClick: function () { setActiveTab('assets') },
      }, '素材库'),
      h('button', {
        key: 'works', type: 'button', className: cx('iwb-asset-mode-btn', activeTab === 'works' && 'active'),
        title: '项目定稿作品（来自项目）：引用项目里已定稿的生成结果，不是素材库里的可复用素材',
        onClick: function () { setActiveTab('works') },
      }, '项目定稿作品（来自项目）' + (totalWorksCount ? ' (' + totalWorksCount + ')' : '')),
    ]),
    activeTab === 'works' ? h(SearchInput, {
      key: 'search', className: 'iwb-works-search', value: workQuery, placeholder: '搜索系列 / 定稿作品…',
      onChange: function (e) { setWorkQuery(e.target.value) },
      onClear: function () { setWorkQuery('') },
    }) : null,
    activeTab === 'assets' ? h('div', { key: 'actions', className: 'iwb-asset-top-actions' }, [
      h('button', {
        key: 'extract', type: 'button', className: 'iwb-btn small',
        title: '调用生图模型从参考图提取干净素材并写入素材库（可能计费）',
        onClick: function () { setExtractOpen(true) },
      }, [h(Icon, { key: 'i', name: 'wand', size: 13 }), 'AI 提取素材']),
      h('button', {
        key: 'add', type: 'button', className: 'iwb-btn small primary',
        title: '上传或导入图片到本地素材库',
        onClick: function () { openAdd([]) },
      }, [h(Icon, { key: 'i', name: 'plus', size: 13 }), '添加素材']),
    ]) : null,
  ])

  const totalAll = CATS.reduce(function (n, c) { return n + (Number(counts[c]) || 0) }, 0)
  const detailImages = (detail && detail.images) || []
  const activeDetailFile = detail ? (detailFile || detail.cover || (detailImages[0] && detailImages[0].file) || '') : ''
  const visibleTagFacets = tagsExpanded ? tagFacets : tagFacets.slice(0, 8)
  if (tag) {
    const activeFacet = tagFacets.find(function (t) { return String(t.name).toLowerCase() === String(tag).toLowerCase() })
    if (activeFacet && visibleTagFacets.indexOf(activeFacet) < 0) visibleTagFacets.push(activeFacet)
  }

  function openDetailGallery(entry, file) {
    if (!entry) return
    const imgs = Array.isArray(entry.images) ? entry.images : []
    const items = (imgs.length ? imgs : [{ file: file || entry.cover || '' }]).map(function (img) {
      const rel = img.file || file || entry.cover || ''
      const path = libraryFilePath(entry, rel)
      return {
        path: path,
        caption: entry.name || '素材预览',
        title: entry.name || '素材预览',
        body: entry.description || '这个素材还没有填写说明。',
        kindLabel: '素材',
        meta: [CAT_LABELS[entry.category] || entry.category, entry.assetType ? LIB_ASSET_TYPES[entry.assetType] : ''].concat(entry.tags || []),
        ref: { type: 'library', category: entry.category, id: entry.id, file: rel, name: entry.name, path: path },
      }
    })
    const target = libraryFilePath(entry, file || entry.cover || (imgs[0] && imgs[0].file) || '')
    const idx = Math.max(0, items.findIndex(function (it) { return it.path === target }))
    if (props.onOpenGallery) props.onOpenGallery(items, idx)
    else if (props.onOpenImage) props.onOpenImage(target, entry.name)
  }

  const detailPanel = detailLoading && !detail
    ? h('div', { className: 'iwb-empty', style: { margin: 'auto' } }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取素材详情…'])
    : !detail
      ? h('div', { className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
        h(Icon, { key: 'i', name: 'image', size: 30 }),
        h('div', { key: 'a' }, '选择一个素材查看详情'),
      ])
      : h(React.Fragment, null, [
        h('div', { key: 'head', className: 'iwb-section-head iwb-lib-detail-head' }, [
          h('div', { key: 'l', style: { minWidth: 0 } }, [
            h('div', { key: 'a', className: 'iwb-section-title', style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, title: detail.name }, detail.name),
            h('div', { key: 'b', className: 'iwb-section-sub' }, (CAT_LABELS[detail.category] || detail.category) + (LIB_ASSET_TYPES[detail.assetType] && LIB_ASSET_TYPES[detail.assetType] !== (CAT_LABELS[detail.category] || detail.category) ? ' · ' + LIB_ASSET_TYPES[detail.assetType] : '') + ' · ' + (detail.kind === 'file' ? '散图' : '文件夹素材')),
          ]),
          h('div', { key: 'r', className: 'iwb-row' }, [
            h('button', { key: 'fav', type: 'button', className: cx('iwb-icon-btn tiny', detail.favorite && 'iwb-lib-fav-on'), title: detail.favorite ? '取消收藏' : '收藏素材', onClick: function () { toggleFavorite(detail) } }, h(Icon, { name: 'star', size: 14 })),
            h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn tiny', title: '关闭详情', 'aria-label': '关闭详情', onClick: clearDetail }, h(Icon, { name: 'x', size: 13 })),
          ]),
        ]),
        h('div', { key: 'body', className: 'iwb-lib-detail-body' }, [
          h('button', {
            key: 'mainimg', type: 'button', className: 'iwb-lib-detail-img', title: '点击放大查看',
            onClick: function () { if (activeDetailFile) openDetailGallery(detail, activeDetailFile) },
          }, h(Img, { key: 'im', path: libraryFilePath(detail, activeDetailFile), alt: detail.name })),
          detailImages.length > 1 ? h('div', { key: 'thumbs', className: 'iwb-lib-gallery' }, detailImages.map(function (img) {
            const active = img.file === activeDetailFile
            return h('button', { key: img.file, type: 'button', className: cx('iwb-lib-thumb', active && 'active'), title: img.file, onClick: function () { setDetailFile(img.file) } }, h(Img, { path: libraryFilePath(detail, img.file), alt: detail.name }))
          })) : null,
          h('div', { key: 'meta', className: 'iwb-lib-meta' }, [
            h('div', { key: 'counts', className: 'iwb-lib-meta-row' }, [
              h('span', { key: 'imgs' }, '图片 ' + detailImages.length + ' 张'),
              h('span', { key: 'uses' }, '使用 ' + (Number(detail.usageCount) || 0) + ' 次'),
              h('span', { key: 'upd' }, '更新 ' + (formatTime(detail.updatedAt) || '—')),
            ]),
            detail.lastUsedAt ? h('div', { key: 'used', className: 'iwb-lib-meta-row' }, '最近使用 ' + formatTime(detail.lastUsedAt)) : null,
            detail.source ? h('div', { key: 'source', className: 'iwb-lib-source' }, '来源：' + sourceText(detail.source)) : null,
            h('div', { key: 'tags', className: 'iwb-lib-detail-tags' }, detail.tags && detail.tags.length
              ? detail.tags.map(function (t) { return h('span', { key: t, className: 'iwb-chip' }, t) })
              : [h('span', { key: 'none', className: 'iwb-empty-sub' }, '暂无标签')]),
            detail.description ? h('div', { key: 'desc', className: 'iwb-lib-desc' }, detail.description) : null,
            detail.pieces && detail.pieces.length ? h('div', { key: 'pieces', className: 'iwb-lib-pieces' }, [
              h('div', { key: 't', className: 'iwb-field-label' }, '部件信息'),
            ].concat(detail.pieces.map(function (p, i) {
              return h('div', { key: i, className: 'iwb-lib-piece' }, [
                h('span', { key: 'n' }, p.name || ('部件 ' + (i + 1))),
                p.label ? h('span', { key: 'l', className: 'iwb-pill' }, p.label) : null,
                p.cutout ? h('span', { key: 'c', className: 'iwb-pill ok' }, '透明') : null,
              ])
            }))) : null,
          ]),
        ]),
        h('div', { key: 'foot', className: 'iwb-prompt-footer iwb-lib-detail-foot' }, [
          h('div', { key: 'row1', className: 'iwb-lib-foot-row' }, [
            h('button', { key: 'use', type: 'button', className: 'iwb-btn primary', onClick: function () { if (props.onUseEntry) props.onUseEntry(detail) } }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '用于创作']),
            h('button', { key: 'edit', type: 'button', className: 'iwb-btn', onClick: function () { setEditEntry(detail) } }, [h(Icon, { key: 'i', name: 'edit', size: 14 }), '编辑']),
            onAnalyzeReference ? h('button', {
              key: 'analyze', type: 'button', className: 'iwb-btn', title: '用 DSH 视觉模型理解当前素材图片，只给出分析，不改写素材信息',
              onClick: function () {
                const file = activeDetailFile || detail.cover || (detailImages[0] && detailImages[0].file) || ''
                onAnalyzeReference({ type: 'library', category: detail.category, id: detail.id, file: file, name: detail.name, path: libraryFilePath(detail, file) })
              },
            }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), 'AI 理解参考图']) : null,
            h('button', {
              key: 'reextract', type: 'button', className: 'iwb-btn', title: '用 DSH 视觉模型重新识别分类、名称、标签与描述，确认后才会改写素材信息',
              disabled: !detail || detailLoading,
              onClick: function () {
                setReextractState(null)
                openReextract(detail, activeDetailFile || detail.cover || (detailImages[0] && detailImages[0].file) || '')
              },
            }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), 'AI 重新识别信息']),
          ]),
          h('div', { key: 'row2', className: 'iwb-lib-foot-row' }, [
            h('select', { key: 'cat', className: 'iwb-input small', value: detailMoveCat, title: '移动到分类', onChange: function (e) { setDetailMoveCat(e.target.value) } },
              CATS.map(function (c) { return h('option', { key: c, value: c }, '移动到 ' + (CAT_LABELS[c] || c)) })),
            h('button', { key: 'move', type: 'button', className: 'iwb-btn small', disabled: detailMoveCat === detail.category, onClick: moveDetail }, [h(Icon, { key: 'i', name: 'folder', size: 13 }), '移动']),
            h('button', { key: 'del', type: 'button', className: cx('iwb-btn small danger', detailArmed && 'confirm'), onClick: deleteDetail }, [h(Icon, { key: 'i', name: 'trash', size: 13 }), detailArmed ? '确认删除' : '删除']),
          ]),
        ]),
      ])

  const assetView = h('div', {
    key: 'assets',
    className: cx('iwb-library-layout iwb-library-studio', !detail && !detailLoading && 'iwb-library-layout-no-detail'),
    style: { '--tile-size': density + 'px', '--tile-fit': fit },
    onDragEnter: onDragEnter,
    onDragOver: onDragOver,
    onDragLeave: onDragLeave,
    onDrop: onDrop,
  }, [
    h('aside', { key: 'side', className: 'iwb-side iwb-lib-side' }, [
      h('div', { key: 'nav', className: 'iwb-lib-nav' }, [
        h('div', { key: 'cats', className: 'iwb-lib-nav-section' }, [
          h('div', { key: 't', className: 'iwb-lib-nav-title' }, '分类'),
          h('button', { key: 'all', type: 'button', className: cx('iwb-lib-nav-item', category === 'all' && !favoriteOnly && 'active'), onClick: function () { setCategory('all'); setFavoriteOnly(false) } }, [
            h('span', { key: 'n' }, '全部'), h('span', { key: 'c', className: 'iwb-lib-count' }, String(totalAll)),
          ]),
        ].concat(CATS.map(function (c) {
          return h('button', { key: c, type: 'button', className: cx('iwb-lib-nav-item', category === c && 'active'), onClick: function () { setCategory(c); setFavoriteOnly(false) } }, [
            h('span', { key: 'n' }, CAT_LABELS[c] || c), h('span', { key: 'c', className: 'iwb-lib-count' }, String(Number(counts[c]) || 0)),
          ])
        }))),
        h('div', { key: 'favsec', className: 'iwb-lib-nav-section' }, [
          h('button', { key: 'fav', type: 'button', className: cx('iwb-lib-nav-item', favoriteOnly && 'active'), onClick: function () { setFavoriteOnly(function (v) { return !v }) } }, [
            h('span', { key: 'n' }, '收藏'), h('span', { key: 'c', className: 'iwb-lib-count' }, String(favoriteCount)),
          ]),
        ]),
        h('div', { key: 'tags', className: 'iwb-lib-nav-section' }, [
          h('div', { key: 't', className: 'iwb-lib-nav-title' }, '标签'),
          tagFacets.length === 0 ? h('div', { key: 'none', className: 'iwb-empty-sub', style: { padding: '2px 4px' } }, '暂无标签') : null,
          h('div', { key: 'chips', className: 'iwb-lib-tag-list' }, visibleTagFacets.map(function (t) {
            const active = tag && tag.toLowerCase() === t.name.toLowerCase()
            return h('button', { key: t.name, type: 'button', className: cx('iwb-chip', active && 'active'), onClick: function () { setTag(active ? '' : t.name) } }, t.name + ' ' + t.count)
          }).concat(tag ? [h('button', { key: 'clear', type: 'button', className: 'iwb-chip', onClick: function () { setTag('') } }, '清除标签')] : [])),
          tagFacets.length > 8 ? h('button', {
            key: 'more', type: 'button', className: 'iwb-link-btn iwb-lib-tag-toggle', 'aria-expanded': tagsExpanded,
            onClick: function () { setTagsExpanded(function (v) { return !v }) },
          }, tagsExpanded ? '收起标签' : '展开全部 ' + tagFacets.length + ' 个') : null,
        ]),
      ]),
    ]),
    h('main', { key: 'main', className: 'iwb-canvas iwb-lib-main' }, [
      h('header', { key: 'gallery-head', className: 'iwb-lib-gallery-head' }, [
        h('strong', { key: 'title' }, favoriteOnly ? '我的收藏' : CAT_LABELS[category] || '全部素材'),
        h('span', { key: 'count' }, total + ' 项'),
        h('label', { key: 'scale' }, ['缩略图', h('input', {
          key: 'range', type: 'range', min: 124, max: 288, step: 4, value: density, 'aria-label': '缩略图大小',
          onChange: e => setDensity(Number(e.target.value)),
        })]),
        h('button', { key: 'fit', type: 'button', className: 'iwb-btn small', onClick: () => setFit(fit === 'contain' ? 'cover' : 'contain') },
          fit === 'contain' ? '切换铺满' : '显示全图'),
      ]),
      h('div', { key: 'toolbar', className: 'iwb-lib-toolbar', role: 'toolbar', 'aria-label': '素材库工具栏' }, [
        h(SearchInput, {
          key: 'q', className: 'iwb-lib-search', value: query, placeholder: '搜索名称、标签、描述',
          onChange: function (e) { setQuery(e.target.value) },
          onClear: function () { setQuery('') },
        }),
        h('select', { key: 'sort', className: 'iwb-input small iwb-lib-sort', value: sort, title: '排序', 'aria-label': '排序', onChange: function (e) { setSort(e.target.value) } },
          LIB_SORT_OPTIONS.map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) })),
        h('button', { key: 'ref', type: 'button', className: 'iwb-btn small', disabled: refreshing || loading, onClick: function () { refreshAll(false) } }, [
          h(Icon, { key: 'i', name: 'refresh', size: 13, className: refreshing ? 'iwb-spinning' : undefined }),
          refreshing ? '刷新中…' : '刷新',
        ]),
        h('button', {
          key: 'pickall', type: 'button', className: 'iwb-btn tiny', disabled: !items.length, onClick: toggleAll,
          title: '只全选当前已加载的素材；未加载的请先点「加载更多」',
        }, [
          h(Icon, { key: 'i', name: allChecked ? 'x' : 'check', size: 12 }),
          allChecked ? '取消全选（已加载）' : '全选已加载',
        ]),
        items.length < total && h('span', { key: 'cnt', className: 'iwb-lib-count-text' }, '已加载 ' + items.length + ' / ' + total),
      ]),
      selectedItems.length ? h('div', { key: 'batch', className: 'iwb-lib-batchbar', role: 'toolbar', 'aria-label': '素材库批量操作' }, [
        h('span', { key: 'n', className: 'iwb-lib-batch-count' }, '已选 ' + selectedItems.length + ' 项'),
        plan && h('button', { key: 'tray', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy || checking,
          onClick: () => {
            setTray(prev => prev.concat(selectedItems.filter(item => !prev.some(e => libraryKey(e) === libraryKey(item)))))
            setChecked({})
            setBatchArmed(false)
          } }, '加入选材'),
        h('select', { key: 'cat', className: 'iwb-input small', value: batchCat, disabled: batchBusy, onChange: function (e) { setBatchCat(e.target.value) } },
          CATS.map(function (c) { return h('option', { key: c, value: c }, CAT_LABELS[c] || c) })),
        h('button', { key: 'move', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: batchMove }, batchBusy ? '处理中…' : '移动到'),
        h('button', { key: 'fav', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: batchFavorite }, '收藏'),
        h('button', { key: 'del', type: 'button', className: cx('iwb-btn tiny danger', batchArmed && 'confirm'), disabled: batchBusy, onClick: batchDelete }, batchArmed ? '再次点击确认删除' : '删除'),
        h('button', { key: 'clear', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: function () { setChecked({}); setBatchArmed(false) } }, '取消选择'),
      ]) : null,
      h('div', { key: 'content', className: 'iwb-library-content' }, [
        error ? h('div', { key: 'err', className: 'iwb-empty-online-error' }, h(IssueNotice, {
          error: error, onRetry: function () { loadPage(0, false) }, copyId: 'asset-load',
        }))
          : loading && !items.length ? h(Skeleton, { key: 'loading', count: 6, kind: 'card', className: 'iwb-library-skeleton', label: '读取素材库' })
            : items.length === 0 ? h(EmptyState, {
              key: 'empty',
              className: 'iwb-library-empty',
              icon: 'folder',
              iconSize: 30,
              title: assetFiltering ? '没有匹配的素材' : '素材库还是空的',
              desc: assetFiltering ? '清空筛选或换个关键词。' : '导入图片，或用 AI 提取素材',
              actions: [
                assetFiltering ? h('button', { key: 'reset', type: 'button', className: 'iwb-btn small', onClick: clearAssetFilters }, '清空筛选') : null,
                h('button', { key: 'add', type: 'button', className: 'iwb-btn small', onClick: function () { openAdd([]) } }, '添加素材'),
                h('button', { key: 'ext', type: 'button', className: 'iwb-btn small primary', onClick: function () { setExtractOpen(true) } }, 'AI 提取素材'),
              ],
            })
              : h(React.Fragment, { key: 'grid-wrap' }, [
                h('div', { key: 'grid', className: 'iwb-library-grid' }, items.map(function (item) {
                const key = libraryKey(item)
                const order = tray.findIndex(e => libraryKey(e) === key)
                return h(LibraryCard, {
                  key: key, itemKey: key, item: item,
                  selected: selectedKey === key,
                  checked: !!checked[key],
                  order: order,
                  canTray: !!plan,
                  onSelect: stableSelectEntry,
                  onToggleChecked: stableToggleChecked,
                  onToggleFavorite: stableToggleFavorite,
                  onToggleTray: stableToggleTray,
                  onOpenPreview: stableOpenDetailGallery,
                })
                })),
              ]),
      ]),
      plan && tray.length > 0 && h('section', { key: 'tray', className: 'iwb-tray', 'aria-label': '待加入创作的素材' }, [
        h('div', { key: 'items', className: 'iwb-tray-items' }, plan.rows.map(({ entry, slot, error }, i) =>
          h('button', {
            key: libraryKey(entry), type: 'button', className: error ? 'invalid' : '', title: entry.name + ' · 点击移除',
            onClick: () => toggleTray(entry),
          }, [
            h(Img, { key: 'img', path: libraryPath(entry), alt: entry.name }),
            h('span', { key: 'name' }, (i + 1) + ' · ' + (error || slotLabel(slot))),
            h(Icon, { key: 'remove', name: 'x', size: 13 }),
          ]))),
        h('div', { key: 'bar', className: 'iwb-row' }, [
          h('strong', { key: 'count', 'aria-live': 'polite' }, plan.valid
            ? '待加入 ' + tray.length + ' 张 · 加入后还可选 ' + (plan.available - tray.length) + ' 张'
            : '已选 ' + tray.length + ' 张 · 请检查 ' + plan.rows.filter(row => row.error).length + ' 项'),
          h('select', { key: 'target', className: 'iwb-input small', value: target, 'aria-label': '选材目标槽位', onChange: e => setTarget(e.target.value) },
            ['', ...context.modeDef.slots.filter(slot => slot !== 'base')].map(slot => h('option', { key: slot, value: slot }, slot ? slotLabel(slot) : '按类别分配'))),
          h('button', { key: 'clear', type: 'button', className: 'iwb-btn small', onClick: () => setTray([]) }, '清空选材'),
          h('button', { key: 'apply', type: 'button', className: 'iwb-btn small primary', disabled: checking || !plan.valid, onClick: applyTray }, checking ? '核对中…' : '带入当前创作'),
        ]),
      ]),
      items.length < total ? h('div', { key: 'more', className: 'iwb-lib-more' }, [
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', disabled: loadingMore, onClick: function () { loadPage(items.length, true) } }, loadingMore ? '加载中…' : '加载更多（已显示 ' + items.length + ' / ' + total + '）'),
      ]) : null,
    ]),
    detail || detailLoading ? h('aside', { key: 'detail', className: 'iwb-right iwb-lib-detail' }, detailPanel) : null,
    dragOver ? h('div', { key: 'dropmask', className: 'iwb-lib-dropmask' }, [h(Icon, { key: 'i', name: 'upload', size: 28 }), h('div', { key: 'a' }, '松开导入图片 / 文件夹到素材库')]) : null,
    editEntry ? h(AssetEditModal, { key: 'edit-' + libraryKey(editEntry), entry: editEntry, toast: toast, onClose: function () { setEditEntry(null) }, onSave: saveEdit }) : null,
    addModal ? h(AddMaterialModal, { key: 'add-modal', files: addModal.files, category: addModal.category, toast: toast, onClose: function () { setAddModal(null) }, onImported: handleImported }) : null,
    reextractState ? h(ReferenceAnalyzeModal, {
      key: 'reextract',
      state: reextractState,
      onClose: function () { setReextractState(null) },
      onRetry: function () { if (detail) openReextract(detail, activeDetailFile || detail.cover || '') },
      onUpdateEntry: applyReextract,
      entryActionLabel: '更新素材信息',
    }) : null,
    extractOpen ? h('div', { key: 'extract-modal', className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) requestCloseExtract() } },
      h('div', { className: 'iwb-modal iwb-extract-modal', ref: extractDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': 'AI 提取素材' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-modal-title' }, 'AI 提取素材'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '上传或选择生成结果；调用当前生图模型提取干净素材并写入素材库（可能计费）'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 AI 提取素材', title: extractRunning ? '后台继续执行并关闭' : '关闭', onClick: requestCloseExtract }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-extract-body' }, h(AssetWorkspace, {
          embedded: true,
          history: history,
          presets: presets,
          activePresetId: activePresetId,
          toast: toast,
          onRefresh: function () { notifyChanged() },
          onRunningChange: setExtractRunning,
          onSaved: handleSavedAsset,
          onRoleCreated: props.onRoleCreated,
        })),
      ])) : null,
  ])
  return h('div', { key: 'asset-page', className: 'iwb-asset-page' }, [
    modeBar,
    activeTab === 'works' ? worksView : assetView,
  ])
}

export { AssetLibraryWorkspace }
