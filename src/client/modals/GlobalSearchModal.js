// 全局自然语言搜索：跨历史 / 素材 / 角色 / 角色版本 / 分镜镜头 / DSH 会话，支持一键复用。
// 默认检索全部项目与全部会话；只有显式选择「当前项目 / 当前会话」时才把 projectId / sessionId 传给服务端。
import { apiGet, apiPost, cx } from '../shared/api.js'
import { Img, Icon, useDialogA11y } from '../shared/ui.js'
import { historyImagePath, libraryPath, roleRefPath } from '../shared/paths.js'
import { h, useEffect, useRef, useState } from '../shared/react.js'

const PAGE_LIMIT = 8
const MAX_LIMIT = 30

const FILTERS = [
  ['all', '全部', '跨所有类别检索'],
  ['history', '历史', '生成历史记录'],
  ['assets', '素材', '本地素材库条目'],
  ['roles', '角色', '角色设定'],
  ['roleVersions', '版本', '角色版本快照'],
  ['shots', '镜头', '项目分镜镜头'],
  ['sessions', '会话', 'DSH 历史会话'],
]

const GROUPS = [
  ['history', '生成历史'],
  ['assets', '本地素材'],
  ['roles', '角色'],
  ['roleVersions', '角色版本'],
  ['shots', '分镜镜头'],
  ['sessions', 'DSH 历史会话'],
]

const PROJECT_SCOPES = [
  ['all', '全部项目', '不限定项目：检索所有项目的分镜镜头'],
  ['current', '当前项目', '限定项目：分镜镜头只检索当前项目'],
]

const SESSION_SCOPES = [
  ['all', '全部会话', '不限定会话：检索所有 DSH 历史会话'],
  ['current', '当前会话', '限定会话：DSH 会话搜索只查当前会话所在工作区'],
]

const EXAMPLES = [
  '上次那张蓝色和服雨景',
  '还没用过的服装素材',
  '这个角色哪个版本的脸最稳定',
  '上周那组胶片风参数',
]

const SEARCH_COMMANDS = [
  { id: 'open-history', title: '打开生成历史', sub: '浏览全部结果、评分与来源', icon: 'history', group: '快捷操作', terms: 'history 历史 结果 收藏 对比' },
  { id: 'open-settings', title: '打开设置', sub: '生成参数、自动化与存储说明', icon: 'gear', group: '快捷操作', terms: 'settings 设置 参数 提示词上限' },
  { id: 'open-tasks', title: '打开任务中心', sub: '查看进行中的后台任务', icon: 'listCheck', group: '快捷操作', terms: 'tasks 任务 队列 取消' },
  { id: 'new-project', title: '新建项目', sub: '打开项目工作区，创建新的项目与 Style Bible', icon: 'plus', group: '快捷操作', terms: 'new project 新项目 创建' },
]

function itemCoverPath(item) {
  const cover = item && item.cover ? item.cover : {}
  if (cover.kind === 'history') return historyImagePath(cover.id, cover.index || 0)
  if (cover.kind === 'asset') {
    return libraryPath({
      category: cover.category,
      id: cover.id,
      cover: cover.file || '',
      images: cover.file ? [{ file: cover.file }] : [],
    })
  }
  if (cover.kind === 'role') return roleRefPath(cover.roleId, cover.refId)
  return ''
}

