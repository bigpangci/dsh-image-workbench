// 角色库主视图：两种模式（参考图 / 提示词）与统一的元素设定、生成流程。
import { GenerateConfirmModal } from '../modals/GenerateConfirmModal.js'
import { ROLE_ELEMENT_FIELDS, ROLE_LOCK_FIELDS, ROLE_STATUSES, emptyRoleDraft, normalizeLocksClient, roleConsistencyStateOf, roleKindLabel, roleLifecycleOf, rolePrimaryRefOf, roleRefTypeOfClient, roleRefUseContainClient, roleRefsByOrigin, roleVersionCompare } from '../roles/role-model.js'
import { RoleWordcardModal } from '../roles/RoleWordcardModal.js'
import { fieldMaxLenOf } from '../roles/role-wordbank-model.js'
import { cx } from '../shared/api.js'
import { presetDisplayName } from '../shared/config-model.js'
import { ROLE_REF_ROLE_OPTIONS } from '../shared/constants.js'
import { formatTime } from '../shared/format.js'
import { roleRefPath } from '../shared/paths.js'
import { React, h } from '../shared/react.js'
import { EmptyState, Field, Icon, Img, SearchInput, Skeleton } from '../shared/ui.js'
import {
  renderChangeChipsEditor,
  renderElementSettingsBlock,
  renderPromptExtraField,
  renderPromptGuide,
  renderRoleAssistBar,
  renderRoleDetailsNode,
  renderRoleManageNode,
  renderRolePreviewNode,
} from './RoleWorkspaceFormViews.js'
import { renderConsistencyNode, renderConsistencyOverallBar, renderDangerNode, renderVersionsNode } from './RoleWorkspaceViews.js'
import { roleAssistNotice, roleCardTitle, roleSectionTitle, roleTip } from './role-help.js'

function renderModeSwitch(v) {
  const { roleMode, setRoleMode } = v
  return h('div', { key: 'mode-switch', className: 'iwb-role-mode-switch', role: 'group', 'aria-label': '创建方式' }, [
    h('button', {
      key: 'ref', type: 'button', className: cx('iwb-role-mode-btn', roleMode === 'ref' && 'active'),
      'aria-pressed': roleMode === 'ref',
      onClick: function () { setRoleMode('ref') },
    }, [
      h('span', { key: 't', className: 'iwb-role-mode-title' }, '从参考图创建'),
      h('span', { key: 'd', className: 'iwb-role-mode-desc' }, '上传已有角色图，用 AI 识别角色元素'),
    ]),
    h('button', {
      key: 'prompt', type: 'button', className: cx('iwb-role-mode-btn', roleMode === 'prompt' && 'active'),
      'aria-pressed': roleMode === 'prompt',
      onClick: function () { setRoleMode('prompt') },
    }, [
      h('span', { key: 't', className: 'iwb-role-mode-title' }, '从文字创建'),
      h('span', { key: 'd', className: 'iwb-role-mode-desc' }, '分步填写关键元素，AI 润色'),
    ]),
  ])
}

function renderCreateModeChooser(v) {
  return h('div', { key: 'mode-choose', className: 'iwb-role-mode-choose' }, [
    h('div', { key: 'head', className: 'iwb-role-create-card-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-role-create-card-title' }, '选择创建方式'),
      ]),
    ]),
    h('div', { key: 'grid', className: 'iwb-role-mode-choose-grid' }, [
      h('button', {
        key: 'ref', type: 'button', className: 'iwb-role-mode-card',
        onClick: function () { v.chooseCreateMode('ref') },
      }, [
        h(Icon, { key: 'i', name: 'image', size: 24 }),
        h('strong', { key: 't' }, '从参考图创建'),
        h('span', { key: 'a', title: '上传已有角色图，用 AI 识别角色元素（脸型、发型、服装等）；生成后可只改指定元素，其余保持参考图一致' }, '上传已有角色图，AI 识别元素后可只改指定部分'),
      ]),
      h('button', {
        key: 'prompt', type: 'button', className: 'iwb-role-mode-card',
        onClick: function () { v.chooseCreateMode('prompt') },
      }, [
        h(Icon, { key: 'i', name: 'sparkles', size: 24 }),
        h('strong', { key: 't' }, '从文字创建'),
        h('span', { key: 'a', title: '按步骤填写整体印象、脸部发型、体型特征与服装；每个字段都能让 AI 润色' }, '填写设定字段，每个字段可让 AI 润色'),
      ]),
    ]),
  ])
}

function renderDraftRefsSection(v) {
  const { addDraftRefFiles, createRefBusy, draftRefFileRef, draftRefs, removeDraftRef, setDraftPrimary, updateDraftRef } = v
  return h('section', { key: 'refs', className: 'iwb-role-create-card' }, [
    h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
      h('div', { key: 't' }, [
        roleCardTitle('参考图', 'createRefs'),
        h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, draftRefs.length ? '已添加 ' + draftRefs.length + ' / 6 张，生成时会带入以保持角色一致' : '上传后 AI 可识别角色元素；也可以先生成一张参考图'),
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
      const contain = roleRefUseContainClient({ refRole: ref.refRole, label: ref.label })
      return h('div', { key: ref.localId, className: cx('iwb-role-ref', 'iwb-role-draft-ref', ref.primary && 'primary') }, [
        h('div', { key: 'im', className: cx('iwb-role-ref-img', 'iwb-role-draft-ref-img', contain && 'contain') }, [
          h('img', { key: 'img', src: ref.dataUrl, alt: ref.label || ref.name }),
          ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok iwb-role-draft-ref-badge' }, '基准') : null,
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
          }, ref.primary ? '当前基准' : '设为基准'),
        ]),
      ])
    })) : h('button', {
      key: 'empty', type: 'button', className: 'iwb-role-ref-empty', disabled: createRefBusy,
      onClick: function () { if (draftRefFileRef.current) draftRefFileRef.current.click() },
    }, [
      h(Icon, { key: 'i', name: 'upload', size: 20 }),
      h('strong', { key: 't' }, createRefBusy ? '读取中…' : '点击上传参考图'),
      h('span', { key: 's' }, '支持多张图片，最多 6 张；上传后 AI 可识别角色元素'),
    ]),
  ])
}

function renderCreateKindCard(v) {
  const { createKind, providerLabel, setCreateGen, setCreateGenTouched, draftRefs } = v
  const recommendedKind = draftRefs.length ? 'threeView' : 'portrait'
  return h('section', { key: 'kind', className: 'iwb-role-create-card' }, [
    h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
      h('div', { key: 't' }, [
        roleCardTitle('创建后生成', 'createGenerate'),
        h('div', { key: 'b', className: 'iwb-role-create-card-sub' }, '选择创建角色时同步生成的第一张角色资产；仅创建可先保存设定'),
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
        key: x[0], type: 'button', className: cx('iwb-role-kind-btn', active && 'active'),
        'aria-pressed': active,
        onClick: function () { setCreateGenTouched(true); setCreateGen(x[0]) },
      }, [
        h('span', { key: 'l', className: 'iwb-role-kind-label' }, x[1]),
        h('span', { key: 'd', className: 'iwb-role-kind-desc' }, x[2]),
        active
          ? h('span', { key: 'c', className: 'iwb-role-kind-check' }, h(Icon, { name: 'check', size: 10 }))
          : (x[0] === recommendedKind ? h('span', { key: 'r', className: 'iwb-role-kind-rec' }, '推荐') : null),
      ])
    })),
    h('div', { key: 'note', className: 'iwb-role-create-note' }, draftRefs.length
      ? '已上传参考图，推荐生成转面板（当前选择：' + roleKindLabel(createKind) + '，可点上方类型切换）；生成会调用 ' + providerLabel + ' 计费。'
      : '未上传参考图时会按角色设定直接生成；也可以点底部「仅创建」先保存角色。'),
  ])
}

