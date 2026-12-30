BEGIN;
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
