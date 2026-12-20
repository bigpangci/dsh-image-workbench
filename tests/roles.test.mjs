import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  addRoleRef, createRole, deleteRole, getRole, getRoleVersion, listRoleSummaries, listRoleTrash, listRoles, pickRoleRefsForMode, removeRoleRef,
  restoreRole, roleLibraryText, rolePromptIdentity, rolePromptPreview, roleRefDescription, roleRefFile, roleRefUseHint, rollbackRole, setFavorite, setPrimaryRef, updateRole, updateRoleRef, updateRoleRefs,
} from '../lib/roles.js'
import { saveEntry } from '../lib/library.js'
import { resolveRef } from '../lib/refs.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

test('role lifecycle: create, update versions, refs, rollback, favorite, delete', () => {
  const dir = makeTempRoot()
  try {
    const created = createRole({ name: '小鱼', appearance: '蓝发少女，猫尾', face: '鹅蛋脸，金色瞳孔', hair: '蓝灰长发', tags: '蓝发, 少女', favorite: true })
    assert.ok(created.id.startsWith('role-'))
    assert.equal(created.name, '小鱼')
    assert.equal(created.status, '草稿')
    assert.equal(created.versions.length, 1)
    assert.equal(created.versions[0].version, 'v1')

    const v2 = updateRole(created.id, { face: '鹅蛋脸，金色瞳孔，鼻尖小巧', fixed: '蓝灰发色、金色瞳孔不可改变' }, '补充脸部锚点')
    assert.equal(v2.face, '鹅蛋脸，金色瞳孔，鼻尖小巧')
    assert.equal(v2.versions.length, 2)
    assert.equal(v2.versions[1].version, 'v2')

    const v3 = addRoleRef(created.id, { label: '脸部特写', refRole: '脸部', dataUrl, primary: true })
    assert.equal(v3.refs.length, 1)
    assert.equal(v3.refs[0].primary, true)
    assert.equal(v3.refs[0].label, '脸部特写')
    assert.equal(v3.refs[0].origin, 'upload')
    assert.ok(roleRefFile(created.id, v3.refs[0].id))

    const v4 = addRoleRef(created.id, { label: '正面', refRole: '三视图', dataUrl })
    assert.equal(v4.refs.length, 2)
    assert.equal(v4.refs.find((r) => r.primary).label, '脸部特写')

    const v5 = setPrimaryRef(created.id, v4.refs[1].id)
    assert.equal(v5.refs.find((r) => r.primary).id, v4.refs[1].id)
    // 设主参考不产生新版本
    assert.equal(v5.versions.length, v4.versions.length)

    const v6 = removeRoleRef(created.id, v4.refs[1].id)
    assert.equal(v6.refs.length, 1)
    assert.equal(v6.refs[0].primary, true)

    const restored = rollbackRole(created.id, 'v3')
    assert.equal(restored.refs.length, 1)
    assert.equal(restored.refs[0].label, '脸部特写')
    assert.equal(restored.face, '鹅蛋脸，金色瞳孔，鼻尖小巧')
    assert.ok(restored.versions.length > v6.versions.length)
    assert.equal(restored.versions[restored.versions.length - 1].note, '回滚到 v3')

    const fav = setFavorite(created.id, false)
    assert.equal(fav.favorite, false)
    assert.ok(listRoles().some((r) => r.id === created.id))

    const desc = roleRefDescription(getRole(created.id))
    assert.ok(desc.includes('小鱼'))
    assert.ok(desc.includes('外观描述：蓝发少女，猫尾'))
    assert.ok(desc.includes('蓝灰长发'))
    assert.ok(desc.includes('固定特征'))

    const resolved = resolveRef({ type: 'role', roleId: created.id, role: 'character' })
    assert.equal(resolved.role, 'character')
    assert.match(resolved.dataUri, /^data:image\/png;base64,/)
    assert.equal(resolved.label, '小鱼')
    assert.ok(resolved.description.includes('鹅蛋脸'))

    assert.equal(deleteRole(created.id).ok, true)
    assert.equal(getRole(created.id), null)
    assert.equal(listRoles().some((r) => r.id === created.id), false)
  } finally { cleanupRoot(dir) }
})

