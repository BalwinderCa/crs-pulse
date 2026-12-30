import { listPushLog, logPush } from './pushLog.ts';
import { handleCommunity, handleCommunityAdmin, type NewTimeline } from './community.ts';
import {
  isValidExpoToken,
  listTokens,
  listTokenPrefs,
  migrateLegacyTokens,
  registerToken,
  revokeToken,
  revokeTokens,
  storeReceipts,
  listReceipts,
  listReceiptBatches,
  settleReceiptBatch,
  registerEmail,
  revokeEmail,
  listEmails,
  TOKEN_PREFIX,
  REVOKED_PREFIX,
  wantsDraws,
  wantsTimes,
  proOk,
  wantsAor,
  wantsTimelines,
  getTokenPrefs,
  samePrefs,
  type PushPrefs,
} from './tokenStore.ts';
import { validateTokenWithExpo } from './expoValidate.ts';
import { fetchExpoReceipts } from './expoReceipts.ts';

// canada.ca (Akamai) rejects Cloudflare Worker egress with HTTP 520, so the
// worker reads the latest draw from a GitHub Actions mirror (raw.githubusercontent)
// rather than polling IRCC directly. See .github/workflows/ircc-mirror.yml.
const DRAW_MIRROR_URL =
  'https://raw.githubusercontent.com/BalwinderCa/crs-pulse/main/data/latest-draw.json';
const PROCESSING_TIMES_MIRROR_URL =
  'https://raw.githubusercontent.com/BalwinderCa/crs-pulse/main/data/processing-times.json';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const LAST_DRAW_KEY = 'last_draw_number';
const PROCESSING_TIMES_KEY = 'processing_times_months';

const CATEGORY_MAP: Record<string, string> = {
  'No Program Specified': 'General',
  'Canadian Experience Class': 'CEC',
  'Federal Skilled Worker': 'General',
  'Federal Skilled Trades': 'Trades',
  'Provincial Nominee Program': 'PNP',
  'Targeted Draw: Healthcare Occupations': 'Healthcare',
  'Targeted Draw: STEM Occupations': 'STEM',
  'Targeted Draw: French language proficiency': 'French',
  'Targeted Draw: Trade Occupations': 'Trades',
  'Targeted Draw: Agriculture and Agri-food Occupations': 'Agriculture',
  'Targeted Draw: Education Occupations': 'Education',
};

export interface Env {
  TOKENS_KV: KVNamespace;
  /**
   * Protects POST /register and DELETE /revoke. REQUIRED in production —
   * both endpoints return 503 until it is set via
   * `wrangler secret put PUSH_API_SECRET`.
   */
  PUSH_API_SECRET?: string;
  /** Protects POST /sync. Set via `wrangler secret put SYNC_SECRET`. */
  SYNC_SECRET?: string;
  /** Resend API key for email draw notifications. Optional — email dispatch is skipped when unset. */
  RESEND_API_KEY?: string;
  /** From address for email notifications, e.g. "CRS Pulse <alerts@yourdomain.com>". */
  EMAIL_FROM?: string;
  /** Recipient for ops alerts (e.g. a stale draw mirror). Optional — alerting is skipped when unset. */
  ALERT_EMAIL?: string;
  /**
   * GitHub token with `actions: write` on the repo. Optional — when unset the
   * mirror falls back to GitHub's own (unreliable) schedule. See kickMirror().
   */
  GITHUB_DISPATCH_TOKEN?: string;
  /** Community timelines (see community.ts). Its routes return 503 until bound. */
  COMMUNITY_DB?: D1Database;
  /**
   * RevenueCat secret API key (v1). Optional: when unset nobody is treated as
   * Pro by the worker, so Pro alerts go only to trial and pre-Pro devices.
   */
  REVENUECAT_SECRET?: string;
  /**
   * Cloudflare rate-limiting bindings (wrangler.toml `[[ratelimits]]`): per IP
   * and per push token / owner. They keep no state in KV, whose free plan
   * allows only 1,000 writes a day. When unbound nothing is limited.
   */
  RL_IP?: RateLimit;
  RL_TOKEN?: RateLimit;
}

interface LatestDraw {
  draw_number: number;
  cutoff: number;
  category: string;
  /** Full official round name, e.g. "French-Language proficiency 2026-Version 2". */
  name: string;
  /** Draw date as published (YYYY-MM-DD), or '' if absent. */
  date: string;
}

export function mapCategory(name: string): string {
  for (const [key, val] of Object.entries(CATEGORY_MAP)) {
    const needle = key.toLowerCase().replace('targeted draw: ', '');
    if (name.toLowerCase().includes(needle) || name.toLowerCase().includes(key.toLowerCase())) {
      return val;
    }
  }
  if (/french/i.test(name)) return 'French';
  if (/stem/i.test(name)) return 'STEM';
  if (/health/i.test(name)) return 'Healthcare';
  if (/trade/i.test(name)) return 'Trades';
  if (/agri/i.test(name)) return 'Agriculture';
  if (/cec/i.test(name)) return 'CEC';
  return 'General';
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

/** Runs a push after the response is sent; never lets it fail the request. */
function background(ctx: ExecutionContext | undefined, work: Promise<unknown>): void {
  const safe = work.catch((e) => console.log(`background_error ${String(e)}`));
  if (ctx) ctx.waitUntil(safe);
}

// ─── Rate limiting ────────────────────────────────────────────────────────────
// The mobile client embeds the (necessarily public) bearer key in its bundle, so
// the key alone cannot gate abuse. Cloudflare's rate-limiting bindings throttle
// register/revoke/community floods: 60 a minute per IP, 10 a minute per token
// (see wrangler.toml). Counts are per Cloudflare location and approximate.
// They used to be KV counters, which cost two KV writes per app launch.
// Fails OPEN: an unbound or failing limiter must never lock out a real device.
export async function isRateLimited(env: Env, request: Request, route: string, token?: string): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  try {
    const checks: Promise<RateLimitOutcome>[] = [];
    if (env.RL_IP) checks.push(env.RL_IP.limit({ key: `${route}:ip:${ip}` }));
    if (env.RL_TOKEN && token) checks.push(env.RL_TOKEN.limit({ key: `${route}:token:${token}` }));
    const outcomes = await Promise.all(checks);
    return outcomes.some((o) => !o.success);
  } catch {
    return false; // fail open
  }
}

/** Constant-time string comparison (length is not hidden, contents are). */
function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i]! ^ bb[i]!;
  return diff === 0;
}

/**
 * Fails CLOSED: a missing secret means the endpoint is not available, never
 * that it is open. Callers should respond 503 when the secret is unset.
 */
export function isAuthorized(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const auth = request.headers.get('Authorization');
  if (!auth) return false;
  return timingSafeEqualStr(auth, `Bearer ${secret}`);
}

/**
 * The only legitimate client is the native mobile app, which is not subject to
 * the browser same-origin policy and never sends CORS preflights. Deliberately
 * NOT advertising `Access-Control-Allow-Origin` means a browser's preflight
 * fails, so arbitrary websites cannot drive the (bundled, necessarily public)
 * bearer key to trigger register/revoke side effects cross-origin. Defense in
 * depth on top of the per-IP rate limiter.
 */
function corsPreflight(): Response {
  return new Response(null, { status: 204 });
}

