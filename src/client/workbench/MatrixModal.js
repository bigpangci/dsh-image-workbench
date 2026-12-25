// 矩阵铺镜头：按 角色 × 服装 × 场景 × 姿势 预览并一次写入多个镜头；不调用生图模型。
import { apiGet, apiPost, cx } from '../shared/api.js'
import { ASPECTS, RESOLUTIONS, STYLE_PRESETS } from '../shared/constants.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

function linesOf(text) {
  return String(text || '').split(/\r?\n/).map(function (line) { return line.trim() }).filter(Boolean)
}

function toggleId(list, id) {
  return list.indexOf(id) >= 0 ? list.filter(function (x) { return x !== id }) : list.concat([id])
}

function filterItems(items, query) {
  const q = String(query || '').trim().toLowerCase()
  const list = Array.isArray(items) ? items : []
  if (!q) return list
  return list.filter(function (item) {
    const hay = [item && item.name, item && item.id].concat(item && Array.isArray(item.tags) ? item.tags : []).join(' ').toLowerCase()
    return hay.indexOf(q) >= 0
  })
}

function MatrixChipList(props) {
  const items = filterItems(props.items, props.query).slice(0, 80)
  const selected = Array.isArray(props.selected) ? props.selected : []
  if (!items.length) {
    return h('div', { className: 'iwb-empty-sub iwb-matrix-empty' }, props.loading ? '读取素材库中…' : (props.emptyText || '暂无可选项'))
  }
  return h('div', { className: 'iwb-matrix-chips', role: 'group', 'aria-label': props.label || '' }, items.map(function (item) {
    const active = selected.indexOf(item.id) >= 0
    return h('button', {
      key: item.id, type: 'button', className: cx('iwb-chip', active && 'active'),
      'aria-pressed': active,
      title: item.name || item.id,
      onClick: function () { props.onToggle(item.id) },
    }, item.name || item.id)
  }))
}

function MatrixAxisSection(props) {
  const modes = Array.isArray(props.modes) ? props.modes : []
  const mode = props.mode
  return h('section', { className: 'iwb-matrix-section' }, [
    h('div', { key: 'head', className: 'iwb-matrix-section-head' }, [
      h('div', { key: 'l', className: 'iwb-matrix-section-title' }, props.title),
      h('div', { key: 'm', className: 'iwb-matrix-modes', role: 'group', 'aria-label': props.title + '来源' }, modes.map(function (entry) {
        return h('button', {
          key: entry[0], type: 'button', className: cx('iwb-chip', mode === entry[0] && 'active'),
          'aria-pressed': mode === entry[0],
          onClick: function () { props.onMode(entry[0]) },
        }, entry[1])
      })),
    ]),
    mode === 'library' ? h('div', { key: 'lib', className: 'iwb-matrix-axis-body' }, [
      h('input', {
        key: 'search', type: 'search', className: 'iwb-input small', value: props.query || '',
        placeholder: '搜索' + props.title, 'aria-label': '搜索' + props.title,
        onChange: function (e) { props.onQuery(e.target.value) },
      }),
      h(MatrixChipList, {
        key: 'chips', items: props.items, query: props.query, selected: props.selected,
        loading: props.loading, label: props.title, emptyText: '素材库暂无' + props.title,
        onToggle: props.onToggle,
      }),
      (props.selected || []).length ? h('div', { key: 'count', className: 'iwb-foot-hint' }, '已选 ' + props.selected.length + ' 项') : null,
    ]) : null,
    mode === 'text' ? h('div', { key: 'text', className: 'iwb-matrix-axis-body' }, [
      h('textarea', {
        key: 'ta', className: 'iwb-textarea', rows: 2, value: props.text || '',
        placeholder: props.placeholder || '每行一个',
        'aria-label': props.title + '文字',
        onChange: function (e) { props.onText(e.target.value) },
      }),
      h('div', { key: 'hint', className: 'iwb-foot-hint' }, '每行一个，' + (props.textHint || '保持简短')),
    ]) : null,
    mode === 'inherit' || mode === 'none' ? h('div', { key: 'none', className: 'iwb-foot-hint iwb-matrix-axis-hint' }, props.inheritHint || '不指定') : null,
  ])
}

