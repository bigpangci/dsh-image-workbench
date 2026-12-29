// 分镜镜头列表区：标头工具按钮、相邻差异提示、状态筛选与镜头卡片列表。
import { cx } from '../shared/api.js'
import { h } from '../shared/react.js'
import { Icon, SearchInput } from '../shared/ui.js'

/** 按镜头进度显示制作操作，辅助检查收进镜头工具。 */
function shotToolbar(props, hasShots) {
  const { busy, batchBusy, reviewBusy } = props
  const canGenerate = props.batchTargetsCount > 0 || !!batchBusy
  const canRate = props.candidateIdsCount > 0 || reviewBusy
  const batchFilter = props.batchFilter || 'all'
  const batches = Array.isArray(props.batches) ? props.batches : []
  const batchScope = props.batchScope || 'all'
  const batchActionLabel = batchScope === 'none' ? '批量生成未分批' : (batchScope !== 'all' ? '批量生成本批' : '')
  const batchLabel = batchBusy === 'preview' ? '准备中…'
    : (batchBusy === 'running' ? '批量生成中…'
      : (batchScope !== 'all' ? batchActionLabel + '（' + (props.batchTargetsCount || 0) + '）' : '生成候选图（' + (props.batchTargetsCount || 0) + ' 镜）'))
  function button(key, label, onClick, disabled, primary = false) {
    return h('button', {
      key, type: 'button', className: cx('iwb-btn small', primary && 'primary'), disabled: !!disabled, onClick,
    }, label)
  }
  const draft = button('draft', '起草分镜', props.onDraft, busy || props.assistAvailable === false, !hasShots)
  const audit = button('audit', '检查分镜连续性', props.onAudit, busy || props.assistAvailable === false)
  const rate = button('rate', reviewBusy ? '评图中…' : 'AI 辅助评图（' + props.candidateIdsCount + '）', props.onReviewCandidates, reviewBusy || batchBusy)
  return h('div', { key: 'tools', className: 'iwb-row iwb-project-review-tools' }, [
    h('select', {
      key: 'batch-filter', className: 'iwb-input small iwb-project-batch-select', value: batchFilter,
      disabled: !!busy,
      'aria-label': '按批次筛选镜头', title: '按批次筛选镜头',
      onChange: function (e) { if (typeof props.onSetBatchFilter === 'function') props.onSetBatchFilter(e.target.value) },
    }, [
      h('option', { key: 'all', value: 'all' }, '全部镜头'),
      h('option', { key: 'none', value: 'none' }, '未分批'),
      ...batches.map(function (id) {
        return h('option', { key: id, value: id }, '批次 ' + String(id).slice(-4))
      }),
    ]),
    props.hasCandidates ? button('review', '审片并定稿', props.onReviewView, false, true)
      : (hasShots ? button('review-view', '连续审片', props.onReviewView, false) : null),
    canGenerate ? button('batch', batchLabel, props.onBatch, batchBusy || props.batchPreviewing || reviewBusy, !props.hasCandidates) : null,
    !hasShots ? draft : null,
    button('add', '添加镜头', props.onAdd, busy),
    hasShots ? button('matrix', '矩阵铺镜头', props.onOpenMatrix, busy) : null,
    hasShots ? h('details', { key: 'menu', className: 'iwb-project-menu' }, [
      h('summary', { key: 'summary', className: 'iwb-project-menu-summary' }, '镜头工具'),
      h('div', { key: 'items', className: 'iwb-project-menu-list', onClick: function (event) {
        if (event.target.closest('button')) event.currentTarget.parentElement.open = false
      } }, [draft, audit, canRate ? rate : null]),
    ]) : null,
    batchBusy === 'running' && props.batchProgress ? h('span', { key: 'progress', className: 'iwb-foot-hint', role: 'status' }, props.batchProgress) : null,
    reviewBusy || props.reviewSummary ? h('span', { key: 'review-state', className: 'iwb-foot-hint', role: 'status' }, reviewBusy ? (props.reviewStage || '批量评图中…') : props.reviewSummary) : null,
  ])
}

