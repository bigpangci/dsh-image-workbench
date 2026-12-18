// 项目 / 分镜工作区：项目设定（Style Bible）、镜头清单、候选结果与定稿。
import { ImageReviewModal } from '../modals/ImageReviewModal.js'
import { apiDelete, apiGet, apiPost, apiPut, cx } from '../shared/api.js'
import { ASPECTS, FALLBACK_MODES, MODE_ORDER, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'
import { emptyProjectDraft, projectDraftOf, projectPayloadOf, shotCandidateIdsOf, shotStageOf } from '../shared/project-model.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, Img, styleOptionNodes, useDialogA11y } from '../shared/ui.js'
import { CompareModal } from './HistoryModals.js'

function emptyShotDraft() {
  return { title: '', prompt: '', mode: 'free', aspect: '', resolution: '', style: '', requirement: '' }
}

function ProjectWorkspace(props) {
  const projects = Array.isArray(props.projects) ? props.projects : []
  const activeId = props.activeId || ''
  const [selectedId, setSelectedId] = useState(activeId || '')
  const [draft, setDraft] = useState(emptyProjectDraft)
  const [draftProjectId, setDraftProjectId] = useState('')
  const [newMode, setNewMode] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [armedShotId, setArmedShotId] = useState('')
  const [shotDraft, setShotDraft] = useState(emptyShotDraft)
  const [records, setRecords] = useState({})
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewStage, setReviewStage] = useState('')
  const [reviewSummary, setReviewSummary] = useState('')
  const [batchPreview, setBatchPreview] = useState(null)
  const [batchBusy, setBatchBusy] = useState('')
  const [batchError, setBatchError] = useState('')
  const [batchBudgetAccepted, setBatchBudgetAccepted] = useState(false)
  const [batchProgress, setBatchProgress] = useState('')
  const [batchRunningIds, setBatchRunningIds] = useState([])
  const [reviewModal, setReviewModal] = useState(null)
  const [compareA, setCompareA] = useState(null)
  const [compareB, setCompareB] = useState(null)
  const [castIds, setCastIds] = useState([])
  const [roleToAdd, setRoleToAdd] = useState('')
  const [editingShotId, setEditingShotId] = useState('')
  const [shotEditDraft, setShotEditDraft] = useState(emptyShotDraft)
  const [shotFilter, setShotFilter] = useState('all')
  const batchDialogRef = useRef(null)
  useDialogA11y(!!batchPreview, closeBatchPreview, batchDialogRef)

  const selected = projects.find(function (p) { return p.id === selectedId }) || null
  const shots = selected && Array.isArray(selected.shots) ? selected.shots : []
  const stageOfShot = function (shot) {
    if (shot && batchRunningIds.indexOf(shot.id) >= 0) return { key: 'running', label: '生成中', tone: 'info', finalized: false }
    return shotStageOf(shot)
  }
  const candidateIds = []
  shots.forEach(function (shot) {
    shotCandidateIdsOf(shot).forEach(function (id) { if (candidateIds.indexOf(id) < 0) candidateIds.push(id) })
  })
  const candidateKey = candidateIds.join(',')
  const batchTargets = shots.filter(function (shot) { return shot.status === 'planned' || shot.status === 'failed' })
  const stageCounts = { planned: 0, running: 0, review: 0, failed: 0, final: 0, skipped: 0 }
  shots.forEach(function (shot) {
    const key = stageOfShot(shot).key
    if (Object.prototype.hasOwnProperty.call(stageCounts, key)) stageCounts[key]++
  })
  const filteredShots = shotFilter === 'all'
    ? shots
    : shots.filter(function (shot) { return stageOfShot(shot).key === shotFilter })
  const roles = Array.isArray(props.roles) ? props.roles : []
  const addableRoles = roles.filter(function (role) { return role && role.id && castIds.indexOf(role.id) < 0 })

  useEffect(function () {
    if (newMode) return
    if (projects.length === 0) {
      if (selectedId) setSelectedId('')
      return
    }
    if (selectedId && projects.some(function (p) { return p.id === selectedId })) return
    const target = activeId && projects.some(function (p) { return p.id === activeId }) ? activeId : projects[0].id
    setSelectedId(target)
  }, [projects, activeId, selectedId, newMode])

  useEffect(function () {
    if (newMode) return
    if (!selected) return
    if (draftProjectId === selected.id) return
    setDraft(projectDraftOf(selected))
    setDraftProjectId(selected.id)
    setCastIds(Array.isArray(selected.characterIds) ? selected.characterIds.slice() : [])
    setRoleToAdd('')
    setEditingShotId('')
    setShotFilter('all')
    setError('')
    setDeleteArmed(false)
    setArmedShotId('')
  }, [selected, draftProjectId, newMode])

  useEffect(function () {
    setCompareA(null)
    setCompareB(null)
  }, [selectedId])

  useEffect(function () {
    let alive = true
    if (!candidateKey) {
      setRecords({})
      return function () { alive = false }
    }
    apiGet('/history?ids=' + encodeURIComponent(candidateKey)).then(function (r) {
      if (!alive) return
      const map = {}
      ;(r && Array.isArray(r.items) ? r.items : []).forEach(function (rec) { if (rec && rec.id) map[rec.id] = rec })
      setRecords(map)
    }).catch(function () { /* 候选结果读取失败不阻塞项目编辑 */ })
    return function () { alive = false }
  }, [candidateKey, selectedId])

  function startNew() {
    setNewMode(true)
    setSelectedId('')
    setDraft(emptyProjectDraft())
    setDraftProjectId('')
    setCastIds([])
    setRoleToAdd('')
    setEditingShotId('')
    setShotFilter('all')
    setError('')
    setDeleteArmed(false)
    setArmedShotId('')
    setShotDraft(emptyShotDraft())
  }

  function selectItem(project) {
    if (!project) return
    setNewMode(false)
    setSelectedId(project.id)
    setDraft(projectDraftOf(project))
    setDraftProjectId(project.id)
    setCastIds(Array.isArray(project.characterIds) ? project.characterIds.slice() : [])
    setRoleToAdd('')
    setEditingShotId('')
    setShotFilter('all')
    setError('')
    setDeleteArmed(false)
    setArmedShotId('')
  }

  function updateField(key, value) {
    setDraft(function (prev) { return Object.assign({}, prev || emptyProjectDraft(), { [key]: value }) })
  }

  function updateShotField(key, value) {
    setShotDraft(function (prev) { return Object.assign({}, prev || emptyShotDraft(), { [key]: value }) })
  }

  function addCast() {
    if (!roleToAdd) return
    setCastIds(function (prev) { return prev.indexOf(roleToAdd) >= 0 ? prev : prev.concat([roleToAdd]) })
    setRoleToAdd('')
  }

  function removeCast(id) {
    setCastIds(function (prev) { return prev.filter(function (x) { return x !== id }) })
    if (roleToAdd === id) setRoleToAdd('')
  }

  function replaceProject(project) {
    if (!project) return
    const next = projects.map(function (p) { return p.id === project.id ? project : p })
    if (props.onProjectsChanged) props.onProjectsChanged(next, null)
  }

  function toast(message, kind) {
    if (props.showToast) props.showToast(message, kind)
  }

  async function saveProject() {
    if (busy) return
    if (!String(draft.name || '').trim()) { setError('项目名称不能为空'); return }
    setBusy('save')
    setError('')
    try {
      const body = Object.assign(projectPayloadOf(draft), { characterIds: castIds.slice() })
      const r = selected && !newMode
        ? await apiPut('/projects/' + encodeURIComponent(selected.id), body)
        : await apiPost('/projects', body)
      const saved = r && r.project
      if (!saved) throw new Error('接口没有返回项目信息')
      setNewMode(false)
      setSelectedId(saved.id)
      setDraftProjectId(saved.id)
      setDraft(projectDraftOf(saved))
      setCastIds(Array.isArray(saved.characterIds) ? saved.characterIds.slice() : [])
      setRoleToAdd('')
      setDeleteArmed(false)
      if (props.onProjectsChanged) props.onProjectsChanged(r.items || [], null)
      toast('已保存项目「' + saved.name + '」', 'success')
    } catch (e) {
      setError('保存失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  function setActiveProject() {
    if (!selected || !props.onSelectProject) return
    props.onSelectProject(selected.id)
    toast('已切换到项目「' + selected.name + '」', 'success')
  }

  async function deleteProject() {
    if (!selected || busy) return
    if (!deleteArmed) { setDeleteArmed(true); return }
    setBusy('delete')
    setError('')
    try {
      const r = await apiDelete('/projects/' + encodeURIComponent(selected.id))
      const items = r && Array.isArray(r.items) ? r.items : []
      const removedId = selected.id
      if (props.onProjectDeleted) props.onProjectDeleted(removedId)
      if (props.onProjectsChanged) props.onProjectsChanged(items, null)
      setDeleteArmed(false)
      if (items.length) selectItem(items[0])
      else startNew()
      toast('已删除项目', 'info')
    } catch (e) {
      setError('删除失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function addShot() {
    if (!selected || busy) return
    if (!String(shotDraft.title || shotDraft.prompt || '').trim()) {
      setError('镜头至少需要标题或提示词')
      return
    }
    setBusy('shot-add')
    setError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/shots', { shots: [shotDraft] })
      if (r && r.project) replaceProject(r.project)
      setShotDraft(emptyShotDraft())
      toast('已添加镜头', 'success')
    } catch (e) {
      setError('添加镜头失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function putShot(shotId, patch, successMessage) {
    if (!selected || busy) return false
    setBusy('shot:' + shotId)
    setError('')
    try {
      const r = await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(shotId), patch)
      if (r && r.project) replaceProject(r.project)
      if (successMessage) toast(successMessage, 'success')
      setArmedShotId('')
      return true
    } catch (e) {
      setError('更新镜头失败：' + String((e && e.message) || e))
      return false
    } finally { setBusy('') }
  }

  async function deleteShot(shot) {
    if (!selected || !shot || busy) return
    if (armedShotId !== shot.id) { setArmedShotId(shot.id); return }
    setBusy('shot:' + shot.id)
    setError('')
    try {
      const r = await apiDelete('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(shot.id))
      if (r && r.project) replaceProject(r.project)
      setArmedShotId('')
      toast('已删除镜头', 'info')
    } catch (e) {
      setError('删除镜头失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  function toggleFinal(shot, historyId) {
    if (!shot || !historyId) return
    const next = shot.finalHistoryId === historyId ? '' : historyId
    putShot(shot.id, { finalHistoryId: next }, next ? '已设为定稿' : '已取消定稿')
  }

  function startEditShot(shot) {
    if (!shot) return
    const legacy = shot.mode === 'sheet'
    setEditingShotId(shot.id)
    setShotEditDraft({
      title: shot.title || '',
      prompt: shot.prompt || '',
      requirement: legacy ? (shot.requirement || (FALLBACK_MODES.sheet.requirement || '')) : (shot.requirement || ''),
      mode: legacy ? 'free' : (shot.mode || 'free'),
      aspect: shot.aspect || '',
      resolution: shot.resolution || '',
      style: shot.style || '',
    })
    if (legacy) toast('旧版设定图模式已下线，保存时将改为自由创作并保留原提示词', 'info')
  }

  function updateShotEdit(key, value) {
    setShotEditDraft(function (prev) { return Object.assign({}, prev || emptyShotDraft(), { [key]: value }) })
  }

  async function saveShotEdit(shot) {
    if (!shot || busy) return
    if (!String(shotEditDraft.title || shotEditDraft.prompt || '').trim()) {
      setError('镜头至少需要标题或提示词')
      return
    }
    const ok = await putShot(shot.id, {
      title: shotEditDraft.title,
      prompt: shotEditDraft.prompt,
      requirement: shotEditDraft.requirement,
      mode: shotEditDraft.mode,
      aspect: shotEditDraft.aspect,
      resolution: shotEditDraft.resolution,
      style: shotEditDraft.style,
    }, '已保存镜头修改')
    if (ok) setEditingShotId('')
  }

  async function reloadRecords(ids) {
    const list = Array.isArray(ids) ? ids : candidateIds
    if (!list.length) { setRecords({}); return }
    try {
      const r = await apiGet('/history?ids=' + encodeURIComponent(list.join(',')))
      const map = {}
      ;(r && Array.isArray(r.items) ? r.items : []).forEach(function (rec) { if (rec && rec.id) map[rec.id] = rec })
      setRecords(map)
    } catch (e) { /* ignore */ }
  }

  async function reviewProjectCandidates() {
    if (reviewBusy) return
    const ids = candidateIds.slice()
    if (!ids.length) { toast('当前项目还没有候选结果', 'info'); return }
    setReviewBusy(true)
    setReviewStage('提交批量评图…')
    setReviewSummary('')
    try {
      const started = await apiPost('/history/review/batch', {
        historyIds: ids,
        projectId: selected ? selected.id : '',
      })
      const jobId = started && started.jobId
      if (!jobId) throw new Error('批量评图没有返回任务 id')
      let job = null
      for (let i = 0; i < 600; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, 700) })
        job = await apiGet('/job?id=' + encodeURIComponent(jobId))
        if (!job || job.status !== 'running') break
        setReviewStage(job.stage || '批量评图中…')
      }
      if (!job || job.status === 'running') throw new Error('批量评图超时，可在任务中心查看')
      if (job.status === 'failed') throw new Error(job.error || '批量评图失败')
      const result = job.result || null
      const summary = result
        ? ('新评 ' + (result.reviewed || 0) + ' 张' + (result.alreadyReviewed ? '，跳过已有 ' + result.alreadyReviewed + ' 张' : '') + (result.failed ? '，失败 ' + result.failed + ' 张' : '') + (result.averageOverall != null ? '，平均 ' + result.averageOverall + ' 分' : ''))
        : '批量评图完成'
      setReviewSummary(summary)
      toast('批量评图完成：' + summary, result && result.failed ? 'info' : 'success')
      await reloadRecords(ids)
    } catch (e) {
      setReviewSummary('')
      toast('批量评图失败：' + String((e && e.message) || e), 'error')
    } finally {
      setReviewBusy(false)
      setReviewStage('')
    }
  }

  function closeBatchPreview() {
    if (batchBusy === 'confirm' || batchBusy === 'running') return
    setBatchPreview(null)
    setBatchError('')
    setBatchBudgetAccepted(false)
  }

  async function openBatchPreview(shotIds) {
    if (!selected || batchBusy) return
    const explicit = Array.isArray(shotIds) ? shotIds.filter(Boolean) : null
    const targets = explicit && explicit.length
      ? shots.filter(function (shot) { return explicit.indexOf(shot.id) >= 0 })
      : shots.filter(function (shot) { return shot.status === 'planned' || shot.status === 'failed' })
    if (!targets.length) { toast(explicit ? '没有可生成的镜头' : '没有待生成或失败的镜头', 'info'); return }
    setBatchBusy('preview')
    setBatchError('')
    setBatchBudgetAccepted(false)
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/batch-generate/preview', {
        shotIds: targets.map(function (shot) { return shot.id }),
        sessionId: props.sessionId || '',
      })
      if (!r || !Array.isArray(r.items)) throw new Error('预览接口返回格式错误')
      setBatchPreview(r)
    } catch (e) {
      toast('准备批量生成失败：' + String((e && e.message) || e), 'error')
    } finally { setBatchBusy('') }
  }

  async function confirmBatchGenerate() {
    if (!batchPreview || batchBusy) return
    const budget = batchPreview.budget || {}
    if (budget.blocked) { setBatchError(budget.message || '本次批量生成已被预算策略阻止'); return }
    if (budget.requiresConfirmation && !batchBudgetAccepted) { setBatchError('请先勾选确认超出预算'); return }
    if (!batchPreview.confirmToken || !batchPreview.count) { setBatchError('没有可执行的镜头'); return }
    setBatchBusy('confirm')
    setBatchError('')
    try {
      const r = await apiPost('/projects/' + encodeURIComponent(selected.id) + '/batch-generate', {
        confirmToken: batchPreview.confirmToken,
        sessionId: props.sessionId || '',
        budgetOverride: budget.requiresConfirmation === true,
      })
      const jobId = r && r.jobId
      if (!jobId) throw new Error('接口没有返回任务 ID')
      const previewShotIds = (batchPreview.items || []).filter(function (it) { return it && it.ok && it.shotId }).map(function (it) { return it.shotId })
      const shotIds = Array.isArray(r.shotIds) && r.shotIds.length ? r.shotIds : previewShotIds
      setBatchPreview(null)
      setBatchBudgetAccepted(false)
      setBatchRunningIds(shotIds.slice())
      setBatchBusy('running')
      setBatchProgress('排队中…')
      let job = null
      for (let i = 0; i < 600; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, 700) })
        job = await apiGet('/job?id=' + encodeURIComponent(jobId))
        if (!job || job.status !== 'running') break
        setBatchProgress(job.stage || '批量生成中…')
      }
      if (!job || job.status === 'running') throw new Error('批量生成超时，可在任务中心查看')
      const items = Array.isArray(job.items) ? job.items : []
      let attached = 0
      for (let i = 0; i < shotIds.length; i++) {
        const sid = shotIds[i]
        const item = items[i]
        if (!sid || !item) continue
        if (item.status === 'done' && item.historyId) {
          try {
            await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(sid), {
              historyId: item.historyId,
              candidateHistoryIds: [item.historyId],
              status: 'done',
            })
            attached++
          } catch (e) { /* 单个镜头回填失败不阻塞其它镜头 */ }
        } else if (item.status === 'failed') {
          const old = shots.find(function (shot) { return shot.id === sid })
          if (old && old.status === 'planned') {
            try {
              await apiPut('/projects/' + encodeURIComponent(selected.id) + '/shots/' + encodeURIComponent(sid), { status: 'failed' })
            } catch (e) { /* ignore */ }
          }
        }
      }
      if (props.onRefreshProjects) await props.onRefreshProjects()
      const failedCount = Number(job.failed) || 0
      const cancelledCount = Number(job.cancelled) || 0
      const summary = attached + ' 个镜头完成' + (failedCount ? '，' + failedCount + ' 个失败' : '') + (cancelledCount ? '，' + cancelledCount + ' 个取消' : '')
      toast('批量生成结束：' + summary, failedCount || cancelledCount ? 'info' : 'success')
    } catch (e) {
      const message = String((e && e.message) || e)
      setBatchError(message)
      toast('批量生成失败：' + message, 'error')
    } finally {
      setBatchRunningIds([])
      setBatchBusy('')
      setBatchProgress('')
    }
  }

  async function openShotReview(record, force) {
    if (!record || !record.id) return
    if (!force && record.review && typeof record.review === 'object') {
      setReviewModal({ record: record, busy: false, result: record.review, error: '' })
      return
    }
    const base = Object.assign({}, record, { id: record.id, files: record.files && record.files.length ? record.files : [''], prompt: record.prompt || '' })
    setReviewModal({ record: base, busy: true, result: base.review || null, error: '' })
    try {
      const r = await apiPost('/history/' + encodeURIComponent(base.id) + '/review', { projectId: selected ? selected.id : '' })
      const review = r && r.review
      const updated = review ? Object.assign({}, base, { review: review }) : base
      if (review) setRecords(function (prev) { return Object.assign({}, prev, { [base.id]: Object.assign({}, prev[base.id] || base, { review: review }) }) })
      setReviewModal({ record: updated, busy: false, result: review || null, error: '' })
      if (review) toast('AI 评图完成', 'success')
    } catch (e) {
      setReviewModal({ record: base, busy: false, result: null, error: String((e && e.message) || e) })
    }
  }

  function modeLabelOf(id) {
    const m = FALLBACK_MODES[id]
    return m ? m.label : (id || 'free')
  }

  const field = function (key, label, opts) {
    const o = opts || {}
    return h('label', { key: key, className: 'iwb-project-field' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, label),
      o.multiline
        ? h('textarea', {
          className: 'iwb-textarea', rows: o.rows || 2, value: draft[key] || '',
          placeholder: o.placeholder || '',
          onChange: function (e) { updateField(key, e.target.value) },
        })
        : h('input', {
          type: 'text', className: 'iwb-input', value: draft[key] || '',
          placeholder: o.placeholder || '',
          onChange: function (e) { updateField(key, e.target.value) },
        }),
    ])
  }

  const shotCard = function (shot, index) {
    const running = batchRunningIds.indexOf(shot.id) >= 0
    const stage = stageOfShot(shot)
    const candidates = shotCandidateIdsOf(shot)
    const shotBusy = busy === 'shot:' + shot.id || running
    const editing = editingShotId === shot.id
    const primaryResultId = shot.finalHistoryId || shot.historyId || ''
    const primaryResult = primaryResultId ? records[primaryResultId] || null : null
    const editField = function (key, placeholder) {
      return h('input', {
        type: 'text', className: 'iwb-input', value: shotEditDraft[key] || '', placeholder: placeholder || '',
        onChange: function (e) { updateShotEdit(key, e.target.value) },
      })
    }
    const editBody = editing ? h('div', { key: 'edit', className: 'iwb-project-shot-edit' }, [
      editField('title', '镜头标题'),
      h('textarea', {
        className: 'iwb-textarea', rows: 3, value: shotEditDraft.prompt || '', placeholder: '镜头提示词 / 画面描述',
        onChange: function (e) { updateShotEdit('prompt', e.target.value) },
      }),
      h('div', { key: 'row', className: 'iwb-project-shot-edit-row' }, [
        h('select', {
          className: 'iwb-input', value: shotEditDraft.mode,
          'aria-label': '镜头创作模式',
          onChange: function (e) { updateShotEdit('mode', e.target.value) },
        }, MODE_ORDER.map(function (m) { return h('option', { key: m, value: m }, (FALLBACK_MODES[m] && FALLBACK_MODES[m].label) || m) })),
        h('select', {
          className: 'iwb-input', value: shotEditDraft.aspect,
          'aria-label': '镜头画幅',
          onChange: function (e) { updateShotEdit('aspect', e.target.value) },
        }, [h('option', { key: '', value: '' }, '默认画幅')].concat(ASPECTS.map(function (a) { return h('option', { key: a, value: a }, a) }))),
        h('select', {
          className: 'iwb-input', value: shotEditDraft.resolution,
          'aria-label': '镜头分辨率',
          onChange: function (e) { updateShotEdit('resolution', e.target.value) },
        }, [h('option', { key: '', value: '' }, '默认分辨率')].concat(RESOLUTIONS.map(function (r) { return h('option', { key: r, value: r }, r) }))),
        h('select', {
          className: 'iwb-input', value: shotEditDraft.style,
          'aria-label': '镜头画风',
          onChange: function (e) { updateShotEdit('style', e.target.value) },
        }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS)),
      ]),
      editField('requirement', '自定义自动要求（可选；留空使用模式默认要求）'),
      h('div', { key: 'refhint', className: 'iwb-foot-hint' }, '参考图：载入工作台后可在槽位调整，修改会自动同步回此镜头；批量生成会复用这些参考图。'),
      h('div', { key: 'acts', className: 'iwb-row iwb-project-shot-edit-actions' }, [
        h('button', { type: 'button', className: 'iwb-btn small primary', disabled: shotBusy, onClick: function () { saveShotEdit(shot) } }, shotBusy ? '保存中…' : '保存修改'),
        h('button', { type: 'button', className: 'iwb-btn small', disabled: shotBusy, onClick: function () { setEditingShotId('') } }, '取消'),
      ]),
    ]) : null
    return h('article', { key: shot.id, className: cx('iwb-project-shot-card', editing && 'is-editing') }, [
      h('div', { key: 'head', className: 'iwb-project-shot-card-head' }, [
        h('div', { key: 'l', className: 'iwb-project-shot-card-title-wrap' }, [
          h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(index + 1).padStart(2, '0')),
          h('span', { key: 't', className: 'iwb-project-shot-card-title' }, shot.title || '未命名镜头'),
          h('span', { key: 's', className: cx('iwb-shot-status', 'tone-' + stage.tone) }, stage.label),
        ]),
        editing ? null : h('div', { key: 'acts', className: 'iwb-project-shot-actions' }, [
          h('button', {
            key: 'apply', type: 'button', className: 'iwb-btn tiny primary',
            disabled: shotBusy,
            title: '把镜头参数载入图片创作工作台，生成后自动回填到此镜头',
            onClick: function () { if (props.onApplyShot) props.onApplyShot(selected, shot) },
          }, '载入工作台'),
          h('button', {
            key: 'gen', type: 'button', className: 'iwb-btn tiny',
            disabled: !!batchBusy || !!batchPreview || shotBusy,
            title: '使用当前镜头设置生成一张，结果会作为该镜头的新候选结果',
            onClick: function () { openBatchPreview([shot.id]) },
          }, '生成'),
          h('button', {
            key: 'edit', type: 'button', className: 'iwb-btn tiny',
            disabled: shotBusy,
            onClick: function () { startEditShot(shot) },
          }, '编辑'),
          primaryResultId ? h('button', {
            key: 'review', type: 'button', className: 'iwb-btn tiny', disabled: shotBusy,
            title: '查看或运行当前结果的 AI 评图',
            onClick: function () {
              openShotReview(primaryResult || { id: primaryResultId, files: [''], prompt: shot.prompt || shot.description || '', aspect: shot.aspect || '', resolution: shot.resolution || '', model: '' })
            },
          }, '评图') : null,
          primaryResultId && props.onOpenImage ? h('button', {
            key: 'view', type: 'button', className: 'iwb-btn tiny',
            title: '查看当前定稿 / 最近结果大图',
            onClick: function () { props.onOpenImage(historyImagePath(primaryResultId, 0), (shot.title || '未命名镜头') + ' · 镜头结果') },
          }, '大图') : null,
          primaryResult && props.onDownloadHistory ? h('button', {
            key: 'download', type: 'button', className: 'iwb-btn tiny',
            title: '下载当前定稿 / 最近结果',
            onClick: function () { props.onDownloadHistory(primaryResult) },
          }, '下载') : null,
          h('button', {
            key: 'del', type: 'button',
            className: cx('iwb-btn tiny', armedShotId === shot.id ? 'danger confirm' : ''),
            disabled: shotBusy,
            onClick: function () { deleteShot(shot) },
          }, armedShotId === shot.id ? '确认删除' : '删除'),
        ]),
      ]),
      editing ? editBody : h(React.Fragment, null, [
        h('div', { key: 'prompt', className: 'iwb-project-shot-card-prompt' }, shot.prompt || shot.description || '（无提示词）'),
        h('div', { key: 'meta', className: 'iwb-project-shot-card-meta' }, [
          modeLabelOf(shot.mode),
          shot.aspect || '',
          shot.resolution || '',
          shot.style || '',
          shot.refs && shot.refs.length ? '参考 ' + shot.refs.length + ' 张' : '',
          shot.updatedAt ? formatTime(shot.updatedAt) : '',
        ].filter(Boolean).join(' · ')),
        candidates.length ? h('div', { key: 'candidates', className: 'iwb-shot-candidates' }, [
          h('span', { key: 'l', className: 'iwb-shot-candidates-label' }, candidates.length > 1 ? '候选结果 · 点右上角「比」选 A/B' : '候选结果'),
        ].concat(candidates.map(function (hid) {
          const isFinal = shot.finalHistoryId === hid
          const rec = records[hid] || null
          const review = rec && rec.review && typeof rec.review === 'object' ? rec.review : null
          const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null
          const tone = overall === null ? '' : (overall >= 85 ? 'good' : overall >= 70 ? 'warn' : 'bad')
          const title = (isFinal ? '当前定稿；点击取消定稿' : '点击设为该镜头定稿') + (overall !== null ? ' · AI 评图 ' + overall + ' 分' : '')
          const compareRec = rec || { id: hid, files: [''], prompt: shot.prompt || shot.description || '', aspect: shot.aspect || '', resolution: shot.resolution || '', model: '' }
          const compareRole = compareA && compareA.id === hid ? 'A' : (compareB && compareB.id === hid ? 'B' : '')
          return h('div', { key: hid, className: 'iwb-shot-candidate-cell' }, [
            h('button', {
              key: 'pick', type: 'button',
              className: cx('iwb-shot-candidate', isFinal && 'is-final'),
              'aria-pressed': isFinal,
              disabled: shotBusy,
              title: title,
              onClick: function () { toggleFinal(shot, hid) },
            }, [
              h(Img, { key: 'im', path: historyImagePath(hid, 0), alt: '候选结果' }),
              overall !== null ? h('span', { key: 'score', className: cx('iwb-shot-candidate-score', tone) }, String(overall)) : null,
              isFinal ? h('span', { key: 'b', className: 'iwb-shot-candidate-badge' }, '定稿') : null,
            ]),
            h('button', {
              key: 'cmp', type: 'button',
              className: cx('iwb-shot-candidate-compare', compareRole === 'A' && 'is-a', compareRole === 'B' && 'is-b'),
              disabled: shotBusy,
              'aria-pressed': !!compareRole,
              title: compareRole ? '点击取消对比选择' : '加入 A/B 对比',
              onClick: function (e) {
                e.stopPropagation()
                if (compareRole) {
                  if (compareRole === 'A') setCompareA(null)
                  else setCompareB(null)
                  return
                }
                if (!compareA) { setCompareA(compareRec); return }
                if (!compareB) { setCompareB(compareRec); return }
                setCompareA(compareRec)
                setCompareB(null)
              },
            }, compareRole || '比'),
          ])
        }))) : h('div', { key: 'nocand', className: 'iwb-foot-hint iwb-shot-empty' }, '还没有生成结果；点「载入工作台」或「生成」后会自动回填到这里。'),
      ]),
    ])
  }

  const listNode = h('aside', { key: 'side', className: 'iwb-side iwb-project-ws-side' }, [
    h('div', { key: 'head', className: 'iwb-side-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-side-title' }, '项目'),
        h('div', { key: 'b', className: 'iwb-side-sub' }, projects.length ? '共 ' + projects.length + ' 个项目' : 'Style Bible 与分镜'),
      ]),
      h('button', { key: 'new', type: 'button', className: 'iwb-btn small', onClick: startNew }, [h(Icon, { key: 'i', name: 'plus', size: 13 }), '新建']),
    ]),
    h('div', { key: 'list', className: 'iwb-project-ws-list' },
      projects.length === 0
        ? h('div', { key: 'empty', className: 'iwb-empty' }, [h('div', { key: 'a' }, '还没有项目'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击「新建」建立项目设定与分镜')])
        : projects.map(function (p) {
          const list = Array.isArray(p.shots) ? p.shots : []
          const finalCount = list.filter(function (shot) { return stageOfShot(shot).key === 'final' }).length
          return h('button', {
            key: p.id, type: 'button',
            className: cx('iwb-project-ws-item', p.id === selectedId && !newMode && 'active'),
            onClick: function () { selectItem(p) },
          }, [
            h('span', { key: 'n', className: 'iwb-project-ws-item-name', title: p.name || '未命名项目' }, p.name || '未命名项目'),
            h('span', { key: 'm', className: 'iwb-project-ws-item-meta' }, list.length + ' 镜头' + (finalCount ? ' · 已定稿 ' + finalCount : '') + (p.id === activeId ? ' · 当前' : '') + (p.updatedAt ? ' · ' + formatTime(p.updatedAt) : '')),
          ])
        }),
    ),
  ])

  let mainContent
  if (!selected && !newMode) {
    mainContent = h('div', { key: 'empty-main', className: 'iwb-empty iwb-project-ws-empty' }, [
      h(Icon, { key: 'i', name: 'layers', size: 30 }),
      h('div', { key: 'a' }, '还没有项目'),
      h('div', { key: 'b', className: 'iwb-empty-sub' }, '新建项目后可以保存 Style Bible、管理分镜镜头并载入图片创作工作台。'),
      h('button', { key: 'c', type: 'button', className: 'iwb-btn primary', onClick: startNew }, '新建项目'),
    ])
  } else {
    mainContent = h('div', { key: 'editor', className: 'iwb-project-ws-editor' }, [
      error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
      h('section', { key: 'style', className: 'iwb-project-ws-card' }, [
        h('div', { key: 'head', className: 'iwb-project-ws-card-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-section-title' }, newMode ? '新建项目' : 'Style Bible / 项目设定'),
            h('div', { key: 'b', className: 'iwb-section-sub' }, newMode ? '填写名称与风格设定，创建后可添加分镜镜头' : '项目风格会自动加入提示词，并供 AI 助手与 Agent 读取'),
          ]),
          selected && !newMode ? h('div', { key: 'a', className: 'iwb-row' }, [
            selected.id === activeId
              ? h('span', { key: 'cur', className: 'iwb-pill ok' }, '当前项目')
              : h('button', { key: 'use', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: setActiveProject }, '设为当前项目'),
          ]) : null,
        ]),
        h('div', { key: 'grid', className: 'iwb-project-grid' }, [
          field('name', '项目名称', { placeholder: '例如：雨夜侦探分镜' }),
          field('brief', '项目目标 / 简介', { multiline: true, rows: 2, placeholder: '这组图要表达什么、使用场景、交付目标' }),
          field('styleKeywords', '风格关键词', { placeholder: '例如：电影感、暗调、雨夜霓虹、胶片颗粒' }),
          field('palette', '配色', { placeholder: '例如：青蓝 + 暖橙点缀' }),
          field('lighting', '光线', { placeholder: '例如：低调侧逆光、湿润地面反光' }),
          field('camera', '镜头', { placeholder: '例如：35mm、浅景深、低机位' }),
          field('composition', '构图', { placeholder: '例如：留白、中心对称、电影宽银幕' }),
          field('avoid', '避免项', { placeholder: '例如：不要文字、不要卡通渲染、不要过曝' }),
          field('notes', '备注 / 验收偏好', { multiline: true, rows: 2, placeholder: '角色、道具、场景连续性等长期要求' }),
        ]),
        h('div', { key: 'cast', className: 'iwb-project-cast' }, [
          h('div', { key: 'head', className: 'iwb-row iwb-project-cast-head' }, [
            h('span', { key: 'l', className: 'iwb-field-label' }, '关联角色（项目角色表）'),
            h('span', { key: 'h', className: 'iwb-foot-hint' }, '角色出演镜头与批量生成会带入这些角色的参考图（最多前 3 个角色）'),
          ]),
          castIds.length ? h('div', { key: 'list', className: 'iwb-project-cast-list' }, castIds.map(function (id) {
            const role = roles.find(function (x) { return x && x.id === id })
            return h('span', { key: id, className: cx('iwb-project-cast-chip', !role && 'is-missing') }, [
              h('span', { key: 'n', className: 'iwb-project-cast-name' }, role ? (role.name || '未命名角色') : ('已失效角色 ' + id)),
              h('button', {
                key: 'x', type: 'button', className: 'iwb-project-cast-remove',
                'aria-label': '移除关联角色 ' + (role ? role.name : id), title: '移除关联角色',
                onClick: function () { removeCast(id) },
              }, h(Icon, { name: 'x', size: 11 })),
            ])
          })) : h('div', { key: 'empty', className: 'iwb-foot-hint' }, '还没有关联角色；可在下方选择角色加入项目。'),
          h('div', { key: 'add', className: 'iwb-row iwb-project-cast-add' }, [
            h('select', {
              key: 'sel', className: 'iwb-input small', value: roleToAdd,
              'aria-label': '选择要关联的角色',
              onChange: function (e) { setRoleToAdd(e.target.value) },
            }, [h('option', { key: '', value: '' }, addableRoles.length ? '选择角色…' : '角色库暂无可关联角色')].concat(addableRoles.map(function (role) {
              return h('option', { key: role.id, value: role.id }, (role.name || '未命名角色') + (role.status === '已锁定' ? ' · 已锁定' : ''))
            }))),
            h('button', { key: 'add', type: 'button', className: 'iwb-btn small', disabled: !roleToAdd || !!busy, onClick: addCast }, '关联角色'),
          ]),
        ]),
        h('div', { key: 'acts', className: 'iwb-project-actions' }, [
          h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: !!busy, onClick: saveProject }, busy === 'save' ? '保存中…' : (newMode ? '创建项目' : '保存项目')),
          newMode && projects.length ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: function () { selectItem(projects[0]) } }, '取消') : null,
          selected && !newMode ? h('button', {
            key: 'del', type: 'button',
            className: cx('iwb-btn', deleteArmed ? 'danger confirm' : 'danger'),
            disabled: !!busy,
            onClick: deleteProject,
          }, deleteArmed ? '确认删除项目' : '删除项目') : null,
          selected && !newMode ? h('span', { key: 'hint', className: 'iwb-foot-hint' }, '保存项目不会触发付费生成；镜头结果回填后状态会自动更新') : null,
        ]),
      ]),
      selected && !newMode ? h('section', { key: 'shots', className: 'iwb-project-ws-card iwb-project-ws-shots' }, [
        h('div', { key: 'head', className: 'iwb-project-ws-card-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-section-title' }, '分镜镜头（' + shots.length + '）'),
            h('div', { key: 'b', className: 'iwb-section-sub' }, '点「载入工作台」把镜头参数带入图片创作；生成完成后自动回填候选结果；点候选图可设为定稿。'),
          ]),
          h('div', { key: 'tools', className: 'iwb-row iwb-project-review-tools' }, [
            h('button', {
              key: 'batch', type: 'button', className: 'iwb-btn small',
              disabled: !!batchBusy || !!batchPreview || reviewBusy || !batchTargets.length,
              title: '按待生成 / 失败镜头列表批量生成；先预览提示词、费用与错误，再统一确认',
              onClick: openBatchPreview,
            }, batchBusy === 'preview' ? '准备中…' : (batchBusy === 'running' ? '批量生成中…' : ('批量生成待生成（' + batchTargets.length + '）'))),
            h('button', {
              key: 'review', type: 'button', className: 'iwb-btn small',
              disabled: reviewBusy || !!batchBusy || !candidateIds.length,
              title: '批量评审当前项目的所有候选结果；已有评图的记录会跳过',
              onClick: reviewProjectCandidates,
            }, reviewBusy ? '评图中…' : '批量评图'),
            batchBusy === 'running' && batchProgress ? h('span', { key: 'bp', className: 'iwb-foot-hint' }, batchProgress) : null,
            reviewBusy || reviewSummary ? h('span', { key: 'state', className: 'iwb-foot-hint' }, reviewBusy ? (reviewStage || '批量评图中…') : reviewSummary) : null,
          ]),
        ]),
        shots.length ? h('div', { key: 'filters', className: 'iwb-project-shot-filters', role: 'group', 'aria-label': '按镜头状态筛选' }, [
          [['all', '全部', shots.length], ['planned', '待生成', stageCounts.planned], ['review', '待审片', stageCounts.review], ['failed', '需重跑', stageCounts.failed], ['final', '已定稿', stageCounts.final]]
            .map(function (x) {
              return h('button', {
                key: x[0], type: 'button',
                className: cx('iwb-chip', shotFilter === x[0] && 'active'),
                'aria-pressed': shotFilter === x[0],
                onClick: function () { setShotFilter(x[0]) },
              }, x[1] + ' ' + x[2])
            }),
        ]) : null,
        shots.length
          ? (filteredShots.length
            ? h('div', { key: 'list', className: 'iwb-project-shot-board' }, filteredShots.map(function (shot) {
              return shotCard(shot, shots.findIndex(function (item) { return item.id === shot.id }))
            }))
            : h('div', { key: 'filtered-empty', className: 'iwb-empty', style: { padding: '18px 10px' } }, '当前筛选条件下没有镜头'))
          : h('div', { key: 'empty', className: 'iwb-empty', style: { padding: '18px 10px' } }, [
            h('div', { key: 'a' }, '还没有镜头'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, '在下方添加一个镜头，或让 DSH Agent 用 storyboard_manage 生成分镜清单。'),
          ]),
        h('div', { key: 'add', className: 'iwb-project-shot-add' }, [
          h('div', { key: 't', className: 'iwb-field-label' }, '添加镜头'),
          h('input', {
            key: 'title', type: 'text', className: 'iwb-input',
            placeholder: '镜头标题，例如：雨夜街角相遇',
            value: shotDraft.title,
            onChange: function (e) { updateShotField('title', e.target.value) },
          }),
          h('textarea', {
            key: 'prompt', className: 'iwb-textarea', rows: 2,
            placeholder: '镜头提示词 / 画面描述',
            value: shotDraft.prompt,
            onChange: function (e) { updateShotField('prompt', e.target.value) },
          }),
          h('div', { key: 'row', className: 'iwb-project-shot-row' }, [
            h('select', {
              key: 'mode', className: 'iwb-input', value: shotDraft.mode,
              'aria-label': '镜头创作模式',
              onChange: function (e) { updateShotField('mode', e.target.value) },
            }, MODE_ORDER.map(function (m) {
              return h('option', { key: m, value: m }, (FALLBACK_MODES[m] && FALLBACK_MODES[m].label) || m)
            })),
            h('select', {
              key: 'aspect', className: 'iwb-input', value: shotDraft.aspect,
              'aria-label': '镜头画幅',
              onChange: function (e) { updateShotField('aspect', e.target.value) },
            }, [h('option', { key: '', value: '' }, '默认画幅')].concat(ASPECTS.map(function (a) { return h('option', { key: a, value: a }, a) }))),
            h('select', {
              key: 'style', className: 'iwb-input', value: shotDraft.style,
              'aria-label': '镜头画风',
              onChange: function (e) { updateShotField('style', e.target.value) },
            }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS)),
          ]),
          h('button', { key: 'add', type: 'button', className: 'iwb-btn small primary', disabled: !!busy, onClick: addShot }, busy === 'shot-add' ? '添加中…' : '＋ 添加镜头'),
        ]),
      ]) : null,
    ])
  }

  const batchBg = batchPreview && batchPreview.budget ? batchPreview.budget : {}
  const batchModal = batchPreview ? h('div', {
    key: 'batch-confirm', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) closeBatchPreview() },
  }, h('div', {
    className: 'iwb-modal iwb-batch-modal', ref: batchDialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-batch-confirm-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-batch-confirm-title', className: 'iwb-modal-title' }, '确认批量生成' + (selected ? ' · ' + selected.name : '')),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '共 ' + (batchPreview.total || 0) + ' 个镜头，可执行 ' + (batchPreview.count || 0) + ' 个；确认后才会调用模型并计费'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭批量生成确认',
        disabled: batchBusy === 'confirm' || batchBusy === 'running', onClick: closeBatchPreview, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-batch-body' }, [
      batchError ? h('div', { key: 'err', className: 'iwb-validation' }, batchError) : null,
      h('div', { key: 'list', className: 'iwb-batch-list' }, (batchPreview.items || []).map(function (item, index) {
        return h('div', { key: item.shotId || index, className: cx('iwb-batch-item', !item.ok && 'is-bad') }, [
          h('div', { key: 'head', className: 'iwb-batch-item-head' }, [
            h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(index + 1).padStart(2, '0')),
            h('span', { key: 't', className: 'iwb-batch-item-title' }, item.title || '未命名镜头'),
            h('span', { key: 's', className: cx('iwb-shot-status', item.ok ? 'tone-info' : 'tone-bad') }, item.ok ? '可生成' : '跳过'),
          ]),
          item.ok
            ? h('div', { key: 'meta', className: 'iwb-batch-item-meta' }, [modeLabelOf(item.mode), item.aspect || '', item.resolution || '', item.refsCount ? '参考 ' + item.refsCount + ' 张' : '', item.model || ''].filter(Boolean).join(' · '))
            : h('div', { key: 'err', className: 'iwb-validation' }, item.error || '无法生成'),
          item.ok ? h('pre', { key: 'p', className: 'iwb-batch-item-prompt' }, item.apiPrompt || item.prompt || '') : null,
        ])
      })),
      h('div', { key: 'budget', className: 'iwb-batch-budget' }, [
        h('div', { key: 'msg', className: 'iwb-batch-budget-msg' }, batchBg.message || ''),
        batchBg.blocked ? h('div', { key: 'block', className: 'iwb-validation' }, batchBg.message || '已超过预算上限，已阻止提交') : null,
        batchBg.requiresConfirmation && !batchBg.blocked ? h('label', { key: 'ok', className: 'iwb-batch-budget-check' }, [
          h('input', {
            type: 'checkbox', checked: batchBudgetAccepted,
            onChange: function (e) { setBatchBudgetAccepted(e.target.checked) },
          }),
          h('span', { key: 't' }, '我确认本次预计超出预算并继续'),
        ]) : null,
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot iwb-batch-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: batchBusy === 'confirm', onClick: closeBatchPreview }, '取消'),
      h('button', {
        key: 'ok', type: 'button', className: 'iwb-btn primary',
        disabled: !!batchBusy || !batchPreview.count || batchBg.blocked || (batchBg.requiresConfirmation && !batchBudgetAccepted),
        onClick: confirmBatchGenerate,
      }, batchBusy === 'confirm' ? '提交中…' : ('确认生成 ' + (batchPreview.count || 0) + ' 个镜头')),
    ]),
  ])) : null

  return h('div', { className: 'iwb-project-workspace' }, [
    listNode,
    h('main', { key: 'main', className: 'iwb-canvas iwb-project-ws-main' }, mainContent),
    batchModal,
    reviewModal ? h(ImageReviewModal, {
      key: 'project-review',
      state: reviewModal,
      onClose: function () { setReviewModal(null) },
      onRun: function () { const rec = reviewModal.record; setReviewModal(null); openShotReview(rec, true) },
      onApplyPrompt: function (prompt) {
        setReviewModal(null)
        if (props.onApplyReviewPrompt) props.onApplyReviewPrompt(prompt)
      },
      onRetrySuggestion: function (prompt) {
        const rec = reviewModal.record
        setReviewModal(null)
        if (props.onRetryReviewSuggestion) props.onRetryReviewSuggestion(rec, prompt)
      },
    }) : null,
    compareA && compareB ? h(CompareModal, {
      key: 'project-compare',
      a: compareA,
      b: compareB,
      onClose: function () { setCompareA(null); setCompareB(null) },
      onApplyPrompt: props.onApplyReviewPrompt,
    }) : null,
  ])
}

export { ProjectWorkspace }
