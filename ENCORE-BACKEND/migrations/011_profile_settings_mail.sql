-- numbers and time and how theyre shown 24h vs 12h, period vs comma
ALTER TABLE user_settings
    ADD COLUMN decimal_separator TEXT NOT NULL DEFAULT ',' CHECK (decimal_separator IN (',', '.')),
    ADD COLUMN time_format TEXT NOT NULL DEFAULT '24h' CHECK (time_format IN ('24h', '12h'));

-- sessions get deleted on log out so we can tell when someone last logged in
ALTER table users ADD COLUMN last_login_at TIMESTAMPTZ;
UPDATE users u SET last_login_at = (SELECT MAX(created_at) FROM sessions s WHERE s.user_id = u.id);

-- null has to type in the code from the register email
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ;
UPDATE users SET email_verified_at = created_at;

-- 6 digit codes we mail out, verify is after register, reset if forgot password, email the new email adress additionjally we count wrong tries
CREATE TABLE email_codes (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset', 'email')),
    code_hash TEXT NOT NULL,
    new_email TEXT,
    attempts SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    CHECK ((purpose = 'email') = (new_email IS NOT NULL))
);

CREATE INDEX idx_email_codes_user_id ON email_codes(user_id, purpose, created_at);