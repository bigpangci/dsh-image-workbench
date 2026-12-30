// 工作台参考选择、对话带入与生成动作：从 WorkbenchPanel 拆出的闭包工厂。
import { requestFillChat, sessionJobKey } from '../session.js'
import { ACTIVE_CREATE_JOB_KEY, apiPost, prepareReferenceDataUrl, taskStore, writeStoredJob } from '../shared/api.js'
import { resultChatIntent, slotLabel } from '../shared/format.js'
import { galRefDescription } from '../shared/gallery.js'
import { historyImagePath, libraryPath } from '../shared/paths.js'
import { activeRefsOf, lineageOfRefs, refPayload, slotForShelfAsset } from '../shared/slots.js'

export function createWorkbenchCreateActions(ctx) {
  const { activeRefs, activeSessionId, addRef, aspect, composition, count, defaults, effectiveMode, flushContext, genConfirm, job, maxRefs, modeDef, modeLabel, openConversation, projectId, presetId, roleOverrides, shotId, prompt, requirement, resolution, setJob, setTargetSlot, setUploading, setWorkspace, showToast, slots, style, targetSlot, transparent } = ctx
  function pickHistoryEntry(record, index) {
    if (!record || !record.files || !record.files[index]) {
      showToast('这条生成结果没有可用图片', 'error')
      return
    }
    const prompt = String(record.prompt || '').trim()
    const ref = {
      uid: 'history:' + record.id + ':' + index,
      type: 'history',
      historyId: record.id,
      index: index,
      name: prompt ? (prompt.length > 26 ? prompt.slice(0, 26) + '…' : prompt) : ('生成结果 ' + (index + 1)),
      label: '生成结果 ' + (index + 1),
      description: prompt,
      path: historyImagePath(record.id, index),
    }
    addRef(targetSlot, ref)
    showToast('已加入「' + slotLabel(targetSlot) + '」槽位', 'success')
  }

  function markLibraryUsed(category, id) {
    if (!category || !id) return
    apiPost('/library/' + encodeURIComponent(category) + '/' + encodeURIComponent(id) + '/use', {}).catch(function () { /* 使用记录不影响主流程 */ })
  }

  function pickEntry(entry) {
    const slot = slotForShelfAsset('library', entry && entry.category, targetSlot, modeDef)
    const ref = {
      uid: 'library:' + entry.category + ':' + entry.id,
      type: 'library',
      category: entry.category,
      id: entry.id,
      file: entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '',
      name: entry.name,
      label: entry.name,
      description: entry.description || '',
      path: libraryPath(entry),
    }
    const current = slots[slot] || []
    const existing = current.some(function (r) { return r && r.uid === ref.uid })
    const full = !existing && slot !== 'base' && maxRefs > 0 && activeRefsOf(slots, modeDef).length >= maxRefs
    addRef(slot, ref)
    if (typeof setTargetSlot === 'function') setTargetSlot(slot)
    markLibraryUsed(entry.category, entry.id)
    if (existing) showToast('已从「' + slotLabel(slot) + '」槽位移除', 'info')
    else if (!full) showToast('已加入「' + slotLabel(slot) + '」槽位', 'success')
  }

  function useLibraryEntry(entry) {
    if (!entry) return
    const uid = 'library:' + entry.category + ':' + entry.id
    const current = slots[targetSlot] || []
    if (current.some(function (r) { return r.uid === uid })) {
      markLibraryUsed(entry.category, entry.id)
      setWorkspace('create')
      showToast('该素材已在「' + slotLabel(targetSlot) + '」槽位', 'info')
      return
    }
    pickEntry(entry)
    setWorkspace('create')
    showToast('已加入「' + slotLabel(targetSlot) + '」槽位', 'success')
  }

  async function pickGallery(item, dataUrl, fileName) {
    try {
      const slot = slotForShelfAsset('gallery', item && item.lib, targetSlot, modeDef)
      if (maxRefs > 0 && activeRefsOf(slots, modeDef).length >= maxRefs) {
        showToast('参考图最多 ' + maxRefs + ' 张', 'error')
        return
      }
      const r = await apiPost('/upload-ref', { name: fileName, dataUrl: dataUrl })
      const rawLabel = item.title || '在线参考'
      const ref = {
        uid: 'upload:' + r.ref.id,
        type: 'upload',
        tmpId: r.ref.id,
        name: item.title || fileName,
        label: item.lib === 'face' ? '发型·' + rawLabel : rawLabel,
        description: galRefDescription(item),
        path: r.ref.urlPath,
        online: true,
      }
      addRef(slot, ref)
      if (typeof setTargetSlot === 'function') setTargetSlot(slot)
      showToast('已加入「' + slotLabel(slot) + '」槽位（在线参考仅作临时使用）', 'success')
    } catch (e) {
      showToast('添加在线参考失败：' + String(e.message || e), 'error')
    }
  }

  function startFillChat(pending) {
    if (!pending || (!String(pending.text || '').trim() && !(pending.fileSpecs && pending.fileSpecs.length))) {
      showToast('先填写提示词或添加参考图', 'error')
      return
    }
    if (typeof openConversation !== 'function') {
      showToast('当前环境无法切换对话面板，请手动复制提示词', 'error')
      return
    }
    if (typeof flushContext === 'function') flushContext()
    requestFillChat(pending, openConversation)
  }

  function fillCurrentToChat(mode) {
    const full = mode === 'full'
    const specs = activeRefs.filter(function (r) { return r.path }).map(function (r, i) {
      return { path: r.path, name: (r.role || 'ref') + '-' + (i + 1) + '-' + (r.name || 'image') }
    })
    const rawPrompt = String(prompt || '').trim()
    const briefMode = modeLabel || (effectiveMode === 'free' ? '自由创作' : effectiveMode)
    const text = full
      ? ((composition && composition.fullPrompt) || rawPrompt)
      : [
        '用当前工作台草稿继续创作' + (effectiveMode && effectiveMode !== 'free' && briefMode ? '（模式：' + briefMode + '）' : '') + (rawPrompt ? '：' + rawPrompt : ''),
        specs.length
          ? '已附带 ' + specs.length + ' 张工作台参考图；请先读取工作台上下文，保持角色、参考图、画风与参数一致。'
          : '请先读取工作台上下文，保持当前模式、画风与参数一致。',
      ].join('\n')
    startFillChat({ text: text, fileSpecs: specs })
  }

  function fillRecordToChat(record) {
    if (!record) return
    const specs = record.files && record.files[0]
      ? [{ path: historyImagePath(record.id, 0), name: 'result-' + String(record.id).slice(-8) }]
      : []
    startFillChat({ text: resultChatIntent(record), fileSpecs: specs })
  }

  function libraryRefOf(entry) {
    return {
      uid: 'library:' + entry.category + ':' + entry.id,
      type: 'library',
      category: entry.category,
      id: entry.id,
      file: entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '',
      name: entry.name,
      label: entry.name,
      description: entry.description || '',
      path: libraryPath(entry),
    }
  }

  function dropRefToSlot(slot, payload) {
    if (!slot || !payload || typeof payload !== 'object') return false
    if (payload.kind === 'library' && payload.entry && payload.entry.category && payload.entry.id) {
      const entry = payload.entry
      const ref = libraryRefOf(entry)
      const current = slots[slot] || []
      if (!current.some(function (r) { return r && r.uid === ref.uid })) addRef(slot, ref)
      markLibraryUsed(entry.category, entry.id)
      if (typeof setTargetSlot === 'function') setTargetSlot(slot)
      showToast('已把「' + (entry.name || '素材') + '」加入「' + slotLabel(slot) + '」槽位', 'success')
      return true
    }
    if (payload.kind === 'history' && payload.id) {
      const index = Math.max(0, Number(payload.index) || 0)
      const promptText = String(payload.prompt || '').trim()
      const ref = {
        uid: 'history:' + payload.id + ':' + index,
        type: 'history',
        historyId: payload.id,
        index: index,
        name: payload.name || (promptText ? (promptText.length > 26 ? promptText.slice(0, 26) + '…' : promptText) : ('生成结果 ' + (index + 1))),
        label: '生成结果 ' + (index + 1),
        description: promptText,
        path: historyImagePath(payload.id, index),
      }
      const current = slots[slot] || []
      if (!current.some(function (r) { return r && r.uid === ref.uid })) addRef(slot, ref)
      if (typeof setTargetSlot === 'function') setTargetSlot(slot)
      showToast('已把生成结果加入「' + slotLabel(slot) + '」槽位', 'success')
      return true
    }
    return false
  }

  async function uploadFiles(files, forcedSlot, replaceUid) {
    const list = files || []
    if (!list.length) return
    const slot = forcedSlot || targetSlot
    setUploading(true)
    let added = 0
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i]
        if (!/^image\//.test(file.type)) { showToast('只支持图片文件', 'error'); continue }
        if (file.size > 30 * 1024 * 1024) { showToast('单张图片不能超过 30MB：' + file.name, 'error'); continue }
        try {
          const dataUrl = await prepareReferenceDataUrl(file)
          const r = await apiPost('/upload-ref', { name: file.name, dataUrl: dataUrl })
          const ref = {
            uid: 'upload:' + r.ref.id,
            type: 'upload',
            tmpId: r.ref.id,
            name: r.ref.name,
            label: r.ref.name,
            path: r.ref.urlPath,
          }
          if (replaceUid) {
            if (!ctx.replaceUploadedRef(slot, replaceUid, ref)) {
              showToast('参考图已变更，请重新选择要替换的图片', 'info')
              return
            }
            showToast('已替换「' + slotLabel(slot) + '」参考图', 'success')
            return
          }
          addRef(slot, ref)
          added++
        } catch (e) {
          showToast('上传失败：' + String(e.message || e), 'error')
        }
      }
      if (added) showToast('已添加 ' + added + ' 张参考图到「' + slotLabel(slot) + '」', 'success')
    } finally { setUploading(false) }
  }

  async function generate() {
    if (job && (job.status === 'running' || job.status === 'submitting')) return
    const validation = composition && composition.validation
    if (!validation || !validation.ok) {
      showToast((validation && validation.errors && validation.errors[0]) || '请先补全提示词与必填参考图', 'error')
      return
    }
    const lineage = lineageOfRefs(activeRefs)
    const payload = {
      sessionId: activeSessionId,
      mode: effectiveMode,
      prompt: prompt,
      requirement: requirement,
      style: style,
      projectId: projectId,
      shotId: shotId || '',
      presetId: presetId || '',
      aspect: aspect,
      resolution: resolution,
      count: count,
      background: transparent ? 'transparent' : (defaults.background || 'opaque'),
      watermark: defaults.watermark !== false,
      refs: activeRefs.map(refPayload),
      ...(roleOverrides && Object.keys(roleOverrides).length ? { roleOverrides } : {}),
    }
    if (lineage) Object.assign(payload, lineage)
    setJob({ id: '', status: 'submitting', stage: '准备执行提示词…', items: [], count: count })
    try {
      const previewRes = await apiPost('/workbench/generate/preview', payload)
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setJob(null)
      genConfirm.open({
        title: '确认本次生成',
        subtitle: '请核对将发送给模型的提示词与参数，确认后才会提交任务',
        preview: previewRes.preview,
        referencePaths: activeRefs.map(ref => ref.path || ''),
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: '确认生成 ' + payload.count + ' 张',
        onCancel: function () { setJob(null); taskStore.set('create', null) },
        onConfirm: async function (token, opts) {
          setJob({ id: '', status: 'submitting', stage: '提交任务…', items: [], count: payload.count })
          try {
            const r = await apiPost('/workbench/generate', Object.assign({}, payload, { confirmToken: token, budgetOverride: !!(opts && opts.budgetOverride) }))
            if (!r || !r.jobId) throw new Error('接口没有返回任务 ID')
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: payload.count, savedAt: Date.now() })
            const nextJob = { id: r.jobId, status: 'running', stage: '准备中…', items: [], count: payload.count }
            setJob(nextJob)
            taskStore.set('create', { id: r.jobId, status: 'running', stage: '准备中…', count: payload.count, sessionId: activeSessionId })
          } catch (e) {
            setJob(null)
            taskStore.set('create', null)
            throw e
          }
        },
      })
    } catch (e) {
      setJob(null)
      taskStore.set('create', null)
      showToast('准备生成失败：' + String(e.message || e), 'error')
    }
  }

  async function cancel() {
    if (!job || !job.id) return
    try {
      await apiPost('/job/cancel', { id: job.id })
      showToast('已请求取消', 'info')
    } catch (e) { showToast(String(e.message || e), 'error') }
  }
  return { pickHistoryEntry, markLibraryUsed, pickEntry, useLibraryEntry, pickGallery, startFillChat, fillCurrentToChat, fillRecordToChat, dropRefToSlot, uploadFiles, generate, cancel }
}