async function fetchLatestDraw(): Promise<LatestDraw | null> {
  const res = await fetch(DRAW_MIRROR_URL, {
    headers: { Accept: 'application/json' },
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!res.ok) return null;

  let r: { drawNumber?: string; drawCRS?: string; drawName?: string; drawDate?: string };
  try {
    r = (await res.json()) as {
      drawNumber?: string;
      drawCRS?: string;
      drawName?: string;
      drawDate?: string;
    };
  } catch {
    return null;
  }

  const num = parseInt(r.drawNumber ?? '', 10);
  const cutoff = parseInt((r.drawCRS ?? '').replace(/,/g, ''), 10);
  if (!num || !cutoff) return null;

  const name = (r.drawName ?? '').trim();
  return {
    draw_number: num,
    cutoff,
    category: mapCategory(name),
    name,
    date: (r.drawDate ?? '').trim(),
  };
}

interface ProcessingTimesFeed {
  times?: Record<string, { months?: number }>;
}

/**
 * Fetches the processing-times mirror and reduces it to a stable id→months map.
 * `peopleWaiting` is deliberately dropped — it drifts on every refresh and would
 * make each poll look like a change. Returns null on any fetch/parse failure or
 * an empty/unexpected payload, so callers treat it as "no signal".
 */
async function fetchProcessingTimesMonths(): Promise<Record<string, number> | null> {
  const res = await fetch(PROCESSING_TIMES_MIRROR_URL, {
    headers: { Accept: 'application/json' },
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!res.ok) return null;

  let feed: ProcessingTimesFeed;
  try {
    feed = (await res.json()) as ProcessingTimesFeed;
  } catch {
    return null;
  }
  if (!feed.times || typeof feed.times !== 'object') return null;

  const months: Record<string, number> = {};
  for (const [id, value] of Object.entries(feed.times)) {
    if (value && typeof value.months === 'number') months[id] = value.months;
  }
  return Object.keys(months).length > 0 ? months : null;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  details?: { error?: string };
}

interface SendResult {
  /** Tokens Expo rejected synchronously (prune immediately). */
  unregistered: string[];
  /** Ticket ids for accepted messages, mapped to their token, for later receipt polling. */
  receipts: { id: string; token: string }[];
  /** Tokens whose request to Expo failed even after retries. */
  failed?: string[];
}

/** One request to Expo, tried up to three times. Null when it never went through. */
async function postToExpo(messages: unknown[]): Promise<Response | null> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    }).catch(() => null);
    if (res?.ok) return res;
    console.log(`expo_push_failed attempt=${attempt} status=${res?.status ?? 'network'}`);
    // A bad request stays bad; only a busy or unreachable Expo is worth another try.
    if (res && res.status !== 429 && res.status < 500) return null;
    if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 500));
  }
  return null;
}

/**
 * Fans out to Expo in 100-message chunks. Returns tokens Expo rejects at send
 * time (`DeviceNotRegistered` in the ticket) for immediate pruning, plus the
 * accepted tickets' receipt ids mapped to their token — final delivery failures
 * (the common `DeviceNotRegistered` case) only surface later in the receipt and
 * are pruned by the receipt poll.
 */
export async function sendExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, string>,
): Promise<SendResult> {
  const unregistered: string[] = [];
  const receipts: { id: string; token: string }[] = [];
  const failed: string[] = [];

  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100);
    const messages = chunk.map((to) => ({
      to,
      title,
      body,
      data,
      sound: 'default',
      priority: 'high',
    }));

    // One failed chunk must not cost everyone after it their alert.
    const res = await postToExpo(messages);
    if (!res) {
      failed.push(...chunk);
      continue;
    }

    try {
      const payload = (await res.json()) as { data?: ExpoTicket[] };
      const tickets = payload.data ?? [];
      tickets.forEach((ticket, idx) => {
        const token = chunk[idx];
        if (!token) return;
        if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
          unregistered.push(token);
        } else if (ticket.status === 'ok' && ticket.id) {
          receipts.push({ id: ticket.id, token });
        }
      });
    } catch {
      // Non-JSON response — nothing to prune or track from this chunk.
    }
  }

  return { unregistered, receipts, failed };
}

/**
 * Polls Expo for the receipts parked by previous sends and prunes tokens that
 * failed to deliver with `DeviceNotRegistered`. Receipts Expo hasn't resolved
 * yet are left in place for the next run; resolved ones are dropped. This is the
 * authoritative dead-token cleanup — send-time tickets rarely carry the error.
 */
async function processReceipts(kv: KVNamespace): Promise<void> {
  const batches = await listReceiptBatches(kv);
  const pending = batches.flatMap((b) => b.items);
  if (pending.length === 0) return;

  const toRevoke: string[] = [];
  const resolved = new Set<string>();

  // Expo accepts up to 1000 receipt ids per request.
  for (let i = 0; i < pending.length; i += 1000) {
    const batch = pending.slice(i, i + 1000);
    const receipts = await fetchExpoReceipts(batch.map((p) => p.id));
    for (const { id, token } of batch) {
      const receipt = receipts[id];
      if (!receipt) continue; // not resolved yet — keep for next poll
      resolved.add(id);
      if (receipt.status === 'error' && receipt.details?.error === 'DeviceNotRegistered') {
        toRevoke.push(token);
      }
    }
  }

  if (toRevoke.length > 0) await revokeTokens(kv, toRevoke);
  await Promise.all(batches.map((b) => settleReceiptBatch(kv, b, resolved)));
}

const SITE_URL = 'https://crspulse.com';
const BRAND_ACCENT = '#1A6DFF'; // matches the app's notification accent

interface EmailContent {
  subject: string;
  /** Small uppercase kicker above the heading, e.g. "EXPRESS ENTRY DRAW". */
  kicker: string;
  heading: string;
  /** Lead paragraph under the heading. */
  intro: string;
  /** Optional label/value detail rows, rendered as a table (used for draws). */
  rows?: { label: string; value: string }[];
  /** Call-to-action button label; the button always links to SITE_URL. */
  ctaLabel: string;
}

