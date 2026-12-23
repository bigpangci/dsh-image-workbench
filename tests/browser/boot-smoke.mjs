/**
 * 浏览器启动烟测：用本机 Edge/Chrome headless + CDP 真实加载已构建的 lib/client.js。
 *
 * 覆盖的是「bundle 能不能在真实浏览器里被 DSH 模块加载器装载并完成注册」这一条链路：
 *   1. window.__ModuleLoader__.load({ id, factory }) 只被调用一次，且 factory 只 require('react')
 *   2. 导出形状 name / inject / apply / __test 符合 DSH client module 约定
 *   3. apply(ctx) 在「可选服务全部缺失」的最小 fake ctx 上不抛错，并完成
 *      样式注入、sidebarRightTabs 注册、关键 slots 注册、tool.call.toolview 注册
 *   4. 执行全部 ctx.effect disposer 之后样式与全局监听/定时器被清理
 *   5. 注入的样式在 1200px / 700px 两个视口下满足工作区切换器的 CSS 契约
 *
 * 零新增依赖：只用 Node 22 内置的 node:http / node:child_process / fetch / WebSocket。
 * 找不到浏览器时输出 SKIP 并 exit 0（可设置 BROWSER_BIN 指定浏览器路径）。
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const BUNDLE = path.join(ROOT, 'lib', 'client.js')
const BUNDLE_MAP = path.join(ROOT, 'lib', 'client.js.map')

const EXPECTED_LOADER_ID = 'dsh-image-workbench'
const EXPECTED_NAME = 'image-workbench'
const EXPECTED_INJECT = ['slots', 'sidebarRightTabs', 'sidebarRight']
const EXPECTED_STYLE_ID = 'dsh-image-workbench-styles'
const EXPECTED_TEST_KEYS = [
  'AssistantDock',
  'ConfigModal',
  'ImageGenRow',
  'ImageWorkbenchSettings',
  'MaintenanceModal',
  'RightbarWorkbench',
  'SessionWorkbenchBridge',
  'SidebarIcon',
  'WorkbenchPanel',
  'WorkbenchToolRow',
]
const EXPECTED_SLOT_NAMES = [
  'conversation.composer.dock',
  'main',
  'settings.section',
  'sidebar.panellist',
  'sidebar.right.pane.tab',
  'tool.call.toolview',
]
const EXPECTED_TOOLVIEW_KEYS = [
  'asset_manage',
  'director_manage',
  'image_batch_generate',
  'image_compare',
  'image_generate',
  'image_history',
  'image_review',
  'project_manage',
  'reference_analyze',
  'reference_save_asset',
  'role_manage',
  'storyboard_manage',
  'workbench_context',
  'workbench_draft_update',
  'workbench_search',
]

/** 页面脚本：ModuleLoader 桩、最小 fake React、fake ctx 与探针。 */
function pageHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>dsh-image-workbench boot smoke</title>
<link rel="icon" href="data:,">
<style>
  html, body { margin: 0; padding: 0; }
  #fixture { display: flex; align-items: center; gap: 8px; padding: 8px; }
</style>
</head>
<body>
<div id="fixture">
  <div class="iwb-workspace-switch"><button type="button" class="iwb-ws-btn active">图片创作</button><button type="button" class="iwb-ws-btn">素材库</button></div>
  <select class="iwb-workspace-select"><option>图片创作</option><option>素材库</option></select>
  <div class="iwb-root iwb-main-root" style="height:80vh">
  <div class="iwb-workspace">
    <aside class="iwb-side"><div class="iwb-shelf-heading"><strong>素材架</strong></div></aside>
    <main class="iwb-canvas iwb-studio">
      <div class="iwb-canvas-inner">
        <section class="iwb-stage"><div class="iwb-canvas-image"><div class="iwb-canvas-tools"><button>适应</button></div></div></section>
        <div class="iwb-slots-wrap"><div class="iwb-slot-grid"><div class="iwb-slot"></div></div></div>
      </div>
      <div class="iwb-results-dock"><section class="iwb-results"></section></div>
    </main>
    <aside class="iwb-right"><div class="iwb-style-chips"><button>自动</button><button>电影感</button><button>插画</button></div></aside>
  </div>
  <div style="position:absolute;left:-2000px;width:800px">
    <div class="iwb-library-studio" style="--tile-size:176px;--tile-fit:contain">
      <div class="iwb-library-grid"><div class="iwb-lib-card"><div class="iwb-lib-cover"><img class="iwb-img" alt=""></div><div class="iwb-lib-card-meta">素材名称</div></div></div>
    </div>
    <div class="iwb-pair-box split"><div class="iwb-pair-pane"></div><div class="iwb-pair-pane"></div></div>
    <div class="iwb-lb-shell immersive"><div class="iwb-lb-info"></div><div class="iwb-lb-head"></div></div>
  </div>
  </div>
