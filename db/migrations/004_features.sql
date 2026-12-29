BEGIN;
ALTER TABLE users
 ADD COLUMN reply_length text NOT NULL DEFAULT 'short' CHECK(reply_length IN ('short','medium','long')),
 ADD COLUMN reply_language text NOT NULL DEFAULT 'auto' CHECK(reply_language IN ('auto','English','Hindi','Hinglish')),
 ADD COLUMN reply_tone text NOT NULL DEFAULT 'balanced' CHECK(reply_tone IN ('gentle','balanced','direct'));
ALTER TABLE sessions ADD COLUMN id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE messages
 ADD COLUMN starred boolean NOT NULL DEFAULT false,
 ADD COLUMN feedback text CHECK(feedback IS NULL OR (feedback IN ('up','down') AND role='assistant'));
CREATE INDEX messages_owner_starred ON messages(owner_id,seq) WHERE starred;
ALTER TABLE memories
 ADD COLUMN category text NOT NULL DEFAULT 'general' CHECK(category IN ('general','personal','work','study','home','ideas')),
 ADD COLUMN pinned boolean NOT NULL DEFAULT false;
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
COMMIT;
