// 槽位高度只在当前工作区内存中生效。展开和聚合使用不同的宽度与边框，互不复用。
const slotMeasurements = new Map();
const slotRequests = new Map();

function slotKey(cardId, frameless) {
  return (frameless ? 'list/' : 'face/') + cardId;
}

function resolveWorkspaceMaxHeight(card, limit) {
  const wsMax = Number.isFinite(card?.workspaceMaxHeight) && card.workspaceMaxHeight >= 120
    ? Math.round(card.workspaceMaxHeight)
    : undefined;
  return wsMax !== undefined ? Math.min(limit, wsMax) : limit;
}

function slotHeight(card, width, limit, frameless) {
  const wsPref = Number.isFinite(card?.workspacePreferredHeight) && card.workspacePreferredHeight >= 120
    ? Math.round(card.workspacePreferredHeight)
    : undefined;
  const effectiveLimit = resolveWorkspaceMaxHeight(card, limit);
  const fallback = wsPref !== undefined
    ? wsPref
    : (Number.isFinite(card?.preferredHeight) && card.preferredHeight >= 120
      ? Math.round(card.preferredHeight) : (frameless ? 320 : 360));
  const measurement = card && !card.privacy && slotMeasurements.get(slotKey(card.id, frameless));
  if (measurement && measurement.width === width && measurement.fitMaxHeight === effectiveLimit) {
    return Math.min(effectiveLimit, measurement.height);
  }
  return Math.min(effectiveLimit, fallback);
}

function rememberSlotRequests(slots) {
  slotRequests.clear();
  for (const slot of slots) {
    if (slot.fitMaxHeight && !slot.expanded) slotRequests.set(slot.cardId, slot);
  }
}

function applySlotHeight(payload) {
  if (!payload || suspended || !opened || moving) return;
  const { cardId, width, height, frameless, fitMaxHeight } = payload;
  const request = slotRequests.get(cardId);
  if (!request || !!request.frameless !== frameless || expanded !== frameless ||
      request.width !== width || request.fitMaxHeight !== fitMaxHeight ||
      !Number.isInteger(height) || height < 40 || height > fitMaxHeight) return;
  if (expanded ? !!expandedHostCardId : foldedCardMaximized || activeHostCardId !== cardId) return;
  const key = slotKey(cardId, frameless);
  slotMeasurements.set(key, { width, height, fitMaxHeight });
  if (request.height !== height) scheduleReportSlots();
}

function forgetRemovedSlots(cards) {
  const keep = new Set();
  for (const card of cards) {
    if (card.privacy) continue;
    keep.add(slotKey(card.id, true));
    keep.add(slotKey(card.id, false));
  }
  for (const key of slotMeasurements.keys()) if (!keep.has(key)) slotMeasurements.delete(key);
}

// 展开后上方分区切换视图、改变图标大小或换行都会推动下方卡片。只在有卡片时观察。
let sheetObserver;
function watchSheetHeights() {
  sheetObserver?.disconnect();
  if (!expanded || !hostCards.length) return;
  sheetObserver ||= new ResizeObserver(() => {
    if (expanded && !moving && !suspended) scheduleReportSlots();
  });
  for (const sheet of stack.children) sheetObserver.observe(sheet);
}

function sizeCardAnchors(anchors, limit) {
  // 先读所有宽度，再批量设置高度，避免读写交错导致逐张强制排版。
  const widths = Array.from(anchors, el => Math.round(el.getBoundingClientRect().width));
  const cards = new Map(hostCards.map(card => [card.id,card]));
  anchors.forEach((el, i) => {
    const height = slotHeight(cards.get(el.dataset.slotCardId), widths[i], limit, true) + 'px';
    if (el.style.height !== height) el.style.height = height;
  });
}
