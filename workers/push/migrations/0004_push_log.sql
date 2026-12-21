-- One row per push send (a new draw, a processing-times change, an AOR-month digest), so the
-- dashboard can say how many notifications went out today, yesterday and so on. Counts only:
-- no token, no device and no user id is ever stored here.
CREATE TABLE IF NOT EXISTS push_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,          -- when the send ran (ms since epoch)
  kind TEXT NOT NULL,           -- new_draw | processing_times | community
  label TEXT NOT NULL,          -- e.g. "Draw #461", "AOR 2026-11"
  targeted INTEGER NOT NULL,    -- devices we tried to reach
  accepted INTEGER NOT NULL,    -- messages Expo accepted for delivery
  rejected INTEGER NOT NULL     -- devices Expo rejected at send time (DeviceNotRegistered)
);
CREATE INDEX IF NOT EXISTS push_log_at ON push_log (at);