const ROLE_GEN_TYPES = [
  ['portrait', '头像'],
  ['fullBody', '全身图'],
  ['threeView', '转面板'],
  ['expression', '表情'],
]

function roleGenAction(v, kind) {
  if (kind === 'fullBody') return v.generateFullBody()
  if (kind === 'threeView') return v.generateThreeView()
  if (kind === 'expression') return v.generateExpression()
  return v.generatePortrait()
}

function roleConsistencyBadge(role) {
  const state = roleConsistencyStateOf(role)
  if (state.status === 'passed') return { text: '通过', cls: 'ok' }
  if (state.status === 'failed') return { text: '未通过', cls: 'lock' }
  if (state.hasResults) return { text: '待评分', cls: 'warn' }
  return null
}

function roleConsistencyStatusLabel(role) {
  const state = roleConsistencyStateOf(role)
  if (state.status === 'passed') return '通过'
  if (state.status === 'failed') return '未通过'
  return state.hasResults ? '待评分' : '未测试'
}

function renderRoleModuleTabs(v) {
  const { roleModule, selectedRole, setRoleModule } = v
  if (!selectedRole) return null
  const active = roleModule || 'dossier'
  const cBadge = roleConsistencyBadge(selectedRole)
  // 按工作流排列、职责单一：设定 → 输入/产出资产 → 一致性 → 版本 → 资料与删除。
  // 「角色资产的生成与筛选」从设定页拆到「参考与资产」，「版本」不再和资产混名。
  const tabs = [
    { id: 'dossier', label: '角色设定' },
    { id: 'assets', label: '参考与资产' },
    { id: 'consistency', label: '一致性测试', badge: cBadge },
    { id: 'versions', label: '版本记录' },
    { id: 'manage', label: '角色资料' },
  ]
  return h('nav', { key: 'modules', className: 'iwb-role-module-tabs', role: 'tablist', 'aria-label': '角色详情模块' }, tabs.map(function (tab) {
    const on = active === tab.id
    return h('button', {
      key: tab.id, type: 'button', role: 'tab',
      className: cx('iwb-role-module-tab', on && 'active'),
      'aria-selected': on,
      onClick: function () { setRoleModule(tab.id) },
    }, [
      h('span', { key: 'l', className: 'iwb-role-module-tab-label' }, tab.label),
      tab.badge ? h('span', { key: 'b', className: cx('iwb-pill', 'iwb-role-module-badge', tab.badge.cls) }, tab.badge.text) : null,
    ])
  }))
}

function renderRoleIdentityHeader(v) {
  const { actionBusy, draft, locked, primaryRef, roleDirty, saving, selectedRole } = v
  const groups = roleRefsByOrigin(selectedRole)
  const status = selectedRole.status || '草稿'
  const busy = !!saving || !!actionBusy
  const statusKey = status === '可用' ? 'ok' : status === '已锁定' ? 'locked' : status === '归档' ? 'archived' : 'draft'
  const consistencyState = roleConsistencyStateOf(selectedRole)
  return h('div', { key: 'identity-head', className: 'iwb-role-identity-head' }, [
    h('div', { key: 'av', className: 'iwb-role-avatar iwb-role-avatar-sm' },
      primaryRef
        ? h(Img, { path: roleRefPath(selectedRole.id, primaryRef.id), alt: selectedRole.name, onClick: function () { v.onOpenImage(roleRefPath(selectedRole.id, primaryRef.id), selectedRole.name + ' · ' + (primaryRef.label || '基准')) } })
        : h('div', { className: 'iwb-role-initial' }, String(selectedRole.name || '角').slice(0, 1))),
    h('div', { key: 'main', className: 'iwb-role-identity-main' }, [
      h('div', { key: 'line', className: 'iwb-role-identity-line' }, [
        h('input', {
          key: 'name', type: 'text', className: 'iwb-input iwb-role-name-input', value: draft.name, placeholder: '角色名',
          disabled: locked, 'aria-label': '角色名称',
          onChange: function (e) { v.updateDraft('name', e.target.value) },
        }),
        roleDirty ? h('span', { key: 'dirty', className: 'iwb-pill warn' }, '未保存') : null,
        h('select', {
          key: 'status', className: cx('iwb-input small iwb-role-status-select', 'is-' + statusKey),
          value: status, disabled: busy, 'aria-label': '角色状态', title: '切换角色状态',
          onChange: function (e) { v.setRoleStatus(e.target.value) },
        }, ROLE_STATUSES.map(function (s) { return h('option', { key: s, value: s }, s) })),
        h('button', {
          key: 'consistency', type: 'button',
          className: cx('iwb-pill iwb-role-consistency-link', consistencyState.status === 'passed' && 'ok', consistencyState.status === 'failed' && 'lock'),
          title: '查看一致性测试',
          onClick: function () { v.setRoleModule('consistency') },
        }, '一致性 · ' + roleConsistencyStatusLabel(selectedRole)),
      ]),
      // 指标即模块快捷入口：点击直接跳到对应模块，不再只是一行说明文字。
      h('div', { key: 'stats', className: 'iwb-role-stats' }, [
        h('button', {
          key: 'refs', type: 'button', className: 'iwb-role-stat',
          title: '查看原始参考图' + (primaryRef ? '（基准：' + (primaryRef.label || primaryRef.refRole || '') + '）' : ''),
          onClick: function () { v.setRoleModule('assets') },
        }, '参考 ' + groups.uploads.length),
        h('button', {
          key: 'assets', type: 'button', className: 'iwb-role-stat',
          title: '查看角色资产生成与网格',
          onClick: function () { v.setRoleModule('assets') },
        }, '资产 ' + groups.assets.length),
        h('button', {
          key: 'versions', type: 'button', className: 'iwb-role-stat',
          title: '查看版本记录与回滚',
          onClick: function () { v.setRoleModule('versions') },
        }, '版本 ' + selectedRole.versions.length),
      ]),
    ]),
    h('button', {
      key: 'use', type: 'button', className: 'iwb-btn small iwb-role-use-btn',
      disabled: selectedRole.refs.length === 0 || locked,
      title: locked ? '角色已锁定，解锁后才能带入角色出演' : (selectedRole.refs.length === 0 ? '先上传原始参考图或生成角色资产' : '带入图片创作的「角色出演」模式'),
      onClick: function () { v.onUseRole && v.onUseRole(selectedRole) },
    }, [h(Icon, { key: 'i', name: 'sparkles', size: 13 }), '用于角色出演']),
  ])
}

