const settingsDialog=node('dialog','settings');
settingsDialog.setAttribute('aria-labelledby','settingsTitle');
settingsDialog.innerHTML=
 '<div class="prefTitle"><strong id="settingsTitle">个性化</strong><button class="dismiss" aria-label="关闭">×</button></div>'+
 '<div class="prefBody"><div class="modelTitle"><strong>左侧模型</strong><button class="pairScene"></button></div><div class="modelChoices"></div><div class="backgroundTitle"><strong>场景主题</strong><label>使用 Windows 桌面背景<input type="checkbox" class="nativeBackgroundToggle"></label></div><p class="backgroundHint" hidden>保留主题配色，透出桌面壁纸和系统图标，空白区域可直接操作桌面。</p><label class="prefToggle desktopIconsRow"><span>显示桌面图标</span><input class="desktopIconsToggle" type="checkbox"></label><div class="sceneChoices"></div><strong>经典配色</strong><div class="swatches"></div>'+
 '<label class="prefToggle"><span>实时整理桌面新图标</span><input class="autoSort" type="checkbox"></label>'+
 '<p class="routingHint" role="status"></p>'+
 '<div class="smartRow"><button type="button" class="smartOrganizeBtn">一键整理</button><button type="button" class="undoOrganizeBtn">撤销上次整理</button></div><p class="organizeHint" role="status"></p>'+
 '<fieldset class="routing"><label class="prefTarget">未匹配时放入</label>'+
 '<div class="rules"></div><button class="appendRule">＋ 添加规则</button></fieldset>'+
 '<label class="prefToggle"><span>骰面显示缩略图</span><input class="showThumbsToggle" type="checkbox"></label>'+
 '<p>开启时全部面统一展示缩略图（含卡片与空分区）；关闭时全部面统一展示阿拉伯数字。</p>'+
 '<label class="prefToggle"><span>轻量模式</span><input class="economyToggle" type="checkbox"></label>'+
 '<p>跳过模型、展开和 Dock 动画，保留静态模型与应用原图。</p></div>'+
 '<div class="prefFoot"><span class="saveHint" role="status"></span><button class="cancelPrefs">取消</button><button class="savePrefs">保存设置</button></div>';