/** Escapes user/feed-derived strings before interpolating into HTML. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const FOOTER_TEXT =
  "You're receiving this because Email Alerts are on in CRS Pulse — turn them off in the app to unsubscribe. Estimates only; always verify with the official IRCC tools.";

function renderEmailHtml(c: EmailContent): string {
  const rows = (c.rows ?? [])
    .map(
      (r) =>
        `<tr><td style="padding:7px 0;color:#64748b;font-size:14px;">${esc(r.label)}</td>` +
        `<td style="padding:7px 0;color:#0f172a;font-size:14px;font-weight:600;text-align:right;">${esc(r.value)}</td></tr>`,
    )
    .join('');
  const table = rows
    ? `<table role="presentation" width="100%" style="border-collapse:collapse;margin:18px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;">${rows}</table>`
    : '';

  return `<!doctype html><html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" style="border-collapse:collapse;background:#f1f5f9;padding:24px 0;"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:480px;border-collapse:collapse;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
<tr><td style="background:${BRAND_ACCENT};padding:18px 24px;"><span style="color:#ffffff;font-size:18px;font-weight:800;letter-spacing:-0.3px;">CRS Pulse</span></td></tr>
<tr><td style="padding:24px;">
<div style="color:${BRAND_ACCENT};font-size:12px;font-weight:700;letter-spacing:0.8px;">${esc(c.kicker)}</div>
<h1 style="margin:6px 0 10px;color:#0f172a;font-size:20px;font-weight:800;">${esc(c.heading)}</h1>
<p style="margin:0;color:#475569;font-size:15px;line-height:22px;">${esc(c.intro)}</p>
${table}
<a href="${SITE_URL}" style="display:inline-block;margin-top:8px;background:${BRAND_ACCENT};color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:12px 22px;border-radius:8px;">${esc(c.ctaLabel)} &rarr;</a>
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e2e8f0;"><p style="margin:0;color:#94a3b8;font-size:12px;line-height:18px;">${FOOTER_TEXT}</p></td></tr>
</table></td></tr></table></body></html>`;
}

function renderEmailText(c: EmailContent): string {
  const lines = [c.heading, '', c.intro];
  for (const r of c.rows ?? []) lines.push(`${r.label}: ${r.value}`);
  lines.push('', `${c.ctaLabel}: ${SITE_URL}`, '', FOOTER_TEXT);
  return lines.join('\n');
}

async function sendEmailNotifications(kv: KVNamespace, env: Env, content: EmailContent): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return;
  const emails = await listEmails(kv);
  if (emails.length === 0) return;

  const html = renderEmailHtml(content);
  const text = renderEmailText(content); // plain-text fallback aids deliverability

  await Promise.allSettled(
    emails.map((to) =>
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject: content.subject, html, text }),
      }),
    ),
  );
}

export async function checkAndNotify(kv: KVNamespace, env?: Env): Promise<{
  notified: boolean;
  draw_number?: number;
  token_count?: number;
}> {
  // Fold any legacy single-array registry into per-token keys before reading.
  await migrateLegacyTokens(kv, isValidExpoToken);

  const latest = await fetchLatestDraw();
  if (!latest) return { notified: false };

  const lastSeenRaw = await kv.get(LAST_DRAW_KEY);
  const lastSeen = lastSeenRaw ? parseInt(lastSeenRaw, 10) : 0;

  // First run: record current draw without alerting existing users
  if (lastSeen === 0) {
    await kv.put(LAST_DRAW_KEY, String(latest.draw_number));
    return { notified: false, draw_number: latest.draw_number };
  }

  if (latest.draw_number <= lastSeen) {
    return { notified: false, draw_number: latest.draw_number };
  }

  await kv.put(LAST_DRAW_KEY, String(latest.draw_number));

  // Dispatch email FIRST, independent of push tokens — email subscribers must
  // never be skipped just because no device is push-registered (no-op when
  // RESEND_API_KEY is unset).
  if (env) {
    const rows = [
      { label: 'Category', value: latest.name || latest.category },
      { label: 'CRS cutoff', value: String(latest.cutoff) },
    ];
    if (latest.date) rows.push({ label: 'Date', value: latest.date });
    await sendEmailNotifications(kv, env, {
      subject: `New Express Entry Draw #${latest.draw_number} — CRS ${latest.cutoff}`,
      kicker: 'EXPRESS ENTRY DRAW',
      heading: `Draw #${latest.draw_number}`,
      intro: 'IRCC just published a new round of invitations. Here are the details:',
      rows,
      ctaLabel: 'View on CRS Pulse',
    });
  }

  const tokens = await listTokens(kv, wantsDraws);
  if (tokens.length === 0) {
    return { notified: true, draw_number: latest.draw_number, token_count: 0 };
  }

  const title = `New Express Entry Draw #${latest.draw_number}`;
  const body = `${latest.category} — Cutoff: ${latest.cutoff} points`;

  const { unregistered, receipts } = await sendExpoPush(tokens, title, body, {
    type: 'new_draw',
    draw_number: String(latest.draw_number),
    cutoff: String(latest.cutoff),
    category: latest.category,
  });

  if (unregistered.length > 0) {
    await revokeTokens(kv, unregistered);
  }
  // Park accepted tickets so a later poll can prune devices that fail delivery.
  if (receipts.length > 0) {
    await storeReceipts(kv, receipts);
  }

  // Delivery counts live nowhere else — receipts are pruned and tallies discarded,
  // so without this line "how many users got draw #N?" is unanswerable after the
  // fact. Queryable in the Cloudflare dashboard (observability is on).
  await logPush(env?.COMMUNITY_DB, {
    kind: 'new_draw',
    label: `Draw #${latest.draw_number}`,
    targeted: tokens.length,
    accepted: receipts.length,
    rejected: unregistered.length,
  });
  console.log(
    `draw_push draw=${latest.draw_number} sent=${tokens.length} ` +
      `unregistered=${unregistered.length} receipts=${receipts.length}`,
  );

  return { notified: true, draw_number: latest.draw_number, token_count: tokens.length };
}

/**
 * Notifies subscribers when IRCC's Express Entry processing-time estimates change,
 * by push AND email (each channel no-ops when it has no recipients / no config).
 *
 * It compares a key-sorted snapshot of id→months against the KV baseline; the
 * first run records the baseline silently so existing users aren't alerted on
 * rollout. The baseline is recorded regardless of which channels are configured
 * — otherwise enabling one later would fire a spurious "changed" alert.
 */
export async function checkProcessingTimes(
  kv: KVNamespace,
  env: Env,
): Promise<{ changed: boolean; token_count?: number }> {
  const current = await fetchProcessingTimesMonths();
  if (!current) return { changed: false };

  // An array replacer both whitelists and orders the keys, so the signature is
  // deterministic regardless of the order the mirror serialises them in.
  const signature = JSON.stringify(current, Object.keys(current).sort());
  const previous = await kv.get(PROCESSING_TIMES_KEY);

  // First run: record the baseline without alerting existing subscribers.
  if (previous === null) {
    await kv.put(PROCESSING_TIMES_KEY, signature);
    return { changed: false };
  }
  if (previous === signature) return { changed: false };

  await kv.put(PROCESSING_TIMES_KEY, signature);

  // Email first, independent of push tokens (no-ops when RESEND_API_KEY is unset).
  await sendEmailNotifications(kv, env, {
    subject: 'IRCC processing times updated',
    kicker: 'PROCESSING TIMES',
    heading: 'Processing times updated',
    intro:
      'IRCC has updated its Express Entry processing-time estimates. Open CRS Pulse to see the latest timelines for your application.',
    ctaLabel: 'See the latest times',
  });

  const tokens = await listTokens(kv, wantsTimes);
  if (tokens.length === 0) return { changed: true, token_count: 0 };

  const { unregistered, receipts } = await sendExpoPush(
    tokens,
    'IRCC processing times updated',
    'New Express Entry estimates are live — open CRS Pulse to see your timeline.',
    { type: 'processing_times' },
  );

  if (unregistered.length > 0) await revokeTokens(kv, unregistered);
  if (receipts.length > 0) await storeReceipts(kv, receipts);

  await logPush(env.COMMUNITY_DB, {
    kind: 'processing_times',
    label: 'Processing times',
    targeted: tokens.length,
    accepted: receipts.length,
    rejected: unregistered.length,
  });
  console.log(
    `processing_times_push sent=${tokens.length} ` +
      `unregistered=${unregistered.length} receipts=${receipts.length}`,
  );

  return { changed: true, token_count: tokens.length };
}

const AOR_MONTH_COOLDOWN_S = 24 * 3600;
const AOR_OWNER_COOLDOWN_S = 30 * 86400;
const AOR_QUIET_MS = 30 * 60_000;
const AOR_NEW_PREFIX = 'aor_new:';
const TIMELINE_NEW_PREFIX = 'timeline_new:';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type AorNew = { at: number; x?: string };

/**
 * Queues a first share for the hourly timeline digest and, when it has an AOR month, for the older
 * AOR-month digest. One key per share (race-free, like tokens), with the sharer's push token so they
 * aren't told about their own. A sharer counts once per 30 days, so share/stop/share can't inflate it.
 */
