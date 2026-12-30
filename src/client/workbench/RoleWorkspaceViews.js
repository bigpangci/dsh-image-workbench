// 角色库内的节点渲染片段：一致性测试、版本记录与删除。主视图在 RoleWorkspaceMainView.js。
import { CONSISTENCY_PROBLEM_TAGS, normalizeLocksClient, roleConsistencyScoreInfo, roleConsistencyStateOf, roleRefUseContainClient, roleRefsByOrigin, roleVersionCompare } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath, roleRefPath } from '../shared/paths.js'
import { roleAssistPreviewNode } from '../shared/role-assist-preview.js'
import { h } from '../shared/react.js'
import { Img } from '../shared/ui.js'
import { roleSectionTitle } from './role-help.js'

function renderConsistencyNode(v) {
  const { actionBusy, adoptBestConsistencyBaseline, adoptHistoryBaseline, assistInfo, cancelRoleJob, consistencyAdviceFor, consistencyDraftOf, consistencyPrompts, consistencyScenes, creating, onOpenImage, parseConsistencyScenes, providerLabel, rerunConsistencyScene, rerunFailedOrLow, roleAssistBusy, roleAssistNote, roleAssistScope, roleJob, runConsistency, runRoleAssist, saveConsistencyResult, selectedRole, setConsistencyScenes, toast, updateConsistencyDraft } = v
  return !creating && selectedRole ? (function () {
      const c = selectedRole.consistency || { status: 'pending', score: 0, note: '', version: '', results: [] }
      const locked = selectedRole.status === '已锁定'
      const consistencyAssistNote = roleAssistScope === 'consistency' ? roleAssistNote : ''
      const consistencyState = roleConsistencyStateOf(selectedRole)
      const displayStatus = consistencyState.status
      const statusLabel = displayStatus === 'passed' ? '通过' : displayStatus === 'failed' ? '未通过' : (consistencyState.hasResults ? '待评分' : '未测试')
      const summaryNote = c.note || (consistencyState.hasResults
        ? (displayStatus === 'passed' ? '一致性测试已通过' : (displayStatus === 'failed' ? '一致性测试未通过' : '测试图已生成，待评分'))
        : '尚未运行一致性测试')
      const scenes = parseConsistencyScenes()
      const sceneCount = scenes.length || consistencyPrompts.length || 2
      const resultWithImage = c.results && c.results.length ? c.results.filter(function (r) { return r && r.historyId }) : []
      const adoptedConsistency = !!(selectedRole.baseline && selectedRole.baseline.source === 'consistency' && resultWithImage.some(function (r) { return r.historyId === selectedRole.baseline.historyId }))
      const baselineSuggestion = displayStatus === 'passed' && resultWithImage.length && !adoptedConsistency
        ? h('div', { key: 'baseline-suggest', className: 'iwb-baseline-suggest' }, [
          h('span', { key: 't' }, '一致性测试已通过，建议把通过测试的角色图采纳为新的角色基准'),
          h('button', {
            key: 'b', type: 'button', className: 'iwb-btn tiny primary',
            disabled: !!actionBusy || selectedRole.status === '已锁定',
            onClick: function () { adoptBestConsistencyBaseline(c) },
          }, '采纳最佳结果为基准'),
        ]) : null
      return h('div', { key: 'tools', className: 'iwb-role-section' }, [
        h('div', { key: 'h', className: 'iwb-section-head' }, [
          h('div', { key: 'l', className: 'iwb-section-head-left' }, [
            roleSectionTitle('一致性测试', 'consistency'),
            c.version ? h('span', { key: 'v', className: 'iwb-section-sub' }, '测试版本 ' + c.version) : null,
          ]),
        ]),
        h('div', { key: 'line', className: 'iwb-consistency-toolbar' }, [
          h('div', { key: 'acts', className: 'iwb-consistency-toolbar-actions' }, [
            h('button', {
              key: 'ct', type: 'button', className: 'iwb-btn small primary',
              disabled: !!actionBusy || selectedRole.status === '已锁定' || selectedRole.refs.length === 0,
              title: '按下方场景生成测试图，用于人工检查角色一致性（会调用 ' + providerLabel + ' 计费）',
              onClick: runConsistency,
            }, actionBusy === 'consistency' ? '一致性测试生成中…' : ('生成 ' + sceneCount + ' 张测试图')),
            c.results && c.results.length ? h('button', {
              key: 'rerun-low', type: 'button', className: 'iwb-btn small',
              disabled: !!actionBusy || selectedRole.status === '已锁定',
              title: '重新生成失败或得分低于 60 的测试场景',
              onClick: rerunFailedOrLow,
            }, '重跑失败/低分') : null,
            actionBusy === 'consistency' && roleJob && roleJob.id
              ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn tiny', onClick: cancelRoleJob }, '取消')
              : null,
          ]),
          h('div', { key: 'meta', className: 'iwb-consistency-toolbar-meta' }, [
            h('span', { key: 's', className: cx('iwb-pill', displayStatus === 'passed' && 'ok', displayStatus === 'failed' && 'lock') }, statusLabel),
            c.score ? h('span', { key: 'sc', className: 'iwb-consistency-avg' }, '平均分 ' + c.score) : null,
            h('span', { key: 'n', className: 'iwb-foot-hint' }, summaryNote),
            roleJob && roleJob.kind === 'consistency'
              ? h('span', { key: 'stage', className: 'iwb-foot-hint' }, roleJob.stage || '生成中…')
              : null,
            consistencyAssistNote ? h('span', { key: 'ai-note', className: 'iwb-foot-hint' }, consistencyAssistNote) : null,
          ]),
        ]),
        roleAssistPreviewNode(v),
        baselineSuggestion,
        h('details', { key: 'consistency-scenes', className: 'iwb-role-prompt-view' }, [
          h('summary', { key: 's' }, '自定义测试场景（每行一个，最多 3 个）'),
          h('div', { key: 'b', className: 'iwb-role-prompt-list' }, [
            h('textarea', {
              key: 'ta', className: 'iwb-textarea', rows: 3, value: consistencyScenes,
              placeholder: '每行一个测试场景；留空使用默认场景',
              disabled: locked,
              onChange: function (e) { setConsistencyScenes(e.target.value) },
            }),
            h('div', { key: 'note', className: 'iwb-foot-hint' }, '会为每个场景生成一张测试图，并自动附加角色固定设定与一致性约束；留空使用默认场景。'),
          ]),
        ]),
        c.results && c.results.length ? h('div', { key: 'res', className: 'iwb-consistency-grid' }, c.results.map(function (r, i) {
          const d = consistencyDraftOf(r, i)
          const p = r.historyId ? historyImagePath(r.historyId, 0) : ''
          const advice = consistencyAdviceFor(d.problems)
          return h('div', { key: d.key, className: cx('iwb-consistency-card', !p && 'fail') }, [
            p
              ? h(Img, { key: 'im', path: p, alt: r.prompt || '', onClick: function () { onOpenImage(p, r.prompt || '') } })
              : h('div', { key: 'fail', className: 'iwb-live-err' }, r.error || '生成失败'),
            h('div', { key: 'body', className: 'iwb-consistency-body' }, [
              h('div', { key: 'p', className: 'iwb-consistency-prompt', title: r.prompt || '' }, r.prompt || '（未记录场景）'),
              h('div', { key: 'score', className: 'iwb-consistency-score-field' }, [
                h('span', { key: 'l', className: 'iwb-consistency-field-label' }, '本张评分'),
                h('input', {
                  key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input iwb-consistency-score-input', placeholder: '得分 0-100',
                  value: d.score, disabled: locked,
                  onChange: function (e) { updateConsistencyDraft(d.key, { score: e.target.value }) },
                  onBlur: function (e) {
                    const raw = String(e.target.value || '').trim()
                    const val = raw === '' ? null : Number(raw)
                    if (val !== null && (!Number.isFinite(val) || val < 0 || val > 100)) { toast('分数需为 0-100', 'error'); return }
                    saveConsistencyResult(i, d.key, { score: val })
                  },
                }),
              ]),
              h('div', { key: 'tagblock', className: 'iwb-consistency-tagblock' }, [
                h('span', { key: 'l', className: 'iwb-consistency-field-label' }, '问题标签'),
                h('div', { key: 'tags', className: 'iwb-consistency-tags' }, CONSISTENCY_PROBLEM_TAGS.map(function (tag) {
                  const active = d.problems.indexOf(tag) >= 0
                  return h('button', {
                    key: tag, type: 'button', className: cx('iwb-consistency-tag', active && 'active'),
                    'aria-pressed': active, disabled: locked,
                    onClick: function () {
                      const next = active ? d.problems.filter(function (x) { return x !== tag }) : d.problems.concat([tag])
                      updateConsistencyDraft(d.key, { problems: next })
                      saveConsistencyResult(i, d.key, { problems: next })
                    },
                  }, tag)
                })),
              ]),
              h('input', {
                key: 'note', type: 'text', className: 'iwb-input small', placeholder: '本场景备注（可选）',
                value: d.note, disabled: locked,
                onChange: function (e) { updateConsistencyDraft(d.key, { note: e.target.value }) },
                onBlur: function (e) { saveConsistencyResult(i, d.key, { note: String(e.target.value || '') }) },
              }),
              (advice.length || assistInfo.available) ? h('div', { key: 'adv', className: 'iwb-consistency-advice' }, [
                advice.map(function (x, j) {
                  return h('div', { key: 'a' + j }, '· ' + x)
                }),
                assistInfo.available ? h('div', { key: 'ai', className: 'iwb-consistency-ai' }, [
                  h('button', {
                    key: 'b', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
                    disabled: !!roleAssistBusy || selectedRole.status === '已锁定' || !assistInfo.available,
                    title: assistInfo.visionAvailable && selectedRole.refs.length
                      ? '用当前 DSH 模型结合参考图和一致性问题修复角色设定'
                      : '用当前 DSH 模型根据一致性问题整理角色设定',
                    onClick: function () {
                      const focus = '一致性测试问题：' + (d.problems.length ? d.problems.join('、') : '整体一致性')
                        + (d.note ? '；备注：' + d.note : '')
                        + '。请强化对应视觉锚点，给出一版更稳定的外观描述。'
                      const action = assistInfo.visionAvailable && selectedRole.refs.length ? 'extract' : 'refine'
                      runRoleAssist(action, focus, 'consistency')
                    },
                  }, roleAssistBusy === 'extract' || roleAssistBusy === 'refine'
                    ? 'AI 修复中…'
                    : (assistInfo.visionAvailable && selectedRole.refs.length ? 'AI 结合参考图修复设定' : 'AI 修复设定')),
                ]) : null,
              ]) : null,
              h('div', { key: 'acts', className: 'iwb-consistency-actions' }, [
                h('button', {
                  key: 'rerun', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!actionBusy || selectedRole.status === '已锁定',
                  onClick: function () { rerunConsistencyScene(r.prompt) },
                }, '重跑本场景'),
                p ? h('button', { key: 'view', type: 'button', className: 'iwb-btn tiny', onClick: function () { onOpenImage(p, r.prompt || '') } }, '大图') : null,
                p ? h('button', {
                  key: 'baseline', type: 'button', className: 'iwb-btn tiny',
                  disabled: !!actionBusy || selectedRole.status === '已锁定',
                  title: '把这张测试图采纳为角色新基准，后续生成优先参考它',
                  onClick: function () {
                    adoptHistoryBaseline(r.historyId, {
                      prompt: r.prompt,
                      source: 'consistency',
                      note: '从一致性测试结果采纳为基准',
                    })
                  },
                }, '设为基准') : null,
              ]),
              r.error ? h('div', { key: 'e', className: 'iwb-live-err' }, r.error) : null,
            ]),
          ])
        })) : null,
      ])
    })() : null
}

