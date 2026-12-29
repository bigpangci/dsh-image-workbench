// 客户端渲染回归测试：真实调用已构建 bundle 的组件函数体，捕获渲染期同步抛错。
// 与 boot-smoke（只验证装载/注册）互补——白屏类 ReferenceError 只会在渲染时暴露。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUNDLE = path.join(ROOT, 'lib', 'client.js')

function makeFakeReact(options = {}) {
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
  R.Fragment = function Fragment(props) { return props.children }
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
  R.useEffect = function (fn) { if (options.runEffects && typeof fn === 'function') fn() }
  R.useLayoutEffect = R.useEffect
  R.useContext = function () { return null }
  R.useId = function () { return 'render-test-id' }
  R.useSyncExternalStore = function (subscribe, getSnapshot) { return getSnapshot ? getSnapshot() : undefined }
  R.startTransition = function (fn) { fn() }
  R.useTransition = function () { return [false, function (fn) { fn() }] }
  R.useDeferredValue = function (v) { return v }
  R.version = '0.0.0-render-test'
  return R
}

function loadBundle(code = readFileSync(BUNDLE, 'utf8'), options = {}) {
  const noop = function () {}
  const fakeReact = options.react || makeFakeReact(options)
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

test('素材及历史刷新取消旧请求，迟到响应和卸载后的请求不能写回', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: path.join(ROOT, 'src/client/workbench'),
      contents: "export { useWorkbenchHistory } from './useWorkbenchHistory.js'\nexport { useWorkbenchLibrary } from './useWorkbenchLibrary.js'",
    },
    write: false, bundle: true, format: 'cjs', external: ['react'],
  })
  const react = makeFakeReact()
  const cleanups = []
  const writes = []
  react.useEffect = (effect) => {
    const cleanup = effect()
    if (cleanup) cleanups.push(cleanup)
  }
  react.useState = (value) => [value, (next) => writes.push(next)]
  const requests = []
  const sandbox = {
    module: { exports: {} }, require: () => react, AbortController,
    fetch: (url, options) => new Promise((resolve) => {
      requests.push({
        signal: options.signal,
        finish: (id) => resolve({ ok: true, text: async () => JSON.stringify({ items: [{ id, category: 'scenes' }] }) }),
      })
    }),
  }
  vm.runInNewContext(outputFiles[0].text, sandbox)
  const { useWorkbenchHistory, useWorkbenchLibrary } = sandbox.module.exports
  const history = useWorkbenchHistory(assert.fail, 'create')
  const library = useWorkbenchLibrary(assert.fail)
  for (const refresh of [history.refreshHistory, history.refreshRecentHistory, library.refreshLibrary]) {
    requests.length = 0
    const old = refresh()
    const fresh = refresh()
    assert.equal(requests[0].signal.aborted, true)
    requests[1].finish('fresh')
    await fresh
    assert.match(JSON.stringify(writes), /fresh/)
    writes.length = 0
    requests[0].finish('old')
    await old
    assert.equal(writes.length, 0)
  }
  requests.length = 0
  const loading = [history.refreshHistory(), library.refreshLibrary()]
  cleanups.forEach((cleanup) => cleanup())
  writes.length = 0
  for (const request of requests) {
    assert.equal(request.signal.aborted, true)
    request.finish('late')
  }
  await Promise.all(loading)
  assert.equal(writes.length, 0)
})

