// 展开视图把一面的多行平铺展示。移动时以整面为单位去重，保留其他面上的独立引用。
function planEntryMove(all, from, to, key, preferredRow) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return null;
  const source = all[from]?.rows, target = all[to]?.rows;
  if (!source?.length || !target?.length) return null;
  const matchesKey = t => idOf(t) === key;
  const item = source.flatMap(row => row.items).find(matchesKey);
  if (!item) return null;
  const owns = row => !!item.cardId && row.sourceId === item.cardId;
  const present = target.find(row => row.items.some(matchesKey));
  const destination = target.find(owns) || present || target[preferredRow] || target.find(row => !row.sourceId) || target[0];
  function update(row, add) {
    const keep = row.items.filter(t => !matchesKey(t));
    if (add) {
      const index = row.items.findIndex(matchesKey);
      // 手动移动后即归用户管理，撤销之前的智能整理不应再移除它。
      let picked = index < 0 ? item : row.items[index];
      if (picked.organizeStamp != null) {
        const {organizeStamp, ...manual} = picked;
        picked = manual;
      }
      keep.splice(index < 0 ? keep.length : index, 0, picked);
    }
    const result = {...row, items:keep};
    // 仅改所属容器的排除表。移出后重新同步不能回弹，移回时恢复自动跟踪。
    if (owns(row)) {
      const excluded = new Set(row.excluded);
      if (add) excluded.delete(item.itemId);
      else excluded.add(item.itemId);
      result.excluded = [...excluded];
    }
    return result;
  }
  return {
    source: source.map(row => update(row, false)),
    target: target.map(row => update(row, row === destination)),
    merged: !!present
  };
}

// 速度按秒计算，触及边缘时渐进加速，越出窗口后不再滚动。
function entryEdgeSpeed(coord, start, end) {
  if (coord < start || coord > end || end <= start) return 0;
  const edge = Math.min(62, (end-start)/4);
  const near = Math.min(coord-start, end-coord);
  if (near >= edge) return 0;
  return (coord-start < end-coord ? -1 : 1) * 900 * (1-near/edge) ** 2;
}

let entryDrag = null, suppressEntryClick = false;
function isEntryDragging() { return entryDrag !== null; }

function isOverDock(x, y) {
  const r = dock.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const padPx = 16;
  return x >= r.left - padPx && x <= r.right + padPx && y >= r.top - padPx && y <= r.bottom + padPx;
}

// 使用一行虚拟分区表示 Dock，只在全部入口合法、容量足够后一次提交。
const dockSource = -1;
function planEntryBatch(all, dockItems, entries, to, preferredRow) {
  const dockIndex = all.length;
  const valid = i => i === dockSource || (Number.isInteger(i) && i >= 0 && i < all.length);
  if (!entries.length || !valid(to)) return null;
  const target = to === dockSource ? dockIndex : to;
  const draft = all.map(s => ({rows:s.rows}));
  draft.push({rows:[{items:dockItems}]});
  const touched = new Set(), seen = new Set();
  let count = 0, merged = 0;
  for (const {from, item} of entries) {
    if (!item || !valid(from)) return null;
    if (from === to) continue;
    const key = idOf(item), ref = JSON.stringify([from,key]);
    if (seen.has(ref)) continue;
    seen.add(ref);
    const source = from === dockSource ? dockIndex : from;
    const next = planEntryMove(draft, source, target, key, from === dockSource ? preferredRow : undefined);
    if (!next) return null;
    draft[source].rows = next.source;
    draft[target].rows = next.target;
    if (from !== dockSource) touched.add(from);
    if (next.merged) merged++;
    count++;
  }
  if (!count) return null;
  const nextPins = draft[dockIndex].rows[0].items;
  if (nextPins.length > 8) return {overflow:nextPins.length - 8};
  if (to !== dockSource) touched.add(to);
  return {draft, indices:[...touched], nextPins, count, merged};
}

