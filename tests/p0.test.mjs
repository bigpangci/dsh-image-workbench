import test from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync, mkdirSync, readFileSync, statSync, utimesSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { deflateRawSync } from 'node:zlib'

import { crc32, importBackupZip, parseBackupZip } from '../lib/backup.js'
import { getConfig, updateConfig } from '../lib/config.js'
import { categoryDir, deleteEntry, getEntry, moveEntryToTrash, saveEntry } from '../lib/library.js'
import { cleanupMaintenance } from '../lib/maintenance.js'
import { workbenchRoot } from '../lib/paths.js'
import { createRole, deleteRole, listRoleTrash } from '../lib/roles.js'
import { cleanupRoot, makeTempRoot, PNG_1X1 } from './helpers.mjs'

const PNG_DATA_URL = `data:image/png;base64,${PNG_1X1.toString('base64')}`

function makeZip(entries) {
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const entry of entries) {
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data || ''), 'utf8')
    const deflated = entry.deflate === true
    const comp = deflated ? deflateRawSync(raw) : raw
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const crc = entry.crc !== undefined ? entry.crc : crc32(raw)
    const declared = entry.declaredSize !== undefined ? entry.declaredSize : raw.length

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(deflated ? 8 : 0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(comp.length, 18)
    local.writeUInt32LE(declared, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBuf, comp)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(deflated ? 8 : 0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(comp.length, 20)
    central.writeUInt32LE(declared, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuf)
    offset += local.length + nameBuf.length + comp.length
  }
  const cdSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(cdSize, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, ...centralParts, eocd])
}

test('backup ZIP parser enforces per-entry and total uncompressed limits', () => {
  const big = Buffer.alloc(4096, 0x61)
  const zip = makeZip([{ name: 'a.txt', data: big, deflate: true }])
  const valid = parseBackupZip(zip, { maxEntryBytes: 8192, maxTotalBytes: 16384 })
  assert.equal(valid.get('a.txt').length, 4096)

  assert.throws(
    () => parseBackupZip(zip, { maxEntryBytes: 1024 }),
    (e) => e.status === 413 && /大小限制/.test(e.message),
  )
  assert.throws(
    () => parseBackupZip(zip, { maxEntryBytes: 8192, maxTotalBytes: 1024 }),
    (e) => e.status === 413 && /总大小超过限制/.test(e.message),
  )

  // 头部谎报更小的 uncompSize，压缩流实际解压更大：maxOutputLength 必须在解压阶段截断。
  const lying = makeZip([{ name: 'bomb.txt', data: big, deflate: true, declaredSize: 10, crc: 0 }])
  assert.throws(
    () => parseBackupZip(lying, { maxEntryBytes: 2048, maxTotalBytes: 4096 }),
    (e) => e.status === 413 && /解压后超过大小限制/.test(e.message),
  )
})

test('backup import validates the whole archive before mutating config, roles or library', () => {
  const dir = makeTempRoot()
  try {
    updateConfig({ providers: { 'ark-seedream': { model: 'before-model', apiKey: 'keep-key' } } })
    const zip = makeZip([
      { name: 'manifest.json', data: JSON.stringify({ format: 'dsh-image-workbench-backup', version: 1 }) },
      {
        name: 'config.sanitized.json',
        data: JSON.stringify({
          activeProvider: 'ark-seedream',
          providers: { 'ark-seedream': { model: 'after-model', apiKey: '' } },
          defaults: { aspect: '1:1' },
        }),
      },
      { name: 'roles/role-import-a/role.json', data: JSON.stringify({ id: 'role-import-a', name: '角色 A', status: '草稿', refs: [] }) },
      { name: 'roles/role-import-b/role.json', data: '{broken json' },
      { name: 'library/outfits/first/entry.json', data: JSON.stringify({ name: '素材' }) },
    ])
    assert.throws(
      () => importBackupZip(zip),
      (e) => e.status === 400 && /role\.json 损坏/.test(e.message),
    )
    assert.equal(getConfig().providers['ark-seedream'].model, 'before-model')
    assert.equal(existsSync(path.join(workbenchRoot(), 'roles', 'role-import-a')), false)
    assert.equal(existsSync(path.join(categoryDir('outfits'), 'first')), false)
  } finally { cleanupRoot(dir) }
})

test('deleted old assets and roles get fresh trash timestamps and survive expired cleanup', () => {
  const dir = makeTempRoot()
  try {
    const oldTime = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
    const saved = saveEntry({ category: 'outfits', name: '旧素材', images: [{ dataUrl: PNG_DATA_URL }] })
    const assetDir = path.join(categoryDir('outfits'), saved.id)
    utimesSync(assetDir, oldTime, oldTime)
    const removed = deleteEntry('outfits', saved.id)
    assert.ok(Date.now() - statSync(removed.trash).mtimeMs < 60_000)
    assert.equal(getEntry('outfits', saved.id), null)

    const role = createRole({ name: '旧角色', appearance: '测试' })
    const roleDir = path.join(workbenchRoot(), 'roles', role.id)
    utimesSync(roleDir, oldTime, oldTime)
    deleteRole(role.id)
    const trash = listRoleTrash()
    assert.equal(trash.length, 1)
    assert.ok(Date.now() - new Date(trash[0].deletedAt).getTime() < 60_000)
    const roleTrashDir = path.join(workbenchRoot(), '.trash', 'roles', trash[0].trashId)
    assert.ok(Date.now() - statSync(roleTrashDir).mtimeMs < 60_000)

    const cleaned = cleanupMaintenance({ mode: 'expired', days: 30 })
    assert.equal(cleaned.ok, true)
    assert.equal(existsSync(removed.trash), true)
    assert.equal(existsSync(roleTrashDir), true)
  } finally { cleanupRoot(dir) }
})

test('moveEntryToTrash falls back to copy + delete when rename reports EXDEV/EPERM', () => {
  const dir = makeTempRoot()
  try {
    const simulateCrossDevice = () => {
      const err = new Error('cross-device link not permitted')
      err.code = 'EXDEV'
      throw err
    }
    const srcDir = path.join(dir, 'asset-folder')
    mkdirSync(srcDir, { recursive: true })
    writeFileSync(path.join(srcDir, '01.png'), PNG_1X1)
    const dstDir = path.join(dir, 'trash-asset-folder')
    moveEntryToTrash(srcDir, dstDir, simulateCrossDevice)
    assert.equal(existsSync(srcDir), false)
    assert.equal(existsSync(path.join(dstDir, '01.png')), true)
    assert.ok(Date.now() - statSync(dstDir).mtimeMs < 60_000)

    const srcFile = path.join(dir, 'loose.png')
    writeFileSync(srcFile, PNG_1X1)
    const dstFile = path.join(dir, 'trash-loose.png')
    moveEntryToTrash(srcFile, dstFile, simulateCrossDevice)
    assert.equal(existsSync(srcFile), false)
    assert.equal(readFileSync(dstFile).length, PNG_1X1.length)
  } finally { cleanupRoot(dir) }
})
