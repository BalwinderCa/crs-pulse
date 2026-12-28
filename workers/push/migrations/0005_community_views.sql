-- How many devices have opened this timeline. The app remembers which ones it has already
-- counted and sends each once, so nothing about who looked is ever stored.
ALTER TABLE community_timelines ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
