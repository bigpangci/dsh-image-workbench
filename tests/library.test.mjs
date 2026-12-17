import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  CATEGORIES, categoryDir, deleteEntry, getEntry, imagePath, saveEntry, scanAll, updateEntry,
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
