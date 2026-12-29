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
  'PromptPanel',
  'ResultsPanel',
  'RightbarWorkbench',
  'RoleWorkspace',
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
  var hookStack = []
  var pendingEffects = []
  var componentTypeIds = new WeakMap()
  var componentTypeSeq = 0
  var hookIdSeq = 0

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
    var frame = hookStack[hookStack.length - 1]
    if (!frame) throw new Error('hook 只能在组件渲染期间调用')
    var index = frame.cursor++
    var slots = frame.slots
    if (!slots[index] || slots[index].kind !== kind) {
      slots[index] = { kind: kind }
      activeRunner.slots.push(slots[index])
    }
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
      if (!slot.id) slot.id = 'iwb-test-id-' + (++hookIdSeq)
      return slot.id
    },
    useSyncExternalStore: function (subscribe, getSnapshot) { return getSnapshot ? getSnapshot() : undefined },
    startTransition: function (fn) { fn() },
    useTransition: function () { return [false, function (fn) { if (typeof fn === 'function') fn() }] },
    useDeferredValue: function (value) { return value },
  }

  function vnodeTypeName(type) {
    if (typeof type === 'string') return type
    if (type === fakeReact.Fragment) return 'Fragment'
    if (type && type.__iwbMemoOf) return vnodeTypeName(type.__iwbMemoOf)
    if (typeof type === 'function') {
      if (type.name) return type.name
      var known = componentTypeIds.get(type)
      if (known) return known
      var id = 'anon' + (++componentTypeSeq)
      componentTypeIds.set(type, id)
      return id
    }
    return String(type)
  }

  function appendVNode(parent, vnode, path) {
    var basePath = path || ''
    if (vnode === null || vnode === undefined || typeof vnode === 'boolean') return
    if (typeof vnode === 'string' || typeof vnode === 'number') {
      parent.appendChild(document.createTextNode(String(vnode)))
      return
    }
    if (Array.isArray(vnode)) {
      for (var i = 0; i < vnode.length; i++) {
        var item = vnode[i]
        var itemKey = item && typeof item === 'object' && item.props && item.props.key !== undefined && item.props.key !== null ? String(item.props.key) : ''
        appendVNode(parent, item, basePath + '/' + (itemKey ? 'k:' + itemKey : 'i:' + i))
      }
      return
    }
    if (!vnode || !vnode.__vnode) {
      parent.appendChild(document.createTextNode(String(vnode)))
      return
    }
    var type = vnode.type
    var props = vnode.props || {}
    var propKey = props.key !== undefined && props.key !== null ? String(props.key) : ''
    var localPath = basePath + '/' + (propKey ? 'k:' + propKey + ':' : '') + vnodeTypeName(type)
    if (type === fakeReact.Fragment) {
      appendVNode(parent, props.children, localPath)
      return
    }
    if (typeof type === 'function') {
      if (type.__iwbMemoOf) type = type.__iwbMemoOf
      var frame = activeRunner.hookFrames[localPath]
      if (!frame) {
        frame = { slots: [], cursor: 0 }
        activeRunner.hookFrames[localPath] = frame
      }
      frame.cursor = 0
      hookStack.push(frame)
      var rendered
      try { rendered = type(props) } finally { hookStack.pop() }
      appendVNode(parent, rendered, localPath + '/out')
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
    if (!props.dangerouslySetInnerHTML) appendVNode(el, props.children, localPath + '/ch')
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
      hookFrames: {},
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
          hookStack = []
          pendingEffects = []
          var frag = document.createDocumentFragment()
          appendVNode(frag, fakeReact.createElement(component, runner.props), 'root')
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

        // 7) 项目工作台：切换项目、批次筛选、矩阵入口、创建项目与重复入口收敛
        var originalProjectFetch = window.fetch
        var projectCreateCalls = []
        var projectItems = []
        var projectSavedHook = null
        var projectHistoryRecords = {
          h1: { id: 'h1', files: ['h1.png'], prompt: '雨夜开场', status: 'done', review: { overall: 90 } },
          h2: { id: 'h2', files: ['h2.png'], prompt: '天台收尾', status: 'done', review: { overall: 70 } },
        }
        var shotPutCalls = []
        window.fetch = function (url, init) {
          var target = String(url)
          var method = String((init && init.method) || 'GET').toUpperCase()
          var path = target.split('?')[0]
          if (method === 'GET' && path === '/api/image-workbench/history' && target.indexOf('ids=') >= 0) {
            var rawIds = decodeURIComponent(target.slice(target.indexOf('ids=') + 4))
            var historyItems = rawIds.split(',').map(function (id) { return projectHistoryRecords[id] }).filter(Boolean)
            return Promise.resolve({
              ok: true, status: 200,
              text: function () { return Promise.resolve(JSON.stringify({ items: historyItems, total: historyItems.length })) },
            })
          }
          if (method === 'PUT' && path.indexOf('/api/image-workbench/projects/') === 0 && path.indexOf('/shots/') >= 0) {
            var shotPutBody = {}
            try { shotPutBody = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            shotPutCalls.push({ path: path, body: shotPutBody })
            return Promise.resolve({
              ok: true, status: 200,
              text: function () { return Promise.resolve(JSON.stringify({ ok: true })) },
            })
          }
          if (target.split('?')[0] === '/api/image-workbench/projects' && method === 'POST') {
            var body = {}
            try { body = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            var created = Object.assign({
              id: 'p-new', createdAt: '2026-12-29T00:00:00.000Z', updatedAt: '2026-12-29T00:00:00.000Z', shots: [],
            }, body)
            projectCreateCalls.push(body)
            projectItems = projectItems.concat([created])
            // 最小 React 运行时不会批量合并同一异步回调中的 setState；真实 React 会把父组件项目列表更新与保存后的状态合并到一次渲染。
            // 这里在模拟响应返回前先同步发布父级项目列表，等价于同一批更新，避免中间渲染的 effect 把选中项目重置回旧项目。
            if (projectSavedHook) projectSavedHook(projectItems)
            return Promise.resolve({
              ok: true, status: 200,
              text: function () { return Promise.resolve(JSON.stringify({ ok: true, project: created, items: projectItems })) },
            })
          }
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
          projectItems = [projectA, projectB]
          var h7
          var projectProps = {
            projects: projectItems, activeId: 'p-a', roles: [], presets: [],
            aspects: ['16:9'], resolutions: ['1K'], styleSamples: [],
            toast: function () {},
            onRefreshProjects: function () {},
          }
          projectProps.onProjectsChanged = function (items) {
            projectItems = items
            projectProps = Object.assign({}, projectProps, { projects: items })
            h7.rerender(projectProps)
          }
          h7 = mountTest('ProjectWorkspace', projectProps)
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
          h7.click(findButton(h7.container, '添加镜头'))
          var shotForm = h7.query('.iwb-shot-modal-body')
          expect('手动添加镜头优先展示文案，AI 和参数按需展开',
            !!shotForm?.querySelector(':scope > label textarea') &&
            shotForm.querySelectorAll(':scope > details:not([open])').length === 2)
          h7.click(h7.query('button[aria-label="关闭添加镜头"]'))
          h7.click(findButton(h7.container, '项目设定'))
          var optional = h7.queryAll('.iwb-project-ws-card > details')
          expect('项目基础资料常显，风格和参考各自按需展开',
            !!h7.query('.iwb-project-basic-grid input') && optional.length === 2 && optional.every(function (d) { return !d.open }))
          optional[0].querySelector('summary').click()
          expect('风格展开后可直接修改，参考区保持收起', optional[0].open && !optional[1].open)
          h7.click(findButton(h7.container, '新建'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('从已有项目可进入新建项目表单',
            !!h7.query('.iwb-project-basic-grid input') && h7.text().indexOf('新建项目') >= 0)
          h7.unmount(); handles.pop()

          projectItems = [projectA, projectB]
          var h8
          var existingProjectProps = {
            projects: projectItems, activeId: 'p-a', roles: [], presets: [],
            aspects: ['16:9'], resolutions: ['1K'], styleSamples: [],
            toast: function () {},
            onRefreshProjects: function () {},
          }
          var applyExistingProjectItems = function (items) {
            projectItems = items
            existingProjectProps = Object.assign({}, existingProjectProps, { projects: items })
            h8.rerender(existingProjectProps)
          }
          existingProjectProps.onProjectsChanged = applyExistingProjectItems
          projectSavedHook = applyExistingProjectItems
          h8 = mountTest('ProjectWorkspace', existingProjectProps)
          handles.push(h8)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('已有项目列表正常显示，可点击新建进入新建项目表单',
            h8.text().indexOf('共 2 个项目') >= 0 && h8.text().indexOf('镜头甲') >= 0 && !!findButton(h8.container, '新建'))
          h8.click(findButton(h8.container, '新建'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var newBasic = h8.query('.iwb-project-basic-grid')
          var newName = newBasic && newBasic.querySelector('input')
          var newType = newBasic && newBasic.querySelector('select')
          var newOptional = h8.queryAll('.iwb-project-ws-card > details')
          expect('新建项目常显名称、类型与简介，不再显示卡片式创建方式',
            !!newName && !!newType && !!newBasic.querySelector('textarea') && !h8.query('.iwb-project-type-card'))
          expect('新建项目风格与参考设定默认收起',
            newOptional.length === 2 && newOptional.every(function (d) { return !d.open }))
          if (newName) { newName.value = '项目丙'; h8.change(newName) }
          var newTypeAfter = h8.query('.iwb-project-basic-grid select')
          if (newTypeAfter) { newTypeAfter.value = 'character'; h8.change(newTypeAfter) }
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var createProjectBtn = findButton(h8.container, '创建项目')
          expect('新建项目底部主按钮为创建项目', !!createProjectBtn && createProjectBtn.className.indexOf('primary') >= 0)
          if (createProjectBtn) h8.click(createProjectBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 60) })
          var savedReq = projectCreateCalls[0]
          expect('创建项目提交名称与所选类型',
            !!savedReq && savedReq.name === '项目丙' && savedReq.type === 'character',
            savedReq ? JSON.stringify(savedReq) : JSON.stringify(projectCreateCalls))
          var activeProjectTab = h8.query('.iwb-project-tab.active')
          expect('新建项目保存后自动跳到分镜页并显示空镜头引导',
            !!h8.query('.iwb-project-ws-shots') && h8.text().indexOf('还没有镜头') >= 0 &&
              h8.text().indexOf('共 3 个项目') >= 0 && h8.text().indexOf('项目丙') >= 0 &&
              !!activeProjectTab && String(activeProjectTab.textContent || '').indexOf('分镜制作') >= 0 &&
              !h8.query('.iwb-project-basic-grid'),
            h8.text().slice(0, 300))
          projectSavedHook = null
          h8.unmount(); handles.pop()

          var shotProject = {
            id: 'p-shots', name: '分镜测试项目', type: 'film', brief: '', characterIds: [], styleKeywords: '', refs: [],
            shots: [
              { id: 's1', title: '开场镜头', status: 'planned', prompt: '雨夜街角的开场，主角驻足回望，霓虹倒映在湿润路面', mode: 'free', aspect: '16:9', resolution: '1K', historyId: 'h1', candidateHistoryIds: ['h1', 'h2'], batchId: 'batch-1' },
              { id: 's2', title: '生成中镜头', status: 'running', prompt: '天台上风声', mode: 'free' },
              { id: 's3', title: '失败镜头', status: 'failed', prompt: '失败描述', mode: 'free' },
              { id: 's4', title: '待审片镜头', status: 'done', prompt: '待审片描述', mode: 'free' },
              { id: 's5', title: '已跳过镜头', status: 'skipped', prompt: '跳过描述', mode: 'free' },
            ],
          }
          var shotUiCalls = []
          var shotProps = {
            projects: [shotProject], activeId: 'p-shots', roles: [], presets: [],
            aspects: ['16:9'], resolutions: ['1K'], styleSamples: [],
            toast: function () {}, onRefreshProjects: function () {},
            onOpenGallery: function (gallery, index) { shotUiCalls.push('gallery:' + (gallery ? gallery.length : 0) + ':' + index) },
            onContinueShot: function (project, shot, rec) { shotUiCalls.push('continue:' + shot.id + ':' + (rec ? rec.id : '')) },
            onApplyShot: function (project, shot) { shotUiCalls.push('apply:' + shot.id) },
            onDownloadHistory: function (rec) { shotUiCalls.push('download:' + (rec ? rec.id : '')) },
          }
          var h9 = mountTest('ProjectWorkspace', shotProps)
          handles.push(h9)
          await new Promise(function (resolve) { setTimeout(resolve, 50) })

          var summaryCards = h9.queryAll('.iwb-project-shot-card')
          expect('分镜默认显示摘要卡片而不是展开详情',
            summaryCards.length === 5 && h9.queryAll('.iwb-project-shot-detail').length === 0)
          var firstSummary = summaryCards[0]
          expect('分镜摘要包含编号、名称、状态、缩略图、简短描述与候选数',
            firstSummary.querySelector('.iwb-project-shot-index')?.textContent === '01' &&
              firstSummary.querySelector('.iwb-project-shot-card-title')?.textContent === '开场镜头' &&
              firstSummary.querySelector('.iwb-shot-status')?.textContent === '待生成' &&
              !!firstSummary.querySelector('.iwb-project-shot-thumb') &&
              String(firstSummary.querySelector('.iwb-project-shot-summary-desc')?.textContent || '').indexOf('雨夜街角') >= 0 &&
              String(firstSummary.textContent || '').indexOf('候选 2') >= 0,
            String(firstSummary.textContent || '').slice(0, 160))
          var summaryStatuses = summaryCards.map(function (card) {
            return card.querySelector('.iwb-shot-status') ? card.querySelector('.iwb-shot-status').textContent : ''
          })
          expect('分镜摘要显示各阶段状态',
            JSON.stringify(summaryStatuses) === JSON.stringify(['待生成', '生成中', '需重跑', '待审片', '已跳过']),
            JSON.stringify(summaryStatuses))
          expect('分镜摘要只保留主操作和详情开关，编辑与更多随详情展开',
            !!findButton(firstSummary, '生成') && !!findButton(firstSummary, '详情') &&
              !findButton(firstSummary, '编辑') && !firstSummary.querySelector('.iwb-project-more'))

          var firstToggle = firstSummary.querySelector('.iwb-shot-toggle')
          var detailId = firstToggle ? firstToggle.getAttribute('aria-controls') : ''
          expect('镜头详情开关是键盘可达按钮并声明展开状态',
            !!firstToggle && firstToggle.tagName === 'BUTTON' && firstToggle.getAttribute('type') === 'button' &&
              firstToggle.getAttribute('aria-expanded') === 'false' && !!detailId)
          if (firstToggle) {
            firstToggle.focus()
            expect('镜头详情开关可获得键盘焦点', document.activeElement === firstToggle)
            h9.click(firstToggle)
          }
          var expandedCard = h9.queryAll('.iwb-project-shot-card')[0]
          var firstDetail = expandedCard ? expandedCard.querySelector('.iwb-project-shot-detail') : null
          expect('点击详情后只展开当前镜头，并显示提示词、参数、候选图与分镜辅助',
            !!firstDetail && firstDetail.id === detailId && firstDetail.getAttribute('role') === 'region' &&
              h9.queryAll('.iwb-project-shot-detail').length === 1 &&
              expandedCard.querySelector('.iwb-shot-toggle')?.getAttribute('aria-expanded') === 'true' &&
              firstDetail.textContent.indexOf('提示词 / 画面描述') >= 0 &&
              !!firstDetail.querySelector('select[aria-label="镜头画幅"]') &&
              !!firstDetail.querySelector('.iwb-shot-candidates') &&
              !!firstDetail.querySelector('.iwb-shot-assist') &&
              firstDetail.querySelectorAll('.iwb-shot-candidate-card').length === 2,
            String(firstDetail ? firstDetail.textContent : '').slice(0, 200))

          var secondToggle = h9.queryAll('.iwb-project-shot-card')[1].querySelector('.iwb-shot-toggle')
          if (secondToggle) h9.click(secondToggle)
          expect('展开另一镜头会收起上一个镜头',
            h9.queryAll('.iwb-project-shot-detail').length === 1 &&
              !h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-detail') &&
              !!h9.queryAll('.iwb-project-shot-card')[1].querySelector('.iwb-project-shot-detail'))

          var s1Toggle = h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-shot-toggle')
          if (s1Toggle) h9.click(s1Toggle)
          var s1Detail = h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-detail')
          var candidateCards = s1Detail ? s1Detail.querySelectorAll('.iwb-shot-candidate-card') : []
          var previewBtn = candidateCards[0] ? candidateCards[0].querySelector('button.iwb-shot-candidate') : null
          if (previewBtn) h9.click(previewBtn)
          expect('分镜详情候选图支持查看大图', shotUiCalls.indexOf('gallery:2:0') >= 0, JSON.stringify(shotUiCalls))

          var compareFirst = h9.queryAll('.iwb-shot-candidate-card')[0]?.querySelector('.iwb-shot-compare-btn')
          if (compareFirst) h9.click(compareFirst)
          var compareFirstAfter = h9.queryAll('.iwb-shot-candidate-card')[0]?.querySelector('.iwb-shot-compare-btn')
          expect('候选图支持 A/B 对比选择并清楚标注当前角色',
            !!compareFirstAfter && compareFirstAfter.textContent === 'A' &&
              compareFirstAfter.getAttribute('aria-pressed') === 'true' &&
              String(compareFirstAfter.getAttribute('aria-label') || '').indexOf('当前为 A') >= 0,
            String(compareFirstAfter ? compareFirstAfter.textContent : ''))
          var compareSecond = h9.queryAll('.iwb-shot-candidate-card')[1]?.querySelector('.iwb-shot-compare-btn')
          if (compareSecond) h9.click(compareSecond)
          var compareSecondAfter = h9.queryAll('.iwb-shot-candidate-card')[1]?.querySelector('.iwb-shot-compare-btn')
          var compareModal = h9.query('.iwb-compare-modal')
          expect('点击第二张候选完成 A/B 选择并打开完整对比弹窗',
            !!compareSecondAfter && compareSecondAfter.textContent === 'B' &&
              compareSecondAfter.getAttribute('aria-pressed') === 'true' &&
              String(compareSecondAfter.getAttribute('aria-label') || '').indexOf('当前为 B') >= 0 &&
              !!compareModal && String(compareModal.textContent || '').indexOf('A/B 对比') >= 0 &&
              String(compareModal.textContent || '').indexOf('雨夜开场') >= 0 &&
              String(compareModal.textContent || '').indexOf('天台收尾') >= 0,
            String(compareModal ? compareModal.textContent : '').slice(0, 220))
          var closeCompareBtn = h9.query('button[aria-label="关闭 A/B 对比"]')
          if (closeCompareBtn) h9.click(closeCompareBtn)
          var compareReset = h9.queryAll('.iwb-shot-candidate-card')[0]?.querySelector('.iwb-shot-compare-btn')
          var compareResetSecond = h9.queryAll('.iwb-shot-candidate-card')[1]?.querySelector('.iwb-shot-compare-btn')
          expect('关闭 A/B 对比弹窗后清空对比选择',
            !h9.query('.iwb-compare-modal') &&
              !!compareReset && compareReset.textContent === '比' &&
              compareReset.getAttribute('aria-pressed') === 'false' &&
              !!compareResetSecond && compareResetSecond.textContent === '比',
            String(compareReset ? compareReset.textContent : '') + '/' + String(compareResetSecond ? compareResetSecond.textContent : ''))

          var finalBtn = h9.queryAll('.iwb-shot-candidate-card')[0]?.querySelector('.iwb-shot-final-btn')
          if (finalBtn) h9.click(finalBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var finalPut = shotPutCalls.find(function (call) { return call.body && call.body.finalHistoryId === 'h1' })
          expect('候选图支持选择定稿并提交原有镜头更新请求', !!finalPut, JSON.stringify(shotPutCalls))

          var candidateMore = h9.queryAll('.iwb-shot-candidate-card')[0]?.querySelector('.iwb-shot-candidate-more')
          var candidateMoreSummary = candidateMore ? candidateMore.querySelector('summary') : null
          expect('候选图低频操作收入清晰的更多菜单',
            !!candidateMore && candidateMoreSummary?.getAttribute('aria-label') === '更多结果操作：候选 1' &&
              ['继续修改', '设为镜头参考', '设为角色参考', '设为角色基准', '存素材'].every(function (label) {
                return !!findButton(candidateMore, label)
              }),
            String(candidateMore ? candidateMore.textContent : ''))
          if (candidateMore) {
            var continueBtn = findButton(candidateMore, '继续修改')
            if (continueBtn) h9.click(continueBtn)
          }
          expect('候选图更多菜单保留继续修改能力', shotUiCalls.indexOf('continue:s1:h1') >= 0, JSON.stringify(shotUiCalls))

          var searchInput = h9.query('input[aria-label="搜索镜头"]')
          if (searchInput) {
            searchInput.value = '失败'
            h9.change(searchInput)
          }
          expect('分镜搜索可过滤列表并保留展开状态',
            h9.queryAll('.iwb-project-shot-card').length === 1 &&
              String(h9.queryAll('.iwb-project-shot-card')[0].textContent || '').indexOf('失败镜头') >= 0)
          var clearSearchBtn = h9.query('.iwb-search-clear')
          if (clearSearchBtn) h9.click(clearSearchBtn)
          expect('清空分镜搜索后恢复列表并保留当前展开镜头',
            h9.queryAll('.iwb-project-shot-card').length === 5 &&
              !!h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-detail'))

          var editBtn = h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-detail button')
          var editButtons = h9.queryAll('.iwb-project-shot-card')[0].querySelectorAll('.iwb-project-shot-detail button')
          editBtn = Array.prototype.slice.call(editButtons).find(function (b) { return String(b.textContent || '').trim() === '编辑' }) || null
          if (editBtn) h9.click(editBtn)
          var editForm = h9.query('.iwb-project-shot-edit')
          var editTitle = editForm ? editForm.querySelector('input') : null
          if (editTitle) {
            editTitle.value = '开场镜头改'
            h9.change(editTitle)
          }
          expect('编辑镜头时摘要标出未保存草稿',
            String(h9.queryAll('.iwb-project-shot-card')[0].textContent || '').indexOf('草稿未保存') >= 0)

          var originalConfirm = window.confirm
          var confirmMessages = []
          var confirmAnswer = false
          window.confirm = function (message) { confirmMessages.push(String(message)); return confirmAnswer }
          try {
            h9.click(h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-shot-toggle'))
            expect('收起有未保存修改的镜头会先提示并保留编辑',
              confirmMessages.length === 1 && confirmMessages[0].indexOf('未保存') >= 0 &&
                !!h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-detail') &&
                !!h9.query('.iwb-project-shot-edit') &&
                h9.query('.iwb-project-shot-edit input')?.value === '开场镜头改',
              confirmMessages.join(' | '))
            h9.click(h9.queryAll('.iwb-project-shot-card')[1].querySelector('.iwb-shot-toggle'))
            expect('切换有未保存修改的镜头被取消时保持当前编辑',
              confirmMessages.length === 2 && confirmMessages[1].indexOf('切换镜头') >= 0 &&
                h9.queryAll('.iwb-project-shot-detail').length === 1 &&
                !!h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-edit'))
            confirmAnswer = true
            h9.click(h9.queryAll('.iwb-project-shot-card')[1].querySelector('.iwb-shot-toggle'))
            expect('确认放弃修改后切换到目标镜头',
              confirmMessages.length === 3 && h9.queryAll('.iwb-project-shot-detail').length === 1 &&
                !!h9.queryAll('.iwb-project-shot-card')[1].querySelector('.iwb-project-shot-detail') &&
                !h9.query('.iwb-project-shot-edit'))
          } finally {
            window.confirm = originalConfirm
          }

          h9.click(h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-shot-toggle'))
          var s1EditBtn = Array.prototype.slice.call(h9.queryAll('.iwb-project-shot-card')[0].querySelectorAll('.iwb-project-shot-detail button'))
            .find(function (b) { return String(b.textContent || '').trim() === '编辑' }) || null
          if (s1EditBtn) h9.click(s1EditBtn)
          var saveEditInput = h9.query('.iwb-project-shot-edit input')
          if (saveEditInput) {
            saveEditInput.value = '开场镜头保存'
            h9.change(saveEditInput)
          }
          var editFormForSave = h9.query('.iwb-project-shot-edit')
          var saveEditBtn = editFormForSave ? findButton(editFormForSave, '保存修改') : null
          if (saveEditBtn) h9.click(saveEditBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 40) })
          var editPut = shotPutCalls.find(function (call) { return call.body && call.body.title === '开场镜头保存' })
          expect('保存镜头编辑提交原有字段结构并退出编辑态',
            !!editPut && ['title', 'prompt', 'requirement', 'mode', 'aspect', 'resolution', 'style', 'outfitMode', 'outfit', 'outfitRef'].every(function (key) {
              return Object.prototype.hasOwnProperty.call(editPut.body, key)
            }) && !h9.query('.iwb-project-shot-edit') &&
              !!h9.queryAll('.iwb-project-shot-card')[0].querySelector('.iwb-project-shot-detail'),
            editPut ? JSON.stringify(editPut.body).slice(0, 220) : 'no edit request')

          h9.unmount(); handles.pop()
        } finally {
          window.fetch = originalProjectFetch
        }

        var originalRoleFetch = window.fetch
        var roleCreateCalls = []
        var rolePreviewCalls = []
        var roleDetailCalls = []
        var roleSeq = 0
        var roleAssistMode = 'success'
        var roleAssistDeferred = []
        var roleRefineFields = {
          appearance: '银发红瞳，冷淡气质（AI 润色）',
          face: '鹅蛋脸（AI 润色）',
          hair: '银白长发（AI 润色）',
          eyes: '红瞳（AI 润色）',
          body: '身形纤细（AI 润色）',
          signature: '左耳银色耳坠（AI 润色）',
          defaultOutfit: '白色衬衫（AI 润色）',
        }
        var roleAssistPayload = function (assistBody) {
          if (!assistBody.field) {
            return { fields: Object.assign({}, roleRefineFields), notes: '补足视觉锚点' }
          }
          var assistFields = {}
          assistFields[assistBody.field || 'hair'] = assistBody.field === 'face' ? '鹅蛋脸（AI 润色）' : '银白长发（AI 润色）'
          return { fields: assistFields, notes: '保留原设定' }
        }
        var roleDetailRole = {
          id: 'role-detail', name: '星澜', status: '可用', favorite: false,
          locks: ['face', 'hair', 'eyes', 'body', 'signature'],
          refs: [
            { id: 'r-up', label: '原始头像', refRole: '参考图', origin: 'upload', file: 'r-up.png', primary: true },
            { id: 'r-a1', label: '头像资产', refRole: '头像', origin: 'generated', file: 'r-a1.png', primary: false },
            { id: 'r-a2', label: '全身资产', refRole: '全身', origin: 'generated', file: 'r-a2.png', primary: false },
          ],
          baseline: { refId: 'r-up', source: 'upload', note: '', setAt: '2026-12-28T00:00:00.000Z' },
          versions: [
            { version: 'v1', note: '初始角色', time: '2026-12-27T00:00:00.000Z' },
            { version: 'v2', note: '更新发型', time: '2026-12-28T00:00:00.000Z' },
          ],
          consistency: { status: 'passed', score: 88, note: '', version: 'v2', results: [], updatedAt: '2026-12-28T00:00:00.000Z' },
          createdAt: '2026-12-27T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z',
          aliases: '', tags: '主角', appearance: '银发红瞳', face: '鹅蛋脸', hair: '银白长发',
          eyes: '红瞳', body: '身形纤细', signature: '左耳银色耳坠', defaultOutfit: '白色衬衫',
          defaultOutfitId: '', fixed: '', negative: '', persona: '', hairVariants: '', situational: '',
        }
        var roleOldSnapshot = Object.assign({}, roleDetailRole, {
          appearance: '黑发红瞳', hair: '黑色短发',
          refs: [
            { id: 'r-old-up', label: '旧头像', refRole: '参考图', origin: 'upload', file: 'r-old-up.png', primary: true },
            { id: 'r-old-a', label: '旧全身', refRole: '全身', origin: 'generated', file: 'r-old-a.png', primary: false },
          ],
          consistency: { status: 'failed', score: 70, note: '', version: 'v1', results: [], updatedAt: '2026-12-27T00:00:00.000Z' },
          versions: [{ version: 'v1', note: '初始角色', time: '2026-12-27T00:00:00.000Z' }],
        })
        var roleDetailCurrent = roleDetailRole
        var roleOtherRole = Object.assign({}, roleDetailRole, {
          id: 'role-other', name: '备用角色', hair: '黑色短发', versions: [{ version: 'v1', note: '初始角色', time: '2026-12-27T00:00:00.000Z' }],
        })
        var roleWordbankGroups = [
          { key: 'hair', label: '发型', builtin: ['齐肩短发', '长直发'], custom: [] },
          { key: 'face', label: '脸型', builtin: ['鹅蛋脸'], custom: [] },
        ]
        function roleJson(payload) {
          return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify(payload)) } })
        }
        function roleFixture(body, id) {
          return {
            id: id, name: body.name || '', status: body.status || '草稿', favorite: false,
            locks: body.locks || ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'],
            refs: [], baseline: null,
            versions: [{ version: 'v1', note: '初始角色设定', time: '2026-12-29T00:00:00.000Z' }],
            consistency: { status: 'pending', score: 0, note: '', version: '', results: [], updatedAt: '2026-12-29T00:00:00.000Z' },
            createdAt: '2026-12-29T00:00:00.000Z', updatedAt: '2026-12-29T00:00:00.000Z',
            aliases: body.aliases || '', tags: body.tags || '', appearance: body.appearance || '',
            face: body.face || '', hair: body.hair || '', eyes: body.eyes || '', body: body.body || '',
            signature: body.signature || '', fixed: body.fixed || '', negative: body.negative || '',
            persona: body.persona || '', defaultOutfit: body.defaultOutfit || '',
            defaultOutfitId: body.defaultOutfitId || '', hairVariants: body.hairVariants || '',
            situational: body.situational || '',
          }
        }
        window.fetch = function (url, init) {
          var target = String(url)
          var method = String((init && init.method) || 'GET').toUpperCase()
          var path = target.split('?')[0]
          if (method === 'POST' && path === '/api/image-workbench/roles') {
            var body = {}
            try { body = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            roleSeq += 1
            var role = roleFixture(body, 'role-new-' + roleSeq)
            roleCreateCalls.push({ body: body, role: role })
            return Promise.resolve({
              ok: true, status: 200,
              text: function () { return Promise.resolve(JSON.stringify({ ok: true, role: role })) },
            })
          }
          var previewSuffix = '/generate/preview'
          if (method === 'POST' && path.indexOf('/api/image-workbench/roles/') === 0 && path.slice(-previewSuffix.length) === previewSuffix) {
            var previewBody = {}
            try { previewBody = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            rolePreviewCalls.push({ path: path, body: previewBody })
            var lastRole = roleCreateCalls.length ? roleCreateCalls[roleCreateCalls.length - 1].role : null
            var kind = previewBody.kind || 'portrait'
            var kindLabel = kind === 'threeView' ? '转面板' : (kind === 'fullBody' ? '全身图' : (kind === 'expression' ? '表情' : '头像'))
            return Promise.resolve({
              ok: true, status: 200,
              text: function () {
                return Promise.resolve(JSON.stringify({
                  confirmToken: 'role-confirm-token',
                  preview: {
                    kind: kind, label: kindLabel, roleName: lastRole ? lastRole.name : '',
                    prompt: '角色生成提示词', apiPrompt: '角色生成提示词',
                    provider: 'mock', model: 'mock-model', aspect: '1:1', resolution: '1K', count: 1,
                    cost: { known: false }, warnings: [],
                  },
                  budget: { known: false, status: 'unknown', message: '未启用费用保护' },
                }))
              },
            })
          }
          if (method === 'GET' && path === '/api/image-workbench/role-wordbank') {
            return roleJson({ groups: roleWordbankGroups })
          }
          if (method === 'POST' && path === '/api/image-workbench/roles/assist') {
            var assistBody = {}
            try { assistBody = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            roleDetailCalls.push({ kind: 'assist', body: assistBody })
            if (roleAssistMode === 'fail') {
              return Promise.resolve({
                ok: false, status: 500,
                text: function () { return Promise.resolve(JSON.stringify({ error: '模拟润色失败' })) },
              })
            }
            if (roleAssistMode === 'deferred') {
              return new Promise(function (resolve) {
                roleAssistDeferred.push(function (payload) {
                  resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify(payload || roleAssistPayload(assistBody))) } })
                })
              })
            }
            return roleJson(roleAssistPayload(assistBody))
          }
          if (method === 'GET' && path === '/api/image-workbench/roles/role-detail/versions/v1') {
            roleDetailCalls.push({ kind: 'version-read', path: path })
            return roleJson({ snapshot: roleOldSnapshot })
          }
          if (method === 'POST' && path === '/api/image-workbench/roles/role-detail/refs/r-a1/primary') {
            roleDetailCalls.push({ kind: 'set-primary', path: path })
            roleDetailCurrent = Object.assign({}, roleDetailCurrent, {
              refs: roleDetailCurrent.refs.map(function (ref) { return Object.assign({}, ref, { primary: ref.id === 'r-a1' }) }),
            })
            return roleJson({ ok: true, role: roleDetailCurrent })
          }
          if (method === 'DELETE' && path === '/api/image-workbench/roles/role-detail/refs/r-a1') {
            roleDetailCalls.push({ kind: 'remove-ref', path: path })
            roleDetailCurrent = Object.assign({}, roleDetailCurrent, {
              refs: roleDetailCurrent.refs.filter(function (ref) { return ref.id !== 'r-a1' }),
            })
            return roleJson({ ok: true, role: roleDetailCurrent })
          }
          if (method === 'PUT' && path === '/api/image-workbench/roles/role-detail') {
            var rolePutBody = {}
            try { rolePutBody = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            roleDetailCalls.push({ kind: 'save', body: rolePutBody })
            roleDetailCurrent = Object.assign({}, roleDetailCurrent, rolePutBody)
            return roleJson({ ok: true, role: roleDetailCurrent })
          }
          if (method === 'POST' && path === '/api/image-workbench/roles/role-detail/rollback') {
            var rollbackBody = {}
            try { rollbackBody = JSON.parse(String((init && init.body) || '{}')) } catch (e) { /* ignore */ }
            roleDetailCalls.push({ kind: 'rollback', path: path, body: rollbackBody })
            return roleJson({
              ok: true,
              role: Object.assign({}, roleDetailRole, {
                hair: roleOldSnapshot.hair,
                versions: roleDetailRole.versions.concat([{ version: 'v3', note: '回滚到 v1', time: '2026-12-29T00:00:00.000Z' }]),
              }),
            })
          }
          return originalRoleFetch(url, init)
        }
        try {
          var panelRoleForm = mountTest('WorkbenchPanel', {}, document.body, { skipEffects: true })
          handles.push(panelRoleForm)
          panelRoleForm.click(findButton(panelRoleForm.container, '角色'))
          panelRoleForm.click(findButton(panelRoleForm.container, '新建角色'))
          var panelRoleName = panelRoleForm.query('input[aria-label="角色名称"]')
          expect('新建角色直接进入名称与文字外观编辑', !!panelRoleName && !!panelRoleForm.query('.iwb-role-create-appearance'))
          if (panelRoleName) {
            panelRoleName.value = '青禾'
            panelRoleForm.change(panelRoleName)
          }
          panelRoleForm.click(findButton(panelRoleForm.container, '从参考图创建'))
          expect('切换参考图建档保留名称，并提供上传入口',
            panelRoleForm.query('input[aria-label="角色名称"]')?.value === '青禾' && !!panelRoleForm.query('input[type="file"]'))
          var panelFirstAsset = panelRoleForm.queryAll('.iwb-role-create details').find(function (d) {
            return d.querySelector('summary')?.textContent === '创建时生成首张资产'
          })
          expect('创建角色是主按钮，生成首张资产默认收起',
            !!panelRoleForm.query('.iwb-role-create-footer .primary') && panelFirstAsset && !panelFirstAsset.open &&
            !!findButton(panelFirstAsset, '创建并预览'))
          panelRoleForm.unmount(); handles.pop()

          var roleProps = {
            roles: [], rolesTotal: 0, roleAssist: null, presets: [], providerLabel: '生图模型',
            toast: function () {},
          }
          var roleForm = mountTest('RoleWorkspace', roleProps, document.body, { skipEffects: true })
          handles.push(roleForm)
          roleForm.click(findButton(roleForm.container, '新建角色'))
          var roleName = roleForm.query('input[aria-label="角色名称"]')
          var createRoleBtn = roleForm.query('.iwb-role-create-footer .primary')
          expect('新建角色主按钮为创建角色', !!createRoleBtn && String(createRoleBtn.textContent || '').trim() === '创建角色')
          if (createRoleBtn) roleForm.click(createRoleBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('空名称创建被拦截并提示必填',
            roleCreateCalls.length === 0 && roleForm.text().indexOf('请填写角色名称') >= 0,
            roleForm.text().slice(0, 160))
          var roleNameAfterError = roleForm.query('input[aria-label="角色名称"]')
          if (roleNameAfterError) {
            roleNameAfterError.value = '青禾'
            roleForm.change(roleNameAfterError)
          }
          var saveRoleBtn = roleForm.query('.iwb-role-create-footer .primary')
          if (saveRoleBtn) roleForm.click(saveRoleBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 40) })
          expect('创建角色提交名称与设定并进入角色详情',
            roleCreateCalls.length === 1 && roleCreateCalls[0].body.name === '青禾' &&
              !roleForm.query('.iwb-role-create') &&
              roleForm.query('input[aria-label="角色名称"]')?.value === '青禾',
            'calls=' + roleCreateCalls.length + ' createForm=' + !!roleForm.query('.iwb-role-create') +
              ' name=' + (roleForm.query('input[aria-label="角色名称"]')?.value || '') +
              ' text=' + roleForm.text().slice(0, 180))
          roleForm.unmount(); handles.pop()

          var rolePreviewForm = mountTest('RoleWorkspace', roleProps, document.body, { skipEffects: true })
          handles.push(rolePreviewForm)
          rolePreviewForm.click(findButton(rolePreviewForm.container, '新建角色'))
          var previewName = rolePreviewForm.query('input[aria-label="角色名称"]')
          if (previewName) { previewName.value = '阿岚'; rolePreviewForm.change(previewName) }
          var assetDetails = rolePreviewForm.queryAll('.iwb-role-create details').find(function (d) {
            return d.querySelector('summary')?.textContent === '创建时生成首张资产'
          })
          var assetKind = assetDetails && assetDetails.querySelector('select')
          if (assetKind) { assetKind.value = 'threeView'; rolePreviewForm.change(assetKind) }
          var previewDetails = rolePreviewForm.queryAll('.iwb-role-create details').find(function (d) {
            return d.querySelector('summary')?.textContent === '创建时生成首张资产'
          })
          var previewBtn = findButton(rolePreviewForm.container, '创建并预览')
          expect('首张资产类型可选择且预览入口留在折叠区内',
            !!previewDetails && !!previewBtn && previewBtn.closest('details') === previewDetails &&
              previewDetails.querySelector('select')?.value === 'threeView')
          if (previewBtn) rolePreviewForm.click(previewBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 60) })
          var previewReq = rolePreviewCalls[0]
          expect('创建并预览按所选类型提交角色与预览请求',
            roleCreateCalls.length === 2 && roleCreateCalls[1].body.name === '阿岚' &&
              !!previewReq && previewReq.body.kind === 'threeView' &&
              previewReq.path === '/api/image-workbench/roles/role-new-2/generate/preview',
            'calls=' + roleCreateCalls.length +
              ' names=' + JSON.stringify(roleCreateCalls.map(function (c) { return c.body.name })) +
              ' preview=' + (previewReq ? JSON.stringify(previewReq.body) : 'none') +
              ' createForm=' + !!rolePreviewForm.query('.iwb-role-create'))
          expect('创建并预览打开生成确认弹窗',
            rolePreviewForm.text().indexOf('确认生成转面板') >= 0 &&
              rolePreviewForm.text().indexOf('角色「阿岚」已创建') >= 0,
            rolePreviewForm.text().slice(0, 260))
          rolePreviewForm.unmount(); handles.pop()

          var createAssistForm = mountTest('RoleWorkspace', Object.assign({}, roleProps, {
            roleAssist: { available: true, model: 'mock', visionAvailable: false, visionReason: '' },
          }), document.body, { skipEffects: true })
          handles.push(createAssistForm)
          createAssistForm.click(findButton(createAssistForm.container, '新建角色'))
          var createAssistName = createAssistForm.query('input[aria-label="角色名称"]')
          if (createAssistName) {
            createAssistName.value = '阿岚'
            createAssistForm.change(createAssistName)
          }
          var createAssistCallsBefore = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length
          var createAssistCreatesBefore = roleCreateCalls.length
          var createRefineBtn = createAssistForm.query('button[aria-label="润色角色设定"]')
          if (createRefineBtn) createAssistForm.click(createRefineBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var createAssistPreview = createAssistForm.query('.iwb-role-assist-preview')
          var createFixedHairCheck = createAssistPreview ? createAssistPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          var createFixedOutfitCheck = createAssistPreview ? createAssistPreview.querySelector('input[aria-label="应用建议：默认服饰"]') : null
          expect('新建角色默认全固定：固定字段展示建议但默认不勾选且标明解除固定方式',
            !!createAssistPreview &&
              String(createAssistPreview.textContent || '').indexOf('润色角色设定 · 目标：阿岚') >= 0 &&
              String(createAssistPreview.textContent || '').indexOf('银发红瞳，冷淡气质（AI 润色）') >= 0 &&
              String(createAssistPreview.textContent || '').indexOf('当前 6 个可固定字段全部处于「固定」状态（新建角色默认如此）') >= 0 &&
              String(createAssistPreview.textContent || '').indexOf('请先在字段卡片上点「固定」取消固定') >= 0 &&
              String(createAssistPreview.textContent || '').indexOf('已选 1 项') >= 0 &&
              !!createFixedHairCheck && createFixedHairCheck.disabled === true && createFixedHairCheck.checked === false &&
              !!createFixedOutfitCheck && createFixedOutfitCheck.disabled === true &&
              createAssistForm.query('textarea[aria-label="外观描述"]')?.value === '' &&
              roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length === createAssistCallsBefore + 1 &&
              roleCreateCalls.length === createAssistCreatesBefore,
            createAssistPreview ? createAssistPreview.textContent.slice(0, 260) : 'none')
          var createAssistApply = createAssistPreview ? findButton(createAssistPreview, '应用所选') : null
          if (createAssistApply) createAssistForm.click(createAssistApply)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var createFixedInputs = createAssistForm.queryAll('.iwb-role-element-grid .iwb-role-element input')
          expect('新建角色手动应用只写入非固定草稿字段且不自动创建',
            !createAssistForm.query('.iwb-role-assist-preview') &&
              createAssistForm.query('textarea[aria-label="外观描述"]')?.value === '银发红瞳，冷淡气质（AI 润色）' &&
              createFixedInputs.length === 6 && createFixedInputs.every(function (input) { return input.value === '' }) &&
              roleCreateCalls.length === createAssistCreatesBefore &&
              !!findButton(createAssistForm.container, '撤销 AI 修改'),
            'appearance=' + (createAssistForm.query('textarea[aria-label="外观描述"]')?.value || '') +
              ' fixed=' + JSON.stringify(createFixedInputs.map(function (input) { return input.value })) +
              ' creates=' + roleCreateCalls.length)
          createAssistForm.unmount(); handles.pop()

          var roleDetailProps = {
            roles: [roleDetailRole, roleOtherRole], rolesTotal: 2,
            roleAssist: { available: true, model: 'mock-vision', visionAvailable: true, visionReason: '' },
            presets: [], providerLabel: 'mock-model', toast: function () {},
            onRoleMutation: function () {},
          }
          var roleDetailForm = mountTest('RoleWorkspace', roleDetailProps, document.body)
          handles.push(roleDetailForm)
          var detailRoleCard = roleDetailForm.query('[role="button"][aria-label="角色 星澜"]')
          expect('角色列表可进入角色详情', !!detailRoleCard)
          if (detailRoleCard) roleDetailForm.click(detailRoleCard)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('角色详情首屏汇总基准图、状态、参数与资产数量',
            roleDetailForm.text().indexOf('参数 7/7') >= 0 &&
              roleDetailForm.text().indexOf('固定 5/6') >= 0 &&
              roleDetailForm.text().indexOf('原始参考图 1') >= 0 &&
              roleDetailForm.text().indexOf('角色资产 2') >= 0 &&
              roleDetailForm.text().indexOf('基准：原始头像') >= 0 &&
              !!roleDetailForm.query('select[aria-label="角色状态"]'),
            roleDetailForm.text().slice(0, 220))

          var paramGridText = function () {
            var grid = roleDetailForm.query('.iwb-role-param-grid')
            return grid ? String(grid.textContent || '') : ''
          }
          var assistCallsNow = function () { return roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length }
          var saveCallsNow = function () { return roleDetailCalls.filter(function (call) { return call.kind === 'save' }).length }
          var rolePreviewPanel = function () { return roleDetailForm.query('.iwb-role-assist-preview') }
          var refineEntry = roleDetailForm.query('button[aria-label="润色角色设定"]')
          var saveBeforePreview = saveCallsNow()
          var assistsBeforePreview = assistCallsNow()
          expect('角色详情提供润色角色设定入口', !!refineEntry)
          if (refineEntry) roleDetailForm.click(refineEntry)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var multiPreview = rolePreviewPanel()
          var fixedHairPreviewCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          var fixedFacePreviewCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：脸型 / 五官"]') : null
          expect('固定字段仅展示建议且不默认勾选，非固定字段可默认勾选',
            assistCallsNow() === assistsBeforePreview + 1 && !!multiPreview &&
              String(multiPreview.textContent || '').indexOf('润色角色设定 · 目标：星澜') >= 0 &&
              String(multiPreview.textContent || '').indexOf('原文（生成时）') >= 0 &&
              String(multiPreview.textContent || '').indexOf('AI 建议') >= 0 &&
              String(multiPreview.textContent || '').indexOf('银发红瞳，冷淡气质（AI 润色）') >= 0 &&
              String(multiPreview.textContent || '').indexOf('银白长发（AI 润色）') >= 0 &&
              String(multiPreview.textContent || '').indexOf('已固定 5 个字段') >= 0 &&
              String(multiPreview.textContent || '').indexOf('字段已固定：仅展示 AI 建议') >= 0 &&
              String(multiPreview.textContent || '').indexOf('请先在字段卡片上点「固定」取消固定') >= 0 &&
              String(multiPreview.textContent || '').indexOf('已选 2 项') >= 0 &&
              !!fixedHairPreviewCheck && fixedHairPreviewCheck.disabled === true && fixedHairPreviewCheck.checked === false &&
              !!fixedFacePreviewCheck && fixedFacePreviewCheck.disabled === true && fixedFacePreviewCheck.checked === false &&
              !!multiPreview.querySelector('input[aria-label="应用建议：外观描述"]') &&
              multiPreview.querySelector('input[aria-label="应用建议：外观描述"]').checked === true &&
              !!multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]') &&
              multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]').checked === true &&
              paramGridText().indexOf('（AI 润色）') < 0 && paramGridText().indexOf('银发红瞳') >= 0 &&
              saveCallsNow() === saveBeforePreview,
            'panel=' + !!multiPreview + ' grid=' + paramGridText().slice(0, 120) + ' saves=' + saveCallsNow())
          var outfitPreviewCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]') : null
          if (outfitPreviewCheck) {
            outfitPreviewCheck.checked = false
            roleDetailForm.change(outfitPreviewCheck)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          multiPreview = rolePreviewPanel()
          expect('多字段预览可逐项取消非固定字段勾选',
            !!multiPreview && String(multiPreview.textContent || '').indexOf('已选 1 项') >= 0 &&
              !!multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]') &&
              multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]').checked === false,
            multiPreview ? multiPreview.textContent.slice(-160) : 'none')
          var applyMultiBtn = multiPreview ? findButton(multiPreview, '应用所选') : null
          if (applyMultiBtn) roleDetailForm.click(applyMultiBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('手动应用只写入所选非固定字段，固定字段保持原值且不自动保存',
            !rolePreviewPanel() &&
              paramGridText().indexOf('银发红瞳，冷淡气质（AI 润色）') >= 0 &&
              paramGridText().indexOf('白色衬衫（AI 润色）') < 0 &&
              paramGridText().indexOf('白色衬衫') >= 0 &&
              paramGridText().indexOf('银白长发（AI 润色）') < 0 &&
              paramGridText().indexOf('银白长发') >= 0 &&
              paramGridText().indexOf('鹅蛋脸（AI 润色）') < 0 &&
              saveCallsNow() === saveBeforePreview &&
              !!findButton(roleDetailForm.container, '撤销 AI 修改') &&
              /保存角色设定/.test(String(roleDetailForm.query('.iwb-prompt-footer .primary')?.textContent || '')),
            'grid=' + paramGridText().slice(0, 160) + ' saves=' + saveCallsNow())
          var undoMultiBtn = findButton(roleDetailForm.container, '撤销 AI 修改')
          if (undoMultiBtn) roleDetailForm.click(undoMultiBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('应用多字段后可撤销并恢复应用前草稿',
            !findButton(roleDetailForm.container, '撤销 AI 修改') &&
              paramGridText().indexOf('银发红瞳') >= 0 &&
              paramGridText().indexOf('（AI 润色）') < 0 &&
              paramGridText().indexOf('银白长发') >= 0 &&
              paramGridText().indexOf('白色衬衫') >= 0,
            paramGridText().slice(0, 160))

          assistsBeforePreview = assistCallsNow()
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          var cancelMultiBtn = multiPreview ? multiPreview.querySelector('button[aria-label="取消角色设定润色预览"]') : null
          if (cancelMultiBtn) roleDetailForm.click(cancelMultiBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('取消多字段润色预览不修改草稿',
            assistCallsNow() === assistsBeforePreview + 1 && !rolePreviewPanel() &&
              paramGridText().indexOf('（AI 润色）') < 0 && saveCallsNow() === saveBeforePreview)

          roleAssistMode = 'fail'
          assistsBeforePreview = assistCallsNow()
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          expect('润色角色设定失败时就近提示错误且不改变草稿',
            !!multiPreview && String(multiPreview.textContent || '').indexOf('角色 AI 助手失败：模拟润色失败') >= 0 &&
              !!findButton(multiPreview, '重试') &&
              paramGridText().indexOf('（AI 润色）') < 0 && saveCallsNow() === saveBeforePreview,
            multiPreview ? multiPreview.textContent.slice(0, 180) : 'none')
          roleAssistMode = 'success'
          var retryMultiBtn = multiPreview ? findButton(multiPreview, '重试') : null
          if (retryMultiBtn) roleDetailForm.click(retryMultiBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          expect('多字段润色失败后可重试生成新预览',
            assistsBeforePreview + 2 === assistCallsNow() && !!multiPreview &&
              String(multiPreview.textContent || '').indexOf('冷淡气质（AI 润色）') >= 0 &&
              paramGridText().indexOf('（AI 润色）') < 0,
            'calls=' + assistCallsNow() + ' panel=' + !!multiPreview)
          if (multiPreview) {
            var cancelRetryPreview = multiPreview.querySelector('button[aria-label="取消角色设定润色预览"]')
            if (cancelRetryPreview) roleDetailForm.click(cancelRetryPreview)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })

          roleAssistMode = 'deferred'
          assistsBeforePreview = assistCallsNow()
          var refineDupBtn = roleDetailForm.query('button[aria-label="润色角色设定"]')
          if (refineDupBtn) {
            roleDetailForm.click(refineDupBtn)
            roleDetailForm.click(refineDupBtn)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('重复点击润色角色设定只发起一次请求并显示生成中',
            assistCallsNow() === assistsBeforePreview + 1 && roleAssistDeferred.length === 1 &&
              !!rolePreviewPanel() && roleDetailForm.text().indexOf('正在生成角色设定润色建议') >= 0,
            'calls=' + assistCallsNow() + ' deferred=' + roleAssistDeferred.length)
          var runningCancelBtn = roleDetailForm.query('button[aria-label="取消角色设定润色预览"]')
          if (runningCancelBtn) roleDetailForm.click(runningCancelBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('取消生成中的润色会关闭预览并恢复入口',
            !rolePreviewPanel() && !!roleDetailForm.query('button[aria-label="润色角色设定"]') &&
              !roleDetailForm.query('button[aria-label="润色角色设定"]').disabled)
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var firstDeferred = roleAssistDeferred.shift()
          if (firstDeferred) firstDeferred({ fields: { hair: '旧请求结果' }, notes: 'old' })
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          expect('晚到旧请求不会覆盖当前正在生成的预览',
            roleAssistDeferred.length === 1 && !!multiPreview &&
              String(multiPreview.textContent || '').indexOf('正在生成角色设定润色建议') >= 0 &&
              String(multiPreview.textContent || '').indexOf('旧请求结果') < 0,
            'deferred=' + roleAssistDeferred.length + ' panel=' + (multiPreview ? multiPreview.textContent.slice(0, 140) : 'none'))
          var secondDeferred = roleAssistDeferred.shift()
          if (secondDeferred) secondDeferred({ fields: { hair: '第二次请求建议' }, notes: 'new' })
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          expect('当前请求返回后只展示对应建议',
            !!multiPreview && String(multiPreview.textContent || '').indexOf('第二次请求建议') >= 0 &&
              String(multiPreview.textContent || '').indexOf('旧请求结果') < 0,
            multiPreview ? multiPreview.textContent.slice(0, 160) : 'none')
          if (multiPreview) {
            var cancelLatePreview = multiPreview.querySelector('button[aria-label="取消角色设定润色预览"]')
            if (cancelLatePreview) roleDetailForm.click(cancelLatePreview)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          roleAssistMode = 'success'

          var saveBeforeDirectExtract = saveCallsNow()
          var assistsBeforeDirectExtract = assistCallsNow()
          var directExtractBtn = findButton(roleDetailForm.query('.iwb-role-parameters'), 'AI 识别角色元素')
          if (directExtractBtn) roleDetailForm.click(directExtractBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var directExtractCall = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).slice(-1)[0]
          expect('独立 AI 识别入口保留直接写入能力但跳过固定字段且可撤销',
            assistsBeforeDirectExtract + 1 === assistCallsNow() &&
              !!directExtractCall && directExtractCall.body.action === 'extract' &&
              !rolePreviewPanel() &&
              paramGridText().indexOf('银发红瞳，冷淡气质（AI 润色）') >= 0 &&
              paramGridText().indexOf('白色衬衫（AI 润色）') >= 0 &&
              paramGridText().indexOf('银白长发（AI 润色）') < 0 &&
              paramGridText().indexOf('银白长发') >= 0 &&
              paramGridText().indexOf('鹅蛋脸') >= 0 &&
              roleDetailForm.text().indexOf('固定字段不会覆盖，已跳过') >= 0 &&
              saveCallsNow() === saveBeforeDirectExtract &&
              !!findButton(roleDetailForm.container, '撤销 AI 修改'),
            'grid=' + paramGridText().slice(0, 180) + ' note=' + roleDetailForm.text().slice(0, 120))
          var undoDirectExtract = findButton(roleDetailForm.container, '撤销 AI 修改')
          if (undoDirectExtract) roleDetailForm.click(undoDirectExtract)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('独立识别结果的非固定写入可撤销恢复',
            !findButton(roleDetailForm.container, '撤销 AI 修改') &&
              paramGridText().indexOf('（AI 润色）') < 0 &&
              paramGridText().indexOf('银发红瞳') >= 0 &&
              paramGridText().indexOf('白色衬衫') >= 0,
            paramGridText().slice(0, 160))

          var editForStale = findButton(roleDetailForm.query('.iwb-role-parameters'), '编辑')
          if (editForStale) roleDetailForm.click(editForStale)
          await new Promise(function (resolve) { setTimeout(resolve, 10) })
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          var editableOutfitInput = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value === '白色衬衫'
          })
          editableOutfitInput = editableOutfitInput ? editableOutfitInput.querySelector('input') : null
          if (editableOutfitInput) {
            editableOutfitInput.value = '白色衬衫（手动改）'
            roleDetailForm.change(editableOutfitInput)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          multiPreview = rolePreviewPanel()
          var outfitStaleCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]') : null
          var fixedHairStaleCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('原稿变化时逐字段提示，固定字段仍不可勾选或确认覆盖',
            !!multiPreview &&
              String(multiPreview.textContent || '').indexOf('原文已变化：当前为「白色衬衫（手动改）」') >= 0 &&
              !!outfitStaleCheck && outfitStaleCheck.disabled === true &&
              !!multiPreview.querySelector('button[aria-label="确认覆盖当前原文：默认服饰"]') &&
              !!fixedHairStaleCheck && fixedHairStaleCheck.disabled === true &&
              !multiPreview.querySelector('button[aria-label="确认覆盖当前原文：发型 / 发色"]'),
            multiPreview ? multiPreview.textContent.slice(0, 240) : 'none')
          var confirmOutfitStale = multiPreview ? multiPreview.querySelector('button[aria-label="确认覆盖当前原文：默认服饰"]') : null
          if (confirmOutfitStale) roleDetailForm.click(confirmOutfitStale)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          multiPreview = rolePreviewPanel()
          outfitStaleCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：默认服饰"]') : null
          expect('陈旧非固定字段只有明确确认当前原文后才允许勾选应用',
            !!multiPreview &&
              String(multiPreview.textContent || '').indexOf('已确认用建议覆盖当前原文「白色衬衫（手动改）」') >= 0 &&
              !!outfitStaleCheck && outfitStaleCheck.disabled === false,
            multiPreview ? multiPreview.textContent.slice(0, 240) : 'none')
          var cancelStalePreview = multiPreview ? multiPreview.querySelector('button[aria-label="取消角色设定润色预览"]') : null
          if (cancelStalePreview) roleDetailForm.click(cancelStalePreview)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          editableOutfitInput = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value === '白色衬衫（手动改）'
          })
          expect('原稿变化确认后取消仍不写入手动新原文',
            !rolePreviewPanel() && !!editableOutfitInput && !findButton(roleDetailForm.container, '撤销 AI 修改'),
            'panel=' + !!rolePreviewPanel() + ' outfit=' + (editableOutfitInput ? editableOutfitInput.querySelector('input').value : 'missing'))
          if (editableOutfitInput) {
            var restoreOutfitInput = editableOutfitInput.querySelector('input')
            restoreOutfitInput.value = '白色衬衫'
            roleDetailForm.change(restoreOutfitInput)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })

          var hairCardForLock = function () {
            return roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
              var input = card.querySelector('input')
              return input && input.value === '银白长发'
            })
          }
          var hairLockBtn = function () {
            var card = hairCardForLock()
            return card ? card.querySelector('.iwb-role-lock-chip') : null
          }
          expect('角色未锁定而发型字段固定时固定按钮可用', !!hairLockBtn() && String(hairLockBtn().textContent || '').trim() === '固定')
          if (hairLockBtn()) roleDetailForm.click(hairLockBtn())
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('手工取消固定后固定按钮变为未固定', !!hairLockBtn() && String(hairLockBtn().textContent || '').trim() === '未固定')
          roleAssistMode = 'deferred'
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          if (hairLockBtn()) roleDetailForm.click(hairLockBtn())
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          if (roleAssistDeferred.length) roleAssistDeferred.shift()()
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          var hairFixedAfterRequest = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('请求进行中把字段设为固定，返回后该字段不默认勾选且不可应用',
            !!multiPreview &&
              String(multiPreview.textContent || '').indexOf('已固定 5 个字段') >= 0 &&
              String(multiPreview.textContent || '').indexOf('已选 2 项') >= 0 &&
              !!hairFixedAfterRequest && hairFixedAfterRequest.disabled === true && hairFixedAfterRequest.checked === false &&
              !!hairLockBtn() && String(hairLockBtn().textContent || '').trim() === '固定',
            multiPreview ? multiPreview.textContent.slice(0, 240) : 'none')
          var cancelFixedDuringRequest = multiPreview ? multiPreview.querySelector('button[aria-label="取消角色设定润色预览"]') : null
          if (cancelFixedDuringRequest) roleDetailForm.click(cancelFixedDuringRequest)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })

          roleAssistMode = 'success'
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          var hairPreviewFixedCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('预览生成后固定状态实时生效：固定字段不可勾选',
            !!hairPreviewFixedCheck && hairPreviewFixedCheck.disabled === true && hairPreviewFixedCheck.checked === false)
          if (hairLockBtn()) roleDetailForm.click(hairLockBtn())
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          multiPreview = rolePreviewPanel()
          hairPreviewFixedCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('预览后手工解除固定，字段可按最新固定状态手动勾选',
            !!hairPreviewFixedCheck && hairPreviewFixedCheck.disabled === false,
            multiPreview ? multiPreview.textContent.slice(0, 220) : 'none')
          if (hairPreviewFixedCheck) {
            hairPreviewFixedCheck.checked = true
            roleDetailForm.change(hairPreviewFixedCheck)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          multiPreview = rolePreviewPanel()
          expect('解除固定后手动勾选固定字段进入本次应用选择',
            !!multiPreview && String(multiPreview.textContent || '').indexOf('已选 3 项') >= 0,
            multiPreview ? multiPreview.textContent.slice(-180) : 'none')
          if (hairLockBtn()) roleDetailForm.click(hairLockBtn())
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          multiPreview = rolePreviewPanel()
          hairPreviewFixedCheck = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('勾选后重新固定字段会立即取消其应用选择',
            !!hairPreviewFixedCheck && hairPreviewFixedCheck.disabled === true && hairPreviewFixedCheck.checked === false &&
              String(multiPreview.textContent || '').indexOf('已选 2 项') >= 0,
            multiPreview ? multiPreview.textContent.slice(-200) : 'none')
          var applyAfterRefix = multiPreview ? findButton(multiPreview, '应用所选') : null
          if (applyAfterRefix) roleDetailForm.click(applyAfterRefix)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var editValuesAfterFixedApply = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element input').map(function (input) { return input.value })
          expect('应用时以最新固定状态防护，不覆盖固定字段也不改变固定标志',
            !rolePreviewPanel() &&
              roleDetailForm.query('textarea[aria-label="外观描述"]')?.value === '银发红瞳，冷淡气质（AI 润色）' &&
              editValuesAfterFixedApply.indexOf('白色衬衫（AI 润色）') >= 0 &&
              editValuesAfterFixedApply.indexOf('银白长发') >= 0 &&
              editValuesAfterFixedApply.indexOf('银白长发（AI 润色）') < 0 &&
              !!hairLockBtn() && String(hairLockBtn().textContent || '').trim() === '固定',
            'values=' + JSON.stringify(editValuesAfterFixedApply) + ' lock=' + (hairLockBtn() ? hairLockBtn().textContent : 'missing'))
          var undoAfterFixedApply = findButton(roleDetailForm.container, '撤销 AI 修改')
          if (undoAfterFixedApply) roleDetailForm.click(undoAfterFixedApply)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var editValuesAfterUndo = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element input').map(function (input) { return input.value })
          expect('固定字段防护下的应用仍可撤销恢复原草稿与固定状态',
            !findButton(roleDetailForm.container, '撤销 AI 修改') &&
              roleDetailForm.query('textarea[aria-label="外观描述"]')?.value === '银发红瞳' &&
              editValuesAfterUndo.indexOf('白色衬衫') >= 0 &&
              editValuesAfterUndo.indexOf('白色衬衫（AI 润色）') < 0 &&
              editValuesAfterUndo.indexOf('银白长发') >= 0 &&
              !!hairLockBtn() && String(hairLockBtn().textContent || '').trim() === '固定',
            'values=' + JSON.stringify(editValuesAfterUndo))
          var collapseEdit = findButton(roleDetailForm.query('.iwb-role-parameters'), '收起编辑')
          if (collapseEdit) roleDetailForm.click(collapseEdit)
          await new Promise(function (resolve) { setTimeout(resolve, 10) })
          expect('清理固定字段测试后恢复原草稿和折叠状态',
            !roleDetailForm.query('.iwb-role-element-grid') &&
              paramGridText().indexOf('银白长发') >= 0 && paramGridText().indexOf('手动改') < 0,
            paramGridText().slice(0, 140))

          roleAssistMode = 'deferred'
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var versionsTabForCancel = roleDetailForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('资产与版本') >= 0
          })
          if (versionsTabForCancel) roleDetailForm.click(versionsTabForCancel)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var pendingBeforeModuleSwitch = roleAssistDeferred.length
          var modulePanelGone = !rolePreviewPanel()
          if (roleAssistDeferred.length) roleAssistDeferred.shift()({ fields: roleRefineFields, notes: 'late-module' })
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('切换角色模块会取消未完成润色并忽略晚到结果',
            pendingBeforeModuleSwitch === 1 && modulePanelGone && !rolePreviewPanel())
          var dossierTabForCancel = roleDetailForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('角色设定') >= 0
          })
          if (dossierTabForCancel) roleDetailForm.click(dossierTabForCancel)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('切回角色设定不出现晚到预览且草稿未改',
            !rolePreviewPanel() && paramGridText().indexOf('（AI 润色）') < 0 && paramGridText().indexOf('late-module') < 0)

          roleAssistMode = 'deferred'
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var otherRoleSwitchCard = roleDetailForm.query('[role="button"][aria-label="角色 备用角色"]')
          if (otherRoleSwitchCard) roleDetailForm.click(otherRoleSwitchCard)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var pendingBeforeRoleSwitch = roleAssistDeferred.length
          var rolePanelGone = !rolePreviewPanel()
          var switchedName = roleDetailForm.query('input[aria-label="角色名称"]')?.value || ''
          if (roleAssistDeferred.length) roleAssistDeferred.shift()({ fields: roleRefineFields, notes: 'late-role' })
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('切换角色会取消旧角色润色预览并忽略晚到结果',
            pendingBeforeRoleSwitch === 1 && rolePanelGone && !rolePreviewPanel() &&
              switchedName === '备用角色' && paramGridText().indexOf('（AI 润色）') < 0 &&
              paramGridText().indexOf('黑色短发') >= 0,
            'name=' + switchedName + ' panel=' + !!rolePreviewPanel() + ' grid=' + paramGridText().slice(0, 100))
          var starRoleBackCard = roleDetailForm.query('[role="button"][aria-label="角色 星澜"]')
          if (starRoleBackCard) roleDetailForm.click(starRoleBackCard)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('切回原角色保留原草稿且无晚到建议',
            roleDetailForm.query('input[aria-label="角色名称"]')?.value === '星澜' &&
              !rolePreviewPanel() && paramGridText().indexOf('（AI 润色）') < 0 &&
              paramGridText().indexOf('银白长发') >= 0)

          roleAssistMode = 'deferred'
          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var statusSelectForLock = roleDetailForm.query('select[aria-label="角色状态"]')
          if (statusSelectForLock) {
            statusSelectForLock.value = '已锁定'
            roleDetailForm.change(statusSelectForLock)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 40) })
          var lockPanelGone = !rolePreviewPanel()
          var lockedEntry = roleDetailForm.query('button[aria-label="润色角色设定"]')
          expect('角色锁定会取消润色预览并停用润色入口',
            lockPanelGone && !!lockedEntry && lockedEntry.disabled === true,
            'panel=' + !!rolePreviewPanel() + ' disabled=' + (lockedEntry ? lockedEntry.disabled : 'missing'))
          if (roleAssistDeferred.length) roleAssistDeferred.shift()({ fields: roleRefineFields, notes: 'late-lock' })
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('锁定后晚到响应不出现预览也不写入草稿',
            !rolePreviewPanel() && paramGridText().indexOf('（AI 润色）') < 0)
          statusSelectForLock = roleDetailForm.query('select[aria-label="角色状态"]')
          if (statusSelectForLock) {
            statusSelectForLock.value = '可用'
            roleDetailForm.change(statusSelectForLock)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 40) })
          var unlockedEntry = roleDetailForm.query('button[aria-label="润色角色设定"]')
          expect('解除锁定后恢复润色角色设定入口',
            !!unlockedEntry && unlockedEntry.disabled === false,
            'disabled=' + (unlockedEntry ? unlockedEntry.disabled : 'missing'))
          roleAssistMode = 'success'

          roleDetailForm.click(roleDetailForm.query('button[aria-label="润色角色设定"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          multiPreview = rolePreviewPanel()
          var previewCheckForKeyboard = multiPreview ? multiPreview.querySelector('input[aria-label="应用建议：外观描述"]') : null
          if (previewCheckForKeyboard) previewCheckForKeyboard.focus()
          expect('多字段润色预览复选框可键盘聚焦',
            !!previewCheckForKeyboard && document.activeElement === previewCheckForKeyboard,
            'focused=' + (document.activeElement === previewCheckForKeyboard))
          if (previewCheckForKeyboard) previewCheckForKeyboard.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('Escape 可取消多字段润色预览且不修改草稿',
            !rolePreviewPanel() && paramGridText().indexOf('（AI 润色）') < 0)

          var paramsCard = roleDetailForm.query('.iwb-role-parameters')
          var editParamsBtn = paramsCard ? findButton(paramsCard, '编辑') : null
          if (editParamsBtn) roleDetailForm.click(editParamsBtn)
          var fieldToolbar = roleDetailForm.query('.iwb-role-field-toolbar')
          var elementCards = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element')
          var gridActionButtons = roleDetailForm.queryAll('.iwb-role-elements .iwb-role-element-grid button').filter(function (b) {
            var text = String(b.textContent || '').trim()
            return text === '词卡' || text === 'AI 润色'
          })
          var wordcardButtons = roleDetailForm.queryAll('.iwb-role-elements button').filter(function (b) { return String(b.textContent || '').trim() === '词卡' })
          var polishButtons = roleDetailForm.queryAll('.iwb-role-elements button').filter(function (b) { return String(b.textContent || '').trim() === 'AI 润色' })
          expect('字段编辑将六字段词卡与 AI 润色合并为当前字段工具栏',
            !!fieldToolbar && elementCards.length === 6 && gridActionButtons.length === 0 &&
              wordcardButtons.length === 1 && polishButtons.length === 2 &&
              String(fieldToolbar.textContent || '').indexOf('当前字段') >= 0)
          var activeFieldSelect = roleDetailForm.query('.iwb-role-element-grid .iwb-role-element-select[aria-pressed="true"]')
          expect('默认当前字段明确标记并高亮',
            !!activeFieldSelect && String(activeFieldSelect.textContent || '').indexOf('脸型 / 五官') >= 0 &&
              !!roleDetailForm.query('.iwb-role-element-grid .iwb-role-element.active'))

          var hairCard = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value === '银白长发'
          })
          var hairSelect = hairCard ? hairCard.querySelector('.iwb-role-element-select') : null
          expect('字段选择按钮为可键盘聚焦的按钮', !!hairSelect && hairSelect.tagName === 'BUTTON')
          if (hairSelect) {
            hairSelect.focus()
            expect('字段选择按钮可获得键盘焦点', document.activeElement === hairSelect)
            roleDetailForm.click(hairSelect)
          }
          fieldToolbar = roleDetailForm.query('.iwb-role-field-toolbar')
          var wordcardBtn = fieldToolbar ? fieldToolbar.querySelector('button[aria-label="打开词卡：发型 / 发色"]') : null
          var fieldAiBtn = fieldToolbar ? fieldToolbar.querySelector('button[aria-label="AI 润色：发型 / 发色"]') : null
          var activeAfterHair = roleDetailForm.query('.iwb-role-element-grid .iwb-role-element-select[aria-pressed="true"]')
          expect('选择字段后工具栏明确作用于当前字段',
            !!fieldToolbar && String(fieldToolbar.textContent || '').indexOf('发型 / 发色') >= 0 &&
              !!wordcardBtn && !!fieldAiBtn && !!activeAfterHair &&
              String(activeAfterHair.textContent || '').indexOf('发型 / 发色') >= 0)
          if (wordcardBtn) {
            wordcardBtn.focus()
            expect('当前字段工具栏按钮可获得键盘焦点', document.activeElement === wordcardBtn)
            roleDetailForm.click(wordcardBtn)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var wordcardModal = roleDetailForm.query('.iwb-wordcard-modal')
          expect('当前字段词卡可打开并显示作用对象',
            !!wordcardModal && String(wordcardModal.textContent || '').indexOf('词卡 · 发型 / 发色') >= 0)
          var wordChip = wordcardModal ? findButton(wordcardModal, '齐肩短发') : null
          if (wordChip) roleDetailForm.click(wordChip)
          var closeWordcardBtn = roleDetailForm.query('button[aria-label="关闭词卡"]')
          if (closeWordcardBtn) roleDetailForm.click(closeWordcardBtn)
          var hairAfterWord = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value.indexOf('银白长发') === 0
          })
          var faceAfterWord = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value === '鹅蛋脸'
          })
          expect('词卡追加只作用于当前字段',
            !!hairAfterWord && !!hairAfterWord.querySelector('input') &&
              hairAfterWord.querySelector('input').value.indexOf('齐肩短发') >= 0 &&
              !!faceAfterWord && faceAfterWord.querySelector('input').value === '鹅蛋脸',
            hairAfterWord ? hairAfterWord.querySelector('input').value : 'missing hair')
          var saveCallsBeforeFieldAi = saveCallsNow()
          var hairInputEl = function () {
            var card = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (item) {
              var input = item.querySelector('input')
              return input && input.value.indexOf('银白长发') === 0
            })
            return card ? card.querySelector('input') : null
          }
          var faceInputEl = function () {
            var card = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (item) {
              var input = item.querySelector('input')
              return input && input.value === '鹅蛋脸'
            })
            return card ? card.querySelector('input') : null
          }
          var wordHairValue = hairInputEl() ? hairInputEl().value : ''
          var assistCountBefore = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length
          fieldToolbar = roleDetailForm.query('.iwb-role-field-toolbar')
          fieldAiBtn = fieldToolbar ? fieldToolbar.querySelector('button[aria-label="AI 润色：发型 / 发色"]') : null
          if (fieldAiBtn) roleDetailForm.click(fieldAiBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          var assistCountIdle = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length
          fieldAiBtn = roleDetailForm.query('.iwb-role-field-toolbar button[aria-label="AI 润色：发型 / 发色"]')
          expect('字段 AI 润色先就近打开目标与原文，不自动发起或覆盖',
            !!inlinePolish && String(inlinePolish.textContent || '').indexOf('AI 润色 · 发型 / 发色') >= 0 &&
              String(inlinePolish.textContent || '').indexOf(wordHairValue) >= 0 &&
              assistCountIdle === assistCountBefore && hairInputEl() && hairInputEl().value === wordHairValue &&
              !!fieldAiBtn && fieldAiBtn.getAttribute('aria-expanded') === 'true',
            'panel=' + !!inlinePolish + ' calls=' + assistCountIdle + '/' + assistCountBefore + ' hair=' + (hairInputEl() ? hairInputEl().value : 'missing'))
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '更具体'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          var assistCallPreview = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).slice(-1)[0]
          expect('字段 AI 润色生成后先对比原文与建议，未确认不写入草稿',
            roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length === assistCountBefore + 1 &&
              !!assistCallPreview && assistCallPreview.body.field === 'hair' &&
              !!inlinePolish && String(inlinePolish.textContent || '').indexOf('AI 建议') >= 0 &&
              String(inlinePolish.textContent || '').indexOf('银白长发（AI 润色）') >= 0 &&
              hairInputEl() && hairInputEl().value === wordHairValue &&
              !!findButton(inlinePolish, '替换原文') && !!findButton(inlinePolish, '插入到末尾') && !!findButton(inlinePolish, '取消'),
            'calls=' + roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length + ' panel=' + (inlinePolish ? inlinePolish.textContent.slice(0, 180) : 'none') + ' hair=' + (hairInputEl() ? hairInputEl().value : 'missing'))
          var fixedFieldReplaceBtn = inlinePolish ? findButton(inlinePolish, '替换原文') : null
          expect('固定字段的单字段 AI 润色仅展示建议且禁止应用并标明解除固定方式',
            !!inlinePolish &&
              String(inlinePolish.textContent || '').indexOf('当前字段已固定：仅展示 AI 建议，不会默认勾选或应用') >= 0 &&
              String(inlinePolish.textContent || '').indexOf('请先在字段卡片上点「固定」取消固定') >= 0 &&
              !!fixedFieldReplaceBtn && fixedFieldReplaceBtn.disabled === true,
            inlinePolish ? inlinePolish.textContent.slice(0, 220) : 'none')
          if (fixedFieldReplaceBtn) roleDetailForm.click(fixedFieldReplaceBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('点击固定字段的替换按钮不会写入草稿',
            hairInputEl() && hairInputEl().value === wordHairValue && !!roleDetailForm.query('.iwb-inline-polish'))
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '取消'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('取消 AI 润色预览不会修改字段',
            !roleDetailForm.query('.iwb-inline-polish') && hairInputEl() && hairInputEl().value === wordHairValue,
            'panel=' + !!roleDetailForm.query('.iwb-inline-polish') + ' hair=' + (hairInputEl() ? hairInputEl().value : 'missing'))
          var hairLockForFieldAi = function () {
            var card = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (item) {
              var input = item.querySelector('input')
              return input && input.value.indexOf('银白长发') === 0
            })
            return card ? card.querySelector('.iwb-role-lock-chip') : null
          }
          if (hairLockForFieldAi()) roleDetailForm.click(hairLockForFieldAi())
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('单字段润色前手工解除发型字段固定',
            !!hairLockForFieldAi() && String(hairLockForFieldAi().textContent || '').trim() === '未固定')

          roleAssistMode = 'deferred'
          fieldToolbar = roleDetailForm.query('.iwb-role-field-toolbar')
          fieldAiBtn = fieldToolbar ? fieldToolbar.querySelector('button[aria-label="AI 润色：发型 / 发色"]') : null
          if (fieldAiBtn) roleDetailForm.click(fieldAiBtn)
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '优化润色'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var staleHairInput = hairInputEl()
          if (staleHairInput) {
            staleHairInput.value = '银白长发（手动新原文）'
            roleDetailForm.change(staleHairInput)
          }
          await new Promise(function (resolve) { setTimeout(resolve, 10) })
          if (roleAssistDeferred.length) roleAssistDeferred.shift()()
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          expect('生成期间原文被修改会提示变化，不静默应用旧结果',
            !!inlinePolish && String(inlinePolish.textContent || '').indexOf('原文已修改') >= 0 &&
              String(inlinePolish.textContent || '').indexOf('仍要替换当前内容') >= 0 &&
              hairInputEl() && hairInputEl().value === '银白长发（手动新原文）',
            'panel=' + (inlinePolish ? inlinePolish.textContent.slice(0, 200) : 'none') + ' hair=' + (hairInputEl() ? hairInputEl().value : 'missing'))
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '取消'))

          roleAssistMode = 'deferred'
          roleDetailForm.click(roleDetailForm.query('.iwb-role-element-grid .iwb-role-element-select[aria-pressed="true"]'))
          await new Promise(function (resolve) { setTimeout(resolve, 10) })
          fieldToolbar = roleDetailForm.query('.iwb-role-field-toolbar')
          fieldAiBtn = fieldToolbar ? fieldToolbar.querySelector('button[aria-label="AI 润色：发型 / 发色"]') : null
          if (fieldAiBtn) roleDetailForm.click(fieldAiBtn)
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '优化润色'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var pendingLateCount = roleAssistDeferred.length
          var faceSelect = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element-select').find(function (btn) {
            return String(btn.textContent || '').indexOf('脸型 / 五官') >= 0
          })
          if (faceSelect) roleDetailForm.click(faceSelect)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var afterSwitchPanelGone = !roleDetailForm.query('.iwb-inline-polish')
          if (roleAssistDeferred.length) roleAssistDeferred.shift()()
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('切换目标会取消旧润色，晚到响应不会写到新目标或原字段',
            pendingLateCount === 1 && afterSwitchPanelGone && !roleDetailForm.query('.iwb-inline-polish') &&
              hairInputEl() && hairInputEl().value === '银白长发（手动新原文）' &&
              faceInputEl() && faceInputEl().value === '鹅蛋脸',
            'pending=' + pendingLateCount + ' gone=' + afterSwitchPanelGone + ' hair=' + (hairInputEl() ? hairInputEl().value : 'missing') + ' face=' + (faceInputEl() ? faceInputEl().value : 'missing'))

          roleAssistMode = 'fail'
          var hairSelectAgain = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element-select').find(function (btn) {
            return String(btn.textContent || '').indexOf('发型 / 发色') >= 0
          })
          if (hairSelectAgain) roleDetailForm.click(hairSelectAgain)
          fieldToolbar = roleDetailForm.query('.iwb-role-field-toolbar')
          fieldAiBtn = fieldToolbar ? fieldToolbar.querySelector('button[aria-label="AI 润色：发型 / 发色"]') : null
          if (fieldAiBtn) roleDetailForm.click(fieldAiBtn)
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '优化润色'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          expect('润色请求失败时在字段旁显示错误且不覆盖原文',
            !!inlinePolish && String(inlinePolish.textContent || '').indexOf('AI 润色失败：模拟润色失败') >= 0 &&
              !!findButton(inlinePolish, '重试') &&
              hairInputEl() && hairInputEl().value === '银白长发（手动新原文）',
            'panel=' + (inlinePolish ? inlinePolish.textContent.slice(0, 220) : 'none'))
          roleAssistMode = 'success'
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '重试'))
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          inlinePolish = roleDetailForm.query('.iwb-inline-polish')
          if (inlinePolish) roleDetailForm.click(findButton(inlinePolish, '替换原文'))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var assistCall = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).slice(-1)[0]
          var hairAfterAi = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value.indexOf('银白长发') === 0
          })
          var faceAfterAi = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
            var input = card.querySelector('input')
            return input && input.value === '鹅蛋脸'
          })
          expect('确认后才替换当前字段并保留其他字段，不自动保存角色',
            !!assistCall && assistCall.body.field === 'hair' &&
              !!hairAfterAi && hairAfterAi.querySelector('input').value === '银白长发（AI 润色）' &&
              !!faceAfterAi && faceAfterAi.querySelector('input').value === '鹅蛋脸' &&
              !roleDetailForm.query('.iwb-inline-polish') &&
              saveCallsNow() === saveCallsBeforeFieldAi,
            'field=' + (assistCall ? assistCall.body.field : '') + ' hair=' + (hairAfterAi ? hairAfterAi.querySelector('input').value : '') + ' face=' + (faceAfterAi ? faceAfterAi.querySelector('input').value : '') + ' save=' + (saveCallsNow() - saveCallsBeforeFieldAi))
          if (hairLockForFieldAi()) roleDetailForm.click(hairLockForFieldAi())
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('单字段应用后可重新固定发型字段且固定标志未被 AI 改动',
            !!hairLockForFieldAi() && String(hairLockForFieldAi().textContent || '').trim() === '固定')

          var appearancePolishBtn = roleDetailForm.query('button[aria-label="AI 润色：外观描述 / 整体印象"]')
          if (appearancePolishBtn) roleDetailForm.click(appearancePolishBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var appearancePanel = roleDetailForm.query('.iwb-inline-polish')
          var optionBtn = appearancePanel ? findButton(appearancePanel, '优化润色') : null
          if (optionBtn) optionBtn.focus()
          expect('字段润色面板按钮可键盘聚焦并标明外观描述作用范围',
            !!appearancePanel && String(appearancePanel.textContent || '').indexOf('AI 润色 · 外观描述 / 整体印象') >= 0 &&
              !!optionBtn && document.activeElement === optionBtn,
            'panel=' + (appearancePanel ? appearancePanel.textContent.slice(0, 160) : 'none') + ' focused=' + (document.activeElement === optionBtn))
          if (optionBtn) optionBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('Escape 可取消字段润色面板且不改外观原文',
            !roleDetailForm.query('.iwb-inline-polish') &&
              roleDetailForm.query('textarea[aria-label="外观描述"]')?.value === '银发红瞳',
            'panel=' + !!roleDetailForm.query('.iwb-inline-polish'))

          var detailConfirmOriginal = window.confirm
          var detailConfirmMessages = []
          var detailConfirmAnswer = false
          window.confirm = function (message) { detailConfirmMessages.push(String(message)); return detailConfirmAnswer }
          try {
            var otherRoleCard = roleDetailForm.query('[role="button"][aria-label="角色 备用角色"]')
            if (otherRoleCard) roleDetailForm.click(otherRoleCard)
            var roleNameStill = roleDetailForm.query('input[aria-label="角色名称"]')
            var hairStill = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
              var input = card.querySelector('input')
              return input && input.value === '银白长发（AI 润色）'
            })
            expect('切换角色前提示未保存修改，取消后草稿保留',
              detailConfirmMessages.length === 1 && detailConfirmMessages[0].indexOf('未保存') >= 0 &&
                !!roleNameStill && roleNameStill.value === '星澜' && !!hairStill,
              detailConfirmMessages.join(' | '))
            var manageTab = roleDetailForm.queryAll('[role="tab"]').find(function (tab) { return String(tab.textContent || '').indexOf('管理') >= 0 })
            if (manageTab) roleDetailForm.click(manageTab)
            var dossierTab = roleDetailForm.queryAll('[role="tab"]').find(function (tab) { return String(tab.textContent || '').indexOf('角色设定') >= 0 })
            if (dossierTab) roleDetailForm.click(dossierTab)
            var hairAfterModule = roleDetailForm.queryAll('.iwb-role-element-grid .iwb-role-element').find(function (card) {
              var input = card.querySelector('input')
              return input && input.value === '银白长发（AI 润色）'
            })
            expect('切换模块后保留未保存字段草稿', !!hairAfterModule)
          } finally {
            window.confirm = detailConfirmOriginal
          }

          var assetCard = roleDetailForm.queryAll('.iwb-role-assets .iwb-role-ref').find(function (card) {
            return String(card.textContent || '').indexOf('头像资产') >= 0
          })
          var assetPrimaryBtn = assetCard ? assetCard.querySelector('.iwb-role-set-primary') : null
          var assetMore = assetCard ? assetCard.querySelector('.iwb-role-ref-more') : null
          var assetMoreSummary = assetMore ? assetMore.querySelector('summary') : null
          var directRemove = assetCard ? Array.prototype.slice.call(assetCard.querySelectorAll('.iwb-role-ref-actions > button')).some(function (b) {
            return String(b.textContent || '').trim() === '移除'
          }) : true
          expect('资产卡突出设为基准，移除收进更多菜单',
            !!assetCard && !!assetPrimaryBtn && assetPrimaryBtn.className.indexOf('primary') >= 0 &&
              String(assetPrimaryBtn.getAttribute('aria-label') || '').indexOf('设为基准：头像资产') >= 0 &&
              !directRemove && !!assetMore && !!assetMoreSummary &&
              assetMoreSummary.getAttribute('aria-label') === '更多图片操作：头像资产' &&
              String(assetMore.textContent || '').indexOf('移除') >= 0)
          if (assetMoreSummary) {
            assetMoreSummary.focus()
            expect('资产更多菜单可获得键盘焦点', document.activeElement === assetMoreSummary)
            roleDetailForm.click(assetMoreSummary)
            expect('资产更多菜单可展开', !!assetMore && assetMore.open)
            assetMoreSummary.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
            expect('Escape 可关闭资产更多菜单', !!assetMore && !assetMore.open)
          }
          if (assetPrimaryBtn) roleDetailForm.click(assetPrimaryBtn)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          expect('设为基准提交原有角色更新请求',
            roleDetailCalls.some(function (call) { return call.kind === 'set-primary' && call.path === '/api/image-workbench/roles/role-detail/refs/r-a1/primary' }))
          var assetCardFresh = roleDetailForm.queryAll('.iwb-role-assets .iwb-role-ref').find(function (card) {
            return String(card.textContent || '').indexOf('头像资产') >= 0
          })
          var assetMoreFresh = assetCardFresh ? assetCardFresh.querySelector('.iwb-role-ref-more') : null
          var assetMoreSummaryFresh = assetMoreFresh ? assetMoreFresh.querySelector('summary') : null
          if (assetMoreSummaryFresh) roleDetailForm.click(assetMoreSummaryFresh)
          var removeAssetBtn = assetMoreFresh ? findButton(assetMoreFresh, '移除') : null
          var removeConfirmOriginal = window.confirm
          var removeConfirmMessages = []
          var removeConfirmAnswer = false
          window.confirm = function (message) { removeConfirmMessages.push(String(message)); return removeConfirmAnswer }
          try {
            if (removeAssetBtn) roleDetailForm.click(removeAssetBtn)
            expect('移除资产前保留确认语义，取消不移除',
              removeConfirmMessages.length === 1 && removeConfirmMessages[0].indexOf('图片文件仍保留') >= 0 &&
                !roleDetailCalls.some(function (call) { return call.kind === 'remove-ref' }) &&
                roleDetailForm.text().indexOf('头像资产') >= 0,
              removeConfirmMessages.join(' | '))
            assetMoreFresh = roleDetailForm.queryAll('.iwb-role-assets .iwb-role-ref').find(function (card) {
              return String(card.textContent || '').indexOf('头像资产') >= 0
            })?.querySelector('.iwb-role-ref-more')
            var assetMoreSummaryAgain = assetMoreFresh ? assetMoreFresh.querySelector('summary') : null
            if (assetMoreSummaryAgain) roleDetailForm.click(assetMoreSummaryAgain)
            var removeAssetBtnAgain = assetMoreFresh ? findButton(assetMoreFresh, '移除') : null
            removeConfirmAnswer = true
            if (removeAssetBtnAgain) roleDetailForm.click(removeAssetBtnAgain)
            await new Promise(function (resolve) { setTimeout(resolve, 40) })
            expect('确认后移除资产并刷新详情',
              roleDetailCalls.some(function (call) { return call.kind === 'remove-ref' && call.path === '/api/image-workbench/roles/role-detail/refs/r-a1' }) &&
                roleDetailForm.text().indexOf('头像资产') < 0,
              roleDetailForm.text().slice(-220))
          } finally {
            window.confirm = removeConfirmOriginal
          }

          var versionsTab = roleDetailForm.queryAll('[role="tab"]').find(function (tab) { return String(tab.textContent || '').indexOf('资产与版本') >= 0 })
          if (versionsTab) roleDetailForm.click(versionsTab)
          var v1Item = roleDetailForm.queryAll('.iwb-version-item').find(function (item) { return String(item.textContent || '').indexOf('v1') >= 0 })
          expect('版本页列出历史版本并支持选择', !!v1Item)
          if (v1Item) roleDetailForm.click(v1Item)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var versionDetail = roleDetailForm.query('.iwb-version-detail')
          expect('版本详情展示字段与图片差异',
            !!versionDetail &&
              String(versionDetail.textContent || '').indexOf('与当前版本差异') >= 0 &&
              String(versionDetail.textContent || '').indexOf('发型 / 发色') >= 0 &&
              String(versionDetail.textContent || '').indexOf('黑色短发') >= 0 &&
              String(versionDetail.textContent || '').indexOf('银白长发') >= 0 &&
              String(versionDetail.textContent || '').indexOf('当前新增：') >= 0 &&
              String(versionDetail.textContent || '').indexOf('该版本有、当前已移除：') >= 0 &&
              String(versionDetail.textContent || '').indexOf('旧头像') >= 0 &&
              String(versionDetail.textContent || '').indexOf('旧全身') >= 0 &&
              String(versionDetail.textContent || '').indexOf('基准：旧头像 → 原始头像') >= 0 &&
              String(versionDetail.textContent || '').indexOf('70 分 · 未通过 → 88 分 · 通过') >= 0,
            String(versionDetail ? versionDetail.textContent : '').slice(0, 320))
          var versionActions = roleDetailForm.query('.iwb-version-detail-actions')
          var compareVersionBtn = versionActions ? findButton(versionActions, '与当前比较') : null
          var rollbackBtn = versionActions ? findButton(versionActions, '回滚到此版本') : null
          expect('版本页突出与当前比较，回滚降为次要并说明安全影响',
            !!compareVersionBtn && compareVersionBtn.className.indexOf('primary') >= 0 &&
              !!rollbackBtn && rollbackBtn.className.indexOf('primary') < 0 &&
              String(versionActions.textContent || '').indexOf('当前版本仍保留') >= 0)
          if (compareVersionBtn) roleDetailForm.click(compareVersionBtn)
          var compareTitle = roleDetailForm.query('#iwb-compare-title')
          var compareModalEl = compareTitle ? compareTitle.closest('.iwb-modal') : null
          expect('与当前比较打开完整版本对比弹窗',
            !!compareModalEl && String(compareModalEl.textContent || '').indexOf('版本对比') >= 0 &&
              String(compareModalEl.textContent || '').indexOf('黑色短发') >= 0 &&
              String(compareModalEl.textContent || '').indexOf('银白长发') >= 0,
            String(compareModalEl ? compareModalEl.textContent : '').slice(0, 220))
          var closeVersionCompare = roleDetailForm.query('button[aria-label="关闭版本对比"]')
          if (closeVersionCompare) roleDetailForm.click(closeVersionCompare)
          expect('关闭版本对比后返回版本详情', !roleDetailForm.query('#iwb-compare-title'))

          var rollbackConfirmOriginal = window.confirm
          var rollbackMessages = []
          var rollbackAnswer = false
          window.confirm = function (message) { rollbackMessages.push(String(message)); return rollbackAnswer }
          try {
            var rollbackActions = roleDetailForm.query('.iwb-version-detail-actions')
            var rollbackBtnFresh = rollbackActions ? findButton(rollbackActions, '回滚到此版本') : null
            if (rollbackBtnFresh) roleDetailForm.click(rollbackBtnFresh)
            expect('回滚前说明影响并二次确认，取消不提交',
              rollbackMessages.length === 1 &&
                rollbackMessages[0].indexOf('回滚到 v1') >= 0 &&
                rollbackMessages[0].indexOf('将恢复的差异') >= 0 &&
                rollbackMessages[0].indexOf('回滚会生成新的版本快照') >= 0 &&
                !roleDetailCalls.some(function (call) { return call.kind === 'rollback' }),
              rollbackMessages.join(' | '))
            rollbackAnswer = true
            var rollbackActionsAgain = roleDetailForm.query('.iwb-version-detail-actions')
            var rollbackBtnAgain = rollbackActionsAgain ? findButton(rollbackActionsAgain, '回滚到此版本') : null
            if (rollbackBtnAgain) roleDetailForm.click(rollbackBtnAgain)
            await new Promise(function (resolve) { setTimeout(resolve, 40) })
            var rollbackCall = roleDetailCalls.filter(function (call) { return call.kind === 'rollback' }).slice(-1)[0]
            expect('确认后按指定版本回滚并生成新版本快照',
              !!rollbackCall && rollbackCall.body.version === 'v1' &&
                roleDetailForm.text().indexOf('v3') >= 0,
              'calls=' + JSON.stringify(roleDetailCalls.filter(function (call) { return call.kind === 'rollback' })) +
                ' text=' + roleDetailForm.text().slice(0, 200))
          } finally {
            window.confirm = rollbackConfirmOriginal
          }
          roleDetailForm.unmount(); handles.pop()

          roleAssistMode = 'success'
          var consistencyRole = Object.assign({}, roleDetailRole, {
            id: 'role-consistency', name: '一致性角色',
            consistency: {
              status: 'failed', score: 70, note: '', version: 'v2', updatedAt: roleDetailRole.updatedAt,
              results: [{ prompt: '一致性测试场景', status: 'done', score: 70, problems: ['发型变化'], note: '' }],
            },
          })
          var savesBeforeConsistency = roleDetailCalls.filter(function (call) { return call.kind === 'save' }).length
          var consistencyVisionProps = {
            roles: [consistencyRole], rolesTotal: 1,
            roleAssist: { available: true, model: 'mock-vision', visionAvailable: true, visionReason: '' },
            presets: [], providerLabel: 'mock-model', toast: function () {}, onRoleMutation: function () {},
          }
          var consistencyVisionForm = mountTest('RoleWorkspace', consistencyVisionProps, document.body)
          handles.push(consistencyVisionForm)
          var cvCard = consistencyVisionForm.query('[role="button"][aria-label="角色 一致性角色"]')
          if (cvCard) consistencyVisionForm.click(cvCard)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var cvTab = consistencyVisionForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('一致性') >= 0
          })
          if (cvTab) consistencyVisionForm.click(cvTab)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var cvParamText = function () {
            var grid = consistencyVisionForm.query('.iwb-role-param-grid')
            return grid ? String(grid.textContent || '') : ''
          }
          var cvAssistsBefore = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length
          var cvButton = findButton(consistencyVisionForm.container, 'AI 结合参考图修复设定')
          expect('一致性视觉分支入口存在且使用结合参考图修复能力', !!cvButton)
          if (cvButton) consistencyVisionForm.click(cvButton)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var cvPreview = consistencyVisionForm.query('.iwb-role-assist-preview')
          var cvCall = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).slice(-1)[0]
          var cvHairCheck = cvPreview ? cvPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('一致性视觉分支先进入同一多字段预览，不自动写入且固定字段不可勾选',
            roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length === cvAssistsBefore + 1 &&
              !!cvCall && cvCall.body.action === 'extract' && !!cvPreview &&
              String(cvPreview.textContent || '').indexOf('一致性修复建议') >= 0 &&
              String(cvPreview.textContent || '').indexOf('已固定 5 个字段') >= 0 &&
              String(cvPreview.textContent || '').indexOf('已选 2 项') >= 0 &&
              !!cvHairCheck && cvHairCheck.disabled === true && cvHairCheck.checked === false &&
              roleDetailCalls.filter(function (call) { return call.kind === 'save' }).length === savesBeforeConsistency,
            cvPreview ? cvPreview.textContent.slice(0, 240) : 'none')
          var cvCancel = cvPreview ? cvPreview.querySelector('button[aria-label="取消角色设定润色预览"]') : null
          if (cvCancel) consistencyVisionForm.click(cvCancel)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('一致性视觉分支取消预览不写入草稿', !consistencyVisionForm.query('.iwb-role-assist-preview'))
          var cvDossierTab = consistencyVisionForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('角色设定') >= 0
          })
          if (cvDossierTab) consistencyVisionForm.click(cvDossierTab)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('一致性视觉分支取消后草稿保持原样',
            cvParamText().indexOf('（AI 润色）') < 0 && cvParamText().indexOf('银白长发') >= 0)
          cvTab = consistencyVisionForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('一致性') >= 0
          })
          if (cvTab) consistencyVisionForm.click(cvTab)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          cvButton = findButton(consistencyVisionForm.container, 'AI 结合参考图修复设定')
          if (cvButton) consistencyVisionForm.click(cvButton)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          cvPreview = consistencyVisionForm.query('.iwb-role-assist-preview')
          var cvApply = cvPreview ? findButton(cvPreview, '应用所选') : null
          if (cvApply) consistencyVisionForm.click(cvApply)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var cvDossierAfterApply = consistencyVisionForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('角色设定') >= 0
          })
          if (cvDossierAfterApply) consistencyVisionForm.click(cvDossierAfterApply)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('一致性视觉分支手动应用只写非固定字段并保留撤销入口',
            !consistencyVisionForm.query('.iwb-role-assist-preview') &&
              !!findButton(consistencyVisionForm.container, '撤销 AI 修改') &&
              cvParamText().indexOf('银发红瞳，冷淡气质（AI 润色）') >= 0 &&
              cvParamText().indexOf('白色衬衫（AI 润色）') >= 0 &&
              cvParamText().indexOf('银白长发（AI 润色）') < 0 &&
              cvParamText().indexOf('银白长发') >= 0 &&
              roleDetailCalls.filter(function (call) { return call.kind === 'save' }).length === savesBeforeConsistency,
            cvParamText().slice(0, 160))
          var cvUndo = findButton(consistencyVisionForm.container, '撤销 AI 修改')
          if (cvUndo) consistencyVisionForm.click(cvUndo)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          expect('一致性视觉分支撤销后恢复草稿且固定字段未变',
            !findButton(consistencyVisionForm.container, '撤销 AI 修改') &&
              cvParamText().indexOf('（AI 润色）') < 0 && cvParamText().indexOf('银发红瞳') >= 0 &&
              cvParamText().indexOf('银白长发') >= 0 &&
              consistencyVisionForm.text().indexOf('固定 5/6') >= 0,
            cvParamText().slice(0, 160))
          consistencyVisionForm.unmount(); handles.pop()

          var consistencyTextForm = mountTest('RoleWorkspace', Object.assign({}, consistencyVisionProps, {
            roleAssist: { available: true, model: 'mock', visionAvailable: false, visionReason: '' },
          }), document.body)
          handles.push(consistencyTextForm)
          var ctCard = consistencyTextForm.query('[role="button"][aria-label="角色 一致性角色"]')
          if (ctCard) consistencyTextForm.click(ctCard)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var ctTab = consistencyTextForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('一致性') >= 0
          })
          if (ctTab) consistencyTextForm.click(ctTab)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var ctAssistsBefore = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length
          var ctButton = findButton(consistencyTextForm.container, 'AI 修复设定')
          expect('一致性文本分支入口存在且使用润色角色设定', !!ctButton)
          if (ctButton) consistencyTextForm.click(ctButton)
          await new Promise(function (resolve) { setTimeout(resolve, 30) })
          var ctPreview = consistencyTextForm.query('.iwb-role-assist-preview')
          var ctCall = roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).slice(-1)[0]
          var ctHairCheck = ctPreview ? ctPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
          expect('一致性文本分支同样先展示多字段预览并保护固定字段',
            roleDetailCalls.filter(function (call) { return call.kind === 'assist' }).length === ctAssistsBefore + 1 &&
              !!ctCall && ctCall.body.action === 'refine' && !!ctPreview &&
              String(ctPreview.textContent || '').indexOf('一致性修复建议') >= 0 &&
              String(ctPreview.textContent || '').indexOf('银白长发（AI 润色）') >= 0 &&
              !!ctHairCheck && ctHairCheck.disabled === true && ctHairCheck.checked === false &&
              String(ctPreview.textContent || '').indexOf('已选 2 项') >= 0,
            ctPreview ? ctPreview.textContent.slice(0, 240) : 'none')
          var ctCancel = ctPreview ? ctPreview.querySelector('button[aria-label="取消角色设定润色预览"]') : null
          if (ctCancel) consistencyTextForm.click(ctCancel)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var ctDossier = consistencyTextForm.queryAll('[role="tab"]').find(function (tab) {
            return String(tab.textContent || '').indexOf('角色设定') >= 0
          })
          if (ctDossier) consistencyTextForm.click(ctDossier)
          await new Promise(function (resolve) { setTimeout(resolve, 20) })
          var ctGrid = consistencyTextForm.query('.iwb-role-param-grid')
          expect('一致性文本分支取消后不修改草稿',
            !consistencyTextForm.query('.iwb-role-assist-preview') &&
              (!ctGrid || String(ctGrid.textContent || '').indexOf('（AI 润色）') < 0))
          consistencyTextForm.unmount(); handles.pop()
        } finally {
          window.fetch = originalRoleFetch
        }

        var ppState = {
          prompt: '雨后的街角书店', calls: [], mode: 'success', deferred: [],
          assistantTarget: '', project: null,
        }
        var ppRunner = null
        function ppProps() {
          return {
            quickStart: true,
            modeDef: { id: 'free', promptLabel: '画面描述', showStyles: false, requirement: '' },
            prompt: ppState.prompt,
            setPrompt: function (next) {
              ppState.prompt = next
              if (ppRunner) ppRunner.rerender(ppProps())
            },
            style: '', setStyle: function () {},
            aspect: '3:4', setAspect: function () {},
            resolution: '1K', setResolution: function () {},
            count: 1, setCount: function () {},
            transparent: false, setTransparent: function () {},
            promptAssist: { available: true, model: 'mock-prompt-model' },
            onPolishPrompt: function (req) {
              ppState.calls.push(req)
              if (ppState.mode === 'fail') return Promise.reject(new Error('模拟提示词润色失败'))
              if (ppState.mode === 'deferred') return new Promise(function (resolve) { ppState.deferred.push(resolve) })
              return Promise.resolve({ prompt: '雨后的街角书店，暖光透过玻璃，湿润路面映出招牌，安静温暖', notes: '补足光线与倒影' })
            },
            onOpenAssistant: function (target) { ppState.assistantTarget = target },
            revealPane: function () {}, hasKey: true, project: ppState.project, shot: null,
            onFillChat: function () {}, onGenerate: function () {}, onCancel: function () {},
            onOpenSettings: function () {},
          }
        }
        ppRunner = mountTest('PromptPanel', ppProps(), document.body)
        handles.push(ppRunner)
        var ppOpen = function () {
          var btn = findButton(ppRunner.container, 'AI 润色')
          if (btn) ppRunner.click(btn)
        }
        var ppDock = ppRunner.query('button[aria-label="打开工作台助手"]')
        expect('画面描述保留原工作台助手入口且不自动发送',
          !!ppDock && String(ppDock.textContent || '').indexOf('助手') >= 0,
          ppDock ? String(ppDock.textContent || '') : 'missing')
        if (ppDock) ppRunner.click(ppDock)
        expect('原助手入口仍回调打开底部助手',
          ppState.assistantTarget === 'prompt' && ppState.calls.length === 0,
          'target=' + ppState.assistantTarget + ' calls=' + ppState.calls.length)
        ppOpen()
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        var ppPanel = ppRunner.query('.iwb-inline-polish')
        var ppAiBtn = findButton(ppRunner.container, 'AI 润色')
        expect('画面描述 AI 润色就近显示目标与原文，不自动发起请求',
          !!ppPanel && String(ppPanel.textContent || '').indexOf('AI 润色 · 画面描述') >= 0 &&
            String(ppPanel.textContent || '').indexOf('雨后的街角书店') >= 0 &&
            ppState.calls.length === 0 && ppState.prompt === '雨后的街角书店' &&
            !!ppAiBtn && ppAiBtn.getAttribute('aria-expanded') === 'true',
          'panel=' + (ppPanel ? ppPanel.textContent.slice(0, 180) : 'none') + ' calls=' + ppState.calls.length)
        if (ppPanel) ppRunner.click(findButton(ppPanel, '优化润色'))
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        ppPanel = ppRunner.query('.iwb-inline-polish')
        expect('画面描述 AI 建议先对比预览，未确认不覆盖原文',
          ppState.calls.length === 1 && ppState.calls[0].value === '雨后的街角书店' &&
            !!ppPanel && String(ppPanel.textContent || '').indexOf('AI 建议') >= 0 &&
            String(ppPanel.textContent || '').indexOf('安静温暖') >= 0 &&
            ppState.prompt === '雨后的街角书店' &&
            !!findButton(ppPanel, '替换原文') && !!findButton(ppPanel, '插入到末尾'),
          'panel=' + (ppPanel ? ppPanel.textContent.slice(0, 200) : 'none') + ' prompt=' + ppState.prompt)
        if (ppPanel) ppRunner.click(findButton(ppPanel, '取消'))
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        expect('取消画面描述润色后不修改草稿', !ppRunner.query('.iwb-inline-polish') && ppState.prompt === '雨后的街角书店')

        ppOpen()
        ppPanel = ppRunner.query('.iwb-inline-polish')
        if (ppPanel) ppRunner.click(findButton(ppPanel, '优化润色'))
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        ppPanel = ppRunner.query('.iwb-inline-polish')
        if (ppPanel) ppRunner.click(findButton(ppPanel, '插入到末尾'))
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        expect('明确确认插入到末尾才写入画面描述',
          ppState.prompt === '雨后的街角书店；雨后的街角书店，暖光透过玻璃，湿润路面映出招牌，安静温暖' &&
            !ppRunner.query('.iwb-inline-polish') &&
            ppRunner.query('#iwb-prompt-textarea')?.value === ppState.prompt,
          'prompt=' + ppState.prompt)

        ppState.prompt = '雨后的街角书店'
        ppState.mode = 'fail'
        ppRunner.rerender(ppProps())
        ppOpen()
        ppPanel = ppRunner.query('.iwb-inline-polish')
        if (ppPanel) ppRunner.click(findButton(ppPanel, '优化润色'))
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        ppPanel = ppRunner.query('.iwb-inline-polish')
        expect('画面描述润色失败时就近显示错误且保留原文',
          !!ppPanel && String(ppPanel.textContent || '').indexOf('AI 润色失败：模拟提示词润色失败') >= 0 &&
            !!findButton(ppPanel, '重试') && ppState.prompt === '雨后的街角书店',
          'panel=' + (ppPanel ? ppPanel.textContent.slice(0, 180) : 'none'))
        ppState.mode = 'success'
        if (ppPanel) ppRunner.click(findButton(ppPanel, '重试'))
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        ppPanel = ppRunner.query('.iwb-inline-polish')
        expect('失败后可重试生成新预览', !!ppPanel && String(ppPanel.textContent || '').indexOf('安静温暖') >= 0 && ppState.prompt === '雨后的街角书店')
        if (ppPanel) ppRunner.click(findButton(ppPanel, '取消'))

        ppState.mode = 'deferred'
        ppOpen()
        ppPanel = ppRunner.query('.iwb-inline-polish')
        if (ppPanel) ppRunner.click(findButton(ppPanel, '更具体'))
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        var ppTextarea = ppRunner.query('#iwb-prompt-textarea')
        if (ppTextarea) {
          ppTextarea.value = '雨后的街角书店（新原文）'
          ppRunner.change(ppTextarea)
        }
        await new Promise(function (resolve) { setTimeout(resolve, 10) })
        if (ppState.deferred.length) ppState.deferred.shift()({ prompt: '雨后的街角书店，旧建议', notes: '' })
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        ppPanel = ppRunner.query('.iwb-inline-polish')
        expect('画面描述生成期间原文被改会提示变化，不静默应用旧结果',
          !!ppPanel && String(ppPanel.textContent || '').indexOf('原文已修改') >= 0 &&
            String(ppPanel.textContent || '').indexOf('仍要替换当前内容') >= 0 &&
            ppState.prompt === '雨后的街角书店（新原文）',
          'panel=' + (ppPanel ? ppPanel.textContent.slice(0, 200) : 'none') + ' prompt=' + ppState.prompt)
        if (ppPanel) ppRunner.click(findButton(ppPanel, '仍要替换当前内容'))
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        expect('提示变化后仍由用户明确确认才替换当前原文',
          ppState.prompt === '雨后的街角书店，旧建议' && !ppRunner.query('.iwb-inline-polish'),
          'prompt=' + ppState.prompt)

        ppState.prompt = '雨后的街角书店'
        ppState.project = null
        ppState.mode = 'deferred'
        ppRunner.rerender(ppProps())
        ppOpen()
        ppPanel = ppRunner.query('.iwb-inline-polish')
        if (ppPanel) ppRunner.click(findButton(ppPanel, '优化润色'))
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        var ppPending = ppState.deferred.length
        ppState.project = { id: 'p-context-2', name: '另一项目' }
        ppRunner.rerender(ppProps())
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        var ppGoneAfterContext = !ppRunner.query('.iwb-inline-polish')
        if (ppState.deferred.length) ppState.deferred.shift()({ prompt: '旧项目的建议', notes: '' })
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        expect('切换项目上下文会取消旧润色，晚到响应不写入新上下文',
          ppPending === 1 && ppGoneAfterContext && !ppRunner.query('.iwb-inline-polish') &&
            ppState.prompt === '雨后的街角书店',
          'pending=' + ppPending + ' gone=' + ppGoneAfterContext + ' prompt=' + ppState.prompt)

        ppState.mode = 'success'
        ppOpen()
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        ppPanel = ppRunner.query('.iwb-inline-polish')
        var ppOptionBtn = ppPanel ? findButton(ppPanel, '优化润色') : null
        if (ppOptionBtn) ppOptionBtn.focus()
        expect('画面描述润色选项可键盘聚焦',
          !!ppOptionBtn && document.activeElement === ppOptionBtn,
          'focused=' + (document.activeElement === ppOptionBtn))
        if (ppOptionBtn) ppOptionBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        expect('Escape 关闭画面描述润色面板且不改草稿',
          !ppRunner.query('.iwb-inline-polish') && ppState.prompt === '雨后的街角书店')
        ppRunner.unmount(); handles.pop()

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

    shotLayout: async function () {
      var originalFetch = window.fetch
      window.fetch = function () {
        return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify({ items: [], roles: [] })) } })
      }
      var mounted = null
      try {
        mounted = mountTest('ProjectWorkspace', {
          projects: [{
            id: 'p-narrow', name: '窄屏分镜', type: 'film', brief: '', characterIds: [], styleKeywords: '', refs: [],
            shots: [{ id: 's-narrow', title: '窄屏摘要镜头', status: 'planned', prompt: '雨夜街角开场，主角驻足回望', mode: 'free', aspect: '16:9', resolution: '1K' }],
          }],
          activeId: 'p-narrow', roles: [], presets: [], aspects: ['16:9'], resolutions: ['1K'], styleSamples: [],
          toast: function () {}, onRefreshProjects: function () {},
        })
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        var card = mounted.query('.iwb-project-shot-card')
        var summary = mounted.query('.iwb-project-shot-summary')
        var main = mounted.query('.iwb-project-shot-summary-main')
        var actions = mounted.query('.iwb-project-shot-summary-actions')
        var toggle = mounted.query('.iwb-shot-toggle')
        if (!card || !summary || !main || !actions || !toggle) return { ready: false }
        var sr = summary.getBoundingClientRect()
        var mr = main.getBoundingClientRect()
        var ar = actions.getBoundingClientRect()
        var tr = toggle.getBoundingClientRect()
        return {
          ready: true,
          viewportWidth: window.innerWidth,
          flexWrap: getComputedStyle(summary).flexWrap,
          actionsBelow: ar.top >= mr.bottom - 1,
          actionsFullWidth: Math.abs(ar.width - sr.width) <= 2,
          noOverflow: card.scrollWidth <= card.clientWidth + 1,
          toggleVisible: tr.width > 0 && tr.height > 0,
        }
      } finally {
        if (mounted) mounted.unmount()
        window.fetch = originalFetch
      }
    },

    roleLayout: async function () {
      var originalFetch = window.fetch
      window.fetch = function (url) {
        var target = String(url)
        if (target.indexOf('/roles/assist') >= 0) {
          return Promise.resolve({
            ok: true, status: 200,
            text: function () {
              return Promise.resolve(JSON.stringify({
                fields: { appearance: '银发，冷淡气质（AI 润色）', hair: '银白长发（AI 润色）' },
                notes: '补足锚点',
              }))
            },
          })
        }
        if (target.indexOf('/versions/v1') >= 0) {
          var snap = {
            hair: '黑色短发',
            refs: [{ id: 'old', label: '旧头像', refRole: '参考图', origin: 'upload', file: 'old.png', primary: true }],
            consistency: { status: 'failed', score: 70, results: [] },
          }
          return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify({ snapshot: snap })) } })
        }
        return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify({ items: [], roles: [] })) } })
      }
      var role = {
        id: 'r-narrow', name: '窄屏角色', status: '可用', favorite: false,
        locks: ['face', 'hair'],
        refs: [{ id: 'up', label: '原始头像', refRole: '参考图', origin: 'upload', file: 'up.png', primary: true }],
        versions: [
          { version: 'v1', note: '初始', time: '2026-12-27T00:00:00Z' },
          { version: 'v2', note: '当前', time: '2026-12-28T00:00:00Z' },
        ],
        consistency: { status: 'passed', score: 80, version: 'v2', results: [] },
        appearance: '银发', face: '鹅蛋脸', hair: '银白长发', eyes: '', body: '', signature: '',
        defaultOutfit: '', defaultOutfitId: '', persona: '', tags: '', aliases: '',
        fixed: '', negative: '', hairVariants: '', situational: '', createdAt: '', updatedAt: '',
      }
      var mounted = mountTest('RoleWorkspace', {
        roles: [role], rolesTotal: 1, roleAssist: { available: true, model: 'mock', visionAvailable: false, visionReason: '' }, presets: [], providerLabel: 'mock', toast: function () {},
      }, document.body, { skipEffects: true })
      try {
        var card = mounted.query('[role="button"][aria-label="角色 窄屏角色"]')
        if (card) mounted.click(card)
        var params = mounted.query('.iwb-role-parameters')
        var editBtn = params ? findButton(params, '编辑') : null
        if (editBtn) mounted.click(editBtn)
        var refineBtn = mounted.query('button[aria-label="润色角色设定"]')
        if (refineBtn) mounted.click(refineBtn)
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        var assistPreview = mounted.query('.iwb-role-assist-preview')
        var assistCompare = assistPreview ? assistPreview.querySelector('.iwb-role-assist-preview-compare') : null
        var assistStyle = assistCompare ? getComputedStyle(assistCompare) : null
        var assistApplyBtn = assistPreview ? findButton(assistPreview, '应用所选') : null
        var assistReady = !!assistPreview && mounted.queryAll('.iwb-role-assist-preview-row').length === 2
        var assistCompareColumns = assistStyle ? assistStyle.gridTemplateColumns.split(' ').filter(Boolean).length : 0
        var assistNoOverflow = assistPreview ? assistPreview.scrollWidth <= assistPreview.clientWidth + 1 : false
        var assistApplyVisible = !!assistApplyBtn && assistApplyBtn.getBoundingClientRect().width > 0
        var assistFixedHairCheck = assistPreview ? assistPreview.querySelector('input[aria-label="应用建议：发型 / 发色"]') : null
        var assistFixedDisabled = !!assistFixedHairCheck && assistFixedHairCheck.disabled === true && assistFixedHairCheck.checked === false
        if (assistPreview) {
          var assistCancelBtn = assistPreview.querySelector('button[aria-label="取消角色设定润色预览"]')
          if (assistCancelBtn) mounted.click(assistCancelBtn)
        }
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        var toolbar = mounted.query('.iwb-role-field-toolbar')
        var actions = toolbar ? toolbar.querySelector('.iwb-role-field-toolbar-actions') : null
        var tr = toolbar ? toolbar.getBoundingClientRect() : null
        var ar = actions ? actions.getBoundingClientRect() : null
        var toolbarNoOverflow = toolbar ? toolbar.scrollWidth <= toolbar.clientWidth + 1 : false
        var actionsWrapped = !!(tr && ar && ar.width > 0 && ar.top >= tr.top)
        var versionsTab = mounted.queryAll('[role="tab"]').find(function (tab) { return String(tab.textContent || '').indexOf('资产与版本') >= 0 })
        if (versionsTab) mounted.click(versionsTab)
        var v1 = mounted.queryAll('.iwb-version-item').find(function (item) { return String(item.textContent || '').indexOf('v1') >= 0 })
        if (v1) mounted.click(v1)
        await new Promise(function (resolve) { setTimeout(resolve, 30) })
        var diffRow = mounted.query('.iwb-version-diff-row')
        var layout = mounted.query('.iwb-role-layout')
        return {
          ready: !!toolbar && !!diffRow && !!layout,
          viewportWidth: window.innerWidth,
          toolbarNoOverflow: toolbarNoOverflow,
          actionsWrapped: actionsWrapped,
          assistReady: assistReady,
          assistCompareColumns: assistCompareColumns,
          assistNoOverflow: assistNoOverflow,
          assistApplyVisible: assistApplyVisible,
          assistFixedDisabled: assistFixedDisabled,
          diffColumns: diffRow ? getComputedStyle(diffRow).gridTemplateColumns.split(' ').length : 0,
          pageOverflow: layout ? layout.scrollWidth <= layout.clientWidth + 1 : false,
        }
      } finally {
        mounted.unmount()
        window.fetch = originalFetch
      }
    },

    promptPolishLayout: async function () {
      var mounted = mountTest('PromptPanel', {
        quickStart: true,
        modeDef: { id: 'free', promptLabel: '画面描述', showStyles: false, requirement: '' },
        prompt: '雨后的街角书店', setPrompt: function () {},
        style: '', setStyle: function () {}, aspect: '3:4', setAspect: function () {},
        resolution: '1K', setResolution: function () {}, count: 1, setCount: function () {},
        transparent: false, setTransparent: function () {},
        promptAssist: { available: true, model: 'mock-model' },
        onPolishPrompt: function () { return Promise.resolve({ prompt: '建议', notes: '' }) },
        revealPane: function () {}, hasKey: true,
      }, document.body, { skipEffects: true })
      try {
        var ai = findButton(mounted.container, 'AI 润色')
        if (ai) mounted.click(ai)
        await new Promise(function (resolve) { setTimeout(resolve, 20) })
        var panel = mounted.query('.iwb-inline-polish')
        if (!panel) return { ready: false, viewportWidth: window.innerWidth }
        var compare = mounted.query('.iwb-inline-polish-compare')
        var style = compare ? getComputedStyle(compare) : null
        var rect = panel.getBoundingClientRect()
        var closeBtn = findButton(panel, '取消')
        return {
          ready: true,
          viewportWidth: window.innerWidth,
          noOverflow: panel.scrollWidth <= panel.clientWidth + 1,
          compareColumns: style ? style.gridTemplateColumns.split(' ').filter(Boolean).length : 0,
          panelVisible: rect.width > 0 && rect.height > 0,
          closeVisible: !!closeBtn && closeBtn.getBoundingClientRect().width > 0,
        }
      } finally {
        mounted.unmount()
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
    check('__test 导出 19 个组件', sameList(boot.testKeys, EXPECTED_TEST_KEYS), JSON.stringify(boot.testKeys))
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

    await setViewport(640, 900)
    const shotNarrow = await evaluate('window.__smoke__.shotLayout()')
    check('640px 视口宽度生效', shotNarrow.ready && shotNarrow.viewportWidth === 640, JSON.stringify(shotNarrow))
    check('640px 分镜摘要换行且详情开关可见、不溢出',
      shotNarrow.flexWrap === 'wrap' && shotNarrow.actionsBelow && shotNarrow.actionsFullWidth &&
        shotNarrow.noOverflow && shotNarrow.toggleVisible, JSON.stringify(shotNarrow))
    const roleNarrow = await evaluate('window.__smoke__.roleLayout()')
    check('640px 角色字段工具栏换行、版本差异单列堆叠且不溢出',
      roleNarrow.ready && roleNarrow.viewportWidth === 640 && roleNarrow.toolbarNoOverflow &&
        roleNarrow.actionsWrapped && roleNarrow.diffColumns === 3 && roleNarrow.pageOverflow,
      JSON.stringify(roleNarrow))
    check('640px 多字段角色润色预览逐字段单列对照、固定字段不可勾选且按钮可见不溢出',
      roleNarrow.assistReady && roleNarrow.assistCompareColumns === 1 &&
        roleNarrow.assistNoOverflow && roleNarrow.assistApplyVisible && roleNarrow.assistFixedDisabled,
      JSON.stringify(roleNarrow))
    const promptNarrow = await evaluate('window.__smoke__.promptPolishLayout()')
    check('640px 画面描述润色面板单列对比、按钮可见且不溢出',
      promptNarrow.ready && promptNarrow.viewportWidth === 640 && promptNarrow.noOverflow &&
        promptNarrow.compareColumns === 1 && promptNarrow.panelVisible && promptNarrow.closeVisible,
      JSON.stringify(promptNarrow))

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
