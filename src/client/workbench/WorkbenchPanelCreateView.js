// 图片创作工作区视图：从 WorkbenchPanel 拆出的纯渲染片段。
import { cx } from '../shared/api.js'
import { STYLE_GROUP_LABELS, STYLE_PRESETS } from '../shared/constants.js'
import { React, h } from '../shared/react.js'
import { Icon } from '../shared/ui.js'

function renderCreateWorkspace(v) {
  const { MemoPromptPanel, MemoResultsPanel, MemoShelf, MemoSlotGrid, aspect, aspectLabels, aspects, busy, compareA, composeError, composeLoading, composition, config, count, editKind, effectiveMode, error, history, historyFavOnly, historyLoading, historyLoadingMore, historyMore, historyQuery, historyTotal, historyView, job, libLoading, libLoadingMore, library, loadAll, loadMoreHistory, loadMoreLibrary, loading, maxRefs, mode, modeDef, modeLabel, modes, options, presets, presetId, onSelectPreset, projects, prompt, providerCap, providerLabel, refCount, refreshHistory, requirement, resetRequirement, resolution, resolutions, rolePlansRef, roles, selectedProject, setAspect, setCount, setHistoryFavOnly, setHistoryQuery, setPrompt, setResolution, setShelfCat, setShelfSearch, setStyle, setTargetSlot, setTransparent, shelfCat, shelfSearch, shelfVisible, showToast, simpleMode, slots, stableAnalyzeRef, stableAnalyzeRefs, stableAnalyzeReference, stableApplyRoleSelection, stableBatchReview, stableApplyTemplate, stableOpenPreferences, stableAssistPrompt, stableCancel, stableCompareHistory, stableCreativeChat, stableDeleteHistory, stableDeleteTemplate, stableDownloadHistory, stableFillCurrentToChat, stableFillRecordToChat, stableGenerate, stableManageLibrary, stableOnOpenImage, stableOnShelfError, stableOpenProjectModal, stableOpenReview, stableOpenRoleRef, stableOpenSaveAsset, stableOpenSaveTemplate, stablePickEntry, stablePickGallery, stablePickHistoryEntry, stableRemoveRef, stableRemoveRole, stableRestoreRolePlan, stableRetryHistory, stableReuseParams, stableReuseRecord, stableSelectProject, stableSelectRoleForMode, stableSetHistoryBaseline, stableSetPrimaryRole, stableSwitchEditKind, stableToggleFavorite, stableToggleRoleRef, stableToggleTemplateFavorite, stableUploadFiles, stableViewPrompt, state, style, switchMode, targetSlot, templates, transparent, updateRequirement, uploading } = v
  const modeIdOf = function (m) { return m && typeof m === 'object' ? (m.id || '') : String(m || '') }
  const createGroupIds = ['free', 'character', 'pose']
  const editGroupIds = ['edit', 'wardrobe']
  const knownGroupIds = createGroupIds.concat(editGroupIds)
  const modeGroups = [
    { key: 'create', label: '画新图', modes: modes.filter(function (m) { return createGroupIds.indexOf(modeIdOf(m)) >= 0 }) },
    { key: 'edit', label: '改现有图', modes: modes.filter(function (m) { return editGroupIds.indexOf(modeIdOf(m)) >= 0 }) },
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
              }, [h(Icon, { key: 'i', name: m.icon || 'sparkles', size: 14 }), h('span', { key: 't' }, m.label || mid)]))
            })
            return nodes
          }, [])),
          h('div', { key: 'goal', className: 'iwb-mode-goal', title: modeDef.goal || '' }, modeDef.goal || ''),
        ]),
        error ? h('div', { key: 'error', className: 'iwb-error-banner' }, [
          h('span', { key: 't' }, '加载失败：' + error),
          h('button', { key: 'b', type: 'button', className: 'iwb-btn small', onClick: loadAll }, '重试'),
        ]) : null,
        loading && !state ? h('div', { key: 'loading', className: 'iwb-loading' }, [h('span', { key: 's', className: 'iwb-spinner' }), '载入工作台…']) : null,
        h('div', { key: 'workspace', className: cx('iwb-workspace', !shelfVisible && 'iwb-workspace-no-shelf') }, [
        shelfVisible ? h(MemoShelf, {
          key: 'shelf',
          library: library,
          loading: libLoading || (loading && !library),
          category: shelfCat,
          setCategory: setShelfCat,
          search: shelfSearch,
          setSearch: setShelfSearch,
          targetSlot: targetSlot,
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
              refCount: refCount,
              maxRefs: maxRefs,
              simple: simpleMode,
              hasShelf: shelfVisible,
            }),
            !simpleMode ? h('details', { key: 'tips', className: 'iwb-tips' }, [
              h('summary', { key: 't', className: 'iwb-tips-title' }, modeLabel + ' · 使用提示'),
              h('div', { key: 'g', className: 'iwb-tips-grid' }, [
                ['槽位', '先点中间参考槽位，再点左侧素材；再次点击同一素材可移除。'],
                ['原图', '局部修改 / 风格重绘 / 换装需要“原图”，可以从本地素材或上传添加。'],
                [providerLabel, '最多 ' + maxRefs + ' 张参考图；单次请求 ' + (Number(providerCap.maxImagesPerRequest) || 1) + ' 张，多张会按任务拆分。'],
                ['提示词', '完整提示词过长时会自动压缩为精简版发送，可在右侧预览。'],
              ].map(function (x) {
                return h('div', { key: x[0], className: 'iwb-tip' }, [h('b', { key: 'b' }, x[0]), h('span', { key: 's' }, x[1])])
              })),
            ]) : null,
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
          promptAssist: options.promptAssist || null,
          project: selectedProject,
          projects: projects,
          onSelectProject: stableSelectProject,
          onOpenProjectManager: stableOpenProjectModal,
          onAssist: stableAssistPrompt,
          onCreativeChat: stableCreativeChat,
          onOpenPreferences: stableOpenPreferences,
          onApplyTemplate: stableApplyTemplate,
          onSaveTemplate: stableOpenSaveTemplate,
          onToggleTemplateFavorite: stableToggleTemplateFavorite,
          onDeleteTemplate: stableDeleteTemplate,
        }),
      ]),
        h(MemoResultsPanel, {
          key: 'results',
          history: historyView,
          job: job,
          onReuse: stableReuseRecord,
          onFillChat: stableFillRecordToChat,
          onOpenImage: stableOnOpenImage,
          onRefresh: refreshHistory,
          onFavorite: stableToggleFavorite,
          onDelete: stableDeleteHistory,
          onReuseParams: stableReuseParams,
          onRetry: stableRetryHistory,
          onRetrySuggestion: stableRetryHistory,
          autoThumb: !(config && config.defaults && config.defaults.autoOrganizeThumbnail === false),
          busy: busy,
          query: historyQuery,
          onQueryChange: setHistoryQuery,
          favoriteOnly: historyFavOnly,
          onFavoriteOnlyChange: setHistoryFavOnly,
          loading: historyLoading,
          total: historyTotal,
          hasMore: historyMore,
          loadingMore: historyLoadingMore,
          onLoadMore: loadMoreHistory,
          onDownload: stableDownloadHistory,
          onSaveAsset: stableOpenSaveAsset,
          onUseAsRoleRef: stableOpenRoleRef,
          onSetBaseline: stableSetHistoryBaseline,
          onCompare: stableCompareHistory,
          onViewPrompt: stableViewPrompt,
          onReview: stableOpenReview,
          onAnalyzeReference: stableAnalyzeReference,
          onBatchReview: stableBatchReview,
          compareAId: compareA ? compareA.id : '',
        }),
      ])
}

export { renderCreateWorkspace }