test('素材库、对比、评图、任务和生成确认可渲染，超限未授权时禁止提交', async () => {
  // 单独打包二级界面，不增加正式插件的导出。
  const { outputFiles } = await build({
    stdin: {
      resolveDir: path.join(ROOT, 'src/client'),
      contents: `
        import { AssetLibraryWorkspace } from './workbench/AssetLibraryWorkspace.js'
        import { CompareModal, TaskCenterModal } from './workbench/HistoryModals.js'
        import { ContinueEditModal } from './modals/ContinueEditModal.js'
        import { GenerateConfirmModal } from './modals/GenerateConfirmModal.js'
        import { ImageReviewModal } from './modals/ImageReviewModal.js'
        import { ImageGenRow, WorkbenchToolRow } from './workbench/Tools.js'
        import { SlotGrid } from './workbench/SlotGrid.js'
        import { ProjectExportModal } from './workbench/ProjectExportModal.js'
        import { ProjectReviewView } from './workbench/ProjectReviewView.js'
        import { ProjectFinalGallery } from './workbench/ProjectFinalGallery.js'
        import { ProjectShotBoard } from './workbench/ProjectShotBoard.js'
        import { ProjectShotCandidates } from './workbench/ProjectShotCandidates.js'
        import { ProjectStoryViewer } from './workbench/ProjectStoryViewer.js'
        import { ProjectWorkspace } from './workbench/ProjectWorkspace.js'
        import { MatrixModal } from './workbench/MatrixModal.js'
        import { RoleWordcardModal } from './roles/RoleWordcardModal.js'
        import { InlinePolishPanel, inlinePolishStale, appendInlineSuggestion } from './shared/inline-polish.js'
        import { RoleAssistPreviewPanel, roleAssistSnapshotFields, buildRoleAssistPreviewFields, roleAssistFieldState, collectRoleAssistApply, defaultRoleAssistSelection } from './shared/role-assist-preview.js'
        import { roleFieldIsFixed, roleAllLockableFieldsFixed } from './roles/role-model.js'
        import { renderFieldToolbar, renderChangeChipsEditor } from './workbench/RoleWorkspaceFormViews.js'
        import { renderVersionsNode } from './workbench/RoleWorkspaceViews.js'
        import { createWorkbenchHistoryActions } from './workbench/WorkbenchHistoryActions.js'
        export function apply() {}
        export const __test = { AssetLibraryWorkspace, CompareModal, TaskCenterModal, GenerateConfirmModal, ImageReviewModal, ImageGenRow, WorkbenchToolRow, SlotGrid, ProjectExportModal, ProjectReviewView, ProjectFinalGallery, ProjectShotBoard, ProjectShotCandidates, ProjectStoryViewer, ProjectWorkspace, MatrixModal, RoleWordcardModal, ContinueEditModal, createWorkbenchHistoryActions, InlinePolishPanel, inlinePolishStale, appendInlineSuggestion, RoleAssistPreviewPanel, roleAssistSnapshotFields, buildRoleAssistPreviewFields, roleAssistFieldState, collectRoleAssistApply, defaultRoleAssistSelection, roleFieldIsFixed, roleAllLockableFieldsFixed, renderFieldToolbar, renderChangeChipsEditor, renderVersionsNode }
      `,
    },
    write: false, bundle: true, format: 'cjs', external: ['react'],
    banner: { js: 'window.__ModuleLoader__.load({ factory(require) { const module = { exports: {} }' },
    footer: { js: 'return module.exports } })' },
  })
  const { test: ui } = loadBundle(outputFiles[0].text)
  const a = { id: 'h1', prompt: '清晨', files: ['a.png'], aspect: '1:1', status: 'done' }
  const b = { ...a, id: 'h2', aspect: '4:3' }
  ui.AssetLibraryWorkspace({ selectionContext: { slots: {}, modeDef: { slots: ['scene'] }, maxRefs: 3 } })
  assert.match(JSON.stringify(ui.CompareModal({ a, b })), /滑动对比/)
  assert.match(JSON.stringify(ui.ImageReviewModal({ state: { record: a, result: { suggestions: ['调整光线'] } } })), /调整光线/)
  const jobs = [{ id: 'j', kind: 'generate', status: 'failed', failed: 1, count: 1, items: [{ status: 'failed', historyId: 'h3' }] }]
  assert.match(JSON.stringify(ui.TaskCenterModal({ jobs, open: true, onRetry() {} })), /预览重试第 1 张/)

  const mixedJob = {
    id: 'mixed', kind: 'generate', status: 'done', stage: '完成（2 张成功，1 张失败，1 张已取消）',
    count: 4, completed: 2, failed: 1, cancelled: 1, sessionId: 'sess-other',
    items: [{ status: 'done', historyId: 'a' }, { status: 'done', historyId: 'b' }, { status: 'cancelled' }, { status: 'failed', historyId: 'c' }],
  }
  const mixedTree = ui.TaskCenterModal({
    jobs: [mixedJob], history: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], open: true, focusJobId: 'mixed', onRetry() {},
  })
  const mixedText = JSON.stringify(mixedTree)
  assert.match(mixedText, /部分完成/)
  assert.match(mixedText, /已完成 4 \/ 4 张/)
  assert.match(mixedText, /iwb-task-row active/)
  assert.equal(mixedText.split('预览重试第 4 张').length - 1, 1)
  assert.doesNotMatch(mixedText, /预览重试第 1 张|预览重试第 2 张/)

  const toolCard = ui.WorkbenchToolRow({
    phase: 'result',
    block: { meta: { ok: true, jobId: 'job-1234567890', jobStatus: 'done', workbenchTool: 'role_manage', action: 'generate' } },
  })
  assert.match(JSON.stringify(toolCard), /已完成/)
  assert.doesNotMatch(JSON.stringify(toolCard), /· done/)
  const projectShotsCard = ui.WorkbenchToolRow({
    phase: 'result',
    block: { meta: { ok: true, jobId: 'job-proj-123456', jobStatus: 'done', workbenchTool: 'generate_project_shots', action: 'generate_project_shots', count: 3 } },
  })
  assert.match(JSON.stringify(projectShotsCard), /项目镜头批量生成完成/)
  assert.match(JSON.stringify(projectShotsCard), /3 项/)
  const cancelledCard = ui.ImageGenRow({ phase: 'result', block: { meta: { ok: false, jobStatus: 'cancelled', message: '已取消' } } })
  assert.match(JSON.stringify(cancelledCard), /图片生成已取消/)

  const reuseRecordExample = {
    id: 'hist-continue', prompt: '窗边少女', files: ['a.png'], aspect: '3:4', resolution: '1K',
    presetId: 'preset-a', presetName: '预设 A', projectId: 'proj-1',
  }
  let continueConfirmed = 0
  const continueTree = ui.ContinueEditModal({
    request: {
      kind: 'edit', record: reuseRecordExample, projectName: '项目甲',
      draft: { modeLabel: '局部修改', prompt: '当前草稿内容', refCount: 2, projectName: '当前项目', aspect: '1:1', resolution: '2K', style: 'film' },
    },
    presets: [{ id: 'preset-a', name: '预设 A', model: 'm' }],
    activePresetId: 'preset-a',
    onConfirm: function (presetId) { continueConfirmed = presetId },
  })
  const continueText = JSON.stringify(continueTree)
  assert.match(continueText, /窗边少女/)
  assert.match(continueText, /项目甲/)
  assert.match(continueText, /将被覆盖的当前草稿/)
  assert.match(continueText, /当前草稿内容/)
  assert.match(continueText, /2 张/)
  const continueButtons = []
  function collectContinue(node) {
    if (Array.isArray(node)) return node.forEach(collectContinue)
    if (node?.type === 'button') continueButtons.push(node.props)
    if (node?.props) collectContinue(node.props.children)
  }
  collectContinue(continueTree)
  assert.equal(continueButtons.at(-1).disabled, false)
  continueButtons.at(-1).onClick()
  assert.equal(continueConfirmed, 'preset-a')

  const missingTree = ui.ContinueEditModal({
    request: { kind: 'params', record: { ...reuseRecordExample, presetId: 'preset-gone', presetName: '已删除预设' }, draft: {} },
    presets: [{ id: 'preset-b', name: '预设 B', model: 'm' }],
    activePresetId: 'preset-b',
  })
  assert.match(JSON.stringify(missingTree), /原模型预设已不存在/)
  const missingButtons = []
  function collectMissing(node) {
    if (Array.isArray(node)) return node.forEach(collectMissing)
    if (node?.type === 'button') missingButtons.push(node.props)
    if (node?.props) collectMissing(node.props.children)
  }
  collectMissing(missingTree)
  assert.equal(missingButtons.at(-1).disabled, true)

  const calls = []
  const noop = function () {}
  const actions = ui.createWorkbenchHistoryActions({
    activeSessionId: 's', aspects: ['1:1'], drafts: {}, editKind: 'free', effectiveMode: 'free',
    findModeDef: function () { return { prompt: '' } }, historyFavOnly: false, job: null, mode: 'free', modes: [],
    options: { supportsTransparent: false }, presets: [{ id: 'preset-b', name: '预设 B' }], prompt: '当前', resolutions: ['1K'],
    setAspect: noop, setDrafts: noop, setEditKind: noop, setHistory: noop, setHistoryView: noop, setJob: noop, setMode: noop,
    setModelPresetId: function (id) { calls.push(['preset', id]) }, setPrompt: noop, setRequirementEdits: noop, setResolution: noop,
    setActiveShotId: noop, setSlots: noop, setStyle: noop, setStyleDrafts: noop, setTargetSlot: noop, setTransparent: noop,
    setWorkspace: noop, showToast: function (message) { calls.push(['toast', message]) }, style: '', styleDrafts: {},
  })
  assert.equal(actions.reuseRecord(reuseRecordExample), false)
  assert.equal(actions.reuseParams({ id: 'h2', mode: 'free', prompt: 'x', presetId: 'preset-gone' }), false)
  assert.ok(calls.some(function (c) { return c[0] === 'toast' && /原模型预设已不存在/.test(c[1]) }))
  calls.length = 0
  assert.equal(actions.reuseParams({ id: 'h3', mode: 'free', prompt: 'x', presetId: 'preset-gone' }, { presetId: 'preset-b' }), true)
  assert.deepEqual(calls.find(function (c) { return c[0] === 'preset' }), ['preset', 'preset-b'])

  const roleForGrid = { id: 'role-1', name: '角色甲', refs: [{ id: 'r1', label: '头像', refRole: '头像' }, { id: 'r2', label: '全身', refRole: '全身' }] }
  const gridProps = {
    modeDef: { slots: ['character'], required: ['character'] },
    slots: {
      character: [
        { uid: 'u1', type: 'role', roleId: 'role-1', roleName: '角色甲', refId: 'r1', label: '头像' },
        { uid: 'u2', type: 'role', roleId: 'role-1', roleName: '角色甲', refId: 'r2', label: '全身' },
      ],
    },
    roles: [roleForGrid],
    roleOverrides: { 'role-1': { mode: 'replace', hair: '黑色短发', outfit: '白色衬衫', accessory: '无配饰', refIds: ['r1'] } },
    onRoleOverridesChange: function () {},
    maxRefs: 10,
    refCount: 2,
  }
  const gridTree = ui.SlotGrid(gridProps)
  const gridText = JSON.stringify(gridTree)
  assert.match(gridText, /角色本次设置/)
  assert.match(gridText, /本次替换/)
  assert.match(gridText, /黑色短发/)
  assert.match(gridText, /实际发送 1 张：头像/)
  assert.match(gridText, /不发送旧服装配饰设定/)
  const staleGrid = ui.SlotGrid({
    ...gridProps, roleOverrides: { 'role-1': { mode: 'replace', refIds: ['removed'] } },
  })
  assert.match(JSON.stringify(staleGrid), /请重新勾选至少一张/)
  assert.doesNotMatch(JSON.stringify(staleGrid), /实际发送/)

  let exportDownloaded = 0
  const exportTree = ui.ProjectExportModal({
    selected: { id: 'p1', name: '导出项目' },
    options: { includeAssets: true, includeRoles: true, includeFinals: false },
    preview: {
      counts: { shots: 2, fixedRefs: 1, libraryAssets: 1, libraryFiles: 2, uploads: 1, roles: 1, finals: 0, outputFiles: 1, totalBytes: 4096 },
      missing: ['缺少一张参考图', '缺少一个上传文件'],
    },
    onDownload: function () { exportDownloaded++ },
  })
  const exportText = JSON.stringify(exportTree)
  assert.match(exportText, /导出项目 · 导出项目/)
  assert.match(exportText, /镜头 2/)
  assert.match(exportText, /导出提示（2）/)
  assert.match(exportText, /预计体积 4\.0 KB/)
  const exportButtons = []
  function collectExport(node) {
    if (Array.isArray(node)) return node.forEach(collectExport)
    if (node?.type === 'button') exportButtons.push(node.props)
    if (node?.props) collectExport(node.props.children)
  }
  collectExport(exportTree)
  exportButtons.at(-1).onClick()
  assert.equal(exportDownloaded, 1)

  let openedFinal = ''
  const reviewTree = ui.ProjectReviewView({
    open: true,
    projectId: 'p1',
    projectName: '审片项目',
    shots: [
      { id: 's1', title: '镜头一', status: 'done', finalHistoryId: 'h1', historyId: 'h1' },
      { id: 's2', title: '镜头二', status: 'done', historyId: 'h2' },
    ],
    records: { h1: { id: 'h1', review: { overall: 90 } }, h2: { id: 'h2', review: { overall: 50 } } },
    onClose: function () {},
    onSetFinal: function () { return true },
    onOpenImage: function (path) { openedFinal = path },
  })
  const reviewText = JSON.stringify(reviewTree)
  assert.match(reviewText, /连续审片 · 审片项目/)
  assert.match(reviewText, /仅未定稿/)
  assert.match(reviewText, /仅异常/)
  assert.match(reviewText, /镜头二/)
  assert.match(reviewText, /异常：评图 50 分/)
  assert.match(reviewText, /定稿并下一镜/)
  assert.match(reviewText, /上一已定稿/)
  const reviewButtons = []
  function collectReview(node) {
    if (Array.isArray(node)) return node.forEach(collectReview)
    if (node?.type === 'button') reviewButtons.push(node.props)
    if (node?.props) collectReview(node.props.children)
  }
  collectReview(reviewTree)
  reviewButtons.find((button) => button.title === '查看定稿大图').onClick()
  assert.match(openedFinal, /h=h1&i=0/)
  let repairId = ''
  const missingReview = ui.ProjectReviewView({
    open: true, projectId: 'p1',
    shots: [{ id: 'lost', title: '缺图镜头', status: 'done', historyId: 'deleted' }],
    records: {}, onRepair: (id) => { repairId = id },
  })
  assert.doesNotMatch(JSON.stringify(missingReview), /定稿并下一镜/)
  collectReview(missingReview)
  reviewButtons.find((button) => button.children.includes('去分镜修复')).onClick()
  assert.equal(repairId, 'lost')

  const workspaceTree = ui.ProjectWorkspace({
    projects: [{
      id: 'p1', name: '渲染测试项目', type: 'film', brief: '测试', characterIds: [], styleKeywords: '', refs: [],
      shots: [{ id: 's1', title: '镜头一', status: 'done', historyId: 'h1', candidateHistoryIds: ['h1'], prompt: '雨夜', mode: 'free' }],
    }],
    activeId: 'p1', roles: [], presets: [], aspects: ['16:9'], resolutions: ['1K'],
  })
  const workspaceText = JSON.stringify(workspaceTree)
  assert.match(workspaceText, /渲染测试项目/)
  assert.doesNotMatch(workspaceText, /AI 生成设定与分镜/)
  assert.match(workspaceText, /导出 Brief 文档/)
  assert.equal((workspaceText.match(/导演模式/g) || []).length, 1)

  const finalWorkspaceTree = ui.ProjectWorkspace({
    projects: [{
      id: 'p1', name: '定稿渲染项目', type: 'film', brief: '测试', characterIds: [], styleKeywords: '', refs: [],
      shots: [{ id: 's1', title: '镜头一', status: 'done', finalHistoryId: 'h1', candidateHistoryIds: ['h1'], prompt: '雨夜', mode: 'free' }],
    }],
    activeId: 'p1', roles: [], presets: [], aspects: ['16:9'], resolutions: ['1K'],
  })
  const finalWorkspaceText = JSON.stringify(finalWorkspaceTree)
  assert.match(finalWorkspaceText, /定稿管理/)
  assert.match(finalWorkspaceText, /一页一镜/)
  assert.match(finalWorkspaceText, /按顺序导出/)

  const presetWorkspaceTree = ui.ProjectWorkspace({
    projects: [{
      id: 'p1', name: '模型渲染项目', type: 'film', brief: '测试', characterIds: [], styleKeywords: '', refs: [],
      defaultPresetId: 'preset-50', shots: [{ id: 's1', title: '镜头一', status: 'todo' }],
    }],
    activeId: 'p1', roles: [],
    presets: [{ id: 'preset-50', name: 'Seedream 5.0-flash', model: 'doubao-seedream-5-0-flash-260915' }],
    aspects: ['16:9'], resolutions: ['1K'],
  })
  const presetWorkspaceText = JSON.stringify(presetWorkspaceTree)
  assert.match(presetWorkspaceText, /模型渲染项目/)
  assert.match(presetWorkspaceText, /Seedream 5\.0-flash/)
  assert.doesNotMatch(presetWorkspaceText, /doubao-seedream-5-0-flash-260915/)

  let finalExportCount = 0
  const finalTree = ui.ProjectFinalGallery({
    finalizedShots: [{ id: 's1', title: '定稿镜头', finalHistoryId: 'h1', updatedAt: '2026-12-23T10:00:00Z' }],
    shots: [{ id: 's1', title: '定稿镜头' }],
    records: { h1: { id: 'h1', prompt: '最终画面', review: { overall: 92 } } },
    finalGalleryItems: [{ path: 'h1.png' }],
    stageCounts: { review: 1 },
    onExport: function () { finalExportCount++ },
  })
  const finalText = JSON.stringify(finalTree)
  assert.match(finalText, /定稿管理/)
  assert.match(finalText, /定稿镜头/)
  assert.match(finalText, /评图 92 分/)
  assert.match(finalText, /取消定稿/)
  assert.match(finalText, /一页一镜/)
  assert.match(finalText, /按顺序导出/)
  const finalButtons = []
  function collectFinal(node) {
    if (Array.isArray(node)) return node.forEach(collectFinal)
    if (node?.type === 'button') finalButtons.push(node.props)
    if (node?.props) collectFinal(node.props.children)
  }
  collectFinal(finalTree)
  const exportFinalBtn = finalButtons.find(function (p) { return JSON.stringify(p.children || '').includes('导出定稿清单') })
  assert.ok(exportFinalBtn)
  exportFinalBtn.onClick()
  assert.equal(finalExportCount, 1)

  assert.equal(ui.ProjectStoryViewer({ open: false, items: [] }), null)
  const storyTree = ui.ProjectStoryViewer({
    open: true,
    projectName: '渲染测试项目',
    includeUnfinalized: true,
    initialIndex: 1,
    items: [
      { shotId: 's1', title: '定稿一', historyId: 'h1', unfinalized: false },
      { shotId: 's2', title: '未定稿二', historyId: 'h2', unfinalized: true },
    ],
    records: { h1: { id: 'h1', review: { overall: 88 } }, h2: { id: 'h2' } },
    onClose: function () {},
  })
  const storyText = JSON.stringify(storyTree)
  assert.match(storyText, /一页一镜 · 渲染测试项目/)
  assert.match(storyText, /2 \/ 2/)
  assert.match(storyText, /未定稿二/)
  assert.match(storyText, /评图 88 分|未定稿/)
  assert.match(storyText, /上一张/)
  assert.match(storyText, /下一张/)
  const emptyStoryText = JSON.stringify(ui.ProjectStoryViewer({ open: true, items: [] }))
  assert.match(emptyStoryText, /还没有定稿镜头，定稿后会出现在这里/)
  assert.match(emptyStoryText, /含未定稿/)

  const wordcardText = JSON.stringify(ui.RoleWordcardModal({
    fieldKey: 'hair', fieldLabel: '发型', value: '黑长直', maxLen: 2000,
    onApply: function () {}, onClose: function () {},
  }))
  assert.match(wordcardText, /词卡 · 发型/)
  assert.match(wordcardText, /3 \/ 2000 字，还可输入 1997 字/)
  assert.match(wordcardText, /只写入字段文本；保存角色设定后才会生效/)
  assert.match(wordcardText, /完成/)

  const toolbarCalls = []
  const toolbarTree = ui.renderFieldToolbar({
    activeRoleField: 'hair',
    draft: { face: '鹅蛋脸', hair: '银白长发', locks: ['face', 'hair'] },
    assistInfo: { available: true },
    creating: false,
    selectedRole: { status: '可用' },
    openWordcard: function () {},
    openFieldPolish: function (kind, key, label) { toolbarCalls.push(['open', kind, key, label]) },
    fieldAssistBusy: '',
  }, [
    { key: 'face', lockKey: 'face', label: '脸型 / 五官', hint: '脸部轮廓' },
    { key: 'hair', lockKey: 'hair', label: '发型 / 发色', hint: '长度、发色' },
  ])
  const toolbarText = JSON.stringify(toolbarTree)
  assert.match(toolbarText, /当前字段/)
  assert.match(toolbarText, /发型 \/ 发色/)
  assert.match(toolbarText, /打开词卡：发型 \/ 发色/)
  assert.match(toolbarText, /AI 润色：发型 \/ 发色/)
  const toolbarButtons = []
  function collectToolbar(node) {
    if (Array.isArray(node)) return node.forEach(collectToolbar)
    if (node?.type === 'button') toolbarButtons.push(node.props)
    if (node?.props) collectToolbar(node.props.children)
  }
  collectToolbar(toolbarTree)
  toolbarButtons.find((p) => p['aria-label'] === 'AI 润色：发型 / 发色').onClick()
  assert.deepEqual(toolbarCalls, [['open', 'field', 'hair', '发型 / 发色']])

  const polishApplyCalls = []
  const readyPolishSession = {
    targetKey: 'field:hair', targetLabel: '发型 / 发色', contextKey: 'role-1',
    baseValue: '银白长发', status: 'ready', actionKey: 'optimize', actionLabel: '优化润色',
    suggestion: '银白长发，齐肩直发带薄刘海', notes: '补足长度与刘海', error: '',
  }
  const toolbarPanelTree = ui.renderFieldToolbar({
    activeRoleField: 'hair',
    draft: { face: '鹅蛋脸', hair: '银白长发', locks: ['face'] },
    assistInfo: { available: true },
    creating: false,
    selectedRole: { id: 'role-1', status: '可用' },
    fieldPolishSession: readyPolishSession,
    fieldPolishContextKey: 'role-1',
    openWordcard: function () {},
    openFieldPolish: function () {},
    runFieldPolish: function () {},
    applyFieldPolish: function (mode, params) { polishApplyCalls.push([mode, params]) },
    cancelFieldPolish: function () {},
    fieldAssistBusy: '',
  }, [
    { key: 'face', lockKey: 'face', label: '脸型 / 五官', hint: '脸部轮廓' },
    { key: 'hair', lockKey: 'hair', label: '发型 / 发色', hint: '长度、发色' },
  ])
  const toolbarPanelText = JSON.stringify(toolbarPanelTree)
  assert.match(toolbarPanelText, /AI 润色 · 发型 \/ 发色/)
  assert.match(toolbarPanelText, /原文（生成时）/)
  assert.match(toolbarPanelText, /银白长发，齐肩直发带薄刘海/)
  assert.match(toolbarPanelText, /替换原文/)
  assert.match(toolbarPanelText, /插入到末尾/)
  const toolbarPanelButtons = []
  function collectToolbarPanel(node) {
    if (Array.isArray(node)) return node.forEach(collectToolbarPanel)
    if (node?.type === 'button') toolbarPanelButtons.push(node.props)
    if (node?.props) collectToolbarPanel(node.props.children)
  }
  collectToolbarPanel(toolbarPanelTree)
  toolbarPanelButtons.find((p) => JSON.stringify(p.children).includes('替换原文')).onClick()
  assert.equal(JSON.stringify(polishApplyCalls), JSON.stringify([['replace', { allowStale: false }]]))

  const stalePolishTree = ui.InlinePolishPanel({
    session: readyPolishSession,
    currentValue: '银白长发（已改）',
    available: true,
    onGenerate: function () {},
    onCancel: function () {},
    onApply: function (mode, params) { polishApplyCalls.push([mode, params]) },
  })
  const stalePolishText = JSON.stringify(stalePolishTree)
  assert.match(stalePolishText, /原文已修改/)
  assert.match(stalePolishText, /仍要替换当前内容/)
  const staleButtons = []
  function collectStale(node) {
    if (Array.isArray(node)) return node.forEach(collectStale)
    if (node?.type === 'button') staleButtons.push(node.props)
    if (node?.props) collectStale(node.props.children)
  }
  collectStale(stalePolishTree)
  assert.equal(staleButtons.some((p) => JSON.stringify(p.children).includes('替换原文')), false)
  staleButtons.find((p) => JSON.stringify(p.children).includes('仍要替换当前内容')).onClick()
  assert.equal(JSON.stringify(polishApplyCalls.at(-1)), JSON.stringify(['replace', { allowStale: true }]))

  const changeApplyCalls = []
  const changeTree = ui.renderChangeChipsEditor({
    actionBusy: '', assistInfo: { available: true }, creating: false, saving: false,
    selectedRole: { id: 'role-1', status: '可用' },
    draft: { locks: [] },
    elementEdits: { hair: { enabled: true, value: '齐肩短发' } },
    elementChanges: { hair: '齐肩短发' },
    fieldPolishSession: {
      targetKey: 'change:hair', targetLabel: '发型 / 发色 · 本次修改', contextKey: 'role-1',
      baseValue: '齐肩短发', status: 'ready', actionKey: 'optimize', actionLabel: '优化润色',
      suggestion: '齐肩短发，发尾自然内扣', notes: '', error: '',
    },
    fieldPolishContextKey: 'role-1',
    openFieldPolish: function () {},
    runFieldPolish: function () {},
    applyFieldPolish: function (mode, params) { changeApplyCalls.push([mode, params]) },
    cancelFieldPolish: function () {},
    toggleElementEdit: function () {}, updateElementEdit: function () {},
    clearElementEdits: function () {}, applyElementChanges: function () {},
  })
  const changeText = JSON.stringify(changeTree)
  assert.match(changeText, /AI 润色 · 发型 \/ 发色 · 本次修改/)
  assert.match(changeText, /齐肩短发，发尾自然内扣/)
  const changeButtons = []
  function collectChange(node) {
    if (Array.isArray(node)) return node.forEach(collectChange)
    if (node?.type === 'button') changeButtons.push(node.props)
    if (node?.props) collectChange(node.props.children)
  }
  collectChange(changeTree)
  changeButtons.find((p) => JSON.stringify(p.children).includes('插入到末尾')).onClick()
  assert.equal(JSON.stringify(changeApplyCalls), JSON.stringify([['append', { allowStale: false }]]))
  const fixedChangeTree = ui.renderChangeChipsEditor({
    actionBusy: '', assistInfo: { available: true }, creating: false, saving: false,
    selectedRole: { id: 'role-1', status: '可用' },
    draft: { locks: ['hair'] },
    elementEdits: { hair: { enabled: true, value: '齐肩短发' } },
    elementChanges: { hair: '齐肩短发' },
    fieldPolishSession: {
      targetKey: 'change:hair', targetLabel: '发型 / 发色 · 本次修改', contextKey: 'role-1',
      baseValue: '齐肩短发', status: 'ready', actionKey: 'optimize', actionLabel: '优化润色',
      suggestion: '齐肩短发，发尾自然内扣', notes: '', error: '',
    },
    fieldPolishContextKey: 'role-1',
    openFieldPolish: function () {}, runFieldPolish: function () {},
    applyFieldPolish: function () { changeApplyCalls.push(['fixed-change-apply']) },
    cancelFieldPolish: function () {}, toggleElementEdit: function () {}, updateElementEdit: function () {},
    clearElementEdits: function () {}, applyElementChanges: function () {},
  })
  const fixedChangeText = JSON.stringify(fixedChangeTree)
  assert.match(fixedChangeText, /当前字段已固定：仅展示 AI 建议，不会默认勾选或应用/)
  const fixedChangeButtons = []
  function collectFixedChange(node) {
    if (Array.isArray(node)) return node.forEach(collectFixedChange)
    if (node?.type === 'button') fixedChangeButtons.push(node.props)
    if (node?.props) collectFixedChange(node.props.children)
  }
  collectFixedChange(fixedChangeTree)
  const fixedChangeAppend = fixedChangeButtons.find((p) => JSON.stringify(p.children).includes('插入到末尾'))
  assert.equal(fixedChangeAppend.disabled, true)
  fixedChangeAppend.onClick()
  assert.equal(changeApplyCalls.some((c) => c[0] === 'fixed-change-apply'), false)

  const roleBase = {
    appearance: '银发红瞳', face: '鹅蛋脸', hair: '银白长发', eyes: '红瞳',
    body: '身形纤细', signature: '左耳银色耳坠', defaultOutfit: '白色衬衫', locks: [],
  }
  const roleSnapshot = ui.roleAssistSnapshotFields(Object.assign({ name: '星澜', locks: ['face'] }, roleBase))
  assert.equal(roleSnapshot.hair, '银白长发')
  assert.equal(roleSnapshot.defaultOutfit, '白色衬衫')
  const rolePreviewFields = ui.buildRoleAssistPreviewFields(roleBase, {
    appearance: '银发红瞳，冷淡气质', face: '鹅蛋脸，眼尾微挑', hair: '银白色齐肩直发',
    eyes: '红瞳', body: '', signature: '左耳银色耳坠',
  })
  assert.equal(rolePreviewFields.length, 5)
  assert.equal(rolePreviewFields[0].label, '外观描述')
  assert.equal(rolePreviewFields[2].key, 'hair')
  const rolePreview = {
    requestId: 7, contextKey: 'role-1', roleName: '星澜', scope: 'elements', status: 'ready',
    baseFields: roleBase, fields: rolePreviewFields, notes: '补足锚点', error: '',
  }
  const roleDefaultSelected = ui.defaultRoleAssistSelection(rolePreview, roleBase)
  assert.equal(JSON.stringify(roleDefaultSelected), JSON.stringify({ appearance: true, face: true, hair: true }))
  const staleFaceDraft = Object.assign({}, roleBase, { face: '手动新脸型' })
  const staleBlocked = ui.collectRoleAssistApply(rolePreview, staleFaceDraft, ['appearance', 'face', 'hair'], {})
  assert.equal(JSON.stringify(staleBlocked.updates), JSON.stringify({ appearance: '银发红瞳，冷淡气质', hair: '银白色齐肩直发' }))
  assert.equal(staleBlocked.blocked.length, 1)
  assert.equal(staleBlocked.blocked[0].key, 'face')
  const staleConfirmed = ui.collectRoleAssistApply(rolePreview, staleFaceDraft, ['appearance', 'face', 'hair'], { face: '手动新脸型' })
  assert.equal(staleConfirmed.blocked.length, 0)
  assert.equal(staleConfirmed.updates.face, '鹅蛋脸，眼尾微挑')
  const staleMovedAgain = ui.collectRoleAssistApply(rolePreview, Object.assign({}, roleBase, { face: '又改一次' }), ['face'], { face: '手动新脸型' })
  assert.equal(staleMovedAgain.blocked.length, 1)
  assert.equal(Object.keys(staleMovedAgain.updates).length, 0)
  assert.equal(ui.roleAssistFieldState(rolePreviewFields[3], Object.assign({}, roleBase, { eyes: '蓝瞳' }), {}).stale, true)

  const roleApplyCalls = []
  const rolePreviewTree = ui.RoleAssistPreviewPanel({
    preview: rolePreview,
    draft: roleBase,
    available: true,
    roleLocked: false,
    onApply: function (keys, confirmed) { roleApplyCalls.push(['apply', keys, confirmed]) },
    onCancel: function () { roleApplyCalls.push(['cancel']) },
    onRetry: function () { roleApplyCalls.push(['retry']) },
  })
  const rolePreviewText = JSON.stringify(rolePreviewTree)
  assert.match(rolePreviewText, /润色角色设定 · 目标：星澜/)
  assert.match(rolePreviewText, /不自动写入，不自动保存/)
  assert.match(rolePreviewText, /原文（生成时）/)
  assert.match(rolePreviewText, /AI 建议/)
  assert.match(rolePreviewText, /银发红瞳，冷淡气质/)
  assert.match(rolePreviewText, /已选 3 项/)
  assert.match(rolePreviewText, /AI 说明：补足锚点/)
  const rolePreviewButtons = []
  const rolePreviewInputs = []
  function collectRolePreview(node) {
    if (Array.isArray(node)) return node.forEach(collectRolePreview)
    if (node?.type === 'button') rolePreviewButtons.push(node.props)
    if (node?.type === 'input') rolePreviewInputs.push(node.props)
    if (node?.props) collectRolePreview(node.props.children)
  }
  collectRolePreview(rolePreviewTree)
  assert.equal(rolePreviewInputs.filter((p) => p.type === 'checkbox' && p.checked).length, 3)
  rolePreviewButtons.find((p) => /应用所选/.test(JSON.stringify(p.children)) && p.className.includes('primary')).onClick()
  assert.equal(JSON.stringify(roleApplyCalls[0]), JSON.stringify(['apply', ['appearance', 'face', 'hair'], {}]))

  const staleRoleTree = ui.RoleAssistPreviewPanel({
    preview: rolePreview,
    draft: staleFaceDraft,
    available: true,
    roleLocked: false,
    onApply: function (keys, confirmed) { roleApplyCalls.push(['stale-apply', keys, confirmed]) },
    onCancel: function () {},
    onRetry: function () {},
  })
  const staleRoleText = JSON.stringify(staleRoleTree)
  assert.match(staleRoleText, /原文已变化：当前为「手动新脸型」/)
  assert.match(staleRoleText, /确认覆盖当前原文/)
  const staleRoleButtons = []
  function collectStaleRole(node) {
    if (Array.isArray(node)) return node.forEach(collectStaleRole)
    if (node?.type === 'button') staleRoleButtons.push(node.props)
    if (node?.props) collectStaleRole(node.props.children)
  }
  collectStaleRole(staleRoleTree)
  staleRoleButtons.find((p) => /应用所选/.test(JSON.stringify(p.children)) && p.className.includes('primary')).onClick()
  assert.equal(JSON.stringify(roleApplyCalls.at(-1)), JSON.stringify(['stale-apply', ['appearance', 'hair'], {}]))

  const runningRoleTree = ui.RoleAssistPreviewPanel({
    preview: { requestId: 8, roleName: '星澜', scope: 'elements', status: 'running', fields: [], notes: '', error: '' },
    draft: roleBase, available: true, roleLocked: false,
    onApply: function () {}, onCancel: function () { roleApplyCalls.push(['running-cancel']) }, onRetry: function () {},
  })
  const runningRoleText = JSON.stringify(runningRoleTree)
  assert.match(runningRoleText, /正在生成角色设定润色建议/)
  assert.match(runningRoleText, /不会自动写入或保存草稿/)
  const runningRoleButtons = []
  function collectRunningRole(node) {
    if (Array.isArray(node)) return node.forEach(collectRunningRole)
    if (node?.type === 'button') runningRoleButtons.push(node.props)
    if (node?.props) collectRunningRole(node.props.children)
  }
  collectRunningRole(runningRoleTree)
  runningRoleButtons.find((p) => /取消/.test(JSON.stringify(p.children))).onClick()
  assert.equal(JSON.stringify(roleApplyCalls.at(-1)), JSON.stringify(['running-cancel']))

  const failedRoleTree = ui.RoleAssistPreviewPanel({
    preview: { requestId: 9, roleName: '星澜', scope: 'consistency', status: 'error', fields: [], notes: '', error: '角色 AI 助手失败：模拟错误' },
    draft: roleBase, available: true, roleLocked: false,
    onApply: function () {}, onCancel: function () {}, onRetry: function () { roleApplyCalls.push(['error-retry']) },
  })
  const failedRoleText = JSON.stringify(failedRoleTree)
  assert.match(failedRoleText, /模拟错误/)
  assert.match(failedRoleText, /生成失败不会修改当前草稿/)
  const failedRoleButtons = []
  function collectFailedRole(node) {
    if (Array.isArray(node)) return node.forEach(collectFailedRole)
    if (node?.type === 'button') failedRoleButtons.push(node.props)
    if (node?.props) collectFailedRole(node.props.children)
  }
  collectFailedRole(failedRoleTree)
  failedRoleButtons.find((p) => JSON.stringify(p.children).includes('重试')).onClick()
  assert.equal(JSON.stringify(roleApplyCalls.at(-1)), JSON.stringify(['error-retry']))
  const lockedRoleTree = ui.RoleAssistPreviewPanel({
    preview: rolePreview, draft: roleBase, available: true, roleLocked: true,
    onApply: function () {}, onCancel: function () {}, onRetry: function () {},
  })
  const lockedRoleText = JSON.stringify(lockedRoleTree)
  assert.match(lockedRoleText, /角色已锁定，解锁后才能应用 AI 建议/)
  const lockedRoleButtons = []
  function collectLockedRole(node) {
    if (Array.isArray(node)) return node.forEach(collectLockedRole)
    if (node?.type === 'button') lockedRoleButtons.push(node.props)
    if (node?.props) collectLockedRole(node.props.children)
  }
  collectLockedRole(lockedRoleTree)
  assert.equal(lockedRoleButtons.find((p) => /应用所选/.test(JSON.stringify(p.children))).disabled, true)
  assert.equal(lockedRoleButtons.some((p) => JSON.stringify(p.children).includes('确认覆盖当前原文')), false)

  const outfitPreviewFields = rolePreviewFields.concat([
    { key: 'defaultOutfit', label: '默认服饰', original: '白色衬衫', suggestion: '白色衬衫配深色背带裙' },
  ])
  assert.equal(ui.roleFieldIsFixed({ locks: ['outfit'] }, 'defaultOutfit'), true)
  assert.equal(ui.roleFieldIsFixed({ locks: ['outfit'] }, 'face'), false)
  assert.equal(ui.roleFieldIsFixed({ locks: ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'] }, 'appearance'), false)
  assert.equal(ui.roleAllLockableFieldsFixed({ locks: ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'] }), true)
  assert.equal(ui.roleAllLockableFieldsFixed({ locks: [] }), false)
  const fixedOutfitDraft = Object.assign({}, roleBase, { locks: ['outfit'] })
  const fixedOutfitSelected = ui.defaultRoleAssistSelection(Object.assign({}, rolePreview, { fields: outfitPreviewFields }), fixedOutfitDraft)
  assert.equal(fixedOutfitSelected.defaultOutfit, undefined)
  assert.equal(fixedOutfitSelected.hair, true)
  const fixedOutfitApply = ui.collectRoleAssistApply(
    Object.assign({}, rolePreview, { fields: outfitPreviewFields }),
    fixedOutfitDraft,
    ['appearance', 'defaultOutfit'], {}
  )
  assert.equal(fixedOutfitApply.blocked.length, 1)
  assert.equal(fixedOutfitApply.blocked[0].key, 'defaultOutfit')
  assert.equal(fixedOutfitApply.blocked[0].reason, '字段已固定')
  assert.equal(fixedOutfitApply.updates.defaultOutfit, undefined)
  assert.equal(fixedOutfitApply.updates.appearance, '银发红瞳，冷淡气质')
  const fixedFaceDraft = Object.assign({}, roleBase, { locks: ['face'] })
  const fixedFaceSelected = ui.defaultRoleAssistSelection(rolePreview, fixedFaceDraft)
  assert.equal(fixedFaceSelected.face, undefined)
  assert.equal(fixedFaceSelected.appearance, true)
  const fixedFaceApply = ui.collectRoleAssistApply(rolePreview, fixedFaceDraft, ['appearance', 'face', 'hair'], {})
  assert.equal(fixedFaceApply.blocked.length, 1)
  assert.equal(fixedFaceApply.blocked[0].reason, '字段已固定')
  assert.equal(fixedFaceApply.updates.face, undefined)
  assert.equal(fixedFaceApply.updates.hair, '银白色齐肩直发')

  const fixedApplyCalls = []
  const fixedPreviewTree = ui.RoleAssistPreviewPanel({
    preview: Object.assign({}, rolePreview, { fields: outfitPreviewFields }),
    draft: Object.assign({}, roleBase, { locks: ['face', 'outfit'] }),
    available: true, roleLocked: false,
    onApply: function (keys, confirmed) { fixedApplyCalls.push([keys, confirmed]) },
    onCancel: function () {}, onRetry: function () {},
  })
  const fixedPreviewText = JSON.stringify(fixedPreviewTree)
  assert.match(fixedPreviewText, /已固定 2 个字段/)
  assert.match(fixedPreviewText, /固定字段只展示 AI 建议，不会默认勾选或应用/)
  assert.match(fixedPreviewText, /请先在字段卡片上点「固定」取消固定/)
  assert.match(fixedPreviewText, /字段已固定：仅展示 AI 建议/)
  const fixedButtons = []
  const fixedInputs = []
  function collectFixedPreview(node) {
    if (Array.isArray(node)) return node.forEach(collectFixedPreview)
    if (node?.type === 'button') fixedButtons.push(node.props)
    if (node?.type === 'input') fixedInputs.push(node.props)
    if (node?.props) collectFixedPreview(node.props.children)
  }
  collectFixedPreview(fixedPreviewTree)
  assert.equal(fixedInputs.find((p) => p['aria-label'] === '应用建议：脸型 / 五官').disabled, true)
  assert.equal(fixedInputs.find((p) => p['aria-label'] === '应用建议：默认服饰').disabled, true)
  assert.equal(fixedInputs.find((p) => p['aria-label'] === '应用建议：发型 / 发色').disabled, false)
  fixedButtons.find((p) => /应用所选/.test(JSON.stringify(p.children)) && p.className.includes('primary')).onClick()
  assert.equal(JSON.stringify(fixedApplyCalls[0]), JSON.stringify([['appearance', 'hair'], {}]))

  const allFixedTree = ui.RoleAssistPreviewPanel({
    preview: Object.assign({}, rolePreview, { contextKey: 'new', fields: outfitPreviewFields }),
    draft: Object.assign({}, roleBase, { locks: ['face', 'hair', 'eyes', 'body', 'signature', 'outfit'] }),
    available: true, roleLocked: false,
    onApply: function (keys) { fixedApplyCalls.push(['all-fixed', keys]) },
    onCancel: function () {}, onRetry: function () {},
  })
  const allFixedText = JSON.stringify(allFixedTree)
  assert.match(allFixedText, /当前 6 个可固定字段全部处于「固定」状态（新建角色默认如此）/)
  const allFixedButtons = []
  function collectAllFixed(node) {
    if (Array.isArray(node)) return node.forEach(collectAllFixed)
    if (node?.type === 'button') allFixedButtons.push(node.props)
    if (node?.props) collectAllFixed(node.props.children)
  }
  collectAllFixed(allFixedTree)
  assert.match(JSON.stringify(allFixedTree), /已选 1 项/)
  allFixedButtons.find((p) => /应用所选/.test(JSON.stringify(p.children)) && p.className.includes('primary')).onClick()
  assert.equal(JSON.stringify(fixedApplyCalls.at(-1)), JSON.stringify(['all-fixed', ['appearance']]))

  const fixedStaleTree = ui.RoleAssistPreviewPanel({
    preview: rolePreview,
    draft: Object.assign({}, roleBase, { face: '手动新脸型', locks: ['face'] }),
    available: true, roleLocked: false,
    onApply: function () {}, onCancel: function () {}, onRetry: function () {},
  })
  const fixedStaleText = JSON.stringify(fixedStaleTree)
  assert.match(fixedStaleText, /字段已固定：仅展示 AI 建议/)
  assert.doesNotMatch(fixedStaleText, /确认覆盖当前原文/)

  const fixedInlineCalls = []
  const fixedInlineTree = ui.InlinePolishPanel({
    session: readyPolishSession,
    currentValue: '银白长发',
    available: true,
    fixed: true,
    onGenerate: function () {},
    onCancel: function () {},
    onApply: function (mode, params) { fixedInlineCalls.push([mode, params]) },
  })
  const fixedInlineText = JSON.stringify(fixedInlineTree)
  assert.match(fixedInlineText, /当前字段已固定：仅展示 AI 建议，不会默认勾选或应用/)
  assert.match(fixedInlineText, /请先在字段卡片上点「固定」取消固定/)
  const fixedInlineButtons = []
  function collectFixedInline(node) {
    if (Array.isArray(node)) return node.forEach(collectFixedInline)
    if (node?.type === 'button') fixedInlineButtons.push(node.props)
    if (node?.props) collectFixedInline(node.props.children)
  }
  collectFixedInline(fixedInlineTree)
  const fixedReplaceBtn = fixedInlineButtons.find((p) => JSON.stringify(p.children).includes('替换原文'))
  assert.equal(fixedReplaceBtn.disabled, true)
  fixedReplaceBtn.onClick()
  assert.equal(fixedInlineCalls.length, 0)

  const generatedPolish = []
  const retryTree = ui.InlinePolishPanel({
    session: Object.assign({}, readyPolishSession, { status: 'error', error: 'AI 润色失败：模拟错误' }),
    currentValue: '银白长发',
    available: true,
    onGenerate: function (key) { generatedPolish.push(key) },
    onCancel: function () {},
    onApply: function () {},
  })
  const retryText = JSON.stringify(retryTree)
  assert.match(retryText, /模拟错误/)
  const retryButtons = []
  function collectRetry(node) {
    if (Array.isArray(node)) return node.forEach(collectRetry)
    if (node?.type === 'button') retryButtons.push(node.props)
    if (node?.props) collectRetry(node.props.children)
  }
  collectRetry(retryTree)
  retryButtons.find((p) => JSON.stringify(p.children).includes('重试')).onClick()
  assert.deepEqual(generatedPolish, ['optimize'])
  const emptyPolishText = JSON.stringify(ui.InlinePolishPanel({
    session: {
      targetKey: 'prompt', targetLabel: '画面描述', contextKey: 'p1', baseValue: '',
      status: 'idle', actionKey: '', actionLabel: '', suggestion: '', notes: '', error: '',
    },
    currentValue: '',
    available: true,
    onGenerate: function () {}, onCancel: function () {}, onApply: function () {},
  }))
  assert.match(emptyPolishText, /帮写一版/)
  assert.match(emptyPolishText, /（空）/)
  assert.equal(ui.inlinePolishStale(readyPolishSession, '银白长发'), false)
  assert.equal(ui.inlinePolishStale(readyPolishSession, '银白长发（已改）'), true)
  assert.equal(ui.appendInlineSuggestion('银白长发', '齐肩直发'), '银白长发；齐肩直发')
  assert.equal(ui.appendInlineSuggestion('', '齐肩直发'), '齐肩直发')

  const versionSnapshot = {
    hair: '黑色短发', refs: [{ id: 'old', label: '旧头像', refRole: '参考图', primary: true }],
    consistency: { status: 'failed', score: 70, results: [] },
  }
  const versionCurrent = {
    hair: '银白长发', refs: [{ id: 'new', label: '原始头像', refRole: '参考图', primary: true }],
    consistency: { status: 'passed', score: 88, results: [] },
    versions: [{ version: 'v1', note: '初始角色', time: '2026-12-27T00:00:00Z' }, { version: 'v2', note: '更新发型', time: '2026-12-28T00:00:00Z' }],
  }
  const versionsText = JSON.stringify(ui.renderVersionsNode({
    creating: false, selectedRole: versionCurrent, latestVersion: 'v2', versionSelected: 'v1',
    versionDetail: versionSnapshot, versionDetailBusy: false, versionDetailError: '',
    compareVersion: function () {}, selectVersion: function () {}, setCompare: function () {},
    rollback: function () {}, onOpenImage: function () {},
  }))
  assert.match(versionsText, /与当前版本差异/)
  assert.match(versionsText, /黑色短发/)
  assert.match(versionsText, /银白长发/)
  assert.match(versionsText, /当前新增：原始头像/)
  assert.match(versionsText, /该版本有、当前已移除：旧头像/)
  assert.match(versionsText, /与当前比较/)
  assert.match(versionsText, /回滚到此版本…/)
  assert.match(versionsText, /当前版本仍保留/)

  let finalToggled = ''
  const compareCalls = []
  const candidateTree = ui.ProjectShotCandidates({
    shot: { id: 's1', title: '候选镜头', finalHistoryId: 'h1', prompt: '雨夜' },
    candidates: ['h1', 'h2'],
    records: { h1: { id: 'h1', review: { overall: 90 } } },
    candidateGallery: [{ path: 'h1.png' }, { path: 'h2.png' }],
    compareA: null,
    compareB: null,
    onToggleFinal: function (shot, hid) { finalToggled = hid },
    onSetCompareA: function (rec) { compareCalls.push('A:' + (rec ? rec.id : 'null')) },
    onSetCompareB: function (rec) { compareCalls.push('B:' + (rec ? rec.id : 'null')) },
  })
  const candidateText = JSON.stringify(candidateTree)
  assert.match(candidateText, /AI 评图 90 分/)
  assert.match(candidateText, /已定稿/)
  assert.match(candidateText, /候选结果 · 点图预览大图/)
  assert.match(candidateText, /预览候选 1（已定稿）大图/)
  assert.match(candidateText, /取消定稿：候选 1/)
  assert.match(candidateText, /加入 A\/B 对比：候选 2/)
  assert.match(candidateText, /更多结果操作：候选 1/)
  assert.match(candidateText, /继续修改/)
  assert.match(candidateText, /设为镜头参考/)
  assert.match(candidateText, /设为角色基准/)
  assert.match(candidateText, /存素材/)
  const candidateButtons = []
  function collectCandidate(node) {
    if (Array.isArray(node)) return node.forEach(collectCandidate)
    if (node?.type === 'button') candidateButtons.push(node.props)
    if (node?.props) collectCandidate(node.props.children)
  }
  collectCandidate(candidateTree)
  const finalBtn = candidateButtons.find((p) => /iwb-shot-final-btn/.test(p.className || ''))
  finalBtn.onClick({ stopPropagation: function () {} })
  assert.equal(finalToggled, 'h1')
  const compareBtn = candidateButtons.find((p) => /iwb-shot-compare-btn/.test(p.className || ''))
  compareBtn.onClick({ stopPropagation: function () {} })
  assert.deepEqual(compareCalls, ['A:h1'])
  const compareRoleText = JSON.stringify(ui.ProjectShotCandidates({
    shot: { id: 's1', title: '候选镜头', finalHistoryId: 'h1', prompt: '雨夜' },
    candidates: ['h1', 'h2'],
    records: { h1: { id: 'h1' }, h2: { id: 'h2' } },
    compareA: { id: 'h1' },
    compareB: { id: 'h2' },
  }))
  assert.match(compareRoleText, /取消 A\/B 对比：候选 1 当前为 A/)
  assert.match(compareRoleText, /取消 A\/B 对比：候选 2 当前为 B/)

  const boardCalls = []
  const renderedShots = []
  const boardTree = ui.ProjectShotBoard({
    activeShots: [{ id: 's1' }, { id: 's2' }],
    filteredShots: [{ id: 's2' }],
    shots: [{ id: 's1' }, { id: 's2' }],
    filterDefs: [['all', '全部未定稿', 2], ['review', '待审片', 1]],
    shotFilter: 'all',
    shotQuery: '雨夜',
    onSetShotQuery: function (value) { boardCalls.push('query:' + value) },
    batchFilter: 'batch-1',
    batches: ['batch-1'],
    batchScope: 'batch-1',
    batchSummary: { batchId: 'batch-1', total: 2, finalizedCount: 0 },
    onSetShotFilter: function (value) { boardCalls.push('filter:' + value) },
    activeDiffHints: [{ shotId: 'abcdefgh1234', key: 'outfit', label: '服装', detail: '红外套' }],
    onMarkIntent: function (hint) { boardCalls.push('mark:' + hint.key) },
    batchTargetsCount: 1,
    hasCandidates: true,
    batchPreviewing: false,
    batchBusy: '',
    reviewBusy: false,
    candidateIdsCount: 1,
    onReviewCandidates: function () { boardCalls.push('review') },
    onReviewView: function () { boardCalls.push('review-view') },
    renderShot: function (shot, index) { renderedShots.push(shot.id + ':' + index); return shot.id },
  })
  const boardText = JSON.stringify(boardTree)
  const emptyBoard = JSON.stringify(ui.ProjectShotBoard({}))
  assert.match(emptyBoard, /起草分镜/)
  assert.doesNotMatch(emptyBoard, /生成候选图|检查分镜连续性|审片并定稿|AI 辅助评图/)
  const plannedBoard = JSON.stringify(ui.ProjectShotBoard({ shots: [{ id: 's1' }], batchTargetsCount: 1 }))
  assert.match(plannedBoard, /生成候选图（1 镜）/)
  assert.match(plannedBoard, /检查分镜连续性/)
  assert.doesNotMatch(plannedBoard, /审片并定稿|AI 辅助评图/)
  assert.match(boardText, /分镜镜头（2）/)
  assert.match(boardText, /标记为有意变化/)
  assert.match(boardText, /批量生成本批（1）/)
  assert.doesNotMatch(boardText, /整批生成/)
  assert.match(boardText, /删除本批/)
  assert.match(JSON.stringify(ui.ProjectShotBoard({ batchBusy: 'preview' })), /准备中/)
  const runningBoard = JSON.stringify(ui.ProjectShotBoard({ batchBusy: 'running', batchProgress: '已完成 1 张' }))
  assert.match(runningBoard, /批量生成中/)
  assert.match(runningBoard, /已完成 1 张/)
  assert.deepEqual(renderedShots, ['s2:1'])
  const boardButtons = []
  function collectBoard(node) {
    if (Array.isArray(node)) return node.forEach(collectBoard)
    if (node?.type === 'button') boardButtons.push(node.props)
    if (node?.props) collectBoard(node.props.children)
  }
  collectBoard(boardTree)
  boardButtons.find((p) => p.children && JSON.stringify(p.children).includes('待审片')).onClick()
  boardButtons.find((p) => /iwb-shot-diff-intent/.test(p.className || '') || JSON.stringify(p.children).includes('标记为有意变化')).onClick()
  boardButtons.find((p) => JSON.stringify(p.children).includes('审片并定稿')).onClick()
  boardButtons.find((p) => JSON.stringify(p.children).includes('AI 辅助评图')).onClick()
  assert.deepEqual(boardCalls, ['filter:review', 'mark:outfit', 'review-view', 'review'])
  assert.match(boardText, /搜索镜头/)
  const boardInputs = []
  function collectBoardInputs(node) {
    if (Array.isArray(node)) return node.forEach(collectBoardInputs)
    if (node?.type === 'input') boardInputs.push(node.props)
    if (node?.props) collectBoardInputs(node.props.children)
  }
  collectBoardInputs(boardTree)
  boardInputs.find((p) => p['aria-label'] === '搜索镜头').onChange({ target: { value: '雨夜' } })
  assert.equal(boardCalls.at(-1), 'query:雨夜')
  for (const budget of [{ blocked: true }, { requiresConfirmation: true }, { known: false }]) {
    const tree = ui.GenerateConfirmModal({ request: {
      budget, preview: { refs: [{ label: '窗户' }], apiPrompt: '清晨' }, referencePaths: ['/local-image'],
    } })
    const buttons = []
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit)
      if (node?.type === 'button') buttons.push(node.props)
      if (node?.props) visit(node.props.children)
    }
    visit(tree)
    assert.match(JSON.stringify(tree), /iwb-confirm-images/)
    assert.equal(buttons.at(-1).disabled, !!(budget.blocked || budget.requiresConfirmation))
  }

  const unknown = ui.GenerateConfirmModal({
    request: { preview: { apiPrompt: '未定价', model: 'm', aspect: '1:1', resolution: '1K', count: 1 }, budget: { known: false, status: 'unknown' } },
  })
  assert.match(JSON.stringify(unknown), /费用未知/)
  assert.match(JSON.stringify(unknown), /估算 费用未知/)
  assert.doesNotMatch(JSON.stringify(unknown), /0\.00/)
  assert.match(JSON.stringify(unknown), /未启用费用保护/)

  const blocked = ui.GenerateConfirmModal({
    request: {
      preview: { apiPrompt: '超预算', model: 'm', aspect: '1:1', resolution: '1K', count: 2 },
      budget: { blocked: true, known: true, amount: 4, currency: 'CNY', status: 'blocked', message: '已超过预算上限：本次预计 4.00 CNY，超过单次上限 3.00' },
    },
  })
  assert.match(JSON.stringify(blocked), /超过单次上限/)

  let confirmed = 0
  const interactive = ui.GenerateConfirmModal({
    request: {
      preview: { apiPrompt: '双击', model: 'm', aspect: '1:1', resolution: '1K', count: 1 },
      budget: { known: true, amount: 2, currency: 'CNY', status: 'ok' },
      onConfirm: function () { confirmed++ },
    },
    onConfirm: function () { confirmed++ },
  })
  const clickButtons = []
  function collect(node) {
    if (Array.isArray(node)) return node.forEach(collect)
    if (node?.type === 'button') clickButtons.push(node.props)
    if (node?.props) collect(node.props.children)
  }
  collect(interactive)
  const okButton = clickButtons.at(-1)
  okButton.onClick()
  okButton.onClick()
  assert.equal(confirmed, 1)
  let prevented = false
  okButton.onKeyDown({ key: 'Enter', isComposing: true, preventDefault: function () { prevented = true } })
  assert.equal(prevented, true)
  prevented = false
  okButton.onKeyDown({ key: 'Enter', isComposing: false, preventDefault: function () { prevented = true } })
  assert.equal(prevented, false)
})

test('渲染回归：项目工作台挂载时 effect 不引用已移除的状态 setter', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: path.join(ROOT, 'src/client'),
      contents: `
        import { ProjectWorkspace } from './workbench/ProjectWorkspace.js'
        export function apply() {}
        export const __test = { ProjectWorkspace }
      `,
    },
    write: false, bundle: true, format: 'cjs', external: ['react'],
    banner: { js: 'window.__ModuleLoader__.load({ factory(require) { const module = { exports: {} }' },
    footer: { js: 'return module.exports } })' },
  })
  const { test: ui } = loadBundle(outputFiles[0].text, { runEffects: true })
  assert.doesNotThrow(function () {
    ui.ProjectWorkspace({
      projects: [{
        id: 'p1', name: '项目切换回归', type: 'film', brief: '', characterIds: [], styleKeywords: '', refs: [],
        shots: [{ id: 's1', title: '镜头一', status: 'planned', historyId: 'h1', candidateHistoryIds: ['h1'], prompt: '测试', mode: 'free' }],
      }],
      activeId: 'p1', roles: [], presets: [], aspects: ['16:9'], resolutions: ['1K'],
    })
  })
})

