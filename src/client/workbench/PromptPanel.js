// 提示词、画风与生成参数面板。
import { cx } from '../shared/api.js'
import { ASPECTS, ASPECT_LABELS, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { presetDisplayName } from '../shared/config-model.js'
import { aspectBox } from '../shared/format.js'
import { InlinePolishPanel, inlinePolishGoal, useInlinePolish } from '../shared/inline-polish.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { IssueNotice } from '../shared/IssueNotice.js'
import { PromptWarnings } from '../shared/prompt-display.js'
import { styleSamplePathOf } from '../shared/style-samples.js'
import { taskProgressText, taskStatusInfo } from '../shared/studio-model.js'
import { Icon, Img } from '../shared/ui.js'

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
  const providerShortLabel = String(providerLabel).split(' · ').slice(-1)[0]
  const STYLE_UI_LABELS = { '': '自动', film: '电影感', photo: '写实摄影', studio: '时尚大片', anime: '叙事插画', '3d': '3D 渲染' }
  const ASPECT_UI_HINTS = { '1:1': '方图', '3:4': '竖幅', '4:3': '横幅', '2:3': '长竖幅', '3:2': '长横幅', '9:16': '手机竖屏', '16:9': '宽银幕' }
  function styleLabelOf(s) {
    const key = String((s && s.value) || '')
    if (Object.prototype.hasOwnProperty.call(STYLE_UI_LABELS, key)) return STYLE_UI_LABELS[key]
    return (s && (s.label || s.value)) || '自动'
  }
  const presets = Array.isArray(props.presets) ? props.presets : []
  const presetId = props.presetId || ''
  const project = props.project || null
  const shot = props.shot || null
  const templates = Array.isArray(props.templates) ? props.templates : []
  const styles = Array.isArray(props.styles) && props.styles.length ? props.styles : STYLE_PRESETS
  const styleGroups = props.styleGroups || STYLE_GROUP_LABELS
  const styleSamples = Array.isArray(props.styleSamples) ? props.styleSamples : []
  const [tplDelete, setTplDelete] = useState('')
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [showAllStyles, setShowAllStyles] = useState(false)
  const assistInfo = props.promptAssist || { available: false, model: '' }
  const promptFieldRef = useRef(null)
  const requirementDetailsRef = useRef(null)
  const requirementBackupRef = useRef('')
  const assistantReveal = props.assistantReveal || null
  const promptPolish = useInlinePolish()
  const promptPolishContextKey = [(project && project.id) || '', (shot && shot.id) || '', (modeDef && modeDef.id) || '', props.editKind || ''].join('|')
  useEffect(function () {
    if (promptPolish.session && promptPolish.session.contextKey !== promptPolishContextKey) promptPolish.cancel()
  }, [promptPolishContextKey])

  function openPromptPolish() {
    if (!assistInfo.available) return
    if (promptPolish.session && promptPolish.session.targetKey === 'prompt' && promptPolish.session.contextKey === promptPolishContextKey) {
      promptPolish.cancel()
      return
    }
    promptPolish.open({
      targetKey: 'prompt',
      targetLabel: modeDef.promptLabel || '画面描述',
      contextKey: promptPolishContextKey,
      currentValue: prompt,
    })
  }

  function runPromptPolish(actionKey) {
    const session = promptPolish.session
    if (!session) return Promise.resolve(false)
    const targetLabel = session.targetLabel || modeDef.promptLabel || '画面描述'
    return promptPolish.generate({
      targetKey: 'prompt',
      targetLabel: targetLabel,
      contextKey: promptPolishContextKey,
      currentValue: prompt,
      actionKey: actionKey,
      goal: inlinePolishGoal(actionKey, targetLabel),
      run: function (req) {
        if (typeof props.onPolishPrompt !== 'function') return Promise.reject(new Error('当前没有可用的 AI 润色入口'))
        return props.onPolishPrompt({
          target: 'prompt',
          value: req.value,
          goal: req.goal,
          actionLabel: req.actionLabel,
          signal: req.signal,
        })
      },
      extract: function (res) {
        return res && typeof res.prompt === 'string' ? res.prompt : (res && typeof res === 'string' ? res : '')
      },
      emptyMessage: '模型没有返回可用的画面描述，请重试',
    })
  }

  function applyPromptPolish(mode, params) {
    const session = promptPolish.session
    if (!session) return false
    return promptPolish.apply({
      mode: mode,
      targetKey: session.targetKey,
      contextKey: promptPolishContextKey,
      currentValue: prompt,
      allowStale: !!(params && params.allowStale),
      onApply: function (next) {
        if (typeof setPrompt === 'function') setPrompt(next)
        if (promptFieldRef.current && typeof promptFieldRef.current.focus === 'function') {
          try { promptFieldRef.current.focus() } catch (e) { /* ignore */ }
        }
      },
    })
  }
  useEffect(function () {
    if (!assistantReveal || !assistantReveal.nonce) return
    if (assistantReveal.target === 'requirement') {
      const details = requirementDetailsRef.current
      if (details) {
        details.open = true
        if (typeof details.scrollIntoView === 'function') {
          try { details.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
        }
      }
      return
    }
    const field = promptFieldRef.current
    if (field && typeof field.scrollIntoView === 'function') {
      try { field.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
    }
  }, [assistantReveal])

  const validation = composition && composition.validation
  const errors = (validation && validation.errors) || []
  const ok = !!(prompt.trim() && validation && validation.ok)
  const qualityWarnings = composition && Array.isArray(composition.warnings) ? composition.warnings : []
  const providerCap = props.providerCapabilities || {}
  const perRequest = Math.max(1, Math.round(Number(providerCap.maxImagesPerRequest) || 1))
  const simple = !!props.simple
  const modeId = modeDef.id || ''
  const currentStylePreset = styles.find(function (s) { return s.value === style }) || styles[0] || { label: '', prompt: '' }
  const currentStyleSamplePath = styleSamplePathOf(styleSamples, currentStylePreset.value)
  const FEATURED_STYLES = ['', 'film', 'photo', 'studio', 'anime', '3d']
  const visibleStyles = FEATURED_STYLES.map(function (v) {
    return styles.find(function (s) { return String(s.value || '') === v })
  }).filter(Boolean)
  if (style && !visibleStyles.some(function (s) { return String(s.value || '') === String(style) })) {
    const current = styles.find(function (s) { return String(s.value || '') === String(style) })
    if (current) visibleStyles.push(current)
  }
  const styleControl = modeDef.showStyles ? h('div', { key: 'style', className: 'iwb-field' }, [
        h('div', { key: 'head', className: 'iwb-field-head' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
          h('div', { key: 'h', className: 'iwb-style-head-right' }, [
            h('span', { key: 't', className: 'iwb-field-hint', title: currentStylePreset.prompt || '' }, styleLabelOf(currentStylePreset)),
      ]),
    ]),
    h('div', { key: 's', className: 'iwb-chip-row iwb-style-chips', role: 'group', 'aria-label': '画风预设' }, visibleStyles.map(function (s) {
      const active = String(style || '') === String(s.value || '')
      return h('button', {
        key: s.value || '__auto__', type: 'button',
        className: cx('iwb-chip iwb-style-chip-btn', active && 'active'),
        'aria-pressed': active,
        title: s.prompt || s.label || '',
        onClick: function () { setStyle(s.value || '') },
      }, styleLabelOf(s))
    })),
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
        h('div', { key: 'b', className: 'iwb-count-stepper', role: 'group', 'aria-label': '生成张数' }, [
          h('button', {
            key: 'minus', type: 'button', className: 'iwb-icon-btn tiny',
            disabled: count <= 1, 'aria-label': '减少张数',
            onClick: function () { setCount(Math.max(1, Number(count) - 1)) },
          }, h(Icon, { name: 'minus', size: 14 })),
          h('span', { key: 'v', className: 'iwb-count-value' }, String(count)),
          h('button', {
            key: 'plus', type: 'button', className: 'iwb-icon-btn tiny',
            disabled: count >= 4, 'aria-label': '增加张数',
            onClick: function () { setCount(Math.min(4, Number(count) + 1)) },
          }, h(Icon, { name: 'plus', size: 14 })),
        ]),
      ]),
    ]),
    (providerCap.supportsTransparent !== false) ? h('div', {
      key: 'trans', className: 'iwb-toggle-line',
    }, [
      h('div', { key: 'copy', className: 'iwb-toggle-copy' }, [
        h('span', { key: 't', className: 'iwb-toggle-title' }, '透明背景 PNG'),
        h('span', { key: 'h', className: 'iwb-hint' }, '仅部分模型与题材适用'),
      ]),
      h('button', {
        key: 'sw', type: 'button', role: 'switch',
        className: cx('iwb-switch', transparent && 'is-on'),
        'aria-checked': transparent, 'aria-label': '透明背景 PNG',
        onClick: function () { setTransparent(function (v) { return !v }) },
      }, h('span')),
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
  const templateNode = h('details', { key: 'templates', className: 'iwb-templates', open: true }, [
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
      h(Icon, { key: 'eye', name: 'eye', size: 14 }),
      '实际发送预览',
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
  const modelRow = presets.length > 1 ? h('div', { key: 'model-preset', className: 'iwb-project-row iwb-model-preset-row' }, [
    h('span', { key: 'l', className: 'iwb-project-row-label' }, '模型'),
    h('select', {
      key: 's', className: 'iwb-input iwb-project-select', value: presetId, 'aria-label': '生图模型预设',
      title: '本次生成使用的模型预设；不会修改全局默认',
      onChange: function (e) { if (props.onSelectPreset) props.onSelectPreset(e.target.value) },
    }, presets.map(function (p) {
      return h('option', { key: p.id, value: p.id, title: p.model || '' }, presetDisplayName(p))
    })),
  ]) : null
  const projectRow = project && shot ? h('div', { key: 'project-context', className: 'iwb-project-context-row' }, [
    h('span', {
      key: 'l', className: 'iwb-project-context-label',
      title: (project.name || '未命名项目') + ' · ' + (shot.title || '未命名镜头'),
    }, [
      h(Icon, { key: 'i', name: 'folder', size: 12 }),
      h('span', { key: 'p', className: 'iwb-project-context-project' }, project.name || '未命名项目'),
      h('span', { key: 's', className: 'iwb-project-context-sep' }, '·'),
      h('span', { key: 't', className: 'iwb-project-context-shot' }, shot.title || '未命名镜头'),
    ]),
    h('button', {
      key: 'open', type: 'button', className: 'iwb-btn tiny',
      title: '打开项目工作区，编辑 Style Bible / 分镜 / AI 助手',
      onClick: function () {
        if (props.onOpenProjectWorkspace) props.onOpenProjectWorkspace()
        else if (props.onOpenProjectManager) props.onOpenProjectManager()
      },
    }, '打开项目'),
    h('button', {
      key: 'unlink', type: 'button', className: 'iwb-btn tiny',
      title: '取消当前项目镜头关联（不会删除已经带入的参考图）',
      onClick: function () { if (props.onClearProjectContext) props.onClearProjectContext() },
    }, '取消关联'),
  ]) : null
  return h(React.Fragment, null, [
    h(props.quickStart ? 'main' : 'aside', { key: 'right', className: props.quickStart ? 'iwb-quick-composer' : 'iwb-right' }, [
    !props.quickStart && h('div', { key: 'head', className: 'iwb-section-head' }, [
    h('span', { key: 't', className: 'iwb-section-title' }, '生成设置'),
    h('span', { key: 's', className: 'iwb-section-sub' }, providerShortLabel),
    ]),
    h('div', { key: 'form', className: 'iwb-prompt-form' }, [
      editKindControl,
      h('section', { key: 'content', className: 'iwb-prompt-section iwb-prompt-content' }, [
      h('div', { key: 'pl', className: 'iwb-field iwb-prompt-field' }, [
        h('div', { key: 'head', className: 'iwb-field-head' }, [
          h('label', { key: 'l', className: 'iwb-field-label', htmlFor: 'iwb-prompt-textarea' }, modeDef.promptLabel || '画面描述'),
          h('div', { key: 'acts', className: 'iwb-prompt-head-actions' }, [
            h('button', {
              key: 'tpl-btn', type: 'button', className: 'iwb-assist-trigger iwb-tpl-trigger',
              'aria-expanded': templatesOpen,
              title: '应用或保存提示词模板',
              onClick: function () { setTemplatesOpen(function (v) { return !v }) },
            }, [
              h(Icon, { key: 'i', name: 'template', size: 12 }),
              '模板',
              templates.length ? h('span', { key: 'c', className: 'iwb-preview-len' }, String(templates.length)) : null,
            ]),
            h('button', {
              key: 'assist', type: 'button',
              className: cx('iwb-assist-trigger', (prompt.trim() || promptPolish.session) && 'has-text'),
              disabled: !assistInfo.available || busy,
              'aria-expanded': promptPolish.session && promptPolish.session.targetKey === 'prompt' ? 'true' : 'false',
              title: assistInfo.available
                ? '就近润色当前「' + (modeDef.promptLabel || '画面描述') + '」：先预览原文与建议，再由你替换、插入或取消；不会自动应用（使用 ' + (assistInfo.model || 'DSH 当前对话模型') + '）'
                : 'DSH 尚未配置可用对话模型，请先在 DSH 设置中选择模型',
              onClick: openPromptPolish,
            }, [
              h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
              'AI 润色',
            ]),
            h('button', {
              key: 'dock', type: 'button', className: 'iwb-assist-trigger',
              disabled: busy,
              'aria-label': '打开工作台助手',
              title: '打开底部工作台助手：提示词诊断、画面方向、风格建议、多轮对话与交给 DSH 对话（原入口保留）',
              onClick: function () {
                if (promptPolish.session) promptPolish.cancel()
                if (props.onOpenAssistant) props.onOpenAssistant('prompt')
              },
            }, [
              h(Icon, { key: 'i', name: 'chat', size: 12 }),
              '助手',
            ]),
          ]),
        ]),
        h('textarea', {
          key: 'ta', ref: promptFieldRef, id: 'iwb-prompt-textarea', className: 'iwb-textarea', rows: props.quickStart || simple ? 4 : 7,
          value: prompt,
          placeholder: props.quickStart ? '例如：雨后的街角书店，暖光透过玻璃，水面映着招牌' : simple ? '描述想改动的部分或画面要求…' : '描述主体、环境、光线、镜头与气质',
          onChange: function (e) { setPrompt(e.target.value) },
          onKeyDown: function (ev) {
            if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
              ev.preventDefault()
              if (ok && !busy && typeof onGenerate === 'function') onGenerate()
            }
          },
        }),
        promptPolish.session && promptPolish.session.contextKey === promptPolishContextKey ? h(InlinePolishPanel, {
          key: 'prompt-inline-polish',
          session: promptPolish.session,
          currentValue: prompt,
          available: !!assistInfo.available,
          allowAppend: true,
          onGenerate: runPromptPolish,
          onCancel: promptPolish.cancel,
          onApply: applyPromptPolish,
        }) : null,
        h('div', { key: 'foot', className: 'iwb-field-foot' }, [
          h('span', { key: 'c', className: 'iwb-hint' }, String(prompt || '').length + ' 字'),
          h('span', { key: 'h', className: 'iwb-hint' }, 'Ctrl + Enter 预览提示词'),
        ]),
      ]),
      !props.quickStart && h('details', {
        key: 'requirement', ref: requirementDetailsRef, className: 'iwb-req-details',
        onToggle: function (ev) {
          if (!ev.currentTarget.open) return
          if (typeof ev.currentTarget.scrollIntoView === 'function') {
            try { ev.currentTarget.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ }
          }
        },
      }, [
        h('summary', { key: 's', className: 'iwb-req-summary', title: requirement || '未附加自动要求' }, [
          h('span', { key: 'l', className: 'iwb-req-label' }, [h(Icon, { key: 'i', name: 'listCheck', size: 13 }), '自动要求']),
          h('span', { key: 'v', className: 'iwb-req-value' }, String(requirement || '').trim() ? '已附加' : '未附加'),
        ]),
        h('div', { key: 'b', className: 'iwb-req-body' }, [
          h('div', { key: 'toggle', className: 'iwb-req-toggle-row' }, [
            h('span', { key: 'l', className: 'iwb-hint' }, '附加到完整提示词'),
            h('button', {
              key: 'sw', type: 'button', role: 'switch',
              className: cx('iwb-switch', !!String(requirement || '').trim() && 'is-on'),
              'aria-checked': !!String(requirement || '').trim(),
              'aria-label': '附加自动要求',
              onClick: function () {
                if (!props.setRequirement) return
                if (String(requirement || '').trim()) {
                  requirementBackupRef.current = requirement
                  props.setRequirement('')
                } else {
                  props.setRequirement(requirementBackupRef.current || defaultRequirement || '')
                }
              },
            }, h('span')),
          ]),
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
      templatesOpen ? h('div', { key: 'templates-open', className: 'iwb-templates-pop' }, h('button', {
        key: 'x', type: 'button', className: 'iwb-templates-pop-close', 'aria-label': '关闭模板', title: '关闭模板',
        onClick: function () { setTemplatesOpen(false) },
      }, h(Icon, { name: 'x', size: 12 })), templateNode) : null,
      ]),
      props.quickStart ? h('div', { key: 'tools', className: 'iwb-quick-tools' }, [
        h('button', { key: 'ref', type: 'button', className: 'iwb-btn', onClick: () => props.revealPane('shelf') },
          [h(Icon, { key: 'i', name: 'plus', size: 14 }), '添加参考图']),
        h('button', { key: 'settings', type: 'button', className: 'iwb-btn', onClick: () => props.revealPane('inspector', true) },
          [h(Icon, { key: 'i', name: 'adjustments', size: 14 }), '详细设置']),
      ]) : h('section', { key: 'settings', className: 'iwb-prompt-section iwb-prompt-settings' }, [
      h('div', { key: 'head', className: 'iwb-prompt-section-head' }, [
        h('span', { key: 't', className: 'iwb-prompt-section-title' }, '生成设置'),
        h('span', { key: 's', className: 'iwb-prompt-section-hint' }, simple
          ? resolution + ' · ' + count + ' 张' + (transparent ? ' · 透明背景' : '')
          : '画风 / 画幅 / 分辨率 / 张数'),
      ]),
      styleControl,
      h('div', { key: 'aspect', className: 'iwb-field' }, [
        h('div', { key: 'head', className: 'iwb-field-head' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '画幅'),
          h('span', { key: 'h', className: 'iwb-field-hint' }, (ASPECT_UI_HINTS[aspect] || aspectLabels[aspect] || aspect) + ' / ' + resolution),
        ]),
        h('div', { key: 'g', className: cx('iwb-aspect-grid', simple && 'compact') }, aspects.map(function (a) {
          const box = aspectBox(a)
          return h('button', {
            key: a, type: 'button',
            className: cx('iwb-aspect-btn', aspect === a && 'active'),
            'aria-pressed': aspect === a,
            title: a + ' · ' + (ASPECT_UI_HINTS[a] || aspectLabels[a] || a),
            onClick: function () { setAspect(a) },
          }, [
            h('span', { key: 'sh', className: 'iwb-aspect-shape-wrap' },
              h('span', { key: 's', className: 'iwb-aspect-shape', style: { width: box.width + 'px', height: box.height + 'px' } })),
            h('span', { key: 'l', className: 'iwb-aspect-label' }, a),
          ])
        })),
      ]),
      optionsNode,
      previewNode,
      ]),
      projectRow,
      !props.quickStart && modelRow,
    ]),
    h('div', { key: 'footer', className: 'iwb-prompt-footer' }, [
      props.hasKey === false ? h('div', { key: 'missing-key', className: 'iwb-config-missing', role: 'status' }, [
        h(Icon, { key: 'i', name: 'gear', size: 14 }),
        h('div', { key: 't', className: 'iwb-config-missing-copy' }, [
          h('b', { key: 'a' }, '还没有配置模型凭据'),
          h('span', { key: 'b' }, '在设置中填写 API Key 后返回；已填写的提示词、参数与参考图会保留。'),
        ]),
        h('button', {
          key: 'go', type: 'button', className: 'iwb-btn small',
          onClick: function () { if (props.onOpenSettings) props.onOpenSettings() },
        }, '打开模型设置'),
      ]) : null,
      qualityWarnings.length ? h(PromptWarnings, { key: 'warnings', warnings: qualityWarnings, limit: 4 }) : null,
      h('div', { key: 'summary', className: 'iwb-gen-summary' }, [
        h('span', { key: 's' }, count + ' 张 / ' + resolution + ' / ' + aspect + (transparent ? ' / 透明' : '')),
        h('span', { key: 'h', className: 'iwb-hint' }, '先看提示词，再确认提交'),
      ]),
      errors.length > 0 && !busy && (!props.quickStart || prompt.trim()) ? h('div', { key: 'err', className: 'iwb-validation' }, errors.map(function (e, i) { return h('div', { key: i }, '· ' + e) })) : null,
      composeError ? h(IssueNotice, { key: 'cerr', error: composeError, compact: true, copyId: 'compose-error' }) : null,
      h('div', { key: 'actions', className: 'iwb-gen-actions' }, [
        h('button', {
          key: 'fill', type: 'button', className: 'iwb-btn', disabled: busy,
          title: '查看当前草稿与参考图，选择要带入对话的内容',
          onClick: onFillChat,
        }, [h(Icon, { key: 'i', name: 'messageCircle', size: 14 }), '带入对话']),
        h('button', {
          key: 'go', type: 'button', className: 'iwb-btn primary big', disabled: busy || !ok,
          onClick: onGenerate,
        }, busy ? [h('span', { key: 's', className: 'iwb-spinner' }), (job ? taskStatusInfo(job).label : '生成中') + '…'] : [h(Icon, { key: 'start', name: 'sparkles', size: 14 }), '预览提示词', h(Icon, { key: 'end', name: 'arrowUpRight', size: 14, className: 'iwb-btn-end' })]),
        busy && job && job.id ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn danger', title: '取消当前生成任务', onClick: onCancel }, '取消') : null,
      ]),
      busy && job ? h('div', { key: 'job', className: 'iwb-job-line' }, [
        h('span', { key: 'sp', className: 'iwb-spinner' }),
        h('span', { key: 'st' }, job.stage || taskStatusInfo(job).label + '…'),
        h('span', { key: 'pg', className: 'iwb-hint' }, taskProgressText(job)),
      ]) : null,
      job && (job.status === 'failed' || job.status === 'cancelled') && job.error ? h(IssueNotice, {
        key: 'jerr', error: job.error, compact: true, copyId: 'job-error:' + (job.id || ''),
        onRetry: typeof onGenerate === 'function' ? onGenerate : null,
      }) : null,
    ]),
    ]),
  ])
}

export { PromptPanel }
