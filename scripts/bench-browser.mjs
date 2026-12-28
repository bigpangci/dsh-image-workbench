#!/usr/bin/env node
/**
 * 浏览器渲染基线：用本机 Edge/Chrome headless + CDP 加载插件样式与 1 万历史 / 3000 素材 / 100 镜夹具，
 * 记录首屏构建、连续切换周期、切换后内存变化和滚回原选中项结果。不访问真实 DSH 数据目录。
 *
 * 夹具使用真实浏览器 DOM 与插件 CSS 变量/卡片类，不依赖第三方 React 运行时，因此数值代表浏览器
 * 布局与脚本开销，不代表真实 React 组件树的全部成本；真实组件交互由 tests/browser/boot-smoke.mjs 覆盖。
 *
 * 用法：node scripts/bench-browser.mjs [--quick] [--out docs/benchmarks/browser-baseline.json]
 * 找不到浏览器时输出 SKIP 并退出 0（可用 BROWSER_BIN 指定浏览器路径）。
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const QUICK = args.includes('--quick')
const outIndex = args.indexOf('--out')
const OUT = path.resolve(outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : 'docs/benchmarks/browser-baseline.json')
const FIXTURE = {
  histories: QUICK ? 1000 : 10000,
  assets: QUICK ? 300 : 3000,
  shots: QUICK ? 30 : 100,
  switches: QUICK ? 20 : 60,
  scrollItems: QUICK ? 60 : 200,
}

function sleep(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms) })
}

function runQuiet(command, commandArgs) {
  return new Promise((resolve) => {
    try {
      const proc = spawn(command, commandArgs, { stdio: 'ignore', windowsHide: true })
      proc.on('error', () => resolve(false))
      proc.on('exit', (code) => resolve(code === 0))
    } catch { resolve(false) }
  })
}

async function killByToken(token) {
  if (process.platform === 'win32') {
    const script = '$self = $PID; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like \'*' + token + '*\' -and $_.ProcessId -ne $self } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }'
    return runQuiet('powershell', ['-NoProfile', '-NonInteractive', '-Command', script])
  }
  return runQuiet('pkill', ['-f', token])
}

async function killTree(pid) {
  if (!pid) return
  if (process.platform === 'win32') {
    await runQuiet('taskkill', ['/PID', String(pid), '/T', '/F'])
    return
  }
  try { process.kill(pid, 'SIGKILL') } catch { /* 已退出 */ }
}

async function removeDir(dir) {
  for (let i = 0; i < 20; i++) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
      if (!existsSync(dir)) return true
    } catch { /* 浏览器进程可能仍占用，重试 */ }
    await sleep(200)
  }
  return !existsSync(dir)
}

