// 候选结果与定稿卡片共用的「更多」操作菜单：继续修改、设为镜头参考、设为角色参考/基准，可选存素材。
import { h } from '../shared/react.js'

function ResultActionMenu(props) {
  const record = props.record || null
  const blocked = !!props.disabled || !record
  const isFinal = props.kind === 'final'
  const subject = isFinal ? '定稿' : '结果'
  const contextLabel = props.contextLabel ? '：' + String(props.contextLabel) : ''
  const summaryLabel = (isFinal ? '更多定稿操作' : '更多结果操作') + contextLabel
  const onContinue = typeof props.onContinue === 'function' ? props.onContinue : null
  const onSetShotRef = typeof props.onSetShotRef === 'function' ? props.onSetShotRef : null
  const onRoleRef = typeof props.onRoleRef === 'function' ? props.onRoleRef : null
  const onSaveAsset = typeof props.onSaveAsset === 'function' ? props.onSaveAsset : null

  function closeMore(e) {
    try {
      const details = e && e.currentTarget && e.currentTarget.closest ? e.currentTarget.closest('details') : null
      if (details) details.open = false
    } catch (err) { /* ignore */ }
  }

  function action(key, label, title, disabled, callback) {
    return h('button', {
      key: key, type: 'button', className: 'iwb-project-menu-item', disabled: disabled,
      title: title,
      onClick: function (e) {
        closeMore(e)
        if (callback && !disabled) callback()
      },
    }, label)
  }

  return h('details', { className: 'iwb-project-more ' + (isFinal ? 'iwb-project-final-more' : 'iwb-shot-candidate-more') }, [
    h('summary', { key: 's', className: 'iwb-project-more-summary', 'aria-label': summaryLabel, title: summaryLabel }, '更多'),
    h('div', { key: 'list', className: 'iwb-project-more-list' }, [
      action('continue', '继续修改', '带入原图继续修改，生成结果回填到当前镜头候选池', blocked || !onContinue, onContinue),
      action('ref', '设为镜头参考',
        isFinal ? '把这张定稿设为镜头参考' : '把这张结果设为镜头参考（可选场景 / 姿势 / 服装等用途）',
        blocked || !onSetShotRef, onSetShotRef),
      action('role-ref', '设为角色参考', '把这张' + subject + '复制进角色参考图', blocked || !onRoleRef,
        onRoleRef ? function () { onRoleRef('ref') } : null),
      action('role-baseline', '设为角色基准', '把这张' + subject + '设为角色基准 / 主参考', blocked || !onRoleRef,
        onRoleRef ? function () { onRoleRef('baseline') } : null),
      props.includeAsset === false ? null : action('asset', '存素材', '保存到本地素材库', blocked || !onSaveAsset, onSaveAsset),
    ]),
  ])
}

export { ResultActionMenu }
