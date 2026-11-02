-- colors are being stored by name -> accent is one word eg (gold) and background is 2 words with a hyphen color-color
ALTER TABLE users DROP CONSTRAINT users_background_color_check;
ALTER TABLE users DROP CONSTRAINT users_accent_color_check;
ALTER TABLE users ADD CONSTRAINT users_background_color_check CHECK (background_color ~ '^[a-z]+-[a-z]+$');
ALTER TABLE users ADD CONSTRAINT users_accent_color_check CHECK (accent_color ~ '^[a-z]+$');

-- change username char limit to 20 instead of 30
ALTER TABLE users DROP CONSTRAINT users_username_check;
ALTER TABLE users ADD CONSTRAINT users_username_check CHECK (
    username NOT LIKE '%@%' AND char_length(username) BETWEEN 3 AND 20
);