// 角色表单视图：从 RoleWorkspace 拆出的纯渲染片段。
import { ROLE_ELEMENT_FIELDS, ROLE_GUIDE_STEPS, normalizeLocksClient, roleFieldIsFixed } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { InlinePolishPanel } from '../shared/inline-polish.js'
import { React, h } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'
import { roleTip } from './role-help.js'

function renderPromptExtraField(v) {
  const { rolePromptExtra, setRolePromptExtra } = v

  return h('div', { key: 'prompt-extra', className: 'iwb-field iwb-role-extra-field' }, [
    h('span', { key: 'l', className: 'iwb-field-label-row' }, [
      h('span', { key: 't', className: 'iwb-field-label' }, '补充说明（可选）'),
      roleTip('extra', '本次修改说明'),
    ]),
    h('textarea', {
      key: 'ta', className: 'iwb-textarea iwb-role-extra-textarea', rows: 2,
      value: rolePromptExtra,
      'aria-label': '补充说明（可选）',
      placeholder: '例如：背景偏暖白，外套改短款，不要改变发型',
      onChange: function (e) { setRolePromptExtra(e.target.value) },
    }),
  ])
}

function renderRoleAssistBar(v, opts) {
  const { assistInfo, creating, roleAssistBusy, roleAssistNote, roleAssistScope, roleAssistFeedback, roleAssistUndo, setRoleAssistFeedback, undoRoleAssist, runRoleAssist, selectedRole } = v

  const options = opts || {}
  const info = assistInfo
  const busy = !!roleAssistBusy
  const locked = !creating && selectedRole && selectedRole.status === '已锁定'
  const hasRefs = !!options.hasRefs
  const promptOnly = options.mode === 'prompt' || options.hideExtract === true
  const extractTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
    : !info.available ? 'DSH 当前没有可用的对话模型'
    : !info.visionAvailable ? (info.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型')
    : !hasRefs ? (creating ? '先上传一张参考图，AI 才能识别' : '这个角色还没有图片，先上传原始参考图或生成角色资产')
    : '用 ' + (info.model || 'DSH 对话模型') + ' 从图片提取角色元素（最多 2 张参考图，基准图优先）'
  const refineTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
    : !info.available ? 'DSH 当前没有可用的对话模型'
    : promptOnly
      ? '只依据已填文字补全空白元素并润色：结果先逐字段预览，手动选择应用；不读取参考图'
      : '用 ' + (info.model || 'DSH 对话模型') + ' 整理外观描述、补全视觉元素：结果先逐字段预览，手动选择应用'
  const scopedNote = roleAssistScope === 'consistency' ? '' : roleAssistNote
  const hint = scopedNote || (!info.available
    ? 'DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型。'
    : promptOnly
      ? '仅依据已填文字补全，不读取图片；润色结果先预览、手动选择应用，只改草稿，保存后才生效。'
      : (!info.visionAvailable ? (info.visionReason || '当前模型不支持图片识别，可使用 AI 润色。') : 'AI 识别角色元素会读取最多 2 张参考图并填入草稿，保存后才生效。'))
  // 禁用原因写在可见文本里，不能只放在 title。
  const disabledReasons = []
  if (locked) disabledReasons.push('角色已锁定：解锁后才能使用 AI 识别角色元素 / 润色角色设定')
  else if (!info.available) disabledReasons.push('DSH 当前没有可用的对话模型：AI 识别角色元素与润色角色设定都不可用')
  else if (!promptOnly && !info.visionAvailable) disabledReasons.push((info.visionReason || '当前对话模型不支持图片输入') + '：AI 识别角色元素不可用，润色角色设定仍可用')
  else if (!promptOnly && !hasRefs) disabledReasons.push('还没有参考图：AI 识别角色元素不可用（先上传一张参考图），润色角色设定仍可用')
  return h('div', { key: 'role-assist', className: 'iwb-role-assist' }, [
    h('div', { key: 'head', className: 'iwb-role-assist-head' }, [
      h('span', { key: 't', className: 'iwb-role-assist-title' }, 'AI 辅助'),
      roleTip('assist', 'AI 辅助'),
    ]),
    h('div', { key: 'acts', className: 'iwb-role-assist-actions' }, [
      promptOnly ? null : h('button', {
        key: 'extract', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
        disabled: busy || locked || !info.available || !info.visionAvailable || !hasRefs,
        title: extractTitle,
        onClick: function () { runRoleAssist('extract') },
      }, roleAssistBusy === 'extract' ? '识别中…' : 'AI 识别角色元素'),
      h('button', {
        key: 'refine', type: 'button', className: 'iwb-btn tiny',
        disabled: busy || locked || !info.available,
        title: refineTitle,
        'aria-label': '润色角色设定',
        onClick: function () { runRoleAssist('refine') },
      }, roleAssistBusy === 'refine' ? '整理中…' : '润色角色设定'),
    ]),
    disabledReasons.length ? h('div', { key: 'disabled', className: 'iwb-foot-hint' }, disabledReasons.join('；')) : null,
    hint ? h('div', { key: 'hint', className: cx('iwb-role-assist-hint', scopedNote && 'ok') }, hint) : null,
    h('div', { key: 'feedback', className: 'iwb-role-assist-feedback-row' }, [
      h('input', {
        key: 'in', type: 'text', className: 'iwb-input small',
        value: roleAssistFeedback || '',
        placeholder: '对 AI 结果不满意？告诉它哪里需要改…',
        disabled: busy || locked || !info.available,
        'aria-label': '告诉角色 AI 助手怎么调整',
        onChange: function (e) { if (typeof setRoleAssistFeedback === 'function') setRoleAssistFeedback(e.target.value) },
        onKeyDown: function (e) {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault()
            const text = String(roleAssistFeedback || '').trim()
            if (text) runRoleAssist('refine', text)
          }
        },
      }),
      h('button', {
        key: 'send', type: 'button', className: 'iwb-btn tiny',
        disabled: busy || locked || !info.available || !String(roleAssistFeedback || '').trim(),
        onClick: function () { runRoleAssist('refine', roleAssistFeedback) },
      }, busy ? '调整中…' : '继续优化'),
      roleAssistUndo ? h('button', {
        key: 'undo', type: 'button', className: 'iwb-btn tiny',
        disabled: busy, title: '撤销最近一次 AI 修改，恢复草稿字段',
        onClick: function () { if (typeof undoRoleAssist === 'function') undoRoleAssist() },
      }, '撤销 AI 修改') : null,
    ]),
  ])
}

