import test from 'node:test'
import assert from 'node:assert/strict'

import { MODE_ORDER, buildPrompts, flattenRefs, isSelectableMode, validateMode } from '../lib/prompt.js'
import { analyzePromptQuality, watermarkWarnings } from '../lib/prompt-quality.js'

test('validateMode enforces required and requiredAny slots', () => {
  const edit = validateMode('edit', { base: [] })
  assert.equal(edit.ok, false)
  assert.ok(edit.errors.some((e) => e.includes('原图')))

  const wardrobe = validateMode('wardrobe', { base: [{ label: 'a' }], outfit: [] })
  assert.equal(wardrobe.ok, false)
  assert.ok(wardrobe.errors.some((e) => e.includes('服饰') && e.includes('roleOverride')))

  // 旧版设定图模式仍可校验以支持旧历史重试，但不再属于新入口可选模式。
  const sheet = validateMode('sheet', { character: [{ label: 'x' }] })
  assert.equal(sheet.ok, true)
  assert.equal(MODE_ORDER.includes('sheet'), false)
  assert.equal(isSelectableMode('sheet'), false)
  assert.equal(isSelectableMode('free'), true)
  assert.equal(isSelectableMode('style'), true)

  const free = validateMode('free', {})
  assert.equal(free.ok, true)
})

test('validateMode rejects more than max refs and multiple base images', () => {
  const refs = Array.from({ length: 11 }, (_, i) => ({ label: `r${i}` }))
  const over = validateMode('free', { character: refs }, 10)
  assert.equal(over.ok, false)
  assert.ok(over.errors.some((e) => e.includes('超过')))
  const base = validateMode('edit', { base: [{}, {}] })
  assert.equal(base.ok, false)
  assert.ok(base.errors.some((e) => e.includes('只能放 1 张')))
})

test('buildPrompts: full prompt includes aspect/style/refs; compact respects maxChars', () => {
  const refs = [
    { role: 'base', label: '原图', description: '一个站在窗边的蓝发少女，穿着米白色针织毛衣和浅灰短裤，午后阳光从窗帘缝隙照进来，画面温暖柔和' },
    { role: 'outfit', label: 'JK 短裙', description: '深蓝色水手服上衣与格纹百褶短裙，白色过膝袜，学院风格' },
  ]
  const out = buildPrompts({
    mode: 'wardrobe',
    prompt: '把衣服换成参考图中的学院制服，保持人物长相、姿势、画面构图和背景不变，注意褶皱和光影自然',
    refs,
    style: 'anime',
    aspect: '3:4',
    compact: true,
    maxChars: 120,
    maxRefs: 10,
  })
  assert.equal(out.validation.ok, true)
  assert.ok(out.fullPrompt.includes('【画幅：3:4】'))
  assert.ok(out.fullPrompt.includes('日系二次元插画'))
  assert.ok(out.fullPrompt.includes('图1（原图）'))
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 120, `apiPrompt length ${out.apiPrompt.length} > 120`)
  assert.ok(out.apiPrompt.includes('3:4'))
  assert.ok(out.apiPrompt.includes('保持人物与构图'))
})

