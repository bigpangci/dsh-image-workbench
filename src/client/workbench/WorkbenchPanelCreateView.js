// 图片创作工作区视图：从 WorkbenchPanel 拆出的纯渲染片段。
import { cx } from '../shared/api.js'
import { STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { React, h } from '../shared/react.js'
import { IssueNotice } from '../shared/IssueNotice.js'
import { Icon } from '../shared/ui.js'
import { CreateStage } from './CreateStage.js'

// 选图仅影响画布，切换工作区后不保留旧记录或草稿副本。
function StudioCanvas({ stage, results, Panel, children }) {
  const [selection, select] = React.useState('')
  const records = results?.history || []
  const newest = stage.history?.find(r => r?.status === 'done' && r.files?.length)
  const selected = selection && selection !== newest?.id
    ? records.find(r => r?.id === selection && r.status === 'done' && r.files?.length)
    : null
  const activeRef = stage.slots?.[stage.targetSlot]?.[0]
  const [tab, setTab] = React.useState('auto')
  const showingResult = tab === 'result' || (tab === 'auto' && !activeRef)
  function switchTab(next) {
    setTab(next)
    if (next === 'result') select('')
  }
  React.useEffect(() => {
    setTab('auto')
    select('')
  }, [stage.targetSlot, activeRef?.path, activeRef?.id])
  return h('main', { className: 'iwb-canvas iwb-studio' }, [
    h('div', { key: 'canvas-inner', className: 'iwb-canvas-inner' }, [
      h(CreateStage, { ...stage, key: 'stage', selected, tab, onTab: switchTab }),
      children,
    ]),
    results && Panel ? h('div', { key: 'results-dock', className: 'iwb-results-dock' },
      h(Panel, {
        ...results, collapsible: true, compact: true, filmstrip: true,
        activeId: showingResult ? (selected || newest)?.id : '',
        onSelectResult: id => {
          select(id)
          setTab('result')
        },
      })) : null,
  ])
}

function renderCreateWorkspace(v) {
  const { MemoPromptPanel, MemoResultsPanel, MemoShelf, MemoSlotGrid, mobilePane, onMobilePane, dropRef, aspect, aspectLabels, aspects, busy, composeError, composeLoading, composition, config, count, editKind, effectiveMode, error, history, job, libLoading, libLoadingMore, library, loadAll, loadMoreLibrary, loading, maxRefs, mode, modeDef, modes, options, presets, presetId, onSelectPreset, prompt, providerCap, providerLabel, refCount, requirement, resetRequirement, resolution, resolutions, resultsProps, rolePlansRef, roles, activeShotId, selectedProject, roleOverrides, onRoleOverridesChange, stableClearProjectContext, stableAssistPrompt, setAspect, setCount, setPrompt, setResolution, setShelfCat, setShelfSearch, setStyle, setTargetSlot, setTransparent, shelfCat, shelfSearch, shelfVisible, showToast, simpleMode, slots, stableAnalyzeRef, stableAnalyzeRefs, stableApplyRoleSelection, stableApplyTemplate, stableOpenPreferences, stableCancel, stableDeleteTemplate, stableFillCurrentToChat, stableFillCurrentChatFull, stableGenerate, stableManageLibrary, stableOnOpenImage, stableOnShelfError, stableOpenProjectModal, stableOpenSaveTemplate, stablePickEntry, stablePickGallery, stablePickHistoryEntry, stableRemoveRef, stableRemoveRole, stableRestoreRolePlan, stableSelectRoleForMode, stableSetPrimaryRole, stableSwitchEditKind, stableToggleRoleRef, stableToggleTemplateFavorite, stableUploadFiles, state, style, switchMode, targetSlot, templates, transparent, updateRequirement, uploading } = v
  const assistantDock = options && options.assistantDock ? options.assistantDock : {}
  const selectedShot = selectedProject && activeShotId && Array.isArray(selectedProject.shots)
    ? (selectedProject.shots.find(function (s) { return s && s.id === activeShotId }) || null)
    : null
  const modeIdOf = function (m) { return m && typeof m === 'object' ? (m.id || '') : String(m || '') }
  const createGroupIds = ['free', 'character', 'pose']
  const editGroupIds = ['edit', 'wardrobe', 'style']
  const knownGroupIds = createGroupIds.concat(editGroupIds)
  const modeGroups = [
    { key: 'create', label: '新图', modes: modes.filter(function (m) { return createGroupIds.indexOf(modeIdOf(m)) >= 0 }) },
    { key: 'edit', label: '改图', modes: modes.filter(function (m) { return editGroupIds.indexOf(modeIdOf(m)) >= 0 }) },
  ]
  const extraModes = modes.filter(function (m) { return knownGroupIds.indexOf(modeIdOf(m)) < 0 })
  if (extraModes.length) modeGroups[0].modes = modeGroups[0].modes.concat(extraModes)
  const orderedModes = modeGroups.reduce(function (acc, group) { return acc.concat(group.modes) }, [])
  return h(React.Fragment, { key: 'create-workspace' }, [
        h('div', { key: 'modes', className: 'iwb-modebar' }, [
          h('div', { key: 'tabs', className: 'iwb-mode-tabs', role: 'tablist', 'aria-label': '创作模式' }, modeGroups.reduce(function (nodes, group, groupIndex) {
            if (!group.modes.length) return nodes
            if (groupIndex > 0 || nodes.length > 0) nodes.push(h('span', { key: 'sep-' + group.key, className: 'iwb-mode-group-sep', 'aria-hidden': true }))
            nodes.push(h('span', { key: 'label-' + group.key, className: 'iwb-mode-group-label' }, group.label))
            group.modes.forEach(function (m) {
              const mid = modeIdOf(m)
              const active = mode === mid
              const index = orderedModes.findIndex(function (x) { return modeIdOf(x) === mid })
              nodes.push(h('button', {
                key: mid, type: 'button', role: 'tab',
                'aria-selected': active,
                tabIndex: active ? 0 : -1,
                className: cx('iwb-mode-tab', active && 'active'),
                title: m.goal || m.label || '',
                onClick: function () { switchMode(mid) },
                onKeyDown: function (ev) {
                  if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return
                  ev.preventDefault()
                  const ids = orderedModes.map(modeIdOf)
                  const nextIndex = (index + (ev.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length
                  switchMode(ids[nextIndex])
                  const tablist = ev.currentTarget.closest('.iwb-mode-tabs')
                  const tabs = tablist ? tablist.querySelectorAll('[role="tab"]') : []
                  if (tabs[nextIndex] && typeof tabs[nextIndex].focus === 'function') tabs[nextIndex].focus()
                },
              }, h('span', { key: 't' }, m.label || mid)))
            })
            return nodes
          }, [])),
          h('div', { key: 'goal', className: 'iwb-mode-goal', title: modeDef.goal || '' }, modeDef.goal || ''),
          v.canStartCompact && !v.quickStart ? h('button', {
            key: 'compact', type: 'button', className: 'iwb-btn small', onClick: v.onCompact,
          }, '精简视图') : null,
          !v.quickStart && h('div', { key: 'panes', className: 'iwb-pane-toggles' }, [
            h('button', {
              key: 'shelf', type: 'button', className: cx('iwb-btn small', mobilePane === 'shelf' && 'active'),
              'aria-expanded': mobilePane === 'shelf',
              onClick: function () { if (onMobilePane) onMobilePane(mobilePane === 'shelf' ? '' : 'shelf') },
            }, [h(Icon, { key: 'i', name: 'layoutGrid', size: 13 }), '素材架']),
            h('button', {
              key: 'inspector', type: 'button', className: cx('iwb-btn small', mobilePane === 'inspector' && 'active'),
              'aria-expanded': mobilePane === 'inspector',
              onClick: function () { if (onMobilePane) onMobilePane(mobilePane === 'inspector' ? '' : 'inspector') },
            }, [h(Icon, { key: 'i', name: 'adjustments', size: 13 }), '参数']),
          ]),
        ]),
        error ? h('div', { key: 'error', className: 'iwb-error-banner-wrap' }, h(IssueNotice, {
          error: error, onRetry: loadAll, copyId: 'create-load-all',
        })) : null,
        loading && !state ? h('div', { key: 'loading', className: 'iwb-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '载入工作台…']) : null,
        h('div', { key: 'workspace', className: cx('iwb-workspace', v.quickStart && 'iwb-quick-workspace', !shelfVisible && 'iwb-workspace-no-shelf', mobilePane === 'shelf' && 'iwb-pane-open-shelf', mobilePane === 'inspector' && 'iwb-pane-open-inspector') }, [
          mobilePane ? h('button', {
            key: 'scrim', type: 'button', className: 'iwb-pane-scrim', 'aria-label': '关闭面板',
            onClick: function () { if (onMobilePane) onMobilePane('') },
          }) : null,
        shelfVisible ? h(MemoShelf, {
          key: 'shelf',
          library: library,
          loading: libLoading || (loading && !library),
          category: shelfCat,
          setCategory: setShelfCat,
          search: shelfSearch,
          setSearch: setShelfSearch,
          targetSlot: targetSlot,
          modeDef: modeDef,
          slots: slots,
          libraryRoot: state && state.paths && state.paths.libraryRoot,
          libraryHasMore: !!(library && Number(library.loaded) < Number(library.total)),
          libraryLoadingMore: libLoadingMore,
          onLoadMoreLibrary: loadMoreLibrary,
          roles: roles,
          history: history,
          onPick: stablePickEntry,
          onPickRole: stableSelectRoleForMode,
          onPickHistory: stablePickHistoryEntry,
          onPickGallery: stablePickGallery,
          onUploadFiles: stableUploadFiles,
          uploading: uploading,
          onManageLibrary: stableManageLibrary,
          toast: showToast,
          onError: stableOnShelfError,
        }) : null,
        !v.quickStart && h(StudioCanvas, {
          key: 'canvas', results: resultsProps, Panel: MemoResultsPanel,
          stage: {
            revealPane: v.revealCreatePane,
            setTargetSlot,
            modeDef: modeDef,
            slots: slots,
            targetSlot: targetSlot,
            aspect: aspect,
            history: history,
            interactiveEdit: !!(providerCap && providerCap.supportsInteractiveEdit),
            onOpenImage: stableOnOpenImage,
            onRemove: stableRemoveRef,
            onUploadFiles: stableUploadFiles,
            onApplyAnnotation: v.onApplyAnnotation,
            onReuseLatest: resultsProps && resultsProps.onReuseParams,
            onCompareLatest: resultsProps && resultsProps.onCompare,
            compareAId: resultsProps && resultsProps.compareAId,
            compareBId: resultsProps && resultsProps.compareBId,
          },
          },
          h(MemoSlotGrid, {
            key: 'slots',
            modeDef: modeDef,
            slots: slots,
            targetSlot: targetSlot,
            setTargetSlot: setTargetSlot,
            onRemove: stableRemoveRef,
            onUploadFiles: stableUploadFiles,
            roles: roles,
            onSelectRole: stableSelectRoleForMode,
            onToggleRoleRef: stableToggleRoleRef,
            onApplyRoleSelection: stableApplyRoleSelection,
            onSetPrimaryRole: stableSetPrimaryRole,
            onRemoveRole: stableRemoveRole,
            hasSavedRolePlan: !!(rolePlansRef.current && rolePlansRef.current[effectiveMode] && rolePlansRef.current[effectiveMode].length),
            onRestoreRolePlan: stableRestoreRolePlan,
            roleOverrides: roleOverrides,
            onRoleOverridesChange: onRoleOverridesChange,
            onAnalyzeRef: stableAnalyzeRef,
            onAnalyzeRefs: stableAnalyzeRefs,
            onDropRef: dropRef,
            onDropRejected: v.onDropRejected,
            undo: v.slotUndo,
            onUndoSlot: v.onUndoSlot,
            onReorderSlot: v.onReorderSlot,
            refCount: refCount,
            maxRefs: maxRefs,
            simple: simpleMode,
            hasShelf: shelfVisible,
          }),
        ),

        h(MemoPromptPanel, {
          key: 'prompt', quickStart: v.quickStart, revealPane: v.revealCreatePane,
          simple: simpleMode,
          modeDef: modeDef,
          editKind: mode === 'edit' ? editKind : '',
          onEditKind: stableSwitchEditKind,
          prompt: prompt,
          setPrompt: setPrompt,
          requirement: requirement,
          defaultRequirement: modeDef.requirement || '',
          setRequirement: updateRequirement,
          onResetRequirement: resetRequirement,
          style: style,
          setStyle: setStyle,
          aspect: aspect,
          setAspect: setAspect,
          resolution: resolution,
          setResolution: setResolution,
          count: count,
          setCount: setCount,
          transparent: transparent,
          setTransparent: setTransparent,
          composition: composition,
          composeLoading: composeLoading,
          composeError: composeError,
          busy: busy,
          job: job,
          onGenerate: stableGenerate,
          onCancel: stableCancel,
          onFillChat: stableFillCurrentToChat,
          onFillChatFull: stableFillCurrentChatFull,
          maxRefs: maxRefs,
          config: config,
          hasKey: v.hasKey,
          onOpenSettings: v.onOpenSettings,
          presets: presets,
          presetId: presetId,
          onSelectPreset: onSelectPreset,
          providerCapabilities: Object.assign({}, providerCap, {
            supportsTransparent: options.supportsTransparent,
            maxImagesPerRequest: options.maxImagesPerRequest || providerCap.maxImagesPerRequest,
          }),
          providerLabel: providerLabel,
          aspects: aspects,
          aspectLabels: aspectLabels,
          resolutions: resolutions,
          templates: templates,
          styles: options.styles || STYLE_PRESETS,
          styleGroups: options.styleGroups || STYLE_GROUP_LABELS,
          styleSamples: options.styleSamples || [],
          promptAssist: options.promptAssist || null,
          onPolishPrompt: typeof v.stableAssistPrompt === 'function' ? v.stableAssistPrompt : null,
          onOpenAssistant: typeof assistantDock.onOpen === 'function' ? assistantDock.onOpen : null,
          assistantReveal: assistantDock.reveal || null,
          project: selectedProject,
          shot: selectedShot,
          onOpenProjectWorkspace: stableOpenProjectModal,
          onClearProjectContext: stableClearProjectContext,
          onOpenPreferences: stableOpenPreferences,
          onApplyTemplate: stableApplyTemplate,
          onSaveTemplate: stableOpenSaveTemplate,
          onToggleTemplateFavorite: stableToggleTemplateFavorite,
          onDeleteTemplate: stableDeleteTemplate,
        }),
      ]),
  ])
}

export { renderCreateWorkspace }
