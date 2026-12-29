// 角色库内的节点渲染片段：版本记录与删除。主视图在 RoleWorkspaceMainView.js。
import { normalizeLocksClient, roleRefUseContainClient, roleRefsByOrigin, roleVersionCompare } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { formatTime } from '../shared/format.js'
import { roleRefPath } from '../shared/paths.js'
import { h } from '../shared/react.js'
import { Img } from '../shared/ui.js'
import { roleSectionTitle } from './role-help.js'

function renderVersionsNode(v) {
  const { compareVersion, creating, latestVersion, rollback, selectedRole, selectVersion, setCompare, versionDetail, versionDetailBusy, versionDetailError, versionSelected } = v
  if (creating || !selectedRole) return null
  const locked = selectedRole.status === '已锁定'
  const versions = (selectedRole.versions || []).slice().reverse()
  const activeVersion = versionSelected || latestVersion
  const isCurrent = activeVersion === latestVersion
  const snapshot = isCurrent ? selectedRole : versionDetail
  const meta = versions.find(function (x) { return x.version === activeVersion }) || {}
  const groups = snapshot ? roleRefsByOrigin(snapshot) : { uploads: [], assets: [] }
  const fixedCount = snapshot ? normalizeLocksClient(snapshot.locks).length : 0
  const compareSummary = snapshot && !isCurrent ? roleVersionCompare(snapshot, selectedRole) : null
  const diffRows = compareSummary ? compareSummary.rows : []
  const images = snapshot && Array.isArray(snapshot.refs) ? snapshot.refs : []
  return h('div', { key: 'versions', className: 'iwb-role-section iwb-role-versions' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('版本记录', 'versions'),
        h('span', { key: 'c', className: 'iwb-role-count-pill' }, selectedRole.versions.length + ' 个版本'),
        h('span', { key: 's', className: 'iwb-section-sub' }, '当前 ' + latestVersion),
      ]),
    ]),
    h('div', { key: 'split', className: 'iwb-role-versions-split' }, [
      h('div', { key: 'timeline', className: 'iwb-version-timeline' }, versions.map(function (item) {
        const on = item.version === activeVersion
        const current = item.version === latestVersion
        return h('button', {
          key: item.version, type: 'button', className: cx('iwb-version-item', on && 'active', current && 'current'),
          'aria-pressed': on,
          onClick: function () { selectVersion(item.version) },
        }, [
          h('span', { key: 'v', className: 'iwb-version-item-tag' }, item.version),
          current ? h('span', { key: 'cur', className: 'iwb-pill ok iwb-version-item-cur' }, '当前') : null,
          h('span', { key: 'n', className: 'iwb-version-item-note' }, item.note || '保存修改'),
          h('span', { key: 't', className: 'iwb-version-item-time' }, formatTime(item.time)),
        ])
      })),
      h('div', { key: 'detail', className: 'iwb-version-detail' }, [
        h('div', { key: 'head', className: 'iwb-version-detail-head' }, [
          h('div', { key: 'a', className: 'iwb-version-detail-title' }, activeVersion + (isCurrent ? ' · 当前版本' : '') + (meta.note ? ' · ' + meta.note : '')),
          h('div', { key: 'b', className: 'iwb-version-time' }, meta.time ? '保存时间 ' + formatTime(meta.time) : ''),
        ]),
        versionDetailBusy
          ? h('div', { key: 'loading', className: 'iwb-version-detail-loading' }, [
            h('span', { key: 's', className: 'iwb-spinner' }),
            h('span', { key: 't' }, '加载版本快照…'),
          ])
          : versionDetailError
            ? h('div', { key: 'err', className: 'iwb-live-err' }, versionDetailError)
            : snapshot
              ? [
                h('div', { key: 'summary', className: 'iwb-version-summary' }, '原始参考图 ' + groups.uploads.length + ' · 角色资产 ' + groups.assets.length + ' · 固定字段 ' + fixedCount + ' 个'),
                images.length
                  ? h('div', { key: 'imgs', className: 'iwb-version-thumbs' }, images.slice(0, 8).map(function (ref) {
                    const path = roleRefPath(selectedRole.id, ref.id)
                    const contain = roleRefUseContainClient(ref)
                    return h('div', { key: ref.id, className: 'iwb-version-thumb' }, [
                      h('div', { key: 'im', className: cx('iwb-version-thumb-img', contain && 'contain') },
                        h(Img, { path: path, alt: ref.label || '', onClick: function () { v.onOpenImage(path, selectedRole.name + ' · ' + (ref.label || '')) } })),
                      h('span', { key: 'l', className: 'iwb-version-thumb-label' }, ref.label || ref.refRole || '图片'),
                    ])
                  }))
                  : null,
                !isCurrent ? h('div', { key: 'diff', className: 'iwb-version-diff' }, [
                  h('span', { key: 'l', className: 'iwb-version-diff-label' }, '与当前版本差异'),
                  diffRows.length
                    ? h('div', { key: 'v', className: 'iwb-version-diff-value' }, diffRows.map(function (r) { return r.label }).join('、'))
                    : h('div', { key: 'v', className: 'iwb-foot-hint' }, '与当前版本没有差异'),
                ]) : null,
                h('div', { key: 'acts', className: 'iwb-version-detail-actions' }, [
                  !isCurrent ? h('button', {
                    key: 'compare', type: 'button', className: 'iwb-btn small',
                    onClick: function () {
                      if (snapshot) setCompare({ version: activeVersion, snapshot: snapshot })
                      else compareVersion(activeVersion)
                    },
                  }, '对比当前') : null,
                  !isCurrent ? h('button', {
                    key: 'rollback', type: 'button', className: 'iwb-btn small primary',
                    disabled: locked, title: locked ? '角色已锁定，解锁后才能回滚' : '回滚前会显示将恢复的字段与引用影响，并生成新版本快照',
                    onClick: function () { rollback(activeVersion, { impact: diffRows.map(function (r) { return r.label }), added: compareSummary ? compareSummary.added : [], removed: compareSummary ? compareSummary.removed : [] }) },
                  }, '回滚到此版本') : null,
                  isCurrent ? h('span', { key: 'cur', className: 'iwb-foot-hint' }, '当前正在使用这个版本') : null,
                  locked ? h('span', { key: 'locked-hint', className: 'iwb-foot-hint iwb-version-locked-hint', title: '角色已锁定：解锁后才能回滚；旧版本仍可查看与对比' }, '角色已锁定，解锁后可回滚') : null,
                ]),
              ]
              : h('div', { key: 'idle', className: 'iwb-foot-hint' }, '选择左侧版本查看快照'),
      ]),
    ]),
  ])
}

function renderDangerNode(v) {
  const { creating, deleteArmed, removeSelectedRole, saving, selectedRole, setDeleteArmed } = v
  return !creating && selectedRole ? h('div', { key: 'danger', className: 'iwb-role-danger' }, [
      h('button', {
        key: 'del', type: 'button', className: cx('iwb-btn small', deleteArmed ? 'danger confirm' : 'danger'), disabled: saving,
        onClick: removeSelectedRole,
      }, deleteArmed ? '确认删除' : '删除角色'),
      deleteArmed ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: saving, onClick: function () { setDeleteArmed(false) } }, '取消') : null,
      h('span', { key: 'hint', className: 'iwb-foot-hint', title: '删除后会移入回收站，可在左侧「回收站」恢复' }, '移入回收站，可恢复'),
    ]) : null
}

export { renderVersionsNode, renderDangerNode }
