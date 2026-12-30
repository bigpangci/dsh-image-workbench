// 角色设定多字段 AI 润色预览：逐字段对照原文与建议，手动勾选应用或取消。
// 原稿快照用于检测生成后的手工修改；陈旧字段需要显式确认当前值才允许覆盖。
import { cx } from './api.js'
import { roleAllLockableFieldsFixed, roleFieldIsFixed } from '../roles/role-model.js'
import { h, useEffect, useState } from './react.js'
import { Icon } from './ui.js'

const ROLE_ASSIST_PREVIEW_FIELDS = [
  { key: 'appearance', label: '外观描述' },
  { key: 'face', label: '脸型 / 五官' },
  { key: 'hair', label: '发型 / 发色' },
  { key: 'eyes', label: '眼睛' },
  { key: 'body', label: '体型' },
  { key: 'signature', label: '标志特征' },
  { key: 'defaultOutfit', label: '默认服饰' },
]

function roleAssistSnapshotFields(draft) {
  const source = draft && typeof draft === 'object' ? draft : {}
  const out = {}
  ROLE_ASSIST_PREVIEW_FIELDS.forEach(function (field) {
    out[field.key] = String(source[field.key] == null ? '' : source[field.key])
  })
  return out
}

function buildRoleAssistPreviewFields(baseFields, nextFields) {
  const base = baseFields && typeof baseFields === 'object' ? baseFields : {}
  const next = nextFields && typeof nextFields === 'object' ? nextFields : {}
  const fields = []
  ROLE_ASSIST_PREVIEW_FIELDS.forEach(function (field) {
    const raw = next[field.key]
    const suggestion = typeof raw === 'string' ? raw.trim() : ''
    if (!suggestion) return
    fields.push({
      key: field.key,
      label: field.label,
      original: String(base[field.key] == null ? '' : base[field.key]),
      suggestion: suggestion,
    })
  })
  return fields
}

function roleAssistFieldCurrent(draft, key) {
  const source = draft && typeof draft === 'object' ? draft : {}
  return String(source[key] == null ? '' : source[key])
}

function roleAssistFieldState(entry, draft, confirmedStale) {
  const current = roleAssistFieldCurrent(draft, entry && entry.key)
  const original = String(entry && entry.original != null ? entry.original : '')
  const suggestion = String(entry && entry.suggestion != null ? entry.suggestion : '').trim()
  const stale = current !== original
  const unchanged = !!suggestion && suggestion === original
  const already = !!suggestion && !unchanged && stale && current === suggestion
  const confirmedValue = confirmedStale && typeof confirmedStale === 'object' ? confirmedStale[entry.key] : undefined
  const confirmed = stale && confirmedValue !== undefined && String(confirmedValue) === current
  const fixed = roleFieldIsFixed(draft, entry && entry.key)
  return {
    current: current,
    original: original,
    suggestion: suggestion,
    stale: stale,
    unchanged: unchanged,
    already: already,
    confirmed: confirmed,
    fixed: fixed,
  }
}

function defaultRoleAssistSelection(preview, draft) {
  const selected = {}
  if (!preview || preview.status !== 'ready') return selected
  const fields = Array.isArray(preview.fields) ? preview.fields : []
  fields.forEach(function (entry) {
    const state = roleAssistFieldState(entry, draft, {})
    if (entry.suggestion && !state.fixed && !state.unchanged && !state.already && !state.stale) selected[entry.key] = true
  })
  return selected
}

/** 校验并整理待应用的字段更新；陈旧字段未按当前值确认时不会进入 updates。 */
function collectRoleAssistApply(preview, draft, selectedKeys, confirmedStale) {
  const fields = preview && Array.isArray(preview.fields) ? preview.fields : []
  const selected = Array.isArray(selectedKeys) ? selectedKeys : []
  const updates = {}
  const blocked = []
  selected.forEach(function (key) {
    const entry = fields.find(function (item) { return item && item.key === key })
    if (!entry) return
    const state = roleAssistFieldState(entry, draft, confirmedStale)
    if (!state.suggestion) return
    if (state.fixed) {
      blocked.push({ key: entry.key, label: entry.label, reason: '字段已固定' })
      return
    }
    if (state.unchanged || state.already) return
    if (state.stale && !state.confirmed) {
      blocked.push({ key: entry.key, label: entry.label, reason: '原文已变化' })
      return
    }
    if (state.current !== state.suggestion) updates[entry.key] = state.suggestion
  })
  return { updates: updates, blocked: blocked }
}

