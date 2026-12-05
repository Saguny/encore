-- popularity from last.fm, renamed so the api doesnt say lastfm everywhere
-- the old numbers get thrown away and fetched again
ALTER TABLE artists RENAME COLUMN lastfm_listeners TO listeners;
ALTER TABLE artists RENAME COLUMN lastfm_playcount TO listen_count;
UPDATE artists SET listeners = NULL, listen_count = NULL, details_at = NULL;

-- similar artists from last.fm, per artist not per user so everyone shares them
-- match is 0-1 straight from last.fm, 1 = most similar
ALTER TABLE artists ADD COLUMN similar_at TIMESTAMPTZ;  -- NULL = never fetched

CREATE TABLE artist_similar (
    artist_id  INT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    similar_id INT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    match      REAL NOT NULL CHECK (match > 0 AND match <= 1),
    PRIMARY KEY (artist_id, similar_id),
    CHECK (artist_id <> similar_id)
);

-- discover page, rerolled once a day per user
CREATE TABLE recommendations (
    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    artist_id  INT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    because_id INT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,  -- the seed that brought it in the most
    score      REAL NOT NULL,
    position   INT NOT NULL,
    PRIMARY KEY (user_id, artist_id)
);
CREATE INDEX idx_recommendations_user ON recommendations (user_id, position);

-- "not interested" on the discover page, never shows up again
CREATE TABLE discover_dismissed (
    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    artist_id  INT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, artist_id)
);

ALTER TABLE users ADD COLUMN discover_at TIMESTAMPTZ;  -- last reroll, NULL = never

-- failed logins per username/email so nobody can guess passwords forever
CREATE TABLE login_failures (
    login TEXT NOT NULL,  -- "user:ID" for real accounts, otherwise whatever was typed in lowercased
    at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_login_failures ON login_failures (login, at);

-- encores of one user newest first
CREATE INDEX idx_encores_user ON encores (user_id, created_at DESC);
