// 提示词、画风与生成参数面板。
import { cx } from '../shared/api.js'
import { ASPECTS, ASPECT_LABELS, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { aspectBox } from '../shared/format.js'
import { React, h, useState } from '../shared/react.js'
import { promptContextItems } from '../shared/ai-assist.js'
import { PromptWarnings } from '../shared/prompt-display.js'
import { AiUndoBar, PromptAssistantDialog, usePromptAssistant } from '../shared/prompt-assistant.js'
import { styleSamplePathOf } from '../shared/style-samples.js'
import { Icon, Img, styleOptionNodes } from '../shared/ui.js'

function PromptPanel(props) {
  const modeDef = props.modeDef
  const prompt = props.prompt
  const setPrompt = props.setPrompt
  const requirement = props.requirement !== undefined ? props.requirement : (modeDef.requirement || '')
  const defaultRequirement = props.defaultRequirement !== undefined ? props.defaultRequirement : (modeDef.requirement || '')
  const style = props.style
  const setStyle = props.setStyle
  const aspect = props.aspect
  const setAspect = props.setAspect
  const resolution = props.resolution
  const setResolution = props.setResolution
  const count = props.count
  const setCount = props.setCount
  const transparent = props.transparent
  const setTransparent = props.setTransparent
  const composition = props.composition
  const composeLoading = props.composeLoading
  const composeError = props.composeError
  const busy = props.busy
  const job = props.job
  const onGenerate = props.onGenerate
  const onCancel = props.onCancel
  const onFillChat = props.onFillChat
  const onFillChatFull = props.onFillChatFull
  const maxRefs = props.maxRefs
  const config = props.config
  const resolutions = Array.isArray(props.resolutions) && props.resolutions.length ? props.resolutions : RESOLUTIONS
  const aspects = Array.isArray(props.aspects) && props.aspects.length ? props.aspects : ASPECTS
  const aspectLabels = props.aspectLabels || ASPECT_LABELS
  const providerLabel = props.providerLabel || '生图模型'
  const presets = Array.isArray(props.presets) ? props.presets : []
  const presetId = props.presetId || ''
  const project = props.project || null
  const projects = Array.isArray(props.projects) ? props.projects : []
  const templates = Array.isArray(props.templates) ? props.templates : []
  const styles = Array.isArray(props.styles) && props.styles.length ? props.styles : STYLE_PRESETS
  const styleGroups = props.styleGroups || STYLE_GROUP_LABELS
  const styleSamples = Array.isArray(props.styleSamples) ? props.styleSamples : []
  const [tplDelete, setTplDelete] = useState('')
  const assistInfo = props.promptAssist || { available: false, model: '' }
  const modeForAssist = modeDef.id || ''
  const ai = usePromptAssistant({
    available: !!assistInfo.available,
    model: assistInfo.model || '',
    prompt: prompt,
    setPrompt: setPrompt,
    resetKey: modeForAssist,
    persistKey: 'create:' + modeForAssist,
    runAssist: typeof props.onAssist === 'function' ? props.onAssist : null,
    runChat: typeof props.onCreativeChat === 'function' ? props.onCreativeChat : null,
  })
  const assistBusy = ai.assistBusy
  const chatBusy = ai.chatBusy
  const assistContext = props.assistContext && typeof props.assistContext === 'object' ? props.assistContext : {}
  const stylePresetForContext = styles.find(function (s) { return s.value === style }) || null
  const assistContextItems = promptContextItems({
    modeLabel: modeDef.label || '',
    hasPrompt: !!String(prompt || '').trim(),
    hasProject: !!project,
    projectName: project && project.name ? project.name : '',
    styleLabel: stylePresetForContext ? stylePresetForContext.label : (style || ''),
    aspect: aspect,
    resolution: resolution,
    refsCount: assistContext.refsCount || props.refCount || 0,
    hasRecentResult: !!assistContext.hasRecentResult,
    hasPreferences: assistContext.hasPreferences !== false,
    extra: assistContext.extra || '',
  })

  const validation = composition && composition.validation
  const errors = (validation && validation.errors) || []
  const ok = !!(validation && validation.ok)
  const qualityWarnings = composition && Array.isArray(composition.warnings) ? composition.warnings : []
  const providerCap = props.providerCapabilities || {}
  const perRequest = Math.max(1, Math.round(Number(providerCap.maxImagesPerRequest) || 1))
  const simple = !!props.simple
  const modeId = modeDef.id || ''
  const currentStylePreset = styles.find(function (s) { return s.value === style }) || styles[0] || { label: '', prompt: '' }
  const currentStyleSamplePath = styleSamplePathOf(styleSamples, currentStylePreset.value)
  const styleControl = modeDef.showStyles ? h('div', { key: 'style', className: 'iwb-field' }, [
    h('div', { key: 'head', className: 'iwb-field-head' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
      h('span', { key: 'h', className: 'iwb-field-hint', title: currentStylePreset.prompt || '' }, currentStylePreset.prompt || '跟随参考图'),
    ]),
    h('select', {
      key: 's', className: 'iwb-input', value: style, 'aria-label': '画风预设',
      onChange: function (e) { setStyle(e.target.value) },
    }, styleOptionNodes(styles, styleGroups)),
    currentStyleSamplePath ? h('div', { key: 'sample', className: 'iwb-style-selected-sample' }, [
      h('div', { key: 'img', className: 'iwb-style-selected-thumb' }, h(Img, { path: currentStyleSamplePath, alt: currentStylePreset.label || '画风样张' })),
      h('span', { key: 'cap', className: 'iwb-style-selected-cap' }, '当前画风样张 · ' + (currentStylePreset.label || '')),
    ]) : null,
  ]) : null
  const optionsNode = h(React.Fragment, { key: 'options' }, [
    h('div', { key: 'opts', className: 'iwb-gen-options' }, [
      h('div', { key: 'res', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '分辨率'),
        h('div', { key: 'b', className: 'iwb-seg' }, resolutions.map(function (r) {
          return h('button', {
            key: r, type: 'button', className: cx('iwb-seg-btn', resolution === r && 'active'),
            'aria-pressed': resolution === r, onClick: function () { setResolution(r) },
          }, r)
        })),
      ]),
      h('div', { key: 'cnt', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '张数'),
        h('div', { key: 'b', className: 'iwb-seg' }, [1, 2, 3, 4].map(function (n) {
          return h('button', {
            key: n, type: 'button', className: cx('iwb-seg-btn', count === n && 'active'),
            'aria-pressed': count === n, onClick: function () { setCount(n) },
          }, String(n))
        })),
      ]),
    ]),
    (providerCap.supportsTransparent !== false) ? h('button', {
      key: 'trans', type: 'button',
      className: cx('iwb-toggle', transparent && 'active'),
      'aria-pressed': transparent,
      onClick: function () { setTransparent(function (v) { return !v }) },
    }, [
      h('span', { key: 'c', className: 'iwb-toggle-dot' }),
      '透明背景（PNG，原生 RGBA）',
    ]) : null,
    count > perRequest && perRequest === 1 ? h('div', { key: 'note', className: 'iwb-note' }, providerLabel + ' 单次 1 张，将分 ' + count + ' 次独立请求') : null,
  ])
  const editKindControl = (modeId === 'edit' || modeId === 'style') ? h('div', { key: 'edit-kind', className: 'iwb-edit-kind' }, [
    h('button', {
      key: 'e', type: 'button',
      className: cx('iwb-edit-kind-btn', props.editKind === 'edit' && 'active'),
      onClick: function () { if (props.onEditKind) props.onEditKind('edit') },
    }, '局部修改'),
    h('button', {
      key: 's', type: 'button',
      className: cx('iwb-edit-kind-btn', props.editKind === 'style' && 'active'),
      onClick: function () { if (props.onEditKind) props.onEditKind('style') },
    }, '风格重绘'),
  ]) : null
  const templateNode = h('details', { key: 'templates', className: 'iwb-templates' }, [
    h('summary', { key: 's' }, [
      '提示词模板',
      h('span', { key: 'c', className: 'iwb-preview-len' }, templates.length ? templates.length + ' 个' : '暂无'),
    ]),
    h('div', { key: 'b', className: 'iwb-templates-body' }, [
      h('button', {
        key: 'save', type: 'button', className: 'iwb-btn tiny',
        onClick: function () { if (props.onSaveTemplate) props.onSaveTemplate() },
      }, '＋ 保存当前提示词'),
      templates.length === 0
        ? h('div', { key: 'empty', className: 'iwb-foot-hint' }, '把常用提示词保存为模板，下次点击即可套用。')
        : h('div', { key: 'list', className: 'iwb-template-list' }, templates.map(function (t) {
          const armed = tplDelete === t.id
          return h('div', { key: t.id, className: 'iwb-template-row' }, [
            h('button', {
              key: 'fav', type: 'button', className: cx('iwb-role-star', t.favorite && 'on'),
              title: t.favorite ? '取消收藏模板' : '收藏模板',
              'aria-label': t.favorite ? '取消收藏模板' : '收藏模板',
              onClick: function (ev) { ev.stopPropagation(); if (props.onToggleTemplateFavorite) props.onToggleTemplateFavorite(t) },
            }, t.favorite ? '★' : '☆'),
            h('div', {
              key: 'main', role: 'button', tabIndex: 0, className: 'iwb-template-main',
              title: t.prompt || '',
              onClick: function () { if (props.onApplyTemplate) props.onApplyTemplate(t) },
              onKeyDown: function (ev) {
                if (ev.target !== ev.currentTarget) return
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault()
                  if (props.onApplyTemplate) props.onApplyTemplate(t)
                }
              },
            }, [
              h('div', { key: 'n', className: 'iwb-template-name' }, t.name || '未命名模板'),
              h('div', { key: 'm', className: 'iwb-template-meta' }, [t.mode || 'free', t.aspect || '', t.resolution || ''].filter(Boolean).join(' · ')),
            ]),
            h('button', {
              key: 'del', type: 'button', className: cx('iwb-btn tiny', armed && 'danger'),
              title: armed ? '再次点击确认删除' : '删除模板',
              onClick: function () {
                if (!armed) { setTplDelete(t.id); return }
                setTplDelete('')
                if (props.onDeleteTemplate) props.onDeleteTemplate(t)
              },
            }, armed ? '确认' : '×'),
          ])
        })),
    ]),
  ])
  const previewNode = composition && composition.fullPrompt ? h('details', { key: 'preview', className: 'iwb-preview-box' }, [
    h('summary', { key: 's' }, [
      '完整提示词预览',
      h('span', { key: 'len', className: 'iwb-preview-len' }, (composition.promptChars || 0) + ' / ' + (composition.maxChars || 600) + ' 字' + (composition.compacted ? ' · 已压缩' : '') + (qualityWarnings.length ? ' · ' + qualityWarnings.length + ' 项检查提示' : '')),
    ]),
    h('pre', { key: 'p', className: 'iwb-prompt-pre' }, composition.fullPrompt),
    composition.compacted ? h('div', { key: 'api', className: 'iwb-preview-sub' }, '实际发送（精简）：') : null,
    composition.compacted ? h('pre', { key: 'api2', className: 'iwb-prompt-pre' }, composition.apiPrompt) : null,
    onFillChatFull ? h('div', { key: 'full-actions', className: 'iwb-preview-actions' }, [
      h('button', {
        key: 'fill-full', type: 'button', className: 'iwb-btn tiny',
        title: '把包含角色与参考图展开说明的完整提示词带入对话',
        onClick: onFillChatFull,
      }, '带入完整提示词'),
    ]) : null,
  ]) : (composeLoading ? h('div', { key: 'cl', className: 'iwb-note' }, '组装提示词中…') : null)
  const assistantDialog = ai.panel ? h(PromptAssistantDialog, {
    key: 'assistant-dialog',
    ai: ai,
    contextItems: assistContextItems,
    onOpenPreferences: props.onOpenPreferences,
    onFillChat: onFillChat,
  }) : null
  const undoNode = ai.undo ? h(AiUndoBar, { key: 'ai-undo', ai: ai }) : null
  const modelRow = presets.length > 1 ? h('div', { key: 'model-preset', className: 'iwb-project-row iwb-model-preset-row' }, [
    h('span', { key: 'l', className: 'iwb-project-row-label' }, '模型'),
    h('select', {
      key: 's', className: 'iwb-input iwb-project-select', value: presetId, 'aria-label': '生图模型预设',
      title: '本次生成使用的模型预设；不会修改全局默认',
      onChange: function (e) { if (props.onSelectPreset) props.onSelectPreset(e.target.value) },
    }, presets.map(function (p) {
      return h('option', { key: p.id, value: p.id }, (p.name || p.id) + (p.model ? ' · ' + p.model : ''))
    })),
  ]) : null
  const projectRow = h('div', { key: 'project', className: 'iwb-project-row' }, [
    h('span', { key: 'l', className: 'iwb-project-row-label' }, '项目'),
    h('select', {
      key: 's', className: 'iwb-input iwb-project-select', value: project ? project.id : '',
      'aria-label': '当前创作项目',
      onChange: function (e) { if (props.onSelectProject) props.onSelectProject(e.target.value) },
    }, [
      h('option', { key: '', value: '' }, '不关联项目'),
    ].concat(projects.map(function (p) { return h('option', { key: p.id, value: p.id }, p.name || '未命名项目') }))),
    h('button', {
      key: 'm', type: 'button', className: 'iwb-btn tiny',
      title: project
        ? '打开项目工作区，编辑「' + (project.name || '未命名项目') + '」的 Style Bible / 分镜 / AI 助手'
        : '打开项目工作区：创建项目、编辑 Style Bible 与分镜',
      onClick: function () {
        // 项目工作区是唯一完整入口；旧的项目管理弹窗仅作兼容保留。
        if (props.onOpenProjectWorkspace) props.onOpenProjectWorkspace()
        else if (props.onOpenProjectManager) props.onOpenProjectManager()
      },
    }, project ? 'Style Bible' : '项目'),
  ])
  return h(React.Fragment, null, [
    h('aside', { key: 'right', className: 'iwb-right' }, [
    h('div', { key: 'head', className: 'iwb-section-head' }, [
    h('span', { key: 't', className: 'iwb-section-title' }, '提示词与生成'),
    h('span', { key: 's', className: 'iwb-section-sub' }, providerLabel),
    ]),
    projectRow,
    modelRow,
    h('div', { key: 'form', className: 'iwb-prompt-form' }, [
      editKindControl,
      h('section', { key: 'content', className: 'iwb-prompt-section iwb-prompt-content' }, [
      h('div', { key: 'pl', className: 'iwb-field iwb-prompt-field' }, [
        h('div', { key: 'head', className: 'iwb-field-head' }, [
          h('label', { key: 'l', className: 'iwb-field-label', htmlFor: 'iwb-prompt-textarea' }, modeDef.promptLabel || '画面描述'),
          h('div', { key: 'acts', className: 'iwb-prompt-head-actions' }, [
            h('button', {
              key: 'assist', type: 'button',
              className: cx('iwb-assist-trigger', prompt.trim() && 'has-text', ai.busy && 'busy'),
              disabled: !assistInfo.available || busy,
              'aria-busy': ai.busy,
              title: assistInfo.available
                ? '打开 AI 助手：优化 / 帮写 / 问答（使用 ' + (assistInfo.model || 'DSH 当前对话模型') + '），多轮可继续调整'
                : 'DSH 尚未配置可用对话模型，请先在 DSH 设置中选择模型',
              onClick: function () { ai.open('assist') },
            }, [
              h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
              ai.busy ? 'AI 思考中…' : 'AI 助手',
            ]),
            h('button', {
              key: 'pref', type: 'button', className: 'iwb-assist-trigger iwb-pref-trigger',
              title: '记住这次调整 / 编辑全局创作偏好（默认画风、避免元素、光线、色彩、负面反馈）',
              onClick: function () { if (props.onOpenPreferences) props.onOpenPreferences() },
            }, [
              h(Icon, { key: 'i', name: 'gear', size: 12 }),
              '偏好',
            ]),
          ]),
        ]),
        h('textarea', {
          key: 'ta', id: 'iwb-prompt-textarea', className: 'iwb-textarea', rows: simple ? 4 : 7,
          value: prompt,
          placeholder: simple ? '描述想改动的部分或画面要求…' : '描述你想要的画面，越具体越好…',
          onChange: function (e) { ai.clearUndo(); setPrompt(e.target.value) },
        }),
      ]),
      h('details', {
        key: 'requirement', className: 'iwb-req-details',
        onToggle: function (ev) {
          if (!ev.currentTarget.open) return
          if (typeof ev.currentTarget.scrollIntoView === 'function') {
            try { ev.currentTarget.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
          }
        },
      }, [
        h('summary', { key: 's', className: 'iwb-req-summary', title: requirement || '未附加自动要求' }, [
          h('span', { key: 'l', className: 'iwb-req-label' }, '自动要求'),
          h('span', { key: 'v', className: 'iwb-req-value' }, requirement || '未附加'),
        ]),
        h('div', { key: 'b', className: 'iwb-req-body' }, [
          h('textarea', {
            key: 'ta', className: 'iwb-textarea iwb-req-textarea', rows: 2,
            value: requirement,
            placeholder: '留空则不自动附加要求',
            onChange: function (e) { if (props.setRequirement) props.setRequirement(e.target.value) },
          }),
          h('div', { key: 'row', className: 'iwb-req-row' }, [
            h('span', { key: 'h', className: 'iwb-foot-hint' }, '会作为「要求」拼进完整提示词；过长时自动压缩。'),
            h('button', {
              key: 'reset', type: 'button', className: 'iwb-link-btn',
              disabled: requirement === defaultRequirement,
              title: '恢复当前模式的默认要求',
              onClick: function () { if (props.onResetRequirement) props.onResetRequirement() },
            }, '恢复默认'),
          ]),
        ]),
      ]),
      templateNode,
      ]),
      h('section', { key: 'settings', className: 'iwb-prompt-section iwb-prompt-settings' }, [
      h('div', { key: 'head', className: 'iwb-prompt-section-head' }, [
        h('span', { key: 't', className: 'iwb-prompt-section-title' }, '生成设置'),
        h('span', { key: 's', className: 'iwb-prompt-section-hint' }, simple
          ? resolution + ' · ' + count + ' 张' + (transparent ? ' · 透明背景' : '')
          : '画风 / 画幅 / 分辨率 / 张数'),
      ]),
      (!simple || modeId === 'style') ? styleControl : null,
      h('div', { key: 'aspect', className: 'iwb-field' }, [
        h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
        h('div', { key: 'g', className: cx('iwb-aspect-grid', simple && 'compact') }, aspects.map(function (a) {
          const box = aspectBox(a)
          return h('button', {
            key: a, type: 'button',
            className: cx('iwb-aspect-btn', aspect === a && 'active'),
            'aria-pressed': aspect === a,
            title: a + ' · ' + (aspectLabels[a] || a),
            onClick: function () { setAspect(a) },
          }, [
            h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
              h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
            h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
          ])
        })),
      ]),
      simple
        ? h('details', { key: 'advanced', className: 'iwb-simple-advanced' }, [
          h('summary', { key: 's' }, '更多设置 · ' + resolution + ' · ' + count + ' 张' + (transparent ? ' · 透明背景' : '')),
          h('div', { key: 'body', className: 'iwb-simple-advanced-body' }, [
            (modeDef.showStyles && modeId !== 'style') ? styleControl : null,
            optionsNode,
            previewNode,
          ]),
        ])
        : [optionsNode, previewNode],
      ]),
    ]),
    undoNode,
    h('div', { key: 'footer', className: 'iwb-prompt-footer' }, [
      qualityWarnings.length ? h(PromptWarnings, { key: 'warnings', warnings: qualityWarnings, limit: 4 }) : null,
      errors.length > 0 && !busy ? h('div', { key: 'err', className: 'iwb-validation' }, errors.map(function (e, i) { return h('div', { key: i }, '· ' + e) })) : null,
      composeError ? h('div', { key: 'cerr', className: 'iwb-validation' }, composeError) : null,
      h('div', { key: 'actions', className: 'iwb-gen-actions' }, [
        h('button', {
          key: 'fill', type: 'button', className: 'iwb-btn', disabled: busy,
          title: '把简版创作意图与参考图带入对话输入框（会切换到对话面板）；完整提示词可在上方预览中带入',
          onClick: onFillChat,
        }, '带入对话'),
        h('button', {
          key: 'go', type: 'button', className: 'iwb-btn primary big', disabled: busy || !ok,
          onClick: onGenerate,
        }, busy ? [h('span', { key: 's', className: 'iwb-spinner' }), '生成中…'] : (modeDef.button || '开始生成')),
        busy && job && job.id ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn danger', title: '取消当前生成任务', onClick: onCancel }, '取消') : null,
      ]),
      busy && job ? h('div', { key: 'job', className: 'iwb-job-line' }, [
        h('span', { key: 'sp', className: 'iwb-spinner' }),
        h('span', { key: 'st' }, job.stage || '生成中…'),
      ]) : null,
      job && (job.status === 'failed' || job.status === 'cancelled') && job.error ? h('div', { key: 'jerr', className: 'iwb-validation' }, job.error) : null,
      simple ? null : h('div', { key: 'hint', className: 'iwb-foot-hint' }, '图片生成可能需要几十秒；结果会保存到本地 outputs 目录。'),
    ]),
    ]),
    assistantDialog,
  ])
}

export { PromptPanel }
