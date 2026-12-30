import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../src/' + file, import.meta.url),'utf8');
function setup() {
  const document = new EventTarget();
  const context = {document, window:new EventTarget(), stack:new EventTarget()};
  return vm.runInNewContext(read('library.js') + '\n' + read('drag.js') + '\n' +
    '({planEntryMove,planEntryBatch,entryEdgeSpeed,spaces,reconcile,snapshot,idOf,document,isEntryDragging})',context);
}
const app = (name,path) => ({name,path,folder:false});

test('跨面移动按 Windows 路径去重，保留目标原有位置，未投放不修改原数据', () => {
  const {planEntryMove,idOf} = setup();
  const item = app('源','D:/apps/Tool.lnk');
  const duplicate = app('目标别名','d:\\Apps\\tool.lnk');
  const other = app('保留','D:/apps/other.lnk');
  const spaces = [
    {rows:[{items:[other,item]},{items:[duplicate]}]},
    {rows:[{items:[other]},{items:[duplicate,other,item]}]},
    {rows:[{items:[item]}]}
  ];
  const original = JSON.stringify(spaces);
  const result = planEntryMove(spaces,0,1,idOf(item));
  assert.equal(result.merged,true);
  assert.equal(result.source.flatMap(r=>r.items).length,1);
  assert.equal(result.target[1].items.length,2);
  assert.equal(result.target[1].items[0],duplicate);
  assert.equal(result.target[1].items[1],other);
  assert.equal(JSON.stringify(spaces),original);
});

test('新投放优先放入手工行，容器排除表、其他行与文件夹类型不变', () => {
  const {planEntryMove,idOf} = setup();
  const dir = {name:'资料',path:'C:/Docs',folder:true};
  const source = {rows:[{sourceId:'s',excluded:['a'],items:[dir]}]};
  const target = {rows:[{sourceId:'t',excluded:['b'],items:[]},{title:'手工',items:[]}]};
  const result = planEntryMove([source,target],0,1,idOf(dir));
  assert.equal(result.merged,false);
  assert.equal(result.source[0].items.length,0);
  assert.equal(result.target[1].items[0],dir);
  assert.equal(result.target[0].items.length,0);
  assert.deepEqual(result.target[0].excluded,['b']);
  assert.deepEqual(result.source[0].excluded,['a']);
});

test('通用容器卡不再合并进整理分区，移动与排除逻辑对现有行仍保持安全', () => {
  const {spaces,reconcile,snapshot} = setup();
  const cards = [
    {id:'a',title:'项目调试',items:[{id:'x',title:'工具',kind:'app'}]},
    {id:'b',title:'AI 助手',items:[{id:'x',title:'同号工具',kind:'app'}]}
  ];
  reconcile(cards);
  assert.equal(spaces.every(s => s.rows.length === 1 && s.rows[0].items.length === 0), true);
  assert.equal(snapshot(0).pins.length, 0);
});

test('同面、越界、空目标行及已被撤销的入口均不移动', () => {
  const {planEntryMove,idOf} = setup();
  const item = app('测试','C:/Test.exe');
  const data = [{rows:[{items:[item]}]},{rows:[{items:[]}]},{rows:[]}];
  for (const index of [-1,0,2,3,NaN,undefined]) {
    assert.equal(planEntryMove(data,0,index,idOf(item)),null);
  }
  assert.equal(planEntryMove(data,0,1,'已撤销'),null);
  assert.equal(planEntryMove(data,1,0,idOf(item)),null);
});

test('边缘滚动遵守可见边界，接近边缘加速，纵横两个方向对称', () => {
  const {entryEdgeSpeed} = setup();
  for (const value of [9,130,251]) assert.equal(entryEdgeSpeed(value,10,250),0);
  assert.ok(entryEdgeSpeed(12,10,250) < entryEdgeSpeed(30,10,250));
  assert.ok(entryEdgeSpeed(240,10,250) > 0);
  assert.equal(entryEdgeSpeed(20,10,250),-entryEdgeSpeed(240,10,250));
  assert.equal(entryEdgeSpeed(50,0,100),0);
});
const zone = (...items) => ({rows:[{items}]});
const batch = (from,...items) => items.map(item=>({from,item}));

test('跨区多选保留源顺序，同名入口和重复选择仅合入一次，不动无关分区', () => {
  const {planEntryBatch} = setup();
  const first = {...app('一','D:/1'),organizeStamp:'old'};
  const second = app('二','D:/2'), third = app('三','D:/3');
  const alias = {...app('别名','d:/2'),organizeStamp:'old'};
  const data = [zone(first,second),zone(third),zone(alias),zone(first)];
  const original = JSON.stringify(data);
  const selected = [...batch(0,first,second,second),...batch(1,third),...batch(2,alias)];
  const next = planEntryBatch(data,[],selected,2);
  assert.equal(next.count,3);
  assert.equal(next.merged,1);
  assert.equal(next.draft[0].rows[0].items.length,0);
  assert.equal(next.draft[1].rows[0].items.length,0);
  const moved = next.draft[2].rows[0].items;
  assert.equal(moved.map(t=>t.name).join(), '别名,一,三');
  assert.ok(moved.every(t=>t.organizeStamp===undefined));
  assert.equal(next.draft[3].rows,data[3].rows);
  assert.equal(JSON.stringify(data),original);
});

