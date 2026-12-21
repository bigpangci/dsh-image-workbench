// 全局长期创作偏好设置弹窗。
import { apiGet, apiPut } from '../shared/api.js'
import { STYLE_PRESETS } from '../shared/constants.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon, useDialogA11y } from '../shared/ui.js'

const EMPTY = { defaultStyle: '', avoid: '', lighting: '', color: '', negativeFeedback: '' }

/** 全局创作偏好表单字段：设置页内联与偏好弹窗共用。 */
function PreferencesFields(props) {
  const form = props.form || EMPTY
  const update = props.onUpdate || function () {}
  const styles = STYLE_PRESETS.filter(function (s) { return s.value })
  return h('div', { className: 'iwb-preferences-form' }, [
    h(Field, { key: 'style', label: '默认画风', hint: '新建会话 / 未指定画风时默认使用；提示词优化与灵感问答会优先参考' },
      h('select', { className: 'iwb-input', value: form.defaultStyle, onChange: function (e) { update('defaultStyle', e.target.value) } }, [
        h('option', { key: '', value: '' }, '跟随模式 / 不指定'),
      ].concat(styles.map(function (s) { return h('option', { key: s.value, value: s.value }, s.label + '（' + s.value + '）') })))),
    h(Field, { key: 'avoid', label: '避免元素', hint: '例如：文字、水印、过度磨皮、复杂手部动作' },
      h('textarea', { className: 'iwb-textarea', rows: 2, value: form.avoid, onChange: function (e) { update('avoid', e.target.value) } })),
    h('div', { key: 'two', className: 'iwb-preferences-two' }, [
      h(Field, { key: 'light', label: '光线偏好', hint: '例如：柔和自然光、暖色侧逆光' },
        h('input', { type: 'text', className: 'iwb-input', value: form.lighting, onChange: function (e) { update('lighting', e.target.value) } })),
      h(Field, { key: 'color', label: '色彩偏好', hint: '例如：低饱和暖调、胶片颗粒感' },
        h('input', { type: 'text', className: 'iwb-input', value: form.color, onChange: function (e) { update('color', e.target.value) } })),
    ]),
    h(Field, { key: 'negative', label: '负面反馈', hint: '不喜欢或需要避免的表现，会作为长期约束参考' },
      h('textarea', { className: 'iwb-textarea', rows: 2, value: form.negativeFeedback, onChange: function (e) { update('negativeFeedback', e.target.value) } })),
  ])
}

function PreferencesModal(props) {
  const open = props.open !== false
  const toast = props.toast
  const onClose = props.onClose
  const [form, setForm] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  useDialogA11y(open, function () { if (!busy) onClose() }, dialogRef)
  useEffect(function () {
    if (!open) return undefined
    let alive = true
    setLoading(true)
    setReady(false)
    setError('')
    apiGet('/preferences').then(function (r) {
      if (!alive) return
      const p = (r && r.preferences) || {}
      setForm({
        defaultStyle: p.defaultStyle || props.suggestedStyle || '',
        avoid: p.avoid || '',
        lighting: p.lighting || '',
        color: p.color || '',
        negativeFeedback: p.negativeFeedback || '',
      })
      if (alive) setReady(true)
      if (r && r.warning) setError(r.warning)
    }).catch(function (e) {
      if (alive) {
        setReady(false)
        setError(String((e && e.message) || e))
      }
    }).finally(function () { if (alive) setLoading(false) })
    return function () { alive = false }
  }, [open, reloadKey])
  if (!open) return null
  function update(field, value) {
    setForm(function (prev) { return Object.assign({}, prev, { [field]: value }) })
  }
  async function save(clear) {
    if (busy || !ready) return
    const payload = clear ? Object.assign({}, EMPTY) : form
    setBusy(true)
    setError('')
    try {
      const r = await apiPut('/preferences', payload)
      const p = (r && r.preferences) || payload
      setForm({
        defaultStyle: p.defaultStyle || '',
        avoid: p.avoid || '',
        lighting: p.lighting || '',
        color: p.color || '',
        negativeFeedback: p.negativeFeedback || '',
      })
      if (toast) toast(clear ? '已清空全局创作偏好' : '已保存全局创作偏好', 'success')
      if (onClose) onClose()
    } catch (e) {
      setError(String((e && e.message) || e))
      if (toast) toast('保存偏好失败：' + String((e && e.message) || e), 'error')
    } finally { setBusy(false) }
  }
  return h('div', {
    className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) onClose() },
  }, h('div', { className: 'iwb-modal iwb-preferences-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-pref-title' }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-pref-title', className: 'iwb-modal-title' }, '全局创作偏好'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '跨项目 / 跨会话生效；会进入提示词优化、灵感问答与 Agent 上下文'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭全局偏好', disabled: busy, onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-preferences-body' }, [
      loading ? h('div', { key: 'loading', className: 'iwb-review-state' }, [h('span', { key: 's', className: 'iwb-spinner' }), '读取偏好中…']) : h('div', { key: 'form', className: 'iwb-preferences-form' }, [
        error ? h('div', { key: 'err', className: 'iwb-validation' }, [
          h('span', { key: 'message' }, error),
          !ready ? h('button', { key: 'retry', type: 'button', className: 'iwb-btn small', onClick: function () { setReloadKey(function (v) { return v + 1 }) } }, '重新读取') : null,
        ]) : null,
        h(PreferencesFields, { key: 'fields', form: form, onUpdate: update }),
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '偏好保存在本地 workbench/preferences.json；可随时修改或清空，不会写入项目 Style Bible。'),
      h('div', { key: 'acts', className: 'iwb-row' }, [
        h('button', { key: 'clear', type: 'button', className: 'iwb-btn small', disabled: busy || loading || !ready, onClick: function () { save(true) } }, '清空偏好'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: busy || loading || !ready, onClick: function () { save(false) } }, busy ? '保存中…' : '保存偏好'),
      ]),
    ]),
  ]))
}

export { PreferencesModal, PreferencesFields, EMPTY as EMPTY_PREFERENCES }
