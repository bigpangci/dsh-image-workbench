// 项目 AI 助手弹窗：统一分镜策划 / 续写、多轮反馈与风格推荐。
import { apiPost, cx } from '../shared/api.js'
import { aiThreadStorageKey, readAiThread, writeAiThread } from '../shared/ai-assist.js'
import { FALLBACK_MODES, STYLE_PRESETS } from '../shared/constants.js'
import { PromptWarnings } from '../shared/prompt-display.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

const ASSIST_SHOT_COUNTS = [4, 6, 8]
const STYLE_AI_MEDIA = ['真实照片', '电影剧照', '动漫插画', '3D 手办', '水彩手绘', '不限']
const STYLE_AI_PURPOSES = ['故事分镜', '角色展示', '海报 / 封面', '商品图', '其他']
const STYLE_AI_MOODS = ['温暖治愈', '冷峻悬疑', '复古怀旧', '热血未来', '清新日常']
// 应用建议时会写入项目的字段；用于在应用前展示「将修改哪些字段」。
const ASSIST_PROJECT_FIELDS = [
  ['name', '项目名称'],
  ['brief', '项目目标 / 简介'],
  ['styleKeywords', '风格关键词'],
  ['palette', '配色'],
  ['lighting', '光线'],
  ['camera', '镜头'],
  ['composition', '构图'],
  ['avoid', '避免项'],
  ['outfit', '统一服装'],
  ['notes', '备注 / 验收偏好'],
]

