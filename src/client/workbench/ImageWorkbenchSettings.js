// 设置页中的图片工作台配置。
import { cx } from '../shared/api.js'
import { formatBytes, storageSourceLabel } from '../shared/config-model.js'
import { ASPECTS, RESOLUTIONS } from '../shared/constants.js'
import { h, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'
import { BudgetSettingsCard } from '../modals/BudgetModal.js'
import { PreferencesModal } from '../modals/PreferencesModal.js'
import { OrganizeAdminCard } from './OrganizeAdminCard.js'
import { useWorkbenchSettings } from './useWorkbenchSettings.js'

function ImageWorkbenchSettings() {
  const ws = useWorkbenchSettings({ active: true })
  const {
    config, providers, draft, desc, defs, configKeys, providerId, storageDraft: storage, stats,
    loading, error, configWarning, dataWarnings,
    modelResult, storageResult, busy,
    historyDays, setHistoryDays, tasksDays, setTasksDays, retentionArmed, setRetentionArmed,
    updateDraft, updateConfigValue, switchProvider,
    saveModel, testModel, updateStorage, saveStorage, runRetentionCleanup,
  } = ws
  const backupRef = useRef(null)
  const [showPreferences, setShowPreferences] = useState(false)
  const result = storageResult || modelResult
  const load = ws.load
  const exportBackup = function () { return ws.exportBackup(true) }
  const importBackup = ws.importBackupFile
  const stateOptions = (ws.stateData && ws.stateData.options) || {}
  const promptAssist = stateOptions.promptAssist || null
  const roleAssist = stateOptions.roleAssist || null
  const visionAssist = stateOptions.visionAssist || null
  const creativeSkills = Array.isArray(stateOptions.creativeSkills) ? stateOptions.creativeSkills : []
  const testConnection = function () { return testModel(false) }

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
    dataWarnings && dataWarnings.length ? h('div', { key: 'data-warnings', className: 'iwb-error-banner' }, dataWarnings.join('；')) : null,
    h(BudgetSettingsCard, { key: 'budget' }),
    h('section', { key: 'preferences', className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'gear', size: 15 }), '全局创作偏好']),
        h('span', { key: 's', className: 'iwb-settings-card-sub' }, '跨项目 / 跨会话'),
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
        h('div', { key: 'hint', className: 'iwb-settings-hint' }, '默认画风、避免元素、光线 / 色彩偏好与负面反馈会进入提示词优化、灵感问答和 Agent 上下文；不会写入项目 Style Bible。'),
        h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
          h('button', { key: 'open', type: 'button', className: 'iwb-btn small', onClick: function () { setShowPreferences(true) } }, '编辑全局创作偏好'),
        ]),
      ]),
    ]),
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
        draft ? h('label', { key: 'auto-review', className: 'iwb-settings-check' }, [
          h('input', { type: 'checkbox', checked: !!draft.autoReviewAfterGenerate, onChange: function (e) { updateDraft({ autoReviewAfterGenerate: e.target.checked }) } }),
          '生成后自动 AI 评图（使用 DSH 视觉模型；不调用生图模型，默认关闭）',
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
          h('button', { key: 'test', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: testConnection }, busy === 'test' ? '校验中…' : '测试连接'),
        ]),
      ]),
    ]),
    h('section', { key: 'organize', className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'layers', size: 15 }), '自动整理与归档']),
        h('span', { key: 's', className: 'iwb-settings-card-sub' }, draft && draft.autoOrganizeAfterGenerate ? '已开启' : '默认关闭'),
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
        draft ? h('label', { key: 'master', className: 'iwb-settings-check' }, [
          h('input', { type: 'checkbox', checked: !!draft.autoOrganizeAfterGenerate, onChange: function (e) { updateDraft({ autoOrganizeAfterGenerate: e.target.checked }) } }),
          '生成完成后自动整理结果（不删除原图、不额外调用模型；默认关闭）',
        ]) : null,
        draft && draft.autoOrganizeAfterGenerate ? h('div', { key: 'sub', className: 'iwb-settings-grid2' }, [
          h('label', { key: 'tag', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: draft.autoOrganizeTag !== false, onChange: function (e) { updateDraft({ autoOrganizeTag: e.target.checked }) } }),
            '自动标签与分类建议',
          ]),
          h('label', { key: 'dup', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: draft.autoOrganizeDuplicate !== false, onChange: function (e) { updateDraft({ autoOrganizeDuplicate: e.target.checked }) } }),
            '重复 / 同参数检测（只标记）',
          ]),
          h('label', { key: 'thumb', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: draft.autoOrganizeThumbnail !== false, onChange: function (e) { updateDraft({ autoOrganizeThumbnail: e.target.checked }) } }),
            '生成缩略图 / 近似图索引',
          ]),
          h('label', { key: 'project', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: draft.autoOrganizeProject !== false, onChange: function (e) { updateDraft({ autoOrganizeProject: e.target.checked }) } }),
            '回填项目镜头候选结果',
          ]),
          h('label', { key: 'fav', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: !!draft.autoOrganizeFavorite, onChange: function (e) { updateDraft({ autoOrganizeFavorite: e.target.checked }) } }),
            '高分自动收藏（需 AI 评图分数）',
          ]),
          h('label', { key: 'final', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: !!draft.autoOrganizeFinal, onChange: function (e) { updateDraft({ autoOrganizeFinal: e.target.checked }) } }),
            '高分自动设为项目镜头定稿（不覆盖已有定稿）',
          ]),
          h('label', { key: 'lib', className: 'iwb-settings-check' }, [
            h('input', { type: 'checkbox', checked: !!draft.autoOrganizeLibrary, onChange: function (e) { updateDraft({ autoOrganizeLibrary: e.target.checked }) } }),
            '自动归档到本地素材库',
          ]),
          h('label', { key: 'score', className: 'iwb-settings-check' }, [
            h('span', { key: 'l' }, '高分阈值'),
            h('input', {
              key: 'i', type: 'number', min: 50, max: 100, className: 'iwb-input', style: { width: 84 },
              value: draft.autoOrganizeFavoriteScore || 85,
              onChange: function (e) { updateDraft({ autoOrganizeFavoriteScore: Number(e.target.value) || 85 }) },
            }),
          ]),
          h('label', { key: 'cat', className: 'iwb-settings-check' }, [
            h('span', { key: 'l' }, '素材归档分类'),
            h('select', {
              key: 's', className: 'iwb-input', style: { width: 140 },
              value: draft.autoOrganizeLibraryCategory || '',
              onChange: function (e) { updateDraft({ autoOrganizeLibraryCategory: e.target.value }) },
            }, [['', '自动判断'], ['outfits', '服饰'], ['scenes', '场景'], ['props', '道具'], ['hairs', '发型'], ['poses', '姿势']].map(function (opt) {
              return h('option', { key: opt[0], value: opt[0] }, opt[1])
            })),
          ]),
        ]) : null,
        h('div', { key: 'hint', className: 'iwb-settings-hint' }, '自动整理只复制到素材库或修改标签 / 收藏 / 项目关联，不移动或删除原始输出；可在生成结果卡片「更多操作 → 撤销自动整理」撤销。'),
        h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
          h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy, onClick: saveModel }, busy === 'model' ? '保存中…' : '保存自动整理设置'),
        ]),
      ]),
    ]),
    h(OrganizeAdminCard, { key: 'organize-admin' }),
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
    showPreferences ? h(PreferencesModal, {
      key: 'preferences', open: true,
      onClose: function () { setShowPreferences(false) },
    }) : null,
  ])
}

export { ImageWorkbenchSettings }
