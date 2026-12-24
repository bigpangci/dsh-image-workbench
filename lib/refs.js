/**
 * 参考图解析：
 *   上传 → workbench/tmp/<id>（临时文件）
 *   本地库 → 旧 image-studio/library/<category>/...
 *   历史结果 → outputs/YYYY-MM/<id>.png
 *
 * 生成时统一读成 data URI 发给 Provider；用户上传的临时参考不会自动写入素材库。
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { findHistory, outputAbs } from './history.js'
import { describeEntry, imagePath, getEntry, mimeOf, sniffImage } from './library.js'
import { isInside, safeSegment, tmpRoot, outputsRoot, ensureDirs } from './paths.js'
import {
  getRole, pickRoleRefsForMode, rolePrimaryRef, roleRefDescription, roleRefFile, roleRefTypeOf, roleRefUseHint,
} from './roles.js'

export const MAX_REF_BYTES = 30 * 1024 * 1024
export const MAX_REFS = 10
export const MAX_TOTAL_REF_BYTES = 48 * 1024 * 1024
const MAX_DATA_URL_CHARS = Math.ceil(MAX_REF_BYTES * 1.4)

/** 估算 base64 data URL 的图片字节数（用于生成前总大小预算检查，避免解码大图）。 */
export function estimateDataUrlBytes(dataUri) {
  const raw = String(dataUri || '')
  const comma = raw.indexOf(',')
  if (comma < 0) return 0
  const body = raw.slice(comma + 1)
  if (body === '') return 0
  let padding = 0
  if (body.endsWith('==')) padding = 2
  else if (body.endsWith('=')) padding = 1
  return Math.max(0, Math.floor((body.length * 3) / 4) - padding)
}

export function decodeDataUrl(dataUrl) {
  const raw = String(dataUrl || '')
  if (raw.length > MAX_DATA_URL_CHARS) {
    const err = new Error('参考图太大（单张请控制在 30MB 内）')
    err.status = 413
    throw err
  }
  const m = /^data:([^;,]+)?;base64,(.*)$/s.exec(raw)
  if (!m) {
    const err = new Error('参考图不是合法的 base64 data URL')
    err.status = 400
    throw err
  }
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length === 0) {
    const err = new Error('参考图内容为空')
    err.status = 400
    throw err
  }
  if (buf.length > MAX_REF_BYTES) {
    const err = new Error('参考图太大（单张请控制在 30MB 内）')
    err.status = 413
    throw err
  }
  return { buf, declaredMime: m[1] || '' }
}

function dataUriOf(buf) {
  const ext = sniffImage(buf)
  if (!ext) {
    const err = new Error('只支持 PNG / JPEG / WebP / GIF 图片')
    err.status = 400
    throw err
  }
  const mime = mimeOf(`x${ext}`)
  return `data:${mime};base64,${buf.toString('base64')}`
}

/** 保存一张上传的参考图到临时目录。 */
export function saveTempRef({ name, dataUrl }) {
  ensureDirs()
  const { buf } = decodeDataUrl(dataUrl)
  const ext = sniffImage(buf)
  if (!ext) {
    const err = new Error('只支持 PNG / JPEG / WebP / GIF 图片')
    err.status = 400
    throw err
  }
  const id = `ref-${randomUUID()}`
  const file = path.join(tmpRoot(), `${id}${ext}`)
  writeFileSync(file, buf, { mode: 0o600 })
  const cleanName = String(name || '参考图').replace(/[\\/]/g, '_').slice(0, 120)
  return {
    id,
    name: cleanName,
    size: buf.length,
    mime: mimeOf(file),
    urlPath: `/api/image-workbench/file?tmp=${encodeURIComponent(id)}`,
  }
}

/** 找临时参考文件（不信任 id，只允许单段、必须以 ref- 开头）。 */
export function tempRefFile(id) {
  safeSegment(id, '临时参考 id')
  if (!id.startsWith('ref-')) {
    const err = new Error('非法的临时参考 id')
    err.status = 400
    throw err
  }
  const dir = tmpRoot()
  let names = []
  try { names = readdirSync(dir) } catch { return null }
  const hit = names.find((n) => path.basename(n, path.extname(n)) === id)
  if (!hit) return null
  const abs = path.join(dir, hit)
  return isInside(dir, abs) && existsSync(abs) ? abs : null
}

