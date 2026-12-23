ALTER TABLE artists ADD COLUMN bio TEXT;
ALTER TABLE artists ADD COLUMN photos TEXT[] NOT NULL DEFAULT '{}';
UPDATE artists SET details_at = NULL;