function renderNextStepBanner(v) {
  const { actionBusy, refBusy, refFileRef, roleMode, selectedRole, setRoleMode } = v
  const rolePresets = Array.isArray(v.presets) ? v.presets : []
  if (!selectedRole) return null
  const lc = roleLifecycleOf(selectedRole)
  const locked = selectedRole.status === '已锁定'
  const busy = !!actionBusy
  const recommendedKind = v.genKind || (lc.stageKey === 'refs-basic'
    ? (lc.hasPortrait ? 'fullBody' : 'portrait')
    : 'portrait')
  let title = ''
  let hint = ''
  let actions = null

  if (lc.stageKey === 'draft') {
    if (roleMode === 'prompt') {
      title = '生成第一张角色资产'
      hint = '还没有图片，可直接按已保存的角色设定生成第一张图；结果会进入角色资产。'
      actions = [
        h('button', {
          key: 'gen', type: 'button', className: 'iwb-btn primary',
          disabled: busy || locked,
          onClick: function () { roleGenAction(v, recommendedKind) },
        }, actionBusy === recommendedKind ? '生成中…' : '生成' + roleKindLabel(recommendedKind)),
      ]
    } else {
      title = '建立角色参考'
      hint = '上传一张原始参考图让 AI 识别角色元素；也可以生成第一张角色资产。'
      actions = [
        h('button', {
          key: 'upload', type: 'button', className: 'iwb-btn primary',
          disabled: busy || locked || refBusy,
          onClick: function () { if (refFileRef && refFileRef.current) refFileRef.current.click() },
        }, refBusy ? '上传中…' : '上传参考图'),
        h('button', {
          key: 'prompt', type: 'button', className: 'iwb-btn small',
          disabled: locked,
          onClick: function () { setRoleMode('prompt') },
        }, '改用分步引导填写'),
      ]
    }
  } else if (lc.stageKey === 'refs-basic') {
    title = lc.hasPortrait ? '补齐全身参考' : '补齐头像参考'
    hint = lc.hasPortrait
      ? '已有头像，还缺少全身图或转面板，可在「角色资产」里直接点生成按钮补齐。'
      : '已有图片，但还没有头像；先生成头像作为基准。'
    actions = [
      h('button', {
        key: 'gen', type: 'button', className: 'iwb-btn primary',
        disabled: busy || locked,
        onClick: function () { roleGenAction(v, recommendedKind) },
      }, actionBusy === recommendedKind ? '生成中…' : '生成' + roleKindLabel(recommendedKind)),
    ]
  } else if (lc.stageKey === 'refs-complete') {
    const failed = lc.consistencyStatus === 'failed' && lc.hasConsistencyResults
    const pendingScore = !!lc.consistencyPending
    title = pendingScore ? '给一致性测试评分' : (failed ? '修复一致性问题' : '运行一致性测试')
    hint = pendingScore
      ? '测试图已生成，尚未评分；不需要重新生成。点击后切到「一致性」并定位到第一个未评分场景。'
      : (failed
        ? '一致性测试未通过。去「一致性」查看问题标签、用 AI 修复设定，然后重跑失败或低分场景。'
        : '参考图已基本完整。运行一致性测试，检查角色在不同场景下是否稳定；结果在「一致性」模块查看和评分。')
    actions = pendingScore
      ? [
        h('button', {
          key: 'score', type: 'button', className: 'iwb-btn primary',
          disabled: busy || locked,
          onClick: function () { v.goToConsistencyScore() },
        }, '去一致性评分'),
      ]
      : (failed
        ? [
          h('button', {
            key: 'inspect', type: 'button', className: 'iwb-btn primary',
            disabled: busy || locked,
            onClick: function () { v.goToModule('consistency') },
          }, '去一致性查看问题'),
          h('button', {
            key: 'retry', type: 'button', className: 'iwb-btn small',
            disabled: busy || locked,
            onClick: v.rerunFailedOrLow,
          }, '重跑失败 / 低分'),
        ]
        : [
          h('button', {
            key: 'run', type: 'button', className: 'iwb-btn primary',
            disabled: busy || locked,
            onClick: v.runConsistency,
          }, actionBusy === 'consistency' ? '一致性测试生成中…' : '运行一致性测试'),
        ])
    if (actionBusy === 'consistency' && v.roleJob && v.roleJob.id) {
      actions.push(h('button', { key: 'cancel', type: 'button', className: 'iwb-btn small', onClick: v.cancelRoleJob }, '取消'))
    }
  } else if (lc.stageKey === 'locked') {
    title = '角色已锁定'
    hint = '编辑、参考图变更、生成和回滚已停用；可在顶部状态菜单解锁。'
    actions = [
      h('button', {
        key: 'unlock', type: 'button', className: 'iwb-btn primary',
        disabled: busy || !!v.saving,
        onClick: function () { v.setRoleStatus('可用') },
      }, v.saving ? '保存中…' : '解锁为可用'),
      h('button', {
        key: 'draft', type: 'button', className: 'iwb-btn small',
        disabled: busy || !!v.saving,
        onClick: function () { v.setRoleStatus('草稿') },
      }, '改为草稿'),
    ]
  } else if (lc.stageKey === 'archived') {
    title = '角色已归档'
    hint = '可在顶部状态菜单恢复为草稿或可用后继续使用。'
    actions = [
      h('button', {
        key: 'restore', type: 'button', className: 'iwb-btn primary',
        disabled: busy || !!v.saving,
        onClick: function () { v.setRoleStatus('草稿') },
      }, v.saving ? '保存中…' : '恢复为草稿'),
    ]
  } else {
    return null
  }

  return h('section', { key: 'next-step', className: 'iwb-role-next-banner' }, [
    h('span', { key: 'k', className: 'iwb-role-next-kicker' }, '下一步'),
    h('div', { key: 'text', className: 'iwb-role-next-text' }, [
      h('span', { key: 't', className: 'iwb-role-next-title' }, title),
      hint ? h('span', { key: 'h', className: 'iwb-role-next-hint' }, hint) : null,
    ]),
    rolePresets.length > 1 ? h('div', { key: 'model', className: 'iwb-role-next-model' }, [
      h('span', { key: 'l', className: 'iwb-field-label' }, '生图模型'),
      h('select', {
        key: 's', className: 'iwb-input small', value: v.modelPresetId || '',
        onChange: function (e) { if (typeof v.setModelPresetId === 'function') v.setModelPresetId(e.target.value) },
      }, rolePresets.map(function (p) {
        return h('option', { key: p.id, value: p.id, title: p.model || '' }, presetDisplayName(p))
      })),
    ]) : null,
    actions ? h('div', { key: 'a', className: 'iwb-role-next-actions' }, actions) : null,
  ])
}

function renderElementModeTabs(v) {
  const { roleMode, setRoleMode } = v
  const refActive = roleMode !== 'prompt'
  return h('div', { key: 'element-mode', className: 'iwb-role-mode-tabs', role: 'group', 'aria-label': '角色元素编辑方式' }, [
    h('span', { key: 'label', className: 'iwb-field-label' }, '编辑方式'),
    roleTip('editLayout', '编辑方式'),
    h('button', {
      key: 'ref', type: 'button', className: cx(refActive && 'active'),
      'aria-pressed': refActive,
      title: '把全部角色元素平铺成卡片逐项编辑，可随时用 AI 识别角色元素',
      onClick: function () { setRoleMode('ref') },
    }, '卡片编辑'),
    h('button', {
      key: 'prompt', type: 'button', className: cx(!refActive && 'active'),
      'aria-pressed': !refActive,
      title: '按步骤引导填写角色元素，适合从文字建立或重写设定',
      onClick: function () { setRoleMode('prompt') },
    }, '分步引导'),
  ])
}

