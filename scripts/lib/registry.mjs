// npm registry 读取、SemVer 比较与 tarball 解包（只用 Node 内置模块，不依赖第三方包）

import crypto from 'node:crypto';
import zlib from 'node:zlib';

const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

/** 当前使用的 registry（可用环境变量切镜像调试，例如 https://registry.npmmirror.com） */
export function registryBase() {
  return (process.env.DECKPANE_REGISTRY || DEFAULT_REGISTRY).replace(/\/+$/, '');
}

/** scoped 包名在路径里要编码成 %2F */
function encodeName(name) {
  return name.startsWith('@') ? name.replace('/', '%2F') : name;
}

/** 包文档地址；带缓存用 ETag 时可自行加请求头 */
export function packumentUrl(name) {
  return `${registryBase()}/${encodeName(name)}`;
}

/** 单版本文档地址 */
export function versionUrl(name, version) {
  return `${registryBase()}/${encodeName(name)}/${version}`;
}

/**
 * 拉包文档（packument）。需要 `time`（发布时间）所以默认用完整版；
 * abbreviated=true 体积更小但不含 time，只适合只关心版本号的场景。
 */
export async function fetchPackument(name, { abbreviated = false, timeoutMs = 20000 } = {}) {
  const res = await fetch(packumentUrl(name), {
    headers: {
      accept: abbreviated ? 'application/vnd.npm.install-v1+json' : 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${name}: registry 返回 HTTP ${res.status}`);
  return res.json();
}

/**
 * 读包文档，带降级：完整文档的路径会被 CDN 缓存住旧的 404（新包刚发布时很常见），
 * 而 abbr 文档（npm install 用的那份）已经是新的。此时退一步用 abbr，
 * 代价是拿不到 `time`，所以返回体上打 `partial: true`，调用方按「发布时间未知」处理。
 */
export async function fetchPackumentResilient(name, { timeoutMs = 20000 } = {}) {
  try {
    return await fetchPackument(name, { timeoutMs });
  } catch (error) {
    if (!/HTTP 404/.test(error.message)) throw error;
    const abbr = await fetchPackument(name, { abbreviated: true, timeoutMs });
    // abbr 文档（npm install 用的那份）不含 maintainers，会误伤"维护者校验"；
    // 从最新版本文档里补回来（版本文档带 maintainers 与 _npmUser）。
    let maintainers = abbr.maintainers;
    if (!Array.isArray(maintainers) || maintainers.length === 0) {
      const latest = abbr['dist-tags']?.latest;
      if (latest) {
        const versionManifest = await fetchVersionManifest(name, latest, { timeoutMs });
        if (versionManifest) {
          maintainers =
            versionManifest.maintainers ??
            (versionManifest._npmUser ? [{ name: versionManifest._npmUser.name }] : []);
        }
      }
    }
    return { ...abbr, maintainers, time: {}, partial: true };
  }
}

/**
 * 读单版本文档（`/pkg/ver`）。新包首发时包文档（packument）会被 CDN 缓存住 404，
 * 但单版本接口通常已经可查——用它兜底判断"到底发没发出去"。
 *
 * 返回 null 表示该版本确实还没有（404）。
 */
export async function fetchVersionManifest(name, version, { timeoutMs = 20000 } = {}) {
  const res = await fetch(versionUrl(name, version), {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${name}@${version}: registry 返回 HTTP ${res.status}`);
  return res.json();
}

/** 用单版本文档合成一个最小 packument，供包文档还没传播时继续生成索引 */
export function synthesizePackument(name, versionManifest) {
  const version = versionManifest.version;
  return {
    name,
    'dist-tags': { latest: version },
    versions: { [version]: versionManifest },
    time: {},
    partial: true,
  };
}
/** 下载 tarball，返回 Buffer；超过 maxBytes 直接失败，避免拉爆磁盘 */export async function downloadTarball(url, { maxBytes = 64 * 1024 * 1024, timeoutMs = 60000 } = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`tarball 下载失败: HTTP ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error(`tarball 体积超限 ${buf.length} > ${maxBytes}`);
  return buf;
}

/** 校验 registry 给的 integrity（形如 sha512-xxx），不匹配抛错 */
export function verifyIntegrity(buf, integrity) {
  const [algo, expected] = String(integrity || '').split('-', 2);
  if (!algo || !expected) throw new Error('integrity 缺失或格式非法');
  const actual = crypto.createHash(algo).update(buf).digest('base64');
  if (actual !== expected) throw new Error(`integrity 校验失败：期望 ${expected}，实际 ${actual}`);
}

/**
 * 解 tar.gz，返回 Map<包内路径, Buffer>。
 * 只处理 npm 打包会出现的三种头：普通文件、GNU 长文件名、PAX 扩展头。
 */
export function readTarGz(buf) {
  const tar = zlib.gunzipSync(buf);
  const files = new Map();
  let nextName = null;
  let offset = 0;

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    // 全零块代表归档结束
    if (header.every((b) => b === 0)) break;

    const name = readCString(header, 0, 100);
    const prefix = readCString(header, 345, 155);
    const size = parseInt(readCString(header, 124, 12).trim() || '0', 8) || 0;
    const typeflag = String.fromCharCode(header[156] || 48);

    const dataStart = offset + 512;
    const data = tar.subarray(dataStart, dataStart + size);
    const padded = Math.ceil(size / 512) * 512;

    if (typeflag === 'L') {
      // GNU long name：这段内容就是下一个条目的真实路径
      nextName = readCString(data, 0, data.length);
    } else if (typeflag === 'x') {
      // PAX 扩展头：里面可能有 path=...
      const pax = data.toString('utf8');
      const match = /(?:^|\n)\d+ path=([^\n]+)\n/.exec(pax);
      if (match) nextName = match[1];
    } else {
      const full = nextName ?? (prefix ? `${prefix}/${name}` : name);
      if (typeflag === '0' || typeflag === '\0') files.set(full, data);
      nextName = null;
    }

    offset = dataStart + padded;
  }

  return files;
}

function readCString(buf, start, length) {
  const slice = buf.subarray(start, start + length);
  const end = slice.indexOf(0);
  return (end === -1 ? slice : slice.subarray(0, end)).toString('utf8');
}

/** 从已解包的包内文件里读 manifest.json 与体积统计 */
export function readPackage(files) {
  const entry = files.get('package/manifest.json');
  if (!entry) throw new Error('包内没有 manifest.json（npm 包根目录应有 manifest.json）');

  const manifest = JSON.parse(entry.toString('utf8'));
  const unpackedBytes = [...files.values()].reduce((sum, buf) => sum + buf.length, 0);
  const pkgJsonEntry = files.get('package/package.json');
  const pkgJson = pkgJsonEntry ? JSON.parse(pkgJsonEntry.toString('utf8')) : {};
  const hasImage = [...files.keys()].some((p) => /^package\/icon\.(png|jpg|jpeg|webp)$/i.test(p));

  return { manifest, unpackedBytes, pkgJson, hasImage, fileCount: files.size };
}

// ---- SemVer 子集（够用：比较优先级、判断是否有预发布） ----

export function parseVersion(input) {
  const text = String(input || '').trim().replace(/^v/, '');
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text);
  if (!m) return null;
  return {
    raw: text,
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    pre: m[4] ? m[4].split('.') : [],
  };
}

export function compareVersions(a, b) {
  const left = typeof a === 'string' ? parseVersion(a) : a;
  const right = typeof b === 'string' ? parseVersion(b) : b;
  if (!left || !right) throw new Error('版本号非法，无法比较');
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] - right[key];
  }
  if (!left.pre.length && !right.pre.length) return 0;
  if (!left.pre.length) return 1; // 正式版大于预发布
  if (!right.pre.length) return -1;
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i += 1) {
    const l = left.pre[i];
    const r = right.pre[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    const ln = /^\d+$/.test(l);
    const rn = /^\d+$/.test(r);
    if (ln && rn) {
      if (Number(l) !== Number(r)) return Number(l) - Number(r);
    } else if (ln !== rn) {
      return ln ? -1 : 1;
    } else if (l !== r) {
      return l < r ? -1 : 1;
    }
  }
  return 0;
}

/** 版本变更类型：patch / minor / major，非法版本返回 null */
export function bumpType(from, to) {
  const a = parseVersion(from);
  const b = parseVersion(to);
  if (!a || !b) return null;
  if (b.major !== a.major) return 'major';
  if (b.minor !== a.minor) return 'minor';
  if (b.patch !== a.patch) return 'patch';
  return null;
}

/** 该 updatePolicy 下是否允许自动收录这个变化 */
export function policyAllows(policy, change) {
  if (policy === 'manual') return false;
  if (change === null) return false;
  if (policy === 'auto-patch') return change === 'patch';
  if (policy === 'auto-minor') return change === 'patch' || change === 'minor';
  return false;
}
