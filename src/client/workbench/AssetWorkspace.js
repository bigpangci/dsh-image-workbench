// 素材创作工作区（裁切 / 主体检测 / 提取）。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { resolveActiveSessionId, sleepMs } from '../session.js'
import { apiGet, apiPost, cx, fileToDataUrl } from '../shared/api.js'
import { ASSET_TYPES, CAT_LABELS } from '../shared/constants.js'
import { presetDisplayName } from '../shared/config-model.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath } from '../shared/paths.js'
import { React, h, useEffect, useMemo, useRef, useState } from '../shared/react.js'
import { Field, Icon, Img, useGenerateConfirm } from '../shared/ui.js'

function clamp01(v) { return Math.max(0, Math.min(1, v)) }

function suggestAssetName(value, fallback) {
  const raw = String(value || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s+/g, ' ').trim()
  const first = raw.split(/[，,。；;：:\n\r]/)[0].trim()
  const short = (first || raw).slice(0, 16)
  return short || fallback || ''
}

function loadImageDataUrl(dataUrl) {
  return new Promise(function (resolve, reject) {
    const img = new Image()
    img.onload = function () { resolve(img) }
    img.onerror = function () { reject(new Error('图片加载失败，无法裁剪')) }
    img.src = dataUrl
  })
}

function cornerBackground(data, w, h) {
  const pts = []
  const patch = Math.max(1, Math.min(4, Math.floor(Math.min(w, h) / 16)))
  for (let y = 0; y < patch; y++) {
    for (let x = 0; x < patch; x++) {
      pts.push([x, y], [w - 1 - x, y], [x, h - 1 - y], [w - 1 - x, h - 1 - y])
    }
  }
  let r = 0, g = 0, b = 0
  for (const p of pts) {
    const i = (p[1] * w + p[0]) * 4
    r += data[i]; g += data[i + 1]; b += data[i + 2]
  }
  return { r: r / pts.length, g: g / pts.length, b: b / pts.length }
}

async function detectSubjectBox(sourceDataUrl, tolerance) {
  const img = await loadImageDataUrl(sourceDataUrl)
  const scale = Math.min(1, 720 / Math.max(1, img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, w, h)
  const image = ctx.getImageData(0, 0, w, h)
  const data = image.data
  const bg = cornerBackground(data, w, h)
  const tol = Math.max(8, Math.min(220, Number(tolerance) || 40))
  const tol2 = tol * tol
  let minX = w, minY = h, maxX = -1, maxY = -1, count = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4
      const dr = data[p] - bg.r
      const dg = data[p + 1] - bg.g
      const db = data[p + 2] - bg.b
      if (dr * dr + dg * dg + db * db > tol2 && data[p + 3] > 10) {
        count++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (count < w * h * 0.005 || maxX < minX || maxY < minY) return null
  const bw = (maxX - minX + 1) / w
  const bh = (maxY - minY + 1) / h
  if (bw < 0.03 || bh < 0.03 || bw * bh > 0.96) return null
  const pad = 0.015
  const x = clamp01(minX / w - pad)
  const y = clamp01(minY / h - pad)
  const ww = Math.min(1 - x, bw + pad * 2)
  const hh = Math.min(1 - y, bh + pad * 2)
  return { x: x, y: y, w: ww, h: hh }
}

async function ensureTransparentPngDataUrl(sourceDataUrl) {
  const img = await loadImageDataUrl(sourceDataUrl)
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  if (!w || !h) throw new Error('图片尺寸无效，无法转换为 PNG')
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas，无法转换为 PNG')
  ctx.drawImage(img, 0, 0)
  // Seedream 5.0 透明背景要求输入 PNG 至少有一个透明像素；清掉左上角 1px，避免整图不透明被拒绝。
  ctx.clearRect(0, 0, 1, 1)
  return canvas.toDataURL('image/png')
}

async function cropBoxDataUrl(sourceDataUrl, box) {
  const img = await loadImageDataUrl(sourceDataUrl)
  const sx = Math.max(0, Math.round(box.x * img.naturalWidth))
  const sy = Math.max(0, Math.round(box.y * img.naturalHeight))
  const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(box.w * img.naturalWidth)))
  const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(box.h * img.naturalHeight)))
  const canvas = document.createElement('canvas')
  canvas.width = sw
  canvas.height = sh
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas，无法裁剪')
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
  return canvas.toDataURL('image/png')
}

