/**
 * DSH Jobs 桥接：
 * 图片工作台任务如带有 sessionId（Agent 会话或右侧栏/主工作台当前会话），
 * 会额外注册到 DSH 原生的 ctx.jobs，让 Session 面板能看到进度、取消任务，
 * 并在会话关闭/释放时跟随 DSH 生命周期清理。
 *
 * 插件自己的 engine 队列与 tasks.jsonl 仍是任务事实来源；
 * DSH Jobs 只是运行时壳层，注册失败（无会话控制器、旧版本 DSH）时静默回退。
 */
let hostCtx = null
const records = new Map()

export function attachDshHost(ctx) {
  hostCtx = ctx || null
}

function hostService(name) {
  if (!hostCtx) return null
  try {
    if (typeof hostCtx.get === 'function') return hostCtx.get(name) || null
    return hostCtx[name] || null
  } catch {
    return null
  }
}

function jobLabel(job) {
  const base = job.kind === 'batch-generate'
    ? `图片工作台 · 批量生成 ${job.count || 1} 项`
    : job.kind === 'role-generate'
      ? `图片工作台 · 角色参考图`
      : job.kind === 'role-consistency'
        ? `图片工作台 · 角色一致性测试`
        : job.kind === 'asset-extract'
          ? `图片工作台 · 素材提取`
          : `图片工作台 · 图片生成`
  const prompt = String(job.prompt || '').trim()
  return prompt ? `${base} · ${prompt.slice(0, 48)}` : base
}

function resultOf(job) {
  const items = Array.isArray(job.items) ? job.items : []
  return {
    id: job.id,
    status: job.status,
    historyIds: items.map((it) => it && it.historyId).filter(Boolean),
    files: items.map((it) => it && it.filePath).filter(Boolean),
    error: job.error || '',
  }
}

/**
 * 为新建的图片工作台任务注册 DSH Job。
 * @param {object} job engine 内部 job
 * @param {() => void} cancel 取消该 job 的回调
 */
export function registerDshJob(job, cancel) {
  if (!job || !job.id || !job.sessionId) return
  const jobs = hostService('jobs')
  if (!jobs || typeof jobs.start !== 'function') return
  if (records.has(job.id)) return
  const record = {
    dshId: '',
    handle: null,
    lastStage: String(job.stage || ''),
    resolveDone: null,
  }
  const done = new Promise((resolve) => { record.resolveDone = resolve })
  try {
    const dshId = jobs.start({
      kind: 'image-workbench',
      label: jobLabel(job),
      owner: job.sessionId,
      ...(job.toolCall ? { toolCall: job.toolCall } : {}),
      run(handle) {
        record.handle = handle
        handle.updateProgress(job.stage || '准备中')
        const header = [
          `图片工作台任务 ${job.id}`,
          job.fullPrompt || job.prompt ? `提示词：${job.fullPrompt || job.prompt}` : '',
          job.count > 1 ? `数量：${job.count} 张` : '',
        ].filter(Boolean).join('\n')
        if (header) handle.append(`${header}\n`, { channel: 'log' })
        return {
          cancel() {
            try { if (typeof cancel === 'function') cancel() } catch { /* ignore */ }
          },
          done,
        }
      },
    })
    record.dshId = String(dshId || '')
    records.set(job.id, record)
    // 图片工作台自己的任务中心 / 工具结果已经负责交付结果。
    // 挂一个长等待，让 DSH 把这次 settlement 标记为 awaited，
    // 避免 dsh-tool-jobs 在任务结束时唤醒空闲会话、额外发起一轮模型请求。
    if (typeof jobs.wait === 'function' && record.dshId) {
      const waitMs = 24 * 60 * 60 * 1000
      Promise.resolve(jobs.wait(record.dshId, waitMs, job.sessionId)).catch(() => { /* 超时或取消时静默 */ })
    }
  } catch {
    /* DSH Jobs 不可用或当前会话没有 controller：回退到插件自有任务系统 */
  }
}

/** 同步阶段状态到 DSH Job 的进度行与日志环。 */
export function updateDshJob(job) {
  if (!job || !job.id) return
  const record = records.get(job.id)
  if (!record || !record.handle) return
  const stage = String(job.stage || '').trim()
  if (!stage || stage === record.lastStage) return
  record.lastStage = stage
  try {
    record.handle.updateProgress(stage)
    record.handle.append(`${stage}\n`, { channel: 'log' })
  } catch { /* ignore */ }
}

/** 任务结束后 resolve DSH Job hook，让原生面板结束并显示终态。 */
export function settleDshJob(job) {
  if (!job || !job.id) return
  const record = records.get(job.id)
  if (!record) return
  records.delete(job.id)
  const status = job.status === 'done' ? 'completed' : job.status === 'cancelled' ? 'killed' : 'failed'
  try {
    if (record.handle) {
      const summary = `${job.stage || (status === 'completed' ? '完成' : status === 'killed' ? '已取消' : '失败')}\n`
      record.handle.append(summary, { channel: 'log' })
    }
  } catch { /* ignore */ }
  try {
    if (record.resolveDone) {
      record.resolveDone({
        status,
        ...(job.error ? { detail: String(job.error) } : {}),
        result: JSON.stringify(resultOf(job)),
      })
    }
  } catch { /* ignore */ }
}

/** 插件卸载时释放所有未结束的桥接记录。 */
export function disposeDshJobs() {
  for (const [id, record] of records.entries()) {
    records.delete(id)
    try {
      if (record.resolveDone) record.resolveDone({ status: 'killed', detail: '插件已卸载' })
    } catch { /* ignore */ }
  }
}

/** 读取 DSH 宿主服务（供其它 Host 侧集成复用）。 */
export function getDshService(name) {
  return hostService(name)
}
