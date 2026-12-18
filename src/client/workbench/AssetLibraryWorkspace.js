// 本地素材库管理工作区。
import { apiDelete, apiGet, apiPost, apiPut, cx, hasFileDrop, isImageFile, readDroppedFiles } from '../shared/api.js'
import { CATS, CAT_LABELS, LIB_ASSET_TYPES, LIB_PAGE_SIZE, LIB_SORT_OPTIONS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { libraryFilePath, libraryKey, libraryPath } from '../shared/paths.js'
import { React, h, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { Icon, Img, SearchInput, useDialogA11y } from '../shared/ui.js'
import { ReferenceAnalyzeModal } from '../modals/ReferenceAnalyzeModal.js'
import { AssetWorkspace } from './AssetWorkspace.js'
import { AddMaterialModal, AssetEditModal } from './HistoryModals.js'

function AssetLibraryWorkspace(props) {
  const toast = props.toast
  const onChanged = props.onChanged
  const onAnalyzeReference = props.onAnalyzeReference
  const history = props.history || []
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
  const [batchCat, setBatchCat] = useState('outfits')
  const [batchArmed, setBatchArmed] = useState(false)
  const [batchBusy, setBatchBusy] = useState(false)
  const [editEntry, setEditEntry] = useState(null)
  const [addModal, setAddModal] = useState(null)
  const [extractOpen, setExtractOpen] = useState(false)
  const [reextractState, setReextractState] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const querySeq = useRef(0)
  const detailSeq = useRef(0)
  const dragDepth = useRef(0)
  const extractDialogRef = useRef(null)
  useDialogA11y(extractOpen, function () { setExtractOpen(false) }, extractDialogRef)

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
      if (toast) toast('已根据 AI 重新提取结果更新素材信息', 'success')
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

  async function batchMove() {
    if (batchBusy || !selectedItems.length) return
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

  const totalAll = CATS.reduce(function (n, c) { return n + (Number(counts[c]) || 0) }, 0)
  const detailImages = (detail && detail.images) || []
  const activeDetailFile = detail ? (detailFile || detail.cover || (detailImages[0] && detailImages[0].file) || '') : ''

  const detailPanel = detailLoading && !detail
    ? h('div', { className: 'iwb-empty', style: { margin: 'auto' } }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取素材详情…'])
    : !detail
      ? h('div', { className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
        h(Icon, { key: 'i', name: 'image', size: 30 }),
        h('div', { key: 'a' }, '选择一个素材查看详情'),
        h('div', { key: 'b', className: 'iwb-empty-sub' }, '支持编辑名称、标签、描述、封面、部件，移动分类或批量管理'),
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
            onClick: function () { if (props.onOpenImage && activeDetailFile) props.onOpenImage(libraryFilePath(detail, activeDetailFile), detail.name) },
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
              key: 'analyze', type: 'button', className: 'iwb-btn', title: '用 DSH 视觉模型理解当前素材图片',
              onClick: function () {
                const file = activeDetailFile || detail.cover || (detailImages[0] && detailImages[0].file) || ''
                onAnalyzeReference({ type: 'library', category: detail.category, id: detail.id, file: file, name: detail.name, path: libraryFilePath(detail, file) })
              },
            }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), 'AI 理解']) : null,
            h('button', {
              key: 'reextract', type: 'button', className: 'iwb-btn', title: '用 DSH 视觉模型重新提取分类、名称、标签与描述',
              disabled: !detail || detailLoading,
              onClick: function () {
                setReextractState(null)
                openReextract(detail, activeDetailFile || detail.cover || (detailImages[0] && detailImages[0].file) || '')
              },
            }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '重新提取']),
          ]),
          h('div', { key: 'row2', className: 'iwb-lib-foot-row' }, [
            h('select', { key: 'cat', className: 'iwb-input small', value: detailMoveCat, title: '移动到分类', onChange: function (e) { setDetailMoveCat(e.target.value) } },
              CATS.map(function (c) { return h('option', { key: c, value: c }, '移动到 ' + (CAT_LABELS[c] || c)) })),
            h('button', { key: 'move', type: 'button', className: 'iwb-btn small', disabled: detailMoveCat === detail.category, onClick: moveDetail }, [h(Icon, { key: 'i', name: 'folder', size: 13 }), '移动']),
            h('button', { key: 'del', type: 'button', className: cx('iwb-btn small danger', detailArmed && 'confirm'), onClick: deleteDetail }, [h(Icon, { key: 'i', name: 'trash', size: 13 }), detailArmed ? '确认删除' : '删除']),
          ]),
        ]),
      ])

  return h('div', {
    className: 'iwb-library-layout',
    onDragEnter: onDragEnter,
    onDragOver: onDragOver,
    onDragLeave: onDragLeave,
    onDrop: onDrop,
  }, [
    h('aside', { key: 'side', className: 'iwb-side iwb-lib-side' }, [
      h('div', { key: 'head', className: 'iwb-side-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', className: 'iwb-side-title' }, '素材库'),
          h('div', { key: 'b', className: 'iwb-side-sub' }, '统一管理本地素材'),
        ]),
      ]),
      h('div', { key: 'actions', className: 'iwb-lib-side-actions', role: 'toolbar', 'aria-label': '素材库操作' }, [
        h('button', { key: 'add', type: 'button', className: 'iwb-btn small', onClick: function () { openAdd([]) } }, [h(Icon, { key: 'i', name: 'plus', size: 13 }), '添加素材']),
        h('button', { key: 'ext', type: 'button', className: 'iwb-btn small primary', onClick: function () { setExtractOpen(true) } }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), 'AI 提取']),
      ]),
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
          h('div', { key: 'chips', className: 'iwb-lib-tag-list' }, tagFacets.map(function (t) {
            const active = tag && tag.toLowerCase() === t.name.toLowerCase()
            return h('button', { key: t.name, type: 'button', className: cx('iwb-chip', active && 'active'), onClick: function () { setTag(active ? '' : t.name) } }, t.name + ' ' + t.count)
          }).concat(tag ? [h('button', { key: 'clear', type: 'button', className: 'iwb-chip', onClick: function () { setTag('') } }, '清除标签')] : [])),
        ]),
      ]),
    ]),
    h('main', { key: 'main', className: 'iwb-canvas iwb-lib-main' }, [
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
        h('button', { key: 'pickall', type: 'button', className: 'iwb-btn tiny', disabled: !items.length, onClick: toggleAll }, [
          h(Icon, { key: 'i', name: allChecked ? 'x' : 'check', size: 12 }),
          allChecked ? '取消全选' : '全选',
        ]),
        h('span', { key: 'cnt', className: 'iwb-lib-count-text' }, total + ' 个素材'),
      ]),
      selectedItems.length ? h('div', { key: 'batch', className: 'iwb-lib-batchbar', role: 'toolbar', 'aria-label': '素材库批量操作' }, [
        h('span', { key: 'n', className: 'iwb-lib-batch-count' }, '已选 ' + selectedItems.length + ' 项'),
        h('select', { key: 'cat', className: 'iwb-input small', value: batchCat, disabled: batchBusy, onChange: function (e) { setBatchCat(e.target.value) } },
          CATS.map(function (c) { return h('option', { key: c, value: c }, CAT_LABELS[c] || c) })),
        h('button', { key: 'move', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: batchMove }, batchBusy ? '处理中…' : '移动到'),
        h('button', { key: 'fav', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: batchFavorite }, '收藏'),
        h('button', { key: 'del', type: 'button', className: cx('iwb-btn tiny danger', batchArmed && 'confirm'), disabled: batchBusy, onClick: batchDelete }, batchArmed ? '再次点击确认删除' : '删除'),
        h('button', { key: 'clear', type: 'button', className: 'iwb-btn tiny', disabled: batchBusy, onClick: function () { setChecked({}); setBatchArmed(false) } }, '取消选择'),
      ]) : null,
      h('div', { key: 'content', className: 'iwb-library-content' }, [
        error ? h('div', { key: 'err', className: 'iwb-empty' }, [
          h('div', { key: 'a' }, '读取素材库失败'),
          h('div', { key: 'b', className: 'iwb-empty-sub' }, error),
          h('button', { key: 'r', type: 'button', className: 'iwb-btn small', onClick: function () { loadPage(0, false) } }, '重试'),
        ])
          : loading && !items.length ? h('div', { key: 'loading', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 读取素材库…'])
            : items.length === 0 ? h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty' }, [
              h(Icon, { key: 'i', name: 'folder', size: 30 }),
              h('div', { key: 'a' }, query || tag || favoriteOnly || category !== 'all' ? '没有匹配的素材' : '素材库还是空的'),
              h('div', { key: 'b', className: 'iwb-empty-sub' }, '导入图片，或用 AI 从参考图中提取干净素材'),
              h('div', { key: 'acts', className: 'iwb-row' }, [
                h('button', { key: 'add', type: 'button', className: 'iwb-btn small', onClick: function () { openAdd([]) } }, '添加素材'),
                h('button', { key: 'ext', type: 'button', className: 'iwb-btn small primary', onClick: function () { setExtractOpen(true) } }, 'AI 提取素材'),
              ]),
            ])
              : h('div', { key: 'grid', className: 'iwb-library-grid' }, items.map(function (item) {
                const key = libraryKey(item)
                const selected = selectedKey === key
                const isChecked = !!checked[key]
                const catLabel = CAT_LABELS[item.category] || item.category
                const rawTypeLabel = LIB_ASSET_TYPES[item.assetType] || ''
                const typeLabel = rawTypeLabel && rawTypeLabel !== catLabel ? rawTypeLabel : ''
                return h('div', {
                  key: key, role: 'button', tabIndex: 0,
                  className: cx('iwb-lib-card', selected && 'active', isChecked && 'checked'),
                  onClick: function () { selectEntry(item) },
                  onKeyDown: function (ev) { if (ev.target !== ev.currentTarget) return; if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectEntry(item) } },
                }, [
                  h('input', { key: 'ck', type: 'checkbox', className: 'iwb-lib-check', checked: isChecked, 'aria-label': '选择 ' + item.name, onClick: function (e) { e.stopPropagation() }, onChange: function () { toggleChecked(key) } }),
                  h('button', { key: 'fav', type: 'button', className: cx('iwb-lib-fav', item.favorite && 'on'), title: item.favorite ? '取消收藏' : '收藏素材', 'aria-label': item.favorite ? '取消收藏' : '收藏素材', onClick: function (e) { e.stopPropagation(); toggleFavorite(item) } }, h(Icon, { name: 'star', size: 14 })),
                  h('div', { key: 'cover', className: 'iwb-lib-cover' }, [
                    h(Img, { key: 'im', path: libraryPath(item), alt: item.name }),
                    item.imageCount > 1 ? h('span', { key: 'n', className: 'iwb-lib-img-count' }, item.imageCount + ' 张') : null,
                  ]),
                  h('div', { key: 'meta', className: 'iwb-lib-card-meta' }, [
                    h('div', { key: 'name', className: 'iwb-lib-card-name', title: item.name }, item.name),
                    h('div', { key: 'tags', className: 'iwb-lib-card-tags' }, [
                      h('span', { key: 'cat', className: 'iwb-pill' }, catLabel),
                      typeLabel ? h('span', { key: 'type', className: 'iwb-pill' }, typeLabel) : null,
                    ].concat((item.tags || []).slice(0, 2).map(function (t, i) { return h('span', { key: 't' + i, className: 'iwb-lib-card-tag' }, t) }))),
                  ]),
                ])
              })),
      ]),
      items.length < total ? h('div', { key: 'more', className: 'iwb-lib-more' }, [
        h('button', { key: 'b', type: 'button', className: 'iwb-btn small', disabled: loadingMore, onClick: function () { loadPage(items.length, true) } }, loadingMore ? '加载中…' : '加载更多（已显示 ' + items.length + ' / ' + total + '）'),
      ]) : null,
    ]),
    h('aside', { key: 'detail', className: 'iwb-right iwb-lib-detail' }, detailPanel),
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
    extractOpen ? h('div', { key: 'extract-modal', className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) setExtractOpen(false) } },
      h('div', { className: 'iwb-modal iwb-extract-modal', ref: extractDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-label': 'AI 提取素材' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-modal-title' }, 'AI 提取素材'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '上传或选择生成结果，调用当前生图模型提取干净素材并保存到素材库'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 AI 提取素材', title: '关闭', onClick: function () { setExtractOpen(false) } }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-extract-body' }, h(AssetWorkspace, {
          embedded: true,
          history: history,
          toast: toast,
          onRefresh: function () { notifyChanged() },
          onSaved: handleSavedAsset,
          onRoleCreated: props.onRoleCreated,
        })),
      ])) : null,
  ])
}

export { AssetLibraryWorkspace }
