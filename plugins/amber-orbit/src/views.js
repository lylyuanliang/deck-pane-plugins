// 展开和合并共用入口渲染与视图控件。每次只重建发生变化的那一组。
const viewNames=['图标','列表','缩略图'];
let expanded=false, moving=false, picked=0;
const node=(tag,cls,txt)=>{const e=document.createElement(tag);e.className=cls;if(txt!=null)e.textContent=txt;return e};
const vector=d=>'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
const signs=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12','M3 4h18v16H3zM3 16l6-6 6 6 3-3 3 3M15 8h1'];
const atlas=node('div','atlas'),indexCol=node('aside','indexCol'),indexView=node('div','index'),cardIndex=node('div','index cardIndex'),stack=node('div','stack'),layout=q('.layout'),desk=q('.desk'),replay=q('.replay');
atlas.hidden=true;atlas.id='all-faces';add.setAttribute('aria-controls',atlas.id);
stack.tabIndex=0;stack.setAttribute('aria-label','所有工作区内容');
indexCol.append(indexView,cardIndex);
atlas.append(indexCol,stack);layout.after(atlas);
const flight=node('canvas','flight');flight.hidden=true;desk.append(flight);
function updateHeader(){
 add.innerHTML=vector(expanded?navigation[modelId].icon:'M3 3h18v4H3zM3 10h18v4H3zM3 17h18v4H3z')+(expanded?'合并'+navigation[modelId].short:'展开全部');
 add.setAttribute('aria-expanded',String(expanded));
 replay.hidden=expanded;
}
function sizeItems(box,i){
 const {size,mode}=spaces[i].view;
 box.style.setProperty('--icon',size+'px');
 box.style.setProperty('--cell',Math.max(74,size+30)+'px');
 box.style.setProperty('--wide',Math.round(30+size*1.69)+'px');
 box.className='items v'+mode;
}
function buildItems(i,items=contents(i)){
 const box=node('div','items');sizeItems(box,i);
 const {mode}=spaces[i].view;
 for(const t of items){
  const openEntry=()=>{if(expanded)mark(i);launch(t,item.querySelector('img,.ico'))};
  const item=button('','entry',e=>{
   if(expanded)mark(i);
   // 默认双击打开（与宿主「单击打开项目」一致）；键盘 Enter/Space 触发的合成 click（detail === 0）直接启动
   if(singleClickOpen||e?.detail===0)openEntry();
  });
  item.ondblclick=()=>{if(!singleClickOpen)openEntry()};
  entryMeta.set(item,{item:t,spaceIndex:i});
  item.title=t.path?t.name+'\n'+t.path:t.name;
  const img=icon(t);
  if(mode===2){
   const frame=node('div','previewBox');
   const src=previewOf(t);
   if(src){
    const photo=new Image();photo.alt='';photo.className='photo';photo.decoding='async';
    photo.onerror=()=>photo.replaceWith(img);
    photo.src=src;frame.append(photo);
   }else frame.append(img);
   const ext=t.path?.match(/\.([a-z0-9]{1,6})$/i)?.[1].toUpperCase();
   const label=t.folder?'目录':t.kind==='app'||ext==='EXE'||ext==='LNK'?'应用':ext||'文件';
   frame.append(node('em','',label));item.append(frame);
  }else item.append(img);
  const k=badge(t.name);
  item.append(node('span','',mode!==1&&k>=0?art[k][0]:t.name));box.append(item);
 }
 if(!items.length)box.append(node('span','tally','暂无入口，合并后可添加'));
 return box;
}
function viewTools(i,box,area,items){
 const modes=node('div','modes'),meter=node('label','measure'),scaleBar=node('input',''),readout=node('output','');
 const state=spaces[i].view;
 modes.setAttribute('role','group');modes.setAttribute('aria-label',spaces[i].name+'的展示方式');
 let repaintJob=0;
 function repaint(){
  if(repaintJob)return;
  repaintJob=requestAnimationFrame(()=>{
   repaintJob=0;
   paintTexture(i);
   if(expanded && !moving){renderGem(i);if(picked!==i)mark(i)}
   else if(!busy && !suspended)schedule();
  });
 }
 viewNames.forEach((name,k)=>{
  const b=button('','',()=>{
   if(moving||state.mode===k)return;
   state.mode=k;
   [...modes.children].forEach((child,j)=>child.setAttribute('aria-pressed',String(j===k)));
  if(box){
   invalidatePanelCache([i]);
   const next=buildItems(i,items);box.replaceWith(next);box=next;
   if(spaces[i]?.rows.length===1&&!expanded)itemsDomCache.set(i,next);
   fx(next,[{opacity:.2,transform:'translateY(6px)'},{opacity:1,transform:'none'}],180);
  }
   repaint();persist();
  });
  b.setAttribute('aria-pressed',String(k===state.mode));b.innerHTML=vector(signs[k])+name;modes.append(b);
 });
 Object.assign(scaleBar,{type:'range',min:32,max:80,step:2,value:state.size});
 scaleBar.setAttribute('aria-label',spaces[i].name+'图标大小');
 readout.textContent=state.size+' px';
 scaleBar.oninput=()=>{
  state.size=Number(scaleBar.value);readout.textContent=state.size+' px';
  if(box)sizeItems(box,i);
  invalidatePanelCache([i]);
  repaint();
 };
 // 拖动时立即重绘，放开滑块后只写一次配置。
 scaleBar.onchange=()=>persist();
 meter.append('大小',scaleBar,readout);area.append(modes,meter);
}