function renderRoleRefCard(v, ref, opts) {
  const { onAnalyzeReference, onOpenImage, removeReference, selectedRole, setPrimary, setReferenceType } = v
  const options = opts || {}
  const locked = selectedRole.status === '已锁定'
  const path = roleRefPath(selectedRole.id, ref.id)
  const contain = roleRefUseContainClient(ref)
  const actions = []
  if (options.showView) {
    actions.push(h('button', {
      key: 'view', type: 'button', className: 'iwb-btn tiny',
      onClick: function () { onOpenImage(path, selectedRole.name + ' · ' + (ref.label || '')) },
    }, '查看大图'))
  }
  if (!ref.primary) {
    actions.push(h('button', {
      key: 'sp', type: 'button', className: 'iwb-btn tiny', disabled: locked,
      onClick: function () { setPrimary(ref.id) },
    }, '设为基准'))
  }
  if (options.showAI && onAnalyzeReference) {
    actions.push(h('button', {
      key: 'ai', type: 'button', className: 'iwb-btn tiny', disabled: locked,
      title: locked ? '角色已锁定，解锁后才能使用 AI 理解参考图' : '用 DSH 视觉模型理解这张参考图（不写入角色设定）',
      onClick: function () { onAnalyzeReference({ type: 'role', roleId: selectedRole.id, refId: ref.id, name: selectedRole.name + ' · ' + (ref.label || ''), path: path }) },
    }, 'AI 理解参考图'))
  }
  actions.push(h('button', {
    key: 'rm', type: 'button', className: 'iwb-btn tiny', disabled: locked,
    onClick: function () { removeReference(ref.id, ref.label) },
  }, '移除'))
  return h('div', { key: ref.id, className: cx('iwb-role-ref', options.showView && 'iwb-role-asset-card', ref.primary && 'primary') }, [
    h('div', { key: 'im', className: cx('iwb-role-ref-img', contain && 'contain') }, [
      h(Img, { path: path, alt: ref.label, onClick: function () { onOpenImage(path, selectedRole.name + ' · ' + (ref.label || '')) } }),
      ref.refRole && ref.refRole !== '参考图' ? h('span', { key: 'b', className: 'iwb-role-ref-badge' }, ref.refRole) : null,
      ref.primary ? h('span', { key: 'p', className: 'iwb-pill ok iwb-role-ref-primary' }, '基准') : null,
    ]),
    h('div', { key: 'meta', className: 'iwb-role-ref-meta' }, [
      h('div', { key: 'l', className: 'iwb-role-ref-name-row' }, [
        h('span', { key: 'n', className: 'iwb-ref-name', title: ref.label }, ref.label),
      ]),
      options.showType === false ? null : h('select', {
        key: 'r', className: 'iwb-input small iwb-role-ref-type-select',
        value: ref.refRole || '参考图',
        disabled: locked,
        'aria-label': '图片类型：' + (ref.label || ''),
        title: '修改图片类型，会影响智能选图和提示词约束',
        onChange: function (e) { setReferenceType(ref.id, e.target.value) },
      }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
      h('div', { key: 'a', className: 'iwb-row iwb-role-ref-actions' }, actions),
    ]),
  ])
}

function renderReferenceGallery(v) {
  const { addReferenceFile, refBusy, refFileRef, selectedRole, setUploadRefRole, uploadRefRole } = v
  const locked = selectedRole.status === '已锁定'
  const groups = roleRefsByOrigin(selectedRole)
  return h('section', { key: 'refs', className: 'iwb-role-section iwb-role-gallery' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('原始参考图', 'references'),
        h('span', { key: 'c', className: 'iwb-role-count-pill' }, String(groups.uploads.length)),
      ]),
      h('div', { key: 'a', className: 'iwb-row iwb-role-gallery-actions' }, [
        h('select', {
          key: 'rr', className: 'iwb-input small iwb-role-upload-type', value: uploadRefRole,
          disabled: refBusy || locked,
          title: '上传参考图时使用的类型', 'aria-label': '上传参考图类型',
          onChange: function (e) { setUploadRefRole(e.target.value) },
        }, ROLE_REF_ROLE_OPTIONS.map(function (opt) { return h('option', { key: opt, value: opt }, opt) })),
        h('button', {
          key: 'u', type: 'button', className: 'iwb-btn small',
          disabled: refBusy || locked,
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
    locked ? h('div', { key: 'hint', className: 'iwb-foot-hint' }, '角色已锁定：参考图与 AI 识别已停用，解锁后恢复') : null,
    groups.uploads.length
      ? h('div', { key: 'grid', className: 'iwb-ref-grid iwb-role-ref-grid' }, groups.uploads.map(function (ref) {
        return renderRoleRefCard(v, ref, { showAI: true, showView: false, showType: true })
      }))
      : h(EmptyState, {
        key: 'empty',
        className: 'iwb-role-gallery-empty',
        icon: 'upload',
        title: '还没有原始参考图',
        desc: locked ? '角色已锁定，解锁后可上传参考图' : '上传一张角色图作为身份依据',
        actions: locked ? null : [h('button', {
          key: 'u', type: 'button', className: 'iwb-btn small', disabled: refBusy,
          onClick: function () { if (refFileRef.current) refFileRef.current.click() },
        }, refBusy ? '上传中…' : '上传参考图')],
      }),
  ])
}

function roleAssetKindOf(ref) {
  const type = roleRefTypeOfClient(ref)
  if (type === 'sheet' || type === 'expression' || type === 'fullBody' || type === 'portrait') return type
  return 'other'
}

function renderAssetsGallery(v) {
  const { actionBusy, adjustOpen, cancelRoleJob, roleJob, selectedRole, setAdjustOpen, setAssetFilter } = v
  const locked = selectedRole.status === '已锁定'
  const groups = roleRefsByOrigin(selectedRole)
  const assets = groups.assets
  const noAssets = assets.length === 0
  const filter = v.assetFilter || 'all'
  const kindCounts = { all: assets.length, portrait: 0, fullBody: 0, sheet: 0, expression: 0, other: 0 }
  assets.forEach(function (ref) { kindCounts[roleAssetKindOf(ref)]++ })
  const filterOptions = [['all', '全部'], ['portrait', '头像'], ['fullBody', '全身'], ['sheet', '转面板'], ['expression', '表情']]
  if (kindCounts.other) filterOptions.push(['other', '其他'])
  const visible = assets.filter(function (ref) { return filter === 'all' || roleAssetKindOf(ref) === filter })
  const activeJob = roleJob && ROLE_GEN_TYPES.some(function (x) { return x[0] === roleJob.kind }) ? roleJob : null
  const changesCount = Object.keys(v.elementChanges || {}).length
  const hasNote = String(v.rolePromptExtra || '').trim() !== ''
  const adjustLabel = '本次调整' + (changesCount ? ' · ' + changesCount + ' 项' : '') + (hasNote ? ' · 有说明' : '')
  const genButton = function (item, mode) {
    const running = actionBusy === item[0]
    return h('button', {
      key: item[0], type: 'button',
      className: cx('iwb-btn small', mode === 'row' && 'iwb-role-gen-action', mode === 'empty' && item[0] === 'portrait' && 'primary', running && 'is-busy'),
      disabled: locked || !!actionBusy,
      title: locked ? '角色已锁定，解锁后才能生成资产' : '生成' + item[1],
      onClick: function () { roleGenAction(v, item[0]) },
    }, running ? '生成中…' : '生成' + item[1])
  }
  return h('section', { key: 'assets', className: 'iwb-role-section iwb-role-gallery iwb-role-assets' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('角色资产', 'generate'),
        h('span', { key: 'c', className: 'iwb-role-count-pill' }, String(assets.length)),
      ]),
      h('button', {
        key: 'adj', type: 'button', className: cx('iwb-btn small', adjustOpen && 'iwb-btn-soft'),
        disabled: locked,
        title: '设置只作用于下一次生成，不会保存进角色设定',
        onClick: function () { setAdjustOpen(!adjustOpen) },
      }, adjustLabel),
    ]),
    noAssets ? null : h('div', { key: 'gen-actions', className: 'iwb-role-asset-gen-row' }, [
      h('span', { key: 'label', className: 'iwb-role-asset-actions-label' }, '生成资产'),
    ].concat(ROLE_GEN_TYPES.map(function (item) { return genButton(item, 'row') }))),
    adjustOpen ? h('div', { key: 'adjust', className: 'iwb-role-assets-adjust' }, [
      h('div', { key: 'head', className: 'iwb-role-assets-adjust-head' }, [
        h('span', { key: 't', className: 'iwb-role-assets-adjust-title' }, '本次调整 · 仅作用于下一次生成'),
        h('span', { key: 'h', className: 'iwb-foot-hint', title: '不会保存进角色设定；满意后可点「满意后写入角色设定」' }, '满意后可写入角色设定'),
      ]),
      renderChangeChipsEditor(v),
      renderPromptExtraField(v),
    ]) : null,
    activeJob ? h('div', { key: 'job', className: 'iwb-job-line' }, [
      h('span', { key: 's', className: 'iwb-spinner' }),
      h('span', { key: 't' }, activeJob.stage || '生成中…'),
      h('button', { key: 'c', type: 'button', className: 'iwb-btn tiny', onClick: cancelRoleJob }, '取消生成'),
    ]) : null,
    h('div', { key: 'filters', className: 'iwb-role-asset-filters', role: 'group', 'aria-label': '角色资产类型筛选' }, filterOptions.map(function (x) {
      const on = filter === x[0]
      return h('button', {
        key: x[0], type: 'button', className: cx('iwb-role-asset-filter', on && 'active'),
        'aria-pressed': on,
        onClick: function () { setAssetFilter(x[0]) },
      }, x[1])
    })),
    visible.length
      ? h('div', { key: 'grid', className: 'iwb-ref-grid iwb-role-ref-grid' }, visible.map(function (ref) {
        return renderRoleRefCard(v, ref, { showAI: false, showView: true, showType: false })
      }))
      : h(EmptyState, {
        key: 'empty',
        className: 'iwb-role-gallery-empty',
        icon: assets.length ? 'image' : 'sparkles',
        title: assets.length ? '没有该类型的角色资产' : '还没有角色资产',
        desc: assets.length ? '切换筛选查看其他资产' : '先生成一张头像作为基准',
        actions: noAssets ? ROLE_GEN_TYPES.map(function (item) { return genButton(item, 'empty') }) : null,
      }),
  ])
}

