-- native apps schedule their own nags on the device; the server skips nag pushes to those devices
ALTER TABLE push_subs ADD COLUMN local_nags INTEGER NOT NULL DEFAULT 0;
