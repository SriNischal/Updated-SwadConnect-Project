-- Public restaurant/dish photos, separate from frequently fetched catalogue JSON.
-- Existing profile and dish records (including old data URLs) remain supported.
CREATE TABLE IF NOT EXISTS catalogue_photos (
    id TEXT PRIMARY KEY CHECK (id ~ '^[a-f0-9]{32}$'),
    restaurant_id BIGINT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    digest TEXT NOT NULL,
    content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 1500000),
    created_at BIGINT NOT NULL,
    UNIQUE (restaurant_id, digest)
);
