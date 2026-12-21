// 项目快速切换与基础编辑弹窗（兼容保留）。
// 完整的 Style Bible / 参考图 / 分镜管理 / AI 助手 / 分镜体检 / Director 流程只在项目工作区（ProjectWorkspace）提供，
// 这里不再保留第二套行为不同的助手流程，避免两处逻辑分叉。
import { apiDelete, apiPost, apiPut, cx } from '../shared/api.js'
import { FALLBACK_MODES, PROJECT_TYPES } from '../shared/constants.js'
import { emptyProjectDraft, normalizeProjectType, projectDraftOf, projectPayloadOf } from '../shared/project-model.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

function dirtyKeyOf(draft, ids) {
  const payload = Object.assign({}, projectPayloadOf(draft || {}), { characterIds: Array.isArray(ids) ? ids.slice() : [] })
  return JSON.stringify(payload, function (key, value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    const sorted = {}
    Object.keys(value).sort().forEach(function (k) { sorted[k] = value[k] })
    return sorted
  })
}

function ProjectManagerModal(props) {
  const open = !!props.open
  const projects = Array.isArray(props.projects) ? props.projects : []
  const activeId = props.activeId || ''
  const dialogRef = useRef(null)
  const [selectedId, setSelectedId] = useState('')
  const [draft, setDraft] = useState(null)
  const [newMode, setNewMode] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [castIds, setCastIds] = useState([])
  const [roleToAdd, setRoleToAdd] = useState('')
  const [baseKey, setBaseKey] = useState('')
  const d = draft || emptyProjectDraft()
  const currentDirty = dirtyKeyOf(d, castIds) !== baseKey

  function loadProject(project) {
    const next = project ? projectDraftOf(project) : emptyProjectDraft()
    const ids = project && Array.isArray(project.characterIds) ? project.characterIds.slice() : []
    setDraft(next)
    setCastIds(ids)
    setRoleToAdd('')
    setBaseKey(dirtyKeyOf(next, ids))
    setDeleteArmed(false)
    setError('')
  }

  function confirmDiscard(action) {
    if (!currentDirty) return true
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true
    return window.confirm('当前项目有未保存的修改，' + (action || '继续操作') + '会丢失这些修改。继续吗？')
  }

  function requestClose() {
    if (busy) return
    if (!confirmDiscard('关闭弹窗')) return
    if (props.onClose) props.onClose()
  }

  useDialogA11y(open, requestClose, dialogRef)

  useEffect(function () {
    if (!open) return
    setBusy('')
    const target = projects.find(function (p) { return p.id === activeId }) || projects[0] || null
    if (target) {
      setSelectedId(target.id)
      setNewMode(false)
      loadProject(target)
    } else {
      setSelectedId('')
      setNewMode(true)
      loadProject(null)
    }
  }, [open])

  if (!open) return null
  const current = projects.find(function (p) { return p.id === selectedId }) || null
  // 项目可能在别处（项目工作区 / Agent）被更新：提示并要求确认，避免用旧草稿静默覆盖。
  const externalChanged = !newMode && !!current && dirtyKeyOf(projectDraftOf(current), current.characterIds || []) !== baseKey
  const update = function (key, value) { setDraft(function (prev) { return Object.assign({}, prev || emptyProjectDraft(), { [key]: value }) }) }
  const refresh = function (nextItems, focusProject) {
    if (props.onChanged) props.onChanged(nextItems || [], focusProject || null)
  }
  function selectProject(project) {
    if (!project) return
    if (!newMode && current && current.id === project.id) return
    if (!confirmDiscard('切换项目')) return
    setNewMode(false)
    setSelectedId(project.id)
    loadProject(project)
  }
  function startNew() {
    if (!confirmDiscard('新建项目')) return
    setNewMode(true)
    setSelectedId('')
    loadProject(null)
  }
  function openWorkspace() {
    if (busy) return
    if (!confirmDiscard('打开项目工作区')) return
    if (props.onOpenWorkspace) props.onOpenWorkspace(current)
    else if (props.onClose) props.onClose()
  }
  async function saveProject() {
    if (busy) return
    if (!String(d.name || '').trim()) { setError('项目名称不能为空'); return }
    if (externalChanged && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm('这个项目已在别处（项目工作区或 Agent）被更新，保存会用当前内容覆盖这些更新。确定继续吗？')) return
    }
    const requestedType = normalizeProjectType(d.type)
    setBusy('save'); setError('')
    try {
      const body = Object.assign({}, projectPayloadOf(d), { characterIds: castIds.slice() })
      const r = selectedId && !newMode
        ? await apiPut('/projects/' + encodeURIComponent(selectedId), body)
        : await apiPost('/projects', body)
      const saved = r && r.project
      if (saved) {
        setSelectedId(saved.id)
        setNewMode(false)
        const returnedType = normalizeProjectType(saved.type)
        const nextDraft = returnedType !== requestedType ? Object.assign({}, projectDraftOf(saved), { type: requestedType }) : projectDraftOf(saved)
        const ids = Array.isArray(saved.characterIds) ? saved.characterIds.slice() : []
        setDraft(nextDraft)
        setCastIds(ids)
        setRoleToAdd('')
        setBaseKey(dirtyKeyOf(nextDraft, ids))
        setDeleteArmed(false)
        refresh(r.items || [], null)
        if (returnedType !== requestedType) {
          const message = '项目类型未写入：当前 DSH 后台可能仍在运行旧版插件，请完全退出并重启 DSH 后再保存'
          setError(message)
          if (props.toast) props.toast(message, 'error')
        } else if (props.toast) props.toast('已保存项目「' + saved.name + '」', 'success')
      }
    } catch (e) { setError('保存失败：' + String(e.message || e)) } finally { setBusy('') }
  }
  function activateProject(project) {
    if (!project || !props.onSelect) return
    props.onSelect(project.id)
    if (props.toast) props.toast('已切换到项目「' + project.name + '」', 'success')
  }
  async function deleteCurrent() {
    if (!current || busy) return
    if (!deleteArmed) { setDeleteArmed(true); return }
    setDeleteArmed(false); setBusy('delete'); setError('')
    try {
      const r = await apiDelete('/projects/' + encodeURIComponent(current.id))
      if (props.onDelete) props.onDelete(current.id)
      refresh(r.items || [], null)
      const next = (r.items || [])[0] || null
      if (next) { setSelectedId(next.id); setNewMode(false); loadProject(next) }
      else { setSelectedId(''); setNewMode(true); loadProject(null) }
      if (props.toast) props.toast('已删除项目「' + current.name + '」', 'info')
    } catch (e) { setError('删除失败：' + String(e.message || e)) } finally { setBusy('') }
  }
  const modeLabel = function (id) {
    const m = FALLBACK_MODES[id]
    return m ? m.label : (id || 'free')
  }
  const field = function (key, label, opts) {
    const o = opts || {}
    return h('label', { key: key, className: cx('iwb-project-field', o.wide && 'iwb-project-field-wide') }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, label),
      o.multiline
        ? h('textarea', { className: 'iwb-textarea', rows: o.rows || 2, value: d[key] || '', placeholder: o.placeholder || '', onChange: function (e) { update(key, e.target.value) } })
        : h('input', { type: 'text', className: 'iwb-input', value: d[key] || '', placeholder: o.placeholder || '', onChange: function (e) { update(key, e.target.value) } }),
    ])
  }
  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) requestClose() },
  }, [h('div', { key: 'dialog', className: 'iwb-modal iwb-project-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-project-title', className: 'iwb-modal-title' }, '快速切换项目'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '这里只做项目切换与基础编辑；Style Bible 细节、参考图、分镜、AI 助手与分镜体检都在项目工作区'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭项目', disabled: !!busy, onClick: requestClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-project-body' }, [
      h('div', { key: 'left', className: 'iwb-project-list' }, [
        h('div', { key: 'head', className: 'iwb-row iwb-project-list-head' }, [
          h('span', { key: 't', className: 'iwb-field-label' }, '项目'),
          h('button', { key: 'new', type: 'button', className: 'iwb-btn tiny', disabled: !!busy, onClick: startNew }, '＋ 新建'),
        ]),
        projects.length === 0 ? h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有项目，新建一个，或到项目工作区用模板创建。') : null,
        projects.map(function (p) {
          return h('button', {
            key: p.id, type: 'button',
            className: cx('iwb-project-item', p.id === selectedId && !newMode && 'active'),
            disabled: !!busy,
            onClick: function () { selectProject(p) },
          }, [
            h('span', { key: 'n', className: 'iwb-project-item-name' }, p.name || '未命名项目'),
            h('span', { key: 'm', className: 'iwb-project-item-meta' }, (p.shots ? p.shots.length + ' 镜头' : '0 镜头') + (p.id === activeId ? ' · 当前' : '')),
          ])
        }),
      ]),
      h('div', { key: 'right', className: 'iwb-project-editor' }, [
        error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
        externalChanged ? h('div', { key: 'stale', className: 'iwb-validation' }, '这个项目已在别处被更新；当前内容是打开时的版本，保存会覆盖这些更新。') : null,
        h('div', { key: 'jump', className: 'iwb-row' }, [
          h('button', {
            key: 'ws', type: 'button', className: 'iwb-btn primary', disabled: !!busy, onClick: openWorkspace,
            title: '打开完整项目工作区：Style Bible、参考图、分镜清单、AI 助手、分镜体检与导演模式',
          }, [h(Icon, { key: 'i', name: 'layers', size: 13 }), '打开完整项目工作区']),
          h('span', { key: 'h', className: 'iwb-foot-hint' }, currentDirty ? '有未保存的修改，打开工作区前会提示' : '完整流程只在项目工作区提供'),
        ]),
        h('div', { key: 'core', className: 'iwb-project-basic-grid' }, [
          h('label', { key: 'type', className: 'iwb-project-field' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '项目类型'),
            h('select', {
              key: 'in', className: 'iwb-input', value: d.type || 'general',
              onChange: function (e) { update('type', e.target.value) },
            }, PROJECT_TYPES.map(function (t) { return h('option', { key: t.value, value: t.value }, t.label + ' · ' + t.summary) })),
          ]),
          field('name', '项目名称', { placeholder: '例如：雨夜侦探分镜' }),
          field('styleKeywords', '风格关键词', { placeholder: '例如：电影感、暗调、雨夜霓虹、胶片颗粒' }),
          field('brief', '项目目标 / 简介', { multiline: true, rows: 3, wide: true, placeholder: '这组图要表达什么、使用场景、交付目标' }),
        ]),
        h('details', { key: 'advanced', className: 'iwb-project-advanced' }, [
          h('summary', { key: 'sum', className: 'iwb-project-advanced-summary' }, '更多风格设定（可选 · 已填 ' + ['palette', 'lighting', 'camera', 'composition', 'avoid', 'notes'].filter(function (k) { return !!String(d[k] || '').trim() }).length + ' / 6）'),
          h('div', { key: 'grid', className: 'iwb-project-grid iwb-project-advanced-grid' }, [
            field('palette', '配色', { placeholder: '例如：青蓝 + 暖橙点缀' }),
            field('lighting', '光线', { placeholder: '例如：低调侧逆光、湿润地面反光' }),
            field('camera', '镜头', { placeholder: '例如：35mm、浅景深、低机位' }),
            field('composition', '构图', { placeholder: '例如：留白、中心对称、电影宽银幕' }),
            field('avoid', '避免项', { placeholder: '例如：不要文字、不要卡通渲染、不要过曝' }),
            field('notes', '备注 / 验收偏好', { multiline: true, rows: 2, wide: true, placeholder: '角色、道具、场景连续性等长期要求' }),
          ]),
          h('div', { key: 'more', className: 'iwb-foot-hint' }, '项目服装、固定参考图等设置请到项目工作区修改；这里不会改动它们。'),
        ]),
        (function () {
          const roleList = Array.isArray(props.roles) ? props.roles : []
          const addable = roleList.filter(function (r) { return r && r.id && castIds.indexOf(r.id) < 0 })
          return h('div', { key: 'cast', className: 'iwb-project-cast' }, [
            h('div', { key: 'head', className: 'iwb-row iwb-project-cast-head' }, [
              h('span', { key: 'l', className: 'iwb-field-label' }, '关联角色'),
              h('span', { key: 'h', className: 'iwb-foot-hint' }, '选择即加入；点击角色可移除。保存后带入 AI 分镜策划与角色生成。'),
            ]),
            castIds.length ? h('div', { key: 'list', className: 'iwb-project-cast-list' }, castIds.map(function (id) {
              const role = roleList.find(function (r) { return r && r.id === id })
              return h('button', {
                key: id, type: 'button', className: 'iwb-project-cast-chip', title: '点击移除关联角色',
                onClick: function () { setCastIds(function (prev) { return prev.filter(function (x) { return x !== id }) }) },
              }, [
                h('span', { key: 'n', className: 'iwb-project-cast-name' }, role && role.name ? role.name : id),
                h(Icon, { key: 'x', name: 'x', size: 11 }),
              ])
            })) : h('span', { key: 'none', className: 'iwb-foot-hint' }, '未关联角色'),
            addable.length ? h('div', { key: 'add', className: 'iwb-row iwb-project-cast-add' }, [
              h('select', {
                key: 'sel', className: 'iwb-input small', value: roleToAdd,
                'aria-label': '选择要关联的角色',
                onChange: function (e) {
                  const id = e.target.value
                  if (!id) return
                  setCastIds(function (prev) { return prev.indexOf(id) >= 0 ? prev : prev.concat([id]) })
                  setRoleToAdd('')
                },
              }, [h('option', { key: '', value: '' }, '选择角色加入项目…')].concat(addable.map(function (r) { return h('option', { key: r.id, value: r.id }, r.name || r.id) }))),
            ]) : null,
          ])
        })(),
        h('div', { key: 'actions', className: 'iwb-project-actions' }, [
          h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: !!busy, onClick: saveProject }, busy === 'save' ? '保存中…' : (newMode ? '创建项目' : '保存项目')),
          current && !newMode ? h('button', {
            key: 'act', type: 'button', className: cx('iwb-btn', current.id === activeId && 'active'),
            disabled: current.id === activeId || !!busy,
            onClick: function () { activateProject(current) },
          }, current.id === activeId ? '当前项目' : '设为当前项目') : null,
          current && !newMode ? h('button', {
            key: 'del', type: 'button', className: cx('iwb-btn danger', deleteArmed && 'confirm'),
            disabled: !!busy, onClick: deleteCurrent,
          }, deleteArmed ? '确认删除项目' : '删除') : null,
        ]),
        current && !newMode ? h('div', { key: 'shots', className: 'iwb-project-shots' }, [
          h('div', { key: 'head', className: 'iwb-row iwb-project-shots-head' }, [
            h('span', { key: 't', className: 'iwb-field-label' }, '分镜 / 镜头清单（' + (current.shots ? current.shots.length : 0) + '）'),
            h('span', { key: 'h', className: 'iwb-foot-hint' }, '这里只读：可把镜头载入创作台；新增 / 编辑 / AI 续写请到项目工作区'),
          ]),
          (current.shots || []).length ? h('div', { key: 'list', className: 'iwb-project-shot-list' }, current.shots.map(function (shot, i) {
            return h('div', { key: shot.id, className: 'iwb-project-shot' }, [
              h('div', { key: 'main', className: 'iwb-project-shot-main' }, [
                h('div', { key: 't', className: 'iwb-project-shot-title' }, (i + 1) + '. ' + (shot.title || '未命名镜头')),
                h('div', { key: 'p', className: 'iwb-project-shot-prompt' }, shot.prompt || shot.description || '（无提示词）'),
                h('div', { key: 'm', className: 'iwb-project-item-meta' }, [modeLabel(shot.mode || 'free'), shot.style || '', shot.aspect || '', shot.status || 'planned', shot.historyId ? '结果 ' + String(shot.historyId).slice(-8) : ''].filter(Boolean).join(' · ')),
              ]),
              h('div', { key: 'acts', className: 'iwb-project-shot-actions' }, [
                h('button', {
                  key: 'apply', type: 'button', className: 'iwb-btn tiny primary',
                  onClick: function () {
                    if (!props.onApplyShot) return
                    if (!confirmDiscard('载入镜头')) return
                    props.onApplyShot(current, shot)
                    if (props.onClose) props.onClose()
                  },
                }, '载入创作台'),
              ]),
            ])
          })) : h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有镜头。到项目工作区添加，或让 DSH Agent 按 iwb-storyboard 技能生成分镜清单。'),
        ]) : null,
      ]),
    ]),
  ])])
}

export { ProjectManagerModal }
