// 客户端入口：注册 slots、侧边栏、设置页与工具卡片，并导出 __test。
import { ConfigModal } from './modals/ConfigModal.js'
import { DirectorModal } from './modals/DirectorModal.js'
import { GenerateConfirmModal } from './modals/GenerateConfirmModal.js'
import { MaintenanceModal } from './modals/MaintenanceModal.js'
import { SessionWorkbenchBridge, composerState, globalToast, performPendingFill, registerWorkbenchResource } from './session.js'
import { IMAGE_WORKBENCH_TAB_ID, IMAGE_WORKBENCH_TAB_KIND } from './shared/constants.js'
import { h } from './shared/react.js'
import { SidebarIcon } from './shared/SidebarIcon.js'
import { injectStyles } from './shared/styles.js'
import { AssistantDock } from './workbench/AssistantDock.js'
import { ImageWorkbenchSettings } from './workbench/ImageWorkbenchSettings.js'
import { ModelPresetPanel } from './workbench/ModelPresetPanel.js'
import { ProjectWorkspace } from './workbench/ProjectWorkspace.js'
import { RightbarWorkbench } from './workbench/RightbarWorkbench.js'
import { HistoryModal, ResultsPanel } from './workbench/ResultsPanel.js'
import { SlotGrid } from './workbench/SlotGrid.js'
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
      if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined
      const modalSelector = '.iwb-modal-overlay, .iwb-lightbox, .iwb-rb-detail-backdrop'
      const motionQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
      const observer = new MutationObserver(function (mutations) {
        if (motionQuery && motionQuery.matches) return
        for (let i = 0; i < mutations.length; i++) {
          const mutation = mutations[i]
          const removed = mutation.removedNodes || []
          for (let j = 0; j < removed.length; j++) {
            const node = removed[j]
            if (!node || node.nodeType !== 1 || typeof node.matches !== 'function') continue
            if (!node.matches(modalSelector)) continue
            if (node.classList && node.classList.contains('iwb-modal-ghost')) continue
            const clone = node.cloneNode(true)
            clone.classList.add('iwb-modal-ghost', 'is-closing')
            clone.setAttribute('aria-hidden', 'true')
            if (clone.id) clone.removeAttribute('id')
            clone.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id') })
            clone.querySelectorAll('button, input, select, textarea, a, [tabindex]').forEach(function (el) {
              el.setAttribute('tabindex', '-1')
            })
            const host = mutation.target && mutation.target.isConnected ? mutation.target : (document.querySelector('.iwb-root') || document.body)
            host.appendChild(clone)
            setTimeout(function () { if (clone.parentNode) clone.parentNode.removeChild(clone) }, 160)
          }
        }
      })
      observer.observe(document.body, { childList: true, subtree: true })
      return function () { observer.disconnect() }
    }, 'dsh-image-workbench: modal exit animation')

    ctx.effect(function () {
      const selector = '.iwb-project-more[open], .iwb-project-menu[open], .iwb-shot-assist[open], .iwb-asset-more[open]'
      const closeAll = function () {
        if (typeof document === 'undefined') return
        document.querySelectorAll(selector).forEach(function (details) { details.open = false })
      }
      const onDocDown = function (ev) {
        document.querySelectorAll(selector).forEach(function (details) {
          if (!details.contains(ev.target)) details.open = false
        })
      }
      const onDocKey = function (ev) {
        if (ev.key === 'Escape') closeAll()
      }
      document.addEventListener('mousedown', onDocDown, true)
      document.addEventListener('keydown', onDocKey)
      return function () {
        document.removeEventListener('mousedown', onDocDown, true)
        document.removeEventListener('keydown', onDocKey)
      }
    }, 'dsh-image-workbench: dismiss floating menus')

    // 只有存在待填入的对话请求时才启动轮询，空闲时不常驻定时器。
    ctx.effect(function () {
      let alive = true
      let timer = null
      function schedule(delay) {
        if (!alive || timer) return
        timer = setTimeout(tick, delay)
      }
      function tick() {
        timer = null
        if (!alive) return
        const pending = composerState.pending
        if (!pending) return
        if (composerState.busy) { schedule(180); return }
        if (Date.now() - pending.at > 9000) {
          composerState.pending = null
          globalToast('没有找到对话输入框：请先打开或新建一个会话', 'error')
          return
        }
        composerState.busy = true
        performPendingFill(pending).then(function (result) {
          if (composerState.pending === pending) composerState.pending = null
          if (result && result.formal) globalToast('已通过 DSH 原生草案接口带入对话，检查后发送', 'success')
          else globalToast('已带入对话框，检查后发送', 'success')
        }).catch(function (e) {
          if (composerState.pending === pending) composerState.pending = null
          globalToast('填入失败：' + String((e && e.message) || e), 'error')
        }).finally(function () {
          composerState.busy = false
          if (alive && composerState.pending) schedule(180)
        })
      }
      composerState.startFillPoll = function () { schedule(180) }
      return function () {
        alive = false
        if (composerState.startFillPoll) composerState.startFillPoll = null
        clearTimeout(timer)
      }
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
        ;['image_history', 'workbench_context', 'workbench_search', 'workbench_draft_update', 'image_review', 'image_compare', 'reference_analyze', 'reference_save_asset', 'project_manage', 'generate_project_shots', 'director_manage', 'storyboard_manage'].forEach(function (key) {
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
    AssistantDock: AssistantDock,
    WorkbenchPanel: WorkbenchPanel,
    RightbarWorkbench: RightbarWorkbench,
    ResultsPanel: ResultsPanel,
    HistoryModal: HistoryModal,
    SessionWorkbenchBridge: SessionWorkbenchBridge,
    ConfigModal: ConfigModal,
    DirectorModal: DirectorModal,
    GenerateConfirmModal: GenerateConfirmModal,
    MaintenanceModal: MaintenanceModal,
    SlotGrid: SlotGrid,
    ImageGenRow: ImageGenRow,
    WorkbenchToolRow: WorkbenchToolRow,
    ImageWorkbenchSettings: ImageWorkbenchSettings,
    ModelPresetPanel: ModelPresetPanel,
    ProjectWorkspace: ProjectWorkspace,
    SidebarIcon: SidebarIcon,
  },
}

export const name = client.name
export const inject = client.inject
export const apply = client.apply
export const __test = client.__test
