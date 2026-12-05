-- private vs public lists
-- featured show up on lists/fyp
ALTER TABLE lists
    ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
    ADD COLUMN featured BOOLEAN NOT NULL DEFAULT FALSE,
    ADD CONSTRAINT lists_featured_public CHECK (NOT featured OR visibility = 'public');

CREATE INDEX idx_lists_featured ON lists (updated_at DESC) WHERE featured;
CREATE INDEX idx_lists_public ON lists (updated_at DESC) WHERE visibility = 'public';
