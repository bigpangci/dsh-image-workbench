// 项目 / Style Bible / 分镜管理弹窗。
import { apiDelete, apiGet, apiPost, apiPut, cx } from '../shared/api.js'
import { readCompareContext } from '../shared/ai-assist.js'
import { ASPECTS, FALLBACK_MODES, MODE_ORDER, PROJECT_TYPES, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { OutfitControl } from '../shared/outfit-controls.js'
import { emptyProjectDraft, normalizeProjectType, projectDraftOf, projectPayloadOf } from '../shared/project-model.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, styleOptionNodes, useDialogA11y } from '../shared/ui.js'
import { ProjectAssistModal } from './ProjectAssistModal.js'

function emptyProjectShotDraft() {
  return { title: '', description: '', prompt: '', mode: 'free', aspect: '', resolution: '', style: '', requirement: '', outfitMode: 'inherit', outfit: '', outfitRef: null }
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
  const [assistOpen, setAssistOpen] = useState(false)
  const [shotDraft, setShotDraft] = useState(emptyProjectShotDraft())
  const [outfitItems, setOutfitItems] = useState([])
  useEffect(function () {
    if (!open) return
    let alive = true
    apiGet('/library?summary=1&limit=200&offset=0&category=outfits').then(function (r) {
      if (alive) setOutfitItems(r && Array.isArray(r.items) ? r.items : [])
    }).catch(function () { /* 素材库读取失败时仍可使用文字或上传服装图 */ })
    return function () { alive = false }
  }, [open])
  const syncCast = function (project) {
    setCastIds(project && Array.isArray(project.characterIds) ? project.characterIds.slice() : [])
    setRoleToAdd('')
  }
  useDialogA11y(open, function () { if (!busy) props.onClose && props.onClose() }, dialogRef)
  useEffect(function () {
    if (!open) return
    setError('')
    setDeleteArmed(false)
    setNewMode(false)
    setAssistOpen(false)
    const target = projects.find(function (p) { return p.id === activeId }) || projects[0] || null
    if (target) {
      setSelectedId(target.id)
      setDraft(projectDraftOf(target))
      syncCast(target)
    } else {
      setSelectedId('')
      setDraft(emptyProjectDraft())
      syncCast(null)
      setNewMode(true)
    }
  }, [open])
  if (!open) return null
  const current = projects.find(function (p) { return p.id === selectedId }) || null
  const d = draft || emptyProjectDraft()
  const update = function (key, value) { setDraft(function (prev) { return Object.assign({}, prev || emptyProjectDraft(), { [key]: value }) }) }
  const refresh = function (nextItems, focusProject) {
    if (props.onChanged) props.onChanged(nextItems || [], focusProject || null)
  }
  async function saveProject() {
    if (busy) return
    if (!String(d.name || '').trim()) { setError('项目名称不能为空'); return }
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
        setDraft(returnedType !== requestedType ? Object.assign({}, projectDraftOf(saved), { type: requestedType }) : projectDraftOf(saved))
        syncCast(saved)
        refresh(r.items || [], null)
        if (returnedType !== requestedType) {
          const message = '项目类型未写入：当前 DSH 后台可能仍在运行旧版插件，请完全退出并重启 DSH 后再保存'
          setError(message)
          if (props.toast) props.toast(message, 'error')
        } else if (props.toast) props.toast('已保存项目「' + saved.name + '」', 'success')
      }
    } catch (e) { setError('保存失败：' + String(e.message || e)) } finally { setBusy('') }
  }
  async function applyModalAssist(base, suggestion) {
    const shotList = suggestion && Array.isArray(suggestion.shots) ? suggestion.shots : []
    const appendOnly = !!(suggestion && suggestion.appendOnly) && !!selectedId && !newMode
    const next = Object.assign({}, d, base || {}, (suggestion && suggestion.project) || {})
    if (!appendOnly && !String(next.name || '').trim()) throw new Error('项目名称不能为空')
    if (appendOnly && !shotList.length) throw new Error('AI 没有返回可追加的镜头')
    if (busy) throw new Error('当前有操作正在进行，请稍后再试')
    setBusy('assist')
    setError('')
    try {
      let finalProject = current
      let beforeShots = current && Array.isArray(current.shots) ? current.shots.length : 0
      let r = null
      if (!appendOnly) {
        const body = Object.assign({}, projectPayloadOf(next), { characterIds: castIds.slice() })
        r = selectedId && !newMode
          ? await apiPut('/projects/' + encodeURIComponent(selectedId), body)
          : await apiPost('/projects', body)
        const saved = r && r.project
        if (!saved) throw new Error('接口没有返回项目信息')
        finalProject = saved
        beforeShots = Array.isArray(saved.shots) ? saved.shots.length : 0
      }
      if (shotList.length) {
        const sres = await apiPost('/projects/' + encodeURIComponent(finalProject.id) + '/shots', { shots: shotList })
        if (sres && sres.project) finalProject = sres.project
      }
      setSelectedId(finalProject.id)
      setNewMode(false)
      setDraft(projectDraftOf(finalProject))
      syncCast(finalProject)
      if (r) refresh(r.items || [], null)
      else if (props.onRefreshProjects) await props.onRefreshProjects()
      const addedCount = Math.max(0, (Array.isArray(finalProject.shots) ? finalProject.shots.length : beforeShots) - beforeShots)
      if (props.toast) {
        props.toast(appendOnly
          ? ('已追加 ' + addedCount + ' 个 AI 分镜镜头')
          : ('已应用 AI 建议：更新项目设定' + (addedCount ? '并添加 ' + addedCount + ' 个镜头' : '')), 'success')
      }
      return finalProject
    } catch (e) {
      setError('应用 AI 建议失败：' + String((e && e.message) || e))
      throw e
    } finally { setBusy('') }
  }

  async function applyModalAudit(audit) {
    if (!selectedId || newMode) throw new Error('请先保存或打开一个已有项目')
    const list = audit && Array.isArray(audit.shotSuggestions)
      ? audit.shotSuggestions.filter(function (s) { return s && s.action === 'rewrite' && s.shotId && s.prompt })
      : []
    if (!list.length) return current
    if (busy) throw new Error('当前有操作正在进行，请稍后再试')
    setBusy('audit-apply')
    setError('')
    try {
      let finalProject = current
      for (const item of list) {
        const patch = { prompt: item.prompt }
        if (item.outfit) { patch.outfitMode = 'text'; patch.outfit = item.outfit; patch.outfitRef = null }
        const r = await apiPut('/projects/' + encodeURIComponent(selectedId) + '/shots/' + encodeURIComponent(item.shotId), patch)
        if (r && r.project) finalProject = r.project
      }
      if (finalProject) {
        setDraft(projectDraftOf(finalProject))
        syncCast(finalProject)
        const nextItems = (Array.isArray(props.projects) ? props.projects : []).map(function (p) { return p && p.id === finalProject.id ? finalProject : p })
        refresh(nextItems, null)
      }
      if (props.toast) props.toast('已采用 ' + list.length + ' 条分镜体检建议', 'success')
      return finalProject
    } catch (e) {
      setError('采用分镜体检建议失败：' + String((e && e.message) || e))
      throw e
    } finally { setBusy('') }
  }

  async function sendModalDirector(payload) {
    if (!selectedId || newMode || !current) throw new Error('请先打开一个已有项目')
    let targetProject = current
    if (payload && payload.tab === 'shots' && payload.result && payload.result.shots && payload.result.shots.length) {
      const base = payload.form ? { name: String(payload.form.name || '').trim(), brief: String(payload.form.brief || '').trim(), styleKeywords: String(payload.form.styleKeywords || '').trim() } : {}
      targetProject = await applyModalAssist(base, payload.result)
    }
    const lines = []
    if (payload && payload.tab === 'audit' && payload.audit) {
      lines.push('根据分镜体检结论继续批量生成与评审')
      if (payload.audit.summary) lines.push(String(payload.audit.summary).slice(0, 240))
      if (Array.isArray(payload.audit.issues)) {
        for (const issue of payload.audit.issues.slice(0, 5)) if (issue && issue.message) lines.push(String(issue.message).slice(0, 160))
      }
    } else if (payload && payload.result && payload.result.notes) {
      lines.push(String(payload.result.notes).slice(0, 240))
    }
    const goal = lines.filter(Boolean).join('；').slice(0, 1200) || targetProject.brief || targetProject.name || ''
    const r = await apiPost('/director/runs', { projectId: targetProject.id, goal: goal })
    if (!r || !r.run) throw new Error('接口没有返回导演计划')
    if (props.toast) props.toast('导演计划已创建；可在项目页「更多 → 导演模式」查看', 'success')
    return r.run
  }

  function applyModalStyle(option) {
    if (!option) return
    setDraft(function (prev) {
      return Object.assign({}, prev || emptyProjectDraft(), {
        styleKeywords: option.keywords || '',
        palette: option.palette || '',
        lighting: option.lighting || '',
        camera: option.camera || '',
        composition: option.composition || '',
        avoid: option.avoid || '',
      })
    })
    if (props.toast) props.toast('已应用 AI 推荐风格「' + (option.name || '方案') + '」', 'success')
  }

  async function activateProject(project) {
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
      if (next) { setSelectedId(next.id); setDraft(projectDraftOf(next)); syncCast(next); setNewMode(false) }
      else { setSelectedId(''); setDraft(emptyProjectDraft()); syncCast(null); setNewMode(true) }
      if (props.toast) props.toast('已删除项目「' + current.name + '」', 'info')
    } catch (e) { setError('删除失败：' + String(e.message || e)) } finally { setBusy('') }
  }
  async function addShot() {
    if (!current || busy) return
    if (!String(shotDraft.title || shotDraft.prompt || shotDraft.description || '').trim()) { setError('镜头至少需要标题、描述或提示词'); return }
    setBusy('shot'); setError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(current.id) + '/shots', { shots: [shotDraft] })
      if (r && r.project) {
        setDraft(projectDraftOf(r.project))
        refresh(props.projects, r.project)
        setShotDraft(emptyProjectShotDraft())
        if (props.toast) props.toast('已添加镜头', 'success')
      }
    } catch (e) { setError('添加镜头失败：' + String(e.message || e)) } finally { setBusy('') }
  }
  async function removeShot(shot) {
    if (!current || !shot || busy) return
    setBusy('shot:' + shot.id); setError('')
    try {
      const r = await apiDelete('/projects/' + encodeURIComponent(current.id) + '/shots/' + encodeURIComponent(shot.id))
      if (r && r.project) { setDraft(projectDraftOf(r.project)); refresh(props.projects, r.project) }
    } catch (e) { setError('删除镜头失败：' + String(e.message || e)) } finally { setBusy('') }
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
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
  }, [h('div', { key: 'dialog', className: 'iwb-modal iwb-project-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-project-title', className: 'iwb-modal-title' }, '创作项目与 Style Bible'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '项目风格会自动加入提示词，并供 AI 助手与 DSH Agent 读取；分镜镜头可在此管理'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭项目', disabled: !!busy, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-project-body' }, [
      h('div', { key: 'left', className: 'iwb-project-list' }, [
        h('div', { key: 'head', className: 'iwb-row iwb-project-list-head' }, [
          h('span', { key: 't', className: 'iwb-field-label' }, '项目'),
          h('button', {
            key: 'new', type: 'button', className: 'iwb-btn tiny',
            onClick: function () { setNewMode(true); setSelectedId(''); setDraft(emptyProjectDraft()); syncCast(null); setDeleteArmed(false); setError('') },
          }, '＋ 新建'),
        ]),
        projects.length === 0 ? h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有项目，新建一个保存风格圣经。') : null,
        projects.map(function (p) {
          return h('button', {
            key: p.id, type: 'button',
            className: cx('iwb-project-item', p.id === selectedId && !newMode && 'active'),
            onClick: function () {
              setNewMode(false); setSelectedId(p.id); setDraft(projectDraftOf(p)); syncCast(p); setDeleteArmed(false); setError('')
            },
          }, [
            h('span', { key: 'n', className: 'iwb-project-item-name' }, p.name || '未命名项目'),
            h('span', { key: 'm', className: 'iwb-project-item-meta' }, (p.shots ? p.shots.length + ' 镜头' : '0 镜头') + (p.id === activeId ? ' · 当前' : '')),
          ])
        }),
      ]),
      h('div', { key: 'right', className: 'iwb-project-editor' }, [
        error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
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
          field('brief', '项目目标 / 简介', { multiline: true, rows: 3, wide: true, placeholder: '这组图要表达什么、使用场景、交付目标；也是 AI 生成设定与分镜的主要依据' }),
        ]),
        h('details', { key: 'advanced', className: 'iwb-project-advanced' }, [
          h('summary', { key: 'sum', className: 'iwb-project-advanced-summary' }, '更多风格与服装设定（可选 · 已填 ' + ['palette', 'lighting', 'camera', 'composition', 'avoid', 'outfit', 'notes'].filter(function (k) { return !!String(d[k] || '').trim() || (k === 'outfit' && d.outfitRef) }).length + ' / 7）'),
          h('div', { key: 'grid', className: 'iwb-project-grid iwb-project-advanced-grid' }, [
            field('palette', '配色', { placeholder: '例如：青蓝 + 暖橙点缀' }),
            field('lighting', '光线', { placeholder: '例如：低调侧逆光、湿润地面反光' }),
            field('camera', '镜头', { placeholder: '例如：35mm、浅景深、低机位' }),
            field('composition', '构图', { placeholder: '例如：留白、中心对称、电影宽银幕' }),
            field('avoid', '避免项', { placeholder: '例如：不要文字、不要卡通渲染、不要过曝' }),
            h('div', { key: 'outfit', className: 'iwb-project-field iwb-project-field-wide' }, h(OutfitControl, {
              value: { outfitMode: d.outfitMode || 'inherit', outfit: d.outfit || '', outfitRef: d.outfitRef || null },
              items: outfitItems,
              inheritLabel: '未指定（沿用角色默认 / 按描述）',
              label: '项目服装（镜头可单独覆盖）',
              hint: '项目统一服装；镜头可分别设置文字或参考图',
              onChange: function (next) {
                setDraft(function (prev) {
                  return Object.assign({}, prev || emptyProjectDraft(), {
                    outfitMode: next.outfitMode, outfit: next.outfit, outfitRef: next.outfitRef,
                  })
                })
              },
            })),
            field('notes', '备注 / 验收偏好', { multiline: true, rows: 2, wide: true, placeholder: '角色、道具、场景连续性等长期要求' }),
          ]),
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
          h('button', {
            key: 'ai', type: 'button', className: 'iwb-btn', disabled: !!busy || props.assistAvailable === false,
            onClick: function () { setAssistOpen(true) },
          }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), 'AI 生成设定与分镜']),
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
            h('span', { key: 'h', className: 'iwb-foot-hint' }, '点「应用」把镜头载入工作台；也可让 DSH Agent 用 storyboard_manage 管理'),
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
                  onClick: function () { if (props.onApplyShot) { props.onApplyShot(current, shot); if (props.onClose) props.onClose() } },
                }, '应用'),
                h('button', {
                  key: 'del', type: 'button', className: 'iwb-btn tiny danger', disabled: !!busy,
                  onClick: function () { removeShot(shot) },
                }, busy === 'shot:' + shot.id ? '…' : '×'),
              ]),
            ])
          })) : h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有镜头。添加一个，或让 DSH Agent 按 iwb-storyboard 技能生成分镜清单。'),
          h('div', { key: 'add', className: 'iwb-project-shot-add' }, [
            h('input', { key: 'title', type: 'text', className: 'iwb-input', placeholder: '镜头标题，例如：雨夜街角相遇', value: shotDraft.title, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { title: e.target.value }) }) } }),
            h('textarea', { key: 'prompt', className: 'iwb-textarea', rows: 2, placeholder: '镜头提示词 / 画面描述', value: shotDraft.prompt, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { prompt: e.target.value }) }) } }),
            h('div', { key: 'row', className: 'iwb-project-shot-row' }, [
              h('select', { key: 'mode', className: 'iwb-input', value: shotDraft.mode, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { mode: e.target.value }) }) } }, MODE_ORDER.map(function (m) {
                return h('option', { key: m, value: m }, (FALLBACK_MODES[m] && FALLBACK_MODES[m].label) || m)
              })),
              h('select', { key: 'aspect', className: 'iwb-input', value: shotDraft.aspect, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { aspect: e.target.value }) }) } }, [h('option', { key: '', value: '' }, '默认画幅')].concat(ASPECTS.map(function (a) { return h('option', { key: a, value: a }, a) }))),
              h('select', { key: 'style', className: 'iwb-input', value: shotDraft.style, onChange: function (e) { setShotDraft(function (p) { return Object.assign({}, p, { style: e.target.value }) }) } }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS)),
            ]),
            h(OutfitControl, {
              value: shotDraft,
              items: outfitItems,
              inheritLabel: '跟随项目服装',
              label: '此镜头服装',
              hint: '可为每个镜头设置不同服装',
              onChange: function (next) {
                setShotDraft(function (prev) {
                  return Object.assign({}, prev || emptyProjectShotDraft(), {
                    outfitMode: next.outfitMode, outfit: next.outfit, outfitRef: next.outfitRef,
                  })
                })
              },
            }),
            h('button', { key: 'add', type: 'button', className: 'iwb-btn tiny', disabled: !!busy, onClick: addShot }, busy === 'shot' ? '添加中…' : '＋ 添加镜头'),
          ]),
        ]) : null,
      ]),
    ]),
  ]), h(ProjectAssistModal, {
    key: 'assist',
    open: open && assistOpen,
    initial: { name: d.name || '', brief: d.brief || '', styleKeywords: d.styleKeywords || '' },
    context: Object.assign({}, d, { characterIds: castIds.slice(), recentCompare: readCompareContext().slice(0, 1200) }),
    existingShots: current && Array.isArray(current.shots) ? current.shots : [],
    castNames: castIds.map(function (id) {
      const role = (Array.isArray(props.roles) ? props.roles : []).find(function (r) { return r && r.id === id })
      return role ? (role.name || '') : ''
    }).filter(Boolean),
    projectId: selectedId && !newMode ? selectedId : '',
    assistAvailable: props.assistAvailable,
    assistModel: props.assistModel,
    onClose: function () { setAssistOpen(false) },
    onApply: applyModalAssist,
    onApplyStyle: applyModalStyle,
    onApplyAudit: applyModalAudit,
    onSendDirector: sendModalDirector,
  })])
}

export { ProjectManagerModal }
