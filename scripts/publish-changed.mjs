// 只发布「本地版本领先于 registry」的包：各包版本互不相干，谁改了谁升号谁发布。
//
//   node scripts/publish-changed.mjs            # 只看计划，不发布
//   node scripts/publish-changed.mjs --yes      # 真的执行 npm publish
//   node scripts/publish-changed.mjs --only @deckpane/demo-card --yes
//
// 判定规则（不依赖 git tag，只看 registry 上的事实）：
//   本地 > registry   → 待发布
//   本地 = registry   → 跳过（这个版本已经发过，npm 也不允许覆盖）
//   本地 < registry   → 报错（说明本地落后：忘了 pull，或版本号改小了）
//   registry 404      → 首发

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  compareVersions,
  fetchPackument,
  fetchVersionManifest,
  parseVersion,
} from './lib/registry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const APPLY = argv.includes('--yes');
const onlyIndex = argv.indexOf('--only');
const ONLY = onlyIndex >= 0 ? argv[onlyIndex + 1] : null;

// 读出 plugins 下所有插件的 package.json
function listPackages() {
  const dir = path.join(ROOT, 'plugins');
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const file = path.join(dir, entry.name, 'package.json');
      if (!fs.existsSync(file)) return null;
      const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { dir: entry.name, file, name: pkg.name, version: pkg.version, private: pkg.private === true };
    })
    .filter(Boolean)
    .filter((pkg) => !ONLY || pkg.name === ONLY);
}

async function registryLatest(name) {
  try {
    const packument = await fetchPackument(name, { abbreviated: true });
    return packument['dist-tags']?.latest ?? null;
  } catch (error) {
    if (/HTTP 404/.test(error.message)) return null;
    throw error;
  }
}

function publish(pkg) {
  console.log(`\n→ npm publish -w ${pkg.name}`);
  const result = spawnSync('npm', ['publish', '-w', pkg.name, '--access', 'public'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) throw new Error(`${pkg.name} 发布失败（exit ${result.status}）`);
}

/**
 * 发布后必须回读 registry 确认真落地：
 * npm 对「新包名首发」有过只挂一个 0.0.0-stage 占位、真实版本却没挂上的情况，
 * 命令返回 0 也照样会发生，所以「打印成功」不等于「能装」。
 */
async function verifyPublished(pkg, attempts = 8, delayMs = 5000) {
  for (let i = 1; i <= attempts; i += 1) {
    // 新包首发时包文档会被 CDN 缓存住 404，而单版本接口已经可查；
    // 先用单版本接口确认，别把"发布成功但索引没跟上"误报成失败。
    try {
      const versionManifest = await fetchVersionManifest(pkg.name, pkg.version);
      if (versionManifest) {
        return { ok: true, note: '包文档尚未传播，单版本接口已可查' };
      }
    } catch {
      // 单版本接口异常时继续走包文档判断
    }
    try {
      const packument = await fetchPackument(pkg.name);
      if (Object.keys(packument.versions || {}).includes(pkg.version)) {
        const latest = packument['dist-tags']?.latest;
        if (latest === pkg.version) return { ok: true };
        return { ok: false, reason: `版本已在 registry，但 dist-tags.latest = ${latest}` };
      }
      if (i === attempts) {
        return {
          ok: false,
          reason: `registry 上只有这些版本：${Object.keys(packument.versions || {}).join(', ') || '（空）'}`,
        };
      }
    } catch (error) {
      if (i === attempts) return { ok: false, reason: error.message };
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return { ok: false, reason: '超时' };
}

async function main() {
  const packages = listPackages();
  if (!packages.length) {
    console.log('plugins/ 下没有可发布的包。');
    return;
  }

  const plan = [];
  for (const pkg of packages) {
    if (pkg.private) {
      plan.push({ ...pkg, latest: '-', action: '跳过（private）' });
      continue;
    }
    if (!parseVersion(pkg.version)) {
      plan.push({ ...pkg, latest: '?', action: '错误：version 不是合法 SemVer' });
      continue;
    }

    const latest = await registryLatest(pkg.name);
    if (!latest) {
      plan.push({ ...pkg, latest: '（未发布）', action: '首发' });
    } else if (compareVersions(pkg.version, latest) > 0) {
      plan.push({ ...pkg, latest, action: '待发布' });
    } else if (compareVersions(pkg.version, latest) === 0) {
      plan.push({ ...pkg, latest, action: '跳过（已发布过该版本）' });
    } else {
      plan.push({ ...pkg, latest, action: `错误：本地 ${pkg.version} 低于 registry ${latest}` });
    }
  }

  const width = Math.max(...plan.map((row) => row.name.length), 8);
  console.log('包'.padEnd(width) + '  本地版本    registry    计划');
  for (const row of plan) {
    console.log(
      `${row.name.padEnd(width)}  ${String(row.version).padEnd(11)} ${String(row.latest).padEnd(11)} ${row.action}`,
    );
  }

  const errors = plan.filter((row) => row.action.startsWith('错误'));
  const ready = plan.filter((row) => row.action === '待发布' || row.action === '首发');

  if (errors.length) {
    console.error(`\n有 ${errors.length} 个包的版本号需要先处理（多半是忘了 git pull）。`);
    process.exitCode = 1;
    return;
  }
  if (!ready.length) {
    console.log('\n没有需要发布的包。');
    return;
  }
  if (!APPLY) {
    console.log(`\n${ready.length} 个包待发布。确认无误后加 --yes 执行。`);
    return;
  }

  for (const pkg of ready) {
    publish(pkg);
    const result = await verifyPublished(pkg);
    if (result.ok) {
      console.log(`✓ ${pkg.name}@${pkg.version} 已在 registry 上，可以收录`);
    } else {
      console.error(`✗ ${pkg.name}@${pkg.version} 未能确认上线：${result.reason}`);
      console.error('  常见原因：新包名首发只挂了 0.0.0-stage 占位，需要再发一次同一版本；');
      console.error('  或这次发布进了 npm 的 Staged Packages，需要去 npmjs 组织页批准。');
      process.exitCode = 1;
    }
  }
  console.log('\n索引会在下一次 Action 运行时自动收录（也可手动触发 workflow_dispatch）。');
}

await main();