function renderParameterCell(key, label, value, fixed) {
  const text = String(value || '').trim()
  return h('div', { key: key, className: cx('iwb-role-param-cell', key === 'appearance' && 'wide') }, [
    h('div', { key: 'h', className: 'iwb-role-param-head' }, [
      h('span', { key: 'l', className: 'iwb-role-param-label' }, label),
      fixed === null ? null : h('span', { key: 'f', className: cx('iwb-role-param-fixed', fixed && 'on') }, fixed ? '固定' : '未固定'),
    ]),
    h('div', { key: 'v', className: cx('iwb-role-param-value', !text && 'muted') }, text || '未填写'),
  ])
}

function renderParameterGrid(v) {
  const { draft } = v
  const locks = normalizeLocksClient(draft.locks)
  const hasAny = String(draft.appearance || '').trim() || ROLE_ELEMENT_FIELDS.some(function (field) { return String(draft[field.key] || '').trim() })
  if (!hasAny) {
    return h('div', { key: 'summary-empty', className: 'iwb-role-element-summary empty' }, '还没有角色参数。点「编辑」填写，或用上方「AI 识别角色元素」从参考图提取。')
  }
  const nodes = [renderParameterCell('appearance', '外观描述', draft.appearance, null)]
  ROLE_ELEMENT_FIELDS.forEach(function (field) {
    const hasValue = String(draft[field.key] || '').trim() !== ''
    nodes.push(renderParameterCell(field.key, field.label, draft[field.key], hasValue ? locks.indexOf(field.lockKey) >= 0 : null))
  })
  return h('div', { key: 'param-grid', className: 'iwb-role-param-grid' }, nodes)
}

function renderParametersSection(v) {
  const { assistInfo, draft, elementsOpen, roleAssistBusy, roleAssistNote, roleAssistScope, roleAssistFeedback, roleAssistUndo, setRoleAssistFeedback, undoRoleAssist, roleMode, runRoleAssist, selectedRole, setElementsOpen } = v
  const roleLocked = selectedRole.status === '已锁定'
  const info = assistInfo || {}
  const busy = !!roleAssistBusy
  const hasRefs = selectedRole.refs.length > 0
  const locks = normalizeLocksClient(draft.locks)
  const fixedCount = ROLE_LOCK_FIELDS.reduce(function (count, item) {
    const fieldKey = item[0] === 'outfit' ? 'defaultOutfit' : item[0]
    const hasValue = String(draft[fieldKey] || '').trim() !== ''
    return count + (hasValue && locks.indexOf(item[0]) >= 0 ? 1 : 0)
  }, 0)
  const assistNote = roleAssistScope === 'consistency' ? '' : roleAssistNote
  const notice = roleAssistNotice(info, {
    busy: busy, locked: roleLocked, hasRefs: hasRefs, note: assistNote,
    refinePromptOnly: roleMode === 'prompt',
    noRefsTitle: '这个角色还没有图片，先上传原始参考图或生成角色资产',
    noRefsReason: '这个角色还没有参考图：AI 识别角色元素不可用（先上传原始参考图或生成角色资产），AI 润色仍可用',
  })
  const extractDisabled = notice.extractDisabled
  const refineDisabled = notice.refineDisabled
  const extractTitle = notice.extractTitle
  const refineTitle = notice.refineTitle
  const hint = notice.hint
  // 禁用原因必须写在可见文本里，不能只放在 title。
  const disabledReasons = notice.disabledReasons
  return h('section', { key: 'parameters', className: 'iwb-role-section iwb-role-parameters' }, [
    h('div', { key: 'h', className: 'iwb-section-head' }, [
      h('div', { key: 'l', className: 'iwb-section-head-left' }, [
        roleSectionTitle('角色参数', 'appearance'),
        h('span', { key: 'c', className: 'iwb-role-count-pill' }, '已固定 ' + fixedCount + ' / ' + ROLE_LOCK_FIELDS.length),
      ]),
      h('div', { key: 'a', className: 'iwb-row iwb-role-param-actions' }, [
        h('button', {
          key: 'edit', type: 'button', className: 'iwb-btn small',
          disabled: roleLocked,
          title: roleLocked ? '角色已锁定，解锁后才能编辑角色参数' : '',
          onClick: function () { setElementsOpen(!elementsOpen) },
        }, elementsOpen ? '收起编辑' : '编辑'),
        h('button', {
          key: 'extract', type: 'button', className: 'iwb-btn small iwb-btn-soft',
          disabled: extractDisabled, title: extractTitle,
          onClick: function () { runRoleAssist('extract') },
        }, roleAssistBusy === 'extract' ? '识别中…' : 'AI 识别角色元素'),
        h('button', {
          key: 'refine', type: 'button', className: 'iwb-btn small',
          disabled: refineDisabled, title: refineTitle,
          onClick: function () { runRoleAssist('refine') },
        }, roleAssistBusy === 'refine' ? '整理中…' : 'AI 润色'),
      ]),
    ]),
    disabledReasons.length ? h('div', { key: 'ai-disabled', className: 'iwb-foot-hint' }, disabledReasons.join('；')) : null,
    hint ? h('div', { key: 'hint', className: cx('iwb-role-assist-hint', roleAssistNote && 'ok') }, hint) : null,
    h('div', { key: 'ai-feedback', className: 'iwb-role-assist-feedback-row' }, [
      h('input', {
        key: 'in', type: 'text', className: 'iwb-input small',
        value: roleAssistFeedback || '',
        placeholder: '对 AI 结果不满意？告诉它哪里需要改…',
        disabled: busy || roleLocked || !info.available,
        'aria-label': '告诉角色 AI 助手怎么调整',
        onChange: function (e) { if (typeof setRoleAssistFeedback === 'function') setRoleAssistFeedback(e.target.value) },
        onKeyDown: function (e) {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault()
            const text = String(roleAssistFeedback || '').trim()
            if (text) runRoleAssist('refine', text)
          }
        },
      }),
      h('button', {
        key: 'send', type: 'button', className: 'iwb-btn tiny',
        disabled: busy || roleLocked || !info.available || !String(roleAssistFeedback || '').trim(),
        onClick: function () { runRoleAssist('refine', roleAssistFeedback) },
      }, busy ? '调整中…' : '继续优化'),
      roleAssistUndo ? h('button', {
        key: 'undo', type: 'button', className: 'iwb-btn tiny',
        disabled: busy, title: '撤销最近一次 AI 修改，恢复草稿字段',
        onClick: function () { if (typeof undoRoleAssist === 'function') undoRoleAssist() },
      }, '撤销 AI 修改') : null,
    ]),
    elementsOpen
      ? h(React.Fragment, { key: 'editor' }, [
        h('div', { key: 'mode', className: 'iwb-role-elements-toolbar' }, [renderElementModeTabs(v)]),
        roleMode === 'prompt' ? renderPromptGuide(v, { creating: false }) : renderElementSettingsBlock(v),
      ])
      : renderParameterGrid(v),
    h('div', { key: 'note', className: 'iwb-foot-hint', title: elementsOpen
      ? '修改元素或固定项后，请点底部「保存角色设定」；AI 识别角色元素 / AI 润色只改草稿'
      : '固定字段只是要求后续生成与修复必须保持，不会改变字段内容；修改后请点底部「保存角色设定」' }, elementsOpen
      ? '修改后请点底部「保存角色设定」'
      : '固定字段只约束生成，不会改动内容'),
  ])
}

