const iconCache = new Map();
let started = false, suspended = false, readOnly = false, singleClickOpen = false, lastEntries, lastEntriesRef;
let desktopRequest, themeSignature;

function setSuspended(value) {
  if (suspended === value) return;
  suspended = value;
  if (!value) {
    if (opened) schedule();
    hitRegion();
    reportSlots();
    return;
  }
  cancelEntryDrag();
  flushSelection();
  finishTrip?.();
  cancelAnimationFrame(dockFrame);
  cancelAnimationFrame(reporting);
  reporting = 0;
  clearTimeout(timer);
  reportSlots();
  q('.feedback').hidden = true;
  for (const app of apps) {
    clearTimeout(app.end);
    app.classList.remove('run');
  }
  hover(null);
  pauseScene();
  invalidatePanelCache();
  if (!opened) q('.layout').classList.add('off');
}

function applyContext(msg) {
  const {workspace,themeTokens} = msg;
  singleClickOpen = workspace.singleClickOpen === true;
  if (workspace.overlayMode === 'none' || workspace.overlayMode === 'manual' || workspace.overlayMode === 'cardPeek') {
    hostOverlayMode = workspace.overlayMode;
  }
  const signatureTokens=JSON.stringify(themeTokens || {});
  if(themeSignature!==signatureTokens){
    themeSignature=signatureTokens;
    for (const [key,value] of Object.entries(themeTokens || {})) {
      if (/^--td-[a-z0-9-]+$/i.test(key) && typeof value === 'string') {
        document.documentElement.style.setProperty(key,value);
      }
    }
    if(started)applyPalette(settingsDialog.open?draftPalette:preferences.palette);
  }
  if (Array.isArray(workspace.entries) && started && workspace.entries === lastEntriesRef && !workspace.cards) {
    // 引用未变跳过重序列化
  }
  const list = workspace.entries || [];
  if (Array.isArray(workspace.cards)) {
    const prevCardsSig = JSON.stringify(hostCards);
    // 防御性过滤已隐藏卡片及默认仅由胶囊/设置窗承载的 reminder-board
    hostCards = workspace.cards.filter(c => c && !c.hidden && c.pluginTypeId !== 'reminder-board');
    forgetRemovedSlots(hostCards);
    if (activeHostCardId && !hostCards.some(c => c.id === activeHostCardId)) {
      activeHostCardId = null;
    }
    if (started && prevCardsSig !== JSON.stringify(hostCards)) {
      mesh = geometry(Math.max(4, faceCount()));
      const fi = activeFaceIndex();
      modelPosition = fi;
      attitude = target(fi);
      drawPanel();
      if (expanded) buildAtlas();
      else if (opened && !busy && !suspended) schedule();
      reportSlots();
    }
  }
  const hostPalette = typeof workspace.options?.palette === 'string' && Object.hasOwn(palettes, workspace.options.palette)
    ? workspace.options.palette : undefined;
  if (hostPalette && started && !settingsDialog.open && preferences.palette !== hostPalette) {
    preferences.palette = hostPalette;
    applyPalette(hostPalette);
  }
  const signature = workspace.entries === lastEntriesRef && lastEntries !== undefined ? lastEntries : JSON.stringify(list);
  if (!started) {
    loadPreviews(msg.config?.previews);
    loadOriginalIcons(msg.config?.icons);
    const state = msg.config?.orbit;
    if (validState(state)) {
      skipInitialOrganize = state.version === 3;
      if (state.version === 2) {
        // 从旧版含多级下拉/通用卡污染的存档平滑升级：重置为 4 个扁平类型分区，Dock 默认留空等用户自添。
        spaces = fresh();
        active = 0;
        pins = state.manualPins ? state.pins : [];
        manualPins = !!state.manualPins;
      } else {
        spaces = state.spaces;
        active = Number.isInteger(state.active) && spaces[state.active] ? state.active : 0;
        pins = state.manualPins ? state.pins : [];
        manualPins = !!state.manualPins;
      }
      preferences=state.preferences;
      showPips = state.showPips === true;
    } else if (state != null) {
      readOnly = true;
      showNote('存档不兼容，仅临时显示默认布局，原存档已保留');
    }
    if (hostPalette) preferences.palette = hostPalette;
    reconcile(list);
    start();
  } else if (signature !== lastEntries) {
    cancelEntryDrag();
    finishTrip?.();
    reconcile(list);
    invalidatePanelCache();
    // 更新时同时撤销失效的入口，编辑中的点击不能再指向旧对象。
    drawPanel();
    drawDock();
    refreshIcons(new Set([...iconCache.keys()]));
    if (expanded) { buildAtlas(); jump(picked,false); }
    void prepareFaces();
  }
  const becameVisible = suspended || lastEntries === undefined;
  lastEntries = signature;
  lastEntriesRef = workspace.entries;
  setSuspended(!workspace.visible || document.hidden);
  if (!baselineReady && !desktopRequest && (preferences.enabled || (becameVisible && !suspended))) void loadDesktop();
  hitRegion();
  reportSlots();
}

function start() {
  started = true;
  for(const space of spaces) space.view = faceView(space);
  preferences=normalizePreferences(preferences,spaces.length);
  if(!Object.hasOwn(palettes,preferences.palette))preferences.palette='amber';
  applyPalette(preferences.palette);
  previewDesktopBackground(preferences.nativeBackground);
  mesh = geometry(Math.max(4, faceCount()));
  applyModel(preferences.model);
  drawPanel(); drawDock(); openScene();
  void prepareFaces();
  const observer = new ResizeObserver(hitRegion);
  observer.observe(host);
  observer.observe(dock);
  window.addEventListener('resize', hitRegion);
}

// 单独打开入口文件可离线试用动效。示例仅在顶层页面生成，不会进入宿主存储或启动接口。
if (parent === window) {
  const sample = fresh();
  const demos = art.map(([name], i) => ({name, path: 'demo:' + i, folder: false}));
  sample[0].rows[0].items = [0, 6, 1, 7, 2, 8, 9, 3, 10, 11].map(i => demos[i]);
  sample[1].rows[0].items = [demos[4]];
  sample[2].rows[0].items = [demos[5]];
  sample[3].rows[0].items = [demos[2], demos[3]];
  spaces = sample;
  pins = demos.slice(0, 6);
  start();
}
