-- Team-ups: two buddies each keep their own goal, and build a shared streak on days they both do it.
-- a = who sent the invite, b = whose goal they teamed up on. length = challenge days (NULL = no end).
CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  a_user TEXT NOT NULL,
  a_goal TEXT NOT NULL,
  b_user TEXT NOT NULL,
  b_goal TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | active | done | failed | ended | declined
  length INTEGER,
  days INTEGER NOT NULL DEFAULT 127,
  streak INTEGER NOT NULL DEFAULT 0,
  best INTEGER NOT NULL DEFAULT 0,
  last_day TEXT,
  a_day TEXT,
  b_day TEXT,
  start_day TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX teams_a_goal ON teams (a_goal);
CREATE INDEX teams_b_goal ON teams (b_goal);
CREATE INDEX teams_a_user ON teams (a_user);
CREATE INDEX teams_b_user ON teams (b_user);

-- treasure chests: every few check-ins you earn one, with a random prize
ALTER TABLE users ADD COLUMN chest_progress INTEGER NOT NULL DEFAULT 0;