function inlineFieldTargetKey(kind, key) {
  return (kind === 'change' ? 'change:' : 'field:') + String(key || '')
}

function renderInlineFieldPolish(v, kind, key) {
  const session = v && v.fieldPolishSession
  const targetKey = inlineFieldTargetKey(kind, key)
  if (!session || session.targetKey !== targetKey) return null
  if (v.fieldPolishContextKey && session.contextKey && session.contextKey !== v.fieldPolishContextKey) return null
  const draft = v.draft || {}
  const edits = v.elementEdits || {}
  const currentValue = kind === 'change'
    ? String((edits[key] && edits[key].value) || '')
    : String(draft[key] == null ? '' : draft[key])
  const info = v.assistInfo || {}
  const lockedRole = !v.creating && v.selectedRole && v.selectedRole.status === '已锁定'
  return h(InlinePolishPanel, {
    key: 'inline-polish-' + targetKey,
    session: session,
    currentValue: currentValue,
    available: !!info.available && !lockedRole,
    fixed: roleFieldIsFixed(draft, key),
    allowAppend: true,
    onGenerate: v.runFieldPolish,
    onCancel: typeof v.cancelFieldPolish === 'function' ? v.cancelFieldPolish : function () {},
    onApply: v.applyFieldPolish,
  })
}

function activeRoleElementField(v, fields) {
  const list = Array.isArray(fields) ? fields.filter(Boolean) : []
  if (!list.length) return null
  const requested = v && v.activeRoleField
  const selected = list.find(function (field) { return field.key === requested })
  if (selected) return selected
  const draft = v && v.draft ? v.draft : {}
  const filled = list.find(function (field) { return String(draft[field.key] || '').trim() !== '' })
  return filled || list[0]
}

