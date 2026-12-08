import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOKEN_PREFIX,
  LEGACY_TOKENS_KEY,
  RECEIPT_BATCH_PREFIX,
  hasToken,
  registerToken,
  revokeToken,
  revokeTokens,
  listTokens,
  migrateLegacyTokens,
  storeReceipts,
  listReceipts,
  listReceiptBatches,
  settleReceiptBatch,
  getTokenPrefs,
  samePrefs,
  wantsDraws,
  wantsTimes,
  wantsAor,
  proOk,
  PRO_TRIAL_MS,
} from './tokenStore.ts';

// Minimal in-memory KV that mimics Cloudflare KV semantics, including
// cursor-based pagination (page size 2) so listTokens' paging is exercised.
class MockKV {
  store = new Map<string, string>();
  meta = new Map<string, unknown>();
  putCalls = 0;

  async get(key: string): Promise<string | null> {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  async put(key: string, value: string, opts?: { metadata?: unknown }): Promise<void> {
    this.putCalls++;
    this.store.set(key, value);
    if (opts?.metadata) this.meta.set(key, opts.metadata); else this.meta.delete(key);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async list({ prefix = '', cursor }: { prefix?: string; cursor?: string } = {}) {
    const keys = [...this.store.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? parseInt(cursor, 10) : 0;
    const end = start + 2;
    const page = keys.slice(start, end).map((name) => ({ name, metadata: this.meta.get(name) }));
    return end >= keys.length
      ? { keys: page, list_complete: true as const }
      : { keys: page, list_complete: false as const, cursor: String(end) };
  }
}

const kv = () => new MockKV() as unknown as KVNamespace;
const isValid = (t: string) => /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(t);

test('registerToken stores one key per token, idempotently', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  await registerToken(k, 'ExpoPushToken[a]', 'ios');
  await registerToken(k, 'ExpoPushToken[a]', 'ios'); // duplicate
  await registerToken(k, 'ExpoPushToken[b]', 'android');

  assert.equal(store.store.size, 2);
  assert.equal(store.store.get(`${TOKEN_PREFIX}ExpoPushToken[a]`), 'ios');
  assert.equal(store.store.get(`${TOKEN_PREFIX}ExpoPushToken[b]`), 'android');
});

test('hasToken reflects live registry membership', async () => {
  const k = kv();
  assert.equal(await hasToken(k, 'ExpoPushToken[x]'), false);
  await registerToken(k, 'ExpoPushToken[x]', 'ios');
  assert.equal(await hasToken(k, 'ExpoPushToken[x]'), true);
  await revokeToken(k, 'ExpoPushToken[x]');
  assert.equal(await hasToken(k, 'ExpoPushToken[x]'), false);
});

test('receipts: one send is one KV write, listed back with tokens', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;

  await storeReceipts(k, [
    { id: 'r1', token: 'ExpoPushToken[a]' },
    { id: 'r2', token: 'ExpoPushToken[b]' },
    { id: 'r3', token: 'ExpoPushToken[c]' },
  ]);
  assert.equal(store.putCalls, 1);
  assert.equal([...store.store.keys()].filter((x) => x.startsWith(RECEIPT_BATCH_PREFIX)).length, 1);

  assert.deepEqual(
    [...(await listReceipts(k))].sort((x, y) => x.id.localeCompare(y.id)),
    [
      { id: 'r1', token: 'ExpoPushToken[a]' },
      { id: 'r2', token: 'ExpoPushToken[b]' },
      { id: 'r3', token: 'ExpoPushToken[c]' },
    ],
  );

  await storeReceipts(k, []); // nothing to park: no write
  assert.equal(store.putCalls, 1);
});

test('receipts: settling rewrites only what is still pending, then deletes the batch', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  await storeReceipts(k, [
    { id: 'r1', token: 'ExpoPushToken[a]' },
    { id: 'r2', token: 'ExpoPushToken[b]' },
  ]);

  // Nothing resolved: no write.
  let [batch] = await listReceiptBatches(k);
  await settleReceiptBatch(k, batch!, new Set());
  assert.equal(store.putCalls, 1);

  // One resolved: one rewrite, keeping the other.
  await settleReceiptBatch(k, batch!, new Set(['r1']));
  assert.equal(store.putCalls, 2);
  assert.deepEqual(await listReceipts(k), [{ id: 'r2', token: 'ExpoPushToken[b]' }]);

  // The rest resolved: the key is gone.
  [batch] = await listReceiptBatches(k);
  await settleReceiptBatch(k, batch!, new Set(['r2']));
  assert.equal(store.putCalls, 2);
  assert.deepEqual(await listReceipts(k), []);
});

