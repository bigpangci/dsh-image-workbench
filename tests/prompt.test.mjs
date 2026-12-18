import test from 'node:test'
import assert from 'node:assert/strict'

import { MODE_ORDER, buildPrompts, flattenRefs, isSelectableMode, validateMode } from '../lib/prompt.js'

test('validateMode enforces required and requiredAny slots', () => {
  const edit = validateMode('edit', { base: [] })
  assert.equal(edit.ok, false)
  assert.ok(edit.errors.some((e) => e.includes('原图')))

  const wardrobe = validateMode('wardrobe', { base: [{ label: 'a' }], outfit: [] })
  assert.equal(wardrobe.ok, false)
  assert.ok(wardrobe.errors.some((e) => e.includes('服饰')))

  // 旧版设定图模式仍可校验以支持旧历史重试，但不再属于新入口可选模式。
  const sheet = validateMode('sheet', { character: [{ label: 'x' }] })
  assert.equal(sheet.ok, true)
  assert.equal(MODE_ORDER.includes('sheet'), false)
  assert.equal(isSelectableMode('sheet'), false)
  assert.equal(isSelectableMode('free'), true)
  assert.equal(isSelectableMode('style'), true)

  const free = validateMode('free', {})
  assert.equal(free.ok, true)
})

test('validateMode rejects more than max refs and multiple base images', () => {
  const refs = Array.from({ length: 11 }, (_, i) => ({ label: `r${i}` }))
  const over = validateMode('free', { character: refs }, 10)
  assert.equal(over.ok, false)
  assert.ok(over.errors.some((e) => e.includes('超过')))
  const base = validateMode('edit', { base: [{}, {}] })
  assert.equal(base.ok, false)
  assert.ok(base.errors.some((e) => e.includes('只能放 1 张')))
})

test('buildPrompts: full prompt includes aspect/style/refs; compact respects maxChars', () => {
  const refs = [
    { role: 'base', label: '原图', description: '一个站在窗边的蓝发少女，穿着米白色针织毛衣和浅灰短裤，午后阳光从窗帘缝隙照进来，画面温暖柔和' },
    { role: 'outfit', label: 'JK 短裙', description: '深蓝色水手服上衣与格纹百褶短裙，白色过膝袜，学院风格' },
  ]
  const out = buildPrompts({
    mode: 'wardrobe',
    prompt: '把衣服换成参考图中的学院制服，保持人物长相、姿势、画面构图和背景不变，注意褶皱和光影自然',
    refs,
    style: 'anime',
    aspect: '3:4',
    compact: true,
    maxChars: 120,
    maxRefs: 10,
  })
  assert.equal(out.validation.ok, true)
  assert.ok(out.fullPrompt.includes('【画幅：3:4】'))
  assert.ok(out.fullPrompt.includes('日系二次元插画'))
  assert.ok(out.fullPrompt.includes('图1（原图·原图）'))
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 120, `apiPrompt length ${out.apiPrompt.length} > 120`)
  assert.ok(out.apiPrompt.includes('3:4'))
  assert.ok(out.apiPrompt.includes('保持人物与构图'))
})

test('edit and wardrobe accept an optional character reference', () => {
  const refs = [
    { role: 'base', label: '原图', description: '街拍人物' },
    { role: 'character', label: '小鱼', description: '蓝发少女，金色瞳孔，猫尾' },
    { role: 'outfit', label: 'JK 短裙', description: '水手服与百褶裙' },
  ]
  assert.equal(validateMode('edit', { base: refs.slice(0, 1), character: refs.slice(1, 2) }).ok, true)
  assert.equal(validateMode('wardrobe', { base: refs.slice(0, 1), character: refs.slice(1, 2), outfit: refs.slice(2) }).ok, true)
  const out = buildPrompts({ mode: 'wardrobe', prompt: '把衣服换成参考图中的服饰', refs, maxChars: 600 })
  assert.equal(out.validation.ok, true)
  assert.ok(out.fullPrompt.includes('图2（角色·小鱼）：蓝发少女'))
  assert.ok(out.refs.some((r) => r.role === 'character'))
})

test('buildPrompts accepts flat refs and reports empty prompt', () => {
  const out = buildPrompts({ mode: 'free', prompt: '', refs: [], maxChars: 300, maxRefs: 10 })
  assert.equal(out.validation.ok, false)
  assert.ok(out.validation.errors.some((e) => e.includes('写一下')))
  const flat = flattenRefs([{ role: 'pose', label: 'p' }])
  assert.equal(flat[0].role, 'pose')
})

test('buildPrompts supports custom requirement override and empty requirement', () => {
  const custom = buildPrompts({
    mode: 'free',
    prompt: '窗边的少女',
    requirement: '严格保持人物五官不变，不要添加文字',
    maxChars: 300,
  })
  assert.equal(custom.validation.ok, true)
  assert.ok(custom.fullPrompt.includes('要求：严格保持人物五官不变，不要添加文字'))
  assert.equal(custom.fullPrompt.includes('主体清晰、构图完整'), false)

  const compact = buildPrompts({
    mode: 'free',
    prompt: '窗边的少女，午后阳光从窗帘缝隙照进来，画面温暖柔和',
    requirement: '严格保持人物五官不变，不要添加文字，避免多余装饰和复杂背景，保持光线自然，比例协调，画面干净，细节清晰，避免任何水印或标记',
    maxChars: 100,
  })
  assert.ok(compact.apiPrompt.length <= 100)
  assert.equal(compact.compacted, true)
  assert.ok(compact.apiPrompt.includes('严格保持人物五官不变'))

  const cleared = buildPrompts({ mode: 'free', prompt: '窗边的少女', requirement: '', maxChars: 300 })
  assert.equal(cleared.fullPrompt.includes('要求：'), false)
  assert.equal(cleared.apiPrompt.includes('主体清晰、构图完整'), false)
})
