/**
 * 运行中的项目镜头锁：批量生成任务启动时登记，结束后释放。
 * 删除镜头前检查该锁，避免磁盘 status 未及时写入时误删正在生成的镜头。
 * 仅进程内有效；重启后残留 running 任务由 recoverInterruptedTasks 处理。
 */
const locks = new Map()

function normalizeProjectId(value) {
  return typeof value === 'string' ? value.trim().slice(0, 80) : ''
}

function normalizeShotId(value) {
  return typeof value === 'string' ? value.trim().slice(0, 80) : ''
}

/** 为项目的一批镜头加锁（可重入计数）。 */
export function lockShots(projectId, shotIds = []) {
  const pid = normalizeProjectId(projectId)
  if (!pid) return
  const ids = Array.isArray(shotIds) ? shotIds.map(normalizeShotId).filter(Boolean) : []
  if (!ids.length) return
  let hits = locks.get(pid)
  if (!hits) {
    hits = new Map()
    locks.set(pid, hits)
  }
  for (const id of ids) hits.set(id, (hits.get(id) || 0) + 1)
}

/** 释放此前登记的镜头锁；计数归零后删除记录。 */
export function unlockShots(projectId, shotIds = []) {
  const pid = normalizeProjectId(projectId)
  if (!pid) return
  const hits = locks.get(pid)
  if (!hits) return
  const ids = Array.isArray(shotIds) ? shotIds.map(normalizeShotId).filter(Boolean) : []
  for (const id of ids) {
    const next = (hits.get(id) || 0) - 1
    if (next > 0) hits.set(id, next)
    else hits.delete(id)
  }
  if (!hits.size) locks.delete(pid)
}

export function isShotLocked(projectId, shotId) {
  const pid = normalizeProjectId(projectId)
  const sid = normalizeShotId(shotId)
  if (!pid || !sid) return false
  const hits = locks.get(pid)
  return !!(hits && (hits.get(sid) || 0) > 0)
}

export function lockedShotIds(projectId) {
  const pid = normalizeProjectId(projectId)
  if (!pid) return []
  const hits = locks.get(pid)
  return hits ? [...hits.keys()] : []
}

export function clearShotLocksForTest() {
  locks.clear()
}
