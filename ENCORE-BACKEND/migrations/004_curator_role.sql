-- role 3 for curator someone who makes public lists
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN (0, 1 ,2, 3));