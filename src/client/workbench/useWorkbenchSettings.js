// 图片工作台设置共享逻辑：模型配置 / 存储位置 / 备份 / 清理。
// ConfigModal 与 ImageWorkbenchSettings 共用，避免两处设置入口行为分叉。
// 保存按作用域拆分：模型预设 + 默认生成参数（saveModel）、自动整理（saveAutomation）、存储位置（saveStorage）；
// 各作用域互不覆盖对方的未保存修改，读取失败时禁止保存。
import { apiGet, apiPost } from '../shared/api.js'
import { API } from '../shared/constants.js'
import {
  accountConfigPatch, accountDraftConfig, automationPatch, automationSettingsSnapshot, formatBytes,
  generationDefaultsPatch, modelConfigPatch, modelDraftConfig, modelSettingsSnapshot, modelTestPayload,
  newAccountDraft, newModelDraft, storageSettingsSnapshot, storageToDraft,
} from '../shared/config-model.js'
import { useCallback, useEffect, useRef, useState } from '../shared/react.js'

export function dataWarningsOf(state) {
  const out = []
  if (state && typeof state.projectsWarning === 'string' && state.projectsWarning.trim()) out.push(state.projectsWarning.trim())
  if (state && typeof state.templatesWarning === 'string' && state.templatesWarning.trim()) out.push(state.templatesWarning.trim())
  if (state && typeof state.projectTemplatesWarning === 'string' && state.projectTemplatesWarning.trim()) out.push(state.projectTemplatesWarning.trim())
  if (state && typeof state.preferencesWarning === 'string' && state.preferencesWarning.trim()) out.push(state.preferencesWarning.trim())
  return out
}