function renderFieldToolbar(v, fields) {
  const activeField = activeRoleElementField(v, fields)
  if (!activeField) return null
  const { assistInfo, creating, fieldAssistBusy, selectedRole } = v
  const info = assistInfo || {}
  const lockedRole = !creating && selectedRole && selectedRole.status === '已锁定'
  const busy = fieldAssistBusy === activeField.key
  const aiDisabled = busy || !!fieldAssistBusy || !info.available || lockedRole
  const wordcardAvailable = typeof v.openWordcard === 'function'
  const polishSession = v.fieldPolishSession
  const polishOpen = !!(polishSession && polishSession.targetKey === inlineFieldTargetKey('field', activeField.key))
  const aiTitle = !info.available ? 'DSH 当前没有可用的对话模型'
    : (lockedRole ? '角色已锁定，解锁后才能修改'
      : '打开当前字段「' + activeField.label + '」的 AI 润色：先预览原文与建议，再由你替换、插入或取消；结果只写入草稿，保存后才生效')
  const toolbar = h('div', { key: 'field-toolbar', className: 'iwb-role-field-toolbar', role: 'toolbar', 'aria-label': '当前字段工具' }, [
    h('div', { key: 'target', className: 'iwb-role-field-toolbar-target' }, [
      h('span', { key: 'l', className: 'iwb-role-field-toolbar-kicker' }, '当前字段'),
      h('strong', { key: 'v', className: 'iwb-role-field-toolbar-value' }, activeField.label),
      h('span', { key: 'h', className: 'iwb-foot-hint iwb-role-field-toolbar-hint' }, activeField.hint),
    ]),
    h('div', { key: 'acts', className: 'iwb-role-field-toolbar-actions' }, [
      h('button', {
        key: 'wordcard', type: 'button', className: 'iwb-btn tiny',
        disabled: lockedRole || !wordcardAvailable,
        title: lockedRole ? '角色已锁定，解锁后才能修改' : '从词卡选择常用描述，追加到当前字段「' + activeField.label + '」',
        'aria-label': '打开词卡：' + activeField.label,
        onClick: function () { if (wordcardAvailable) v.openWordcard(activeField.key) },
      }, '词卡'),
      h('button', {
        key: 'ai', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
        disabled: aiDisabled,
        title: aiTitle,
        'aria-label': 'AI 润色：' + activeField.label,
        'aria-expanded': polishOpen ? 'true' : 'false',
        onClick: function () {
          if (typeof v.openFieldPolish === 'function') v.openFieldPolish('field', activeField.key, activeField.label)
        },
      }, busy ? '润色中…' : 'AI 润色'),
    ]),
  ])
  const panel = renderInlineFieldPolish(v, 'field', activeField.key)
  return panel ? h(React.Fragment, null, [toolbar, panel]) : toolbar
}

function renderElementCard(v, field, opts) {
  const { assistInfo, creating, draft, selectedRole, toggleRoleLock, updateDraft } = v
  const options = opts || {}
  const active = options.active === true
  const lockedRole = !creating && selectedRole && selectedRole.status === '已锁定'
  const locks = normalizeLocksClient(draft.locks)
  const locked = locks.indexOf(field.lockKey) >= 0
  const hasValue = String(draft[field.key] || '').trim() !== ''
  const selectField = function () {
    if (typeof v.setActiveRoleField === 'function') v.setActiveRoleField(field.key)
  }
  const info = assistInfo || {}
  const nodes = [
    h('div', { key: 'head', className: 'iwb-role-element-head' }, [
      h('button', {
        key: 'l', type: 'button',
        className: cx('iwb-role-element-select', active && 'active'),
        'aria-pressed': active ? 'true' : 'false',
        title: field.hint + '（点击设为当前字段）',
        onClick: selectField,
      }, [
        h('span', { key: 't', className: 'iwb-role-element-label' }, field.label),
        active ? h('span', { key: 'c', className: 'iwb-role-field-current' }, '当前字段') : null,
      ]),
      hasValue ? h('button', {
        key: 'lock', type: 'button', className: cx('iwb-role-lock-chip', locked && 'on'),
        'aria-pressed': locked ? 'true' : 'false', disabled: lockedRole,
        title: locked ? '已固定：后续生成与一致性修复必须保持该特征；点击取消固定' : '未固定：点击固定，后续生成与修复必须保持',
        onClick: function () { toggleRoleLock(field.lockKey) },
      }, [
        locked ? h(Icon, { key: 'i', name: 'check', size: 11 }) : null,
        h('span', { key: 't' }, locked ? '固定' : '未固定'),
      ]) : null,
    ]),
    field.key === 'defaultOutfit' && v.outfitEntries && v.outfitEntries.length
      ? h('select', {
        key: 'outfit-link', className: 'iwb-input small', value: draft.defaultOutfitId || '',
        disabled: lockedRole,
        'aria-label': '关联素材库服饰',
        onFocus: selectField,
        onChange: function (e) {
          selectField()
          const id = e.target.value
          const linked = v.outfitEntries.find(function (x) { return x.id === id })
          updateDraft('defaultOutfitId', id)
          if (linked) updateDraft('defaultOutfit', linked.name)
        },
      }, [h('option', { key: '', value: '' }, '不关联素材库服饰')].concat(
        v.outfitEntries.map(function (o) { return h('option', { key: o.id, value: o.id }, o.name) })
      ).concat(
        draft.defaultOutfitId && !v.outfitEntries.some(function (o) { return o.id === draft.defaultOutfitId })
          ? [h('option', { key: 'missing', value: draft.defaultOutfitId }, '已失效素材：' + draft.defaultOutfitId)]
          : []
      )) : null,
    h('input', {
      key: 'input', type: 'text', className: 'iwb-input', value: draft[field.key] || '',
      placeholder: field.placeholder, disabled: lockedRole,
      title: field.hint,
      onFocus: selectField,
      onChange: function (e) { selectField(); updateDraft(field.key, e.target.value) },
    }),
  ]
  return h('div', { key: field.key, className: cx('iwb-role-element', active && 'active', !info.available && 'ai-unavailable') }, nodes)
}

