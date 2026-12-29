-- "Your timeline reached 100 views" alerts. push_token is set only while the owner shares AND has
-- that alert on (each PUT /community/me sets or clears it) and never leaves the worker.
ALTER TABLE community_timelines ADD COLUMN push_token TEXT;
-- The highest view milestone already sent, so each is sent once.
ALTER TABLE community_timelines ADD COLUMN views_notified INTEGER NOT NULL DEFAULT 0;