test('buildPrompts keeps pose constraints in compact prompt and warns when pose mode is not selected', () => {
  const refs = [
    { role: 'character', label: '头像', description: '黑长发女性角色头像，鹅蛋脸、唇下小痣、灰蓝色瞳孔、银色链条与真实皮肤质感' },
    { role: 'character', label: '全身图', description: '黑长发女性角色全身设定，纤细高挑、肤色白皙、自然姿态与完整服装配饰参考' },
    { role: 'character', label: '参考图', description: '第二角色外貌参考，中分微卷发、面部妆容、体态与气质必须保持一致' },
    { role: 'character', label: '头像', description: '第二角色头像参考，清晰五官、发型发色、肤色与标志性配饰保持一致' },
    { role: 'outfit', label: '辣妹包臀', description: '黑色无袖修身连衣裙与网纱绑带凉靴' },
    { role: 'pose', label: '后仰坐・单膝立起', description: '姿势参考：后仰坐・单膝立起，全身单人，坐姿。只参考动作与构图，不要保留人台外观' },
  ]
  const free = buildPrompts({
    mode: 'free',
    prompt: '正面全身镜头，年轻女性穿着黑色无袖修身连衣裙，后仰坐着靠住支撑面，单膝立起，双手松放身侧',
    refs,
    aspect: '16:9',
    compact: true,
    maxChars: 300,
  })
  assert.equal(free.compacted, true)
  assert.ok(free.apiPrompt.length <= 300, `apiPrompt length ${free.apiPrompt.length} > 300`)
  assert.ok(free.apiPrompt.includes('姿势强约束：严格复刻图6「后仰坐・单膝立起」'))
  assert.ok(free.apiPrompt.includes('不复刻人台外观'))
  assert.ok(free.fullPrompt.includes('只参考动作与构图，不要保留人台外观'))
  const freeCodes = free.warnings.map((w) => w.code)
  assert.ok(freeCodes.includes('pose_mode_mismatch'))
  assert.ok(freeCodes.includes('pose_refs_crowded'))

  const pose = buildPrompts({
    mode: 'pose',
    prompt: '正面全身镜头，年轻女性穿着黑色无袖修身连衣裙，按姿势参考图复刻动作',
    refs,
    aspect: '3:4',
    compact: true,
    maxChars: 300,
  })
  assert.ok(pose.apiPrompt.includes('姿势强约束：严格复刻图6「后仰坐・单膝立起」'))
  const poseCodes = pose.warnings.map((w) => w.code)
  assert.equal(poseCodes.includes('pose_mode_mismatch'), false)
  assert.ok(poseCodes.includes('pose_refs_crowded'))
})

test('edit and wardrobe accept an optional character reference', () => {
  const refs = [
    { role: 'base', label: '原图', description: '街拍人物' },
    { role: 'character', label: '小鱼', description: '蓝发少女，金色瞳孔，猫尾' },
    { role: 'outfit', label: 'JK 短裙', description: '水手服与百褶裙' },
  ]
  assert.equal(validateMode('edit', { base: refs.slice(0, 1), character: refs.slice(1, 2) }).ok, true)
  assert.equal(validateMode('wardrobe', { base: refs.slice(0, 1), character: refs.slice(1, 2), outfit: refs.slice(2) }).ok, true)
  const out = buildPrompts({ mode: 'wardrobe', prompt: '把衣服换成参考图中的服饰', refs, maxChars: 600 })
  assert.equal(out.validation.ok, true)
  assert.ok(out.fullPrompt.includes('图2（角色·小鱼）：蓝发少女'))
  assert.ok(out.refs.some((r) => r.role === 'character'))
})

test('wardrobe allows role reference instead of base and adapts requirement', () => {
  const outfit = { role: 'outfit', label: '包臀裙', description: '黑色包臀裙' }
  const role = { role: 'character', label: '网红1', description: '黑长直少女' }
  const missing = validateMode('wardrobe', { base: [], character: [], outfit: [outfit] })
  assert.equal(missing.ok, false)
  assert.ok(missing.errors.some((e) => e.includes('原图') && e.includes('角色')))
  assert.equal(validateMode('wardrobe', { character: [role], outfit: [outfit] }).ok, true)

  const roleOnly = buildPrompts({ mode: 'wardrobe', prompt: '换上这套衣服', refs: [role, outfit], maxChars: 600 })
  assert.equal(roleOnly.validation.ok, true)
  assert.match(roleOnly.fullPrompt, /保持角色参考图中的长相/)
  assert.doesNotMatch(roleOnly.fullPrompt, /保持人物长相、姿势、镜头和背景不变/)
  const withBase = buildPrompts({
    mode: 'wardrobe', prompt: '换上这套衣服',
    refs: [{ role: 'base', label: '原图', description: '街拍人物' }, role, outfit], maxChars: 600,
  })
  assert.equal(withBase.validation.ok, true)
  assert.match(withBase.fullPrompt, /保持人物长相、姿势、镜头和背景不变/)
})

