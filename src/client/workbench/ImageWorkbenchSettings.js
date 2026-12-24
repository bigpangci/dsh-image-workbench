// 设置中心：只保留持久配置，按 模型 / 自动化与偏好 / 数据与存储 三个标签页组织。
// 预算与用量在顶栏「费用与用量」，备份清理与整理维护在顶栏「维护」；顶栏 ConfigModal 与 DSH 设置页共用此内容。
import { apiGet, apiPut, cx } from '../shared/api.js'
import { capabilityPatchOfDraft, effectiveCapabilities, formatBytes, stableStringify, storageSourceLabel } from '../shared/config-model.js'
import { ASPECTS, ASPECT_LABELS, RESOLUTIONS } from '../shared/constants.js'
import { aspectBox } from '../shared/format.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'
import { EMPTY_PREFERENCES, PreferencesFields } from '../modals/PreferencesModal.js'
import { ModelPresetPanel } from './ModelPresetPanel.js'
import { useWorkbenchSettings } from './useWorkbenchSettings.js'

const GROUP_STYLE = { display: 'flex', flexDirection: 'column', gap: 12 }
const SETTINGS_TABS = [
  { id: 'model', label: '生成与模型' },
  { id: 'automation', label: '自动化与偏好' },
  { id: 'storage', label: '数据与存储' },
]