function makeStatefulReact() {
  const hooks = []
  let index = 0
  let dirty = false
  const R = makeFakeReact()
  R.useState = function (initial) {
    const i = index++
    if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial
    const set = function (next) {
      const value = typeof next === 'function' ? next(hooks[i]) : next
      if (!Object.is(value, hooks[i])) { hooks[i] = value; dirty = true }
    }
    return [hooks[i], set]
  }
  R.useReducer = function (reducer, initial) {
    const i = index++
    if (!(i in hooks)) hooks[i] = initial
    const dispatch = function (action) { hooks[i] = reducer(hooks[i], action); dirty = true }
    return [hooks[i], dispatch]
  }
  R.useRef = function (initial) {
    const i = index++
    if (!(i in hooks)) hooks[i] = { current: initial }
    return hooks[i]
  }
  R.useMemo = function (factory) { index++; return factory() }
  R.useCallback = function (fn) { index++; return fn }
  R.useEffect = function (fn, deps) {
    const i = index++
    const prev = hooks[i]
    const changed = !prev || !Array.isArray(deps) || !Array.isArray(prev.deps) ||
      deps.length !== prev.deps.length || deps.some(function (dep, j) { return !Object.is(dep, prev.deps[j]) })
    if (!changed) return
    if (prev && typeof prev.cleanup === 'function') prev.cleanup()
    const cleanup = fn()
    hooks[i] = { deps: Array.isArray(deps) ? deps.slice() : null, cleanup: typeof cleanup === 'function' ? cleanup : null }
  }
  R.useLayoutEffect = R.useEffect
  return {
    R: R,
    render: function (component, props) {
      let out = null
      for (let i = 0; i < 8; i++) {
        dirty = false
        index = 0
        out = component(props)
        if (!dirty) break
      }
      return out
    },
  }
}