function renderAppearanceCard(v) {
  const { assistInfo, creating, draft, fieldAssistBusy, selectedRole, updateDraft } = v
  const lockedRole = !creating && selectedRole && selectedRole.status === '已锁定'
  const busy = fieldAssistBusy === 'appearance'
  const polishSession = v.fieldPolishSession
  const polishOpen = !!(polishSession && polishSession.targetKey === inlineFieldTargetKey('field', 'appearance'))
  const openAppearancePolish = function () {
    if (typeof v.openFieldPolish === 'function') v.openFieldPolish('field', 'appearance', '外观描述 / 整体印象')
  }
  return h('div', { key: 'appearance', className: 'iwb-role-element iwb-role-element-wide' }, [
    h('div', { key: 'head', className: 'iwb-role-element-head' }, [
      h('span', { key: 'l', className: 'iwb-role-element-label' }, '外观描述 / 整体印象'),
      h('span', { key: 'tag', className: 'iwb-foot-hint' }, '汇总描述，影响所有生成'),
    ]),
    h('textarea', {
      key: 'ta', className: 'iwb-textarea iwb-role-create-appearance', rows: 3, value: draft.appearance || '',
      'aria-label': '外观描述', placeholder: '例如：银发红瞳的年轻人物，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
      disabled: lockedRole,
      onChange: function (e) { updateDraft('appearance', e.target.value) },
    }),
    h('div', { key: 'foot', className: 'iwb-role-element-foot' }, [
      h('span', { key: 'h', className: 'iwb-foot-hint' }, '只写人物本体；服装交给默认服饰，性别/年龄不确定可留空'),
      h('button', {
        key: 'ai', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
        disabled: busy || !!fieldAssistBusy || !assistInfo.available || lockedRole,
        'aria-label': 'AI 润色：外观描述 / 整体印象',
        'aria-expanded': polishOpen ? 'true' : 'false',
        title: !assistInfo.available ? 'DSH 当前没有可用的对话模型' : (lockedRole ? '角色已锁定，解锁后才能修改' : '打开外观描述的 AI 润色：先预览原文与建议，再由你替换、插入或取消；结果只写入草稿，保存后才生效'),
        onClick: openAppearancePolish,
      }, busy ? '润色中…' : 'AI 润色'),
    ]),
    renderInlineFieldPolish(v, 'field', 'appearance'),
  ])
}

