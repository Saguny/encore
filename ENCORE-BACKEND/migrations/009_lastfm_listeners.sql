--popularity comes from lastfm
ALTER TABLE artists DROP COLUMN fan_count;

ALTER TABLE artists
    ADD COLUMN lastfm_listeners BIGINT,
    ADD COLUMN lastfm_playcount BIGINT;


UPDATE artists SET details_at = NULL;