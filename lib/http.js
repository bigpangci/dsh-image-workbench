/**
 * 同源 HTTP API：/api/image-workbench/*
 *
 * 路由由 DSH webServer 以 auth: 'required' 挂载；桌面版页面通过
 * dsh-app://app 的 IPC 转发并自动携带会话 Cookie，客户端只做相对 fetch。
 * 图片一律通过 /file 返回字节，客户端 fetch → blob URL 显示。
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'

import {
  ASPECT_LABELS, capabilitiesOf, credentialEnvNames, dedicatedAccountEnvName, dedicatedEnvName, newAccountId, newPresetId, PROVIDER_ID,
  applyConfigPatch, getConfig, getConfigLoadWarning, publicConfig, resolvePreset, updateConfig, validateConfig,
} from './config.js'
import { checkRequestAccess, resolveHostConnection } from './access.js'
import {
  bindCredentialService, clearCredential, hasCredentialService, refreshCredential, storeCredential,
} from './credentials.js'
import { importBackupZip, writeBackupZip, writeZipEntries } from './backup.js'
import { budgetState, evaluateBudget, getBudgetLoadWarning, updateBudgetSettings } from './budget.js'
import { getWorkbenchContext, setWorkbenchContext, undoWorkbenchDraft } from './context.js'
import {
  cancelDirectorRun, confirmDirectorGeneration, configureDirector, createDirectorRun, decorateDirectorJobs, getDirectorRun,
  listDirectorRuns, previewDirectorGeneration, retryDirectorReview, updateDirectorTodo,
} from './director.js'
import { getPreferences, getPreferencesLoadWarning, updatePreferences } from './preferences.js'
import { getRoleWordbank, updateRoleWordbank } from './role-wordbank.js'
import { summarizeUsage } from './usage.js'
import {
  assertPlanMatchesExpectation, cancelJob, clearFinishedJobs, composePreview, generationSnapshot, getJob, listJobs,
  planExpectation, planGeneration, publicPlanPreview, retryHistoryDownload, startBatchPlannedJob, startPlannedJob,
} from './engine.js'
import {
  countHistory, deleteHistory, findHistory, findHistoryBatch, outputAbs, queryHistory, setHistoryFavorite,
} from './history.js'
import {
  CATEGORIES, CATEGORY_LABEL, compactLibrary, deleteEntry, getEntry, imagePath, markEntryUsed, mimeOf, queryLibrary, saveEntry, scanAll, sniffImage, updateEntry,
} from './library.js'
import { cleanupMaintenance, storageStats } from './maintenance.js'
import { ensureDirs, isInside, libraryRoot, outputsRoot, storageInfo, studioRoot, workbenchRoot } from './paths.js'
import { MODE_DEFS, MODE_ORDER, SLOT_DEFS, SLOT_ORDER, STYLE_GROUPS, STYLE_PRESETS } from './prompt.js'
import { listStyleSamples, styleSampleFile } from './style-samples.js'
import { listProviders, getProvider } from './providers/registry.js'
import { saveTempRef, tempRefFile } from './refs.js'
import { updateStorageSettings } from './storage.js'
import {
  createTemplate, deleteTemplate, getTemplatesLoadWarning, listTemplates, setTemplateFavorite, updateTemplate,
} from './templates.js'
import { previewAssetExtract, startAssetExtractJob } from './asset-actions.js'
import { previewProjectBatch } from './project-batch.js'
import { applyProjectMatrix, previewProjectMatrix } from './project-matrix.js'
import {
  configureAutoOrganize, historyThumbPath, listOrganizeOps, reorganizeExistingHistory, reindexOrganizeDuplicates, saveHistoryThumbnail,
  undoLatestOrganizeForHistory, undoOrganizeJob, undoOrganizeOp,
} from './organize.js'
import { pruneInvalidProjectReferences } from './project-refs.js'
import {
  applyProjectTemplate, createProjectTemplate, deleteProjectTemplate, exportProjectTemplate,
  getProjectTemplatesLoadWarning, importProjectTemplatePayload, listProjectTemplates, updateProjectTemplate,
} from './project-templates.js'
import {
  collectProjectExportEntries, collectProjectFinalsExportEntries, importProjectZip, previewProjectExport,
  previewProjectFinalsExport, projectExportFilename, projectFinalsExportFilename,
} from './project-transfer.js'
import { assistProject, assistProjectShot, auditProjectStoryboard, suggestProjectStyle } from './project-assist.js'
import { consumeConfirmation, createConfirmation } from './confirmations.js'
import { creativeChat, promptAssistStatus, refinePrompt } from './prompt-assist.js'
import { roleAssist, roleAssistStatus } from './role-assist.js'
import { compareHistoryImages, reviewHistoryImage } from './image-review.js'
import { configureAutoReview, startReviewBatch } from './review-queue.js'
import { analyzeReference, analyzeReferenceBatch, saveReferenceAsAsset } from './reference-assist.js'
import { visionStatus } from './vision-assist.js'
import { CREATIVE_SKILLS } from './skills.js'
import { searchWorkbench } from './search.js'
import { searchSessionsForWorkbench, traceSessionForHistory } from './session-search.js'
import {
  addShotRefFromHistory, addShots, createProject, deleteProject, deleteShot, deleteShots, finalHistoryReferences, getProject, getProjectsLoadWarning, listProjects, updateProject, updateShot,
} from './projects.js'
import {
  CONSISTENCY_PROMPTS, ROLE_IMAGE_KINDS, previewRoleConsistency, previewRoleGeneration,
  startRoleConsistencyJob, startRoleGenerationJob,
} from './role-actions.js'
import {
  addRoleRef, clearRoleOutfitReference, createRole, deleteRole, getRole, getRoleVersion, importLegacyCharacters, listRoleSummaries, listRoleTrash, listRoles, recordConsistency,
  removeRoleRef, restoreRole, restoreVersionBaseline, rollbackRole, rolePromptPreview, roleRefFile, scoreConsistencyResult, setFavorite, setPrimaryRef, updateRole, updateRoleRef, updateRoleRefs,
} from './roles.js'

export const API_PREFIX = '/api/image-workbench'
const MAX_BODY = 80 * 1024 * 1024
const MAX_IMPORT_BODY = 256 * 1024 * 1024
const VERSION = '0.40.0'

function sendJson(res, status, body) {
  const bytes = Buffer.from(JSON.stringify(body), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(bytes.length),
    'cache-control': 'no-store',
  })
  res.end(bytes)
}

function sendImage(req, res, file) {
  let st
  try { st = statSync(file) } catch {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ error: '图片不存在' }))
    return
  }
  if (!st.isFile()) {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ error: '图片不存在' }))
    return
  }
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`
  const headers = {
    'content-type': mimeOf(file),
    'content-length': String(st.size),
    'cache-control': 'private, max-age=3600',
    etag,
    'last-modified': new Date(st.mtimeMs).toUTCString(),
  }
  const inm = req && req.headers ? String(req.headers['if-none-match'] || '') : ''
  if (inm && inm.split(',').map((s) => s.trim()).includes(etag)) {
    res.writeHead(304, {
      etag,
      'last-modified': headers['last-modified'],
      'cache-control': headers['cache-control'],
    })
    res.end()
    return
  }
  res.writeHead(200, headers)
  const stream = createReadStream(file)
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    try { res.destroy() } catch { /* ignore */ }
  })
  stream.pipe(res)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        req.destroy()
        reject(Object.assign(new Error('请求体过大（单次请求请控制在 80MB 内）'), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text.trim() === '' ? {} : JSON.parse(text))
      } catch (error) {
        reject(Object.assign(new Error(`请求体不是合法 JSON：${error.message}`), { status: 400 }))
      }
    })
    req.on('error', reject)
  })
}

