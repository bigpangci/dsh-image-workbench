/**
 * 生图 Provider 注册表。后续新增模型只需实现相同接口并在这里注册。
 */
import * as arkSeedream from './ark-seedream.js'

const providers = new Map()

export function registerProvider(provider) {
  if (!provider || typeof provider.id !== 'string' || typeof provider.generate !== 'function') {
    throw new Error('Provider 必须包含 id 与 generate')
  }
  providers.set(provider.id, provider)
  return provider
}

registerProvider(arkSeedream)

export function getProvider(id) {
  return providers.get(id) || null
}

export function listProviders() {
  return [...providers.values()].map((p) => ({
    id: p.id,
    label: p.label,
    description: p.description || '',
    capabilities: p.capabilities || {},
    defaults: p.configDefaults ? { ...p.configDefaults, apiKey: '' } : {},
    limits: p.configLimits || {},
  }))
}