function RoleAssistPreviewPanel(props) {
  const preview = props.preview || {}
  const draft = props.draft || {}
  const lockedRole = props.roleLocked === true
  const available = props.available !== false && !lockedRole
  const ready = preview.status === 'ready'
  const running = preview.status === 'running'
  const failed = preview.status === 'error'
  const fields = Array.isArray(preview.fields) ? preview.fields : []
  const requestKey = String(preview.requestId || '') + ':' + String(preview.status || '')
  const initialSelection = defaultRoleAssistSelection(preview, draft)
  const [selectionState, setSelectionState] = useState(function () {
    return { key: requestKey, selected: initialSelection, confirmed: {} }
  })
  const activeSelection = selectionState.key === requestKey
    ? selectionState
    : { key: requestKey, selected: initialSelection, confirmed: {} }
  const selected = activeSelection.selected
  const confirmedStale = activeSelection.confirmed

  useEffect(function () {
    setSelectionState({ key: requestKey, selected: defaultRoleAssistSelection(preview, draft), confirmed: {} })
  }, [requestKey])

  const rows = fields.map(function (entry) {
    const state = roleAssistFieldState(entry, draft, confirmedStale)
    const selectable = ready && available && !state.fixed && !!state.suggestion && !state.unchanged && !state.already && (!state.stale || state.confirmed)
    const checked = selectable && !!selected[entry.key]
    return { entry: entry, state: state, selectable: selectable, checked: checked }
  })
  const selectedKeys = rows.filter(function (row) { return row.checked }).map(function (row) { return row.entry.key })
  const fixedRows = rows.filter(function (row) { return row.state.fixed })
  const allLockableFixed = roleAllLockableFieldsFixed(draft)
  const targetName = String(preview.roleName || '当前角色')
  const scopeConsistency = preview.scope === 'consistency'

  function updateSelection(updater) {
    setSelectionState(function (prev) {
      const base = prev.key === requestKey ? prev : { key: requestKey, selected: initialSelection, confirmed: {} }
      return updater(base)
    })
  }

  function toggleRow(key, checked) {
    updateSelection(function (prev) {
      return Object.assign({}, prev, { selected: Object.assign({}, prev.selected, { [key]: !!checked }) })
    })
  }

  function confirmStale(row) {
    const currentValue = row.state.current
    updateSelection(function (prev) {
      return Object.assign({}, prev, {
        confirmed: Object.assign({}, prev.confirmed, { [row.entry.key]: currentValue }),
        selected: Object.assign({}, prev.selected, { [row.entry.key]: true }),
      })
    })
  }

  function callCancel(event) {
    if (event) {
      event.preventDefault()
      event.stopPropagation()
    }
    if (typeof props.onCancel === 'function') props.onCancel()
  }

  function callApply() {
    if (!available || !ready || !selectedKeys.length || typeof props.onApply !== 'function') return
    props.onApply(selectedKeys.slice(), Object.assign({}, confirmedStale))
  }

  function statusLabelOf(row) {
    if (row.state.fixed) return '已固定'
    if (row.state.unchanged) return '与原文一致'
    if (row.state.already) return '当前已是建议内容'
    if (row.state.stale && !row.state.confirmed) return '原文已变化'
    if (row.state.stale && row.state.confirmed) return '已确认覆盖'
    return '建议修改'
  }

  const nodes = [
    h('div', { key: 'head', className: 'iwb-role-assist-preview-head' }, [
      h('div', { key: 'title', className: 'iwb-role-assist-preview-title' }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 12 }),
        h('span', { key: 't' }, '润色角色设定 · 目标：' + targetName),
      ]),
      h('button', {
        key: 'close',
        type: 'button',
        className: 'iwb-btn tiny',
        title: '取消本次润色预览（Esc）',
        'aria-label': '取消角色设定润色预览',
        onClick: callCancel,
      }, '取消'),
    ]),
    h('div', { key: 'scope', className: 'iwb-foot-hint' }, scopeConsistency
      ? '目标：当前角色设定草稿（一致性修复建议）。仅在你勾选并应用后写入草稿，不自动保存。'
      : '目标：当前角色设定草稿。逐字段对照后手动勾选应用；不自动写入，不自动保存。'),
  ]
  if (ready && (fixedRows.length || allLockableFixed)) {
    nodes.push(h('div', { key: 'fixed-note', className: 'iwb-role-assist-preview-fixed-note', role: 'status' }, allLockableFixed
      ? '当前 6 个可固定字段全部处于「固定」状态' + (preview.contextKey === 'new' ? '（新建角色默认如此）' : '') + '。固定字段只展示 AI 建议，不会默认勾选或应用；如需应用，请先在字段卡片上点「固定」取消固定，再重新生成或勾选。'
      : '已固定 ' + fixedRows.length + ' 个字段：固定字段只展示 AI 建议，不会默认勾选或应用；如需应用，请先在字段卡片上点「固定」取消固定，再重新生成或勾选。'))
  }

  if (lockedRole) {
    nodes.push(h('div', { key: 'locked', className: 'iwb-role-assist-preview-error', role: 'alert' }, '角色已锁定，解锁后才能应用 AI 建议。'))
  } else if (!available) {
    nodes.push(h('div', { key: 'unavailable', className: 'iwb-role-assist-preview-error', role: 'alert' }, 'DSH 当前没有可用的对话模型，无法生成或应用建议。'))
  }

  if (running) {
    nodes.push(h('div', { key: 'running', className: 'iwb-role-assist-preview-status', role: 'status' }, [
      h(Icon, { key: 'i', name: 'refresh', size: 12 }),
      '正在生成角色设定润色建议… 不会自动写入或保存草稿。',
    ]))
  }

  if (failed) {
    nodes.push(h('div', { key: 'error', className: 'iwb-role-assist-preview-error', role: 'alert' }, preview.error || '角色 AI 助手失败，请重试。'))
    nodes.push(h('div', { key: 'error-actions', className: 'iwb-role-assist-preview-actions' }, [
      h('span', { key: 'h', className: 'iwb-foot-hint' }, '生成失败不会修改当前草稿'),
      available && typeof props.onRetry === 'function'
        ? h('button', {
          key: 'retry', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
          onClick: function () { props.onRetry() },
        }, '重试')
        : null,
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: callCancel }, '取消'),
    ]))
  }

  if (ready) {
    if (preview.notes) nodes.push(h('div', { key: 'notes', className: 'iwb-foot-hint' }, 'AI 说明：' + preview.notes))
    nodes.push(h('div', { key: 'list', className: 'iwb-role-assist-preview-list' }, rows.map(function (row) {
      const entry = row.entry
      const state = row.state
      return h('div', {
        key: entry.key,
        className: cx('iwb-role-assist-preview-row', !row.selectable && 'is-disabled', state.stale && 'is-stale'),
        'data-field': entry.key,
      }, [
        h('div', { key: 'head', className: 'iwb-role-assist-preview-row-head' }, [
          h('label', { key: 'check', className: 'iwb-role-assist-preview-check' }, [
            h('input', {
              key: 'cb',
              type: 'checkbox',
              checked: row.checked,
              disabled: !row.selectable,
              'aria-label': '应用建议：' + entry.label,
              onChange: function (event) { toggleRow(entry.key, event.target.checked) },
            }),
            h('span', { key: 'f', className: 'iwb-role-assist-preview-field' }, entry.label),
          ]),
          h('span', { key: 'badge', className: cx('iwb-pill', state.stale && !state.confirmed && 'lock', row.checked && 'ok') }, statusLabelOf(row)),
        ]),
        h('div', { key: 'compare', className: 'iwb-role-assist-preview-compare' }, [
          h('div', { key: 'orig', className: 'iwb-role-assist-preview-block' }, [
            h('div', { key: 'l', className: 'iwb-role-assist-preview-label' }, '原文（生成时）'),
            h('div', { key: 'v', className: 'iwb-role-assist-preview-text' }, state.original || '（空）'),
          ]),
          h('div', { key: 'sug', className: 'iwb-role-assist-preview-block is-suggestion' }, [
            h('div', { key: 'l', className: 'iwb-role-assist-preview-label' }, 'AI 建议'),
            h('div', { key: 'v', className: 'iwb-role-assist-preview-text' }, state.suggestion || '（空）'),
          ]),
        ]),
        state.fixed ? h('div', { key: 'fixed', className: 'iwb-role-assist-preview-warn is-blocked', role: 'status' },
          '字段已固定：仅展示 AI 建议，不会默认勾选或应用。如需应用，请先在字段卡片上点「固定」取消固定，再重新生成或勾选。') : null,
        state.stale && !state.already && !state.fixed ? h('div', { key: 'stale', className: 'iwb-role-assist-preview-row-foot' }, [
          h('div', {
            key: 'w',
            className: cx('iwb-role-assist-preview-warn', !state.confirmed && 'is-blocked'),
            role: state.confirmed ? 'status' : 'alert',
          }, state.confirmed
            ? '已确认用建议覆盖当前原文「' + (state.current || '（空）') + '」'
            : '原文已变化：当前为「' + (state.current || '（空）') + '」。为避免误写，请确认后再应用此字段。'),
          !state.confirmed && available ? h('button', {
            key: 'confirm',
            type: 'button',
            className: 'iwb-btn tiny',
            'aria-label': '确认覆盖当前原文：' + entry.label,
            onClick: function () { confirmStale(row) },
          }, '确认覆盖当前原文') : null,
        ]) : null,
        entry.key === 'defaultOutfit' && draft.defaultOutfitId
          ? h('div', { key: 'outfit-link', className: 'iwb-foot-hint' }, '应用默认服饰后会解除当前关联的素材库服饰，只保留文本设定。')
          : null,
      ])
    })))
    const selectableCount = rows.filter(function (row) { return row.selectable }).length
    nodes.push(h('div', { key: 'actions', className: 'iwb-role-assist-preview-actions' }, [
      h('span', { key: 'h', className: 'iwb-foot-hint' }, '已选 ' + selectedKeys.length + ' 项' + (selectableCount === 0 ? ' · 暂无可应用字段' : '') + ' · 应用后仅写入草稿，不自动保存'),
      h('button', {
        key: 'apply',
        type: 'button',
        className: 'iwb-btn small primary',
        disabled: !available || selectedKeys.length === 0,
        title: '把已勾选的字段建议写入角色草稿；不会保存角色，也不会生成图片',
        onClick: callApply,
      }, selectedKeys.length ? '应用所选（' + selectedKeys.length + '）' : '应用所选'),
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', onClick: callCancel }, '取消'),
    ]))
  }

  return h('section', {
    key: 'role-assist-preview',
    className: 'iwb-role-assist-preview',
    role: 'region',
    'aria-label': '润色角色设定预览：' + targetName,
    onKeyDown: function (event) {
      if (event.key === 'Escape') callCancel(event)
    },
  }, nodes)
}

function roleAssistPreviewNode(v) {
  const preview = v && v.roleAssistPreview
  if (!preview) return null
  return h(RoleAssistPreviewPanel, {
    key: 'role-assist-preview',
    preview: preview,
    draft: v.draft || {},
    roleLocked: !v.creating && !!(v.selectedRole && v.selectedRole.status === '已锁定'),
    available: !!(v.assistInfo && v.assistInfo.available),
    onApply: v.applyRoleAssistPreview,
    onCancel: v.cancelRoleAssistPreview,
    onRetry: v.retryRoleAssistPreview,
  })
}

export {
  ROLE_ASSIST_PREVIEW_FIELDS,
  roleAssistSnapshotFields,
  buildRoleAssistPreviewFields,
  roleAssistFieldState,
  defaultRoleAssistSelection,
  collectRoleAssistApply,
  RoleAssistPreviewPanel,
  roleAssistPreviewNode,
}
