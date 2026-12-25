/**
 * 项目引用清理：
 * - 删除角色 / 素材时同步清理项目中的对应引用，避免长期残留失效 id
 * - 按存在性校验批量清理项目 / 镜头里的失效参考图、关联角色与历史结果引用
 */
import { listProjects, updateProject, getProject } from './projects.js'

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function countOf(counts, type) {
  if (type === 'role') counts.roles++
  else if (type === 'library') counts.library++
  else if (type === 'upload') counts.uploads++
  else if (type === 'history') counts.history++
  else counts.other = (counts.other || 0) + 1
}

function totalOf(counts) {
  return (counts.roles || 0) + (counts.library || 0) + (counts.uploads || 0) + (counts.history || 0) + (counts.historyResults || 0) + (counts.other || 0)
}

function pruneProjects(projectId, options = {}) {
  const refValid = typeof options.refValid === 'function' ? options.refValid : function () { return true }
  const roleIdValid = typeof options.roleIdValid === 'function' ? options.roleIdValid : function () { return true }
  const historyValid = typeof options.historyValid === 'function' ? options.historyValid : null
  const target = projectId ? [getProject(projectId)].filter(Boolean) : listProjects()
  const removed = { roles: 0, library: 0, uploads: 0, history: 0, historyResults: 0, other: 0 }
  let projectsUpdated = 0

  for (const project of target) {
    const counts = { roles: 0, library: 0, uploads: 0, history: 0, historyResults: 0, other: 0 }
    const keepRef = (ref) => {
      if (!isObj(ref)) return false
      if (refValid(ref)) return true
      countOf(counts, ref.type)
      return false
    }
    const keepRefs = (list) => {
      if (!Array.isArray(list)) return list
      return list.filter(keepRef)
    }
    const keepOutfitRef = (ref) => {
      if (!ref) return null
      return keepRef(ref) ? ref : null
    }
    const patch = {}
    let changed = false

    if (Array.isArray(project.characterIds)) {
      const nextIds = project.characterIds.filter((id) => {
        if (roleIdValid(id)) return true
        counts.roles++
        return false
      })
      if (nextIds.length !== project.characterIds.length) {
        patch.characterIds = nextIds
        changed = true
      }
    }

    if (Array.isArray(project.refs)) {
      const nextRefs = keepRefs(project.refs)
      if (nextRefs.length !== project.refs.length) {
        patch.refs = nextRefs
        changed = true
      }
    }

    if (project.outfitRef) {
      const nextOutfit = keepOutfitRef(project.outfitRef)
      if (!nextOutfit) {
        patch.outfitRef = null
        changed = true
      }
    }

    if (Array.isArray(project.shots)) {
      let shotsChanged = false
      const nextShots = project.shots.map((shot) => {
        if (!isObj(shot)) return shot
        let shotChanged = false
        const nextShot = { ...shot }
        if (Array.isArray(shot.roleIds)) {
          const nextRoleIds = shot.roleIds.filter((id) => {
            if (roleIdValid(id)) return true
            counts.roles++
            return false
          })
          if (nextRoleIds.length !== shot.roleIds.length) {
            nextShot.roleIds = nextRoleIds
            shotChanged = true
          }
        }
        if (Array.isArray(shot.refs)) {
          const refs = keepRefs(shot.refs)
          if (refs.length !== shot.refs.length) {
            nextShot.refs = refs
            shotChanged = true
          }
        }
        if (shot.outfitRef) {
          const outfitRef = keepOutfitRef(shot.outfitRef)
          if (!outfitRef) {
            nextShot.outfitRef = null
            shotChanged = true
          }
        }
        if (historyValid) {
          const mapId = (id, countMissing) => {
            if (!id) return ''
            if (historyValid(id)) return id
            counts.historyResults++
            if (countMissing) shotChanged = true
            return ''
          }
          const oldHistory = shot.historyId || ''
          const oldFinal = shot.finalHistoryId || ''
          const oldCandidates = Array.isArray(shot.candidateHistoryIds) ? shot.candidateHistoryIds : []
          const nextHistory = mapId(oldHistory, true)
          const nextFinal = mapId(oldFinal, true)
          const nextCandidates = []
          for (const id of oldCandidates) {
            if (!id) continue
            if (historyValid(id)) {
              if (!nextCandidates.includes(id)) nextCandidates.push(id)
            } else {
              counts.historyResults++
              shotChanged = true
            }
          }
          if (nextHistory !== oldHistory) {
            nextShot.historyId = nextHistory
            shotChanged = true
          }
          if (nextFinal !== oldFinal) {
            nextShot.finalHistoryId = nextFinal
            shotChanged = true
          }
          if (nextCandidates.length !== oldCandidates.length || nextCandidates.some((id, i) => id !== oldCandidates[i])) {
            nextShot.candidateHistoryIds = nextCandidates
            shotChanged = true
          }
          if (shot.status === 'done' && !nextHistory && !nextFinal) {
            nextShot.status = 'planned'
            shotChanged = true
          }
        }
        if (shotChanged) shotsChanged = true
        return shotChanged ? nextShot : shot
      })
      if (shotsChanged) {
        patch.shots = nextShots
        changed = true
      }
    }

    if (changed) {
      updateProject(project.id, patch)
      projectsUpdated++
      removed.roles += counts.roles
      removed.library += counts.library
      removed.uploads += counts.uploads
      removed.history += counts.history
      removed.historyResults += counts.historyResults
      removed.other += counts.other
    }
  }

  return {
    projectsUpdated,
    removed,
    totalRemoved: totalOf(removed),
  }
}

