// iframe 无同源访问能力，只与创建它的 Deck Pane 窗口交换消息。
const pluginId = 'custom.amber-orbit';
const entryMeta = new WeakMap();
const pendingContextMenus = new Map();
let menuSeq = 0;
const pending = new Map();
let sequence = 0;
const rpcTimeout = 6000;
function rpc(method, params = {}) {
  return new Promise((resolve, reject) => {
    const reqId = 'amber-' + (++sequence);
    const timeout = setTimeout(() => {
      pending.delete(reqId);
      reject(new Error('宿主响应超时'));
    }, rpcTimeout);
    pending.set(reqId, message => {
      clearTimeout(timeout);
      pending.delete(reqId);
      if (message.error) reject(new Error(message.error));
      else resolve(message.result);
    });
    parent.postMessage({ type: 'td-rpc-request', pluginId, reqId, method, params }, '*');
  });
}

window.addEventListener('message', event => {
  const msg = event.data;
  if (event.source !== parent || !msg || parent === window) return;
  if (msg.type === 'td-plugin-context' && msg.workspace?.layoutId === pluginId) {
    try { applyContext(msg); }
    catch { parent.postMessage({type:'td-workspace-error'}, '*'); }
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'desktop.shortcutsChanged' && started) {
    onDesktopChange(msg.payload);
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.slotHeight' && started) {
    applySlotHeight(msg.payload);
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.wheel' && started) {
    if (expanded && !expandedHostCardId && !moving) {
      const mode = msg.payload?.deltaMode;
      const unit = mode === 1 ? 32 : mode === 2 ? stack.clientHeight : 1;
      const dy = Number(msg.payload?.deltaY) * unit;
      if (Number.isFinite(dy) && dy !== 0) {
        fromScrolling = true;
        stack.scrollTop += dy;
        reportSlots(true);
      }
    }
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.slotDetached' && started) {
    if (msg.payload?.cardId === activeHostCardId) {
      activeHostCardId = null;
      pane.classList.remove('cardActive');
      stack.classList.remove('cardActive');
      if (expanded) buildAtlas(); else drawPanel();
      reportSlots();
    }
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.toggleExpandCard' && started) {
    const targetId = msg.payload?.cardId;
    if (typeof targetId === 'string' && hostCards.some(c => c.id === targetId)) {
      if (expanded) toggleExpandCard(targetId);
      else if (targetId === activeHostCardId) {
        foldedCardMaximized = !foldedCardMaximized;
        reportSlots();
      }
    }
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.contextMenuResult' && started) {
    handleWorkspaceContextMenuResult(msg.payload);
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.contextMenuAction' && started) {
    handleWorkspaceContextMenuAction(msg.payload);
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.openSearch' && started) {
    if (typeof openWorkspaceSearch === 'function') openWorkspaceSearch();
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.searchChanged' && started) {
    if (isWorkspaceSearchOpen()) requestFileSearch({refreshOnly:true});
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'workspace.overlayChanged') {
    const mode = msg.payload?.mode;
    if (mode === 'none' || mode === 'manual' || mode === 'cardPeek') {
      hostOverlayMode = mode;
    }
    return;
  }
  if (msg.type === 'td-host-event' && msg.pluginId === pluginId &&
      msg.event === 'desktop.iconsVisibilityChanged' && started) {
    if (typeof msg.payload?.visible === 'boolean') {
      desktopIconsVisible = msg.payload.visible;
      if (typeof syncDesktopIconsToggle === 'function') {
        syncDesktopIconsToggle(desktopIconsVisible);
      }
    }
    return;
  }
  if (msg.type === 'td-rpc-response' && msg.pluginId === pluginId) {
    pending.get(msg.reqId)?.(msg);
  }
});

