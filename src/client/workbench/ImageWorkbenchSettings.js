// 设置中心：按任务分组成 生成与模型 / 预算与用量 / 创作偏好与自动化 / 数据与存储维护。
// 顶栏 ConfigModal 与 DSH 设置页共用这一套内容，避免两处入口的模型 / 存储 / 备份 / 自动化能力漂移。
import { cx } from '../shared/api.js'
import { capabilityPatchOfDraft, effectiveCapabilities, formatBytes, storageSourceLabel } from '../shared/config-model.js'
import { ASPECTS, ASPECT_LABELS, RESOLUTIONS } from '../shared/constants.js'
import { aspectBox } from '../shared/format.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'
import { BudgetSettingsCard } from '../modals/BudgetModal.js'
import { UsageSettingsCard } from '../modals/UsageModal.js'
import { PreferencesModal } from '../modals/PreferencesModal.js'
import { ModelPresetPanel } from './ModelPresetPanel.js'
import { OrganizeAdminCard } from './OrganizeAdminCard.js'
import { useWorkbenchSettings } from './useWorkbenchSettings.js'

const GROUP_TITLE_STYLE = { fontSize: 13, fontWeight: 600, color: 'var(--iwb-text)' }
const GROUP_HEAD_STYLE = { display: 'flex', flexDirection: 'column', gap: 3 }
const GROUP_STYLE = { display: 'flex', flexDirection: 'column', gap: 12 }