export async function queueNewTimeline(
  kv: KVNamespace,
  t: NewTimeline,
  exclude?: string | null,
  now = Date.now(),
): Promise<void> {
  const ownerKey = `aor_push:owner:${t.owner}`;
  if (await kv.get(ownerKey)) return;
  const metadata: AorNew = { at: now };
  if (exclude) metadata.x = exclude;
  const put = (key: string) => kv.put(key, '1', { metadata, expirationTtl: 7 * 86400 });
  await Promise.all([
    kv.put(ownerKey, '1', { expirationTtl: AOR_OWNER_COOLDOWN_S }),
    put(TIMELINE_NEW_PREFIX + t.id),
    ...(t.aorMonth ? [put(`${AOR_NEW_PREFIX}${t.aorMonth}:${t.id}`)] : []),
  ]);
}

type DigestRow = { id: string; program: string; aor_month: string | null };
const PROGRAM_NAMES: Record<string, string> = {
  cec: 'CEC', fsw: 'FSW', fst: 'FST', pnp_ee: 'PNP Express Entry', pnp: 'PNP', aip: 'AIP', other: 'Other program',
};
const monthName = (ym: string) => {
  const [y, m] = ym.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
};

/** "3 new timelines shared" / "CEC (AOR March 2026), PNP and 1 more". Never a display name: people type those. */
export function timelineDigestText(rows: Omit<DigestRow, 'id'>[]): { title: string; body: string } {
  const who = rows.slice(0, 2).map((r) =>
    (PROGRAM_NAMES[r.program] ?? PROGRAM_NAMES.other!) + (r.aor_month ? ` (AOR ${monthName(r.aor_month)})` : ''));
  if (rows.length === 1) return { title: 'New timeline shared', body: `${who[0]}. Tap to see it.` };
  const list = rows.length === 2 ? who.join(' and ') : `${who.join(', ')} and ${rows.length - 2} more`;
  return { title: `${rows.length} new timelines shared`, body: `${list}. Tap to see them.` };
}

/** The 15-minute cron runs the timeline digest on its first tick of each hour. */
export const isHourlyTick = (at: number) => new Date(at).getUTCMinutes() < 15;

const HOUR_MS = 3600_000;
/** No timeline digest from 22:00 to 08:00 on the device's clock; the 08:00 one covers the night. */
const QUIET_FROM_H = 22;
const QUIET_TO_H = 8;
/** Used if a device didn't send its UTC offset: Eastern time. */
const DEFAULT_UTC_OFFSET_MIN = -300;
/** KV lists can lag a write by about a minute, so a run leaves the newest shares to the next one. */
const DIGEST_LAG_MS = 2 * 60_000;
/** Longer than any night, so every device has had a share by the time it leaves the queue. */
const DIGEST_KEEP_MS = 24 * HOUR_MS;
const DIGEST_LAST_KEY = 'timeline_digest:last';

export function isAwake(at: number, utcOffsetMin = DEFAULT_UTC_OFFSET_MIN): boolean {
  const h = new Date(at + utcOffsetMin * 60_000).getUTCHours();
  return h >= QUIET_TO_H && h < QUIET_FROM_H;
}

/** The last run at or before `last` that this device was awake for: it has had everything up to then. */
function lastServed(last: number, utcOffsetMin?: number): number {
  let t = last;
  while (!isAwake(t, utcOffsetMin)) t -= HOUR_MS;
  return t;
}

/**
 * Hourly: one push to each device with the timeline alert on, covering every timeline first shared since
 * its last one. Nothing new means no push, and nothing is sent at night (see QUIET_FROM_H). Timelines
 * hidden or removed in the meantime are left out, and so is a sharer's own from their copy.
 */
export async function flushTimelineDigest(
  kv: KVNamespace,
  db: D1Database | undefined,
  now = Date.now(),
  send: (tokens: string[], title: string, body: string, data: Record<string, string>) => Promise<SendResult> = sendExpoPush,
): Promise<{ timelines: number; sent: number }> {
  const queued: { key: string; id: string; at: number; x?: string }[] = [];
  let cursor: string | undefined;
  do {
    const res = await kv.list<AorNew>({ prefix: TIMELINE_NEW_PREFIX, cursor });
    for (const k of res.keys) {
      queued.push({ key: k.name, id: k.name.slice(TIMELINE_NEW_PREFIX.length), at: k.metadata?.at ?? 0,
        ...(k.metadata?.x ? { x: k.metadata.x } : {}) });
    }
    cursor = res.list_complete ? undefined : res.cursor;
  } while (cursor);
  if (queued.length === 0 || !db) return { timelines: 0, sent: 0 };
  queued.sort((a, b) => b.at - a.at);

  // Read first: if D1 is down this throws with nothing marked as sent, and the next hour covers it.
  const visible = new Map<string, DigestRow>();
  for (let i = 0; i < queued.length; i += 50) {
    const ids = queued.slice(i, i + 50).map((q) => q.id);
    const { results } = await db
      .prepare(`SELECT id, program, aor_month FROM community_timelines WHERE hidden = 0 AND id IN (${ids.map(() => '?').join(',')})`)
      .bind(...ids).all<DigestRow>();
    for (const r of results) visible.set(r.id, r);
  }
  const last = Number(await kv.get(DIGEST_LAST_KEY)) || null;
  const devices = await listTokenPrefs(kv, wantsTimelines);
  // Marked before sending, so a failure part-way can't send the same digest twice.
  await kv.put(DIGEST_LAST_KEY, String(now));
  await Promise.all(queued.filter((q) => q.at < now - DIGEST_KEEP_MS).map((q) => kv.delete(q.key)));

  // Devices due the same timelines share one send.
  const groups = new Map<string, { to: string[]; items: typeof queued }>();
  for (const { token, prefs } of devices) {
    if (!isAwake(now, prefs?.z)) continue;
    const since = last === null ? -Infinity : lastServed(last, prefs?.z) - DIGEST_LAG_MS;
    const items = queued.filter((q) =>
      visible.has(q.id) && q.at > since && q.at <= now - DIGEST_LAG_MS && q.x !== token);
    if (items.length === 0) continue;
    const key = items.map((q) => q.id).join();
    const g = groups.get(key) ?? { to: [], items };
    g.to.push(token);
    groups.set(key, g);
  }

  const unregistered: string[] = [];
  const receipts: SendResult['receipts'] = [];
  const covered = new Set<string>();
  let sent = 0;
  for (const g of groups.values()) {
    const { title, body } = timelineDigestText(g.items.map((q) => visible.get(q.id)!));
    const r = await send(g.to, title, body, { type: 'community' });
    unregistered.push(...r.unregistered);
    receipts.push(...r.receipts);
    for (const q of g.items) covered.add(q.id);
    sent += g.to.length;
  }
  if (unregistered.length > 0) await revokeTokens(kv, unregistered);
  if (receipts.length > 0) await storeReceipts(kv, receipts);
  if (sent > 0) {
    await logPush(db, {
      kind: 'community',
      label: `${covered.size} new timeline${covered.size === 1 ? '' : 's'}`,
      targeted: sent, accepted: receipts.length, rejected: unregistered.length,
    });
    console.log(`timeline_push timelines=${covered.size} sent=${sent}`);
  }
  return { timelines: covered.size, sent };
}

const VIEW_MILESTONES = [10, 25, 50, 100, 200, 500, 1000, 2000];

/** The highest view milestone reached (then every 1,000 after 2,000); 0 below the first. */
export function viewMilestone(views: number): number {
  if (views >= 3000) return Math.floor(views / 1000) * 1000;
  return VIEW_MILESTONES.filter((m) => m <= views).pop() ?? 0;
}

/**
 * Hourly: tells owners who asked for it that their shared timeline reached a view milestone. Each is
 * sent once, only the highest when several were passed, and at night it waits for the morning.
 */