test('buildPrompts keeps custom requirement under compact when role settings are long', () => {
  const requirement = '只更换服装，保持人物身份、脸型、发型、体型和标志性特征完全一致，不要改变背景、姿势、构图与镜头，服装为白色衬衫配深色背带裙，注意材质与褶皱自然。'
  const out = buildPrompts({
    mode: 'character',
    prompt: '站在白色摄影棚中，全身正面站姿，柔和棚拍光',
    requirement,
    refs: [{ role: 'character', label: '角色', description: '很长的角色设定描述'.repeat(40) }],
    compact: true,
    maxChars: 300,
  })
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 300)
  assert.ok(out.apiPrompt.includes(requirement))
  assert.equal(out.truncation.requirement, false)
  assert.equal(out.warnings.some((w) => w.code === 'requirement_truncated'), false)
})

test('buildPrompts accepts flat refs and reports empty prompt', () => {
  const out = buildPrompts({ mode: 'free', prompt: '', refs: [], maxChars: 300, maxRefs: 10 })
  assert.equal(out.validation.ok, false)
  assert.ok(out.validation.errors.some((e) => e.includes('写一下')))
  const flat = flattenRefs([{ role: 'pose', label: 'p' }])
  assert.equal(flat[0].role, 'pose')
})

test('buildPrompts keeps shot description when project style is longer than the compact budget', () => {
  const shotPrompt = '中景，idol 沿城市街道侧身行走，一只手提着纸袋，另一只手将鬓边碎发别到耳后，视线望向斜前方的店招；她穿白T恤配短牛仔裤；午后侧逆光勾出发丝与肩线，街面树影斑驳，氛围轻快明亮。'
  const projectStyle = '风格关键词：青春写真、都市夏夜、街头随拍、派对照明、清爽诱惑、胶片质感；配色：以暖金阳光与白皙肤色为主，泳池蓝绿与夜晚霓虹紫粉作点缀，高光通透不过曝，暗部保留细节；光线：白天以自然侧逆光和硬质阳光投影勾出轮廓；夜晚以霓虹、串灯和闪光灯混合，在皮肤与水面形成湿润高光；镜头：35mm 与 85mm 定焦为主，中近景占比高，浅景深；构图：三分法并留白；避免：不画浓妆、不出现品牌标志、不重复站姿。'
  const out = buildPrompts({
    mode: 'character',
    prompt: shotPrompt,
    refs: [],
    style: 'photo',
    projectStyle,
    aspect: '3:4',
    compact: true,
    maxChars: 300,
  })
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 300)
  assert.ok(out.apiPrompt.includes('白T恤配短牛仔裤'))
  assert.ok(out.apiPrompt.includes('街面树影斑驳'))
  assert.equal(out.apiPrompt.includes('中景，…'), false)
  assert.ok(out.apiPrompt.includes('写实人像摄影'))
  assert.ok(out.apiPrompt.includes('项目风格：'))
  assert.ok(out.apiPrompt.includes('风格关键词：青春写真'))
  assert.ok(out.apiPrompt.includes('保持角色特征一致'))
})

test('prompt quality flags style conflict, sign text risk and missing character hair anchor', () => {
  const warnings = analyzePromptQuality({
    mode: 'character',
    prompt: '夜晚东京窄巷，主角走在斑马线旁，背后是清晰可读的霓虹招牌，镜头电影感浅景深，光斑明显，轮廓光打亮脸颊。',
    styleText: '电影感剧照，浅景深，电影级打光',
    projectStyle: '风格关键词：纪实街头抓拍、自然现场光；光线：现场混合光；避免：电影海报感、磨皮',
  })
  const codes = warnings.map((w) => w.code)
  assert.ok(codes.includes('character_hair_missing'))
  assert.ok(codes.includes('style_conflict'))
  assert.ok(codes.includes('sign_text_risk'))
  assert.equal(watermarkWarnings(true)[0].code, 'watermark_on')
  assert.deepEqual(watermarkWarnings(false), [])

  const safe = analyzePromptQuality({
    mode: 'character',
    prompt: '清晨浅草街口，idol 中分黑发低发髻，手里拿着地图，远处店招虚化且文字不可辨。',
    styleText: '纪实摄影抓拍感，自然环境光，真实瞬间，轻微颗粒',
    projectStyle: '风格关键词：纪实街头抓拍、自然现场光；避免：塑料皮肤、电影海报感',
  })
  assert.deepEqual(safe, [])
})

