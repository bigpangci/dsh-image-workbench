// 工作台共享常量：模式、槽位、画幅、画风与素材分类。
const API = '/api/image-workbench'

const MAX_REFS = 10

const IMAGE_WORKBENCH_TAB_ID = 'dsh-image-workbench'

const IMAGE_WORKBENCH_TAB_KIND = 'image-workbench'

const SLOT_DEFS = {
  base: { label: '原图', hint: '被修改 / 换装 / 重绘的底图；换装时可关联角色代替' },
  character: { label: '角色', hint: '固定人物长相与特征' },
  outfit: { label: '服饰', hint: '服装、配饰参考' },
  pose: { label: '姿势', hint: '动作与构图参考' },
  scene: { label: '场景', hint: '环境、光线与氛围参考' },
  prop: { label: '道具', hint: '道具或静物参考' },
  extra: { label: '补充', hint: '其他参考图' },
}

const SLOT_ORDER = ['base', 'character', 'outfit', 'pose', 'scene', 'prop', 'extra']

const FALLBACK_MODES = {
  free: { id: 'free', label: '自由创作', icon: 'sparkles', goal: '从零开始，自由组合本地库、上传素材', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: [], promptLabel: '画面描述', prompt: '窝在卧室的床上看手机，午后阳光从窗帘缝隙照进来，氛围慵懒放松', button: '直接生成', showStyles: true },
  edit: { id: 'edit', label: '局部修改', icon: 'edit', goal: '只改指定局部内容（背景 / 物件 / 细节），其余保持不变', slots: ['base', 'character', 'extra'], required: ['base'], promptLabel: '修改描述', prompt: '把原图里的背景换成海边日落，人物姿势和服装保持不变', button: '生成编辑图', showStyles: false },
  wardrobe: { id: 'wardrobe', label: '换装', icon: 'shirt', goal: '给人物换上指定服饰：有原图时保持姿势与构图，关联角色时可直接用角色参考', slots: ['base', 'character', 'outfit', 'scene', 'extra'], required: ['outfit'], requiredAny: ['base', 'character'], promptLabel: '换装要求', prompt: '把人物换成参考图中的服饰，保持人物长相与体型一致，注意服装材质与褶皱自然', button: '换装生成', showStyles: false },
  character: { id: 'character', label: '角色出演', icon: 'user', goal: '固定角色长相与设定，让角色进入新的场景与姿势', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['character'], promptLabel: '画面描述', prompt: '让角色出现在新的场景中，保持角色长相、发型和标志性特征一致，动作自然放松', button: '角色生成', showStyles: true },
  pose: { id: 'pose', label: '姿势复刻', icon: 'pose', goal: '复刻参考图中的动作、构图和镜头，人物与服装按你的设定', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['pose'], promptLabel: '画面描述', prompt: '保持人物长相和服装设定，按姿势参考图中的动作与镜头构图重新绘制，场景氛围保持一致', button: '姿势生成', showStyles: true },
  // 旧版设定图模式：仅保留给旧历史 / 旧项目 / 旧模板做显式兼容，不出现在模式栏或新入口。
  sheet: { id: 'sheet', label: '设定图 / 三视图（旧版）', icon: 'layers', goal: '旧版兼容：生成标准三视图或设定稿', slots: ['character', 'outfit', 'prop', 'scene', 'extra'], requiredAny: ['character', 'outfit', 'prop', 'scene'], promptLabel: '设定图 / 三视图要求', prompt: '生成标准三视图设定图：正面、侧面、背面，中性展示姿态，纯色背景，比例一致，不添加无关场景元素', button: '生成设定图', showStyles: true },
  style: { id: 'style', label: '风格重绘', icon: 'palette', goal: '保持原图主体与构图，只把画面转换成新的画风', slots: ['base', 'character', 'extra'], required: ['base'], promptLabel: '重绘要求', prompt: '保持原图主体、姿势、构图和场景布局不变，只转换画风、笔触与色彩质感，不要增删主要元素', button: '风格重绘', showStyles: true },
}

const MODE_ORDER = ['free', 'edit', 'wardrobe', 'character', 'pose', 'style']

function isSelectableMode(id) {
  return id === 'style' || MODE_ORDER.indexOf(id) >= 0
}

