// 工作台异常分类与安全脱敏：断网 / 未配置 / 服务不可用 / 无搜索结果分别给出下一步。
const SECRET_PATTERNS = [
  [/Bearer\s+[A-Za-z0-9._~+/-]+/gi, 'Bearer ••••'],
  [/\b(?:sk|ak|ark)-[A-Za-z0-9_-]{6,}\b/g, '••••'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '••••'],
  [/((?:api[_-]?key|access[_-]?key|apikey|secret|token|authorization)\s*[:=]\s*)[^\s,;&]+/gi, '$1••••'],
  [/([?&](?:api[_-]?key|apikey|key|token|secret)=)[^&\s]+/gi, '$1••••'],
]

function redactTechnicalDetail(raw) {
  let text = String(raw == null ? '' : raw)
  SECRET_PATTERNS.forEach(function ([re, rep]) { text = text.replace(re, rep) })
  return text
}

function classifyWorkbenchIssue(raw, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const detail = redactTechnicalDetail(raw)
  const requestIdMatch = /request\s*id\s*[:：]?\s*([A-Za-z0-9-]{6,})/i.exec(detail)
  const requestId = requestIdMatch ? requestIdMatch[1] : ''
  const lower = detail.toLowerCase()
  let issue
  if (opts.kind === 'empty' || /没有匹配|无搜索结果|搜索.*(没有|无)结果|no results? found/.test(lower)) {
    issue = {
      kind: 'empty',
      title: opts.query ? ('没有找到与「' + opts.query + '」匹配的结果') : '没有匹配的结果',
      hint: '清空搜索词或切换分类后再试；已选内容不会丢失。',
      actionLabel: '清空搜索',
      canRetry: false,
      canOpenSettings: false,
      canClearSearch: true,
    }
  } else if (/fetch failed|network|econn|enotfound|socket|err_network|断网|网络连接|无法连接|load failed/.test(lower)) {
    issue = {
      kind: 'offline',
      title: '网络连接失败',
      hint: '检查网络或接口地址后重试；已填写的提示词与参考图会保留。',
      actionLabel: '重试',
      canRetry: true,
      canOpenSettings: true,
      canClearSearch: false,
    }
  } else if (/invalid api key|unauthorized|401|403|forbidden|api key.*(无效|过期|未配置|缺失)|未配置\s*(api\s*)?key|缺少\s*(api\s*)?key|没有.*key|missing.*api.*key|has ?key.*false/.test(lower)) {
    issue = {
      kind: 'unconfigured',
      title: /401|invalid api key|无效|过期/.test(lower) ? '模型凭据无效或已过期' : '尚未配置模型凭据',
      hint: '打开模型设置检查 API Key 与接口地址；保存后回到这里，草稿仍会保留。',
      actionLabel: '打开模型设置',
      canRetry: false,
      canOpenSettings: true,
      canClearSearch: false,
    }
  } else if (/rate limit|too many requests|429|502|503|504|500|upstream|gateway|服务(暂时)?不可用|服务繁忙|暂时不可用|维护中/.test(lower)) {
    issue = {
      kind: 'unavailable',
      title: '上游服务暂时不可用',
      hint: '稍等片刻后重试；已填写的提示词与参考图会保留，不会自动重复扣费。',
      actionLabel: '重试',
      canRetry: true,
      canOpenSettings: false,
      canClearSearch: false,
    }
  } else {
    issue = {
      kind: 'unknown',
      title: detail && /[\u4e00-\u9fff]/.test(detail) && detail.length <= 120 ? detail : '操作没有完成',
      hint: '展开技术详情复制原始信息排查，调整后可重试；复制内容已隐藏密钥。',
      actionLabel: '重试',
      canRetry: true,
      canOpenSettings: false,
      canClearSearch: false,
    }
  }
  const copyText = [issue.title, issue.hint, requestId ? 'Request ID: ' + requestId : '', detail].filter(Boolean).join('\n')
  return Object.assign(issue, { detail: detail, requestId: requestId, copyText: copyText })
}

export { classifyWorkbenchIssue, redactTechnicalDetail }