test('role locks, prompt preview, dead legacy fields and outfit safety', () => {
  const dir = makeTempRoot()
  try {
    const outfit = saveEntry({ category: 'outfits', name: '学院制服', description: '深蓝水手服', images: [{ name: 'a', dataUrl }] })
    const role = createRole({
      name: '设定角色', appearance: '银发红瞳的少女', face: '鹅蛋脸', hair: '银白长发',
      defaultOutfitId: outfit.id, hairVariants: '双马尾 / 长发', situational: '雨天穿雨衣',
    })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const identity = rolePromptIdentity(getRole(role.id))
    assert.match(identity, /必须保持：脸型\/五官、发型\/发色、服装/)
    assert.match(identity, /学院制服/)
    assert.doesNotMatch(identity, /双马尾|雨天穿雨衣/)

    const updated = updateRole(role.id, { locks: ['face', 'outfit'] })
    const lockedOnly = rolePromptIdentity(updated)
    assert.match(lockedOnly, /必须保持：脸型\/五官、服装/)
    assert.doesNotMatch(lockedOnly, /必须保持：[^；]*发型/)

    const preview = rolePromptPreview({ ...updated, appearance: '银发红瞳的少女'.repeat(80) })
    assert.equal(preview.clipped, true)
    assert.match(preview.identity, /角色固定设定|必须保持/)
    assert.ok(preview.warnings.some((w) => w.includes('超过')))

    const outfitFree = createRole({ name: '无服饰角色', appearance: '黑发少女' })
    updateRole(outfitFree.id, { locks: [] })
    assert.doesNotMatch(rolePromptIdentity(getRole(outfitFree.id)), /必须保持/)

    const wardrobe = resolveRef({ type: 'role', roleId: role.id, role: 'character' }, 'character', { mode: 'wardrobe' })
    assert.doesNotMatch(wardrobe.description, /学院制服|默认服饰/)
    const wardrobeRoleOnly = resolveRef({ type: 'role', roleId: role.id, role: 'character' }, 'character', { mode: 'wardrobe', wardrobeNoBase: true })
    assert.doesNotMatch(wardrobeRoleOnly.description, /学院制服|默认服饰/)
    assert.match(wardrobeRoleOnly.description, /姿势与构图可参考角色参考图/)
    const character = resolveRef({ type: 'role', roleId: role.id, role: 'character' }, 'character', { mode: 'character' })
    assert.match(character.description, /学院制服/)
  } finally { cleanupRoot(dir) }
})

test('role version snapshots are readable and default outfit links to library asset', () => {
  const dir = makeTempRoot()
  try {
    const outfit = saveEntry({ category: 'outfits', name: '学院制服', description: '深蓝水手服', images: [{ name: 'a', dataUrl }] })
    const role = createRole({ name: '服饰联动', defaultOutfitId: outfit.id, defaultOutfit: '旧文本' })
    updateRole(role.id, { face: '鹅蛋脸' }, 'v2 note')
    const v1 = getRoleVersion(role.id, 'v1')
    assert.equal(v1.name, '服饰联动')
    assert.equal(v1.face, '')
    assert.equal(v1.defaultOutfitId, outfit.id)
    assert.equal(getRoleVersion(role.id, 'v2').face, '鹅蛋脸')
    const desc = roleRefDescription(getRole(role.id))
    assert.ok(desc.includes('学院制服'))
    assert.ok(desc.includes('深蓝水手服'))
    assert.throws(() => getRoleVersion(role.id, 'v99'), /不存在/)
  } finally { cleanupRoot(dir) }
})

test('locked roles reject edits, ref changes and rollback until unlocked', () => {
  const dir = makeTempRoot()
  try {
    const locked = createRole({ name: '锁定角色', status: '已锁定', face: '圆脸' })
    assert.throws(() => updateRole(locked.id, { face: '长脸' }), /已锁定/)
    assert.throws(() => addRoleRef(locked.id, { label: 'a', dataUrl }), /已锁定/)
    assert.throws(() => removeRoleRef(locked.id, 'ref-missing'), /已锁定/)
    assert.equal(getRole(locked.id).face, '圆脸')
    const unlocked = updateRole(locked.id, { status: '可用', face: '长脸' })
    assert.equal(unlocked.status, '可用')
    assert.equal(unlocked.face, '长脸')
    const relocked = updateRole(unlocked.id, { status: '已锁定' })
    assert.equal(relocked.status, '已锁定')
    assert.throws(() => rollbackRole(relocked.id, 'v1'), /已锁定/)
    // 收藏仍允许（不改变角色设定）
    const fav = setFavorite(relocked.id, true)
    assert.equal(fav.favorite, true)
  } finally { cleanupRoot(dir) }
})

