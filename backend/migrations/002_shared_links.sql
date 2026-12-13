-- Secret part of the story's reusable invite link. NULL means the link is off.
ALTER TABLE stories ADD COLUMN invite_token VARCHAR(64) UNIQUE;

-- Secret part of the story's public page. NULL means the story is private.
ALTER TABLE stories ADD COLUMN public_token VARCHAR(64) UNIQUE;