export async function flushViewMilestones(
  kv: KVNamespace,
  db: D1Database | undefined,
  now = Date.now(),
  send: (tokens: string[], title: string, body: string, data: Record<string, string>) => Promise<SendResult> = sendExpoPush,
): Promise<{ sent: number }> {
  if (!db) return { sent: 0 };
  const { results } = await db
    .prepare('SELECT id, views, views_notified, push_token FROM community_timelines WHERE push_token IS NOT NULL AND hidden = 0 AND views >= ? AND views > views_notified')
    .bind(VIEW_MILESTONES[0]!).all<{ id: string; views: number; views_notified: number; push_token: string }>();
  // Owners reaching the same milestone share one send: the text is the same.
  const groups = new Map<number, { id: string; before: number; token: string }[]>();
  for (const r of results) {
    const reached = viewMilestone(r.views);
    if (reached <= r.views_notified) continue;
    const device = await getTokenPrefs(kv, r.push_token);
    if (!device.exists) {
      // Alerts are off or the app is gone: forget the link. A later launch with alerts on restores it.
      await db.prepare('UPDATE community_timelines SET push_token = NULL WHERE id = ? AND push_token = ?').bind(r.id, r.push_token).run();
      continue;
    }
    if (device.prefs?.v !== 1 || !isAwake(now, device.prefs.z)) continue;
    // Marked before sending, so a failure part-way can't send the same one twice.
    await db.prepare('UPDATE community_timelines SET views_notified = ? WHERE id = ?').bind(reached, r.id).run();
    groups.set(reached, [...(groups.get(reached) ?? []), { id: r.id, before: r.views_notified, token: r.push_token }]);
  }

  let sent = 0;
  for (const [reached, owners] of groups) {
    const tokens = owners.map((o) => o.token);
    const n = reached.toLocaleString('en-CA');
    const r = await send(tokens, `${n} people saw your timeline 🎉`, 'Tap to see where you stand.', { type: 'community_views' });
    if (r.unregistered.length > 0) await revokeTokens(kv, r.unregistered);
    if (r.receipts.length > 0) await storeReceipts(kv, r.receipts);
    // Expo never took these: undo the mark, so the next hour tries again.
    for (const o of owners.filter((x) => r.failed?.includes(x.token))) {
      await db.prepare('UPDATE community_timelines SET views_notified = ? WHERE id = ?').bind(o.before, o.id).run();
    }
    await logPush(db, { kind: 'community', label: `Reached ${n} views`, targeted: tokens.length, accepted: r.receipts.length, rejected: r.unregistered.length });
    sent += tokens.length - (r.failed?.length ?? 0);
  }
  return { sent };
}

/** "3 people with AOR in March 2026 shared…" text for a digest of `n` shares. */
export function aorDigestText(aorMonth: string, n: number): { title: string; body: string } {
  const month = monthName(aorMonth);
  return n === 1
    ? { title: 'New timeline from your AOR month', body: `Someone with AOR in ${month} shared their timeline. See how they're doing.` }
    : { title: `${n} new timelines from your AOR month`, body: `${n} people with AOR in ${month} shared their timelines. See how they're doing.` };
}

/**
 * For builds that still register an AOR month (up to 1.0.21).
 * Cron: sends one push per AOR month for everything queued since the last one,
 * once no share has come in for 30 minutes (so 20 timelines added in one night
 * become one "20 new timelines" push) and at most once per month every 24 hours.
 * Shares that arrive inside the 24 hours wait and go out in the next digest.
 */
export async function flushAorDigests(
  kv: KVNamespace,
  now = Date.now(),
  send: (tokens: string[], title: string, body: string, data: Record<string, string>) => Promise<SendResult> = sendExpoPush,
  db?: D1Database,
): Promise<{ month: string; shares: number; sent: number }[]> {
  const byMonth = new Map<string, { keys: string[]; last: number; exclude: Set<string> }>();
  let cursor: string | undefined;
  do {
    const res = await kv.list<AorNew>({ prefix: AOR_NEW_PREFIX, cursor });
    for (const k of res.keys) {
      const month = k.name.slice(AOR_NEW_PREFIX.length, AOR_NEW_PREFIX.length + 7);
      const g = byMonth.get(month) ?? { keys: [], last: 0, exclude: new Set<string>() };
      g.keys.push(k.name);
      g.last = Math.max(g.last, k.metadata?.at ?? 0);
      if (k.metadata?.x) g.exclude.add(k.metadata.x);
      byMonth.set(month, g);
    }
    cursor = res.list_complete ? undefined : res.cursor;
  } while (cursor);

  const done: { month: string; shares: number; sent: number }[] = [];
  for (const [month, g] of byMonth) {
    if (now - g.last < AOR_QUIET_MS) continue;
    const monthKey = `aor_push:month:${month}`;
    if (await kv.get(monthKey)) continue;
    await kv.put(monthKey, '1', { expirationTtl: AOR_MONTH_COOLDOWN_S });
    await Promise.all(g.keys.map((k) => kv.delete(k)));
    const tokens = (await listTokens(kv, wantsAor(month))).filter((t) => !g.exclude.has(t));
    if (tokens.length > 0) {
      const { title, body } = aorDigestText(month, g.keys.length);
      const { unregistered, receipts } = await send(tokens, title, body, { type: 'community', aor_month: month });
      if (unregistered.length > 0) await revokeTokens(kv, unregistered);
      if (receipts.length > 0) await storeReceipts(kv, receipts);
      await logPush(db, {
        kind: 'community',
        label: `AOR ${month}`,
        targeted: tokens.length,
        accepted: receipts.length,
        rejected: unregistered.length,
      });
    }
    console.log(`aor_push month=${month} shares=${g.keys.length} sent=${tokens.length}`);
    done.push({ month, shares: g.keys.length, sent: tokens.length });
  }
  return done;
}

const STALE_KEY = 'mirror_stale_alerted';
const STALE_DAYS = 30;

/**
 * True when a date (YYYY-MM-DD or ISO timestamp) is older than `maxAgeDays`. Empty or
 * unparseable dates return false — a broken fetch is already caught by the mirror
 * workflow's red-on-failure gate, so this only alarms on data we can confidently
 * call stale. Pure — unit tested.
 */
export function isStale(dateStr: string, nowMs: number, maxAgeDays: number): boolean {
  const t = Date.parse(dateStr);
  if (Number.isNaN(t)) return false;
  return nowMs - t > maxAgeDays * 86_400_000;
}

/**
 * Independent heartbeat. The worker runs on Cloudflare cron regardless of whether
 * the GitHub Actions mirror is still running, so a silently-stuck mirror (the
 * Action disabled after repo inactivity, or broken in a new way) is caught here
 * even when CI is green. Emails ALERT_EMAIL once per staleness episode and resets
 * when the mirror recovers, so it never spams every 15 minutes.
 */
async function checkMirrorFreshness(kv: KVNamespace, env: Env): Promise<void> {
  const latest = await fetchLatestDraw();
  if (!latest?.date) return; // can't assess freshness; fetch failures caught elsewhere

  const stale = isStale(latest.date, Date.now(), STALE_DAYS);
  const alerted = await kv.get(STALE_KEY);

  if (!stale) {
    if (alerted) await kv.delete(STALE_KEY); // recovered — re-arm for next time
    return;
  }
  if (alerted) return; // already alerted this episode
  if (!env.ALERT_EMAIL || !env.RESEND_API_KEY || !env.EMAIL_FROM) return; // alerting not configured

  const ageDays = Math.floor((Date.now() - Date.parse(latest.date)) / 86_400_000);
  const line =
    `The CRS Pulse draw mirror's latest draw is #${latest.draw_number} (${latest.date}), ` +
    `${ageDays} days old. The "IRCC draw mirror" GitHub Action may have stopped or broken — ` +
    `no new-draw push notifications will be sent until it is fixed.`;
  const sent = await sendOpsAlert(env, `⚠️ CRS Pulse: draw mirror is stale (${ageDays}d)`, line);
  if (sent) await kv.put(STALE_KEY, latest.date); // mark only after an alert actually went out
}