export function useWorkbenchSettings(options = {}) {
  const active = options.active !== false
  const toast = typeof options.toast === 'function' ? options.toast : null
  const onSaved = options.onSaved
  const onStorageSaved = options.onStorageSaved
  const [config, setConfig] = useState(null)
  const [providers, setProviders] = useState([])
  const providersRef = useRef([])
  const [accountDrafts, setAccountDrafts] = useState([])
  const accountDraftsRef = useRef([])
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [presetDrafts, setPresetDrafts] = useState([])
  const presetDraftsRef = useRef([])
  const [selectedPresetId, setSelectedPresetId] = useState('')
  const [activePresetId, setActivePresetId] = useState('')
  const [storageDraft, setStorageDraft] = useState(null)
  const [stats, setStats] = useState(null)
  const [stateData, setStateData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [configWarning, setConfigWarning] = useState('')
  const [modelResult, setModelResult] = useState(null)
  const [automationResult, setAutomationResult] = useState(null)
  const [storageResult, setStorageResult] = useState(null)
  const [baseline, setBaseline] = useState({ model: '', automation: '', storage: '' })
  const [busy, setBusy] = useState('')
  const [cleanupArmed, setCleanupArmed] = useState(false)
  const [historyDays, setHistoryDays] = useState('')
  const [tasksDays, setTasksDays] = useState('')
  const [retentionArmed, setRetentionArmedState] = useState(false)
  const aliveRef = useRef(true)

  useEffect(function () {
    aliveRef.current = true
    return function () { aliveRef.current = false }
  }, [])

  const setRetentionArmed = useCallback(function (value) {
    setRetentionArmedState(value)
  }, [])

  useEffect(function () {
    presetDraftsRef.current = presetDrafts
  }, [presetDrafts])

  useEffect(function () {
    accountDraftsRef.current = accountDrafts
  }, [accountDrafts])

  const applyConfigResponse = useCallback(function (r, keepId) {
    const list = Array.isArray(r && r.providers) && r.providers.length ? r.providers : providersRef.current
    providersRef.current = list
    const cfg = (r && r.config) || {}
    setConfigWarning(r && typeof r.configWarning === 'string' ? r.configWarning : '')
    const descOf = function (providerId) { return list.find(function (p) { return p && p.id === providerId }) || null }
    const accounts = (Array.isArray(cfg.accounts) ? cfg.accounts : []).map(function (a) {
      return accountDraftConfig(cfg, a, descOf(a.providerId))
    })
    const accountById = new Map(accounts.map(function (a) { return [a.id, a] }))
    const drafts = (Array.isArray(cfg.presets) ? cfg.presets : []).map(function (p) {
      const account = accountById.get(p.accountId) || accounts[0] || null
      return modelDraftConfig(cfg, p, descOf(p.providerId), account)
    })
    const fallbackId = drafts[0] ? drafts[0].id : ''
    const activeId = cfg.activePresetId && drafts.some(function (d) { return d.id === cfg.activePresetId }) ? cfg.activePresetId : fallbackId
    const nextSelected = keepId && drafts.some(function (d) { return d.id === keepId }) ? keepId : activeId
    const baseDraft = drafts.find(function (d) { return d.id === nextSelected }) || drafts[0] || null
    const baseAccount = accounts.find(function (a) { return baseDraft && a.id === baseDraft.accountId }) || accounts[0] || null
    presetDraftsRef.current = drafts
    accountDraftsRef.current = accounts
    setConfig(cfg)
    setProviders(list)
    setPresetDrafts(drafts)
    setAccountDrafts(accounts)
    setActivePresetId(activeId)
    setSelectedPresetId(nextSelected)
    setSelectedAccountId(baseAccount ? baseAccount.id : '')
    setBaseline(function (prev) {
      return Object.assign({}, prev, {
        model: modelSettingsSnapshot(drafts, activeId, baseDraft, accounts),
        automation: automationSettingsSnapshot(baseDraft),
      })
    })
  }, [])

  const load = useCallback(function () {
    setLoading(true)
    setError('')
    return Promise.all([
      apiGet('/config'),
      apiGet('/storage'),
      apiGet('/state'),
    ]).then(function (arr) {
      if (!aliveRef.current) return
      applyConfigResponse(arr[0], null)
      const st = arr[1] || {}
      const nextStorage = storageToDraft(st.storage, st.stats)
      setStorageDraft(nextStorage)
      setStats(st.stats || null)
      setStateData(arr[2] || null)
      setBaseline(function (prev) { return Object.assign({}, prev, { storage: storageSettingsSnapshot(nextStorage) }) })
    }).catch(function (e) {
      if (!aliveRef.current) return
      setError(String((e && e.message) || e))
    }).finally(function () {
      if (aliveRef.current) setLoading(false)
    })
  }, [applyConfigResponse])

  useEffect(function () {
    if (!active) return
    setModelResult(null)
    setAutomationResult(null)
    setStorageResult(null)
    setCleanupArmed(false)
    setRetentionArmed(false)
    load()
  }, [active, load, setRetentionArmed])

  const draft = presetDrafts.find(function (d) { return d.id === selectedPresetId }) || presetDrafts[0] || null
  const accountDraft = accountDrafts.find(function (a) { return a.id === selectedAccountId })
    || accountDrafts.find(function (a) { return draft && a.id === draft.accountId })
    || accountDrafts[0] || null
  const currentProvider = (providers || []).find(function (p) { return p && p.id === (draft && draft.providerId) }) || {
    id: draft && draft.providerId ? draft.providerId : '',
    label: draft && draft.providerId ? draft.providerId : 'Provider',
    description: '',
    capabilities: {},
    defaults: {},
    limits: {},
  }
  const providerDefaults = (currentProvider && currentProvider.defaults) || {}
  const configKeys = Object.keys(providerDefaults).filter(function (k) { return k !== 'apiKey' && k !== 'apiKeyEnv' })
  const desc = (providers || []).find(function (p) { return p && p.id === (draft && draft.providerId) }) || null
  const defs = (desc && desc.defaults) || {}
  const DEFAULT_KEYS = [
    'resolution', 'aspect', 'outputFormat', 'background', 'watermark', 'promptMaxChars', 'compactPrompt',
    'agentConfirmBeforeGenerate', 'autoReviewAfterGenerate', 'autoOrganizeAfterGenerate', 'autoOrganizeTag',
    'autoOrganizeDuplicate', 'autoOrganizeThumbnail', 'autoOrganizeFavorite', 'autoOrganizeFavoriteScore',
    'autoOrganizeProject', 'autoOrganizeFinal', 'autoOrganizeLibrary', 'autoOrganizeLibraryCategory', 'safetyIdentifier',
  ]

  // 读取失败 / 读取中禁止保存：避免用旧草稿或空草稿覆盖本机现有配置。
  const ready = !loading && !error && !!draft && !!accountDraft
  const modelDirty = !!draft && modelSettingsSnapshot(presetDrafts, activePresetId, draft, accountDrafts) !== baseline.model
  const automationDirty = !!draft && automationSettingsSnapshot(draft) !== baseline.automation
  const storageDirty = !!storageDraft && storageSettingsSnapshot(storageDraft) !== baseline.storage
  const dirty = modelDirty || automationDirty || storageDirty

  function applySharedDefaults(patch) {
    const base = presetDraftsRef.current && presetDraftsRef.current.length ? presetDraftsRef.current : []
    const next = base.map(function (d) { return Object.assign({}, d, patch) })
    presetDraftsRef.current = next
    setPresetDrafts(next)
  }

  function blockedMessage() {
    return error
      ? ('配置读取失败，已禁止保存以免覆盖现有设置：' + error)
      : '配置仍在读取中，请稍后再保存'
  }

  function descOf(providerId) {
    return (providersRef.current || []).find(function (p) { return p && p.id === providerId }) || null
  }

  function update(key, value) {
    if (!draft) return
    if (DEFAULT_KEYS.indexOf(key) >= 0) {
      setPresetDrafts(function (prev) {
        return prev.map(function (d) { return Object.assign({}, d, { [key]: value }) })
      })
    } else {
      setPresetDrafts(function (prev) {
        return prev.map(function (d) { return d.id === draft.id ? Object.assign({}, d, { [key]: value }) : d })
      })
    }
  }

  function updateDraft(patch) {
    if (!draft) return
    const shared = {}
    const own = {}
    Object.keys(patch || {}).forEach(function (key) {
      if (DEFAULT_KEYS.indexOf(key) >= 0) shared[key] = patch[key]
      else own[key] = patch[key]
    })
    setPresetDrafts(function (prev) {
      return prev.map(function (d) {
        if (d.id === draft.id) return Object.assign({}, d, shared, own)
        return Object.keys(shared).length ? Object.assign({}, d, shared) : d
      })
    })
  }

  function updateConfigValue(key, value) {
    if (!draft) return
    const values = Object.assign({}, draft.configValues || {}, { [key]: value })
    updateDraft({ configValues: values })
  }

  function updateAccount(key, value) {
    if (!accountDraft) return
    setAccountDrafts(function (prev) {
      return prev.map(function (a) { return a.id === accountDraft.id ? Object.assign({}, a, { [key]: value }) : a })
    })
  }

  function updateAccountDraft(patch) {
    if (!accountDraft) return
    setAccountDrafts(function (prev) {
      return prev.map(function (a) { return a.id === accountDraft.id ? Object.assign({}, a, patch) : a })
    })
  }

  function updateAccountConfigValue(key, value) {
    if (!accountDraft) return
    const values = Object.assign({}, accountDraft.configValues || {}, { [key]: value })
    updateAccountDraft({ configValues: values })
  }

  function selectPreset(id) {
    const model = presetDrafts.find(function (d) { return d.id === id })
    if (model && model.accountId) setSelectedAccountId(model.accountId)
    if (!id) return
    setSelectedPresetId(id)
    setModelResult(null)
  }

  function selectAccount(id) {
    if (!id) return
    setSelectedAccountId(id)
    const models = presetDrafts.filter(function (d) { return d.accountId === id })
    if (models.length && !models.some(function (d) { return d.id === selectedPresetId })) {
      setSelectedPresetId(models[0].id)
    }
    setModelResult(null)
  }

  function splitProviderDefaults(descCurrent, includeModel) {
    const defs = (descCurrent && descCurrent.defaults) || {}
    const modelKeys = ['model', 'modelProfile', 'pricePerImage', 'priceCurrency']
    const out = {}
    Object.keys(defs).forEach(function (key) {
      if (key === 'apiKey') return
      if (modelKeys.indexOf(key) >= 0 === includeModel) out[key] = defs[key]
    })
    return out
  }

  function switchProvider(providerId) {
    if (!accountDraft || !providerId || accountDraft.providerId === providerId) return
    const nextDesc = descOf(providerId)
    if (!nextDesc) return
    const accountValues = splitProviderDefaults(nextDesc, false)
    if (Object.hasOwn(nextDesc.defaults || {}, 'apiKeyEnv')) accountValues.apiKeyEnv = accountValues.apiKeyEnv || ''
    const modelValues = splitProviderDefaults(nextDesc, true)
    const accountId = accountDraft.id
    setAccountDrafts(function (prev) {
      return prev.map(function (a) {
        if (a.id !== accountId) return a
        return Object.assign({}, a, {
          providerId: providerId,
          configValues: accountValues,
          apiKey: '',
          hasKey: false,
          keySource: 'none',
          keyHint: '',
          clearKey: false,
        })
      })
    })
    setPresetDrafts(function (prev) {
      return prev.map(function (d) {
        if (d.accountId !== accountId) return d
        return Object.assign({}, d, {
          providerId: providerId,
          configValues: Object.assign({}, modelValues),
          hasKey: false,
          keySource: 'none',
          keyHint: '',
          capabilitiesResolved: nextDesc.capabilities || {},
          pricingResolved: null,
          capabilityOverrides: {
            resolutions: '', aspects: '', outputFormats: '', backgrounds: '',
            supportsTransparent: '', maxRefs: '', maxImagesPerRequest: '',
          },
        })
      })
    })
    setModelResult(null)
  }

  function addAccount(providerId) {
    const pid = providerId || (providersRef.current[0] && providersRef.current[0].id) || 'ark-seedream'
    const descNew = descOf(pid)
    const id = 'account-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
    const next = newAccountDraft(id, pid, descNew)
    setAccountDrafts(function (prev) { return prev.concat([next]) })
    setSelectedAccountId(id)
    setModelResult(null)
  }

  function removeAccount(id) {
    if (!id) return
    const target = accountDrafts.find(function (a) { return a.id === id })
    if (!target) return
    const remainingModels = presetDrafts.filter(function (d) { return d.accountId !== id })
    if (!remainingModels.length) {
      setModelResult({ ok: false, message: '至少保留一个模型，不能删除该账号下的全部模型' })
      return
    }
    const nextAccounts = accountDrafts.filter(function (a) { return a.id !== id })
    setAccountDrafts(nextAccounts)
    setPresetDrafts(remainingModels)
    if (selectedAccountId === id) setSelectedAccountId(nextAccounts[0] ? nextAccounts[0].id : '')
    if (selectedPresetId && !remainingModels.some(function (d) { return d.id === selectedPresetId })) {
      setSelectedPresetId(remainingModels[0].id)
    }
    if (activePresetId && !remainingModels.some(function (d) { return d.id === activePresetId })) {
      setActivePresetId(remainingModels[0].id)
    }
    setModelResult(null)
  }

  function addModel(accountId) {
    const account = accountDrafts.find(function (a) { return a.id === accountId })
      || accountDrafts.find(function (a) { return a.id === selectedAccountId })
      || accountDrafts[0]
    if (!account) {
      setModelResult({ ok: false, message: '请先添加供应商账号' })
      return
    }
    const descNew = descOf(account.providerId)
    const id = 'preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
    const next = newModelDraft(id, account, descNew, config)
    setPresetDrafts(function (prev) { return prev.concat([next]) })
    setSelectedPresetId(id)
    setSelectedAccountId(account.id)
    setModelResult(null)
  }

  function duplicatePreset(id) {
    const src = presetDrafts.find(function (d) { return d.id === id })
    if (!src) return
    const newId = 'preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
    const copy = Object.assign({}, src, {
      id: newId,
      name: (src.name || '模型') + ' 副本',
      apiKey: '',
      clearKey: false,
      probe: false,
    })
    setPresetDrafts(function (prev) { return prev.concat([copy]) })
    setSelectedPresetId(newId)
    if (src.accountId) setSelectedAccountId(src.accountId)
    setModelResult(null)
  }

  function removePreset(id) {
    if (!id) return
    if (presetDrafts.length <= 1) {
      setModelResult({ ok: false, message: '至少保留一个模型' })
      return
    }
    const next = presetDrafts.filter(function (d) { return d.id !== id })
    setPresetDrafts(next)
    if (selectedPresetId === id) setSelectedPresetId(next[0] ? next[0].id : '')
    if (activePresetId === id) setActivePresetId(next[0] ? next[0].id : '')
    setModelResult(null)
  }

  function addPreset(providerId) {
    const account = accountDrafts.find(function (a) { return a.providerId === providerId })
      || accountDrafts.find(function (a) { return a.id === selectedAccountId })
      || accountDrafts[0]
    addModel(account ? account.id : '')
  }

  function setDefaultPreset(id) {
    if (!id) return
    setActivePresetId(id)
    setModelResult({ ok: true, message: '已设为默认模型，点击「保存修改」后生效' })
  }

  function importPresets(rawPresets) {
    const list = Array.isArray(rawPresets) ? rawPresets : []
    if (!list.length) {
      setModelResult({ ok: false, message: '导入文件中没有模型预设' })
      return 0
    }
    const currentModels = (presetDraftsRef.current && presetDraftsRef.current.length ? presetDraftsRef.current : presetDrafts).slice()
    const currentAccounts = (accountDraftsRef.current && accountDraftsRef.current.length ? accountDraftsRef.current : accountDrafts).slice()
    const usedIds = new Set(currentModels.map(function (d) { return d.id }))
    const usedNames = new Set(currentModels.map(function (d) { return d.name }))
    const added = []
    list.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return
      const pid = typeof raw.providerId === 'string' ? raw.providerId : ''
      const pdesc = descOf(pid)
      if (!pdesc) return
      let account = raw.accountId ? currentAccounts.find(function (a) { return a.id === raw.accountId }) : null
      if (!account) account = currentAccounts.find(function (a) { return a.providerId === pid }) || null
      if (!account) {
        const accountId = 'account-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
        account = accountDraftConfig(config, Object.assign({}, raw, { id: accountId, name: (pdesc.label || pid) + ' 账号', providerId: pid, hasKey: false }), pdesc)
        currentAccounts.push(account)
      }
      let id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(raw.id) && !usedIds.has(raw.id)
        ? raw.id
        : ('preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7))
      while (usedIds.has(id)) id = 'preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
      usedIds.add(id)
      const baseName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : ((pdesc.label || pid) + ' 模型')
      let name = baseName
      let suffix = 1
      while (usedNames.has(name)) {
        suffix += 1
        name = suffix === 2 ? baseName + '（导入）' : baseName + '（导入 ' + suffix + '）'
      }
      usedNames.add(name)
      const draft = modelDraftConfig(config, Object.assign({}, raw, { id: id, name: name, accountId: account.id, providerId: pid, hasKey: !!account.hasKey, keySource: account.keySource, keyHint: account.keyHint }), pdesc, account)
      draft.apiKey = ''
      draft.clearKey = false
      added.push(draft)
    })
    if (!added.length) {
      setModelResult({ ok: false, message: '没有可导入的模型（Provider 不存在或文件格式无效）' })
      return 0
    }
    const nextModels = currentModels.concat(added)
    presetDraftsRef.current = nextModels
    accountDraftsRef.current = currentAccounts
    setPresetDrafts(nextModels)
    setAccountDrafts(currentAccounts)
    setSelectedPresetId(added[0].id)
    setSelectedAccountId(added[0].accountId || '')
    setModelResult({ ok: true, message: '已导入 ' + added.length + ' 个模型，请检查后保存模型配置' })
    return added.length
  }

  async function saveModel() {
    if (!draft || busy) return false
    if (!ready) {
      setModelResult({ ok: false, message: blockedMessage() })
      return false
    }
    setBusy('model')
    setModelResult(null)
    // 自动整理属于独立作用域：保存模型时保留本地未保存的自动整理修改，不随模型保存一起落盘。
    const keepAutomation = automationDirty
    const localAutomation = automationPatch(draft)
    try {
      const list = presetDraftsRef.current && presetDraftsRef.current.length ? presetDraftsRef.current : presetDrafts
      const accounts = accountDraftsRef.current && accountDraftsRef.current.length ? accountDraftsRef.current : accountDrafts
      const ids = new Set(list.map(function (d) { return d.id }))
      const accountIds = new Set(accounts.map(function (a) { return a.id }))
      const removePresetIds = ((config && config.presets) || []).map(function (p) { return p.id }).filter(function (id) { return !ids.has(id) })
      const removeAccountIds = ((config && config.accounts) || []).map(function (a) { return a.id }).filter(function (id) { return !accountIds.has(id) })
      const payload = {
        activePresetId: activePresetId && ids.has(activePresetId) ? activePresetId : (list[0] ? list[0].id : ''),
        accounts: accounts.map(function (a) { return accountConfigPatch(a, descOf(a.providerId)) }),
        removeAccountIds: removeAccountIds,
        presets: list.map(function (d) { return modelConfigPatch(d, descOf(d.providerId)) }),
        removePresetIds: removePresetIds,
        defaults: generationDefaultsPatch(draft),
      }
      const r = await apiPost('/config', payload)
      applyConfigResponse(r, selectedPresetId || activePresetId)
      if (keepAutomation) applySharedDefaults(localAutomation)
      setModelResult({ ok: true, message: '供应商账号、模型与默认生成参数已保存' })
      if (onSaved && r && r.config) onSaved(r.config)
      if (toast) toast('供应商账号、模型与默认生成参数已保存', 'success')
      return true
    } catch (e) {
      setModelResult({ ok: false, message: String((e && e.message) || e) })
      return false
    } finally { setBusy('') }
  }

  async function saveAutomation() {
    if (!draft || busy) return false
    if (!ready) {
      setAutomationResult({ ok: false, message: blockedMessage() })
      return false
    }
    setBusy('automation')
    setAutomationResult(null)
    // 只保存自动整理字段；模型 / 默认生成参数的未保存修改保持原样，不被这次保存冲掉。
    const keepModel = modelDirty
    const localDrafts = presetDraftsRef.current && presetDraftsRef.current.length ? presetDraftsRef.current : presetDrafts
    const localAccounts = accountDraftsRef.current && accountDraftsRef.current.length ? accountDraftsRef.current : accountDrafts
    const localActiveId = activePresetId
    const localSelectedPreset = selectedPresetId
    const localSelectedAccount = selectedAccountId
    try {
      const r = await apiPost('/config', { defaults: automationPatch(draft) })
      applyConfigResponse(r, selectedPresetId || activePresetId)
      if (keepModel) {
        presetDraftsRef.current = localDrafts
        setPresetDrafts(localDrafts)
        accountDraftsRef.current = localAccounts
        setAccountDrafts(localAccounts)
        setActivePresetId(localActiveId)
        setSelectedPresetId(localSelectedPreset)
        setSelectedAccountId(localSelectedAccount)
      }
      setAutomationResult({ ok: true, message: '自动整理设置已保存' })
      if (onSaved && r && r.config) onSaved(r.config)
      if (toast) toast('自动整理设置已保存', 'success')
      return true
    } catch (e) {
      setAutomationResult({ ok: false, message: String((e && e.message) || e) })
      return false
    } finally { setBusy('') }
  }

  /** 统一保存：按作用域顺序提交模型/默认参数与自动整理，只提交有改动的部分。 */
  async function saveAll() {
    if (busy || !ready) return false
    const wantModel = modelDirty
    const wantAutomation = automationDirty
    if (!wantModel && !wantAutomation) return true
    let ok = true
    if (wantModel) ok = await saveModel()
    if (wantAutomation && (ok || !wantModel)) {
      const automationOk = await saveAutomation()
      if (!automationOk) ok = false
    }
    return ok
  }

  async function testModel(probe) {
    if (!draft || busy) return
    if (!ready) {
      setModelResult({ ok: false, message: blockedMessage() })
      return
    }
    setBusy('test')
    setModelResult(null)
    try {
      const r = await apiPost('/config/test', modelTestPayload(accountDraft, Object.assign({}, draft, { probe: !!probe }), desc))
      setModelResult(r)
    } catch (e) {
      setModelResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  function updateStorage(key, value) {
    setStorageDraft(function (prev) { return prev ? Object.assign({}, prev, { [key]: value }) : prev })
  }

  function resetStorageDefaults() {
    setStorageDraft(function (prev) {
      if (!prev) return prev
      return Object.assign({}, prev, { root: prev.defaultRoot || '', libraryDir: '', outputsDir: '' })
    })
    setStorageResult(null)
  }

  async function saveStorage() {
    if (!storageDraft || busy || !storageDraft.current || !storageDraft.current.controllable) return
    if (!ready) {
      setStorageResult({ ok: false, message: blockedMessage() })
      return
    }
    setBusy('storage')
    setStorageResult(null)
    try {
      const r = await apiPost('/storage', {
        root: storageDraft.root,
        libraryDir: storageDraft.libraryDir,
        outputsDir: storageDraft.outputsDir,
        migrate: !!storageDraft.migrate,
      })
      const nextStorage = storageToDraft(r && r.storage, r && r.stats)
      setStorageDraft(nextStorage)
      setStats((r && r.stats) || stats)
      setBaseline(function (prev) { return Object.assign({}, prev, { storage: storageSettingsSnapshot(nextStorage) }) })
      setCleanupArmed(false)
      const migrated = (r && Array.isArray(r.migrated)) ? r.migrated.length : 0
      const warns = (r && Array.isArray(r.warnings) && r.warnings.length) ? ('；警告：' + r.warnings.join('；')) : ''
      setStorageResult({ ok: true, message: (migrated > 0 ? ('存储位置已更新，已安全迁移 ' + migrated + ' 项数据') : '存储位置已更新') + warns })
      try {
        const fresh = await apiGet('/config')
        if (fresh && fresh.config) {
          // 存储切换后重新读取配置，但保留本作用域之外尚未保存的模型 / 自动整理修改。
          const keepModelEdits = modelDirty
          const keepAutomationEdits = automationDirty
          const localDrafts = presetDraftsRef.current && presetDraftsRef.current.length ? presetDraftsRef.current : presetDrafts
          const localAccounts = accountDraftsRef.current && accountDraftsRef.current.length ? accountDraftsRef.current : accountDrafts
          const localActiveId = activePresetId
          const localSelectedPreset = selectedPresetId
          const localSelectedAccount = selectedAccountId
          const localAutomation = automationPatch(draft)
          applyConfigResponse(fresh, selectedPresetId || null)
          if (keepModelEdits) {
            presetDraftsRef.current = localDrafts
            setPresetDrafts(localDrafts)
            accountDraftsRef.current = localAccounts
            setAccountDrafts(localAccounts)
            setActivePresetId(localActiveId)
            setSelectedPresetId(localSelectedPreset)
            setSelectedAccountId(localSelectedAccount)
          } else if (keepAutomationEdits) {
            applySharedDefaults(localAutomation)
          }
        }
      } catch { /* 存储已切换；配置读取失败不阻塞提示 */ }
      if (onStorageSaved) onStorageSaved(r)
      if (toast) toast('存储位置已更新', 'success')
    } catch (e) {
      setStorageResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function runCleanup(mode, extra) {
    if (busy) return
    const nextBusy = extra && (extra.historyDays || extra.tasksDays) ? 'retention' : mode
    setBusy(nextBusy)
    setStorageResult(null)
    try {
      const r = await apiPost('/maintenance/cleanup', Object.assign({ mode: mode }, extra || {}))
      setStorageDraft(function (prev) { return prev ? Object.assign({}, prev, { stats: (r && r.stats) || prev.stats }) : prev })
      setStats((r && r.stats) || stats)
      const removed = (r && r.removedEntries) || 0
      const freed = (r && r.freedBytes) || 0
      const retention = (r && r.retention) || {}
      const historyPruned = retention.history && retention.history.pruned ? retention.history.pruned : 0
      const taskPruned = retention.tasks && retention.tasks.pruned ? retention.tasks.pruned : 0
      const retentionNote = (historyPruned || taskPruned)
        ? '；旧历史 ' + historyPruned + ' 条，旧任务 ' + taskPruned + ' 条'
        : ''
      const message = (mode === 'all' ? '已清空回收站' : '已清理过期文件') + '：移除 ' + removed + ' 项，释放 ' + formatBytes(freed) + retentionNote
      setStorageResult({ ok: true, message })
      if (toast) toast(mode === 'all' ? '回收站已清空' : '过期文件已清理', 'success')
      return { ok: true, message, raw: r }
    } catch (e) {
      const message = '清理失败：' + String((e && e.message) || e)
      setStorageResult({ ok: false, message })
      return { ok: false, message }
    } finally { setBusy('') }
  }

  async function runRetentionCleanup() {
    if (busy) return
    const hd = Number(historyDays)
    const td = Number(tasksDays)
    const hasHistory = Number.isFinite(hd) && hd > 0
    const hasTasks = Number.isFinite(td) && td > 0
    if (!hasHistory && !hasTasks) {
      setStorageResult({ ok: false, message: '请至少填写一个大于 0 的保留天数' })
      return
    }
    if (!retentionArmed) {
      setRetentionArmed(true)
      return
    }
    setRetentionArmed(false)
    return runCleanup('expired', {
      historyDays: hasHistory ? hd : undefined,
      tasksDays: hasTasks ? td : undefined,
    })
  }

  async function importBackupFile(file) {
    if (!file || busy) return
    if (file.size > 256 * 1024 * 1024) {
      setStorageResult({ ok: false, message: '备份文件不能超过 256MB' })
      return
    }
    setBusy('import')
    setStorageResult(null)
    try {
      const res = await fetch(API + '/backup/import', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/zip' },
        body: file,
      })
      let data = null
      try { data = await res.json() } catch (e) { data = null }
      if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status))
      if (data && data.stats) {
        setStats(data.stats)
        setStorageDraft(function (prev) { return prev ? Object.assign({}, prev, { stats: data.stats }) : prev })
      }
      if (data && data.config && Array.isArray(data.providers)) applyConfigResponse({ config: data.config, providers: data.providers }, null)
      setStorageResult({
        ok: true,
        message: '备份导入完成：角色 ' + (data.rolesImported || 0) + ' 个，素材 ' + (data.libraryImported || 0) + ' 个'
          + (data.outputsImported ? '；图片 ' + data.outputsImported + ' 张' : '')
          + (data.historyImported ? '；历史 ' + data.historyImported + ' 条' : '')
          + (data.tasksImported ? '；任务 ' + data.tasksImported + ' 条' : '')
          + (data.configImported ? '；配置已恢复（已有 API Key 保持不变）' : ''),
      })
      if (toast) toast('备份已导入', 'success')
      if (onStorageSaved) onStorageSaved(data)
    } catch (e) {
      setStorageResult({ ok: false, message: '导入备份失败：' + String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function exportBackup(full) {
    if (busy) return
    setBusy('backup')
    setStorageResult(null)
    try {
      const res = await fetch(API + '/backup/export' + (full ? '?full=1' : ''), { credentials: 'same-origin' })
      if (!res.ok) {
        let message = 'HTTP ' + res.status
        try {
          const data = await res.json()
          if (data && data.error) message = data.error
        } catch (e) { /* ignore */ }
        throw new Error(message)
      }
      const blob = await res.blob()
      const disp = res.headers.get('content-disposition') || ''
      const match = /filename="([^"]+)"/.exec(disp)
      const filename = match ? match[1] : ('dsh-image-workbench-backup-' + Date.now() + '.zip')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(function () { try { URL.revokeObjectURL(url) } catch (e) { /* ignore */ } }, 10000)
      setStorageResult({ ok: true, message: (full ? '完整备份' : '备份') + '已导出：' + filename + '（' + formatBytes(blob.size) + '）' })
    } catch (e) {
      setStorageResult({ ok: false, message: '导出备份失败：' + String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  return {
    config, providers, accountDrafts, selectedAccountId, accountDraft, presetDrafts, selectedPresetId, activePresetId, draft, storageDraft, stats, stateData,
    loading, error, configWarning, dataWarnings: dataWarningsOf(stateData),
    ready, dirty, modelDirty, automationDirty, storageDirty,
    modelResult, automationResult, storageResult, setModelResult, setAutomationResult, setStorageResult,
    busy,
    saving: busy === 'model',
    testing: busy === 'test',
    storageSaving: busy === 'storage',
    backupBusy: busy === 'backup',
    importBusy: busy === 'import',
    cleanupBusy: (busy === 'expired' || busy === 'all') ? busy : '',
    cleanupArmed, setCleanupArmed,
    historyDays, setHistoryDays, tasksDays, setTasksDays,
    retentionArmed, setRetentionArmed,
    providerId: (draft && draft.providerId) || '',
    desc, defs, configKeys, currentProvider, providerDefaults,
    update, updateDraft, updateConfigValue, selectPreset, selectAccount, switchProvider,
    updateAccount, updateAccountDraft, updateAccountConfigValue, addAccount, removeAccount, addModel,
    addPreset, duplicatePreset, removePreset, setDefaultPreset, importPresets,
    saveModel, saveAutomation, saveAll, testModel,
    updateStorage, resetStorageDefaults, saveStorage,
    runCleanup, runRetentionCleanup,
    importBackupFile, exportBackup,
    load, applyConfigResponse,
  }
}
