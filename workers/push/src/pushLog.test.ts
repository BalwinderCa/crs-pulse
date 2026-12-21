import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { listPushLog, logPush } from './pushLog.ts';

function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0004_push_log.sql', import.meta.url), 'utf8'));
  const prepare = (sql: string) => {
    let args: unknown[] = [];
    const stmt = {
      bind: (...a: unknown[]) => { args = a; return stmt; },
      all: async () => ({ results: db.prepare(sql).all(...(args as never[])) }),
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...(args as never[])).changes) } }),
    };
    return stmt;
  };
  return { prepare } as unknown as D1Database;
}

test('logs sends and lists them oldest first from a start time', async () => {
  const db = makeDb();
  await logPush(db, { kind: 'new_draw', label: 'Draw #461', targeted: 380, accepted: 378, rejected: 2 }, 1000);
  await logPush(db, { kind: 'community', label: 'AOR 2026-11', targeted: 40, accepted: 40, rejected: 0 }, 3000);
  await logPush(db, { kind: 'processing_times', label: 'Processing times', targeted: 300, accepted: 299, rejected: 1 }, 2000);
  const all = await listPushLog(db, 0);
  assert.deepEqual(all.map((r) => r.label), ['Draw #461', 'Processing times', 'AOR 2026-11']);
  assert.equal(all[0]!.targeted, 380);
  assert.equal((await listPushLog(db, 2500)).length, 1);
});

test('no database, or a failing one, never throws', async () => {
  await logPush(undefined, { kind: 'new_draw', label: 'x', targeted: 1, accepted: 1, rejected: 0 });
  const broken = { prepare: () => { throw new Error('no such table'); } } as unknown as D1Database;
  await logPush(broken, { kind: 'new_draw', label: 'x', targeted: 1, accepted: 1, rejected: 0 });
});
