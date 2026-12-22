// 工作台顶栏视图：Precision Studio v2 品牌 / 工作区导航 / 全局动作。
import { openRightbarWorkbenchFromMain } from '../session.js'
import { cx } from '../shared/api.js'
import { h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'

const WORKSPACES = [
  ['create', '创作', 'image'],
  ['project', '项目', 'folder'],
  ['assets', '素材', 'layers'],
  ['role', '角色', 'user'],
]

function actionButton(opts) {
  return h('button', {
    key: opts.key, type: 'button',
    className: cx('iwb-btn iwb-top-action', opts.className, opts.active && 'active'),
    title: opts.title || opts.label,
    'aria-label': opts.ariaLabel || opts.label,
    onClick: opts.onClick,
  }, [
    opts.busy ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: opts.icon, size: 15 }),
    h('span', { key: 't', className: 'iwb-top-label' }, opts.label),
    opts.badge ? h('span', { key: 'b', className: 'iwb-task-count' }, String(opts.badge)) : null,
  ])
}

function renderWorkbenchTopbar(v) {
  const { activeTasks, hasKey, historyTotal, loadAll, onFillChat, onOpenBudget, onOpenHistory, onOpenMaintenance, onOpenSearch, onOpenUsage, providerLabel, runningJobCount, setShowConfig, setShowTasks, setWorkspace, showToast, visibleCreateTask, workspace } = v
  const busyTask = visibleCreateTask || (activeTasks && activeTasks.role) || null
  return h('header', { key: 'top', className: 'iwb-topbar' }, [
    h('div', { key: 'brand', className: 'iwb-brand' }, [
      h('span', { key: 'logo', className: 'iwb-logo iwb-brand-mark' }, h(Icon, { name: 'aperture', size: 18 })),
      h('div', { key: 'tx', className: 'iwb-tx' }, [
        h('div', { key: 't', className: 'iwb-title' }, '图片工作台'),
        h('div', { key: 's', className: 'iwb-subtitle' }, 'PRECISION STUDIO'),
      ]),
    ]),
    h('nav', { key: 'ws', className: 'iwb-workspace-switch', role: 'navigation', 'aria-label': '工作区切换' }, WORKSPACES.map(function (item) {
      const id = item[0]
      const active = workspace === id
      return h('button', {
        key: id, type: 'button', className: cx('iwb-ws-btn', active && 'active'),
        'aria-current': active ? 'page' : undefined,
        'aria-pressed': active,
        onClick: function () { setWorkspace(id) },
      }, item[1])
    })),
    h('select', {
      key: 'ws-select', className: 'iwb-workspace-select', value: workspace,
      'aria-label': '切换工作区',
      onChange: function (e) { setWorkspace(e.target.value) },
    }, WORKSPACES.map(function (item) {
      return h('option', { key: item[0], value: item[0] }, item[1])
    })),
    onOpenSearch ? h('button', {
      key: 'search', type: 'button', className: 'iwb-top-search iwb-search-open',
      title: '自然语言搜索历史 / 素材 / 角色 / 版本 / 分镜 / 会话（Ctrl / Cmd + K）',
      'aria-label': '搜索与跳转',
      onClick: onOpenSearch,
    }, [
      h(Icon, { key: 'i', name: 'search', size: 14 }),
      h('span', { key: 't' }, '搜索与跳转'),
      h('kbd', { key: 'k' }, 'Ctrl K'),
    ]) : null,
    h('span', { key: 'spacer', className: 'iwb-top-spacer' }),
    h('div', { key: 'right', className: 'iwb-top-actions' }, [
      h('div', { key: 'tools', className: 'iwb-top-tools' }, [
        h('button', {
          key: 'tasks', type: 'button',
          className: cx('iwb-btn iwb-top-action iwb-task-entry', busyTask && 'active'),
          title: '全局任务中心',
          'aria-label': '任务中心',
          onClick: function () { setShowTasks(true) },
        }, [
          busyTask ? h('span', { key: 's', className: 'iwb-spinner' }) : h(Icon, { key: 'i', name: 'listCheck', size: 15 }),
          h('span', { key: 't', className: 'iwb-top-label iwb-task-label' }, '任务'),
          runningJobCount > 0 ? h('span', { key: 'b', className: 'iwb-task-count' }, String(runningJobCount)) : null,
        ]),
        onOpenHistory ? actionButton({
          key: 'history', icon: 'history', label: '历史', className: 'iwb-history-open',
          title: '生成历史（全局，包含创作 / 项目 / 角色库的生成结果）',
          onClick: onOpenHistory,
        }) : null,
        (onOpenUsage || onOpenBudget) ? actionButton({
          key: 'usage', icon: 'analytics', label: '用量', className: 'iwb-usage-open',
          title: '用量统计（按模型 / 日期统计成功生成与文本辅助调用）',
          onClick: onOpenUsage || onOpenBudget,
        }) : null,
        onFillChat ? actionButton({
          key: 'chat', icon: 'messageCircle', label: '带入对话', className: 'iwb-fill-chat-open',
          title: '把当前创作意图与参考图带入对话输入框',
          onClick: function () { onFillChat() },
        }) : null,
        setShowConfig ? h('button', {
          key: 'settings', type: 'button', className: 'iwb-icon-btn iwb-top-icon-btn iwb-settings-open',
          title: '工作台设置（生成与模型 / 自动化与偏好 / 数据与存储）', 'aria-label': '工作台设置',
          onClick: function () { setShowConfig(true) },
        }, h(Icon, { name: 'gear', size: 16 })) : null,
        h('details', { key: 'more', className: 'iwb-top-more' }, [
          h('summary', { key: 's', className: 'iwb-top-more-btn', title: '更多操作', 'aria-label': '更多操作' }, h(Icon, { name: 'more', size: 16 })),
          h('div', { key: 'menu', className: 'iwb-top-more-menu' }, [
            onOpenBudget ? h('button', {
              key: 'budget', type: 'button', className: 'iwb-top-more-item',
              onClick: function (e) { const d = e.currentTarget.closest('details'); if (d) d.open = false; onOpenBudget() },
            }, [h(Icon, { key: 'i', name: 'chart', size: 14 }), '费用与预算']) : null,
            onOpenMaintenance ? h('button', {
              key: 'maintenance', type: 'button', className: 'iwb-top-more-item iwb-maintenance-open',
              onClick: function (e) { const d = e.currentTarget.closest('details'); if (d) d.open = false; onOpenMaintenance() },
            }, [h(Icon, { key: 'i', name: 'trash', size: 14 }), '维护与备份']) : null,
            h('button', {
              key: 'rightbar', type: 'button', className: 'iwb-top-more-item iwb-rb-open',
              onClick: function (e) {
                const d = e.currentTarget.closest('details'); if (d) d.open = false
                openRightbarWorkbenchFromMain(function (err) { showToast('无法打开右侧栏：' + String((err && err.message) || err), 'error') })
              },
            }, [h(Icon, { key: 'i', name: 'expand', size: 14 }), '在右侧栏打开']),
            h('button', {
              key: 'refresh', type: 'button', className: 'iwb-top-more-item',
              onClick: function (e) { const d = e.currentTarget.closest('details'); if (d) d.open = false; loadAll() },
            }, [h(Icon, { key: 'i', name: 'refresh', size: 14 }), '刷新数据']),
          ]),
        ]),
      ]),
      h('div', { key: 'status', className: 'iwb-top-status' }, [
        h('button', {
          key: 'status', type: 'button',
          className: cx('iwb-conn-chip iwb-status-pill', !hasKey && 'warn'),
          title: hasKey ? ('模型与连接设置 · Key ' + ((v.providerCfg && v.providerCfg.keyHint) || '已保存')) : '还没有填写 API Key，点击打开工作台设置',
          'aria-label': '模型与连接设置',
          onClick: function () { setShowConfig(true) },
        }, [
          h('span', { key: 'dot', className: cx('iwb-status-dot', hasKey ? 'ok' : 'bad') }),
          h('span', { key: 'copy', className: 'iwb-conn-copy' }, [
            h('b', { key: 'b' }, hasKey ? '已连接' : '未配置'),
            h('span', { key: 's' }, String(providerLabel || '未选择模型').split(' · ').slice(-1)[0]),
          ]),
        ]),
      ]),
    ]),
  ])
}

export { renderWorkbenchTopbar }