test('scene prompt quality ignores film preset wording and gives environment-specific advice', () => {
  // 场景 / 环境项目选 film 画风时，预设自带的「电影感 / 浅景深 / 电影级」不应单独触发 AI 大片提示；
  // 用户实际画面里只多了一个「大片」时应通过检查。
  const filmPresetNoise = analyzePromptQuality({
    mode: 'free',
    projectType: 'scene',
    prompt: '东京塔远景大片，浅景深，城市夜景，街道招牌文字虚化不可辨',
    styleText: '电影感剧照，浅景深，电影级打光',
    projectStyle: '风格关键词：电影感、浅景深、东京夜景；光线：自然光与霓虹混合；镜头：35mm 平视；避免：不要文字',
  })
  assert.deepEqual(filmPresetNoise, [])

  // 画面描述和项目设定里确实堆了 4 个以上大片词时仍应提示，但建议必须是场景向的，不能要求补皮肤纹理。
  const sceneCliche = analyzePromptQuality({
    mode: 'free',
    projectType: 'scene',
    prompt: '东京塔远景，电影感大片，电影级光影，浅景深，城市夜景',
    styleText: '电影感剧照，浅景深，电影级打光',
    projectStyle: '风格关键词：电影感、东京夜景；镜头：35mm 浅景深；避免：不要文字',
  })
  assert.equal(sceneCliche.length, 1)
  assert.equal(sceneCliche[0].code, 'ai_cliche')
  assert.match(sceneCliche[0].message, /建筑|街道材质/)
  assert.equal(sceneCliche[0].message.includes('皮肤'), false)
})

test('buildPrompts emits truncation warnings when compacting drops content', () => {
  const longPrompt = '窗边的少女，'.repeat(40)
  const out = buildPrompts({
    mode: 'character',
    prompt: longPrompt,
    outfit: '服装：白色针织开衫',
    style: 'film',
    projectStyle: '风格关键词：纪实抓拍；配色：低饱和',
    compact: true,
    maxChars: 120,
  })
  const codes = out.warnings.map((w) => w.code)
  assert.ok(codes.includes('prompt_truncated'))
  assert.ok(codes.includes('project_style_truncated'))
  assert.equal(codes.includes('outfit_truncated'), false)
})

test('buildPrompts keeps outfit text and shot description when compacting', () => {
  const shotPrompt = '同一位中分黑发低发髻、鹅蛋脸白净、深棕杏眼略上挑的东亚年轻女性，耳上仍戴银白镶钻月牙与深蓝蓝宝石耳坠；她盘腿坐在客厅地毯上，背轻靠沙发，低头翻开一本厚相册，一只手的指尖点在纸页照片上，另一只手撑在膝侧，唇角有克制的小幅笑意；周围散着粉色抱枕、毛绒拖鞋和一杯温水，午后窗光在木地板上投出窗框影子；低机位近景，人物位于画面右下三分线，前景虚化的抱枕边角，暖调柔光，安静回忆的氛围。'
  const outfit = '服装：雾灰蓝宽松粗针织毛衣，下身米白棉质短裤，光脚，发髻略松不佩戴发饰'
  const projectStyle = '风格关键词：韩式公寓居家、柔和粉色系、温馨日常、自然窗光、真实肤质、生活感抓拍；配色：奶油白与浅粉为主调，辅以雾灰、原木色和少量深棕作点缀，整体低饱和、柔和通透；光线：以大面积柔和的自然窗光侧向进入为主，暖白低对比；镜头：以35mm与50mm生活感平视为主，中景到近景，浅景深；构图：采用三分法与留白；避免：避免过度磨皮与虚假塑料肤质。'
  const out = buildPrompts({
    mode: 'character',
    prompt: shotPrompt,
    outfit,
    refs: [],
    style: 'film',
    projectStyle,
    aspect: '3:4',
    compact: true,
    maxChars: 300,
  })
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 300, `apiPrompt length ${out.apiPrompt.length} > 300`)
  assert.ok(out.apiPrompt.includes(outfit))
  assert.ok(out.apiPrompt.includes('盘腿坐在客厅地毯上'))
  assert.ok(out.apiPrompt.includes('安静回忆的氛围'))
  assert.ok(out.apiPrompt.includes('保持角色特征一致'))
  assert.ok(out.apiPrompt.includes('项目风格：韩式公寓居家'))
  assert.equal(out.fullPrompt.includes(outfit), true)
})

