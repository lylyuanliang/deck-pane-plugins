// 引擎选择、服务授权与目录索引均由宿主管理，工作区只提交关键词。
function queryLocalFiles(query) {
  if (parent === window) {
    return Promise.resolve({items:[], engineLabel:'', hint:'请在 Deck Pane 中使用本机搜索'});
  }
  return rpc('fs.read', {target:'workspace.files.query', query});
}

async function openSearchSettings() {
  if (parent === window) return fileMessage('请在 Deck Pane 中打开全局设置');
  fileSettings.disabled = true;
  try {
    await rpc('workspace.action', {action:'openSettings', page:'search'});
  } catch {
    if (isWorkspaceSearchOpen()) showNote('打开全局设置失败，请稍后重试');
  } finally {
    fileSettings.disabled = false;
  }
}