function commitEntryBatch(entries, to) {
  const next = planEntryBatch(spaces, pins, entries, to, !expanded && to === active ? openRow : 0);
  if (!next) return;
  if (next.overflow) return showNote('Dock 最多 8 项，还需腾出 '+next.overflow+' 个位置，本次未移动');
  clearEntrySelection();
  for (const i of next.indices) spaces[i].rows = next.draft[i].rows;
  if (next.nextPins !== pins) {
    pins = next.nextPins;
    manualPins = true;
    drawDock();
  }
  refreshAtlasContent(next.indices);
  if (expanded && to !== dockSource) mark(to);
  void persist();
  const where = to === dockSource ? 'Dock' : '「'+spaces[to].name+'」';
  showNote('已移至 '+where+' · '+next.count+' 项'+(next.merged ? '，合并重复 '+next.merged+' 项' : ''));
}

// 保留按钮与源分区的对应关系，避免同一路径在多个面上的独立入口被误选。
const entrySelection = new Map();
let entryAnchor = null, selectionNotice = null, selectionObserver = null;
function dragEntryFor(button) {
  if (!button?.isConnected) return null;
  if (dock.contains(button)) {
    const item = pins[apps.indexOf(button)];
    return item ? {button,from:dockSource,item} : null;
  }
  if (expanded ? !stack.contains(button) : activeHostCardId || !panel.contains(button)) return null;
  const meta = entryMeta.get(button);
  if (!meta || !spaces[meta.spaceIndex]) return null;
  return {button,from:meta.spaceIndex,item:meta.item};
}
function currentEntry(entry) {
  const now = dragEntryFor(entry.button);
  return now?.item === entry.item && now.from === entry.from;
}
function deselectEntry(button) {
  button.classList.remove('entrySelected');
  button.removeAttribute('aria-pressed');
  entrySelection.delete(button);
}
function clearEntrySelection() {
  selectionObserver?.disconnect();
  selectionNotice?.remove();
  for (const button of entrySelection.keys()) deselectEntry(button);
  entryAnchor = null;
}
function checkEntrySelection() {
  if ([...entrySelection.values()].every(currentEntry)) return;
  cancelEntryDrag();
}
function selectEntry(entry, extend, additive) {
  const {button, from} = entry;
  const inDock = from === dockSource;
  if (entryAnchor && (!currentEntry(entryAnchor) || (entryAnchor.from === dockSource) !== inDock)) clearEntrySelection();
  let selected = [entry];
  if (extend && entryAnchor) {
    const buttons = inDock ? apps : [...(expanded ? stack : panel).querySelectorAll('button.entry')];
    const start = buttons.indexOf(entryAnchor.button), end = buttons.indexOf(button);
    if (start >= 0 && end >= 0) selected = buttons.slice(Math.min(start,end),Math.max(start,end)+1).map(dragEntryFor).filter(Boolean);
    if (!additive) for (const b of entrySelection.keys()) deselectEntry(b);
  } else {
    entryAnchor = entry;
    if (!extend && entrySelection.has(button)) {
      deselectEntry(button);
      selected = [];
    }
  }
  for (const item of selected) {
    entrySelection.set(item.button,item);
    item.button.classList.add('entrySelected');
    item.button.setAttribute('aria-pressed','true');
  }
  if (!entrySelection.size) return clearEntrySelection();
  selectionNotice ||= node('div','entrySelectionCount');
  selectionNotice.setAttribute('role','status');
  selectionNotice.textContent = '已选 '+entrySelection.size+' 项　·　拖动移至目标　·　Esc 取消';
  if (!selectionNotice.isConnected) host.append(selectionNotice);
  // 仅多选期间观察局部 DOM；宿主刷新、换页或切换视图后立即清理过期选择。
  selectionObserver ||= new MutationObserver(checkEntrySelection);
  selectionObserver.observe(inDock ? dock : expanded ? stack : panel,{childList:true,subtree:true});
}

