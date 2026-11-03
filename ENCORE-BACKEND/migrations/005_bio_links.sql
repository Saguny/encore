-- profile text n links to other sites ill save links as json so we wont need migration for new sites
ALTER TABLE users ADD COLUMN bio TEXT CHECK (char_length(bio) <= 150); 
ALTER TABLE users ADD COLUMN links JSONB NOT NULL DEFAULT '{}';