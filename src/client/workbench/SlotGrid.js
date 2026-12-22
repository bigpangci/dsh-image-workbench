// 参考槽位条：与 Precision Studio v2 预览稿一致的紧凑槽位卡。
import { cx, hasFileDrop } from '../shared/api.js'
import { MAX_REFS, SLOT_DEFS } from '../shared/constants.js'
import { roleRefPath } from '../shared/paths.js'
import { h, useState } from '../shared/react.js'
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
  const [dragSlot, setDragSlot] = useState('')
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
      className: cx('iwb-slot', isTarget && 'active', isRequired && 'required', dragSlot === slot && 'drop-target', list.length > 0 && 'is-filled'),
      title: '装填到「' + def.label + '」槽位',
      onClick: function () { if (setTargetSlot) setTargetSlot(slot) },
      onDragEnter: function (ev) {
        if (!hasFileDrop(ev.dataTransfer) && !hasRefDrop(ev.dataTransfer)) return
        ev.preventDefault()
        setDragSlot(slot)
      },
      onDragOver: function (ev) {
        if (!hasFileDrop(ev.dataTransfer) && !hasRefDrop(ev.dataTransfer)) return
        ev.preventDefault()
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy'
        if (dragSlot !== slot) setDragSlot(slot)
      },
      onDragLeave: function (ev) {
        if (ev.currentTarget && ev.currentTarget.contains(ev.relatedTarget)) return
        setDragSlot(function (cur) { return cur === slot ? '' : cur })
      },
      onDrop: function (ev) {
        if (hasRefDrop(ev.dataTransfer)) {
          ev.preventDefault()
          ev.stopPropagation()
          setDragSlot('')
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
        setDragSlot('')
        const files = Array.from((ev.dataTransfer && ev.dataTransfer.files) || [])
        if (!files.length || typeof onUploadFiles !== 'function') return
        if (setTargetSlot) setTargetSlot(slot)
        onUploadFiles(files, slot)
      },
    }, [
      dragSlot === slot ? h('div', { key: 'drop-overlay', className: 'iwb-slot-drop-overlay', 'aria-hidden': true }, [
        h(Icon, { key: 'i', name: 'upload', size: 18 }),
        h('span', { key: 't' }, '松开导入到此槽位'),
      ]) : null,
      h('div', { key: 'hd', className: 'iwb-slot-top' }, [
        h('span', { key: 'l', className: 'iwb-slot-name' }, def.label),
        list.length
          ? h('button', {
            key: 'x', type: 'button', className: 'iwb-slot-x', title: '移除',
            'aria-label': '移除' + def.label,
            onClick: function (ev) {
              ev.stopPropagation()
              list.slice().forEach(function (r) { if (r && r.uid && onRemove) onRemove(slot, r.uid) })
            },
          }, h(Icon, { key: 'i', name: 'x', size: 12 }))
          : (isRequired ? h('span', { key: 'flag', className: 'iwb-slot-flag' }, requiredAnySlot ? '任选' : '必填') : null),
      ]),
      h('button', {
        key: 'pick', type: 'button',
        className: 'iwb-slot-pick',
        'aria-label': '选择' + def.label + '槽位',
        onClick: function (ev) { ev.stopPropagation(); if (setTargetSlot) setTargetSlot(slot) },
      }, [
        h('span', { key: 'th', className: cx('iwb-slot-thumb', list.length && 'is-filled') }, [
          visual && visual.path
            ? h(Img, { key: 'im', path: visual.path, alt: visual.name })
            : h(Icon, { key: 'i', name: 'plus', size: 17 }),
          list.length > 1
            ? h('span', { key: 'multi', className: 'iwb-slot-multi', title: '该槽位共 ' + list.length + ' 张参考图' }, String(list.length))
            : null,
        ]),
        h('span', { key: 'name', className: cx('iwb-slot-asset', list.length && 'is-filled'), title: visual ? (visual.name + (list.length > 1 ? '（共 ' + list.length + ' 张）' : '')) : '' },
          list.length ? visual.name : (isTarget ? '当前目标' : '点击选择')),
      ]),
      uploadInput,
    ])
  }

  return h('div', { className: 'iwb-slots-wrap' }, [
    h('div', { key: 'head', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-heading' }, [
        h('span', { key: 'a', className: 'iwb-section-title' }, simple ? (requiredAny.length ? '主体参考' : '上传参考图') : '参考槽位'),
        h('span', { key: 'b', className: 'iwb-section-sub' }, refCount + ' / ' + maxRefs + ' 张'),
      ]),
      h('span', { key: 'hint', className: 'iwb-slot-head-hint' }, '点击槽位设为当前目标，也可把素材拖到槽位上'),
    ]),
    h('div', { key: 'grid', className: cx('iwb-slot-grid', simple && primarySlots.length === 1 && 'single') }, primarySlots.map(renderSlot)),
    optionalSlots.length ? h('details', { key: 'more', className: 'iwb-slot-more' }, [
      h('summary', { key: 's' }, '更多参考素材（可选）' + (optionalCount ? ' · 已选 ' + optionalCount + ' 张' : '')),
      h('div', { key: 'g', className: 'iwb-slot-grid' }, optionalSlots.map(renderSlot)),
    ]) : null,
  ])
}

export { SlotGrid }
