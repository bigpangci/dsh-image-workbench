import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { importBackupZip, parseBackupZip } from '../lib/backup.js'
import { __resetConfigCacheForTest, getConfig, loadConfig } from '../lib/config.js'
import { createHandler } from '../lib/http.js'
import { appendHistory, findHistory, setHistoryFavorite } from '../lib/history.js'
import { categoryDir, invalidateLibrary } from '../lib/library.js'
import { cleanupMaintenance } from '../lib/maintenance.js'
import {
  __setDshHomeForTest, __setRootForTest, clearStorageCache, ensureDirs, outputsRoot, storageInfo, studioRoot, workbenchRoot,
} from '../lib/paths.js'
import {
  addShots, createProject, getProjectsLoadWarning, invalidateProjectsCache, listProjects, updateShot,
} from '../lib/projects.js'
import { updateStorageSettings } from '../lib/storage.js'
import { __clearTaskCacheForTest, getTask, saveTask } from '../lib/tasks.js'
import {
  createTemplate, getTemplatesLoadWarning, invalidateTemplatesCache, listTemplates,
} from '../lib/templates.js'
import { PNG_1X1, cleanupRoot, makeTempRoot } from './helpers.mjs'

async function withServer(fn) {
  const dir = makeTempRoot()
  const handler = createHandler()
  const server = createServer((req, res) => { handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await fn({ base, dir })
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
    cleanupRoot(dir)
  }
}

function setupStorageHome() {
  const base = mkdtempSync(path.join(os.tmpdir(), 'dsh-iwb-batch3-storage-'))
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

test('backup includes projects and templates, and imports merge them with conflict rename', async () => {
  await withServer(async ({ base }) => {
    const project = await fetch(`${base}/api/image-workbench/projects`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '霓虹项目', brief: '雨夜街道', styleKeywords: '霓虹,胶片' }),
    }).then((r) => r.json())
    const finalShot = addShots(project.project.id, [{ title: '街角定稿', prompt: '雨夜街角霓虹' }]).shots[0]
    appendHistory({ id: 'final-backup-hist', status: 'done', prompt: '雨夜街角霓虹', files: ['final-backup.png'] })
    writeFileSync(path.join(outputsRoot(), 'final-backup.png'), PNG_1X1)
    updateShot(project.project.id, finalShot.id, {
      historyId: 'final-backup-hist', candidateHistoryIds: ['final-backup-hist'], finalHistoryId: 'final-backup-hist',
    })
    const template = await fetch(`${base}/api/image-workbench/templates`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '霓虹提示词', prompt: '雨夜霓虹街道，电影感' }),
    }).then((r) => r.json())
    assert.ok(project.project && project.project.id)
    assert.ok(template.template && template.template.id)

    const res = await fetch(`${base}/api/image-workbench/backup/export`)
    assert.equal(res.status, 200)
    const buf = Buffer.from(await res.arrayBuffer())
    const files = parseBackupZip(buf)
    assert.ok(files.has('projects.json'))
    assert.ok(files.has('prompt-templates.json'))
    const manifest = JSON.parse(files.get('manifest.json').toString('utf8'))
    assert.equal(manifest.includes.includes('projects'), true)
    assert.equal(manifest.includes.includes('templates'), true)
    assert.equal(manifest.includes.includes('final-outputs'), true)
    assert.equal(manifest.includes.includes('final-history'), true)
    assert.equal(files.has('outputs/final-backup.png'), true)
    assert.match(files.get('history.jsonl').toString('utf8'), /final-backup-hist/)
    assert.equal((getConfig().presets.find((p) => p.providerId === 'ark-seedream') || {}).apiKey || '', '')

    const imported = importBackupZip(buf)
    assert.equal(imported.ok, true)
    assert.equal(imported.projectsImported, 1)
    assert.equal(imported.templatesImported, 1)
    const projects = listProjects()
    assert.equal(projects.length, 2)
    assert.ok(projects.some((p) => p.name.includes('（导入）')))
    assert.ok(projects.some((p) => p.styleKeywords === '霓虹,胶片'))
    const templates = listTemplates()
    assert.equal(templates.length, 2)
    assert.ok(templates.some((t) => t.name.includes('（导入）')))
    assert.ok(templates.some((t) => t.prompt === '雨夜霓虹街道，电影感'))
  })
})

