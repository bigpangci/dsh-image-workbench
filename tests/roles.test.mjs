import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'
import {
  addRoleRef, createRole, deleteRole, getRole, listRoles, removeRoleRef,
  roleRefDescription, roleRefFile, rollbackRole, setFavorite, setPrimaryRef, updateRole,
} from '../lib/roles.js'
import { resolveRef } from '../lib/refs.js'

const dataUrl = `data:image/png;base64,${PNG_1X1.toString('base64')}`

test('role lifecycle: create, update versions, refs, rollback, favorite, delete', () => {
  const dir = makeTempRoot()
  try {
    const created = createRole({ name: '小鱼', face: '鹅蛋脸，金色瞳孔', hair: '蓝灰长发', tags: '蓝发, 少女', favorite: true })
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
