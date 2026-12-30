import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const api=runInNewContext(read('navigation')+'\n'+read('library')+'\n'+read('organizer')+
 '\n({routeDesktop,ruleTarget,normalizePreferences,desktopEntry,snapshot,spaces})',
 {host:{addEventListener(){}}});
const file=(name,kind='file')=>api.desktopEntry({name,path:'D:/Desktop/'+name,kind});
const prefs=api.normalizePreferences({enabled:true,target:3,rules:[
 {kind:'image',keyword:' 蓝 ',target:1},{kind:'any',keyword:'test',target:0},
 {kind:'folder',keyword:'',target:4},{kind:'app',keyword:'',target:5}
]},6);
const fresh=()=>Array.from({length:6},()=>({rows:[{items:[]}]}));
const row=(all,i)=>all[i].rows[0].items;
test('优先级由上到下，支持类型、关键词和默认区域',()=>{
 for(const [name,expected,kind] of [['蓝TEST.png',1],['Test.pdf',0],['相册',4,'folder'],['demo.LNK',5],['新文件.txt',3]]){
  assert.equal(api.ruleTarget(file(name,kind),prefs),expected);
 }
});
test('目标无效时关闭自动整理，剔除越界规则并限制条数',()=>{
 const data=api.normalizePreferences({enabled:true,target:7,rules:[null,{kind:'bad',target:0,keyword:''},
  {kind:'any',target:6,keyword:''},...Array(30).fill(prefs.rules[0])]},6);
 assert.equal(data.enabled,false);
 assert.equal(data.rules.length,24);
 assert.ok(data.rules.every(r=>r.target===1));
});
test('排除危险扩展名、非法路径、网址和下载中间文件',()=>{
 for(const name of ['a.ps1','a.cmd','a.reg','a.LnK.url','a.crdownload','a.tmp','a.js'])assert.equal(file(name),null);
 assert.equal(api.desktopEntry({path:'https://example.org/'}),null);
 assert.equal(file('a.lnk','url'),null);
 assert.equal(file('a.tmp','folder').folder,true);
});
test('只加入新路径，忽略已有入口、Dock 和重复事件，手动移动后不回弹',()=>{
 const all=fresh(),old=file('旧入口.lnk'),app=file('新入口.exe'),doc=file('a.doc'),pin=file('pin.exe');
 row(all,1).push(doc);
 const after=[old,app,file('新入口.EXE'),doc,pin];
 const first=api.routeDesktop(all,[pin],[old],after,[],prefs);
 assert.equal(first.added,1);
 assert.equal(row(all,5)[0].automatic,true);
 row(all,0).push(row(all,5).pop());
 assert.equal(api.routeDesktop(all,[pin],after,after,[],prefs).added,0);
 assert.equal(row(all,5).length,0);
 assert.equal(row(all,0).length,1);
 assert.equal(row(all,1)[0],doc);
});
test('重命名跟随原区域，删除只清除自动入口，手工入口保留',()=>{
 const all=fresh(),a=file('a.txt'),b=file('test.txt'),manual=file('manual.exe');
 row(all,2).push(manual);
 api.routeDesktop(all,[],[manual],[a,manual],[],prefs);
 const result=api.routeDesktop(all,[],[a,manual],[b],[{oldPath:a.path,newPath:b.path}],prefs);
 assert.equal(result.added,0);
 assert.equal(row(all,3)[0].path,b.path);
 assert.equal(row(all,2)[0],manual);
 api.routeDesktop(all,[],[b],[],[],prefs);
 assert.equal(row(all,3).length,0);
});
test('关闭时不分类，存档保留自动标记',()=>{
 const all=fresh(),a=file('new.exe');
 assert.equal(api.routeDesktop(all,[],[],[a],[],{...prefs,enabled:false}).added,0);
 const fourPrefs=api.normalizePreferences({enabled:true,target:3,rules:[{kind:'app',keyword:'',target:0}]},api.spaces.length);
 api.routeDesktop(api.spaces,[],[],[a],[],fourPrefs);
 assert.equal(row(api.snapshot(1).spaces,0)[0].automatic,true);
});

