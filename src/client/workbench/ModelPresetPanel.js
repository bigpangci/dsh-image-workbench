// 生图模型设置：供应商账号（共享 Base URL / Key / 连接参数）→ 当前账号模型列表 → 选中模型内联编辑。
import { cx } from '../shared/api.js'
import { PROVIDER_FIELD_HINTS, PROVIDER_FIELD_LABELS, modelConfigPatch } from '../shared/config-model.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'

const MODEL_KEYS = ['model', 'modelProfile', 'pricePerImage', 'priceCurrency']
const MODEL_ORDER = ['model', 'modelProfile', 'pricePerImage', 'priceCurrency']

function ModelPresetPanel(props) {
  const ws = props.ws
  const compact = props.compact === true
  const [newProviderId, setNewProviderId] = useState('')
  const [accountConfigOpen, setAccountConfigOpen] = useState(false)
  const lastAccountIdRef = useRef('')
  const importRef = useRef(null)
  const providers = ws.providers || []
  const accounts = ws.accountDrafts || []
  const models = ws.presetDrafts || []
  const accountDraft = ws.accountDraft || null
  const draft = ws.draft || null
  const providerList = providers.length ? providers : [{ id: 'ark-seedream', label: 'Provider', defaults: {}, capabilities: {} }]
  const newProvider = newProviderId || (providerList[0] && providerList[0].id) || ''
  const accountProvider = (providers || []).find(function (p) { return p && p.id === (accountDraft && accountDraft.providerId) }) || null
  const modelProvider = (providers || []).find(function (p) { return p && p.id === (draft && draft.providerId) }) || null
  const profiles = Array.isArray(modelProvider && modelProvider.profiles) ? modelProvider.profiles : []
  const accountDefaults = (accountProvider && accountProvider.defaults) || {}
  const accountKeys = Object.keys(accountDefaults).filter(function (k) { return k !== 'apiKey' && MODEL_KEYS.indexOf(k) < 0 })
  const basicAccountKeys = accountKeys.filter(function (k) { return k === 'baseUrl' })
  const advancedAccountKeys = accountKeys.filter(function (k) { return k !== 'baseUrl' })
  const modelDefaults = (modelProvider && modelProvider.defaults) || {}
  const modelKeys = Object.keys(modelDefaults).filter(function (k) { return MODEL_KEYS.indexOf(k) >= 0 })
  const orderedModelKeys = MODEL_ORDER.filter(function (k) { return modelKeys.indexOf(k) >= 0 })
  const priceModelKeys = orderedModelKeys.filter(function (k) { return k === 'pricePerImage' || k === 'priceCurrency' })
  const providerLabelOf = function (id) {
    const p = providers.find(function (x) { return x && x.id === id })
    return (p && p.label) || id || 'Provider'
  }
  const accountById = new Map(accounts.map(function (a) { return [a.id, a] }))
  const accountModels = accountDraft ? models.filter(function (d) { return d.accountId === accountDraft.id }) : models
  const draftMatchesAccount = !accountDraft || !draft || draft.accountId === accountDraft.id
  const modelCountOf = function (accountId) {
    return models.filter(function (d) { return d.accountId === accountId }).length
  }
  const hasKeyOf = function (a) {
    if (!a) return false
    if (a.clearKey) return false
    if (typeof a.apiKey === 'string' && a.apiKey.trim()) return true
    return !!a.hasKey
  }
  const keyTextOf = function (a) {
    if (!a) return '未配置 Key'
    if (a.clearKey) return '保存后清除 Key'
    if (typeof a.apiKey === 'string' && a.apiKey.trim()) return '新 Key 待保存'
    return a.hasKey ? ('Key ' + (a.keyHint || '已保存')) : '未配置 Key'
  }
  const accountKeyText = keyTextOf(accountDraft)
  useEffect(function () {
    const id = accountDraft ? accountDraft.id : ''
    if (id === lastAccountIdRef.current) return
    lastAccountIdRef.current = id
    setAccountConfigOpen(!!accountDraft && !hasKeyOf(accountDraft))
  }, [accountDraft])

  function exportPresets() {
    if (!models.length) return
    const payload = {
      format: 'dsh-image-workbench-presets',
      version: 2,
      exportedAt: new Date().toISOString(),
      presets: models.map(function (d) {
        const p = modelConfigPatch(d, providers.find(function (x) { return x && x.id === d.providerId }) || null)
        delete p.accountId
        return p
      }),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'dsh-image-workbench-models.json'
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
        ws.setModelResult({ ok: false, message: '导入模型失败：' + String((e && e.message) || e) })
      }
    }
    reader.onerror = function () { ws.setModelResult({ ok: false, message: '读取模型文件失败' }) }
    reader.readAsText(file)
  }

  function renderAccountField(key) {
    if (!accountDraft) return null
    const defVal = accountDefaults[key]
    const value = (accountDraft.configValues && accountDraft.configValues[key] !== undefined)
      ? accountDraft.configValues[key]
      : defVal
    const label = PROVIDER_FIELD_LABELS[key] || key
    const hint = PROVIDER_FIELD_HINTS[key] || ''
    if (typeof defVal === 'number') {
      return h(Field, { key: key, label: label, hint: hint },
        h('input', {
          type: 'number', className: 'iwb-input',
          value: value === undefined || value === null ? '' : value,
          onChange: function (e) { ws.updateAccountConfigValue(key, e.target.value) },
        }))
    }
    return h(Field, { key: key, label: label, hint: hint },
      h('input', {
        type: 'text', className: 'iwb-input',
        value: value === undefined || value === null ? '' : String(value),
        onChange: function (e) { ws.updateAccountConfigValue(key, e.target.value) },
      }))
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
    return h(Field, { key: key, label: label, hint: hint },
      h('input', {
        type: type || 'text', className: 'iwb-input', value: capValue(key),
        min: type === 'number' ? 1 : undefined,
        onChange: function (e) { updateCapability(key, e.target.value) },
      }))
  }

  function renderModelField(key) {
    if (!draft) return null
    const defVal = modelDefaults[key]
    const value = (draft.configValues && draft.configValues[key] !== undefined) ? draft.configValues[key] : defVal
    const label = PROVIDER_FIELD_LABELS[key] || key
    const hint = PROVIDER_FIELD_HINTS[key] || ''
    if (key === 'modelProfile' && profiles.length) {
      return h(Field, { key: key, label: label, hint: hint },
        h('select', {
          className: 'iwb-input', 'aria-label': '模型档案', value: value === undefined || value === null ? '' : String(value),
          onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
        }, [
          h('option', { key: 'auto', value: '' }, '自动识别（按 Model ID）'),
        ].concat(profiles.map(function (p) {
          return h('option', { key: p.id, value: p.id }, p.label + (p.model ? ' · ' + p.model : ''))
        }))))
    }
    if (key === 'model' && profiles.length) {
      const known = profiles.filter(function (p) { return p.model })
      const current = value === undefined || value === null ? '' : String(value)
      const isKnown = known.some(function (p) { return p.model === current })
      return h(Field, { key: key, label: label, hint: '从当前 Provider 的模型列表选择；`ep-...` 接入点选「自定义」' }, [
        h('select', {
          key: 'select', type: 'text', className: 'iwb-input', 'aria-label': 'Model ID', value: isKnown ? current : '__custom__',
          onChange: function (e) {
            const next = e.target.value
            const nextModel = next === '__custom__' ? '' : next
            ws.updateDraft({
              configValues: Object.assign({}, draft && draft.configValues || {}, {
                model: nextModel,
                modelProfile: '',
              }),
            })
          },
        }, known.map(function (p) {
          return h('option', { key: p.id, value: p.model }, p.label + ' · ' + p.model)
        }).concat([h('option', { key: 'custom', value: '__custom__' }, '自定义 / ep-... 接入点')])),
        !isKnown ? h('input', {
          key: 'custom-in', type: 'text', className: 'iwb-input',
          placeholder: '输入 Model ID 或 ep-... 接入点',
          value: current,
          onChange: function (e) { ws.updateConfigValue('model', e.target.value) },
        }) : null,
      ])
    }
    if (typeof defVal === 'number') {
      return h(Field, { key: key, label: label, hint: hint },
        h('input', {
          type: 'number', min: 0, step: key === 'pricePerImage' ? '0.01' : undefined, className: 'iwb-input',
          value: value === undefined || value === null ? '' : value,
          onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
        }))
    }
    return h(Field, { key: key, label: label, hint: hint },
      h('input', {
        type: 'text', className: 'iwb-input',
        value: value === undefined || value === null ? '' : String(value),
        onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
      }))
  }

  function priceSummaryOf(d) {
    const priceValue = Number(d.configValues && d.configValues.pricePerImage) > 0 ? Number(d.configValues.pricePerImage) : 0
    const resolvedPricing = (d.pricingResolved && typeof d.pricingResolved === 'object') ? d.pricingResolved : null
    if (priceValue > 0) return ((d.configValues && d.configValues.priceCurrency) || 'CNY') + ' ' + priceValue + ' / 张'
    if (!resolvedPricing) return '未配置单价'
    if (Number(resolvedPricing.perImage) > 0) return (resolvedPricing.currency || 'CNY') + ' ' + resolvedPricing.perImage + ' / 张'
    if (Array.isArray(resolvedPricing.outputByPixels) && resolvedPricing.outputByPixels.length) {
      const first = Number(resolvedPricing.outputByPixels[0].price) || 0
      return (resolvedPricing.currency || 'CNY') + ' ' + first + ' 起 / 张' + (Number(resolvedPricing.inputPerImage) > 0 ? ' + 参考图' : '')
    }
    return '未配置单价'
  }

  const accountsNode = h('section', { key: 'account-list', className: 'iwb-preset-section iwb-preset-accounts-list' }, [
    h('div', { key: 'head', className: 'iwb-preset-head' }, [
      h('div', { key: 't', className: 'iwb-preset-head-title' }, [h(Icon, { key: 'i', name: 'gear', size: 14 }), '供应商账号']),
      h('div', { key: 'new', className: 'iwb-preset-new' }, [
        providerList.length > 1 ? h('span', { key: 'l', className: 'iwb-foot-hint' }, '新增') : null,
        providerList.length > 1 ? h('select', {
          key: 'p', className: 'iwb-input small iwb-preset-provider-select', value: newProvider, 'aria-label': '新账号供应商',
          title: '新建供应商账号时使用的 Provider',
          onChange: function (e) { setNewProviderId(e.target.value) },
        }, providerList.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) })) : null,
        h('button', {
          key: 'add', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy,
          onClick: function () { ws.addAccount(newProvider) },
        }, '新建账号'),
      ]),
    ]),
    h('div', { key: 'list', className: 'iwb-preset-list iwb-preset-list-scroll' }, accounts.length ? accounts.map(function (a) {
      const selected = accountDraft && a.id === accountDraft.id
      const providerLabel = providerLabelOf(a.providerId)
      const name = String(a.name || '未命名账号')
      return h('div', {
        key: a.id,
        className: cx('iwb-preset-item', selected && 'active'),
        role: 'button', tabIndex: 0,
        onClick: function () { ws.selectAccount(a.id) },
        onKeyDown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ws.selectAccount(a.id) } },
      }, [
        h('div', { key: 'main', className: 'iwb-preset-item-main' }, [
          h('div', { key: 'name', className: 'iwb-preset-item-name' }, [
            h('span', { key: 't' }, name),
          ]),
          h('div', { key: 'meta', className: 'iwb-preset-item-meta' }, [
            (name.indexOf(providerLabel) >= 0 ? '' : providerLabel + ' · '),
            modelCountOf(a.id) + ' 个模型',
            ' · ' + (hasKeyOf(a) ? 'Key ' + (a.apiKey && a.apiKey.trim() ? '待保存' : (a.keyHint || '已保存')) : '未配置 Key'),
          ]),
        ]),
        h('div', { key: 'acts', className: 'iwb-preset-item-actions' }, [
          h('button', {
            key: 'del', type: 'button', className: 'iwb-btn tiny danger',
            title: modelCountOf(a.id) ? '删除账号及其下的模型' : '删除账号',
            disabled: !!ws.busy || accounts.length <= 1,
            onClick: function (ev) { ev.stopPropagation(); ws.removeAccount(a.id) },
          }, '删除'),
        ]),
      ])
    }) : [h('div', { key: 'empty', className: 'iwb-foot-note' }, '还没有供应商账号')]),
  ])

  const accountConfig = !accountDraft ? null : h('div', { key: 'account-config', className: 'iwb-preset-account-config' }, [
    h('div', { key: 'name-row', className: 'iwb-config-grid' }, [
      h(Field, { key: 'name', label: '账号名称', hint: '同供应商需要多个 Key 时建多个账号' },
        h('input', {
          type: 'text', className: 'iwb-input', value: accountDraft.name || '', placeholder: '例如 火山方舟',
          onChange: function (e) { ws.updateAccount('name', e.target.value) },
        })),
      h(Field, { key: 'provider', label: 'Provider', hint: '切换会重置该账号连接参数与模型能力覆盖' },
        h('select', {
          className: 'iwb-input', value: accountDraft.providerId || '', disabled: !!ws.busy,
          onChange: function (e) { ws.switchProvider(e.target.value) },
        }, providerList.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))),
    ]),
    h('label', { key: 'key-row', className: 'iwb-preset-key-field' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, 'API Key'),
      h('input', {
        key: 'i', type: 'password', autoComplete: 'off', className: 'iwb-input',
        value: accountDraft.apiKey || '', disabled: !!accountDraft.clearKey,
        placeholder: hasKeyOf(accountDraft) ? '留空保持不变' : ('输入 ' + (accountProvider ? (accountProvider.label || 'Provider') : 'Provider') + ' API Key'),
        onChange: function (e) { ws.updateAccount('apiKey', e.target.value) },
      }),
      h('span', { key: 'h', className: 'iwb-field-hint' }, accountDraft.keySource === 'dsh-credentials'
        ? 'DSH 凭据 ' + ((accountDraft.configValues && accountDraft.configValues.apiKeyEnv) || '') + '（' + (accountDraft.keyHint || '') + '），此账号下所有模型共用'
        : accountDraft.keySource === 'env'
          ? '环境变量 ' + ((accountDraft.configValues && accountDraft.configValues.apiKeyEnv) || '') + '（' + (accountDraft.keyHint || '') + '），此账号下所有模型共用'
          : (hasKeyOf(accountDraft) ? '已保存 ' + (accountDraft.keyHint || '') + '，留空保持不变；此账号下所有模型共用' : '填写对应服务商的 API Key，此账号下所有模型共用')),
      h('label', { key: 'clear', className: 'iwb-check-row' }, [
        h('input', {
          key: 'i', type: 'checkbox', checked: !!accountDraft.clearKey,
          onChange: function (e) { ws.updateAccount('clearKey', e.target.checked) },
        }),
        h('span', { key: 't' }, '清除该账号的 API Key'),
      ]),
    ]),
    h('div', { key: 'grid', className: 'iwb-config-grid iwb-config-grid-basic' }, basicAccountKeys.map(renderAccountField)),
    advancedAccountKeys.length ? h('details', { key: 'account-advanced', className: 'iwb-config-section' }, [
      h('summary', { key: 's' }, '高级连接设置'),
      h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, advancedAccountKeys.map(renderAccountField)),
    ]) : null,
  ])

  function renderModelEditor(d) {
    return h('div', { key: 'editor', className: 'iwb-preset-model-editor' }, [
      h('div', { key: 'head', className: 'iwb-preset-editor-head' }, [
        h('div', { key: 'title', className: 'iwb-preset-head-title' }, '编辑当前模型'),
      ]),
      h(Field, { key: 'name', label: '模型名称', hint: '显示在设置与生成确认中，例如「Seedream 5.5 主力」' },
        h('input', {
          type: 'text', className: 'iwb-input', value: d.name || '', placeholder: '例如 Seedream 5.5 主力',
          onChange: function (e) { ws.update('name', e.target.value) },
        })),
      h('div', { key: 'model-id', className: 'iwb-preset-field-wide' }, [renderModelField('model')]),
      h('details', { key: 'cap-expert', className: 'iwb-config-section' }, [
        h('summary', { key: 's' }, '高级设置（模型档案 / 价格覆盖 / 能力覆盖）'),
        h('div', { key: 'profileg', className: 'iwb-config-grid iwb-config-grid-inner', style: { marginTop: 10 } }, [
          ...(profiles.length ? [renderModelField('modelProfile')] : []),
          ...(priceModelKeys.length ? priceModelKeys.map(renderModelField) : []),
        ]),
        h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner', style: { marginTop: 10 } }, [
          renderCapabilityField('resolutions', '分辨率', '逗号分隔，例如 1K, 2K；只能缩小模型支持范围'),
          renderCapabilityField('aspects', '画幅', '逗号分隔，例如 1:1, 3:4, 16:9；只能缩小模型支持范围'),
          renderCapabilityField('outputFormats', '输出格式', '逗号分隔，例如 png, jpeg'),
          renderCapabilityField('backgrounds', '背景类型', '逗号分隔，例如 opaque, transparent, auto'),
          renderCapabilityField('maxRefs', '最大参考图数', '留空继承模型上限', 'number'),
          renderCapabilityField('maxImagesPerRequest', '单次请求张数', '留空继承模型上限', 'number'),
          h(Field, { key: 'supportsTransparent', label: '透明背景支持', hint: '可关闭模型透明能力；无法打开模型本身不支持的能力' },
            h('select', {
              className: 'iwb-input', value: capValue('supportsTransparent'),
              onChange: function (e) { updateCapability('supportsTransparent', e.target.value) },
            }, [
              h('option', { key: '', value: '' }, '继承模型档案'),
              h('option', { key: '1', value: '1' }, '支持透明背景'),
              h('option', { key: '0', value: '0' }, '不支持透明背景'),
            ])),
        ]),
      ]),
      h('div', { key: 'actions', className: 'iwb-preset-editor-actions' }, [
        h('label', { key: 'probe', className: 'iwb-check-row' }, [
          h('input', { key: 'i', type: 'checkbox', checked: !!d.probe, onChange: function (e) { ws.update('probe', e.target.checked) } }),
          h('span', { key: 't' }, '真实生成测试图（会计费）'),
        ]),
        h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy || ws.ready === false, onClick: function () { ws.testModel(!!d.probe) } }, ws.busy === 'test' ? '测试中…' : (d.probe ? '真实测试连接' : '校验配置')),
      ]),
    ])
  }

  const modelSection = h('section', { key: 'models', className: 'iwb-preset-models-section iwb-preset-models-list' }, [
    h('div', { key: 'head', className: 'iwb-preset-head' }, [
      h('div', { key: 't', className: 'iwb-preset-head-title' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 14 }),
        '模型',
        accountDraft ? h('span', { key: 'c', className: 'iwb-preset-count' }, accountModels.length + '') : null,
      ]),
      h('div', { key: 'new', className: 'iwb-preset-new' }, [
        h('button', {
          key: 'add', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy || !accountDraft,
          title: '在当前供应商账号下添加模型',
          onClick: function () { ws.addModel(accountDraft && accountDraft.id) },
        }, '新建模型'),
        h('button', { key: 'export', type: 'button', className: 'iwb-btn small', disabled: !models.length, title: '导出模型配置（不含 API Key）', onClick: exportPresets }, '导出'),
        h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy, title: '从 JSON 导入模型配置（不会覆盖现有模型）', onClick: function () { if (importRef.current) importRef.current.click() } }, '导入'),
        h('input', {
          key: 'import-file', ref: importRef, type: 'file', accept: '.json,application/json', style: { display: 'none' },
          onChange: function (e) { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) importPresetFile(file) },
        }),
      ]),
    ]),
    h('div', { key: 'list', className: 'iwb-preset-model-list' }, accountModels.length ? accountModels.map(function (d) {
      const selected = draft && d.id === draft.id && draftMatchesAccount
      const isDefault = ws.activePresetId === d.id
      return h('div', { key: d.id, className: cx('iwb-preset-model-card', selected && 'active') }, [
        h('div', {
          key: 'row', className: cx('iwb-preset-item iwb-preset-model-row', selected && 'active', isDefault && 'default'),
          role: 'button', tabIndex: 0,
          onClick: function () { ws.selectPreset(d.id) },
          onKeyDown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ws.selectPreset(d.id) } },
        }, [
          h('div', { key: 'main', className: 'iwb-preset-item-main' }, [
            h('div', { key: 'name', className: 'iwb-preset-item-name' }, [
              h('span', { key: 't' }, d.name || '未命名模型'),
              isDefault ? h('span', { key: 'd', className: 'iwb-pill ok' }, '默认') : null,
            ]),
            h('div', { key: 'meta', className: 'iwb-preset-item-meta' }, [
              d.configValues && d.configValues.model ? d.configValues.model : '未填 Model ID',
              ' · ' + priceSummaryOf(d),
            ]),
          ]),
          h('div', { key: 'acts', className: 'iwb-preset-item-actions' }, [
            !isDefault ? h('button', {
              key: 'def', type: 'button', className: 'iwb-btn tiny',
              title: '设为默认生图模型',
              onClick: function (ev) { ev.stopPropagation(); ws.setDefaultPreset(d.id) },
            }, '设为默认') : null,
            h('button', {
              key: 'dup', type: 'button', className: 'iwb-btn tiny', title: '复制模型配置（共用同一账号的 Key）',
              onClick: function (ev) { ev.stopPropagation(); ws.duplicatePreset(d.id) },
            }, '复制'),
            h('button', {
              key: 'del', type: 'button', className: 'iwb-btn tiny danger', title: models.length > 1 ? '删除模型' : '至少保留一个模型',
              disabled: models.length <= 1 || !!ws.busy,
              onClick: function (ev) { ev.stopPropagation(); ws.removePreset(d.id) },
            }, '删除'),
          ]),
        ]),
        selected ? renderModelEditor(d) : null,
      ])
    }) : [h('div', { key: 'empty', className: 'iwb-foot-note' }, accountDraft ? '该账号下还没有模型，点击「新建模型」开始' : '请先选择供应商账号')]),
  ])

  const workspace = !accountDraft
    ? h('section', { key: 'account-workspace', className: 'iwb-preset-section iwb-preset-account-workspace' }, [
      h('div', { key: 'empty', className: 'iwb-foot-note' }, '请先选择或新建一个供应商账号'),
    ])
    : h('section', { key: 'account-workspace', className: 'iwb-preset-section iwb-preset-account-workspace' }, [
      h('div', { key: 'head', className: 'iwb-preset-workspace-head' }, [
        h('div', { key: 'title', className: 'iwb-preset-workspace-title' }, [
          h('span', { key: 'k', className: 'iwb-preset-kicker' }, '当前供应商账号'),
          h('strong', { key: 'n' }, accountDraft.name || '未命名账号'),
          (function () {
            const pLabel = accountProvider ? (accountProvider.label || accountProvider.id) : (accountDraft.providerId || '')
            const aName = String(accountDraft.name || '')
            return aName.indexOf(pLabel) >= 0 ? null : h('span', { key: 'p', className: 'iwb-preset-workspace-provider' }, pLabel)
          })(),
        ]),
        h('span', { key: 'key', className: cx('iwb-preset-key-pill', !hasKeyOf(accountDraft) && 'warn') }, accountKeyText),
      ]),
      h('div', { key: 'account-summary', className: 'iwb-preset-account-summary' }, [
        h('span', { key: 'url', className: 'iwb-preset-account-url', title: (accountDraft.configValues && accountDraft.configValues.baseUrl) || '' },
          (accountDraft.configValues && accountDraft.configValues.baseUrl) || accountDraft.providerId || ''),
        h('button', {
          key: 'edit', type: 'button', className: 'iwb-btn tiny',
          onClick: function () { setAccountConfigOpen(function (v) { return !v }) },
        }, accountConfigOpen ? '收起连接配置' : '编辑连接配置'),
      ]),
      accountConfigOpen ? accountConfig : null,
      modelSection,
      h('div', { key: 'scope', className: 'iwb-storage-hint' }, '供应商 Key 在账号上一次填写，此账号下的模型共用；模型切换只改 Model ID / 档案。'
        + (ws.modelDirty ? '当前有未保存的修改。' : '')),
      ws.modelResult ? h('div', { key: 'res', className: cx('iwb-result-banner', ws.modelResult.ok ? 'ok' : 'bad') }, ws.modelResult.message || (ws.modelResult.ok ? '通过' : '未通过')) : null,
    ])

  return compact
    ? h('div', { key: 'model-presets', className: 'iwb-preset-panel compact' }, [accountsNode, workspace])
    : h('div', { key: 'model-presets', className: 'iwb-preset-panel' }, [accountsNode, workspace])
}

export { ModelPresetPanel }
