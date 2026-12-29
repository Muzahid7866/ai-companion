BEGIN;
ALTER TABLE users ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE sessions ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE usage_daily (
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 day date NOT NULL,
 chat_calls integer NOT NULL DEFAULT 0 CHECK(chat_calls>=0),
 voice_seconds integer NOT NULL DEFAULT 0 CHECK(voice_seconds>=0),
 PRIMARY KEY (owner_id, day)
);
ALTER INDEX history RENAME TO messages_owner_persona_seq;
ALTER INDEX notes RENAME TO memories_owner_created;
COMMIT;
