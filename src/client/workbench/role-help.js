// 角色库页面的分区帮助气泡文案与标题渲染辅助。
import { h } from '../shared/react.js'
import { HelpTip } from '../shared/ui.js'

const ROLE_HELP = {
  overview: {
    title: '角色详情',
    body: [
      '在这里维护角色的外观设定、参考图和生成记录。',
      '修改后点底部「保存角色设定」生成新版本；锁定状态会禁止编辑、参考图变更、生成与回滚。',
    ],
  },
  appearance: {
    title: '角色元素设定',
    body: [
      '外观描述是整体印象；脸型、发型、眼睛、体型、标志特征、默认服饰是独立元素，可分别锁定或调整。',
      '这些元素会写入后续所有参考图、一致性测试和角色出演提示词；默认服饰在换装或服饰参考图下会被覆盖。',
      '每个字段都可以单独让「AI 润色」；修改后需要点底部「保存角色设定」才生效。',
    ],
  },
  assist: {
    title: 'AI 辅助',
    body: [
      '「AI 识别角色元素」调用 DSH 视觉模型，从参考图提取角色元素；每次最多读取 2 张参考图（基准图优先）。',
      '「AI 润色」只依据已填文字补全与润色，不读取参考图；每个元素卡片也有单独的「AI 润色」。',
      'AI 结果只会填入表单草稿，点「保存角色设定」后才写入角色；AI 识别角色元素要求模型支持图片输入。',
    ],
  },
  extra: {
    title: '本次修改说明',
    body: [
      '追加到下一次角色生成提示词末尾，例如调整背景、光线或额外要求。',
      '只影响下一次点击生成，不会保存进角色设定；需要长期生效请写入元素设定并保存。',
    ],
  },
  references: {
    title: '参考图',
    body: [
      '参考图是角色的视觉依据：基准图用于一致性对比和生成参考，其余参考图按类型参与智能选图。',
      '上传时选择的类型会影响提示词约束；角色库内生成头像、全身图、表情、转面板时会跳过设定图（转面板 / 表情），避免串图。',
      '最多 10 张，每张不超过 30MB；移除参考图只移除引用，不删除原图文件。',
      '「AI 识别角色元素」每次最多读取 2 张参考图（基准图优先），不读取其余参考图。',
    ],
  },
  generate: {
    title: '生成角色参考图',
    body: [
      '按角色设定生成头像、全身图、3×3 表情或转面板，并自动加入参考图。',
      '「补充要求」只追加到本次生成提示词末尾，留空只用默认提示词。',
      '生成会调用当前生图模型并计费；自动带入非设定图参考，转面板 / 表情不互相混入。',
    ],
  },
  details: {
    title: '人设与旧字段',
    body: [
      '人设只用于对话创作和语气参考，不会发给生图模型。',
      '旧版固定特征 / 负面约束 / 发型变体 / 情境穿搭仅保留兼容，可在这里清除。',
    ],
  },
  consistency: {
    title: '一致性测试',
    body: [
      '按场景生成测试图并评分，帮助检查角色是否跑偏。',
      '可重跑失败或低分场景，并把最佳测试结果采纳为新的角色基准。',
    ],
  },
  versions: {
    title: '版本记录',
    body: [
      '每次保存会生成一个版本快照，可查看备注、对比差异或回滚到旧版本。',
      '「当前版本」是最近一次保存的内容。',
    ],
  },
  status: {
    title: '角色状态与锁定',
    body: [
      '草稿 / 可用 / 已锁定 / 归档切换后会立即保存，不需要再点底部保存按钮。',
      '锁定期会禁止编辑、参考图变更、生成和回滚；需要修改时解锁为可用或改为草稿。',
    ],
  },
  manage: {
    title: '角色资料',
    body: [
      '设置角色标签、别名和版本说明。',
      '角色状态与锁定在「角色档案」顶部的状态菜单里修改，避免两个入口同时改状态。',
    ],
  },
  preview: {
    title: '实际角色提示词预览',
    body: [
      '按当前表单实时生成角色固定设定预览（最多 600 字）；实际发送时的完整提示词以生成确认弹窗为准。',
      '字数超过上限时会提示裁切，可据此精简外观描述和视觉元素。',
    ],
  },
  useRole: {
    title: '用于角色出演',
    body: [
      '把当前角色带入「图片创作」的角色出演，生成时会引用角色设定和参考图。',
      '需要至少一张参考图；角色已锁定时需先在顶部状态菜单解锁。',
    ],
  },
  createBasics: {
    title: '基础设定',
    body: [
      '创建方式有两种：「从参考图创建」（上传已有角色图，用 AI 识别角色元素）与「从文字创建」（按步骤填写关键元素）。两种方式共享同一套角色设定与参考图，创建后可随时切换。',
      '编辑方式是另一件事：角色详情里可在「卡片编辑」与「分步引导」之间切换，它只改变表单布局，不改变数据来源。',
    ],
  },
  editLayout: {
    title: '编辑方式',
    body: [
      '「卡片编辑」把全部角色元素平铺成卡片，适合逐项精修；「分步引导」按步骤填写，适合从文字建立或重写设定。',
      '两种编辑方式编辑同一份角色设定，切换不会丢失已填内容，也不会改变参考图与生成流程。',
    ],
  },
  createRefs: {
    title: '创建参考图',
    body: [
      '可选：最多上传 6 张角色参考图，生成时会带入以保持角色一致。',
      '主参考图用于后续生成和一致性对比，可在卡片上切换。',
      '「AI 识别角色元素」每次最多读取 2 张参考图（基准图优先）。',
    ],
  },
  createGenerate: {
    title: '创建后生成',
    body: [
      '选择创建角色时同步生成的第一张参考图（默认转面板）。',
      '生成会带入已上传参考图并调用生图模型计费；也可以点底部「仅创建」先只保存设定。',
    ],
  },
  lifecycle: {
    title: '角色进度',
    body: [
      '根据当前参考图和一致性测试结果推导的只读进度提示，不会自动修改角色状态，也不会自动锁定角色。',
      '锁定与解锁在「角色档案」顶部的状态菜单中直接操作。',
    ],
  },
}

