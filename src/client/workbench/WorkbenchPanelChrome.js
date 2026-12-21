// 工作台顶栏视图：从 WorkbenchPanel 拆出的纯渲染片段。
import { openRightbarWorkbenchFromMain } from '../session.js'
import { cx } from '../shared/api.js'
import { h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'

function renderWorkbenchTopbar(v) {
  const { activeTasks, budgetInfo, hasKey, historyTotal, loadAll, onOpenBudget, onOpenHistory, onOpenMaintenance, onOpenSearch, providerCfg, providerLabel, runningJobCount, setShowConfig, setShowTasks, setWorkspace, showToast, visibleCreateTask, workspace } = v
  const summary = budgetInfo && budgetInfo.summary ? budgetInfo.summary : null
  const budgetValue = summary && Number(summary.sessionSpent) > 0
    ? Number(summary.sessionSpent).toFixed(2)
    : (summary && Number(summary.total) > 0 ? Number(summary.total).toFixed(2) : '')
  const pricing = budgetInfo && budgetInfo.pricing ? budgetInfo.pricing : null
  const budgetSettings = budgetInfo && budgetInfo.settings ? budgetInfo.settings : null
  const hasBudgetLimit = !!(budgetSettings && (Number(budgetSettings.requestLimit) > 0 || Number(budgetSettings.sessionLimit) > 0 || Number(budgetSettings.projectLimit) > 0))
  const pricingOff = !!(pricing && pricing.configured === false)
  const protectionOff = !!(pricing && (pricing.configured === false || (budgetSettings && !hasBudgetLimit)))
  const budgetLabel = budgetValue ? ('已用 ' + budgetValue + ' ' + (summary.currency || 'CNY')) : (protectionOff ? '费用 · 未启用保护' : '费用')
  const budgetTitle = protectionOff
    ? '费用与用量（' + (pricingOff ? '当前模型未配置单张价格' : '未设置预算上限') + '，费用保护未启用）'
    : '费用与用量（会话 / 项目消费统计与预算上限）'
  return h('header', { key: 'top', className: 'iwb-topbar' }, [
        h('div', { key: 'brand', className: 'iwb-brand' }, [
          h('div', { key: 'logo', className: 'iwb-logo' }, h(Icon, { name: 'sparkles', size: 20 })),
          h('div', { key: 'tx', className: 'iwb-tx' }, [
            h('div', { key: 't', className: 'iwb-title' }, '图片创作工作台'),
            h('div', { key: 's', className: 'iwb-subtitle' }, '创作与本地资产管理'),
          ]),
        ]),
        h('div', { key: 'ws', className: 'iwb-workspace-switch', role: 'group', 'aria-label': '工作区切换' }, [
          h('button', {
            key: 'create', type: 'button', className: cx('iwb-ws-btn', workspace === 'create' && 'active'),
            'aria-pressed': workspace === 'create',
            onClick: function () { setWorkspace('create') },
          }, [h(Icon, { key: 'i', name: 'image', size: 14 }), '图片创作']),
          h('button', {
            key: 'project', type: 'button', className: cx('iwb-ws-btn', workspace === 'project' && 'active'),
            'aria-pressed': workspace === 'project',
            onClick: function () { setWorkspace('project') },
          }, [h(Icon, { key: 'i', name: 'folder', size: 14 }), '项目']),
          h('button', {
            key: 'assets', type: 'button', className: cx('iwb-ws-btn', workspace === 'assets' && 'active'),
            'aria-pressed': workspace === 'assets',
            onClick: function () { setWorkspace('assets') },
          }, [h(Icon, { key: 'i', name: 'layers', size: 14 }), '素材库']),
          h('button', {
            key: 'role', type: 'button', className: cx('iwb-ws-btn', workspace === 'role' && 'active'),
            'aria-pressed': workspace === 'role',
            onClick: function () { setWorkspace('role') },
          }, [h(Icon, { key: 'i', name: 'user', size: 14 }), '角色库']),
        ]),
        h('select', {
          key: 'ws-select', className: 'iwb-workspace-select', value: workspace,
          'aria-label': '切换工作区',
          onChange: function (e) { setWorkspace(e.target.value) },
        }, [
          h('option', { key: 'create', value: 'create' }, '图片创作'),
          h('option', { key: 'project', value: 'project' }, '项目'),
          h('option', { key: 'assets', value: 'assets' }, '素材库'),
          h('option', { key: 'role', value: 'role' }, '角色库'),
        ]),
        h('div', { key: 'right', className: 'iwb-top-actions' }, [
          h('div', { key: 'tools', className: 'iwb-top-tools' }, [
            onOpenSearch ? h('button', {
              key: 'search', type: 'button', className: 'iwb-btn iwb-search-open',
              title: '自然语言搜索历史 / 素材 / 角色 / 版本 / 分镜 / 会话（Ctrl / Cmd + K）',
              'aria-label': '全局搜索',
              onClick: onOpenSearch,
            }, [h(Icon, { key: 'i', name: 'search', size: 14 }), h('span', { key: 't', className: 'iwb-top-label iwb-search-open-label' }, '搜索')]) : null,
            onOpenHistory ? h('button', {
              key: 'history', type: 'button', className: 'iwb-btn iwb-history-open',
              title: '生成历史（全局，包含图片创作 / 项目 / 角色库的生成结果）',
              'aria-label': '生成历史',
              onClick: onOpenHistory,
            }, [
              h(Icon, { key: 'i', name: 'image', size: 14 }),
              h('span', { key: 't', className: 'iwb-top-label iwb-history-open-label' }, '历史'),
              Number(historyTotal) > 0 ? h('span', { key: 'c', className: 'iwb-task-count' }, String(historyTotal)) : null,
            ]) : null,
            onOpenBudget ? h('button', {
              key: 'budget', type: 'button', className: cx('iwb-btn iwb-budget-open', protectionOff && 'is-off'),
              title: budgetTitle,
              'aria-label': protectionOff ? '费用与用量（费用保护未启用）' : '费用与用量',
              onClick: onOpenBudget,
            }, [h(Icon, { key: 'i', name: 'tasks', size: 14 }), h('span', { key: 't', className: 'iwb-top-label iwb-budget-open-label' }, budgetLabel)]) : null,
            onOpenMaintenance ? h('button', {
              key: 'maintenance', type: 'button', className: 'iwb-btn iwb-maintenance-open',
              title: '备份、清理与整理维护（一次性维护操作）',
              'aria-label': '维护',
              onClick: onOpenMaintenance,
            }, [h(Icon, { key: 'i', name: 'trash', size: 14 }), h('span', { key: 't', className: 'iwb-top-label iwb-maintenance-open-label' }, '维护')]) : null,
            h('button', {
              key: 'rightbar', type: 'button', className: 'iwb-btn iwb-rb-open',
              title: '在右侧栏打开图片工作台，边聊边看',
              'aria-label': '右侧栏',
              onClick: function () {
                openRightbarWorkbenchFromMain(function (e) {
                  showToast('无法打开右侧栏：' + String((e && e.message) || e), 'error')
                })
              },
            }, [h(Icon, { key: 'i', name: 'expand', size: 14 }), h('span', { key: 't', className: 'iwb-top-label' }, '右侧栏')]),
          ]),
          h('div', { key: 'status', className: 'iwb-top-status' }, [
            h('button', {
              key: 'tasks', type: 'button',
              className: cx('iwb-btn iwb-task-entry', (visibleCreateTask || activeTasks.role) && 'active'),
              title: '全局任务中心',
              'aria-label': '全局任务中心',
              onClick: function () { setShowTasks(true) },
            }, [
              (visibleCreateTask || activeTasks.role)
                ? h('span', { key: 's', className: 'iwb-spinner' })
                : h(Icon, { key: 'i', name: 'tasks', size: 14 }),
              h('span', { key: 't', className: 'iwb-task-label' }, (visibleCreateTask && visibleCreateTask.stage) || (activeTasks.role && activeTasks.role.stage) || '任务'),
              runningJobCount > 0 ? h('span', { key: 'b', className: 'iwb-task-count' }, String(runningJobCount)) : null,
            ]),
            h('span', { key: 'div', className: 'iwb-top-divider', 'aria-hidden': true }),
            h('button', {
              key: 'status', type: 'button',
              className: cx('iwb-status-pill', !hasKey && 'warn'),
              title: hasKey ? ('工作台设置 · Key ' + (providerCfg.keyHint || '已保存')) : '还没有填写 API Key，点击打开工作台设置',
              'aria-label': '工作台设置',
              onClick: function () { setShowConfig(true) },
            }, [
              h('span', { key: 'dot', className: cx('iwb-status-dot', hasKey ? 'ok' : 'bad') }),
              h('span', { key: 't', className: 'iwb-status-provider', title: providerLabel }, providerLabel),
              h('span', { key: 'k', className: hasKey ? 'iwb-key-ok' : 'iwb-key-bad' }, hasKey ? '已连接' : '未配置'),
              h('span', { key: 'g', className: 'iwb-status-gear' }, h(Icon, { name: 'gear', size: 13 })),
            ]),
            h('button', { key: 'refresh', type: 'button', className: 'iwb-icon-btn', title: '刷新数据', 'aria-label': '刷新数据', onClick: function () { loadAll() } },
              h(Icon, { name: 'refresh', size: 16 })),
          ]),
        ]),
      ])
}


export { renderWorkbenchTopbar }