function organizeHarness(state, readOnly=false) {
  const updates=[];
  let saves=0;
  const hooks={
    state, readOnly, host:{addEventListener(){}},
    refreshAtlasContent(indices){updates.push([...indices])},
    persist(){saves++}, saves:()=>saves, updates,
    moving:false, isEntryDragging:()=>false, desktopRequest:null,
    iconCache:new Map(), refreshCandidates:null, showNote(){},
    contents:i=>hooks.state.spaces[i].rows.flatMap(r=>r.items)
  };
  return runInNewContext([read('navigation'),read('library'),read('organizer'),`
    if(state){ spaces=state.spaces; pins=state.pins; skipInitialOrganize=state.version===3; }
    ({spaces,pins,smartClassifyDesktop,canUndoOrganize,undoOrganize,
      manualEntry,toggleItem,snapshot,saves,updates,onDesktopChange})
  `].join('\n'),hooks);
}

test('搜索引擎由宿主管理，工作区不再保存该字段，也不修改传入的旧存档',()=>{
  const old={searchEngine:'windows',palette:'neon'};
  const prefs=api.normalizePreferences(old,4);
  assert.equal(Object.hasOwn(prefs,'searchEngine'),false);
  assert.equal(prefs.palette,'neon');
  assert.equal(old.searchEngine,'windows');
});

test('原生背景严格读取布尔偏好，兼容旧存档',()=>{
  assert.equal(api.normalizePreferences({},4).nativeBackground,false);
  assert.equal(api.normalizePreferences({nativeBackground:'false'},4).nativeBackground,false);
  assert.equal(api.normalizePreferences({nativeBackground:true},4).nativeBackground,true);
});

test('首次整理和 Dock 不进入撤销记录，手动整理重复点击仍可撤销，重启后保留',()=>{
  const a=organizeHarness(),pin=file('固定.exe'),old=file('已有.txt'),app=file('新.exe');
  a.pins.push(pin);
  assert.equal(a.smartClassifyDesktop([pin,old]),1);
  assert.equal(a.canUndoOrganize(),false);
  assert.equal(a.smartClassifyDesktop([pin,app,old,file('新.EXE')],true),1);
  assert.equal(a.smartClassifyDesktop([app,pin],true),0);
  assert.equal(a.saves(),2);
  const saved=JSON.parse(JSON.stringify(a.snapshot(0)));
  const b=organizeHarness(saved);
  assert.equal(b.canUndoOrganize(),true);
  assert.equal(b.undoOrganize(),1);
  assert.equal(b.canUndoOrganize(),false);
  assert.equal(b.undoOrganize(),0);
  assert.deepEqual(b.updates,[[0]]);
  assert.equal(b.saves(),1);
  assert.equal(row(b.spaces,2)[0].path,old.path);
  assert.equal(b.pins[0].path,pin.path);
});

test('只撤销最后一批未变更入口，保留移区、改名、手动重加及实时添加',()=>{
  const a=organizeHarness(),old=file('旧.txt');
  const files=['移区.txt','改名.txt','重加.txt','未动.txt','拖动.txt'].map(name=>file(name));
  a.smartClassifyDesktop([old],true);
  a.smartClassifyDesktop(files,true);
  const items=row(a.spaces,2);
  row(a.spaces,1).push(items.splice(1,1)[0]);
  items[1].name='新名称';
  const original=items[2];
  a.toggleItem(items,original);
  a.toggleItem(items,original);
  items.push(a.manualEntry(items.splice(3,1)[0]));
  api.routeDesktop(a.spaces,a.pins,[old,...files],[old,...files,file('实时.txt')],[],prefs);
  assert.equal(a.undoOrganize(),1);
  assert.equal(a.canUndoOrganize(),false);
  assert.equal(row(a.spaces,1)[0].name,'移区.txt');
  assert.deepEqual(Array.from(items,t=>t.name),['旧.txt','新名称','重加.txt','拖动.txt']);
  assert.equal(row(a.spaces,3)[0].name,'实时.txt');
  assert.ok(a.spaces.every(s=>s.rows.every(r=>r.items.every(t=>!('organizeStamp' in t)))));
});

test('只读存档不可撤销，撤回至空后重启不会再次自动填入',()=>{
  const a=organizeHarness(),app=file('测试.exe');
  a.smartClassifyDesktop([app],true);
  const locked=organizeHarness(a.snapshot(0),true);
  assert.equal(locked.canUndoOrganize(),false);
  assert.equal(locked.undoOrganize(),0);
  assert.equal(locked.smartClassifyDesktop([file('其他.exe')],true),0);
  assert.equal(locked.saves(),0);
  assert.equal(a.undoOrganize(),1);
  const b=organizeHarness(a.snapshot(0));
  b.onDesktopChange({shortcuts:[app]});
  assert.equal(row(b.spaces,0).length,0);
  assert.equal(b.saves(),0);
});
