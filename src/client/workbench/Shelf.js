// 左侧素材库面板。
import { rolePrimaryRefOf } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { CATS, CAT_LABELS } from '../shared/constants.js'
import { formatTime, slotLabel } from '../shared/format.js'
import { GAL_LIBS, GalleryThumb, ZoomableImage, galBlobDataUrl, galEnsureLib, galFetchBlob, galFullPath, galRefreshLib, galThumbPath } from '../shared/gallery.js'
import { historyImagePath, libraryPath, roleRefPath } from '../shared/paths.js'
import { React, h, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { Icon, Img, SearchInput, useDialogA11y } from '../shared/ui.js'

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
    if (tab === 'local') {
      const src = (library && library.entries) || {}
      for (let i = 0; i < CATS.length; i++) {
        const c = CATS[i]
        if (category !== 'all' && category !== c) continue
        const list = src[c] || []
        for (let j = 0; j < list.length; j++) {
          const e = Object.assign({ category: c }, list[j])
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

  function openPreview(e) {
    const kindLabel = e.category === 'roles' ? '角色库' : e.category === 'history' ? '生成结果' : CAT_LABELS[e.category]
    setPreview({
      virtual: e.virtual || 'local',
      entry: e,
      name: e.name || '素材预览',
      kindLabel: kindLabel,
      tags: e.tags || [],
      description: e.description || '',
      path: e.virtual ? e.path : libraryPath(e),
    })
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
  const localList = (tab === 'local' && loading)
    ? h('div', { className: 'iwb-empty' }, '读取本地素材库…')
    : entries.length === 0
      ? h('div', { className: 'iwb-empty' }, [
        h('div', { key: 'a' }, emptyTitle),
        h('div', { key: 'b', className: 'iwb-empty-sub' }, emptySub),
      ])
      : entries.map(function (e) {
        const key = e.category + ':' + e.id
        const virtual = !!e.virtual
        const thumbPath = virtual ? e.path : libraryPath(e)
        const kindLabel = e.category === 'roles' ? '角色库' : e.category === 'history' ? '生成结果' : CAT_LABELS[e.category]
        return h('button', {
          key: key, type: 'button', className: 'iwb-asset-card',
          title: (e.description ? e.description + ' · ' : '') + '点击预览大图',
          onClick: function () { openPreview(e) },
        }, [
          h('div', { key: 'thumb', className: 'iwb-asset-thumb' }, thumbPath
            ? h(Img, { path: thumbPath, alt: e.name })
            : h('span', { key: 'init' }, String(e.name || '角').slice(0, 1))),
          h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
            h('div', { key: 'n', className: 'iwb-asset-name', title: e.name }, e.name),
            h('div', { key: 't', className: 'iwb-asset-tag' }, kindLabel + (e.tags && e.tags.length ? ' · ' + e.tags.slice(0, 2).join(' / ') : '')),
          ]),
        ])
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
          ? h('div', { key: 'ge', className: 'iwb-empty' }, [
            h('div', { key: 'a' }, '在线图库加载失败'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, galError),
            h('button', { key: 'r', type: 'button', className: 'iwb-btn small', style: { marginTop: '8px' }, onClick: refreshGallery }, '重试'),
          ])
          : galleryFiltered.length === 0
            ? h('div', { key: 'g0', className: 'iwb-empty' }, '没有匹配的在线参考')
            : galleryFiltered.slice(0, galLimit).map(function (it) {
              const key = it.lib + ':' + it.id
              const angle = it.angles && it.angles[it.cur] ? it.angles[it.cur].angle : ''
              return h('button', {
                key: key, type: 'button', className: 'iwb-asset-card',
                title: [it.title, it.cat, it.cat2, it.desc].filter(Boolean).join(' · '),
                disabled: !!galPickKey,
                onClick: function () {
                  setPreview({
                    virtual: 'online',
                    item: it,
                    name: it.title || it.id,
                    kindLabel: '在线参考',
                    tags: [it.cat, it.cat2, angle].filter(Boolean),
                    description: it.desc || '',
                    path: galThumbPath(it),
                  })
                },
              }, [
                h('div', { key: 'thumb', className: 'iwb-asset-thumb' }, h(GalleryThumb, { path: galThumbPath(it), alt: it.title || '' })),
                h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                  h('div', { key: 'n', className: 'iwb-asset-name', title: it.title || it.id }, it.title || it.id),
                  h('div', { key: 't', className: 'iwb-asset-tag' }, [it.cat, it.cat2, angle].filter(Boolean).join(' · ') || it.lib),
                  galPickKey === key ? h('div', { key: 'p', className: 'iwb-asset-tag' }, '加入中…') : null,
                ]),
              ])
            }),
      galleryFiltered.length > galLimit
        ? h('button', { key: 'more', type: 'button', className: 'iwb-btn small', style: { marginTop: '2px' }, onClick: function () { setGalLimit(function (n) { return n + 48 }) } }, '加载更多（剩余 ' + (galleryFiltered.length - galLimit) + '）')
        : null,
      h('div', { key: 'lic', className: 'iwb-gal-license' }, '运行时从公开 CDN 拉取，不打包图片；非 CC0 图库仅供临时参考，不会保存到本地素材库或导出。'),
    ]
    : null

  const shelfSub = tab === 'online'
    ? '在线参考 · 点击加入「' + slotLabel(targetSlot) + '」'
    : tab === 'roles'
      ? '角色库 · 点击关联当前模式'
      : tab === 'history'
        ? '生成结果 · 点击加入「' + slotLabel(targetSlot) + '」'
        : '点击加入「' + slotLabel(targetSlot) + '」槽位'
  const searchPlaceholder = tab === 'online'
    ? '搜索在线图库描述 / 标签'
    : tab === 'roles'
      ? '搜索角色名称、外观、标签'
      : tab === 'history'
        ? '搜索生成提示词、模式'
        : '搜索名称、描述、标签'
  return h(React.Fragment, null, [
  h('aside', { key: 'aside', className: 'iwb-side' }, [
    h('div', { key: 'head', className: 'iwb-side-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-side-title' }, '素材库'),
        h('div', { key: 'b', className: 'iwb-side-sub', title: shelfSub }, shelfSub),
      ]),
      h('div', { key: 'head-actions', className: 'iwb-side-head-actions' }, [
        h('button', {
          key: 'm', type: 'button', className: 'iwb-icon-btn tiny',
          title: '管理素材库', 'aria-label': '管理素材库',
          onClick: function () { if (onManageLibrary) onManageLibrary() },
        }, h(Icon, { name: 'folder', size: 14 })),
        h('button', {
          key: 'u', type: 'button', className: 'iwb-btn small',
          disabled: uploading,
          title: '上传参考图并加入当前槽位（不保存到素材库）',
          onClick: function () { if (fileInputRef.current) fileInputRef.current.click() },
        }, [h(Icon, { key: 'i', name: 'upload', size: 13 }), uploading ? '上传中…' : '上传']),
      ]),
      h('input', { key: 'f', ref: fileInputRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onChange: onFiles }),
    ]),
    h('div', { key: 'mode', className: 'iwb-side-tabs' }, [
      h('button', { key: 'local', type: 'button', className: cx('iwb-side-tab', tab === 'local' && 'active'), onClick: function () { setTab('local') }, title: '本地素材库' }, '本地'),
      h('button', { key: 'roles', type: 'button', className: cx('iwb-side-tab', tab === 'roles' && 'active'), onClick: function () { setTab('roles') }, title: '角色库' }, '角色'),
      h('button', { key: 'history', type: 'button', className: cx('iwb-side-tab', tab === 'history' && 'active'), onClick: function () { setTab('history') }, title: '生成结果' }, '生成'),
      h('button', { key: 'online', type: 'button', className: cx('iwb-side-tab', tab === 'online' && 'active'), onClick: function () { setTab('online') }, title: '在线参考图库' }, '在线'),
    ]),
    h('div', { key: 'search', className: 'iwb-search-row' }, h(SearchInput, {
      key: 's', value: search, placeholder: searchPlaceholder,
      onChange: function (e) { setSearch(e.target.value) },
      onClear: function () { setSearch('') },
    })),
    tab === 'local' ? h('div', { key: 'tabs', className: 'iwb-chip-row iwb-chip-row-shelf' },
      [['all', '全部']].concat(CATS.map(function (c) { return [c, CAT_LABELS[c]] })).map(function (x) {
        return h('button', {
          key: x[0], type: 'button',
          className: cx('iwb-chip', category === x[0] && 'active'),
          'aria-pressed': category === x[0],
          onClick: function () { setCategory(x[0]) },
        }, x[1])
      }),
    ) : null,
    h('div', { key: 'list', className: 'iwb-shelf-list' }, tab === 'online' ? onlineList : localListWithMore),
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
      h('div', { key: 'note', className: 'iwb-foot-note' }, preview.virtual === 'online' ? '确认后下载为临时参考并加入当前槽位' : '确认后加入当前槽位'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: previewBusy, onClick: function () { setPreview(null) } }, '取消'),
        h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: previewBusy, onClick: confirmPreview }, previewBusy ? '加入中…' : ('使用并加入「' + slotLabel(targetSlot) + '」')),
      ]),
    ]),
  ])) : null,
])
}

export { Shelf }