function ProjectAssistModal(props) {
  const open = !!props.open
  const initial = props.initial || {}
  const context = props.context || {}
  const existingShots = Array.isArray(props.existingShots) ? props.existingShots : []
  const hasExisting = existingShots.length > 0
  const dialogRef = useRef(null)
  const [tab, setTab] = useState('shots')
  const [form, setForm] = useState({ name: '', brief: '', styleKeywords: '', extra: '', shotCount: 6 })
  const [assistMode, setAssistMode] = useState('project')
  const [result, setResult] = useState(null)
  const [messages, setMessages] = useState([])
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [styleForm, setStyleForm] = useState({ medium: '电影剧照', purpose: '故事分镜', mood: '冷峻悬疑', extra: '' })
  const [styleOptions, setStyleOptions] = useState([])
  const [styleBusy, setStyleBusy] = useState(false)
  const [styleError, setStyleError] = useState('')
  const [auditResult, setAuditResult] = useState(null)
  const [auditMessages, setAuditMessages] = useState([])
  const [auditInstruction, setAuditInstruction] = useState('')
  const [auditFeedback, setAuditFeedback] = useState('')
  const [auditBusy, setAuditBusy] = useState(false)
  const [auditApplying, setAuditApplying] = useState(false)
  const [auditError, setAuditError] = useState('')
  // 逐条改写建议的勾选状态：未显式取消的条目默认选中。
  const [auditSelection, setAuditSelection] = useState({})
  const [auditApplySummary, setAuditApplySummary] = useState(null)
  const [applyConfirm, setApplyConfirm] = useState(null)
  const hydratedRef = useRef(false)
  const skipSaveRef = useRef(false)
  const storageKey = aiThreadStorageKey('project-assist', props.projectId || 'draft')

  useDialogA11y(open, function () { if (!busy && !styleBusy && !auditBusy && !auditApplying && props.onClose) props.onClose() }, dialogRef)
  useEffect(function () {
    if (!open) { hydratedRef.current = false; return }
    const saved = readAiThread(storageKey)
    const validSaved = saved && saved.projectId === (props.projectId || '') ? saved : null
    setForm({
      name: initial.name || '',
      brief: initial.brief || '',
      styleKeywords: initial.styleKeywords || '',
      extra: '',
      shotCount: 6,
    })
    setBusy('')
    setError('')
    setStyleBusy(false)
    setStyleError('')
    setAuditBusy(false)
    setAuditApplying(false)
    setAuditError('')
    const requestedTab = props.initialTab === 'style' ? 'style' : (props.initialTab === 'audit' ? 'audit' : '')
    const savedTab = validSaved && ['shots', 'style', 'audit'].includes(validSaved.tab) ? validSaved.tab : ''
    setTab(requestedTab || savedTab || 'shots')
    setAssistMode(validSaved && validSaved.assistMode === 'project' && !existingShots.length
      ? 'project'
      : (validSaved && (validSaved.assistMode === 'project' || validSaved.assistMode === 'append')
        ? validSaved.assistMode
        : (existingShots.length ? 'append' : 'project')))
    setResult(validSaved && validSaved.result ? validSaved.result : null)
    setMessages(validSaved && Array.isArray(validSaved.messages) ? validSaved.messages : [])
    setFeedback(validSaved && typeof validSaved.feedback === 'string' ? validSaved.feedback : '')
    setStyleForm(validSaved && validSaved.styleForm ? Object.assign({ medium: '电影剧照', purpose: '故事分镜', mood: '冷峻悬疑', extra: '' }, validSaved.styleForm) : { medium: '电影剧照', purpose: '故事分镜', mood: '冷峻悬疑', extra: '' })
    setStyleOptions(validSaved && Array.isArray(validSaved.styleOptions) ? validSaved.styleOptions : [])
    setAuditResult(validSaved && validSaved.auditResult ? validSaved.auditResult : null)
    setAuditMessages(validSaved && Array.isArray(validSaved.auditMessages) ? validSaved.auditMessages : [])
    setAuditInstruction(validSaved && typeof validSaved.auditInstruction === 'string' ? validSaved.auditInstruction : '')
    setAuditFeedback(validSaved && typeof validSaved.auditFeedback === 'string' ? validSaved.auditFeedback : '')
    setAuditSelection({})
    setAuditApplySummary(null)
    setApplyConfirm(null)
    hydratedRef.current = true
    skipSaveRef.current = true
  }, [open, storageKey])

  useEffect(function () {
    if (!open || !hydratedRef.current) return
    if (skipSaveRef.current) { skipSaveRef.current = false; return }
    writeAiThread(storageKey, {
      projectId: props.projectId || '',
      tab: tab,
      assistMode: assistMode,
      result: result,
      messages: messages,
      feedback: feedback,
      styleForm: styleForm,
      styleOptions: styleOptions,
      auditResult: auditResult,
      auditMessages: auditMessages,
      auditInstruction: auditInstruction,
      auditFeedback: auditFeedback,
      savedAt: new Date().toISOString(),
    })
  }, [open, storageKey, tab, assistMode, result, messages, feedback, styleForm, styleOptions, auditResult, auditMessages, auditInstruction, auditFeedback])

  if (!open) return null
  const available = props.assistAvailable !== false
  const update = function (key, value) {
    setForm(function (prev) { return Object.assign({}, prev, { [key]: value }) })
  }
  const updateStyle = function (key, value) {
    setStyleForm(function (prev) { return Object.assign({}, prev, { [key]: value }) })
  }
  function switchTab(next) {
    if (busy || styleBusy || auditBusy || auditApplying || next === tab) return
    const target = next === 'style' ? 'style' : (next === 'audit' ? 'audit' : 'shots')
    setTab(target)
    if (target === 'style') setStyleError('')
    else if (target === 'audit') setAuditError('')
    else setError('')
  }
  function changeAssistMode(nextMode) {
    if (busy || styleBusy || auditBusy || auditApplying || nextMode === assistMode) return
    if ((result || messages.length) && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm('切换分镜策划方式会清空当前建议与对话记录，是否继续？')) return
    }
    setAssistMode(nextMode)
    setResult(null)
    setMessages([])
    setFeedback('')
    setError('')
    setApplyConfirm(null)
  }
  function compactExistingShots() {
    return existingShots.map(function (shot) {
      return {
        id: (shot && shot.id) || '',
        title: (shot && shot.title) || '',
        prompt: (shot && (shot.prompt || shot.description)) || '',
        mode: (shot && shot.mode) || '',
        aspect: (shot && shot.aspect) || '',
        resolution: (shot && shot.resolution) || '',
        style: (shot && shot.style) || '',
        outfit: (shot && shot.outfit) || '',
      }
    })
  }
  async function generate(followUpMessages, feedbackText) {
    if (busy || styleBusy || auditBusy || auditApplying) return
    const followUp = Array.isArray(followUpMessages) && followUpMessages.length > 0
    const extraText = typeof feedbackText === 'string' ? feedbackText.trim() : ''
    if (followUp && !extraText) return
    const appendOnly = assistMode === 'append' && hasExisting
    const payload = {
      name: String(form.name || '').trim(),
      brief: String(form.brief || '').trim(),
      styleKeywords: String(form.styleKeywords || '').trim(),
      extra: String(form.extra || '').trim(),
      shotCount: Number(form.shotCount) || 6,
    }
    if (!followUp && !appendOnly && !payload.name && !payload.brief && !payload.styleKeywords && !payload.extra) {
      setError('请至少填写项目名称、项目目标或风格关键词')
      return
    }
    setBusy('generate')
    setError('')
    try {
      const base = Object.assign({}, context, {
        projectId: props.projectId || '',
        existingShots: compactExistingShots(),
        appendOnly: appendOnly,
      })
      const body = appendOnly && !followUp
        ? Object.assign({}, base, { shotCount: payload.shotCount, extra: payload.extra })
        : Object.assign({}, base, payload)
      const baseMessages = followUp ? followUpMessages.slice() : []
      if (followUp) {
        if (result) {
          let lastAssistant = -1
          for (let i = baseMessages.length - 1; i >= 0; i--) {
            if (baseMessages[i] && baseMessages[i].role === 'assistant') { lastAssistant = i; break }
          }
          const snapshot = JSON.stringify(result)
          if (lastAssistant >= 0) baseMessages[lastAssistant] = { role: 'assistant', content: snapshot }
          else baseMessages.push({ role: 'assistant', content: snapshot })
        }
        body.messages = baseMessages.concat([{ role: 'user', content: extraText }])
      }
      const r = await apiPost('/projects/assist', body)
      if (!r || !r.suggestion) throw new Error('接口没有返回项目建议')
      setResult(r.suggestion)
      setApplyConfirm(null)
      setMessages(followUp
        ? baseMessages.concat([{ role: 'user', content: extraText }, { role: 'assistant', content: JSON.stringify(r.suggestion) }])
        : [{ role: 'assistant', content: JSON.stringify(r.suggestion) }])
      setFeedback('')
    } catch (e) {
      setError(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }
  function updateResultShot(index, key, value) {
    setResult(function (prev) {
      if (!prev || !Array.isArray(prev.shots)) return prev
      return Object.assign({}, prev, {
        shots: prev.shots.map(function (shot, i) {
          return i === index ? Object.assign({}, shot, { [key]: value }) : shot
        }),
      })
    })
  }
  async function applySuggestion() {
    if (!result || busy || styleBusy || auditBusy || auditApplying) return
    setApplyConfirm(null)
    setBusy('apply')
    setError('')
    try {
      const base = {
        name: String(form.name || '').trim(),
        brief: String(form.brief || '').trim(),
        styleKeywords: String(form.styleKeywords || '').trim(),
      }
      await props.onApply(base, result)
      if (props.onClose) props.onClose()
    } catch (e) {
      setError(String((e && e.message) || e))
    } finally {
      setBusy('')
    }
  }
  // 应用建议前的写入预览：列出将被修改的项目字段与将追加的镜头数量。
  function currentProjectValue(key) {
    if (key === 'name' || key === 'brief' || key === 'styleKeywords') return String(form[key] || '').trim()
    return String((context && context[key]) || '').trim()
  }
  function buildApplyPlan() {
    const proj = result && result.project && typeof result.project === 'object' ? result.project : {}
    const append = !!(assistMode === 'append' && hasExisting)
    const fields = []
    if (!append) {
      ASSIST_PROJECT_FIELDS.forEach(function (row) {
        const next = String(proj[row[0]] || '').trim()
        if (!next) return
        const prev = currentProjectValue(row[0])
        if (prev === next) return
        fields.push({ key: row[0], label: row[1], from: prev, to: next, overwrite: !!prev })
      })
    }
    const shotCount = result && Array.isArray(result.shots) ? result.shots.length : 0
    return {
      appendOnly: append,
      fields: fields,
      shotCount: shotCount,
      dangerous: fields.some(function (f) { return f.overwrite }),
    }
  }
  function requestApply() {
    if (!result || busy || styleBusy || auditBusy || auditApplying) return
    const plan = buildApplyPlan()
    if (plan.dangerous) { setApplyConfirm(plan); return }
    applySuggestion()
  }
  async function runStyleSuggest() {
    if (styleBusy || busy || auditBusy || auditApplying) return
    if (!available) { setStyleError('当前未检测到可用的 DSH 对话模型，请先在 DSH 中选择模型后再试'); return }
    setStyleBusy(true)
    setStyleError('')
    setStyleOptions([])
    try {
      const r = await apiPost('/projects/style-suggest', {
        name: String(form.name || '').trim(),
        brief: String(form.brief || '').trim(),
        purpose: styleForm.purpose || '',
        medium: styleForm.medium || '',
        mood: styleForm.mood || '',
        extra: styleForm.extra || '',
        projectId: props.projectId || '',
      })
      const options = r && Array.isArray(r.options) ? r.options : []
      if (!options.length) throw new Error('接口没有返回风格建议')
      setStyleOptions(options)
    } catch (e) {
      setStyleError('AI 推荐失败：' + String((e && e.message) || e))
    } finally {
      setStyleBusy(false)
    }
  }
  function applyStyleOption(option) {
    if (!option || styleBusy || busy || auditBusy || auditApplying) return
    if (typeof props.onApplyStyle === 'function') props.onApplyStyle(option)
    if (props.onClose) props.onClose()
  }
  async function runAudit(followUpMessages, feedbackText) {
    if (auditBusy || busy || styleBusy || auditApplying) return
    const followUp = Array.isArray(followUpMessages) && followUpMessages.length > 0
    const text = typeof feedbackText === 'string' ? feedbackText.trim() : ''
    if (followUp && !text) return
    if (!existingShots.length) { setAuditError('项目还没有镜头，请先添加镜头后再体检'); return }
    setAuditBusy(true)
    setAuditError('')
    try {
      const base = Object.assign({}, context, {
        projectId: props.projectId || '',
        existingShots: compactExistingShots(),
        instruction: followUp ? '' : String(auditInstruction || '').trim(),
      })
      const baseMessages = followUp ? followUpMessages.slice() : []
      if (followUp) {
        if (auditResult) {
          let lastAssistant = -1
          for (let i = baseMessages.length - 1; i >= 0; i--) {
            if (baseMessages[i] && baseMessages[i].role === 'assistant') { lastAssistant = i; break }
          }
          const snapshot = JSON.stringify(auditResult)
          if (lastAssistant >= 0) baseMessages[lastAssistant] = { role: 'assistant', content: snapshot }
          else baseMessages.push({ role: 'assistant', content: snapshot })
        }
        base.messages = baseMessages.concat([{ role: 'user', content: text }])
      }
      const r = await apiPost('/projects/audit', base)
      if (!r || !r.audit) throw new Error('接口没有返回分镜体检结果')
      setAuditResult(r.audit)
      setAuditSelection({})
      setAuditApplySummary(null)
      setAuditMessages(followUp
        ? baseMessages.concat([{ role: 'user', content: text }, { role: 'assistant', content: JSON.stringify(r.audit) }])
        : [{ role: 'assistant', content: JSON.stringify(r.audit) }])
      setAuditFeedback('')
    } catch (e) {
      setAuditError(String((e && e.message) || e))
    } finally {
      setAuditBusy(false)
    }
  }
  function auditItemSelected(item) {
    return !!item && auditSelection[item.shotId] !== false
  }
  function toggleAuditItem(item, checked) {
    if (!item || !item.shotId) return
    setAuditSelection(function (prev) { return Object.assign({}, prev, { [item.shotId]: !!checked }) })
  }
  function setAllAuditSelected(checked) {
    const next = {}
    auditRewrites.forEach(function (item) { next[item.shotId] = !!checked })
    setAuditSelection(next)
  }
  async function applyAuditResult() {
    if (!auditResult || auditApplying || auditBusy || busy || styleBusy) return
    const selected = auditRewrites.filter(auditItemSelected)
    if (!selected.length || typeof props.onApplyAudit !== 'function') return
    setAuditApplying(true)
    setAuditError('')
    setAuditApplySummary(null)
    try {
      const ids = selected.map(function (s) { return s.shotId })
      const outcome = await props.onApplyAudit(auditResult, ids)
      const failed = outcome && Array.isArray(outcome.failed) ? outcome.failed : []
      const applied = outcome && Array.isArray(outcome.applied) ? outcome.applied : ids
      const nextSelection = {}
      applied.forEach(function (id) { nextSelection[id] = false })
      setAuditSelection(nextSelection)
      if (failed.length) {
        // 部分失败时保持弹窗打开，列出成功 / 失败数量与失败原因，方便只重试失败项。
        setAuditApplySummary({ applied: applied.length, failed: failed })
        return
      }
      if (props.onClose) props.onClose()
    } catch (e) {
      setAuditError(String((e && e.message) || e))
    } finally {
      setAuditApplying(false)
    }
  }
  async function sendToDirector() {
    if (typeof props.onSendDirector !== 'function' || busy || styleBusy || auditBusy || auditApplying) return
    if (tab === 'shots' && result && Array.isArray(result.shots) && result.shots.length) {
      const plan = buildApplyPlan()
      const parts = []
      if (plan.fields.length) parts.push('修改 ' + plan.fields.length + ' 个项目字段（' + plan.fields.map(function (f) { return f.label }).join('、') + '）')
      parts.push('追加 ' + result.shots.length + ' 个镜头')
      const message = '将先应用当前 AI 建议：' + parts.join('，') + '，然后创建导演计划。是否继续？'
      if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(message)) return
    }
    setBusy('director')
    setError('')
    setAuditError('')
    try {
      await props.onSendDirector({ tab: tab, result: result, audit: auditResult, form: form })
      if (props.onClose) props.onClose()
    } catch (e) {
      const msg = String((e && e.message) || e)
      if (tab === 'audit') setAuditError(msg)
      else setError(msg)
    } finally {
      setBusy('')
    }
  }
  const modeLabel = function (id) {
    const mode = FALLBACK_MODES[id]
    return mode ? mode.label : (id || '自由创作')
  }
  const styleLabel = function (value) {
    const preset = STYLE_PRESETS.find(function (s) { return s.value === value })
    return preset && preset.value ? preset.label : ''
  }
  const projectFields = result && result.project ? [
    ['风格关键词', result.project.styleKeywords],
    ['配色', result.project.palette],
    ['光线', result.project.lighting],
    ['镜头', result.project.camera],
    ['构图', result.project.composition],
    ['避免项', result.project.avoid],
    ['统一服装', result.project.outfit],
    ['备注 / 验收偏好', result.project.notes],
  ].filter(function (row) { return !!row[1] }) : []
  const shots = result && Array.isArray(result.shots) ? result.shots : []
  const castNames = Array.isArray(props.castNames) ? props.castNames.filter(Boolean) : []
  const appendOnly = assistMode === 'append' && hasExisting
  const userFeedbackLog = messages.filter(function (m) { return m && m.role === 'user' && m.content }).slice(-3)
  const existingTitles = existingShots.slice(-3).map(function (shot) { return (shot && shot.title) || '未命名镜头' })
  const auditIssues = auditResult && Array.isArray(auditResult.issues) ? auditResult.issues : []
  const auditSuggestions = auditResult && Array.isArray(auditResult.shotSuggestions) ? auditResult.shotSuggestions : []
  const auditRewrites = auditSuggestions.filter(function (s) { return s && s.action === 'rewrite' && s.shotId && s.prompt })
  const auditSelected = auditRewrites.filter(auditItemSelected)
  const applyPlan = result ? buildApplyPlan() : null
  const existingShotOf = function (shotId) {
    if (!shotId) return null
    for (let i = 0; i < existingShots.length; i++) {
      if (existingShots[i] && existingShots[i].id === shotId) return existingShots[i]
    }
    return null
  }
  const oldPromptOf = function (item) {
    const shot = existingShotOf(item && item.shotId)
    return shot ? String(shot.prompt || shot.description || '') : ''
  }
  const oldOutfitOf = function (item) {
    const shot = existingShotOf(item && item.shotId)
    return shot ? String(shot.outfit || '') : ''
  }
  const auditUserLog = auditMessages.filter(function (m) { return m && m.role === 'user' && m.content }).slice(-3)
  const headerSub = tab === 'audit'
    ? '检查重复动作 / 场景 / 构图、角色连续性、节奏与风格冲突，并给出逐镜头改写建议'
    : (tab === 'style'
      ? '回答几个简单问题，推荐 2–3 套风格方案；应用后仍可手动微调'
      : (appendOnly
        ? '读取现有镜头顺序与 Style Bible，从最后一个镜头之后继续续写；只追加镜头，不修改项目设定'
        : '补全风格圣经并生成分镜镜头，应用前可预览修改；可多轮反馈调整'))

  const tabsNode = h('div', { key: 'tabs', className: 'iwb-ai-tabs iwb-assist-tabs', role: 'tablist', 'aria-label': '项目 AI 助手模式' }, [
    h('button', {
      key: 'shots', type: 'button', role: 'tab', 'aria-selected': tab === 'shots',
      className: cx('iwb-ai-tab', tab === 'shots' && 'active'),
      disabled: !!busy || styleBusy || auditBusy || auditApplying,
      onClick: function () { switchTab('shots') },
    }, [h(Icon, { key: 'i', name: 'sparkles', size: 12 }), '分镜策划 / 续写']),
    h('button', {
      key: 'style', type: 'button', role: 'tab', 'aria-selected': tab === 'style',
      className: cx('iwb-ai-tab', tab === 'style' && 'active'),
      disabled: !!busy || styleBusy || auditBusy || auditApplying,
      onClick: function () { switchTab('style') },
    }, [h(Icon, { key: 'i', name: 'palette', size: 12 }), '风格推荐']),
    h('button', {
      key: 'audit', type: 'button', role: 'tab', 'aria-selected': tab === 'audit',
      className: cx('iwb-ai-tab', tab === 'audit' && 'active'),
      disabled: !!busy || styleBusy || auditBusy || auditApplying,
      onClick: function () { switchTab('audit') },
    }, [h(Icon, { key: 'i', name: 'layers', size: 12 }), '分镜体检']),
  ])

  const shotsBody = [
    !available ? h('div', { key: 'unavail', className: 'iwb-validation' }, '当前未检测到可用的 DSH 对话模型，请先在 DSH 中选择模型后再试') : null,
    error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
    castNames.length ? h('div', { key: 'cast', className: 'iwb-assist-cast-hint' }, [
      h(Icon, { key: 'i', name: 'user', size: 13 }),
      '将结合关联角色分析：' + castNames.join('、') + '（带入固定外观与人设，为每个镜头设计不同动作与服装）',
    ]) : null,
    hasExisting ? h('div', { key: 'mode', className: 'iwb-assist-mode' }, [
      h('button', { key: 'append', type: 'button', className: cx('iwb-chip', assistMode === 'append' && 'active'), disabled: !!busy, onClick: function () { changeAssistMode('append') } }, '续写追加镜头'),
      h('button', { key: 'project', type: 'button', className: cx('iwb-chip', assistMode === 'project' && 'active'), disabled: !!busy, onClick: function () { changeAssistMode('project') } }, '重新补全设定与分镜'),
    ]) : null,
    appendOnly ? h('div', { key: 'continuity', className: 'iwb-assist-continuity' }, [
      h(Icon, { key: 'i', name: 'layers', size: 12 }),
      '现有 ' + existingShots.length + ' 个镜头' + (existingTitles.length ? '：' + existingTitles.join(' → ') : '') + '；新镜头会接在最后之后续写，只追加，不修改项目设定',
    ]) : null,
    h('div', { key: 'form', className: 'iwb-project-assist-form' }, [
      !appendOnly ? h('label', { key: 'name', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '项目名称'),
        h('input', {
          type: 'text', className: 'iwb-input', value: form.name, placeholder: '例如：雨夜侦探分镜',
          onChange: function (e) { update('name', e.target.value) },
        }),
      ]) : null,
      h('label', { key: 'count', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, appendOnly ? '追加镜头数量' : '生成镜头数量'),
        h('select', {
          className: 'iwb-input', value: String(form.shotCount),
          onChange: function (e) { update('shotCount', Number(e.target.value) || 6) },
        }, ASSIST_SHOT_COUNTS.map(function (n) { return h('option', { key: n, value: String(n) }, n + ' 个镜头') })),
      ]),
      !appendOnly ? h('label', { key: 'brief', className: 'iwb-project-field iwb-project-field-wide' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '项目目标 / 简介（AI 的主要依据）'),
        h('textarea', {
          className: 'iwb-textarea', rows: 3, value: form.brief,
          placeholder: '例如：一套 6 张悬疑短剧分镜，主角在雨夜城市中追查线索，最终在天台对峙',
          onChange: function (e) { update('brief', e.target.value) },
        }),
      ]) : null,
      !appendOnly ? h('label', { key: 'kw', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '风格关键词'),
        h('input', {
          type: 'text', className: 'iwb-input', value: form.styleKeywords,
          placeholder: '例如：电影感、雨夜霓虹、冷青蓝',
          onChange: function (e) { update('styleKeywords', e.target.value) },
        }),
      ]) : null,
      h('label', { key: 'extra', className: 'iwb-project-field' + (appendOnly ? '' : ' iwb-project-field-wide') }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, appendOnly ? '续写方向 / 补充要求（可选）' : '补充要求（可选）'),
        h('input', {
          type: 'text', className: 'iwb-input', value: form.extra,
          placeholder: appendOnly ? '例如：接一个发现线索的特写，或补一个反转收尾' : '例如：突出雨伞与霓虹倒影，不要出现文字',
          onChange: function (e) { update('extra', e.target.value) },
        }),
      ]),
    ]),
    h('div', { key: 'gen', className: 'iwb-row iwb-project-assist-generate' }, [
      h('button', {
        key: 'run', type: 'button', className: 'iwb-btn primary', disabled: !!busy || !available,
        onClick: function () { generate() },
      }, busy === 'generate'
        ? [h('span', { key: 's', className: 'iwb-spinner' }), appendOnly ? 'AI 正在续写…' : 'AI 正在策划…']
        : [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), result ? (appendOnly ? '重新续写建议' : '重新生成建议') : (appendOnly ? ('AI 续写 ' + form.shotCount + ' 个镜头') : 'AI 生成设定与分镜')]),
      h('span', { key: 'hint', className: 'iwb-foot-hint' }, '只生成文本建议，不会调用生图模型计费'),
    ]),
    result ? h('div', { key: 'result', className: 'iwb-project-assist-result' }, [
      h('div', { key: 'rt', className: 'iwb-section-title' }, result.appendOnly ? ('续写镜头预览（' + shots.length + '）') : '建议预览'),
      applyPlan ? h('div', { key: 'plan', className: 'iwb-assist-apply-plan' }, [
        h('div', { key: 't', className: 'iwb-field-label' }, '应用后将写入'),
        h('div', { key: 'd', className: 'iwb-foot-hint' }, applyPlan.appendOnly
          ? ('只追加 ' + applyPlan.shotCount + ' 个镜头，不修改项目设定')
          : ('修改 ' + applyPlan.fields.length + ' 个项目字段' + (applyPlan.fields.length ? '（' + applyPlan.fields.map(function (f) { return f.label }).join('、') + '）' : '') + '，并追加 ' + applyPlan.shotCount + ' 个镜头')),
      ]) : null,
      applyConfirm ? h('div', { key: 'confirm', className: 'iwb-validation' }, [
        h('div', { key: 'ct', className: 'iwb-section-title' }, '确认覆盖已有项目设定'),
        h('div', { key: 'cd', className: 'iwb-foot-hint' }, '以下字段已有内容，应用后会被 AI 建议覆盖；取消则保留现有设定。'),
        h('div', { key: 'cl', className: 'iwb-assist-fields' }, applyConfirm.fields.filter(function (f) { return f.overwrite }).map(function (f) {
          return h('div', { key: f.key, className: 'iwb-assist-field' }, [
            h('span', { key: 'l', className: 'iwb-assist-field-label' }, f.label),
            h('span', { key: 'v', className: 'iwb-assist-field-value' }, '原：' + f.from + ' → 新：' + f.to),
          ])
        })),
        h('div', { key: 'cb', className: 'iwb-row' }, [
          h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { setApplyConfirm(null) } }, '取消'),
          h('button', { key: 'ok', type: 'button', className: 'iwb-btn small primary', disabled: !!busy, onClick: applySuggestion }, busy === 'apply' ? '应用中…' : '确认覆盖并应用'),
        ]),
      ]) : null,
      projectFields.length ? h('div', { key: 'fields', className: 'iwb-assist-fields' }, projectFields.map(function (row) {
        return h('div', { key: row[0], className: 'iwb-assist-field' }, [
          h('span', { key: 'l', className: 'iwb-assist-field-label' }, row[0]),
          h('span', { key: 'v', className: 'iwb-assist-field-value' }, row[1]),
        ])
      })) : null,
      shots.length ? h('div', { key: 'shots', className: 'iwb-assist-shots' }, [
        h('div', { key: 'h', className: 'iwb-assist-shots-title' }, '分镜镜头（' + shots.length + '）'),
        h('div', { key: 'list', className: 'iwb-assist-shot-list' }, shots.map(function (shot, index) {
          const meta = [modeLabel(shot.mode), shot.aspect || '', shot.resolution || '', styleLabel(shot.style)].filter(Boolean).join(' · ')
          return h('article', { key: index, className: 'iwb-assist-shot' }, [
            h('div', { key: 'head', className: 'iwb-assist-shot-head' }, [
              h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(index + 1).padStart(2, '0')),
              h('span', { key: 't', className: 'iwb-assist-shot-title' }, shot.title || '未命名镜头'),
              h('span', { key: 'm', className: 'iwb-foot-hint' }, meta),
            ]),
            Array.isArray(shot.warnings) && shot.warnings.length
              ? h(PromptWarnings, { key: 'warnings', warnings: shot.warnings, limit: 2 })
              : null,
            h('div', { key: 'edit', className: 'iwb-assist-shot-edit' }, [
              h('label', { key: 'outfit', className: 'iwb-assist-shot-field' }, [
                h('span', { key: 'l', className: 'iwb-field-label' }, '服装 / 造型'),
                h('input', {
                  type: 'text', className: 'iwb-input', value: shot.outfit || '',
                  placeholder: '例如：白 T 恤 + 短牛仔裤',
                  onChange: function (e) { updateResultShot(index, 'outfit', e.target.value) },
                }),
              ]),
              h('textarea', {
                key: 'prompt', className: 'iwb-textarea', rows: 2, value: shot.prompt || '',
                'aria-label': '镜头画面描述',
                onChange: function (e) { updateResultShot(index, 'prompt', e.target.value) },
              }),
            ]),
          ])
        })),
      ]) : null,
      result.notes ? h('div', { key: 'notes', className: 'iwb-foot-hint' }, 'AI 说明：' + result.notes) : null,
      userFeedbackLog.length ? h('div', { key: 'log', className: 'iwb-assist-feedback-log' }, userFeedbackLog.map(function (m, i) {
        return h('div', { key: i, className: 'iwb-assist-feedback-item' }, '你：' + m.content)
      })) : null,
      messages.length ? h('div', { key: 'refine', className: 'iwb-assist-refine' }, [
        h('input', {
          type: 'text', className: 'iwb-input', value: feedback,
          placeholder: appendOnly ? '对续写结果不满意？告诉 AI 哪里需要改…' : '对建议不满意？告诉 AI 哪里需要改…',
          disabled: !!busy,
          onChange: function (e) { setFeedback(e.target.value) },
          onKeyDown: function (e) {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault()
              generate(messages, feedback)
            }
          },
        }),
        h('button', {
          type: 'button', className: 'iwb-btn small',
          disabled: !!busy || !feedback.trim(),
          onClick: function () { generate(messages, feedback) },
        }, busy === 'generate' ? '优化中…' : '继续优化'),
      ]) : null,
    ]) : null,
  ]

  const styleBody = [
    !available ? h('div', { key: 'unavail', className: 'iwb-validation' }, '当前未检测到可用的 DSH 对话模型，请先在 DSH 中选择模型后再试') : null,
    h('div', { key: 'context', className: 'iwb-ai-context' }, [
      h('span', { key: 'l', className: 'iwb-ai-context-label' }, '读取上下文：'),
      h('span', { key: 'items', className: 'iwb-ai-context-items' }, [
        h('span', { key: 'n', className: 'iwb-ai-context-chip' }, '项目：' + (form.name || '未命名')),
        h('span', { key: 'b', className: 'iwb-ai-context-chip' }, String(form.brief || '').trim() ? '项目目标' : '未填写目标'),
      ]),
    ]),
    h('div', { key: 'form', className: 'iwb-style-ai-grid' }, [
      h('label', { key: 'medium', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '想要真实照片还是画出来的感觉？'),
        h('select', {
          key: 's', className: 'iwb-input', value: styleForm.medium,
          onChange: function (e) { updateStyle('medium', e.target.value) },
        }, STYLE_AI_MEDIA.map(function (x) { return h('option', { key: x, value: x }, x) })),
      ]),
      h('label', { key: 'purpose', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '这是用来做什么的？'),
        h('select', {
          key: 's', className: 'iwb-input', value: styleForm.purpose,
          onChange: function (e) { updateStyle('purpose', e.target.value) },
        }, STYLE_AI_PURPOSES.map(function (x) { return h('option', { key: x, value: x }, x) })),
      ]),
      h('label', { key: 'mood', className: 'iwb-project-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '想要什么氛围？'),
        h('select', {
          key: 's', className: 'iwb-input', value: styleForm.mood,
          onChange: function (e) { updateStyle('mood', e.target.value) },
        }, STYLE_AI_MOODS.map(function (x) { return h('option', { key: x, value: x }, x) })),
      ]),
      h('label', { key: 'extra', className: 'iwb-project-field iwb-project-field-wide' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '补充要求（可选）'),
        h('textarea', {
          key: 't', className: 'iwb-textarea', rows: 2, value: styleForm.extra,
          placeholder: '例如：雨夜城市、霓虹灯、主角是银发少女，但不要太恐怖',
          onChange: function (e) { updateStyle('extra', e.target.value) },
        }),
      ]),
    ]),
    styleError ? h('div', { key: 'err', className: 'iwb-validation' }, styleError) : null,
    h('div', { key: 'run-row', className: 'iwb-row' }, [
      h('button', { key: 'run', type: 'button', className: 'iwb-btn primary', disabled: styleBusy || !!busy || !available, onClick: runStyleSuggest }, styleBusy ? 'AI 正在推荐…' : 'AI 推荐风格'),
      h('span', { key: 'hint', className: 'iwb-foot-hint' }, '只生成文本风格建议，不会调用生图模型计费'),
    ]),
    styleOptions.length ? h('div', { key: 'options', className: 'iwb-style-ai-options' }, styleOptions.map(function (option, index) {
      return h('article', { key: index, className: 'iwb-style-option-card' }, [
        h('div', { key: 'head', className: 'iwb-style-preset-head' }, [
          h('span', { key: 'n', className: 'iwb-style-preset-name' }, option.name || ('方案 ' + (index + 1))),
          h('button', { key: 'apply', type: 'button', className: 'iwb-btn small primary', disabled: styleBusy || !!busy, onClick: function () { applyStyleOption(option) } }, '应用这套风格'),
        ]),
        option.summary ? h('div', { key: 's', className: 'iwb-style-preset-summary' }, option.summary) : null,
        option.keywords ? h('div', { key: 'k', className: 'iwb-style-preset-meta' }, '风格关键词：' + option.keywords) : null,
        option.palette ? h('div', { key: 'p', className: 'iwb-style-preset-meta' }, '配色：' + option.palette) : null,
        option.lighting ? h('div', { key: 'l', className: 'iwb-style-preset-meta' }, '光线：' + option.lighting) : null,
        option.camera ? h('div', { key: 'c', className: 'iwb-style-preset-meta' }, '镜头：' + option.camera) : null,
        option.avoid ? h('div', { key: 'a', className: 'iwb-style-preset-meta' }, '避免项：' + option.avoid) : null,
      ])
    })) : null,
    h('div', { key: 'hint', className: 'iwb-foot-hint' }, '应用到项目后仍可在风格标签和更多设定中手动修改'),
  ]

  const auditBody = [
    !available ? h('div', { key: 'unavail', className: 'iwb-validation' }, '当前未检测到可用的 DSH 对话模型，请先在 DSH 中选择模型后再试') : null,
    auditError ? h('div', { key: 'err', className: 'iwb-validation' }, auditError) : null,
    h('div', { key: 'context', className: 'iwb-ai-context' }, [
      h('span', { key: 'l', className: 'iwb-ai-context-label' }, '读取上下文：'),
      h('span', { key: 'items', className: 'iwb-ai-context-items' }, [
        h('span', { key: 'p', className: 'iwb-ai-context-chip' }, '项目：' + (form.name || '未命名')),
        h('span', { key: 's', className: 'iwb-ai-context-chip' }, existingShots.length + ' 个镜头'),
        castNames.length ? h('span', { key: 'c', className: 'iwb-ai-context-chip' }, '角色 ' + castNames.length + ' 个') : null,
        h('span', { key: 'r', className: 'iwb-ai-context-chip' }, 'Style Bible / 评图 / 参考图理解'),
      ].filter(Boolean)),
    ]),
    !hasExisting ? h('div', { key: 'empty', className: 'iwb-validation' }, '项目还没有镜头，请先添加镜头后再做一致性体检') : null,
    h('label', { key: 'focus', className: 'iwb-project-field iwb-project-field-wide' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '重点关注（可选）'),
      h('input', {
        type: 'text', className: 'iwb-input', value: auditInstruction,
        placeholder: '例如：重点检查角色发型与服装连续性，或加强中段叙事节奏',
        onChange: function (e) { setAuditInstruction(e.target.value) },
      }),
    ]),
    h('div', { key: 'gen', className: 'iwb-row iwb-project-assist-generate' }, [
      h('button', {
        key: 'run', type: 'button', className: 'iwb-btn primary', disabled: auditBusy || auditApplying || !!busy || styleBusy || !available || !hasExisting,
        onClick: function () { runAudit() },
      }, auditBusy
        ? [h('span', { key: 's', className: 'iwb-spinner' }), 'AI 正在体检…']
        : [h(Icon, { key: 'i', name: 'layers', size: 14 }), auditResult ? '重新体检' : '开始分镜体检']),
      h('span', { key: 'hint', className: 'iwb-foot-hint' }, '只生成文本分析，不修改项目，不调用生图模型'),
    ]),
    auditResult ? h('div', { key: 'result', className: 'iwb-project-assist-audit' }, [
      h('div', { key: 'summary', className: 'iwb-audit-summary' }, [
        h('div', { key: 'score', className: cx('iwb-audit-score', Number(auditResult.score) >= 85 ? 'good' : Number(auditResult.score) >= 70 ? 'warn' : 'bad') }, String(auditResult.score ?? '-') + ' 分'),
        h('div', { key: 'text' }, [
          h('div', { key: 't', className: 'iwb-section-title' }, '一致性体检结果'),
          h('div', { key: 's', className: 'iwb-foot-hint' }, auditResult.summary || '暂无整体判断'),
        ]),
      ]),
      auditIssues.length ? h('div', { key: 'issues', className: 'iwb-audit-issues' }, [
        h('div', { key: 't', className: 'iwb-audit-section-title' }, '发现的问题（' + auditIssues.length + '）'),
        auditIssues.map(function (issue, index) {
          return h('div', { key: index, className: cx('iwb-audit-issue', 'severity-' + (issue.severity || 'medium')) }, [
            h('div', { key: 'h', className: 'iwb-audit-issue-head' }, [
              h('span', { key: 'b', className: 'iwb-pill' }, issue.severity === 'high' ? '高优先级' : issue.severity === 'low' ? '低优先级' : '中优先级'),
              issue.shotIndexes && issue.shotIndexes.length ? h('span', { key: 'i', className: 'iwb-foot-hint' }, '镜头 ' + issue.shotIndexes.join(' / ')) : null,
              h('span', { key: 'm', className: 'iwb-audit-issue-msg' }, issue.message),
            ]),
            issue.suggestion ? h('div', { key: 's', className: 'iwb-audit-issue-suggestion' }, '建议：' + issue.suggestion) : null,
          ])
        }),
      ]) : h('div', { key: 'no-issues', className: 'iwb-foot-hint' }, '未发现明显的一致性问题。'),
      auditSuggestions.length ? h('div', { key: 'suggestions', className: 'iwb-audit-suggestions' }, [
        h('div', { key: 't', className: 'iwb-audit-section-title' }, '逐镜头建议（' + auditSuggestions.length + '）'),
        auditRewrites.length ? h('div', { key: 'bulk', className: 'iwb-row' }, [
          h('span', { key: 'c', className: 'iwb-foot-hint' }, '已选 ' + auditSelected.length + ' / ' + auditRewrites.length + ' 条改写建议'),
          h('button', { key: 'all', type: 'button', className: 'iwb-btn tiny', disabled: auditBusy || auditApplying || !!busy, onClick: function () { setAllAuditSelected(true) } }, '全选'),
          h('button', { key: 'none', type: 'button', className: 'iwb-btn tiny', disabled: auditBusy || auditApplying || !!busy, onClick: function () { setAllAuditSelected(false) } }, '取消全选'),
        ]) : null,
        auditSuggestions.map(function (item, index) {
          const isRewrite = !!(item && item.action === 'rewrite' && item.shotId && item.prompt)
          const oldPrompt = isRewrite ? oldPromptOf(item) : ''
          const oldOutfit = isRewrite ? oldOutfitOf(item) : ''
          const checked = isRewrite && auditItemSelected(item)
          return h('article', {
            key: item.shotId || index, className: 'iwb-audit-shot',
            style: isRewrite && !checked ? { opacity: 0.6 } : null,
          }, [
            h('div', { key: 'head', className: 'iwb-audit-shot-head' }, [
              h('span', { key: 'i', className: 'iwb-project-shot-index' }, String(item.index || index + 1).padStart(2, '0')),
              h('span', { key: 't', className: 'iwb-assist-shot-title' }, item.title || '未命名镜头'),
              h('span', { key: 'a', className: cx('iwb-pill', item.action === 'keep' ? 'ok' : 'warn') }, item.action === 'keep' ? '保持' : '建议改写'),
              isRewrite ? h('label', { key: 'sel', className: 'iwb-audit-shot-select' }, [
                h('input', {
                  key: 'cb', type: 'checkbox', checked: checked, disabled: auditBusy || auditApplying || !!busy,
                  onChange: function (e) { toggleAuditItem(item, e.target.checked) },
                }),
                '采用这条改写',
              ]) : null,
            ]),
            item.reason ? h('div', { key: 'r', className: 'iwb-foot-hint' }, item.reason) : null,
            isRewrite ? h('div', { key: 'diff', className: 'iwb-audit-diff' }, [
              h('div', { key: 'old', className: 'iwb-audit-diff-row' }, [
                h('span', { key: 'l', className: 'iwb-field-label' }, '原提示词'),
                h('pre', { key: 'p', className: 'iwb-audit-shot-prompt' }, oldPrompt || '（当前镜头没有提示词）'),
              ]),
              h('div', { key: 'new', className: 'iwb-audit-diff-row' }, [
                h('span', { key: 'l', className: 'iwb-field-label' }, '改写后'),
                h('pre', { key: 'p', className: 'iwb-audit-shot-prompt' }, item.prompt),
              ]),
              item.outfit ? h('div', { key: 'o', className: 'iwb-foot-hint' }, '服装：' + (oldOutfit ? '原「' + oldOutfit + '」→ ' : '') + '新「' + item.outfit + '」') : null,
            ]) : null,
            !isRewrite && item.outfit ? h('div', { key: 'o', className: 'iwb-foot-hint' }, '服装建议：' + item.outfit) : null,
          ])
        }),
      ]) : null,
      auditResult.notes ? h('div', { key: 'notes', className: 'iwb-foot-hint' }, 'AI 说明：' + auditResult.notes) : null,
      auditApplySummary ? h('div', { key: 'apply-summary', className: 'iwb-validation' }, [
        h('div', { key: 't', className: 'iwb-section-title' }, '应用结果：成功 ' + auditApplySummary.applied + ' 条，失败 ' + auditApplySummary.failed.length + ' 条'),
        h('div', { key: 'd', className: 'iwb-foot-hint' }, '项目已刷新；失败的镜头保持勾选，可修正后只重试失败项。'),
        h('div', { key: 'list', className: 'iwb-audit-issues' }, auditApplySummary.failed.map(function (f, i) {
          return h('div', { key: f.shotId || i, className: 'iwb-audit-issue severity-high' }, [
            h('div', { key: 'h', className: 'iwb-audit-issue-head' }, [
              h('span', { key: 'b', className: 'iwb-pill' }, '失败'),
              h('span', { key: 'm', className: 'iwb-audit-issue-msg' }, (f.title || f.shotId || '未命名镜头') + '：' + (f.message || '未知错误')),
            ]),
          ])
        })),
      ]) : null,
      auditUserLog.length ? h('div', { key: 'log', className: 'iwb-assist-feedback-log' }, auditUserLog.map(function (m, i) {
        return h('div', { key: i, className: 'iwb-assist-feedback-item' }, '你：' + m.content)
      })) : null,
      auditMessages.length ? h('div', { key: 'refine', className: 'iwb-assist-refine' }, [
        h('input', {
          type: 'text', className: 'iwb-input', value: auditFeedback,
          placeholder: '对体检结果不满意？告诉 AI 还要重点检查或怎么改…',
          disabled: auditBusy || auditApplying,
          onChange: function (e) { setAuditFeedback(e.target.value) },
          onKeyDown: function (e) {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault()
              runAudit(auditMessages, auditFeedback)
            }
          },
        }),
        h('button', {
          type: 'button', className: 'iwb-btn small',
          disabled: auditBusy || auditApplying || !auditFeedback.trim(),
          onClick: function () { runAudit(auditMessages, auditFeedback) },
        }, auditBusy ? '优化中…' : '继续优化'),
      ]) : null,
    ]) : null,
  ]

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && !styleBusy && !auditBusy && !auditApplying && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-assist-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-assist-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-assist-title', className: 'iwb-modal-title' }, '项目 AI 助手'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, headerSub),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭项目 AI 助手',
        disabled: !!busy || styleBusy || auditBusy || auditApplying, onClick: props.onClose, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-assist-body' }, [
      tabsNode,
      tab === 'style' ? styleBody : (tab === 'audit' ? auditBody : shotsBody),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, tab === 'style' ? [
      h('span', { key: 'hint', className: 'iwb-foot-hint' }, props.assistModel ? '使用模型：' + props.assistModel : ''),
      h('button', { key: 'close', type: 'button', className: 'iwb-btn', disabled: styleBusy || auditBusy || auditApplying || !!busy, onClick: props.onClose }, '关闭'),
    ] : (tab === 'audit' ? [
      h('span', { key: 'hint', className: cx('iwb-foot-hint', 'iwb-assist-foot-hint') }, (props.assistModel ? '使用模型：' + props.assistModel + ' · ' : '') + (auditRewrites.length ? ('已选 ' + auditSelected.length + ' / ' + auditRewrites.length + ' 条改写建议') : '只读体检，不自动修改项目')),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: !!busy || styleBusy || auditApplying, onClick: props.onClose }, '关闭'),
      auditResult && props.onSendDirector ? h('button', {
        key: 'director', type: 'button', className: 'iwb-btn', disabled: auditBusy || auditApplying || !!busy || styleBusy,
        title: '把体检结论带入导演计划并打开导演模式',
        onClick: sendToDirector,
      }, busy === 'director' ? '创建中…' : '交给 Director') : null,
      auditResult && auditRewrites.length && props.onApplyAudit ? h('button', {
        key: 'apply-audit', type: 'button', className: 'iwb-btn primary', disabled: auditBusy || auditApplying || !!busy || styleBusy || !auditSelected.length,
        onClick: applyAuditResult,
      }, auditApplying ? '应用中…' : ('仅采用选中 ' + auditSelected.length + ' 条')) : null,
    ] : [
      h('span', { key: 'hint', className: cx('iwb-foot-hint', 'iwb-assist-foot-hint') }, (props.assistModel ? '使用模型：' + props.assistModel + ' · ' : '') + '只生成文本建议，不调用生图模型计费'),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: !!busy || auditBusy || auditApplying, onClick: props.onClose }, '取消'),
      result && props.onSendDirector ? h('button', {
        key: 'director', type: 'button', className: 'iwb-btn', disabled: !!busy || styleBusy || auditBusy || auditApplying,
        title: '应用当前建议后创建导演计划并打开导演模式',
        onClick: sendToDirector,
      }, busy === 'director' ? '创建中…' : '应用建议并交给 Director') : null,
      result ? h('button', {
        key: 'apply', type: 'button', className: 'iwb-btn primary', disabled: !!busy || styleBusy || auditBusy || auditApplying,
        onClick: requestApply,
      }, busy === 'apply' ? '应用中…' : (result.appendOnly ? ('追加 ' + shots.length + ' 个镜头') : '应用到项目')) : null,
    ])),
  ]))
}

export { ProjectAssistModal }