function collectNodes(node, out = []) {
  if (!node) return out
  if (Array.isArray(node)) { node.forEach((item) => collectNodes(item, out)); return out }
  if (typeof node !== 'object') return out
  out.push(node)
  if (node.props) collectNodes(node.props.children, out)
  return out
}

test('矩阵弹窗切换项目后重置上一个项目表单和角色选择', async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: path.join(ROOT, 'src/client'),
      contents: "import { MatrixModal } from './workbench/MatrixModal.js'\nexport function apply() {}\nexport const __test = { MatrixModal }",
    },
    write: false, bundle: true, format: 'cjs', external: ['react'],
    banner: { js: 'window.__ModuleLoader__.load({ factory(require) { const module = { exports: {} }' },
    footer: { js: 'return module.exports } })' },
  })
  const runtime = makeStatefulReact()
  const { test: ui } = loadBundle(outputFiles[0].text, { react: runtime.R })
  const rolesA = [{ id: 'role-a', name: '甲角色' }]
  const rolesB = [{ id: 'role-b', name: '乙角色' }]
  const propsA = { open: true, project: { id: 'proj-a', name: '项目甲' }, roles: rolesA, aspects: ['16:9'], resolutions: ['1K'], onClose: function () {}, onApplied: function () {} }
  const treeA = runtime.render(ui.MatrixModal, propsA)
  const textareaA = collectNodes(treeA).find((n) => n.type === 'textarea' && n.props && n.props['aria-label'] === '基础描述')
  assert.ok(textareaA)
  textareaA.props.onChange({ target: { value: 'A 的旧描述' } })
  const afterText = runtime.render(ui.MatrixModal, propsA)
  assert.match(JSON.stringify(afterText), /A 的旧描述/)
  const roleButton = collectNodes(afterText).find((n) => n.type === 'button' && n.props && JSON.stringify(n.props.children).includes('甲角色'))
  assert.ok(roleButton)
  roleButton.props.onClick()
  const afterRole = runtime.render(ui.MatrixModal, propsA)
  assert.match(JSON.stringify(afterRole), /已选 1 个/)

  runtime.render(ui.MatrixModal, { ...propsA, open: false })
  const propsB = { ...propsA, project: { id: 'proj-b', name: '项目乙' }, roles: rolesB }
  const treeB = runtime.render(ui.MatrixModal, propsB)
  const text = JSON.stringify(treeB)
  assert.doesNotMatch(text, /A 的旧描述/)
  assert.doesNotMatch(text, /已选 1 个/)
  const textareaB = collectNodes(treeB).find((n) => n.type === 'textarea' && n.props && n.props['aria-label'] === '基础描述')
  assert.equal(textareaB.props.value, '')
})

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
