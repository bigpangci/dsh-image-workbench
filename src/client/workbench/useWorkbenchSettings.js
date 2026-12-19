// 图片工作台设置共享逻辑：模型配置 / 存储位置 / 备份 / 清理。
// ConfigModal 与 ImageWorkbenchSettings 共用，避免两处设置入口行为分叉。
import { apiGet, apiPost } from '../shared/api.js'
import { API } from '../shared/constants.js'
import { defaultsPatch, draftPatch, formatBytes, providerConfigPatch, providerDraftConfig, storageToDraft } from '../shared/config-model.js'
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
  const [providerDrafts, setProviderDrafts] = useState({})
  const [draft, setDraft] = useState(null)
  const [storageDraft, setStorageDraft] = useState(null)
  const [stats, setStats] = useState(null)
  const [stateData, setStateData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [configWarning, setConfigWarning] = useState('')
  const [modelResult, setModelResult] = useState(null)
  const [storageResult, setStorageResult] = useState(null)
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

  const applyConfigResponse = useCallback(function (r, keepId) {
    const list = Array.isArray(r && r.providers) && r.providers.length ? r.providers : providersRef.current
    const cfg = (r && r.config) || {}
    setConfigWarning(r && typeof r.configWarning === 'string' ? r.configWarning : '')
    const drafts = {}
    for (const p of list) {
      if (p && p.id) drafts[p.id] = providerDraftConfig(cfg, p.id, p)
    }
    const fallbackId = (list[0] && list[0].id) || 'ark-seedream'
    const activeId = keepId && drafts[keepId] ? keepId : (cfg.activeProvider && drafts[cfg.activeProvider] ? cfg.activeProvider : (drafts[fallbackId] ? fallbackId : Object.keys(drafts)[0]))
    if (activeId && !drafts[activeId]) {
      const desc = list.find(function (p) { return p && p.id === activeId }) || null
      drafts[activeId] = providerDraftConfig(cfg, activeId, desc)
    }
    providersRef.current = list
    setConfig(cfg)
    setProviders(list)
    setProviderDrafts(drafts)
    setDraft(function (prev) {
      if (!activeId || !drafts[activeId]) return null
      return Object.assign({}, drafts[activeId], { probe: prev ? !!prev.probe : false })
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
      setStorageDraft(storageToDraft(st.storage, st.stats))
      setStats(st.stats || null)
      setStateData(arr[2] || null)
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
    setStorageResult(null)
    setCleanupArmed(false)
    setRetentionArmed(false)
    load()
  }, [active, load, setRetentionArmed])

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

  function update(key, value) {
    setDraft(function (prev) {
      if (!prev) return prev
      const next = Object.assign({}, prev, { [key]: value })
      setProviderDrafts(function (map) { return Object.assign({}, map, { [next.providerId]: next }) })
      return next
    })
  }

  function updateDraft(patch) {
    if (!draft) return
    const next = Object.assign({}, draft, patch)
    setDraft(next)
    setProviderDrafts(function (prev) { return Object.assign({}, prev, { [next.providerId]: next }) })
  }

  function updateConfigValue(key, value) {
    if (!draft) return
    const values = Object.assign({}, draft.configValues || {}, { [key]: value })
    updateDraft({ configValues: values })
  }

  function switchProvider(providerId) {
    if (!providerId) return
    if (draft && draft.providerId === providerId) return
    const map = Object.assign({}, providerDrafts)
    if (draft) map[draft.providerId] = draft
    let next = map[providerId]
    if (!next && config) {
      const p = (providersRef.current || []).find(function (row) { return row && row.id === providerId }) || null
      next = providerDraftConfig(config, providerId, p)
      map[providerId] = next
    }
    setProviderDrafts(map)
    setDraft(next || null)
    setModelResult(null)
  }

  async function saveModel() {
    if (!draft || busy) return
    setBusy('model')
    setModelResult(null)
    try {
      const all = Object.assign({}, providerDrafts)
      all[draft.providerId] = draft
      const payloadProviders = {}
      for (const [id, item] of Object.entries(all)) {
        const pdesc = (providersRef.current || []).find(function (p) { return p && p.id === id }) || null
        payloadProviders[id] = providerConfigPatch(item, pdesc)
      }
      const r = await apiPost('/config', {
        activeProvider: draft.providerId,
        providers: payloadProviders,
        defaults: defaultsPatch(draft),
        clearKey: !!draft.clearKey,
        clearKeyProvider: draft.providerId,
      })
      applyConfigResponse(r, draft.providerId)
      setModelResult({ ok: true, message: '模型配置已保存' })
      if (onSaved && r && r.config) onSaved(r.config)
      if (toast) toast('模型配置已保存', 'success')
    } catch (e) {
      setModelResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function testModel(probe) {
    if (!draft || busy) return
    setBusy('test')
    setModelResult(null)
    try {
      const r = await apiPost('/config/test', { patch: draftPatch(draft, desc), probe: !!probe })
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
    setBusy('storage')
    setStorageResult(null)
    try {
      const r = await apiPost('/storage', {
        root: storageDraft.root,
        libraryDir: storageDraft.libraryDir,
        outputsDir: storageDraft.outputsDir,
        migrate: !!storageDraft.migrate,
      })
      setStorageDraft(storageToDraft(r && r.storage, r && r.stats))
      setStats((r && r.stats) || stats)
      setCleanupArmed(false)
      const migrated = (r && Array.isArray(r.migrated)) ? r.migrated.length : 0
      const warns = (r && Array.isArray(r.warnings) && r.warnings.length) ? ('；警告：' + r.warnings.join('；')) : ''
      setStorageResult({ ok: true, message: (migrated > 0 ? ('存储位置已更新，已安全迁移 ' + migrated + ' 项数据') : '存储位置已更新') + warns })
      try {
        const fresh = await apiGet('/config')
        if (fresh && fresh.config) applyConfigResponse(fresh, draft ? draft.providerId : null)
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
    config, providers, providerDrafts, draft, storageDraft, stats, stateData,
    loading, error, configWarning, dataWarnings: dataWarningsOf(stateData),
    modelResult, storageResult, setModelResult, setStorageResult,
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
    update, updateDraft, updateConfigValue, switchProvider,
    saveModel, testModel,
    updateStorage, resetStorageDefaults, saveStorage,
    runCleanup, runRetentionCleanup,
    importBackupFile, exportBackup,
    load, applyConfigResponse,
  }
}
