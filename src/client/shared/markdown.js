// 轻量 Markdown 解析：只产出结构化文本块与行内片段，不生成原始 HTML。
// 供 AI 问答消息渲染使用，避免模型回复里的 ## / ** / 列表 / 代码块以源码形式直接显示。

function cleanText(value) {
  return String(value || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '')
}

function parseInlineMarkdown(value) {
  const text = String(value || '')
  const tokens = []
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_)/g
  let last = 0
  let match
  while ((match = pattern.exec(text))) {
    if (match.index > last) tokens.push({ type: 'text', text: text.slice(last, match.index) })
    const raw = match[1]
    if ((raw.startsWith('**') && raw.endsWith('**')) || (raw.startsWith('__') && raw.endsWith('__'))) {
      tokens.push({ type: 'strong', text: raw.slice(2, -2) })
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', text: raw.slice(1, -1) })
    } else {
      tokens.push({ type: 'em', text: raw.slice(1, -1) })
    }
    last = pattern.lastIndex
  }
  if (last < text.length || !tokens.length) tokens.push({ type: 'text', text: text.slice(last) })
  return tokens
}

function isHorizontalRule(line) {
  return /^\s*([-*_])\s*(\1\s*){2,}$/.test(line)
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)
}

function splitTableRow(line) {
  let value = String(line || '').trim()
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|')) value = value.slice(0, -1)
  return value.split('|').map((cell) => cell.trim())
}

function isBlockStart(line) {
  return /^\s{0,3}(#{1,6})\s+/.test(line) ||
    /^\s*```/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+[.)]\s+/.test(line) ||
    isHorizontalRule(line)
}

function blockPlainText(block) {
  if (!block || typeof block !== 'object') return ''
  const inline = function (text) {
    return parseInlineMarkdown(text).map(function (token) { return token.text }).join('')
  }
  if (block.type === 'heading' || block.type === 'paragraph' || block.type === 'quote') return inline(block.text)
  if (block.type === 'code') return String(block.text || '')
  if (block.type === 'list') return (block.items || []).map(inline).join('\n')
  if (block.type === 'table') {
    const rows = [block.header || []].concat(block.rows || [])
    return rows.map(function (row) { return row.map(inline).join(' | ') }).join('\n')
  }
  return ''
}

function markdownToPlainText(value) {
  return parseMarkdownBlocks(value)
    .map(blockPlainText)
    .map(function (line) { return line.trim() })
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseMarkdownBlocks(value) {
  const text = cleanText(value)
  const lines = text.split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }

    const fence = /^\s*```\s*([A-Za-z0-9_+-]*)\s*$/.exec(line)
    if (fence) {
      const lang = fence[1] || ''
      const code = []
      i++
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        code.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      blocks.push({ type: 'code', lang: lang, text: code.join('\n') })
      continue
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] })
      i++
      continue
    }

    if (isHorizontalRule(line)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }

    if (/^\s*\|?.+\|.+\|?\s*$/.test(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const header = splitTableRow(line)
      const rows = []
      i += 2
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]))
        i++
      }
      blocks.push({ type: 'table', header: header, rows: rows })
      continue
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines = []
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''))
        i++
      }
      blocks.push({ type: 'quote', text: quoteLines.join('\n') })
      continue
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''))
        i++
      }
      blocks.push({ type: 'list', ordered: false, items: items })
      continue
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''))
        i++
      }
      blocks.push({ type: 'list', ordered: true, items: items })
      continue
    }

    const paragraphLines = []
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      if (paragraphLines.length && i + 1 < lines.length && /^\s*\|?.+\|.+\|?\s*$/.test(lines[i]) && isTableSeparator(lines[i + 1])) break
      paragraphLines.push(lines[i])
      i++
    }
    if (paragraphLines.length) blocks.push({ type: 'paragraph', text: paragraphLines.join('\n') })
  }

  return blocks
}

export { parseInlineMarkdown, parseMarkdownBlocks, markdownToPlainText }
