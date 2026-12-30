import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attachDownloads,
  encodeScopedPackageName,
  fetchNpmDownloads,
  shouldRefreshDownloads,
  summarizeDownloadsRange,
} from './downloads.mjs';

test('scoped 包名将斜杠编码为 %2F', () => {
  assert.equal(encodeScopedPackageName('@deckpane/amber-orbit'), '@deckpane%2Famber-orbit');
  assert.equal(encodeScopedPackageName('plain-pkg'), 'plain-pkg');
});

test('summarizeDownloadsRange 正确计算近 7 天与近 30 天下载量', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({
    day: `2026-12-${String(i + 1).padStart(2, '0')}`,
    downloads: i >= 23 ? 10 : 2,
  }));
  const summary = summarizeDownloadsRange({ downloads: days }, '2026-12-30T10:00:00.000Z');
  assert.deepEqual(summary, {
    week: 70,
    month: 23 * 2 + 7 * 10,
    updatedAt: '2026-12-30T10:00:00.000Z',
    source: 'npm',
  });
});

test('shouldRefreshDownloads 遵守 12 小时冷却期', () => {
  const now = Date.parse('2026-12-30T12:00:00.000Z');
  assert.equal(shouldRefreshDownloads(null, { nowMs: now }), true);
  assert.equal(
    shouldRefreshDownloads({ updatedAt: '2026-12-30T06:00:00.000Z' }, { nowMs: now }),
    false,
  );
  assert.equal(
    shouldRefreshDownloads({ updatedAt: '2026-12-29T23:59:59.000Z' }, { nowMs: now }),
    true,
  );
  assert.equal(
    shouldRefreshDownloads({ updatedAt: '2026-12-30T11:50:00.000Z' }, { nowMs: now, force: true }),
    true,
  );
});

test('fetchNpmDownloads 遇 429 退避重试，404 静默返回 null', async () => {
  const sleeps = [];
  let calls = 0;
  const fetchImpl = async (url) => {
    calls += 1;
    assert.ok(url.endsWith('/@deckpane%2Famber-orbit'));
    if (calls === 1) {
      return { status: 429, ok: false, headers: new Map([['retry-after', '1']]) };
    }
    return {
      status: 200,
      ok: true,
      json: async () => ({ downloads: [{ day: '2026-12-30', downloads: 5 }] }),
    };
  };
  const res = await fetchNpmDownloads('@deckpane/amber-orbit', {
    fetchImpl,
    sleepImpl: async (ms) => sleeps.push(ms),
    nowIso: '2026-12-30T10:00:00.000Z',
  });
  assert.equal(calls, 2);
  assert.deepEqual(sleeps, [1000]);
  assert.deepEqual(res, {
    week: 5,
    month: 5,
    updatedAt: '2026-12-30T10:00:00.000Z',
    source: 'npm',
  });

  const missing = await fetchNpmDownloads('@deckpane/new-pkg', {
    fetchImpl: async () => ({ status: 404, ok: false }),
    sleepImpl: async () => {},
  });
  assert.equal(missing, null);
});

test('attachDownloads 失败或冷却期内回退旧值且保持串行间隔', async () => {
  const sleeps = [];
  const nowMs = Date.parse('2026-12-30T12:00:00.000Z');
  const plugins = [
    { name: '@deckpane/a' },
    { name: '@deckpane/b' },
    { name: '@deckpane/c' },
  ];
  const prevMap = new Map([
    ['@deckpane/a', { downloads: { week: 1, month: 4, updatedAt: '2026-12-30T10:00:00.000Z', source: 'npm' } }],
    ['@deckpane/b', { downloads: { week: 2, month: 9, updatedAt: '2026-12-28T00:00:00.000Z', source: 'npm' } }],
  ]);

  const fetchedCount = await attachDownloads(plugins, prevMap, {
    nowMs,
    nowIso: '2026-12-30T12:00:00.000Z',
    gapMs: 300,
    maxRetries: 0,
    sleepImpl: async (ms) => sleeps.push(ms),
    fetchImpl: async (url) => {
      if (url.includes('b')) return { status: 429, ok: false };
      return {
        status: 200,
        ok: true,
        json: async () => ({ downloads: [{ day: '2026-12-30', downloads: 12 }] }),
      };
    },
  });

  assert.equal(fetchedCount, 2);
  assert.deepEqual(sleeps, [300]);
  // a 在冷却期保留旧值；b 拉取失败回退旧值；c 写入新值
  assert.equal(plugins[0].downloads.month, 4);
  assert.equal(plugins[1].downloads.month, 9);
  assert.equal(plugins[2].downloads.month, 12);
});
