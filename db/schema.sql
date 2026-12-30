BEGIN;
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK(email=lower(trim(email)) AND email<>''),
 password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 name text NOT NULL DEFAULT '' CHECK(length(name)<=80),
 phone text NOT NULL DEFAULT '' CHECK(length(phone)<=25),
 city text NOT NULL DEFAULT '' CHECK(length(city)<=80),
 language text NOT NULL DEFAULT 'English' CHECK(language IN ('English','Hindi','Hinglish')),
 reply_length text NOT NULL DEFAULT 'short' CHECK(reply_length IN ('short','medium','long')),
 reply_language text NOT NULL DEFAULT 'auto' CHECK(reply_language IN ('auto','English','Hindi','Hinglish')),
 reply_tone text NOT NULL DEFAULT 'balanced' CHECK(reply_tone IN ('gentle','balanced','direct'))
);
CREATE TABLE sessions (
 token_digest bytea PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid()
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
 created_at timestamptz NOT NULL DEFAULT now(),
 starred boolean NOT NULL DEFAULT false,
 feedback text CHECK(feedback IS NULL OR (feedback IN ('up','down') AND role='assistant'))
);
CREATE INDEX messages_owner_persona_seq ON messages(owner_id,persona,seq);
CREATE INDEX messages_owner_starred ON messages(owner_id,seq) WHERE starred;
CREATE TABLE memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 body text NOT NULL CHECK(trim(body)<>'' AND length(body)<=500),
 created_at timestamptz NOT NULL DEFAULT now(),
 category text NOT NULL DEFAULT 'general' CHECK(category IN ('general','personal','work','study','home','ideas')),
 pinned boolean NOT NULL DEFAULT false
);
CREATE INDEX memories_owner_created ON memories(owner_id,created_at DESC);
CREATE TABLE usage_daily (
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 day date NOT NULL,
 chat_calls integer NOT NULL DEFAULT 0 CHECK(chat_calls>=0),
 voice_seconds integer NOT NULL DEFAULT 0 CHECK(voice_seconds>=0),
 PRIMARY KEY (owner_id, day)
);
CREATE TABLE moods (
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 day date NOT NULL,
 mood smallint NOT NULL CHECK(mood BETWEEN 1 AND 5),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=1000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (owner_id, day)
);
CREATE TABLE goals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 title text NOT NULL CHECK(trim(title)<>'' AND length(title)<=120),
 details text NOT NULL DEFAULT '' CHECK(length(details)<=500),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','done','archived')),
 target_date date,
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz CHECK((completed_at IS NOT NULL)=(status='done'))
);
CREATE INDEX goals_owner_created ON goals(owner_id,created_at DESC);
CREATE TABLE goal_steps (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 goal_id uuid NOT NULL REFERENCES goals ON DELETE CASCADE,
 body text NOT NULL CHECK(trim(body)<>'' AND length(body)<=200),
 done boolean NOT NULL DEFAULT false
);
CREATE INDEX goal_steps_goal ON goal_steps(goal_id,seq);
CREATE TABLE habits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 title text NOT NULL CHECK(trim(title)<>'' AND length(title)<=60),
 icon text NOT NULL DEFAULT 'star' CHECK(icon IN ('star','water','walk','exercise','read','study','sleep','calm')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX habits_owner_created ON habits(owner_id,created_at);
CREATE TABLE habit_days (
 habit_id uuid NOT NULL REFERENCES habits ON DELETE CASCADE,
 day date NOT NULL,
 PRIMARY KEY (habit_id, day)
);
CREATE TABLE focus_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 day date NOT NULL,
 minutes smallint NOT NULL CHECK(minutes BETWEEN 1 AND 180),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX focus_owner_day ON focus_sessions(owner_id,day);
COMMIT;