test('deleted roles go to trash and can be listed and restored', () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '回收测试角色', tags: '回收, 测试' })
    addRoleRef(role.id, { label: '脸部', refRole: '脸部', dataUrl, primary: true })
    deleteRole(role.id)
    const trash = listRoleTrash()
    assert.equal(trash.length, 1)
    assert.equal(trash[0].name, '回收测试角色')
    assert.equal(trash[0].refs, 1)
    assert.equal(getRole(role.id), null)

    const restored = restoreRole(trash[0].trashId)
    assert.equal(restored.id, role.id)
    assert.equal(restored.name, '回收测试角色')
    assert.equal(restored.refs.length, 1)
    assert.equal(listRoleTrash().length, 0)
    assert.throws(() => restoreRole(trash[0].trashId), /不存在/)
    assert.throws(() => restoreRole('../bad'), /非法/)
  } finally { cleanupRoot(dir) }
})

test('role creation accepts initial reference images', () => {
  const dir = makeTempRoot()
  try {
    const created = createRole({
      name: '参考创建',
      appearance: '银发少女',
      refs: [
        { dataUrl, name: 'front.png', label: '正面', refRole: '脸部' },
        { dataUrl, name: 'side.png', label: '侧面', refRole: '参考图', primary: true },
        { dataUrl, name: 'extra.png', label: '多余主参考', refRole: '参考图', primary: true },
      ],
    })
    assert.equal(created.refs.length, 3)
    assert.equal(created.versions.length, 1)
    assert.equal(created.versions[0].note, '初始角色设定与参考图')
    assert.equal(created.refs.find((r) => r.primary).label, '侧面')
    assert.equal(created.refs[0].origin, 'upload')
    assert.ok(roleRefFile(created.id, created.refs[0].id))
    assert.ok(roleRefFile(created.id, created.refs[1].id))

    const before = listRoles().length
    assert.throws(() => createRole({ name: '坏参考', refs: [{ dataUrl: 'nope' }] }), /data URL/)
    assert.equal(listRoles().length, before)
  } finally { cleanupRoot(dir) }
})

test('role summaries: lightweight fields, query/favorite filters, pagination and cache invalidation', () => {
  const dir = makeTempRoot()
  try {
    const a = createRole({ name: '霜蓝', appearance: '蓝发少女', tags: '冷色', favorite: true })
    const b = createRole({ name: '赤羽', appearance: '红发剑士', tags: '暖色' })
    const c = createRole({ name: '旧名字', appearance: '绿发旅人', tags: '自然' })
    addRoleRef(b.id, { label: '主参考', refRole: '脸部', dataUrl, primary: true })
    addRoleRef(b.id, { label: '全身', refRole: '全身', dataUrl })
    addRoleRef(b.id, { label: '表情', refRole: '表情', dataUrl })
    addRoleRef(b.id, { label: '转面板', refRole: '转面板', dataUrl })

    const page = listRoleSummaries({ limit: 2, offset: 0 })
    assert.equal(page.total, 3)
    assert.equal(page.roles.length, 2)
    assert.equal(Array.isArray(page.roles[0].refs), true)
    assert.equal(Object.hasOwn(page.roles[0], 'persona'), false)
    assert.equal(Object.hasOwn(page.roles[0].refs[0], 'dataUrl'), false)

    const filtered = listRoleSummaries({ query: '红发', limit: 10 })
    assert.equal(filtered.total, 1)
    assert.equal(filtered.roles[0].id, b.id)
    assert.equal(filtered.roles[0].refsCount, 4)
    assert.deepEqual(filtered.roles[0].refs.map((r) => r.label), ['主参考', '全身', '表情', '转面板'])
    assert.equal(filtered.roles[0].refs.filter((r) => r.primary).length, 1)
    assert.equal(filtered.roles[0].primaryRef.label, '主参考')
    assert.ok(filtered.roles[0].description.includes('红发剑士'))

    const favs = listRoleSummaries({ favorite: true, limit: 10 })
    assert.equal(favs.total, 1)
    assert.equal(favs.roles[0].id, a.id)

    const second = listRoleSummaries({ limit: 2, offset: 2 })
    assert.equal(second.roles.length, 1)
    assert.ok([a.id, b.id, c.id].includes(second.roles[0].id))

    updateRole(c.id, { name: '新名字' }, '改名')
    const updated = listRoleSummaries({ query: '新名字', limit: 10 })
    assert.equal(updated.total, 1)
    assert.equal(updated.roles[0].id, c.id)
    assert.equal(listRoleSummaries({ query: '旧名字' }).total, 0)
  } finally { cleanupRoot(dir) }
})