test('receipts: old per-device `receipt:` keys are ignored (they expire on their own)', async () => {
  const store = new MockKV();
  store.store.set('receipt:old1:ExpoPushToken[old]', '1');
  assert.deepEqual(await listReceipts(store as unknown as KVNamespace), []);
});

test('samePrefs: equal prefs match, any field change or metadata on/off does not', () => {
  const base = { d: 1, t: 1, a: '2026-03', g: 5 } as const;
  assert.equal(samePrefs(undefined, undefined), true);
  assert.equal(samePrefs({ ...base }, { ...base }), true);
  assert.equal(samePrefs(base, { ...base, t: 0 }), false);
  assert.equal(samePrefs(base, { ...base, a: '2026-04' }), false);
  assert.equal(samePrefs({ d: 1, t: 1 }, { d: 1, t: 1, a: '2026-04' }), false);
  assert.equal(samePrefs(base, { ...base, x: 99 }), false);
  assert.equal(samePrefs(undefined, { d: 1, t: 1 }), false);
  assert.equal(samePrefs({ d: 1, t: 1 }, undefined), false);
});

test('getTokenPrefs returns the stored platform and prefs', async () => {
  const store = new MockKV() as MockKV & { getWithMetadata?: unknown };
  store.getWithMetadata = async (key: string) => ({ value: await store.get(key), metadata: store.meta.get(key) ?? null });
  const k = store as unknown as KVNamespace;
  assert.deepEqual(await getTokenPrefs(k, 'ExpoPushToken[none]'), { exists: false });
  await registerToken(k, 'ExpoPushToken[a]', 'android', { d: 1, t: 0 });
  assert.deepEqual(await getTokenPrefs(k, 'ExpoPushToken[a]'), { exists: true, platform: 'android', prefs: { d: 1, t: 0 } });
});

test('concurrent registrations never lose writes (race regression)', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  const tokens = Array.from({ length: 200 }, (_, i) => `ExpoPushToken[${i}]`);

  // Fire all registrations concurrently — the old single-array model dropped
  // writes here; per-key writes must retain every token.
  await Promise.all(tokens.map((t) => registerToken(k, t, 'ios')));

  const listed = await listTokens(k);
  assert.equal(listed.length, 200);
  assert.deepEqual([...listed].sort(), [...tokens].sort());
});

test('listTokens paginates through the full cursor set', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  for (let i = 0; i < 7; i++) await registerToken(k, `ExpoPushToken[${i}]`, 'ios');

  const listed = await listTokens(k);
  assert.equal(listed.length, 7); // 7 > page size 2 → multiple cursor hops
});

test('revokeToken / revokeTokens remove keys', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  await registerToken(k, 'ExpoPushToken[a]', 'ios');
  await registerToken(k, 'ExpoPushToken[b]', 'ios');
  await registerToken(k, 'ExpoPushToken[c]', 'ios');

  await revokeToken(k, 'ExpoPushToken[a]');
  await revokeTokens(k, ['ExpoPushToken[b]', 'ExpoPushToken[c]']);

  assert.deepEqual(await listTokens(k), []);
});

