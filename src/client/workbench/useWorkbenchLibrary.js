// 工作台侧栏本地素材库状态与分页：从 WorkbenchPanel 拆出的自定义 hook。
import { apiGet } from '../shared/api.js'
import { CATS } from '../shared/constants.js'
import { groupLibraryItems } from '../shared/format.js'
import { useCallback, useState } from '../shared/react.js'

export function useWorkbenchLibrary(showToast) {
  const [library, setLibrary] = useState(null)
  const [libLoading, setLibLoading] = useState(false)
  const [libLoadingMore, setLibLoadingMore] = useState(false)
  const [shelfCat, setShelfCat] = useState('all')
  const [shelfSearch, setShelfSearch] = useState('')

  const refreshLibrary = useCallback(function () {
    setLibLoading(true)
    return apiGet('/library?summary=1&limit=200&offset=0').then(function (r) {
      const items = (r && r.items) || []
      setLibrary({
        categories: (r && r.categories) || [],
        labels: (r && r.labels) || {},
        entries: groupLibraryItems(items),
        total: Number(r && r.total) || items.length,
        loaded: items.length,
      })
    }).catch(function (e) { showToast('读取素材库失败：' + String(e.message || e), 'error') })
      .finally(function () { setLibLoading(false) })
  }, [showToast])

  const loadMoreLibrary = useCallback(function () {
    if (libLoadingMore || !library) return Promise.resolve()
    const offset = Number(library.loaded) || 0
    setLibLoadingMore(true)
    return apiGet('/library?summary=1&limit=200&offset=' + offset).then(function (r) {
      const items = (r && r.items) || []
      setLibrary(function (prev) {
        if (!prev) return prev
        const existing = prev.entries || {}
        const merged = {}
        CATS.forEach(function (c) { merged[c] = (existing[c] || []).slice() })
        items.forEach(function (item) {
          if (!item || !item.category) return
          if (!merged[item.category]) merged[item.category] = []
          if (!merged[item.category].some(function (x) { return x.id === item.id })) merged[item.category].push(item)
        })
        return Object.assign({}, prev, {
          entries: merged,
          total: Number(r && r.total) || prev.total,
          loaded: (Number(prev.loaded) || 0) + items.length,
        })
      })
    }).catch(function (e) { showToast('加载更多素材失败：' + String(e.message || e), 'error') })
      .finally(function () { setLibLoadingMore(false) })
  }, [library, libLoadingMore, showToast])

  return {
    library, setLibrary,
    libLoading, libLoadingMore,
    shelfCat, setShelfCat,
    shelfSearch, setShelfSearch,
    refreshLibrary, loadMoreLibrary,
  }
}