function bad(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function clone(v) { return JSON.parse(JSON.stringify(v)) }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function retryBodyOfRecord(record, override = {}) {
  if (Array.isArray(record.refs) && record.refs.length > 0 && !Array.isArray(record.requestRefs)) {
    throw bad('旧历史记录没有保存参考图来源，请用「复用参数」重新选择参考图', 409)
  }
  const ov = override && typeof override === 'object' ? override : {}
  const overridePrompt = typeof ov.prompt === 'string' ? ov.prompt.trim().slice(0, 4000) : ''
  const overrideRequirement = typeof ov.requirement === 'string' ? ov.requirement.trim().slice(0, 2000) : undefined
  const project = record.projectId ? getProject(record.projectId) : null
  const shot = project && record.shotId ? project.shots.find((item) => item.id === record.shotId) : null
  return {
    mode: record.mode || 'free',
    prompt: overridePrompt || record.prompt || '',
    requirement: overrideRequirement !== undefined ? overrideRequirement
      : (Object.hasOwn(record, 'requestRequirement') ? record.requestRequirement : record.requirement),
    ...(typeof record.compact === 'boolean' ? { compact: record.compact } : {}),
    ...(Number(record.maxChars) > 0 ? { promptMaxChars: record.maxChars } : {}),
    style: record.style || '',
    projectId: record.projectId || '',
    shotId: shot ? shot.id : '',
    aspect: record.aspect,
    resolution: record.resolution,
    outputFormat: record.outputFormat,
    background: record.background,
    watermark: record.watermark,
    presetId: typeof ov.presetId === 'string' && ov.presetId ? ov.presetId : (record.presetId || ''),
    refs: Array.isArray(record.requestRefs) ? record.requestRefs : [],
    ...(Array.isArray(record.roleOverrides) && record.roleOverrides.length ? { roleOverrides: record.roleOverrides } : {}),
    count: 1,
    parentHistoryId: record.id,
    parentImageIndex: 0,
  }
}

function confirmationPayload(reqBody, kind) {
  return consumeConfirmation(reqBody && reqBody.confirmToken, kind)
}

function sessionIdOfBody(body) {
  return String((body && (body.sessionId || body.session)) || '').slice(0, 160)
}

function budgetForPlans(plans, body = {}) {
  return evaluateBudget({
    plans: Array.isArray(plans) ? plans : [plans],
    sessionId: sessionIdOfBody(body),
    projectId: String((body && body.projectId) || ''),
  })
}

function assertBudgetAllowed(budget, body = {}) {
  if (!budget) return
  if (budget.blocked) {
    const err = bad(budget.message || '已超过预算上限，已阻止提交', 409)
    err.budget = budget
    throw err
  }
  if (budget.requiresConfirmation && !(body && body.budgetOverride === true)) {
    const err = bad(`${budget.message || '本次预计超出预算'}；需要明确确认超出预算后才可提交`, 409)
    err.budget = budget
    throw err
  }
}

function requestRefKey(ref) {
  const r = ref && typeof ref === 'object' ? ref : {}
  return [r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '', r.historyId || '', r.index || 0, r.roleId || '', r.refId || ''].join('|')
}

function projectRefValidators() {
  return {
    roleExists: (id) => !!getRole(String(id || '')),
    libraryExists: (category, id) => !!getEntry(String(category || ''), String(id || '')),
    uploadExists: (id) => {
      try { return !!tempRefFile(String(id || '')) } catch { return false }
    },
    historyExists: (id) => !!findHistory(String(id || '')),
  }
}

/** 把工作台生成计划里的轻量参考图引用写回分镜镜头（只留引用，不保存 base64）。 */
function persistShotRefsFromPlan(plan) {
  if (!plan || !plan.projectId || !plan.shotId || !Array.isArray(plan.requestRefs)) return
  try {
    const project = getProject(plan.projectId)
    const shot = project && Array.isArray(project.shots) ? project.shots.find((item) => item && item.id === plan.shotId) : null
    const characterMode = String(plan.mode || (shot && shot.mode) || '') === 'character'
    const fixed = new Set((project && Array.isArray(project.refs) ? project.refs : []).map(requestRefKey))
    const own = plan.requestRefs.filter((ref) => {
      if (!ref || ref.auto === true || fixed.has(requestRefKey(ref))) return false
      if (characterMode && ref.type === 'role') return false
      return true
    })
    updateShot(plan.projectId, plan.shotId, { refs: own })
  } catch {
    // 镜头可能已删除或参考图失效：不阻塞当前生成请求
  }
}

function providerDescriptor(id) {
  const p = getProvider(id)
  if (!p) return null
  return {
    id: p.id,
    label: p.label,
    description: p.description || '',
    capabilities: capabilitiesOf(p, null, { model: p.configDefaults?.model, modelProfile: p.configDefaults?.modelProfile }),
    defaults: p.configDefaults ? { ...p.configDefaults, apiKey: '' } : {},
    limits: p.configLimits || {},
    pricing: p.pricing || null,
    profiles: Array.isArray(p.modelProfiles) ? p.modelProfiles : null,
  }
}

function providerDescriptors() {
  return listProviders().map((p) => providerDescriptor(p.id)).filter(Boolean)
}

function readRawBody(req, maxBytes = MAX_IMPORT_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
        req.destroy()
        reject(Object.assign(new Error(`请求体过大（上限 ${Math.round(maxBytes / 1024 / 1024)}MB）`), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

async function statePayload(ctx) {
  const cfg = getConfig()
  // 先触发项目 / 模板缓存读取，确保损坏文件 warning 在 /state 中可见。
  listProjects()
  listTemplates()
  listProjectTemplates()
  const lib = scanAll()
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, (lib[c] || []).length]))
  const active = resolvePreset(cfg, '')
  const provider = active.provider
  const caps = active.caps
  const [roleAssist, visionAssist] = await Promise.all([roleAssistStatus(ctx), visionStatus(ctx)])
  return {
    version: VERSION,
    config: publicConfig(cfg),
    configWarning: getConfigLoadWarning(),
    projectsWarning: getProjectsLoadWarning(),
    templatesWarning: getTemplatesLoadWarning(),
    projectTemplatesWarning: getProjectTemplatesLoadWarning(),
    preferences: getPreferences(),
    preferencesWarning: getPreferencesLoadWarning(),
    budget: budgetState({}),
    budgetWarning: getBudgetLoadWarning(),
    presetId: active.presetId,
    presetName: active.presetName,
    providerId: active.providerId,
    providers: providerDescriptors(),
    options: {
      resolutions: caps.resolutions,
      aspects: caps.aspects,
      aspectLabels: ASPECT_LABELS,
      outputFormats: caps.outputFormats,
      backgrounds: caps.backgrounds,
      supportsTransparent: caps.supportsTransparent,
      maxRefs: caps.maxRefs,
      maxImagesPerRequest: caps.maxImagesPerRequest,
      modes: MODE_ORDER.map((id) => ({
        id,
        ...MODE_DEFS[id],
      })),
      slots: SLOT_DEFS,
      slotOrder: SLOT_ORDER,
      styles: STYLE_PRESETS,
      styleGroups: STYLE_GROUPS,
      styleSamples: listStyleSamples(),
      rolePrompts: {
        assets: Object.fromEntries(Object.entries(ROLE_IMAGE_KINDS).map(([kind, spec]) => [kind, {
          kind,
          label: spec.label,
          refRole: spec.refRole,
          aspect: spec.aspect,
          resolution: spec.resolution,
          prompt: spec.prompt,
        }])),
        consistency: CONSISTENCY_PROMPTS.slice(),
      },
      categories: CATEGORIES,
      categoryLabels: CATEGORY_LABEL,
      promptAssist: promptAssistStatus(ctx),
      roleAssist,
      visionAssist,
      creativeSkills: CREATIVE_SKILLS.map((s) => ({ name: s.name, description: s.description })),
    },
    counts,
    paths: { studioRoot: studioRoot(), libraryRoot: libraryRoot(), outputsRoot: outputsRoot(), workbenchRoot: workbenchRoot() },
    historyCount: countHistory(),
  }
}

/** 用当前保存配置和可选 patch 生成临时配置（不落盘，Key 为空时保留旧值）。 */
function temporaryConfig(patch) {
  if (!patch || typeof patch !== 'object') return getConfig()
  return applyConfigPatch(getConfig(), patch)
}

function requestAbortGuard(res) {
  const controller = new AbortController()
  const onClose = function () {
    if (!res.writableEnded) {
      try { controller.abort() } catch { /* ignore */ }
    }
  }
  res.on('close', onClose)
  return {
    signal: controller.signal,
    dispose: function () {
      try { res.removeListener('close', onClose) } catch { /* ignore */ }
    },
  }
}

export function createHandler(ctx = {}) {
  bindCredentialService(ctx)
  configureAutoReview(ctx)
  configureAutoOrganize(ctx)
  configureDirector(ctx)
  async function hydrate(envName) {
    try {
      await refreshCredential(envName)
    } catch { /* 凭据服务暂不可用：按未配置处理，不阻塞配置页 */ }
  }
  async function hydrateAll(cfg = getConfig()) {
    for (const envName of credentialEnvNames(cfg)) await hydrate(envName)
  }
  return async function handler(req, res) {
    ensureDirs()
    const url = new URL(req.url ?? '/', 'http://localhost')
    const route = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) || '/' : url.pathname
    const q = url.searchParams
    const m = req.method || 'GET'
    try {
      const denied = checkRequestAccess(req, {
        route,
        method: m,
        remoteAccess: getConfig().remoteAccess,
        resolveConnection: () => resolveHostConnection(ctx),
      })
      if (denied) return sendJson(res, denied.status, { error: denied.message })

      if (route === '/state' && m === 'GET') {
        await hydrateAll()
        return sendJson(res, 200, await statePayload(ctx))
      }

      if (route === '/config' && m === 'GET') {
        const cfg = getConfig()
        await hydrateAll(cfg)
        return sendJson(res, 200, {
          config: publicConfig(cfg),
          configWarning: getConfigLoadWarning(),
          providers: providerDescriptors(),
        })
      }
      if (route === '/storage' && m === 'GET') {
        return sendJson(res, 200, { storage: storageInfo(), stats: await storageStats() })
      }
      if (route === '/storage' && m === 'POST') {
        const body = await readBody(req)
        const result = updateStorageSettings(body)
        return sendJson(res, 200, { ...result, stats: await storageStats() })
      }
      if (route === '/maintenance' && m === 'GET') {
        return sendJson(res, 200, { stats: await storageStats() })
      }
      if (route === '/maintenance/cleanup' && m === 'POST') {
        const body = await readBody(req)
        const result = cleanupMaintenance({
          mode: body.mode,
          days: body.days,
          historyDays: body.historyDays,
          tasksDays: body.tasksDays,
          historyKeepFavorites: body.historyKeepFavorites,
        })
        return sendJson(res, 200, { ...result, stats: await storageStats() })
      }
      if (route === '/backup/export' && m === 'GET') {
        const full = q.get('full') === '1' || q.get('full') === 'true'
        await writeBackupZip(res, { version: VERSION, full })
        return
      }
      if (route === '/backup/import' && m === 'POST') {
        const raw = await readRawBody(req)
        const result = importBackupZip(raw)
        await hydrateAll()
        return sendJson(res, 200, {
          ...result,
          config: publicConfig(getConfig()),
          providers: providerDescriptors(),
          stats: await storageStats(),
        })
      }
      if (route === '/config' && m === 'POST') {
        const body = await readBody(req)
        let patch = body
        if (hasCredentialService()) {
          const current = getConfig()
          patch = clone(body)
          if (Array.isArray(patch.accounts)) {
            const currentById = new Map((current.accounts || []).map((a) => [a.id, a]))
            for (const input of patch.accounts) {
              if (!isObj(input)) continue
              if (typeof input.id !== 'string' || !input.id.trim()) input.id = newAccountId()
              const existing = currentById.get(input.id) || null
              const providerId = typeof input.providerId === 'string' && input.providerId ? input.providerId : (existing?.providerId || PROVIDER_ID)
              const newKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
              const clear = input.clearKey === true
              const inputEnv = typeof input.apiKeyEnv === 'string' ? input.apiKeyEnv.trim() : ''
              let refName = inputEnv || (existing && typeof existing.apiKeyEnv === 'string' ? existing.apiKeyEnv.trim() : '')
              if (clear) {
                if (refName) await clearCredential(refName)
                input.clearKey = true
                input.apiKey = ''
              } else if (newKey !== '') {
                if (!refName) refName = dedicatedAccountEnvName(input.id)
                await storeCredential(refName, newKey)
                input.apiKey = ''
                input.apiKeyEnv = refName
              } else {
                input.apiKey = ''
              }
              if (!input.providerId) input.providerId = providerId
            }
          }
          if (Array.isArray(patch.presets)) {
            const currentById = new Map((current.presets || []).map((p) => [p.id, p]))
            for (const input of patch.presets) {
              if (!isObj(input)) continue
              if (typeof input.accountId === 'string' && input.accountId) continue
              if (typeof input.id !== 'string' || !input.id.trim()) input.id = newPresetId()
              const existing = currentById.get(input.id) || null
              const providerId = typeof input.providerId === 'string' && input.providerId ? input.providerId : (existing?.providerId || PROVIDER_ID)
              const newKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
              const clear = input.clearKey === true
              const inputEnv = typeof input.apiKeyEnv === 'string' ? input.apiKeyEnv.trim() : ''
              let refName = inputEnv || (existing && typeof existing.apiKeyEnv === 'string' ? existing.apiKeyEnv.trim() : '')
              if (clear) {
                if (refName) await clearCredential(refName)
                input.clearKey = true
                input.apiKey = ''
              } else if (newKey !== '') {
                if (!refName) refName = dedicatedEnvName(input.id)
                await storeCredential(refName, newKey)
                input.apiKey = ''
                input.apiKeyEnv = refName
              } else {
                input.apiKey = ''
              }
              if (!input.providerId) input.providerId = providerId
            }
          }
        }
        const cfg = updateConfig(patch)
        await hydrateAll(cfg)
        return sendJson(res, 200, { ok: true, config: publicConfig(cfg), providers: providerDescriptors() })
      }
      if (route === '/config/test' && m === 'POST') {
        const body = await readBody(req)
        let temp = getConfig()
        let targetId = ''
        if (isObj(body.preset)) {
          const input = clone(body.preset)
          if (typeof input.id !== 'string' || !input.id.trim()) input.id = newPresetId()
          targetId = input.id
          temp = applyConfigPatch(getConfig(), {
            presets: [input],
            activePresetId: targetId,
            ...(isObj(body.defaults) ? { defaults: body.defaults } : {}),
          })
        } else if (typeof body.presetId === 'string' && body.presetId.trim()) {
          targetId = body.presetId.trim()
        } else if (isObj(body.patch)) {
          temp = temporaryConfig(body.patch)
          targetId = temp.activePresetId
        }
        await hydrateAll(temp)
        const errors = validateConfig(temp, process.env, targetId || '')
        if (errors.length) return sendJson(res, 200, { ok: false, kind: 'validate', errors, message: errors.join('；') })
        let resolved
        try { resolved = resolvePreset(temp, targetId || '') } catch (e) { return sendJson(res, 200, { ok: false, message: String(e?.message || e) }) }
        const provider = resolved.provider
        if (typeof provider.testConnection !== 'function') {
          return sendJson(res, 200, { ok: true, kind: 'validate', message: '配置格式有效（该 Provider 不提供连接测试）' })
        }
        try {
          const result = await provider.testConnection({
            providerCfg: resolved.providerCfg,
            defaults: temp.defaults,
            probe: body.probe === true,
          })
          return sendJson(res, 200, result)
        } catch (e) {
          return sendJson(res, 200, { ok: false, kind: body.probe === true ? 'probe' : 'validate', message: String(e?.message || e) })
        }
      }

      if (route === '/library' && m === 'GET') {
        const summaryMode = q.get('summary') === '1' || q.has('query') || q.has('category') || q.has('limit') || q.has('offset')
        if (summaryMode) {
          const page = queryLibrary({
            query: q.get('query') || '',
            category: q.get('category') || '',
            tag: q.get('tag') || '',
            favorite: q.get('favorite') === '1' || q.get('favorite') === 'true',
            sort: q.get('sort') || 'name',
            limit: Math.min(500, Math.max(1, Number(q.get('limit') || 120) | 0)),
            offset: Math.max(0, Number(q.get('offset') || 0) | 0),
          })
          return sendJson(res, 200, {
            categories: CATEGORIES,
            labels: CATEGORY_LABEL,
            ...page,
          })
        }
        return sendJson(res, 200, {
          categories: CATEGORIES,
          labels: CATEGORY_LABEL,
          entries: compactLibrary(),
        })
      }
      if (route === '/library/save' && m === 'POST') {
        const body = await readBody(req)
        const entry = saveEntry({
          category: body.category,
          name: body.name,
          tags: body.tags,
          description: body.description,
          assetType: body.assetType,
          images: body.images,
          pieces: body.pieces,
        })
        return sendJson(res, 200, { ok: true, entry, entries: compactLibrary() })
      }
      if (route === '/library/extract/preview' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const options = {
          name: body.name,
          tags: body.tags,
          description: body.description,
          background: body.background,
          sourceName: body.sourceName,
          method: body.method,
          maxImages: body.maxImages,
          presetId: body.presetId,
        }
        const previewInput = {
          dataUrl: body.dataUrl,
          type: body.assetType ?? body.type,
          ...options,
        }
        const result = previewAssetExtract(previewInput)
        const budget = budgetForPlans([result.prep.plan], { sessionId: sessionIdOfBody(body) })
        const confirmToken = createConfirmation('asset-extract', {
          recipe: result.recipe,
          options,
          expected: planExpectation(result.prep.plan),
        })
        return sendJson(res, 200, { ok: true, confirmToken, preview: result.preview, budget })
      }
      if (route === '/library/extract' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const confirmed = confirmationPayload(body, 'asset-extract')
        const result = previewAssetExtract(confirmed.recipe)
        assertPlanMatchesExpectation(result.prep.plan, confirmed.expected)
        const sessionId = String(body.sessionId || '')
        const budget = budgetForPlans([result.prep.plan], { sessionId })
        assertBudgetAllowed(budget, body)
        const started = startAssetExtractJob(confirmed.options, { prepared: result.prep, sessionId, budgetOverride: body.budgetOverride === true })
        return sendJson(res, 200, { ok: true, ...started, prompt: result.prep.plan.apiPrompt, budget })
      }
      const libUseRoute = /^\/library\/([^/]+)\/([^/]+)\/use$/.exec(route)
      if (libUseRoute && m === 'POST') {
        const entry = markEntryUsed(decodeURIComponent(libUseRoute[1]), decodeURIComponent(libUseRoute[2]))
        return sendJson(res, 200, { ok: true, entry })
      }
      const libItemRoute = /^\/library\/([^/]+)\/([^/]+)$/.exec(route)
      if (libItemRoute && m === 'GET') {
        const entry = getEntry(decodeURIComponent(libItemRoute[1]), decodeURIComponent(libItemRoute[2]))
        if (!entry) throw bad('素材不存在', 404)
        return sendJson(res, 200, { ok: true, entry })
      }
      if (libItemRoute && m === 'PUT') {
        const body = await readBody(req)
        const entry = updateEntry(decodeURIComponent(libItemRoute[1]), decodeURIComponent(libItemRoute[2]), body)
        return sendJson(res, 200, { ok: true, entry, entries: compactLibrary() })
      }
      if (libItemRoute && m === 'DELETE') {
        const result = deleteEntry(decodeURIComponent(libItemRoute[1]), decodeURIComponent(libItemRoute[2]))
        let rolesUpdated = 0
        if (result.category === 'outfits') {
          try { rolesUpdated = clearRoleOutfitReference(result.id).updated } catch { /* 尽力清理角色服饰引用 */ }
        }
        return sendJson(res, 200, { ...result, rolesUpdated, entries: compactLibrary() })
      }

      if (route === '/file' && m === 'GET') {
        if (q.get('style')) {
          const abs = styleSampleFile(q.get('style') || '')
          if (!abs || !existsSync(abs)) throw bad('风格样张不存在', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('thumb')) {
          const hid = q.get('thumb') || ''
          const thumb = historyThumbPath(hid)
          if (thumb) return sendImage(req, res, thumb)
          const record = findHistory(hid)
          const rel = record && Array.isArray(record.files) ? record.files[0] : ''
          const abs = rel ? outputAbs(rel) : null
          if (!abs || !existsSync(abs) || !isInside(outputsRoot(), abs)) throw bad('图片不存在', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('role')) {
          const abs = roleRefFile(q.get('role') || '', q.get('ref') || '')
          if (!abs || !existsSync(abs)) throw bad('角色参考图不存在', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('h')) {
          const record = findHistory(q.get('h'))
          const i = Math.max(0, Number(q.get('i') || 0) | 0)
          const rel = record?.files?.[i]
          const abs = rel ? outputAbs(rel) : null
          if (!abs || !existsSync(abs) || !isInside(outputsRoot(), abs)) throw bad('图片不存在', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('tmp')) {
          const abs = tempRefFile(q.get('tmp'))
          if (!abs || !existsSync(abs)) throw bad('临时参考图不存在或已过期', 404)
          return sendImage(req, res, abs)
        }
        if (q.get('lib') || q.get('c')) {
          const category = q.get('lib') || q.get('c')
          if (!CATEGORIES.includes(category)) throw bad('未知的库', 400)
          const abs = imagePath(category, q.get('id') || '', q.get('f') || '')
          if (!abs || !existsSync(abs)) throw bad('图片不存在', 404)
          return sendImage(req, res, abs)
        }
        throw bad('缺少图片参数', 400)
      }

      if (route === '/upload-ref' && m === 'POST') {
        const body = await readBody(req)
        const saved = saveTempRef({ name: body.name, dataUrl: body.dataUrl })
        return sendJson(res, 200, { ok: true, ref: saved })
      }

      if (route === '/context' && m === 'GET') {
        const sessionId = q.get('session') || q.get('sessionId') || ''
        return sendJson(res, 200, { ok: true, sessionId, context: getWorkbenchContext(sessionId) })
      }
      if (route === '/context' && m === 'POST') {
        const body = await readBody(req)
        const sessionId = String((body && (body.sessionId || body.session)) || q.get('sessionId') || '')
        const next = setWorkbenchContext(body && body.context ? body.context : body, sessionId)
        return sendJson(res, 200, { ok: true, sessionId, context: next })
      }
      if (route === '/context/undo' && m === 'POST') {
        const body = await readBody(req)
        const sessionId = String((body && (body.sessionId || body.session)) || q.get('sessionId') || '')
        const context = undoWorkbenchDraft(sessionId)
        return sendJson(res, 200, { ok: true, sessionId, context })
      }
      if (route === '/preferences' && m === 'GET') {
        return sendJson(res, 200, { ok: true, preferences: getPreferences(), warning: getPreferencesLoadWarning() })
      }
      if (route === '/preferences' && m === 'PUT') {
        const body = await readBody(req)
        const preferences = updatePreferences(body && typeof body === 'object' ? body : {})
        return sendJson(res, 200, { ok: true, preferences })
      }
      if (route === '/role-wordbank' && m === 'GET') {
        return sendJson(res, 200, getRoleWordbank())
      }
      if (route === '/role-wordbank' && m === 'PUT') {
        const body = await readBody(req)
        return sendJson(res, 200, updateRoleWordbank(body && typeof body === 'object' ? body : {}))
      }
      if (route === '/budget' && m === 'GET') {
        return sendJson(res, 200, budgetState({
          sessionId: q.get('sessionId') || q.get('session') || '',
          projectId: q.get('projectId') || '',
          presetId: q.get('presetId') || '',
        }))
      }
      if (route === '/usage' && m === 'GET') {
        const days = q.get('days')
        return sendJson(res, 200, summarizeUsage({ days: days === null || days === '' ? undefined : Number(days) }))
      }
      if (route === '/budget' && m === 'PUT') {
        const body = await readBody(req)
        const settings = updateBudgetSettings(body && body.settings ? body.settings : body)
        return sendJson(res, 200, {
          ...budgetState({
            sessionId: sessionIdOfBody(body),
            projectId: String((body && body.projectId) || ''),
            presetId: String((body && body.presetId) || ''),
          }),
          settings,
        })
      }
      if (route === '/sessions/search' && (m === 'GET' || m === 'POST')) {
        const body = m === 'POST' ? await readBody(req) : {}
        const result = await searchSessionsForWorkbench(ctx, {
          query: m === 'POST' ? body.query : (q.get('q') || q.get('query') || ''),
          sessionId: m === 'POST' ? sessionIdOfBody(body) : (q.get('sessionId') || q.get('session') || ''),
          limit: m === 'POST' ? body.limit : q.get('limit'),
        })
        if (!result.ok && result.status === 400) throw bad(result.error || '搜索参数不合法', 400)
        return sendJson(res, 200, result)
      }
      if (route === '/sessions/trace' && (m === 'GET' || m === 'POST')) {
        const body = m === 'POST' ? await readBody(req) : {}
        const result = await traceSessionForHistory(ctx, {
          historyId: m === 'POST' ? body.historyId : (q.get('historyId') || ''),
        })
        if (!result.ok && result.status) throw bad(result.error || '读取会话失败', result.status)
        return sendJson(res, 200, result)
      }
      if (route === '/search' && (m === 'GET' || m === 'POST')) {
        const body = m === 'POST' ? await readBody(req) : {}
        const rawTypes = m === 'POST'
          ? (Array.isArray(body.types) ? body.types : (typeof body.type === 'string' ? body.type.split(',') : []))
          : String(q.get('type') || q.get('types') || '').split(',')
        const result = searchWorkbench({
          query: m === 'POST' ? body.query : (q.get('q') || q.get('query') || ''),
          types: rawTypes.map((x) => String(x).trim()).filter(Boolean),
          limit: m === 'POST' ? body.limit : q.get('limit'),
          sessionId: m === 'POST' ? sessionIdOfBody(body) : (q.get('sessionId') || q.get('session') || ''),
          projectId: m === 'POST' ? body.projectId : (q.get('projectId') || ''),
        })
        return sendJson(res, 200, result)
      }
      if (route === '/compose' && m === 'POST') {
        const body = await readBody(req)
        const result = composePreview(body)
        return sendJson(res, 200, result)
      }

      if (route === '/prompt/assist' && m === 'POST') {
        const body = await readBody(req)
        const guard = requestAbortGuard(res)
        try {
          const result = await refinePrompt(ctx, body, { signal: guard.signal })
          return sendJson(res, 200, result)
        } finally {
          guard.dispose()
        }
      }
      if (route === '/creative/chat' && m === 'POST') {
        const body = await readBody(req)
        const guard = requestAbortGuard(res)
        try {
          const result = await creativeChat(ctx, body, { signal: guard.signal })
          return sendJson(res, 200, result)
        } finally {
          guard.dispose()
        }
      }

      if (route === '/workbench/generate/preview' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const plan = planGeneration(body)
        persistShotRefsFromPlan(plan)
        const budget = budgetForPlans([plan], { sessionId: sessionIdOfBody(body), projectId: plan.projectId || body.projectId || '' })
        const confirmToken = createConfirmation('workbench-generate', {
          snapshot: generationSnapshot(plan, body),
          expected: planExpectation(plan),
        })
        const preview = publicPlanPreview(plan)
        return sendJson(res, 200, { ok: true, confirmToken, preview, cost: preview.cost, budget })
      }
      if (route === '/workbench/generate' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const confirmed = confirmationPayload(body, 'workbench-generate')
        const plan = planGeneration(confirmed.snapshot)
        assertPlanMatchesExpectation(plan, confirmed.expected)
        const sessionId = String(body.sessionId || body.session || '')
        const budget = budgetForPlans([plan], { sessionId, projectId: plan.projectId || '' })
        assertBudgetAllowed(budget, body)
        persistShotRefsFromPlan(plan)
        const jobId = startPlannedJob(plan, { sessionId, budgetOverride: body.budgetOverride === true })
        return sendJson(res, 200, { ok: true, jobId, sessionId, prompt: plan.apiPrompt, budget })
      }
      if (route === '/jobs' && m === 'GET') {
        const limit = Math.min(200, Math.max(1, Number(q.get('limit') || 50) | 0))
        let jobs = listJobs(limit, q.get('compact') === '1' || q.get('compact') === 'true' ? { compact: true } : {})
        try { jobs = decorateDirectorJobs(jobs) } catch { /* 导演摘要失败不影响任务列表 */ }
        return sendJson(res, 200, { jobs })
      }
      if (route === '/job' && m === 'GET') {
        const job = getJob(q.get('id') || '')
        if (!job) throw bad('任务不存在（可能已过期）', 404)
        return sendJson(res, 200, job)
      }
      if (route === '/job/cancel' && m === 'POST') {
        const body = await readBody(req)
        const ok = cancelJob(String(body.id || ''))
        return sendJson(res, 200, { ok })
      }
      if (route === '/jobs/clear' && m === 'POST') {
        const result = clearFinishedJobs()
        return sendJson(res, 200, result)
      }

      if (route === '/history' && m === 'GET') {
        const idsParam = q.get('ids') || ''
        if (idsParam) {
          const ids = [...new Set(String(idsParam).split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 100)
          const items = findHistoryBatch(ids)
          return sendJson(res, 200, { ok: true, items, total: items.length })
        }
        const limit = Math.min(200, Math.max(1, Number(q.get('limit') || 40) | 0))
        const offset = Math.max(0, Number(q.get('offset') || 0) | 0)
        const favorite = q.get('favorite') === '1' || q.get('favorite') === 'true'
        const filter = {
          query: q.get('query') || '',
          favorite,
          status: q.get('status') || '',
        }
        const page = queryHistory({ limit, offset, filter })
        return sendJson(res, 200, {
          items: page.items,
          total: page.total,
          limit,
          offset,
          query: filter.query,
          favorite,
          status: filter.status,
        })
      }
      if (route === '/history/compare' && m === 'POST') {
        const body = await readBody(req)
        const result = await compareHistoryImages(ctx, {
          aId: body.aId || body.aHistoryId || body.historyA,
          bId: body.bId || body.bHistoryId || body.historyB,
          projectId: body.projectId,
          focus: body.focus,
        })
        return sendJson(res, 200, result)
      }
      if (route === '/history/review/batch' && m === 'POST') {
        const body = await readBody(req)
        const result = startReviewBatch(ctx, {
          historyIds: body.historyIds || body.ids,
          roleId: body.roleId,
          projectId: body.projectId,
          focus: body.focus,
          force: body.force === true,
        })
        return sendJson(res, 200, { ok: true, ...result })
      }
      const historyReviewRoute = /^\/history\/([^/]+)\/review$/.exec(route)
      if (historyReviewRoute && m === 'POST') {
        const body = await readBody(req)
        const result = await reviewHistoryImage(ctx, {
          historyId: decodeURIComponent(historyReviewRoute[1]),
          roleId: body.roleId,
          projectId: body.projectId,
          focus: body.focus,
          index: body.index,
        })
        return sendJson(res, 200, result)
      }
      const historyRetryPreviewRoute = /^\/history\/([^/]+)\/retry\/preview$/.exec(route)
      if (historyRetryPreviewRoute && m === 'POST') {
        const historyId = decodeURIComponent(historyRetryPreviewRoute[1])
        const record = findHistory(historyId)
        if (!record) throw bad('历史记录不存在', 404)
        const body = await readBody(req)
        await hydrateAll()
        const retryBody = retryBodyOfRecord(record, body)
        const plan = planGeneration(retryBody)
        const budget = budgetForPlans([plan], { sessionId: sessionIdOfBody(body), projectId: plan.projectId || '' })
        const confirmToken = createConfirmation('history-retry', {
          snapshot: generationSnapshot(plan, retryBody),
          sourceId: historyId,
          expected: planExpectation(plan),
        })
        return sendJson(res, 200, {
          ok: true,
          confirmToken,
          sourceId: historyId,
          suggestionApplied: typeof body.prompt === 'string' && body.prompt.trim() !== '',
          preview: { ...publicPlanPreview(plan), sourceId: historyId, sourcePrompt: record.prompt || '' },
          budget,
        })
      }
      const historyRegeneratePreviewRoute = /^\/history\/([^/]+)\/regenerate\/preview$/.exec(route)
      if (historyRegeneratePreviewRoute && m === 'POST') {
        const historyId = decodeURIComponent(historyRegeneratePreviewRoute[1])
        const record = findHistory(historyId)
        if (!record) throw bad('历史记录不存在', 404)
        if (record.status !== 'done') throw bad('只有已完成的生成记录可以重新生成；失败记录请使用「重试」', 409)
        const body = await readBody(req)
        await hydrateAll()
        const overridePresetId = typeof body.presetId === 'string' ? body.presetId : ''
        const retryBody = retryBodyOfRecord(record, overridePresetId ? { presetId: overridePresetId } : {})
        const plan = planGeneration(retryBody)
        const budget = budgetForPlans([plan], { sessionId: sessionIdOfBody(body), projectId: plan.projectId || '' })
        const confirmToken = createConfirmation('job-item-retry', {
          snapshot: generationSnapshot(plan, retryBody),
          sourceId: historyId,
          expected: planExpectation(plan),
        })
        return sendJson(res, 200, {
          ok: true,
          confirmToken,
          sourceId: historyId,
          preview: { ...publicPlanPreview(plan), sourceId: historyId, sourcePrompt: record.prompt || '' },
          budget,
        })
      }
      const historyRegenerateRoute = /^\/history\/([^/]+)\/regenerate$/.exec(route)
      if (historyRegenerateRoute && m === 'POST') {
        const historyId = decodeURIComponent(historyRegenerateRoute[1])
        const body = await readBody(req)
        const record = findHistory(historyId)
        if (!record) throw bad('来源历史记录不存在，请重新操作', 409)
        if (record.status !== 'done') throw bad('只有已完成的生成记录可以重新生成；失败记录请使用「重试」', 409)
        await hydrateAll()
        const confirmed = confirmationPayload(body, 'job-item-retry')
        if (confirmed.sourceId !== historyId) throw bad('重新生成确认信息与当前记录不匹配，请重新操作', 409)
        const plan = planGeneration(confirmed.snapshot)
        assertPlanMatchesExpectation(plan, confirmed.expected)
        const sessionId = String(body.sessionId || body.session || '')
        const budget = budgetForPlans([plan], { sessionId, projectId: plan.projectId || '' })
        assertBudgetAllowed(budget, body)
        const jobId = startPlannedJob(plan, { sessionId })
        return sendJson(res, 200, { ok: true, jobId, sessionId, sourceId: historyId, prompt: plan.apiPrompt, budget })
      }
      const historyDownloadRetryRoute = /^\/history\/([^/]+)\/download-retry$/.exec(route)
      if (historyDownloadRetryRoute && m === 'POST') {
        const historyId = decodeURIComponent(historyDownloadRetryRoute[1])
        await hydrateAll()
        const result = await retryHistoryDownload(historyId)
        return sendJson(res, 200, { ok: true, record: result.record, alreadyDone: result.alreadyDone === true })
      }
      const historyItemRoute = /^\/history\/([^/]+)(?:\/(favorite|retry|library|thumb|undo-organize))?$/.exec(route)
      if (historyItemRoute) {
        const historyId = decodeURIComponent(historyItemRoute[1])
        if (historyItemRoute[2] === 'thumb' && m === 'POST') {
          const body = await readBody(req)
          const result = await saveHistoryThumbnail(historyId, body)
          return sendJson(res, 200, result)
        }
        if (historyItemRoute[2] === 'undo-organize' && m === 'POST') {
          const result = undoLatestOrganizeForHistory(historyId)
          return sendJson(res, 200, result)
        }
        if (historyItemRoute[2] === 'library' && m === 'POST') {
          const record = findHistory(historyId)
          if (!record) throw bad('历史记录不存在', 404)
          const rel = Array.isArray(record.files) ? record.files[0] : ''
          const abs = rel ? outputAbs(rel) : null
          if (!abs || !existsSync(abs)) throw bad('该历史记录没有可保存的图片', 404)
          const buf = readFileSync(abs)
          const ext = sniffImage(buf)
          if (!ext) throw bad('图片格式不支持', 400)
          const body = await readBody(req)
          const dataUrl = `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
          const source = { historyId: record.id, projectId: record.projectId || '', shotId: record.shotId || '' }
          if (source.projectId) {
            const project = getProject(source.projectId)
            if (project) {
              source.projectName = project.name || ''
              const shot = Array.isArray(project.shots) ? project.shots.find((item) => item && item.id === source.shotId) : null
              if (shot) source.shotTitle = shot.title || ''
            }
          }
          const entry = saveEntry({
            category: body.category,
            name: String(body.name || '').trim() || (String(record.prompt || '').trim().slice(0, 40) || '生成结果'),
            tags: body.tags,
            description: body.description || record.prompt || '',
            images: [{ name: body.name || '生成结果', dataUrl }],
            source,
          })
          return sendJson(res, 200, { ok: true, entry })
        }
        if (historyItemRoute[2] === 'favorite' && m === 'POST') {
          const body = await readBody(req)
          const record = setHistoryFavorite(historyId, body.favorite === true)
          return sendJson(res, 200, { ok: true, record, historyCount: countHistory() })
        }
        if (historyItemRoute[2] === 'retry' && m === 'POST') {
          const body = await readBody(req)
          const record = findHistory(historyId)
          if (!record) throw bad('历史记录不存在', 404)
          await hydrateAll()
          const confirmed = confirmationPayload(body, 'history-retry')
          if (confirmed.sourceId !== historyId) throw bad('重试确认信息与当前记录不匹配，请重新操作', 409)
          const plan = planGeneration(confirmed.snapshot)
          assertPlanMatchesExpectation(plan, confirmed.expected)
          const sessionId = String(body.sessionId || body.session || '')
          const budget = budgetForPlans([plan], { sessionId, projectId: plan.projectId || '' })
          assertBudgetAllowed(budget, body)
          const jobId = startPlannedJob(plan, { sessionId, budgetOverride: body.budgetOverride === true })
          return sendJson(res, 200, { ok: true, jobId, sessionId, sourceId: historyId, prompt: plan.apiPrompt, budget })
        }
        if (!historyItemRoute[2] && m === 'DELETE') {
          const refs = finalHistoryReferences(historyId)
          if (refs.length) {
            const ref = refs[0]
            throw bad(`该图片已被项目「${ref.projectName}」镜头「${ref.shotTitle}」设为定稿，请先取消定稿或删除镜头后再删除`, 409)
          }
          const result = deleteHistory(historyId)
          return sendJson(res, 200, { ...result, historyCount: countHistory() })
        }
      }

      if (route === '/director/runs' && m === 'GET') {
        return sendJson(res, 200, { items: listDirectorRuns(q.get('projectId') || '') })
      }
      if (route === '/director/runs' && m === 'POST') {
        const body = await readBody(req)
        const run = createDirectorRun(body)
        return sendJson(res, 200, { ok: true, run, items: listDirectorRuns(run.projectId) })
      }
      const directorTodoRoute = /^\/director\/runs\/([^/]+)\/todos\/([^/]+)$/.exec(route)
      if (directorTodoRoute && (m === 'POST' || m === 'PUT')) {
        const body = await readBody(req)
        const run = updateDirectorTodo(decodeURIComponent(directorTodoRoute[1]), decodeURIComponent(directorTodoRoute[2]), body)
        return sendJson(res, 200, { ok: true, run })
      }
      const directorRunRoute = /^\/director\/runs\/([^/]+)(?:\/(preview|generate|cancel|review))?$/.exec(route)
      if (directorRunRoute) {
        const runId = decodeURIComponent(directorRunRoute[1])
        const action = directorRunRoute[2] || ''
        if (!action && m === 'GET') return sendJson(res, 200, { ok: true, run: getDirectorRun(runId) })
        if (action === 'preview' && m === 'POST') {
          const body = await readBody(req)
          const result = previewDirectorGeneration(runId, body)
          return sendJson(res, 200, result)
        }
        if (action === 'generate' && m === 'POST') {
          const body = await readBody(req)
          const result = confirmDirectorGeneration(runId, body)
          return sendJson(res, 200, result)
        }
        if (action === 'cancel' && m === 'POST') {
          const run = cancelDirectorRun(runId)
          return sendJson(res, 200, { ok: true, run })
        }
        if (action === 'review' && m === 'POST') {
          const run = retryDirectorReview(runId)
          return sendJson(res, 200, { ok: true, run })
        }
      }
      if (route === '/organize/ops' && m === 'GET') {
        return sendJson(res, 200, { items: listOrganizeOps({ limit: Number(q.get('limit') || 50) }) })
      }
      if (route === '/organize/reorganize' && m === 'POST') {
        const body = await readBody(req)
        const result = await reorganizeExistingHistory({ limit: Number(body.limit || q.get('limit') || 200) })
        return sendJson(res, 200, result)
      }
      if (route === '/organize/reindex' && m === 'POST') {
        const result = await reindexOrganizeDuplicates({ limit: Number(q.get('limit') || 200) })
        return sendJson(res, 200, result)
      }
      const organizeOpRoute = /^\/organize\/ops\/([^/]+)\/undo$/.exec(route)
      if (organizeOpRoute && m === 'POST') {
        const result = undoOrganizeOp(decodeURIComponent(organizeOpRoute[1]))
        return sendJson(res, 200, result)
      }
      const organizeJobRoute = /^\/organize\/jobs\/([^/]+)\/undo$/.exec(route)
      if (organizeJobRoute && m === 'POST') {
        const result = undoOrganizeJob(decodeURIComponent(organizeJobRoute[1]))
        return sendJson(res, 200, result)
      }

      // ---- 角色库 ----
      if (route === '/roles' && m === 'GET') {
        try { importLegacyCharacters({ withRoles: false }) } catch { /* 旧数据损坏时不阻塞角色库 */ }
        if (q.get('summary') === '1') {
          const limit = Math.min(200, Math.max(1, Number(q.get('limit') || 50) | 0))
          const offset = Math.max(0, Number(q.get('offset') || 0) | 0)
          const page = listRoleSummaries({
            query: q.get('query') || '',
            favorite: q.get('favorite') === '1' || q.get('favorite') === 'true',
            status: q.get('status') || '',
            limit,
            offset,
          })
          return sendJson(res, 200, page)
        }
        return sendJson(res, 200, { roles: listRoles() })
      }
      if (route === '/roles' && m === 'POST') {
        const body = await readBody(req)
        if (!String(body.name || '').trim()) throw bad('角色名称不能为空')
        const role = createRole(body)
        return sendJson(res, 200, { ok: true, role })
      }
      if (route === '/roles/import-legacy' && m === 'POST') {
        const body = await readBody(req)
        const result = importLegacyCharacters({ force: body.force === true })
        return sendJson(res, 200, { ok: true, ...result })
      }
      if (route === '/reference/analyze' && m === 'POST') {
        const body = await readBody(req)
        const result = await analyzeReference(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/reference/analyze/batch' && m === 'POST') {
        const body = await readBody(req)
        const result = await analyzeReferenceBatch(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/reference/save-asset' && m === 'POST') {
        const body = await readBody(req)
        const result = saveReferenceAsAsset(body)
        return sendJson(res, 200, result)
      }
      if (route === '/projects' && m === 'GET') {
        return sendJson(res, 200, { items: listProjects(q.get('query') || '') })
      }
      if (route === '/projects/import' && m === 'POST') {
        const raw = await readRawBody(req)
        const result = importProjectZip(raw)
        return sendJson(res, 200, result)
      }
      if (route === '/projects/cleanup-refs' && m === 'POST') {
        const result = pruneInvalidProjectReferences(projectRefValidators())
        return sendJson(res, 200, { ok: true, ...result, items: listProjects() })
      }
      if (route === '/projects/assist' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const result = await assistProject(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/projects/shots/assist' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const result = await assistProjectShot(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/projects/audit' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const result = await auditProjectStoryboard(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/projects/style-suggest' && m === 'POST') {
        const body = await readBody(req)
        await hydrateAll()
        const result = await suggestProjectStyle(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/projects' && m === 'POST') {
        const body = await readBody(req)
        const project = createProject(body)
        return sendJson(res, 200, { ok: true, project, items: listProjects() })
      }
      const projectRoute = /^\/projects\/([^/]+)(?:\/(.*))?$/.exec(route)
      if (projectRoute) {
        const projectId = decodeURIComponent(projectRoute[1])
        const sub = projectRoute[2] || ''
        if (sub === '' && m === 'GET') {
          const project = getProject(projectId)
          if (!project) throw bad('项目不存在', 404)
          return sendJson(res, 200, { ok: true, project })
        }
        if (sub === 'cleanup-refs' && m === 'POST') {
          if (!getProject(projectId)) throw bad('项目不存在', 404)
          const result = pruneInvalidProjectReferences(projectRefValidators(), projectId)
          return sendJson(res, 200, { ok: true, ...result, project: getProject(projectId), items: listProjects() })
        }
        if (sub === 'finals/export/preview' && m === 'GET') {
          const result = previewProjectFinalsExport(projectId)
          return sendJson(res, 200, result)
        }
        if (sub === 'finals/export' && m === 'GET') {
          const project = getProject(projectId)
          if (!project) throw bad('项目不存在', 404)
          const now = new Date()
          const { entries } = await collectProjectFinalsExportEntries(projectId, { now })
          await writeZipEntries(res, entries, { filename: projectFinalsExportFilename(project, now), now })
          return
        }
        if (sub === 'export/preview' && m === 'GET') {
          const result = previewProjectExport(projectId, {
            assets: q.get('assets'), roles: q.get('roles'), finals: q.get('finals'),
          })
          return sendJson(res, 200, result)
        }
        if (sub === 'export' && m === 'GET') {
          const project = getProject(projectId)
          if (!project) throw bad('项目不存在', 404)
          const now = new Date()
          const { entries } = await collectProjectExportEntries(projectId, {
            assets: q.get('assets'), roles: q.get('roles'), finals: q.get('finals'),
          }, { version: VERSION, now })
          await writeZipEntries(res, entries, { filename: projectExportFilename(project, now), now })
          return
        }
        if (sub === '' && m === 'PUT') {
          const body = await readBody(req)
          const project = updateProject(projectId, body)
          return sendJson(res, 200, { ok: true, project, items: listProjects() })
        }
        if (sub === '' && m === 'DELETE') {
          const result = deleteProject(projectId)
          return sendJson(res, 200, { ...result, items: listProjects() })
        }
        if (sub === 'batch-generate/preview' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const { project, items, successful } = previewProjectBatch(projectId, body.shotIds, {
            aspect: body.aspect,
            resolution: body.resolution,
            presetId: body.presetId,
          })
          const plans = successful.map((x) => x.plan)
          const budget = evaluateBudget({
            plans,
            sessionId: sessionIdOfBody(body),
            projectId: project.id,
          })
          const confirmToken = plans.length
            ? createConfirmation('project-batch-generate', {
              projectId: project.id,
              shotIds: successful.map((x) => x.shotId),
              snapshots: successful.map((x) => generationSnapshot(x.plan, x.body)),
              expected: plans.map((plan) => planExpectation(plan)),
            })
            : ''
          return sendJson(res, 200, {
            ok: true,
            projectId: project.id,
            items,
            count: plans.length,
            total: items.length,
            budget,
            confirmToken,
          })
        }
        if (sub === 'batch-generate' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const confirmed = confirmationPayload(body, 'project-batch-generate')
          if (confirmed.projectId !== projectId) throw bad('批量生成确认信息与当前项目不匹配', 409)
          const snapshots = Array.isArray(confirmed.snapshots) ? confirmed.snapshots : []
          const expected = Array.isArray(confirmed.expected) ? confirmed.expected : []
          if (!snapshots.length) throw bad('没有可执行的镜头', 400)
          const plans = snapshots.map((snap) => planGeneration(snap))
          for (let i = 0; i < plans.length; i++) assertPlanMatchesExpectation(plans[i], expected[i])
          const sessionId = sessionIdOfBody(body)
          const budget = evaluateBudget({ plans, sessionId, projectId })
          assertBudgetAllowed(budget, body)
          const jobId = startBatchPlannedJob(plans, { sessionId, budgetOverride: body.budgetOverride === true })
          return sendJson(res, 200, {
            ok: true,
            jobId,
            sessionId,
            projectId,
            shotIds: Array.isArray(confirmed.shotIds) ? confirmed.shotIds : [],
            count: plans.length,
            budget,
          })
        }
        const shotHistoryRefRoute = /^shots\/([^/]+)\/refs\/from-history$/.exec(sub)
        if (shotHistoryRefRoute && m === 'POST') {
          const body = await readBody(req)
          const result = addShotRefFromHistory(projectId, decodeURIComponent(shotHistoryRefRoute[1]), body)
          return sendJson(res, 200, { ...result, ok: true })
        }
        if (sub === 'shots/batch' && m === 'POST') {
          const body = await readBody(req)
          if (!body || body.action !== 'delete') throw bad('不支持的批量操作', 400)
          const result = deleteShots(projectId, body)
          return sendJson(res, 200, { ...result, ok: true })
        }
        if (sub === 'matrix/preview' && m === 'POST') {
          const body = await readBody(req)
          const result = previewProjectMatrix(projectId, body)
          return sendJson(res, 200, result)
        }
        if (sub === 'matrix/apply' && m === 'POST') {
          const body = await readBody(req)
          const result = applyProjectMatrix(projectId, body)
          return sendJson(res, 200, result)
        }
        if (sub === 'shots' && m === 'POST') {
          const body = await readBody(req)
          const result = addShots(projectId, Array.isArray(body.shots) ? body.shots : body)
          return sendJson(res, 200, { ok: true, ...result })
        }
        const shotRoute = /^shots\/([^/]+)$/.exec(sub)
        if (shotRoute && m === 'PUT') {
          const body = await readBody(req)
          const result = updateShot(projectId, decodeURIComponent(shotRoute[1]), body)
          return sendJson(res, 200, { ok: true, ...result })
        }
        if (shotRoute && m === 'DELETE') {
          const result = deleteShot(projectId, decodeURIComponent(shotRoute[1]))
          return sendJson(res, 200, { ok: true, ...result })
        }
      }
      if (route === '/roles/assist' && m === 'POST') {
        const body = await readBody(req)
        const result = await roleAssist(ctx, body)
        return sendJson(res, 200, result)
      }
      if (route === '/roles/prompt-preview' && m === 'POST') {
        const body = await readBody(req)
        return sendJson(res, 200, { ok: true, ...rolePromptPreview(body.fields || body) })
      }
      if (route === '/templates' && m === 'GET') {
        return sendJson(res, 200, { items: listTemplates() })
      }
      if (route === '/templates' && m === 'POST') {
        const body = await readBody(req)
        const template = createTemplate(body)
        return sendJson(res, 200, { ok: true, template, items: listTemplates() })
      }
      const templateRoute = /^\/templates\/([^/]+)(?:\/(favorite))?$/.exec(route)
      if (templateRoute) {
        const templateId = decodeURIComponent(templateRoute[1])
        if (templateRoute[2] === 'favorite' && m === 'POST') {
          const body = await readBody(req)
          const template = setTemplateFavorite(templateId, body.favorite === true)
          return sendJson(res, 200, { ok: true, template, items: listTemplates() })
        }
        if (!templateRoute[2] && m === 'PUT') {
          const body = await readBody(req)
          const template = updateTemplate(templateId, body)
          return sendJson(res, 200, { ok: true, template, items: listTemplates() })
        }
        if (!templateRoute[2] && m === 'DELETE') {
          const result = deleteTemplate(templateId)
          return sendJson(res, 200, { ...result, items: listTemplates() })
        }
      }
      if (route === '/project-templates' && m === 'GET') {
        return sendJson(res, 200, { items: listProjectTemplates(), warning: getProjectTemplatesLoadWarning() })
      }
      if (route === '/project-templates' && m === 'POST') {
        const body = await readBody(req)
        const template = createProjectTemplate(body)
        return sendJson(res, 200, { ok: true, template, items: listProjectTemplates() })
      }
      if (route === '/project-templates/import' && m === 'POST') {
        const body = await readBody(req)
        const result = importProjectTemplatePayload(body)
        return sendJson(res, 200, { ok: true, ...result })
      }
      const projectTemplateRoute = /^\/project-templates\/([^/]+)(?:\/(apply|export))?$/.exec(route)
      if (projectTemplateRoute) {
        const templateId = decodeURIComponent(projectTemplateRoute[1])
        if (projectTemplateRoute[2] === 'export' && m === 'GET') {
          const payload = exportProjectTemplate(templateId)
          const bytes = Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, 'utf8')
          const filename = `${String(payload.template && payload.template.name || 'project-template').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 40) || 'project-template'}.iwb-template.json`
          const safeAscii = /^[\x20-\x7E]+$/.test(filename)
          res.writeHead(200, {
            'content-type': 'application/json; charset=utf-8',
            'content-length': String(bytes.length),
            'content-disposition': safeAscii ? `attachment; filename="${filename}"` : `attachment; filename="project-template.iwb-template.json"; filename*=UTF-8''${encodeURIComponent(filename)}`,
            'cache-control': 'no-store',
          })
          res.end(bytes)
          return
        }
        if (projectTemplateRoute[2] === 'apply' && m === 'POST') {
          const body = await readBody(req)
          const project = applyProjectTemplate(templateId, body)
          return sendJson(res, 200, { ok: true, project, items: listProjects() })
        }
        if (!projectTemplateRoute[2] && m === 'PUT') {
          const body = await readBody(req)
          const template = updateProjectTemplate(templateId, body)
          return sendJson(res, 200, { ok: true, template, items: listProjectTemplates() })
        }
        if (!projectTemplateRoute[2] && m === 'DELETE') {
          const result = deleteProjectTemplate(templateId)
          return sendJson(res, 200, { ...result, items: listProjectTemplates() })
        }
      }
      if (route === '/roles/trash' && m === 'GET') {
        return sendJson(res, 200, { items: listRoleTrash() })
      }
      const restoreRoute = /^\/roles\/trash\/([^/]+)\/restore$/.exec(route)
      if (restoreRoute && m === 'POST') {
        const role = restoreRole(decodeURIComponent(restoreRoute[1]))
        return sendJson(res, 200, { ok: true, role })
      }
      const roleRoute = /^\/roles\/([^/]+)(?:\/(.*))?$/.exec(route)
      if (roleRoute) {
        const roleId = decodeURIComponent(roleRoute[1])
        const sub = roleRoute[2] || ''
        if (sub === '' && m === 'GET') {
          const role = getRole(roleId)
          if (!role) throw bad('角色不存在', 404)
          return sendJson(res, 200, { role })
        }
        if (sub === '' && m === 'PUT') {
          const body = await readBody(req)
          const role = updateRole(roleId, body, body.note || '')
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === '' && m === 'DELETE') {
          return sendJson(res, 200, deleteRole(roleId))
        }
        if (sub === 'refs' && m === 'POST') {
          const body = await readBody(req)
          const role = addRoleRef(roleId, body)
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'refs' && m === 'PATCH') {
          const body = await readBody(req)
          const role = updateRoleRefs(roleId, body.updates, body.note || '')
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'refs/from-history' && m === 'POST') {
          const body = await readBody(req)
          const historyId = String(body.historyId || '')
          const record = findHistory(historyId)
          if (!record) throw bad('历史记录不存在', 404)
          const index = Math.max(0, Math.min(99, Number(body.index || 0) | 0))
          const rel = Array.isArray(record.files) ? record.files[index] : ''
          const abs = rel ? outputAbs(rel) : null
          if (!abs || !existsSync(abs)) throw bad('该历史记录没有可用的图片', 404)
          const buf = readFileSync(abs)
          const ext = sniffImage(buf)
          if (!ext) throw bad('图片格式不支持', 400)
          const dataUrl = `data:${mimeOf(`x${ext}`)};base64,${buf.toString('base64')}`
          const label = String(body.label || '').trim() || '生成结果'
          const source = ['history', 'consistency', 'generate', 'manual'].includes(body.source) ? body.source : 'history'
          const role = addRoleRef(roleId, {
            dataUrl,
            name: String(body.name || '').trim() || label,
            label,
            refRole: body.refRole,
            primary: body.primary === true,
            source,
            historyId: record.id,
            note: body.note || (body.primary === true ? '从生成结果采纳为角色基准' : '从生成结果设为角色参考'),
          })
          return sendJson(res, 200, { ok: true, role })
        }
        const verBaseline = /^versions\/(v\d+)\/baseline$/.exec(sub)
        if (verBaseline && m === 'POST') {
          const role = restoreVersionBaseline(roleId, verBaseline[1])
          return sendJson(res, 200, { ok: true, role, version: verBaseline[1] })
        }
        const verMatch = /^versions\/(v\d+)$/.exec(sub)
        if (verMatch && m === 'GET') {
          const snapshot = getRoleVersion(roleId, verMatch[1])
          return sendJson(res, 200, { ok: true, version: verMatch[1], snapshot })
        }
        if (sub === 'rollback' && m === 'POST') {
          const body = await readBody(req)
          const role = rollbackRole(roleId, String(body.version || ''))
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'generate/preview' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const kind = typeof body.kind === 'string' && body.kind ? body.kind : 'threeView'
          const promptExtra = typeof body.promptExtra === 'string' ? body.promptExtra : ''
          const result = previewRoleGeneration(roleId, { kind, promptExtra, elementChanges: body.elementChanges, presetId: body.presetId })
          const budget = budgetForPlans([result.prep.plan], { sessionId: sessionIdOfBody(body) })
          const confirmToken = createConfirmation('role-generate', {
            roleId,
            kind: result.preview.kind,
            promptExtra,
            elementChanges: result.preview.elementChanges || {},
            presetId: result.prep.plan.presetId || '',
            expected: planExpectation(result.prep.plan),
          })
          return sendJson(res, 200, { ok: true, confirmToken, preview: result.preview, budget })
        }
        if (sub === 'generate' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const confirmed = confirmationPayload(body, 'role-generate')
          if (confirmed.roleId !== roleId) throw bad('角色确认信息与当前角色不匹配，请重新操作', 409)
          const result = previewRoleGeneration(roleId, {
            kind: confirmed.kind,
            promptExtra: confirmed.promptExtra,
            elementChanges: confirmed.elementChanges,
            presetId: confirmed.presetId || '',
          })
          assertPlanMatchesExpectation(result.prep.plan, confirmed.expected)
          const sessionId = String(body.sessionId || '')
          const budget = budgetForPlans([result.prep.plan], { sessionId })
          assertBudgetAllowed(budget, body)
          const started = startRoleGenerationJob(roleId, { prepared: result.prep, sessionId, budgetOverride: body.budgetOverride === true })
          return sendJson(res, 200, { ok: true, ...started, prompt: result.prep.plan.apiPrompt, budget })
        }
        if (sub === 'three-view' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const confirmed = confirmationPayload(body, 'role-generate')
          if (confirmed.roleId !== roleId) throw bad('角色确认信息与当前角色不匹配，请重新操作', 409)
          if (confirmed.kind !== 'threeView') throw bad('确认信息不是转面板生成，请重新操作', 409)
          const result = previewRoleGeneration(roleId, {
            kind: 'threeView',
            promptExtra: confirmed.promptExtra,
            elementChanges: confirmed.elementChanges,
            presetId: confirmed.presetId || '',
          })
          assertPlanMatchesExpectation(result.prep.plan, confirmed.expected)
          const sessionId = String(body.sessionId || '')
          const budget = budgetForPlans([result.prep.plan], { sessionId })
          assertBudgetAllowed(budget, body)
          const started = startRoleGenerationJob(roleId, { prepared: result.prep, sessionId, budgetOverride: body.budgetOverride === true })
          return sendJson(res, 200, { ok: true, ...started, prompt: result.prep.plan.apiPrompt, budget })
        }
        if (sub === 'consistency/preview' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const merge = body.merge === true
          const result = previewRoleConsistency(roleId, { prompts: body.prompts, merge, presetId: body.presetId })
          const budget = budgetForPlans(result.prep.plans, { sessionId: sessionIdOfBody(body) })
          const confirmToken = createConfirmation('role-consistency', {
            roleId,
            prompts: result.prep.tests,
            merge,
            presetId: result.prep.plans[0]?.presetId || '',
            expected: result.prep.plans.map(planExpectation),
          })
          return sendJson(res, 200, { ok: true, confirmToken, preview: result.preview, budget })
        }
        if (sub === 'consistency' && m === 'POST') {
          const body = await readBody(req)
          await hydrateAll()
          const confirmed = confirmationPayload(body, 'role-consistency')
          if (confirmed.roleId !== roleId) throw bad('角色确认信息与当前角色不匹配，请重新操作', 409)
          const result = previewRoleConsistency(roleId, { prompts: confirmed.prompts, merge: confirmed.merge === true, presetId: confirmed.presetId || '' })
          const expected = Array.isArray(confirmed.expected) ? confirmed.expected : []
          if (result.prep.plans.length !== expected.length) throw bad('生成内容或参考素材已变化，请重新点击生成并确认提示词', 409)
          for (let i = 0; i < result.prep.plans.length; i++) {
            assertPlanMatchesExpectation(result.prep.plans[i], expected[i])
          }
          const sessionId = String(body.sessionId || '')
          const budget = budgetForPlans(result.prep.plans, { sessionId })
          assertBudgetAllowed(budget, body)
          const started = startRoleConsistencyJob(roleId, { prepared: result.prep, sessionId, budgetOverride: body.budgetOverride === true })
          const prompt = result.prep.plans.map((plan) => plan.apiPrompt)
          return sendJson(res, 200, { ok: true, ...started, prompts: prompt, budget })
        }
        if (sub === 'consistency/result' && m === 'POST') {
          const body = await readBody(req)
          const role = scoreConsistencyResult(roleId, {
            historyId: body.historyId,
            index: body.index,
            score: body.score,
            problems: body.problems,
            note: body.note,
          })
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'consistency/score' && m === 'POST') {
          const body = await readBody(req)
          const status = ['pending', 'passed', 'failed'].includes(body.status) ? body.status : 'pending'
          const role = recordConsistency(roleId, { status, score: body.score, note: body.note })
          return sendJson(res, 200, { ok: true, role })
        }
        if (sub === 'favorite' && m === 'POST') {
          const body = await readBody(req)
          const role = setFavorite(roleId, body.favorite === true)
          return sendJson(res, 200, { ok: true, role })
        }
        const refPrimary = /^refs\/([^/]+)\/primary$/.exec(sub)
        if (refPrimary && m === 'POST') {
          const role = setPrimaryRef(roleId, decodeURIComponent(refPrimary[1]))
          return sendJson(res, 200, { ok: true, role })
        }
        const refUpdate = /^refs\/([^/]+)$/.exec(sub)
        if (refUpdate && m === 'PATCH') {
          const body = await readBody(req)
          const role = updateRoleRef(roleId, decodeURIComponent(refUpdate[1]), body, body.note || '')
          return sendJson(res, 200, { ok: true, role })
        }
        const refDelete = /^refs\/([^/]+)$/.exec(sub)
        if (refDelete && m === 'DELETE') {
          const role = removeRoleRef(roleId, decodeURIComponent(refDelete[1]))
          return sendJson(res, 200, { ok: true, role })
        }
      }

      return sendJson(res, 404, { error: `未知接口：${m} ${route}` })
    } catch (error) {
      if (res.headersSent || res.destroyed || res.writableEnded) {
        if (!res.destroyed) {
          try { res.destroy() } catch { /* ignore */ }
        }
        return
      }
      const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 600 ? error.status : 500
      return sendJson(res, status, {
        error: String(error?.message || error),
        validation: error?.validation || undefined,
        ...(error?.budget ? { budget: error.budget } : {}),
      })
    }
  }
}