test('role reference types accept pose and role_library exposes ref ids and types', () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '姿势角色', appearance: '银发少女' })
    addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '战斗姿势', refRole: '姿势', dataUrl })
    const chars = getRole(role.id).refs
    assert.equal(chars[1].refRole, '姿势')
    assert.match(roleRefUseHint(chars[1]).description, /动作与体态/)
    const detail = roleLibraryText({ id: role.id })
    assert.match(detail, new RegExp(`\\[refId: ${chars[0].id}\\] 头像 · 类型：头像 · 主参考`))
    assert.match(detail, new RegExp(`\\[refId: ${chars[1].id}\\] 战斗姿势 · 类型：姿势`))
    const list = roleLibraryText({ query: '姿势角色' })
    assert.ok(list.includes(`refId:${chars[0].id}`))
    assert.ok(list.includes(`refId:${chars[1].id}`))
  } finally { cleanupRoot(dir) }
})

test('role smart selection picks primary plus complementary clean refs and excludes sheet assets', () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '选图测试' })
    addRoleRef(role.id, { label: '主参考', refRole: '头像', dataUrl, primary: true })
    addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    addRoleRef(role.id, { label: '表情', refRole: '表情', dataUrl })
    addRoleRef(role.id, { label: '转面板', refRole: '转面板', dataUrl })
    const full = getRole(role.id)
    const scene = pickRoleRefsForMode(full, 'character')
    assert.deepEqual(scene.map((r) => r.label), ['主参考', '全身'])
    assert.match(roleRefUseHint(scene[0]).description, /脸型/)
    assert.equal(pickRoleRefsForMode(full, 'edit').length, 1)
    setPrimaryRef(role.id, full.refs.find((r) => r.label === '全身').id)
    const bodyFirst = pickRoleRefsForMode(getRole(role.id), 'character')
    assert.deepEqual(bodyFirst.map((r) => r.label), ['全身', '主参考'])
  } finally { cleanupRoot(dir) }
})

test('role reference types can be edited in batch and baseline metadata follows primary', () => {
  const dir = makeTempRoot()
  try {
    const role = createRole({ name: '基准角色', appearance: '银发少女' })
    const first = addRoleRef(role.id, { label: '头像', refRole: '头像', dataUrl, primary: true })
    const firstId = first.refs[0].id
    const second = addRoleRef(role.id, { label: '全身', refRole: '全身', dataUrl })
    const secondId = second.refs[1].id
    const before = getRole(role.id)
    assert.equal(before.baseline.refId, firstId)
    assert.equal(before.baseline.source, 'manual')

    const changed = updateRoleRef(role.id, secondId, { refRole: '服装', label: '服装参考' })
    assert.equal(changed.refs.find((r) => r.id === secondId).refRole, '服装')
    assert.equal(changed.refs.find((r) => r.id === secondId).label, '服装参考')
    assert.equal(changed.versions.length, before.versions.length + 1)
    assert.match(changed.versions[changed.versions.length - 1].note, /修改参考图类型/)

    const batch = updateRoleRefs(role.id, [
      { refId: firstId, refRole: '脸部' },
      { refId: secondId, refRole: '姿势' },
    ], '批量整理类型')
    assert.equal(batch.refs.find((r) => r.id === firstId).refRole, '脸部')
    assert.equal(batch.refs.find((r) => r.id === secondId).refRole, '姿势')
    assert.equal(batch.versions[batch.versions.length - 1].note, '批量整理类型')

    const primary = setPrimaryRef(role.id, secondId)
    assert.equal(primary.refs.find((r) => r.primary).id, secondId)
    assert.equal(primary.baseline.refId, secondId)
    assert.equal(primary.baseline.source, 'manual')
    assert.throws(() => updateRoleRef(role.id, 'ref-missing', { refRole: '头像' }), /参考图不存在/)
    const locked = updateRole(role.id, { status: '已锁定' })
    assert.throws(() => updateRoleRef(locked.id, secondId, { refRole: '头像' }), /已锁定/)
  } finally { cleanupRoot(dir) }
})

test('role APIs validate inputs and missing ids', () => {
  const dir = makeTempRoot()
  try {
    assert.throws(() => getRole('../x'), /非法的/)
    assert.throws(() => updateRole('role-missing', { name: 'x' }), /角色不存在/)
    const r = createRole({ name: 'A' })
    assert.throws(() => addRoleRef(r.id, { label: 'bad', dataUrl: 'nope' }), /data URL/)
    assert.throws(() => addRoleRef(r.id, { label: 'bad', dataUrl: 'data:image/png;base64,' + Buffer.from('hello').toString('base64') }), /只支持/)
    assert.throws(() => setPrimaryRef(r.id, 'ref-missing'), /参考图不存在/)
    assert.throws(() => removeRoleRef(r.id, 'ref-missing'), /参考图不存在/)
    assert.throws(() => rollbackRole(r.id, '../x'), /版本号不合法/)
    assert.throws(() => rollbackRole(r.id, 'v99'), /不存在/)
    assert.ok(existsSync(dir))
  } finally { cleanupRoot(dir) }
})