let hostOverlayMode = 'none';
let desktopIconsVisible = null;
let reporting = 0;
function pushVisibleRect(list, el, hostRect, radius) {
  if (!el) return;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return;
  const b = el.getBoundingClientRect();
  if (!b.width || !b.height) return;
  const x = Math.max(0, b.left - hostRect.left);
  const y = Math.max(0, b.top - hostRect.top);
  const width = Math.min(hostRect.width - x, b.right - hostRect.left - x);
  const height = Math.min(hostRect.height - y, b.bottom - hostRect.top - y);
  if (width < 2 || height < 2) return;
  if (radius > 0) list.push({ kind: 'roundedRect', x, y, width, height, radius: Math.min(radius, Math.min(width, height) / 2) });
  else list.push({ kind: 'rect', x, y, width, height });
}
function collectInteractiveShapes(hostRect) {
  const shapes = [];
  const searchOpenNow = typeof isWorkspaceSearchOpen === 'function' && isWorkspaceSearchOpen();
  const dockEditorOpenNow = typeof isDockEditorOpen === 'function' && isDockEditorOpen();
  const modalOpenNow = Boolean(
    (typeof settingsDialog !== 'undefined' && settingsDialog?.open) ||
    (typeof confirmDialog !== 'undefined' && confirmDialog?.open)
  );
  // 全屏模态/搜索/Dock 编辑态需要完整接管点击。
  if (searchOpenNow || dockEditorOpenNow || modalOpenNow) {
    return { fullModal: true, shapes: [{ kind: 'rect', x: 0, y: 0, width: hostRect.width, height: hostRect.height }] };
  }
  const dockRect = dock.getBoundingClientRect();
  const dockRadius = parseFloat(getComputedStyle(dock).borderRadius) || 0;
  if (opened) {
    pushVisibleRect(shapes, q('.ops'), hostRect, 16);
    if (expanded) {
      pushVisibleRect(shapes, q('.indexCol'), hostRect, 16);
      pushVisibleRect(shapes, q('.stack'), hostRect, 16);
    } else {
      pushVisibleRect(shapes, q('.orbit'), hostRect, 24);
      pushVisibleRect(shapes, q('.choose'), hostRect, 18);
      pushVisibleRect(shapes, q('.pane'), hostRect, 20);
    }
    if (typeof settingsMenu !== 'undefined' && settingsMenu && !settingsMenu.hidden) {
      pushVisibleRect(shapes, settingsMenu, hostRect, 14);
    }
    if (typeof addMenu !== 'undefined' && addMenu && !addMenu.hidden) {
      pushVisibleRect(shapes, addMenu, hostRect, 14);
    }
    if (typeof chooseMenu !== 'undefined' && chooseMenu && !chooseMenu.hidden) {
      pushVisibleRect(shapes, chooseMenu, hostRect, 14);
    }
  }
  pushVisibleRect(shapes, dock, hostRect, dockRadius);
  if (!opened && dockRect.width && dockRect.height) {
    for (const node of qa('.magnet, .summon svg')) {
      const box = node.getBoundingClientRect();
      if (box.y < dockRect.y || box.x < dockRect.x || box.right > dockRect.x + dockRect.width) {
        pushVisibleRect(shapes, node, hostRect, 0);
      }
    }
  }
  return { fullModal: false, shapes };
}
function hitRegion() {
  if (parent === window || reporting || suspended) return;
  reporting = requestAnimationFrame(() => {
    reporting = 0;
    const hostRect = host.getBoundingClientRect();
    if (!hostRect.width || !hostRect.height || suspended) return;
    const { fullModal, shapes: interactive } = collectInteractiveShapes(hostRect);
    if (!interactive.length) return;
    const isNativeBg = host.classList.contains('nativeBackground');
    // 透明桌面背景与收起态严格只上报有效 UI 区域，空白处直接穿透至 Windows 桌面；
    // 不透明壁纸展开态下仍用全屏 shapes 吸收点击（防误点背后隐藏图标），同时单独上报 interactiveShapes 避免点背景触发置顶。
    const useSeparateInteractive = opened && !isNativeBg && !fullModal;
    const shapes = useSeparateInteractive
      ? [{ kind: 'rect', x: 0, y: 0, width: hostRect.width, height: hostRect.height }]
      : interactive;
    const payload = useSeparateInteractive
      ? { shapes, interactiveShapes: interactive }
      : { shapes };
    rpc('hitRegion.setShapes', payload).catch(() => showNote('桌面点击区域更新失败'));
  });
}

