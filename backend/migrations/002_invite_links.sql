-- Secret part of the story's reusable invite link. NULL means the link is off.
ALTER TABLE stories ADD COLUMN invite_token VARCHAR(64) UNIQUE;
