/// <reference types="@cloudflare/workers-types" />

/**
 * Push send history in D1, so "how many notifications did we send today?" has an answer.
 * Counts only; a log failure must never stop or fail a send.
 */
export type PushKind = 'new_draw' | 'processing_times' | 'community';

export interface PushLogRow {
  at: number;
  kind: PushKind;
  label: string;
  targeted: number;
  accepted: number;
  rejected: number;
}

export async function logPush(
  db: D1Database | undefined,
  row: Omit<PushLogRow, 'at'>,
  now = Date.now(),
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare('INSERT INTO push_log (at, kind, label, targeted, accepted, rejected) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(now, row.kind, row.label.slice(0, 60), row.targeted, row.accepted, row.rejected)
      .run();
  } catch (e) {
    console.log(`push_log_error ${String(e)}`);
  }
}

/** Sends since `sinceMs`, oldest first. Sends are rare (a handful a week), so this stays small. */
export async function listPushLog(db: D1Database, sinceMs: number, limit = 3000): Promise<PushLogRow[]> {
  const { results } = await db
    .prepare('SELECT at, kind, label, targeted, accepted, rejected FROM push_log WHERE at >= ? ORDER BY at ASC LIMIT ?')
    .bind(Math.max(0, Math.floor(sinceMs)), limit)
    .all<PushLogRow>();
  return results;
}
