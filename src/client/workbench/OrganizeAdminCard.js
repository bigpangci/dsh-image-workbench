// 设置页「自动整理记录」卡片：查看 / 撤销自动整理、重建重复索引、补齐缺失缩略图。
import { apiGet, apiPost, cx } from '../shared/api.js'
import { formatTime } from '../shared/format.js'
import { ensureHistoryThumbnail } from '../shared/organize.js'
import { h, useEffect, useState } from '../shared/react.js'
import { Icon } from '../shared/ui.js'

function opSummary(op) {
  const parts = []
  const before = op && op.before ? op.before : {}
  const after = op && op.after ? op.after : {}
  if ((before.favorite === true) !== (after.favorite === true)) parts.push(after.favorite ? '自动收藏' : '取消收藏')
  const addedTags = Array.isArray(after.tags) ? after.tags.filter((t) => !(Array.isArray(before.tags) && before.tags.includes(t))) : []
  if (addedTags.length) parts.push('标签 ' + addedTags.slice(0, 4).join('/'))
  if (op && op.library) parts.push('归档素材库 ' + op.library.category)
  if (op && op.project) parts.push('回填项目镜头')
  if (op && op.after && op.after.org && op.after.org.autoFinal) parts.push('自动定稿')
  if (op && op.after && op.after.org && op.after.org.duplicateKind) parts.push('重复标记 ' + op.after.org.duplicateKind)
  return parts.length ? parts.join(' · ') : '整理元数据'
}

