BEGIN;
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK(email=lower(trim(email)) AND email<>''),
 password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 name text NOT NULL DEFAULT '' CHECK(length(name)<=80),
 phone text NOT NULL DEFAULT '' CHECK(length(phone)<=25),
 city text NOT NULL DEFAULT '' CHECK(length(city)<=80),
 language text NOT NULL DEFAULT 'English' CHECK(language IN ('English','Hindi','Hinglish'))
);
CREATE TABLE sessions (
 token_digest bytea PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_owner ON sessions(owner_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE messages (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 persona text NOT NULL CHECK(persona IN ('companion','coach')),
 role text NOT NULL CHECK(role IN ('user','assistant')),
 body text NOT NULL CHECK(trim(body)<>'' AND (role='assistant' OR length(body)<=2000)),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_owner_persona_seq ON messages(owner_id,persona,seq);
CREATE TABLE memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 body text NOT NULL CHECK(trim(body)<>'' AND length(body)<=500),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memories_owner_created ON memories(owner_id,created_at DESC);
CREATE TABLE usage_daily (
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 day date NOT NULL,
 chat_calls integer NOT NULL DEFAULT 0 CHECK(chat_calls>=0),
 voice_seconds integer NOT NULL DEFAULT 0 CHECK(voice_seconds>=0),
 PRIMARY KEY (owner_id, day)
);
COMMIT;
