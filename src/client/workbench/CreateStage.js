// 创作工作区参考舞台：当前目标槽位的参考图与最近生成结果大图预览。
import { apiPost, cx } from '../shared/api.js'
import { SLOT_DEFS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'
import { h, useRef, useState } from '../shared/react.js'
import { Icon, Img } from '../shared/ui.js'
import { AnnotationModal } from './AnnotationModal.js'

function refSubLabel(ref) {
  if (!ref) return ''
  if (ref.type === 'role') return '角色参考'
  if (ref.type === 'history') return '生成结果'
  if (ref.online) {
    const desc = String(ref.description || '')
    if (desc.indexOf('发型参考') === 0) return '在线发型'
    if (desc.indexOf('服装参考') === 0) return '在线服装'
    if (desc.indexOf('姿势参考') === 0) return '在线姿势'
    return '在线参考'
  }
  if (ref.type === 'library') return '本地素材'
  return '上传'
}

function CreateStage(props) {
  const slots = props.slots || {}
  const targetSlot = props.targetSlot || 'character'
  const list = slots[targetSlot] || []
  const ref = list.find(function (r) { return r && (r.path || r.type === 'role') }) || list[0] || null
  const history = Array.isArray(props.history) ? props.history : []
  const latest = history.find(function (r) { return r && r.status === 'done' && Array.isArray(r.files) && r.files.length > 0 }) || null
  const resultPath = latest ? historyImagePath(latest.id, 0) : ''
  const initialTab = ref || !resultPath ? 'ref' : 'result'
  const [tab, setTab] = useState(initialTab)
  const [annotOpen, setAnnotOpen] = useState(false)
  const [annotBusy, setAnnotBusy] = useState(false)
  const [annotError, setAnnotError] = useState('')
  const uploadInputRef = useRef(null)
  const modeDef = props.modeDef || {}
  const slotDef = SLOT_DEFS[targetSlot] || { label: targetSlot, hint: '' }
  const showResult = tab === 'result' && !!resultPath
  const activePath = showResult ? resultPath : (ref && ref.path ? ref.path : '')
  const caption = showResult
    ? (latest.apiPrompt || latest.prompt || '最近生成结果')
    : (ref ? (ref.name || ref.label || '参考图') : '')
  const latestScore = latest && latest.review && Number.isFinite(Number(latest.review.overall)) ? 'AI 评图 ' + Math.round(Number(latest.review.overall)) + ' 分' : ''
  const sub = showResult
    ? [latest.aspect || '', latest.resolution || '', latestScore, latest.createdAt ? formatTime(latest.createdAt) : ''].filter(Boolean).join(' / ')
    : (ref ? [slotDef.label + '参考', list.length > 1 ? '共 ' + list.length + ' 张' : '', props.aspect || '', refSubLabel(ref), '点击图片查看大图'].filter(Boolean).join(' / ') : '')
  const capTitle = activePath ? caption : '暂无参考图'
  const capSub = activePath ? sub : ('为「' + slotDef.label + '」槽位选择或上传一张参考图')
  const paneSub = showResult
    ? '最新结果' + (latest && latest.createdAt ? ' / ' + formatTime(latest.createdAt) : '')
    : slotDef.label + '槽位'
  const compareLatest = !!(latest && (props.compareAId === latest.id || props.compareBId === latest.id))
  function focusShelf() {
    const el = document.querySelector('.iwb-workspace > .iwb-side .iwb-search-box .iwb-search-input')
    if (el && typeof el.focus === 'function') el.focus()
  }
  const uploadInput = h('input', {
    key: 'file', ref: uploadInputRef, type: 'file', accept: 'image/*', multiple: false, style: { display: 'none' },
    onChange: function (ev) {
      const files = ev.target.files ? Array.from(ev.target.files) : []
      ev.target.value = ''
      if (files.length && typeof props.onUploadFiles === 'function') props.onUploadFiles(files, targetSlot)
    },
  })
  const canAnnotate = !!(targetSlot === 'base' && ref && ref.path && (props.interactiveEdit !== false))
  async function applyAnnotation(dataUrl, boxes) {
    if (!ref || annotBusy) return
    setAnnotBusy(true)
    setAnnotError('')
    try {
      const uploaded = await apiPost('/upload-ref', {
        name: '标注区域-' + (ref.name || ref.label || '原图') + '.png',
        dataUrl: dataUrl,
      })
      if (!uploaded || !uploaded.ref || !uploaded.ref.id) throw new Error('标注图上传失败')
      const annotatedRef = {
        uid: 'upload:' + uploaded.ref.id,
        type: 'upload',
        tmpId: uploaded.ref.id,
        name: '标注区域-' + (ref.name || ref.label || '原图'),
        label: '标注区域',
        description: '带框选标注的原图（只修改标记区域）',
        path: uploaded.ref.urlPath,
        annotation: true,
        annotationSource: ref.annotationSource || ref,
      }
      if (typeof props.onApplyAnnotation === 'function') props.onApplyAnnotation(annotatedRef)
      setAnnotOpen(false)
    } catch (e) {
      setAnnotError(String((e && e.message) || e))
    } finally {
      setAnnotBusy(false)
    }
  }
  return h('section', { className: 'iwb-stage', 'aria-label': '参考舞台' }, [
    h('div', { key: 'head', className: 'iwb-pane-head iwb-stage-head' }, [
      h('div', { key: 'title', className: 'iwb-pane-title' }, [
        h('h2', { key: 't' }, '参考舞台'),
        h('span', { key: 's', className: 'iwb-pane-sub', title: paneSub }, paneSub),
      ]),
      h('div', { key: 'tabs', className: 'iwb-stage-tabs', role: 'tablist', 'aria-label': '舞台显示内容' }, [
        h('button', {
          key: 'ref', type: 'button', role: 'tab',
          className: cx('iwb-stage-tab', !showResult && 'active'),
          'aria-selected': !showResult,
          onClick: function () { setTab('ref') },
        }, '参考图'),
        h('button', {
          key: 'result', type: 'button', role: 'tab',
          className: cx('iwb-stage-tab', showResult && 'active'),
          'aria-selected': showResult,
          disabled: !resultPath,
          title: resultPath ? '查看最近生成结果' : '还没有生成结果',
          onClick: function () { setTab('result') },
        }, '最新结果'),
      ]),
    ]),
    h('div', { key: 'scroll', className: 'iwb-stage-scroll' }, [
      h('div', { key: 'area', className: cx('iwb-stage-area', showResult && 'is-result') }, [
        activePath
          ? h('button', {
            key: 'img', type: 'button', className: 'iwb-stage-image-btn',
            title: '点击查看大图', 'aria-label': '查看大图：' + caption,
            onClick: function () { if (typeof props.onOpenImage === 'function') props.onOpenImage(activePath, caption) },
          }, h(Img, { key: 'im', path: activePath, alt: caption }))
          : h('div', { key: 'empty', className: 'iwb-stage-empty', 'data-drop-slot': targetSlot }, [
            h('span', { key: 'i', className: 'iwb-stage-empty-icon' }, h(Icon, { name: 'photo', size: 22 })),
            h('b', { key: 't' }, '还没有为「' + slotDef.label + '」装填参考'),
            h('p', { key: 'p' }, (modeDef.required && modeDef.required.indexOf(targetSlot) >= 0) ? '当前模式必须提供这张参考图。' : '可以从左侧素材架选择，或把图片拖到这里。'),
            h('div', { key: 'a', className: 'iwb-stage-empty-actions' }, [
              h('button', { key: 'pick', type: 'button', className: 'iwb-btn iwb-btn-secondary small', onClick: focusShelf }, [h(Icon, { key: 'i', name: 'layoutGrid', size: 13 }), '选择素材']),
              h('label', { key: 'u', className: 'iwb-btn small' }, [h(Icon, { key: 'i', name: 'upload', size: 13 }), '上传图片', uploadInput]),
            ]),
          ]),
      ]),
      h('div', { key: 'cap', className: 'iwb-stage-caption' }, [
        h('div', { key: 'copy', className: 'iwb-stage-caption-copy' }, [
          h('b', { key: 'n', title: capTitle }, capTitle),
          h('span', { key: 's', title: capSub }, capSub),
        ]),
        activePath ? h('div', { key: 'acts', className: 'iwb-stage-caption-actions' }, showResult
          ? [
            props.onReuseLatest ? h('button', {
              key: 'reuse', type: 'button', className: 'iwb-btn small',
              title: '复用最近结果的提示词与参数',
              onClick: function () { props.onReuseLatest(latest) },
            }, [h(Icon, { key: 'i', name: 'refresh', size: 13 }), '复用参数']) : null,
            props.onCompareLatest ? h('button', {
              key: 'compare', type: 'button', className: cx('iwb-btn small', compareLatest && 'active'),
              'aria-pressed': compareLatest,
              title: '加入 A/B 对比',
              onClick: function () { props.onCompareLatest(latest) },
            }, [h(Icon, { key: 'i', name: 'columns', size: 13 }), '加入对比']) : null,
          ]
          : [
            canAnnotate ? h('button', {
              key: 'annotate', type: 'button', className: 'iwb-btn small',
              title: '在原图上框选要修改的区域，生成带标注的原图参考',
              onClick: function () { setAnnotError(''); setAnnotOpen(true) },
            }, '标注区域') : null,
            h('button', {
              key: 'replace', type: 'button', className: 'iwb-btn small',
              title: '替换当前槽位参考图',
              onClick: function () { if (uploadInputRef.current) uploadInputRef.current.click() },
            }, [h(Icon, { key: 'i', name: 'refresh', size: 13 }), '替换']),
            ref && targetSlot ? h('button', {
              key: 'rm', type: 'button', className: 'iwb-btn small',
              title: '移除当前参考',
              onClick: function () { if (typeof props.onRemove === 'function') props.onRemove(targetSlot, ref.uid) },
            }, [h(Icon, { key: 'i', name: 'trash', size: 13 }), '移除']) : null,
          ]) : null,
      ]),
    ]),
    annotOpen ? h(AnnotationModal, {
      key: 'annotation-modal',
      open: annotOpen,
      imagePath: ref && ref.path ? ref.path : '',
      busy: annotBusy,
      error: annotError,
      onCancel: function () { if (!annotBusy) { setAnnotOpen(false); setAnnotError('') } },
      onApply: applyAnnotation,
    }) : null,
  ])
}

export { CreateStage }
