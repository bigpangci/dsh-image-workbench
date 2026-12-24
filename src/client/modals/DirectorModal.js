// 导演模式弹窗：创建持久化目标 / 待办计划，预览后确认批量生成，自动评图并给出重跑建议。
import { apiGet, apiPost, apiPut, cx } from '../shared/api.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

const STATUS_LABELS = {
  ready: '待生成',
  generating: '生成中',
  reviewing: 'AI 评图中',
  retry_ready: '待确认重跑',
  completed: '已完成',
  failed: '失败',
  review_failed: '评图失败',
  needs_attention: '需人工处理',
  cancelled: '已取消',
}

function DirectorModal(props) {
  const open = !!props.open
  const project = props.project || null
  const dialogRef = useRef(null)
  const [runs, setRuns] = useState([])
  const [run, setRun] = useState(null)
  const [creating, setCreating] = useState(false)
  const [goal, setGoal] = useState('')
  const [maxRetries, setMaxRetries] = useState(1)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [excluded, setExcluded] = useState([])
  const [budgetAccepted, setBudgetAccepted] = useState(false)
  const [editingShotId, setEditingShotId] = useState('')
  const [promptDraft, setPromptDraft] = useState('')
  const [savingShot, setSavingShot] = useState('')
  useEffect(function () {
    setExcluded([])
    setPreview(null)
    setBudgetAccepted(false)
    setEditingShotId('')
    setPromptDraft('')
    setSavingShot('')
  }, [open, run?.id, run?.status, run?.jobId])
  useDialogA11y(open, function () { if (!busy) props.onClose && props.onClose() }, dialogRef)

  function toast(message, kind) {
    if (typeof props.toast === 'function') props.toast(message, kind)
  }

  async function loadRuns(selectId, signal) {
    if (!project || !project.id) return
    try {
      const r = await apiGet('/director/runs?projectId=' + encodeURIComponent(project.id))
      if (signal.aborted) return
      const items = r && Array.isArray(r.items) ? r.items : []
      setRuns(items)
      if (selectId) {
        const picked = items.find((x) => x.id === selectId)
        if (picked) setRun(picked)
        else {
          try {
            const one = await apiGet('/director/runs/' + encodeURIComponent(selectId))
            if (!signal.aborted && one?.run?.projectId === project.id) setRun(one.run)
          } catch (e) { /* 计划刚创建但尚未出现在列表时忽略 */ }
        }
      } else if (items.length) {
        const active = items.find((x) => !['completed', 'cancelled'].includes(x.status))
        setRun(active || items[0])
      }
    } catch (e) {
      if (!signal.aborted) setError('读取导演计划失败：' + String((e && e.message) || e))
    }
  }

  useEffect(function () {
    if (!open || !project) return
    setRun(null)
    setRuns([])
    setCreating(false)
    setError('')
    setPreview(null)
    setBudgetAccepted(false)
    setGoal(project.brief || project.name || '')
    setMaxRetries(1)
    const controller = new AbortController()
    loadRuns(props.selectRunId || '', controller.signal)
    return () => controller.abort()
  }, [open, project && project.id, props.selectRunId])

  useEffect(function () {
    if (!open || !run || !run.id) return undefined
    if (run.status !== 'generating' && run.status !== 'reviewing') return undefined
    let alive = true
    const timer = setInterval(function () {
      apiGet('/director/runs/' + encodeURIComponent(run.id)).then(function (r) {
        if (!alive || !r || !r.run) return
        const next = r.run
        setRun(next)
        setRuns(function (prev) { return prev.map(function (x) { return x.id === next.id ? next : x }) })
        if (next.status !== 'generating' && next.status !== 'reviewing') {
          if (typeof props.onRefreshProjects === 'function') props.onRefreshProjects()
          if (next.status === 'retry_ready') toast('评图完成，有 ' + (next.retryShotIds || []).length + ' 个镜头建议重跑', 'info')
          if (next.status === 'completed') toast('导演计划已完成', 'success')
          if (next.status === 'review_failed') toast('AI 评图失败，可点击重新评图', 'error')
        }
      }).catch(function () { /* 下一轮重试 */ })
    }, 1500)
    return function () { alive = false; clearInterval(timer) }
  }, [open, run && run.id, run && run.status])

  if (!open) return null

  async function submitCreate() {
    if (!project || busy) return
    setBusy('create')
    setError('')
    try {
      const r = await apiPost('/director/runs', {
        projectId: project.id, goal: String(props.initialGoal || goal || '').trim() || project.brief || project.name || '',
        maxRetries: Number(maxRetries) || 0,
      })
      if (r && r.run) {
        setRun(r.run)
        setRuns(r.items || [r.run])
        setCreating(false)
        toast('已创建导演计划', 'success')
      }
    } catch (e) {
      setError('创建导演计划失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function loadPreview() {
    if (!run || busy) return
    setBusy('preview')
    setError('')
    setPreview(null)
    setBudgetAccepted(false)
    try {
      const r = await apiPost('/director/runs/' + encodeURIComponent(run.id) + '/preview', {
        sessionId: props.sessionId || '',
        shotIds: selectedIds,
      })
      setPreview(r.preview || null)
      if (r.run) setRun(r.run)
      if (r.preview && r.preview.budget && r.preview.budget.blocked) {
        setError(r.preview.budget.message || '已超过预算上限，无法提交生成')
      }
    } catch (e) {
      setError('生成预览失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function confirmPreview() {
    if (!run || !preview || busy) return
    setBusy('generate')
    setError('')
    try {
      const budget = preview.budget || {}
      const r = await apiPost('/director/runs/' + encodeURIComponent(run.id) + '/generate', {
        confirmToken: preview.confirmToken,
        budgetOverride: budget.requiresConfirmation ? !!budgetAccepted : false,
        sessionId: props.sessionId || '',
      })
      if (r && r.run) {
        setRun(r.run)
        setRuns(function (prev) { return prev.map(function (x) { return x.id === r.run.id ? r.run : x }) })
      }
      setPreview(null)
      toast('已提交批量生成，完成后会自动评图', 'success')
    } catch (e) {
      setError('提交生成失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function retryReview() {
    if (!run || busy) return
    setBusy('review')
    setError('')
    try {
      const r = await apiPost('/director/runs/' + encodeURIComponent(run.id) + '/review', {})
      if (r && r.run) {
        setRun(r.run)
        setRuns(function (prev) { return prev.map(function (x) { return x.id === r.run.id ? r.run : x }) })
      }
      toast('已重新排入 AI 评图', 'info')
    } catch (e) {
      setError('重新评图失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  function startEditShot(shot) {
    if (!shot || busy || savingShot) return
    setEditingShotId(shot.id)
    setPromptDraft(String(shot.prompt || shot.description || shot.title || ''))
    setError('')
  }

  function cancelEditShot() {
    if (savingShot) return
    setEditingShotId('')
    setPromptDraft('')
  }

  async function saveShotPrompt() {
    if (!project || !editingShotId || busy || savingShot) return
    const text = String(promptDraft || '').trim()
    if (!text) {
      setError('镜头提示词不能为空')
      return
    }
    setSavingShot(editingShotId)
    setError('')
    try {
      await apiPut('/projects/' + encodeURIComponent(project.id) + '/shots/' + encodeURIComponent(editingShotId), { prompt: text })
      if (typeof props.onRefreshProjects === 'function') await props.onRefreshProjects()
      setEditingShotId('')
      setPromptDraft('')
      toast('已更新镜头提示词', 'success')
    } catch (e) {
      setError('更新镜头提示词失败：' + String((e && e.message) || e))
    } finally { setSavingShot('') }
  }

  async function cancelRun() {
    if (!run || busy) return
    setBusy('cancel')
    setError('')
    try {
      const r = await apiPost('/director/runs/' + encodeURIComponent(run.id) + '/cancel', {})
      if (r && r.run) setRun(r.run)
      toast('已取消导演计划', 'info')
    } catch (e) {
      setError('取消失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  const previewBudget = preview && preview.budget ? preview.budget : null
  const statusLabel = run ? (STATUS_LABELS[run.status] || run.status) : ''
  const canGenerate = run && ['ready', 'retry_ready', 'failed', 'needs_attention'].includes(run.status)
  const targets = canGenerate ? (run.status === 'retry_ready' ? run.retryShotIds : run.shotIds) : []
  const selectedIds = targets.filter((id) => !excluded.includes(id))
  const shots = new Map((project?.shots || []).map((shot) => [shot.id, shot]))
  const progress = new Map((run?.progress || []).map((item) => [item.shotId, item]))
  const active = run && (run.status === 'generating' || run.status === 'reviewing')
  const canRetryReview = run && !active && run.status !== 'cancelled'
    && (run.status === 'review_failed' || (run.reviewSummary && run.reviewSummary.reviewed === 0))

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) props.onClose && props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-director-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-director-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-director-title', className: 'iwb-modal-title' }, '导演模式' + (project ? ' · ' + project.name : '')),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '持久化目标与待办；预览并确认后批量生成 → 自动评图 → 低分/失败镜头重跑建议'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭导演模式', disabled: !!busy, onClick: props.onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-director-body' }, [
      error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
      runs.length > 1 ? h('div', { key: 'runs', className: 'iwb-director-runs' }, runs.slice(0, 8).map(function (item) {
        return h('button', {
          key: item.id, type: 'button', className: cx('iwb-chip', run && run.id === item.id && 'active'),
          onClick: function () { if (!busy) { setRun(item); setPreview(null) } },
        }, (item.projectName || '计划') + ' · ' + (STATUS_LABELS[item.status] || item.status) + ' · ' + String(item.updatedAt || '').slice(5, 16).replace('T', ' '))
      })) : null,
      !run || creating ? h('div', { key: 'create', className: 'iwb-director-create' }, [
        h('label', { key: 'goal', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '导演目标'),
          h('textarea', {
            key: 'in', className: 'iwb-textarea', rows: 3, value: goal, maxLength: 1200,
            placeholder: '例如：一套 8 张雨夜侦探分镜，统一电影感风格',
            onChange: function (e) { setGoal(e.target.value) },
          }),
        ]),
        h('label', { key: 'retries', className: 'iwb-settings-check' }, [
          h('span', { key: 'l' }, '低分 / 失败镜头最多建议重跑轮数'),
          h('select', { key: 's', className: 'iwb-input', style: { width: 100 }, value: maxRetries, onChange: function (e) { setMaxRetries(Number(e.target.value)) } },
            [0, 1, 2, 3].map(function (n) { return h('option', { key: n, value: n }, String(n) + ' 次') })),
        ]),
        h('div', { key: 'acts', className: 'iwb-director-actions' }, [
          h('button', { key: 'create', type: 'button', className: 'iwb-btn primary', disabled: !!busy, onClick: submitCreate }, busy === 'create' ? '创建中…' : '创建导演计划'),
          runs.length && creating ? h('button', { key: 'back', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: function () { setCreating(false) } }, '返回当前计划') : null,
        ]),
      ]) : h('div', { key: 'run', className: 'iwb-director-run' }, [
        h('div', { key: 'status', className: 'iwb-director-status-row' }, [
          h('span', { key: 'label', className: cx('iwb-pill', active && 'ok') }, statusLabel),
          run.nativeGoal ? h('span', {
            key: 'ng', className: 'iwb-pill',
            title: run.nativeGoal.attachedOnly ? '沿用会话已有 Goal，未覆盖：' + (run.nativeGoal.objective || '') : 'DSH 原生 Goal 已同步',
          }, (run.nativeGoal.attachedOnly ? '沿用 Goal ' : '原生 Goal ') + (run.nativeGoal.phase || '')) : null,
          run.nativePlanActive ? h('span', { key: 'np', className: 'iwb-pill' }, 'Plan mode') : null,
          h('span', { key: 'goal', className: 'iwb-director-goal', title: run.goal || '' }, run.goal || '（未填写目标）'),
          h('button', { key: 'new', type: 'button', className: 'iwb-btn tiny', disabled: !!busy || active, onClick: function () { setCreating(true); setPreview(null) } }, '新建计划'),
        ]),
        h('div', { key: 'todos', className: 'iwb-director-todos' }, (run.todos || []).map(function (todo) {
          return h('div', { key: todo.id, className: cx('iwb-director-todo', todo.status) }, [
            h('span', { key: 'icon', className: 'iwb-director-todo-icon' }, todo.status === 'done' ? '✓' : todo.status === 'failed' ? '✗' : todo.status === 'in_progress' ? '…' : todo.status === 'skipped' ? '–' : '○'),
            h('div', { key: 'main', className: 'iwb-director-todo-main' }, [
              h('span', { key: 't', className: 'iwb-director-todo-title' }, todo.title),
              todo.detail ? h('span', { key: 'd', className: 'iwb-director-todo-detail' }, todo.detail) : null,
            ]),
          ])
        })),
        run.reviewSummary ? h('div', { key: 'summary', className: 'iwb-director-summary' }, [
          h('span', { key: 's1' }, '镜头 ' + run.reviewSummary.done + '/' + run.reviewSummary.total + ' 有结果'),
          h('span', { key: 's2' }, '已评图 ' + run.reviewSummary.reviewed),
          run.reviewSummary.averageOverall !== null ? h('span', { key: 's3' }, '平均 ' + run.reviewSummary.averageOverall + ' 分') : null,
          run.reviewSummary.lowCount ? h('span', { key: 's4', className: 'warn' }, '低分 ' + run.reviewSummary.lowCount) : null,
          run.retryCount ? h('span', { key: 's5' }, '已重跑 ' + run.retryCount + '/' + run.maxRetries) : null,
        ]) : null,
        run.warnings && run.warnings.length ? h('div', { key: 'warnings', className: 'iwb-director-warnings' }, run.warnings.slice(-4).map(function (w, i) { return h('div', { key: i }, w) })) : null,
        canGenerate && !preview ? h('fieldset', { key: 'selection', className: 'iwb-director-preview', disabled: !!busy || !!savingShot }, [
          h('legend', { key: 'count' }, '本轮镜头 · 已选 ' + selectedIds.length + ' / ' + targets.length + '（勾选=本轮处理，取消=保留现状）'),
          ...targets.map(function (id) {
            const shot = shots.get(id) || null
            const item = progress.get(id)
            const title = shot?.title || item?.title || id
            const detail = item?.status === 'missing' ? ' · 缺图' : Number.isFinite(item?.score) ? ' · ' + item.score + ' 分' : ''
            const editing = editingShotId === id
            const originalPrompt = String(shot?.prompt || shot?.description || '')
            return h('div', { key: id, className: cx('iwb-director-shot-row', editing && 'is-editing') }, [
              h('div', { key: 'main', className: 'iwb-director-shot-main' }, [
                h('label', { key: 'label', className: 'iwb-director-shot-label' }, [
                  h('input', {
                    key: 'check', type: 'checkbox', checked: !excluded.includes(id),
                    onChange: function (event) {
                      const checked = event.target.checked
                      setExcluded((ids) => checked ? ids.filter((x) => x !== id) : [...ids, id])
                    },
                  }),
                  title + detail,
                ]),
                shot ? h('button', {
                  key: 'edit', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!busy || !!savingShot,
                  onClick: function () { if (editing) cancelEditShot(); else startEditShot(shot) },
                }, editing ? '取消改词' : '改词') : null,
              ]),
              originalPrompt ? h('div', { key: 'prompt', className: 'iwb-director-shot-prompt' }, originalPrompt) : null,
              editing ? h('div', { key: 'editor', className: 'iwb-director-shot-edit' }, [
                h('textarea', {
                  key: 'in', className: 'iwb-textarea', rows: 3, value: promptDraft, maxLength: 2000,
                  'aria-label': '编辑「' + title + '」提示词',
                  onChange: function (event) { setPromptDraft(event.target.value) },
                }),
                h('div', { key: 'acts', className: 'iwb-row' }, [
                  h('button', {
                    key: 'save', type: 'button', className: 'iwb-btn tiny primary',
                    disabled: !!busy || !!savingShot || !String(promptDraft || '').trim(),
                    onClick: saveShotPrompt,
                  }, savingShot === id ? '保存中…' : '保存改词'),
                  h('button', {
                    key: 'cancel', type: 'button', className: 'iwb-btn tiny',
                    disabled: !!busy || !!savingShot, onClick: cancelEditShot,
                  }, '取消'),
                ]),
              ]) : null,
            ])
          }),
        ]) : null,
        preview ? h('div', { key: 'preview', className: 'iwb-director-preview' }, [
          h('div', { key: 'head', className: 'iwb-director-preview-head' }, [
            h('strong', { key: 't' }, (preview.target === 'retry' ? '确认重跑 ' : '确认批量生成 ') + preview.count + ' / ' + preview.total + ' 个镜头'),
          ]),
          h('div', { key: 'list', className: 'iwb-batch-list' }, (preview.items || []).map(function (item, index) {
            return h('div', { key: item.shotId || index, className: cx('iwb-batch-item', !item.ok && 'is-bad') }, [
              h('div', { key: 'head', className: 'iwb-batch-item-head' }, [
                h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(index + 1).padStart(2, '0')),
                h('span', { key: 't', className: 'iwb-batch-item-title' }, item.title || '未命名镜头'),
                h('span', { key: 's', className: cx('iwb-shot-status', item.ok ? 'tone-info' : 'tone-bad') }, item.ok ? '可生成' : '跳过'),
              ]),
              item.ok ? h('pre', { key: 'p', className: 'iwb-batch-item-prompt' }, item.apiPrompt || item.prompt || '') : h('div', { key: 'e', className: 'iwb-validation' }, item.error || '无法生成'),
            ])
          })),
          previewBudget ? h('div', { key: 'budget', className: 'iwb-director-budget' }, [
            previewBudget.message ? h('span', { key: 'm' }, previewBudget.message) : null,
            previewBudget.blocked ? h('div', { key: 'b', className: 'iwb-validation' }, previewBudget.message || '已超过预算上限') : null,
            previewBudget.requiresConfirmation && !previewBudget.blocked ? h('label', { key: 'ok', className: 'iwb-settings-check' }, [
              h('input', { key: 'i', type: 'checkbox', checked: budgetAccepted, onChange: function (e) { setBudgetAccepted(e.target.checked) } }),
              h('span', { key: 't' }, '我确认本次预计超出预算并继续'),
            ]) : null,
          ]) : null,
          h('div', { key: 'acts', className: 'iwb-director-actions' }, [
            h('button', {
              key: 'confirm', type: 'button', className: 'iwb-btn primary',
              disabled: !!busy || !preview.count || (previewBudget && previewBudget.blocked) || (previewBudget && previewBudget.requiresConfirmation && !budgetAccepted),
              onClick: confirmPreview,
            }, busy === 'generate' ? '提交中…' : ('确认生成 ' + (preview.count || 0) + ' 个镜头')),
            h('button', { key: 'cancel-preview', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: function () { setPreview(null) } }, '返回修改'),
          ]),
        ]) : h('div', { key: 'actions', className: 'iwb-director-actions' }, [
          canGenerate ? h('button', {
            key: 'gen', type: 'button', className: 'iwb-btn primary', disabled: !!busy || !!savingShot || !selectedIds.length || !!editingShotId,
            onClick: loadPreview,
          }, busy === 'preview' ? '正在生成预览…' : ('预览所选 ' + selectedIds.length + ' 个镜头' + (editingShotId ? '（请先保存或取消改词）' : ''))) : null,
          canRetryReview ? h('button', {
            key: 'review', type: 'button', className: cx('iwb-btn', run.status === 'review_failed' && 'primary'), disabled: !!busy,
            onClick: retryReview,
          }, busy === 'review' ? '重新评图中…' : '重新评图') : null,
          active ? h('span', { key: 'spin', className: 'iwb-director-running' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 执行中，可关闭弹窗后台继续，完成后自动更新']) : null,
          active ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn danger', disabled: !!busy, onClick: cancelRun }, busy === 'cancel' ? '取消中…' : '取消计划') : null,
          run.status === 'completed' ? h('span', { key: 'done', className: 'iwb-director-running' }, '已完成：可在项目「分镜制作」与「定稿管理」查看结果') : null,
          run.status === 'review_failed' ? h('span', { key: 'rfail', className: 'iwb-director-running' }, 'AI 评图失败：重新评图后再判断重跑或完成') : null,
        ]),
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'close', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: props.onClose }, '关闭'),
    ]),
  ]))
}

export { DirectorModal }