function findBrowser() {
  const explicit = process.env.BROWSER_BIN
  if (explicit) return existsSync(explicit) ? explicit : null
  const candidates = []
  if (process.platform === 'win32') {
    const prefixes = [process.env['PROGRAMFILES(X86)'], process.env.PROGRAMFILES, process.env.LOCALAPPDATA].filter(Boolean)
    for (const prefix of prefixes) {
      candidates.push(path.join(prefix, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
      candidates.push(path.join(prefix, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  } else {
    candidates.push('/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser')
  }
  const exeNames = process.platform === 'win32' ? ['msedge.exe', 'chrome.exe'] : ['microsoft-edge', 'google-chrome', 'chromium', 'chromium-browser']
  for (const dir of String(process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    for (const exe of exeNames) candidates.push(path.join(dir, exe))
  }
  return candidates.find((candidate) => candidate && existsSync(candidate)) || null
}

function launchBrowser(bin, userDataDir) {
  const browserArgs = [
    '--headless=new',
    '--remote-debugging-port=0',
    '--user-data-dir=' + userDataDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-sync',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--enable-precise-memory-info',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--window-size=1200,900',
  ]
  if (process.platform === 'linux') browserArgs.push('--no-sandbox')
  browserArgs.push('about:blank')
  const child = spawn(bin, browserArgs, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
  let stderr = ''
  child.stderr.on('data', (chunk) => { stderr += chunk.toString() })
  const ready = new Promise((resolve, reject) => {
    const deadline = Date.now() + 30000
    const portFile = path.join(userDataDir, 'DevToolsActivePort')
    let done = false
    const finish = (fn, value) => { if (!done) { done = true; fn(value) } }
    const poll = () => {
      if (done) return
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr)
      if (match) return finish(resolve, match[1])
      try {
        if (existsSync(portFile)) {
          const lines = readFileSync(portFile, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean)
          if (lines.length >= 2) return finish(resolve, 'ws://127.0.0.1:' + lines[0] + lines[1])
        }
      } catch { /* 端口文件可能尚未写完 */ }
      if (Date.now() > deadline) return finish(reject, new Error('浏览器启动超时（30s）\n' + stderr))
      setTimeout(poll, 150)
    }
    child.on('error', (e) => finish(reject, e))
    setTimeout(poll, 120)
  })
  return { child, ready }
}

function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()
  ws.addEventListener('message', (event) => {
    const raw = typeof event.data === 'string' ? event.data : String(event.data)
    let msg = null
    try { msg = JSON.parse(raw) } catch { return }
    if (msg.id && pending.has(msg.id)) {
      const entry = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) entry.reject(new Error(entry.method + ' 失败：' + msg.error.message))
      else entry.resolve(msg.result)
      return
    }
    if (!msg.method) return
    const key = (msg.sessionId || '') + ':' + msg.method
    const set = listeners.get(key)
    if (set) set.forEach((fn) => { try { fn(msg.params) } catch { /* ignore */ } })
  })
  ws.addEventListener('close', () => {
    for (const entry of pending.values()) entry.reject(new Error(entry.method + ' 失败：CDP 连接已关闭'))
    pending.clear()
  })
  const open = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve())
    ws.addEventListener('error', () => reject(new Error('CDP 连接失败：' + wsUrl)))
  })
  return {
    open,
    send(method, params = {}, sessionId) {
      const id = nextId++
      const payload = { id, method, params }
      if (sessionId) payload.sessionId = sessionId
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject, method })
        ws.send(JSON.stringify(payload))
      })
    },
    close() { try { ws.close() } catch { /* ignore */ } },
  }
}

function fixtureHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>dsh-image-workbench browser bench</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/app.css">
<style>
  html, body { margin: 0; padding: 0; background: #090d11; }
  #workspace { width: 1200px; height: 900px; box-sizing: border-box; padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
  .fixture-workspace { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .fixture-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; align-content: start; overflow: auto; }
  .fixture-card { border: 1px solid #24313d; border-radius: 10px; padding: 8px; background: #101820; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .fixture-thumb { height: 110px; border-radius: 8px; background: #1b2833; }
  .fixture-title { font: 600 13px/1.4 system-ui, sans-serif; color: #e6eef5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fixture-meta { font: 12px/1.4 system-ui, sans-serif; color: #8ca0b3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fixture-history-scroll { height: 620px; overflow: auto; display: flex; flex-direction: column; gap: 6px; }
  .fixture-history-row { flex: none; height: 72px; border: 1px solid #24313d; border-radius: 8px; display: flex; align-items: center; gap: 10px; padding: 8px; }
  .fixture-history-row.selected { border-color: #9bd5ee; background: #13212b; }
</style>
</head>
<body>
<div id="workspace"></div>
<script>
(function () {
  var FIX = ${JSON.stringify(FIXTURE)}
  var histories = []
  var assets = []
  var shots = []
  for (var i = 0; i < FIX.histories; i++) histories.push({ id: 'h-' + i, prompt: '场景 ' + (i % 200) + ' 测试提示词', mode: i % 3 === 0 ? 'character' : 'free', resolution: '1K' })
  for (var j = 0; j < FIX.assets; j++) assets.push({ id: 'a-' + j, name: '素材 ' + j, category: ['scenes', 'outfits', 'poses'][j % 3] })
  for (var k = 0; k < FIX.shots; k++) shots.push({ id: 's-' + k, title: '镜头 ' + (k + 1), prompt: '镜头 ' + (k + 1) + ' 的画面描述', status: k % 4 === 0 ? 'done' : 'planned' })
  var workspace = document.getElementById('workspace')

  function card(label, meta) {
    var el = document.createElement('div')
    el.className = 'fixture-card iwb-lib-card'
    var thumb = document.createElement('div')
    thumb.className = 'fixture-thumb iwb-lib-cover'
    var title = document.createElement('div')
    title.className = 'fixture-title iwb-lib-card-name'
    title.textContent = label
    var m = document.createElement('div')
    m.className = 'fixture-meta iwb-lib-card-meta'
    m.textContent = meta
    el.appendChild(thumb)
    el.appendChild(title)
    el.appendChild(m)
    return el
  }

  function filteredHistory(query) {
    var out = []
    for (var i = 0; i < histories.length; i++) {
      var item = histories[i]
      if (query && item.prompt.indexOf(query) < 0) continue
      out.push(item)
      if (out.length >= 30) break
    }
    return out
  }

  function filteredAssets(query) {
    var out = []
    for (var i = 0; i < assets.length; i++) {
      var item = assets[i]
      if (query && item.name.indexOf(query) < 0) continue
      out.push(item)
      if (out.length >= 120) break
    }
    return out
  }

  function renderWorkspace(kind, query) {
    var root = document.createElement('div')
    root.className = 'fixture-workspace iwb-root iwb-main-root'
    var head = document.createElement('div')
    head.className = 'fixture-title'
    head.textContent = kind + (query ? ' · ' + query : '')
    root.appendChild(head)
    var grid = document.createElement('div')
    grid.className = 'fixture-grid iwb-history-row'
    if (kind === 'create') {
      var hs = filteredHistory(query)
      for (var i = 0; i < hs.length; i++) grid.appendChild(card(hs[i].prompt, '历史 ' + hs[i].resolution))
      var as = filteredAssets(query)
      for (var j = 0; j < as.length; j++) grid.appendChild(card(as[j].name, as[j].category))
    } else if (kind === 'library') {
      var lib = filteredAssets(query)
      for (var a = 0; a < lib.length; a++) grid.appendChild(card(lib[a].name, lib[a].category))
    } else if (kind === 'roles') {
      for (var r = 0; r < 24; r++) grid.appendChild(card('角色 ' + (r + 1), '参考图 ' + (1 + (r % 4)) + ' 张'))
    } else {
      for (var s = 0; s < shots.length; s++) grid.appendChild(card(shots[s].title, shots[s].status))
    }
    root.appendChild(grid)
    workspace.replaceChildren(root)
    root.getBoundingClientRect()
    return root
  }

  function scrollCheck() {
    var count = Math.min(FIX.scrollItems, histories.length)
    var selectedIndex = Math.min(count - 1, Math.floor(count * 0.72))
    var selectedId = histories[selectedIndex].id
    function build() {
      var list = document.createElement('div')
      list.className = 'fixture-history-scroll'
      for (var i = 0; i < count; i++) {
        var row = document.createElement('div')
        row.className = 'fixture-history-row' + (histories[i].id === selectedId ? ' selected' : '')
        row.setAttribute('data-result-id', histories[i].id)
        row.textContent = histories[i].prompt
        list.appendChild(row)
      }
      workspace.replaceChildren(list)
      list.getBoundingClientRect()
      return list
    }
    var list = build()
    var selected = list.querySelector('[data-result-id="' + selectedId + '"]')
    var beforeTop = Math.max(0, selected.offsetTop - list.offsetTop - 80)
    list.scrollTop = beforeTop
    list.getBoundingClientRect()
    var savedTop = list.scrollTop
    renderWorkspace('library', '')
    var start = performance.now()
    var restored = build()
    var target = restored.querySelector('[data-result-id="' + selectedId + '"]')
    restored.scrollTop = savedTop
    restored.getBoundingClientRect()
    var restoreMs = performance.now() - start
    var listRect = restored.getBoundingClientRect()
    var targetRect = target.getBoundingClientRect()
    var visible = targetRect.bottom >= listRect.top && targetRect.top <= listRect.bottom
    var selectedAfter = restored.querySelector('.fixture-history-row.selected')
    return {
      selectedId: selectedId,
      beforeScrollTop: Math.round(savedTop),
      afterScrollTop: Math.round(restored.scrollTop),
      visible: visible,
      selectedPreserved: !!selectedAfter && selectedAfter.getAttribute('data-result-id') === selectedId,
      restoreMs: Number(restoreMs.toFixed(2)),
    }
  }

  function memorySnapshot() {
    var m = performance.memory
    return m ? { usedJSHeapBytes: m.usedJSHeapSize, totalJSHeapBytes: m.totalJSHeapSize } : null
  }

  window.__bench__ = {
    run: async function () {
      await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve) }) })
      var cold = []
      for (var c = 0; c < 3; c++) {
        workspace.replaceChildren()
        var start = performance.now()
        renderWorkspace('create', '')
        cold.push(Number((performance.now() - start).toFixed(2)))
      }
      var kinds = ['create', 'library', 'roles', 'project']
      var switches = []
      for (var i = 0; i < FIX.switches; i++) {
        var t0 = performance.now()
        renderWorkspace(kinds[i % kinds.length], i % 3 === 0 ? '场景 1' : '')
        switches.push(Number((performance.now() - t0).toFixed(2)))
      }
      var scroll = scrollCheck()
      renderWorkspace('create', '')
      var memoryAfter = memorySnapshot()
      return {
        cold,
        switches,
        scroll,
        memory: memoryAfter,
        nodes: document.querySelectorAll('*').length,
      }
    },
    memory: memorySnapshot,
  }
})()
</script>
</body>
</html>`
}

function median(values) {
  const list = values.slice().sort((a, b) => a - b)
  if (!list.length) return 0
  const mid = Math.floor(list.length / 2)
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2
}
function percentile(values, ratio) {
  const list = values.slice().sort((a, b) => a - b)
  if (!list.length) return 0
  return list[Math.min(list.length - 1, Math.max(0, Math.ceil(list.length * ratio) - 1))]
}
function compactStats(values) {
  return {
    median: Number(median(values).toFixed(2)),
    p95: Number(percentile(values, 0.95).toFixed(2)),
    max: Number(Math.max(...values).toFixed(2)),
    runs: values,
  }
}

function startServer() {
  const css = [
    'styles/base.css', 'styles/ui-system.css', 'styles/studio-v2.css',
    'styles/studio-v2-details.css', 'styles/studio-v2-fidelity.css', 'styles/views.css',
    'styles/theme-light.css', 'studio.css', 'library.css',
    'styles/studio-v5.css', 'styles/studio-v6.css', 'styles/studio-v7.css',
    'styles/studio-v8.css', 'styles/studio-v9.css',
  ]
    .map((name) => readFileSync(path.join(ROOT, 'src', 'client', name), 'utf8'))
    .join('\n')
  const html = Buffer.from(fixtureHtml(), 'utf8')
  const cssBuf = Buffer.from(css, 'utf8')
  const server = createServer((req, res) => {
    const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    if (pathname === '/' || pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(html)
      return
    }
    if (pathname === '/app.css') {
      res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' })
      res.end(cssBuf)
      return
    }
    res.writeHead(204, { 'cache-control': 'no-store' })
    res.end()
  })
  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: 'http://127.0.0.1:' + server.address().port })
    })
  })
}

async function main() {
  const bin = findBrowser()
  if (!bin) {
    console.log('SKIP: 未找到可用的 Edge/Chrome，可设置 BROWSER_BIN 指定浏览器可执行文件路径')
    return
  }
  console.log('browser: ' + bin)
  const { server, baseUrl } = await startServer()
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'iwb-bench-browser-'))
  const token = path.basename(userDataDir)
  const { child, ready } = launchBrowser(bin, userDataDir)
  let cdp = null
  let exited = false
  child.on('exit', () => { exited = true })
  const shutdown = async () => {
    if (cdp) {
      try { await Promise.race([cdp.send('Browser.close'), sleep(3000)]) } catch { /* ignore */ }
      cdp.close()
      cdp = null
    }
    if (!exited) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 4000)
        child.once('exit', () => { clearTimeout(timer); resolve() })
      })
    }
    await killTree(child.pid)
    await killByToken(token)
    await sleep(300)
    await killByToken(token)
    const removed = await removeDir(userDataDir)
    if (!removed) console.warn('临时 user-data-dir 清理失败：' + userDataDir)
    await new Promise((resolve) => {
      server.closeAllConnections?.()
      server.close(() => resolve())
    })
  }
  try {
    const wsUrl = await ready
    cdp = connectCdp(wsUrl)
    await cdp.open
    const version = await cdp.send('Browser.getVersion')
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    await cdp.send('Page.enable', {}, sessionId)
    await cdp.send('Runtime.enable', {}, sessionId)
    await cdp.send('Performance.enable', {}, sessionId)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId)
    await cdp.send('Page.navigate', { url: baseUrl + '/' }, sessionId)
    const evaluate = async (expression) => {
      const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId)
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || '脚本执行失败')
      return res.result?.value
    }
    let pageReady = false
    for (let i = 0; i < 100; i++) {
      try {
        pageReady = await evaluate('!!(window.__bench__ && window.__bench__.run)')
      } catch { pageReady = false }
      if (pageReady) break
      await sleep(100)
    }
    if (!pageReady) throw new Error('夹具页面未就绪')
    const metrics = async () => {
      const res = await cdp.send('Performance.getMetrics', {}, sessionId)
      const out = {}
      for (const item of res.metrics || []) out[item.name] = item.value
      return out
    }
    const beforeMetrics = await metrics()
    const beforeMemory = await evaluate('window.__bench__.memory()')
    const result = await evaluate('window.__bench__.run()')
    const afterMetrics = await metrics()
    const memBefore = beforeMemory && Number(beforeMemory.usedJSHeapBytes) || 0
    const memAfter = result.memory && Number(result.memory.usedJSHeapBytes) || 0
    const report = {
      generatedAt: new Date().toISOString(),
      quick: QUICK,
      browser: { product: version.product, userAgent: version.userAgent },
      machine: {
        platform: process.platform, release: os.release(), arch: process.arch,
        cpuModel: (os.cpus()[0] && os.cpus()[0].model) || '', cpuCount: os.cpus().length,
        totalMemMB: Math.round(os.totalmem() / 1024 / 1024), node: process.version,
      },
      viewport: { width: 1200, height: 900 },
      fixture: FIXTURE,
      firstScreen: compactStats(result.cold),
      hotSwitch: compactStats(result.switches),
      scrollRestore: result.scroll,
      memory: {
        usedJSHeapBeforeMB: Number((memBefore / 1024 / 1024).toFixed(2)),
        usedJSHeapAfterMB: Number((memAfter / 1024 / 1024).toFixed(2)),
        usedJSHeapDeltaMB: Number(((memAfter - memBefore) / 1024 / 1024).toFixed(2)),
        cdpJSHeapUsedDeltaMB: Number((((afterMetrics.JSHeapUsedSize || 0) - (beforeMetrics.JSHeapUsedSize || 0)) / 1024 / 1024).toFixed(2)),
        cdpNodesDelta: Math.round((afterMetrics.Nodes || 0) - (beforeMetrics.Nodes || 0)),
        liveDomNodes: result.nodes,
      },
      notes: [
        'Timing covers real headless browser DOM construction + forced layout with plugin CSS and fixture data (10k histories / 3000 assets / 100 shots by default).',
        'Fixture DOM is not the production React component tree; real component interactions are covered separately by tests/browser/boot-smoke.mjs.',
        'scrollRestore checks DOM scroll position and selected card preservation with scrollIntoView-equivalent restore in the same scroll container.',
      ],
    }
    mkdirSync(path.dirname(OUT), { recursive: true })
    writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8')
    console.log(JSON.stringify(report, null, 2))
    console.log('\nBrowser baseline saved: ' + OUT)
  } finally {
    await shutdown()
  }
}

main().then((code) => {
  if (typeof code === 'number') process.exit(code)
}).catch((error) => {
  console.error('浏览器基线失败：' + String((error && error.stack) || error))
  process.exit(1)
})
