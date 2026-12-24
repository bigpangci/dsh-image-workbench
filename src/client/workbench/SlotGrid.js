// 参考槽位条：与 Precision Studio v2 预览稿一致的紧凑槽位卡。
import { cx, hasFileDrop } from '../shared/api.js'
import { MAX_REFS, SLOT_DEFS } from '../shared/constants.js'
import { roleRefPath } from '../shared/paths.js'
import { h, useState } from '../shared/react.js'
import { nextTargetSlot, peekRefDragPayload, slotDropIntent } from '../shared/ref-drag.js'
import { Icon, Img } from '../shared/ui.js'

function hasRefDrop(dt) {
  if (!dt) return false
  const types = Array.from(dt.types || [])
  return types.indexOf('application/x-iwb-ref') >= 0
}

function SlotGrid(props) {
  const modeDef = props.modeDef
  const slots = props.slots || {}
  const targetSlot = props.targetSlot
  const setTargetSlot = props.setTargetSlot
  const onRemove = props.onRemove
  const onUploadFiles = props.onUploadFiles
  const [dragInfo, setDragInfo] = useState(null)
  const [refsOpenSlot, setRefsOpenSlot] = useState('')
  const refCount = Number(props.refCount) || 0
  const maxRefs = props.maxRefs || MAX_REFS
  const required = modeDef.required || []
  const requiredAny = modeDef.requiredAny || []
  const allSlots = modeDef.slots || []
  const roleList = props.roles || []
  const simple = !!props.simple
  const primarySlots = simple
    ? (function () {
        const req = allSlots.filter(function (s) { return required.indexOf(s) >= 0 || requiredAny.indexOf(s) >= 0 })
        return req.length ? req : allSlots.slice(0, 1)
      })()
    : allSlots
  const optionalSlots = simple ? allSlots.filter(function (s) { return primarySlots.indexOf(s) < 0 }) : []
  const optionalCount = optionalSlots.reduce(function (n, s) { return n + ((slots[s] && slots[s].length) || 0) }, 0)
  const slotOrder = primarySlots.concat(optionalSlots)
  const remaining = Math.max(0, maxRefs - refCount)
  function intentFor(slot) {
    return slotDropIntent(slots, slot, peekRefDragPayload(), modeDef, maxRefs)
  }
  function moveTargetFrom(slot, step) {
    const next = nextTargetSlot(slotOrder, slot, step)
    if (!next || next === slot) return
    if (typeof setTargetSlot === 'function') setTargetSlot(next)
    if (typeof document !== 'undefined') {
      const el = document.querySelector('[data-slot-pick="' + next + '"]')
      if (el && typeof el.focus === 'function') {
        try { el.focus() } catch (e) { /* ignore */ }
      }
    }
  }
  const roleOverrides = props.roleOverrides || {}
  const roleGroups = []
  const seenRoles = new Map()
  allSlots.forEach(function (slot) {
    ;(slots[slot] || []).forEach(function (ref) {
      if (!ref || ref.type !== 'role' || !ref.roleId) return
      let entry = seenRoles.get(ref.roleId)
      if (!entry) {
        entry = { roleId: ref.roleId, roleName: ref.roleName || ref.name || ref.roleId, refIds: [] }
        seenRoles.set(ref.roleId, entry)
        roleGroups.push(entry)
      }
      if (ref.refId && entry.refIds.indexOf(ref.refId) < 0) entry.refIds.push(ref.refId)
    })
  })
  function updateRoleOverride(roleId, patch) {
    if (typeof props.onRoleOverridesChange !== 'function') return
    const current = roleOverrides[roleId] && typeof roleOverrides[roleId] === 'object' ? roleOverrides[roleId] : {}
    const next = Object.assign({}, roleOverrides, { [roleId]: Object.assign({}, current, patch) })
    props.onRoleOverridesChange(next)
  }

  function previewOf(ref) {
    if (!ref) return null
    if (ref.type === 'role') {
      const role = roleList.find(function (r) { return r && r.id === ref.roleId })
      if (role) {
        const refs = Array.isArray(role.refs) ? role.refs : []
        const rr = refs.find(function (x) { return x.id === ref.refId }) || refs.find(function (x) { return x.primary }) || refs[0] || null
        const path = rr ? roleRefPath(role.id, rr.id) : ''
        const sub = rr ? (rr.label || rr.refRole || (rr.primary ? '主参考' : '参考')) : ''
        return { path: path, name: role.name + (sub ? ' · ' + sub : '') }
      }
    }
    return { path: ref.path || '', name: ref.name || ref.label || (ref.type === 'history' ? '生成结果' : ref.online ? '在线参考' : '参考图') }
  }

  function renderSlot(slot) {
    const list = slots[slot] || []
    const def = SLOT_DEFS[slot] || { label: slot, hint: '' }
    const isRequired = required.indexOf(slot) >= 0 || requiredAny.indexOf(slot) >= 0
    const requiredAnySlot = requiredAny.indexOf(slot) >= 0 && requiredAny.length > 1
    const first = list[0] || null
    const visual = previewOf(first)
    const isTarget = targetSlot === slot
    const requiredUnmet = isRequired && !list.length
    const refsOpen = refsOpenSlot === slot && list.length > 1
    const slotLimit = Math.max(1, Number(props.slotLimit) || maxRefs)
    const strip = list.length > 1 ? h('div', { key: 'strip', className: 'iwb-slot-strip', role: 'list', 'aria-label': def.label + '槽位参考顺序' }, list.map(function (item, idx) {
      const pv = previewOf(item)
      return h('div', { key: (item && item.uid) || idx, className: 'iwb-slot-strip-item', role: 'listitem' }, [
        pv && pv.path ? h(Img, { key: 'im', path: pv.path, alt: pv.name || def.label }) : h('span', { key: 'ph', className: 'iwb-slot-strip-ph' }, String(idx + 1)),
        h('span', { key: 'n', className: 'iwb-slot-strip-index' }, String(idx + 1)),
        h('button', {
          key: 'prev', type: 'button', className: 'iwb-slot-strip-move', disabled: idx <= 0,
          title: '上移', 'aria-label': '上移第 ' + (idx + 1) + ' 张',
          onClick: function (ev) {
            ev.stopPropagation()
            if (typeof props.onReorderSlot === 'function' && item && item.uid) props.onReorderSlot(slot, item.uid, -1)
          },
        }, '‹'),
        h('button', {
          key: 'next', type: 'button', className: 'iwb-slot-strip-move', disabled: idx >= list.length - 1,
          title: '下移', 'aria-label': '下移第 ' + (idx + 1) + ' 张',
          onClick: function (ev) {
            ev.stopPropagation()
            if (typeof props.onReorderSlot === 'function' && item && item.uid) props.onReorderSlot(slot, item.uid, 1)
          },
        }, '›'),
      ])
    })) : null
    const uploadInput = h('input', {
      key: 'file', type: 'file', accept: 'image/*', multiple: false, style: { display: 'none' },
      onChange: function (ev) {
        const files = ev.target.files ? Array.from(ev.target.files) : []
        ev.target.value = ''
        if (files.length && typeof onUploadFiles === 'function') onUploadFiles(files, slot)
      },
    })
    return h('div', {
      key: slot,
      role: 'group',
      'aria-label': def.label + '参考槽位' + (isRequired ? '（必填）' : '') + (list.length ? '，已放 ' + list.length + ' 张' : ''),
      'aria-current': isTarget ? 'true' : undefined,
      className: cx('iwb-slot', isTarget && 'active', isRequired && 'required', requiredUnmet && 'required-unmet', dragInfo && dragInfo.slot === slot && (dragInfo.action === 'reject' ? 'drop-reject' : 'drop-target'), list.length > 0 && 'is-filled', refsOpen && 'refs-open'),
      title: '装填到「' + def.label + '」槽位',
      onClick: function () { if (setTargetSlot) setTargetSlot(slot) },
      onDragEnter: function (ev) {
        if (!hasFileDrop(ev.dataTransfer) && !hasRefDrop(ev.dataTransfer)) return
        ev.preventDefault()
        const intent = intentFor(slot)
        setDragInfo({ slot: slot, action: intent.action, label: intent.label, reason: intent.reason })
      },
      onDragOver: function (ev) {
        if (!hasFileDrop(ev.dataTransfer) && !hasRefDrop(ev.dataTransfer)) return
        ev.preventDefault()
        const intent = intentFor(slot)
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = intent.action === 'reject' ? 'none' : 'copy'
        if (!dragInfo || dragInfo.slot !== slot || dragInfo.action !== intent.action) {
          setDragInfo({ slot: slot, action: intent.action, label: intent.label, reason: intent.reason })
        }
      },
      onDragLeave: function (ev) {
        if (ev.currentTarget && ev.currentTarget.contains(ev.relatedTarget)) return
        setDragInfo(function (cur) { return cur && cur.slot === slot ? null : cur })
      },
      onDrop: function (ev) {
        if (hasRefDrop(ev.dataTransfer)) {
          ev.preventDefault()
          ev.stopPropagation()
          const intent = intentFor(slot)
          setDragInfo(null)
          if (intent.action === 'reject') {
            if (typeof props.onDropRejected === 'function') props.onDropRejected(slot, intent.reason)
            return
          }
          const raw = ev.dataTransfer ? ev.dataTransfer.getData('application/x-iwb-ref') : ''
          let payload = null
          try { payload = raw ? JSON.parse(raw) : null } catch (e) { payload = null }
          if (payload && typeof props.onDropRef === 'function') {
            if (setTargetSlot) setTargetSlot(slot)
            props.onDropRef(slot, payload)
          }
          return
        }
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        ev.stopPropagation()
        const intent = intentFor(slot)
        setDragInfo(null)
        if (intent.action === 'reject') {
          if (typeof props.onDropRejected === 'function') props.onDropRejected(slot, intent.reason)
          return
        }
        const files = Array.from((ev.dataTransfer && ev.dataTransfer.files) || [])
        if (!files.length || typeof onUploadFiles !== 'function') return
        if (setTargetSlot) setTargetSlot(slot)
        onUploadFiles(files, slot)
      },
    }, [
      dragInfo && dragInfo.slot === slot ? h('div', { key: 'drop-overlay', className: cx('iwb-slot-drop-overlay', dragInfo.action === 'reject' && 'is-reject'), 'aria-hidden': true }, [
        h(Icon, { key: 'i', name: dragInfo.action === 'reject' ? 'x' : 'upload', size: 18 }),
        h('span', { key: 't' }, dragInfo.label || (dragInfo.action === 'reject' ? '无法放入' : '松开导入到此槽位')),
        dragInfo.reason ? h('small', { key: 'r' }, dragInfo.reason) : null,
      ]) : null,
      h('div', { key: 'hd', className: 'iwb-slot-top' }, [
        h('span', { key: 'l', className: 'iwb-slot-name' }, def.label),
        list.length
          ? h('button', {
            key: 'x', type: 'button', className: 'iwb-slot-x', title: '移除',
            'aria-label': '移除' + def.label,
            onClick: function (ev) {
              ev.stopPropagation()
              setRefsOpenSlot(function (cur) { return cur === slot ? '' : cur })
              list.slice().forEach(function (r) { if (r && r.uid && onRemove) onRemove(slot, r.uid) })
            },
          }, h(Icon, { key: 'i', name: 'x', size: 12 }))
          : (isRequired ? h('span', { key: 'flag', className: 'iwb-slot-flag' }, requiredAnySlot ? '任选' : '必填') : null),
      ]),
      h('button', {
        key: 'pick', type: 'button',
        'data-slot-pick': slot,
        className: 'iwb-slot-pick',
        title: visual ? visual.name : '选择' + def.label + '槽位',
        'aria-label': '选择' + def.label + '槽位' + (visual ? '，' + visual.name : ''),
        onClick: function (ev) { ev.stopPropagation(); if (setTargetSlot) setTargetSlot(slot) },
        onKeyDown: function (ev) {
          if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
            ev.preventDefault()
            moveTargetFrom(slot, 1)
          } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
            ev.preventDefault()
            moveTargetFrom(slot, -1)
          } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && list.length) {
            ev.preventDefault()
            const last = list[list.length - 1]
            if (last && last.uid && onRemove) onRemove(slot, last.uid)
          }
        },
      }, [
        h('span', { key: 'th', className: cx('iwb-slot-thumb', list.length && 'is-filled') }, [
          visual && visual.path
            ? h(Img, { key: 'im', path: visual.path, alt: visual.name })
            : h(Icon, { key: 'i', name: 'plus', size: 17 }),
        ]),
        h('span', { key: 'name', className: cx('iwb-slot-asset', list.length && 'is-filled'), title: visual ? (visual.name + (list.length > 1 ? '（共 ' + list.length + ' 张）' : '')) : '' },
          list.length ? visual.name : (isTarget ? '当前目标' : '点击选择')),
      ]),
      list.length > 1 ? h('button', {
        key: 'multi', type: 'button', className: 'iwb-slot-multi',
        title: (refsOpen ? '收起参考顺序' : '查看 / 调整参考顺序') + '（共 ' + list.length + ' 张，上限 ' + slotLimit + ' 张）',
        'aria-label': '管理' + def.label + '槽位参考顺序，共 ' + list.length + ' 张',
        'aria-expanded': refsOpen ? 'true' : 'false',
        onClick: function (ev) {
          ev.stopPropagation()
          if (setTargetSlot) setTargetSlot(slot)
          setRefsOpenSlot(function (cur) { return cur === slot ? '' : slot })
        },
      }, String(list.length)) : null,
      list.length > 1 ? h('div', { key: 'refs', className: 'iwb-slot-refs' }, [
        strip,
        h('span', { key: 'limit', className: 'iwb-slot-limit' }, '共 ' + list.length + ' 张 · 上限 ' + slotLimit + ' 张'),
      ]) : null,
      uploadInput,
    ])
  }

  return h('div', { className: 'iwb-slots-wrap' }, [
    h('div', { key: 'head', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-heading' }, [
        h('span', { key: 'a', className: 'iwb-section-title' }, simple ? (requiredAny.length ? '主体参考' : '上传参考图') : '参考槽位'),
        h('span', { key: 'b', className: 'iwb-section-sub' }, refCount + ' / ' + maxRefs + ' 张' + (refCount >= maxRefs ? ' · 已满，需先移除一张' : (remaining <= 2 ? ' · 还可添加 ' + remaining + ' 张' : ''))),
      ]),
      h('span', { key: 'hint', className: 'iwb-slot-head-hint' }, '点击槽位设为当前目标，也可把素材拖到槽位上'),
    ]),
    props.undo && props.undo.label ? h('div', { key: 'slot-undo', className: 'iwb-slot-undo', role: 'status' }, [
      h('span', { key: 't' }, props.undo.label),
      h('button', { key: 'u', type: 'button', className: 'iwb-btn tiny', onClick: function () { if (typeof props.onUndoSlot === 'function') props.onUndoSlot() } }, '撤销'),
    ]) : null,
    h('div', { key: 'grid', className: cx('iwb-slot-grid', simple && primarySlots.length === 1 && 'single') }, primarySlots.map(renderSlot)),
    optionalSlots.length ? h('details', { key: 'more', className: 'iwb-slot-more' }, [
      h('summary', { key: 's' }, '更多参考素材（可选）' + (optionalCount ? ' · 已选 ' + optionalCount + ' 张' : '')),
      h('div', { key: 'g', className: 'iwb-slot-grid' }, optionalSlots.map(renderSlot)),
    ]) : null,
    roleGroups.length ? h('section', { key: 'role-overrides', className: 'iwb-role-overrides', 'aria-label': '角色本次设置' }, [
      h('div', { key: 'hd', className: 'iwb-role-overrides-head' }, [
        h('span', { key: 't', className: 'iwb-field-label' }, '角色本次设置'),
        h('span', { key: 'h', className: 'iwb-foot-hint' }, '仅影响本次生成，不写入角色档案'),
      ]),
      ...roleGroups.map(function (group) {
        const role = roleList.find(function (r) { return r && r.id === group.roleId })
        const refs = role && Array.isArray(role.refs) ? role.refs : []
        const labelOf = function (id) {
          const hit = refs.find(function (r) { return r && r.id === id })
          return hit ? (hit.label || hit.refRole || id) : id
        }
        const ov = roleOverrides[group.roleId] && typeof roleOverrides[group.roleId] === 'object' ? roleOverrides[group.roleId] : {}
        const mode = ov.mode === 'replace' ? 'replace' : 'inherit'
        const chosen = Array.isArray(ov.refIds) && ov.refIds.length
          ? ov.refIds.filter((id) => group.refIds.includes(id))
          : group.refIds
        const replaced = mode === 'replace'
        const textFields = [
          ['hair', '发型 / 发色', '例如：黑色短直发，齐刘海'],
          ['outfit', '服装', '例如：白色衬衫 + 深蓝百褶裙'],
          ['accessory', '配饰', '例如：银色细框眼镜，不带耳饰'],
        ]
        const hasOutfitRef = !!(slots.outfit && slots.outfit.length)
        return h('div', { key: group.roleId, className: 'iwb-role-override-card' }, [
          h('div', { key: 'top', className: 'iwb-role-override-top' }, [
            h('strong', { key: 'n', className: 'iwb-role-override-name' }, group.roleName),
            h('select', {
              key: 'mode', className: 'iwb-input small', value: mode, 'aria-label': group.roleName + '本次设置',
              onChange: function (e) {
                const nextMode = e.target.value === 'replace' ? 'replace' : 'inherit'
                updateRoleOverride(group.roleId, nextMode === 'replace'
                  ? { mode: nextMode, refIds: Array.isArray(ov.refIds) ? ov.refIds.slice() : group.refIds.slice() }
                  : { mode: nextMode })
              },
            }, [
              h('option', { key: 'inherit', value: 'inherit' }, '沿用角色'),
              h('option', { key: 'replace', value: 'replace' }, '本次替换'),
            ]),
          ]),
          replaced ? h('div', { key: 'fields', className: 'iwb-role-override-fields' }, textFields.map(function (field) {
            return h('label', { key: field[0], className: 'iwb-role-override-field' }, [
              h('span', { key: 'l', className: 'iwb-foot-hint' }, field[1]),
              h('input', {
                key: 'i', type: 'text', className: 'iwb-input', value: ov[field[0]] || '', placeholder: field[2],
                'aria-label': group.roleName + field[1],
                onChange: function (e) {
                  const patch = { mode: 'replace' }
                  patch[field[0]] = e.target.value
                  updateRoleOverride(group.roleId, patch)
                },
              }),
            ])
          })) : null,
          replaced ? h('div', { key: 'refs', className: 'iwb-role-override-refs' }, [
            h('span', { key: 'l', className: 'iwb-foot-hint' }, '本次发送的参考图（超出模型上限时手动取舍）'),
            ...group.refIds.map(function (id) {
              const checked = chosen.indexOf(id) >= 0
              return h('label', { key: id, className: 'iwb-role-override-ref' }, [
                h('input', {
                  key: 'c', type: 'checkbox', checked: checked,
                  disabled: checked && chosen.length <= 1,
                  onChange: function () {
                    const set = new Set(chosen)
                    if (set.has(id)) { if (set.size <= 1) return; set.delete(id) }
                    else set.add(id)
                    updateRoleOverride(group.roleId, { mode: 'replace', refIds: Array.from(set) })
                  },
                }),
                h('span', { key: 't' }, labelOf(id)),
              ])
            }),
          ]) : null,
          replaced && ov.outfit && hasOutfitRef ? h('div', { key: 'conflict', className: 'iwb-validation iwb-role-override-conflict' }, '已放入服饰参考图，同时填写了服装替换文字，两者可能冲突：请清空服装文字以参考图为准，或移除服饰参考图以文字为准。') : null,
          replaced && !chosen.length ? h('div', { key: 'missing', className: 'iwb-validation', role: 'alert' },
            '之前勾选的参考图已移除，请重新勾选至少一张。') : null,
          replaced && chosen.length > 0 ? h('div', { key: 'reason', className: 'iwb-foot-hint iwb-role-override-reason' }, [
            '实际发送 ' + chosen.length + ' 张：' + chosen.map(labelOf).join('、') + '。',
            (ov.outfit || ov.accessory) ? '已替换服装/配饰：仅保留角色脸型/五官/体型与未替换特征，不发送旧服装配饰设定。' : '仅替换所选特征，其余角色特征保持参考图与档案一致。',
          ]) : null,
        ])
      }),
    ]) : null,
  ])
}

export { SlotGrid }
