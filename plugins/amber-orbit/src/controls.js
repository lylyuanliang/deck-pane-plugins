function showNote(label){
 if (suspended) return;
 const tip=q('.feedback');tip.textContent=label;tip.hidden=false;clearTimeout(timer);timer=setTimeout(()=>tip.hidden=true,2600)
}
function button(label, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  b.onclick = onClick;
  return b;
}
const iconItems = new WeakMap();
function icon(item) {
  const i = badge(item.name);
  const el = document.createElement('span');
  if (parent === window && i >= 0) {
    el.innerHTML = ico(i);
    return el.firstChild;
  }
  el.className = 'ico glyph';
  el.textContent = item.folder ? '▰' : (Array.from(item.name)[0] || '·').toUpperCase();
  el.style.setProperty('--hue', (item.name.charCodeAt(0) * 37) % 360);
  iconItems.set(el, item);
  const key = importedIcon(item) || iconCache.get(idOf(item));
  if (key) {
    const img = new Image();
    img.className = 'ico';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.onerror = () => {
      const fallback = iconCache.get(idOf(item));
      if (fallback && img.src !== fallback) img.src = fallback;
      else img.replaceWith(el);
    };
    iconItems.set(img, item);
    img.src = key;
    return img;
  }
  return el;
}

const itemsDomCache = new Map();
function invalidatePanelCache(indices) {
  if (!indices) {
    itemsDomCache.clear();
    return;
  }
  for (const idx of indices) itemsDomCache.delete(idx);
}

// 只更新可见图标，保留输入焦点、动画和编辑器的滚动位置。
function refreshIcons(changed) {
  invalidatePanelCache();
  for (const node of qa('.ico')) {
    const item = iconItems.get(node);
    if (item && changed.has(idOf(item)) && !importedIcon(item)) {
      node.replaceWith(icon(item));
    }
  }
}

const launching = new Set();
async function launch(item, source) {
  const key = idOf(item);
  if (launching.has(key)) return;
  const i = pins.findIndex(t => idOf(t) === key);
  const b = apps[i];
  if (source) fx(source, [{transform:'scale(.82)'},{transform:'translateY(-10px) scale(1.1)',offset:.48},{transform:'none'}],400);
  if (b) {
 clearTimeout(b.end);b.classList.add('run');
 b.querySelector('.bounce').getAnimations().forEach(a=>{a.currentTime=0});
 for(const [j,other] of qa('.app').entries()){
  if(other===b)continue;
  const d=Math.abs(i-j);fx(other.querySelector('.bounce'),[{transform:'none'},{transform:'translateY(-'+(9/d)+'px)'},{transform:'none'}],360,d*52)
 }
 b.end=setTimeout(()=>b.classList.remove('run'),1200)
  }
  if (parent === window) return showNote('请在 Deck Pane 中启动');
  launching.add(key);
  try {
    const params = item.cardId ? {cardId:item.cardId, itemId:item.itemId}
      : {path:item.path, openFolder:item.folder};
    await rpc('shell.launch', params);
  } catch (error) {
    showNote(error.message === '宿主响应超时' ? '启动结果未知，请检查程序是否已打开' : '启动失败，请检查路径和权限');
  } finally {
    launching.delete(key);
  }
}
const editor = q('.editor');
let refreshCandidates;
function closeEditor() {
  refreshCandidates = null;
  const wasOpen = !editor.hidden;
  editor.hidden = true;
  editor.replaceChildren();
  if (wasOpen) reportSlots();
}
function drawPanel() {
  closeEditor();
  const s = spaces[active];
 form.hidden=true;q('.rename').hidden=false;q('.top strong').hidden=false;
 q('.top strong').textContent=s.name;
 q('.count').textContent=pad(active+1)+' / '+pad(faceCount());
 menu.value = activeHostCardId ? 'card:' + activeHostCardId : String(active);
 renderChooser();
 pane.classList.toggle('cardActive', !!activeHostCardId);
 const create=q('.newFace');
 create.disabled=spaces.length>=20;
 create.title=create.disabled?'已达 20 个分区（仍可新建卡片）':'新增整理分区或卡片';
 const removeFace=q('.removeFace');
 if(removeFace){
  removeFace.disabled=!!activeHostCardId || spaces.length<=4;
  removeFace.title=activeHostCardId?'请先切换到工作区分区再移除':removeFace.disabled?'正四面体/立体骰子至少需要 4 个面':'仅移除当前分组（不删除硬盘文件或卡片）';
 }
 updateHeader();
  panel.replaceChildren();
  pane.classList.toggle('single', s.rows.length === 1);
  if (s.rows.length === 1) openRow = 0;
  let currentBox=null;
  s.rows.forEach(({title, items}, i) => {
    const expanded = openRow === i;
    const b = button(title, 'strip', () => { openRow = expanded ? -1 : i; drawPanel(); });
    b.setAttribute('aria-expanded', String(expanded));
    const count = document.createElement('small');
    count.textContent = items.length + ' 项　' + (expanded ? '⌃' : '⌄');
    b.append(count);
    if (s.rows.length > 1) panel.append(b);
    if (!expanded) return;
    if (items.length) {
      if (s.rows.length === 1) {
        currentBox = itemsDomCache.get(active);
        if (!currentBox) {
          currentBox = buildItems(active, items);
          itemsDomCache.set(active, currentBox);
        }
      } else {
        currentBox = buildItems(active, items);
      }
      panel.append(currentBox);
    }
    else panel.append(button('＋ 添加软件、文件或文件夹', 'empty', () => edit(false)));
  });
  const area=q('.viewBar');
  area.replaceChildren();
  viewTools(active,currentBox,area,s.rows[openRow]?.items);
  q('.top .tally')?.remove();
  q('.top').append(node('span','tally',contents(active).length+' 项'));
}

