// 参考槽位网格面板。
import { rolePrimaryRefOf, roleRefIsSheetClient, roleRefKindLabelClient, roleRefUseHintClient, smartRoleRefsClient, sortedRoleRefsClient } from '../roles/role-model.js'
import { cx, hasFileDrop } from '../shared/api.js'
import { CAT_LABELS, MAX_REFS, SLOT_DEFS } from '../shared/constants.js'
import { slotLabel } from '../shared/format.js'
import { roleRefPath } from '../shared/paths.js'
import { h, useState } from '../shared/react.js'
import { Icon, Img } from '../shared/ui.js'

function SlotGrid(props) {
  const modeDef = props.modeDef
  const slots = props.slots
  const targetSlot = props.targetSlot
  const setTargetSlot = props.setTargetSlot
  const onRemove = props.onRemove
  const onUploadFiles = props.onUploadFiles
  const [dragSlot, setDragSlot] = useState('')
  const refCount = props.refCount
  const maxRefs = props.maxRefs || MAX_REFS
  const simple = !!props.simple
  const hasShelf = !!props.hasShelf
  const onAnalyzeRefs = props.onAnalyzeRefs
  const required = modeDef.required || []
  const requiredAny = modeDef.requiredAny || []
  const allSlots = modeDef.slots || []
  const primarySlots = simple
    ? (function () {
        const req = allSlots.filter(function (s) { return required.indexOf(s) >= 0 || requiredAny.indexOf(s) >= 0 })
        return req.length ? req : allSlots.slice(0, 1)
      })()
    : allSlots
  const optionalSlots = simple ? allSlots.filter(function (s) { return primarySlots.indexOf(s) < 0 }) : []
  const optionalCount = optionalSlots.reduce(function (n, s) { return n + ((slots[s] && slots[s].length) || 0) }, 0)
  const roleList = props.roles || []
  const roleBindings = []
  const associatedRoleIds = {}
  allSlots.forEach(function (s) {
    (slots[s] || []).forEach(function (r) {
      if (r && r.type === 'role' && r.roleId && !associatedRoleIds[r.roleId]) {
        associatedRoleIds[r.roleId] = true
        roleBindings.push(r.roleId)
      }
    })
  })
  const roleSelectedTotal = allSlots.reduce(function (n, s) {
    return n + (slots[s] || []).filter(function (r) { return r && r.type === 'role' }).length
  }, 0)
  const allRolesAssociated = roleList.length > 0 && roleList.every(function (r) { return associatedRoleIds[r.id] })
  const rolePicker = allSlots.indexOf('character') >= 0 ? h('div', { key: 'role-picker', className: 'iwb-role-assoc' }, [
    h('span', { key: 'l', className: 'iwb-role-assoc-label' }, '关联角色'),
    h('select', {
      key: 's', className: 'iwb-input iwb-role-assoc-select',
      value: '',
      disabled: roleList.length === 0 || allRolesAssociated,
      title: allRolesAssociated ? '角色库中的角色都已关联' : '添加角色库中的角色，支持多角色同框',
      onChange: function (ev) {
        const next = ev.target.value
        if (!next) return
        props.onSelectRole && props.onSelectRole(next)
      },
    }, [
      h('option', { key: 'none', value: '' }, roleList.length ? (allRolesAssociated ? '已关联全部角色' : (roleBindings.length ? '＋ 添加角色' : '选择角色')) : '角色库暂无角色'),
    ].concat(roleList.map(function (r) {
      const hasRef = rolePrimaryRefOf(r)
      const count = Number(r.refsCount) || (Array.isArray(r.refs) ? r.refs.length : 0) || (hasRef ? 1 : 0)
      const linked = !!associatedRoleIds[r.id]
      return h('option', { key: r.id, value: r.id, disabled: linked }, r.name + (count ? '（' + count + ' 张参考图）' : '（无参考图）') + (linked ? ' · 已关联' : ''))
    }))),
    roleBindings.length
      ? h('span', { key: 'h', className: 'iwb-role-assoc-hint' }, '已关联 ' + roleBindings.length + ' 个角色 · 共启用 ' + roleSelectedTotal + ' 张参考')
      : h('span', { key: 'h', className: 'iwb-role-assoc-hint' }, '可选：添加角色后保持人物长相一致，支持多角色同框'),
    props.hasSavedRolePlan ? h('button', {
      key: 'restore', type: 'button', className: 'iwb-btn tiny iwb-role-restore-btn',
      title: '恢复当前模式上次保存的角色参考方案',
      onClick: function (ev) { ev.stopPropagation(); props.onRestoreRolePlan && props.onRestoreRolePlan() },
    }, '恢复上次方案') : null,
  ]) : null
  let headerSub = '共 ' + refCount + ' / ' + maxRefs + ' 张'
  if (simple) {
    const requiredDone = required.filter(function (s) { return (slots[s] || []).length > 0 })
    const requiredMissing = required.filter(function (s) { return !(slots[s] || []).length })
    const anyDone = requiredAny.filter(function (s) { return (slots[s] || []).length > 0 })
    const parts = []
    if (required.length) {
      parts.push(requiredMissing.length
        ? '必填 ' + requiredDone.length + '/' + required.length + ' · 缺少：' + requiredMissing.map(slotLabel).join('、')
        : '必填已完成 ' + requiredDone.length + '/' + required.length)
    }
    if (requiredAny.length) {
      parts.push(anyDone.length
        ? '已选：' + anyDone.map(slotLabel).join('、')
        : '还需选择：' + requiredAny.map(slotLabel).join(' / '))
    }
    headerSub = parts.length ? parts.join(' · ') : '可选参考'
    if (optionalCount) headerSub += ' · 可选已选 ' + optionalCount + ' 张'
  }

  function renderRoleBinding(roleId, selectedItems) {
    const role = roleList.find(function (r) { return r.id === roleId })
    if (!role) return null
    const allRefs = sortedRoleRefsClient(role)
    if (!allRefs.length) return null
    const selectedIds = {}
    selectedItems.forEach(function (r) { if (r && r.refId) selectedIds[r.refId] = true })
    const activeCount = allRefs.filter(function (ref) { return selectedIds[ref.id] }).length
    const smartIds = smartRoleRefsClient(role, modeDef.id || '').map(function (ref) { return ref.id })
    const smartSame = activeCount === smartIds.length && smartIds.every(function (id) { return selectedIds[id] })
    const conventionalRefs = allRefs.filter(function (ref) { return !roleRefIsSheetClient(ref) })
    const allSame = conventionalRefs.length > 0 && conventionalRefs.every(function (ref) { return selectedIds[ref.id] })
    const isMainRole = roleBindings[0] === roleId
    return h('div', { key: 'role-binding:' + roleId, className: 'iwb-role-binding' }, [
      h('div', { key: 'hd', className: 'iwb-role-binding-head' }, [
        h('div', { key: 't', className: 'iwb-role-binding-title' }, [
          h('span', { key: 'n', className: 'iwb-role-binding-name' }, role.name || '未命名角色'),
          h('span', { key: 'tag', className: cx('iwb-role-binding-role-tag', isMainRole && 'main') }, isMainRole ? '主角' : '配角'),
          h('span', { key: 'c', className: 'iwb-role-binding-count' }, '启用 ' + activeCount + ' / ' + allRefs.length + ' 张'),
        ]),
        h('div', { key: 'a', className: 'iwb-role-binding-actions' }, [
          !isMainRole ? h('button', {
            key: 'main', type: 'button', className: 'iwb-role-bind-action',
            title: '设为主角：多角色同框时优先作为画面主体',
            onClick: function (ev) { ev.stopPropagation(); props.onSetPrimaryRole && props.onSetPrimaryRole(roleId) },
          }, '设为主角') : null,
          h('button', {
            key: 'smart', type: 'button', className: cx('iwb-role-bind-action', smartSame && 'active'),
            title: '按当前模式选择主参考 + 互补参考，默认不含表情 / 转面板设定图',
            onClick: function (ev) { ev.stopPropagation(); props.onApplyRoleSelection && props.onApplyRoleSelection(roleId, 'smart') },
          }, '智能推荐'),
          h('button', {
            key: 'all', type: 'button', className: cx('iwb-role-bind-action', allSame && 'active'),
            title: '启用该角色全部常规参考图（不含转面板 / 表情等特殊用途设定图，受单次参考图上限约束）',
            onClick: function (ev) { ev.stopPropagation(); props.onApplyRoleSelection && props.onApplyRoleSelection(roleId, 'all') },
          }, '全部'),
          h('button', {
            key: 'x', type: 'button', className: 'iwb-icon-btn tiny', title: '取消关联角色', 'aria-label': '取消关联角色',
            onClick: function (ev) { ev.stopPropagation(); props.onRemoveRole && props.onRemoveRole(roleId) },
          }, h(Icon, { name: 'x', size: 12 })),
        ]),
      ]),
      h('div', { key: 'note', className: 'iwb-role-binding-note' }, (isMainRole ? '主角优先作为画面主体；' : '') + '点击缩略图切换本次是否使用；转面板 / 表情设定图属于特殊用途，启用前会二次确认'),
      h('div', { key: 'grid', className: 'iwb-role-binding-grid' }, allRefs.map(function (ref) {
        const on = !!selectedIds[ref.id]
        const sheet = roleRefIsSheetClient(ref)
        const hint = roleRefUseHintClient(ref)
        return h('button', {
          key: ref.id, type: 'button',
          className: cx('iwb-role-binding-tile', on && 'active', ref.primary && 'primary', sheet && 'sheet'),
          'aria-pressed': on,
          'aria-label': (ref.label || ref.refRole || '参考图') + (on ? '，已启用' : '，未启用'),
          title: hint.label + ' · ' + hint.description,
          onClick: function (ev) {
            ev.stopPropagation()
            props.onToggleRoleRef && props.onToggleRoleRef(roleId, ref)
          },
        }, [
          h('div', { key: 'im', className: 'iwb-role-binding-thumb' }, [
            h(Img, { key: 'i', path: roleRefPath(roleId, ref.id), alt: ref.label || ref.refRole || role.name || '' }),
            h('span', { key: 'chk', className: 'iwb-role-binding-check' }, on ? h(Icon, { name: 'check', size: 10 }) : null),
            ref.primary ? h('span', { key: 'p', className: 'iwb-role-binding-primary' }, '主') : null,
            sheet ? h('span', { key: 's', className: 'iwb-role-binding-sheet' }, '特殊参考') : null,
          ]),
          h('div', { key: 'meta', className: 'iwb-role-binding-meta' }, [
            h('span', { key: 'l', className: 'iwb-role-binding-label' }, ref.label || ref.refRole || '参考图'),
            h('span', { key: 'k', className: 'iwb-role-binding-kind' }, roleRefKindLabelClient(ref)),
          ]),
        ])
      })),
    ])
  }

  function renderSlot(slot) {
    const list = slots[slot] || []
    const isReq = required.indexOf(slot) >= 0 || requiredAny.indexOf(slot) >= 0
    const def = SLOT_DEFS[slot] || { label: slot, hint: '' }
    const compactEmpty = !simple && list.length === 0
    const roleGroups = {}
    const roleOrder = []
    const otherRefs = []
    list.forEach(function (r) {
      if (r && r.type === 'role' && r.roleId && roleList.some(function (role) { return role.id === r.roleId })) {
        if (!roleGroups[r.roleId]) {
          roleGroups[r.roleId] = []
          roleOrder.push(r.roleId)
        }
        roleGroups[r.roleId].push(r)
      } else {
        otherRefs.push(r)
      }
    })
    const refNodes = roleOrder.map(function (roleId) { return renderRoleBinding(roleId, roleGroups[roleId]) }).filter(Boolean).concat(otherRefs.map(function (r) {
      return h('div', { key: r.uid, className: 'iwb-ref-card' }, [
        h('div', { key: 'im', className: 'iwb-ref-thumb' }, h(Img, { path: r.path, alt: r.name || r.label || '' })),
        h('div', { key: 'tx', className: 'iwb-ref-text' }, [
          h('div', { key: 'n', className: 'iwb-ref-name' }, r.type === 'role' ? (r.label || r.refRole || r.name || '角色参考') : (r.name || r.label || '参考图')),
          h('div', { key: 's', className: 'iwb-ref-sub' }, r.online ? '在线参考 · 临时' : r.type === 'role' ? ('角色库' + (r.name ? ' · ' + r.name : '') + (r.primary ? ' · 主参考' : '')) : r.type === 'library' ? (CAT_LABELS[r.category] || '本地素材') : r.type === 'history' ? '生成结果' : '上传图片'),
          r.type !== 'role' && props.onAnalyzeRef ? h('button', {
            key: 'ai', type: 'button', className: 'iwb-ref-ai',
            title: '让 DSH 视觉模型分析这张参考图：拆解画面、生成提示词、建议模式与画风',
            onClick: function (ev) { ev.stopPropagation(); props.onAnalyzeRef(slot, r) },
          }, [h(Icon, { key: 'i', name: 'sparkles', size: 10 }), 'AI 理解']) : null,
        ]),
        h('button', {
          key: 'x', type: 'button', className: 'iwb-ref-remove', title: '移除',
          onClick: function (ev) { ev.stopPropagation(); onRemove(slot, r.uid) },
        }, h(Icon, { name: 'x', size: 12 })),
      ])
    }))
    const uploadInput = h('input', {
      key: 'i', type: 'file', accept: 'image/*', multiple: false, style: { display: 'none' },
      onChange: function (ev) {
        const files = ev.target.files ? Array.from(ev.target.files) : []
        ev.target.value = ''
        if (files.length) onUploadFiles(files, slot)
      },
    })
    return h('div', {
      key: slot,
      role: 'group',
      'aria-label': def.label + '参考槽位' + (required.indexOf(slot) >= 0 ? '（必填）' : (requiredAny.indexOf(slot) >= 0 ? '（任选）' : '')) + (list.length ? '，已放 ' + list.length + ' 张' : ''),
      className: cx('iwb-slot', targetSlot === slot && 'active', simple && isReq && 'required', compactEmpty && 'compact', dragSlot === slot && 'drop-target'),
      title: compactEmpty ? '点击选中槽位，再从左侧添加素材，或直接拖入图片' : '可点击选中，也可直接拖入图片',
      onClick: function () { setTargetSlot(slot) },
      onDragEnter: function (ev) {
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        setDragSlot(slot)
      },
      onDragOver: function (ev) {
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        ev.dataTransfer.dropEffect = 'copy'
        if (dragSlot !== slot) setDragSlot(slot)
      },
      onDragLeave: function (ev) {
        if (ev.currentTarget && ev.currentTarget.contains(ev.relatedTarget)) return
        setDragSlot(function (cur) { return cur === slot ? '' : cur })
      },
      onDrop: function (ev) {
        if (!hasFileDrop(ev.dataTransfer)) return
        ev.preventDefault()
        ev.stopPropagation()
        setDragSlot('')
        const files = Array.from((ev.dataTransfer && ev.dataTransfer.files) || [])
        if (!files.length || typeof onUploadFiles !== 'function') return
        setTargetSlot(slot)
        onUploadFiles(files, slot)
      },
    }, [
      dragSlot === slot ? h('div', { key: 'drop-overlay', className: 'iwb-slot-drop-overlay', 'aria-hidden': true }, [
        h(Icon, { key: 'i', name: 'upload', size: 18 }),
        h('span', { key: 't' }, '松开导入到此槽位'),
      ]) : null,
      h('div', { key: 'hd', className: 'iwb-slot-head' }, [
        h('button', {
          key: 'select', type: 'button', className: 'iwb-slot-select',
          'aria-pressed': targetSlot === slot,
          'aria-label': '选中「' + def.label + '」参考槽位' + (list.length ? '，已放 ' + list.length + ' 张' : ''),
          title: '选中这个槽位，再从左侧素材添加或直接拖入图片',
          onClick: function (ev) { ev.stopPropagation(); setTargetSlot(slot) },
        }, h('span', { key: 'l', className: 'iwb-slot-label' }, def.label)),
        h('span', { key: 'r', className: cx('iwb-slot-badge', isReq ? 'req' : '') }, isReq ? (requiredAny.indexOf(slot) >= 0 && requiredAny.length > 1 ? '任选' : '必填') : '可选'),
        h('span', { key: 'c', className: 'iwb-slot-count' }, String(list.length)),
      ]),
      simple || compactEmpty ? null : h('div', { key: 'hint', className: 'iwb-slot-hint' }, def.hint),
      list.length > 0
        ? h('div', { key: 'refs', className: 'iwb-ref-list' }, refNodes)
        : (simple && isReq
          ? h('label', { key: 'upload', className: 'iwb-slot-upload', onClick: function (ev) { ev.stopPropagation() } }, [
            h(Icon, { key: 'i', name: 'upload', size: 18 }),
            h('span', { key: 't' }, slot === 'base' ? '上传原图' : '上传' + def.label),
            hasShelf ? h('span', { key: 's', className: 'iwb-slot-upload-sub' }, '或从左侧素材选择') : null,
            uploadInput,
          ])
          : compactEmpty
            ? h('label', { key: 'empty', className: 'iwb-slot-empty compact-add', onClick: function (ev) { ev.stopPropagation() } }, [
              h(Icon, { key: 'i', name: 'upload', size: 12 }),
              h('span', { key: 't' }, '添加图片'),
              uploadInput,
            ])
            : h('div', { key: 'empty', className: 'iwb-slot-empty' }, [
              h('span', { key: 't' }, slot === 'base' ? '尚未放入原图' : '点击左侧素材添加，或'),
              h('label', { key: 'u', className: 'iwb-link', onClick: function (ev) { ev.stopPropagation() } }, ['上传图片', uploadInput]),
            ])),
    ])
  }

  const analyzableRefs = []
  allSlots.forEach(function (s) {
    (slots[s] || []).forEach(function (r) {
      if (r && r.type !== 'role') analyzableRefs.push(r)
    })
  })
  return h('div', { className: 'iwb-slots-wrap' }, [
    h('div', { key: 'head', className: 'iwb-section-head' }, [
      h('div', { key: 'l' }, [
        h('span', { key: 'a', className: 'iwb-section-title' }, simple ? (requiredAny.length ? '主体参考' : '上传参考图') : '参考槽位'),
        h('span', { key: 'b', className: 'iwb-section-sub' }, headerSub),
      ]),
      h('div', { key: 'r', className: 'iwb-target-hint' }, [
        analyzableRefs.length >= 2 && onAnalyzeRefs ? h('button', {
          key: 'batch-ai', type: 'button', className: 'iwb-btn tiny', title: '一次理解当前所有非角色参考图并汇总（最多 8 张）',
          onClick: function (ev) { ev.stopPropagation(); onAnalyzeRefs(analyzableRefs) },
        }, [h(Icon, { key: 'i', name: 'sparkles', size: 11 }), '批量理解']) : null,
        ' 当前添加：',
        h('b', { key: 'b' }, slotLabel(targetSlot)),
      ]),
    ]),
    rolePicker,
    h('div', { key: 'grid', className: cx('iwb-slot-grid', simple && primarySlots.length === 1 && 'single') }, primarySlots.map(renderSlot)),
    optionalSlots.length ? h('details', { key: 'more', className: 'iwb-slot-more' }, [
      h('summary', { key: 's' }, '更多参考素材（可选）' + (optionalCount ? ' · 已选 ' + optionalCount + ' 张' : '')),
      h('div', { key: 'g', className: 'iwb-slot-grid' }, optionalSlots.map(renderSlot)),
    ]) : null,
  ])
}

export { SlotGrid }