function resolveRefTarget(ref, slotRole = '', options = {}) {
  if (!ref || typeof ref !== 'object') {
    const err = new Error('参考图参数不合法')
    err.status = 400
    throw err
  }
  const type = String(ref.type || '')
  const role = String(ref.role || slotRole || '').slice(0, 40)
  const label = String(ref.label || ref.name || '参考图').slice(0, 80)

  if (type === 'library') {
    const category = String(ref.category || '')
    const id = String(ref.id || '')
    const entry = getEntry(category, id)
    if (!entry) {
      const err = new Error(`参考素材不存在：${id}`)
      err.status = 404
      throw err
    }
    const abs = imagePath(category, id, ref.file || entry.cover)
    if (!abs) {
      const err = new Error(`素材图片不存在：${entry.name}`)
      err.status = 404
      throw err
    }
    return {
      file: abs,
      meta: {
        role,
        label: entry.name,
        description: describeEntry(entry),
        source: { type: 'library', category, id, file: path.basename(abs) },
      },
    }
  }

  if (type === 'upload') {
    const id = String(ref.tmpId || ref.id || '')
    const abs = tempRefFile(id)
    if (!abs) {
      const err = new Error('上传的参考图不存在或已过期，请重新上传')
      err.status = 404
      throw err
    }
    return {
      file: abs,
      meta: {
        role,
        label: ref.label || ref.name || '参考图',
        description: String(ref.description || '').slice(0, 500),
        source: { type: 'upload', tmpId: id, name: ref.name || label },
      },
    }
  }

  if (type === 'role') {
    const roleId = String(ref.roleId || ref.id || '')
    const roleData = getRole(roleId)
    if (!roleData) {
      const err = new Error(`角色不存在：${roleId}`)
      err.status = 404
      throw err
    }
    const chosen = rolePrimaryRef(roleData, String(ref.refId || ''))
    if (!chosen) {
      const err = new Error(`角色「${roleData.name}」还没有参考图`)
      err.status = 400
      throw err
    }
    const hint = roleRefUseHint(chosen)
    const override = ref.roleOverride && typeof ref.roleOverride === 'object' ? ref.roleOverride : null
    const overrideText = override ? roleOverrideInstruction(override) : ''
    const typedBase = String(ref.description || '').trim().slice(0, 500) || hint.description
    const typed = overrideText && !typedBase.includes(overrideText.slice(0, 16)) ? (overrideText || typedBase) : typedBase
    const mode = typeof options.mode === 'string' ? options.mode : ''
    // 换装 / 局部修改或另有服饰参考时，由原图 / 服饰参考决定服装，避免默认服饰冲突。
    const includeOutfit = override && (override.outfit || override.accessory)
      ? false
      : (options.includeOutfit !== undefined
        ? options.includeOutfit !== false
        : (mode !== 'wardrobe' && mode !== 'edit'))
    const excludeKeys = override
      ? ['appearance'].concat(
        override.hair ? ['hair'] : [],
        (override.outfit || override.accessory) ? ['defaultOutfit', 'outfit'] : [],
        override.accessory ? ['signature'] : [],
      )
      : []
    const identity = roleRefDescription(roleData, { includeOutfit, excludeKeys })
    const identityText = includeOutfit
      ? identity
      : `${identity}；${options && options.wardrobeNoBase === true
        ? '服装以服饰参考为准；人物姿势与构图可参考角色参考图，不复刻原服装'
        : '服装与动作以画面描述或服饰参考为准，不复刻参考图中的服装与姿势'}`
    const baseDescription = ref.skipRoleIdentity === true && typed
      ? typed
      : (typed && identityText && !typed.includes(identityText.slice(0, 12))
        ? `${typed}；${identityText}`
        : (typed || identityText))
    const roleMain = typeof ref.roleMain === 'boolean' ? ref.roleMain : undefined
    const roleTag = roleMain === true ? '主角' : (roleMain === false ? '配角' : '')
    const description = roleTag ? `${roleTag}「${roleData.name}」：${baseDescription}` : baseDescription
    const abs = roleRefFile(roleData.id, chosen.id)
    if (!abs || !existsSync(abs)) {
      const err = new Error('角色参考图文件不存在')
      err.status = 404
      throw err
    }
    return {
      file: abs,
      meta: {
        role,
        label: ref.label || roleData.name,
        description,
        roleName: roleData.name,
        roleId: roleData.id,
        refId: chosen.id,
        roleVersion: Array.isArray(roleData.versions) && roleData.versions.length
          ? roleData.versions[roleData.versions.length - 1].version
          : '',
        ...(roleMain === undefined ? {} : { roleMain }),
        source: { type: 'role', roleId: roleData.id, refId: chosen.id },
      },
    }
  }

  if (type === 'history') {
    const historyId = String(ref.historyId || ref.id || '')
    const record = findHistory(historyId)
    if (!record) {
      const err = new Error(`找不到历史记录：${historyId}`)
      err.status = 404
      throw err
    }
    const index = Math.max(0, Math.min(99, Number(ref.index || 0) | 0))
    const rel = (record.files || [])[index]
    const abs = rel ? outputAbs(rel) : null
    if (!abs || !existsSync(abs) || !isInside(outputsRoot(), abs)) {
      const err = new Error('历史结果图片不存在')
      err.status = 404
      throw err
    }
    return {
      file: abs,
      meta: {
        role,
        label: ref.label || ref.name || '生成结果参考',
        description: String(ref.description || '').slice(0, 500),
        source: { type: 'history', historyId, index },
      },
    }
  }

  const err = new Error(`不支持的参考图类型：${type || '未知'}`)
  err.status = 400
  throw err
}

