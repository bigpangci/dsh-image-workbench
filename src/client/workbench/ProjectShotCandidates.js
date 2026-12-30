// 分镜镜头的候选结果区：缩略图网格、评分/定稿徽标、设为定稿与 A/B 对比选择。
import { cx } from '../shared/api.js'
import { historyImagePath } from '../shared/paths.js'
import { shotReviewScore } from '../shared/project-model.js'
import { h } from '../shared/react.js'
import { Img } from '../shared/ui.js'
import { ResultActionMenu } from './ResultActionMenu.js'

function ProjectShotCandidates(props) {
  const shot = props.shot && typeof props.shot === 'object' ? props.shot : {}
  const candidates = Array.isArray(props.candidates) ? props.candidates : []
  const records = props.records && typeof props.records === 'object' ? props.records : {}
  const candidateGallery = Array.isArray(props.candidateGallery) ? props.candidateGallery : []
  const shotBusy = !!props.shotBusy
  const compareA = props.compareA || null
  const compareB = props.compareB || null
  const title = shot.title || '未命名镜头'
  if (!candidates.length) {
    return h('div', { className: 'iwb-foot-hint iwb-shot-empty' }, '还没有生成结果；点「生成」或「载入工作台」后会自动回填到这里。')
  }
  return h('div', { className: 'iwb-shot-candidates' }, [
    h('span', { key: 'l', className: 'iwb-shot-candidates-label' }, candidates.length > 1 ? '候选结果 · 点图预览大图 · 下方「设为定稿」· 右侧「比」选 A/B' : '候选结果 · 点图预览大图 · 下方「设为定稿」'),
    h('div', { key: 'grid', className: 'iwb-shot-candidate-grid' }, candidates.map(function (hid, idx) {
      const isFinal = shot.finalHistoryId === hid
      const rec = records[hid] || null
      const overall = shotReviewScore(rec)
      const tone = overall === null ? '' : (overall >= 85 ? 'good' : overall >= 70 ? 'warn' : 'bad')
      const previewTitle = '点击预览大图' + (overall !== null ? ' · AI 评图 ' + overall + ' 分' : '') + (isFinal ? ' · 当前定稿' : '')
      const candidateLabel = '候选 ' + (idx + 1)
      const compareRec = rec || { id: hid, files: [''], prompt: shot.prompt || shot.description || '', aspect: shot.aspect || '', resolution: shot.resolution || '', model: '' }
      const compareRole = compareA && compareA.id === hid ? 'A' : (compareB && compareB.id === hid ? 'B' : '')
      return h('div', { key: hid, className: 'iwb-shot-candidate-card', role: 'group', 'aria-label': candidateLabel + (isFinal ? '（已定稿）' : '') }, [
        h('button', {
          key: 'pick', type: 'button',
          className: cx('iwb-shot-candidate', isFinal && 'is-final'),
          disabled: shotBusy,
          title: previewTitle,
          'aria-label': '预览' + candidateLabel + (isFinal ? '（已定稿）' : '') + '大图',
          onClick: function () {
            const ci = candidates.indexOf(hid)
            if (typeof props.onOpenGallery === 'function') props.onOpenGallery(candidateGallery, ci >= 0 ? ci : 0)
            else if (typeof props.onOpenImage === 'function') props.onOpenImage(historyImagePath(hid, 0), title + ' · 候选结果')
          },
        }, [
          h(Img, { key: 'im', path: historyImagePath(hid, 0), alt: '候选结果' }),
          overall !== null ? h('span', { key: 'score', className: cx('iwb-shot-candidate-score', tone) }, String(overall)) : null,
          isFinal ? h('span', { key: 'badge', className: 'iwb-shot-candidate-badge' }, '已定稿') : null,
        ]),
        h('div', { key: 'ops', className: 'iwb-shot-candidate-row' }, [
          h('button', {
            key: 'final', type: 'button',
            className: cx('iwb-shot-final-btn', isFinal && 'is-final'),
            disabled: shotBusy,
            'aria-pressed': isFinal ? 'true' : 'false',
            'aria-label': (isFinal ? '取消定稿：' : '设为定稿：') + candidateLabel,
            title: isFinal ? '点击取消定稿' : '设为该镜头定稿',
            onClick: function (e) {
              e.stopPropagation()
              if (typeof props.onToggleFinal === 'function') props.onToggleFinal(shot, hid)
            },
          }, isFinal ? '已定稿 ✓' : '设为定稿'),
          h('button', {
            key: 'cmp', type: 'button',
            className: cx('iwb-shot-compare-btn', compareRole === 'A' && 'is-a', compareRole === 'B' && 'is-b'),
            disabled: shotBusy,
            'aria-pressed': compareRole ? 'true' : 'false',
            'aria-label': compareRole ? ('取消 A/B 对比：' + candidateLabel + ' 当前为 ' + compareRole) : ('加入 A/B 对比：' + candidateLabel),
            title: compareRole ? '点击取消对比选择' : '加入 A/B 对比',
            onClick: function (e) {
              e.stopPropagation()
              if (compareRole) {
                if (compareRole === 'A') { if (typeof props.onSetCompareA === 'function') props.onSetCompareA(null) }
                else if (typeof props.onSetCompareB === 'function') props.onSetCompareB(null)
                return
              }
              if (!compareA) { if (typeof props.onSetCompareA === 'function') props.onSetCompareA(compareRec); return }
              if (!compareB) { if (typeof props.onSetCompareB === 'function') props.onSetCompareB(compareRec); return }
              if (typeof props.onSetCompareA === 'function') props.onSetCompareA(compareRec)
              if (typeof props.onSetCompareB === 'function') props.onSetCompareB(null)
            },
          }, compareRole || '比'),
          h(ResultActionMenu, {
            key: 'more', kind: 'result', record: rec, disabled: shotBusy, contextLabel: candidateLabel,
            onContinue: typeof props.onContinue === 'function' ? function () { props.onContinue(shot, rec) } : null,
            onSetShotRef: typeof props.onSetShotRef === 'function' ? function () { props.onSetShotRef(shot, rec) } : null,
            onRoleRef: typeof props.onRoleRef === 'function' ? function (mode) { props.onRoleRef(shot, rec, mode) } : null,
            onSaveAsset: typeof props.onSaveAsset === 'function' ? function () { props.onSaveAsset(rec) } : null,
          }),
        ]),
      ])
    })),
  ])
}

export { ProjectShotCandidates }
