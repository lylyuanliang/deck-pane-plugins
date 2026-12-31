// 默认内置 4 个扁平整理分区（正四面体/三棱锥）：按类型归类 + 独立「临时空间」，不再嵌套子下拉框。
const groups = [
  ['应用与快捷方式', 'app'],
  ['桌面文件夹', 'folder'],
  ['桌面文件', 'file'],
  ['临时空间', 'temp'],
];
const matches = [/^(intellij )?idea\b/i, /^(visual studio code|vs\s?code)\b/i,
  /^docker\b/i, /^postman\b/i, /^zcode\b/i, /^steam\b/i, /^pycharm\b/i, /^lithe\b/i,
  /^navicat\b/i, /^tiny\s?rdm\b/i, /^mqttx\b/i, /^mobax(term)?\b/i];
const badge = name => matches.findIndex(re => re.test(name));
const idOf = item => item.cardId ? JSON.stringify([item.cardId, item.itemId]) : item.path.replaceAll('/', '\\').toLowerCase();
// 离线导入的程序原图按路径独立保存，不随翻面和编辑重复发送。
const originalIcons = new Map();
function loadOriginalIcons(icons) {
  originalIcons.clear();
  if (!icons || typeof icons !== 'object' || Array.isArray(icons)) return;
  for (const [path,src] of Object.entries(icons)) {
    if (typeof src === 'string' && src.length <= 65536 &&
        /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(src)) {
      originalIcons.set(idOf({path}),src);
    }
  }
}
function importedIcon(item) {
  return item.cardId ? undefined : originalIcons.get(idOf(item));
}
const pad = x => String(x).padStart(2, '0');
const unique = items => [...new Map(items.map(item => [idOf(item), item])).values()];
function fresh() {
  return groups.map(([name]) => ({name, rows: [{title: name, items: []}]}));
}
// 与宿主 WINDOWS_DESKTOP_SYSTEM_ICONS 严格一致的受信任桌面系统图标 CLSID 白名单
const systemIconClsids = new Set([
  '{20D04FE0-3AEA-1069-A2D8-08002B30309D}',
  '{59031A47-3F72-44A7-89C5-5595FE6B30EE}',
  '{645FF040-5081-101B-9F08-00AA002F954E}',
  '{5399E694-6CE5-4D6C-8FCE-1D8870FDCBA0}',
  '{F02C1A0D-BE21-4350-88B0-7367FC96EF3C}',
]);
function isSystemIconPath(path) {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  const lower = trimmed.toLowerCase();
  const clsid = lower.startsWith('shell:::')
    ? trimmed.slice(8)
    : trimmed.startsWith('::')
      ? trimmed.slice(2)
      : '';
  return !!clsid && systemIconClsids.has(clsid.toUpperCase());
}
function isSystemEntry(item) {
  return !!item && !item.cardId && (item.system === true || isSystemIconPath(item.path));
}
function entry(name, path, folder = false) {
  if (typeof path !== 'string') return null;
  if (isSystemIconPath(path)) {
    const label = typeof name === 'string' && name.trim() ? name.trim() : '系统图标';
    return {name: label.slice(0, 80), path: path.trim(), folder: false, system: true};
  }
  if (!/^[a-z]:[\\/]/i.test(path) || /[\x00-\x1f"<>|*?]/.test(path)) return null;
  if (!folder && /\.(ps1|cmd|bat|vbs|js|wsf|com)$/i.test(path)) return null;
  const leaf = path.split(/[\\/]/).pop() || path;
  const label = typeof name === 'string' && name.trim() ? name.trim() : leaf;
  return {name: label.replace(/\.(exe|lnk)$/i, '').slice(0, 80) || leaf, path, folder: !!folder};
}
function suggest(items, icons) {
  const seenName = new Set();
  const tools = unique(items).filter(item => {
    if (item.cardId ? item.kind !== 'app' : (item.folder || !/\.(exe|lnk)$/i.test(item.path))) return false;
    const label = String(item.name || '').trim().toLowerCase();
    if (!label || seenName.has(label)) return false;
    seenName.add(label);
    return true;
  });
  // 去掉硬编码开发软件列表：优先选取带有真实图标的常用应用，避免 Dock 出现纯字母占位。
  const withIcon = icons && typeof icons.has === 'function'
    ? tools.filter(t => icons.has(idOf(t)) || importedIcon(t))
    : [];
  const pool = withIcon.length > 0 ? [...withIcon, ...tools.filter(t => !withIcon.includes(t))] : tools;
  return pool.slice(0, 6);
}

const nonempty = v => typeof v === 'string' && v.length > 0;
function validState(data) {
  const app = x => x && (x.cardId
    ? nonempty(x.cardId) && nonempty(x.itemId)
    : nonempty(x.name) && !!entry(x.name, x.path, x.folder));
  return (data?.version === 2 || data?.version === 3) && Array.isArray(data.spaces) &&
    data.spaces.length >= 4 && data.spaces.length <= 20 &&
    data.spaces.every(s => nonempty(s?.name) && Array.isArray(s.rows) &&
      s.rows.length && s.rows.every(r => nonempty(r?.title) && Array.isArray(r.items) && r.items.every(app) &&
        (r.sourceId == null || nonempty(r.sourceId)) &&
        (r.excluded == null || (Array.isArray(r.excluded) && r.excluded.every(nonempty))))) &&
    Array.isArray(data.pins) && data.pins.length <= 8 && data.pins.every(app);
}

let preferences = {};
let showPips = false, spaces = fresh(), pins = [], manualPins = false, openRow = 0, desktop = [], sources = [];
let hostCards = [], activeHostCardId = null;
const faceCount = () => spaces.length + hostCards.length;
const isCardFace = i => i >= spaces.length && i < spaces.length + hostCards.length;
const cardAtFace = i => isCardFace(i) ? hostCards[i - spaces.length] : null;
const faceLabel = i => {
  const card = cardAtFace(i);
  if (card) return pad(i + 1) + ' · ' + card.title + (card.privacy ? '（锁）' : '');
  return spaces[i] ? pad(i + 1) + ' · ' + spaces[i].name : '';
};
const activeFaceIndex = () => {
  if (activeHostCardId) {
    const ci = hostCards.findIndex(c => c.id === activeHostCardId);
    if (ci >= 0) return spaces.length + ci;
  }
  return active;
};
const library = () => unique([...sources, ...desktop, ...spaces.flatMap(s => s.rows.flatMap(r => r.items)), ...pins]);

// 使用工作区自身的设置，避免改名、重排和新增时串用其他面的参数。
function faceView(space) {
  const {mode, size} = space?.view || {};
  return {
    mode: [0, 1, 2].includes(mode) ? mode : 0,
    size: Number.isInteger(size) && size >= 32 && size <= 80 ? size : 56
  };
}

// 图片只接受已导入的本地 PNG，限制单张大小和解码尺寸。
function validPreview(src) {
  if (typeof src !== 'string' || src.length > 524288 ||
      !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(src)) return false;
  try {
    const header = atob(src.slice(22,54));
    if (header.slice(12,16) !== 'IHDR') return false;
    const size = new DataView(Uint8Array.from(header,c=>c.charCodeAt(0)).buffer);
    return [size.getUint32(16),size.getUint32(20)].every(n=>n>0 && n<=4096);
  } catch { return false; }
}
const previews = new Map();
function loadPreviews(data) {
  previews.clear();
  for (const [path,src] of Object.entries(data || {})) {
    if (validPreview(src)) previews.set(idOf({path}),src);
  }
}
const previewOf = t => t.cardId ? undefined : previews.get(idOf(t));

// 人工拖放或从编辑器再次添加的入口属于独立选择，不随上一批整理一起撤销。
function manualEntry(item) {
  if (!Object.hasOwn(item, 'organizeStamp')) return item;
  const copy = {...item};
  delete copy.organizeStamp;
  return copy;
}

function snapshot(index) {
  const ref = item => item.cardId ? {cardId:item.cardId, itemId:item.itemId}
    : {name:item.name, path:item.path, folder:item.folder, ...(item.automatic ? {automatic:true} : {}),
      ...(Number.isInteger(item.organizeStamp) ? {organizeStamp:item.organizeStamp} : {})};
  const data = spaces.map(space => ({
    name: space.name, view: faceView(space),
    rows: space.rows.map(row => ({
      title: row.sourceId ? '容器' : row.title,
      sourceId: row.sourceId, excluded: row.excluded, items: row.items.map(ref)
    }))
  }));
  return { version:3, spaces:data, active:index, showPips, preferences, manualPins, pins:pins.map(item => ref(manualEntry(item))) };
}

// 通用容器卡由宿主「卡片」独立承载，不再混入桌面整理分区（避免重复与下拉框嵌套）。
function reconcile(containers) {
  void containers;
  sources = [];
  if (!manualPins) {
    pins = [];
  }
}

function toggleItem(items, item, row) {
  const index = items.findIndex(x => idOf(x) === idOf(item));
  if (index >= 0) items.splice(index, 1);
  else items.push(manualEntry(item));
  if (item.cardId && row?.sourceId === item.cardId) {
    const excluded = new Set(row.excluded);
    if (index >= 0) excluded.add(item.itemId);
    else excluded.delete(item.itemId);
    row.excluded = [...excluded];
  }
}
