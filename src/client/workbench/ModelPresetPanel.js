// 生图模型设置：供应商账号（共享 Base URL / Key / 连接参数）+ 模型选项（Model ID / 档案 / 能力与价格）。
import { cx } from '../shared/api.js'
import { PROVIDER_FIELD_HINTS, PROVIDER_FIELD_LABELS, modelConfigPatch } from '../shared/config-model.js'
import { h, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'

const MODEL_KEYS = ['model', 'modelProfile', 'pricePerImage', 'priceCurrency']
const ACCOUNT_ORDER = ['baseUrl', 'apiKeyEnv', 'timeoutSec', 'downloadTimeoutSec', 'retry', 'concurrency']
const MODEL_ORDER = ['model', 'modelProfile', 'pricePerImage', 'priceCurrency']

function ModelPresetPanel(props) {
  const ws = props.ws
  const compact = props.compact === true
  const [newProviderId, setNewProviderId] = useState('')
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
  const primaryModelKeys = orderedModelKeys.filter(function (k) { return k !== 'pricePerImage' && k !== 'priceCurrency' })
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
  const modelAccount = draft ? accountById.get(draft.accountId) : null
  const modelKeyText = keyTextOf(modelAccount)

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
          className: 'iwb-input', value: value === undefined || value === null ? '' : String(value),
          onChange: function (e) { ws.updateConfigValue(key, e.target.value) },
        }, [
          h('option', { key: 'auto', value: '' }, '自动识别（按 Model ID）'),
        ].concat(profiles.map(function (p) {
          return h('option', { key: p.id, value: p.id }, p.label + (p.model ? ' · ' + p.model : ''))
        }))))
    }
    if (key === 'model' && profiles.length) {
      const modelIds = profiles.map(function (p) { return p.model }).filter(Boolean)
      const modelHint = '可从列表选择，也支持 ep-... 接入点' + (modelIds.length ? '；常用：' + modelIds.join(' / ') : '')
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
      return h('div', {
        key: a.id,
        className: cx('iwb-preset-item', selected && 'active'),
        role: 'button', tabIndex: 0,
        onClick: function () { ws.selectAccount(a.id) },
        onKeyDown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ws.selectAccount(a.id) } },
      }, [
        h('div', { key: 'main', className: 'iwb-preset-item-main' }, [
          h('div', { key: 'name', className: 'iwb-preset-item-name' }, [
            h('span', { key: 't' }, a.name || '未命名账号'),
          ]),
          h('div', { key: 'meta', className: 'iwb-preset-item-meta' }, [
            (String(a.name || '').indexOf(providerLabelOf(a.providerId)) >= 0 ? '' : providerLabelOf(a.providerId) + ' · '),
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

  const accountEditor = !accountDraft ? null : h('section', { key: 'account-editor', className: 'iwb-preset-section iwb-preset-account-editor' }, [
    h('div', { key: 'head', className: 'iwb-preset-editor-head' }, [
      h('div', { key: 'title', className: 'iwb-preset-head-title' }, '编辑供应商账号'),
      h('span', { key: 'key', className: cx('iwb-preset-key-pill', !hasKeyOf(accountDraft) && 'warn') }, accountKeyText),
    ]),
    h('div', { key: 'name-row', className: 'iwb-config-grid iwb-config-grid-basic' }, [
      h(Field, { key: 'name', label: '账号名称', hint: '例如「火山方舟 · 个人账号」；同供应商需要多个 Key 时可建多个账号' },
        h('input', {
          type: 'text', className: 'iwb-input', value: accountDraft.name || '', placeholder: '例如 火山方舟',
          onChange: function (e) { ws.updateAccount('name', e.target.value) },
        })),
      h(Field, { key: 'provider', label: '生图 Provider', hint: '切换 Provider 会重置该账号的连接参数与此账号下模型的能力覆盖' },
        h('select', {
          className: 'iwb-input', value: accountDraft.providerId || '', disabled: !!ws.busy,
          onChange: function (e) { ws.switchProvider(e.target.value) },
        }, providerList.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))),
    ]),
    h('div', { key: 'provider-card', className: 'iwb-provider-card' }, [
      h('div', { key: 'ic', className: 'iwb-provider-icon' }, h(Icon, { name: 'gear', size: 18 })),
      h('div', { key: 'tx' }, [
        h('div', { key: 't', className: 'iwb-provider-title' }, accountProvider ? (accountProvider.label || accountProvider.id) : (accountDraft.providerId || '')),
        h('div', { key: 'd', className: 'iwb-provider-desc' }, accountProvider ? (accountProvider.description || '通过统一 Provider 接口接入生图模型。') : ''),
      ]),
    ]),
    h('div', { key: 'grid', className: 'iwb-config-grid iwb-config-grid-basic' }, [
      h(Field, { key: 'key', label: 'API Key', hint: accountDraft.keySource === 'dsh-credentials'
        ? '当前使用 DSH 凭据存储 ' + ((accountDraft.configValues && accountDraft.configValues.apiKeyEnv) || '') + '（' + (accountDraft.keyHint || '') + '）；填写新 Key 会写入 DSH 凭据存储，此账号下所有模型共用'
        : accountDraft.keySource === 'env'
          ? '当前读取环境变量 ' + ((accountDraft.configValues && accountDraft.configValues.apiKeyEnv) || '') + '（' + (accountDraft.keyHint || '') + '）；填写 Key 会保存到 DSH 凭据存储或本地配置，此账号下所有模型共用'
          : (hasKeyOf(accountDraft) ? '已保存 ' + (accountDraft.keyHint || '') + '，留空保持不变；输入新 Key 会覆盖' : '填写对应服务商的 API Key，此账号下所有模型共用') },
        h('input', {
          type: 'password', autoComplete: 'off', className: 'iwb-input',
          value: accountDraft.apiKey || '', disabled: !!accountDraft.clearKey,
          placeholder: hasKeyOf(accountDraft) ? '留空保持不变' : ('输入 ' + (accountProvider ? (accountProvider.label || 'Provider') : 'Provider') + ' API Key'),
          onChange: function (e) { ws.updateAccount('apiKey', e.target.value) },
        })),
      h('label', { key: 'clear', className: 'iwb-check-row' }, [
        h('input', {
          key: 'i', type: 'checkbox', checked: !!accountDraft.clearKey,
          onChange: function (e) { ws.updateAccount('clearKey', e.target.checked) },
        }),
        h('span', { key: 't' }, '清除该账号的 API Key（影响此账号下所有模型）'),
      ]),
    ].concat(basicAccountKeys.map(renderAccountField))),
    advancedAccountKeys.length ? h('details', { key: 'account-advanced', className: 'iwb-config-section' }, [
      h('summary', { key: 's' }, '高级连接设置'),
      h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, advancedAccountKeys.map(renderAccountField)),
    ]) : null,
  ])

  const modelList = h('section', { key: 'model-list', className: 'iwb-preset-section iwb-preset-models-list' }, [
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
    h('div', { key: 'list', className: 'iwb-preset-list iwb-preset-list-scroll' }, accountModels.length ? accountModels.map(function (d) {
      const selected = draft && d.id === draft.id
      const isDefault = ws.activePresetId === d.id
      const modelAccount = accountById.get(d.accountId)
      return h('div', {
        key: d.id,
        className: cx('iwb-preset-item', selected && 'active', isDefault && 'default'),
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
            !hasKeyOf(modelAccount) ? ' · 未配置 Key' : '',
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
      ])
    }) : [h('div', { key: 'empty', className: 'iwb-foot-note' }, accountDraft ? '该账号下还没有模型，点击「新建模型」开始' : '还没有模型')]),
  ])

  const modelEditor = !draft || !draftMatchesAccount
    ? h('section', { key: 'model-editor', className: 'iwb-preset-section iwb-preset-model-editor' }, [
      h('div', { key: 'head', className: 'iwb-preset-editor-head' }, [
        h('div', { key: 'title', className: 'iwb-preset-head-title' }, '编辑模型'),
      ]),
      h('div', { key: 'empty', className: 'iwb-foot-note' }, accountDraft ? '请先选择或新建一个模型' : '请先选择供应商账号'),
    ])
    : h('section', { key: 'model-editor', className: 'iwb-preset-section iwb-preset-model-editor' }, [
    h('div', { key: 'head', className: 'iwb-preset-editor-head' }, [
      h('div', { key: 'title', className: 'iwb-preset-head-title' }, '编辑模型'),
      h('span', { key: 'key', className: cx('iwb-preset-key-pill', !hasKeyOf(modelAccount) && 'warn') }, modelKeyText),
    ]),
    h('div', { key: 'name-row', className: 'iwb-config-grid iwb-config-grid-basic' }, [
      h(Field, { key: 'name', label: '模型名称', hint: '显示在设置与生成确认中，例如「Seedream 5.5 主力」' },
        h('input', {
          type: 'text', className: 'iwb-input', value: draft.name || '', placeholder: '例如 Seedream 5.5 主力',
          onChange: function (e) { ws.update('name', e.target.value) },
        })),
      h(Field, { key: 'account', label: '所属供应商账号', hint: '模型共用该账号的 Base URL / Key / 连接参数' },
        h('select', {
          className: 'iwb-input', value: draft.accountId || '', disabled: !!ws.busy,
          onChange: function (e) {
            const next = accounts.find(function (a) { return a.id === e.target.value })
            if (next) ws.updateDraft({ accountId: next.id, providerId: next.providerId })
          },
        }, accounts.map(function (a) {
          const providerLabel = providerLabelOf(a.providerId)
          const label = String(a.name || a.providerId)
          return h('option', { key: a.id, value: a.id }, label + (label.indexOf(providerLabel) >= 0 ? '' : ' · ' + providerLabel))
        }))),
    ]),
    h('div', { key: 'grid', className: 'iwb-config-grid iwb-config-grid-basic' }, primaryModelKeys.map(renderModelField)),
    draft ? h('details', { key: 'cap-expert', className: 'iwb-config-section' }, [
      h('summary', { key: 's' }, '高级设置（价格覆盖 / 能力覆盖）'),
      priceModelKeys.length ? h('div', { key: 'priceg', className: 'iwb-config-grid iwb-config-grid-inner', style: { marginTop: 10 } }, priceModelKeys.map(renderModelField)) : null,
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
    ]) : null,
    h('div', { key: 'actions', className: 'iwb-preset-editor-actions' }, [
      h('label', { key: 'probe', className: 'iwb-check-row' }, [
        h('input', { key: 'i', type: 'checkbox', checked: !!draft.probe, onChange: function (e) { ws.update('probe', e.target.checked) } }),
        h('span', { key: 't' }, '真实生成测试图（会调用当前模型账号，会计费）'),
      ]),
      h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!ws.busy || ws.ready === false, onClick: function () { ws.testModel(!!draft.probe) } }, ws.busy === 'test' ? '测试中…' : (draft.probe ? '真实测试连接' : '校验配置')),
    ]),
    h('div', { key: 'scope', className: 'iwb-storage-hint' }, '供应商 Key 在账号上一次填写，此账号下的模型共用；模型切换只改 Model ID / 档案。'
      + (ws.modelDirty ? '当前有未保存的修改。' : '')),
    ws.modelResult ? h('div', { key: 'res', className: cx('iwb-result-banner', ws.modelResult.ok ? 'ok' : 'bad') }, ws.modelResult.message || (ws.modelResult.ok ? '通过' : '未通过')) : null,
  ])

  return compact
    ? h('div', { key: 'model-presets', className: 'iwb-preset-panel compact' }, [accountsNode, accountEditor, modelList, modelEditor])
    : h('div', { key: 'model-presets', className: 'iwb-preset-panel' }, [accountsNode, accountEditor, modelList, modelEditor])
}

export { ModelPresetPanel }
