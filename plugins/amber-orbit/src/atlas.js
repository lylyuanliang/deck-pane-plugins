function mark(i){
 picked=i;
 if(expandedHostCardId){expandedHostCardId=null;stack.classList.remove('cardActive');reportSlots()}
 [...indexView.querySelectorAll('button.spaceIndexEntry')].forEach((b,j)=>{const hit=i===j;b.classList.toggle('current',hit);b.setAttribute('aria-current',String(hit))});
 [...cardIndex.querySelectorAll('button.hostCardEntry')].forEach(b=>{b.classList.remove('current');b.setAttribute('aria-current','false')});
 [...stack.children].forEach((s,j)=>s.classList.toggle('current',!s.dataset.cardSlotSection && i===j));
 const a=indexView.children[i+1];
 if(!a)return;
 const b=a.getBoundingClientRect(),rail=indexView.getBoundingClientRect();
 if(innerWidth<=900){
  if(b.left<rail.left||b.right>rail.right)indexView.scrollLeft+=b.left-rail.left-12;
 }else{
  if(b.top<rail.top)indexView.scrollTop+=b.top-rail.top-5;
  if(b.bottom>rail.bottom)indexView.scrollTop+=b.bottom-rail.bottom+5;
 }
}
function jump(i,smooth){
 fromScrolling=false;
 mark(i);const b=stack.children[i];
 const y=stack.scrollTop+b.getBoundingClientRect().top-stack.getBoundingClientRect().top;
 stack.scrollTo({top:y,behavior:smooth&&motion()?'smooth':'instant'});
}
// 只更新涉及的面。滚动位置、目录和其他面的控件都保留。
function refreshAtlasContent(indices){
 if(!indices.length)return;
 invalidatePanelCache(indices);
 if(!expanded){
  if(indices.includes(active) && editor.hidden && form.hidden)drawPanel();
 }else{
  const top=stack.scrollTop;
  for(const i of indices){
   const sheet=stack.children[i],bar=sheet.querySelector('.plateBar');
   const count=contents(i).length;
   indexView.children[i+1].querySelector('small').textContent=count;
   bar.querySelector('.tally').textContent=count+' 项';
   const box=buildItems(i);
   sheet.querySelector('.items').replaceWith(box);
   bar.querySelector('.modes').remove();
   bar.querySelector('.measure').remove();
   viewTools(i,box,bar);
  }
  stack.scrollTop=top;
  updateHeader();
 }
 void prepareFaces(indices);
}
function markCard(cardId){
 const ci=hostCards.findIndex(c=>c.id===cardId);
 if(ci>=0)picked=spaces.length+ci;
 [...indexView.querySelectorAll('button.spaceIndexEntry')].forEach(el=>{el.classList.remove('current');el.setAttribute('aria-current','false')});
 [...cardIndex.querySelectorAll('button.hostCardEntry')].forEach(el=>{
  const hit=el.dataset.hostCard===cardId;
  el.classList.toggle('current',hit);
  el.setAttribute('aria-current',String(hit));
 });
 [...stack.children].forEach(el=>el.classList.toggle('current',el.dataset.cardSlotSection===cardId));
}
function jumpToCard(cardId,smooth){
 fromScrolling=false;
 if(expandedHostCardId && expandedHostCardId!==cardId){
  expandedHostCardId=null;
  stack.classList.remove('cardActive');
 }
 markCard(cardId);
 const section=[...stack.children].find(el=>el.dataset.cardSlotSection===cardId);
 if(section){
  const y=stack.scrollTop+section.getBoundingClientRect().top-stack.getBoundingClientRect().top;
  stack.scrollTo({top:y,behavior:smooth&&motion()?'smooth':'instant'});
 }
 scheduleReportSlots();
}
function toggleExpandCard(cardId){
 if(expandedHostCardId===cardId){
  expandedHostCardId=null;
  stack.classList.remove('cardActive');
 }else{
  expandedHostCardId=cardId;
  activeHostCardId=cardId;
  stack.classList.add('cardActive');
  markCard(cardId);
 }
 for(const btn of cardIndex.querySelectorAll('.expandCardBtn')){
  const isExp=btn.dataset.expandCard===expandedHostCardId;
  btn.textContent=isExp?'还原':'放大';
  btn.title=isExp?'还原到列表视图':'放大显示此卡片';
 }
 reportSlots();
}
function buildAtlas(){
 indexView.replaceChildren(node('strong','','工作区目录'));
 cardIndex.replaceChildren();
 stack.classList.toggle('cardActive',!!expandedHostCardId);
 stack.replaceChildren();
 spaces.forEach((s,i)=>{
  const entryRow=node('div','indexRow');
  const entry=button('','spaceIndexEntry',()=>{
   if(expandedHostCardId){expandedHostCardId=null;stack.classList.remove('cardActive')}
   jump(i,true);
  });
  entry.append(node('i','',pad(i+1)),node('span','',s.name),node('small','',contents(i).length));
  const delSpaceBtn=button('×','rowDeleteBtn',e=>{
   e.stopPropagation();
   removeWorkspaceFace(i);
  });
  delSpaceBtn.disabled=spaces.length<=4;
  delSpaceBtn.title=delSpaceBtn.disabled?'立体骰子至少需要保留 4 个整理分区':'删除工作区（内容将移回临时空间）';
  delSpaceBtn.setAttribute('aria-label','删除工作区 '+s.name);
  entryRow.append(entry,delSpaceBtn);
  indexView.append(entryRow);
  const sheet=node('section','sheet'),body=node('div','sheetBody'),bar=node('div','plateBar'),gem=node('canvas','gem');
  sheet.setAttribute('aria-label',s.name);
  gem.width=gem.height=216;gem.tabIndex=0;
  const focus=()=>transformAtlas(false,i);
  gem.title='合并到'+s.name;gem.setAttribute('aria-label',gem.title);gem.setAttribute('role','button');
  gem.onclick=focus;gem.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();focus()}};
  const name=button('','plateName',focus);name.title=gem.title;
  name.append(node('b','',pad(i+1)),s.name);
  const box=buildItems(i);
  bar.append(name,node('span','tally',contents(i).length+' 项'));
  viewTools(i,box,bar);
  const sheetDelBtn=button('×','plateDeleteBtn',e=>{
   e.stopPropagation();
   removeWorkspaceFace(i);
  });
  sheetDelBtn.disabled=spaces.length<=4;
  sheetDelBtn.title=sheetDelBtn.disabled?'立体骰子至少需要保留 4 个整理分区':'删除工作区（内容将移回临时空间）';
  sheetDelBtn.setAttribute('aria-label','删除工作区 '+s.name);
  bar.append(sheetDelBtn);
  body.append(bar,box);sheet.append(gem,body);stack.append(sheet);
 });
 if(hostCards.length){
  cardIndex.hidden=false;
  cardIndex.append(node('strong','','卡片'));
  hostCards.forEach((card,ci)=>{
   const faceIdx=spaces.length+ci;
   const row=node('div','cardIndexRow');
   const b=button('','hostCardEntry',()=>jumpToCard(card.id,true));
   b.dataset.hostCard=card.id;
   b.append(node('i','',card.privacy?'锁':'卡'),node('span','',card.title));
   const isExp=expandedHostCardId===card.id;
   const expandBtn=button(isExp?'还原':'放大','expandCardBtn',e=>{
    e.stopPropagation();
    toggleExpandCard(card.id);
   });
   expandBtn.dataset.expandCard=card.id;
   expandBtn.title=isExp?'还原到列表视图':'放大显示此卡片';
   const delCardBtn=button('×','rowDeleteBtn',e=>{
    e.stopPropagation();
    deleteHostCard(card);
   });
   delCardBtn.title='删除卡片';
   delCardBtn.setAttribute('aria-label','删除卡片 '+card.title);
   row.append(b,expandBtn,delCardBtn);
   cardIndex.append(row);

   const section=node('section','sheet cardSlotSection');
   section.dataset.cardSlotSection=card.id;
   section.setAttribute('aria-label',card.title);
   // 卡片行左侧补齐对应骰面图标（与上方工作区对齐），点击可合并回该卡片面。
   const gem=node('canvas','gem');
   gem.width=gem.height=216;gem.tabIndex=0;
   const focusCard=()=>transformAtlas(false,faceIdx);
   gem.title='合并到'+card.title;gem.setAttribute('aria-label',gem.title);gem.setAttribute('role','button');
   gem.onclick=focusCard;gem.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();focusCard()}};
   const slotBody=node('div','cardSlotBody');
   slotBody.dataset.slotCardId=card.id;
   slotBody.style.height=slotHeight(card,0,Math.max(40,innerHeight),true)+'px';
   section.append(gem,slotBody);
   stack.append(section);
  });
 } else {
  cardIndex.hidden=true;
 }
 const totalGems=Math.min(mesh.faces.length,stack.children.length);
 if(hostCards.length)sizeCardAnchors(stack.querySelectorAll('.cardSlotBody'),Math.max(40,Math.floor(stack.getBoundingClientRect().height-36)));
 watchSheetHeights();
 for(let i=0;i<totalGems;i++)renderGem(i);
 if(expanded)scheduleReportSlots();
}
function straight(f){
 const forward=between(f.d,[0,0,1]),x=rot(forward,f.u),angle=-Math.atan2(x[1],x[0]);
 return quat([0,0,Math.sin(angle/2),Math.cos(angle/2)],forward);
}
function flatSize(f){return .455/Math.max(...f.flat.map(([x,y])=>Math.max(Math.abs(x),Math.abs(y))))}
function renderGem(i){
 const row=stack.children[i],out=row?.querySelector('.gem'),f=mesh.faces[i];
 if(!out||!f)return;
 const s=out.width;
 const ctx=out.getContext('2d');ctx.clearRect(0,0,s,s);
 ctx.save();ctx.translate(s/2,s/2);
 if(!isDie())drawModelGem(ctx,i,s);
 else paintPlate(ctx,{...f,d:[0,0,1],u:[1,0,0],v:[0,1,0]},s*flatSize(f),0);
 ctx.restore();
}

