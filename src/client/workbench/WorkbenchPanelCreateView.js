// 图片创作工作区视图：从 WorkbenchPanel 拆出的纯渲染片段。
import { cx } from '../shared/api.js'
import { STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { React, h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'
import { CreateStage } from './CreateStage.js'

function renderCreateWorkspace(v) {
  const { MemoPromptPanel, MemoResultsPanel, MemoShelf, MemoSlotGrid, mobilePane, onMobilePane, dropRef, aspect, aspectLabels, aspects, busy, compareA, composeError, composeLoading, composition, config, count, editKind, effectiveMode, error, history, historyFavOnly, historyLoading, historyLoadingMore, historyMore, historyQuery, historyTotal, historyView, job, libLoading, libLoadingMore, library, loadAll, loadMoreHistory, loadMoreLibrary, loading, maxRefs, mode, modeDef, modeLabel, modes, options, presets, presetId, onSelectPreset, projects, prompt, providerCap, providerLabel, refCount, refreshHistory, requirement, resetRequirement, resolution, resolutions, resultsProps, rolePlansRef, roles, selectedProject, setAspect, setCount, setHistoryFavOnly, setHistoryQuery, setPrompt, setResolution, setShelfCat, setShelfSearch, setStyle, setTargetSlot, setTransparent, shelfCat, shelfSearch, shelfVisible, showToast, simpleMode, slots, stableAnalyzeRef, stableAnalyzeRefs, stableAnalyzeReference, stableApplyRoleSelection, stableBatchReview, stableApplyTemplate, stableOpenPreferences, stableCancel, stableCompareHistory, stableDeleteHistory, stableDeleteTemplate, stableDownloadHistory, stableFillCurrentToChat, stableFillCurrentChatFull, stableFillRecordToChat, stableGenerate, stableManageLibrary, stableOnOpenImage, stableOnShelfError, stableOpenProjectModal, stableOpenReview, stableOpenRoleRef, stableOpenSaveAsset, stableOpenSaveTemplate, stablePickEntry, stablePickGallery, stablePickHistoryEntry, stableRemoveRef, stableRemoveRole, stableRestoreRolePlan, stableRetryHistory, stableReuseParams, stableReuseRecord, stableSelectProject, stableSelectRoleForMode, stableSetHistoryBaseline, stableSetPrimaryRole, stableSwitchEditKind, stableToggleFavorite, stableToggleRoleRef, stableToggleTemplateFavorite, stableUploadFiles, stableViewPrompt, state, style, switchMode, targetSlot, templates, transparent, updateRequirement, uploading } = v
  const assistantDock = options && options.assistantDock ? options.assistantDock : {}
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
          h('div', { key: 'panes', className: 'iwb-pane-toggles' }, [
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
        error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
          h('span', { key: 't' }, '加载失败：' + error),
          h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
        ]) : null,
        loading && !state ? h('div', { key: 'loading', className: 'iwb-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '载入工作台…']) : null,
        h('div', { key: 'workspace', className: cx('iwb-workspace', !shelfVisible && 'iwb-workspace-no-shelf', mobilePane === 'shelf' && 'iwb-pane-open-shelf', mobilePane === 'inspector' && 'iwb-pane-open-inspector') }, [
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
        h('main', { key: 'canvas', className: 'iwb-canvas' }, [
          h('div', { key: 'canvas-inner', className: 'iwb-canvas-inner' }, [
            h(CreateStage, {
              key: 'stage',
              modeDef: modeDef,
              slots: slots,
              targetSlot: targetSlot,
              aspect: aspect,
              history: history,
              onOpenImage: stableOnOpenImage,
              onRemove: stableRemoveRef,
              onUploadFiles: stableUploadFiles,
              uploading: uploading,
              onReuseLatest: resultsProps && resultsProps.onReuseParams,
              onCompareLatest: resultsProps && resultsProps.onCompare,
              compareAId: resultsProps && resultsProps.compareAId,
              compareBId: resultsProps && resultsProps.compareBId,
            }),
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
              onAnalyzeRef: stableAnalyzeRef,
              onAnalyzeRefs: stableAnalyzeRefs,
              onDropRef: dropRef,
              refCount: refCount,
              maxRefs: maxRefs,
              simple: simpleMode,
              hasShelf: shelfVisible,
            }),
          ]),
        ]),
        h(MemoPromptPanel, {
          key: 'prompt',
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
          onOpenAssistant: typeof assistantDock.onOpen === 'function' ? assistantDock.onOpen : null,
          assistantReveal: assistantDock.reveal || null,
          project: selectedProject,
          projects: projects,
          onSelectProject: stableSelectProject,
          onOpenProjectWorkspace: stableOpenProjectModal,
          onOpenPreferences: stableOpenPreferences,
          onApplyTemplate: stableApplyTemplate,
          onSaveTemplate: stableOpenSaveTemplate,
          onToggleTemplateFavorite: stableToggleTemplateFavorite,
          onDeleteTemplate: stableDeleteTemplate,
        }),
      ]),
      resultsProps && MemoResultsPanel ? h('div', { key: 'results-dock', className: 'iwb-results-dock' },
        h(MemoResultsPanel, Object.assign({}, resultsProps, { collapsible: true, compact: true }))) : null,
  ])
}

export { renderCreateWorkspace }
