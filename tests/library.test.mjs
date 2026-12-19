import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  CATEGORIES, categoryDir, deleteEntry, getEntry, imagePath, markEntryUsed, queryLibrary, saveEntry, scanAll, updateEntry,
} from '../lib/library.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

test('saveEntry writes folder, entry.json and image files; scanAll sees it', () => {
  const dir = makeTempRoot()
  try {
    const saved = saveEntry({
      category: 'outfits',
      name: '学院制服套装',
      tags: '学院, 水手服, 百褶裙',
      description: '深蓝色水手服上衣与格纹百褶短裙',
      images: [
        { name: '上衣', dataUrl },
        { name: '短裙', dataUrl },
      ],
      pieces: [{ name: '上衣', label: '上装' }, { name: '短裙', label: '下装' }],
    })
    assert.equal(saved.category, 'outfits')
    assert.equal(saved.name, '学院制服套装')
    assert.equal(saved.images.length, 2)
    assert.equal(saved.cover, '01.png')
    assert.equal(CATEGORIES.includes('hairs'), true)

    const list = scanAll(true).outfits
    const found = list.find((e) => e.id === saved.id)
    assert.ok(found)
    assert.equal(found.name, '学院制服套装')
    assert.equal(found.images.length, 2)
    assert.deepEqual(found.tags, ['学院', '水手服', '百褶裙'])
    assert.equal(found.pieces.length, 2)
    assert.equal(found.pieces[0].label, '上装')

    const abs = imagePath('outfits', saved.id, '01.png')
    assert.ok(abs && existsSync(abs))
    const meta = JSON.parse(readFileSync(path.join(categoryDir('outfits'), saved.id, 'entry.json'), 'utf8'))
    assert.equal(meta.cover, '01.png')
  } finally { cleanupRoot(dir) }
})

test('saveEntry stores provenance source and keeps it across scan and update', () => {
  const dir = makeTempRoot()
  try {
    const saved = saveEntry({
      category: 'scenes', name: '雨夜街道', images: [{ name: '街道', dataUrl }],
      source: { historyId: 'h-work-1', projectId: 'p1', shotId: 's1', projectName: '雨夜侦探', shotTitle: '街角相遇' },
    })
    assert.equal(saved.source.historyId, 'h-work-1')
    assert.equal(saved.source.projectName, '雨夜侦探')
    const found = getEntry('scenes', saved.id)
    assert.equal(found.source.shotTitle, '街角相遇')
    const listed = scanAll(true).scenes.find((e) => e.id === saved.id)
    assert.equal(listed.source.projectId, 'p1')
    const updated = updateEntry('scenes', saved.id, { name: '雨夜街道 2' })
    assert.equal(updated.source.historyId, 'h-work-1')
    assert.equal(JSON.parse(readFileSync(path.join(categoryDir('scenes'), saved.id, 'entry.json'), 'utf8')).source.shotId, 's1')
  } finally { cleanupRoot(dir) }
})

test('saveEntry supports new hair/pose categories and deduplicates names', () => {
  const dir = makeTempRoot()
  try {
    const a = saveEntry({ category: 'hairs', name: '层次短发', images: [{ name: 'a', dataUrl }] })
    const b = saveEntry({ category: 'hairs', name: '层次短发', images: [{ name: 'b', dataUrl }] })
    assert.notEqual(a.id, b.id)
    assert.ok(b.id.startsWith('层次短发-'))
    assert.ok(getEntry('hairs', a.id))
    const p = saveEntry({ category: 'poses', name: '回眸站姿', images: [{ name: 'p', dataUrl }] })
    assert.ok(getEntry('poses', p.id))
  } finally { cleanupRoot(dir) }
})

test('updateEntry edits metadata and deleteEntry moves asset to trash', () => {
  const dir = makeTempRoot()
  try {
    const saved = saveEntry({
      category: 'outfits', name: '旧名字', tags: 'a, b', description: '旧描述',
      images: [{ name: '上衣', dataUrl }], pieces: [{ name: '上衣', label: '上装', cutout: true }],
    })
    const updated = updateEntry('outfits', saved.id, { name: '新名字', tags: '学院, 套装', description: '新描述' })
    assert.equal(updated.name, '新名字')
    assert.deepEqual(updated.tags, ['学院', '套装'])
    assert.equal(updated.description, '新描述')
    assert.equal(updated.pieces[0].cutout, true)
    assert.equal(getEntry('outfits', saved.id).name, '新名字')

    const removed = deleteEntry('outfits', saved.id)
    assert.equal(removed.ok, true)
    assert.equal(getEntry('outfits', saved.id), null)
    assert.equal(existsSync(removed.trash), true)
    assert.throws(() => deleteEntry('outfits', saved.id), /不存在/)
    assert.throws(() => updateEntry('outfits', saved.id, { name: 'x' }), /不存在/)
    assert.throws(() => updateEntry('nope', saved.id, { name: 'x' }), /未知的库/)
  } finally { cleanupRoot(dir) }
})

