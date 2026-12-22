// 画风样张路径解析：服务端 /state 下发已安装样张列表，客户端按风格 id 拼 /file 地址。
import { styleSamplePath } from './paths.js'

function styleSamplePathOf(samples, styleId) {
  const id = String(styleId || '').trim()
  if (!id || !Array.isArray(samples)) return ''
  const hit = samples.find(function (sample) { return sample && sample.id === id })
  return hit ? styleSamplePath(id) : ''
}

export { styleSamplePathOf }
