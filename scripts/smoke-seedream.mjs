#!/usr/bin/env node
/**
 * 真实 Seedream 5.5 冒烟脚本。
 *
 * 默认只做本地校验；要真正发起付费请求，需要：
 *   - 配置文件 workbench/config.json 或环境变量 ARK_API_KEY 中有 Key
 *   - 运行：npm run smoke -- --probe
 *
 * 如果没有任何 Key，会打印 SKIP 并以 0 退出；加 --require-key 可以强制失败。
 */
import { loadConfig, resolveProviderConfig, resolveProviderKey, validateConfig } from '../lib/config.js'
import { getProvider } from '../lib/providers/registry.js'

async function main() {
  const args = new Set(process.argv.slice(2))
  const probe = args.has('--probe')
  const requireKey = args.has('--require-key')
  const cfg = loadConfig()
  const providerId = cfg.activeProvider || 'ark-seedream'
  const raw = cfg.providers[providerId]
  const resolved = resolveProviderKey(raw)

  if (!resolved.key) {
    const message = `SKIP: 未配置 API Key（config.json 与 ${raw.apiKeyEnv || 'ARK_API_KEY'} 都为空）`
    if (requireKey) {
      console.error(message)
      process.exit(2)
    }
    console.log(message)
    console.log('配置 Key 后可运行：npm run smoke -- --probe（会调用 Seedream 并计费）')
    return
  }

  const providerCfg = resolveProviderConfig(raw)
  const errors = validateConfig(cfg, process.env)
  if (errors.length) {
    console.error('配置校验失败：' + errors.join('；'))
    process.exit(1)
  }
  const provider = getProvider(providerId)
  if (!provider) {
    console.error('未知 Provider：' + providerId)
    process.exit(1)
  }
  const keySource = resolved.source === 'config' ? 'config.json' : (resolved.source === 'dsh-credentials' ? 'dsh-credentials' : 'environment')
  console.log(`Provider=${providerId} model=${providerCfg.model} baseUrl=${providerCfg.baseUrl} keySource=${keySource} key=${resolved.key.slice(0, 3)}…${resolved.key.slice(-4)}`)
  console.log('注意：只打印 Key 前后少量字符，不输出完整值。')
  if (!probe) {
    console.log('本地校验通过（未调用付费接口）。加 --probe 才会真实生成一张 1K 测试图。')
    return
  }
  console.log('开始真实生成测试图（1K，可能计费）…')
  const started = Date.now()
  const result = await provider.testConnection({
    providerCfg,
    defaults: cfg.defaults,
    probe: true,
  })
  console.log(result.message || (result.ok ? '成功' : '失败'))
  console.log(`耗时 ${Date.now() - started} ms；meta=${JSON.stringify(result.meta || {})}`)
  if (!result.ok) process.exit(1)
}

main().catch((e) => {
  console.error('冒烟失败：' + String(e?.message || e))
  process.exit(1)
})
