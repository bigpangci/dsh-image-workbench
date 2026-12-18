// 模型与存储配置弹窗。
import { cx } from '../shared/api.js'
import { PROVIDER_FIELD_HINTS, PROVIDER_FIELD_LABELS, formatBytes, storageSourceLabel } from '../shared/config-model.js'
import { ASPECTS, ASPECT_LABELS, RESOLUTIONS } from '../shared/constants.js'
import { aspectBox } from '../shared/format.js'
import { React, h, useRef, useState } from '../shared/react.js'
import { Field, Icon, useDialogA11y } from '../shared/ui.js'
import { useWorkbenchSettings } from '../workbench/useWorkbenchSettings.js'
import { BudgetModal } from './BudgetModal.js'
import { PreferencesModal } from './PreferencesModal.js'

function ConfigModal(props) {
  const open = props.open
  const onClose = props.onClose
  const toast = props.toast
  const dialogRef = useRef(null)
  const backupInputRef = useRef(null)
  const [showPreferences, setShowPreferences] = useState(false)
  const [showBudget, setShowBudget] = useState(false)
  const ws = useWorkbenchSettings({
    active: open,
    toast: toast,
    onSaved: props.onSaved,
    onStorageSaved: props.onStorageSaved,
  })
  const {
    draft, providerDrafts, loading, error: loadError, configWarning, dataWarnings,
    modelResult: result, setModelResult: setResult,
    storageDraft, storageResult, setStorageResult,
    saving, testing, storageSaving, backupBusy, importBusy, busy,
    cleanupBusy, cleanupArmed, setCleanupArmed,
    historyDays, setHistoryDays, tasksDays, setTasksDays, retentionArmed, setRetentionArmed,
    update, updateConfigValue, switchProvider,
    updateStorage, resetStorageDefaults, saveStorage, runCleanup, runRetentionCleanup,
    importBackupFile, exportBackup,
  } = ws
  const providerList = ws.providers
  const save = ws.saveModel
  const validate = ws.testModel

  useDialogA11y(open, onClose, dialogRef)

  if (!open) return null

  const currentProvider = ws.currentProvider || (providerList || []).find(function (p) { return p.id === (draft && draft.providerId) }) || {
    id: draft && draft.providerId ? draft.providerId : '',
    label: draft && draft.providerId ? draft.providerId : 'Provider',
    description: '',
    capabilities: {},
    defaults: {},
    limits: {},
  }
  const providerDefaults = (currentProvider && currentProvider.defaults) || {}
  const providerConfigKeys = Object.keys(providerDefaults).filter(function (k) { return k !== 'apiKey' })
  const basicProviderKeys = providerConfigKeys.filter(function (k) {
    return typeof providerDefaults[k] === 'string' && k !== 'baseUrl' && k !== 'apiKeyEnv'
  })
  const advancedProviderKeys = providerConfigKeys.filter(function (k) { return basicProviderKeys.indexOf(k) < 0 })
  const cap = (currentProvider && currentProvider.capabilities) || {}
  const capResolutions = (Array.isArray(cap.resolutions) && cap.resolutions.length) ? cap.resolutions : RESOLUTIONS
  const capAspects = (Array.isArray(cap.aspects) && cap.aspects.length) ? cap.aspects : ASPECTS
  const capFormats = (Array.isArray(cap.outputFormats) && cap.outputFormats.length) ? cap.outputFormats : ['png', 'jpeg']
  const capBackgroundsRaw = (Array.isArray(cap.backgrounds) && cap.backgrounds.length) ? cap.backgrounds : ['opaque', 'transparent', 'auto']
  const capBackgrounds = cap.supportsTransparent === false
    ? capBackgroundsRaw.filter(function (b) { return b !== 'transparent' })
    : capBackgroundsRaw
  const usableBackgrounds = capBackgrounds.length ? capBackgrounds : ['opaque']
  const apiKeyEnvName = (draft && draft.configValues && draft.configValues.apiKeyEnv) || providerDefaults.apiKeyEnv || 'ARK_API_KEY'

  function renderProviderField(key) {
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
          onChange: function (e) { updateConfigValue(key, e.target.value) },
        }))
    }
    if (typeof defVal === 'boolean') {
      return h(Field, { key: key, label: label, hint: hint },
        h('select', { className: 'iwb-input', value: value ? '1' : '0', onChange: function (e) { updateConfigValue(key, e.target.value === '1') } },
          [['1', '开启'], ['0', '关闭']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) })))
    }
    if (defVal && typeof defVal === 'object') {
      const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
      return h(Field, { key: key, label: label, hint: hint || 'JSON 配置' },
        h('textarea', { className: 'iwb-textarea', rows: 2, value: text, onChange: function (e) { updateConfigValue(key, e.target.value) } }))
    }
    return h(Field, { key: key, label: label, hint: hint },
      h('input', {
        type: 'text', className: 'iwb-input',
        value: value === undefined || value === null ? '' : String(value),
        onChange: function (e) { updateConfigValue(key, e.target.value) },
      }))
  }

  const body = !draft
    ? h('div', { className: 'iwb-modal-loading' }, loadError || '读取配置中…')
    : h('div', { className: 'iwb-modal-body' }, [
      configWarning ? h('div', { key: 'config-warning', className: 'iwb-result-banner bad' }, configWarning) : null,
      dataWarnings && dataWarnings.length ? h('div', { key: 'data-warnings', className: 'iwb-result-banner bad' }, dataWarnings.join('；')) : null,
      providerList.length > 1 ? h(Field, { key: 'provider-select', label: '当前生图 Provider', hint: '切换后保存即成为创作台默认使用的 Provider；每个 Provider 的配置独立保存' },
        h('select', {
          className: 'iwb-input', value: draft.providerId,
          onChange: function (e) { switchProvider(e.target.value) },
        }, providerList.map(function (p) { return h('option', { key: p.id, value: p.id }, p.label || p.id) }))) : null,
      h('div', { key: 'provider', className: 'iwb-provider-card' }, [
        h('div', { key: 'ic', className: 'iwb-provider-icon' }, h(Icon, { name: 'sparkles', size: 18 })),
        h('div', { key: 'tx' }, [
          h('div', { key: 't', className: 'iwb-provider-title' }, currentProvider.label || draft.providerId),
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
            onChange: function (e) { update('apiKey', e.target.value) },
          })),
        h('label', { key: 'clear', className: 'iwb-check-row' }, [
          h('input', { key: 'i', type: 'checkbox', checked: !!draft.clearKey, onChange: function (e) { update('clearKey', e.target.checked) } }),
          h('span', { key: 't' }, '清除已保存的 API Key'),
        ]),
      ].concat(basicProviderKeys.map(function (k) { return renderProviderField(k) }))),
      h('details', { key: 'adv-conn', className: 'iwb-config-section' }, [
        h('summary', { key: 's' }, '高级连接设置'),
        h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, advancedProviderKeys.length
          ? advancedProviderKeys.map(function (k) { return renderProviderField(k) })
          : [h('div', { key: 'none', className: 'iwb-foot-note' }, '当前 Provider 没有额外连接设置')]),
      ]),
      h('details', { key: 'adv-gen', className: 'iwb-config-section' }, [
        h('summary', { key: 's' }, '默认生成参数'),
        h('div', { key: 'g', className: 'iwb-config-grid iwb-config-grid-inner' }, [
          h(Field, { key: 'res', label: '默认分辨率' },
            h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { update('resolution', e.target.value) } },
              capResolutions.map(function (r) { return h('option', { key: r, value: r }, r) }))),
          h(Field, { key: 'asp', label: '默认画幅' },
            h('div', { className: 'iwb-aspect-grid' }, capAspects.map(function (a) {
              const box = aspectBox(a)
              return h('button', {
                key: a, type: 'button',
                className: cx('iwb-aspect-btn', draft.aspect === a && 'active'),
                'aria-pressed': draft.aspect === a,
                title: a + ' · ' + (ASPECT_LABELS[a] || a),
                onClick: function () { update('aspect', a) },
              }, [
                h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
                  h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
                h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
              ])
            }))),
          h(Field, { key: 'fmt', label: '输出格式' },
            h('select', { className: 'iwb-input', value: draft.outputFormat, onChange: function (e) { update('outputFormat', e.target.value) } },
              capFormats.map(function (f) { return h('option', { key: f, value: f }, String(f).toUpperCase()) }))),
          h(Field, { key: 'bg', label: '背景类型', hint: '透明背景必须使用 PNG；是否支持取决于当前 Provider' },
            h('select', { className: 'iwb-input', value: draft.background, onChange: function (e) { update('background', e.target.value) } },
              usableBackgrounds.map(function (b) {
                const label = b === 'transparent' ? '透明背景' : b === 'auto' ? '自动判断' : '不透明背景'
                return h('option', { key: b, value: b }, label)
              }))),
          h(Field, { key: 'watermark', label: '水印' },
            h('select', { className: 'iwb-input', value: draft.watermark ? '1' : '0', onChange: function (e) { update('watermark', e.target.value === '1') } },
              [['1', '添加水印'], ['0', '不添加水印']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'maxc', label: '实际提示词上限（字）', hint: '完整提示词超出时自动压缩为精简版发送' },
            h('input', { type: 'number', min: 100, max: 2000, className: 'iwb-input', value: draft.promptMaxChars, onChange: function (e) { update('promptMaxChars', e.target.value) } })),
          h(Field, { key: 'comp', label: '提示词压缩' },
            h('select', { className: 'iwb-input', value: draft.compactPrompt ? '1' : '0', onChange: function (e) { update('compactPrompt', e.target.value === '1') } },
              [['1', '开启（推荐）'], ['0', '关闭，完整发送']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'agent-confirm', label: 'Agent 生图二次确认', hint: '开启后，对话里的 image_generate、role_manage 生成/一致性、asset_manage 提取和 image_batch_generate 会先返回提示词预览与确认令牌；你同意后再传入 confirmToken 才会生成。默认开启' },
            h('select', { className: 'iwb-input', value: draft.agentConfirmBeforeGenerate ? '1' : '0', onChange: function (e) { update('agentConfirmBeforeGenerate', e.target.value === '1') } },
              [['1', '需要先确认提示词（默认）'], ['0', '直接生成（关闭确认）']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'auto-review', label: '生成后自动 AI 评图', hint: '开启后，生成任务完成会把成功图片排入批量评图队列（使用 DSH 当前视觉模型；不调用生图模型，默认关闭）' },
            h('select', { className: 'iwb-input', value: draft.autoReviewAfterGenerate ? '1' : '0', onChange: function (e) { update('autoReviewAfterGenerate', e.target.value === '1') } },
              [['0', '关闭（默认）'], ['1', '生成完成后自动评图']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'safety', label: 'safety_identifier（可选）', hint: '按服务商文档用于安全标识，通常留空' },
            h('input', { type: 'text', className: 'iwb-input', value: draft.safetyIdentifier, onChange: function (e) { update('safetyIdentifier', e.target.value) } })),
        ]),
      ]),
      storageDraft ? h('details', { key: 'storage', className: 'iwb-config-section' }, [
        h('summary', { key: 's' }, '存储位置（数据根目录 / 素材库 / 生成图片）'),
        h('div', { key: 'body', className: 'iwb-storage-body' }, [
          h('div', { key: 'head', className: 'iwb-storage-head' }, [
            h('div', { key: 't', className: 'iwb-storage-title' }, '存储位置'),
            h('div', { key: 's', className: 'iwb-storage-source' }, storageSourceLabel(storageDraft.current)),
          ]),
          h('div', { key: 'hint', className: 'iwb-storage-hint' }, storageDraft.current && storageDraft.current.source === 'env'
            ? '当前由环境变量 ' + storageDraft.current.envName + ' 控制；如需在页面修改，请先移除该环境变量并重启 DSH。'
            : '修改后本地素材、生成图片、角色库、历史与配置会使用新位置；素材库 / 生成图片目录留空则跟随数据根目录。'),
          h('div', { key: 'grid', className: 'iwb-storage-grid' }, [
            h(Field, { key: 'root', label: '数据根目录', hint: '默认 ' + (storageDraft.defaultRoot || storageDraft.current.defaultRoot || '') },
              h('input', {
                type: 'text', className: 'iwb-input', value: storageDraft.root,
                disabled: !storageDraft.current.controllable,
                onChange: function (e) { updateStorage('root', e.target.value) },
              })),
            h(Field, { key: 'lib', label: '本地素材库目录', hint: '留空 = 数据根目录/library' },
              h('input', {
                type: 'text', className: 'iwb-input', value: storageDraft.libraryDir,
                disabled: !storageDraft.current.controllable, placeholder: '留空使用默认位置',
                onChange: function (e) { updateStorage('libraryDir', e.target.value) },
              })),
            h(Field, { key: 'out', label: '生成图片目录', hint: '留空 = 数据根目录/outputs' },
              h('input', {
                type: 'text', className: 'iwb-input', value: storageDraft.outputsDir,
                disabled: !storageDraft.current.controllable, placeholder: '留空使用默认位置',
                onChange: function (e) { updateStorage('outputsDir', e.target.value) },
              })),
          ]),
          h('div', { key: 'cur', className: 'iwb-storage-current' }, '当前生效：素材 ' + (storageDraft.current.libraryRoot || '') + ' · 图片 ' + (storageDraft.current.outputsRoot || '')),
          storageDraft.stats ? h('div', { key: 'stats', className: 'iwb-storage-stats' }, [
            h('span', { key: 'lib' }, '素材库 ' + formatBytes(storageDraft.stats.library && storageDraft.stats.library.bytes)),
            h('span', { key: 'out' }, '生成图片 ' + formatBytes(storageDraft.stats.outputs && storageDraft.stats.outputs.bytes)),
            h('span', { key: 'wb' }, '工作台 ' + formatBytes(storageDraft.stats.workbench && storageDraft.stats.workbench.bytes)),
            h('span', { key: 'tmp' }, '临时文件 ' + formatBytes(storageDraft.stats.tmp && storageDraft.stats.tmp.bytes)),
            h('span', { key: 'trash' }, '回收站 ' + formatBytes(
              ((storageDraft.stats.trash && storageDraft.stats.trash.library && storageDraft.stats.trash.library.bytes) || 0) +
              ((storageDraft.stats.trash && storageDraft.stats.trash.roles && storageDraft.stats.trash.roles.bytes) || 0) +
              ((storageDraft.stats.trash && storageDraft.stats.trash.history && storageDraft.stats.trash.history.bytes) || 0)
            )),
          ]) : null,
          h('label', { key: 'mig', className: 'iwb-check-row' }, [
            h('input', {
              key: 'i', type: 'checkbox', checked: !!storageDraft.migrate,
              disabled: !storageDraft.current.controllable,
              onChange: function (e) { updateStorage('migrate', e.target.checked) },
            }),
            h('span', { key: 't' }, '迁移现有数据到新位置（先复制校验，全部成功后再切换；目标目录需为空；不勾选则直接使用新位置）'),
          ]),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'def', type: 'button', className: 'iwb-btn', disabled: !storageDraft.current.controllable || storageSaving, onClick: resetStorageDefaults }, '填入默认路径'),
            h('button', { key: 'save', type: 'button', className: 'iwb-btn', disabled: !storageDraft.current.controllable || storageSaving, onClick: saveStorage }, storageSaving ? '应用中…' : '应用存储位置'),
          ]),
          h('input', {
            key: 'backup-file', ref: backupInputRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
            onChange: function (ev) {
              const file = ev.target.files && ev.target.files[0]
              ev.target.value = ''
              if (file) importBackupFile(file)
            },
          }),
          h('div', { key: 'maint', className: 'iwb-row', style: { flexWrap: 'wrap' } }, [
            h('button', { key: 'backup', type: 'button', className: 'iwb-btn small', disabled: backupBusy, onClick: function () { exportBackup(false) } }, backupBusy ? '导出中…' : '导出标准备份（ZIP）'),
            h('button', { key: 'backup-full', type: 'button', className: 'iwb-btn small', disabled: backupBusy, onClick: function () { exportBackup(true) } }, backupBusy ? '导出中…' : '导出完整备份（含图片 / 历史）'),
            h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: importBusy, onClick: function () { if (backupInputRef.current) backupInputRef.current.click() } }, importBusy ? '导入中…' : '导入备份（ZIP）'),
            h('button', { key: 'clean', type: 'button', className: 'iwb-btn small', disabled: !!cleanupBusy, onClick: function () { runCleanup('expired') } }, cleanupBusy === 'expired' ? '清理中…' : '清理过期文件'),
            h('button', {
              key: 'empty', type: 'button', className: cx('iwb-btn small', cleanupArmed && 'danger confirm'), disabled: !!cleanupBusy,
              onClick: function () {
                if (!cleanupArmed) { setCleanupArmed(true); return }
                setCleanupArmed(false)
                runCleanup('all')
              },
            }, cleanupArmed ? '确认清空回收站' : '清空回收站'),
          ]),
          h('div', { key: 'retention', className: 'iwb-row', style: { flexWrap: 'wrap', alignItems: 'flex-end' } }, [
            h('label', { key: 'h', style: { display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('span', { key: 'l' }, '历史保留天数'),
              h('input', {
                key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 110 },
                value: historyDays, placeholder: '不清理',
                onChange: function (e) { setHistoryDays(e.target.value); setRetentionArmed(false) },
              }),
            ]),
            h('label', { key: 't', style: { display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('span', { key: 'l' }, '任务保留天数'),
              h('input', {
                key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 110 },
                value: tasksDays, placeholder: '不清理',
                onChange: function (e) { setTasksDays(e.target.value); setRetentionArmed(false) },
              }),
            ]),
            h('button', {
              key: 'go', type: 'button', className: cx('iwb-btn small', retentionArmed && 'danger confirm'), disabled: !!busy,
              onClick: runRetentionCleanup,
            }, retentionArmed ? '确认清理旧历史/任务' : '清理旧历史/任务'),
          ]),
          h('div', { key: 'maint-hint', className: 'iwb-storage-hint' }, '标准备份包含角色库、素材库、项目 / 模板与脱敏配置；完整备份额外包含生成图片（outputs）与历史记录（history.jsonl）；两者均不含 API Key。导入时冲突的角色/素材会自动改名合并，已有 API Key 不会被覆盖。清理会删除 24 小时前的临时参考图与 30 天前的回收站条目，清空回收站会彻底删除所有回收站内容。旧历史/任务清理默认保留收藏与运行中的记录。'),
          storageResult ? h('div', { key: 'sres', className: cx('iwb-result-banner', storageResult.ok ? 'ok' : 'bad') }, storageResult.message) : null,
        ]),
      ]) : null,
      h('div', { key: 'probe', className: 'iwb-probe-row' }, [
        h('label', { key: 'l', className: 'iwb-check-row' }, [
          h('input', { key: 'i', type: 'checkbox', checked: !!draft.probe, onChange: function (e) { update('probe', e.target.checked) } }),
          h('span', { key: 't' }, '真实生成测试图（会调用当前 Provider，会计费）'),
        ]),
      ]),
      result ? h('div', { key: 'res', className: cx('iwb-result-banner', result.ok ? 'ok' : 'bad') }, result.message || (result.ok ? '通过' : '未通过')) : null,
    ])

  return h(React.Fragment, null, [
    h('div', { key: 'modal', className: 'iwb-modal-overlay', onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() } },
      h('div', { className: 'iwb-modal', ref: dialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-config-title' },
        h('div', { className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [h('div', { key: 'a', id: 'iwb-config-title', className: 'iwb-modal-title' }, '模型设置'), h('div', { key: 'b', className: 'iwb-modal-sub' }, '配置仅保存在本机；API Key 不会返回给页面')]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', onClick: onClose, title: '关闭', 'aria-label': '关闭模型设置' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        body,
        h('div', { className: 'iwb-modal-foot' }, [
          h('div', { key: 'left', className: 'iwb-foot-note' }, (currentProvider.label || '当前 Provider') + ' 最多 ' + (cap.maxRefs || 10) + ' 张参考图' + (cap.supportsTransparent === false ? '；不支持透明背景' : '；透明背景必须 PNG')),
          h('div', { key: 'actions', className: 'iwb-row' }, [
            h('button', { key: 'pref', type: 'button', className: 'iwb-btn', onClick: function () { setShowPreferences(true) } }, '全局创作偏好'),
            h('button', { key: 'budget', type: 'button', className: 'iwb-btn', onClick: function () { setShowBudget(true) } }, '预算与消费'),
            h('button', { key: 'test', type: 'button', className: 'iwb-btn', disabled: !draft || testing, onClick: function () { validate(!!(draft && draft.probe)) } },
              testing ? '测试中…' : (draft && draft.probe ? '真实测试连接' : '校验配置')),
            h('button', { key: 'save', type: 'button', className: 'iwb-btn primary', disabled: !draft || saving, onClick: save },
              saving ? '保存中…' : '保存配置'),
          ]),
        ]),
      ),
    ),
    showPreferences ? h(PreferencesModal, {
      key: 'preferences', open: true, toast: toast,
      onClose: function () { setShowPreferences(false) },
    }) : null,
    showBudget ? h(BudgetModal, {
      key: 'budget', open: true, toast: toast,
      sessionId: props.sessionId || '', projectId: props.projectId || '',
      onClose: function () { setShowBudget(false) },
    }) : null,
  ])
}

export { ConfigModal }
