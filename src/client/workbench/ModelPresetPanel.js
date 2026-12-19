// 生图模型预设管理：列表 / 新建 / 复制 / 删除 / 设为默认 / 编辑 / 测试连接。
import { cx } from '../shared/api.js'
import { PROVIDER_FIELD_HINTS, PROVIDER_FIELD_LABELS } from '../shared/config-model.js'
import { h, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'

const ADVANCED_KEYS = ['baseUrl', 'apiKeyEnv', 'timeoutSec', 'retry', 'concurrency']

function ModelPresetPanel(props) {
  const ws = props.ws
  const compact = props.compact === true
  const [newProviderId, setNewProviderId] = useState('')
  const draft = ws.draft
  const providers = ws.providers || []
  const drafts = ws.presetDrafts || []
  const currentProvider = ws.currentProvider || {}
  const providerDefaults = ws.providerDefaults || {}
  const providerId = (draft && draft.providerId) || ''
  const providerList = providers.length ? providers : [{ id: providerId || 'ark-seedream', label: providerId || 'Provider', defaults: providerDefaults }]
  const newProvider = newProviderId || (providerList[0] && providerList[0].id) || ''
  const configKeys = Object.keys(providerDefaults).filter(function (k) { return k !== 'apiKey' })
  const basicKeys = configKeys.filter(function (k) { return ADVANCED_KEYS.indexOf(k) < 0 })
  const advancedKeys = configKeys.filter(function (k) { return ADVANCED_KEYS.indexOf(k) >= 0 })
  const apiKeyEnvName = (draft && draft.configValues && draft.configValues.apiKeyEnv) || providerDefaults.apiKeyEnv || 'ARK_API_KEY'
  const providerLabelOf = function (id) {
    const p = providers.find(function (x) { return x && x.id === id })
    return (p && p.label) || id || 'Provider'
  }

  function renderField(key) {
    if (!draft) return null
    const defVal = providerDefaults[key]
    const value = (draft.configValues && draft.configValues[key] !== undefined) ? draft.configValues[key] : defVal
    const lim = (currentProvider.limits && currentProvider.limits[key]) || {}
    const label = PROVIDER_FIELD_LABELS[key] || key
    const hint = PROVIDER_FIELD_HINTS[key] || ''
    if (typeof defVal === 'number') {
      return h(Field, { key: key, label: label, hint: hint },
        h('input', {
          type: 'number', min: lim.min, max: lim.max, step: lim.step || 1, className: 'iwb-input',
          value: value === undefined || value === null ? '' : value,
          onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
        }))
    }
    if (typeof defVal === 'boolean') {
      return h(Field, { key: key, label: label, hint: hint },
        h('select', { className: 'iwb-input', value: value ? '1' : '0', onChange: function (e) { ws.updateConfigValue(key, e.target.value === '1') } },
          [['1', '开启'], ['0', '关闭']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) })))
    }
    if (defVal && typeof defVal === 'object') {
      const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
      return h(Field, { key: key, label: label, hint: hint || 'JSON 配置' },
        h('textarea', { className: 'iwb-textarea', rows: 2, value: text, onChange: function (e) { ws.updateConfigValue(key, e.target.value) } }))
    }
    return h(Field, { key: key, label: label, hint: hint },
      h('input', {
        type: 'text', className: 'iwb-input',
        value: value === undefined || value === null ? '' : String(value),
        onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
      }))
  }

  const listNode = h('section', { key: 'preset-list', className: 'iwb-preset-section' }, [
    h('div', { key: 'head', className: 'iwb-preset-head' }, [
      h('div', { key: 't', className: 'iwb-preset-head-title' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '生图模型预设']),
      h('div', { key: 'new', className: 'iwb-preset-new' }, [
        providers.length > 1 ? h('select', {
          key: 'p', className: 'iwb-input small', value: newProvider, 'aria-label': '新建预设的 Provider',
          onChange: function (e) { setNewProviderId(e.target.value) },
        }, providers.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) })) : null,
        h('button', { key: 'add', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy || !draft, onClick: function () { ws.addPreset(newProvider) } }, '新建预设'),
      ]),
    ]),
    h('div', { key: 'list', className: 'iwb-preset-list' }, drafts.length ? drafts.map(function (d) {
      const selected = draft && d.id === draft.id
      const isDefault = ws.activePresetId === d.id
      const model = (d.configValues && d.configValues.model) || ''
      const price = Number(d.configValues && d.configValues.pricePerImage) > 0
        ? ('¥' + d.configValues.pricePerImage + ' / 张')
        : '未配置单价'
      return h('div', {
        key: d.id,
        className: cx('iwb-preset-item', selected && 'active', isDefault && 'default'),
        role: 'button',
        tabIndex: 0,
        onClick: function () { ws.selectPreset(d.id) },
        onKeyDown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ws.selectPreset(d.id) } },
      }, [
        h('div', { key: 'main', className: 'iwb-preset-item-main' }, [
          h('div', { key: 'name', className: 'iwb-preset-item-name' }, [
            h('span', { key: 't' }, d.name || '未命名预设'),
            isDefault ? h('span', { key: 'd', className: 'iwb-pill ok' }, '默认') : null,
          ]),
          h('div', { key: 'meta', className: 'iwb-preset-item-meta' }, [
            providerLabelOf(d.providerId),
            model ? (' · ' + model) : '',
            ' · ' + price,
            d.hasKey ? (' · Key ' + (d.keyHint || '已保存')) : ' · 未配置 Key',
          ]),
        ]),
        h('div', { key: 'acts', className: 'iwb-preset-item-actions' }, [
          !isDefault ? h('button', {
            key: 'def', type: 'button', className: 'iwb-btn tiny',
            title: '设为默认生图模型',
            onClick: function (ev) { ev.stopPropagation(); ws.setDefaultPreset(d.id) },
          }, '设为默认') : null,
          h('button', {
            key: 'dup', type: 'button', className: 'iwb-btn tiny', title: '复制预设（共享 API Key 引用）',
            onClick: function (ev) { ev.stopPropagation(); ws.duplicatePreset(d.id) },
          }, '复制'),
          h('button', {
            key: 'del', type: 'button', className: 'iwb-btn tiny danger', title: drafts.length > 1 ? '删除预设' : '至少保留一个预设',
            disabled: drafts.length <= 1 || !!ws.busy,
            onClick: function (ev) { ev.stopPropagation(); ws.removePreset(d.id) },
          }, '删除'),
        ]),
      ])
    }) : [h('div', { key: 'empty', className: 'iwb-foot-note' }, '还没有模型预设')]),
  ])

  const editorNode = !draft ? null : h('section', { key: 'preset-editor', className: 'iwb-preset-section' }, [
    h('div', { key: 'head', className: 'iwb-preset-editor-head' }, [
      h('div', { key: 'title', className: 'iwb-preset-head-title' }, '编辑预设'),
      (draft.hasKey ? h('span', { key: 'key', className: 'iwb-preset-key-pill' }, 'Key ' + (draft.keyHint || '已保存')) : h('span', { key: 'key', className: 'iwb-preset-key-pill warn' }, '未配置 Key')),
    ]),
    h('div', { key: 'name-row', className: 'iwb-config-grid iwb-config-grid-basic' }, [
      h(Field, { key: 'name', label: '预设名称', hint: '显示在设置与生成确认中，例如「Seedream 5.5 主力」' },
        h('input', {
          type: 'text', className: 'iwb-input', value: draft.name || '', placeholder: '例如 Seedream 5.5 主力',
          onChange: function (e) { ws.update('name', e.target.value) },
        })),
      h(Field, { key: 'provider', label: '生图 Provider', hint: '切换 Provider 会重置连接字段，需要重新填写 Key / Model ID' },
        h('select', {
          className: 'iwb-input', value: providerId, disabled: !!ws.busy,
          onChange: function (e) { ws.switchProvider(e.target.value) },
        }, providerList.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))),
    ]),
    h('div', { key: 'provider-card', className: 'iwb-provider-card' }, [
      h('div', { key: 'ic', className: 'iwb-provider-icon' }, h(Icon, { name: 'sparkles', size: 18 })),
      h('div', { key: 'tx' }, [
        h('div', { key: 't', className: 'iwb-provider-title' }, currentProvider.label || providerId),
        h('div', { key: 'd', className: 'iwb-provider-desc' }, currentProvider.description || '通过统一 Provider 接口接入生图模型。'),
      ]),
    ]),
    h('div', { key: 'grid', className: 'iwb-config-grid iwb-config-grid-basic' }, [
      h(Field, { key: 'key', label: 'API Key', hint: draft.keySource === 'dsh-credentials'
        ? `当前使用 DSH 凭据存储 ${apiKeyEnvName}（${draft.keyHint}）；填写新 Key 会写入 DSH 凭据存储`
        : draft.keySource === 'env'
          ? `当前读取环境变量 ${apiKeyEnvName}（${draft.keyHint}）；填写 Key 会保存到 DSH 凭据存储或本地配置`
          : (draft.hasKey ? `已保存 ${draft.keyHint}，留空保持不变；输入新 Key 会覆盖` : `填写对应服务商的 API Key，或设置环境变量 ${apiKeyEnvName}`) },
        h('input', {
          type: 'password', autoComplete: 'off', className: 'iwb-input',
          value: draft.apiKey, disabled: !!draft.clearKey,
          placeholder: draft.hasKey ? '留空保持不变' : ('输入 ' + (currentProvider.label || 'Provider') + ' API Key'),
          onChange: function (e) { ws.update('apiKey', e.target.value) },
        })),
      h('label', { key: 'clear', className: 'iwb-check-row' }, [
        h('input', { key: 'i', type: 'checkbox', checked: !!draft.clearKey, onChange: function (e) { ws.update('clearKey', e.target.checked) } }),
        h('span', { key: 't' }, '清除该预设的 API Key'),
      ]),
    ].concat(basicKeys.map(function (k) { return renderField(k) }))),
    advancedKeys.length ? h('details', { key: 'adv', className: 'iwb-config-section' }, [
      h('summary', { key: 's' }, '高级连接设置'),
      h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, advancedKeys.map(function (k) { return renderField(k) })),
    ]) : null,
    h('div', { key: 'actions', className: 'iwb-preset-editor-actions' }, [
      h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy, onClick: function () { ws.testModel(!!draft.probe) } }, ws.busy === 'test' ? '测试中…' : '测试连接'),
      h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!ws.busy, onClick: ws.saveModel }, ws.busy === 'model' ? '保存中…' : '保存模型配置'),
    ]),
    ws.modelResult ? h('div', { key: 'res', className: cx('iwb-result-banner', ws.modelResult.ok ? 'ok' : 'bad') }, ws.modelResult.message || (ws.modelResult.ok ? '通过' : '未通过')) : null,
  ])

  return compact ? h('div', { key: 'model-presets', className: 'iwb-preset-panel compact' }, [listNode, editorNode]) : h('div', { key: 'model-presets', className: 'iwb-preset-panel' }, [listNode, editorNode])
}

export { ModelPresetPanel }