</div>
<script>
(function () {
  var loader = { loads: [], load: function (def) { loader.loads.push(def) } }
  window.__ModuleLoader__ = loader

  var recorder = {
    recording: false,
    added: [],
    removed: [],
    intervals: [],
    cleared: [],
  }
  window.__recorder__ = recorder

  function captureOf(options) {
    if (typeof options === 'boolean') return options
    return !!(options && options.capture)
  }

  var nativeAdd = document.addEventListener
  var nativeRemove = document.removeEventListener
  document.addEventListener = function (type, fn, options) {
    if (recorder.recording) recorder.added.push({ type: String(type), fn: fn, capture: captureOf(options) })
    return nativeAdd.call(document, type, fn, options)
  }
  document.removeEventListener = function (type, fn, options) {
    if (recorder.recording) recorder.removed.push({ type: String(type), fn: fn, capture: captureOf(options) })
    return nativeRemove.call(document, type, fn, options)
  }

  var nativeSetInterval = window.setInterval
  var nativeClearInterval = window.clearInterval
  window.setInterval = function (fn, ms) {
    var id = nativeSetInterval(fn, ms)
    if (recorder.recording) recorder.intervals.push(id)
    return id
  }
  window.clearInterval = function (id) {
    if (recorder.recording) recorder.cleared.push(id)
    return nativeClearInterval(id)
  }

  function liveListeners() {
    var out = []
    for (var i = 0; i < recorder.added.length; i++) {
      var a = recorder.added[i]
      var found = false
      for (var j = 0; j < recorder.removed.length; j++) {
        var r = recorder.removed[j]
        if (r.type === a.type && r.fn === a.fn && r.capture === a.capture) { found = true; break }
      }
      if (!found) out.push(a.type)
    }
    return out
  }

  function liveIntervals() {
    var out = []
    for (var i = 0; i < recorder.intervals.length; i++) {
      if (recorder.cleared.indexOf(recorder.intervals[i]) < 0) out.push(recorder.intervals[i])
    }
    return out
  }

  // 最小 fake React：bundle 只在模块求值期用到 createElement / Fragment / memo，
  // hooks 仅作为导出占位（烟测不渲染任何真实组件）。
  var fakeReact = {
    version: '0.0.0-boot-smoke',
    createElement: function (type, props) {
      var children = Array.prototype.slice.call(arguments, 2)
      return { type: type, props: props || null, children: children }
    },
    Fragment: function Fragment() {},
    memo: function (component) {
      var wrapped = function (props) { return component(props) }
      wrapped.__iwbMemoOf = component
      return wrapped
    },
    forwardRef: function (render) { return render },
    createContext: function (value) { return { Provider: function () {}, Consumer: function () {}, _value: value } },
    createPortal: function (children) { return children },
    cloneElement: function (element) { return element },
    isValidElement: function (value) { return !!(value && typeof value === 'object' && 'type' in value) },
    Children: { map: function (list) { return list }, forEach: function () {}, count: function () { return 0 }, toArray: function (list) { return list || [] }, only: function (child) { return child } },
    useState: function (initial) {
      var value = typeof initial === 'function' ? initial() : initial
      return [value, function () {}]
    },
    useReducer: function (reducer, initial) { return [initial, function () {}] },
    useRef: function (initial) { return { current: initial } },
    useMemo: function (factory) { return factory() },
    useCallback: function (fn) { return fn },
    useEffect: function () {},
    useLayoutEffect: function () {},
    useContext: function () { return null },
    useId: function () { return 'fake-id' },
    useSyncExternalStore: function (subscribe, getSnapshot) { return getSnapshot ? getSnapshot() : undefined },
    startTransition: function (fn) { fn() },
  }

  window.__requires__ = []
  function fakeRequire(name) {
    window.__requires__.push(String(name))
    if (name === 'react') return fakeReact
    throw new Error('bundle 只允许 require("react")，实际 require("' + name + '")')
  }

  function describeRegistrations(list) {
    return list.map(function (entry) {
      var d = entry.descriptor || {}
      return {
        name: String(d.name || ''),
        key: String(d.key || d.id || ''),
        order: typeof d.order === 'number' ? d.order : null,
        labelType: typeof d.label,
        componentType: typeof entry.component,
        disposed: !!entry.disposed,
      }
    })
  }

  window.__smoke__ = {
    boot: function () {
      var loads = window.__ModuleLoader__.loads
      if (loads.length !== 1) {
        return { error: 'window.__ModuleLoader__.load 调用次数应为 1，实际为 ' + loads.length }
      }
      var def = loads[0]
      var mod = null
      try {
        mod = def.factory(fakeRequire)
      } catch (e) {
        return { loaderId: def.id, requires: window.__requires__.slice(), error: 'factory 执行抛错：' + String((e && e.stack) || e) }
      }
      window.__mod__ = mod
      var test = mod.__test || {}
      return {
        loaderId: def.id,
        requires: window.__requires__.slice(),
        error: null,
        exportKeys: Object.keys(mod).sort(),
        name: mod.name,
        inject: Array.isArray(mod.inject) ? mod.inject.slice() : mod.inject,
        applyType: typeof mod.apply,
        testKeys: Object.keys(test).sort(),
        testValueTypes: Object.keys(test).sort().map(function (k) { return typeof test[k] }),
      }
    },

    apply: function () {
      var mod = window.__mod__
      if (!mod) return { error: '尚未执行 factory' }
      var effects = []
      var slotInjections = []
      var registrations = []
      var tabs = []
      var ctx = {
        slots: {
          inject: function (name, factory) {
            var dispose = factory()
            var entry = { name: String(name), dispose: dispose }
            slotInjections.push(entry)
            return function () {
              var i = slotInjections.indexOf(entry)
              if (i >= 0) slotInjections.splice(i, 1)
            }
          },
          register: function (descriptor, component) {
            var entry = { descriptor: descriptor || {}, component: component, disposed: false }
            registrations.push(entry)
            return function () { entry.disposed = true }
          },
        },
        sidebarRightTabs: {
          register: function (descriptor) {
            var entry = { descriptor: descriptor || {}, disposed: false }
            tabs.push(entry)
            return function () { entry.disposed = true }
          },
        },
        effect: function (fn, label) {
          var dispose = fn()
          var entry = { label: String(label || ''), dispose: dispose }
          effects.push(entry)
          return function () {
            var i = effects.indexOf(entry)
            if (i >= 0) effects.splice(i, 1)
          }
        },
        // 可选服务（resources / layout / sessions / uiWorkspace / uiSession / conversation …）一律缺失
        get: function () { return undefined },
      }

      recorder.recording = true
      var error = null
      try {
        mod.apply(ctx)
      } catch (e) {
        error = String((e && e.stack) || e)
      }
      recorder.recording = false

      window.__state__ = { effects: effects, slotInjections: slotInjections, registrations: registrations, tabs: tabs }

      var style = document.getElementById('${EXPECTED_STYLE_ID}')
      return {
        error: error,
        effectLabels: effects.map(function (e) { return e.label }),
        effectCount: effects.length,
        slotNames: slotInjections.map(function (e) { return e.name }).sort(),
        registrations: describeRegistrations(registrations),
        tabs: tabs.map(function (entry) {
          var d = entry.descriptor || {}
          var guide = Array.isArray(d.guide) ? d.guide : []
          return {
            id: String(d.id || ''),
            kind: String(d.kind || ''),
            keepMounted: d.keepMounted === true,
            titleType: typeof d.title,
            guideLength: guide.length,
            guideIconType: guide.length ? typeof guide[0].icon : 'missing',
            disposed: !!entry.disposed,
          }
        }),
        stylePresent: !!style,
        stylePlugin: style ? style.getAttribute('data-plugin') : null,
        styleTextLength: style ? style.textContent.length : 0,
        styleHasWorkspaceSwitch: style ? style.textContent.indexOf('.iwb-workspace-switch') >= 0 : false,
        addedListeners: recorder.added.map(function (a) { return a.type }).sort(),
        liveIntervals: liveIntervals().length,
      }
    },

    /** 模态退出动画的 MutationObserver 是否在工作（返回生成的 ghost 数量）。 */
    observerProbe: function () {
      return new Promise(function (resolve) {
        var host = document.body
        var node = document.createElement('div')
        node.className = 'iwb-modal-overlay'
        host.appendChild(node)
        setTimeout(function () {
          host.removeChild(node)
          setTimeout(function () {
            var ghosts = document.querySelectorAll('.iwb-modal-ghost')
            var count = ghosts.length
            for (var i = 0; i < ghosts.length; i++) {
              if (ghosts[i].parentNode) ghosts[i].parentNode.removeChild(ghosts[i])
            }
            resolve(count)
          }, 80)
        }, 40)
      })
    },

    dispose: function () {
      var state = window.__state__
      if (!state) return { error: '尚未调用 apply' }
      var errors = []
      recorder.recording = true
      for (var i = state.slotInjections.length - 1; i >= 0; i--) {
        var slot = state.slotInjections[i]
        try {
          if (typeof slot.dispose === 'function') slot.dispose()
        } catch (e) {
          errors.push('slot ' + slot.name + ': ' + String(e))
        }
      }
      for (var j = state.effects.length - 1; j >= 0; j--) {
        var entry = state.effects[j]
        try {
          if (typeof entry.dispose === 'function') entry.dispose()
        } catch (e) {
          errors.push('effect ' + entry.label + ': ' + String(e))
        }
      }
      recorder.recording = false
      return {
        errors: errors,
        stylePresent: !!document.getElementById('${EXPECTED_STYLE_ID}'),
        liveListeners: liveListeners(),
        liveIntervals: liveIntervals().length,
        effectCount: state.effects.length,
        slotCount: state.slotInjections.length,
        liveRegistrations: state.registrations.filter(function (r) { return !r.disposed }).length,
        liveTabs: state.tabs.filter(function (t) { return !t.disposed }).length,
      }
    },

    /** 当前视口下工作区切换器 / 下拉框的计算样式。 */
    cssProbe: function () {
      return new Promise(function (resolve) {
        setTimeout(function () {
          function info(selector) {
            var el = document.querySelector(selector)
            if (!el) return { missing: true, display: '', rendered: false }
            var cs = window.getComputedStyle(el)
            return { missing: false, display: cs.display, rendered: el.getClientRects().length > 0 }
          }
          resolve({
            viewportWidth: window.innerWidth,
            slotHeight: document.querySelector('.iwb-studio .iwb-slot').offsetHeight,
            stageHeight: document.querySelector('.iwb-studio .iwb-stage').offsetHeight,
            filmHeight: document.querySelector('.iwb-studio .iwb-results').offsetHeight,
            zoomHeight: document.querySelector('.iwb-canvas-tools button').offsetHeight,
            styleColumns: getComputedStyle(document.querySelector('.iwb-style-chips')).gridTemplateColumns.split(' ').length,
            shelfHeight: document.querySelector('.iwb-shelf-heading').offsetHeight,
            coverFit: getComputedStyle(document.querySelector('.iwb-lib-cover img')).objectFit,
            cardMeta: getComputedStyle(document.querySelector('.iwb-lib-card-meta')).position,
            split: getComputedStyle(document.querySelector('.iwb-pair-pane')).position,
            immersive: !info('.iwb-lb-info').rendered && !info('.iwb-lb-head').rendered,
            accent: getComputedStyle(document.querySelector('.iwb-root')).getPropertyValue('--iwb-accent').trim(),
            switchEl: info('.iwb-workspace-switch'),
            selectEl: info('.iwb-workspace-select'),
          })
        }, 60)
      })
    },
  }
})()
</script>
<script src="/client.js"></script>
</body>
</html>
`
}

function findBrowser() {
  const explicit = process.env.BROWSER_BIN
  if (explicit) {
    if (!existsSync(explicit)) {
      console.error('BROWSER_BIN 指定的浏览器不存在：' + explicit)
      process.exit(1)
    }
    return explicit
  }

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
    candidates.push(path.join(os.homedir(), 'Applications', 'Microsoft Edge.app', 'Contents', 'MacOS', 'Microsoft Edge'))
    candidates.push(path.join(os.homedir(), 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'))
  } else {
    candidates.push('/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable')
    candidates.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/opt/google/chrome/chrome')
  }

  const exeNames = process.platform === 'win32'
    ? ['msedge.exe', 'chrome.exe']
    : ['microsoft-edge', 'microsoft-edge-stable', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome']
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean)
  for (const dir of pathDirs) {
    for (const exe of exeNames) candidates.push(path.join(dir, exe))
  }

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate
  }
  return null
}

function startServer(bundleText, mapText) {
  const html = Buffer.from(pageHtml(), 'utf8')
  const js = Buffer.from(bundleText, 'utf8')
  const map = mapText ? Buffer.from(mapText, 'utf8') : null
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname
    if (pathname === '/' || pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(html)
      return
    }
    if (pathname === '/client.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' })
      res.end(js)
      return
    }
    if (pathname === '/plugins/dsh-image-workbench/client.js.map') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(map || Buffer.from('{}', 'utf8'))
      return
    }
    res.writeHead(204, { 'cache-control': 'no-store' })
    res.end()
  })
  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, baseUrl: 'http://127.0.0.1:' + addr.port })
    })
  })
}

function launchBrowser(bin, userDataDir) {
  const args = [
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
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--window-size=1200,900',
  ]
  if (process.platform === 'linux') args.push('--no-sandbox')
  args.push('about:blank')

  const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
  let stderr = ''
  child.stderr.on('data', (chunk) => { stderr += chunk.toString() })

  // Edge/Chrome 在 Windows 上可能先拉起真正的浏览器进程再让启动器退出，
  // 因此不能只依赖 child 的生命周期：同时轮询 stderr 与 DevToolsActivePort。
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
      } catch (e) { /* 端口文件可能尚未写完 */ }
      if (Date.now() > deadline) return finish(reject, new Error('浏览器启动超时（30s）\n' + stderr))
      setTimeout(poll, 150)
    }
    child.on('error', (e) => finish(reject, e))
    setTimeout(poll, 120)
  })
  return { child, ready, args }
}

function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()

  ws.addEventListener('message', (event) => {
    const raw = typeof event.data === 'string' ? event.data : String(event.data)
    let msg = null
    try { msg = JSON.parse(raw) } catch (e) { return }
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
    if (set) set.forEach((fn) => { try { fn(msg.params) } catch (e) { /* ignore */ } })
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
    on(method, fn, sessionId) {
      const key = (sessionId || '') + ':' + method
      if (!listeners.has(key)) listeners.set(key, new Set())
      listeners.get(key).add(fn)
    },
    close() { try { ws.close() } catch (e) { /* ignore */ } },
  }
}

const failures = []
function check(name, ok, detail) {
  if (ok) {
    console.log('  ok   ' + name)
    return
  }
  const line = name + (detail ? ' — ' + detail : '')
  failures.push(line)
  console.log('  FAIL ' + line)
}

function sameList(actual, expected) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false
  const a = actual.slice().sort()
  const b = expected.slice().sort()
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function formatException(details) {
  const desc = details && details.exception && details.exception.description
  if (desc) return String(desc)
  return JSON.stringify(details)
}

function sleep(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms) })
}

function runQuiet(command, args) {
  return new Promise((resolve) => {
    try {
      const proc = spawn(command, args, { stdio: 'ignore', windowsHide: true })
      proc.on('error', () => resolve(false))
      proc.on('exit', (code) => resolve(code === 0))
    } catch (e) {
      resolve(false)
    }
  })
}

/** 按 user-data-dir 令牌回收残留的浏览器进程（只匹配本次启动的实例）。 */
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
  try { process.kill(pid, 'SIGKILL') } catch (e) { /* 已退出 */ }
}

async function removeDir(dir) {
  for (let i = 0; i < 20; i++) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
      if (!existsSync(dir)) return true
    } catch (e) { /* 浏览器进程可能仍占用，重试 */ }
    await sleep(200)
  }
  return !existsSync(dir)
}

async function main() {
  if (!existsSync(BUNDLE)) {
    console.error('缺少 ' + BUNDLE + '，请先运行 npm run build:client')
    process.exit(1)
  }

  const bin = findBrowser()
  if (!bin) {
    console.log('SKIP: 未找到可用的 Edge/Chrome，可设置 BROWSER_BIN 指定浏览器可执行文件路径')
    return 0
  }
  console.log('browser: ' + bin)

  const bundleText = readFileSync(BUNDLE, 'utf8')
  const mapText = existsSync(BUNDLE_MAP) ? readFileSync(BUNDLE_MAP, 'utf8') : ''
  const { server, baseUrl } = await startServer(bundleText, mapText)

  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'iwb-boot-smoke-'))
  const token = path.basename(userDataDir)
  const { child, ready } = launchBrowser(bin, userDataDir)

  let cdp = null
  let exited = false
  child.on('exit', () => { exited = true })

  const shutdown = async () => {
    if (cdp) {
      try { await Promise.race([cdp.send('Browser.close'), sleep(3000)]) } catch (e) { /* ignore */ }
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

  const onSignal = (signal) => {
    shutdown().finally(() => { process.exit(130) })
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)

  try {
    const wsUrl = await ready
    cdp = connectCdp(wsUrl)
    await cdp.open

    const version = await cdp.send('Browser.getVersion')
    console.log('engine:  ' + version.product)

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })

    const problems = []
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type !== 'error' && params.type !== 'assert') return
      const text = (params.args || []).map((a) => (a && a.value !== undefined ? String(a.value) : (a && a.description) || a.type)).join(' ')
      problems.push('console.' + params.type + ': ' + text)
    }, sessionId)
    cdp.on('Runtime.exceptionThrown', (params) => {
      const d = params && params.exceptionDetails
      problems.push('未捕获异常: ' + formatException(d))
    }, sessionId)
    cdp.on('Log.entryAdded', (params) => {
      const entry = params && params.entry
      if (!entry || entry.level !== 'error') return
      problems.push('log error: ' + entry.text + (entry.url ? ' @ ' + entry.url : ''))
    }, sessionId)

    await cdp.send('Page.enable', {}, sessionId)
    await cdp.send('Runtime.enable', {}, sessionId)
    await cdp.send('Log.enable', {}, sessionId)

    const evaluate = async (expression) => {
      const res = await cdp.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      }, sessionId)
      if (res.exceptionDetails) throw new Error('页面执行失败：' + formatException(res.exceptionDetails))
      return res.result.value
    }

    const setViewport = async (width, height) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      }, sessionId)
    }

    await setViewport(1200, 900)
    const loaded = new Promise((resolve) => cdp.on('Page.loadEventFired', () => resolve(), sessionId))
    await cdp.send('Page.navigate', { url: baseUrl + '/' }, sessionId)
    await loaded

    // ---- 1. 模块加载器与导出形状 ----
    const boot = await evaluate('window.__smoke__.boot()')
    check('bundle factory 执行无异常', boot.error === null, boot.error || undefined)
    if (boot.error !== null) return 1
    check('loader id 为 ' + EXPECTED_LOADER_ID, boot.loaderId === EXPECTED_LOADER_ID, String(boot.loaderId))
    check('bundle 只 require("react")', sameList(boot.requires, ['react']), JSON.stringify(boot.requires))
    check('导出键为 name/inject/apply/__test', sameList(boot.exportKeys, ['__test', 'apply', 'inject', 'name']), JSON.stringify(boot.exportKeys))
    check('导出 name 为 ' + EXPECTED_NAME, boot.name === EXPECTED_NAME, String(boot.name))
    check('导出 inject 为 ' + EXPECTED_INJECT.join('/'), sameList(boot.inject, EXPECTED_INJECT), JSON.stringify(boot.inject))
    check('导出 apply 是函数', boot.applyType === 'function', boot.applyType)
    check('__test 导出 10 个组件', sameList(boot.testKeys, EXPECTED_TEST_KEYS), JSON.stringify(boot.testKeys))
    check('__test 全部是函数组件', boot.testValueTypes.every((t) => t === 'function'), JSON.stringify(boot.testValueTypes))

    // ---- 2. apply(ctx)：可选服务缺失 ----
    const applied = await evaluate('window.__smoke__.apply()')
    check('apply(ctx) 在可选服务全部缺失时不抛错', applied.error === null, applied.error || undefined)
    if (applied.error !== null) return 1

    check('注入 <style id="' + EXPECTED_STYLE_ID + '">', applied.stylePresent === true)
    check('样式带 data-plugin="dsh-image-workbench"', applied.stylePlugin === 'dsh-image-workbench', String(applied.stylePlugin))
    check('样式内容非空且包含 .iwb-workspace-switch', applied.styleTextLength > 1000 && applied.styleHasWorkspaceSwitch, 'length=' + applied.styleTextLength)

    check('ctx.effect 注册了 5 个副作用', applied.effectCount === 5, '实际 ' + applied.effectCount + '：' + JSON.stringify(applied.effectLabels))
    check('sidebarRightTabs 注册 1 个 tab', applied.tabs.length === 1, '实际 ' + applied.tabs.length)
    if (applied.tabs.length === 1) {
      const tab = applied.tabs[0]
      check('tab id 为 dsh-image-workbench', tab.id === 'dsh-image-workbench', tab.id)
      check('tab kind 为 image-workbench', tab.kind === 'image-workbench', tab.kind)
      check('tab keepMounted 为 true', tab.keepMounted === true, String(tab.keepMounted))
      check('tab title 是函数', tab.titleType === 'function', tab.titleType)
      check('tab guide 带 SidebarIcon', tab.guideLength === 1 && tab.guideIconType === 'function', 'guide=' + tab.guideLength + ' icon=' + tab.guideIconType)
    }

    check('slots 注入 6 个关键 slot', sameList(applied.slotNames, EXPECTED_SLOT_NAMES), JSON.stringify(applied.slotNames))

    const byName = (name) => applied.registrations.filter((r) => r.name === name)
    check('main slot 注册 key=image-workbench', byName('main').length === 1 && byName('main')[0].key === 'image-workbench' && byName('main')[0].componentType === 'function', JSON.stringify(byName('main')))
    check('sidebar.right.pane.tab 注册 key=dsh-image-workbench', byName('sidebar.right.pane.tab').length === 1 && byName('sidebar.right.pane.tab')[0].key === 'dsh-image-workbench', JSON.stringify(byName('sidebar.right.pane.tab')))
    check('conversation.composer.dock 注册 id=image-workbench-session-bridge', byName('conversation.composer.dock').length === 1 && byName('conversation.composer.dock')[0].key === 'image-workbench-session-bridge', JSON.stringify(byName('conversation.composer.dock')))
    check('sidebar.panellist 注册 id=image-workbench', byName('sidebar.panellist').length === 1 && byName('sidebar.panellist')[0].key === 'image-workbench' && byName('sidebar.panellist')[0].labelType === 'function', JSON.stringify(byName('sidebar.panellist')))
    check('settings.section 注册 id=image-workbench', byName('settings.section').length === 1 && byName('settings.section')[0].key === 'image-workbench', JSON.stringify(byName('settings.section')))

    const toolviews = byName('tool.call.toolview')
    check('tool.call.toolview 注册 15 个卡片', toolviews.length === EXPECTED_TOOLVIEW_KEYS.length, '实际 ' + toolviews.length)
    check('tool.call.toolview 覆盖全部 key', sameList(toolviews.map((r) => r.key), EXPECTED_TOOLVIEW_KEYS), JSON.stringify(toolviews.map((r) => r.key)))
    check('tool.call.toolview 全部是函数组件', toolviews.every((r) => r.componentType === 'function'), JSON.stringify(toolviews.map((r) => r.componentType)))

    check('注册了全局 mousedown/keydown 监听', applied.addedListeners.indexOf('mousedown') >= 0 && applied.addedListeners.indexOf('keydown') >= 0, JSON.stringify(applied.addedListeners))
    check('启动了 composer fill 定时器', applied.liveIntervals === 1, '实际 ' + applied.liveIntervals)

    const ghostsBefore = await evaluate('window.__smoke__.observerProbe()')
    check('模态退出动画 observer 生效（dispose 前产生 ghost）', ghostsBefore >= 1, 'ghost=' + ghostsBefore)

    // ---- 3. CSS 契约（仅样式层，不渲染真实 React 组件）----
    await setViewport(1200, 900)
    const wide = await evaluate('window.__smoke__.cssProbe()')
    check('1200px 视口宽度生效', wide.viewportWidth === 1200, String(wide.viewportWidth))
    check('1200px 时 .iwb-workspace-switch 可见', wide.switchEl.display !== 'none' && wide.switchEl.rendered, JSON.stringify(wide.switchEl))
    check('1200px 时 .iwb-workspace-select 隐藏', wide.selectEl.display === 'none' && !wide.selectEl.rendered, JSON.stringify(wide.selectEl))

    await setViewport(2280, 1392)
    const desktop = await evaluate('window.__smoke__.cssProbe()')
    check('大屏参考槽位保持紧凑', desktop.slotHeight >= 58 && desktop.slotHeight <= 86, JSON.stringify(desktop))
    check('大屏新增高度留给画布', desktop.stageHeight > wide.stageHeight + 240, JSON.stringify(desktop))
    check('结果栏按单行缩略图高度布局', desktop.filmHeight > 120 && desktop.filmHeight < 200, JSON.stringify(desktop))
    check('画布工具、素材架和画风选项使用新版尺寸', desktop.zoomHeight >= 30 && desktop.shelfHeight >= 44 && desktop.styleColumns === 3, JSON.stringify(desktop))
    check('素材封面可完整展示且名称与图片分离', desktop.coverFit === 'contain' && desktop.cardMeta === 'static', JSON.stringify(desktop))
    check('双图支持叠加，专注模式隐藏标题和信息栏', desktop.split === 'absolute' && desktop.immersive, JSON.stringify(desktop))
    await evaluate('document.body.setAttribute("data-ds-dark-theme", "true")')
    const dark = await evaluate('window.__smoke__.cssProbe()')
    check('深浅主题切换后强调色变化且布局稳定', dark.accent && desktop.accent && dark.accent !== desktop.accent && dark.stageHeight === desktop.stageHeight, JSON.stringify(dark))
    await evaluate('document.body.removeAttribute("data-ds-dark-theme")')
    await setViewport(700, 900)
    const narrow = await evaluate('window.__smoke__.cssProbe()')
    check('700px 视口宽度生效', narrow.viewportWidth === 700, String(narrow.viewportWidth))
    check('700px 时 .iwb-workspace-switch 隐藏', narrow.switchEl.display === 'none' && !narrow.switchEl.rendered, JSON.stringify(narrow.switchEl))
    check('700px 时 .iwb-workspace-select 可见', narrow.selectEl.display !== 'none' && narrow.selectEl.rendered, JSON.stringify(narrow.selectEl))

    await setViewport(1200, 900)

    // ---- 4. disposer 清理 ----
    const disposed = await evaluate('window.__smoke__.dispose()')
    check('disposer 执行无异常', disposed.errors.length === 0, JSON.stringify(disposed.errors))
    check('dispose 后样式被移除', disposed.stylePresent === false)
    check('dispose 后全局监听被移除', disposed.liveListeners.length === 0, JSON.stringify(disposed.liveListeners))
    check('dispose 后定时器被清理', disposed.liveIntervals === 0, '剩余 ' + disposed.liveIntervals)
    check('dispose 后 slot 注册全部释放', disposed.liveRegistrations === 0 && disposed.liveTabs === 0, 'registrations=' + disposed.liveRegistrations + ' tabs=' + disposed.liveTabs)

    const ghostsAfter = await evaluate('window.__smoke__.observerProbe()')
    check('dispose 后 observer 已断开（不再产生 ghost）', ghostsAfter === 0, 'ghost=' + ghostsAfter)

    // ---- 5. 控制台与未捕获异常 ----
    check('无未捕获异常 / console.error', problems.length === 0, problems.join(' | '))

    if (failures.length) {
      console.error('\nboot smoke 失败，共 ' + failures.length + ' 项：')
      failures.forEach((line) => console.error('  - ' + line))
      return 1
    }
    console.log('\nboot smoke 通过')
    return 0
  } finally {
    process.removeListener('SIGINT', onSignal)
    process.removeListener('SIGTERM', onSignal)
    await shutdown()
  }
}

let code = 1
try {
  code = await main()
} catch (e) {
  console.error('boot smoke 异常终止：' + String((e && e.stack) || e))
  code = 1
}
process.exit(code)
