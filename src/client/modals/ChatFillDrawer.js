// 带入对话抽屉：预览当前创作草稿与参考图，确认后写入 DSH 对话输入框。
import { copyText } from '../shared/api.js'
import { SLOT_DEFS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'
import { h, useRef, useState } from '../shared/react.js'
import { Icon, Img, useDialogA11y } from '../shared/ui.js'

function ChatFillDrawer(props) {
  const open = !!props.open
  const dialogRef = useRef(null)
  const [copied, setCopied] = useState(false)
  useDialogA11y(open, function () { if (props.onClose) props.onClose() }, dialogRef)
  if (!open) return null
  const prompt = String(props.prompt || '').trim()
  const requirement = String(props.requirement || '').trim()
  const refs = Array.isArray(props.refs) ? props.refs : []
  const latest = props.latest || null
  const draftText = [
    prompt ? '画面描述：' + prompt : '',
    requirement ? '自动要求：' + requirement : '',
    refs.length ? '参考图：' + refs.map(function (r) { return r.name || r.label || r.type || '参考图' }).join('、') : '',
  ].filter(Boolean).join('\n') || '（还没有画面描述）'
  async function copyDraft() {
    const ok = await copyText(draftText)
    if (ok) { setCopied(true); setTimeout(function () { setCopied(false) }, 1500) }
  }
  return h('div', {
    className: 'iwb-modal-overlay iwb-chat-drawer-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && props.onClose) props.onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-chat-drawer', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-chat-drawer-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'e', className: 'iwb-eyebrow' }, '会话级草稿'),
        h('div', { key: 'a', id: 'iwb-chat-drawer-title', className: 'iwb-modal-title' }, '带入对话'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭带入对话', title: '关闭', onClick: props.onClose }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-chat-drawer-body' }, [
      h('p', { key: 'hint', className: 'iwb-hint' }, '把当前创作配置整理成一条可带入对话的草稿；确认后会写入 DSH 会话输入框并附带参考图。'),
      h('div', { key: 'draft', className: 'iwb-chat-draft' }, [
        h('b', { key: 't' }, '当前草稿'),
        h('div', { key: 'p', className: 'iwb-chat-draft-prompt' }, prompt || '（还没有画面描述）'),
        requirement ? h('div', { key: 'r', className: 'iwb-chat-draft-req' }, requirement) : null,
        h('div', { key: 'meta', className: 'iwb-chat-draft-meta' }, [
          props.modeLabel ? h('span', { key: 'mode', className: 'iwb-pill accent' }, props.modeLabel) : null,
          props.styleLabel ? h('span', { key: 'style', className: 'iwb-pill' }, props.styleLabel) : null,
          props.aspect ? h('span', { key: 'aspect', className: 'iwb-pill' }, props.aspect) : null,
          props.resolution ? h('span', { key: 'res', className: 'iwb-pill' }, props.resolution) : null,
          Number(props.count) > 1 ? h('span', { key: 'count', className: 'iwb-pill' }, props.count + ' 张') : null,
        ]),
        refs.length ? h('div', { key: 'refs', className: 'iwb-chat-draft-refs' }, refs.map(function (r, i) {
          const roleLabel = SLOT_DEFS[r.role] ? SLOT_DEFS[r.role].label : (r.role || '参考')
          return h('span', { key: (r.uid || r.path || 'ref') + ':' + i, className: 'iwb-pill' }, roleLabel + ' / ' + (r.name || r.label || '参考图'))
        })) : null,
        h('div', { key: 'acts', className: 'iwb-chat-draft-actions' }, [
          h('button', { key: 'copy', type: 'button', className: 'iwb-btn small', onClick: copyDraft }, [
            h(Icon, { key: 'i', name: 'template', size: 13 }), copied ? '已复制' : '复制草稿文本',
          ]),
        ]),
      ]),
      latest ? h('div', { key: 'latest', className: 'iwb-chat-latest' }, [
        h('div', { key: 'im', className: 'iwb-chat-latest-thumb' }, h(Img, { path: historyImagePath(latest.id, 0), alt: latest.prompt || '最近结果' })),
        h('div', { key: 'copy', className: 'iwb-chat-latest-copy' }, [
          h('b', { key: 't', title: latest.prompt || '' }, latest.prompt || '最近生成结果'),
          h('span', { key: 's' }, [latest.aspect || '', latest.resolution || '', formatTime(latest.createdAt) || ''].filter(Boolean).join(' · ')),
        ]),
      ]) : h('div', { key: 'empty', className: 'iwb-empty' }, [
        h(Icon, { key: 'i', name: 'image', size: 24 }),
        h('div', { key: 'a' }, '还没有最近结果'),
        h('p', { key: 'b', className: 'iwb-empty-sub' }, '生成后会把最新一张显示在这里，方便继续修改或带入对话。'),
      ]),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: props.onClose }, '关闭'),
      h('span', { key: 'spacer', className: 'iwb-spacer' }),
      props.onFillFull ? h('button', { key: 'full', type: 'button', className: 'iwb-btn', disabled: !prompt, onClick: props.onFillFull }, '带入完整提示词') : null,
      h('button', {
        key: 'fill', type: 'button', className: 'iwb-btn primary',
        disabled: !prompt && refs.length === 0,
        onClick: props.onFill,
      }, [h(Icon, { key: 'i', name: 'messageCircle', size: 14 }), '带入对话']),
    ]),
  ]))
}

export { ChatFillDrawer }
