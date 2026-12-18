// 设置页中的图片工作台配置。
import { apiGet, apiPost, cx } from '../shared/api.js'
import { defaultsPatch, draftPatch, formatBytes, providerConfigPatch, providerDraftConfig, storageSourceLabel, storageToDraft } from '../shared/config-model.js'
import { API, ASPECTS, RESOLUTIONS } from '../shared/constants.js'
import { h, useCallback, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'

function ImageWorkbenchSettings() {
  const [config, setConfig] = useState(null)
  const [providers, setProviders] = useState([])
  const [drafts, setDrafts] = useState({})
  const [providerId, setProviderId] = useState('')
  const [selected, setSelected] = useState('')
  const [storage, setStorage] = useState(null)
  const [stats, setStats] = useState(null)
  const [promptAssist, setPromptAssist] = useState(null)
  const [roleAssist, setRoleAssist] = useState(null)
  const [visionAssist, setVisionAssist] = useState(null)
  const [creativeSkills, setCreativeSkills] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [configWarning, setConfigWarning] = useState('')
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState(null)
  const [historyDays, setHistoryDays] = useState('')
  const [tasksDays, setTasksDays] = useState('')
  const [retentionArmed, setRetentionArmed] = useState(false)
  const backupRef = useRef(null)

  const applyConfig = useCallback(function (r, keepId) {
    const list = Array.isArray(r && r.providers) ? r.providers : []
    const cfg = (r && r.config) || {}
    const nextDrafts = {}
    for (const p of list) {
      if (p && p.id) nextDrafts[p.id] = providerDraftConfig(cfg, p.id, p)
    }
    const active = keepId && nextDrafts[keepId] ? keepId : ((cfg.activeProvider && nextDrafts[cfg.activeProvider]) ? cfg.activeProvider : (list[0] ? list[0].id : ''))
    if (active && !nextDrafts[active]) nextDrafts[active] = providerDraftConfig(cfg, active, list.find(function (p) { return p.id === active }) || null)
    setConfig(cfg)
    setProviders(list)
    setDrafts(nextDrafts)
    setProviderId(active)
    setSelected(active)
  }, [])

  const load = useCallback(function () {
    setLoading(true)
    setError('')
    return Promise.all([
      apiGet('/config'),
      apiGet('/storage'),
      apiGet('/state'),
    ]).then(function (arr) {
      applyConfig(arr[0], selected || null)
      setConfigWarning(arr[0] && typeof arr[0].configWarning === 'string' ? arr[0].configWarning : '')
      const st = arr[1] || {}
      setStorage(storageToDraft(st.storage, st.stats))
      setStats(st.stats || null)
      setPromptAssist((arr[2] && arr[2].options && arr[2].options.promptAssist) || null)
      setRoleAssist((arr[2] && arr[2].options && arr[2].options.roleAssist) || null)
      setVisionAssist((arr[2] && arr[2].options && arr[2].options.visionAssist) || null)
      setCreativeSkills((arr[2] && arr[2].options && Array.isArray(arr[2].options.creativeSkills)) ? arr[2].options.creativeSkills : [])
    }).catch(function (e) {
      setError(String((e && e.message) || e))
    }).finally(function () { setLoading(false) })
  }, [applyConfig, selected])

  useEffect(function () { load() }, [])

  const draft = drafts[providerId] || null
  const desc = providers.find(function (p) { return p && p.id === providerId; }) || null
  const defs = (desc && desc.defaults) || {}
  const configKeys = Object.keys(defs).filter(function (k) { return k !== 'apiKey' && k !== 'apiKeyEnv'; })

  function switchProvider(id) {
    setProviderId(id)
    if (!drafts[id] && config) {
      const next = providerDraftConfig(config, id, providers.find(function (p) { return p.id === id; }) || null)
      setDrafts(function (prev) { return Object.assign({}, prev, { [id]: next }) })
    }
    setResult(null)
  }

  function updateDraft(patch) {
    if (!draft) return
    const next = Object.assign({}, draft, patch)
    setDrafts(function (prev) { return Object.assign({}, prev, { [next.providerId]: next }) })
  }

  function updateConfigValue(key, value) {
    if (!draft) return
    const values = Object.assign({}, draft.configValues || {}, { [key]: value })
    updateDraft({ configValues: values })
  }

  async function saveModel() {
    if (!draft || busy) return
    setBusy('model')
    setResult(null)
    try {
      const r = await apiPost('/config', {
        activeProvider: draft.providerId,
        providers: { [draft.providerId]: providerConfigPatch(draft, desc) },
        defaults: defaultsPatch(draft),
        clearKey: !!draft.clearKey,
        clearKeyProvider: draft.providerId,
      })
      applyConfig(r, draft.providerId)
      setResult({ ok: true, message: '模型配置已保存' })
    } catch (e) {
      setResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function testModel() {
    if (!draft || busy) return
    setBusy('test')
    setResult(null)
    try {
      const r = await apiPost('/config/test', { patch: draftPatch(draft, desc), probe: false })
      setResult({ ok: r && r.ok !== false, message: (r && r.message) || (r && r.ok ? '连接校验通过' : '连接校验未通过') })
    } catch (e) {
      setResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  function updateStorage(key, value) {
    setStorage(function (prev) { return prev ? Object.assign({}, prev, { [key]: value }) : prev })
  }

  async function saveStorage() {
    if (!storage || busy || !storage.current || !storage.current.controllable) return
    setBusy('storage')
    setResult(null)
    try {
      const r = await apiPost('/storage', {
        root: storage.root,
        libraryDir: storage.libraryDir,
        outputsDir: storage.outputsDir,
        migrate: !!storage.migrate,
      })
      setStorage(storageToDraft(r && r.storage, r && r.stats))
      setStats((r && r.stats) || stats)
      setResult({ ok: true, message: '存储位置已更新' })
    } catch (e) {
      setResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function exportBackup() {
    if (busy) return
    setBusy('backup')
    setResult(null)
    try {
      const res = await fetch(API + '/backup/export?full=1', { credentials: 'same-origin' })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const blob = await res.blob()
      const disp = res.headers.get('content-disposition') || ''
      const m = /filename="([^"]+)"/.exec(disp)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = m ? m[1] : ('dsh-image-workbench-backup-' + Date.now() + '.zip')
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(function () { URL.revokeObjectURL(url) }, 1000)
      setResult({ ok: true, message: '完整备份已导出' })
    } catch (e) {
      setResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function runRetentionCleanup() {
    if (busy) return
    const hd = Number(historyDays)
    const td = Number(tasksDays)
    const hasHistory = Number.isFinite(hd) && hd > 0
    const hasTasks = Number.isFinite(td) && td > 0
    if (!hasHistory && !hasTasks) {
      setResult({ ok: false, message: '请至少填写一个大于 0 的保留天数' })
      return
    }
    if (!retentionArmed) {
      setRetentionArmed(true)
      return
    }
    setRetentionArmed(false)
    setBusy('retention')
    setResult(null)
    try {
      const r = await apiPost('/maintenance/cleanup', {
        mode: 'expired',
        historyDays: hasHistory ? hd : undefined,
        tasksDays: hasTasks ? td : undefined,
      })
      if (r && r.stats) setStats(r.stats)
      const retention = (r && r.retention) || {}
      const historyPruned = retention.history && retention.history.pruned ? retention.history.pruned : 0
      const taskPruned = retention.tasks && retention.tasks.pruned ? retention.tasks.pruned : 0
      setResult({
        ok: true,
        message: '旧历史清理 ' + historyPruned + ' 条，旧任务清理 ' + taskPruned + ' 条（收藏与运行中的记录保留）',
      })
    } catch (e) {
      setResult({ ok: false, message: '清理旧记录失败：' + String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  async function importBackup(file) {
    if (!file || busy) return
    setBusy('import')
    setResult(null)
    try {
      const res = await fetch(API + '/backup/import', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/zip' }, body: file,
      })
      const data = await res.json().catch(function () { return null })
      if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status))
      setResult({ ok: true, message: '备份导入完成：角色 ' + (data.rolesImported || 0) + ' 个，素材 ' + (data.libraryImported || 0) + ' 个' })
      await load()
    } catch (e) {
      setResult({ ok: false, message: String((e && e.message) || e) })
    } finally { setBusy('') }
  }

  if (loading && !draft) {
    return h('div', { className: 'iwb-settings-page' }, h('div', { className: 'iwb-settings-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '读取配置中…']))
  }
  if (error && !draft) {
    return h('div', { className: 'iwb-settings-page' }, h('div', { className: 'iwb-error-banner' }, [
      h('span', { key: 't' }, '读取配置失败：' + error),
      h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: load }, '重试'),
    ]))
  }
  return h('div', { className: 'iwb-settings-page' }, [
    configWarning ? h('div', { key: 'config-warning', className: 'iwb-error-banner' }, configWarning) : null,
    result ? h('div', { key: 'result', className: cx('iwb-settings-msg', result.ok ? 'ok' : 'bad') }, result.message) : null,
    h('section', { key: 'model', className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'sparkles', size: 15 }), '模型服务']),
        h('span', { key: 's', className: 'iwb-settings-card-sub' }, draft && draft.hasKey ? ('Key ' + (draft.keyHint || '已保存')) : '未配置 Key'),
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
        h(Field, { key: 'provider', label: '生图 Provider' },
          h('select', {
            className: 'iwb-input', value: providerId, onChange: function (e) { switchProvider(e.target.value) },
          }, providers.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))),
        draft ? h(Field, { key: 'key', label: 'API Key', hint: draft.hasKey ? '已保存；留空不修改。来源：' + (draft.keySource || '本地') : '还没有配置 Key' },
          h('div', { key: 'krow', className: 'iwb-settings-inline' }, [
            h('input', {
              key: 'i', type: 'password', className: 'iwb-input', value: draft.apiKey || '',
              placeholder: draft.hasKey ? '已保存，留空不修改' : '输入 API Key',
              onChange: function (e) { updateDraft({ apiKey: e.target.value, clearKey: false }) },
            }),
            draft.hasKey ? h('button', {
              key: 'c', type: 'button', className: cx('iwb-btn small', draft.clearKey && 'danger'),
              onClick: function () { updateDraft({ clearKey: !draft.clearKey, apiKey: '' }) },
            }, draft.clearKey ? '将清除' : '清除 Key') : null,
          ])) : null,
        draft && configKeys.length ? h('div', { key: 'fields', className: 'iwb-settings-grid2' }, configKeys.map(function (key) {
          const value = (draft.configValues || {})[key]
          const def = defs[key]
          if (typeof def === 'boolean') {
            return h('label', { key: key, className: 'iwb-settings-check' }, [
              h('input', { type: 'checkbox', checked: !!value, onChange: function (e) { updateConfigValue(key, e.target.checked) } }),
              key,
            ])
          }
          if (def && typeof def === 'object') return null
          return h(Field, { key: key, label: key }, h('input', {
            type: typeof def === 'number' ? 'number' : 'text', className: 'iwb-input',
            value: value === undefined || value === null ? '' : String(value),
            onChange: function (e) { updateConfigValue(key, typeof def === 'number' ? Number(e.target.value) : e.target.value) },
          }))
        })) : null,
        draft ? h('div', { key: 'defaults', className: 'iwb-settings-grid2' }, [
          h(Field, { key: 'aspect', label: '默认画幅' }, h('select', { className: 'iwb-input', value: draft.aspect, onChange: function (e) { updateDraft({ aspect: e.target.value }) } },
            (desc && desc.capabilities && desc.capabilities.aspects ? desc.capabilities.aspects : ASPECTS).map(function (a) { return h('option', { key: a, value: a }, a) }))),
          h(Field, { key: 'res', label: '默认分辨率' }, h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { updateDraft({ resolution: e.target.value }) } },
            (desc && desc.capabilities && desc.capabilities.resolutions ? desc.capabilities.resolutions : RESOLUTIONS).map(function (r) { return h('option', { key: r, value: r }, r) }))),
        ]) : null,
        draft ? h('label', { key: 'confirm', className: 'iwb-settings-check' }, [
          h('input', { type: 'checkbox', checked: !!draft.agentConfirmBeforeGenerate, onChange: function (e) { updateDraft({ agentConfirmBeforeGenerate: e.target.checked }) } }),
          'Agent 生图二次确认（默认开启；调用模型前弹出原生确认 / 提示词确认）',
        ]) : null,
        promptAssist ? h('div', { key: 'assist', className: 'iwb-settings-hint' }, promptAssist.available ? ('提示词 AI 优化使用 DSH 对话模型：' + (promptAssist.model || '当前模型')) : '提示词 AI 优化当前不可用（DSH 未选择对话模型）') : null,
        roleAssist ? h('div', { key: 'role-assist-status', className: 'iwb-settings-hint' }, roleAssist.available
          ? ('角色 AI 助手使用 DSH 对话模型：' + (roleAssist.model || '当前模型') + (roleAssist.visionAvailable ? ' · 支持结合参考图识别' : (' · ' + (roleAssist.visionReason || '当前模型不支持图片识别，可使用 AI 帮写 / 润色'))))
          : '角色 AI 助手当前不可用（DSH 未选择对话模型）') : null,
        visionAssist ? h('div', { key: 'vision-assist-status', className: 'iwb-settings-hint' }, visionAssist.available
          ? (visionAssist.visionAvailable
            ? ('AI 评图 / 参考图理解可用：' + (visionAssist.model || '当前对话模型'))
            : ('AI 评图 / 参考图理解不可用：' + (visionAssist.visionReason || '当前对话模型不支持图片输入')))
          : 'AI 评图 / 参考图理解不可用：DSH 未选择对话模型') : null,
        creativeSkills.length ? h('div', { key: 'skills-status', className: 'iwb-settings-hint' }, 'DSH 创作 Skills 已注册：' + creativeSkills.map(function (s) { return s.name }).join(' · ')) : null,
        h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
          h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy, onClick: saveModel }, busy === 'model' ? '保存中…' : '保存模型配置'),
          h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: testModel }, busy === 'test' ? '校验中…' : '测试连接'),
        ]),
      ]),
    ]),
    h('section', { key: 'storage', className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'folder', size: 15 }), '存储位置']),
        h('span', { key: 's', className: 'iwb-settings-card-sub' }, storage ? storageSourceLabel(storage.current) : ''),
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
        storage ? h('div', { key: 'fields', className: 'iwb-settings-grid2' }, [
          h(Field, { key: 'root', label: '数据根目录', hint: '默认 ' + (storage.defaultRoot || '') }, h('input', {
            type: 'text', className: 'iwb-input', value: storage.root || '', onChange: function (e) { updateStorage('root', e.target.value) },
          })),
          h(Field, { key: 'lib', label: '素材库目录（可选）' }, h('input', {
            type: 'text', className: 'iwb-input', value: storage.libraryDir || '', placeholder: '留空跟随根目录', onChange: function (e) { updateStorage('libraryDir', e.target.value) },
          })),
          h(Field, { key: 'out', label: '输出目录（可选）' }, h('input', {
            type: 'text', className: 'iwb-input', value: storage.outputsDir || '', placeholder: '留空跟随根目录', onChange: function (e) { updateStorage('outputsDir', e.target.value) },
          })),
        ]) : null,
        storage ? h('label', { key: 'migrate', className: 'iwb-settings-check' }, [
          h('input', { type: 'checkbox', checked: !!storage.migrate, onChange: function (e) { updateStorage('migrate', e.target.checked) } }),
          '迁移现有数据到新位置（copy → 校验 → 切换指针 → 删除旧数据）',
        ]) : null,
        stats ? h('div', { key: 'stats', className: 'iwb-settings-hint' }, '当前占用：' + formatBytes(stats.totalBytes || stats.bytes || 0) + (stats.files ? (' · ' + stats.files + ' 个文件') : '')) : null,
        h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
          h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy || !storage || !storage.current || !storage.current.controllable, onClick: saveStorage }, busy === 'storage' ? '保存中…' : '保存存储位置'),
          h('button', { key: 'export', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: exportBackup }, busy === 'backup' ? '导出中…' : '导出完整备份'),
          h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { if (backupRef.current) backupRef.current.click() } }, busy === 'import' ? '导入中…' : '导入备份'),
          h('input', {
            key: 'file', ref: backupRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
            onChange: function (e) { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) importBackup(file) },
          }),
        ]),
        h('div', { key: 'retention', className: 'iwb-settings-actions' }, [
          h('label', { key: 'h', className: 'iwb-settings-check' }, [
            h('span', { key: 'l' }, '历史保留天数'),
            h('input', {
              key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 100 },
              value: historyDays, placeholder: '不清理',
              onChange: function (e) { setHistoryDays(e.target.value); setRetentionArmed(false) },
            }),
          ]),
          h('label', { key: 't', className: 'iwb-settings-check' }, [
            h('span', { key: 'l' }, '任务保留天数'),
            h('input', {
              key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 100 },
              value: tasksDays, placeholder: '不清理',
              onChange: function (e) { setTasksDays(e.target.value); setRetentionArmed(false) },
            }),
          ]),
          h('button', {
            key: 'go', type: 'button', className: cx('iwb-btn small', retentionArmed && 'danger confirm'), disabled: !!busy,
            onClick: runRetentionCleanup,
          }, busy === 'retention' ? '清理中…' : (retentionArmed ? '确认清理旧历史/任务' : '清理旧历史/任务')),
        ]),
        storage && !storage.current.controllable ? h('div', { key: 'ro', className: 'iwb-settings-hint' }, '当前存储位置由环境变量或测试模式固定，无法在界面修改。') : null,
      ]),
    ]),
  ])
}

export { ImageWorkbenchSettings }