host.append(settingsDialog);
const settingsWrap=q('.settingsWrap'),settingsToggle=q('.settingsToggle'),settingsMenu=q('.settingsMenu'),menuPrefs=q('.menuPrefs'),menuGlobalSettings=q('.menuGlobalSettings');
function closeSettingsMenu(){
 if(settingsMenu){
  settingsMenu.hidden=true;
  settingsToggle?.setAttribute('aria-expanded','false');
  hitRegion();
  reportSlots();
 }
}
if(settingsToggle){
 settingsToggle.onclick=e=>{
  e.stopPropagation();
  if(!settingsMenu){openPreferences();return}
  if(typeof closeAddMenu==='function')closeAddMenu();
  if(typeof closeDockEditor==='function')closeDockEditor();
  const open=!settingsMenu.hidden;
  settingsMenu.hidden=open;
  settingsToggle.setAttribute('aria-expanded',String(!open));
  hitRegion();
  reportSlots();
  if(!open && menuPrefs)menuPrefs.focus();
 };
}
if(menuPrefs){
 menuPrefs.onclick=()=>{
  closeSettingsMenu();
  openPreferences();
 };
}
if(menuGlobalSettings){
 menuGlobalSettings.onclick=()=>{
  closeSettingsMenu();
  if(parent===window)return showNote('请在 Deck Pane 中打开全局设置');
  void rpc('workspace.action',{action:'openSettings'}).catch(()=>showNote('打开全局设置失败'));
 };
}
document.addEventListener('pointerdown',e=>{if(settingsMenu&&!settingsMenu.hidden&&!settingsWrap?.contains(e.target))closeSettingsMenu()});
const prefsQuery=s=>settingsDialog.querySelector(s);
const autoSort=prefsQuery('.autoSort'),rulesBox=prefsQuery('.rules'),savePrefs=prefsQuery('.savePrefs');
let draftPalette,settingsRevision=0;
function prefSelect(label,options,value){
 const select=node('select','');
 select.setAttribute('aria-label',label);
 for(const [id,title] of Object.entries(options))select.add(new Option(title,id));
 select.value=String(value);
 return select;
}
function targetPicker(value){
 return prefSelect('目标工作区',spaces.map((s,i)=>pad(i+1)+'  '+s.name),value);
}
function updateRules(){
 const hint=prefsQuery('.routingHint');
 if(hint){
  hint.textContent=autoSort.checked?'已启用：运行期间新增桌面入口将按顺序匹配规则，未匹配项放入兜底分区（推荐「临时空间」）。':'未启用：可提前编辑规则与兜底分区，开启上方开关后立即生效。';
  hint.classList.toggle('active',autoSort.checked);
 }
 prefsQuery('.routing').disabled=false;
 prefsQuery('.appendRule').disabled=rulesBox.childElementCount>=24;
 if(settingsDialog.open)scheduleReportSlots();
}
function addRule({kind,keyword,target}){
 const row=node('div','prefRule');
 const text=node('input','keyword');
 text.value=keyword;
 text.maxLength=60;
 text.placeholder='名称包含（可选）';
 text.setAttribute('aria-label','名称包含');
 const remove=button('×','removeRule',()=>{row.remove();updateRules()});
 remove.setAttribute('aria-label','移除规则');
 row.append(prefSelect('入口类型',entryKinds,kind),text,node('span','','→'),targetPicker(target),remove);
 rulesBox.append(row);
 return row;
}
function selectModel(id){
 for(const b of settingsDialog.querySelectorAll('.modelChoice'))b.setAttribute('aria-pressed',String(b.dataset.model===id));
 if(modelId!==id)applyModel(id,true);
 const recommended=navigation[id].pair;
 const pair=prefsQuery('.pairScene');
 pair.textContent='推荐搭配 · '+palettes[recommended][0];
 pair.onclick=()=>selectPalette(recommended);
 pair.disabled=draftPalette===recommended;
}
for(const [id,item] of Object.entries(navigation)){
 const b=button(item.name,'modelChoice',()=>selectModel(id));
 b.title=item.hint;b.dataset.model=id;
 b.insertAdjacentHTML('afterbegin',vector(item.icon));
 prefsQuery('.modelChoices').append(b);
}
const sceneThemeIds={amber:'amber-orbit',neon:'amber-neon',candy:'amber-candy',alpine:'amber-alpine'};
function selectPalette(id){
 draftPalette=id;
 prefsQuery('.pairScene').disabled=navigation[modelId].pair===id;
 for(const b of settingsDialog.querySelectorAll('.swatch'))b.setAttribute('aria-pressed',String(b.dataset.id===id));
 if(host.dataset.palette!==id)applyPalette(id);
}
for(const [id,[name,,shade,,mid,light]] of Object.entries(palettes)){
 const b=button(name,'swatch',()=>selectPalette(id));
 b.dataset.id=id;
 if(Object.hasOwn(scenes,id)){
  b.prepend(node('i',''));
  prefsQuery('.sceneChoices').append(b);
  continue;
 }
 const sample=node('i','');
 sample.style.background='linear-gradient(120deg,#'+shade+',#'+mid+' 54%,#'+light+')';
 b.prepend(sample);
 prefsQuery('.swatches').append(b);
}
const nativeToggle=prefsQuery('.nativeBackgroundToggle');
const desktopIconsToggle=prefsQuery('.desktopIconsToggle');
function syncDesktopIconsToggle(visible){
 if(!desktopIconsToggle||typeof visible!=='boolean')return;
 desktopIconsVisible=visible;
 desktopIconsToggle.checked=visible;
}
function refreshDesktopIconsToggle(){
 if(!desktopIconsToggle)return;
 if(parent===window){
  desktopIconsToggle.disabled=true;
  return;
 }
 desktopIconsToggle.disabled=true;
 void rpc('desktop.icons',{action:'get'}).then(res=>{
  if(typeof res?.visible==='boolean')syncDesktopIconsToggle(res.visible);
 }).catch(()=>{}).finally(()=>{
  desktopIconsToggle.disabled=false;
 });
}
if(desktopIconsToggle){
 desktopIconsToggle.onchange=()=>{
  if(parent===window){
   desktopIconsToggle.checked=false;
   return showNote('请在 Deck Pane 中切换桌面图标');
  }
  const targetVisible=desktopIconsToggle.checked;
  desktopIconsToggle.disabled=true;
  void rpc('desktop.icons',{hidden:!targetVisible}).then(res=>{
   if(typeof res?.visible==='boolean')syncDesktopIconsToggle(res.visible);
  }).catch(()=>{
   desktopIconsToggle.checked=!targetVisible;
   showNote('切换桌面图标显示状态失败');
  }).finally(()=>{
   desktopIconsToggle.disabled=false;
  });
 };
}
function previewDesktopBackground(enabled){
 host.classList.toggle('nativeBackground',!!enabled);
 nativeToggle.checked=!!enabled;
 prefsQuery('.backgroundHint').hidden=!enabled;
 hitRegion();
 if(settingsDialog.open)scheduleReportSlots();
}
nativeToggle.onchange=()=>previewDesktopBackground(nativeToggle.checked);
function openPreferences(){
 if(moving||drag||isEntryDragging()||settingsDialog.open)return;
 settingsRevision++;
 previewDesktopBackground(preferences.nativeBackground);
 refreshDesktopIconsToggle();
 refreshOrganizeButtons();
 autoSort.checked=preferences.enabled;
 prefsQuery('.showThumbsToggle').checked=!showPips;
 prefsQuery('.economyToggle').checked=preferences.economy;
 prefsQuery('.prefTarget').replaceChildren('未匹配时放入',targetPicker(preferences.target));
 rulesBox.replaceChildren();
 preferences.rules.forEach(addRule);
 updateRules();
 selectPalette(preferences.palette);
 selectModel(preferences.model);
 prefsQuery('.saveHint').textContent=readOnly?'当前布局只读':'';
 savePrefs.disabled=readOnly;
 settingsDialog.showModal();
 prefsQuery('.prefBody').scrollTop=0;
 hitRegion();
 reportSlots();
}
autoSort.onchange=updateRules;
const smartOrganizeBtn=prefsQuery('.smartOrganizeBtn');
const undoOrganizeBtn=prefsQuery('.undoOrganizeBtn');
function refreshOrganizeButtons(hint){
 smartOrganizeBtn.disabled=readOnly;
 undoOrganizeBtn.disabled=readOnly||!canUndoOrganize();
 prefsQuery('.organizeHint').textContent=hint||'立即补充尚未归类的桌面入口。撤销仅移除上次整理新增且未移动的入口，磁盘文件不变。';
}
smartOrganizeBtn.onclick=async()=>{
 if(readOnly||smartOrganizeBtn.disabled)return;
 const revision=settingsRevision;
 smartOrganizeBtn.disabled=undoOrganizeBtn.disabled=true;
 prefsQuery('.organizeHint').textContent='正在读取桌面…';
 if(!baselineReady && parent!==window)await loadDesktop(true);
 if(!settingsDialog.open||revision!==settingsRevision)return;
 if(!baselineReady&&parent!==window)return refreshOrganizeButtons('读取失败，原有入口已保留。');
 const count=smartClassifyDesktop(desktop,true);
 refreshOrganizeButtons(count?'已整理 '+count+' 个入口，可直接撤销。':'没有需要补充的桌面入口。');
};
undoOrganizeBtn.onclick=()=>{
 if(readOnly||undoOrganizeBtn.disabled)return;
 const count=undoOrganize();
 refreshOrganizeButtons(count?'已撤销整理，移除 '+count+' 个新增引用。':'没有可撤销的入口。');
};
prefsQuery('.appendRule').onclick=()=>{
 const row=addRule({kind:'app',keyword:'',target:Number(prefsQuery('.prefTarget select').value)});
 updateRules();
 row.querySelector('input').focus();
};
settingsDialog.onclose=()=>{
 if(settingsDialog.open)return;
 previewDesktopBackground(preferences.nativeBackground);
 if(host.dataset.palette!==preferences.palette)applyPalette(preferences.palette);
 if(modelId!==preferences.model)applyModel(preferences.model);
 hitRegion();
 reportSlots();
};
prefsQuery('.dismiss').onclick=prefsQuery('.cancelPrefs').onclick=()=>settingsDialog.close();
savePrefs.onclick=async()=>{
 if(readOnly)return;
 if(autoSort.checked&&!preferences.enabled&&parent!==window){
  savePrefs.disabled=true;
  prefsQuery('.saveHint').textContent='正在读取桌面…';
  const revision=settingsRevision;
  await loadDesktop(true);
  if(!settingsDialog.open||revision!==settingsRevision)return;
  savePrefs.disabled=false;
  if(!baselineReady){
   prefsQuery('.saveHint').textContent='读取失败，请重试';
   return;
  }
 }
 const rules=[...rulesBox.children].map(row=>({
  kind:row.children[0].value,keyword:row.children[1].value,target:Number(row.children[3].value)
 }));
 const paletteChanged=preferences.palette!==draftPalette;
 preferences=normalizePreferences({
  enabled:autoSort.checked,target:Number(prefsQuery('.prefTarget select').value),
  rules,nativeBackground:nativeToggle.checked,model:modelId,palette:draftPalette,economy:prefsQuery('.economyToggle').checked
 },spaces.length);
 const nextShowPips=!prefsQuery('.showThumbsToggle').checked;
 showPips=nextShowPips;
 if(preferences.economy){hover(null);pauseScene()}
 host.classList.toggle('economy',preferences.economy);
 settingsDialog.close();
 updateHeader();
 if(expanded)for(let i=0;i<Math.min(mesh.faces.length,stack.children.length);i++)renderGem(i);
 else if(opened&&!busy&&!suspended)schedule();
 if(paletteChanged && parent!==window && Object.hasOwn(sceneThemeIds,draftPalette)){
  void rpc('theme.select',{themeId:sceneThemeIds[draftPalette]}).catch(()=>{});
 }
 void persist();
};
