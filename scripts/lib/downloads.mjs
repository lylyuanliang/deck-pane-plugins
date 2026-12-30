// npm 下载量拉取（带防限流保护：每包单次 range/last-month 请求、串行间隔、429 退避重试、12h 冷却与旧值兜底）

const DEFAULT_DOWNLOADS_API = 'https://api.npmjs.org/downloads/range/last-month';
export const DOWNLOADS_REFRESH_INTERVAL_MS = 12 * 60 * 60 * 1000;
export const DOWNLOADS_REQUEST_GAP_MS = 300;
const DEFAULT_MAX_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 15_000;

function downloadsApiBase() {
  return (process.env.DECKPANE_DOWNLOADS_API || DEFAULT_DOWNLOADS_API).replace(/\/+$/, '');
}

/** scoped 包名在路径中必须编码为 %2F */
export function encodeScopedPackageName(name) {
  return name.startsWith('@') ? name.replace('/', '%2F') : name;
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_DELAY_MS, Math.max(500, Math.round(seconds * 1000)));
  }
  const ts = Date.parse(headerValue);
  if (Number.isFinite(ts)) {
    return Math.min(MAX_RETRY_DELAY_MS, Math.max(500, ts - Date.now()));
  }
  return null;
}

/** 将 npm `range/last-month` 按天明细汇总为近 7 天 / 近 30 天 */
export function summarizeDownloadsRange(payload, nowIso = new Date().toISOString()) {
  const rows = Array.isArray(payload?.downloads) ? payload.downloads : null;
  if (!rows) return null;
  const clean = rows.map((row) => (Number.isFinite(row?.downloads) && row.downloads > 0 ? Math.floor(row.downloads) : 0));
  const month = clean.reduce((sum, n) => sum + n, 0);
  const weekSlice = clean.slice(-7);
  const week = weekSlice.reduce((sum, n) => sum + n, 0);
  return {
    week,
    month,
    updatedAt: nowIso,
    source: 'npm',
  };
}

/** 判断是否需要重新请求 npm 下载量（距离上次更新超过 12 小时或手动强制刷新） */
export function shouldRefreshDownloads(previousDownloads, { nowMs = Date.now(), force = false } = {}) {
  if (force) return true;
  const updatedMs = Date.parse(previousDownloads?.updatedAt ?? '');
  if (!Number.isFinite(updatedMs)) return true;
  return nowMs - updatedMs >= DOWNLOADS_REFRESH_INTERVAL_MS;
}

/**
 * 拉取单个包的近 30 天下载明细并汇总
 * - 404（新包尚未进入统计库）返回 null
 * - 429 / 5xx 按 Retry-After 或指数退避最多重试 maxRetries 次
 * - 其余错误打 warn 并返回 null，绝不中断索引生成
 */
export async function fetchNpmDownloads(
  packageName,
  {
    fetchImpl = fetch,
    sleepImpl = defaultSleep,
    timeoutMs = 15_000,
    maxRetries = DEFAULT_MAX_RETRIES,
    nowIso = new Date().toISOString(),
  } = {},
) {
  const url = `${downloadsApiBase()}/${encodeScopedPackageName(packageName)}`;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetchImpl(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 404) return null;
      if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
        if (attempt < maxRetries) {
          const retryMs =
            parseRetryAfterMs(res.headers?.get?.('retry-after')) ??
            Math.min(MAX_RETRY_DELAY_MS, 2000 * 2 ** attempt);
          console.warn(`提示 ${packageName}: 下载量接口返回 HTTP ${res.status}，${retryMs}ms 后重试`);
          await sleepImpl(retryMs);
          continue;
        }
        console.warn(`跳过 ${packageName} 下载量刷新：HTTP ${res.status}（已达重试上限）`);
        return null;
      }
      if (!res.ok) {
        console.warn(`跳过 ${packageName} 下载量刷新：HTTP ${res.status}`);
        return null;
      }
      const data = await res.json();
      return summarizeDownloadsRange(data, nowIso);
    } catch (error) {
      if (attempt < maxRetries) {
        const retryMs = Math.min(MAX_RETRY_DELAY_MS, 1500 * 2 ** attempt);
        await sleepImpl(retryMs);
        continue;
      }
      console.warn(`跳过 ${packageName} 下载量刷新：${error?.message ?? error}`);
      return null;
    }
  }
  return null;
}

/**
 * 串行、限速地为插件列表挂载 `downloads` 字段
 * - offline 或冷却期内直接保留 previousMap 中的旧值
 * - 拉取失败同样回退 previousMap 中的旧值，保证索引永不因统计接口故障而变红
 */
export async function attachDownloads(
  plugins,
  previousMap,
  {
    offline = false,
    force = false,
    gapMs = DOWNLOADS_REQUEST_GAP_MS,
    nowMs = Date.now(),
    nowIso = new Date(nowMs).toISOString(),
    fetchImpl = fetch,
    sleepImpl = defaultSleep,
    timeoutMs = 15_000,
    maxRetries = DEFAULT_MAX_RETRIES,
  } = {},
) {
  let fetchedCount = 0;
  for (const plugin of plugins) {
    const prev = previousMap.get(plugin.name)?.downloads ?? null;
    if (offline || !shouldRefreshDownloads(prev, { nowMs, force })) {
      if (prev) plugin.downloads = prev;
      continue;
    }
    if (fetchedCount > 0 && gapMs > 0) {
      await sleepImpl(gapMs);
    }
    fetchedCount += 1;
    const next = await fetchNpmDownloads(plugin.name, {
      fetchImpl,
      sleepImpl,
      timeoutMs,
      maxRetries,
      nowIso,
    });
    if (next) {
      plugin.downloads = next;
    } else if (prev) {
      plugin.downloads = prev;
    }
  }
  return fetchedCount;
}
