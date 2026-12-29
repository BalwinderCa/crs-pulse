/// <reference types="@cloudflare/workers-types" />

/**
 * Push-token registry.
 *
 * Tokens are stored one-per-KV-key (`token:<expoToken>` → platform) instead of
 * a single JSON array. The previous array model did read-modify-write on one
 * key, so concurrent registrations raced and silently dropped each other under
 * load (launch-day install spikes). Per-key writes touch distinct keys and are
 * therefore race-free and idempotent, and they sidestep the 25 MB single-value
 * KV limit.
 */

export const TOKEN_PREFIX = 'token:';
export const LEGACY_TOKENS_KEY = 'tokens';
export const REVOKED_PREFIX = 'revoked:';
export const EMAIL_PREFIX = 'email:';

/**
 * How long a pending push receipt is kept before it's given up on. Expo retains
 * receipts for roughly a day; a receipt unresolved past that will never resolve,
 * so KV auto-expires it and the next poll stops looking for it.
 */
export const RECEIPT_TTL_SECONDS = 60 * 60 * 24;

/**
 * How long a revocation tombstone lives. It only needs to outlast the window
 * between a worker redeploy and the next cron-driven legacy migration (≤15 min),
 * so an hour is a comfortable margin. KV auto-expires it afterwards.
 */
export const REVOKED_TTL_SECONDS = 60 * 60;

async function isRevoked(kv: KVNamespace, token: string): Promise<boolean> {
  return (await kv.get(REVOKED_PREFIX + token)) !== null;
}

const EXPO_TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

export function isValidExpoToken(token: string): boolean {
  return EXPO_TOKEN_RE.test(token) && token.length <= 256;
}

export type Platform = 'ios' | 'android';

export interface StoredToken {
  token: string;
  platform: Platform;
}

/** True when the token is already in the live registry. */
export async function hasToken(kv: KVNamespace, token: string): Promise<boolean> {
  return (await kv.get(TOKEN_PREFIX + token)) !== null;
}

/**
 * Which alerts a device wants, kept as the token key's KV metadata so a send can
 * filter straight from `kv.list` without a read per token. `d` = new draws,
 * `t` = processing times (0 = off), `a` = the AOR month (YYYY-MM) to hear about.
 * `c` = the hourly digest of every new Community timeline (replaces `a` in newer builds).
 * No metadata (builds before 1.0.19) means draws and processing times only.
 */
export interface PushPrefs {
  d?: 0 | 1;
  t?: 0 | 1;
  a?: string;
  c?: 1;
  /** Tell the owner when their shared timeline reaches a view milestone. */
  v?: 1;
  /** Minutes east of UTC, sent with `c` or `v` so those alerts stay quiet at night there. */
  z?: number;
  /** First registration with prefs (ms): the 7-day Pro trial counts from here. */
  g?: number;
  /** Pro paid until (ms), as RevenueCat reported at the last register. */
  x?: number;
}

/** Everyone gets the Pro alerts free for this long after first registering with prefs (matches the app's trial). */
export const PRO_TRIAL_MS = 7 * 86_400_000;

/**
 * Pro alerts (processing times, AOR month) go to Pro devices and to devices in
 * their trial. A token with no trial start comes from a build that can't sell
 * Pro (anything before it, or a platform without purchases) and is never limited.
 */
export const proOk = (p: PushPrefs | undefined, now = Date.now()) =>
  p?.g === undefined || (p.x ?? 0) > now || now < p.g + PRO_TRIAL_MS;

export const wantsDraws = (p?: PushPrefs) => p?.d !== 0;
export const wantsTimes = (p?: PushPrefs) => p?.t !== 0 && proOk(p);
export const wantsAor = (month: string) => (p?: PushPrefs) => p?.a === month && proOk(p);
/** The timeline digest is free, so it never checks Pro. */
export const wantsTimelines = (p?: PushPrefs) => p?.c === 1;

/** The stored prefs for a token (null when it isn't registered). */
export async function getTokenPrefs(
  kv: KVNamespace,
  token: string,
): Promise<{ exists: boolean; platform?: string; prefs?: PushPrefs }> {
  const r = await kv.getWithMetadata<PushPrefs>(TOKEN_PREFIX + token);
  return {
    exists: r.value !== null,
    ...(r.value !== null ? { platform: r.value } : {}),
    ...(r.metadata ? { prefs: r.metadata } : {}),
  };
}