// 整理时点击候选项切换选中状态，重新选中会排到最后。
function edit(isDock) {
  if (isDock) {
    if (typeof toggleDockEditor === 'function') toggleDockEditor();
    return;
  }
  if (moving || expanded) return;
  if (!opened) openScene();
  const rows = spaces[active].rows;
  if (openRow < 0) openRow = 0;
  const row = rows[openRow];
  const items = row.items;
  const available = unique([...items, ...library()]);
  editor.hidden = false;
  editor.innerHTML = '<header><strong></strong><button class="finish">完成</button></header>' +
    '<input class="filter" placeholder="搜索名称或路径" aria-label="搜索入口">' +
    '<div class="results"></div><form class="manual"><input required placeholder="粘贴本机完整路径" aria-label="本机路径">' +
    '<label><input type="checkbox">目录</label><button>添加</button></form>';
  const filter = q('.filter'), results = q('.results');
  q('.finish').onclick = drawPanel;
  function toggle(item) {
    toggleItem(items, item, row);
    invalidatePanelCache([active]);
    void prepareFaces();
    persist();
    refresh();
  }
  function refresh() {
    q('.editor strong').textContent = row.title + ' · ' + items.length + ' 项';
    const scroll = results.scrollTop;
    results.replaceChildren();
    for (const item of available) {
      if (!(item.name + (item.path || '')).toLowerCase().includes(filter.value.toLowerCase())) continue;
      const index = items.findIndex(x => idOf(x) === idOf(item));
      const b = button('', 'option', () => toggle(item));
      b.setAttribute('aria-pressed', String(index >= 0));
      b.title = item.path || item.name;
      const label = document.createElement('span');
      label.textContent = item.name;
      b.append(icon(item), label, index >= 0 ? pad(index+1) : '＋');
      results.append(b);
    }
    if (!results.childElementCount) results.textContent = '可粘贴本机路径，或在桌面卡片里添加入口';
    results.scrollTop = scroll;
  }
  refreshCandidates = () => {
    if (!filter.isConnected) return;
    available.splice(0,available.length,...unique([...items,...library()]));
    refresh();
  };
  void loadDesktop().then(refreshCandidates);
  filter.oninput = refresh;
  const manual = q('.manual');
  bindAction(manual, () => {
    const [path, folder] = manual.elements;
    const item = entry('', path.value.trim().replace(/^"|"$/g,''), folder.checked);
    if (!item) return showNote('请输入包含盘符的完整路径');
    if (items.some(x => idOf(x) === idOf(item))) return showNote('该入口已存在');
    if (!available.some(x => idOf(x) === idOf(item))) available.unshift(item);
    filter.value = ''; path.value = ''; results.scrollTop = 0;
    toggle(item);
  });
  refresh();
  reportSlots();
}
q('.manage').onclick = () => edit(false);
const pinsBtn = q('.pins');
if (pinsBtn) pinsBtn.onclick = () => edit(true);
function selectUnified(i, kind = 'turn', speed = [0, 0]) {
 const total = faceCount();
 if (!total) return;
 const prevFace = activeFaceIndex();
 const wrapped = wrapIndex(i, total);
 if (wrapped < spaces.length) {
  const wasCard = !!activeHostCardId;
  activeHostCardId = null;
  active = wrapped;
  openRow = 0;
  pane.classList.remove('cardActive');
  drawPanel();
  if (wasCard) reportSlots();
  if (motion() && prevFace !== wrapped) fx(panel, [{ opacity: .04, transform: 'translateX(18px)' }, { opacity: .55, transform: 'translateX(3px)' }], pigment.duration * (kind === 'grow' ? .62 : kind === 'flick' ? .5 : .39));
  if (!opened) openScene(); else settle(kind, speed);
  if (kind === 'grow') void persist();
  else if (prevFace !== wrapped) saveSelection();
 } else {
  const card = hostCards[wrapped - spaces.length];
  if (!card) return;
  const switchedCard = activeHostCardId !== card.id;
  if (switchedCard) foldedCardMaximized = false;
  activeHostCardId = card.id;
  pane.classList.add('cardActive');
  menu.value = 'card:' + card.id;
  syncChooserActive();
  if (!opened) openScene(); else settle(kind, speed);
  reportSlots();
 }
}
function selectHostCard(cardId) {
 const ci = hostCards.findIndex(c => c.id === cardId);
 if (ci < 0) return;
 selectUnified(spaces.length + ci);
}
function selectFaceByUnifiedIndex(idx) {
 selectUnified(idx);
}
function currentUnifiedIndex() {
 return activeFaceIndex();
}
function choose(i, kind = 'turn', speed = [0, 0]) {
 selectUnified(i, kind, speed);
}
const addWrap=q('.addWrap'),addMenu=q('.addMenu'),menuNewZone=q('.menuNewZone'),menuOpenGallery=q('.menuOpenGallery');
const closeAddMenu=()=>{if(addMenu){addMenu.hidden=true;q('.newFace').setAttribute('aria-expanded','false');hitRegion();reportSlots()}};
const createSpace=()=>{
 closeAddMenu();
 if(spaces.length>=20)return showNote('已达 20 个整理分区上限');
 const n=spaces.length+1;
 spaces.push({view:faceView(),name:'工作区 '+pad(n),rows:[{title:'常用入口',items:[]}]});
 invalidatePanelCache();
 prior=mesh;mesh=geometry(Math.max(4,faceCount()));
 if(expanded){
  active=n-1;
  expandedHostCardId=null;
  activeHostCardId=null;
  buildAtlas();
  jump(n-1,true);
  updateHeader();
  void prepareFaces();
  void persist();
  showNote('已新增工作区「工作区 '+pad(n)+'」');
 }else{
  choose(n-1,'grow');
 }
};
q('.newFace').onclick=e=>{
 e.stopPropagation();
 if(!addMenu){createSpace();return}
 if(typeof closeSettingsMenu==='function')closeSettingsMenu();
 const open=!addMenu.hidden;
 if(!open && typeof closeDockEditor==='function')closeDockEditor();
 addMenu.hidden=open;
 q('.newFace').setAttribute('aria-expanded',String(!open));
 hitRegion();
 reportSlots();
 if(!open && menuNewZone){
  menuNewZone.disabled=spaces.length>=20;
  menuNewZone.focus();
 }
};
if(menuNewZone)menuNewZone.onclick=createSpace;
if(menuOpenGallery)menuOpenGallery.onclick=()=>{
 closeAddMenu();
 if(parent===window)return showNote('请在 Deck Pane 中打开卡片画廊');
 void rpc('workspace.action',{action:'openGallery'}).catch(()=>showNote('打开卡片画廊失败'));
};
document.addEventListener('pointerdown',e=>{if(addMenu&&!addMenu.hidden&&!addWrap?.contains(e.target))closeAddMenu()});
// sandbox="allow-scripts"（无 allow-modals）下原生 window.confirm() 会被静默拦截并恒返 false，统一使用页内模态确认框。
// 注意：controls.js 早于 views.js 执行，此处直接用 document.createElement，避免触发 const node 的 TDZ。
const confirmDialog = document.createElement('dialog');
confirmDialog.className = 'confirmDialog';
confirmDialog.innerHTML =
 '<div class="confirmHead"><strong class="confirmTitle"></strong></div>' +
 '<p class="confirmDesc"></p>' +
 '<div class="confirmFoot">' +
 '<button type="button" class="confirmCancel">取消</button>' +
 '<button type="button" class="confirmOk">确认删除</button>' +
 '</div>';
