// 角色词卡弹窗：内置精选 + 本地自定义词条，点选写入当前角色字段。
import { apiGet, apiPut, cx } from '../shared/api.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'
import { Icon, SearchInput, useDialogA11y } from '../shared/ui.js'
import { fieldHasWord, insertWord, wordcardGroupForField } from './role-wordbank-model.js'

const MAX_CUSTOM_WORD_LEN = 40

function RoleWordcardModal(props) {
  const fieldKey = props.fieldKey || ''
  const fieldLabel = props.fieldLabel || '角色字段'
  const value = String(props.value == null ? '' : props.value)
  const maxLen = Number(props.maxLen) > 0 ? Math.floor(Number(props.maxLen)) : 0
  const onApply = props.onApply
  const onClose = props.onClose
  const dialogRef = useRef(null)
  const [groups, setGroups] = useState([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [activeKey, setActiveKey] = useState('')
  const [query, setQuery] = useState('')
  const [customInput, setCustomInput] = useState('')
  const [saving, setSaving] = useState(false)

  useDialogA11y(true, function () { if (!saving && typeof onClose === 'function') onClose() }, dialogRef)

  useEffect(function () {
    let alive = true
    setBusy(true)
    apiGet('/role-wordbank').then(function (res) {
      if (!alive) return
      const list = res && Array.isArray(res.groups) ? res.groups : []
      setGroups(list)
      const wanted = wordcardGroupForField(fieldKey)
      const initial = list.find(function (g) { return g && g.key === wanted }) || list[0] || null
      setActiveKey(initial ? initial.key : '')
      setError('')
    }).catch(function (e) {
      if (alive) setError('读取词卡失败：' + String((e && e.message) || e))
    }).finally(function () {
      if (alive) setBusy(false)
    })
    return function () { alive = false }
  }, [fieldKey])

  const group = groups.find(function (g) { return g && g.key === activeKey }) || groups[0] || null
  const builtin = group && Array.isArray(group.builtin) ? group.builtin : []
  const custom = group && Array.isArray(group.custom) ? group.custom : []

  function switchGroup(key) {
    setActiveKey(key)
    setQuery('')
    setCustomInput('')
    setError('')
    setNotice('')
  }

  function pickWord(word) {
    const result = insertWord(value, word, maxLen)
    if (result.ok) {
      if (typeof onApply === 'function') onApply(result.value)
      setError('')
      setNotice('已添加到「' + fieldLabel + '」')
      return
    }
    if (result.reason === 'exists') {
      setError('')
      setNotice('已在字段中')
      return
    }
    if (result.reason === 'too_long') {
      setError('字段已达到上限（' + maxLen + ' 字），无法继续写入「' + word + '」')
      setNotice('')
    }
  }

  async function saveCustom(nextList) {
    if (!group || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await apiPut('/role-wordbank', { key: group.key, custom: nextList })
      if (res && Array.isArray(res.groups)) setGroups(res.groups)
      setNotice('已保存自定义词条')
    } catch (e) {
      setError('保存自定义词条失败：' + String((e && e.message) || e))
    } finally {
      setSaving(false)
    }
  }

  function addCustom() {
    if (!group || saving) return
    const word = customInput.trim()
    if (!word) return
    if (word.length > MAX_CUSTOM_WORD_LEN) {
      setError('自定义词条不能超过 ' + MAX_CUSTOM_WORD_LEN + ' 个字符')
      return
    }
    if (custom.indexOf(word) >= 0) {
      setNotice('已在自定义词条中')
      setCustomInput('')
      return
    }
    setCustomInput('')
    saveCustom(custom.concat([word]))
  }

  function removeCustom(word) {
    if (!group || saving) return
    saveCustom(custom.filter(function (item) { return item !== word }))
  }

  const keyword = query.trim().toLowerCase()
  const seen = new Set()
  const chips = []
  for (const word of builtin) {
    if (!word || seen.has(word)) continue
    seen.add(word)
    chips.push({ word: word, custom: false })
  }
  for (const word of custom) {
    if (!word || seen.has(word)) continue
    seen.add(word)
    chips.push({ word: word, custom: true })
  }
  const visibleChips = keyword ? chips.filter(function (item) { return item.word.toLowerCase().indexOf(keyword) >= 0 }) : chips
  const currentLen = value.length
  const remaining = maxLen ? Math.max(0, maxLen - currentLen) : 0

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) {
      if (e.target === e.currentTarget && !saving && typeof onClose === 'function') onClose()
    },
  }, h('div', {
    className: 'iwb-modal iwb-wordcard-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-wordcard-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-wordcard-title', className: 'iwb-modal-title' }, '词卡 · ' + fieldLabel),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '点选词条追加到字段；已包含的不重复追加，自定义词条保存在本机'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭词卡',
        disabled: saving, title: '关闭', onClick: onClose,
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-wordcard-body' }, [
      h('div', { key: 'current', className: 'iwb-wordcard-current' }, [
        h('div', { key: 'label', className: 'iwb-field-label' }, '当前' + fieldLabel + '（' + currentLen + (maxLen ? ' / ' + maxLen : '') + ' 字' + (maxLen ? '，还可输入 ' + remaining + ' 字' : '') + '）'),
        h('div', { key: 'val', className: cx('iwb-wordcard-current-value', !value.trim() && 'empty') }, value.trim() || '（空）'),
      ]),
      h('div', { key: 'tabs', className: 'iwb-wordcard-tabs', role: 'tablist', 'aria-label': '词卡分类' }, groups.map(function (g) {
        const active = g && g.key === (group && group.key)
        return h('button', {
          key: g.key, type: 'button', role: 'tab', 'aria-selected': active,
          className: cx('iwb-wordcard-tab', active && 'active'),
          disabled: saving,
          onClick: function () { switchGroup(g.key) },
        }, g.label || g.key)
      })),
      busy
        ? h('div', { key: 'loading', className: 'iwb-empty' }, '读取词卡中…')
        : error && !group ? h('div', { key: 'err', className: 'iwb-validation', role: 'alert' }, error) : [
          h('div', { key: 'search', className: 'iwb-wordcard-search' }, h(SearchInput, {
            value: query, placeholder: '搜索词条',
            onChange: function (e) { setQuery(e.target.value) },
            onClear: function () { setQuery('') },
          })),
          error ? h('div', { key: 'err', className: 'iwb-validation', role: 'alert' }, error) : null,
          notice ? h('div', { key: 'notice', className: 'iwb-foot-hint', role: 'status' }, notice) : null,
          h('div', { key: 'chips', className: 'iwb-wordcard-chips' }, visibleChips.length ? visibleChips.map(function (item) {
            const has = fieldHasWord(value, item.word)
            return h('span', { key: item.word, className: cx('iwb-wordcard-chip-wrap', item.custom && 'custom') }, [
              h('button', {
                key: 'b', type: 'button',
                className: cx('iwb-wordcard-chip', has && 'active'),
                'aria-pressed': has, disabled: saving,
                title: has ? '已在字段中' : '点击追加到「' + fieldLabel + '」',
                onClick: function () { pickWord(item.word) },
              }, [has ? h(Icon, { key: 'i', name: 'check', size: 11 }) : null, h('span', { key: 't' }, item.word)]),
              item.custom ? h('button', {
                key: 'x', type: 'button', className: 'iwb-wordcard-chip-del',
                disabled: saving, title: '删除自定义词条「' + item.word + '」', 'aria-label': '删除自定义词条 ' + item.word,
                onClick: function () { removeCustom(item.word) },
              }, h(Icon, { name: 'x', size: 10 })) : null,
            ])
          }) : h('div', { key: 'none', className: 'iwb-foot-hint' }, '没有匹配的词条')),
          h('div', { key: 'custom', className: 'iwb-wordcard-custom' }, [
            h('input', {
              key: 'in', type: 'text', className: 'iwb-input small',
              value: customInput, disabled: saving, maxLength: MAX_CUSTOM_WORD_LEN,
              placeholder: '自定义' + (group ? group.label : '') + '词条（≤' + MAX_CUSTOM_WORD_LEN + ' 字）',
              'aria-label': '自定义词条',
              onChange: function (e) { setCustomInput(e.target.value) },
              onKeyDown: function (e) {
                if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addCustom() }
              },
            }),
            h('button', {
              key: 'add', type: 'button', className: 'iwb-btn tiny',
              disabled: saving || !customInput.trim(),
              title: '保存到本机自定义词条',
              onClick: addCustom,
            }, saving ? '保存中…' : '添加自定义'),
          ]),
        ],
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('span', { key: 'hint', className: 'iwb-foot-hint', title: '只写入字段文本；保存角色设定后才会生效' }, '保存角色设定后生效'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn small primary', disabled: saving, onClick: onClose }, '完成'),
    ]),
  ]))
}

export { RoleWordcardModal }
