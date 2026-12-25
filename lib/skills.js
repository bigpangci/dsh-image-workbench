/**
 * 图片工作台内置 DSH Skills：把常用创作方法封装成可被 Agent 按需加载的技能。
 * 通过 ctx.skills.register(...) 注册，不写用户目录、不需要额外配置。
 * Skills 只提供工作流与提示词方法；实际生成仍遵守工作台工具与付费确认规则。
 */

const APPROVAL_LINE = '付费生图 / 角色生成 / 素材提取前必须遵守工作台的二次确认规则：展示提示词与参数，得到用户明确同意后再执行（DSH 原生审批 allowed-once 视为用户已明确同意）；不要跳过确认流程，也不要在拒绝后重复提交。'

function skill(name, description, whenToUse, content) {
  return {
    name,
    description,
    whenToUse,
    content: content.trim() + '\n\n' + APPROVAL_LINE,
    source: 'bundled',
    provider: 'image-workbench',
    invocation: { modelInvocable: true, userInvocable: true },
  }
}

export const CREATIVE_SKILLS = [
  skill(
    'iwb-character-sheet',
    '为一角色库中的角色生成完整设定资产：头像、全身、转面板（三视图）和表情组，并用一致性测试逐轮校准基准。',
    '用户想做角色三视图、角色设定图、表情组、角色参考图或提高角色一致性时使用。',
    `
## 角色设定资产工作流

1. 用 role_library 查询角色，读取角色设定、locks、现有参考图和 refId；如果角色还没有外观描述，先用 role_manage(update) 补齐。角色还没有参考图且用户提供了上传图 / 本地图片 / 历史结果时，先用 role_manage(addRef, id, tmpId | filePath | dataUrl | historyId, primary:true) 把它设为基准参考，再调用 generate；不要读取插件源码，也不要写临时脚本直接改 lib/*.js 或数据目录。
2. 规划资产顺序：主参考头像 / 全身 -> 转面板 -> 表情组；先确认角色基准参考，再生成派生图。
3. 每次生成前用 role_manage(get) 检查已有哪些参考图，避免重复生成；需要二次确认时把实际提示词展示给用户。
4. 生成转面板 / 表情时明确要求“同一角色、只改变角度 / 表情，不改变脸型、发型、瞳色、体型与标志特征”，并避免把转面板拼图作为普通场景参考。
5. 生成后用 workbench_context 或 image_history 找到结果（按 id / query 查历史记录），直接检查脸型、发型、服装、手部与画面瑕疵是否满足锁定特征。只有用户明确要求评图、工作流验收或需要挑选角色基准时，才调用 image_review（传入 roleId）；不要主动追加评图。
6. 把通过验收的结果用 role_manage(addRefFromHistory) 设为主参考 / 基准；一致性失败时用 role_manage 或工作台角色 AI 结合问题修复角色设定（强化 locks / anchors），不要盲目重跑。
7. 最终向用户列出：角色版本、基准参考、资产清单、每张的验收结论（有评图时附评图结论）与仍需注意的问题。
`,
  ),
  skill(
    'iwb-outfit-extract',
    '从已有图片或角色图里提取服饰、发型、姿势、场景、道具，整理成可复用的本地素材。',
    '用户说“把这件衣服扒下来”“提取发型 / 姿势 / 场景”“做成一套服装素材”时使用。',
    `
## 素材提取工作流

1. 先确认来源：historyId（生成记录）、角色参考图、上传图 / 本地素材；用 workbench_context、image_history、image_library、role_library 找到准确 id。
2. 先用 reference_analyze 理解图片，判断目标类型（outfits / hairs / poses / scenes / props）并得到适合保存的名称、描述和标签。
3. 需要干净素材时用 asset_manage(extract)（会走生图模型与确认）；如果只是把原图保存为素材，可用 asset_manage(saveHistory) 或参考图保存入口，不要无谓调用模型。
4. 提取提示词只保留目标物（例如“只保留服装，去掉人物、背景、文字”），不要混入原图人物身份。
5. 保存后在返回里给出素材分类、名称、id、标签，并提示用户可在素材库继续编辑。
`,
  ),
  skill(
    'iwb-style-clone',
    '分析参考图的画风、光线、色彩与镜头语言，把风格迁移到新的主体或场景。',
    '用户想“参考这张图的风格”“画风复刻”“用这个色调 / 胶片感做另一张图”时使用。',
    `
## 画风复刻工作流

1. 先用 reference_analyze 分析参考图，提炼可迁移的风格元素：媒介、笔触 / 颗粒、色彩倾向、光线、镜头、材质、版式；不要照搬原图主体身份。
2. 检查工作流 guidance 中列出的画风预设（photo / film / documentary / studio / anime / webtoon / watercolor / oil / guofeng / pixel / 2.5d / 3d / cyber / dark / y2k / sheet），优先选择最接近的预设；需要更细控制时在提示词中写清风格差异。
3. 用 workbench_draft_update 把建议的模式、画风预设、提示词先写入工作台草稿，让用户看到预览后再生成；如果用户已经明确要求直接生成，再走 image_generate / image_batch_generate 的确认流程。
4. 生成后用 image_review 评图，检查 styleMatch、构图、主体是否符合预期；若风格过强或过弱，给出调整后的提示词方向。
5. 如果用户想把风格保存下来复用，建议创建 / 更新项目 Style Bible（project_manage），记录风格关键词、配色、光线与避免项。
`,
  ),
  skill(
    'iwb-storyboard',
    '把一段创意或故事拆成分镜脚本，统一角色与风格，逐镜生成并评图重跑，形成套图 / 分镜组。',
    '用户要做分镜、故事板、一套图、连续镜头、漫画分镜或系列海报时使用。',
    `
## 分镜 / 套图导演工作流

1. 先明确目标：镜头数量（默认 4–8）、画幅（分镜常用 16:9 或 3:4）、风格、是否需要同一角色、交付用途。信息不足时先向用户提供 2–4 个选项并标推荐项；如果当前 DSH 环境提供提问工具（例如 ask_user_question），优先使用它。
2. 用 workbench_context 读取 nextActions / recentFailures / presets；用 project_manage 创建或读取项目，把目标、风格圣经写入项目；若用户已有项目，更新其 brief / styleKeywords / avoid。
3. 用 role_library 找到角色（如有），用 storyboard_manage(add_shots) 写入镜头清单；每个镜头包含 title、description、prompt、mode、aspect、resolution、style、requirement。完成后看返回的 progress 与 nextShot。
   - 镜头之间保持角色、服装、画风、光线连续；明确每镜景别、机位、主体动作、环境与情绪。
   - 不要在镜头描述里堆砌互相矛盾的风格词。
4. 正式生成前，向用户展示镜头表（标题 + 每镜提示词要点）并确认。可先只生成 1 张风格测试镜头，确认风格后再批量生成其余镜头。
5. 批量生成用 image_batch_generate（最多 8 项），生成后用 image_review 对每张评图；把通过的 historyId 用 storyboard_manage(attach_result) 写回对应镜头（定稿可传 final:true），失败镜头记录问题并按建议修改后重跑；连续制作可用 storyboard_manage(next) 自动载入下一个待处理镜头。
6. 最后输出：项目 id、镜头完成状态、每镜 historyId、评图摘要、未完成项与建议。不要编造未生成的 historyId。
`,
  ),
  skill(
    'iwb-product-shot',
    '为商品生成棚拍 / 场景 / 多角度套图，并做背景与文字约束检查。',
    '用户要做商品图、电商主图、多角度展示、带场景的商业摄影时使用。',
    `
## 商品图工作流

1. 先确认商品主体参考图（clear 类别 reference，优先用上传 / 历史 / 素材库）与用途：白底主图、场景图、细节图、多角度。
2. 用 workbench_draft_update 设定 mode（通常 free 或 edit）、画幅（电商主图常用 1:1 或 3:4）、分辨率、简洁提示词；把“保持商品外形、颜色、logo 与材质一致”写进 requirement。
3. 需要商品白底 / 透明背景时先检查 Provider 能力（supportsTransparent），不要承诺模型不支持的效果。
4. 生成后用 image_review 检查商品结构、文字 / logo、边缘和背景；商品文字若崩坏，优先减少复杂文字要求或后期处理，不要在生成里反复堆字。
5. 批量多角度时用 image_batch_generate，保持同一商品参考图与画风；结果可保存项目镜头或筛选最佳。
`,
  ),
  skill(
    'iwb-prompt-debug',
    '诊断为什么生成结果不符合预期，并给出可直接使用的修改后提示词与参数调整建议。',
    '用户说“为什么出来的不对”“提示词没生效”“帮我看这张图哪里失衡”时使用。',
    `
## 提示词诊断工作流

1. 先调用 workbench_context 读取当前模式、提示词、自动要求、画风、画幅、参考图摘要；如果用户指向某张生成结果，读取该历史记录并用 image_review 评图。
2. 区分根因：提示词冲突 / 缺失关键信息、参考图槽位或权重问题、模式选错、画风过强、画幅或分辨率不适合、模型自身瑕疵（手 / 文字 / 构图）。
3. 给 2–3 个最关键的原因（按可能性排序），不要罗列十项。
4. 用 workbench_draft_update 写入修正后的提示词、参数与 presetId（或把建议列给用户选择）；修改后建议用户先用 1 张验证，再批量。若评图结果已有 suggestedPrompt，可直接用 image_review(applyToDraft:true) 把建议写回草稿（不生成）。
5. 结果出来后复查同一问题是否解决；如果依然存在，建议换模式 / 换参考图 / 换模型或拆分画面复杂度。
`,
  ),
  skill(
    'iwb-role-consistency-qa',
    '角色一致性测试的自动化 QA：读取测试结果、归因漂移、修复角色设定并重跑相关场景。',
    '角色脸型 / 发型 / 服装 / 体型 / 配饰漂移，一致性测试失败，或用户问“怎么保持角色一致”时使用。',
    `
## 角色一致性 QA 工作流

1. 用 role_library 读取角色设定、locks、参考图类型与基准；检查 defaultOutfit 是否会在换装 / 局部修改里造成冲突。
2. 查看已有 consistency 结果和 problems 标签：脸型漂移 / 五官变化 / 发型变化 / 服装变化 / 体型变化 / 配饰变化 / 场景串扰。
3. 按问题修复设定：补充对应 anchors 并勾选 locks；补充 / 调整主参考图；避免把转面板拼图作为普通场景参考；必要时用角色 AI 助手结合参考图重写设定。
4. 修复后重跑失败场景，不要直接全量重跑；用 image_review 对比新结果与基准的一致性。
5. 通过后建议把最佳结果设为新基准；向用户说明修改了哪些锚点、重跑了哪些场景、结果如何。
`,
  ),
  skill(
    'iwb-batch-variants',
    '围绕同一画面生成可控变体：换画风、换光线、换构图、换参考或 A/B 对比，并自动评图筛选。',
    '用户说“给我几个不同版本”“换几个画风试试”“做 A/B 对比”“批量出变体”时使用。',
    `
## 批量变体工作流

1. 先确定变体维度：只改变一个主要变量（画风 / 光线 / 构图 / 镜头 / 参考图），不要同时改所有变量，否则无法对比。
2. 用 workbench_context 读取当前提示词和参考图；构造 2–4 个（最多 8 个）变体任务，每个给出清晰的变量说明与统一主体约束。
3. 用 image_batch_generate 提交；确认前展示每个变体的提示词要点与数量。
4. 完成后用 image_review 逐张评图（相同评分标准），按 overall 和关键分项排序，指出最佳变体及原因。
5. 把最佳结果可通过工作台历史操作设为收藏 / 角色基准 / 素材；不要未经用户同意自动覆盖角色基准。批量整理素材时用 asset_manage(batch_update) 先返回预览，用户确认后再传 apply:true。
`,
  ),
]

/**
 * 向 DSH skills 服务注册内置创作技能；返回 disposer。
 * 兼容旧版本 DSH（没有 ctx.skills）时静默跳过。
 */
export function registerCreativeSkills(skills) {
  if (!skills || typeof skills.register !== 'function') return () => {}
  const disposers = []
  for (const item of CREATIVE_SKILLS) {
    try {
      const dispose = skills.register(item)
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch {
      // 同名技能已被用户 / 项目覆盖时跳过，不阻塞其它技能。
    }
  }
  return () => {
    for (const dispose of disposers) {
      try { dispose() } catch { /* ignore */ }
    }
  }
}

export const __test = { CREATIVE_SKILLS }