function MatrixModal(props) {
  const open = !!props.open
  const project = props.project || null
  const rolesProp = Array.isArray(props.roles) ? props.roles : []
  const aspectChoices = Array.isArray(props.aspects) && props.aspects.length ? props.aspects : ASPECTS
  const resolutionChoices = Array.isArray(props.resolutions) && props.resolutions.length ? props.resolutions : RESOLUTIONS
  const [fetchedRoles, setFetchedRoles] = useState([])
  const [library, setLibrary] = useState({ outfits: [], scenes: [], poses: [] })
  const [loadingLib, setLoadingLib] = useState(false)
  const [libError, setLibError] = useState('')
  const [basePrompt, setBasePrompt] = useState('')
  const [roleIds, setRoleIds] = useState([])
  const [roleQuery, setRoleQuery] = useState('')
  const [roleError, setRoleError] = useState('')
  const [outfitMode, setOutfitMode] = useState('inherit')
  const [outfitIds, setOutfitIds] = useState([])
  const [outfitText, setOutfitText] = useState('')
  const [outfitQuery, setOutfitQuery] = useState('')
  const [sceneMode, setSceneMode] = useState('none')
  const [sceneIds, setSceneIds] = useState([])
  const [sceneText, setSceneText] = useState('')
  const [sceneQuery, setSceneQuery] = useState('')
  const [poseMode, setPoseMode] = useState('none')
  const [poseIds, setPoseIds] = useState([])
  const [poseText, setPoseText] = useState('')
  const [poseQuery, setPoseQuery] = useState('')
  const [combo, setCombo] = useState('cartesian')
  const [sample, setSample] = useState(12)
  const [aspect, setAspect] = useState('')
  const [resolution, setResolution] = useState('')
  const [style, setStyle] = useState('')
  const [preview, setPreview] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const previewSeq = useRef(0)
  const lastProjectIdRef = useRef('')
  const busy = previewing || applying
  const roles = rolesProp.length ? rolesProp : fetchedRoles
  const projectId = project && project.id ? String(project.id) : ''

  useDialogA11y(open, function () { if (!busy && props.onClose) props.onClose() }, dialogRef)

  useEffect(function () {
    if (!open) return
    if (lastProjectIdRef.current === projectId) {
      setError('')
      setPreview(null)
      setRoleError('')
      return
    }
    lastProjectIdRef.current = projectId
    previewSeq.current += 1
    setBasePrompt('')
    setRoleIds([])
    setRoleQuery('')
    setRoleError('')
    setOutfitMode('inherit')
    setOutfitIds([])
    setOutfitText('')
    setOutfitQuery('')
    setSceneMode('none')
    setSceneIds([])
    setSceneText('')
    setSceneQuery('')
    setPoseMode('none')
    setPoseIds([])
    setPoseText('')
    setPoseQuery('')
    setCombo('cartesian')
    setSample(12)
    setAspect('')
    setResolution('')
    setStyle('')
    setPreview(null)
    setPreviewing(false)
    setApplying(false)
    setError('')
  }, [open, projectId])

  useEffect(function () {
    if (!open || rolesProp.length) return
    let alive = true
    apiGet('/roles?summary=1&limit=200').then(function (r) {
      if (!alive) return
      setFetchedRoles(r && Array.isArray(r.roles) ? r.roles : [])
    }).catch(function () { /* 角色库读取失败时仍可沿用项目角色阵容 */ })
    return function () { alive = false }
  }, [open, rolesProp.length])

  useEffect(function () {
    if (!open) return
    let alive = true
    setLoadingLib(true)
    setLibError('')
    Promise.all(['outfits', 'scenes', 'poses'].map(function (cat) {
      return apiGet('/library?summary=1&limit=200&offset=0&category=' + cat).then(function (r) {
        return [cat, r && Array.isArray(r.items) ? r.items : []]
      }).catch(function () { return [cat, []] })
    })).then(function (pairs) {
      if (!alive) return
      const next = { outfits: [], scenes: [], poses: [] }
      pairs.forEach(function (entry) { next[entry[0]] = entry[1] })
      setLibrary(next)
      setLoadingLib(false)
    }).catch(function (e) {
      if (!alive) return
      setLoadingLib(false)
      setLibError('读取素材库失败：' + String((e && e.message) || e))
    })
    return function () { alive = false }
  }, [open])

  useEffect(function () {
    previewSeq.current += 1
    setPreview(null)
    setPreviewing(false)
    setError('')
  }, [basePrompt, roleIds, outfitMode, outfitIds, outfitText, sceneMode, sceneIds, sceneText, poseMode, poseIds, poseText, combo, sample, aspect, resolution, style])

  if (!open || !project) return null

  function toggleRole(id) {
    if (roleIds.indexOf(id) >= 0) {
      setRoleIds(roleIds.filter(function (x) { return x !== id }))
      setRoleError('')
      return
    }
    if (roleIds.length >= 3) {
      setRoleError('最多选择 3 个角色')
      return
    }
    setRoleIds(roleIds.concat([id]))
    setRoleError('')
  }

  function payload() {
    return {
      mode: 'character',
      basePrompt: basePrompt,
      roles: roleIds,
      outfits: { mode: outfitMode, ids: outfitMode === 'library' ? outfitIds : [], texts: outfitMode === 'text' ? linesOf(outfitText) : [] },
      scenes: { mode: sceneMode, ids: sceneMode === 'library' ? sceneIds : [], texts: sceneMode === 'text' ? linesOf(sceneText) : [] },
      poses: { mode: poseMode, ids: poseMode === 'library' ? poseIds : [], texts: poseMode === 'text' ? linesOf(poseText) : [] },
      combo: combo,
      sample: Number(sample) || 12,
      aspect: aspect,
      resolution: resolution,
      style: style,
    }
  }

  async function requestPreview() {
    if (!project || busy) return
    const seq = ++previewSeq.current
    setPreviewing(true)
    setError('')
    try {
      const result = await apiPost('/projects/' + encodeURIComponent(project.id) + '/matrix/preview', payload())
      if (seq !== previewSeq.current) return
      setPreview(result || null)
    } catch (e) {
      if (seq !== previewSeq.current) return
      setError('预览失败：' + String((e && e.message) || e))
      setPreview(null)
    } finally {
      if (seq === previewSeq.current) setPreviewing(false)
    }
  }

  async function applyMatrix() {
    if (!project || !preview || !Array.isArray(preview.items) || !preview.items.length || busy) return
    setApplying(true)
    setError('')
    try {
      const result = await apiPost('/projects/' + encodeURIComponent(project.id) + '/matrix/apply', { items: preview.items })
      if (props.onApplied) props.onApplied(result)
    } catch (e) {
      setError('应用失败：' + String((e && e.message) || e))
    } finally {
      setApplying(false)
    }
  }

  const roleItems = filterItems(roles, roleQuery).slice(0, 60)
  const previewItems = preview && Array.isArray(preview.items) ? preview.items : []
  const outfitModes = [['inherit', '继承项目'], ['library', '素材库'], ['text', '文字']]
  const refModes = [['none', '不指定'], ['library', '素材库'], ['text', '文字']]

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-matrix-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-matrix-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-matrix-title', className: 'iwb-modal-title' }, '矩阵铺镜头'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '按 角色 × 服装 × 场景 × 姿势 组合预览并一次写入镜头（' + (project.name || '当前项目') + '）；不调用模型、不产生费用'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭矩阵铺镜头',
        disabled: busy, title: '关闭', onClick: props.onClose,
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-matrix-body' }, [
      error ? h('div', { key: 'err', className: 'iwb-validation', role: 'alert' }, error) : null,
      libError ? h('div', { key: 'liberr', className: 'iwb-foot-hint' }, libError) : null,
      h('label', { key: 'base', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '基础描述'),
        h('textarea', {
          key: 'ta', className: 'iwb-textarea', rows: 2, value: basePrompt,
          placeholder: '例如：午后的校园写真（留空时按角色生成「角色写真：角色名」）',
          'aria-label': '基础描述',
          onChange: function (e) { setBasePrompt(e.target.value) },
        }),
      ]),
      h('section', { key: 'roles', className: 'iwb-matrix-section' }, [
        h('div', { key: 'head', className: 'iwb-matrix-section-head' }, [
          h('div', { key: 'l', className: 'iwb-matrix-section-title' }, '角色（最多 3 个；不选则沿用项目角色阵容）'),
          roleIds.length ? h('div', { key: 'c', className: 'iwb-foot-hint' }, '已选 ' + roleIds.length + ' 个') : null,
        ]),
        h('input', {
          key: 'search', type: 'search', className: 'iwb-input small', value: roleQuery,
          placeholder: '搜索角色', 'aria-label': '搜索角色',
          onChange: function (e) { setRoleQuery(e.target.value) },
        }),
        roleItems.length ? h('div', { key: 'chips', className: 'iwb-matrix-chips', role: 'group', 'aria-label': '选择角色' }, roleItems.map(function (role) {
          const active = roleIds.indexOf(role.id) >= 0
          return h('button', {
            key: role.id, type: 'button', className: cx('iwb-chip', active && 'active'), 'aria-pressed': active,
            onClick: function () { toggleRole(role.id) },
          }, role.name || role.id)
        })) : h('div', { key: 'empty', className: 'iwb-empty-sub iwb-matrix-empty' }, '角色库暂无可选角色'),
        roleError ? h('div', { key: 're', className: 'iwb-foot-hint' }, roleError) : null,
      ]),
      h(MatrixAxisSection, {
        key: 'outfits', title: '服装', modes: outfitModes, mode: outfitMode, onMode: setOutfitMode,
        items: library.outfits, selected: outfitIds, onToggle: function (id) { setOutfitIds(toggleId(outfitIds, id)) },
        query: outfitQuery, onQuery: setOutfitQuery, text: outfitText, onText: setOutfitText,
        placeholder: '每行一套服装描述，例如：白色衬衫配牛仔裤', textHint: '每套不超过 500 字，走镜头服装字段',
        loading: loadingLib, inheritHint: '沿用角色默认 / 项目服装设置',
      }),
      h(MatrixAxisSection, {
        key: 'scenes', title: '场景', modes: refModes, mode: sceneMode, onMode: setSceneMode,
        items: library.scenes, selected: sceneIds, onToggle: function (id) { setSceneIds(toggleId(sceneIds, id)) },
        query: sceneQuery, onQuery: setSceneQuery, text: sceneText, onText: setSceneText,
        placeholder: '每行一个场景，例如：教室靠窗座位', textHint: '文字会追加到提示词，保持简短',
        loading: loadingLib, inheritHint: '不指定场景参考或文字',
      }),
      h(MatrixAxisSection, {
        key: 'poses', title: '姿势', modes: refModes, mode: poseMode, onMode: setPoseMode,
        items: library.poses, selected: poseIds, onToggle: function (id) { setPoseIds(toggleId(poseIds, id)) },
        query: poseQuery, onQuery: setPoseQuery, text: poseText, onText: setPoseText,
        placeholder: '每行一个姿势，例如：侧身回眸', textHint: '文字会追加到提示词，保持简短',
        loading: loadingLib, inheritHint: '不指定姿势参考或文字',
      }),
      h('div', { key: 'combos', className: 'iwb-matrix-row' }, [
        h('label', { key: 'combo', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '组合方式'),
          h('select', {
            key: 's', className: 'iwb-input', value: combo,
            onChange: function (e) { setCombo(e.target.value) },
          }, [
            h('option', { key: 'cartesian', value: 'cartesian' }, '全组合（角色 → 服装 → 场景 → 姿势）'),
            h('option', { key: 'zip', value: 'zip' }, '一一配对（按最长轴对齐）'),
            h('option', { key: 'sample', value: 'sample' }, '随机抽样'),
          ]),
        ]),
        combo === 'sample' ? h('label', { key: 'sample', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '抽样数量'),
          h('input', {
            key: 'i', type: 'number', min: 1, max: 60, className: 'iwb-input', value: sample,
            onChange: function (e) { setSample(e.target.value) },
          }),
        ]) : null,
      ]),
      h('div', { key: 'options', className: 'iwb-matrix-row iwb-matrix-row-3' }, [
        h('label', { key: 'aspect', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
          h('select', { key: 's', className: 'iwb-input', value: aspect, onChange: function (e) { setAspect(e.target.value) } }, [
            h('option', { key: '', value: '' }, '继承项目'),
            ...aspectChoices.map(function (a) { return h('option', { key: a, value: a }, a) }),
          ]),
        ]),
        h('label', { key: 'resolution', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '分辨率'),
          h('select', { key: 's', className: 'iwb-input', value: resolution, onChange: function (e) { setResolution(e.target.value) } }, [
            h('option', { key: '', value: '' }, '继承项目'),
            ...resolutionChoices.map(function (r) { return h('option', { key: r, value: r }, r) }),
          ]),
        ]),
        h('label', { key: 'style', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
          h('select', { key: 's', className: 'iwb-input', value: style, onChange: function (e) { setStyle(e.target.value) } }, [
            h('option', { key: '', value: '' }, '继承项目'),
            ...STYLE_PRESETS.filter(function (s) { return s && s.value }).map(function (s) {
              return h('option', { key: s.value, value: s.value }, s.label || s.value)
            }),
          ]),
        ]),
      ]),
      preview ? h('section', { key: 'preview', className: 'iwb-matrix-preview', 'aria-label': '矩阵预览' }, [
        h('div', { key: 'stats', className: 'iwb-matrix-stats' }, [
          h('b', { key: 't' }, '将生成 ' + (preview.total || 0) + ' 个镜头（项目还可添加 ' + (preview.room || 0) + ' 个）'),
          preview.truncated ? h('span', { key: 'tr', className: 'iwb-matrix-warning' }, '受单次 / 项目容量限制，本次将添加 ' + (preview.applied || 0) + ' 个') : null,
        ]),
        (preview.warnings || []).length ? h('div', { key: 'warn', className: 'iwb-matrix-warning' }, preview.warnings.join('；')) : null,
        previewItems.length ? h('div', { key: 'list', className: 'iwb-matrix-preview-list' }, previewItems.map(function (item, index) {
          const outfitLabel = item.outfitMode === 'reference'
            ? '服装参考：' + ((item.outfitRef && item.outfitRef.label) || '素材')
            : (item.outfitMode === 'text' ? '服装文字：' + (item.outfit || '') : '服装：角色默认')
          return h('div', { key: index, className: 'iwb-matrix-preview-item' }, [
            h('span', { key: 'i', className: 'iwb-matrix-preview-index' }, String(index + 1).padStart(2, '0')),
            h('div', { key: 'c', className: 'iwb-matrix-preview-copy' }, [
              h('div', { key: 't', className: 'iwb-matrix-preview-title' }, item.title || '未命名镜头'),
              h('div', { key: 'm', className: 'iwb-matrix-preview-meta' }, [
                outfitLabel,
                '参考图 ' + ((item.refs && item.refs.length) || 0) + ' 张',
                item.roleIds && item.roleIds.length ? '角色 1 个' : '沿用项目角色',
              ].join(' · ')),
            ]),
          ])
        })) : h('div', { key: 'empty', className: 'iwb-empty-sub iwb-matrix-empty' }, '当前项目没有剩余镜头位，无法添加新镜头'),
      ]) : null,
      loadingLib ? h('div', { key: 'loading', className: 'iwb-foot-hint' }, '读取素材库中…') : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot iwb-matrix-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: busy, onClick: props.onClose }, '取消'),
      h('button', {
        key: 'preview', type: 'button', className: 'iwb-btn small',
        disabled: busy, onClick: requestPreview,
      }, previewing ? '预览中…' : '预览'),
      h('button', {
        key: 'apply', type: 'button', className: 'iwb-btn small primary',
        disabled: busy || !preview || !previewItems.length, onClick: applyMatrix,
      }, applying ? '应用中…' : ('应用到项目' + (preview && preview.applied ? '（' + preview.applied + '）' : ''))),
    ]),
  ]))
}

export { MatrixModal }