// 模型锚点与竖向各行的平面位置之间插值，合并沿同一路径逆向进行。
let finishTrip=null;
function transformAtlas(open,index=activeFaceIndex()){
 if(moving||expanded===open||!opened||suspended)return;
 if(!editor.hidden || !form.hidden){showNote('请先完成当前编辑');return}
 cancelEntryDrag();
 closeChooseMenu?.();
 if(drag){if(cv.hasPointerCapture(drag.id))cv.releasePointerCapture(drag.id);drag=null}
 stop();moving=true;expanded=open;
 const openCardId = index >= spaces.length && hostCards[index - spaces.length] ? hostCards[index - spaces.length].id : null;
 if(openCardId){
  if(activeHostCardId!==openCardId)foldedCardMaximized=false;
  activeHostCardId=openCardId;
 }else if(index>=0 && index<spaces.length){
  activeHostCardId=null;
  if(active!==index){active=index;openRow=0;persist()}
 }
 const fi = open ? index : (openCardId ? index : active);
 modelPosition=fi;attitude=target(fi);

 drawPanel();render();updateHeader();
 atlas.hidden=false;atlas.inert=true;layout.inert=true;
 host.classList.remove('atlasOn');host.classList.add('spreading');
 if(open){buildAtlas();if(openCardId)jumpToCard(openCardId,false);else jump(active,false)}
 else{expandedHostCardId=null;if(!activeHostCardId)pane.classList.remove('cardActive');stack.classList.remove('cardActive');reportSlots()}
 const bounds=host.getBoundingClientRect(),rect=cv.getBoundingClientRect(),ox=rect.x+rect.width*.5,oy=rect.y+rect.height*.478;
 // 展开时仅左侧模型轨迹需要像素缓冲，右侧内容由原生排版合成。
 const track=stack.getBoundingClientRect();
 const spanWidth=Math.min(bounds.width,Math.ceil(Math.max(rect.right+rect.width*.25,track.left+300)));
 const size=rect.width*.418/mesh.radius,ctx=flight.getContext('2d');
 const dpr=motion()?Math.min(devicePixelRatio||1,1.25,Math.sqrt(1250000/(spanWidth*bounds.height))):0;
 flight.style.width=spanWidth+'px';
 flight.hidden=false;flight.width=spanWidth*dpr;flight.height=bounds.height*dpr;
 const rows=[...stack.children],dims=rows.map(el=>el.querySelector('.gem').getBoundingClientRect());
 // 离屏工作区仍参与展开，但无需为不可见的整行分配动画图层。
 const visibleRows=rows.map(row=>{
  const b=row.getBoundingClientRect();
  return b.bottom>=track.top-100 && b.top<=track.bottom+100;
 });
 const tiles=mesh.faces.slice(0,rows.length).map((f,i)=>{
  const b=dims[i],ty=b.top+b.height/2,tx=b.left+b.width/2;
  const tile={ty,tx,history:[],gem:rows[i].querySelector('.gem'),lag:Math.min(.28,Math.abs(ty-oy)/bounds.height*.22)+.022*(i%3)};
  if(!isDie())return tile;
  return {...tile,f,dx:rot(attitude,f.d),end:straight(f),scale:b.width*flatSize(f)};
 });
 const smooth=x=>x*x*(3-2*x);
 let raf=0;const t0=performance.now(),duration=open?820:710;
 function finish(){
  if(!moving)return;
  cancelAnimationFrame(raf);finishTrip=null;moving=false;
  host.classList.toggle('atlasOn',open);host.classList.remove('spreading');
  layout.style.opacity='';cv.style.transform='';flight.hidden=true;flight.width=flight.height=0;flight.style.width='';
  atlas.hidden=!open;atlas.inert=!open;layout.inert=open;
  for(const e of [...rows,indexCol]){e.style.opacity='';e.style.transform=''}

  if(open){if(openCardId)markCard(openCardId);else mark(active);scheduleReportSlots()}
  else{
   expandedHostCardId=null;
   pane.classList.toggle('cardActive',!!activeHostCardId);
   watchSheetHeights();
   render();stack.classList.remove('cardActive');stack.replaceChildren();indexView.replaceChildren();cardIndex.replaceChildren();
   reportSlots();
   scheduleReportSlots();
   if(!suspended && !document.hidden){
    lightToPanel();
    if(isDie())pulse();
    if(isDie())fx(dial,[{opacity:.25,transform:'rotate(-55deg)'},{opacity:.8,transform:'none'}],420);
   }
  }
  hitRegion();
  consumeDesktop();
  if(!suspended && !document.hidden)add.focus({preventScroll:true});
 }
 finishTrip=finish;
 function frame(now){
  if(!moving)return;
  const p=clamp((now-t0)/duration),t=open?p:1-p;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,bounds.width,bounds.height);
  layout.style.opacity=1-smooth(clamp(t/.34));
  if(!isDie()){
   const fade=smooth(clamp(t/.35));
   cv.style.transform=modelId==='scroll'?'scaleY('+(1-fade)+')':'scale('+(1-fade*.24)+')';
  }
  const alpha=smooth(clamp((t-.36)/.59));
  indexCol.style.opacity=alpha;indexCol.style.transform='translateX('+(-38*(1-alpha))+'px)';
  const pieces=[];
  tiles.forEach(({f,tx,ty,dx,gem,end,scale:side,lag},i)=>{
   const a=clamp((t-lag*.63)/(.77+lag*.13)),k=smooth(a),curl=Math.sin(k*Math.PI);
   if(!isDie()){
    const {x,y,u,v,start}=modelFlight(i,rect,tx,ty,k,curl);
    const edge=start+(dims[i].width-start)*k;
    if(visibleRows[i]){
     const appear=smooth(clamp((t-.27-lag*.86)/.42));
     rows[i].style.opacity=appear;
     rows[i].style.transform='translate3d('+(-38*(1-appear))+'px,'+((oy-ty)*.11*(1-appear))+'px,0) scaleY('+(modelId==='scroll'?.1+.9*appear:1)+')';
    }
    if(y>-edge&&y<bounds.height+edge){
     pieces.push({i,u,v,gem,edge,x,y,z:i===fi?1:0,opacity:visibleRows[i]?1:1-k});
    }
    return;
   }
   const q=slerp(attitude,end,k);
   const d=rot(q,f.d),u=rot(q,f.u),v=rot(q,f.v);
   const span=1+curl*.96;
   const x=ox+(tx-ox)*k+dx[0]*size*(1-k)*span+curl*Math.sin(i*2.4)*48;
   const y=oy+(ty-oy)*k+dx[1]*size*(1-k)*span-curl*52;
   const s=size+(side-size)*k;
   if(visibleRows[i]){
    const appear=smooth(clamp((t-.32-lag*.86)/.39));
    rows[i].style.opacity=appear;
    rows[i].style.transform='translate3d('+(-36*(1-appear))+'px,'+((oy-ty)*.13*(1-appear))+'px,0) scaleX('+(.7+.3*appear)+')';
   }
   if(d[2]>.003 && y>-s*2&&y<bounds.height+2*s){
    const inView=clamp((Math.min(y-track.y,track.bottom-y)+side*.95)/(side*1.4));
    pieces.push({i,u,v,gem,edge:s/flatSize(f),x,y,z:dx[2]*(1-k),opacity:1-(1-inView)*smooth(clamp((t-.42)/.40))});
   }
  });
  // 以真实位移积累轨迹，反向合并自然反转。只为当前项绘制聚焦光环。
  ctx.save();
  ctx.beginPath();ctx.rect(0,track.y,spanWidth,track.height);ctx.clip();
  const wave=Math.sin(Math.PI*p);
  for(const {x,y,i,edge,opacity} of pieces){
   const primary=i===fi;
   drawWake(ctx,tiles[i].history,x,y,now,opacity*wave*(primary?1:.55),primary?1.56:.74);
   if(primary)focusArcs(ctx,x,y,edge*.46,clamp((p-.53)/.47));
  }
  ctx.restore();
  pieces.sort((a,b)=>a.z-b.z);
  for(const {x,y,edge,u,v,gem,opacity} of pieces){
   ctx.save();ctx.translate(x,y);
   ctx.beginPath();ctx.rect(-x,track.y-y-(1-t)*14,innerWidth,track.height+(1-t)*28);ctx.clip();
   ctx.globalAlpha=opacity;
   // 复用已绘制的节点纹理，在本帧朝向下投影。
   ctx.transform(u[0],u[1],v[0],v[1],0,0);
   ctx.drawImage(gem,-edge/2,-edge/2,edge,edge);
   ctx.restore();
  }
  if(p<1)raf=requestAnimationFrame(frame);else finish();
 }
 if(!motion())finish();else frame(t0);
}
let fromScrolling=false;
function navigateStack(){
 if(expanded && !moving && !expandedHostCardId)reportSlots(true);
 if(!expanded||moving||!fromScrolling||expandedHostCardId)return;
 const top=stack.getBoundingClientRect().top;
 const limit=stack.scrollTop+stack.clientHeight>=stack.scrollHeight-3;
 if(limit && hostCards.length){markCard(hostCards.at(-1).id);return}
 const items=[...stack.children];
 const at=items.findIndex(s=>s.getBoundingClientRect().bottom>top+Math.min(120,stack.clientHeight*.27));
 if(at>=0){
  const el=items[at];
  if(el.dataset.cardSlotSection)markCard(el.dataset.cardSlotSection);
  else if(at!==picked)mark(at);
 }
}
for(const event of ['wheel','touchstart','pointerdown'])stack.addEventListener(event,()=>{fromScrolling=true},{passive:true});
stack.addEventListener('scroll',navigateStack,{passive:true});
summon.onclick=()=>{if(!moving){if(expanded)transformAtlas(false,picked);else if(opened)hideScene();else openScene()}};
add.onclick=()=>transformAtlas(!expanded,expanded?picked:activeFaceIndex());
host.onkeydown=e=>{
 if(moving||settingsDialog.open||confirmDialog.open)return;
 if(typeof isWorkspaceSearchOpen==='function'&&isWorkspaceSearchOpen())return;
 if(typeof isDockEditorOpen==='function'&&isDockEditorOpen())return;
 if(e.key==='Escape'&&typeof settingsMenu!=='undefined'&&settingsMenu&&!settingsMenu.hidden){
  e.preventDefault();
  closeSettingsMenu();
  settingsToggle?.focus({preventScroll:true});
  return;
 }
 if(e.key==='Escape'&&typeof addMenu!=='undefined'&&addMenu&&!addMenu.hidden){
  e.preventDefault();
  closeAddMenu();
  q('.newFace')?.focus({preventScroll:true});
  return;
 }
 if(e.target.matches('input, select') && e.key!=='Escape')return;
 if(expanded){
  if(e.key==='Escape'){
   e.preventDefault();
   if(expandedHostCardId){toggleExpandCard(expandedHostCardId);return}
   transformAtlas(false,picked);
  }
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();jump(Math.max(0,Math.min(spaces.length-1,picked+(e.key==='ArrowDown'?1:-1))),true)}
  return;
 }
 handleSceneKeys(e);
};
// 当焦点落在 iframe 的 document.body（如点击 3D 骰子画布或面板空白）时 host.onkeydown 不会触发，
// 在 window 层统一兜底 Escape 退出宿主置顶/覆盖态，避免 Esc 失效（绝不触发收起骰子）。
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||moving)return;
 if(settingsDialog.open||confirmDialog.open)return;
 if(typeof isWorkspaceSearchOpen==='function'&&isWorkspaceSearchOpen())return;
 if(typeof isDockEditorOpen==='function'&&isDockEditorOpen())return;
 if(typeof settingsMenu!=='undefined'&&settingsMenu&&!settingsMenu.hidden)return;
 if(typeof addMenu!=='undefined'&&addMenu&&!addMenu.hidden)return;
 if(typeof chooseMenu!=='undefined'&&chooseMenu&&!chooseMenu.hidden)return;
 if(!editor.hidden||!form.hidden||expanded)return;
 if(e.target?.closest?.('input, select, textarea, [contenteditable="true"]'))return;
 if(parent!==window){
  e.preventDefault();
  void rpc('workspace.action',{action:'exitOverlay'}).catch(()=>{});
 }
});
window.addEventListener('resize',()=>{finishTrip?.();scheduleReportSlots()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishTrip?.()});
reducedMotion.addEventListener('change',()=>finishTrip?.());
