// 生成官方插件骨架：npm run new -- --name card-clock --kind card --title "极简时钟"
//
// 生成的是「独立 npm 包」目录：自带 package.json、可单独 build / publish，
// 与 plugins/ 下其它插件互不依赖。

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = parseArgs(process.argv.slice(2));

// 注意：模板与 CRC 表在文件后半部分才初始化，所以真正的执行放到文件末尾的 main() 里
function main() {
const name = args.name;
if (!name) fail('缺少 --name（目录名，小写 kebab-case，例如 card-clock）');
if (!/^[a-z][a-z0-9-]*$/.test(name)) fail('--name 只能是小写字母、数字与连字符，且以字母开头');

const kind = args.kind ?? 'card';
if (kind !== 'card' && kind !== 'theme') fail('--kind 只能是 card 或 theme');

const scope = args.scope ?? '@deckpane';
const packageName = `${scope}/${name}`;
const pluginId = args.id ?? `custom.${name.replace(/-/g, '_')}`;
const titleZh = args.title ?? name;
const titleEn = args['title-en'] ?? toTitle(name);
const dir = path.join(ROOT, 'plugins', name);

if (fs.existsSync(dir)) fail(`目录已存在：plugins/${name}`);

fs.mkdirSync(path.join(dir, 'screenshots'), { recursive: true });
if (kind === 'card') fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
fs.writeFileSync(path.join(dir, 'icon.png'), solidPng(128, kind === 'theme' ? [99, 102, 241] : [37, 99, 235]));

const packageJson = {
  name: packageName,
  version: '0.1.0',
  description: titleZh,
  type: 'module',
  license: 'MIT',
  files: ['manifest.json', 'dist', 'icon.png', 'DETAIL.md', 'screenshots', 'README.md'],
  scripts:
    kind === 'card'
      ? { dev: 'vite', build: 'vite build', prepublishOnly: 'npm run build' }
      : { build: 'node -e "console.log(\'主题包无需构建\')"', prepublishOnly: 'npm run build' },
  ...(kind === 'card'
    ? { devDependencies: { vite: '^6.0.0', 'vite-plugin-singlefile': '^2.0.0' } }
    : {}),
};
fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(packageJson, null, 2)}\n`);

if (kind === 'card') {
  const manifest = {
    apiVersion: '1.0',
    id: pluginId,
    name: titleZh,
    version: '0.1.0',
    author: 'Deck Pane',
    permissions: [],
    contributes: {
      cardTypes: [
        {
          typeId: name,
          title: titleZh,
          description: `${titleZh}：一句话说明它解决什么问题`,
          entry: 'dist/index.html',
          defaultSize: { width: 304, height: 288 },
          configSchema: {},
        },
      ],
    },
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'index.html'), CARD_HTML(titleZh));
  fs.writeFileSync(path.join(dir, 'vite.config.mjs'), CARD_VITE_CONFIG);
  fs.writeFileSync(path.join(dir, 'src', 'main.js'), CARD_MAIN(titleZh));
  fs.writeFileSync(path.join(dir, 'src', 'style.css'), CARD_STYLE);
} else {
  const themeSlug = name;
  fs.mkdirSync(path.join(dir, 'themes'), { recursive: true });
  const manifest = {
    apiVersion: '1.0',
    id: pluginId,
    name: titleZh,
    version: '0.1.0',
    author: 'Deck Pane',
    permissions: [],
    contributes: {
      themes: [
        { id: themeSlug, name: titleZh, tokens: `themes/${themeSlug}.json`, css: `themes/${themeSlug}.css` },
      ],
    },
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(
    path.join(dir, 'themes', `${themeSlug}.json`),
    `${JSON.stringify(
      {
        '--td-card-bg': 'rgba(255, 255, 255, 0.66)',
        '--td-item-bg': 'rgba(255, 255, 255, 0.5)',
        '--td-card-border': 'rgba(15, 23, 42, 0.08)',
        '--td-text-primary': '#0f172a',
        '--td-text-muted': '#64748b',
        '--td-accent': '#6366f1',
        '--td-card-radius': '18px',
      },
      null,
      2,
    )}\n`,
  );
  fs.writeFileSync(
    path.join(dir, 'themes', `${themeSlug}.css`),
    '/* 只允许配合 --td-* 令牌的补充样式；禁止 @import、外链 url() 与写死颜色 */\n',
  );
}

fs.writeFileSync(path.join(dir, 'DETAIL.md'), detailDoc(titleZh, titleEn, packageName));
fs.writeFileSync(
  path.join(dir, 'screenshots', 'README.md'),
  [
    '# 截图',
    '',
    '放 1~8 张 PNG（建议 1280×800），文件名 1.png、2.png…，随 npm 包一起发布。',
    '市场详情页会通过 CDN 直接读取包内文件，所以不要在这里写绝对 URL。',
    '',
  ].join('\n'),
);

console.log(`已生成 plugins/${name}`);
console.log('下一步：');
console.log(`  1. 改 plugins/${name}/src 与 manifest.json`);
console.log(`  2. npm install && npm run dev -w ${packageName}`);
console.log(`  3. npm publish -w ${packageName} --access public`);
console.log(`  4. 在 entries/ 新建 ${name}.json（参考 CONTRIBUTING.md）`);
}

// ---- 模板 ----

const CARD_HTML = (titleZh) => `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${titleZh}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`;

const CARD_VITE_CONFIG = `// 卡片插件必须打成「单个 HTML」：宿主用 sandbox iframe 只加载一个入口文件
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 100000000,
    rollupOptions: { input: 'index.html' },
  },
});
`;

const CARD_MAIN = (titleZh) => `// 插件运行在 sandbox iframe 里，只能通过 window.tdHostBridge 与宿主通信
import './style.css';