function roleHelpProps(key, fallbackTitle) {
  const item = ROLE_HELP[key]
  const title = (item && item.title) || fallbackTitle || '说明'
  return {
    label: '查看「' + title + '」说明',
    title: title,
    body: item && item.body ? item.body : [],
  }
}

function roleTip(key, fallbackTitle) {
  return h(HelpTip, Object.assign({ key: 'help-tip' }, roleHelpProps(key, fallbackTitle)))
}

function roleSectionTitle(text, helpKey) {
  return h('span', { key: 'title', className: 'iwb-section-title-row' }, [
    h('span', { key: 't', className: 'iwb-section-title' }, text),
    helpKey ? roleTip(helpKey, text) : null,
  ])
}

function roleCardTitle(text, helpKey) {
  return h('div', { key: 'title', className: 'iwb-role-create-card-title-row' }, [
    h('span', { key: 't', className: 'iwb-role-create-card-title' }, text),
    helpKey ? roleTip(helpKey, text) : null,
  ])
}

// 统一 AI 辅助按钮的禁用原因与可见说明：不可用时只输出一条合并提示，避免 disabledReasons 与 hint 重复。
function roleAssistNotice(info, opts) {
  const o = opts || {}
  const data = info || {}
  const available = !!data.available
  const promptOnly = !!o.promptOnly
  const refinePromptOnly = o.refinePromptOnly !== undefined ? !!o.refinePromptOnly : promptOnly
  const hasRefs = !!o.hasRefs
  const locked = !!o.locked
  const model = data.model || 'DSH 对话模型'
  const lockedText = '角色已锁定，解锁后才能使用 AI 修改设定'
  const extractTitle = locked ? lockedText
    : !available ? 'DSH 当前没有可用的对话模型'
      : (!promptOnly && !data.visionAvailable) ? (data.visionReason || '当前对话模型不支持图片输入，请在 DSH 切换到支持视觉的模型')
        : (!promptOnly && !hasRefs) ? (o.noRefsTitle || '还没有参考图，先上传原始参考图或生成角色资产')
          : '用 ' + model + ' 从图片提取角色元素（最多 2 张参考图，基准图优先）'
  const refineTitle = locked ? lockedText
    : !available ? 'DSH 当前没有可用的对话模型'
      : refinePromptOnly ? '只依据已填文字补全空白元素并润色；不读取参考图'
        : '用 ' + model + ' 整理外观描述、补全视觉元素'
  const disabledReasons = []
  if (locked) disabledReasons.push('角色已锁定：解锁后才能使用 AI 识别角色元素 / AI 润色')
  else if (available) {
    if (!promptOnly && !data.visionAvailable) disabledReasons.push((data.visionReason || '当前对话模型不支持图片输入') + '：AI 识别角色元素不可用，AI 润色仍可用')
    else if (!promptOnly && !hasRefs) disabledReasons.push(o.noRefsReason || '还没有参考图：AI 识别角色元素不可用（先上传一张参考图），AI 润色仍可用')
  }
  let hint = ''
  if (o.note) hint = o.note
  else if (!available) hint = 'DSH 当前没有可用的对话模型：AI 识别角色元素与 AI 润色都不可用，请先在 DSH 中选择或配置模型。'
  else if (!promptOnly && !data.visionAvailable) hint = data.visionReason || '当前对话模型不支持图片识别，可使用 AI 润色。'
  else if (o.infoHint) hint = promptOnly ? '仅依据已填文字补全，不读取图片；AI 结果只改草稿，保存后才生效。' : 'AI 识别角色元素会读取最多 2 张参考图并填入草稿，保存后才生效。'
  return {
    extractDisabled: !!o.busy || locked || !available || (!promptOnly && !data.visionAvailable) || (!promptOnly && !hasRefs),
    refineDisabled: !!o.busy || locked || !available,
    extractTitle: extractTitle,
    refineTitle: refineTitle,
    disabledReasons: disabledReasons,
    hint: hint,
  }
}

export { ROLE_HELP, roleHelpProps, roleTip, roleSectionTitle, roleCardTitle, roleAssistNotice }