const ASSET_USE_TARGETS = {
  outfits: { mode: 'wardrobe', slot: 'outfit' },
  poses: { mode: 'pose', slot: 'pose' },
  scenes: { mode: 'free', slot: 'scene' },
  props: { mode: 'free', slot: 'prop' },
  hairs: { mode: 'character', slot: 'character' },
}

function assetUseTargetOf(category) {
  return Object.prototype.hasOwnProperty.call(ASSET_USE_TARGETS, category) ? { mode: ASSET_USE_TARGETS[category].mode, slot: ASSET_USE_TARGETS[category].slot } : null
}

const ASPECTS = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9']

const ASPECT_LABELS = { '1:1': '方形', '3:4': '竖幅', '4:3': '横幅', '2:3': '长竖幅', '3:2': '长横幅', '9:16': '手机竖屏', '16:9': '宽屏' }

const RESOLUTIONS = ['1K', '1.5K', '2K', '4K']

const STYLE_GROUP_LABELS = { photo: '摄影', illustration: '插画', threeD: '3D / 手办', stylized: '风格化', utility: '功能' }

const STYLE_PRESETS = [
  { value: '', label: '不指定（跟随参考图）', prompt: '', group: 'utility' },
  { value: 'photo', label: '写实人像摄影', prompt: '写实人像摄影，自然光线，真实皮肤质感', group: 'photo' },
  { value: 'film', label: '电影感剧照', prompt: '电影感剧照，浅景深，电影级打光', group: 'photo' },
  { value: 'documentary', label: '纪实抓拍', prompt: '纪实摄影抓拍感，自然环境光，真实瞬间，轻微颗粒', group: 'photo' },
  { value: 'studio', label: '时尚棚拍', prompt: '时尚杂志棚拍，干净背景，专业布光，高级质感', group: 'photo' },
  { value: 'anime', label: '日系二次元插画', prompt: '日系二次元插画风格，干净线条，柔和上色', group: 'illustration' },
  { value: 'webtoon', label: '韩系网漫', prompt: '韩系网漫风格，清爽线稿，通透配色，人物精致', group: 'illustration' },
  { value: 'watercolor', label: '水彩手绘', prompt: '水彩手绘插画，透明叠色，纸张纹理，留白呼吸感', group: 'illustration' },
  { value: 'oil', label: '厚涂油画', prompt: '厚涂数字油画，明显笔触，丰富光影层次，油画质感', group: 'illustration' },
  { value: 'guofeng', label: '国风工笔', prompt: '国风工笔与东方幻想，细腻线描，雅致配色，留白构图', group: 'illustration' },
  { value: 'pixel', label: '像素艺术', prompt: '像素艺术，清晰像素格，复古游戏色彩', group: 'illustration' },
  { value: '2.5d', label: '2.5D 游戏立绘', prompt: '2.5D 游戏角色立绘，精致渲染', group: 'threeD' },
  { value: '3d', label: '3D 盲盒 / 黏土', prompt: '3D 盲盒手办质感，圆润黏土材质，柔和棚拍光，细节精致', group: 'threeD' },
  { value: 'cyber', label: '赛博朋克霓虹', prompt: '赛博朋克风格，霓虹灯光，夜景', group: 'stylized' },
  { value: 'dark', label: '暗黑奇幻', prompt: '暗黑奇幻概念艺术，戏剧性光影，厚重氛围，史诗感', group: 'stylized' },
  { value: 'y2k', label: 'Y2K 复古', prompt: 'Y2K 千禧复古风格，高饱和糖果色，金属与光泽质感', group: 'stylized' },
  { value: 'sheet', label: '白底全身展示', prompt: '纯白背景，全身展示，无文字无水印', group: 'utility' },
]