const bridge = window.tdHostBridge;

async function main() {
  // 等宿主注入上下文（模式、当前主题令牌、卡片配置）
  const ctx = bridge ? await bridge.ready() : null;
  const config = ctx?.config ?? {};

  const root = document.getElementById('app');
  root.innerHTML = \`
    <div class="card">
      <h1>${titleZh}</h1>
      <p class="muted">模式：\${ctx?.mode ?? '未知'}</p>
      <button id="ping">点一下</button>
    </div>
  \`;

  document.getElementById('ping').addEventListener('click', () => {
    // 时间类/轮询类卡片：卡片隐藏时必须停掉，这里只是演示交互
    root.querySelector('.muted').textContent = \`配置：\${JSON.stringify(config)}\`;
  });

  // 卡片尺寸变化由宿主推送，做成响应式而不是写死像素
  bridge?.onResize?.((size) => {
    root.dataset.size = \`\${size.width}x\${size.height}\`;
  });
}

main();
`;

const CARD_STYLE = `/* 只用宿主设计令牌，不写死颜色；禁止 backdrop-blur-xl/2xl */
:root {
  color-scheme: light dark;
}

body {
  margin: 0;
  font: 13px/1.6 system-ui, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: var(--td-text-primary, #0f172a);
  background: transparent;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  padding: 12px;
  box-sizing: border-box;
  border-radius: var(--td-card-radius, 16px);
  background: var(--td-card-bg, rgba(255, 255, 255, 0.66));
  border: 1px solid var(--td-card-border, rgba(15, 23, 42, 0.08));
}

.muted {
  color: var(--td-text-muted, #64748b);
}

button {
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid var(--td-card-border, rgba(15, 23, 42, 0.12));
  background: var(--td-item-bg, rgba(255, 255, 255, 0.5));
  color: inherit;
  cursor: pointer;
}
`;

function detailDoc(zh, en, pkg) {
  return `# ${zh} / ${en}

一句话说清这个插件解决什么问题。

## 它做什么

- 功能一
- 功能二

## 权限说明

当前声明权限：无。
如果后续需要权限，请在 \`manifest.json\` 的 \`permissions\` 里声明，并在这里说明用途（权限变化会让已装用户收到重新确认）。

## 安装

在 Deck Pane 里打开「插件 → 发现」，搜索「${zh}」并安装；也可以直接安装 npm 包：

\`\`\`powershell
npm view ${pkg}
\`\`\`

## 卸载

在「设置 → 插件管理」里卸载。卸载会删除插件目录，卡片实例会显示为不可用，不会静默删除你的布局。
`;
}

function toTitle(raw) {
  return raw
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** 生成一张纯色 128×128 PNG，避免脚手架留下一个坏图标 */
function solidPng(size, [r, g, b]) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 3 + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < size; x += 1) {
      const offset = rowStart + 1 + x * 3;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

main();
