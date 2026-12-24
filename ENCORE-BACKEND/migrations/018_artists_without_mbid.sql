ALTER TABLE artists ALTER COLUMN mbid DROP NOT NULL;

CREATE UNIQUE INDEX idx_artists_deezer_only ON artists (deezer_id) WHERE mbid IS NULL;