test('buildPrompts compacts long English prompts on word boundaries', () => {
  const prompt = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega'
  const out = buildPrompts({ mode: 'free', prompt, compact: true, maxChars: 100 })
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 100)
  const marker = out.apiPrompt.indexOf('…')
  assert.ok(marker > 0)
  const before = out.apiPrompt.slice(0, marker)
  const lastToken = before.split(/\s+/).pop() || ''
  assert.ok(prompt.split(' ').includes(lastToken), `last token "${lastToken}" should be a full word`)
})

test('prompt quality warns when exceeding official prompt length guidance', () => {
  const guidance = { recommendedChars: 300, recommendedWords: 600 }
  const atLimit = analyzePromptQuality({ mode: 'free', prompt: '风'.repeat(300), promptGuidance: guidance })
  assert.equal(atLimit.some((w) => w.code === 'prompt_long'), false)
  const over = analyzePromptQuality({ mode: 'free', prompt: '风'.repeat(301), promptGuidance: guidance })
  const hit = over.find((w) => w.code === 'prompt_long')
  assert.ok(hit)
  assert.equal(hit.severity, 'info')
  assert.match(hit.message, /300/)

  const english = analyzePromptQuality({
    mode: 'free',
    prompt: Array.from({ length: 601 }, (_, i) => `word${i}`).join(' '),
    promptGuidance: guidance,
  })
  assert.ok(english.some((w) => w.code === 'prompt_long'))
})

test('buildPrompts keeps reference descriptions in compact prompts', () => {
  const refs = [
    { role: 'character', label: '小鱼', description: '蓝发少女，金色瞳孔，猫尾，穿白色连衣裙' },
    { role: 'outfit', label: 'JK 短裙', description: '深蓝水手服与格纹百褶裙' },
  ]
  const out = buildPrompts({
    mode: 'wardrobe',
    prompt: '把服装换成参考图中的服饰，保持人物长相与构图',
    refs,
    aspect: '3:4',
    compact: true,
    maxChars: 160,
  })
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 160)
  assert.ok(out.apiPrompt.includes('图1（角色·小鱼）：'))
  assert.ok(out.apiPrompt.includes('蓝发少女'))
  assert.equal(out.truncation.refs, false)
  assert.equal(out.warnings.some((w) => w.code === 'refs_truncated'), false)

  const tiny = buildPrompts({
    mode: 'wardrobe',
    prompt: '把服装换成参考图中的服饰，保持人物长相与构图，注意材质与褶皱自然',
    refs,
    aspect: '3:4',
    compact: true,
    maxChars: 100,
  })
  assert.ok(tiny.apiPrompt.length <= 100)
  assert.ok(tiny.warnings.some((w) => w.code === 'refs_truncated'))
})

