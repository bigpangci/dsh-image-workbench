// 灯箱条目的展示数据整理：历史结果、素材、项目图片统一成标题 / 说明 / 元数据。

function lightboxText(value, max) {
  return String(value == null ? '' : value).replace(/\r\n?/g, '\n').trim().slice(0, max)
}

function lightboxItemView(item) {
  const raw = item && typeof item === 'object' ? item : {}
  const caption = lightboxText(raw.caption, 4000)
  const explicitTitle = lightboxText(raw.title, 120)
  const title = explicitTitle || (caption && caption.length <= 32 ? caption : '图片预览')
  const body = lightboxText(Object.prototype.hasOwnProperty.call(raw, 'body') ? raw.body : caption, 8000)
  const kindLabel = lightboxText(raw.kindLabel || raw.kind, 40) || '图片预览'
  const rawMeta = Array.isArray(raw.meta) ? raw.meta : (raw.meta ? [raw.meta] : [])
  const meta = rawMeta.map(function (part) { return lightboxText(part, 160) }).filter(Boolean).slice(0, 8)
  return { title: title || '图片预览', body: body, kindLabel: kindLabel, meta: meta }
}

export { lightboxItemView }