const STYLE_PACKAGES = [
  { value: 'film', label: '电影感剧照', summary: '适合悬疑、情绪偏冷的故事', keywords: '电影感、浅景深、电影级打光', palette: '青蓝 + 暖橙', lighting: '低调侧逆光', camera: '中景 / 35mm 浅景深', composition: '三分法构图', avoid: '不要文字、不要过曝' },
  { value: 'photo', label: '写实人像摄影', summary: '自然真实，适合人物写真与角色展示', keywords: '写实人像摄影、真实皮肤质感、自然光', palette: '自然肤色', lighting: '柔和自然光', camera: '50mm 人像焦段', composition: '中心构图', avoid: '塑料感、过度磨皮' },
  { value: 'documentary', label: '纪实抓拍', summary: '现场感强，适合日常与故事片段', keywords: '纪实抓拍、自然光、轻微颗粒', palette: '低饱和真实色彩', lighting: '现场混合光', camera: '35mm 环境人像', composition: '随性构图', avoid: '摆拍感、不要文字' },
  { value: 'studio', label: '时尚棚拍', summary: '干净高级，适合封面与角色定妆', keywords: '时尚棚拍、干净背景、高级质感', palette: '简洁中性色', lighting: '专业柔光箱布光', camera: '85mm 半身到全身', composition: '居中留白', avoid: '杂乱背景、不要文字' },
  { value: 'anime', label: '日系二次元插画', summary: '干净线条、柔和上色，适合二次元角色', keywords: '日系二次元、干净线稿、柔和上色', palette: '清透柔和色', lighting: '自然光与柔和渐变', camera: '标准人像构图', composition: '稳定中心构图', avoid: '写实皮肤、不要文字' },
  { value: 'webtoon', label: '韩系网漫', summary: '清爽通透，适合都市与校园题材', keywords: '韩系网漫、清爽线稿、通透配色', palette: '明亮通透色', lighting: '轻柔侧光', camera: '近景到中景', composition: '简洁背景', avoid: '厚重笔触、不要文字' },
  { value: 'watercolor', label: '水彩手绘', summary: '透明叠色、纸张纹理，适合治愈与文艺题材', keywords: '水彩手绘、透明叠色、纸张纹理', palette: '淡雅留白色', lighting: '柔和自然光', camera: '轻构图中景', composition: '大量留白', avoid: '硬边厚涂、不要文字' },
  { value: 'oil', label: '厚涂油画', summary: '明显笔触与丰富层次，适合史诗与奇幻', keywords: '厚涂油画、明显笔触、丰富光影', palette: '浓郁古典色', lighting: '戏剧性明暗', camera: '中近景', composition: '经典三角构图', avoid: '平滑数码感、不要文字' },
  { value: 'guofeng', label: '国风工笔', summary: '东方幻想、细腻线描，适合古风与仙侠', keywords: '国风工笔、东方幻想、雅致配色', palette: '青绿与朱红点缀', lighting: '柔和散射光', camera: '中景平视', composition: '留白与对称构图', avoid: '现代元素、不要文字' },
  { value: 'pixel', label: '像素艺术', summary: '复古游戏感，适合玩法与像素角色', keywords: '像素艺术、清晰像素格、复古游戏色彩', palette: '高对比游戏色', lighting: '平面化色块', camera: '横版正面视角', composition: '网格构图', avoid: '模糊边缘、不要文字' },
  { value: '2.5d', label: '2.5D 游戏立绘', summary: '精致游戏立绘，适合角色卡与宣传图', keywords: '2.5D 游戏立绘、精致渲染、角色展示', palette: '高饱和角色色', lighting: '轮廓光与柔光', camera: '全身立绘', composition: '居中展示', avoid: '写实照片、不要文字' },
  { value: '3d', label: '3D 盲盒 / 黏土', summary: '圆润手办质感，适合可爱角色与周边', keywords: '3D 盲盒手办、圆润黏土材质、柔和棚拍光', palette: '糖果柔色', lighting: '柔和棚拍光', camera: '正面微俯视', composition: '居中展示', avoid: '写实皮肤、不要文字' },
  { value: 'cyber', label: '赛博朋克霓虹', summary: '霓虹夜景与强对比，适合未来都市', keywords: '赛博朋克、霓虹灯光、未来都市', palette: '品红 + 青色霓虹', lighting: '高对比霓虹夜景', camera: '广角街景 / 低机位', composition: '引导线构图', avoid: '日光过亮、不要文字' },
  { value: 'dark', label: '暗黑奇幻', summary: '厚重氛围与戏剧光影，适合奇幻史诗', keywords: '暗黑奇幻、戏剧性光影、厚重氛围', palette: '低饱和暗色', lighting: '强逆光与阴影', camera: '广角史诗视角', composition: '低机位仰拍', avoid: '可爱卡通、不要文字' },
  { value: 'y2k', label: 'Y2K 复古', summary: '千禧糖果色与金属光泽，适合潮流题材', keywords: 'Y2K 千禧复古、高饱和糖果色、金属光泽', palette: '糖果粉 + 金属银', lighting: '硬质闪光灯', camera: '近距离广角', composition: '中心主体', avoid: '低饱和灰暗、不要文字' },
  { value: 'sheet', label: '白底全身展示', summary: '干净白底，适合角色与服装设定展示', keywords: '纯白背景、全身展示、无文字无水印', palette: '白色背景', lighting: '均匀棚拍光', camera: '正面全身', composition: '居中对称', avoid: '背景杂物、文字水印' },
]

