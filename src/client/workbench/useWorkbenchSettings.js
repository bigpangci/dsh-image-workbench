// 图片工作台设置共享逻辑：模型配置 / 存储位置 / 备份 / 清理。
// ConfigModal 与 ImageWorkbenchSettings 共用，避免两处设置入口行为分叉。
// 保存按作用域拆分：模型预设 + 默认生成参数（saveModel）、自动整理（saveAutomation）、存储位置（saveStorage）；
// 各作用域互不覆盖对方的未保存修改，读取失败时禁止保存。
import { apiGet, apiPost } from '../shared/api.js'
import { API } from '../shared/constants.js'
import {
  automationPatch, automationSettingsSnapshot, formatBytes, generationDefaultsPatch, modelSettingsSnapshot,
  newPresetDraft, presetConfigPatch, presetDraftConfig, presetTestPayload, storageSettingsSnapshot, storageToDraft,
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

  const applyConfigResponse = useCallback(function (r, keepId) {
    const list = Array.isArray(r && r.providers) && r.providers.length ? r.providers : providersRef.current
    const cfg = (r && r.config) || {}
    setConfigWarning(r && typeof r.configWarning === 'string' ? r.configWarning : '')
    const descOf = function (providerId) { return list.find(function (p) { return p && p.id === providerId }) || null }
    const drafts = (Array.isArray(cfg.presets) ? cfg.presets : []).map(function (p) {
      return presetDraftConfig(cfg, p, descOf(p.providerId))
    })
    const fallbackId = drafts[0] ? drafts[0].id : ''
    const activeId = cfg.activePresetId && drafts.some(function (d) { return d.id === cfg.activePresetId }) ? cfg.activePresetId : fallbackId
    const nextSelected = keepId && drafts.some(function (d) { return d.id === keepId }) ? keepId : activeId
    const baseDraft = drafts.find(function (d) { return d.id === nextSelected }) || drafts[0] || null
    providersRef.current = list
    presetDraftsRef.current = drafts
    setConfig(cfg)
    setProviders(list)
    setPresetDrafts(drafts)
    setActivePresetId(activeId)
    setSelectedPresetId(nextSelected)
    setBaseline(function (prev) {
      return Object.assign({}, prev, {
        model: modelSettingsSnapshot(drafts, activeId, baseDraft),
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
  const ready = !loading && !error && !!draft
  const modelDirty = !!draft && modelSettingsSnapshot(presetDrafts, activePresetId, draft) !== baseline.model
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

  function selectPreset(id) {
    if (!id) return
    setSelectedPresetId(id)
    setModelResult(null)
  }

  function switchProvider(providerId) {
    if (!draft || !providerId || draft.providerId === providerId) return
    const nextDesc = descOf(providerId)
    if (!nextDesc) return
    const defsNext = nextDesc.defaults || {}
    const values = {}
    Object.keys(defsNext).forEach(function (key) {
      if (key === 'apiKey') return
      values[key] = defsNext[key]
    })
    if (Object.hasOwn(defsNext, 'apiKeyEnv')) values.apiKeyEnv = values.apiKeyEnv || ''
    setPresetDrafts(function (prev) {
      return prev.map(function (d) {
        if (d.id !== draft.id) return d
        return Object.assign({}, d, {
          providerId: providerId,
          apiKey: '',
          hasKey: false,
          keySource: 'none',
          keyHint: '',
          clearKey: false,
          configValues: values,
          capabilityOverrides: {
            resolutions: '', aspects: '', outputFormats: '', backgrounds: '',
            supportsTransparent: '', maxRefs: '', maxImagesPerRequest: '',
          },
        })
      })
    })
    setModelResult(null)
  }

  function addPreset(providerId) {
    const pid = providerId || (providersRef.current[0] && providersRef.current[0].id) || 'ark-seedream'
    const descNew = descOf(pid)
    const id = 'preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
    const next = newPresetDraft(id, pid, descNew, config)
    setPresetDrafts(function (prev) { return prev.concat([next]) })
    setSelectedPresetId(id)
    setModelResult(null)
  }

  function duplicatePreset(id) {
    const src = presetDrafts.find(function (d) { return d.id === id })
    if (!src) return
    const newId = 'preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
    const copy = Object.assign({}, src, {
      id: newId,
      name: (src.name || '模型预设') + ' 副本',
      apiKey: '',
      clearKey: false,
      probe: false,
    })
    setPresetDrafts(function (prev) { return prev.concat([copy]) })
    setSelectedPresetId(newId)
    setModelResult(null)
  }

  function removePreset(id) {
    if (!id) return
    if (presetDrafts.length <= 1) {
      setModelResult({ ok: false, message: '至少保留一个模型预设' })
      return
    }
    const next = presetDrafts.filter(function (d) { return d.id !== id })
    setPresetDrafts(next)
    if (selectedPresetId === id) setSelectedPresetId(next[0] ? next[0].id : '')
    if (activePresetId === id) setActivePresetId(next[0] ? next[0].id : '')
    setModelResult(null)
  }

  function setDefaultPreset(id) {
    if (!id) return
    setActivePresetId(id)
    setModelResult({ ok: true, message: '已设为默认模型，点击「保存模型配置」后生效' })
  }

  function importPresets(rawPresets) {
    const list = Array.isArray(rawPresets) ? rawPresets : []
    if (!list.length) {
      setModelResult({ ok: false, message: '导入文件中没有模型预设' })
      return 0
    }
    const current = presetDraftsRef.current && presetDraftsRef.current.length ? presetDraftsRef.current : presetDrafts
    const usedIds = new Set(current.map(function (d) { return d.id }))
    const usedNames = new Set(current.map(function (d) { return d.name }))
    const added = []
    list.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return
      const pid = typeof raw.providerId === 'string' ? raw.providerId : ''
      const pdesc = descOf(pid)
      if (!pdesc) return
      let id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(raw.id) && !usedIds.has(raw.id)
        ? raw.id
        : ('preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7))
      while (usedIds.has(id)) id = 'preset-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
      usedIds.add(id)
      const baseName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : ((pdesc.label || pid) + ' 预设')
      let name = baseName
      let suffix = 1
      while (usedNames.has(name)) {
        suffix += 1
        name = suffix === 2 ? baseName + '（导入）' : baseName + '（导入 ' + suffix + '）'
      }
      usedNames.add(name)
      const draft = presetDraftConfig(config, Object.assign({}, raw, { id: id, name: name, hasKey: false, keySource: 'none', keyHint: '' }), pdesc)
      draft.apiKey = ''
      draft.clearKey = false
      added.push(draft)
    })
    if (!added.length) {
      setModelResult({ ok: false, message: '没有可导入的预设（Provider 不存在或文件格式无效）' })
      return 0
    }
    const next = current.concat(added)
    presetDraftsRef.current = next
    setPresetDrafts(next)
    setSelectedPresetId(added[0].id)
    setModelResult({ ok: true, message: '已导入 ' + added.length + ' 个预设，请检查后保存模型配置' })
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
      const ids = new Set(list.map(function (d) { return d.id }))
      const removePresetIds = ((config && config.presets) || []).map(function (p) { return p.id }).filter(function (id) { return !ids.has(id) })
      const payload = {
        activePresetId: activePresetId && ids.has(activePresetId) ? activePresetId : (list[0] ? list[0].id : ''),
        presets: list.map(function (d) { return presetConfigPatch(d, descOf(d.providerId)) }),
        removePresetIds: removePresetIds,
        defaults: generationDefaultsPatch(draft),
      }
      const r = await apiPost('/config', payload)
      applyConfigResponse(r, selectedPresetId || activePresetId)
      if (keepAutomation) applySharedDefaults(localAutomation)
      setModelResult({ ok: true, message: '模型预设与默认生成参数已保存' })
      if (onSaved && r && r.config) onSaved(r.config)
      if (toast) toast('模型预设与默认生成参数已保存', 'success')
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
    const localActiveId = activePresetId
    try {
      const r = await apiPost('/config', { defaults: automationPatch(draft) })
      applyConfigResponse(r, selectedPresetId || activePresetId)
      if (keepModel) {
        presetDraftsRef.current = localDrafts
        setPresetDrafts(localDrafts)
        setActivePresetId(localActiveId)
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
      const r = await apiPost('/config/test', presetTestPayload(Object.assign({}, draft, { probe: !!probe }), desc))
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
          const localActiveId = activePresetId
          const localAutomation = automationPatch(draft)
          applyConfigResponse(fresh, selectedPresetId || null)
          if (keepModelEdits) {
            presetDraftsRef.current = localDrafts
            setPresetDrafts(localDrafts)
            setActivePresetId(localActiveId)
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
    config, providers, presetDrafts, selectedPresetId, activePresetId, draft, storageDraft, stats, stateData,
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
    update, updateDraft, updateConfigValue, selectPreset, switchProvider,
    addPreset, duplicatePreset, removePreset, setDefaultPreset, importPresets,
    saveModel, saveAutomation, saveAll, testModel,
    updateStorage, resetStorageDefaults, saveStorage,
    runCleanup, runRetentionCleanup,
    importBackupFile, exportBackup,
    load, applyConfigResponse,
  }
}
