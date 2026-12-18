// 角色库主渲染视图：从 RoleWorkspace 拆出的纯渲染片段。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { CONSISTENCY_PROBLEM_TAGS, emptyRoleDraft, roleLifecycleOf, rolePrimaryRefOf } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { historyImagePath, roleRefPath } from '../shared/paths.js'
import { React, h } from '../shared/react.js'
import { Field, Icon, Img, SearchInput } from '../shared/ui.js'
import { renderPromptExtraField, renderRoleAssistBar, renderRoleDetailsNode, renderRoleManageNode, renderRolePreviewNode } from './RoleWorkspaceFormViews.js'
import { roleCardTitle, roleSectionTitle, roleTip } from './role-help.js'

function renderConsistencyNode(v) {
  const { actionBusy, adoptBestConsistencyBaseline, adoptHistoryBaseline, assistInfo, cancelRoleJob, consistencyAdviceFor, consistencyDraftOf, consistencyNote, consistencyPrompts, consistencyScenes, consistencyScore, creating, onOpenImage, parseConsistencyScenes, providerLabel, rerunConsistencyScene, rerunFailedOrLow, roleAssistBusy, roleAssistNote, roleJob, runConsistency, runRoleAssist, saveConsistency, saveConsistencyResult, selectedRole, setConsistencyNote, setConsistencyScenes, setConsistencyScore, toast, updateConsistencyDraft } = v
  return !creating && selectedRole ? (function () {
      const c = selectedRole.consistency || { status: 'pending', score: 0, note: '', version: '', results: [] }
      const statusLabel = c.status === 'passed' ? '通过' : c.status === 'failed' ? '未通过' : (c.results && c.results.length ? '待评分' : '未测试')
      const scenes = parseConsistencyScenes()
      const sceneCount = scenes.length || consistencyPrompts.length || 2
      const resultWithImage = c.results && c.results.length ? c.results.filter(function (r) { return r && r.historyId }) : []
      const adoptedConsistency = !!(selectedRole.baseline && selectedRole.baseline.source === 'consistency' && resultWithImage.some(function (r) { return r.historyId === selectedRole.baseline.historyId }))
      const baselineSuggestion = c.status === 'passed' && resultWithImage.length && !adoptedConsistency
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
        h('div', { key: 'line', className: 'iwb-row', style: { flexWrap: 'wrap' } }, [
          h('button', {
            key: 'ct', type: 'button', className: 'iwb-btn small',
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
          roleJob && roleJob.kind === 'consistency'
            ? h('span', { key: 'stage', className: 'iwb-foot-hint' }, roleJob.stage || '生成中…')
            : null,
          h('span', { key: 's', className: cx('iwb-pill', c.status === 'passed' && 'ok', c.status === 'failed' && 'lock') }, statusLabel),
          c.score ? h('span', { key: 'sc', className: 'iwb-foot-hint' }, '平均分 ' + c.score) : null,
          h('span', { key: 'n', className: 'iwb-foot-hint' }, c.note || '尚未运行一致性测试'),
        ]),
        baselineSuggestion,
        h('details', { key: 'consistency-scenes', className: 'iwb-role-prompt-view' }, [
          h('summary', { key: 's' }, '自定义测试场景（每行一个，最多 3 个）'),
          h('div', { key: 'b', className: 'iwb-role-prompt-list' }, [
            h('textarea', {
              key: 'ta', className: 'iwb-textarea', rows: 3, value: consistencyScenes,
              placeholder: '每行一个测试场景；留空使用默认场景',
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
              h('div', { key: 'score', className: 'iwb-consistency-score' }, [
                h('input', {
                  key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input small', placeholder: '得分 0-100',
                  value: d.score,
                  onChange: function (e) { updateConsistencyDraft(d.key, { score: e.target.value }) },
                  onBlur: function (e) {
                    const raw = String(e.target.value || '').trim()
                    const val = raw === '' ? null : Number(raw)
                    if (val !== null && (!Number.isFinite(val) || val < 0 || val > 100)) { toast('分数需为 0-100', 'error'); return }
                    saveConsistencyResult(i, d.key, { score: val })
                  },
                }),
                h('span', { key: 'h', className: 'iwb-foot-hint' }, '问题标签'),
              ]),
              h('div', { key: 'tags', className: 'iwb-consistency-tags' }, CONSISTENCY_PROBLEM_TAGS.map(function (tag) {
                const active = d.problems.indexOf(tag) >= 0
                return h('button', {
                  key: tag, type: 'button', className: cx('iwb-consistency-tag', active && 'active'),
                  'aria-pressed': active,
                  onClick: function () {
                    const next = active ? d.problems.filter(function (x) { return x !== tag }) : d.problems.concat([tag])
                    updateConsistencyDraft(d.key, { problems: next })
                    saveConsistencyResult(i, d.key, { problems: next })
                  },
                }, tag)
              })),
              h('input', {
                key: 'note', type: 'text', className: 'iwb-input small', placeholder: '本场景备注（可选）',
                value: d.note,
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
                      runRoleAssist(action, focus)
                    },
                  }, roleAssistBusy === 'extract' || roleAssistBusy === 'refine'
                    ? 'AI 修复中…'
                    : (assistInfo.visionAvailable && selectedRole.refs.length ? 'AI 结合参考图修复设定' : 'AI 修复设定')),
                  roleAssistNote ? h('span', { key: 'n', className: 'iwb-foot-hint' }, roleAssistNote) : null,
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
        c.results && c.results.length ? h('div', { key: 'score', className: 'iwb-consistency-score' }, [
          h('input', { key: 's', type: 'number', min: 0, max: 100, className: 'iwb-input small', placeholder: '总体分数 0-100', value: consistencyScore, onChange: function (e) { setConsistencyScore(e.target.value) } }),
          h('input', { key: 'n', type: 'text', className: 'iwb-input small', placeholder: '评分说明（可选）', value: consistencyNote, onChange: function (e) { setConsistencyNote(e.target.value) } }),
          h('button', { key: 'p', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy, onClick: function () { saveConsistency('passed') } }, '标记通过'),
          h('button', { key: 'f', type: 'button', className: 'iwb-btn tiny', disabled: !!actionBusy, onClick: function () { saveConsistency('failed') } }, '未通过'),
        ]) : null,
      ])
    })() : null
}

function renderVersionsNode(v) {
  const { compareVersion, creating, latestVersion, rollback, selectedRole } = v
  return !creating && selectedRole ? h('div', { key: 'versions', className: 'iwb-role-section' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('版本记录', 'versions'),
        h('span', { key: 'c', className: 'iwb-section-sub' }, selectedRole.versions.length + ' 个版本'),
      ]),
    ]),
      h('div', { key: 'list', className: 'iwb-version-list' }, selectedRole.versions.slice().reverse().map(function (v) {
        return h('div', { key: v.version, className: 'iwb-version-row' }, [
          h('div', { key: 'm', className: 'iwb-version-meta' }, [
            h('span', { key: 'v', className: 'iwb-version-tag' }, v.version),
            h('span', { key: 'n', className: 'iwb-version-note' }, v.note || '保存修改'),
            h('span', { key: 't', className: 'iwb-version-time' }, formatTime(v.time)),
          ]),
          v.version !== latestVersion
            ? h('div', { key: 'acts', className: 'iwb-row' }, [
              h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny', onClick: function () { compareVersion(v.version) } }, '对比'),
              h('button', { key: 'r', type: 'button', className: 'iwb-btn tiny', onClick: function () { rollback(v.version) } }, '回滚'),
            ])
            : h('span', { key: 'cur', className: 'iwb-foot-hint' }, '当前版本'),
        ])
      })),
    ]) : null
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

function renderRoleLifecycle(v) {
  const { actionBusy, generateFullBody, generatePortrait, generateThreeView, refFileRef, rerunFailedOrLow, runConsistency, selectedRole } = v
  if (!selectedRole) return null
  const lc = roleLifecycleOf(selectedRole)
  const locked = selectedRole.status === '已锁定'
  const busy = !!actionBusy
  let hint = ''
  if (lc.stageKey === 'draft') hint = '下一步：上传参考图，或先生成头像 / 转面板作为基础参考。'
  else if (lc.stageKey === 'refs-basic') hint = !lc.hasPortrait
    ? '下一步：生成头像补齐脸部参考。'
    : '下一步：生成全身图或转面板补齐全身参考。'
  else if (lc.stageKey === 'refs-complete') hint = lc.consistencyStatus === 'failed'
    ? '一致性测试评分未通过：查看下方「一致性测试」建议并重跑低分场景，或调整角色设定。'
    : (lc.hasConsistencyResults
      ? '测试图待评分或部分完成，可在下方「一致性测试」继续评分或重跑。'
      : '参考图已基本完整，下一步运行一致性测试验证跨场景稳定性。')
  else if (lc.stageKey === 'verified') hint = '一致性测试已通过；可在「管理信息」把状态改为「已锁定」，或直接用于角色出演。'
  else if (lc.stageKey === 'locked') hint = '角色已锁定；需要修改时到「管理信息」把状态改回「可用」或「草稿」。'
  else if (lc.stageKey === 'archived') hint = '角色已归档；可在「管理信息」把状态改回「可用」或「草稿」后继续使用。'
  const actions = []
  if (!locked && !lc.archived && lc.stageKey === 'draft') {
    actions.push(h('button', {
      key: 'upload', type: 'button', className: 'iwb-btn small primary', disabled: busy,
      onClick: function () { if (refFileRef && refFileRef.current) refFileRef.current.click() },
    }, '上传参考图'))
    actions.push(h('button', {
      key: 'portrait', type: 'button', className: 'iwb-btn small', disabled: busy,
      onClick: generatePortrait,
    }, actionBusy === 'portrait' ? '头像生成中…' : '生成头像'))
    actions.push(h('button', {
      key: 'sheet', type: 'button', className: 'iwb-btn small', disabled: busy,
      onClick: generateThreeView,
    }, actionBusy === 'threeView' ? '转面板生成中…' : '生成转面板'))
  } else if (!locked && !lc.archived && lc.stageKey === 'refs-basic') {
    actions.push(h('button', {
      key: 'primary', type: 'button', className: 'iwb-btn small primary', disabled: busy,
      onClick: lc.hasPortrait ? generateFullBody : generatePortrait,
    }, lc.hasPortrait ? (actionBusy === 'fullBody' ? '全身图生成中…' : '生成全身图') : (actionBusy === 'portrait' ? '头像生成中…' : '生成头像')))
    actions.push(h('button', {
      key: 'sheet', type: 'button', className: 'iwb-btn small', disabled: busy,
      onClick: generateThreeView,
    }, actionBusy === 'threeView' ? '转面板生成中…' : '生成转面板'))
  } else if (!locked && !lc.archived && lc.stageKey === 'refs-complete') {
    if (lc.consistencyStatus === 'failed' && lc.hasConsistencyResults) {
      actions.push(h('button', {
        key: 'retry', type: 'button', className: 'iwb-btn small primary', disabled: busy,
        onClick: rerunFailedOrLow,
      }, '重跑失败 / 低分'))
    } else {
      actions.push(h('button', {
        key: 'run', type: 'button', className: 'iwb-btn small primary', disabled: busy,
        onClick: runConsistency,
      }, actionBusy === 'consistency' ? '一致性测试生成中…' : '运行一致性测试'))
    }
  }
  const pillClass = lc.stageKey === 'verified' ? 'ok' : (lc.consistencyStatus === 'failed' ? 'lock' : '')
  return h('section', { key: 'lifecycle', className: 'iwb-role-section iwb-role-lifecycle' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('角色进度', 'lifecycle'),
        h('span', { key: 'stage', className: cx('iwb-pill', pillClass) }, lc.stageLabel),
      ]),
    ]),
    h('ol', { key: 'steps', className: 'iwb-role-steps' }, lc.steps.map(function (step, i) {
      const current = step.key === lc.stageKey
      return h('li', {
        key: step.key,
        className: cx('iwb-role-step', step.done && 'done', current && 'current'),
        'aria-current': current ? 'step' : undefined,
      }, [
        h('span', { key: 'dot', className: 'iwb-role-step-dot' }, step.done ? h(Icon, { name: 'check', size: 10 }) : String(i + 1)),
        h('span', { key: 'label', className: 'iwb-role-step-label' }, step.label),
      ])
    })),
    h('div', { key: 'next', className: 'iwb-role-lifecycle-next' }, [
      h('div', { key: 'hint', className: 'iwb-foot-hint' }, hint),
      actions.length ? h('div', { key: 'acts', className: 'iwb-role-lifecycle-actions' }, actions) : null,
    ]),
  ])
}

