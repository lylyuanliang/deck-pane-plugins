// 只管理本机入口引用。文件系统事件由宿主转发，插件不移动文件、不执行命令。
const entryKinds = {any:'全部类型',app:'应用与快捷方式',image:'图片',file:'其他文件',folder:'文件夹'};
const targetValid = (index,count) => Number.isInteger(index) && index >= 0 && index < count;
function normalizePreferences(input, count) {
  const data = input || {};
  const target = targetValid(data.target,count) ? data.target : 0;
  const rules = Array.isArray(data.rules) ? data.rules.filter(rule =>
    rule && Object.hasOwn(entryKinds,rule.kind) && typeof rule.keyword === 'string' &&
    targetValid(rule.target,count)).slice(0,24).map(rule=>({
      kind:rule.kind, keyword:rule.keyword.trim().slice(0,60), target:rule.target
    })) : [];
  return {
    enabled: data.enabled === true && targetValid(data.target,count),
    target, rules, palette:typeof data.palette === 'string' ? data.palette : 'amber',
    model:safeModel(data.model), economy:data.economy === true, nativeBackground:data.nativeBackground === true
  };
}
function desktopKind(t) {
  if (t.system || isSystemIconPath(t.path)) return 'app';
  if (t.folder) return 'folder';
  if (/\.(exe|lnk)$/i.test(t.path)) return 'app';
  if (/\.(png|jpe?g|bmp|gif|webp|avif|tiff?)$/i.test(t.path)) return 'image';
  return 'file';
}
function ruleTarget(t,prefs) {
  const kind=desktopKind(t);
  const name=(t.name+' '+t.path.split(/[\\/]/).pop()).toLowerCase();
  const rule=prefs.rules.find(r=>(r.kind==='any'||r.kind===kind) && name.includes(r.keyword.toLowerCase()));
  return rule?.target ?? prefs.target;
}

function desktopEntry(t) {
  if (!t || typeof t.path !== 'string' || t.kind==='url') return null;
  // 受信任的系统虚拟图标（此电脑、回收站等）交由 entry() 按白名单放行。
  if (t.scope==='system' || isSystemIconPath(t.path)) {
    return entry(t.name, t.path, false);
  }
  // 忽略下载中的碎片和宿主不允许启动的脚本。
  if (t.kind!=='folder' && /\.(tmp|part|crdownload|download|partial|url|scf|msi|hta|ws[cfh]|psm1|psd1|jse|vbe|sh|bash|pyw?|rb|pl|scr|pif|msp|cpl|reg|inf|application|appref-ms|jar)$/i.test(t.path)) return null;
  return entry(t.name,t.path,t.kind==='folder');
}

// 第一个完整快照只建立基线。手工移出、改区、整理规则变更均不触发历史数据回填。
function routeDesktop(all,dockItems,before,after,renames,prefs) {
  const incoming=new Map(after.map(t=>[idOf(t),t]));
  const old=new Set(before.map(idOf)), renamed=new Map();
  for(const r of renames) {
    if (!r || typeof r.oldPath!=='string' || typeof r.newPath!=='string') continue;
    const key=idOf({path:r.oldPath}), item=incoming.get(idOf({path:r.newPath}));
    if(item && old.has(key) && !incoming.has(key)) {
      renamed.set(key,item);
      old.add(idOf(item));
    }
  }
  const used=new Set(), touched=new Set();
  let added=0,dockChanged=false;
  function sync(list,index) {
    let changed=false;
    const next=[];
    for(const t of list) {
      let item=t;
      if(!t.cardId){
        const key=idOf(t);
        if(renamed.has(key)) {
          item=manualEntry({...t,...renamed.get(key)});
          changed=true;
        }else if(index>=0 && prefs.enabled && t.automatic && old.has(key) && !incoming.has(key)){
          changed=true;
          continue;
        }
        used.add(idOf(item));
      }
      next.push(item);
    }
    if(changed){
      list.splice(0,list.length,...unique(next));
      if(index<0)dockChanged=true;
      else touched.add(index);
    }
  }
  all.forEach((s,i)=>s.rows.forEach(row=>sync(row.items,i)));
  sync(dockItems,-1);
  if(prefs.enabled) for(const [key,item] of incoming) {
    if(old.has(key)||used.has(key))continue;
    const i=ruleTarget(item,prefs);
    const space=all[i];
    if(!space)continue;
    const row=space.rows.find(r=>!r.sourceId)||space.rows[0];
    row.items.push({...manualEntry(item),automatic:true});
    used.add(key); touched.add(i); added++;
  }
  return {indices:[...touched],added,dockChanged};
}