function AssetWorkspace(props) {
  const history = props.history || []
  const onRefresh = props.onRefresh
  const toast = props.toast
  const assetPresets = Array.isArray(props.presets) ? props.presets : []
  const [modelPresetId, setModelPresetId] = useState('')
  const assetPresetId = modelPresetId || props.activePresetId || (assetPresets[0] && assetPresets[0].id) || ''
  const [source, setSource] = useState(null)
  const [assetType, setAssetType] = useState('outfitSet')
  const [boxes, setBoxes] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [name, setName] = useState('')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [taskRunning, setTaskRunning] = useState(false)
  const [savingStage, setSavingStage] = useState('')
  const [roleBusy, setRoleBusy] = useState(false)
  const [sourceBusy, setSourceBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [dragBox, setDragBox] = useState(null)
  const [transparentBg, setTransparentBg] = useState(true)
  const [extractMethod, setExtractMethod] = useState('generate')
  const [layerMaxImages, setLayerMaxImages] = useState(3)
  const [detectBusy, setDetectBusy] = useState(false)
  const stageRef = useRef(null)
  const dragRef = useRef(null)
  const fileRef = useRef(null)
  const genConfirm = useGenerateConfirm()

  const typeDef = useMemo(function () {
    return ASSET_TYPES.find(function (t) { return t.id === assetType }) || ASSET_TYPES[0]
  }, [assetType])
  const selectedBox = boxes.find(function (b) { return b.id === selectedId }) || null
  const selectedPreset = assetPresets.find(function (p) { return p && p.id === assetPresetId }) || null
  const canLayer = !!(selectedPreset && selectedPreset.capabilitiesResolved && selectedPreset.capabilitiesResolved.supportsLayerDecomposition === true)
  const effectiveMethod = extractMethod === 'layer' && canLayer && typeDef.layerSupported !== false ? 'layer' : 'generate'
  const historyItems = useMemo(function () {
    return history.filter(function (r) { return r && r.status === 'done' && r.files && r.files[0] }).slice(0, 8)
  }, [history])

  async function refreshAll(silent) {
    if (!onRefresh) return
    if (!silent) setRefreshing(true)
    try { await onRefresh() } finally { if (!silent) setRefreshing(false) }
  }

  useEffect(function () {
    if (typeof props.onRunningChange === 'function') props.onRunningChange(taskRunning)
    return function () {
      if (typeof props.onRunningChange === 'function') props.onRunningChange(false)
    }
  }, [taskRunning])

  // 进入素材创作时自动拉取最新「最近生成结果」与本地素材库，避免看到旧列表。
  useEffect(function () {
    if (onRefresh) onRefresh()
  }, [])

  function resetSource(nextSource, suggestedName) {
    setSource(nextSource)
    setBoxes([])
    setSelectedId('')
    setDragBox(null)
    dragRef.current = null
    if (suggestedName !== undefined) setName(suggestedName)
  }

  function onSourceFile(ev) {
    const file = ev.target.files && ev.target.files[0]
    ev.target.value = ''
    if (!file) return
    if (!/^image\//.test(file.type)) { toast('只支持图片文件', 'error'); return }
    if (file.size > 30 * 1024 * 1024) { toast('单张图片不能超过 30MB', 'error'); return }
    setSourceBusy(true)
    fileToDataUrl(file).then(function (dataUrl) {
      const base = file.name.replace(/\.[^.]+$/, '') || '素材原图'
      resetSource({ dataUrl: dataUrl, name: file.name, baseName: base }, base)
      toast('已载入源图，可在图上拖拽框选区域', 'success')
    }).catch(function (e) { toast('读取图片失败：' + String(e.message || e), 'error') })
      .finally(function () { setSourceBusy(false) })
  }

  async function pickHistory(record) {
    if (sourceBusy) return
    setSourceBusy(true)
    try {
      const res = await fetch(historyImagePath(record.id, 0), { credentials: 'same-origin', cache: 'no-store' })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const blob = await res.blob()
      const dataUrl = await fileToDataUrl(blob)
      const base = suggestAssetName(record.prompt, '生成结果-' + String(record.id).slice(-6))
      resetSource({ dataUrl: dataUrl, name: 'result.png', baseName: base }, base)
      toast('已使用生成结果作为源图', 'success')
    } catch (e) {
      toast('载入生成结果失败：' + String(e.message || e), 'error')
    } finally { setSourceBusy(false) }
  }

  function clampPoint(ev) {
    const rect = stageRef.current.getBoundingClientRect()
    return {
      x: clamp01((ev.clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((ev.clientY - rect.top) / Math.max(1, rect.height)),
    }
  }

  function onPointerDown(ev) {
    if (ev.button !== 0 || !source || !stageRef.current) return
    if (ev.target && ev.target.closest && ev.target.closest('.iwb-box')) return
    const p = clampPoint(ev)
    dragRef.current = { start: p }
    try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch (e) { /* ignore */ }
    setDragBox({ x1: p.x, y1: p.y, x2: p.x, y2: p.y })
    setSelectedId('')
  }

  function onPointerMove(ev) {
    if (!dragRef.current || !stageRef.current) return
    const p = clampPoint(ev)
    setDragBox({ x1: dragRef.current.start.x, y1: dragRef.current.start.y, x2: p.x, y2: p.y })
  }

  function onPointerUp(ev) {
    if (!dragRef.current || !stageRef.current) return
    const p = clampPoint(ev)
    const start = dragRef.current.start
    dragRef.current = null
    try { ev.currentTarget.releasePointerCapture(ev.pointerId) } catch (e) { /* ignore */ }
    setDragBox(null)
    const x = Math.min(start.x, p.x)
    const y = Math.min(start.y, p.y)
    const w = Math.abs(p.x - start.x)
    const h = Math.abs(p.y - start.y)
    if (w < 0.015 || h < 0.015) return
    const id = 'box-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
    setBoxes(function (prev) {
      const box = {
        id: id, x: x, y: y, w: w, h: h,
        name: '部件 ' + (prev.length + 1),
        typeLabel: typeDef.label,
      }
      return prev.concat([box])
    })
    setSelectedId(id)
  }

  function updateBox(id, patch) {
    setBoxes(function (prev) { return prev.map(function (b) { return b.id === id ? Object.assign({}, b, patch) : b }) })
  }

  function removeBox(id) {
    setBoxes(function (prev) { return prev.filter(function (b) { return b.id !== id }) })
    if (selectedId === id) setSelectedId('')
  }

  function buildMeta() {
    return {
      category: typeDef.category,
      name: String(name || '').trim() || (source && source.baseName) || '未命名素材',
      tags: tags,
      description: description,
    }
  }

  async function saveOriginal() {
    if (!source || saving) return
    setSaving(true)
    try {
      const meta = buildMeta()
      const res = await apiPost('/library/save', {
        category: meta.category,
        name: meta.name,
        tags: meta.tags,
        description: meta.description,
        assetType: typeDef.id,
        images: [{ name: source.name || '原图', dataUrl: source.dataUrl }],
      })
      toast('已保存原图到本地素材库', 'success')
      if (props.onSaved) props.onSaved(res && res.entry)
      await refreshAll(true)
    } catch (e) {
      toast('保存失败：' + String(e.message || e), 'error')
    } finally { setSaving(false) }
  }

  async function createRoleFromSource() {
    if (!source || roleBusy || saving) return
    setRoleBusy(true)
    try {
      const roleName = String(name || '').trim() || source.baseName || '未命名角色'
      const res = await apiPost('/roles', {
        name: roleName,
        appearance: String(description || '').trim(),
        tags: String(tags || '').trim(),
        status: '草稿',
        note: '从素材创作源图创建',
        refs: [{
          name: source.name || 'source.png',
          label: '素材参考图',
          refRole: 'face',
          primary: true,
          dataUrl: source.dataUrl,
        }],
      })
      if (!res || !res.role) throw new Error('接口没有返回角色')
      toast('已创建角色「' + res.role.name + '」，可在「角色库」继续编辑或生成头像 / 全身图 / 转面板 / 表情', 'success')
      if (props.onRoleCreated) props.onRoleCreated(res.role)
    } catch (e) {
      toast('创建角色失败：' + String(e.message || e), 'error')
    } finally { setRoleBusy(false) }
  }

  async function autoDetectBox() {
    if (!source || detectBusy) return
    setDetectBusy(true)
    try {
      const box = await detectSubjectBox(source.dataUrl, 40)
      if (!box) {
        toast('没有检测到明显主体：背景可能较复杂，请手动拖拽框选', 'info')
        return
      }
      const id = 'box-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
      setBoxes(function (prev) { return prev.concat([{ id: id, x: box.x, y: box.y, w: box.w, h: box.h, name: '主体', typeLabel: typeDef.label }]) })
      setSelectedId(id)
      toast('已自动框选主体，可继续手动调整或直接提取', 'success')
    } catch (e) {
      toast('自动框选失败：' + String(e.message || e), 'error')
    } finally { setDetectBusy(false) }
  }

  async function pollExtractJob(jobId, meta, transparent) {
    setSaving(true)
    try {
      let job = null
      let failures = 0
      for (;;) {
        setSavingStage('AI 提取中…')
        try {
          job = await apiGet('/job?id=' + encodeURIComponent(jobId))
          failures = 0
        } catch (e) {
          if (e && e.status === 404) throw new Error('提取任务不存在（可能已过期）')
          failures++
          if (failures >= 5) throw e
          await sleepMs(Math.min(5000, 700 * Math.pow(2, failures - 1)))
          continue
        }
        if (!job || job.status !== 'running') break
        if (job.stage) setSavingStage(job.stage)
        await sleepMs(700)
      }
      if (!job || job.status !== 'done') {
        const cancelled = job && job.status === 'cancelled'
        const err = new Error(cancelled ? '已取消 AI 提取' : ((job && job.error) || 'AI 提取失败'))
        err.cancelled = cancelled
        throw err
      }
        const result = job.result && typeof job.result === 'object' ? job.result : {}
      const layerNote = result.method === 'layer' ? '（图层拆分 · ' + (result.layers || 0) + ' 个图层）' : (transparent ? '（透明背景 PNG）' : '')
      toast('AI 已提取并保存素材「' + (result.name || meta.name) + '」到「' + (CAT_LABELS[meta.category] || meta.category) + '」' + layerNote, 'success')
      setBoxes([])
      setSelectedId('')
      if (props.onSaved) props.onSaved({ category: result.category || meta.category, id: result.entryId, entryId: result.entryId, name: result.name || meta.name })
      await refreshAll(true)
    } catch (e) {
      if (e && e.cancelled) toast(String(e.message || e), 'info')
      else toast('AI 提取失败：' + String(e.message || e), 'error')
    } finally {
      setTaskRunning(false)
      setSaving(false)
      setSavingStage('')
    }
  }

  async function saveExtracted() {
    if (!source || saving) return
    setSaving(true)
    setSavingStage('准备参考图…')
    try {
      const meta = buildMeta()
      let dataUrl = source.dataUrl
      if (boxes.length > 0) {
        const minX = Math.min.apply(null, boxes.map(function (b) { return b.x }))
        const minY = Math.min.apply(null, boxes.map(function (b) { return b.y }))
        const maxX = Math.max.apply(null, boxes.map(function (b) { return b.x + b.w }))
        const maxY = Math.max.apply(null, boxes.map(function (b) { return b.y + b.h }))
        dataUrl = await cropBoxDataUrl(source.dataUrl, { x: minX, y: minY, w: maxX - minX, h: maxY - minY })
      }
      if (transparentBg || effectiveMethod === 'layer') {
        setSavingStage('转换透明背景源图…')
        dataUrl = await ensureTransparentPngDataUrl(dataUrl)
      }
      const previewRes = await apiPost('/library/extract/preview', {
        dataUrl: dataUrl,
        assetType: typeDef.id,
        background: transparentBg ? 'transparent' : 'opaque',
        method: effectiveMethod,
        maxImages: effectiveMethod === 'layer' ? layerMaxImages : undefined,
        name: meta.name,
        tags: meta.tags,
        description: meta.description,
        sourceName: source.name || '源图',
        presetId: assetPresetId || undefined,
        sessionId: resolveActiveSessionId(),
      })
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      setSaving(false)
      setSavingStage('')
      genConfirm.open({
        title: '确认 AI 提取' + (previewRes.preview && previewRes.preview.label ? ' · ' + previewRes.preview.label : '') + (previewRes.preview && previewRes.preview.method === 'layer' ? '（图层拆分）' : ''),
        subtitle: previewRes.preview && previewRes.preview.method === 'layer'
          ? '请核对将发送给模型的图层拆分提示词与最多图层数；确认后按实际返回图层计费并保存到素材库'
          : '请核对将发送给模型的提示词与输出参数，确认后才会开始提取并保存到素材库',
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: '确认并提取',
        note: '确认后会调用当前生图模型提取素材并写入本地素材库，可能产生费用。',
        onCancel: function () { setSaving(false); setSavingStage('') },
        onConfirm: async function (token, opts) {
          setSaving(true)
          setSavingStage('提交提取任务…')
          let started
          try {
            started = await apiPost('/library/extract', { confirmToken: token, sessionId: resolveActiveSessionId(), budgetOverride: !!(opts && opts.budgetOverride) })
            if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
          } catch (e) {
            setSaving(false)
            setSavingStage('')
            throw e
          }
          setTaskRunning(true)
          pollExtractJob(started.jobId, meta, transparentBg)
          return started
        },
      })
    } catch (e) {
      setSaving(false)
      setSavingStage('')
      toast('AI 提取准备失败：' + String(e.message || e), 'error')
    }
  }

  function dragStyle(d) {
    const x = Math.min(d.x1, d.x2)
    const y = Math.min(d.y1, d.y2)
    return {
      left: (x * 100) + '%',
      top: (y * 100) + '%',
      width: (Math.abs(d.x2 - d.x1) * 100) + '%',
      height: (Math.abs(d.y2 - d.y1) * 100) + '%',
    }
  }

  return h(React.Fragment, null, [
    h('div', { key: 'layout', className: 'iwb-asset-layout' }, [
    h('aside', { key: 'src', className: 'iwb-side' }, [
      h('div', { key: 'hd', className: 'iwb-side-head' }, [
        h('div', { key: 't' }, [
          h('div', { key: 'a', className: 'iwb-side-title' }, props.embedded ? '源图' : 'AI 提取素材'),
          h('div', { key: 'b', className: 'iwb-side-sub' }, props.embedded ? '上传或选择生成结果' : '上传或选一张生成结果；AI 提取素材会调用生图模型、可能计费，并写入本地素材库'),
        ]),
        h('button', {
          key: 'u', type: 'button', className: 'iwb-btn small', disabled: sourceBusy,
          onClick: function () { if (fileRef.current) fileRef.current.click() },
        }, [h(Icon, { key: 'i', name: 'upload', size: 13 }), sourceBusy ? '载入中…' : '上传']),
        h('input', { key: 'f', ref: fileRef, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: onSourceFile }),
      ]),
      h('div', { key: 'sourcebox', className: 'iwb-asset-source-box' }, [
        source
          ? h('div', { key: 'cur', className: 'iwb-source-card' }, [
            h('img', { key: 'im', src: source.dataUrl, alt: source.name || '源图' }),
            h('div', { key: 'm', className: 'iwb-row' }, [
              h('span', { key: 'n', className: 'iwb-asset-name', style: { flex: 1 }, title: source.name || '源图' }, source.name || '源图'),
              h('button', { key: 'x', type: 'button', className: 'iwb-btn tiny', onClick: function () { resetSource(null, '') } }, '清除'),
            ]),
          ])
          : h('div', { key: 'empty', className: 'iwb-empty' }, [
            h('div', { key: 'a' }, '还没有源图'),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击上方「上传」选择图片'),
          ]),
      ]),
      h('div', { key: 'histt', className: 'iwb-asset-recent-head' }, [
        h('span', { key: 't', className: 'iwb-asset-recent-title' }, '最近生成结果'),
        h('button', {
          key: 'r', type: 'button', className: 'iwb-btn tiny', disabled: refreshing,
          title: '刷新最近生成结果与本地素材库',
          onClick: function () { refreshAll(false) },
        }, refreshing ? '刷新中…' : '刷新'),
      ]),
      h('div', { key: 'list', className: 'iwb-shelf-list' },
        historyItems.length === 0
          ? [h('div', { key: 'h0', className: 'iwb-empty-sub' }, '暂无生成结果')]
          : historyItems.map(function (r) {
            return h('button', {
              key: r.id, type: 'button', className: 'iwb-asset-card',
              title: r.prompt || '',
              onClick: function () { pickHistory(r) },
            }, [
              h('div', { key: 'th', className: 'iwb-asset-thumb' }, h(Img, { path: historyImagePath(r.id, 0), alt: r.prompt || '' })),
              h('div', { key: 'm', className: 'iwb-asset-meta' }, [
                h('div', { key: 'n', className: 'iwb-asset-name', title: r.prompt || '生成结果' }, r.prompt || '生成结果'),
                h('div', { key: 't', className: 'iwb-asset-tag' }, formatTime(r.createdAt || r.updatedAt)),
              ]),
            ])
          })
      ),
    ]),
    h('main', { key: 'stage', className: 'iwb-canvas' }, [
      h('div', { key: 'hd', className: 'iwb-section-head' }, [
        h('div', { key: 'l' }, [
          h('span', { key: 'a', className: 'iwb-section-title' }, '区域选择'),
          h('span', { key: 'b', className: 'iwb-section-sub', title: source ? '在图上按住拖拽框选要提取的范围；提取时合并裁切' : '' }, boxes.length ? '已框选 ' + boxes.length + ' 个区域' : (source ? '拖拽框选要提取的范围' : '载入源图后可框选')),
        ]),
        h('div', { key: 'r', className: 'iwb-row' }, [
          source ? h('button', { key: 'auto', type: 'button', className: 'iwb-btn tiny', disabled: detectBusy, onClick: autoDetectBox }, detectBusy ? '检测中…' : '自动框选主体') : null,
          boxes.length ? h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny', onClick: function () { setBoxes([]); setSelectedId('') } }, '清空框选') : null,
        ]),
      ]),
      h('div', { key: 'body', className: 'iwb-asset-stage' }, source
        ? h('div', {
          key: 'canvas', className: 'iwb-asset-stage-canvas', ref: stageRef,
          onPointerDown: onPointerDown, onPointerMove: onPointerMove, onPointerUp: onPointerUp, onPointerCancel: onPointerUp,
        }, [
          h('img', { key: 'img', src: source.dataUrl, alt: source.name || '源图', draggable: false }),
          boxes.map(function (box) {
            return h('div', {
              key: box.id,
              className: cx('iwb-box', selectedId === box.id && 'active'),
              style: { left: (box.x * 100) + '%', top: (box.y * 100) + '%', width: (box.w * 100) + '%', height: (box.h * 100) + '%' },
              onPointerDown: function (ev) { ev.stopPropagation(); setSelectedId(box.id) },
            }, [
              h('span', { key: 'l', className: 'iwb-box-label' }, box.name || '区域'),
              h('button', {
                key: 'x', type: 'button', className: 'iwb-box-x', title: '删除框选',
                onPointerDown: function (ev) { ev.stopPropagation() },
                onClick: function (ev) { ev.stopPropagation(); removeBox(box.id) },
              }, h(Icon, { name: 'x', size: 10 })),
            ])
          }),
          dragBox ? h('div', { key: 'dragging', className: 'iwb-box dragging', style: dragStyle(dragBox) }) : null,
        ])
        : h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty' }, [
          h(Icon, { key: 'i', name: 'image', size: 30 }),
          h('div', { key: 'a' }, '从左侧上传图片，或选择一张生成结果'),
          h('div', { key: 'b', className: 'iwb-empty-sub', title: '载入后可整图 AI 提取，或拖拽框选要提取的服装、发型、姿势、场景或道具' }, '载入后可整图提取或拖拽框选'),
        ])),
    ]),
    h('aside', { key: 'form', className: 'iwb-right' }, [
      h('div', { key: 'hd', className: 'iwb-section-head' }, [
        h('span', { key: 't', className: 'iwb-section-title' }, '素材信息'),
        h('span', { key: 's', className: 'iwb-section-sub' }, typeDef.label),
      ]),
      h('div', { key: 'form', className: 'iwb-prompt-form' }, [
        h('div', { key: 'type', className: 'iwb-field' }, [
          h('span', { key: 'l', className: 'iwb-field-label' }, '素材类型'),
          h('div', { key: 'g', className: 'iwb-type-grid' }, ASSET_TYPES.map(function (t) {
            return h('button', {
              key: t.id, type: 'button',
              className: cx('iwb-type-btn', assetType === t.id && 'active'),
              title: t.hint,
              onClick: function () { setAssetType(t.id) },
            }, t.label)
          })),
        ]),
        assetPresets.length > 1 ? h(Field, { key: 'model-preset', label: '生图模型', hint: '本次 AI 提取使用的模型预设' },
          h('select', {
            className: 'iwb-input', value: assetPresetId,
            onChange: function (e) { setModelPresetId(e.target.value) },
          }, assetPresets.map(function (p) {
            return h('option', { key: p.id, value: p.id, title: p.model || '' }, presetDisplayName(p))
          }))) : null,
        canLayer ? h(Field, { key: 'extract-method', label: '提取方式', hint: typeDef.layerSupported === false ? '当前素材类型仅支持重绘生成' : '重绘生成按提示词重画一张；图层拆分调用 Seedream 5.5 原生图层拆分，返回原图元素图层并保存为多图素材' },
          h('select', {
            className: 'iwb-input', value: effectiveMethod,
            onChange: function (e) { setExtractMethod(e.target.value) },
          }, [
            ['generate', '重绘生成（兼容）'],
            ['layer', '图层拆分（5.5 精确）'],
          ].map(function (x) { return h('option', { key: x[0], value: x[0], disabled: x[0] === 'layer' && typeDef.layerSupported === false }, x[1]) }))) : null,
        effectiveMethod === 'layer' ? h(Field, { key: 'layer-max', label: '最多图层数', hint: '包含底图；范围 2–6，默认 3。实际按返回图层数量与像素档位计费' },
          h('select', {
            className: 'iwb-input', value: layerMaxImages,
            onChange: function (e) { setLayerMaxImages(Number(e.target.value)) },
          }, [2, 3, 4, 5, 6].map(function (n) { return h('option', { key: n, value: n }, String(n) + ' 张（含底图）') }))) : null,
        h(Field, { key: 'name', label: '素材名称', hint: typeDef.hint },
          h('input', { type: 'text', className: 'iwb-input', value: name, placeholder: '例如：学院制服套装', onChange: function (e) { setName(e.target.value) } })),
        source ? h('div', { key: 'role-asset', className: 'iwb-role-asset' }, [
          h('div', { key: 'tx', className: 'iwb-role-asset-tx' }, [
            h('div', { key: 't', className: 'iwb-role-asset-title' }, '也可以保存为角色'),
            h('div', { key: 'h', className: 'iwb-field-hint', title: '用当前源图创建角色草稿，后续可生成头像 / 全身图 / 转面板 / 表情' }, '用当前源图创建角色草稿'),
          ]),
          h('button', {
            key: 'b', type: 'button', className: 'iwb-btn small',
            disabled: roleBusy || saving,
            onClick: createRoleFromSource,
          }, roleBusy ? '创建中…' : '创建角色'),
        ]) : null,
        selectedBox ? h(Field, { key: 'boxname', label: '当前区域名称' },
          h('input', {
            type: 'text', className: 'iwb-input',
            value: selectedBox.name, placeholder: '例如：上衣 / 百褶裙',
            onChange: function (e) { updateBox(selectedBox.id, { name: e.target.value }) },
          })) : null,
        h('div', { key: 'cutout', className: 'iwb-field' }, [
          h('label', { key: 'l', className: 'iwb-check-row' }, [
            h('input', { key: 'i', type: 'checkbox', checked: transparentBg, onChange: function (e) { setTransparentBg(e.target.checked) } }),
            h('span', { key: 't' }, '透明背景 PNG（生成抠图素材）'),
          ]),
          h('span', { key: 'h', className: 'iwb-field-hint', title: '勾选后向模型请求透明背景 PNG，适合直接当素材参考；取消则生成纯色背景' }, '向模型请求透明背景 PNG'),
        ]),
        h('details', { key: 'more', className: 'iwb-asset-more' }, [
          h('summary', { key: 's' }, '更多素材信息（标签、描述）'),
          h('div', { key: 'body', className: 'iwb-asset-more-body' }, [
            h(Field, { key: 'tags', label: '标签', hint: '用逗号分隔，例如：学院, 水手服, 百褶裙' },
              h('input', { type: 'text', className: 'iwb-input', value: tags, placeholder: '学院, 水手服, 百褶裙', onChange: function (e) { setTags(e.target.value) } })),
            h(Field, { key: 'desc', label: '外观描述', hint: '会写入后续生成的参考图说明' },
              h('textarea', { className: 'iwb-textarea', rows: 3, value: description, placeholder: '描述款式、颜色、材质与细节', onChange: function (e) { setDescription(e.target.value) } })),
          ]),
        ]),
      ]),
      h('div', { key: 'ft', className: 'iwb-prompt-footer' }, [
        h('div', { key: 'act', className: 'iwb-gen-actions' }, [
          h('button', {
            key: 'orig', type: 'button', className: 'iwb-btn', disabled: !source || saving,
            title: '不调用模型，直接把整张源图保存到本地素材库',
            onClick: saveOriginal,
          }, '保存原图'),
          h('button', {
            key: 'ext', type: 'button', className: 'iwb-btn primary big', disabled: !source || saving,
            title: '调用生图模型把服装 / 素材提取成干净素材图并写入本地素材库（可能计费）',
            onClick: saveExtracted,
          }, saving ? (savingStage || 'AI 提取中…') : ('AI 提取素材' + (boxes.length ? '（合并 ' + boxes.length + ' 框）' : ''))),
        ]),
        h('div', { key: 'hint', className: 'iwb-foot-hint', title: source && source.dataUrl
          ? (effectiveMethod === 'layer'
            ? '图层拆分最多生成 ' + layerMaxImages + ' 张图层（含底图），按实际返回图层计费并写入 library/' + typeDef.category + '/；「保存原图」不调用模型'
            : 'AI 提取素材会调用生图模型（消耗额度）并写入 library/' + typeDef.category + '/；「保存原图」不调用模型')
          : '先上传或选择源图，才能「保存原图」或「AI 提取素材」' }, source && source.dataUrl
          ? (effectiveMethod === 'layer'
            ? '图层拆分最多 ' + layerMaxImages + ' 张，按实际返回计费；「保存原图」不调用模型'
            : 'AI 提取会调用生图模型并写入素材库；「保存原图」不调用模型')
          : '先上传或选择源图'),
      ]),
    ]),
    ]),
    h(GenerateConfirmModal, {
      key: 'extract-confirm',
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm,
    }),
  ])
}

export { clamp01, loadImageDataUrl, cornerBackground, detectSubjectBox, cropBoxDataUrl, AssetWorkspace }