host.append(confirmDialog);
let confirmResolver = null;
function askConfirm(title, desc, okLabel = '确认删除') {
 if (confirmDialog.open) return Promise.resolve(false);
 confirmDialog.querySelector('.confirmTitle').textContent = title;
 confirmDialog.querySelector('.confirmDesc').textContent = desc;
 confirmDialog.querySelector('.confirmOk').textContent = okLabel;
 return new Promise(resolve => {
  confirmResolver = resolve;
  confirmDialog.showModal();
  hitRegion();
  reportSlots();
  confirmDialog.querySelector('.confirmOk').focus();
 });
}
function settleConfirm(accepted) {
 const done = confirmResolver;
 confirmResolver = null;
 if (confirmDialog.open) confirmDialog.close();
 hitRegion();
 reportSlots();
 if (done) done(accepted);
}
confirmDialog.querySelector('.confirmCancel').onclick = () => settleConfirm(false);
confirmDialog.querySelector('.confirmOk').onclick = () => settleConfirm(true);
confirmDialog.oncancel = e => { e.preventDefault(); settleConfirm(false); };
confirmDialog.onclose = () => {
 if (confirmResolver) {
  const done = confirmResolver;
  confirmResolver = null;
  reportSlots();
  done(false);
 }
};

async function removeWorkspaceFace(index) {
 if (readOnly) { showNote('当前布局只读'); return false; }
 if (!Number.isInteger(index) || !spaces[index]) return false;
 if (spaces.length <= 4) { showNote('立体骰子至少需要保留 4 个整理分区'); return false; }
 const removed = spaces[index];
 const removedItems = removed.rows.flatMap(r => r.items);
 if (removed.name === '临时空间' && removedItems.length > 0) {
  showNote('「临时空间」内仍有 ' + removedItems.length + ' 项内容，请先移出后再删除');
  return false;
 }
 const desc = removedItems.length > 0
  ? '其中的 ' + removedItems.length + ' 项内容将自动移回「临时空间」，不会删除硬盘文件。'
  : '仅移除该分组，不会删除硬盘文件。';
 if (!(await askConfirm('确认删除工作区「' + removed.name + '」？', desc, '确认删除'))) return false;
 if (!spaces[index] || spaces[index] !== removed || spaces.length <= 4) return false;

 let tempIdx = spaces.findIndex((s, i) => i !== index && s.name === '临时空间');
 if (removedItems.length > 0) {
  if (tempIdx < 0) {
   spaces.push({ view: faceView(), name: '临时空间', rows: [{ title: '临时空间', items: [] }] });
   tempIdx = spaces.length - 1;
  }
  const targetRow = spaces[tempIdx].rows[0];
  targetRow.items = unique([...targetRow.items, ...removedItems]);
 }
 spaces.splice(index, 1);
 const adjustedTemp = tempIdx >= 0 ? (tempIdx > index ? tempIdx - 1 : tempIdx) : 0;
 const remapTarget = t => t === index ? adjustedTemp : (t > index ? t - 1 : t);
 if (preferences && typeof preferences === 'object') {
  const nextPrefs = {
   ...preferences,
   target: remapTarget(Number(preferences.target) || 0),
   rules: Array.isArray(preferences.rules)
    ? preferences.rules.map(r => ({ ...r, target: remapTarget(Number(r.target) || 0) }))
    : [],
  };
  preferences = normalizePreferences(nextPrefs, spaces.length);
 } else {
  preferences = normalizePreferences(preferences, spaces.length);
 }
 invalidatePanelCache();
 if (active === index) active = Math.min(index, spaces.length - 1);
 else if (active > index) active--;
 if (picked === index) picked = Math.min(index, spaces.length - 1);
 else if (picked > index) picked--;
 prior = mesh;
 mesh = geometry(Math.max(4, faceCount()));
 activeHostCardId = null;
 expandedHostCardId = null;
 reportSlots();
 drawPanel();
 render();
 updateHeader();
 if (expanded) buildAtlas();
 void prepareFaces();
 void persist();
 showNote(
  removedItems.length > 0
   ? '已删除「' + removed.name + '」，' + removedItems.length + ' 项内容已移回「临时空间」'
   : '已删除分区「' + removed.name + '」',
 );
 return true;
}
async function deleteHostCard(card) {
 if (!card || readOnly) return;
 if (parent === window) return showNote('请在 Deck Pane 中删除卡片');
 if (!(await askConfirm('确认删除卡片「' + card.title + '」？', '删除后将从当前桌面与所有主题中移除。', '确认删除'))) return;
 void rpc('workspace.action', { action: 'deleteCard', cardId: card.id }).catch(() => showNote('删除卡片失败'));
}
const removeFaceBtn=q('.removeFace');
if(removeFaceBtn)removeFaceBtn.onclick=()=>{ void removeWorkspaceFace(active); };
q('.rename').onclick=()=>{
 form.hidden=false;q('.rename').hidden=true;q('.top strong').hidden=true;
 input.value=spaces[active].name;input.focus();input.select()
};
// 沙箱只有 allow-scripts，不能依靠表单的原生提交事件。
function bindAction(group, save) {
  const submit = group.querySelector('button');
  submit.type = 'button';
  submit.onclick = save;
  group.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') {
      e.preventDefault();
      save();
    }
  };
}
bindAction(form, () => {
 if(!input.value.trim())return;
 spaces[active].name=input.value.trim();drawPanel();schedule();persist()
});
input.onkeydown=e=>{if(e.key==='Escape')drawPanel()};
function closeChooseMenu() {
 if (!chooseMenu || chooseMenu.hidden) return;
 chooseMenu.hidden = true;
 chooseMenu.classList.remove('dropUp');
 chooseBtn?.setAttribute('aria-expanded', 'false');
 hitRegion();
}
function syncChooserActive() {
 if (!chooseBtn || !chooseMenu) return;
 const ordEl = chooseBtn.querySelector('.chooseOrd');
 const textEl = chooseBtn.querySelector('.chooseText');
 let ordText = '';
 let labelText = '';
 if (activeHostCardId) {
  const ci = hostCards.findIndex(c => c.id === activeHostCardId);
  if (ci >= 0) {
   ordText = pad(spaces.length + ci + 1);
   labelText = hostCards[ci].title;
  }
 } else if (spaces[active]) {
  ordText = pad(active + 1);
  labelText = spaces[active].name;
 }
 if (ordEl) ordEl.textContent = ordText;
 if (textEl) textEl.textContent = labelText;
 const currentVal = menu.value;
 for (const opt of chooseMenu.querySelectorAll('.chooseOption')) {
  const hit = opt.dataset.value === currentVal;
  opt.setAttribute('aria-selected', String(hit));
  opt.classList.toggle('current', hit);
 }
}
function renderChooser() {
 if (!chooseMenu) return;
 chooseMenu.replaceChildren();
 const addGroup = (title, items) => {
  if (!items.length) return;
  const heading = document.createElement('div');
  heading.className = 'chooseGroup';
  heading.setAttribute('role', 'presentation');
  heading.textContent = title;
  chooseMenu.append(heading);
  for (const item of items) {
   const btn = document.createElement('button');
   btn.type = 'button';
   btn.className = 'chooseOption cursor-interaction';
   btn.setAttribute('role', 'option');
   btn.dataset.value = item.value;
   const ord = document.createElement('i');
   ord.textContent = item.ord;
   const label = document.createElement('span');
   label.textContent = item.label;
   btn.append(ord, label);
   if (item.privacy) {
    const tag = document.createElement('small');
    tag.textContent = '锁';
    btn.append(tag);
   }
   btn.onclick = e => {
    e.stopPropagation();
    closeChooseMenu();
    menu.value = item.value;
    if (item.value.startsWith('card:')) selectHostCard(item.value.slice(5));
    else choose(Number(item.value));
   };
   chooseMenu.append(btn);
  }
 };
 addGroup('工作区', spaces.map((g, i) => ({ ord: pad(i + 1), label: g.name, value: String(i), privacy: false })));
 if (hostCards.length) {
  addGroup('卡片', hostCards.map((c, ci) => ({ ord: pad(spaces.length + ci + 1), label: c.title, value: 'card:' + c.id, privacy: !!c.privacy })));
 }
 syncChooserActive();
}
function toggleChooseMenu() {
 if (!chooseMenu || !chooseBtn || moving) return;
 if (!chooseMenu.hidden) {
  closeChooseMenu();
  return;
 }
 renderChooser();
 const r = chooseBtn.getBoundingClientRect();
 const spaceBelow = window.innerHeight - r.bottom - 16;
 const spaceAbove = r.top - 16;
 const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
 chooseMenu.classList.toggle('dropUp', openUp);
 const avail = Math.max(140, Math.min(480, (openUp ? spaceAbove : spaceBelow) - 8));
 chooseMenu.style.maxHeight = Math.round(avail) + 'px';
 chooseMenu.hidden = false;
 chooseBtn.setAttribute('aria-expanded', 'true');
 hitRegion();
 const currentOpt = chooseMenu.querySelector('.chooseOption.current');
 if (currentOpt) currentOpt.scrollIntoView({ block: 'nearest' });
}
if (chooseBtn) {
 chooseBtn.onclick = e => {
  e.stopPropagation();
  toggleChooseMenu();
 };
}
document.addEventListener('pointerdown', e => {
 if (chooseMenu && !chooseMenu.hidden && !chooseWrap?.contains(e.target)) closeChooseMenu();
});
document.addEventListener('keydown', e => {
 if (!chooseMenu || chooseMenu.hidden) return;
 if (e.key === 'Escape') {
  e.preventDefault();
  e.stopPropagation();
  closeChooseMenu();
  chooseBtn?.focus();
  return;
 }
 if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
  e.preventDefault();
  e.stopPropagation();
  const opts = [...chooseMenu.querySelectorAll('.chooseOption')];
  if (!opts.length) return;
  const idx = Math.max(0, opts.indexOf(document.activeElement));
  const fallback = opts.findIndex(o => o.classList.contains('current'));
  const base = document.activeElement?.classList?.contains('chooseOption') ? idx : Math.max(0, fallback);
  const next = (base + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
  opts[next].focus();
 }
}, true);
q('.prev').onclick=()=>selectFaceByUnifiedIndex(currentUnifiedIndex()-1);
q('.next').onclick=()=>selectFaceByUnifiedIndex(currentUnifiedIndex()+1);
const closest=q=>mesh.faces.reduce((best,f)=>rot(q,f.d)[2]>rot(q,best.d)[2]?f:best).i;
function hoverFace(e){
 if(opening||busy)return;
 const i=pointerFace(e);
 if(i===hovered)return;
 hovered=i;tip.hidden=i===-1;
 if(i!==-1)tip.textContent=faceLabel(i);
 orbit.classList.toggle('hot',i!==-1);schedule()
}
cv.onpointerleave=()=>{if(!drag&&!opening&&!busy){tip.hidden=true;hovered=-1;orbit.classList.remove('hot');schedule()}};
cv.onpointerdown=e=>{
 if(drag||e.button!==0||!opened||moving||expanded)return;
 const hit=pointerFace(e);stop();busy=false;cv.setPointerCapture(e.pointerId);
 const box=cv.getBoundingClientRect();
 drag={cx:box.x+box.width/2,cy:box.y+box.height/2,width:cv.clientWidth,x:e.clientX,y:e.clientY,id:e.pointerId,q:attitude,hit,past:[[e.timeStamp,e.clientX,e.clientY,modelPosition]]};
 orbit.classList.add('hot');schedule()
};
function track(e){
 if(!isDie())return trackModel(e);
 const k=3.95/drag.width;
 attitude=quat(turn((drag.y-e.clientY)*k,(e.clientX-drag.x)*k),drag.q);
 const samples=drag.past;
 samples.push([e.timeStamp,e.clientX,e.clientY]);
 while(samples.length>2&&samples[1][0]<e.timeStamp-80)samples.shift()
}
cv.onpointermove=e=>{
 if(!drag){if(e.pointerType!=='touch')hoverFace(e);return}
 if(drag.id!==e.pointerId)return;
 track(e);schedule();
};
cv.onpointercancel=cv.onlostpointercapture=()=>{if(drag){drag=null;settle()}};
cv.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 track(e);
 const click=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6;
 const [ts,x,y,startPos]=drag.past[0],dt=Math.max(24,e.timeStamp-ts),hit=drag.hit;
 drag=null;
 if(click){if(hit!==-1)choose(hit);else settle();return}
 if(!isDie()){
  const extra=motion()?Math.max(-2,Math.min(2,(modelPosition-startPos)*95/dt)):0;
  choose(nearestModel(extra),Math.abs(extra)>.5?'flick':'turn');return;
 }
 const k=3.95*124*pigment.inertia/(cv.clientWidth*dt);
 let speed=[(y-e.clientY)*k,(e.clientX-x)*k];const mag=Math.hypot(...speed);
 if(mag>.28&&motion()){
  speed=scale(speed,Math.min(1,2.84/mag));
  const hit=closest(quat(turn(...speed),attitude));
  choose(hit,'flick',speed)
 }else choose(closest(attitude))
};
cv.addEventListener('wheel',e=>{
 if(e.ctrlKey||drag||!opened||moving||expanded)return;
 const dy=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
 if(Math.abs(dy)<3)return;
 e.preventDefault();
 if(e.timeStamp-lastWheel<320)return;
 lastWheel=e.timeStamp;selectUnified(activeFaceIndex()+Math.sign(dy))
},{passive:false});
function openScene(){
 stop();opened=true;drag=null;
  host.classList.remove('folded');q('header').inert=false;hitRegion();reportSlots();
 q('.layout').classList.remove('off');q('.layout').inert=false;
 summon.setAttribute('aria-expanded','true');modelLabel();
 fx(summon.querySelector('svg'),[{transform:'scale(.8)'},{transform:'scale(1.24) rotate(-20deg)'},{transform:'scale(1)'}],440);
 settle('intro')
}
function hideScene(){
 flushSelection();
 stop();opened=false;drag=null;busy=false;
 if (typeof closeSettingsMenu === 'function') closeSettingsMenu();
 if (typeof closeAddMenu === 'function') closeAddMenu();
 closeChooseMenu?.();
 if (typeof isWorkspaceSearchOpen === 'function' && isWorkspaceSearchOpen() && typeof closeWorkspaceSearch === 'function') {
  closeWorkspaceSearch();
 }
 if (typeof isDockEditorOpen === 'function' && isDockEditorOpen() && typeof closeDockEditor === 'function') {
  closeDockEditor();
 }
  host.classList.add('folded');q('header').inert=true;hitRegion();reportSlots();
 q('.layout').inert=true;
 summon.setAttribute('aria-expanded','false');modelLabel();
 if(rm()){q('.layout').classList.add('off');return}
 if(isDie())cast(true);
 const id=sceneId,a=summon.getBoundingClientRect(),b=cv.getBoundingClientRect(),x=a.left+a.width*.5-b.left-b.width*.5,y=a.top+a.height*.5-b.top-b.height*.5;
 for(const node of [pane,q('.aura'),dial,q('.floor'),q('.halo'),q('.choose'),spark]){
  node.getAnimations().forEach(a=>a.cancel());
  fx(node,[{opacity:1},{opacity:0,transform:'scale(.8)',offset:.56},{opacity:0}],415)
 }
 const out=isDie()?'translate('+x+'px,'+y+'px) scale(.07) rotate(180deg)':modelMotions[modelId][0];
 const collapse=fx(cv,[{transform:'none'},{transform:out,opacity:0}],410,0,'cubic-bezier(.55,.03,.81,.65)');
 if (!collapse) {q('.layout').classList.add('off');return}
 collapse.onfinish=()=>{if(id===sceneId&&!opened)q('.layout').classList.add('off')}
}