// 角色设定模块：只承载角色参数（元素 / 固定项 / AI 识别与润色），不再夹着两块图库。
function renderRoleSettingsModule(v) {
  return [
    h('div', { key: 'settings-params', className: 'iwb-role-settings' }, [
      renderParametersSection(v),
    ]),
  ]
}

// 参考与资产模块：左列「原始参考图」（身份依据，输入），右列「角色资产」（生成结果，输出）。
function renderRoleAssetsModule(v) {
  return [
    h('div', { key: 'assets-layout', className: 'iwb-role-assets-layout' }, [
      h('div', { key: 'refs', className: 'iwb-role-assets-refs' }, [renderReferenceGallery(v)]),
      h('div', { key: 'assets', className: 'iwb-role-assets-items' }, [renderAssetsGallery(v)]),
    ]),
  ]
}

function renderAutoPrompts(v) {
  const { roleAssetPrompts } = v
  if (!roleAssetPrompts || !roleAssetPrompts.length) return null
  return h('details', { key: 'auto-prompts', className: 'iwb-role-prompt-view' }, [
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
    h('div', { key: 'note', className: 'iwb-foot-hint', title: '实际发送时还会自动附带角色固定设定与元素修改说明；点击生成后可在确认弹窗查看完整提示词' }, '实际发送会附带固定设定与修改说明'),
  ])
}

function renderRoleManageModule(v) {
  const { selectedRole } = v
  if (!selectedRole) return null
  return [
    h('section', { key: 'manage-fields', className: 'iwb-role-section' }, [
      h('div', { key: 'h', className: 'iwb-section-head' }, [
        h('div', { key: 'l', className: 'iwb-section-head-left' }, [
          roleSectionTitle('角色资料', 'manage'),
        ]),
      ]),
      renderRoleManageNode(v),
    ]),
    h('section', { key: 'persona', className: 'iwb-role-section' }, [
      h('div', { key: 'h', className: 'iwb-section-head' }, [
        h('div', { key: 'l', className: 'iwb-section-head-left' }, [
          roleSectionTitle('人设', 'details'),
        ]),
      ]),
      renderRoleDetailsNode(v),
    ]),
    renderAutoPrompts(v),
    renderRolePreviewNode(v),
    h('section', { key: 'danger-section', className: 'iwb-role-section' }, [
      h('div', { key: 'h', className: 'iwb-section-head' }, [
        h('div', { key: 'l', className: 'iwb-section-head-left' }, [
          roleSectionTitle('删除角色'),
        ]),
      ]),
      renderDangerNode(v),
    ]),
  ]
}

function renderRoleDetailModule(v) {
  const module = v.roleModule || 'dossier'
  if (module === 'assets') return renderRoleAssetsModule(v)
  if (module === 'consistency') return [renderConsistencyNode(v)]
  if (module === 'versions') return [renderVersionsNode(v)]
  if (module === 'manage') return renderRoleManageModule(v)
  return renderRoleSettingsModule(v)
}

function renderRolePanelBody(v) {
  const { creating, roleMode, selectedRole } = v
  if (creating) {
    if (!roleMode) return [renderCreateModeChooser(v)]
    if (roleMode === 'ref') {
      return [
        renderModeSwitch(v),
        h('div', { key: 'grid', className: 'iwb-role-create-grid' }, [
          h('section', { key: 'basics', className: 'iwb-role-create-card' }, [
            h('div', { key: 'head', className: 'iwb-role-create-card-head' }, [
              h('div', { key: 't' }, [
                roleCardTitle('基础设定', 'createBasics'),
              ]),
            ]),
            h(Field, { key: 'name', label: '角色名称' },
              h('input', { type: 'text', className: 'iwb-input', value: v.draft.name, placeholder: '例如：小鱼', onChange: function (e) { v.updateDraft('name', e.target.value) } }),
              v.createNameError ? h('span', { key: 'name-err', className: 'iwb-field-error' }, '请填写角色名称') : null),
            h('div', { key: 'flow-hint', className: 'iwb-foot-hint', title: '上传参考图并点「AI 识别角色元素」提取元素（每次最多读取 2 张，基准图优先），然后生成头像 / 全身图 / 转面板；生成后可在「角色档案」里按元素修改' }, '下一步：上传参考图后点「AI 识别角色元素」'),
          ]),
          renderDraftRefsSection(v),
        ]),
        renderRoleAssistBar(v, { hasRefs: Array.isArray(v.draftRefs) && v.draftRefs.length > 0, mode: 'ref' }),
        h('section', { key: 'elements', className: 'iwb-role-create-card' }, [
          h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
            h('div', { key: 't' }, [
              roleCardTitle('角色元素设定', 'appearance'),
            ]),
          ]),
          renderElementSettingsBlock(v),
        ]),
        renderCreateKindCard(v),
      ]
    }
    return [
      renderModeSwitch(v),
      h('section', { key: 'guide', className: 'iwb-role-create-card' }, [
        h('div', { key: 'h', className: 'iwb-role-create-card-head' }, [
          h('div', { key: 't' }, [
            roleCardTitle('引导式角色设定', 'createBasics'),
          ]),
        ]),
        renderRoleAssistBar(v, { hasRefs: false, mode: 'prompt' }),
        renderPromptGuide(v, { creating: true }),
      ]),
      renderCreateKindCard(v),
    ]
  }
  if (!selectedRole) {
    if (v.detailBusy || v.selectedId) {
      return [h(Skeleton, { key: 'loading', kind: 'row', count: 3, className: 'iwb-role-detail-skeleton', label: '读取角色详情' })]
    }
    const filtering = String(v.search || '').trim() !== '' || v.filter !== 'all'
    return [h('div', { key: 'empty', className: 'iwb-empty iwb-asset-empty', style: { margin: 'auto' } }, [
      h(Icon, { key: 'i', name: 'user', size: 30 }),
      h('div', { key: 'a' }, filtering ? '没有匹配的角色' : '还没有角色'),
      h('div', { key: 'b', className: 'iwb-empty-sub' }, filtering ? '换个关键词或清空搜索' : '点击「新建角色」开始'),
    ])]
  }
  // 锁定说明由主内容顶部的「下一步」提示统一承载，避免标题区、正文和侧栏重复三份。
  return renderRoleDetailModule(v)
}

function renderMainHeader(v) {
  const { creating, roleMode, selectedRole } = v
  if (!creating && selectedRole) {
    return h('div', { key: 'hd', className: 'iwb-role-panel-head iwb-role-panel-head-identity' }, [renderRoleIdentityHeader(v)])
  }
  return h('div', { key: 'hd', className: cx('iwb-role-panel-head', creating && 'iwb-role-create-head') }, [
    h('div', { key: 't' }, [
      h('div', { key: 'a', className: 'iwb-role-panel-title-row' }, [
        h('span', { key: 't', className: 'iwb-role-panel-title' }, creating ? (roleMode === 'ref' ? '新建角色 · 从参考图创建' : roleMode === 'prompt' ? '新建角色 · 从文字创建' : '新建角色') : '角色详情'),
      ]),
      h('div', { key: 'b', className: 'iwb-role-panel-sub' }, creating
        ? (roleMode ? '两种创建方式共享角色设定；创建后可随时切换' : '先选择创建方式')
        : ''),
    ]),
  ])
}

