const modelDrawers={scroll:drawScroll,wheel:drawWheel,race:drawRace,shelf:drawShelf,galaxy:drawGalaxy,cards:drawCards,tree:drawTree};
let modelId='dice', modelPosition=0, modelDirection=1;
const modelAnchors=[];
const originalBadge=summon.querySelector('svg').innerHTML;
const isDie=()=>modelId==='dice';
function modelLabel(){
 const label=(opened?'收起':'唤出')+navigation[modelId].short;
 summon.setAttribute('aria-label',label);
 q('.summon .tag').textContent=label;
}
function applyModel(id,preview=false){
 stop();
 if(drag&&cv.hasPointerCapture(drag.id))cv.releasePointerCapture(drag.id);
 drag=null;prior=null;
 modelId=host.dataset.model=safeModel(id);
 const fi = activeFaceIndex();
 modelPosition=fi;attitude=target(fi);
 const model=navigation[modelId],icon='<path d="'+model.icon+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>';
 summon.querySelector('svg').innerHTML=isDie()?originalBadge:
  '<rect x="2" y="2" width="60" height="60" rx="16" fill="var(--td-amber-badge-bg)" stroke="var(--rim)"/><g transform="translate(8 8) scale(2)" color="var(--pale)">'+icon+'</g>';
 modelLabel();
 cv.setAttribute('aria-label',model.name+'，'+model.hint);
 updateHeader();
 if(expanded)spaces.forEach((_,i)=>renderGem(i));
 else if(preview&&opened&&!suspended)settle('preview');
 else render();
}
function modelColors(){
 const palette=palettes[host.dataset.palette];
 return {
  accent:currentScene?.accent||'#'+palette[5],gold:currentScene?.second||'#'+palette[4],
  ink:currentScene?.ink||'#'+palette[6],dark:'#'+palette[1],light:host.dataset.tone==='light'
 };
}
// 节点的命中路径、展开起点均取自实际绘图矩阵，包括局部坐标旋转。
function modelNode(ctx,i,x,y,r,options,colors,record){
 const {shape='circle',angle=0}=options;
 const focus=record&&i===activeFaceIndex(),hot=record&&hovered===i;
 const {accent,ink,gold,dark,light}=colors;
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 const p=new Path2D();
 if(shape==='circle')p.arc(0,0,r,0,2*PI);
 else p.roundRect(-r,-r,2*r,2*r,r*.32);
 if(record){
  const mat=ctx.getTransform(),path=new Path2D();
  const hit=options.hit;
  if(hit){
   const area=new Path2D();
   area.roundRect(-hit[0]/2,-hit[1]/2,hit[0],hit[1],5);
   path.addPath(area,mat);
  }else path.addPath(p,mat);
  paths.push({p:path,i});
  modelAnchors[i]={x:mat.e/cv.width,y:mat.f/cv.height,r:r*Math.hypot(mat.a,mat.b)/cv.width,angle:Math.atan2(mat.b,mat.a)};
 }
 const edge=hot?gold:accent;
 if((hot||focus)&&motion()){ctx.shadowBlur=hot?18:10;ctx.shadowColor=edge}
 const fill=ctx.createLinearGradient(0,-r,r,r);
 fill.addColorStop(0,light?'#ffffff':currentScene?.top||'#'+palettes[host.dataset.palette][2]);
 fill.addColorStop(1,light?currentScene?.base||'#ffffff':dark);
 ctx.fillStyle=fill;ctx.fill(p);ctx.shadowBlur=0;
 ctx.lineWidth=hot||focus?3.4:1.5;ctx.strokeStyle=focus?gold:edge;ctx.stroke(p);
 ctx.save();ctx.clip(p);
 if(showPips){
  ctx.fillStyle=ink;ctx.font='bold '+r*.83+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(pad(i+1),0,0);
  ctx.restore();
  ctx.restore();
  return;
 }
 const card=cardAtFace(i);
 if(card){
  drawCardFaceGlyph(ctx,card,i,r*.88,1,false);
  ctx.restore();
  ctx.restore();
  return;
 }
 const texture=thumbFaces[i],first=spaces[i]?.rows.find(row=>row.items.length)?.items[0];
 const image=first&&decoded.get(sourceOf(first));
 if(texture&&(r>=30||!image?.naturalWidth)){
  const w=r*(shape==='circle'?1.23:1.49);
  ctx.drawImage(texture,-w,-w,w*2,w*2);
 }else if(image?.naturalWidth){
  ctx.drawImage(image,-r*.72,-r*.72,1.44*r,1.44*r);
 }else{
  drawEmptyFaceGlyph(ctx,spaces[i],i,r*.88,1,false);
 }
 ctx.restore();
 ctx.restore();
}
function drawModel(energy,arrival){
 const n=Math.max(1,faceCount()),colors=modelColors();
 paths=[];modelAnchors.length=0;
 cx.save();cx.scale(cv.width/500,cv.height/500);
 modelDrawers[modelId]({
  ...colors,ctx:cx,n,pos:modelPosition,direction:modelDirection,active:activeFaceIndex(),energy:motion()?energy:0,time:performance.now(),
  delta:i=>relativeIndex(i,modelPosition,n),
  node:(i,x,y,r,opts={})=>modelNode(cx,i,x,y,r,opts,colors,true)
 });
 cx.restore();
 const point=modelAnchors[activeFaceIndex()];
 if(point&&energy>.02&&motion()){
  const x=point.x*cv.width,y=point.y*cv.height,r=point.r*cv.width;
  // 沿选中节点的外侧勾出双轨，避免遮挡中心的应用图标。
  for(let j=0;j<2;j++){
   drawWake(cx,trail[j]??=[],x+(j?1:-1)*r*.84,y,performance.now(),energy*.86,1.3);
  }
  focusArcs(cx,x,y,r,arrival);
 }else trail=[];
}
function drawModelGem(ctx,i,s){
 const square=['wheel','shelf'].includes(modelId);
 modelNode(ctx,i,0,0,s*.42,{shape:square?'round':'circle'},modelColors(),false);
}
function trackModel(e){
 const n=Math.max(1,faceCount()),mode=navigation[modelId].axis;
 const [,x,y]=drag.past.at(-1);
 let delta=(mode==='y'?y-e.clientY:x-e.clientX)*Math.min(8,n)/drag.width;
 if(mode==='arc'){
  const ax=x-drag.cx,ay=y-drag.cy,bx=e.clientX-drag.cx,by=e.clientY-drag.cy;
  const sign=modelId==='race'?1:-1;
  if(Math.min(Math.hypot(ax,ay),Math.hypot(bx,by))>drag.width*.12){
   delta=Math.atan2(ax*by-ay*bx,ax*bx+ay*by)*sign*n/(2*PI);
  }else delta*=sign;
 }
 if(delta)modelDirection=Math.sign(delta);
 modelPosition+=delta;
 drag.past.push([e.timeStamp,e.clientX,e.clientY,modelPosition]);
 while(drag.past.length>2&&drag.past[1][0]<e.timeStamp-90)drag.past.shift();
}
function nearestModel(extra=0){
 return wrapIndex(Math.round(modelPosition+extra),Math.max(1,faceCount()));
}
// 每个模型单独编排出场、切换和落位。只在手势或动画期间申请下一帧。
const modelMotions={
 scroll:['scaleY(.035)','translateY(-6%) scaleY(.94)',680],
 wheel:['translateY(10%) scale(.72)','translateY(8px)',850],
 race:['translateX(-32%) skewX(-12deg) scale(.76)','translateX(-12px) skewX(-1deg)',520],
 shelf:['perspective(700px) rotateY(-78deg)','perspective(700px) rotateY(-9deg)',610],
 galaxy:['rotate(-60deg) scale(.24)','scale(.97)',920],
 cards:['translateY(30%) rotate(-19deg) scale(.35)','rotate(-1.3deg) translateY(1.5%)',570],
 tree:['scale(.06)','translateY(6px) scale(.98)',790]
};
function settleModel(kind){
 const intro=kind==='intro'||kind==='preview',id=sceneId;
 const [entry,shift,ms]=modelMotions[modelId];
 const n=Math.max(1,faceCount());
 const cur=activeFaceIndex();
 // 轮架和路面固定，让座舱与赛车沿真实轨迹进场。
 const travel=intro&&navigation[modelId].axis==='arc'?Math.min(n*.4,4):0;
 const from=travel?cur-travel:modelPosition;
 const distance=travel||relativeIndex(cur,from,n);
 if(distance!==0)modelDirection=Math.sign(distance);
 const duration=ms*(intro?1.18:kind==='flick'?.83:1);
 const finish=()=>{
  modelPosition=cur;attitude=target(cur);prior=null;busy=opening=false;
  orbit.classList.remove('hot');render();
 };
 if(rm()||suspended||document.hidden){finish();return}
 busy=true;opening=intro;orbit.classList.add('hot');
 if(intro){
  fx(cv,[{transform:entry,opacity:0},{opacity:1,offset:.36},{transform:'none'}],duration);
  if(kind==='intro'){
   cast();
   if(!activeHostCardId)fx(pane,[{opacity:0,transform:shift},{opacity:1,transform:'none'}],duration*.62,duration*.2);
  }
 }
 let revealed=false,linked=false;
 const start=performance.now();
 const frame=now=>{
  if(id!==sceneId)return;
  const t=clamp((now-start)/duration),rise=1-Math.pow(1-t,3);
  const energy=Math.sin(PI*t);
  const bounce=['wheel','cards','tree'].includes(modelId)?Math.sin(t*PI*2)*t*.028:0;
  modelPosition=from+distance*(rise-bounce);
  if(!revealed&&t>=.25){
   revealed=true;
   if(!intro&&!activeHostCardId)fx(pane,[{opacity:.8,transform:shift},{opacity:1,transform:'none'}],duration*.53);
  }
  if(t<1){
   render(1,0,energy,clamp((t-.34)/.66));
   if(!linked&&t>=(intro?.6:.48)){linked=true;lightToPanel()}
   animation=requestAnimationFrame(frame);
  }
  else finish();
 };
 animation=requestAnimationFrame(frame);
}
// 从各模型实际锚点到目录缩略图。合并时沿同一条曲线反向返回。
function modelFlight(i,rect,tx,ty,k,curl){
 const a=modelAnchors[i],side=i%2?-1:1;
 let x=rect.x+a.x*rect.width,y=rect.y+a.y*rect.height,angle=a.angle*(1-k),sx=1,sy=1;
 switch(modelId){
  case 'scroll':sy=1-.77*curl;y-=curl*45;break;
  case 'wheel':x+=curl*(a.y-.5)*220;y-=curl*(a.x-.5)*220;angle+=.14*curl*side;break;
  case 'race':{
   const lane=rect.x+rect.width*.72;
   x+=(lane-x)*curl;y-=curl*57;angle-=.37*curl;break;
  }
  case 'shelf':sx=1-.86*curl;y-=curl*74;break;
  case 'galaxy':x+=curl*(a.y-.5)*370;y-=curl*(a.x-.5)*370;angle+=PI*2*k;break;
  case 'cards':angle+=side*curl*.93;x+=side*curl*83;sy=1-.5*curl;break;
  case 'tree':x+=curl*side*40;y-=curl*(100+i%4*14);angle+=curl*side*.45;break;
 }
 const c=Math.cos(angle),s=Math.sin(angle);
 return {x:x+(tx-x)*k,y:y+(ty-y)*k,u:[c*sx,s*sx],v:[-s*sy,c*sy],start:a.r*rect.width/.42};
}
