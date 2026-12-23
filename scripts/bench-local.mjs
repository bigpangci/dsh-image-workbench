/**
 * 本地性能基线：生成脱敏临时夹具（默认 1 万条历史 / 3000 素材 / 100 镜项目），
 * 同机测三轮冷启动与热切换，输出中位数/最慢值与内存基线。不访问真实 DSH 数据目录。
 *
 * 用法：node scripts/bench-local.mjs [--quick] [--keep] [--out docs/benchmarks/local-baseline.json]
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

const args = process.argv.slice(2)
const QUICK = args.includes('--quick')
const KEEP = args.includes('--keep')
const outIndex = args.indexOf('--out')
const OUT = path.resolve(outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : 'docs/benchmarks/local-baseline.json')
const HISTORY_COUNT = QUICK ? 1000 : 10000
const ASSET_COUNT = QUICK ? 300 : 3000
const SHOT_COUNT = QUICK ? 30 : 100
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nX0AAAAASUVORK5CYII=',
  'base64',
)

const tmp = mkdtempSync(path.join(os.tmpdir(), 'dsh-iwb-bench-'))
const { __setRootForTest, ensureDirs, workbenchRoot, historyPath, libraryRoot } = await import('../lib/paths.js')
const { __resetConfigCacheForTest, loadConfig } = await import('../lib/config.js')
const { queryHistory, invalidateHistoryCache } = await import('../lib/history.js')
const { CATEGORIES, invalidateLibrary, queryLibrary, scanAll } = await import('../lib/library.js')
const { addShots, createProject, invalidateProjectsCache, listProjects } = await import('../lib/projects.js')

function median(values) {
  const list = values.slice().sort((a, b) => a - b)
  if (!list.length) return 0
  const mid = Math.floor(list.length / 2)
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2
}
function stats(values) {
  return { median: Number(median(values).toFixed(2)), max: Number(Math.max(...values).toFixed(2)), runs: values.map((v) => Number(v.toFixed(2))) }
}
function timed(fn) {
  const start = performance.now()
  const value = fn()
  return { ms: performance.now() - start, value }
}
function dirBytes(dir) {
  let total = 0
  const walk = function (current) {
    let entries = []
    try { entries = readdirSync(current, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (entry.isDirectory()) walk(path.join(current, entry.name))
      else if (entry.isFile()) { try { total += statSync(path.join(current, entry.name)).size } catch { /* ignore */ } }
    }
  }
  walk(dir)
  return total
}

