// 工作台项目与分镜镜头操作：从 WorkbenchPanel 拆出的闭包工厂。
import { FALLBACK_MODES } from '../shared/constants.js'

export function createWorkbenchProjects(ctx) {
  const { aspects, editKind, effectiveMode, projectId, resolutions, setActiveShotId, setAspect, setProjectId, setProjects, setPrompt, setRequirementEdits, setResolution, setStyle, setWorkspace, showToast, switchMode } = ctx
  function selectProject(id) {
    setProjectId(id || '')
  }

  function handleProjectsChanged(items, focus) {
    const list = Array.isArray(items) ? items : []
    setProjects(list)
    if (focus) setProjectId(focus.id)
    if (projectId && !list.some(function (p) { return p.id === projectId })) setProjectId('')
  }

  function handleProjectDeleted(id) {
    if (projectId === id) setProjectId('')
    setActiveShotId('')
  }

  function applyProjectShot(project, shot) {
    if (!project || !shot) return
    const targetMode = shot.mode && FALLBACK_MODES[shot.mode] ? shot.mode : 'free'
    if (targetMode !== effectiveMode || (targetMode === 'edit' && editKind !== 'edit')) switchMode(targetMode)
    setPrompt(shot.prompt || shot.description || shot.title || '')
    if (shot.requirement !== undefined) {
      setRequirementEdits(function (prev) { return Object.assign({}, prev, { [targetMode]: shot.requirement || '' }) })
    }
    if (shot.aspect && aspects.indexOf(shot.aspect) >= 0) setAspect(shot.aspect)
    if (shot.resolution && resolutions.indexOf(shot.resolution) >= 0) setResolution(shot.resolution)
    setStyle(shot.style || '')
    setProjectId(project.id)
    setActiveShotId(shot.id)
    setWorkspace('create')
    showToast('已载入镜头「' + (shot.title || '未命名镜头') + '」，生成后会回填到分镜', 'success')
  }
  return { selectProject, handleProjectsChanged, handleProjectDeleted, applyProjectShot }
}