// 用最新快照合并连续的滚轮和编辑操作，启动请求绝不自动重放。
let saving = false, dirty = false, pageWrite = 0;
// 连续翻面只写入最后的面序。编辑、收起和隐藏时立即提交。
function saveSelection() {
  clearTimeout(pageWrite);
  pageWrite = setTimeout(persist, 360);
}
function flushSelection() {
  if (pageWrite) void persist();
}
window.addEventListener('pagehide', flushSelection);
async function persist() {
  clearTimeout(pageWrite);
  pageWrite = 0;
  if (parent === window) return;
  if (readOnly) return showNote('存档不兼容，已暂停保存以保护原数据');
  dirty = true;
  if (saving) return;
  saving = true;
  while (dirty) {
    dirty = false;
    try {
      await rpc('storage.set', { key: 'orbit', value: snapshot(active) });
    } catch {
      showNote('保存失败，当前更改仅在本次打开时有效');
    }
  }
  saving = false;
}


let lastSlotsSignature = '';
let lastSlotsStructureSignature = '';
let lastPositionsSignature = '';
let expandedHostCardId = null;
let foldedCardMaximized = false;
let scrollSlotRaf = 0;
function scheduleReportSlots() {
  if (parent === window || scrollSlotRaf) return;
  scrollSlotRaf = requestAnimationFrame(() => {
    scrollSlotRaf = 0;
    reportSlots();
  });
}
function reportSlots(fastScroll = false) {
  if (parent === window) return;
  let slots = [];
  const occluders = [];
  const isMoving = typeof moving !== 'undefined' && moving;
  if (!suspended && opened && !isMoving) {
    if (expanded) {
      const vp = stack.getBoundingClientRect();
      if (expandedHostCardId) {
        if (vp.width >= 40 && vp.height >= 40) {
          const cardIdx = hostCards.findIndex(c => c.id === expandedHostCardId);
          const ordinal = cardIdx >= 0 ? String(spaces.length + cardIdx + 1).padStart(2, '0') : undefined;
          const slot = {
            cardId: expandedHostCardId,
            x: Math.round(vp.left),
            y: Math.round(vp.top),
            width: Math.round(vp.width),
            height: Math.round(vp.height),
            expanded: true,
          };
          if (ordinal) slot.ordinal = ordinal;
          slots = [slot];
        }
      } else if (vp.width >= 40 && vp.height >= 40) {
        const anchors = stack.querySelectorAll('.cardSlotBody[data-slot-card-id]');
        const fitMaxHeight = Math.max(40, Math.floor(vp.height - 36));
        if (!fastScroll) sizeCardAnchors(anchors, fitMaxHeight);
        for (const el of anchors) {
          const r = el.getBoundingClientRect();
          if (r.width < 40 || r.height < 40) continue;
          if (r.bottom <= vp.top + 4 || r.top >= vp.bottom - 4) continue;
          // 保留 0.5px 精度并用同一组坐标计算 clipTop/clipBottom，消除分别取整导致的 1px 抖动。
          const x = Math.round(r.left * 2) / 2;
          const y = Math.round(r.top * 2) / 2;
          const h = Math.round(r.height);
          const clipTop = Math.max(0, Math.round((vp.top - y) * 2) / 2);
          const clipBottom = Math.max(0, Math.round((y + h - vp.bottom) * 2) / 2);
          const cardId = el.dataset.slotCardId;
          const cardIdx = hostCards.findIndex(c => c.id === cardId);
          const ordinal = cardIdx >= 0 ? String(spaces.length + cardIdx + 1).padStart(2, '0') : undefined;
          const cardFitMaxHeight = resolveWorkspaceMaxHeight(hostCards[cardIdx], fitMaxHeight);
          const slot = {
            cardId,
            x,
            y,
            width: Math.round(r.width),
            height: h,
            expanded: false,
            frameless: true,
            ...(!hostCards[cardIdx]?.privacy ? {fitMaxHeight: cardFitMaxHeight} : {}),
          };
          if (ordinal) slot.ordinal = ordinal;
          if (clipTop > 0) slot.clipTop = clipTop;
          if (clipBottom > 0) slot.clipBottom = clipBottom;
          slots.push(slot);
        }
      }
    } else if (activeHostCardId) {
      const targetBox = pane.getBoundingClientRect();
      const layoutBox = q('.layout').getBoundingClientRect();
      const maxH = Math.max(40, Math.floor((layoutBox.height || window.innerHeight) - 24));
      const cardIdx = hostCards.findIndex(c => c.id === activeHostCardId);
      const cardMeta = cardIdx >= 0 ? hostCards[cardIdx] : undefined;
      const ordinal = cardIdx >= 0 ? String(spaces.length + cardIdx + 1).padStart(2, '0') : undefined;
      const width = Math.round(targetBox.width);
      const h = foldedCardMaximized
        ? maxH : slotHeight(cardMeta, width, maxH, false);
      const y = Math.round(layoutBox.top + Math.max(0, (layoutBox.height - h) / 2));
      const cardFitMaxHeight = resolveWorkspaceMaxHeight(cardMeta, maxH);
      if (targetBox.width >= 40 && h >= 40) {
        const slot = {
          cardId: activeHostCardId,
          x: Math.round(targetBox.left),
          y,
          width,
          height: h,
          expanded: foldedCardMaximized,
          ...(!foldedCardMaximized && !cardMeta?.privacy ? {fitMaxHeight: cardFitMaxHeight} : {}),
        };
        if (ordinal) slot.ordinal = ordinal;
        slots = [slot];
      }
    }
    // 浮层（个性化弹窗/新增菜单/编辑器）打开时不再清空槽位，而是上报遮挡矩形供宿主精确镂空，避免卡片变成空白。
    const pushOccluder = el => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      occluders.push({
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      });
    };
    if (typeof settingsDialog !== 'undefined' && settingsDialog.open) pushOccluder(settingsDialog);
    if (typeof confirmDialog !== 'undefined' && confirmDialog.open) pushOccluder(confirmDialog);
    if (typeof addMenu !== 'undefined' && addMenu && !addMenu.hidden) pushOccluder(addMenu);
    const openSettingsMenuEl = document.querySelector('#orbital-dice .settingsMenu');
    if (openSettingsMenuEl && !openSettingsMenuEl.hidden) pushOccluder(openSettingsMenuEl);
    const openSearchPanelEl = document.querySelector('#orbital-dice .searchPanel');
    if (openSearchPanelEl && !openSearchPanelEl.hidden) pushOccluder(openSearchPanelEl);
    const openDockEditorEl = document.querySelector('#orbital-dice .dockEditor');
    if (openDockEditorEl && !openDockEditorEl.hidden) pushOccluder(openDockEditorEl);
    if (typeof editor !== 'undefined' && editor && !editor.hidden && !expanded && !pane.classList.contains('cardActive')) pushOccluder(editor);
  }
  rememberSlotRequests(slots);
  const structureSig = JSON.stringify({
    slots: slots.map(s => [s.cardId, s.width, s.height, s.fitMaxHeight, s.expanded, !!s.frameless, s.ordinal || '']),
    occluders,
  });
  const positions = slots.map(s => ({
    cardId: s.cardId,
    x: s.x,
    y: s.y,
    clipTop: s.clipTop || 0,
    clipBottom: s.clipBottom || 0,
  }));
  const posSig = JSON.stringify(positions);
  // 纯滚动位移（可见卡片集合、尺寸与遮挡未变）：走单向零延迟快路径直改宿主 GPU transform，跳过 React 重渲染与 RPC 定时器。
  if (fastScroll && structureSig === lastSlotsStructureSignature && slots.length > 0) {
    if (posSig !== lastPositionsSignature) {
      lastPositionsSignature = posSig;
      parent.postMessage({ type: 'td-workspace-slot-positions', positions }, '*');
    }
    return;
  }
  const sig = JSON.stringify({ slots, occluders });
  if (sig === lastSlotsSignature) return;
  lastSlotsSignature = sig;
  lastSlotsStructureSignature = structureSig;
  lastPositionsSignature = posSig;
  void rpc('workspace.setSlots', { slots, occluders }).catch(() => {});
}