function renderElementSettingsBlock(v, { showAppearance = true } = {}) {
  const { assistInfo, creating, selectedRole } = v
  const lockedRole = !creating && selectedRole && selectedRole.status === '已锁定'
  const activeField = activeRoleElementField(v, ROLE_ELEMENT_FIELDS)
  const aiReason = lockedRole
    ? '角色已锁定：当前字段的「AI 润色」与词卡已停用，解锁后恢复。'
    : !(assistInfo && assistInfo.available)
      ? 'DSH 当前没有可用的对话模型：当前字段的「AI 润色」不可用。'
      : ''
  return h('div', { key: 'elements', className: 'iwb-role-elements' }, [
    showAppearance && renderAppearanceCard(v),
    renderFieldToolbar(v, ROLE_ELEMENT_FIELDS),
    h('div', { key: 'grid', className: 'iwb-role-element-grid' }, ROLE_ELEMENT_FIELDS.map(function (field) {
      return renderElementCard(v, field, { active: activeField && field.key === activeField.key })
    })),
    aiReason ? h('div', { key: 'ai-note', className: 'iwb-foot-hint' }, aiReason) : null,
    h('div', { key: 'note', className: 'iwb-foot-hint' }, '这些字段保存进角色设定，会影响后续所有生成、一致性测试与角色出演；固定字段不会被 AI 建议覆盖，如需让 AI 应用建议请先取消固定；固定不等于角色状态锁定，仍可手工编辑。'),
  ])
}

function renderChangeChipsEditor(v) {
  const { actionBusy, applyElementChanges, assistInfo, clearElementEdits, elementChanges, elementEdits, fieldAssistBusy, saving, selectedRole, toggleElementEdit, updateElementEdit } = v
  const changes = elementChanges || {}
  const count = Object.keys(changes).length
  const locked = selectedRole && selectedRole.status === '已锁定'
  const activeFields = ROLE_ELEMENT_FIELDS.filter(function (field) {
    return elementEdits && elementEdits[field.key] && elementEdits[field.key].enabled === true
  })
  const aiReason = locked
    ? '角色已锁定：解锁后才能用「AI 润色」写本次修改要求'
    : !(assistInfo && assistInfo.available)
      ? 'DSH 当前没有可用的对话模型：「AI 润色」不可用'
      : ''
  return h('div', { key: 'change-chips', className: 'iwb-role-change-chips' }, [
    h('div', { key: 'hint', className: 'iwb-foot-hint' }, count || activeFields.length
      ? '点选要修改的元素并填写；未选中的元素继续沿用参考图与角色设定。'
      : '本次保持不变。需要改某个元素时，点下面的元素标签再填写。'),
    aiReason ? h('div', { key: 'ai-note', className: 'iwb-foot-hint' }, aiReason) : null,
    h('div', { key: 'chips', className: 'iwb-role-change-chip-row' }, ROLE_ELEMENT_FIELDS.map(function (field) {
      const active = !!(elementEdits && elementEdits[field.key] && elementEdits[field.key].enabled === true)
      return h('button', {
        key: field.key, type: 'button',
        className: cx('iwb-role-change-chip', active && 'on'),
        'aria-pressed': active,
        disabled: locked,
        onClick: function () { toggleElementEdit(field.key, !active) },
      }, field.short)
    })),
    activeFields.length ? h('div', { key: 'editors', className: 'iwb-role-change-editors' }, activeFields.map(function (field) {
      const item = elementEdits[field.key]
      const busy = fieldAssistBusy === field.key
      const lockedRole = locked || !selectedRole
      return h('div', { key: field.key, className: 'iwb-role-change-editor' }, [
        h('span', { key: 'l', className: 'iwb-role-element-label' }, field.label),
        h('div', { key: 'row', className: 'iwb-role-change-editor-row' }, [
          h('input', {
            key: 'i', type: 'text', className: 'iwb-input', value: item.value || '',
            placeholder: '改成：' + field.placeholder.replace(/^例如：/, ''),
            disabled: locked,
            onChange: function (e) { updateElementEdit(field.key, e.target.value) },
          }),
          h('button', {
            key: 'ai', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
            disabled: busy || !!fieldAssistBusy || !assistInfo.available || locked,
            'aria-label': 'AI 润色本次修改：' + field.label,
            'aria-expanded': !!(v.fieldPolishSession && v.fieldPolishSession.targetKey === inlineFieldTargetKey('change', field.key)) ? 'true' : 'false',
            title: !assistInfo.available ? 'DSH 当前没有可用的对话模型' : (locked ? '角色已锁定，解锁后才能修改' : '根据当前角色设定润色一句本次修改要求：先预览建议，再决定替换、插入或取消（只写入本次调整，不保存进角色设定）'),
            onClick: function () {
              if (typeof v.openFieldPolish === 'function') v.openFieldPolish('change', field.key, field.label + ' · 本次修改')
            },
          }, busy ? '生成中…' : 'AI 润色'),
        ]),
        renderInlineFieldPolish(v, 'change', field.key),
      ])
    })) : null,
    count ? h('div', { key: 'actions', className: 'iwb-role-change-actions' }, [
      h('span', { key: 's', className: 'iwb-foot-hint' }, '已选 ' + count + ' 个元素，仅作用于本次生成，不保存进角色设定'),
      h('button', { key: 'clear', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy || saving, onClick: clearElementEdits }, '清除本次修改'),
      h('button', {
        key: 'apply', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
        disabled: !!actionBusy || saving || !selectedRole || selectedRole.status === '已锁定',
        title: '把以上元素内容写入角色设定并保存新版本；不会生成图片',
        onClick: applyElementChanges,
      }, '满意后写入角色设定'),
    ]) : null,
  ])
}

