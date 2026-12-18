// 角色表单视图：从 RoleWorkspace 拆出的纯渲染片段。
import { ROLE_LOCK_FIELDS, ROLE_STATUSES, normalizeLocksClient } from '../roles/role-model.js'
import { cx } from '../shared/api.js'
import { React, h } from '../shared/react.js'
import { Field, Icon } from '../shared/ui.js'
import { roleTip } from './role-help.js'

function renderPromptExtraField(v) {
  const { rolePromptExtra, setRolePromptExtra } = v

  return h('div', { key: 'prompt-extra', className: 'iwb-field iwb-role-extra-field' }, [
    h('span', { key: 'l', className: 'iwb-field-label-row' }, [
      h('span', { key: 't', className: 'iwb-field-label' }, '补充要求（可选）'),
      roleTip('extra', '补充要求'),
    ]),
    h('textarea', {
      key: 'ta', className: 'iwb-textarea iwb-role-extra-textarea', rows: 2,
      value: rolePromptExtra,
      'aria-label': '补充要求（可选）',
      placeholder: '例如：背景偏暖白，外套改短款，不要改变发型',
      onChange: function (e) { setRolePromptExtra(e.target.value) },
    }),
  ])
}

function renderRoleAssistBar(v, opts) {
  const { assistInfo, creating, roleAssistBusy, roleAssistNote, runRoleAssist, selectedRole } = v

  const options = opts || {}
  const info = assistInfo
  const busy = !!roleAssistBusy
  const locked = !creating && selectedRole && selectedRole.status === '已锁定'
  const hasRefs = !!options.hasRefs
  const extractTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
    : !info.available ? 'DSH 当前没有可用的对话模型'
    : !info.visionAvailable ? (info.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型')
    : !hasRefs ? (creating ? '先上传一张参考图，AI 才能识别' : '这个角色还没有参考图，先上传或生成一张参考图')
    : '用 ' + (info.model || 'DSH 对话模型') + ' 从参考图提取外观描述与视觉锚点'
  const refineTitle = locked ? '角色已锁定，解锁后才能使用 AI 修改设定'
    : !info.available ? 'DSH 当前没有可用的对话模型'
    : '用 ' + (info.model || 'DSH 对话模型') + ' 整理外观描述、补全视觉锚点'
  const hint = roleAssistNote || (!info.available
    ? 'DSH 当前没有可用的对话模型，请先在 DSH 中选择或配置模型。'
    : (!info.visionAvailable ? (info.visionReason || '当前模型不支持图片识别，可使用 AI 帮写 / 润色。') : ''))
  return h('div', { key: 'role-assist', className: 'iwb-role-assist' }, [
    h('div', { key: 'head', className: 'iwb-role-assist-head' }, [
      h('span', { key: 't', className: 'iwb-role-assist-title' }, 'AI 辅助'),
      roleTip('assist', 'AI 辅助'),
    ]),
    h('div', { key: 'acts', className: 'iwb-role-assist-actions' }, [
      h('button', {
        key: 'extract', type: 'button', className: 'iwb-btn tiny iwb-btn-soft',
        disabled: busy || locked || !info.available || !info.visionAvailable || !hasRefs,
        title: extractTitle,
        onClick: function () { runRoleAssist('extract') },
      }, roleAssistBusy === 'extract' ? '识别参考图中…' : 'AI 识别参考图'),
      h('button', {
        key: 'refine', type: 'button', className: 'iwb-btn tiny',
        disabled: busy || locked || !info.available,
        title: refineTitle,
        onClick: function () { runRoleAssist('refine') },
      }, roleAssistBusy === 'refine' ? '整理中…' : 'AI 帮写 / 润色'),
    ]),
    hint ? h('div', { key: 'hint', className: cx('iwb-role-assist-hint', roleAssistNote && 'ok') }, hint) : null,
  ])
}

function renderRoleDetailsNode(v) {
  const { draft, outfitEntries, toggleRoleLock, updateDraft } = v

  const locks = normalizeLocksClient(draft.locks)
  return h('div', { key: 'role-details', className: 'iwb-role-details-body' }, [
    h(Field, { key: 'locks', label: '必须保持的特征', hint: '勾选后会作为必须保持的视觉锚点；取消可让该特征随场景变化' },
      h('div', { key: 'chips', className: 'iwb-role-lock-grid' }, ROLE_LOCK_FIELDS.map(function (f) {
        const on = locks.indexOf(f[0]) >= 0
        return h('button', {
          key: f[0], type: 'button',
          className: cx('iwb-role-lock-chip', on && 'on'),
          'aria-pressed': on,
          onClick: function () { toggleRoleLock(f[0]) },
        }, [
          on ? h(Icon, { key: 'i', name: 'check', size: 11 }) : null,
          h('span', { key: 't' }, f[1]),
        ])
      }))),
    h('div', { key: 'anchors', className: 'iwb-role-anchor-grid' }, ROLE_LOCK_FIELDS.filter(function (f) { return f[0] !== 'outfit' }).map(function (f) {
      const key = f[0]
      return h(Field, { key: key, label: f[1] },
        h('input', {
          type: 'text', className: 'iwb-input', value: draft[key] || '',
          placeholder: f[2],
          onChange: function (e) { updateDraft(key, e.target.value) },
        }))
    })),
    h(Field, { key: 'outfitLink', label: '默认服饰（可选）', hint: '关联本地素材库服饰；换装 / 局部修改模式会忽略默认服饰，不会和目标服装冲突' }, [
      h('select', {
        key: 'sel', className: 'iwb-input', value: draft.defaultOutfitId || '',
        onChange: function (e) {
          const id = e.target.value
          const linked = outfitEntries.find(function (x) { return x.id === id })
          updateDraft('defaultOutfitId', id)
          if (linked) updateDraft('defaultOutfit', linked.name)
        },
      }, [
        h('option', { key: '', value: '' }, '不关联素材库服饰'),
      ].concat(outfitEntries.map(function (o) { return h('option', { key: o.id, value: o.id }, o.name) })).concat(
        draft.defaultOutfitId && !outfitEntries.some(function (o) { return o.id === draft.defaultOutfitId })
          ? [h('option', { key: 'missing', value: draft.defaultOutfitId }, '已失效素材：' + draft.defaultOutfitId)]
          : []
      )),
      h('input', {
        key: 'txt', type: 'text', className: 'iwb-input', style: { marginTop: '6px' },
        value: draft.defaultOutfit, placeholder: '或填写默认服饰文本，例如：白色衬衫配深色背带裙',
        onChange: function (e) { updateDraft('defaultOutfit', e.target.value) },
      }),
    ]),
    h(Field, { key: 'persona', label: '人设（仅对话 / 灵感问答）', hint: '不会发给生图模型，用于对话创作、语气和故事背景' },
      h('textarea', {
        className: 'iwb-textarea', rows: 3, value: draft.persona || '',
        placeholder: '例如：外冷内热的赏金猎人，说话简短，习惯用行动表达关心',
        onChange: function (e) { updateDraft('persona', e.target.value) },
      })),
  ])
}

function renderRoleManageNode(v) {
  const { draft, note, setDraft, setNote, updateDraft } = v

  const hasLegacy = ['fixed', 'negative', 'hairVariants', 'situational']
    .some(function (k) { return String(draft[k] || '').trim() !== '' })
  const nodes = [
    h('div', { key: 'row1', className: 'iwb-config-grid' }, [
      h(Field, { key: 'status', label: '状态', hint: '锁定后禁止编辑和生成；需要先改回可用或草稿再保存' },
        h('select', { className: 'iwb-input', value: draft.status, onChange: function (e) { updateDraft('status', e.target.value) } },
          ROLE_STATUSES.map(function (s) { return h('option', { key: s, value: s }, s) }))),
      h(Field, { key: 'tags', label: '标签' },
        h('input', { type: 'text', className: 'iwb-input', value: draft.tags, placeholder: '蓝发, 少女', onChange: function (e) { updateDraft('tags', e.target.value) } })),
    ]),
    h(Field, { key: 'aliases', label: '别名' },
      h('input', { type: 'text', className: 'iwb-input', value: draft.aliases, placeholder: '用逗号分隔', onChange: function (e) { updateDraft('aliases', e.target.value) } })),
    h(Field, { key: 'note', label: '版本说明（可选）', hint: '会记录在版本快照里' },
      h('input', { type: 'text', className: 'iwb-input', value: note, placeholder: '例如：补充脸部锚点与默认服饰', onChange: function (e) { setNote(e.target.value) } })),
  ]
  if (hasLegacy) {
    nodes.push(h('div', { key: 'legacy', className: 'iwb-role-legacy' }, [
      h('span', { key: 't' }, '检测到旧版固定特征 / 负面约束 / 发型变体 / 情境穿搭字段。它们仍保留兼容，但新界面不再编辑；可清除旧字段。'),
      h('button', {
        key: 'clear', type: 'button', className: 'iwb-btn tiny',
        onClick: function () { setDraft(function (prev) { return Object.assign({}, prev, { fixed: '', negative: '', hairVariants: '', situational: '' }) }) },
      }, '清除旧版字段'),
    ]))
  }
  return h('div', { key: 'role-manage', className: 'iwb-role-details-body' }, nodes)
}

function renderRolePreviewNode(v) {
  const { previewBusy, rolePreview, setPreviewOpen } = v

  const preview = rolePreview
  return h('details', {
    key: 'role-preview', className: 'iwb-role-advanced',
    onToggle: function (e) { setPreviewOpen(!!e.currentTarget.open) },
  }, [
    h('summary', { key: 's', className: 'iwb-role-advanced-summary' }, ['实际角色提示词预览', roleTip('preview', '实际角色提示词预览')]),
    h('div', { key: 'body', className: 'iwb-role-advanced-body iwb-role-preview-body' }, [
      previewBusy
        ? h('div', { key: 'loading', className: 'iwb-foot-hint' }, '生成预览中…')
        : preview && preview.error
          ? h('div', { key: 'err', className: 'iwb-live-err' }, '预览失败：' + preview.error)
          : preview
            ? h(React.Fragment, { key: 'preview' }, [
              h('div', { key: 'meta', className: 'iwb-role-preview-meta' }, [
                h('span', { key: 't' }, '角色固定设定'),
                h('span', { key: 'n', className: cx('iwb-pill', preview.clipped && 'lock') }, preview.identityLength + ' / ' + preview.maxChars + ' 字'),
              ]),
              h('pre', { key: 'p', className: 'iwb-role-preview-text' }, preview.identity || '（暂无角色设定内容）'),
              preview.description ? h('div', { key: 'd', className: 'iwb-foot-hint' }, '角色出演参考说明：' + preview.description) : null,
              preview.warnings && preview.warnings.length ? h('div', { key: 'w', className: 'iwb-role-preview-warn' }, preview.warnings.map(function (w, i) {
                return h('div', { key: i }, '· ' + w)
              })) : null,
            ])
            : h('div', { key: 'idle', className: 'iwb-foot-hint' }, '展开后根据当前表单自动生成。'),
    ]),
  ])
}

export { renderPromptExtraField, renderRoleAssistBar, renderRoleDetailsNode, renderRoleManageNode, renderRolePreviewNode }
