// 工作台项目与分镜镜头操作：从 WorkbenchPanel 拆出的闭包工厂。
import { FALLBACK_MODES, isSelectableMode } from '../shared/constants.js'
import { effectiveRoleIds } from './project-workspace-model.js'

export function createWorkbenchProjects(ctx) {
  const { activeShotId, applySelectedRoleIds, applyShotRefs, aspects, editKind, effectiveMode, projectId, resolutions, setActiveShotId, setAspect, setProjectId, setProjects, setPrompt, setRequirementEdits, setResolution, setStyle, setWorkspace, showToast, switchMode } = ctx
  function selectProject(id) {
    if ((id || '') !== projectId) setActiveShotId('')
    setProjectId(id || '')
  }

  function handleProjectsChanged(items, focus) {
    const list = Array.isArray(items) ? items : []
    setProjects(list)
    if (focus) setProjectId(focus.id)
    if (projectId && !list.some(function (p) { return p.id === projectId })) {
      setProjectId('')
      setActiveShotId('')
      return
    }
    if (activeShotId) {
      const current = list.find(function (p) { return p.id === (focus ? focus.id : projectId) })
      if (!current || !(Array.isArray(current.shots) ? current.shots : []).some(function (shot) { return shot.id === activeShotId })) {
        setActiveShotId('')
      }
    }
  }

  function handleProjectDeleted(id) {
    if (projectId === id) setProjectId('')
    setActiveShotId('')
  }

  function applyProjectShot(project, shot) {
    if (!project || !shot) return
    const legacySheet = shot.mode === 'sheet'
    const targetMode = legacySheet ? 'free' : (shot.mode && isSelectableMode(shot.mode) ? shot.mode : 'free')
    if (targetMode !== effectiveMode || (targetMode === 'edit' && editKind !== 'edit')) switchMode(targetMode)
    setPrompt(shot.prompt || shot.description || shot.title || '')
    const targetRequirement = legacySheet
      ? (shot.requirement || (FALLBACK_MODES.sheet.requirement || ''))
      : (shot.requirement || '')
    setRequirementEdits(function (prev) {
      const next = Object.assign({}, prev)
      if (targetRequirement) next[targetMode] = targetRequirement
      else delete next[targetMode]
      return next
    })
    if (shot.aspect && aspects.indexOf(shot.aspect) >= 0) setAspect(shot.aspect)
    if (shot.resolution && resolutions.indexOf(shot.resolution) >= 0) setResolution(shot.resolution)
    setStyle(shot.style || '')
    const shotRefs = Array.isArray(shot.refs) ? shot.refs : []
    const projectRefs = Array.isArray(project.refs) ? project.refs : []
    const refKeyOf = function (ref) {
      const r = ref && typeof ref === 'object' ? ref : {}
      return [r.type || '', r.role || '', r.category || '', r.id || '', r.file || '', r.tmpId || '', r.historyId || '', r.index || 0, r.roleId || '', r.refId || ''].join('|')
    }
    const mergedRefs = []
    const seenRefs = new Set()
    projectRefs.concat(shotRefs).forEach(function (ref) {
      if (!ref || typeof ref !== 'object') return
      const key = refKeyOf(ref)
      if (seenRefs.has(key)) return
      seenRefs.add(key)
      mergedRefs.push(ref)
    })
    const restoredRefs = mergedRefs.length && typeof applyShotRefs === 'function' ? applyShotRefs(targetMode, mergedRefs) : false
    const restoredCount = mergedRefs.length
    if (targetMode === 'character' && typeof applySelectedRoleIds === 'function') {
      const roleIds = effectiveRoleIds(project, shot)
      if (roleIds.length) applySelectedRoleIds(roleIds, targetMode)
    }
    setProjectId(project.id)
    setActiveShotId(shot.id)
    setWorkspace('create')
    showToast(
      legacySheet
        ? '旧版设定图模式已下线，已按自由创作载入镜头「' + (shot.title || '未命名镜头') + '」并保留原提示词与要求；角色三视图请到角色库生成转面板'
        : '已载入镜头「' + (shot.title || '未命名镜头') + '」' + (restoredRefs ? '并恢复 ' + restoredCount + ' 张参考图' + (projectRefs.length ? '（含项目固定参考）' : '') : '') + '，生成后会回填到分镜',
      legacySheet ? 'info' : 'success',
    )
  }
  return { selectProject, handleProjectsChanged, handleProjectDeleted, applyProjectShot }
}
