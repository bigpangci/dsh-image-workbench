/**
 * 备份导出：把角色库、本地素材库和脱敏配置打成标准 ZIP（store 模式，无第三方依赖）。
 *
 * 不包含生成结果目录（outputs）和 history.jsonl，避免备份体积无限膨胀；
 * API Key 永远不会写入备份。
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { getConfig } from './config.js'
import { CATEGORIES, categoryDir } from './library.js'
import { workbenchRoot } from './paths.js'

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(buf) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8)
  return (c ^ 0xFFFFFFFF) >>> 0
}

function dosDateTime(date) {
  const d = date instanceof Date ? date : new Date()
  const year = Math.max(1980, d.getFullYear())
  return {
    time: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | (Math.floor(d.getSeconds() / 2) & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f),
  }
}

function walkFiles(root, prefix, out) {
  if (!existsSync(root)) return
  let names = []
  try { names = readdirSync(root, { withFileTypes: true }) } catch { return }
  names.sort((a, b) => a.name.localeCompare(b.name))
  for (const d of names) {
    if (d.name.startsWith('.') || d.name.includes('.tmp-')) continue
    const full = path.join(root, d.name)
    const name = `${prefix}/${d.name}`
    if (d.isDirectory()) walkFiles(full, name, out)
    else if (d.isFile()) {
      let mtime = new Date()
      try { mtime = statSync(full).mtime } catch { /* keep now */ }
      out.push({ name, file: full, mtime })
    }
  }
}

export function sanitizedConfigForBackup() {
  const cfg = JSON.parse(JSON.stringify(getConfig()))
  for (const provider of Object.values(cfg.providers || {})) {
    provider.apiKey = ''
    delete provider.keyHint
    delete provider.keySource
    delete provider.hasKey
  }
  return cfg
}

export function collectBackupEntries({ version = '', now = new Date() } = {}) {
  const entries = []
  const manifest = {
    format: 'dsh-image-workbench-backup',
    version: 1,
    appVersion: version,
    exportedAt: now.toISOString(),
    includes: ['roles', 'library', 'config'],
    excluded: ['outputs', 'history', 'trash', 'tmp', 'apiKey'],
  }
  entries.push({ name: 'manifest.json', data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'), mtime: now })
  entries.push({ name: 'config.sanitized.json', data: Buffer.from(`${JSON.stringify(sanitizedConfigForBackup(), null, 2)}\n`, 'utf8'), mtime: now })

  for (const category of CATEGORIES) {
    let dir = ''
    try { dir = categoryDir(category) } catch { continue }
    walkFiles(dir, `library/${category}`, entries)
  }
  walkFiles(path.join(workbenchRoot(), 'roles'), 'roles', entries)
  return entries
}

function writeChunk(stream, buf) {
  return new Promise((resolve, reject) => {
    if (stream.destroyed) { reject(Object.assign(new Error('连接已关闭'), { code: 'ECONNRESET' })); return }
    function finish(err) {
      stream.off('drain', onDrain)
      stream.off('error', onError)
      stream.off('close', onClose)
      if (err) reject(err)
      else resolve()
    }
    function onDrain() { finish() }
    function onError(e) { finish(e) }
    function onClose() { finish(Object.assign(new Error('连接已关闭'), { code: 'ECONNRESET' })) }
    stream.once('drain', onDrain)
    stream.once('error', onError)
    stream.once('close', onClose)
    if (stream.write(buf)) finish()
  })
}

function zipFileCountError() {
  return Object.assign(new Error('备份内容超过 ZIP 限制（最多 65535 个文件 / 4GB）'), { status: 413 })
}

/**
 * 把备份直接流式写入 HTTP 响应（Content-Type: application/zip）。
 * 生成的是标准 store ZIP；包含 UTF-8 文件名标志，Windows 资源管理器 / 7-Zip / macOS 归档工具均可打开。
 */
export async function writeBackupZip(res, { version = '', now = new Date() } = {}) {
  const entries = collectBackupEntries({ version, now })
  if (entries.length > 0xFFFF) throw zipFileCountError()
  let declaredTotal = 0
  for (const entry of entries) {
    if (entry.file) {
      try { declaredTotal += statSync(entry.file).size } catch { /* read later will fail */ }
    } else {
      declaredTotal += entry.data.length
    }
  }
  if (declaredTotal > 0xFFFFFFFF) throw zipFileCountError()

  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`
  res.writeHead(200, {
    'content-type': 'application/zip',
    'content-disposition': `attachment; filename="dsh-image-workbench-backup-${stamp}.zip"`,
    'cache-control': 'no-store',
  })

  const central = []
  let offset = 0
  try {
    for (const entry of entries) {
      const data = entry.data || await readFile(entry.file)
      const nameBuf = Buffer.from(entry.name, 'utf8')
      const crc = crc32(data)
      const size = data.length
      if (offset + 30 + nameBuf.length + size > 0xFFFFFFFF) throw zipFileCountError()
      const dt = dosDateTime(entry.mtime || now)
      const local = Buffer.alloc(30)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(0x0800, 6)
      local.writeUInt16LE(0, 8)
      local.writeUInt16LE(dt.time, 10)
      local.writeUInt16LE(dt.date, 12)
      local.writeUInt32LE(crc, 14)
      local.writeUInt32LE(size, 18)
      local.writeUInt32LE(size, 22)
      local.writeUInt16LE(nameBuf.length, 26)
      local.writeUInt16LE(0, 28)
      central.push({ nameBuf, crc, size, offset, time: dt.time, date: dt.date })
      await writeChunk(res, local)
      await writeChunk(res, nameBuf)
      await writeChunk(res, data)
      offset += local.length + nameBuf.length + size
    }
    const cdStart = offset
    for (const rec of central) {
      const header = Buffer.alloc(46)
      header.writeUInt32LE(0x02014b50, 0)
      header.writeUInt16LE(20, 4)
      header.writeUInt16LE(20, 6)
      header.writeUInt16LE(0x0800, 8)
      header.writeUInt16LE(0, 10)
      header.writeUInt16LE(rec.time, 12)
      header.writeUInt16LE(rec.date, 14)
      header.writeUInt32LE(rec.crc, 16)
      header.writeUInt32LE(rec.size, 20)
      header.writeUInt32LE(rec.size, 24)
      header.writeUInt16LE(rec.nameBuf.length, 28)
      header.writeUInt16LE(0, 30)
      header.writeUInt16LE(0, 32)
      header.writeUInt16LE(0, 34)
      header.writeUInt16LE(0, 36)
      header.writeUInt32LE(0, 38)
      header.writeUInt32LE(rec.offset, 42)
      await writeChunk(res, header)
      await writeChunk(res, rec.nameBuf)
      offset += header.length + rec.nameBuf.length
    }
    const cdSize = offset - cdStart
    if (offset + 22 > 0xFFFFFFFF) throw zipFileCountError()
    const eocd = Buffer.alloc(22)
    eocd.writeUInt32LE(0x06054b50, 0)
    eocd.writeUInt16LE(0, 4)
    eocd.writeUInt16LE(0, 6)
    eocd.writeUInt16LE(central.length, 8)
    eocd.writeUInt16LE(central.length, 10)
    eocd.writeUInt32LE(cdSize, 12)
    eocd.writeUInt32LE(cdStart, 16)
    eocd.writeUInt16LE(0, 20)
    await writeChunk(res, eocd)
    res.end()
  } catch (e) {
    try { res.destroy() } catch { /* ignore */ }
    throw e
  }
}
