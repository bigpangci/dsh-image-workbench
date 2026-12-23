// 项目导出弹窗：展示导出选项、预览统计与缺失提示，确认后下载项目 ZIP。
import { h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'
import { bytesLabelOf } from './project-workspace-model.js'

function ProjectExportModal(props) {
  const selected = props.selected
  if (!selected) return null
  const options = props.options || {}
  const preview = props.preview || null
  const missing = preview && Array.isArray(preview.missing) ? preview.missing : []
  const counts = preview && preview.counts ? preview.counts : null
  const busy = !!props.busy
  const loading = !!props.loading
  const onClose = typeof props.onClose === 'function' ? props.onClose : function () {}
  const onToggleOption = typeof props.onToggleOption === 'function' ? props.onToggleOption : function () {}
  const onDownload = typeof props.onDownload === 'function' ? props.onDownload : function () {}
  return h('div', {
    key: 'export-modal', className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget && !busy) onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-project-export-modal', ref: props.dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-project-export-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-project-export-title', className: 'iwb-modal-title' }, '导出项目 · ' + (selected.name || '未命名项目')),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '生成独立的 .iwb-project.zip，可在另一台机器导入；不包含 API Key、其他项目和候选结果'),
      ]),
      h('button', {
        key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭导出项目',
        disabled: busy, onClick: onClose, title: '关闭',
      }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-project-export-body' }, [
      props.error ? h('div', { key: 'err', className: 'iwb-validation' }, props.error) : null,
      h('div', { key: 'opts', className: 'iwb-project-export-options' }, [
        h('label', { key: 'assets', className: 'iwb-project-export-option' }, [
          h('input', { type: 'checkbox', checked: !!options.includeAssets, disabled: busy, onChange: function (e) { onToggleOption('includeAssets', e.target.checked) } }),
          h('span', { key: 't' }, [
            h('strong', { key: 'a' }, '引用素材与上传参考'),
            h('span', { key: 'b' }, '包含项目固定参考、镜头参考、服饰参考使用的素材库条目、上传图和定稿引用的历史图'),
          ]),
        ]),
        h('label', { key: 'roles', className: 'iwb-project-export-option' }, [
          h('input', { type: 'checkbox', checked: !!options.includeRoles, disabled: busy, onChange: function (e) { onToggleOption('includeRoles', e.target.checked) } }),
          h('span', { key: 't' }, [
            h('strong', { key: 'a' }, '关联角色'),
            h('span', { key: 'b' }, '包含项目关联角色及其参考图与版本；不勾选时导入到本机将尝试沿用已有角色'),
          ]),
        ]),
        h('label', { key: 'finals', className: 'iwb-project-export-option' }, [
          h('input', { type: 'checkbox', checked: !!options.includeFinals, disabled: busy, onChange: function (e) { onToggleOption('includeFinals', e.target.checked) } }),
          h('span', { key: 't' }, [
            h('strong', { key: 'a' }, '定稿图片'),
            h('span', { key: 'b' }, '只打包定稿输出与对应历史记录，不打包候选图和普通生成记录'),
          ]),
        ]),
      ]),
      loading ? h('div', { key: 'loading', className: 'iwb-empty' }, [h('span', { key: 's', className: 'iwb-spinner' }), ' 正在计算导出内容…'])
        : counts ? h('div', { key: 'summary', className: 'iwb-project-export-summary' }, [
          h('div', { key: 'title', className: 'iwb-field-label' }, '将包含'),
          h('div', { key: 'grid', className: 'iwb-project-export-counts' }, [
            h('span', { key: 'shots' }, '镜头 ' + counts.shots),
            h('span', { key: 'refs' }, '固定参考 ' + counts.fixedRefs),
            h('span', { key: 'lib' }, '素材 ' + counts.libraryAssets + ' 个 / ' + counts.libraryFiles + ' 文件'),
            h('span', { key: 'up' }, '上传参考 ' + counts.uploads),
            h('span', { key: 'role' }, '角色 ' + counts.roles),
            h('span', { key: 'fin' }, '定稿 ' + counts.finals),
            h('span', { key: 'out' }, '输出图片 ' + counts.outputFiles),
            h('span', { key: 'size' }, '预计体积 ' + bytesLabelOf(counts.totalBytes)),
          ].filter(Boolean)),
        ]) : null,
      missing.length ? h('div', { key: 'missing', className: 'iwb-project-export-missing' }, [
        h('div', { key: 't', className: 'iwb-field-label' }, '导出提示（' + missing.length + '）'),
        h('ul', { key: 'ul' }, missing.slice(0, 8).map(function (msg, i) { return h('li', { key: i }, msg) })),
        missing.length > 8 ? h('div', { key: 'more', className: 'iwb-foot-hint' }, '还有 ' + (missing.length - 8) + ' 项提示；导入后相关失效引用会被清理。') : null,
      ]) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', disabled: busy, onClick: onClose }, '取消'),
      h('button', { key: 'ok', type: 'button', className: 'iwb-btn primary', disabled: busy || loading, onClick: onDownload }, busy ? '导出中…' : '导出项目 ZIP'),
    ]),
  ]))
}

export { ProjectExportModal }