let desktopEpoch=0, baselineReady=false, queuedDesktop, retryDesktop=false, skipInitialOrganize=false;
function onDesktopChange(payload) {
  if(!Array.isArray(payload?.shortcuts)){
    void loadDesktop(true);
    return;
  }
  desktopEpoch++;
  desktopRequest=null;
  const renames=Array.isArray(payload.renames)?payload.renames:[];
  queuedDesktop={shortcuts:payload.shortcuts,renames:[...(queuedDesktop?.renames||[]),...renames]};
  consumeDesktop();
}
// 默认按文件类型精准归入内置 4 个扁平分区（应用与快捷方式 / 桌面文件夹 / 桌面文件 / 临时空间）。
function smartSpaceIndex(item) {
  const kind = desktopKind(item);
  const byName = name => spaces.findIndex(s => s.name === name);
  if (kind === 'folder') {
    const i = byName('桌面文件夹');
    if (i >= 0) return i;
  }
  if (kind === 'app') {
    const i = byName('应用与快捷方式');
    if (i >= 0) return i;
  }
  const fileIdx = byName('桌面文件');
  if (fileIdx >= 0) return fileIdx;
  const tempIdx = byName('临时空间');
  if (tempIdx >= 0) return tempIdx;
  return 0;
}
// 只有最近一批手动整理新增的引用带标记。用短校验值比对位置与内容，避免存档重复保存整条路径。
function organizeStamp(item, si, ri) {
  const value = JSON.stringify([si, ri, item.name, item.path, !!item.folder]);
  let sum = 0;
  for (let i=0; i<value.length; i++) sum = Math.imul(sum ^ value.charCodeAt(i),16777619);
  return sum;
}
function undoableEntry(item, si, ri) {
  return !item.cardId && item.automatic === true && Number.isInteger(item.organizeStamp) &&
    item.organizeStamp === organizeStamp(item, si, ri);
}
function canUndoOrganize() {
  return !readOnly && spaces.some((s,si) => s.rows.some((r,ri) =>
    r.items.some(item => undoableEntry(item,si,ri))));
}
function undoOrganize() {
  if (!canUndoOrganize()) return 0;
  const touched = new Set();
  let count = 0;
  spaces.forEach((s,si) => s.rows.forEach((row,ri) => {
    let write = 0;
    for (const item of row.items) {
      if (undoableEntry(item,si,ri)) {
        touched.add(si);
        count++;
      } else {
        row.items[write++] = manualEntry(item);
      }
    }
    row.items.length = write;
  }));
  if (count) {
    refreshAtlasContent([...touched]);
    void persist();
  }
  return count;
}
function smartClassifyDesktop(items, manual=false) {
  if (readOnly || !items.length) return 0;
  const placed = new Set(pins.map(idOf));
  for (const s of spaces) {
    for (const r of s.rows) {
      for (const it of r.items) {
        if (!it.cardId && it.path) placed.add(idOf(it));
      }
    }
  }
  const additions = [];
  const touched = new Set();
  for (const item of items) {
    const key = idOf(item);
    if (placed.has(key)) continue;
    const idx = smartSpaceIndex(item);
    const space = spaces[idx];
    if (!space) continue;
    const row = space.rows.find(r => !r.sourceId) || space.rows[0];
    additions.push({item,idx,row});
    placed.add(key);
    touched.add(idx);
  }
  if (!additions.length) return 0;
  if (manual) {
    // 无变化的重复点击不能清掉之前的撤销机会。
    for (const space of spaces) for (const row of space.rows) {
      for (const item of row.items) delete item.organizeStamp;
    }
  }
  for (const {item,idx,row} of additions) {
    const added = {...manualEntry(item), automatic:true};
    if (manual) added.organizeStamp = organizeStamp(added,idx,spaces[idx].rows.indexOf(row));
    row.items.push(added);
  }
  refreshAtlasContent([...touched]);
  void persist();
  return additions.length;
}

function consumeDesktop(){
  if(!queuedDesktop||moving||isEntryDragging())return;
  const {shortcuts,renames}=queuedDesktop;
  queuedDesktop=null;
  const next=[],changedIcons=new Set(),cache=new Map();
  for(const t of shortcuts){
    const item=desktopEntry(t);
    if(!item)continue;
    next.push(item);
    const key=idOf(item);
    if(t.iconSrc)cache.set(key,t.iconSrc);
    if(t.iconSrc!==iconCache.get(key) && !importedIcon(item))changedIcons.add(key);
  }
  for(const key of iconCache.keys())if(!cache.has(key))changedIcons.add(key);
  iconCache.clear();
  cache.forEach((v,k)=>iconCache.set(k,v));
  let updated=[];
  const hadDesktopItems = spaces.some(s => s.rows.some(r => r.items.some(it => !it.cardId)));
  if(!baselineReady && !skipInitialOrganize && !readOnly && !hadDesktopItems && next.length){
    const count = smartClassifyDesktop(next);
    if(count) showNote('已智能整理 '+count+' 个桌面入口');
  } else if(baselineReady && !readOnly){
    const result=routeDesktop(spaces,pins,desktop,next,renames,preferences);
    if(result.indices.length || result.dockChanged){
      if(result.dockChanged)drawDock();
      updated=result.indices;
      refreshAtlasContent(updated);
      void persist();
      if(result.added)showNote('已自动整理 '+result.added+' 个新入口');
    }
  }
  desktop=next;
  baselineReady=true;
  if(changedIcons.size){
    refreshIcons(changedIcons);
    const affected=spaces.map((s,i)=>!updated.includes(i) && contents(i).some(t=>changedIcons.has(idOf(t)))?i:-1).filter(i=>i>=0);
    if(affected.length)void prepareFaces(affected);
  }
  refreshCandidates?.();
  if (typeof dockEditorRefresh === 'function') dockEditorRefresh();
}
host.addEventListener('entrydragend',consumeDesktop);

function loadDesktop(force=false) {
  if(parent===window || (!force && baselineReady))return Promise.resolve();
  if(desktopRequest){
    retryDesktop ||= force;
    return desktopRequest;
  }
  const epoch=++desktopEpoch;
  desktopRequest=rpc('fs.read',{target:'desktop.shortcuts'}).then(shortcuts=>{
    if(epoch===desktopEpoch && Array.isArray(shortcuts))onDesktopChange({shortcuts});
  }).catch(()=>{
    if(epoch===desktopEpoch)showNote('桌面读取失败，已保留原有入口');
  }).finally(()=>{
    if(epoch===desktopEpoch)desktopRequest=null;
    if(retryDesktop){retryDesktop=false;void loadDesktop(true)}
  });
  return desktopRequest;
}