test('saveEntry validates category, images and image data', () => {
  const dir = makeTempRoot()
  try {
    assert.throws(() => saveEntry({ category: 'nope', name: 'x', images: [{ dataUrl }] }), /未知的库/)
    assert.throws(() => saveEntry({ category: 'props', name: 'x', images: [] }), /至少需要一张图片/)
    assert.throws(() => saveEntry({ category: 'props', name: 'x', images: [{ dataUrl: 'not-a-data-url' }] }), /data URL/)
    assert.throws(() => saveEntry({
      category: 'props', name: 'x',
      images: [{ dataUrl: 'data:image/png;base64,' + Buffer.from('hello world').toString('base64') }],
    }), /只支持/)
  } finally { cleanupRoot(dir) }
})

test('updateEntry manages loose images, cover, favorites, usage and category moves', () => {
  const dir = makeTempRoot()
  try {
    const root = categoryDir('props')
    mkdirSync(root, { recursive: true })
    writeFileSync(path.join(root, '散图道具.png'), PNG_1X1)
    const loose = getEntry('props', '散图道具')
    assert.equal(loose.kind, 'file')

    const updated = updateEntry('props', '散图道具', {
      name: '金属零件', tags: '金属, 零件', description: '从散图升级', favorite: true,
    })
    assert.equal(updated.kind, 'folder')
    assert.equal(updated.name, '金属零件')
    assert.equal(updated.favorite, true)
    assert.deepEqual(updated.tags, ['金属', '零件'])
    assert.equal(updated.description, '从散图升级')
    assert.ok(existsSync(path.join(root, updated.id, 'entry.json')))
    assert.ok(existsSync(path.join(root, updated.id, updated.images[0].file)))

    const used = markEntryUsed('props', updated.id)
    assert.equal(used.usageCount, 1)
    assert.ok(used.lastUsedAt)

    const multi = saveEntry({
      category: 'outfits', name: '多图套装', assetType: 'outfitSet',
      images: [{ name: '正面', dataUrl }, { name: '背面', dataUrl }],
    })
    const cover = updateEntry('outfits', multi.id, { cover: '02.png' })
    assert.equal(cover.cover, '02.png')
    assert.equal(cover.images[0].file, '02.png')
    assert.throws(() => updateEntry('outfits', multi.id, { cover: '99.png' }), /封面图片不存在/)

    const moved = updateEntry('outfits', multi.id, { category: 'scenes' })
    assert.equal(moved.category, 'scenes')
    assert.equal(moved.id, multi.id)
    assert.equal(getEntry('outfits', multi.id), null)
    assert.ok(getEntry('scenes', moved.id))

    const sameName = saveEntry({ category: 'scenes', name: '同名素材', images: [{ dataUrl }] })
    const other = saveEntry({ category: 'props', name: '同名素材', images: [{ dataUrl }] })
    const movedCollision = updateEntry('props', other.id, { category: 'scenes' })
    assert.equal(movedCollision.category, 'scenes')
    assert.notEqual(movedCollision.id, sameName.id)
    assert.equal(getEntry('props', other.id), null)
    assert.ok(getEntry('scenes', movedCollision.id))
  } finally { cleanupRoot(dir) }
})

test('queryLibrary supports tags, favorites, sorting and returns facets/counts', () => {
  const dir = makeTempRoot()
  try {
    const a = saveEntry({ category: 'outfits', name: 'A 外套', tags: '冬季, 外套', images: [{ dataUrl }] })
    saveEntry({ category: 'hairs', name: 'B 短发', tags: '冬季', images: [{ dataUrl }] })
    saveEntry({ category: 'scenes', name: 'C 海边', tags: '夏季', images: [{ dataUrl }] })
    updateEntry('outfits', a.id, { favorite: true })

    const tagged = queryLibrary({ tag: '冬季', limit: 10 })
    assert.equal(tagged.total, 2)
    assert.deepEqual(tagged.items.map((x) => x.name).sort(), ['A 外套', 'B 短发'])
    assert.equal(tagged.counts.outfits, 1)
    assert.equal(tagged.counts.hairs, 1)
    assert.equal(tagged.favoriteCount, 1)
    assert.deepEqual(tagged.tags.find((x) => x.name === '冬季'), { name: '冬季', count: 2 })

    const favorite = queryLibrary({ favorite: true })
    assert.equal(favorite.total, 1)
    assert.equal(favorite.items[0].id, a.id)
    assert.equal(favorite.items[0].favorite, true)

    const byName = queryLibrary({ sort: 'name' })
    assert.deepEqual(byName.items.map((x) => x.name), ['A 外套', 'B 短发', 'C 海边'])
    const paged = queryLibrary({ sort: 'name', limit: 1, offset: 1 })
    assert.equal(paged.total, 3)
    assert.equal(paged.items.length, 1)
    assert.equal(paged.items[0].name, 'B 短发')
  } finally { cleanupRoot(dir) }
})
