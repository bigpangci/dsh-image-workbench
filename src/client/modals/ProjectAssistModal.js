// 项目 AI 策划弹窗：根据项目目标与关键词补全 Style Bible 并生成分镜建议。
import { apiPost, cx } from '../shared/api.js'
import { FALLBACK_MODES, STYLE_PRESETS } from '../shared/constants.js'
import { PromptWarnings } from '../shared/prompt-display.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'

const ASSIST_SHOT_COUNTS = [4, 6, 8]

function ProjectAssistModal(props) {
  const open = !!props.open
  const initial = props.initial || {}
  const context = props.context || {}
  const dialogRef = useRef(null)
  const [form, setForm] = useState({ name: '', brief: '', styleKeywords: '', extra: '', shotCount: 6 })
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useDialogA11y(open, function () { if (!busy && props.onClose) props.onClose() }, dialogRef)
  useEffect(function () {
    if (!open) return
    setForm({
      name: initial.name || '',
      brief: initial.brief || '',
      styleKeywords: initial.styleKeywords || '',
      extra: '',
      shotCount: 6,
    })
    setResult(null)
    setError('')
    setBusy('')
  }, [open])

  if (!open) return null
  const available = props.assistAvailable !== false
  const update = function (key, value) {
    setForm(function (prev) { return Object.assign({}, prev, { [key]: value }) })
  }
  async function generate() {
    if (busy) return
    const payload = {
      name: String(form.name || '').trim(),
      brief: String(form.brief || '').trim(),
      styleKeywords: String(form.styleKeywords || '').trim(),
      extra: String(form.extra || '').trim(),
      shotCount: Number(form.shotCount) || 6,
    }
    if (!payload.name && !payload.brief && !payload.styleKeywords && !payload.extra) {
      setError('请至少填写项目名称、项目目标或风格关键词')
      return
    }
    setBusy('generate')
    setError('')
    try {
      const body = Object.assign({}, context, payload, { projectId: props.projectId || '' })
      const r = await apiPost('/projects/assist', body)
      if (!r || !r.suggestion) throw new Error('接口没有返回项目建议')
      setResult(r.suggestion)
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
    if (!result || busy) return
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

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-assist-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-assist-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-assist-title', className: 'iwb-modal-title' }, 'AI 生成项目设定与分镜'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '只需写清目标与关键词；AI 会补全风格圣经并生成分镜镜头，应用前可预览修改'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭 AI 项目策划',
        disabled: !!busy, onClick: props.onClose, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-assist-body' }, [
      !available ? h('div', { key: 'unavail', className: 'iwb-validation' }, '当前未检测到可用的 DSH 对话模型，请先在 DSH 中选择模型后再试') : null,
      error ? h('div', { key: 'err', className: 'iwb-validation' }, error) : null,
      castNames.length ? h('div', { key: 'cast', className: 'iwb-assist-cast-hint' }, [
        h(Icon, { key: 'i', name: 'user', size: 13 }),
        '将结合关联角色分析：' + castNames.join('、') + '（带入固定外观与人设，为每个镜头设计不同动作与服装）',
      ]) : null,
      h('div', { key: 'form', className: 'iwb-project-assist-form' }, [
        h('label', { key: 'name', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '项目名称'),
          h('input', {
            type: 'text', className: 'iwb-input', value: form.name, placeholder: '例如：雨夜侦探分镜',
            onChange: function (e) { update('name', e.target.value) },
          }),
        ]),
        h('label', { key: 'count', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '生成镜头数量'),
          h('select', {
            className: 'iwb-input', value: String(form.shotCount),
            onChange: function (e) { update('shotCount', Number(e.target.value) || 6) },
          }, ASSIST_SHOT_COUNTS.map(function (n) { return h('option', { key: n, value: String(n) }, n + ' 个镜头') })),
        ]),
        h('label', { key: 'brief', className: 'iwb-project-field iwb-project-field-wide' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '项目目标 / 简介（AI 的主要依据）'),
          h('textarea', {
            className: 'iwb-textarea', rows: 3, value: form.brief,
            placeholder: '例如：一套 6 张悬疑短剧分镜，主角在雨夜城市中追查线索，最终在天台对峙',
            onChange: function (e) { update('brief', e.target.value) },
          }),
        ]),
        h('label', { key: 'kw', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '风格关键词'),
          h('input', {
            type: 'text', className: 'iwb-input', value: form.styleKeywords,
            placeholder: '例如：电影感、雨夜霓虹、冷青蓝',
            onChange: function (e) { update('styleKeywords', e.target.value) },
          }),
        ]),
        h('label', { key: 'extra', className: 'iwb-project-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '补充要求（可选）'),
          h('input', {
            type: 'text', className: 'iwb-input', value: form.extra,
            placeholder: '例如：突出雨伞与霓虹倒影，不要出现文字',
            onChange: function (e) { update('extra', e.target.value) },
          }),
        ]),
      ]),
      h('div', { key: 'gen', className: 'iwb-row iwb-project-assist-generate' }, [
        h('button', {
          key: 'run', type: 'button', className: 'iwb-btn primary', disabled: !!busy || !available,
          onClick: generate,
        }, busy === 'generate'
          ? [h('span', { key: 's', className: 'iwb-spinner' }), 'AI 正在策划…']
          : [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), result ? '重新生成建议' : 'AI 生成设定与分镜']),
        h('span', { key: 'hint', className: 'iwb-foot-hint' }, '只生成文本建议，不会调用生图模型计费'),
      ]),
      result ? h('div', { key: 'result', className: 'iwb-project-assist-result' }, [
        h('div', { key: 'rt', className: 'iwb-section-title' }, '建议预览'),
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
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('span', { key: 'hint', className: cx('iwb-foot-hint', 'iwb-assist-foot-hint') }, props.assistModel ? '使用模型：' + props.assistModel : ''),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: props.onClose }, '取消'),
      result ? h('button', {
        key: 'apply', type: 'button', className: 'iwb-btn primary', disabled: !!busy,
        onClick: applySuggestion,
      }, busy === 'apply' ? '应用中…' : '应用到项目') : null,
    ]),
  ]))
}

export { ProjectAssistModal }