function GlobalSearchModal(props) {
  const open = !!props.open
  const onClose = props.onClose
  const dialogRef = useRef(null)
  const inputRef = useRef(null)
  const seqRef = useRef(0)
  // 会话搜索不可用只在本次打开期间记住，重新打开或手动重试都会再试一次。
  const sessionUnavailableRef = useRef(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [projectScope, setProjectScope] = useState('all')
  const [sessionScope, setSessionScope] = useState('all')
  const [result, setResult] = useState(null)
  const [expanded, setExpanded] = useState({})
  const [moreBusy, setMoreBusy] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [sessionUnavailable, setSessionUnavailable] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const [cmdIndex, setCmdIndex] = useState(-1)
  useDialogA11y(open, onClose, dialogRef)

  const projectScopeReady = !!String(props.projectId || '')
  const sessionScopeReady = !!String(props.sessionId || '')
  const currentProjectId = projectScope === 'current' ? String(props.projectId || '') : ''
  const currentSessionId = sessionScope === 'current' ? String(props.sessionId || '') : ''

  useEffect(function () {
    if (!open) return
    setFilter('all')
    setProjectScope('all')
    setSessionScope('all')
    setExpanded({})
    setMoreBusy('')
    setError('')
    setSessionUnavailable(false)
    sessionUnavailableRef.current = false
    setCmdIndex(-1)
    const timer = setTimeout(function () {
      if (inputRef.current && typeof inputRef.current.focus === 'function') inputRef.current.focus()
    }, 30)
    return function () { clearTimeout(timer) }
  }, [open])

  useEffect(function () {
    if (!open) return undefined
    const q = String(query || '').trim()
    if (!q) {
      setResult(null)
      setExpanded(function (prev) { return Object.keys(prev).length ? {} : prev })
      setLoading(false)
      setError('')
      return undefined
    }
    const seq = ++seqRef.current
    setLoading(true)
    setError('')
    setExpanded(function (prev) { return Object.keys(prev).length ? {} : prev })
    const timer = setTimeout(function () {
      const sessionsOnly = filter === 'sessions'
      let url = '/search?q=' + encodeURIComponent(q) + '&limit=' + PAGE_LIMIT
      if (filter !== 'all' && !sessionsOnly) url += '&type=' + encodeURIComponent(filter)
      if (currentProjectId) url += '&projectId=' + encodeURIComponent(currentProjectId)
      if (currentSessionId) url += '&sessionId=' + encodeURIComponent(currentSessionId)
      const localPromise = sessionsOnly ? Promise.resolve(null) : apiGet(url)
      const wantSessions = (filter === 'all' || sessionsOnly) && !sessionUnavailableRef.current
      const sessionPromise = wantSessions
        ? apiPost('/sessions/search', { query: q, sessionId: currentSessionId, limit: PAGE_LIMIT }).catch(function () {
          return { ok: false, unavailable: true, items: [], total: 0, message: '会话搜索暂不可用，请稍后重试' }
        })
        : Promise.resolve(null)
      Promise.all([localPromise, sessionPromise]).then(function (pair) {
        if (seq !== seqRef.current) return
        const base = pair[0] || { groups: {}, totals: {}, shown: {}, parsed: { tokens: [] } }
        const sessionResult = pair[1]
        base.groups = Object.assign({}, base.groups || {})
        base.totals = Object.assign({}, base.totals || {})
        if (sessionResult) {
          const items = sessionResult.ok && Array.isArray(sessionResult.items) ? sessionResult.items : []
          base.groups.sessions = items
          base.totals.sessions = Number(sessionResult.total) || items.length
          base.sessionNextCursor = sessionResult.ok ? (sessionResult.nextCursor || '') : ''
          if (!sessionResult.ok) {
            sessionUnavailableRef.current = true
            setSessionUnavailable(true)
            base.sessionMessage = sessionResult.message || '当前环境未启用 DSH 会话搜索，请使用历史 / 素材范围查找'
          } else {
            sessionUnavailableRef.current = false
            setSessionUnavailable(false)
          }
        }
        setResult(base)
      }).catch(function (e) {
        if (seq !== seqRef.current) return
        setResult(null)
        setError(String((e && e.message) || e))
      }).finally(function () {
        if (seq === seqRef.current) setLoading(false)
      })
    }, 220)
    return function () { clearTimeout(timer) }
  }, [open, query, filter, currentProjectId, currentSessionId, retryToken])

  if (!open) return null
  const groups = (result && result.groups) || {}
  const totals = (result && result.totals) || {}
  const totalCount = Object.keys(totals).reduce(function (n, k) { return n + (Number(totals[k]) || 0) }, 0)
  const showGroups = filter === 'all' ? GROUPS : GROUPS.filter(function (g) { return g[0] === filter })
  const hasQuery = !!String(query || '').trim()
  const scopeNotes = []
  if (projectScope === 'current') {
    scopeNotes.push(projectScopeReady
      ? '分镜镜头只查当前项目，其余类别仍跨全部项目。'
      : '当前没有打开的项目，无法限定到当前项目。')
  }
  if (sessionScope === 'current') {
    scopeNotes.push(sessionScopeReady
      ? '会话搜索限定在当前会话所在工作区，本地检索按当前会话上下文解析。'
      : '当前没有活动会话，无法限定到当前会话。')
  }

  function retrySessions() {
    sessionUnavailableRef.current = false
    setSessionUnavailable(false)
    setRetryToken(function (n) { return n + 1 })
  }

  async function loadMore(group) {
    const q = String(query || '').trim()
    if (!q || moreBusy) return
    setMoreBusy(group)
    try {
      if (group === 'sessions') {
        const res = await apiPost('/sessions/search', { query: q, sessionId: currentSessionId, limit: MAX_LIMIT })
        if (!res || !res.ok) {
          if (res && res.unavailable) {
            sessionUnavailableRef.current = true
            setSessionUnavailable(true)
          }
          if (typeof props.toast === 'function') props.toast((res && res.message) || '会话搜索暂不可用，请稍后重试', 'info')
          return
        }
        const items = Array.isArray(res.items) ? res.items : []
        setExpanded(function (prev) {
          return Object.assign({}, prev, {
            sessions: { items: items, total: Number(res.total) || items.length, cursor: res.nextCursor || '' },
          })
        })
        return
      }
      let url = '/search?q=' + encodeURIComponent(q) + '&limit=' + MAX_LIMIT + '&type=' + encodeURIComponent(group)
      if (currentProjectId) url += '&projectId=' + encodeURIComponent(currentProjectId)
      if (currentSessionId) url += '&sessionId=' + encodeURIComponent(currentSessionId)
      const res = await apiGet(url)
      const items = (res && res.groups && res.groups[group]) || []
      const total = Number(res && res.totals && res.totals[group]) || items.length
      setExpanded(function (prev) {
        return Object.assign({}, prev, { [group]: { items: items, total: total } })
      })
    } catch (e) {
      if (typeof props.toast === 'function') props.toast('加载更多失败：' + String((e && e.message) || e), 'error')
    } finally {
      setMoreBusy('')
    }
  }

  function groupView(key) {
    const exp = expanded[key]
    const list = (exp && exp.items) || groups[key] || []
    const total = exp && exp.total !== undefined ? Number(exp.total) || 0 : (Number(totals[key]) || 0)
    const cursor = key === 'sessions' ? ((exp && exp.cursor) || (result && result.sessionNextCursor) || '') : ''
    return {
      list: list,
      total: Math.max(total, list.length),
      hasMore: total > list.length || !!cursor,
      capped: list.length >= MAX_LIMIT && total > list.length,
    }
  }

  async function runAction(item, fn) {
    if (!fn || busyId) return
    setBusyId(item.id)
    try {
      await fn(item)
      if (typeof onClose === 'function') onClose()
    } catch (e) {
      if (typeof props.toast === 'function') props.toast('操作失败：' + String((e && e.message) || e), 'error')
    } finally {
      setBusyId('')
    }
  }

  function actionsOf(item) {
    const buttons = []
    if (item.type === 'history') {
      const record = item.payload && item.payload.record
      if (!record) return buttons
      if (props.onReuseParams) buttons.push(h('button', {
        key: 'reuse', type: 'button', className: 'iwb-btn tiny primary', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onReuseParams(record) }) },
      }, '复用参数'))
      if (props.onUseHistoryRef) buttons.push(h('button', {
        key: 'ref', type: 'button', className: 'iwb-btn tiny', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onUseHistoryRef(record) }) },
      }, '带入槽位'))
      const roleRefs = Array.isArray(record.refs) ? record.refs.filter(function (r) { return r && r.roleId }) : []
      if (props.onSetBaseline && roleRefs.length) buttons.push(h('button', {
        key: 'base', type: 'button', className: 'iwb-btn tiny', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onSetBaseline(record) }) },
      }, '设为基准'))
    } else if (item.type === 'asset') {
      const entry = item.payload && item.payload.entry
      if (entry && props.onPickEntry) buttons.push(h('button', {
        key: 'use', type: 'button', className: 'iwb-btn tiny primary', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onPickEntry(entry) }) },
      }, '带入槽位'))
    } else if (item.type === 'role') {
      const role = item.payload && item.payload.role
      if (role && props.onUseRole) buttons.push(h('button', {
        key: 'use', type: 'button', className: 'iwb-btn tiny primary', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onUseRole(role) }) },
      }, '选用角色'))
    } else if (item.type === 'roleVersion') {
      const p = item.payload || {}
      if (props.onAdoptVersion) buttons.push(h('button', {
        key: 'base', type: 'button', className: 'iwb-btn tiny primary', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onAdoptVersion(p.roleId, p.version) }) },
      }, busyId === item.id ? '设置中…' : '设为基准'))
    } else if (item.type === 'shot') {
      const p = item.payload || {}
      if (props.onApplyShot && p.project && p.shot) buttons.push(h('button', {
        key: 'apply', type: 'button', className: 'iwb-btn tiny primary', disabled: !!busyId,
        onClick: function () { runAction(item, function () { return props.onApplyShot(p.project, p.shot) }) },
      }, '应用镜头'))
    } else if (item.type === 'session') {
      const p = item.payload || {}
      if (p.reusePrompt && props.onReuseParams) buttons.push(h('button', {
        key: 'use-prompt', type: 'button', className: 'iwb-btn tiny primary', disabled: !!busyId,
        title: '把会话中匹配到的提示词片段带入创作台继续修改',
        onClick: function () {
          runAction(item, function () {
            return props.onReuseParams({
              id: 'session:' + item.id, prompt: p.reusePrompt, mode: 'free', style: '', aspect: '', resolution: '', status: 'done',
            })
          })
        },
      }, '带入提示词'))
    }
    return buttons
  }

  const matchedCommands = hasQuery ? [] : SEARCH_COMMANDS
  function runCommand(id) {
    if (typeof onClose === 'function') onClose()
    if (id === 'open-history' && typeof props.onOpenHistory === 'function') props.onOpenHistory()
    else if (id === 'open-settings' && typeof props.onOpenSettings === 'function') props.onOpenSettings()
    else if (id === 'open-tasks' && typeof props.onOpenTasks === 'function') props.onOpenTasks()
    else if (id === 'new-project' && typeof props.onNewProject === 'function') props.onNewProject()
  }

  function renderItem(item) {
    const path = itemCoverPath(item)
    const actions = actionsOf(item)
    return h('div', { key: item.type + ':' + item.id, className: 'iwb-search-result' }, [
      h('div', { key: 'cover', className: 'iwb-search-result-cover' }, path
        ? h(Img, { path: path, alt: item.title || '', className: 'iwb-search-result-img' })
        : h(Icon, { name: item.type === 'role' || item.type === 'roleVersion' ? 'user' : item.type === 'shot' ? 'tasks' : item.type === 'session' ? 'search' : 'image', size: 18 })),
      h('div', { key: 'main', className: 'iwb-search-result-main' }, [
        h('div', { key: 'title', className: 'iwb-search-result-title', title: item.title || '' }, item.title || '未命名'),
        item.subtitle ? h('div', { key: 'sub', className: 'iwb-search-result-sub', title: item.subtitle }, item.subtitle) : null,
        item.snippet ? h('div', { key: 'snippet', className: 'iwb-search-result-snippet', title: item.snippet }, item.snippet) : null,
        item.tags && item.tags.length ? h('div', { key: 'tags', className: 'iwb-search-result-tags' }, item.tags.map(function (t, i) {
          return h('span', { key: i, className: 'iwb-search-result-tag' }, t)
        })) : null,
      ]),
      actions.length ? h('div', { key: 'actions', className: 'iwb-search-result-actions' }, actions) : null,
    ])
  }

  return h('div', {
    className: 'iwb-modal-overlay',
    onMouseDown: function (e) { if (e.target === e.currentTarget) onClose() },
  }, h('div', {
    className: 'iwb-modal iwb-search-modal', ref: dialogRef, tabIndex: -1,
    role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-search-title',
  }, [
    h('div', { key: 'head', className: 'iwb-modal-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', id: 'iwb-search-title', className: 'iwb-modal-title' }, '全局搜索'),
        h('div', { key: 'b', className: 'iwb-modal-sub' }, '跨全部项目与会话查找历史、素材、角色、版本、镜头与会话，选中即可复用'),
      ]),
      h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭全局搜索', onClick: onClose, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
    ]),
    h('div', { key: 'body', className: 'iwb-modal-body iwb-search-body' }, [
      h('div', { key: 'input', className: 'iwb-search-input-wrap' }, [
        h(Icon, { key: 'i', name: 'search', size: 17 }),
        h('input', {
          key: 'in', ref: inputRef, type: 'text', className: 'iwb-input iwb-search-global-input',
          value: query, placeholder: '描述你想找的内容，或直接输入关键词…',
          'aria-label': '自然语言搜索', autoComplete: 'off',
          onChange: function (e) { setQuery(e.target.value); setCmdIndex(-1) },
          onKeyDown: function (e) {
            if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); setCmdIndex(-1); return }
            if (!matchedCommands.length) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setCmdIndex(function (i) { return (i + 1) % matchedCommands.length })
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setCmdIndex(function (i) { return i <= 0 ? matchedCommands.length - 1 : i - 1 })
            } else if (e.key === 'Enter' && cmdIndex >= 0 && matchedCommands[cmdIndex]) {
              e.preventDefault()
              runCommand(matchedCommands[cmdIndex].id)
            }
          },
        }),
        query ? h('button', { key: 'clear', type: 'button', className: 'iwb-icon-btn tiny', 'aria-label': '清空搜索', onClick: function () { setQuery(''); setCmdIndex(-1) } }, h(Icon, { name: 'x', size: 12 })) : h('span', { key: 'kbd', className: 'iwb-search-kbd', 'aria-hidden': true }, 'Esc'),
      ]),
      h('div', { key: 'toolbar', className: 'iwb-search-toolbar' }, [
        h('div', { key: 'filters', className: 'iwb-search-filters', role: 'group', 'aria-label': '结果类别' }, FILTERS.map(function (f) {
          return h('button', {
            key: f[0], type: 'button',
            className: cx('iwb-search-filter', filter === f[0] && 'is-active'),
            'aria-pressed': filter === f[0], title: f[2],
            onClick: function () { setFilter(f[0]) },
          }, f[1])
        })),
        h('div', { key: 'scopes', className: 'iwb-search-scopes', role: 'group', 'aria-label': '搜索范围' }, [
          h('div', { key: 'p', className: 'iwb-search-scope-group' }, [
            h('span', { key: 'l', className: 'iwb-search-scope-label' }, '项目'),
          ].concat(PROJECT_SCOPES.map(function (s) {
            const disabled = s[0] === 'current' && !projectScopeReady
            return h('button', {
              key: s[0], type: 'button',
              className: cx('iwb-search-scope-btn', projectScope === s[0] && 'is-active'),
              'aria-pressed': projectScope === s[0], disabled: disabled,
              title: disabled ? '当前没有打开的项目，无法限定到当前项目' : s[2],
              onClick: function () { setProjectScope(s[0]) },
            }, s[1])
          }))),
          h('span', { key: 'div', className: 'iwb-search-scope-div', 'aria-hidden': true }),
          h('div', { key: 's', className: 'iwb-search-scope-group' }, [
            h('span', { key: 'l', className: 'iwb-search-scope-label' }, '会话'),
          ].concat(SESSION_SCOPES.map(function (s) {
            const disabled = s[0] === 'current' && !sessionScopeReady
            return h('button', {
              key: s[0], type: 'button',
              className: cx('iwb-search-scope-btn', sessionScope === s[0] && 'is-active'),
              'aria-pressed': sessionScope === s[0], disabled: disabled,
              title: disabled ? '当前没有活动会话，无法限定到当前会话' : s[2],
              onClick: function () { setSessionScope(s[0]) },
            }, s[1])
          }))),
        ]),
        scopeNotes.length ? h('div', { key: 'scope-note', className: 'iwb-search-scope-note' }, scopeNotes.join(' ')) : null,
      ]),
      !hasQuery ? h('div', { key: 'landing', className: 'iwb-search-landing' }, [
        h('section', { key: 'examples', className: 'iwb-search-section' }, [
          h('div', { key: 'h', className: 'iwb-search-section-title' }, '试试这样搜'),
          h('div', { key: 'l', className: 'iwb-search-examples' }, EXAMPLES.map(function (ex) {
            return h('button', { key: ex, type: 'button', className: 'iwb-search-example', onClick: function () { setQuery(ex) } }, [
              h(Icon, { key: 'i', name: 'search', size: 13 }),
              h('span', { key: 't', className: 'iwb-search-example-text' }, ex),
            ])
          })),
        ]),
        h('section', { key: 'commands', className: 'iwb-search-section' }, [
          h('div', { key: 'h', className: 'iwb-search-section-head' }, [
            h('span', { key: 't', className: 'iwb-search-section-title' }, '快捷操作'),
            h('span', { key: 'c', className: 'iwb-search-section-meta' }, '↑ ↓ 选择 · Enter 打开'),
          ]),
          h('div', { key: 'l', className: 'iwb-search-command-grid' }, SEARCH_COMMANDS.map(function (c, i) {
            return h('button', {
              key: c.id, type: 'button',
              className: cx('iwb-search-command', cmdIndex === i && 'is-active'),
              onMouseEnter: function () { setCmdIndex(i) },
              onClick: function () { runCommand(c.id) },
            }, [
              h('span', { key: 'icon', className: 'iwb-search-command-icon' }, h(Icon, { name: c.icon, size: 16 })),
              h('span', { key: 'main', className: 'iwb-search-command-main' }, [
                h('span', { key: 't', className: 'iwb-search-command-title' }, c.title),
                h('span', { key: 's', className: 'iwb-search-command-sub' }, c.sub),
              ]),
              h(Icon, { key: 'go', name: 'arrowUpRight', size: 14 }),
            ])
          })),
        ]),
      ]) : null,
      loading ? h('div', { key: 'loading', className: 'iwb-search-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '搜索中…']) : null,
      error ? h('div', { key: 'err', className: 'iwb-validation' }, '搜索失败：' + error) : null,
      result && !loading && totalCount === 0 ? h('div', { key: 'none', className: 'iwb-search-empty' }, [
        h(Icon, { key: 'i', name: 'search', size: 20 }),
        h('div', { key: 't' }, '没有找到匹配内容'),
        h('div', { key: 's' }, (result && result.sessionMessage) || '试试更短的关键词，或调整上方的类别与范围。'),
      ]) : null,
      result ? h('div', { key: 'groups', className: 'iwb-search-groups' }, showGroups.map(function (g) {
        const key = g[0]
        if (key === 'sessions' && sessionUnavailable) {
          return h('section', { key: key, className: 'iwb-search-group' }, [
            h('div', { key: 'h', className: 'iwb-search-group-head' }, [
              h('span', { key: 't', className: 'iwb-search-group-title' }, g[1]),
              h('span', { key: 'c', className: 'iwb-search-group-count' }, '暂不可用'),
            ]),
            h('div', { key: 'n', className: 'iwb-foot-hint' }, (result && result.sessionMessage) || '当前环境未启用 DSH 会话搜索，可改用历史 / 素材范围查找。'),
            h('div', { key: 'a', className: 'iwb-row' }, [
              h('button', { key: 'retry', type: 'button', className: 'iwb-btn tiny', disabled: !!loading, onClick: retrySessions }, '重试会话搜索'),
            ]),
          ])
        }
        const view = groupView(key)
        if (!view.list.length) return null
        return h('section', { key: key, className: 'iwb-search-group' }, [
          h('div', { key: 'h', className: 'iwb-search-group-head' }, [
            h('span', { key: 't', className: 'iwb-search-group-title' }, g[1]),
            h('span', { key: 'c', className: 'iwb-search-group-count' }, view.total > view.list.length
              ? '显示 ' + view.list.length + ' / 共 ' + view.total
              : '共 ' + view.list.length + ' 条'),
            view.hasMore ? h('button', {
              key: 'm', type: 'button', className: 'iwb-btn tiny', disabled: moreBusy === key,
              title: '把这一组加载到最多 ' + MAX_LIMIT + ' 条',
              onClick: function () { loadMore(key) },
            }, moreBusy === key ? '加载中…' : '查看更多') : null,
          ]),
          h('div', { key: 'list', className: 'iwb-search-group-list' }, view.list.map(renderItem)),
          view.capped ? h('div', { key: 'cap', className: 'iwb-foot-hint' }, '这一组结果较多，最多显示 ' + MAX_LIMIT + ' 条；请补充关键词，或到对应模块查看全部。') : null,
        ])
      })) : null,
    ]),
    h('div', { key: 'foot', className: 'iwb-modal-foot' }, [
      h('div', { key: 'hint', className: 'iwb-foot-note' }, result && result.parsed && result.parsed.tokens && result.parsed.tokens.length
        ? '匹配词：' + result.parsed.tokens.slice(0, 8).join(' · ')
        : 'Ctrl / Cmd + K 快速打开'),
      h('div', { key: 'actions', className: 'iwb-row' }, [
        h('button', { key: 'close', type: 'button', className: 'iwb-btn', onClick: onClose }, '关闭'),
      ]),
    ]),
  ]))
}

export { GlobalSearchModal, itemCoverPath }
