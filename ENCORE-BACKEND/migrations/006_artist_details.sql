-- artists come from musicbrainz now and photos from Deezer, this table is our local copy o we dont spam with requests to those services
DELETE FROM log_artists WHERE artist_id IN (SELECT id FROM artists WHERE mbid IS NULL);
DELETE FROM artists WHERE mbid IS NULL;
ALTER TABLE artists ALTER COLUMN mbid SET NOT NULL;

-- 2 artist can have the same name so the name cant be unique anymore
DROP INDEX idx_artists_name;

ALTER TABLE artists DROP COLUMN spotify_id;
ALTER TABLE artists DROP COLUMN image_url;

ALTER TABLE artists
    ADD COLUMN type           TEXT,                           -- groupperson, orchestra, choir, etc
    ADD COLUMN country        CHAR(2),
    ADD COLUMN disambiguation TEXT,                           -- like "pre-Radiohead group, until 1991"
    ADD COLUMN begin_year     SMALLINT,
    ADD COLUMN end_year       SMALLINT,
    ADD COLUMN ended          BOOLEAN NOT NULL DEFAULT FALSE, -- split up or died
    ADD COLUMN tags           TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN links          JSONB NOT NULL DEFAULT '{}',    -- {"spotify": "...", "bandcamp": "...", ...}
    ADD COLUMN deezer_id      BIGINT,
    ADD COLUMN images         JSONB NOT NULL DEFAULT '{}',    -- {"small", "medium", "big", "xl"}
    ADD COLUMN fan_count      INT,
    ADD COLUMN album_count    INT,
    ADD COLUMN details_at     TIMESTAMPTZ; 

-- remembers musicbrainz searches so the same search doesnt go out again for a week
CREATE TABLE artist_searches (
    query TEXT PRIMARY KEY,
    mbids TEXT[] NOT NULL,
    searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);