function isOverPane(x, y) {
  if (expanded || activeHostCardId) return false;
  const r = pane.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function entryDropIndex(x,y) {
  if (!expanded) return isOverPane(x, y) ? active : -1;
  const hit = document.elementFromPoint(x,y);
  if (!hit) return -1;
  if (indexView.contains(hit)) return [...indexView.querySelectorAll('button.spaceIndexEntry')].indexOf(hit.closest('.indexRow')?.querySelector('button.spaceIndexEntry'));
  const sheet = hit.closest('.sheet');
  if (sheet?.dataset.cardSlotSection) return -1;
  return [...stack.children].indexOf(sheet);
}

function highlightEntryDrop(i, on) {
  if (i < 0) return;
  if (!expanded) {
    pane.classList.toggle('entryTarget', Boolean(on));
    return;
  }
  stack.children[i]?.classList.toggle('entryTarget', on);
  indexView.querySelectorAll('button.spaceIndexEntry')[i]?.classList.toggle('entryTarget', on);
}

function highlightDockDrop(on) {
  dock.classList.toggle('entryTarget', Boolean(on));
}

function scrollEntryEdge(d, now) {
  if (!expanded) return false;
  const rail = indexView.getBoundingClientRect();
  const overRail = d.x >= rail.left && d.x <= rail.right && d.y >= rail.top && d.y <= rail.bottom;
  const area = overRail ? indexView : stack;
  const rect = overRail ? rail : area.getBoundingClientRect();
  if (d.x < rect.left || d.x > rect.right) return false;
  const across = overRail && area.scrollWidth > area.clientWidth;
  const speed = across ? entryEdgeSpeed(d.x, rect.left, rect.right) : entryEdgeSpeed(d.y, rect.top, rect.bottom);
  if (!speed) return false;
  const prop = across ? 'scrollLeft' : 'scrollTop';
  const before = area[prop];
  area[prop] += Math.sign(speed) * Math.max(1, Math.abs(speed) * Math.min(34, now-d.time)/1000);
  return area[prop] !== before;
}

function positionEntryDrag(now) {
  const d = entryDrag;
  if (!d?.ghost) return;
  d.frame = 0;
  const overDock = !d.fromDock && isOverDock(d.x, d.y);
  const scrolling = !overDock && scrollEntryEdge(d, now);
  d.time = now;
  const hit = overDock ? -1 : entryDropIndex(d.x, d.y);
  const to = d.entries.every(entry => entry.from === hit) ? -1 : hit;
  if (d.overDock !== overDock || d.to !== to) {
    highlightEntryDrop(d.to, false);
    highlightDockDrop(overDock);
    d.overDock = overDock;
    d.to = to;
    if (!overDock) highlightEntryDrop(to, true);
    if (d.fromDock) {
      d.label.textContent = to >= 0 ? '移回 ' + spaces[to].name : '拖到上方工作区移回';
    } else if (overDock) {
      const size = new Set([...pins.map(idOf), ...d.entries.map(entry => idOf(entry.item))]).size;
      d.label.textContent = size > 8 ? 'Dock 还需腾出 '+(size-8)+' 个位置' : '移至 Dock';
    } else if (to >= 0) {
      d.label.textContent = '移至 ' + spaces[to].name;
    } else {
      d.label.textContent = expanded ? '拖到其他工作区或 Dock' : '拖到底部 Dock';
    }
  }
  const x = Math.max(4, Math.min(innerWidth - d.width - 4, d.x - 32));
  const y = Math.max(4, Math.min(innerHeight - d.height - 4, d.y - d.height / 2));
  d.ghost.style.transform = 'translate3d('+x+'px,'+y+'px,0)';
  if (scrolling) d.frame = requestAnimationFrame(positionEntryDrag);
}

function trackEntryDrag(e) {
  const d = entryDrag;
  if (!d || d.id !== e.pointerId) return;
  d.x = e.clientX; d.y = e.clientY;
  if (!d.ghost) {
    if (Math.hypot(d.x-d.startX, d.y-d.startY) < d.threshold) return;
    suppressEntryClick = true;
    fromScrolling = false;
    for (const entry of d.entries) entry.button.classList.add('entryOrigin');
    host.classList.add('entryDragging');
    d.ghost = node('div','entryGhost');
    d.ghost.setAttribute('aria-hidden','true');
    const caption = node('div','');
    d.label = node('small','',d.fromDock ? '拖到上方工作区移回' : (expanded ? '拖到其他工作区或 Dock' : '拖到底部 Dock'));
    caption.append(node('b','',d.entries.length > 1 ? '移动 '+d.entries.length+' 项' : d.item.name), d.label);
    d.ghost.append(icon(d.item), caption);
    if (d.entries.length > 1) {
      d.ghost.classList.add('entryGhostBatch');
      d.ghost.append(node('strong','',String(d.entries.length)));
    }
    host.append(d.ghost);
    d.width = d.ghost.offsetWidth;
    d.height = d.ghost.offsetHeight;
    d.time = performance.now();
  }
  if (e.cancelable) e.preventDefault();
  if (!d.frame) d.frame = requestAnimationFrame(positionEntryDrag);
}

function finishEntryDrag(e) {
  const d = entryDrag;
  if (!d || (e && e.pointerId !== d.id)) return;
  if (e) trackEntryDrag(e);
  entryDrag = null;
  const notify = () => host.dispatchEvent(new Event('entrydragend'));
  if (d.button.hasPointerCapture(d.id)) d.button.releasePointerCapture(d.id);
  if (!e) suppressEntryClick = true;
  // 普通点击要等浏览器派发 click 后再让宿主替换按钮。
  if (!d.ghost) {
    if (e && (d.extend || d.additive)) {
      suppressEntryClick = true;
      if (currentEntry(d)) selectEntry(d, d.extend, d.additive);
    } else if (e) clearEntrySelection();
    if (e) setTimeout(notify,0);
    else notify();
    return;
  }
  cancelAnimationFrame(d.frame);
  d.ghost.remove();
  highlightEntryDrop(d.to, false);
  highlightDockDrop(false);
  pane.classList.remove('entryTarget');
  for (const entry of d.entries) entry.button.classList.remove('entryOrigin');
  host.classList.remove('entryDragging');
  try {
    if (!e || moving || suspended || readOnly || !d.entries.every(currentEntry)) return;
    if (!d.fromDock && isOverDock(e.clientX,e.clientY)) return commitEntryBatch(d.entries,dockSource);
    const to = entryDropIndex(e.clientX,e.clientY);
    if (to >= 0 && (expanded || d.fromDock)) commitEntryBatch(d.entries,to);
  } finally { notify(); }
}

function cancelEntryDrag() { finishEntryDrag(null); clearEntrySelection(); }

document.addEventListener('pointerdown', e => {
  if (entryDrag || (e.isTrusted && !e.isPrimary)) return;
  suppressEntryClick = false;
  if (e.button !== 0) return;
  const button = e.target.closest?.('.dock .app, button.entry');
  const source = dragEntryFor(button);
  if (!source || moving || suspended || readOnly || !editor.hidden || !form.hidden) {
    clearEntrySelection();
    return;
  }
  checkEntrySelection();
  const additive = e.ctrlKey || e.metaKey, extend = e.shiftKey;
  if (!additive && !extend && !entrySelection.has(button)) clearEntrySelection();
  const entries = entrySelection.has(button) ? [...entrySelection.values()] : [source];
  entryDrag = {...source,entries,additive,extend,fromDock:source.from === dockSource,
    id:e.pointerId,to:-1,overDock:false,startX:e.clientX,startY:e.clientY,
    threshold:e.pointerType === 'touch' ? 10 : 6,frame:0};
  // 只在沙箱内捕获指针，不使用会把文件路径带出沙箱的系统拖放。
  try { button.setPointerCapture(e.pointerId); } catch { /* 合成事件可能没有活跃指针。 */ }
}, true);
document.addEventListener('pointermove',trackEntryDrag,{capture:true,passive:false});
document.addEventListener('pointerup',finishEntryDrag,true);
for (const name of ['pointercancel','lostpointercapture']) {
  document.addEventListener(name, e => {
    if (entryDrag?.id === e.pointerId && (name === 'pointercancel' || e.target === entryDrag.button)) cancelEntryDrag();
  },true);
}
document.addEventListener('dragstart', e => {
  if (e.target.closest?.('.entry, .dock .app')) e.preventDefault();
});
document.addEventListener('click', e => {
  if (!suppressEntryClick) {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey) return;
    const entry = dragEntryFor(e.target.closest?.('.dock .app, button.entry'));
    if (!entry) return;
    if (!moving && !suspended && !readOnly && editor.hidden && form.hidden) selectEntry(entry,e.shiftKey,e.ctrlKey||e.metaKey);
  }
  suppressEntryClick = false;
  e.preventDefault();
  e.stopImmediatePropagation();
},true);
document.addEventListener('keydown', e => {
  if (!entryDrag) suppressEntryClick = false;
  if (!entryDrag && !entrySelection.size) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    cancelEntryDrag();
  }
},true);
window.addEventListener('blur',cancelEntryDrag);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelEntryDrag()});