/**
 * 把角色引用展开成具体参考图：
 * - refIds 明确指定时按列表展开；
 * - refId 指定时只取该参考图；
 * - 否则按模式使用智能选图（主参考 + 互补参考，默认不带设定图拼图）。
 * 这样 UI 和后端 Agent 工具共用同一套角色参考语义。
 */
export function roleOverrideInstruction(override, compact = false) {
  const ov = override && typeof override === 'object' ? override : {}
  const parts = []
  if (ov.hair && String(ov.hair).trim()) parts.push('发型/发色改为：' + String(ov.hair).trim())
  if (ov.outfit && String(ov.outfit).trim()) parts.push('服装改为：' + String(ov.outfit).trim())
  if (ov.accessory && String(ov.accessory).trim()) parts.push('配饰改为：' + String(ov.accessory).trim())
  if (!parts.length) return ''
  if (compact) return parts.join('；')
  return `本次生成角色替换（仅本次生效，不改角色档案）：${parts.join('；')}。被替换的旧设定不要沿用，其余角色特征保持参考图与档案一致。`
}

export function expandRoleReference(ref, mode = '', options = {}) {
  if (!ref || typeof ref !== 'object' || ref.type !== 'role') return [ref]
  const roleId = String(ref.roleId || ref.id || '')
  const roleData = getRole(roleId)
  if (!roleData) return [ref]
  const override = ref.roleOverride && typeof ref.roleOverride === 'object' ? ref.roleOverride : null
  const identityOnly = options && options.identityOnly === true || !!(override && (override.outfit || override.accessory))
  const preferIdentity = (list) => {
    if (!identityOnly || !list.length) return list
    const portrait = list.find((item) => roleRefTypeOf(item) === 'portrait')
    return portrait ? [portrait] : [list[0]]
  }
  let chosen = []
  if (Array.isArray(ref.refIds) && ref.refIds.length) {
    const ids = new Set(ref.refIds.map(String))
    const selected = roleData.refs.filter((item) => ids.has(item.id))
    if (selected.length !== ids.size) {
      throw Object.assign(new Error(`角色「${roleData.name}」的参考图已失效，请重新选择`), { status: 400 })
    }
    chosen = preferIdentity(selected)
  } else if (ref.refId) {
    const one = rolePrimaryRef(roleData, String(ref.refId))
    if (one) chosen = identityOnly ? preferIdentity([one]) : [one]
    if (identityOnly && chosen.length && roleRefTypeOf(chosen[0]) !== 'portrait') {
      const portrait = roleData.refs.find((item) => roleRefTypeOf(item) === 'portrait')
      if (portrait) chosen = [portrait]
    }
  } else {
    chosen = pickRoleRefsForMode(roleData, mode, { identityOnly })
  }
  if (!chosen.length) return [ref]
  const explicitLabel = ref.refId && ref.label ? ref.label : ''
  const overrideDescription = '仅参考角色脸部、发型与体型，服装与动作以画面描述为准，不复刻参考图服装姿势'
  const overrideText = override ? roleOverrideInstruction(override) : ''
  return chosen.map((item) => ({
    ...ref,
    type: 'role',
    roleId: roleData.id,
    refId: item.id,
    name: ref.name || roleData.name,
    label: explicitLabel || item.label || item.refRole || ref.label || roleData.name,
    description: overrideText || (identityOnly ? (ref.description || overrideDescription) : (ref.description || roleRefUseHint(item).description)),
  }))
}

export function expandRoleReferences(refs, mode = '', options = {}) {
  const out = []
  for (const ref of refs) out.push(...expandRoleReference(ref, mode, options))
  return out
}

/** 只解析参考图元信息，不读取图片字节；用于提示词预览等不需要图片数据的场景。 */
export function resolveRefMeta(ref, slotRole = '', options = {}) {
  return resolveRefTarget(ref, slotRole, options).meta
}

/** 解析前端传来的 ref 引用，返回带 data URI 的 Provider 输入。 */
export function resolveRef(ref, slotRole = '', options = {}) {
  const target = resolveRefTarget(ref, slotRole, options)
  const buf = readFileSync(target.file)
  return {
    ...target.meta,
    dataUri: dataUriOf(buf),
  }
}

/** 清理超过 24 小时的临时参考图；启动时调用一次。 */
export function cleanupTempRefs(maxAgeMs = 24 * 60 * 60 * 1000) {
  const dir = tmpRoot()
  if (!existsSync(dir)) return 0
  let removed = 0
  const now = Date.now()
  try {
    for (const name of readdirSync(dir)) {
      const abs = path.join(dir, name)
      try {
        const st = statSync(abs)
        if (st.isFile() && now - st.mtimeMs > maxAgeMs) {
          unlinkSync(abs)
          removed++
        }
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return removed
}
