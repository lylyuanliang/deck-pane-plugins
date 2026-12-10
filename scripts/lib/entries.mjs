// entries/ 读取与校验：一个插件一个 JSON 文件

import fs from 'node:fs';
import path from 'node:path';
import { CATEGORY_IDS, UPDATE_POLICIES } from './catalog.mjs';
import { parseVersion } from './registry.mjs';

/** 文件名（不含扩展名）由包名派生：@scope/name → @scope__name */
export function entrySlug(name) {
  return name.replace('/', '__');
}

/** 包名合法性：允许 scoped 与裸名 */
export function isValidPackageName(name) {
  return typeof name === 'string' && /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name);
}

export function isSingleLine(value) {
  return typeof value === 'string' && value.trim().length > 0 && !/[\r\n]/.test(value.trim());
}

/** 校验单条收录条目，返回错误数组（空数组表示通过） */
export function validateEntry(entry, file) {
  const errors = [];

  if (!isValidPackageName(entry.name)) {
    errors.push(`name 不是合法 npm 包名：${JSON.stringify(entry.name)}`);
  } else {
    const expected = `${entrySlug(entry.name)}.json`;
    if (path.basename(file) !== expected) {
      errors.push(`文件名必须是 ${expected}（当前是 ${path.basename(file)}）`);
    }
  }

  if (typeof entry.npmMaintainer !== 'string' || !entry.npmMaintainer.trim()) {
    errors.push('npmMaintainer 不能为空：CI 要用它证明这个包属于投稿人');
  }
  if (typeof entry.repository !== 'string' || !/^https:\/\//.test(entry.repository)) {
    errors.push('repository 必须是 https 链接（人审要读源码）');
  }
  for (const lang of ['zh', 'en']) {
    if (!isSingleLine(entry.title?.[lang])) errors.push(`title.${lang} 必须是非空单行文本`);
    if (!isSingleLine(entry.description?.[lang])) {
      errors.push(`description.${lang} 必须是非空单行文本（搜索只认这些字段，缺一半就有一半用户搜不到）`);
    }
  }
  if (!CATEGORY_IDS.includes(entry.category)) {
    errors.push(`category 必须是其中之一：${CATEGORY_IDS.join(', ')}`);
  }
  if (!Array.isArray(entry.keywords) || entry.keywords.length < 2 || entry.keywords.length > 6) {
    errors.push('keywords 需要 2~6 个词');
  } else if (entry.keywords.some((k) => typeof k !== 'string' || k !== k.toLowerCase() || /\s/.test(k))) {
    errors.push('keywords 只能是小写英文词，不含空格');
  }
  if (typeof entry.license !== 'string' || !entry.license.trim()) {
    errors.push('license 不能为空（SPDX 标识，如 MIT）');
  }
  if (!parseVersion(entry.approvedFrom)) {
    errors.push(`approvedFrom 必须是完整 SemVer（如 1.0.0），当前是 ${JSON.stringify(entry.approvedFrom)}`);
  }
  if (!UPDATE_POLICIES.includes(entry.updatePolicy)) {
    errors.push(`updatePolicy 必须是其中之一：${UPDATE_POLICIES.join(', ')}`);
  }
  if (entry.yanked !== undefined && typeof entry.yanked !== 'boolean') {
    errors.push('yanked 只能是布尔值');
  }
  if (entry.yanked === true && !isSingleLine(entry.yankedReason)) {
    errors.push('下架必须写 yankedReason，用户要知道为什么装不了');
  }

  return errors;
}

/** 读取 entries/ 下所有条目（下划线开头的示例文件会被跳过） */
export function loadEntries(root) {
  const dir = path.join(root, 'entries');
  if (!fs.existsSync(dir)) return [];

  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.json') && !file.startsWith('_'))
    .sort()
    .map((file) => {
      const filePath = path.join(dir, file);
      let entry = null;
      let parseError = null;
      try {
        entry = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch (error) {
        parseError = error.message;
      }
      return { file, filePath, entry, parseError };
    });
}
