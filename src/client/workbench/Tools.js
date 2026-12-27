// 对话工具卡片（图片生成、角色管理、素材管理等）。
import { apiGet, useBlobUrl } from '../shared/api.js'
import { historyImagePath } from '../shared/paths.js'
import { h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'
import { taskStatusLabel } from '../shared/studio-model.js'
import { cardActionAttachment, cardActionNeedsChat, cardActionPrompt, toolCardActions } from '../shared/tool-actions.js'
import { clientService, globalToast, mainWorkbenchIntent, openMainWorkbenchFromRightbar, requestFillChat } from '../session.js'

function readToolArg(args, key) {
  try {
    if (!args) return ''
    if (typeof args.text === 'function') return args.text(key) || ''
    if (typeof args[key] === 'string') return args[key]
  } catch (e) { /* ignore */ }
  return ''
}

function ToolImageThumb(props) {
  const url = useBlobUrl(historyImagePath(props.id, props.index || 0))
  if (!url) return h('div', { className: 'iwb-tool-thumb-ph' }, h('span', { className: 'iwb-spinner' }))
  return h('img', { src: url, alt: props.alt || '生成结果', className: 'iwb-tool-thumb-img' })
}

async function loadHistoryRecord(historyId) {
  const res = await apiGet('/history?ids=' + encodeURIComponent(historyId))
  const items = res && Array.isArray(res.items) ? res.items : []
  return items.find(function (item) { return item && item.id === historyId }) || items[0] || null
}

function openWorkbenchDirect(openIntent) {
  if (openIntent) mainWorkbenchIntent.set(openIntent, {})
  openMainWorkbenchFromRightbar(function (e) {
    globalToast('无法打开完整工作台：' + String((e && e.message) || e), 'error')
  })
}

async function runCardAction(action, meta) {
  if (!action || !action.historyId) return
  if (action.id === 'edit' || action.id === 'reuse') {
    try {
      const record = await loadHistoryRecord(action.historyId)
      if (!record) throw new Error('历史记录不存在')
      mainWorkbenchIntent.set(action.id === 'edit' ? 'modify' : 'reuse', record)
      openWorkbenchDirect()
    } catch (e) {
      globalToast('读取历史结果失败：' + String((e && e.message) || e), 'error')
    }
    return
  }
  if (cardActionNeedsChat(action.id)) {
    const attachment = cardActionAttachment(action.historyId)
    const pending = {
      text: cardActionPrompt(action.id, action.historyId, meta),
      fileSpecs: attachment ? [attachment] : [],
    }
    requestFillChat(pending, function () {
      try {
        const layout = clientService('layout')
        if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null)
      } catch (e) { /* ignore */ }
    })
    globalToast(action.id === 'chat' ? '已带入对话框，检查后发送' : '已把提示词与结果图带入对话框，检查后发送', 'success')
  }
}

function ToolCardActions(props) {
  const meta = props && props.meta ? props.meta : {}
  const actions = toolCardActions(meta)
  const showOpen = props && props.openWorkbench && meta.ok !== false
  if (!actions.length && !showOpen) return null
  return h('div', { className: 'iwb-tool-actions' }, [
    showOpen ? h('button', {
      key: 'open-workbench', type: 'button', className: 'iwb-btn tiny',
      title: '在完整图片工作台中查看当前草稿 / 项目',
      onClick: function () { openWorkbenchDirect(props && props.openIntent) },
    }, '打开工作台') : null,
    ...actions.map(function (action) {
      return h('button', {
        key: action.id + ':' + action.historyId,
        type: 'button',
        className: 'iwb-btn tiny' + (action.id === 'edit' ? ' primary' : ''),
        title: action.id === 'edit' ? '打开完整工作台并把这张结果放入「原图」槽位'
          : action.id === 'reuse' ? '把提示词、模式、画幅、分辨率与预设带回工作台'
            : action.id === 'chat' ? '把结果图和提示词带入对话输入框'
              : action.id === 'review' ? '把 AI 评图请求带入对话框，发送后才调用视觉模型'
                : action.id === 'variant' ? '把变体请求带入对话框，发送后先生成预览'
                  : '把保存素材请求带入对话框',
        onClick: function () { runCardAction(action, meta) },
      }, action.label)
    }),
  ])
}