function renderFooter(v) {
  const { creating, roleMode, saving, createRefBusy, createKind, createKindLabel, deleteArmed, providerLabel, selectedRole, selectRole, setCreating, setDraftRefs, setSelectedId, setDraft, setNote, roles, saveRole, createDirty, roleDirty } = v
  const cancelCreate = function () {
    if (createDirty && typeof window !== 'undefined') {
      if (!window.confirm('当前新建角色还有未保存内容，取消后不会保留。继续取消吗？')) return
    }
    setCreating(false)
    setDraftRefs([])
    if (roles.length) selectRole(roles[0])
    else { setSelectedId(''); setDraft(emptyRoleDraft()); setNote('') }
  }
  if (!creating && !selectedRole) return null
  if (!creating && !roleDirty && !saving) {
    return h('div', { key: 'ft', className: 'iwb-prompt-footer iwb-role-saved-bar' }, [
      h('span', { key: 'b', className: 'iwb-role-saved-badge' }, '已保存'),
      h('span', { key: 'h', className: 'iwb-foot-hint', title: deleteArmed ? '' : '当前角色设定已保存；本次调整与生成结果不会自动写入设定' }, deleteArmed ? '再次点击「确认删除」将把角色移入回收站' : '本次调整不会写入设定'),
    ])
  }
  return h('div', { key: 'ft', className: cx('iwb-prompt-footer', creating && 'iwb-role-create-footer') }, [
    h('div', { key: 'act', className: 'iwb-gen-actions' }, creating ? (
      !roleMode
        ? [h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: cancelCreate }, '取消')]
        : [
          h('button', { key: 'cancel', type: 'button', className: 'iwb-btn', onClick: cancelCreate }, '取消'),
          h('button', { key: 'create-only', type: 'button', className: 'iwb-btn', disabled: saving || createRefBusy, onClick: function () { saveRole(null) } }, '仅创建'),
          h('button', {
            key: 'create-gen', type: 'button', className: 'iwb-btn primary big', disabled: saving || createRefBusy,
            onClick: function () { saveRole(createKind) },
          }, saving ? '生成中…' : ('创建并生成' + createKindLabel)),
        ]
    ) : [
      h('button', { key: 'save', type: 'button', className: cx('iwb-btn primary big', !roleDirty && 'iwb-btn-saved'), disabled: saving || !roleDirty, onClick: function () { saveRole() } }, saving ? '保存中…' : (roleDirty ? '保存角色设定' : '已保存')),
    ]),
    h('div', { key: 'hint', className: 'iwb-foot-hint' }, creating
      ? (roleMode === 'ref'
        ? '参考图随角色保存；生成会调用 ' + providerLabel + ' 计费'
        : roleMode === 'prompt'
          ? '生成会调用 ' + providerLabel + ' 计费'
          : '先选择一种创建方式')
      : (deleteArmed ? '再次点击「确认删除」将把角色移入回收站' : (roleDirty ? '有未保存修改；保存后生成新版本' : '本次调整不会写入设定'))),
  ])
}

const RoleSidebar = React.memo(function RoleSidebar(props) {
  const { creating, filter, loadRoleList, openTrash, roleListBusy, roleMoreBusy, roleTotal, roles, search, selectRole, selectedId, setFilter, setSearch, startCreate, toggleFavorite, visibleRoles } = props
  const filtering = String(search || '').trim() !== '' || filter !== 'all'
  const emptyTitle = filtering ? '没有匹配的角色' : (roleTotal === 0 ? '还没有角色' : '没有匹配的角色')
  const emptySub = '换个关键词或筛选条件'
  return h('aside', { key: 'list', className: 'iwb-side' }, [
    h('div', { key: 'hd', className: 'iwb-side-head' }, [
      h('div', { key: 't' }, [
        h('div', { key: 'a', className: 'iwb-side-title' }, '角色'),
        h('div', { key: 'b', className: 'iwb-side-sub' }, filtering ? '筛选结果 ' + roleTotal + ' 个' : (roleTotal ? '共 ' + roleTotal + ' 个角色' : '独立人物资产')),
      ]),
      h('button', { key: 'n', type: 'button', className: cx('iwb-btn small', roleTotal === 0 ? 'primary' : 'iwb-btn-soft'), onClick: function () { startCreate() } }, [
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
        key: x[0], type: 'button', className: cx('iwb-chip', filter === x[0] && 'active'),
        'aria-pressed': filter === x[0],
        onClick: function () { setFilter(x[0]) },
      }, x[1])
    })),
    h('div', { key: 'roles', className: 'iwb-shelf-list' }, [
      roleListBusy && visibleRoles.length === 0
        ? h(Skeleton, { key: 'loading', kind: 'row', count: 4, className: 'iwb-role-list-skeleton', label: '读取角色库' })
        : visibleRoles.length === 0
          ? h('div', { key: 'empty', className: 'iwb-empty' }, [
            h('div', { key: 'a' }, emptyTitle),
            h('div', { key: 'b', className: 'iwb-empty-sub' }, emptySub),
          ])
          : h(React.Fragment, { key: 'items' }, visibleRoles.map(function (role) {
            const pr = rolePrimaryRefOf(role)
            const sub = [role.status === '已锁定' ? '已锁定' : '', role.tags].filter(Boolean).join(' · ') || role.appearance || '未填写描述'
            return h('div', {
              key: role.id, role: 'button', tabIndex: 0,
              'aria-label': '角色 ' + (role.name || ''),
              className: cx('iwb-asset-card', 'iwb-role-card', selectedId === role.id && !creating && 'active'),
              onClick: function () { selectRole(role) },
              onKeyDown: function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectRole(role) }
              },
            }, [
              h('div', { key: 'av', className: 'iwb-asset-thumb' },
                pr ? h(Img, { path: roleRefPath(role.id, pr.id), alt: role.name }) : h('div', { className: 'iwb-role-initial' }, String(role.name || '角').slice(0, 1))),
              h('div', { key: 'meta', className: 'iwb-asset-meta' }, [
                h('div', { key: 'n', className: 'iwb-asset-name', title: role.name }, role.name),
                h('div', { key: 't', className: 'iwb-asset-tag' }, sub),
              ]),
              h('button', {
                key: 'fav', type: 'button', className: cx('iwb-role-star', role.favorite && 'on'),
                title: role.favorite ? '取消收藏' : '收藏',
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
  ])
})

function renderCompareModal(v) {
  const { compare, compareDialogRef, selectedRole, setCompare, latestVersion, onOpenImage } = v
  if (!compare) return null
  const snapshot = compare.snapshot
  const cmp = selectedRole ? roleVersionCompare(snapshot, selectedRole) : null
  const locked = !!(selectedRole && selectedRole.status === '已锁定')
  function sideCard(key, title, role, primary, score) {
    const path = primary ? roleRefPath(selectedRole.id, primary.id) : ''
    const refs = Array.isArray(role && role.refs) ? role.refs.length : 0
    return h('div', { key, className: 'iwb-version-compare-side' }, [
      h('div', { key: 'h', className: 'iwb-version-compare-side-title' }, title),
      path
        ? h('div', { key: 'im', className: 'iwb-version-compare-media' }, h(Img, {
          path, alt: primary.label || '主参考',
          onClick: function () { if (typeof onOpenImage === 'function') onOpenImage(path, title + ' · ' + (primary.label || '主参考')) },
        }))
        : h('div', { key: 'im', className: 'iwb-version-compare-media empty' }, '无主参考图'),
      h('div', { key: 'p', className: 'iwb-foot-hint' }, '主参考：' + (primary ? (primary.label || primary.refRole || '已设置') : '未设置') + ' · 参考图 ' + refs + ' 张'),
      h('div', { key: 's', className: 'iwb-foot-hint' }, '一致性评分：' + score.text),
    ])
  }
  const rows = cmp ? cmp.rows : []
  return h('div', {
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
    h('div', { key: 'body', className: 'iwb-modal-body' }, !selectedRole ? null : [
      locked ? h('div', { key: 'locked', className: 'iwb-validation' }, '角色已锁定：可以查看版本对比，但回滚不可用；请先在顶部状态菜单解锁。') : null,
      h('div', { key: 'sides', className: 'iwb-version-compare-grid' }, [
        sideCard('old', compare.version, snapshot, cmp.beforePrimary, cmp.beforeScore),
        sideCard('now', '当前 ' + latestVersion, selectedRole, cmp.afterPrimary, cmp.afterScore),
      ]),
      h('div', { key: 'refs', className: 'iwb-version-compare-refs' }, [
        h('div', { key: 'add', className: 'iwb-foot-hint' }, '新增引用：' + (cmp.added.length ? cmp.added.join('、') : '无')),
        h('div', { key: 'rm', className: 'iwb-foot-hint' }, '移除引用：' + (cmp.removed.length ? cmp.removed.join('、') : '无')),
      ]),
      rows.length === 0
        ? h('div', { key: 'same', className: 'iwb-empty' }, [h('div', { key: 'a' }, '这个版本与当前版本没有字段差异'),         h('div', { key: 'b', className: 'iwb-empty-sub' }, '仍可对照主参考与评分')])
        : h('div', { key: 'diffs', style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, rows.map(function (r, i) {
          return h('div', { key: i, className: 'iwb-version-row', style: { alignItems: 'flex-start' } }, [
            h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
              h('div', { key: 'l', className: 'iwb-version-note' }, r.label),
              h('div', { key: 'o', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap' } }, '旧：' + (r.before || '（空）')),
              h('div', { key: 'n', className: 'iwb-foot-hint', style: { whiteSpace: 'pre-wrap', color: 'var(--iwb-text)' } }, '新：' + (r.now || '（空）')),
            ]),
          ])
        })),
    ]),
  ]))
}

function renderTrashModal(v) {
  const { restoreFromTrash, setTrashOpen, trashBusy, trashDialogRef, trashItems, trashLoading, trashOpen } = v
  if (!trashOpen) return null
  return h('div', {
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
              h('div', { key: 'n', className: 'iwb-version-note' }, item.name + ' · ' + item.status + ' · ' + item.refs + ' 张图片'),
              h('div', { key: 't', className: 'iwb-version-time' }, '删除于 ' + formatTime(item.deletedAt)),
            ]),
            h('button', {
              key: 'r', type: 'button', className: 'iwb-btn tiny', disabled: !!trashBusy,
              onClick: function () { restoreFromTrash(item) },
            }, trashBusy === item.trashId ? '恢复中…' : '恢复'),
          ])
        }))),
  ]))
}

