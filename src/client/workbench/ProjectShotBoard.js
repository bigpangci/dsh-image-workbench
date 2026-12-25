// 分镜镜头列表区：标头工具按钮、相邻差异提示、状态筛选与镜头卡片列表。
import { cx } from '../shared/api.js'
import { h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'

function ProjectShotBoard(props) {
  const activeShots = Array.isArray(props.activeShots) ? props.activeShots : []
  const filteredShots = Array.isArray(props.filteredShots) ? props.filteredShots : []
  const shots = Array.isArray(props.shots) ? props.shots : []
  const filterDefs = Array.isArray(props.filterDefs) ? props.filterDefs : []
  const activeDiffHints = Array.isArray(props.activeDiffHints) ? props.activeDiffHints : []
  const shotFilter = props.shotFilter || 'all'
  const batchFilter = props.batchFilter || 'all'
  const batches = Array.isArray(props.batches) ? props.batches : []
  const batchSummary = props.batchSummary && typeof props.batchSummary === 'object' ? props.batchSummary : null
  const showBatchBar = batchFilter !== 'all' && batchFilter !== 'none' && !!batchSummary && batchSummary.batchId === batchFilter
  const busy = !!props.busy
  const reviewBusy = !!props.reviewBusy
  const batchBusy = !!props.batchBusy
  const batchScope = props.batchScope || 'all'
  const batchActionLabel = batchScope === 'none' ? '批量生成未分批' : (batchScope !== 'all' ? '批量生成本批' : '批量生成待制作')
  const renderShot = typeof props.renderShot === 'function' ? props.renderShot : function () { return null }
  const call = function (name, arg) { if (typeof props[name] === 'function') props[name](arg) }
  return h('section', { className: 'iwb-project-ws-card iwb-project-ws-shots' }, [
    h('div', { key: 'head', className: 'iwb-project-ws-card-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-section-title' }, '分镜镜头（' + activeShots.length + '）'),
        h('div', { key: 'b', className: 'iwb-section-sub' }, '仅显示未定稿镜头；定稿后的结果在「定稿管理」查看。点候选图预览，下方按钮设为定稿。'),
      ]),
      h('div', { key: 'tools', className: 'iwb-row iwb-project-review-tools' }, [
        h('select', {
          key: 'batch-filter', className: 'iwb-input small iwb-project-batch-select', value: batchFilter,
          disabled: busy,
          'aria-label': '按批次筛选镜头', title: '按批次筛选镜头',
          onChange: function (e) { call('onSetBatchFilter', e.target.value) },
        }, [
          h('option', { key: 'all', value: 'all' }, '全部镜头'),
          h('option', { key: 'none', value: 'none' }, '未分批'),
          ...batches.map(function (id) {
            return h('option', { key: id, value: id }, '批次 ' + String(id).slice(-4))
          }),
        ]),
        h('button', {
          key: 'add-shot', type: 'button', className: 'iwb-btn small primary',
          disabled: busy,
          title: '填写标题与画面描述来添加一个分镜镜头',
          onClick: function () { call('onAdd') },
        }, [h(Icon, { key: 'i', name: 'plus', size: 12 }), '添加镜头']),
        h('button', {
          key: 'matrix', type: 'button', className: 'iwb-btn small',
          disabled: busy,
          title: '按角色 × 服装 × 场景 × 姿势一次铺出多个镜头；只预览与本地写入，不调用模型',
          onClick: function () { call('onOpenMatrix') },
        }, [h(Icon, { key: 'i', name: 'layers', size: 12 }), '矩阵铺镜头']),
        h('button', {
          key: 'review-view', type: 'button', className: 'iwb-btn small',
          disabled: !shots.length,
          title: '连续审片：当前镜头居中，前后定稿作为上下文；支持仅未定稿 / 仅异常与定稿并下一镜',
          onClick: function () { call('onReviewView') },
        }, [h(Icon, { key: 'i', name: 'photo', size: 12 }), '连续审片']),
        h('button', {
          key: 'audit', type: 'button', className: 'iwb-btn small',
          disabled: busy || !shots.length || props.assistAvailable === false,
          title: 'AI 分镜体检：检查重复动作 / 场景 / 构图、角色连续性、节奏与风格冲突',
          onClick: function () { call('onAudit') },
        }, [h(Icon, { key: 'i', name: 'layers', size: 12 }), 'AI 体检']),
        h('button', {
          key: 'batch', type: 'button', className: 'iwb-btn small',
          disabled: batchBusy || !!props.batchPreviewing || reviewBusy || !props.batchTargetsCount,
          title: batchScope !== 'all' && batchScope !== 'none'
            ? '按当前批次未定稿的待生成 / 失败镜头批量生成；先预览再确认'
            : '按待生成 / 失败镜头列表批量生成；先预览提示词、费用与错误，再统一确认',
          onClick: function () { call('onBatch') },
        }, batchBusy === 'preview' ? '准备中…' : (batchBusy === 'running' ? '批量生成中…' : (batchActionLabel + '（' + (props.batchTargetsCount || 0) + '）'))),
        h('button', {
          key: 'review', type: 'button', className: 'iwb-btn small',
          disabled: reviewBusy || batchBusy || !props.candidateIdsCount,
          title: '只评审未评分的可用候选图，每次最多 30 张',
          onClick: function () { call('onReviewCandidates') },
        }, reviewBusy ? '评图中…' : (props.pendingReviewCount
          ? '批量评图（' + props.candidateIdsCount + ' / ' + props.pendingReviewCount + '）'
          : '批量评图')),
        batchBusy === 'running' && props.batchProgress ? h('span', { key: 'bp', className: 'iwb-foot-hint' }, props.batchProgress) : null,
        reviewBusy || props.reviewSummary ? h('span', { key: 'state', className: 'iwb-foot-hint' }, reviewBusy ? (props.reviewStage || '批量评图中…') : props.reviewSummary) : null,
      ]),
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
    activeShots.length ? h('div', { key: 'filters', className: 'iwb-project-shot-filters', role: 'group', 'aria-label': '按镜头状态筛选' },
      filterDefs.map(function (x) {
        return h('button', {
          key: x[0], type: 'button',
          className: cx('iwb-chip', shotFilter === x[0] && 'active'),
          'aria-pressed': shotFilter === x[0],
          onClick: function () { call('onSetShotFilter', x[0]) },
        }, x[1] + ' ' + x[2])
      })) : null,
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
          : [h('div', { key: 'a' }, '还没有镜头'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击「添加镜头」可手动填写或用 AI 结合项目续写；也可用「AI 生成设定与分镜」一次生成分镜清单。')])),
  ])
}

export { ProjectShotBoard }
