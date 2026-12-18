// 工作台共享常量：模式、槽位、画幅、画风与素材分类。
const API = '/api/image-workbench'

const MAX_REFS = 10

const IMAGE_WORKBENCH_TAB_ID = 'dsh-image-workbench'

const IMAGE_WORKBENCH_TAB_KIND = 'image-workbench'

const SLOT_DEFS = {
  base: { label: '原图', hint: '要修改 / 换装 / 重绘的原图' },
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
  wardrobe: { id: 'wardrobe', label: '换装', icon: 'shirt', goal: '保持人物长相、姿势与构图，只替换服装', slots: ['base', 'character', 'outfit', 'scene', 'extra'], required: ['base', 'outfit'], promptLabel: '换装要求', prompt: '保持人物长相、姿势、镜头和背景不变，把衣服换成参考图中的服饰，注意服装材质与褶皱自然', button: '换装生成', showStyles: false },
  character: { id: 'character', label: '角色出演', icon: 'user', goal: '固定角色长相与设定，让角色进入新的场景与姿势', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['character'], promptLabel: '画面描述', prompt: '让角色出现在新的场景中，保持角色长相、发型和标志性特征一致，动作自然放松', button: '角色生成', showStyles: true },
  pose: { id: 'pose', label: '姿势复刻', icon: 'pose', goal: '复刻参考图中的动作、构图和镜头，人物与服装按你的设定', slots: ['character', 'outfit', 'pose', 'scene', 'prop', 'extra'], required: ['pose'], promptLabel: '画面描述', prompt: '保持人物长相和服装设定，按姿势参考图中的动作与镜头构图重新绘制，场景氛围保持一致', button: '姿势生成', showStyles: true },
  // 旧版设定图模式：仅保留给旧历史 / 旧项目 / 旧模板做显式兼容，不出现在模式栏或新入口。
  sheet: { id: 'sheet', label: '设定图 / 三视图（旧版）', icon: 'layers', goal: '旧版兼容：生成标准三视图或设定稿', slots: ['character', 'outfit', 'prop', 'scene', 'extra'], requiredAny: ['character', 'outfit', 'prop', 'scene'], promptLabel: '设定图 / 三视图要求', prompt: '生成标准三视图设定图：正面、侧面、背面，中性展示姿态，纯色背景，比例一致，不添加无关场景元素', button: '生成设定图', showStyles: true },
  style: { id: 'style', label: '风格重绘', icon: 'palette', goal: '保持原图主体与构图，只把画面转换成新的画风', slots: ['base', 'character', 'extra'], required: ['base'], promptLabel: '重绘要求', prompt: '保持原图主体、姿势、构图和场景布局不变，只转换画风、笔触与色彩质感，不要增删主要元素', button: '风格重绘', showStyles: true },
}

const MODE_ORDER = ['free', 'edit', 'wardrobe', 'character', 'pose']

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

const RESOLUTIONS = ['1K', '1.5K', '2K']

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

const CATS = ['outfits', 'scenes', 'props', 'hairs', 'poses']

const CAT_LABELS = { characters: '人物素材', outfits: '服饰', scenes: '场景', props: '道具', hairs: '发型', poses: '姿势' }

const ASSET_TYPES = [
  { id: 'outfitSet', label: '服饰套装', category: 'outfits', hint: '框选多个部件，合成一套服饰素材' },
  { id: 'outfit', label: '服饰单品', category: 'outfits', hint: '单件服装或配饰' },
  { id: 'hair', label: '发型', category: 'hairs', hint: '发型、发色与头饰参考' },
  { id: 'pose', label: '姿势', category: 'poses', hint: '动作、构图与镜头参考' },
  { id: 'scene', label: '场景', category: 'scenes', hint: '环境、光线与氛围参考' },
  { id: 'prop', label: '道具', category: 'props', hint: '道具、静物或配饰' },
]

const LIB_ASSET_TYPES = { outfitSet: '套装', outfit: '单品', hair: '发型', pose: '姿势', scene: '场景', prop: '道具' }

const LIB_SORT_OPTIONS = [['updated', '最近更新'], ['name', '名称'], ['created', '最近创建'], ['recent', '最近使用']]

const LIB_PAGE_SIZE = 48

const ASSET_SAVE_CATEGORIES = [['outfits', '服饰'], ['scenes', '场景'], ['props', '道具'], ['hairs', '发型'], ['poses', '姿势']]

const ROLE_REF_ROLE_OPTIONS = ['封面', '脸部', '头像', '全身', '三视图', '转面板', '表情', '服装', '姿势', '参考图']

const JOB_KIND_LABELS = { generate: '图片生成', 'tool-generate': '对话生图', 'batch-generate': '批量生成', 'role-generate': '角色参考图', 'role-consistency': '角色一致性测试', 'asset-extract': '素材提取', 'image-review': 'AI 批量评图', task: '后台任务' }

export { API, MAX_REFS, IMAGE_WORKBENCH_TAB_ID, IMAGE_WORKBENCH_TAB_KIND, SLOT_DEFS, SLOT_ORDER, FALLBACK_MODES, MODE_ORDER, isSelectableMode, assetUseTargetOf, ASPECTS, ASPECT_LABELS, RESOLUTIONS, STYLE_GROUP_LABELS, STYLE_PRESETS, CATS, CAT_LABELS, ASSET_TYPES, LIB_ASSET_TYPES, LIB_SORT_OPTIONS, LIB_PAGE_SIZE, ASSET_SAVE_CATEGORIES, ROLE_REF_ROLE_OPTIONS, JOB_KIND_LABELS }