function renderRoleWorkspace(v) {
  const { actionBusy, addDraftRefFiles, addReferenceFile, adoptBestConsistencyBaseline, adoptHistoryBaseline, assistInfo, baselineSourceText, cancelRoleJob, compare, compareDialogRef, compareVersion, consistencyAdviceFor, consistencyDraftOf, consistencyNote, consistencyPrompts, consistencyScenes, consistencyScore, createKind, createKindLabel, createRefBusy, creating, deleteArmed, detailBusy, draft, draftRefFileRef, draftRefs, filter, genConfirm, generateExpression, generateFullBody, generatePortrait, generateThreeView, latestVersion, loadRoleList, onAnalyzeReference, onOpenImage, onUseRole, openTrash, parseConsistencyScenes, primaryRef, providerLabel, refBusy, refFileRef, removeDraftRef, removeReference, removeSelectedRole, rerunConsistencyScene, rerunFailedOrLow, restoreFromTrash, roleAssetPrompts, roleAssistBusy, roleAssistNote, roleJob, roleListBusy, roleMoreBusy, roleTotal, roles, rollback, runConsistency, runRoleAssist, saveConsistency, saveConsistencyResult, saveRole, saving, search, selectRole, selectedId, selectedRole, setCompare, setConsistencyNote, setConsistencyScenes, setConsistencyScore, setCreateGen, setCreateGenTouched, setCreating, setDeleteArmed, setDraft, setDraftPrimary, setDraftRefs, setFilter, setNote, setPrimary, setReferenceType, setSearch, setSelectedId, setTrashOpen, setUploadRefRole, startCreate, toast, toggleFavorite, trashBusy, trashDialogRef, trashItems, trashLoading, trashOpen, updateConsistencyDraft, updateDraft, updateDraftRef, uploadRefRole, visibleRoles } = v
  const promptExtraField = function () { return renderPromptExtraField(v) }
  const roleAssistBar = function (opts) { return renderRoleAssistBar(v, opts) }
  const roleDetailsNode = function () { return renderRoleDetailsNode(v) }
  const roleManageNode = function () { return renderRoleManageNode(v) }
  const rolePreviewNode = function () { return renderRolePreviewNode(v) }
  const consistencyNode = renderConsistencyNode(v)
  const versionsNode = renderVersionsNode(v)
  const dangerNode = renderDangerNode(v)
  return h(React.Fragment, null, [
      h('div', { key: 'layout', className: 'iwb-role-layout iwb-role-simple' }, [
      h('aside', { key: 'list', className: 'iwb-side' }, [
        h('div', { key: 'hd', className: 'iwb-side-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', className: 'iwb-side-title' }, '角色库'),
            h('div', { key: 'b', className: 'iwb-side-sub' }, roleTotal ? '共 ' + roleTotal + ' 个角色' : '独立人物资产'),
          ]),
          h('button', { key: 'n', type: 'button', className: cx('iwb-btn small', roleTotal === 0 ? 'primary' : 'iwb-btn-soft'), onClick: startCreate }, [
            h(Icon, { key: 'i', name: 'plus', size: 13 }), '新建角色',
          ]),
        ]),
        h('div', { key: 'search', className: 'iwb-search-row' }, h(SearchInput, {
          key: 's', value: search, placeholder: '搜索角色',
          onChange: function (e) { setSearch(e.target.value) },
          onClear: function () { setSearch('') },
        })),
        h('div', { key: 'chips', className: 'iwb-chip-row' }, [['all', '全部'], ['favorite', '收藏']].map(function (x) {
          return h('button', {
            key: x[0], type: 'button',
            className: cx('iwb-chip', filter === x[0] && 'active'),
            'aria-pressed': filter === x[0],
            onClick: function () { setFilter(x[0]) },
          }, x[1])
        })),
        h('div', { key: 'roles', className: 'iwb-shelf-list' }, [
          roleListBusy && visibleRoles.length === 0
            ? h('div', { key: 'loading', className: 'iwb-empty' }, '读取角色库…')
            : visibleRoles.length === 0
              ? h('div', { key: 'empty', className: 'iwb-empty' }, [
                h('div', { key: 'a' }, roleTotal === 0 ? '还没有角色' : '没有匹配的角色'),
                h('div', { key: 'b', className: 'iwb-empty-sub' }, roleTotal === 0 ? '点击「新建角色」建立第一个角色资产' : '换个关键词或筛选条件'),
              ])
              : h(React.Fragment, { key: 'items' }, visibleRoles.map(function (role) {
                const pr = rolePrimaryRefOf(role)
                const sub = [role.status === '已锁定' ? '已锁定' : '', role.tags].filter(Boolean).join(' · ') || role.appearance || '未填写描述'
                return h('div', {
                  key: role.id,
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': '角色 ' + (role.name || ''),
                  className: cx('iwb-asset-card', 'iwb-role-card', selectedId === role.id && !creating && 'active'),
                  onClick: function () { selectRole(role) },
                  onKeyDown: function (ev) {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault()
                      selectRole(role)
                    }
                  },
                }, [
                  h('div', { key: 'av', className: 'iwb-asset-thumb' },
                    pr ? h(Img, { path: roleRefPath(role.id, pr.id), alt: role.name }) : h('div', { className: 'iwb-role-initial' }, String(role.name || '角').slice(0, 1))),
                  h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                    h('div', { key: 'n', className: 'iwb-asset-name', title: role.name }, role.name),
                    h('div', { key: 't', className: 'iwb-asset-tag' }, sub),
                  ]),
                  h('button', {
                    key: 'fav', type: 'button', className: cx('iwb-role-star', role.favorite && 'on'), title: role.favorite ? '取消收藏' : '收藏',
                    onClick: function (ev) { toggleFavorite(role, ev) },
                  }, role.favorite ? '★' : '☆'),
                ])
              })),
          visibleRoles.length > 0 && visibleRoles.length < roleTotal
            ? h('button', {
              key: 'more', type: 'button', className: 'iwb-btn small',
              style: { margin: '6px 0', flexShrink: 0 }, disabled: roleMoreBusy,
              onClick: function () { loadRoleList({ append: true }) },
            }, roleMoreBusy ? '加载中…' : ('加载更多（' + visibleRoles.length + ' / ' + roleTotal + '）'))
            : null,
        ]),
        h('div', { key: 'foot', className: 'iwb-role-side-foot' }, [
          h('button', { key: 'trash', type: 'button', className: 'iwb-link', onClick: openTrash }, '回收站'),
        ]),
      ]),
      h('main', { key: 'main', className: 'iwb-role-main' }, [
        !creating && !selectedRole
          ? (selectedId || detailBusy
            ? h('div', { key: 'loading', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
              h('span', { key: 's', className: 'iwb-spinner' }),
              h('span', { key: 't' }, '读取角色详情…'),
            ])
            : h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
              h(Icon, { key: 'i', name: 'user', size: 30 }),
              h('div', { key: 'a' }, '还没有角色'),
              h('div', { key: 'b', className: 'iwb-empty-sub' }, '点击「新建角色」，填名称和外观描述即可；也可以上传参考图后生成头像、全身图、转面板和表情。'),
            ]))
          : h('div', { key: 'panel', className: cx('iwb-role-panel', creating && 'iwb-role-creating') }, [
            h('div', { key: 'hd', className: cx('iwb-role-panel-head', creating && 'iwb-role-create-head') }, [
              h('div', { key: 't' }, [
                h('div', { key: 'a', className: 'iwb-role-panel-title-row' }, [
                  h('span', { key: 't', className: 'iwb-role-panel-title' }, creating ? '新建角色' : '角色详情'),
                  roleTip(creating ? 'createBasics' : 'overview', creating ? '新建角色' : '角色详情'),
                ]),
                h('div', { key: 'b', className: 'iwb-role-panel-sub' }, creating
                  ? '填写名称和外观描述即可；参考图可选'
                  : (selectedRole ? '参考图 ' + selectedRole.refs.length + ' 张 · 版本 ' + selectedRole.versions.length + ' 个' + (selectedRole.status === '已锁定' ? ' · 已锁定' : '') : '')),
              ]),
              !creating && selectedRole ? h('div', { key: 'acts', className: 'iwb-row' }, [
                h('button', {
                  key: 'use', type: 'button', className: 'iwb-btn small',
                  disabled: selectedRole.refs.length === 0,
                  title: selectedRole.refs.length === 0 ? '先生成或上传至少一张参考图' : '带入图片创作的「角色出演」模式',
                  onClick: function () { onUseRole && onUseRole(selectedRole) },
                }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '用于角色出演']),
              ]) : null,
            ]),
            h('div', { key: 'body', className: cx('iwb-role-panel-body', creating && 'iwb-role-create-body') }, creating ? h('div', { key: 'create', className: 'iwb-role-create' }, [
              h('div', { key: 'grid', className: 'iwb-role-create-grid' }, [
                h('section', { key: 'basics', className: 'iwb-role-create-card' }, [
                  h('div', { key: 'head', className: 'iwb-role-create-card-head' }, [
                    h('div', { key: 't' }, [
                      roleCardTitle('基础设定', 'createBasics'),
                      h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '名称与外观描述会写入后续参考图的生成提示词'),
                    ]),
                  ]),
                  h(Field, { key: 'name', label: '角色名称' },
                    h('input', { type: 'text', className: 'iwb-input', value: draft.name, placeholder: '例如：小鱼', onChange: function (e) { updateDraft('name', e.target.value) } })),
                  h(Field, { key: 'appearance', label: '外观描述', hint: '只写人物本体：发型、五官、体型、气质与标志配饰；服装交给默认服饰或参考图' },
                    h('textarea', {
                      className: 'iwb-textarea iwb-role-create-appearance', rows: 5, value: draft.appearance,
                      placeholder: '例如：银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
                      onChange: function (e) { updateDraft('appearance', e.target.value) },
                    })),
                  roleAssistBar({ hasRefs: draftRefs.length > 0 }),
                ]),
                h('div', { key: 'side', className: 'iwb-role-create-side' }, [
                  h('section', { key: 'refs', className: 'iwb-role-create-card' }, [
                    h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
                      h('div', { key: 't' }, [
                        roleCardTitle('参考图', 'createRefs'),
                        h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, draftRefs.length ? '已添加 ' + draftRefs.length + ' / 6 张，生成时会带入以保持角色一致' : '可选；上传后默认生成转面板'),
                      ]),
                      h('button', {
                        key: 'u', type: 'button', className: 'iwb-btn small',
                        disabled: createRefBusy || draftRefs.length >= 6,
                        onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
                      }, createRefBusy ? '读取中…' : [h(Icon, { key: 'i', name: 'upload', size: 12 }), draftRefs.length ? '继续上传' : '上传']),
                      h('input', {
                        key: 'f', ref: draftRefFileRef, type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' },
                        onChange: function (ev) {
                          const files = ev.target.files ? Array.from(ev.target.files) : []
                          ev.target.value = ''
                          addDraftRefFiles(files)
                        },
                      }),
                    ]),
                    draftRefs.length ? h('div', { key: 'grid', className: 'iwb-ref-grid iwb-draft-ref-grid' }, draftRefs.map(function (ref) {
                      return h('div', { key: ref.localId, className: cx('iwb-role-ref', 'iwb-role-draft-ref', ref.primary && 'primary') }, [
                        h('div', { key: 'im', className: 'iwb-role-ref-img iwb-role-draft-ref-img' }, [
                          h('img', { key: 'img', src: ref.dataUrl, alt: ref.label || ref.name }),
                          ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok iwb-role-draft-ref-badge' }, '主参考') : null,
                          h('button', {
                            key: 'rm', type: 'button', className: 'iwb-role-draft-ref-remove', title: '移除', 'aria-label': '移除参考图',
                            onClick: function () { removeDraftRef(ref.localId) },
                          }, h(Icon, { name: 'x', size: 12 })),
                        ]),
                        h('div', { key: 'meta', className: 'iwb-role-draft-ref-body' }, [
                          h('input', {
                            key: 'l', type: 'text', className: 'iwb-input small', value: ref.label, placeholder: '标签（可选）',
                            'aria-label': '参考图标签',
                            onChange: function (e) { updateDraftRef(ref.localId, { label: e.target.value }) },
                          }),
                          h('select', {
                            key: 'rr', className: 'iwb-input small', value: ref.refRole || '参考图',
                            'aria-label': '参考图类型',
                            onChange: function (e) { updateDraftRef(ref.localId, { refRole: e.target.value }) },
                          }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                          h('button', {
                            key: 'sp', type: 'button', className: 'iwb-role-draft-ref-set',
                            disabled: ref.primary,
                            onClick: function () { setDraftPrimary(ref.localId) },
                          }, ref.primary ? '当前主参考' : '设为主参考'),
                        ]),
                      ])
                    })) : h('button', {
                      key: 'empty', type: 'button', className: 'iwb-role-ref-empty',
                      disabled: createRefBusy,
                      onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
                    }, [
                      h(Icon, { key: 'i', name: 'upload', size: 20 }),
                      h('strong', { key: 't' }, createRefBusy ? '读取中…' : '点击上传参考图'),
                      h('span', { key: 's' }, '支持多张图片，最多 6 张；也可以不上传直接按描述生成'),
                    ]),
                  ]),
                  h('section', { key: 'kind', className: 'iwb-role-create-card' }, [
                    h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
                      h('div', { key: 't' }, [
                        roleCardTitle('创建后生成', 'createGenerate'),
                        h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '选择同步生成的第一张参考图；仅创建可先保存设定'),
                      ]),
                    ]),
                    h('div', { key: 'kinds', className: 'iwb-role-kind-grid' }, [
                      ['portrait', '头像', '正面头像 / 胸像'],
                      ['fullBody', '全身图', '正面全身站姿'],
                      ['threeView', '转面板', '多角度设定图'],
                      ['expression', '表情', '3×3 九宫格'],
                    ].map(function (x) {
                      const active = createKind === x[0]
                      return h('button', {
                        key: x[0], type: 'button',
                        className: cx('iwb-role-kind-btn', active && 'active'),
                        'aria-pressed': active,
                        onClick: function () { setCreateGenTouched(true); setCreateGen(x[0]) },
                      }, [
                        h('span', { key: 'l', className: 'iwb-role-kind-label' }, x[1]),
                        h('span', { key: 'd', className: 'iwb-role-kind-desc' }, x[2]),
                        active ? h('span', { key: 'c', className: 'iwb-role-kind-check' }, h(Icon, { name: 'check', size: 10 })) : null,
                      ])
                    })),
                    promptExtraField(),
                    h('div', { key: 'note', className: 'iwb-role-create-note' }, draftRefs.length
                      ? '生成会带入已上传参考图，并调用 ' + providerLabel + ' 计费。'
                      : '未上传参考图时会按外观描述直接生成；也可以点底部「仅创建」先保存角色。'),
                  ]),
                ]),
              ]),
              h('details', { key: 'details', className: 'iwb-role-advanced' }, [
                h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['角色细节（视觉锚点 / 锁定项 / 默认造型 / 人设）', roleTip('details', '角色细节')]),
                h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleDetailsNode()),
              ]),
              h('details', { key: 'manage', className: 'iwb-role-advanced' }, [
                h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['管理信息（状态 / 标签 / 别名 / 版本说明）', roleTip('manage', '管理信息')]),
                h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleManageNode()),
              ]),
              rolePreviewNode(),
            ]) : [
              selectedRole && selectedRole.status === '已锁定'
                ? h('div', { key: 'locked', className: 'iwb-validation iwb-locked-hint' }, '该角色已锁定：编辑、参考图变更、生成和回滚都会被拒绝。需要修改时，在下方「管理信息」把状态改为「可用」或「草稿」再保存。')
                : null,
              renderRoleLifecycle(v),
              h('div', { key: 'identity', className: 'iwb-role-identity' }, [
                h('div', { key: 'av', className: 'iwb-role-avatar' },
                  primaryRef
                    ? h(Img, { path: roleRefPath(selectedRole.id, primaryRef.id), alt: selectedRole.name, onClick: function () { onOpenImage(roleRefPath(selectedRole.id, primaryRef.id), selectedRole.name + ' · ' + primaryRef.label) } })
                    : h('div', { className: 'iwb-role-initial big' }, String(selectedRole.name || '角').slice(0, 1))),
                h('div', { key: 'fields', style: { flex: 1, minWidth: 0 } }, [
                  h(Field, { key: 'name', label: '角色名称' },
                    h('input', {
                      type: 'text', className: 'iwb-input iwb-role-name-input', value: draft.name, placeholder: '角色名',
                      onChange: function (e) { updateDraft('name', e.target.value) },
                    })),
                  h('div', { key: 'meta', className: 'iwb-role-stats' }, '参考图 ' + selectedRole.refs.length + ' 张 · 基准：' + (primaryRef ? primaryRef.label : '未设置') + (baselineSourceText ? ' · ' + baselineSourceText : '')),
                ]),
              ]),
              h('section', { key: 'appearance', className: 'iwb-role-section iwb-role-appearance-section' }, [
                h('div', { key: 'h', className: 'iwb-section-head' }, [
                  h('div', { key: 'l', className: 'iwb-section-head-left' }, [
                    roleSectionTitle('外观描述', 'appearance'),
                  ]),
                ]),
                h('textarea', {
                  key: 'ta', className: 'iwb-textarea iwb-role-appearance-textarea', rows: 4, value: draft.appearance,
                  'aria-label': '外观描述',
                  placeholder: '例如：银发红瞳的少女，齐肩直发带薄刘海，冷淡气质，左耳银色耳坠',
                  onChange: function (e) { updateDraft('appearance', e.target.value) },
                }),
                roleAssistBar({ hasRefs: !!(selectedRole && selectedRole.refs && selectedRole.refs.length) }),
              ]),
              h('section', { key: 'refs', className: 'iwb-role-section' }, [
                h('div', { key: 'h', className: 'iwb-section-head' }, [
                  h('div', { key: 'l', className: 'iwb-section-head-left' }, [
                    roleSectionTitle('参考图', 'references'),
                    h('span', { key: 'c', className: 'iwb-section-sub' }, selectedRole.refs.length + ' 张'),
                  ]),
                  h('div', { key: 'a', className: 'iwb-row' }, [
                    h('select', {
                      key: 'rr', className: 'iwb-input small iwb-role-upload-type', value: uploadRefRole,
                      disabled: refBusy || selectedRole.status === '已锁定',
                      title: '上传参考图时使用的类型', 'aria-label': '上传参考图类型',
                      onChange: function (e) { setUploadRefRole(e.target.value) },
                    }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                    h('button', {
                      key: 'u', type: 'button', className: 'iwb-btn small',
                      disabled: refBusy || selectedRole.status === '已锁定',
                      onClick: function () { if (refFileRef.current) refFileRef.current.click() },
                    }, refBusy ? '上传中…' : '上传参考图'),
                    h('input', {
                      key: 'f', ref: refFileRef, type: 'file', accept: 'image/*', style: { display: 'none' },
                      onChange: function (ev) {
                        const file = ev.target.files && ev.target.files[0]
                        ev.target.value = ''
                        if (file) addReferenceFile(file)
                      },
                    }),
                  ]),
                ]),
                selectedRole.status === '已锁定'
                  ? h('div', { key: 'hint', className: 'iwb-foot-hint' }, '角色已锁定，解锁后才能修改参考图')
                  : null,
                selectedRole.refs.length === 0
                  ? h('div', { key: 'empty', className: 'iwb-empty', style: { padding: '16px 10px' } }, [
                    h('div', { key: 'a' }, '还没有参考图'),
                    h('div', { key: 'b', className: 'iwb-empty-sub' }, '上传一张角色图，或直接在下方按设定生成'),
                  ])
                  : h('div', { key: 'grid', className: 'iwb-ref-grid' }, selectedRole.refs.map(function (ref) {
                    const path = roleRefPath(selectedRole.id, ref.id)
                    return h('div', { key: ref.id, className: cx('iwb-role-ref', ref.primary && 'primary') }, [
                      h('div', { key: 'im', className: 'iwb-role-ref-img' }, h(Img, { path: path, alt: ref.label, onClick: function () { onOpenImage(path, selectedRole.name + ' · ' + ref.label) } })),
                      h('div', { key: 'meta', className: 'iwb-role-ref-meta' }, [
                        h('div', { key: 'l', className: 'iwb-role-ref-name-row' }, [
                          h('span', { key: 'n', className: 'iwb-ref-name', title: ref.label }, ref.label),
                          ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok' }, '基准') : null,
                        ]),
                        h('select', {
                          key: 'r', className: 'iwb-input small iwb-role-ref-type-select',
                          value: ref.refRole || '参考图',
                          disabled: selectedRole.status === '已锁定',
                          'aria-label': '参考图类型：' + (ref.label || ''),
                          title: '修改参考图类型，会影响智能选图和提示词约束',
                          onChange: function (e) { setReferenceType(ref.id, e.target.value) },
                        }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
                        h('div', { key: 'a', className: 'iwb-row iwb-role-ref-actions', style: { flexWrap: 'wrap' } }, [
                          !ref.primary ? h('button', { key: 'sp', type: 'button', className: 'iwb-btn tiny', onClick: function () { setPrimary(ref.id) } }, '设为基准') : null,
                          onAnalyzeReference ? h('button', {
                            key: 'ai', type: 'button', className: 'iwb-btn tiny', title: '用 DSH 视觉模型理解这张角色参考图',
                            onClick: function () { onAnalyzeReference({ type: 'role', roleId: selectedRole.id, refId: ref.id, name: selectedRole.name + ' · ' + ref.label, path: path }) },
                          }, 'AI 理解') : null,
                          h('button', { key: 'rm', type: 'button', className: 'iwb-btn tiny', onClick: function () { removeReference(ref.id, ref.label) } }, '移除'),
                        ]),
                      ]),
                    ])
                  })),
              ]),
              h('section', { key: 'generate', className: 'iwb-role-section' }, [
                h('div', { key: 'h', className: 'iwb-section-head' }, [
                  h('div', { key: 'l', className: 'iwb-section-head-left' }, [
                    roleSectionTitle('生成角色参考图', 'generate'),
                  ]),
                ]),
                promptExtraField(),
                h('div', { key: 'buttons', className: 'iwb-role-gen-actions' }, [
                  h('button', {
                    key: 'pt', type: 'button', className: 'iwb-btn small',
                    disabled: !!actionBusy || selectedRole.status === '已锁定',
                    title: '按角色设定生成正面头像 / 胸像并加入参考图（会调用 ' + providerLabel + ' 计费）',
                    onClick: generatePortrait,
                  }, actionBusy === 'portrait' ? '头像生成中…' : '生成头像'),
                  h('button', {
                    key: 'fb', type: 'button', className: 'iwb-btn small',
                    disabled: !!actionBusy || selectedRole.status === '已锁定',
                    title: '生成正面全身站姿并加入参考图（会调用 ' + providerLabel + ' 计费）',
                    onClick: generateFullBody,
                  }, actionBusy === 'fullBody' ? '全身图生成中…' : '生成全身图'),
                  h('button', {
                    key: 'ex', type: 'button', className: 'iwb-btn small',
                    disabled: !!actionBusy || selectedRole.status === '已锁定',
                    title: '生成 3×3 九宫格表情并加入参考图（会调用 ' + providerLabel + ' 计费）',
                    onClick: generateExpression,
                  }, actionBusy === 'expression' ? '表情生成中…' : '生成表情'),
                  h('button', {
                    key: 'tv', type: 'button', className: 'iwb-btn small',
                    disabled: !!actionBusy || selectedRole.status === '已锁定',
                    title: '生成正面/侧面/背面全身与脸部特写转面板并加入参考图（会调用 ' + providerLabel + ' 计费）',
                    onClick: generateThreeView,
                  }, actionBusy === 'threeView' ? '转面板生成中…' : '生成转面板'),
                  (roleJob && ['portrait', 'fullBody', 'threeView', 'expression'].indexOf(roleJob.kind) >= 0 && roleJob.id)
                    ? h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', onClick: cancelRoleJob }, '取消生成')
                    : null,
                ]),
                (roleJob && ['portrait', 'fullBody', 'threeView', 'expression'].indexOf(roleJob.kind) >= 0)
                  ? h('div', { key: 'job', className: 'iwb-job-line' }, [
                    h('span', { key: 's', className: 'iwb-spinner' }),
                    h('span', { key: 't' }, roleJob.stage || '生成中…'),
                  ])
                  : null,
                roleAssetPrompts.length ? h('details', { key: 'auto-prompts', className: 'iwb-role-prompt-view' }, [
                  h('summary', { key: 's' }, '查看自动提示词（头像 / 全身图 / 表情 / 转面板）'),
                  h('div', { key: 'list', className: 'iwb-role-prompt-list' }, roleAssetPrompts.map(function (x) {
                    return h('div', { key: x.kind, className: 'iwb-role-prompt-item' }, [
                      h('div', { key: 'h', className: 'iwb-role-prompt-head' }, [
                        h('b', { key: 'l' }, x.label),
                        h('span', { key: 'm' }, x.aspect + ' · ' + x.resolution),
                      ]),
                      h('p', { key: 'p' }, x.prompt),
                    ])
                  })),
                  h('div', { key: 'note', className: 'iwb-foot-hint' }, '实际发送时还会自动附带角色的固定设定（外观、脸部、发型等），并按「补充要求」追加。'),
                ]) : null,
                h('div', { key: 'hint', className: 'iwb-foot-hint' }, selectedRole.status === '已锁定'
                  ? '角色已锁定，请在下方「管理信息」改回可用或草稿后再生成'
                  : '生成会调用 ' + providerLabel + ' 并计费；自动带入非设定图参考'),
              ]),
              h('details', { key: 'details', className: 'iwb-role-advanced' }, [
                h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['角色细节（视觉锚点 / 锁定项 / 默认造型 / 人设）', roleTip('details', '角色细节')]),
                h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleDetailsNode()),
              ]),
              h('details', { key: 'advanced', className: 'iwb-role-advanced' }, [
                h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['一致性测试 / 版本记录 / 删除', roleTip('consistency', '一致性测试与版本')]),
                h('div', { key: 'body', className: 'iwb-role-advanced-body' }, [consistencyNode, versionsNode, dangerNode]),
              ]),
              h('details', { key: 'manage', className: 'iwb-role-advanced' }, [
                h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['管理信息（状态 / 标签 / 别名 / 版本说明）', roleTip('manage', '管理信息')]),
                h('div', { key: 'body', className: 'iwb-role-advanced-body' }, roleManageNode()),
              ]),
              rolePreviewNode(),
            ]),
            h('div', { key: 'ft', className: cx('iwb-prompt-footer', creating && 'iwb-role-create-footer') }, [
              h('div', { key: 'act', className: 'iwb-gen-actions' }, creating ? [
                h('button', {
                  key: 'cancel', type: 'button', className: 'iwb-btn',
                  onClick: function () {
                    setCreating(false); setDraftRefs([])
                    if (roles.length) selectRole(roles[0])
                    else { setSelectedId(''); setDraft(emptyRoleDraft()); setNote('') }
                  },
                }, '取消'),
                h('button', { key: 'create-only', type: 'button', className: 'iwb-btn', disabled: saving || createRefBusy, onClick: function () { saveRole(null) } }, '仅创建'),
                h('button', {
                  key: 'create-gen', type: 'button', className: 'iwb-btn primary big', disabled: saving || createRefBusy,
                  onClick: function () { saveRole(createKind) },
                }, saving ? '生成中…' : ('创建并生成' + createKindLabel)),
              ] : [
                h('button', { key: 'save', type: 'button', className: 'iwb-btn primary big', disabled: saving, onClick: function () { saveRole() } }, saving ? '保存中…' : '保存修改'),
              ]),
              h('div', { key: 'hint', className: 'iwb-foot-hint' }, creating
                ? '参考图会随角色创建一起保存；生成会带入参考图（如已上传）并调用 ' + providerLabel + ' 计费'
                : (deleteArmed ? '再次点击「确认删除」将把角色移入回收站' : '保存会生成新版本；版本对比、回滚和删除在「一致性测试 / 版本记录 / 删除」中')),
            ]),
          ]),
      ]),
      compare ? h('div', {
        key: 'compare-modal', className: 'iwb-modal-overlay',
        onMouseDown: function (e) { if (e.target === e.currentTarget) setCompare(null) },
      }, h('div', { className: 'iwb-modal', ref: compareDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-compare-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-compare-title', className: 'iwb-modal-title' }, '版本对比'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, compare.version + ' → 当前版本' + (selectedRole ? ' ' + latestVersion : '')),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭版本对比', onClick: function () { setCompare(null) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, (function () {
          if (!selectedRole) return null
          const fields = [['name', '名称'], ['status', '状态'], ['appearance', '外观描述'], ['face', '脸型 / 五官'], ['hair', '发型 / 发色'], ['eyes', '眼睛'], ['body', '体型'], ['signature', '标志特征'], ['locks', '锁定项'], ['fixed', '固定特征'], ['negative', '负面约束'], ['defaultOutfit', '默认服饰'], ['defaultOutfitId', '关联服饰 ID'], ['hairVariants', '发型变体'], ['situational', '情境穿搭'], ['persona', '人设']]
          const rows = []
          for (const [k, label] of fields) {
            const before = String(compare.snapshot[k] || '')
            const now = String(selectedRole[k] || '')
            if (before !== now) rows.push({ label, before, now })
          }
          const oldRefs = Array.isArray(compare.snapshot.refs) ? compare.snapshot.refs : []
          const newRefs = Array.isArray(selectedRole.refs) ? selectedRole.refs : []
          if (oldRefs.length !== newRefs.length) rows.push({ label: '参考图数量', before: String(oldRefs.length), now: String(newRefs.length) })
          if (rows.length === 0) return h('div', { key: 'same', className: 'iwb-empty' }, [h('div', { key: 'a' }, '这个版本与当前版本没有差异'), h('div', { key: 'b', className: 'iwb-empty-sub' }, '可以继续修改或回滚到其他版本')])
          return h('div', { key: 'diffs', style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, rows.map(function (r, i) {
            return h('div', { key: i, className: 'iwb-version-row', style: { alignItems: 'flex-start' } }, [
              h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
                h('div', { key: 'l', className: 'iwb-version-note' }, r.label),
                h('div', { key: 'o', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap' } }, '旧：' + (r.before || '（空）')),
                h('div', { key: 'n', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap', color: 'var(--iwb-text)' } }, '新：' + (r.now || '（空）')),
              ]),
            ])
          }))
        })()),
      ])) : null,
      trashOpen ? h('div', {
        key: 'trash-modal', className: 'iwb-modal-overlay',
        onMouseDown: function (e) { if (e.target === e.currentTarget) setTrashOpen(false) },
      }, h('div', { className: 'iwb-modal', ref: trashDialogRef, tabIndex: -1, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'iwb-trash-title' }, [
        h('div', { key: 'head', className: 'iwb-modal-head' }, [
          h('div', { key: 't' }, [
            h('div', { key: 'a', id: 'iwb-trash-title', className: 'iwb-modal-title' }, '角色回收站'),
            h('div', { key: 'b', className: 'iwb-modal-sub' }, '删除的角色会保存在 workbench/.trash/roles，可在这里恢复'),
          ]),
          h('button', { key: 'x', type: 'button', className: 'iwb-icon-btn', 'aria-label': '关闭角色回收站', onClick: function () { setTrashOpen(false) }, title: '关闭' }, h(Icon, { name: 'x', size: 18 })),
        ]),
        h('div', { key: 'body', className: 'iwb-modal-body' }, trashLoading
          ? h('div', { key: 'l', className: 'iwb-modal-loading' }, '读取回收站中…')
          : trashItems.length === 0
            ? h('div', { key: 'e', className: 'iwb-empty' }, [
              h('div', { key: 'a' }, '回收站是空的'),
              h('div', { key: 'b', className: 'iwb-empty-sub' }, '删除角色后会出现在这里'),
            ])
            : h('div', { key: 'list', className: 'iwb-row', style: { flexDirection: 'column', alignItems: 'stretch', gap: '8px' } }, trashItems.map(function (item) {
              return h('div', { key: item.trashId, className: 'iwb-version-row' }, [
                h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
                  h('div', { key: 'n', className: 'iwb-version-note' }, item.name + ' · ' + item.status + ' · ' + item.refs + ' 张参考图'),
                  h('div', { key: 't', className: 'iwb-version-time' }, '删除于 ' + formatTime(item.deletedAt)),
                ]),
                h('button', {
                  key: 'r', type: 'button', className: 'iwb-btn tiny', disabled: !!trashBusy,
                  onClick: function () { restoreFromTrash(item) },
                }, trashBusy === item.trashId ? '恢复中…' : '恢复'),
              ])
            }))),
      ])) : null,
      ]),
      h(GenerateConfirmModal, {
        key: 'role-confirm',
        request: genConfirm.request,
        busy: genConfirm.busy,
        error: genConfirm.error,
        onCancel: genConfirm.cancel,
        onConfirm: genConfirm.confirm,
      }),
    ])
}

export { renderRoleWorkspace }