function renderPromptGuide(v) {
  const { promptStep, setPromptStep } = v
  const steps = ROLE_GUIDE_STEPS
  const stepIndex = Math.max(0, Math.min(steps.length - 1, Number(promptStep) || 0))
  const step = steps[stepIndex]
  const content = []
  if (step.fields.indexOf('appearance') >= 0) content.push(renderAppearanceCard(v))
  const fieldCards = ROLE_ELEMENT_FIELDS.filter(function (field) { return step.fields.indexOf(field.key) >= 0 })
  if (fieldCards.length) {
    const activeField = activeRoleElementField(v, fieldCards)
    content.push(renderFieldToolbar(v, fieldCards))
    content.push(h('div', { key: 'grid', className: 'iwb-role-element-grid' }, fieldCards.map(function (field) {
      return renderElementCard(v, field, { active: activeField && field.key === activeField.key })
    })))
  }
  return h('div', { key: 'prompt-guide', className: 'iwb-role-guide' }, [
    h('div', { key: 'steps', className: 'iwb-role-guide-steps' }, steps.map(function (item, index) {
      const active = index === stepIndex
      const done = index < stepIndex
      return h('button', {
        key: item.id, type: 'button',
        className: cx('iwb-role-guide-step', active && 'active', done && 'done'),
        'aria-current': active ? 'step' : undefined,
        onClick: function () { setPromptStep(index) },
      }, [
        h('span', { key: 'n', className: 'iwb-role-guide-step-num' }, done ? h(Icon, { name: 'check', size: 10 }) : String(index + 1)),
        h('span', { key: 't' }, item.title),
      ])
    })),
    h('div', { key: 'body', className: 'iwb-role-guide-body' }, [
      h('div', { key: 'hint', className: 'iwb-foot-hint' }, step.hint),
      content,
    ]),
    h('div', { key: 'nav', className: 'iwb-role-guide-nav' }, [
      h('button', {
        key: 'prev', type: 'button', className: 'iwb-btn small', disabled: stepIndex === 0,
        onClick: function () { setPromptStep(Math.max(0, stepIndex - 1)) },
      }, '上一项'),
      stepIndex < steps.length - 1
        ? h('button', {
          key: 'next', type: 'button', className: 'iwb-btn small primary',
          onClick: function () { setPromptStep(Math.min(steps.length - 1, stepIndex + 1)) },
        }, '下一项')
        : h('span', { key: 'done', className: 'iwb-foot-hint' }, '修改后请保存角色设定。'),
    ]),
  ])
}