function WorkbenchToolRow(props) {
  const phase = props && props.phase
  const block = props && props.block
  const meta = (block && block.meta) || {}
  const tool = meta.workbenchTool || ''
  const action = meta.action || ''
  const titleMap = {
    role_manage: { list: '角色库', get: '角色设定', create: '创建角色', update: '更新角色', favorite: '收藏角色', generate: '生成角色参考图', consistency: '角色一致性测试', addRefFromHistory: '设为角色参考图', rollback: '回滚角色版本', setPrimaryRef: '设置角色基准', updateRef: '整理角色参考图' },
    asset_manage: { list: '查询素材库', update: '更新素材', batch_update: '批量整理素材', extract: '提取素材', saveHistory: '保存到素材库', use: '标记素材使用' },
    image_batch_generate: { '': '批量生图' },
    workbench_draft_update: { '': '更新工作台草稿' },
    workbench_context: { '': '读取工作台上下文' },
    workbench_search: { '': '检索工作台' },
    image_history: { '': '查询生成历史' },
    image_review: { '': 'AI 评图' },
    image_compare: { '': 'A/B 对比' },
    reference_analyze: { '': '参考图理解' },
    reference_save_asset: { '': '保存参考素材' },
    project_manage: { list: '项目列表', get: '项目设定', create: '创建项目', update: '更新项目', delete: '删除项目', set_active: '切换项目', clear_active: '取消项目' },
    generate_project_shots: { '': '项目镜头批量生成', generate_project_shots: '项目镜头批量生成' },
    director_manage: { list: '导演计划', get: '导演计划', create: '创建导演计划', preview: '预览导演批量生成', confirm: '确认导演批量生成' },
    storyboard_manage: { list: '分镜列表', get: '分镜详情', add_shots: '添加镜头', update_shot: '更新镜头', remove_shot: '删除镜头', attach_result: '回填镜头结果', apply_shot: '载入镜头', next: '载入下一个镜头', apply_next: '载入下一个镜头' },
  }
  const toolTitle = tool === 'image_batch_generate'
    ? '批量生图'
    : ((titleMap[tool] && titleMap[tool][action]) || (tool === 'role_manage' ? '角色操作' : tool === 'asset_manage' ? '素材操作' : (tool ? '图片工作台' : '图片工作台')))
  const prompt = meta.apiPrompt || meta.fullPrompt || meta.prompt || ''
  if (phase === 'preparing') {
    return h('div', { className: 'iwb-toolcard' }, [
      h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '准备' + toolTitle + '…']),
    ])
  }
  if (phase === 'start') {
    return h('div', { className: 'iwb-toolcard' }, [
      h('div', { key: 'h', className: 'iwb-tool-head' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在执行' + toolTitle + '…']),
      prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
    ])
  }
  if (phase !== 'result') return null
  if (meta.pending || meta.requiresConfirmation) {
    const prompts = Array.isArray(meta.prompts) ? meta.prompts : []
    return h('div', { className: 'iwb-toolcard pending' }, [
      h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '等待确认 · ' + toolTitle]),
      prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
      prompts.length ? h('div', { key: 'ps', className: 'iwb-tool-prompts' }, prompts.map(function (item, i) {
        return h('div', { key: i, className: 'iwb-tool-prompt' }, (i + 1) + '. ' + (item.apiPrompt || item.fullPrompt || item.prompt || ''))
      })) : null,
      h('div', { key: 'm', className: 'iwb-tool-msg warn' }, meta.message || '请在对话中确认后继续执行'),
      meta.presetName || meta.model ? h('div', { key: 'f', className: 'iwb-tool-foot' }, [meta.presetName, meta.model].filter(Boolean).join(' · ')) : null,
    ])
  }
  if (meta.ok === false) {
    const message = meta.error || meta.jobError || meta.message || (block && block.isError ? String(block.error || '操作失败') : '操作失败')
    const cancelled = meta.jobStatus === 'cancelled' || meta.cancelled === true
    return h('div', { className: 'iwb-toolcard error' }, [
      h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'x', size: 14 }), cancelled ? toolTitle + '已取消' : toolTitle + '未完成']),
      h('div', { key: 'm', className: 'iwb-tool-msg error' }, message),
    ])
  }
  const images = Array.isArray(meta.images) ? meta.images : []
  const entries = Array.isArray(meta.items) ? meta.items : []
  const summary = []
  if (meta.role && meta.role.name) summary.push('角色：' + meta.role.name)
  if (meta.entry && meta.entry.name) summary.push('素材：' + meta.entry.name + (meta.category ? '（' + meta.category + '）' : ''))
  if (meta.jobId) summary.push('任务 ' + String(meta.jobId).slice(0, 18) + (taskStatusLabel(meta.jobStatus || meta.status) ? ' · ' + taskStatusLabel(meta.jobStatus || meta.status) : ''))
  if (meta.count && (tool === 'image_batch_generate' || tool === 'generate_project_shots')) summary.push(meta.count + ' 项')
  if (meta.count && action === 'consistency') summary.push(meta.count + ' 个测试场景')
  const canOpenWorkbench = tool === 'workbench_draft_update' || tool === 'project_manage' || tool === 'generate_project_shots' || tool === 'storyboard_manage' || tool === 'director_manage'
  const openIntent = tool === 'workbench_draft_update' || (tool === 'storyboard_manage' && ['next', 'apply_next', 'apply_shot'].includes(action)) ? 'create' : ''
  return h('div', { className: 'iwb-toolcard' }, [
    h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), toolTitle + '完成']),
    images.length ? h('div', { key: 'imgs', className: 'iwb-tool-media-grid' }, images.map(function (id) {
      return h('div', { key: id, className: 'iwb-tool-thumb' }, h(ToolImageThumb, { id: id, alt: prompt || toolTitle }))
    })) : null,
    summary.length ? h('div', { key: 'sum', className: 'iwb-tool-summary' }, summary.join(' · ')) : null,
    prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
    entries.length ? h('div', { key: 'items', className: 'iwb-tool-items' }, entries.slice(0, 6).map(function (x) {
      return h('span', { key: x.id || x.name, className: 'iwb-tool-item' }, (x.favorite ? '★ ' : '') + (x.name || x.id || '角色'))
    })) : null,
    meta.message || meta.summary ? h('div', { key: 'm', className: 'iwb-tool-msg' }, meta.message || meta.summary) : null,
    meta.presetName || meta.model || meta.roleId || meta.role && meta.role.id ? h('div', { key: 'f', className: 'iwb-tool-foot' }, [
      meta.presetName ? meta.presetName + ' · ' : '',
      meta.model ? meta.model + ' · ' : '',
      (meta.roleId || (meta.role && meta.role.id)) ? String(meta.roleId || meta.role.id).slice(0, 18) : '',
    ].join('')) : null,
    h(ToolCardActions, { key: 'actions', meta: meta, openWorkbench: canOpenWorkbench, openIntent: openIntent }),
  ])
}