function ImageWorkbenchSettings(props) {
  const options = props || {}
  const active = options.active !== false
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
    updateDraft, saveAll,
    updateStorage, resetStorageDefaults, saveStorage,
  } = ws
  const dirtyRef = useRef(false)
  const reportedRef = useRef(false)
  const onDirtyChange = options.onDirtyChange
  const [tab, setTab] = useState('model')
  const [prefForm, setPrefForm] = useState(EMPTY_PREFERENCES)
  const [prefBaseline, setPrefBaseline] = useState(EMPTY_PREFERENCES)
  const [prefLoading, setPrefLoading] = useState(false)
  const [prefReady, setPrefReady] = useState(false)
  const [prefBusy, setPrefBusy] = useState(false)
  const [prefError, setPrefError] = useState('')
  const [prefReload, setPrefReload] = useState(0)
  const load = ws.load
  const storageStats = (storage && storage.stats) || stats || null
  const prefDirty = prefReady && stableStringify(prefForm) !== stableStringify(prefBaseline)
  const anyDirty = dirty || prefDirty

  useEffect(function () {
    if (!active) return undefined
    let alive = true
    setPrefLoading(true)
    setPrefError('')
    apiGet('/preferences').then(function (r) {
      if (!alive) return
      const p = (r && r.preferences) || {}
      const next = {
        defaultStyle: p.defaultStyle || '',
        avoid: p.avoid || '',
        lighting: p.lighting || '',
        color: p.color || '',
        negativeFeedback: p.negativeFeedback || '',
      }
      setPrefForm(next)
      setPrefBaseline(next)
      setPrefReady(true)
      if (r && r.warning) setPrefError(r.warning)
    }).catch(function (e) {
      if (!alive) return
      setPrefReady(false)
      setPrefError(String((e && e.message) || e))
    }).finally(function () { if (alive) setPrefLoading(false) })
    return function () { alive = false }
  }, [active, prefReload])

  useEffect(function () {
    if (reportedRef.current && dirtyRef.current === anyDirty) return
    reportedRef.current = true
    dirtyRef.current = anyDirty
    if (typeof onDirtyChange === 'function') onDirtyChange(anyDirty === true)
  }, [anyDirty, onDirtyChange])

  function updatePref(field, value) {
    setPrefForm(function (prev) { return Object.assign({}, prev, { [field]: value }) })
  }

  async function savePrefs() {
    if (prefBusy || !prefReady) return false
    setPrefBusy(true)
    setPrefError('')
    try {
      const r = await apiPut('/preferences', prefForm)
      const p = (r && r.preferences) || prefForm
      const next = {
        defaultStyle: p.defaultStyle || '',
        avoid: p.avoid || '',
        lighting: p.lighting || '',
        color: p.color || '',
        negativeFeedback: p.negativeFeedback || '',
      }
      setPrefForm(next)
      setPrefBaseline(next)
      if (typeof options.toast === 'function') options.toast('全局创作偏好已保存', 'success')
      return true
    } catch (e) {
      const message = '保存偏好失败：' + String((e && e.message) || e)
      setPrefError(message)
      if (typeof options.toast === 'function') options.toast(message, 'error')
      return false
    } finally { setPrefBusy(false) }
  }

  async function saveEverything() {
    if (busy || prefBusy) return
    if (modelDirty || automationDirty) await saveAll()
    if (prefDirty) await savePrefs()
  }

  const currentProvider = ws.currentProvider || {}
  const pageClass = 'iwb-settings-page' + (options.variant === 'modal' ? ' in-modal' : '')
  const storageInfo = (storage && storage.current) || null
  const storageControllable = !!(storageInfo && storageInfo.controllable)
  const cap = effectiveCapabilities(
    draft && draft.capabilitiesResolved ? draft.capabilitiesResolved : ((currentProvider && currentProvider.capabilities) || {}),
    draft ? capabilityPatchOfDraft(draft) : null,
  )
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

  function pane(key, hint, children) {
    return h('section', { key: key, className: 'iwb-settings-group', style: GROUP_STYLE }, [
      hint ? h('div', { key: 'h', className: 'iwb-settings-pane-hint' }, hint) : null,
      children,
    ])
  }

  function card(key, icon, title, sub, body, collapsed) {
    if (collapsed) {
      return h('details', { key: key, className: 'iwb-settings-card iwb-settings-details' }, [
        h('summary', { key: 'h', className: 'iwb-settings-card-head' }, [
          h('span', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: icon, size: 15 }), title]),
          sub ? h('span', { key: 's', className: 'iwb-settings-card-sub' }, sub) : null,
        ]),
        h('div', { key: 'body', className: 'iwb-settings-card-body' }, body),
      ])
    }
    return h('section', { key: key, className: 'iwb-settings-card' }, [
      h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
        h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: icon, size: 15 }), title]),
        sub ? h('span', { key: 's', className: 'iwb-settings-card-sub' }, sub) : null,
      ]),
      h('div', { key: 'body', className: 'iwb-settings-card-body' }, body),
    ])
  }

  const modelGroup = draft ? pane('group-model', '模型预设与默认生成参数；修改后在页面底部点击「保存修改」。', [
    card('model', 'sparkles', '模型服务', draft && draft.hasKey ? ('Key ' + (draft.keyHint || '已保存')) : '未配置 Key', [
      h(ModelPresetPanel, { key: 'presets', ws: ws }),
    ]),
    card('defaults', 'image', '默认生成参数', modelDirty ? '有未保存的修改' : '随页面底部「保存修改」保存', [
      h('div', { key: 'grid', className: 'iwb-settings-grid2' }, [
        h(Field, { key: 'res', label: '默认分辨率', hint: '5.5 下 1K / 1.5K 同档价（¥0.13），1.5K 约 2.4× 像素；2K 为下一档（¥0.23）；具体以预算页计费口径为准' },
          h('select', { className: 'iwb-input', value: draft.resolution, onChange: function (e) { updateDraft({ resolution: e.target.value }) } },
            capResolutions.map(function (r) { return h('option', { key: r, value: r }, r) }))),
        h(Field, { key: 'fmt', label: '输出格式' },
          h('select', { className: 'iwb-input', value: draft.outputFormat, onChange: function (e) { updateDraft({ outputFormat: e.target.value }) } },
            capFormats.map(function (f) { return h('option', { key: f, value: f }, String(f).toUpperCase()) }))),
      ]),
      h('details', { key: 'advanced', className: 'iwb-config-section' }, [
        h('summary', { key: 's' }, '高级参数（背景类型 / 水印 / 提示词压缩）'),
        h('div', { key: 'g', className: 'iwb-settings-grid2', style: { marginTop: 12 } }, [
          h(Field, { key: 'bg', label: '背景类型', hint: '透明背景必须使用 PNG；是否支持取决于当前 Provider' },
            h('select', { className: 'iwb-input', value: draft.background, onChange: function (e) { updateDraft({ background: e.target.value }) } },
              usableBackgrounds.map(function (b) {
                const label = b === 'transparent' ? '透明背景' : b === 'auto' ? '自动判断' : '不透明背景'
                return h('option', { key: b, value: b }, label)
              }))),
          h(Field, { key: 'watermark', label: '水印' },
            h('select', { className: 'iwb-input', value: draft.watermark ? '1' : '0', onChange: function (e) { updateDraft({ watermark: e.target.value === '1' }) } },
              [['1', '添加水印'], ['0', '不添加水印']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'responseFormat', label: '返回方式', hint: 'url：生成后立即下载（推荐）；b64_json：兼容无法访问结果 URL 的代理 / 网络环境' },
            h('select', { className: 'iwb-input', value: draft.responseFormat === 'b64_json' ? 'b64_json' : 'url', onChange: function (e) { updateDraft({ responseFormat: e.target.value }) } },
              [['url', 'URL（推荐）'], ['b64_json', 'Base64（兼容）']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
          h(Field, { key: 'maxc', label: '实际提示词上限（字）', hint: '完整提示词超出时自动压缩；官方建议中文描述不超过 300 字' },
            h('input', { type: 'number', min: 100, max: 2000, className: 'iwb-input', value: draft.promptMaxChars, onChange: function (e) { updateDraft({ promptMaxChars: e.target.value }) } })),
          h(Field, { key: 'comp', label: '提示词压缩' },
            h('select', { className: 'iwb-input', value: draft.compactPrompt ? '1' : '0', onChange: function (e) { updateDraft({ compactPrompt: e.target.value === '1' }) } },
              [['1', '开启（推荐）'], ['0', '关闭，完整发送']].map(function (x) { return h('option', { key: x[0], value: x[0] }, x[1]) }))),
        ]),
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
      h('div', { key: 'hint', className: 'iwb-settings-hint' }, '生成相关默认参数修改后，在页面底部点击「保存修改」生效。'),
    ]),
  ]) : h('div', { key: 'group-model', className: 'iwb-settings-hint' }, '没有可编辑的模型预设；请重试读取配置。')

  const automationGroup = draft ? pane('group-automation', '全局创作偏好、Agent 与评图行为、生成后的自动整理。', [
    card('preferences', 'gear', '全局创作偏好', prefDirty ? '有未保存的修改' : '跨项目 / 跨会话', [
      prefLoading && !prefReady
        ? h('div', { key: 'loading', className: 'iwb-settings-hint' }, '读取偏好中…')
        : prefReady
          ? h(PreferencesFields, { key: 'fields', form: prefForm, onUpdate: updatePref })
          : h('div', { key: 'err', className: 'iwb-settings-hint' }, [
            h('span', { key: 'm' }, (prefError ? ('读取偏好失败：' + prefError) : '读取偏好失败')),
            h('button', { key: 'retry', type: 'button', className: 'iwb-btn small', onClick: function () { setPrefReload(function (v) { return v + 1 }) } }, '重新读取'),
          ]),
      prefError && prefReady && !prefDirty ? h('div', { key: 'warn', className: 'iwb-settings-hint' }, prefError) : null,
      prefError && prefReady && prefDirty ? h('div', { key: 'save-err', className: 'iwb-settings-msg bad' }, prefError) : null,
      h('div', { key: 'hint', className: 'iwb-settings-hint' }, '默认画风、避免元素、光线 / 色彩偏好与负面反馈会进入提示词优化、灵感问答和 Agent 上下文；不会写入项目 Style Bible。修改后点击页面底部「保存修改」。'),
      h('div', { key: 'actions', className: 'iwb-settings-actions' }, [
        h('button', { key: 'clear', type: 'button', className: 'iwb-btn small', disabled: !prefReady || prefBusy, onClick: function () { setPrefForm(Object.assign({}, EMPTY_PREFERENCES)); if (typeof options.toast === 'function') options.toast('已清空偏好字段，点击「保存修改」生效', 'success') } }, '清空偏好字段'),
      ]),
    ]),
    card('agent-ai', 'chat', 'Agent 与评图', '使用 DSH 当前对话 / 视觉模型', [
      h('label', { key: 'agent-confirm', className: 'iwb-settings-check' }, [
        h('input', { type: 'checkbox', checked: !!draft.agentConfirmBeforeGenerate, onChange: function (e) { updateDraft({ agentConfirmBeforeGenerate: e.target.checked }) } }),
        'Agent 生图二次确认（默认开启；调用模型前先返回提示词预览与确认令牌）',
      ]),
      h('label', { key: 'auto-review', className: 'iwb-settings-check' }, [
        h('input', { type: 'checkbox', checked: !!draft.autoReviewAfterGenerate, onChange: function (e) { updateDraft({ autoReviewAfterGenerate: e.target.checked }) } }),
        '生成后自动 AI 评图（使用 DSH 视觉模型；不调用生图模型，默认关闭）',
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
      h('div', { key: 'hint', className: 'iwb-settings-hint' }, '自动整理只复制到素材库或修改标签 / 收藏 / 项目关联，不移动或删除原始输出；可在顶栏「维护」或生成结果大图的「操作 → 撤销自动整理」撤销。修改后点击页面底部「保存修改」。'),
      automationResult ? h('div', { key: 'res', className: cx('iwb-settings-msg', automationResult.ok ? 'ok' : 'bad') }, automationResult.message) : null,
    ]),
  ]) : h('div', { key: 'group-automation', className: 'iwb-settings-hint' }, '读取到模型预设后才能编辑自动整理设置。')

  const storageGroup = pane('group-storage', '存储位置与占用统计；备份、清理与整理维护在顶栏「维护」。', [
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
      storageResult ? h('div', { key: 'res', className: cx('iwb-settings-msg', storageResult.ok ? 'ok' : 'bad') }, storageResult.message) : null,
    ]),
  ])

  const activeTab = SETTINGS_TABS.some(function (t) { return t.id === tab }) ? tab : 'model'
  const dirtyByTab = { model: !!modelDirty, automation: !!(automationDirty || prefDirty), storage: !!storageDirty }
  const panes = { model: modelGroup, automation: automationGroup, storage: storageGroup }

  function selectTab(nextId, focus) {
    setTab(nextId)
    if (!focus) return
    const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById('iwb-settings-tab-' + nextId) : null
    if (el && typeof el.focus === 'function') el.focus()
  }

  const tabBar = h('div', { key: 'tabs', className: 'iwb-settings-tabs', role: 'tablist', 'aria-label': '设置分类' }, SETTINGS_TABS.map(function (t) {
    const active = activeTab === t.id
    return h('button', {
      key: t.id, type: 'button', role: 'tab', id: 'iwb-settings-tab-' + t.id,
      'aria-selected': active, 'aria-controls': 'iwb-settings-pane-' + t.id,
      tabIndex: active ? 0 : -1,
      className: cx('iwb-settings-tab', active && 'active'),
      onClick: function () { selectTab(t.id) },
      onKeyDown: function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        e.preventDefault()
        const idx = SETTINGS_TABS.findIndex(function (x) { return x.id === t.id })
        const next = SETTINGS_TABS[(idx + (e.key === 'ArrowRight' ? 1 : SETTINGS_TABS.length - 1)) % SETTINGS_TABS.length]
        selectTab(next.id, true)
      },
    }, [
      h('span', { key: 'l' }, t.label),
      dirtyByTab[t.id] ? h('span', { key: 'd', className: 'iwb-settings-tab-dot', title: '有未保存的修改', 'aria-label': '有未保存的修改' }) : null,
    ])
  }))

  const saveParts = []
  if (modelDirty) saveParts.push('模型与生成参数')
  if (automationDirty) saveParts.push('自动化')
  if (prefDirty) saveParts.push('创作偏好')
  const saveError = (ws.modelResult && ws.modelResult.ok === false && ws.modelResult.message)
    || (automationResult && automationResult.ok === false && automationResult.message)
    || (prefDirty && prefError ? prefError : '')
  const saveBusy = busy === 'model' || busy === 'automation' || prefBusy
  const saveBar = saveParts.length ? h('div', { key: 'savebar', className: 'iwb-settings-savebar', role: 'status' }, [
    h('div', { key: 'tx', className: 'iwb-settings-savebar-text' }, [
      h('span', { key: 'l' }, '未保存：' + saveParts.join('、')),
      saveError ? h('span', { key: 'e', className: 'iwb-settings-savebar-err' }, saveError) : null,
    ]),
    h('button', {
      key: 'save', type: 'button', className: 'iwb-btn primary small', disabled: !!busy || prefBusy || !ready, onClick: saveEverything,
    }, saveBusy ? '保存中…' : '保存修改'),
  ]) : null

  return h('div', { className: pageClass }, [
    configWarning ? h('div', { key: 'config-warning', className: 'iwb-error-banner' }, configWarning) : null,
    dataWarnings && dataWarnings.length ? h('div', { key: 'data-warnings', className: 'iwb-error-banner' }, dataWarnings.join('；')) : null,
    error ? h('div', { key: 'load-error', className: 'iwb-error-banner' }, [
      h('span', { key: 't' }, '读取配置失败：' + error + '；已禁止保存，避免覆盖本机现有设置。'),
      h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: load }, '重试'),
    ]) : null,
    tabBar,
    h('div', {
      key: 'pane-' + activeTab, className: 'iwb-settings-pane', role: 'tabpanel',
      id: 'iwb-settings-pane-' + activeTab, 'aria-labelledby': 'iwb-settings-tab-' + activeTab,
    }, [panes[activeTab]]),
    saveBar,
  ])
}

export { ImageWorkbenchSettings }
