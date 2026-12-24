// 工作台历史列表状态、分页与搜索筛选：从 WorkbenchPanel 拆出的自定义 hook。
import { apiGet, isAbortError } from '../shared/api.js'
import { useCallback, useEffect, useRef, useState } from '../shared/react.js'

export function useWorkbenchHistory(showToast, workspace) {
  const [history, setHistory] = useState([])
  const [historyView, setHistoryView] = useState([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyMore, setHistoryMore] = useState(false)
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyFavOnly, setHistoryFavOnly] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false)
  const historyFilterRef = useRef({ query: '', favorite: false })
  const historyFilterReady = useRef(false)
  const historySeqRef = useRef(0)
  const historyAbortRef = useRef(null)
  const recentAbortRef = useRef(null)
  const pageBusy = useRef(false)
  const prevWorkspaceRef = useRef('create')

  const historyRequestUrl = useCallback(function (offset, limit) {
    const f = historyFilterRef.current || {}
    let url = '/history?limit=' + limit + '&offset=' + offset
    if (f.query) url += '&query=' + encodeURIComponent(f.query)
    if (f.favorite) url += '&favorite=1'
    return url
  }, [])

  const refreshHistory = useCallback(function () {
    const seq = ++historySeqRef.current
    if (historyAbortRef.current) {
      try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    historyAbortRef.current = ctrl
    pageBusy.current = true
    setHistoryLoadingMore(false)
    setHistoryLoading(true)
    const f = historyFilterRef.current || {}
    const unfiltered = !f.query && !f.favorite
    if (unfiltered) recentAbortRef.current?.abort()
    return apiGet(historyRequestUrl(0, 30), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (seq !== historySeqRef.current) return
      const items = (r && r.items) || []
      setHistoryView(items)
      setHistoryTotal((r && r.total) || 0)
      setHistoryMore(!!(items.length === 30 && (r.total || 0) > items.length))
      if (unfiltered) setHistory(items)
    }).catch(function (e) {
      if (seq !== historySeqRef.current || isAbortError(e)) return
      showToast('读取历史失败：' + String(e.message || e), 'error')
    }).finally(function () {
      if (seq !== historySeqRef.current) return
      pageBusy.current = false
      setHistoryLoading(false)
    })
  }, [historyRequestUrl, showToast])

  const refreshRecentHistory = useCallback(function () {
    recentAbortRef.current?.abort()
    const ctrl = new AbortController()
    recentAbortRef.current = ctrl
    return apiGet('/history?limit=30&offset=0', { signal: ctrl.signal }).then(function (r) {
      if (!ctrl.signal.aborted) setHistory((r && r.items) || [])
    }).catch(function () { /* 角色库/历史筛选不应阻塞最近生成列表 */ })
  }, [])

  const loadMoreHistory = useCallback(function () {
    if (pageBusy.current || !historyMore) return Promise.resolve()
    pageBusy.current = true
    const seq = historySeqRef.current
    const ctrl = historyAbortRef.current
    const offset = historyView.length
    const f = historyFilterRef.current || {}
    const unfiltered = !f.query && !f.favorite
    setHistoryLoadingMore(true)
    return apiGet(historyRequestUrl(offset, 30), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (seq !== historySeqRef.current) return
      const incoming = (r && r.items) || []
      const merge = function (prev) {
        const seen = new Set(prev.map(function (x) { return x.id }))
        return prev.concat(incoming.filter(function (x) { return !seen.has(x.id) }))
      }
      setHistoryView(merge)
      if (unfiltered) setHistory(merge)
      setHistoryTotal((r && r.total) || 0)
      setHistoryMore(!!(incoming.length === 30 && (r.total || 0) > offset + incoming.length))
    }).catch(function (e) {
      if (seq !== historySeqRef.current || isAbortError(e)) return
      showToast('加载更多历史失败：' + String(e.message || e), 'error')
    }).finally(function () {
      if (seq !== historySeqRef.current) return
      pageBusy.current = false
      setHistoryLoadingMore(false)
    })
  }, [historyRequestUrl, historyView.length, historyMore, showToast])

  useEffect(function () {
    return function () {
      historySeqRef.current++
      recentAbortRef.current?.abort()
      if (historyAbortRef.current) {
        try { historyAbortRef.current.abort() } catch (e) { /* ignore */ }
      }
    }
  }, [])

  // 切换回图片创作时自动刷新历史（例如角色库刚生成过参考图），避免只能手动点刷新。
  useEffect(function () {
    if (prevWorkspaceRef.current === workspace) return
    prevWorkspaceRef.current = workspace
    if (workspace !== 'create') return
    refreshHistory()
    const f = historyFilterRef.current || {}
    if (f.query || f.favorite) refreshRecentHistory()
  }, [workspace, refreshHistory, refreshRecentHistory])

  // 历史搜索/收藏筛选（防抖）；筛选变化后由服务端返回匹配结果。
  useEffect(function () {
    historyFilterRef.current = { query: String(historyQuery || '').trim(), favorite: !!historyFavOnly }
    if (!historyFilterReady.current) { historyFilterReady.current = true; return }
    historySeqRef.current++
    historyAbortRef.current?.abort()
    pageBusy.current = true
    setHistoryLoadingMore(false)
    const timer = setTimeout(function () { refreshHistory() }, 250)
    return function () { clearTimeout(timer) }
  }, [historyQuery, historyFavOnly, refreshHistory])

  return {
    history, setHistory,
    historyView, setHistoryView,
    historyTotal, historyMore,
    historyQuery, setHistoryQuery,
    historyFavOnly, setHistoryFavOnly,
    historyLoading, historyLoadingMore,
    historyFilterRef, refreshHistory, refreshRecentHistory, loadMoreHistory,
  }
}
