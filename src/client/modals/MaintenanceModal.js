// 维护弹窗：备份导入导出、过期清理与自动整理记录维护。
// 从设置页移出的一次性操作集中在这里，设置页只保留持久配置。
import { cx } from '../shared/api.js'
import { h, useRef } from '../shared/react.js'
import { Icon, useDialogA11y } from '../shared/ui.js'
import { OrganizeAdminCard } from '../workbench/OrganizeAdminCard.js'
import { useWorkbenchSettings } from '../workbench/useWorkbenchSettings.js'

function MaintenanceModal(props) {
  const open = !!props.open
  const onClose = props.onClose
  const toast = props.toast
  const dialogRef = useRef(null)
  const backupRef = useRef(null)
  const ws = useWorkbenchSettings({ active: open, toast })
  const {
    storageResult, busy,
    cleanupArmed, setCleanupArmed,
    historyDays, setHistoryDays, tasksDays, setTasksDays,
    retentionArmed, setRetentionArmed,
    exportBackup, importBackupFile, runCleanup, runRetentionCleanup,
  } = ws
  useDialogA11y(open, function () { if (!busy) onClose() }, dialogRef)
  if (!open) return null

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-maintenance-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-maintenance-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-maintenance-title', className: 'iwb-modal-title' }, '备份、清理与整理维护'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '一次性操作，不改变常规设置；备份均不含 API Key'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', disabled: !!busy, onClick: onClose, title: '关闭', 'aria-label': '关闭维护' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-maintenance-body' }, [
      h('section', { key: 'backup-card', className: 'iwb-settings-card' }, [
        h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
          h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'trash', size: 15 }), '备份与清理']),
          h('span', { key: 's', className: 'iwb-settings-card-sub' }, '一次性操作，不改变自动保留策略'),
        ]),
        h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
          h('input', {
            key: 'file', ref: backupRef, type: 'file', accept: '.zip,application/zip', style: { display: 'none' },
            onChange: function (e) { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) importBackupFile(file) },
          }),
          h('div', { key: 'backup', className: 'iwb-settings-actions' }, [
            h('button', { key: 'std', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { exportBackup(false) } }, busy === 'backup' ? '导出中…' : '导出标准备份（ZIP）'),
            h('button', { key: 'full', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { exportBackup(true) } }, busy === 'backup' ? '导出中…' : '导出完整备份（含图片 / 历史）'),
            h('button', { key: 'import', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { if (backupRef.current) backupRef.current.click() } }, busy === 'import' ? '导入中…' : '导入备份（ZIP）'),
          ]),
          h('div', { key: 'clean', className: 'iwb-settings-actions' }, [
            h('button', { key: 'expired', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: function () { runCleanup('expired') } }, busy === 'expired' ? '清理中…' : '清理过期文件'),
            h('button', {
              key: 'empty', type: 'button', className: cx('iwb-btn small', cleanupArmed && 'danger confirm'), disabled: !!busy,
              onClick: function () {
                if (!cleanupArmed) { setCleanupArmed(true); return }
                setCleanupArmed(false)
                runCleanup('all')
              },
            }, cleanupArmed ? '确认清空回收站' : '清空回收站'),
          ]),
          h('div', { key: 'retention', className: 'iwb-settings-actions' }, [
            h('label', { key: 'h', className: 'iwb-settings-check' }, [
              h('span', { key: 'l' }, '本次清理：历史保留天数'),
              h('input', {
                key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 100 },
                value: historyDays, placeholder: '本次不清理',
                onChange: function (e) { setHistoryDays(e.target.value); setRetentionArmed(false) },
              }),
            ]),
            h('label', { key: 't', className: 'iwb-settings-check' }, [
              h('span', { key: 'l' }, '本次清理：任务保留天数'),
              h('input', {
                key: 'i', type: 'number', min: 1, max: 3650, className: 'iwb-input', style: { width: 100 },
                value: tasksDays, placeholder: '本次不清理',
                onChange: function (e) { setTasksDays(e.target.value); setRetentionArmed(false) },
              }),
            ]),
            h('button', {
              key: 'go', type: 'button', className: cx('iwb-btn small', retentionArmed && 'danger confirm'), disabled: !!busy,
              onClick: runRetentionCleanup,
            }, busy === 'retention' ? '清理中…' : (retentionArmed ? '确认清理旧历史/任务' : '清理旧历史/任务')),
          ]),
          h('div', { key: 'retention-hint', className: 'iwb-settings-hint' }, '上面两个天数只是本次清理的参数：点击「清理旧历史/任务」时按此执行一次，不会保存、也不会变成自动保留策略；留空表示本次不清理该项。默认保留收藏与运行中的记录。'),
          h('div', { key: 'maint-hint', className: 'iwb-settings-hint' }, '标准备份包含角色库、素材库、项目 / 模板与脱敏配置；完整备份额外包含生成图片（outputs）与历史记录（history.jsonl）；两者均不含 API Key。导入时冲突的角色 / 素材会自动改名合并，已有 API Key 不会被覆盖。清理过期文件会删除 24 小时前的临时参考图与 30 天前的回收站条目；清空回收站会彻底删除所有回收站内容。'),
          storageResult ? h('div', { key: 'res', className: cx('iwb-settings-msg', storageResult.ok ? 'ok' : 'bad') }, storageResult.message) : null,
        ]),
      ]),
      h(OrganizeAdminCard, { key: 'organize-admin' }),
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'note', className: 'iwb-foot-note' }, '备份、清理与整理记录维护不会修改模型、生成默认参数或存储位置。'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'close', type: 'button', className: 'iwb-btn', disabled: !!busy, onClick: onClose }, '关闭'),
      ]),
    ]),
  ]))
}

export { MaintenanceModal }
