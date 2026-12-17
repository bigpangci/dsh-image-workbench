import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  __resetConfigCacheForTest, getConfig, loadConfig, updateConfig,
} from '../lib/config.js'
import { appendHistory, readHistory } from '../lib/history.js'
import { invalidateLibrary, saveEntry } from '../lib/library.js'
import {
  __setDshHomeForTest, __setRootForTest, clearStorageCache, ensureDirs, libraryRoot,
  outputsRoot, storageInfo, STORAGE_ENV_NAME, studioRoot, workbenchRoot,
} from '../lib/paths.js'
import { saveTempRef } from '../lib/refs.js'
import { updateStorageSettings } from '../lib/storage.js'
import { PNG_1X1 } from './helpers.mjs'

function setup() {
  const base = mkdtempSync(path.join(os.tmpdir(), 'dsh-iwb-storage-'))
  const home = path.join(base, 'dsh-home')
  mkdirSync(home, { recursive: true })
  __setRootForTest('')
  __setDshHomeForTest(home)
  clearStorageCache()
  __resetConfigCacheForTest()
  loadConfig()
  invalidateLibrary()
  ensureDirs()
  return {
    base,
    home,
    cleanup() {
      __setDshHomeForTest('')
      __setRootForTest('')
      clearStorageCache()
      __resetConfigCacheForTest()
      loadConfig()
      invalidateLibrary()
      rmSync(base, { recursive: true, force: true })
    },
  }
}