function ProjectShotBoard(props) {
  const activeShots = Array.isArray(props.activeShots) ? props.activeShots : []
  const filteredShots = Array.isArray(props.filteredShots) ? props.filteredShots : []
  const shots = Array.isArray(props.shots) ? props.shots : []
  const filterDefs = Array.isArray(props.filterDefs) ? props.filterDefs : []
  const activeDiffHints = Array.isArray(props.activeDiffHints) ? props.activeDiffHints : []
  const shotFilter = props.shotFilter || 'all'
  const shotQuery = String(props.shotQuery || '')
  const batchFilter = props.batchFilter || 'all'
  const batchSummary = props.batchSummary && typeof props.batchSummary === 'object' ? props.batchSummary : null
  const showBatchBar = batchFilter !== 'all' && batchFilter !== 'none' && !!batchSummary && batchSummary.batchId === batchFilter
  const busy = !!props.busy
  const batchBusy = !!props.batchBusy
  const renderShot = typeof props.renderShot === 'function' ? props.renderShot : function () { return null }
  const call = function (name, arg) { if (typeof props[name] === 'function') props[name](arg) }
  return h('section', { className: 'iwb-project-ws-card iwb-project-ws-shots' }, [
    h('div', { key: 'head', className: 'iwb-project-ws-card-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-section-title' }, '分镜镜头（' + activeShots.length + '）'),
        h('div', { key: 'b', className: 'iwb-section-sub' }, '仅显示未定稿镜头；默认展示摘要，点「详情」逐个查看提示词、参数、候选图与分镜辅助；定稿后的结果在「定稿管理」查看。'),
      ]),
      shotToolbar(props, shots.length > 0),
    ]),
    showBatchBar ? h('div', { key: 'batch-bar', className: 'iwb-project-batch-bar' }, [
      h('span', { key: 't', className: 'iwb-project-batch-label' }, '本批：' + (batchSummary.total || 0) + ' 镜'),
      batchSummary.finalizedCount ? h('span', { key: 'f', className: 'iwb-foot-hint' }, '其中 ' + batchSummary.finalizedCount + ' 个已定稿') : null,
      h('button', {
        key: 'del', type: 'button', className: 'iwb-btn small',
        disabled: busy || batchBusy,
        title: '删除该批次的镜头条目；历史图片与历史记录保留',
        onClick: function () { call('onDeleteBatch', batchSummary.batchId) },
      }, '删除本批'),
    ]) : null,
    activeDiffHints.length ? h('div', { key: 'diff-hints', className: 'iwb-shot-diff-hints', role: 'status' }, activeDiffHints.slice(0, 6).map(function (hint) {
      return h('div', { key: hint.shotId + '|' + hint.key, className: 'iwb-shot-diff-hint' }, [
        h('span', { key: 't' }, (hint.label || '差异') + '：' + (hint.detail || '') + '（镜头 ' + String(hint.shotId).slice(-8) + '）'),
        h('button', { key: 'm', type: 'button', className: 'iwb-btn tiny', disabled: busy || batchBusy, onClick: function () { call('onMarkIntent', hint) } }, '标记为有意变化'),
      ])
    })) : null,
    activeShots.length ? h('div', { key: 'filters-row', className: 'iwb-project-shot-filter-row' }, [
      h('div', { key: 'filters', className: 'iwb-project-shot-filters', role: 'group', 'aria-label': '按镜头状态筛选' },
        filterDefs.map(function (x) {
          return h('button', {
            key: x[0], type: 'button',
            className: cx('iwb-chip', shotFilter === x[0] && 'active'),
            'aria-pressed': shotFilter === x[0],
            onClick: function () { call('onSetShotFilter', x[0]) },
          }, x[1] + ' ' + x[2])
        })),
      h(SearchInput, {
        key: 'search', className: 'iwb-project-shot-search', value: shotQuery, placeholder: '搜索镜头',
        onChange: function (e) { call('onSetShotQuery', e.target.value) },
        onClear: function () { call('onSetShotQuery', '') },
      }),
    ]) : null,
    activeShots.length
      ? (filteredShots.length
        ? h('div', { key: 'list', className: 'iwb-project-shot-board' }, filteredShots.map(function (shot) {
          return renderShot(shot, shots.findIndex(function (item) { return item.id === shot.id }))
        }))
        : h('div', { key: 'filtered-empty', className: 'iwb-empty', style: { padding: '18px 10px' } }, '当前筛选条件下没有镜头'))
      : h('div', { key: 'empty', className: 'iwb-empty', style: { padding: '18px 10px' } }, batchFilter !== 'all'
        ? [h('div', { key: 'a' }, '当前批次没有可显示的镜头'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '切换为「全部镜头」查看其它批次，或继续添加新镜头。')]
        : (shots.length
          ? [h('div', { key: 'a' }, '所有镜头都已定稿'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '可在「定稿管理」查看或取消定稿；也可以继续添加新镜头。')]
          : [h('div', { key: 'a' }, '还没有镜头'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '用「起草分镜」根据项目目标生成草案，或点「添加镜头」逐镜填写。')])),
  ])
}

export { ProjectShotBoard }
