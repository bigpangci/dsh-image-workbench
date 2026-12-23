// 角色一致性测试与版本回滚动作：从 RoleWorkspace 拆出的闭包工厂。
import { mergeConsistencyDraftAfterSave } from '../roles/role-model.js'
import { resolveActiveSessionId, sessionJobKey } from '../session.js'
import { ACTIVE_ROLE_JOB_KEY, apiPost, writeStoredJob } from '../shared/api.js'

export function createRoleWorkspaceConsistencyActions(ctx) {
  const { actionBusy, consistencyDrafts, consistencyNote, consistencyScenes, consistencyScore, genConfirm, modelPresetId, providerLabel, refreshRoleData, runRoleJobFlow, selectedRole, setActionBusy, setConsistencyDrafts, setNote, toast } = ctx
  function parseConsistencyScenes() {
    return String(consistencyScenes || '').split(/\r?\n/).map(function (x) { return x.trim() }).filter(Boolean).slice(0, 3)
  }

  function consistencyAdviceFor(problems) {
    const set = new Set(Array.isArray(problems) ? problems : [])
    const out = []
    if (set.has('脸型漂移') || set.has('五官变化')) out.push('补充「脸型 / 五官」锚点并勾选锁定，优先用头像作为主参考图')
    if (set.has('发型变化')) out.push('补充「发型 / 发色」锚点（长度、刘海、发色、发饰）并勾选锁定')
    if (set.has('服装变化')) out.push('补充默认服饰或关联服饰素材，并保留全身图作为服装参考；换装模式会忽略默认服饰')
    if (set.has('体型变化')) out.push('补充「体型」锚点并勾选锁定，保留全身参考图')
    if (set.has('配饰变化')) out.push('将关键配饰写入「标志特征」并勾选锁定，避免模型自行增删')
    if (set.has('场景串扰')) out.push('减少转面板 / 表情图互相参考，只使用头像 / 全身图 / 上传图')
    if (set.has('其他')) out.push('修改该场景描述后点击「重跑本场景」验证')
    return out
  }

  function consistencyDraftOf(result, index) {
    const key = (result && result.historyId) || ('idx-' + index)
    const draft = consistencyDrafts[key] || {}
    return {
      key: key,
      score: draft.score !== undefined ? draft.score : (result && result.score !== null && result.score !== undefined ? String(result.score) : ''),
      problems: draft.problems !== undefined ? draft.problems : (result && Array.isArray(result.problems) ? result.problems : []),
      note: draft.note !== undefined ? draft.note : ((result && result.note) || ''),
    }
  }

  function updateConsistencyDraft(key, patch) {
    setConsistencyDrafts(function (prev) {
      return Object.assign({}, prev, { [key]: Object.assign({}, prev[key] || {}, patch) })
    })
  }

  async function saveConsistencyResult(index, key, patch) {
    if (!selectedRole) return
    if (selectedRole.status === '已锁定') { toast('角色已锁定，解锁后才能评分', 'error'); return }
    const roleId = selectedRole.id
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency/result', Object.assign({ index: index }, patch))
      if (res && res.role) await refreshRoleData(res.role)
      setConsistencyDrafts(function (prev) {
        if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev
        const next = Object.assign({}, prev)
        const kept = mergeConsistencyDraftAfterSave(prev[key], patch)
        if (kept) next[key] = kept
        else delete next[key]
        return next
      })
    } catch (e) {
      toast('保存测试评分失败：' + String((e && e.message) || e), 'error')
    }
  }

  async function requestConsistencyRun(scenes, merge) {
    if (!selectedRole || actionBusy) return
    if (selectedRole.refs.length === 0) { toast('先添加至少一张参考图', 'error'); return }
    const roleId = selectedRole.id
    const body = { merge: !!merge, sessionId: resolveActiveSessionId(), presetId: modelPresetId || undefined }
    if (Array.isArray(scenes) && scenes.length) body.prompts = scenes
    try {
      const previewRes = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency/preview', body)
      if (!previewRes || !previewRes.confirmToken) throw new Error('接口没有返回确认令牌')
      const preview = previewRes.preview || {}
      const testCount = preview.count || 2
      const versionLabel = preview.roleVersion ? ' · 版本 ' + preview.roleVersion : ''
      genConfirm.open({
        title: merge ? '确认重新生成测试场景' : '确认一致性测试',
        subtitle: '角色「' + (preview.roleName || selectedRole.name || '') + '」' + versionLabel + ' · 将' + (merge ? '重新生成 ' : '生成 ') + testCount + ' 张测试图',
        preview: preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: merge ? '确认重新生成' : ('确认生成 ' + testCount + ' 张'),
        note: '确认后会调用 ' + providerLabel + ' 生成测试图并可能产生费用。',
        onConfirm: async function (token, opts) {
          const started = await apiPost('/roles/' + encodeURIComponent(roleId) + '/consistency', { confirmToken: token, sessionId: resolveActiveSessionId(), budgetOverride: !!(opts && opts.budgetOverride) })
          if (!started || !started.jobId) throw new Error('接口没有返回任务 ID')
          writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind: 'consistency', roleId: roleId, savedAt: Date.now() })
          setActionBusy('consistency')
          runRoleJobFlow(started.jobId, 'consistency', roleId, merge ? '测试场景已重新生成，请检查并评分' : '一致性测试图已生成，请检查并评分')
          return started
        },
      })
    } catch (e) {
      toast('准备一致性测试失败：' + String((e && e.message) || e), 'error')
    }
  }

  function runConsistency() { return requestConsistencyRun(parseConsistencyScenes(), false) }

  function rerunConsistencyScene(scene) {
    const prompts = [String(scene || '').trim()].filter(Boolean)
    if (!prompts.length) return
    return requestConsistencyRun(prompts, true)
  }

  function rerunFailedOrLow() {
    const c = selectedRole && selectedRole.consistency
    const prompts = []
    for (const r of (c && Array.isArray(c.results) ? c.results : [])) {
      const score = r && r.score !== null && r.score !== undefined && Number.isFinite(Number(r.score)) ? Number(r.score) : null
      if (!r || !r.prompt) continue
      if (r.status !== 'done' || !r.historyId || (score !== null && score < 60)) {
        if (!prompts.includes(r.prompt)) prompts.push(r.prompt)
      }
    }
    if (!prompts.length) { toast('没有失败或低于 60 分的场景', 'info'); return }
    return requestConsistencyRun(prompts.slice(0, 3), true)
  }

  async function saveConsistency(status) {
    if (!selectedRole || actionBusy) return
    if (selectedRole.status === '已锁定') { toast('角色已锁定，解锁后才能保存评分', 'error'); return }
    const c = selectedRole.consistency || {}
    const hasResultScore = Array.isArray(c.results) && c.results.some(function (r) {
      return r && r.score !== null && r.score !== undefined && r.score !== '' && Number.isFinite(Number(r.score))
    })
    if (status === 'passed' && String(consistencyScore || '').trim() === '' && !hasResultScore) {
      toast('请先填写总体分数或至少为一张测试图评分，再标记通过', 'error')
      return
    }
    const scoreNum = Math.max(0, Math.min(100, Number(consistencyScore) || 0))
    setActionBusy('score')
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/consistency/score', {
        status: status,
        score: scoreNum,
        note: String(consistencyNote || '').trim(),
      })
      await refreshRoleData(res.role)
      toast(status === 'passed' ? '已标记一致性通过' : '已标记一致性未通过', 'success')
    } catch (e) {
      toast('保存评分失败：' + String((e && e.message) || e), 'error')
    } finally { setActionBusy('') }
  }

  async function rollback(version, options) {
    if (!selectedRole) return
    if (selectedRole.status === '已锁定') {
      toast('角色已锁定，解锁后才能回滚', 'error')
      return
    }
    const opts = options && typeof options === 'object' ? options : {}
    const impact = Array.isArray(opts.impact) ? opts.impact : []
    const added = Array.isArray(opts.added) ? opts.added : []
    const removed = Array.isArray(opts.removed) ? opts.removed : []
    const impactLines = []
    if (impact.length) impactLines.push('将恢复的差异：' + impact.join('、'))
    if (added.length) impactLines.push('旧版本没有的新增引用：' + added.join('、'))
    if (removed.length) impactLines.push('将重新恢复的引用：' + removed.join('、'))
    const message = '回滚到 ' + version + '？\n' + (impactLines.length ? impactLines.join('\n') + '\n' : '该版本与当前版本没有字段或引用差异。\n') + '回滚会生成新的版本快照；旧历史记录仍保留生成当时的角色引用版本。'
    if (typeof window !== 'undefined' && !window.confirm(message)) return
    try {
      const res = await apiPost('/roles/' + encodeURIComponent(selectedRole.id) + '/rollback', { version: version })
      await refreshRoleData(res.role)
      setNote('')
      toast('已回滚到 ' + version + '（会生成一个新版本快照）', 'success')
    } catch (e) { toast('回滚失败：' + String((e && e.message) || e), 'error') }
  }
  return { parseConsistencyScenes, consistencyAdviceFor, consistencyDraftOf, updateConsistencyDraft, saveConsistencyResult, requestConsistencyRun, runConsistency, rerunConsistencyScene, rerunFailedOrLow, saveConsistency, rollback }
}