function ImageGenRow(props) {
  const phase = props && props.phase
  const block = props && props.block
  const args = props && props.args
  const meta = (block && block.meta) || {}
  const prompt = meta.apiPrompt || meta.fullPrompt || readToolArg(args, 'prompt') || meta.prompt || ''
  const id = meta.id || ''
  const ok = phase === 'result' ? meta.ok !== false && !!id : false
  const urlPath = ok ? historyImagePath(id, 0) : ''
  const url = useBlobUrl(urlPath)
  const modelLabel = [meta.presetName, meta.model].filter(Boolean).join(' · ')

  if (phase === 'preparing') {
    return h('div', { className: 'iwb-toolcard' }, [h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '准备生成图片…'])])
  }
  if (phase === 'start') {
    return h('div', { className: 'iwb-toolcard' }, [
      h('div', { key: 'h', className: 'iwb-tool-head' }, [h('span', { key: 's', className: 'iwb-spinner' }), '正在生成图片…']),
      prompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt) : null,
    ])
  }
  if (phase === 'result') {
    if (meta.requiresConfirmation || meta.pending) {
      const pendingPrompt = meta.apiPrompt || meta.fullPrompt || prompt
      return h('div', { className: 'iwb-toolcard pending' }, [
        h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '等待确认提示词']),
        pendingPrompt ? h('div', { key: 'p', className: 'iwb-tool-prompt' }, pendingPrompt) : null,
        h('div', { key: 'm', className: 'iwb-tool-msg warn' }, meta.message || '请在对话中确认提示词后继续生成'),
        modelLabel ? h('div', { key: 'f', className: 'iwb-tool-foot' }, modelLabel) : null,
      ])
    }
    if (!ok) {
      const message = meta.message || (block && block.isError ? String(block.error || '生成失败') : '没有生成图片')
      const cancelled = meta.jobStatus === 'cancelled' || meta.cancelled === true
      return h('div', { className: 'iwb-toolcard error' }, [
        h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'x', size: 14 }), cancelled ? '图片生成已取消' : '图片未生成']),
        h('div', { key: 'm', className: 'iwb-tool-msg error' }, message),
      ])
    }
    return h('div', { className: 'iwb-toolcard' }, [
      h('div', { key: 'h', className: 'iwb-tool-head' }, [h(Icon, { key: 'i', name: 'sparkles', size: 14 }), '已生成图片']),
      url ? h('div', { key: 'm', className: 'iwb-tool-media' }, h('img', { src: url, alt: prompt || '生成图片' })) : h('div', { key: 'l', className: 'iwb-tool-msg' }, '图片加载中…'),
      h('div', { key: 'p', className: 'iwb-tool-prompt' }, prompt),
      h('div', { key: 'f', className: 'iwb-tool-foot' }, [
        modelLabel ? modelLabel + ' · ' : '',
        id ? id.slice(0, 18) : '',
      ].join('')),
      h(ToolCardActions, { key: 'actions', meta: meta }),
    ])
  }
  return null
}

export { readToolArg, ToolImageThumb, ToolCardActions, WorkbenchToolRow, ImageGenRow, runCardAction }
