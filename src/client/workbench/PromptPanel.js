// 提示词、画风与生成参数面板。
import { cx } from '../shared/api.js'
import { ASPECTS, ASPECT_LABELS, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { aspectBox } from '../shared/format.js'
import { React, h, useEffect, useRef, useState } from '../shared/react.js'
import { PromptWarnings } from '../shared/prompt-display.js'
import { Icon, styleOptionNodes } from '../shared/ui.js'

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
  const [tplDelete, setTplDelete] = useState('')
  const assistInfo = props.promptAssist || { available: false, model: '' }
  const [assistState, setAssistState] = useState(null)
  const [chatState, setChatState] = useState(null)
  const assistBusy = !!(assistState && assistState.busy)
  const chatBusy = !!(chatState && chatState.busy)
  const assistMounted = useRef(true)
  const assistRequestRef = useRef(0)
  const chatRequestRef = useRef(0)
  useEffect(function () {
    assistMounted.current = true
    return function () {
      assistMounted.current = false
      assistRequestRef.current += 1
      chatRequestRef.current += 1
    }
  }, [])
  const modeForAssist = modeDef.id || ''
  useEffect(function () {
    assistRequestRef.current += 1
    chatRequestRef.current += 1
    setAssistState(null)
    setChatState(null)
  }, [modeForAssist])

  function closeAssist() {
    assistRequestRef.current += 1
    setAssistState(null)
  }

  function runAssist(iteration, goal) {
    if (assistBusy || !assistInfo.available || typeof props.onAssist !== 'function') return
    const nextIteration = typeof iteration === 'number' ? iteration : 0
    const nextGoal = typeof goal === 'string' ? goal : ''
    const token = ++assistRequestRef.current
    setAssistState({ busy: true, iteration: nextIteration, goal: nextGoal, prompt: '', notes: '', error: '', model: '' })
    Promise.resolve(props.onAssist(nextIteration, nextGoal)).then(function (r) {
      if (!assistMounted.current || token !== assistRequestRef.current) return
      setAssistState({
        busy: false, iteration: nextIteration, goal: nextGoal,
        prompt: (r && r.prompt) || '',
        notes: (r && r.notes) || '',
        error: '',
        model: (r && r.model) || assistInfo.model || '',
      })
    }).catch(function (e) {
      if (!assistMounted.current || token !== assistRequestRef.current) return
      setAssistState({
        busy: false, iteration: nextIteration, goal: nextGoal,
        prompt: '', notes: '',
        error: String((e && e.message) || e),
        model: '',
      })
    })
  }

  function applyAssist(mode) {
    if (!assistState || !assistState.prompt) return
    if (mode === 'append' && String(prompt || '').trim()) {
      setPrompt(String(prompt).replace(/\s+$/, '') + '\n' + assistState.prompt)
    } else {
      setPrompt(assistState.prompt)
    }
    setAssistState(null)
  }

  function openChat() {
    if (!assistInfo.available) return
    setAssistState(null)
    setChatState(function (prev) {
      return prev || { messages: [], input: '', busy: false, error: '', model: assistInfo.model || '' }
    })
  }

  function closeChat() {
    chatRequestRef.current += 1
    setChatState(null)
  }

  function setChatInput(value) {
    setChatState(function (prev) {
      return prev ? Object.assign({}, prev, { input: value, error: '' }) : prev
    })
  }

  function sendChat(presetText) {
    if (!assistInfo.available || typeof props.onCreativeChat !== 'function') return
    if (chatBusy || !chatState) return
    const content = String(presetText !== undefined ? presetText : chatState.input || '').trim()
    if (!content) return
    const historyMessages = Array.isArray(chatState.messages) ? chatState.messages : []
    const nextMessages = historyMessages.concat([{ role: 'user', content: content }]).slice(-12)
    const token = ++chatRequestRef.current
    setChatState({
      messages: nextMessages,
      input: '',
      busy: true,
      error: '',
      model: chatState.model || assistInfo.model || '',
    })
    Promise.resolve(props.onCreativeChat(nextMessages)).then(function (r) {
      if (!assistMounted.current || token !== chatRequestRef.current) return
      setChatState(function (prev) {
        if (!prev) return prev
        return Object.assign({}, prev, {
          busy: false,
          error: '',
          model: (r && r.model) || prev.model || assistInfo.model || '',
          messages: (prev.messages || []).concat([{ role: 'assistant', content: (r && r.reply) || '' }]),
        })
      })
    }).catch(function (e) {
      if (!assistMounted.current || token !== chatRequestRef.current) return
      setChatState(function (prev) {
        return prev ? Object.assign({}, prev, {
          busy: false,
          error: String((e && e.message) || e),
          input: content,
          messages: historyMessages,
        }) : prev
      })
    })
  }

  function useChatReply(content) {
    const text = String(content || '').trim()
    if (!text) return
    setPrompt(text)
    setChatState(null)
  }

  const validation = composition && composition.validation
  const errors = (validation && validation.errors) || []
  const ok = !!(validation && validation.ok)
  const qualityWarnings = composition && Array.isArray(composition.warnings) ? composition.warnings : []
  const providerCap = props.providerCapabilities || {}
  const perRequest = Math.max(1, Math.round(Number(providerCap.maxImagesPerRequest) || 1))
  const simple = !!props.simple
  const modeId = modeDef.id || ''
  const currentStylePreset = styles.find(function (s) { return s.value === style }) || styles[0] || { label: '', prompt: '' }
  const styleControl = modeDef.showStyles ? h('div', { key: 'style', className: 'iwb-field' }, [
    h('div', { key: 'head', className: 'iwb-field-head' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '画风'),
      h('span', { key: 'h', className: 'iwb-field-hint', title: currentStylePreset.prompt || '' }, currentStylePreset.prompt || '跟随参考图'),
    ]),
    h('select', {
      key: 's', className: 'iwb-input', value: style, 'aria-label': '画风预设',
      onChange: function (e) { setStyle(e.target.value) },
    }, styleOptionNodes(styles, styleGroups)),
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
  const ASSIST_GOALS = [
    ['更具体', '更具体，补足主体、动作、场景、光线与材质细节'],
    ['去 AI 味', '减少电影感、精修感和空泛大片词，改成真实抓拍、自然皮肤纹理、现场混合光与生活化细节，保留原设定'],
    ['更有电影感', '更有电影感与镜头语言，保持原意'],
    ['更简洁', '更简洁，去掉冗余形容词，保留关键设定'],
    ['补全细节', '补全缺失的画面细节，使描述可直接用于生成'],
  ]
  const CHAT_QUICK_ACTIONS = [
    ['3 个画面方向', '请结合当前创作上下文，给我 3 个有明显差异的画面方案；每个写清主体与场景、动作构图、光线氛围，以及适合当前模式的原因。'],
    ['推荐画风', '根据当前画面描述和参考图，从可用画风预设里推荐 2–3 个最合适的，并说明差异和对应的 style 值。'],
    ['诊断提示词', '请检查我当前的提示词，指出缺少的关键画面信息，并给出一版补全后的提示词。'],
    ['去 AI 味', '检查当前提示词里的 AI 味/大片感词汇，改成更真实的纪实抓拍描述，保留原设定；必要时补充发型锚点与招牌文字虚化说明。'],
    ['镜头与构图', '针对当前画面，给我 2–3 个更有画面感的镜头景别、机位和构图建议。'],
  ]
  const assistNode = assistState ? h('div', { key: 'assist', className: cx('iwb-assist-panel', assistState.error && 'error') }, [
    h('div', { key: 'head', className: 'iwb-assist-head' }, [
      h('span', { key: 't', className: 'iwb-assist-title' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
        'AI 提示词建议',
      ]),
      assistState.busy
        ? h('span', { key: 'm', className: 'iwb-assist-model' }, '思考中…')
        : (assistState.model ? h('span', { key: 'm', className: 'iwb-assist-model', title: assistState.model }, assistState.model) : null),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn tiny iwb-assist-close',
        'aria-label': '关闭 AI 建议', title: '返回编辑',
        onClick: closeAssist,
      }, h(Icon, { name: 'x', size: 12 })),
    ]),
    assistState.busy
      ? h('div', { key: 'loading', className: 'iwb-assist-loading' }, [
        h('span', { key: 's', className: 'iwb-spinner' }),
        '正在结合模式与参考素材润色…',
      ])
      : assistState.error
        ? h('div', { key: 'body', className: 'iwb-assist-body' }, [
          h('div', { key: 'err', className: 'iwb-assist-error' }, assistState.error),
          h('div', { key: 'actions', className: 'iwb-assist-actions' }, [
            h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { runAssist(assistState.iteration || 0, assistState.goal || '') } }, '重试'),
            h('button', { key: 'back', type: 'button', className: 'iwb-btn tiny', onClick: closeAssist }, '返回编辑'),
          ]),
        ])
        : h('div', { key: 'body', className: 'iwb-assist-body' }, [
          h('div', { key: 'text', className: 'iwb-assist-prompt' }, assistState.prompt),
          assistState.notes ? h('div', { key: 'notes', className: 'iwb-assist-notes' }, assistState.notes) : null,
          h('div', { key: 'goals', className: 'iwb-assist-goals' }, ASSIST_GOALS.map(function (g) {
            return h('button', {
              key: g[0], type: 'button', className: cx('iwb-chip iwb-assist-goal', assistState.goal === g[1] && 'active'),
              disabled: assistBusy,
              title: '按这个方向重新优化',
              onClick: function () { runAssist((assistState.iteration || 0) + 1, g[1]) },
            }, g[0])
          })),
          h('div', { key: 'actions', className: 'iwb-assist-actions' }, [
            h('button', { key: 'replace', type: 'button', className: 'iwb-btn tiny primary', onClick: function () { applyAssist('replace') } }, '替换提示词'),
            h('button', { key: 'append', type: 'button', className: 'iwb-btn tiny', onClick: function () { applyAssist('append') } }, '追加到末尾'),
            h('button', { key: 'again', type: 'button', className: 'iwb-btn tiny', onClick: function () { runAssist((assistState.iteration || 0) + 1, assistState.goal || '') } }, '换一版'),
          ]),
        ]),
  ]) : null
  const chatNode = chatState ? h('div', { key: 'chat', className: 'iwb-assist-panel iwb-chat-panel' }, [
    h('div', { key: 'head', className: 'iwb-assist-head' }, [
      h('span', { key: 't', className: 'iwb-assist-title' }, [
        h(Icon, { key: 'i', name: 'chat', size: 12 }),
        'AI 创作助手',
      ]),
      chatState.busy
        ? h('span', { key: 'm', className: 'iwb-assist-model' }, '思考中…')
        : (chatState.model ? h('span', { key: 'm', className: 'iwb-assist-model', title: chatState.model }, chatState.model) : null),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn tiny iwb-assist-close',
        'aria-label': '关闭 AI 创作助手', title: '返回编辑',
        onClick: closeChat,
      }, h(Icon, { name: 'x', size: 12 })),
    ]),
    h('div', { key: 'chips', className: 'iwb-chat-chips' }, CHAT_QUICK_ACTIONS.map(function (x) {
      return h('button', {
        key: x[0], type: 'button', className: 'iwb-chip iwb-chat-chip',
        disabled: chatBusy,
        onClick: function () { sendChat(x[1]) },
      }, x[0])
    })),
    h('div', { key: 'messages', className: 'iwb-chat-messages' },
      chatState.messages && chatState.messages.length
        ? chatState.messages.map(function (msg, i) {
          const isUser = msg.role === 'user'
          return h('div', { key: i, className: cx('iwb-chat-msg', isUser ? 'user' : 'assistant') }, [
            h('div', { key: 'role', className: 'iwb-chat-role' }, isUser ? '你' : '创作助手'),
            h('div', { key: 'content', className: 'iwb-chat-content' }, msg.content),
            !isUser ? h('div', { key: 'acts', className: 'iwb-chat-msg-actions' }, [
              h('button', {
                key: 'use', type: 'button', className: 'iwb-btn tiny',
                title: '把这条回复填入提示词后继续编辑',
                onClick: function () { useChatReply(msg.content) },
              }, '填入提示词'),
            ]) : null,
          ])
        })
        : h('div', { key: 'empty', className: 'iwb-chat-empty' }, [
          h(Icon, { key: 'i', name: 'sparkles', size: 18 }),
          h('div', { key: 'a' }, '让 DSH 对话模型一起想'),
          h('div', { key: 'b' }, '会结合当前模式、提示词、画风与参考图回答，可问灵感、方案对比、风格推荐或提示词诊断。'),
        ])),
    chatState.busy ? h('div', { key: 'thinking', className: 'iwb-chat-thinking' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在思考…']) : null,
    chatState.error ? h('div', { key: 'err', className: 'iwb-assist-error iwb-chat-error' }, chatState.error) : null,
    h('div', { key: 'compose', className: 'iwb-chat-compose' }, [
      h('textarea', {
        key: 'ta', className: 'iwb-textarea iwb-chat-input', rows: 2,
        value: chatState.input || '',
        placeholder: '问灵感、比方案、推荐画风、检查提示词…（Enter 发送，Shift+Enter 换行）',
        'aria-label': 'AI 创作助手输入',
        onChange: function (e) { setChatInput(e.target.value) },
        onKeyDown: function (e) {
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault()
            sendChat()
          }
        },
      }),
      h('button', {
        key: 'send', type: 'button', className: 'iwb-btn primary small iwb-chat-send',
        disabled: chatBusy || !String(chatState.input || '').trim(),
        onClick: function () { sendChat() },
      }, chatBusy ? '思考中…' : '发送'),
    ]),
  ]) : null
  const previewNode = composition && composition.fullPrompt ? h('details', { key: 'preview', className: 'iwb-preview-box' }, [
    h('summary', { key: 's' }, [
      '完整提示词预览',
      h('span', { key: 'len', className: 'iwb-preview-len' }, (composition.promptChars || 0) + ' / ' + (composition.maxChars || 600) + ' 字' + (composition.compacted ? ' · 已压缩' : '') + (qualityWarnings.length ? ' · ' + qualityWarnings.length + ' 项检查提示' : '')),
    ]),
    h('pre', { key: 'p', className: 'iwb-prompt-pre' }, composition.fullPrompt),
    composition.compacted ? h('div', { key: 'api', className: 'iwb-preview-sub' }, '实际发送（精简）：') : null,
    composition.compacted ? h('pre', { key: 'api2', className: 'iwb-prompt-pre' }, composition.apiPrompt) : null,
  ]) : (composeLoading ? h('div', { key: 'cl', className: 'iwb-note' }, '组装提示词中…') : null)

  const assistantNode = chatState ? chatNode : (assistState ? assistNode : null)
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
      key: 'm', type: 'button', className: 'iwb-btn tiny', title: '管理创作项目与 Style Bible / 分镜',
      onClick: function () { if (props.onOpenProjectManager) props.onOpenProjectManager() },
    }, project ? 'Style Bible' : '项目'),
  ])
  return h('aside', { className: 'iwb-right' }, [
    h('div', { key: 'head', className: 'iwb-section-head' }, [
    h('span', { key: 't', className: 'iwb-section-title' }, '提示词与生成'),
    h('span', { key: 's', className: 'iwb-section-sub' }, providerLabel),
    ]),
    projectRow,
    modelRow,
    assistantNode || h('div', { key: 'form', className: 'iwb-prompt-form' }, [
      editKindControl,
      h('section', { key: 'content', className: 'iwb-prompt-section iwb-prompt-content' }, [
      h('div', { key: 'pl', className: 'iwb-field iwb-prompt-field' }, [
        h('div', { key: 'head', className: 'iwb-field-head' }, [
          h('label', { key: 'l', className: 'iwb-field-label', htmlFor: 'iwb-prompt-textarea' }, modeDef.promptLabel || '画面描述'),
          h('div', { key: 'acts', className: 'iwb-prompt-head-actions' }, [
            h('button', {
              key: 'assist', type: 'button',
              className: cx('iwb-assist-trigger', prompt.trim() && 'has-text', assistBusy && 'busy'),
              disabled: !assistInfo.available || assistBusy || busy,
              'aria-busy': assistBusy,
              title: assistInfo.available
                ? '用 DSH 当前对话模型' + (assistInfo.model ? '（' + assistInfo.model + '）' : '') + '优化提示词'
                : 'DSH 尚未配置可用对话模型，请先在 DSH 设置中选择模型',
              onClick: function () { runAssist(0) },
            }, [
              h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
              assistBusy ? 'AI 思考中…' : (prompt.trim() ? 'AI 优化' : 'AI 帮写'),
            ]),
            h('button', {
              key: 'chat', type: 'button',
              className: cx('iwb-assist-trigger iwb-chat-trigger', chatBusy && 'busy'),
              disabled: !assistInfo.available || busy,
              title: assistInfo.available
                ? '用 DSH 当前对话模型做灵感问答、方案对比、风格推荐与提示词诊断'
                : 'DSH 尚未配置可用对话模型，请先在 DSH 设置中选择模型',
              onClick: openChat,
            }, [
              h(Icon, { key: 'i', name: 'chat', size: 12 }),
              '灵感问答',
            ]),
            h('button', {
              key: 'pref', type: 'button', className: 'iwb-assist-trigger iwb-pref-trigger',
              title: '记住这次调整 / 编辑全局创作偏好（默认画风、避免元素、光线、色彩、负面反馈）',
              onClick: function () { if (props.onOpenPreferences) props.onOpenPreferences() },
            }, [
              h(Icon, { key: 'i', name: 'gear', size: 12 }),
              '记住偏好',
            ]),
          ]),
        ]),
        h('textarea', {
          key: 'ta', id: 'iwb-prompt-textarea', className: 'iwb-textarea', rows: simple ? 4 : 7,
          value: prompt,
          placeholder: simple ? '描述想改动的部分或画面要求…' : '描述你想要的画面，越具体越好…',
          onChange: function (e) { setPrompt(e.target.value) },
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
    assistantNode ? null : h('div', { key: 'footer', className: 'iwb-prompt-footer' }, [
      qualityWarnings.length ? h(PromptWarnings, { key: 'warnings', warnings: qualityWarnings, limit: 4 }) : null,
      errors.length > 0 && !busy ? h('div', { key: 'err', className: 'iwb-validation' }, errors.map(function (e, i) { return h('div', { key: i }, '· ' + e) })) : null,
      composeError ? h('div', { key: 'cerr', className: 'iwb-validation' }, composeError) : null,
      h('div', { key: 'actions', className: 'iwb-gen-actions' }, [
        h('button', {
          key: 'fill', type: 'button', className: 'iwb-btn', disabled: busy,
          title: '把当前提示词与参考图带入对话输入框（会切换到对话面板）',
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
  ])
}

export { PromptPanel }