/** 角色删除后：从所有项目中移除该角色关联、镜头 roleIds 与参考图里的角色引用。 */
export function removeRoleRefsFromProjects(roleId) {
  const id = String(roleId || '')
  if (!id) return { projectsUpdated: 0, removed: { roles: 0, library: 0, uploads: 0, history: 0, historyResults: 0, other: 0 }, totalRemoved: 0 }
  return pruneProjects('', {
    roleIdValid: (value) => String(value || '') !== id,
    refValid: (ref) => !(ref.type === 'role' && String(ref.roleId || ref.id || '') === id),
  })
}

/** 素材删除后：从所有项目中移除该素材引用。 */
export function removeLibraryRefsFromProjects(category, entryId) {
  const cat = String(category || '')
  const id = String(entryId || '')
  if (!cat || !id) return { projectsUpdated: 0, removed: { roles: 0, library: 0, uploads: 0, history: 0, historyResults: 0, other: 0 }, totalRemoved: 0 }
  return pruneProjects('', {
    refValid: (ref) => !(ref.type === 'library' && ref.category === cat && String(ref.id || '') === id),
  })
}

/**
 * 按当前角色 / 素材 / 历史 / 上传临时文件是否存在清理失效引用。
 * validators: { roleExists(id), libraryExists(category,id), uploadExists(tmpId), historyExists(historyId) }
 */
export function pruneInvalidProjectReferences(validators = {}, projectId = '') {
  const v = isObj(validators) ? validators : {}
  const roleExists = typeof v.roleExists === 'function' ? v.roleExists : function () { return true }
  const libraryExists = typeof v.libraryExists === 'function' ? v.libraryExists : function () { return true }
  const uploadExists = typeof v.uploadExists === 'function' ? v.uploadExists : function () { return true }
  const historyExists = typeof v.historyExists === 'function' ? v.historyExists : function () { return true }
  const refValid = (ref) => {
    if (ref.type === 'library') return libraryExists(String(ref.category || ''), String(ref.id || ''))
    if (ref.type === 'role') return roleExists(String(ref.roleId || ref.id || ''))
    if (ref.type === 'upload') return uploadExists(String(ref.tmpId || ref.id || ''))
    if (ref.type === 'history') return historyExists(String(ref.historyId || ref.id || ''))
    return false
  }
  return pruneProjects(projectId, {
    refValid,
    roleIdValid: (id) => roleExists(String(id || '')),
    historyValid: (id) => historyExists(String(id || '')),
  })
}

export const __test = { pruneProjects }
