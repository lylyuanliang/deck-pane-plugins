import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/slot-height.js',import.meta.url),'utf8');
const card={id:'sample',preferredHeight:390};
const payload={cardId:card.id,width:600,fitMaxHeight:550,frameless:false,height:180};
function harness(){
  const env={expanded:false,opened:true,suspended:false,moving:false,expandedHostCardId:null,
    foldedCardMaximized:false,activeHostCardId:card.id,updates:0,scheduleReportSlots(){env.updates++}};
  const hooks=runInNewContext(source+'\n({slotHeight,applySlotHeight,rememberSlotRequests,forgetRemovedSlots})',env);
  return {env,...hooks};
}

test('自适应高度按视图、宽度和上限隔离，不改写原始尺寸',()=>{
  const api=harness();
  const get=(width=600,limit=550,list=false)=>api.slotHeight(card,width,limit,list);
  api.rememberSlotRequests([{...payload,height:390}]);
  api.applySlotHeight(payload);
  assert.equal(get(),180);
  assert.equal(get(680),390);
  assert.equal(get(600,220),220);
  assert.equal(get(600,550,true),390);
  api.env.expanded=true;
  api.rememberSlotRequests([{...payload,frameless:true,height:390}]);
  api.applySlotHeight({...payload,frameless:true,height:460});
  assert.equal(get(600,550,true),460);
  assert.equal(get(),180);
  api.forgetRemovedSlots([{...card,privacy:true}]);
  assert.equal(get(),390);
  assert.equal(card.preferredHeight,390);
});

test('拒绝过期、越界和放大状态下的测量，恢复后可继续缩放',()=>{
  const api=harness();
  api.rememberSlotRequests([{...payload,height:390}]);
  for(const extra of [{width:300},{height:551},{height:NaN},{height:0},{fitMaxHeight:650},{frameless:true}]){
    api.applySlotHeight({...payload,...extra});
  }
  api.env.foldedCardMaximized=true;
  api.applySlotHeight(payload);
  api.env.foldedCardMaximized=false;
  assert.equal(api.env.updates,0);
  api.applySlotHeight(payload);
  assert.equal(api.env.updates,1);
  api.rememberSlotRequests([]);
  api.applySlotHeight({...payload,height:530});
  assert.equal(api.slotHeight(card,600,550,false),180);
});