q('.replay').onclick=openScene;
function handleSceneKeys(e){
 if(!editor.hidden){ if(e.key==='Escape')drawPanel();return }
 if(e.target.closest('select,input,form'))return;
 // Esc 不触发收起骰子（仅点击 Dock 骰子图标才收起）；置顶/覆盖态退出统一由 window 监听处理。
 if(opened&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();selectUnified(activeFaceIndex()+(e.key==='ArrowLeft'?-1:1))}
};
let apps = [];
function drawDock() {
  qa('.app,.pin-add').forEach(b => { clearTimeout(b.end); b.remove(); });
  q('.sep').hidden = false;
  apps = pins.map((item,i) => {
    const b = button('', 'app', () => launch(item));
    b.setAttribute('aria-label','启动 ' + item.name);
    b.title = item.name + '（右键从 Dock 移除）';
    b.oncontextmenu = e => {
      e.preventDefault();
      e.stopPropagation();
      if (readOnly) return;
      const idx = pins.findIndex(p => idOf(p) === idOf(item));
      if (idx < 0) return;
      pins.splice(idx, 1);
      manualPins = true;
      const existsInSpace = spaces.some(s => s.rows.some(r => r.items.some(t => idOf(t) === idOf(item))));
      let targetName = '';
      if (!existsInSpace && spaces.length) {
        let dest = spaces.findIndex(s => s.name === '临时空间');
        if (dest < 0) dest = active >= 0 && spaces[active] ? active : 0;
        const row = spaces[dest].rows[0];
        if (row) {
          row.items = unique([...row.items, item]);
          invalidatePanelCache([dest]);
          if (expanded) refreshAtlasContent([dest]);
          else drawPanel();
          void prepareFaces([dest]);
          targetName = spaces[dest].name;
        }
      }
      drawDock();
      void persist();
      showNote(targetName ? '已从 Dock 移回「' + targetName + '」' : '已从 Dock 移除「' + item.name + '」');
    };
    b.innerHTML = '<span class="magnet"><span class="bounce"></span></span><span class="tag"></span>';
    b.querySelector('.bounce').append(icon(item));
    b.querySelector('.tag').textContent = item.name;
    b.onfocus = () => hover(i);
    dock.append(b);
    return b;
  });
  if (apps.length < 8) {
    const addPin = button('＋', 'pin-add', e => {
      e.stopPropagation();
      if (typeof toggleDockEditor === 'function') toggleDockEditor();
    });
    addPin.title = '添加或管理 Dock（也可直接拖图标到此）';
    addPin.setAttribute('aria-label', '添加或管理 Dock');
    addPin.setAttribute('aria-expanded', String(typeof isDockEditorOpen === 'function' && isDockEditorOpen()));
    if (typeof isDockEditorOpen === 'function' && isDockEditorOpen()) addPin.classList.add('active');
    dock.append(addPin);
  }
  if (typeof positionDockEditor === 'function') positionDockEditor();
  hitRegion();
}
function hover(pos){
 if(!apps.length || (pos!=null && preferences.economy))return;
 const weights=apps.map((b,i)=>pos==null?0:Math.exp(-Math.pow((i-pos)/1.06,2)));
 let offset=-weights.reduce((a,b)=>a+b,0)/2;
 const gap=apps[0].offsetWidth*(host.clientWidth<390?.11:.23)*pigment.zoom;
 apps.forEach((b,i)=>{
  b.style.setProperty('--lift',weights[i].toFixed(3));b.style.setProperty('--shift',gap*(offset+weights[i]/2)+'px');b.style.zIndex=String(Math.round(10*weights[i])+1);offset+=weights[i]
 })
}
let dockFrame=0;
dock.onpointermove=e=>{if(preferences.economy)return;cancelAnimationFrame(dockFrame);if(e.pointerType!=='touch')dockFrame=requestAnimationFrame(()=>{if(!apps.length)return;const r=apps[0].getBoundingClientRect();if(r.width)hover(e.clientX<r.left?null:(e.clientX-r.left)/r.width-.5)})};
dock.onpointerleave=dock.onfocusout=()=>{cancelAnimationFrame(dockFrame);hover(null)};