function OrganizeAdminCard() {
  const [ops, setOps] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function loadOps() {
    setLoading(true)
    setError('')
    return apiGet('/organize/ops?limit=20').then(function (r) {
      setOps(r && Array.isArray(r.items) ? r.items : [])
    }).catch(function (e) {
      setError('读取自动整理记录失败：' + String((e && e.message) || e))
    }).finally(function () { setLoading(false) })
  }

  useEffect(function () { loadOps() }, [])

  async function undoOp(op) {
    if (!op || !op.id || op.undoneAt || busy) return
    setBusy(op.id)
    setError('')
    setMessage('')
    try {
      const r = await apiPost('/organize/ops/' + encodeURIComponent(op.id) + '/undo', {})
      const warnings = Array.isArray(r && r.warnings) ? r.warnings : []
      setMessage('已撤销自动整理' + (warnings.length ? '；提示：' + warnings.join('；') : ''))
      await loadOps()
    } catch (e) {
      setError('撤销失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function reorganizeExisting() {
    if (busy) return
    setBusy('reorganize')
    setError('')
    setMessage('')
    try {
      const r = await apiPost('/organize/reorganize', { limit: 200 })
      const parts = [
        '扫描 ' + (r.scanned || 0) + ' 条',
        '更新 ' + (r.updated || 0) + ' 条',
        '写入整理记录 ' + (r.ops || 0) + ' 条',
      ]
      if (r.projectUpdated) parts.push('回填项目镜头 ' + r.projectUpdated + ' 条')
      if (r.libraryArchived) parts.push('归档素材 ' + r.libraryArchived + ' 条')
      if (r.skipped) parts.push('已整理跳过 ' + r.skipped + ' 条')
      if (r.failed) parts.push('失败 ' + r.failed + ' 条')
      setMessage('已有结果整理完成：' + parts.join('，') + (Array.isArray(r.warnings) && r.warnings.length ? '；提示：' + r.warnings.slice(0, 3).join('；') : ''))
      await loadOps()
    } catch (e) {
      setError('重新整理已有结果失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function reindex() {
    if (busy) return
    setBusy('reindex')
    setError('')
    setMessage('')
    try {
      const r = await apiPost('/organize/reindex', {})
      setMessage('重复索引已重建：扫描 ' + (r.scanned || 0) + ' 条，更新 ' + (r.updated || 0) + ' 条，发现重复 ' + (r.duplicates || 0) + ' 条')
    } catch (e) {
      setError('重建重复索引失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  async function fillThumbs() {
    if (busy) return
    setBusy('thumbs')
    setError('')
    setMessage('')
    try {
      const r = await apiGet('/history?limit=200')
      const items = r && Array.isArray(r.items) ? r.items : []
      const missing = items.filter(function (rec) { return rec && rec.status === 'done' && rec.files && rec.files[0] && !(rec.org && rec.org.thumb) }).slice(0, 100)
      if (!missing.length) { setMessage('没有缺失缩略图的历史结果'); return }
      let done = 0
      let failed = 0
      for (const rec of missing) {
        const out = await ensureHistoryThumbnail(rec, { force: true })
        if (out && out.ok) done++
        else failed++
      }
      setMessage('缩略图补齐完成：成功 ' + done + ' 张' + (failed ? '，失败 ' + failed + ' 张' : ''))
    } catch (e) {
      setError('补齐缩略图失败：' + String((e && e.message) || e))
    } finally { setBusy('') }
  }

  return h('section', { key: 'organize-admin', className: 'iwb-settings-card' }, [
    h('div', { key: 'h', className: 'iwb-settings-card-head' }, [
      h('div', { key: 't', className: 'iwb-settings-card-title' }, [h(Icon, { key: 'i', name: 'tasks', size: 15 }), '自动整理记录与维护']),
      h('span', { key: 's', className: 'iwb-settings-card-sub' }, '最近 20 条'),
    ]),
    h('div', { key: 'body', className: 'iwb-settings-card-body' }, [
      message ? h('div', { key: 'msg', className: 'iwb-settings-msg ok' }, message) : null,
      error ? h('div', { key: 'err', className: 'iwb-settings-msg bad' }, error) : null,
      h('div', { key: 'acts', className: 'iwb-settings-actions' }, [
        h('button', { key: 'reorganize', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: reorganizeExisting }, busy === 'reorganize' ? '整理中…' : '重新整理已有结果'),
        h('button', { key: 'reindex', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: reindex }, busy === 'reindex' ? '重建中…' : '重建重复索引'),
        h('button', { key: 'thumbs', type: 'button', className: 'iwb-btn small', disabled: !!busy, onClick: fillThumbs }, busy === 'thumbs' ? '补齐中…' : '补齐缺失缩略图'),
        h('button', { key: 'refresh', type: 'button', className: 'iwb-btn small', disabled: !!busy || loading, onClick: loadOps }, loading ? '读取中…' : '刷新记录'),
      ]),
      loading && !ops.length ? h('div', { key: 'loading', className: 'iwb-settings-hint' }, '读取自动整理记录…')
        : ops.length ? h('div', { key: 'ops', className: 'iwb-organize-ops-list' }, ops.map(function (op) {
          const undone = !!op.undoneAt
          return h('div', { key: op.id, className: cx('iwb-organize-op-row', undone && 'is-undone') }, [
            h('div', { key: 'main', className: 'iwb-organize-op-main' }, [
              h('span', { key: 'summary', className: 'iwb-organize-op-summary' }, opSummary(op)),
              h('span', { key: 'meta', className: 'iwb-organize-op-meta' }, [
                formatTime(op.createdAt),
                op.historyId || '',
                op.trigger ? '触发：' + op.trigger : '',
                undone ? '已撤销' : '',
              ].filter(Boolean).join(' · ')),
            ]),
            !undone ? h('button', {
              key: 'undo', type: 'button', className: 'iwb-btn small', disabled: !!busy,
              onClick: function () { undoOp(op) },
            }, busy === op.id ? '撤销中…' : '撤销') : null,
          ])
        })) : h('div', { key: 'empty', className: 'iwb-settings-hint' }, '还没有自动整理记录；在设置页开启「自动整理与归档」并生成图片后会在这里出现。'),
    ]),
  ])
}

export { OrganizeAdminCard }
