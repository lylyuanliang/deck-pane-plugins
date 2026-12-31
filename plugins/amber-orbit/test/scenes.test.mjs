import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const internalTokens = Object.fromEntries(
 read('src/internal-tokens.css')
  .replace(/^:root\{|\}\s*$/g,'')
  .split(';')
  .filter(Boolean)
  .map(pair => { const idx = pair.indexOf(':'); return [pair.slice(0, idx), pair.slice(idx + 1)]; })
);
const tokens = { ...internalTokens, ...JSON.parse(read('themes/amber.json')) };

function paletteHarness(){
 const props=new Map(), ornament={};
 const host={dataset:{},style:{
  setProperty:(key,value)=>props.set(key,value),
  removeProperty:key=>props.delete(key)
 },classList:{toggle(){}}};
 const base=Object.assign(Object.keys(tokens),{getPropertyValue:key=>tokens[key]});
 const api=vm.runInNewContext(read('src/scenes.js')+'\n'+read('src/palettes.js')+';({applyPalette,palettes,scenes})',{
  host,document:{createElementNS:()=>ornament},dial:{append(){}},
  preferences:{},mesh:null,getComputedStyle:()=>base,refreshScenePalette(){}
 });
 return {...api,host,props,ornament};
}

test('场景资源完整，材质与外圈独立，原生图标不参与换色',()=>{
 const {applyPalette,scenes,palettes,props,ornament}=paletteHarness();
 const faces=new Set(),dials=new Set();
 assert.equal(Object.keys(palettes).length,9);
 for(const id of Object.keys(scenes)){
  for(const suffix of ['','-small']){
   const webp=readFileSync(new URL('../src/art/'+id+suffix+'.webp',import.meta.url));
   assert.equal(webp.subarray(0,4).toString('ascii'),'RIFF');
   assert.equal(webp.subarray(8,12).toString('ascii'),'WEBP');
  }
  applyPalette(id);
  for(const [key,color] of props){
   assert.ok(key in tokens||key.startsWith('--scene-'),key);
   assert.ok(!key.startsWith('--td-amber-icon-'),key);
   assert.doesNotMatch(color,/NaN|undefined/);
  }
  faces.add(props.get('--td-amber-face-1'));
  dials.add(ornament.innerHTML);
 }
 assert.equal(faces.size,3);
 assert.equal(dials.size,3);
});

test('切回经典配色会清理场景覆盖，未知值回退琥珀',()=>{
 const {applyPalette,props,host,ornament}=paletteHarness();
 applyPalette('tide');
 const initial=new Map(props);
 applyPalette('candy');
 applyPalette('neon');
 applyPalette('alpine');
 applyPalette('tide');
 assert.deepEqual(props,initial);
 assert.equal(ornament.innerHTML,'');
 applyPalette('__proto__');
 assert.equal(host.dataset.palette,'amber');
 assert.ok(!props.has('--td-text-primary'));
 assert.ok(!props.has('--scene-second'));
});

test('palettes 兼容 CSS Color 4 空格斜杠格式，scenes 卡片底色保留宿主 --td-alpha',()=>{
 const modernTokens = {
  ...tokens,
  '--td-card-bg': 'rgb(241 253 249 / 0.9)',
  '--td-item-bg': 'rgb(0 105 94 / 0.08)',
  '--td-card-border': 'rgb(0 105 94 / 0.22)',
 };
 const props=new Map(), ornament={};
 const host={dataset:{},style:{
  setProperty:(key,value)=>props.set(key,value),
  removeProperty:key=>props.delete(key)
 },classList:{toggle(){}}};
 const base=Object.assign(Object.keys(modernTokens),{getPropertyValue:key=>modernTokens[key]});
 const api=vm.runInNewContext(read('src/scenes.js')+'\n'+read('src/palettes.js')+';({applyPalette})',{
  host,document:{createElementNS:()=>ornament},dial:{append(){}},
  preferences:{},mesh:null,getComputedStyle:()=>base,refreshScenePalette(){}
 });
 api.applyPalette('tide');
 assert.match(props.get('--td-card-bg'), /^rgba\(\d+,\d+,\d+,0\.9\)$/);
 api.applyPalette('alpine');
 assert.match(props.get('--td-card-bg'), /var\(--td-alpha/);
});