function renderConsistencyOverallBar(v) {
  const { actionBusy, consistencyNote, consistencyScore, saveConsistency, selectedRole, setConsistencyNote, setConsistencyScore } = v
  if (!selectedRole) return null
  const c = selectedRole.consistency || {}
  if (!Array.isArray(c.results) || !c.results.length) return null
  const locked = selectedRole.status === '已锁定'
  return h('div', { key: 'score', className: 'iwb-consistency-overall' }, [
    h('div', { key: 'label', className: 'iwb-consistency-overall-label' }, '总体评分与通过判定'),
    h('div', { key: 'row', className: 'iwb-consistency-overall-row' }, [
      h('input', { key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input iwb-consistency-overall-score', placeholder: '总体分数 0-100', value: consistencyScore, disabled: locked, onChange: function (e) { setConsistencyScore(e.target.value) } }),
      h('input', { key: 'n', type: 'text', className: 'iwb-input iwb-consistency-overall-note', placeholder: '评分说明（可选）', value: consistencyNote, disabled: locked, onChange: function (e) { setConsistencyNote(e.target.value) } }),
      h('div', { key: 'acts', className: 'iwb-consistency-overall-actions' }, [
        h('button', { key: 'p', type: 'button', className: 'iwb-btn small primary', disabled: !!actionBusy || locked, onClick: function () { saveConsistency('passed') } }, '标记通过'),
        h('button', { key: 'f', type: 'button', className: 'iwb-btn small', disabled: !!actionBusy || locked, onClick: function () { saveConsistency('failed') } }, '未通过'),
      ]),
    ]),
  ])
}

function renderVersionsNode(v) {
  const { compareVersion, creating, latestVersion, rollback, selectedRole, selectVersion, setCompare, versionDetail, versionDetailBusy, versionDetailError, versionSelected } = v
  if (creating || !selectedRole) return null
  const locked = selectedRole.status === '已锁定'
  const versions = (selectedRole.versions || []).slice().reverse()
  const activeVersion = versionSelected || latestVersion
  const isCurrent = activeVersion === latestVersion
  const snapshot = isCurrent ? selectedRole : versionDetail
  const meta = versions.find(function (x) { return x.version === activeVersion }) || {}
  const groups = snapshot ? roleRefsByOrigin(snapshot) : { uploads: [], assets: [] }
  const fixedCount = snapshot ? normalizeLocksClient(snapshot.locks).length : 0
  const compareSummary = snapshot && !isCurrent ? roleVersionCompare(snapshot, selectedRole) : null
  const diffRows = compareSummary ? compareSummary.rows : []
  const refDiffLines = compareSummary ? [
    compareSummary.added.length ? '当前新增：' + compareSummary.added.join('、') : '',
    compareSummary.removed.length ? '该版本有、当前已移除：' + compareSummary.removed.join('、') : '',
    (compareSummary.beforePrimary && compareSummary.beforePrimary.id) !== (compareSummary.afterPrimary && compareSummary.afterPrimary.id)
      ? '基准：' + ((compareSummary.beforePrimary && (compareSummary.beforePrimary.label || compareSummary.beforePrimary.refRole)) || '未设置')
        + ' → ' + ((compareSummary.afterPrimary && (compareSummary.afterPrimary.label || compareSummary.afterPrimary.refRole)) || '未设置')
      : '',
    compareSummary.beforeScore && compareSummary.afterScore && compareSummary.beforeScore.text !== compareSummary.afterScore.text
      ? '一致性评分：' + compareSummary.beforeScore.text + ' → ' + compareSummary.afterScore.text
      : '',
  ].filter(Boolean) : []
  const scoreInfo = snapshot ? roleConsistencyScoreInfo(snapshot) : null
  const images = snapshot && Array.isArray(snapshot.refs) ? snapshot.refs : []
  return h('div', { key: 'versions', className: 'iwb-role-section iwb-role-versions' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('版本记录', 'versions'),
        h('span', { key: 'c', className: 'iwb-role-count-pill' }, selectedRole.versions.length + ' 个版本'),
        h('span', { key: 's', className: 'iwb-section-sub' }, '当前 ' + latestVersion),
      ]),
    ]),
    h('div', { key: 'split', className: 'iwb-role-versions-split' }, [
      h('div', { key: 'timeline', className: 'iwb-version-timeline' }, versions.map(function (item) {
        const on = item.version === activeVersion
        const current = item.version === latestVersion
        return h('button', {
          key: item.version, type: 'button', className: cx('iwb-version-item', on && 'active', current && 'current'),
          'aria-pressed': on,
          onClick: function () { selectVersion(item.version) },
        }, [
          h('span', { key: 'v', className: 'iwb-version-item-tag' }, item.version),
          current ? h('span', { key: 'cur', className: 'iwb-pill ok iwb-version-item-cur' }, '当前') : null,
          h('span', { key: 'n', className: 'iwb-version-item-note' }, item.note || '保存修改'),
          h('span', { key: 't', className: 'iwb-version-item-time' }, formatTime(item.time)),
        ])
      })),
      h('div', { key: 'detail', className: 'iwb-version-detail' }, [
        h('div', { key: 'head', className: 'iwb-version-detail-head' }, [
          h('div', { key: 'a', className: 'iwb-version-detail-title' }, activeVersion + (isCurrent ? ' · 当前版本' : '') + (meta.note ? ' · ' + meta.note : '')),
          h('div', { key: 'b', className: 'iwb-version-time' }, meta.time ? '保存时间 ' + formatTime(meta.time) : ''),
        ]),
        versionDetailBusy
          ? h('div', { key: 'loading', className: 'iwb-version-detail-loading' }, [
            h('span', { key: 's', className: 'iwb-spinner' }),
            h('span', { key: 't' }, '加载版本快照…'),
          ])
          : versionDetailError
            ? h('div', { key: 'err', className: 'iwb-live-err' }, versionDetailError)
            : snapshot
              ? [
                h('div', { key: 'summary', className: 'iwb-version-summary' }, '原始参考图 ' + groups.uploads.length + ' · 角色资产 ' + groups.assets.length + ' · 固定字段 ' + fixedCount + ' 个 · 一致性评分 ' + (scoreInfo ? scoreInfo.text : '无评分')),
                images.length
                  ? h('div', { key: 'imgs', className: 'iwb-version-thumbs' }, images.slice(0, 8).map(function (ref) {
                    const path = roleRefPath(selectedRole.id, ref.id)
                    const contain = roleRefUseContainClient(ref)
                    return h('div', { key: ref.id, className: 'iwb-version-thumb' }, [
                      h('div', { key: 'im', className: cx('iwb-version-thumb-img', contain && 'contain') },
                        h(Img, { path: path, alt: ref.label || '', onClick: function () { v.onOpenImage(path, selectedRole.name + ' · ' + (ref.label || '')) } })),
                      h('span', { key: 'l', className: 'iwb-version-thumb-label' }, ref.label || ref.refRole || '图片'),
                    ])
                  }))
                  : null,
                !isCurrent ? h('div', { key: 'diff', className: 'iwb-version-diff' }, [
                  h('div', { key: 'head', className: 'iwb-version-diff-head' }, [
                    h('span', { key: 'l', className: 'iwb-version-diff-label' }, '与当前版本差异'),
                    h('span', { key: 'c', className: 'iwb-foot-hint' }, diffRows.length ? '字段差异 ' + diffRows.length + ' 项' : '无字段差异'),
                  ]),
                  diffRows.length ? h('div', { key: 'rows', className: 'iwb-version-diff-rows' }, diffRows.map(function (r) {
                    return h('div', { key: r.label, className: 'iwb-version-diff-row' }, [
                      h('span', { key: 'l', className: 'iwb-version-diff-field' }, r.label),
                      h('span', { key: 'b', className: 'iwb-version-diff-before', title: r.before || '' }, r.before || '（空）'),
                      h('span', { key: 'a', className: 'iwb-version-diff-arrow', 'aria-hidden': 'true' }, '→'),
                      h('span', { key: 'n', className: 'iwb-version-diff-after', title: r.now || '' }, r.now || '（空）'),
                    ])
                  })) : null,
                  refDiffLines.length ? h('div', { key: 'images', className: 'iwb-version-diff-images' }, refDiffLines.map(function (line, i) {
                    return h('div', { key: 'ref' + i, className: 'iwb-version-diff-image-row' }, line)
                  })) : null,
                  !diffRows.length && !refDiffLines.length
                    ? h('div', { key: 'same', className: 'iwb-foot-hint' }, '与当前版本没有字段或图片差异')
                    : null,
                ]) : null,
                h('div', { key: 'acts', className: 'iwb-version-detail-actions' }, [
                  !isCurrent ? h('button', {
                    key: 'compare', type: 'button', className: 'iwb-btn small primary',
                    title: '对比所选版本与当前版本的字段和图片差异',
                    onClick: function () {
                      if (snapshot) setCompare({ version: activeVersion, snapshot: snapshot })
                      else compareVersion(activeVersion)
                    },
                  }, '与当前比较') : null,
                  !isCurrent ? h('button', {
                    key: 'rollback', type: 'button', className: 'iwb-btn small iwb-btn-soft',
                    disabled: locked, title: locked ? '角色已锁定，解锁后才能回滚' : '低频操作：回滚前会确认影响并生成新版本快照，当前版本仍保留',
                    onClick: function () { rollback(activeVersion, { impact: diffRows.map(function (r) { return r.label }), added: compareSummary ? compareSummary.added : [], removed: compareSummary ? compareSummary.removed : [] }) },
                  }, '回滚到此版本…') : null,
                  isCurrent ? h('span', { key: 'cur', className: 'iwb-foot-hint' }, '当前正在使用这个版本') : null,
                  locked ? h('span', { key: 'locked-hint', className: 'iwb-foot-hint iwb-version-locked-hint' }, '角色已锁定：解锁后才能回滚；旧版本仍可查看与对比。') : null,
                  !isCurrent ? h('span', { key: 'safe-note', className: 'iwb-foot-hint iwb-version-safe-note' }, '回滚前会二次确认影响；会生成新版本，当前版本仍保留在版本记录中。') : null,
                ]),
              ]
              : h('div', { key: 'idle', className: 'iwb-foot-hint' }, '选择左侧版本查看快照'),
      ]),
    ]),
  ])
}

function renderDangerNode(v) {
  const { creating, deleteArmed, removeSelectedRole, saving, selectedRole, setDeleteArmed } = v
  return !creating && selectedRole ? h('div', { key: 'danger', className: 'iwb-role-danger' }, [
      h('button', {
        key: 'del', type: 'button', className: cx('iwb-btn small', deleteArmed ? 'danger confirm' : 'danger'), disabled: saving,
        onClick: removeSelectedRole,
      }, deleteArmed ? '确认删除' : '删除角色'),
      deleteArmed ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', disabled: saving, onClick: function () { setDeleteArmed(false) } }, '取消') : null,
      h('span', { key: 'hint', className: 'iwb-foot-hint' }, '删除后会移入回收站，可在左侧「回收站」恢复'),
    ]) : null
}

export { renderConsistencyNode, renderConsistencyOverallBar, renderVersionsNode, renderDangerNode }
