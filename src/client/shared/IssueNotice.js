// 异常提示卡：分类标题、可执行下一步、脱敏技术详情与复制。
import { cx } from './api.js'
import { classifyWorkbenchIssue } from './issue.js'
import { h } from './react.js'
import { Icon, useCopyFeedback } from './ui.js'

function IssueNotice(props) {
  const issue = props.issue && props.issue.kind ? props.issue : classifyWorkbenchIssue(props.error, props.options || {})
  const compact = !!props.compact
  const feedback = useCopyFeedback(1400)
  const copyId = props.copyId || 'issue'
  const primary = issue.kind === 'unconfigured' && issue.canOpenSettings && typeof props.onOpenSettings === 'function'
    ? { label: issue.actionLabel, onClick: props.onOpenSettings }
    : issue.kind === 'empty' && issue.canClearSearch && typeof props.onClearSearch === 'function'
      ? { label: issue.actionLabel, onClick: props.onClearSearch }
      : (typeof props.onRetry === 'function' ? { label: issue.actionLabel || '重试', onClick: props.onRetry } : null)
  const showDetail = !!issue.detail
  return h('div', {
    className: cx('iwb-issue', 'iwb-issue-' + issue.kind, compact && 'is-compact'),
    role: 'alert',
  }, [
    h('span', { key: 'i', className: 'iwb-issue-icon' }, h(Icon, { name: issue.kind === 'empty' ? 'search' : 'help', size: 15 })),
    h('div', { key: 'body', className: 'iwb-issue-body' }, [
      h('div', { key: 'title', className: 'iwb-issue-title' }, issue.title),
      h('div', { key: 'hint', className: 'iwb-issue-hint' }, issue.hint),
      showDetail ? h('details', { key: 'detail', className: 'iwb-issue-detail' }, [
        h('summary', { key: 's' }, '技术详情（已隐藏密钥）'),
        h('div', { key: 'tools', className: 'iwb-issue-detail-tools' }, [
          issue.requestId ? h('span', { key: 'rid', className: 'iwb-issue-rid' }, 'Request ID: ' + issue.requestId) : null,
          h('button', {
            key: 'copy', type: 'button', className: 'iwb-btn tiny',
            onClick: function () { feedback.copy(copyId, issue.copyText || issue.detail) },
          }, feedback.copied === copyId ? '已复制' : '复制技术详情'),
        ]),
        h('pre', { key: 'pre', className: 'iwb-issue-pre' }, issue.detail),
      ]) : null,
    ]),
    primary ? h('button', {
      key: 'act', type: 'button', className: 'iwb-btn small',
      onClick: primary.onClick,
    }, primary.label) : null,
  ])
}

export { IssueNotice }