/**
 * True when two prefs would store the same thing. The app re-registers on every
 * launch, so /register skips the KV write when nothing changed (free plan: 1,000
 * writes a day).
 */
export function samePrefs(a: PushPrefs | undefined, b: PushPrefs | undefined): boolean {
  const keys = ['d', 't', 'a', 'c', 'v', 'z', 'g', 'x'] as const;
  return keys.every((k) => (a?.[k] ?? null) === (b?.[k] ?? null))
    // metadata present vs absent is a real difference (it decides the alert filters)
    && (a === undefined) === (b === undefined);
}

/** Idempotent and race-free: a single put to a token-scoped key. */
export async function registerToken(
  kv: KVNamespace,
  token: string,
  platform: Platform,
  prefs?: PushPrefs,
): Promise<void> {
  await kv.put(TOKEN_PREFIX + token, platform, prefs ? { metadata: prefs } : undefined);
}

export async function revokeToken(kv: KVNamespace, token: string): Promise<void> {
  // Drop the live key and leave a short-lived tombstone so a legacy migration
  // that hasn't run yet won't resurrect a token revoked during the transition
  // window. The tombstone TTL-expires on its own.
  await Promise.all([
    kv.delete(TOKEN_PREFIX + token),
    kv.put(REVOKED_PREFIX + token, '1', { expirationTtl: REVOKED_TTL_SECONDS }),
  ]);
}

/** Lists every registered token (or those whose prefs pass `want`), paginating through KV. */
export async function listTokens(kv: KVNamespace, want?: (p?: PushPrefs) => boolean): Promise<string[]> {
  return (await listTokenPrefs(kv, want)).map((t) => t.token);
}

/** The same list with each token's prefs. */
export async function listTokenPrefs(
  kv: KVNamespace,
  want?: (p?: PushPrefs) => boolean,
): Promise<{ token: string; prefs?: PushPrefs }[]> {
  const tokens: { token: string; prefs?: PushPrefs }[] = [];
  let cursor: string | undefined;
  do {
    const res = await kv.list<PushPrefs>({ prefix: TOKEN_PREFIX, cursor });
    for (const key of res.keys) {
      if (want && !want(key.metadata ?? undefined)) continue;
      tokens.push({ token: key.name.slice(TOKEN_PREFIX.length), ...(key.metadata ? { prefs: key.metadata } : {}) });
    }
    cursor = res.list_complete ? undefined : res.cursor;
  } while (cursor);
  return tokens;
}

/** Deletes a batch of tokens (e.g. those Expo reports as unregistered). */
export async function revokeTokens(kv: KVNamespace, tokens: string[]): Promise<void> {
  await Promise.all(tokens.map((t) => revokeToken(kv, t)));
}

// ─── Push receipts ──────────────────────────────────────────────────────────
// A push "ticket" returned at send time only confirms Expo queued the message.
// Final delivery status (notably `DeviceNotRegistered` for uninstalled apps)
// arrives in a "receipt" minutes later. We park each ticket id -> token here so
// a later poll can fetch the receipts and prune tokens that failed to deliver.
//
// One send parks ONE key (`receipts:<time>:<rand>`, a JSON list of [id, token])
// rather than a key per device: the free KV plan allows 1,000 writes a day, and
// a key per device spent ~260 of them on a single draw push (2026-12-07).

export const RECEIPT_BATCH_PREFIX = 'receipts:';

/** One send's pending receipts. `exp` is the key's absolute expiry (unix seconds). */
export interface ReceiptBatch {
  key: string;
  exp: number;
  items: { id: string; token: string }[];
}

interface StoredBatch {
  exp: number;
  r: [string, string][];
}

/** Parks a send's ticket ids (with their tokens) for a later receipt poll, in one KV write. */
export async function storeReceipts(
  kv: KVNamespace,
  receipts: { id: string; token: string }[],
  now = Date.now(),
): Promise<void> {
  if (receipts.length === 0) return;
  const exp = Math.floor(now / 1000) + RECEIPT_TTL_SECONDS;
  const key = `${RECEIPT_BATCH_PREFIX}${now}:${crypto.randomUUID()}`;
  const value: StoredBatch = { exp, r: receipts.map((x) => [x.id, x.token]) };
  await kv.put(key, JSON.stringify(value), { expiration: exp });
}

