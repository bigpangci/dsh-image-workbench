// 项目 / 镜头服装设置控件：角色默认 / 文字描述 / 服饰素材参考图，独立于角色锁定服装。
import { apiPost, cx, prepareReferenceDataUrl } from './api.js'
import { outfitSummaryOf } from './format.js'
import { h, useState } from './react.js'

const MODE_LABELS = [
  ['role', '角色默认服装'],
  ['text', '文字描述'],
  ['reference', '服装参考图'],
]

function outfitRefOptionValue(ref) {
  if (!ref) return ''
  if (ref.type === 'library') return 'library:' + (ref.category || 'outfits') + ':' + (ref.id || '')
  if (ref.type === 'upload') return 'upload:' + (ref.tmpId || '')
  return ''
}

function OutfitControl(props) {
  const value = props.value || {}
  const mode = value.outfitMode || 'inherit'
  const outfit = value.outfit || ''
  const outfitRef = value.outfitRef || null
  const items = Array.isArray(props.items) ? props.items : []
  const onChange = typeof props.onChange === 'function' ? props.onChange : function () {}
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  function patch(next) {
    onChange(Object.assign({}, value, next))
  }

  const refValue = outfitRefOptionValue(outfitRef)
  const hasCurrentOption = refValue && !items.some(function (item) {
    return outfitRef && outfitRef.type === 'library' && item.id === outfitRef.id && (item.category || 'outfits') === (outfitRef.category || 'outfits')
  })
  const refOptions = [h('option', { key: '', value: '' }, items.length || hasCurrentOption ? '选择服饰素材…' : '素材库暂无服饰素材')]
  if (hasCurrentOption && outfitRef) {
    const label = outfitRef.type === 'upload' ? '上传：' + (outfitRef.name || outfitRef.label || '服装图') : (outfitRef.name || outfitRef.label || '当前服饰')
    refOptions.push(h('option', { key: refValue, value: refValue }, label))
  }
  items.forEach(function (item) {
    const v = 'library:' + (item.category || 'outfits') + ':' + item.id
    refOptions.push(h('option', { key: v, value: v }, item.name || item.id))
  })

  function onRefSelect(e) {
    const next = e.target.value || ''
    if (!next) { patch({ outfitRef: null }); return }
    if (next.indexOf('library:') === 0) {
      const parts = next.split(':')
      const category = parts[1] || 'outfits'
      const id = parts.slice(2).join(':')
      const item = items.find(function (it) { return it.id === id && (it.category || 'outfits') === category })
      if (!item) return
      patch({
        outfitRef: {
          type: 'library', role: 'outfit', category: category, id: item.id,
          file: item.cover || (item.images && item.images[0] && item.images[0].file) || '',
          name: item.name || '', label: item.name || '',
        },
      })
      return
    }
    if (next.indexOf('upload:') === 0 && outfitRef && outfitRef.type === 'upload') patch({ outfitRef: outfitRef })
  }

  async function uploadOutfit(file) {
    if (!file || uploading) return
    if (!/^image\//.test(file.type)) { setUploadError('只支持图片文件'); return }
    if (file.size > 30 * 1024 * 1024) { setUploadError('单张图片不能超过 30MB'); return }
    setUploading(true)
    setUploadError('')
    try {
      const dataUrl = await prepareReferenceDataUrl(file)
      const r = await apiPost('/upload-ref', { name: file.name, dataUrl: dataUrl })
      if (!r || !r.ref || !r.ref.id) throw new Error('上传接口没有返回参考图')
      patch({
        outfitMode: 'reference',
        outfitRef: { type: 'upload', role: 'outfit', tmpId: r.ref.id, name: r.ref.name || file.name, label: r.ref.name || file.name },
      })
    } catch (e) {
      setUploadError('上传服装图失败：' + String((e && e.message) || e))
    } finally { setUploading(false) }
  }

  const modeOptions = [['inherit', props.inheritLabel || '跟随项目']].concat(MODE_LABELS).map(function (row) {
    return h('option', { key: row[0], value: row[0] }, row[1])
  })

  return h('div', { className: cx('iwb-outfit-control', props.className) }, [
    h('div', { key: 'head', className: 'iwb-outfit-head' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, props.label || '服装'),
      props.hint ? h('span', { key: 'h', className: 'iwb-foot-hint' }, props.hint) : null,
    ]),
    h('div', { key: 'row', className: 'iwb-outfit-row' }, [
      h('select', {
        key: 'mode', className: 'iwb-input', value: mode,
        'aria-label': (props.label || '服装') + '来源',
        onChange: function (e) { patch({ outfitMode: e.target.value }) },
      }, modeOptions),
      mode === 'text'
        ? h('input', {
          key: 'text', type: 'text', className: 'iwb-input', value: outfit,
          placeholder: props.placeholder || '例如：白 T 恤 + 浅蓝短牛仔裤 + 帆布鞋',
          'aria-label': (props.label || '服装') + '描述',
          onChange: function (e) { patch({ outfit: e.target.value }) },
        })
        : null,
      mode === 'reference'
        ? h('select', {
          key: 'ref', className: 'iwb-input', value: refValue,
          'aria-label': (props.label || '服装') + '参考图',
          onChange: onRefSelect,
        }, refOptions)
        : null,
      mode === 'reference'
        ? h('label', { key: 'upload', className: 'iwb-btn tiny iwb-outfit-upload' }, [
          uploading ? '上传中…' : '上传服装图',
          h('input', {
            type: 'file', accept: 'image/*', disabled: uploading,
            onChange: function (e) {
              const file = e.target.files && e.target.files[0]
              e.target.value = ''
              if (file) uploadOutfit(file)
            },
          }),
        ])
        : null,
    ]),
    mode === 'reference'
      ? h('div', { key: 'refrow', className: 'iwb-outfit-row iwb-outfit-sub' }, [
        h('input', {
          key: 'text', type: 'text', className: 'iwb-input', value: outfit,
          placeholder: '补充材质、颜色或款式细节（可选，参考图为主）',
          'aria-label': (props.label || '服装') + '参考图细节',
          onChange: function (e) { patch({ outfit: e.target.value }) },
        }),
        outfitRef ? h('button', {
          key: 'clear', type: 'button', className: 'iwb-btn tiny', disabled: uploading,
          onClick: function () { patch({ outfitRef: null }) },
        }, '清除参考图') : null,
      ])
      : null,
    uploadError ? h('div', { key: 'err', className: 'iwb-validation' }, uploadError) : null,
  ])
}

export { OutfitControl, outfitSummaryOf }
