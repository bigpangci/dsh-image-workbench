// 客户端渲染回归测试：真实调用已构建 bundle 的组件函数体，捕获渲染期同步抛错。
// 与 boot-smoke（只验证装载/注册）互补——白屏类 ReferenceError 只会在渲染时暴露。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUNDLE = path.join(ROOT, 'lib', 'client.js')

function makeFakeReact() {
  const R = {}
  R.createElement = function (type, props) {
    const children = Array.prototype.slice.call(arguments, 2)
    const p = props || {}
    p.children = children.length ? children : p.children
    let comp = type
    if (comp && comp.__iwbMemoOf) comp = comp.__iwbMemoOf
    if (typeof comp === 'function') return comp(p)
    return { type: type, props: p }
  }
  R.Fragment = function Fragment() {}
  R.memo = function (component) {
    const wrapped = function (props) { return component(props) }
    wrapped.__iwbMemoOf = component
    return wrapped
  }
  R.forwardRef = function (render) { const f = function (props) { return render(props, { current: null }) }; f.__iwbForward = render; return f }
  R.createContext = function (value) { return { Provider: function () {}, Consumer: function () {}, _value: value } }
  R.createPortal = function (children) { return children }
  R.cloneElement = function (element, props) { return Object.assign({}, element, { props: Object.assign({}, element.props, props || {}) }) }
  R.isValidElement = function (v) { return !!(v && typeof v === 'object' && 'type' in v) }
  R.Children = { map: function (l) { return l }, forEach: function () {}, count: function () { return 0 }, toArray: function (l) { return l || [] }, only: function (c) { return c } }
  R.useState = function (initial) { return [typeof initial === 'function' ? initial() : initial, function () {}] }
  R.useReducer = function (reducer, initial) { return [initial, function () {}] }
  R.useRef = function (initial) { return { current: initial } }
  R.useMemo = function (factory) { return factory() }
  R.useCallback = function (fn) { return fn }
  R.useEffect = function () {}
  R.useLayoutEffect = function () {}
  R.useContext = function () { return null }
  R.useId = function () { return 'render-test-id' }
  R.useSyncExternalStore = function (subscribe, getSnapshot) { return getSnapshot ? getSnapshot() : undefined }
  R.startTransition = function (fn) { fn() }
  R.useTransition = function () { return [false, function (fn) { fn() }] }
  R.useDeferredValue = function (v) { return v }
  R.version = '0.0.0-render-test'
  return R
}

function loadBundle() {
  const code = readFileSync(BUNDLE, 'utf8')
  const noop = function () {}
  const fakeReact = makeFakeReact()
  let captured = null
  const sandbox = {
    console: { log: noop, warn: noop, error: noop },
    setTimeout: function () { return 1 }, clearTimeout: noop,
    setInterval: function () { return 1 }, clearInterval: noop,
    requestAnimationFrame: function () { return 1 }, cancelAnimationFrame: noop,
    queueMicrotask: noop,
    fetch: function () { return Promise.resolve({ ok: false, json: function () { return Promise.resolve({}) } }) },
    AbortController: class { constructor() { this.signal = {} } abort() {} },
    URL: URL, TextDecoder: TextDecoder, TextEncoder: TextEncoder,
    navigator: { clipboard: { readText: function () { return Promise.resolve('') }, writeText: noop }, userAgent: 'render-test' },
    localStorage: { getItem: function () { return null }, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: function () { return null }, setItem: noop, removeItem: noop },
    location: { href: 'http://localhost/', search: '' },
    document: {
      addEventListener: noop, removeEventListener: noop,
      querySelector: function () { return null }, querySelectorAll: function () { return [] },
      createElement: function () { return { style: {}, setAttribute: noop, appendChild: noop, append: noop, remove: noop, classList: { add: noop, remove: noop } } },
      getElementById: function () { return null }, body: { appendChild: noop }, documentElement: { style: {} },
    },
    MutationObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    alert: noop, confirm: function () { return true },
  }
  sandbox.window = sandbox
  sandbox.globalThis = sandbox
  sandbox.self = sandbox
  sandbox.window.__ModuleLoader__ = { load: function (def) { captured = def } }

  vm.createContext(sandbox)
  vm.runInContext(code, sandbox, { filename: 'client.js' })
  assert.ok(captured, 'bundle 未调用 __ModuleLoader__.load')
  const mod = captured.factory(function (name) {
    if (name === 'react') return fakeReact
    throw new Error('unexpected require: ' + name)
  })

  let settingsComponent = null
  mod.apply({
    slots: {
      inject: function (name, factory) { try { factory() } catch (e) { /* ignore */ } return noop },
      register: function (descriptor, component) { if (descriptor && descriptor.name === 'settings.section') settingsComponent = component; return noop },
    },
    sidebarRightTabs: { register: function () { return noop } },
    effect: function (fn) { try { fn() } catch (e) { /* ignore */ } return noop },
    get: function () { return undefined },
  })
  return { test: mod.__test || {}, settingsComponent }
}