const PROJECT_TYPES = [
  {
    value: 'general', label: '通用创作', summary: '不限定题材的自由项目', subjectLabel: '主体', actionLabel: '内容',
    defaultAspect: '', defaultResolution: '', recommendedStyles: ['film', 'photo'], batchTip: '通用项目：确认主体、风格与画幅统一。',
    templates: [
      { title: '主画面', prompt: '项目主画面，突出主体、动作与整体氛围' },
      { title: '细节镜头', prompt: '主体细节特写，突出材质与局部特征' },
      { title: '多角度展示', prompt: '同一主体的另一角度展示，保持外观与风格一致' },
    ],
  },
  {
    value: 'character', label: '角色 / 人物', summary: '角色系列、换装、动作与场景出演', subjectLabel: '主体', actionLabel: '动作',
    defaultAspect: '3:4', defaultResolution: '1K', recommendedStyles: ['photo', 'film'], batchTip: '角色项目：建议覆盖不同动作、表情与景别，避免所有镜头同一姿势。',
    templates: [
      { title: '头像特写', prompt: '正面头像特写，清晰展示角色五官发型与表情' },
      { title: '全身立绘', prompt: '正面全身立绘，展示完整服装造型与身材比例' },
      { title: '表情展示', prompt: '同一角色的多种表情展示，表情自然丰富' },
      { title: '动作场景', prompt: '角色在场景中的自然动作，展示完整肢体语言与环境互动' },
      { title: '场景出演', prompt: '角色在指定剧情场景中的画面，保持角色外观与服装一致' },
    ],
  },
  {
    value: 'scene', label: '场景 / 环境', summary: '场景概念、多角度与建模参考', subjectLabel: '场景主体', actionLabel: '内容',
    defaultAspect: '16:9', defaultResolution: '1K', recommendedStyles: ['film', 'cyber', 'guofeng'], batchTip: '场景项目：建议覆盖全景建立、俯视布局、材质特写与昼夜 / 天气变化。',
    templates: [
      { title: '全景建立镜头', prompt: '远景建立镜头，展示场景整体外观、环境氛围与主要空间关系' },
      { title: '俯视布局图', prompt: '正俯视布局图，清晰展示场景区域划分、通行路线与主要物件位置' },
      { title: '入口视角', prompt: '入口视角，展示入口结构、指引元素与进入场景的第一印象' },
      { title: '侧面视角', prompt: '侧面视角，展示建筑或空间侧面结构与材质细节' },
      { title: '材质特写', prompt: '材质细节特写，突出墙面、地面与关键道具的纹理和质感' },
      { title: '夜晚版本', prompt: '同一场景的夜晚版本，展示灯光变化与夜间氛围' },
      { title: '雨天版本', prompt: '同一场景的雨天版本，潮湿地面反光与雨雾氛围' },
    ],
  },
  {
    value: 'product', label: '商品 / 物品', summary: '商品多角度、细节与场景摆放', subjectLabel: '物品', actionLabel: '展示方式',
    defaultAspect: '1:1', defaultResolution: '2K', recommendedStyles: ['studio', 'photo'], batchTip: '商品项目：建议覆盖多角度、细节特写与干净背景，保持商品外观一致。',
    templates: [
      { title: '正面展示', prompt: '商品正面展示，干净背景，突出外形、材质与品牌标识' },
      { title: '45° 视角', prompt: '45° 视角展示商品立体结构与细节' },
      { title: '背面展示', prompt: '商品背面展示，完整呈现结构与材质' },
      { title: '细节特写', prompt: '商品细节特写，突出材质纹理与工艺' },
      { title: '场景摆放', prompt: '商品摆放在真实使用场景中，展示比例与使用氛围' },
      { title: '包装展示', prompt: '商品与包装组合展示，干净背景，突出包装设计' },
    ],
  },
  {
    value: 'storyboard', label: '分镜 / 故事', summary: '连续剧情镜头与角色场景组合', subjectLabel: '主体', actionLabel: '动作',
    defaultAspect: '16:9', defaultResolution: '1K', recommendedStyles: ['film', 'anime'], batchTip: '分镜项目：确认镜头顺序连贯，动作、场景与景别有变化。',
    templates: [
      { title: '远景建立', prompt: '远景建立镜头，交代环境与人物位置关系' },
      { title: '中景人物', prompt: '中景人物镜头，展示角色动作、表情与周围环境' },
      { title: '动作镜头', prompt: '动作进行中的镜头，强调肢体动态与环境互动' },
      { title: '对话镜头', prompt: '人物对话镜头，交代双方位置关系与视线方向' },
      { title: '特写反应', prompt: '情绪反应特写，突出面部表情与细节变化' },
      { title: '结尾镜头', prompt: '剧情收尾镜头，用构图与氛围延续故事余韵' },
    ],
  },
]