test('migrateLegacyTokens folds array into per-key entries then drops legacy key', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  store.store.set(
    LEGACY_TOKENS_KEY,
    JSON.stringify([
      { token: 'ExpoPushToken[a]', platform: 'ios' },
      { token: 'ExpoPushToken[b]', platform: 'android' },
      { token: 'not-a-token', platform: 'ios' }, // invalid → skipped
    ]),
  );

  const migrated = await migrateLegacyTokens(k, isValid);
  assert.equal(migrated, 2);
  assert.equal(store.store.has(LEGACY_TOKENS_KEY), false);
  assert.deepEqual((await listTokens(k)).sort(), ['ExpoPushToken[a]', 'ExpoPushToken[b]']);

  // Second call is a no-op.
  assert.equal(await migrateLegacyTokens(k, isValid), 0);
});

test('migration does not resurrect a token revoked during the transition window', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;

  // Legacy array still holds A and B (worker not yet redeployed/migrated).
  store.store.set(
    LEGACY_TOKENS_KEY,
    JSON.stringify([
      { token: 'ExpoPushToken[a]', platform: 'ios' },
      { token: 'ExpoPushToken[b]', platform: 'ios' },
    ]),
  );

  // User revokes A before migration runs.
  await revokeToken(k, 'ExpoPushToken[a]');

  const migrated = await migrateLegacyTokens(k, isValid);

  assert.equal(migrated, 1); // only B
  assert.deepEqual(await listTokens(k), ['ExpoPushToken[b]']);
  assert.equal(store.store.has(`${TOKEN_PREFIX}ExpoPushToken[a]`), false);
});

test('migrateLegacyTokens drops a corrupt legacy blob safely', async () => {
  const store = new MockKV();
  const k = store as unknown as KVNamespace;
  store.store.set(LEGACY_TOKENS_KEY, '{not json');

  const migrated = await migrateLegacyTokens(k, isValid);
  assert.equal(migrated, 0);
  assert.equal(store.store.has(LEGACY_TOKENS_KEY), false);
});

void kv; // silence unused in environments that tree-shake helpers

test('listTokens filters by push prefs; tokens without prefs get draws and times only', async () => {
  const k = kv();
  await registerToken(k, 'ExpoPushToken[old]', 'ios');
  await registerToken(k, 'ExpoPushToken[all]', 'ios', { d: 1, t: 1, a: '2026-03', g: Date.now() });
  await registerToken(k, 'ExpoPushToken[none]', 'android', { d: 0, t: 0, a: '2026-04', g: Date.now() });
  assert.deepEqual((await listTokens(k, wantsDraws)).sort(), ['ExpoPushToken[all]', 'ExpoPushToken[old]']);
  assert.deepEqual((await listTokens(k, wantsTimes)).sort(), ['ExpoPushToken[all]', 'ExpoPushToken[old]']);
  assert.deepEqual(await listTokens(k, wantsAor('2026-03')), ['ExpoPushToken[all]']);
  assert.deepEqual(await listTokens(k, wantsAor('2026-04')), ['ExpoPushToken[none]']);
  assert.equal((await listTokens(k)).length, 3);
});

test('Pro alerts: trial for 7 days from first register, then only with Pro; pre-Pro builds unaffected', () => {
  const now = Date.UTC(2026, 11, 1);
  assert.equal(proOk(undefined, now), true); // builds before Pro send no prefs
  assert.equal(proOk({ d: 1, t: 1, g: now - 1000 }, now), true); // in trial
  assert.equal(proOk({ d: 1, t: 1, g: now - PRO_TRIAL_MS - 1 }, now), false); // trial over, no Pro
  assert.equal(proOk({ d: 1, t: 1, g: now - PRO_TRIAL_MS - 1, x: now + 1 }, now), true); // Pro
  assert.equal(proOk({ d: 1, t: 1, g: now - PRO_TRIAL_MS - 1, x: now - 1 }, now), false); // Pro lapsed
  assert.equal(proOk({ d: 1, t: 1 }, now), true); // 1.0.19 and Android: no trial start, never limited
});
