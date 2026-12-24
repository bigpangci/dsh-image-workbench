// 生图模型预设管理：列表 / 新建 / 复制 / 删除 / 设为默认 / 编辑 / 测试连接。
import { cx } from '../shared/api.js'
import { PROVIDER_FIELD_HINTS, PROVIDER_FIELD_LABELS, presetConfigPatch } from '../shared/config-model.js'
import { h, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'

const ADVANCED_KEYS = ['baseUrl', 'apiKeyEnv', 'timeoutSec', 'downloadTimeoutSec', 'retry', 'concurrency']

function ModelPresetPanel(props) {
  const ws = props.ws
  const compact = props.compact === true
  const [newProviderId, setNewProviderId] = useState('')
  const importRef = useRef(null)
  const draft = ws.draft
  const providers = ws.providers || []
  const drafts = ws.presetDrafts || []
  const currentProvider = ws.currentProvider || {}
  const providerDefaults = ws.providerDefaults || {}
  const providerId = (draft && draft.providerId) || ''
  const providerList = providers.length ? providers : [{ id: providerId || 'ark-seedream', label: providerId || 'Provider', defaults: providerDefaults }]
  const profiles = Array.isArray(currentProvider.profiles) ? currentProvider.profiles : []
  const newProvider = newProviderId || (providerList[0] && providerList[0].id) || ''
  const configKeys = Object.keys(providerDefaults).filter(function (k) { return k !== 'apiKey' })
  const basicKeys = configKeys.filter(function (k) { return ADVANCED_KEYS.indexOf(k) < 0 })
  const advancedKeys = configKeys.filter(function (k) { return ADVANCED_KEYS.indexOf(k) >= 0 })
  const apiKeyEnvName = (draft && draft.configValues && draft.configValues.apiKeyEnv) || providerDefaults.apiKeyEnv || 'ARK_API_KEY'
  const providerLabelOf = function (id) {
    const p = providers.find(function (x) { return x && x.id === id })
    return (p && p.label) || id || 'Provider'
  }
  const envCounts = {}
  drafts.forEach(function (d) {
    const env = String((d.configValues && d.configValues.apiKeyEnv) || '').trim()
    if (env) envCounts[env] = (envCounts[env] || 0) + 1
  })
  const sharedEnvCount = draft ? (envCounts[String(apiKeyEnvName || '').trim()] || 0) : 0

  function exportPresets() {
    if (!drafts.length) return
    const payload = {
      format: 'dsh-image-workbench-presets',
      version: 1,
      exportedAt: new Date().toISOString(),
      presets: drafts.map(function (d) {
        const p = presetConfigPatch(d, ws.providers.find(function (x) { return x && x.id === d.providerId }) || null)
        p.apiKey = ''
        delete p.clearKey
        return p
      }),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'dsh-image-workbench-presets.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 2000)
  }

  function importPresetFile(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result || ''))
        const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.presets) ? parsed.presets : null)
        if (!list) throw new Error('文件里没有 presets 列表')
        ws.importPresets(list)
      } catch (e) {
        ws.setModelResult({ ok: false, message: '导入预设失败：' + String((e && e.message) || e) })
      }
    }
    reader.onerror = function () { ws.setModelResult({ ok: false, message: '读取预设文件失败' }) }
    reader.readAsText(file)
  }

  function capValue(key) {
    return draft && draft.capabilityOverrides && draft.capabilityOverrides[key] !== undefined ? draft.capabilityOverrides[key] : ''
  }

  function updateCapability(key, value) {
    if (!draft) return
    const next = Object.assign({}, draft.capabilityOverrides || {}, { [key]: value })
    ws.updateDraft({ capabilityOverrides: next })
  }

  function renderCapabilityField(key, label, hint, type) {
    const value = capValue(key)
    return h(Field, { key: key, label: label, hint: hint },
      h('input', {
        type: type || 'text', className: 'iwb-input', value: value,
        min: type === 'number' ? 1 : undefined,
        onChange: function (e) { updateCapability(key, e.target.value) },
      }))
  }

  function renderField(key) {
    if (!draft) return null
    const defVal = providerDefaults[key]
    const value = (draft.configValues && draft.configValues[key] !== undefined) ? draft.configValues[key] : defVal
    const lim = (currentProvider.limits && currentProvider.limits[key]) || {}
    const label = PROVIDER_FIELD_LABELS[key] || key
    const hint = PROVIDER_FIELD_HINTS[key] || ''
    if (key === 'modelProfile' && profiles.length) {
      return h(Field, { key: key, label: label, hint: hint },
        h('select', {
          className: 'iwb-input', value: value === undefined || value === null ? '' : String(value),
          onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
        }, [
          h('option', { key: 'auto', value: '' }, '自动识别（按 Model ID）'),
          ...profiles.map(function (p) {
            return h('option', { key: p.id, value: p.id }, p.label + (p.model ? ' · ' + p.model : ''))
          }),
        ]))
    }
    if (key === 'model' && profiles.length) {
      const modelIds = profiles.map(function (p) { return p.model }).filter(Boolean)
      const modelHint = '可从列表选择，也支持 ep-... 接入点' + (modelIds.length ? '；推荐：' + modelIds.join(' / ') : '')
      return h(Field, { key: key, label: label, hint: modelHint }, [
        h('input', {
          key: 'in', type: 'text', className: 'iwb-input', list: 'iwb-model-id-list',
          value: value === undefined || value === null ? '' : String(value),
          onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
        }),
        h('datalist', { key: 'dl', id: 'iwb-model-id-list' }, profiles.filter(function (p) { return p.model }).map(function (p) {
          return h('option', { key: p.id, value: p.model }, p.label)
        })),
      ])
    }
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
        h('button', { key: 'export', type: 'button', className: 'iwb-btn small', disabled: !drafts.length, title: '导出预设配置（不含 API Key 明文）', onClick: exportPresets }, '导出预设'),
        h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy, title: '从 JSON 导入预设配置（不会覆盖现有预设）', onClick: function () { if (importRef.current) importRef.current.click() } }, '导入预设'),
        h('input', {
          key: 'import-file', ref: importRef, type: 'file', accept: '.json,application/json', style: { display: 'none' },
          onChange: function (e) { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) importPresetFile(file) },
        }),
      ]),
    ]),
    h('div', { key: 'list', className: 'iwb-preset-list' }, drafts.length ? drafts.map(function (d) {
      const selected = draft && d.id === draft.id
      const isDefault = ws.activePresetId === d.id
      const model = (d.configValues && d.configValues.model) || ''
      const priceValue = Number(d.configValues && d.configValues.pricePerImage) > 0 ? Number(d.configValues.pricePerImage) : 0
      const providerDesc = (ws.providers || []).find(function (p) { return p && p.id === d.providerId }) || null
      const resolvedPricing = (d.pricingResolved && typeof d.pricingResolved === 'object') ? d.pricingResolved : null
      const officialPricing = resolvedPricing || (providerDesc && providerDesc.pricing && Number(providerDesc.pricing.inputPerImage) >= 0 ? providerDesc.pricing : null)
      const officialInputText = !officialPricing
        ? ''
        : (Number(officialPricing.inputFreePerRequest) > 0
          ? '参考图首张免费，之后 ' + officialPricing.inputPerImage + ' / 张'
          : '参考图 ' + officialPricing.inputPerImage + ' / 张')
      const officialOutputText = !officialPricing
        ? ''
        : (Number(officialPricing.perImage) > 0
          ? '输出 ' + officialPricing.perImage + ' / 张'
          : (Array.isArray(officialPricing.outputByPixels) && officialPricing.outputByPixels.length ? '输出按像素档位' : ''))
      const price = priceValue > 0
        ? (((d.configValues && d.configValues.priceCurrency) || 'CNY') + ' ' + priceValue + ' / 张（人工覆盖）')
        : officialPricing
          ? ((officialPricing.currency || 'CNY') + ' 官方静态价（' + [officialInputText, officialOutputText].filter(Boolean).join('，') + '）')
          : '未配置单价'
      const envName = String((d.configValues && d.configValues.apiKeyEnv) || '').trim()
      const envShared = envName && envCounts[envName] > 1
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
            envShared ? ' · 凭据共用' : '',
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
    sharedEnvCount > 1 ? h('div', { key: 'shared-env', className: 'iwb-preset-warning' }, '凭据名「' + apiKeyEnvName + '」正被 ' + sharedEnvCount + ' 个预设共用；填写新 Key 或清除 Key 会同时影响这些预设。') : null,
    (advancedKeys.length || draft) ? h('details', { key: 'expert', className: 'iwb-config-section' }, [
      h('summary', { key: 's' }, '专家设置（连接参数 / 能力覆盖）'),
      advancedKeys.length ? h('div', { key: 'conn' }, [
        h('div', { key: 'l', className: 'iwb-settings-hint', style: { marginTop: 10 } }, '高级连接设置（通常继承 Provider 默认值）'),
        h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, advancedKeys.map(function (k) { return renderField(k) })),
      ]) : null,
      draft ? h('div', { key: 'cap' }, [
        h('div', { key: 'l', className: 'iwb-settings-hint', style: { marginTop: 12 } }, '能力覆盖（可选 · 留空继承 Provider）'),
        h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, [
          renderCapabilityField('resolutions', '分辨率', '逗号分隔，例如 1K, 2K；只能缩小 Provider 支持范围'),
          renderCapabilityField('aspects', '画幅', '逗号分隔，例如 1:1, 3:4, 16:9；只能缩小 Provider 支持范围'),
          renderCapabilityField('outputFormats', '输出格式', '逗号分隔，例如 png, jpeg'),
          renderCapabilityField('backgrounds', '背景类型', '逗号分隔，例如 opaque, transparent, auto'),
          renderCapabilityField('maxRefs', '最大参考图数', '留空继承 Provider 上限', 'number'),
          renderCapabilityField('maxImagesPerRequest', '单次请求张数', '留空继承 Provider 上限', 'number'),
          h(Field, { key: 'supportsTransparent', label: '透明背景支持', hint: '可关闭 Provider 的透明能力；无法打开 Provider 本身不支持的能力' },
            h('select', {
              className: 'iwb-input', value: capValue('supportsTransparent'),
              onChange: function (e) { updateCapability('supportsTransparent', e.target.value) },
            }, [
              h('option', { key: '', value: '' }, '继承 Provider'),
              h('option', { key: '1', value: '1' }, '支持透明背景'),
              h('option', { key: '0', value: '0' }, '不支持透明背景'),
            ])),
        ]),
      ]) : null,
    ]) : null,
    h('div', { key: 'actions', className: 'iwb-preset-editor-actions' }, [
      h('label', { key: 'probe', className: 'iwb-check-row' }, [
        h('input', { key: 'i', type: 'checkbox', checked: !!draft.probe, onChange: function (e) { ws.update('probe', e.target.checked) } }),
        h('span', { key: 't' }, '真实生成测试图（会调用当前 Provider，会计费）'),
      ]),
      h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy || ws.ready === false, onClick: function () { ws.testModel(!!draft.probe) } }, ws.busy === 'test' ? '测试中…' : (draft.probe ? '真实测试连接' : '校验配置')),
    ]),
    h('div', { key: 'scope', className: 'iwb-storage-hint' }, '修改模型预设或默认生成参数后，在页面底部点击「保存修改」生效；「校验配置」只检查当前填写内容，不会保存。'
      + (ws.modelDirty ? '当前有未保存的修改。' : '')),
    ws.modelResult ? h('div', { key: 'res', className: cx('iwb-result-banner', ws.modelResult.ok ? 'ok' : 'bad') }, ws.modelResult.message || (ws.modelResult.ok ? '通过' : '未通过')) : null,
  ])

  return compact ? h('div', { key: 'model-presets', className: 'iwb-preset-panel compact' }, [listNode, editorNode]) : h('div', { key: 'model-presets', className: 'iwb-preset-panel' }, [listNode, editorNode])
}

export { ModelPresetPanel }