const CATS = ['outfits', 'scenes', 'props', 'hairs', 'poses']

const CAT_LABELS = { characters: '人物素材', outfits: '服饰', scenes: '场景', props: '道具', hairs: '发型', poses: '姿势' }

const ASSET_TYPES = [
  { id: 'outfitSet', label: '服饰套装', category: 'outfits', hint: '框选多个部件，合成一套服饰素材', layerSupported: true },
  { id: 'outfit', label: '服饰单品', category: 'outfits', hint: '单件服装或配饰', layerSupported: true },
  { id: 'hair', label: '发型', category: 'hairs', hint: '发型、发色与头饰参考', layerSupported: true },
  { id: 'pose', label: '姿势', category: 'poses', hint: '动作、构图与镜头参考', layerSupported: false },
  { id: 'scene', label: '场景', category: 'scenes', hint: '环境、光线与氛围参考', layerSupported: true },
  { id: 'prop', label: '道具', category: 'props', hint: '道具、静物或配饰', layerSupported: true },
]

const LIB_ASSET_TYPES = { outfitSet: '套装', outfit: '单品', hair: '发型', pose: '姿势', scene: '场景', prop: '道具' }

const LIB_SORT_OPTIONS = [['updated', '最近更新'], ['name', '名称'], ['created', '最近创建'], ['recent', '最近使用']]

const LIB_PAGE_SIZE = 48

const ASSET_SAVE_CATEGORIES = [['outfits', '服饰'], ['scenes', '场景'], ['props', '道具'], ['hairs', '发型'], ['poses', '姿势']]

const ROLE_REF_ROLE_OPTIONS = ['封面', '脸部', '头像', '全身', '三视图', '转面板', '表情', '服装', '姿势', '参考图']

const JOB_KIND_LABELS = { generate: '图片生成', 'tool-generate': '对话生图', 'batch-generate': '批量生成', 'role-generate': '角色参考图', 'role-consistency': '角色一致性测试', 'asset-extract': '素材提取', 'image-review': 'AI 批量评图', task: '后台任务' }

export { API, MAX_REFS, IMAGE_WORKBENCH_TAB_ID, IMAGE_WORKBENCH_TAB_KIND, SLOT_DEFS, SLOT_ORDER, FALLBACK_MODES, MODE_ORDER, isSelectableMode, assetUseTargetOf, ASPECTS, ASPECT_LABELS, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS, STYLE_PACKAGES, PROJECT_TYPES, CATS, CAT_LABELS, ASSET_TYPES, LIB_ASSET_TYPES, LIB_SORT_OPTIONS, LIB_PAGE_SIZE, ASSET_SAVE_CATEGORIES, ROLE_REF_ROLE_OPTIONS, JOB_KIND_LABELS }
