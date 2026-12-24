// 工作台侧栏本地素材库状态与分页：从 WorkbenchPanel 拆出的自定义 hook。
import { apiGet } from '../shared/api.js'
import { groupLibraryItems } from '../shared/format.js'
import { useCallback, useEffect, useRef, useState } from '../shared/react.js'

export function useWorkbenchLibrary(showToast) {
  const [library, setLibrary] = useState(null)
  const [libLoading, setLibLoading] = useState(false)
  const [libLoadingMore, setLibLoadingMore] = useState(false)
  const [shelfCat, setShelfCat] = useState('all')
  const [shelfSearch, setShelfSearch] = useState('')
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  const refreshLibrary = useCallback(function () {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setLibLoading(true)
    setLibLoadingMore(false)
    return apiGet('/library?summary=1&limit=200&offset=0', { signal }).then(function (r) {
      if (signal.aborted) return
      const items = (r && r.items) || []
      setLibrary({
        categories: (r && r.categories) || [],
        labels: (r && r.labels) || {},
        entries: groupLibraryItems(items),
        total: Number(r && r.total) || items.length,
        loaded: items.length,
      })
    }).catch(function (e) {
      if (!signal.aborted) showToast('读取素材库失败：' + String(e.message || e), 'error')
    }).finally(function () {
      if (signal.aborted) return
      request.current = null
      setLibLoading(false)
    })
  }, [showToast])

  const loadMoreLibrary = useCallback(function () {
    if (request.current || !library || library.loaded >= library.total) return Promise.resolve()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    const offset = Number(library.loaded) || 0
    setLibLoadingMore(true)
    return apiGet('/library?summary=1&limit=200&offset=' + offset, { signal }).then(function (r) {
      if (signal.aborted) return
      const items = (r && r.items) || []
      setLibrary(function (prev) {
        if (!prev || prev.loaded !== offset) return prev
        const merged = { ...prev.entries }
        for (const [category, page] of Object.entries(groupLibraryItems(items))) {
          if (!page.length) continue
          const prior = merged[category] || []
          const seen = new Set(prior.map((item) => item.id))
          merged[category] = prior.slice()
          for (const item of page) {
            if (seen.has(item.id)) continue
            seen.add(item.id)
            merged[category].push(item)
          }
        }
        return Object.assign({}, prev, {
          entries: merged,
          total: items.length ? Number(r.total ?? prev.total) : offset,
          loaded: offset + items.length,
        })
      })
    }).catch(function (e) {
      if (!signal.aborted) showToast('加载更多素材失败：' + String(e.message || e), 'error')
    }).finally(function () {
      if (signal.aborted) return
      request.current = null
      setLibLoadingMore(false)
    })
  }, [library, showToast])

  return {
    library,
    libLoading, libLoadingMore,
    shelfCat, setShelfCat,
    shelfSearch, setShelfSearch,
    refreshLibrary, loadMoreLibrary,
  }
}