let fixtureMs = 0
try {
  __setRootForTest(tmp)
  __resetConfigCacheForTest()
  loadConfig()
  ensureDirs()

  const fixtureStart = performance.now()
  const lines = []
  for (let i = 0; i < HISTORY_COUNT; i++) {
    lines.push(JSON.stringify({
      id: `bench-h-${i}`, status: 'done', files: [`2026-12/bench-${i}.png`],
      prompt: `场景 ${i % 200} 测试提示词`, fullPrompt: `场景 ${i % 200} 测试提示词 详细描述`, apiPrompt: `场景 ${i % 200}`,
      mode: i % 3 === 0 ? 'character' : 'free', aspect: ['1:1', '3:4', '16:9'][i % 3], resolution: '1K',
      model: 'bench-model', presetId: 'bench-preset', createdAt: new Date(Date.now() - i * 1000).toISOString(),
      favorite: i % 17 === 0, refs: [{ role: 'character', label: '角色参考', roleVersion: 'v1' }],
    }))
  }
  writeFileSync(historyPath(), lines.join('\n') + '\n', 'utf8')

  for (let i = 0; i < ASSET_COUNT; i++) {
    const category = CATEGORIES[i % CATEGORIES.length]
    const dir = path.join(libraryRoot(), category)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, `bench-asset-${String(i).padStart(5, '0')}.png`), PNG_1X1)
  }

  const project = createProject({ name: '性能基线项目', brief: '100 镜基线', type: 'film' })
  const shotInputs = Array.from({ length: SHOT_COUNT }, (_, i) => ({
    title: '镜头 ' + (i + 1), prompt: '镜头 ' + (i + 1) + ' 的画面描述', mode: 'free', aspect: '16:9', resolution: '1K',
  }))
  addShots(project.id, shotInputs)
  fixtureMs = performance.now() - fixtureStart

  const coldLabels = ['history-cold', 'library-cold', 'projects-cold', 'first-screen-cold']
  const coldRuns = {}
  for (const label of coldLabels) coldRuns[label] = []
  for (let run = 0; run < 3; run++) {
    invalidateHistoryCache()
    coldRuns['history-cold'].push(timed(() => queryHistory({ limit: 30, offset: 0 })).ms)
    invalidateLibrary()
    coldRuns['library-cold'].push(timed(() => scanAll(true)).ms)
    invalidateProjectsCache()
    coldRuns['projects-cold'].push(timed(() => listProjects()).ms)
    invalidateHistoryCache()
    invalidateLibrary()
    invalidateProjectsCache()
    coldRuns['first-screen-cold'].push(timed(() => {
      listProjects()
      scanAll(true)
      queryHistory({ limit: 30, offset: 0 })
      queryLibrary({ limit: 120, offset: 0, sort: 'recent' })
    }).ms)
  }

  const hot = {
    'history-filter': [], 'history-page': [], 'library-query': [], 'project-switch': [], 'hot-switch-cycle': [],
  }
  const rssBeforeHot = process.memoryUsage().rss
  for (let run = 0; run < 3; run++) {
    for (let i = 0; i < 20; i++) {
      hot['history-filter'].push(timed(() => queryHistory({ limit: 30, filter: { query: '场景 ' + (i % 200) } })).ms)
      hot['history-page'].push(timed(() => queryHistory({ limit: 30, offset: i * 30 })).ms)
      hot['library-query'].push(timed(() => queryLibrary({ limit: 120, offset: 0, query: '素材', sort: 'recent' })).ms)
      hot['project-switch'].push(timed(() => listProjects()).ms)
      hot['hot-switch-cycle'].push(timed(() => {
        listProjects()
        queryHistory({ limit: 30, filter: { query: '场景 ' + (i % 200) } })
        queryLibrary({ limit: 120, query: '素材', sort: 'recent' })
      }).ms)
    }
  }
  const memory = process.memoryUsage()
  let disk = null
  try {
    const fsStats = statfsSync(tmp)
    disk = { freeBytes: Number(fsStats.bavail) * Number(fsStats.bsize), totalBytes: Number(fsStats.blocks) * Number(fsStats.bsize) }
  } catch { /* 某些文件系统不支持 statfs */ }
  const cpus = os.cpus() || []
  const report = {
    generatedAt: new Date().toISOString(),
    quick: QUICK,
    machine: {
      platform: process.platform, release: os.release(), arch: process.arch,
      cpuModel: cpus[0] && cpus[0].model ? cpus[0].model : '', cpuCount: cpus.length,
      totalMemMB: Math.round(os.totalmem() / 1024 / 1024), node: process.version,
    },
    storage: {
      rootHint: 'temp fixture (cleaned unless --keep)', fixtureDir: KEEP ? tmp : undefined,
      fixtureBytes: dirBytes(tmp), disk,
    },
    fixture: { histories: HISTORY_COUNT, assets: ASSET_COUNT, projectShots: SHOT_COUNT, generateMs: Number(fixtureMs.toFixed(2)) },
    cold: Object.fromEntries(Object.entries(coldRuns).map(([k, v]) => [k, stats(v)])),
    hot: Object.fromEntries(Object.entries(hot).map(([k, v]) => [k, stats(v)])),
    memory: {
      rssMB: Math.round(memory.rss / 1024 / 1024),
      heapUsedMB: Math.round(memory.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(memory.heapTotal / 1024 / 1024),
      hotSwitchesRssDeltaMB: Math.round((memory.rss - rssBeforeHot) / 1024 / 1024 * 10) / 10,
    },
    notes: [
      'Timing covers host store reads (history JSONL load/filter, library folder scan, project list) and first-screen aggregation; browser render timing is not included.',
      'Cold runs invalidate store caches before each measurement; hot runs use warm caches and reuse a cycle representative of workspace switching.',
    ],
  }
  mkdirSync(path.dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8')
  console.log(JSON.stringify(report, null, 2))
  console.log('\nBaseline saved: ' + OUT)
} finally {
  __setRootForTest('')
  if (!KEEP) {
    try { rmSync(tmp, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}