dock.addEventListener('transitionend', hitRegion);
dock.addEventListener('pointerover', hitRegion);
dock.addEventListener('pointerleave', hitRegion);

function rememberContextMenu(id, info) {
  pendingContextMenus.set(id, info);
  while (pendingContextMenus.size > 8) {
    const oldest = pendingContextMenus.keys().next().value;
    pendingContextMenus.delete(oldest);
  }
}

function displayNameFromRename(newName, fallback) {
  const raw = typeof newName === 'string' && newName.trim() ? newName.trim() : fallback;
  const lower = raw.toLowerCase();
  if ((lower.endsWith('.lnk') || lower.endsWith('.url')) && raw.length > 4) {
    return raw.slice(0, -4);
  }
  return raw;
}

function handleWorkspaceContextMenuResult(payload) {
  const ctx = payload?.requestId ? pendingContextMenus.get(payload.requestId) : null;
  if (!ctx) return;
  if (readOnly) {
    showNote('存档不兼容，已暂停修改以保护原数据');
    return;
  }
  if (payload.action === 'created') {
    pendingContextMenus.delete(payload.requestId);
    const created = payload.item;
    if (!created || typeof created.path !== 'string' || !created.path.trim()) return;
    const isDir = created.isDir === true;
    const newItem = entry(created.name, created.path, isDir);
    if (!newItem) {
      showNote('已在桌面新建，因安全策略未自动加入工作区');
      return;
    }
    const newKey = idOf(newItem);
    const alreadyExists = spaces.some(space =>
      space.rows.some(row => row.items.some(item => idOf(item) === newKey)),
    );
    if (alreadyExists) return;
    let targetSi = Number.isInteger(ctx.spaceIndex) && ctx.spaceIndex >= 0 && ctx.spaceIndex < spaces.length
      ? ctx.spaceIndex
      : spaces.findIndex(s => s.name === '临时空间');
    if (targetSi < 0) targetSi = spaces[active] ? active : 0;
    const targetSpace = spaces[targetSi];
    if (!targetSpace) return;
    const row = targetSpace.rows.find(r => !r.sourceId) || targetSpace.rows[0];
    if (!row) return;
    row.items.push(newItem);
    invalidatePanelCache([targetSi]);
    if (expanded) refreshAtlasContent([targetSi]);
    else if (active === targetSi && !activeHostCardId) drawPanel();
    void prepareFaces([targetSi]);
    void persist();
    return;
  }
  if (!ctx.item) return;
  if (payload.action === 'open') {
    pendingContextMenus.delete(payload.requestId);
    void launch(ctx.item);
    return;
  }
  const targetKey = idOf(ctx.item);
  if (payload.action === 'delete') {
    pendingContextMenus.delete(payload.requestId);
    iconCache.delete(targetKey);
    const affected = new Set();
    spaces.forEach((space, si) => {
      for (const row of space.rows) {
        const next = row.items.filter(x => idOf(x) !== targetKey);
        if (next.length !== row.items.length) {
          row.items.splice(0, row.items.length, ...next);
          affected.add(si);
        }
      }
    });
    const nextPins = pins.filter(x => idOf(x) !== targetKey);
    const dockChanged = nextPins.length !== pins.length;
    if (dockChanged) {
      pins.splice(0, pins.length, ...nextPins);
    }
    if (affected.size || dockChanged) {
      invalidatePanelCache([...affected]);
      if (dockChanged) drawDock();
      if (expanded) refreshAtlasContent([...affected]);
      else drawPanel();
      void prepareFaces([...affected]);
      void persist();
    }
    return;
  }
  if (payload.action === 'removed') {
    pendingContextMenus.delete(payload.requestId);
    const space = spaces[ctx.spaceIndex];
    if (!space) return;
    let removed = false;
    for (const row of space.rows) {
      const idx = row.items.findIndex(x => idOf(x) === targetKey);
      if (idx >= 0) {
        row.items.splice(idx, 1);
        removed = true;
      }
    }
    if (removed) {
      invalidatePanelCache([ctx.spaceIndex]);
      if (expanded) refreshAtlasContent([ctx.spaceIndex]);
      else drawPanel();
      void prepareFaces([ctx.spaceIndex]);
      void persist();
      showNote('已从当前工作区移除');
    }
    return;
  }
  if (payload.action === 'renamed' && typeof payload.newPath === 'string' && payload.newPath.trim()) {
    pendingContextMenus.delete(payload.requestId);
    const newPath = payload.newPath.trim();
    const newName = displayNameFromRename(payload.newName, ctx.item.name);
    const affected = new Set();
    const oldIcon = iconCache.get(targetKey);
    const newKey = idOf({ path: newPath, cardId: ctx.item.cardId, itemId: ctx.item.itemId });
    if (oldIcon && newKey !== targetKey) {
      iconCache.delete(targetKey);
      iconCache.set(newKey, oldIcon);
    }
    spaces.forEach((space, si) => {
      for (const row of space.rows) {
        for (const entry of row.items) {
          if (idOf(entry) === targetKey) {
            entry.path = newPath;
            entry.name = newName;
            delete entry.organizeStamp;
            affected.add(si);
          }
        }
      }
    });
    let dockChanged = false;
    for (const pin of pins) {
      if (idOf(pin) === targetKey) {
        pin.path = newPath;
        pin.name = newName;
        dockChanged = true;
      }
    }
    if (affected.size || dockChanged) {
      invalidatePanelCache([...affected]);
      if (dockChanged) drawDock();
      if (expanded) refreshAtlasContent([...affected]);
      else drawPanel();
      void prepareFaces([...affected]);
      void persist();
    }
  }
}

