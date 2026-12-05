-- where a user is from, ISO like DE, NULL = not set
ALTER TABLE users ADD COLUMN country CHAR(2);

-- so GET /api/log?country=DE doesnt go through every log
CREATE INDEX idx_logs_country ON logs (country, date_start DESC);
