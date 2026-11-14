-- fields from the show form
-- shows can end on another day now and venu is optional so the old show needs venue + only one day rule is gone
ALTER TABLE logs DROP CONSTRAINT logs_check1;

ALTER TABLE logs 
    ADD COLUMN time_start TIME,
    ADD COLUMN time_end TIME,
    ADD COLUMN favorite_moment TEXT CHECK(char_length(favorite_moment) <= 5000),
    ADD COLUMN ticket_tier     TEXT CHECK (char_length(ticket_tier) <= 200),
    ADD COLUMN travel_cost     NUMERIC(8,2) CHECK (travel_cost >= 0),
    ADD COLUMN other_cost      NUMERIC(8,2) CHECK (other_cost >= 0);

ALTER TABLE logs DROP COLUMN merch;
CREATE TABLE log_merch (
    id SERIAL PRIMARY KEY,
    log_id INT NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
    item TEXT NOT NULL CHECK (char_length(item) <= 200),
    price NUMERIC(8,2) CHECK (price >= 0),
    position INT NOT NULL DEFAULT 0
);

CREATE INDEX idx_log_merch_log ON log_merch(log_id, position);