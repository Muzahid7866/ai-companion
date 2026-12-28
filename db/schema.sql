BEGIN;
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK(email=lower(trim(email)) AND email<>''),
 password_hash text NOT NULL
);
CREATE TABLE sessions (
 token_digest bytea PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_owner ON sessions(owner_id);
CREATE TABLE messages (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 persona text NOT NULL CHECK(persona IN ('companion','coach')),
 role text NOT NULL CHECK(role IN ('user','assistant')),
 body text NOT NULL CHECK(trim(body)<>'' AND (role='assistant' OR length(body)<=2000)),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX history ON messages(owner_id,persona,seq);
CREATE TABLE memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 body text NOT NULL CHECK(trim(body)<>'' AND length(body)<=500),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notes ON memories(owner_id,created_at DESC);
COMMIT;
