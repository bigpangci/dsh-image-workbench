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
  'DirectorModal',
  'GenerateConfirmModal',
  'HistoryModal',
  'ImageGenRow',
  'ImageWorkbenchSettings',
  'MaintenanceModal',
  'ModelPresetPanel',
  'ProjectWorkspace',
  'ResultsPanel',
  'RightbarWorkbench',
  'SessionWorkbenchBridge',
  'SidebarIcon',
  'SlotGrid',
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
  'generate_project_shots',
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

  // 最小交互 React 运行时（测试专用）：支持 hooks、事件与重渲染，不引入第三方依赖。
  var activeRunner = null
  var hookCursor = 0
  var pendingEffects = []

  function depsChanged(prev, next) {
    if (!prev || !next) return true
    if (prev.length !== next.length) return true
    for (var i = 0; i < next.length; i++) {
      if (!Object.is(prev[i], next[i])) return true
    }
    return false
  }

  function nextHook(kind) {
    if (!activeRunner) throw new Error('hook 只能在组件渲染期间调用')
    var index = hookCursor++
    var slots = activeRunner.slots
    if (!slots[index] || slots[index].kind !== kind) slots[index] = { kind: kind }
    return slots[index]
  }

  var fakeReact = {
    version: '0.0.0-boot-smoke',
    createElement: function (type, props) {
      var children = Array.prototype.slice.call(arguments, 2)
      var p = Object.assign({}, props || {})
      if (children.length) p.children = children.length === 1 ? children[0] : children
      return { __vnode: true, type: type, props: p }
    },
    Fragment: function Fragment() {},
    memo: function (component) {
      var wrapped = function (props) { return component(props) }
      wrapped.__iwbMemoOf = component
      return wrapped
    },
    forwardRef: function (render) { return render },
    createContext: function (value) {
      function Provider(props) { return props && props.children }
      function Consumer(props) { return props && typeof props.children === 'function' ? props.children(value) : null }
      return { Provider: Provider, Consumer: Consumer, _value: value }
    },
    createPortal: function (children) { return children },
    cloneElement: function (element) { return element },
    isValidElement: function (value) { return !!(value && typeof value === 'object' && '__vnode' in value) },
    Children: { map: function (list) { return list }, forEach: function () {}, count: function () { return 0 }, toArray: function (list) { return list || [] }, only: function (child) { return child } },
    useState: function (initial) {
      var owner = activeRunner
      var slot = nextHook('state')
      if (!('value' in slot)) slot.value = typeof initial === 'function' ? initial() : initial
      function setState(next) {
        var value = typeof next === 'function' ? next(slot.value) : next
        if (Object.is(value, slot.value)) return
        slot.value = value
        if (owner && owner.schedule) owner.schedule()
      }
      return [slot.value, setState]
    },
    useReducer: function (reducer, initial, init) {
      var owner = activeRunner
      var slot = nextHook('state')
      if (!('value' in slot)) slot.value = typeof init === 'function' ? init(initial) : initial
      function dispatch(action) {
        var value = reducer(slot.value, action)
        if (Object.is(value, slot.value)) return
        slot.value = value
        if (owner && owner.schedule) owner.schedule()
      }
      return [slot.value, dispatch]
    },
    useRef: function (initial) {
      var slot = nextHook('ref')
      if (!('current' in slot)) slot.current = initial
      return slot
    },
    useMemo: function (factory, deps) {
      var slot = nextHook('memo')
      if (!('inited' in slot) || depsChanged(slot.deps, deps)) {
        slot.value = factory()
        slot.deps = deps
        slot.inited = true
      }
      return slot.value
    },
    useCallback: function (fn, deps) {
      var slot = nextHook('callback')
      if (!('inited' in slot) || depsChanged(slot.deps, deps)) {
        slot.value = fn
        slot.deps = deps
        slot.inited = true
      }
      return slot.value
    },
    useEffect: function (fn, deps) {
      var slot = nextHook('effect')
      var changed = !slot.inited || depsChanged(slot.deps, deps)
      slot.inited = true
      slot.deps = deps
      if (changed) pendingEffects.push({ slot: slot, fn: fn })
    },
    useLayoutEffect: function (fn, deps) {
      fakeReact.useEffect(fn, deps)
    },
    useContext: function (context) { return context ? context._value : undefined },
    useId: function () {
      var slot = nextHook('id')
      if (!slot.id) slot.id = 'iwb-test-id-' + hookCursor
      return slot.id
    },
    useSyncExternalStore: function (subscribe, getSnapshot) { return getSnapshot ? getSnapshot() : undefined },
    startTransition: function (fn) { fn() },
    useTransition: function () { return [false, function (fn) { if (typeof fn === 'function') fn() }] },
    useDeferredValue: function (value) { return value },
  }

  function appendVNode(parent, vnode) {
    if (vnode === null || vnode === undefined || typeof vnode === 'boolean') return
    if (typeof vnode === 'string' || typeof vnode === 'number') {
      parent.appendChild(document.createTextNode(String(vnode)))
      return
    }
    if (Array.isArray(vnode)) {
      for (var i = 0; i < vnode.length; i++) appendVNode(parent, vnode[i])
      return
    }
    if (!vnode || !vnode.__vnode) {
      parent.appendChild(document.createTextNode(String(vnode)))
      return
    }
    var type = vnode.type
    var props = vnode.props || {}
    if (type === fakeReact.Fragment) {
      appendVNode(parent, props.children)
      return
    }
    if (typeof type === 'function') {
      if (type.__iwbMemoOf) type = type.__iwbMemoOf
      appendVNode(parent, type(props))
      return
    }
    if (typeof type !== 'string') return
    var svgTag = type === 'svg' || type === 'path' || type === 'g' || type === 'circle' || type === 'rect'
    var el = svgTag ? document.createElementNS('http://www.w3.org/2000/svg', type) : document.createElement(type)
    function bindEvent(name, fn) {
      el.addEventListener(name, function (ev) { fn(ev) })
    }
    for (var key in props) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) continue
      var val = props[key]
      if (key === 'children' || key === 'key') continue
      if (key === 'ref') {
        if (val) {
          if (typeof val === 'function') val(el)
          else val.current = el
        }
        continue
      }
      if (key === 'dangerouslySetInnerHTML') {
        if (val && typeof val.__html === 'string') el.innerHTML = val.__html
        continue
      }
      if (key === 'style' && val && typeof val === 'object') {
        for (var sk in val) {
          if (Object.prototype.hasOwnProperty.call(val, sk)) {
            try { el.style[sk] = val[sk] } catch (e) { /* ignore */ }
          }
        }
        continue
      }
      if (key === 'className') { el.setAttribute('class', val === null || val === undefined ? '' : String(val)); continue }
      if (key === 'htmlFor') { el.setAttribute('for', String(val)); continue }
      if (key === 'value') { el.value = val === null || val === undefined ? '' : String(val); continue }
      if (key === 'checked') { el.checked = !!val; continue }
      if (key === 'disabled') { el.disabled = !!val; continue }
      if (key.indexOf('on') === 0 && typeof val === 'function') {
        bindEvent(key.slice(2).toLowerCase(), val)
        continue
      }
      if (val === false || val === null || val === undefined) continue
      if (val === true) { el.setAttribute(key, ''); continue }
      el.setAttribute(key, String(val))
    }
    if (!props.dangerouslySetInnerHTML) appendVNode(el, props.children)
    if (type === 'select' && props.value !== undefined && props.value !== null) el.value = String(props.value)
    parent.appendChild(el)
  }

  function findButton(container, label) {
    var buttons = Array.prototype.slice.call(container.querySelectorAll('button'))
    var i
    for (i = 0; i < buttons.length; i++) {
      if (String(buttons[i].textContent || '').trim() === label) return buttons[i]
    }
    for (i = 0; i < buttons.length; i++) {
      if (String(buttons[i].textContent || '').trim().indexOf(label) >= 0) return buttons[i]
    }
    return null
  }

  function mountTest(key, props, parent, options) {
    var test = window.__mod__ && window.__mod__.__test
    var component = test && test[key]
    if (typeof component !== 'function') throw new Error('未知测试组件：' + key)
    var container = document.createElement('div')
    container.className = 'iwb-test-mount'
    ;(parent || document.body).appendChild(container)
    var runner = {
      slots: [],
      props: props || {},
      mounted: true,
      rendering: false,
      dirty: false,
      schedule: function () {
        if (!runner.mounted) return
        if (runner.rendering) { runner.dirty = true; return }
        runner.render()
      },
      render: function () {
        if (runner.rendering) { runner.dirty = true; return }
        var guard = 0
        do {
          runner.dirty = false
          runner.rendering = true
          activeRunner = runner
          hookCursor = 0
          pendingEffects = []
          var frag = document.createDocumentFragment()
          appendVNode(frag, fakeReact.createElement(component, runner.props))
          while (container.firstChild) container.removeChild(container.firstChild)
          container.appendChild(frag)
          var effects = options && options.skipEffects ? [] : pendingEffects.slice()
          pendingEffects = []
          for (var i = 0; i < effects.length; i++) {
            var ef = effects[i]
            try {
              if (typeof ef.slot.cleanup === 'function') ef.slot.cleanup()
              ef.slot.cleanup = ef.fn()
            } catch (e) {
              window.__testErrors__ = (window.__testErrors__ || []).concat(String((e && e.stack) || e))
            }
          }
          activeRunner = null
          runner.rendering = false
          guard++
        } while (runner.dirty && guard < 30)
      },
      unmount: function () {
        runner.mounted = false
        activeRunner = runner
        for (var i = 0; i < runner.slots.length; i++) {
          var slot = runner.slots[i]
          if (slot && slot.kind === 'effect' && typeof slot.cleanup === 'function') {
            try { slot.cleanup() } catch (e) { /* ignore */ }
            slot.cleanup = null
          }
        }
        activeRunner = null
        if (container.parentNode) container.parentNode.removeChild(container)
      },
    }
    runner.render()
    return {
      container: container,
      text: function () { return container.textContent || '' },
      query: function (selector) { return container.querySelector(selector) },
      queryAll: function (selector) { return Array.prototype.slice.call(container.querySelectorAll(selector)) },
      click: function (el) {
        if (!el) return
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      },
      change: function (el) {
        if (!el) return
        el.dispatchEvent(new Event('change', { bubbles: true }))
      },
      rerender: function (nextProps) { runner.props = nextProps || {}; runner.render() },
      unmount: runner.unmount,
    }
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

    interactions: async function () {
      var results = []
      function expect(name, ok, detail) {
        results.push({ name: name, ok: !!ok, detail: detail === undefined ? '' : String(detail) })
      }
      var test = window.__mod__ && window.__mod__.__test
      if (!test) return { error: '尚未执行 factory', checks: [], errors: [] }
      window.__testErrors__ = []
      var handles = []
      try {
        // 1) 生成确认弹窗：预算勾选、确认参数、错误态
        var confirmCalls = []
        var preview = {
          presetName: '测试预设', provider: 'ark-seedream', model: 'doubao-test', aspect: '1:1', resolution: '2K', count: 1,
          prompt: '把猫改成橘色', fullPrompt: 'FULL PROMPT', apiPrompt: 'API PROMPT', refs: [], warnings: [],
        }
        var confirmRequest = {
          title: '确认重新生成',
          preview: preview,
          budget: { blocked: false, requiresConfirmation: true, status: 'warn', message: '预计超出预算', known: true, amount: 1.25, currency: 'CNY', limits: {}, spent: {} },
          confirmLabel: '确认重新生成',
          note: '重新生成会重新调用模型生成 1 张图片，可能产生费用；原结果不会删除。',
        }
        var confirmBase = {
          request: confirmRequest, busy: false, error: '',
          onCancel: function () { confirmCalls.push('cancel') },
          onConfirm: function (opts) { confirmCalls.push('confirm:' + JSON.stringify(opts)) },
        }
        var h1 = mountTest('GenerateConfirmModal', confirmBase)
        handles.push(h1)
        var t1 = h1.text()
        expect('确认弹窗展示模型与参数',
          t1.indexOf('测试预设') >= 0 && t1.indexOf('doubao-test') >= 0 && t1.indexOf('2K') >= 0 && t1.indexOf('预计') >= 0,
          t1.slice(0, 160))
        var confirmBtn = findButton(h1.container, '确认重新生成')
        expect('预算超限时确认按钮初始禁用', !!confirmBtn && confirmBtn.disabled === true, confirmBtn ? String(confirmBtn.disabled) : 'missing')
        var ack = h1.query('input[type=checkbox]')
        expect('确认弹窗存在预算确认勾选框', !!ack)
        if (ack) { ack.checked = true; h1.change(ack) }
        confirmBtn = findButton(h1.container, '确认重新生成')
        expect('勾选预算确认后按钮启用', !!confirmBtn && confirmBtn.disabled === false, confirmBtn ? String(confirmBtn.disabled) : 'missing')
        if (confirmBtn) h1.click(confirmBtn)
        expect('点击确认回调带 budgetOverride=true', confirmCalls.length === 1 && confirmCalls[0] === 'confirm:{"budgetOverride":true}', JSON.stringify(confirmCalls))
        h1.unmount(); handles.pop()

        var errorCalls = []
        var errorProps = Object.assign({}, confirmBase, {
          request: Object.assign({}, confirmRequest, { budget: null }),
          error: '模型已变化，请重新操作',
          onCancel: function () { errorCalls.push('cancel') },
          onConfirm: function () { errorCalls.push('confirm') },
        })
        var h1b = mountTest('GenerateConfirmModal', errorProps)
        handles.push(h1b)
        expect('确认弹窗展示错误信息', h1b.text().indexOf('模型已变化') >= 0)
        var closeBtn = findButton(h1b.container, '关闭并重新操作')
        if (closeBtn) h1b.click(closeBtn)
        expect('错误态按钮触发取消而非确认', errorCalls.length === 1 && errorCalls[0] === 'cancel', JSON.stringify(errorCalls))
        h1b.unmount(); handles.pop()

        // 2) 历史弹窗：版本链折叠/展开、重新生成、重试下载、Escape 关闭
        var calls = []
        var oldRec = { id: 'h-old', status: 'done', prompt: '旧版提示词', threadId: 't-root', resolution: '1K', aspect: '1:1', createdAt: '2026-01-01T00:00:00Z' }
        var newRec = { id: 'h-new', status: 'done', prompt: '新版提示词', threadId: 't-root', parentHistoryId: 'h-old', resolution: '1K', aspect: '1:1', createdAt: '2026-01-02T00:00:00Z' }
        var failRec = { id: 'h-fail', status: 'failed', prompt: '失败提示词', error: '下载结果失败', downloadFailed: true, remoteUrl: 'http://127.0.0.1/result.png', createdAt: '2026-01-03T00:00:00Z' }
        var editSource = null
        var historyProps = {
          open: true,
          onClose: function () { calls.push('close') },
          history: [failRec, newRec, oldRec],
          total: 3,
          autoThumb: false,
          query: '',
          favoriteOnly: false,
          counts: { all: 3, done: 2, failed: 1, cancelled: 0, fav: 0 },
          onRegenerate: function (r) { calls.push('regen:' + r.id) },
          onRetry: function (r) { calls.push('retry:' + r.id) },
          onRetryDownload: function (r) { calls.push('dl:' + r.id) },
          onReuse: function (record, opts) { editSource = { id: record.id, opts: opts } },
          onReuseParams: function () {}, onFavorite: function () {}, onDelete: function () {},
          onCompare: function () {}, onViewPrompt: function () {}, onReview: function () {},
        }
        var h2 = mountTest('HistoryModal', historyProps)
        handles.push(h2)
        var t2 = h2.text()
        expect('历史弹窗折叠旧版本，仅显示最新版', t2.indexOf('新版提示词') >= 0 && t2.indexOf('旧版提示词') < 0, t2.slice(0, 180))
        var chainBtn = findButton(h2.container, '版本链 2')
        expect('历史弹窗显示版本链入口', !!chainBtn)
        if (chainBtn) h2.click(chainBtn)
        t2 = h2.text()
        expect('点击版本链展开旧版本', t2.indexOf('新版提示词') >= 0 && t2.indexOf('旧版提示词') >= 0, t2.slice(0, 180))
        var oldCard = h2.query('[data-result-id="h-old"]')
        var editBtn = oldCard && findButton(oldCard, '继续修改')
        var beforeEdit = calls.length
        if (editBtn) h2.click(editBtn)
        expect('续改旧版本保留来源和已展开的版本链', editSource && editSource.id === 'h-old' &&
          editSource.opts.origin === 'history' && editSource.opts.expandedThreads['t-root'] && calls.length === beforeEdit)
        h2.rerender(Object.assign({}, historyProps, { suspended: true }))
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect('续改确认期间历史弹窗不响应 Escape', calls.length === beforeEdit)
        h2.rerender(historyProps)
        expect('取消续改后旧版本仍然可见', !!h2.query('[data-result-id="h-old"]'))
        var collapseBtn = findButton(h2.container, '收起版本链')
        expect('展开后按钮切换为收起', !!collapseBtn)
        if (collapseBtn) h2.click(collapseBtn)
        t2 = h2.text()
        expect('收起版本链后旧版本再次隐藏', t2.indexOf('旧版提示词') < 0)

        function cardByText(root, text) {
          var cards = root.querySelectorAll('.iwb-result-card')
          for (var i = 0; i < cards.length; i++) {
            if (String(cards[i].textContent || '').indexOf(text) >= 0) return cards[i]
          }
          return null
        }
        var newCard = cardByText(h2.container, '新版提示词')
        var regenBtn = newCard ? findButton(newCard, '重新生成') : null
        expect('完成态卡片显示重新生成按钮', !!regenBtn)
        if (regenBtn) h2.click(regenBtn)
        expect('完成态重新生成调用 onRegenerate', calls.indexOf('regen:h-new') >= 0 && calls.indexOf('retry:h-new') < 0, JSON.stringify(calls))
        var failCard = cardByText(h2.container, '失败提示词')
        var dlBtn = failCard ? findButton(failCard, '重试下载') : null
        expect('下载失败卡片显示重试下载按钮', !!dlBtn)
        if (dlBtn) h2.click(dlBtn)
        var failRegen = failCard ? findButton(failCard, '重新生成') : null
        if (failRegen) h2.click(failRegen)
        expect('失败卡片重试下载与重新生成分别回调',
          calls.indexOf('dl:h-fail') >= 0 && calls.indexOf('retry:h-fail') >= 0 && calls.indexOf('regen:h-fail') < 0,
          JSON.stringify(calls))
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect('Escape 关闭历史弹窗', calls.indexOf('close') >= 0, JSON.stringify(calls))
        h2.unmount(); handles.pop()
        var restored = mountTest('HistoryModal', Object.assign({}, historyProps, {
          initialThreads: editSource && editSource.opts.expandedThreads,
          focusRecordId: 'h-old',
        }))
        handles.push(restored)
        expect('返回原结果时重新展开来源版本链', !!restored.query('[data-result-id="h-old"]'))
        restored.unmount(); handles.pop()

        // 3) 紧凑结果卡：重新生成入口
        var compactCalls = []
        var h3 = mountTest('ResultsPanel', {
          compact: true,
          history: [newRec],
          job: null,
          autoThumb: false,
          onRegenerate: function (r) { compactCalls.push(r.id) },
          onReuse: function () {}, onFavorite: function () {}, onCompare: function () {}, onViewPrompt: function () {},
        })
        handles.push(h3)
        var compactRegen = h3.query('button[aria-label="重新生成"]')
        expect('紧凑结果卡显示重新生成入口', !!compactRegen)
        if (compactRegen) h3.click(compactRegen)
        expect('点击紧凑卡重新生成调用 onRegenerate', compactCalls.length === 1 && compactCalls[0] === 'h-new', JSON.stringify(compactCalls))
        h3.unmount(); handles.pop()

        // 4) 参考槽位：点击切换目标、移除不切槽
        var selected = []
        var removed = []
        var h4 = mountTest('SlotGrid', {
          modeDef: { slots: ['base', 'extra'], required: ['base'], requiredAny: [] },
          slots: { base: [{ uid: 'u1', type: 'upload', name: '原图素材', label: '原图' }], extra: [] },
          targetSlot: 'base',
          setTargetSlot: function (slot) { selected.push(slot) },
          onRemove: function (slot, uid) { removed.push(slot + ':' + uid) },
          refCount: 1,
          maxRefs: 4,
          simple: false,
        })
        handles.push(h4)
        var groups = h4.queryAll('.iwb-slot')
        expect('槽位网格渲染两个槽位', groups.length === 2, String(groups.length))
        if (groups.length >= 2) h4.click(groups[1])
        expect('点击槽位设置当前目标', selected.length === 1 && selected[0] === 'extra', JSON.stringify(selected))
        var removeBtn = groups.length ? groups[0].querySelector('.iwb-slot-x') : null
        expect('已填充槽位显示移除按钮', !!removeBtn)
        if (removeBtn) h4.click(removeBtn)
        expect('移除按钮触发 onRemove 且不改变目标槽位',
          removed.length === 1 && removed[0] === 'base:u1' && selected.length === 1,
          JSON.stringify({ removed: removed, selected: selected }))
        h4.unmount(); handles.pop()

        // 4.1) 多图槽位：工作室紧凑卡只显示主图，参考顺序面板按需展开
        var multiSelected = []
        var multiReordered = []
        var studioHost = document.createElement('div')
        studioHost.className = 'iwb-root iwb-main-root'
        studioHost.style.cssText = 'width:420px;height:560px;'
        studioHost.innerHTML = '<div class="iwb-workspace" style="height:100%"><main class="iwb-canvas iwb-studio" style="height:100%"><div class="iwb-canvas-inner"><div class="iwb-studio-slot-host"></div></div></main></div>'
        document.body.appendChild(studioHost)
        var hMulti = mountTest('SlotGrid', {
          modeDef: { slots: ['character', 'outfit'], required: ['character'], requiredAny: [] },
          slots: {
            character: [
              { uid: 'r1', type: 'role', roleId: 'role-1', roleName: '角色甲', refId: 'r-1', label: '头像' },
              { uid: 'r2', type: 'role', roleId: 'role-1', roleName: '角色甲', refId: 'r-2', label: '全身' },
            ],
            outfit: [],
          },
          roles: [{ id: 'role-1', name: '角色甲', refs: [{ id: 'r-1', label: '头像', primary: true }, { id: 'r-2', label: '全身' }] }],
          targetSlot: 'character',
          setTargetSlot: function (slot) { multiSelected.push(slot) },
          onRemove: function () {},
          onReorderSlot: function (slot, uid, direction) { multiReordered.push([slot, uid, direction]) },
          refCount: 2,
          maxRefs: 10,
          simple: false,
        }, studioHost.querySelector('.iwb-studio-slot-host'))
        handles.push(hMulti)
        var multiSlot = hMulti.query('.iwb-slot')
        var multiPick = hMulti.query('.iwb-slot-pick')
        var multiRefs = hMulti.query('.iwb-slot-refs')
        var slotHeight = multiSlot ? multiSlot.offsetHeight : 0
        var pickHeight = multiPick ? multiPick.offsetHeight : 0
        expect('工作室多图槽位主图铺满槽位且参考面板默认收起',
          slotHeight >= 58 && pickHeight >= slotHeight - 4 && (!multiRefs || multiRefs.offsetHeight === 0),
          JSON.stringify({ slotHeight: slotHeight, pickHeight: pickHeight, refsHeight: multiRefs ? multiRefs.offsetHeight : -1 }))
        var multiBadge = hMulti.query('.iwb-slot-multi')
        expect('多图槽位用按钮角标显示张数',
          !!multiBadge && multiBadge.tagName === 'BUTTON' && String(multiBadge.textContent).trim() === '2' &&
            multiBadge.getAttribute('aria-expanded') === 'false',
          multiBadge ? multiBadge.outerHTML.slice(0, 120) : 'missing')
        if (multiBadge) hMulti.click(multiBadge)
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        var openedSlot = hMulti.query('.iwb-slot')
        var openedRefs = hMulti.query('.iwb-slot-refs')
        expect('点击角标展开参考顺序面板并设为当前目标',
          !!openedSlot && openedSlot.classList.contains('refs-open') && openedRefs && openedRefs.offsetHeight > 0 &&
            multiSelected.indexOf('character') >= 0,
          JSON.stringify({ open: !!(openedSlot && openedSlot.classList.contains('refs-open')), refsHeight: openedRefs ? openedRefs.offsetHeight : -1, selected: multiSelected }))
        var moveButtons = hMulti.queryAll('.iwb-slot-strip-move')
        if (moveButtons.length >= 2) hMulti.click(moveButtons[1])
        expect('展开面板可调整槽位内参考顺序',
          multiReordered.length === 1 && multiReordered[0][0] === 'character' && multiReordered[0][1] === 'r1' && multiReordered[0][2] === 1,
          JSON.stringify(multiReordered))
        var closeBadge = hMulti.query('.iwb-slot-multi')
        if (closeBadge) hMulti.click(closeBadge)
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        var closedSlot = hMulti.query('.iwb-slot')
        var closedRefs = hMulti.query('.iwb-slot-refs')
        expect('再次点击角标收起参考顺序面板',
          !!closedSlot && !closedSlot.classList.contains('refs-open') && closedRefs && closedRefs.offsetHeight === 0,
          JSON.stringify({ open: !!(closedSlot && closedSlot.classList.contains('refs-open')), refsHeight: closedRefs ? closedRefs.offsetHeight : -1 }))
        hMulti.unmount(); handles.pop()
        studioHost.remove()

        // 4.5) 返回原结果：结果列表重新聚焦来源卡片并滚回原位
        var focusedScroll = []
        var nativeScrollIntoView = Element.prototype.scrollIntoView
        Element.prototype.scrollIntoView = function () { focusedScroll.push(this.getAttribute('data-result-id')) }
        try {
          var focusHistory = []
          for (var fi = 0; fi < 40; fi++) {
            focusHistory.push({ id: 'focus-' + fi, status: 'done', prompt: '聚焦提示词 ' + fi, files: ['p' + fi + '.png'], aspect: '1:1', resolution: '1K' })
          }
          var hFocus = mountTest('ResultsPanel', {
            history: focusHistory,
            job: null,
            autoThumb: false,
            focusRecordId: 'focus-33',
            focusNonce: 1,
            onRegenerate: function () {}, onReuse: function () {}, onFavorite: function () {},
            onCompare: function () {}, onViewPrompt: function () {},
          })
          handles.push(hFocus)
          expect('返回原结果时聚焦并滚到来源卡片', focusedScroll.indexOf('focus-33') >= 0,
            JSON.stringify(focusedScroll.slice(0, 4)))
          hFocus.unmount(); handles.pop()
        } finally {
          Element.prototype.scrollIntoView = nativeScrollIntoView
        }

        // 5) 导演弹窗：逐镜勾选、改词并保存到当前项目
        var dirRun = {
          id: 'dir-test', projectId: 'p-dir', projectName: '导演项目', goal: '六镜选拍', status: 'retry_ready',
          shotIds: ['s1', 's2'], activeShotIds: [], retryShotIds: ['s1', 's2'], retryCount: 0, maxRetries: 1,
          historyIds: [], todos: [], progress: [
            { shotId: 's1', title: '镜头一', status: 'missing', score: null, retry: true },
            { shotId: 's2', title: '镜头二', status: 'low', score: 50, retry: true },
          ], reviewSummary: null, warnings: [],
        }
        var dirPromptSave = null
        var dirRefreshed = 0
        var originalFetch = window.fetch
        window.fetch = function (url, init) {
          var target = String(url)
          var method = init && init.method ? String(init.method) : 'GET'
          if (target.indexOf('/director/runs?projectId=') >= 0) {
            return Promise.resolve({ ok: true, text: function () { return Promise.resolve(JSON.stringify({ items: [dirRun] })) } })
          }
          if (target.indexOf('/projects/p-dir/shots/') >= 0 && method === 'PUT') {
            dirPromptSave = JSON.parse(String(init && init.body || '{}'))
            return Promise.resolve({ ok: true, text: function () { return Promise.resolve(JSON.stringify({ ok: true })) } })
          }
          return originalFetch(url, init)
        }
        try {
          var h5 = mountTest('DirectorModal', {
            open: true,
            project: {
              id: 'p-dir', name: '导演项目',
              shots: [
                { id: 's1', title: '镜头一', prompt: '原始雨夜街角', status: 'failed' },
                { id: 's2', title: '镜头二', prompt: '原始天台对峙', status: 'done' },
              ],
            },
            onRefreshProjects: function () { dirRefreshed++ },
            toast: function () {},
            onClose: function () {},
          })
          handles.push(h5)
          await new Promise(function (resolve) { setTimeout(resolve, 40) })
          var dirText = h5.text()
          expect('导演弹窗显示逐镜选择和改词入口', dirText.indexOf('本轮镜头') >= 0 && dirText.indexOf('原始雨夜街角') >= 0 && !!findButton(h5.container, '改词'))
          var editBtn = findButton(h5.container, '改词')
          if (editBtn) h5.click(editBtn)
          var promptInput = h5.query('textarea[aria-label="编辑「镜头一」提示词"]')
          expect('点击改词展开提示词编辑框', !!promptInput)
          if (promptInput) {
            promptInput.value = '改后的雨夜街角，霓虹倒影'
            h5.change(promptInput)
            var saveBtn = findButton(h5.container, '保存改词')
            expect('改词未保存时禁用预览按钮', !!findButton(h5.container, '请先保存或取消改词'))
            if (saveBtn) h5.click(saveBtn)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 40) })
          expect('保存改词写入当前镜头并刷新项目', !!dirPromptSave && dirPromptSave.prompt === '改后的雨夜街角，霓虹倒影' && dirRefreshed === 1,
            JSON.stringify({ save: dirPromptSave, refreshed: dirRefreshed }))
          h5.unmount(); handles.pop()
        } finally {
          window.fetch = originalFetch
        }

        // 6) 模型设置：供应商账号共享 Key，模型只描述 Model ID / 档案
        var settingsCalls = []
        var modelProviderDesc = {
          id: 'ark-seedream', label: '火山方舟', description: '测试 Provider',
          defaults: {
            baseUrl: 'https://ark.example/api/v3', apiKey: '', apiKeyEnv: 'ARK_API_KEY',
            model: 'doubao-seedream-5-5-261028', modelProfile: '', timeoutSec: 180, downloadTimeoutSec: 60,
            retry: 1, concurrency: 2, pricePerImage: 0, priceCurrency: 'CNY',
          },
          capabilities: { resolutions: ['1K'], aspects: ['3:4'], outputFormats: ['png'], backgrounds: ['opaque'], supportsTransparent: false, maxRefs: 10 },
          profiles: [{ id: '5.5', label: 'Seedream 5.5', model: 'doubao-seedream-5-5-261028' }, { id: '5.0-flash', label: 'Seedream 5.0-flash', model: 'doubao-seedream-5-0-flash-260915' }],
        }
        var mockAccount = {
          id: 'acct-1', name: '火山方舟主账号', providerId: 'ark-seedream',
          configValues: { baseUrl: 'https://ark.example/api/v3', apiKeyEnv: 'ARK_API_KEY', timeoutSec: 180, downloadTimeoutSec: 60, retry: 1, concurrency: 2 },
          apiKey: '', hasKey: true, keySource: 'config', keyHint: '••••1234', clearKey: false, modelCount: 2,
        }
        var mockModel = {
          id: 'm-55', name: '5.5 主力', accountId: 'acct-1', providerId: 'ark-seedream',
          configValues: { model: 'doubao-seedream-5-5-261028', modelProfile: '', pricePerImage: 0, priceCurrency: 'CNY' },
          capabilityOverrides: {}, capabilitiesResolved: modelProviderDesc.capabilities, pricingResolved: { currency: 'CNY', inputPerImage: 0.05, perImage: null, outputByPixels: [{ maxPixels: 1, price: 0.13 }] },
          hasKey: true, keyHint: '••••1234', keySource: 'config',
        }
        var mockModel2 = Object.assign({}, mockModel, { id: 'm-flash', name: 'flash 草稿', configValues: { model: 'doubao-seedream-5-0-flash-260915', modelProfile: '5.0-flash', pricePerImage: 0, priceCurrency: 'CNY' } })
        var mockWs = {
          providers: [modelProviderDesc], accountDrafts: [mockAccount], accountDraft: mockAccount,
          presetDrafts: [mockModel, mockModel2], draft: mockModel, activePresetId: 'm-55',
          modelDirty: false, busy: '', ready: true, modelResult: null,
          selectAccount: function (id) { settingsCalls.push('account:' + id) },
          selectPreset: function (id) { settingsCalls.push('model:' + id) },
          updateAccount: function (k, v) { settingsCalls.push('account-field:' + k + '=' + v) },
          updateAccountConfigValue: function (k, v) { settingsCalls.push('account-config:' + k + '=' + v) },
          update: function (k, v) { settingsCalls.push('model-field:' + k + '=' + v) },
          updateConfigValue: function (k, v) { settingsCalls.push('model-config:' + k + '=' + v) },
          updateDraft: function (patch) { settingsCalls.push('draft:' + JSON.stringify(patch)) },
          addAccount: function (pid) { settingsCalls.push('add-account:' + pid) },
          removeAccount: function (id) { settingsCalls.push('remove-account:' + id) },
          addModel: function (aid) { settingsCalls.push('add-model:' + aid) },
          duplicatePreset: function (id) { settingsCalls.push('dup:' + id) },
          removePreset: function (id) { settingsCalls.push('del:' + id) },
          setDefaultPreset: function (id) { settingsCalls.push('default:' + id) },
          importPresets: function () {}, switchProvider: function (pid) { settingsCalls.push('switch:' + pid) },
          testModel: function () {}, setModelResult: function () {},
        }
        var h6 = mountTest('ModelPresetPanel', { ws: mockWs })
        handles.push(h6)
        var setText = h6.text()
        expect('模型设置显示供应商账号与共享 Key', setText.indexOf('供应商账号') >= 0 && setText.indexOf('火山方舟主账号') >= 0 && setText.indexOf('2 个模型') >= 0 && setText.indexOf('Key ••••1234') >= 0, setText.slice(0, 220))
        expect('模型设置列出同账号下的两个模型', setText.indexOf('5.5 主力') >= 0 && setText.indexOf('flash 草稿') >= 0 && setText.indexOf('doubao-seedream-5-0-flash-260915') >= 0)
        var cardNodes = h6.queryAll('.iwb-preset-model-card')
        var cardRects = cardNodes.map(function (n) { return n.getBoundingClientRect() })
        var cardsOverlap = cardRects.length > 1 && cardRects[0].bottom > cardRects[1].top + 0.5
        var modelList = h6.query('.iwb-preset-model-list')
        expect('模型卡片不重叠且不被压缩',
          cardRects.length === 2 && !cardsOverlap && cardRects[0].height >= 50,
          JSON.stringify(cardRects.map(function (r) { return { top: r.top, bottom: r.bottom, height: r.height } })))
        expect('模型列表不设内部滚动容器',
          !!modelList && getComputedStyle(modelList).overflowY === 'visible')
        var modelIdSelect = h6.query('select[aria-label="Model ID"]')
        expect('Model ID 使用下拉选择', !!modelIdSelect && modelIdSelect.value === 'doubao-seedream-5-5-261028', modelIdSelect ? modelIdSelect.value : 'missing')
        var profileSelect = h6.query('select[aria-label="模型档案"]')
        expect('模型档案默认自动识别', !!profileSelect && profileSelect.value === '', profileSelect ? profileSelect.value : 'missing')
        var advancedDetails = h6.query('details.iwb-config-section')
        expect('模型档案收进高级设置', !!advancedDetails && advancedDetails.contains(profileSelect))
        if (advancedDetails) advancedDetails.open = true
        var advancedLabels = Array.prototype.slice.call(advancedDetails ? advancedDetails.querySelectorAll('.iwb-field-label') : []).map(function (n) { return String(n.textContent || '').trim() })
        var requiredLabels = ['模型档案（可选）', '单张价格（用于预算估算）', '价格币种', '分辨率', '画幅', '输出格式', '背景类型', '最大参考图数', '单次请求张数', '透明背景支持']
        expect('高级设置字段完整',
          requiredLabels.every(function (label) { return advancedLabels.indexOf(label) >= 0 }),
          JSON.stringify(advancedLabels))
        expect('模型卡片不裁剪展开后的高级设置',
          !!advancedDetails && getComputedStyle(advancedDetails.closest('.iwb-preset-model-card')).overflow !== 'hidden')
        expect('供应商账号默认展示连接摘要并折叠连接配置',
          setText.indexOf('ark.example/api/v3') >= 0 && setText.indexOf('编辑连接配置') >= 0 && !h6.query('input[type=password]'))
        var editConnBtn = findButton(h6.container, '编辑连接配置')
        if (editConnBtn) h6.click(editConnBtn)
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        var keyInput = h6.query('input[type=password]')
        expect('点击编辑连接配置后显示共享 Key 输入框', !!keyInput)
        if (keyInput) {
          keyInput.value = 'new-shared-key'
          h6.change(keyInput)
        }
        expect('输入新 Key 调用账号级更新', settingsCalls.indexOf('account-field:apiKey=new-shared-key') >= 0, JSON.stringify(settingsCalls))
        var addModelBtn = findButton(h6.container, '新建模型')
        expect('模型区显示新建模型按钮', !!addModelBtn && addModelBtn.disabled === false)
        if (addModelBtn) h6.click(addModelBtn)
        expect('新建模型归属当前供应商账号', settingsCalls.indexOf('add-model:acct-1') >= 0, JSON.stringify(settingsCalls))
        var accountItem = h6.query('.iwb-preset-item')
        if (accountItem) h6.click(accountItem)
        expect('点击账号列表选中该供应商账号', settingsCalls.indexOf('account:acct-1') >= 0, JSON.stringify(settingsCalls))
        h6.unmount(); handles.pop()

        // 7) 项目工作台：切换项目、批次筛选、矩阵入口与重复入口收敛
        var originalProjectFetch = window.fetch
        window.fetch = function (url, init) {
          var target = String(url)
          if (target.indexOf('/api/image-workbench/') >= 0) {
            return Promise.resolve({
              ok: true, status: 200,
              text: function () { return Promise.resolve(JSON.stringify({ items: [], roles: [] })) },
            })
          }
          return originalProjectFetch(url, init)
        }
        try {
          var projectA = {
            id: 'p-a', name: '项目甲', type: 'film', brief: '', characterIds: [], styleKeywords: '', refs: [],
            shots: [
              { id: 's-a1', title: '镜头甲', prompt: '雨夜', status: 'planned', batchId: 'batch-alpha', mode: 'free' },
              { id: 's-a2', title: '镜头甲二', prompt: '天台', status: 'planned', mode: 'free' },
            ],
          }
          var projectB = {
            id: 'p-b', name: '项目乙', type: 'film', brief: '', characterIds: [], styleKeywords: '', refs: [],
            shots: [{ id: 's-b1', title: '镜头乙一', prompt: '街角', status: 'planned', mode: 'free' }],
          }
          var h7 = mountTest('ProjectWorkspace', {
            projects: [projectA, projectB], activeId: 'p-a', roles: [], presets: [],
            aspects: ['16:9'], resolutions: ['1K'], styleSamples: [],
            toast: function () {},
            onRefreshProjects: function () {},
          })
          handles.push(h7)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('项目工作台渲染项目列表、分镜与矩阵入口',
            h7.text().indexOf('镜头甲') >= 0 && !!findButton(h7.container, '矩阵铺镜头'),
            h7.text().slice(0, 160))
          var itemB = h7.queryAll('.iwb-project-ws-item').filter(function (node) {
            return String(node.textContent || '').indexOf('项目乙') >= 0
          })[0]
          if (itemB) h7.click(itemB)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var titleAfterB = h7.query('.iwb-project-title')
          expect('切换项目后不白屏并显示目标项目',
            !!titleAfterB && String(titleAfterB.textContent || '').indexOf('项目乙') >= 0 && h7.text().indexOf('镜头乙一') >= 0,
            h7.text().slice(0, 180))
          var itemA = h7.queryAll('.iwb-project-ws-item').filter(function (node) {
            return String(node.textContent || '').indexOf('项目甲') >= 0
          })[0]
          if (itemA) h7.click(itemA)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var batchSelect = h7.query('.iwb-project-batch-select')
          if (batchSelect) {
            batchSelect.value = 'batch-alpha'
            h7.change(batchSelect)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('批次筛选下只保留一个批量生成入口且按批次生效',
            h7.text().indexOf('批量生成本批（1）') >= 0 &&
              h7.text().indexOf('整批生成') < 0 &&
              h7.text().indexOf('删除本批') >= 0,
            h7.text().slice(0, 220))
          var matrixBtn = findButton(h7.container, '矩阵铺镜头')
          if (matrixBtn) h7.click(matrixBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('点击矩阵铺镜头打开矩阵弹窗',
            h7.text().indexOf('基础描述') >= 0 || h7.text().indexOf('应用到项目') >= 0,
            h7.text().slice(0, 200))
          var closeMatrix = h7.query('button[aria-label="关闭矩阵铺镜头"]')
          if (closeMatrix) h7.click(closeMatrix)
          h7.unmount(); handles.pop()
        } finally {
          window.fetch = originalProjectFetch
        }

        return { checks: results, errors: window.__testErrors__ || [] }
      } catch (e) {
        return { error: String((e && e.stack) || e), checks: results, errors: window.__testErrors__ || [] }
      } finally {
        for (var i = handles.length - 1; i >= 0; i--) {
          try { handles[i].unmount() } catch (e) { /* ignore */ }
        }
      }
    },

    // 独立测草稿布局与 DOM 操作，不启动工作台轮询和会话恢复。
    createLayout: async function (pane) {
      var mounted = mountTest('WorkbenchPanel', {}, document.body, { skipEffects: true })
      try {
        var field = mounted.query('.iwb-quick-composer textarea')
        var button = findButton(mounted.container, pane === 'shelf' ? '添加参考图' : '详细设置')
        if (!field || !button) return { ready: false }
        var visible = field.getBoundingClientRect().width > 0 && getComputedStyle(field).visibility === 'visible'
        field.value = '雨后书店'
        mounted.change(field)
        mounted.click(findButton(mounted.container, button.textContent.trim()))
        await new Promise(function (resolve) { requestAnimationFrame(resolve) })
        var input = mounted.query('#iwb-prompt-textarea')
        var panel = mounted.query(pane === 'shelf' ? '.iwb-side' : '.iwb-right')
        return { ready: visible, preserved: input && input.value === '雨后书店',
          opened: panel && getComputedStyle(panel).visibility === 'visible' && panel.contains(document.activeElement) }
      } finally { mounted.unmount() }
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
    check('__test 导出 17 个组件', sameList(boot.testKeys, EXPECTED_TEST_KEYS), JSON.stringify(boot.testKeys))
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
    check('tool.call.toolview 注册 16 个卡片', toolviews.length === EXPECTED_TOOLVIEW_KEYS.length, '实际 ' + toolviews.length)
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

    const wideCreate = await evaluate("window.__smoke__.createLayout('inspector')")
    check('宽屏从中央描述框展开参数并保留草稿', wideCreate.ready && wideCreate.preserved && wideCreate.opened, JSON.stringify(wideCreate))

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
    for (const pane of ['shelf', 'inspector']) {
      const flow = await evaluate('window.__smoke__.createLayout(' + JSON.stringify(pane) + ')')
      check('窄屏展开 ' + pane + ' 并保留草稿和焦点', flow.ready && flow.preserved && flow.opened, JSON.stringify(flow))
    }
    const narrow = await evaluate('window.__smoke__.cssProbe()')
    check('700px 视口宽度生效', narrow.viewportWidth === 700, String(narrow.viewportWidth))
    check('700px 时 .iwb-workspace-switch 隐藏', narrow.switchEl.display === 'none' && !narrow.switchEl.rendered, JSON.stringify(narrow.switchEl))
    check('700px 时 .iwb-workspace-select 可见', narrow.selectEl.display !== 'none' && narrow.selectEl.rendered, JSON.stringify(narrow.selectEl))

    await setViewport(1200, 900)

    // ---- 3.5 交互级 DOM 冒烟（独立挂载组件 → 触发真实 DOM 事件 → 断言状态与回调）----
    const interactions = await evaluate('window.__smoke__.interactions()')
    check('交互冒烟脚本执行无异常', !interactions.error, interactions.error || undefined)
    for (const item of interactions.checks || []) check('交互：' + item.name, item.ok, item.detail || undefined)
    check('交互渲染期间无 effect 异常', (interactions.errors || []).length === 0, (interactions.errors || []).join(' | '))
    // 交互测试卸载历史弹窗会触发 app 的模态退出 ghost 动画；等待并清理，避免干扰后续 observer 断言。
    await sleep(120)
    await evaluate('(function () { var ghosts = document.querySelectorAll(".iwb-modal-ghost"); for (var i = 0; i < ghosts.length; i++) { if (ghosts[i].parentNode) ghosts[i].parentNode.removeChild(ghosts[i]) } return ghosts.length })()')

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
