import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { validateManifest } from '../../scripts/lib/manifest.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const { errors } = validateManifest(manifest);
if (JSON.parse(read('package.json')).version !== manifest.version) errors.push('版本不一致');
if (errors.length) throw new Error(errors.join('\n'));
const theme = manifest.contributes.themes[0];
const tokens = Object.entries(JSON.parse(read(theme.tokens))).map(([key,value]) => {
  if (!/^--td-[a-z0-9-]+$/i.test(key) || /[{};<>]/.test(value)) throw new Error('无效主题令牌 ' + key);
  return key + ':' + value;
}).join(';');
read(theme.css);

// 宿主按 srcDoc 装载单页，沙箱无法引用相邻的本地文件。
const scripts = ['geometry', 'navigation', 'scene', 'bridge', 'library', 'controls', 'thumbnails', 'views', 'slot-height', 'atlas', 'drag', 'organizer', 'scenes', 'palettes', 'orbital-models', 'story-models', 'model-stage', 'settings', 'engines', 'search', 'dock-editor', 'boot'].map(name => read('src/' + name + '.js'));
const code = "(() => {\n'use strict';\n" + scripts.join('\n') + '\n})();';
new Script(code);
// 小预览与整屏背景分开且改用 WebP 内联，打开设置时无需同时解码三张大图，同时显著缩减 srcDoc 体积。
const artwork = ['neon','candy','alpine'].map(id => {
  const url = suffix => 'url("data:image/webp;base64,' + readFileSync(new URL('src/art/' + id + suffix + '.webp', import.meta.url)).toString('base64') + '")';
  return '#orbital-dice[data-palette="' + id + '"] .landscape{background-image:' + url('') + '}\n'
    + '#orbital-dice .sceneChoices [data-id="' + id + '"] i{background-image:' + url('-small') + '}';
}).join('\n');
const html = read('src/index.html')
  .replace('/* 样式 */', () => read('src/internal-tokens.css') + ':root{' + tokens + '}\n' + read('src/scene.css') + read('src/window.css') + read('src/atlas.css') + read('src/drag.css') + read('src/settings.css') + read('src/search.css') + read('src/dock-editor.css') + read('src/scenes.css') + read('src/models.css') + artwork)
  .replace('/* 交互 */', () => code);
if (Buffer.byteLength(html) > 5 * 1024 * 1024) throw new Error('工作区超过宿主入口大小限制');
mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
writeFileSync(new URL(manifest.contributes.workspaceLayouts[0].entry, import.meta.url), html);