function renderRoleConsistencyDock(v) {
  if (v.creating || !v.selectedRole || (v.roleModule || 'dossier') !== 'consistency') return null
  const bar = renderConsistencyOverallBar(v)
  if (!bar) return null
  return h('div', { key: 'consistency-dock', className: 'iwb-role-consistency-dock' }, bar)
}

function renderRoleAside(v) {
  const { creating, createKind, draft, draftRefs, roleMode } = v
  // 右侧栏只做「创建摘要」：首张资产类型由主表单的「创建后生成」统一选择，
  // 这里只回显当前选择与下一步，避免同一组按钮出现两次。
  if (!creating || !roleMode) return null
  const previewText = String(draft.appearance || '').trim() || [draft.face, draft.hair, draft.eyes, draft.signature, draft.outfit].filter(Boolean).join('；') || '尚未填写角色外观描述'
  const nextText = !roleMode
    ? { title: '先选择创建方式', hint: '从参考图创建可 AI 识别外观元素；从文字创建按步骤填写。' }
    : (String(draft.name || '').trim()
      ? { title: '保存并生成首张资产', hint: draftRefs.length ? '已添加 ' + draftRefs.length + ' 张参考图' : '尚无参考图，可直接生成首张资产' }
      : { title: '填写角色名称', hint: '先填写角色名称' })
  return h('aside', { key: 'aside', className: 'iwb-role-aside', 'aria-label': '创建摘要与下一步' }, [
    h('div', { key: 'head', className: 'iwb-role-aside-head' }, [
      h('h2', { key: 't' }, '创建摘要'),
      h('span', { key: 's' }, '随表单同步'),
    ]),
    h('div', { key: 'body', className: 'iwb-role-aside-body' }, [
      h('section', { key: 'next', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '下一步'),
        h('div', { key: 'card', className: 'iwb-overview-next' }, [
          h('b', { key: 't' }, nextText.title),
          h('p', { key: 'p' }, nextText.hint),
        ]),
      ]),
      h('section', { key: 'kinds', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '首张资产'),
        h('div', { key: 'card', className: 'iwb-overview-next' }, [
          h('b', { key: 't' }, (v.createKindLabel || roleKindLabel(createKind)) + ' · 创建时生成'),
          h('p', { key: 'p' }, '要换类型，可在表单下方「创建后生成」里选择。'),
        ]),
      ]),
      h('section', { key: 'preview', className: 'iwb-overview-block' }, [
        h('div', { key: 'k', className: 'iwb-overview-kicker' }, '角色设定预览'),
        h('div', { key: 'card', className: 'iwb-overview-next' }, h('p', { key: 'p' }, previewText)),
      ]),
    ]),
  ])
}

function renderRoleWorkspace(v) {
  const roleAside = renderRoleAside(v)
  const wordcardDef = v.wordcardField ? ROLE_ELEMENT_FIELDS.find(function (f) { return f.key === v.wordcardField }) : null
  return h(React.Fragment, null, [
    h('div', { key: 'layout', className: cx('iwb-role-layout iwb-role-simple', roleAside && 'iwb-role-with-aside') }, [
      h(RoleSidebar, {
        key: 'sidebar',
        creating: v.creating, filter: v.filter, loadRoleList: v.stableLoadRoleList || v.loadRoleList,
        openTrash: v.stableOpenTrash || v.openTrash, roleListBusy: v.roleListBusy, roleMoreBusy: v.roleMoreBusy,
        roleTotal: v.roleTotal, roles: v.roles, search: v.search, selectRole: v.stableSelectRole || v.selectRole,
        selectedId: v.selectedId, setFilter: v.setFilter, setSearch: v.setSearch,
        startCreate: v.stableStartCreate || v.startCreate, toggleFavorite: v.stableToggleFavorite || v.toggleFavorite,
        visibleRoles: v.visibleRoles,
      }),
      h('main', { key: 'main', className: 'iwb-role-main iwb-role-panel' }, [
        renderMainHeader(v),
        v.creating ? null : renderRoleModuleTabs(v),
        /* 「下一步」引导放到模块页签下方常驻：切到参考与资产 / 一致性 / 版本 / 资料时也能看到当前该做什么 */
        v.creating ? null : renderNextStepBanner(v),
        h('div', { key: 'body', className: cx('iwb-role-panel-body', v.creating && 'iwb-role-create-body') },
          v.creating ? h('div', { key: 'create', className: 'iwb-role-create' }, renderRolePanelBody(v)) : renderRolePanelBody(v)),
        renderRoleConsistencyDock(v),
        renderFooter(v),
      ]),
      roleAside,
    ]),
    renderCompareModal(v),
    renderTrashModal(v),
    wordcardDef ? h(RoleWordcardModal, {
      key: 'role-wordcard',
      fieldKey: wordcardDef.key,
      fieldLabel: wordcardDef.label,
      value: v.draft ? v.draft[wordcardDef.key] || '' : '',
      maxLen: fieldMaxLenOf(wordcardDef.key),
      onApply: function (next) { if (typeof v.updateDraft === 'function') v.updateDraft(wordcardDef.key, next) },
      onClose: v.closeWordcard,
    }) : null,
    h(GenerateConfirmModal, {
      key: 'role-confirm',
      request: v.genConfirm.request,
      busy: v.genConfirm.busy,
      error: v.genConfirm.error,
      onCancel: v.genConfirm.cancel,
      onConfirm: v.genConfirm.confirm,
    }),
  ])
}

export { renderRoleWorkspace }