/** Ops email to ALERT_EMAIL. Returns false (and sends nothing) when alerting is unconfigured. */
async function sendOpsAlert(env: Env, subject: string, line: string): Promise<boolean> {
  if (!env.ALERT_EMAIL || !env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [env.ALERT_EMAIL],
      subject,
      text: line,
      html: `<p>${esc(line)}</p>`,
    }),
  });
  return res.ok;
}

const RUNS_STALE_KEY = 'mirror_runs_stale_alerted';
const RUNS_PENDING_KEY = 'mirror_runs_stale_pending';
const RUNS_STALE_HOURS = 6;
/**
 * A stale reading must survive a second, later tick before it emails. Cron ticks
 * are 15 minutes apart, so any gap under that but comfortably above zero works.
 */
const RUNS_CONFIRM_MS = 10 * 60_000;

type RunSummary = { updated_at?: string; conclusion?: string | null; status?: string };

/**
 * A page of the mirror workflow's most recent runs, newest first — or null when
 * GitHub is unreachable (the next tick retries rather than guessing).
 *
 * Every response the heartbeat has ever acted on wrongly was a *stale* one: a
 * cache somewhere between the worker and GitHub replayed an old listing whose
 * newest success was days back, while every real run was green (2026-08-17 and
 * again through 2026-09). `cache: 'no-store'` alone did not stop it, because
 * GitHub serves this endpoint `public, max-age=60, s-maxage=60` and we only
 * control our own end. A unique query param per call cannot be answered from
 * anyone's cache, whoever is holding it.
 *
 * Unfiltered on purpose: reading the runs themselves also tells us whether the
 * mirror is failing or not running at all, which the alert now says out loud.
 */
async function fetchMirrorRuns(env: Env): Promise<RunSummary[] | null> {
  // 30 runs spans ~7.5h at the 15-minute cadence — wider than RUNS_STALE_HOURS,
  // so a page with no success in it is itself evidence of an outage.
  const url =
    'https://api.github.com/repos/BalwinderCa/crs-pulse/actions/workflows/ircc-mirror.yml/runs' +
    `?per_page=30&_cb=${Date.now()}`;
  try {
    // The compatibility flag enables this standard option at runtime; the
    // package's baseline Worker RequestInit type predates that flag.
    const requestInit: RequestInit & { cache: 'no-store' } = {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'crs-pulse-push',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    };
    const res = await fetch(url, requestInit);
    if (!res.ok) return null; // GitHub API blip — the next tick retries
    const body = (await res.json()) as { workflow_runs?: RunSummary[] };
    return body.workflow_runs ?? null;
  } catch {
    return null;
  }
}

/**
 * When the mirror workflow last *succeeded*, from a page of recent runs. With no
 * success on the page the true answer is older than the page, so the oldest run
 * on it is returned as a lower bound on the age — understating an outage rather
 * than inventing one. Pure — unit tested.
 */
export function lastSuccessFrom(runs: RunSummary[]): string | null {
  const stamped = runs.filter((r) => r.updated_at);
  if (stamped.length === 0) return null;
  const success = stamped.find((r) => r.conclusion === 'success');
  return (success ?? stamped[stamped.length - 1]!).updated_at!;
}

/**
 * checkMirrorFreshness only trips after 30 days, because draws are ~2 weeks apart
 * and quiet stretches are normal — so a mirror that dies today hides for a month.
 * This is the fast signal: ask GitHub when the mirror workflow last succeeded and
 * alert within hours. One email per outage, re-armed on recovery.
 *
 * A single stale-looking reading is never enough to email: it is recorded and must
 * still look stale on a later tick. That is what stops a cached GitHub response
 * from mailing out a mirror outage that never happened.
 */
export async function checkMirrorRuns(kv: KVNamespace, env: Env): Promise<void> {
  if (!env.GITHUB_DISPATCH_TOKEN) return;

  const runs = await fetchMirrorRuns(env);
  if (!runs) return;
  const lastSuccess = lastSuccessFrom(runs);
  if (!lastSuccess) return;

  const stale = isStale(lastSuccess, Date.now(), RUNS_STALE_HOURS / 24);
  const alerted = await kv.get(RUNS_STALE_KEY);

  if (!stale) {
    if (alerted) await kv.delete(RUNS_STALE_KEY); // recovered — re-arm
    await kv.delete(RUNS_PENDING_KEY); // healthy reading clears any unconfirmed suspicion
    return;
  }
  if (alerted) return; // already alerted this outage

  // First stale reading: record it and wait for the next tick to agree.
  const pending = await kv.get(RUNS_PENDING_KEY);
  const pendingAt = pending ? Date.parse(pending) : NaN;
  if (Number.isNaN(pendingAt)) {
    await kv.put(RUNS_PENDING_KEY, new Date().toISOString());
    return;
  }
  if (Date.now() - pendingAt < RUNS_CONFIRM_MS) return; // same tick's retry — not a confirmation

  const ageHours = Math.floor((Date.now() - Date.parse(lastSuccess)) / 3_600_000);
  const newest = runs[0];
  const newestAgeHours = newest?.updated_at
    ? Math.floor((Date.now() - Date.parse(newest.updated_at)) / 3_600_000)
    : null;
  const detail =
    newestAgeHours === null
      ? ''
      : ` The most recent run of any kind finished ${newestAgeHours}h ago (${
          newest?.conclusion ?? newest?.status ?? 'unknown'
        }).`;
  const line =
    `The "IRCC draw mirror" GitHub Action last succeeded ${ageHours}h ago (${lastSuccess}).` +
    `${detail} The worker keeps dispatching it every 15 minutes, so this means GitHub Actions ` +
    `is failing or the workflow is broken — a new draw would go unnoticed until it recovers.`;
  const sent = await sendOpsAlert(env, `⚠️ CRS Pulse: draw mirror hasn't run in ${ageHours}h`, line);
  if (sent) {
    await kv.put(RUNS_STALE_KEY, lastSuccess);
    await kv.delete(RUNS_PENDING_KEY);
  }
}

/**
 * Each token's platform lives in its KV value, so the iOS/Android split costs one
 * read per token. Workers cap KV operations per invocation at 1,000, so past this
 * size /stats reports the total alone rather than failing outright.
 */
const STATS_PLATFORM_LOOKUP_MAX = 800;

export interface PushStats {
  tokens: { total: number; ios: number | null; android: number | null; unknown: number | null };
  /**
   * Devices with each alert turned on. `times_now` / `aor_now` are the ones that can actually
   * receive it today: processing-time and AOR-month alerts need Pro (or the free first week).
   */
  subscribers: { draws: number; times: number; times_now: number; aor: number; aor_now: number; timelines: number; views: number };
  emails: number;
  pending_receipts: number;
  last_draw_number: number | null;
}

/**
 * Registry counts for GET /stats — the only way to see how many devices get
 * pushes without opening the Cloudflare dashboard. Counts only; no token or
 * email is ever returned.
 */
