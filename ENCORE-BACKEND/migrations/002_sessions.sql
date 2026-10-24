-- server side sessions are better than a cookie so we can do log out of all devices
-- the db only stores the SHA-256 hash so SHOULD the db get leaked it wont leak usable logins

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_sessions_user ON sessions (user_id); -- here the log out everywhere thing