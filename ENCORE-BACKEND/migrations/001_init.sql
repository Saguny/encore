-- base schema first migration
-- why migrations at all? so lennart and alipay can run these on their machines too to get the db maybe im doing this in a stupid way and theres a better one

-- pg_trgm enables fast "contains" search :P
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- users

-- role: 0 = disabled 1 = user 2 = admin
-- username may not contain "@" because thats reserved for emails and in general makes no sense to have in a username 
CREATE TABLE users (
    id               SERIAL PRIMARY KEY,
    username         TEXT NOT NULL CHECK (username NOT LIKE '%@%' AND char_length(username) BETWEEN 3 AND 20),
    email            TEXT NOT NULL,
    password_hash    TEXT NOT NULL,
    role             SMALLINT NOT NULL DEFAULT 1 CHECK (role IN (0, 1, 2)),
    avatar_url       TEXT,
    banner_url       TEXT,
    background_color TEXT CHECK (background_color ~ '^#[0-9a-fA-F]{6}$'),
    accent_color     TEXT CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- case-insensitive" Max and max count for the same thing
CREATE UNIQUE INDEX idx_users_username ON users (LOWER(username));
CREATE UNIQUE INDEX idx_users_email    ON users (LOWER(email));

CREATE TABLE invite_codes (
    code       TEXT PRIMARY KEY,
    created_by INT REFERENCES users(id) ON DELETE SET NULL,
    used_by    INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    used_at    TIMESTAMPTZ
);

-- user_id follows target_id  (followers = rows where target_id = me)
CREATE TABLE follows (
    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, target_id),
    CHECK (user_id <> target_id)
);

-- artists 

CREATE TABLE artists (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    mbid       TEXT UNIQUE,                  -- this is for MusicBrainz id filled in later tho
    spotify_id TEXT,
    image_url  TEXT,
    genres     TEXT[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_artists_name ON artists (LOWER(name));

-- "encore'd": artists a user wants to see live again
CREATE TABLE encores (
    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    artist_id  INT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, artist_id)
);

-- logs (shows and festivals) 

-- one table for both so /api/log/:id works for either type
CREATE TABLE logs (
    id           SERIAL PRIMARY KEY,
    user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type         TEXT NOT NULL CHECK (type IN ('show', 'festival')),
    name         TEXT,                          -- festival name (or optional tour name for a show)
    venue        TEXT,
    city         TEXT,
    country      CHAR(2),                       -- ISO code like 'DE
    date_start   DATE NOT NULL,
    date_end     DATE,                          -- festivals only
    rating       SMALLINT CHECK (rating BETWEEN 1 AND 10),
    notes        TEXT,
    tags         TEXT[] NOT NULL DEFAULT '{}',
    price        NUMERIC(8,2) CHECK (price >= 0),
    currency     CHAR(3) NOT NULL DEFAULT 'EUR',
    merch        TEXT[] NOT NULL DEFAULT '{}',  -- what was bought empty = nothing
    snapshot_url TEXT,                          -- thumbnail image
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (date_end IS NULL OR date_end >= date_start),
    CHECK (type = 'festival' OR (venue IS NOT NULL AND date_end IS NULL)),  -- show: venue required single day
    CHECK (type = 'show' OR name IS NOT NULL)                                -- festival: name required
);

-- who played: headliners + supports for shows seen artists for festivals
CREATE TABLE log_artists (
    log_id    INT NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
    artist_id INT NOT NULL REFERENCES artists(id),
    role      TEXT NOT NULL DEFAULT 'headliner' CHECK (role IN ('headliner', 'support')),
    position  INT NOT NULL DEFAULT 0,
    PRIMARY KEY (log_id, artist_id)
);

CREATE TABLE log_photos (
    id          SERIAL PRIMARY KEY,
    log_id      INT NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
    url         TEXT NOT NULL,
    caption     TEXT CHECK (char_length(caption) <= 300),
    position    INT NOT NULL DEFAULT 0,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE log_comments (
    id         SERIAL PRIMARY KEY,
    log_id     INT NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body       TEXT NOT NULL CHECK (char_length(body) <= 500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- lists

-- two kinds: 'artist' lists hold artists 'log' lists hold shows/festivals
CREATE TABLE lists (
    id          SERIAL PRIMARY KEY,
    user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL CHECK (type IN ('artist', 'log')),
    title       TEXT NOT NULL CHECK (char_length(title) <= 200),
    description TEXT CHECK (char_length(description) <= 1000),
    is_ranked   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- exactly one of log_id / artist_id is set per item
CREATE TABLE list_items (
    id        SERIAL PRIMARY KEY,
    list_id   INT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    log_id    INT REFERENCES logs(id) ON DELETE CASCADE,
    artist_id INT REFERENCES artists(id) ON DELETE CASCADE,
    position  INT NOT NULL DEFAULT 0,
    added_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (num_nonnulls(log_id, artist_id) = 1),
    UNIQUE (list_id, log_id),
    UNIQUE (list_id, artist_id)
);

-- indexes 

CREATE INDEX idx_logs_user_date      ON logs (user_id, date_start DESC);
CREATE INDEX idx_logs_user_created   ON logs (user_id, created_at DESC);   -- feed
CREATE INDEX idx_logs_tags           ON logs USING GIN (tags);
CREATE INDEX idx_log_artists_artist  ON log_artists (artist_id);
CREATE INDEX idx_log_photos_log      ON log_photos (log_id, position);
CREATE INDEX idx_log_comments_log    ON log_comments (log_id, created_at);
CREATE INDEX idx_log_comments_user   ON log_comments (user_id, created_at DESC);  -- feed
CREATE INDEX idx_follows_target      ON follows (target_id);
CREATE INDEX idx_encores_artist      ON encores (artist_id);
CREATE INDEX idx_lists_user          ON lists (user_id);
CREATE INDEX idx_list_items_list     ON list_items (list_id, position);
CREATE INDEX idx_users_username_trgm ON users USING GIN (username gin_trgm_ops);
CREATE INDEX idx_artists_name_trgm   ON artists USING GIN (name gin_trgm_ops);