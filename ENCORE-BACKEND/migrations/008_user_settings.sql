-- ssettings get their own table user are who you are  and the user_settings how the app works for you
CREATE TABLE user_settings (
    user_id          INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    background_color TEXT CHECK (background_color ~ '^[a-z]+-[a-z]+$'),
    accent_color     TEXT CHECK (accent_color ~ '^[a-z]+$'),
    -- everyone sees all costs converted into this one, EUR is the base
    currency         CHAR(3) NOT NULL DEFAULT 'EUR'
);

-- existing users get their row with the colors they already picked
INSERT INTO user_settings (user_id, background_color, accent_color)
SELECT id, background_color, accent_color FROM users;

ALTER TABLE users DROP COLUMN background_color;
ALTER TABLE users DROP COLUMN accent_color;

-- costs can be in yen or rupiah now, a 64 EUR ticket is ~1.3 million IDR so NUMERIC(8,2) is too small
ALTER TABLE logs      ALTER COLUMN price       TYPE NUMERIC(12,2);
ALTER TABLE logs      ALTER COLUMN travel_cost TYPE NUMERIC(12,2);
ALTER TABLE logs      ALTER COLUMN other_cost  TYPE NUMERIC(12,2);
ALTER TABLE log_merch ALTER COLUMN price       TYPE NUMERIC(12,2);

-- daily ECB rates from frankfurter.dev with EUR as base, in the db so later stats can convert in SQL (amount / rate = EUR)
CREATE TABLE exchange_rates (
    currency   CHAR(3) PRIMARY KEY,
    rate       NUMERIC(18,8) NOT NULL CHECK (rate > 0),  -- how much 1 of the base currency is in this one
    base       CHAR(3) NOT NULL,                         -- whatever base the api answered with, its own row has rate 1
    rates_date DATE NOT NULL,                            -- the day the ECB published them
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);