export async function collectStats(kv: KVNamespace): Promise<PushStats> {
  // One KV list pass counts every alert type: the prefs live in each token key's metadata.
  const subscribers = { draws: 0, times: 0, times_now: 0, aor: 0, aor_now: 0, timelines: 0, views: 0 };
  const countPrefs = async () => {
    const now = Date.now();
    await listTokens(kv, (p) => {
      if (wantsDraws(p)) subscribers.draws++;
      if (p?.t !== 0) {
        subscribers.times++;
        if (proOk(p, now)) subscribers.times_now++;
      }
      if (wantsTimelines(p)) subscribers.timelines++;
      if (p?.v === 1) subscribers.views++;
      if (p?.a) {
        subscribers.aor++;
        if (proOk(p, now)) subscribers.aor_now++;
      }
      return false;
    });
  };
  await countPrefs();
  const [tokens, emails, receipts, lastDrawRaw] = await Promise.all([
    listTokens(kv),
    listEmails(kv),
    listReceipts(kv),
    kv.get(LAST_DRAW_KEY),
  ]);

  let split: { ios: number | null; android: number | null; unknown: number | null } = {
    ios: null,
    android: null,
    unknown: null,
  };
  if (tokens.length <= STATS_PLATFORM_LOOKUP_MAX) {
    const counts = { ios: 0, android: 0, unknown: 0 };
    for (let i = 0; i < tokens.length; i += 50) {
      const platforms = await Promise.all(
        tokens.slice(i, i + 50).map((t) => kv.get(TOKEN_PREFIX + t)),
      );
      for (const p of platforms) {
        if (p === 'ios' || p === 'android') counts[p]++;
        else counts.unknown++;
      }
    }
    split = counts;
  }

  const lastDraw = lastDrawRaw ? parseInt(lastDrawRaw, 10) : NaN;
  return {
    tokens: { total: tokens.length, ...split },
    subscribers,
    emails: emails.length,
    pending_receipts: receipts.length,
    last_draw_number: Number.isNaN(lastDraw) ? null : lastDraw,
  };
}

/**
 * GitHub honours `schedule:` on a best-effort basis: the mirror's 15-minute cron
 * actually fires ~10x/day (median gap ~2h), so a draw can go unnoticed for hours
 * — that is how draw #433 (2026-08-06) was missed. Cloudflare's cron is reliable,
 * so we dispatch the mirror ourselves every tick and let GitHub's schedule stay on
 * only as a backstop. The run takes ~20s, so this tick's push reads the *previous*
 * tick's commit — good enough at 15-minute resolution.
 */
async function kickMirror(env: Env): Promise<void> {
  if (!env.GITHUB_DISPATCH_TOKEN) return;
  try {
    await fetch(
      'https://api.github.com/repos/BalwinderCa/crs-pulse/actions/workflows/ircc-mirror.yml/dispatches',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'crs-pulse-push',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main' }),
      },
    );
  } catch {
    // ponytail: best-effort — a dispatch failure must never block the push path.
  }
}

const RC_ID_RE = /^[A-Za-z0-9$:._-]{1,100}$/;

/**
 * When this RevenueCat user's Pro entitlement ends (ms), or undefined if they
 * don't have it (or RevenueCat isn't set up / didn't answer). A lifetime unlock
 * has no end date, so it's stored as far in the future.
 */
