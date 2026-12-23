/** 审片、跨分类选材与任务统计回归。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { clampView, compareVisibleSide, reviewSuggestionText, zoomView, planLibrarySelection, taskProgressText, taskStatusInfo, taskStatusLabel, taskSummary } from '../src/client/shared/studio-model.js'

const coat = { category: 'outfits', id: '1', cover: 'coat.png' }
const room = { category: 'scenes', id: '1', cover: 'room.jpg' }
const mode = { slots: ['character', 'outfit', 'scene', 'extra'] }

test('跨分类选材保留已有参考，按类别放入并保持显式目标的选取顺序', () => {
  const slots = { character: [{ uid: 'role:1' }] }
  const plan = planLibrarySelection([room, coat], slots, mode, 3)
  assert.equal(plan.valid, true)
  assert.equal(plan.available, 2)
  assert.equal(plan.next.scene[0].file, room.cover)
  assert.equal(plan.next.outfit[0].file, coat.cover)
  assert.deepEqual(plan.next.character, slots.character)
  const custom = planLibrarySelection([coat, room], slots, mode, 3, 'extra')
  assert.deepEqual(custom.next.extra.map(r => r.file), [coat.cover, room.cover])
  assert.deepEqual(slots, { character: [{ uid: 'role:1' }] })
})

test('超限、重复、失效封面及原图覆盖都阻止整组选材提交', () => {
  for (const [entries, target, limit] of [
    [[coat, room], '', 1], [[coat, coat], '', 2], [[{ ...room, cover: '' }], '', 2],
    [[coat], 'base', 2], [[coat], 'unknown', 2],
  ]) {
    const slots = {}
    const plan = planLibrarySelection(entries, slots, { slots: mode.slots.concat('base') }, limit, target)
    assert.equal(plan.valid, false)
    assert.ok(plan.rows.some(row => row.error))
    assert.deepEqual(slots, {})
  }
})

test('评图建议只追加勾选项，清空选择恢复完整建议，编辑可撤销', () => {
  const base = { prompt: '少女站在窗边', suggestions: ['背景过亮，降低曝光', '外套改为蓝色'], suggestedPrompt: '少女站在窗边，降低曝光，蓝色外套' }
  assert.equal(reviewSuggestionText({ ...base, picked: [0] }), '少女站在窗边\n背景过亮，降低曝光')
  assert.equal(reviewSuggestionText({ ...base, picked: [] }), base.suggestedPrompt)
  assert.equal(reviewSuggestionText({ ...base, picked: [0], edited: '手动修改' }), '手动修改')
  assert.equal(reviewSuggestionText({ ...base, picked: [0], edited: null }), '少女站在窗边\n背景过亮，降低曝光')
})

test('双图单图切换优先按住查看，松键后回到固定的 A/B', () => {
  assert.equal(compareVisibleSide(false, '', ''), 'both')
  assert.equal(compareVisibleSide(false, 'a', ''), 'a')
  assert.equal(compareVisibleSide(false, 'a', 'b'), 'b')
  assert.equal(compareVisibleSide(false, 'b', 'a'), 'a')
  assert.equal(compareVisibleSide(true, 'a', 'b'), 'both')
})

test('对比缩放保留鼠标锚点并限制拖动范围，复位清除偏移', () => {
  const base = clampView(1, 0, 0)
  const zoomed = zoomView(base, 2, .25, -.125)
  assert.deepEqual(zoomed, { scale: 2, x: -.25, y: .125 })
  assert.deepEqual(clampView(2, 10, -8), { scale: 2, x: .5, y: -.5 })
  assert.deepEqual(zoomView(zoomed, .5), base)
  assert.equal(zoomView(zoomed, 20).scale, 8)
})

test('跨入口任务状态区分排队、生成、保存、完成、失败与取消', () => {
  assert.equal(taskStatusInfo({ status: 'running', stage: '排队中（共 2 张）' }).label, '排队中')
  assert.equal(taskStatusInfo({ status: 'running', stage: '生成中（第 1 / 2 张）' }).label, '生成中')
  assert.equal(taskStatusInfo({ status: 'running', stage: '保存结果…' }).label, '保存中')
  assert.equal(taskStatusInfo({ status: 'submitting', stage: '提交任务…' }).label, '提交中')
  assert.equal(taskStatusInfo({ status: 'done', completed: 2, failed: 1, cancelled: 1 }).label, '部分完成')
  assert.equal(taskStatusInfo({ status: 'done', completed: 2 }).label, '已完成')
  assert.equal(taskStatusInfo({ status: 'failed' }).label, '失败')
  assert.equal(taskStatusInfo({ status: 'cancelled' }).label, '已取消')
  assert.equal(taskStatusLabel('running'), '生成中')
  assert.equal(taskStatusLabel('cancelled'), '已取消')
  assert.equal(taskProgressText({ count: 4, completed: 2, failed: 1, cancelled: 1 }), '已完成 4 / 4 张')
})

test('任务仅重试有历史的失败项，取消与失败分开，费用不猜测', () => {
  const job = { count: 4, completed: 2, cancelled: 1, failed: 1,
    items: ['done', 'done', 'cancelled', 'failed'].map((status, i) => ({ status, historyId: String(i) })) }
  const records = new Map()
  assert.equal(taskSummary(job, records).amount, '')
  for (const id of ['0', '1']) records.set(id, { costKnown: true, costCurrency: 'CNY', cost: .2 })
  const result = taskSummary(job, records)
  assert.equal(result.amount, '0.40 CNY')
  assert.equal(result.processed, 4)
  assert.deepEqual(result.retries, [job.items[3]])
  records.get('1').costCurrency = 'USD'
  assert.equal(taskSummary(job, records).amount, '')
})
