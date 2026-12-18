// 客户端入口：注册 slots、侧边栏、设置页与工具卡片，并导出 __test。
import { ConfigModal } from './modals/ConfigModal.js'
import { SessionWorkbenchBridge, composerState, globalToast, performPendingFill, registerWorkbenchResource } from './session.js'
import { IMAGE_WORKBENCH_TAB_ID, IMAGE_WORKBENCH_TAB_KIND } from './shared/constants.js'
import { h } from './shared/react.js'
import { SidebarIcon } from './shared/SidebarIcon.js'
import { injectStyles } from './shared/styles.js'
import { ImageWorkbenchSettings } from './workbench/ImageWorkbenchSettings.js'
import { RightbarWorkbench } from './workbench/RightbarWorkbench.js'
import { ImageGenRow, WorkbenchToolRow } from './workbench/Tools.js'
import { WorkbenchPanel } from './workbench/WorkbenchPanel.js'

const client = {
  name: 'image-workbench',
  inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
  apply: function (ctx) {
    composerState.ctx = ctx
    ctx.effect(injectStyles, 'dsh-image-workbench: styles')
    registerWorkbenchResource(ctx)

    ctx.effect(function () {
      const timer = setInterval(function () {
        const pending = composerState.pending
        if (!pending || composerState.busy) return
        if (Date.now() - pending.at > 9000) {
          composerState.pending = null
          globalToast('没有找到对话输入框：请先打开或新建一个会话', 'error')
          return
        }
        composerState.busy = true
        performPendingFill(pending).then(function (result) {
          composerState.pending = null
          if (result && result.formal) globalToast('已通过 DSH 原生草案接口带入对话，检查后发送', 'success')
          else globalToast('已带入对话框，检查后发送', 'success')
        }).catch(function (e) {
          composerState.pending = null
          globalToast('填入失败：' + String((e && e.message) || e), 'error')
        }).finally(function () { composerState.busy = false })
      }, 180)
      return function () { clearInterval(timer) }
    }, 'dsh-image-workbench: composer fill')

    ctx.effect(function () {
      if (!ctx.sidebarRightTabs || typeof ctx.sidebarRightTabs.register !== 'function') return undefined
      return ctx.sidebarRightTabs.register({
        id: IMAGE_WORKBENCH_TAB_ID,
        kind: IMAGE_WORKBENCH_TAB_KIND,
        keepMounted: true,
        title: function () { return '图片工作台' },
        guide: [{
          id: 'image-workbench',
          order: 30,
          title: function () { return '图片工作台' },
          description: function () { return '边聊边看生成结果，快速创作图片' },
          icon: SidebarIcon,
        }],
      })
    }, 'image-workbench: rightbar tab type')

    ctx.slots.inject('sidebar.right.pane.tab', function () {
      return ctx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: IMAGE_WORKBENCH_TAB_ID,
      }, RightbarWorkbench)
    })

    ctx.slots.inject('conversation.composer.dock', function () {
      return ctx.slots.register({
        name: 'conversation.composer.dock',
        id: 'image-workbench-session-bridge',
        order: 90,
      }, SessionWorkbenchBridge)
    })

    ctx.slots.inject('sidebar.panellist', function () {
      return ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'image-workbench',
        order: 24,
        label: function () { return '图片工作台' },
      }, SidebarIcon)
    })

    try {
      ctx.slots.inject('settings.section', function () {
        return ctx.slots.register({
          name: 'settings.section',
          id: 'image-workbench',
          order: 70,
          label: function () { return '图片工作台' },
        }, ImageWorkbenchSettings)
      })
    } catch (e) {
      try { console.warn('[dsh-image-workbench] 设置页注册失败：', e) } catch (x) { /* ignore */ }
    }

    ctx.slots.inject('main', function () {
      return ctx.slots.register({
        name: 'main',
        key: 'image-workbench',
      }, function () {
        return h(WorkbenchPanel, {
          openConversation: function () {
            try {
              const layout = (typeof ctx.get === 'function' ? ctx.get('layout') : null) || ctx.layout
              if (!layout || typeof layout.selectPanel !== 'function') throw new Error('layout 服务不可用')
              layout.selectPanel(null)
            } catch (e) {
              composerState.pending = null
              globalToast('无法切换到对话面板：' + String((e && e.message) || e), 'error')
            }
          },
        })
      })
    })

    try {
      ctx.slots.inject('tool.call.toolview', function () {
        const disposers = []
        disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'image_generate' }, ImageGenRow))
        disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'role_manage' }, WorkbenchToolRow))
        disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'asset_manage' }, WorkbenchToolRow))
        disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: 'image_batch_generate' }, WorkbenchToolRow))
        ;['image_history', 'workbench_draft_update', 'image_review', 'reference_analyze', 'reference_save_asset', 'project_manage', 'storyboard_manage'].forEach(function (key) {
          disposers.push(ctx.slots.register({ name: 'tool.call.toolview', key: key }, WorkbenchToolRow))
        })
        return function () {
          disposers.forEach(function (fn) { try { if (typeof fn === 'function') fn() } catch (e) { /* ignore */ } })
        }
      })
    } catch (e) {
      try { console.warn('[dsh-image-workbench] 聊天出图卡片注册失败：', e) } catch (x) { /* ignore */ }
    }
  },
  __test: {
    WorkbenchPanel: WorkbenchPanel,
    RightbarWorkbench: RightbarWorkbench,
    SessionWorkbenchBridge: SessionWorkbenchBridge,
    ConfigModal: ConfigModal,
    ImageGenRow: ImageGenRow,
    WorkbenchToolRow: WorkbenchToolRow,
    ImageWorkbenchSettings: ImageWorkbenchSettings,
    SidebarIcon: SidebarIcon,
  },
}

export const name = client.name
export const inject = client.inject
export const apply = client.apply
export const __test = client.__test
