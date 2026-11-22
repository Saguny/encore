-- uplaoded images for now live on disk only name is in the db
CREATE TABLE uploads (
    filename TEXT PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    kind TEXT NOT NULL CHECK (kind IN ('photo', 'avatar', 'banner')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_uploads_created ON uploads(created_at);