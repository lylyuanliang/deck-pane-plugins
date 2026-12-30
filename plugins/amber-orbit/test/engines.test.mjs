import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = name => readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8');

function setup() {
  const calls = [], refreshes = [];
  const listeners = {};
  const stub = {addEventListener() {}};
  const parent = {postMessage(request) {
    const {pluginId, reqId, method, params} = request;
    calls.push({method, params:{...params}});
    listeners.message({source:parent, data:{
      type:'td-rpc-response', pluginId, reqId,
      result:{engineLabel:'本机服务', items:[], hint:''},
    }});
  }};
  const context = {
    window:{addEventListener(name, fn) { listeners[name] = fn; }},
    parent, dock:stub, document:stub, started:true, setTimeout, clearTimeout,
    fileSettings:{}, isWorkspaceSearchOpen:() => true,
    requestFileSearch:options => refreshes.push({...options}),
  };
  const api = runInNewContext([read('bridge'), read('engines'),
    '({queryLocalFiles, openSearchSettings, pluginId})'].join('\n'), context);
  return {api, context, calls, refreshes, notify:listeners.message};
}

test('查询仅传关键词，设置入口直达宿主全局搜索页', async () => {
  const {api, context, calls} = setup();
  const result = await api.queryLocalFiles('测试');
  assert.equal(result.engineLabel, '本机服务');
  await api.openSearchSettings();
  assert.equal(context.fileSettings.disabled, false);
  assert.deepEqual(calls, [
    {method:'fs.read', params:{target:'workspace.files.query', query:'测试'}},
    {method:'workspace.action', params:{action:'openSettings', page:'search'}},
  ]);
});

test('仅在搜索框打开且收到匹配的宿主通知时刷新下区', () => {
  const {api, context, refreshes, notify} = setup();
  const data = {type:'td-host-event', pluginId:api.pluginId, event:'workspace.searchChanged'};
  const source = context.parent;
  notify({source:{}, data});
  notify({source, data:{...data, pluginId:'other'}});
  notify({source, data});
  context.isWorkspaceSearchOpen = () => false;
  notify({source, data});
  assert.deepEqual(refreshes, [{refreshOnly:true}]);
});
