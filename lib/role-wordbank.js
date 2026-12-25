/**
 * 角色词卡：内置精选词条 + 本地自定义词条。
 *
 * 存储位置：<workbenchRoot>/role-wordbank.json，形状 { version: 1, custom: { hair: [...], ... } }。
 * 只用于角色字段快速填入，不改变角色 schema 与生图链路。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { ensureDirs, restrictFilePermissions, workbenchRoot } from './paths.js'

const VERSION = 1
const MAX_WORD_LEN = 40
const MAX_CUSTOM_PER_GROUP = 80

const BUILTIN_GROUPS = [
  {
    key: 'hair',
    label: '发型',
    builtin: ['黑长直', '栗色短发', '高马尾', '双麻花辫', '羊毛卷', '低丸子头', '狼尾短发', '银白长发'],
  },
  {
    key: 'eyes',
    label: '眼睛',
    builtin: ['杏眼', '狐狸眼', '下垂眼', '桃花眼', '单眼皮', '双眼皮', '琥珀色瞳', '灰蓝色瞳'],
  },
  {
    key: 'face',
    label: '脸型',
    builtin: ['鹅蛋脸', '圆脸', '瓜子脸', '方下颌', '高鼻梁', '薄唇'],
  },
  {
    key: 'body',
    label: '体型',
    builtin: ['纤细', '苗条', '高挑', '娇小', '匀称', '健壮'],
  },
  {
    key: 'accessories',
    label: '标志配饰',
    builtin: ['黑框眼镜', '银色耳钉', '泪痣', '红色发带', '银色手环'],
  },
  {
    key: 'outfit',
    label: '默认服装',
    builtin: ['白衬衫', '黑色卫衣', '浅色针织衫', '格纹半身裙', '工装裤', '连衣裙'],
  },
]

const GROUP_KEYS = BUILTIN_GROUPS.map((group) => group.key)
const GROUP_BY_KEY = new Map(BUILTIN_GROUPS.map((group) => [group.key, group]))

let cache = { sig: '', value: null }

function fail(message, status = 400) { return Object.assign(new Error(message), { status }) }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

export function wordbankPath() {
  return path.join(workbenchRoot(), 'role-wordbank.json')
}

function fileSignature() {
  const file = wordbankPath()
  try {
    const st = statSync(file)
    return `${file}:${st.size}:${Math.floor(st.mtimeMs)}`
  } catch {
    return `${file}:missing`
  }
}

function preserveCorrupt(file) {
  try { copyFileSync(file, `${file}.corrupt-${Date.now()}`) } catch { /* ignore */ }
}

function cleanWord(value, strict = false) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return ''
  if (raw.length > MAX_WORD_LEN) {
    if (strict) throw fail(`词条不能超过 ${MAX_WORD_LEN} 个字符：${raw.slice(0, MAX_WORD_LEN)}…`, 400)
    return raw.slice(0, MAX_WORD_LEN)
  }
  return raw
}

/** 归一化磁盘上的自定义词条；坏值、未知分类与超限项静默忽略，不阻塞读取。 */
export function normalizeWordbankCustom(raw) {
  const src = isObj(raw) ? raw : {}
  const out = {}
  for (const key of GROUP_KEYS) {
    const list = Array.isArray(src[key]) ? src[key] : []
    const seen = new Set()
    const words = []
    for (const item of list) {
      if (typeof item !== 'string') continue
      const word = cleanWord(item, false)
      if (!word || seen.has(word)) continue
      seen.add(word)
      words.push(word)
      if (words.length >= MAX_CUSTOM_PER_GROUP) break
    }
    out[key] = words
  }
  return out
}

/** PUT 校验：未知分类、非数组、非字符串、超长与超量都返回中文 400 错误。 */
export function normalizeCustomForUpdate(key, rawCustom) {
  const groupKey = typeof key === 'string' ? key.trim() : ''
  if (!groupKey || !GROUP_BY_KEY.has(groupKey)) throw fail(`未知的词卡分类：${groupKey}`, 400)
  if (!Array.isArray(rawCustom)) throw fail('custom 必须是字符串数组', 400)
  const seen = new Set()
  const words = []
  for (const item of rawCustom) {
    if (typeof item !== 'string') throw fail('自定义词条必须是字符串', 400)
    const word = cleanWord(item, true)
    if (!word || seen.has(word)) continue
    seen.add(word)
    words.push(word)
    if (words.length > MAX_CUSTOM_PER_GROUP) {
      throw fail(`每个分类最多保存 ${MAX_CUSTOM_PER_GROUP} 个自定义词条`, 400)
    }
  }
  return { key: groupKey, custom: words }
}

function readCustom() {
  const file = wordbankPath()
  const sig = fileSignature()
  if (cache.value && cache.sig === sig) return cache.value
  if (!existsSync(file)) {
    cache = { sig, value: normalizeWordbankCustom({}) }
    return cache.value
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const src = isObj(parsed) && isObj(parsed.custom) ? parsed.custom : parsed
    cache = { sig, value: normalizeWordbankCustom(src) }
    return cache.value
  } catch {
    preserveCorrupt(file)
    cache = { sig, value: normalizeWordbankCustom({}) }
    return cache.value
  }
}

function writeCustom(custom) {
  ensureDirs()
  mkdirSync(workbenchRoot(), { recursive: true })
  const file = wordbankPath()
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  writeFileSync(tmp, `${JSON.stringify({ version: VERSION, updatedAt: new Date().toISOString(), custom }, null, 2)}\n`, 'utf8')
  restrictFilePermissions(tmp)
  renameSync(tmp, file)
  restrictFilePermissions(file)
  cache = { sig: fileSignature(), value: custom }
}

export function getRoleWordbank() {
  const custom = readCustom()
  return {
    ok: true,
    groups: BUILTIN_GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      builtin: group.builtin.slice(),
      custom: (custom[group.key] || []).slice(),
    })),
  }
}

export function updateRoleWordbank(body = {}) {
  const src = isObj(body) ? body : {}
  const normalized = normalizeCustomForUpdate(src.key, src.custom)
  const custom = normalizeWordbankCustom(readCustom())
  custom[normalized.key] = normalized.custom
  writeCustom(custom)
  return getRoleWordbank()
}

export function __resetRoleWordbankCacheForTest() {
  cache = { sig: '', value: null }
}

export const __test = {
  VERSION, MAX_WORD_LEN, MAX_CUSTOM_PER_GROUP, BUILTIN_GROUPS, GROUP_KEYS,
}