test('Dock 容量按去重后计算，超限或源失效时拒绝整批，不移动任何引用', () => {
  const {planEntryBatch} = setup();
  const pins = Array.from({length:7},(_,i)=>app('旧'+i,'D:/'+i));
  const a = app('八','D:/8'), b = app('九','D:/9'),data=[zone(a,b,pins[0])];
  const before = JSON.stringify([data,pins]);
  assert.equal(planEntryBatch(data,pins,batch(0,a,b),-1).overflow,1);
  assert.equal(planEntryBatch(data,pins,batch(0,a,app('无','D:/404')),-1),null);
  assert.equal(JSON.stringify([data,pins]),before);
  const ok=planEntryBatch(data,pins,batch(0,pins[0],a),-1);
  assert.equal(ok.nextPins.length,8);
  assert.equal(ok.nextPins[7],a);
  assert.equal(ok.draft[0].rows[0].items[0],b);
  assert.equal(JSON.stringify([data,pins]),before);
});

test('批量从 Dock 移回当前行，保留已有项的位置与其余固定入口',()=>{
  const {planEntryBatch} = setup();
  const pins = [app('甲','C:/1'),app('乙','C:/2'),app('丙','C:/3')];
  const spaces = [{rows:[{items:[pins[1]]},{items:[]}]}];
  const next = planEntryBatch(spaces,pins,batch(-1,pins[0],pins[1]),0,1);
  assert.equal(next.nextPins.length,1);
  assert.equal(next.nextPins[0],pins[2]);
  assert.equal(next.draft[0].rows[0].items[0],pins[1]);
  assert.equal(next.draft[0].rows[1].items[0],pins[0]);
  assert.equal(pins.length,3);
  assert.equal(spaces[0].rows[1].items.length,0);
});
// 模拟沙箱的捕获阶段，核实修饰键不会触发启动器，拖拽仅提交一次。
test('Ctrl 离散多选、Shift 连选、Esc 与重绘取消、批量投放不误触启动',()=>{
  const listeners={}, buttons=[], entryMeta=new WeakMap();
  let observeChanges, saves=0;
  function node(){
    const classes = new Set();
    return {
      isConnected:true,dataset:{},classList:{add:s=>classes.add(s),remove:s=>classes.delete(s),contains:s=>classes.has(s),toggle(){}},
      append(){},remove(){this.isConnected=false;},setAttribute(){},removeAttribute(){},
      setPointerCapture(){},hasPointerCapture(){return false;},closest(){return this;}
    };
  }
  const document={addEventListener(type,cb){listeners[type]=cb;},elementFromPoint:()=>sheet};
  const sheet=node(),dock={contains:()=>false,getBoundingClientRect:()=>({width:0}),classList:node().classList};
  const context={
    document,window:new EventTarget(),entryMeta,dock,Event,performance,
    host:{...node(),dispatchEvent(){}},stack:{contains:b=>buttons.includes(b),querySelectorAll:()=>buttons,children:[node(),sheet]},
    indexView:{contains:()=>false,querySelectorAll:()=>[]},pane:node(),editor:{hidden:true},form:{hidden:true},
    node,icon:node,active:0,moving:false,expanded:true,suspended:false,readOnly:false,fromScrolling:false,
    MutationObserver:class{constructor(cb){observeChanges=cb}observe(){}disconnect(){}},
    setTimeout:fn=>fn(),requestAnimationFrame:()=>1,cancelAnimationFrame(){},showNote(){},
    refreshAtlasContent(){},mark(){},persist(){saves++}
  };
  const {spaces,entrySelection} = vm.runInNewContext(read('library.js')+'\n'+read('drag.js')+'\n({spaces,entrySelection})',context);
  for(let i=0;i<4;i++){
    const item=app(String(i),'D:/'+i),button=node();
    spaces[0].rows[0].items.push(item);buttons.push(button);
    entryMeta.set(button,{item,spaceIndex:0});
  }
  const gesture=(i,modifiers={},drag=false)=>{
    let prevented=false;
    const e={pointerId:1,button:0,clientX:1,clientY:1,target:buttons[i],...modifiers,
      preventDefault(){prevented=true},stopImmediatePropagation(){}};
    listeners.pointerdown(e);
    if(drag)e.clientY=100;
    listeners.pointerup(e);
    listeners.click(e);
    return prevented;
  };
  const ctrl={ctrlKey:true};
  assert.equal(gesture(0),false);
  assert.ok(gesture(0,ctrl));assert.ok(gesture(3,ctrl));
  assert.equal(entrySelection.size,2);
  listeners.keydown({key:'Escape',preventDefault(){},stopImmediatePropagation(){}});
  assert.equal(entrySelection.size,0);
  gesture(0,ctrl);buttons[0].isConnected=false;observeChanges();
  assert.equal(entrySelection.size,0);
  gesture(1,ctrl);assert.ok(gesture(3,{shiftKey:true}));
  assert.equal(entrySelection.size,3);
  assert.ok(gesture(2,{},true));
  assert.equal(entrySelection.size,0);
  assert.equal(saves,1);
  assert.equal(spaces[1].rows[0].items.map(t=>t.name).join(),'1,2,3');
});
