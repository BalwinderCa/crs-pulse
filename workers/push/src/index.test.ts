import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, {
  checkAndNotify,
  collectStats,
  checkMirrorRuns,
  lastSuccessFrom,
  checkProcessingTimes,
  isAuthorized,
  isStale,
  mapCategory,
} from './index.ts';

// Minimal in-memory KV (mirrors tokenStore.test.ts's MockKV).
class MockKV {
  store = new Map<string, string>();
  metadata = new Map<string, unknown>();

  async get(key: string): Promise<string | null> {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  async put(key: string, value: string, opts?: { metadata?: unknown }): Promise<void> {
    this.store.set(key, value);
    if (opts?.metadata !== undefined) this.metadata.set(key, opts.metadata);
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
  async list({ prefix = '', cursor }: { prefix?: string; cursor?: string } = {}) {
    const keys = [...this.store.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? parseInt(cursor, 10) : 0;
    const end = start + 50;
    const page = keys.slice(start, end).map((name) => (this.metadata.has(name) ? { name, metadata: this.metadata.get(name) } : { name }));
    return end >= keys.length
      ? { keys: page, list_complete: true as const }
      : { keys: page, list_complete: false as const, cursor: String(end) };
  }
}

const MIRROR = {
  drawNumber: '420',
  drawCRS: '516',
  drawName: 'Canadian Experience Class',
  drawDate: '2026-06-23',
};

// Swap global fetch so fetchLatestDraw() reads our fake mirror, then restore.
function withMockMirror(record: unknown, fn: () => Promise<void>): Promise<void> {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => ({ ok: true, json: async () => record })) as unknown as typeof fetch;
  return fn().finally(() => {
    globalThis.fetch = original;
  });
}

const req = (auth?: string) =>
  new Request('https://worker/register', auth ? { headers: { Authorization: auth } } : {});

// ─── mapCategory ──────────────────────────────────────────────────────────────
test('mapCategory maps known and pattern-matched draw names', () => {
  assert.equal(mapCategory('Canadian Experience Class'), 'CEC');
  assert.equal(mapCategory('Provincial Nominee Program'), 'PNP');
  assert.equal(mapCategory('Federal Skilled Worker'), 'General');
  assert.equal(mapCategory('French-Language proficiency 2026-Version 2'), 'French');
  assert.equal(mapCategory('Targeted Draw: Healthcare Occupations'), 'Healthcare');
  assert.equal(mapCategory('Some unrecognised round'), 'General');
});

// ─── isAuthorized ─────────────────────────────────────────────────────────────
test('isAuthorized requires an exact Bearer match and a configured secret', () => {
  assert.equal(isAuthorized(req('Bearer s3cret'), 's3cret'), true);
  assert.equal(isAuthorized(req('Bearer wrong'), 's3cret'), false);
  assert.equal(isAuthorized(req(), 's3cret'), false);
  assert.equal(isAuthorized(req('Bearer s3cret'), undefined), false); // fails closed
});

// ─── isStale (mirror freshness heartbeat) ─────────────────────────────────────
test('isStale flags only confidently-old draw dates', () => {
  const now = Date.parse('2026-06-23');
  assert.equal(isStale('2026-06-20', now, 30), false); // 3 days — fresh
  assert.equal(isStale('2026-06-23', now, 30), false); // today
  assert.equal(isStale('2026-05-01', now, 30), true); // ~53 days — stale
  assert.equal(isStale('', now, 30), false); // empty — don't false-alarm
  assert.equal(isStale('not-a-date', now, 30), false); // unparseable — don't false-alarm
});

// checkMirrorRuns reuses isStale on ISO run timestamps with a sub-day threshold.
test('isStale handles ISO timestamps and fractional-day thresholds', () => {
  const now = Date.parse('2026-06-23T12:00:00Z');
  const hours = 6 / 24;
  assert.equal(isStale('2026-06-23T09:00:00Z', now, hours), false); // 3h — mirror healthy
  assert.equal(isStale('2026-06-23T02:00:00Z', now, hours), true); // 10h — mirror down
});

test('checkMirrorRuns bypasses caches and re-arms after a recent successful run', async () => {
  const store = new MockKV();
  store.store.set('mirror_runs_stale_alerted', '2026-08-07T00:15:23Z');
  store.store.set('mirror_runs_stale_pending', '2026-08-07T00:15:23Z');

  const original = globalThis.fetch;
  let requestUrl: string | undefined;
  let requestInit: RequestInit | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(
      JSON.stringify({
        workflow_runs: [
          { updated_at: new Date(Date.now() - 60_000).toISOString(), conclusion: 'success' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    await checkMirrorRuns(store as unknown as KVNamespace, {
      TOKENS_KV: store as unknown as KVNamespace,
      GITHUB_DISPATCH_TOKEN: 'test-token',
    });
  } finally {
    globalThis.fetch = original;
  }

  assert.equal(requestInit?.cache, 'no-store');
  // A per-call param, so no cache between us and GitHub can replay an old listing.
  assert.match(requestUrl ?? '', /[?&]_cb=\d+/);
  assert.equal(store.store.has('mirror_runs_stale_alerted'), false);
  assert.equal(store.store.has('mirror_runs_stale_pending'), false);
});

// A stale reading is recorded, not mailed: that is the guard against the cached
// GitHub listings that mailed out mirror outages which never happened.
test('checkMirrorRuns does not email on the first stale reading', async () => {
  const store = new MockKV();
  const sends: string[] = [];

  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('resend.com')) {
      sends.push(url);
      return new Response('{}', { status: 200 });
    }
    return new Response(
      JSON.stringify({
        workflow_runs: [
          { updated_at: new Date(Date.now() - 50 * 3_600_000).toISOString(), conclusion: 'success' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const env = {
    TOKENS_KV: store as unknown as KVNamespace,
    GITHUB_DISPATCH_TOKEN: 'test-token',
    ALERT_EMAIL: 'ops@example.com',
    RESEND_API_KEY: 'rk',
    EMAIL_FROM: 'alerts@example.com',
  };

  try {
    await checkMirrorRuns(store as unknown as KVNamespace, env);
    assert.equal(sends.length, 0); // first sighting — recorded only
    assert.equal(store.store.has('mirror_runs_stale_pending'), true);

    // A tick later, still stale: now it is real and mails exactly once.
    store.store.set('mirror_runs_stale_pending', new Date(Date.now() - 20 * 60_000).toISOString());
    await checkMirrorRuns(store as unknown as KVNamespace, env);
    assert.equal(sends.length, 1);
    assert.equal(store.store.has('mirror_runs_stale_alerted'), true);

    await checkMirrorRuns(store as unknown as KVNamespace, env);
    assert.equal(sends.length, 1); // still one email for the same outage
  } finally {
    globalThis.fetch = original;
  }
});

test('lastSuccessFrom takes the newest success, or bounds the age when none is on the page', () => {
  assert.equal(
    lastSuccessFrom([
      { updated_at: '2026-09-19T10:00:00Z', conclusion: 'failure' },
      { updated_at: '2026-09-19T09:00:00Z', conclusion: 'success' },
      { updated_at: '2026-09-19T08:00:00Z', conclusion: 'success' },
    ]),
    '2026-09-19T09:00:00Z',
  );
  // No success on the page — the last one is older than the page, so report the
  // oldest run we can see and understate the outage rather than invent one.
  assert.equal(
    lastSuccessFrom([
      { updated_at: '2026-09-19T10:00:00Z', conclusion: 'failure' },
      { updated_at: '2026-09-19T08:00:00Z', conclusion: 'failure' },
    ]),
    '2026-09-19T08:00:00Z',
  );
  assert.equal(lastSuccessFrom([]), null);
});

// ─── checkAndNotify: the new-draw decision logic ──────────────────────────────
test('checkAndNotify: first run records the draw WITHOUT notifying', async () => {
  const store = new MockKV();
  await withMockMirror(MIRROR, async () => {
    const r = await checkAndNotify(store as unknown as KVNamespace);
    assert.equal(r.notified, false);
    assert.equal(r.draw_number, 420);
    assert.equal(store.store.get('last_draw_number'), '420');
  });
});

test('checkAndNotify: does NOT notify when latest <= last seen', async () => {
  const store = new MockKV();
  store.store.set('last_draw_number', '420');
  await withMockMirror(MIRROR, async () => {
    const r = await checkAndNotify(store as unknown as KVNamespace);
    assert.equal(r.notified, false);
    assert.equal(r.draw_number, 420);
  });
});

test('checkAndNotify: notifies and advances KV when a newer draw appears', async () => {
  const store = new MockKV();
  store.store.set('last_draw_number', '418');
  await withMockMirror(MIRROR, async () => {
    const r = await checkAndNotify(store as unknown as KVNamespace);
    assert.equal(r.notified, true);
    assert.equal(r.draw_number, 420);
    assert.equal(r.token_count, 0); // no tokens registered in this test
    assert.equal(store.store.get('last_draw_number'), '420');
  });
});

// ─── checkProcessingTimes: the IRCC estimate-change decision logic ────────────
const PROC = (months: number) => ({
  updated: 'August 10, 2026',
  // peopleWaiting drifts on every mirror refresh and must NOT count as a change.
  times: { ee_cec: { months, peopleWaiting: Math.random() }, ee_fsw: { months: 6 } },
});
const env = {} as unknown as Parameters<typeof checkProcessingTimes>[1];

test('checkProcessingTimes: first run records the baseline WITHOUT notifying', async () => {
  const store = new MockKV();
  await withMockMirror(PROC(6), async () => {
    const r = await checkProcessingTimes(store as unknown as KVNamespace, env);
    assert.equal(r.changed, false);
    assert.ok(store.store.get('processing_times_months'));
  });
});

test('checkProcessingTimes: unchanged months are not a change (peopleWaiting drift ignored)', async () => {
  const store = new MockKV();
  await withMockMirror(PROC(6), async () => {
    await checkProcessingTimes(store as unknown as KVNamespace, env); // baseline
    const r = await checkProcessingTimes(store as unknown as KVNamespace, env);
    assert.equal(r.changed, false);
  });
});

test('checkProcessingTimes: notifies and advances KV when months change', async () => {
  const store = new MockKV();
  await withMockMirror(PROC(6), async () => {
    await checkProcessingTimes(store as unknown as KVNamespace, env); // baseline
  });
  const baseline = store.store.get('processing_times_months');
  await withMockMirror(PROC(8), async () => {
    const r = await checkProcessingTimes(store as unknown as KVNamespace, env);
    assert.equal(r.changed, true);
    assert.equal(r.token_count, 0); // no tokens registered in this test
    assert.notEqual(store.store.get('processing_times_months'), baseline);
  });
});

// ─── /stats ───────────────────────────────────────────────────────────────────
test('collectStats counts tokens by platform without exposing any of them', async () => {
  const store = new MockKV();
  store.store.set('token:ExponentPushToken[a]', 'ios');
  store.store.set('token:ExponentPushToken[b]', 'ios');
  store.store.set('token:ExponentPushToken[c]', 'android');
  store.store.set('email:someone@example.com', '1');
  store.store.set('last_draw_number', '433');

  const stats = await collectStats(store as unknown as KVNamespace);

  assert.deepEqual(stats, {
    tokens: { total: 3, ios: 2, android: 1, unknown: 0 },
    subscribers: { draws: 3, times: 3, times_now: 3, aor: 0, aor_now: 0, timelines: 0, views: 0 },
    emails: 1,
    pending_receipts: 0,
    last_draw_number: 433,
  });
  assert.doesNotMatch(JSON.stringify(stats), /ExponentPushToken|example\.com/);
});

test('collectStats counts who has each alert on, from the token prefs', async () => {
  const store = new MockKV();
  const now = Date.now();
  store.store.set('token:ExponentPushToken[a]', 'ios'); // no prefs: draws and times only
  store.metadata.set('token:ExponentPushToken[b]', { d: 1, t: 0, v: 1 }); // draws and timeline views
  store.store.set('token:ExponentPushToken[b]', 'ios');
  store.metadata.set('token:ExponentPushToken[c]', { d: 0, t: 1, a: '2026-11', g: now }); // in the free week
  store.store.set('token:ExponentPushToken[c]', 'android');
  store.metadata.set('token:ExponentPushToken[d]', { d: 1, t: 1, a: '2026-10', g: now - 30 * 86_400_000 }); // trial over, not Pro
  store.store.set('token:ExponentPushToken[d]', 'ios');

  const stats = await collectStats(store as unknown as KVNamespace);

  assert.deepEqual(stats.subscribers, { draws: 3, times: 3, times_now: 2, aor: 2, aor_now: 1, timelines: 0, views: 1 });
});

// Past the per-invocation KV budget the split is dropped, not the whole answer.
test('collectStats reports the total alone for a very large registry', async () => {
  const store = new MockKV();
  for (let i = 0; i < 801; i++) store.store.set(`token:t${i}`, 'ios');

  const stats = await collectStats(store as unknown as KVNamespace);

  assert.deepEqual(stats.tokens, { total: 801, ios: null, android: null, unknown: null });
  assert.equal(stats.last_draw_number, null);
});

test('GET /stats requires SYNC_SECRET, not the push key shipped in the app', async () => {
  const store = new MockKV();
  const env = {
    TOKENS_KV: store as unknown as KVNamespace,
    SYNC_SECRET: 'ops-secret',
    PUSH_API_SECRET: 'app-key',
  };
  const get = (auth?: string) =>
    worker.fetch(
      new Request('https://worker/stats', auth ? { headers: { Authorization: auth } } : {}),
      env,
    );

  assert.equal((await get()).status, 401);
  assert.equal((await get('Bearer app-key')).status, 401);
  const ok = await get('Bearer ops-secret');
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { tokens: { total: number } }).tokens.total, 0);
});

test('parsePushPrefs validates the app prefs and keeps legacy registers prefs-free', async () => {
  const { parsePushPrefs } = await import('./index.ts');
  assert.equal(parsePushPrefs(undefined), undefined);
  assert.deepEqual(parsePushPrefs({ draws: true, times: false, aorMonth: '2026-03' }), { d: 1, t: 0, a: '2026-03' });
  assert.deepEqual(parsePushPrefs({ draws: false, times: true, aorMonth: null }), { d: 0, t: 1 });
  assert.equal(parsePushPrefs({ draws: true, times: true, aorMonth: '2026-13' }), 'invalid');
  assert.equal(parsePushPrefs({ draws: 'yes', times: true }), 'invalid');
  assert.deepEqual(parsePushPrefs({ draws: true, times: true, timelines: true, utcOffset: -300 }), { d: 1, t: 1, c: 1, z: -300 });
  assert.equal(parsePushPrefs({ draws: true, times: true, timelines: true, utcOffset: 9999 }), 'invalid');
  assert.deepEqual(parsePushPrefs({ draws: true, times: true, timelines: false }), { d: 1, t: 1 });
  assert.equal(parsePushPrefs({ draws: true, times: true, timelines: 'yes' }), 'invalid');
});

class MetaKV {
  store = new Map<string, { v: string; m?: unknown }>();
  async get(k: string) { return this.store.get(k)?.v ?? null; }
  async put(k: string, v: string, o?: { metadata?: unknown }) { this.store.set(k, { v, m: o?.metadata }); }
  async delete(k: string) { this.store.delete(k); }
  async list({ prefix = '' }: { prefix?: string } = {}) {
    const keys = [...this.store.keys()].filter((k) => k.startsWith(prefix)).sort()
      .map((name) => ({ name, metadata: this.store.get(name)!.m }));
    return { keys, list_complete: true as const };
  }
}

test('AOR digest: 20 shares in a night become one push with the count, after 30 quiet minutes', async () => {
  const { queueNewTimeline, flushAorDigests } = await import('./index.ts');
  const { registerToken } = await import('./tokenStore.ts');
  const kv = new MetaKV() as unknown as KVNamespace;
  await registerToken(kv, 'ExpoPushToken[me]', 'ios', { d: 1, t: 1, a: '2026-03', g: Date.now() });
  await registerToken(kv, 'ExpoPushToken[sharer]', 'ios', { d: 1, t: 1, a: '2026-03', g: Date.now() });
  await registerToken(kv, 'ExpoPushToken[other]', 'ios', { d: 1, t: 1, a: '2026-04' });
  const t0 = Date.UTC(2026, 10, 18, 2, 0);
  for (let i = 0; i < 19; i++) await queueNewTimeline(kv, { id: `id${i}`, owner: `admin${i}`, aorMonth: '2026-03' }, null, t0 + i * 60_000);
  await queueNewTimeline(kv, { id: 'id19', owner: 'phone', aorMonth: '2026-03' }, 'ExpoPushToken[sharer]', t0 + 19 * 60_000);
  await queueNewTimeline(kv, { id: 'id20', owner: 'phone', aorMonth: '2026-03' }, null, t0 + 20 * 60_000); // same sharer again: not counted

  const sent: { tokens: string[]; title: string }[] = [];
  const send = async (tokens: string[], title: string) => { sent.push({ tokens, title }); return { unregistered: [], receipts: [] }; };

  assert.deepEqual(await flushAorDigests(kv, t0 + 25 * 60_000, send), []); // still coming in
  const out = await flushAorDigests(kv, t0 + 60 * 60_000, send);
  assert.deepEqual(out, [{ month: '2026-03', shares: 20, sent: 1 }]);
  assert.deepEqual(sent, [{ tokens: ['ExpoPushToken[me]'], title: '20 new timelines from your AOR month' }]);

  // A share inside the 24-hour cooldown waits for the next digest.
  await queueNewTimeline(kv, { id: 'id21', owner: 'late', aorMonth: '2026-03' }, null, t0 + 2 * 3600_000);
  assert.deepEqual(await flushAorDigests(kv, t0 + 3 * 3600_000, send), []);
  assert.equal(sent.length, 1);
});

test('proUntil reads the pro entitlement from RevenueCat and ignores everything else', async () => {
  const { proUntil } = await import('./index.ts');
  const now = Date.UTC(2026, 11, 1);
  const reply = (ent: unknown, ok = true) => (async () => new Response(JSON.stringify({ subscriber: { entitlements: ent } }), { status: ok ? 200 : 500 })) as unknown as typeof fetch;
  const env = { REVENUECAT_SECRET: 'sk_test' };
  const id = '$RCAnonymousID:abc123';
  assert.equal(await proUntil(env, id, now, reply({ pro: { expires_date: '2026-12-31T00:00:00Z' } })), Date.parse('2026-12-31T00:00:00Z'));
  assert.ok((await proUntil(env, id, now, reply({ pro: { expires_date: null } })))! > now + 1e12); // lifetime
  assert.equal(await proUntil(env, id, now, reply({ pro: { expires_date: '2026-11-01T00:00:00Z' } })), undefined); // expired
  assert.equal(await proUntil(env, id, now, reply({})), undefined); // no Pro
  assert.equal(await proUntil(env, id, now, reply({}, false)), undefined); // RevenueCat error
  assert.equal(await proUntil({}, id, now, reply({ pro: { expires_date: null } })), undefined); // not set up
  assert.equal(await proUntil(env, '../../evil', now, reply({ pro: { expires_date: null } })), undefined); // bad id
});

test('register starts the Pro trial only for builds that can sell Pro', async () => {
  const meta = new Map<string, Record<string, number> | undefined>();
  const kv = {
    get: async () => null,
    getWithMetadata: async (k: string) => ({ value: meta.has(k) ? '1' : null, metadata: meta.get(k) ?? null }),
    put: async (k: string, _v: string, o?: { metadata?: Record<string, number> }) => { meta.set(k, o?.metadata); },
    delete: async (k: string) => { meta.delete(k); },
  };
  const env = { PUSH_API_SECRET: 's', TOKENS_KV: kv } as unknown as Parameters<typeof worker.fetch>[1];
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"data":{"status":"ok"}}')) as typeof fetch;
  try {
    const register = (token: string, extra: object) =>
      worker.fetch(new Request('https://worker/register', {
        method: 'POST', headers: { Authorization: 'Bearer s' },
        body: JSON.stringify({ token, platform: 'ios', prefs: { draws: true, times: true }, ...extra }),
      }), env);
    assert.equal((await register('ExpoPushToken[old]', {})).status, 200); // 1.0.19 and Android
    assert.equal((await register('ExpoPushToken[new]', { proGate: 1 })).status, 200);
    const of = (name: string) => [...meta].find(([k]) => k.includes(`[${name}]`) && k.startsWith('token:'))?.[1];
    assert.equal(of('old')?.g, undefined);
    assert.equal(typeof of('new')?.g, 'number');
  } finally {
    globalThis.fetch = original;
  }
});

// Free KV plan: 1,000 writes a day, and the app registers on every launch.
test('register writes to KV only when the platform or prefs changed', async () => {
  const vals = new Map<string, string>();
  const meta = new Map<string, unknown>();
  let puts = 0;
  const kv = {
    get: async (k: string) => vals.get(k) ?? null,
    getWithMetadata: async (k: string) => ({ value: vals.get(k) ?? null, metadata: meta.get(k) ?? null }),
    put: async (k: string, v: string, o?: { metadata?: unknown }) => {
      puts++; vals.set(k, v); if (o?.metadata) meta.set(k, o.metadata); else meta.delete(k);
    },
    delete: async (k: string) => { vals.delete(k); meta.delete(k); },
  };
  const env = { PUSH_API_SECRET: 's', TOKENS_KV: kv } as unknown as Parameters<typeof worker.fetch>[1];
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"data":{"status":"ok"}}')) as typeof fetch;
  try {
    const register = (body: object) =>
      worker.fetch(new Request('https://worker/register', {
        method: 'POST', headers: { Authorization: 'Bearer s' },
        body: JSON.stringify({ token: 'ExpoPushToken[me]', platform: 'ios', ...body }),
      }), env);
    const on = { draws: true, times: true };

    assert.equal((await register({ prefs: on })).status, 200);
    assert.equal(puts, 1); // first launch: stored
    assert.equal((await register({ prefs: on })).status, 200);
    assert.equal(puts, 1); // same again: no write
    assert.equal((await register({ prefs: on, proGate: 1 })).status, 200);
    assert.equal(puts, 2); // trial start added
    assert.equal((await register({ prefs: on, proGate: 1 })).status, 200);
    assert.equal(puts, 2); // trial start kept, nothing new
    assert.equal((await register({ prefs: { ...on, times: false }, proGate: 1 })).status, 200);
    assert.equal(puts, 3); // a setting changed
    assert.equal((await register({ prefs: { ...on, times: false }, proGate: 1, platform: 'android' })).status, 200);
    assert.equal(puts, 4); // platform changed
    assert.equal((await register({ platform: 'android' })).status, 200);
    assert.equal(puts, 5); // an old build without prefs drops the metadata
    assert.equal((await register({ platform: 'android' })).status, 200);
    assert.equal(puts, 5);
    // Turned off and straight back on: a lagging read may still show the token,
    // but the revoke marker forces the write.
    vals.set('revoked:ExpoPushToken[me]', '1');
    assert.equal((await register({ platform: 'android' })).status, 200);
    assert.equal(puts, 6);
  } finally {
    globalThis.fetch = original;
  }
});

test('rate limits come from the bindings, never KV, and fail open', async () => {
  let kvPuts = 0;
  const kv = {
    get: async () => null,
    getWithMetadata: async () => ({ value: null, metadata: null }),
    put: async () => { kvPuts++; },
    delete: async () => {},
  };
  const limiter = (allow: boolean) => ({ limit: async () => ({ success: allow }) });
  const call = (extra: object) =>
    worker.fetch(new Request('https://worker/register', {
      method: 'POST', headers: { Authorization: 'Bearer s', 'CF-Connecting-IP': '1.2.3.4' },
      body: JSON.stringify({ token: 'ExpoPushToken[me]', platform: 'ios' }),
    }), { PUSH_API_SECRET: 's', TOKENS_KV: kv, ...extra } as unknown as Parameters<typeof worker.fetch>[1]);
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"data":{"status":"ok"}}')) as typeof fetch;
  try {
    assert.equal((await call({ RL_IP: limiter(false), RL_TOKEN: limiter(true) })).status, 429);
    assert.equal((await call({ RL_IP: limiter(true), RL_TOKEN: limiter(false) })).status, 429);
    assert.equal(kvPuts, 0);
    assert.equal((await call({ RL_IP: limiter(true), RL_TOKEN: limiter(true) })).status, 200);
    assert.equal(kvPuts, 1); // only the token itself
    const broken = { limit: async () => { throw new Error('down'); } };
    assert.equal((await call({ RL_IP: broken })).status, 200); // fails open
    assert.equal((await call({})).status, 200); // unbound: not limited
  } finally {
    globalThis.fetch = original;
  }
});

/** A D1 stand-in holding these timelines; `logged` collects push_log rows. */
function digestDb(rows: { id: string; program: string; aor_month: string | null }[], logged: unknown[][] = []) {
  return { prepare: (sql: string) => ({ bind: (...args: unknown[]) => ({
    all: async () => ({ results: rows.filter((r) => args.includes(r.id)) }),
    run: async () => { if (sql.includes('push_log')) logged.push(args); },
  }) }) } as unknown as D1Database;
}
const MIN = 60_000;
const HOUR = 60 * MIN;

test('timeline digest: every new share in one push, minus hidden ones and your own', async () => {
  const { queueNewTimeline, flushTimelineDigest } = await import('./index.ts');
  const { registerToken } = await import('./tokenStore.ts');
  const kv = new MetaKV() as unknown as KVNamespace;
  await registerToken(kv, 'ExpoPushToken[all]', 'ios', { d: 0, t: 0, c: 1, z: 0 });
  await registerToken(kv, 'ExpoPushToken[sharer]', 'ios', { d: 1, t: 1, c: 1, z: 0 });
  await registerToken(kv, 'ExpoPushToken[off]', 'ios', { d: 1, t: 1 });
  await registerToken(kv, 'ExpoPushToken[aor]', 'ios', { d: 1, t: 1, a: '2026-03' }); // older build: not this digest

  const noon = Date.UTC(2026, 11, 28, 12);
  await queueNewTimeline(kv, { id: 'a', owner: 'oa', aorMonth: '2026-03' }, null, noon - 10 * MIN);
  await queueNewTimeline(kv, { id: 'b', owner: 'ob' }, 'ExpoPushToken[sharer]', noon - 20 * MIN); // no AOR month still counts
  await queueNewTimeline(kv, { id: 'c', owner: 'oc' }, null, noon - 30 * MIN);
  await queueNewTimeline(kv, { id: 'hidden', owner: 'od' }, null, noon - 40 * MIN);
  await queueNewTimeline(kv, { id: 'a2', owner: 'oa' }, null, noon - 5 * MIN); // same person again
  await queueNewTimeline(kv, { id: 'late', owner: 'oe' }, null, noon - 1000); // too fresh: next hour

  const logged: unknown[][] = [];
  const db = digestDb([
    { id: 'a', program: 'cec', aor_month: '2026-03' }, { id: 'b', program: 'pnp', aor_month: null },
    { id: 'c', program: 'fsw', aor_month: null }, { id: 'late', program: 'aip', aor_month: null },
  ], logged);
  const broken = { prepare: () => { throw new Error('D1 down'); } } as unknown as D1Database;
  const sent: unknown[] = [];
  const send = async (tokens: string[], title: string, body: string, data: Record<string, string>) => {
    sent.push({ tokens, title, body, data }); return { unregistered: [], receipts: [] };
  };

  await assert.rejects(flushTimelineDigest(kv, broken, noon, send)); // nothing lost
  assert.deepEqual(await flushTimelineDigest(kv, db, noon, send), { timelines: 3, sent: 2 });
  assert.deepEqual(sent, [
    { tokens: ['ExpoPushToken[all]'], title: '3 new timelines shared', body: 'CEC (AOR March 2026), PNP and 1 more. Tap to see them.', data: { type: 'community' } },
    { tokens: ['ExpoPushToken[sharer]'], title: '2 new timelines shared', body: 'CEC (AOR March 2026) and FSW. Tap to see them.', data: { type: 'community' } },
  ]);
  assert.equal(logged.length, 1);
  sent.length = 0;
  assert.deepEqual(await flushTimelineDigest(kv, db, noon + HOUR, send), { timelines: 1, sent: 2 });
  assert.deepEqual(sent, [{ tokens: ['ExpoPushToken[all]', 'ExpoPushToken[sharer]'], title: 'New timeline shared', body: 'AIP. Tap to see it.', data: { type: 'community' } }]);
  assert.deepEqual(await flushTimelineDigest(kv, db, noon + 2 * HOUR, send), { timelines: 0, sent: 0 }); // nothing new, no push
});

test('timeline digest: quiet at night, each share reaches every device exactly once', async () => {
  const { queueNewTimeline, flushTimelineDigest, isAwake } = await import('./index.ts');
  const { registerToken } = await import('./tokenStore.ts');
  const kv = new MetaKV() as unknown as KVNamespace;
  const zones: Record<string, number> = { toronto: -300, vancouver: -480, delhi: 330, manila: 480 };
  for (const [name, z] of Object.entries(zones)) await registerToken(kv, `ExpoPushToken[${name}]`, 'ios', { d: 1, t: 1, c: 1, z });

  // One share every 35 minutes for two days, then a quiet day for the queue to drain.
  const start = Date.UTC(2026, 11, 28, 0);
  const rows: { id: string; program: string; aor_month: null }[] = [];
  const got = new Map<string, number>();
  const nightly: number[] = [];
  let next = start + MIN;
  for (let t = start + HOUR; t <= start + 80 * HOUR; t += HOUR) {
    for (; next < t && next < start + 48 * HOUR; next += 35 * MIN) {
      rows.push({ id: `s${rows.length}`, program: 'cec', aor_month: null });
      await queueNewTimeline(kv, { id: `s${rows.length - 1}`, owner: `o${rows.length}` }, null, next);
    }
    if (t === start + 30 * HOUR) continue; // a missed run
    await flushTimelineDigest(kv, digestDb(rows), t, async (tokens, title) => {
      const n = title === 'New timeline shared' ? 1 : parseInt(title, 10);
      for (const token of tokens) {
        const name = token.slice(14, -1);
        assert.ok(isAwake(t, zones[name]), `${name} was sent one at night`);
        got.set(name, (got.get(name) ?? 0) + n);
        if (name === 'toronto') nightly.push(n);
      }
      return { unregistered: [], receipts: [] };
    });
  }
  for (const name of Object.keys(zones)) assert.equal(got.get(name), rows.length, name);
  assert.ok(Math.max(...nightly) >= 17); // the morning digest holds the whole night
  assert.equal((await kv.list({ prefix: 'timeline_new:' })).keys.length, 0); // and the queue empties
});

test('the timeline digest runs on one 15-minute tick an hour', async () => {
  const { isHourlyTick } = await import('./index.ts');
  assert.deepEqual([0, 15, 30, 45].map((m) => isHourlyTick(Date.UTC(2026, 11, 28, 5, m))), [true, false, false, false]);
});

test('sendExpoPush retries a busy or unreachable Expo, and one lost chunk does not stop the rest', async () => {
  const { sendExpoPush } = await import('./index.ts');
  const real = globalThis.fetch;
  const tokens = Array.from({ length: 150 }, (_, i) => `ExpoPushToken[${i}]`);
  const ok = (init: RequestInit) => new Response(JSON.stringify({
    data: (JSON.parse(String(init.body)) as { to: string }[]).map((m) => ({ status: 'ok', id: m.to })),
  }));
  let calls = 0;
  try {
    // Unreachable, then busy, then fine.
    globalThis.fetch = (async (_u: string, init: RequestInit) => {
      calls++;
      if (calls === 1) throw new Error('network');
      return calls === 2 ? new Response('', { status: 503 }) : ok(init);
    }) as unknown as typeof fetch;
    const healed = await sendExpoPush(tokens, 't', 'b', {});
    assert.equal(calls, 4);
    assert.equal(healed.receipts.length, 150);
    assert.deepEqual(healed.failed, []);

    // The first chunk is refused outright: not retried, and the second still goes.
    calls = 0;
    globalThis.fetch = (async (_u: string, init: RequestInit) => (++calls === 1 ? new Response('', { status: 400 }) : ok(init))) as unknown as typeof fetch;
    const partial = await sendExpoPush(tokens, 't', 'b', {});
    assert.equal(calls, 2);
    assert.equal(partial.failed?.length, 100);
    assert.equal(partial.receipts.length, 50);
  } finally {
    globalThis.fetch = real;
  }
});