test('buildPrompts describes library refs without descriptions by slot role', () => {
  const out = buildPrompts({
    mode: 'wardrobe',
    prompt: '换成这套衣服',
    refs: [{ role: 'base', label: '原图' }, { role: 'outfit', label: '套装' }],
    aspect: '3:4',
    maxChars: 1000,
  })
  assert.ok(out.fullPrompt.includes('图1（原图）：保留原图主体、姿势与构图'))
  assert.ok(out.fullPrompt.includes('图2（服饰·套装）：保持服装款式、颜色、材质与配饰'))
  assert.equal(out.fullPrompt.includes('按参考图内容保持主体特征'), false)

  const compact = buildPrompts({
    mode: 'wardrobe',
    prompt: '把画面里的人物换成参考服装，保持原图人物姿势、构图与背景不变，注意面料与光影自然',
    refs: [{ role: 'base', label: '原图' }, { role: 'outfit', label: '套装' }],
    aspect: '3:4',
    compact: true,
    maxChars: 160,
  })
  assert.equal(compact.compacted, true)
  assert.ok(compact.apiPrompt.length <= 160)
  assert.ok(compact.apiPrompt.includes('图1（原图）：'))
  assert.ok(compact.apiPrompt.includes('保留原图主体') || compact.apiPrompt.includes('图2（服饰·套装）：'))
  assert.equal(compact.apiPrompt.includes('按参考图内容保持主体特征'), false)
})

test('buildPrompts spreads compact reference budget across all refs with usable descriptions', () => {
  const refs = [
    { role: 'character', label: '小柳', description: '主角「小柳」：严格保持脸型、五官、发型发色与气质一致；名字：小柳；外观描述：长黑发中分微卷，灰蓝色瞳孔，唇下有一颗小痣，锁骨戴银色链条' },
    { role: 'outfit', label: '瑜伽服', description: '服装参考：浅灰运动背心与高腰瑜伽裤，保留款式、颜色、材质与褶皱细节' },
  ]
  const out = buildPrompts({
    mode: 'wardrobe',
    prompt: '把人物换成参考图中的服饰，保持人物长相与体型一致，注意服装材质与褶皱自然',
    refs,
    aspect: '3:4',
    compact: true,
    maxChars: 260,
  })
  assert.equal(out.compacted, true)
  assert.ok(out.apiPrompt.length <= 260)
  assert.ok(out.apiPrompt.includes('图1（角色·小柳）：主角「小柳」：严格保持脸型'))
  assert.ok(out.apiPrompt.includes('图2（服饰·瑜伽服）：服装参考：浅灰运动背心'))

  const crowded = buildPrompts({
    mode: 'wardrobe',
    prompt: '把人物换成参考图中的服饰，保持人物长相与体型一致，注意服装材质与褶皱自然',
    refs: refs.concat([{ role: 'pose', label: '站立・双手扶腰', description: '姿势参考：站立・双手扶腰，全身单人，只参考动作与构图' }]),
    aspect: '3:4',
    compact: true,
    maxChars: 220,
  })
  assert.equal(crowded.compacted, true)
  assert.ok(crowded.apiPrompt.length <= 220)
  assert.ok(crowded.apiPrompt.includes('图1（角色·小柳）'))
  assert.ok(crowded.apiPrompt.includes('图2（服饰·瑜伽服）'))
  assert.ok(crowded.apiPrompt.includes('图3（姿势·站立・双手扶腰）'))
})

test('buildPrompts supports custom requirement override and empty requirement', () => {
  const custom = buildPrompts({
    mode: 'free',
    prompt: '窗边的少女',
    requirement: '严格保持人物五官不变，不要添加文字',
    maxChars: 300,
  })
  assert.equal(custom.validation.ok, true)
  assert.ok(custom.fullPrompt.includes('要求：严格保持人物五官不变，不要添加文字'))
  assert.equal(custom.fullPrompt.includes('主体清晰、构图完整'), false)

  const compact = buildPrompts({
    mode: 'free',
    prompt: '窗边的少女，午后阳光从窗帘缝隙照进来，画面温暖柔和',
    requirement: '严格保持人物五官不变，不要添加文字，避免多余装饰和复杂背景，保持光线自然，比例协调，画面干净，细节清晰，避免任何水印或标记',
    maxChars: 100,
  })
  assert.ok(compact.apiPrompt.length <= 100)
  assert.equal(compact.compacted, true)
  assert.ok(compact.apiPrompt.includes('严格保持人物五官不变'))

  const cleared = buildPrompts({ mode: 'free', prompt: '窗边的少女', requirement: '', maxChars: 300 })
  assert.equal(cleared.fullPrompt.includes('要求：'), false)
  assert.equal(cleared.apiPrompt.includes('主体清晰、构图完整'), false)
})
