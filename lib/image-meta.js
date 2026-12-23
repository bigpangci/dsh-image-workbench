/**
 * 图片尺寸解析：只读常见格式的文件头，不解码/分配像素数据。
 * 支持 PNG / GIF / WebP / JPEG；无法识别或数据截断时返回 null。
 */

function valid(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null
  if (width <= 0 || height <= 0 || width > 100000 || height > 100000) return null
  return { width, height }
}

/** @param {Uint8Array|Buffer} data 图片字节 */
export function readImageSize(data) {
  if (!data || typeof data.length !== 'number' || data.length < 10) return null
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength)

  // PNG: IHDR 宽高为固定偏移 16 / 20
  if (buf.length >= 24
    && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
    && buf.toString('ascii', 12, 16) === 'IHDR') {
    return valid(buf.readUInt32BE(16), buf.readUInt32BE(20))
  }

  // GIF: 宽度/高度为小端 16 位
  if (buf.length >= 10 && /^GIF8[79]a$/.test(buf.toString('ascii', 0, 6))) {
    return valid(buf.readUInt16LE(6), buf.readUInt16LE(8))
  }

  // WebP: RIFF....WEBP，块类型 VP8X / VP8L / VP8
  if (buf.length >= 16 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    for (let offset = 12; offset + 8 <= buf.length;) {
      const tag = buf.toString('ascii', offset, offset + 4)
      const length = buf.readUInt32LE(offset + 4)
      const p = offset + 8
      if (length > buf.length - p) return null
      if (tag === 'VP8X' && length >= 10) {
        return valid(1 + buf.readUIntLE(p + 4, 3), 1 + buf.readUIntLE(p + 7, 3))
      }
      if (tag === 'VP8L' && length >= 5 && buf[p] === 0x2f) {
        const bits = buf.readUInt32LE(p + 1)
        return valid(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff))
      }
      if (tag === 'VP8 ' && length >= 10 && buf[p + 3] === 0x9d && buf[p + 4] === 0x01 && buf[p + 5] === 0x2a) {
        return valid(buf.readUInt16LE(p + 6) & 0x3fff, buf.readUInt16LE(p + 8) & 0x3fff)
      }
      offset = p + length + (length % 2)
    }
  }

  // JPEG: 跳过标记段，找到 SOFn 帧头后读取高/宽
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])
    let offset = 2
    while (offset < buf.length) {
      if (buf[offset++] !== 0xff) continue
      while (offset < buf.length && buf[offset] === 0xff) offset++
      if (offset >= buf.length) break
      const marker = buf[offset++]
      if (marker === 0xda || marker === 0xd9) break
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
      if (offset + 2 > buf.length) return null
      const length = buf.readUInt16BE(offset)
      if (length < 2 || offset + length > buf.length) return null
      if (SOF.has(marker) && length >= 7) {
        return valid(buf.readUInt16BE(offset + 5), buf.readUInt16BE(offset + 3))
      }
      offset += length
    }
  }

  return null
}
