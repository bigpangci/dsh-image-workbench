// 左侧素材库面板。
import { rolePrimaryRefOf } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { CAT_LABELS } from '../shared/constants.js'
import { formatTime, slotLabel } from '../shared/format.js'
import { IssueNotice } from '../shared/IssueNotice.js'
import { GAL_LIBS, GalleryThumb, ZoomableImage, galBlobDataUrl, galEnsureLib, galFetchBlob, galFullPath, galRefreshLib, galThumbPath } from '../shared/gallery.js'
import { historyImagePath, libraryPath, roleRefPath } from '../shared/paths.js'
import { React, h, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { clearRefDragPayload, setRefDragPayload } from '../shared/ref-drag.js'
import { slotForShelfAsset } from '../shared/slots.js'
import { Icon, Img, SearchInput, useDialogA11y } from '../shared/ui.js'

const SHELF_CATS = ['outfits', 'scenes', 'props', 'characters', 'poses']

function Shelf(props) {
  const library = props.library
  const loading = props.loading
  const category = props.category
  const setCategory = props.setCategory
  const search = props.search
  const setSearch = props.setSearch
  const targetSlot = props.targetSlot
  const onPick = props.onPick
  const onUploadFiles = props.onUploadFiles
  const uploading = props.uploading
  const onPickGallery = props.onPickGallery
  const onManageLibrary = props.onManageLibrary
  const fileInputRef = useRef(null)
  const [tab, setTab] = useState('local')
  const [galLib, setGalLib] = useState('face')
  const [galItems, setGalItems] = useState(null)
  const [galLoading, setGalLoading] = useState(false)
  const [galError, setGalError] = useState('')
  const [galSafe, setGalSafe] = useState(true)
  const [galLimit, setGalLimit] = useState(48)
  const [galPickKey, setGalPickKey] = useState('')
  const [preview, setPreview] = useState(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const previewDialogRef = useRef(null)
  useDialogA11y(!!preview, function () { if (!previewBusy) setPreview(null) }, previewDialogRef)

  const entries = useMemo(function () {
    const q = String(search || '').trim().toLowerCase()
    const out = []
    if (tab === 'local' || tab === 'fav') {
      const src = (library && library.entries) || {}
      for (let i = 0; i < SHELF_CATS.length; i++) {
        const c = SHELF_CATS[i]
        if (category !== 'all' && category !== c) continue
        const list = src[c] || []
        for (let j = 0; j < list.length; j++) {
          const e = Object.assign({ category: c }, list[j])
          if (tab === 'fav' && !e.favorite) continue
          if (q) {
            const hay = [e.name, e.description, e.id].concat(e.tags || [], e.aliases || []).join(' ').toLowerCase()
            if (hay.indexOf(q) < 0) continue
          }
          out.push(e)
        }
        if (category === c) break
      }
      return out
    }
    if (tab === 'roles') {
      const roleList = props.roles || []
      for (let i = 0; i < roleList.length; i++) {
        const role = roleList[i]
        if (!role) continue
        const pr = rolePrimaryRefOf(role)
        if (q) {
          const hay = [role.name, role.appearance, role.status, role.tags].join(' ').toLowerCase()
          if (hay.indexOf(q) < 0) continue
        }
        const roleTags = String(role.tags || '').split(/[，,]/).map(function (x) { return x.trim() }).filter(Boolean)
        out.push({
          category: 'roles', id: role.id, virtual: 'role',
          name: role.name || '未命名角色',
          description: role.appearance || role.face || '',
          tags: [role.status || '草稿'].concat(roleTags).slice(0, 2),
          path: pr ? roleRefPath(role.id, pr.id) : '',
          roleId: role.id,
          role: role,
          roleStatus: role.status || '草稿',
          refsCount: Array.isArray(role.refs) ? role.refs.length : (Number(role.refsCount) || 0),
        })
      }
      return out
    }
    if (tab === 'history') {
      const hist = props.history || []
      for (let i = 0; i < hist.length; i++) {
        const record = hist[i]
        if (!record || record.status !== 'done' || !Array.isArray(record.files)) continue
        for (let j = 0; j < record.files.length; j++) {
          const prompt = String(record.prompt || '').trim()
          if (q) {
            const hay = [prompt, record.mode, record.id].join(' ').toLowerCase()
            if (hay.indexOf(q) < 0) continue
          }
          out.push({
            category: 'history', id: record.id + ':' + j, virtual: 'history',
            name: prompt ? (prompt.length > 26 ? prompt.slice(0, 26) + '…' : prompt) : ('生成结果 ' + (j + 1)),
            description: prompt,
            tags: [record.mode || '生成', formatTime(record.createdAt)].filter(Boolean),
            path: historyImagePath(record.id, j),
            record: record, index: j,
          })
        }
      }
      return out
    }
    return out
  }, [library, category, search, tab, props.roles, props.history])

  function onFiles(ev) {
    const files = ev.target.files ? Array.from(ev.target.files) : []
    ev.target.value = ''
    if (files.length) onUploadFiles(files)
  }

  // 在线图库懒加载
  useEffect(function () {
    if (tab !== 'online') return
    let alive = true
    setGalLoading(true)
    setGalError('')
    setGalLimit(48)
    galEnsureLib(galLib).then(function (items) {
      if (alive) setGalItems(items)
    }).catch(function (e) {
      if (alive) { setGalItems(null); setGalError(String(e.message || e)) }
    }).finally(function () { if (alive) setGalLoading(false) })
    return function () { alive = false }
  }, [tab, galLib])

  const galleryFiltered = useMemo(function () {
    let list = galItems || []
    if (galSafe) list = list.filter(function (it) { return !it.nsfw })
    const q = String(search || '').trim().toLowerCase()
    if (q) list = list.filter(function (it) { return String(it.search || '').indexOf(q) >= 0 || String(it.title || '').toLowerCase().indexOf(q) >= 0 })
    return list
  }, [galItems, galSafe, search])

  async function refreshGallery() {
    setGalLoading(true)
    setGalError('')
    try {
      const items = await galRefreshLib(galLib)
      setGalItems(items)
      setGalLimit(48)
    } catch (e) {
      setGalItems(null)
      setGalError(String(e.message || e))
    } finally { setGalLoading(false) }
  }

  async function pickGallery(item) {
    if (galPickKey) return
    const key = item.lib + ':' + item.id
    setGalPickKey(key)
    try {
      const rel = galFullPath(item)
      if (!rel) throw new Error('该条目缺少图片地址')
      const blob = await galFetchBlob(rel)
      const dataUrl = await galBlobDataUrl(blob)
      const ext = ((blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'))
      const safeId = String(item.angles && item.angles[item.cur] ? item.angles[item.cur].id : item.id).replace(/[^\w\-]+/g, '_').slice(0, 40)
      const name = 'online-' + item.lib + '-' + safeId + '.' + ext
      await onPickGallery(item, dataUrl, name)
      return true
    } catch (e) {
      props.onError && props.onError('加载在线参考失败：' + String(e.message || e))
      return false
    } finally { setGalPickKey('') }
  }

  async function confirmPreview() {
    if (!preview || previewBusy) return
    if (preview.virtual === 'online') {
      if (galPickKey) return
      setPreviewBusy(true)
      try {
        const ok = await pickGallery(preview.item)
        if (ok) setPreview(null)
      } finally { setPreviewBusy(false) }
      return
    }
    const e = preview.entry
    setPreview(null)
    if (e.virtual === 'role') {
      if (props.onPickRole) props.onPickRole(e.roleId)
    } else if (e.virtual === 'history') {
      if (props.onPickHistory) props.onPickHistory(e.record, e.index)
    } else if (onPick) {
      onPick(e)
    }
  }

  const roleCount = (props.roles || []).length
  const historyCount = (props.history || []).reduce(function (n, r) { return n + ((r && Array.isArray(r.files)) ? r.files.length : 0) }, 0)
  const libraryRoot = props.libraryRoot || '~/.dsh/image-studio/library/'
  const emptyTitle = tab === 'roles' ? '角色库还没有角色' : tab === 'history' ? '还没有生成结果' : ((category === 'all' && !search) ? '本地素材为空' : '没有匹配的素材')
  const emptySub = tab === 'roles'
    ? '去「角色库」新建角色'
    : tab === 'history'
      ? '在「图片创作」生成后会出现在这里'
      : (category === 'all' && !search && (roleCount || historyCount))
        ? (roleCount ? '角色库有 ' + roleCount + ' 个角色' : '') + (roleCount && historyCount ? '，' : '') + (historyCount ? '生成结果有 ' + historyCount + ' 张' : '') + '，可在上方标签查看；本地素材放到 ' + libraryRoot
        : '可以直接上传参考图；或把素材放到 ' + libraryRoot
  const emptyActionButtons = []
  if (String(search || '').trim()) {
    emptyActionButtons.push(h('button', { key: 'clear-search', type: 'button', className: 'iwb-btn small', onClick: function () { if (typeof setSearch === 'function') setSearch('') } }, '清空搜索'))
  }
  if (tab !== 'roles' && tab !== 'history' && category && category !== 'all') {
    emptyActionButtons.push(h('button', { key: 'all-cat', type: 'button', className: 'iwb-btn small', onClick: function () { if (typeof setCategory === 'function') setCategory('all') } }, '查看全部分类'))
  }
  const emptyActionsNode = emptyActionButtons.length ? h('div', { key: 'acts', className: 'iwb-empty-actions' }, emptyActionButtons) : null
  const usedCounts = {}
  const slotState = props.slots || {}
  Object.keys(slotState).forEach(function (slot) {
    (slotState[slot] || []).forEach(function (r) {
      if (!r) return
      if (r.type === 'library' && r.category && r.id) {
        const k = r.category + ':' + r.id
        usedCounts[k] = (usedCounts[k] || 0) + 1
      }
    })
  })
  function shelfCard(config) {
    return h('button', {
      key: config.key, type: 'button',
      className: cx('iwb-shelf-card', config.className, config.used && 'is-used'),
      title: config.title,
      disabled: !!config.disabled,
      draggable: !!config.draggable,
      onDragStart: config.onDragStart,
      onDragEnd: config.onDragEnd || clearRefDragPayload,
      onClick: config.onClick,
    }, [
      h('span', { key: 'thumb', className: 'iwb-shelf-card-thumb' }, [
        config.thumb,
        config.used ? h('span', { key: 'used', className: 'iwb-shelf-card-used' }, [
          h(Icon, { key: 'i', name: 'check', size: 11 }),
          String(config.used),
        ]) : null,
        h('span', { key: 'add', className: 'iwb-shelf-card-add', 'aria-hidden': true }, h(Icon, { key: 'i', name: 'plus', size: 13 })),
      ]),
      h('span', { key: 'meta', className: 'iwb-shelf-card-meta' }, [
        h('b', { key: 'name', className: 'iwb-shelf-card-name', title: config.name }, config.name),
        config.sub ? h('small', { key: 'sub', className: 'iwb-shelf-card-sub', title: config.subTitle || config.sub }, config.sub) : null,
      ]),
    ])
  }
  const roleList = entries.length === 0
    ? h('div', { className: 'iwb-empty' }, [
      h('div', { key: 'a' }, emptyTitle),
      h('div', { key: 'b', className: 'iwb-empty-sub' }, emptySub),
      emptyActionsNode,
    ])
    : entries.map(function (e) {
      const statusLabel = e.role && e.role.status === '已锁定' ? '已锁定' : (e.roleStatus || '草稿')
      const roleSub = statusLabel + ' · ' + (e.refsCount || 0) + ' 张'
      return shelfCard({
        key: e.id, className: 'iwb-shelf-card-role',
        title: '关联角色「' + e.name + '」到参考槽位',
        onClick: function () { if (props.onPickRole) props.onPickRole(e.roleId) },
        thumb: e.path
          ? h(Img, { path: e.path, alt: e.name })
          : h('span', { key: 'ph', className: 'iwb-shelf-card-ph' }, h(Icon, { key: 'i', name: 'user', size: 24 })),
        name: e.name,
        sub: roleSub,
        subTitle: statusLabel + ' / 参考 ' + (e.refsCount || 0) + ' 张',
      })
    })
  const localList = (tab === 'local' && loading)
    ? h('div', { className: 'iwb-empty' }, '读取本地素材库…')
    : entries.length === 0
      ? h('div', { className: 'iwb-empty' }, [
        h('div', { key: 'a' }, emptyTitle),
        h('div', { key: 'b', className: 'iwb-empty-sub' }, emptySub),
        emptyActionsNode,
      ])
      : entries.map(function (e) {
        const key = e.category + ':' + e.id
        const virtual = !!e.virtual
        const thumbPath = virtual ? e.path : libraryPath(e)
        const canDrag = virtual ? e.virtual === 'history' : true
        const used = usedCounts[key] || 0
        const rawTags = Array.isArray(e.tags) ? e.tags : String(e.tags || '').split(/[，,]/).map(function (x) { return x.trim() }).filter(Boolean)
        const sub = String(e.description || '').trim() || rawTags.slice(0, 2).join(' · ') || CAT_LABELS[e.category] || ''
        return shelfCard({
          key: key, className: 'iwb-shelf-card-entry', used: used,
          title: '点击加入参考槽位，或拖到指定槽位',
          draggable: canDrag,
          onDragStart: function (ev) {
            if (!canDrag || !ev.dataTransfer) return
            let payload = null
            if (e.virtual === 'history' && e.record) {
              payload = { kind: 'history', id: e.record.id, index: e.index || 0, name: e.name, prompt: e.record.prompt || e.description || '' }
            } else if (!e.virtual) {
              payload = {
                kind: 'library',
                entry: {
                  category: e.category,
                  id: e.id,
                  name: e.name,
                  description: e.description || '',
                  cover: e.cover || (e.images && e.images[0] && e.images[0].file) || '',
                  images: Array.isArray(e.images) ? e.images.slice(0, 1) : [],
                },
              }
            }
            if (!payload) { ev.preventDefault(); return }
            ev.dataTransfer.effectAllowed = 'copy'
            ev.dataTransfer.setData('application/x-iwb-ref', JSON.stringify(payload))
            ev.dataTransfer.setData('text/plain', e.name || '')
            setRefDragPayload(payload)
          },
          onDragEnd: clearRefDragPayload,
          onClick: function () {
            if (e.virtual === 'role') {
              if (props.onPickRole) props.onPickRole(e.roleId)
            } else if (e.virtual === 'history') {
              if (props.onPickHistory) props.onPickHistory(e.record, e.index)
            } else if (onPick) {
              onPick(e)
            }
          },
          thumb: thumbPath
            ? h(Img, { path: thumbPath, alt: e.name })
            : h('span', { key: 'init', className: 'iwb-shelf-card-ph' }, String(e.name || '角').slice(0, 1)),
          name: e.name,
          sub: sub,
        })
      })

  const localListWithMore = (tab === 'local' && entries.length > 0 && props.onLoadMoreLibrary)
    ? h(React.Fragment, null, [
      localList,
      props.libraryHasMore
        ? h('button', {
          key: 'library-more', type: 'button', className: 'iwb-btn small',
          style: { margin: '6px 0', flexShrink: 0 }, disabled: !!props.libraryLoadingMore,
          onClick: props.onLoadMoreLibrary,
        }, props.libraryLoadingMore ? '加载中…' : '加载更多素材')
        : null,
    ])
    : localList

  const onlineList = tab === 'online'
    ? [
      h('div', { key: 'galchips', className: 'iwb-chip-row', style: { padding: '0 0 8px' } }, GAL_LIBS.map(function (x) {
        return h('button', {
          key: x[0], type: 'button',
          className: cx('iwb-chip', galLib === x[0] && 'active'),
          onClick: function () { setGalLib(x[0]) },
        }, x[1])
      }).concat([
        h('button', {
          key: 'safe', type: 'button',
          className: cx('iwb-chip', galSafe && 'active'),
          title: '过滤敏感内容',
          onClick: function () { setGalSafe(function (v) { return !v }) },
        }, galSafe ? '安全过滤 · 开' : '安全过滤 · 关'),
        h('button', { key: 'refresh', type: 'button', className: 'iwb-chip', title: '刷新在线数据', onClick: refreshGallery }, '刷新'),
      ])),
      galLoading
          ? h('div', { key: 'gl', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 加载在线图库…'])
          : galError
            ? h('div', { key: 'ge', className: 'iwb-empty-online-error' }, h(IssueNotice, {
              error: galError, onRetry: refreshGallery, copyId: 'gallery-error',
            }))
            : galleryFiltered.length === 0
              ? h('div', { key: 'g0', className: 'iwb-empty' }, [
                h('div', { key: 'a' }, '没有匹配的在线参考'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, '清空搜索、切换图库或关闭安全过滤后再试。'),
                h('div', { key: 'acts', className: 'iwb-empty-actions' }, [
                  String(search || '').trim() ? h('button', { key: 'clear', type: 'button', className: 'iwb-btn small', onClick: function () { if (typeof setSearch === 'function') setSearch('') } }, '清空搜索') : null,
                  !galSafe ? h('button', { key: 'safe', type: 'button', className: 'iwb-btn small', onClick: function () { setGalSafe(true) } }, '开启安全过滤') : null,
                  h('button', { key: 'refresh', type: 'button', className: 'iwb-btn small', onClick: refreshGallery }, '刷新图库'),
                ]),
              ])
            : galleryFiltered.slice(0, galLimit).map(function (it) {
              const key = it.lib + ':' + it.id
              const angle = it.angles && it.angles[it.cur] ? it.angles[it.cur].angle : ''
              const tagText = [it.cat, it.cat2, angle].filter(Boolean).join(' · ') || it.lib
              const sub = galPickKey === key ? '加入中…' : tagText
              return shelfCard({
                key: key, className: 'iwb-shelf-card-online',
                title: [it.title, it.cat, it.cat2, it.desc].filter(Boolean).join(' · '),
                disabled: !!galPickKey,
                onClick: function () {
                  setPreview({
                    virtual: 'online',
                    item: it,
                    name: it.title || it.id,
                    kindLabel: '在线' + ((GAL_LIBS.find(function (x) { return x[0] === it.lib }) || ['', '参考'])[1]),
                    tags: [it.cat, it.cat2, angle].filter(Boolean),
                    description: it.desc || '',
                    path: galThumbPath(it),
                  })
                },
                thumb: h(GalleryThumb, { path: galThumbPath(it), alt: it.title || '' }),
                name: it.title || it.id,
                sub: sub,
                subTitle: tagText,
              })
            }),
      galleryFiltered.length > galLimit
        ? h('button', { key: 'more', type: 'button', className: 'iwb-btn small', style: { marginTop: '2px' }, onClick: function () { setGalLimit(function (n) { return n + 48 }) } }, '加载更多（剩余 ' + (galleryFiltered.length - galLimit) + '）')
        : null,
      h('div', { key: 'lic', className: 'iwb-gal-license' }, '运行时从公开 CDN 拉取，不打包图片；非 CC0 图库仅供临时参考，不会保存到本地素材库或导出。'),
    ]
    : null

  const libMap = (library && library.entries) || {}
  let localTotal = 0
  let favTotal = 0
  Object.keys(libMap).forEach(function (c) {
    (libMap[c] || []).forEach(function (e) {
      localTotal += 1
      if (e && e.favorite) favTotal += 1
    })
  })
  const histDoneTotal = (props.history || []).filter(function (record) { return record && record.status === 'done' }).length
  const shelfSub = tab === 'online'
    ? '在线参考 · 按类别自动加入对应槽位'
    : tab === 'roles'
      ? '角色库 ' + (props.roles || []).length + ' 个'
      : tab === 'history'
        ? '生成结果 ' + histDoneTotal + ' 条'
        : tab === 'fav'
          ? '收藏 ' + favTotal + ' 项'
          : '本地 ' + localTotal + ' 项'
  const searchPlaceholder = tab === 'online' ? '搜索在线图库描述 / 标签' : '搜索名称或标签'
  const previewSlot = preview && preview.virtual === 'online' && preview.item
    ? slotForShelfAsset('gallery', preview.item.lib, targetSlot, props.modeDef)
    : targetSlot
  return h(React.Fragment, null, [
  h('aside', { key: 'aside', className: cx('iwb-side', 'iwb-side-tab-' + tab) }, [
    h('div', { key: 'heading', className: 'iwb-shelf-heading' }, [
      h('strong', { key: 'title' }, '素材架'),
      h('span', { key: 'slot', title: '当前参考槽位' }, '目标 · ' + slotLabel(targetSlot)),
    ]),
    h('div', { key: 'mode', className: 'iwb-side-tabs' }, [
      h('button', { key: 'local', type: 'button', className: cx('iwb-side-tab', tab === 'local' && 'active'), onClick: function () { setTab('local') }, title: '本地素材库' }, '素材'),
      h('button', { key: 'roles', type: 'button', className: cx('iwb-side-tab', tab === 'roles' && 'active'), onClick: function () { setTab('roles') }, title: '角色库' }, '角色'),
      h('button', { key: 'fav', type: 'button', className: cx('iwb-side-tab', tab === 'fav' && 'active'), onClick: function () { setTab('fav') }, title: '收藏的本地素材' }, '收藏'),
      h('button', { key: 'online', type: 'button', className: cx('iwb-side-tab', tab === 'online' && 'active'), onClick: function () { setTab('online') }, title: '在线参考图库' }, '在线'),
    ]),
    h('div', { key: 'search', className: 'iwb-search-row' }, h(SearchInput, {
      key: 's', value: search, placeholder: searchPlaceholder,
      onChange: function (e) { setSearch(e.target.value) },
      onClear: function () { setSearch('') },
    })),
    tab === 'local' || tab === 'fav' ? h('div', { key: 'tabs', className: 'iwb-chip-row iwb-chip-row-shelf' },
      [['all', '全部']].concat(SHELF_CATS.map(function (c) { return [c, CAT_LABELS[c] === '人物素材' ? '人物' : CAT_LABELS[c]] })).map(function (x) {
        return h('button', {
          key: x[0], type: 'button',
          className: cx('iwb-chip', category === x[0] && 'active'),
          'aria-pressed': category === x[0],
          onClick: function () { setCategory(x[0]) },
        }, x[1])
      }),
    ) : null,
    h('div', { key: 'list', className: 'iwb-shelf-list' }, [
      tab === 'online' ? onlineList : (tab === 'roles' ? roleList : localListWithMore),
    ]),
    h('div', { key: 'foot', className: 'iwb-pane-foot' }, [
      h('span', { key: 'h', className: 'iwb-hint', title: shelfSub }, shelfSub),
      h('button', {
        key: 'u', type: 'button', className: 'iwb-icon-btn tiny iwb-pane-upload',
        disabled: uploading,
        title: uploading ? '上传中…' : '上传参考图并加入当前槽位（不保存到素材库）',
        'aria-label': uploading ? '上传中' : '上传参考图',
        onClick: function () { if (fileInputRef.current) fileInputRef.current.click() },
      }, uploading ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: 'upload', size: 14 })),
      h('input', { key: 'f', ref: fileInputRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onFiles }),
      h('button', {
        key: 'm', type: 'button', className: 'iwb-link-btn',
        onClick: function () { if (onManageLibrary) onManageLibrary() },
      }, ['管理素材库', h(Icon, { key: 'i', name: 'chevronRight', size: 12 })]),
    ]),
  ]),
  preview ? h('div', {
    key: 'preview-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !previewBusy) setPreview(null) },
  }, h('div', { className: 'iwb-modal iwb-preview-modal', ref: previewDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-shelf-preview-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-shelf-preview-title', className: 'iwb-modal-title' }, preview.name || '素材预览'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, [preview.kindLabel].concat(preview.tags || []).filter(Boolean).join(' · ')),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭素材预览', title: '关闭',
        onClick: function () { if (!previewBusy) setPreview(null) },
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-preview-body' }, [
      h('div', { key: 'img', className: 'iwb-preview-img' },
        h(ZoomableImage, { path: preview.path, alt: preview.name || '', kind: preview.virtual === 'online' ? 'gallery' : 'app' })),
      preview.description ? h('div', { key: 'desc', className: 'iwb-preview-desc' }, preview.description) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, preview.virtual === 'online' ? ('确认后下载为临时参考并加入「' + slotLabel(previewSlot) + '」槽位') : '确认后加入当前槽位'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: previewBusy, onClick: function () { setPreview(null) } }, '取消'),
        h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: previewBusy, onClick: confirmPreview }, previewBusy ? '加入中…' : ('使用并加入「' + slotLabel(previewSlot) + '」')),
      ]),
    ]),
  ])) : null,
])
}

export { Shelf }