/** Every parked batch. A key that vanished or won't parse is skipped. */
export async function listReceiptBatches(kv: KVNamespace): Promise<ReceiptBatch[]> {
  const out: ReceiptBatch[] = [];
  let cursor: string | undefined;
  do {
    const res = await kv.list({ prefix: RECEIPT_BATCH_PREFIX, cursor });
    for (const { name } of res.keys) {
      const raw = await kv.get(name);
      if (!raw) continue;
      try {
        const b = JSON.parse(raw) as StoredBatch;
        out.push({ key: name, exp: b.exp, items: b.r.map(([id, token]) => ({ id, token })) });
      } catch {
        // unreadable: leave it to its TTL
      }
    }
    cursor = res.list_complete ? undefined : res.cursor;
  } while (cursor);
  return out;
}

/** Every pending receipt, flattened across batches (for /stats). */
export async function listReceipts(kv: KVNamespace): Promise<{ id: string; token: string }[]> {
  return (await listReceiptBatches(kv)).flatMap((b) => b.items);
}

/**
 * Drops the receipts Expo has resolved from a batch: deletes the key once all
 * are resolved, rewrites it (keeping its expiry) when some are still pending,
 * and writes nothing when none were resolved.
 */
export async function settleReceiptBatch(
  kv: KVNamespace,
  batch: ReceiptBatch,
  resolved: Set<string>,
  now = Date.now(),
): Promise<void> {
  const left = batch.items.filter((i) => !resolved.has(i.id));
  if (left.length === batch.items.length) return;
  // KV refuses an expiry under 60 s away; a batch that close to its TTL is dropped.
  if (left.length === 0 || batch.exp - Math.floor(now / 1000) < 60) {
    await kv.delete(batch.key);
    return;
  }
  const value: StoredBatch = { exp: batch.exp, r: left.map((x) => [x.id, x.token]) };
  await kv.put(batch.key, JSON.stringify(value), { expiration: batch.exp });
}

// ─── Email registry ──────────────────────────────────────────────────────────

/** Stores an email address for draw notifications. Idempotent. */
export async function registerEmail(kv: KVNamespace, email: string): Promise<void> {
  await kv.put(EMAIL_PREFIX + email.toLowerCase(), '1');
}

/** Removes an email address from the registry. */
export async function revokeEmail(kv: KVNamespace, email: string): Promise<void> {
  await kv.delete(EMAIL_PREFIX + email.toLowerCase());
}

/** Lists every registered email address. */
export async function listEmails(kv: KVNamespace): Promise<string[]> {
  const emails: string[] = [];
  let cursor: string | undefined;
  do {
    const res = await kv.list({ prefix: EMAIL_PREFIX, cursor });
    for (const key of res.keys) {
      emails.push(key.name.slice(EMAIL_PREFIX.length));
    }
    cursor = res.list_complete ? undefined : res.cursor;
  } while (cursor);
  return emails;
}

/**
 * One-time migration of the legacy single-array `tokens` key into per-token
 * keys. Safe to call repeatedly — a no-op once the legacy key is gone.
 * Returns the number of tokens migrated.
 */
export async function migrateLegacyTokens(
  kv: KVNamespace,
  isValid: (token: string) => boolean,
): Promise<number> {
  const raw = await kv.get(LEGACY_TOKENS_KEY);
  if (!raw) return 0;

  let migrated = 0;
  try {
    const parsed = JSON.parse(raw) as StoredToken[];
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (entry && typeof entry.token === 'string' && isValid(entry.token)) {
          // Skip tokens revoked during the transition window — don't resurrect.
          if (await isRevoked(kv, entry.token)) continue;
          await registerToken(kv, entry.token, entry.platform === 'ios' ? 'ios' : 'android');
          migrated++;
        }
      }
    }
  } catch {
    // Corrupt legacy blob — drop it below rather than leave it lingering.
  }

  await kv.delete(LEGACY_TOKENS_KEY);
  return migrated;
}