function ImageWorkbenchSettings(props) {
  const options = props || {}
  const ws = useWorkbenchSettings({
    active: options.active !== false,
    toast: options.toast,
    onSaved: options.onSaved,
    onStorageSaved: options.onStorageSaved,
  })
  const {
    draft, storageDraft: storage, stats,
    loading, error, configWarning, dataWarnings,
    automationResult, storageResult, busy,
    ready, dirty, modelDirty, automationDirty, storageDirty,
    historyDays, setHistoryDays, tasksDays, setTasksDays, retentionArmed, setRetentionArmed,
    cleanupArmed, setCleanupArmed,
    updateDraft, saveAutomation,
    updateStorage, resetStorageDefaults, saveStorage, runCleanup, runRetentionCleanup,
  } = ws
  const backupRef = useRef(null)
  const dirtyRef = useRef(false)
  const reportedRef = useRef(false)
  const onDirtyChange = options.onDirtyChange
  const [showPreferences, setShowPreferences] = useState(false)
  const load = ws.load
  const importBackup = ws.importBackupFile
  const exportBackup = ws.exportBackup
  const stateOptions = (ws.stateData && ws.stateData.options) || {}
  const promptAssist = stateOptions.promptAssist || null
  const roleAssist = stateOptions.roleAssist || null
  const visionAssist = stateOptions.visionAssist || null
  const creativeSkills = Array.isArray(stateOptions.creativeSkills) ? stateOptions.creativeSkills : []
  const storageStats = (storage && storage.stats) || stats || null

  useEffect(function () {
    if (reportedRef.current && dirtyRef.current === dirty) return
    reportedRef.current = true
    dirtyRef.current = dirty
    if (typeof onDirtyChange === 'function') onDirtyChange(dirty === true)
  }, [dirty, onDirtyChange])

  const currentProvider = ws.currentProvider || {}
  const pageClass = 'iwb-settings-page' + (options.variant === 'modal' ? ' in-modal' : '')
  const storageInfo = (storage && storage.current) || null
  const storageControllable = !!(storageInfo && storageInfo.controllable)
  const cap = effectiveCapabilities((currentProvider && currentProvider.capabilities) || {}, draft ? capabilityPatchOfDraft(draft) : null)
  const capResolutions = (Array.isArray(cap.resolutions) && cap.resolutions.length) ? cap.resolutions : RESOLUTIONS
  const capAspects = (Array.isArray(cap.aspects) && cap.aspects.length) ? cap.aspects : ASPECTS
  const capFormats = (Array.isArray(cap.outputFormats) && cap.outputFormats.length) ? cap.outputFormats : ['png', 'jpeg']
  const capBackgroundsRaw = (Array.isArray(cap.backgrounds) && cap.backgrounds.length) ? cap.backgrounds : ['opaque', 'transparent', 'auto']
  const capBackgrounds = cap.supportsTransparent === false
    ? capBackgroundsRaw.filter(function (b) { return b !== 'transparent' })
    : capBackgroundsRaw
  const usableBackgrounds = capBackgrounds.length ? capBackgrounds : ['opaque']

  if (loading && !draft) {
    return h('div', { className: pageClass }, h('div', { className: 'iwb-settings-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '读取配置中…']))
  }
  if (error && !draft) {
    return h('div', { className: pageClass }, h('div', { className: 'iwb-error-banner' }, [
      h('span', { key: 't' }, '读取配置失败：' + error),
      h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: load }, '重试'),
    ]))
  }

  function group(key, title, hint, children) {
    return h('section', { key: key, className: 'iwb-settings-group', style: GROUP_STYLE }, [
      h('div', { key: 'head', className: 'iwb-settings-group-head', style: GROUP_HEAD_STYLE }, [
        h('div', { key: 't', className: 'iwb-settings-group-title', style: GROUP_TITLE_STYLE }, title),
        hint ? h('div', { key: 'h', className: 'iwb-settings-hint' }, hint) : null,
      ]),
      children,
    ])
  }

  function card(key, icon, title, sub, body) {
    return h('section', { key: key, className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: icon, size: 15 }), title]),
        sub ? h('span', { key: 's', className: 'iwb-settings-card-sub' }, sub) : null,
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, body),
    ])
  }

  const modelGroup = draft ? group('group-model', '生成与模型', '模型预设、默认生成参数与连接校验；保存只影响模型与默认生成参数。', [
    card('model', 'sparkles', '模型服务', draft && draft.hasKey ? ('Key ' + (draft.keyHint || '已保存')) : '未配置 Key', [
      h(ModelPresetPanel, { key: 'presets', ws: ws }),
    ]),
    card('defaults', 'image', '默认生成参数', modelDirty ? '有未保存的模型 / 默认参数修改' : '随「保存模型配置」一起保存', [
      h('div', { key: 'grid', className: 'iwb-settings-grid2' }, [
        h(Field, { key: 'res', label: '默认分辨率' },
          h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { updateDraft({ resolution: e.target.value }) } },
            capResolutions.map(function (r) { return h('option', { key: r, value: r }, r) }))),
        h(Field, { key: 'fmt', label: '输出格式' },
          h('select', { className: 'iwb-input', value: draft.outputFormat, onChange: function (e) { updateDraft({ outputFormat: e.target.value }) } },
            capFormats.map(function (f) { return h('option', { key: f, value: f }, String(f).toUpperCase()) }))),
        h(Field, { key: 'bg', label: '背景类型', hint: '透明背景必须使用 PNG；是否支持取决于当前 Provider' },
          h('select', { className: 'iwb-input', value: draft.background, onChange: function (e) { updateDraft({ background: e.target.value }) } },
            usableBackgrounds.map(function (b) {
              const label = b === 'transparent' ? '透明背景' : b === 'auto' ? '自动判断' : '不透明背景'
              return h('option', { key: b, value: b }, label)
            }))),
        h(Field, { key: 'watermark', label: '水印' },
          h('select', { className: 'iwb-input', value: draft.watermark ? '1' : '0', onChange: function (e) { updateDraft({ watermark: e.target.value === '1' }) } },
            [['1', '添加水印'], ['0', '不添加水印']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
        h(Field, { key: 'maxc', label: '实际提示词上限（字）', hint: '完整提示词超出时自动压缩为精简版发送' },
          h('input', { type: 'number', min: 100, max: 2000, className: 'iwb-input', value: draft.promptMaxChars, onChange: function (e) { updateDraft({ promptMaxChars: e.target.value }) } })),
        h(Field, { key: 'comp', label: '提示词压缩' },
          h('select', { className: 'iwb-input', value: draft.compactPrompt ? '1' : '0', onChange: function (e) { updateDraft({ compactPrompt: e.target.value === '1' }) } },
            [['1', '开启（推荐）'], ['0', '关闭，完整发送']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
        h(Field, { key: 'safety', label: '安全标识（可选）', hint: '按服务商文档用于安全标识，通常留空' },
          h('input', { type: 'text', className: 'iwb-input', value: draft.safetyIdentifier, onChange: function (e) { updateDraft({ safetyIdentifier: e.target.value }) } })),
      ]),
      h(Field, { key: 'asp', label: '默认画幅' },
        h('div', { className: 'iwb-aspect-grid' }, capAspects.map(function (a) {
          const box = aspectBox(a)
          return h('button', {
            key: a, type: 'button',
            className: cx('iwb-aspect-btn', draft.aspect === a && 'active'),
            'aria-pressed': draft.aspect === a,
            title: a + ' · ' + (ASPECT_LABELS[a] || a),
            onClick: function () { updateDraft({ aspect: a }) },
          }, [
            h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
              h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
            h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
          ])
        }))),
      h('label', { key: 'agent-confirm', className: 'iwb-settings-check' }, [
        h('input', { type: 'checkbox', checked: !!draft.agentConfirmBeforeGenerate, onChange: function (e) { updateDraft({ agentConfirmBeforeGenerate: e.target.checked }) } }),
        'Agent 生图二次确认（默认开启；调用模型前先返回提示词预览与确认令牌）',
      ]),
      h('label', { key: 'auto-review', className: 'iwb-settings-check' }, [
        h('input', { type: 'checkbox', checked: !!draft.autoReviewAfterGenerate, onChange: function (e) { updateDraft({ autoReviewAfterGenerate: e.target.checked }) } }),
        '生成后自动 AI 评图（使用 DSH 视觉模型；不调用生图模型，默认关闭）',
      ]),
      h('div', { key: 'hint', className: 'iwb-settings-hint' }, '以上默认参数随模型预设一起保存：点击上方「保存模型配置」生效。自动整理相关设置在「创作偏好与自动化」中单独保存。'),
    ]),
    (promptAssist || roleAssist || visionAssist || creativeSkills.length) ? card('assist', 'chat', 'AI 辅助模型状态', '使用 DSH 当前对话模型', [
      promptAssist ? h('div', { key: 'prompt', className: 'iwb-settings-hint' }, promptAssist.available ? ('提示词 AI 优化使用 DSH 对话模型：' + (promptAssist.model || '当前模型')) : '提示词 AI 优化当前不可用（DSH 未选择对话模型）') : null,
      roleAssist ? h('div', { key: 'role', className: 'iwb-settings-hint' }, roleAssist.available
        ? ('角色 AI 助手使用 DSH 对话模型：' + (roleAssist.model || '当前模型') + (roleAssist.visionAvailable ? ' · 支持结合参考图识别' : (' · ' + (roleAssist.visionReason || '当前模型不支持图片识别，可使用 AI 润色'))))
        : '角色 AI 助手当前不可用（DSH 未选择对话模型）') : null,
      visionAssist ? h('div', { key: 'vision', className: 'iwb-settings-hint' }, visionAssist.available
        ? (visionAssist.visionAvailable
          ? ('AI 评图 / 参考图理解可用：' + (visionAssist.model || '当前对话模型'))
          : ('AI 评图 / 参考图理解不可用：' + (visionAssist.visionReason || '当前对话模型不支持图片输入')))
        : 'AI 评图 / 参考图理解不可用：DSH 未选择对话模型') : null,
      creativeSkills.length ? h('div', { key: 'skills', className: 'iwb-settings-hint' }, 'DSH 创作 Skills 已注册：' + creativeSkills.map(function (s) { return s.name }).join(' · ')) : null,
    ]) : null,
  ]) : h('div', { key: 'group-model', className: 'iwb-settings-hint' }, '没有可编辑的模型预设；请重试读取配置。')

  const budgetGroup = group('group-budget', '预算与用量', '费用上限、拦截策略与按模型统计的用量。', [
    h(BudgetSettingsCard, { key: 'budget', sessionId: options.sessionId || '', projectId: options.projectId || '' }),
    h(UsageSettingsCard, { key: 'usage' }),
  ])

  const automationGroup = draft ? group('group-automation', '创作偏好与自动化', '跨项目创作偏好、生成后的自动整理与整理记录维护。', [
    card('preferences', 'gear', '全局创作偏好', '跨项目 / 跨会话', [
      h('div', { key: 'hint', className: 'iwb-settings-hint' }, '默认画风、避免元素、光线 / 色彩偏好与负面反馈会进入提示词优化、灵感问答和 Agent 上下文；不会写入项目 Style Bible。'),
      h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
        h('button', { key: 'open', type: 'button', className: 'iwb-btn small', onClick: function () { setShowPreferences(true) } }, '编辑全局创作偏好'),
      ]),
    ]),
    card('organize', 'layers', '自动整理与归档', draft && draft.autoOrganizeAfterGenerate ? '已开启' : '默认关闭', [
      h('label', { key: 'master', className: 'iwb-settings-check' }, [
        h('input', { type: 'checkbox', checked: !!draft.autoOrganizeAfterGenerate, onChange: function (e) { updateDraft({ autoOrganizeAfterGenerate: e.target.checked }) } }),
        '生成完成后自动整理结果（不删除原图、不额外调用模型；默认关闭）',
      ]),
      draft.autoOrganizeAfterGenerate ? h('div', { key: 'sub', className: 'iwb-settings-grid2' }, [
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
      h('div', { key: 'hint', className: 'iwb-settings-hint' }, '自动整理只复制到素材库或修改标签 / 收藏 / 项目关联，不移动或删除原始输出；可在「自动整理记录与维护」或生成结果卡片「更多操作 → 撤销自动整理」撤销。'),
      h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy || !ready, onClick: saveAutomation }, busy === 'automation' ? '保存中…' : '保存自动整理设置'),
        h('span', { key: 'state', className: 'iwb-settings-hint' }, automationDirty ? '有未保存的自动整理修改' : '自动整理设置已与本机配置一致'),
      ]),
      automationResult ? h('div', { key: 'res', className: cx('iwb-settings-msg', automationResult.ok ? 'ok' : 'bad') }, automationResult.message) : null,
    ]),
    h(OrganizeAdminCard, { key: 'organize-admin' }),
  ]) : h('div', { key: 'group-automation', className: 'iwb-settings-hint' }, '读取到模型预设后才能编辑自动整理设置。')

  const storageGroup = group('group-storage', '数据与存储维护', '存储位置、备份导入导出与一次性清理。', [
    card('storage', 'folder', '存储位置', storage ? storageSourceLabel(storageInfo) : '', [
      storage ? h('div', { key: 'fields', className: 'iwb-settings-grid2' }, [
        h(Field, { key: 'root', label: '数据根目录', hint: '默认 ' + (storage.defaultRoot || (storageInfo && storageInfo.defaultRoot) || '') },
          h('input', {
            type: 'text', className: 'iwb-input', value: storage.root || '',
            disabled: !storageControllable,
            onChange: function (e) { updateStorage('root', e.target.value) },
          })),
        h(Field, { key: 'lib', label: '本地素材库目录', hint: '留空 = 数据根目录/library' },
          h('input', {
            type: 'text', className: 'iwb-input', value: storage.libraryDir || '', placeholder: '留空使用默认位置',
            disabled: !storageControllable,
            onChange: function (e) { updateStorage('libraryDir', e.target.value) },
          })),
        h(Field, { key: 'out', label: '生成图片目录', hint: '留空 = 数据根目录/outputs' },
          h('input', {
            type: 'text', className: 'iwb-input', value: storage.outputsDir || '', placeholder: '留空使用默认位置',
            disabled: !storageControllable,
            onChange: function (e) { updateStorage('outputsDir', e.target.value) },
          })),
      ]) : null,
      storageInfo && storageInfo.source === 'env'
        ? h('div', { key: 'env', className: 'iwb-settings-hint' }, '当前由环境变量 ' + storageInfo.envName + ' 控制；如需在页面修改，请先移除该环境变量并重启 DSH。')
        : h('div', { key: 'hint', className: 'iwb-settings-hint' }, '修改后本地素材、生成图片、角色库、历史与配置会使用新位置；素材库 / 生成图片目录留空则跟随数据根目录。'),
      storageInfo ? h('div', { key: 'cur', className: 'iwb-settings-hint' }, '当前生效：素材 ' + (storageInfo.libraryRoot || '') + ' · 图片 ' + (storageInfo.outputsRoot || '')) : null,
      storage ? h('label', { key: 'migrate', className: 'iwb-settings-check' }, [
        h('input', {
          type: 'checkbox', checked: !!storage.migrate, disabled: !storageControllable,
          onChange: function (e) { updateStorage('migrate', e.target.checked) },
        }),
        '迁移现有数据到新位置（先复制校验，全部成功后再切换；目标目录需为空；不勾选则直接使用新位置）',
      ]) : null,
      storageStats ? h('div', { key: 'stats', className: 'iwb-storage-stats' }, [
        h('span', { key: 'lib' }, '素材库 ' + formatBytes(storageStats.library && storageStats.library.bytes)),
        h('span', { key: 'out' }, '生成图片 ' + formatBytes(storageStats.outputs && storageStats.outputs.bytes)),
        h('span', { key: 'wb' }, '工作台 ' + formatBytes(storageStats.workbench && storageStats.workbench.bytes)),
        h('span', { key: 'tmp' }, '临时文件 ' + formatBytes(storageStats.tmp && storageStats.tmp.bytes)),
        h('span', { key: 'trash' }, '回收站 ' + formatBytes(
          ((storageStats.trash && storageStats.trash.library && storageStats.trash.library.bytes) || 0) +
          ((storageStats.trash && storageStats.trash.roles && storageStats.trash.roles.bytes) || 0) +
          ((storageStats.trash && storageStats.trash.history && storageStats.trash.history.bytes) || 0)
        )),
      ]) : null,
      h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
        h('button', { key: 'def', type: 'button', className: 'iwb-btn small', disabled: !storageControllable || !!busy, onClick: resetStorageDefaults }, '填入默认路径'),
        h('button', { key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !storageControllable || !!busy || !ready, onClick: saveStorage }, busy === 'storage' ? '应用中…' : '应用存储位置'),
        storageDirty ? h('span', { key: 'state', className: 'iwb-settings-hint' }, '有未应用的存储位置修改') : null,
      ]),
      storage && !storageControllable ? h('div', { key: 'ro', className: 'iwb-settings-hint' }, '当前存储位置由环境变量或测试模式固定，无法在界面修改。') : null,
    ]),
    card('maintenance', 'trash', '备份与清理', '一次性操作，不改变自动保留策略', [
      h('input', {
        key: 'file', ref: backupRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
        onChange: function (e) { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) importBackup(file) },
      }),
      h('div', { key: 'backup', className: 'iwb-settings-actions' }, [
        h('button', { key: 'std', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { exportBackup(false) } }, busy === 'backup' ? '导出中…' : '导出标准备份（ZIP）'),
        h('button', { key: 'full', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { exportBackup(true) } }, busy === 'backup' ? '导出中…' : '导出完整备份（含图片 / 历史）'),
        h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { if (backupRef.current) backupRef.current.click() } }, busy === 'import' ? '导入中…' : '导入备份（ZIP）'),
      ]),
      h('div', { key: 'clean', className: 'iwb-settings-actions' }, [
        h('button', { key: 'expired', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { runCleanup('expired') } }, busy === 'expired' ? '清理中…' : '清理过期文件'),
        h('button', {
          key: 'empty', type: 'button', className: cx('iwb-btn small', cleanupArmed && 'danger confirm'), disabled: !!busy,
          onClick: function () {
            if (!cleanupArmed) { setCleanupArmed(true); return }
            setCleanupArmed(false)
            runCleanup('all')
          },
        }, cleanupArmed ? '确认清空回收站' : '清空回收站'),
      ]),
      h('div', { key: 'retention', className: 'iwb-settings-actions' }, [
        h('label', { key: 'h', className: 'iwb-settings-check' }, [
          h('span', { key: 'l' }, '本次清理：历史保留天数'),
          h('input', {
            key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 100 },
            value: historyDays, placeholder: '本次不清理',
            onChange: function (e) { setHistoryDays(e.target.value); setRetentionArmed(false) },
          }),
        ]),
        h('label', { key: 't', className: 'iwb-settings-check' }, [
          h('span', { key: 'l' }, '本次清理：任务保留天数'),
          h('input', {
            key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 100 },
            value: tasksDays, placeholder: '本次不清理',
            onChange: function (e) { setTasksDays(e.target.value); setRetentionArmed(false) },
          }),
        ]),
        h('button', {
          key: 'go', type: 'button', className: cx('iwb-btn small', retentionArmed && 'danger confirm'), disabled: !!busy,
          onClick: runRetentionCleanup,
        }, busy === 'retention' ? '清理中…' : (retentionArmed ? '确认清理旧历史/任务' : '清理旧历史/任务')),
      ]),
      h('div', { key: 'retention-hint', className: 'iwb-settings-hint' }, '上面两个天数只是本次清理的参数：点击「清理旧历史/任务」时按此执行一次，不会保存、也不会变成自动保留策略；留空表示本次不清理该项。默认保留收藏与运行中的记录。'),
      h('div', { key: 'maint-hint', className: 'iwb-settings-hint' }, '标准备份包含角色库、素材库、项目 / 模板与脱敏配置；完整备份额外包含生成图片（outputs）与历史记录（history.jsonl）；两者均不含 API Key。导入时冲突的角色 / 素材会自动改名合并，已有 API Key 不会被覆盖。清理过期文件会删除 24 小时前的临时参考图与 30 天前的回收站条目；清空回收站会彻底删除所有回收站内容。'),
      storageResult ? h('div', { key: 'res', className: cx('iwb-settings-msg', storageResult.ok ? 'ok' : 'bad') }, storageResult.message) : null,
    ]),
  ])

  return h('div', { className: pageClass }, [
    configWarning ? h('div', { key: 'config-warning', className: 'iwb-error-banner' }, configWarning) : null,
    dataWarnings && dataWarnings.length ? h('div', { key: 'data-warnings', className: 'iwb-error-banner' }, dataWarnings.join('；')) : null,
    error ? h('div', { key: 'load-error', className: 'iwb-error-banner' }, [
      h('span', { key: 't' }, '读取配置失败：' + error + '；已禁止保存，避免覆盖本机现有设置。'),
      h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: load }, '重试'),
    ]) : null,
    modelGroup,
    budgetGroup,
    automationGroup,
    storageGroup,
    showPreferences ? h(PreferencesModal, {
      key: 'preferences', open: true, toast: options.toast,
      onClose: function () { setShowPreferences(false) },
    }) : null,
  ])
}

export { ImageWorkbenchSettings }