test('已构建 bundle 的入口组件在渲染期不抛错', () => {
  const { test: components, settingsComponent } = loadBundle()
  const sampleHistory = [
    { id: 'h-done', status: 'done', files: ['a.png'], width: 1024, height: 1536, aspect: '2:3', resolution: '2K', createdAt: '2026-12-23T00:00:00Z' },
    { id: 'h-child', status: 'done', files: ['a.png'], width: 1024, height: 1536, aspect: '2:3', resolution: '2K', threadId: 'h-done', parentHistoryId: 'h-done', createdAt: '2026-12-23T00:02:00Z' },
    { id: 'h-failed', status: 'failed', error: '下载结果失败', downloadFailed: true, remoteUrl: 'http://127.0.0.1/x.png', createdAt: '2026-12-23T00:01:00Z' },
  ]
  const threadMeta = {
    'h-done': { threadId: 'h-done', count: 2, version: 1, latestId: 'h-child', isLatest: false, expanded: true },
    'h-child': { threadId: 'h-done', count: 2, version: 2, latestId: 'h-child', isLatest: true, expanded: true },
  }
  const targets = [
    ['AssistantDock', components.AssistantDock, { available: true, target: 'prompt', values: { prompt: '', requirement: '' }, context: {}, sessionId: 'render-test' }],
    ['ResultsPanel', components.ResultsPanel, { history: sampleHistory, job: null, threadMeta: threadMeta, onToggleThread: function () {}, onRegenerate: function () {}, onRetryDownload: function () {} }],
    ['ResultsPanel compact', components.ResultsPanel, { compact: true, history: sampleHistory, job: null, onRegenerate: function () {}, onReuse: function () {} }],
    ['HistoryModal', components.HistoryModal, { open: true, onClose: function () {}, history: sampleHistory, counts: { all: 3, done: 2, failed: 1, cancelled: 0, fav: 0 }, total: 3, onRegenerate: function () {}, onRetryDownload: function () {} }],
    ['WorkbenchPanel', components.WorkbenchPanel, { openConversation: function () {} }],
    ['ImageWorkbenchSettings', components.ImageWorkbenchSettings, { active: false }],
    ['settings.section', settingsComponent, {}],
    ['ConfigModal', components.ConfigModal, { open: false, onClose: function () {} }],
    ['MaintenanceModal', components.MaintenanceModal, { open: false, onClose: function () {} }],
    ['RightbarWorkbench', components.RightbarWorkbench, {}],
    ['WorkbenchToolRow', components.WorkbenchToolRow, {}],
    ['ImageGenRow', components.ImageGenRow, {}],
    ['SessionWorkbenchBridge', components.SessionWorkbenchBridge, {}],
    ['SidebarIcon', components.SidebarIcon, { name: 'sparkles' }],
  ]
  const failures = []
  for (const [name, Comp, props] of targets) {
    if (typeof Comp !== 'function') continue
    try {
      Comp(props)
    } catch (e) {
      failures.push(name + ': ' + String((e && e.message) || e))
    }
  }
  assert.deepEqual(failures, [], '渲染期抛错：\n' + failures.join('\n'))
})
