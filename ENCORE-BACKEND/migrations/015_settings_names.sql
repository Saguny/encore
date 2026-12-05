-- color names come from the frontend and change a lot, so the db only checks that it looks like a name -> eg (velvet-plum)
ALTER TABLE user_settings DROP CONSTRAINT user_settings_background_color_check;
ALTER TABLE user_settings DROP CONSTRAINT user_settings_accent_color_check;
ALTER TABLE user_settings ADD CONSTRAINT user_settings_background_color_check CHECK (background_color ~ '^[a-z]+(-[a-z]+)*$');
ALTER TABLE user_settings ADD CONSTRAINT user_settings_accent_color_check CHECK (accent_color ~ '^[a-z]+(-[a-z]+)*$');

-- decimal separator is comma or point now instead of , and . because the frontend calls it that
ALTER TABLE user_settings DROP CONSTRAINT user_settings_decimal_separator_check;
UPDATE user_settings SET decimal_separator = CASE decimal_separator WHEN '.' THEN 'point' ELSE 'comma' END;
ALTER TABLE user_settings ALTER COLUMN decimal_separator SET DEFAULT 'comma';
ALTER TABLE user_settings ADD CONSTRAINT user_settings_decimal_separator_check CHECK (decimal_separator IN ('comma', 'point'));
