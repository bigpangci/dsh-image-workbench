// 工作台提示词模板操作：从 WorkbenchPanel 拆出的闭包工厂。
import { apiDelete, apiPost } from '../shared/api.js'
import { isSelectableMode } from '../shared/constants.js'

export function createWorkbenchTemplates(ctx) {
  const { aspect, aspects, effectiveMode, prompt, resolution, resolutions, setAspect, setDrafts, setEditKind, setMode, setPrompt, setResolution, setStyle, setTemplateDraft, setTemplates, setWorkspace, showToast, style } = ctx
  function applyTemplate(tpl) {
    if (!tpl) return
    const rawMode = tpl.mode === 'style' ? 'style' : (tpl.mode || 'free')
    const legacySheet = rawMode === 'sheet'
    const nextMode = rawMode === 'style' ? 'edit' : (isSelectableMode(rawMode) && !legacySheet ? rawMode : 'free')
    setDrafts(function (prev) { return Object.assign({}, prev, { [effectiveMode]: prompt }) })
    setEditKind(rawMode === 'style' ? 'style' : 'edit')
    setMode(nextMode)
    setPrompt(tpl.prompt || '')
    setStyle(tpl.style || '')
    if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect)
    if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution)
    setWorkspace('create')
    showToast(
      legacySheet
        ? '旧版「设定图 / 三视图」模式已下线，已按自由创作应用模板「' + (tpl.name || '未命名模板') + '」'
        : '已应用模板「' + (tpl.name || '未命名模板') + '」',
      'success',
    )
  }

  function openSaveTemplate() {
    if (!String(prompt || '').trim()) {
      showToast('先填写提示词再保存模板', 'error')
      return
    }
    setTemplateDraft({
      name: String(prompt || '').trim().slice(0, 30),
      mode: effectiveMode,
      prompt: String(prompt || '').trim(),
      style: style || '',
      aspect: aspect || '',
      resolution: resolution || '',
    })
  }

  async function saveTemplateDraft(draft) {
    try {
      const r = await apiPost('/templates', draft)
      if (r && Array.isArray(r.items)) setTemplates(r.items)
      else if (r && r.template) setTemplates(function (prev) { return [r.template].concat(prev) })
      showToast('提示词模板已保存', 'success')
    } catch (e) {
      showToast('保存模板失败：' + String((e && e.message) || e), 'error')
      throw e
    }
  }

  async function toggleTemplateFavorite(tpl) {
    if (!tpl) return
    try {
      const r = await apiPost('/templates/' + encodeURIComponent(tpl.id) + '/favorite', { favorite: !tpl.favorite })
      if (r && Array.isArray(r.items)) setTemplates(r.items)
      else setTemplates(function (prev) { return prev.map(function (x) { return x.id === tpl.id ? Object.assign({}, x, { favorite: !tpl.favorite }) : x }) })
      showToast(tpl.favorite ? '已取消收藏模板' : '已收藏模板', 'success')
    } catch (e) { showToast('收藏模板失败：' + String((e && e.message) || e), 'error') }
  }

  async function deleteTemplate(tpl) {
    if (!tpl) return
    try {
      const r = await apiDelete('/templates/' + encodeURIComponent(tpl.id))
      if (r && Array.isArray(r.items)) setTemplates(r.items)
      else setTemplates(function (prev) { return prev.filter(function (x) { return x.id !== tpl.id }) })
      showToast('已删除模板「' + (tpl.name || '未命名模板') + '」', 'success')
    } catch (e) { showToast('删除模板失败：' + String((e && e.message) || e), 'error') }
  }
  return { applyTemplate, openSaveTemplate, saveTemplateDraft, toggleTemplateFavorite, deleteTemplate }
}