test('storage settings: default root, custom root and independent library/outputs', () => {
  const t = setup()
  try {
    const initial = storageInfo()
    assert.equal(initial.source, 'default')
    assert.equal(initial.root, path.join(t.home, 'image-studio'))
    assert.equal(initial.libraryRoot, path.join(t.home, 'image-studio', 'library'))
    assert.equal(initial.overrides.libraryDir, '')

    updateConfig({ providers: { 'ark-seedream': { apiKey: 'secret-1234', model: 'ep-storage-test' } } })
    saveEntry({
      category: 'outfits',
      name: '迁移套装',
      images: [{ dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` }],
    })
    const outFile = path.join(outputsRoot(), '2026-01', 'keep.png')
    mkdirSync(path.dirname(outFile), { recursive: true })
    writeFileSync(outFile, PNG_1X1)
    appendHistory({ id: 'h-storage', status: 'done', files: ['2026-01/keep.png'] })
    const temp = saveTempRef({ name: 'tmp.png', dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` })

    const newRoot = path.join(t.base, 'new-root')
    const newLib = path.join(t.base, 'custom-library')
    const newOut = path.join(t.base, 'custom-outputs')
    const r = updateStorageSettings({ root: newRoot, libraryDir: newLib, outputsDir: newOut, migrate: true })
    assert.ok(r.migrated.length >= 3)
    const info = storageInfo()
    assert.equal(info.root, newRoot)
    assert.equal(info.libraryRoot, newLib)
    assert.equal(info.outputsRoot, newOut)
    assert.equal(info.source, 'pointer')
    assert.equal(info.overrides.libraryDir, newLib)
    assert.equal(info.overrides.outputsDir, newOut)
    assert.equal(getConfig().providers['ark-seedream'].apiKey, 'secret-1234')
    assert.equal(getConfig().providers['ark-seedream'].model, 'ep-storage-test')
    assert.equal(readHistory(10)[0].id, 'h-storage')
    assert.ok(existsSync(path.join(newLib, 'outfits', '迁移套装', '01.png')))
    assert.ok(existsSync(path.join(newOut, '2026-01', 'keep.png')))
    assert.ok(existsSync(path.join(workbenchRoot(), 'tmp', `${temp.id}.png`)))
    assert.equal(existsSync(path.join(t.home, 'image-studio', 'workbench')), false)
    assert.equal(readdirSync(t.base).some((name) => name.includes('.iwb-migrate-')), false)

    // 清空覆盖目录，跟随新数据根目录；素材库和图片目录应被迁移回来
    updateStorageSettings({ root: newRoot, libraryDir: '', outputsDir: '', migrate: true })
    const follow = storageInfo()
    assert.equal(follow.libraryRoot, path.join(newRoot, 'library'))
    assert.equal(follow.outputsRoot, path.join(newRoot, 'outputs'))
    assert.equal(follow.overrides.libraryDir, '')
    assert.ok(existsSync(path.join(newRoot, 'library', 'outfits', '迁移套装', '01.png')))
    assert.ok(existsSync(path.join(newRoot, 'outputs', '2026-01', 'keep.png')))

    // 恢复默认根目录；指针文件应移除
    updateStorageSettings({ root: path.join(t.home, 'image-studio'), libraryDir: '', outputsDir: '', migrate: true })
    const reset = storageInfo()
    assert.equal(reset.source, 'default')
    assert.equal(reset.root, path.join(t.home, 'image-studio'))
    assert.ok(existsSync(path.join(reset.libraryRoot, 'outfits', '迁移套装', '01.png')))
    assert.ok(existsSync(path.join(reset.outputsRoot, '2026-01', 'keep.png')))
    assert.equal(existsSync(reset.pointerPath), false)
  } finally { t.cleanup() }
})

test('storage settings: non-empty target blocks migration, migrate=false preserves old data and copies config', () => {
  const t = setup()
  try {
    updateConfig({ providers: { 'ark-seedream': { apiKey: 'secret-copy' } } })
    saveEntry({
      category: 'props',
      name: '旧道具',
      images: [{ dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` }],
    })
    const newRoot = path.join(t.base, 'occupied-root')
    mkdirSync(path.join(newRoot, 'library'), { recursive: true })
    writeFileSync(path.join(newRoot, 'library', 'existing.txt'), 'keep')
    assert.throws(
      () => updateStorageSettings({ root: newRoot, libraryDir: '', outputsDir: '', migrate: true }),
      /不为空/,
    )
    assert.equal(storageInfo().root, path.join(t.home, 'image-studio'))

    const r = updateStorageSettings({ root: newRoot, libraryDir: '', outputsDir: '', migrate: false })
    assert.equal(r.migrated.length, 0)
    const info = storageInfo()
    assert.equal(info.root, newRoot)
    assert.equal(readFileSync(path.join(newRoot, 'workbench', 'config.json'), 'utf8').includes('secret-copy'), true)
    assert.ok(existsSync(path.join(newRoot, 'library', 'existing.txt')))
    assert.ok(existsSync(path.join(t.home, 'image-studio', 'library', 'props', '旧道具', '01.png')))
  } finally { t.cleanup() }
})

test('storage settings: migration succeeds into existing empty target directories', () => {
  const t = setup()
  try {
    updateConfig({ providers: { 'ark-seedream': { apiKey: 'secret-empty-target', model: 'ep-empty-target' } } })
    saveEntry({
      category: 'outfits',
      name: '空目标套装',
      images: [{ dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` }],
    })
    const newRoot = path.join(t.base, 'empty-target-root')
    mkdirSync(path.join(newRoot, 'workbench'), { recursive: true })
    mkdirSync(path.join(newRoot, 'library'), { recursive: true })
    mkdirSync(path.join(newRoot, 'outputs'), { recursive: true })
    const r = updateStorageSettings({ root: newRoot, libraryDir: '', outputsDir: '', migrate: true })
    assert.ok(r.migrated.length >= 2)
    assert.equal(storageInfo().root, newRoot)
    assert.equal(storageInfo().source, 'pointer')
    assert.ok(existsSync(path.join(newRoot, 'library', 'outfits', '空目标套装', '01.png')))
    assert.ok(existsSync(path.join(newRoot, 'workbench', 'config.json')))
    assert.equal(getConfig().providers['ark-seedream'].model, 'ep-empty-target')
    assert.equal(getConfig().providers['ark-seedream'].apiKey, 'secret-empty-target')
    assert.equal(readdirSync(t.base).some((name) => name.includes('.iwb-migrate-')), false)
  } finally { t.cleanup() }
})

test('storage settings: rejects migration when an old source path overlaps another target path', () => {
  const t = setup()
  try {
    saveEntry({
      category: 'outfits',
      name: '交叉路径套装',
      images: [{ dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}` }],
    })
    const root = storageInfo().root
    const currentLibrary = libraryRoot()
    const currentOutputs = outputsRoot()
    const nextOutputs = path.join(t.base, 'next-outputs')
    assert.throws(
      () => updateStorageSettings({ root, libraryDir: currentOutputs, outputsDir: nextOutputs, migrate: true }),
      /交叉复用/,
    )
    assert.equal(storageInfo().root, root)
    assert.equal(storageInfo().libraryRoot, currentLibrary)
    assert.equal(storageInfo().outputsRoot, currentOutputs)
    assert.ok(existsSync(path.join(currentLibrary, 'outfits', '交叉路径套装', '01.png')))
    assert.equal(existsSync(currentOutputs), true)
  } finally { t.cleanup() }
})

test('storage settings: validation, env override and source priority', () => {
  const t = setup()
  const previous = process.env[STORAGE_ENV_NAME]
  try {
    assert.throws(() => updateStorageSettings({ root: 'relative/path', libraryDir: '', outputsDir: '' }), /绝对路径/)
    assert.throws(() => updateStorageSettings({ root: path.join(t.base, 'same'), libraryDir: path.join(t.base, 'same-lib'), outputsDir: path.join(t.base, 'same-lib') }), /不能相同/)
    const driveRoot = path.parse(t.base).root
    assert.throws(() => updateStorageSettings({ root: driveRoot, libraryDir: '', outputsDir: '' }), /磁盘根目录/)

    const envRoot = path.join(t.base, 'env-root')
    process.env[STORAGE_ENV_NAME] = envRoot
    clearStorageCache()
    const info = storageInfo()
    assert.equal(info.source, 'env')
    assert.equal(info.controllable, false)
    assert.equal(info.root, envRoot)
    assert.equal(info.libraryRoot, path.join(envRoot, 'library'))
    assert.throws(() => updateStorageSettings({ root: path.join(t.base, 'x') }), /环境变量/)
    assert.equal(studioRoot(), envRoot)
  } finally {
    if (previous === undefined) delete process.env[STORAGE_ENV_NAME]
    else process.env[STORAGE_ENV_NAME] = previous
    t.cleanup()
  }
})