export async function proUntil(env: Pick<Env, 'REVENUECAT_SECRET'>, id: unknown, now = Date.now(),
  fetcher: typeof fetch = fetch): Promise<number | undefined> {
  if (!env.REVENUECAT_SECRET || typeof id !== 'string' || !RC_ID_RE.test(id)) return undefined;
  try {
    const res = await fetcher(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${env.REVENUECAT_SECRET}`, Accept: 'application/json' },
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { subscriber?: { entitlements?: Record<string, { expires_date?: string | null }> } };
    const pro = data.subscriber?.entitlements?.pro;
    if (!pro) return undefined;
    if (pro.expires_date == null) return 8_640_000_000_000_000; // lifetime
    const until = Date.parse(pro.expires_date);
    return Number.isFinite(until) && until > now ? until : undefined;
  } catch {
    return undefined;
  }
}

/** `{ draws, times, timelines, views, utcOffset }` from the app (`aorMonth` instead of `timelines` up to 1.0.21); absent = legacy, all-but-AOR on. */
export function parsePushPrefs(raw: unknown): PushPrefs | undefined | 'invalid' {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== 'object') return 'invalid';
  const { draws, times, aorMonth, timelines, views, utcOffset } = raw as Record<string, unknown>;
  if (typeof draws !== 'boolean' || typeof times !== 'boolean') return 'invalid';
  if (timelines !== undefined && typeof timelines !== 'boolean') return 'invalid';
  if (views !== undefined && typeof views !== 'boolean') return 'invalid';
  if (utcOffset !== undefined && (!Number.isInteger(utcOffset) || Math.abs(utcOffset as number) > 14 * 60)) return 'invalid';
  if (aorMonth != null && (typeof aorMonth !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(aorMonth))) return 'invalid';
  const prefs: PushPrefs = { d: draws ? 1 : 0, t: times ? 1 : 0 };
  if (aorMonth) prefs.a = aorMonth as string;
  if (timelines) prefs.c = 1;
  if (views) prefs.v = 1;
  if ((timelines || views) && utcOffset !== undefined) prefs.z = utcOffset as number;
  return prefs;
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') return corsPreflight();

    const url = new URL(request.url);

    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ status: 'ok', service: 'crs-pulse-push' });
    }

    if (url.pathname === '/register' && request.method === 'POST') {
      if (!env.PUSH_API_SECRET) {
        return json({ message: 'Service unavailable' }, 503);
      }
      if (!isAuthorized(request, env.PUSH_API_SECRET)) {
        return json({ message: 'Unauthorized' }, 401);
      }

      let body: { token?: string; platform?: string; prefs?: unknown; proGate?: unknown; proUserId?: unknown };
      try {
        body = (await request.json()) as { token?: string; platform?: string; prefs?: unknown; proGate?: unknown; proUserId?: unknown };
      } catch {
        return json({ message: 'Invalid JSON body' }, 400);
      }

      if (await isRateLimited(env, request, 'register', body.token)) {
        return json({ message: 'Too many requests' }, 429);
      }

      if (!body.token || !body.platform) {
        return json({ message: 'token and platform are required' }, 422);
      }
      if (body.platform !== 'ios' && body.platform !== 'android') {
        return json({ message: 'platform must be ios or android' }, 422);
      }
      if (!isValidExpoToken(body.token)) {
        return json({ message: 'Invalid Expo push token format' }, 422);
      }
      const prefs = parsePushPrefs(body.prefs);
      if (prefs === 'invalid') return json({ message: 'Invalid prefs' }, 422);

      // The client re-registers on every launch; skip the Expo probe (and its
      // silent validation push) when the token is already in the registry.
      let alreadyRegistered = false;
      let storedPlatform: string | undefined;
      let stored: PushPrefs | undefined;
      try {
        const existing = await getTokenPrefs(env.TOKENS_KV, body.token);
        alreadyRegistered = existing.exists;
        storedPlatform = existing.platform;
        stored = existing.prefs;
      } catch {
        // KV read failed — fall through and validate as if new.
      }
      // Only builds that can sell Pro send proGate; older ones are never limited.
      if (prefs && body.proGate === 1) {
        // The trial clock starts once and survives re-registers; Pro is re-checked every launch.
        // A day later than now: the app's free week starts the day after install.
        prefs.g = stored?.g ?? Date.now() + 86_400_000;
        // A failed lookup keeps a paid-until time that hasn't passed.
        const until = (await proUntil(env, body.proUserId))
          ?? (stored?.x && stored.x > Date.now() ? stored.x : undefined);
        if (until) prefs.x = until;
      }

      // Reject tokens Expo synchronously flags as invalid (fails open on Expo
      // outages so a real device is never blocked).
      if (!alreadyRegistered && !(await validateTokenWithExpo(body.token))) {
        return json({ message: 'Push token rejected by Expo' }, 422);
      }

      // Nothing changed since the last launch: skip the write (free KV plan:
      // 1,000 writes a day, and every launch registers). A KV read can lag a
      // delete by ~60 s, so after a recent revoke (notifications turned off and
      // straight back on) always write.
      if (alreadyRegistered && storedPlatform === body.platform && samePrefs(stored, prefs)) {
        const recentlyRevoked = await env.TOKENS_KV.get(REVOKED_PREFIX + body.token).catch(() => '1');
        if (recentlyRevoked === null) return json({ message: 'Push token registered.' });
      }

      try {
        await registerToken(env.TOKENS_KV, body.token, body.platform, prefs);
      } catch {
        return json({ message: 'Token registry unavailable' }, 503);
      }
      return json({ message: 'Push token registered.' });
    }

    if (url.pathname === '/revoke' && request.method === 'DELETE') {
      if (!env.PUSH_API_SECRET) {
        return json({ message: 'Service unavailable' }, 503);
      }
      if (!isAuthorized(request, env.PUSH_API_SECRET)) {
        return json({ message: 'Unauthorized' }, 401);
      }

      let body: { token?: string };
      try {
        body = (await request.json()) as { token?: string };
      } catch {
        return json({ message: 'Invalid JSON body' }, 400);
      }

      if (await isRateLimited(env, request, 'revoke', body.token)) {
        return json({ message: 'Too many requests' }, 429);
      }

      if (!body.token) return json({ message: 'token is required' }, 422);
      if (!isValidExpoToken(body.token)) {
        return json({ message: 'Invalid Expo push token format' }, 422);
      }

      await revokeToken(env.TOKENS_KV, body.token);
      // Alerts are off on this phone, so forget which shared timeline is its.
      await env.COMMUNITY_DB?.prepare('UPDATE community_timelines SET push_token = NULL WHERE push_token = ?').bind(body.token).run()
        .catch((e) => console.log(`unlink_error ${String(e)}`));
      return json({ message: 'Push token revoked.' });
    }

    if (url.pathname === '/register-email' && request.method === 'POST') {
      if (!env.PUSH_API_SECRET) return json({ message: 'Service unavailable' }, 503);
      if (!isAuthorized(request, env.PUSH_API_SECRET)) return json({ message: 'Unauthorized' }, 401);
      if (await isRateLimited(env, request, 'register-email')) {
        return json({ message: 'Too many requests' }, 429);
      }

      let body: { email?: string };
      try { body = (await request.json()) as { email?: string }; }
      catch { return json({ message: 'Invalid JSON body' }, 400); }

      const email = (body.email ?? '').trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
        return json({ message: 'Invalid email address' }, 422);
      }

      await registerEmail(env.TOKENS_KV, email);
      return json({ message: 'Email registered.' });
    }

    if (url.pathname === '/revoke-email' && request.method === 'DELETE') {
      if (!env.PUSH_API_SECRET) return json({ message: 'Service unavailable' }, 503);
      if (!isAuthorized(request, env.PUSH_API_SECRET)) return json({ message: 'Unauthorized' }, 401);
      if (await isRateLimited(env, request, 'revoke-email')) {
        return json({ message: 'Too many requests' }, 429);
      }

      let body: { email?: string };
      try { body = (await request.json()) as { email?: string }; }
      catch { return json({ message: 'Invalid JSON body' }, 400); }

      const email = (body.email ?? '').trim().toLowerCase();
      if (!email) return json({ message: 'email is required' }, 422);

      await revokeEmail(env.TOKENS_KV, email);
      return json({ message: 'Email revoked.' });
    }

    // Ops-only. Gated on SYNC_SECRET, not PUSH_API_SECRET: the push key ships
    // inside every app binary, so anyone could extract it and read these counts.
    if (url.pathname === '/stats' && request.method === 'GET') {
      if (!env.SYNC_SECRET) {
        return json({ message: 'SYNC_SECRET not configured' }, 503);
      }
      if (!isAuthorized(request, env.SYNC_SECRET)) {
        return json({ message: 'Unauthorized' }, 401);
      }
      return json(await collectStats(env.TOKENS_KV));
    }

    // Push send history for the dashboard's Worker page (SYNC_SECRET, counts only).
    if (url.pathname === '/admin/push-log' && request.method === 'GET') {
      if (!env.SYNC_SECRET) return json({ message: 'SYNC_SECRET not configured' }, 503);
      if (!isAuthorized(request, env.SYNC_SECRET)) return json({ message: 'Unauthorized' }, 401);
      if (!env.COMMUNITY_DB) return json({ message: 'Database not configured' }, 503);
      const since = Number(url.searchParams.get('since')) || Date.now() - 400 * 86_400_000;
      try {
        return json({ rows: await listPushLog(env.COMMUNITY_DB, since) });
      } catch (e) {
        // The migration hasn't been applied yet: nothing has been logged.
        return json({ rows: [], note: String(e) });
      }
    }

    if (url.pathname === '/sync' && request.method === 'POST') {
      if (!env.SYNC_SECRET) {
        return json({ message: 'SYNC_SECRET not configured' }, 503);
      }
      if (!isAuthorized(request, env.SYNC_SECRET)) {
        return json({ message: 'Unauthorized' }, 401);
      }
      // Resolve any outstanding delivery receipts, then check for a new draw
      // and a processing-times change.
      await processReceipts(env.TOKENS_KV);
      const result = await checkAndNotify(env.TOKENS_KV, env);
      const proc = await checkProcessingTimes(env.TOKENS_KV, env);
      return json({ ...result, processing_times_changed: proc.changed });
    }

    const community = await handleCommunity(
      request, url, env.COMMUNITY_DB,
      !!env.PUSH_API_SECRET && isAuthorized(request, env.PUSH_API_SECRET),
      (owner) => isRateLimited(env, request, 'community', owner),
      // No email per report: the dashboard sidebar counts timelines with open reports.
      undefined,
      (t) => background(ctx, queueNewTimeline(env.TOKENS_KV, t, request.headers.get('X-Push-Token'))),
    );
    if (community) return community;

    // Ops CRUD for admin.crspulse.com: SYNC_SECRET, never the key shipped in the app.
    const communityAdmin = await handleCommunityAdmin(
      request, url, env.COMMUNITY_DB, !!env.SYNC_SECRET && isAuthorized(request, env.SYNC_SECRET),
      (t) => background(ctx, queueNewTimeline(env.TOKENS_KV, t)),
    );
    if (communityAdmin) return communityAdmin;

    return json({ message: 'Not found' }, 404);
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    // Prune devices that failed delivery on the previous draw, then notify on a
    // new draw and on any IRCC processing-times change.
    await kickMirror(env);
    await processReceipts(env.TOKENS_KV);
    await checkAndNotify(env.TOKENS_KV, env);
    await checkProcessingTimes(env.TOKENS_KV, env);
    await flushAorDigests(env.TOKENS_KV, Date.now(), undefined, env.COMMUNITY_DB).catch((e) => console.log(`aor_digest_error ${String(e)}`));
    if (isHourlyTick(event.scheduledTime)) {
      await flushTimelineDigest(env.TOKENS_KV, env.COMMUNITY_DB, event.scheduledTime).catch((e) => console.log(`timeline_digest_error ${String(e)}`));
      await flushViewMilestones(env.TOKENS_KV, env.COMMUNITY_DB, event.scheduledTime).catch((e) => console.log(`view_milestone_error ${String(e)}`));
    }
    await checkMirrorFreshness(env.TOKENS_KV, env);
    await checkMirrorRuns(env.TOKENS_KV, env);
  },
};