function renderRoleDetailsNode(v) {
  const { creating, draft, selectedRole, setDraft, updateDraft } = v
  const locked = !creating && selectedRole && selectedRole.status === '已锁定'

  const hasLegacy = ['fixed', 'negative', 'hairVariants', 'situational']
    .some(function (k) { return String(draft[k] || '').trim() !== '' })
  const nodes = [
    h(Field, { key: 'persona', label: '人设（仅对话 / 灵感问答）', hint: '不会发给生图模型，用于对话创作、语气和故事背景' },
      h('textarea', {
        className: 'iwb-textarea', rows: 3, value: draft.persona || '',
        disabled: locked,
        placeholder: '例如：外冷内热的赏金猎人，说话简短，习惯用行动表达关心',
        onChange: function (e) { updateDraft('persona', e.target.value) },
      })),
  ]
  if (hasLegacy) {
    nodes.push(h('div', { key: 'legacy', className: 'iwb-role-legacy' }, [
      h('span', { key: 't' }, '检测到旧版固定特征 / 负面约束 / 发型变体 / 情境穿搭字段。它们仍保留兼容，但新界面不再编辑；可清除旧字段。'),
      h('button', {
        key: 'clear', type: 'button', className: 'iwb-btn tiny', disabled: locked,
        onClick: function () { setDraft(function (prev) { return Object.assign({}, prev, { fixed: '', negative: '', hairVariants: '', situational: '' }) }) },
      }, '清除旧版字段'),
    ]))
  }
  return h('div', { key: 'role-details', className: 'iwb-role-details-body' }, nodes)
}

function renderRoleManageNode(v) {
  const { creating, draft, note, selectedRole, setNote, updateDraft } = v
  const locked = !creating && selectedRole && selectedRole.status === '已锁定'

  return h('div', { key: 'role-manage', className: 'iwb-role-details-body' }, [
    h('div', { key: 'row1', className: 'iwb-config-grid' }, [
      h(Field, { key: 'tags', label: '标签' },
        h('input', { type: 'text', className: 'iwb-input', value: draft.tags, placeholder: '蓝发, 冷淡', disabled: locked, onChange: function (e) { updateDraft('tags', e.target.value) } })),
      h(Field, { key: 'aliases', label: '别名' },
        h('input', { type: 'text', className: 'iwb-input', value: draft.aliases, placeholder: '用逗号分隔', disabled: locked, onChange: function (e) { updateDraft('aliases', e.target.value) } })),
    ]),
    h(Field, { key: 'note', label: '版本说明（可选）', hint: '会记录在版本快照里' },
      h('input', { type: 'text', className: 'iwb-input', value: note, placeholder: '例如：补充脸部锚点与默认服饰', disabled: locked, onChange: function (e) { setNote(e.target.value) } })),
  ])
}

function renderRolePreviewNode(v) {
  const { previewBusy, rolePreview, setPreviewOpen } = v

  const preview = rolePreview
  return h('details', {
    key: 'role-preview', className: 'iwb-role-advanced',
    onToggle: function (e) { setPreviewOpen(!!e.currentTarget.open) },
  }, [
    h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['角色固定设定预览（最多 600 字）', roleTip('preview', '实际角色提示词预览')]),
    h('div', { key: 'body', className: 'iwb-role-advanced-body iwb-role-preview-body' }, [
      previewBusy
        ? h('div', { key: 'loading', className: 'iwb-foot-hint' }, '生成预览中…')
        : preview && preview.error
          ? h('div', { key: 'err', className: 'iwb-live-err' }, '预览失败：' + preview.error)
          : preview
            ? h(React.Fragment, { key: 'preview' }, [
              h('div', { key: 'meta', className: 'iwb-role-preview-meta' }, [
                h('span', { key: 't' }, '角色固定设定'),
                h('span', { key: 'n', className: cx('iwb-pill', preview.clipped && 'lock') }, preview.identityLength + ' / ' + preview.maxChars + ' 字'),
              ]),
              h('pre', { key: 'p', className: 'iwb-role-preview-text' }, preview.identity || '（暂无角色设定内容）'),
              preview.description ? h('div', { key: 'd', className: 'iwb-foot-hint' }, '角色出演参考说明：' + preview.description) : null,
              preview.warnings && preview.warnings.length ? h('div', { key: 'w', className: 'iwb-role-preview-warn' }, preview.warnings.map(function (w, i) {
                return h('div', { key: i }, '· ' + w)
              })) : null,
            ])
            : h('div', { key: 'idle', className: 'iwb-foot-hint' }, '展开后根据当前表单自动生成。'),
    ]),
  ])
}

export {
  renderAppearanceCard,
  renderFieldToolbar,
  renderPromptExtraField,
  renderRoleAssistBar,
  renderElementCard,
  renderElementSettingsBlock,
  renderChangeChipsEditor,
  renderPromptGuide,
  renderRoleDetailsNode,
  renderRoleManageNode,
  renderRolePreviewNode,
}
