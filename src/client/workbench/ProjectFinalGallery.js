// 项目定稿管理：已定稿镜头网格、预览/下载/存素材/取消定稿与导出定稿清单。
import { cx } from '../shared/api.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'
import { shotReviewScore } from '../shared/project-model.js'
import { h } from '../shared/react.js'
import { Icon, Img } from '../shared/ui.js'
import { ResultActionMenu } from './ResultActionMenu.js'

function ProjectFinalGallery(props) {
  const finalizedShots = Array.isArray(props.finalizedShots) ? props.finalizedShots : []
  const shots = Array.isArray(props.shots) ? props.shots : []
  const records = props.records && typeof props.records === 'object' ? props.records : {}
  const finalGalleryItems = Array.isArray(props.finalGalleryItems) ? props.finalGalleryItems : []
  const stageCounts = props.stageCounts || {}
  const busy = props.busy || ''
  const openingOf = function (shot, hid, caption) {
    if (!hid) return
    if (typeof props.onOpenGallery === 'function') props.onOpenGallery(finalGalleryItems, finalizedShots.indexOf(shot))
    else if (typeof props.onOpenImage === 'function') props.onOpenImage(historyImagePath(hid, 0), caption)
  }
  return h('section', { className: 'iwb-project-ws-card iwb-project-final' }, [
    h('div', { key: 'head', className: 'iwb-project-ws-card-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-section-title' }, '定稿管理'),
        h('div', { key: 'b', className: 'iwb-section-sub' }, '已定稿 ' + finalizedShots.length + ' 个镜头 · 待定稿 ' + (stageCounts.review || 0) + ' 个；取消定稿后镜头会回到「分镜制作 / 待审片」。'),
      ]),
      h('div', { key: 'head-acts', className: 'iwb-row iwb-project-final-head-acts' }, [
        h('button', {
          key: 'story', type: 'button', className: 'iwb-btn small',
          disabled: typeof props.onOpenStoryViewer !== 'function',
          title: '全屏一页一镜，按镜头顺序只读翻看定稿',
          onClick: function () { if (typeof props.onOpenStoryViewer === 'function') props.onOpenStoryViewer() },
        }, [h(Icon, { key: 'i', name: 'eye', size: 13 }), '一页一镜']),
        h('button', {
          key: 'zip', type: 'button', className: 'iwb-btn small',
          disabled: !!props.exportZipBusy || typeof props.onExportFinalsZip !== 'function',
          title: '按镜头顺序导出定稿图片 zip（01-标题.png + manifest.json）',
          onClick: function () { if (typeof props.onExportFinalsZip === 'function') props.onExportFinalsZip() },
        }, [h(Icon, { key: 'i', name: 'download', size: 13 }), props.exportZipBusy ? '准备中…' : '按顺序导出']),
        h('button', {
          key: 'export', type: 'button', className: 'iwb-btn small',
          disabled: !finalizedShots.length || typeof props.onExport !== 'function',
          title: '导出当前项目的定稿镜头清单（Markdown）',
          onClick: function () { if (typeof props.onExport === 'function') props.onExport() },
        }, '导出定稿清单'),
      ]),
    ]),
    finalizedShots.length ? h('div', { key: 'grid', className: 'iwb-project-final-grid' }, finalizedShots.map(function (shot) {
      const hid = shot.finalHistoryId || ''
      const rec = hid ? records[hid] || null : null
      const score = shotReviewScore(rec)
      const tone = score === null ? '' : (score >= 85 ? 'good' : score >= 70 ? 'warn' : 'bad')
      const shotIndex = shots.findIndex(function (item) { return item.id === shot.id })
      const title = shot.title || '未命名镜头'
      const caption = title + ' · 定稿'
      const saveRecord = rec || { id: hid, files: [''], prompt: shot.prompt || shot.description || '' }
      const opening = function () { openingOf(shot, hid, caption) }
      return h('article', { key: shot.id || hid, className: 'iwb-project-final-card' }, [
        h('button', {
          key: 'img', type: 'button', className: 'iwb-project-final-img',
          title: '查看大图', disabled: !props.onOpenImage || !hid, onClick: opening,
        }, [
          h(Img, { key: 'im', path: historyImagePath(hid, 0), alt: title }),
          score !== null ? h('span', { key: 'score', className: cx('iwb-project-final-score', tone) }, '评图 ' + score) : null,
          h('span', { key: 'badge', className: 'iwb-project-final-badge' }, '已定稿'),
        ]),
        h('div', { key: 'title', className: 'iwb-project-final-title', title: title }, (shotIndex >= 0 ? String(shotIndex + 1).padStart(2, '0') + ' ' : '') + title),
        h('div', { key: 'meta', className: 'iwb-project-final-meta' }, [
          score !== null ? '评图 ' + score + ' 分' : '未评图',
          shot.updatedAt ? '定稿 ' + formatTime(shot.updatedAt) : '',
        ].filter(Boolean).join(' · ')),
        h('div', { key: 'acts', className: 'iwb-project-final-actions' }, [
          h('button', { key: 'view', type: 'button', className: 'iwb-btn small', disabled: !props.onOpenImage || !hid, onClick: opening }, '预览'),
          h('button', {
            key: 'download', type: 'button', className: 'iwb-btn small',
            disabled: !rec || !props.onDownloadHistory, title: '下载定稿图片',
            onClick: function () { if (props.onDownloadHistory && rec) props.onDownloadHistory(rec) },
          }, '下载'),
          h('button', {
            key: 'asset', type: 'button', className: 'iwb-btn small',
            disabled: !props.onSaveAsset, title: '保存到本地素材库',
            onClick: function () { if (props.onSaveAsset) props.onSaveAsset(saveRecord) },
          }, '存素材'),
          h(ResultActionMenu, {
            key: 'more', kind: 'final', record: rec, includeAsset: false,
            onContinue: typeof props.onContinue === 'function' ? function () { props.onContinue(shot, rec) } : null,
            onSetShotRef: typeof props.onSetShotRef === 'function' ? function () { props.onSetShotRef(shot, rec) } : null,
            onRoleRef: typeof props.onRoleRef === 'function' ? function (mode) { props.onRoleRef(shot, rec, mode) } : null,
          }),
          h('button', {
            key: 'unfinal', type: 'button', className: 'iwb-btn small danger',
            disabled: !!busy || !hid,
            onClick: function () { if (typeof props.onToggleFinal === 'function') props.onToggleFinal(shot, hid) },
          }, busy === 'shot:' + shot.id ? '处理中…' : '取消定稿'),
        ]),
      ])
    })) : h('div', { key: 'empty', className: 'iwb-empty', style: { padding: '22px 10px' } }, [
      h(Icon, { key: 'i', name: 'image', size: 26 }),
      h('div', { key: 'a' }, '还没有定稿镜头'),
      h('div', { key: 'b', className: 'iwb-empty-sub' }, '在「分镜制作」里选择候选结果并点击「设为定稿」后，会集中出现在这里。'),
    ]),
  ])
}

export { ProjectFinalGallery }
