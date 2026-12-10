// 分类枚举与插件清单白名单（与宿主 src-tauri/src/plugins/manifest.rs 保持一致）

export const API_VERSION = '1.0';

// 宿主允许插件声明的最小权限白名单；这里多一个都会让宿主拒绝加载
export const ALLOWED_PERMISSIONS = [
  'shell.launch',
  'fs.read',
  'clipboard.read',
  'clipboard.write',
  'net.fetch',
  'system.stats',
  'desktop.icons',
];

// 市场分类；新增分类要同时改 entries 校验与客户端筛选条
export const CATEGORIES = [
  { id: 'theme', title: { zh: '主题与外观', en: 'Themes & Appearance' } },
  { id: 'ui', title: { zh: '界面卡片', en: 'Cards & UI' } },
  { id: 'usage', title: { zh: '使用增强', en: 'Usage' } },
  { id: 'tools', title: { zh: '工具', en: 'Tools' } },
  { id: 'notify', title: { zh: '提醒与通知', en: 'Notify' } },
  { id: 'docs', title: { zh: '文档与笔记', en: 'Docs' } },
  { id: 'dev', title: { zh: '开发', en: 'Development' } },
  { id: 'fun', title: { zh: '趣味', en: 'Fun' } },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export const UPDATE_POLICIES = ['auto-patch', 'auto-minor', 'manual'];

// 收录规则里的硬阈值
export const LIMITS = {
  maxUnpackedBytes: 20 * 1024 * 1024,
  publishDelayMs: 24 * 60 * 60 * 1000,
  maxVersionProbes: 3,
};