test('retention cleanup prunes old history/tasks while keeping favorites and running records', () => {
  const dir = makeTempRoot()
  try {
    const oldIso = '2020-01-01T00:00:00.000Z'
    const oldMs = Date.parse(oldIso)
    const oldRel = 'old-h.png'
    const oldAbs = path.join(outputsRoot(), oldRel)
    writeFileSync(oldAbs, PNG_1X1)
    appendHistory({ id: 'old-h', status: 'done', prompt: '旧图', files: [oldRel], createdAt: oldIso })
    const finalRel = 'old-final.png'
    const finalAbs = path.join(outputsRoot(), finalRel)
    writeFileSync(finalAbs, PNG_1X1)
    appendHistory({ id: 'old-final', status: 'done', prompt: '项目定稿图', files: [finalRel], createdAt: oldIso })
    const project = createProject({ name: '定稿保护项目' })
    const shot = addShots(project.id, [{ title: '镜头 1', prompt: '定稿图', mode: 'free' }]).shots[0]
    updateShot(project.id, shot.id, { historyId: 'old-final', finalHistoryId: 'old-final', status: 'done' })
    appendHistory({ id: 'fav-h', status: 'done', prompt: '收藏图', createdAt: oldIso })
    appendHistory({ id: 'run-h', status: 'running', prompt: '运行图', createdAt: oldIso })
    appendHistory({ id: 'new-h', status: 'done', prompt: '新图', createdAt: new Date().toISOString() })
    setHistoryFavorite('fav-h', true)
    saveTask({ id: 'old-t', kind: 'generate', status: 'done', stage: '完成', createdAt: oldMs })
    saveTask({ id: 'run-t', kind: 'generate', status: 'running', stage: '生成中', createdAt: oldMs })
    saveTask({ id: 'new-t', kind: 'generate', status: 'done', stage: '完成', createdAt: Date.now() })

    const result = cleanupMaintenance({ mode: 'expired', historyDays: 30, tasksDays: 30 })
    assert.equal(result.retention.history.pruned, 1)
    assert.equal(result.retention.history.skippedProtected, 1)
    assert.equal(result.retention.tasks.pruned, 1)
    assert.equal(result.retention.history.freedBytes >= PNG_1X1.length, true)
    assert.equal(result.freedBytes >= PNG_1X1.length, true)
    assert.equal(existsSync(oldAbs), false)
    assert.equal(findHistory('old-h'), null)
    assert.ok(findHistory('old-final'))
    assert.equal(existsSync(finalAbs), true)
    assert.ok(findHistory('fav-h'))
    assert.equal(findHistory('run-h').status, 'running')
    assert.ok(findHistory('new-h'))
    assert.equal(getTask('old-t'), null)
    assert.equal(getTask('run-t').status, 'running')
    assert.ok(getTask('new-t'))

    // 默认不传保留天数时不应删除旧记录
    const untouched = cleanupMaintenance({ mode: 'expired' })
    assert.equal(untouched.retention.history, undefined)
    assert.equal(untouched.retention.tasks, undefined)
    assert.ok(findHistory('new-h'))
    assert.ok(getTask('new-t'))
  } finally {
    __clearTaskCacheForTest()
    cleanupRoot(dir)
  }
})

test('storage migration moves history trash and warns about legacy custom library dirs', () => {
  const t = setupStorageHome()
  try {
    const oldRoot = storageInfo().root
    const oldHistoryTrash = path.join(oldRoot, '.trash', 'history')
    mkdirSync(oldHistoryTrash, { recursive: true })
    writeFileSync(path.join(oldHistoryTrash, 'old-history.png'), PNG_1X1)
    const legacyDir = path.join(t.base, 'legacy-outfits')
    writeFileSync(path.join(oldRoot, 'config.json'), JSON.stringify({ dirs: { outfits: legacyDir } }))

    const newRoot = path.join(t.base, 'moved-root')
    const result = updateStorageSettings({ root: newRoot, libraryDir: '', outputsDir: '', migrate: true })
    assert.equal(storageInfo().root, newRoot)
    assert.equal(existsSync(path.join(newRoot, '.trash', 'history', 'old-history.png')), true)
    assert.equal(result.warnings.some((w) => w.includes('按分类自定义') && w.includes(legacyDir)), true)
  } finally { t.cleanup() }
})

test('legacy library config cache refreshes when the legacy config changes', () => {
  const dir = makeTempRoot()
  try {
    const legacy = path.join(studioRoot(), 'config.json')
    const d1 = path.join(dir, 'legacy-a')
    const d2 = path.join(dir, 'legacy-b')
    writeFileSync(legacy, JSON.stringify({ dirs: { outfits: d1 } }))
    invalidateLibrary()
    assert.equal(categoryDir('outfits'), path.resolve(d1))
    writeFileSync(legacy, `${JSON.stringify({ dirs: { outfits: d2 } })}  `)
    assert.equal(categoryDir('outfits'), path.resolve(d2))
  } finally { cleanupRoot(dir) }
})

test('projects and templates caches refresh on external changes and preserve corrupt files', () => {
  const dir = makeTempRoot()
  try {
    createProject({ name: '缓存项目', brief: '初始' })
    createTemplate({ name: '缓存模板', prompt: '初始提示词' })
    const pFile = path.join(workbenchRoot(), 'projects.json')
    const tFile = path.join(workbenchRoot(), 'prompt-templates.json')

    const pRaw = JSON.parse(readFileSync(pFile, 'utf8'))
    pRaw[0].name = '外部更新后的项目名称'
    writeFileSync(pFile, JSON.stringify(pRaw, null, 2))
    assert.equal(listProjects()[0].name, '外部更新后的项目名称')

    const tRaw = JSON.parse(readFileSync(tFile, 'utf8'))
    tRaw[0].name = '外部更新后的模板名称'
    writeFileSync(tFile, JSON.stringify(tRaw, null, 2))
    assert.equal(listTemplates()[0].name, '外部更新后的模板名称')

    writeFileSync(pFile, '{broken project json')
    assert.deepEqual(listProjects(), [])
    assert.match(getProjectsLoadWarning(), /项目文件无法读取或解析/)
    assert.ok(readdirSync(workbenchRoot()).some((name) => name.startsWith('projects.json.corrupt-')))

    writeFileSync(tFile, '{broken template json')
    assert.deepEqual(listTemplates(), [])
    assert.match(getTemplatesLoadWarning(), /模板文件无法读取或解析/)
    assert.ok(readdirSync(workbenchRoot()).some((name) => name.startsWith('prompt-templates.json.corrupt-')))
  } finally {
    invalidateProjectsCache()
    invalidateTemplatesCache()
    cleanupRoot(dir)
  }
})