function handleWorkspaceContextMenuAction(payload) {
  const actionId = payload?.actionId;
  if (!actionId) return;
  if (actionId === 'toggleAtlas') {
    if (!moving) transformAtlas(!expanded, expanded ? picked : activeFaceIndex());
  } else if (actionId === 'manage') {
    if (!expanded && !activeHostCardId) edit(false);
  } else if (actionId === 'preferences') {
    openPreferences();
  } else if (actionId === 'hostSettings') {
    void rpc('workspace.action', { action: 'openSettings' }).catch(() => showNote('无法打开全局设置'));
  } else if (actionId === 'winDisplay') {
    void rpc('workspace.action', { action: 'openWindowsSettings', page: 'display' }).catch(() => showNote('无法打开 Windows 显示设置'));
  } else if (actionId === 'winPersonalization') {
    void rpc('workspace.action', { action: 'openWindowsSettings', page: 'personalization' }).catch(() => showNote('无法打开 Windows 个性化'));
  }
}

// 统一拦截跨源 iframe 内非输入区的浏览器原生右键菜单，转交宿主主题化极速菜单。
document.addEventListener('contextmenu', e => {
  const target = e.target;
  if (target && target.closest && target.closest('input, textarea, [contenteditable="true"]')) return;
  if (e.defaultPrevented) return;
  e.preventDefault();
  if (parent === window || suspended || moving) return;
  const entryBtn = target && target.closest ? target.closest('button.entry') : null;
  const meta = entryBtn ? entryMeta.get(entryBtn) : null;
  if (meta && meta.item && typeof meta.item.path === 'string') {
    const sysEntry = isSystemEntry(meta.item);
    if (sysEntry || /^[a-z]:[\\/]/i.test(meta.item.path)) {
      const requestId = 'ctx-' + (++menuSeq);
      rememberContextMenu(requestId, meta);
      if (expanded) mark(meta.spaceIndex);
      void rpc('ui.contextMenu', {
        kind: 'local-path',
        requestId,
        path: meta.item.path,
        isDir: !!meta.item.folder,
        title: meta.item.name,
        x: e.clientX,
        y: e.clientY,
        shiftKey: !!e.shiftKey,
        allowRemove: !readOnly && !sysEntry,
      }).catch(() => showNote('右键菜单不可用'));
      return;
    }
  }
  const actions = [
    { id: 'toggleAtlas', label: expanded ? '合并骰子' : '展开全部', icon: 'eye', primary: true },
  ];
  if (!expanded && !activeHostCardId && opened) {
    actions.push({ id: 'manage', label: '整理入口', icon: 'folder-open' });
  }
  if (!readOnly) {
    actions.push({ id: 'desktopNew', label: '新建', icon: 'folder-plus', builtin: 'desktop-new' });
  }
  actions.push(
    { id: 'preferences', label: '个性化', icon: 'star' },
    { id: 'hostSettings', label: '全局设置', icon: 'refresh' },
    { id: 'winDisplay', label: 'Windows 显示设置', icon: 'monitor', group: 'windows' },
    { id: 'winPersonalization', label: 'Windows 个性化', icon: 'palette', group: 'windows' },
  );
  const requestId = 'ctx-' + (++menuSeq);
  const blankSpaceIndex = !expanded && !activeHostCardId && opened
    ? active
    : (expanded && Number.isInteger(picked) && picked >= 0 && picked < spaces.length ? picked : -1);
  rememberContextMenu(requestId, { kind: 'blank', spaceIndex: blankSpaceIndex });
  void rpc('ui.contextMenu', {
    kind: 'custom',
    requestId,
    title: '琥珀工作区',
    badge: expanded ? '展开' : '聚合',
    x: e.clientX,
    y: e.clientY,
    actions,
  }).catch(() => {});
});
